// The game's state, split into four small ledgers so each has one job: resources, the
// discovery log, core progress, and the top-level mode + timers. No drawing and no
// browser here — just numbers, lists and flags.

/** Ore, data, fuel and hull: the numbers the HUD telemetry bar shows. */
class SupplyLedger {
  constructor() {
    this.reset();
  }
  reset() {
    this.ore = 0;
    this.data = 0;
    this.fuel = FUEL_TUNE.max;
    this.hull = HULL_MAX;
  }
  gainOre(amount) {
    this.ore += amount;
  }
  gainData(amount) {
    this.data += amount;
  }
  spendFuel(amount) {
    this.fuel = Math.max(0, this.fuel - amount);
  }
  fillTank() {
    this.fuel = FUEL_TUNE.max;
  }
  topUpFuel(amount) {
    this.fuel = Math.min(FUEL_TUNE.max, this.fuel + amount);
  }
  takeHit(amount) {
    this.hull = Math.max(0, this.hull - amount);
  }
  get points() {
    return this.ore + this.data;
  }
}

/** The discovery log: timestamped findings, newest last, capped so the dock never overflows. */
class FindLog {
  constructor() {
    this.records = [];
  }
  reset() {
    this.records.length = 0;
  }
  /** Record a finding stamped with the survey clock (seconds). */
  add(elapsed, text) {
    this.records.push({ t: Math.floor(elapsed), text });
    if (this.records.length > 12) this.records.shift();
  }
  /** The last n records, for the docked log panel. */
  tail(n) {
    return this.records.slice(-n);
  }
  get count() {
    return this.records.length;
  }
}

/** Core progress: which survey worlds are charted, whether the relic is found, whether
 *  the Core itself is charted. The mission completes when all three survey worlds
 *  are charted. */
class SurveyProgress {
  constructor() {
    this.reset();
  }
  reset() {
    this.mapped = { velmira: false, thessal: false, orrok: false };
    this.relicFound = false;
    this.coreMapped = false;
  }
  chartWorld(id) {
    this.mapped[id] = true;
    if (this.mapped.velmira && this.mapped.thessal && this.mapped.orrok) {
      this.coreMapped = true;
    }
  }
  get mappedCount() {
    let n = 0;
    if (this.mapped.velmira) n += 1;
    if (this.mapped.thessal) n += 1;
    if (this.mapped.orrok) n += 1;
    return n;
  }
  get goalCount() {
    return 3;
  }
  get finished() {
    return this.coreMapped;
  }
}

/** The top-level game state: mode, timers, and the three ledgers above. */
class PlayState {
  constructor() {
    this.ledger = new SupplyLedger();
    this.log = new FindLog();
    this.progress = new SurveyProgress();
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
function clockText(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return m + ':' + (s < 10 ? '0' : '') + s;
}
