/**
 * The valley at dusk, behind the title: the last light along the ridge,
 * the glasshouse lit on its hill with the house beside it, the fox watching
 * it from the near slope, and foxtail grass close enough to touch. Painted
 * once to fit the screen (and again if the screen changes shape); only the
 * grass in front moves, and that is a CSS sway.
 */

type Ctx = CanvasRenderingContext2D;

function hash(n: number): number {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/** A rolling line of hills: smooth, never repeating within a screen. */
function rolling(x: number, seed: number): number {
  return Math.sin(x * 0.0061 + seed) * 0.5 + Math.sin(x * 0.0137 + seed * 2.3) * 0.28 + Math.sin(x * 0.0291 + seed * 4.1) * 0.12;
}

interface Frame {
  w: number;
  h: number;
  /** Where the hills begin, down from the top. */
  horizon: number;
  /** Size of things: 1 on a phone held upright. */
  s: number;
}

function paintSky(g: Ctx, f: Frame) {
  const sky = g.createLinearGradient(0, 0, 0, f.horizon + 40 * f.s);
  sky.addColorStop(0, '#0a1c22');
  sky.addColorStop(0.42, '#12343a');
  sky.addColorStop(0.7, '#2a5550');
  sky.addColorStop(0.86, '#7c8260');
  sky.addColorStop(0.96, '#d79c5f');
  sky.addColorStop(1, '#efb873');
  g.fillStyle = sky;
  g.fillRect(0, 0, f.w, f.h);
  // Long thin clouds, lit from underneath.
  for (let i = 0; i < 6 + f.w / 90; i++) {
    const y = f.horizon - f.s * (10 + hash(i) * 92);
    const low = 1 - (f.horizon - y) / (110 * f.s);
    const x = hash(i + 30) * f.w * 1.2 - f.w * 0.1;
    const len = f.s * (50 + hash(i + 60) * 110);
    const c = g.createLinearGradient(x - len, 0, x + len, 0);
    const tone = low > 0.45 ? '255,190,122' : '150,160,136';
    c.addColorStop(0, `rgba(${tone},0)`);
    c.addColorStop(0.5, `rgba(${tone},${0.04 + low * 0.3})`);
    c.addColorStop(1, `rgba(${tone},0)`);
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(x, y, len, f.s * (1.4 + hash(i + 90) * 3.4), 0, 0, Math.PI * 2);
    g.fill();
  }
}

function ridgeLine(f: Frame, base: number, tall: number, seed: number): (x: number) => number {
  // Measured from the middle, so a wide screen shows more valley rather than a different one.
  return (x) => base - rolling((x - f.w / 2) / f.s, seed) * tall * f.s;
}

function paintHill(g: Ctx, f: Frame, at: (x: number) => number, top: string, bottom: string, depth: number, rim: string) {
  const line = () => {
    g.beginPath();
    g.moveTo(-10, at(-10));
    for (let x = 0; x <= f.w + 10; x += 6) g.lineTo(x, at(x));
  };
  let hi = f.h;
  for (let x = 0; x <= f.w; x += 20) hi = Math.min(hi, at(x));
  const c = g.createLinearGradient(0, hi, 0, hi + depth);
  c.addColorStop(0, top);
  c.addColorStop(1, bottom);
  line();
  g.lineTo(f.w + 10, f.h);
  g.lineTo(-10, f.h);
  g.closePath();
  g.fillStyle = c;
  g.fill();
  line();
  g.strokeStyle = rim;
  g.lineWidth = 1.2 * f.s;
  g.stroke();
}

function mist(g: Ctx, f: Frame, y: number, tall: number, colour: string, a: number) {
  const m = g.createLinearGradient(0, y - tall, 0, y + tall);
  m.addColorStop(0, `rgba(${colour},0)`);
  m.addColorStop(0.55, `rgba(${colour},${a})`);
  m.addColorStop(1, `rgba(${colour},0)`);
  g.fillStyle = m;
  g.fillRect(0, y - tall, f.w, tall * 2);
}

function fir(g: Ctx, x: number, base: number, tall: number, colour: string, rim: string, seed: number) {
  const half = tall * (0.19 + hash(seed) * 0.05);
  const tiers = 8;
  g.fillStyle = colour;
  g.fillRect(x - tall * 0.018, base - tall * 0.12, tall * 0.036, tall * 0.14);
  g.beginPath();
  g.moveTo(x, base - tall);
  const side = (dir: number) => {
    const pts: [number, number][] = [];
    for (let i = 1; i <= tiers; i++) {
      const k = i / tiers;
      const y = base - tall + tall * 0.92 * k;
      const reach = half * Math.pow(k, 0.82) * (0.86 + hash(seed + i * 3 + dir) * 0.26);
      pts.push([x + dir * reach, y + tall * 0.02], [x + dir * reach * 0.46, y - tall * 0.012]);
    }
    return pts;
  };
  for (const [px, py] of side(-1)) g.lineTo(px, py);
  for (const [px, py] of side(1).reverse()) g.lineTo(px, py);
  g.closePath();
  g.fill();
  g.strokeStyle = rim;
  g.lineWidth = Math.max(0.6, tall * 0.012);
  g.beginPath();
  g.moveTo(x, base - tall);
  for (const [px, py] of side(-1).slice(0, 9)) g.lineTo(px, py);
  g.stroke();
}

function roundTree(g: Ctx, x: number, base: number, tall: number, seed: number) {
  g.fillStyle = '#0f2a26';
  g.fillRect(x - tall * 0.035, base - tall * 0.4, tall * 0.07, tall * 0.42);
  for (let i = 0; i < 90; i++) {
    const a = hash(seed + i) * Math.PI * 2;
    const d = Math.sqrt(hash(seed + i + 200));
    const px = x + Math.cos(a) * d * tall * 0.36;
    const py = base - tall * 0.62 + Math.sin(a) * d * tall * 0.34;
    const lit = Math.max(0, -Math.cos(a) * 0.5 - Math.sin(a) * 0.5) * d;
    g.fillStyle = `rgb(${15 + lit * 58},${42 + lit * 48},${38 + lit * 14})`;
    g.beginPath();
    g.arc(px, py, tall * (0.06 + hash(seed + i + 400) * 0.05), 0, Math.PI * 2);
    g.fill();
  }
}

/** The glasshouse on its hill, the house at its shoulder, lamps lit in both. `x`,`y` is the middle of its foot. */
function paintHomestead(g: Ctx, x: number, y: number, u: number) {
  const halo = g.createRadialGradient(x, y - u * 0.5, 0, x, y - u * 0.5, u * 2.6);
  halo.addColorStop(0, 'rgba(255,196,110,0.5)');
  halo.addColorStop(0.4, 'rgba(255,176,90,0.17)');
  halo.addColorStop(1, 'rgba(255,170,84,0)');
  g.fillStyle = halo;
  g.fillRect(x - u * 2.6, y - u * 3.1, u * 5.2, u * 5.2);

  // The house, behind and to the right.
  const hx = x + u * 0.62;
  const hw = u * 0.78;
  const hTop = y - u * 0.66;
  g.fillStyle = '#23423d';
  g.fillRect(hx, hTop, hw, u * 0.68);
  g.strokeStyle = 'rgba(8,24,22,0.4)';
  g.lineWidth = u * 0.008;
  for (let i = 1; i < 8; i++) {
    g.beginPath();
    g.moveTo(hx, hTop + (i / 8) * u * 0.66);
    g.lineTo(hx + hw, hTop + (i / 8) * u * 0.66);
    g.stroke();
  }
  g.fillStyle = '#1a302f';
  g.fillRect(hx + hw * 0.66, hTop - u * 0.56, u * 0.12, u * 0.5);
  g.beginPath();
  g.moveTo(hx - u * 0.08, hTop + u * 0.03);
  g.lineTo(hx + hw * 0.5, hTop - u * 0.42);
  g.lineTo(hx + hw + u * 0.08, hTop + u * 0.03);
  g.closePath();
  g.fillStyle = '#142827';
  g.fill();
  g.strokeStyle = 'rgba(240,190,130,0.5)';
  g.lineWidth = u * 0.014;
  g.beginPath();
  g.moveTo(hx - u * 0.08, hTop + u * 0.03);
  g.lineTo(hx + hw * 0.5, hTop - u * 0.42);
  g.stroke();
  for (const wx of [0.18, 0.6]) {
    g.fillStyle = '#ffd188';
    g.fillRect(hx + hw * wx, hTop + u * 0.18, u * 0.16, u * 0.2);
    g.strokeStyle = '#1a302f';
    g.lineWidth = u * 0.018;
    g.strokeRect(hx + hw * wx, hTop + u * 0.18, u * 0.16, u * 0.2);
    g.beginPath();
    g.moveTo(hx + hw * wx + u * 0.08, hTop + u * 0.18);
    g.lineTo(hx + hw * wx + u * 0.08, hTop + u * 0.38);
    g.stroke();
  }
  // Smoke, leaning with the evening.
  for (let i = 0; i < 12; i++) {
    const k = i / 12;
    g.fillStyle = `rgba(226,206,178,${0.16 * (1 - k)})`;
    g.beginPath();
    g.arc(hx + hw * 0.66 + u * (0.06 + k * k * 0.6 + Math.sin(i) * 0.02), hTop - u * (0.6 + k * 0.95), u * (0.045 + k * 0.13), 0, Math.PI * 2);
    g.fill();
  }

  // The glasshouse: a long glazed front under a pitched glass roof.
  const w = u * 1.5;
  const left = x - w * 0.6;
  const wallTop = y - u * 0.52;
  const ridge = y - u * 0.98;
  const roof = g.createLinearGradient(0, ridge, 0, wallTop);
  roof.addColorStop(0, '#5d7a68');
  roof.addColorStop(1, '#e9b569');
  const roofShape = () => {
    g.beginPath();
    g.moveTo(left - u * 0.05, wallTop);
    g.lineTo(left + u * 0.16, ridge);
    g.lineTo(left + w - u * 0.16, ridge);
    g.lineTo(left + w + u * 0.05, wallTop);
    g.closePath();
  };
  roofShape();
  g.fillStyle = roof;
  g.fill();
  const glass = g.createLinearGradient(0, wallTop, 0, y);
  glass.addColorStop(0, '#ffe2a0');
  glass.addColorStop(0.5, '#fcc06a');
  glass.addColorStop(1, '#cf7f3a');
  g.fillStyle = glass;
  g.fillRect(left, wallTop, w, y - wallTop);
  // Everything growing inside, dark against the lamps.
  g.save();
  g.beginPath();
  g.rect(left, ridge + u * 0.1, w, y - ridge);
  g.clip();
  g.lineCap = 'round';
  for (let i = 0; i < 17; i++) {
    const px = left + ((i + 0.5) / 17) * w + (hash(i) - 0.5) * u * 0.05;
    const tall = u * (0.16 + hash(i + 9) * 0.36);
    g.strokeStyle = g.fillStyle = i % 3 ? 'rgba(62,64,28,0.85)' : 'rgba(104,82,32,0.6)';
    const n = 7;
    for (let k = 0; k < n; k++) {
      const a = -Math.PI / 2 + (k / (n - 1) - 0.5) * 2.3;
      g.lineWidth = u * 0.017;
      g.beginPath();
      g.moveTo(px, y - u * 0.06);
      g.quadraticCurveTo(px + Math.cos(a) * tall * 0.4, y - u * 0.06 + Math.sin(a) * tall * 1.05, px + Math.cos(a) * tall * 0.86, y - u * 0.06 + Math.sin(a) * tall * 0.86);
      g.stroke();
    }
  }
  for (let i = 0; i < 6; i++) {
    // Hanging baskets trailing from the ridge.
    const px = left + ((i + 0.5) / 6) * w;
    g.strokeStyle = 'rgba(70,62,28,0.8)';
    g.lineWidth = u * 0.01;
    g.beginPath();
    g.moveTo(px, wallTop);
    g.lineTo(px, wallTop + u * 0.1);
    g.stroke();
    g.fillStyle = 'rgba(66,60,26,0.85)';
    g.beginPath();
    g.arc(px, wallTop + u * 0.12, u * 0.035, 0, Math.PI * 2);
    g.fill();
    for (let k = -1; k <= 1; k++) {
      g.beginPath();
      g.moveTo(px + k * u * 0.025, wallTop + u * 0.12);
      g.lineTo(px + k * u * 0.04, wallTop + u * (0.18 + hash(i * 3 + k) * 0.08));
      g.stroke();
    }
  }
  g.restore();
  // Glazing bars, footing, door.
  g.strokeStyle = '#2b4a40';
  g.lineWidth = u * 0.018;
  for (let i = 0; i <= 10; i++) {
    const k = i / 10;
    const bx = left + k * w;
    g.beginPath();
    g.moveTo(left + u * 0.16 + k * (w - u * 0.32), ridge);
    g.lineTo(left - u * 0.05 + k * (w + u * 0.1), wallTop);
    g.moveTo(bx, wallTop);
    g.lineTo(bx, y);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(left, wallTop + u * 0.17);
  g.lineTo(left + w, wallTop + u * 0.17);
  g.stroke();
  g.lineWidth = u * 0.032;
  g.beginPath();
  g.moveTo(left - u * 0.06, wallTop);
  g.lineTo(left + w + u * 0.06, wallTop);
  g.stroke();
  roofShape();
  g.strokeStyle = 'rgba(250,214,156,0.75)';
  g.lineWidth = u * 0.012;
  g.stroke();
  g.fillStyle = '#4b3529';
  g.fillRect(left - u * 0.02, y - u * 0.08, w + u * 0.04, u * 0.1);
  g.fillStyle = '#2b4a40';
  g.fillRect(x - u * 0.13, y - u * 0.4, u * 0.26, u * 0.42);
  g.fillStyle = '#ffe9b4';
  g.fillRect(x - u * 0.09, y - u * 0.36, u * 0.08, u * 0.22);
  g.fillRect(x + u * 0.01, y - u * 0.36, u * 0.08, u * 0.22);
  // What the door lets out over the grass.
  const spill = g.createRadialGradient(x, y + u * 0.08, 0, x, y + u * 0.08, u * 0.9);
  spill.addColorStop(0, 'rgba(255,206,126,0.55)');
  spill.addColorStop(1, 'rgba(255,190,100,0)');
  g.save();
  g.translate(0, y * 0.72);
  g.scale(1, 0.28);
  g.translate(0, u * 0.1);
  g.fillStyle = spill;
  g.fillRect(x - u, y - u, u * 2, u * 2.2);
  g.restore();
}

/** The fox, sat with its back half to us and its brush curled round, looking at the lights. `h` is how tall it sits. */
function paintFox(g: Ctx, x: number, y: number, h: number) {
  g.save();
  g.translate(x, y);
  g.scale(h / 100, h / 100);
  const coat = g.createLinearGradient(-26, -60, 34, -20);
  coat.addColorStop(0, '#e98a45');
  coat.addColorStop(0.42, '#bf5c29');
  coat.addColorStop(1, '#6d2f1b');
  g.fillStyle = 'rgba(4,16,14,0.5)';
  g.beginPath();
  g.ellipse(10, 1, 46, 6, 0, 0, Math.PI * 2);
  g.fill();
  // Brush.
  g.beginPath();
  g.moveTo(16, -6);
  g.bezierCurveTo(40, 4, 62, -4, 60, -26);
  g.bezierCurveTo(59, -36, 52, -42, 46, -44);
  g.bezierCurveTo(50, -34, 44, -24, 30, -24);
  g.closePath();
  g.fillStyle = coat;
  g.fill();
  g.beginPath();
  g.moveTo(46, -44);
  g.bezierCurveTo(56, -40, 60, -32, 60, -25);
  g.bezierCurveTo(56, -30, 51, -31, 48.5, -32);
  g.closePath();
  g.fillStyle = '#f0ddba';
  g.fill();
  // Body and chest.
  g.beginPath();
  g.moveTo(-13, 0);
  g.bezierCurveTo(-15, -20, -17, -36, -11, -54);
  g.bezierCurveTo(-4, -62, 8, -60, 13, -50);
  g.bezierCurveTo(24, -38, 32, -18, 27, -2);
  g.quadraticCurveTo(16, 3, -13, 0);
  g.fillStyle = coat;
  g.fill();
  g.beginPath();
  g.moveTo(-14, -48);
  g.bezierCurveTo(-19, -34, -15, -20, -10, -14);
  g.bezierCurveTo(-7, -26, -6, -38, -8, -52);
  g.closePath();
  g.fillStyle = '#f2dfbd';
  g.fill();
  // Haunch and front legs.
  g.beginPath();
  g.ellipse(15, -13, 13, 14, -0.3, 0, Math.PI * 2);
  g.fillStyle = 'rgba(94,38,20,0.4)';
  g.fill();
  g.fillStyle = '#2a1812';
  g.beginPath();
  g.moveTo(-14, -16);
  g.lineTo(-7, -16);
  g.lineTo(-6, 0);
  g.lineTo(-18, 0);
  g.quadraticCurveTo(-17, -4, -13, -4);
  g.closePath();
  g.fill();
  // Head, turned to the left, nose to the light.
  g.beginPath();
  g.moveTo(-10, -52);
  g.bezierCurveTo(-18, -52, -24, -57, -36, -60);
  g.quadraticCurveTo(-37, -63, -33, -64);
  g.bezierCurveTo(-27, -67, -24, -74, -17, -78);
  g.lineTo(-16, -94);
  g.lineTo(-5, -80);
  g.lineTo(5, -92);
  g.bezierCurveTo(8, -82, 9, -74, 11, -66);
  g.bezierCurveTo(13, -56, 4, -48, -10, -52);
  g.closePath();
  g.fillStyle = coat;
  g.fill();
  g.beginPath();
  g.moveTo(-36, -60);
  g.bezierCurveTo(-26, -59, -20, -62, -12, -62);
  g.bezierCurveTo(-6, -58, -6, -53, -10, -52);
  g.bezierCurveTo(-18, -52, -24, -57, -36, -60);
  g.fillStyle = '#f4e3c4';
  g.fill();
  g.fillStyle = '#2a1812';
  g.beginPath();
  g.arc(-35.5, -62, 2.1, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.ellipse(-19.5, -68, 1.9, 2.3, 0.2, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(5, -92);
  g.lineTo(1, -83);
  g.lineTo(6.5, -82);
  g.closePath();
  g.moveTo(-16, -94);
  g.lineTo(-15.4, -86);
  g.lineTo(-11, -87.5);
  g.closePath();
  g.fill();
  // The last of the light down the side of it.
  g.strokeStyle = 'rgba(255,214,150,0.85)';
  g.lineWidth = 1.5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-33, -64);
  g.bezierCurveTo(-27, -67, -24, -74, -17, -78);
  g.lineTo(-16, -94);
  g.moveTo(-5, -80);
  g.lineTo(5, -92);
  g.stroke();
  g.restore();
}

/** One stem of foxtail: a bowed stalk, a bristling head, and a leaf or two. */
function foxtail(g: Ctx, x: number, base: number, tall: number, lean: number, seed: number, near: number) {
  const tipX = x + lean * tall;
  const midX = x + lean * tall * 0.18;
  const headFrom = 0.68 + hash(seed) * 0.05;
  const at = (t: number): [number, number] => {
    const a = 1 - t;
    return [a * a * x + 2 * a * t * midX + t * t * tipX, a * a * base + 2 * a * t * (base - tall * 0.72) + t * t * (base - tall * (1 - Math.abs(lean) * 0.24))];
  };
  const dark = `rgb(${Math.round(12 + near * 6)},${Math.round(36 + near * 8)},${Math.round(32 + near * 4)})`;
  g.strokeStyle = dark;
  g.lineCap = 'round';
  g.lineWidth = Math.max(1, tall * 0.011);
  g.beginPath();
  g.moveTo(x, base);
  for (let i = 1; i <= 16; i++) g.lineTo(...at((i / 16) * 0.98));
  g.stroke();
  // Leaves.
  g.fillStyle = dark;
  for (let i = 0; i < 2; i++) {
    const t = 0.16 + i * 0.2;
    const [lx, ly] = at(t);
    const dir = (i + Math.floor(hash(seed + 5) * 2)) % 2 ? 1 : -1;
    const len = tall * (0.3 + hash(seed + i + 7) * 0.16);
    g.beginPath();
    g.moveTo(lx, ly);
    g.quadraticCurveTo(lx + dir * len * 0.36, ly - len * 0.8, lx + dir * len, ly - len * 0.52);
    g.quadraticCurveTo(lx + dir * len * 0.4, ly - len * 0.56, lx, ly + tall * 0.03);
    g.fill();
  }
  // The head: grains packed along it, then bristles, the ones toward the sunset lit.
  const n = 54;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      const [hx, hy] = at(headFrom + (1 - headFrom) * k);
      const [ax, ay] = at(Math.min(1, headFrom + (1 - headFrom) * k + 0.01));
      const dir = Math.atan2(ay - hy || -1, ax - hx);
      const fat = Math.sin(Math.PI * Math.min(1, 0.12 + k * 0.86)) * tall * 0.032;
      for (const side of [-1, 1]) {
        const a = dir + side * (0.62 + hash(seed + i * 2 + side) * 0.3);
        const px = hx + Math.cos(dir + (side * Math.PI) / 2) * fat * 0.55;
        const py = hy + Math.sin(dir + (side * Math.PI) / 2) * fat * 0.55;
        if (pass === 0) {
          g.fillStyle = side < 0 ? '#94723f' : '#66583a';
          g.beginPath();
          g.ellipse(px, py, fat * 0.62, fat * 0.34, a, 0, Math.PI * 2);
          g.fill();
        } else {
          const len = fat * (1.5 + hash(seed + i * 5 + side) * 1.2) + tall * 0.012;
          g.strokeStyle = side < 0 ? 'rgba(250,206,136,0.62)' : 'rgba(206,176,114,0.46)';
          g.lineWidth = Math.max(0.5, tall * 0.0028);
          g.beginPath();
          g.moveTo(px, py);
          g.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len);
          g.stroke();
        }
      }
    }
  }
}

/** Where the fox sits: right of the middle, and clear of the grass. */
function foxAt(f: Frame): number {
  return f.w / 2 + Math.min(f.w * 0.21, 270 * f.s);
}

function paintValley(g: Ctx, f: Frame) {
  const { w, h, horizon: y, s } = f;
  const band = h - y;
  paintSky(g, f);
  const far = ridgeLine(f, y + band * 0.05, 20, 1.2);
  const far2 = ridgeLine(f, y + band * 0.15, 16, 4.4);
  const mid = ridgeLine(f, y + band * 0.34, 12, 2.6);
  const near = ridgeLine(f, y + band * 0.66, 11, 5.6);
  paintHill(g, f, far, '#7d8568', '#4a6a5c', band * 0.3, 'rgba(255,214,150,0.35)');
  mist(g, f, y + band * 0.13, band * 0.12, '244,190,126', 0.36);
  paintHill(g, f, far2, '#3f6556', '#2a4f47', band * 0.3, 'rgba(255,206,140,0.3)');
  for (let i = 0; i < Math.ceil(w / (9 * s)); i++) {
    const x = (i + hash(i + 3)) * 9 * s;
    if (hash(i + 77) > 0.66) continue;
    fir(g, x, far2(x) + 3 * s, s * (17 + hash(i + 11) * 17), '#2c5046', 'rgba(255,206,140,0.22)', i);
  }
  mist(g, f, y + band * 0.3, band * 0.13, '196,170,120', 0.28);
  paintHill(g, f, mid, '#234a3e', '#143029', band * 0.42, 'rgba(255,204,136,0.3)');

  // The glasshouse sits left of the middle where there's room, and the fox right of it.
  const spread = Math.min(w * 0.2, 250 * s);
  const homeX = w / 2 - spread * 0.62;
  const homeY = mid(homeX) + 9 * s;
  for (const [dx, tall, kind] of [
    [-132, 62, 0],
    [-108, 88, 0],
    [-86, 56, 0],
    [106, 92, 0],
    [128, 66, 0],
    [214, 58, 1],
    [262, 78, 0],
    [288, 60, 0],
    [-212, 60, 1],
    [-262, 84, 0],
    [-290, 60, 0],
    [-420, 66, 1],
    [-470, 82, 0],
    [430, 88, 0],
    [462, 64, 0],
    [560, 62, 1],
    [-600, 86, 0],
    [690, 80, 0],
  ] as const) {
    const x = homeX + dx * s;
    if (x < -40 * s || x > w + 40 * s) continue;
    if (kind) roundTree(g, x, mid(x) + 5 * s, tall * s, dx);
    else fir(g, x, mid(x) + 5 * s, tall * s, '#153730', 'rgba(255,204,136,0.4)', dx);
  }
  paintHomestead(g, homeX, homeY, 74 * s);
  // A path down from the door, lost behind the near slope.
  g.lineCap = 'round';
  for (let i = 0; i < 13; i++) {
    const k = i / 12;
    const px = homeX + Math.sin(k * 3.3) * 16 * s + k * 34 * s;
    const py = homeY + 5 * s + k * (near(px) - homeY);
    g.fillStyle = `rgba(232,196,132,${0.5 - k * 0.34})`;
    g.beginPath();
    g.ellipse(px, py, s * (3.4 + k * 3.6), s * (1.2 + k * 1.2), 0, 0, Math.PI * 2);
    g.fill();
  }
  mist(g, f, y + band * 0.62, band * 0.1, '120,156,130', 0.16);
  paintHill(g, f, near, '#163a30', '#0a201c', band * 0.3, 'rgba(255,204,136,0.24)');
  // Grass along the near crest.
  for (let i = 0; i < w / (2.4 * s); i++) {
    const x = (i + hash(i + 500)) * 2.4 * s;
    const t = s * (3 + hash(i + 700) * 8);
    g.strokeStyle = hash(i + 900) > 0.7 ? 'rgba(210,176,108,0.4)' : '#17392f';
    g.lineWidth = s;
    g.beginPath();
    g.moveTo(x, near(x) + 2 * s);
    g.quadraticCurveTo(x, near(x) - t * 0.6, x + (hash(i + 800) - 0.3) * t * 0.7, near(x) - t);
    g.stroke();
  }
  const foxX = foxAt(f);
  paintFox(g, foxX, near(foxX) + 5 * s, 66 * s);
}

/** The grass in front, thickest at the sides and parted in the middle so nothing is hidden. */
function paintGrass(g: Ctx, f: Frame) {
  const { w, h, s } = f;
  const floor = g.createLinearGradient(0, h - 90 * s, 0, h);
  floor.addColorStop(0, 'rgba(7,22,19,0)');
  floor.addColorStop(0.7, 'rgba(7,22,19,0.88)');
  floor.addColorStop(1, 'rgba(7,22,19,0.96)');
  g.fillStyle = floor;
  g.fillRect(0, h - 90 * s, w, 90 * s);
  const n = Math.round(w / (15 * s));
  for (let i = 0; i < n; i++) {
    const x = ((i + hash(i + 40)) / n) * w;
    const edge = Math.min(1, Math.abs(x - w / 2) / Math.min(w / 2, 420 * s));
    if (edge < 0.52 || Math.abs(x - foxAt(f)) < 58 * s) continue;
    const tall = s * (56 + Math.pow(edge, 2.2) * 118 + hash(i + 80) * 44);
    foxtail(g, x, h + 6 * s, tall, (x < w / 2 ? 1 : -1) * (0.05 + hash(i + 20) * 0.2) + 0.05, i * 97 + 3, edge);
  }
}

export class TitleScene {
  root = document.createElement('div');
  private valley = document.createElement('canvas');
  private grass = document.createElement('canvas');
  private painted = '';

  /** `band` is the element the hills stand in: it says how much of the screen is theirs. */
  constructor(private band: HTMLElement) {
    this.root.className = 'start-scene';
    this.root.setAttribute('aria-hidden', 'true');
    this.grass.className = 'start-grass';
    this.root.append(this.valley, this.grass);
    window.addEventListener('resize', this.fit);
  }

  /** Paints to fit the screen as it is now; does nothing if it already does. */
  fit = () => {
    const w = this.root.clientWidth;
    const h = this.root.clientHeight;
    const tall = this.band.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const key = `${w}x${h}:${tall}@${dpr}`;
    if (!w || !h || key === this.painted) return;
    this.painted = key;
    const frame: Frame = { w, h, horizon: h - tall, s: Math.max(0.5, Math.min(1.5, tall / 300)) };
    for (const [canvas, paint] of [
      [this.valley, paintValley],
      [this.grass, paintGrass],
    ] as const) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const g = canvas.getContext('2d');
      if (!g) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      paint(g, frame);
    }
  };

  dispose() {
    window.removeEventListener('resize', this.fit);
    this.root.remove();
  }
}
