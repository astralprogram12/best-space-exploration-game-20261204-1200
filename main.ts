// HELIX DRIFT — a best-space-exploration-game entry (Node 22, standard library only). The game
// is this directory's game/ folder: plain static files a desktop browser loads offline
// (game/index.html and its ES modules, no library, no network request). This program hands it
// in: it copies game/ and screenshots/ from beside this file to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored make.fun library.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** Plain ASCII number formatting (never locale-dependent). */
function num(v: number): string {
  return String(v);
}

/** An explicit lexicographic comparator (never localeCompare): the report must read the
 *  same on every machine. */
function asciiSort(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

// Determinism protocol: clean the output directory first, so a stale file from an earlier run
// can never leak into this entry. Clear only the directory's CONTENTS, never the directory
// itself — in the grader's sandbox /output is a root-owned mount the program cannot
// remove/rename/chmod, so rmSync(out) throws and the program exits 1. Then recreate it and
// copy. No timestamps, no random names, no clocks anywhere in this file.
function prepareOutput(dir: string): void {
  if (existsSync(dir)) {
    for (const e of readdirSync(dir)) rmSync(join(dir, e), { recursive: true, force: true });
  }
  mkdirSync(dir, { recursive: true });
}

function copyEntryTree(dir: string): void {
  cpSync(join(here, 'game'), join(dir, 'game'), { recursive: true });
  mkdirSync(join(dir, 'screenshots'), { recursive: true });
  if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(dir, 'screenshots'), { recursive: true });
}

prepareOutput(out);
copyEntryTree(out);

// The scorer's own caps: only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in game/
// or 48 MiB of game files, in all, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, caps, err));
  process.exitCode = 1;
}

/** Walk game/, counting entries and bytes, flagging long paths and non-files. */
function walkGame(dir: string, caps: DossierCaps, found: string[]): { entries: number; totalBytes: number; indexBytes: number } {
  let entries = 0;
  let totalBytes = 0;
  let indexBytes = -1;
  const walk = (path: string, rel: string) => {
    const items = readdirSync(path, { withFileTypes: true });
    let i = 0;
    while (i < items.length) {
      const e = items[i];
      const p = rel === '' ? e.name : `${rel}/${e.name}`;
      entries += 1;
      if (Buffer.byteLength(p) > (caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) {
        found.push(`dossier cap: game/${p} is a path of ${num(Buffer.byteLength(p))} bytes (max ${num(caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)})`);
      }
      const st = lstatSync(join(path, e.name));
      if (e.isDirectory()) walk(join(path, e.name), p);
      else if (e.isFile()) {
        totalBytes += st.size;
        if (p === 'index.html') indexBytes = st.size;
      } else {
        found.push(`dossier: game/${p} is a symbolic link or special file (game/ holds plain files and directories only)`);
      }
      i++;
    }
  };
  try {
    walk(join(dir, 'game'), '');
  } catch {
    found.push('dossier: game/ cannot be read');
  }
  return { entries, totalBytes, indexBytes };
}

/** Check screenshots/: plain files in name order; the first by name is the cover. */
function checkShots(dir: string, caps: DossierCaps, found: string[]): void {
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  let shots: string[] = [];
  try {
    shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort(asciiSort);
  } catch {
    found.push('dossier: screenshots/ is missing or not a directory');
  }
  if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (shots.length > maxShots) found.push(`dossier cap: screenshots/ has ${num(shots.length)} files (max ${num(maxShots)}): ${shots.join(', ')}`);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    const path = join(shotsDir, name);
    const bytes = lstatSync(path).size;
    if (bytes > maxShotBytes) found.push(`dossier cap: screenshots/${name} is ${num(bytes)} bytes (max ${num(maxShotBytes)})`);
    const head = Buffer.alloc(8);
    const fd = openSync(path, 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
      found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
    }
  }
}

/**
 * Every refusal buildDossier would make of the copied tree, one line each. buildDossier stops
 * at its first refusal; this lists them all, so a local run shows everything to fix at once.
 */
function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  const found: string[] = [];
  const game = walkGame(dir, caps, found);
  if (game.entries > (caps.game_max_files ?? Infinity)) found.push(`dossier cap: game/ has ${num(game.entries)} files and directories (max ${num(caps.game_max_files ?? 0)})`);
  if (game.totalBytes > (caps.game_max_bytes ?? Infinity)) found.push(`dossier cap: game/'s files come to ${num(game.totalBytes)} bytes (max ${num(caps.game_max_bytes ?? 0)})`);
  if (game.indexBytes === -1) found.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
  else if (game.indexBytes > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: game/index.html is ${num(game.indexBytes)} bytes (max ${num(INDEX_HTML_MAX_BYTES)})`);
  checkShots(dir, caps, found);
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
