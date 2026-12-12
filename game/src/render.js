// Canvas renderer: a flooded kampung at night, drawn fresh every frame from
// game state. The parchment minimap fills only where the lantern has been.

import { BOARD, GATE_PERIOD, PALETTE, PANEL, VIEW } from './config.js';
import { cellHash } from './random.js';
import { edgeKey, gateIsOpen, keyOf } from './world.js';

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = 'system-ui, "Segoe UI", sans-serif';

export function boardGeometry(world) {
  const cell = Math.min(BOARD.width / world.cols, BOARD.height / world.rows);
  const width = cell * world.cols;
  const height = cell * world.rows;
  return {
    cell,
    x: BOARD.x + (BOARD.width - width) / 2,
    y: BOARD.y + (BOARD.height - height) / 2,
    width,
    height,
  };
}

export function cellCenter(geo, cell) {
  return { x: geo.x + (cell.x + 0.5) * geo.cell, y: geo.y + (cell.y + 0.5) * geo.cell };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = trial;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function drawBackground(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, PALETTE.waterMid);
  grad.addColorStop(1, PALETTE.waterDeep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Moonlit ripples scattered over the floodwater.
  ctx.strokeStyle = 'rgba(127, 209, 185, 0.10)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 46; i++) {
    const hx = cellHash(i, 7, state.seed);
    const hy = cellHash(3, i, state.seed);
    const x = hx * VIEW.width;
    const y = hy * VIEW.height;
    const r = 8 + hx * 26;
    ctx.beginPath();
    ctx.arc(x, y, r, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }
}

function drawFloor(ctx, state, geo) {
  const { world } = state;
  for (let y = 0; y < world.rows; y++) {
    for (let x = 0; x < world.cols; x++) {
      const explored = state.explored.has(keyOf(x, y));
      const h = cellHash(x, y, world.seed);
      const base = explored ? [26, 90, 99] : [13, 47, 56];
      const lift = Math.floor(h * 16);
      ctx.fillStyle = `rgb(${base[0] + lift}, ${base[1] + lift}, ${base[2] + lift})`;
      ctx.fillRect(geo.x + x * geo.cell, geo.y + y * geo.cell, geo.cell + 0.5, geo.cell + 0.5);
      const cx = geo.x + (x + 0.5) * geo.cell;
      const cy = geo.y + (y + 0.5) * geo.cell;
      if (h > 0.72) {
        ctx.strokeStyle = explored ? 'rgba(242,223,186,0.20)' : 'rgba(127,209,185,0.12)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(cx, cy + geo.cell * 0.16, geo.cell * 0.3, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
      } else if (h < 0.2) {
        ctx.strokeStyle = 'rgba(138, 90, 53, 0.35)';
        ctx.lineWidth = Math.max(2, geo.cell * 0.08);
        ctx.beginPath();
        ctx.moveTo(cx - geo.cell * 0.34, cy + (h - 0.1) * geo.cell);
        ctx.lineTo(cx + geo.cell * 0.34, cy + (h - 0.1) * geo.cell);
        ctx.stroke();
      }
    }
  }
}

function bambooLine(ctx, x1, y1, x2, y2, cell) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = Math.max(3, cell * 0.17);
  ctx.beginPath();
  ctx.moveTo(x1 + 1.5, y1 + 2);
  ctx.lineTo(x2 + 1.5, y2 + 2);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.plankDark;
  ctx.lineWidth = Math.max(3, cell * 0.15);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.bambooPale;
  ctx.lineWidth = Math.max(1.2, cell * 0.05);
  ctx.beginPath();
  ctx.moveTo(x1, y1 - cell * 0.04);
  ctx.lineTo(x2, y2 - cell * 0.04);
  ctx.stroke();
}

function drawWallsAndGates(ctx, state, geo) {
  const { world } = state;
  const { cell } = geo;
  for (let y = 0; y < world.rows; y++) {
    for (let x = 0; x < world.cols; x++) {
      const left = geo.x + x * cell;
      const top = geo.y + y * cell;
      // Right and bottom edges only: every internal wall is drawn once.
      const edges = [
        { to: { x: x + 1, y }, x1: left + cell, y1: top, x2: left + cell, y2: top + cell },
        { to: { x, y: y + 1 }, x1: left, y1: top + cell, x2: left + cell, y2: top + cell },
      ];
      for (const e of edges) {
        const inside = e.to.x < world.cols && e.to.y < world.rows;
        const k = inside ? edgeKey({ x, y }, e.to) : null;
        if (inside && (world.passages.has(k) || world.gateByEdge.has(k))) continue;
        bambooLine(ctx, e.x1, e.y1, e.x2, e.y2, cell);
      }
      if (x === 0) bambooLine(ctx, left, top, left, top + cell, cell);
      if (y === 0) bambooLine(ctx, left, top, left + cell, top, cell);
    }
  }
  for (const gate of world.gates) {
    const a = cellCenter(geo, gate.a);
    const b = cellCenter(geo, gate.b);
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const vertical = gate.a.y === gate.b.y;
    if (gateIsOpen(gate, state.elapsed)) {
      ctx.strokeStyle = PALETTE.mint;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      if (vertical) { ctx.moveTo(mx, my - cell * 0.42); ctx.lineTo(mx, my + cell * 0.42); }
      else { ctx.moveTo(mx - cell * 0.42, my); ctx.lineTo(mx + cell * 0.42, my); }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = PALETTE.mint;
      ctx.font = `bold ${Math.max(11, cell * 0.4)}px ${SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⇄', mx, my);
    } else {
      // Five bamboo slats lashed with a centre rope.
      ctx.lineCap = 'round';
      for (let i = -2; i <= 2; i++) {
        const off = i * cell * 0.17;
        ctx.strokeStyle = i % 2 ? PALETTE.plankLight : PALETTE.plankDark;
        ctx.lineWidth = Math.max(2.4, cell * 0.11);
        ctx.beginPath();
        if (vertical) { ctx.moveTo(mx - cell * 0.4, my + off); ctx.lineTo(mx + cell * 0.4, my + off); }
        else { ctx.moveTo(mx + off, my - cell * 0.4); ctx.lineTo(mx + off, my + cell * 0.4); }
        ctx.stroke();
      }
      ctx.strokeStyle = PALETTE.parchmentDim;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      if (vertical) { ctx.moveTo(mx, my - cell * 0.44); ctx.lineTo(mx, my + cell * 0.44); }
      else { ctx.moveTo(mx - cell * 0.44, my); ctx.lineTo(mx + cell * 0.44, my); }
      ctx.stroke();
    }
  }
}

function drawRoutePreview(ctx, state, geo) {
  if (!state.path || state.path.length === 0) return;
  ctx.fillStyle = PALETTE.gold;
  const points = [{ x: state.player.x, y: state.player.y }, ...state.path];
  for (const p of points) {
    const c = cellCenter(geo, p);
    ctx.beginPath();
    ctx.arc(c.x, c.y, Math.max(2.2, geo.cell * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }
  const end = cellCenter(geo, state.path[state.path.length - 1]);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(end.x, end.y, geo.cell * 0.3, 0, Math.PI * 2);
  ctx.stroke();
}

function drawStamp(ctx, state, geo, stamp) {
  if (stamp.taken) return;
  const c = cellCenter(geo, stamp);
  const w = geo.cell * 0.52;
  const h = geo.cell * 0.38;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(Math.sin(state.elapsed * 2 + stamp.x) * 0.12 - 0.15);
  ctx.fillStyle = PALETTE.parchment;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = PALETTE.roofRed;
  ctx.lineWidth = 1.4;
  ctx.setLineDash([3, 2]);
  ctx.strokeRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4);
  ctx.setLineDash([]);
  ctx.fillStyle = PALETTE.roofRed;
  ctx.font = `${Math.max(10, geo.cell * 0.34)}px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('✉', 0, 1);
  ctx.restore();
}

function drawHouse(ctx, state, geo, house) {
  const c = cellCenter(geo, house);
  const s = geo.cell;
  // Stilts in the water.
  ctx.strokeStyle = PALETTE.plankDark;
  ctx.lineWidth = Math.max(2, s * 0.07);
  for (const dx of [-0.26, 0.26]) {
    ctx.beginPath();
    ctx.moveTo(c.x + dx * s, c.y + s * 0.08);
    ctx.lineTo(c.x + dx * s, c.y + s * 0.42);
    ctx.stroke();
  }
  // Body and roof.
  ctx.fillStyle = '#7c5233';
  ctx.fillRect(c.x - s * 0.34, c.y - s * 0.16, s * 0.68, s * 0.34);
  ctx.fillStyle = PALETTE.roofRed;
  ctx.beginPath();
  ctx.moveTo(c.x - s * 0.46, c.y - s * 0.14);
  ctx.lineTo(c.x, c.y - s * 0.5);
  ctx.lineTo(c.x + s * 0.46, c.y - s * 0.14);
  ctx.closePath();
  ctx.fill();
  // Lamp window: gold while waiting, mint once the letter lands.
  const lamp = house.delivered ? PALETTE.mint : PALETTE.gold;
  const glow = ctx.createRadialGradient(c.x, c.y, 1, c.x, c.y, s * 0.75);
  glow.addColorStop(0, house.delivered ? 'rgba(127,209,185,0.5)' : 'rgba(244,185,66,0.55)');
  glow.addColorStop(1, 'rgba(244,185,66,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(c.x, c.y, s * 0.75, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = lamp;
  ctx.fillRect(c.x - s * 0.11, c.y - s * 0.08, s * 0.22, s * 0.2);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(c.x - s * 0.11, c.y - s * 0.08, s * 0.22, s * 0.2);
  ctx.fillStyle = PALETTE.parchment;
  ctx.font = `bold ${Math.max(11, s * 0.36)}px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(house.delivered ? '✓' : '✉', c.x, c.y - s * 0.3);
  if (state.explored.has(keyOf(house.x, house.y))) {
    ctx.font = `600 ${Math.max(9, Math.min(12, s * 0.3))}px ${SANS}`;
    ctx.fillStyle = 'rgba(7,23,29,0.75)';
    const label = house.name.replace('Rumah ', '');
    const w = ctx.measureText(label).width + 8;
    roundRect(ctx, c.x - w / 2, c.y + s * 0.4, w, 15, 4);
    ctx.fill();
    ctx.fillStyle = PALETTE.parchment;
    ctx.fillText(label, c.x, c.y + s * 0.4 + 8);
  }
}

function drawSampan(ctx, state, geo) {
  const { world } = state;
  const c = cellCenter(geo, world.exit);
  const s = geo.cell;
  const lit = state.delivered >= world.houses.length;
  if (lit) {
    const glow = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, s * 1.3);
    glow.addColorStop(0, 'rgba(255,122,69,0.55)');
    glow.addColorStop(1, 'rgba(255,122,69,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(c.x, c.y, s * 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Hull, mast, sail.
  ctx.fillStyle = PALETTE.plankDark;
  ctx.beginPath();
  ctx.moveTo(c.x - s * 0.44, c.y + s * 0.16);
  ctx.lineTo(c.x + s * 0.44, c.y + s * 0.16);
  ctx.lineTo(c.x + s * 0.3, c.y + s * 0.38);
  ctx.lineTo(c.x - s * 0.3, c.y + s * 0.38);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = PALETTE.bambooPale;
  ctx.lineWidth = Math.max(2, s * 0.06);
  ctx.beginPath();
  ctx.moveTo(c.x, c.y + s * 0.16);
  ctx.lineTo(c.x, c.y - s * 0.46);
  ctx.stroke();
  ctx.fillStyle = lit ? PALETTE.ember : '#5d6d70';
  ctx.beginPath();
  ctx.moveTo(c.x + s * 0.04, c.y - s * 0.44);
  ctx.lineTo(c.x + s * 0.04, c.y + s * 0.1);
  ctx.lineTo(c.x + s * 0.4, c.y + s * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.font = `bold ${Math.max(10, Math.min(13, s * 0.34))}px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = lit ? 'KELUAR!' : 'SAMPAN';
  const w = ctx.measureText(label).width + 10;
  const lx = Math.min(c.x, BOARD.x + BOARD.width - w / 2 - 4);
  // The sampan sits in the top row: its label goes below the hull so the
  // board frame never clips it, nudged left at the right edge.
  const ly = c.y + s * 0.52;
  ctx.fillStyle = lit ? PALETTE.ember : 'rgba(7,23,29,0.8)';
  roundRect(ctx, lx - w / 2, ly, w, 17, 5);
  ctx.fill();
  ctx.fillStyle = lit ? '#2b1206' : PALETTE.parchmentDim;
  ctx.fillText(label, lx, ly + 9);
}

function drawSpirit(ctx, state, geo, spirit, index) {
  const c = cellCenter(geo, spirit);
  const s = geo.cell;
  const bob = Math.sin(state.elapsed * 2.4 + index * 1.7) * s * 0.06;
  const glow = ctx.createRadialGradient(c.x, c.y + bob, 1, c.x, c.y + bob, s * 0.8);
  glow.addColorStop(0, 'rgba(127,209,185,0.4)');
  glow.addColorStop(1, 'rgba(127,209,185,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(c.x, c.y + bob, s * 0.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(214, 245, 234, 0.92)';
  ctx.beginPath();
  ctx.arc(c.x, c.y + bob - s * 0.08, s * 0.3, Math.PI, 0);
  ctx.lineTo(c.x + s * 0.3, c.y + bob + s * 0.3);
  for (let i = 0; i < 4; i++) {
    const wx = c.x + s * 0.3 - (i + 0.5) * s * 0.15;
    ctx.quadraticCurveTo(wx, c.y + bob + s * 0.16, wx - s * 0.075, c.y + bob + s * 0.3);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#12333a';
  for (const dx of [-0.11, 0.11]) {
    ctx.beginPath();
    ctx.arc(c.x + dx * s, c.y + bob - s * 0.12, Math.max(1.8, s * 0.05), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(ctx, state, geo) {
  const c = cellCenter(geo, state.player);
  const s = geo.cell;
  const moving = state.player.target !== null;
  const bob = moving ? Math.abs(Math.sin(state.elapsed * 14)) * s * 0.07 : Math.sin(state.elapsed * 2) * s * 0.02;
  if (state.invulnerable > 0 && Math.floor(state.elapsed * 10) % 2 === 0) ctx.globalAlpha = 0.45;
  // Ground shadow and lantern glow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(c.x, c.y + s * 0.36, s * 0.3, s * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  const glow = ctx.createRadialGradient(c.x + s * 0.34, c.y - bob, 1, c.x + s * 0.34, c.y - bob, s * 0.85);
  glow.addColorStop(0, 'rgba(244,185,66,0.6)');
  glow.addColorStop(1, 'rgba(244,185,66,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(c.x + s * 0.34, c.y - bob, s * 0.85, 0, Math.PI * 2);
  ctx.fill();
  // Coat, head, gold hat.
  ctx.fillStyle = '#17616e';
  roundRect(ctx, c.x - s * 0.2, c.y - s * 0.08 - bob, s * 0.4, s * 0.44, s * 0.12);
  ctx.fill();
  ctx.fillStyle = '#e8b98a';
  ctx.beginPath();
  ctx.arc(c.x, c.y - s * 0.24 - bob, s * 0.17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.ellipse(c.x, c.y - s * 0.36 - bob, s * 0.3, s * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(c.x - s * 0.16, c.y - s * 0.5 - bob, s * 0.32, s * 0.15);
  // Envelope in one hand, lantern in the other.
  ctx.fillStyle = PALETTE.parchment;
  ctx.save();
  ctx.translate(c.x - s * 0.3, c.y + s * 0.08 - bob);
  ctx.rotate(-0.2);
  ctx.fillRect(-s * 0.14, -s * 0.09, s * 0.28, s * 0.18);
  ctx.strokeStyle = PALETTE.roofRed;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(-s * 0.14, -s * 0.09, s * 0.28, s * 0.18);
  ctx.restore();
  ctx.fillStyle = '#3a2a18';
  ctx.fillRect(c.x + s * 0.27, c.y - s * 0.1 - bob, s * 0.15, s * 0.24);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(c.x + s * 0.3, c.y - s * 0.05 - bob, s * 0.09, s * 0.14);
  ctx.globalAlpha = 1;
}

function drawFogAndRain(ctx, state, geo) {
  const c = cellCenter(geo, state.player);
  const radius = geo.cell * 7.5;
  const fog = ctx.createRadialGradient(c.x, c.y, geo.cell * 1.2, c.x, c.y, radius);
  fog.addColorStop(0, 'rgba(4,14,18,0)');
  fog.addColorStop(0.55, 'rgba(4,14,18,0.10)');
  fog.addColorStop(1, 'rgba(4,14,18,0.48)');
  ctx.save();
  roundRect(ctx, BOARD.x, BOARD.y, BOARD.width, BOARD.height, 10);
  ctx.clip();
  ctx.fillStyle = fog;
  ctx.fillRect(BOARD.x, BOARD.y, BOARD.width, BOARD.height);
  // Deterministic rain: position is a function of elapsed time only.
  ctx.strokeStyle = 'rgba(190, 230, 225, 0.16)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = 0; i < 90; i++) {
    const hx = cellHash(i, 31, state.seed);
    const hy = cellHash(17, i, state.seed);
    const x = BOARD.x + ((hx * BOARD.width + state.elapsed * 36) % BOARD.width);
    const y = BOARD.y + ((hy * BOARD.height + state.elapsed * 240) % BOARD.height);
    ctx.moveTo(x, y);
    ctx.lineTo(x - 3, y + 11);
  }
  ctx.stroke();
  ctx.restore();
  if (state.flash > 0) {
    ctx.fillStyle = `rgba(255, 60, 40, ${Math.min(0.35, state.flash)})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
}

function drawMinimap(ctx, state, x, y, w, h) {
  const { world } = state;
  ctx.fillStyle = PALETTE.parchment;
  roundRect(ctx, x, y, w, h, 6);
  ctx.fill();
  ctx.strokeStyle = PALETTE.plankDark;
  ctx.lineWidth = 2;
  ctx.stroke();
  const cw = w / world.cols;
  const ch = h / world.rows;
  for (let cy = 0; cy < world.rows; cy++) {
    for (let cx = 0; cx < world.cols; cx++) {
      if (!state.explored.has(keyOf(cx, cy))) continue;
      ctx.fillStyle = 'rgba(18, 66, 74, 0.85)';
      ctx.fillRect(x + cx * cw + 0.5, y + cy * ch + 0.5, cw - 1, ch - 1);
    }
  }
  const dot = (cell, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x + (cell.x + 0.5) * cw, y + (cell.y + 0.5) * ch, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const house of world.houses) {
    if (state.explored.has(keyOf(house.x, house.y))) dot(house, house.delivered ? '#1d8a6e' : PALETTE.ember, 3.4);
  }
  if (state.explored.has(keyOf(world.exit.x, world.exit.y)) || state.delivered >= 3) {
    dot(world.exit, PALETTE.roofRed, 3.8);
  }
  dot(state.player, PALETTE.gold, 3.6);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(x + (state.player.x + 0.5) * cw, y + (state.player.y + 0.5) * ch, 3.6, 0, Math.PI * 2);
  ctx.stroke();
}

function statTile(ctx, x, y, w, label, value, accent) {
  ctx.fillStyle = 'rgba(242, 223, 186, 0.07)';
  roundRect(ctx, x, y, w, 52, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(242, 223, 186, 0.22)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PALETTE.mint;
  ctx.font = `700 10px ${SANS}`;
  ctx.fillText(label, x + 10, y + 17);
  ctx.fillStyle = accent || PALETTE.parchment;
  ctx.font = `bold 21px ${SERIF}`;
  ctx.fillText(value, x + 10, y + 42);
}

function drawPanel(ctx, state) {
  const { world } = state;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, PANEL.x, PANEL.y, PANEL.width, PANEL.height, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(242, 223, 186, 0.45)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  const x = PANEL.x + 24;
  const innerW = PANEL.width - 48;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PALETTE.parchment;
  ctx.font = `bold 34px ${SERIF}`;
  ctx.fillText('🏮 TIDEPOST', x, PANEL.y + 48);
  ctx.fillStyle = PALETTE.mint;
  ctx.font = `700 10.5px ${SANS}`;
  ctx.fillText('POS TERAKHIR KAMPUNG TENGGELAM', x, PANEL.y + 68);
  ctx.fillStyle = 'rgba(242, 223, 186, 0.88)';
  ctx.font = `13px ${SANS}`;
  const mission = wrapText(ctx, 'Antar 3 surat ke rumah berlampu, lalu naik sampan sebelum pasang menutup gang.', innerW);
  mission.forEach((line, i) => ctx.fillText(line, x, PANEL.y + 90 + i * 17));

  const tileW = (innerW - 10) / 2;
  const tileY = PANEL.y + 132;
  const tiles = [
    ['SURAT', `${state.delivered}/3`, null],
    ['PERANGKO', `${state.stampsTaken}`, null],
    ['PASANG', formatClock(state.timeLeft), state.timeLeft < 30 ? PALETTE.ember : null],
    ['LANGKAH', `${state.steps}`, null],
    ['SKOR', `${state.score}`, PALETTE.gold],
    ['RONDE', `${state.roundIndex + 1}/3`, null],
  ];
  tiles.forEach(([label, value, accent], i) => {
    statTile(ctx, x + (i % 2) * (tileW + 10), tileY + Math.floor(i / 2) * 60, tileW, label, value, accent);
  });

  const roundY = tileY + 188;
  ctx.fillStyle = PALETTE.parchment;
  ctx.font = `italic bold 16px ${SERIF}`;
  ctx.fillText(`Ronde ${state.roundIndex + 1} — ${world.round.name}`, x, roundY);

  // Bell card: counts down to the next bamboo-gate shift.
  const bellIn = GATE_PERIOD - (state.elapsed % GATE_PERIOD);
  ctx.fillStyle = 'rgba(244, 185, 66, 0.14)';
  roundRect(ctx, x, roundY + 12, innerW, 40, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(244, 185, 66, 0.55)';
  ctx.stroke();
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `700 13px ${SANS}`;
  ctx.fillText(`🔔 Lonceng: ${Math.ceil(bellIn)} dtk`, x + 12, roundY + 37);
  ctx.fillStyle = 'rgba(242,223,186,0.75)';
  ctx.font = `10.5px ${SANS}`;
  ctx.textAlign = 'right';
  ctx.fillText('gerbang geser', x + innerW - 10, roundY + 37);
  ctx.textAlign = 'left';

  const mapY = roundY + 74;
  ctx.fillStyle = PALETTE.mint;
  ctx.font = `700 10.5px ${SANS}`;
  ctx.fillText('PETA YANG TERISI', x, mapY);
  drawMinimap(ctx, state, x, mapY + 8, 228, 118);

  const controlsY = mapY + 148;
  ctx.fillStyle = 'rgba(242, 223, 186, 0.8)';
  ctx.font = `12px ${SANS}`;
  ctx.fillText('Panah / WASD — jalan', x, controlsY);
  ctx.fillText('Klik gang — rute otomatis', x, controlsY + 18);
  ctx.fillText('P jeda · R ulang · M peta', x, controlsY + 36);

  // Event message: two wrapped lines, kept inside the panel.
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `italic 13.5px ${SERIF}`;
  const lines = wrapText(ctx, state.message, innerW).slice(0, 2);
  lines.forEach((line, i) => ctx.fillText(line, x, 652 + i * 18));
}

function drawHeadline(ctx, state) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.parchment;
  ctx.font = `bold 25px ${SERIF}`;
  let text;
  if (state.mode === 'title') text = 'Tiga surat, satu sampan, pasang yang naik…';
  else if (state.mode === 'won') text = 'Sampan berangkat sebelum pasang menutup kampung!';
  else if (state.mode === 'lost') text = 'Pasang menelan gang-gang kampung…';
  else if (state.delivered >= 3) text = 'Semua surat terkirim — ke SAMPAN, sekarang!';
  else text = `Antar surat ke rumah berlampu (${state.delivered}/3 terkirim)`;
  ctx.fillText(text, BOARD.x + BOARD.width / 2, 48);
}

function parchmentCard(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, x + 6, y + 8, w, h, 16);
  ctx.fill();
  ctx.fillStyle = PALETTE.parchment;
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = PALETTE.plankDark;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(111, 74, 47, 0.4)';
  ctx.lineWidth = 1;
  roundRect(ctx, x + 9, y + 9, w - 18, h - 18, 11);
  ctx.stroke();
}

function redButton(ctx, cx, y, label) {
  ctx.font = `bold 17px ${SANS}`;
  const w = ctx.measureText(label).width + 52;
  ctx.fillStyle = PALETTE.roofRed;
  roundRect(ctx, cx - w / 2, y, w, 44, 22);
  ctx.fill();
  ctx.fillStyle = '#fff4e0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, y + 23);
}

function drawTitleCard(ctx, state) {
  const w = 470;
  const h = 430;
  const x = BOARD.x + BOARD.width - w - 46;
  const y = BOARD.y + 66;
  parchmentCard(ctx, x, y, w, h);
  const cx = x + w / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '44px ' + SANS;
  ctx.fillText('✉️ 🏮', cx, y + 58);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `bold 46px ${SERIF}`;
  ctx.fillText('TIDEPOST', cx, y + 112);
  ctx.fillStyle = '#7c5233';
  ctx.font = `italic 16px ${SERIF}`;
  ctx.fillText('Pos Terakhir Kampung Tenggelam', cx, y + 142);
  ctx.fillStyle = '#43301d';
  ctx.font = `15.5px ${SANS}`;
  const body = wrapText(
    ctx,
    'Kamu kurir malam terakhir. Tiga rumah panggung masih berlampu dan menunggu suratnya. Antar ketiganya, lalu capai sampan di pojok jauh sebelum timer pasang habis.',
    w - 76,
  );
  body.forEach((line, i) => ctx.fillText(line, cx, y + 178 + i * 22));
  ctx.font = `14.5px ${SANS}`;
  ctx.fillText('🏠 rumah berlampu   ✉ perangko basah   👻 roh air', cx, y + 278);
  ctx.fillStyle = '#7c3a2d';
  ctx.font = `italic 14.5px ${SERIF}`;
  ctx.fillText('🔔 Setiap 14 detik lonceng berbunyi — gerbang bambu bergeser.', cx, y + 306);
  redButton(ctx, cx, y + 330, 'Mulai Mengantar');
  ctx.fillStyle = '#6b543a';
  ctx.font = `12px ${SANS}`;
  ctx.fillText(`Seed ${state.seed} · Panah/WASD atau klik · Spasi untuk mulai`, cx, y + h - 24);
}

function drawEndCard(ctx, state) {
  const won = state.mode === 'won';
  const w = 440;
  const h = 400;
  const x = BOARD.x + (BOARD.width - w) / 2;
  const y = BOARD.y + 88;
  parchmentCard(ctx, x, y, w, h);
  const cx = x + w / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '42px ' + SANS;
  ctx.fillText(won ? '⛵' : '🌊', cx, y + 54);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `bold 34px ${SERIF}`;
  ctx.fillText(won ? 'Surat Terkirim Semua!' : 'Pasang Menang…', cx, y + 104);
  ctx.fillStyle = '#43301d';
  ctx.font = `italic 15px ${SERIF}`;
  const line = won
    ? 'Lentera kampung padam satu-satu, tapi suratmu sudah sampai.'
    : 'Air menutup gang terakhir. Surat-surat itu menunggu besok malam.';
  wrapText(ctx, line, w - 80).forEach((l, i) => ctx.fillText(l, cx, y + 138 + i * 20));
  const rows = [
    ['Surat terkirim', `${state.delivered}/3`],
    ['Perangko basah', `${state.stampsTaken}`],
    ['Langkah', `${state.steps}`],
    ['Sisa pasang', formatClock(state.timeLeft)],
    ['Skor', `${state.score}`],
  ];
  rows.forEach(([label, value], i) => {
    const ry = y + 196 + i * 30;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#6b543a';
    ctx.font = `14px ${SANS}`;
    ctx.fillText(label, x + 70, ry);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.ink;
    ctx.font = `bold 16px ${SERIF}`;
    ctx.fillText(value, x + w - 70, ry);
  });
  const lastRound = state.roundIndex >= 2;
  redButton(ctx, cx, y + h - 66, won && !lastRound ? 'Ronde Berikutnya' : 'Main Lagi');
}

function drawPauseCard(ctx) {
  const w = 340;
  const h = 150;
  const x = BOARD.x + (BOARD.width - w) / 2;
  const y = BOARD.y + (BOARD.height - h) / 2;
  parchmentCard(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `bold 30px ${SERIF}`;
  ctx.fillText('Jeda', x + w / 2, y + 52);
  ctx.fillStyle = '#43301d';
  ctx.font = `14px ${SANS}`;
  ctx.fillText('Pasang berhenti menunggu. Tekan P untuk lanjut.', x + w / 2, y + 92);
}

export function render(ctx, state) {
  const geo = boardGeometry(state.world);
  drawBackground(ctx, state);
  // Board frame with soft shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  roundRect(ctx, BOARD.x - BOARD.frame + 4, BOARD.y - BOARD.frame + 7, BOARD.width + BOARD.frame * 2, BOARD.height + BOARD.frame * 2, 16);
  ctx.fill();
  ctx.fillStyle = '#3d2a18';
  roundRect(ctx, BOARD.x - BOARD.frame, BOARD.y - BOARD.frame, BOARD.width + BOARD.frame * 2, BOARD.height + BOARD.frame * 2, 16);
  ctx.fill();
  ctx.save();
  roundRect(ctx, BOARD.x, BOARD.y, BOARD.width, BOARD.height, 8);
  ctx.clip();
  ctx.fillStyle = PALETTE.waterMid;
  ctx.fillRect(BOARD.x, BOARD.y, BOARD.width, BOARD.height);
  drawFloor(ctx, state, geo);
  drawRoutePreview(ctx, state, geo);
  drawWallsAndGates(ctx, state, geo);
  for (const stamp of state.world.stamps) drawStamp(ctx, state, geo, stamp);
  for (const house of state.world.houses) drawHouse(ctx, state, geo, house);
  drawSampan(ctx, state, geo);
  state.world.spirits.forEach((spirit, i) => drawSpirit(ctx, state, geo, spirit, i));
  drawPlayer(ctx, state, geo);
  ctx.restore();
  drawFogAndRain(ctx, state, geo);
  drawPanel(ctx, state);
  drawHeadline(ctx, state);
  if (state.mode === 'title') drawTitleCard(ctx, state);
  else if (state.mode === 'won' || state.mode === 'lost') drawEndCard(ctx, state);
  else if (state.mode === 'paused') drawPauseCard(ctx);
}
