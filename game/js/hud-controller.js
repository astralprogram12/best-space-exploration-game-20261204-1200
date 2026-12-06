// The HUD controller: one sync function keeps the persistent HUD identical across every
// mode. The HUD is DOM (see hud.css): an ultra-thin top telemetry bar plus a narrow
// right-side docked Discovery Log. Values are only written to the DOM when they change, so
// a frame allocates nothing in the steady state.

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
  set(key, text) {
    if (this.cache[key] !== text) {
      this.cache[key] = text;
      const node = this.el[key];
      if (node) node.textContent = text;
    }
  }
  /** Toggle a class only when it changed. */
  setClass(key, name, flag) {
    const cacheKey = key + ':' + name;
    if (this.cache[cacheKey] !== flag) {
      this.cache[cacheKey] = flag;
      const node = this.el[key];
      if (node) node.classList.toggle(name, flag);
    }
  }
  /** Sync every HUD element from the game. Call once per frame. */
  sync(game) {
    const books = game.state.ledger;
    const prog = game.state.progress;
    const view = game.state.mode;
    this.set('hud-fuel', 'FUEL ' + Math.round(books.fuel) + '%');
    this.setClass('hud-fuel', 'low', books.fuel < 25);
    const hullPips = [];
    for (let i = 0; i < HULL; i += 1) hullPips.push(i < books.hull ? '♥' : '♡');
    this.set('hud-hull', 'HULL ' + hullPips.join(''));
    this.setClass('hud-hull', 'low', books.hull <= 1);
    this.set('hud-ore', 'ORE ' + books.ore);
    this.set('hud-data', 'DATA ' + books.data);
    this.set('hud-core', 'CORE ' + prog.chartedCount + '/' + prog.total);
    this.setClass('hud-core', 'done', prog.complete);
    this.set('hud-relic', prog.relicFound ? '[R] RELIC ✓' : '[R] RELIC');
    this.setClass('hud-relic', 'active', prog.relicFound);
    this.setClass('hud-mode-flight', 'on', view === 'flight');
    this.setClass('hud-mode-chart', 'on', view === 'chart');
    this.setClass('hud-mode-surface', 'on', view === 'surface');
    // Discovery log: the last three findings, newest at the bottom. (Rev 5: five lines
    // wrapped into a wall of small text at thumbnail scale; three keeps the dock a slim
    // rail. The log itself still keeps twelve entries.)
    const entries = game.state.log.last(3);
    const signature = entries.map((note) => note.t + '|' + note.text).join('\n');
    if (this.cache['hud-log-list'] !== signature) {
      this.cache['hud-log-list'] = signature;
      const list = this.el['hud-log-list'];
      if (list) {
        list.innerHTML = '';
        for (const note of entries) {
          const row = this.doc.createElement('div');
          row.className = 'log-entry';
          const time = this.doc.createElement('span');
          time.className = 'log-time';
          time.textContent = formatClock(note.t);
          const text = this.doc.createElement('span');
          text.className = 'log-text';
          text.textContent = note.text;
          row.appendChild(time);
          row.appendChild(text);
          list.appendChild(row);
        }
      }
    }
    // CORE CHARTED ribbon: a non-modal top strip, shown only when the survey is complete.
    this.setClass('hud-banner', 'show', prog.complete);
    // Contextual prompt (one line, bottom-centre of the playfield).
    this.set('hud-prompt', game.prompt || '');
  }
}
