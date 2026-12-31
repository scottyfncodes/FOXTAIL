import type { FoxtailClump, GameState } from '../state';
import { BRIDGES, rectContains } from '../data/worldMap';
import { bedAt, inClearing, onPath } from './landscape';

// Foxtail. When the fox runs, the grass it's named for comes up behind it.
// Follow it all the way and the grass stays: a line of gold plumes through
// the valley, from where it first looked at you to where it slipped away,
// there every time you walk past. Lose it, and the grass goes too.
//
// Like everything about the fox, it's never counted, marked or explained
// beyond a single line the first time.

/** Tiles of running between one clump and the next. */
const STEP = 0.46;
/** How far to either side of its feet the grass comes up: the way it ran is left open down the middle. */
const VERGE: [number, number] = [0.22, 0.85];
/** Real milliseconds a clump takes to stand up, and to wither if the trail is lost. */
export const RISE_MS = 1100;
export const WITHER_MS = 2600;
/** Beyond this many clumps in the valley, the oldest go as new ones come. */
export const FOXTAIL_MAX = 800;

/** A clump on a trail still being run: it came up at `at` (performance.now() ms). */
export interface RisingFoxtail {
  x: number;
  y: number;
  seed: number;
  at: number;
  /** When it began to wither, if the fox was lost. */
  lostAt?: number;
}

/** How tall a rising clump stands: 0 not yet up … 1 full height, with a little overshoot as it springs up. */
export function risen(c: RisingFoxtail, now: number): number {
  const t = Math.min(1, Math.max(0, (now - c.at) / RISE_MS));
  // Up past itself and back, as a stem let go of does.
  const up = t >= 1 ? 1 : 1 - Math.pow(1 - t, 3) + Math.sin(t * Math.PI) * 0.12;
  if (c.lostAt === undefined) return up;
  return up * Math.max(0, 1 - (now - c.lostAt) / WITHER_MS);
}

/** Whether foxtail may stand here: open ground nobody has dug, paved or cleared. */
export function foxtailGrowsAt(state: GameState, x: number, y: number, open: (x: number, y: number) => boolean): boolean {
  if (!open(x, y)) return false;
  if (BRIDGES.some((b) => rectContains(b, x, y))) return false;
  if (bedAt(state, x, y)) return false;
  if (state.clearings.some((c) => inClearing(c, x, y))) return false;
  if (state.decor.some((d) => Math.hypot(d.x - x, d.y - y) < 0.8)) return false;
  return !onPath(state, x, y, state.clock.totalMinutes);
}

/** The grass coming up behind a fox on the run. */
export class FoxtailTrail {
  rising: RisingFoxtail[] = [];
  private from: { x: number; y: number } | null = null;
  private kept = false;
  private side = 1;

  /** The fox has run from wherever it last was to here: grass along the way. */
  run(x: number, y: number, now: number, rand: () => number, grows: (x: number, y: number) => boolean) {
    this.from ??= { x, y };
    let d = Math.hypot(x - this.from.x, y - this.from.y);
    while (d >= STEP) {
      const ux = (x - this.from.x) / d;
      const uy = (y - this.from.y) / d;
      this.from.x += ux * STEP;
      this.from.y += uy * STEP;
      d -= STEP;
      // Thick in places and thin in others, to one side and the other: a run through grass, not a hedge.
      const r = rand();
      const n = r < 0.16 ? 0 : r < 0.7 ? 1 : 2;
      this.side = -this.side;
      for (let i = 0; i < n; i++) {
        // Mostly close in, a few strays further out.
        const off = (i ? -this.side : this.side) * (VERGE[0] + (VERGE[1] - VERGE[0]) * Math.pow(rand(), 1.8));
        const cx = this.from.x - uy * off + ux * (rand() - 0.5) * STEP;
        const cy = this.from.y + ux * off + uy * (rand() - 0.5) * STEP;
        // It comes up once the fox is by, not under its feet.
        if (grows(cx, cy)) this.rising.push({ x: cx, y: cy, seed: Math.floor(rand() * 1000), at: now + 120 + rand() * 260 });
      }
    }
  }

  /** Standing still, the next dash starts from here. */
  rest(x: number, y: number) {
    this.from = { x, y };
  }

  /** Followed to the end: what came up is the valley's, as soon as the last of it is standing. */
  keep() {
    this.kept = true;
    this.from = null;
  }

  /** Puts a followed trail's grass in the valley for good. */
  settle(state: GameState) {
    if (!this.kept) return;
    this.kept = false;
    const round = (n: number) => Math.round(n * 100) / 100;
    state.foxtail.push(...this.rising.filter((c) => c.lostAt === undefined).map((c): FoxtailClump => [round(c.x), round(c.y), c.seed]));
    if (state.foxtail.length > FOXTAIL_MAX) state.foxtail.splice(0, state.foxtail.length - FOXTAIL_MAX);
    this.rising = [];
  }

  /** The fox was lost: the grass goes back down, nearest its start first. */
  lose(now: number) {
    this.rising.forEach((c, i) => (c.lostAt ??= now + i * 18));
    this.from = null;
  }

  tick(state: GameState, now: number) {
    if (!this.rising.length) return;
    if (this.kept && this.rising.every((c) => now - c.at > RISE_MS)) this.settle(state);
    else this.rising = this.rising.filter((c) => c.lostAt === undefined || now - c.lostAt < WITHER_MS);
  }
}

/** Takes up any foxtail standing where the ground has since been worked. Returns whether any went. */
export function trimFoxtail(state: GameState, open: (x: number, y: number) => boolean): boolean {
  const before = state.foxtail.length;
  state.foxtail = state.foxtail.filter(([x, y]) => foxtailGrowsAt(state, x, y, open));
  return state.foxtail.length !== before;
}
