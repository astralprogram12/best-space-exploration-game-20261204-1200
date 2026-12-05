// Sector entities: the drifting hazards and pickups of the flight view — asteroids, data
// shards and fuel cells. Fixed pools: the game never allocates after boot. The spawners read
// the live game (sector, ship, rng) so every spawn is a function of real state.

/** Fixed pools: the game never allocates after boot. */
const ASTEROID_POOL = 20;
const SHARD_POOL = 14;
const FUELCELL_POOL = 5;

/** Build the three fixed entity pools (inactive slots, filled in as the survey runs). */
function createEntityPools() {
  const asteroids = [];
  for (let i = 0; i < ASTEROID_POOL; i += 1) asteroids.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, r: 0, spin: 0, rot: 0 });
  const shards = [];
  for (let i = 0; i < SHARD_POOL; i += 1) shards.push({ active: false, x: 0, y: 0, bob: 0 });
  const fuelcells = [];
  for (let i = 0; i < FUELCELL_POOL; i += 1) fuelcells.push({ active: false, x: 0, y: 0, bob: 0 });
  return { asteroids, shards, fuelcells };
}

/** The first free slot in a pool, or null when it is full. */
function freeSlot(pool) {
  for (let i = 0; i < pool.length; i += 1) if (!pool[i].active) return pool[i];
  return null;
}

/** An asteroid drifts in from an edge, aimed roughly at the ship. */
function spawnAsteroid() {
  const a = freeSlot(game.asteroids);
  if (!a) return;
  const edge = game.rng.int(0, 3);
  const x = edge === 0 ? -30 : edge === 1 ? FIELD.width + 30 : game.rng.range(0, FIELD.width);
  const y = edge === 2 ? -30 : edge === 3 ? FIELD.height + 30 : game.rng.range(0, FIELD.height);
  a.active = true;
  a.x = x;
  a.y = y;
  const tx = game.ship.x;
  const ty = game.ship.y;
  const d = Math.hypot(tx - x, ty - y) || 1;
  const sp = ASTEROID.speed + game.rng.range(0, ASTEROID.speedJitter);
  a.vx = ((tx - x) / d) * sp + game.rng.range(-30, 30);
  a.vy = ((ty - y) / d) * sp + game.rng.range(-30, 30);
  a.r = ASTEROID.minRadius + game.rng.next() * (ASTEROID.maxRadius - ASTEROID.minRadius);
  a.spin = game.rng.range(-1.2, 1.2);
  a.rot = game.rng.range(0, Math.PI * 2);
}

/** A data shard appears somewhere in the sector. */
function spawnShard() {
  const s = freeSlot(game.shards);
  if (!s) return;
  s.active = true;
  s.x = game.rng.range(60, FIELD.width - 60);
  s.y = game.rng.range(70, FIELD.height - 60);
  s.bob = game.rng.range(0, Math.PI * 2);
}

/** A fuel cell appears somewhere in the sector. */
function spawnFuelcell() {
  const f = freeSlot(game.fuelcells);
  if (!f) return;
  f.active = true;
  f.x = game.rng.range(60, FIELD.width - 60);
  f.y = game.rng.range(70, FIELD.height - 60);
  f.bob = game.rng.range(0, Math.PI * 2);
}
