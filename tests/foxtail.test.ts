import { describe, it, expect } from 'vitest';
import { createNewGame, type GameState } from '../src/game/state';
import { tickFox, towardEdge, NOTICED_AFTER, type FoxTickContext, type Sight } from '../src/game/systems/fox';
import { FoxtailTrail, FOXTAIL_ROOM, RISE_MS, foxtailGrowsAt, foxtailInSight, foxtailRoom, risen } from '../src/game/systems/foxtail';
import { migrateSave } from '../src/game/engine/SaveManager';
import { DISCOVERY_SPOTS } from '../src/game/data/discoveryPoints';
import { tickScout } from '../src/game/systems/scout';
import { BRIDGES, isWater } from '../src/game/data/worldMap';
import { mulberry32 } from '../src/game/engine/Random';

/** An iPhone upright: about four tiles each way, clear of the HUD. */
const PHONE: Sight = { left: 3.9, right: 3.9, up: 4.6, down: 4.2 };
const open = () => true;

function ctx(over: Partial<FoxTickContext> = {}): FoxTickContext {
  return { playerZone: 'meadow', playerX: 60, playerY: 30, inGreenhouse: false, dtSeconds: 1 / 30, now: 1000, discoveryPoints: [], rand: mulberry32(4), isOpen: open, pickTrailDestination: () => ({ x: 80, y: 34 }), sight: PHONE, ...over };
}

function due(state: GameState, sightings: number) {
  state.foxLog.sightings = sightings;
  state.fox.behavior = 'gone';
  state.fox.visible = false;
  state.fox.nextEventAt = 0;
}

describe('the fox on a small screen', () => {
  it('is in sight from the moment it appears to the moment it slips away', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const state = createNewGame();
      due(state, 2);
      const rand = mulberry32(seed);
      const a = rand() * Math.PI * 2;
      const dest = { x: 60 + Math.cos(a) * 17, y: 30 + Math.sin(a) * 17 };
      const p = { x: 60, y: 30 };
      let ended = false;
      let looks = 0;
      let last = '';
      for (let i = 0; i < 30 * 90 && !ended; i++) {
        const r = tickFox(state, ctx({ playerX: p.x, playerY: p.y, now: 1000 + i / 15, rand, pickTrailDestination: () => dest }));
        const f = state.fox;
        expect(towardEdge(PHONE, f.x - p.x, f.y - p.y)).toBeLessThan(1.05);
        if (f.behavior === 'lookingBack' && last === 'fleeing') looks++;
        last = f.behavior;
        ended = !!r.trailEnded;
        // Walking after it, as anyone would.
        const d = Math.hypot(f.x - p.x, f.y - p.y) || 1;
        if (i > 20 && d > 0.6) {
          p.x += ((f.x - p.x) / d) * (3.4 / 30);
          p.y += ((f.y - p.y) / d) * (3.4 / 30);
        }
      }
      expect(ended).toBe(true);
      // It stopped to look back along the way, not only at the end.
      expect(looks).toBeGreaterThanOrEqual(2);
    }
  });

  it('is seen watching you before it bolts', () => {
    const state = createNewGame();
    due(state, 2);
    tickFox(state, ctx());
    const c = { playerX: state.fox.x - 2, playerY: state.fox.y };
    let t = 0;
    while (state.fox.behavior === 'lookingBack' && t < 5) {
      tickFox(state, ctx(c));
      t += 1 / 30;
    }
    expect(state.fox.behavior).toBe('fleeing');
    expect(t).toBeGreaterThanOrEqual(NOTICED_AFTER - 0.05);
  });

  it('waits at the edge of sight if you stand still', () => {
    const state = createNewGame();
    due(state, 2);
    tickFox(state, ctx());
    const c = { playerX: state.fox.x - 2, playerY: state.fox.y };
    for (let i = 0; i < 30 * 8; i++) tickFox(state, ctx(c));
    expect(state.fox.behavior).toBe('lookingBack');
    expect(state.fox.fled).toBe(true);
    expect(towardEdge(PHONE, state.fox.x - c.playerX, state.fox.y - c.playerY)).toBeLessThan(1);
  });

  it('starts a new player off at the nearest patch, and stays by it till they come', () => {
    const state = createNewGame();
    state.fox.nextEventAt = 0;
    const p = { playerX: state.player.x, playerY: state.player.y };
    const from = { x: state.fox.x, y: state.fox.y };
    // It's sitting in plain sight as the title lifts, and gets up from where it is.
    expect(towardEdge(PHONE, from.x - p.playerX, from.y - p.playerY)).toBeLessThan(0.9);
    let now = 1000;
    const step = (over: Partial<FoxTickContext> = {}) => tickFox(state, ctx({ ...p, discoveryPoints: DISCOVERY_SPOTS, now: (now += 1 / 15), ...over }));
    step();
    expect(state.fox.targetDiscoveryId).toBe('sp-meadow-home');
    expect(Math.hypot(state.fox.x - from.x, state.fox.y - from.y)).toBeLessThan(0.2);
    for (let i = 0; i < 30 * 10; i++) step();
    expect(state.fox.behavior).toBe('paused');
    for (let i = 0; i < 30 * 6; i++) step({ playerX: state.fox.x + 1, playerY: state.fox.y });
    expect(state.fox.visible).toBe(false);
  });

  it('always leads to something growing until you have followed it once', () => {
    for (let seed = 1; seed < 40; seed++) {
      const state = createNewGame();
      due(state, 2);
      tickFox(state, ctx({ rand: mulberry32(seed) }));
      expect(state.fox.trailReward).toBe('plant');
    }
    const seen = new Set<string | null>();
    for (let seed = 1; seed < 200; seed++) {
      const state = createNewGame();
      due(state, 2);
      state.foxLog.trailsFollowed = 1;
      tickFox(state, ctx({ rand: mulberry32(seed) }));
      seen.add(state.fox.trailReward);
    }
    expect(seen).toContain('nothing');
  });
});

describe('Scout on a small screen', () => {
  it('waits at the edge of sight for Ellen when she has a scent', () => {
    const { scout } = createNewGame();
    Object.assign(scout, { x: 60, y: 30, leadTo: { x: 68, y: 30, findId: 'f' }, behavior: 'leading' });
    const at = (playerX: number) => {
      for (let i = 0; i < 200; i++) tickScout(scout, { playerX, playerY: 30, playerFacing: 'right', playerMoving: false, dtSeconds: 1 / 30, now: 0, nearbyUndiscovered: null, rand: () => 0.5, sight: PHONE });
    };
    at(60);
    expect(scout.x).toBeLessThan(64);
    expect(scout.facing).toBe('left');
    at(65);
    expect(scout.behavior).toBe('pointing');
  });
});

describe('foxtail', () => {
  const run = (t: FoxtailTrail, grows = open, now = 0) => {
    const rand = mulberry32(2);
    t.rest(50, 30);
    for (let x = 50; x <= 70; x += 0.15) t.run(x, 30, now, rand, grows);
  };

  it('comes up behind the fox, and stays', () => {
    const state = createNewGame();
    const t = new FoxtailTrail();
    run(t);
    expect(t.rising.length).toBeGreaterThan(25);
    expect(Math.max(...t.rising.map((c) => Math.abs(c.y - 30)))).toBeLessThan(1.1);
    expect(risen(t.rising[0], 0)).toBe(0);
    expect(risen(t.rising[0], RISE_MS * 2)).toBe(1);
    t.tick(state, 100);
    expect(state.foxtail).toHaveLength(0);
    const up = t.rising.length;
    expect(t.tick(state, RISE_MS * 2)).toHaveLength(up);
    expect(state.foxtail).toHaveLength(up);
    expect(t.rising).toHaveLength(0);
  });

  it('is kept even if the game is closed while the last of it is coming up', () => {
    const state = createNewGame();
    const t = new FoxtailTrail();
    run(t);
    t.settle(state);
    expect(state.foxtail.length).toBeGreaterThan(25);
  });

  it('never comes up on worked ground or a bridge, and is only out of sight under what’s made on top of it', () => {
    const state = createNewGame();
    const b = BRIDGES[0];
    expect(foxtailGrowsAt(state, b.x + b.w / 2, b.y + b.h / 2, open)).toBe(false);
    expect(foxtailGrowsAt(state, 58, 30, (x, y) => !isWater(Math.floor(x), Math.floor(y)))).toBe(true);
    state.foxtail = [[58, 30, 1], [70, 30, 2]];
    state.gardenBeds.push({ id: 'b', x: 57, y: 29, w: 2, h: 2, shape: 'rect', createdAt: 0 } as unknown as GameState['gardenBeds'][number]);
    expect(foxtailInSight(state, open)).toEqual([[70, 30, 2]]);
    expect(state.foxtail).toHaveLength(2);
    // Filled back in, it's there again.
    state.gardenBeds = [];
    expect(foxtailInSight(state, open)).toEqual(state.foxtail);
  });

  it('never loses a clump, and a way the fox often runs grows thick rather than without end', () => {
    const state = createNewGame();
    const rand = mulberry32(9);
    const sizes: number[] = [];
    let first: GameState['foxtail'] = [];
    for (let n = 0; n < 200; n++) {
      const t = new FoxtailTrail();
      t.rest(50, 30);
      for (let x = 50; x <= 70; x += 0.15) {
        t.run(x, 30, 0, rand, (cx, cy) => foxtailRoom(state, cx, cy));
        t.settle(state);
      }
      if (n === 0) first = [...state.foxtail];
      sizes.push(state.foxtail.length);
    }
    expect(state.foxtail.slice(0, first.length)).toEqual(first);
    // Two hundred runs down one line: no more than there's ground for, a clump to its own bit of room.
    expect(sizes[199]).toBeLessThan((20 * 2.2) / (FOXTAIL_ROOM * FOXTAIL_ROOM * 0.8));
    expect(sizes[199] - sizes[150]).toBeLessThan(12);
  });

  it('loads from a save made before it, and that valley’s next fox is one to follow', () => {
    const old = JSON.parse(JSON.stringify(createNewGame()));
    delete old.foxtail;
    old.foxLog.sightings = 9;
    old.foxLog.trailsStarted = 4;
    const state = migrateSave(old)!;
    expect(state.foxtail).toEqual([]);
    due(state, 9);
    tickFox(state, ctx({ discoveryPoints: DISCOVERY_SPOTS }));
    expect(state.fox.behavior).toBe('lookingBack');
    // A new save, or one already caught up, is left to its own dice.
    expect(migrateSave(JSON.parse(JSON.stringify(createNewGame())))!.foxLog.trailOwed).toBeUndefined();
  });

  it('drops clumps it can’t read', () => {
    const s = JSON.parse(JSON.stringify(createNewGame()));
    s.foxtail = [[1, 2, 3], [1, 2], 'x', [1, null, 3]];
    expect(migrateSave(s)!.foxtail).toEqual([[1, 2, 3]]);
  });
});
