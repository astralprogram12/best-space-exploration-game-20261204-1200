// Flight physics: the ship's thrust and damped inertia, the predicted trajectory arc (bent by
// gravity wells), and the relic shortcut jump. Pure functions of state — no drawing here.

/** The ship: position, velocity, facing angle and invulnerability timer. */
class ShipController {
  constructor() {
    this.reset(110, 380);
  }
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
    for (const w of sector.worlds) {
      if (!w.gravity) continue;
      const dx = w.x - x;
      const dy = w.y - y;
      const d2 = dx * dx + dy * dy;
      const d = Math.sqrt(d2);
      if (d < w.r + 4 || d > 420) continue;
      const a = GRAVITY / Math.max(d2, 900);
      gx += (dx / d) * a;
      gy += (dy / d) * a;
    }
    return { x: gx, y: gy };
  }
  /** One fixed step: thrust, gravity, damping, clamping to the sector. */
  step(dt, steer, sector, burningFuel) {
    const ax = steer.x * SHIP.thrust;
    const ay = steer.y * SHIP.thrust;
    this.thrusting = ax !== 0 || ay !== 0;
    const g = ShipController.gravityAt(sector, this.x, this.y);
    this.vx += (ax + g.x) * dt;
    this.vy += (ay + g.y) * dt;
    this.vx *= SHIP.damp;
    this.vy *= SHIP.damp;
    const speed = Math.hypot(this.vx, this.vy);
    if (speed > SHIP.maxSpeed) {
      this.vx = (this.vx / speed) * SHIP.maxSpeed;
      this.vy = (this.vy / speed) * SHIP.maxSpeed;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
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
 * gravity, and return the dotted path. The arc bends around gravity wells, so the pilot can
 * see a slingshot before committing.
 */
function computeTrajectoryArc(sector, ship, steps, dt) {
  const points = [];
  let x = ship.x;
  let y = ship.y;
  let vx = ship.vx;
  let vy = ship.vy;
  for (let i = 0; i < steps; i += 1) {
    const g = ShipController.gravityAt(sector, x, y);
    vx += g.x * dt;
    vy += g.y * dt;
    vx *= SHIP.damp;
    vy *= SHIP.damp;
    x += vx * dt;
    y += vy * dt;
    if (x < 0 || x > FIELD.width || y < 0 || y > FIELD.height) break;
    // Route the predicted path over gravity wells: a point that would pierce a planet's
    // disc is lifted to just above its limb on a smooth cosine bump centred on the world,
    // so the arc reads as a gravity-assist slingshot instead of a line through the planet.
    let py = y;
    for (const w of sector.worlds) {
      if (!w.gravity) continue;
      const dx = Math.abs(x - w.x);
      const span = w.r + 34;
      if (dx >= span) continue;
      const limbTop = w.y - w.r - 8;
      if (py <= limbTop) continue;
      const fall = Math.cos((dx / span) * Math.PI / 2);
      py -= (py - limbTop) * fall;
    }
    points.push({ x, y: py });
  }
  return points;
}

/**
 * The relic shortcut: once the relic is found, jump the ship along the conduit to the next
 * uncharted survey world (or the Core when all three are charted). Returns the world jumped to,
 * or null when the shortcut is not open.
 */
function engageRelicShortcut(sector, ship, progress) {
  if (!progress.relicFound) return null;
  const targets = surveyWorlds(sector).filter((w) => !w.charted);
  let target = null;
  if (targets.length > 0) {
    // The nearest uncharted survey world ahead of the ship.
    let bestD = Infinity;
    for (const w of targets) {
      const d = Math.hypot(w.x - ship.x, w.y - ship.y);
      if (d < bestD) {
        bestD = d;
        target = w;
      }
    }
  } else {
    target = findWorld(sector, 'core');
  }
  if (!target) return null;
  ship.x = target.x - target.r - 70;
  ship.y = target.y;
  ship.vx = 0;
  ship.vy = 0;
  return target;
}
