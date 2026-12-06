// HELIX DRIFT — app.js. The main loop, mode switching and the per-mode updates.
// Modes: flight (thrust + gravity + trajectory arc), chart (sector map + fuel ring +
// shortcut lane), surface (3-node spline diorama drill). Screens: title, play, paused,
// over, complete. The HUD is DOM and identical in every mode; the canvas paints the
// world underneath it.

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
function createGame(seedNum) {
  const sector = new StarSystemGenerator(seedNum).generate();
  const st = new GameState();
  const vessel = new ShipController();
  const dice = createRng(seedNum ^ 0x9e3779b9);
  const stock = createEntityPools();
  return {
    sector, state: st, ship: vessel, rng: dice,
    asteroids: stock.asteroids, shards: stock.shards, fuelcells: stock.fuelcells,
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
  let found = null;
  let nearest = Infinity;
  for (const world of surveyWorlds(game.sector)) {
    if (world.charted) continue;
    const gap = Math.hypot(game.ship.x - world.x, game.ship.y - world.y);
    if (gap < world.approachRadius && gap < nearest) {
      nearest = gap;
      found = world;
    }
  }
  return found;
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
  const departed = game.surfaceWorld;
  game.state.mode = 'flight';
  game.surfaceRig = null;
  game.surfaceWorld = null;
  // The ship just left a world: the approach-ring target is stale until the next flight
  // step recomputes it. Clear it here so a caller that checks nearWorld does not read the
  // departed world.
  game.nearWorld = null;
  game.state.ledger.refuel();
  audio.land();
  if (departed) game.state.log.add(game.state.elapsed, 'Lifted off from ' + departed.name + ' — tanks full');
  announce('Lifted off. Tanks full.');
}

/** Request a mode: flight, chart or surface. Returns true when the switch happened. */
function requestMode(mode) {
  const st = game.state;
  if (st.mode === mode) return true;
  if (mode === 'flight') {
    if (st.mode === 'surface') {
      if (game.surfaceWorld && !game.surfaceWorld.charted) {
        game.prompt = 'Drill all 3 nodes to chart this world before lift-off';
        return false;
      }
      liftOff();
      return true;
    }
    st.mode = 'flight';
    return true;
  }
  if (mode === 'chart') {
    st.mode = 'chart';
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

function gameOver(cause) {
  const st = game.state;
  st.over = true;
  st.overReason = cause;
  game.screen = 'over';
  audio.over();
  if (surveyScore() > best) {
    best = surveyScore();
    saveBest(best);
  }
  overTitle.textContent = cause;
  overLines.textContent = 'ORE ' + st.ledger.ore + '   DATA ' + st.ledger.data + '   BEST ' + best;
  overPanel.classList.add('show');
  announce(cause + '. Ore ' + st.ledger.ore + ', data ' + st.ledger.data + '. Best ' + best + '.');
}

function completeGame() {
  const st = game.state;
  game.screen = 'complete';
  audio.complete();
  if (surveyScore() > best) {
    best = surveyScore();
    saveBest(best);
  }
  announce('Core charted. Ore ' + st.ledger.ore + ', data ' + st.ledger.data + '. Best ' + best + '.');
}

// ---------- per-mode updates ----------

function updateFlight(dt, steer, actions) {
  const st = game.state;
  const ship = game.ship;
  if (input.mouse.inside) ship.aimAt(input.mouse.x, input.mouse.y);
  const isBurning = ship.step(dt, steer, game.sector, true);
  st.ledger.burnFuel((isBurning ? SHIP.fuelBurn : 0) * dt + FUEL.drain * dt);
  if (st.ledger.fuel <= 0) {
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
  for (const rock of game.asteroids) {
    if (!rock.active) continue;
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.rot += rock.spin * dt;
    if (rock.x < -60 || rock.x > FIELD.width + 60 || rock.y < -60 || rock.y > FIELD.height + 60) {
      rock.active = false;
      continue;
    }
    if (Math.hypot(rock.x - ship.x, rock.y - ship.y) < rock.r + SHIP.radius && ship.invulnerable === 0) {
      rock.active = false;
      st.ledger.damage(1);
      ship.invulnerable = SHIP.invulnerable;
      audio.hit();
      if (st.ledger.hull <= 0) {
        gameOver('HULL BREACH');
        return;
      }
    }
  }
  // Shards.
  for (const shard of game.shards) {
    if (!shard.active) continue;
    shard.bob += dt * 2;
    if (Math.hypot(shard.x - ship.x, shard.y - ship.y) < SHARD.radius + SHIP.radius) {
      shard.active = false;
      st.ledger.addData(1);
      audio.shard();
      if (st.ledger.data === 1) st.log.add(st.elapsed, 'DATA shard recovered (+1 DATA)');
      else if (st.ledger.data % 10 === 0) st.log.add(st.elapsed, 'DATA shard recovered (' + st.ledger.data + ' DATA)');
    }
  }
  // Fuel cells.
  for (const cell of game.fuelcells) {
    if (!cell.active) continue;
    cell.bob += dt * 2;
    if (Math.hypot(cell.x - ship.x, cell.y - ship.y) < FUELCELL.radius + SHIP.radius) {
      cell.active = false;
      st.ledger.addFuel(FUEL.cell);
      audio.fuel();
      st.log.add(st.elapsed, 'Fuel cell recovered (+' + FUEL.cell + ' FUEL)');
    }
  }
  // The relic.
  const relicSpot = game.sector.relic;
  if (!relicSpot.found && Math.hypot(relicSpot.x - ship.x, relicSpot.y - ship.y) < relicSpot.radius + SHIP.radius) {
    relicSpot.found = true;
    game.sector.conduit.activate();
    st.progress.relicFound = true;
    st.ledger.addData(relicSpot.data);
    audio.relic();
    st.log.add(st.elapsed, 'HELIX RELIC charted — shortcut open (+' + relicSpot.data + ' DATA)');
  }
  // Approach ring + landing.
  game.nearWorld = nearestSurveyWorld();
  // Rev 5: in close-camera mode the predicted arc lifts over THESSAL's hero display
  // radius with a 4.5-unit crest — the exact value that threads the arc between the
  // hero's name tag and the disc (see flight-physics.js; probe-verified).
  game.trajectory = computeTrajectoryArc(game.sector, ship, 40, 1 / 30,
    game.closeFlightCam ? { thessal: THESSAL_HERO_R } : null,
    game.closeFlightCam ? 4.5 : undefined);
  // Prompt.
  if (game.nearWorld) game.prompt = 'PRESS [3] TO LAND ON ' + game.nearWorld.name;
  else if (!relicSpot.found && Math.hypot(relicSpot.x - ship.x, relicSpot.y - ship.y) < 150) game.prompt = 'HELIX RELIC near — fly closer to chart it';
  else if (st.progress.relicFound) game.prompt = 'Press [R] for the relic shortcut jump';
  else game.prompt = '';
  // Shortcut.
  if (actions & ACTION_SHORTCUT) {
    const dest = engageRelicShortcut(game.sector, ship, st.progress);
    if (dest) {
      audio.shortcut();
      st.log.add(st.elapsed, 'Shortcut jump — ' + dest.name);
    }
  }
  if (actions & ACTION_MODE_SURFACE) requestMode('surface');
  if (actions & ACTION_MODE_CHART) requestMode('chart');
}

function updateChart(dt, actions) {
  const st = game.state;
  game.prompt = 'Click a world to read it  ·  [1] fly  ·  [3] land in a ring';
  const tap = input.takeClick();
  if (tap) {
    let picked = null;
    let nearest = Infinity;
    for (const world of game.sector.worlds) {
      const gap = Math.hypot(tap.x - world.x, tap.y - world.y);
      if (gap < world.r + 24 && gap < nearest) {
        nearest = gap;
        picked = world;
      }
    }
    if (picked) chartView.setTarget(picked);
  }
  if (actions & ACTION_MODE_FLIGHT) requestMode('flight');
  if (actions & ACTION_MODE_SURFACE) requestMode('surface');
  if (actions & ACTION_SHORTCUT) {
    const dest = engageRelicShortcut(game.sector, game.ship, st.progress);
    if (dest) {
      audio.shortcut();
      st.log.add(st.elapsed, 'Shortcut jump — ' + dest.name);
    }
  }
}

function updateSurface(dt, steer, actions, drilling) {
  const st = game.state;
  const rig = game.surfaceRig;
  if (!rig) {
    st.mode = 'flight';
    return;
  }
  const outcome = rig.step(dt, steer.x, drilling, game.rng);
  // Drill tick sound while the beam is on.
  if (rig.rover.drillNode >= 0) {
    game.drillTickTimer -= dt;
    if (game.drillTickTimer <= 0) {
      audio.drillTick();
      game.drillTickTimer = 0.15;
    }
  }
  if (outcome.indexOf('drilled:') === 0) {
    const slot = parseInt(outcome.slice(8), 10);
    const target = rig.profile.nodes[slot];
    st.ledger.addOre(target.ore);
    audio.nodeDone();
    st.log.add(st.elapsed, 'Drilled ' + target.ore + ' ' + rig.world.oreName + ' at ' + rig.world.name);
  } else if (outcome.indexOf('charted:') === 0) {
    const slot = parseInt(outcome.slice(8), 10);
    const target = rig.profile.nodes[slot];
    if (target.ore > 0) st.ledger.addOre(target.ore);
    const world = rig.world;
    world.charted = true;
    st.progress.chartWorld(world.id);
    audio.nodeDone();
    st.log.add(st.elapsed, world.name + ' CHARTED — ' + world.find);
    if (target.id === 'relic') {
      // The relic cache: the first world opens the shortcut; later worlds log distinct
      // discoveries, so the log never repeats the same line across the survey.
      game.sector.relic.found = true;
      game.sector.conduit.activate();
      st.ledger.addData(RELIC.data);
      audio.relic();
      if (!st.progress.relicFound) {
        st.progress.relicFound = true;
        st.log.add(st.elapsed, 'HELIX RELIC charted — shortcut open (+' + RELIC.data + ' DATA)');
      } else if (world.id === 'thessal') {
        st.log.add(st.elapsed, 'RELIC RELAY synced — conduit boosted (+' + RELIC.data + ' DATA)');
      } else if (world.id === 'orrok') {
        st.log.add(st.elapsed, 'CORE CIPHER unlocked — beacon locked (+' + RELIC.data + ' DATA)');
      } else {
        st.log.add(st.elapsed, 'RELIC CACHE synced — conduit boosted (+' + RELIC.data + ' DATA)');
      }
    }
    if (st.progress.complete) completeGame();
  } else if (outcome === 'geyser') {
    st.ledger.damage(1);
    game.ship.invulnerable = SHIP.invulnerable;
    audio.hit();
    if (st.ledger.hull <= 0) {
      gameOver('HULL BREACH');
      return;
    }
  }
  // Click a drill node to ride to it.
  const tap = input.takeClick();
  if (tap) {
    for (let k = 0; k < rig.profile.nodes.length; k += 1) {
      const node = rig.profile.nodes[k];
      if (Math.abs(tap.x - node.x) < 40 && Math.abs(tap.y - rig.profile.heightAt(node.x)) < 60) {
        rig.rover.goToNode(k);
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
  const rebuilt = createGame(seed);
  Object.assign(game, rebuilt);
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

let acc = 0;
let prev = 0;
let held = false;

function frame(now) {
  // Step mode holds the loop: the simulation advances only when stepped from outside
  // (a deterministic replay driver), so the loop never races an external driver.
  if (game.stepMode) return;
  requestAnimationFrame(frame);
  if (!prev) prev = now;
  acc += Math.min((now - prev) / 1000, MAX_FRAME);
  prev = now;
  const actions = input.takeActions();
  if (actions & ACTION_MUTE) audio.toggleMute();
  audio.ensure();
  if (game.screen === 'title') {
    // The title backdrop: the ship cruises gently across the sector on its own.
    game.state.elapsed += STEP;
    game.ship.x = game.ship.x + 14 * STEP;
    game.ship.angle = 0;
    if (game.ship.x > FIELD.width - 40) game.ship.x = 40;
    if (actions & ACTION_CONFIRM) startGame();
  } else if (game.screen === 'play') {
    if (actions & ACTION_PAUSE) {
      held = true;
      game.screen = 'paused';
      announce('Paused.');
    } else {
      // One-shot actions go to the first step only, so a mode switch is never applied twice.
      let first = true;
      while (acc >= STEP) {
        stepGame(first ? actions : 0);
        first = false;
        acc -= STEP;
      }
    }
  } else if (game.screen === 'paused') {
    acc = 0;
    if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
      held = false;
      game.screen = 'play';
      announce('Playing.');
    }
  } else if (game.screen === 'over' || game.screen === 'complete') {
    acc = 0;
    if (actions & ACTION_CONFIRM) startGame();
  }
  drawGame();
  hud.sync(game);
  if (game.screen === 'title') drawTitleBackdrop();
}

function stepGame(actions) {
  const st = game.state;
  st.elapsed += STEP;
  const steer = input.steer();
  if (st.mode === 'flight') updateFlight(STEP, steer, actions);
  else if (st.mode === 'chart') updateChart(STEP, actions);
  else if (st.mode === 'surface') updateSurface(STEP, steer, actions, input.drilling());
}

function drawGame() {
  const c = canvas.getContext('2d');
  const st = game.state;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = PALETTE.backdrop;
  c.fillRect(0, 0, canvas.width, canvas.height);
  const zoom = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
  const offX = (canvas.width - FIELD.width * zoom) / 2;
  const offY = (canvas.height - FIELD.height * zoom) / 2;
  c.setTransform(zoom, 0, 0, zoom, offX, offY);
  if (st.mode === 'surface' && game.surfaceRig) surfaceRenderer.draw(game);
  else if (st.mode === 'chart') chartView.draw(c, game.sector, game.ship, st.ledger, st.progress, st.elapsed);
  else spaceRenderer.draw(game);
  if (game.screen === 'paused') {
    c.fillStyle = 'rgba(4,6,12,0.55)';
    c.fillRect(0, 0, FIELD.width, FIELD.height);
    c.font = `26px ${FONT}`;
    c.fillStyle = PALETTE.text;
    c.textAlign = 'center';
    c.fillText('PAUSED — press P to resume', FIELD.width / 2, FIELD.height / 2);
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
  const dest = engageRelicShortcut(game.sector, game.ship, game.state.progress);
  if (dest) {
    audio.shortcut();
    game.state.log.add(game.state.elapsed, 'Shortcut jump — ' + dest.name);
  }
});

showTitle();
requestAnimationFrame(frame);
