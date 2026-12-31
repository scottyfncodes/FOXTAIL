import { describe, it, expect, vi } from 'vitest';
import { LOOK_OUT_AWAY_MS, LOOK_OUT_BACK, LOOK_OUT_CHANGES, LOOK_OUT_MS, awayLine, lookOutView, mostChanged, worthALook } from '../src/game/systems/homecoming';
import { Game } from '../src/game/engine/Game';
import { createNewGame } from '../src/game/state';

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
