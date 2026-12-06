// Flight physics: the ship's thrust and damped inertia, the predicted trajectory arc
// (bent by gravity wells), and the relic shortcut jump. Pure functions of state — no
// drawing here.

/** The ship: position, velocity, facing angle and invulnerability timer. */
class ShipController {
  constructor() { this.reset(110, 380); }
  reset(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.angle = -Math.PI / 2;
    this.invulnerable = 0;
    this.thrusting = false;
  }
  /** Gravity from every gravity well, as an acceleration vector at (x, y). */
  static gravityAt(sector, x, y) {
    let gx = 0;
    let gy = 0;
    for (const world of sector.worlds) {
      if (!world.gravity) continue;
      const ox = world.x - x;
      const oy = world.y - y;
      const sq = ox * ox + oy * oy;
      const dist = Math.sqrt(sq);
      if (dist < world.r + 4 || dist > 420) continue;
      const acc = GRAVITY / Math.max(sq, 900);
      gx += (ox / dist) * acc;
      gy += (oy / dist) * acc;
    }
    return { x: gx, y: gy };
  }
  /** One fixed step: thrust, gravity, damping, clamping to the sector. */
  step(dt, steer, sector, burningFuel) {
    const thrustX = steer.x * SHIP.thrust;
    const thrustY = steer.y * SHIP.thrust;
    this.thrusting = thrustX !== 0 || thrustY !== 0;
    const pull = ShipController.gravityAt(sector, this.x, this.y);
    this.vx = this.vx + (thrustX + pull.x) * dt;
    this.vy = this.vy + (thrustY + pull.y) * dt;
    this.vx = this.vx * SHIP.damp;
    this.vy = this.vy * SHIP.damp;
    const speed = Math.hypot(this.vx, this.vy);
    if (speed > SHIP.maxSpeed) {
      this.vx = (this.vx / speed) * SHIP.maxSpeed;
      this.vy = (this.vy / speed) * SHIP.maxSpeed;
    }
    this.x = this.x + this.vx * dt;
    this.y = this.y + this.vy * dt;
    // Soft walls: the sector edge pushes the ship back in.
    if (this.x < 20) { this.x = 20; this.vx = Math.abs(this.vx) * 0.5; }
    if (this.x > FIELD.width - 20) { this.x = FIELD.width - 20; this.vx = -Math.abs(this.vx) * 0.5; }
    if (this.y < 54) { this.y = 54; this.vy = Math.abs(this.vy) * 0.5; }
    if (this.y > FIELD.height - 20) { this.y = FIELD.height - 20; this.vy = -Math.abs(this.vy) * 0.5; }
    // Face the velocity when moving; face the mouse when the mouse aims (set by the caller).
    if (speed > 24) this.angle = Math.atan2(this.vy, this.vx);
    if (this.invulnerable > 0) this.invulnerable = Math.max(0, this.invulnerable - dt);
    if (this.thrusting && burningFuel) return true;
    return false;
  }
  /** Aim the nose at a point (mouse aim). */
  aimAt(x, y) {
    this.angle = Math.atan2(y - this.y, x - this.x);
  }
}

/**
 * The predicted trajectory arc: simulate the ship forward with its current velocity plus
 * gravity, and return the dotted path. The arc bends around gravity wells, so the pilot
 * can see a slingshot before committing.
 * `liftRadii` (optional, id -> radius) lets a caller lift the arc over a world's DISPLAY
 * radius instead of its physics radius — the close flight camera draws THESSAL at a hero
 * display radius, and the arc must slingshot over the hero's limb, not through its face.
 * Ship motion is untouched: this only shapes the predicted-path drawing.
 * `liftMargin` (optional, world units, default 8) is how far above a world's limb the arc
 * crests. The close camera's hero lift passes 4.5 — a precise value, not a guess: the
 * hero's name tag sits 12 units above the display limb and the arc dots (radius 3) must
 * thread the band between the tag's box bottom (limb − 8.85) and the disc top (limb).
 * Margin 8 put the crest at limb − 8, grazing the tag; margin 18 lifted the crest into
 * the tag itself. Margin 4.5 clamps the crest at limb − 4.5, clearing the tag box by
 * ~2.3 screen px and the disc by ~2.6 (probe-verified); the glyphs themselves clear
 * by ~7.7 px, since caps text has no descenders.
 */
function computeTrajectoryArc(sector, ship, steps, dt, liftRadii, liftMargin) {
  const points = [];
  let cx = ship.x;
  let cy = ship.y;
  let cvx = ship.vx;
  let cvy = ship.vy;
  for (let i = 0; i < steps; i += 1) {
    const pull = ShipController.gravityAt(sector, cx, cy);
    cvx += pull.x * dt;
    cvy += pull.y * dt;
    cvx *= SHIP.damp;
    cvy *= SHIP.damp;
    cx += cvx * dt;
    cy += cvy * dt;
    if (cx < 0 || cx > FIELD.width || cy < 0 || cy > FIELD.height) break;
    // Route the predicted path over gravity wells: a point that would pierce a planet's
    // disc is lifted to just above its limb on a smooth cosine bump centred on the world,
    // so the arc reads as a gravity-assist slingshot instead of a line through the planet.
    // The limb used is the DISPLAY radius when the caller supplies one (Rev 5 hero).
    let lifted = cy;
    for (const world of sector.worlds) {
      if (!world.gravity) continue;
      const limb = (liftRadii && liftRadii[world.id]) || world.r;
      const gap = Math.abs(cx - world.x);
      const reach = limb + 34;
      if (gap >= reach) continue;
      const crest = world.y - limb - (liftMargin || 8);
      if (lifted <= crest) continue;
      const ease = Math.cos((gap / reach) * Math.PI / 2);
      lifted -= (lifted - crest) * ease;
    }
    points.push({ x: cx, y: lifted });
  }
  return points;
}

/**
 * The relic shortcut: once the relic is found, jump the ship along the conduit to the next
 * uncharted survey world (or the Core when all three are charted). Returns the world jumped
 * to, or null when the shortcut is not open.
 */
function engageRelicShortcut(sector, ship, progress) {
  if (!progress.relicFound) return null;
  const open = surveyWorlds(sector).filter((world) => !world.charted);
  let dest = null;
  if (open.length > 0) {
    // The nearest uncharted survey world ahead of the ship.
    let nearest = Infinity;
    for (const world of open) {
      const gap = Math.hypot(world.x - ship.x, world.y - ship.y);
      if (gap < nearest) {
        nearest = gap;
        dest = world;
      }
    }
  } else {
    dest = findWorld(sector, 'core');
  }
  if (!dest) return null;
  ship.x = dest.x - dest.r - 70;
  ship.y = dest.y;
  ship.vx = 0;
  ship.vy = 0;
  return dest;
}
