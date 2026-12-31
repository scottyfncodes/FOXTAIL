import { describe, it, expect, vi } from 'vitest';
import { LOOK_OUT_AWAY_MS, LOOK_OUT_BACK, LOOK_OUT_CHANGES, LOOK_OUT_MS, awayLine, lookOutView, mostChanged, worthALook } from '../src/game/systems/homecoming';
import { Game, runFor } from '../src/game/engine/Game';
import { createNewGame, SAVE_KEY, type GameState, type OwnedPlant } from '../src/game/state';
import { STAGE_AT } from '../src/game/systems/growth';
import { advanceWorld, advanceWorldSteps } from '../src/game/systems/wild';
import { mulberry32 } from '../src/game/engine/Random';

const cover = (over: Record<string, number>) => ({ meadow: 0, creek: 0, woodland: 0, rockyClearing: 0, dampForest: 0, overgrownClearing: 0, ...over }) as Parameters<typeof mostChanged>[0];

describe('coming home', () => {
  it('is worth a look out only after a real absence with something to show for it', () => {
    expect(worthALook(LOOK_OUT_CHANGES, LOOK_OUT_AWAY_MS)).toBe(true);
    expect(worthALook(LOOK_OUT_CHANGES - 1, LOOK_OUT_AWAY_MS * 9)).toBe(false);
    expect(worthALook(500, 60_000)).toBe(false);
  });

  it('starts pulled back, comes steadily down and ends exactly at the usual view', () => {
    expect(lookOutView(0).back).toBeCloseTo(LOOK_OUT_BACK);
    let last = 0;
    for (let t = 0; t <= LOOK_OUT_MS; t += 100) {
      const { back } = lookOutView(t);
      expect(back).toBeGreaterThanOrEqual(last);
      last = back;
    }
    expect(lookOutView(LOOK_OUT_MS)).toEqual({ back: 1, done: true });
  });

  it('can be hurried along at any point, without a jump', () => {
    const before = lookOutView(800).back;
    expect(lookOutView(800, 0).back).toBeCloseTo(before);
    expect(lookOutView(1300, 500).done).toBe(true);
  });

  it('says in one line where the change is', () => {
    expect(mostChanged(cover({ meadow: 0.12 }), cover({ meadow: 0.84, creek: 0.3 }))).toBe('meadow');
    expect(mostChanged(cover({ meadow: 0.5 }), cover({ meadow: 0.51 }))).toBeNull();
    const line = awayLine({ span: '2 days', place: { name: 'the Meadow', cover: 0.84 }, grew: 40, cameUp: 1172, filledOut: false });
    expect(line).toBe('2 days went by. The Meadow is 84% yours now.');
    expect(awayLine({ span: 'a little while', place: null, grew: 0, cameUp: 0, filledOut: false })).toBe('A little while went by.');
  });
});

describe('what the game says, and when', () => {
  function game() {
    localStorage.clear();
    const canvas = document.createElement('canvas');
    const ctx = new Proxy({}, { get: (_t, k) => (k === 'canvas' ? canvas : k === 'getTransform' ? () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }) : () => {}), set: () => true });
    vi.spyOn(canvas, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    const g = new Game(canvas);
    g.state = createNewGame();
    return g;
  }
  /** Ellen beside a tree, with nothing else in reach. */
  function besideATree(g: Game) {
    const look = g as unknown as { updateNearestInteractable(): void };
    for (const o of g.obstacles) {
      if (o.kind !== 'tree') continue;
      g.state.player.x = o.x + 0.5;
      g.state.player.y = o.y + 1.3;
      g.state.tools = { lantern: 1 };
      g.state.owned.push('chainsaw');
      look.updateNearestInteractable();
      g.state.owned.pop();
      if (g.nearest?.kind === 'rock') return look;
    }
    throw new Error('no tree on its own');
  }

  it('leaves a tree alone until she owns what it takes to clear one', () => {
    const g = game();
    const look = besideATree(g);
    look.updateNearestInteractable();
    expect(g.nearest).toBeNull();
    g.state.owned.push('chainsaw');
    look.updateNearestInteractable();
    expect(g.nearest?.kind).toBe('rock');
  });
});

/** A valley with a few large plants in it, last looked in on `hours` ago. */
function leftFor(hours: number): GameState {
  const s = createNewGame();
  ['pothos', 'bostonFern', 'bamboo', 'monstera'].forEach((defId, i) => {
    const p: OwnedPlant = { id: `p${i}`, defId, variantId: 'x', seed: 3, growth: STAGE_AT.large, location: { kind: 'wild', x: 52.5 + i * 4, y: 27.5, zone: 'meadow' }, plantedAt: 0, lastCuttingAt: null, generation: 0, bornWild: false };
    s.plants[p.id] = p;
  });
  s.clock.lastRealTimestamp = Date.now() - hours * 3_600_000;
  return s;
}

describe('time away, played out in slices', () => {
  it('comes to the same valley as playing it out in one go', () => {
    // Ids carry the clock and a count, and nothing else may differ.
    const flat = (s: GameState) => Object.values(s.plants).map((p) => [p.defId, p.variantId, p.seed, p.growth, p.location, p.generation]);
    const whole = leftFor(24);
    const sliced = structuredClone(whole);
    const open = () => true;
    const a = advanceWorld(whole, 3000, 0, open, mulberry32(5), 4000);
    const steps = advanceWorldSteps(sliced, 3000, 0, open, mulberry32(5), 4000);
    let pauses = 0;
    let s = steps.next();
    while (!s.done) {
      pauses++;
      s = steps.next();
    }
    expect(pauses).toBeGreaterThan(100);
    expect(a.spreads.length).toBeGreaterThan(20);
    expect(flat(sliced)).toEqual(flat(whole));
    expect(s.value.ups.length).toBe(a.ups.length);
    expect(s.value.carry).toBe(a.carry);
  });

  it('stops for breath, and always gets somewhere', () => {
    let n = 0;
    const job = (function* () {
      for (; n < 3; n++) yield;
    })();
    expect(runFor(job, 0)).toBe(false);
    expect(runFor(job, 0)).toBe(false);
    expect(runFor(job, 1000)).toBe(true);
    expect(n).toBe(3);
  });

  /** A game over a canvas nothing can be painted on, with its frames in our hands. */
  function game(save: GameState | null) {
    localStorage.clear();
    if (save) localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    const queued = new Map<number, FrameRequestCallback>();
    let id = 1;
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => (queued.set(id, cb), id++));
    vi.stubGlobal('cancelAnimationFrame', (n: number) => queued.delete(n));
    const canvas = document.createElement('canvas');
    const ctx = new Proxy({}, { get: (_t, k) => (k === 'canvas' ? canvas : () => {}), set: () => true });
    vi.spyOn(canvas, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    const g = new Game(canvas);
    const said: string[] = [];
    g.onToast = (t) => said.push(t.text);
    let drawn = 0;
    Object.assign(g, { render: () => drawn++ });
    const frame = () => {
      const due = [...queued.values()];
      queued.clear();
      due.forEach((cb) => cb(performance.now()));
    };
    return { g, said, frame, drawn: () => drawn };
  }

  it('happens behind the title, saying nothing until she steps out, and then the once', () => {
    const { g, said, frame, drawn } = game(leftFor(72));
    try {
      const plants = Object.keys(g.state.plants).length;
      g.prepare();
      for (let i = 0; i < 400; i++) frame();
      expect(Object.keys(g.state.plants).length).toBeGreaterThan(plants + 20);
      expect(Date.now() - g.state.clock.lastRealTimestamp).toBeLessThan(60_000);
      expect(said).toEqual([]);
      // Not hers yet: closing the title leaves the valley as she saved it.
      window.dispatchEvent(new Event('pagehide'));
      expect(Object.keys(JSON.parse(localStorage.getItem(SAVE_KEY)!).plants)).toHaveLength(plants);

      void g.start();
      frame();
      expect(drawn()).toBe(1);
      for (let i = 0; i < 5; i++) frame();
      expect(said.filter((t) => /went by/.test(t))).toHaveLength(1);
      expect(said.find((t) => /went by/.test(t))).toMatch(/^3 days went by\./);
    } finally {
      g.stop();
      vi.unstubAllGlobals();
    }
  });

  it('is never saved half played out', () => {
    const { g, frame } = game(leftFor(72));
    try {
      const slow = vi.spyOn(performance, 'now');
      let t = 0;
      // Every look at the clock finds the slice used up: an hour a frame.
      slow.mockImplementation(() => (t += 100));
      void g.start();
      frame();
      const midway = g as unknown as { catchingUp: boolean };
      expect(midway.catchingUp).toBe(true);
      window.dispatchEvent(new Event('pagehide'));
      expect(midway.catchingUp).toBe(false);
      expect(Object.keys(JSON.parse(localStorage.getItem(SAVE_KEY)!).plants).length).toBeGreaterThan(20);
      slow.mockRestore();
    } finally {
      g.stop();
      vi.unstubAllGlobals();
    }
  });

  it('is the same coming back to a tab left open: caught up first, and the view painted ready again', () => {
    const { g, said, frame, drawn } = game(leftFor(0));
    try {
      const inside = g as unknown as { viewWarmed: boolean; renderer: { paintPlate: (...a: unknown[]) => Generator } };
      const warmed = vi.spyOn(inside.renderer, 'paintPlate').mockImplementation(function* () {
        return null;
      });
      void g.start();
      for (let i = 0; i < 5; i++) frame();
      expect(warmed).toHaveBeenCalledTimes(1);
      const before = Object.keys(g.state.plants).length;
      g.state.clock.lastRealTimestamp -= 72 * 3_600_000;
      const shown = drawn();
      for (let i = 0; i < 400 && drawn() === shown; i++) frame();
      expect(drawn()).toBe(shown + 1);
      expect(warmed.mock.calls.length).toBeGreaterThan(1);
      expect(Object.keys(g.state.plants).length).toBeGreaterThan(before + 20);
      expect(said.filter((t) => /went by/.test(t))).toHaveLength(1);
    } finally {
      g.stop();
      vi.unstubAllGlobals();
    }
  });

  it('is forgotten with the old valley if she starts afresh', () => {
    const { g, said, frame } = game(leftFor(72));
    try {
      g.prepare();
      frame();
      g.resetToNewGame();
      for (let i = 0; i < 50; i++) frame();
      expect(Object.keys(g.state.plants)).toHaveLength(0);
      // However long she reads for, the first day starts when she does.
      g.state.clock.lastRealTimestamp -= 10 * 60_000;
      const began = g.state.clock.totalMinutes;
      void g.start();
      for (let i = 0; i < 5; i++) frame();
      expect(g.state.clock.totalMinutes - began).toBeLessThan(5);
      expect(said.some((t) => /went by/.test(t))).toBe(false);
    } finally {
      g.stop();
      vi.unstubAllGlobals();
    }
  });

  it('leaves Scout free to come back if Ellen has other things to do', () => {
    const { g, said } = game(null);
    try {
      Object.assign(g, { started: true });
      const s = g.state;
      const lead = g as unknown as { tendScoutLead(dt: number): void };
      s.foxFinds.push({ id: 'f', kind: 'curiosity', x: 60, y: 30, zone: 'meadow', seed: 1, curiosityId: 'geode', createdAt: 0, expiresAt: 1e9 });
      Object.assign(s.player, { x: 50, y: 30, inGreenhouse: false });
      Object.assign(s.scout, { x: 54, y: 30, behavior: 'idleLook', leadTo: { x: 60, y: 30, findId: 'f' } });
      for (let i = 0; i < 20; i++) lead.tendScoutLead(1);
      expect(s.scout.leadTo).toBeDefined();
      for (let i = 0; i < 10; i++) lead.tendScoutLead(1);
      expect(s.scout.leadTo).toBeUndefined();
      expect(s.scout.behavior).toBe('following');
      // What she'd found is still there for anyone passing.
      expect(s.foxFinds).toHaveLength(1);
      expect(said).toEqual([]);
    } finally {
      g.stop();
      vi.unstubAllGlobals();
    }
  });
});
