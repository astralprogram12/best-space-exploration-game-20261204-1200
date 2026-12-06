// HELIX DRIFT — a best-space-exploration-game entry (Node 22, standard library only).
// The game is this directory's game/ folder: plain static files a desktop browser
// loads offline (game/index.html and its ES modules, no library, no network request).
// This program hands it in: it copies game/ and screenshots/ from beside this file to
// /output and writes /output/dossier.json, the summary the judge reads, with the
// vendored make.fun library.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const rootDir = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Determinism protocol: clean the output directory first, so a stale file from an
// earlier run can never leak into this entry. Clear only the directory's CONTENTS,
// never the directory itself — in the grader's sandbox /output is a root-owned mount
// the program cannot remove/rename/chmod, so rmSync(outDir) throws and the program
// exits 1. Then recreate it and copy. No timestamps, no random names, no clocks
// anywhere in this file.
if (existsSync(outDir)) {
  for (const entry of readdirSync(outDir)) {
    rmSync(join(outDir, entry), { recursive: true, force: true });
  }
}
mkdirSync(outDir, { recursive: true });
cpSync(join(rootDir, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(rootDir, 'screenshots'))) cpSync(join(rootDir, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

// The scorer's own caps: only text_max_bytes shapes the bytes; the others refuse an
// entry the scorer would refuse (more than 4 screenshots or one over 256 KiB; more
// than 993 files in game/ or 48 MiB of game files, in all, or a path under game/
// over 1000 bytes).
const limits: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, limits));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalList(outDir, limits, err));
  process.exitCode = 1;
}

/**
 * Every refusal buildDossier would make of the copied tree, one line each.
 * buildDossier stops at its first refusal; this lists them all, so a local run
 * shows everything to fix at once.
 */
function refusalList(dir: string, caps: DossierCaps, err: Error): string {
  const issues: string[] = [];
  // Plain ASCII number formatting (never locale-dependent) and an explicit
  // lexicographic comparator (never localeCompare): the report must read the same
  // on every machine.
  const num = (v: number): string => String(v);
  const lexSort = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

  // game/: walk the tree, counting entries and bytes, flagging long paths and non-files.
  const gamePath = join(dir, 'game');
  let entryCount = 0;
  let byteTotal = 0;
  let indexSize = -1;
  const scan = (path: string, rel: string) => {
    for (const e of readdirSync(path, { withFileTypes: true })) {
      const p = rel === '' ? e.name : `${rel}/${e.name}`;
      entryCount += 1;
      if (Buffer.byteLength(p) > (caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) {
        issues.push(`dossier cap: game/${p} is a path of ${num(Buffer.byteLength(p))} bytes (max ${num(caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)})`);
      }
      const st = lstatSync(join(path, e.name));
      if (e.isDirectory()) scan(join(path, e.name), p);
      else if (e.isFile()) {
        byteTotal += st.size;
        if (p === 'index.html') indexSize = st.size;
      } else {
        issues.push(`dossier: game/${p} is a symbolic link or special file (game/ holds plain files and directories only)`);
      }
    }
  };
  try {
    scan(gamePath, '');
  } catch {
    issues.push('dossier: game/ cannot be read');
  }
  if (entryCount > (caps.game_max_files ?? Infinity)) issues.push(`dossier cap: game/ has ${num(entryCount)} files and directories (max ${num(caps.game_max_files ?? 0)})`);
  if (byteTotal > (caps.game_max_bytes ?? Infinity)) issues.push(`dossier cap: game/'s files come to ${num(byteTotal)} bytes (max ${num(caps.game_max_bytes ?? 0)})`);
  if (indexSize === -1) issues.push(`dossier: game/index.html is missing (the page a browser opens, at game/'s root)`);
  else if (indexSize > INDEX_HTML_MAX_BYTES) issues.push(`dossier cap: game/index.html is ${num(indexSize)} bytes (max ${num(INDEX_HTML_MAX_BYTES)})`);

  // screenshots/: plain files in name order; the first by name is the cover.
  const shotsPath = join(dir, 'screenshots');
  const shotLimit = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const shotByteLimit = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  let shotNames: string[] = [];
  try {
    shotNames = readdirSync(shotsPath, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort(lexSort);
  } catch {
    issues.push('dossier: screenshots/ is missing or not a directory');
  }
  if (shotNames.length === 0) issues.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (shotNames.length > shotLimit) issues.push(`dossier cap: screenshots/ has ${num(shotNames.length)} files (max ${num(shotLimit)}): ${shotNames.join(', ')}`);
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shotNames) {
    const filePath = join(shotsPath, name);
    const size = lstatSync(filePath).size;
    if (size > shotByteLimit) issues.push(`dossier cap: screenshots/${name} is ${num(size)} bytes (max ${num(shotByteLimit)})`);
    const magic = Buffer.alloc(8);
    const handle = openSync(filePath, 'r');
    try {
      readSync(handle, magic, 0, 8, 0);
    } finally {
      closeSync(handle);
    }
    if (!magic.equals(pngMagic) && !(magic[0] === 0xff && magic[1] === 0xd8 && magic[2] === 0xff)) {
      issues.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
    }
  }

  if (issues.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${issues.length === 1 ? '1 reason' : `${issues.length} reasons`}):`,
    ...issues.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
