// World generation: the sector, its worlds, the relic conduit and the surface-diomara spline.
// Everything is built from the seed, so the same seed always builds the same sector.

/** One world on the chart: a fixed body with a gravity well, a charted ring and a survey flag. */
class PlanetBody {
  constructor(def) {
    this.id = def.id;
    this.name = def.name;
    this.kind = def.kind;
    this.x = def.x;
    this.y = def.y;
    this.r = def.r;
    this.color = def.color;
    this.dark = def.dark;
    this.gravity = def.gravity;
    this.survey = def.survey;
    this.find = def.find || '';
    this.oreName = def.oreName || '';
    this.charted = false;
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
    const a = this.points[0];
    const c = this.points[1];
    const b = this.points[2];
    return { x: 0.25 * a.x + 0.5 * c.x + 0.25 * b.x, y: 0.25 * a.y + 0.5 * c.y + 0.25 * b.y };
  }
}

/** The surface diorama's terrain spline: a Catmull-Rom curve through three drill nodes, with
 *  three geological strata stacked under it. One profile per survey world. */
class SplineProfile {
  constructor(worldId, rng) {
    this.worldId = worldId;
    const base = 300;
    // Three drill nodes along the spline, at fixed stations with a seeded wobble.
    this.nodes = DRILL_NODES.map((def, i) => {
      const x = 220 + i * 420 + rng.range(-30, 30);
      const y = base + (i === 1 ? 46 : -20) + rng.range(-12, 12);
      return { id: def.id, name: def.name, kind: def.kind, ore: def.ore, x, y, done: false, progress: 0 };
    });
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
    if (x <= pts[0].x) return pts[0].y;
    if (x >= pts[pts.length - 1].x) return pts[pts.length - 1].y;
    let s = 0;
    while (s < pts.length - 2 && pts[s + 1].x < x) s += 1;
    const p0 = pts[Math.max(0, s - 1)];
    const p1 = pts[s];
    const p2 = pts[s + 1];
    const p3 = pts[Math.min(pts.length - 1, s + 2)];
    const t = (x - p1.x) / (p2.x - p1.x || 1);
    const t2 = t * t;
    const t3 = t2 * t;
    return 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
  }
  /** The spline tangent angle at x, for the rover's tilt. */
  angleAt(x) {
    const a = this.heightAt(Math.max(0, x - 8));
    const b = this.heightAt(Math.min(FIELD.width, x + 8));
    return Math.atan2(b - a, 16);
  }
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
    const stars = [];
    for (let i = 0; i < 150; i += 1) {
      stars.push({
        x: this.rng.range(0, FIELD.width),
        y: this.rng.range(0, FIELD.height),
        r: 0.6 + this.rng.next() * 1.6,
        tw: this.rng.range(0, Math.PI * 2),
      });
    }
    const profiles = {};
    for (const id of ['velmira', 'thessal', 'orrok']) {
      profiles[id] = new SplineProfile(id, this.rng);
    }
    return { worlds, relic, conduit, stars, profiles, seed: this.seed };
  }
}

/** Find a world by id in a generated sector. */
function findWorld(sector, id) {
  for (const w of sector.worlds) if (w.id === id) return w;
  return null;
}

/** The survey worlds only, in chart order. */
function surveyWorlds(sector) {
  return sector.worlds.filter((w) => w.survey);
}
