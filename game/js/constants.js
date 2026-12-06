// HELIX DRIFT — Survey of the Kestrel Reach. Tuning tables, sector map, strata palettes and
// relic-shortcut rules in one place. The playfield is a fixed 1280x480 logical area; the
// renderer scales it to the window, so no rule below depends on the screen size. All art is
// drawn in code (no image files, no network, no fonts to fetch).

const FIELD = { width: 1280, height: 480 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
const STEP = 1 / 60;

/** The sector: 10 named original worlds plus the Core anomaly. The three SURVEY worlds are
 *  the drill targets; the rest are charted landmarks, gravity wells and scenery. Positions
 *  are hand-placed so the chart reads cleanly at thumbnail scale. */
const WORLDS = [
  { x: 110, y: 380, r: 22, id: 'kestrel', name: 'KESTREL PRIME', kind: 'HOME PORT',
    color: '#8fd0ff', dark: '#2b5f8a', gravity: 0, survey: false },
  { x: 180, y: 240, r: 20, id: 'solace', name: 'SOLACE', kind: 'JUNGLE WORLD',
    color: '#7ddb8a', dark: '#2c6b3a', gravity: 0, survey: false },
  { x: 280, y: 130, r: 26, id: 'velmira', name: 'VELMIRA', kind: 'ICE WORLD',
    color: '#7fd4ff', dark: '#2b6ea6', gravity: 1, survey: true,
    find: 'Ice caves under the shelf', oreName: 'GLACIER ORE' },
  { x: 420, y: 90, r: 18, id: 'lumen', name: 'LUMEN', kind: 'CRYSTAL WORLD',
    color: '#e8b7ff', dark: '#6b3a8a', gravity: 0, survey: false },
  { x: 420, y: 320, r: 24, id: 'halcyon', name: 'HALCYON', kind: 'OCEAN WORLD',
    color: '#4fc3f7', dark: '#1d5f8a', gravity: 0, survey: false },
  { x: 560, y: 150, r: 26, id: 'thessal', name: 'THESSAL', kind: 'RUST DESERT',
    color: '#ffb347', dark: '#a65a1e', gravity: 1, survey: true,
    find: 'Buried relay, still warm', oreName: 'RUST ORE' },
  { x: 700, y: 380, r: 20, id: 'nyx', name: 'NYX', kind: 'DARK WORLD',
    color: '#9a8fd0', dark: '#3a2f5e', gravity: 0, survey: false },
  { x: 850, y: 140, r: 26, id: 'orrok', name: 'ORROK', kind: 'VOLCANIC FIELD',
    color: '#ff6b4a', dark: '#8f2f1d', gravity: 1, survey: true,
    find: 'Magma vents, stable rim', oreName: 'EMBER ORE' },
  { x: 950, y: 350, r: 34, id: 'braxton', name: 'BRAXTON', kind: 'RINGED GIANT',
    color: '#e8c15a', dark: '#8a6a2a', gravity: 1, survey: false },
  { x: 1020, y: 240, r: 24, id: 'core', name: 'THE CORE', kind: 'ANOMALY',
    color: '#ffe9a8', dark: '#8a6a2a', gravity: 0, survey: false },
];

/** The Helix Relic: a glowing anomaly off the route; charting it opens the Ancient Phase Conduit. */
const RELIC = { x: 700, y: 240, radius: 40, data: 10 };

/** The conduit (Relic Shortcut): a cyan-gold dashed slipway from the outer survey worlds,
 *  through the Relic, to the Core. Drawn on flight and chart; solid gold once the relic is found. */
const CONDUIT_POINTS = [
  { x: 280, y: 130 },
  { x: 700, y: 240 },
  { x: 1020, y: 240 },
];

/** The three drill nodes on every survey world's surface diorama, in spline order. */
const DRILL_NODES = [
  { id: 'vein', name: 'SURFACE VEIN', kind: 'ORE', ore: 4 },
  { id: 'fracture', name: 'DEEP FRACTURE', kind: 'ORE', ore: 6 },
  { id: 'relic', name: 'BURIED RELIC', kind: 'RELIC', ore: 0 },
];

/** Surface diorama strata palettes, one per survey world (sky, 3 strata, ground line).
 *  Per-world surface treatment: `vein`/`facet` colour the bedrock veins and mid-layer
 *  facets, `geyserBase`/`geyserTop`/`geyserCore` colour the geyser plume,
 *  `giant`/`giantRing` colour the ringed planet in the upper sky, `ridge` colours the
 *  distant silhouette peaks, and `volcanic` switches the ridge style to jagged volcanic
 *  ridges + a parked lander. */
const STRATA = {
  velmira: {
    sky: ['#0a1a2e', '#12395c'], layers: ['#5a9ec4', '#3a6a94', '#1a2440'],
    accent: '#9fe8ff', spire: '#0d1a2a', ridge: '#0d1a2a', volcanic: false,
    vein: 'rgba(95,232,208,0.55)', facet: 'rgba(168,224,248,0.75)', facetStroke: null,
    geyserBase: 'rgba(220,245,255,0.85)', geyserTop: 'rgba(220,245,255,0)',
    geyserCore: 'rgba(255,255,255,0.95)',
    giant: ['#cfeeff', '#7fb8dd', '#2c5a7a'], giantRing: 'rgba(232,240,255,0.75)',
  },
  thessal: {
    sky: ['#241407', '#4a2410'], layers: ['#b06a30', '#7a4a22', '#3d2410'],
    accent: '#ffb347', spire: '#1c0f06', ridge: '#1c0f06', volcanic: false,
    vein: 'rgba(255,179,71,0.55)', facet: 'rgba(255,179,71,0.7)', facetStroke: null,
    geyserBase: 'rgba(255,220,180,0.85)', geyserTop: 'rgba(255,220,180,0)',
    geyserCore: 'rgba(255,255,255,0.95)',
    giant: ['#cfeeff', '#7fb8dd', '#2c5a7a'], giantRing: 'rgba(232,240,255,0.75)',
  },
  orrok: {
    sky: ['#1c0a08', '#3d130c'], layers: ['#9a5a44', '#5c3626', '#2e1a12'],
    accent: '#ff6b4a', spire: '#160a07', ridge: '#160a07', volcanic: true,
    vein: 'rgba(255,140,66,0.9)', facet: 'rgba(24,12,8,0.9)',
    facetStroke: 'rgba(255,140,66,0.8)',
    geyserBase: 'rgba(255,110,60,0.9)', geyserTop: 'rgba(255,110,60,0)',
    geyserCore: 'rgba(255,240,200,0.95)',
    giant: ['#ffe9a8', '#e8a54a', '#7a3a1a'], giantRing: 'rgba(255,220,150,0.8)',
  },
};

const SHIP = {
  radius: 13, thrust: 340, brake: 0.94, damp: 0.985, maxSpeed: 320,
  invulnerable: 1.5, fuelBurn: 2.2,
};

const ROVER = { speed: 220, drillSeconds: 1.4 };

/** Draw scales: the ship and rover are drawn larger than their physics bodies so they read
 *  as heroes in stills (the collision radii in SHIP/ROVER are unchanged). */
const SHIP_DRAW_SCALE = 2.0;
const ROVER_DRAW_SCALE = 1.7;

const FUEL = { max: 100, drain: 0.55, cell: 30, thrustCost: 0.9 };
const HULL = 3;

const ASTEROID = { interval: 1.1, intervalJitter: 0.6, minRadius: 10, maxRadius: 24, speed: 55, speedJitter: 40 };
const SHARD = { interval: 1.8, intervalJitter: 0.8, radius: 9 };
const FUELCELL = { interval: 7, intervalJitter: 3, radius: 11 };
const GRAVITY = 9000;

const PALETTE = {
  backdrop: '#04060c',
  space: '#0a0f1e',
  nebula1: '#16233f',
  nebula2: '#2a1535',
  route: '#3d6fb4',
  routeGlow: '#7fb2ff',
  conduit: '#5fe8d0',
  conduitGold: '#e8c15a',
  relic: '#ffe9a8',
  shard: '#9fe8ff',
  fuelcell: '#7dff9e',
  asteroid: '#8d97a8',
  asteroidDark: '#5b6472',
  ship: '#e8eef7',
  shipAccent: '#ff9d4d',
  flame: '#ffb347',
  rover: '#d8c27a',
  roverDark: '#8a7440',
  panel: 'rgba(8, 13, 26, 0.88)',
  panelEdge: '#2c3f63',
  text: '#eef1f5',
  muted: '#9aa5b8',
  gold: '#e8c15a',
  good: '#7dff9e',
  bad: '#ff6b5e',
  cyan: '#5fe8d0',
};

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';

/** Where the best survey is kept between visits (this browser only). */
const BEST_KEY = 'helix-drift.best';

/** The default seed for deterministic sector generation: the same seed always builds the
 *  same sector, so a survey can be replayed exactly. */
const DEFAULT_SEED = 4207;
