import type { FoxtailClump, GameState } from '../state';
import { BRIDGES, rectContains } from '../data/worldMap';
import { bedAt, inClearing, onPath } from './landscape';

// Foxtail. When the fox runs, the grass it's named for comes up behind it,
// and stays: a line of gold plumes through the valley, from where it first
// looked at you to wherever the two of you parted, there every time you walk
// past. Follow it a long way or hardly at all, it's a record of that and not
// a score for it. None of it ever goes. Dig a bed or lay a path over some and
// it's only out of sight: take them up, and it's there.
//
// Like everything about the fox, it's never counted, marked or explained
// beyond a single line the first time.

/** Tiles of running between one clump and the next. */
const STEP = 0.46;
/** How far to either side of its feet the grass comes up: the way it ran is left open down the middle. */
const VERGE: [number, number] = [0.22, 0.85];
/** Real milliseconds a clump takes to stand up. */
export const RISE_MS = 1100;
/** No two clumps closer than this (tiles). A way it often runs grows thick, and then it's thick enough. */
export const FOXTAIL_ROOM = 0.34;

/** A clump on a trail still being run: it came up at `at` (performance.now() ms). */
export interface RisingFoxtail {
  x: number;
  y: number;
  seed: number;
  at: number;
}

/** How tall a rising clump stands: 0 not yet up … 1 full height, with a little overshoot as it springs up. */
export function risen(c: RisingFoxtail, now: number): number {
  const t = Math.min(1, Math.max(0, (now - c.at) / RISE_MS));
  // Up past itself and back, as a stem let go of does.
  return t >= 1 ? 1 : 1 - Math.pow(1 - t, 3) + Math.sin(t * Math.PI) * 0.12;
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

/** Whether there's room for another clump here among those already standing. */
export function foxtailRoom(state: GameState, x: number, y: number): boolean {
  return !state.foxtail.some(([fx, fy]) => Math.abs(fx - x) < FOXTAIL_ROOM && Math.abs(fy - y) < FOXTAIL_ROOM && Math.hypot(fx - x, fy - y) < FOXTAIL_ROOM);
}

/** The foxtail there is to be seen: all of it but what's under something the player has made. */
export function foxtailInSight(state: GameState, open: (x: number, y: number) => boolean): FoxtailClump[] {
  return state.foxtail.filter(([x, y]) => foxtailGrowsAt(state, x, y, open));
}

/** The grass coming up behind a fox on the run. */
export class FoxtailTrail {
  rising: RisingFoxtail[] = [];
  private from: { x: number; y: number } | null = null;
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

  /** What's standing is the valley's, for good. Returns the clumps that have just become so. */
  tick(state: GameState, now: number): FoxtailClump[] {
    return this.settle(state, (c) => now - c.at > RISE_MS);
  }

  /** Puts grass still coming up in the valley as it stands: all of it, unless told which. */
  settle(state: GameState, which: (c: RisingFoxtail) => boolean = () => true): FoxtailClump[] {
    if (!this.rising.some(which)) return [];
    const round = (n: number) => Math.round(n * 100) / 100;
    const settled = this.rising.filter(which).map((c): FoxtailClump => [round(c.x), round(c.y), c.seed]);
    this.rising = this.rising.filter((c) => !which(c));
    state.foxtail.push(...settled);
    return settled;
  }
}
