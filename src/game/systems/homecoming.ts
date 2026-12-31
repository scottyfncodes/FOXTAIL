import type { OutdoorZoneId } from '../types';

// Coming home. The valley goes on growing while you're away, and what it
// did is the reward for coming back: so it's shown, not itemised. The view
// opens pulled back over the valley, rests there, and comes down to Ellen.
// One short line says where the change is.

/** Growth it takes to be worth a look: seedlings come up and plants grown a stage. */
export const LOOK_OUT_CHANGES = 8;
/** Real time away before it's a homecoming, not just a glance at another tab. */
export const LOOK_OUT_AWAY_MS = 30 * 60_000;
/** The whole look: barely moving at first, then down to where she stands. */
export const LOOK_OUT_MS = 4400;
/** Hurried along by a key or a touch, it comes down this fast. */
const HURRY_MS = 450;
/** Landed, the picture of the valley gives way to the valley over this long. */
export const LOOK_OUT_SETTLE_MS = 350;
/** How far back it pulls, against the usual zoom. */
export const LOOK_OUT_BACK = 0.44;

export function worthALook(changes: number, realMs: number): boolean {
  return changes >= LOOK_OUT_CHANGES && realMs >= LOOK_OUT_AWAY_MS;
}

const ease = (t: number) => {
  const u = Math.min(1, Math.max(0, t));
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
};

/** The view `ms` in, as a multiplier on the usual zoom; `hurriedMs` since it was hurried along, if it was. */
export function lookOutView(ms: number, hurriedMs: number | null = null): { back: number; done: boolean } {
  let t = ease(ms / LOOK_OUT_MS);
  if (hurriedMs !== null) {
    const from = ease((ms - hurriedMs) / LOOK_OUT_MS);
    t = Math.max(t, from + (1 - from) * Math.min(1, hurriedMs / HURRY_MS));
  }
  // Even steps of zoom look like slowing down: go by proportion instead.
  return { back: Math.pow(LOOK_OUT_BACK, 1 - t), done: t >= 1 };
}

/** The place your plants gained the most ground in, if any gained enough to notice. */
export function mostChanged(before: Record<OutdoorZoneId, number>, after: Record<OutdoorZoneId, number>): OutdoorZoneId | null {
  let best: OutdoorZoneId | null = null;
  let gain = 0.02;
  for (const z of Object.keys(after) as OutdoorZoneId[]) {
    const g = after[z] - (before[z] ?? 0);
    if (g > gain) {
      best = z;
      gain = g;
    }
  }
  return best;
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** One line about the time away. */
export function awayLine(a: { span: string; place: { name: string; cover: number } | null; grew: number; cameUp: number; filledOut: boolean }): string {
  const passed = `${capital(a.span)} went by.`;
  if (a.place) return `${passed} ${capital(a.place.name)} is ${Math.round(a.place.cover * 100)}% yours now.`;
  if (a.cameUp > 0) return `${passed} ${a.cameUp === 1 ? 'Something new has come up.' : 'New plants have come up.'}`;
  if (a.grew > 0) return `${passed} ${a.grew === 1 ? 'One of your plants has grown.' : 'Your plants have grown.'}`;
  if (a.filledOut) return `${passed} Your plants have filled out.`;
  return passed;
}
