import type { FoxtailClump } from '../state';
import { risen, type RisingFoxtail } from '../systems/foxtail';
import { TILE_SIZE } from '../data/worldMap';
import type { Camera } from '../engine/Camera';

// Foxtail, as it stands in the valley: the grass from the title screen, in
// daylight. Each plume is a small copy of the fox's own tail, rust at the
// root and cream at the tip, so a line of it reads as where the fox went.

type Ctx = CanvasRenderingContext2D;

const VARIANTS = 7;
/** Sprite canvas, in tiles: wide enough for plumes bowing either way, and the tallest stem. */
const W = 1.7;
const H = 1.7;
/** Where the clump's foot sits in it. */
const FOOT_X = W / 2;
const FOOT_Y = H - 0.18;
/** Ellen brushing by bends it this far away, from this close. */
const BRUSH = 0.95;

const STALK = '#6f8440';
const STALK_SHADE = '#465f34';
const BLADES = ['#5d7d3a', '#7f9a49', '#4a6b35'];

function rng(seed: number): () => number {
  let s = seed * 9301 + 49297;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

/** Along the plume, 0 (root) … 1 (tip): the fox's tail, gone to seed. */
function tailColor(k: number, lit: boolean): string {
  const stops = lit
    ? [[0, 206, 146, 78], [0.55, 232, 190, 118], [0.86, 246, 224, 174], [1, 250, 238, 206]]
    : [[0, 140, 84, 44], [0.55, 184, 126, 66], [0.86, 216, 176, 116], [1, 230, 204, 156]];
  let i = 0;
  while (i < stops.length - 2 && k > stops[i + 1][0]) i++;
  const [a, b] = [stops[i], stops[i + 1]];
  const t = Math.min(1, Math.max(0, (k - a[0]) / (b[0] - a[0])));
  return `rgb(${[1, 2, 3].map((j) => Math.round(a[j] + (b[j] - a[j]) * t)).join(',')})`;
}

function blade(g: Ctx, x: number, y: number, len: number, dir: number, u: number, fill: string) {
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(x - 0.018 * u, y);
  g.quadraticCurveTo(x + dir * len * 0.3, y - len * 0.85, x + dir * len, y - len * 0.62);
  g.quadraticCurveTo(x + dir * len * 0.34, y - len * 0.6, x + 0.022 * u, y);
  g.fill();
}

/** One stem and its bowed plume; lengths in px (`u` is a tile). */
function stem(g: Ctx, x: number, y: number, tall: number, lean: number, u: number, rand: () => number) {
  const tip: [number, number] = [x + lean * tall, y - tall * (1 - Math.abs(lean) * 0.3)];
  const mid: [number, number] = [x + lean * tall * 0.12, y - tall * 0.78];
  const at = (t: number): [number, number] => {
    const a = 1 - t;
    return [a * a * x + 2 * a * t * mid[0] + t * t * tip[0], a * a * y + 2 * a * t * mid[1] + t * t * tip[1]];
  };
  g.lineCap = 'round';
  for (const [w, c, dx] of [[0.036, STALK_SHADE, 0.008], [0.022, STALK, -0.004]] as const) {
    g.strokeStyle = c;
    g.lineWidth = Math.max(0.8, w * u);
    g.beginPath();
    g.moveTo(x + dx * u, y);
    g.quadraticCurveTo(mid[0] + dx * u, mid[1], ...at(0.8));
    g.stroke();
  }
  const from = 0.58 + rand() * 0.06;
  const n = 48;
  // Grains first, packed close; then the long bristles that catch the light, fine enough to see the valley through.
  for (const lit of [false, true]) {
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      const [hx, hy] = at(from + (1 - from) * k);
      const [bx, by] = at(from + (1 - from) * k - 0.02);
      const dir = Math.atan2(hy - by, hx - bx);
      // Full through the middle and drawn to a point, like a brush.
      const fat = (k < 0.3 ? 0.45 + (k / 0.3) * 0.55 : Math.pow(1 - (k - 0.3) / 0.7, 0.75)) * 0.038 * u;
      for (const side of [-1, 1]) {
        const a = dir + side * ((lit ? 0.42 : 0.6) + rand() * 0.34);
        const px = hx + Math.cos(dir + (side * Math.PI) / 2) * fat * 0.5;
        const py = hy + Math.sin(dir + (side * Math.PI) / 2) * fat * 0.5;
        const len = lit ? fat * (1.2 + rand() * 1.5) + 0.022 * u : fat * 1.1;
        // The light's from the upper left, the way everything in the valley is lit.
        g.strokeStyle = tailColor(Math.min(1, k + rand() * 0.1), lit && side < 0);
        g.globalAlpha = lit ? 0.85 : 1;
        g.lineWidth = Math.max(0.5, (lit ? 0.0085 : 0.024) * u);
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len);
        g.stroke();
      }
    }
  }
  g.globalAlpha = 1;
}

function paintClump(g: Ctx, u: number, variant: number) {
  const rand = rng(variant + 3);
  const x = FOOT_X * u;
  const y = FOOT_Y * u;
  g.fillStyle = 'rgba(18,34,14,0.26)';
  g.beginPath();
  g.ellipse(x + 0.04 * u, y, 0.24 * u, 0.075 * u, 0, 0, Math.PI * 2);
  g.fill();
  for (let i = 0; i < 6; i++) blade(g, x + (rand() - 0.5) * 0.18 * u, y, (0.3 + rand() * 0.26) * u, (rand() < 0.5 ? -1 : 1) * (0.5 + rand() * 0.6), u, BLADES[i % 3]);
  // The wind mostly comes from one side: they bow the same way, near enough.
  const n = 2 + Math.floor(rand() * 4);
  const bow = variant % 3 === 0 ? -1 : 1;
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? i / (n - 1) - 0.5 : 0;
    stem(g, x + t * 0.26 * u, y + rand() * 0.03 * u, (0.7 + rand() * 0.55) * u, bow * (0.14 + rand() * 0.26) + t * 0.34, u, rand);
  }
  for (let i = 0; i < 3; i++) blade(g, x + (rand() - 0.5) * 0.2 * u, y + 0.015 * u, (0.2 + rand() * 0.16) * u, rand() < 0.5 ? -1 : 1, u, BLADES[(i + 1) % 3]);
}

export class FoxtailArt {
  private sprites: HTMLCanvasElement[] = [];
  private unit = 0;

  /** The clumps, painted once for about this size and drawn scaled to exactly it. */
  private ready(tile: number, dpr: number): boolean {
    const unit = Math.max(16, Math.ceil((tile * dpr) / 16) * 16);
    // Zooming moves through many sizes: anything painted a little large still draws clean.
    if (this.sprites.length && (unit === this.unit || (unit < this.unit && unit > this.unit * 0.45))) return true;
    const out: HTMLCanvasElement[] = [];
    for (let v = 0; v < VARIANTS; v++) {
      const c = document.createElement('canvas');
      c.width = Math.ceil(W * unit);
      c.height = Math.ceil(H * unit);
      const g = c.getContext('2d');
      if (!g) return false;
      paintClump(g, unit, v);
      out.push(c);
    }
    this.sprites = out;
    this.unit = unit;
    return true;
  }

  private draw(ctx: Ctx, camera: Camera, x: number, y: number, seed: number, up: number, now: number, near: { x: number; y: number }, dpr: number) {
    const tile = TILE_SIZE * camera.zoom;
    if (up <= 0.02 || !this.ready(tile, dpr)) return;
    const s = camera.worldToScreen(x * TILE_SIZE, y * TILE_SIZE);
    const dx = x - near.x;
    const dy = y - near.y;
    const d = Math.hypot(dx, dy * 1.4);
    const brush = d < BRUSH ? (1 - d / BRUSH) * (dx < 0 ? -0.55 : 0.55) : 0;
    // A gust runs along the line of it, rather than each clump nodding alone.
    const sway = Math.sin(now * 0.0016 + x * 0.9 + y * 0.35) * 0.075 + Math.sin(now * 0.0043 + seed) * 0.018;
    const size = 0.88 + (seed % 5) * 0.055;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.transform(size * (0.55 + 0.45 * Math.min(1, up)), 0, -(sway + brush) * up, size * up, 0, 0);
    ctx.drawImage(this.sprites[seed % VARIANTS], -FOOT_X * tile, -FOOT_Y * tile, W * tile, H * tile);
    ctx.restore();
  }

  /** Every clump in sight, sorted in with everything else that stands. `ctx` is asked for as each is drawn: it may be a layer's. */
  collect(
    ctx: () => Ctx,
    camera: Camera,
    kept: readonly FoxtailClump[],
    rising: readonly RisingFoxtail[],
    near: { x: number; y: number },
    now: number,
    dpr: number,
    inView: (x: number, y: number, pad?: number) => boolean,
    drawables: { y: number; draw: () => void }[]
  ) {
    for (const [x, y, seed] of kept) {
      if (inView(x, y)) drawables.push({ y, draw: () => this.draw(ctx(), camera, x, y, seed, 1, now, near, dpr) });
    }
    for (const c of rising) {
      if (inView(c.x, c.y)) drawables.push({ y: c.y, draw: () => this.draw(ctx(), camera, c.x, c.y, c.seed, risen(c, now), now, near, dpr) });
    }
  }
}
