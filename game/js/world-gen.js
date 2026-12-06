// World generation: the sector, its worlds, the relic conduit and the surface-diomara spline.
// Everything is built from the seed, so the same seed always builds the same sector.

/** One world on the chart: a fixed body with a gravity well, a charted ring and a survey flag. */
class PlanetBody {
  constructor(def) {
    Object.assign(this, def);
    this.charted = false;
    this.find = def.find || '';
    this.oreName = def.oreName || '';
  }
  /** The approach ring radius: close enough to land (survey worlds) or to read the readout. */
  get approachRadius() {
    return this.r + 46;
  }
}

/** The Ancient Phase Conduit (Relic Shortcut): a dashed slipway from the outer survey worlds
 *  through the Relic to the Core. Solid gold once the relic is found. */
class RelicConduit {
  constructor() {
    this.points = CONDUIT_POINTS.map((p) => ({ x: p.x, y: p.y }));
    this.active = false;
  }
  activate() {
    this.active = true;
  }
  /** The conduit's midpoint, for the label. */
  midpoint() {
    const p0 = this.points[0];
    const p1 = this.points[1];
    const p2 = this.points[2];
    const mx = 0.25 * p0.x + 0.5 * p1.x + 0.25 * p2.x;
    const my = 0.25 * p0.y + 0.5 * p1.y + 0.25 * p2.y;
    return { x: mx, y: my };
  }
}

/** The surface diorama's terrain spline: a Catmull-Rom curve through three drill nodes, with
 *  three geological strata stacked under it. One profile per survey world. */
class SplineProfile {
  constructor(worldId, rng) {
    this.worldId = worldId;
    const base = 300;
    // Three drill nodes along the spline, at fixed stations with a seeded wobble.
    this.nodes = [];
    let i = 0;
    while (i < DRILL_NODES.length) {
      const def = DRILL_NODES[i];
      const x = 220 + i * 420 + rng.range(-30, 30);
      const y = base + (i === 1 ? 46 : -20) + rng.range(-12, 12);
      this.nodes.push({ id: def.id, name: def.name, kind: def.kind, ore: def.ore, x, y, done: false, progress: 0 });
      i++;
    }
    // Control points for the terrain curve (the spline passes through the nodes).
    this.controls = [
      { x: 40, y: base + 10 },
      { x: this.nodes[0].x, y: this.nodes[0].y },
      { x: this.nodes[1].x, y: this.nodes[1].y },
      { x: this.nodes[2].x, y: this.nodes[2].y },
      { x: 1240, y: base - 6 },
    ];
    // Geysers: two hazards between the nodes.
    this.geysers = [
      { x: 430 + rng.range(-20, 20), timer: 2 + rng.range(0, 3), phase: 'idle', phaseT: 0 },
      { x: 850 + rng.range(-20, 20), timer: 3 + rng.range(0, 3), phase: 'idle', phaseT: 0 },
    ];
  }
  /** Sample the terrain height at x (Catmull-Rom through the control points). */
  heightAt(x) {
    const pts = this.controls;
    const last = pts.length - 1;
    if (x <= pts[0].x) return pts[0].y;
    if (x >= pts[last].x) return pts[last].y;
    let s = 0;
    while (s < last - 1 && pts[s + 1].x < x) s += 1;
    const p0 = pts[Math.max(0, s - 1)];
    const p1 = pts[s];
    const p2 = pts[s + 1];
    const p3 = pts[Math.min(last, s + 2)];
    const t = (x - p1.x) / (p2.x - p1.x || 1);
    const t2 = t * t;
    const t3 = t2 * t;
    const a = 2 * p1.y;
    const b = (-p0.y + p2.y) * t;
    const c = (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2;
    const d = (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3;
    return 0.5 * (a + b + c + d);
  }
  /** The spline tangent angle at x, for the rover's tilt. */
  angleAt(x) {
    const lo = this.heightAt(Math.max(0, x - 8));
    const hi = this.heightAt(Math.min(FIELD.width, x + 8));
    return Math.atan2(hi - lo, 16);
  }
}

/** Build the starfield: fixed stars from a seeded generator, so the same seed always builds
 *  the same sky. */
function buildStars(rng) {
  const stars = [];
  let i = 0;
  while (i < 150) {
    stars.push({
      x: rng.range(0, FIELD.width),
      y: rng.range(0, FIELD.height),
      r: 0.6 + rng.next() * 1.6,
      tw: rng.range(0, Math.PI * 2),
    });
    i++;
  }
  return stars;
}

/** Builds the whole sector from a seed: worlds, the relic, the conduit, the starfield and the
 *  surface profiles for the three survey worlds. */
class StarSystemGenerator {
  constructor(seed) {
    this.seed = seed;
    this.rng = createRng(seed);
  }
  generate() {
    const worlds = WORLDS.map((def) => new PlanetBody(def));
    const relic = { x: RELIC.x, y: RELIC.y, radius: RELIC.radius, data: RELIC.data, found: false };
    const conduit = new RelicConduit();
    const stars = buildStars(this.rng);
    const profiles = {};
    const ids = ['velmira', 'thessal', 'orrok'];
    let i = 0;
    while (i < ids.length) {
      profiles[ids[i]] = new SplineProfile(ids[i], this.rng);
      i++;
    }
    return { worlds, relic, conduit, stars, profiles, seed: this.seed };
  }
}

/** Find a world by id in a generated sector. */
function findWorld(sector, id) {
  return sector.worlds.find((w) => w.id === id) || null;
}

/** The survey worlds only, in chart order. */
function surveyWorlds(sector) {
  return sector.worlds.filter((w) => w.survey);
}
