// Space rendering: parallax stars, planets, trajectory arcs, the relic beam and the ship.
// The helpers at the top are shared with the star chart (star-chart.js calls them too).

/** The close orbital camera: zoom + centre for the flight cover. The survey camera engages
 *  it when the ship closes on a flight corridor, so the cover reads as close-in orbital
 *  flight around the active corridor instead of the full-sector diagram. Normal play keeps
 *  the full-sector view, so mouse aim and the approach rings stay 1:1. */
const CLOSE_CAM = { zoom: 1.7, cx: 640, cy: 185 };
/** The flight corridor: the only worlds the close camera draws (the 3 survey worlds + the
 *  Core). The 6 flavour worlds, their rings and their label lines are dropped from the cover,
 *  which also frees PNG headroom instead of consuming it. */
const CLOSE_CORRIDOR = ['velmira', 'thessal', 'orrok', 'core'];
/** Rev 5 hero focal: in close-camera mode the survey-target planet THESSAL is drawn at a
 *  hero display radius (60 world units -> 204px on screen, ~42% of the 480px frame height),
 *  textured with the existing terminator + craters. This is presentation only: the physics
 *  radius (26), the approach ring (72) and the landing rules are untouched, so the ship
 *  cannot sit inside the ring any more — the Rev 5 cover stages it outside, skimming the
 *  hero, and the prompt reads the relic-shortcut line instead of the landing line. */
const THESSAL_HERO_R = 60;
/** The display radius of a world in close-camera mode: the hero radius for THESSAL, the
 *  physics radius for everything else. */
function displayRadius(world, close) {
  return close && world.id === 'thessal' ? THESSAL_HERO_R : world.r;
}

/** The ship dart outline, nose first: shared by the chart icon and the flight ship. */
const SHIP_DART = [[18, 0], [-10, -10], [-14, -4], [-14, 4], [-10, 10]];

/** Trace the dart outline into the current path. */
function traceDart(c) {
  c.moveTo(SHIP_DART[0][0], SHIP_DART[0][1]);
  for (let k = 1; k < SHIP_DART.length; k += 1) c.lineTo(SHIP_DART[k][0], SHIP_DART[k][1]);
  c.closePath();
}

/** Soft nebula wash: two radial blobs over the deep-space gradient. */
function drawNebulaWash(c) {
  const puffs = [
    [220, 380, 260, PALETTE.nebula1],
    [1020, 90, 240, PALETTE.nebula2],
    [640, 420, 300, PALETTE.nebula1],
  ];
  for (const [bx, by, br, tint] of puffs) {
    const wash = c.createRadialGradient(bx, by, 0, bx, by, br);
    wash.addColorStop(0, tint);
    wash.addColorStop(1, 'rgba(4, 6, 12, 0)');
    c.fillStyle = wash;
    c.fillRect(bx - br, by - br, br * 2, br * 2);
  }
}

/** The starfield: fixed stars with a slow twinkle from their seeded phase. `dim` scales the
 *  brightness (the close flight camera dims the field so the big planets and the ship carry
 *  the frame, which also trims PNG entropy). `stride` draws every nth star (the completed
 *  Core frame uses stride 2: half the faint stars, cleaner deep space, smaller PNG). */
function drawStarDots(c, stars, elapsed, dim, stride) {
  const dimLevel = dim === undefined ? 1 : dim;
  const step = stride === undefined ? 1 : stride;
  for (let i = 0; i < stars.length; i += step) {
    const star = stars[i];
    c.globalAlpha = (0.35 + 0.45 * (0.5 + 0.5 * Math.sin(elapsed * 1.5 + star.tw))) * dimLevel;
    c.fillStyle = '#DFE8FF';
    c.fillRect(star.x, star.y, star.r, star.r);
  }
  c.globalAlpha = 1;
}

/** The conduit label anchor: the quadratic Bézier point at t (default 0.75, on the
 *  relic-to-Core leg), offset along the downward normal. The old midpoint sat on THESSAL's
 *  "SURVEY TARGET" tag; the default spot is open water between the relic, the Core and
 *  Braxton. The close flight camera uses t=0.3 with a wider offset so the label lands in
 *  open space clear of THESSAL's tag and the Discovery Log panel. */
function conduitLabelAnchor(conduit, t, offset) {
  const pos = t === undefined ? 0.75 : t;
  const gap = offset === undefined ? 42 : offset;
  const start = conduit.points[0];
  const mid = { x: conduit.points[1].x, y: conduit.points[1].y - 40 };
  const end = conduit.points[2];
  const u = 1 - pos;
  const px = u * u * start.x + 2 * u * pos * mid.x + pos * pos * end.x;
  const py = u * u * start.y + 2 * u * pos * mid.y + pos * pos * end.y;
  const dx = 2 * u * (mid.x - start.x) + 2 * pos * (end.x - mid.x);
  const dy = 2 * u * (mid.y - start.y) + 2 * pos * (end.y - mid.y);
  const mag = Math.hypot(dx, dy) || 1;
  return { x: px + (-dy / mag) * gap, y: py + (dx / mag) * gap };
}

/** The Relic Shortcut lane: the conduit path, dashed cyan while dormant, solid gold once open. */
function drawConduitLane(c, conduit, relic, elapsed, labelT, labelOff) {
  const waypoints = conduit.points;
  c.save();
  if (conduit.active) {
    c.strokeStyle = PALETTE.conduitGold;
    c.lineWidth = 3;
    c.shadowColor = PALETTE.conduitGold;
    c.shadowBlur = 12;
  } else {
    c.strokeStyle = 'rgba(95, 232, 208, 0.55)';
    c.lineWidth = 2.5;
    c.setLineDash([10, 10]);
    c.lineDashOffset = -elapsed * 24;
  }
  c.beginPath();
  c.moveTo(waypoints[0].x, waypoints[0].y);
  c.quadraticCurveTo(waypoints[1].x, waypoints[1].y - 40, waypoints[2].x, waypoints[2].y);
  c.stroke();
  c.restore();
  const tag = conduitLabelAnchor(conduit, labelT, labelOff);
  c.font = `13px ${FONT}`;
  c.fillStyle = conduit.active ? PALETTE.conduitGold : PALETTE.cyan;
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.fillText(conduit.active ? 'RELIC SHORTCUT OPEN' : 'RELIC SHORTCUT — VIA RELIC', tag.x, tag.y);
}

/** One world: gradient sphere, ring or craters, name and kind. */
function drawPlanetBody(c, world, elapsed, terminator) {
  const shade = c.createRadialGradient(world.x - world.r * 0.4, world.y - world.r * 0.45, 2, world.x, world.y, world.r + 6);
  shade.addColorStop(0, world.color);
  shade.addColorStop(0.55, world.dark);
  shade.addColorStop(1, '#0A0F1E');
  c.fillStyle = shade;
  c.beginPath();
  c.arc(world.x, world.y, world.r, 0, Math.PI * 2);
  c.fill();
  if (world.id === 'braxton') {
    c.strokeStyle = 'rgba(232, 193, 90, 0.8)';
    c.lineWidth = 3;
    c.beginPath();
    c.ellipse(world.x, world.y, world.r + 16, 9, -0.3, 0, Math.PI * 2);
    c.stroke();
  } else if (world.id === 'velmira') {
    c.strokeStyle = 'rgba(127, 212, 255, 0.7)';
    c.lineWidth = 3;
    c.beginPath();
    c.ellipse(world.x, world.y, world.r + 13, 8, -0.35, 0, Math.PI * 2);
    c.stroke();
  } else if (world.id === 'core') {
    // The Core pulses.
    const beat = 1 + 0.1 * Math.sin(elapsed * 2.5);
    c.strokeStyle = 'rgba(255, 233, 168, 0.8)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(world.x, world.y, (world.r + 8) * beat, 0, Math.PI * 2);
    c.stroke();
  } else {
    c.fillStyle = 'rgba(0, 0, 0, 0.35)';
    c.beginPath();
    c.arc(world.x - world.r * 0.35, world.y + world.r * 0.25, world.r * 0.22, 0, Math.PI * 2);
    c.arc(world.x + world.r * 0.4, world.y - world.r * 0.3, world.r * 0.16, 0, Math.PI * 2);
    c.fill();
  }
  if (terminator) {
    // 2-tone crescent terminator: the night side (lower-right) is darkened by an
    // offset disc clipped to the planet, leaving a bright crescent on the day side
    // (upper-left), plus a thin bright atmospheric limb arc on the day side. Crisp
    // vector shapes, not noisy grain, so they cost almost nothing in PNG bytes.
    c.save();
    c.beginPath();
    c.arc(world.x, world.y, world.r, 0, Math.PI * 2);
    c.clip();
    c.fillStyle = 'rgba(5, 7, 14, 0.5)';
    c.beginPath();
    c.arc(world.x + world.r * 0.55, world.y + world.r * 0.55, world.r * 1.15, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(255, 236, 180, 0.85)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(world.x, world.y, world.r - 1.5, Math.PI * 0.95, Math.PI * 1.5);
    c.stroke();
    c.restore();
  }
}

/** The Helix Relic: a glowing diamond with a pulsing ring and a label. */
function drawRelicMarker(c, relic, active, elapsed) {
  const beat = 1 + 0.12 * Math.sin(elapsed * 3);
  const radius = 15 * beat;
  c.save();
  c.translate(relic.x, relic.y);
  c.shadowColor = PALETTE.relic;
  c.shadowBlur = 22;
  c.fillStyle = active ? PALETTE.good : PALETTE.relic;
  c.beginPath();
  c.moveTo(0, -radius);
  c.lineTo(radius * 0.55, 0);
  c.lineTo(0, radius);
  c.lineTo(-radius * 0.55, 0);
  c.closePath();
  c.fill();
  c.restore();
  c.strokeStyle = active ? PALETTE.good : 'rgba(255, 233, 168, 0.6)';
  c.lineWidth = 2;
  c.beginPath();
  c.arc(relic.x, relic.y, 24 + 4 * Math.sin(elapsed * 3), 0, Math.PI * 2);
  c.stroke();
  c.font = `13px ${FONT}`;
  c.fillStyle = active ? PALETTE.good : PALETTE.relic;
  c.textAlign = 'center';
  c.fillText(active ? 'HELIX RELIC ✓' : 'HELIX RELIC', relic.x, relic.y + 42);
}

/** The ship icon (chart) and the ship itself (flight): a sleek dart with a cockpit. `scale`
 *  enlarges the icon for hero moments (the completed Core shot) without touching physics. */
function drawShipIcon(c, ship, scale) {
  const mag = scale || 1;
  c.save();
  c.translate(ship.x, ship.y);
  c.rotate(ship.angle);
  c.scale(mag, mag);
  c.fillStyle = PALETTE.ship;
  c.beginPath();
  traceDart(c);
  c.fill();
  c.fillStyle = '#1B2A44';
  c.beginPath();
  c.ellipse(5, 0, 6, 3.5, 0, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/** The flight view: the sector from the cockpit's scale — planets, conduit, hazards, the ship
 *  and its predicted trajectory arc. */
class SpaceRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }
  draw(game) {
    const c = this.ctx;
    const sector = game.sector;
    const ship = game.ship;
    const elapsed = game.state.elapsed;
    // Backdrop (screen space, unzoomed: the gradient, nebula wash and starfield fill the
    // whole frame whatever the camera does).
    const wash = c.createLinearGradient(0, 0, 0, FIELD.height);
    wash.addColorStop(0, '#070B16');
    wash.addColorStop(1, PALETTE.space);
    c.fillStyle = wash;
    c.fillRect(0, 0, FIELD.width, FIELD.height);
    drawNebulaWash(c);
    // Close orbital camera (survey focus only): zoom into the active flight corridor so the
    // cover reads as orbital flight — VELMIRA charted at the left edge, THESSAL large in the
    // foreground-left, ORROK ahead along the trajectory arc, the RELIC and the gold conduit
    // sweeping off toward THE CORE.
    const tight = !!game.closeFlightCam;
    // Dim the starfield under the close camera so the big planets and the ship carry the
    // frame (and the PNG stays under its cap). Sixth the star count there: the
    // added asteroids, shard and limb arcs are offset by trimming faint speckles.
    drawStarDots(c, sector.stars, elapsed, tight ? 0.55 : 1, tight ? 6 : 1);
    if (tight) {
      c.save();
      c.translate(FIELD.width / 2, FIELD.height / 2);
      c.scale(CLOSE_CAM.zoom, CLOSE_CAM.zoom);
      c.translate(-CLOSE_CAM.cx, -CLOSE_CAM.cy);
    }
    // Close camera: the conduit label moves to the first leg (t=0.15, wide offset) so it
    // lands in open space clear of THESSAL's tag and the Discovery Log panel. Rev 5: t=0.3
    // put the label on top of the hero's SURVEY TARGET tag (the hero's kind label moved
    // down with the bigger radius), so the label moves further down the first leg.
    drawConduitLane(c, sector.conduit, sector.relic, elapsed, tight ? 0.15 : undefined, tight ? 60 : undefined);
    // Worlds + approach rings. In close-camera mode only the corridor is drawn, and the two
    // edge worlds (VELMIRA, THE CORE) lose their name/kind labels: at 1.7x their labels
    // would be clipped by the frame edge, and the HUD + log already carry the charted
    // state. THESSAL and ORROK keep full labels.
    for (const world of sector.worlds) {
      if (tight && !CLOSE_CORRIDOR.includes(world.id)) continue;
      // Close camera only: THESSAL and ORROK get a crisp 2-tone crescent terminator
      // + bright limb arc instead of a flat fill, so the two survey worlds read as
      // lit spheres rather than flat discs. Rev 5: THESSAL is drawn at its hero display
      // radius (the body, terminator, craters and labels all scale with it); the
      // approach ring below still uses the true approachRadius, so it reads as a tight
      // orbit ring hugging the hero.
      const radius = displayRadius(world, tight);
      drawPlanetBody(c, { ...world, r: radius }, elapsed, tight && (world.id === 'thessal' || world.id === 'orrok'));
      // The approach ring is drawn BEFORE the labels, so a label paints over the ring
      // where they meet (Rev 5: the hero's name and kind tags sit on the tight orbit
      // ring's top and bottom arcs) instead of the ring's dashes striking through text.
      if (world.survey && !world.charted) {
        const dist = Math.hypot(ship.x - world.x, ship.y - world.y);
        const within = dist < world.approachRadius;
        c.save();
        c.strokeStyle = within ? PALETTE.gold : 'rgba(238, 241, 245, 0.45)';
        c.lineWidth = within ? 3 : 2;
        if (!within) c.setLineDash([6, 6]);
        c.beginPath();
        c.arc(world.x, world.y, world.approachRadius, 0, Math.PI * 2);
        c.stroke();
        c.restore();
        // No canvas prompt here: the DOM bottom prompt is the single "PRESS [3] TO LAND …"
        // line. A second copy above the ring read as a duplicate in stills.
      }
      const showLabels = !tight || (world.id !== 'velmira' && world.id !== 'core');
      if (showLabels) {
        c.font = `15px ${FONT}`;
        c.fillStyle = PALETTE.text;
        c.textAlign = 'center';
        c.fillText(world.name, world.x, world.y - radius - 12);
        c.font = `11px ${FONT}`;
        c.fillStyle = world.survey ? (world.charted ? PALETTE.good : PALETTE.gold) : PALETTE.muted;
        c.fillText(world.survey ? (world.charted ? '✓ CHARTED' : 'SURVEY TARGET') : world.kind, world.x, world.y + radius + 16);
      }
    }
    drawRelicMarker(c, sector.relic, sector.conduit.active, elapsed);
    // Hazards and pickups.
    for (const rock of game.asteroids) if (rock.active) drawAsteroidShape(c, rock);
    for (const shard of game.shards) if (shard.active) drawShardShape(c, shard);
    for (const cell of game.fuelcells) if (cell.active) drawFuelcellShape(c, cell);
    // Predicted trajectory arc (dotted, bending around gravity wells). Bold and continuous
    // enough to read at thumbnail size, and visually distinct from the cyan-gold conduit.
    if (game.trajectory && game.trajectory.length > 1) {
      c.save();
      c.strokeStyle = 'rgba(127, 178, 255, 0.30)';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(game.trajectory[0].x, game.trajectory[0].y);
      for (const dot of game.trajectory) c.lineTo(dot.x, dot.y);
      c.stroke();
      c.fillStyle = 'rgba(140, 190, 255, 0.95)';
      for (const dot of game.trajectory) {
        c.beginPath();
        c.arc(dot.x, dot.y, 3, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }
    // The ship, with its engine plume while thrusting. A faint halo keeps the dart readable
    // against the dark field in stills.
    c.save();
    c.translate(ship.x, ship.y);
    c.rotate(ship.angle);
    c.scale(SHIP_DRAW_SCALE, SHIP_DRAW_SCALE);
    if (ship.invulnerable === 0 || Math.floor(ship.invulnerable * 10) % 2 === 1) {
      c.save();
      c.rotate(-ship.angle);
      const glow = c.createRadialGradient(0, 0, 2, 0, 0, 30);
      glow.addColorStop(0, 'rgba(159, 232, 255, 0.28)');
      glow.addColorStop(1, 'rgba(159, 232, 255, 0)');
      c.fillStyle = glow;
      c.beginPath();
      c.arc(0, 0, 30, 0, Math.PI * 2);
      c.fill();
      c.restore();
      if (ship.thrusting) {
        // Layered amber-white plume: a bright engine burn, not a single flat triangle.
        const flame = 14 + 8 * Math.sin(elapsed * 30);
        c.fillStyle = 'rgba(255, 157, 77, 0.85)';
        c.beginPath();
        c.moveTo(-13, -7);
        c.lineTo(-13 - flame - 10, 0);
        c.lineTo(-13, 7);
        c.closePath();
        c.fill();
        c.fillStyle = PALETTE.flame;
        c.beginPath();
        c.moveTo(-13, -5);
        c.lineTo(-13 - flame, 0);
        c.lineTo(-13, 5);
        c.closePath();
        c.fill();
        c.fillStyle = '#FFF6D8';
        c.beginPath();
        c.moveTo(-13, -3);
        c.lineTo(-13 - flame * 0.55, 0);
        c.lineTo(-13, 3);
        c.closePath();
        c.fill();
      }
      c.fillStyle = PALETTE.ship;
      c.beginPath();
      traceDart(c);
      c.fill();
      c.fillStyle = '#1B2A44';
      c.beginPath();
      c.ellipse(5, 0, 6, 3.5, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = PALETTE.shipAccent;
      c.fillRect(-12, -2, 10, 4);
    }
    c.restore();
    if (tight) c.restore();
  }
}

/** An asteroid: an irregular tumbling rock with craters. */
function drawAsteroidShape(c, rock) {
  c.save();
  c.translate(rock.x, rock.y);
  c.rotate(rock.rot);
  c.fillStyle = PALETTE.asteroid;
  c.beginPath();
  const sides = 9;
  for (let i = 0; i < sides; i += 1) {
    const theta = (i / sides) * Math.PI * 2;
    const rad = rock.r * (0.72 + 0.28 * Math.sin(i * 2.7 + rock.r));
    const px = Math.cos(theta) * rad;
    const py = Math.sin(theta) * rad;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.closePath();
  c.fill();
  c.fillStyle = PALETTE.asteroidDark;
  c.beginPath();
  c.arc(-rock.r * 0.3, -rock.r * 0.2, rock.r * 0.22, 0, Math.PI * 2);
  c.arc(rock.r * 0.35, rock.r * 0.3, rock.r * 0.16, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/** A data shard: a glowing diamond. */
function drawShardShape(c, shard) {
  const sway = Math.sin(shard.bob) * 3;
  c.save();
  c.translate(shard.x, shard.y + sway);
  c.rotate(Math.PI / 4);
  c.shadowColor = PALETTE.shard;
  c.shadowBlur = 10;
  c.fillStyle = PALETTE.shard;
  c.fillRect(-6, -6, 12, 12);
  c.restore();
}

/** A fuel cell: a glowing green capsule. */
function drawFuelcellShape(c, cell) {
  const sway = Math.sin(cell.bob) * 3;
  c.save();
  c.translate(cell.x, cell.y + sway);
  c.shadowColor = PALETTE.fuelcell;
  c.shadowBlur = 10;
  c.fillStyle = PALETTE.fuelcell;
  c.fillRect(-8, -4, 16, 8);
  c.fillStyle = '#0A0F1E';
  c.fillRect(-2, -7, 4, 14);
  c.restore();
}
