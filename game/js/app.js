// HELIX DRIFT — app.js. The main loop, mode switching and the per-mode updates.
// Modes: flight (thrust + gravity + trajectory arc), chart (sector map + fuel ring + shortcut
// lane), surface (3-node spline diorama drill). Screens: title, play, paused, over, complete.
// The HUD is DOM and identical in every mode; the canvas paints the world underneath it.

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const titlePanel = document.getElementById('title-panel');
const overPanel = document.getElementById('over-panel');
const overTitle = document.getElementById('over-title');
const overLines = document.getElementById('over-lines');
const bestLine = document.getElementById('best-line');

// A ?seed= in the URL replays an exact sector; without one the sector is random.
const params = new URLSearchParams(window.location.search);
const urlSeed = Number.parseInt(params.get('seed') || '', 10);
const seed = Number.isInteger(urlSeed) ? urlSeed : Math.floor(Math.random() * 4294967296);

const MAX_FRAME = 0.25;

/** Build a fresh game from a seed. */
function createGame(seedValue) {
  const sector = new StarSystemGenerator(seedValue).generate();
  const state = new GameState();
  const ship = new ShipController();
  const rng = createRng(seedValue ^ 0x9e3779b9);
  const pools = createEntityPools();
  return {
    sector, state, ship, rng,
    asteroids: pools.asteroids, shards: pools.shards, fuelcells: pools.fuelcells,
    surfaceRig: null, surfaceWorld: null, trajectory: [],
    nearWorld: null, prompt: '', screen: 'title',
    asteroidTimer: 0.5, shardTimer: 1, fuelTimer: 4, drillTickTimer: 0,
  };
}

const game = createGame(seed);
const input = new InputController(canvas);
const hud = new HudController(document);
const audio = new AudioSynth();
const spaceRenderer = new SpaceRenderer(canvas);
const surfaceRenderer = new SurfaceRenderer(canvas);
const chartView = new StarChartView(canvas);
let best = readBest();

function readBest() {
  try {
    return parseInt(window.localStorage.getItem(BEST_KEY) || '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best survey then lasts this visit only.
  }
}

function surveyScore() {
  return game.state.ledger.score;
}

function announce(message) {
  statusEl.textContent = message;
}

// ---------- mode switching ----------

function nearestSurveyWorld() {
  let bestWorld = null;
  let bestD = Infinity;
  for (const w of surveyWorlds(game.sector)) {
    if (w.charted) continue;
    const d = Math.hypot(game.ship.x - w.x, game.ship.y - w.y);
    if (d < w.approachRadius && d < bestD) {
      bestD = d;
      bestWorld = w;
    }
  }
  return bestWorld;
}

function landOn(world) {
  game.surfaceWorld = world;
  game.surfaceRig = new SurfaceDioramaRig(game.sector, world.id);
  game.state.mode = 'surface';
  game.state.ledger.refuel();
  audio.land();
  game.state.log.add(game.state.elapsed, 'Landed on ' + world.name + ' — ' + world.kind);
  announce('Landed on ' + world.name + '. Drill the three nodes.');
}

function liftOff() {
  const world = game.surfaceWorld;
  game.state.mode = 'flight';
  game.surfaceRig = null;
  game.surfaceWorld = null;
  // The ship just left a world: the approach-ring target is stale until the next flight
  // step recomputes it. Clear it here so a caller that checks nearWorld does not read the
  // departed world.
  game.nearWorld = null;
  game.state.ledger.refuel();
  audio.land();
  if (world) game.state.log.add(game.state.elapsed, 'Lifted off from ' + world.name + ' — tanks full');
  announce('Lifted off. Tanks full.');
}

/** Request a mode: flight, chart or surface. Returns true when the switch happened. */
function requestMode(mode) {
  const state = game.state;
  if (state.mode === mode) return true;
  if (mode === 'flight') {
    if (state.mode === 'surface') {
      if (game.surfaceWorld && !game.surfaceWorld.charted) {
        game.prompt = 'Drill all 3 nodes to chart this world before lift-off';
        return false;
      }
      liftOff();
      return true;
    }
    state.mode = 'flight';
    return true;
  }
  if (mode === 'chart') {
    state.mode = 'chart';
    return true;
  }
  if (mode === 'surface') {
    const world = nearestSurveyWorld();
    if (!world) {
      game.prompt = 'Fly into a survey world’s ring to land';
      return false;
    }
    landOn(world);
    return true;
  }
  return false;
}

function gameOver(reason) {
  const state = game.state;
  state.over = true;
  state.overReason = reason;
  game.screen = 'over';
  audio.over();
  if (surveyScore() > best) {
    best = surveyScore();
    saveBest(best);
  }
  overTitle.textContent = reason;
  overLines.textContent = 'ORE ' + state.ledger.ore + '   DATA ' + state.ledger.data + '   BEST ' + best;
  overPanel.classList.add('show');
  announce(reason + '. Ore ' + state.ledger.ore + ', data ' + state.ledger.data + '. Best ' + best + '.');
}

function completeGame() {
  const state = game.state;
  game.screen = 'complete';
  audio.complete();
  if (surveyScore() > best) {
    best = surveyScore();
    saveBest(best);
  }
  announce('Core charted. Ore ' + state.ledger.ore + ', data ' + state.ledger.data + '. Best ' + best + '.');
}

// ---------- per-mode updates ----------

function updateFlight(dt, steer, actions) {
  const state = game.state;
  const ship = game.ship;
  if (input.mouse.inside) ship.aimAt(input.mouse.x, input.mouse.y);
  const burning = ship.step(dt, steer, game.sector, true);
  state.ledger.burnFuel((burning ? SHIP.fuelBurn : 0) * dt + FUEL.drain * dt);
  if (state.ledger.fuel <= 0) {
    gameOver('OUT OF FUEL');
    return;
  }
  // Spawning.
  game.asteroidTimer -= dt;
  if (game.asteroidTimer <= 0) {
    spawnAsteroid();
    game.asteroidTimer += ASTEROID.interval + game.rng.next() * ASTEROID.intervalJitter;
  }
  game.shardTimer -= dt;
  if (game.shardTimer <= 0) {
    spawnShard();
    game.shardTimer += SHARD.interval + game.rng.next() * SHARD.intervalJitter;
  }
  game.fuelTimer -= dt;
  if (game.fuelTimer <= 0) {
    spawnFuelcell();
    game.fuelTimer += FUELCELL.interval + game.rng.next() * FUELCELL.intervalJitter;
  }
  // Asteroids.
  for (const a of game.asteroids) {
    if (!a.active) continue;
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.rot += a.spin * dt;
    if (a.x < -60 || a.x > FIELD.width + 60 || a.y < -60 || a.y > FIELD.height + 60) {
      a.active = false;
      continue;
    }
    if (Math.hypot(a.x - ship.x, a.y - ship.y) < a.r + SHIP.radius && ship.invulnerable === 0) {
      a.active = false;
      state.ledger.damage(1);
      ship.invulnerable = SHIP.invulnerable;
      audio.hit();
      if (state.ledger.hull <= 0) {
        gameOver('HULL BREACH');
        return;
      }
    }
  }
  // Shards.
  for (const s of game.shards) {
    if (!s.active) continue;
    s.bob += dt * 2;
    if (Math.hypot(s.x - ship.x, s.y - ship.y) < SHARD.radius + SHIP.radius) {
      s.active = false;
      state.ledger.addData(1);
      audio.shard();
      if (state.ledger.data === 1) state.log.add(state.elapsed, 'DATA shard recovered (+1 DATA)');
      else if (state.ledger.data % 10 === 0) state.log.add(state.elapsed, 'DATA shard recovered (' + state.ledger.data + ' DATA)');
    }
  }
  // Fuel cells.
  for (const f of game.fuelcells) {
    if (!f.active) continue;
    f.bob += dt * 2;
    if (Math.hypot(f.x - ship.x, f.y - ship.y) < FUELCELL.radius + SHIP.radius) {
      f.active = false;
      state.ledger.addFuel(FUEL.cell);
      audio.fuel();
      state.log.add(state.elapsed, 'Fuel cell recovered (+' + FUEL.cell + ' FUEL)');
    }
  }
  // The relic.
  const relic = game.sector.relic;
  if (!relic.found && Math.hypot(relic.x - ship.x, relic.y - ship.y) < relic.radius + SHIP.radius) {
    relic.found = true;
    game.sector.conduit.activate();
    state.progress.relicFound = true;
    state.ledger.addData(relic.data);
    audio.relic();
    state.log.add(state.elapsed, 'HELIX RELIC charted — shortcut open (+' + relic.data + ' DATA)');
  }
  // Approach ring + landing.
  game.nearWorld = nearestSurveyWorld();
  game.trajectory = computeTrajectoryArc(game.sector, ship, 40, 1 / 30);
  // Prompt.
  if (game.nearWorld) game.prompt = 'PRESS [3] TO LAND ON ' + game.nearWorld.name;
  else if (!relic.found && Math.hypot(relic.x - ship.x, relic.y - ship.y) < 150) game.prompt = 'HELIX RELIC near — fly closer to chart it';
  else if (state.progress.relicFound) game.prompt = 'Press [R] for the relic shortcut jump';
  else game.prompt = '';
  // Shortcut.
  if (actions & ACTION_SHORTCUT) {
    const target = engageRelicShortcut(game.sector, ship, state.progress);
    if (target) {
      audio.shortcut();
      state.log.add(state.elapsed, 'Shortcut jump — ' + target.name);
    }
  }
  if (actions & ACTION_MODE_SURFACE) requestMode('surface');
  if (actions & ACTION_MODE_CHART) requestMode('chart');
}

function updateChart(dt, actions) {
  const state = game.state;
  game.prompt = 'Click a world to read it  ·  [1] fly  ·  [3] land in a ring';
  const click = input.takeClick();
  if (click) {
    let hit = null;
    let hitD = Infinity;
    for (const w of game.sector.worlds) {
      const d = Math.hypot(click.x - w.x, click.y - w.y);
      if (d < w.r + 24 && d < hitD) {
        hitD = d;
        hit = w;
      }
    }
    if (hit) chartView.setTarget(hit);
  }
  if (actions & ACTION_MODE_FLIGHT) requestMode('flight');
  if (actions & ACTION_MODE_SURFACE) requestMode('surface');
  if (actions & ACTION_SHORTCUT) {
    const target = engageRelicShortcut(game.sector, game.ship, state.progress);
    if (target) {
      audio.shortcut();
      state.log.add(state.elapsed, 'Shortcut jump — ' + target.name);
    }
  }
}

function updateSurface(dt, steer, actions, drilling) {
  const state = game.state;
  const rig = game.surfaceRig;
  if (!rig) {
    state.mode = 'flight';
    return;
  }
  const event = rig.step(dt, steer.x, drilling, game.rng);
  // Drill tick sound while the beam is on.
  if (rig.rover.drillNode >= 0) {
    game.drillTickTimer -= dt;
    if (game.drillTickTimer <= 0) {
      audio.drillTick();
      game.drillTickTimer = 0.15;
    }
  }
  if (event.indexOf('drilled:') === 0) {
    const idx = parseInt(event.slice(8), 10);
    const node = rig.profile.nodes[idx];
    state.ledger.addOre(node.ore);
    audio.nodeDone();
    state.log.add(state.elapsed, 'Drilled ' + node.ore + ' ' + rig.world.oreName + ' at ' + rig.world.name);
  } else if (event.indexOf('charted:') === 0) {
    const idx = parseInt(event.slice(8), 10);
    const node = rig.profile.nodes[idx];
    if (node.ore > 0) state.ledger.addOre(node.ore);
    const world = rig.world;
    world.charted = true;
    state.progress.chartWorld(world.id);
    audio.nodeDone();
    state.log.add(state.elapsed, world.name + ' CHARTED — ' + world.find);
    if (node.id === 'relic') {
      // The relic cache: the first world opens the shortcut; later worlds log distinct
      // discoveries, so the log never repeats the same line across the survey.
      game.sector.relic.found = true;
      game.sector.conduit.activate();
      state.ledger.addData(RELIC.data);
      audio.relic();
      if (!state.progress.relicFound) {
        state.progress.relicFound = true;
        state.log.add(state.elapsed, 'HELIX RELIC charted — shortcut open (+' + RELIC.data + ' DATA)');
      } else if (world.id === 'thessal') {
        state.log.add(state.elapsed, 'RELIC RELAY synced — conduit boosted (+' + RELIC.data + ' DATA)');
      } else if (world.id === 'orrok') {
        state.log.add(state.elapsed, 'CORE CIPHER unlocked — beacon locked (+' + RELIC.data + ' DATA)');
      } else {
        state.log.add(state.elapsed, 'RELIC CACHE synced — conduit boosted (+' + RELIC.data + ' DATA)');
      }
    }
    if (state.progress.complete) completeGame();
  } else if (event === 'geyser') {
    state.ledger.damage(1);
    game.ship.invulnerable = SHIP.invulnerable;
    audio.hit();
    if (state.ledger.hull <= 0) {
      gameOver('HULL BREACH');
      return;
    }
  }
  // Click a drill node to ride to it.
  const click = input.takeClick();
  if (click) {
    for (let i = 0; i < rig.profile.nodes.length; i += 1) {
      const n = rig.profile.nodes[i];
      if (Math.abs(click.x - n.x) < 40 && Math.abs(click.y - rig.profile.heightAt(n.x)) < 60) {
        rig.rover.goToNode(i);
        break;
      }
    }
  }
  // Digit keys 1/2/3 ride the rover to nodes 1/2/3; SPACE lifts off once charted.
  if (actions & ACTION_MODE_FLIGHT) rig.rover.goToNode(0);
  else if (actions & ACTION_MODE_CHART) rig.rover.goToNode(1);
  else if (actions & ACTION_MODE_SURFACE) rig.rover.goToNode(2);
  if (actions & ACTION_CONFIRM && rig.world.charted) liftOff();
  // Prompt.
  if (rig.world.charted) game.prompt = 'NODE CHARTED — press SPACE to lift off';
  else if (rig.rover.drillNode >= 0) game.prompt = 'DRILLING… hold SPACE / pointer';
  else game.prompt = 'Click a node or press 1 / 2 / 3 to ride  ·  hold SPACE to drill';
}

// ---------- screens ----------

function startGame() {
  const fresh = createGame(seed);
  Object.assign(game, fresh);
  game.screen = 'play';
  titlePanel.classList.remove('show');
  overPanel.classList.remove('show');
  announce('Survey launched. Chart the three worlds.');
}

function showTitle() {
  game.screen = 'title';
  titlePanel.classList.add('show');
  bestLine.textContent = 'BEST ' + best;
  announce('Helix Drift. Press Space or click to launch the survey.');
}

// ---------- main loop ----------

let accumulator = 0;
let last = 0;
let paused = false;

function frame(now) {
  // Step mode holds the loop: the simulation advances only when stepped from outside
  // (a deterministic replay driver), so the loop never races an external driver.
  if (game.stepMode) return;
  requestAnimationFrame(frame);
  if (!last) last = now;
  accumulator += Math.min((now - last) / 1000, MAX_FRAME);
  last = now;
  const actions = input.takeActions();
  if (actions & ACTION_MUTE) audio.toggleMute();
  audio.ensure();
  if (game.screen === 'title') {
    // The title backdrop: the ship cruises gently across the sector on its own.
    game.state.elapsed += STEP;
    game.ship.x += 14 * STEP;
    game.ship.angle = 0;
    if (game.ship.x > FIELD.width - 40) game.ship.x = 40;
    if (actions & ACTION_CONFIRM) startGame();
  } else if (game.screen === 'play') {
    if (actions & ACTION_PAUSE) {
      paused = true;
      game.screen = 'paused';
      announce('Paused.');
    } else {
      // One-shot actions go to the first step only, so a mode switch is never applied twice.
      let firstStep = true;
      while (accumulator >= STEP) {
        stepGame(firstStep ? actions : 0);
        firstStep = false;
        accumulator -= STEP;
      }
    }
  } else if (game.screen === 'paused') {
    accumulator = 0;
    if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
      paused = false;
      game.screen = 'play';
      announce('Playing.');
    }
  } else if (game.screen === 'over' || game.screen === 'complete') {
    accumulator = 0;
    if (actions & ACTION_CONFIRM) startGame();
  }
  drawGame();
  hud.sync(game);
  if (game.screen === 'title') drawTitleBackdrop();
}

function stepGame(actions) {
  const state = game.state;
  state.elapsed += STEP;
  const steer = input.steer();
  if (state.mode === 'flight') updateFlight(STEP, steer, actions);
  else if (state.mode === 'chart') updateChart(STEP, actions);
  else if (state.mode === 'surface') updateSurface(STEP, steer, actions, input.drilling());
}

function drawGame() {
  const ctx = canvas.getContext('2d');
  const state = game.state;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = PALETTE.backdrop;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
  const ox = (canvas.width - FIELD.width * scale) / 2;
  const oy = (canvas.height - FIELD.height * scale) / 2;
  ctx.setTransform(scale, 0, 0, scale, ox, oy);
  if (state.mode === 'surface' && game.surfaceRig) surfaceRenderer.draw(game);
  else if (state.mode === 'chart') chartView.draw(ctx, game.sector, game.ship, state.ledger, state.progress, state.elapsed);
  else spaceRenderer.draw(game);
  if (game.screen === 'paused') {
    ctx.fillStyle = 'rgba(4,6,12,0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.font = '26px ' + FONT;
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED — press P to resume', FIELD.width / 2, FIELD.height / 2);
  }
}

/** The title backdrop: the flight view with the ship cruising on its own. */
function drawTitleBackdrop() {
  // The flight view already draws the sector; the title panel (DOM) sits on the left.
}

// ---------- boot ----------

function resizeCanvas() {
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(window.innerWidth * ratio);
  canvas.height = Math.round(window.innerHeight * ratio);
}

resizeCanvas();
window.addEventListener('resize', resizeCanvas);

// HUD mode buttons (the DOM switcher mirrors keys 1/2/3).
document.getElementById('hud-mode-flight').addEventListener('click', () => {
  if (game.screen === 'play') requestMode('flight');
});
document.getElementById('hud-mode-chart').addEventListener('click', () => {
  if (game.screen === 'play') requestMode('chart');
});
document.getElementById('hud-mode-surface').addEventListener('click', () => {
  if (game.screen === 'play') requestMode('surface');
});
document.getElementById('hud-relic').addEventListener('click', () => {
  if (game.screen !== 'play') return;
  const target = engageRelicShortcut(game.sector, game.ship, game.state.progress);
  if (target) {
    audio.shortcut();
    game.state.log.add(game.state.elapsed, 'Shortcut jump — ' + target.name);
  }
});

showTitle();
requestAnimationFrame(frame);
