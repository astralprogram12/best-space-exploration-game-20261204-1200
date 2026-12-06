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
 * The shortcut bypass lane: the conduit path from the outer survey worlds through the Relic
 * to the Core, as a polyline for drawing. Thick and gold once the relic is found, dashed
 * cyan while the conduit is still dormant.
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
  draw(c, sector, ship, ledger, progress, elapsed) {
    // The completed survey renders over clean deep space (no tactical grid): the Core
    // culmination reads as an open-space constellation climax, not a copy of the chart.
    const done = progress.complete;
    if (done) {
      const bg = c.createLinearGradient(0, 0, 0, FIELD.height);
      bg.addColorStop(0, '#070B16');
      bg.addColorStop(1, '#0A0F1E');
      c.fillStyle = bg;
      c.fillRect(0, 0, FIELD.width, FIELD.height);
    } else {
      // Tactical grid.
      c.fillStyle = '#070B16';
      c.fillRect(0, 0, FIELD.width, FIELD.height);
      c.strokeStyle = 'rgba(60,90,140,0.18)';
      c.lineWidth = 1;
      for (let col = 0; col <= FIELD.width; col += 80) {
        c.beginPath();
        c.moveTo(col, 0);
        c.lineTo(col, FIELD.height);
        c.stroke();
      }
      for (let row = 0; row <= FIELD.height; row += 80) {
        c.beginPath();
        c.moveTo(0, row);
        c.lineTo(FIELD.width, row);
        c.stroke();
      }
    }
    // Nebula wash + stars. The completed survey renders over clean deep space with half
    // the faint stars (cleaner contrast, smaller PNG).
    if (done) {
      // Focused Core framing: a modest 1.18x zoom about the survey-worlds / Core
      // centroid, so 04 reads as a distinct Core-centred climax instead of a copy of
      // the full-sector chart. The background above and the docked readout below stay
      // in screen space; only the constellation zooms.
      c.save();
      c.translate(FIELD.width / 2, FIELD.height / 2);
      c.scale(COMPLETE_ZOOM, COMPLETE_ZOOM);
      c.translate(-COMPLETE_FOCUS.x, -COMPLETE_FOCUS.y);
    }
    drawNebulaWash(c);
    drawStarDots(c, sector.stars, elapsed, 1, done ? 2 : 1);
    // The Relic Shortcut bypass lane (under the worlds).
    drawConduitLane(c, sector.conduit, sector.relic, elapsed);
    // Worlds.
    for (const world of sector.worlds) {
      // A world whose zoomed centre lands under the docked completion plate is
      // skipped (it would be hidden behind the panel); the zoom pushes the peripheral
      // flavour worlds toward the edges, and NYX lands on the plate.
      if (done) {
        const sx = FIELD.width / 2 + COMPLETE_ZOOM * (world.x - COMPLETE_FOCUS.x);
        const sy = FIELD.height / 2 + COMPLETE_ZOOM * (world.y - COMPLETE_FOCUS.y);
        if (sx > COMPLETE_PLATE.x && sx < COMPLETE_PLATE.x + COMPLETE_PLATE.w &&
            sy > COMPLETE_PLATE.y && sy < COMPLETE_PLATE.y + COMPLETE_PLATE.h) {
          continue;
        }
      }
      drawPlanetBody(c, world, elapsed);
      // Charted vs uncharted ring.
      c.save();
      if (world.survey && world.charted) {
        c.strokeStyle = PALETTE.good;
        c.lineWidth = 3;
      } else if (world.survey) {
        c.strokeStyle = 'rgba(238,241,245,0.5)';
        c.lineWidth = 2;
        c.setLineDash([6, 6]);
      } else {
        c.strokeStyle = 'rgba(238,241,245,0.25)';
        c.lineWidth = 1;
      }
      c.beginPath();
      c.arc(world.x, world.y, world.r + 8, 0, Math.PI * 2);
      c.stroke();
      c.restore();
      // Name + kind. On the completed frame the flavour worlds lose their names as
      // well as their subtitle tags, so only the charted survey worlds carry labels
      // and the constellation reads as a clean climax (and the dropped glyphs free
      // PNG headroom); survey worlds keep their ✓ CHARTED tags. THE CORE's label is
      // drawn after the scan rings, just outside the outermost ring with no plate.
      if (!(done && (world.id === 'core' || !world.survey))) {
        c.font = `15px ${FONT}`;
        c.fillStyle = PALETTE.text;
        c.textAlign = 'center';
        c.textBaseline = 'alphabetic';
        c.fillText(world.name, world.x, world.y - world.r - 14);
        c.font = `11px ${FONT}`;
        c.fillStyle = world.survey ? (world.charted ? PALETTE.good : PALETTE.gold) : PALETTE.muted;
        c.fillText(world.survey ? (world.charted ? '✓ CHARTED' : 'SURVEY TARGET') : world.kind, world.x, world.y + world.r + 18);
      }
    }
    // The relic.
    drawRelicMarker(c, sector.relic, sector.conduit.active, elapsed);
    // Fuel-range circle around the ship.
    const ring = computeFuelRing(ledger, ship);
    c.save();
    c.strokeStyle = 'rgba(125,255,158,0.55)';
    c.lineWidth = 2;
    c.setLineDash([10, 8]);
    c.beginPath();
    c.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
    c.stroke();
    c.restore();
    c.font = `12px ${FONT}`;
    c.fillStyle = PALETTE.good;
    c.textAlign = 'left';
    c.fillText('FUEL RANGE', ring.x + 8, ring.y - ring.r + 14);
    // Ship icon (enlarged once the survey is complete, so 04 reads as a culmination).
    drawShipIcon(c, ship, progress.complete ? 1.5 : 1);
    // Completed survey: golden harmonic scan rings pulsing from the Core, and bright
    // converging conduit chevrons along the relic-to-Core leg. Crisp vector geometry
    // only (no blur or grain) so the frame stays under the 256 KiB cap.
    if (progress.complete) {
      const core = findWorld(sector, 'core');
      if (core) {
        for (let k = 0; k < 3; k += 1) {
          const radius = core.r + 16 + k * 18 + 5 * Math.sin(elapsed * 2 + k * 1.2);
          c.save();
          c.strokeStyle = 'rgba(232,193,90,' + (0.8 - k * 0.22) + ')';
          c.lineWidth = 2.5;
          c.beginPath();
          c.arc(core.x, core.y, radius, 0, Math.PI * 2);
          c.stroke();
          c.restore();
        }
        // Chevrons on the conduit's relic-to-Core leg, pointing at the Core.
        const legA = sector.conduit.points[0];
        const legB = { x: sector.conduit.points[1].x, y: sector.conduit.points[1].y - 40 };
        const legC = sector.conduit.points[2];
        c.save();
        c.strokeStyle = PALETTE.conduitGold;
        c.lineWidth = 3;
        c.lineCap = 'round';
        for (const t of [0.62, 0.74, 0.86]) {
          const u = 1 - t;
          const bx = u * u * legA.x + 2 * u * t * legB.x + t * t * legC.x;
          const by = u * u * legA.y + 2 * u * t * legB.y + t * t * legC.y;
          const tx = 2 * u * (legB.x - legA.x) + 2 * t * (legC.x - legB.x);
          const ty = 2 * u * (legB.y - legA.y) + 2 * t * (legC.y - legB.y);
          c.save();
          c.translate(bx, by);
          c.rotate(Math.atan2(ty, tx));
          c.beginPath();
          c.moveTo(-7, -7);
          c.lineTo(3, 0);
          c.lineTo(-7, 7);
          c.stroke();
          c.restore();
        }
        c.restore();
        // "THE CORE" sits just outside the outermost harmonic scan ring (max radius
        // core.r + 16 + 2*18 + 5), with no backing plate and no ANOMALY sub-label —
        // the docked completion plate already identifies THE CORE as charted — so all
        // 3 concentric rings stay unbroken and the plate removal frees PNG bytes.
        c.font = `15px ${FONT}`;
        c.fillStyle = PALETTE.text;
        c.textAlign = 'center';
        c.textBaseline = 'alphabetic';
        c.fillText(core.name, core.x, core.y - core.r - 69);
      }
    }
    if (done) c.restore();
    // Compact docked target readout (a small panel, never a modal). Docked bottom-left,
    // below the planet cluster: the old top-left box occluded VELMIRA.
    if (this.target) {
      const choice = this.target;
      const x = 190;
      const y = 376;
      if (done) {
        // Expedition completion readout: the anti-climactic "No landing here" copy is
        // replaced by the survey totals, read live from the ledger (never hardcoded).
        const pw = 420;
        c.fillStyle = PALETTE.panel;
        c.fillRect(x, y, pw, 52);
        c.strokeStyle = PALETTE.panelEdge;
        c.lineWidth = 2;
        c.strokeRect(x + 1, y + 1, pw - 2, 50);
        c.font = `16px ${FONT}`;
        c.fillStyle = PALETTE.gold;
        c.textAlign = 'left';
        c.fillText('THE CORE — CHARTED', x + 12, y + 20);
        c.font = `11px ${FONT}`;
        c.fillStyle = PALETTE.text;
        c.fillText('3/3 SURVEYS · RELIC CONDUIT LOCKED · ' + ledger.ore + ' ORE / ' + ledger.data + ' DATA', x + 12, y + 40);
      } else {
        c.fillStyle = PALETTE.panel;
        c.fillRect(x, y, 300, 52);
        c.strokeStyle = PALETTE.panelEdge;
        c.lineWidth = 2;
        c.strokeRect(x + 1, y + 1, 298, 50);
        c.font = `16px ${FONT}`;
        c.fillStyle = PALETTE.text;
        c.textAlign = 'left';
        c.fillText(choice.name, x + 12, y + 19);
        c.font = `12px ${FONT}`;
        c.fillStyle = PALETTE.muted;
        c.fillText(choice.kind + (choice.survey ? (choice.charted ? '  ·  ✓ CHARTED' : '  ·  UNCHARTED') : ''), x + 12, y + 34);
        c.fillStyle = choice.survey && !choice.charted ? PALETTE.gold : PALETTE.muted;
        c.fillText(choice.survey && !choice.charted ? 'Fly into the ring, press [3] to land' : 'No landing here', x + 12, y + 48);
      }
    }
  }
}
