import type { ZoneId } from '../types';
import type { ObstacleKind } from './Obstacles';
import { DAWN, DUSK, minuteOfDay, daylightFactor } from '../engine/Clock';

/**
 * The valley's standing scenery: trees, shrubs, boulders, wildflowers and
 * reeds, painted leaf by leaf into sprites and then only ever blitted.
 *
 * One light for all of it: the sun is up and to the left, so every crown
 * is lit on that shoulder, falls away to a cool shade under the other, and
 * throws its own outline across the ground down and to the right. How long
 * that shadow is, and how strong, follows the hour (see `sunAt`).
 */

type Ctx = CanvasRenderingContext2D;

function rng(seed: number): () => number {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hsl(h: number, s: number, l: number, a = 1): string {
  return `hsla(${h.toFixed(1)} ${Math.max(0, Math.min(100, s)).toFixed(1)}% ${Math.max(0, Math.min(100, l)).toFixed(1)}% / ${a})`;
}

// ------------------------------------------------------------------ the sun

export interface Sun {
  /** How far a shadow reaches across the ground, per unit of height: right, and down the screen. */
  sx: number;
  sy: number;
  /** Strength of the shadow, 0–1. */
  alpha: number;
}

/** Where the light falls from at this minute: short shadows at noon, long ones toward either end of the day, a faint moon shadow after dark. */
export function sunAt(totalMinutes: number, cloud = 0): Sun {
  const m = minuteOfDay(totalMinutes);
  const day = daylightFactor(totalMinutes);
  // 0 at the middle of the day, 1 at sunrise and sunset.
  const mid = (DAWN + DUSK) / 2;
  const low = Math.min(1, Math.abs(m - mid) / ((DUSK - DAWN) / 2));
  const reach = 0.5 + 0.75 * low * low;
  return { sx: reach, sy: 0.24 + 0.1 * (1 - low), alpha: (0.13 + 0.2 * day) * (1 - cloud * 0.7) };
}

// ------------------------------------------------------------------ foliage

interface Leafage {
  h: number;
  s: number;
  /** Lightness in the shade, and in full sun. */
  dark: number;
  light: number;
  /** Leaf dab, as a fraction of the sprite's unit. */
  leaf: number;
  /** Long narrow dabs (needles, willow) rather than round ones. */
  narrow?: boolean;
}

interface Clump {
  x: number;
  y: number;
  r: number;
}

/**
 * A mass of leaves: each clump is a rounded volume of overlapping dabs,
 * placed from its shadowed underside up to its lit shoulder, so the crown
 * turns in the light instead of sitting flat. Clumps are painted back
 * (top) to front (bottom), each with a dark skirt that parts it from the
 * one behind.
 */
function foliage(g: Ctx, clumps: Clump[], p: Leafage, u: number, rand: () => number) {
  const top = Math.min(...clumps.map((c) => c.y - c.r));
  const bottom = Math.max(...clumps.map((c) => c.y + c.r));
  const left = Math.min(...clumps.map((c) => c.x - c.r));
  const right = Math.max(...clumps.map((c) => c.x + c.r));
  for (const c of [...clumps].sort((a, b) => a.y - b.y)) {
    // How much sun the whole clump gets, by where it sits in the crown.
    const lift = 1 - ((c.y - top) / (bottom - top)) * 0.62 - ((c.x - left) / (right - left)) * 0.3;
    g.fillStyle = hsl(p.h + 14, p.s * 0.9, p.dark * 0.78);
    g.beginPath();
    g.ellipse(c.x + c.r * 0.05, c.y + c.r * 0.1, c.r * 0.98, c.r * 0.9, 0, 0, Math.PI * 2);
    g.fill();
    const area = (c.r / u) * (c.r / u);
    const n = Math.max(26, Math.round((area / (p.leaf * p.leaf)) * 1.5));
    const dabs: { x: number; y: number; k: number }[] = [];
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * 1.04;
      const nx = Math.cos(a) * d;
      const ny = Math.sin(a) * d;
      dabs.push({ x: c.x + nx * c.r, y: c.y + ny * c.r * 0.94, k: 0.5 - nx * 0.3 - ny * 0.52 });
    }
    // Shade first, sun last: the lit leaves lie on top.
    dabs.sort((a, b) => a.k - b.k);
    for (const d of dabs) {
      const k = Math.max(0, Math.min(1, (d.k * 0.72 + lift * 0.42 - 0.08) + (rand() - 0.5) * 0.24));
      // Warm where the sun is, cool in the shade.
      g.fillStyle = hsl(p.h + 16 - k * 30 + (rand() - 0.5) * 6, p.s * (0.86 + k * 0.24), p.dark + (p.light - p.dark) * k * k * (1.4 - k * 0.4));
      const r = p.leaf * u * (0.72 + rand() * 0.6);
      const rot = p.narrow ? Math.PI / 2 + (rand() - 0.5) * 1.1 : rand() * Math.PI;
      g.beginPath();
      g.ellipse(d.x, d.y, p.narrow ? r * 1.7 : r, p.narrow ? r * 0.42 : r * 0.62, rot, 0, Math.PI * 2);
      g.fill();
    }
  }
}

/** A trunk with roots that grip the ground, lit down its left side. */
function trunk(g: Ctx, x: number, base: number, top: number, w: number, bark: [string, string, string], rand: () => number, lean = 0) {
  const h = base - top;
  g.beginPath();
  g.moveTo(x - w * 1.35, base + w * 0.18);
  g.quadraticCurveTo(x - w * 0.55, base - h * 0.08, x - w * 0.48 + lean * 0.4, base - h * 0.4);
  g.lineTo(x - w * 0.36 + lean, top);
  g.lineTo(x + w * 0.36 + lean, top);
  g.lineTo(x + w * 0.5 + lean * 0.4, base - h * 0.4);
  g.quadraticCurveTo(x + w * 0.6, base - h * 0.06, x + w * 1.4, base + w * 0.14);
  g.quadraticCurveTo(x + w * 0.4, base + w * 0.05, x + w * 0.1, base + w * 0.34);
  g.quadraticCurveTo(x - w * 0.4, base + w * 0.05, x - w * 1.35, base + w * 0.18);
  const grad = g.createLinearGradient(x - w * 0.7, 0, x + w * 0.7, 0);
  grad.addColorStop(0, bark[1]);
  grad.addColorStop(0.35, bark[0]);
  grad.addColorStop(1, bark[2]);
  g.fillStyle = grad;
  g.fill();
  g.strokeStyle = bark[2];
  g.lineWidth = Math.max(0.6, w * 0.07);
  g.globalAlpha = 0.6;
  for (let i = 0; i < 5; i++) {
    const bx = x + (rand() - 0.5) * w * 0.7;
    const y0 = base - h * (0.05 + rand() * 0.5);
    g.beginPath();
    g.moveTo(bx, y0);
    g.quadraticCurveTo(bx + (rand() - 0.5) * w * 0.2, y0 - h * 0.12, bx + lean * 0.3, y0 - h * (0.18 + rand() * 0.14));
    g.stroke();
  }
  g.globalAlpha = 1;
}

/** The shade a crown drops on the top of its own trunk. */
function underShade(g: Ctx, x: number, y: number, rx: number, ry: number) {
  const s = g.createRadialGradient(x, y, 0, x, y, rx);
  s.addColorStop(0, 'rgba(12,22,18,0.62)');
  s.addColorStop(1, 'rgba(12,22,18,0)');
  g.save();
  g.globalCompositeOperation = 'source-atop';
  g.translate(0, y * (1 - ry / rx));
  g.scale(1, ry / rx);
  g.fillStyle = s;
  g.fillRect(x - rx, y - rx, rx * 2, rx * 2);
  g.restore();
}

// ------------------------------------------------------------------ species
// Every painter draws with its foot at (0, 0), one unit `u` to the tile.

const BARK: [string, string, string] = ['#6d5139', '#947052', '#33251c'];
const BARK_WET: [string, string, string] = ['#4b4034', '#736450', '#231e1a'];
const BIRCH: [string, string, string] = ['#d9d2c0', '#f3eddc', '#8d8778'];

function oak(g: Ctx, u: number, v: number, rand: () => number) {
  const lean = (rand() - 0.5) * u * 0.1;
  trunk(g, 0, 0, -u * 0.95, u * 0.14, BARK, rand, lean);
  underShade(g, lean, -u * 0.72, u * 0.5, u * 0.34);
  const clumps: Clump[] = [
    { x: lean, y: -u * 1.62, r: u * 0.4 },
    { x: lean - u * 0.4, y: -u * 1.36, r: u * 0.36 },
    { x: lean + u * 0.42, y: -u * 1.34, r: u * 0.36 },
    { x: lean - u * 0.62, y: -u * 1.02, r: u * 0.27 },
    { x: lean + u * 0.63, y: -u * 1.0, r: u * 0.26 },
    { x: lean + u * 0.04, y: -u * 1.12, r: u * 0.42 },
    { x: lean - u * 0.32, y: -u * 0.9, r: u * 0.26 },
    { x: lean + u * 0.34, y: -u * 0.88, r: u * 0.25 },
  ].map((c) => ({ x: c.x + (rand() - 0.5) * u * 0.12, y: c.y + (rand() - 0.5) * u * 0.1, r: c.r * (0.9 + rand() * 0.2) }));
  foliage(g, clumps, { h: 102 + (v % 3) * 7, s: 38, dark: 14, light: 50, leaf: 0.05 }, u, rand);
}

function birch(g: Ctx, u: number, v: number, rand: () => number) {
  const lean = (rand() - 0.5) * u * 0.16;
  trunk(g, 0, 0, -u * 1.5, u * 0.085, BIRCH, rand, lean);
  // The dark lenticels that make a birch a birch.
  g.fillStyle = 'rgba(48,42,36,0.75)';
  for (let i = 0; i < 9; i++) {
    const y = -u * (0.08 + i * 0.09 + rand() * 0.03);
    const side = rand() < 0.5 ? -1 : 1;
    g.beginPath();
    g.ellipse(side * u * 0.022 + lean * (-y / (u * 1.5)), y, u * (0.012 + rand() * 0.02), u * 0.007, 0, 0, Math.PI * 2);
    g.fill();
  }
  underShade(g, lean * 0.6, -u * 0.84, u * 0.34, u * 0.28);
  const clumps: Clump[] = [
    { x: lean, y: -u * 1.86, r: u * 0.24 },
    { x: lean - u * 0.18, y: -u * 1.6, r: u * 0.27 },
    { x: lean + u * 0.2, y: -u * 1.54, r: u * 0.26 },
    { x: lean - u * 0.3, y: -u * 1.26, r: u * 0.24 },
    { x: lean + u * 0.3, y: -u * 1.2, r: u * 0.24 },
    { x: lean, y: -u * 1.28, r: u * 0.27 },
    { x: lean - u * 0.16, y: -u * 0.98, r: u * 0.18 },
  ].map((c) => ({ ...c, x: c.x + (rand() - 0.5) * u * 0.1 }));
  foliage(g, clumps, { h: 84 + (v % 2) * 8, s: 42, dark: 21, light: 60, leaf: 0.038 }, u, rand);
}

/** A tall forest conifer: tiers of drooping boughs, each shading the one below. */
function fir(g: Ctx, u: number, v: number, rand: () => number) {
  trunk(g, 0, 0, -u * 0.7, u * 0.1, BARK_WET, rand);
  const h0 = 162 - (v % 3) * 10;
  const tiers = 7;
  const height = u * 2.15;
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1);
    const y = -u * 0.38 - (height - u * 0.52) * f;
    const half = u * (0.62 * (1 - f) + 0.08) * (0.92 + rand() * 0.14);
    const drop = u * (0.3 - f * 0.12);
    const boughs = Math.max(5, Math.round(15 * (1 - f * 0.6)));
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i <= boughs; i++) {
        const k = (i / boughs) * 2 - 1;
        const x1 = k * half * (0.9 + rand() * 0.18);
        const y1 = y + drop * (0.34 + 0.4 * (1 - k * k)) + (rand() - 0.5) * u * 0.05 - pass * u * 0.045;
        const sun = Math.max(0, 0.5 - k * 0.45) * (pass / 2);
        const l = 10 + f * 5 + pass * 3 + sun * 17;
        g.fillStyle = hsl(h0 - sun * 34, 30 + sun * 8, l);
        const w = u * 0.052 * (1 - f * 0.3);
        g.beginPath();
        g.moveTo(k * half * 0.16 - w, y - drop * 0.5);
        g.quadraticCurveTo(x1 * 0.7 - w, y - drop * 0.12, x1, y1);
        g.quadraticCurveTo(x1 * 0.6 + w, y + drop * 0.2, k * half * 0.16 + w, y - drop * 0.42);
        g.fill();
      }
    }
  }
}

/** The damp forest's old broadleaf: squat, mossed over, hung with beard lichen. */
function mossOak(g: Ctx, u: number, v: number, rand: () => number) {
  const lean = (rand() - 0.5) * u * 0.18;
  trunk(g, 0, 0, -u * 0.9, u * 0.17, BARK_WET, rand, lean);
  // Moss up the shaded side of the trunk and over the roots.
  for (let i = 0; i < 26; i++) {
    const t = rand();
    g.fillStyle = hsl(92 + rand() * 16, 38, 22 + rand() * 16, 0.9);
    g.beginPath();
    g.ellipse((rand() - 0.35) * u * 0.2 * (1.5 - t) + lean * t, -t * t * u * 0.6 + u * 0.02, u * (0.02 + rand() * 0.025), u * 0.018, 0, 0, Math.PI * 2);
    g.fill();
  }
  underShade(g, lean, -u * 0.66, u * 0.55, u * 0.32);
  const clumps: Clump[] = [
    { x: lean - u * 0.06, y: -u * 1.44, r: u * 0.4 },
    { x: lean - u * 0.48, y: -u * 1.18, r: u * 0.34 },
    { x: lean + u * 0.48, y: -u * 1.2, r: u * 0.35 },
    { x: lean + u * 0.06, y: -u * 1.02, r: u * 0.4 },
    { x: lean - u * 0.66, y: -u * 0.86, r: u * 0.22 },
    { x: lean + u * 0.66, y: -u * 0.84, r: u * 0.22 },
    { x: lean - u * 0.3, y: -u * 0.78, r: u * 0.24 },
  ].map((c) => ({ x: c.x + (rand() - 0.5) * u * 0.12, y: c.y + (rand() - 0.5) * u * 0.08, r: c.r * (0.92 + rand() * 0.16) }));
  foliage(g, clumps, { h: 128 + (v % 3) * 8, s: 32, dark: 11, light: 40, leaf: 0.048 }, u, rand);
  g.strokeStyle = 'rgba(168,190,158,0.5)';
  g.lineWidth = Math.max(0.6, u * 0.011);
  g.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const x = lean + (rand() - 0.5) * u * 1.2;
    const y = -u * (0.68 + rand() * 0.14);
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + u * 0.02, y + u * 0.08, x - u * 0.01, y + u * (0.1 + rand() * 0.14));
    g.stroke();
  }
}

/** A shrub, low and broad; in the overgrown clearing it's a bramble in flower or fruit. */
function shrub(g: Ctx, u: number, v: number, rand: () => number, zone: ZoneId) {
  const damp = zone === 'dampForest';
  const clumps: Clump[] = [
    { x: -u * 0.04, y: -u * 0.42, r: u * 0.24 },
    { x: -u * 0.24, y: -u * 0.26, r: u * 0.21 },
    { x: u * 0.23, y: -u * 0.25, r: u * 0.21 },
    { x: u * 0.02, y: -u * 0.18, r: u * 0.23 },
  ].map((c) => ({ x: c.x + (rand() - 0.5) * u * 0.08, y: c.y + (rand() - 0.5) * u * 0.05, r: c.r * (0.9 + rand() * 0.2) }));
  foliage(g, clumps, { h: damp ? 134 : 96 + (v % 3) * 8, s: damp ? 30 : 38, dark: damp ? 13 : 16, light: damp ? 42 : 52, leaf: 0.036 }, u, rand);
  const dress = zone === 'overgrownClearing' || zone === 'meadow' ? v % 3 : damp ? 3 : v % 2 ? 1 : 3;
  if (dress === 3) return;
  for (let i = 0; i < 13; i++) {
    const c = clumps[Math.floor(rand() * clumps.length)];
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand()) * 0.8;
    const x = c.x + Math.cos(a) * c.r * d - u * 0.02;
    const y = c.y + Math.sin(a) * c.r * d - u * 0.02;
    if (dress === 0) {
      // Dog rose: five pale petals about a gold eye.
      g.fillStyle = i % 3 ? '#f1c3cb' : '#fbe6e6';
      for (let k = 0; k < 5; k++) {
        const b = (k / 5) * Math.PI * 2 + i;
        g.beginPath();
        g.arc(x + Math.cos(b) * u * 0.018, y + Math.sin(b) * u * 0.015, u * 0.014, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#e6b84a';
      g.beginPath();
      g.arc(x, y, u * 0.009, 0, Math.PI * 2);
      g.fill();
    } else {
      g.fillStyle = dress === 1 ? '#a8322c' : '#3a2546';
      g.beginPath();
      g.arc(x, y, u * 0.019, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(255,240,230,0.7)';
      g.beginPath();
      g.arc(x - u * 0.006, y - u * 0.007, u * 0.006, 0, Math.PI * 2);
      g.fill();
    }
  }
}

/** A weathered boulder, cut into planes: a pale top, a lit left face, a dark right one, cracks, and lichen where the sun doesn't reach. */
function boulder(g: Ctx, u: number, v: number, rand: () => number) {
  const blocks = v % 3 === 1 ? [{ x: u * 0.2, y: -u * 0.02, s: 0.62 }, { x: -u * 0.1, y: 0, s: 0.92 }] : v % 3 === 2 ? [{ x: -u * 0.22, y: u * 0.01, s: 0.5 }, { x: u * 0.06, y: 0, s: 1 }] : [{ x: 0, y: 0, s: 1.04 }];
  for (const b of blocks) {
    const w = u * 0.36 * b.s;
    const h = u * (0.42 + rand() * 0.1) * b.s;
    const j = () => (rand() - 0.5) * w * 0.22;
    const L = [b.x - w + j() * 0.4, b.y];
    const R = [b.x + w + j() * 0.4, b.y - u * 0.015];
    const F = [b.x + w * 0.12 + j(), b.y + u * 0.06];
    const TL = [b.x - w * 0.66 + j(), b.y - h * 0.72];
    const T = [b.x - w * 0.04 + j(), b.y - h];
    const TR = [b.x + w * 0.62 + j(), b.y - h * 0.74];
    const M = [b.x + w * 0.06 + j() * 0.6, b.y - h * 0.5];
    const poly = (pts: number[][], fill: string | CanvasGradient) => {
      g.beginPath();
      pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
      g.closePath();
      g.fillStyle = fill;
      g.fill();
      g.strokeStyle = fill;
      g.lineWidth = u * 0.02;
      g.lineJoin = 'round';
      g.stroke();
    };
    const face = g.createLinearGradient(0, b.y - h * 0.7, 0, b.y + u * 0.06);
    face.addColorStop(0, '#a89a80');
    face.addColorStop(1, '#75694f');
    const shade = g.createLinearGradient(b.x, 0, b.x + w, 0);
    shade.addColorStop(0, '#75695a');
    shade.addColorStop(1, '#4a443e');
    poly([L, TL, M, F], face);
    poly([F, M, TR, R], shade);
    poly([TL, T, TR, M], '#cabd9e');
    // The edges catch the light.
    g.strokeStyle = 'rgba(248,238,212,0.75)';
    g.lineWidth = Math.max(0.6, u * 0.013);
    g.beginPath();
    g.moveTo(TL[0], TL[1]);
    g.lineTo(M[0], M[1]);
    g.lineTo(TR[0], TR[1]);
    g.stroke();
    // Cracks, and grain in the stone.
    g.save();
    g.globalCompositeOperation = 'source-atop';
    g.strokeStyle = 'rgba(44,36,28,0.5)';
    g.lineWidth = Math.max(0.5, u * 0.009);
    for (let i = 0; i < 3; i++) {
      let x = b.x + (rand() - 0.5) * w * 1.4;
      let y = b.y - h * (0.2 + rand() * 0.6);
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 3; k++) {
        x += (rand() - 0.4) * w * 0.3;
        y += rand() * h * 0.2;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    for (let i = 0; i < 46; i++) {
      g.fillStyle = rand() < 0.5 ? 'rgba(255,246,220,0.16)' : 'rgba(40,32,24,0.16)';
      g.beginPath();
      g.ellipse(b.x + (rand() - 0.5) * w * 2.1, b.y - rand() * h, u * (0.008 + rand() * 0.02), u * 0.008, 0, 0, Math.PI * 2);
      g.fill();
    }
    const lichen = ['rgba(196,178,92,0.8)', 'rgba(150,168,130,0.75)'];
    for (let i = 0; i < 3; i++) {
      const lx = b.x + (rand() - 0.5) * w * 1.3;
      const ly = b.y - h * (0.35 + rand() * 0.55);
      g.fillStyle = lichen[i % 2];
      for (let k = 0; k < 7; k++) {
        g.beginPath();
        g.arc(lx + (rand() - 0.5) * u * 0.1, ly + (rand() - 0.5) * u * 0.06, u * (0.007 + rand() * 0.013), 0, Math.PI * 2);
        g.fill();
      }
    }
    // Ground light dies away at the foot.
    const ao = g.createLinearGradient(0, b.y - h * 0.3, 0, b.y + u * 0.07);
    ao.addColorStop(0, 'rgba(30,24,18,0)');
    ao.addColorStop(1, 'rgba(30,24,18,0.5)');
    g.fillStyle = ao;
    g.fillRect(b.x - w * 1.2, b.y - h * 0.3, w * 2.4, h * 0.3 + u * 0.1);
    g.restore();
  }
  // Grass come up against it.
  grass(g, u, rand, 11, 0.36, 0.13, { h: 74, s: 32, l: 42 });
}

function grass(g: Ctx, u: number, rand: () => number, n: number, spread: number, len: number, c: { h: number; s: number; l: number }) {
  for (let i = 0; i < n; i++) {
    const x = (rand() - 0.5) * 2 * spread * u;
    const y = u * (0.03 + rand() * 0.05);
    const ln = u * len * (0.6 + rand() * 0.8);
    const lean = (rand() - 0.5) * ln * 0.8;
    const w = Math.max(0.5, u * 0.012);
    g.fillStyle = hsl(c.h + rand() * 14, c.s, c.l - 12 + rand() * 20);
    g.beginPath();
    g.moveTo(x - w, y);
    g.quadraticCurveTo(x + lean * 0.3, y - ln * 0.6, x + lean, y - ln);
    g.quadraticCurveTo(x + lean * 0.5 + w, y - ln * 0.5, x + w, y);
    g.fill();
  }
}

/** Wildflowers, growing as they do in drifts of one kind: poppies, oxeye daisies, cornflowers or foxgloves. */
function wildflowers(g: Ctx, u: number, v: number, rand: () => number, zone: ZoneId) {
  const dry = zone === 'rockyClearing';
  grass(g, u, rand, 9, 0.2, 0.2, dry ? { h: 70, s: 30, l: 46 } : { h: 96, s: 40, l: 36 });
  const kind = dry ? 4 + (v % 2) : v % 4;
  const n = kind === 3 ? 3 : 5 + Math.floor(rand() * 3);
  const stems = Array.from({ length: n }, () => ({ x: (rand() - 0.5) * u * 0.42, y: (rand() - 0.5) * u * 0.1, h: u * (0.2 + rand() * 0.2) * (kind === 3 ? 1.75 : dry ? 0.7 : 1), lean: (rand() - 0.5) * u * 0.1 })).sort((a, b) => a.y - b.y);
  for (const s of stems) {
    const hx = s.x + s.lean;
    const hy = s.y - s.h;
    g.strokeStyle = dry ? '#7c8a4a' : '#4d7a34';
    g.lineWidth = Math.max(0.7, u * 0.016);
    g.beginPath();
    g.moveTo(s.x, s.y + u * 0.04);
    g.quadraticCurveTo(s.x + s.lean * 0.2, s.y - s.h * 0.5, hx, hy);
    g.stroke();
    if (kind === 0 || kind === 4) {
      // Poppy: a crumpled cup, dark at the heart.
      const [a, b, c] = kind === 0 ? ['#b8382a', '#dd5a3c', '#f08a5c'] : ['#c98a2a', '#eab33e', '#f8d977'];
      g.fillStyle = a;
      g.beginPath();
      g.ellipse(hx, hy, u * 0.056, u * 0.044, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = b;
      for (const k of [-1, 1]) {
        g.beginPath();
        g.ellipse(hx + k * u * 0.024, hy - u * 0.008, u * 0.034, u * 0.036, k * 0.3, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = c;
      g.beginPath();
      g.ellipse(hx - u * 0.02, hy - u * 0.022, u * 0.022, u * 0.012, -0.4, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#2c1a1c';
      g.beginPath();
      g.arc(hx, hy + u * 0.004, u * 0.012, 0, Math.PI * 2);
      g.fill();
    } else if (kind === 1 || kind === 5) {
      // Oxeye daisy (or thrift, on the rock).
      g.fillStyle = kind === 1 ? '#f8f4e6' : '#d98aa6';
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2 + s.x;
        g.beginPath();
        g.ellipse(hx + Math.cos(a) * u * 0.034, hy + Math.sin(a) * u * 0.024, u * 0.022, u * 0.0095, a, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = kind === 1 ? '#e9b63c' : '#f3c3d2';
      g.beginPath();
      g.ellipse(hx, hy, u * 0.017, u * 0.013, 0, 0, Math.PI * 2);
      g.fill();
    } else if (kind === 2) {
      // Cornflower.
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + s.y;
        g.fillStyle = k % 2 ? '#5674c8' : '#7f9ae4';
        g.beginPath();
        g.ellipse(hx + Math.cos(a) * u * 0.028, hy + Math.sin(a) * u * 0.021, u * 0.021, u * 0.011, a, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#3a3f86';
      g.beginPath();
      g.arc(hx, hy, u * 0.012, 0, Math.PI * 2);
      g.fill();
    } else {
      // Foxglove: bells down a tall spike, smallest at the tip.
      for (let k = 0; k < 9; k++) {
        const t = k / 9;
        const bx = hx - s.lean * t * 0.7 + (k % 2 ? 1 : -1) * u * 0.022 * (0.4 + t);
        const by = hy + s.h * 0.68 * t;
        const r = u * (0.01 + 0.019 * t);
        g.fillStyle = k % 3 === 0 ? '#d99bc4' : '#b9669f';
        g.beginPath();
        g.ellipse(bx, by, r, r * 1.25, (k % 2 ? -1 : 1) * 0.5, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(255,236,246,0.8)';
        g.beginPath();
        g.arc(bx, by + r * 0.7, r * 0.42, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
}

/** A stand of bulrushes at the water's edge. */
function bulrushes(g: Ctx, u: number, _v: number, rand: () => number) {
  for (let i = 0; i < 13; i++) {
    const x = (rand() - 0.5) * u * 0.42;
    const y = u * (0.08 + rand() * 0.1);
    const ln = u * (0.42 + rand() * 0.42);
    const lean = (rand() - 0.5) * u * 0.22;
    const w = u * 0.016;
    g.fillStyle = hsl(92 + rand() * 18, 32, 24 + rand() * 24);
    g.beginPath();
    g.moveTo(x - w, y);
    g.quadraticCurveTo(x + lean * 0.2, y - ln * 0.6, x + lean, y - ln);
    g.quadraticCurveTo(x + lean * 0.3 + w, y - ln * 0.5, x + w, y);
    g.fill();
  }
  for (let i = 0; i < 4; i++) {
    const x = (rand() - 0.5) * u * 0.3;
    const h = u * (0.6 + rand() * 0.24);
    const lean = (rand() - 0.5) * u * 0.08;
    g.strokeStyle = '#66793f';
    g.lineWidth = Math.max(0.8, u * 0.016);
    g.beginPath();
    g.moveTo(x, u * 0.1);
    g.quadraticCurveTo(x, -h * 0.5, x + lean, -h);
    g.stroke();
    const hg = g.createLinearGradient(x + lean - u * 0.03, 0, x + lean + u * 0.03, 0);
    hg.addColorStop(0, '#9a6a42');
    hg.addColorStop(1, '#4d301f');
    g.strokeStyle = hg;
    g.lineCap = 'round';
    g.lineWidth = u * 0.045;
    g.beginPath();
    g.moveTo(x + lean, -h + u * 0.06);
    g.lineTo(x + lean * 0.94, -h + u * 0.2);
    g.stroke();
    g.lineCap = 'butt';
  }
}

// ------------------------------------------------------------------ sprites

/** How much room each kind needs about its foot, in tiles: half-width, above, below. */
const BOX: Record<ObstacleKind, [number, number, number]> = {
  tree: [1.05, 2.45, 0.2],
  bush: [0.55, 0.78, 0.14],
  rock: [0.55, 0.66, 0.16],
  flower: [0.36, 0.78, 0.14],
  reed: [0.42, 1.0, 0.26],
};

export const SCENERY_VARIANTS = 4;

export interface ScenerySprite {
  canvas: HTMLCanvasElement;
  /** The same outline in shadow, small and soft. */
  shade: HTMLCanvasElement;
  /** Size and foot, in tiles. */
  w: number;
  h: number;
  ox: number;
  oy: number;
}

/** Cuts away the empty margins: a wood is hundreds of these a frame, and clear pixels cost as much to lay down as leaves. */
function trim(sprite: ScenerySprite): ScenerySprite {
  const { canvas, shade } = sprite;
  const { width: sw, height: sh } = shade;
  const px = shade.getContext('2d')?.getImageData(0, 0, sw, sh).data;
  if (!px) return sprite;
  let x0 = sw;
  let y0 = sh;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      if (!px[(y * sw + x) * 4 + 3]) continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  if (x1 < 0) return sprite;
  // A clear pixel is kept all round, so the edges stretch softly.
  x0 = Math.max(0, x0 - 1);
  y0 = Math.max(0, y0 - 1);
  x1 = Math.min(sw, x1 + 2);
  y1 = Math.min(sh, y1 + 2);
  const crop = (from: HTMLCanvasElement) => {
    const kx = from.width / sw;
    const ky = from.height / sh;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round((x1 - x0) * kx));
    c.height = Math.max(1, Math.round((y1 - y0) * ky));
    c.getContext('2d')?.drawImage(from, x0 * kx, y0 * ky, (x1 - x0) * kx, (y1 - y0) * ky, 0, 0, c.width, c.height);
    return c;
  };
  return {
    canvas: crop(canvas),
    shade: crop(shade),
    w: (sprite.w * (x1 - x0)) / sw,
    h: (sprite.h * (y1 - y0)) / sh,
    ox: sprite.ox - (sprite.w * x0) / sw,
    oy: sprite.oy - (sprite.h * y0) / sh,
  };
}

function paint(kind: ObstacleKind, zone: ZoneId, variant: number, u: number): ScenerySprite | null {
  if (typeof document === 'undefined') return null;
  const [half, up, down] = BOX[kind];
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(half * 2 * u);
  canvas.height = Math.ceil((up + down) * u);
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.translate(half * u, up * u);
  const rand = rng(variant * 97 + kind.length * 13 + zone.length * 7 + 5);
  if (kind === 'tree') {
    if (zone === 'dampForest') (variant % 2 ? fir : mossOak)(g, u, variant, rand);
    else (variant === 2 ? birch : oak)(g, u, variant, rand);
  } else if (kind === 'bush') shrub(g, u, variant, rand, zone);
  else if (kind === 'rock') boulder(g, u, variant, rand);
  else if (kind === 'flower') wildflowers(g, u, variant, rand, zone);
  else bulrushes(g, u, variant, rand);

  // A sixth the size, so stretching it back out softens it like a real shadow edge.
  const shade = document.createElement('canvas');
  shade.width = Math.max(4, Math.ceil(canvas.width / 6));
  shade.height = Math.max(4, Math.ceil(canvas.height / 6));
  const s = shade.getContext('2d', { willReadFrequently: true });
  if (!s) return null;
  s.imageSmoothingQuality = 'high';
  s.drawImage(canvas, 0, 0, shade.width, shade.height);
  s.globalCompositeOperation = 'source-in';
  s.fillStyle = '#0d2222';
  s.fillRect(0, 0, shade.width, shade.height);
  return trim({ canvas, shade, w: half * 2, h: up + down, ox: half, oy: up });
}

/**
 * The painted scenery, kept by look. Sprites are made at a few sizes and
 * scaled between them, so pinching the view doesn't repaint the forest;
 * when a sharper size is wanted, the one in hand is used until its turn
 * comes (a couple a frame).
 */
export class SceneryBank {
  private sprites = new Map<string, { u: number; sprite: ScenerySprite }>();
  private budget = 0;

  beginFrame() {
    this.budget = 2;
  }

  /** `px` is device pixels to the tile. */
  get(kind: ObstacleKind, zone: ZoneId, variant: number, px: number): ScenerySprite | null {
    const u = Math.max(32, Math.min(192, Math.ceil(px / 32) * 32));
    const key = `${kind}|${zone}|${variant}`;
    const hit = this.sprites.get(key);
    // Drawn a size too large is fine; only too small is worth repainting for.
    if (hit && (hit.u >= u || this.budget <= 0)) return hit.sprite;
    this.budget--;
    const sprite = paint(kind, zone, variant, u);
    if (sprite) this.sprites.set(key, { u, sprite });
    return sprite;
  }

  /** Paints what the valley opens on ahead of time, one sprite to an idle moment, so stepping outside never stutters. */
  warm(px: number) {
    const jobs: [ObstacleKind, ZoneId][] = [
      ['bush', 'meadow'],
      ['flower', 'meadow'],
      ['tree', 'woodland'],
      ['tree', 'dampForest'],
      ['rock', 'rockyClearing'],
      ['flower', 'rockyClearing'],
      ['bush', 'overgrownClearing'],
      ['flower', 'overgrownClearing'],
      ['bush', 'woodland'],
      ['bush', 'dampForest'],
      ['reed', 'creek'],
    ];
    const list = jobs.flatMap(([k, z]) => Array.from({ length: SCENERY_VARIANTS }, (_, v) => [k, z, v] as const));
    const step = () => {
      const next = list.shift();
      if (!next) return;
      this.budget = 1;
      this.get(next[0], next[1], next[2], px);
      setTimeout(step, 24);
    };
    if (typeof document !== 'undefined') setTimeout(step, 200);
  }
}

/** Lays a sprite's outline along the ground from its foot at (x, y), away from the sun. `tile` is CSS px. */
export function castShadow(ctx: Ctx, sprite: ScenerySprite, x: number, y: number, tile: number, sun: Sun, flip: boolean, scale = 1) {
  const t = tile * scale;
  ctx.save();
  // Heights run off to the right and a little down the screen; widths stay as they are.
  ctx.transform(flip ? -1 : 1, 0, -sun.sx, -sun.sy, x, y);
  ctx.globalAlpha = sun.alpha;
  ctx.drawImage(sprite.shade, -sprite.ox * t, -sprite.oy * t, sprite.w * t, sprite.h * t);
  ctx.restore();
}
