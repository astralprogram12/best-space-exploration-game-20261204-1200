// Space rendering: parallax stars, planets, trajectory arcs, the relic beam and the
// ship. The helpers at the top are shared with the star chart (star-chart.js calls
// them too).

/** The close orbital camera: zoom + centre for the flight cover. The survey camera
 *  engages it when the ship closes on a flight corridor, so the cover reads as
 *  close-in orbital flight around the active corridor instead of the full-sector
 *  diagram. Normal play keeps the full-sector view, so mouse aim and the approach
 *  rings stay 1:1. */
const CLOSE_CAM = { zoom: 1.7, cx: 640, cy: 185 };
/** The flight corridor: the only worlds the close camera draws (the 3 survey worlds +
 *  the Core). The 6 flavour worlds, their rings and their label lines are dropped
 *  from the cover, which also frees PNG headroom instead of consuming it. */
const CLOSE_WORLDS = ['velmira', 'thessal', 'orrok', 'core'];
/** Rev 5 hero focal: in close-camera mode the survey-target planet THESSAL is drawn at
 *  a hero display radius (60 world units -> 204px on screen, ~42% of the 480px frame
 *  height), textured with the existing terminator + craters. This is presentation
 *  only: the physics radius (26), the approach ring (72) and the landing rules are
 *  untouched, so the ship cannot sit inside the ring any more — the Rev 5 cover
 *  stages it outside, skimming the hero, and the prompt reads the relic-shortcut
 *  line instead of the landing line. */
const THESSAL_HERO_R = 60;
/** The display radius of a world in close-camera mode: the hero radius for THESSAL,
 *  the physics radius for everything else. */
function displaySize(world, close) {
  return close && world.id === 'thessal' ? THESSAL_HERO_R : world.r;
}

/** Soft nebula wash: two radial blobs over the deep-space gradient. */
function paintNebula(ctx) {
  const blobs = [
    [220, 380, 260, COLORS.nebula1],
    [1020, 90, 240, COLORS.nebula2],
    [640, 420, 300, COLORS.nebula1],
  ];
  for (const b of blobs) {
    const wash = ctx.createRadialGradient(b[0], b[1], 0, b[0], b[1], b[2]);
    wash.addColorStop(0, b[3]);
    wash.addColorStop(1, 'rgba(4,6,12,0)');
    ctx.fillStyle = wash;
    ctx.fillRect(b[0] - b[2], b[1] - b[2], b[2] * 2, b[2] * 2);
  }
}

/** The starfield: fixed stars with a slow twinkle from their seeded phase. `dim` scales
 *  the brightness (the close flight camera dims the field so the big planets and the
 *  ship carry the frame, which also trims PNG entropy). `stride` draws every nth star
 *  (the completed Core frame uses stride 2: half the faint stars, cleaner deep space,
 *  smaller PNG). */
function paintStars(ctx, stars, elapsed, dim, stride) {
  const brightness = dim === undefined ? 1 : dim;
  const step = stride === undefined ? 1 : stride;
  for (let i = 0; i < stars.length; i += step) {
    const s = stars[i];
    ctx.globalAlpha = (0.35 + 0.45 * (0.5 + 0.5 * Math.sin(elapsed * 1.5 + s.tw))) * brightness;
    ctx.fillStyle = '#dfe8ff';
    ctx.fillRect(s.x, s.y, s.r, s.r);
  }
  ctx.globalAlpha = 1;
}

/** The conduit label anchor: the quadratic Bézier point at t (default 0.75, on the
 *  relic-to-Core leg), offset along the downward normal. The old midpoint sat on
 *  THESSAL's "SURVEY TARGET" tag; the default spot is open water between the relic,
 *  the Core and Braxton. The close flight camera uses t=0.3 with a wider offset so
 *  the label lands in open space clear of THESSAL's tag and the Discovery Log panel. */
function conduitLabelAnchor(conduit, t, offset) {
  const tVal = t === undefined ? 0.75 : t;
  const gap = offset === undefined ? 42 : offset;
  const start = conduit.points[0];
  const ctrl = { x: conduit.points[1].x, y: conduit.points[1].y - 40 };
  const end = conduit.points[2];
  const w = 1 - tVal;
  const ax = w * w * start.x + 2 * w * tVal * ctrl.x + tVal * tVal * end.x;
  const ay = w * w * start.y + 2 * w * tVal * ctrl.y + tVal * tVal * end.y;
  const dx = 2 * w * (ctrl.x - start.x) + 2 * tVal * (end.x - ctrl.x);
  const dy = 2 * w * (ctrl.y - start.y) + 2 * tVal * (end.y - ctrl.y);
  const mag = Math.hypot(dx, dy) || 1;
  return { x: ax + (-dy / mag) * gap, y: ay + (dx / mag) * gap };
}

/** The Relic Shortcut lane: the conduit path, dashed cyan while dormant, solid gold once open. */
function paintConduit(ctx, conduit, relic, elapsed, tagT, tagOff) {
  const pts = conduit.points;
  ctx.save();
  if (conduit.active) {
    ctx.strokeStyle = COLORS.conduitGold;
    ctx.lineWidth = 3;
    ctx.shadowColor = COLORS.conduitGold;
    ctx.shadowBlur = 12;
  } else {
    ctx.strokeStyle = 'rgba(95,232,208,0.55)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([10, 10]);
    ctx.lineDashOffset = -elapsed * 24;
  }
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  ctx.quadraticCurveTo(pts[1].x, pts[1].y - 40, pts[2].x, pts[2].y);
  ctx.stroke();
  ctx.restore();
  const anchor = conduitLabelAnchor(conduit, tagT, tagOff);
  const labelFont = '13px ' + FONT;
  ctx.font = labelFont;
  ctx.fillStyle = conduit.active ? COLORS.conduitGold : COLORS.cyan;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(conduit.active ? 'RELIC SHORTCUT OPEN' : 'RELIC SHORTCUT — VIA RELIC', anchor.x, anchor.y);
}

/** One world: gradient sphere, ring or craters, name and kind. */
function paintWorld(ctx, w, elapsed, terminator) {
  const grad = ctx.createRadialGradient(w.x - w.r * 0.4, w.y - w.r * 0.45, 2, w.x, w.y, w.r + 6);
  grad.addColorStop(0, w.color);
  grad.addColorStop(0.55, w.dark);
  grad.addColorStop(1, '#0a0f1e');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
  ctx.fill();
  if (w.id === 'braxton') {
    ctx.strokeStyle = 'rgba(232,193,90,0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(w.x, w.y, w.r + 16, 9, -0.3, 0, Math.PI * 2);
    ctx.stroke();
  } else if (w.id === 'velmira') {
    ctx.strokeStyle = 'rgba(127,212,255,0.7)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(w.x, w.y, w.r + 13, 8, -0.35, 0, Math.PI * 2);
    ctx.stroke();
  } else if (w.id === 'core') {
    // The Core pulses.
    const beat = 1 + 0.1 * Math.sin(elapsed * 2.5);
    ctx.strokeStyle = 'rgba(255,233,168,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w.x, w.y, (w.r + 8) * beat, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.arc(w.x - w.r * 0.35, w.y + w.r * 0.25, w.r * 0.22, 0, Math.PI * 2);
    ctx.arc(w.x + w.r * 0.4, w.y - w.r * 0.3, w.r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
  if (terminator) {
    // 2-tone crescent terminator: the night side (lower-right) is darkened by an
    // offset disc clipped to the planet, leaving a bright crescent on the day side
    // (upper-left), plus a thin bright atmospheric limb arc on the day side. Crisp
    // vector shapes, not noisy grain, so they cost almost nothing in PNG bytes.
    ctx.save();
    ctx.beginPath();
    ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(5,7,14,0.5)';
    ctx.beginPath();
    ctx.arc(w.x + w.r * 0.55, w.y + w.r * 0.55, w.r * 1.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,236,180,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w.x, w.y, w.r - 1.5, Math.PI * 0.95, Math.PI * 1.5);
    ctx.stroke();
    ctx.restore();
  }
}

/** The Helix Relic: a glowing diamond with a pulsing ring and a label. */
function paintRelic(ctx, relic, active, elapsed) {
  const beat = 1 + 0.12 * Math.sin(elapsed * 3);
  const r = 15 * beat;
  ctx.save();
  ctx.translate(relic.x, relic.y);
  ctx.shadowColor = COLORS.relic;
  ctx.shadowBlur = 22;
  ctx.fillStyle = active ? COLORS.good : COLORS.relic;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.55, 0);
  ctx.lineTo(0, r);
  ctx.lineTo(-r * 0.55, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = active ? COLORS.good : 'rgba(255,233,168,0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(relic.x, relic.y, 24 + 4 * Math.sin(elapsed * 3), 0, Math.PI * 2);
  ctx.stroke();
  const relicFont = '13px ' + FONT;
  ctx.font = relicFont;
  ctx.fillStyle = active ? COLORS.good : COLORS.relic;
  ctx.textAlign = 'center';
  ctx.fillText(active ? 'HELIX RELIC ✓' : 'HELIX RELIC', relic.x, relic.y + 42);
}

/** The ship icon (chart) and the ship itself (flight): a sleek dart with a cockpit.
 *  `size` enlarges the icon for hero moments (the completed Core shot) without
 *  touching physics. */
function paintShip(ctx, ship, size) {
  const mag = size || 1;
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  ctx.scale(mag, mag);
  ctx.fillStyle = COLORS.ship;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-10, -10);
  ctx.lineTo(-14, -4);
  ctx.lineTo(-14, 4);
  ctx.lineTo(-10, 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#1b2a44';
  ctx.beginPath();
  ctx.ellipse(5, 0, 6, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** The flight view: the sector from the cockpit's scale — planets, conduit, hazards,
 *  the ship and its predicted trajectory arc. */
class SpaceView {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }
  draw(game) {
    const ctx = this.ctx;
    const sector = game.sector;
    const ship = game.ship;
    const elapsed = game.state.elapsed;
    // Backdrop (screen space, unzoomed: the gradient, nebula wash and starfield fill
    // the whole frame whatever the camera does).
    const bg = ctx.createLinearGradient(0, 0, 0, PLAYFIELD.height);
    bg.addColorStop(0, '#070b16');
    bg.addColorStop(1, COLORS.space);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PLAYFIELD.width, PLAYFIELD.height);
    paintNebula(ctx);
    // Close orbital camera (survey focus only): zoom into the active flight corridor
    // so the cover reads as orbital flight — VELMIRA charted at the left edge,
    // THESSAL large in the foreground-left, ORROK ahead along the trajectory arc,
    // the RELIC and the gold conduit sweeping off toward THE CORE.
    const zoomed = !!game.closeFlightCam;
    // Dim the starfield under the close camera so the big planets and the ship carry
    // the frame (and the PNG stays under its cap). Sixth the star count there: the
    // added asteroids, shard and limb arcs are offset by trimming faint speckles.
    paintStars(ctx, sector.stars, elapsed, zoomed ? 0.55 : 1, zoomed ? 6 : 1);
    if (zoomed) {
      ctx.save();
      ctx.translate(PLAYFIELD.width / 2, PLAYFIELD.height / 2);
      ctx.scale(CLOSE_CAM.zoom, CLOSE_CAM.zoom);
      ctx.translate(-CLOSE_CAM.cx, -CLOSE_CAM.cy);
    }
    // Close camera: the conduit label moves to the first leg (t=0.15, wide offset) so
    // it lands in open space clear of THESSAL's tag and the Discovery Log panel.
    // Rev 5: t=0.3 put the label on top of the hero's SURVEY TARGET tag (the hero's
    // kind label moved down with the bigger radius), so the label moves further down
    // the first leg.
    paintConduit(ctx, sector.conduit, sector.relic, elapsed, zoomed ? 0.15 : undefined, zoomed ? 60 : undefined);
    // Worlds + approach rings. In close-camera mode only the corridor is drawn, and
    // the two edge worlds (VELMIRA, THE CORE) lose their name/kind labels: at 1.7x
    // their labels would be clipped by the frame edge, and the HUD + log already
    // carry the charted state. THESSAL and ORROK keep full labels.
    for (const w of sector.worlds) {
      if (zoomed && !CLOSE_WORLDS.includes(w.id)) continue;
      // Close camera only: THESSAL and ORROK get a crisp 2-tone crescent terminator
      // + bright limb arc instead of a flat fill, so the two survey worlds read as
      // lit spheres rather than flat discs. Rev 5: THESSAL is drawn at its hero
      // display radius (the body, terminator, craters and labels all scale with it);
      // the approach ring below still uses the true ringRadius, so it reads as a
      // tight orbit ring hugging the hero.
      const dispR = displaySize(w, zoomed);
      paintWorld(ctx, { ...w, r: dispR }, elapsed, zoomed && (w.id === 'thessal' || w.id === 'orrok'));
      // The approach ring is drawn BEFORE the labels, so a label paints over the ring
      // where they meet (Rev 5: the hero's name and kind tags sit on the tight orbit
      // ring's top and bottom arcs) instead of the ring's dashes striking through text.
      if (w.survey && !w.charted) {
        const dist = Math.hypot(ship.x - w.x, ship.y - w.y);
        const inside = dist < w.ringRadius;
        ctx.save();
        ctx.strokeStyle = inside ? COLORS.gold : 'rgba(238,241,245,0.45)';
        ctx.lineWidth = inside ? 3 : 2;
        if (!inside) ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.arc(w.x, w.y, w.ringRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        // No canvas prompt here: the DOM bottom prompt is the single "PRESS [3] TO
        // LAND …" line. A second copy above the ring read as a duplicate in stills.
      }
      const labelOn = !zoomed || (w.id !== 'velmira' && w.id !== 'core');
      if (labelOn) {
        const nameFont = '15px ' + FONT;
        const kindFont = '11px ' + FONT;
        ctx.font = nameFont;
        ctx.fillStyle = COLORS.text;
        ctx.textAlign = 'center';
        ctx.fillText(w.name, w.x, w.y - dispR - 12);
        ctx.font = kindFont;
        ctx.fillStyle = w.survey ? (w.charted ? COLORS.good : COLORS.gold) : COLORS.muted;
        ctx.fillText(w.survey ? (w.charted ? '✓ CHARTED' : 'SURVEY TARGET') : w.kind, w.x, w.y + dispR + 16);
      }
    }
    paintRelic(ctx, sector.relic, sector.conduit.active, elapsed);
    // Hazards and pickups.
    for (const a of game.asteroids) if (a.active) paintRock(ctx, a);
    for (const s of game.shards) if (s.active) paintShard(ctx, s);
    for (const f of game.fuelcells) if (f.active) paintCell(ctx, f);
    // Predicted trajectory arc (dotted, bending around gravity wells). Bold and
    // continuous enough to read at thumbnail size, and visually distinct from the
    // cyan-gold conduit.
    if (game.trajectory && game.trajectory.length > 1) {
      ctx.save();
      ctx.strokeStyle = 'rgba(127,178,255,0.30)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(game.trajectory[0].x, game.trajectory[0].y);
      for (const p of game.trajectory) ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.fillStyle = 'rgba(140,190,255,0.95)';
      for (const p of game.trajectory) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    // The ship, with its engine plume while thrusting. A faint halo keeps the dart
    // readable against the dark field in stills.
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.angle);
    ctx.scale(SHIP_SCALE, SHIP_SCALE);
    if (ship.invulnerable === 0 || Math.floor(ship.invulnerable * 10) % 2 === 1) {
      ctx.save();
      ctx.rotate(-ship.angle);
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 30);
      glow.addColorStop(0, 'rgba(159,232,255,0.28)');
      glow.addColorStop(1, 'rgba(159,232,255,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      if (ship.thrusting) {
        // Layered amber-white plume: a bright engine burn, not a single flat triangle.
        const flameLen = 14 + 8 * Math.sin(elapsed * 30);
        ctx.fillStyle = 'rgba(255,157,77,0.85)';
        ctx.beginPath();
        ctx.moveTo(-13, -7);
        ctx.lineTo(-13 - flameLen - 10, 0);
        ctx.lineTo(-13, 7);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = COLORS.flame;
        ctx.beginPath();
        ctx.moveTo(-13, -5);
        ctx.lineTo(-13 - flameLen, 0);
        ctx.lineTo(-13, 5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fff6d8';
        ctx.beginPath();
        ctx.moveTo(-13, -3);
        ctx.lineTo(-13 - flameLen * 0.55, 0);
        ctx.lineTo(-13, 3);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = COLORS.ship;
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(-10, -10);
      ctx.lineTo(-14, -4);
      ctx.lineTo(-14, 4);
      ctx.lineTo(-10, 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#1b2a44';
      ctx.beginPath();
      ctx.ellipse(5, 0, 6, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.shipAccent;
      ctx.fillRect(-12, -2, 10, 4);
    }
    ctx.restore();
    if (zoomed) ctx.restore();
  }
}

/** An asteroid: an irregular tumbling rock with craters. */
function paintRock(ctx, a) {
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(a.rot);
  ctx.fillStyle = COLORS.asteroid;
  ctx.beginPath();
  const sides = 9;
  for (let i = 0; i < sides; i += 1) {
    const theta = (i / sides) * Math.PI * 2;
    const rad = a.r * (0.72 + 0.28 * Math.sin(i * 2.7 + a.r));
    const px = Math.cos(theta) * rad;
    const py = Math.sin(theta) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.asteroidDark;
  ctx.beginPath();
  ctx.arc(-a.r * 0.3, -a.r * 0.2, a.r * 0.22, 0, Math.PI * 2);
  ctx.arc(a.r * 0.35, a.r * 0.3, a.r * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** A data shard: a glowing diamond. */
function paintShard(ctx, s) {
  const sway = Math.sin(s.bob) * 3;
  ctx.save();
  ctx.translate(s.x, s.y + sway);
  ctx.rotate(Math.PI / 4);
  ctx.shadowColor = COLORS.shard;
  ctx.shadowBlur = 10;
  ctx.fillStyle = COLORS.shard;
  ctx.fillRect(-6, -6, 12, 12);
  ctx.restore();
}

/** A fuel cell: a glowing green capsule. */
function paintCell(ctx, f) {
  const sway = Math.sin(f.bob) * 3;
  ctx.save();
  ctx.translate(f.x, f.y + sway);
  ctx.shadowColor = COLORS.fuelcell;
  ctx.shadowBlur = 10;
  ctx.fillStyle = COLORS.fuelcell;
  ctx.fillRect(-8, -4, 16, 8);
  ctx.fillStyle = '#0a0f1e';
  ctx.fillRect(-2, -7, 4, 14);
  ctx.restore();
}
