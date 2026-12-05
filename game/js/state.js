// The game's state, split into four small ledgers so each has one job: resources, the
// discovery log, core progress, and the top-level mode + timers. No drawing and no browser here.

/** Ore, data, fuel and hull: the numbers the HUD telemetry bar shows. */
class ResourceLedger {
  constructor() {
    this.reset();
  }
  reset() {
    this.ore = 0;
    this.data = 0;
    this.fuel = FUEL.max;
    this.hull = HULL;
  }
  addOre(amount) {
    this.ore += amount;
  }
  addData(amount) {
    this.data += amount;
  }
  burnFuel(amount) {
    this.fuel = Math.max(0, this.fuel - amount);
  }
  refuel() {
    this.fuel = FUEL.max;
  }
  addFuel(amount) {
    this.fuel = Math.min(FUEL.max, this.fuel + amount);
  }
  damage(amount) {
    this.hull = Math.max(0, this.hull - amount);
  }
  get score() {
    return this.ore + this.data;
  }
}

/** The discovery log: timestamped findings, newest last, capped so the dock never overflows. */
class DiscoveryLog {
  constructor() {
    this.entries = [];
  }
  reset() {
    this.entries.length = 0;
  }
  /** Add an entry stamped with the survey clock (seconds). */
  add(elapsed, text) {
    this.entries.push({ t: Math.floor(elapsed), text });
    if (this.entries.length > 12) this.entries.shift();
  }
  /** The last n entries, for the docked log panel. */
  last(n) {
    return this.entries.slice(-n);
  }
  get count() {
    return this.entries.length;
  }
}

/** Core progress: which survey worlds are charted, whether the relic is found, whether the
 *  Core itself is charted. The mission completes when all three survey worlds are charted. */
class CoreProgress {
  constructor() {
    this.reset();
  }
  reset() {
    this.charted = { velmira: false, thessal: false, orrok: false };
    this.relicFound = false;
    this.coreCharted = false;
  }
  chartWorld(id) {
    this.charted[id] = true;
    if (this.charted.velmira && this.charted.thessal && this.charted.orrok) {
      this.coreCharted = true;
    }
  }
  get chartedCount() {
    let n = 0;
    if (this.charted.velmira) n += 1;
    if (this.charted.thessal) n += 1;
    if (this.charted.orrok) n += 1;
    return n;
  }
  get total() {
    return 3;
  }
  get complete() {
    return this.coreCharted;
  }
}

/** The top-level game state: mode, timers, the ship and rover, and the three ledgers above. */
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
    this.log.add(0, 'Survey launched — chart the 3 worlds');
  }
}

/** Format a survey-clock time as m:ss. */
function formatClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return m + ':' + (s < 10 ? '0' : '') + s;
}
