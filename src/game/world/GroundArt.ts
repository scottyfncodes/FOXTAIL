import type { ZoneId } from '../types';
import { zoneAt, isWater, CREEK_BAND, TILE_SIZE } from '../data/worldMap';
import type { Camera } from '../engine/Camera';

/**
 * The lie of the land. Regions meet along a wandering line, never a ruled
 * one; the turf has sunlit rises and cool hollows; bedrock shows through
 * the rocky clearing and fallen leaves gather under the trees. All of it
 * goes into the ground layer, so none of it costs a frame anything.
 */

type Ctx = CanvasRenderingContext2D;
type Bounds = { minX: number; maxX: number; minY: number; maxY: number };

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** The region a tile looks like it belongs to. The game's own borders stay where they are; only the paint wanders over them. */
export function lookZoneAt(x: number, y: number): ZoneId {
  const here = zoneAt(x, y);
  if (here === 'greenhouse' || isWater(x, y)) return here;
  const wx = 1.7 * Math.sin(y * 0.41 + 1.3) + 1.1 * Math.sin(y * 1.13 + x * 0.2) + (hash2(x, y) - 0.5) * 1.1;
  const wy = 1.7 * Math.sin(x * 0.37 + 0.4) + 1.1 * Math.sin(x * 0.97 + y * 0.25) + (hash2(y, x) - 0.5) * 1.1;
  // The creek's strip is narrow: its edges wander less, and it never loses its banks.
  if (x >= CREEK_BAND.x - 3 && x < CREEK_BAND.x + CREEK_BAND.w + 3) {
    const near = zoneAt(Math.round(x + wx * 0.45), y);
    return near === 'greenhouse' ? here : near;
  }
  const there = zoneAt(Math.round(x + wx), Math.round(y + wy));
  return there === 'greenhouse' || there === 'creek' ? here : there;
}

/** Rises and hollows: how lit this bit of ground is, −1 to 1. */
export function relief(x: number, y: number): number {
  const a = Math.sin(x * 0.29 + Math.sin(y * 0.21) * 1.7) * Math.cos(y * 0.33 - Math.sin(x * 0.17) * 1.3);
  const b = Math.sin(x * 0.71 + y * 0.43) * Math.sin(y * 0.63 - x * 0.31);
  return a * 0.68 + b * 0.32;
}

/** Slabs of bedrock in the rocky clearing, and drifts of leaves under the trees. Goes over the soil and under the growth. */
export function paintGroundFeatures(ctx: Ctx, camera: Camera, b: Bounds) {
  const tile = TILE_SIZE * camera.zoom;
  for (let ty = b.minY - 1; ty <= b.maxY + 1; ty++) {
    for (let tx = b.minX - 1; tx <= b.maxX + 1; tx++) {
      const h = hash2(tx * 5.3, ty * 3.9);
      if (h > 0.13) continue;
      const zone = lookZoneAt(tx, ty);
      const s = camera.worldToScreen((tx + 0.5) * TILE_SIZE, (ty + 0.5) * TILE_SIZE);
      const u = hash2(tx, ty * 1.7);
      if (zone === 'rockyClearing') {
        // A low shelf of stone: an uneven outline, a lit upper lip, a dark lower one.
        const rx = tile * (0.5 + u * 0.8);
        const ry = rx * (0.4 + hash2(ty, tx) * 0.16);
        const n = 9;
        const pts = Array.from({ length: n }, (_, i) => {
          const a = (i / n) * Math.PI * 2;
          const k = 0.76 + 0.34 * hash2(tx + i, ty - i * 2);
          return [s.x + Math.cos(a) * rx * k, s.y + Math.sin(a) * ry * k];
        });
        const trace = (dy: number) => {
          ctx.beginPath();
          pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1] + dy) : ctx.moveTo(p[0], p[1] + dy)));
          ctx.closePath();
        };
        ctx.lineJoin = 'round';
        trace(tile * 0.07);
        ctx.fillStyle = 'rgba(52,40,26,0.55)';
        ctx.fill();
        trace(0);
        const g = ctx.createLinearGradient(s.x - rx, s.y - ry, s.x + rx * 0.6, s.y + ry);
        g.addColorStop(0, '#c2b391');
        g.addColorStop(0.5, '#a4957a');
        g.addColorStop(1, '#857861');
        ctx.fillStyle = g;
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.lineWidth = Math.max(1, tile * 0.04);
        trace(tile * 0.018);
        ctx.strokeStyle = 'rgba(246,234,204,0.5)';
        ctx.stroke();
        ctx.strokeStyle = 'rgba(64,50,34,0.42)';
        ctx.lineWidth = Math.max(0.7, tile * 0.016);
        ctx.beginPath();
        for (let k = 0; k < 3; k++) {
          const x0 = s.x + (hash2(k, tx) - 0.6) * rx * 1.4;
          ctx.moveTo(x0, s.y - ry);
          ctx.lineTo(x0 + rx * 0.25, s.y + (hash2(tx, k) - 0.5) * ry);
          ctx.lineTo(x0 + rx * (0.1 + 0.4 * u), s.y + ry);
        }
        ctx.stroke();
        ctx.restore();
      } else if (zone === 'woodland' && h < 0.09) {
        for (let k = 0; k < 16; k++) {
          const a = hash2(k, tx * 2.1) * Math.PI * 2;
          const d = Math.sqrt(hash2(ty, k * 1.3)) * tile * (0.35 + u * 0.4);
          ctx.fillStyle = ['rgba(150,104,54,0.62)', 'rgba(118,78,44,0.6)', 'rgba(176,134,70,0.55)'][k % 3];
          ctx.beginPath();
          ctx.ellipse(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d * 0.62, tile * 0.05, tile * 0.026, a * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
}

/** Bare, trodden earth in front of a doorstep. */
export function paintTroddenGround(ctx: Ctx, camera: Camera, x: number, y: number, rx: number, ry: number) {
  const tile = TILE_SIZE * camera.zoom;
  const s = camera.worldToScreen(x * TILE_SIZE, y * TILE_SIZE);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx * tile);
  g.addColorStop(0, 'rgba(150,124,82,0.78)');
  g.addColorStop(0.55, 'rgba(142,122,76,0.42)');
  g.addColorStop(1, 'rgba(130,120,70,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-rx * tile, -rx * tile, rx * tile * 2, rx * tile * 2);
  ctx.restore();
}

/** A soft pool of shade, for the foot of a wall. */
export function paintContactShade(ctx: Ctx, x: number, y: number, w: number, h: number, alpha: number) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, `rgba(14,26,20,${alpha})`);
  g.addColorStop(0.4, `rgba(14,26,20,${alpha * 0.45})`);
  g.addColorStop(1, 'rgba(14,26,20,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}
