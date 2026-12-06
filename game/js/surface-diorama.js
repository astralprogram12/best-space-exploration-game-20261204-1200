// The surface diorama rig: the rover, the spline walker and the drill. The rover rides the
// terrain spline through three drill nodes; drilling is a timed harmonic beam with sparks.
// No drawing here — the rig is pure state and rules; renderer-surface.js paints it.

/** The rover on the spline: spot along the terrain, tilt from the tangent, drill state. */
class RoverSplineWalker {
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
  /** Ride toward a node (click or press 1/2/3). */
  goToNode(slot) {
    const node = this.profile.nodes[slot];
    if (node) this.targetX = node.x;
  }
  /** One fixed step: ease toward the target along the spline. */
  step(dt, steerX) {
    if (steerX !== 0) {
      this.targetX = this.x + steerX * ROVER.speed * dt * 2;
      this.targetX = Math.max(60, Math.min(FIELD.width - 60, this.targetX));
    }
    const gap = this.targetX - this.x;
    const stride = ROVER.speed * dt;
    this.x += Math.max(-stride, Math.min(stride, gap));
    this.x = Math.max(60, Math.min(FIELD.width - 60, this.x));
  }
  get y() { return this.profile.heightAt(this.x); }
  get angle() { return this.profile.angleAt(this.x); }
  /** The node under the rover, if any (within drill reach). */
  nodeInReach() {
    const nodes = this.profile.nodes;
    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i];
      if (!node.done && Math.abs(this.x - node.x) < 34) return i;
    }
    return -1;
  }
}

/** The drill: a timed beam. Hold to drill; a node is spent when its progress reaches 1. */
class DrillNodeController {
  constructor(terrain) { this.profile = terrain; }
  reset() {
    for (const node of this.profile.nodes) {
      node.done = false;
      node.progress = 0;
    }
  }
  /**
   * One fixed step. Returns the node index that finished this step, or -1. `drilling`
   * is true while the drill key (or pointer) is held.
   */
  step(dt, rover, drilling) {
    const idx = rover.nodeInReach();
    rover.drillNode = idx;
    if (!drilling || idx < 0) return -1;
    const node = this.profile.nodes[idx];
    node.progress += dt / ROVER.drillSeconds;
    if (node.progress >= 1) {
      node.progress = 1;
      node.done = true;
      // The node is spent: the rover is no longer drilling it. Clear the flag here so a
      // reader never sees a stale "drilling" state on a finished node.
      rover.drillNode = -1;
      return idx;
    }
    return -1;
  }
  get doneCount() {
    return this.profile.nodes.filter((node) => node.done).length;
  }
  get total() { return this.profile.nodes.length; }
}

/**
 * The diorama rig: one surface (a survey world), its rover, its drill and its geysers.
 * The rig owns the surface rules; the app owns the mode switch.
 */
class SurfaceDioramaRig {
  constructor(sector, worldId) {
    this.sector = sector;
    this.worldId = worldId;
    this.world = findWorld(sector, worldId);
    this.profile = sector.profiles[worldId];
    this.rover = new RoverSplineWalker(this.profile);
    this.drill = new DrillNodeController(this.profile);
    this.strata = STRATA[worldId];
    this.geyserHits = 0;
  }
  reset() {
    this.rover.reset();
    this.drill.reset();
    for (const geyser of this.profile.geysers) {
      geyser.phase = 'idle';
      geyser.phaseT = 0;
      geyser.timer = 2;
    }
    this.geyserHits = 0;
  }
  /**
   * One fixed step. Returns an event string: 'drilled' (with node index), 'geyser' (rover
   * hit), 'charted' (all nodes done), or ''.
   */
  step(dt, steerX, drilling, rng) {
    this.rover.step(dt, steerX);
    // Geysers cycle: idle, warning steam, eruption.
    for (const geyser of this.profile.geysers) {
      geyser.timer -= dt;
      if (geyser.phase === 'idle' && geyser.timer <= 0) {
        geyser.phase = 'warn';
        geyser.phaseT = 1;
      } else if (geyser.phase === 'warn') {
        geyser.phaseT -= dt;
        if (geyser.phaseT <= 0) {
          geyser.phase = 'erupt';
          geyser.phaseT = 1.2;
        }
      } else if (geyser.phase === 'erupt') {
        geyser.phaseT -= dt;
        if (Math.abs(this.rover.x - geyser.x) < 26) {
          this.geyserHits += 1;
          geyser.phase = 'idle';
          geyser.timer = 5 + rng.next() * 2;
          return 'geyser';
        }
        if (geyser.phaseT <= 0) {
          geyser.phase = 'idle';
          geyser.timer = 5 + rng.next() * 2;
        }
      }
    }
    const finished = this.drill.step(dt, this.rover, drilling);
    if (finished >= 0) {
      if (this.drill.doneCount === this.drill.total) return 'charted:' + finished;
      return 'drilled:' + finished;
    }
    return '';
  }
}
