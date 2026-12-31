import { TILE_SIZE } from '../data/worldMap';
import { Camera } from '../engine/Camera';

// The garden, held still for a moment at a time. A grown valley has a couple
// of hundred plants in sight, each leaning in the wind by less than a pixel
// from one frame to the next, and drawing every one of them every time was
// nearly all a frame had to do: the lovelier the valley, the slower it was to
// walk through.
//
// So what stands about is painted into a few layers, cut wherever something
// moving stands among it (she still walks behind one plant and in front of
// the next). While one set of layers is on the screen the next is painted
// behind it, a share each frame, and takes over some ten times a second. The
// plants all sway as they did, for a fraction of the drawing.

/** How long a set of layers is shown before the next takes over, in milliseconds, frames allowing. */
const SET_MS = 100;
const MIN_SHARES = 4;
const MAX_SHARES = 12;
/** On anything that can't keep up with that, a lighter frame is worth more than a finer sway, up to where the sway would show steps. */
const SLOW_FRAME_MS = 28;
const SLOW_SET_MS = 200;
/** As many layers as are ever kept: past this, things with least between them share a gap. */
export const MAX_LAYERS = 4;
/** Pixels every layer of two sets may come to: a tablet's screen is three of a phone's, and gets fewer. */
const MOST_PIXELS = 20e6;
/** Fewer things than this between two that move aren't worth a layer of their own. */
export const LAYER_WORTH = 8;
/** Plants about before it's worth it at all, and how few before it stops being. */
const WORTH = 120;
const NOT_WORTH = 90;
/** How long a zoom has to have held still. */
const SETTLE_MS = 120;
/** Tiles a second she's allowed for: a walk, or more if the view's moving faster. */
const PACE = 4;
/** Depth either side of something that could set off at any moment, in tiles; and the most, at a run. */
const REACH = 0.12;
const MOST_REACH = 0.7;

/** A stretch of depth (world y) in which everything is drawn live, in order, every frame. */
export interface LiveBand {
  lo: number;
  hi: number;
}

/** Something that moves, and how far up and down from it is to be drawn along with it. */
export interface Mover {
  y: number;
  above: number;
  below: number;
}

/**
 * Where to cut: a band round each moving thing, and what stands between the
 * bands left to the layers. Bands that touch, or have hardly anything between
 * them, are one band.
 */
export function planBands(movers: readonly Mover[], stills: readonly number[], maxLayers = MAX_LAYERS): LiveBand[] {
  const bands: LiveBand[] = [];
  for (const m of [...movers].sort((a, b) => a.y - a.above - (b.y - b.above))) {
    const last = bands[bands.length - 1];
    if (last && m.y - m.above <= last.hi) last.hi = Math.max(last.hi, m.y + m.below);
    else bands.push({ lo: m.y - m.above, hi: m.y + m.below });
  }
  const between = bands.slice(1).map((b, i) => stills.filter((y) => y > bands[i].hi && y < b.lo).length);
  // One layer before the first band, one after the last, and what's left of them in between.
  while (between.length) {
    const least = Math.min(...between);
    if (least >= LAYER_WORTH && between.length <= maxLayers - 2) break;
    const i = between.indexOf(least);
    bands[i].hi = bands[i + 1].hi;
    bands.splice(i + 1, 1);
    between.splice(i, 1);
  }
  return bands;
}

/** Which band has this depth in it, or -1 if it's in a layer. */
export function bandAt(bands: readonly LiveBand[], y: number): number {
  return bands.findIndex((b) => y >= b.lo && y <= b.hi);
}

/** Which layer has this depth in it: the one before the first band that's further down. */
export function layerAt(bands: readonly LiveBand[], y: number): number {
  const i = bands.findIndex((b) => y < b.lo);
  return i < 0 ? bands.length : i;
}

/** The band something moving is drawn with: its own, or if it has just walked out of it, the nearest. */
export function nearestBand(bands: readonly LiveBand[], y: number): number {
  let best = 0;
  let from = Infinity;
  bands.forEach((b, i) => {
    const d = Math.max(b.lo - y, y - b.hi, 0);
    if (d < from) [best, from] = [i, d];
  });
  return best;
}

export interface CanopyLayer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** How far up and down it has been painted, in CSS pixels: all that needs showing, or wiping. */
  top: number;
  bottom: number;
}

export interface CanopySet {
  camera: Camera;
  key: string;
  bands: LiveBand[];
  layers: CanopyLayer[];
  /** How many clumps of foxtail there were: any since are drawn live till the next set has them. */
  clumps: number;
}

export interface CanopyScene {
  camera: Camera;
  dpr: number;
  key: string;
  now: number;
  /** Where the ground is painted from: layers keep whole pixels from it, so nothing ever creeps against the grass. */
  ground: { x: number; y: number } | null;
  /** Plants about. */
  plants: number;
  /** Whatever moves, by name where it has one: how fast it goes says how much is drawn with it. */
  movers: readonly { y: number; id?: string; reach?: number }[];
  /** Where to cut, and how much foxtail there is. */
  plan: (movers: Mover[], maxLayers: number) => { bands: LiveBand[]; clumps: number };
  /** Paints a set, pausing after each thing that takes any painting. `now` is about when it will be seen. */
  paint: (set: CanopySet, now: number) => Generator<void, void>;
}

export class Canopy {
  private shown: CanopySet | null = null;
  private next: { set: CanopySet; steps: Generator<void, void>; share: number; done: number } | null = null;
  private spare: CanopyLayer[] = [];
  private on = false;
  private lastAt = 0;
  private frameMs = 16;
  private lastCam = { x: 0, y: 0 };
  /** Where each named mover last was in depth, and how fast it's been going up and down the screen, in tiles a second. */
  private gait = new Map<string, { y: number; up: number; down: number }>();
  /** How many things the last set took. */
  private took = 0;
  private lastKey = '';
  private keyAt = 0;

  /** The layers to show for this frame, or null if the scene is to be drawn outright. */
  frame(s: CanopyScene): CanopySet | null {
    const dt = s.now - this.lastAt;
    this.lastAt = s.now;
    const pace = Math.max(PACE * TILE_SIZE, dt > 0 ? (Math.hypot(s.camera.x - this.lastCam.x, s.camera.y - this.lastCam.y) / dt) * 1000 : 0) * s.camera.zoom;
    this.lastCam = { x: s.camera.x, y: s.camera.y };
    // Away for a moment (indoors, another tab, a held view): what was painted is out of date.
    if (!(dt >= 0 && dt < 400)) this.drop();
    else this.frameMs += (Math.min(80, Math.max(4, dt)) - this.frameMs) * 0.1;
    for (const m of s.movers) {
      if (!m.id) continue;
      const g = this.gait.get(m.id);
      const v = g && dt > 0 && dt < 400 ? ((m.y - g.y) / dt) * 1000 : 0;
      // Quick to notice something set off, slow to believe it has stopped.
      this.gait.set(m.id, { y: m.y, up: Math.max(-v, (g?.up ?? 0) * 0.85), down: Math.max(v, (g?.down ?? 0) * 0.85) });
    }
    this.on = s.plants >= (this.on ? NOT_WORTH : WORTH);
    if (!this.on) {
      this.rest();
      return null;
    }
    if (this.shown && this.shown.key !== s.key) this.drop();
    if (this.next && this.next.set.key !== s.key) this.abandon();
    // Mid-pinch, nothing painted now would fit the next frame.
    if (s.key !== this.lastKey) [this.lastKey, this.keyAt] = [s.key, s.now];
    if (!this.next && (s.now - this.keyAt > SETTLE_MS || this.shown)) this.begin(s, pace);
    this.advance();
    return this.shown && covers(this.shown.camera, s.camera) ? this.shown : null;
  }

  private begin(s: CanopyScene, pace: number) {
    const shares = Math.min(MAX_SHARES, Math.max(MIN_SHARES, Math.round((this.frameMs > SLOW_FRAME_MS ? SLOW_SET_MS : SET_MS) / this.frameMs)));
    const life = shares * this.frameMs;
    // Room for wherever she could have got to by the time it's last seen, in whole pixels.
    const pad = Math.ceil(Math.min(0.12 * Math.max(s.camera.viewW, s.camera.viewH), (pace * life * 2) / 1000) + 2);
    const camera = new Camera();
    const px = s.camera.zoom * s.dpr;
    const snap = (at: number, to: number | undefined) => (to === undefined ? at : to + Math.round((at - to) * px) / px);
    Object.assign(camera, { zoom: s.camera.zoom, x: snap(s.camera.x, s.ground?.x), y: snap(s.camera.y, s.ground?.y), viewW: s.camera.viewW + pad * 2, viewH: s.camera.viewH + pad * 2 });
    const pixels = camera.viewW * camera.viewH * s.dpr * s.dpr;
    const { bands, clumps } = s.plan(
      s.movers.map((m) => {
        // Only the way it's going: what it has walked past can join a layer.
        const g = m.id ? this.gait.get(m.id) : undefined;
        const far = (speed: number) => Math.max(m.reach ?? 0, m.id ? Math.min(MOST_REACH, REACH + (speed * life * 2) / 1000) : 0.02);
        return { y: m.y, above: far(g?.up ?? 0), below: far(g?.down ?? 0) };
      }),
      Math.min(MAX_LAYERS, Math.max(2, Math.floor(MOST_PIXELS / (pixels * 2))))
    );
    const layers: CanopyLayer[] = [];
    for (let i = 0; i <= bands.length; i++) {
      const l = this.blank(camera, s.dpr);
      if (!l) return;
      layers.push(l);
    }
    const set = { camera, key: s.key, bands, layers, clumps };
    this.next = { set, steps: s.paint(set, s.now + life * 1.5), share: Math.max(6, Math.ceil((this.took || s.plants * 0.7) / shares)), done: 0 };
  }

  /** Paints this frame's share, and shows the set if that was the last of it. */
  private advance() {
    const n = this.next;
    if (!n) return;
    for (let i = 0; i < n.share; i++) {
      if (!n.steps.next().done) {
        n.done++;
        continue;
      }
      this.took = n.done;
      if (this.shown) this.spare.push(...this.shown.layers);
      this.shown = n.set;
      this.next = null;
      return;
    }
  }

  private blank(camera: Camera, dpr: number): CanopyLayer | null {
    // Made a little large, so the next set, wanting a pixel more or less, can use it again.
    const w = Math.ceil((camera.viewW * dpr) / 64) * 64;
    const h = Math.ceil((camera.viewH * dpr) / 64) * 64;
    let l = this.spare.pop();
    if (!l) {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      l = { canvas, ctx, top: 0, bottom: 0 };
    }
    if (l.canvas.width < w || l.canvas.height < h || l.canvas.width > w * 1.3 || l.canvas.height > h * 1.3) {
      l.canvas.width = w;
      l.canvas.height = h;
    }
    l.ctx.setTransform(1, 0, 0, 1, 0, 0);
    l.ctx.globalAlpha = 1;
    if (l.bottom > l.top) l.ctx.clearRect(0, 0, l.canvas.width, l.canvas.height);
    l.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    l.top = Infinity;
    l.bottom = -Infinity;
    return l;
  }

  private abandon() {
    if (!this.next) return;
    this.next.steps.return();
    this.spare.push(...this.next.set.layers);
    this.next = null;
  }

  /** What's been painted is no longer how things are: draw outright till there's a new set. */
  drop() {
    this.abandon();
    if (this.shown) this.spare.push(...this.shown.layers);
    this.shown = null;
  }

  /** Hands every layer's pixels back: phones count them against the page. */
  rest() {
    this.drop();
    for (const l of this.spare) l.canvas.width = 0;
    this.spare = [];
  }
}

/** Whether everything the screen sees is within what was painted. */
function covers(painted: Camera, seen: Camera): boolean {
  return Math.abs(painted.x - seen.x) * seen.zoom <= (painted.viewW - seen.viewW) / 2 - 1 && Math.abs(painted.y - seen.y) * seen.zoom <= (painted.viewH - seen.viewH) / 2 - 1;
}

/** Lays a painted layer over the scene, on whole device pixels so it's never resampled. */
export function showLayer(ctx: CanvasRenderingContext2D, set: CanopySet, layer: CanopyLayer, seen: Camera, dpr: number) {
  const top = Math.max(0, Math.floor(layer.top * dpr));
  const bottom = Math.min(Math.ceil(set.camera.viewH * dpr), layer.canvas.height, Math.ceil(layer.bottom * dpr));
  if (!(bottom > top)) return;
  const w = Math.min(Math.ceil(set.camera.viewW * dpr), layer.canvas.width);
  const x = Math.round((set.camera.x - seen.x) * seen.zoom * dpr) - Math.round(((set.camera.viewW - seen.viewW) / 2) * dpr);
  const y = Math.round((set.camera.y - seen.y) * seen.zoom * dpr) - Math.round(((set.camera.viewH - seen.viewH) / 2) * dpr);
  const m = ctx.getTransform();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(layer.canvas, 0, top, w, bottom - top, Math.round(m.e) + x, Math.round(m.f) + y + top, w, bottom - top);
  ctx.setTransform(m);
}
