import { createNewGame, newOctoberLog, SAVE_KEY, SAVE_VERSION, type GameState } from '../state';
import { findScottSpot } from '../data/scottSpots';
import { findCatSpot, spotPosition } from '../data/catSpots';
import { fixtureOffset } from '../systems/furniture';
import { PLANTS } from '../data/plants';
import { FURNITURE_DEFS } from '../data/furniture';
import { SHOP_ITEMS, INTRODUCED_IN_V7 } from '../data/shop';
import { HOUSE_FOOTPRINT, HOUSE_DOOR } from '../data/worldMap';
import { CURIOSITY_SPECIES } from '../data/curiosities';
import { recordFound } from '../systems/collection';
import { findGolfBall, GOLF_BALL_CURIOSITY } from '../data/golfBalls';

// Older builds stored each schema version under its own key; they're read
// once as a fallback so those players' progress is recovered, not lost.
const LEGACY_KEYS = ['foxtrot-save-v3', 'foxtrot-save-v2', 'foxtrot-save-v1'];

// Fields that are small fixed-shape records: a field added to one of these
// later is filled from the defaults instead of being left undefined.
/** What a grow lamp cost, refunded for each one an older save still had. */
export const GROW_LAMP_REFUND = 150;
const STRUCT_FIELDS = ['stall', 'player', 'clock', 'weather', 'tools', 'fox', 'scout', 'scott', 'cat', 'market', 'foxLog', 'putting', 'commissions'] as const;
const ARRAY_FIELDS = ['basket', 'owned', 'bought', 'decor', 'pondStock', 'koi', 'hints', 'furniture', 'seededFixtures', 'seenShop', 'gardenBeds', 'paths', 'clearings', 'clearedObstacles', 'foxFinds', 'foxtail'] as const;
const RECORD_FIELDS = ['plants', 'collection', 'spots', 'decorStock', 'furnitureStock', 'curiosities', 'golfBalls', 'purchases', 'regions', 'regionTier', 'minigames', 'mysteries'] as const;

/** Anything standing where the house now is gets moved out onto the lawn in front of it. */
function inHouse(x: number, y: number): boolean {
  return x >= HOUSE_FOOTPRINT.x - 0.3 && x < HOUSE_FOOTPRINT.x + HOUSE_FOOTPRINT.w + 0.3 && y >= HOUSE_FOOTPRINT.y - 0.3 && y < HOUSE_DOOR.y + 1.6;
}

// Anything below this can't be a wall-clock epoch in ms; older builds saved
// a page-relative performance.now() value here.
const MIN_EPOCH_MS = 1_000_000_000_000;
/** A save stamped further ahead of the device's clock than this was stamped by a wrong clock. */
const FUTURE_SLACK_MS = 24 * 3_600_000;

type Loose = Record<string, unknown>;

function isRecord(v: unknown): v is Loose {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Brings any save from an older (or the current) schema up to date by
 * layering it over a fresh game's defaults. Returns null for anything that
 * isn't a recognizable save, or one written by a newer build.
 */
export function migrateSave(raw: unknown): GameState | null {
  if (!isRecord(raw) || typeof raw.version !== 'number' || raw.version > SAVE_VERSION) return null;
  if (!isRecord(raw.player) || !isRecord(raw.clock)) return null;

  const defaults = createNewGame() as unknown as Loose;
  const merged: Loose = {};
  for (const key of Object.keys(defaults)) {
    merged[key] = key in raw ? raw[key] : defaults[key];
  }
  for (const key of STRUCT_FIELDS) {
    merged[key] = { ...(defaults[key] as Loose), ...(isRecord(raw[key]) ? raw[key] : {}) };
  }
  for (const key of ARRAY_FIELDS) {
    if (!Array.isArray(merged[key])) merged[key] = defaults[key];
  }
  const putting = merged.putting as Loose;
  if (!Array.isArray(putting.aces)) putting.aces = [];
  if (typeof putting.rounds !== 'number') putting.rounds = 0;
  if (typeof putting.best !== 'number') putting.best = null;
  // Per-hole bests and the other courses' records: anything that isn't a sound number is dropped.
  if (putting.holeBests !== undefined) {
    const hb: Record<string, number> = {};
    if (isRecord(putting.holeBests)) for (const [id, n] of Object.entries(putting.holeBests)) if (typeof n === 'number' && Number.isFinite(n) && n >= 1) hb[id] = Math.round(n);
    putting.holeBests = hb;
  }
  if (putting.courses !== undefined) {
    const cs: Record<string, { rounds: number; best: number | null }> = {};
    if (isRecord(putting.courses)) {
      for (const [id, c] of Object.entries(putting.courses)) {
        if (!isRecord(c)) continue;
        cs[id] = {
          rounds: typeof c.rounds === 'number' && Number.isFinite(c.rounds) ? c.rounds : 0,
          best: typeof c.best === 'number' && Number.isFinite(c.best) ? c.best : null,
        };
      }
    }
    putting.courses = cs;
  }
  const commissions = merged.commissions as Loose;
  if (typeof commissions.filled !== 'number') commissions.filled = 0;
  if (!Array.isArray(commissions.notes)) commissions.notes = [];
  if (merged.commission !== null && !isRecord(merged.commission)) merged.commission = null;
  for (const key of RECORD_FIELDS) {
    if (!isRecord(merged[key])) merged[key] = defaults[key];
  }
  // October's log: anything malformed is put back to fresh; what's sound is kept.
  merged.october = migrateOctober(raw.october);
  // Anything malformed in the little games' records is dropped: it's only a best score.
  const minigames = merged.minigames as Loose;
  for (const [id, r] of Object.entries(minigames)) {
    if (!isRecord(r)) {
      delete minigames[id];
      continue;
    }
    minigames[id] = {
      plays: typeof r.plays === 'number' && Number.isFinite(r.plays) ? r.plays : 0,
      best: typeof r.best === 'number' && Number.isFinite(r.best) ? r.best : null,
      goal: r.goal === true,
    };
  }
  if (typeof merged.coins !== 'number' || !Number.isFinite(merged.coins)) merged.coins = defaults.coins;
  // The mini truck (v11): kept where it was parked, with whatever rides in the back.
  if (isRecord(merged.truck) && typeof merged.truck.x === 'number' && typeof merged.truck.y === 'number') {
    const t = merged.truck as Loose;
    merged.truck = { x: t.x, y: t.y, facing: typeof t.facing === 'string' ? t.facing : 'right', bed: Array.isArray(t.bed) ? t.bed : [] };
  } else merged.truck = null;
  const player = merged.player as Loose;
  if (typeof player.riding !== 'boolean' || !merged.truck) player.riding = false;
  // Compost stopped being a currency in v10: whatever was in the heap is
  // worth a few coins each, and beds are dug with coins from here on.
  if (typeof merged.compost === 'number' && Number.isFinite(merged.compost)) merged.coins = (merged.coins as number) + Math.max(0, Math.floor(merged.compost as number)) * 5;
  delete merged.compost;
  const fromVersion = raw.version;
  // Only the lantern survives from the old tool set; the rest of the old
  // collecting/ecosystem state (journal, inventory, populations) belonged
  // to species that no longer exist and is simply left behind.
  const oldTools = merged.tools as Loose;
  merged.tools = { lantern: typeof oldTools.lantern === 'number' ? oldTools.lantern : 0 };
  merged.version = SAVE_VERSION;

  const state = merged as unknown as GameState;
  // Anything referring to a species this build doesn't know is dropped
  // rather than left to break rendering.
  for (const [id, p] of Object.entries(state.plants)) {
    if (!isRecord(p) || !PLANTS[p.defId as string] || !isRecord(p.location)) delete state.plants[id];
  }
  state.basket = state.basket.filter((b) => isRecord(b) && !!PLANTS[b.defId]);
  if (state.truck) state.truck.bed = state.truck.bed.filter((b) => isRecord(b) && !!PLANTS[b.defId]);
  for (const id of Object.keys(state.collection)) if (!PLANTS[id]) delete state.collection[id];
  for (const sp of Object.values(state.spots)) if (sp?.hunch && !PLANTS[sp.hunch.defId]) delete sp.hunch;
  if (state.commission?.defId && !PLANTS[state.commission.defId]) state.commission = null;
  // Builds before v7 sold propagation trays; nursery beds replaced them.
  // Trays already bought become beds where they stand (keeping their ids, so
  // anything rooting in one stays put) and count toward the beds' price.
  if (fromVersion < 7) {
    let trays = 0;
    for (const f of state.furniture as unknown as Loose[]) {
      if (isRecord(f) && f.kind === 'propagationTray') {
        f.kind = 'nurseryBed';
        trays++;
      }
    }
    const stock = state.furnitureStock as Record<string, number>;
    if (typeof stock.propagationTray === 'number') {
      trays += stock.propagationTray;
      stock.nurseryBed = (stock.nurseryBed ?? 0) + stock.propagationTray;
    }
    delete stock.propagationTray;
    if (trays > 0) state.purchases.nurseryBed = (state.purchases.nurseryBed ?? 0) + trays;
    // Everything this player could already buy has been seen; only what's
    // new to the market (or unlocks later) gets the NEW tag.
    const owned = Array.isArray(state.owned) ? state.owned : [];
    state.seenShop = SHOP_ITEMS.filter((s) => !INTRODUCED_IN_V7.includes(s.id) && (!s.after || owned.includes(s.after) || owned.includes(s.id))).map((s) => s.id);
  }
  // The single grow lamps are gone from the market: whatever of them a save
  // had, placed or still in stock, is bought back at what it cost.
  {
    const placed = (state.furniture as unknown as Loose[]).filter((f) => isRecord(f) && f.kind === 'growLamp').length;
    const stock = state.furnitureStock as Record<string, number>;
    const lamps = placed + (typeof stock.growLamp === 'number' ? stock.growLamp : 0);
    if (lamps > 0) state.coins += lamps * GROW_LAMP_REFUND;
    delete stock.growLamp;
  }
  state.furniture = state.furniture.filter((f) => isRecord(f) && !!FURNITURE_DEFS[f.kind] && Number.isFinite(f.x) && Number.isFinite(f.y));
  if (!Number.isInteger(state.stall.x) || !Number.isInteger(state.stall.y)) state.stall = createNewGame().stall;
  state.gardenBeds = state.gardenBeds.filter((b) => isRecord(b) && [b.x, b.y, b.w, b.h].every(Number.isFinite));
  state.paths = state.paths.filter((p) => isRecord(p) && Array.isArray(p.points) && p.points.length >= 4);
  state.clearings = state.clearings.filter((c) => isRecord(c) && [c.x, c.y, c.size].every(Number.isFinite) && (c.shape === 'square' || c.shape === 'circle'));
  state.foxFinds = state.foxFinds.filter((f) => isRecord(f) && (f.kind === 'curiosity' || !!PLANTS[f.defId ?? '']));
  // Mushrooms used to be curiosities; they're species of their own now. A
  // note of one counts as having found it, and one still waiting at the end
  // of a trail is waiting there as a plant.
  for (const [id, sp] of Object.entries(CURIOSITY_SPECIES)) {
    const rec = state.curiosities[id];
    if (!rec) continue;
    recordFound(state, sp.defId, sp.variantId, typeof rec.foundAt === 'number' ? rec.foundAt : state.clock.totalMinutes);
    delete state.curiosities[id];
  }
  for (const f of state.foxFinds) {
    const sp = f.kind === 'curiosity' && f.curiosityId ? CURIOSITY_SPECIES[f.curiosityId] : undefined;
    if (!sp) continue;
    f.kind = 'plant';
    f.defId = sp.defId;
    f.variantId = sp.variantId;
    delete f.curiosityId;
  }
  state.foxtail = state.foxtail.filter((c) => Array.isArray(c) && c.length === 3 && c.every((n) => Number.isFinite(n)));
  // A save from before foxtail came up behind the fox: whoever already knows the fox sees it happen on its next visit.
  if (!('foxtail' in raw) && state.foxLog.sightings > 0) state.foxLog.trailOwed = true;
  state.golfBalls = migrateGolfBalls(state, fromVersion);
  for (const p of Object.values(state.plants)) {
    const loc = p.location;
    if (loc.kind === 'wild' && loc.bedId && !state.gardenBeds.some((b) => b.id === loc.bedId)) delete loc.bedId;
    // Growth is the one number everything about a plant grows from: anything unreadable starts it over as a cutting, never as nothing.
    if (typeof p.growth !== 'number' || !Number.isFinite(p.growth) || p.growth < 0) p.growth = 0;
    // A Titan stays a Titan; a mark that can't be read (or that's ahead of the plant's own growth) is dropped.
    if (p.titanAt !== undefined && (typeof p.titanAt !== 'number' || !Number.isFinite(p.titanAt) || p.titanAt < 0 || p.titanAt > p.growth)) delete p.titanAt;
  }
  if (typeof state.giantsAwakeAt !== 'number' || !Number.isFinite(state.giantsAwakeAt)) state.giantsAwakeAt = null;
  // A fox caught mid-trail when the page closed has long since gone.
  if (['fleeing', 'lookingBack', 'vanishing'].includes(state.fox.behavior)) {
    state.fox.behavior = 'gone';
    state.fox.visible = false;
  }

  // Builds before the house was added: nothing may be left standing inside it.
  if (fromVersion < 6) {
    let i = 0;
    for (const p of Object.values(state.plants)) {
      if (p.location.kind === 'wild' && inHouse(p.location.x, p.location.y)) {
        p.location.x = HOUSE_FOOTPRINT.x + HOUSE_FOOTPRINT.w + 0.7 + (i % 3) * 0.9;
        p.location.y = HOUSE_DOOR.y + 1.8 + Math.floor(i / 3) * 0.9;
        i++;
      }
    }
    for (const d of state.decor) {
      if (inHouse(d.x, d.y)) {
        d.x = HOUSE_FOOTPRINT.x + HOUSE_FOOTPRINT.w + 0.7 + (i % 3) * 0.9;
        d.y = HOUSE_DOOR.y + 1.8 + Math.floor(i / 3) * 0.9;
        i++;
      }
    }
  }
  if (!(state.clock.lastRealTimestamp >= MIN_EPOCH_MS)) state.clock.lastRealTimestamp = Date.now();
  // Saved "in the future" (a device clock that was set ahead): count time away from now, not from then.
  if (state.clock.lastRealTimestamp > Date.now() + FUTURE_SLACK_MS) state.clock.lastRealTimestamp = Date.now();
  if (!Number.isFinite(state.clock.totalMinutes) || state.clock.totalMinutes < 0) state.clock.totalMinutes = createNewGame().clock.totalMinutes;

  // Spot coordinates are data, not save state: re-seat a settled NPC on
  // its spot's current position in case the layout moved since the save.
  const scottSpot = state.scott.currentSpotId ? findScottSpot(state.scott.currentSpotId) : undefined;
  // A spot that's since been removed (he no longer naps outdoors): he gets
  // up and moves on at once instead of staying put somewhere that's gone.
  if (state.scott.currentSpotId && !scottSpot && state.scott.activity !== 'traveling') state.scott.nextChangeAt = state.clock.totalMinutes;
  const offset = (id: string) => fixtureOffset(state, id);
  if (scottSpot && state.scott.activity !== 'traveling') {
    const at = spotPosition(scottSpot, offset);
    state.scott.x = at.x;
    state.scott.y = at.y;
    state.scott.zone = scottSpot.zone;
  }
  const catSpot = state.cat.currentSpotId ? findCatSpot(state.cat.currentSpotId) : undefined;
  if (catSpot && state.cat.activity !== 'wandering') {
    const at = spotPosition(catSpot, offset);
    state.cat.x = at.x;
    state.cat.y = at.y;
  }
  return state;
}

/**
 * The golf ball collection (v13). Anything malformed, or a kind this build
 * doesn't know, is dropped. Before v13 every lost golf ball was the same
 * scuffed white one: however many a player had found count as that.
 */
function migrateGolfBalls(state: GameState, fromVersion: number): GameState['golfBalls'] {
  const out: GameState['golfBalls'] = {};
  for (const [id, r] of Object.entries(state.golfBalls)) {
    if (!findGolfBall(id) || !isRecord(r) || typeof r.count !== 'number' || !Number.isFinite(r.count) || r.count < 1) continue;
    out[id] = { foundAt: typeof r.foundAt === 'number' && Number.isFinite(r.foundAt) ? r.foundAt : state.clock.totalMinutes, count: Math.floor(r.count) };
    if (r.fresh === true) out[id].fresh = true;
  }
  const lost = state.curiosities[GOLF_BALL_CURIOSITY];
  if (fromVersion < 13 && isRecord(lost) && !Object.keys(out).length) {
    const count = typeof lost.count === 'number' && Number.isFinite(lost.count) ? Math.max(1, Math.floor(lost.count)) : 1;
    out.scuffedWhite = { foundAt: typeof lost.foundAt === 'number' && Number.isFinite(lost.foundAt) ? lost.foundAt : state.clock.totalMinutes, count };
  }
  return out;
}

function migrateOctober(raw: unknown): GameState['october'] {
  const log = newOctoberLog();
  if (!isRecord(raw)) return log;
  if (isRecord(raw.seen)) for (const [k, v] of Object.entries(raw.seen)) if (typeof v === 'number' && Number.isFinite(v) && v > 0) log.seen[k] = Math.floor(v);
  if (isRecord(raw.carved)) for (const [k, v] of Object.entries(raw.carved)) if (typeof v === 'string') log.carved[k] = v;
  if (Array.isArray(raw.faces)) log.faces = raw.faces.filter((f): f is string => typeof f === 'string');
  if (typeof raw.gifts === 'number' && Number.isFinite(raw.gifts)) log.gifts = Math.max(0, Math.floor(raw.gifts));
  if (typeof raw.giftDay === 'number' && Number.isFinite(raw.giftDay)) log.giftDay = raw.giftDay;
  const s = raw.stray;
  if (isRecord(s) && [s.x, s.y, s.until].every((n) => typeof n === 'number' && Number.isFinite(n)) && typeof s.face === 'string') {
    log.stray = { x: s.x as number, y: s.y as number, face: s.face, until: s.until as number };
  }
  return log;
}

export function loadGame(): GameState | null {
  for (const key of [SAVE_KEY, ...LEGACY_KEYS]) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const state = migrateSave(JSON.parse(raw));
      if (state) return state;
    } catch (err) {
      console.warn(`Foxtail: couldn't read save "${key}".`, err);
    }
  }
  return null;
}

export function saveGame(state: GameState): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Foxtail: failed to save game.', err);
  }
}

export function clearAllSaves(): void {
  for (const key of [SAVE_KEY, ...LEGACY_KEYS]) localStorage.removeItem(key);
}

export function resetGame(): GameState {
  clearAllSaves();
  return createNewGame();
}

export function loadOrCreate(): { state: GameState; isNew: boolean } {
  const loaded = loadGame();
  if (loaded) return { state: loaded, isNew: false };
  return { state: createNewGame(), isNew: true };
}
