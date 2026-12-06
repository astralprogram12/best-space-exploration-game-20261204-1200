// Sector entities: the flight view's drifting hazards and pickups — asteroids, data
// shards, fuel cells. Fixed pools, so the game never allocates after boot. The spawners
// read the live game (sector, ship, rng), so every spawn is a function of real state.

/** Fixed pool sizes: the game never allocates after boot. */
const ASTEROID_POOL = 20;
const SHARD_POOL = 14;
const FUELCELL_POOL = 5;

/** Build the three fixed entity pools (inactive slots, filled in as the survey runs). */
function createEntityPools() {
  const rocks = [];
  for (let i = 0; i < ASTEROID_POOL; i += 1) rocks.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, r: 0, spin: 0, rot: 0 });
  const shards = [];
  for (let i = 0; i < SHARD_POOL; i += 1) shards.push({ active: false, x: 0, y: 0, bob: 0 });
  const cells = [];
  for (let i = 0; i < FUELCELL_POOL; i += 1) cells.push({ active: false, x: 0, y: 0, bob: 0 });
  return { asteroids: rocks, shards, fuelcells: cells };
}

/** The first free slot in a pool, or null when it is full. */
function freeSlot(pool) {
  for (let i = 0; i < pool.length; i += 1) if (!pool[i].active) return pool[i];
  return null;
}

/** An asteroid drifts in from an edge, aimed roughly at the ship. */
function spawnAsteroid() {
  const rock = freeSlot(game.asteroids);
  if (!rock) return;
  const side = game.rng.int(0, 3);
  let sx;
  let sy;
  if (side === 0) {
    sx = -30;
    sy = game.rng.range(0, FIELD.height);
  } else if (side === 1) {
    sx = FIELD.width + 30;
    sy = game.rng.range(0, FIELD.height);
  } else if (side === 2) {
    sx = game.rng.range(0, FIELD.width);
    sy = -30;
  } else {
    sx = game.rng.range(0, FIELD.width);
    sy = FIELD.height + 30;
  }
  rock.active = true;
  rock.x = sx;
  rock.y = sy;
  const hx = game.ship.x;
  const hy = game.ship.y;
  const dist = Math.hypot(hx - sx, hy - sy) || 1;
  const speed = ASTEROID.speed + game.rng.range(0, ASTEROID.speedJitter);
  rock.vx = ((hx - sx) / dist) * speed + game.rng.range(-30, 30);
  rock.vy = ((hy - sy) / dist) * speed + game.rng.range(-30, 30);
  rock.r = ASTEROID.minRadius + game.rng.next() * (ASTEROID.maxRadius - ASTEROID.minRadius);
  rock.spin = game.rng.range(-1.2, 1.2);
  rock.rot = game.rng.range(0, Math.PI * 2);
}

/** A data shard appears somewhere in the sector. */
function spawnShard() {
  const shard = freeSlot(game.shards);
  if (!shard) return;
  shard.active = true;
  shard.x = game.rng.range(60, FIELD.width - 60);
  shard.y = game.rng.range(70, FIELD.height - 60);
  shard.bob = game.rng.range(0, Math.PI * 2);
}

/** A fuel cell appears somewhere in the sector. */
function spawnFuelcell() {
  const cell = freeSlot(game.fuelcells);
  if (!cell) return;
  cell.active = true;
  cell.x = game.rng.range(60, FIELD.width - 60);
  cell.y = game.rng.range(70, FIELD.height - 60);
  cell.bob = game.rng.range(0, Math.PI * 2);
}
