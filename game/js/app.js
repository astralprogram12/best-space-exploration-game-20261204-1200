// HELIX DRIFT — app.js. The main loop, mode switching and the per-mode updates.
// Modes: flight (thrust + gravity + trajectory arc), chart (sector map + fuel ring +
// shortcut lane), surface (3-node spline diorama drill). Screens: title, play,
// paused, over, complete. The HUD is DOM and identical in every mode; the canvas
// paints the world underneath it.

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
const titleCard = document.getElementById('title-panel');
const overCard = document.getElementById('over-panel');
const overHeading = document.getElementById('over-title');
const overStats = document.getElementById('over-lines');
const bestLine = document.getElementById('best-line');

// A ?seed= in the URL replays an exact sector; without one the sector is random.
const query = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(query.get('seed') || '', 10);
const sectorSeed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const MAX_STEP = 0.25;

/** Build a fresh game from a seed. */
function buildGame(seedValue) {
  const sector = new SectorBuilder(seedValue).build();
  const state = new PlayState();
  const ship = new ShipPilot();
  const rng = makeRng(seedValue ^ 0x9e3779b9);
  const pools = makePools();
  return {
    sector, state, ship, rng,
    asteroids: pools.asteroids, shards: pools.shards, fuelcells: pools.fuelcells,
    surfaceRig: null, surfaceWorld: null, trajectory: [],
    nearWorld: null, prompt: '', screen: 'title',
    asteroidTimer: 0.5, shardTimer: 1, fuelTimer: 4, drillTickTimer: 0,
  };
}

const game = buildGame(sectorSeed);
const controls = new ControlPad(canvas);
const hud = new HudPanel(document);
const sound = new SoundSynth();
const spaceView = new SpaceView(canvas);
const surfaceView = new SurfaceView(canvas);
const chartView = new ChartView(canvas);
let bestScore = loadBest();

function loadBest() {
  try {
    return parseInt(window.localStorage.getItem(BEST_SAVE_KEY) || '0', 10) || 0;
  } catch {
    return 0;
  }
}

function storeBest(value) {
  try {
    window.localStorage.setItem(BEST_SAVE_KEY, String(value));
  } catch {
    // Storage can be off: the best survey then lasts this visit only.
  }
}

function currentScore() {
  return game.state.ledger.points;
}

function say(message) {
  statusLine.textContent = message;
}

// ---------- mode switching ----------

function closestSurvey() {
  let pick = null;
  let pickD = Infinity;
  for (const w of surveyList(game.sector)) {
    if (w.charted) continue;
    const d = Math.hypot(game.ship.x - w.x, game.ship.y - w.y);
    if (d < w.ringRadius && d < pickD) {
      pickD = d;
      pick = w;
    }
  }
  return pick;
}

function touchDown(world) {
  game.surfaceWorld = world;
  game.surfaceRig = new SurfaceDioramaRig(game.sector, world.id);
  game.state.mode = 'surface';
  game.state.ledger.fillTank();
  sound.touchdown();
  game.state.log.add(game.state.elapsed, 'Landed on ' + world.name + ' — ' + world.kind);
  say('Landed on ' + world.name + '. Drill the three nodes.');
}

function depart() {
  const world = game.surfaceWorld;
  game.state.mode = 'flight';
  game.surfaceRig = null;
  game.surfaceWorld = null;
  // The ship just left a world: the approach-ring target is stale until the next
  // flight step recomputes it. Clear it here so a caller that checks nearWorld does
  // not read the departed world.
  game.nearWorld = null;
  game.state.ledger.fillTank();
  sound.touchdown();
  if (world) game.state.log.add(game.state.elapsed, 'Lifted off from ' + world.name + ' — tanks full');
  say('Lifted off. Tanks full.');
}

/** Request a mode: flight, chart or surface. Returns true when the switch happened. */
function switchMode(mode) {
  const state = game.state;
  if (state.mode === mode) return true;
  if (mode === 'flight') {
    if (state.mode === 'surface') {
      if (game.surfaceWorld && !game.surfaceWorld.charted) {
        game.prompt = 'Drill all 3 nodes to chart this world before lift-off';
        return false;
      }
      depart();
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
    const world = closestSurvey();
    if (!world) {
      game.prompt = 'Fly into a survey world’s ring to land';
      return false;
    }
    touchDown(world);
    return true;
  }
  return false;
}

function endGame(reason) {
  const state = game.state;
  state.over = true;
  state.overReason = reason;
  game.screen = 'over';
  sound.gameOverSound();
  if (currentScore() > bestScore) {
    bestScore = currentScore();
    storeBest(bestScore);
  }
  overHeading.textContent = reason;
  overStats.textContent = 'ORE ' + state.ledger.ore + '   DATA ' + state.ledger.data + '   BEST ' + bestScore;
  overCard.classList.add('show');
  say(reason + '. Ore ' + state.ledger.ore + ', data ' + state.ledger.data + '. Best ' + bestScore + '.');
}

function finishGame() {
  const state = game.state;
  game.screen = 'complete';
  sound.fanfare();
  if (currentScore() > bestScore) {
    bestScore = currentScore();
    storeBest(bestScore);
  }
  say('Core charted. Ore ' + state.ledger.ore + ', data ' + state.ledger.data + '. Best ' + bestScore + '.');
}

// ---------- per-mode updates ----------

function tickFlight(dt, steer, actions) {
  const state = game.state;
  const ship = game.ship;
  if (controls.mouse.within) ship.pointAt(controls.mouse.px, controls.mouse.py);
  const burning = ship.advance(dt, steer, game.sector, true);
  state.ledger.spendFuel((burning ? SHIP_TUNE.fuelBurn : 0) * dt + FUEL_TUNE.drain * dt);
  if (state.ledger.fuel <= 0) {
    endGame('OUT OF FUEL');
    return;
  }
  // Spawning.
  game.asteroidTimer -= dt;
  if (game.asteroidTimer <= 0) {
    spawnRock();
    game.asteroidTimer += ROCK_TUNE.interval + game.rng.draw() * ROCK_TUNE.intervalJitter;
  }
  game.shardTimer -= dt;
  if (game.shardTimer <= 0) {
    spawnDataShard();
    game.shardTimer += SHARD_TUNE.interval + game.rng.draw() * SHARD_TUNE.intervalJitter;
  }
  game.fuelTimer -= dt;
  if (game.fuelTimer <= 0) {
    spawnCell();
    game.fuelTimer += CELL_TUNE.interval + game.rng.draw() * CELL_TUNE.intervalJitter;
  }
  // Asteroids.
  for (const a of game.asteroids) {
    if (!a.active) continue;
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.rot += a.spin * dt;
    if (a.x < -60 || a.x > PLAYFIELD.width + 60 || a.y < -60 || a.y > PLAYFIELD.height + 60) {
      a.active = false;
      continue;
    }
    if (Math.hypot(a.x - ship.x, a.y - ship.y) < a.r + SHIP_TUNE.radius && ship.invulnerable === 0) {
      a.active = false;
      state.ledger.takeHit(1);
      ship.invulnerable = SHIP_TUNE.invulnerable;
      sound.thud();
      if (state.ledger.hull <= 0) {
        endGame('HULL BREACH');
        return;
      }
    }
  }
  // Shards.
  for (const s of game.shards) {
    if (!s.active) continue;
    s.bob += dt * 2;
    if (Math.hypot(s.x - ship.x, s.y - ship.y) < SHARD_TUNE.radius + SHIP_TUNE.radius) {
      s.active = false;
      state.ledger.gainData(1);
      sound.shardPop();
      if (state.ledger.data === 1) state.log.add(state.elapsed, 'DATA shard recovered (+1 DATA)');
      else if (state.ledger.data % 10 === 0) state.log.add(state.elapsed, 'DATA shard recovered (' + state.ledger.data + ' DATA)');
    }
  }
  // Fuel cells.
  for (const f of game.fuelcells) {
    if (!f.active) continue;
    f.bob += dt * 2;
    if (Math.hypot(f.x - ship.x, f.y - ship.y) < CELL_TUNE.radius + SHIP_TUNE.radius) {
      f.active = false;
      state.ledger.topUpFuel(CELL_TUNE.cell);
      sound.fuelHum();
      state.log.add(state.elapsed, 'Fuel cell recovered (+' + CELL_TUNE.cell + ' FUEL)');
    }
  }
  // The relic.
  const relic = game.sector.relic;
  if (!relic.found && Math.hypot(relic.x - ship.x, relic.y - ship.y) < relic.radius + SHIP_TUNE.radius) {
    relic.found = true;
    game.sector.conduit.activate();
    state.progress.relicFound = true;
    state.ledger.gainData(relic.data);
    sound.relicShimmer();
    state.log.add(state.elapsed, 'HELIX RELIC charted — shortcut open (+' + relic.data + ' DATA)');
  }
  // Approach ring + landing.
  game.nearWorld = closestSurvey();
  // Rev 5: in close-camera mode the predicted arc lifts over THESSAL's hero display
  // radius with a 4.5-unit crest — the exact value that threads the arc between the
  // hero's name tag and the disc (see flight-physics.js; probe-verified).
  game.trajectory = computeTrajectoryArc(game.sector, ship, 40, 1 / 30,
    game.closeFlightCam ? { thessal: THESSAL_HERO_R } : null,
    game.closeFlightCam ? 4.5 : undefined);
  // Prompt.
  if (game.nearWorld) game.prompt = 'PRESS [3] TO LAND ON ' + game.nearWorld.name;
  else if (!relic.found && Math.hypot(relic.x - ship.x, relic.y - ship.y) < 150) game.prompt = 'HELIX RELIC near — fly closer to chart it';
  else if (state.progress.relicFound) game.prompt = 'Press [R] for the relic shortcut jump';
  else game.prompt = '';
  // Shortcut.
  if (actions & ACT_JUMP) {
    const target = fireRelicJump(game.sector, ship, state.progress);
    if (target) {
      sound.jumpSweep();
      state.log.add(state.elapsed, 'Shortcut jump — ' + target.name);
    }
  }
  if (actions & ACT_LAND) switchMode('surface');
  if (actions & ACT_MAP) switchMode('chart');
}

function tickChart(dt, actions) {
  const state = game.state;
  game.prompt = 'Click a world to read it  ·  [1] fly  ·  [3] land in a ring';
  const click = controls.takeTap();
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
  if (actions & ACT_FLY) switchMode('flight');
  if (actions & ACT_LAND) switchMode('surface');
  if (actions & ACT_JUMP) {
    const target = fireRelicJump(game.sector, game.ship, state.progress);
    if (target) {
      sound.jumpSweep();
      state.log.add(state.elapsed, 'Shortcut jump — ' + target.name);
    }
  }
}

function tickSurface(dt, steer, actions, drilling) {
  const state = game.state;
  const rig = game.surfaceRig;
  if (!rig) {
    state.mode = 'flight';
    return;
  }
  const event = rig.advance(dt, steer.x, drilling, game.rng);
  // Drill tick sound while the beam is on.
  if (rig.rover.drillNode >= 0) {
    game.drillTickTimer -= dt;
    if (game.drillTickTimer <= 0) {
      sound.drillClick();
      game.drillTickTimer = 0.15;
    }
  }
  if (event.indexOf('drilled:') === 0) {
    const idx = parseInt(event.slice(8), 10);
    const node = rig.profile.nodes[idx];
    state.ledger.gainOre(node.ore);
    sound.nodeChime();
    state.log.add(state.elapsed, 'Drilled ' + node.ore + ' ' + rig.world.oreName + ' at ' + rig.world.name);
  } else if (event.indexOf('charted:') === 0) {
    const idx = parseInt(event.slice(8), 10);
    const node = rig.profile.nodes[idx];
    if (node.ore > 0) state.ledger.gainOre(node.ore);
    const world = rig.world;
    world.charted = true;
    state.progress.chartWorld(world.id);
    sound.nodeChime();
    state.log.add(state.elapsed, world.name + ' CHARTED — ' + world.find);
    if (node.id === 'relic') {
      // The relic cache: the first world opens the shortcut; later worlds log distinct
      // discoveries, so the log never repeats the same line across the survey.
      game.sector.relic.found = true;
      game.sector.conduit.activate();
      state.ledger.gainData(RELIC_DEF.data);
      sound.relicShimmer();
      if (!state.progress.relicFound) {
        state.progress.relicFound = true;
        state.log.add(state.elapsed, 'HELIX RELIC charted — shortcut open (+' + RELIC_DEF.data + ' DATA)');
      } else if (world.id === 'thessal') {
        state.log.add(state.elapsed, 'RELIC RELAY synced — conduit boosted (+' + RELIC_DEF.data + ' DATA)');
      } else if (world.id === 'orrok') {
        state.log.add(state.elapsed, 'CORE CIPHER unlocked — beacon locked (+' + RELIC_DEF.data + ' DATA)');
      } else {
        state.log.add(state.elapsed, 'RELIC CACHE synced — conduit boosted (+' + RELIC_DEF.data + ' DATA)');
      }
    }
    if (state.progress.finished) finishGame();
  } else if (event === 'geyser') {
    state.ledger.takeHit(1);
    game.ship.invulnerable = SHIP_TUNE.invulnerable;
    sound.thud();
    if (state.ledger.hull <= 0) {
      endGame('HULL BREACH');
      return;
    }
  }
  // Click a drill node to ride to it.
  const click = controls.takeTap();
  if (click) {
    for (let i = 0; i < rig.profile.nodes.length; i += 1) {
      const n = rig.profile.nodes[i];
      if (Math.abs(click.x - n.x) < 40 && Math.abs(click.y - rig.profile.height(n.x)) < 60) {
        rig.rover.driveTo(i);
        break;
      }
    }
  }
  // Digit keys 1/2/3 ride the rover to nodes 1/2/3; SPACE lifts off once charted.
  if (actions & ACT_FLY) rig.rover.driveTo(0);
  else if (actions & ACT_MAP) rig.rover.driveTo(1);
  else if (actions & ACT_LAND) rig.rover.driveTo(2);
  if (actions & ACT_OK && rig.world.charted) depart();
  // Prompt.
  if (rig.world.charted) game.prompt = 'NODE CHARTED — press SPACE to lift off';
  else if (rig.rover.drillNode >= 0) game.prompt = 'DRILLING… hold SPACE / pointer';
  else game.prompt = 'Click a node or press 1 / 2 / 3 to ride  ·  hold SPACE to drill';
}

// ---------- screens ----------

function beginGame() {
  const fresh = buildGame(sectorSeed);
  Object.assign(game, fresh);
  game.screen = 'play';
  titleCard.classList.remove('show');
  overCard.classList.remove('show');
  say('Survey launched. Chart the three worlds.');
}

function showMenu() {
  game.screen = 'title';
  titleCard.classList.add('show');
  bestLine.textContent = 'BEST ' + bestScore;
  say('Helix Drift. Press Space or click to launch the survey.');
}

// ---------- main loop ----------

let bank = 0;
let prevTime = 0;
let isPaused = false;

function loop(now) {
  // Step mode holds the loop: the simulation advances only when stepped from outside
  // (a deterministic replay driver), so the loop never races an external driver.
  if (game.stepMode) return;
  requestAnimationFrame(loop);
  if (!prevTime) prevTime = now;
  bank += Math.min((now - prevTime) / 1000, MAX_STEP);
  prevTime = now;
  const actions = controls.takeQueued();
  if (actions & ACT_MUTE) sound.flipMute();
  sound.unlock();
  if (game.screen === 'title') {
    // The title backdrop: the ship cruises gently across the sector on its own.
    game.state.elapsed += TICK;
    game.ship.x += 14 * TICK;
    game.ship.angle = 0;
    if (game.ship.x > PLAYFIELD.width - 40) game.ship.x = 40;
    if (actions & ACT_OK) beginGame();
  } else if (game.screen === 'play') {
    if (actions & ACT_PAUSE) {
      isPaused = true;
      game.screen = 'paused';
      say('Paused.');
    } else {
      // One-shot actions go to the first step only, so a mode switch is never applied twice.
      let firstStep = true;
      while (bank >= TICK) {
        advanceGame(firstStep ? actions : 0);
        firstStep = false;
        bank -= TICK;
      }
    }
  } else if (game.screen === 'paused') {
    bank = 0;
    if (actions & (ACT_PAUSE | ACT_OK)) {
      isPaused = false;
      game.screen = 'play';
      say('Playing.');
    }
  } else if (game.screen === 'over' || game.screen === 'complete') {
    bank = 0;
    if (actions & ACT_OK) beginGame();
  }
  drawGame();
  hud.sync(game);
  if (game.screen === 'title') paintTitle();
}

function advanceGame(actions) {
  const state = game.state;
  state.elapsed += TICK;
  const steer = controls.direction();
  if (state.mode === 'flight') tickFlight(TICK, steer, actions);
  else if (state.mode === 'chart') tickChart(TICK, actions);
  else if (state.mode === 'surface') tickSurface(TICK, steer, actions, controls.isDrilling());
}

function drawGame() {
  const ctx = canvas.getContext('2d');
  const state = game.state;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = COLORS.backdrop;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(canvas.width / PLAYFIELD.width, canvas.height / PLAYFIELD.height);
  const ox = (canvas.width - PLAYFIELD.width * scale) / 2;
  const oy = (canvas.height - PLAYFIELD.height * scale) / 2;
  ctx.setTransform(scale, 0, 0, scale, ox, oy);
  if (state.mode === 'surface' && game.surfaceRig) surfaceView.draw(game);
  else if (state.mode === 'chart') chartView.draw(ctx, game.sector, game.ship, state.ledger, state.progress, state.elapsed);
  else spaceView.draw(game);
  if (game.screen === 'paused') {
    ctx.fillStyle = 'rgba(4,6,12,0.55)';
    ctx.fillRect(0, 0, PLAYFIELD.width, PLAYFIELD.height);
    const pausedFont = '26px ' + FONT;
    ctx.font = pausedFont;
    ctx.fillStyle = COLORS.text;
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED — press P to resume', PLAYFIELD.width / 2, PLAYFIELD.height / 2);
  }
}

/** The title backdrop: the flight view with the ship cruising on its own. */
function paintTitle() {
  // The flight view already draws the sector; the title panel (DOM) sits on the left.
}

// ---------- boot ----------

function fitCanvas() {
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(window.innerWidth * ratio);
  canvas.height = Math.round(window.innerHeight * ratio);
}

fitCanvas();
window.addEventListener('resize', fitCanvas);

// HUD mode buttons (the DOM switcher mirrors keys 1/2/3).
document.getElementById('hud-mode-flight').addEventListener('click', () => {
  if (game.screen === 'play') switchMode('flight');
});
document.getElementById('hud-mode-chart').addEventListener('click', () => {
  if (game.screen === 'play') switchMode('chart');
});
document.getElementById('hud-mode-surface').addEventListener('click', () => {
  if (game.screen === 'play') switchMode('surface');
});
document.getElementById('hud-relic').addEventListener('click', () => {
  if (game.screen !== 'play') return;
  const target = fireRelicJump(game.sector, game.ship, game.state.progress);
  if (target) {
    sound.jumpSweep();
    game.state.log.add(game.state.elapsed, 'Shortcut jump — ' + target.name);
  }
});

showMenu();
requestAnimationFrame(loop);
