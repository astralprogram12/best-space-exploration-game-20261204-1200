// Surface rendering: the planetary cutaway — atmospheric sky, layered spline strata,
// the three drill nodes, the rover with its drill beam and sparks, and the geysers.
// Paints the rig's state.

/** One aurora band: a translucent sine ribbon across the sky. Fixed phase, so every
 *  render is identical. */
function paintAurora(ctx, baseY, amp, color, phase, width) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let x = 0; x <= PLAYFIELD.width; x += 16) {
    const y = baseY + Math.sin(x * 0.008 + phase) * amp;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.restore();
}

/** Distant glacier spires: dark silhouetted peaks rising from behind the terrain ridge. */
function paintSpires(ctx, spireColor) {
  const peaks = [
    { x: 90, tip: 190, w: 84 },
    { x: 168, tip: 222, w: 64 },
    { x: 920, tip: 200, w: 78 },
    { x: 1150, tip: 178, w: 92 },
  ];
  ctx.fillStyle = spireColor;
  for (const s of peaks) {
    ctx.beginPath();
    ctx.moveTo(s.x - s.w / 2, 350);
    ctx.lineTo(s.x, s.tip);
    ctx.lineTo(s.x + s.w / 2, 350);
    ctx.closePath();
    ctx.fill();
  }
}

/** The ringed giant in the upper sky: a clean planetary body, fully inside the frame.
 *  Colours come from the world's strata (pale ice giant on Velmira, warm amber giant
 *  on Orrok). */
function paintGiant(ctx, strata) {
  const x = 880;
  const y = 84;
  const r = 32;
  const grad = ctx.createRadialGradient(x - r * 0.4, y - r * 0.45, 2, x, y, r + 4);
  grad.addColorStop(0, strata.giant[0]);
  grad.addColorStop(0.55, strata.giant[1]);
  grad.addColorStop(1, strata.giant[2]);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = strata.giantRing;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(x, y, r + 20, 9, -0.3, 0, Math.PI * 2);
  ctx.stroke();
}

/** Distant volcanic ridges: jagged dark silhouettes with glowing ember craters, for the
 *  Orrok diorama. Fixed positions, so every render is identical. */
function paintRidges(ctx, ridgeColor) {
  const ridges = [
    { x: 80, tip: 210, w: 150 },
    { x: 220, tip: 250, w: 110 },
    { x: 980, tip: 220, w: 140 },
    { x: 1140, tip: 190, w: 120 },
  ];
  ctx.fillStyle = ridgeColor;
  for (const s of ridges) {
    ctx.beginPath();
    ctx.moveTo(s.x - s.w / 2, 350);
    ctx.lineTo(s.x - s.w * 0.2, s.tip + 26);
    ctx.lineTo(s.x, s.tip);
    ctx.lineTo(s.x + s.w * 0.25, s.tip + 30);
    ctx.lineTo(s.x + s.w / 2, 350);
    ctx.closePath();
    ctx.fill();
  }
  // Glowing ember craters on the two tallest ridges.
  ctx.fillStyle = 'rgba(255,140,66,0.9)';
  ctx.beginPath();
  ctx.arc(80, 214, 4, 0, Math.PI * 2);
  ctx.arc(1140, 194, 4, 0, Math.PI * 2);
  ctx.fill();
}

/** The hero lander: the ship the crew arrived in, parked on the left basalt ridge.
 *  Rendered ~1.6x larger in the crisp pale-white/orange hull colours of the space
 *  ship (the same hull, so the space → surface scale link reads at thumbnail size),
 *  with angled landing legs anchored cleanly on the ridge and a bright cyan-white
 *  cockpit/beacon pip. Spans x ≈ 60–130, clear of Node 1 (x ~190–250) and of the
 *  rover's drilling position. */
function paintLander(ctx, profile) {
  const x = 95;
  const y = profile.height(x);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.6, 1.6);
  // Angled landing legs anchored on the ridge (mid-tone so they read against the basalt).
  ctx.strokeStyle = '#6b5a3a';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-14, -8);
  ctx.lineTo(-30, 2);
  ctx.moveTo(14, -8);
  ctx.lineTo(30, 2);
  ctx.stroke();
  // Pale-white hull with an orange stripe (the ship's colours).
  ctx.fillStyle = COLORS.ship;
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-24, -10);
  ctx.lineTo(-18, -34);
  ctx.lineTo(18, -34);
  ctx.lineTo(24, -10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.shipAccent;
  ctx.fillRect(-24, -17, 48, 5);
  // Dome + dish.
  ctx.fillStyle = COLORS.text;
  ctx.beginPath();
  ctx.arc(0, -34, 7, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(20, -30);
  ctx.lineTo(30, -42);
  ctx.stroke();
  // Bright cyan-white cockpit/beacon pip.
  ctx.fillStyle = '#a8f0ff';
  ctx.shadowColor = '#a8f0ff';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(0, -26, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.restore();
}

/** The surface diorama view: sky, ridge, strata cutaway, nodes, geysers, rover. */
class SurfaceView {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }
  draw(game) {
    const ctx = this.ctx;
    const rig = game.surfaceRig;
    const state = game.state;
    const elapsed = state.elapsed;
    const profile = rig.profile;
    const strata = rig.strata;
    const world = rig.world;
    // Sky.
    const sky = ctx.createLinearGradient(0, 0, 0, PLAYFIELD.height);
    sky.addColorStop(0, strata.sky[0]);
    sky.addColorStop(0.55, strata.sky[1]);
    sky.addColorStop(1, '#0a0a0e');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, PLAYFIELD.width, PLAYFIELD.height);
    paintStars(ctx, game.sector.stars, elapsed);
    // Aurora bands and the distant ridge line. Volcanic worlds get jagged ember-lit
    // ridges; ice/desert worlds keep the glacier spires. The ringed giant is framed
    // cleanly in the upper sky (the old low sun sat half-hidden behind the Discovery
    // Log panel).
    paintAurora(ctx, 92, 14, 'rgba(95,232,208,0.10)', 0.6, 20);
    paintAurora(ctx, 142, 18, 'rgba(125,255,158,0.08)', 2.1, 26);
    if (strata.volcanic) paintRidges(ctx, strata.ridge);
    else paintSpires(ctx, strata.spire);
    paintGiant(ctx, strata);
    // World banner.
    const bannerFont = '24px ' + FONT;
    ctx.font = bannerFont;
    ctx.fillStyle = COLORS.text;
    ctx.textAlign = 'left';
    ctx.fillText(world.name + ' — ' + world.kind, 24, 78);
    const subFont = '14px ' + FONT;
    ctx.font = subFont;
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(world.oreName + '  ·  drill all 3 nodes to chart this world', 24, 100);
    // Strata: three layers stacked under the spline curve.
    const ridge = [];
    for (let x = 0; x <= PLAYFIELD.width; x += 16) {
      ridge.push({ x, y: profile.height(x) });
    }
    for (let band = 0; band < 3; band += 1) {
      ctx.fillStyle = strata.layers[band];
      ctx.beginPath();
      ctx.moveTo(0, ridge[0].y + band * 46);
      for (const p of ridge) ctx.lineTo(p.x, p.y + band * 46);
      ctx.lineTo(PLAYFIELD.width, PLAYFIELD.height);
      ctx.lineTo(0, PLAYFIELD.height);
      ctx.closePath();
      ctx.fill();
      // Strata edge line.
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, ridge[0].y + band * 46);
      for (const p of ridge) ctx.lineTo(p.x, p.y + band * 46);
      ctx.stroke();
    }
    // Bright frost line along the terrain surface, so the ice cap reads as a distinct layer.
    ctx.strokeStyle = 'rgba(168,224,248,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, ridge[0].y);
    for (const p of ridge) ctx.lineTo(p.x, p.y);
    ctx.stroke();
    // Crystal facets in the mid layer and glowing mineral veins in the bedrock. Fixed
    // positions from the spline, so every render is identical. Colours come from the
    // world's strata: ice facets + cyan veins on Velmira, obsidian facets (magma-rimmed)
    // + glowing magma veins on Orrok.
    ctx.fillStyle = strata.facet;
    for (let i = 0; i < 8; i += 1) {
      const fx = 120 + i * 150;
      const fy = profile.height(fx) + 62;
      const fr = 4 + hashPair(i, 7) * 3;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-fr, -fr, fr * 2, fr * 2);
      if (strata.facetStroke) {
        ctx.strokeStyle = strata.facetStroke;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-fr, -fr, fr * 2, fr * 2);
      }
      ctx.restore();
    }
    ctx.strokeStyle = strata.vein;
    ctx.lineWidth = 2;
    const veins = [[300, 100], [700, 104], [1000, 98]];
    for (let v = 0; v < veins.length; v += 1) {
      const veinX = veins[v][0];
      const veinY = profile.height(veinX) + veins[v][1];
      ctx.beginPath();
      ctx.moveTo(veinX, veinY);
      ctx.lineTo(veinX + 22, veinY + 12);
      ctx.lineTo(veinX + 14, veinY + 22);
      ctx.lineTo(veinX + 36, veinY + 32);
      ctx.stroke();
    }
    // Ground speckles (fixed pattern from the hash, not random per frame).
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (let i = 0; i < 46; i += 1) {
      const sx = (i * 173 + 41) % PLAYFIELD.width;
      const sy = profile.height(sx) + 14 + ((i * 97) % 90);
      ctx.fillRect(sx, sy, 5, 3);
    }
    // Rover spline track: a subtle glowing dashed line linking Node 1 (extracted) →
    // Node 2 (drilling) → Node 3 (Relic Cache) along the terrain spline, so the 3-node
    // diorama mechanic is explicit in a single glance. Drawn on the strata, under the
    // lander, geysers and nodes.
    ctx.save();
    ctx.strokeStyle = 'rgba(95,232,208,0.45)';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    for (let x = profile.nodes[0].x; x <= profile.nodes[2].x; x += 12) {
      const y = profile.height(x) - 7;
      if (x === profile.nodes[0].x) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(216,255,244,0.8)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
    // The parked lander on the left ridge (volcanic diorama only), sitting on the spline.
    if (strata.volcanic) paintLander(ctx, profile);
    // Geysers.
    for (const gy of profile.geysers) {
      const groundY = profile.height(gy.x);
      ctx.fillStyle = strata.layers[2];
      ctx.beginPath();
      ctx.moveTo(gy.x - 22, groundY);
      ctx.lineTo(gy.x - 12, groundY - 14);
      ctx.lineTo(gy.x + 12, groundY - 14);
      ctx.lineTo(gy.x + 22, groundY);
      ctx.closePath();
      ctx.fill();
      // Hazard arc: a bright high-contrast dashed danger ring over an active geyser,
      // so the hazard pops in stills.
      if (gy.phase !== 'idle') {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,90,70,0.95)';
        ctx.lineWidth = 3.5;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(gy.x, groundY, 78, Math.PI, 0);
        ctx.stroke();
        ctx.restore();
      }
      if (gy.phase === 'warn') {
        ctx.fillStyle = 'rgba(238,241,245,0.5)';
        for (let i = 0; i < 5; i += 1) {
          const wob = Math.sin(elapsed * 6 + i * 1.7) * 6;
          ctx.beginPath();
          ctx.arc(gy.x + wob, groundY - 22 - i * 12, 7 - i, 0, Math.PI * 2);
          ctx.fill();
        }
        const warnFont = '22px ' + FONT;
        ctx.font = warnFont;
        ctx.fillStyle = COLORS.bad;
        ctx.textAlign = 'center';
        ctx.fillText('!', gy.x, groundY - 92);
      } else if (gy.phase === 'erupt') {
        const h = 190 + 25 * Math.sin(elapsed * 18);
        // Outer plume sheath (steam on ice worlds, glowing magma/steam on Orrok).
        const sheath = ctx.createLinearGradient(0, groundY, 0, groundY - h);
        sheath.addColorStop(0, strata.geyserBase);
        sheath.addColorStop(1, strata.geyserTop);
        ctx.fillStyle = sheath;
        ctx.beginPath();
        ctx.moveTo(gy.x - 22, groundY);
        ctx.lineTo(gy.x - 10, groundY - h);
        ctx.lineTo(gy.x + 10, groundY - h);
        ctx.lineTo(gy.x + 22, groundY);
        ctx.closePath();
        ctx.fill();
        // Bright core.
        const coreGrad = ctx.createLinearGradient(0, groundY, 0, groundY - h);
        coreGrad.addColorStop(0, strata.geyserCore);
        coreGrad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.moveTo(gy.x - 8, groundY);
        ctx.lineTo(gy.x - 4, groundY - h);
        ctx.lineTo(gy.x + 4, groundY - h);
        ctx.lineTo(gy.x + 8, groundY);
        ctx.closePath();
        ctx.fill();
        // Bright droplets at the plume head.
        ctx.fillStyle = strata.geyserCore;
        for (let i = 0; i < 5; i += 1) {
          const dx = (hashPair(i, Math.floor(elapsed * 10)) - 0.5) * 36;
          ctx.beginPath();
          ctx.arc(gy.x + dx, groundY - h - 6 - i * 4, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        // Vent warning badge above the erupting plume: a high-contrast amber-yellow
        // warning triangle (~1.4x the old dark disc) with a bold dark '!' — it reads
        // unmistakably at thumbnail size (the 'warn' phase draws a bare '!').
        ctx.fillStyle = '#ffb347';
        ctx.strokeStyle = 'rgba(10,6,5,0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(gy.x, groundY - h - 40);
        ctx.lineTo(gy.x + 17, groundY - h - 8);
        ctx.lineTo(gy.x - 17, groundY - h - 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        const badgeFont = 'bold 21px ' + FONT;
        ctx.font = badgeFont;
        ctx.fillStyle = '#1a0e04';
        ctx.textAlign = 'center';
        ctx.fillText('!', gy.x, groundY - h - 13);
      }
    }
    // Drill nodes: crystal clusters; a progress ring while drilling; a check when spent.
    // Labels are clamped to the visible field so the right-side Discovery Log never covers them.
    const nodeFont = '13px ' + FONT;
    const nodeSubFont = '11px ' + FONT;
    for (let v = 0; v < profile.nodes.length; v += 1) {
      const n = profile.nodes[v];
      const ny = profile.height(n.x);
      const lx = Math.min(Math.max(n.x, 80), 990);
      ctx.font = nodeFont;
      ctx.textAlign = 'center';
      if (n.done) {
        ctx.strokeStyle = 'rgba(238,241,245,0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(n.x, ny - 12, 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = COLORS.good;
        ctx.fillText('✓', n.x, ny - 30);
        ctx.fillStyle = COLORS.muted;
        ctx.fillText(n.name, lx, ny - 48);
        continue;
      }
      const glow = 10 + 6 * Math.sin(elapsed * 3 + v * 2);
      ctx.save();
      ctx.shadowColor = n.id === 'relic' ? COLORS.relic : strata.accent;
      ctx.shadowBlur = glow;
      ctx.fillStyle = n.id === 'relic' ? COLORS.relic : strata.accent;
      ctx.beginPath();
      ctx.moveTo(n.x, ny - 34);
      ctx.lineTo(n.x - 11, ny);
      ctx.lineTo(n.x + 11, ny);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(n.x + 14, ny - 20);
      ctx.lineTo(n.x + 6, ny);
      ctx.lineTo(n.x + 22, ny);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      if (rig.rover.drillNode === v) {
        // Drill progress ring: a faint gold track plus a bold cyan-white progress arc.
        ctx.save();
        ctx.strokeStyle = 'rgba(232,193,90,0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(n.x, ny - 14, 30, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#a8f0ff';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(n.x, ny - 14, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * n.progress);
        ctx.stroke();
        ctx.restore();
      }
      // Lift the drilled node's labels clear of the hero-scaled rover's roof and antenna.
      const lift = rig.rover.drillNode === v ? 30 : 0;
      ctx.fillStyle = n.id === 'relic' ? COLORS.relic : COLORS.text;
      ctx.fillText(n.name, lx, ny - 48 - lift);
      ctx.fillStyle = COLORS.muted;
      ctx.font = nodeSubFont;
      ctx.fillText(n.id === 'relic' ? 'RELIC CACHE' : n.ore + ' ORE', lx, ny - 62 - lift);
      ctx.font = nodeFont;
    }
    // Rover (hero-scaled 1.7x so it reads at thumbnail size). The body is drawn in a
    // scaled group; the drill beam is drawn in world space from the scaled arm tip.
    const buggy = rig.rover;
    const ry = buggy.height;
    const drilling = buggy.drillNode >= 0;
    const RS = ROVER_SCALE;
    ctx.save();
    ctx.translate(buggy.x, ry);
    ctx.rotate(buggy.tilt);
    ctx.scale(RS, RS);
    // Wheels.
    ctx.fillStyle = '#1b1e26';
    ctx.beginPath();
    ctx.arc(-20, -8, 10, 0, Math.PI * 2);
    ctx.arc(20, -8, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.roverDark;
    ctx.beginPath();
    ctx.arc(-20, -8, 4, 0, Math.PI * 2);
    ctx.arc(20, -8, 4, 0, Math.PI * 2);
    ctx.fill();
    // Body.
    ctx.fillStyle = COLORS.rover;
    ctx.fillRect(-32, -30, 64, 22);
    ctx.fillStyle = '#f4e3ac';
    ctx.fillRect(-26, -26, 22, 12);
    // Headlight glow at the nose.
    const lamp = ctx.createRadialGradient(34, -16, 2, 34, -16, 26);
    lamp.addColorStop(0, 'rgba(255,246,216,0.55)');
    lamp.addColorStop(1, 'rgba(255,246,216,0)');
    ctx.fillStyle = lamp;
    ctx.beginPath();
    ctx.arc(34, -16, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff6d8';
    ctx.fillRect(30, -20, 8, 8);
    // Drill arm (extends while drilling).
    ctx.strokeStyle = COLORS.roverDark;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(28, -18);
    ctx.lineTo(38 + (drilling ? 10 : 0), -4);
    ctx.stroke();
    // Antenna + beacon.
    ctx.strokeStyle = COLORS.roverDark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-8, -30);
    ctx.lineTo(-8, -42);
    ctx.stroke();
    ctx.fillStyle = COLORS.bad;
    ctx.beginPath();
    ctx.arc(-8, -44, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Drill beam + spark spray while drilling, in world space from the scaled arm tip
    // to the node: a bold glowing cyan-white plasma column, not a thin gold thread.
    // Widened so the beam reads at thumbnail size against the dark basalt.
    if (drilling) {
      const node = profile.nodes[buggy.drillNode];
      const tipLocal = { x: 48 * RS, y: -4 * RS };
      const cosA = Math.cos(buggy.tilt);
      const sinA = Math.sin(buggy.tilt);
      const tipX = buggy.x + tipLocal.x * cosA - tipLocal.y * sinA;
      const tipY = ry + tipLocal.x * sinA + tipLocal.y * cosA;
      const hitX = node.x;
      const hitY = profile.height(node.x) - 18;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(95,232,208,0.22)';
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(hitX, hitY);
      ctx.stroke();
      ctx.strokeStyle = '#5fe8d0';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(hitX, hitY);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(hitX, hitY);
      ctx.stroke();
      // Upward spark spray at the impact point.
      const frame = Math.floor(elapsed * 12);
      ctx.fillStyle = '#d8fff4';
      for (let i = 0; i < 10; i += 1) {
        const sx = hitX + (hashPair(i, frame) - 0.5) * 34;
        const sy = hitY - hashPair(i + 9, frame) * 26;
        ctx.fillRect(sx - 2, sy - 2, 4, 4);
      }
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 4; i += 1) {
        const sx = hitX + (hashPair(i + 20, frame) - 0.5) * 20;
        const sy = hitY - hashPair(i + 29, frame) * 18;
        ctx.fillRect(sx - 1.5, sy - 1.5, 3, 3);
      }
      // Impact flare: a bright radial burst where the beam strikes the node, plus
      // upward spark streaks and a contact glow along the basalt rim, so the active
      // drilling state punches through at thumbnail size.
      const flare = ctx.createRadialGradient(hitX, hitY, 0, hitX, hitY, 30);
      flare.addColorStop(0, 'rgba(255,255,255,0.95)');
      flare.addColorStop(0.5, 'rgba(95,232,208,0.55)');
      flare.addColorStop(1, 'rgba(95,232,208,0)');
      ctx.fillStyle = flare;
      ctx.beginPath();
      ctx.arc(hitX, hitY, 30, 0, Math.PI * 2);
      ctx.fill();
      // Bright contact glow along the basalt rim at the impact point.
      const rim = ctx.createRadialGradient(hitX, hitY + 3, 0, hitX, hitY + 3, 28);
      rim.addColorStop(0, 'rgba(216,255,244,0.9)');
      rim.addColorStop(0.5, 'rgba(95,232,208,0.4)');
      rim.addColorStop(1, 'rgba(95,232,208,0)');
      ctx.fillStyle = rim;
      ctx.beginPath();
      ctx.ellipse(hitX, hitY + 3, 28, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d8fff4';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      for (let i = 0; i < 9; i += 1) {
        const sx = hitX + (hashPair(i + 40, frame) - 0.5) * 30;
        const len = 18 + hashPair(i + 49, frame) * 22;
        ctx.beginPath();
        ctx.moveTo(sx, hitY - 4);
        ctx.lineTo(sx, hitY - 4 - len);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (drilling) {
      // Above the lifted ore label (ny - 84), so the two never collide; clamped to the
      // visible field like the node labels.
      const drillFont = '15px ' + FONT;
      ctx.font = drillFont;
      ctx.fillStyle = COLORS.gold;
      ctx.textAlign = 'center';
      ctx.fillText('DRILLING…', Math.min(Math.max(buggy.x, 80), 990), ry - 104);
    }
    // Node progress readout, bottom-left of the playfield.
    const readoutFont = '14px ' + FONT;
    ctx.font = readoutFont;
    ctx.fillStyle = COLORS.text;
    ctx.textAlign = 'left';
    ctx.fillText('NODES  ' + rig.drill.doneCount + ' / ' + rig.drill.total + '  ·  click a node or press 1 / 2 / 3 to move', 24, PLAYFIELD.height - 18);
  }
}
