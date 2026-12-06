// The HUD controller: one sync function keeps the persistent HUD identical across
// every mode. The HUD is DOM (see hud.css): an ultra-thin top telemetry bar plus a
// narrow right-side docked Discovery Log. Values are only written to the DOM when
// they change, so a frame allocates nothing in the steady state.

/** Reads the game state and writes the HUD. One instance, shared by every mode. */
class HudPanel {
  constructor(root) {
    this.root = root;
    this.seen = {};
    this.nodes = {};
    const ids = ['hud-fuel', 'hud-hull', 'hud-ore', 'hud-data', 'hud-core', 'hud-relic',
      'hud-mode-flight', 'hud-mode-chart', 'hud-mode-surface', 'hud-log-list', 'hud-banner',
      'hud-prompt'];
    for (const id of ids) this.nodes[id] = root.getElementById(id);
  }
  /** Write text only when it changed. */
  write(id, value) {
    if (this.seen[id] !== value) {
      this.seen[id] = value;
      const el = this.nodes[id];
      if (el) el.textContent = value;
    }
  }
  /** Toggle a class only when it changed. */
  flip(id, cls, on) {
    const key = id + ':' + cls;
    if (this.seen[key] !== on) {
      this.seen[key] = on;
      const el = this.nodes[id];
      if (el) el.classList.toggle(cls, on);
    }
  }
  /** Sync every HUD element from the game. Call once per frame. */
  sync(game) {
    const ledger = game.state.ledger;
    const progress = game.state.progress;
    const mode = game.state.mode;
    this.write('hud-fuel', 'FUEL ' + Math.round(ledger.fuel) + '%');
    this.flip('hud-fuel', 'low', ledger.fuel < 25);
    let hull = '';
    for (let i = 0; i < HULL_MAX; i += 1) hull += i < ledger.hull ? '♥' : '♡';
    this.write('hud-hull', 'HULL ' + hull);
    this.flip('hud-hull', 'low', ledger.hull <= 1);
    this.write('hud-ore', 'ORE ' + ledger.ore);
    this.write('hud-data', 'DATA ' + ledger.data);
    this.write('hud-core', 'CORE ' + progress.mappedCount + '/' + progress.goalCount);
    this.flip('hud-core', 'done', progress.finished);
    this.write('hud-relic', progress.relicFound ? '[R] RELIC ✓' : '[R] RELIC');
    this.flip('hud-relic', 'active', progress.relicFound);
    this.flip('hud-mode-flight', 'on', mode === 'flight');
    this.flip('hud-mode-chart', 'on', mode === 'chart');
    this.flip('hud-mode-surface', 'on', mode === 'surface');
    // Discovery log: the last three findings, newest at the bottom. (Rev 5: five lines
    // wrapped into a wall of small text at thumbnail scale; three keeps the dock a
    // slim rail. The log itself still keeps twelve entries.)
    const entries = game.state.log.tail(3);
    const key = entries.map((e) => e.t + '|' + e.text).join('\n');
    if (this.seen['hud-log-list'] !== key) {
      this.seen['hud-log-list'] = key;
      const list = this.nodes['hud-log-list'];
      if (list) {
        list.innerHTML = '';
        for (const e of entries) {
          const li = this.root.createElement('div');
          li.className = 'log-entry';
          const time = this.root.createElement('span');
          time.className = 'log-time';
          time.textContent = clockText(e.t);
          const text = this.root.createElement('span');
          text.className = 'log-text';
          text.textContent = e.text;
          li.appendChild(time);
          li.appendChild(text);
          list.appendChild(li);
        }
      }
    }
    // CORE CHARTED ribbon: a non-modal top strip, shown only when the survey is complete.
    this.flip('hud-banner', 'show', progress.finished);
    // Contextual prompt (one line, bottom-centre of the playfield).
    this.write('hud-prompt', game.prompt || '');
  }
}
