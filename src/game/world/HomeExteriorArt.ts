import { Camera } from '../engine/Camera';
import { TILE_SIZE, GREENHOUSE_FOOTPRINT, GREENHOUSE_DOOR, HOUSE_FOOTPRINT, HOUSE_DOOR, HOUSE_BACK_DOOR } from '../data/worldMap';
import { GREENHOUSE_DOORS } from '../data/interior';

/**
 * The greenhouse and the house from outside, in the valley's three-quarter
 * view: a glasshouse crammed with growing things, and the clapboard house
 * it leans on. The whole front is painted once into a picture and laid
 * down each frame; a second picture holds only what glows, and is laid
 * over the night once the lamps are lit.
 */

type Ctx = CanvasRenderingContext2D;

const F = GREENHOUSE_FOOTPRINT;
const H = HOUSE_FOOTPRINT;
/** The picture's own margins about the building, in tiles. */
const M = { left: 0.8, right: 0.9, top: 1, bottom: 0.7 };
const BOX = { x: F.x - M.left, y: F.y - M.top, w: F.w + H.w + M.left + M.right, h: F.h + M.top + M.bottom };
/** Beyond this many device pixels to the tile the picture is stretched rather than repainted: past here it only costs memory. */
const MAX_PX = 128;

const RIDGE = 0.2;
const EAVES = 0.58;
const FRAME = '#f1f1e6';

function hash(n: number): number {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/** One long leaf, arching out from (x, y). */
function blade(g: Ctx, x: number, y: number, len: number, a: number, w: number, droop: number) {
  const ex = x + Math.cos(a) * len;
  const ey = y + Math.sin(a) * len + droop * len;
  const mx = x + Math.cos(a) * len * 0.55;
  const my = y + Math.sin(a) * len * 0.72;
  const nx = -Math.sin(a) * w;
  const ny = Math.cos(a) * w;
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(mx + nx, my + ny, ex, ey);
  g.quadraticCurveTo(mx - nx, my - ny, x, y);
  g.fill();
}

/** A plant as a fan of arching leaves. */
function fan(g: Ctx, x: number, y: number, len: number, n: number, w: number, seed: number, droop = 0.3) {
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0.5 : i / (n - 1);
    const a = -Math.PI * (0.12 + 0.76 * u) + (hash(seed + i) - 0.5) * 0.25;
    blade(g, x, y, len * (0.72 + hash(seed * 1.7 + i) * 0.4), a, w, droop * (0.5 + Math.abs(u - 0.5) * 1.4));
  }
}

/** A cut-edged broad leaf on a stalk (the monstera pressed up at the glass). */
function broadLeaf(g: Ctx, x: number, y: number, r: number, rot: number) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.beginPath();
  g.moveTo(0, r);
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI / 2 + (i / 10) * Math.PI * 2;
    const rr = r * (i % 2 ? 0.62 : 1) * (0.86 + 0.14 * Math.cos(a * 2));
    g.quadraticCurveTo(Math.cos(a - 0.3) * r * 0.92, Math.sin(a - 0.3) * r, Math.cos(a) * rr * 0.86, Math.sin(a) * rr);
  }
  g.fill();
  g.restore();
}

/** What's growing behind the front glass, back to front, in whatever three tones it's given. */
function jungle(g: Ctx, x0: number, y0: number, w: number, base: number, t: number, tones: [string, string, string], skip: (x: number) => boolean) {
  g.save();
  g.beginPath();
  g.rect(x0, y0, w, base - y0);
  g.clip();
  g.fillStyle = tones[0];
  for (let i = 0; i < 13; i++) {
    const x = x0 + ((i + hash(i + 3) * 0.7) / 13) * w;
    if (i % 3 === 1) fan(g, x, base - t * (0.8 + hash(i) * 0.5), t * 1.4, 9, t * 0.1, i * 5, 0.5);
    else fan(g, x, base, t * (1.7 + hash(i + 8) * 0.8), 7, t * 0.17, i * 7, 0.18);
  }
  g.fillStyle = tones[1];
  for (let i = 0; i < 15; i++) {
    const x = x0 + ((i + hash(i + 31) * 0.8) / 15) * w;
    if (skip(x)) continue;
    if (i % 3 === 0) {
      for (let k = 0; k < 4; k++) broadLeaf(g, x + (hash(i * 3 + k) - 0.5) * t * 0.9, base - t * (0.7 + k * 0.32 + hash(i + k) * 0.2), t * (0.2 + hash(k + i * 2) * 0.09), (hash(i + k * 7) - 0.5) * 1.6);
    } else fan(g, x, base - t * 0.55, t * (0.8 + hash(i + 12) * 0.4), 6, t * 0.09, i * 11);
  }
  // Baskets hung from the bars, trailing.
  for (let i = 0; i < 6; i++) {
    const x = x0 + ((i + 0.35 + hash(i + 77) * 0.3) / 6) * w;
    g.fillStyle = tones[2];
    fan(g, x, y0 + t * 0.62, t * 0.36, 6, t * 0.045, i * 13, 0.9);
    g.strokeStyle = tones[2];
    g.lineWidth = Math.max(0.7, t * 0.018);
    for (let k = 0; k < 4; k++) {
      const dx = (k - 1.5) * t * 0.09;
      const len = t * (0.3 + hash(i * 4 + k) * 0.6);
      g.beginPath();
      g.moveTo(x, y0);
      g.lineTo(x, y0 + t * 0.55);
      g.moveTo(x + dx, y0 + t * 0.6);
      g.quadraticCurveTo(x + dx * 1.7, y0 + t * 0.6 + len * 0.5, x + dx * 1.5, y0 + t * 0.6 + len);
      g.stroke();
      for (let l = 0; l < 4; l++) {
        g.beginPath();
        g.ellipse(x + dx * (1.1 + l * 0.12) + (l % 2 ? 1 : -1) * t * 0.022, y0 + t * 0.62 + len * (l + 1) * 0.24, t * 0.034, t * 0.022, l, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  g.restore();
}

/** The staging along the front glass: potted things on a shelf, seen through it. */
function shelfPots(g: Ctx, x0: number, y: number, w: number, t: number, skip: (x: number) => boolean, dim: number) {
  g.fillStyle = `rgba(52,38,28,${0.85 * dim})`;
  g.fillRect(x0 + t * 0.1, y, w - t * 0.2, t * 0.07);
  const n = Math.round(w / (t * 0.46));
  for (let i = 0; i < n; i++) {
    const x = x0 + ((i + 0.5) / n) * w + (hash(i + 5) - 0.5) * t * 0.1;
    if (skip(x)) continue;
    const s = 0.8 + hash(i + 9) * 0.45;
    const pw = t * 0.085 * s;
    const ph = t * 0.15 * s;
    g.fillStyle = `rgba(${156 + hash(i) * 34},${84 + hash(i + 2) * 22},58,${0.95 * dim})`;
    g.beginPath();
    g.moveTo(x - pw, y - ph);
    g.lineTo(x + pw, y - ph);
    g.lineTo(x + pw * 0.7, y);
    g.lineTo(x - pw * 0.7, y);
    g.fill();
    g.fillStyle = `hsla(${92 + hash(i + 20) * 52} ${34 + hash(i + 6) * 14}% ${34 + hash(i + 21) * 18}% / ${dim})`;
    if (i % 4 === 1) for (let k = 0; k < 6; k++) broadLeaf(g, x + (hash(i + k * 3) - 0.5) * t * 0.26, y - ph - t * (0.05 + hash(k + i) * 0.2), t * 0.075, (hash(k * 5 + i) - 0.5) * 2);
    else fan(g, x, y - ph, t * (0.26 + hash(i + 14) * 0.16), i % 3 ? 7 : 5, t * (i % 3 ? 0.026 : 0.045), i * 3, i % 2 ? 0.4 : 0.05);
  }
}

/** A border plant along the foot of a wall. */
function borderPlant(g: Ctx, x: number, y: number, t: number, i: number) {
  const kind = Math.floor(hash(i + 100) * 4);
  g.fillStyle = 'rgba(14,26,18,0.4)';
  g.beginPath();
  g.ellipse(x + t * 0.05, y + t * 0.02, t * 0.32, t * 0.09, 0, 0, Math.PI * 2);
  g.fill();
  if (kind === 0) {
    // Hosta: broad ribbed leaves with a pale edge.
    for (let k = 0; k < 9; k++) {
      const a = -Math.PI * (0.06 + 0.88 * (((k * 4) % 9) / 8));
      const len = t * (0.3 + hash(i + k) * 0.1);
      g.fillStyle = `hsl(${128 + hash(k) * 14} 26% ${66 - (k % 3) * 4}%)`;
      blade(g, x, y, len, a, t * 0.105, 0.22);
      g.fillStyle = `hsl(${126 + hash(k) * 16} 30% ${28 + k * 1.9}%)`;
      blade(g, x, y, len * 0.93, a, t * 0.078, 0.22);
    }
  } else if (kind === 1) {
    // Fern.
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI * (0.05 + 0.9 * (((k * 3) % 10) / 9));
      g.fillStyle = `hsl(${102 + hash(k + i) * 16} 38% ${24 + k * 2}%)`;
      blade(g, x, y, t * (0.42 + hash(i * 2 + k) * 0.14), a, t * 0.05, 0.36);
    }
  } else if (kind === 2) {
    // Lavender.
    for (let k = 0; k < 15; k++) {
      const a = -Math.PI / 2 + (k / 14 - 0.5) * 1.5;
      const len = t * (0.34 + hash(i + k * 2) * 0.16);
      const ex = x + Math.cos(a) * len;
      const ey = y + Math.sin(a) * len;
      g.strokeStyle = k % 2 ? '#7d9470' : '#5f7a58';
      g.lineWidth = Math.max(0.8, t * 0.02);
      g.beginPath();
      g.moveTo(x + (k / 14 - 0.5) * t * 0.18, y);
      g.lineTo(ex, ey);
      g.stroke();
      g.strokeStyle = k % 3 ? '#8672b8' : '#a893d6';
      g.lineCap = 'round';
      g.lineWidth = Math.max(1, t * 0.042);
      g.beginPath();
      g.moveTo(ex, ey);
      g.lineTo(ex - Math.cos(a) * t * 0.11, ey - Math.sin(a) * t * 0.11);
      g.stroke();
      g.lineCap = 'butt';
    }
  } else {
    // Hydrangea: mopheads over dark leaves.
    for (let k = 0; k < 11; k++) {
      g.fillStyle = `hsl(${112 + hash(k) * 16} 32% ${20 + hash(k + i) * 14}%)`;
      g.beginPath();
      g.ellipse(x + (hash(i + k) - 0.5) * t * 0.58, y - t * (0.03 + hash(k * 3 + i) * 0.28), t * 0.1, t * 0.066, hash(k) * 3, 0, Math.PI * 2);
      g.fill();
    }
    for (let k = 0; k < 4; k++) {
      const cx = x + (k - 1.5) * t * 0.16;
      const cy = y - t * (0.26 + (k % 2) * 0.1);
      for (let p = 0; p < 22; p++) {
        const a = hash(p + k * 9) * Math.PI * 2;
        const d = Math.sqrt(hash(p * 2 + k)) * t * 0.095;
        const lit = 0.5 - Math.cos(a) * 0.25 - Math.sin(a) * 0.35;
        g.fillStyle = `hsl(${i % 2 ? 214 : 328} 38% ${54 + lit * 28}%)`;
        g.beginPath();
        g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.82, t * 0.024, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
}

function brick(g: Ctx, x: number, y: number, w: number, h: number, t: number, courses: number, seed: number) {
  g.fillStyle = '#c0a890';
  g.fillRect(x, y, w, h);
  const ch = h / courses;
  const bw = t * 0.36;
  for (let r = 0; r < courses; r++) {
    for (let i = -1; i < w / bw + 1; i++) {
      const bx = x + (i + (r % 2 ? 0.5 : 0)) * bw;
      const a = Math.max(x, bx);
      const b = Math.min(x + w, bx + bw - t * 0.02);
      if (b <= a) continue;
      const u = hash(i * 3.1 + r * 17 + seed);
      g.fillStyle = `hsl(${12 + u * 9} ${32 + u * 14}% ${36 + hash(i + r * 5 + seed) * 13}%)`;
      g.fillRect(a, y + r * ch, b - a, ch - Math.max(1, t * 0.02));
      g.fillStyle = 'rgba(255,222,190,0.16)';
      g.fillRect(a, y + r * ch, b - a, Math.max(1, ch * 0.16));
    }
  }
}

function geometry(t: number, ox: number, oy: number) {
  const x = ox;
  const y = oy;
  const w = F.w * t;
  const h = F.h * t;
  const wallTop = y + h * EAVES;
  const footTop = y + h - t * 0.42;
  return { x, y, w, h, ridge: y + h * RIDGE, wallTop, gy: wallTop + t * 0.12, footTop, bottom: y + h, doorX: x + (GREENHOUSE_DOOR.x - F.x) * t };
}

/** The greenhouse and the house by day. `at` turns world tiles to picture pixels. */
function paintHome(g: Ctx, t: number, ox: number, oy: number) {
  paintHouse(g, t, ox + (H.x - F.x) * t, oy);
  paintGreenhouse(g, t, ox, oy);
}

function paintGreenhouse(g: Ctx, t: number, ox: number, oy: number) {
  const q = geometry(t, ox, oy);
  const { x, y, w, h, ridge, wallTop, gy, footTop, bottom, doorX } = q;
  const byDoor = (px: number) => Math.abs(px - (doorX + t * 0.5)) < t * 0.62;

  // ---------------------------------------------------------------- roof
  const back = g.createLinearGradient(0, y, 0, ridge);
  back.addColorStop(0, '#6f998d');
  back.addColorStop(1, '#a5c8bb');
  g.fillStyle = back;
  g.fillRect(x, y, w, ridge - y);
  const front = g.createLinearGradient(0, ridge, 0, wallTop);
  front.addColorStop(0, '#d9ebe3');
  front.addColorStop(0.35, '#a4c9bd');
  front.addColorStop(1, '#4f7f6c');
  g.fillStyle = front;
  g.fillRect(x, ridge, w, wallTop - ridge);
  g.save();
  g.beginPath();
  g.rect(x, y, w, wallTop - y);
  g.clip();
  // Tops of the tallest plants, seen down through the glass and dimmed by it.
  for (let i = 0; i < 26; i++) {
    const px = x + hash(i + 40) * w;
    const py = ridge + (wallTop - ridge) * (0.45 + hash(i + 50) * 0.7);
    g.fillStyle = `hsla(${118 + hash(i + 2) * 30} 34% ${20 + hash(i + 3) * 14}% / 0.3)`;
    fan(g, px, py, t * (0.5 + hash(i + 7) * 0.5), 8, t * 0.09, i * 3, 0.5);
  }
  // The sky lying in the roof: two soft banks of cloud.
  for (const [cx, cy, s] of [
    [0.2, 0.36, 1.2],
    [0.62, 0.3, 1.5],
    [0.9, 0.42, 0.9],
  ]) {
    for (let k = 0; k < 6; k++) {
      const px = x + w * cx + (k - 2.5) * t * 0.5 * s;
      const py = y + h * cy + Math.sin(k * 1.9) * t * 0.12;
      const r = t * (0.55 + hash(k + cx * 10) * 0.3) * s;
      const c = g.createRadialGradient(px, py, 0, px, py, r);
      c.addColorStop(0, 'rgba(248,252,246,0.34)');
      c.addColorStop(1, 'rgba(248,252,246,0)');
      g.fillStyle = c;
      g.fillRect(px - r, py - r, r * 2, r * 2);
    }
  }
  // No two old panes are quite the same colour.
  for (let i = 0; i < F.w; i++) {
    for (let r = 0; r < 4; r++) {
      const u = hash(i * 7 + r * 13);
      g.fillStyle = u < 0.5 ? `rgba(20,56,48,${0.13 * (0.5 - u) * 2})` : `rgba(255,255,246,${0.17 * (u - 0.5) * 2})`;
      const y0 = r === 0 ? y : ridge + ((r - 1) / 3) * (wallTop - ridge);
      const y1 = r === 0 ? ridge : ridge + (r / 3) * (wallTop - ridge);
      g.fillRect(x + i * t, y0, t, y1 - y0);
    }
  }
  g.restore();
  // Bars: shadow, bar, lit edge.
  const bar = (x0: number, y0: number, x1: number, y1: number, lw: number) => {
    for (const [d, c, k] of [
      [lw * 0.8, 'rgba(18,44,38,0.34)', 1],
      [0, '#dfe3d6', 1],
      [-lw * 0.26, '#fbfbf2', 0.4],
    ] as const) {
      g.strokeStyle = c;
      g.lineWidth = lw * k;
      g.beginPath();
      g.moveTo(x0 + (x0 === x1 ? d : 0), y0 + (y0 === y1 ? d : 0));
      g.lineTo(x1 + (x0 === x1 ? d : 0), y1 + (y0 === y1 ? d : 0));
      g.stroke();
    }
  };
  for (let i = 1; i < F.w; i++) bar(x + i * t, y, x + i * t, wallTop, t * 0.045);
  for (const k of [1 / 3, 2 / 3]) bar(x, ridge + (wallTop - ridge) * k, x + w, ridge + (wallTop - ridge) * k, t * 0.026);
  // Two vents propped open.
  for (const col of [2, F.w - 3]) {
    const vx = x + col * t + t * 0.06;
    const vw = t * 0.88;
    const vy = ridge + t * 0.08;
    g.fillStyle = 'rgba(16,36,28,0.72)';
    g.fillRect(vx, vy, vw, t * 0.62);
    g.fillStyle = 'rgba(16,40,34,0.32)';
    g.fillRect(vx + t * 0.08, vy + t * 0.42, vw, t * 0.3);
    const v = g.createLinearGradient(vx, vy, vx + vw, vy + t * 0.5);
    v.addColorStop(0, '#f4faf4');
    v.addColorStop(1, '#b6d3c7');
    g.fillStyle = v;
    g.fillRect(vx - t * 0.03, vy, vw + t * 0.06, t * 0.42);
    g.strokeStyle = FRAME;
    g.lineWidth = Math.max(1, t * 0.045);
    g.strokeRect(vx - t * 0.03, vy, vw + t * 0.06, t * 0.42);
    g.strokeStyle = '#55615a';
    g.lineWidth = Math.max(1, t * 0.02);
    g.beginPath();
    g.moveTo(vx + vw * 0.5, vy + t * 0.6);
    g.lineTo(vx + vw * 0.5, vy + t * 0.42);
    g.stroke();
  }
  // Ridge cap, cresting and finials.
  g.fillStyle = 'rgba(18,44,38,0.3)';
  g.fillRect(x, ridge + t * 0.05, w, t * 0.07);
  g.fillStyle = FRAME;
  g.fillRect(x - t * 0.04, ridge - t * 0.05, w + t * 0.08, t * 0.1);
  g.strokeStyle = '#31443b';
  g.lineWidth = Math.max(1, t * 0.022);
  g.beginPath();
  for (let i = 1; i < F.w * 4; i++) {
    const cx = x + i * t * 0.25;
    g.moveTo(cx, ridge - t * 0.05);
    g.lineTo(cx, ridge - t * 0.13);
    g.moveTo(cx + t * 0.06, ridge - t * 0.18);
    g.arc(cx, ridge - t * 0.18, t * 0.05, 0, Math.PI * 2);
  }
  g.stroke();
  g.fillStyle = '#31443b';
  for (const fx of [x + t * 0.02, x + w - t * 0.02]) {
    g.fillRect(fx - t * 0.025, ridge - t * 0.42, t * 0.05, t * 0.4);
    g.beginPath();
    g.arc(fx, ridge - t * 0.44, t * 0.065, 0, Math.PI * 2);
    g.fill();
  }

  // ---------------------------------------------------------------- front wall
  const depth = g.createLinearGradient(0, gy, 0, footTop);
  depth.addColorStop(0, '#6d9c86');
  depth.addColorStop(0.45, '#3f6c58');
  depth.addColorStop(1, '#233f33');
  g.fillStyle = depth;
  g.fillRect(x, gy, w, footTop - gy);
  jungle(g, x, gy, w, footTop, t, ['rgba(28,66,48,0.55)', 'rgba(62,112,66,0.72)', 'rgba(108,150,84,0.9)'], byDoor);
  shelfPots(g, x, gy + (footTop - gy) * 0.66, w, t, byDoor, 0.95);
  g.save();
  g.beginPath();
  g.rect(x, gy, w, footTop - gy);
  g.clip();
  // Panes: each takes the light a little differently, brighter toward the sun.
  const transom = gy + (footTop - gy) * 0.3;
  for (let i = 0; i < F.w; i++) {
    for (const [y0, y1] of [
      [gy, transom],
      [transom, footTop],
    ]) {
      const u = hash(i * 5.7 + y1);
      const p = g.createLinearGradient(x + i * t, y0, x + (i + 1) * t, y1);
      p.addColorStop(0, `rgba(228,246,238,${0.2 + u * 0.2})`);
      p.addColorStop(0.45, `rgba(200,230,220,${0.05 + u * 0.05})`);
      p.addColorStop(1, 'rgba(20,50,42,0.08)');
      g.fillStyle = p;
      g.fillRect(x + i * t, y0, t, y1 - y0);
    }
  }
  // Long reflections sliding across the lot.
  for (const [x0, ww, a] of [
    [0.16, 0.62, 0.2],
    [0.25, 0.16, 0.24],
    [0.56, 0.9, 0.14],
    [0.86, 0.34, 0.2],
  ]) {
    const px = x + w * x0;
    const s = (footTop - gy) * 0.55;
    g.fillStyle = `rgba(244,252,246,${a})`;
    g.beginPath();
    g.moveTo(px + s, gy);
    g.lineTo(px + s + t * ww, gy);
    g.lineTo(px + t * ww, footTop);
    g.lineTo(px, footTop);
    g.fill();
  }
  // Breath on the bottom of the glass.
  const mist = g.createLinearGradient(0, footTop - t * 0.6, 0, footTop);
  mist.addColorStop(0, 'rgba(226,240,232,0)');
  mist.addColorStop(1, 'rgba(226,240,232,0.26)');
  g.fillStyle = mist;
  g.fillRect(x, footTop - t * 0.6, w, t * 0.6);
  g.restore();
  bar(x, transom, x + w, transom, t * 0.055);
  for (let i = 0; i <= F.w; i++) bar(x + i * t, gy, x + i * t, footTop, i % 5 ? t * 0.055 : t * 0.1);
  // The eaves, and the shade they drop down the glass.
  const eave = g.createLinearGradient(0, wallTop, 0, wallTop + t * 0.62);
  eave.addColorStop(0, 'rgba(10,30,26,0.62)');
  eave.addColorStop(1, 'rgba(10,30,26,0)');
  g.fillStyle = eave;
  g.fillRect(x, wallTop, w, t * 0.62);
  g.fillStyle = FRAME;
  g.fillRect(x - t * 0.1, wallTop - t * 0.06, w + t * 0.1, t * 0.11);
  const gutter = g.createLinearGradient(0, wallTop + t * 0.04, 0, wallTop + t * 0.14);
  gutter.addColorStop(0, '#5f7b6c');
  gutter.addColorStop(1, '#2c4138');
  g.fillStyle = gutter;
  g.fillRect(x - t * 0.12, wallTop + t * 0.04, w + t * 0.12, t * 0.1);

  // Brick footing under a stone sill.
  brick(g, x, footTop, w, bottom - footTop, t, 3, 1);
  g.fillStyle = '#d6cdb6';
  g.fillRect(x - t * 0.03, footTop - t * 0.03, w + t * 0.06, t * 0.08);
  g.fillStyle = 'rgba(40,20,14,0.36)';
  g.fillRect(x, footTop + t * 0.05, w, t * 0.05);

  // Downpipe into a rain barrel at the corner.
  g.fillStyle = '#2f453b';
  g.fillRect(x + t * 0.12, wallTop + t * 0.1, t * 0.08, bottom - wallTop - t * 0.6);
  g.fillStyle = 'rgba(190,220,204,0.35)';
  g.fillRect(x + t * 0.13, wallTop + t * 0.1, t * 0.02, bottom - wallTop - t * 0.6);
  const bx = x + t * 0.16;
  const by = bottom + t * 0.1;
  g.fillStyle = 'rgba(12,24,18,0.42)';
  g.beginPath();
  g.ellipse(bx + t * 0.12, by - t * 0.02, t * 0.36, t * 0.12, 0, 0, Math.PI * 2);
  g.fill();
  const wood = g.createLinearGradient(bx - t * 0.26, 0, bx + t * 0.26, 0);
  wood.addColorStop(0, '#a87a4c');
  wood.addColorStop(0.4, '#7d5836');
  wood.addColorStop(1, '#402b1b');
  g.fillStyle = wood;
  g.beginPath();
  g.moveTo(bx - t * 0.21, by - t * 0.58);
  g.quadraticCurveTo(bx - t * 0.29, by - t * 0.3, bx - t * 0.21, by - t * 0.04);
  g.quadraticCurveTo(bx, by + t * 0.05, bx + t * 0.21, by - t * 0.04);
  g.quadraticCurveTo(bx + t * 0.29, by - t * 0.3, bx + t * 0.21, by - t * 0.58);
  g.fill();
  g.strokeStyle = '#39332c';
  g.lineWidth = Math.max(1, t * 0.03);
  for (const k of [0.46, 0.17]) {
    g.beginPath();
    g.moveTo(bx - t * 0.25, by - t * k);
    g.quadraticCurveTo(bx, by - t * (k - 0.08), bx + t * 0.25, by - t * k);
    g.stroke();
  }
  g.fillStyle = '#33505a';
  g.beginPath();
  g.ellipse(bx, by - t * 0.58, t * 0.21, t * 0.075, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(214,238,236,0.6)';
  g.beginPath();
  g.ellipse(bx - t * 0.05, by - t * 0.6, t * 0.09, t * 0.022, -0.2, 0, Math.PI * 2);
  g.fill();

  // The border along the foot of the wall, leaving the door and the bench clear.
  for (let i = 0; i < 17; i++) {
    const px = x + t * (0.75 + i * 0.56 + hash(i + 60) * 0.12);
    if (px > doorX - t * 2.45 && px < doorX + t * 1.35) continue;
    if (px > x + w - t * 0.1) continue;
    borderPlant(g, px, bottom + t * (0.08 + hash(i + 61) * 0.06), t, i);
  }

  // The potting bench.
  const nx = doorX - t * 2.3;
  const ny = bottom + t * 0.06;
  g.fillStyle = 'rgba(12,24,18,0.36)';
  g.fillRect(nx + t * 0.06, ny - t * 0.03, t * 1.5, t * 0.13);
  g.fillStyle = 'rgba(14,16,12,0.45)';
  g.fillRect(nx + t * 0.1, ny - t * 0.38, t * 1.2, t * 0.36);
  g.fillStyle = '#6a482d';
  for (const lx of [0.05, 1.27]) g.fillRect(nx + t * lx, ny - t * 0.4, t * 0.09, t * 0.4);
  g.fillRect(nx + t * 0.08, ny - t * 0.15, t * 1.24, t * 0.05);
  g.fillStyle = '#b58656';
  g.fillRect(nx - t * 0.03, ny - t * 0.47, t * 1.46, t * 0.07);
  g.fillStyle = '#6f4c2f';
  g.fillRect(nx - t * 0.03, ny - t * 0.4, t * 1.46, t * 0.045);
  const pot = (px: number, py: number, s: number) => {
    const c = g.createLinearGradient(px - t * 0.1 * s, 0, px + t * 0.1 * s, 0);
    c.addColorStop(0, '#dc8d62');
    c.addColorStop(1, '#8a4329');
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(px - t * 0.095 * s, py - t * 0.18 * s);
    g.lineTo(px + t * 0.095 * s, py - t * 0.18 * s);
    g.lineTo(px + t * 0.065 * s, py);
    g.lineTo(px - t * 0.065 * s, py);
    g.fill();
    g.fillRect(px - t * 0.11 * s, py - t * 0.21 * s, t * 0.22 * s, t * 0.055 * s);
  };
  for (let i = 0; i < 4; i++) {
    const px = nx + t * (0.18 + i * 0.32);
    pot(px, ny - t * 0.47, i === 2 ? 0.8 : 1);
    g.fillStyle = ['#5f9a4c', '#86a94e', '#4d8450', '#7fae5c'][i];
    fan(g, px, ny - t * (i === 2 ? 0.62 : 0.66), t * (0.22 + (i % 2) * 0.08), 7, t * 0.03, i * 9 + 2, 0.25);
  }
  for (const [px, s] of [
    [0.4, 0.9],
    [0.62, 0.9],
    [0.95, 1.1],
  ])
    pot(nx + t * px, ny - t * 0.17, s * 0.8);
  // The watering can.
  const cx = doorX - t * 0.42;
  g.fillStyle = 'rgba(12,24,18,0.36)';
  g.beginPath();
  g.ellipse(cx + t * 0.05, ny + t * 0.02, t * 0.2, t * 0.06, 0, 0, Math.PI * 2);
  g.fill();
  const tin = g.createLinearGradient(cx - t * 0.13, 0, cx + t * 0.13, 0);
  tin.addColorStop(0, '#a9c2c0');
  tin.addColorStop(1, '#4a6468');
  g.strokeStyle = '#64807f';
  g.lineWidth = Math.max(1, t * 0.042);
  g.beginPath();
  g.moveTo(cx - t * 0.1, ny - t * 0.1);
  g.lineTo(cx - t * 0.27, ny - t * 0.3);
  g.moveTo(cx - t * 0.07, ny - t * 0.25);
  g.quadraticCurveTo(cx + t * 0.03, ny - t * 0.42, cx + t * 0.12, ny - t * 0.22);
  g.stroke();
  g.fillStyle = tin;
  g.fillRect(cx - t * 0.13, ny - t * 0.26, t * 0.26, t * 0.26);

  // Doors.
  for (const d of GREENHOUSE_DOORS) {
    const sx = ox + (d.outside.x - F.x) * t;
    const sy = oy + (d.outside.y - F.y) * t;
    if (d.wall === 'south') paintGardenDoor(g, sx, bottom, t);
    else {
      const north = d.wall === 'north';
      const [px, py, pw, ph] = north ? [sx + t * 0.08, sy + t * 0.82, t * 0.84, t * 0.42] : [sx + t * 0.82, sy + t * 0.08, t * 0.42, t * 0.84];
      g.fillStyle = '#4a3623';
      g.fillRect(px, py, pw, ph);
      g.fillStyle = 'rgba(150,190,176,0.92)';
      g.fillRect(px + t * 0.07, py + t * 0.07, pw - t * 0.14, ph - t * 0.14);
      g.fillStyle = 'rgba(244,252,246,0.4)';
      g.fillRect(px + t * 0.07, py + t * 0.07, (pw - t * 0.14) * 0.4, ph - t * 0.14);
    }
  }
  // The rose up the corner where glass meets house.
  g.strokeStyle = '#5a4630';
  g.lineWidth = Math.max(1, t * 0.035);
  g.beginPath();
  g.moveTo(x + w - t * 0.05, bottom);
  for (let k = 0; k <= 12; k++) g.lineTo(x + w - t * 0.06 + Math.sin(k * 0.9) * t * 0.09, bottom - (k / 12) * (bottom - wallTop + t * 0.3));
  g.stroke();
  for (let k = 0; k < 74; k++) {
    const u = hash(k + 300);
    const px = x + w - t * 0.06 + (hash(k + 301) - 0.5) * t * (0.75 - u * 0.25);
    const py = bottom - u * (bottom - wallTop + t * 0.5);
    g.fillStyle = `hsl(${104 + hash(k) * 20} 34% ${22 + hash(k + 5) * 24}%)`;
    g.beginPath();
    g.ellipse(px, py, t * 0.066, t * 0.044, hash(k + 9) * 3, 0, Math.PI * 2);
    g.fill();
    if (k % 4 === 1) {
      for (const [r, c] of [
        [0.058, '#c95f7c'],
        [0.042, '#e68aa0'],
        [0.02, '#f8c6cf'],
      ] as const) {
        g.fillStyle = c;
        g.beginPath();
        g.arc(px - (0.058 - r) * t * 0.35, py - (0.058 - r) * t * 0.35, t * r, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
}

function paintGardenDoor(g: Ctx, sx: number, bottom: number, t: number) {
  const dx = sx + t * 0.1;
  const dw = t * 0.8;
  const top = bottom - t * 1.36;
  const glassH = t * 0.78;
  // A little gabled hood over it, on brackets.
  g.fillStyle = 'rgba(10,26,22,0.4)';
  g.fillRect(dx - t * 0.12, top - t * 0.04, dw + t * 0.24, t * 0.2);
  g.fillStyle = '#3a2a1c';
  g.fillRect(dx - t * 0.09, top - t * 0.08, dw + t * 0.18, bottom - top + t * 0.08);
  g.fillStyle = '#6d4d31';
  g.fillRect(dx - t * 0.07, top - t * 0.06, t * 0.05, bottom - top + t * 0.06);
  const pane = g.createLinearGradient(dx, top, dx + dw, top + glassH);
  pane.addColorStop(0, '#d9ece2');
  pane.addColorStop(0.5, '#8fb8a6');
  pane.addColorStop(1, '#54806c');
  g.fillStyle = pane;
  g.fillRect(dx, top, dw, glassH);
  g.fillStyle = 'rgba(60,104,62,0.55)';
  fan(g, dx + dw * 0.72, top + glassH, t * 0.5, 7, t * 0.05, 4);
  g.strokeStyle = '#4a3422';
  g.lineWidth = Math.max(1, t * 0.045);
  g.beginPath();
  g.moveTo(dx + dw / 2, top);
  g.lineTo(dx + dw / 2, top + glassH);
  g.moveTo(dx, top + glassH / 2);
  g.lineTo(dx + dw, top + glassH / 2);
  g.stroke();
  g.fillStyle = '#6b4a30';
  g.fillRect(dx, top + glassH, dw, bottom - top - glassH);
  g.strokeStyle = 'rgba(30,18,10,0.55)';
  g.lineWidth = Math.max(1, t * 0.022);
  for (const k of [0, 1]) g.strokeRect(dx + t * (0.08 + k * 0.36), top + glassH + t * 0.09, t * 0.28, bottom - top - glassH - t * 0.18);
  g.fillStyle = 'rgba(255,226,180,0.22)';
  for (const k of [0, 1]) g.fillRect(dx + t * (0.08 + k * 0.36), top + glassH + t * 0.09, t * 0.28, t * 0.03);
  g.fillStyle = '#e0bb58';
  g.beginPath();
  g.arc(dx + dw - t * 0.07, top + glassH + t * 0.04, t * 0.036, 0, Math.PI * 2);
  g.fill();
  const hood = (o: number, c: string) => {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(dx - t * 0.2, top - t * 0.02 + o);
    g.lineTo(dx + dw / 2, top - t * 0.38 + o);
    g.lineTo(dx + dw + t * 0.2, top - t * 0.02 + o);
    g.lineTo(dx + dw + t * 0.2, top + t * 0.05 + o);
    g.lineTo(dx + dw / 2, top - t * 0.29 + o);
    g.lineTo(dx - t * 0.2, top + t * 0.05 + o);
    g.fill();
  };
  g.fillStyle = '#54806c';
  g.beginPath();
  g.moveTo(dx - t * 0.1, top - t * 0.02);
  g.lineTo(dx + dw / 2, top - t * 0.3);
  g.lineTo(dx + dw + t * 0.1, top - t * 0.02);
  g.fill();
  hood(t * 0.04, 'rgba(12,28,22,0.4)');
  hood(0, FRAME);
  step(g, dx - t * 0.14, bottom - t * 0.02, dw + t * 0.28, t);
}

function step(g: Ctx, x: number, y: number, w: number, t: number) {
  g.fillStyle = 'rgba(12,22,16,0.4)';
  g.fillRect(x + t * 0.04, y + t * 0.1, w, t * 0.12);
  g.fillStyle = '#b5ab96';
  g.fillRect(x, y, w, t * 0.1);
  g.fillStyle = '#7f7767';
  g.fillRect(x, y + t * 0.1, w, t * 0.08);
  g.fillStyle = 'rgba(255,250,234,0.4)';
  g.fillRect(x, y, w, t * 0.02);
}

function paintHouse(g: Ctx, t: number, x: number, y: number) {
  const w = H.w * t;
  const h = H.h * t;
  const wallTop = y + h * EAVES;
  const bottom = y + h;
  // Clapboard: every board a touch different, each throwing a line of shade on the next.
  const board = t * 0.155;
  for (let i = 0; wallTop + i * board < bottom; i++) {
    const by = wallTop + i * board;
    const bh = Math.min(board, bottom - by);
    const l = 80 - (i / 22) * 7 + (hash(i + 5) - 0.5) * 3;
    g.fillStyle = `hsl(40 40% ${l}%)`;
    g.fillRect(x, by, w, bh);
    g.fillStyle = 'rgba(255,253,240,0.4)';
    g.fillRect(x, by + t * 0.014, w, Math.max(1, t * 0.016));
    g.fillStyle = 'rgba(94,70,42,0.36)';
    g.fillRect(x, by + bh - Math.max(1, t * 0.02), w, Math.max(1, t * 0.02));
  }
  // Fieldstone underfoot.
  for (let i = 0; i < 22; i++) {
    const u = hash(i + 210);
    g.fillStyle = `hsl(${36 + u * 14} 12% ${40 + hash(i + 211) * 18}%)`;
    g.beginPath();
    g.roundRect(x + (i / 22) * w, bottom - t * (0.2 + u * 0.06), w / 22 - t * 0.015, t * (0.2 + u * 0.06), t * 0.05);
    g.fill();
  }
  // It turns away from the sun toward its far corner.
  const turn = g.createLinearGradient(x, 0, x + w, 0);
  turn.addColorStop(0, 'rgba(60,44,30,0.16)');
  turn.addColorStop(0.18, 'rgba(60,44,30,0)');
  turn.addColorStop(0.7, 'rgba(60,44,30,0)');
  turn.addColorStop(1, 'rgba(56,40,40,0.3)');
  g.fillStyle = turn;
  g.fillRect(x, wallTop, w, bottom - wallTop);
  for (const cx of [x, x + w - t * 0.14]) {
    g.fillStyle = '#fbf6e8';
    g.fillRect(cx, wallTop, t * 0.14, bottom - wallTop);
    g.fillStyle = 'rgba(86,64,40,0.35)';
    g.fillRect(cx + t * 0.12, wallTop, t * 0.02, bottom - wallTop);
  }

  // ---------------------------------------------------------------- roof
  const rx0 = x - t * 0.02;
  const rx1 = x + w + t * 0.05;
  const ry0 = y + t * 0.08;
  const ex = t * 0.18;
  const roofPath = () => {
    g.beginPath();
    g.moveTo(x - t * 0.02, wallTop + t * 0.08);
    g.lineTo(rx0, ry0);
    g.lineTo(rx1, ry0);
    g.lineTo(x + w + ex, wallTop + t * 0.08);
    g.closePath();
  };
  const under = g.createLinearGradient(0, wallTop, 0, wallTop + t * 0.6);
  under.addColorStop(0, 'rgba(42,28,24,0.6)');
  under.addColorStop(1, 'rgba(42,28,24,0)');
  g.fillStyle = under;
  g.fillRect(x, wallTop, w, t * 0.6);
  roofPath();
  g.fillStyle = '#4a3a36';
  g.fill();
  g.save();
  g.clip();
  // Cedar shingles, course on course, mossing toward the ridge.
  const course = t * 0.22;
  for (let r = 0; ry0 + r * course < wallTop + t * 0.1; r++) {
    const cy = ry0 + r * course;
    const f = r / 20;
    for (let i = -1; i < (w + t * 0.6) / (t * 0.2) + 1; i++) {
      const u = hash(i * 3.7 + r * 11.3);
      const sx = rx0 - t * 0.2 + (i + (r % 2) * 0.5) * t * 0.2;
      const mossy = hash(i + r * 29) < 0.1 - f * 0.05;
      g.fillStyle = mossy ? `hsl(${82 + u * 20} 24% ${32 + u * 8}%)` : `hsl(${12 + u * 16} ${14 + u * 10}% ${37 - f * 11 + (u - 0.5) * 11}%)`;
      g.fillRect(sx, cy, t * 0.187, course + t * (hash(i + r) - 0.5) * 0.03);
    }
    g.fillStyle = 'rgba(18,10,12,0.36)';
    g.fillRect(rx0 - t, cy, w + t * 2, Math.max(1, t * 0.026));
    g.fillStyle = 'rgba(255,226,196,0.08)';
    g.fillRect(rx0 - t, cy + course * 0.45, w + t * 2, course * 0.3);
  }
  const fall = g.createLinearGradient(x, y, x + w * 0.8, wallTop);
  fall.addColorStop(0, 'rgba(255,226,186,0.2)');
  fall.addColorStop(0.5, 'rgba(255,226,186,0)');
  fall.addColorStop(1, 'rgba(20,12,24,0.36)');
  g.fillStyle = fall;
  g.fillRect(x - t, y, w + t * 2, wallTop - y + t);
  g.restore();
  g.fillStyle = '#7a645a';
  g.fillRect(rx0 - t * 0.03, ry0 - t * 0.05, rx1 - rx0 + t * 0.06, t * 0.11);
  g.fillStyle = '#fbf6e8';
  g.fillRect(x - t * 0.02, wallTop + t * 0.05, w + ex + t * 0.02, t * 0.1);
  g.fillStyle = 'rgba(86,64,40,0.4)';
  g.fillRect(x - t * 0.02, wallTop + t * 0.13, w + ex + t * 0.02, t * 0.025);

  // Chimney.
  const chx = x + w * 0.75;
  g.fillStyle = 'rgba(20,12,16,0.4)';
  g.beginPath();
  g.moveTo(chx + t * 0.45, y + t * 0.1);
  g.lineTo(chx + t * 0.85, y + t * 0.5);
  g.lineTo(chx + t * 0.85, y + t * 0.95);
  g.lineTo(chx + t * 0.1, y + t * 0.52);
  g.fill();
  brick(g, chx, y - t * 0.4, t * 0.45, t * 0.92, t * 0.6, 7, 8);
  g.fillStyle = 'rgba(30,14,16,0.4)';
  g.fillRect(chx + t * 0.29, y - t * 0.4, t * 0.16, t * 0.92);
  g.fillStyle = '#6a483a';
  g.fillRect(chx - t * 0.05, y - t * 0.48, t * 0.55, t * 0.11);
  g.fillStyle = '#a57560';
  g.fillRect(chx - t * 0.05, y - t * 0.48, t * 0.55, t * 0.03);
  g.fillStyle = '#2c1f1c';
  g.fillRect(chx + t * 0.06, y - t * 0.52, t * 0.33, t * 0.05);

  // ---------------------------------------------------------------- windows
  for (const win of houseWindows(t, x, y)) {
    const { x: wx, y: wy, w: ww, h: wh } = win;
    // Shutters in the same green as the doors.
    for (const s of [wx - t * 0.29, wx + ww + t * 0.07]) {
      g.fillStyle = 'rgba(70,50,34,0.32)';
      g.fillRect(s + t * 0.03, wy + t * 0.03, t * 0.22, wh);
      g.fillStyle = '#4e6e5c';
      g.fillRect(s, wy - t * 0.02, t * 0.22, wh + t * 0.04);
      g.fillStyle = 'rgba(20,38,30,0.4)';
      for (let k = 0; k < 9; k++) g.fillRect(s + t * 0.035, wy + t * 0.05 + k * wh * 0.105, t * 0.15, Math.max(1, t * 0.02));
    }
    const pane = g.createLinearGradient(wx, wy, wx + ww, wy + wh);
    pane.addColorStop(0, '#d3e6e6');
    pane.addColorStop(0.42, '#7e9fa4');
    pane.addColorStop(1, '#3c5458');
    g.fillStyle = pane;
    g.fillRect(wx, wy, ww, wh);
    curtains(g, wx, wy, ww, wh, 'rgba(250,240,216,0.82)');
    g.fillStyle = 'rgba(248,254,252,0.4)';
    g.beginPath();
    g.moveTo(wx + ww * 0.5, wy);
    g.lineTo(wx + ww * 0.78, wy);
    g.lineTo(wx + ww * 0.4, wy + wh);
    g.lineTo(wx + ww * 0.12, wy + wh);
    g.fill();
    windowBars(g, wx, wy, ww, wh, t);
    // Geraniums.
    g.fillStyle = 'rgba(70,50,34,0.35)';
    g.fillRect(wx - t * 0.04, wy + wh + t * 0.18, ww + t * 0.12, t * 0.08);
    g.fillStyle = '#8c6240';
    g.fillRect(wx - t * 0.07, wy + wh + t * 0.05, ww + t * 0.14, t * 0.15);
    g.fillStyle = '#b58656';
    g.fillRect(wx - t * 0.07, wy + wh + t * 0.05, ww + t * 0.14, t * 0.03);
    for (let i = 0; i < 26; i++) {
      const px = wx + hash(i + wx) * ww;
      const py = wy + wh + t * (0.07 - hash(i * 2 + 1) * 0.17);
      g.fillStyle = `hsl(${100 + hash(i) * 20} 36% ${26 + hash(i + 3) * 20}%)`;
      g.beginPath();
      g.ellipse(px, py, t * 0.05, t * 0.036, hash(i + 7) * 3, 0, Math.PI * 2);
      g.fill();
      if (i % 3 === 0) {
        g.fillStyle = i % 2 ? '#c8432f' : '#e2694a';
        for (let k = 0; k < 4; k++) {
          g.beginPath();
          g.arc(px + (k % 2) * t * 0.03 - t * 0.015, py - t * 0.05 + Math.floor(k / 2) * t * 0.026, t * 0.021, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
  }

  // ---------------------------------------------------------------- doors
  const bx = x + (HOUSE_BACK_DOOR.x - H.x) * t;
  const by = y + (HOUSE_BACK_DOOR.y - H.y) * t;
  g.fillStyle = '#3f5a4c';
  g.fillRect(bx + t * 0.08, by + t * 0.82, t * 0.84, t * 0.42);
  g.fillStyle = 'rgba(255,230,170,0.5)';
  g.fillRect(bx + t * 0.3, by + t * 0.88, t * 0.4, t * 0.16);
  g.fillStyle = '#d8b24a';
  g.beginPath();
  g.arc(bx + t * 0.8, by + t * 1.1, t * 0.035, 0, Math.PI * 2);
  g.fill();

  const dx = x + (HOUSE_DOOR.x - H.x) * t;
  const dTop = bottom - t * 1.24;
  g.fillStyle = '#fbf6e8';
  g.fillRect(dx + t * 0.02, dTop - t * 0.1, t * 0.96, t * 1.34);
  g.fillStyle = 'rgba(70,50,34,0.4)';
  g.fillRect(dx + t * 0.98, dTop, t * 0.05, t * 1.22);
  const leaf = g.createLinearGradient(dx, 0, dx + t, 0);
  leaf.addColorStop(0, '#55796a');
  leaf.addColorStop(1, '#34503f');
  g.fillStyle = leaf;
  g.fillRect(dx + t * 0.12, dTop, t * 0.76, t * 1.22);
  g.strokeStyle = 'rgba(18,36,28,0.55)';
  g.lineWidth = Math.max(1, t * 0.022);
  for (const k of [0, 1]) g.strokeRect(dx + t * (0.2 + k * 0.33), dTop + t * 0.62, t * 0.27, t * 0.48);
  g.fillStyle = '#e8d59c';
  g.fillRect(dx + t * 0.22, dTop + t * 0.12, t * 0.56, t * 0.36);
  g.strokeStyle = '#34503f';
  g.lineWidth = Math.max(1, t * 0.03);
  g.beginPath();
  g.moveTo(dx + t * 0.5, dTop + t * 0.12);
  g.lineTo(dx + t * 0.5, dTop + t * 0.48);
  g.stroke();
  g.fillStyle = '#e0bb58';
  g.beginPath();
  g.arc(dx + t * 0.79, dTop + t * 0.66, t * 0.04, 0, Math.PI * 2);
  g.fill();
  // Porch roof and its lamp.
  g.fillStyle = 'rgba(42,28,24,0.32)';
  g.fillRect(dx - t * 0.1, dTop - t * 0.04, t * 1.2, t * 0.24);
  g.fillStyle = '#5b4640';
  g.beginPath();
  g.moveTo(dx - t * 0.04, dTop - t * 0.4);
  g.lineTo(dx + t * 1.04, dTop - t * 0.4);
  g.lineTo(dx + t * 1.24, dTop - t * 0.12);
  g.lineTo(dx - t * 0.24, dTop - t * 0.12);
  g.fill();
  g.fillStyle = 'rgba(255,226,196,0.16)';
  g.fillRect(dx - t * 0.06, dTop - t * 0.37, t * 1.12, t * 0.06);
  g.fillStyle = '#fbf6e8';
  g.fillRect(dx - t * 0.24, dTop - t * 0.13, t * 1.48, t * 0.07);
  g.fillStyle = '#2f3a34';
  g.fillRect(dx + t * 1.05, dTop + t * 0.14, t * 0.1, t * 0.04);
  g.fillStyle = '#d9c591';
  g.fillRect(dx + t * 1.06, dTop + t * 0.18, t * 0.08, t * 0.13);
  g.fillStyle = '#2f3a34';
  g.fillRect(dx + t * 1.05, dTop + t * 0.31, t * 0.1, t * 0.03);
  step(g, dx - t * 0.16, bottom - t * 0.02, t * 1.32, t);
  // A border either side.
  for (let i = 0; i < 9; i++) {
    const px = x + t * (0.3 + i * 0.56);
    if (px > dx - t * 0.4 && px < dx + t * 1.4) continue;
    borderPlant(g, px, bottom + t * (0.1 + hash(i + 81) * 0.05), t, i + 40);
  }
}

function houseWindows(t: number, x: number, y: number) {
  const wy = y + H.h * t * EAVES + t * 0.72;
  return [x + t * 0.58, x + H.w * t - t * 1.38].map((wx) => ({ x: wx, y: wy, w: t * 0.8, h: t * 0.94 }));
}

function curtains(g: Ctx, x: number, y: number, w: number, h: number, c: string) {
  g.fillStyle = c;
  for (const s of [-1, 1]) {
    const ex = s < 0 ? x : x + w;
    g.beginPath();
    g.moveTo(ex, y);
    g.lineTo(x + w / 2 - s * -w * 0.06, y);
    g.quadraticCurveTo(ex - s * w * 0.34, y + h * 0.4, ex - s * w * 0.1, y + h * 0.66);
    g.lineTo(ex - s * w * 0.18, y + h);
    g.lineTo(ex, y + h);
    g.fill();
  }
}

function windowBars(g: Ctx, x: number, y: number, w: number, h: number, t: number) {
  g.strokeStyle = 'rgba(50,40,30,0.3)';
  g.lineWidth = Math.max(1, t * 0.09);
  g.strokeRect(x + t * 0.02, y + t * 0.02, w, h);
  g.strokeStyle = '#fffaee';
  g.lineWidth = Math.max(1, t * 0.06);
  g.strokeRect(x, y, w, h);
  g.lineWidth = Math.max(1, t * 0.035);
  g.beginPath();
  g.moveTo(x + w / 2, y);
  g.lineTo(x + w / 2, y + h);
  g.moveTo(x, y + h * 0.5);
  g.lineTo(x + w, y + h * 0.5);
  g.stroke();
}

/** Only what's lit from inside: the lamps through the greenhouse glass, with its plants dark against them, and the house's windows. */
function paintLit(g: Ctx, t: number, ox: number, oy: number) {
  const { x, w, ridge, wallTop, gy, footTop, bottom, doorX } = geometry(t, ox, oy);
  const byDoor = (px: number) => Math.abs(px - (doorX + t * 0.5)) < t * 0.62;
  // The roof only just catches it.
  const roof = g.createLinearGradient(0, ridge, 0, wallTop);
  roof.addColorStop(0, 'rgba(255,196,112,0.04)');
  roof.addColorStop(1, 'rgba(255,190,104,0.34)');
  g.fillStyle = roof;
  g.fillRect(x, ridge, w, wallTop - ridge);
  const glow = g.createLinearGradient(0, gy, 0, footTop);
  glow.addColorStop(0, 'rgba(255,206,122,0.94)');
  glow.addColorStop(0.5, 'rgba(244,170,84,0.9)');
  glow.addColorStop(1, 'rgba(176,102,48,0.86)');
  g.fillStyle = glow;
  g.fillRect(x, gy, w, footTop - gy);
  g.save();
  g.beginPath();
  g.rect(x, gy, w, footTop - gy);
  g.clip();
  for (let i = 0; i < 4; i++) {
    const lx = x + ((i + 0.5) / 4) * w;
    const ly = gy + t * 0.62;
    const c = g.createRadialGradient(lx, ly, 0, lx, ly, t * 1.7);
    c.addColorStop(0, 'rgba(255,246,206,0.95)');
    c.addColorStop(0.16, 'rgba(255,230,160,0.6)');
    c.addColorStop(1, 'rgba(255,210,130,0)');
    g.fillStyle = c;
    g.fillRect(lx - t * 1.7, gy, t * 3.4, footTop - gy);
  }
  g.restore();
  jungle(g, x, gy, w, footTop, t, ['rgba(150,92,34,0.4)', 'rgba(70,58,26,0.72)', 'rgba(44,44,24,0.86)'], byDoor);
  shelfPots(g, x, gy + (footTop - gy) * 0.66, w, t, byDoor, 0.55);
  // The bars stay dark against the light.
  g.fillStyle = '#46382a';
  for (let i = 0; i <= F.w; i++) g.fillRect(x + i * t - t * 0.03, gy, t * 0.06, footTop - gy);
  g.fillRect(x, gy + (footTop - gy) * 0.3 - t * 0.03, w, t * 0.06);
  // Garden door.
  const dx = doorX + t * 0.1;
  const dTop = bottom - t * 1.36;
  g.clearRect(dx - t * 0.2, dTop - t * 0.4, t * 1.2, bottom - dTop + t * 0.4);
  g.fillStyle = 'rgba(255,214,136,0.95)';
  for (const [a, b] of [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ])
    g.fillRect(dx + a * t * 0.42, dTop + b * t * 0.41, t * 0.38, t * 0.37);
  // The house.
  const hx = ox + (H.x - F.x) * t;
  for (const { x: wx, y: wy, w: ww, h: wh } of houseWindows(t, hx, oy)) {
    const c = g.createRadialGradient(wx + ww * 0.5, wy + wh * 0.4, 0, wx + ww * 0.5, wy + wh * 0.4, ww);
    c.addColorStop(0, '#ffe9b0');
    c.addColorStop(1, '#eda551');
    g.fillStyle = c;
    g.fillRect(wx, wy, ww, wh);
    curtains(g, wx, wy, ww, wh, 'rgba(226,132,66,0.75)');
    g.fillStyle = '#6a5138';
    g.fillRect(wx + ww / 2 - t * 0.018, wy, t * 0.036, wh);
    g.fillRect(wx, wy + wh * 0.5 - t * 0.018, ww, t * 0.036);
  }
  const hdx = hx + (HOUSE_DOOR.x - H.x) * t;
  const hTop = bottom - t * 1.24;
  g.fillStyle = '#ffd98c';
  g.fillRect(hdx + t * 0.22, hTop + t * 0.12, t * 0.26, t * 0.36);
  g.fillRect(hdx + t * 0.52, hTop + t * 0.12, t * 0.26, t * 0.36);
  g.fillStyle = '#fff2c4';
  g.fillRect(hdx + t * 1.06, hTop + t * 0.18, t * 0.08, t * 0.13);
}

/** Paints the two pictures when the view's scale changes, and lays them down. */
export class HomeExterior {
  private pictures: Partial<Record<'day' | 'lit', { px: number; canvas: HTMLCanvasElement }>> = {};

  private picture(which: 'day' | 'lit', px: number): HTMLCanvasElement | null {
    const hit = this.pictures[which];
    if (hit && hit.px === px) return hit.canvas;
    if (typeof document === 'undefined') return null;
    const canvas = hit?.canvas ?? document.createElement('canvas');
    canvas.width = Math.ceil(BOX.w * px);
    canvas.height = Math.ceil(BOX.h * px);
    const g = canvas.getContext('2d');
    if (!g) return null;
    (which === 'day' ? paintHome : paintLit)(g, px, M.left * px, M.top * px);
    this.pictures[which] = { px, canvas };
    return canvas;
  }

  /** Lays one of the pictures over the scene; `lit` belongs on top of the night. */
  draw(ctx: Ctx, camera: Camera, dpr: number, which: 'day' | 'lit', alpha = 1) {
    if (alpha <= 0.01) return;
    const tile = TILE_SIZE * camera.zoom;
    const at = camera.worldToScreen(BOX.x * TILE_SIZE, BOX.y * TILE_SIZE);
    if (at.x > camera.viewW || at.y > camera.viewH || at.x + BOX.w * tile < 0 || at.y + BOX.h * tile < 0) return;
    // In eighths of a tile's pixels, so a pinch doesn't repaint it at every step.
    const px = Math.max(24, Math.min(MAX_PX, Math.ceil((tile * dpr) / 16) * 16));
    const canvas = this.picture(which, px);
    if (!canvas) return;
    const was = ctx.globalAlpha;
    ctx.globalAlpha = was * alpha;
    ctx.drawImage(canvas, at.x, at.y, BOX.w * tile, BOX.h * tile);
    ctx.globalAlpha = was;
  }

  /** Smoke from the chimney of an evening. */
  drawSmoke(ctx: Ctx, camera: Camera, now: number, amount: number) {
    if (amount <= 0.02) return;
    const tile = TILE_SIZE * camera.zoom;
    const s = camera.worldToScreen((H.x + H.w * 0.75 + 0.22) * TILE_SIZE, (H.y - 0.5) * TILE_SIZE);
    if (s.x < -tile * 3 || s.x > camera.viewW + tile || s.y < -tile || s.y > camera.viewH + tile * 4) return;
    const t = now * 0.00016;
    for (let i = 0; i < 9; i++) {
      const k = (t + i / 9) % 1;
      ctx.fillStyle = `rgba(228,226,220,${0.24 * amount * Math.sin(Math.min(1, k * 6) * Math.PI * 0.5) * (1 - k)})`;
      ctx.beginPath();
      ctx.arc(s.x + tile * (k * k * 1.5 + Math.sin(k * 5 + now * 0.0004 + i) * 0.12 * k), s.y - k * tile * 2, tile * (0.09 + k * 0.34), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
