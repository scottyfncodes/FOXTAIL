import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Camera } from '../src/game/engine/Camera';
import { bandAt, Canopy, layerAt, LAYER_WORTH, MAX_LAYERS, nearestBand, planBands, type CanopyScene, type CanopySet } from '../src/game/world/Canopy';

// A grown valley is shown from layers painted a share at a time. They must
// never leave a plant out, put one the wrong side of someone walking, or cost
// more for there being more of them.

const row = (n: number, from: number, to: number) => Array.from({ length: n }, (_, i) => from + ((to - from) * (i + 0.5)) / n);

describe('where the valley is cut into layers', () => {
  it('draws everything exactly once: in a layer, or live with whoever is near it', () => {
    const stills = row(300, 30, 60);
    const bands = planBands([{ y: 44, reach: 0.3 }, { y: 38, reach: 0.12 }, { y: 51, reach: 0.12 }], stills);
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
      const movers = row(14, 31, 59).map((y) => ({ y, reach: 0.1 }));
      const bands = planBands(movers, row(300, 30, 60), most);
      expect(bands.length + 1).toBeLessThanOrEqual(most);
      for (const m of movers) expect(bandAt(bands, m.y)).toBeGreaterThanOrEqual(0);
      for (let i = 1; i < bands.length; i++) expect(bands[i].lo).toBeGreaterThan(bands[i - 1].hi);
    }
  });

  it('makes no layer for a handful of plants', () => {
    const few = [...row(40, 30, 40), ...row(LAYER_WORTH - 1, 41, 44), ...row(40, 45, 60)];
    expect(planBands([{ y: 40.5, reach: 0.1 }, { y: 44.5, reach: 0.1 }], few)).toHaveLength(1);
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

  it('allows more room round someone running than someone standing', () => {
    const wide = (speed: number) => {
      const v = valley(400);
      let set: CanopySet | null = null;
      for (let i = 0; i < 60; i++) set = v.frame(1000 + i * 16, { movers: [{ y: 44 + i * 0.016 * speed, id: 'ellen' }] });
      return set!.bands[0].hi - set!.bands[0].lo;
    };
    expect(wide(3.4)).toBeGreaterThan(wide(0) + 0.3);
  });
});
