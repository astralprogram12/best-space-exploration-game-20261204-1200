// Surface rendering: the planetary cutaway — atmospheric sky, layered spline strata, the
// three drill nodes, the rover with its drill beam and sparks, and the geysers. Paints the
// rig's state.

/** One aurora band: a translucent sine ribbon across the sky. Fixed phase, so every render
 *  is identical. */
function drawAuroraBand(c, y0, sway, tint, shift, weight) {
  c.save();
  c.strokeStyle = tint;
  c.lineWidth = weight;
  c.lineCap = 'round';
  c.beginPath();
  for (let px = 0; px <= FIELD.width; px += 16) {
    const py = y0 + Math.sin(px * 0.008 + shift) * sway;
    if (px === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.stroke();
  c.restore();
}

/** Distant glacier spires: dark silhouetted peaks rising from behind the terrain ridge. */
function drawGlacierSpires(c, tint) {
  const peaks = [
    { x: 90, tip: 190, w: 84 },
    { x: 168, tip: 222, w: 64 },
    { x: 920, tip: 200, w: 78 },
    { x: 1150, tip: 178, w: 92 },
  ];
  c.fillStyle = tint;
  for (const peak of peaks) {
    c.beginPath();
    c.moveTo(peak.x - peak.w / 2, 350);
    c.lineTo(peak.x, peak.tip);
    c.lineTo(peak.x + peak.w / 2, 350);
    c.closePath();
    c.fill();
  }
}

/** The ringed giant in the upper sky: a clean planetary body, fully inside the frame.
 *  Colours come from the world's strata (pale ice giant on Velmira, warm amber giant on Orrok). */
function drawSkyGiant(c, strata) {
  const x = 880;
  const y = 84;
  const r = 32;
  const shade = c.createRadialGradient(x - r * 0.4, y - r * 0.45, 2, x, y, r + 4);
  shade.addColorStop(0, strata.giant[0]);
  shade.addColorStop(0.55, strata.giant[1]);
  shade.addColorStop(1, strata.giant[2]);
  c.fillStyle = shade;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = strata.giantRing;
  c.lineWidth = 3;
  c.beginPath();
  c.ellipse(x, y, r + 20, 9, -0.3, 0, Math.PI * 2);
  c.stroke();
}

/** Distant volcanic ridges: jagged dark silhouettes with glowing ember craters, for the
 *  Orrok diorama. Fixed positions, so every render is identical. */
function drawVolcanicRidges(c, tint) {
  const peaks = [
    { x: 80, tip: 210, w: 150 },
    { x: 220, tip: 250, w: 110 },
    { x: 980, tip: 220, w: 140 },
    { x: 1140, tip: 190, w: 120 },
  ];
  c.fillStyle = tint;
  for (const peak of peaks) {
    c.beginPath();
    c.moveTo(peak.x - peak.w / 2, 350);
    c.lineTo(peak.x - peak.w * 0.2, peak.tip + 26);
    c.lineTo(peak.x, peak.tip);
    c.lineTo(peak.x + peak.w * 0.25, peak.tip + 30);
    c.lineTo(peak.x + peak.w / 2, 350);
    c.closePath();
    c.fill();
  }
  // Glowing ember craters on the two tallest ridges.
  c.fillStyle = 'rgba(255,140,66,0.9)';
  c.beginPath();
  c.arc(80, 214, 4, 0, Math.PI * 2);
  c.arc(1140, 194, 4, 0, Math.PI * 2);
  c.fill();
}

/** The hero lander: the ship the crew arrived in, parked on the left basalt ridge. Rendered
 *  ~1.6x larger in the crisp pale-white/orange hull colours of the space ship (the same hull,
 *  so the space → surface scale link reads at thumbnail size), with angled landing legs
 *  anchored cleanly on the ridge and a bright cyan-white cockpit/beacon pip. Spans x ≈ 60–130,
 *  clear of Node 1 (x ~190–250) and of the rover's drilling position. */
function drawLander(c, profile) {
  const lx = 95;
  const ly = profile.heightAt(lx);
  c.save();
  c.translate(lx, ly);
  c.scale(1.6, 1.6);
  // Angled landing legs anchored on the ridge (mid-tone so they read against the basalt).
  c.strokeStyle = '#6B5A3A';
  c.lineWidth = 4;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-14, -8);
  c.lineTo(-30, 2);
  c.moveTo(14, -8);
  c.lineTo(30, 2);
  c.stroke();
  // Pale-white hull with an orange stripe (the ship's colours).
  c.fillStyle = PALETTE.ship;
  c.strokeStyle = PALETTE.panelEdge;
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(-24, -10);
  c.lineTo(-18, -34);
  c.lineTo(18, -34);
  c.lineTo(24, -10);
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = PALETTE.shipAccent;
  c.fillRect(-24, -17, 48, 5);
  // Dome + dish.
  c.fillStyle = PALETTE.text;
  c.beginPath();
  c.arc(0, -34, 7, Math.PI, 0);
  c.fill();
  c.strokeStyle = PALETTE.panelEdge;
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(20, -30);
  c.lineTo(30, -42);
  c.stroke();
  // Bright cyan-white cockpit/beacon pip.
  c.fillStyle = '#A8F0FF';
  c.shadowColor = '#A8F0FF';
  c.shadowBlur = 8;
  c.beginPath();
  c.arc(0, -26, 4, 0, Math.PI * 2);
  c.fill();
  c.shadowBlur = 0;
  c.restore();
}

/** The surface diorama view: sky, ridge, strata cutaway, nodes, geysers, rover. */
class SurfaceRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }
  draw(game) {
    const c = this.ctx;
    const rig = game.surfaceRig;
    const state = game.state;
    const elapsed = state.elapsed;
    const terrain = rig.profile;
    const coat = rig.strata;
    const world = rig.world;
    // Sky.
    const sky = c.createLinearGradient(0, 0, 0, FIELD.height);
    sky.addColorStop(0, coat.sky[0]);
    sky.addColorStop(0.55, coat.sky[1]);
    sky.addColorStop(1, '#0A0A0E');
    c.fillStyle = sky;
    c.fillRect(0, 0, FIELD.width, FIELD.height);
    drawStarDots(c, game.sector.stars, elapsed);
    // Aurora bands and the distant ridge line. Volcanic worlds get jagged ember-lit ridges;
    // ice/desert worlds keep the glacier spires. The ringed giant is framed cleanly in the
    // upper sky (the old low sun sat half-hidden behind the Discovery Log panel).
    drawAuroraBand(c, 92, 14, 'rgba(95,232,208,0.10)', 0.6, 20);
    drawAuroraBand(c, 142, 18, 'rgba(125,255,158,0.08)', 2.1, 26);
    if (coat.volcanic) drawVolcanicRidges(c, coat.ridge);
    else drawGlacierSpires(c, coat.spire);
    drawSkyGiant(c, coat);
    // World banner.
    c.font = `24px ${FONT}`;
    c.fillStyle = PALETTE.text;
    c.textAlign = 'left';
    c.fillText(world.name + ' — ' + world.kind, 24, 78);
    c.font = `14px ${FONT}`;
    c.fillStyle = PALETTE.muted;
    c.fillText(world.oreName + '  ·  drill all 3 nodes to chart this world', 24, 100);
    // Strata: three layers stacked under the spline curve.
    const crest = [];
    for (let px = 0; px <= FIELD.width; px += 16) crest.push({ x: px, y: terrain.heightAt(px) });
    for (let depth = 0; depth < 3; depth += 1) {
      c.fillStyle = coat.layers[depth];
      c.beginPath();
      c.moveTo(0, crest[0].y + depth * 46);
      for (const p of crest) c.lineTo(p.x, p.y + depth * 46);
      c.lineTo(FIELD.width, FIELD.height);
      c.lineTo(0, FIELD.height);
      c.closePath();
      c.fill();
      // Strata edge line.
      c.strokeStyle = 'rgba(0,0,0,0.35)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(0, crest[0].y + depth * 46);
      for (const p of crest) c.lineTo(p.x, p.y + depth * 46);
      c.stroke();
    }
    // Bright frost line along the terrain surface, so the ice cap reads as a distinct layer.
    c.strokeStyle = 'rgba(168,224,248,0.85)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, crest[0].y);
    for (const p of crest) c.lineTo(p.x, p.y);
    c.stroke();
    // Crystal facets in the mid layer and glowing mineral veins in the bedrock. Fixed
    // positions from the spline, so every render is identical. Colours come from the
    // world's strata: ice facets + cyan veins on Velmira, obsidian facets (magma-rimmed)
    // + glowing magma veins on Orrok.
    c.fillStyle = coat.facet;
    for (let k = 0; k < 8; k += 1) {
      const px = 120 + k * 150;
      const py = terrain.heightAt(px) + 62;
      const pr = 4 + hash2(k, 7) * 3;
      c.save();
      c.translate(px, py);
      c.rotate(Math.PI / 4);
      c.fillRect(-pr, -pr, pr * 2, pr * 2);
      if (coat.facetStroke) {
        c.strokeStyle = coat.facetStroke;
        c.lineWidth = 1.5;
        c.strokeRect(-pr, -pr, pr * 2, pr * 2);
      }
      c.restore();
    }
    c.strokeStyle = coat.vein;
    c.lineWidth = 2;
    const seams = [[300, 100], [700, 104], [1000, 98]];
    for (let k = 0; k < seams.length; k += 1) {
      const sx = seams[k][0];
      const sy = terrain.heightAt(sx) + seams[k][1];
      c.beginPath();
      c.moveTo(sx, sy);
      c.lineTo(sx + 22, sy + 12);
      c.lineTo(sx + 14, sy + 22);
      c.lineTo(sx + 36, sy + 32);
      c.stroke();
    }
    // Ground speckles (fixed pattern from the hash, not random per frame).
    c.fillStyle = 'rgba(0,0,0,0.25)';
    for (let k = 0; k < 46; k += 1) {
      const px = (k * 173 + 41) % FIELD.width;
      const py = terrain.heightAt(px) + 14 + ((k * 97) % 90);
      c.fillRect(px, py, 5, 3);
    }
    // Rover spline track: a subtle glowing dashed line linking Node 1 (extracted) →
    // Node 2 (drilling) → Node 3 (Relic Cache) along the terrain spline, so the 3-node
    // diorama mechanic is explicit in a single glance. Drawn on the strata, under the
    // lander, geysers and nodes.
    c.save();
    c.strokeStyle = 'rgba(95,232,208,0.45)';
    c.lineWidth = 3;
    c.setLineDash([7, 7]);
    c.beginPath();
    for (let px = terrain.nodes[0].x; px <= terrain.nodes[2].x; px += 12) {
      const py = terrain.heightAt(px) - 7;
      if (px === terrain.nodes[0].x) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.stroke();
    c.strokeStyle = 'rgba(216,255,244,0.8)';
    c.lineWidth = 1.5;
    c.stroke();
    c.restore();
    // The parked lander on the left ridge (volcanic diorama only), sitting on the spline.
    if (coat.volcanic) drawLander(c, terrain);
    // Geysers.
    for (const vent of terrain.geysers) {
      const ventY = terrain.heightAt(vent.x);
      c.fillStyle = coat.layers[2];
      c.beginPath();
      c.moveTo(vent.x - 22, ventY);
      c.lineTo(vent.x - 12, ventY - 14);
      c.lineTo(vent.x + 12, ventY - 14);
      c.lineTo(vent.x + 22, ventY);
      c.closePath();
      c.fill();
      // Hazard arc: a bright high-contrast dashed danger ring over an active geyser, so the
      // hazard pops in stills.
      if (vent.phase !== 'idle') {
        c.save();
        c.strokeStyle = 'rgba(255,90,70,0.95)';
        c.lineWidth = 3.5;
        c.setLineDash([8, 6]);
        c.beginPath();
        c.arc(vent.x, ventY, 78, Math.PI, 0);
        c.stroke();
        c.restore();
      }
      if (vent.phase === 'warn') {
        c.fillStyle = 'rgba(238,241,245,0.5)';
        for (let k = 0; k < 5; k += 1) {
          const wob = Math.sin(elapsed * 6 + k * 1.7) * 6;
          c.beginPath();
          c.arc(vent.x + wob, ventY - 22 - k * 12, 7 - k, 0, Math.PI * 2);
          c.fill();
        }
        c.font = `22px ${FONT}`;
        c.fillStyle = PALETTE.bad;
        c.textAlign = 'center';
        c.fillText('!', vent.x, ventY - 92);
      } else if (vent.phase === 'erupt') {
        const h = 190 + 25 * Math.sin(elapsed * 18);
        // Outer plume sheath (steam on ice worlds, glowing magma/steam on Orrok).
        const sheath = c.createLinearGradient(0, ventY, 0, ventY - h);
        sheath.addColorStop(0, coat.geyserBase);
        sheath.addColorStop(1, coat.geyserTop);
        c.fillStyle = sheath;
        c.beginPath();
        c.moveTo(vent.x - 22, ventY);
        c.lineTo(vent.x - 10, ventY - h);
        c.lineTo(vent.x + 10, ventY - h);
        c.lineTo(vent.x + 22, ventY);
        c.closePath();
        c.fill();
        // Bright core.
        const coreGrad = c.createLinearGradient(0, ventY, 0, ventY - h);
        coreGrad.addColorStop(0, coat.geyserCore);
        coreGrad.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = coreGrad;
        c.beginPath();
        c.moveTo(vent.x - 8, ventY);
        c.lineTo(vent.x - 4, ventY - h);
        c.lineTo(vent.x + 4, ventY - h);
        c.lineTo(vent.x + 8, ventY);
        c.closePath();
        c.fill();
        // Bright droplets at the plume head.
        c.fillStyle = coat.geyserCore;
        for (let k = 0; k < 5; k += 1) {
          const dx = (hash2(k, Math.floor(elapsed * 10)) - 0.5) * 36;
          c.beginPath();
          c.arc(vent.x + dx, ventY - h - 6 - k * 4, 3, 0, Math.PI * 2);
          c.fill();
        }
        // Vent warning badge above the erupting plume: a high-contrast amber-yellow
        // warning triangle (~1.4x the old dark disc) with a bold dark '!' — it reads
        // unmistakably at thumbnail size (the 'warn' phase draws a bare '!').
        c.fillStyle = '#FFB347';
        c.strokeStyle = 'rgba(10,6,5,0.9)';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(vent.x, ventY - h - 40);
        c.lineTo(vent.x + 17, ventY - h - 8);
        c.lineTo(vent.x - 17, ventY - h - 8);
        c.closePath();
        c.fill();
        c.stroke();
        c.font = `bold 21px ${FONT}`;
        c.fillStyle = '#1A0E04';
        c.textAlign = 'center';
        c.fillText('!', vent.x, ventY - h - 13);
      }
    }
    // Drill nodes: crystal clusters; a progress ring while drilling; a check when spent.
    // Labels are clamped to the visible field so the right-side Discovery Log never covers them.
    for (let k = 0; k < terrain.nodes.length; k += 1) {
      const node = terrain.nodes[k];
      const nodeY = terrain.heightAt(node.x);
      const labelX = Math.min(Math.max(node.x, 80), 990);
      c.font = `13px ${FONT}`;
      c.textAlign = 'center';
      if (node.done) {
        c.strokeStyle = 'rgba(238,241,245,0.35)';
        c.lineWidth = 2;
        c.beginPath();
        c.arc(node.x, nodeY - 12, 12, 0, Math.PI * 2);
        c.stroke();
        c.fillStyle = PALETTE.good;
        c.fillText('✓', node.x, nodeY - 30);
        c.fillStyle = PALETTE.muted;
        c.fillText(node.name, labelX, nodeY - 48);
        continue;
      }
      const glow = 10 + 6 * Math.sin(elapsed * 3 + k * 2);
      c.save();
      c.shadowColor = node.id === 'relic' ? PALETTE.relic : coat.accent;
      c.shadowBlur = glow;
      c.fillStyle = node.id === 'relic' ? PALETTE.relic : coat.accent;
      c.beginPath();
      c.moveTo(node.x, nodeY - 34);
      c.lineTo(node.x - 11, nodeY);
      c.lineTo(node.x + 11, nodeY);
      c.closePath();
      c.fill();
      c.beginPath();
      c.moveTo(node.x + 14, nodeY - 20);
      c.lineTo(node.x + 6, nodeY);
      c.lineTo(node.x + 22, nodeY);
      c.closePath();
      c.fill();
      c.restore();
      if (rig.rover.drillNode === k) {
        // Drill progress ring: a faint gold track plus a bold cyan-white progress arc.
        c.save();
        c.strokeStyle = 'rgba(232,193,90,0.35)';
        c.lineWidth = 2;
        c.beginPath();
        c.arc(node.x, nodeY - 14, 30, 0, Math.PI * 2);
        c.stroke();
        c.strokeStyle = '#A8F0FF';
        c.lineWidth = 5;
        c.beginPath();
        c.arc(node.x, nodeY - 14, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * node.progress);
        c.stroke();
        c.restore();
      }
      // Lift the drilled node's labels clear of the hero-scaled rover's roof and antenna.
      const raise = rig.rover.drillNode === k ? 30 : 0;
      c.fillStyle = node.id === 'relic' ? PALETTE.relic : PALETTE.text;
      c.fillText(node.name, labelX, nodeY - 48 - raise);
      c.fillStyle = PALETTE.muted;
      c.font = `11px ${FONT}`;
      c.fillText(node.id === 'relic' ? 'RELIC CACHE' : node.ore + ' ORE', labelX, nodeY - 62 - raise);
      c.font = `13px ${FONT}`;
    }
    // Rover (hero-scaled 1.7x so it reads at thumbnail size). The body is drawn in a scaled
    // group; the drill beam is drawn in world space from the scaled arm tip.
    const rover = rig.rover;
    const roverY = rover.y;
    const drilling = rover.drillNode >= 0;
    const mag = ROVER_DRAW_SCALE;
    c.save();
    c.translate(rover.x, roverY);
    c.rotate(rover.angle);
    c.scale(mag, mag);
    // Wheels.
    c.fillStyle = '#1B1E26';
    c.beginPath();
    c.arc(-20, -8, 10, 0, Math.PI * 2);
    c.arc(20, -8, 10, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = PALETTE.roverDark;
    c.beginPath();
    c.arc(-20, -8, 4, 0, Math.PI * 2);
    c.arc(20, -8, 4, 0, Math.PI * 2);
    c.fill();
    // Body.
    c.fillStyle = PALETTE.rover;
    c.fillRect(-32, -30, 64, 22);
    c.fillStyle = '#F4E3AC';
    c.fillRect(-26, -26, 22, 12);
    // Headlight glow at the nose.
    const lamp = c.createRadialGradient(34, -16, 2, 34, -16, 26);
    lamp.addColorStop(0, 'rgba(255,246,216,0.55)');
    lamp.addColorStop(1, 'rgba(255,246,216,0)');
    c.fillStyle = lamp;
    c.beginPath();
    c.arc(34, -16, 26, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#FFF6D8';
    c.fillRect(30, -20, 8, 8);
    // Drill arm (extends while drilling).
    c.strokeStyle = PALETTE.roverDark;
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(28, -18);
    c.lineTo(38 + (drilling ? 10 : 0), -4);
    c.stroke();
    // Antenna + beacon.
    c.strokeStyle = PALETTE.roverDark;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-8, -30);
    c.lineTo(-8, -42);
    c.stroke();
    c.fillStyle = PALETTE.bad;
    c.beginPath();
    c.arc(-8, -44, 3, 0, Math.PI * 2);
    c.fill();
    c.restore();
    // Drill beam + spark spray while drilling, in world space from the scaled arm tip to the
    // node: a bold glowing cyan-white plasma column, not a thin gold thread. Widened so the
    // beam reads at thumbnail size against the dark basalt.
    if (drilling) {
      const node = terrain.nodes[rover.drillNode];
      const tipLocal = { x: 48 * mag, y: -4 * mag };
      const ca = Math.cos(rover.angle);
      const sa = Math.sin(rover.angle);
      const bx = rover.x + tipLocal.x * ca - tipLocal.y * sa;
      const by = roverY + tipLocal.x * sa + tipLocal.y * ca;
      const tx = node.x;
      const ty = terrain.heightAt(node.x) - 18;
      c.save();
      c.lineCap = 'round';
      c.strokeStyle = 'rgba(95,232,208,0.22)';
      c.lineWidth = 16;
      c.beginPath();
      c.moveTo(bx, by);
      c.lineTo(tx, ty);
      c.stroke();
      c.strokeStyle = '#5FE8D0';
      c.lineWidth = 8;
      c.beginPath();
      c.moveTo(bx, by);
      c.lineTo(tx, ty);
      c.stroke();
      c.strokeStyle = '#FFFFFF';
      c.lineWidth = 3.5;
      c.beginPath();
      c.moveTo(bx, by);
      c.lineTo(tx, ty);
      c.stroke();
      // Upward spark spray at the impact point.
      const tick = Math.floor(elapsed * 12);
      c.fillStyle = '#D8FFF4';
      for (let k = 0; k < 10; k += 1) {
        const sx = tx + (hash2(k, tick) - 0.5) * 34;
        const sy = ty - hash2(k + 9, tick) * 26;
        c.fillRect(sx - 2, sy - 2, 4, 4);
      }
      c.fillStyle = '#FFFFFF';
      for (let k = 0; k < 4; k += 1) {
        const sx = tx + (hash2(k + 20, tick) - 0.5) * 20;
        const sy = ty - hash2(k + 29, tick) * 18;
        c.fillRect(sx - 1.5, sy - 1.5, 3, 3);
      }
      // Impact flare: a bright radial burst where the beam strikes the node, plus upward
      // spark streaks and a contact glow along the basalt rim, so the active drilling
      // state punches through at thumbnail size.
      const burst = c.createRadialGradient(tx, ty, 0, tx, ty, 30);
      burst.addColorStop(0, 'rgba(255,255,255,0.95)');
      burst.addColorStop(0.5, 'rgba(95,232,208,0.55)');
      burst.addColorStop(1, 'rgba(95,232,208,0)');
      c.fillStyle = burst;
      c.beginPath();
      c.arc(tx, ty, 30, 0, Math.PI * 2);
      c.fill();
      // Bright contact glow along the basalt rim at the impact point.
      const edge = c.createRadialGradient(tx, ty + 3, 0, tx, ty + 3, 28);
      edge.addColorStop(0, 'rgba(216,255,244,0.9)');
      edge.addColorStop(0.5, 'rgba(95,232,208,0.4)');
      edge.addColorStop(1, 'rgba(95,232,208,0)');
      c.fillStyle = edge;
      c.beginPath();
      c.ellipse(tx, ty + 3, 28, 6, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#D8FFF4';
      c.lineWidth = 3;
      c.lineCap = 'round';
      for (let k = 0; k < 9; k += 1) {
        const sx = tx + (hash2(k + 40, tick) - 0.5) * 30;
        const len = 18 + hash2(k + 49, tick) * 22;
        c.beginPath();
        c.moveTo(sx, ty - 4);
        c.lineTo(sx, ty - 4 - len);
        c.stroke();
      }
      c.restore();
    }
    if (drilling) {
      // Above the lifted ore label (ny - 84), so the two never collide; clamped to the
      // visible field like the node labels.
      c.font = `15px ${FONT}`;
      c.fillStyle = PALETTE.gold;
      c.textAlign = 'center';
      c.fillText('DRILLING…', Math.min(Math.max(rover.x, 80), 990), roverY - 104);
    }
    // Node progress readout, bottom-left of the playfield.
    c.font = `14px ${FONT}`;
    c.fillStyle = PALETTE.text;
    c.textAlign = 'left';
    c.fillText('NODES  ' + rig.drill.doneCount + ' / ' + rig.drill.total + '  ·  click a node or press 1 / 2 / 3 to move', 24, FIELD.height - 18);
  }
}
