// World generation: the sector, its worlds, the relic conduit and the surface-diomara
// spline. Everything is built from the seed, so the same seed always builds the same
// sector.

/** One world on the chart: a fixed body with a gravity well, a charted ring and a survey flag. */
class WorldBody {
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
  get ringRadius() {
    return this.r + 46;
  }
}

/** The Ancient Phase Conduit (Relic Shortcut): a dashed slipway from the outer survey
 *  worlds through the Relic to the Core. Solid gold once the relic is found. */
class ShortcutConduit {
  constructor() {
    this.points = CONDUIT_PATH.map((p) => ({ x: p.x, y: p.y }));
    this.active = false;
  }
  activate() {
    this.active = true;
  }
  /** The conduit's midpoint, for the label. */
  center() {
    const first = this.points[0];
    const mid = this.points[1];
    const last = this.points[2];
    return {
      x: 0.25 * first.x + 0.5 * mid.x + 0.25 * last.x,
      y: 0.25 * first.y + 0.5 * mid.y + 0.25 * last.y,
    };
  }
}

/** The surface diorama's terrain spline: a Catmull-Rom curve through three drill nodes,
 *  with three geological strata stacked under it. One profile per survey world. */
class TerrainProfile {
  constructor(worldId, rng) {
    this.worldId = worldId;
    const base = 300;
    // Three drill nodes along the spline, at fixed stations with a seeded wobble.
    this.nodes = DRILL_DEFS.map((def, i) => {
      const nx = 220 + i * 420 + rng.between(-30, 30);
      const ny = base + (i === 1 ? 46 : -20) + rng.between(-12, 12);
      return {
        id: def.id,
        name: def.name,
        kind: def.kind,
        ore: def.ore,
        x: nx,
        y: ny,
        done: false,
        progress: 0,
      };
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
      {
        x: 430 + rng.between(-20, 20),
        timer: 2 + rng.between(0, 3),
        phase: 'idle',
        phaseT: 0,
      },
      {
        x: 850 + rng.between(-20, 20),
        timer: 3 + rng.between(0, 3),
        phase: 'idle',
        phaseT: 0,
      },
    ];
  }
  /** Sample the terrain height at x (Catmull-Rom through the control points). */
  height(x) {
    const knots = this.controls;
    if (x <= knots[0].x) return knots[0].y;
    if (x >= knots[knots.length - 1].x) return knots[knots.length - 1].y;
    let seg = 0;
    while (seg < knots.length - 2 && knots[seg + 1].x < x) seg += 1;
    const a = knots[Math.max(0, seg - 1)];
    const b = knots[seg];
    const c = knots[seg + 1];
    const d = knots[Math.min(knots.length - 1, seg + 2)];
    const u = (x - b.x) / (c.x - b.x || 1);
    const u2 = u * u;
    const u3 = u2 * u;
    return 0.5 * (2 * b.y + (-a.y + c.y) * u + (2 * a.y - 5 * b.y + 4 * c.y - d.y) * u2 + (-a.y + 3 * b.y - 3 * c.y + d.y) * u3);
  }
  /** The spline tangent angle at x, for the rover's tilt. */
  slope(x) {
    const low = this.height(Math.max(0, x - 8));
    const high = this.height(Math.min(PLAYFIELD.width, x + 8));
    return Math.atan2(high - low, 16);
  }
}

/** Builds the whole sector from a seed: worlds, the relic, the conduit, the starfield
 *  and the surface profiles for the three survey worlds. */
class SectorBuilder {
  constructor(seed) {
    this.seed = seed;
    this.rng = makeRng(seed);
  }
  build() {
    const worlds = WORLD_DEFS.map((def) => new WorldBody(def));
    const relic = {
      x: RELIC_DEF.x,
      y: RELIC_DEF.y,
      radius: RELIC_DEF.radius,
      data: RELIC_DEF.data,
      found: false,
    };
    const conduit = new ShortcutConduit();
    const stars = [];
    for (let i = 0; i < 150; i += 1) {
      stars.push({
        x: this.rng.between(0, PLAYFIELD.width),
        y: this.rng.between(0, PLAYFIELD.height),
        r: 0.6 + this.rng.draw() * 1.6,
        tw: this.rng.between(0, Math.PI * 2),
      });
    }
    const profiles = {};
    for (const id of ['velmira', 'thessal', 'orrok']) {
      profiles[id] = new TerrainProfile(id, this.rng);
    }
    return { worlds, relic, conduit, stars, profiles, seed: this.seed };
  }
}

/** Find a world by id in a generated sector. */
function findWorld(sector, id) {
  for (const w of sector.worlds) {
    if (w.id === id) return w;
  }
  return null;
}

/** The survey worlds only, in chart order. */
function surveyList(sector) {
  return sector.worlds.filter((w) => w.survey);
}
