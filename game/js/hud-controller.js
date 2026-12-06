// The HUD controller: one sync function keeps the persistent HUD identical across every mode.
// The HUD is DOM (see hud.css): an ultra-thin top telemetry bar plus a narrow right-side docked
// Discovery Log. Values are only written to the DOM when they change, so a frame allocates
// nothing in the steady state.

/** The HUD element ids, in the order they are looked up. */
const HUD_IDS = ['hud-fuel', 'hud-hull', 'hud-ore', 'hud-data', 'hud-core', 'hud-relic',
  'hud-mode-flight', 'hud-mode-chart', 'hud-mode-surface', 'hud-log-list', 'hud-banner',
  'hud-prompt'];

/** Build one log entry row (time + text) for the docked Discovery Log. */
function buildLogEntry(doc, entry) {
  const row = doc.createElement('div');
  row.className = 'log-entry';
  const time = doc.createElement('span');
  time.className = 'log-time';
  time.textContent = formatClock(entry.t);
  const text = doc.createElement('span');
  text.className = 'log-text';
  text.textContent = entry.text;
  row.appendChild(time);
  row.appendChild(text);
  return row;
}

/** Reads the game state and writes the HUD. One instance, shared by every mode. */
class HudController {
  constructor(doc) {
    this.doc = doc;
    this.cache = {};
    this.el = {};
    let i = 0;
    while (i < HUD_IDS.length) {
      const id = HUD_IDS[i];
      this.el[id] = doc.getElementById(id);
      i++;
    }
  }
  /** Write text only when it changed. */
  set(id, value) {
    if (this.cache[id] === value) return;
    this.cache[id] = value;
    const el = this.el[id];
    if (el) el.textContent = value;
  }
  /** Toggle a class only when it changed. */
  setClass(id, cls, on) {
    const key = id + ':' + cls;
    if (this.cache[key] === on) return;
    this.cache[key] = on;
    const el = this.el[id];
    if (el) el.classList.toggle(cls, on);
  }
  /** The telemetry bar (fuel, hull, ore, data, core, relic) and the mode buttons. */
  syncTelemetry(game) {
    const ledger = game.state.ledger;
    const progress = game.state.progress;
    const mode = game.state.mode;
    this.set('hud-fuel', 'FUEL ' + Math.round(ledger.fuel) + '%');
    this.setClass('hud-fuel', 'low', ledger.fuel < 25);
    const hull = '♥'.repeat(ledger.hull) + '♡'.repeat(HULL - ledger.hull);
    this.set('hud-hull', 'HULL ' + hull);
    this.setClass('hud-hull', 'low', ledger.hull <= 1);
    this.set('hud-ore', 'ORE ' + ledger.ore);
    this.set('hud-data', 'DATA ' + ledger.data);
    this.set('hud-core', 'CORE ' + progress.chartedCount + '/' + progress.total);
    this.setClass('hud-core', 'done', progress.complete);
    this.set('hud-relic', progress.relicFound ? '[R] RELIC ✓' : '[R] RELIC');
    this.setClass('hud-relic', 'active', progress.relicFound);
    this.setClass('hud-mode-flight', 'on', mode === 'flight');
    this.setClass('hud-mode-chart', 'on', mode === 'chart');
    this.setClass('hud-mode-surface', 'on', mode === 'surface');
  }
  /** The docked Discovery Log: the last three findings, newest at the bottom. (Rev 5: five
   *  lines wrapped into a wall of small text at thumbnail scale; three keeps the dock a slim
   *  rail. The log itself still keeps twelve entries.) */
  syncLog(game) {
    const entries = game.state.log.last(3);
    const key = entries.map((e) => e.t + '|' + e.text).join('\n');
    if (this.cache['hud-log-list'] === key) return;
    this.cache['hud-log-list'] = key;
    const list = this.el['hud-log-list'];
    if (!list) return;
    list.innerHTML = '';
    for (const e of entries) list.appendChild(buildLogEntry(this.doc, e));
  }
  /** Sync every HUD element from the game. Call once per frame. */
  sync(game) {
    this.syncTelemetry(game);
    this.syncLog(game);
    // CORE CHARTED ribbon: a non-modal top strip, shown only when the survey is complete.
    this.setClass('hud-banner', 'show', game.state.progress.complete);
    // Contextual prompt (one line, bottom-centre of the playfield).
    this.set('hud-prompt', game.prompt || '');
  }
}
