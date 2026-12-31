import { normalRot, type TurnMode } from '../data/turn';
import { furnitureTurn } from '../data/furniture';
import { decorTurn, FLAGSTONE } from '../data/decor';
import { Camera } from '../engine/Camera';
import type { GameState, ScoutState, ScottState, CatState, Facing, FoxtailClump, OwnedPlant, PlacedDecor, GardenBed } from '../state';
import type { Obstacle } from './Obstacles';
import type { DiscoverySpot, ZoneId } from '../types';
import { TILE_SIZE, GRID_W, BRIDGES, GREENHOUSE_FOOTPRINT, GREENHOUSE_DOOR, HOUSE_FOOTPRINT, HOUSE_DOOR, rectContains, zoneAt, isWater, type Rect } from '../data/worldMap';
import { ZONES } from '../data/zones';
import { GREENHOUSE_GRID_W, GREENHOUSE_GRID_H, GREENHOUSE_EXIT, NURSERY_BEDS, STORAGE_CRATES, type DisplaySlot } from '../data/stations';
import { displaySlots, climbsTrellis, trailsUpTrellis } from '../systems/furniture';
import { nextPondSize } from '../systems/decor';
import { scottHasJoint } from '../systems/scott';
import { koiInPond, pondKoiAt, pondSize, riverKoi } from '../systems/koi';
import { drawFlagstone, drawKoi, drawMarketSign, drawSteppingStonePiece } from './GardenArt';
import { POND_DEFAULT } from '../data/shop';
import { occupantOf, occupantsByPlace, isRarerThanStandard } from '../systems/propagation';
import { STALL_ID, stallRect, yardFootprint, type YardPiece } from '../systems/yard';
import { PLANTS, lookFor, specimenRarity, rarityRank } from '../data/plants';
import { TOOL_PICKUPS } from '../data/toolPickups';
import { MINI_GAMES } from '../systems/minigames';
import { GARDEN_TEE_SPOT } from '../systems/puttingCourses';
import { drawGardenTee, drawMiniGameProp } from './MiniGameArt';
import { DISCOVERY_SPOTS } from '../data/discoveryPoints';
import { findPotStyle, RAISED_BED } from '../data/shop';
import { ELLEN_APPEARANCE, SCOUT_APPEARANCE, SCOTT_APPEARANCE, CAT_APPEARANCE, CHARACTER_SCALE } from '../data/character';
import { daylightFactor, isNight } from '../engine/Clock';
import { spotContent, spotEpoch } from '../systems/spots';
import { plantSf, stageFloat, stageIndexOf } from '../systems/growth';
import type { LushField } from '../systems/wild';
import { CHARACTERS, DOORS } from '../systems/wild';
import { bedLiveliness } from '../systems/beds';
import { PlantSpriteCache, type PlantMode } from './PlantArt';
import { VergeTiles, type VergeLevel } from './VergeArt';
import type { ToolMode } from '../engine/Tools';
import type { WorldFlourish } from '../engine/Game';
import type { PlacedFurniture } from '../state';
import {
  drawGardenBed,
  drawGardenClearing,
  drawGardenPath,
  drawPlantPreview,
  drawBedPreview,
  drawClearingPreview,
  drawPathPreview,
  drawFlourish,
  drawFox as drawFoxArt,
  drawFoxFindCuriosity,
  drawNearGlint,
  drawFindCover,
} from './LandscapeArt';
import { drawInteriorShell, drawFixture, type FixtureContext } from './HomeArt';
import { PARTITION_X, GREENHOUSE_DOORS, type LivingFixture } from '../data/interior';
import { FURNITURE_DEFS } from '../data/furniture';
import { allFurniture, footprint } from '../systems/furniture';
import { catLift } from '../systems/cat';
import { foxFade } from '../systems/fox';
import type { RisingFoxtail } from '../systems/foxtail';
import { FoxtailArt } from './FoxtailArt';
import { Canopy, bandAt, layerAt, nearestBand, planBands, showLayer, type CanopyLayer, type CanopySet } from './Canopy';
import { isCouchNap, isCouchSpot } from '../data/scottSpots';
import { PATH_WIDTH, bedCost, clearingSpecOf } from '../systems/landscape';
import { dipAmount, smiling, DIP_END, type ChaseReaction } from '../systems/scott';
import { FIREFLY_AREAS, fireflies, fireflyStrength, alligatorAt, pondFrogs, pondPads, pondTurtleAt, pondTurtleCount, riverFrogs, riverTurtles, TURTLE_STONES } from '../systems/wildlife';
import { drawAlligator, drawBaskingStone, drawFrog, drawTurtle } from './WildlifeArt';
import type { OctoberView } from '../systems/october';
import { lanternsLit } from '../systems/october';
import { mysteryStage } from '../systems/mysteries';
import { LANTERN_POSTS, OLD_THINGS, PORCH_LANTERN, BLACK_CAT_SPOT, STRING_LIGHTS, HALLOWEEN_DECOR } from '../data/october';
import { drawStringLights, drawHalloweenDecor, DECOR_LIGHT, drawMoonInWater, drawBatSwarm, drawHangingBats, drawSkullCandle } from './HalloweenArt';
import { isOctober } from '../season';
import { LIVING_WINDOWS, INTERIOR_W } from '../data/interior';
import {
  LeafLitter,
  scatterLeaves,
  drawAutumnTree,
  drawAutumnBush,
  drawPumpkin,
  drawPumpkinPatch,
  drawLanternPost,
  drawHangingLantern,
  drawOldThing,
  drawOctoberHouse,
  drawOctoberGreenhouseOutside,
  drawBats,
  drawOwl,
  drawBlackCat,
  drawMoth,
  drawBat,
  drawGhostFigure,
  drawGhostReflection,
  drawBehindTrees,
  drawStandingEvent,
  drawEventLights,
  drawDriftingLeaves,
  drawNightAir,
  Grade,
  drawRustle,
  drawOctoberGreenhouseShell,
  drawMushroomCrock,
  drawOctoberLivingRoom,
  drawCandles,
  DISTANT_LIGHTS,
  distantLightLevel,
} from './OctoberArt';
import { ClassicLight, CloudShadows } from './LightArt';
import { SceneryBank, SCENERY_VARIANTS, castShadow, sunAt, type Sun } from './SceneryArt';
import { paintCreekBed, paintBankStones, paintBridgeDecks, drawBridgeRail, drawCreekSurface, drawCreekMoonlight } from './CreekArt';
import { lookZoneAt, relief, paintGroundFeatures, paintTroddenGround, paintContactShade } from './GroundArt';
import { HomeExterior } from './HomeExteriorArt';
import { RoomArt } from './RoomArt';

/** Everything the scene needs beyond the game state: what the player is doing with their hands, and passing effects. */
export interface SceneExtras {
  tools: ToolMode;
  flourishes: WorldFlourish[];
  cleared: Set<string>;
  /** 1 just after stepping through a door, falling to 0. */
  fade: number;
  /** The cute thing Scott's doing, if Ellen's caught him. */
  kiss?: { t: number; ellenLeft: boolean; reaction: ChaseReaction } | null;
  /** October's things, when that's the look; absent, the valley is drawn as it always is. */
  october?: OctoberView | null;
  /** When the alligator set off round the creek with Scout on its back (performance.now() ms), while it's out. */
  gatorRide?: number | null;
  /** Creek frogs not to draw (seed → until): off in the water after Scout's fuss, or eaten. */
  frogsGone?: Map<number, number>;
  /** Where frogs have just plopped into the creek. */
  frogSplashes?: { x: number; y: number; start: number }[];
  /** Wild plants showing one of the last mysteries' clues after dark (plant id → how). */
  mysteryCues?: Map<string, 'star' | 'eclipse'>;
  /** The foxtail there is to see, and what's coming up behind the fox as it runs. */
  foxtail?: { standing: readonly FoxtailClump[]; rising: readonly RisingFoxtail[] };
  /** Something she's never found before, held up overhead: 0 as she lifts it … 1 as it goes in the satchel. */
  held?: HeldFind | null;
  /** New growth to mark with drifting motes the first time it's on screen (the renderer sets seenAt). */
  glints?: GrowthGlint[];
}

/** A new find, held up for a moment. */
export interface HeldFind {
  defId: string;
  variantId: string;
  seed: number;
  t: number;
}

/** Where something has just grown: a seedling or a plant that grew a stage. */
export interface GrowthGlint {
  x: number;
  y: number;
  /** performance.now() when it first came on screen; null until then. */
  seenAt: number | null;
  /** A plant (bigger, warmer motes) rather than a patch of ground cover. */
  big: boolean;
}

/** How long a growth mark lasts once seen, in ms. */
export const GLINT_MS = 7000;

const NO_EXTRAS: SceneExtras = { tools: { kind: 'play' }, flourishes: [], cleared: new Set(), fade: 0 };

/** Ground colour each kind of planting pulls the land toward as it thickens. */
const LUSH_GROUND: Record<string, RGB> = {
  fern: [44, 88, 52],
  jungle: [40, 76, 32],
  vine: [58, 98, 40],
  flower: [74, 104, 50],
  arid: [118, 128, 80],
  color: [70, 86, 58],
  strange: [58, 56, 76],
};

/**
 * Ground this overgrown (0…1, as drawn) is a carpet: the small plants in
 * it are drawn as one sweep of foliage rather than a hundred sprites.
 * Large plants, specimens, sports and anything rarer than the standard
 * form still stand out of it as themselves.
 */
export const CARPET_FROM = 0.55;
export const CARPET_DENSE = 0.75;

/**
 * Whether a plant at (wx, wy), this grown (sf) and this big, stands between
 * the camera and something at (x, y) just behind it: its leaves would cover it.
 */
export function foliageHides(wx: number, wy: number, sf: number, big: number, x: number, y: number): boolean {
  const dy = wy - y;
  return dy > 0 && dy < (0.6 + sf * 0.3) * big && Math.abs(wx - x) < (0.5 + sf * 0.25) * big;
}

/**
 * The soil of a bed, on screen: the shade its plants stand in stays on it.
 */
export function bedSoil(camera: Pick<Camera, 'worldToScreen'>, bed: Pick<GardenBed, 'x' | 'y' | 'w' | 'h' | 'shape'>): Path2D {
  const m = 0.06;
  const tl = camera.worldToScreen((bed.x - m) * TILE_SIZE, (bed.y - m) * TILE_SIZE);
  const br = camera.worldToScreen((bed.x + bed.w + m) * TILE_SIZE, (bed.y + bed.h + m) * TILE_SIZE);
  const path = new Path2D();
  if (bed.shape === 'oval') {
    const cx = (tl.x + br.x) / 2;
    const cy = (tl.y + br.y) / 2;
    path.ellipse(cx, cy, (br.x - tl.x) / 2, (br.y - tl.y) / 2, 0, 0, Math.PI * 2);
  } else {
    path.rect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
  }
  path.closePath();
  return path;
}

/** Whether a wild plant is drawn as part of the carpet rather than on its own. */
export function drawnAsCarpet(p: Pick<OwnedPlant, 'defId' | 'variantId' | 'growth' | 'unnoticed'>, lushHere: number): boolean {
  if (lushHere < CARPET_DENSE) return false;
  if (p.unnoticed || stageIndexOf(p.growth) >= 3) return false;
  return !isRarerThanStandard(p.defId, p.variantId);
}

/** How the leaves of each landscape character lie in a carpet. */
const CARPET_LEAF: Record<string, { w: number; h: number; count: number; frond?: boolean; petal?: string }> = {
  fern: { w: 0.2, h: 0.055, count: 7, frond: true },
  jungle: { w: 0.13, h: 0.095, count: 5 },
  vine: { w: 0.105, h: 0.085, count: 8 },
  flower: { w: 0.11, h: 0.07, count: 5, petal: 'rgba(250,244,236,0.9)' },
  arid: { w: 0.065, h: 0.045, count: 9 },
  color: { w: 0.12, h: 0.085, count: 5, petal: 'rgba(236,140,190,0.85)' },
  strange: { w: 0.12, h: 0.085, count: 5, petal: 'rgba(200,170,255,0.8)' },
};

/** What a wild patch's plant is to the player: never had, found but not yet grown (not in the journal), or known. */
export type SpotMark = 'new' | 'ungrown' | 'known';

export function spotMark(state: Pick<GameState, 'collection'>, defId: string, variantId: string): SpotMark {
  const rec = state.collection[defId];
  if (!rec || !rec.variants.includes(variantId)) return 'new';
  return (rec.grownVariants ?? []).includes(variantId) ? 'known' : 'ungrown';
}

/** The ring of light on a patch's ground: gold and breathing for something new, a steady dashed green for something the journal still waits on. */
function drawPatchRing(ctx: CanvasRenderingContext2D, x: number, y: number, tile: number, mark: SpotMark, now: number, seed: number) {
  const breathe = mark === 'new' ? 0.5 + 0.5 * Math.sin(now * 0.0025 + seed) : 0.6;
  const rx = tile * (0.4 + breathe * 0.04);
  const ry = rx * 0.4;
  const lw = Math.max(1, tile * 0.03);
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  // A thin shadow under the ring keeps it legible on bright grass and pale rock alike.
  ctx.lineWidth = lw * 2.2;
  ctx.strokeStyle = 'rgba(16,28,10,0.28)';
  ctx.stroke();
  ctx.lineWidth = lw;
  if (mark === 'new') {
    ctx.strokeStyle = `rgba(255,228,140,${0.5 + breathe * 0.4})`;
  } else {
    ctx.strokeStyle = 'rgba(214,246,168,0.9)';
    ctx.setLineDash([tile * 0.08, tile * 0.06]);
  }
  ctx.stroke();
  ctx.restore();
}

/** A patch picked this season: a turned-over mound of earth with one bright new shoot, so it plainly comes back. */
function drawRestingPatch(ctx: CanvasRenderingContext2D, x: number, y: number, tile: number, seed: number) {
  ctx.fillStyle = 'rgba(70,46,24,0.34)';
  ctx.beginPath();
  ctx.ellipse(x, y + tile * 0.02, tile * 0.26, tile * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  // The turned soil catches the light along its top.
  ctx.fillStyle = 'rgba(150,112,70,0.3)';
  ctx.beginPath();
  ctx.ellipse(x - tile * 0.03, y - tile * 0.005, tile * 0.16, tile * 0.05, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  const lean = (seed % 2 ? 1 : -1) * tile * 0.02;
  const top = { x: x + lean, y: y - tile * 0.14 };
  ctx.strokeStyle = '#5f8f3a';
  ctx.lineWidth = Math.max(1, tile * 0.028);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + lean * 0.3, y - tile * 0.08, top.x, top.y);
  ctx.stroke();
  ctx.lineCap = 'butt';
  // Two seed leaves, opening.
  ctx.fillStyle = '#9bd067';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(top.x + side * tile * 0.045, top.y - tile * 0.01, tile * 0.05, tile * 0.024, side * -0.45, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Gives every water tile in a soil field (alpha 0) the colour of the land
 * beside it, so the soil's blend never runs blue-black into the banks.
 */
export function fillFieldHoles(data: Uint8ClampedArray, w: number, h: number) {
  for (let pass = 0; pass < 3; pass++) {
    let left = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (data[i + 3] === 255) continue;
        let r = 0, g = 0, b = 0, n = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = (ny * w + nx) * 4;
          if (data[j + 3] !== 255) continue;
          r += data[j];
          g += data[j + 1];
          b += data[j + 2];
          n++;
        }
        if (!n) {
          left++;
          continue;
        }
        data[i] = r / n;
        data[i + 1] = g / n;
        data[i + 2] = b / n;
        // Marked filled for the next pass, not this one, so the fill grows evenly outward.
        data[i + 3] = 254;
      }
    }
    for (let i = 3; i < data.length; i += 4) if (data[i] === 254) data[i] = 255;
    if (!left) break;
  }
  // Anything still empty (a view that's all water) is the creek bed's colour.
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 255) continue;
    data[i] = 52;
    data[i + 1] = 72;
    data[i + 2] = 60;
    data[i + 3] = 255;
  }
}

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

type RGB = [number, number, number];

const rgbOfHex = new Map<string, RGB>();
/** Parsed once per colour: the same few hex colours are asked for every frame. Shared, so don't modify it. */
function hexToRgb(hex: string): RGB {
  let c = rgbOfHex.get(hex);
  if (!c) {
    const p = parseInt(hex.slice(1), 16);
    c = [(p >> 16) & 255, (p >> 8) & 255, p & 255];
    rgbOfHex.set(hex, c);
  }
  return c;
}

function mixRgb(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function rgbCss(c: RGB): string {
  return `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`;
}

function lerpColor(a: string, b: string, t: number): string {
  return rgbCss(mixRgb(hexToRgb(a), hexToRgb(b), t));
}

/** Bilinear value noise over the hash lattice: smooth, organic patches. */
function smoothNoise(x: number, y: number, scale: number): number {
  const gx = x / scale;
  const gy = y / scale;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2(x0, y0);
  const b = hash2(x0 + 1, y0);
  const c = hash2(x0, y0 + 1);
  const d = hash2(x0 + 1, y0 + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function luminance(c: RGB): number {
  return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
}

// Each zone's ground palette as a dark-to-light gradient, so tiles can be
// sampled continuously instead of flipping between discrete swatches.
const GROUND_GRADIENTS = Object.fromEntries(
  Object.values(ZONES).map((z) => [z.id, z.groundColors.map(hexToRgb).sort((a, b) => luminance(a) - luminance(b))])
) as Record<ZoneId, RGB[]>;

function sampleGradient(stops: RGB[], t: number): RGB {
  if (stops.length === 1) return stops[0];
  const pos = Math.max(0, Math.min(0.9999, t)) * (stops.length - 1);
  const i = Math.floor(pos);
  return mixRgb(stops[i], stops[i + 1], pos - i);
}

type GroundDetail = 'litter' | 'moss' | 'pebbles';
const GROUND_DETAIL: Partial<Record<ZoneId, GroundDetail>> = {
  woodland: 'litter',
  dampForest: 'moss',
  rockyClearing: 'pebbles',
  creek: 'pebbles',
};
const BLOB_COLORS: Record<GroundDetail, string> = {
  litter: 'rgba(122,88,48,0.24)',
  moss: 'rgba(150,196,120,0.16)',
  pebbles: 'rgba(58,52,42,0.26)',
};
const NEIGHBORS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** A living-room piece as the rect its art is drawn in (as it stands unturned; turning is done by `turnPiece`). */
function fixtureRect(f: PlacedFurniture): LivingFixture {
  const fp = footprint(f.kind, f.x, f.y, 0);
  return { id: f.id, kind: f.kind as LivingFixture['kind'], x: fp.x, y: fp.y, w: fp.w, h: fp.h, solid: FURNITURE_DEFS[f.kind].layer === 'floor' };
}

type TileBounds = { minX: number; maxX: number; minY: number; maxY: number };
/** Something that stands in the scene, sorted by where its foot is (world y). */
interface Drawable {
  y: number;
  draw: () => void;
  /** What moves has a name, so its pace is known from one frame to the next. */
  id?: string;
  /** Depth either side of it, in tiles, that must be drawn afresh along with it. */
  reach?: number;
  /** Doesn't say for itself how tall it is as it's painted: allow it plenty. */
  roomy?: boolean;
}
type InView = (x: number, y: number, pad?: number) => boolean;
const byDepth = (a: Drawable, b: Drawable) => a.y - b.y;
/** Wading through foxtail, Ellen bends every clump this near. */
const BRUSHING_REACH = 0.7;

/** Frames the next ground is spread over when there's no hurry. */
const GROUND_FRAMES = 16;
/** The soil is blended out in this many strips, each as much work as this many of the other steps, and shared out as such. */
const SOIL_STRIPS = 12;
const SOIL_WEIGHT = 6;

interface GroundCache {
  canvas: HTMLCanvasElement;
  /** Zoom, view size, pixel ratio and look it was painted for. */
  key: string;
  lush: LushField | null;
  /** The tiles painted. */
  bounds: TileBounds;
  /** Where the camera was, and where the layer's top-left sat on screen (CSS px). */
  camX: number;
  camY: number;
  left: number;
  top: number;
  /** The drawing state painting it left behind. */
  end: { fillStyle: string | CanvasGradient | CanvasPattern; strokeStyle: string | CanvasGradient | CanvasPattern; lineWidth: number; lineCap: CanvasLineCap; alphaReset: boolean };
}

/** Whether the painted ground still serves: same look, and every tile that could show is in it. */
export function groundCacheCovers(gc: Pick<GroundCache, 'key' | 'lush' | 'bounds'>, key: string, lush: LushField | null, need: TileBounds): boolean {
  if (gc.key !== key || gc.lush !== lush) return false;
  const b = gc.bounds;
  return need.minX >= b.minX && need.maxX <= b.maxX && need.minY >= b.minY && need.maxY <= b.maxY;
}

/**
 * Whether anything of a wild plant drawn at (x, y) — its shadow, its sprite
 * (mirrored or not, swaying either way) and any pickup cue round it (the
 * breathing ring on the ground and the little leaf above) — could land
 * inside a view of w×h CSS px. Generous by a few pixels.
 */
export function wildPlantOnScreen(x: number, y: number, tile: number, spread: number, sprite: { w: number; h: number; ox: number; oy: number } | null, cue: boolean, w: number, h: number): boolean {
  // Shadow.
  let minX = x - spread;
  let maxX = x + spread;
  let minY = y + tile * 0.04 - spread * 0.4;
  let maxY = y + tile * 0.04 + spread * 0.4;
  if (sprite) {
    // Either way round, and leaning with the wind (a skew of at most 0.08 about its base).
    const lean = Math.max(sprite.oy, sprite.h) * 0.1;
    const side = Math.max(sprite.ox, sprite.w - sprite.ox) + lean;
    const by = y + tile * 0.05;
    minX = Math.min(minX, x - side);
    maxX = Math.max(maxX, x + side);
    minY = Math.min(minY, by - sprite.oy);
    maxY = Math.max(maxY, by - sprite.oy + sprite.h);
  }
  if (cue) {
    minX = Math.min(minX, x - tile * 0.5);
    maxX = Math.max(maxX, x + tile * 0.5);
    minY = Math.min(minY, y - tile * 0.6);
    maxY = Math.max(maxY, y + tile * 0.3);
  }
  const m = 4;
  return maxX > -m && minX < w + m && maxY > -m && minY < h + m;
}

/** The little leaf over a find you've never had in hand, and over the rarest ones. */
const PICKUP_LEAF = '#fff4c2';
const PICKUP_LEAF_RARE = '#ffe28a';

/** Time constant for weather drifting in and out, in ms. */
const WEATHER_FADE_MS = 3500;

/** How a piece of scenery is standing: see Renderer.standingLook. */
interface Standing {
  x: number;
  y: number;
  size: number;
  full: number;
  alpha: number;
  variant: number;
  flip: boolean;
}

/** Everything there is to find or walk up to outdoors, in tiles. */
const LANDMARKS: { x: number; y: number }[] = [
  ...DISCOVERY_SPOTS,
  ...TOOL_PICKUPS,
  ...MINI_GAMES.flatMap((g) => (g.where === 'ranger' ? [] : [{ x: g.where.x - 0.5, y: g.where.y }])),
  { x: GARDEN_TEE_SPOT.x - 0.5, y: GARDEN_TEE_SPOT.y },
];

export class Renderer {
  private lastEllenX = 0;
  private lastEllenY = 0;
  private sprites = new PlantSpriteCache();
  private dpr = 1;
  /** Carpet tiles by look, so a dense region costs one drawImage a tile. */
  private carpets = new Map<string, HTMLCanvasElement>();
  /** What nature grows in every gap: undergrowth tiles by zone and thickness. */
  private verges = new VergeTiles(() => this.dpr);
  /** October's mist, and the warm wash over the ground. */
  private litter = new LeafLitter();
  /** The same undergrowth, with October's leaves fallen into it. */
  private autumnVerges = new VergeTiles(() => this.dpr, scatterLeaves);
  private grade = new Grade();
  /** Classic's light: the hour's colour and a soft fall-off toward the edges. */
  private light = new ClassicLight();
  /** One pixel per ground tile, stretched smooth under the undergrowth so the soil never reads as a chequerboard. */
  private groundField: HTMLCanvasElement | null | undefined;
  /** Drawing October this frame (trees turn, and the rest). */
  private october: OctoberView | null = null;
  /** Trees, shrubs, boulders and flowers, painted once each and blitted. */
  private scenery = new SceneryBank();
  private home = new HomeExterior();
  private room = new RoomArt();
  private clouds = new CloudShadows();
  private sun: Sun = sunAt(12 * 60);
  private lastSceneAt = 0;
  /** How each piece of scenery is standing just now: eased, so nothing pops when Ellen steps behind it. */
  private standings = new Map<Obstacle, Standing>();
  private mysteryCues: Map<string, 'star' | 'eclipse'> | null = null;

  /** A tile's worth of foliage in the colour of what's growing there. Four patterns per look, so it never tiles visibly. */
  private carpetTile(ch: string, hue: number, sat: number, light: number, pale: number, dense: boolean, variant: number, tile: number): HTMLCanvasElement | null {
    const h = Math.round(hue / 8) * 8;
    const sa = Math.round(sat / 15) * 15;
    const li = Math.round(light / 8) * 8;
    const pq = Math.round(pale * 4);
    const px = Math.round(tile);
    const key = `${ch}|${h}|${sa}|${li}|${pq}|${dense ? 1 : 0}|${variant}|${px}|${this.dpr}`;
    const hit = this.carpets.get(key);
    if (hit) return hit;
    if (this.carpets.size > 600) this.carpets.clear();
    const pad = Math.ceil(px * 0.3);
    const size = px + pad * 2;
    const c = document.createElement('canvas');
    c.width = Math.ceil(size * this.dpr);
    c.height = Math.ceil(size * this.dpr);
    const g = c.getContext('2d');
    if (!g) return null;
    g.scale(this.dpr, this.dpr);
    const leaf = CARPET_LEAF[ch] ?? CARPET_LEAF.jungle;
    const n = dense ? leaf.count + 3 : leaf.count - 2;
    const seed = variant * 31 + ch.length;
    for (let k = 0; k < n; k++) {
      const x = pad + hash2(seed + k * 3.7, k * 1.3) * px;
      const y = pad + hash2(k * 2.9, seed - k * 1.7) * px;
      const rot = hash2(seed * 1.1 + k, k * 5.1) * Math.PI;
      const sc = 0.8 + 0.5 * hash2(k * 7.3, seed);
      const dl = (hash2(k, seed + 2) - 0.5) * 16;
      const dh = (hash2(k + 9, seed) - 0.5) * 12;
      const w = px * leaf.w * sc;
      const hh = px * leaf.h * sc;
      g.save();
      g.translate(x, y);
      g.rotate(rot);
      g.fillStyle = `hsl(${h + dh} ${Math.min(100, sa + 5)}% ${Math.max(12, li + dl - 6)}%)`;
      g.beginPath();
      if (leaf.frond) {
        // A frond: a tapered blade with a lighter midrib.
        g.moveTo(-w, 0);
        g.quadraticCurveTo(0, -hh * 1.6, w, 0);
        g.quadraticCurveTo(0, hh * 1.6, -w, 0);
      } else g.ellipse(0, 0, w, hh, 0, 0, Math.PI * 2);
      g.fill();
      // Lit side, so leaves read as leaves and not confetti.
      g.fillStyle = `hsl(${h + dh} ${Math.min(100, sa + 5)}% ${Math.min(80, li + dl + 8)}%)`;
      g.beginPath();
      if (leaf.frond) {
        g.moveTo(-w, 0);
        g.quadraticCurveTo(0, -hh * 1.6, w, 0);
        g.lineTo(-w, 0);
      } else g.ellipse(0, -hh * 0.25, w * 0.85, hh * 0.55, 0, 0, Math.PI * 2);
      g.fill();
      // Variegated plantings keep their cream in the carpet.
      if (pale > 0.05 && hash2(k * 4.1, seed * 2.3) < pale) {
        g.fillStyle = 'rgba(248,240,214,0.85)';
        g.beginPath();
        g.ellipse(w * 0.25, hh * 0.1, w * 0.45, hh * 0.45, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
      if (leaf.petal && k % 3 === 0) {
        g.fillStyle = leaf.petal;
        g.beginPath();
        g.arc(x + w * 0.6, y - hh * 0.8, px * 0.025, 0, Math.PI * 2);
        g.fill();
      }
    }
    this.carpets.set(key, c);
    return c;
  }
  /** Eased 0..1 strength of cloud cover and rain, so weather drifts in and out. */
  private cloudMix = -1;
  private rainMix = -1;
  private lastWeatherAt = 0;

  constructor(private ctx: CanvasRenderingContext2D) {}

  /** Pixels to the CSS pixel while a plate is being painted; otherwise the screen's own. */
  private plateDensity: number | null = null;

  /**
   * The scene painted once into a canvas of its own, for a camera that may
   * see far more than the screen does. Everything is drawn in full, however
   * long it takes, so it's for a single picture, never for every frame.
   */
  *paintPlate(camera: Camera, density: number, state: GameState, obstacles: Obstacle[], now: number, lush: LushField | null, extras: SceneExtras, keepGround = false): Generator<void, HTMLCanvasElement | null> {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(camera.viewW * density);
    canvas.height = Math.ceil(camera.viewH * density);
    const g = canvas.getContext('2d');
    if (!g) return null;
    g.setTransform(density, 0, 0, density, 0, 0);
    this.setWeather(state);
    const screen = this.ctx;
    const builds = this.sprites.maxBuildsPerFrame;
    this.ctx = g;
    this.plateDensity = density;
    const ground = this.groundCache;
    if (!keepGround) this.groundCache = null;
    this.sprites.maxBuildsPerFrame = Infinity;
    try {
      yield* this.outdoorSteps(camera, state, obstacles, now, false, lush, extras);
    } finally {
      this.ctx = screen;
      this.plateDensity = null;
      this.sprites.maxBuildsPerFrame = builds;
      // Unless it's the very view that's coming up, its ground is no use to anyone: let it go, its pixels too, now rather than whenever.
      if (!keepGround) {
        const own = this.groundCache as GroundCache | null;
        if (own) own.canvas.width = 0;
        this.groundCache = ground;
      }
    }
    return canvas;
  }

  clear(color: string) {
    const { ctx } = this;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }

  renderOutdoor(camera: Camera, state: GameState, obstacles: Obstacle[], now: number, crouching = false, lush: LushField | null = null, extras: SceneExtras = NO_EXTRAS) {
    const steps = this.outdoorSteps(camera, state, obstacles, now, crouching, lush, extras);
    while (!steps.next().done);
  }

  /** The valley outdoors, from the ground up, with a place to pause after the ground and after each thing that stands on it. */
  private *outdoorSteps(camera: Camera, state: GameState, obstacles: Obstacle[], now: number, crouching: boolean, lush: LushField | null, extras: SceneExtras): Generator<void, void> {
    const zoneHere = zoneAt(Math.floor(state.player.x), Math.floor(state.player.y));
    this.clear(ZONES[zoneHere].tint);
    this.sprites.beginFrame();
    this.dpr = this.plateDensity ?? Math.min(window.devicePixelRatio || 1, 2);
    const bounds = camera.getViewportTileBounds();
    const inView = (x: number, y: number, pad = 2) => x > bounds.minX - pad && x < bounds.maxX + pad && y > bounds.minY - pad && y < bounds.maxY + pad;

    const oct = extras.october ?? null;
    this.october = oct;
    this.mysteryCues = extras.mysteryCues?.size ? extras.mysteryCues : null;
    // Everything goes by the overgrowth the ground shows, so what's sunk into it and what stands on it always agree.
    if (this.plateDensity === null) lush = this.groundAhead(camera, lush, now);
    yield* this.drawGround(camera, bounds, lush);
    yield;
    this.scenery.beginFrame();
    const sun = sunAt(state.clock.totalMinutes, Math.max(this.cloudMix, this.rainMix, 0));
    this.sun = sun;
    drawCreekSurface(this.ctx, camera, bounds, now, Math.max(0, this.rainMix));
    for (const r of BRIDGES) if (inView(r.x + r.w / 2, r.y, 4)) drawBridgeRail(this.ctx, camera, r, false, sun);
    if (oct) {
      this.litter.drawWash(this.ctx, camera);
      drawPumpkinPatch(this.ctx, camera);
    }
    const gm = state.clock.totalMinutes;
    // The creek's koi, under the surface: dimmer after dark.
    const koiAlpha = isNight(gm) ? 0.35 : 0.8;
    for (const k of riverKoi(now)) {
      if (!inView(k.x, k.y, 1)) continue;
      const p = camera.worldToScreen(k.x * TILE_SIZE, k.y * TILE_SIZE);
      drawKoi(this.ctx, p.x, p.y, k.heading, TILE_SIZE * camera.zoom * 0.5, k.variety, k.seed, now, koiAlpha);
    }
    // Its turtles, on their basking stones or out in the water, and frogs along the banks.
    const tilePx = TILE_SIZE * camera.zoom;
    const night = isNight(gm);
    TURTLE_STONES.forEach((st, i) => {
      if (!inView(st.x, st.y, 1)) return;
      const p = camera.worldToScreen(st.x * TILE_SIZE, st.y * TILE_SIZE);
      drawBaskingStone(this.ctx, p.x, p.y, tilePx * 0.7, i);
    });
    for (const t of riverTurtles(now)) {
      if (!inView(t.x, t.y, 1)) continue;
      const p = camera.worldToScreen(t.x * TILE_SIZE, t.y * TILE_SIZE);
      drawTurtle(this.ctx, t, p.x, p.y, tilePx * 0.5, now, night ? 0.7 : 1);
    }
    // And its one alligator, a friendly old thing.
    const gator = alligatorAt(now, extras.gatorRide ?? null);
    if (inView(gator.x, gator.y, 2)) {
      const p = camera.worldToScreen(gator.x * TILE_SIZE, gator.y * TILE_SIZE);
      drawAlligator(this.ctx, gator, p.x, p.y, tilePx * 2.1, now, night ? 0.75 : 1);
    }
    for (const f of riverFrogs(now, night)) {
      if (!inView(f.x, f.y, 1) || extras.frogsGone?.has(f.seed)) continue;
      const p = camera.worldToScreen(f.x * TILE_SIZE, f.y * TILE_SIZE);
      drawFrog(this.ctx, f, p.x, p.y, tilePx * 0.42, tilePx, night ? 0.75 : 1);
    }
    // A frog that's just got away from Scout: rings spreading where it went in.
    for (const sp of extras.frogSplashes ?? []) {
      const u = (now - sp.start) / 1200;
      if (u < 0 || u >= 1 || !inView(sp.x, sp.y, 1)) continue;
      const p = camera.worldToScreen(sp.x * TILE_SIZE, sp.y * TILE_SIZE);
      this.ctx.strokeStyle = `rgba(220,240,245,${0.7 * (1 - u)})`;
      this.ctx.lineWidth = Math.max(1, tilePx * 0.03);
      for (const k of [1, 0.55]) {
        this.ctx.beginPath();
        this.ctx.ellipse(p.x, p.y, tilePx * 0.45 * u * k + 1, tilePx * 0.2 * u * k + 0.5, 0, 0, Math.PI * 2);
        this.ctx.stroke();
      }
    }
    // Only in the water: something pale, and nothing standing over it.
    if (oct && oct.ghost.mode === 'reflect' && inView(oct.ghost.x, oct.ghost.y, 1)) {
      const g = oct.ghost;
      const p = camera.worldToScreen(g.x * TILE_SIZE, g.y * TILE_SIZE);
      drawGhostReflection(this.ctx, p.x, p.y, tilePx, g.shown, now, g.seed);
    }
    // The moon, in the creek, a little way ahead of wherever you stand.
    if (oct && oct.darkness > 0.4 && inView(42, state.player.y, 0)) {
      const my = state.player.y - 3.2;
      if (isWater(42, Math.floor(my))) {
        const p = camera.worldToScreen(42 * TILE_SIZE, my * TILE_SIZE);
        drawMoonInWater(this.ctx, p.x, p.y, tilePx, Math.min(1, (oct.darkness - 0.4) * 2.5), now);
      }
    }
    // Ground the player has worked: paths and clearings in the order they
    // were made, each newer one lying over what it crosses; beds on top
    // (nothing is ever cut through a bed).
    const worked = [...state.paths.map((p) => ({ at: p.createdAt, path: p })), ...(state.clearings ?? []).map((c) => ({ at: c.createdAt, clearing: c }))].sort((a, b) => a.at - b.at);
    for (const w of worked) {
      if ('clearing' in w && w.clearing) {
        const c = w.clearing;
        if (c.x + c.size < bounds.minX - 2 || c.x > bounds.maxX + 2 || c.y + c.size < bounds.minY - 2 || c.y > bounds.maxY + 2) continue;
        drawGardenClearing(this.ctx, camera, c);
      } else if ('path' in w && w.path) {
        const path = w.path;
        const xs = path.points.filter((_, i) => i % 2 === 0);
        const ys = path.points.filter((_, i) => i % 2 === 1);
        if (Math.max(...xs) < bounds.minX - 2 || Math.min(...xs) > bounds.maxX + 2 || Math.max(...ys) < bounds.minY - 2 || Math.min(...ys) > bounds.maxY + 2) continue;
        drawGardenPath(this.ctx, camera, path, gm);
      }
    }
    for (const bed of state.gardenBeds) {
      if (!inView(bed.x, bed.y, bed.w + bed.h + 2)) continue;
      drawGardenBed(this.ctx, camera, bed, gm);
    }
    this.drawHomeOutside(camera, state, now, sun);
    if (oct) {
      const win = oct.events.find((e) => e.kind === 'window' && e.age >= 0) ?? null;
      drawOctoberHouse(this.ctx, camera, oct.darkness, now, oct.webGrowth, win);
      drawOctoberGreenhouseOutside(this.ctx, camera);
      drawBehindTrees(this.ctx, camera, oct.events);
    }

    // Where the player's own plants stand: a tree in front of one keeps itself small.
    const planted = new Set<number>();
    const standing: { o: Obstacle; look: Standing }[] = [];

    // Everything that stands up off the ground is depth-sorted together, so
    // Ellen can walk behind a big monstera and in front of a small one.
    const drawables: Drawable[] = [];
    // What only stands there, leaning in the wind: in a grown valley it's kept in layers (see Canopy).
    const stills: Drawable[] = [];
    const movingId = extras.tools.kind === 'plant' ? extras.tools.plantId : null;
    this.collectPlants(camera, state, lush, now, movingId, inView, stills, planted);
    const plants = stills.length;
    // The standing scenery: every shadow goes down first, then each thing is sorted in with everyone else.
    const dt = Math.min(100, Math.max(0, now - this.lastSceneAt));
    this.lastSceneAt = now;
    for (const o of obstacles) {
      if (!inView(o.x, o.y, 3) || extras.cleared.has(`${o.x},${o.y}`)) continue;
      const lushHere = lush ? lush.lush[o.y * GRID_W + o.x] : 0;
      if (oct && (o.kind === 'tree' || o.kind === 'bush')) {
        this.drawObstacle(camera, o, lushHere, now);
        continue;
      }
      const look = this.standingLook(o, state, planted, dt);
      standing.push({ o, look });
      stills.push({ y: look.y, draw: () => this.drawObstacle(camera, o, lushHere, now, look) });
    }
    for (const { o, look } of standing) this.drawObstacleShadow(camera, o, look, sun);
    this.drawFigureShadows(camera, state, sun);
    const clumps = extras.foxtail?.standing ?? state.foxtail;
    this.collectFixtures(camera, state, clumps, now, inView, stills);
    // While arranging outdoors, a piece being dragged is drawn where the finger has it.
    const yard = extras.tools.kind === 'yard' ? extras.tools : null;
    const decor: PlacedDecor[] = state.decor.map((d) => (yard?.drag?.id === d.id ? { ...d, x: yard.drag.x, y: yard.drag.y } : d));
    if (yard?.pending) decor.push({ id: '__pending', decorId: yard.pending.decorId, x: yard.pending.x, y: yard.pending.y, rot: yard.pending.rot, ...(yard.pending.decorId === 'gardenPond' ? nextPondSize(state) : {}) });
    const stall = yard?.drag?.id === STALL_ID ? { ...stallRect(state), x: yard.drag.x, y: yard.drag.y } : stallRect(state);
    // Nothing in the yard moves but what's in your hand, and what lives in a pond.
    const [pondsAndHeld, standingDecor] = yard ? [decor, []] : [decor.filter((d) => d.decorId === 'gardenPond'), decor.filter((d) => d.decorId !== 'gardenPond')];
    this.collectYard(camera, state, pondsAndHeld, yard ? stall : null, now, inView, drawables);
    this.collectYard(camera, state, standingDecor, yard ? null : stall, now, inView, stills);
    // The little games' set-ups: the stone cairn, the maze arch, the bucket of sticks, the lily pads…
    const bloom = Math.min(1, Object.keys(state.collection).length / 24);
    for (const g of MINI_GAMES) {
      if (g.where === 'ranger' || !inView(g.where.x, g.where.y, 2)) continue;
      const at = g.where;
      drawables.push({
        y: at.y,
        draw: () => {
          const s = camera.worldToScreen(at.x * TILE_SIZE, at.y * TILE_SIZE);
          drawMiniGameProp(this.ctx, g.id, s.x, s.y, TILE_SIZE * camera.zoom, now, bloom);
        },
      });
    }
    for (const tp of TOOL_PICKUPS) {
      if (state.tools[tp.tool] || !inView(tp.x, tp.y)) continue;
      drawables.push({ y: tp.y + 0.5, draw: () => this.drawLanternPickup(camera, tp.x + 0.5, tp.y + 0.5, now) });
    }
    this.foxtail.collect(() => this.ctx, camera, [], extras.foxtail?.rising ?? [], state.player, now, this.dpr, inView, drawables);
    if (state.fox.visible && !state.player.inGreenhouse) {
      const fade = foxFade(state);
      drawables.push({ y: state.fox.y, id: 'fox', draw: () => this.atScale(camera, state.fox.x, state.fox.y, CHARACTER_SCALE.fox, () => drawFoxArt(this.ctx, camera, state.fox, now, fade)) });
    }
    for (const f of state.foxFinds) {
      if (!inView(f.x, f.y)) continue;
      const near = Math.hypot(f.x - state.player.x, f.y - state.player.y) < 3.5;
      if (f.kind === 'curiosity') {
        drawables.push({ y: f.y, draw: () => drawFoxFindCuriosity(this.ctx, camera, f, now, near) });
      } else if (f.defId && f.variantId) {
        const defId = f.defId;
        const variantId = f.variantId;
        drawables.push({
          y: f.y,
          draw: () => {
            const s = camera.worldToScreen(f.x * TILE_SIZE, f.y * TILE_SIZE);
            const tile = TILE_SIZE * camera.zoom;
            this.drawPlantSprite(s.x, s.y + tile * 0.05, tile, defId, variantId, 2.4, f.seed, 'ground', now);
            drawFindCover(this.ctx, camera, f.x, f.y, f.seed % 97);
            if (near) drawNearGlint(this.ctx, s.x, s.y - tile * 0.4, tile, now);
          },
        });
      }
    }
    const tools = extras.tools;
    if (tools.kind === 'plant') {
      const pm = tools;
      // The plant being moved isn't drawn where it was while it's in your hands.
      drawables.push({
        y: pm.y + 0.01,
        draw: () =>
          drawPlantPreview(
            this.ctx,
            camera,
            pm,
            (sx, sy, alpha) => {
              this.ctx.globalAlpha = alpha;
              this.drawPlantSprite(sx, sy + TILE_SIZE * camera.zoom * 0.05, TILE_SIZE * camera.zoom, pm.ghost.defId, pm.ghost.variantId, stageFloat(pm.ghost.growth), pm.ghost.seed, 'ground', now);
              this.ctx.globalAlpha = 1;
            },
            now
          ),
      });
    }
    // Riding in the truck, Scout is drawn with it, in the back.
    const scoutRiding = !!state.truck && !!state.player.riding;
    if (!scoutRiding) drawables.push({ y: state.scout.y, id: 'scout', draw: () => this.atScale(camera, state.scout.x, state.scout.y, CHARACTER_SCALE.scout, () => this.drawScout(camera, state.scout, now)) });
    const moving = Math.hypot(state.player.x - this.lastEllenX, state.player.y - this.lastEllenY) > 0.001;
    this.lastEllenX = state.player.x;
    this.lastEllenY = state.player.y;
    const held = extras.held ?? null;
    const brushing = clumps.some(([x, y]) => Math.abs(x - state.player.x) < 1 && Math.abs(y - state.player.y) < BRUSHING_REACH);
    if (extras.kiss && state.scott.zone !== 'greenhouse') {
      const kiss = extras.kiss;
      drawables.push({ y: state.player.y, id: 'ellen', reach: brushing ? BRUSHING_REACH : 0, draw: () => this.drawKiss(camera, state, kiss, now) });
    } else {
      if (state.scott.zone !== 'greenhouse' && state.scott.activity !== 'driving') {
        drawables.push({ y: state.scott.y, id: 'scott', draw: () => this.atScale(camera, state.scott.x, state.scott.y, CHARACTER_SCALE.scott, () => this.drawScott(camera, state.scott, now, scottHasJoint(state))) });
      }
      if (state.truck && state.player.riding) {
        const t = state.truck;
        drawables.push({
          y: state.player.y + 0.05,
          id: 'ellen',
          draw: () => {
            // Head-on, she's behind the cab; otherwise he stands in the bed, legs hidden by its sides.
            if (t.facing === 'down') this.drawScoutInBed(camera, t, now, moving);
            this.drawTruck(camera, t, now, true, moving);
            if (t.facing !== 'down') this.drawScoutInBed(camera, t, now, moving);
          },
        });
      } else {
        drawables.push({ y: state.player.y, id: 'ellen', reach: brushing ? BRUSHING_REACH : 0, draw: () => this.atScale(camera, state.player.x, state.player.y, CHARACTER_SCALE.ellen, () => this.drawEllen(camera, state.player.x, state.player.y, held && !moving ? 'down' : state.player.facing, now, moving, crouching && !held, held)) });
      }
    }
    // The truck, parked — or out on the road with Scott at the wheel.
    if (state.truck && !state.player.riding && inView(state.truck.x, state.truck.y, 3)) {
      const t = state.truck;
      const scottAtWheel = state.scott.activity === 'driving';
      drawables.push({ y: t.y + 0.05, id: 'truck', draw: () => this.drawTruck(camera, t, now, scottAtWheel, scottAtWheel, scottAtWheel ? 'scott' : 'ellen') });
    }
    if (oct) this.octoberDrawables(camera, state, oct, drawables, inView, now);
    // Not while a plant's being moved: it must be in its new place the moment it's let go.
    if (this.plateDensity === null && tools.kind === 'plant') this.canopy.drop();
    const canopy = this.plateDensity === null && tools.kind !== 'plant' ? this.canopyFor(camera, state, lush, now, plants, stills, standing, drawables, clumps, standingDecor, yard ? null : stall) : null;
    if (canopy) this.drawInLayers(canopy, camera, stills, drawables, clumps, state, now, inView);
    else {
      drawables.push(...stills);
      drawables.sort(byDepth);
      for (const d of drawables) {
        d.draw();
        yield;
      }
    }
    if (oct) {
      for (const e of oct.events) {
        if (e.kind === 'rustle') drawRustle(this.ctx, camera, e);
        else if (e.kind === 'fogPuff') this.litter.drawFogPuff(this.ctx, camera, e, now);
      }
    }

    // Tool previews for marking out ground sit on top of the scene so they're never lost under foliage.
    if (tools.kind === 'bed') {
      const spec = tools.a && tools.b ? this.bedSpecOf(tools) : null;
      if (spec) drawBedPreview(this.ctx, camera, spec, tools.block, bedCost(state, spec.w, spec.h), state.coins);
    } else if (tools.kind === 'path') {
      if (tools.points.length >= 2) drawPathPreview(this.ctx, camera, tools.points, tools.preview, PATH_WIDTH);
    } else if (tools.kind === 'clear' && tools.a && tools.b) {
      const spec = clearingSpecOf(tools.a, tools.b, tools.shape);
      if (spec.size > 0) drawClearingPreview(this.ctx, camera, spec, tools.preview, state.coins);
    }
    if (yard) {
      const pieces: YardPiece[] = [{ id: STALL_ID, kind: 'stall', x: stall.x, y: stall.y }, ...decor.map((d) => ({ id: d.id, kind: d.decorId, x: d.x, y: d.y, rot: d.rot ?? 0, size: d.w && d.h ? { w: d.w, h: d.h } : undefined }))];
      this.drawYardOverlay(camera, yard, pieces);
    }
    const nowMs = performance.now();
    for (const f of extras.flourishes) drawFlourish(this.ctx, camera, f, nowMs);
    if (extras.glints?.length) this.drawGlints(camera, extras.glints, nowMs);

    // A plate is a still: whatever flies, drifts or falls goes over it, moving, as it's shown.
    if (this.plateDensity === null) this.drawAir(camera, state, now);
    if (!oct) {
      this.clouds.draw(this.ctx, camera, now, daylightFactor(gm) * (1 - Math.max(this.cloudMix, this.rainMix)));
      const at = camera.worldToScreen(state.player.x * TILE_SIZE, (state.player.y - 0.4) * TILE_SIZE);
      this.light.draw(this.ctx, camera, gm, this.cloudMix, { x: at.x / camera.viewW, y: at.y / camera.viewH });
    }
    if (oct) {
      this.litter.drawFog(this.ctx, camera, bounds, oct.darkness, now);
      this.grade.draw(this.ctx, camera, oct.darkness);
      // String lights, over the eaves and the bridges: drawn after dark falls, so they shine through it.
      const tile = TILE_SIZE * camera.zoom;
      const lit = lanternsLit(oct.darkness) ? Math.min(1, oct.darkness * 1.3) : 0;
      STRING_LIGHTS.forEach((line, i) => {
        if (!line.some((p) => inView(p.x, p.y, 3))) return;
        drawStringLights(this.ctx, line.map((p) => camera.worldToScreen(p.x * TILE_SIZE, p.y * TILE_SIZE)), tile, lit, now, i, { w: camera.viewW, h: camera.viewH });
      });
    }
    this.drawNightLights(camera, state, bounds, now);
    if (oct) {
      drawNightAir(this.ctx, camera, bounds, oct.darkness, now);
      drawBats(this.ctx, camera, [{ x: 72.5, y: 32.5 }, { x: 22, y: 14 }, { x: 60, y: 12 }, { x: 64, y: 31 }, { x: 12, y: 50 }], oct.darkness, now);
      drawBatSwarm(this.ctx, camera.viewW, camera.viewH, oct.darkness, now, (x, y, sz, ph) => drawBat(this.ctx, x, y, sz, ph));
      if (oct.darkness > 0.45) {
        const tile = TILE_SIZE * camera.zoom;
        for (const at of [PORCH_LANTERN, LANTERN_POSTS[0], LANTERN_POSTS[2]]) {
          if (!inView(at.x, at.y, 2)) continue;
          const lx = at === PORCH_LANTERN ? at.x : at.x + 0.16;
          const ly = at === PORCH_LANTERN ? at.y + 0.05 : at.y - 1.0;
          const p = camera.worldToScreen(lx * TILE_SIZE, ly * TILE_SIZE);
          drawMoth(this.ctx, p.x, p.y, tile, now, at.x);
        }
      }
    }
    this.drawFade(extras.fade);
  }

  /** The player's own plants, where they stand. */
  private collectPlants(camera: Camera, state: GameState, lush: LushField | null, now: number, movingId: string | null, inView: InView, out: Drawable[], planted?: Set<number>) {
    for (const p of Object.values(state.plants)) {
      if (p.location.kind !== 'wild' || !inView(p.location.x, p.location.y, 3) || p.id === movingId) continue;
      const loc = p.location;
      const lushHere = lush ? Math.min(1, lush.lush[Math.floor(loc.y) * GRID_W + Math.floor(loc.x)] / 0.9) : 0;
      if (drawnAsCarpet(p, lushHere)) continue;
      planted?.add(Math.floor(loc.y) * GRID_W + Math.floor(loc.x));
      out.push({ y: loc.y, draw: () => this.drawWildPlant(camera, state, p, loc.x, loc.y, now) });
    }
  }

  /** What else has its place and keeps it: bridge rails, wild patches, plaques, the first tee, and the foxtail. */
  private collectFixtures(camera: Camera, state: GameState, clumps: readonly FoxtailClump[], now: number, inView: InView, out: Drawable[]) {
    const sun = this.sun;
    const first = out.length;
    for (const r of BRIDGES) {
      if (inView(r.x + r.w / 2, r.y + r.h, 4)) out.push({ y: r.y + r.h + 0.04, draw: () => drawBridgeRail(this.ctx, camera, r, true, sun) });
    }
    for (const spot of DISCOVERY_SPOTS) {
      if (!inView(spot.x, spot.y)) continue;
      out.push({ y: spot.y + 0.5, draw: () => this.drawSpot(camera, state, spot, now) });
    }
    // The first tee of Scott's garden course, under the oaks.
    if (inView(GARDEN_TEE_SPOT.x, GARDEN_TEE_SPOT.y, 2)) {
      const at = GARDEN_TEE_SPOT;
      out.push({
        y: at.y,
        draw: () => {
          const s = camera.worldToScreen(at.x * TILE_SIZE, at.y * TILE_SIZE);
          drawGardenTee(this.ctx, s.x, s.y, TILE_SIZE * camera.zoom, now);
        },
      });
    }
    for (const r of Object.values(state.regions)) {
      if (!r || !inView(r.x, r.y)) continue;
      out.push({ y: r.y, draw: () => this.drawPlaque(camera, r.x, r.y, r.name) });
    }
    this.foxtail.collect(() => this.ctx, camera, clumps, [], state.player, now, this.dpr, inView, out);
    for (let i = first; i < out.length; i++) out[i].roomy = true;
  }

  /** Garden pieces, and the stall if it's given. */
  private collectYard(camera: Camera, state: GameState, decor: readonly PlacedDecor[], stall: Rect | null, now: number, inView: InView, out: Drawable[]) {
    for (const d of decor) {
      if (!inView(d.x, d.y)) continue;
      // A trellis stands just behind whatever is climbing it.
      out.push({ y: d.decorId === 'gardenTrellis' ? d.y - 0.1 : d.y, roomy: true, draw: () => this.turnDecor(camera, d, (p) => this.drawDecor(camera, p, state, now)) });
    }
    if (!stall || !inView(stall.x, stall.y, 4)) return;
    const stallRot = state.stall.rot ?? 0;
    out.push({
      y: stall.y + 0.8,
      roomy: true,
      draw: () => {
        // Turned round, the stall is mirrored — all but its sign, which still reads the right way.
        if (!stallRot) return this.drawMarketStall(camera, state, now, stall);
        const c = camera.worldToScreen((stall.x + stall.w / 2) * TILE_SIZE, (stall.y + stall.h / 2) * TILE_SIZE);
        this.withTurn(c.x, c.y, 'mirror', stallRot, () => this.drawMarketStall(camera, state, now, stall, false));
        const tile = TILE_SIZE * camera.zoom;
        const tl = camera.worldToScreen(stall.x * TILE_SIZE, stall.y * TILE_SIZE);
        drawMarketSign(this.ctx, tl.x + (stall.w * tile) / 2, tl.y - tile * 0.62 - tile * 0.3, stall.w * tile + tile * 0.1, tile);
      },
    });
  }

  private canopy = new Canopy();
  /** The layer being painted just now, told how far up and down it's been painted. */
  private painting: CanopyLayer | null = null;

  private painted = false;

  private touch(top: number, bottom: number) {
    if (!this.painting) return;
    this.painted = true;
    this.painting.top = Math.min(this.painting.top, top);
    this.painting.bottom = Math.max(this.painting.bottom, bottom);
  }

  /** The standing garden in layers, with this frame's share of the next ones painted; null if it's to be drawn outright. */
  private canopyFor(camera: Camera, state: GameState, lush: LushField | null, now: number, plants: number, stills: Drawable[], standing: { o: Obstacle; look: Standing }[], movers: Drawable[], clumps: readonly FoxtailClump[], decor: readonly PlacedDecor[], stall: Rect | null): CanopySet | null {
    let things: Drawable[] = [];
    return this.canopy.frame({
      camera,
      dpr: this.dpr,
      key: `${camera.zoom}|${camera.viewW}|${camera.viewH}|${this.dpr}|${this.october ? 1 : 0}`,
      now,
      ground: this.groundCache && { x: this.groundCache.camX, y: this.groundCache.camY },
      plants,
      movers,
      plan: (at, most) => ({ bands: planBands(at, stills.map((s) => s.y), most), clumps: clumps.length }),
      paint: (set, seenAt) => {
        const wide = set.camera;
        const b = wide.getViewportTileBounds();
        const inView: InView = (x, y, pad = 2) => x > b.minX - pad && x < b.maxX + pad && y > b.minY - pad && y < b.maxY + pad;
        this.collectPlants(wide, state, lush, seenAt, null, inView, things);
        for (const { o, look } of standing) {
          const lushHere = lush ? lush.lush[o.y * GRID_W + o.x] : 0;
          things.push({ y: look.y, draw: () => this.drawObstacle(wide, o, lushHere, seenAt, look) });
        }
        this.collectFixtures(wide, state, clumps.slice(0, set.clumps), seenAt, inView, things);
        this.collectYard(wide, state, decor, stall, seenAt, inView, things);
        things = things.filter((d) => bandAt(set.bands, d.y) < 0).sort(byDepth);
        return this.paintLayers(set, things);
      },
    });
  }

  private *paintLayers(set: CanopySet, things: Drawable[]): Generator<void, void> {
    const { zoom, viewH } = set.camera;
    const tile = TILE_SIZE * zoom;
    for (const d of things) {
      const layer = set.layers[layerAt(set.bands, d.y)];
      const screen = this.ctx;
      this.ctx = layer.ctx;
      this.painting = layer;
      const s = set.camera.worldToScreen(0, d.y * TILE_SIZE);
      if (d.roomy) this.touch(Math.max(0, s.y - tile * 4), Math.min(viewH, s.y + tile * 2));
      try {
        d.draw();
      } finally {
        this.ctx = screen;
        this.painting = null;
      }
      if (this.painted) yield;
      this.painted = false;
    }
  }

  /** The scene from its layers: each one laid down, then whatever moves in front of it, and what stands right by that. */
  private drawInLayers(set: CanopySet, camera: Camera, stills: Drawable[], movers: Drawable[], clumps: readonly FoxtailClump[], state: GameState, now: number, inView: InView) {
    // What's drawn on top of each layer.
    const live: Drawable[][] = set.layers.map(() => []);
    for (const d of stills) {
      const i = bandAt(set.bands, d.y);
      if (i >= 0) live[i].push(d);
    }
    // Foxtail that's come up since they were painted.
    if (clumps.length > set.clumps) this.foxtail.collect(() => this.ctx, camera, clumps.slice(set.clumps).filter(([, y]) => bandAt(set.bands, y) < 0), [], state.player, now, this.dpr, inView, movers);
    for (const d of movers) live[nearestBand(set.bands, d.y)].push(d);
    set.layers.forEach((l, i) => {
      showLayer(this.ctx, set, l, camera, this.dpr);
      for (const d of live[i].sort(byDepth)) d.draw();
    });
  }

  /** What's in the air: the butterflies and bees, whatever's drifting, and the weather. */
  drawAir(camera: Camera, state: GameState, now: number) {
    const zone = zoneAt(Math.floor(state.player.x), Math.floor(state.player.y));
    this.drawPollinators(camera, state, camera.getViewportTileBounds(), now);
    this.drawAmbientParticles(camera, zone, state.weather.condition, now);
    if (this.october) drawDriftingLeaves(this.ctx, camera, zone, now, state.weather.condition === 'clear' ? 1 : 2);
    this.drawWeatherOverlay(camera, state, now);
  }

  /** October's things that stand in the scene, sorted in with everything else. */
  private octoberDrawables(camera: Camera, state: GameState, oct: OctoberView, drawables: Drawable[], inView: (x: number, y: number, pad?: number) => boolean, now: number) {
    const ctx = this.ctx;
    const tile = TILE_SIZE * camera.zoom;
    const lit = lanternsLit(oct.darkness);
    for (const p of oct.pumpkins) {
      if (!inView(p.x, p.y, 1)) continue;
      drawables.push({
        y: p.y,
        draw: () => {
          const s = camera.worldToScreen(p.x * TILE_SIZE, p.y * TILE_SIZE);
          drawPumpkin(ctx, s.x, s.y, tile, p.size, p.face, p.face && lit ? oct.darkness * oct.lanternLevel : 0, now, p.seed);
        },
      });
    }
    LANTERN_POSTS.forEach((lp, i) => {
      if (!inView(lp.x, lp.y, 2)) return;
      drawables.push({
        y: lp.y,
        draw: () => {
          const s = camera.worldToScreen(lp.x * TILE_SIZE, lp.y * TILE_SIZE);
          drawLanternPost(ctx, s.x, s.y, tile, lit ? oct.lanternLevel : 0, now, i);
        },
      });
    });
    for (const d of HALLOWEEN_DECOR) {
      if (!inView(d.x, d.y, 2)) continue;
      drawables.push({ y: d.kind === 'crow' ? 32 : d.y, draw: () => {
        const s = camera.worldToScreen(d.x * TILE_SIZE, d.y * TILE_SIZE);
        drawHalloweenDecor(ctx, d.kind, s.x, s.y, tile, lit ? oct.darkness : 0, now, d.v);
      } });
    }
    for (const o of OLD_THINGS) {
      if (!inView(o.x, o.y, 2)) continue;
      drawables.push({ y: o.y, draw: () => {
        const s = camera.worldToScreen(o.x * TILE_SIZE, o.y * TILE_SIZE);
        drawOldThing(ctx, o.kind, s.x, s.y, tile, now);
      } });
    }
    if (oct.blackCat > 0.01 && inView(BLACK_CAT_SPOT.x, BLACK_CAT_SPOT.y, 1)) {
      drawables.push({ y: BLACK_CAT_SPOT.y, draw: () => {
        const s = camera.worldToScreen(BLACK_CAT_SPOT.x * TILE_SIZE, BLACK_CAT_SPOT.y * TILE_SIZE);
        drawBlackCat(ctx, s.x, s.y, tile, oct.blackCat, now, state.player.x < BLACK_CAT_SPOT.x);
      } });
    }
    const owl = oct.owl;
    if (owl && inView(owl.x, owl.y, 2)) {
      drawables.push({ y: owl.y + 0.9, draw: () => {
        const s = camera.worldToScreen(owl.x * TILE_SIZE, owl.y * TILE_SIZE);
        drawOwl(ctx, s.x, s.y, tile, (state.player.x - owl.x) / 4, owl.alpha, now);
      } });
    }
    const g = oct.ghost;
    if (g.mode !== 'away' && g.mode !== 'reflect' && g.mode !== 'greenhouse' && inView(g.x, g.y, 2)) {
      drawables.push({ y: g.y, draw: () => {
        const s = camera.worldToScreen(g.x * TILE_SIZE, g.y * TILE_SIZE);
        drawGhostFigure(ctx, s.x, s.y, tile, g.shown, now, { looking: g.looking, waving: g.waving, seed: g.seed, flower: mysteryStage(state, 'moonflower') >= 1 });
      } });
    }
    for (const e of oct.events) {
      if (e.kind !== 'watcher' && e.kind !== 'visitor' && e.kind !== 'shadowFox' && e.kind !== 'lantern' && e.kind !== 'silhouette') continue;
      drawables.push({ y: e.kind === 'silhouette' ? -1 : e.y, draw: () => drawStandingEvent(ctx, camera, e, now) });
    }
  }

  /** October's lights in the dark: lantern posts, the porch, the jack-o'-lanterns, and what else is out there. */
  private octoberLights(camera: Camera, oct: OctoberView, now: number, glow: (wx: number, wy: number, r: number, color: [number, number, number], a: number) => void) {
    const level = oct.lanternLevel;
    for (const lp of LANTERN_POSTS) glow(lp.x + 0.16, lp.y - 1.0, 2.4, [255, 186, 96], 0.5 * level);
    glow(PORCH_LANTERN.x, PORCH_LANTERN.y + 0.1, 2.2, [255, 190, 100], 0.55 * level);
    for (const p of oct.pumpkins) if (p.face) glow(p.x, p.y - 0.05, 1.5 * p.size, [255, 150, 50], 0.5 * level);
    for (const d of HALLOWEEN_DECOR) {
      const l = DECOR_LIGHT[d.kind];
      if (l) glow(d.x, d.y - 0.25, l[1], l[0], l[2] * level);
    }

    DISTANT_LIGHTS.forEach((d, i) => {
      const l = distantLightLevel(i, now);
      if (l > 0.01) glow(d.x, d.y, 0.8, [200, 230, 170], 0.5 * l);
    });
    if (oct.ghost.mode !== 'away' && oct.ghost.mode !== 'greenhouse') glow(oct.ghost.x, oct.ghost.y - 0.45, 1.4, [190, 210, 255], 0.25 * oct.ghost.shown);
    drawEventLights(this.ctx, camera, oct.events, now, glow);
  }

  private bedSpecOf(tools: Extract<ToolMode, { kind: 'bed' }>) {
    const a = tools.a!;
    const b = tools.b!;
    const q = (v: number) => Math.round(v * 4) / 4;
    return { x: q(Math.min(a.x, b.x)), y: q(Math.min(a.y, b.y)), w: q(Math.abs(b.x - a.x)), h: q(Math.abs(b.y - a.y)), shape: tools.shape };
  }

  /** A soft dip to dark as you step through a door, so rooms feel joined rather than swapped. */
  private drawFade(fade: number) {
    if (fade <= 0) return;
    const { ctx } = this;
    ctx.fillStyle = `rgba(14,10,6,${Math.min(1, fade) * 0.85})`;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }

  /**
   * Ground colour comes from smooth value noise sampled along each zone's
   * palette, so neighbouring tiles differ gently instead of reading as a
   * checkerboard; tiles bordering another zone lean toward its colour to
   * soften the straight seams. Small per-zone detail (grass blades, leaf
   * litter, moss, pebbles) is batched into one path per layer.
   */
  /**
   * The ground as last painted: everything but the water holds still, so it's
   * painted once into its own canvas a couple of tiles wider than the view
   * and simply slid along under the camera, repainted when the view nears
   * its edge or anything it shows changes (zoom, the overgrowth, the look).
   */
  private groundCache: GroundCache | null = null;
  /** The ground that takes over from it, being painted a little each frame. */
  private nextGround: { steps: Generator<void, GroundCache | null>; key: string; share: number; done: number } | null = null;
  private spareGround: HTMLCanvasElement | null = null;
  private groundTook = 60;
  private groundSeen = { x: 0, y: 0, now: 0 };

  private groundKey(camera: Camera): string {
    return `${TILE_SIZE * camera.zoom}|${camera.viewW}|${camera.viewH}|${this.dpr}|${this.october ? 1 : 0}`;
  }

  /**
   * Painting the whole ground takes far longer than a frame has, and out for
   * a walk it's wanted every couple of steps: so it's begun a tile before
   * the edge would show, for where she's heading, and painted a little each
   * frame behind the one she's on. Returns the overgrowth the ground in use
   * was painted for, a moment behind what's asked if that has just changed.
   */
  private groundAhead(camera: Camera, lush: LushField | null, now: number): LushField | null {
    const key = this.groundKey(camera);
    const seen = this.groundSeen;
    const dt = now - seen.now;
    const [vx, vy] = dt > 0 ? [(camera.x - seen.x) / dt, (camera.y - seen.y) / dt] : [0, 0];
    this.groundSeen = { x: camera.x, y: camera.y, now };
    let gc = this.groundCache;
    // Another zoom, or been away: there's nothing to go on from, so it's painted outright.
    if (!gc || gc.key !== key || !(dt >= 0 && dt < 400)) {
      this.nextGround = null;
      return lush;
    }
    const serves = (pad: number) => groundCacheCovers(gc!, key, gc!.lush, camera.getViewportTileBounds(pad));
    if (!this.nextGround && (gc.lush !== lush || !serves(2))) {
      const frame = Math.min(50, Math.max(8, dt));
      const speed = Math.hypot(vx, vy);
      const frames = Math.max(3, Math.min(GROUND_FRAMES, speed > 0 ? Math.floor((0.75 * TILE_SIZE) / speed / frame) : GROUND_FRAMES));
      const lead = Math.min(frames * frame, speed > 0 ? TILE_SIZE / speed : 0);
      // Whole pixels from the ground it follows, or every blade would shift as it takes over.
      const from = (at: number, was: number) => was + Math.round((at - was) * camera.zoom) / camera.zoom;
      const ahead = new Camera();
      Object.assign(ahead, { x: from(camera.x + vx * lead, gc.camX), y: from(camera.y + vy * lead, gc.camY), zoom: camera.zoom, viewW: camera.viewW, viewH: camera.viewH });
      this.spareGround ??= document.createElement('canvas');
      this.nextGround = { steps: this.paintGroundCache(ahead, ahead.getViewportTileBounds(), lush, key, this.spareGround), key, share: Math.ceil(this.groundTook / frames), done: 0 };
    }
    const next = this.nextGround;
    if (next) {
      // The rest of it at once, if she's got to the edge first.
      const share = serves(1) ? next.share : Infinity;
      for (let i = 0; i < share; i++) {
        const step = next.steps.next();
        next.done++;
        if (!step.done) continue;
        this.nextGround = null;
        this.groundTook = next.done;
        if (step.value) {
          this.spareGround = gc.canvas;
          this.groundCache = gc = step.value;
        }
        break;
      }
    }
    return serves(1) ? gc.lush : lush;
  }
  private foxtail = new FoxtailArt();

  private *drawGround(camera: Camera, bounds: TileBounds, lush: LushField | null): Generator<void, void> {
    const { ctx } = this;
    const key = this.groundKey(camera);
    let gc = this.groundCache;
    if (!gc || !groundCacheCovers(gc, key, lush, camera.getViewportTileBounds(1))) {
      const canvas = this.groundCache?.canvas ?? (typeof document !== 'undefined' ? document.createElement('canvas') : null);
      gc = this.groundCache = canvas && (yield* this.paintGroundCache(camera, bounds, lush, key, canvas));
    }
    if (!gc) {
      // No offscreen canvas to be had: paint straight onto the screen, as ever.
      yield* this.paintGround(ctx, camera, bounds, lush);
      return;
    }
    // How far the view has slid since the ground was painted, snapped to whole
    // device pixels so the painted layer is never resampled (never blurred).
    const dpr = this.dpr;
    const dx = Math.round((gc.camX - camera.x) * camera.zoom * dpr) / dpr;
    const dy = Math.round((gc.camY - camera.y) * camera.zoom * dpr) / dpr;
    const m = ctx.getTransform();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(gc.canvas, Math.round(m.a * (gc.left + dx) + m.e), Math.round(m.d * (gc.top + dy) + m.f));
    ctx.setTransform(m);
    // Leave the brush exactly as painting the ground by hand would have: what's drawn next may lean on it.
    const end = gc.end;
    ctx.fillStyle = end.fillStyle;
    ctx.strokeStyle = end.strokeStyle;
    ctx.lineWidth = end.lineWidth;
    ctx.lineCap = end.lineCap;
    if (end.alphaReset) ctx.globalAlpha = 1;
  }

  /** Paints the ground for `bounds` into an offscreen layer. */
  private *paintGroundCache(camera: Camera, bounds: TileBounds, lush: LushField | null, key: string, canvas: HTMLCanvasElement): Generator<void, GroundCache | null> {
    const tile = TILE_SIZE * camera.zoom;
    // Room for growth leaning past the outermost tiles.
    const pad = Math.ceil(tile * 0.4) + 2;
    const tl = camera.worldToScreen(bounds.minX * TILE_SIZE, bounds.minY * TILE_SIZE);
    const br = camera.worldToScreen((bounds.maxX + 1) * TILE_SIZE, (bounds.maxY + 1) * TILE_SIZE);
    const left = Math.floor(tl.x) - pad;
    const top = Math.floor(tl.y) - pad;
    const w = Math.ceil(br.x) + pad + 2 - left;
    const h = Math.ceil(br.y) + pad + 2 - top;
    const dpr = this.dpr;
    const cw = Math.ceil(w * dpr);
    const ch = Math.ceil(h * dpr);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    const g = canvas.getContext('2d');
    if (!g) return null;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.clearRect(0, 0, cw, ch);
    g.setTransform(dpr, 0, 0, dpr, -left * dpr, -top * dpr);
    const alphaReset = yield* this.paintGround(g, camera, bounds, lush);
    const end = { fillStyle: g.fillStyle, strokeStyle: g.strokeStyle, lineWidth: g.lineWidth, lineCap: g.lineCap, alphaReset };
    return { canvas, key, lush, bounds: { ...bounds }, camX: camera.x, camY: camera.y, left, top, end };
  }

  private groundFieldCanvas(w: number, h: number): HTMLCanvasElement | null {
    if (this.groundField === undefined) {
      const c = typeof document !== 'undefined' ? document.createElement('canvas') : null;
      // No 2D context to be had (tests, very old browsers): the ground is painted tile by tile instead.
      this.groundField = c && c.getContext('2d') ? c : null;
    }
    const c = this.groundField;
    if (!c) return null;
    // Exactly the size of the field: a stale pixel past its edge would bleed into the blend.
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    return c;
  }

  /**
   * The ground itself, tile by tile, with the creek and its bridges laid
   * into it, a row or a handful of tiles between each place to pause.
   * Returns whether it left globalAlpha set back to 1.
   */
  private *paintGround(ctx: CanvasRenderingContext2D, camera: Camera, bounds: TileBounds, lush: LushField | null): Generator<void, boolean> {
    let alphaReset = false;
    const tile = TILE_SIZE * camera.zoom;
    const size = Math.ceil(tile) + 1;
    const blobs: Partial<Record<GroundDetail, Path2D>> = {};
    // Ground cover under the player's plantings: leaf litter and runners,
    // plus petals or glints depending on what's been planted there.
    const coverDark = new Path2D();
    const coverLight = new Path2D();
    const petals: Record<string, Path2D> = {};
    const carpetTiles: { sx: number; sy: number; li: number; ch: string; dense: boolean; variant: number; alpha: number }[] = [];
    // Nature's own undergrowth on every open tile: thick in the gaps between
    // the player's plants, thinning out under a carpet of their foliage.
    const vergeTiles: { sx: number; sy: number; zone: ZoneId; level: VergeLevel; variant: number; shore: boolean; alpha: number }[] = [];
    const petalColors: Record<string, string> = {
      flower: 'rgba(250,244,236,0.85)',
      color: 'rgba(236,140,190,0.8)',
      strange: 'rgba(190,150,255,0.7)',
      arid: 'rgba(200,210,170,0.6)',
    };

    // The soil's colour, one pixel a tile, blended smoothly from tile to tile when it's drawn.
    const fw = bounds.maxX - bounds.minX + 1;
    const fh = bounds.maxY - bounds.minY + 1;
    const fieldCanvas = this.groundFieldCanvas(fw, fh);
    const fieldCtx = fieldCanvas?.getContext('2d') ?? null;
    const field = fieldCtx ? fieldCtx.createImageData(fw, fh) : null;

    for (let ty = bounds.minY; ty <= bounds.maxY; ty++) {
      yield;
      for (let tx = bounds.minX; tx <= bounds.maxX; tx++) {
        const screen = camera.worldToScreen(tx * TILE_SIZE, ty * TILE_SIZE);
        const sx = Math.floor(screen.x);
        const sy = Math.floor(screen.y);
        if (isWater(tx, ty)) {
          // The soil's blend fills this in from the banks; the creek is laid over it.
          continue;
        }

        const zone = lookZoneAt(tx, ty);
        const lie = relief(tx, ty);
        const t = 0.62 * smoothNoise(tx, ty, 6) + 0.12 * hash2(tx + 17.3, ty - 4.1) + 0.13 + lie * 0.13;
        let color = sampleGradient(GROUND_GRADIENTS[zone], t);
        for (const [dx, dy] of NEIGHBORS) {
          const nz = lookZoneAt(tx + dx, ty + dy);
          if (nz === zone || nz === 'greenhouse' || isWater(tx + dx, ty + dy)) continue;
          color = mixRgb(color, sampleGradient(GROUND_GRADIENTS[nz], t), 0.2);
        }
        // Rises take the sun, warm; hollows fall away cool.
        const lit = 1 + lie * 0.15;
        color = [color[0] * lit * (1 + lie * 0.05), color[1] * lit, color[2] * lit * (1 - lie * 0.09)];
        const li = ty * GRID_W + tx;
        const onBridge = BRIDGES.some((r) => rectContains(r, tx, ty));
        const lushHere = lush ? Math.min(1, lush.lush[li] / 0.9) : 0;
        if (zone !== 'greenhouse' && !onBridge) {
          // Growth clumps: patches of thick and thin, thicker still around what's been planted.
          const clump = smoothNoise(tx + 91, ty + 37, 5) * 0.86 + 0.14 * hash2(tx * 2.3, ty * 5.1) + lushHere * 0.5;
          let level: VergeLevel = clump < 0.46 ? 0 : clump < 0.68 ? 1 : 2;
          if (zone === 'rockyClearing' && level > 1) level = 1;
          const carpetAlpha = lushHere >= CARPET_FROM ? Math.min(1, (lushHere - CARPET_FROM + 0.12) / 0.3) : 0;
          const alpha = 1 - carpetAlpha;
          if (alpha > 0.05) {
            const shore = NEIGHBORS.some(([dx, dy]) => isWater(tx + dx, ty + dy));
            vergeTiles.push({ sx, sy, zone, level, variant: Math.floor(hash2(tx * 3.7, ty * 9.1) * 6), shore, alpha });
          }
        }
        if (lushHere >= CARPET_FROM && lush) {
          const ch = CHARACTERS[lush.character[li]] ?? 'jungle';
          const target = LUSH_GROUND[ch];
          const shade = 0.85 + 0.3 * smoothNoise(tx + 40, ty + 40, 3);
          color = mixRgb(color, [target[0] * shade, target[1] * shade, target[2] * shade], 0.9);
          carpetTiles.push({ sx, sy, li, ch, dense: lushHere >= CARPET_DENSE, variant: Math.floor(hash2(tx * 7.1, ty * 3.3) * 4), alpha: Math.min(1, (lushHere - CARPET_FROM + 0.12) / 0.3) });
        } else if (lushHere > 0.01) {
          const ch = CHARACTERS[lush!.character[li]] ?? 'jungle';
          const target = LUSH_GROUND[ch];
          const shade = 0.85 + 0.3 * smoothNoise(tx + 40, ty + 40, 3);
          color = mixRgb(color, [target[0] * shade, target[1] * shade, target[2] * shade], lushHere * 0.85);
          // Scatter cover detail in proportion to how overgrown the tile is.
          const count = Math.floor(lushHere * 5);
          for (let k = 0; k < count; k++) {
            const px = sx + hash2(tx * 1.3 + k * 7.7, ty * 0.7) * tile;
            const py = sy + hash2(tx * 0.9, ty * 1.1 + k * 5.3) * tile;
            const r = tile * (0.05 + 0.05 * hash2(tx + k, ty - k));
            const path = k % 2 === 0 ? coverDark : coverLight;
            path.moveTo(px + r, py);
            path.ellipse(px, py, r, r * 0.55, hash2(tx - k, ty + k) * Math.PI, 0, Math.PI * 2);
            if (petalColors[ch] && k % 2 === 1 && hash2(tx + k * 3, ty) < lushHere) {
              const pp = (petals[ch] ??= new Path2D());
              const pr = tile * 0.025;
              pp.moveTo(px + tile * 0.08 + pr, py - tile * 0.04);
              pp.arc(px + tile * 0.08, py - tile * 0.04, pr, 0, Math.PI * 2);
            }
          }
        }
        if (field) {
          const fi = ((ty - bounds.minY) * fw + (tx - bounds.minX)) * 4;
          field.data[fi] = color[0];
          field.data[fi + 1] = color[1];
          field.data[fi + 2] = color[2];
          field.data[fi + 3] = 255;
        } else {
          ctx.fillStyle = rgbCss(color);
          ctx.fillRect(sx, sy, size, size);
        }

        const detail = lushHere > 0.55 ? undefined : GROUND_DETAIL[zone];
        const d = hash2(tx * 3.1, ty * 1.7);
        if (!detail || onBridge || d > 0.4) continue;
        for (let k = 0; k < 3; k++) {
          const px = sx + (0.12 + 0.76 * hash2(tx + k * 5.3, ty * 2.1)) * tile;
          const py = sy + (0.2 + 0.7 * hash2(tx * 2.3, ty + k * 3.7)) * tile;
          if (k < 2) {
            const r = tile * (detail === 'pebbles' ? 0.045 : 0.05) * (0.7 + d);
            const path = (blobs[detail] ??= new Path2D());
            path.moveTo(px + r, py);
            path.ellipse(px, py, r, r * 0.62, hash2(tx, ty + k) * Math.PI, 0, Math.PI * 2);
          }
        }
      }
    }

    if (field && fieldCanvas && fieldCtx) {
      fillFieldHoles(field.data, fw, fh);
      fieldCtx.putImageData(field, 0, 0);
      const o = camera.worldToScreen(bounds.minX * TILE_SIZE, bounds.minY * TILE_SIZE);
      // Blending it out over the whole view is most of the work there is, so it goes down in strips, cut on whole device pixels to leave no seam.
      const m = ctx.getTransform();
      const foot = Math.ceil((o.y + fh * tile) * m.d + m.f);
      const deep = Math.ceil((fh * tile * m.d) / SOIL_STRIPS);
      // A copy of its own: another painting may want the shared one between strips.
      const soil = document.createElement('canvas');
      soil.width = fw;
      soil.height = fh;
      soil.getContext('2d')?.drawImage(fieldCanvas, 0, 0);
      for (let y = Math.floor(o.y * m.d + m.f); y < foot; y += deep) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.beginPath();
        ctx.rect(0, y, ctx.canvas.width, deep);
        ctx.clip();
        ctx.setTransform(m);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(soil, 0, 0, fw, fh, o.x, o.y, fw * tile, fh * tile);
        ctx.restore();
        for (let i = 0; i < SOIL_WEIGHT; i++) yield;
      }
    }
    yield;
    paintGroundFeatures(ctx, camera, bounds);
    yield;
    paintTroddenGround(ctx, camera, GREENHOUSE_DOOR.x + 0.5, GREENHOUSE_DOOR.y + 0.5, 1.9, 0.95);
    paintTroddenGround(ctx, camera, HOUSE_DOOR.x + 0.5, HOUSE_DOOR.y + 0.4, 1.5, 0.8);
    paintCreekBed(ctx, camera, bounds);
    yield;
    // The verge goes down first, straight onto the soil; litter and the carpet lie over it.
    if (vergeTiles.length) {
      const pad = VergeTiles.pad(tile);
      const w = Math.round(tile) + pad * 2;
      for (const [i, t] of vergeTiles.entries()) {
        if (i % 32 === 31) yield;
        const c = (this.october ? this.autumnVerges : this.verges).get(t.zone, t.level, t.variant, t.shore, tile);
        if (!c) continue;
        ctx.globalAlpha = t.alpha;
        ctx.drawImage(c, t.sx - pad, t.sy - pad, w, w);
      }
      ctx.globalAlpha = 1;
      alphaReset = true;
    }
    paintBankStones(ctx, camera, bounds);
    for (const kind of Object.keys(blobs) as GroundDetail[]) {
      ctx.fillStyle = BLOB_COLORS[kind];
      ctx.fill(blobs[kind]!);
    }
    yield;
    ctx.fillStyle = 'rgba(16,40,14,0.35)';
    ctx.fill(coverDark);
    ctx.fillStyle = 'rgba(120,170,80,0.28)';
    ctx.fill(coverLight);
    for (const [ch, path] of Object.entries(petals)) {
      ctx.fillStyle = petalColors[ch];
      ctx.fill(path);
    }
    // The carpet goes on last, over the litter, in the colour of what grows there.
    if (lush && carpetTiles.length) {
      const pad = Math.ceil(Math.round(tile) * 0.3);
      for (const [i, t] of carpetTiles.entries()) {
        if (i % 32 === 31) yield;
        const c = this.carpetTile(t.ch, lush.leaf[t.li * 3], lush.leaf[t.li * 3 + 1], lush.leaf[t.li * 3 + 2], lush.pale[t.li], t.dense, t.variant, tile);
        if (!c) continue;
        // The carpet thins out toward the edge of the overgrowth rather than stopping at a tile line.
        ctx.globalAlpha = t.alpha;
        ctx.drawImage(c, t.sx - pad, t.sy - pad, Math.round(tile) + pad * 2, Math.round(tile) + pad * 2);
      }
      ctx.globalAlpha = 1;
      alphaReset = true;
    }
    // The decks last of all: nothing takes root on a bridge.
    paintBridgeDecks(ctx, camera, bounds);
    return alphaReset;
  }

  /** Paints the scenery ahead of time while the title screen is up. */
  warmUp(camera: Camera) {
    this.scenery.warm(TILE_SIZE * camera.zoom * Math.min(window.devicePixelRatio || 1, 2));
  }

  /** The greenhouse and house: their shadow over the garden, the picture of them, and what moves on them. */
  private drawHomeOutside(camera: Camera, state: GameState, now: number, sun: Sun) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    const g = GREENHOUSE_FOOTPRINT;
    const h = HOUSE_FOOTPRINT;
    const at = (x: number, y: number) => camera.worldToScreen(x * TILE_SIZE, y * TILE_SIZE);
    const reach = 1.5;
    const dx = sun.sx * reach;
    const dy = sun.sy * reach;
    const pts = [at(g.x, g.y + g.h), at(g.x + dx, g.y + g.h + dy), at(h.x + h.w + dx, h.y + h.h + dy), at(h.x + h.w + dx, h.y + 1.4 + dy), at(h.x + h.w, h.y + 0.6), at(h.x + h.w, h.y + h.h)];
    // Lighter than a tree's: most of it is glass, and the sun comes through.
    ctx.fillStyle = `rgba(13,34,34,${sun.alpha * 0.62})`;
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.fill();
    const foot = at(g.x, g.y + g.h);
    paintContactShade(ctx, foot.x, foot.y, (g.w + h.w) * tile, tile * 0.5, 0.42);
    // Flagstones down from the house's step: the pattern the shop's stepping stones are cut to (data/decor.ts FLAGSTONE).
    for (let i = 0; i < 3; i++) {
      const s = at(HOUSE_DOOR.x + 0.5 + FLAGSTONE.stagger[i % 2], HOUSE_DOOR.y + 0.55 + i * FLAGSTONE.spacing);
      drawFlagstone(ctx, s.x, s.y, tile, i);
    }
    this.home.draw(ctx, camera, this.dpr, 'day');
    if (state.owned.includes('weathervane')) this.drawWeathervane(foot.x + g.w * tile * 0.28, at(0, g.y + g.h * 0.2).y - tile * 0.05, tile, now);
    // The fire's lit from teatime, and dies down in the morning.
    const m = state.clock.totalMinutes % 1440;
    this.home.drawSmoke(ctx, camera, now, m > 17 * 60 ? Math.min(1, (m - 17 * 60) / 60) : m < 8 * 60 ? Math.min(1, (8 * 60 - m) / 60) : 0);
  }

  /** A copper fox on the greenhouse ridge, swinging slowly with the wind. */
  private drawWeathervane(x: number, y: number, tile: number, now: number) {
    const { ctx } = this;
    const sway = Math.sin(now / 1400) * 0.35;
    ctx.save();
    ctx.translate(x, y);
    // Post and the four points
    ctx.strokeStyle = '#6e4a2a';
    ctx.lineWidth = Math.max(1, tile * 0.04);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -tile * 0.9);
    ctx.stroke();
    ctx.lineWidth = Math.max(1, tile * 0.025);
    ctx.beginPath();
    ctx.moveTo(-tile * 0.22, -tile * 0.45);
    ctx.lineTo(tile * 0.22, -tile * 0.45);
    ctx.stroke();
    ctx.fillStyle = '#8a5d33';
    for (const dx of [-0.22, 0.22]) {
      ctx.beginPath();
      ctx.arc(dx * tile, -tile * 0.45, tile * 0.035, 0, Math.PI * 2);
      ctx.fill();
    }
    // The fox, side-on, turning with the wind
    ctx.translate(0, -tile * 0.9);
    ctx.scale(Math.cos(sway) * 0.8 + 0.2 > 0 ? 1 : -1, 1);
    ctx.scale(Math.abs(Math.cos(sway)) * 0.6 + 0.4, 1);
    ctx.fillStyle = '#b8773c';
    ctx.beginPath();
    ctx.ellipse(0, -tile * 0.08, tile * 0.26, tile * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(tile * 0.2, -tile * 0.12);
    ctx.lineTo(tile * 0.36, -tile * 0.1);
    ctx.lineTo(tile * 0.24, -tile * 0.02);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(tile * 0.22, -tile * 0.16);
    ctx.lineTo(tile * 0.26, -tile * 0.28);
    ctx.lineTo(tile * 0.3, -tile * 0.15);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-tile * 0.24, -tile * 0.1);
    ctx.quadraticCurveTo(-tile * 0.42, -tile * 0.22, -tile * 0.4, -tile * 0.02);
    ctx.quadraticCurveTo(-tile * 0.34, tile * 0.02, -tile * 0.22, -tile * 0.04);
    ctx.fill();
    ctx.restore();
  }

  /** Where a piece of scenery stands, how big, and how see-through it is this frame. */
  private standingLook(o: Obstacle, state: GameState, planted: Set<number>, dt: number): Standing {
    let look = this.standings.get(o);
    const x = o.x + 0.5 + (hash2(o.x, o.y) - 0.5) * (o.kind === 'tree' ? 0.24 : 0.16);
    if (!look) {
      const grown = o.kind === 'tree' ? 0.9 + hash2(o.y, o.x) * 0.26 : 0.9 + hash2(o.y, o.x) * 0.24;
      // Nothing worth finding is ever lost behind a crown: a tree in front of it is a young one.
      const crowds = o.kind === 'tree' && LANDMARKS.some((p) => p.y < o.y + 0.7 && p.y > o.y - 1.6 && Math.abs(p.x + 0.5 - x) < 1.15);
      const size = crowds ? 0.6 : grown;
      look = { x, y: o.y + (o.kind === 'tree' ? 0.76 : 0.72), size, full: size, alpha: 1, variant: o.seed % SCENERY_VARIANTS, flip: (o.seed & 32) > 0 };
      this.standings.set(o, look);
    }
    if (o.kind !== 'tree') return look;
    const k = 1 - Math.exp(-dt / 160);
    let crowded = false;
    for (let dy = 0; dy < 3 && !crowded; dy++) for (let dx = -1; dx <= 1; dx++) if ((dy || dx) && planted.has((o.y - dy) * GRID_W + o.x + dx)) crowded = true;
    look.size += ((crowded ? Math.min(0.6, look.full) : look.full) - look.size) * k;
    // Anyone who walks behind it can still be seen.
    const behind = (px: number, py: number) => py < look.y && py > look.y - 2 * look.size && Math.abs(px - look.x) < 0.85 * look.size;
    const hides = behind(state.player.x, state.player.y) || behind(state.scout.x, state.scout.y) || (state.fox.visible && behind(state.fox.x, state.fox.y));
    look.alpha += ((hides ? 0.36 : 1) - look.alpha) * k;
    return look;
  }

  private drawObstacleShadow(camera: Camera, o: Obstacle, look: Standing, sun: Sun) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    const s = camera.worldToScreen(look.x * TILE_SIZE, look.y * TILE_SIZE);
    const sprite = this.scenery.get(o.kind, zoneAt(o.x, o.y), look.variant, tile * this.dpr);
    if (!sprite) return;
    if (o.kind !== 'flower' && o.kind !== 'reed') {
      const r = tile * look.size * (o.kind === 'tree' ? 0.34 : 0.42);
      ctx.fillStyle = 'rgba(12,28,24,0.24)';
      ctx.beginPath();
      ctx.ellipse(s.x + r * 0.12, s.y, r, r * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    castShadow(ctx, sprite, s.x, s.y, tile, sun, look.flip, look.size);
  }

  /** Everyone's own shadow on the grass, falling the same way as the trees'. */
  private drawFigureShadows(camera: Camera, state: GameState, sun: Sun) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    const cast = (x: number, y: number, tall: number, wide: number) => {
      const s = camera.worldToScreen(x * TILE_SIZE, y * TILE_SIZE);
      const dx = sun.sx * tall * tile;
      const dy = sun.sy * tall * tile;
      const w = wide * tile;
      ctx.beginPath();
      ctx.moveTo(s.x - w * 0.8, s.y);
      ctx.quadraticCurveTo(s.x + dx * 0.5 - w, s.y + dy * 0.5 + w * 0.5, s.x + dx - w * 0.3, s.y + dy + w * 0.36);
      ctx.quadraticCurveTo(s.x + dx + w * 0.7, s.y + dy + w * 0.1, s.x + dx + w * 0.2, s.y + dy - w * 0.4);
      ctx.quadraticCurveTo(s.x + dx * 0.5 + w, s.y + dy * 0.4 - w * 0.5, s.x + w * 0.8, s.y - w * 0.2);
      ctx.closePath();
      ctx.fill();
    };
    ctx.fillStyle = `rgba(13,34,34,${sun.alpha})`;
    if (state.player.riding) return;
    cast(state.player.x, state.player.y + 0.26, 0.92, 0.17);
    cast(state.scout.x, state.scout.y + 0.16, 0.34, 0.2);
    if (state.scott.zone !== 'greenhouse' && state.scott.activity !== 'driving' && state.scott.activity !== 'napping') cast(state.scott.x, state.scott.y + 0.28, 1.1, 0.18);
  }

  private drawObstacle(camera: Camera, o: Obstacle, lushHere: number, now: number, look?: Standing) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    const screen = camera.worldToScreen((o.x + 0.5) * TILE_SIZE, (o.y + 0.5) * TILE_SIZE);
    if (!look) {
      if (o.kind === 'tree') drawAutumnTree(ctx, screen.x, screen.y, tile, o.x, o.y, now);
      else drawAutumnBush(ctx, screen.x, screen.y, tile, o.x, o.y);
    } else {
      const sprite = this.scenery.get(o.kind, zoneAt(o.x, o.y), look.variant, tile * this.dpr);
      if (sprite) {
        const s = camera.worldToScreen(look.x * TILE_SIZE, look.y * TILE_SIZE);
        // The wind crosses the valley in slow gusts; stems bend with it, trunks hardly.
        const gust = Math.sin(now * 0.0011 - o.x * 0.35 - o.y * 0.12) * 0.6 + Math.sin(now * 0.0027 + o.seed) * 0.4;
        const give = o.kind === 'rock' ? 0 : o.kind === 'tree' ? 0.012 : o.kind === 'bush' ? 0.014 : 0.06;
        const bend = gust * give * (1 + Math.max(0, this.rainMix) * 1.4);
        const t = tile * look.size;
        this.touch(s.y - Math.max(sprite.oy * t, tile), s.y + Math.max((sprite.h - sprite.oy) * t, tile));
        ctx.save();
        ctx.transform(look.flip ? -1 : 1, 0, -bend, 1, s.x, s.y);
        ctx.globalAlpha = look.alpha;
        ctx.drawImage(sprite.canvas, -sprite.ox * t, -sprite.oy * t, sprite.w * t, sprite.h * t);
        ctx.restore();
      }
    }
    // Once the player's plants have taken the ground around it, the old
    // landscape starts disappearing under them: rocks and shrubs get
    // smothered in leaves, trunks wear vines.
    if (lushHere > 0.5) this.drawOvergrowth(screen.x, screen.y, tile, o, Math.min(1, (lushHere - 0.5) / 0.5));
  }

  private drawOvergrowth(x: number, y: number, tile: number, o: Obstacle, amount: number) {
    const { ctx } = this;
    const n = Math.round(3 + amount * 6);
    if (o.kind === 'tree') {
      ctx.strokeStyle = 'rgba(52,96,40,0.9)';
      ctx.lineWidth = Math.max(1, tile * 0.03);
      ctx.beginPath();
      ctx.moveTo(x - tile * 0.05, y + tile * 0.28);
      ctx.bezierCurveTo(x + tile * 0.08, y + tile * 0.1, x - tile * 0.08, y, x + tile * 0.04, y - tile * 0.12);
      ctx.stroke();
    }
    for (let i = 0; i < n; i++) {
      const a = hash2(o.x + i, o.y - i) * Math.PI * 2;
      const r = tile * (0.08 + 0.18 * hash2(o.x * 2 + i, o.y));
      const lx = x + Math.cos(a) * r;
      const ly = y + (o.kind === 'tree' ? tile * 0.2 : 0) + Math.sin(a) * r * 0.6;
      ctx.fillStyle = lerpColor('#2c5a26', '#5a8e3e', hash2(o.x + i * 3, o.y + i));
      ctx.beginPath();
      ctx.ellipse(lx, ly, tile * (0.08 + amount * 0.05), tile * (0.045 + amount * 0.03), a, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private glowMarker(x: number, y: number, tile: number, hexColor: string, now: number) {
    const { ctx } = this;
    const pulse = 0.5 + 0.5 * Math.sin(now * 0.003);
    const grad = ctx.createRadialGradient(x, y, 0, x, y, tile * (0.5 + pulse * 0.15));
    const [r, g, b] = hexToRgb(hexColor);
    grad.addColorStop(0, `rgba(${r},${g},${b},0.45)`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, tile * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }

  /**
   * Blits a cached plant sprite with its base at (x, y) screen px, with a
   * gentle wind sway (a skew about the base) and a per-plant mirror flip.
   */
  private drawPlantSprite(x: number, y: number, unit: number, defId: string, variantId: string, sf: number, seed: number, mode: PlantMode, now: number, windy = false): boolean {
    const sprite = this.sprites.get(defId, variantId, sf, seed, unit, mode, this.dpr);
    if (!sprite) return false;
    this.blitPlantSprite(sprite, x, y, seed, mode, now, windy);
    return true;
  }

  private blitPlantSprite(sprite: { canvas: HTMLCanvasElement; ox: number; oy: number; w: number; h: number }, x: number, y: number, seed: number, mode: PlantMode, now: number, windy: boolean) {
    const { ctx } = this;
    const sway = Math.sin(now * 0.0015 + (seed % 97)) * (windy ? 0.07 : 0.03) + Math.sin(now * 0.0041 + seed) * 0.01;
    ctx.save();
    ctx.translate(x, y);
    ctx.transform(1, 0, mode === 'hanging' ? 0 : sway, 1, 0, 0);
    if (seed % 2 === 1) ctx.scale(-1, 1);
    ctx.drawImage(sprite.canvas, -sprite.ox, -sprite.oy, sprite.w, sprite.h);
    ctx.restore();
  }

  private drawWildPlant(camera: Camera, state: GameState, p: OwnedPlant, wx: number, wy: number, now: number) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    const s = camera.worldToScreen(wx * TILE_SIZE, wy * TILE_SIZE);
    const sf = plantSf(p);
    const look = lookFor(p.defId, p.variantId);
    const spread = tile * (0.12 + sf * 0.1) * look.size;
    const titan = p.titanAt !== undefined;
    const sprite = this.sprites.get(p.defId, p.variantId, sf, p.seed, tile, 'ground', this.dpr);
    // The valley's secret plants are never marked: nothing gives them away but themselves.
    const cue = !!p.unnoticed && !PLANTS[p.defId]?.secret;
    if (!wildPlantOnScreen(s.x, s.y, tile, spread, sprite, cue, camera.viewW, camera.viewH)) {
      // Wholly off the canvas: nothing it draws would land. Leave the brush as drawing it would have.
      ctx.fillStyle = 'rgba(10,24,8,0.22)';
      return;
    }
    this.touch(s.y - Math.max(sprite?.oy ?? 0, tile * 1.3 * look.size), s.y + Math.max(sprite ? sprite.h - sprite.oy + tile * 0.05 : 0, spread, tile * 0.6));
    // A plant in a garden bed keeps its shade on the soil, but its leaves
    // reach out over the edging as far as they grow: never cut off short.
    const bedId = p.location.kind === 'wild' ? p.location.bedId : undefined;
    const bed = bedId ? state.gardenBeds.find((b) => b.id === bedId) : undefined;
    if (bed) {
      ctx.save();
      ctx.clip(bedSoil(camera, bed));
    }
    ctx.fillStyle = 'rgba(10,24,8,0.22)';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + tile * 0.04, spread, spread * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    if (titan) {
      // A Titan's deep pool of shade, wider than its own leaves.
      ctx.fillStyle = 'rgba(8,20,6,0.16)';
      ctx.beginPath();
      ctx.ellipse(s.x, s.y + tile * 0.06, spread * 1.6, spread * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (bed) ctx.restore();
    // Not yet picked: the same breathing gold ring a patch you've never had wears.
    if (cue) drawPatchRing(ctx, s.x, s.y + tile * 0.04, tile, 'new', now, p.seed);
    // Foliage between the camera and Ellen fades, so she never gets lost in
    // the jungle she planted, and so does a big plant standing over a patch
    // or a garden piece: what you can use always shows through.
    const big = Math.max(1, look.size) * (titan ? 1.5 : 1);
    if (foliageHides(wx, wy, sf, big, state.player.x, state.player.y) || (sf * big >= 4.5 && this.hidesSomething(state, wx, wy, sf, big))) ctx.globalAlpha = 0.45;
    if (sprite) this.blitPlantSprite(sprite, s.x, s.y + tile * 0.05, p.seed, 'ground', now, state.weather.condition === 'rain');
    ctx.globalAlpha = 1;
    if (cue) this.drawPickupLeaf(s.x, s.y - tile * 0.35, tile, now, PICKUP_LEAF, p.seed);
    const mystery = this.mysteryCues?.get(p.id);
    if (mystery === 'star') this.drawNightGlints(s.x, s.y - tile * (0.25 + sf * 0.12) * look.size, tile, now, p.seed);
    else if (mystery === 'eclipse') this.drawEclipse(s.x, s.y - tile * (0.14 + sf * 0.05) * look.size, tile * (0.08 + sf * 0.02) * look.size, now, p.seed);
  }

  /** Whether a big plant at (wx, wy) stands in front of a patch with something in it, or a garden piece. */
  private hidesSomething(state: GameState, wx: number, wy: number, sf: number, big: number): boolean {
    for (const spot of DISCOVERY_SPOTS) {
      if (Math.abs(spot.x + 0.5 - wx) > 3 || Math.abs(spot.y + 0.5 - wy) > 3) continue;
      if (foliageHides(wx, wy, sf, big, spot.x + 0.5, spot.y + 0.5) && spotContent(state, spot)) return true;
    }
    for (const d of state.decor) if (Math.abs(d.x - wx) < 3 && Math.abs(d.y - wy) < 3 && foliageHides(wx, wy, sf, big, d.x, d.y)) return true;
    // The doors home always show through, however tall the garden in front of them.
    for (const d of DOORS) if (Math.abs(d.x + 0.5 - wx) < 4 && foliageHides(wx, wy, sf, big * 1.4, d.x + 0.5, d.y + 0.9)) return true;
    return false;
  }

  /** Two or three points of light deep in a big plant's leaves, each there only for a moment. */
  private drawNightGlints(x: number, y: number, tile: number, now: number, seed: number) {
    const { ctx } = this;
    ctx.save();
    for (let i = 0; i < 3; i++) {
      // Each one has its own slow cycle and is lit for only a sliver of it.
      const ph = (now * 0.00021 + ((seed >> (i * 3)) % 97) / 97 + i * 0.37) % 1;
      if (ph > 0.18) continue;
      const a = Math.sin((ph / 0.18) * Math.PI);
      const px = x + Math.cos(i * 2.3 + (seed % 7)) * tile * 0.2;
      const py = y + Math.sin(i * 1.7 + (seed % 5)) * tile * 0.12;
      const r = tile * 0.035 * (0.7 + a * 0.5);
      // A round bead of light, like dew on a waxy leaf: a faint halo and a bright core.
      ctx.fillStyle = '#fff6d8';
      ctx.globalAlpha = 0.25 * a;
      ctx.beginPath();
      ctx.arc(px, py, r * 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.85 * a;
      ctx.beginPath();
      ctx.arc(px, py, r * 0.75, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Now and then, for a breath, the cap's light goes out in the middle and holds only round its rim. */
  private drawEclipse(x: number, y: number, r: number, now: number, seed: number) {
    const ph = (now / 11000 + (seed % 1000) / 1000) % 1;
    if (ph > 0.16) return;
    const a = Math.sin((ph / 0.16) * Math.PI);
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(18,14,30,0.82)';
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,196,110,0.95)';
    ctx.lineWidth = Math.max(1, r * 0.22);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * A small leaf turning slowly in the air over something worth walking over
   * to, outlined so it reads on grass, rock and water alike.
   */
  private drawPickupLeaf(x: number, y: number, tile: number, now: number, color: string, seed: number) {
    const { ctx } = this;
    const t = now * 0.0021 + (seed % 97);
    const len = tile * 0.13;
    const wid = len * 0.42;
    ctx.save();
    ctx.translate(x, y + Math.sin(t) * tile * 0.035);
    ctx.rotate(-0.5 + Math.sin(t * 0.8) * 0.35);
    ctx.globalAlpha = 0.8 + 0.2 * Math.sin(t * 1.3);
    ctx.beginPath();
    ctx.moveTo(-len, 0);
    ctx.quadraticCurveTo(0, -wid * 1.6, len, 0);
    ctx.quadraticCurveTo(0, wid * 1.6, -len, 0);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = Math.max(1, tile * 0.018);
    ctx.strokeStyle = 'rgba(30,44,18,0.6)';
    ctx.stroke();
    // Its midrib and a stub of stem.
    ctx.beginPath();
    ctx.moveTo(-len * 1.25, 0);
    ctx.lineTo(len * 0.7, 0);
    ctx.lineWidth = Math.max(0.6, tile * 0.012);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * A wild patch shows the actual plant growing there — the plant itself
   * is the clue. Its ground says what it is to you at a glance: a pale gold
   * ring that breathes for a form you've never had in your hands (with a
   * little leaf turning over it, gold for the rarest), a quiet green ring for one
   * you've found but not yet grown (the journal is still waiting on it), and
   * just soft earth for one already in the journal. A patch you've snipped
   * this season shows its raked earth and a sprout, so you know it'll be back.
   */
  private drawSpot(camera: Camera, state: GameState, spot: DiscoverySpot, now: number) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    const s = camera.worldToScreen((spot.x + 0.5) * TILE_SIZE, (spot.y + 0.65) * TILE_SIZE);
    const content = spotContent(state, spot);
    if (!content) {
      // Resting: picked this season. The fox's secret patches leave nothing behind.
      const picked = state.spots[spot.id]?.collectedEpoch;
      if (spot.foxLed || picked === undefined || picked < spotEpoch(state.clock.totalMinutes)) return;
      drawRestingPatch(ctx, s.x, s.y, tile, spot.x * 7 + spot.y);
      return;
    }
    const rank = rarityRank(specimenRarity(content.defId, content.variantId));
    const mark = spotMark(state, content.defId, content.variantId);
    // A water plant's patch is a little pool; anything else's is soft, disturbed earth.
    if (PLANTS[content.defId]?.water === 'only') {
      ctx.fillStyle = 'rgba(63,127,134,0.85)';
      ctx.beginPath();
      ctx.ellipse(s.x, s.y + tile * 0.02, tile * 0.42, tile * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Soft disturbed earth, darker in the middle, so it reads as "something's growing here".
    ctx.fillStyle = 'rgba(58,40,22,0.22)';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + tile * 0.02, tile * 0.38, tile * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(46,30,16,0.32)';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + tile * 0.02, tile * 0.24, tile * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    if (mark !== 'known') drawPatchRing(ctx, s.x, s.y + tile * 0.02, tile, mark, now, spot.x + spot.y * 3);
    if (rank >= 2) this.glowMarker(s.x, s.y - tile * 0.2, tile, rank >= 3 ? '#f0d27a' : '#bfe6d4', now);
    // A Giant's patch shows a plant already well up: there's no mistaking what grows there.
    this.drawPlantSprite(s.x, s.y + tile * 0.04, tile, content.defId, content.variantId, PLANTS[content.defId]?.giant ? 2.4 : 1.5, content.seed, 'ground', now);
    if (mark === 'new') this.drawPickupLeaf(s.x, s.y - tile * 0.35, tile, now, rank >= 3 ? PICKUP_LEAF_RARE : PICKUP_LEAF, spot.x * 7 + spot.y);
  }

  /** A small wooden plaque on a post, with the name Ellen gave the place. */
  private drawPlaque(camera: Camera, wx: number, wy: number, name: string) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    const s = camera.worldToScreen(wx * TILE_SIZE, wy * TILE_SIZE);
    const font = Math.max(7, Math.round(tile * 0.15));
    ctx.font = `italic ${font}px Georgia`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText(name).width;
    const bw = tw + tile * 0.28;
    const bh = font * 1.9;
    const by = s.y - tile * 0.62;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + tile * 0.02, tile * 0.16, tile * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5a3f28';
    ctx.fillRect(s.x - tile * 0.035, by + bh / 2, tile * 0.07, s.y - by - bh / 2);
    ctx.fillStyle = '#c9a877';
    ctx.beginPath();
    ctx.roundRect(s.x - bw / 2, by - bh / 2, bw, bh, tile * 0.05);
    ctx.fill();
    ctx.strokeStyle = '#6a4a2c';
    ctx.lineWidth = Math.max(1, tile * 0.025);
    ctx.stroke();
    ctx.fillStyle = '#3a2816';
    ctx.fillText(name, s.x, by + font * 0.05);
    ctx.textBaseline = 'alphabetic';
  }

  private drawLanternPickup(camera: Camera, wx: number, wy: number, now: number) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    const s = camera.worldToScreen(wx * TILE_SIZE, wy * TILE_SIZE);
    this.glowMarker(s.x, s.y - tile * 0.1, tile, '#f2c86a', now);
    ctx.fillStyle = '#3a3026';
    ctx.fillRect(s.x - tile * 0.09, s.y - tile * 0.26, tile * 0.18, tile * 0.04);
    ctx.fillStyle = 'rgba(255,214,120,0.9)';
    ctx.fillRect(s.x - tile * 0.07, s.y - tile * 0.22, tile * 0.14, tile * 0.18);
    ctx.strokeStyle = '#3a3026';
    ctx.lineWidth = Math.max(1, tile * 0.025);
    ctx.strokeRect(s.x - tile * 0.07, s.y - tile * 0.22, tile * 0.14, tile * 0.18);
    ctx.beginPath();
    ctx.arc(s.x, s.y - tile * 0.28, tile * 0.05, Math.PI, 0);
    ctx.stroke();
  }

  private drawPot(x: number, y: number, tile: number, potId: string, scale = 1) {
    const { ctx } = this;
    const pot = findPotStyle(potId);
    const w = tile * 0.2 * scale;
    const h = tile * 0.26 * scale;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(x, y + h, w * 1.2, w * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - w, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w * 0.75, y + h);
    ctx.lineTo(x - w * 0.75, y + h);
    ctx.closePath();
    const g = ctx.createLinearGradient(x - w, 0, x + w, 0);
    g.addColorStop(0, pot.shade);
    g.addColorStop(0.35, pot.body);
    g.addColorStop(1, pot.shade);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    ctx.clip();
    if (pot.pattern === 'speckle') {
      ctx.fillStyle = 'rgba(80,60,40,0.55)';
      for (let i = 0; i < 14; i++) ctx.fillRect(x - w + hash2(i, 3) * w * 2, y + hash2(3, i) * h, 1.2, 1.2);
    } else if (pot.pattern === 'weave') {
      ctx.strokeStyle = 'rgba(90,70,40,0.5)';
      ctx.lineWidth = 1;
      for (let k = 1; k < 4; k++) {
        ctx.beginPath();
        ctx.moveTo(x - w, y + (h * k) / 4);
        ctx.lineTo(x + w, y + (h * k) / 4);
        ctx.stroke();
      }
    } else if (pot.pattern === 'hammered') {
      ctx.fillStyle = 'rgba(255,220,170,0.25)';
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc(x - w + hash2(i, 9) * w * 2, y + hash2(9, i) * h, w * 0.14, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (pot.pattern === 'drip') {
      ctx.fillStyle = 'rgba(20,60,58,0.7)';
      ctx.fillRect(x - w, y, w * 2, h * 0.28);
    } else if (pot.pattern === 'gold') {
      ctx.strokeStyle = '#d8b24a';
      ctx.lineWidth = Math.max(1, tile * 0.012);
      ctx.beginPath();
      ctx.moveTo(x - w, y + h * 0.55);
      ctx.lineTo(x + w, y + h * 0.55);
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = pot.rim;
    ctx.fillRect(x - w * 1.08, y - h * 0.08, w * 2.16, h * 0.18);
    ctx.fillStyle = '#3a2a1c';
    ctx.beginPath();
    ctx.ellipse(x, y - h * 0.02, w * 0.95, h * 0.07, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  /**
   * The Plant Stand & Supply stall: a trestle table, crates of plants for sale,
   * and a chalkboard advertising what people are asking for today.
   * Upgrades show up on the stall itself.
   */
  private drawMarketStall(camera: Camera, state: GameState, now: number, stall: Rect, sign = true) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    const tl = camera.worldToScreen(stall.x * TILE_SIZE, stall.y * TILE_SIZE);
    const w = stall.w * tile;
    const awning = state.owned.includes('stallAwning');
    const crates = state.owned.includes('stallCrates');
    // Sized against the characters: the table comes to Ellen's hip and the
    // canopy clears Scott's head.
    const ground = tl.y + tile * 0.8;
    const top = tl.y - tile * 0.62;
    // posts
    ctx.fillStyle = '#5a3f28';
    ctx.fillRect(tl.x + tile * 0.05, top, tile * 0.07, ground - top);
    ctx.fillRect(tl.x + w - tile * 0.12, top, tile * 0.07, ground - top);
    // canopy
    const stripes = 6;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = awning ? (i % 2 ? '#f1e7cf' : '#c8553d') : i % 2 ? '#d9cba6' : '#c9b98f';
      ctx.fillRect(tl.x - tile * 0.1 + (i * (w + tile * 0.2)) / stripes, top - tile * 0.28, (w + tile * 0.2) / stripes + 1, tile * 0.3);
    }
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = awning ? (i % 2 ? '#f1e7cf' : '#c8553d') : i % 2 ? '#d9cba6' : '#c9b98f';
      ctx.beginPath();
      const x0 = tl.x - tile * 0.1 + (i * (w + tile * 0.2)) / stripes;
      const ww = (w + tile * 0.2) / stripes;
      ctx.arc(x0 + ww / 2, top + tile * 0.02, ww / 2, 0, Math.PI);
      ctx.fill();
    }
    // The sign across the top of the canopy.
    if (sign) drawMarketSign(ctx, tl.x + w / 2, top - tile * 0.3, w + tile * 0.1, tile);
    // table
    const tableTop = tl.y + tile * 0.36;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(tl.x, ground - tile * 0.05, w, tile * 0.12);
    ctx.fillStyle = '#7a5636';
    ctx.fillRect(tl.x, tableTop + tile * 0.07, w, tile * 0.13);
    ctx.fillStyle = '#946a44';
    ctx.fillRect(tl.x, tableTop, w, tile * 0.08);
    ctx.fillStyle = '#5a3f28';
    ctx.fillRect(tl.x + tile * 0.1, tableTop + tile * 0.2, tile * 0.06, ground - tableTop - tile * 0.2);
    ctx.fillRect(tl.x + w - tile * 0.16, tableTop + tile * 0.2, tile * 0.06, ground - tableTop - tile * 0.2);
    // wares: potted plants of species the player has found (or a few commons)
    const found = Object.keys(state.collection).filter((id) => PLANTS[id]);
    const wares = (found.length ? found : ['pothos', 'spiderPlant', 'snakePlant']).slice(0, crates ? 5 : 3);
    wares.forEach((id, i) => {
      const px = tl.x + tile * 0.3 + (i * (w - tile * 0.6)) / Math.max(1, wares.length - 1);
      const py = tableTop - tile * 0.08;
      this.drawPot(px, py, tile, crates ? (i % 2 ? 'speckled' : 'terracotta') : 'terracotta', 0.7);
      this.drawPlantSprite(px, py + tile * 0.02, tile * 0.7, id, PLANTS[id].variants[0].id, 2.2, 11 + i, 'pot', now);
    });
    if (crates) {
      ctx.fillStyle = '#a07a4a';
      ctx.fillRect(tl.x - tile * 0.35, ground - tile * 0.35, tile * 0.4, tile * 0.35);
      ctx.fillRect(tl.x + w - tile * 0.05, ground - tile * 0.35, tile * 0.4, tile * 0.35);
    }
  }

  private drawDecor(camera: Camera, d: PlacedDecor, state: GameState, now: number) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    const s = camera.worldToScreen(d.x * TILE_SIZE, d.y * TILE_SIZE);
    // Pieces with a long side can be turned a quarter-turn: drawn end-on, or running up the screen instead of across.
    const turned = (d.rot ?? 0) % 2 === 1;
    switch (d.decorId) {
      case 'raisedBed': {
        // Only ever drawn while it's being set down: once placed it's a garden bed.
        const w = (turned ? RAISED_BED.h : RAISED_BED.w) * tile;
        const h = (turned ? RAISED_BED.w : RAISED_BED.h) * tile;
        const x0 = s.x - w / 2;
        const y0 = s.y - h / 2;
        ctx.fillStyle = 'rgba(74,54,36,0.7)';
        ctx.fillRect(x0, y0, w, h);
        ctx.strokeStyle = '#8a6a44';
        ctx.lineWidth = Math.max(3, tile * 0.2);
        ctx.strokeRect(x0, y0, w, h);
        ctx.strokeStyle = 'rgba(230,200,150,0.55)';
        ctx.lineWidth = Math.max(1, tile * 0.06);
        ctx.strokeRect(x0, y0, w, h);
        break;
      }
      case 'steppingStones':
        // Cut to the flagstones by the front door: same stones, same spacing.
        drawSteppingStonePiece(ctx, s.x, s.y, tile, turned);
        break;
      case 'picketFence': {
        ctx.fillStyle = '#efe9da';
        if (turned) {
          // Running up the screen: a rail seen along its length, pickets one behind the other, each edged so they read apart.
          ctx.fillRect(s.x - tile * 0.02, s.y - tile * 0.74, tile * 0.04, tile * 0.94);
          ctx.strokeStyle = 'rgba(90,75,55,0.55)';
          ctx.lineWidth = Math.max(0.8, tile * 0.015);
          for (let i = 0; i < 5; i++) {
            const py = s.y - tile * 0.5 + i * tile * 0.24;
            const px = s.x - tile * 0.05;
            ctx.beginPath();
            ctx.moveTo(px, py + tile * 0.05);
            ctx.lineTo(px, py - tile * 0.3);
            ctx.lineTo(px + tile * 0.05, py - tile * 0.36);
            ctx.lineTo(px + tile * 0.1, py - tile * 0.3);
            ctx.lineTo(px + tile * 0.1, py + tile * 0.05);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
          break;
        }
        ctx.fillRect(s.x - tile * 0.5, s.y - tile * 0.2, tile, tile * 0.05);
        ctx.fillRect(s.x - tile * 0.5, s.y - tile * 0.06, tile, tile * 0.05);
        for (let i = 0; i < 5; i++) {
          const px = s.x - tile * 0.45 + i * tile * 0.22;
          ctx.beginPath();
          ctx.moveTo(px, s.y + tile * 0.05);
          ctx.lineTo(px, s.y - tile * 0.3);
          ctx.lineTo(px + tile * 0.04, s.y - tile * 0.36);
          ctx.lineTo(px + tile * 0.08, s.y - tile * 0.3);
          ctx.lineTo(px + tile * 0.08, s.y + tile * 0.05);
          ctx.fill();
        }
        break;
      }
      case 'gardenLantern': {
        ctx.fillStyle = '#3a3026';
        ctx.fillRect(s.x - tile * 0.025, s.y - tile * 0.5, tile * 0.05, tile * 0.5);
        const night = isNight(state.clock.totalMinutes);
        ctx.fillStyle = night ? 'rgba(255,214,120,0.95)' : 'rgba(230,220,190,0.8)';
        ctx.fillRect(s.x - tile * 0.07, s.y - tile * 0.66, tile * 0.14, tile * 0.16);
        ctx.strokeStyle = '#3a3026';
        ctx.lineWidth = Math.max(1, tile * 0.02);
        ctx.strokeRect(s.x - tile * 0.07, s.y - tile * 0.66, tile * 0.14, tile * 0.16);
        break;
      }
      case 'birdbath': {
        ctx.fillStyle = '#a8a292';
        ctx.fillRect(s.x - tile * 0.06, s.y - tile * 0.3, tile * 0.12, tile * 0.3);
        ctx.beginPath();
        ctx.ellipse(s.x, s.y - tile * 0.32, tile * 0.26, tile * 0.09, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = lerpColor('#6fa8b8', '#9fd0dc', 0.5 + 0.5 * Math.sin(now * 0.002));
        ctx.beginPath();
        ctx.ellipse(s.x, s.y - tile * 0.33, tile * 0.2, tile * 0.06, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'gardenTrellis': {
        // A planter, like the wall trellis indoors: a pot at its foot, vines climbing the lattice.
        const slot: DisplaySlot = { id: d.id, x: d.x - 0.5, y: d.y - 0.8, kind: 'trellis' };
        this.drawDisplaySlot(camera, slot, occupantOf(state, { slotId: d.id }), now, d.rot ?? 0);
        break;
      }
      case 'pergola': {
        // Four cedar posts, a beam roof, and a vine over the top.
        const hgt = tile * 1.1;
        if (turned) {
          // Beams running away from us: a near pair of posts, a far pair up the screen, slats across between them.
          const w = tile * 1.0;
          const depth = tile * 0.62;
          const x0 = s.x - w / 2;
          ctx.fillStyle = 'rgba(0,0,0,0.14)';
          ctx.fillRect(x0 - tile * 0.05, s.y - depth - tile * 0.06, w + tile * 0.1, depth + tile * 0.14);
          ctx.fillStyle = '#6b4a2e';
          for (const px of [x0, x0 + w - tile * 0.08]) ctx.fillRect(px, s.y - depth - hgt, tile * 0.08, hgt);
          ctx.fillStyle = '#5a3f26';
          for (const px of [x0 - tile * 0.02, x0 + w - tile * 0.1]) ctx.fillRect(px, s.y - depth - hgt - tile * 0.5, tile * 0.12, depth + tile * 0.12);
          ctx.fillStyle = '#6b4a2e';
          for (let i = 0; i < 5; i++) ctx.fillRect(x0 - tile * 0.1, s.y - depth - hgt - tile * 0.46 + (i * depth) / 4.4, w + tile * 0.2, tile * 0.06);
          ctx.fillStyle = '#7a5836';
          for (const px of [x0, x0 + w - tile * 0.08]) {
            ctx.fillRect(px, s.y - hgt, tile * 0.08, hgt);
            ctx.fillRect(px, s.y - hgt - tile * 0.45, tile * 0.08, tile * 0.45);
          }
          // Vine along the near beam and over the slats.
          ctx.fillStyle = '#3f7a45';
          for (let i = 0; i < 7; i++) {
            const vx = x0 - tile * 0.05 + ((i + 0.5) * (w + tile * 0.1)) / 7;
            const vy = s.y - hgt - tile * 0.5 + Math.sin(i * 1.7 + d.x) * tile * 0.06;
            ctx.beginPath();
            ctx.ellipse(vx, vy, tile * 0.09, tile * 0.06, i * 0.7, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#5aa35a';
          for (let i = 0; i < 4; i++) {
            const vy = s.y - depth - hgt - tile * 0.4 + ((i + 0.5) * depth) / 4;
            ctx.beginPath();
            ctx.ellipse(s.x + (i % 2 ? 1 : -1) * tile * 0.22, vy, tile * 0.07, tile * 0.05, 0.4, 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        }
        const w = tile * 1.6;
        const x0 = s.x - w / 2;
        ctx.fillStyle = 'rgba(0,0,0,0.16)';
        ctx.fillRect(x0 - tile * 0.05, s.y - tile * 0.08, w + tile * 0.1, tile * 0.16);
        ctx.fillStyle = '#7a5836';
        for (const px of [x0, x0 + w - tile * 0.08]) {
          ctx.fillRect(px, s.y - hgt, tile * 0.08, hgt);
          ctx.fillRect(px, s.y - hgt - tile * 0.45, tile * 0.08, tile * 0.45);
        }
        ctx.fillStyle = '#5a3f26';
        ctx.fillRect(x0 - tile * 0.1, s.y - hgt - tile * 0.5, w + tile * 0.2, tile * 0.09);
        ctx.fillRect(x0 - tile * 0.1, s.y - hgt - tile * 0.28, w + tile * 0.2, tile * 0.07);
        ctx.fillStyle = '#6b4a2e';
        for (let i = 0; i < 6; i++) ctx.fillRect(x0 + tile * 0.06 + (i * (w - tile * 0.12)) / 5, s.y - hgt - tile * 0.56, tile * 0.05, tile * 0.42);
        // Vine along the beams
        ctx.fillStyle = '#3f7a45';
        for (let i = 0; i < 9; i++) {
          const vx = x0 - tile * 0.05 + ((i + 0.5) * (w + tile * 0.1)) / 9;
          const vy = s.y - hgt - tile * 0.5 + Math.sin(i * 1.7 + d.x) * tile * 0.06;
          ctx.beginPath();
          ctx.ellipse(vx, vy, tile * 0.09, tile * 0.06, i * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#5aa35a';
        for (let i = 0; i < 5; i++) {
          const vx = x0 + tile * 0.1 + ((i + 0.5) * (w - tile * 0.2)) / 5;
          ctx.beginPath();
          ctx.ellipse(vx, s.y - hgt - tile * 0.34 + (i % 2) * tile * 0.12, tile * 0.07, tile * 0.05, 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'gardenPond': {
        // Stone rim, still water with a slow shimmer, koi, lily pads and the odd dragonfly — as big as it was dug.
        const size = pondSize(d);
        const rx = tile * (size.w / 2 - 0.15);
        const ry = tile * (size.h / 2 - 0.15);
        const scale = (size.w * size.h) / (POND_DEFAULT.w * POND_DEFAULT.h);
        ctx.fillStyle = '#8f8a7a';
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, rx + tile * 0.12, ry + tile * 0.1, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#a8a292';
        const rim = Math.max(10, Math.round(14 * Math.sqrt(scale)));
        for (let i = 0; i < rim; i++) {
          const a = (i / rim) * Math.PI * 2;
          ctx.beginPath();
          ctx.ellipse(s.x + Math.cos(a) * (rx + tile * 0.06), s.y + Math.sin(a) * (ry + tile * 0.05), tile * 0.1, tile * 0.065, a, 0, Math.PI * 2);
          ctx.fill();
        }
        const night = isNight(state.clock.totalMinutes);
        ctx.fillStyle = night ? '#1e3f48' : lerpColor('#3f7f86', '#5d9ea6', 0.5 + 0.5 * Math.sin(now * 0.0015 + d.x));
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        // Koi, under the surface: clipped to the water, a little faded by it.
        const fish = koiInPond(state, d);
        if (fish.length) {
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(s.x, s.y, rx, ry, 0, 0, Math.PI * 2);
          ctx.clip();
          fish.forEach((k, i) => {
            const at = pondKoiAt(d, i, now);
            const p = camera.worldToScreen(at.x * TILE_SIZE, at.y * TILE_SIZE);
            drawKoi(ctx, p.x, p.y, at.heading, tile * 0.42, k.variety, k.seed, now, night ? 0.45 : 0.85);
          });
          ctx.restore();
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = Math.max(1, tile * 0.02);
        for (let i = 0; i < 3; i++) {
          const t = ((now * 0.0004 + i * 0.33 + d.y * 0.1) % 1);
          ctx.beginPath();
          ctx.ellipse(s.x + (i - 1) * rx * 0.32, s.y + (i % 2 ? -1 : 1) * ry * 0.2, rx * 0.25 * t, ry * 0.25 * t, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = '#3f8a4c';
        for (const pad of pondPads(d, POND_DEFAULT.w * POND_DEFAULT.h)) {
          const { x: px, y: py } = camera.worldToScreen(pad.x * TILE_SIZE, pad.y * TILE_SIZE);
          ctx.beginPath();
          ctx.ellipse(px, py, tile * 0.12, tile * 0.085, 0, 0.3, Math.PI * 2 - 0.3);
          ctx.lineTo(px, py);
          ctx.fill();
        }
        ctx.fillStyle = '#f3c9d8';
        ctx.beginPath();
        ctx.arc(s.x + Math.cos(d.x) * rx * 0.55, s.y + Math.sin(d.x) * ry * 0.55 - tile * 0.03, tile * 0.045, 0, Math.PI * 2);
        ctx.fill();
        // Its turtles (the bigger ponds draw them in on their own) and frogs on the pads.
        for (let k = 0; k < pondTurtleCount(d); k++) {
          const t = pondTurtleAt(d, k, now);
          const p = camera.worldToScreen(t.x * TILE_SIZE, t.y * TILE_SIZE);
          drawTurtle(ctx, t, p.x, p.y, tile * 0.42, now, night ? 0.7 : 1);
        }
        for (const f of pondFrogs(d, POND_DEFAULT.w * POND_DEFAULT.h, now, night)) {
          const p = camera.worldToScreen(f.x * TILE_SIZE, f.y * TILE_SIZE);
          drawFrog(ctx, f, p.x, p.y, tile * 0.38, tile, night ? 0.75 : 1);
        }
        if (!night) {
          const fx = s.x + Math.cos(now * 0.0012) * rx * 0.7;
          const fy = s.y - ry * 0.9 + Math.sin(now * 0.003) * tile * 0.1;
          ctx.strokeStyle = 'rgba(150,220,235,0.85)';
          ctx.lineWidth = Math.max(1, tile * 0.02);
          ctx.beginPath();
          ctx.moveTo(fx - tile * 0.1, fy);
          ctx.lineTo(fx + tile * 0.1, fy);
          ctx.moveTo(fx - tile * 0.08, fy + tile * 0.03);
          ctx.lineTo(fx + tile * 0.08, fy + tile * 0.03);
          ctx.stroke();
        }
        break;
      }
      case 'gardenBench': {
        if (turned) {
          // End-on: the seat runs up the screen, the back along its left side.
          const hw = tile * 0.2;
          const depth = tile * 0.55;
          ctx.fillStyle = 'rgba(0,0,0,0.2)';
          ctx.fillRect(s.x - hw - tile * 0.04, s.y - depth - tile * 0.02, hw * 2 + tile * 0.08, depth + tile * 0.08);
          ctx.fillStyle = '#6b4a2e';
          ctx.fillRect(s.x - hw + tile * 0.02, s.y - depth - tile * 0.2, tile * 0.05, tile * 0.2);
          ctx.fillRect(s.x + hw - tile * 0.07, s.y - depth - tile * 0.2, tile * 0.05, tile * 0.2);
          ctx.fillRect(s.x - hw + tile * 0.02, s.y - tile * 0.2, tile * 0.05, tile * 0.2);
          ctx.fillRect(s.x + hw - tile * 0.07, s.y - tile * 0.2, tile * 0.05, tile * 0.2);
          ctx.fillStyle = '#8f6540';
          ctx.fillRect(s.x - hw, s.y - depth - tile * 0.26, hw * 2, depth + tile * 0.08);
          ctx.fillStyle = 'rgba(80,56,30,0.35)';
          for (let i = 1; i < 4; i++) ctx.fillRect(s.x - hw, s.y - depth - tile * 0.26 + ((depth + tile * 0.08) * i) / 4, hw * 2, Math.max(1, tile * 0.02));
          ctx.fillStyle = '#7d5636';
          ctx.fillRect(s.x - hw - tile * 0.04, s.y - depth - tile * 0.48, tile * 0.07, depth + tile * 0.3);
          ctx.fillStyle = '#8f6540';
          ctx.fillRect(s.x - hw - tile * 0.04, s.y - depth - tile * 0.48, tile * 0.07, tile * 0.07);
          break;
        }
        ctx.fillStyle = 'rgba(0,0,0,0.2)';
        ctx.fillRect(s.x - tile * 0.45, s.y - tile * 0.02, tile * 0.9, tile * 0.08);
        ctx.fillStyle = '#6b4a2e';
        ctx.fillRect(s.x - tile * 0.42, s.y - tile * 0.2, tile * 0.05, tile * 0.2);
        ctx.fillRect(s.x + tile * 0.37, s.y - tile * 0.2, tile * 0.05, tile * 0.2);
        ctx.fillStyle = '#8f6540';
        ctx.fillRect(s.x - tile * 0.46, s.y - tile * 0.26, tile * 0.92, tile * 0.08);
        ctx.fillRect(s.x - tile * 0.46, s.y - tile * 0.48, tile * 0.92, tile * 0.07);
        ctx.fillRect(s.x - tile * 0.46, s.y - tile * 0.37, tile * 0.92, tile * 0.05);
        break;
      }
    }
  }

  /**
   * Butterflies and bees drift around the player's flowering and colourful
   * plants — a living sign that what they planted is doing something.
   */
  /**
   * New growth, marked the first time it's on screen: a faint ring opening
   * on the ground, then a few motes drifting up and fading. Gold over a
   * plant, pale green over ground cover. Quiet on purpose: the growth itself
   * is the thing to look at.
   */
  private drawGlints(camera: Camera, glints: GrowthGlint[], nowMs: number) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    ctx.save();
    for (const g of glints) {
      const s = camera.worldToScreen(g.x * TILE_SIZE, g.y * TILE_SIZE);
      if (s.x < -tile || s.y < -tile || s.x > camera.viewW + tile || s.y > camera.viewH + tile) continue;
      if (g.seenAt === null) g.seenAt = nowMs;
      const u = (nowMs - g.seenAt) / GLINT_MS;
      if (u < 0 || u >= 1) continue;
      const fade = u < 0.1 ? u / 0.1 : 1 - (u - 0.1) / 0.9;
      const seed = Math.floor(g.x * 31 + g.y * 17);
      // The ring, early on.
      if (u < 0.35) {
        const r = tile * (g.big ? 0.5 : 0.38) * (0.4 + u * 1.8);
        ctx.strokeStyle = g.big ? `rgba(255,236,160,${0.45 * (1 - u / 0.35)})` : `rgba(210,250,190,${0.4 * (1 - u / 0.35)})`;
        ctx.lineWidth = Math.max(1, tile * 0.025);
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, r, r * 0.45, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      const n = g.big ? 5 : 3;
      for (let i = 0; i < n; i++) {
        const phase = (u * 1.6 + i / n) % 1;
        const ox = Math.sin(seed + i * 2.1 + phase * 3) * tile * 0.28;
        const oy = -phase * tile * (g.big ? 0.9 : 0.55);
        const a = fade * Math.sin(phase * Math.PI) * 0.85;
        ctx.fillStyle = g.big ? `rgba(255,232,150,${a})` : `rgba(214,252,190,${a})`;
        ctx.beginPath();
        ctx.arc(s.x + ox, s.y + oy, Math.max(1, tile * (g.big ? 0.035 : 0.028)), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawPollinators(camera: Camera, state: GameState, bounds: { minX: number; maxX: number; minY: number; maxY: number }, now: number) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    let drawn = 0;
    // A lively bed has butterflies over it by day, more the livelier it is,
    // and at night the humming ones have glow-worms low in the leaves.
    const dark = 1 - daylightFactor(state.clock.totalMinutes);
    for (const bed of state.gardenBeds) {
      if (bed.x + bed.w < bounds.minX || bed.x > bounds.maxX || bed.y + bed.h < bounds.minY || bed.y > bounds.maxY) continue;
      const tier = bedLiveliness(state, bed.id).tier;
      if (tier < 2) continue;
      const n = tier - 1;
      for (let i = 0; i < n; i++) {
        const seed = Math.floor(bed.x * 7 + bed.y * 13) + i * 17;
        const ph = now * 0.0009 + seed;
        const bx = bed.x + bed.w / 2 + Math.sin(ph * 0.8 + i) * bed.w * 0.4;
        const by = bed.y + bed.h / 2 + Math.cos(ph * 1.1 + i * 2) * bed.h * 0.35 - 0.4;
        const sc = camera.worldToScreen(bx * TILE_SIZE, by * TILE_SIZE);
        if (dark > 0.6) {
          if (tier < 4) continue;
          const glow = 0.5 + 0.5 * Math.sin(now * 0.004 + seed);
          ctx.fillStyle = `rgba(190,255,150,${0.35 + glow * 0.55})`;
          ctx.beginPath();
          ctx.arc(sc.x, sc.y + tile * 0.35, tile * 0.03, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }
        const flap = Math.abs(Math.sin(now * 0.022 + seed)) * tile * 0.06 + tile * 0.01;
        ctx.fillStyle = i % 2 ? 'rgba(250,244,236,0.9)' : `hsla(${(seed * 37) % 360},65%,70%,0.9)`;
        ctx.beginPath();
        ctx.ellipse(sc.x - flap * 0.6, sc.y, flap, tile * 0.045, 0.3, 0, Math.PI * 2);
        ctx.ellipse(sc.x + flap * 0.6, sc.y, flap, tile * 0.045, -0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2a2018';
        ctx.fillRect(sc.x - 0.75, sc.y - tile * 0.03, 1.5, tile * 0.06);
        drawn++;
      }
    }
    for (const p of Object.values(state.plants)) {
      if (drawn >= 12) break;
      if (p.location.kind !== 'wild') continue;
      const { x, y } = p.location;
      if (x < bounds.minX || x > bounds.maxX || y < bounds.minY || y > bounds.maxY) continue;
      const def = PLANTS[p.defId];
      if (!def || (def.landscape !== 'flower' && def.landscape !== 'color') || stageFloat(p.growth) < 2) continue;
      if (p.seed % 3 !== 0 && def.landscape !== 'flower') continue;
      const look = lookFor(p.defId, p.variantId);
      const ph = now * 0.0011 + (p.seed % 50);
      const bx = x + Math.sin(ph) * 0.7;
      const by = y - 0.6 + Math.cos(ph * 1.3) * 0.35;
      const sc = camera.worldToScreen(bx * TILE_SIZE, by * TILE_SIZE);
      const flap = Math.abs(Math.sin(now * 0.025 + p.seed)) * tile * 0.06 + tile * 0.01;
      ctx.fillStyle = `hsla(${(look.accentHue + 40) % 360},70%,72%,0.9)`;
      ctx.beginPath();
      ctx.ellipse(sc.x - flap * 0.6, sc.y, flap, tile * 0.045, 0.3, 0, Math.PI * 2);
      ctx.ellipse(sc.x + flap * 0.6, sc.y, flap, tile * 0.045, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2a2018';
      ctx.fillRect(sc.x - 0.75, sc.y - tile * 0.03, 1.5, tile * 0.06);
      drawn++;
    }
  }

  /** Light sources that punch through the night: garden lanterns and glowing plants. */
  private drawNightLights(camera: Camera, state: GameState, bounds: { minX: number; maxX: number; minY: number; maxY: number }, now: number) {
    const darkness = 1 - daylightFactor(state.clock.totalMinutes);
    if (darkness < 0.2) return;
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    this.home.draw(ctx, camera, this.dpr, 'lit', Math.min(1, (darkness - 0.2) * 1.5));
    drawCreekMoonlight(ctx, camera, bounds, now, darkness);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = (wx: number, wy: number, r: number, color: [number, number, number], a: number) => {
      if (wx < bounds.minX - 3 || wx > bounds.maxX + 3 || wy < bounds.minY - 3 || wy > bounds.maxY + 3) return;
      const s = camera.worldToScreen(wx * TILE_SIZE, wy * TILE_SIZE);
      const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r * tile);
      g.addColorStop(0, `rgba(${color[0]},${color[1]},${color[2]},${a * darkness})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(s.x - r * tile, s.y - r * tile, r * tile * 2, r * tile * 2);
    };
    for (const d of state.decor) if (d.decorId === 'gardenLantern') glow(d.x, d.y - 0.55, 2.2, [255, 190, 100], 0.45);
    // The greenhouse lit from inside: a warm glow along its glass, and the garden door's light on the step.
    const gf = GREENHOUSE_FOOTPRINT;
    for (let i = 0; i < gf.w; i += 2) glow(gf.x + i + 1, gf.y + gf.h * 0.72, 1.8, [255, 196, 120], 0.32);
    for (let i = 0; i < gf.w; i += 3) glow(gf.x + i + 1.5, gf.y + gf.h * 0.38, 1.6, [255, 210, 140], 0.16);
    glow(GREENHOUSE_DOOR.x + 0.5, GREENHOUSE_DOOR.y + 0.1, 1.8, [255, 205, 130], 0.4);
    for (const p of Object.values(state.plants)) {
      if (p.location.kind !== 'wild') continue;
      const look = lookFor(p.defId, p.variantId);
      // A grown jack-o'-lantern with a candle in: the face shines, and flickers.
      if (look.candle && stageFloat(p.growth) >= 3) {
        const f = look.variegationColor ?? [40, 100, 66];
        const c: [number, number, number] = f[0] < 100 ? [255, 176, 72] : f[0] < 185 ? [120, 255, 205] : [190, 225, 255];
        const flick = 0.82 + 0.18 * Math.sin(now * 0.017 + p.seed) * Math.sin(now * 0.0061 + p.seed * 2);
        glow(p.location.x, p.location.y - 0.15, 1.1 + look.size * 1.2, c, 0.5 * flick);
        continue;
      }
      if (look.variegation !== 'glow' || !look.variegationColor) continue;
      const pulse = 0.8 + 0.2 * Math.sin(now * 0.002 + p.seed);
      const c = look.variegationColor[0] < 100 ? ([255, 170, 70] as [number, number, number]) : ([110, 190, 255] as [number, number, number]);
      glow(p.location.x, p.location.y - 0.4, 1 + stageFloat(p.growth) * 0.35, c, 0.4 * pulse);
    }
    if (state.tools.lantern && !state.player.inGreenhouse) glow(state.player.x + 0.2, state.player.y - 0.3, 3, [255, 200, 120], 0.3);
    if (this.october) this.octoberLights(camera, this.october, now, glow);
    // Headlights, whoever's out driving after dark.
    if (state.truck && (state.scott.activity === 'driving' || state.player.riding)) {
      const t = state.truck;
      const f = Renderer.DIR[t.facing];
      // One beam per lamp: side by side head-on, near and far side-on.
      const side = f[1] === 0;
      for (const k of [-1, 1]) {
        const ox = side ? 0 : k * 0.5;
        const oy = side ? k * 0.32 : 0;
        glow(t.x + f[0] * 1.9 + ox, t.y - 0.25 + f[1] * 1.2 + oy, 0.85, [255, 236, 180], 0.38);
      }
    }
    // Lightning bugs, over the stretches of the valley they keep to.
    const bugs = fireflyStrength(darkness, state.weather.condition);
    if (bugs > 0) {
      for (const area of FIREFLY_AREAS) {
        const r = area.rect;
        if (r.x + r.w < bounds.minX - 2 || r.x > bounds.maxX + 2 || r.y + r.h < bounds.minY - 2 || r.y > bounds.maxY + 2) continue;
        for (const b of fireflies(area, now)) {
          if (b.glow < 0.02 || b.x < bounds.minX - 1 || b.x > bounds.maxX + 1 || b.y < bounds.minY - 1 || b.y > bounds.maxY + 1) continue;
          const a = b.glow * bugs;
          const sp = camera.worldToScreen(b.x * TILE_SIZE, b.y * TILE_SIZE);
          const g = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, tile * 0.6);
          g.addColorStop(0, `rgba(214,255,120,${0.6 * a})`);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.fillRect(sp.x - tile * 0.6, sp.y - tile * 0.6, tile * 1.2, tile * 1.2);
          ctx.fillStyle = `rgba(250,255,200,${0.95 * a})`;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, Math.max(1, tile * 0.035), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  /**
   * Draws something turned `rot` quarter-turns about (cx, cy) on screen, the
   * way its kind turns (see data/turn.ts): spun flat for 'spin', mirrored
   * for the second pair of turns otherwise. `draw` gets the turn its own art
   * should show (only 'art' pieces have one: 0 or 1).
   */
  private withTurn(cx: number, cy: number, mode: TurnMode, rot: number, draw: (artRot: number) => void) {
    const r = normalRot(mode, rot);
    if (!r) return draw(0);
    const { ctx } = this;
    ctx.save();
    ctx.translate(cx, cy);
    if (mode === 'spin' && r % 2 === 1) ctx.rotate(r === 1 ? Math.PI / 2 : -Math.PI / 2);
    else if (r >= 2) ctx.scale(-1, 1);
    ctx.translate(-cx, -cy);
    draw(mode === 'art' ? r % 2 : 0);
    ctx.restore();
  }

  /** A piece of furniture, turned about its middle the way its kind turns. */
  private turnFurniture(camera: Camera, f: PlacedFurniture, draw: (p: PlacedFurniture) => void) {
    const c = camera.worldToScreen((f.x + 0.5) * TILE_SIZE, (f.y + 0.56) * TILE_SIZE);
    this.withTurn(c.x, c.y, furnitureTurn(f.kind), f.rot ?? 0, (artRot) => draw(f.rot ? { ...f, rot: artRot } : f));
  }

  /** A piece of garden decor, turned about its middle the way its kind turns. */
  private turnDecor(camera: Camera, d: PlacedDecor, draw: (p: PlacedDecor) => void) {
    const fp = yardFootprint(d.decorId, d.x, d.y, d.rot ?? 0, d.w && d.h ? { w: d.w, h: d.h } : undefined);
    const c = camera.worldToScreen((fp.x + fp.w / 2) * TILE_SIZE, (fp.y + fp.h / 2) * TILE_SIZE);
    this.withTurn(c.x, c.y, decorTurn(d.decorId), d.rot ?? 0, (artRot) => draw(d.rot ? { ...d, rot: artRot } : d));
  }

  /** Draws a character scaled about its feet, so resizing never lifts it off the ground. */
  /** Set while drawing a tender moment: faces with closed, smiling eyes. */
  private happyFaces = false;

  private atScale(camera: Camera, x: number, y: number, k: number, draw: () => void, tilt = 0) {
    const { ctx } = this;
    const screen = camera.worldToScreen(x * TILE_SIZE, y * TILE_SIZE);
    const footY = screen.y + TILE_SIZE * camera.zoom * 0.25;
    ctx.save();
    ctx.translate(screen.x, footY);
    // A lean, pivoting on the feet (radians; positive tips the head right).
    if (tilt) ctx.rotate(tilt);
    ctx.scale(k, k);
    ctx.translate(-screen.x, -footY);
    draw();
    ctx.restore();
  }

  /**
   * Caught: Scott turns and does one of a few cute things — dips her into a
   * kiss, spins her round, or bonks noses — then they stand smiling at each
   * other a while. Both are drawn side-on facing each other, each pivoting
   * on their feet, with a little flourish drifting up between them.
   */
  private drawKiss(camera: Camera, state: GameState, kiss: { t: number; ellenLeft: boolean; reaction: ChaseReaction }, now: number) {
    const tile = TILE_SIZE * camera.zoom;
    // Toward Scott is +1 when Ellen stands on the left.
    const toward = kiss.ellenLeft ? 1 : -1;
    const p = state.player;
    const ellenFacing: Facing = kiss.ellenLeft ? 'right' : 'left';
    const scott = { ...state.scott, activity: 'traveling' as const, facing: (kiss.ellenLeft ? 'left' : 'right') as Facing };
    // Up from the move, they sway a little, smiling at each other.
    const sway = smiling(kiss.t) ? Math.sin(now * 0.006) * 0.035 : 0;
    let ellenTilt = sway;
    let scottTilt = sway;
    let ex = p.x;
    if (kiss.reaction === 'spin') {
      // They join hands and spin round together, easing into one full turn.
      const u = Math.min(1, kiss.t / DIP_END);
      const turn = (1 - (1 - u) * (1 - u)) * Math.PI * 2;
      ellenTilt = toward * turn + sway;
      scottTilt = toward * turn + sway;
      ex = p.x + toward * 0.05 * Math.sin(turn);
    } else if (kiss.reaction === 'boop') {
      // A quick, playful bonk on the nose — a small, fast lean in and back.
      const dip = dipAmount(kiss.t) * 0.4;
      ellenTilt = -toward * 0.2 * dip + sway;
      scottTilt = -toward * 0.35 * dip + sway;
      ex = p.x + toward * 0.1 * dip;
    } else {
      // She tips back, away from him; he leans in over her. Angles and the
      // slide of her feet in under him are set so their faces meet at the
      // bottom of the dip (he's the taller by a head).
      const dip = dipAmount(kiss.t);
      ellenTilt = -toward * 0.45 * dip + sway;
      scottTilt = -toward * 0.6 * dip + sway;
      ex = p.x + toward * 0.15 * dip;
    }
    this.happyFaces = true;
    this.atScale(camera, scott.x, scott.y, CHARACTER_SCALE.scott, () => this.drawScott(camera, scott, 0), scottTilt);
    this.atScale(camera, ex, p.y, CHARACTER_SCALE.ellen, () => this.drawEllen(camera, ex, p.y, ellenFacing, 0, false, false), ellenTilt);
    this.happyFaces = false;

    const mid = camera.worldToScreen(((ex + scott.x) / 2) * TILE_SIZE, p.y * TILE_SIZE);
    const flourish = kiss.reaction === 'kiss' ? (x: number, y: number, r: number, a: number) => this.drawHeart(x, y, r, a) : (x: number, y: number, r: number, a: number) => this.drawTwinkle(x, y, r, a);
    if (kiss.reaction === 'kiss') {
      const dip = dipAmount(kiss.t);
      if (dip > 0.6) {
        const rise = (kiss.t / DIP_END) * tile * 0.6;
        flourish(mid.x + Math.sin(now * 0.004) * tile * 0.05, mid.y - tile * 1.1 - rise, tile * 0.09, Math.min(1, (dip - 0.6) * 2.5));
      }
    } else if (kiss.t < DIP_END) {
      // A twinkle at the height of the spin, or right as noses meet.
      const u = kiss.t / DIP_END;
      flourish(mid.x, mid.y - tile * 0.95, tile * 0.09, Math.sin(u * Math.PI));
    }
    if (smiling(kiss.t)) {
      // A couple of small hearts or rings drifting up while they smile.
      const u = (kiss.t - DIP_END) / (1 - DIP_END);
      for (let i = 0; i < 2; i++) {
        const k = (u * 1.6 + i * 0.5) % 1;
        const alpha = Math.sin(k * Math.PI);
        flourish(mid.x + (i ? 1 : -1) * tile * 0.18 + Math.sin(now * 0.005 + i) * tile * 0.04, mid.y - tile * 1.2 - k * tile * 0.7, tile * 0.06, alpha);
      }
    }
  }

  private drawHeart(hx: number, hy: number, r: number, alpha: number) {
    const { ctx } = this;
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.fillStyle = '#d9534f';
    ctx.beginPath();
    ctx.moveTo(hx, hy + r * 1.1);
    ctx.bezierCurveTo(hx - r * 1.6, hy - r * 0.2, hx - r * 0.7, hy - r * 1.4, hx, hy - r * 0.5);
    ctx.bezierCurveTo(hx + r * 0.7, hy - r * 1.4, hx + r * 1.6, hy - r * 0.2, hx, hy + r * 1.1);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  /** A little gold ring, like a ripple in the air, for the spin and the boop. */
  private drawTwinkle(hx: number, hy: number, r: number, alpha: number) {
    const { ctx } = this;
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.strokeStyle = '#f6d860';
    ctx.lineWidth = Math.max(1, r * 0.32);
    ctx.beginPath();
    ctx.arc(hx, hy, r * 0.7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  private drawFox(camera: Camera, x: number, y: number, now: number) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    const screen = camera.worldToScreen(x * TILE_SIZE, y * TILE_SIZE);
    const bob = Math.sin(now * 0.006) * tile * 0.03;
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(screen.x, screen.y + tile * 0.2, tile * 0.22, tile * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c96a34';
    ctx.beginPath();
    ctx.ellipse(screen.x, screen.y + bob, tile * 0.2, tile * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(screen.x - tile * 0.1, screen.y - tile * 0.08 + bob);
    ctx.lineTo(screen.x - tile * 0.16, screen.y - tile * 0.22 + bob);
    ctx.lineTo(screen.x - tile * 0.02, screen.y - tile * 0.12 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(screen.x + tile * 0.1, screen.y - tile * 0.08 + bob);
    ctx.lineTo(screen.x + tile * 0.16, screen.y - tile * 0.22 + bob);
    ctx.lineTo(screen.x + tile * 0.02, screen.y - tile * 0.12 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f4ecd8';
    ctx.beginPath();
    ctx.arc(screen.x + tile * 0.1, screen.y + tile * 0.02 + bob, tile * 0.07, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c96a34';
    ctx.beginPath();
    ctx.ellipse(screen.x - tile * 0.2, screen.y + tile * 0.06 + bob, tile * 0.14, tile * 0.06, -0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  private static readonly DIR: Record<Facing, [number, number]> = {
    up: [0, -1],
    down: [0, 1],
    left: [-1, 0],
    right: [1, 0],
  };

  /**
   * Ellen: a field botanist, not a generic sprite — vest, backpack, wide
   * hat, satchel with a hand lens, a long dark ponytail, and the recurring
   * handmade detail, a crocheted scarf. `crouching` renders her brief
   * collect/examine pose.
   *
   * Layering depends on facing: from the front her face is always on top and
   * the ponytail hangs behind her; from behind the ponytail falls down her
   * back over the pack; in profile it streams off the back of her head.
   */
  /**
   * The mini truck: a small flatbed in faded sage with a cream roof, seen
   * side-on when it faces left or right, end-on otherwise. Whatever rides
   * in the back is drawn there in its own leaf colour. Driving, Ellen's
   * hat shows in the cab.
   */
  private drawTruck(camera: Camera, t: { x: number; y: number; facing: Facing; bed: { defId: string; variantId: string }[] }, now: number, riding: boolean, moving: boolean, who: 'ellen' | 'scott' = 'ellen') {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    const s = camera.worldToScreen(t.x * TILE_SIZE, t.y * TILE_SIZE);
    const side = t.facing === 'left' || t.facing === 'right';
    const bob = moving ? Math.sin(now / 55) * tile * 0.015 : 0;
    // One truck between the two of them: whoever's driving shows in the cab.
    const scotts = who === 'scott';
    const body = '#8ea16e';
    const bodyDark = '#63784b';
    const cream = '#efe3c4';
    const glass = '#bcd8c8';
    const tyre = '#2a2c28';
    const hub = '#cfc7b3';
    const timber = '#6b5236';
    ctx.save();
    ctx.translate(s.x, s.y);
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(0, tile * 0.06, side ? tile * 1.15 : tile * 0.68, tile * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(0, bob);
    const plantsInBed = (x0: number, w: number, y0: number, scale: number) => {
      const n = t.bed.length;
      if (!n) return;
      const cols = Math.min(n, 6);
      for (let i = 0; i < n; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const px = x0 + ((col + 0.5) / cols) * w;
        const py = y0 - row * tile * 0.16 * scale;
        const look = lookFor(t.bed[i].defId, t.bed[i].variantId);
        ctx.fillStyle = '#b4633f';
        ctx.fillRect(px - tile * 0.07 * scale, py - tile * 0.1 * scale, tile * 0.14 * scale, tile * 0.1 * scale);
        ctx.fillStyle = `hsl(${look.hue} ${look.sat}% ${look.light}%)`;
        for (let k = 0; k < 3; k++) {
          const a = -Math.PI / 2 + (k - 1) * 0.9;
          ctx.beginPath();
          ctx.ellipse(px + Math.cos(a) * tile * 0.07 * scale, py - tile * 0.12 * scale + Math.sin(a) * tile * 0.07 * scale, tile * 0.075 * scale, tile * 0.045 * scale, a, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };
    const hat = () => {
      if (scotts) {
        // Scott at the wheel: blonde hair and beard.
        ctx.fillStyle = SCOTT_APPEARANCE.skin;
        ctx.beginPath();
        ctx.arc(0, 0, tile * 0.11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = SCOTT_APPEARANCE.hair;
        ctx.beginPath();
        ctx.arc(0, -tile * 0.02, tile * 0.11, Math.PI * 1.05, Math.PI * 1.95);
        ctx.fill();
        ctx.fillStyle = SCOTT_APPEARANCE.beard;
        ctx.beginPath();
        ctx.arc(0, tile * 0.02, tile * 0.09, Math.PI * 0.1, Math.PI * 0.9);
        ctx.fill();
        return;
      }
      ctx.fillStyle = ELLEN_APPEARANCE.skin;
      ctx.beginPath();
      ctx.arc(0, 0, tile * 0.11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ELLEN_APPEARANCE.hat;
      ctx.beginPath();
      ctx.ellipse(0, -tile * 0.07, tile * 0.2, tile * 0.05, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -tile * 0.1, tile * 0.11, Math.PI, Math.PI * 2);
      ctx.fill();
    };
    if (side) {
      if (t.facing === 'left') ctx.scale(-1, 1);
      const L = tile * 2.2;
      const H = tile * 0.5;
      const bedW = L * 0.56;
      const x0 = -L / 2;
      // Flatbed with timber sides
      ctx.fillStyle = bodyDark;
      ctx.fillRect(x0, -H * 0.9, bedW, H * 0.9);
      ctx.fillStyle = timber;
      ctx.fillRect(x0, -H * 1.15, bedW, H * 0.3);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      for (let i = 1; i < 5; i++) ctx.fillRect(x0 + (bedW * i) / 5, -H * 1.15, tile * 0.02, H * 0.3);
      plantsInBed(x0 + tile * 0.05, bedW - tile * 0.1, -H * 1.05, 1);
      // Cab
      const cx0 = x0 + bedW;
      const cabW = L - bedW;
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(cx0, -H * 0.9);
      ctx.lineTo(cx0, -H * 2.05);
      ctx.lineTo(cx0 + cabW * 0.55, -H * 2.05);
      ctx.lineTo(cx0 + cabW * 0.8, -H * 1.35);
      ctx.lineTo(cx0 + cabW, -H * 1.3);
      ctx.lineTo(cx0 + cabW, 0);
      ctx.lineTo(x0, 0);
      ctx.lineTo(x0, -H * 0.9);
      ctx.closePath();
      ctx.fill();
      // Roof
      ctx.fillStyle = cream;
      ctx.fillRect(cx0 - tile * 0.02, -H * 2.15, cabW * 0.6, H * 0.16);
      // Window
      ctx.fillStyle = glass;
      ctx.beginPath();
      ctx.moveTo(cx0 + cabW * 0.08, -H * 1.95);
      ctx.lineTo(cx0 + cabW * 0.5, -H * 1.95);
      ctx.lineTo(cx0 + cabW * 0.72, -H * 1.38);
      ctx.lineTo(cx0 + cabW * 0.08, -H * 1.38);
      ctx.closePath();
      ctx.fill();
      if (riding) {
        ctx.save();
        ctx.translate(cx0 + cabW * 0.3, -H * 1.55);
        hat();
        ctx.restore();
      }
      // Door line, headlight, bumper
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = Math.max(1, tile * 0.02);
      ctx.beginPath();
      ctx.moveTo(cx0 + cabW * 0.08, -H * 1.3);
      ctx.lineTo(cx0 + cabW * 0.08, -H * 0.1);
      ctx.stroke();
      ctx.fillStyle = '#f8e9b8';
      ctx.fillRect(cx0 + cabW - tile * 0.07, -H * 1.05, tile * 0.06, tile * 0.09);
      ctx.fillStyle = bodyDark;
      ctx.fillRect(x0, -H * 0.12, L, H * 0.12);
      // Wheels
      const spin = moving ? now / 90 : 0;
      for (const wx of [x0 + L * 0.2, x0 + L * 0.78]) {
        ctx.fillStyle = tyre;
        ctx.beginPath();
        ctx.arc(wx, 0, tile * 0.19, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = hub;
        ctx.beginPath();
        ctx.arc(wx, 0, tile * 0.09, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = tyre;
        ctx.lineWidth = Math.max(1, tile * 0.025);
        ctx.beginPath();
        ctx.moveTo(wx + Math.cos(spin) * tile * 0.08, Math.sin(spin) * tile * 0.08);
        ctx.lineTo(wx - Math.cos(spin) * tile * 0.08, -Math.sin(spin) * tile * 0.08);
        ctx.stroke();
      }
    } else {
      const front = t.facing === 'down';
      const W = tile * 1.2;
      const H = tile * 0.5;
      const x0 = -W / 2;
      // Wheels peek out either side
      ctx.fillStyle = tyre;
      ctx.fillRect(x0 - tile * 0.05, -tile * 0.22, tile * 0.16, tile * 0.28);
      ctx.fillRect(x0 + W - tile * 0.11, -tile * 0.22, tile * 0.16, tile * 0.28);
      if (front) {
        // Cab first, bed hidden behind it
        ctx.fillStyle = body;
        ctx.fillRect(x0, -H * 2.0, W, H * 2.0);
        ctx.fillStyle = cream;
        ctx.fillRect(x0 - tile * 0.02, -H * 2.1, W + tile * 0.04, H * 0.16);
        ctx.fillStyle = glass;
        ctx.fillRect(x0 + W * 0.1, -H * 1.9, W * 0.8, H * 0.55);
        if (riding) {
          ctx.save();
          ctx.translate(0, -H * 1.55);
          hat();
          ctx.restore();
        }
        ctx.fillStyle = bodyDark;
        ctx.fillRect(x0, -H * 0.3, W, H * 0.3);
        ctx.fillStyle = '#f8e9b8';
        ctx.fillRect(x0 + W * 0.1, -H * 0.6, W * 0.14, H * 0.22);
        ctx.fillRect(x0 + W * 0.76, -H * 0.6, W * 0.14, H * 0.22);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        for (let i = 0; i < 4; i++) ctx.fillRect(x0 + W * 0.32 + i * W * 0.1, -H * 0.62, W * 0.05, H * 0.26);
      } else {
        // Seen from behind: the bed, its load, and the cab roof beyond
        ctx.fillStyle = body;
        ctx.fillRect(x0 + W * 0.08, -H * 2.2, W * 0.84, H * 1.2);
        ctx.fillStyle = cream;
        ctx.fillRect(x0 + W * 0.06, -H * 2.3, W * 0.88, H * 0.16);
        ctx.fillStyle = glass;
        ctx.fillRect(x0 + W * 0.16, -H * 2.1, W * 0.68, H * 0.45);
        plantsInBed(x0 + tile * 0.08, W - tile * 0.16, -H * 0.95, 0.9);
        ctx.fillStyle = timber;
        ctx.fillRect(x0, -H * 1.0, W, H * 0.32);
        ctx.fillStyle = bodyDark;
        ctx.fillRect(x0, -H * 0.68, W, H * 0.68);
        ctx.fillStyle = '#d8563c';
        ctx.fillRect(x0 + W * 0.08, -H * 0.5, W * 0.12, H * 0.18);
        ctx.fillRect(x0 + W * 0.8, -H * 0.5, W * 0.12, H * 0.18);
        if (riding) {
          ctx.save();
          ctx.translate(0, -H * 1.85);
          hat();
          ctx.restore();
        }
      }
    }
    ctx.restore();
  }

  private drawEllen(camera: Camera, x: number, y: number, facing: Facing, now: number, moving: boolean, crouching: boolean, held: HeldFind | null = null) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    const screen = camera.worldToScreen(x * TILE_SIZE, y * TILE_SIZE);
    const dir = Renderer.DIR[facing];
    const s = facing === 'left' ? -1 : 1;
    const isSide = facing === 'left' || facing === 'right';
    const isBack = facing === 'up';
    const isFront = facing === 'down';

    const walkPhase = moving ? now * 0.013 : now * 0.003;
    const walkAmp = moving ? 1 : 0.3;
    const bob = Math.abs(Math.sin(walkPhase)) * -tile * 0.025 * walkAmp;
    const stride = moving ? Math.sin(walkPhase) : 0;
    const squash = crouching ? 0.72 : 1;
    const lift = crouching ? tile * 0.1 : 0;

    const cx = screen.x;
    const cy = screen.y + bob + lift;
    const footY = screen.y + tile * 0.25;

    // A thin dark outline on every silhouette-defining shape, so she reads
    // as a distinct figure against any background at small zoom instead of
    // blurring into a same-toned blob.
    const OUTLINE = 'rgba(28,20,12,0.55)';
    const outlineWidth = Math.max(1, tile * 0.016);
    const outline = () => {
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = outlineWidth;
      ctx.stroke();
    };

    // Slim, upright proportions: narrow shoulders, a clearly tapered waist,
    // and legs rather than a single pants blob. Profile is narrower still.
    const shoulderY = cy - tile * 0.17 * squash;
    const waistY = cy + tile * 0.06 * squash;
    const hipY = cy + tile * 0.12 * squash;
    const shoulderW = tile * (isSide ? 0.075 : 0.11);
    const waistW = tile * (isSide ? 0.058 : 0.068);
    const hipW = tile * (isSide ? 0.062 : 0.074);
    const headR = tile * 0.1;
    const headY = cy - tile * 0.3 * squash;

    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.beginPath();
    ctx.ellipse(cx, screen.y + tile * 0.26, tile * (isSide ? 0.13 : 0.12), tile * 0.05, 0, 0, Math.PI * 2);
    ctx.fill();

    const tailSway = Math.sin(walkPhase - 0.8) * tile * 0.03 * walkAmp;

    const drawPack = () => {
      const packX = isSide ? cx - s * tile * 0.1 : cx;
      const packY = cy - tile * 0.04 * squash;
      const packW = tile * (isSide ? 0.065 : 0.1);
      const packH = tile * 0.13 * squash;
      ctx.fillStyle = ELLEN_APPEARANCE.backpack;
      ctx.beginPath();
      ctx.roundRect(packX - packW, packY - packH, packW * 2, packH * 2, tile * 0.04);
      ctx.fill();
      outline();
      // flap + buckle
      ctx.fillStyle = ELLEN_APPEARANCE.backpackStrap;
      ctx.beginPath();
      ctx.roundRect(packX - packW, packY - packH, packW * 2, packH * 0.7, tile * 0.04);
      ctx.fill();
      if (isBack) {
        ctx.fillStyle = '#cbb78a';
        ctx.fillRect(packX - tile * 0.012, packY - packH * 0.35, tile * 0.024, tile * 0.03);
      }
    };

    const drawLegs = () => {
      const legW = Math.max(2, tile * 0.05);
      ctx.lineCap = 'round';
      const legs: Array<[number, number]> = isSide
        ? [[-1, -stride], [1, stride]]
        : [[-1, stride], [1, -stride]];
      for (const [side, swing] of legs) {
        const topX = isSide ? cx + side * tile * 0.012 : cx + side * tile * 0.038;
        const footX = isSide ? topX + s * swing * tile * 0.07 : topX;
        const fy = isSide ? footY : footY - Math.max(0, swing) * tile * 0.03;
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = legW + outlineWidth * 2;
        ctx.beginPath();
        ctx.moveTo(topX, hipY);
        ctx.lineTo(footX, fy - tile * 0.03);
        ctx.stroke();
        ctx.strokeStyle = ELLEN_APPEARANCE.pants;
        ctx.lineWidth = legW;
        ctx.stroke();
        // boot
        ctx.fillStyle = ELLEN_APPEARANCE.boots;
        ctx.beginPath();
        if (isSide) {
          ctx.ellipse(footX + s * tile * 0.015, fy, tile * 0.045, tile * 0.03, 0, 0, Math.PI * 2);
        } else {
          ctx.ellipse(footX, fy, tile * 0.034, tile * 0.034, 0, 0, Math.PI * 2);
        }
        ctx.fill();
        outline();
      }
      ctx.lineCap = 'butt';
    };

    // Up over her head with it, springing a little past where it settles, and down again into the satchel.
    const lifted = held ? Math.min(1, held.t / 0.12) * Math.min(1, (1 - held.t) / 0.1) * (1 + Math.sin(Math.min(1, held.t / 0.24) * Math.PI) * 0.16) : 0;
    const handsY = headY - headR * 0.2 - tile * 0.2 * lifted;

    // Slim shirt-sleeved arms, swinging opposite the legs.
    const drawArm = (side: number, swing: number) => {
      if (held) return;
      const armW = Math.max(2, tile * 0.04);
      const sx = isSide ? cx + side * tile * 0.01 : cx + side * (shoulderW - tile * 0.01);
      const sy = shoulderY + tile * 0.025;
      const hx = isSide ? sx + s * swing * tile * 0.08 : sx + side * tile * 0.022;
      const hy = isSide ? cy + tile * 0.07 * squash : cy + tile * 0.07 * squash - swing * tile * 0.025;
      ctx.lineCap = 'round';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = armW + outlineWidth * 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.strokeStyle = ELLEN_APPEARANCE.shirt;
      ctx.lineWidth = armW;
      ctx.stroke();
      ctx.lineCap = 'butt';
      ctx.fillStyle = ELLEN_APPEARANCE.skin;
      ctx.beginPath();
      ctx.arc(hx, hy + tile * 0.012, tile * 0.024, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawTorso = () => {
      ctx.fillStyle = ELLEN_APPEARANCE.vest;
      ctx.beginPath();
      ctx.moveTo(cx - shoulderW, shoulderY);
      ctx.quadraticCurveTo(cx - waistW * 1.05, cy - tile * 0.04 * squash, cx - waistW, waistY);
      ctx.quadraticCurveTo(cx - hipW, (waistY + hipY) / 2, cx - hipW, hipY);
      ctx.lineTo(cx + hipW, hipY);
      ctx.quadraticCurveTo(cx + hipW, (waistY + hipY) / 2, cx + waistW, waistY);
      ctx.quadraticCurveTo(cx + waistW * 1.05, cy - tile * 0.04 * squash, cx + shoulderW, shoulderY);
      ctx.quadraticCurveTo(cx, shoulderY - tile * 0.03 * squash, cx - shoulderW, shoulderY);
      ctx.closePath();
      ctx.fill();
      outline();
      // belt line
      ctx.fillStyle = ELLEN_APPEARANCE.pants;
      ctx.fillRect(cx - waistW, waistY - tile * 0.008, waistW * 2, tile * 0.03);
      if (isFront) {
        // open vest over the shirt
        ctx.fillStyle = ELLEN_APPEARANCE.shirt;
        ctx.beginPath();
        ctx.moveTo(cx - tile * 0.03, shoulderY);
        ctx.lineTo(cx + tile * 0.03, shoulderY);
        ctx.lineTo(cx, waistY - tile * 0.01);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = ELLEN_APPEARANCE.vestTrim;
        ctx.lineWidth = Math.max(1, tile * 0.015);
        ctx.stroke();
      } else if (isSide) {
        ctx.strokeStyle = ELLEN_APPEARANCE.vestTrim;
        ctx.lineWidth = Math.max(1, tile * 0.015);
        ctx.beginPath();
        ctx.moveTo(cx + s * shoulderW * 0.7, shoulderY + tile * 0.01);
        ctx.lineTo(cx + s * waistW * 0.8, waistY - tile * 0.01);
        ctx.stroke();
      }
    };

    // crocheted scarf — the recurring handmade touch
    const drawScarf = () => {
      const scarfY = shoulderY - tile * 0.005;
      ctx.fillStyle = ELLEN_APPEARANCE.crochetScarf;
      ctx.beginPath();
      ctx.ellipse(cx, scarfY, tile * (isSide ? 0.055 : 0.07), tile * 0.03, 0, 0, Math.PI * 2);
      ctx.fill();
      outline();
      if (!isBack) {
        // a trailing end, knotted at the front
        const endX = cx + (isSide ? s * tile * 0.035 : tile * 0.03);
        ctx.beginPath();
        ctx.moveTo(endX - tile * 0.018, scarfY);
        ctx.lineTo(endX + tile * 0.018, scarfY);
        ctx.lineTo(endX + tile * 0.012 + tailSway * 0.3, scarfY + tile * 0.1);
        ctx.lineTo(endX - tile * 0.02 + tailSway * 0.3, scarfY + tile * 0.09);
        ctx.closePath();
        ctx.fill();
        outline();
      }
      ctx.fillStyle = ELLEN_APPEARANCE.crochetScarfAlt;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.arc(cx + i * tile * (isSide ? 0.02 : 0.026), scarfY, Math.max(0.6, tile * 0.008), 0, Math.PI * 2);
        ctx.fill();
      }
    };

    // satchel + hand lens at the hip
    const drawSatchel = () => {
      const hipX = isSide ? cx + s * tile * 0.03 : cx + tile * 0.1;
      const py = hipY - tile * 0.02;
      ctx.strokeStyle = ELLEN_APPEARANCE.backpackStrap;
      ctx.lineWidth = Math.max(1, tile * 0.014);
      ctx.beginPath();
      ctx.moveTo(isSide ? cx - s * tile * 0.03 : cx - tile * 0.08, shoulderY + tile * 0.01);
      ctx.lineTo(hipX, py - tile * 0.04);
      ctx.stroke();
      ctx.fillStyle = ELLEN_APPEARANCE.pouch;
      ctx.beginPath();
      ctx.roundRect(hipX - tile * 0.04, py - tile * 0.04, tile * 0.08, tile * 0.07, tile * 0.02);
      ctx.fill();
      outline();
      ctx.strokeStyle = '#cbb78a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(hipX, py - tile * 0.005, tile * 0.02, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = ELLEN_APPEARANCE.lensGlint;
      ctx.beginPath();
      ctx.arc(hipX, py - tile * 0.005, tile * 0.01, 0, Math.PI * 2);
      ctx.fill();
    };

    // long dark ponytail, gathered with a crocheted tie
    const drawPonytail = (base: [number, number], ctrl: [number, number], tip: [number, number], width: number) => {
      this.fillTaperedStrand(base, ctrl, tip, width, width * 0.35, ELLEN_APPEARANCE.hair, OUTLINE, outlineWidth);
      ctx.fillStyle = ELLEN_APPEARANCE.crochetScarf;
      ctx.beginPath();
      ctx.arc(base[0], base[1], width * 0.5, 0, Math.PI * 2);
      ctx.fill();
      outline();
    };

    const drawHead = () => {
      // neck
      ctx.fillStyle = ELLEN_APPEARANCE.skin;
      ctx.fillRect(cx - tile * 0.025, headY + headR * 0.6, tile * 0.05, shoulderY - headY - headR * 0.4);

      // hair mass (the whole back of her head)
      ctx.fillStyle = ELLEN_APPEARANCE.hair;
      ctx.beginPath();
      ctx.arc(cx, headY, headR, 0, Math.PI * 2);
      ctx.fill();
      outline();
      if (isBack) return;

      // face, set toward whichever way she's looking
      const faceX = cx + (isSide ? s * headR * 0.28 : 0);
      ctx.fillStyle = ELLEN_APPEARANCE.skin;
      ctx.beginPath();
      ctx.ellipse(faceX, headY + headR * 0.14, headR * (isSide ? 0.72 : 0.8), headR * 0.84, 0, 0, Math.PI * 2);
      ctx.fill();
      if (isSide) {
        // nose + ear
        ctx.beginPath();
        ctx.arc(cx + s * headR * 0.95, headY + headR * 0.22, headR * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx - s * headR * 0.1, headY + headR * 0.25, headR * 0.16, 0, Math.PI * 2);
        ctx.fill();
      }

      // side-swept fringe under the brim
      ctx.fillStyle = ELLEN_APPEARANCE.hair;
      ctx.beginPath();
      if (isSide) {
        ctx.moveTo(cx - s * headR * 0.2, headY - headR * 0.75);
        ctx.quadraticCurveTo(cx + s * headR * 0.9, headY - headR * 0.75, cx + s * headR * 0.95, headY - headR * 0.25);
        ctx.quadraticCurveTo(cx + s * headR * 0.4, headY - headR * 0.35, cx - s * headR * 0.05, headY - headR * 0.1);
      } else {
        ctx.moveTo(cx - headR * 0.85, headY + headR * 0.1);
        ctx.quadraticCurveTo(cx - headR * 0.6, headY - headR * 0.75, cx + headR * 0.2, headY - headR * 0.72);
        ctx.quadraticCurveTo(cx + headR * 0.75, headY - headR * 0.6, cx + headR * 0.88, headY - headR * 0.05);
        ctx.quadraticCurveTo(cx + headR * 0.5, headY - headR * 0.4, cx - headR * 0.1, headY - headR * 0.35);
        ctx.quadraticCurveTo(cx - headR * 0.55, headY - headR * 0.2, cx - headR * 0.85, headY + headR * 0.1);
      }
      ctx.closePath();
      ctx.fill();

      // eyes, brows, blush, mouth — all below the brim, never under it
      const eyeY = headY + headR * 0.12;
      const eyeR = Math.max(1, headR * 0.13);
      const eyes = isSide ? [cx + s * headR * 0.55] : [cx - headR * 0.36, cx + headR * 0.36];
      ctx.fillStyle = '#2a2018';
      if (this.happyFaces) {
        // eyes closed in happy upturned arcs
        ctx.strokeStyle = '#2a2018';
        ctx.lineWidth = Math.max(1, eyeR * 0.7);
        ctx.lineCap = 'round';
        for (const ex of eyes) {
          ctx.beginPath();
          ctx.arc(ex, eyeY + eyeR * 0.6, eyeR * 1.1, 1.15 * Math.PI, 1.85 * Math.PI);
          ctx.stroke();
        }
        ctx.lineCap = 'butt';
      } else {
        for (const ex of eyes) {
          ctx.beginPath();
          ctx.ellipse(ex, eyeY, eyeR, eyeR * 1.25, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (tile >= 40 && !this.happyFaces) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        for (const ex of eyes) {
          ctx.beginPath();
          ctx.arc(ex + eyeR * 0.35, eyeY - eyeR * 0.45, eyeR * 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = ELLEN_APPEARANCE.hair;
        ctx.lineWidth = Math.max(1, headR * 0.08);
        ctx.lineCap = 'round';
        for (const ex of eyes) {
          ctx.beginPath();
          ctx.moveTo(ex - eyeR * 1.2, eyeY - eyeR * 2.1);
          ctx.lineTo(ex + eyeR * 1.2, eyeY - eyeR * 2.3);
          ctx.stroke();
        }
        ctx.lineCap = 'butt';
      }
      ctx.fillStyle = ELLEN_APPEARANCE.blush;
      const blushX = isSide ? [cx + s * headR * 0.45] : [cx - headR * 0.52, cx + headR * 0.52];
      const flush = this.happyFaces ? 1.35 : 1;
      for (const bx of blushX) {
        ctx.beginPath();
        ctx.ellipse(bx, headY + headR * 0.45, headR * 0.17 * flush, headR * 0.1 * flush, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#8a4a3a';
      ctx.lineWidth = Math.max(1, headR * 0.08);
      ctx.beginPath();
      const mouthX = isSide ? cx + s * headR * 0.62 : cx;
      // a wider, happier smile in a tender moment
      ctx.arc(mouthX, headY + headR * (this.happyFaces ? 0.44 : 0.5), headR * (this.happyFaces ? 0.22 : 0.16), 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    };

    // wide-brim field hat, sitting high enough to frame the face
    const drawHat = () => {
      const brimY = headY - headR * 0.62;
      if (isOctober()) {
        // In October, the field hat's put away for a witch's hat: wide brim, tall crown, a bend at the tip.
        ctx.fillStyle = '#2c1d3a';
        ctx.beginPath();
        ctx.ellipse(cx + (isSide ? s * tile * 0.012 : 0), brimY, tile * (isSide ? 0.16 : 0.17), tile * 0.045, 0, 0, Math.PI * 2);
        ctx.fill();
        outline();
        const lean = (isSide ? s : 1) * tile * 0.06;
        ctx.beginPath();
        ctx.moveTo(cx - tile * 0.08, brimY);
        ctx.quadraticCurveTo(cx - tile * 0.04, brimY - tile * 0.16, cx + lean * 0.4, brimY - tile * 0.26);
        ctx.quadraticCurveTo(cx + lean * 1.4, brimY - tile * 0.29, cx + lean * 1.8, brimY - tile * 0.22);
        ctx.quadraticCurveTo(cx + lean * 0.8, brimY - tile * 0.2, cx + tile * 0.08, brimY);
        ctx.closePath();
        ctx.fill();
        outline();
        ctx.fillStyle = '#e07a24';
        ctx.fillRect(cx - tile * 0.075, brimY - tile * 0.035, tile * 0.15, tile * 0.026);
        ctx.fillStyle = '#f2c84a';
        ctx.fillRect(cx - tile * 0.016, brimY - tile * 0.038, tile * 0.032, tile * 0.032);
        return;
      }
      ctx.fillStyle = ELLEN_APPEARANCE.hat;
      ctx.beginPath();
      ctx.ellipse(cx + (isSide ? s * tile * 0.012 : 0), brimY, tile * (isSide ? 0.15 : 0.16), tile * 0.042, 0, 0, Math.PI * 2);
      ctx.fill();
      outline();
      ctx.beginPath();
      ctx.moveTo(cx - tile * 0.075, brimY);
      ctx.quadraticCurveTo(cx - tile * 0.075, brimY - tile * 0.1, cx, brimY - tile * 0.1);
      ctx.quadraticCurveTo(cx + tile * 0.075, brimY - tile * 0.1, cx + tile * 0.075, brimY);
      ctx.closePath();
      ctx.fill();
      outline();
      ctx.fillStyle = ELLEN_APPEARANCE.hatBand;
      ctx.fillRect(cx - tile * 0.075, brimY - tile * 0.03, tile * 0.15, tile * 0.024);
    };

    const armSwing = stride;
    if (isBack) {
      drawLegs();
      drawArm(-1, -armSwing);
      drawArm(1, armSwing);
      drawTorso();
      drawScarf();
      drawPack();
      drawHead();
      drawHat();
      drawPonytail(
        [cx, headY + headR * 0.35],
        [cx + tailSway * 0.5, headY + tile * 0.14],
        [cx + tailSway, headY + tile * 0.3],
        tile * 0.055
      );
    } else if (isSide) {
      drawPack();
      drawArm(-1, -armSwing);
      drawLegs();
      drawTorso();
      drawScarf();
      drawSatchel();
      drawPonytail(
        [cx - s * headR * 0.85, headY - headR * 0.05],
        [cx - s * tile * 0.17, headY + tile * 0.04],
        [cx - s * tile * (moving ? 0.19 : 0.13) + tailSway, headY + tile * (moving ? 0.2 : 0.25)],
        tile * 0.05
      );
      drawHead();
      drawHat();
      drawArm(1, armSwing);
    } else {
      // Front: the ponytail hangs behind her, peeking out past her shoulder
      // as it sways, so it never crosses her face.
      drawPonytail(
        [cx + headR * 0.4, headY + headR * 0.2],
        [cx + tile * 0.1 + tailSway * 0.5, headY + tile * 0.12],
        [cx + tile * 0.1 + tailSway, headY + tile * 0.26],
        tile * 0.05
      );
      drawLegs();
      drawTorso();
      drawArm(-1, -armSwing);
      drawArm(1, armSwing);
      drawScarf();
      drawSatchel();
      // backpack straps over the shoulders
      ctx.strokeStyle = ELLEN_APPEARANCE.backpackStrap;
      ctx.lineWidth = Math.max(1, tile * 0.02);
      ctx.beginPath();
      ctx.moveTo(cx - shoulderW * 0.72, shoulderY + tile * 0.01);
      ctx.lineTo(cx - waistW * 0.75, waistY - tile * 0.02);
      ctx.moveTo(cx + shoulderW * 0.72, shoulderY + tile * 0.01);
      ctx.lineTo(cx + waistW * 0.75, waistY - tile * 0.02);
      ctx.stroke();
      drawHead();
      drawHat();
    }

    if (held) {
      // Both arms up, and the find in her hands, drawn over her hat for all to see.
      const armW = Math.max(2, tile * 0.04);
      const spread = isSide ? 0.05 : 0.085;
      for (const side of [-1, 1]) {
        const sx = cx + side * (shoulderW - tile * 0.01);
        const hx = cx + side * tile * spread;
        ctx.lineCap = 'round';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = armW + outlineWidth * 2;
        ctx.beginPath();
        ctx.moveTo(sx, shoulderY + tile * 0.02);
        ctx.quadraticCurveTo(cx + side * tile * 0.17, (shoulderY + handsY) / 2, hx, handsY);
        ctx.stroke();
        ctx.strokeStyle = ELLEN_APPEARANCE.shirt;
        ctx.lineWidth = armW;
        ctx.stroke();
        ctx.lineCap = 'butt';
        ctx.fillStyle = ELLEN_APPEARANCE.skin;
        ctx.beginPath();
        ctx.arc(hx, handsY, tile * 0.028, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.save();
      ctx.translate(cx, handsY + tile * 0.02);
      ctx.scale(Math.max(0.01, lifted), Math.max(0.01, lifted));
      this.drawPlantSprite(0, 0, tile * 0.72, held.defId, held.variantId, 2, held.seed, 'ground', now);
      ctx.restore();
    }

    // reaching hand while crouched/collecting
    if (crouching) {
      ctx.fillStyle = ELLEN_APPEARANCE.skin;
      ctx.beginPath();
      ctx.arc(cx + dir[0] * tile * 0.2, cy + dir[1] * tile * 0.14 + tile * 0.08, tile * 0.035, 0, Math.PI * 2);
      ctx.fill();
      outline();
    }
  }

  /**
   * A strand of hair along a quadratic curve that tapers from `w0` at the
   * base to `w1` at the tip, with a slight fullness through the middle.
   */
  private fillTaperedStrand(
    p0: [number, number],
    c: [number, number],
    p1: [number, number],
    w0: number,
    w1: number,
    fill: string,
    stroke: string,
    strokeWidth: number
  ) {
    const { ctx } = this;
    const steps = 12;
    const left: Array<[number, number]> = [];
    const right: Array<[number, number]> = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      const px = mt * mt * p0[0] + 2 * mt * t * c[0] + t * t * p1[0];
      const py = mt * mt * p0[1] + 2 * mt * t * c[1] + t * t * p1[1];
      const tx = 2 * mt * (c[0] - p0[0]) + 2 * t * (p1[0] - c[0]);
      const ty = 2 * mt * (c[1] - p0[1]) + 2 * t * (p1[1] - c[1]);
      const len = Math.hypot(tx, ty) || 1;
      const half = ((w0 + (w1 - w0) * t) * (1 + 0.3 * Math.sin(Math.PI * t))) / 2;
      left.push([px - (ty / len) * half, py + (tx / len) * half]);
      right.push([px + (ty / len) * half, py - (tx / len) * half]);
    }
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (const [px, py] of left) ctx.lineTo(px, py);
    ctx.arc(p1[0], p1[1], w1 / 2, Math.atan2(left[steps][1] - p1[1], left[steps][0] - p1[0]), Math.atan2(right[steps][1] - p1[1], right[steps][0] - p1[0]), true);
    for (let i = steps; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = strokeWidth;
    ctx.stroke();
  }

  /** Scout: Ellen's scruffy one-eyed field companion. */
  /**
   * Four legs for a small animal, drawn before its body so the body covers
   * the tops. In profile the front pair sits under the head and the hind
   * pair under the tail; face-on the near pair is lower and wider, the far
   * pair tucked up behind. They step in diagonal pairs, like a real trot.
   */
  private drawQuadrupedLegs(
    cx: number,
    cy: number,
    dir: readonly [number, number] | number[],
    tile: number,
    o: { along: number; spread: number; top: number; paw: number; width: number; swing: number; near: string; far: string }
  ) {
    const { ctx } = this;
    const legs: { x: number; top: number; paw: number; dx: number; dy: number; far: boolean }[] = [];
    const sw = o.swing;
    if (dir[0] !== 0) {
      const f = dir[0];
      const lift = tile * 0.015;
      const off = f * tile * 0.012;
      legs.push({ x: cx + f * o.along + off, top: cy + o.top - lift, paw: cy + o.paw - lift, dx: -sw * f, dy: 0, far: true });
      legs.push({ x: cx - f * o.along + off, top: cy + o.top - lift, paw: cy + o.paw - lift, dx: sw * f, dy: 0, far: true });
      legs.push({ x: cx + f * o.along, top: cy + o.top, paw: cy + o.paw, dx: sw * f, dy: 0, far: false });
      legs.push({ x: cx - f * o.along, top: cy + o.top, paw: cy + o.paw, dx: -sw * f, dy: 0, far: false });
    } else {
      const tuck = tile * 0.04;
      legs.push({ x: cx - o.spread * 0.8, top: cy + o.top - tuck, paw: cy + o.paw - tuck, dx: 0, dy: -sw, far: true });
      legs.push({ x: cx + o.spread * 0.8, top: cy + o.top - tuck, paw: cy + o.paw - tuck, dx: 0, dy: sw, far: true });
      legs.push({ x: cx - o.spread, top: cy + o.top, paw: cy + o.paw, dx: 0, dy: sw, far: false });
      legs.push({ x: cx + o.spread, top: cy + o.top, paw: cy + o.paw, dx: 0, dy: -sw, far: false });
    }
    ctx.lineCap = 'round';
    for (const l of legs) {
      ctx.strokeStyle = l.far ? o.far : o.near;
      ctx.lineWidth = Math.max(1, o.width);
      ctx.beginPath();
      ctx.moveTo(l.x, l.top);
      ctx.lineTo(l.x + l.dx, l.paw + Math.min(0, l.dy));
      ctx.stroke();
      ctx.fillStyle = l.far ? o.far : o.near;
      ctx.beginPath();
      ctx.ellipse(l.x + l.dx, l.paw + Math.min(0, l.dy), o.width * 0.6, o.width * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.lineCap = 'butt';
  }

  /**
   * Scout in the back of the truck: standing in the bed, looking the way
   * it's going, ears up. Below the bed's rim she's clipped away, so only
   * her head and back show over the side.
   */
  private drawScoutInBed(camera: Camera, t: { x: number; y: number; facing: Facing }, now: number, moving: boolean) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    const side = t.facing === 'left' || t.facing === 'right';
    const ahead = t.facing === 'left' ? -1 : 1;
    // Where she stands, in tiles from the truck's point: the middle of the bed.
    const dx = side ? -ahead * 0.5 : 0;
    const dy = t.facing === 'down' ? -1.2 : t.facing === 'up' ? -0.5 : -0.55;
    // Where the bed's rim is on screen; nothing of her shows below it.
    const s = camera.worldToScreen(t.x * TILE_SIZE, t.y * TILE_SIZE);
    const rim = s.y + tile * (side ? -0.56 : t.facing === 'up' ? -0.48 : -1.0);
    const bounce = moving ? Math.abs(Math.sin(now / 90)) * 0.03 : 0;
    const scout: ScoutState = { x: t.x + dx, y: t.y + dy - bounce, facing: t.facing, behavior: 'idleLook', nextEventAt: 0 };
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, ctx.canvas.width, Math.max(0, rim));
    ctx.clip();
    this.atScale(camera, scout.x, scout.y, CHARACTER_SCALE.scout, () => this.drawScout(camera, scout, now));
    ctx.restore();
  }

  private drawScout(camera: Camera, scout: ScoutState, now: number) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    const screen = camera.worldToScreen(scout.x * TILE_SIZE, scout.y * TILE_SIZE);
    const dir = Renderer.DIR[scout.facing];

    const sitting = scout.behavior === 'idleSit' || scout.behavior === 'onGator';
    const sniffing = scout.behavior === 'idleSniff';
    const alert = scout.behavior === 'idleLook' || scout.behavior === 'noticing' || scout.behavior === 'pointing';
    const moving = scout.behavior === 'following' || scout.behavior === 'leading' || scout.behavior === 'chasingFrog' || scout.behavior === 'toGator';

    const bodyScaleY = sitting ? 0.62 : 1;
    const headDrop = sniffing ? tile * 0.09 : 0;
    const earPerk = alert ? 1.3 : 1;
    const legPhase = moving ? now * 0.02 : now * 0.004;
    const legSwing = moving ? Math.sin(legPhase) * tile * 0.045 : Math.sin(legPhase) * tile * 0.01;

    const cx = screen.x;
    const cy = screen.y;

    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + tile * 0.14, tile * 0.16, tile * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();

    // tail: curled at rest, wagging when moving or content
    const tailBaseX = cx - dir[0] * tile * 0.14;
    const tailBaseY = cy - dir[1] * tile * 0.14 * bodyScaleY;
    const wag = sitting ? 0.3 : Math.sin(now * 0.012) * (moving ? 0.5 : 0.25);
    ctx.strokeStyle = SCOUT_APPEARANCE.furDark;
    ctx.lineWidth = Math.max(1, tile * 0.045);
    ctx.beginPath();
    ctx.moveTo(tailBaseX, tailBaseY);
    ctx.quadraticCurveTo(
      tailBaseX - dir[0] * tile * 0.14 + wag * tile * 0.1,
      tailBaseY - dir[1] * tile * 0.14 - tile * 0.06,
      tailBaseX - dir[0] * tile * 0.05 + wag * tile * 0.16,
      tailBaseY - tile * 0.14
    );
    ctx.stroke();

    // four legs: a trot while following, planted when standing; sitting,
    // just the two front legs straight down under her chest
    if (sitting) {
      const fx = cx + dir[0] * tile * 0.08;
      for (const side of [-1, 1]) {
        const lx = dir[0] !== 0 ? fx + side * tile * 0.015 : cx + side * tile * 0.05;
        ctx.strokeStyle = side < 0 && dir[0] !== 0 ? SCOUT_APPEARANCE.furDark : SCOUT_APPEARANCE.furBase;
        ctx.lineWidth = Math.max(1, tile * 0.04);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(lx, cy);
        ctx.lineTo(lx, cy + tile * 0.12);
        ctx.stroke();
        ctx.lineCap = 'butt';
      }
    } else {
      this.drawQuadrupedLegs(cx, cy, dir, tile, {
        along: tile * 0.09,
        spread: tile * 0.07,
        top: tile * 0.0,
        paw: tile * 0.13,
        width: tile * 0.038,
        swing: legSwing,
        near: SCOUT_APPEARANCE.furBase,
        far: SCOUT_APPEARANCE.furDark,
      });
    }

    // body with a scruffy darker patch
    ctx.fillStyle = SCOUT_APPEARANCE.furBase;
    ctx.beginPath();
    ctx.ellipse(cx, cy - tile * 0.02, tile * 0.15, tile * 0.11 * bodyScaleY, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = SCOUT_APPEARANCE.furDark;
    ctx.beginPath();
    ctx.ellipse(cx - dir[0] * tile * 0.03, cy - tile * 0.05 - dir[1] * tile * 0.02, tile * 0.08, tile * 0.05 * bodyScaleY, 0, 0, Math.PI * 2);
    ctx.fill();

    // head
    const headX = cx + dir[0] * tile * 0.14;
    const headY = cy + dir[1] * tile * 0.1 - tile * 0.03 + headDrop;
    ctx.fillStyle = SCOUT_APPEARANCE.furBase;
    ctx.beginPath();
    ctx.arc(headX, headY, tile * 0.09, 0, Math.PI * 2);
    ctx.fill();

    // ears — one a little crooked
    ctx.fillStyle = SCOUT_APPEARANCE.furDark;
    ctx.beginPath();
    ctx.moveTo(headX - tile * 0.07, headY - tile * 0.04);
    ctx.lineTo(headX - tile * 0.1, headY - tile * 0.12 * earPerk);
    ctx.lineTo(headX - tile * 0.02, headY - tile * 0.06);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(headX + tile * 0.06, headY - tile * 0.04);
    ctx.lineTo(headX + tile * 0.11, headY - tile * 0.1 * earPerk);
    ctx.lineTo(headX + tile * 0.02, headY - tile * 0.06);
    ctx.closePath();
    ctx.fill();

    // muzzle + nose
    ctx.fillStyle = SCOUT_APPEARANCE.furLight;
    ctx.beginPath();
    ctx.ellipse(headX + dir[0] * tile * 0.06, headY + dir[1] * tile * 0.04 + tile * 0.02, tile * 0.055, tile * 0.04, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = SCOUT_APPEARANCE.nose;
    ctx.beginPath();
    ctx.arc(headX + dir[0] * tile * 0.1, headY + dir[1] * tile * 0.06 + tile * 0.02, tile * 0.018, 0, Math.PI * 2);
    ctx.fill();

    // one good eye, one patch — a plain, recognizable detail
    ctx.fillStyle = SCOUT_APPEARANCE.eye;
    ctx.beginPath();
    ctx.arc(headX - dir[1] * tile * 0.05 + dir[0] * tile * 0.01, headY - tile * 0.01, tile * 0.016, 0, Math.PI * 2);
    ctx.fill();
    // the missing eye, marked with a small "x" rather than a blank patch
    {
      const mx = headX + dir[1] * tile * 0.05 + dir[0] * tile * 0.01;
      const my = headY - tile * 0.01;
      const r = tile * 0.017;
      ctx.strokeStyle = SCOUT_APPEARANCE.eyePatch;
      ctx.lineWidth = Math.max(1, tile * 0.018);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(mx - r, my - r);
      ctx.lineTo(mx + r, my + r);
      ctx.moveTo(mx + r, my - r);
      ctx.lineTo(mx - r, my + r);
      ctx.stroke();
      ctx.lineCap = 'butt';
    }

    // her green collar
    ctx.strokeStyle = (isOctober() ? '#f07a1e' : SCOUT_APPEARANCE.collar);
    ctx.lineWidth = Math.max(1, tile * 0.03);
    ctx.beginPath();
    ctx.arc(headX, headY + tile * 0.07, tile * 0.06, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();

    // In October, a little witch's hat to match Ellen's, perched between her
    // ears at a jaunty angle, its bent tip bobbing as she goes.
    if (isOctober()) {
      const side = dir[0] !== 0 ? dir[0] : 1;
      const brimY = headY - tile * 0.075;
      const bob = Math.sin(now * (moving ? 0.02 : 0.004)) * tile * 0.006;
      const lean = side * tile * 0.03;
      ctx.save();
      ctx.translate(headX, brimY);
      ctx.rotate(side * -0.18);
      ctx.fillStyle = '#2c1d3a';
      ctx.beginPath();
      ctx.ellipse(0, 0, tile * 0.085, tile * 0.024, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-tile * 0.042, 0);
      ctx.quadraticCurveTo(-tile * 0.02, -tile * 0.08, lean * 0.4, -tile * 0.13 + bob);
      ctx.quadraticCurveTo(lean * 1.4, -tile * 0.145 + bob, lean * 1.9, -tile * 0.105 + bob);
      ctx.quadraticCurveTo(lean * 0.8, -tile * 0.1, tile * 0.042, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e07a24';
      ctx.fillRect(-tile * 0.04, -tile * 0.02, tile * 0.08, tile * 0.014);
      ctx.fillStyle = '#f2c84a';
      ctx.fillRect(-tile * 0.008, -tile * 0.022, tile * 0.016, tile * 0.017);
      ctx.restore();
    }
  }

  /**
   * Scott: tall, lean, blonde and short-bearded, ambient, and entirely
   * uninterested in whatever the player is doing. Tinkers, naps, snacks,
   * or practices his golf depending on `activity`, which the scott system
   * drives on its own independent clock. Built like Ellen — legs, arms, a
   * tapered torso — just a head taller and in overalls.
   */
  private drawScott(camera: Camera, scott: ScottState, now: number, joint = false) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    const screen = camera.worldToScreen(scott.x * TILE_SIZE, scott.y * TILE_SIZE);
    const A = SCOTT_APPEARANCE;

    if (scott.activity === 'napping') {
      this.drawScottNapping(screen, tile, now);
      return;
    }

    const golfing = scott.activity === 'golfing';
    const putting = scott.activity === 'putting';
    const facing: Facing = golfing ? 'down' : putting ? 'right' : scott.facing;
    const s = facing === 'left' ? -1 : 1;
    const isSide = facing === 'left' || facing === 'right';
    const isBack = facing === 'up';
    const isFront = facing === 'down';
    const moving = scott.activity === 'traveling';
    const tinkering = scott.activity === 'tinkering';
    const snacking = scott.activity === 'snacking';
    const fixing = scott.activity === 'fixingTruck';
    const petting = scott.activity === 'pettingRanger' || scott.activity === 'playingWithScout';
    const fishing = scott.activity === 'fishing';
    const chopping = scott.activity === 'choppingWood';
    const baking = scott.activity === 'baking';
    const greeting = scott.activity === 'withEllen';
    // Waving Ellen over to something he's found.
    const beckoning = scott.activity === 'showingPlant';
    // Down on his haunches: at the workbench, under the truck's bumper, or giving someone a fuss.
    const crouched = tinkering || fixing || petting;

    const walkPhase = moving ? now * (scott.hurrying ? 0.02 : 0.011) : now * 0.0025;
    const walkAmp = moving ? 1 : 0.25;
    const bob = Math.abs(Math.sin(walkPhase)) * -tile * 0.02 * walkAmp;
    const stride = moving ? Math.sin(walkPhase) : 0;
    const squash = crouched ? 0.74 : 1;
    const lift = crouched ? tile * 0.09 : 0;
    const wasHappy = this.happyFaces;
    if (petting || greeting) this.happyFaces = true;

    const cx = screen.x;
    const cy = screen.y + bob + lift;
    const footY = screen.y + tile * 0.25;

    const OUTLINE = 'rgba(28,20,12,0.55)';
    const outlineWidth = Math.max(1, tile * 0.016);
    const outline = () => {
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = outlineWidth;
      ctx.stroke();
    };
    const limb = (x0: number, y0: number, x1: number, y1: number, w: number, color: string) => {
      ctx.lineCap = 'round';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = w + outlineWidth * 2;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.stroke();
      ctx.lineCap = 'butt';
    };

    // Lean frame: a head taller than Ellen, long legs, narrow waist.
    const shoulderY = cy - tile * 0.22 * squash;
    const waistY = cy + tile * 0.04 * squash;
    const hipY = cy + tile * 0.08 * squash;
    const shoulderW = tile * (isSide ? 0.07 : 0.1);
    const waistW = tile * (isSide ? 0.05 : 0.058);
    const headR = tile * 0.092;
    const headY = cy - tile * 0.34 * squash;

    // ---------------------------------------------------------------- golf
    // One swing every few seconds: address, a slow turn back, a quick
    // strike, and a held follow-through. The club is a line from his hands,
    // which swing round his shoulders; θ = 0 points straight down, positive
    // swings toward his right (screen-left, since he faces the camera).
    const SWING_MS = 3800;
    const t = golfing ? (now % SWING_MS) / SWING_MS : 0;
    const IMPACT = 0.7;
    const ease = (u: number) => u * u * (3 - 2 * u);
    let theta = 0;
    if (golfing) {
      if (t < 0.3) theta = Math.sin(now * 0.01) * 0.06;
      else if (t < 0.58) theta = 2.5 * ease((t - 0.3) / 0.28);
      else if (t < 0.64) theta = 2.5;
      else if (t < 0.76) theta = 2.5 - 4.9 * ease((t - 0.64) / 0.12);
      else if (t < 0.9) theta = -2.4;
      else theta = -2.4 * (1 - ease((t - 0.9) / 0.1));
    }
    // Putting: a short, smooth pendulum, side-on, then watch it roll.
    const PUTT_MS = 4200;
    const pt = putting ? (now % PUTT_MS) / PUTT_MS : 0;
    const STROKE = 0.3;
    const puttTheta = putting ? (pt < STROKE ? -0.4 * Math.sin((pt / STROKE) * Math.PI) : pt < STROKE + 0.06 ? 0.3 * Math.sin(((pt - STROKE) / 0.06) * (Math.PI / 2)) : 0.3) : 0;
    const holeX = cx + s * tile * 1.15;
    // Splitting wood: the axe goes up over his head, comes down on the
    // block, and he sets the next log. φ = π points straight up, 0 down.
    const CHOP_MS = 2600;
    const ct = chopping ? (now % CHOP_MS) / CHOP_MS : 0;
    const CHOP_HIT = 0.62;
    let phi = 0.4;
    if (chopping) {
      if (ct < 0.2) phi = 0.4;
      else if (ct < 0.5) phi = 0.4 + (Math.PI - 0.5) * ease((ct - 0.2) / 0.3);
      else if (ct < 0.54) phi = Math.PI - 0.1;
      else if (ct < CHOP_HIT) phi = Math.PI - 0.1 - (Math.PI - 0.2) * ease((ct - 0.54) / (CHOP_HIT - 0.54));
      else if (ct < 0.8) phi = 0.1;
      else phi = 0.1 + 0.3 * ease((ct - 0.8) / 0.2);
    }
    const blockX = cx;
    const blockY = footY + tile * 0.14;
    // Fishing: a bobber out on the water, and now and then a bite.
    const CATCH_MS = 15000;
    const ft = fishing ? ((now + (scott.x * 1000) % CATCH_MS) % CATCH_MS) / CATCH_MS : 0;
    const reeling = fishing && ft > 0.88;

    const drawGolfGround = () => {
      if (chopping) {
        // The woodpile off to one side, the block in front of him.
        for (let i = 0; i < 6; i++) {
          const lx = cx - tile * 0.42 + (i % 3) * tile * 0.11 + (i >= 3 ? tile * 0.055 : 0);
          const ly = footY - (i >= 3 ? tile * 0.09 : 0);
          ctx.fillStyle = '#8a6440';
          ctx.beginPath();
          ctx.arc(lx, ly, tile * 0.055, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#d8b98a';
          ctx.beginPath();
          ctx.arc(lx, ly, tile * 0.035, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (golfing) {
        // a tee and ball waiting at his feet until he strikes it
        if (t < IMPACT) {
          ctx.fillStyle = '#e8dcc4';
          ctx.fillRect(cx + tile * 0.01, footY - tile * 0.02, tile * 0.012, tile * 0.03);
          ctx.fillStyle = A.golfBall;
          ctx.beginPath();
          ctx.arc(cx + tile * 0.016, footY - tile * 0.03, tile * 0.022, 0, Math.PI * 2);
          ctx.fill();
          outline();
        }
      }
      if (putting) {
        // the cup and its flag
        ctx.fillStyle = 'rgba(20,24,16,0.75)';
        ctx.beginPath();
        ctx.ellipse(holeX, footY, tile * 0.05, tile * 0.022, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#e8e2c8';
        ctx.lineWidth = Math.max(1, tile * 0.012);
        ctx.beginPath();
        ctx.moveTo(holeX, footY);
        ctx.lineTo(holeX, footY - tile * 0.5);
        ctx.stroke();
        const flutter = Math.sin(now * 0.006) * tile * 0.012;
        ctx.fillStyle = A.flag;
        ctx.beginPath();
        ctx.moveTo(holeX, footY - tile * 0.5);
        ctx.lineTo(holeX + tile * 0.16, footY - tile * 0.45 + flutter);
        ctx.lineTo(holeX, footY - tile * 0.4);
        ctx.closePath();
        ctx.fill();
        // the ball: sits at his feet, then rolls (slowing) into the cup
        const startX = cx + s * tile * 0.13;
        let bx = startX;
        let show = true;
        if (pt >= STROKE + 0.03) {
          const u = Math.min(1, (pt - STROKE - 0.03) / 0.4);
          bx = startX + (holeX - startX) * (1 - (1 - u) * (1 - u));
          show = u < 1;
        }
        if (show) {
          ctx.fillStyle = A.golfBall;
          ctx.beginPath();
          ctx.arc(bx, footY - tile * 0.018, tile * 0.02, 0, Math.PI * 2);
          ctx.fill();
          outline();
        }
      }
    };

    const drawBallFlight = () => {
      if (!golfing || t < IMPACT) return;
      const u = (t - IMPACT) / 0.3;
      if (u > 1) return;
      // away to the right and up, shrinking as it carries
      const bx = cx + u * tile * 2.2;
      const by = footY - tile * 0.03 - Math.sin(u * Math.PI) * tile * 1.1 - u * tile * 0.35;
      ctx.fillStyle = A.golfBall;
      ctx.beginPath();
      ctx.arc(bx, by, tile * 0.022 * (1 - u * 0.5), 0, Math.PI * 2);
      ctx.fill();
    };

    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.beginPath();
    ctx.ellipse(cx, screen.y + tile * 0.26, tile * (isSide ? 0.12 : 0.11), tile * 0.045, 0, 0, Math.PI * 2);
    ctx.fill();

    drawGolfGround();

    // legs — a little wider apart when he's addressing a ball
    const stanceW = golfing ? 0.06 : putting ? 0.03 : 0.036;
    const legW = Math.max(2, tile * 0.05);
    const legs: Array<[number, number]> = isSide ? [[-1, -stride], [1, stride]] : [[-1, stride], [1, -stride]];
    for (const [side, swing] of legs) {
      const topX = isSide ? cx + side * tile * 0.012 : cx + side * tile * 0.034;
      const footX = isSide ? topX + s * swing * tile * 0.08 + side * tile * stanceW * 0.4 : cx + side * tile * stanceW;
      const fy = isSide ? footY : footY - Math.max(0, swing) * tile * 0.03;
      limb(topX, hipY, footX, fy - tile * 0.03, legW, A.overalls);
      ctx.fillStyle = A.boots;
      ctx.beginPath();
      if (isSide) ctx.ellipse(footX + s * tile * 0.018, fy, tile * 0.048, tile * 0.03, 0, 0, Math.PI * 2);
      else ctx.ellipse(footX, fy, tile * 0.034, tile * 0.034, 0, 0, Math.PI * 2);
      ctx.fill();
      outline();
    }

    const drawBlock = () => {
      if (!chopping) return;
      // The chopping block, and the log on it — in two once the axe has been through it.
      ctx.fillStyle = '#6b4a2e';
      ctx.fillRect(blockX - tile * 0.1, blockY - tile * 0.08, tile * 0.2, tile * 0.1);
      ctx.fillStyle = '#c9a774';
      ctx.beginPath();
      ctx.ellipse(blockX, blockY - tile * 0.08, tile * 0.1, tile * 0.035, 0, 0, Math.PI * 2);
      ctx.fill();
      const split = ct >= CHOP_HIT && ct < 0.85;
      const apart = split ? Math.min(1, (ct - CHOP_HIT) / 0.08) * tile * 0.07 : 0;
      ctx.fillStyle = '#8a6440';
      if (split) {
        ctx.fillRect(blockX - tile * 0.05 - apart, blockY - tile * 0.2, tile * 0.045, tile * 0.12);
        ctx.fillRect(blockX + tile * 0.005 + apart, blockY - tile * 0.2, tile * 0.045, tile * 0.12);
        // Chips flying.
        const u = (ct - CHOP_HIT) / 0.2;
        ctx.fillStyle = `rgba(216,185,138,${1 - u})`;
        for (let i = 0; i < 4; i++) {
          const a = -Math.PI / 2 + (i - 1.5) * 0.6;
          ctx.fillRect(blockX + Math.cos(a) * u * tile * 0.3, blockY - tile * 0.2 + Math.sin(a) * u * tile * 0.25 + u * u * tile * 0.2, tile * 0.025, tile * 0.025);
        }
      } else if (ct < CHOP_HIT || ct >= 0.95) {
        ctx.fillRect(blockX - tile * 0.05, blockY - tile * 0.2, tile * 0.1, tile * 0.12);
        ctx.fillStyle = '#d8b98a';
        ctx.beginPath();
        ctx.ellipse(blockX, blockY - tile * 0.2, tile * 0.05, tile * 0.02, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    // where his hands are, and what's in them
    const pivotX = cx;
    const pivotY = shoulderY + tile * 0.04;
    let hands: [number, number] | null = null;
    let clubTo: [number, number] | null = null;
    if (chopping) {
      const d: [number, number] = [-Math.sin(phi) * 0.25, Math.cos(phi)];
      const n = Math.hypot(d[0], d[1]) || 1;
      const rh = tile * 0.2;
      hands = [pivotX + (d[0] / n) * rh, pivotY + (d[1] / n) * rh];
      clubTo = [hands[0] + (d[0] / n) * tile * 0.26, hands[1] + (d[1] / n) * tile * 0.26];
    } else if (fishing) {
      hands = [cx + s * tile * 0.08, waistY - tile * 0.02];
    } else if (golfing) {
      const d: [number, number] = [-Math.sin(theta), Math.cos(theta)];
      const rh = tile * 0.19;
      hands = [pivotX + d[0] * rh, pivotY + d[1] * rh];
      clubTo = [hands[0] + d[0] * tile * 0.25, hands[1] + d[1] * tile * 0.25];
    } else if (putting) {
      hands = [cx + s * tile * 0.07, waistY + tile * 0.02];
      const d: [number, number] = [Math.sin(puttTheta) * s, Math.cos(puttTheta)];
      clubTo = [hands[0] + d[0] * tile * 0.19, hands[1] + d[1] * tile * 0.19];
    }

    const drawArms = (front: boolean) => {
      const armW = Math.max(2, tile * 0.04);
      if (baking && front) {
        // The mixing bowl held against him, the dough in it, a little flour in the air.
        ctx.fillStyle = '#d9cbb0';
        ctx.beginPath();
        ctx.ellipse(cx, waistY + tile * 0.03, tile * 0.11, tile * 0.04, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#c8a26a';
        ctx.beginPath();
        ctx.moveTo(cx - tile * 0.11, waistY + tile * 0.03);
        ctx.quadraticCurveTo(cx, waistY + tile * 0.16, cx + tile * 0.11, waistY + tile * 0.03);
        ctx.fill();
        outline();
        const squish = 1 + Math.sin(now * 0.016) * 0.12;
        ctx.fillStyle = '#f1e2c2';
        ctx.beginPath();
        ctx.ellipse(cx, waistY + tile * 0.015, tile * 0.065 * squish, tile * 0.035 / squish, 0, 0, Math.PI * 2);
        ctx.fill();
        for (let k = 0; k < 3; k++) {
          const u = (now * 0.0007 + k / 3) % 1;
          ctx.fillStyle = `rgba(250,246,236,${0.5 * (1 - u)})`;
          ctx.beginPath();
          ctx.arc(cx + (k - 1) * tile * 0.06 + Math.sin(u * 5 + k) * tile * 0.02, waistY - u * tile * 0.2, tile * (0.012 + u * 0.02), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (hands) {
        // both hands together on the grip
        const sides = isSide ? [s] : [-1, 1];
        for (const side of sides) {
          const sx = isSide ? cx + side * tile * 0.01 : cx + side * (shoulderW - tile * 0.012);
          limb(sx, shoulderY + tile * 0.025, hands[0], hands[1], armW, A.shirt);
        }
        ctx.fillStyle = A.skin;
        ctx.beginPath();
        ctx.arc(hands[0], hands[1], tile * 0.026, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      const armSwing = moving ? stride : 0;
      for (const [side, swing] of [[-1, armSwing], [1, -armSwing]] as const) {
        if (isSide && (side === s) !== front) continue;
        const sx = isSide ? cx + side * tile * 0.01 : cx + side * (shoulderW - tile * 0.012);
        const sy = shoulderY + tile * 0.025;
        let hx = isSide ? sx + s * swing * tile * 0.09 : sx + side * tile * 0.02;
        let hy = isSide ? cy + tile * 0.06 * squash : cy + tile * 0.06 * squash - swing * tile * 0.025;
        if (tinkering && side === 1) {
          hx = cx + (isSide ? s : 1) * tile * 0.13;
          hy = cy + tile * 0.1 + Math.sin(now * 0.01) * tile * 0.025;
        }
        if (snacking && side === 1) {
          hx = cx + (isSide ? s * tile * 0.08 : tile * 0.05);
          hy = headY + headR * 0.9 + Math.sin(now * 0.012) * tile * 0.012;
        }
        if (fixing && side === 1) {
          hx = cx + (isSide ? s : 1) * tile * 0.15;
          hy = cy + tile * 0.04 + Math.sin(now * 0.014) * tile * 0.03;
        }
        if (petting && side === 1) {
          // Long, slow strokes down a back.
          hx = cx + (isSide ? s : 1) * tile * (0.18 + 0.06 * Math.sin(now * 0.004));
          hy = cy + tile * 0.12;
        }
        if (baking) {
          // Both hands in the bowl, working the dough.
          const knead = Math.sin(now * 0.008 + (side === 1 ? 0 : Math.PI)) * tile * 0.02;
          hx = cx + side * tile * 0.05;
          hy = waistY + tile * 0.01 + knead;
        }
        if ((greeting || beckoning) && side === 1) {
          // A wave, hand up by his head.
          hx = cx + (isSide ? s * tile * 0.12 : tile * 0.16) + Math.sin(now * 0.012) * tile * 0.035;
          hy = headY - headR * 0.4;
        }
        limb(sx, sy, hx, hy, armW, A.shirt);
        ctx.fillStyle = A.skin;
        ctx.beginPath();
        ctx.arc(hx, hy + tile * 0.01, tile * 0.024, 0, Math.PI * 2);
        ctx.fill();
        if (tinkering && side === 1) {
          // a trowel, poking at something
          ctx.strokeStyle = A.toolHandle;
          ctx.lineWidth = Math.max(1, tile * 0.022);
          ctx.beginPath();
          ctx.moveTo(hx, hy);
          ctx.lineTo(hx + tile * 0.06, hy + tile * 0.07);
          ctx.stroke();
          ctx.fillStyle = A.tool;
          ctx.beginPath();
          ctx.ellipse(hx + tile * 0.075, hy + tile * 0.09, tile * 0.02, tile * 0.03, -0.6, 0, Math.PI * 2);
          ctx.fill();
        }
        if (fixing && side === 1) {
          // A wrench, turning a bolt.
          const a = -0.8 + Math.sin(now * 0.014) * 0.35;
          ctx.strokeStyle = A.tool;
          ctx.lineWidth = Math.max(1, tile * 0.024);
          ctx.beginPath();
          ctx.moveTo(hx, hy);
          ctx.lineTo(hx + Math.cos(a) * tile * 0.1 * (isSide ? s : 1), hy + Math.sin(a) * tile * 0.1);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(hx + Math.cos(a) * tile * 0.11 * (isSide ? s : 1), hy + Math.sin(a) * tile * 0.11, tile * 0.022, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (snacking && side === 1) {
          ctx.fillStyle = A.snack;
          ctx.beginPath();
          ctx.arc(hx, hy - tile * 0.02, tile * 0.03, 0, Math.PI * 2);
          ctx.fill();
          outline();
        }
      }
    };

    const drawRod = () => {
      if (!fishing || !hands) return;
      // The rod up and out over the water, its line down to the bobber.
      const tipX = hands[0] + s * tile * 0.5;
      const tipY = hands[1] - tile * (reeling ? 0.62 : 0.5);
      ctx.strokeStyle = '#7a5a36';
      ctx.lineWidth = Math.max(1, tile * 0.018);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hands[0] - s * tile * 0.04, hands[1] + tile * 0.05);
      ctx.quadraticCurveTo(hands[0] + s * tile * 0.3, hands[1] - tile * 0.35, tipX, tipY);
      ctx.stroke();
      ctx.lineCap = 'butt';
      ctx.strokeStyle = 'rgba(240,240,240,0.7)';
      ctx.lineWidth = Math.max(0.5, tile * 0.006);
      ctx.beginPath();
      if (reeling) {
        // A bite: the line comes up taut with a little fish on the end of it.
        const u = (ft - 0.88) / 0.12;
        const fy = tipY + tile * (0.5 - 0.25 * Math.sin(u * Math.PI));
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(tipX, fy);
        ctx.stroke();
        ctx.save();
        ctx.translate(tipX, fy + tile * 0.06);
        ctx.rotate(Math.sin(now * 0.03) * 0.5);
        ctx.fillStyle = '#a9b8b0';
        ctx.beginPath();
        ctx.ellipse(0, 0, tile * 0.03, tile * 0.07, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, tile * 0.06);
        ctx.lineTo(-tile * 0.03, tile * 0.1);
        ctx.lineTo(tile * 0.03, tile * 0.1);
        ctx.fill();
        ctx.restore();
        return;
      }
      const bx = cx + s * tile * 1.3;
      const by = footY + tile * 0.02 + Math.sin(now * 0.004) * tile * 0.015 + (ft > 0.84 ? tile * 0.04 : 0);
      ctx.moveTo(tipX, tipY);
      ctx.quadraticCurveTo(bx - s * tile * 0.1, tipY + tile * 0.2, bx, by);
      ctx.stroke();
      ctx.fillStyle = '#e04a3a';
      ctx.beginPath();
      ctx.arc(bx, by - tile * 0.012, tile * 0.025, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f4f1ea';
      ctx.beginPath();
      ctx.arc(bx, by - tile * 0.012, tile * 0.025, 0, Math.PI);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.beginPath();
      ctx.ellipse(bx, by + tile * 0.01, tile * 0.06, tile * 0.02, 0, 0, Math.PI * 2);
      ctx.stroke();
    };

    const drawClub = () => {
      drawRod();
      if (!hands || !clubTo) return;
      if (chopping) {
        // The axe: a hickory handle, and the head on its end.
        ctx.lineCap = 'round';
        ctx.strokeStyle = A.toolHandle;
        ctx.lineWidth = Math.max(1, tile * 0.022);
        ctx.beginPath();
        ctx.moveTo(hands[0], hands[1]);
        ctx.lineTo(clubTo[0], clubTo[1]);
        ctx.stroke();
        ctx.lineCap = 'butt';
        const dx = clubTo[0] - hands[0];
        const dy = clubTo[1] - hands[1];
        ctx.save();
        ctx.translate(clubTo[0], clubTo[1]);
        ctx.rotate(Math.atan2(dy, dx));
        ctx.fillStyle = '#7d8388';
        ctx.beginPath();
        ctx.moveTo(-tile * 0.03, -tile * 0.03);
        ctx.lineTo(tile * 0.04, -tile * 0.06);
        ctx.lineTo(tile * 0.04, tile * 0.06);
        ctx.lineTo(-tile * 0.03, tile * 0.03);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        return;
      }
      ctx.lineCap = 'round';
      ctx.strokeStyle = A.clubShaft;
      ctx.lineWidth = Math.max(1, tile * 0.014);
      ctx.beginPath();
      ctx.moveTo(hands[0], hands[1]);
      ctx.lineTo(clubTo[0], clubTo[1]);
      ctx.stroke();
      ctx.lineCap = 'butt';
      ctx.fillStyle = A.clubHead;
      ctx.beginPath();
      ctx.ellipse(clubTo[0], clubTo[1], tile * (putting ? 0.035 : 0.028), tile * 0.016, 0, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawTorso = () => {
      // chambray shirt
      ctx.fillStyle = A.shirt;
      ctx.beginPath();
      ctx.moveTo(cx - shoulderW, shoulderY);
      ctx.quadraticCurveTo(cx - waistW * 1.1, cy - tile * 0.06 * squash, cx - waistW, waistY);
      ctx.lineTo(cx - waistW, hipY);
      ctx.lineTo(cx + waistW, hipY);
      ctx.lineTo(cx + waistW, waistY);
      ctx.quadraticCurveTo(cx + waistW * 1.1, cy - tile * 0.06 * squash, cx + shoulderW, shoulderY);
      ctx.quadraticCurveTo(cx, shoulderY - tile * 0.03 * squash, cx - shoulderW, shoulderY);
      ctx.closePath();
      ctx.fill();
      outline();
      // overalls: bib and straps over the shirt
      ctx.fillStyle = A.overalls;
      const bibTop = shoulderY + tile * 0.09 * squash;
      const bibW = isSide ? waistW * 0.7 : waistW * 0.85;
      const bibX = isSide ? cx + s * waistW * 0.2 : cx;
      ctx.beginPath();
      ctx.moveTo(bibX - bibW, bibTop);
      ctx.lineTo(bibX + bibW, bibTop);
      ctx.lineTo(cx + waistW, hipY);
      ctx.lineTo(cx - waistW, hipY);
      ctx.closePath();
      if (!isBack) ctx.fill();
      ctx.fillRect(cx - waistW, waistY, waistW * 2, hipY - waistY + tile * 0.01);
      ctx.strokeStyle = A.overallsTrim;
      ctx.lineWidth = Math.max(1, tile * 0.018);
      ctx.beginPath();
      if (isSide) {
        ctx.moveTo(cx + s * shoulderW * 0.2, shoulderY);
        ctx.lineTo(bibX + s * bibW * 0.6, bibTop);
      } else {
        ctx.moveTo(cx - shoulderW * 0.55, shoulderY);
        ctx.lineTo(isBack ? cx + waistW * 0.4 : bibX - bibW * 0.8, isBack ? waistY : bibTop);
        ctx.moveTo(cx + shoulderW * 0.55, shoulderY);
        ctx.lineTo(isBack ? cx - waistW * 0.4 : bibX + bibW * 0.8, isBack ? waistY : bibTop);
      }
      ctx.stroke();
      if (isFront) {
        ctx.fillStyle = A.overallsTrim;
        ctx.fillRect(bibX - bibW * 0.4, bibTop + tile * 0.02, bibW * 0.8, tile * 0.03);
      }
    };

    const drawHead = () => {
      ctx.fillStyle = A.skin;
      ctx.fillRect(cx - tile * 0.022, headY + headR * 0.6, tile * 0.044, shoulderY - headY - headR * 0.4);
      const faceX = cx + (isSide ? s * headR * 0.15 : 0);
      ctx.beginPath();
      ctx.ellipse(faceX, headY, headR * (isSide ? 0.88 : 0.86), headR, 0, 0, Math.PI * 2);
      ctx.fill();
      outline();
      if (isSide) {
        ctx.beginPath();
        ctx.arc(cx + s * headR * 0.98, headY + headR * 0.08, headR * 0.16, 0, Math.PI * 2);
        ctx.fill();
      }

      // short blonde beard along the jaw, with a moustache
      if (!isBack) {
        ctx.fillStyle = A.beard;
        ctx.beginPath();
        if (isSide) {
          ctx.moveTo(cx - s * headR * 0.35, headY + headR * 0.05);
          ctx.quadraticCurveTo(cx - s * headR * 0.2, headY + headR * 1.02, cx + s * headR * 0.55, headY + headR * 0.98);
          ctx.quadraticCurveTo(cx + s * headR * 0.95, headY + headR * 0.72, cx + s * headR * 0.92, headY + headR * 0.42);
          ctx.quadraticCurveTo(cx + s * headR * 0.5, headY + headR * 0.55, cx + s * headR * 0.1, headY + headR * 0.3);
          ctx.quadraticCurveTo(cx - s * headR * 0.15, headY + headR * 0.3, cx - s * headR * 0.35, headY + headR * 0.05);
        } else {
          ctx.moveTo(cx - headR * 0.84, headY + headR * 0.05);
          ctx.quadraticCurveTo(cx - headR * 0.8, headY + headR * 1.12, cx, headY + headR * 1.14);
          ctx.quadraticCurveTo(cx + headR * 0.8, headY + headR * 1.12, cx + headR * 0.84, headY + headR * 0.05);
          ctx.quadraticCurveTo(cx + headR * 0.62, headY + headR * 0.42, cx + headR * 0.3, headY + headR * 0.42);
          ctx.quadraticCurveTo(cx, headY + headR * 0.3, cx - headR * 0.3, headY + headR * 0.42);
          ctx.quadraticCurveTo(cx - headR * 0.62, headY + headR * 0.42, cx - headR * 0.84, headY + headR * 0.05);
        }
        ctx.closePath();
        ctx.fill();
        // mouth: a skin-coloured gap in the beard, curving up at the corners —
        // a easy, everyday smile, wider still in a happy moment
        ctx.fillStyle = 'rgba(120,70,50,0.7)';
        ctx.beginPath();
        const mx = isSide ? cx + s * headR * 0.55 : cx;
        const mw = headR * (this.happyFaces ? (isSide ? 0.18 : 0.26) : isSide ? 0.13 : 0.19);
        const dip = this.happyFaces ? 0.22 : 0.1;
        ctx.moveTo(mx - mw, headY + headR * 0.6);
        ctx.quadraticCurveTo(mx, headY + headR * (0.6 + dip), mx + mw, headY + headR * 0.6);
        ctx.quadraticCurveTo(mx, headY + headR * (0.6 + dip * 0.45), mx - mw, headY + headR * 0.6);
        ctx.fill();
      }

      // short blonde hair, swept up at the front
      ctx.fillStyle = A.hair;
      ctx.beginPath();
      if (isBack) {
        ctx.ellipse(cx, headY - headR * 0.1, headR * 0.9, headR * 0.92, 0, 0, Math.PI * 2);
      } else if (isSide) {
        ctx.moveTo(cx + s * headR * 0.95, headY - headR * 0.35);
        ctx.quadraticCurveTo(cx + s * headR * 0.9, headY - headR * 1.2, cx - s * headR * 0.2, headY - headR * 1.08);
        ctx.quadraticCurveTo(cx - s * headR * 1.02, headY - headR * 0.8, cx - s * headR * 0.86, headY + headR * 0.1);
        ctx.quadraticCurveTo(cx - s * headR * 0.4, headY - headR * 0.1, cx - s * headR * 0.25, headY + headR * 0.1);
        ctx.quadraticCurveTo(cx + s * headR * 0.2, headY - headR * 0.5, cx + s * headR * 0.95, headY - headR * 0.35);
      } else {
        ctx.moveTo(cx - headR * 0.88, headY - headR * 0.05);
        ctx.quadraticCurveTo(cx - headR * 0.95, headY - headR * 1.15, cx, headY - headR * 1.12);
        ctx.quadraticCurveTo(cx + headR * 0.95, headY - headR * 1.15, cx + headR * 0.88, headY - headR * 0.05);
        ctx.quadraticCurveTo(cx + headR * 0.55, headY - headR * 0.55, cx + headR * 0.1, headY - headR * 0.5);
        ctx.quadraticCurveTo(cx - headR * 0.5, headY - headR * 0.62, cx - headR * 0.88, headY - headR * 0.05);
      }
      ctx.closePath();
      ctx.fill();
      outline();
      if (isBack) return;

      // eyes (on the ball when he's golfing)
      ctx.fillStyle = '#2a2018';
      const eyeY = headY + headR * (golfing && t < IMPACT ? 0.08 : 0.0);
      const eyeR = Math.max(0.7, headR * 0.085);
      const eyes = isSide ? [cx + s * headR * 0.55] : [cx - headR * 0.32, cx + headR * 0.32];
      if (this.happyFaces) {
        ctx.strokeStyle = '#2a2018';
        ctx.lineWidth = Math.max(0.8, eyeR * 0.8);
        ctx.lineCap = 'round';
        for (const ex of eyes) {
          ctx.beginPath();
          ctx.arc(ex, eyeY + eyeR * 0.7, eyeR * 1.3, 1.15 * Math.PI, 1.85 * Math.PI);
          ctx.stroke();
        }
        ctx.lineCap = 'butt';
      } else {
        for (const ex of eyes) {
          ctx.beginPath();
          ctx.ellipse(ex, eyeY, eyeR, eyeR * (snacking ? 0.5 : 1.15), 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // light, fair brows — dark ones read as sunglasses at this size
      ctx.strokeStyle = A.hair;
      ctx.lineWidth = Math.max(0.6, headR * 0.06);
      ctx.beginPath();
      for (const ex of eyes) {
        ctx.moveTo(ex - headR * 0.12, eyeY - headR * 0.24);
        ctx.lineTo(ex + headR * 0.12, eyeY - headR * 0.27);
      }
      ctx.stroke();
      // a hint of nose between beard and eyes
      ctx.fillStyle = 'rgba(170,110,80,0.55)';
      ctx.beginPath();
      ctx.ellipse(isSide ? cx + s * headR * 0.86 : cx, headY + headR * 0.3, headR * 0.08, headR * 0.06, 0, 0, Math.PI * 2);
      ctx.fill();
    };

    if (isBack) {
      drawArms(true);
      drawTorso();
      drawHead();
      drawClub();
    } else if (isSide) {
      drawArms(false);
      drawTorso();
      drawHead();
      drawArms(true);
      drawClub();
    } else {
      drawTorso();
      // Backswing: the club (or the axe) rises behind his head; otherwise it's in front.
      const raised = (golfing && Math.abs(theta) > 1.6) || (chopping && phi > 1.6);
      if (raised) drawClub();
      drawHead();
      drawArms(true);
      if (!raised) drawClub();
    }
    drawBlock();
    this.happyFaces = wasHappy;
    // A little heart or two, for Ranger, for Scout, for Ellen.
    if (petting || greeting) {
      for (let k = 0; k < 2; k++) {
        const u = (now * 0.0005 + k * 0.5) % 1;
        this.drawHeart(cx + (isSide ? s : 1) * tile * (0.12 + k * 0.08) + Math.sin(u * 6 + k) * tile * 0.03, headY - headR * 1.4 - u * tile * 0.35, tile * 0.05, 1 - u);
      }
    }
    // Out walking, once there's cannabis growing: a joint at his lips and a thread of smoke.
    if (joint && moving) this.drawJoint(isBack ? null : { x: isSide ? cx + s * headR * 0.55 : cx, y: headY + headR * 0.62 }, isSide ? s : 1, isSide, { x: cx, y: headY }, headR, tile, now);
    drawBallFlight();
  }

  /** A joint held in the mouth (or, from behind, just its smoke), with the ember glowing and smoke drifting up. */
  private drawJoint(mouth: { x: number; y: number } | null, s: number, side: boolean, head: { x: number; y: number }, headR: number, tile: number, now: number) {
    const { ctx } = this;
    let tip: { x: number; y: number };
    if (mouth) {
      const len = headR * (side ? 0.8 : 0.7);
      const x0 = mouth.x + (side ? 0 : headR * 0.1);
      tip = { x: x0 + s * len, y: mouth.y + headR * (side ? 0.12 : 0.2) };
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(28,20,12,0.5)';
      ctx.lineWidth = headR * 0.17;
      ctx.beginPath();
      ctx.moveTo(x0, mouth.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();
      ctx.strokeStyle = '#f2eee4';
      ctx.lineWidth = headR * 0.11;
      ctx.stroke();
      // The ember, brighter on each draw.
      const glow = 0.6 + 0.4 * Math.sin(now * 0.004);
      ctx.fillStyle = `rgba(255,${110 + Math.round(glow * 60)},40,${0.75 + glow * 0.25})`;
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, headR * 0.09, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineCap = 'butt';
    } else {
      tip = { x: head.x + headR * 0.6, y: head.y + headR * 0.4 };
    }
    // A thin, lazy thread of smoke.
    for (let k = 0; k < 3; k++) {
      const ph = (now * 0.0005 + k / 3) % 1;
      const r = headR * (0.12 + ph * 0.32);
      ctx.fillStyle = `rgba(225,225,230,${(1 - ph) * 0.32})`;
      ctx.beginPath();
      ctx.arc(tip.x + Math.sin(ph * 6 + k) * tile * 0.035, tip.y - ph * tile * 0.38, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawScottNapping(screen: { x: number; y: number }, tile: number, now: number) {
    const { ctx } = this;
    const A = SCOTT_APPEARANCE;
    const breathe = Math.sin(now * 0.003) * tile * 0.012;

    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(screen.x, screen.y + tile * 0.1, tile * 0.34, tile * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();

    // long and lean, stretched out on his back
    ctx.fillStyle = A.overalls;
    ctx.beginPath();
    ctx.roundRect(screen.x - tile * 0.12, screen.y + tile * 0.02 + breathe, tile * 0.42, tile * 0.1, tile * 0.05);
    ctx.fill();
    ctx.fillStyle = A.boots;
    ctx.beginPath();
    ctx.ellipse(screen.x + tile * 0.32, screen.y + tile * 0.03, tile * 0.03, tile * 0.04, 0, 0, Math.PI * 2);
    ctx.ellipse(screen.x + tile * 0.32, screen.y + tile * 0.1, tile * 0.03, tile * 0.04, 0, 0, Math.PI * 2);
    ctx.fill();
    // a borrowed crochet blanket over his middle
    ctx.fillStyle = A.napBlanket;
    ctx.beginPath();
    ctx.roundRect(screen.x - tile * 0.06, screen.y + breathe, tile * 0.22, tile * 0.14, tile * 0.04);
    ctx.fill();
    ctx.fillStyle = A.shirt;
    ctx.beginPath();
    ctx.roundRect(screen.x - tile * 0.2, screen.y + tile * 0.015 + breathe, tile * 0.14, tile * 0.11, tile * 0.04);
    ctx.fill();

    const hx = screen.x - tile * 0.27;
    const hy = screen.y + tile * 0.07 + breathe;
    ctx.fillStyle = A.skin;
    ctx.beginPath();
    ctx.arc(hx, hy, tile * 0.075, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = A.hair;
    ctx.beginPath();
    ctx.arc(hx - tile * 0.03, hy, tile * 0.065, Math.PI * 0.5, Math.PI * 1.5);
    ctx.fill();
    ctx.fillStyle = A.beard;
    ctx.beginPath();
    ctx.arc(hx + tile * 0.035, hy, tile * 0.05, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.fill();

    ctx.fillStyle = 'rgba(240,236,216,0.75)';
    ctx.font = `${Math.round(tile * 0.13)}px Georgia`;
    ctx.textAlign = 'center';
    for (let i = 0; i < 2; i++) {
      const zt = (now * 0.0006 + i * 0.5) % 1;
      ctx.globalAlpha = 1 - zt;
      ctx.fillText('z', hx - zt * tile * 0.1, screen.y - tile * 0.12 - zt * tile * 0.4);
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Ranger: a fluffy orange-and-white boy, indoor-only, and drawn only from
   * `renderIndoor` — he has no outdoor coordinate space to speak of. Orange
   * back and head, white chest, muzzle and paws, a ruff of fur round his
   * cheeks, and a long plumed tail, white at the tip.
   */
  private drawCat(camera: Camera, cat: CatState, now: number) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    const screen = camera.worldToScreen(cat.x * TILE_SIZE, cat.y * TILE_SIZE);
    const A = CAT_APPEARANCE;

    if (cat.activity === 'sleeping') {
      this.drawCatSleeping(screen, tile, now);
      return;
    }

    const dir = Renderer.DIR[cat.facing];
    const moving = cat.activity === 'wandering';
    const sitting = cat.activity === 'sitting' || cat.activity === 'hiding';
    const grooming = cat.activity === 'grooming';
    const upright = sitting || grooming;

    const walkPhase = now * 0.015;
    const bob = moving ? Math.sin(walkPhase) * tile * 0.015 : 0;
    const legSwing = moving ? Math.sin(walkPhase * 2) * tile * 0.03 : 0;
    const bodyScaleY = upright ? 1.15 : 1;

    const cx = screen.x;
    const cy = screen.y + bob;

    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(cx, screen.y + tile * 0.13, tile * 0.15, tile * 0.055, 0, 0, Math.PI * 2);
    ctx.fill();

    // The tail: long and plumed, a run of overlapping tufts thinning to a
    // white tip. Sitting, it sweeps round in front of his paws; walking, it's
    // carried up and out behind with a slow wave.
    const tailBaseX = cx - dir[0] * tile * 0.1;
    const tailBaseY = cy - tile * 0.01;
    const sway = Math.sin(now * 0.004) * tile * 0.03;
    const tailAt = (u: number): [number, number] => {
      if (upright) {
        // Round from behind him along the floor, the tip coming to rest by his front paws.
        const k = dir[0] < 0 ? -1 : 1;
        return [cx - k * tile * 0.12 + k * u * tile * 0.22, tailBaseY + tile * 0.07 + Math.sin(u * Math.PI) * tile * 0.035];
      }
      // Carried up in a loose question mark, the tip curling over.
      const bx = tailBaseX - dir[0] * tile * (0.2 * u - 0.05 * u * u * u);
      const by = tailBaseY - tile * 0.2 * Math.sin(u * Math.PI * 0.6) + (dir[0] === 0 ? -tile * 0.06 * u : 0) + sway * u * u;
      return [bx + (dir[0] === 0 ? Math.sin(u * 3 + now * 0.004) * tile * 0.05 : 0), by];
    };
    const drawTail = () => {
      const N = 11;
      const plume = (shade: boolean) => {
        for (let i = 0; i <= N; i++) {
          const u = i / N;
          const [tx, ty] = tailAt(u);
          // Fullest partway along, like a real plume.
          const r = tile * (0.035 + 0.018 * Math.sin(u * Math.PI * 0.85)) * (1 + 0.1 * Math.sin(i * 1.7));
          ctx.fillStyle = shade ? 'rgba(150,80,24,0.55)' : u > 0.8 ? A.furLight : A.furBase;
          ctx.beginPath();
          ctx.arc(tx, ty + (shade ? r * 0.3 : 0), r * (shade ? 1.02 : 1), 0, Math.PI * 2);
          ctx.fill();
        }
      };
      // A soft shadow along its underside first, then the plume itself.
      plume(true);
      plume(false);
      // a few wisps off the plume
      ctx.strokeStyle = A.furBase;
      ctx.lineWidth = Math.max(0.6, tile * 0.008);
      for (let i = 2; i < N; i += 2) {
        const [tx, ty] = tailAt(i / N);
        ctx.beginPath();
        ctx.moveTo(tx, ty - tile * 0.035);
        ctx.lineTo(tx + Math.sin(i + now * 0.003) * tile * 0.02, ty - tile * 0.065);
        ctx.stroke();
      }
    };
    // Facing away, the tail is in front of him; otherwise it's behind.
    const tailInFront = dir[1] < 0 && !upright;
    if (!tailInFront) drawTail();

    // A fluffy blob: an ellipse with a scalloped edge of tufts.
    const fluffy = (x: number, y: number, rx: number, ry: number, color: string, tufts: number, seed: number) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < tufts; i++) {
        const a = (i / tufts) * Math.PI * 2 + seed;
        const r = Math.min(rx, ry) * (0.32 + 0.1 * Math.sin(i * 2.3 + seed));
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * rx * 0.9, y + Math.sin(a) * ry * 0.9, r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    if (!upright) {
      this.drawQuadrupedLegs(cx, cy, dir, tile, {
        along: tile * 0.065,
        spread: tile * 0.05,
        top: tile * 0.0,
        paw: tile * 0.1,
        width: tile * 0.03,
        swing: legSwing,
        near: A.furLight,
        far: A.whiteShade,
      });
    } else {
      // Sitting upright: white front legs straight down, paws together.
      for (const side of [-1, 1]) {
        const lx = cx + dir[0] * tile * 0.05 + side * tile * (dir[0] !== 0 ? 0.012 : 0.03);
        ctx.strokeStyle = A.furLight;
        ctx.lineWidth = Math.max(1, tile * 0.028);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(lx, cy);
        ctx.lineTo(lx, cy + tile * 0.085);
        ctx.stroke();
        ctx.lineCap = 'butt';
      }
    }

    // Body: orange on top, a white chest and belly underneath, all fluff.
    const bodyY = cy - tile * 0.02;
    fluffy(cx, bodyY, tile * 0.11, tile * 0.08 * bodyScaleY, A.furBase, 10, 0.4);
    ctx.fillStyle = A.furLight;
    ctx.beginPath();
    ctx.ellipse(cx + dir[0] * tile * 0.03, bodyY + tile * 0.03 * bodyScaleY, tile * 0.075, tile * 0.045 * bodyScaleY, 0, 0, Math.PI * 2);
    ctx.fill();
    // a soft darker saddle along the back
    ctx.fillStyle = 'rgba(184,102,31,0.35)';
    ctx.beginPath();
    ctx.ellipse(cx - dir[0] * tile * 0.02, bodyY - tile * 0.04 * bodyScaleY, tile * 0.06, tile * 0.025, 0, 0, Math.PI * 2);
    ctx.fill();

    // Head, with a white bib under the chin and a ruff of cheek fur.
    const headX = cx + dir[0] * tile * 0.1;
    const headY = cy + dir[1] * tile * 0.06 - tile * 0.065;
    if (dir[1] >= 0) fluffy(headX, headY + tile * 0.055, tile * 0.055, tile * 0.03, A.furLight, 7, 1.1);
    fluffy(headX, headY, tile * 0.068, tile * 0.062, A.furBase, 9, 0.2);

    // Pointed ears with tufted, pale insides.
    for (const side of [-1, 1]) {
      ctx.fillStyle = A.furBase;
      ctx.beginPath();
      ctx.moveTo(headX + side * tile * 0.055, headY - tile * 0.025);
      ctx.lineTo(headX + side * tile * 0.075, headY - tile * 0.11);
      ctx.lineTo(headX + side * tile * 0.012, headY - tile * 0.055);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = A.whiteShade;
      ctx.beginPath();
      ctx.moveTo(headX + side * tile * 0.05, headY - tile * 0.04);
      ctx.lineTo(headX + side * tile * 0.066, headY - tile * 0.09);
      ctx.lineTo(headX + side * tile * 0.025, headY - tile * 0.055);
      ctx.closePath();
      ctx.fill();
    }

    if (dir[1] >= 0 || dir[0] !== 0) {
      // White blaze down the nose, and a white muzzle.
      ctx.fillStyle = A.furLight;
      ctx.beginPath();
      ctx.moveTo(headX + dir[0] * tile * 0.012 - tile * 0.012, headY - tile * 0.05);
      ctx.lineTo(headX + dir[0] * tile * 0.012 + tile * 0.012, headY - tile * 0.05);
      ctx.lineTo(headX + dir[0] * tile * 0.022 + tile * 0.022, headY + tile * 0.02);
      ctx.lineTo(headX + dir[0] * tile * 0.022 - tile * 0.022, headY + tile * 0.02);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(headX + dir[0] * tile * 0.022, headY + tile * 0.03, tile * 0.04, tile * 0.028, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = A.nose;
      ctx.beginPath();
      ctx.arc(headX + dir[0] * tile * 0.032, headY + tile * 0.018, tile * 0.012, 0, Math.PI * 2);
      ctx.fill();
      // whiskers
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = Math.max(0.5, tile * 0.005);
      ctx.beginPath();
      for (const side of [-1, 1]) {
        for (const k of [-1, 1]) {
          ctx.moveTo(headX + dir[0] * tile * 0.03 + side * tile * 0.025, headY + tile * 0.03);
          ctx.lineTo(headX + dir[0] * tile * 0.03 + side * tile * 0.085, headY + tile * (0.03 + k * 0.012));
        }
      }
      ctx.stroke();

      // eyes
      ctx.fillStyle = A.eye;
      ctx.beginPath();
      ctx.arc(headX - dir[1] * tile * 0.03 + dir[0] * tile * 0.008, headY - tile * 0.008, tile * 0.013, 0, Math.PI * 2);
      if (dir[0] === 0) ctx.arc(headX + dir[1] * tile * 0.03, headY - tile * 0.008, tile * 0.013, 0, Math.PI * 2);
      ctx.fill();
    }

    if (tailInFront) drawTail();

    if (grooming) {
      // one white paw raised to the side of his head, mid-lick
      const liftPhase = Math.sin(now * 0.018) * tile * 0.02;
      ctx.fillStyle = A.furLight;
      ctx.beginPath();
      ctx.ellipse(headX - dir[0] * tile * 0.02, headY + tile * 0.06 + liftPhase, tile * 0.022, tile * 0.032, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawCatSleeping(screen: { x: number; y: number }, tile: number, now: number) {
    const { ctx } = this;
    const A = CAT_APPEARANCE;
    const breathe = Math.sin(now * 0.004) * tile * 0.01;
    const y = screen.y + tile * 0.02 + breathe;

    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath();
    ctx.ellipse(screen.x, screen.y + tile * 0.07, tile * 0.16, tile * 0.065, 0, 0, Math.PI * 2);
    ctx.fill();

    // Curled into a fluffy ball, orange on top, a white front tucked in.
    ctx.fillStyle = A.furBase;
    ctx.beginPath();
    ctx.ellipse(screen.x, y, tile * 0.12, tile * 0.095, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(screen.x + Math.cos(a) * tile * 0.11, y + Math.sin(a) * tile * 0.085, tile * 0.03, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = A.furLight;
    ctx.beginPath();
    ctx.ellipse(screen.x + tile * 0.04, y + tile * 0.035, tile * 0.065, tile * 0.04, -0.3, 0, Math.PI * 2);
    ctx.fill();
    // His head, tucked down, ears just showing.
    ctx.fillStyle = A.furBase;
    ctx.beginPath();
    ctx.arc(screen.x + tile * 0.07, y - tile * 0.01, tile * 0.05, 0, Math.PI * 2);
    ctx.fill();
    for (const ex of [0.045, 0.1]) {
      ctx.beginPath();
      ctx.moveTo(screen.x + tile * (ex - 0.02), y - tile * 0.04);
      ctx.lineTo(screen.x + tile * ex, y - tile * 0.095);
      ctx.lineTo(screen.x + tile * (ex + 0.025), y - tile * 0.045);
      ctx.closePath();
      ctx.fill();
    }
    // The long plumed tail wrapped round over his nose, white at the tip.
    for (let i = 0; i <= 12; i++) {
      const u = i / 12;
      const a = Math.PI * (0.95 - u * 1.25);
      const r = tile * (0.04 - u * 0.01);
      ctx.fillStyle = u > 0.8 ? A.furLight : A.furBase;
      ctx.beginPath();
      ctx.arc(screen.x + Math.cos(a) * tile * 0.12, y + Math.sin(a) * tile * 0.095 + tile * 0.01, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(240,236,216,0.7)';
    ctx.font = `${Math.round(tile * 0.1)}px Georgia`;
    ctx.textAlign = 'center';
    for (let i = 0; i < 2; i++) {
      const t = (now * 0.0006 + i * 0.5) % 1;
      const zx = screen.x + tile * 0.14 + t * tile * 0.08;
      const zy = screen.y - tile * 0.1 - t * tile * 0.3;
      ctx.globalAlpha = 1 - t;
      ctx.fillText('z', zx, zy);
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Tasteful, capped-count atmosphere: drifting pollen in the shaded
   * zones, a couple of wandering butterflies over open flowers, and
   * falling leaves under the canopy when it's dry. Screen-space and cheap,
   * in the same spirit as the existing rain overlay.
   */
  private drawAmbientParticles(camera: Camera, zone: ZoneId, weather: string, now: number) {
    const { ctx } = this;
    // CSS pixels, matching the DPR-scaled transform; canvas.width would be
    // 2x on a phone and push most particles off-screen.
    const w = camera.viewW;
    const h = camera.viewH;

    if (zone === 'woodland' || zone === 'dampForest') {
      for (let i = 0; i < 10; i++) {
        const seed = i * 137.5;
        const x = (seed * 3 + now * 0.01 * (0.5 + (i % 3) * 0.2)) % w;
        const y = h - ((now * 0.02 + seed * 5) % (h + 40));
        const alpha = Math.max(0, 0.15 + 0.1 * Math.sin(now * 0.002 + i));
        ctx.fillStyle = `rgba(230,225,190,${alpha})`;
        ctx.beginPath();
        ctx.arc(x, y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      if (weather !== 'rain') {
        for (let i = 0; i < 4; i++) {
          const seed = i * 211.3;
          const fx = (seed * 2 + Math.sin(now * 0.0006 + i) * 40 + w) % w;
          const fy = ((now * 0.03 + seed * 4) % (h + 30)) - 15;
          ctx.save();
          ctx.translate(fx, fy);
          ctx.rotate(now * 0.001 + i);
          ctx.fillStyle = 'rgba(150,110,60,0.4)';
          ctx.beginPath();
          ctx.ellipse(0, 0, 3, 1.6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    } else if (zone === 'meadow' || zone === 'overgrownClearing') {
      if (weather === 'rain') return;
      const size = Math.max(2.8, 4.4 * camera.zoom);
      for (let i = 0; i < 3; i++) {
        const bx = (w * (0.15 + i * 0.35) + Math.sin(now * 0.0005 + i * 2) * w * 0.16 + Math.sin(now * 0.0017 + i) * 14 + w) % w;
        const by = h * (0.34 + i * 0.11) + Math.cos(now * 0.0007 + i * 3) * h * 0.13 + Math.sin(now * 0.004 + i) * 5;
        const open = 0.28 + 0.72 * Math.abs(Math.sin(now * 0.011 + i * 1.9));
        ctx.fillStyle = 'rgba(12,30,24,0.16)';
        ctx.beginPath();
        ctx.ellipse(bx + size * 1.6, by + size * 4.4, size * open, size * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(Math.sin(now * 0.0009 + i * 2) * 0.7);
        for (const side of [-1, 1]) {
          ctx.fillStyle = ['#f6dc78', '#f3efe2', '#e59a4e'][i];
          ctx.beginPath();
          ctx.ellipse(side * size * 0.55 * open, -size * 0.34, size * 0.62 * open, size * 0.62, side * 0.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = ['#e2b94c', '#d9d3c0', '#c4722e'][i];
          ctx.beginPath();
          ctx.ellipse(side * size * 0.42 * open, size * 0.38, size * 0.44 * open, size * 0.46, -side * 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#3a2a1c';
        ctx.fillRect(-size * 0.07, -size * 0.6, size * 0.14, size * 1.2);
        ctx.restore();
      }
    }
  }

  private setWeather(state: GameState) {
    this.rainMix = state.weather.condition === 'rain' ? 1 : 0;
    this.cloudMix = state.weather.condition === 'overcast' ? 1 : 0;
  }

  private drawWeatherOverlay(camera: Camera, state: GameState, now: number) {
    const { ctx } = this;
    const daylight = daylightFactor(state.clock.totalMinutes);
    const darkness = 1 - daylight;
    // Classic's night is laid by its light (darker at the edges than round Ellen); October keeps its own flat dusk under its grade.
    if (darkness > 0.02 && this.october) {
      ctx.fillStyle = `rgba(8,16,28,${darkness * 0.55})`;
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    }
    const rainTarget = state.weather.condition === 'rain' ? 1 : 0;
    const cloudTarget = state.weather.condition === 'overcast' ? 1 : 0;
    // First frame: show the weather as it is, no fade-in on load.
    if (this.rainMix < 0) this.setWeather(state);
    else {
      const k = 1 - Math.exp(-Math.max(0, Math.min(250, now - this.lastWeatherAt)) / WEATHER_FADE_MS);
      this.rainMix += (rainTarget - this.rainMix) * k;
      this.cloudMix += (cloudTarget - this.cloudMix) * k;
    }
    this.lastWeatherAt = now;
    if (this.cloudMix > 0.01) {
      ctx.fillStyle = `rgba(120,130,120,${0.12 * this.cloudMix})`;
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    }
    if (this.rainMix > 0.01) {
      const r = this.rainMix;
      ctx.fillStyle = `rgba(150,170,190,${0.15 * r})`;
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.strokeStyle = `rgba(200,220,235,${0.35 * r})`;
      ctx.lineWidth = 1;
      const w = camera.viewW;
      const h = camera.viewH;
      ctx.beginPath();
      const drops = Math.round(90 * r);
      for (let i = 0; i < drops; i++) {
        const seedX = (i * 977) % w;
        const seedY = ((i * 613 + Math.floor(now * 0.6)) % (h + 40)) - 20;
        ctx.moveTo(seedX, seedY);
        ctx.lineTo(seedX - 6, seedY + 16);
      }
      ctx.stroke();
    }
  }

  // ---------------- Indoor (greenhouse) ----------------

  renderIndoor(camera: Camera, state: GameState, now: number, crouching = false, extras: SceneExtras = NO_EXTRAS) {
    const { ctx } = this;
    if (this.plateDensity === null) {
      this.canopy.rest();
      this.nextGround = null;
      if (this.spareGround) this.spareGround.width = 0;
    }
    this.clear('#0b1b19');
    const tile = TILE_SIZE * camera.zoom;
    this.sprites.beginFrame();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    drawInteriorShell(ctx, camera, state, now, this.room, this.dpr);
    const oct = extras.october ?? null;
    this.october = null;
    if (oct) {
      drawOctoberGreenhouseShell(ctx, camera, GREENHOUSE_GRID_W, GREENHOUSE_GRID_H, oct.darkness, now, oct.events);
      drawOctoberLivingRoom(ctx, camera, PARTITION_X, INTERIOR_W, LIVING_WINDOWS, oct.darkness, now);
    }

    const scottHome = state.scott.zone === 'greenhouse';
    const fc: FixtureContext = {
      state,
      now,
      scottWatching: scottHome && state.scott.activity === 'watchingTV',
      scottRelaxing: scottHome && state.scott.activity === 'relaxing',
      freshLoaf: (state.scott.loafUntil ?? 0) > state.clock.totalMinutes,
    };
    const tools = extras.tools;
    const arranging = tools.kind === 'arrange' ? tools : null;
    // While a piece is being dragged it's drawn where the finger has it.
    const pieces: PlacedFurniture[] = allFurniture(state).map((f) => (arranging?.drag && arranging.drag.id === f.id ? { ...f, x: arranging.drag.x, y: arranging.drag.y } : f));
    if (arranging?.pending) pieces.push({ id: '__pending', kind: arranging.pending.kind, x: arranging.pending.x, y: arranging.pending.y, rot: arranging.pending.rot });

    // Rugs lie under everything; the cat's bed, the mat and the doormat lie on top of rugs.
    const flats = pieces.filter((f) => FURNITURE_DEFS[f.kind]?.layer === 'flat');
    for (const f of flats) {
      if (FURNITURE_DEFS[f.kind].reserves) continue;
      this.turnFurniture(camera, f, (p) => (FURNITURE_DEFS[p.kind].fixed ? drawFixture(ctx, camera, fixtureRect(p), fc) : this.drawHouseRug(camera, p)));
    }
    for (const f of flats) {
      if (!FURNITURE_DEFS[f.kind].reserves) continue;
      this.turnFurniture(camera, f, (p) => (p.kind === 'scoutBed' ? this.drawScoutBed(camera, p) : drawFixture(ctx, camera, fixtureRect(p), fc)));
    }

    const occupants = occupantsByPlace(state);
    const plantIn = (kind: 'nursery' | 'display', id: string) => (kind === 'nursery' ? occupants.beds : occupants.slots).get(id);

    // Everything that stands on the floor stands in its own shade.
    for (const f of pieces) {
      const def = FURNITURE_DEFS[f.kind];
      if (!def || def.layer !== 'floor') continue;
      const fp = footprint(f.kind, f.x, f.y, f.rot ?? 0);
      const a = camera.worldToScreen(fp.x * TILE_SIZE, fp.y * TILE_SIZE);
      this.room.drawStandingShade(ctx, a.x, a.y, fp.w * tile, fp.h * tile, 0.5);
    }

    const drawables: Drawable[] = [];
    const hanging: { piece: PlacedFurniture; slot: DisplaySlot }[] = [];
    // The sun room's stacked junk stands up, so it sorts with everyone else.
    if (!state.owned.includes('sunRoom')) {
      for (const c of STORAGE_CRATES) drawables.push({ y: c.y + 0.9, draw: () => this.drawCrate(camera, c.x, c.y) });
    }
    for (const f of pieces) {
      const def = FURNITURE_DEFS[f.kind];
      if (!def || def.layer === 'flat') continue;
      const fp = footprint(f.kind, f.x, f.y, f.rot ?? 0);
      const turned = (draw: (p: PlacedFurniture) => void) => () => this.turnFurniture(camera, f, draw);
      if (def.role === 'nursery') {
        drawables.push({ y: fp.y + fp.h, draw: turned((p) => this.drawNurseryPiece(camera, p, plantIn('nursery', f.id), now)) });
      } else if (def.role === 'display') {
        const slot: DisplaySlot = { id: f.id, x: f.x, y: f.y, kind: def.slotKind! };
        if (def.layer === 'overhead') hanging.push({ piece: f, slot });
        else drawables.push({ y: fp.y + fp.h, draw: turned((p) => this.drawDisplaySlot(camera, slot, plantIn('display', f.id), now, p.rot ?? 0)) });
      } else if (f.kind === 'wateringCan') {
        drawables.push({ y: fp.y + fp.h, draw: turned((p) => this.drawWateringCan(camera, p)) });
      } else if (f.kind === 'ellenDesk') {
        drawables.push({ y: fp.y + fp.h, draw: turned((p) => this.drawEllenDesk(camera, p)) });
      } else if (def.fixed) {
        drawables.push({ y: fp.y + fp.h, draw: turned((p) => drawFixture(ctx, camera, fixtureRect(p), fc)) });
      }
    }

    const moving = Math.hypot(state.player.x - this.lastEllenX, state.player.y - this.lastEllenY) > 0.001;
    this.lastEllenX = state.player.x;
    this.lastEllenY = state.player.y;
    drawables.push({ y: state.scout.y, draw: () => this.atScale(camera, state.scout.x, state.scout.y, CHARACTER_SCALE.scout, () => this.drawScout(camera, state.scout, now)) });
    const kissing = !!extras.kiss && scottHome;
    if (scottHome && !kissing) {
      // On the couch he's sitting down, so he sits lower — the couch back hides the rest of him.
      const seated = isCouchSpot(state.scott.currentSpotId) && (state.scott.activity === 'watchingTV' || state.scott.activity === 'relaxing');
      // Napping on the couch he's stretched out on the seat: drawn up on it, in front of it.
      const onCouch = isCouchNap(state.scott.currentSpotId) && state.scott.activity === 'napping';
      const sy = state.scott.y + (seated ? -0.12 : onCouch ? -0.05 : 0);
      drawables.push({
        y: state.scott.y + (onCouch ? 0.6 : 0),
        draw: () => this.atScale(camera, state.scott.x, sy, CHARACTER_SCALE.scott, () => this.drawScott(camera, seated || onCouch ? { ...state.scott, y: sy } : state.scott, now, scottHasJoint(state))),
      });
    }
    // Up on something (the couch, the TV), the cat is drawn raised and in front of it;
    // hiding, she's tucked just behind a plant so its leaves cover her.
    const lift = catLift(state.cat);
    const catDepth = state.cat.y + (lift > 0 ? 1 : 0);
    drawables.push({
      y: catDepth,
      draw: () => {
        ctx.save();
        ctx.translate(0, -lift * tile);
        this.atScale(camera, state.cat.x, state.cat.y, CHARACTER_SCALE.cat, () => this.drawCat(camera, state.cat, now));
        ctx.restore();
      },
    });
    if (kissing) {
      const kiss = extras.kiss!;
      drawables.push({ y: state.player.y, draw: () => this.drawKiss(camera, state, kiss, now) });
    } else drawables.push({ y: state.player.y, draw: () => this.atScale(camera, state.player.x, state.player.y, CHARACTER_SCALE.ellen, () => this.drawEllen(camera, state.player.x, state.player.y, state.player.facing, now, moving, crouching)) });
    if (oct) {
      const at = (x: number, y: number) => camera.worldToScreen(x * TILE_SIZE, y * TILE_SIZE);
      drawables.push({ y: 10.1, draw: () => { const s = at(1.45, 10.1); drawMushroomCrock(ctx, s.x, s.y, tile, now, 190); } });
      drawables.push({ y: 9.9, draw: () => { const s = at(15.7, 9.9); drawMushroomCrock(ctx, s.x, s.y, tile, now, 280); } });
      drawables.push({ y: 1.7, draw: () => { const s = at(16.2, 1.7); drawMushroomCrock(ctx, s.x, s.y, tile, now, 30); } });
      const lit = lanternsLit(oct.darkness) ? oct.darkness : 0;
      drawables.push({ y: 10.6, draw: () => { const s = at(2.3, 10.6); drawPumpkin(ctx, s.x, s.y, tile, 0.75, 'goofy', lit, now, 3); } });
      drawables.push({ y: 10.5, draw: () => { const s = at(20.9, 10.5); drawPumpkin(ctx, s.x, s.y, tile, 0.9, 'happy', lit, now, 5); } });
      drawables.push({ y: 10.55, draw: () => { const s = at(23.2, 10.55); drawPumpkin(ctx, s.x, s.y, tile, 0.7, null, 0, now, 6); } });
      drawables.push({ y: 2.1, draw: () => { const s = at(1.6, 2.1); drawHalloweenDecor(ctx, 'cauldron', s.x, s.y, tile * 0.8, lit, now); } });
      drawables.push({ y: 10.6, draw: () => { const s = at(6.2, 10.6); drawPumpkin(ctx, s.x, s.y, tile, 0.7, 'spooky', lit, now, 8); } });
      drawables.push({ y: 10.6, draw: () => { const s = at(12.4, 10.6); drawPumpkin(ctx, s.x, s.y, tile, 0.8, 'happy', lit, now, 9); } });
      drawables.push({ y: 10.4, draw: () => { const s = at(19.4, 10.4); drawHalloweenDecor(ctx, 'candyBowl', s.x, s.y, tile, lit, now); } });
      drawables.push({ y: 10.6, draw: () => { const s = at(24.6, 10.6); drawHalloweenDecor(ctx, 'pumpkinStack', s.x, s.y, tile * 0.8, lit, now); } });
      const g = oct.ghost;
      if (g.mode === 'greenhouse') drawables.push({ y: g.y, draw: () => { const s = at(g.x, g.y); drawGhostFigure(ctx, s.x, s.y, tile, g.shown, now, { seed: g.seed, looking: true }); } });
    }
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.draw();
    // Hanging pots are overhead, so they draw over everyone.
    for (const h of hanging) this.turnFurniture(camera, h.piece, () => this.drawDisplaySlot(camera, h.slot, plantIn('display', h.piece.id), now));

    if (state.owned.includes('growLights')) this.drawGrowLights(camera, now);
    if (oct) this.octoberIndoorLights(camera, oct, now);

    const day = daylightFactor(state.clock.totalMinutes);
    this.room.drawDust(ctx, camera, now, state.weather.condition === 'clear' ? day : day * 0.3);
    // October lights its own evenings.
    if (!oct) {
      const lamps = pieces.filter((f) => f.kind === 'floorLamp').map((f) => ({ x: f.x + 0.18, y: f.y }));
      this.room.drawEvening(ctx, camera, day, lamps);
    }

    if (arranging) this.drawArrangeOverlay(camera, state, arranging, pieces);
    this.drawFade(extras.fade);
  }

  /** Lanterns hung in the greenhouse, candles in the living room, and the glow of the odd crock of mushrooms. */
  private octoberIndoorLights(camera: Camera, oct: OctoberView, now: number) {
    const ctx = this.ctx;
    const tile = TILE_SIZE * camera.zoom;
    const at = (x: number, y: number) => camera.worldToScreen(x * TILE_SIZE, y * TILE_SIZE);
    const lit = lanternsLit(oct.darkness);
    for (const [x, i] of [[4.5, 1], [13.5, 2]] as const) {
      const s = at(x, 1.05);
      drawHangingLantern(ctx, s.x, s.y, tile, lit ? oct.lanternLevel : 0, now, i);
    }
    const c = at(PARTITION_X + 1.6, 1.25);
    drawCandles(ctx, c.x, c.y, tile, now);
    const sk = at(PARTITION_X + 2.4, 1.3);
    drawSkullCandle(ctx, sk.x, sk.y, tile, now);
    // Paper bats turning on their threads, and string lights along the beams.
    drawHangingBats(ctx, at, [{ x: 19.5, y: 2.4 }, { x: 21.8, y: 3.1 }, { x: 24.2, y: 2.2 }, { x: 25.4, y: 4.6 }, { x: 5.5, y: 2.6 }, { x: 11.5, y: 2.2 }], tile, now);
    const glowLit = lanternsLit(oct.darkness) ? 1 : 0.6;
    drawStringLights(ctx, [at(1, 0.95), at(6, 0.95), at(11, 0.95), at(16.5, 0.95)], tile, glowLit, now, 1, { w: camera.viewW, h: camera.viewH });
    drawStringLights(ctx, [at(PARTITION_X + 1, 0.95), at(22.5, 0.95), at(INTERIOR_W - 1, 0.95)], tile, glowLit, now, 2, { w: camera.viewW, h: camera.viewH });
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = (x: number, y: number, r: number, col: [number, number, number], a: number) => {
      const s = at(x, y);
      const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r * tile);
      g.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},${a})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(s.x - r * tile, s.y - r * tile, r * tile * 2, r * tile * 2);
    };
    const dark = Math.max(0.25, oct.darkness);
    if (lit) for (const x of [4.5, 13.5]) glow(x, 1.3, 2.2, [255, 190, 100], 0.32 * oct.lanternLevel);
    glow(1.45, 9.8, 1.0, [120, 200, 255], 0.3 * dark);
    glow(15.7, 9.6, 1.0, [200, 120, 255], 0.3 * dark);
    glow(16.2, 1.4, 0.9, [255, 160, 80], 0.3 * dark);
    glow(1.6, 1.6, 1.4, [150, 255, 110], 0.3 * dark);
    glow(24.6, 10.2, 1.5, [255, 150, 50], 0.3 * dark);
    const flick = 0.85 + 0.15 * Math.sin(now * 0.013);
    glow(PARTITION_X + 1.6, 1.0, 2.2, [255, 180, 90], 0.22 * flick);
    if (oct.ghost.mode === 'greenhouse') glow(oct.ghost.x, oct.ghost.y - 0.45, 1.3, [190, 210, 255], 0.25 * oct.ghost.shown);
    ctx.restore();
    // Under glass after dark, the moon is in it: a cool cast over the greenhouse.
    if (oct.darkness > 0.2) {
      const edge = at(PARTITION_X + 0.5, 0);
      ctx.fillStyle = `rgba(24,34,80,${0.2 * oct.darkness})`;
      ctx.fillRect(0, 0, Math.max(0, Math.min(camera.viewW, edge.x)), camera.viewH);
    }
  }

  /** While arranging: every movable piece is outlined; the one in hand shows whether it fits. */
  private drawArrangeOverlay(camera: Camera, state: GameState, m: Extract<ToolMode, { kind: 'arrange' }>, pieces: PlacedFurniture[]) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    const now = performance.now();
    for (const f of pieces) {
      const def = FURNITURE_DEFS[f.kind];
      const fp = footprint(f.kind, f.x, f.y, f.rot ?? 0);
      const a = camera.worldToScreen(fp.x * TILE_SIZE, fp.y * TILE_SIZE);
      const isPending = f.id === '__pending';
      const dragging = m.drag?.id === f.id;
      const selected = m.selectedId === f.id || isPending;
      const block = isPending ? m.pending?.block : dragging ? m.drag?.block : null;
      const lift = def.layer === 'overhead' ? tile * 0.9 : 0;
      ctx.save();
      ctx.lineWidth = Math.max(1.5, tile * (selected || dragging ? 0.06 : 0.03));
      if (block) ctx.strokeStyle = 'rgba(255,120,100,0.95)';
      else if (selected || dragging) ctx.strokeStyle = `rgba(200,255,190,${0.75 + 0.25 * Math.sin(now * 0.006)})`;
      else ctx.strokeStyle = 'rgba(246,239,224,0.35)';
      if (!selected && !dragging) ctx.setLineDash([tile * 0.08, tile * 0.08]);
      ctx.beginPath();
      ctx.roundRect(a.x - tile * 0.06, a.y - tile * 0.06 - lift, fp.w * tile + tile * 0.12, fp.h * tile + tile * 0.12, tile * 0.08);
      ctx.stroke();
      if (block || ((selected || dragging) && !block)) {
        ctx.fillStyle = block ? 'rgba(255,110,90,0.18)' : 'rgba(160,230,150,0.12)';
        ctx.fill();
      }
      ctx.restore();
    }
    void state;
  }

  /** Arranging outdoors: every movable garden piece is outlined; the one in hand shows whether it fits. */
  private drawYardOverlay(camera: Camera, m: Extract<ToolMode, { kind: 'yard' }>, pieces: YardPiece[]) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    const now = performance.now();
    for (const p of pieces) {
      const fp = yardFootprint(p.kind, p.x, p.y, p.rot ?? 0, p.size);
      const a = camera.worldToScreen(fp.x * TILE_SIZE, fp.y * TILE_SIZE);
      const isPending = p.id === '__pending';
      const dragging = m.drag?.id === p.id;
      const selected = m.selectedId === p.id || isPending;
      const block = isPending ? m.pending?.block : dragging ? m.drag?.block : null;
      ctx.save();
      ctx.lineWidth = Math.max(1.5, tile * (selected || dragging ? 0.06 : 0.03));
      if (block) ctx.strokeStyle = 'rgba(255,120,100,0.95)';
      else if (selected || dragging) ctx.strokeStyle = `rgba(200,255,190,${0.75 + 0.25 * Math.sin(now * 0.006)})`;
      else ctx.strokeStyle = 'rgba(246,239,224,0.45)';
      if (!selected && !dragging) ctx.setLineDash([tile * 0.08, tile * 0.08]);
      ctx.beginPath();
      ctx.roundRect(a.x - tile * 0.06, a.y - tile * 0.06, fp.w * tile + tile * 0.12, fp.h * tile + tile * 0.12, tile * 0.08);
      ctx.stroke();
      if (block || selected || dragging) {
        ctx.fillStyle = block ? 'rgba(255,110,90,0.18)' : 'rgba(160,230,150,0.12)';
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /** Scout's own round bed: set dressing that makes the greenhouse somewhere they live. Movable like the rest. */
  private drawScoutBed(camera: Camera, piece: PlacedFurniture) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    {
      const s = camera.worldToScreen((piece.x + 0.5) * TILE_SIZE, (piece.y + 0.5) * TILE_SIZE);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.ellipse(s.x, s.y + tile * 0.24, tile * 0.34, tile * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = (isOctober() ? '#f07a1e' : SCOUT_APPEARANCE.collar);
      ctx.beginPath();
      ctx.ellipse(s.x, s.y + tile * 0.14, tile * 0.32, tile * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = SCOUT_APPEARANCE.furLight;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y + tile * 0.12, tile * 0.22, tile * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
    }

  }

  /** Ellen's low desk, with her notebook and crochet basket. */
  private drawEllenDesk(camera: Camera, piece: PlacedFurniture) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    {
      const s = camera.worldToScreen((piece.x + 0.5) * TILE_SIZE, (piece.y + 0.5) * TILE_SIZE);
      ctx.fillStyle = '#5a4530';
      ctx.fillRect(s.x - tile * 0.3, s.y - tile * 0.16, tile * 0.6, tile * 0.32);
      // notebook
      ctx.save();
      ctx.translate(s.x - tile * 0.1, s.y - tile * 0.04);
      ctx.rotate(-0.15);
      ctx.fillStyle = ELLEN_APPEARANCE.shirt;
      ctx.fillRect(-tile * 0.12, -tile * 0.09, tile * 0.24, tile * 0.18);
      ctx.strokeStyle = 'rgba(60,45,30,0.5)';
      ctx.lineWidth = 1;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(-tile * 0.09, i * tile * 0.05);
        ctx.lineTo(tile * 0.09, i * tile * 0.05);
        ctx.stroke();
      }
      ctx.restore();
      // crochet basket with a hook of yarn
      ctx.fillStyle = '#8a6a42';
      ctx.beginPath();
      ctx.ellipse(s.x + tile * 0.16, s.y + tile * 0.04, tile * 0.11, tile * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ELLEN_APPEARANCE.crochetScarf;
      ctx.beginPath();
      ctx.arc(s.x + tile * 0.16, s.y - tile * 0.02, tile * 0.07, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ELLEN_APPEARANCE.crochetScarfAlt;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(s.x + tile * 0.1, s.y - tile * 0.05);
      ctx.quadraticCurveTo(s.x + tile * 0.02, s.y - tile * 0.12, s.x - tile * 0.05, s.y - tile * 0.08);
      ctx.stroke();
    }

  }

  /** A nursery bed: a timber seed trough, either way round. */
  private drawNurseryPiece(camera: Camera, piece: PlacedFurniture, plant: OwnedPlant | undefined, now: number) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    const fp = footprint(piece.kind, piece.x, piece.y, piece.rot ?? 0);
    const a = camera.worldToScreen(fp.x * TILE_SIZE, fp.y * TILE_SIZE);
    const w = fp.w * tile;
    const h = fp.h * tile;
    const depth = tile * 0.2;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(a.x + tile * 0.03, a.y + h + depth - tile * 0.02, w, tile * 0.08);
    // Front face, then the soil-filled top.
    ctx.fillStyle = '#6b4a2e';
    ctx.fillRect(a.x, a.y + h - depth * 0.2, w, depth + depth * 0.2);
    ctx.fillStyle = '#7a5636';
    ctx.fillRect(a.x, a.y - depth * 0.6, w, h + depth * 0.4);
    ctx.fillStyle = '#3d2a1a';
    ctx.fillRect(a.x + tile * 0.05, a.y - depth * 0.45, w - tile * 0.1, h + depth * 0.1);
    // Seed-tray cells.
    ctx.strokeStyle = 'rgba(30,20,10,0.4)';
    ctx.lineWidth = 1;
    const along = w >= h;
    const n = Math.max(2, Math.round((along ? fp.w : fp.h) / 0.22));
    for (let i = 1; i < n; i++) {
      ctx.beginPath();
      if (along) {
        ctx.moveTo(a.x + tile * 0.05 + ((w - tile * 0.1) * i) / n, a.y - depth * 0.45);
        ctx.lineTo(a.x + tile * 0.05 + ((w - tile * 0.1) * i) / n, a.y + h - depth * 0.35);
      } else {
        ctx.moveTo(a.x + tile * 0.05, a.y - depth * 0.45 + ((h + depth * 0.1) * i) / n);
        ctx.lineTo(a.x + w - tile * 0.05, a.y - depth * 0.45 + ((h + depth * 0.1) * i) / n);
      }
      ctx.stroke();
    }
    const cx = a.x + w / 2;
    const cy = a.y + h / 2;
    if (plant) {
      const sf = stageFloat(plant.growth);
      this.drawPlantSprite(cx, cy - tile * 0.02, tile * 0.85, plant.defId, plant.variantId, sf, plant.seed, 'pot', now);
      // Along the front of the trough, a thin line fills as the plant comes
      // on toward its next stage, so from across the room a bed reads as
      // "getting there" without a number on it. It goes once the plant is grown.
      if (sf < 4) {
        const frac = sf - Math.floor(sf);
        const bx = a.x + tile * 0.09;
        const bw = w - tile * 0.18;
        const by = a.y + h + depth * 0.42;
        const bh = Math.max(2, tile * 0.05);
        ctx.fillStyle = 'rgba(20,12,6,0.45)';
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, bh / 2);
        ctx.fill();
        if (frac > 0.02) {
          ctx.fillStyle = 'rgba(178,214,120,0.9)';
          ctx.beginPath();
          ctx.roundRect(bx, by, bw * frac, bh, bh / 2);
          ctx.fill();
        }
      }
    }
  }

  private drawHouseRug(camera: Camera, piece: PlacedFurniture) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    const fp = footprint(piece.kind, piece.x, piece.y, piece.rot ?? 0);
    const a = camera.worldToScreen(fp.x * TILE_SIZE, fp.y * TILE_SIZE);
    const w = fp.w * tile;
    const h = fp.h * tile;
    ctx.fillStyle = '#c9ae7e';
    ctx.beginPath();
    ctx.roundRect(a.x, a.y, w, h, tile * 0.1);
    ctx.fill();
    ctx.strokeStyle = 'rgba(110,80,44,0.45)';
    ctx.lineWidth = Math.max(1, tile * 0.03);
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      ctx.roundRect(a.x + (i * tile) / 12, a.y + (i * tile) / 12, w - (i * tile) / 6, h - (i * tile) / 6, tile * 0.06);
      ctx.stroke();
    }
  }

  private drawWateringCan(camera: Camera, piece: PlacedFurniture) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    const s = camera.worldToScreen((piece.x + 0.5) * TILE_SIZE, (piece.y + 0.6) * TILE_SIZE);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + tile * 0.06, tile * 0.16, tile * 0.05, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b8903e';
    ctx.fillRect(s.x - tile * 0.12, s.y - tile * 0.2, tile * 0.24, tile * 0.26);
    ctx.strokeStyle = '#b8903e';
    ctx.lineWidth = Math.max(1.5, tile * 0.04);
    ctx.beginPath();
    ctx.moveTo(s.x + tile * 0.1, s.y - tile * 0.05);
    ctx.lineTo(s.x + tile * 0.28, s.y - tile * 0.28);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(s.x - tile * 0.02, s.y - tile * 0.24, tile * 0.1, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(s.x - tile * 0.09, s.y - tile * 0.17, tile * 0.05, tile * 0.18);
  }

  private drawDisplaySlot(camera: Camera, slot: DisplaySlot, plant: OwnedPlant | undefined, now: number, rot = 0) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    const s = camera.worldToScreen((slot.x + 0.5) * TILE_SIZE, (slot.y + 0.5) * TILE_SIZE);
    let potY = s.y;
    let mode: PlantMode = 'pot';
    switch (slot.kind) {
      case 'stand':
      case 'sunroom': {
        // round wooden plant stand
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.ellipse(s.x, s.y + tile * 0.32, tile * 0.28, tile * 0.08, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = slot.kind === 'sunroom' ? '#d8cdb4' : '#7a5636';
        for (const dx of [-0.16, 0.13]) ctx.fillRect(s.x + dx * tile, s.y + tile * 0.06, tile * 0.04, tile * 0.28);
        ctx.fillStyle = slot.kind === 'sunroom' ? '#efe6d0' : '#946a44';
        ctx.beginPath();
        ctx.ellipse(s.x, s.y + tile * 0.06, tile * 0.24, tile * 0.07, 0, 0, Math.PI * 2);
        ctx.fill();
        potY = s.y - tile * 0.2;
        break;
      }
      case 'tiered': {
        ctx.fillStyle = '#2f2f2c';
        const rise = (slot.y % 4) * 0.04;
        ctx.fillRect(s.x - tile * 0.3, s.y + tile * 0.1 - rise * tile, tile * 0.6, tile * 0.05);
        ctx.fillRect(s.x - tile * 0.28, s.y + tile * 0.1 - rise * tile, tile * 0.03, tile * (0.25 + rise));
        ctx.fillRect(s.x + tile * 0.25, s.y + tile * 0.1 - rise * tile, tile * 0.03, tile * (0.25 + rise));
        potY = s.y - tile * 0.16 - rise * tile;
        break;
      }
      case 'pedestal': {
        // a tall wrought-iron pedestal, lifting its plant into the light
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.ellipse(s.x, s.y + tile * 0.32, tile * 0.22, tile * 0.07, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2f2f2c';
        ctx.beginPath();
        ctx.ellipse(s.x, s.y + tile * 0.28, tile * 0.17, tile * 0.05, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(s.x - tile * 0.03, s.y - tile * 0.32, tile * 0.06, tile * 0.6);
        ctx.strokeStyle = '#2f2f2c';
        ctx.lineWidth = Math.max(1, tile * 0.02);
        for (const side of [-1, 1]) {
          // scrolled brackets under the top
          ctx.beginPath();
          ctx.arc(s.x + side * tile * 0.07, s.y - tile * 0.22, tile * 0.06, side > 0 ? Math.PI : 0, side > 0 ? Math.PI * 1.8 : -Math.PI * 0.8, side < 0);
          ctx.stroke();
        }
        ctx.fillStyle = '#3d3c38';
        ctx.beginPath();
        ctx.ellipse(s.x, s.y - tile * 0.33, tile * 0.2, tile * 0.055, 0, 0, Math.PI * 2);
        ctx.fill();
        potY = s.y - tile * 0.58;
        break;
      }
      case 'trellis': {
        // a cedar lattice panel standing on the floor, rising up the wall behind — or turned edge-on, a narrow slat of it
        const half = rot % 2 === 1 ? 0.15 : 0.42;
        const left = s.x - tile * half;
        const right = s.x + tile * half;
        const top = s.y - tile * 1.75;
        const floor = s.y + tile * 0.3;
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.fillRect(left, floor - tile * 0.05, right - left, tile * 0.08);
        ctx.save();
        ctx.beginPath();
        ctx.rect(left, top, right - left, floor - top);
        ctx.clip();
        ctx.strokeStyle = '#a7784a';
        ctx.lineWidth = Math.max(1, tile * 0.03);
        const step = tile * 0.2;
        ctx.beginPath();
        for (let k = -8; k <= 12; k++) {
          const x0 = left + k * step;
          ctx.moveTo(x0, floor);
          ctx.lineTo(x0 + (floor - top), top);
          ctx.moveTo(x0, top);
          ctx.lineTo(x0 + (floor - top), floor);
        }
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#7e5634';
        ctx.fillRect(left - tile * 0.03, top - tile * 0.03, tile * 0.06, floor - top + tile * 0.03);
        ctx.fillRect(right - tile * 0.03, top - tile * 0.03, tile * 0.06, floor - top + tile * 0.03);
        ctx.fillRect(left - tile * 0.03, top - tile * 0.05, right - left + tile * 0.06, tile * 0.06);
        potY = s.y + tile * 0.04;
        if (plant && climbsTrellis(plant.defId)) {
          const rim = potY + tile * 0.02;
          ctx.save();
          ctx.beginPath();
          ctx.rect(s.x - tile * 1.2, top - tile * 0.4, tile * 2.4, rim - top + tile * 0.4);
          ctx.clip();
          if (trailsUpTrellis(PLANTS[plant.defId]?.form ?? '')) {
            // A trailer's hanging strands, mirrored upward about the pot rim and
            // clipped so nothing spills below the pot.
            ctx.translate(0, 2 * rim);
            ctx.scale(1, -1);
            this.drawPlantSprite(s.x, rim, tile * 0.8, plant.defId, plant.variantId, stageFloat(plant.growth), plant.seed, 'hanging', now);
          } else {
            // Any other vine winds its own way up the lattice.
            this.drawPlantSprite(s.x, rim, tile * 0.8, plant.defId, plant.variantId, stageFloat(plant.growth), plant.seed, 'climb', now);
          }
          ctx.restore();
          this.drawPot(s.x, potY, tile, plant.location.kind === 'display' ? plant.location.potId : 'terracotta');
          if (rarityRank(specimenRarity(plant.defId, plant.variantId)) >= 3) this.drawPickupLeaf(s.x, top + tile * 0.4, tile, now, PICKUP_LEAF_RARE, plant.seed);
          return;
        }
        break;
      }
      case 'planter': {
        // A deep glazed floor planter: the plant grows straight in it, bigger than in a pot.
        ctx.fillStyle = 'rgba(0,0,0,0.24)';
        ctx.beginPath();
        ctx.ellipse(s.x, s.y + tile * 0.34, tile * 0.34, tile * 0.09, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2f5f6a';
        ctx.beginPath();
        ctx.moveTo(s.x - tile * 0.32, s.y - tile * 0.12);
        ctx.lineTo(s.x + tile * 0.32, s.y - tile * 0.12);
        ctx.lineTo(s.x + tile * 0.24, s.y + tile * 0.32);
        ctx.lineTo(s.x - tile * 0.24, s.y + tile * 0.32);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(s.x - tile * 0.24, s.y - tile * 0.08, tile * 0.06, tile * 0.34);
        ctx.fillStyle = '#3f7a86';
        ctx.beginPath();
        ctx.ellipse(s.x, s.y - tile * 0.12, tile * 0.33, tile * 0.09, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3d2a1a';
        ctx.beginPath();
        ctx.ellipse(s.x, s.y - tile * 0.11, tile * 0.27, tile * 0.065, 0, 0, Math.PI * 2);
        ctx.fill();
        if (!plant) return;
        this.drawPlantSprite(s.x, s.y - tile * 0.1, tile * 1.18, plant.defId, plant.variantId, stageFloat(plant.growth), plant.seed, 'pot', now);
        if (rarityRank(specimenRarity(plant.defId, plant.variantId)) >= 3) this.drawPickupLeaf(s.x, s.y - tile * 0.8, tile, now, PICKUP_LEAF_RARE, plant.seed);
        return;
      }
      case 'table': {
        // A scrubbed potting table, long side facing us or turned end-on.
        const long = rot % 2 === 0;
        const hw = (long ? 0.65 : 0.28) * tile;
        const hd = (long ? 0.28 : 0.65) * tile;
        const top = s.y + tile * 0.06 - hd * 0.6;
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(s.x - hw, s.y + tile * 0.06 + hd * 0.55, hw * 2, tile * 0.08);
        ctx.fillStyle = '#6b4a2e';
        for (const lx of [-hw + tile * 0.05, hw - tile * 0.1]) ctx.fillRect(s.x + lx, top + hd * 0.9, tile * 0.05, tile * 0.32);
        ctx.fillStyle = '#b89468';
        ctx.fillRect(s.x - hw, top, hw * 2, hd * 1.2);
        ctx.fillStyle = '#9a7650';
        ctx.fillRect(s.x - hw, top + hd * 1.2, hw * 2, tile * 0.07);
        ctx.fillStyle = 'rgba(80,56,30,0.35)';
        ctx.fillRect(s.x - hw * 0.6, top + hd * 0.4, tile * 0.12, tile * 0.05);
        potY = top + hd * 0.35;
        break;
      }
      case 'shelf': {
        ctx.fillStyle = '#6b4a2e';
        ctx.fillRect(s.x - tile * 0.45, s.y + tile * 0.08, tile * 0.9, tile * 0.08);
        ctx.fillStyle = '#4a3220';
        ctx.fillRect(s.x - tile * 0.45, s.y + tile * 0.16, tile * 0.08, tile * 0.14);
        potY = s.y - tile * 0.18;
        break;
      }
      case 'hanging': {
        const sway = Math.sin(now * 0.0012 + slot.x) * tile * 0.02;
        ctx.strokeStyle = 'rgba(60,50,40,0.7)';
        ctx.lineWidth = 1;
        potY = s.y - tile * 0.35;
        ctx.beginPath();
        ctx.moveTo(s.x + sway, s.y - tile * 1.0);
        ctx.lineTo(s.x + sway - tile * 0.14, potY);
        ctx.moveTo(s.x + sway, s.y - tile * 1.0);
        ctx.lineTo(s.x + sway + tile * 0.14, potY);
        ctx.stroke();
        mode = 'hanging';
        if (!plant) {
          ctx.fillStyle = '#5a4030';
          ctx.beginPath();
          ctx.arc(s.x + sway, s.y - tile * 1.0, tile * 0.03, 0, Math.PI * 2);
          ctx.fill();
          return;
        }
        this.drawPot(s.x + sway, potY, tile, plant.location.kind === 'display' ? plant.location.potId : 'terracotta', 0.9);
        this.drawPlantSprite(s.x + sway, potY + tile * 0.02, tile * 0.9, plant.defId, plant.variantId, stageFloat(plant.growth), plant.seed, mode, now);
        return;
      }
    }
    if (!plant) {
      // An empty spot waiting for something special.
      ctx.strokeStyle = 'rgba(240,230,200,0.25)';
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(s.x, potY + tile * 0.12, tile * 0.18, tile * 0.07, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      return;
    }
    const potId = plant.location.kind === 'display' ? plant.location.potId : 'terracotta';
    this.drawPot(s.x, potY, tile, potId);
    this.drawPlantSprite(s.x, potY + tile * 0.02, tile, plant.defId, plant.variantId, stageFloat(plant.growth), plant.seed, mode, now);
    if (rarityRank(specimenRarity(plant.defId, plant.variantId)) >= 3) this.drawPickupLeaf(s.x, potY - tile * 0.5, tile, now, PICKUP_LEAF_RARE, plant.seed);
  }

  /**
   * Junk stacked in the sun room until it's cleared out: a big slatted crate
   * with more piled on top — another crate, a tower of old pots, a slumped
   * sack — different in each corner, so it reads as storage, not furniture.
   */
  private drawCrate(camera: Camera, x: number, y: number) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    const o = camera.worldToScreen(x * TILE_SIZE, y * TILE_SIZE);
    const X = (u: number) => o.x + u * tile;
    const Y = (v: number) => o.y + v * tile;
    const line = Math.max(1, tile * 0.025);

    /** A slatted crate in three-quarter view: its top face, then the front face below it. */
    const crate = (x0: number, x1: number, top: number, face: number, depth: number, wood: string) => {
      ctx.fillStyle = lerpColor(wood, '#e8d6b4', 0.22);
      ctx.fillRect(X(x0), Y(top), (x1 - x0) * tile, depth * tile);
      ctx.fillStyle = wood;
      ctx.fillRect(X(x0), Y(top + depth), (x1 - x0) * tile, face * tile);
      ctx.strokeStyle = 'rgba(40,26,14,0.55)';
      ctx.lineWidth = line;
      ctx.strokeRect(X(x0), Y(top), (x1 - x0) * tile, (depth + face) * tile);
      ctx.beginPath();
      // Slats on the front, boards on the lid.
      for (let k = 1; k < 3; k++) {
        const yy = Y(top + depth + (face * k) / 3);
        ctx.moveTo(X(x0), yy);
        ctx.lineTo(X(x1), yy);
      }
      ctx.moveTo(X(x0), Y(top + depth));
      ctx.lineTo(X(x1), Y(top + depth));
      ctx.moveTo(X((x0 + x1) / 2), Y(top));
      ctx.lineTo(X((x0 + x1) / 2), Y(top + depth));
      ctx.stroke();
      // Corner battens.
      ctx.fillStyle = 'rgba(40,26,14,0.35)';
      ctx.fillRect(X(x0), Y(top + depth), tile * 0.05, face * tile);
      ctx.fillRect(X(x1) - tile * 0.05, Y(top + depth), tile * 0.05, face * tile);
    };

    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(X(0.5), Y(0.9), tile * 0.48, tile * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    // The big crate everything else is piled on.
    crate(0.06, 0.94, 0.3, 0.6, 0.18, '#7c5c3a');

    switch (Math.abs(Math.round(x * 7 + y * 3)) % 4) {
      case 0:
        // A smaller crate on top, pushed to one side.
        crate(0.12, 0.66, -0.12, 0.3, 0.14, '#8b6a44');
        break;
      case 1: {
        // A tower of old terracotta pots, and a trowel.
        for (let k = 0; k < 4; k++) {
          const cy = 0.26 - k * 0.1;
          ctx.fillStyle = k % 2 ? '#b8653e' : '#a85a36';
          ctx.beginPath();
          ctx.moveTo(X(0.3), Y(cy));
          ctx.lineTo(X(0.7), Y(cy));
          ctx.lineTo(X(0.64), Y(cy + 0.12));
          ctx.lineTo(X(0.36), Y(cy + 0.12));
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#cf7a4f';
          ctx.fillRect(X(0.28), Y(cy - 0.02), tile * 0.44, tile * 0.04);
        }
        ctx.strokeStyle = '#6b6e70';
        ctx.lineWidth = Math.max(1, tile * 0.04);
        ctx.beginPath();
        ctx.moveTo(X(0.72), Y(0.38));
        ctx.lineTo(X(0.88), Y(0.3));
        ctx.stroke();
        break;
      }
      case 2: {
        // A slumped sack of old potting mix, and a coil of twine.
        ctx.fillStyle = '#b89a66';
        ctx.beginPath();
        ctx.moveTo(X(0.14), Y(0.36));
        ctx.quadraticCurveTo(X(0.12), Y(-0.02), X(0.36), Y(-0.06));
        ctx.quadraticCurveTo(X(0.52), Y(-0.02), X(0.6), Y(0.1));
        ctx.quadraticCurveTo(X(0.68), Y(0.3), X(0.62), Y(0.36));
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(60,44,20,0.45)';
        ctx.lineWidth = line;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(X(0.3), Y(-0.02));
        ctx.lineTo(X(0.42), Y(-0.1));
        ctx.stroke();
        ctx.strokeStyle = '#c9b48a';
        ctx.lineWidth = Math.max(1, tile * 0.03);
        for (const r of [0.09, 0.06, 0.03]) {
          ctx.beginPath();
          ctx.ellipse(X(0.78), Y(0.3), r * tile, r * tile * 0.6, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        break;
      }
      default:
        // Two more crates, the top one askew, and a rolled-up old rug leaning on the pile.
        crate(0.1, 0.62, -0.08, 0.26, 0.14, '#8b6a44');
        ctx.save();
        ctx.translate(X(0.62), Y(-0.2));
        ctx.rotate(0.12);
        ctx.translate(-X(0.62), -Y(-0.2));
        crate(0.42, 0.84, -0.34, 0.22, 0.12, '#6f5234');
        ctx.restore();
        ctx.fillStyle = '#9a4a3a';
        ctx.fillRect(X(0.8), Y(-0.1), tile * 0.1, tile * 0.95);
        ctx.fillStyle = '#d9b27c';
        ctx.fillRect(X(0.8), Y(0.12), tile * 0.1, tile * 0.04);
        ctx.fillRect(X(0.8), Y(0.5), tile * 0.1, tile * 0.04);
        break;
    }
  }

  private drawGrowLights(camera: Camera, now: number) {
    const { ctx } = this;
    const tile = TILE_SIZE * camera.zoom;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const [lx, ly] of [
      [3, 3],
      [5, 3],
      [12, 4],
      [12, 7],
    ] as const) {
      const s = camera.worldToScreen(lx * TILE_SIZE, ly * TILE_SIZE);
      const flicker = 0.9 + 0.1 * Math.sin(now * 0.003 + lx);
      const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, tile * 2.2);
      g.addColorStop(0, `rgba(255,170,220,${0.12 * flicker})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(s.x - tile * 2.2, s.y - tile * 2.2, tile * 4.4, tile * 4.4);
    }
    ctx.restore();
  }
}
