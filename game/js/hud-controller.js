// The HUD controller: one sync function keeps the persistent HUD identical across every mode.
// The HUD is DOM (see hud.css): an ultra-thin top telemetry bar plus a narrow right-side docked
// Discovery Log. Values are only written to the DOM when they change, so a frame allocates
// nothing in the steady state.

/** Reads the game state and writes the HUD. One instance, shared by every mode. */
class HudController {
  constructor(doc) {
    this.doc = doc;
    this.cache = {};
    this.el = {};
    const ids = ['hud-fuel', 'hud-hull', 'hud-ore', 'hud-data', 'hud-core', 'hud-relic',
      'hud-mode-flight', 'hud-mode-chart', 'hud-mode-surface', 'hud-log-list', 'hud-banner',
      'hud-prompt'];
    for (const id of ids) this.el[id] = doc.getElementById(id);
  }
  /** Write text only when it changed. */
  set(id, value) {
    if (this.cache[id] !== value) {
      this.cache[id] = value;
      const el = this.el[id];
      if (el) el.textContent = value;
    }
  }
  /** Toggle a class only when it changed. */
  setClass(id, cls, on) {
    const key = id + ':' + cls;
    if (this.cache[key] !== on) {
      this.cache[key] = on;
      const el = this.el[id];
      if (el) el.classList.toggle(cls, on);
    }
  }
  /** Sync every HUD element from the game. Call once per frame. */
  sync(game) {
    const ledger = game.state.ledger;
    const progress = game.state.progress;
    const mode = game.state.mode;
    this.set('hud-fuel', 'FUEL ' + Math.round(ledger.fuel) + '%');
    this.setClass('hud-fuel', 'low', ledger.fuel < 25);
    let hull = '';
    for (let i = 0; i < HULL; i += 1) hull += i < ledger.hull ? '♥' : '♡';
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
    // Discovery log: the last five findings, newest at the bottom.
    const entries = game.state.log.last(5);
    const key = entries.map((e) => e.t + '|' + e.text).join('\n');
    if (this.cache['hud-log-list'] !== key) {
      this.cache['hud-log-list'] = key;
      const list = this.el['hud-log-list'];
      if (list) {
        list.innerHTML = '';
        for (const e of entries) {
          const li = this.doc.createElement('div');
          li.className = 'log-entry';
          const time = this.doc.createElement('span');
          time.className = 'log-time';
          time.textContent = formatClock(e.t);
          const text = this.doc.createElement('span');
          text.className = 'log-text';
          text.textContent = e.text;
          li.appendChild(time);
          li.appendChild(text);
          list.appendChild(li);
        }
      }
    }
    // CORE CHARTED ribbon: a non-modal top strip, shown only when the survey is complete.
    this.setClass('hud-banner', 'show', progress.complete);
    // Contextual prompt (one line, bottom-centre of the playfield).
    this.set('hud-prompt', game.prompt || '');
  }
}
