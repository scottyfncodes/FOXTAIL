import type { Camera } from '../engine/Camera';
import { TILE_SIZE } from '../data/worldMap';
import { FRONT_DOOR, INTERIOR_H, INTERIOR_W, LIVING_WINDOWS, PARTITION_DOOR_YS, PARTITION_X, greenhouseDoorAtInside } from '../data/interior';

/**
 * The rooms themselves: what's under foot, the walls, the light through
 * the glass, and the garden you can see past them. All of it is painted
 * into two pictures (the rooms, and the garden round them) that are only
 * painted again when the view's scale or the hour's light changes, so a
 * frame indoors costs a couple of blits.
 */

type Ctx = CanvasRenderingContext2D;

/** How far the garden is painted past the walls, in tiles. */
const YARD = { x: 14, y: 20 };
/** The garden is out of focus, so it is painted small and stretched. */
const YARD_PX = 16;
/** Beyond this many device pixels to the tile the rooms are stretched rather than repainted. */
const MAX_PX = 112;
/** Steps of daylight the pictures are painted at. */
const LIGHT_STEPS = 12;

const GLASS_FRAME = '#e9ebde';
const GLASS_FRAME_SHADE = '#a9b5a4';

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function blend(a: [number, number, number], b: [number, number, number], t: number, alpha = 1): string {
  return `rgba(${Math.round(a[0] + (b[0] - a[0]) * t)},${Math.round(a[1] + (b[1] - a[1]) * t)},${Math.round(a[2] + (b[2] - a[2]) * t)},${alpha})`;
}

// ---------------------------------------------------------------- the garden past the walls

function paintYard(g: Ctx, px: number, day: number) {
  const w = (INTERIOR_W + YARD.x * 2) * px;
  const h = (INTERIOR_H + YARD.y * 2) * px;
  g.fillStyle = blend([17, 32, 42], [58, 98, 54], day);
  g.fillRect(0, 0, w, h);
  // Lawn: broad drifts of light first, then short strokes of grass.
  for (let i = 0; i < 90; i++) {
    const x = hash2(i, 1) * w;
    const y = hash2(i, 2) * h;
    const r = px * (3 + hash2(i, 3) * 4);
    const lit = hash2(i, 4);
    const s = g.createRadialGradient(x, y, 0, x, y, r);
    s.addColorStop(0, blend([20 + lit * 8, 40 + lit * 12, 50 + lit * 8], [70 + lit * 50, 118 + lit * 34, 56 + lit * 16], day, 0.5));
    s.addColorStop(1, blend([20, 40, 50], [70, 118, 56], day, 0));
    g.fillStyle = s;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.lineCap = 'round';
  g.lineWidth = px * 0.07;
  for (let i = 0; i < 5200; i++) {
    const x = hash2(i, 5) * w;
    const y = hash2(i, 6) * h;
    const lit = hash2(i, 7);
    g.strokeStyle = blend([18 + lit * 16, 38 + lit * 20, 46 + lit * 18], [54 + lit * 70, 104 + lit * 60, 44 + lit * 28], day, 0.5);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (hash2(i, 8) - 0.5) * px * 0.3, y - px * (0.2 + hash2(i, 9) * 0.3));
    g.stroke();
  }
  // Borders of leaf, thickening away from the house, with flowers in them.
  const beds: { x: number; y: number; r: number; i: number }[] = [];
  for (let i = 0; i < 620; i++) {
    const x = hash2(i, 11) * w;
    const y = hash2(i, 12) * h;
    const tx = x / px - YARD.x;
    const ty = y / px - YARD.y;
    const out = Math.max(-tx, tx - INTERIOR_W, -ty, ty - INTERIOR_H);
    if (out < 1.3 || hash2(i, 13) > 0.16 + out * 0.1) continue;
    beds.push({ x, y, r: px * (0.7 + hash2(i, 14) * 0.9), i });
  }
  beds.sort((a, b) => a.y - b.y);
  for (const { x, y, r, i } of beds) {
    const c = hash2(i, 15);
    const shade = g.createRadialGradient(x + r * 0.3, y + r * 0.4, 0, x + r * 0.3, y + r * 0.4, r * 1.5);
    shade.addColorStop(0, blend([6, 18, 26], [18, 42, 28], day, 0.8));
    shade.addColorStop(1, blend([6, 18, 26], [18, 42, 28], day, 0));
    g.fillStyle = shade;
    g.fillRect(x - r * 1.4, y - r * 1.2, r * 3.4, r * 3.2);
    for (let k = 0; k < 34; k++) {
      // Round the crown, the undersides first and the sunny side last.
      const f = k / 34;
      const a = hash2(i, 20 + k) * Math.PI * 2;
      const d = Math.sqrt(hash2(i, 60 + k)) * r;
      const lx = x + Math.cos(a) * d - f * r * 0.22;
      const ly = y + Math.sin(a) * d * 0.8 + (0.4 - f) * r * 0.7;
      g.fillStyle = blend([14 + f * 20, 34 + f * 24, 42 + f * 24], [30 + f * 74 + c * 18, 68 + f * 82, 36 + f * 28], day, 0.95);
      g.beginPath();
      g.ellipse(lx, ly, r * 0.24, r * 0.13, a, 0, Math.PI * 2);
      g.fill();
    }
    if (hash2(i, 16) > 0.55) {
      const petal = ([[236, 214, 226], [240, 196, 108], [206, 128, 146], [180, 176, 222]] as const)[Math.floor(hash2(i, 17) * 4)];
      for (let k = 0; k < 7; k++) {
        g.fillStyle = blend([72, 92, 124], [petal[0], petal[1], petal[2]], day, 0.9);
        g.beginPath();
        g.arc(x + (hash2(i, 40 + k) - 0.55) * r * 1.6, y + (hash2(i, 50 + k) - 0.65) * r * 1.4, px * 0.1, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  // It falls away into shade, so the rooms are where the eye rests.
  const x0 = YARD.x * px;
  const y0 = YARD.y * px;
  const fall = (x: number, y: number, gw: number, gh: number, fx: number, fy: number, tx: number, ty: number) => {
    const s = g.createLinearGradient(fx, fy, tx, ty);
    s.addColorStop(0, 'rgba(9,24,22,0.2)');
    s.addColorStop(0.35, 'rgba(9,24,22,0.5)');
    s.addColorStop(1, 'rgba(9,24,22,0.93)');
    g.fillStyle = s;
    g.fillRect(x, y, gw, gh);
  };
  const y1 = y0 + INTERIOR_H * px;
  const x1 = x0 + INTERIOR_W * px;
  fall(0, 0, w, y0, 0, y0, 0, y0 - px * 15);
  fall(0, y1, w, h - y1, 0, y1, 0, y1 + px * 15);
  fall(0, y0, x0, y1 - y0, x0, 0, x0 - px * 12, 0);
  fall(x1, y0, w - x1, y1 - y0, x1, 0, x1 + px * 12, 0);
  // After dark the lamps reach out through the glass onto the grass.
  if (day < 0.6) {
    const glow = 1 - day / 0.6;
    for (const [cx, cy] of [
      [4, 0],
      [13, 0],
      [4, INTERIOR_H],
      [13, INTERIOR_H],
      [0, 6],
      [25, 0],
      [INTERIOR_W, 4],
    ]) {
      const gx = x0 + cx * px;
      const gy = y0 + cy * px;
      const r = px * 6;
      const lamp = g.createRadialGradient(gx, gy, 0, gx, gy, r);
      lamp.addColorStop(0, `rgba(240,178,96,${0.3 * glow})`);
      lamp.addColorStop(1, 'rgba(240,178,96,0)');
      g.fillStyle = lamp;
      g.fillRect(gx - r, gy - r, r * 2, r * 2);
    }
  }
}

// ---------------------------------------------------------------- floors

function board(g: Ctx, x: number, y: number, w: number, h: number, base: [number, number, number], seed: number, u: number) {
  const k = hash2(seed, 3.7);
  const tone = 0.92 + k * 0.14;
  const red = (hash2(seed, 9.1) - 0.5) * 6;
  g.fillStyle = `rgb(${Math.round(base[0] * tone + red)},${Math.round(base[1] * tone)},${Math.round(base[2] * tone - red)})`;
  g.fillRect(x, y, w, h);
  const along = w > h;
  const len = along ? w : h;
  const wide = along ? h : w;
  // The grain runs the length of the board, bending round a knot now and then.
  const knot = hash2(seed, 5.5) > 0.72 ? 0.2 + hash2(seed, 6.5) * 0.6 : -1;
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.translate(x, y);
  if (!along) g.transform(0, 1, 1, 0, 0, 0);
  for (let i = 1; i < 5; i++) {
    const v = (i / 5 + (hash2(seed, i) - 0.5) * 0.12) * wide;
    const bend = knot > 0 ? (i < 3 ? -1 : 1) * wide * 0.12 : 0;
    g.strokeStyle = `rgba(44,24,10,${0.07 + hash2(seed, i + 20) * 0.1})`;
    g.lineWidth = Math.max(0.7, u * 0.013);
    g.beginPath();
    g.moveTo(0, v);
    const kx = knot > 0 ? knot * len : len * 0.5;
    g.quadraticCurveTo(kx - wide, v, kx, v + bend);
    g.quadraticCurveTo(kx + wide, v, len, v + (hash2(seed, i + 9) - 0.5) * wide * 0.16);
    g.stroke();
  }
  if (knot > 0) {
    g.fillStyle = 'rgba(52,28,12,0.4)';
    g.beginPath();
    g.ellipse(knot * len, wide * 0.5, wide * 0.14, wide * 0.08, 0, 0, Math.PI * 2);
    g.fill();
  }
  // A lit arris on the sunny side, a dark gap on the other, and the nails.
  g.fillStyle = 'rgba(255,226,176,0.13)';
  g.fillRect(0, 0, len, Math.max(1, u * 0.022));
  g.fillStyle = 'rgba(26,13,5,0.5)';
  g.fillRect(0, wide - Math.max(1, u * 0.024), len, u * 0.05);
  g.fillRect(len - Math.max(1, u * 0.02), 0, u * 0.05, wide);
  g.fillStyle = 'rgba(28,16,8,0.5)';
  for (const v of [0.28, 0.72]) {
    g.beginPath();
    g.arc(u * 0.08, wide * v, u * 0.016, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

function paintFloors(g: Ctx, u: number) {
  // The greenhouse: broad old planks, laid across.
  const plankH = 0.5;
  for (let r = 0; r < INTERIOR_H / plankH; r++) {
    let x = -hash2(r, 1) * 3;
    while (x < PARTITION_X + 1) {
      const len = 2.4 + hash2(r, x + 2) * 1.8;
      board(g, x * u, r * plankH * u, len * u, plankH * u, [112, 82, 54], r * 31 + x * 7.3, u);
      x += len;
    }
  }
  // Moss and damp in the corners where the watering ends up.
  for (let i = 0; i < 34; i++) {
    const x = 1 + hash2(i, 61) * (PARTITION_X - 1);
    const y = hash2(i, 62) > 0.5 ? 1 + hash2(i, 63) * 1.1 : INTERIOR_H - 1 - hash2(i, 63) * 1;
    const r = u * (0.3 + hash2(i, 64) * 0.6);
    const d = g.createRadialGradient(x * u, y * u, 0, x * u, y * u, r);
    d.addColorStop(0, hash2(i, 65) > 0.5 ? 'rgba(74,92,44,0.2)' : 'rgba(34,22,14,0.2)');
    d.addColorStop(1, 'rgba(40,40,20,0)');
    g.fillStyle = d;
    g.fillRect(x * u - r, y * u - r, r * 2, r * 2);
  }
  // The living room: narrower honeyed oak, running away from you.
  const oakW = 0.36;
  g.save();
  g.beginPath();
  g.rect((PARTITION_X + 0.5) * u, 0, (INTERIOR_W - PARTITION_X) * u, INTERIOR_H * u);
  g.clip();
  for (let c = 0; c < (INTERIOR_W - PARTITION_X) / oakW; c++) {
    let y = -hash2(c, 71) * 3;
    while (y < INTERIOR_H) {
      const len = 2.2 + hash2(c, y + 72) * 2;
      board(g, (PARTITION_X + 0.4 + c * oakW) * u, y * u, oakW * u, len * u, [164, 122, 78], c * 17 + y * 5.1 + 400, u);
      y += len;
    }
  }
  g.restore();
}

// ---------------------------------------------------------------- walls

/** One bay of the glasshouse wall: the garden through old glass, in a painted frame. */
function glassBay(g: Ctx, x: number, y: number, u: number, seed: number, day: number, side: 'north' | 'south' | 'west') {
  const pane = g.createLinearGradient(0, y, 0, y + u);
  pane.addColorStop(0, blend([30, 50, 74], [196, 222, 212], day));
  pane.addColorStop(1, blend([22, 42, 48], [104, 146, 98], day));
  g.fillStyle = pane;
  g.fillRect(x, y, u, u);
  g.save();
  g.beginPath();
  g.rect(x, y, u, u);
  g.clip();
  for (let i = 0; i < 9; i++) {
    const bx = x + hash2(seed, i) * u;
    const by = y + u * (0.5 + hash2(seed, i + 9) * 0.55);
    const r = u * (0.13 + hash2(seed, i + 18) * 0.17);
    const c = hash2(seed, i + 27);
    g.fillStyle = blend([16 + c * 10, 38 + c * 14, 42 + c * 10], [58 + c * 60, 108 + c * 46, 56 + c * 24], day, 0.62);
    g.beginPath();
    g.arc(bx, by, r, 0, Math.PI * 2);
    g.fill();
  }
  // The sky lying across the pane.
  g.fillStyle = `rgba(255,255,246,${0.07 + day * 0.15})`;
  g.beginPath();
  g.moveTo(x + u * 0.18, y);
  g.lineTo(x + u * 0.46, y);
  g.lineTo(x + u * 0.1, y + u);
  g.lineTo(x - u * 0.18, y + u);
  g.fill();
  g.beginPath();
  g.moveTo(x + u * 0.56, y);
  g.lineTo(x + u * 0.64, y);
  g.lineTo(x + u * 0.28, y + u);
  g.lineTo(x + u * 0.2, y + u);
  g.fill();
  g.restore();
  const bar = u * 0.075;
  const post = (px: number, py: number, w: number, h: number) => {
    g.fillStyle = GLASS_FRAME_SHADE;
    g.fillRect(px, py, w, h);
    g.fillStyle = GLASS_FRAME;
    g.fillRect(px, py, w > h ? w : w * 0.62, w > h ? h * 0.62 : h);
  };
  if (side === 'west') {
    post(x, y + u - bar / 2, u, bar);
    post(x + u * 0.48, y, bar * 0.8, u);
    // The low brick wall the glass stands on, seen from inside.
    post(x + u * 0.86, y, u * 0.14, u);
    post(x, y, bar, u);
  } else {
    post(x + u - bar / 2, y, bar, u);
    post(x, y + u * 0.4, u, bar * 0.8);
    post(x, side === 'north' ? y : y + u - bar * 1.4, u, bar * 1.4);
    if (side === 'north') {
      // Its brick footing and the sill on top.
      g.fillStyle = '#8a5140';
      g.fillRect(x, y + u * 0.74, u, u * 0.26);
      for (let r = 0; r < 2; r++) {
        for (let i = 0; i < 3; i++) {
          const k = hash2(seed + i, r + 70);
          g.fillStyle = `rgb(${142 + k * 30},${80 + k * 18},${60 + k * 14})`;
          g.fillRect(x + (u * (i + (r ? -0.5 : 0) + 0.04)) / 3, y + u * (0.76 + r * 0.12), u * 0.31, u * 0.1);
        }
      }
      post(x, y + u * 0.68, u, u * 0.09);
    } else {
      post(x, y, u, u * 0.14);
    }
  }
}

/** Papered walls: sage, hand-blocked with a small sprig, over panelled wood. */
function paperWall(g: Ctx, x: number, y: number, u: number, tx: number, ty: number) {
  const north = ty === 0;
  const south = ty === INTERIOR_H - 1;
  g.fillStyle = south ? '#7d9078' : '#93a68a';
  g.fillRect(x, y, u, u);
  if (!south) {
    for (let i = 0; i < 6; i++) {
      const sx = x + ((i % 3) + (i > 2 ? 0.75 : 0.25)) * (u / 3);
      const sy = y + (i > 2 ? 0.52 : 0.2) * u;
      g.strokeStyle = 'rgba(232,238,214,0.42)';
      g.lineWidth = Math.max(0.7, u * 0.014);
      g.beginPath();
      g.moveTo(sx, sy + u * 0.08);
      g.lineTo(sx, sy - u * 0.05);
      g.stroke();
      g.fillStyle = 'rgba(232,238,214,0.42)';
      for (const s of [-1, 1]) {
        g.beginPath();
        g.ellipse(sx + s * u * 0.035, sy, u * 0.036, u * 0.015, -s * 0.7, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  if (north) {
    g.fillStyle = '#efe6d2';
    g.fillRect(x, y, u, u * 0.07);
    g.fillStyle = 'rgba(40,50,34,0.28)';
    g.fillRect(x, y + u * 0.07, u, u * 0.045);
    g.fillStyle = '#e6dcc4';
    g.fillRect(x, y + u * 0.72, u, u * 0.28);
    g.fillStyle = '#f7f0de';
    g.fillRect(x, y + u * 0.72, u, u * 0.035);
    g.strokeStyle = 'rgba(110,92,62,0.4)';
    g.lineWidth = Math.max(1, u * 0.016);
    g.strokeRect(x + u * 0.08, y + u * 0.8, u * 0.84, u * 0.13);
  } else if (south) {
    g.fillStyle = '#efe6d2';
    g.fillRect(x, y, u, u * 0.13);
    g.fillStyle = 'rgba(40,40,26,0.3)';
    g.fillRect(x, y + u * 0.13, u, u * 0.05);
  } else if (tx === INTERIOR_W - 1) {
    g.fillStyle = '#efe6d2';
    g.fillRect(x, y, u * 0.13, u);
    g.fillStyle = 'rgba(40,40,26,0.25)';
    g.fillRect(x + u * 0.13, y, u * 0.04, u);
  }
}

/** The greenhouse's old east glass, now between two rooms. */
function partitionWall(g: Ctx, x: number, y: number, u: number) {
  g.fillStyle = '#e6dcc4';
  g.fillRect(x, y, u, u);
  const p = g.createLinearGradient(x, y, x + u, y + u * 0.6);
  p.addColorStop(0, 'rgba(150,190,172,0.95)');
  p.addColorStop(0.5, 'rgba(206,226,206,0.95)');
  p.addColorStop(1, 'rgba(146,182,164,0.95)');
  g.fillStyle = p;
  g.fillRect(x + u * 0.16, y + u * 0.1, u * 0.68, u * 0.52);
  g.fillStyle = 'rgba(255,255,255,0.3)';
  g.beginPath();
  g.moveTo(x + u * 0.34, y + u * 0.1);
  g.lineTo(x + u * 0.5, y + u * 0.1);
  g.lineTo(x + u * 0.32, y + u * 0.62);
  g.lineTo(x + u * 0.18, y + u * 0.62);
  g.fill();
  g.fillStyle = '#b58f62';
  g.fillRect(x, y + u * 0.72, u, u * 0.28);
  g.fillStyle = '#cfae7f';
  g.fillRect(x, y + u * 0.72, u, u * 0.05);
  g.strokeStyle = 'rgba(66,44,22,0.4)';
  g.lineWidth = Math.max(1, u * 0.02);
  g.strokeRect(x + u * 0.16, y + u * 0.1, u * 0.68, u * 0.52);
}

// ---------------------------------------------------------------- light and shade

/** Sun through glazing, laid along the floor in panes: `x`,`y` is the top left of the opening, in tiles. */
function panesOfLight(g: Ctx, u: number, x: number, y: number, w: number, reach: number, cols: number, rows: number, strength: number, colour = '255,226,160') {
  const slant = 0.42;
  const spread = 1.06;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const x0 = x + (c / cols) * w;
      const x1 = x + ((c + 0.9) / cols) * w;
      const y0 = y + (r / rows) * reach;
      const y1 = y + ((r + 0.93) / rows) * reach;
      const at = (px: number, py: number): [number, number] => [(x + (px - x) * (1 + (spread - 1) * ((py - y) / reach)) + (py - y) * slant) * u, py * u];
      const fade = 1 - (r + 0.5) / rows;
      g.fillStyle = `rgba(${colour},${strength * (0.3 + fade * 0.7)})`;
      g.beginPath();
      g.moveTo(...at(x0, y0));
      g.lineTo(...at(x1, y0));
      g.lineTo(...at(x1, y1));
      g.lineTo(...at(x0, y1));
      g.fill();
    }
  }
}

/** Shade gathering along the foot of every wall. */
function wallShade(g: Ctx, u: number, x0: number, y0: number, x1: number, y1: number) {
  const strip = (x: number, y: number, w: number, h: number, fx: number, fy: number, tx: number, ty: number, a: number) => {
    const s = g.createLinearGradient(fx * u, fy * u, tx * u, ty * u);
    s.addColorStop(0, `rgba(24,14,10,${a})`);
    s.addColorStop(0.35, `rgba(24,14,10,${a * 0.42})`);
    s.addColorStop(1, 'rgba(24,14,10,0)');
    g.fillStyle = s;
    g.fillRect(x * u, y * u, w * u, h * u);
  };
  strip(x0, y0, x1 - x0, 1.3, 0, y0, 0, y0 + 1.3, 0.5);
  strip(x0, y0, 1, y1 - y0, x0, 0, x0 + 1, 0, 0.36);
  strip(x1 - 0.8, y0, 0.8, y1 - y0, x1, 0, x1 - 0.8, 0, 0.3);
  strip(x0, y1 - 0.6, x1 - x0, 0.6, 0, y1, 0, y1 - 0.6, 0.26);
}

function paintRooms(g: Ctx, u: number, day: number) {
  paintFloors(g, u);
  // Light first, shade over it: the foot of a wall is never in the sun.
  g.save();
  g.beginPath();
  g.rect(u, u, (PARTITION_X - 1) * u, (INTERIOR_H - 2) * u);
  g.clip();
  g.globalCompositeOperation = 'soft-light';
  if (day > 0.04) {
    for (let i = 0; i < 4; i++) panesOfLight(g, u, 0.6 + i * 4.3, 1, 3, 8.6, 3, 5, 0.85 * day);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) panesOfLight(g, u, 0.6 + i * 4.3, 1, 3, 8.6, 3, 5, 0.07 * day);
  }
  if (day < 0.5) {
    // Moonlight does the same, thin and blue.
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) panesOfLight(g, u, 0.6 + i * 4.3, 1, 3, 6.5, 3, 4, 0.14 * (0.5 - day), '150,190,255');
  }
  g.restore();
  const win = LIVING_WINDOWS.find((w) => w.wall === 'north');
  if (win && day > 0.04) {
    g.save();
    g.beginPath();
    g.rect((PARTITION_X + 1) * u, u, (INTERIOR_W - PARTITION_X - 2) * u, (INTERIOR_H - 2) * u);
    g.clip();
    g.globalCompositeOperation = 'soft-light';
    panesOfLight(g, u, win.x! - 0.9, 1, win.span, 3.4, 2, 2, 0.95 * day);
    g.globalCompositeOperation = 'lighter';
    panesOfLight(g, u, win.x! - 0.9, 1, win.span, 3.4, 2, 2, 0.08 * day);
    g.restore();
  }
  wallShade(g, u, 1, 1, PARTITION_X, INTERIOR_H - 1);
  wallShade(g, u, PARTITION_X + 1, 1, INTERIOR_W - 1, INTERIOR_H - 1);

  for (let y = 0; y < INTERIOR_H; y++) {
    for (let x = 0; x < INTERIOR_W; x++) {
      const border = x === 0 || y === 0 || x === INTERIOR_W - 1 || y === INTERIOR_H - 1;
      const partition = x === PARTITION_X && !PARTITION_DOOR_YS.includes(y);
      if (!border && !partition) continue;
      if (greenhouseDoorAtInside(x, y) || (x === FRONT_DOOR.x && y === FRONT_DOOR.y)) continue;
      if (partition && !border) partitionWall(g, x * u, y * u, u);
      else if (x > PARTITION_X) paperWall(g, x * u, y * u, u, x, y);
      else if (x === PARTITION_X) partitionWall(g, x * u, y * u, u);
      else glassBay(g, x * u, y * u, u, x * 13 + y * 7, day, y === 0 ? 'north' : y === INTERIOR_H - 1 ? 'south' : 'west');
    }
  }
}

/** Paints the rooms and the garden round them when they need it, and lays them down. */
export class RoomArt {
  private rooms: { key: string; canvas: HTMLCanvasElement } | null = null;
  private yard: { key: string; canvas: HTMLCanvasElement } | null = null;
  private soft: HTMLCanvasElement | null = null;

  private paint(was: { key: string; canvas: HTMLCanvasElement } | null, key: string, w: number, h: number, draw: (g: Ctx) => void) {
    if (was?.key === key) return was;
    if (typeof document === 'undefined') return null;
    const canvas = was?.canvas ?? document.createElement('canvas');
    canvas.width = Math.ceil(w);
    canvas.height = Math.ceil(h);
    // Solid pictures: nothing under them needs blending in.
    const g = canvas.getContext('2d', { alpha: false });
    if (!g) return null;
    draw(g);
    return { key, canvas };
  }

  draw(ctx: Ctx, camera: Camera, dpr: number, daylight: number) {
    const tile = TILE_SIZE * camera.zoom;
    const step = Math.round(daylight * LIGHT_STEPS);
    const day = step / LIGHT_STEPS;
    this.yard = this.paint(this.yard, `${step}`, (INTERIOR_W + YARD.x * 2) * YARD_PX, (INTERIOR_H + YARD.y * 2) * YARD_PX, (g) => paintYard(g, YARD_PX, day));
    // In sixteenths, so a pinch doesn't repaint the rooms at every step.
    const px = Math.max(24, Math.min(MAX_PX, Math.ceil((tile * dpr) / 16) * 16));
    this.rooms = this.paint(this.rooms, `${px}:${step}`, INTERIOR_W * px, INTERIOR_H * px, (g) => paintRooms(g, px, day));
    const o = camera.worldToScreen(0, 0);
    const w = INTERIOR_W * tile;
    const h = INTERIOR_H * tile;
    if (this.yard) {
      // Only what shows past the walls: the rooms cover the rest.
      ctx.save();
      const past = new Path2D();
      past.rect(0, 0, camera.viewW, camera.viewH);
      past.rect(o.x + 1, o.y + 1, w - 2, h - 2);
      ctx.clip(past, 'evenodd');
      ctx.drawImage(this.yard.canvas, o.x - YARD.x * tile, o.y - YARD.y * tile, w + YARD.x * 2 * tile, h + YARD.y * 2 * tile);
      ctx.restore();
    }
    // The building's own shade on the grass round it.
    ctx.fillStyle = 'rgba(6,16,14,0.34)';
    ctx.fillRect(o.x - tile * 0.12, o.y - tile * 0.08, w + tile * 0.5, h + tile * 0.42);
    ctx.fillStyle = 'rgba(6,16,14,0.3)';
    ctx.fillRect(o.x - tile * 0.05, o.y - tile * 0.04, w + tile * 0.22, h + tile * 0.2);
    if (this.rooms) ctx.drawImage(this.rooms.canvas, o.x, o.y, w, h);
  }

  /** The soft pool of shade a piece of furniture stands in. `x`..`h` are its footprint, in screen pixels. */
  drawStandingShade(ctx: Ctx, x: number, y: number, w: number, h: number, alpha: number) {
    if (!this.soft && typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d');
      if (!g) return;
      const s = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      s.addColorStop(0, 'rgba(22,11,6,1)');
      s.addColorStop(0.55, 'rgba(22,11,6,0.62)');
      s.addColorStop(1, 'rgba(22,11,6,0)');
      g.fillStyle = s;
      g.fillRect(0, 0, 64, 64);
      this.soft = c;
    }
    if (!this.soft) return;
    const was = ctx.globalAlpha;
    ctx.globalAlpha = was * alpha;
    ctx.drawImage(this.soft, x - w * 0.16, y + h * 0.12, w * 1.5, h * 1.25);
    ctx.globalAlpha = was;
  }

  /** Dust turning in the sun as it comes through the glass; by night, nothing. */
  drawDust(ctx: Ctx, camera: Camera, now: number, daylight: number) {
    if (daylight < 0.15) return;
    const tile = TILE_SIZE * camera.zoom;
    for (let i = 0; i < 26; i++) {
      const t = now * 0.00004 * (0.6 + hash2(i, 81) * 0.8) + hash2(i, 82);
      const k = t % 1;
      const wx = 1.4 + hash2(i, 83) * (PARTITION_X - 3) + Math.sin(now * 0.0004 + i) * 0.3 + k * 0.8;
      const wy = 1.4 + hash2(i, 84) * 7 + k * 1.5;
      const s = camera.worldToScreen(wx * TILE_SIZE, wy * TILE_SIZE);
      if (s.x < 0 || s.x > camera.viewW) continue;
      ctx.fillStyle = `rgba(255,240,200,${0.42 * daylight * Math.sin(k * Math.PI) * (0.5 + 0.5 * Math.sin(now * 0.0016 + i * 2.4))})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, tile * (0.014 + hash2(i, 85) * 0.016), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /**
   * Evening indoors: the greenhouse goes blue under its glass with a lamp
   * or two lit along the ridge, and the living room keeps its own warm light.
   */
  drawEvening(ctx: Ctx, camera: Camera, daylight: number, lamps: { x: number; y: number }[]) {
    const dark = 1 - daylight;
    if (dark < 0.04) return;
    const tile = TILE_SIZE * camera.zoom;
    const o = camera.worldToScreen(0, 0);
    const edge = o.x + (PARTITION_X + 0.5) * tile;
    ctx.save();
    ctx.beginPath();
    ctx.rect(o.x, o.y, INTERIOR_W * tile, INTERIOR_H * tile);
    ctx.clip();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = `rgba(74,92,150,${0.62 * dark})`;
    ctx.fillRect(o.x, o.y, edge - o.x, INTERIOR_H * tile);
    ctx.fillStyle = `rgba(150,104,84,${0.5 * dark})`;
    ctx.fillRect(edge, o.y, (INTERIOR_W - PARTITION_X - 0.5) * tile, INTERIOR_H * tile);
    ctx.globalCompositeOperation = 'lighter';
    const pool = (wx: number, wy: number, r: number, a: number) => {
      const s = camera.worldToScreen(wx * TILE_SIZE, wy * TILE_SIZE);
      const rr = r * tile;
      if (s.x + rr < 0 || s.x - rr > camera.viewW) return;
      const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, rr);
      g.addColorStop(0, `rgba(255,186,96,${a * dark})`);
      g.addColorStop(0.5, `rgba(240,150,70,${a * 0.38 * dark})`);
      g.addColorStop(1, 'rgba(220,120,50,0)');
      ctx.fillStyle = g;
      ctx.fillRect(s.x - rr, s.y - rr, rr * 2, rr * 2);
    };
    for (const x of [4.2, 9.5, 14.4]) pool(x, 5.6, 4.4, 0.3);
    for (const l of lamps) pool(l.x, l.y, 4.6, 0.42);
    ctx.restore();
  }
}
