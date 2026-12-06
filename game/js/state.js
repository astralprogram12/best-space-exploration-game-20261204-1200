// Game state in four ledgers, one job each: resources, the discovery log, core progress,
// and the top-level mode + timers. No drawing and no browser calls in this file.

/** Ore, data, fuel, hull — the numbers the telemetry bar reads. */
class ResourceLedger {
  constructor() { this.reset(); }
  reset() {
    this.ore = 0;
    this.data = 0;
    this.fuel = FUEL.max;
    this.hull = HULL;
  }
  addOre(qty) { this.ore += qty; }
  addData(qty) { this.data += qty; }
  burnFuel(qty) { this.fuel = Math.max(0, this.fuel - qty); }
  refuel() { this.fuel = FUEL.max; }
  addFuel(qty) { this.fuel = Math.min(FUEL.max, this.fuel + qty); }
  damage(qty) { this.hull = Math.max(0, this.hull - qty); }
  get score() { return this.ore + this.data; }
}

/** The discovery log: timestamped findings, oldest first, trimmed so the dock never overflows. */
class DiscoveryLog {
  constructor() { this.entries = []; }
  reset() { this.entries.length = 0; }
  /** Record a finding stamped with the survey clock, in seconds. */
  add(clock, note) {
    this.entries.push({ t: Math.floor(clock), text: note });
    if (this.entries.length > 12) this.entries.shift();
  }
  /** The newest n entries, for the docked log panel. */
  last(count) { return this.entries.slice(-count); }
  get count() { return this.entries.length; }
}

/** Core progress: which survey worlds are charted, whether the relic is found, whether the
 *  Core itself is charted. The mission ends when all three survey worlds are charted. */
class CoreProgress {
  constructor() { this.reset(); }
  reset() {
    this.charted = { velmira: false, thessal: false, orrok: false };
    this.relicFound = false;
    this.coreCharted = false;
  }
  chartWorld(key) {
    this.charted[key] = true;
    const surveyIds = ['velmira', 'thessal', 'orrok'];
    const allDone = surveyIds.every((id) => this.charted[id]);
    if (allDone) this.coreCharted = true;
  }
  get chartedCount() {
    return Object.values(this.charted).filter((done) => done).length;
  }
  get total() { return 3; }
  get complete() { return this.coreCharted; }
}

/** The top-level game state: mode, timers, ship and rover state, and the three ledgers. */
class GameState {
  constructor() {
    this.ledger = new ResourceLedger();
    this.log = new DiscoveryLog();
    this.progress = new CoreProgress();
    this.reset();
  }
  reset() {
    this.mode = 'flight';
    this.elapsed = 0;
    this.over = false;
    this.overReason = '';
    this.ledger.reset();
    this.log.reset();
    this.progress.reset();
    const launchNote = 'Survey launched — chart the 3 worlds';
    this.log.add(0, launchNote);
  }
}

/** A survey-clock time as m:ss. */
function formatClock(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const padded = secs < 10 ? '0' + secs : String(secs);
  return mins + ':' + padded;
}
