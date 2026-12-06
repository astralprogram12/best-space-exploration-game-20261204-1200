// Sector entities: the drifting hazards and pickups of the flight view — asteroids,
// data shards and fuel cells. Fixed pools: the game never allocates after boot. The
// spawners read the live game (sector, ship, rng) so every spawn is a function of
// real state.

/** Fixed pools: the game never allocates after boot. */
const ROCK_POOL = 20;
const DATA_POOL = 14;
const CELL_POOL = 5;

/** Build the three fixed entity pools (inactive slots, filled in as the survey runs). */
function makePools() {
  const rocks = [];
  for (let i = 0; i < ROCK_POOL; i += 1) {
    rocks.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, r: 0, spin: 0, rot: 0 });
  }
  const shards = [];
  for (let i = 0; i < DATA_POOL; i += 1) {
    shards.push({ active: false, x: 0, y: 0, bob: 0 });
  }
  const cells = [];
  for (let i = 0; i < CELL_POOL; i += 1) {
    cells.push({ active: false, x: 0, y: 0, bob: 0 });
  }
  return { asteroids: rocks, shards, fuelcells: cells };
}

/** The first free slot in a pool, or null when it is full. */
function freeCell(pool) {
  for (let i = 0; i < pool.length; i += 1) {
    if (!pool[i].active) return pool[i];
  }
  return null;
}

/** An asteroid drifts in from an edge, aimed roughly at the ship. */
function spawnRock() {
  const rock = freeCell(game.asteroids);
  if (!rock) return;
  const side = game.rng.whole(0, 3);
  const sx = side === 0 ? -30 : side === 1 ? PLAYFIELD.width + 30 : game.rng.between(0, PLAYFIELD.width);
  const sy = side === 2 ? -30 : side === 3 ? PLAYFIELD.height + 30 : game.rng.between(0, PLAYFIELD.height);
  rock.active = true;
  rock.x = sx;
  rock.y = sy;
  const aimX = game.ship.x;
  const aimY = game.ship.y;
  const dist = Math.hypot(aimX - sx, aimY - sy) || 1;
  const speed = ROCK_TUNE.speed + game.rng.between(0, ROCK_TUNE.speedJitter);
  rock.vx = ((aimX - sx) / dist) * speed + game.rng.between(-30, 30);
  rock.vy = ((aimY - sy) / dist) * speed + game.rng.between(-30, 30);
  rock.r = ROCK_TUNE.minRadius + game.rng.draw() * (ROCK_TUNE.maxRadius - ROCK_TUNE.minRadius);
  rock.spin = game.rng.between(-1.2, 1.2);
  rock.rot = game.rng.between(0, Math.PI * 2);
}

/** A data shard appears somewhere in the sector. */
function spawnDataShard() {
  const shard = freeCell(game.shards);
  if (!shard) return;
  shard.active = true;
  shard.x = game.rng.between(60, PLAYFIELD.width - 60);
  shard.y = game.rng.between(70, PLAYFIELD.height - 60);
  shard.bob = game.rng.between(0, Math.PI * 2);
}

/** A fuel cell appears somewhere in the sector. */
function spawnCell() {
  const cell = freeCell(game.fuelcells);
  if (!cell) return;
  cell.active = true;
  cell.x = game.rng.between(60, PLAYFIELD.width - 60);
  cell.y = game.rng.between(70, PLAYFIELD.height - 60);
  cell.bob = game.rng.between(0, Math.PI * 2);
}
