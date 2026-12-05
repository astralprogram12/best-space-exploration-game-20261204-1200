// The star chart: the full sector view. Computes the fuel-range circle, plots the Relic
// Shortcut bypass lane, and draws the tactical chart (grid, worlds, rings, ship, readout).
// Drawing lives here because the chart is a view of its own, not the flight scene.

/**
 * The fuel-range circle: how far the ship can fly on its remaining fuel, at cruise thrust.
 * Radius scales with fuel; drawn as a dashed circle around the ship icon.
 */
function computeFuelRing(ledger, ship) {
  const cruiseSeconds = ledger.fuel / FUEL.drain;
  const range = Math.min(520, cruiseSeconds * 14);
  return { x: ship.x, y: ship.y, r: Math.max(30, range) };
}

/**
 * The shortcut bypass lane: the conduit path from the outer survey worlds through the Relic to
 * the Core, as a polyline for drawing. Thick and gold once the relic is found, dashed cyan
 * while the conduit is still dormant.
 */
function plotShortcutRoute(conduit) {
  return conduit.points.map((p) => ({ x: p.x, y: p.y }));
}

/**
 * The completed frame's focus framing: a modest 1.18x zoom about the survey-worlds /
 * Core centroid, so 04 reads as a distinct Core-centred climax instead of a copy of the
 * full-sector chart (02). Peripheral unvisited flavour worlds are pushed toward/off the
 * edges. The docked completion plate (screen space) and the background stay fixed; only
 * the constellation zooms. COMPLETE_PLATE is the docked readout's screen rect: a world
 * whose zoomed centre lands under it is skipped (it would be hidden behind the panel).
 */
const COMPLETE_ZOOM = 1.18;
const COMPLETE_FOCUS = { x: 740, y: 225 };
const COMPLETE_PLATE = { x: 190, y: 376, w: 420, h: 52 };

/** The chart view: grid, worlds with charted/uncharted rings, fuel ring, shortcut lane, ship. */
class StarChartView {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.target = null;
  }
  setTarget(world) {
    this.target = world;
  }
  draw(ctx, sector, ship, ledger, progress, elapsed) {
    // The completed survey renders over clean deep space (no tactical grid): the Core
    // culmination reads as an open-space constellation climax, not a copy of the chart.
    const complete = progress.complete;
    if (complete) {
      const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
      g.addColorStop(0, '#070b16');
      g.addColorStop(1, '#0a0f1e');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    } else {
      // Tactical grid.
      ctx.fillStyle = '#070b16';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.strokeStyle = 'rgba(60, 90, 140, 0.18)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= FIELD.width; x += 80) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, FIELD.height);
        ctx.stroke();
      }
      for (let y = 0; y <= FIELD.height; y += 80) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(FIELD.width, y);
        ctx.stroke();
      }
    }
    // Nebula wash + stars. The completed survey renders over clean deep space with half the
    // faint stars (cleaner contrast, smaller PNG).
    if (complete) {
      // Focused Core framing: a modest 1.18x zoom about the survey-worlds / Core
      // centroid, so 04 reads as a distinct Core-centred climax instead of a copy of
      // the full-sector chart. The background above and the docked readout below stay
      // in screen space; only the constellation zooms.
      ctx.save();
      ctx.translate(FIELD.width / 2, FIELD.height / 2);
      ctx.scale(COMPLETE_ZOOM, COMPLETE_ZOOM);
      ctx.translate(-COMPLETE_FOCUS.x, -COMPLETE_FOCUS.y);
    }
    drawNebulaWash(ctx);
    drawStarDots(ctx, sector.stars, elapsed, 1, complete ? 2 : 1);
    // The Relic Shortcut bypass lane (under the worlds).
    drawConduitLane(ctx, sector.conduit, sector.relic, elapsed);
    // Worlds.
    for (const w of sector.worlds) {
      // A world whose zoomed centre lands under the docked completion plate is
      // skipped (it would be hidden behind the panel); the zoom pushes the peripheral
      // flavour worlds toward the edges, and NYX lands on the plate.
      if (complete) {
        const sx = FIELD.width / 2 + COMPLETE_ZOOM * (w.x - COMPLETE_FOCUS.x);
        const sy = FIELD.height / 2 + COMPLETE_ZOOM * (w.y - COMPLETE_FOCUS.y);
        if (sx > COMPLETE_PLATE.x && sx < COMPLETE_PLATE.x + COMPLETE_PLATE.w &&
            sy > COMPLETE_PLATE.y && sy < COMPLETE_PLATE.y + COMPLETE_PLATE.h) {
          continue;
        }
      }
      drawPlanetBody(ctx, w, elapsed);
      // Charted vs uncharted ring.
      ctx.save();
      if (w.survey && w.charted) {
        ctx.strokeStyle = PALETTE.good;
        ctx.lineWidth = 3;
      } else if (w.survey) {
        ctx.strokeStyle = 'rgba(238,241,245,0.5)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
      } else {
        ctx.strokeStyle = 'rgba(238,241,245,0.25)';
        ctx.lineWidth = 1;
      }
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.r + 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      // Name + kind. On the completed frame the flavour worlds lose their names as
      // well as their subtitle tags, so only the charted survey worlds carry labels
      // and the constellation reads as a clean climax (and the dropped glyphs free
      // PNG headroom); survey worlds keep their ✓ CHARTED tags. THE CORE's label is
      // drawn after the scan rings, just outside the outermost ring with no plate.
      if (!(complete && (w.id === 'core' || !w.survey))) {
        ctx.font = '15px ' + FONT;
        ctx.fillStyle = PALETTE.text;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(w.name, w.x, w.y - w.r - 14);
        ctx.font = '11px ' + FONT;
        ctx.fillStyle = w.survey ? (w.charted ? PALETTE.good : PALETTE.gold) : PALETTE.muted;
        ctx.fillText(w.survey ? (w.charted ? '✓ CHARTED' : 'SURVEY TARGET') : w.kind, w.x, w.y + w.r + 18);
      }
    }
    // The relic.
    drawRelicMarker(ctx, sector.relic, sector.conduit.active, elapsed);
    // Fuel-range circle around the ship.
    const ring = computeFuelRing(ledger, ship);
    ctx.save();
    ctx.strokeStyle = 'rgba(125,255,158,0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.font = '12px ' + FONT;
    ctx.fillStyle = PALETTE.good;
    ctx.textAlign = 'left';
    ctx.fillText('FUEL RANGE', ring.x + 8, ring.y - ring.r + 14);
    // Ship icon (enlarged once the survey is complete, so 04 reads as a culmination).
    drawShipIcon(ctx, ship, progress.complete ? 1.5 : 1);
    // Completed survey: golden harmonic scan rings pulsing from the Core, and bright
    // converging conduit chevrons along the relic-to-Core leg. Crisp vector geometry only
    // (no blur or grain) so the frame stays under the 256 KiB cap.
    if (progress.complete) {
      const core = findWorld(sector, 'core');
      if (core) {
        for (let i = 0; i < 3; i += 1) {
          const rr = core.r + 16 + i * 18 + 5 * Math.sin(elapsed * 2 + i * 1.2);
          ctx.save();
          ctx.strokeStyle = 'rgba(232,193,90,' + (0.8 - i * 0.22) + ')';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(core.x, core.y, rr, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        // Chevrons on the conduit's relic-to-Core leg, pointing at the Core.
        const p0 = sector.conduit.points[0];
        const c = { x: sector.conduit.points[1].x, y: sector.conduit.points[1].y - 40 };
        const p2 = sector.conduit.points[2];
        ctx.save();
        ctx.strokeStyle = PALETTE.conduitGold;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        for (const t of [0.62, 0.74, 0.86]) {
          const u = 1 - t;
          const bx = u * u * p0.x + 2 * u * t * c.x + t * t * p2.x;
          const by = u * u * p0.y + 2 * u * t * c.y + t * t * p2.y;
          const tx = 2 * u * (c.x - p0.x) + 2 * t * (p2.x - c.x);
          const ty = 2 * u * (c.y - p0.y) + 2 * t * (p2.y - c.y);
          ctx.save();
          ctx.translate(bx, by);
          ctx.rotate(Math.atan2(ty, tx));
          ctx.beginPath();
          ctx.moveTo(-7, -7);
          ctx.lineTo(3, 0);
          ctx.lineTo(-7, 7);
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
        // "THE CORE" sits just outside the outermost harmonic scan ring (max radius
        // core.r + 16 + 2*18 + 5), with no backing plate and no ANOMALY sub-label —
        // the docked completion plate already identifies THE CORE as charted — so all
        // 3 concentric rings stay unbroken and the plate removal frees PNG bytes.
        ctx.font = '15px ' + FONT;
        ctx.fillStyle = PALETTE.text;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(core.name, core.x, core.y - core.r - 69);
      }
    }
    if (complete) ctx.restore();
    // Compact docked target readout (a small panel, never a modal). Docked bottom-left,
    // below the planet cluster: the old top-left box occluded VELMIRA.
    if (this.target) {
      const w = this.target;
      const x = 190;
      const y = 376;
      if (complete) {
        // Expedition completion readout: the anti-climactic "No landing here" copy is
        // replaced by the survey totals, read live from the ledger (never hardcoded).
        const pw = 420;
        ctx.fillStyle = PALETTE.panel;
        ctx.fillRect(x, y, pw, 52);
        ctx.strokeStyle = PALETTE.panelEdge;
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, pw - 2, 50);
        ctx.font = '16px ' + FONT;
        ctx.fillStyle = PALETTE.gold;
        ctx.textAlign = 'left';
        ctx.fillText('THE CORE — CHARTED', x + 12, y + 20);
        ctx.font = '11px ' + FONT;
        ctx.fillStyle = PALETTE.text;
        ctx.fillText('3/3 SURVEYS · RELIC CONDUIT LOCKED · ' + ledger.ore + ' ORE / ' + ledger.data + ' DATA', x + 12, y + 40);
      } else {
        ctx.fillStyle = PALETTE.panel;
        ctx.fillRect(x, y, 300, 52);
        ctx.strokeStyle = PALETTE.panelEdge;
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, 298, 50);
        ctx.font = '16px ' + FONT;
        ctx.fillStyle = PALETTE.text;
        ctx.textAlign = 'left';
        ctx.fillText(w.name, x + 12, y + 19);
        ctx.font = '12px ' + FONT;
        ctx.fillStyle = PALETTE.muted;
        ctx.fillText(w.kind + (w.survey ? (w.charted ? '  ·  ✓ CHARTED' : '  ·  UNCHARTED') : ''), x + 12, y + 34);
        ctx.fillStyle = w.survey && !w.charted ? PALETTE.gold : PALETTE.muted;
        ctx.fillText(w.survey && !w.charted ? 'Fly into the ring, press [3] to land' : 'No landing here', x + 12, y + 48);
      }
    }
  }
}
