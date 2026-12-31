import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Camera } from '../src/game/engine/Camera';
import { bandAt, Canopy, layerAt, LAYER_WORTH, MAX_LAYERS, nearestBand, planBands, type CanopyScene, type CanopySet } from '../src/game/world/Canopy';
import { groundCacheCovers, Renderer } from '../src/game/world/Renderer';
import type { LushField } from '../src/game/systems/wild';

// A grown valley is shown from layers painted a share at a time. They must
// never leave a plant out, put one the wrong side of someone walking, or cost
// more for there being more of them.

const row = (n: number, from: number, to: number) => Array.from({ length: n }, (_, i) => from + ((to - from) * (i + 0.5)) / n);

describe('where the valley is cut into layers', () => {
  it('draws everything exactly once: in a layer, or live with whoever is near it', () => {
    const stills = row(300, 30, 60);
    const bands = planBands([{ y: 44, above: 0.3, below: 0.3 }, { y: 38, above: 0.12, below: 0.12 }, { y: 51, above: 0.12, below: 0.12 }], stills);
    expect(bands).toHaveLength(3);
    for (const y of stills) {
      const live = bandAt(bands, y);
      const layer = layerAt(bands, y);
      if (live >= 0) expect(y >= bands[live].lo && y <= bands[live].hi).toBe(true);
      else {
        // Nothing in a layer is in front of the band before it, or behind the one after.
        if (layer > 0) expect(y).toBeGreaterThan(bands[layer - 1].hi);
        if (layer < bands.length) expect(y).toBeLessThan(bands[layer].lo);
      }
    }
  });

  it('keeps everyone who moves inside a band, however crowded, and never more layers than allowed', () => {
    for (const most of [2, 3, MAX_LAYERS]) {
      const movers = row(14, 31, 59).map((y) => ({ y, above: 0.1, below: 0.1 }));
      const bands = planBands(movers, row(300, 30, 60), most);
      expect(bands.length + 1).toBeLessThanOrEqual(most);
      for (const m of movers) expect(bandAt(bands, m.y)).toBeGreaterThanOrEqual(0);
      for (let i = 1; i < bands.length; i++) expect(bands[i].lo).toBeGreaterThan(bands[i - 1].hi);
    }
  });

  it('makes no layer for a handful of plants', () => {
    const few = [...row(40, 30, 40), ...row(LAYER_WORTH - 1, 41, 44), ...row(40, 45, 60)];
    expect(planBands([{ y: 40.5, above: 0.1, below: 0.1 }, { y: 44.5, above: 0.1, below: 0.1 }], few)).toHaveLength(1);
  });

  it('keeps someone who has just stepped out of their band with the nearest', () => {
    const bands = [{ lo: 10, hi: 11 }, { lo: 20, hi: 21 }];
    expect(nearestBand(bands, 11.3)).toBe(0);
    expect(nearestBand(bands, 19)).toBe(1);
    expect(nearestBand([], 5)).toBe(0);
  });
});

describe('the layers, painted behind the ones on show', () => {
  let canvases: HTMLCanvasElement[] = [];
  beforeEach(() => {
    canvases = [];
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      canvases.push(this);
      return { setTransform() {}, clearRect() {}, globalAlpha: 1 } as unknown as CanvasRenderingContext2D;
    } as never);
  });
  afterEach(() => vi.restoreAllMocks());

  const camera = new Camera();
  Object.assign(camera, { x: 2000, y: 1400, viewW: 390, viewH: 664, zoom: 1.35 });

  function valley(plants: number) {
    let painted = 0;
    const canopy = new Canopy();
    const frame = (now: number, over: Partial<CanopyScene> = {}): CanopySet | null => {
      painted = 0;
      return canopy.frame({
        camera,
        dpr: 2,
        key: 'usual',
        now,
        ground: null,
        plants,
        movers: [{ y: 44, id: 'ellen' }],
        plan: (movers, most) => ({ bands: planBands(movers, row(plants, 34, 54), most), clumps: 0 }),
        *paint() {
          for (let i = 0; i < plants; i++) {
            painted++;
            yield;
          }
        },
        ...over,
      });
    };
    return { frame, painted: () => painted, canopy };
  }
  const run = (v: ReturnType<typeof valley>, frames: number, from = 1000) => {
    let last: CanopySet | null = null;
    for (let i = 0; i < frames; i++) last = v.frame(from + i * 16);
    return last;
  };

  it('paints a share a frame, never the whole valley, and shows only a finished set', () => {
    const v = valley(400);
    let most = 0;
    let shownAt = -1;
    for (let i = 0; i < 90; i++) {
      const set = v.frame(1000 + i * 16);
      most = Math.max(most, v.painted());
      if (set && shownAt < 0) shownAt = i;
    }
    expect(shownAt).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(110);
  });

  it('leaves a young valley to be drawn outright, and holds nothing for it', () => {
    expect(run(valley(40), 60)).toBeNull();
    expect(canvases).toHaveLength(0);
  });

  it('keeps to two sets of canvases however long she walks, and gives them back', () => {
    const v = valley(400);
    expect(run(v, 600)).not.toBeNull();
    expect(new Set(canvases).size).toBeLessThanOrEqual(MAX_LAYERS * 2);
    v.canopy.rest();
    // The set being painted and the set on show, both.
    for (const c of canvases) expect(c.width).toBe(0);
  });

  it('never shows layers for another zoom, from before a time away, or that the view has gone past', () => {
    const v = valley(400);
    expect(run(v, 60)).not.toBeNull();
    const t = 1000 + 60 * 16;
    expect(v.frame(t, { key: 'closer' })).toBeNull();
    expect(run(v, 60, t + 16)).not.toBeNull();
    expect(v.frame(t + 60 * 16 + 5000)).toBeNull();
    expect(run(v, 60, t + 70 * 16 + 5000)).not.toBeNull();
    const far = new Camera();
    Object.assign(far, camera, { x: camera.x + 300 });
    expect(v.frame(t + 130 * 16 + 5000, { camera: far })).toBeNull();
  });

  it('holds fewer layers on a big screen, so a tablet keeps no more than it can', () => {
    const v = valley(400);
    const big = new Camera();
    Object.assign(big, camera, { viewW: 1024, viewH: 1366 });
    const movers = [{ y: 38, id: 'scott' }, { y: 44, id: 'ellen' }, { y: 50, id: 'fox' }];
    let set: CanopySet | null = null;
    for (let i = 0; i < 60; i++) set = v.frame(1000 + i * 16, { camera: big, movers });
    expect(set!.layers).toHaveLength(2);
  });

  it('allows room ahead of someone walking, and hardly any behind', () => {
    const walk = (speed: number) => {
      const v = valley(400);
      let set: CanopySet | null = null;
      let y = 44;
      for (let i = 0; i < 60; i++) set = v.frame(1000 + i * 16, { movers: [{ y: (y += 0.016 * speed), id: 'ellen' }] });
      // From where she was as this set was planned: near enough where she is.
      return { above: y - set!.bands[0].lo, below: set!.bands[0].hi - y };
    };
    const still = walk(0);
    expect(still.above).toBeCloseTo(still.below);
    const down = walk(3.4);
    const up = walk(-3.4);
    // She hasn't reached the end of it while the set's still on show.
    expect(down.below).toBeGreaterThan(0);
    expect(up.above).toBeGreaterThan(0);
    expect(down.below + down.above).toBeGreaterThan(still.above + still.below + 0.3);
    expect(down.below + down.above).toBeLessThan(1);
  });
});

describe('the ground, painted ahead of her', () => {
  const STEPS = 120;
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () => ({ setTransform() {}, clearRect() {}, drawImage() {}, getTransform: () => ({ a: 1, d: 1, e: 0, f: 0 }), globalAlpha: 1 }) as unknown as CanvasRenderingContext2D
    );
  });
  afterEach(() => vi.restoreAllMocks());

  function outdoors() {
    const camera = new Camera();
    Object.assign(camera, { x: 2000, y: 1400, viewW: 390, viewH: 664, zoom: 1.35 });
    let steps = 0;
    let paintings = 0;
    const r = new Renderer(document.createElement('canvas').getContext('2d')!) as any;
    r.paintGround = function* () {
      paintings++;
      for (let i = 0; i < STEPS; i++) {
        steps++;
        yield;
      }
      return true;
    };
    let now = 5000;
    const frame = (lush: LushField | null, dx = 0, dy = 0, ms = 1000 / 60) => {
      camera.x += dx;
      camera.y += dy;
      now += ms;
      steps = 0;
      const shown = r.groundAhead(camera, lush, now);
      const it = r.drawGround(camera, camera.getViewportTileBounds(), shown);
      while (!it.next().done);
      expect(groundCacheCovers(r.groundCache, r.groundKey(camera), shown, camera.getViewportTileBounds(1))).toBe(true);
      return { steps, shown };
    };
    return { frame, paintings: () => paintings };
  }
  const field = () => ({}) as LushField;

  it('never paints it all in one frame on a walk, nor shows its edge', () => {
    // A walk, and the truck at twice that, any way she goes.
    for (const pace of [3.4, 6.8]) {
      const v = outdoors();
      const lush = field();
      v.frame(lush);
      let most = 0;
      for (let i = 0; i < 900; i++) {
        const a = Math.floor(i / 90) * 1.1;
        const step = (pace * 32) / 60;
        most = Math.max(most, v.frame(lush, Math.cos(a) * step, Math.sin(a) * step).steps);
      }
      expect(v.paintings()).toBeGreaterThan(5);
      expect(most).toBeLessThan(STEPS * 0.6);
    }
  });

  it('is left be while she stands still', () => {
    const v = outdoors();
    const lush = field();
    for (let i = 0; i < 40; i++) v.frame(lush, 2, 1);
    for (let i = 0; i < 60; i++) v.frame(lush);
    const before = v.paintings();
    for (let i = 0; i < 300; i++) expect(v.frame(lush).steps).toBe(0);
    expect(v.paintings()).toBe(before);
  });

  it('takes on new growth a little at a time, with everything else going by the old till it’s ready', () => {
    const v = outdoors();
    const old = field();
    const grown = field();
    v.frame(old);
    const first = v.frame(grown);
    expect(first.shown).toBe(old);
    expect(first.steps).toBeLessThan(STEPS / 4);
    let last = first;
    for (let i = 0; i < 40; i++) last = v.frame(grown);
    expect(last.shown).toBe(grown);
  });

  it('shows what grew while she was away at once', () => {
    const v = outdoors();
    v.frame(field());
    const grown = field();
    expect(v.frame(grown, 0, 0, 5000).shown).toBe(grown);
  });
});
