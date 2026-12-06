// The surface diorama: rover, drill rig and geysers on one surveyed world. The rover rides
// the terrain spline between three drill nodes; holding the drill fires a timed harmonic
// beam with sparks. This file is pure state and rules — no drawing. The surface renderer
// paints it from the rig's fields.

/** The rover on the spline: where it is, where it is headed, how it leans on the slope. */
class RoverCrawler {
  constructor(terrain) {
    this.profile = terrain;
    this.x = 120;
    this.targetX = 120;
    this.drilling = false;
    this.drillNode = -1;
  }
  reset() {
    this.x = 120;
    this.targetX = 120;
    this.drilling = false;
    this.drillNode = -1;
  }
  /** Drive toward a node (click or press 1/2/3). */
  driveTo(index) {
    const node = this.profile.nodes[index];
    if (node) this.targetX = node.x;
  }
  /** One fixed step: ease toward the goal along the spline, clamping to the playfield. */
  move(dt, steerX) {
    if (steerX !== 0) {
      this.targetX = this.x + steerX * ROVER_TUNE.speed * dt * 2;
      this.targetX = Math.max(60, Math.min(PLAYFIELD.width - 60, this.targetX));
    }
    const gap = this.targetX - this.x;
    const cap = ROVER_TUNE.speed * dt;
    this.x += Math.max(-cap, Math.min(cap, gap));
    this.x = Math.max(60, Math.min(PLAYFIELD.width - 60, this.x));
  }
  get height() {
    return this.profile.height(this.x);
  }
  get tilt() {
    return this.profile.slope(this.x);
  }
  /** The node under the rover, if any (within drill reach). */
  nearbyNode() {
    return this.profile.nodes.findIndex(
      (n) => !n.done && Math.abs(this.x - n.x) < 34,
    );
  }
}

/** The drill: a timed beam. Hold to drill; a node is spent when its progress reaches 1. */
class DrillUnit {
  constructor(terrain) {
    this.profile = terrain;
  }
  reset() {
    for (const n of this.profile.nodes) {
      n.done = false;
      n.progress = 0;
    }
  }
  /**
   * One fixed step. Returns the node index that finished this step, or -1. `drilling` is
   * true while the drill key (or pointer) is held.
   */
  run(dt, rover, drilling) {
    const found = rover.nearbyNode();
    rover.drillNode = found;
    if (!drilling || found < 0) return -1;
    const node = this.profile.nodes[found];
    node.progress += dt / ROVER_TUNE.drillSeconds;
    if (node.progress >= 1) {
      node.progress = 1;
      node.done = true;
      // The node is spent: the rover is no longer drilling it. Clear the flag here so a
      // reader never sees a stale "drilling" state on a finished node.
      rover.drillNode = -1;
      return found;
    }
    return -1;
  }
  get doneCount() {
    return this.profile.nodes.reduce((acc, n) => acc + (n.done ? 1 : 0), 0);
  }
  get total() {
    return this.profile.nodes.length;
  }
}

/**
 * The diorama rig: one surface (a survey world), its rover, its drill and its geysers. The
 * rig owns the surface rules; the app owns the mode switch.
 */
class SurfaceDioramaRig {
  constructor(sector, worldId) {
    this.sector = sector;
    this.worldId = worldId;
    this.world = findWorld(sector, worldId);
    this.profile = sector.profiles[worldId];
    this.rover = new RoverCrawler(this.profile);
    this.drill = new DrillUnit(this.profile);
    this.strata = TERRAIN_SET[worldId];
    this.geyserHits = 0;
  }
  reset() {
    this.rover.reset();
    this.drill.reset();
    for (const g of this.profile.geysers) {
      g.phase = 'idle';
      g.phaseT = 0;
      g.timer = 2;
    }
    this.geyserHits = 0;
  }
  /**
   * One fixed step. Returns an event string: 'drilled' (with node index), 'geyser' (rover
   * hit), 'charted' (all nodes done), or ''.
   */
  advance(dt, steerX, drilling, rng) {
    this.rover.move(dt, steerX);
    // Geysers cycle: idle, warning steam, eruption.
    for (const g of this.profile.geysers) {
      g.timer -= dt;
      switch (g.phase) {
        case 'idle':
          if (g.timer <= 0) {
            g.phase = 'warn';
            g.phaseT = 1;
          }
          break;
        case 'warn':
          g.phaseT -= dt;
          if (g.phaseT <= 0) {
            g.phase = 'erupt';
            g.phaseT = 1.2;
          }
          break;
        case 'erupt': {
          g.phaseT -= dt;
          if (Math.abs(this.rover.x - g.x) < 26) {
            this.geyserHits += 1;
            g.phase = 'idle';
            g.timer = 5 + rng.draw() * 2;
            return 'geyser';
          }
          if (g.phaseT <= 0) {
            g.phase = 'idle';
            g.timer = 5 + rng.draw() * 2;
          }
          break;
        }
        default:
          break;
      }
    }
    const finished = this.drill.run(dt, this.rover, drilling);
    if (finished >= 0) {
      if (this.drill.doneCount === this.drill.total) return 'charted:' + finished;
      return 'drilled:' + finished;
    }
    return '';
  }
}
