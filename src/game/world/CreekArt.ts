import { Camera } from '../engine/Camera';
import { BRIDGES, CREEK_WATER, TILE_SIZE, type Rect } from '../data/worldMap';
import type { Sun } from './SceneryArt';

/**
 * The creek: a wandering shoreline with a wet lip of earth, water that
 * deepens from olive shallows to a dark middle over stones and trailing
 * weed, and light that slides downstream across it. The bed and banks are
 * painted once into the ground layer; only the moving light is drawn live.
 */

type Ctx = CanvasRenderingContext2D;
type Bounds = { minX: number; maxX: number; minY: number; maxY: number };

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Where the water meets the bank on either side at this height, in tiles. Never far from the tile line the game itself goes by. */
export function shoreX(side: -1 | 1, y: number): number {
  const k = side < 0 ? 0 : 9.7;
  const w = 0.15 * Math.sin(y * 0.83 + k) + 0.09 * Math.sin(y * 2.07 + k * 2.3) + 0.04 * Math.sin(y * 4.9 + k);
  return side < 0 ? CREEK_WATER.x - 0.08 + w : CREEK_WATER.x + CREEK_WATER.w + 0.08 + w;
}

const inCreek = (b: Bounds) => b.maxX >= CREEK_WATER.x - 1 && b.minX <= CREEK_WATER.x + CREEK_WATER.w + 1;

/** One bank from top to bottom as a run of points, pushed out by `grow` tiles. */
function traceBank(p: Path2D | Ctx, camera: Camera, side: -1 | 1, y0: number, y1: number, grow: number, start: boolean, reverse = false) {
  const step = 0.25;
  const n = Math.round((y1 - y0) / step);
  for (let i = 0; i <= n; i++) {
    const y = reverse ? y1 - i * step : y0 + i * step;
    const s = camera.worldToScreen((shoreX(side, y) + side * grow) * TILE_SIZE, y * TILE_SIZE);
    if (start && i === 0) p.moveTo(s.x, s.y);
    else p.lineTo(s.x, s.y);
  }
}

function channel(camera: Camera, b: Bounds, grow: number): Path2D {
  const p = new Path2D();
  traceBank(p, camera, -1, b.minY - 1, b.maxY + 2, grow, true);
  traceBank(p, camera, 1, b.minY - 1, b.maxY + 2, grow, false, true);
  p.closePath();
  return p;
}

/** Banks, water and bed, into the ground layer. */
export function paintCreekBed(ctx: Ctx, camera: Camera, b: Bounds) {
  if (!inCreek(b)) return;
  const tile = TILE_SIZE * camera.zoom;
  // The bank steps down to the water: turf, then bare earth, then wet silt.
  for (const [grow, color] of [
    [0.62, 'rgba(62,60,32,0.3)'],
    [0.42, 'rgba(116,96,62,0.75)'],
    [0.22, 'rgba(78,62,42,0.95)'],
    [0.09, 'rgba(44,42,34,0.95)'],
  ] as const) {
    ctx.fillStyle = color;
    ctx.fill(channel(camera, b, grow));
  }
  const l = camera.worldToScreen((CREEK_WATER.x - 0.2) * TILE_SIZE, 0).x;
  const r = camera.worldToScreen((CREEK_WATER.x + CREEK_WATER.w + 0.2) * TILE_SIZE, 0).x;
  const depth = ctx.createLinearGradient(l, 0, r, 0);
  // The west bank stands between the water and the sun, so that side is in shade.
  depth.addColorStop(0, '#4c6750');
  depth.addColorStop(0.1, '#3a6a62');
  depth.addColorStop(0.3, '#235661');
  depth.addColorStop(0.55, '#1f5663');
  depth.addColorStop(0.8, '#357c80');
  depth.addColorStop(0.93, '#6a9c88');
  depth.addColorStop(1, '#93a883');
  ctx.save();
  const water = channel(camera, b, 0);
  ctx.fillStyle = depth;
  ctx.fill(water);
  ctx.clip(water);
  for (let ty = Math.floor(b.minY) - 1; ty <= b.maxY + 1; ty++) {
    // Broad pools of deeper and shallower water.
    const pool = Math.sin(ty * 0.55) * 0.5 + 0.5;
    const pc = camera.worldToScreen((CREEK_WATER.x + 1.2 + hash2(ty, 3) * 1.6) * TILE_SIZE, (ty + 0.5) * TILE_SIZE);
    const pg = ctx.createRadialGradient(pc.x, pc.y, 0, pc.x, pc.y, tile * 1.7);
    pg.addColorStop(0, pool > 0.5 ? 'rgba(12,44,58,0.34)' : 'rgba(92,150,136,0.2)');
    pg.addColorStop(1, 'rgba(12,44,58,0)');
    ctx.fillStyle = pg;
    ctx.fillRect(pc.x - tile * 1.7, pc.y - tile * 1.7, tile * 3.4, tile * 3.4);
    // Stones on the bed, thickest in the shallows, their tops paler.
    for (let i = 0; i < 9; i++) {
      const u = hash2(ty * 3.1 + i, i * 7.7);
      const edge = Math.pow(u, 2.1) * 1.5;
      const west = hash2(i, ty * 1.9) < 0.45;
      const x = west ? shoreX(-1, ty) + edge : shoreX(1, ty) - edge;
      const s = camera.worldToScreen(x * TILE_SIZE, (ty + hash2(ty, i * 2.3)) * TILE_SIZE);
      const rr = tile * (0.05 + 0.12 * hash2(i * 1.7, ty + 5));
      const seen = 0.62 - edge * 0.32;
      if (seen <= 0.05) continue;
      ctx.fillStyle = `rgba(20,42,42,${seen * 0.6})`;
      ctx.beginPath();
      ctx.ellipse(s.x + rr * 0.15, s.y + rr * 0.25, rr * 1.05, rr * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = i % 3 ? `rgba(132,142,116,${seen})` : `rgba(158,140,108,${seen})`;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, rr, rr * 0.66, hash2(i, 4) - 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(214,216,184,${seen * 0.4})`;
      ctx.beginPath();
      ctx.ellipse(s.x - rr * 0.25, s.y - rr * 0.2, rr * 0.5, rr * 0.25, -0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Water-crowfoot trailing the way the current runs.
    if (hash2(ty, 11) < 0.42) {
      const x = CREEK_WATER.x + 0.7 + hash2(ty, 12) * 2.6;
      ctx.lineCap = 'round';
      for (let k = 0; k < 7; k++) {
        const s = camera.worldToScreen((x + (k - 3) * 0.05) * TILE_SIZE, ty * TILE_SIZE);
        const len = tile * (0.7 + hash2(k, ty) * 0.9);
        const sway = (hash2(ty, k) - 0.5) * tile * 0.35;
        ctx.strokeStyle = k % 2 ? 'rgba(56,104,66,0.42)' : 'rgba(22,62,54,0.5)';
        ctx.lineWidth = Math.max(1, tile * 0.035);
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.bezierCurveTo(s.x + sway, s.y + len * 0.35, s.x - sway, s.y + len * 0.7, s.x + sway * 0.6, s.y + len);
        ctx.stroke();
      }
      ctx.lineCap = 'butt';
    }
  }
  // The west bank's own shadow on the water beside it.
  const lip = new Path2D();
  traceBank(lip, camera, -1, b.minY - 1, b.maxY + 2, 0, true);
  ctx.strokeStyle = 'rgba(10,30,32,0.2)';
  for (const w of [0.7, 0.44, 0.2]) {
    ctx.lineWidth = tile * w;
    ctx.stroke(lip);
  }
  ctx.restore();
}

/** A few stones half out of the water along each bank, over the grass that leans across it. */
export function paintBankStones(ctx: Ctx, camera: Camera, b: Bounds) {
  if (!inCreek(b)) return;
  const tile = TILE_SIZE * camera.zoom;
  for (let ty = Math.floor(b.minY) - 1; ty <= b.maxY + 1; ty++) {
    if (BRIDGES.some((r) => ty >= r.y - 1 && ty <= r.y + r.h)) continue;
    for (const side of [-1, 1] as const) {
      if (hash2(ty * 1.3, side * 7) > 0.5) continue;
      const n = 1 + Math.floor(hash2(ty, side) * 3);
      for (let i = 0; i < n; i++) {
        const y = ty + hash2(ty + i, side * 3) * 0.8;
        const s = camera.worldToScreen((shoreX(side, y) - side * (0.02 + hash2(i, ty) * 0.16)) * TILE_SIZE, y * TILE_SIZE);
        const r = tile * (0.07 + 0.11 * hash2(ty * 2 + i, side + 5));
        ctx.fillStyle = 'rgba(12,28,28,0.45)';
        ctx.beginPath();
        ctx.ellipse(s.x + r * 0.3, s.y + r * 0.35, r * 1.15, r * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = i % 2 ? '#7a7566' : '#8b8371';
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, r, r * 0.74, side * 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(222,214,188,0.6)';
        ctx.beginPath();
        ctx.ellipse(s.x - r * 0.22, s.y - r * 0.28, r * 0.6, r * 0.3, -0.2, 0, Math.PI * 2);
        ctx.fill();
        if (hash2(i * 3, ty) < 0.4) {
          ctx.fillStyle = 'rgba(98,128,58,0.75)';
          ctx.beginPath();
          ctx.ellipse(s.x + r * 0.2, s.y - r * 0.2, r * 0.55, r * 0.26, 0.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
}

/** The light on the water, moving: ripples sliding downstream and a bright broken line where it laps the bank. */
export function drawCreekSurface(ctx: Ctx, camera: Camera, b: Bounds, now: number, rain: number, wind = 1) {
  if (!inCreek(b)) return;
  const tile = TILE_SIZE * camera.zoom;
  const span = b.maxY - b.minY + 4;
  // The water runs under the bridges, not over them.
  ctx.save();
  const open = new Path2D();
  open.rect(0, 0, camera.viewW, camera.viewH);
  for (const r of BRIDGES) {
    const d = deckBox(camera, r);
    open.rect(d.x, d.y - tile * 0.04, d.w, d.h + tile * 0.16);
  }
  ctx.clip(open, 'evenodd');
  const bright = new Path2D();
  const soft = new Path2D();
  const deep = new Path2D();
  const lens = (p: Path2D, x: number, y: number, w: number, h: number) => {
    p.moveTo(x - w, y);
    p.quadraticCurveTo(x, y - h, x + w, y);
    p.quadraticCurveTo(x, y + h * 0.25, x - w, y);
  };
  // Ripples belong to places in the creek, so they stay put as the view moves and drift only with the current.
  const flow = now * 0.00034 * wind;
  const first = Math.floor(b.minY - 2 - flow);
  for (let row = first; row < first + span + 1; row++) {
    for (let i = 0; i < 4; i++) {
      const h1 = hash2(row * 1.7, i * 9.1);
      const h2 = hash2(i * 3.3, row * 2.9);
      const y = row + h2 + flow;
      const mid = 1 - Math.abs(h1 - 0.5) * 2;
      const x = CREEK_WATER.x + 0.35 + h1 * (CREEK_WATER.w - 0.7) + Math.sin(now * 0.0005 + row * 1.3 + i) * 0.08;
      const s = camera.worldToScreen(x * TILE_SIZE, y * TILE_SIZE);
      const beat = 0.5 + 0.5 * Math.sin(now * 0.0016 + row * 2.1 + i * 1.7);
      const w = tile * (0.12 + 0.3 * h2) * (0.55 + 0.45 * beat);
      lens(i === 0 ? bright : i < 3 ? soft : deep, s.x, s.y, w * (0.7 + mid * 0.5), tile * (0.03 + 0.03 * beat));
    }
  }
  ctx.fillStyle = 'rgba(10,46,58,0.24)';
  ctx.fill(deep);
  ctx.fillStyle = 'rgba(150,206,198,0.2)';
  ctx.fill(soft);
  ctx.fillStyle = 'rgba(236,250,240,0.5)';
  ctx.fill(bright);
  // Lapping.
  ctx.save();
  ctx.lineCap = 'round';
  for (const side of [-1, 1] as const) {
    const edge = new Path2D();
    traceBank(edge, camera, side, Math.floor(b.minY) - 1, b.maxY + 2, -0.05 - 0.02 * Math.sin(now * 0.0013), true);
    // The dash is counted from a fixed point in the world, so it doesn't swim as the bank scrolls past.
    const from = (Math.floor(b.minY) - 1) * tile * 1.02;
    ctx.setLineDash([tile * 0.5, tile * 0.24, tile * 0.16, tile * 0.42]);
    ctx.lineDashOffset = (from - now * 0.0002 * tile) % (tile * 1.32);
    ctx.lineWidth = Math.max(1, tile * 0.034);
    ctx.strokeStyle = side < 0 ? 'rgba(196,226,214,0.36)' : 'rgba(244,250,236,0.66)';
    ctx.stroke(edge);
  }
  ctx.restore();
  // Rain dimples it all over.
  if (rain > 0.05) {
    ctx.strokeStyle = `rgba(222,240,240,${0.42 * rain})`;
    ctx.lineWidth = Math.max(0.8, tile * 0.016);
    for (let ty = Math.floor(b.minY); ty <= b.maxY; ty++) {
      for (let i = 0; i < 4; i++) {
        const t = (now * 0.0012 + hash2(ty, i * 5)) % 1;
        const cyc = Math.floor(now * 0.0012 + hash2(ty, i * 5));
        const s = camera.worldToScreen((CREEK_WATER.x + 0.2 + hash2(ty + cyc * 0.13, i) * 3.6) * TILE_SIZE, (ty + hash2(i, ty + cyc * 0.37)) * TILE_SIZE);
        ctx.globalAlpha = 1 - t;
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, tile * 0.16 * t + 0.5, tile * 0.08 * t + 0.3, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/** After dark the moon picks out a few of the same ripples. Drawn over the night, so they shine. */
export function drawCreekMoonlight(ctx: Ctx, camera: Camera, b: Bounds, now: number, darkness: number) {
  if (darkness < 0.35 || !inCreek(b)) return;
  const tile = TILE_SIZE * camera.zoom;
  const p = new Path2D();
  const flow = now * 0.00034;
  const first = Math.floor(b.minY - 2 - flow);
  for (let row = first; row < first + (b.maxY - b.minY) + 5; row++) {
    for (let i = 0; i < 3; i++) {
      const x = CREEK_WATER.x + 1.7 + hash2(row, i * 4.1) * 1.5 + Math.sin(row * 0.8) * 0.3;
      const s = camera.worldToScreen(x * TILE_SIZE, (row + hash2(i, row) + flow) * TILE_SIZE);
      const beat = Math.max(0, Math.sin(now * 0.0019 + row * 2.3 + i * 2));
      const w = tile * (0.06 + 0.2 * beat);
      p.moveTo(s.x - w, s.y);
      p.quadraticCurveTo(s.x, s.y - tile * 0.03, s.x + w, s.y);
      p.quadraticCurveTo(s.x, s.y + tile * 0.012, s.x - w, s.y);
    }
  }
  ctx.fillStyle = `rgba(190,214,240,${0.5 * (darkness - 0.35)})`;
  ctx.fill(p);
}

// ------------------------------------------------------------------ bridges

const DECK_OVER = 0.55;

function deckBox(camera: Camera, r: Rect) {
  const tile = TILE_SIZE * camera.zoom;
  const tl = camera.worldToScreen((r.x - DECK_OVER) * TILE_SIZE, r.y * TILE_SIZE);
  return { x: tl.x, y: tl.y, w: (r.w + DECK_OVER * 2) * tile, h: r.h * tile, tile };
}

/** A plank footbridge's deck, into the ground layer: weathered boards on two long beams, worn pale down the middle. */
export function paintBridgeDecks(ctx: Ctx, camera: Camera, b: Bounds) {
  for (const r of BRIDGES) {
    if (r.x > b.maxX + 2 || r.x + r.w < b.minX - 2 || r.y > b.maxY + 2 || r.y + r.h < b.minY - 2) continue;
    const { x, y, w, h, tile } = deckBox(camera, r);
    // Its shadow lies on the water downstream.
    ctx.save();
    ctx.clip(channel(camera, b, 0));
    const sh = ctx.createLinearGradient(0, y + h, 0, y + h + tile * 0.9);
    sh.addColorStop(0, 'rgba(6,24,28,0.72)');
    sh.addColorStop(1, 'rgba(6,24,28,0)');
    ctx.fillStyle = sh;
    ctx.fillRect(x, y + h, w, tile * 0.9);
    ctx.restore();
    // The near beam, under the board ends.
    ctx.fillStyle = '#3b2a1c';
    ctx.fillRect(x + tile * 0.1, y + h - tile * 0.02, w - tile * 0.2, tile * 0.18);
    const n = Math.round(w / (tile * 0.27));
    const bw = w / n;
    for (let i = 0; i < n; i++) {
      const v = hash2(i * 2.7, r.y);
      const bx = x + i * bw;
      const over = (hash2(i, r.y + 3) - 0.5) * tile * 0.09;
      const l = 38 + v * 13;
      ctx.fillStyle = `hsl(${29 + v * 7} ${23 + hash2(i, 9) * 9}% ${l}%)`;
      ctx.fillRect(bx, y - tile * 0.04 + over, bw - Math.max(1, tile * 0.022), h + tile * 0.09);
      // Grain, a lit left edge, and the board's end.
      ctx.fillStyle = 'rgba(255,238,204,0.17)';
      ctx.fillRect(bx, y - tile * 0.04 + over, Math.max(1, tile * 0.025), h + tile * 0.09);
      ctx.strokeStyle = 'rgba(46,30,18,0.28)';
      ctx.lineWidth = Math.max(0.6, tile * 0.011);
      ctx.beginPath();
      for (let k = 0; k < 3; k++) {
        const gx = bx + bw * (0.2 + 0.6 * hash2(i + k * 5, 2));
        const gy = y + h * hash2(k, i) * 0.6;
        ctx.moveTo(gx, gy);
        ctx.quadraticCurveTo(gx + bw * 0.16, gy + h * 0.16, gx, gy + h * 0.34);
      }
      ctx.stroke();
      ctx.fillStyle = 'rgba(28,18,12,0.7)';
      for (const ny of [0.1, 0.88]) {
        ctx.beginPath();
        ctx.arc(bx + bw * 0.45, y + h * ny, Math.max(0.7, tile * 0.016), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = `hsl(28 26% ${l * 0.52}%)`;
      ctx.fillRect(bx, y + h + tile * 0.05 + over, bw - Math.max(1, tile * 0.022), tile * 0.06);
    }
    const worn = ctx.createLinearGradient(0, y, 0, y + h);
    worn.addColorStop(0, 'rgba(30,20,14,0.36)');
    worn.addColorStop(0.24, 'rgba(236,214,176,0.03)');
    worn.addColorStop(0.55, 'rgba(236,214,176,0.24)');
    worn.addColorStop(0.86, 'rgba(236,214,176,0.03)');
    worn.addColorStop(1, 'rgba(30,20,14,0.16)');
    ctx.fillStyle = worn;
    ctx.fillRect(x, y - tile * 0.02, w, h + tile * 0.06);
    // Moss in the corners, where nobody treads.
    for (let i = 0; i < 26; i++) {
      const u = hash2(i, r.y * 2);
      ctx.fillStyle = `hsla(${84 + u * 20} 34% ${28 + u * 14}% / 0.65)`;
      ctx.beginPath();
      ctx.ellipse(x + (i % 2 ? w * (0.86 + u * 0.13) : w * u * 0.14), y + h * (hash2(i, 5) < 0.5 ? 0.04 : 0.95), tile * (0.04 + u * 0.07), tile * 0.035, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** One side's handrail: round posts, two rails, a rope-worn top. `y` is the edge it stands on, in tiles. */
export function drawBridgeRail(ctx: Ctx, camera: Camera, r: Rect, near: boolean, sun: Sun) {
  const { x, w, tile } = deckBox(camera, r);
  const base = camera.worldToScreen(0, (near ? r.y + r.h + 0.04 : r.y + 0.02) * TILE_SIZE).y;
  const height = tile * 0.52;
  const posts = 5;
  const px = (i: number) => x + tile * 0.14 + (i / (posts - 1)) * (w - tile * 0.28);
  // A shallow arch to the rails, as if the whole bridge had a little spring in it.
  const arch = (u: number) => Math.sin(u * Math.PI) * tile * 0.07;
  if (!near) {
    ctx.strokeStyle = `rgba(18,16,18,${sun.alpha * 0.9})`;
    ctx.lineWidth = tile * 0.07;
    ctx.beginPath();
    ctx.moveTo(px(0) + height * sun.sx * 0.5, base + height * sun.sy);
    ctx.lineTo(px(posts - 1) + height * sun.sx * 0.5, base + height * sun.sy);
    ctx.stroke();
  }
  const rail = (up: number, th: number, a: string, b: string) => {
    for (const [dy, c, lw] of [
      [0, b, th],
      [-th * 0.24, a, th * 0.5],
    ] as const) {
      ctx.strokeStyle = c;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(px(0) - tile * 0.1, base - up + dy);
      ctx.quadraticCurveTo(x + w / 2, base - up - arch(0.5) * 2 + dy, px(posts - 1) + tile * 0.1, base - up + dy);
      ctx.stroke();
    }
  };
  rail(height * 0.48, tile * 0.05, '#8d6d4a', '#54402c');
  for (let i = 0; i < posts; i++) {
    const cx = px(i);
    const top = base - height - arch(i / (posts - 1)) - tile * 0.05;
    const pw = tile * 0.1;
    const g = ctx.createLinearGradient(cx - pw / 2, 0, cx + pw / 2, 0);
    g.addColorStop(0, '#a5825a');
    g.addColorStop(0.45, '#7d5f40');
    g.addColorStop(1, '#46331f');
    ctx.fillStyle = g;
    ctx.fillRect(cx - pw / 2, top, pw, base - top + (near ? tile * 0.12 : 0));
    ctx.fillStyle = '#c3a176';
    ctx.beginPath();
    ctx.ellipse(cx, top, pw / 2, pw * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  rail(height * 0.94, tile * 0.075, '#b8946a', '#5f482f');
}
