// Flight physics: the ship's thrust and damped inertia, the predicted trajectory arc
// (bent by gravity wells), and the relic shortcut jump. Pure functions of state —
// no drawing here.

/** The ship: position, velocity, facing angle and invulnerability timer. */
class ShipPilot {
  constructor() {
    this.place(110, 380);
  }
  place(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.angle = -Math.PI / 2;
    this.invulnerable = 0;
    this.thrusting = false;
  }
  /** Gravity from every gravity well, as an acceleration vector at (x, y). */
  static pullAt(sector, x, y) {
    let pullX = 0;
    let pullY = 0;
    for (const w of sector.worlds) {
      if (!w.gravity) continue;
      const dx = w.x - x;
      const dy = w.y - y;
      const d2 = dx * dx + dy * dy;
      const d = Math.sqrt(d2);
      if (d < w.r + 4 || d > 420) continue;
      const a = GRAVITY_CONST / Math.max(d2, 900);
      pullX += (dx / d) * a;
      pullY += (dy / d) * a;
    }
    return { x: pullX, y: pullY };
  }
  /** One fixed step: thrust, gravity, damping, clamping to the sector. */
  advance(dt, steer, sector, burningFuel) {
    const ax = steer.x * SHIP_TUNE.thrust;
    const ay = steer.y * SHIP_TUNE.thrust;
    this.thrusting = ax !== 0 || ay !== 0;
    const pull = ShipPilot.pullAt(sector, this.x, this.y);
    this.vx += (ax + pull.x) * dt;
    this.vy += (ay + pull.y) * dt;
    this.vx *= SHIP_TUNE.damp;
    this.vy *= SHIP_TUNE.damp;
    const speed = Math.hypot(this.vx, this.vy);
    if (speed > SHIP_TUNE.maxSpeed) {
      this.vx = (this.vx / speed) * SHIP_TUNE.maxSpeed;
      this.vy = (this.vy / speed) * SHIP_TUNE.maxSpeed;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    // Soft walls: the sector edge pushes the ship back in.
    if (this.x < 20) {
      this.x = 20;
      this.vx = Math.abs(this.vx) * 0.5;
    }
    if (this.x > PLAYFIELD.width - 20) {
      this.x = PLAYFIELD.width - 20;
      this.vx = -Math.abs(this.vx) * 0.5;
    }
    if (this.y < 54) {
      this.y = 54;
      this.vy = Math.abs(this.vy) * 0.5;
    }
    if (this.y > PLAYFIELD.height - 20) {
      this.y = PLAYFIELD.height - 20;
      this.vy = -Math.abs(this.vy) * 0.5;
    }
    // Face the velocity when moving; face the mouse when the mouse aims (set by the caller).
    if (speed > 24) this.angle = Math.atan2(this.vy, this.vx);
    if (this.invulnerable > 0) this.invulnerable = Math.max(0, this.invulnerable - dt);
    if (this.thrusting && burningFuel) return true;
    return false;
  }
  /** Aim the nose at a point (mouse aim). */
  pointAt(x, y) {
    this.angle = Math.atan2(y - this.y, x - this.x);
  }
}

/**
 * The predicted trajectory arc: simulate the ship forward with its current velocity
 * plus gravity, and return the dotted path. The arc bends around gravity wells, so
 * the pilot can see a slingshot before committing.
 * `liftRadii` (optional, id -> radius) lets a caller lift the arc over a world's
 * DISPLAY radius instead of its physics radius — the close flight camera draws
 * THESSAL at a hero display radius, and the arc must slingshot over the hero's
 * limb, not through its face. Ship motion is untouched: this only shapes the
 * predicted-path drawing.
 * `liftMargin` (optional, world units, default 8) is how far above a world's limb
 * the arc crests. The close camera's hero lift passes 4.5 — a precise value, not a
 * guess: the hero's name tag sits 12 units above the display limb and the arc dots
 * (radius 3) must thread the band between the tag's box bottom (limb − 8.85) and the
 * disc top (limb). Margin 8 put the crest at limb − 8, grazing the tag; margin 18
 * lifted the crest into the tag itself. Margin 4.5 clamps the crest at limb − 4.5,
 * clearing the tag box by ~2.3 screen px and the disc by ~2.6 (probe-verified);
 * the glyphs themselves clear by ~7.7 px, since caps text has no descenders.
 */
function computeTrajectoryArc(sector, ship, steps, dt, liftRadii, liftMargin) {
  const path = [];
  let px = ship.x;
  let py = ship.y;
  let pvx = ship.vx;
  let pvy = ship.vy;
  for (let i = 0; i < steps; i += 1) {
    const pull = ShipPilot.pullAt(sector, px, py);
    pvx += pull.x * dt;
    pvy += pull.y * dt;
    pvx *= SHIP_TUNE.damp;
    pvy *= SHIP_TUNE.damp;
    px += pvx * dt;
    py += pvy * dt;
    if (px < 0 || px > PLAYFIELD.width || py < 0 || py > PLAYFIELD.height) break;
    // Route the predicted path over gravity wells: a point that would pierce a
    // planet's disc is lifted to just above its limb on a smooth cosine bump
    // centred on the world, so the arc reads as a gravity-assist slingshot instead
    // of a line through the planet. The limb used is the DISPLAY radius when the
    // caller supplies one (Rev 5 hero).
    let liftedY = py;
    for (const w of sector.worlds) {
      if (!w.gravity) continue;
      const liftR = (liftRadii && liftRadii[w.id]) || w.r;
      const offX = Math.abs(px - w.x);
      const reach = liftR + 34;
      if (offX >= reach) continue;
      const crestTop = w.y - liftR - (liftMargin || 8);
      if (liftedY <= crestTop) continue;
      const ease = Math.cos((offX / reach) * Math.PI / 2);
      liftedY -= (liftedY - crestTop) * ease;
    }
    path.push({ x: px, y: liftedY });
  }
  return path;
}

/**
 * The relic shortcut: once the relic is found, jump the ship along the conduit to
 * the next uncharted survey world (or the Core when all three are charted). Returns
 * the world jumped to, or null when the shortcut is not open.
 */
function fireRelicJump(sector, ship, progress) {
  if (!progress.relicFound) return null;
  const open = surveyList(sector).filter((w) => !w.charted);
  let pick = null;
  if (open.length > 0) {
    // The nearest uncharted survey world ahead of the ship.
    let best = Infinity;
    for (const w of open) {
      const dist = Math.hypot(w.x - ship.x, w.y - ship.y);
      if (dist < best) {
        best = dist;
        pick = w;
      }
    }
  } else {
    pick = findWorld(sector, 'core');
  }
  if (!pick) return null;
  ship.x = pick.x - pick.r - 70;
  ship.y = pick.y;
  ship.vx = 0;
  ship.vy = 0;
  return pick;
}
