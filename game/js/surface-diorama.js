// The surface diorama: the rover, the spline walker and the drill. The rover rides the terrain
// spline through three drill nodes; drilling is a timed harmonic beam with sparks. No drawing
// here — the rig is pure state and rules; renderer-surface.js paints it.

/** The rover on the spline: position along the terrain, tilt from the tangent, drill state. */
class RoverSplineWalker {
  constructor(profile) {
    this.profile = profile;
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
  goToNode(index) {
    const node = this.profile.nodes[index];
    if (node) this.targetX = node.x;
  }
  /** One fixed step: ease toward the target along the spline. */
  step(dt, steerX) {
    if (steerX !== 0) {
      this.targetX = this.x + steerX * ROVER.speed * dt * 2;
      this.targetX = Math.max(60, Math.min(FIELD.width - 60, this.targetX));
    }
    const dx = this.targetX - this.x;
    const maxMove = ROVER.speed * dt;
    this.x += Math.max(-maxMove, Math.min(maxMove, dx));
    this.x = Math.max(60, Math.min(FIELD.width - 60, this.x));
  }
  get y() {
    return this.profile.heightAt(this.x);
  }
  get angle() {
    return this.profile.angleAt(this.x);
  }
  /** The node under the rover, if any (within drill reach). */
  nodeInReach() {
    for (let i = 0; i < this.profile.nodes.length; i += 1) {
      const n = this.profile.nodes[i];
      if (!n.done && Math.abs(this.x - n.x) < 34) return i;
    }
    return -1;
  }
}

/** The drill: a timed beam. Hold to drill; a node is spent when its progress reaches 1. */
class DrillNodeController {
  constructor(profile) {
    this.profile = profile;
  }
  reset() {
    for (const n of this.profile.nodes) {
      n.done = false;
      n.progress = 0;
    }
  }
  /**
   * One fixed step. Returns the node index that finished this step, or -1. `drilling` is true
   * while the drill key (or pointer) is held.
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
    return this.profile.nodes.filter((n) => n.done).length;
  }
  get total() {
    return this.profile.nodes.length;
  }
}

/**
 * The diorama rig: one surface (a survey world), its rover, its drill and its geysers. The rig
 * owns the surface rules; the app owns the mode switch.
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
    for (const g of this.profile.geysers) {
      g.phase = 'idle';
      g.phaseT = 0;
      g.timer = 2;
    }
    this.geyserHits = 0;
  }
  /**
   * One fixed step. Returns an event string: 'drilled' (with node index), 'geyser' (rover hit),
   * 'charted' (all nodes done), or ''.
   */
  step(dt, steerX, drilling, rng) {
    this.rover.step(dt, steerX);
    // Geysers cycle: idle, warning steam, eruption.
    for (const g of this.profile.geysers) {
      g.timer -= dt;
      if (g.phase === 'idle' && g.timer <= 0) {
        g.phase = 'warn';
        g.phaseT = 1;
      } else if (g.phase === 'warn') {
        g.phaseT -= dt;
        if (g.phaseT <= 0) {
          g.phase = 'erupt';
          g.phaseT = 1.2;
        }
      } else if (g.phase === 'erupt') {
        g.phaseT -= dt;
        if (Math.abs(this.rover.x - g.x) < 26) {
          this.geyserHits += 1;
          g.phase = 'idle';
          g.timer = 5 + rng.next() * 2;
          return 'geyser';
        }
        if (g.phaseT <= 0) {
          g.phase = 'idle';
          g.timer = 5 + rng.next() * 2;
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
