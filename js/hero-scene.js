/* Terminus hero scene — 3D wireframe intermodal yard on <canvas>.
   World units are meters: X runs down the corridor (receding upper-right on screen),
   Y is up, Z runs across the yard (increasing toward screen-left).

   Rendering model — hidden-line wireframe:
   every solid is described as a set of axis-aligned boxes plus free line work. Each
   frame a box works out which of its faces the camera can see, fills those faces with a
   dark panel (containers remain fully opaque), strokes the
   visible edges and the surface detail that belongs to them, and ghosts the hidden edges
   at low alpha except on containers, which hide rear linework. Objects are painter-sorted back to front, sit on soft contact shadows,
   and share the yard's night lighting (lamp pools, cones, headlight beams, wet-ground
   reflections). */
(function () {
'use strict';

/* ---------------------------------------------------------------- setup */

const canvas = document.getElementById('scene');
if (!canvas) return;
const ctx = canvas.getContext('2d');
if (!ctx) return;
const hero = canvas.parentElement;
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let REDUCED = motionQuery.matches;
const DEBUG = /[?&]debug/.test(location.search);

let W = 0, H = 0, DPR = 1, halfW = 0, halfH = 0, focal = 1;

/* seeded rng so the yard layout is identical every load */
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------------------------------------------------------- camera */

const CAM = {
  x: -43, y: 30, z: -46,
  yaw: 64 * Math.PI / 180,     // rotation about Y; forward = (sin yaw, 0, cos yaw)
  pitch: 13.8 * Math.PI / 180, // down-tilt
  fov: 46 * Math.PI / 180
};
const NEAR = 0.6;
const par = { yaw: 0, pitch: 0, tYaw: 0, tPitch: 0 }; // pointer parallax

let vCY = 1, vSY = 0, vCP = 1, vSP = 0; // view rotation scalars, updated per frame
let viewYawOff = 0;                        // portrait: swing left so the crane stays in frame

function computeView(t) {
  const drift = REDUCED ? 0 : Math.sin(t * 0.05) * 0.0022;
  const yaw = CAM.yaw + par.yaw + drift + viewYawOff;
  const pitch = CAM.pitch + par.pitch;
  vCY = Math.cos(yaw); vSY = Math.sin(yaw);
  vCP = Math.cos(pitch); vSP = Math.sin(pitch);
}

/* world -> camera space */
function toCam(x, y, z, out) {
  const tx = x - CAM.x, ty = y - CAM.y, tz = z - CAM.z;
  const x1 = tx * vCY - tz * vSY;
  const z1 = tx * vSY + tz * vCY;
  out[0] = x1;
  out[1] = ty * vCP + z1 * vSP;
  out[2] = -ty * vSP + z1 * vCP;
}

const _a = [0, 0, 0], _b = [0, 0, 0];

/* draws one world-space segment into the current path (with near clip) */
function pathSeg(x1, y1, z1, x2, y2, z2) {
  toCam(x1, y1, z1, _a); toCam(x2, y2, z2, _b);
  let ax = _a[0], ay = _a[1], az = _a[2];
  let bx = _b[0], by = _b[1], bz = _b[2];
  if (az < NEAR && bz < NEAR) return;
  if (az < NEAR) {
    const t = (NEAR - az) / (bz - az);
    ax += (bx - ax) * t; ay += (by - ay) * t; az = NEAR;
  } else if (bz < NEAR) {
    const t = (NEAR - bz) / (az - bz);
    bx += (ax - bx) * t; by += (ay - by) * t; bz = NEAR;
  }
  const sax = halfW + ax * focal / az, say = halfH - ay * focal / az;
  const sbx = halfW + bx * focal / bz, sby = halfH - by * focal / bz;
  ctx.moveTo(sax, say);
  ctx.lineTo(sbx, sby);
}

/* project a single world point -> [sx, sy, camZ] or null */
function projPoint(x, y, z) {
  toCam(x, y, z, _a);
  if (_a[2] < NEAR) return null;
  return [halfW + _a[0] * focal / _a[2], halfH - _a[1] * focal / _a[2], _a[2]];
}

function dist(x, y, z) {
  const dx = x - CAM.x, dy = y - CAM.y, dz = z - CAM.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

const FOG_NEAR = 60, FOG_FAR = 620, FOG_MIN = 0.14;
function fog(d) {
  if (d <= FOG_NEAR) return 1;
  if (d >= FOG_FAR) return FOG_MIN;
  return 1 - (1 - FOG_MIN) * (d - FOG_NEAR) / (FOG_FAR - FOG_NEAR);
}

/* ---------------------------------------------------------------- noise (mountain ridges) */

const noiseTab = new Float32Array(256);
{ const r = mulberry32(1958); for (let i = 0; i < 256; i++) noiseTab[i] = r(); }
function vnoise(x) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  const a = noiseTab[i & 255], b = noiseTab[(i + 1) & 255];
  return a + (b - a) * u;
}
/* ridged multifractal: sharp crests, rounded valleys */
function ridged(x, oct) {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let o = 0; o < oct; o++) {
    let n = vnoise(x * freq);
    n = 1 - Math.abs(2 * n - 1);
    n *= n;
    sum += n * amp; norm += amp;
    amp *= 0.5; freq *= 2.07;
  }
  return sum / norm;
}

/* ---------------------------------------------------------------- styles */

const STYLES = {
  mount2:    { c: [140, 170, 250], a: 0.14, w: 1,    nofog: true },
  mount:     { c: [150, 180, 255], a: 0.22, w: 1,    nofog: true },
  mountNear: { c: [162, 190, 255], a: 0.30, w: 1,    nofog: true },
  mountDet:  { c: [156, 184, 255], a: 0.14, w: 1,    nofog: true },
  grid:      { c: [150, 180, 255], a: 0.06, w: 1 },
  gridMaj:   { c: [155, 185, 255], a: 0.11, w: 1 },
  road:      { c: [165, 190, 255], a: 0.21, w: 1 },
  tie:       { c: [150, 180, 255], a: 0.15, w: 1 },
  rail:      { c: [180, 204, 255], a: 0.38, w: 1.1 },
  faint:     { c: [150, 175, 235], a: 0.16, w: 1 },
  dim:       { c: [162, 187, 242], a: 0.30, w: 1 },
  struct:    { c: [192, 211, 255], a: 0.58, w: 1 },
  veh:       { c: [208, 222, 255], a: 0.68, w: 1.05 },
  vehDim:    { c: [182, 202, 250], a: 0.42, w: 1 },
  wheel:     { c: [198, 214, 253], a: 0.66, w: 1 },
  redDim:    { c: [255, 78, 78],   a: 0.52, w: 1 },
  red:       { c: [255, 60, 60],   a: 0.95, w: 1.45, glow: true }
};
const STYLE_ORDER = ['mount2', 'mount', 'mountNear', 'mountDet', 'grid', 'gridMaj', 'road', 'tie', 'rail',
  'faint', 'dim', 'struct', 'vehDim', 'veh', 'wheel', 'redDim', 'red'];
for (const k in STYLES) STYLES[k].css = 'rgb(' + STYLES[k].c.join(',') + ')';

const HIDDEN = 0.055; // restrained technical ghosting; preserve the solid silhouette

/* stroke the current path in a named style; alphaMul < 1 marks a hidden-line pass,
   redT (0..1) lerps the colour toward system red (containers handed to the crane) */
function strokeStyled(style, fogMul, alphaMul, redT) {
  const s = STYLES[style];
  const hidden = alphaMul !== undefined && alphaMul < 1;
  const f = (s.nofog ? 1 : fogMul) * (alphaMul === undefined ? 1 : alphaMul);
  let css = s.css, a = s.a, w = s.w, glow = s.glow;
  if (redT > 0) {
    const r = Math.round(s.c[0] + (255 - s.c[0]) * redT);
    const g = Math.round(s.c[1] + (58 - s.c[1]) * redT);
    const b = Math.round(s.c[2] + (58 - s.c[2]) * redT);
    css = 'rgb(' + r + ',' + g + ',' + b + ')';
    a = a + (0.95 - a) * redT;
    w = w + 0.3 * redT;
    glow = glow || redT > 0.05;
  }
  if (glow && !hidden) {
    ctx.lineWidth = 5;
    ctx.globalAlpha = Math.min(1, a * 0.18 * f);
    ctx.strokeStyle = css;
    ctx.stroke();
  }
  ctx.lineWidth = w;
  ctx.globalAlpha = Math.min(1, a * f);
  ctx.strokeStyle = css;
  ctx.stroke();
}

/* ---------------------------------------------------------------- geometry helpers */

function seg(a, x1, y1, z1, x2, y2, z2) { a.push(x1, y1, z1, x2, y2, z2); }

/* wire-only box (12 edges, no faces) */
function wbox(a, x0, y0, z0, x1, y1, z1) {
  seg(a, x0, y0, z0, x1, y0, z0); seg(a, x1, y0, z0, x1, y0, z1);
  seg(a, x1, y0, z1, x0, y0, z1); seg(a, x0, y0, z1, x0, y0, z0);
  seg(a, x0, y1, z0, x1, y1, z0); seg(a, x1, y1, z0, x1, y1, z1);
  seg(a, x1, y1, z1, x0, y1, z1); seg(a, x0, y1, z1, x0, y1, z0);
  seg(a, x0, y0, z0, x0, y1, z0); seg(a, x1, y0, z0, x1, y1, z0);
  seg(a, x1, y0, z1, x1, y1, z1); seg(a, x0, y0, z1, x0, y1, z1);
}

function rectZ(a, z, x0, y0, x1, y1) {
  seg(a, x0, y0, z, x1, y0, z); seg(a, x1, y0, z, x1, y1, z);
  seg(a, x1, y1, z, x0, y1, z); seg(a, x0, y1, z, x0, y0, z);
}

function rectX(a, x, z0, y0, z1, y1) {
  seg(a, x, y0, z0, x, y0, z1); seg(a, x, y0, z1, x, y1, z1);
  seg(a, x, y1, z1, x, y1, z0); seg(a, x, y1, z0, x, y0, z0);
}

/* circle in the X-Y plane (a rolling wheel) */
function circleZ(a, cx, cy, cz, r, n) {
  n = n || 10;
  let px = cx + r, py = cy;
  for (let i = 1; i <= n; i++) {
    const t = i / n * Math.PI * 2;
    const x = cx + r * Math.cos(t), y = cy + r * Math.sin(t);
    seg(a, px, py, cz, x, y, cz);
    px = x; py = y;
  }
}

/* arc in the X-Y plane (wheel fenders) */
function arcZ(a, cx, cy, cz, r, n, a0, a1) {
  let px = cx + r * Math.cos(a0), py = cy + r * Math.sin(a0);
  for (let i = 1; i <= n; i++) {
    const t = a0 + (a1 - a0) * i / n;
    const x = cx + r * Math.cos(t), y = cy + r * Math.sin(t);
    seg(a, px, py, cz, x, y, cz);
    px = x; py = y;
  }
}

/* horizontal circle in the X-Z plane (roof fans, tanks) */
function circleY(a, cx, cy, cz, r, n) {
  n = n || 10;
  let px = cx + r, pz = cz;
  for (let i = 1; i <= n; i++) {
    const t = i / n * Math.PI * 2;
    const x = cx + r * Math.cos(t), z = cz + r * Math.sin(t);
    seg(a, px, cy, pz, x, cy, z);
    px = x; pz = z;
  }
}

/* circle in the Z-Y plane (brake wheels on car ends) */
function circleX(a, cx, cy, cz, r, n) {
  n = n || 8;
  let pz = cz + r, py = cy;
  for (let i = 1; i <= n; i++) {
    const t = i / n * Math.PI * 2;
    const z = cz + r * Math.cos(t), y = cy + r * Math.sin(t);
    seg(a, cx, py, pz, cx, y, z);
    pz = z; py = y;
  }
}

/* wheel with rim + hub, plus an inboard rim and tread ties so the tire reads
   as a cylinder (spokes are emitted dynamically); wf = width as a fraction of
   the radius — default suits rubber tires, rail wheels pass a slimmer value */
function wheelPro(det, x, y, z, r, wf) {
  circleZ(det, x, y, z, r, 10);
  circleZ(det, x, y, z, r * 0.42, 7);
  const zi = z - Math.sign(z || 1) * r * (wf || 0.5);
  circleZ(det, x, y, zi, r, 8);
  for (let i = 0; i < 4; i++) {
    const t = i / 4 * Math.PI * 2 + 0.55;
    const wx = x + r * Math.cos(t), wy = y + r * Math.sin(t);
    seg(det, wx, wy, z, wx, wy, zi);
  }
}

/* ---------------------------------------------------------------- solids */

/* face fill palettes: dark = unlit side, lit = fully lit; alpha is the panel opacity */
const FILL = {
  std: { dark: [7, 14, 26],  lit: [49, 65, 88],  a: 0.98 },
  dim: { dark: [6, 12, 24],  lit: [27, 39, 60],  a: 0.96 },
  red: { dark: [38, 9, 20],  lit: [130, 31, 48], a: 0.94 }
};
const LIGHT = (() => { const v = [-0.36, 0.84, -0.42]; const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; })();

const FACE_KEYS = ['-x', '+x', '-y', '+y', '-z', '+z'];
const FACE_BIT = { '-x': 1, '+x': 2, '-y': 4, '+y': 8, '-z': 16, '+z': 32 };
const FACE_N = { '-x': [-1, 0, 0], '+x': [1, 0, 0], '-y': [0, -1, 0], '+y': [0, 1, 0], '-z': [0, 0, -1], '+z': [0, 0, 1] };
/* corner index bits: 1 = x1, 2 = y1, 4 = z1 */
const FACE_CORNERS = {
  '-x': [0, 2, 6, 4], '+x': [1, 3, 7, 5],
  '-y': [0, 1, 5, 4], '+y': [2, 3, 7, 6],
  '-z': [0, 1, 3, 2], '+z': [4, 5, 7, 6]
};
/* [cornerA, cornerB, mask of the two faces the edge belongs to] */
const BOX_EDGES = [
  [0, 1, 4 | 16], [2, 3, 8 | 16], [4, 5, 4 | 32], [6, 7, 8 | 32],
  [0, 2, 1 | 16], [1, 3, 2 | 16], [4, 6, 1 | 32], [5, 7, 2 | 32],
  [0, 4, 1 | 4],  [1, 5, 2 | 4],  [2, 6, 1 | 8],  [3, 7, 2 | 8]
];

/* An Obj is a solid: boxes (with fills), free line work by style, surface details
   bound to a box face, and ground footprints for contact shadows. Coordinates are
   either world (statics) or local (templates, facing +X, origin at the pose). */
function Obj(rx, ry, rz) {
  this.ref = [rx || 0, ry || 0, rz || 0];
  this.boxes = [];
  this.lines = {};
  this.faced = [];
  this.foot = [];
  this.styles = null;
  this.lineStyles = null;
  this.wheels = null;
}
Obj.prototype.box = function (x0, y0, z0, x1, y1, z1, style, fill) {
  this.boxes.push({ x0, y0, z0, x1, y1, z1, style: style || 'struct', fill: fill === undefined ? 'std' : fill });
  return this.boxes.length - 1;
};
Obj.prototype.L = function (style) { return this.lines[style] || (this.lines[style] = []); };
Obj.prototype.F = function (b, k, style) { const e = { b, k: FACE_BIT[k], style, arr: [] }; this.faced.push(e); return e.arr; };
Obj.prototype.shadow = function (x0, z0, x1, z1, y, k) { this.foot.push({ x0, z0, x1, z1, y: y || 0, k: k || 1 }); return this; };
Obj.prototype.done = function () {
  /* Bounds include surface details and free line work, not just the reference point. */
  let r2 = 0;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const grow = (x, y, z) => {
    min[0] = Math.min(min[0], x); min[1] = Math.min(min[1], y); min[2] = Math.min(min[2], z);
    max[0] = Math.max(max[0], x); max[1] = Math.max(max[1], y); max[2] = Math.max(max[2], z);
    const dx = x - this.ref[0], dy = y - this.ref[1], dz = z - this.ref[2];
    const d = dx * dx + dy * dy + dz * dz;
    if (d > r2) r2 = d;
  };
  for (const b of this.boxes) { grow(b.x0, b.y0, b.z0); grow(b.x1, b.y1, b.z1); }
  for (const k in this.lines) { const a = this.lines[k]; for (let i = 0; i < a.length; i += 3) grow(a[i], a[i + 1], a[i + 2]); }
  for (const f of this.faced) { const a = f.arr; for (let i = 0; i < a.length; i += 3) grow(a[i], a[i + 1], a[i + 2]); }
  this.radius = Math.sqrt(r2) + 0.5;
  this.bounds = Number.isFinite(min[0]) ? { min, max } : null;
  const set = new Set();
  for (const b of this.boxes) set.add(b.style);
  for (const f of this.faced) set.add(f.style);
  this.styles = STYLE_ORDER.filter(s => set.has(s));
  this.lineStyles = STYLE_ORDER.filter(s => this.lines[s] && this.lines[s].length);
  for (const s of this.lineStyles) this.lines[s] = new Float32Array(this.lines[s]);
  for (const f of this.faced) f.arr = new Float32Array(f.arr);
  return this;
};

/* --- object-to-world transform state (yaw about Y, optional roll about X, translate) --- */
let tcy = 1, tsy = 0, tcr = 1, tsr = 0, tpx = 0, tpy = 0, tpz = 0, tRoll = false;
function setTf(px, py, pz, yaw, roll) {
  tcy = Math.cos(yaw || 0); tsy = Math.sin(yaw || 0);
  tRoll = !!roll; tcr = Math.cos(roll || 0); tsr = Math.sin(roll || 0);
  tpx = px; tpy = py; tpz = pz;
}
function l2w(lx, ly, lz, out) {
  if (tRoll) { const t = ly * tcr - lz * tsr; lz = ly * tsr + lz * tcr; ly = t; }
  out[0] = lx * tcy + lz * tsy + tpx;
  out[1] = ly + tpy;
  out[2] = -lx * tsy + lz * tcy + tpz;
}
const _p = [0, 0, 0], _q = [0, 0, 0], _c = [0, 0, 0], _w = [0, 0, 0], _cl = [0, 0, 0];
function pathSegLRaw(x1, y1, z1, x2, y2, z2) {
  l2w(x1, y1, z1, _p); l2w(x2, y2, z2, _q);
  pathSeg(_p[0], _p[1], _p[2], _q[0], _q[1], _q[2]);
}
let lineShadows = [];
function pathSegL(x1, y1, z1, x2, y2, z2) {
  if (!lineShadows.length) { pathSegLRaw(x1, y1, z1, x2, y2, z2); return; }
  const visible = visibleLineIntervals([x1, y1, z1], [x2, y2, z2], lineShadows);
  for (const [a, b] of visible) pathSegLRaw(
    x1 + (x2 - x1) * a, y1 + (y2 - y1) * a, z1 + (z2 - z1) * a,
    x1 + (x2 - x1) * b, y1 + (y2 - y1) * b, z1 + (z2 - z1) * b);
}
function pathArrL(arr) {
  for (let i = 0; i < arr.length; i += 6) pathSegL(arr[i], arr[i + 1], arr[i + 2], arr[i + 3], arr[i + 4], arr[i + 5]);
}
/* camera position in the current object's local frame */
function camLocal(out) {
  const dx = CAM.x - tpx, dy = CAM.y - tpy, dz = CAM.z - tpz;
  let lx = dx * tcy - dz * tsy, lz = dx * tsy + dz * tcy, ly = dy;
  if (tRoll) { const t = ly * tcr + lz * tsr; lz = -ly * tsr + lz * tcr; ly = t; }
  out[0] = lx; out[1] = ly; out[2] = lz;
}
function cornerL(b, i, out) {
  out[0] = (i & 1) ? b.x1 : b.x0;
  out[1] = (i & 2) ? b.y1 : b.y0;
  out[2] = (i & 4) ? b.z1 : b.z0;
}

const fillCache = new Map();
function fillCss(kind, shade, f, solid) {
  const qs = Math.round(shade * 15), qf = Math.round(f * 7);
  const key = kind + (qs * 8 + qf) + (solid ? ':solid' : '');
  let css = fillCache.get(key);
  if (!css) {
    const p = FILL[kind];
    const fq = qf / 7;
    const t = (qs / 15) * (0.35 + 0.65 * fq);
    const r = Math.round(p.dark[0] + (p.lit[0] - p.dark[0]) * t);
    const g = Math.round(p.dark[1] + (p.lit[1] - p.dark[1]) * t);
    const b = Math.round(p.dark[2] + (p.lit[2] - p.dark[2]) * t);
    // Distance changes a steel container's colour, never its opacity.
    css = 'rgba(' + r + ',' + g + ',' + b + ',' + (solid ? '1' : (p.a * (0.55 + 0.45 * fq)).toFixed(3)) + ')';
    fillCache.set(key, css);
  }
  return css;
}

function fillFace(b, k, kind, f) {
  const cs = FACE_CORNERS[k];
  let cxw = 0, cyw = 0, czw = 0;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    cornerL(b, cs[i], _c);
    l2w(_c[0], _c[1], _c[2], _w);
    cxw += _w[0]; cyw += _w[1]; czw += _w[2];
    toCam(_w[0], _w[1], _w[2], _a);
    if (_a[2] < NEAR) return;
    const sx = halfW + _a[0] * focal / _a[2], sy = halfH - _a[1] * focal / _a[2];
    if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy);
  }
  ctx.closePath();
  cxw *= 0.25; cyw *= 0.25; czw *= 0.25;
  const n = FACE_N[k];
  const ny = n[1] * tcr - n[2] * tsr, nz = n[1] * tsr + n[2] * tcr;
  const wnx = n[0] * tcy + nz * tsy, wny = ny, wnz = -n[0] * tsy + nz * tcy;
  /* sky/moon key light + local spill from the yard lamps */
  let shade = 0.12 + 0.88 * Math.max(0, wnx * LIGHT[0] + wny * LIGHT[1] + wnz * LIGHT[2]);
  for (const p of lightPools) {
    const dx = p.x - cxw, dy = p.y - cyw, dz = p.z - czw;
    const d2 = dx * dx + dy * dy + dz * dz;
    const rr = p.r * p.r * 1.6;
    if (d2 > rr * 14) continue;
    const nd = Math.max(0.12, (wnx * dx + wny * dy + wnz * dz) / Math.sqrt(d2 + 0.01));
    shade += p.i * (p.gain || 1) * (rr / (d2 + rr)) * nd * 0.9;
  }
  ctx.fillStyle = fillCss(kind, Math.min(1, shade), f, b.solid);
  ctx.globalAlpha = 1;
  ctx.fill();
}

const visMask = new Uint8Array(96);
/* Each visible container face casts an occlusion volume away from the camera.
   Clip free chassis/wheel lines against those volumes in local 3D space, so
   rear details disappear while the front sill and exposed ends remain visible. */
function containerShadows(boxes, camera) {
  const shadows = [];
  for (const b of boxes) {
    if (!b.solid) continue;
    for (const k of FACE_KEYS) {
      const n = FACE_N[k], corners = FACE_CORNERS[k].map(i => {
        const p = []; cornerL(b, i, p); return p;
      });
      const p = corners[0];
      if (n[0] * (camera[0] - p[0]) + n[1] * (camera[1] - p[1]) + n[2] * (camera[2] - p[2]) <= 0) continue;
      const center = corners.reduce((c, v) => c.map((x, i) => x + v[i] / 4), [0, 0, 0]);
      // Inside is >= 0. A tiny inset preserves details lying on the surface.
      const planes = [[-n[0], -n[1], -n[2], n[0] * p[0] + n[1] * p[1] + n[2] * p[2] - 0.0001]];
      for (let i = 0; i < 4; i++) {
        const a = corners[i].map((v, j) => v - camera[j]);
        const b = corners[(i + 1) % 4].map((v, j) => v - camera[j]);
        let normal = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        const length = Math.hypot(...normal);
        if (length < 1e-9) continue;
        const side = normal.reduce((s, v, j) => s + v * (center[j] - camera[j]), 0) < 0 ? -1 : 1;
        normal = normal.map(v => v * side / length);
        planes.push([...normal, -normal.reduce((s, v, j) => s + v * camera[j], 0)]);
      }
      shadows.push(planes);
    }
  }
  return shadows;
}
function visibleLineIntervals(a, b, shadows) {
  let visible = [[0, 1]];
  for (const planes of shadows) {
    let lo = 0, hi = 1;
    for (const p of planes) {
      const start = p[0] * a[0] + p[1] * a[1] + p[2] * a[2] + p[3];
      const end = p[0] * b[0] + p[1] * b[1] + p[2] * b[2] + p[3];
      if (start < 0 && end < 0) { hi = -1; break; }
      if (start < 0) lo = Math.max(lo, start / (start - end));
      else if (end < 0) hi = Math.min(hi, start / (start - end));
      if (lo >= hi) break;
    }
    if (lo >= hi) continue;
    const remaining = [];
    for (const [v0, v1] of visible) {
      if (hi <= v0 || lo >= v1) remaining.push([v0, v1]);
      else {
        if (lo > v0) remaining.push([v0, lo]);
        if (hi < v1) remaining.push([hi, v1]);
      }
    }
    visible = remaining;
    if (!visible.length) break;
  }
  return visible;
}
const spokeScratch = [];
function emitSpokes(wheels, roll, radius) {
  spokeScratch.length = 0;
  for (const w of wheels) {
    if (_cl[2] * w.z < 0) continue;
    // The actor stores travel / reference radius. Forward +X rolls clockwise.
    const a = (-roll * radius / w.r) % (Math.PI * 2);
    const c = Math.cos(a) * w.r * 0.82, s = Math.sin(a) * w.r * 0.82;
    seg(spokeScratch, w.x + c, w.y + s, w.z, w.x - c, w.y - s, w.z);
    seg(spokeScratch, w.x - s, w.y + c, w.z, w.x + s, w.y - c, w.z);
  }
  return spokeScratch;
}

/* draw one Obj at a pose: fills, ghosted hidden edges, free lines, then visible edges
   and the face-bound details that are actually facing the camera */
function drawObj(o, px, py, pz, yaw, roll, wheelRoll, fogMul, redT) {
  lineShadows = [];
  setTf(px, py, pz, yaw, roll);
  camLocal(_cl);
  const boxes = o.boxes, nb = boxes.length;
  for (let i = 0; i < nb; i++) {
    const b = boxes[i];
    let m = 0;
    if (_cl[0] < b.x0) m |= 1; else if (_cl[0] > b.x1) m |= 2;
    if (_cl[1] < b.y0) m |= 4; else if (_cl[1] > b.y1) m |= 8;
    if (_cl[2] < b.z0) m |= 16; else if (_cl[2] > b.z1) m |= 32;
    visMask[i] = m;
  }
  let styles = o.styles, lineStyles = o.lineStyles;
  if (!styles) {
    styles = STYLE_ORDER.filter(s => boxes.some(b => b.style === s) || o.faced.some(f => f.style === s));
    lineStyles = STYLE_ORDER.filter(s => o.lines[s] && o.lines[s].length);
  }
  /* 1. face panels */
  for (let i = 0; i < nb; i++) {
    const b = boxes[i];
    if (!b.fill || b.solid) continue;
    const m = visMask[i];
    for (let k = 0; k < 6; k++) if (m & (1 << k)) fillFace(b, FACE_KEYS[k], b.fill, fogMul);
  }
  if (o.custom) o.custom(fogMul);
  /* 2. ghosted hidden edges */
  if (nb) {
    for (const s of styles) {
      let any = false;
      ctx.beginPath();
      for (let i = 0; i < nb; i++) {
        const b = boxes[i];
        if (b.style !== s || b.solid) continue;
        const m = visMask[i];
        for (const e of BOX_EDGES) {
          if (m & e[2]) continue;
          cornerL(b, e[0], _c); const x1 = _c[0], y1 = _c[1], z1 = _c[2];
          cornerL(b, e[1], _c);
          pathSegL(x1, y1, z1, _c[0], _c[1], _c[2]);
          any = true;
        }
      }
      if (any) strokeStyled(s, fogMul, HIDDEN, redT);
    }
  }
  /* 3. free line work */
  if (o.wheels) {
    // Opaque near-side tires anchor the vehicle and mask lines behind the hubs.
    ctx.globalAlpha = fogMul;
    ctx.fillStyle = '#080e19';
    for (const w of o.wheels) {
      if (_cl[2] * w.z < 0) continue;
      ctx.beginPath();
      for (let i = 0; i <= 16; i++) {
        const a = i * Math.PI / 8;
        l2w(w.x + Math.cos(a) * w.r, w.y + Math.sin(a) * w.r, w.z, _w);
        const p = projPoint(_w[0], _w[1], _w[2]);
        if (p) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }
      }
      ctx.closePath(); ctx.fill();
    }
  }
  // Fill containers after tires so tire tops behind the load cannot show through.
  // Foreground linework is then clipped and redrawn over the solid panels.
  for (let i = 0; i < nb; i++) {
    const b = boxes[i];
    if (!b.solid || !b.fill) continue;
    for (let k = 0; k < 6; k++) if (visMask[i] & (1 << k)) fillFace(b, FACE_KEYS[k], b.fill, fogMul);
  }
  lineShadows = containerShadows(boxes, _cl);
  for (const s of lineStyles) {
    ctx.beginPath();
    if (s === 'wheel' && o.wheels) {
      const a = o.lines[s];
      for (let i = 0; i < a.length; i += 6) {
        if ((a[i + 2] + a[i + 5]) * _cl[2] >= 0) pathSegL(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], a[i + 5]);
      }
    } else pathArrL(o.lines[s]);
    strokeStyled(s, fogMul, 1, o.containerTintOnly ? 0 : redT);
  }
  if (o.wheels && wheelRoll !== null && wheelRoll !== undefined) {
    ctx.beginPath();
    pathArrL(emitSpokes(o.wheels, wheelRoll, o.wheelRadius || 0.55));
    strokeStyled('wheel', fogMul, 1, 0);
  }
  /* 4. visible edges + face-bound detail */
  for (const s of styles) {
    let any = false;
    ctx.beginPath();
    for (let i = 0; i < nb; i++) {
      const b = boxes[i];
      if (b.style !== s) continue;
      const m = visMask[i];
      for (const e of BOX_EDGES) {
        if (!(m & e[2])) continue;
        cornerL(b, e[0], _c); const x1 = _c[0], y1 = _c[1], z1 = _c[2];
        cornerL(b, e[1], _c);
        pathSegL(x1, y1, z1, _c[0], _c[1], _c[2]);
        any = true;
      }
    }
    for (const f of o.faced) {
      if (f.style !== s || !(visMask[f.b] & f.k)) continue;
      pathArrL(f.arr);
      any = true;
    }
    if (any) strokeStyled(s, fogMul, 1, redT);
  }
  lineShadows = [];
}

/* container box with corrugation ribs, side rails, corner posts and (level 2)
   door-end lock rods; level: 0 sparse, 1 standard, 2 full detail */
function container(o, x0, y0, z0, L, H, Wd, level, style, det, fill) {
  if (level === undefined) level = 1;
  style = style || 'struct'; det = det || 'dim';
  const b = o.box(x0, y0, z0, x0 + L, y0 + H, z0 + Wd, style, fill === undefined ? 'std' : fill);
  o.boxes[b].solid = true;
  const near = o.F(b, '-z', det), far = o.F(b, '+z', det);
  const step = level >= 2 ? 1.15 : level === 1 ? 1.5 : 2.1;
  for (let x = x0 + 0.75; x < x0 + L - 0.6; x += step) {
    seg(near, x, y0 + 0.14, z0, x, y0 + H - 0.14, z0);
    seg(far, x, y0 + 0.14, z0 + Wd, x, y0 + H - 0.14, z0 + Wd);
  }
  if (level >= 1) {
    for (const [zz, arr] of [[z0, near], [z0 + Wd, far]]) {
      seg(arr, x0 + 0.2, y0 + 0.26, zz, x0 + L - 0.2, y0 + 0.26, zz);
      seg(arr, x0 + 0.2, y0 + H - 0.26, zz, x0 + L - 0.2, y0 + H - 0.26, zz);
      seg(arr, x0 + 0.18, y0, zz, x0 + 0.18, y0 + H, zz);
      seg(arr, x0 + L - 0.18, y0, zz, x0 + L - 0.18, y0 + H, zz);
    }
  }
  if (level >= 2) {
    const door = o.F(b, '-x', det);
    for (const fr of [0.18, 0.38, 0.62, 0.82]) seg(door, x0, y0 + 0.16, z0 + Wd * fr, x0, y0 + H - 0.16, z0 + Wd * fr);
    seg(door, x0, y0 + H * 0.42, z0 + Wd * 0.12, x0, y0 + H * 0.42, z0 + Wd * 0.44);
    /* roof: corner castings + two faint panel lines */
    const roof = o.F(b, '+y', det);
    seg(roof, x0 + 0.3, y0 + H, z0 + Wd * 0.33, x0 + L - 0.3, y0 + H, z0 + Wd * 0.33);
    seg(roof, x0 + 0.3, y0 + H, z0 + Wd * 0.67, x0 + L - 0.3, y0 + H, z0 + Wd * 0.67);
  }
  if (y0 < 0.5) o.shadow(x0, z0, x0 + L, z0 + Wd, y0);
  return b;
}

/* hard-hatted worker, standing, facing local +x rotated by yaw */
function worker(o, x, z, yaw, style) {
  const a = o.L(style || 'dim');
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const P = (lx, ly, lz) => [x + lx * cy + lz * sy, ly, z - lx * sy + lz * cy];
  const S = (p, q) => seg(a, p[0], p[1], p[2], q[0], q[1], q[2]);
  S(P(0, 0, -0.14), P(0, 0.86, -0.06)); S(P(0, 0, 0.14), P(0, 0.86, 0.06));      // legs
  S(P(0, 0.86, -0.06), P(0, 0.86, 0.06));
  S(P(0, 0.86, -0.06), P(0, 1.46, -0.22)); S(P(0, 0.86, 0.06), P(0, 1.46, 0.22)); // torso
  S(P(0, 1.46, -0.22), P(0, 1.46, 0.22));
  S(P(0, 1.46, -0.22), P(0.12, 0.96, -0.3)); S(P(0, 1.46, 0.22), P(0.12, 0.96, 0.3)); // arms
  S(P(0, 1.46, 0), P(0, 1.56, 0));                                                  // neck
  let prev = P(0, 1.68, 0.12);
  for (let i = 1; i <= 6; i++) {                                                   // head
    const t = i / 6 * Math.PI * 2;
    const p = P(0, 1.68 + 0.12 * Math.sin(t), 0.12 * Math.cos(t));
    S(prev, p); prev = p;
  }
  S(P(-0.14, 1.75, 0), P(0.22, 1.75, 0));                                          // hard-hat brim
}

/* ---------------------------------------------------------------- shared scene state */

const statics = [];      // {o, px, py, pz, yaw, f}
const ground = {};       // style -> [{arr, fog}]
STYLE_ORDER.forEach(k => ground[k] = []);
const groundFills = [];  // {x0,z0,x1,z1,c}
const glowsStatic = [];  // {x,y,z,r,kind,i,blink?,phase}
const groundDots = [];   // faint static red markers
const lightPools = [];   // {x, y, z, r, i, gain?, warm?}
const lightCones = [];   // {x, y, z, r, i, warm?}

/* yard illumination: how much lamp light reaches a ground point. Built once from the
   lamp pools after the world is placed. Grid lines and solids that sit between lamps
   fall back toward a moonlit ambient, so the crane bay reads as the lit heart of the
   yard. The effect fades out with distance, where fog already carries the depth. */
const illum = [];
function buildIllum() {
  illum.length = 0;
  for (const p of lightPools) {
    const R = p.r * 1.7;
    illum.push({ x: p.x, z: p.z, r2: R * R, k: p.i / Math.max(FOG_MIN, fog(dist(p.x, 0, p.z))) * (p.gain || 1) });
  }
}
function lightAt(x, z) {
  let s = 0;
  for (const L of illum) {
    const dx = L.x - x, dz = L.z - z;
    const d2 = dx * dx + dz * dz;
    if (d2 > L.r2 * 16) continue;
    const q = L.r2 / (d2 + L.r2);
    s += L.k * q * q;     // squared falloff: pools stay distinct instead of summing into a wash
  }
  return s;
}
const LIGHT_NEAR = 170, LIGHT_FAR = 420;
function lightFade(l, d) {
  const t = Math.min(1, Math.max(0, (d - LIGHT_NEAR) / (LIGHT_FAR - LIGHT_NEAR)));
  return l + (1 - l) * t * t * (3 - 2 * t);
}
/* line/panel multiplier for a solid standing at (x, z), d metres from the camera */
function solidLight(x, z, d) { return lightFade(Math.min(1, 0.52 + 0.6 * lightAt(x, z)), d); }
/* the paved grid drops further between lamps and brightens a little inside a pool */
function groundLight(x, z, d) { return lightFade(Math.min(1.5, 0.26 + 1.0 * lightAt(x, z)), d); }
const stars = [];
const mountains = [];

/* yard lanes (z): truck road -13, main train track -6, crane cut track 4,
   staging pad 12; the crane portal spans z -2..18 at x = 26 */
const CRANE = { x: 26, z0: -2, z1: 18, top: 17.4, girderY: 15.5, trolleyY: 14.55 };
const TRACK_MAIN = -6, TRACK_CUT = 4, PAD_Z = 12, ROAD_Z = -13, ROAD2_Z = -34, ROAD3_Z = -41;
const rng = mulberry32(7);

function addGround(style, arr, rx, ry, rz, mul) {
  if (!arr.length) return;
  ground[style].push({ arr: new Float32Array(arr), fog: fog(dist(rx, ry, rz)) * (mul || 1) });
}
function addStatic(o, px, py, pz, yaw, fMul) {
  if (!o.styles) o.done();
  const r = o.ref;
  statics.push({ o, px: px || 0, py: py || 0, pz: pz || 0, yaw: yaw || 0,
    f: fog(dist(r[0] + (px || 0), r[1] + (py || 0), r[2] + (pz || 0))) * (fMul || 1) });
  return o;
}
function groundFill(x0, z0, x1, z1, rgb, a) {
  const f = fog(dist((x0 + x1) / 2, 0, (z0 + z1) / 2));
  groundFills.push({ x0, z0, x1, z1, c: 'rgba(' + rgb + ',' + (a * f).toFixed(3) + ')' });
}

/* ---------------------------------------------------------------- static world */

function buildWorld() {
  /* --- paved surfaces: road decks, track ballast, staging lane, dock apron --- */
  for (const rz of [ROAD_Z, ROAD2_Z, ROAD3_Z]) {
    for (let x = -80; x < 380; x += 40) groundFill(x, rz - 2.6, x + 40, rz + 2.6, '150,182,255', 0.042);
  }
  for (const z of [TRACK_MAIN, TRACK_CUT]) {
    for (let x = -80; x < 380; x += 40) groundFill(x, z - 1.6, x + 40, z + 1.6, '150,182,255', 0.03);
  }
  for (let x = -80; x < 300; x += 40) groundFill(x, PAD_Z - 2.3, x + 40, PAD_Z + 2.3, '150,182,255', 0.024);
  groundFill(121, 17, 128, 117, '150,182,255', 0.035);

  /* --- rail tracks --- */
  for (const z of [TRACK_MAIN, TRACK_CUT]) {
    for (let x = -80; x < 380; x += 40) {
      const r = [], t = [];
      seg(r, x, 0.05, z - 0.7175, x + 40, 0.05, z - 0.7175);
      seg(r, x, 0.05, z + 0.7175, x + 40, 0.05, z + 0.7175);
      for (let tx = x; tx < x + 40; tx += 0.72) seg(t, tx, 0.02, z - 1.15, tx, 0.02, z + 1.15);
      addGround('rail', r, x + 20, 0, z);
      addGround('tie', t, x + 20, 0, z);
    }
  }

  /* --- truck roads (gate road mid-yard, exit lane + inbound lane near the viewer) --- */
  for (const rz of [ROAD_Z, ROAD2_Z, ROAD3_Z]) {
    for (let x = -80; x < 380; x += 40) {
      const r = [];
      seg(r, x, 0.02, rz + 2.5, x + 40, 0.02, rz + 2.5);
      seg(r, x, 0.02, rz - 2.5, x + 40, 0.02, rz - 2.5);
      // Each five-metre road is a single lane. Arrows indicate its actual traffic flow.
      const dir = rz === ROAD3_Z ? -1 : 1, arrowX = x + 20;
      seg(r, arrowX - dir * 1.6, 0.025, rz, arrowX + dir * 1.6, 0.025, rz);
      for (const side of [-1, 1]) seg(r, arrowX + dir * 1.6, 0.025, rz, arrowX + dir * 0.45, 0.025, rz + side * 0.65);
      addGround('road', r, x + 20, 0, rz);
    }
  }
  /* stop bar + gate hut */
  {
    const g = [];
    seg(g, 132, 0.03, ROAD_Z + 2.5, 132, 0.03, ROAD_Z - 2.5);
    addGround('road', g, 132, 0, ROAD_Z);
    const hut = new Obj(134.7, 1.5, -18);
    const b = hut.box(133.2, 0, -19.6, 136.2, 3, -16.6, 'struct');
    rectX(hut.F(b, '-x', 'dim'), 133.18, -18.9, 1.2, -17.3, 2.4);
    seg(hut.L('struct'), 133.0, 3, -19.8, 136.4, 3, -16.4);
    hut.shadow(133.2, -19.6, 136.2, -16.6);
    worker(hut, 132.2, -16.2, Math.PI * 0.9, 'dim');   // gate attendant
    addStatic(hut);
    glowsStatic.push({ x: 133.15, y: 2.7, z: -18.1, r: 0.36, kind: 'sodium', i: 0.75, phase: 2.1 });
    lightPools.push({ x: 132.6, y: 2.7, z: -17.5, r: 3.6, i: fog(dist(132.6, 0, -17.5)) * 0.7, warm: true, spill: 1.2 });
  }

  /* --- crane runway guides --- */
  {
    const r = [];
    for (const z of [CRANE.z0, CRANE.z1]) {
      seg(r, CRANE.x - 45, 0.02, z - 0.9, CRANE.x + 45, 0.02, z - 0.9);
      seg(r, CRANE.x - 45, 0.02, z + 0.9, CRANE.x + 45, 0.02, z + 0.9);
    }
    addGround('faint', r, CRANE.x, 0, 8);
  }

  /* --- rail signals along the mainline --- */
  function signal(x, z, h, top, bottom) {
    const o = new Obj(x, h / 2, z);
    const m = o.L('struct'), d = o.L('dim');
    seg(m, x, 0, z, x, h, z);
    o.box(x - 0.24, h - 1.45, z - 0.2, x + 0.24, h, z + 0.2, 'dim');
    seg(d, x - 0.7, h - 1.65, z, x + 0.7, h - 1.65, z);        // maintainer platform
    seg(d, x - 0.7, h - 1.65, z, x - 0.7, h - 1.25, z);
    seg(d, x + 0.7, h - 1.65, z, x + 0.7, h - 1.25, z);
    seg(d, x - 0.2, 0, z - 0.6, x + 0.2, 0, z - 0.6);           // base
    glowsStatic.push({ x: x - 0.27, y: h - 0.36, z, r: 0.22, kind: top, i: 0.75, phase: 0 });
    glowsStatic.push({ x: x - 0.27, y: h - 1.05, z, r: 0.22, kind: bottom, i: 0, phase: 0 });
    addStatic(o);
  }
  signal(-16, TRACK_MAIN - 2.7, 5.4, 'green', 'red');
  signal(96, TRACK_MAIN - 2.7, 5.4, 'green', 'red');
  signal(196, TRACK_MAIN - 2.7, 5.4, 'green', 'red');
  signal(72, TRACK_CUT + 2.7, 4.6, 'red', 'green');

  /* --- mountains --- */
  buildMountains();

  /* --- warehouse on the left (+Z) side of the corridor, clear of both truck roads;
         the rail lines run along its dock face like a rail-served shed --- */
  {
    const o = new Obj(141, 5, 67);
    const b = o.box(128, 0, 17, 154, 9.6, 117, 'struct');
    const face = o.F(b, '-x', 'dim'), roof = o.F(b, '+y', 'dim');
    const red = o.F(b, '-x', 'red');
    for (let z = 21; z < 115; z += 7.3) seg(face, 128, 0, z, 128, 6.9, z);      // cladding ribs
    seg(face, 128, 9.15, 17, 128, 9.15, 117);                                   // parapet
    seg(face, 128, 7.3, 18, 128, 7.3, 116);                                     // clerestory band
    seg(face, 128, 8.5, 18, 128, 8.5, 116);
    for (let z = 20; z < 116; z += 3.65) seg(face, 128, 7.3, z, 128, 8.5, z);   // mullions
    const doors = o.F(b, '-x', 'struct');
    for (let z = 22; z < 113; z += 9.7) {                                       // dock doors
      rectX(doors, 127.94, z, 0, z + 3.7, 4.5);
      for (const dy of [1.1, 2.2, 3.3]) seg(face, 127.94, dy, z, 127.94, dy, z + 3.7); // roll-up slats
    }
    seg(face, 127.5, 5.15, 21, 127.5, 5.15, 113);                               // dock canopy
    for (let z = 22; z < 113; z += 9.7) seg(face, 127.5, 5.15, z + 1.85, 128, 5.85, z + 1.85);
    for (let i = 0; i < 8; i++) {                                               // roof units
      const z = 23 + i * 11, x = 134 + (i % 3) * 6;
      o.box(x, 9.6, z, x + 2.3, 11, z + 3.1, 'dim');
    }
    for (const pz of [41, 85]) {                                                // roof vent pipes
      seg(roof, 137, 9.6, pz, 137, 11.6, pz);
      circleY(roof, 137, 11.6, pz, 0.32, 6);
    }
    seg(roof, 128, 9.6, 17, 154, 9.6, 117);                                     // roof seam diagonal (skylight run)
    rectX(red, 127.88, 105, 6.8, 107.6, 9.0);                                   // red logo mark
    seg(red, 127.88, 6.25, 105.2, 127.88, 6.25, 107.4);                         // logo underline
    o.shadow(128, 17, 154, 117);
    for (const wz of [30.5, 69]) {                                              // dock-side lamps
      seg(face, 127.9, 6.4, wz, 127.4, 6.4, wz);
      glowsStatic.push({ x: 127.35, y: 6.3, z: wz, r: 0.4, kind: 'sodium', i: 0.8, phase: wz });
      lightPools.push({ x: 125.5, y: 6.3, z: wz, r: 4.5, i: fog(dist(125.5, 0, wz)) * 0.8, warm: true, spill: 1.3, spillY: 4 });
    }
    addStatic(o);
    glowsStatic.push({ x: 127.8, y: 7.9, z: 106.3, r: 0.5, kind: 'red', i: 0.5, blink: 4.5, phase: 1.2 });

    /* dim annex warehouse tucked behind it */
    const annex = new Obj(186, 4, 60);
    const ab = annex.box(172, 0, 24, 200, 8, 96, 'faint', 'dim');
    const af = annex.F(ab, '-x', 'faint');
    for (let z = 28; z < 92; z += 9) seg(af, 172, 0, z, 172, 8, z);
    addStatic(annex);

    /* faint depot silhouette far right, beyond the exit lane */
    const depot = new Obj(250, 3, -60);
    const db = depot.box(210, 0, -72, 292, 7, -50, 'dim', 'dim');
    const df = depot.F(db, '+z', 'faint');
    for (let x = 216; x < 288; x += 12) seg(df, x, 0, -50, x, 7, -50);
    /* cross-dock face toward the yard: roll-up doors under a canopy, each pair lit by an
       old sodium wall pack */
    const dd = depot.F(db, '+z', 'dim');
    seg(dd, 211, 5.2, -49.3, 291, 5.2, -49.3);
    for (let x = 219; x < 284; x += 12) {
      rectZ(dd, -49.94, x - 1.9, 0, x + 1.9, 4.2);
      seg(df, x - 1.9, 2.1, -49.94, x + 1.9, 2.1, -49.94);
    }
    seg(df, 210, 6.4, -49.96, 292, 6.4, -49.96);
    /* end wall facing up the corridor (the face the camera actually sees): two doors and
       their wall packs */
    const de = depot.F(db, '-x', 'dim');
    for (const dz of [-68, -59]) {
      rectX(de, 209.94, dz, 0, dz + 4.2, 4.4);
      seg(de, 209.94, 2.2, dz, 209.94, 2.2, dz + 4.2);
      glowsStatic.push({ x: 209.6, y: 5.5, z: dz + 2.1, r: 0.42, kind: 'sodium', i: 0.8, phase: dz });
      lightPools.push({ x: 207, y: 5.5, z: dz + 2.1, r: 5, i: fog(dist(207, 0, dz)) * 0.9, warm: true, spill: 1.2, spillY: 3 });
    }
    seg(de, 209.94, 6.4, -72, 209.94, 6.4, -50);
    /* roof: seams and rooftop units so the top reads as a building, not a slab */
    const dr = depot.F(db, '+y', 'faint');
    for (let x = 226; x < 290; x += 16) seg(dr, x, 7, -72, x, 7, -50);
    for (const [ux, uz] of [[222, -66], [246, -60], [270, -65]]) depot.box(ux, 7, uz, ux + 3, 8.1, uz + 2.6, 'faint', 'dim');
    addStatic(depot);
    glowsStatic.push({ x: 251, y: 7.4, z: -50, r: 0.4, kind: 'red', i: 0.4, blink: 5.2, phase: 0.7 });

    /* grain silos on the far skyline (Alton's riverfront elevators) */
    for (const sx of [312, 322, 332]) {
      const s = new Obj(sx, 10, 108);
      const a = s.L('faint');
      const r = 4.2, h = 20, sz = 108;
      circleY(a, sx, 0.05, sz, r, 12);
      circleY(a, sx, h * 0.5, sz, r, 12);
      circleY(a, sx, h, sz, r, 12);
      for (let i = 0; i < 8; i++) {
        const t = i / 8 * Math.PI * 2;
        const px = sx + r * Math.cos(t), pz = sz + r * Math.sin(t);
        seg(a, px, 0.05, pz, px, h, pz);
        seg(a, px, h, pz, sx, h + 2.4, sz);
      }
      /* cylinder silhouette: a camera-facing slab plus the roof cone */
      s.custom = function (f) {
        const ox = r * vCY, oz = -r * vSY;
        const p0 = projPoint(sx - ox, 0.05, sz - oz), p1 = projPoint(sx + ox, 0.05, sz + oz);
        const p2 = projPoint(sx + ox, h, sz + oz), p3 = projPoint(sx - ox, h, sz - oz);
        const ap = projPoint(sx, h + 2.4, sz);
        if (!p0 || !p1 || !p2 || !p3 || !ap) return;
        ctx.beginPath();
        ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]);
        ctx.lineTo(ap[0], ap[1]); ctx.lineTo(p3[0], p3[1]);
        ctx.closePath();
        ctx.fillStyle = fillCss('dim', 0.42, f);
        ctx.globalAlpha = 1;
        ctx.fill();
      };
      addStatic(s);
    }
    {
      const leg = new Obj(322, 14, 108);
      const a = leg.L('faint');
      seg(a, 322, 0, 116, 322, 28, 116);                                       // bucket elevator leg
      seg(a, 323.2, 0, 116, 323.2, 28, 116);
      seg(a, 322, 28, 116, 332, 22, 108);                                      // conveyor to silos
      addStatic(leg);
      glowsStatic.push({ x: 322.6, y: 28.3, z: 116, r: 0.5, kind: 'red', i: 0.45, blink: 3.8, phase: 2.9 });
    }
  }

  /* --- container stacks: one Obj per box so painter's order sorts them individually --- */
  function stackColumn(x, z, tiers, split, styleMain, styleDet, fillKind) {
    // Every tier repeats its base footprint: corner posts carry the load, and
    // the upper container rests directly on the one below it.
    const length = split ? 5.9 : 12.2;
    for (let tier = 0; tier < tiers; tier++) for (const dx of split ? [0, 6.3] : [0]) {
      const y = tier * 2.6;
      const o = new Obj(x + dx + length / 2, y + 1.3, z + 1.275);
      container(o, x + dx, y, z, length, 2.6, 2.55, 1, styleMain, styleDet, fillKind);
      addStatic(o);
    }
  }
  function stackRun(xStart, z, n, hMax, styleMain, styleDet, fillKind) {
    let x = xStart;
    for (let i = 0; i < n; i++) {
      const tiers = 1 + (rng() < 0.45 ? 1 : 0) * (hMax > 1 ? 1 : 0);
      const split = rng() < 0.32;
      stackColumn(x, z, tiers, split, styleMain, styleDet, fillKind);
      if (rng() < 0.16) {
        groundDots.push({ x: x + 12.2, y: tiers * 2.6 + 0.05, z: z, small: true });
      }
      x += 12.65;
    }
    return x;
  }
  /* Warehouse storage: aligned bays, lower stacks toward the tracks, and a
     clear dock apron beyond x=100. The forklift aisle x=50..68 stays open. */
  const warehouseRows = [
    { z: 24, heights: [1, 1, 1] },
    { z: 31, heights: [1, 2, 1] },
    { z: 38, heights: [2, 2, 2] },
    { z: 45, heights: [1, 1, 2] }
  ];
  for (const row of warehouseRows) {
    [32, 72, 87].forEach((x, i) => {
      stackColumn(x, row.z, row.heights[i], false, 'struct', 'dim', 'std');
      // Quiet painted corner marks make each grounded storage bay readable.
      const marks = [];
      for (const [cx, sx] of [[x - 0.45, 1], [x + 12.65, -1]]) {
        for (const [cz, sz] of [[row.z - 0.45, 1], [row.z + 3.0, -1]]) {
          seg(marks, cx, 0.025, cz, cx + sx * 1.2, 0.025, cz);
          seg(marks, cx, 0.025, cz, cx, 0.025, cz + sz * 0.65);
        }
      }
      addGround('faint', marks, x + 6.1, 0, row.z + 1.275);
    });
  }
  /* right rows (viewer side of the road, -Z) */
  for (const z of [-21, -27]) {
    let x = 16 + rng() * 10;
    while (x < 165) {
      const n = 1 + Math.floor(rng() * 2);
      x = stackRun(x, z, n, 2, 'struct', 'dim', 'std') + (10 + rng() * 20);
    }
  }
  /* Single-height reserve bays continue the same grid behind the main block. */
  for (const x of [72, 87]) stackColumn(x, 52, 1, false, 'dim', 'faint', 'dim');

  /* --- light poles --- */
  function pole(x, z, h, heads, warm) {
    const o = new Obj(x, h / 2, z);
    const m = o.L('struct'), d = o.L('dim');
    seg(m, x, 0, z, x, h, z);
    o.box(x - 0.32, 0, z - 0.32, x + 0.32, 0.55, z + 0.32, 'dim');
    seg(d, x - 1.5, h - 0.45, z, x + 1.5, h - 0.45, z);
    seg(d, x - 1.1, h - 0.45, z, x, h - 1.4, z);
    seg(d, x + 1.1, h - 0.45, z, x, h - 1.4, z);
    const hx = heads === 3 ? [-1.25, 0, 1.25] : [-1.25, 1.25];
    for (const off of hx) {
      o.box(x + off - 0.28, h - 0.72, z - 0.18, x + off + 0.28, h - 0.45, z + 0.18, 'dim');
      glowsStatic.push({ x: x + off, y: h - 0.6, z: z, r: 0.55, kind: warm ? 'sodium' : 'white', i: warm ? 0.85 : 0.75, phase: rng() * 6, streak: true });
    }
    const fi = fog(dist(x, 0, z));
    lightPools.push({ x, y: h - 0.6, z, r: h * 0.55, i: fi, warm, spill: warm ? 0.7 : 0 });
    lightCones.push({ x, y: h - 0.6, z, r: h * 0.5, i: fi, warm });
    addStatic(o);
  }
  pole(24, 44, 20, 2);     // tall foreground-left mast
  pole(60, -20, 12, 2);
  pole(120, -18, 12, 2);
  pole(185, -14, 12, 2);
  pole(100, 40, 14, 2, true);   // older sodium mast serving the warehouse block
  pole(150, -20, 12, 2);
  pole(250, 8, 13, 3);

  /* --- parked trailers nosed up to the warehouse docks --- */
  for (const pz of [23, 41]) {
    const o = new Obj(120, 2.5, pz + 1.3);
    const b = o.box(113, 1.35, pz, 127.6, 4.2, pz + 2.6, 'struct');
    const near = o.F(b, '-z', 'dim'), far = o.F(b, '+z', 'dim');
    for (let x = 114.2, e = 126.6; x < e; x += 1.55) {
      seg(near, x, 1.35, pz, x, 4.2, pz);
      seg(far, x, 1.35, pz + 2.6, x, 4.2, pz + 2.6);
    }
    const d = o.L('dim');
    seg(d, 115.5, 0, pz + 0.5, 115.5, 1.35, pz + 0.5);
    seg(d, 115.5, 0, pz + 2.1, 115.5, 1.35, pz + 2.1);
    for (const wx of [124.6, 125.9]) {
      wheelPro(o.L('wheel'), wx, 0.5, pz, 0.5);
      wheelPro(o.L('wheel'), wx, 0.5, pz + 2.6, 0.5);
    }
    o.shadow(113, pz, 127.6, pz + 2.6);
    addStatic(o);
  }

  /* --- maintenance building filling the left mid-ground --- */
  {
    const o = new Obj(37, 3, 72);
    const b = o.box(25, 0, 62, 50, 6.5, 82, 'struct');
    const front = o.F(b, '-z', 'dim'), end = o.F(b, '-x', 'dim'), roof = o.F(b, '+y', 'dim');
    for (let x = 27.5; x < 49; x += 4.2) seg(front, x, 0, 62, x, 4.6, 62);      // cladding ribs
    seg(front, 25, 6.1, 62, 50, 6.1, 62);                                       // parapet
    seg(front, 26, 4.8, 62, 49, 4.8, 62);                                       // window band
    seg(front, 26, 5.7, 62, 49, 5.7, 62);
    for (let x = 26; x < 49.5; x += 2.1) seg(front, x, 4.8, 62, x, 5.7, 62);    // mullions
    rectZ(o.F(b, '-z', 'struct'), 61.97, 28, 0, 32.5, 3.8);                     // roll-up door
    for (const dy of [1.25, 2.5]) seg(front, 28, dy, 61.97, 32.5, dy, 61.97);   // door slats
    rectZ(front, 61.97, 34.5, 0, 35.6, 2.2);                                    // person door
    for (const wz of [66, 71, 76]) rectX(end, 24.97, wz, 3.2, wz + 2.4, 4.6);   // end-wall windows
    o.box(30, 6.5, 68, 33, 7.6, 71, 'dim');                                     // roof units
    o.box(40, 6.5, 73, 42.4, 7.4, 75.4, 'dim');
    seg(roof, 45, 6.5, 66, 45, 8.6, 66);                                        // vent stack
    seg(o.L('struct'), 27, 6.5, 79, 27, 9.4, 79);                               // antenna mast
    rectZ(o.F(b, '-z', 'red'), 61.94, 44.8, 4.7, 46.6, 5.9);                    // red mark
    o.shadow(25, 62, 50, 82);
    worker(o, 33.4, 59.6, -Math.PI / 2, 'dim');                                 // crew by the door
    worker(o, 34.6, 59.2, Math.PI * 0.55, 'dim');
    addStatic(o);
    glowsStatic.push({ x: 27, y: 9.5, z: 79, r: 0.3, kind: 'red', i: 0.5, blink: 3.0, phase: 2.4 });
    glowsStatic.push({ x: 30.2, y: 4.1, z: 61.9, r: 0.36, kind: 'sodium', i: 0.75, phase: 3.7 });
    lightPools.push({ x: 30.2, y: 4.1, z: 60.8, r: 3.4, i: fog(dist(30.2, 0, 60.8)) * 0.8, warm: true, spill: 1.3, spillY: 2.5 });
  }

  /* --- parked pickups: crew lot by the maintenance building, a supervisor's truck by the gate --- */
  for (const px of [29.5, 33.4, 37.3]) addStatic(TPL.pickup, px, 0, 55.4, -Math.PI / 2);
  addStatic(TPL.pickup, 139, 0, -29.6, 0);

  /* --- gantry cranes: the working one, and a second far down the corridor --- */
  buildCrane(CRANE.x, null, 1);
  buildCrane(262, { troZ: 7.5, L: 6.2 }, 0.42);   // far crane: faint silhouette behind the headline

  /* --- scattered red ground markers --- */
  for (let i = 0; i < 13; i++) {
    groundDots.push({ x: -10 + rng() * 210, y: 0.06, z: -30 + rng() * 80 });
  }

  buildIllum();
  buildGrid();
  buildStars();
  buildFogBanks();
}

/* ground grid, tiled for distance fog. Each 8 m piece of line takes the lamp light at
   its midpoint, quantized so a tile strokes only a few batches */
function buildGrid() {
  for (let tx = -80; tx < 360; tx += 40) {
    for (let tz = -70; tz < 150; tz += 40) {
      const buckets = new Map();
      const add = (major, x1, z1, x2, z2) => {
        const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
        const lv = Math.round(groundLight(mx, mz, dist(mx, 0, mz)) / 0.12) * 0.12;
        let b = buckets.get(lv);
        if (!b) buckets.set(lv, b = { minor: [], major: [] });
        (major ? b.major : b.minor).push(x1, 0, z1, x2, 0, z2);
      };
      for (let x = tx; x < tx + 40; x += 8) {
        for (let z = tz; z < tz + 40; z += 8) add(x % 20 === 0, x, z, x, z + 8);
      }
      for (let z = tz; z < tz + 40; z += 8) {
        for (let x = tx; x < tx + 40; x += 8) add(z % 20 === 0, x, z, x + 8, z);
      }
      for (const [lv, b] of buckets) {
        addGround('grid', b.minor, tx + 20, 0, tz + 20, lv);
        addGround('gridMaj', b.major, tx + 20, 0, tz + 20, lv);
      }
    }
  }
}

/* static crane frame at column CX; `parked` adds a static trolley/spreader/box for
   the decorative far crane (the working crane draws its own live trolley) */
function buildCrane(CX, parked, dim) {
  dim = dim || 1;
  const legBotHalf = 2.5, legTopHalf = 1.55, yBot = 1.15, yTop = 15.5;
  const legX = fr => {
    const t = (fr - yBot) / (yTop - yBot);
    return legBotHalf + (legTopHalf - legBotHalf) * t;
  };

  for (const zE of [CRANE.z0, CRANE.z1]) {
    const o = new Obj(CX, 8, zE);
    const red = o.L('red'), dimL = o.L('redDim');
    /* tapered chords with full truss lattice (rungs + X bracing) */
    seg(red, CX - legBotHalf, yBot, zE, CX - legTopHalf, yTop, zE);
    seg(red, CX + legBotHalf, yBot, zE, CX + legTopHalf, yTop, zE);
    let prevY = yBot;
    for (let y = yBot + 1.8; y <= yTop + 0.01; y += 1.8) {
      const h = legX(y), ph = legX(prevY);
      seg(red, CX - h, y, zE, CX + h, y, zE);
      seg(dimL, CX - ph, prevY, zE, CX + h, y, zE);
      seg(dimL, CX + ph, prevY, zE, CX - h, y, zE);
      prevY = y;
    }
    /* sill beam + wheel bogies (rim + hub) */
    o.box(CX - 3.3, 0.75, zE - 0.55, CX + 3.3, 1.35, zE + 0.55, 'red', 'red');
    for (const bx of [CX - 2.55, CX + 2.55]) {
      o.box(bx - 0.95, 0.15, zE - 0.42, bx + 0.95, 0.78, zE + 0.42, 'redDim', 'std');
      for (const wx of [bx - 0.48, bx + 0.48]) {
        circleZ(red, wx, 0.5, zE, 0.5, 10);
        circleZ(dimL, wx, 0.5, zE, 0.22, 7);
      }
    }
    if (zE === CRANE.z0) {
      /* access ladder up the near leg, with safety hoops */
      seg(dimL, CX - 2.78, 1.4, zE, CX - 2.78, 15.3, zE);
      seg(dimL, CX - 3.06, 1.4, zE, CX - 3.06, 15.3, zE);
      for (let y = 2.0; y < 15.3; y += 1.35) seg(dimL, CX - 3.06, y, zE, CX - 2.78, y, zE);
      for (let y = 4.5; y < 15; y += 2.7) {
        seg(dimL, CX - 3.35, y, zE - 0.45, CX - 3.35, y, zE + 0.45);
        seg(dimL, CX - 3.35, y, zE - 0.45, CX - 2.6, y, zE - 0.45);
        seg(dimL, CX - 3.35, y, zE + 0.45, CX - 2.6, y, zE + 0.45);
      }
    }
    o.shadow(CX - 3.3, zE - 0.6, CX + 3.3, zE + 0.6, 0, 0.8);
    addStatic(o, 0, 0, 0, 0, dim);
    glowsStatic.push({ x: CX, y: yTop + 0.15, z: zE, r: 0.4, kind: 'red', i: 0.65 * dim, blink: 2.6, phase: zE * 0.4 + CX });
  }

  /* twin girders as lattice trusses + top lacing (walkway cross bars) */
  {
    const o = new Obj(CX, 16.3, 8);
    const red = o.L('red'), dimL = o.L('redDim');
    for (const gx of [CX - 1.5, CX + 1.5]) {
      const b = o.box(gx - 0.42, CRANE.girderY, CRANE.z0 - 0.8, gx + 0.42, 17.2, CRANE.z1 + 0.8, 'red', 'red');
      const faceKey = gx < CX ? '-x' : '+x';
      const face = gx < CX ? gx - 0.42 : gx + 0.42;
      const lat = o.F(b, faceKey, 'redDim');
      let flip = 1;
      for (let z = CRANE.z0 - 0.8; z < CRANE.z1 + 0.79; z += 2.2) {
        seg(lat, face, CRANE.girderY, z, face, 17.2, z);
        seg(lat, face, flip > 0 ? CRANE.girderY : 17.2, z, face, flip > 0 ? 17.2 : CRANE.girderY, z + 2.2);
        flip = -flip;
      }
    }
    for (let z = CRANE.z0; z < CRANE.z1 + 0.5; z += 2.2) seg(dimL, CX - 1.5, 17.2, z, CX + 1.5, 17.2, z);
    /* walkway handrail along the near girder */
    seg(dimL, CX - 2.1, 18.2, CRANE.z0 - 0.6, CX - 2.1, 18.2, CRANE.z1 + 0.6);
    for (let z = CRANE.z0 - 0.6; z <= CRANE.z1 + 0.6; z += 3.3) seg(dimL, CX - 2.1, 17.2, z, CX - 2.1, 18.2, z);
    /* girder end ties */
    for (const z of [CRANE.z0 - 0.8, CRANE.z1 + 0.8]) {
      seg(red, CX - 1.92, CRANE.girderY, z, CX + 1.92, CRANE.girderY, z);
      seg(red, CX - 1.92, 17.2, z, CX + 1.92, 17.2, z);
    }
    /* portal knee braces from legs into the girders */
    for (const zE of [CRANE.z0, CRANE.z1]) {
      const dir = zE === CRANE.z0 ? 1 : -1;
      const h13 = legX(13);
      seg(red, CX - h13, 13, zE, CX - 1.5, CRANE.girderY, zE + dir * 2.4);
      seg(red, CX + h13, 13, zE, CX + 1.5, CRANE.girderY, zE + dir * 2.4);
    }
    /* floodlights slung under the girders */
    /* LED work floods aimed straight down: one over the working track, one over the
       truck pad. They make the crane bay the brightest ground in the yard. */
    for (const fz of [CRANE.z0 + 3, CRANE.z1 - 3]) {
      o.box(CX - 0.35, CRANE.girderY - 0.5, fz - 0.3, CX + 0.35, CRANE.girderY, fz + 0.3, 'redDim', 'std');
      for (const fx of [CX - 1.5, CX + 1.5]) {
        glowsStatic.push({ x: fx, y: CRANE.girderY - 0.6, z: fz, r: 0.46, kind: 'white', i: 0.9 * dim, phase: fz + fx, streak: !parked });
      }
      const fi = fog(dist(CX, 0, fz)) * dim;
      lightPools.push({ x: CX, y: CRANE.girderY - 0.6, z: fz, r: 8.5, i: fi, gain: parked ? 1 : 1.9, spill: parked ? 0 : 1.7, spillY: 2.2 });
      lightCones.push({ x: CX, y: CRANE.girderY - 0.6, z: fz, r: 7.5, i: fi * (parked ? 0.6 : 2.1) });
    }
    lightPools.push({ x: CX, y: CRANE.girderY - 0.6, z: 8, r: 11, i: fog(dist(CX, 0, 8)) * 0.45 * dim });

    /* machinery house toward the +Z end (screen-left): door, vents, railing */
    const hb = o.box(CX - 2.3, 17.2, 13.6, CX + 2.3, 19.35, 17.1, 'red', 'red');
    rectX(o.F(hb, '-x', 'redDim'), CX - 2.31, 14.2, 17.5, 15.2, 18.9);
    const vents = o.F(hb, '+z', 'redDim');
    for (const vy of [18.1, 18.45, 18.8]) seg(vents, CX - 1.5, vy, 17.11, CX - 0.3, vy, 17.11);
    o.box(CX - 1.4, 19.35, 14.3, CX - 0.2, 20.05, 15.5, 'redDim', 'red');
    for (const rz of [13.7, 17.0]) {
      for (const rx of [CX - 2.2, CX + 2.2]) seg(dimL, rx, 19.35, rz, rx, 19.95, rz);
      seg(dimL, CX - 2.2, 19.95, rz, CX + 2.2, 19.95, rz);
    }
    seg(dimL, CX + 1.3, 19.35, 16.4, CX + 1.3, 20.5, 16.4);
    glowsStatic.push({ x: CX + 1.3, y: 20.6, z: 16.4, r: 0.42, kind: 'red', i: 0.8 * dim, blink: 2.6, phase: CX });

    if (parked) {
      /* static trolley, cables, spreader and a hanging box for the far crane */
      const tz = parked.troZ, L = parked.L;
      o.box(CX - 1.3, CRANE.trolleyY, tz - 1.0, CX + 1.3, 15.45, tz + 1.0, 'red', 'red');
      o.box(CX - 0.85, 14.18, tz - 0.5, CX + 0.85, CRANE.trolleyY, tz + 0.5, 'red', 'red');
      const sy = CRANE.trolleyY - L;
      for (const dx of [-1.05, 1.05]) for (const dz of [-0.75, 0.75]) seg(dimL, CX + dx, CRANE.trolleyY + 0.05, tz + dz, CX + dx, sy, tz + dz);
      o.box(CX - 6.2, sy - 0.36, tz - 1.3, CX + 6.2, sy, tz + 1.3, 'red', 'red');
      const bx = new Obj(CX, sy - 1.66, tz);
      container(bx, CX - 6.1, sy - 2.96, tz - 1.28, 12.2, 2.6, 2.56, 1, 'struct', 'dim', 'std');
      addStatic(bx, 0, 0, 0, 0, dim);
    }
    addStatic(o, 0, 0, 0, 0, dim);
  }
}

/* ---------------------------------------------------------------- mountains */

function buildMountains() {
  /* four ranges, far to near. Detail steps up with proximity the way aerial perspective
     lets you read the near range and only silhouettes the far one: the far ridge is a
     crest line, the nearer ones pick up contour strata, hachures on the steep faces,
     branching spurs and comm towers. */
  const layers = [
    { D: 1350, amp: 84, base: 8,   seed: 3.9,  freq: 5.4,  style: 'mount2',    fill: [19, 33, 70], fillB: [13, 24, 54], spurs: 0, bud: 0, contours: 0, hach: 0 },
    { D: 1000, amp: 58,  base: 5,   seed: 11.7, freq: 7.6,  style: 'mount',     fill: [12, 22, 50], fillB: [12, 22, 50], spurs: 1, bud: 1, contours: 1, hach: 1 },
    { D: 780,  amp: 44,  base: 3,   seed: 25.2, freq: 10.4, style: 'mountNear', fill: [8, 15, 36],  fillB: [11, 20, 46], spurs: 2, bud: 2, contours: 2, hach: 2 },
    { D: 640,  amp: 23,  base: 1.5, seed: 40.1, freq: 13.6, style: 'mountNear', fill: [6, 12, 30],  fillB: [11, 20, 46], spurs: 2, bud: 0, contours: 1, hach: 2 }
  ];
  let beaconTotal = 0;
  for (const L of layers) {
    const pts = [];
    for (let az = CAM.yaw - 0.92; az <= CAM.yaw + 0.92; az += 0.0075) {
      const n = ridged(az * L.freq + L.seed, 5);
      const h = L.base + L.amp * Math.pow(n, 1.35);
      pts.push([CAM.x + Math.sin(az) * L.D, h, CAM.z + Math.cos(az) * L.D]);
    }
    const N = pts.length;
    const extra = [], det = [], towers = [];
    /* deterministic wobble so strata and spurs read as terrain, not scaled copies */
    const wob = (i, k) => (vnoise(i * 0.37 + k * 11.3 + L.seed) - 0.5) * L.amp * 0.06;
    /* spur: a ridge falling away from crest point i toward `side`, one bend every two
       samples, each knee a fraction of the local crest height; returns its knee points */
    const spur = (i, side, fracs, arr, y0) => {
      let px = pts[i][0], py = y0 === undefined ? pts[i][1] : y0, pz = pts[i][2];
      const knees = [];
      for (let s = 0; s < fracs.length; s++) {
        const j = i + side * 2 * (s + 1);
        if (j < 0 || j >= N) break;
        const q = pts[j];
        const qy = Math.min(py - L.amp * 0.02, q[1] * fracs[s] + wob(j, s));
        seg(arr, px, py, pz, q[0], qy, q[2]);
        knees.push([j, qy]);
        px = q[0]; py = qy; pz = q[2];
      }
      return knees;
    };

    /* contour strata: bands part-way down each massif, broken at the valleys */
    for (let k = 1; k <= L.contours; k++) {
      const fk = 1 - 0.19 * k;
      let open = false, lx = 0, ly = 0, lz = 0;
      for (let i = 0; i < N; i++) {
        const p = pts[i];
        if (p[1] < L.base + L.amp * 0.3) { open = false; continue; }
        const y = Math.min(p[1] * 0.95, p[1] * fk + wob(i, k + 3));
        if (open) seg(det, lx, ly, lz, p[0], y, p[2]);
        lx = p[0]; ly = y; lz = p[2]; open = true;
      }
    }

    /* hachures: short downhill strokes on the steeper half of the faces */
    if (L.hach) {
      const slopes = [];
      for (let i = 1; i < N - 1; i++) slopes.push(Math.abs(pts[i + 1][1] - pts[i - 1][1]));
      const sorted = slopes.slice().sort((a, b) => a - b);
      const cut = sorted[Math.floor(sorted.length * 0.55)];
      const step = L.hach >= 2 ? 2 : 3;
      for (let i = 2; i < N - 2; i += step) {
        const p = pts[i];
        const ds = pts[i + 1][1] - pts[i - 1][1];
        if (Math.abs(ds) < cut || p[1] < L.base + L.amp * 0.14) continue;
        const q = pts[i + (ds > 0 ? -1 : 1)];                          // downhill neighbour
        const steep = Math.min(1.6, Math.abs(ds) / Math.max(1e-3, cut));
        const len = L.amp * (0.045 + 0.07 * steep) * (0.7 + 0.6 * vnoise(i * 0.9 + L.seed));
        seg(det, p[0], p[1], p[2], p[0] + (q[0] - p[0]) * 0.6, p[1] - len, p[2] + (q[2] - p[2]) * 0.6);
      }
    }

    /* peaks: main spurs (with secondary ribs on the near ranges), short spurs off the
       lesser summits, comm towers with beacons on the tallest */
    if (L.spurs) {
      let layerBeacons = 0, lastPeak = -99, lastMinor = -99;
      for (let i = 4; i < N - 4; i++) {
        const p = pts[i];
        if (!(p[1] > pts[i - 1][1] && p[1] > pts[i + 1][1])) continue;
        if (p[1] > L.amp * 0.36 && i - lastPeak >= 9) {
          lastPeak = i;
          const kl = spur(i, -1, [0.8, 0.56, 0.34], extra);
          const kr = spur(i, 1, [0.8, 0.56, 0.34], extra);
          seg(extra, pts[i - 2][0], pts[i - 2][1] * 0.7, pts[i - 2][2], pts[i + 2][0], pts[i + 2][1] * 0.7, pts[i + 2][2]);
          if (L.spurs >= 2) {
            if (kl.length) spur(kl[0][0], -1, [0.58, 0.4], det, kl[0][1]);
            if (kr.length) spur(kr[0][0], 1, [0.58, 0.4], det, kr[0][1]);
          }
          if (p[1] > L.amp * 0.78 && layerBeacons < L.bud) {
            seg(towers, p[0], p[1], p[2], p[0], p[1] + L.D * 0.014, p[2]);
            seg(extra, p[0] - L.D * 0.004, p[1], p[2], p[0], p[1] + L.D * 0.009, p[2]);
            seg(extra, p[0] + L.D * 0.004, p[1], p[2], p[0], p[1] + L.D * 0.009, p[2]);
            glowsStatic.push({
              x: p[0], y: p[1] + L.D * 0.014, z: p[2], r: L.D * 0.004,
              kind: 'red', i: 0.55, blink: 3.4, phase: beaconTotal * 1.6, noReflect: true
            });
            layerBeacons++;
            beaconTotal++;
          }
        } else if (L.spurs >= 2 && p[1] > L.amp * 0.2 && i - lastMinor >= 5 && i - lastPeak >= 4) {
          lastMinor = i;
          spur(i, -1, [0.72, 0.5], det);
          spur(i, 1, [0.72, 0.5], det);
        }
      }
    }
    mountains.push({ pts, style: L.style, fill: L.fill, fillB: L.fillB,
      extra: new Float32Array(extra), det: new Float32Array(det), towers: new Float32Array(towers) });
  }
}

function strokeSegs(a, style) {
  if (!a.length) return;
  ctx.beginPath();
  for (let i = 0; i < a.length; i += 6) pathSeg(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], a[i + 5]);
  strokeStyled(style, 1);
}

function drawMountains() {
  for (let li = 0; li < mountains.length; li++) {
    const L = mountains[li];
    const pts = L.pts;
    let topY = 1e9, baseY = -1e9, sumY = 0, first = true, n = 0;
    ctx.beginPath();
    for (const p of pts) {
      const s = projPoint(p[0], p[1], p[2]);
      if (!s) continue;
      if (first) { ctx.moveTo(s[0], s[1]); first = false; } else ctx.lineTo(s[0], s[1]);
      if (s[1] < topY) topY = s[1];
      sumY += s[1];
      n++;
    }
    if (n < 2) continue;
    const e = pts[pts.length - 1], s0 = pts[0];
    const eb = projPoint(e[0], -3, e[2]), sb = projPoint(s0[0], -3, s0[2]);
    if (eb && sb) { ctx.lineTo(eb[0], eb[1]); ctx.lineTo(sb[0], sb[1]); baseY = Math.max(eb[1], sb[1]); }
    ctx.closePath();
    /* valley mist pooled against the farther range: lifts its lower slopes so this
       ridge reads in front of it (fillRect leaves the pending path untouched) */
    if (li > 0 && baseY > topY) {
      const midY = sumY / n;
      const y0 = midY - (baseY - midY) * 0.5;
      const mist = ctx.createLinearGradient(0, y0, 0, baseY);
      mist.addColorStop(0, 'rgba(34,54,104,0)');
      mist.addColorStop(1, 'rgba(34,54,104,0.5)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = mist;
      ctx.fillRect(0, y0, W, baseY - y0);
    }
    const g = ctx.createLinearGradient(0, topY, 0, baseY > topY ? baseY : topY + 40);
    g.addColorStop(0, 'rgb(' + L.fill.join(',') + ')');
    g.addColorStop(1, 'rgb(' + L.fillB.join(',') + ')');
    ctx.fillStyle = g;
    ctx.globalAlpha = 1;
    ctx.fill();
    /* crest line, then the face detail beneath it */
    ctx.beginPath();
    for (let i = 1; i < pts.length; i++) {
      pathSeg(pts[i - 1][0], pts[i - 1][1], pts[i - 1][2], pts[i][0], pts[i][1], pts[i][2]);
    }
    strokeStyled(L.style, 1);
    strokeSegs(L.det, 'mountDet');
    strokeSegs(L.extra, 'mount2');
    strokeSegs(L.towers, L.style);
  }
}

/* ---------------------------------------------------------------- sky */

function buildStars() {
  const R = 1500;
  for (let i = 0; i < 85; i++) {
    const az = CAM.yaw + (rng() - 0.5) * 2.2;
    const el = 0.05 + rng() * 0.65;
    stars.push({
      x: CAM.x + R * Math.sin(az) * Math.cos(el),
      y: CAM.y + R * Math.sin(el),
      z: CAM.z + R * Math.cos(az) * Math.cos(el),
      s: rng() < 0.16 ? 2 : 1,
      a: 0.25 + rng() * 0.55,
      tw: 0.5 + rng() * 2,
      ph: rng() * 6.3,
      red: rng() < 0.06,
      bright: rng() < 0.05
    });
  }
  /* denser band low over the mountain ridges */
  for (let i = 0; i < 35; i++) {
    const az = CAM.yaw + (rng() - 0.5) * 2.2;
    const el = 0.04 + rng() * 0.18;
    stars.push({
      x: CAM.x + R * Math.sin(az) * Math.cos(el),
      y: CAM.y + R * Math.sin(el),
      z: CAM.z + R * Math.cos(az) * Math.cos(el),
      s: 1,
      a: 0.18 + rng() * 0.42,
      tw: 0.5 + rng() * 2,
      ph: rng() * 6.3,
      red: rng() < 0.08,
      bright: false
    });
  }
}

const MOON = { az: CAM.yaw - 0.41, el: 0.11, R: 1500, r: 18 };

/* moon phase from the visitor's clock: fraction of the synodic month elapsed since the
   reference new moon of 2000-01-06 18:14 UTC (0 new, 0.25 first quarter, 0.5 full,
   0.75 last quarter). ?moon=0.xx forces a phase for checking the drawing. */
const SYNODIC_DAYS = 29.530588853;
function moonPhaseAt(date) {
  const p = ((date.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000 / SYNODIC_DAYS) % 1;
  return p < 0 ? p + 1 : p;
}
const moonQ = /[?&]moon=([\d.]+)/.exec(location.search);
let moonPhase = moonQ ? ((parseFloat(moonQ[1]) % 1) + 1) % 1 : moonPhaseAt(new Date());

/* path of the sunlit part of the disc: the lit limb plus the terminator half-ellipse.
   Waxing moons are lit on the right, waning on the left; `rot` tips the terminator to
   line up with the wire globe's axis */
function moonLitPath(cx, cy, rs, phase, rot) {
  const t = Math.cos(phase * Math.PI * 2);   // +1 new … -1 full
  const dir = phase < 0.5 ? 1 : -1;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.arc(0, 0, rs, -Math.PI / 2, Math.PI / 2, dir < 0);
  ctx.ellipse(0, 0, Math.max(0.01, rs * Math.abs(t)), rs, 0, Math.PI / 2, -Math.PI / 2, dir * t > 0);
  ctx.closePath();
  ctx.restore();
}

function drawSky(t) {
  /* stars */
  for (const s of stars) {
    const p = projPoint(s.x, s.y, s.z);
    if (!p) continue;
    const tw = REDUCED ? 1 : 0.7 + 0.3 * Math.sin(t * s.tw + s.ph);
    ctx.globalAlpha = s.a * tw;
    ctx.fillStyle = s.red ? '#ff4545' : '#cfe0ff';
    ctx.fillRect(p[0], p[1], s.s, s.s);
    if (s.bright) {
      ctx.globalAlpha = 0.35 * tw;
      ctx.drawImage(GLOW_WHITE, p[0] - 5, p[1] - 5, 11, 11);
    }
  }
  /* moon: wire sphere with a soft halo, low over the range. The sunlit part of the disc
     follows tonight's phase; the rest stays as faint earthshine under the wire */
  {
    const cx = CAM.x + Math.sin(MOON.az) * Math.cos(MOON.el) * MOON.R;
    const cy = CAM.y + Math.sin(MOON.el) * MOON.R;
    const cz = CAM.z + Math.cos(MOON.az) * Math.cos(MOON.el) * MOON.R;
    const p = projPoint(cx, cy, cz);
    if (p) {
      const rs = focal * MOON.r / p[2];
      const lit = (1 - Math.cos(moonPhase * Math.PI * 2)) / 2;   // illuminated fraction
      const tilt = -0.42;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.12 + 0.32 * lit;
      ctx.drawImage(GLOW_WHITE, p[0] - rs * 3.2, p[1] - rs * 3.2, rs * 6.4, rs * 6.4);
      ctx.globalCompositeOperation = 'source-over';
      ctx.beginPath();
      ctx.arc(p[0], p[1], rs, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(180,198,255,0.07)';
      ctx.globalAlpha = 1;
      ctx.fill();
      moonLitPath(p[0], p[1], rs, moonPhase, -tilt);
      ctx.fillStyle = 'rgba(205,220,255,0.32)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p[0], p[1], rs, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgb(205,218,255)';
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.34;
      ctx.stroke();
      // Surface relief is clipped to the illuminated disc; the dark limb keeps earthshine.
      ctx.save();
      moonLitPath(p[0], p[1], rs, moonPhase, -tilt);
      ctx.clip();
      const lunar = mulberry32(1969);
      for (let i = 0; i < 34; i++) {
        const u = (lunar() - 0.5) * 1.6, v = (lunar() - 0.5) * 1.6;
        const r = rs * (0.025 + lunar() * 0.11);
        ctx.globalAlpha = 0.12 + lunar() * 0.16;
        ctx.fillStyle = i % 3 ? '#51627e' : '#dae0e5';
        ctx.beginPath(); ctx.ellipse(p[0] + u * rs, p[1] + v * rs, r, r * 0.75, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
}

/* ---------------------------------------------------------------- vehicle templates (local coords, facing +X) */

function buildTruckTemplate(kind) {
  const o = new Obj(0, 2, 0);
  const det = o.L('vehDim'), whl = o.L('wheel');
  /* ---- tractor: hood, grille, bumper, fenders */
  const hood = o.box(6.9, 1.1, -1.05, 9.4, 2.45, 1.05, 'veh');
  const grille = o.F(hood, '+x', 'vehDim');
  rectX(grille, 9.41, -0.78, 1.32, 0.78, 2.32);
  seg(grille, 9.41, 1.62, -0.78, 9.41, 1.62, 0.78);
  seg(grille, 9.41, 1.92, -0.78, 9.41, 1.92, 0.78);
  seg(o.F(hood, '+y', 'vehDim'), 8.2, 2.45, -1.05, 8.2, 2.45, 1.05);          // hood seam
  o.box(9.45, 0.62, -1.18, 9.72, 1.12, 1.18, 'veh');                            // bumper
  arcZ(det, 7.85, 0.6, -1.12, 0.8, 8, 0.3, Math.PI - 0.3);                     // front fenders
  arcZ(det, 7.85, 0.6, 1.12, 0.8, 8, 0.3, Math.PI - 0.3);
  /* cab */
  const cab = o.box(5.1, 1.0, -1.28, 6.9, 3.45, 1.28, 'veh');
  const ws = o.F(cab, '+x', 'vehDim');
  seg(ws, 6.9, 2.5, -1.12, 6.9, 3.28, -1.02);                                   // windshield
  seg(ws, 6.9, 2.5, 1.12, 6.9, 3.28, 1.02);
  seg(ws, 6.9, 2.5, -1.12, 6.9, 2.5, 1.12);
  seg(ws, 6.9, 3.28, -1.02, 6.9, 3.28, 1.02);
  const dR = o.F(cab, '+z', 'vehDim'), dL = o.F(cab, '-z', 'vehDim');
  rectZ(dR, 1.29, 5.5, 2.5, 6.55, 3.2);                                         // door windows
  rectZ(dL, -1.29, 5.5, 2.5, 6.55, 3.2);
  seg(dL, 5.85, 1.15, -1.29, 5.85, 3.1, -1.29);                                 // door seams
  seg(dR, 5.85, 1.15, 1.29, 5.85, 3.1, 1.29);
  seg(det, 6.0, 0.72, -1.32, 6.7, 0.72, -1.32);                                 // cab steps
  seg(det, 6.0, 0.72, 1.32, 6.7, 0.72, 1.32);
  for (const s of [-1, 1]) {                                                    // mirrors
    seg(det, 6.92, 2.45, 1.28 * s, 7.1, 2.95, 1.62 * s);
    seg(det, 7.1, 2.6, 1.62 * s, 7.1, 3.05, 1.62 * s);
  }
  /* roof fairing bridging the cab to trailer height */
  for (const s of [-1, 1]) {
    seg(det, 6.85, 3.45, 1.02 * s, 5.5, 4.15, 0.92 * s);
    seg(det, 5.5, 4.15, 0.92 * s, 5.12, 3.45, 0.92 * s);
  }
  seg(det, 5.5, 4.15, -0.92, 5.5, 4.15, 0.92);
  for (const s of [-1.22, 1.22]) {                                              // twin stacks + shields
    seg(det, 5.2, 3.45, s, 5.2, 4.6, s);
    seg(det, 5.03, 3.45, s, 5.03, 4.3, s);
  }
  o.box(5.5, 0.5, -1.32, 7.2, 1.05, -0.98, 'vehDim');                           // fuel tanks
  o.box(5.5, 0.5, 0.98, 7.2, 1.05, 1.32, 'vehDim');
  seg(det, -1.2, 0.98, -0.9, 5.1, 0.98, -0.9);                                  // frame rails
  seg(det, -1.2, 0.98, 0.9, 5.1, 0.98, 0.9);
  o.box(2.2, 1.02, -0.75, 3.6, 1.24, 0.75, 'vehDim');                           // fifth wheel
  const wheels = [
    { x: 7.85, y: 0.6, z: -1.15, r: 0.6 }, { x: 7.85, y: 0.6, z: 1.15, r: 0.6 },
    { x: 4.5, y: 0.55, z: -1.15, r: 0.55 }, { x: 4.5, y: 0.55, z: 1.15, r: 0.55 },
    { x: 3.2, y: 0.55, z: -1.15, r: 0.55 }, { x: 3.2, y: 0.55, z: 1.15, r: 0.55 },
    { x: -6.5, y: 0.5, z: -1.15, r: 0.5 }, { x: -6.5, y: 0.5, z: 1.15, r: 0.5 },
    { x: -7.7, y: 0.5, z: -1.15, r: 0.5 }, { x: -7.7, y: 0.5, z: 1.15, r: 0.5 }
  ];
  o.lightsF = [[9.74, 0.95, -0.85], [9.74, 0.95, 0.85]];
  o.lightsM = [[6.92, 3.52, -0.45], [6.92, 3.56, 0], [6.92, 3.52, 0.45]];   // cab roof markers
  if (kind === 'chassis') {
    /* ---- skeletal container chassis with a 40' box locked on */
    for (const sz of [-0.55, 0.55]) {
      seg(det, -9.3, 1.15, sz, 3.9, 1.15, sz);                                  // spine rails
      seg(det, -9.3, 0.95, sz, 3.9, 0.95, sz);
      seg(det, 3.9, 1.15, sz, 4.6, 1.32, sz);                                   // gooseneck
      seg(det, -9.3, 0.95, sz, -9.3, 1.15, sz);
    }
    for (const cx of [-9.0, -6.2, -3.4, -0.6, 2.2]) seg(det, cx, 1.15, -0.55, cx, 1.15, 0.55);
    for (const px of [-8.8, 3.2]) for (const pz of [-1.2, 1.2]) {              // twist-lock posts
      seg(det, px, 1.15, pz * 0.46, px, 1.3, pz);
    }
    o.box(-8.4, 0.5, -1.0, -5.9, 0.95, 1.0, 'vehDim');                          // rear bogie frame
    seg(det, -9.25, 0.55, -0.95, -9.25, 1.15, -0.95);                           // underride guard
    seg(det, -9.25, 0.55, 0.95, -9.25, 1.15, 0.95);
    seg(det, -9.25, 0.55, -0.95, -9.25, 0.55, 0.95);
    seg(det, -0.6, 0.55, -0.98, -0.6, 0.95, -0.98);                             // landing gear
    seg(det, -0.6, 0.55, 0.98, -0.6, 0.95, 0.98);
    rectZ(det, -1.18, -8.5, 0.55, -8.1, 0.95);                                  // mud flaps
    rectZ(det, 1.18, -8.5, 0.55, -8.1, 0.95);
    container(o, -8.9, 1.3, -1.28, 12.2, 2.6, 2.56, 2, 'veh', 'vehDim', 'std');
    o.lightsR = [[-9.35, 1.0, -0.9], [-9.35, 1.0, 0.9]];
    o.lightsRM = [[-8.92, 3.95, -1.22], [-8.92, 3.95, 1.22]];
    for (const w of wheels) wheelPro(whl, w.x, w.y, w.z, w.r);
    o.wheels = wheels;
    o.shadow(-9.3, -1.3, 9.7, 1.3);
    return o.done();
  }
  /* ---- box trailer */
  const tr = o.box(-9.3, 1.5, -1.3, 4.4, 4.35, 1.3, 'veh');
  const sL = o.F(tr, '-z', 'vehDim'), sR = o.F(tr, '+z', 'vehDim');
  for (let x = -8.75; x < 4.1; x += 1.2) {                                      // corrugation ribs
    seg(sL, x, 1.64, -1.3, x, 4.21, -1.3);
    seg(sR, x, 1.64, 1.3, x, 4.21, 1.3);
  }
  for (const [s, arr] of [[-1.3, sL], [1.3, sR]]) {                             // top/bottom rails
    seg(arr, -9.1, 1.64, s, 4.2, 1.64, s);
    seg(arr, -9.1, 4.21, s, 4.2, 4.21, s);
  }
  const rr = o.F(tr, '-x', 'vehDim');
  rectX(rr, -9.31, -1.12, 1.66, 1.12, 4.18);                                    // rear door frame
  for (const fz of [-0.82, -0.32, 0.32, 0.82]) seg(rr, -9.31, 1.72, fz, -9.31, 4.12, fz); // lock rods
  seg(rr, -9.31, 2.65, -0.5, -9.31, 2.65, 0.5);                                 // rod handles
  seg(det, -9.2, 0.55, -0.95, -9.2, 1.5, -0.95);                                // underride guard
  seg(det, -9.2, 0.55, 0.95, -9.2, 1.5, 0.95);
  seg(det, -9.2, 0.55, -0.95, -9.2, 0.55, 0.95);
  seg(det, -0.6, 0.55, -0.98, -0.6, 1.5, -0.98);                                // landing gear
  seg(det, -0.6, 0.55, 0.98, -0.6, 1.5, 0.98);
  seg(det, -0.6, 0.92, -0.98, -0.6, 0.92, 0.98);
  rectZ(det, -1.18, -8.5, 0.55, -8.1, 1.5);                                     // mud flaps
  rectZ(det, 1.18, -8.5, 0.55, -8.1, 1.5);
  for (const w of wheels) wheelPro(whl, w.x, w.y, w.z, w.r);
  o.wheels = wheels;
  o.lightsR = [[-9.35, 1.75, -1.15], [-9.35, 1.75, 1.15]];
  o.lightsRM = [[-9.32, 4.26, -1.22], [-9.32, 4.26, 1.22]];                // trailer top markers
  o.shadow(-9.3, -1.3, 9.7, 1.3);
  return o.done();
}

function buildLocoTemplate() {
  const o = new Obj(0, 2, 0);
  const veh = o.L('veh'), det = o.L('vehDim'), whl = o.L('wheel');
  /* frame deck + pilots (plow front) */
  o.box(-9.5, 1.0, -1.5, 9.5, 1.35, 1.5, 'veh');
  seg(veh, 9.5, 1.0, -1.5, 10.05, 0.35, -1.1);
  seg(veh, 9.5, 1.0, 1.5, 10.05, 0.35, 1.1);
  seg(veh, 10.05, 0.35, -1.1, 10.05, 0.35, 1.1);
  seg(det, 9.5, 1.0, 0, 10.05, 0.35, 0);
  seg(veh, -9.5, 1.0, -1.5, -9.9, 0.45, -1.15);
  seg(veh, -9.5, 1.0, 1.5, -9.9, 0.45, 1.15);
  seg(veh, -9.9, 0.45, -1.15, -9.9, 0.45, 1.15);
  /* corner steps */
  for (const sx of [9.2, -9.2]) {
    const d = sx > 0 ? 0.45 : -0.45;
    for (const sz of [-1.46, 1.46]) {
      seg(det, sx, 0.55, sz, sx + d, 0.55, sz);
      seg(det, sx, 0.85, sz, sx + d * 0.7, 0.85, sz);
    }
  }
  /* long hood with panel seams + radiator grilles */
  const hood = o.box(-8.9, 1.35, -1.3, 3.2, 3.75, 1.3, 'veh');
  const hL = o.F(hood, '-z', 'vehDim'), hR = o.F(hood, '+z', 'vehDim'), hT = o.F(hood, '+y', 'vehDim');
  for (let x = -7.4; x < 3; x += 1.75) {
    seg(hL, x, 1.5, -1.3, x, 3.6, -1.3);
    seg(hR, x, 1.5, 1.3, x, 3.6, 1.3);
  }
  for (let i = 0; i < 5; i++) {
    seg(hL, -8.6 + i * 0.32, 2.85, -1.3, -8.35 + i * 0.32, 3.55, -1.3);
    seg(hR, -8.6 + i * 0.32, 2.85, 1.3, -8.35 + i * 0.32, 3.55, 1.3);
  }
  o.box(-6.6, 3.75, -0.95, -4.4, 4.18, 0.95, 'vehDim');                         // dynamic brake blister
  circleY(hT, -7.95, 3.78, 0, 0.78, 10);                                        // roof fans
  circleY(hT, -2.9, 3.78, 0, 0.72, 10);
  circleY(hT, -1.35, 3.78, 0, 0.72, 10);
  o.box(0.5, 3.75, -0.32, 1.15, 4.2, 0.32, 'vehDim');                           // exhaust stack
  /* cab: split windshield, side windows, horn */
  const cab = o.box(3.2, 1.35, -1.5, 5.9, 4.3, 1.5, 'veh');
  const cw = o.F(cab, '+x', 'vehDim');
  seg(cw, 5.9, 3.3, -1.28, 5.9, 4.08, -1.18);
  seg(cw, 5.9, 3.3, 1.28, 5.9, 4.08, 1.18);
  seg(cw, 5.9, 3.3, 0, 5.9, 4.08, 0);
  seg(cw, 5.9, 3.3, -1.28, 5.9, 3.3, 1.28);
  seg(cw, 5.9, 4.08, -1.18, 5.9, 4.08, 1.18);
  rectZ(o.F(cab, '+z', 'vehDim'), 1.51, 3.6, 3.05, 4.75, 3.8);
  rectZ(o.F(cab, '-z', 'vehDim'), -1.51, 3.6, 3.05, 4.75, 3.8);
  o.box(4.3, 4.3, -0.28, 4.95, 4.55, 0.28, 'vehDim');                           // horn cluster
  /* nose (short hood) with number board */
  const nose = o.box(5.9, 1.35, -1.15, 8.9, 2.6, 1.15, 'veh');
  rectX(o.F(nose, '+x', 'vehDim'), 8.91, -0.55, 2.12, 0.55, 2.5);
  o.box(6.15, 2.6, -0.85, 7.35, 2.95, 0.85, 'vehDim');
  /* handrails with stanchions */
  for (const s of [-1.44, 1.44]) {
    seg(det, -9.3, 2.1, s, 9.3, 2.1, s);
    for (let x = -9.0; x <= 9.2; x += 1.85) seg(det, x, 1.35, s, x, 2.1, s);
  }
  /* chamfered fuel tank */
  o.box(-2.4, 0.5, -1.12, 2.4, 1.0, 1.12, 'vehDim');
  seg(det, -2.4, 0.5, -1.12, -2.9, 0.78, -1.12);
  seg(det, 2.4, 0.5, -1.12, 2.9, 0.78, -1.12);
  seg(det, -2.4, 0.5, 1.12, -2.9, 0.78, 1.12);
  seg(det, 2.4, 0.5, 1.12, 2.9, 0.78, 1.12);
  /* bogies: shaped sideframes + 3 axles each, rim + hub */
  const wheels = [];
  for (const bc of [-5.2, 4.9]) {
    for (const s of [-1.32, 1.32]) {
      seg(det, bc - 2.0, 0.9, s, bc + 2.0, 0.9, s);
      seg(det, bc - 2.0, 0.9, s, bc - 1.6, 0.42, s);
      seg(det, bc + 2.0, 0.9, s, bc + 1.6, 0.42, s);
      seg(det, bc - 1.6, 0.42, s, bc + 1.6, 0.42, s);
    }
    for (const dx of [-1.4, 0, 1.4]) {
      wheels.push({ x: bc + dx, y: 0.67, z: -0.86, r: 0.62 }, { x: bc + dx, y: 0.67, z: 0.86, r: 0.62 });
    }
  }
  for (const w of wheels) wheelPro(whl, w.x, w.y, w.z, w.r, 0.24);
  o.wheels = wheels;
  o.lightsF = [[8.92, 2.35, -0.28], [8.92, 2.35, 0.28], [9.7, 1.15, -0.88], [9.7, 1.15, 0.88]];
  o.lightsR = [[-9.55, 3.2, 0]];
  o.shadow(-9.9, -1.5, 10.05, 1.5);
  return o.done();
}

function buildWellcarTemplate(loaded) {
  const o = new Obj(0, 1.5, 0);
  const veh = o.L('veh'), det = o.L('vehDim'), whl = o.L('wheel');
  /* lattice side sills: chords + posts + alternating diagonals */
  for (const s of [-1.3, 1.3]) {
    seg(veh, -7.6, 1.78, s, 7.6, 1.78, s);
    seg(veh, -7.6, 0.62, s, 7.6, 0.62, s);
    seg(veh, -7.6, 0.62, s, -7.6, 1.78, s);
    seg(veh, 7.6, 0.62, s, 7.6, 1.78, s);
    let flip = 1;
    for (let x = -6.2; x < 6.3; x += 1.55) {
      seg(det, x, 0.62, s, x, 1.78, s);
      seg(det, x, flip > 0 ? 0.62 : 1.78, s, x + 1.55, flip > 0 ? 1.78 : 0.62, s);
      flip = -flip;
    }
  }
  /* end cross members + couplers + brake wheel */
  for (const ex of [-7.6, 7.6]) {
    seg(veh, ex, 1.78, -1.3, ex, 1.78, 1.3);
    seg(veh, ex, 0.62, -1.3, ex, 0.62, 1.3);
    seg(det, ex, 1.05, 0, ex + (ex > 0 ? 0.75 : -0.75), 1.05, 0);
  }
  circleX(det, -7.68, 2.15, 0.8, 0.34, 8);
  seg(det, -7.68, 1.78, 0.8, -7.68, 2.15, 0.8);
  /* bogies + wheels with hubs */
  for (const bc of [-6.3, 6.3]) {
    for (const s of [-1.12, 1.12]) {
      seg(det, bc - 1.15, 0.82, s, bc + 1.15, 0.82, s);
      seg(det, bc - 1.15, 0.82, s, bc - 0.85, 0.4, s);
      seg(det, bc + 1.15, 0.82, s, bc + 0.85, 0.4, s);
      seg(det, bc - 0.85, 0.4, s, bc + 0.85, 0.4, s);
    }
  }
  const wheels = [];
  for (const bx of [-7.0, -5.6, 5.6, 7.0]) {
    wheels.push({ x: bx, y: 0.55, z: -0.86, r: 0.5 }, { x: bx, y: 0.55, z: 0.86, r: 0.5 });
  }
  for (const w of wheels) wheelPro(whl, w.x, w.y, w.z, w.r, 0.24);
  o.wheels = wheels;
  if (loaded) container(o, -6.1, 0.75, -1.28, 12.2, 2.6, 2.56, 2, 'veh', 'vehDim', 'std');
  o.containerTintOnly = true;
  o.shadow(-7.6, -1.3, 7.6, 1.3);
  return o.done();
}

function buildForkliftTemplate() {
  const o = new Obj(0, 1, 0);
  const det = o.L('vehDim'), whl = o.L('wheel');
  /* body + counterweight */
  o.box(-1.7, 0.35, -0.75, 0.8, 1.35, 0.75, 'veh');
  o.box(-2.15, 0.45, -0.68, -1.7, 1.2, 0.68, 'veh');
  seg(det, -2.15, 1.2, -0.68, -1.7, 1.35, -0.68);
  seg(det, -2.15, 1.2, 0.68, -1.7, 1.35, 0.68);
  /* seat + steering column */
  o.box(-1.15, 1.35, -0.35, -0.45, 1.78, 0.35, 'vehDim');
  seg(det, -0.25, 1.35, 0, -0.08, 1.72, 0);
  /* overhead guard: posts + top frame + slats */
  for (const gp of [[0.55, -0.62], [0.55, 0.62], [-1.05, -0.62], [-1.05, 0.62]]) {
    seg(det, gp[0], 1.35, gp[1], gp[0], 2.5, gp[1]);
  }
  seg(det, 0.55, 2.5, -0.62, 0.55, 2.5, 0.62);
  seg(det, -1.05, 2.5, -0.62, -1.05, 2.5, 0.62);
  seg(det, 0.55, 2.5, -0.62, -1.05, 2.5, -0.62);
  seg(det, 0.55, 2.5, 0.62, -1.05, 2.5, 0.62);
  seg(det, 0.0, 2.5, -0.62, 0.0, 2.5, 0.62);
  seg(det, -0.55, 2.5, -0.62, -0.55, 2.5, 0.62);
  /* mast: outer uprights + inner rails + crossbars + tilt cylinders */
  const veh = o.L('veh');
  seg(veh, 0.92, 0.12, -0.55, 0.92, 3.2, -0.55);
  seg(veh, 0.92, 0.12, 0.55, 0.92, 3.2, 0.55);
  seg(det, 0.8, 0.12, -0.4, 0.8, 3.05, -0.4);
  seg(det, 0.8, 0.12, 0.4, 0.8, 3.05, 0.4);
  for (const my of [0.8, 1.6, 2.4, 3.2]) seg(det, 0.92, my, -0.55, 0.92, my, 0.55);
  seg(det, -0.2, 0.6, -0.66, 0.85, 1.1, -0.55);
  seg(det, -0.2, 0.6, 0.66, 0.85, 1.1, 0.55);
  const wheels = [
    { x: 0.45, y: 0.45, z: -0.72, r: 0.45 }, { x: 0.45, y: 0.45, z: 0.72, r: 0.45 },
    { x: -1.45, y: 0.36, z: -0.6, r: 0.36 }, { x: -1.45, y: 0.36, z: 0.6, r: 0.36 }
  ];
  for (const w of wheels) wheelPro(whl, w.x, w.y, w.z, w.r);
  o.wheels = wheels;
  o.beacon = [-1.05, 2.62, 0];
  o.shadow(-2.15, -0.75, 2.2, 0.75);
  /* driver */
  worker(o, -0.8, 0, 0, 'vehDim');
  return o.done();
}

/* fork carriage (translated to mast height per frame): backrest + fork blades */
const TPL_CARR = (() => {
  const o = new Obj(1, 0.5, 0);
  const carr = o.L('veh');
  rectX(carr, 0.88, -0.55, 0.12, 0.55, 1.18);
  seg(carr, 0.88, 0.12, -0.18, 0.88, 1.18, -0.18);
  seg(carr, 0.88, 0.12, 0.18, 0.88, 1.18, 0.18);
  for (const fz of [-0.4, 0.4]) {
    seg(carr, 0.88, 0.55, fz, 1.0, 0.1, fz);
    seg(carr, 1.0, 0.1, fz, 2.18, 0.1, fz);
  }
  return o.done();
})();

/* palletised crate load with strapping cross, riding on the forks */
const TPL_LOAD = (() => {
  const o = new Obj(1.6, 0.7, 0);
  const a = o.L('veh');
  seg(a, 1.02, 0.18, -0.55, 2.14, 0.18, -0.55);
  seg(a, 1.02, 0.18, 0.55, 2.14, 0.18, 0.55);
  const b = o.box(1.05, 0.26, -0.52, 2.11, 1.3, 0.52, 'veh');
  const st = o.F(b, '-z', 'vehDim');
  seg(st, 1.05, 0.26, -0.52, 2.11, 1.3, -0.52);
  seg(st, 1.05, 1.3, -0.52, 2.11, 0.26, -0.52);
  return o.done();
})();

/* yard truck with skeletal container chassis — origin at the container centre, facing +X */
function buildYardTruckTemplate() {
  const o = new Obj(2, 1.5, 0);
  const veh = o.L('veh'), det = o.L('vehDim'), whl = o.L('wheel');
  /* skeletal chassis: spine rails + cross members + gooseneck */
  for (const s of [-0.55, 0.55]) {
    seg(veh, -6.6, 1.15, s, 6.6, 1.15, s);
    seg(det, -6.6, 0.95, s, 6.6, 0.95, s);
    seg(veh, 6.6, 1.15, s, 7.4, 1.32, s);
  }
  for (const cx of [-6.3, -3.2, 0, 3.2, 6.3]) seg(det, cx, 1.15, -0.55, cx, 1.15, 0.55);
  for (const px of [-6.1, 6.1]) {                              // twist-lock posts
    seg(det, px, 1.15, -0.6, px, 1.34, -0.6);
    seg(det, px, 1.15, 0.6, px, 1.34, 0.6);
  }
  o.box(-6.0, 0.5, -1.0, -3.9, 0.95, 1.0, 'vehDim');            // rear bogie frame
  seg(det, -6.55, 0.55, -0.9, -6.55, 1.15, -0.9);              // underrun
  seg(det, -6.55, 0.55, 0.9, -6.55, 1.15, 0.9);
  /* cab-over tractor */
  const cab = o.box(9.3, 0.95, -1.2, 11.5, 3.3, 1.2, 'veh');
  rectX(o.F(cab, '+x', 'vehDim'), 11.51, -0.95, 1.85, 0.95, 3.0);   // windshield
  rectZ(o.F(cab, '+z', 'vehDim'), 1.21, 9.7, 1.9, 10.9, 2.75);      // side windows
  rectZ(o.F(cab, '-z', 'vehDim'), -1.21, 9.7, 1.9, 10.9, 2.75);
  seg(det, 9.3, 3.3, -0.9, 9.3, 4.05, -0.9);                   // exhaust
  o.box(7.2, 0.85, -1.0, 11.6, 1.12, 1.0, 'vehDim');            // tractor frame
  o.box(7.5, 1.12, -0.8, 9.0, 1.34, 0.8, 'vehDim');             // fifth wheel
  seg(veh, 11.65, 0.7, -1.1, 11.65, 0.7, 1.1);                 // bumper
  const wheels = [
    { x: 10.7, y: 0.55, z: -1.05, r: 0.55 }, { x: 10.7, y: 0.55, z: 1.05, r: 0.55 },
    { x: 8.2, y: 0.55, z: -1.05, r: 0.55 }, { x: 8.2, y: 0.55, z: 1.05, r: 0.55 },
    { x: -4.4, y: 0.5, z: -1.05, r: 0.5 }, { x: -4.4, y: 0.5, z: 1.05, r: 0.5 },
    { x: -5.6, y: 0.5, z: -1.05, r: 0.5 }, { x: -5.6, y: 0.5, z: 1.05, r: 0.5 }
  ];
  for (const w of wheels) wheelPro(whl, w.x, w.y, w.z, w.r);
  o.wheels = wheels;
  o.lightsF = [[11.7, 1.05, -0.85], [11.7, 1.05, 0.85]];
  o.lightsR = [[-6.6, 1.1, -0.6], [-6.6, 1.1, 0.6]];
  o.beacon = [10.4, 3.42, 0];
  o.shadow(-6.6, -1.1, 11.7, 1.1);
  return o.done();
}

/* crew-cab pickup, parked — facing +X */
function buildPickupTemplate() {
  const o = new Obj(0, 0.9, 0);
  const det = o.L('dim'), whl = o.L('wheel');
  o.box(1.15, 0.55, -0.95, 2.75, 1.15, 0.95, 'struct');                        // hood
  const cab = o.box(-0.55, 0.55, -1.0, 1.15, 1.85, 1.0, 'struct');             // cab
  rectX(o.F(cab, '+x', 'dim'), 1.151, -0.85, 1.2, 0.85, 1.72);                 // windshield
  rectZ(o.F(cab, '-z', 'dim'), -1.001, -0.4, 1.2, 1.0, 1.7);                   // side glass
  rectZ(o.F(cab, '+z', 'dim'), 1.001, -0.4, 1.2, 1.0, 1.7);
  seg(o.F(cab, '-z', 'dim'), 0.3, 0.6, -1.001, 0.3, 1.75, -1.001);             // door seam
  seg(o.F(cab, '+z', 'dim'), 0.3, 0.6, 1.001, 0.3, 1.75, 1.001);
  o.box(-2.7, 0.55, -0.98, -0.55, 1.3, 0.98, 'struct');                        // bed
  seg(det, 2.82, 0.45, -0.95, 2.82, 0.45, 0.95);                               // bumpers
  seg(det, -2.75, 0.45, -0.9, -2.75, 0.45, 0.9);
  seg(det, 2.55, 1.15, -0.95, 2.75, 1.15, -0.95);                              // headlamp nubs
  seg(det, 2.55, 1.15, 0.95, 2.75, 1.15, 0.95);
  const wheels = [
    { x: 1.85, y: 0.38, z: -0.95, r: 0.38 }, { x: 1.85, y: 0.38, z: 0.95, r: 0.38 },
    { x: -1.85, y: 0.38, z: -0.95, r: 0.38 }, { x: -1.85, y: 0.38, z: 0.95, r: 0.38 }
  ];
  for (const w of wheels) wheelPro(whl, w.x, w.y, w.z, w.r);
  o.shadow(-2.75, -1.0, 2.82, 1.0);
  return o.done();
}

const TPL = {
  pickup: buildPickupTemplate(),
  truck: buildTruckTemplate('box'),
  truckChassis: buildTruckTemplate('chassis'),
  loco: buildLocoTemplate(),
  carLoaded: buildWellcarTemplate(true),
  carEmpty: buildWellcarTemplate(false),
  forklift: buildForkliftTemplate(),
  yard: buildYardTruckTemplate()
};

TPL.loco.wheelRadius = 0.62;
TPL.carLoaded.wheelRadius = TPL.carEmpty.wheelRadius = 0.5;
TPL.forklift.wheelRadius = 0.45;

/* container carried by crane / sitting loose — local, centered, y0 = 0 */
const TPL_BOX = (() => {
  const o = new Obj(0, 1.3, 0);
  container(o, -6.1, 0, -1.28, 12.2, 2.6, 2.56, 2, 'veh', 'vehDim', 'std');
  return o.done();
})();

/* loose palletised crate matching the forklift load — centered, y0 at pallet base */
const TPL_CRATE = (() => {
  const o = new Obj(0, 0.7, 0);
  const a = o.L('veh');
  seg(a, -0.56, 0.18, -0.55, 0.56, 0.18, -0.55);
  seg(a, -0.56, 0.18, 0.55, 0.56, 0.18, 0.55);
  const b = o.box(-0.53, 0.26, -0.52, 0.53, 1.3, 0.52, 'veh');
  const st = o.F(b, '-z', 'vehDim');
  seg(st, -0.53, 0.26, -0.52, 0.53, 1.3, -0.52);
  seg(st, -0.53, 1.3, -0.52, 0.53, 0.26, -0.52);
  o.shadow(-0.56, -0.55, 0.56, 0.55);
  return o.done();
})();

/* crane trolley: frame + hoist block + hanging operator cab (local x includes CX; pose = (0,0,troZ)) */
const TPL_TROLLEY = (() => {
  const CX = CRANE.x;
  const o = new Obj(CX, 14.6, 0);
  o.box(CX - 1.3, CRANE.trolleyY, -1.0, CX + 1.3, 15.45, 1.0, 'red', 'red');
  o.box(CX - 0.85, 14.18, -0.5, CX + 0.85, CRANE.trolleyY, 0.5, 'red', 'red');
  const cab = o.box(CX + 1.3, 13.75, -0.45, CX + 1.95, 14.5, 0.45, 'redDim', 'red');
  seg(o.F(cab, '-z', 'redDim'), CX + 1.35, 13.95, -0.45, CX + 1.9, 13.95, -0.45);
  seg(o.F(cab, '+z', 'redDim'), CX + 1.35, 13.95, 0.45, CX + 1.9, 13.95, 0.45);
  seg(o.F(cab, '-y', 'redDim'), CX + 1.4, 13.75, -0.3, CX + 1.85, 13.75, 0.3);   // floor window
  return o.done();
})();

/* spreader: telescopic beam + twist-lock end blocks + flipper guides (local, centered) */
const TPL_SPREADER = (() => {
  const o = new Obj(0, -0.2, 0);
  o.box(-6.2, -0.36, -1.3, 6.2, 0, 1.3, 'red', 'red');
  o.box(-6.32, -0.52, -1.34, -5.55, 0.06, 1.34, 'red', 'red');
  o.box(5.55, -0.52, -1.34, 6.32, 0.06, 1.34, 'red', 'red');
  const d = o.L('redDim');
  seg(d, -5.5, -0.18, 0, 5.5, -0.18, 0);
  for (const sx of [-6.0, 6.0]) for (const sz of [-1.34, 1.34]) {                // flipper guides
    seg(d, sx, -0.52, sz, sx, -1.3, sz * 1.25);
  }
  return o.done();
})();

/* ---------------------------------------------------------------- frame list (painter's order) */

const frame = [];
let frameN = 0;
function push(o, px, py, pz, yaw, roll, wr, f, redT, dBias) {
  let e = frame[frameN];
  if (!e) e = frame[frameN] = {};
  frameN++;
  const r = o.ref;
  let rx, rz;
  if (yaw) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    rx = r[0] * cy + r[2] * sy; rz = -r[0] * sy + r[2] * cy;
  } else { rx = r[0]; rz = r[2]; }
  const wx = px + rx, wy = py + r[1], wz = pz + rz;
  /* screen culling: skip solids whose bounding sphere falls entirely off-canvas */
  if (o.radius) {
    toCam(wx, wy, wz, _a);
    const cz = _a[2];
    if (cz + o.radius < NEAR) { frameN--; return; }
    if (cz > o.radius) {
      const sr = focal * o.radius / (cz - o.radius) + 8;
      const sx = halfW + _a[0] * focal / cz, sy = halfH - _a[1] * focal / cz;
      if (sx + sr < 0 || sx - sr > W || sy + sr < 0 || sy - sr > H) { frameN--; return; }
    }
  }
  e.o = o; e.px = px; e.py = py; e.pz = pz;
  e.yaw = yaw || 0; e.roll = roll || 0;
  e.wr = (wr === undefined) ? null : wr;
  const d = dist(wx, wy, wz);
  e.f = o.selfLit ? f : f * solidLight(wx, wz, d); e.redT = redT || 0;
  e.d = d + (dBias || 0);
  updateFrameBounds(e);
}
function byDepth(a, b) { return b.d - a.d; }

/* The reference-point distance is only a fallback. A long railcar can have a
   farther centre while its rear corner is still in front of a crane leg.
   Use separating planes between full world bounds to order overlapping objects. */
function updateFrameBounds(e) {
  const b = e.o.bounds;
  if (!b || e.o.custom) { e.bounds = null; return; }
  const bounds = e.bounds || (e.bounds = { min: [], max: [], screen: [] });
  const min = bounds.min, max = bounds.max, screen = bounds.screen;
  for (let i = 0; i < 3; i++) { min[i] = Infinity; max[i] = -Infinity; }
  screen[0] = screen[1] = Infinity; screen[2] = screen[3] = -Infinity;
  let clipped = false;
  setTf(e.px, e.py, e.pz, e.yaw, e.roll);
  for (let i = 0; i < 8; i++) {
    l2w(i & 1 ? b.max[0] : b.min[0], i & 2 ? b.max[1] : b.min[1], i & 4 ? b.max[2] : b.min[2], _w);
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis], _w[axis]); max[axis] = Math.max(max[axis], _w[axis]);
    }
    const p = projPoint(_w[0], _w[1], _w[2]);
    if (!p) { clipped = true; continue; }
    screen[0] = Math.min(screen[0], p[0]); screen[1] = Math.min(screen[1], p[1]);
    screen[2] = Math.max(screen[2], p[0]); screen[3] = Math.max(screen[3], p[1]);
  }
  // Near-plane intersections must not be discarded by a screen rectangle test.
  if (clipped) { screen[0] = screen[1] = -Infinity; screen[2] = screen[3] = Infinity; }
}

function occlusionOrder(a, b) {
  const A = a.bounds, B = b.bounds;
  if (!A || !B) return 0;
  const p = A.screen, q = B.screen;
  if (p[2] + 2 < q[0] || q[2] + 2 < p[0] || p[3] + 2 < q[1] || q[3] + 2 < p[1]) return 0;
  const camera = [CAM.x, CAM.y, CAM.z];
  let order = 0;
  for (let axis = 0; axis < 3; axis++) {
    let candidate = 0;
    if (A.max[axis] < B.min[axis] - 0.001) {
      if (camera[axis] <= A.max[axis]) candidate = 1;       // B before A
      else if (camera[axis] >= B.min[axis]) candidate = -1; // A before B
      else return 0; // Opposite sides of the camera cannot share a viewing ray.
    } else if (B.max[axis] < A.min[axis] - 0.001) {
      if (camera[axis] <= B.max[axis]) candidate = -1;
      else if (camera[axis] >= A.min[axis]) candidate = 1;
      else return 0;
    }
    // Conflicting axes mean the conservative screen rectangles overlap but the
    // volumes do not establish a unique order. Leave those to the fallback.
    if (candidate && order && candidate !== order) return 0;
    if (candidate) order = candidate;
  }
  return order;
}

function sortFrame(list) {
  list.sort(byDepth);
  const n = list.length, edges = Array.from({ length: n }, () => []);
  const incoming = new Uint16Array(n), emitted = new Uint8Array(n), ordered = [];
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
    const order = occlusionOrder(list[a], list[b]);
    if (!order) continue;
    const first = order < 0 ? a : b, last = order < 0 ? b : a;
    edges[first].push(last); incoming[last]++;
  }
  // Stable topological order; distance continues to position haze and disjoint
  // objects. Interpenetrating composite bounds use a deterministic fallback.
  for (let count = 0; count < n; count++) {
    let next = -1;
    for (let i = 0; i < n; i++) if (!emitted[i] && incoming[i] === 0) { next = i; break; }
    if (next < 0) next = emitted.findIndex(value => value === 0);
    emitted[next] = 1; ordered.push(list[next]);
    for (const i of edges[next]) if (!emitted[i]) incoming[i]--;
  }
  return ordered;
}

const SHADOW = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(0,0,0,1)');
  gr.addColorStop(0.45, 'rgba(0,0,0,0.85)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  return c;
})();

/* soft contact shadows: an ellipse under every ground-touching solid */
function drawShadows(list) {
  ctx.globalCompositeOperation = 'source-over';
  for (const e of list) {
    const o = e.o;
    if (!o.foot.length || e.f < 0.2) continue;
    setTf(e.px, e.py, e.pz, e.yaw, 0);
    for (const ft of o.foot) {
      const cx = (ft.x0 + ft.x1) / 2, cz = (ft.z0 + ft.z1) / 2;
      const hx = (ft.x1 - ft.x0) / 2 * 1.2 + 0.5, hz = (ft.z1 - ft.z0) / 2 * 1.2 + 0.5;
      const ly = 0.02 - e.py;
      l2w(cx, ly, cz, _w);
      const P0 = projPoint(_w[0], _w[1], _w[2]);
      if (!P0) continue;
      l2w(cx + hx, ly, cz, _w);
      const Pu = projPoint(_w[0], _w[1], _w[2]);
      l2w(cx, ly, cz + hz, _w);
      const Pv = projPoint(_w[0], _w[1], _w[2]);
      if (!Pu || !Pv) continue;
      const ax = Pu[0] - P0[0], ay = Pu[1] - P0[1], bx = Pv[0] - P0[0], by = Pv[1] - P0[1];
      if (Math.abs(ax * by - ay * bx) < 2) continue;
      const lift = e.py + ft.y;
      ctx.globalAlpha = Math.min(0.6, 0.55 * e.f * ft.k / (1 + lift * 0.45));
      ctx.setTransform(DPR * ax, DPR * ay, DPR * bx, DPR * by, DPR * P0[0], DPR * P0[1]);
      ctx.drawImage(SHADOW, -1, -1, 2, 2);
    }
  }
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.globalAlpha = 1;
}

function drawFrame(list) {
  for (const e of list) drawObj(e.o, e.px, e.py, e.pz, e.yaw, e.roll, e.wr, e.f, e.redT);
}

/* ---------------------------------------------------------------- glow sprites & lighting */

function makeGlow(core, mid) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, core);
  grad.addColorStop(0.25, mid);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return c;
}
const GLOW_WHITE = makeGlow('rgba(255,255,255,0.95)', 'rgba(170,200,255,0.4)');
const GLOW_RED = makeGlow('rgba(255,140,120,0.95)', 'rgba(255,45,45,0.38)');
const GLOW_GREEN = makeGlow('rgba(190,255,215,0.95)', 'rgba(50,225,120,0.38)');
const GLOW_AMBER = makeGlow('rgba(255,231,177,0.95)', 'rgba(255,169,67,0.35)');
/* high-pressure sodium: the older fixtures at the docks, the gate and one retrofit-era
   mast; the modern high masts and the crane floods are white LED */
const GLOW_SODIUM = makeGlow('rgba(255,226,182,0.95)', 'rgba(255,148,52,0.4)');
const GLOWS = { white: GLOW_WHITE, red: GLOW_RED, green: GLOW_GREEN, amber: GLOW_AMBER, sodium: GLOW_SODIUM };
const POOL_RGB = { cool: '150,182,255', warm: '255,164,84' };
const CONE_RGB = { cool: '160,190,255', warm: '255,176,102' };

/* anamorphic streak sprite: a thin horizontal flare with a hot core, blue the way the
   lens artefact is; drawn under the brightest lamp glows */
function makeStreak(edge, mid, inner, core) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 16;
  const g = c.getContext('2d');
  const gx = g.createLinearGradient(0, 0, 256, 0);
  gx.addColorStop(0, `rgba(${edge},0)`);
  gx.addColorStop(0.22, `rgba(${edge},0.12)`);
  gx.addColorStop(0.4, `rgba(${mid},0.4)`);
  gx.addColorStop(0.47, `rgba(${inner},0.75)`);
  gx.addColorStop(0.5, `rgba(${core},1)`);
  gx.addColorStop(0.53, `rgba(${inner},0.75)`);
  gx.addColorStop(0.6, `rgba(${mid},0.4)`);
  gx.addColorStop(0.78, `rgba(${edge},0.12)`);
  gx.addColorStop(1, `rgba(${edge},0)`);
  g.fillStyle = gx;
  g.fillRect(0, 0, 256, 16);
  const gy = g.createLinearGradient(0, 0, 0, 16);
  gy.addColorStop(0, 'rgba(0,0,0,0)');
  gy.addColorStop(0.38, 'rgba(0,0,0,0.35)');
  gy.addColorStop(0.5, 'rgba(0,0,0,1)');
  gy.addColorStop(0.62, 'rgba(0,0,0,0.35)');
  gy.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalCompositeOperation = 'destination-in';
  g.fillStyle = gy;
  g.fillRect(0, 0, 256, 16);
  return c;
}
const STREAK = makeStreak('120,170,255', '140,180,255', '170,200,255', '230,240,255');
const STREAK_WARM = makeStreak('255,150,70', '255,170,95', '255,200,140', '255,240,215');

const frameGlows = [];
function queueGlow(x, y, z, r, kind, intensity, noReflect, streak) {
  frameGlows.push({ x, y, z, r, kind, i: intensity, noReflect: !!noReflect, streak: !!streak });
}

const frameBeams = [];
function queueBeam(x, z, dir, len, i) {
  frameBeams.push({ x, z, dir, len, i });
}

/* ground-level light: static pools under the lamps + headlight beam wedges */
function drawLighting() {
  ctx.globalCompositeOperation = 'lighter';
  for (const p of lightPools) {
    const c = projPoint(p.x, 0.02, p.z);
    if (!c) continue;
    const rx = Math.min(190, focal * p.r * (p.gain ? 1.25 : 1) / c[2]);
    if (rx < 3) continue;
    ctx.save();
    ctx.translate(c[0], c[1]);
    ctx.scale(1, 0.34);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    const rgb = POOL_RGB[p.warm ? 'warm' : 'cool'];
    g.addColorStop(0, `rgba(${rgb},${Math.min(0.32, (p.warm ? 0.13 : 0.10) * p.i * (p.gain || 1))})`);
    g.addColorStop(0.45, `rgba(${rgb},${Math.min(0.14, (p.warm ? 0.05 : 0.04) * p.i * (p.gain || 1))})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.globalAlpha = 1;
    ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
    ctx.restore();
  }
  for (const b of frameBeams) {
    const p0 = projPoint(b.x, 0.05, b.z - 0.9);
    const p1 = projPoint(b.x, 0.05, b.z + 0.9);
    const p2 = projPoint(b.x + b.dir * b.len, 0.05, b.z + 2.7);
    const p3 = projPoint(b.x + b.dir * b.len, 0.05, b.z - 2.7);
    if (!p0 || !p1 || !p2 || !p3) continue;
    const g = ctx.createLinearGradient(p0[0], p0[1], (p2[0] + p3[0]) / 2, (p2[1] + p3[1]) / 2);
    g.addColorStop(0, `rgba(175,205,255,${0.075 * b.i})`);
    g.addColorStop(1, 'rgba(175,205,255,0)');
    ctx.fillStyle = g;
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.moveTo(p0[0], p0[1]);
    ctx.lineTo(p1[0], p1[1]);
    ctx.lineTo(p2[0], p2[1]);
    ctx.lineTo(p3[0], p3[1]);
    ctx.closePath();
    ctx.fill();
  }
  frameBeams.length = 0;
  ctx.globalCompositeOperation = 'source-over';
}

/* volumetric-ish cones under the mast lights, drawn over the scene */
function drawCones() {
  ctx.globalCompositeOperation = 'lighter';
  /* light spill: a soft additive wash around strong or warm sources, drawn over the
     solids so the crane bay and the sodium-lit walls take on their light */
  for (const p of lightPools) {
    if (!p.spill) continue;
    const c = projPoint(p.x, p.spillY || 1.5, p.z);
    if (!c) continue;
    const rx = Math.min(240, focal * p.r * (p.warm ? 1.35 : 1.2) / c[2]);
    if (rx < 4) continue;
    ctx.save();
    ctx.translate(c[0], c[1]);
    ctx.scale(1, p.warm ? 0.5 : 0.38);
    const rgb = POOL_RGB[p.warm ? 'warm' : 'cool'];
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    const sk = p.spill * p.i * (p.warm ? 1.5 : 1);
    g.addColorStop(0, `rgba(${rgb},${0.075 * sk})`);
    g.addColorStop(0.5, `rgba(${rgb},${0.028 * sk})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.globalAlpha = 1;
    ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
    ctx.restore();
  }
  for (const c of lightCones) {
    const h = projPoint(c.x, c.y, c.z);
    const gl = projPoint(c.x - c.r * vCY, 0.02, c.z + c.r * vSY);
    const gr = projPoint(c.x + c.r * vCY, 0.02, c.z - c.r * vSY);
    if (!h || !gl || !gr) continue;
    const g = ctx.createLinearGradient(h[0], h[1], h[0], (gl[1] + gr[1]) / 2);
    const rgb = CONE_RGB[c.warm ? 'warm' : 'cool'];
    const ci = c.i * (c.warm ? 2 : 1);
    g.addColorStop(0, `rgba(${rgb},${0.085 * ci})`);
    g.addColorStop(0.35, `rgba(${rgb},${0.03 * ci})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.moveTo(h[0] - 2, h[1]);
    ctx.lineTo(h[0] + 2, h[1]);
    ctx.lineTo(gr[0], gr[1]);
    ctx.lineTo(gl[0], gl[1]);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
}

function drawGlows(t) {
  ctx.globalCompositeOperation = 'lighter';
  for (const g of glowsStatic) {
    let i = g.i;
    if (g.blink) i *= 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * (6.28 / g.blink) + g.phase));
    else i *= 0.9 + 0.1 * Math.sin(t * 1.7 + g.phase);
    queueGlow(g.x, g.y, g.z, g.r, g.kind, i, g.noReflect, g.streak);
  }
  for (const d of groundDots) {
    queueGlow(d.x, d.y, d.z, d.small ? 0.22 : 0.3, 'red', 0.5, true);
  }
  for (const g of frameGlows) {
    const p = projPoint(g.x, g.y, g.z);
    if (!p) continue;
    const s = Math.min(30, Math.max(2.2, focal * g.r / p[2] * 3.2));
    /* anamorphic streak on the brightest sources (pole heads, headlights) */
    if (g.streak && s >= 3) {
      const ss = Math.min(13, s);
      const sw = ss * 6.0, sh = Math.max(2.2, ss * 0.42);
      ctx.globalAlpha = Math.min(0.7, 0.65 * g.i * Math.min(1, ss / 8));
      ctx.drawImage(g.kind === 'sodium' ? STREAK_WARM : STREAK, p[0] - sw, p[1] - sh, sw * 2, sh * 2);
    }
    ctx.globalAlpha = Math.min(1, g.i);
    ctx.drawImage(GLOWS[g.kind], p[0] - s, p[1] - s, s * 2, s * 2);
    /* wet-ground reflection: mirrored below the ground plane, stretched into a streak */
    if (!g.noReflect && g.y > 0.5 && g.i > 0.15) {
      const q = projPoint(g.x, -g.y * 0.92, g.z);
      if (q) {
        const sr = Math.min(26, Math.max(2, focal * g.r / q[2] * 3.2));
        ctx.globalAlpha = Math.min(1, g.i) * 0.26;
        ctx.drawImage(GLOWS[g.kind], q[0] - sr * 0.75, q[1] - sr * 2.2, sr * 1.5, sr * 4.4);
      }
    }
  }
  frameGlows.length = 0;
  ctx.globalCompositeOperation = 'source-over';
}

/* ---------------------------------------------------------------- actors */

/* --- mainline train: not the crane's customer — it rolls straight through
       the yard at track speed, exits, and another one follows after a gap --- */
const train = {
  x: 20, v: 9.5, wheel: 0, gap: 0,
  CARS: 9, CRUISE: 9.5
};
train.update = function (dt) {
  if (this.gap > 0) {
    this.gap -= dt;
    if (this.gap <= 0) {
      this.x = -330 - rng() * 60;
      this.v = this.CRUISE * (0.9 + rng() * 0.25);
    }
    return;
  }
  this.v += (this.CRUISE - this.v) * 0.05 * dt;   // drifts toward track speed, never stops
  this.x += this.v * dt;
  this.wheel += this.v * dt / 0.62;
  const tail = this.x - 18.6 - (this.CARS - 1) * 18.1;
  if (tail > 470) this.gap = 18 + rng() * 30;
};
train.draw = function () {
  if (this.gap > 0) return;
  const f = fog(dist(this.x, 2, TRACK_MAIN));
  if (this.x > -240 && this.x < 480 && f > 0.02) {
    push(TPL.loco, this.x, 0, TRACK_MAIN, 0, 0, this.wheel, f, 0);
    queueGlow(this.x + 9.05, 3.0, TRACK_MAIN - 0.3, 0.32, 'white', 0.95 * f, false, true);
    queueGlow(this.x + 9.05, 3.0, TRACK_MAIN + 0.3, 0.32, 'white', 0.95 * f, false, true);
    queueGlow(this.x + 8.6, 1.75, TRACK_MAIN - 0.95, 0.2, 'white', 0.5 * f);
    queueGlow(this.x + 8.6, 1.75, TRACK_MAIN + 0.95, 0.2, 'white', 0.5 * f);
    queueBeam(this.x + 10.2, TRACK_MAIN, 1, 21, f);
  }
  for (let i = 0; i < this.CARS; i++) {
    const cx = this.x - 18.6 - i * 18.1;
    if (cx < -240 || cx > 480) continue;
    push(TPL.carLoaded, cx, 0, TRACK_MAIN, 0, 0, this.wheel * (0.62 / 0.5), fog(dist(cx, 2, TRACK_MAIN)), 0);
  }
  /* end-of-train marker on the last car */
  const lx = this.x - 18.6 - (this.CARS - 1) * 18.1 - 7.7;
  if (lx > -240) queueGlow(lx, 1.9, TRACK_MAIN, 0.2, 'red', 0.5 + 0.45 * Math.sin(perf * 6));
};

/* --- rail cuts: a switcher locomotive pulls each string of well cars.
       The working consist indexes forward one car-length per load; once every
       car is loaded it departs up the corridor while a fresh string of
       empties, already waiting behind, pulls in and spots under the hook. --- */
const CAR_OFFS = [-34.8, -17.4, 0, 17.4, 34.8];
const LOCO_OFF = 54;     // switcher couples ahead of the head car: 34.8 (car centre)
                         // + 7.6 (car half) + 0.75 (coupler) + 9.9 (loco rear w/ pilot) + slack
function mkConsist(x, working) {
  return {
    x, v: 0, wheel: 0, fade: working ? 1 : 0,
    state: working ? 'work' : 'approach',   // work|depart|idle|approach|spot
    target: x, delay: 0, pendingAdvance: false,
    cars: CAR_OFFS.map(off => ({ off, loaded: false, redT: 0 }))
  };
}
const rail = { list: [mkConsist(CRANE.x - 34.8, true), mkConsist(-292, false)] };
rail.activeCut = function () { return this.list.find(c => c.state === 'work') || null; };
rail.carUnderHook = function () {
  const a = this.activeCut();
  if (!a || a.v > 0.05 || a.delay > 0 || a.pendingAdvance) return null;
  let best = null, bd = 2.5;
  for (const c of a.cars) {
    const d = Math.abs(a.x + c.off - CRANE.x);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
};
rail.loadUnderHook = function () {          // called when the crane releases a box
  const a = this.activeCut();
  if (!a) return;
  const car = this.carUnderHook();
  if (car) { car.loaded = true; car.redT = 1; }
  if (a.cars.every(c => c.loaded)) {
    a.state = 'depart';
    a.delay = 3.0;
  } else {
    a.delay = 2.2;
    a.pendingAdvance = true;
  }
};
rail.update = function (dt) {
  for (const c of this.list) {
    if (c.fade < 1 && c.state !== 'idle') c.fade = Math.min(1, c.fade + dt / 2.4);
    for (const car of c.cars) if (car.redT > 0) car.redT = Math.max(0, car.redT - dt / 2.2);
    if ((c.pendingAdvance || c.state === 'depart') && Math.abs(crane.troZ - TRACK_CUT) < 2.6 && crane.spreaderBottom() < 4.1) continue;
    if (c.delay > 0) {
      c.delay -= dt;
      if (c.delay <= 0 && c.pendingAdvance) {
        c.target = c.x + 17.4;
        c.pendingAdvance = false;
      }
      if (c.delay > 0) continue;
    }
    if (c.state === 'work') {
      const remain = c.target - c.x;
      if (remain > 0.02) {
        const vAllow = Math.sqrt(Math.max(0, 2 * 0.35 * remain));
        c.v = Math.min(1.6, vAllow, c.v + 0.3 * dt);
        c.x += c.v * dt;
        c.wheel += c.v * dt / 0.5;
      } else c.v = 0;
    } else if (c.state === 'depart') {
      c.v = Math.min(6.5, c.v + 0.35 * dt);
      c.x += c.v * dt;
      c.wheel += c.v * dt / 0.5;
      if (c.x > 460) { c.state = 'idle'; c.v = 0; }
    } else if (c.state === 'approach') {
      const blocker = this.list.find(o => o !== c &&
        (o.state === 'work' || o.state === 'spot' || (o.state === 'depart' && o.x - 43.8 < 128)));
      if (!blocker) { c.state = 'spot'; continue; }
      const holdX = Math.min(blocker.x - 43.8 - 6 - (LOCO_OFF + 10.5), CRANE.x - 34.8);
      const remain = holdX - c.x;
      if (remain > 0.05) {
        const vAllow = Math.sqrt(Math.max(0, 2 * 0.3 * remain));
        c.v = Math.min(5.5, vAllow, c.v + 0.25 * dt);
        c.x += c.v * dt;
        c.wheel += c.v * dt / 0.5;
      } else c.v = 0;
    } else if (c.state === 'spot') {
      const remain = (CRANE.x - 34.8) - c.x;
      if (remain > 0.03) {
        const vAllow = Math.sqrt(Math.max(0, 2 * 0.3 * remain));
        c.v = Math.min(4.5, vAllow, c.v + 0.25 * dt);
        c.x += c.v * dt;
        c.wheel += c.v * dt / 0.5;
      } else {
        c.v = 0; c.x = CRANE.x - 34.8; c.target = c.x; c.state = 'work';
      }
    } else if (c.state === 'idle') {
      const other = this.list.find(o => o !== c);
      if (other && other.state === 'work') {
        c.x = -292 - rng() * 20;
        c.v = 0; c.fade = 0; c.target = c.x;
        c.state = 'approach';
        for (const car of c.cars) { car.loaded = false; car.redT = 0; }
      }
    }
  }
};
rail.draw = function () {
  for (const c of this.list) {
    if (c.state === 'idle') continue;
    const locoX = c.x + LOCO_OFF;
    const fL = fog(dist(locoX, 2, TRACK_CUT)) * c.fade;
    if (fL > 0.02) {
      push(TPL.loco, locoX, 0, TRACK_CUT, 0, 0, c.wheel * (0.5 / 0.62), fL, 0);
      queueGlow(locoX + 9.05, 3.0, TRACK_CUT - 0.3, 0.3, 'white', 0.9 * fL, false, true);
      queueGlow(locoX + 9.05, 3.0, TRACK_CUT + 0.3, 0.3, 'white', 0.9 * fL, false, true);
      if (c.v > 0.2) queueBeam(locoX + 10.2, TRACK_CUT, 1, 19, fL);
    }
    for (const car of c.cars) {
      const cx = c.x + car.off;
      const f = fog(dist(cx, 2, TRACK_CUT)) * c.fade;
      if (f < 0.02) continue;
      // Keep load and chassis in one render object so the container also masks
      // the far sill on working cars, including immediately after a crane drop.
      push(car.loaded ? TPL.carLoaded : TPL.carEmpty, cx, 0, TRACK_CUT, 0, 0, c.wheel, f, car.redT);
    }
  }
};

/* --- RTG crane: trolley + hoist + swinging load (real pendulum) --- */
const crane = {
  troZ: 10.5, vT: 0, prevVT: 0, aT: 0,
  L: 4.6, hoistV: 0,
  theta: 0.012, omega: 0,
  carrying: true, carriedRed: 1,
  seq: 0, dwell: 0,
  STEPS: [
    { op: 'move', z: TRACK_CUT },
    { op: 'hoist', L: 10.84 },   // container bottom lands on the well-car floor (y 0.75)
    { op: 'release', t: 1.5 },
    { op: 'hoist', L: 4.2 },
    { op: 'move', z: PAD_Z },
    { op: 'hoist', L: 10.34 },   // spreader meets the container on the truck chassis (y 1.25)
    { op: 'attach', t: 1.2 },
    { op: 'hoist', L: 4.6 }
  ]
};
// Acceleration-limited positioning with a braking envelope and a slow final approach.
function approach(value, target, amount) {
  return value + Math.max(-amount, Math.min(amount, target - value));
}
function positionAxis(actor, key, velocity, target, vmax, acc, dt) {
  const d = target - actor[key], old = actor[velocity];
  const wanted = Math.sign(d) * Math.min(vmax, Math.sqrt(2 * acc * Math.abs(d)), Math.abs(d) * 0.85);
  actor[velocity] = approach(old, wanted, acc * dt);
  actor[key] += (old + actor[velocity]) * 0.5 * dt;
  if (d !== 0 && Math.sign(target - actor[key]) !== Math.sign(d)) {
    actor[key] = target; actor[velocity] = 0; return true;
  }
  if (Math.abs(target - actor[key]) < 0.004 && Math.abs(actor[velocity]) < 0.025) {
    actor[key] = target; actor[velocity] = 0; return true;
  }
  return false;
}
crane.spreaderBottom = function () { return CRANE.trolleyY - this.L * Math.cos(this.theta) - 0.36; };
crane.loadBottom = function () { return this.spreaderBottom() - 2.6; };
crane.update = function (dt) {
  const step = this.STEPS[this.seq];
  if (step.op === 'move') {
    if (positionAxis(this, 'troZ', 'vT', step.z, 1.4, 0.32, dt)) this.next();
  } else if (step.op === 'hoist') {
    this.vT = 0;
    const car = rail.carUnderHook();
    const waiting = step.L > 9 && (this.carrying ? !car || car.loaded : !delivery.anyParked());
    // Hover above the landing until both the receiving vehicle and the load are settled.
    const unsettled = Math.abs(this.theta) > 0.006 || Math.abs(this.omega) > 0.009;
    const target = waiting ? Math.min(this.L, 8.0) : (step.L > 9 && unsettled ? Math.min(step.L - 0.65, this.L + 0.1) : step.L);
    const arrived = positionAxis(this, 'L', 'hoistV', target, this.carrying ? 0.75 : 1.0, 0.55, dt);
    if (arrived && target === step.L) this.next();
  } else {
    this.vT = 0; this.hoistV = 0;
    this.dwell -= dt;
    if (this.dwell <= 0 && Math.abs(this.theta) < 0.003 && Math.abs(this.omega) < 0.005) this.next();
  }
  this.aT = (this.vT - this.prevVT) / dt;
  this.prevVT = this.vT;
  const settling = step.op !== 'move';
  // Variable-length pendulum: include the 2 Ldot/L term during hoisting.
  this.omega += (-(9.81 / this.L) * Math.sin(this.theta)
    - ((settling ? 0.85 : 0.3) + 2 * this.hoistV / this.L) * this.omega
    - (this.aT / this.L) * Math.cos(this.theta)) * dt;
  this.theta += this.omega * dt;
  if (this.carrying && this.carriedRed < 1) this.carriedRed = Math.min(1, this.carriedRed + dt / 0.6);
};
crane.next = function () {
  const step = this.STEPS[this.seq];
  if (step.op === 'release') {
    rail.loadUnderHook();
    this.carrying = false;
    this.theta = 0; this.omega = 0;
  } else if (step.op === 'attach') {
    this.carrying = true;
    this.carriedRed = 0;
    delivery.onAttach();
    this.theta = 0; this.omega = 0;
  }
  this.seq = (this.seq + 1) % this.STEPS.length;
  const ns = this.STEPS[this.seq];
  if (ns.op === 'release' || ns.op === 'attach') this.dwell = ns.t;
};
const cabObj = new Obj(0, 0, 0);
crane.draw = function () {
  const CX = CRANE.x;
  const f = fog(dist(CX, 10, this.troZ));
  push(TPL_TROLLEY, 0, 0, this.troZ, 0, 0, null, f, 0);

  /* hook point + swung spreader position */
  const hy = CRANE.trolleyY, hz = this.troZ;
  const sy = hy - this.L * Math.cos(this.theta);
  const sz = hz + this.L * Math.sin(this.theta);

  /* cables (world coords, rebuilt each frame) */
  const cab = cabObj.lines.redDim = [];
  // Four-point suspension allows sway while keeping the spreader and load level.
  const cr = 1, sr = 0;
  for (const dx of [-1.05, 1.05]) {
    for (const dz of [-0.75, 0.75]) {
      const ly = 0.06, lz = dz;
      const ry = ly * cr - lz * sr, rz = ly * sr + lz * cr;
      seg(cab, CX + dx, hy + 0.05, hz + dz, CX + dx, sy + ry, sz + rz);
    }
  }
  cabObj.ref[0] = CX; cabObj.ref[1] = (hy + sy) / 2; cabObj.ref[2] = (hz + sz) / 2;
  push(cabObj, 0, 0, 0, 0, 0, null, f, 0);

  /* spreader + twist-lock indicator lamps */
  push(TPL_SPREADER, CX, sy, sz, 0, 0, null, f, 0);
  const locked = this.carrying;
  for (const ex of [-5.9, 5.9]) {
    queueGlow(CX + ex, sy - 0.2, sz, 0.16, locked ? 'red' : 'green', 0.55, true);
  }

  /* carried container */
  if (this.carrying) {
    const off = -0.36 - 2.6;
    const oy = off * cr, oz = off * sr;
    push(TPL_BOX, CX, sy + oy, sz + oz, 0, 0, null, f, this.carriedRed, 0.25);
  }
};

/* --- pad deliveries: yard trucks bring every container the crane picks (z 12 lane).
       Two trucks rotate — one departs loaded-empty while the next is inbound. --- */
const delivery = {
  VMAX: 4.5, ACC: 0.65, BRK: 1.0,
  list: [
    { x: CRANE.x, v: 0, wheel: 0, state: 'parked', loaded: true, delay: 0 },
    { x: 0, v: 0, wheel: 0, state: 'idle', loaded: false, delay: 0 },
    { x: 0, v: 0, wheel: 0, state: 'idle', loaded: false, delay: 0 }
  ]
};
delivery.anyParked = function () {
  return this.list.some(t => t.state === 'parked' && t.loaded);
};
delivery.onAttach = function () {
  let sent = false;
  for (const t of this.list) {
    if (t.state === 'parked') {
      t.loaded = false;
      t.state = 'depart';
      t.delay = 1.1;
    } else if (t.state === 'idle' && !sent) {
      t.x = -145 - rng() * 25;
      t.v = this.VMAX * 0.6;
      t.loaded = true;
      t.state = 'arrive';
      sent = true;
    }
  }
};
delivery.update = function (dt) {
  for (const t of this.list) {
    if (t.state === 'parked' || t.state === 'idle') continue;
    if (t.delay > 0) { t.delay -= dt; continue; }
    // Do not pull the chassis out while the container is still close to its locks.
    if (t.state === 'depart' && Math.abs(t.x - CRANE.x) < 0.1 && crane.carrying && crane.loadBottom() < 2.1) continue;
    if (t.state === 'arrive') {
      const remain = CRANE.x - t.x;
      const vAllow = Math.sqrt(Math.max(0, 2 * this.BRK * Math.max(0, remain)));
      t.v = Math.min(this.VMAX, vAllow, t.v + this.ACC * dt);
      t.x += t.v * dt;
      t.wheel += t.v * dt / 0.55;
      if (remain <= 0.05 && t.v < 0.3) { t.v = 0; t.x = CRANE.x; t.state = 'parked'; }
    } else {
      t.v = Math.min(this.VMAX, t.v + this.ACC * dt);
      t.x += t.v * dt;
      t.wheel += t.v * dt / 0.55;
      if (t.x > 265) { t.state = 'idle'; t.v = 0; }
    }
  }
};
delivery.draw = function () {
  for (const t of this.list) {
    if (t.state === 'idle') continue;
    const f = fog(dist(t.x, 2, PAD_Z));
    push(TPL.yard, t.x, 0, PAD_Z, 0, 0, t.wheel, f, 0);
    if (t.loaded) push(TPL_BOX, t.x, 1.25, PAD_Z, 0, 0, null, f, 0, -0.05);
    for (const l of TPL.yard.lightsF) queueGlow(t.x + l[0], l[1], PAD_Z + l[2], 0.24, 'white', 0.8 * f, false, true);
    for (const l of TPL.yard.lightsR) queueGlow(t.x + l[0], l[1], PAD_Z + l[2], 0.18, 'red', 0.4 * f);
    const b = TPL.yard.beacon;
    queueGlow(t.x + b[0], b[1], PAD_Z + b[2], 0.16, 'amber',
      t.v > 0.2 ? 0.6 + 0.35 * Math.sin(perf * 8) : 0.3, true);
    if (t.v > 0.5) queueBeam(t.x + 11.8, PAD_Z, 1, 16, f);
  }
};

/* --- Civil aircraft: original polygon models, in metres, local nose = +X.
   Narrowbody proportions reference Airbus A320 public dimensions (37.57 × 35.80 m).
   FAA position-light convention: port red, starboard green, aft white. --- */
function buildAircraft(regional) {
  const faces = [], detail = [];
  const length = regional ? 29.9 : 37.57, span = regional ? 27.8 : 35.8;
  const radius = regional ? 1.35 : 1.975, half = length / 2;
  const face = (points, material) => faces.push({ points, material: material || 'skin' });
  function body(stations, cy, cz, radial, material) {
    const rings = stations.map(([x, r, y]) => Array.from({length: radial}, (_, i) => {
      const a = i / radial * Math.PI * 2;
      return [x, cy + (y || 0) + Math.sin(a) * r, cz + Math.cos(a) * r];
    }));
    for (let i = 1; i < rings.length; i++) for (let j = 0; j < radial; j++) {
      const k = (j + 1) % radial;
      face([rings[i - 1][j], rings[i][j], rings[i][k], rings[i - 1][k]], material);
    }
    return rings;
  }
  body([[-half, 0.08, 0.48], [-half + 2.3, radius * 0.42, 0.4], [-half + 6, radius * 0.88, 0.1],
    [-half + 9, radius, 0], [half - 5.8, radius, 0], [half - 3.2, radius * 0.83, -0.04],
    [half - 1.2, radius * 0.43, -0.25], [half, 0.05, -0.38]], 0, 0, 12);
  for (const side of [-1, 1]) {
    // Swept, tapered lifting surfaces with thickness and dihedral.
    const tipZ = side * span / 2;
    const wing = [[3.2, -0.65, side * 1.35], [-5.6, 0.75, tipZ], [-7.25, 0.75, tipZ], [-5.7, -0.65, side * 1.35]];
    face(wing); face(wing.map(p => [p[0], p[1] - 0.18, p[2]]).reverse(), 'shadow');
    for (let i = 0; i < 4; i++) {
      const a = wing[i], b = wing[(i + 1) % 4];
      face([a, b, [b[0], b[1] - 0.18, b[2]], [a[0], a[1] - 0.18, a[2]]]);
    }
    face([[-5.6, 0.75, tipZ], [-6.15, 2.05, tipZ + side * 0.2], [-7.1, 2.0, tipZ + side * 0.2], [-7.25, 0.75, tipZ]], 'tail');
    const tailX = -half + 4;
    face([[tailX + 2.1, 0.65, side * 0.8], [tailX - 1.3, 1.12, side * span * 0.2], [tailX - 3.0, 1.12, side * span * 0.2], [tailX - 1.6, 0.65, side * 0.8]]);
    // Under-wing engine, pylon, dark intake and exhaust. No landing gear in flight.
    const ez = side * span * 0.165, er = regional ? 0.82 : 1.1;
    face([[2.4, -0.8, ez], [-0.9, -0.8, ez], [-1.4, -1.7, ez], [2.6, -1.7, ez]], 'shadow');
    body([[-1.6, er * 0.65], [-0.7, er * 0.92], [1.65, er], [2.65, er * 0.88]], -2.05, ez, 10);
    const inlet = Array.from({length: 12}, (_, i) => [2.67, -2.05 + Math.sin(i * Math.PI / 6) * er * 0.76, ez + Math.cos(i * Math.PI / 6) * er * 0.76]);
    face(inlet, 'glass');
    // Cockpit glazing wraps around the nose; cabin windows stay subtle at skyline scale.
    face([[half - 2.1, 0.15, side * radius * 0.55], [half - 3.2, 0.82, side * radius * 0.62],
      [half - 4.65, 0.92, side * radius * 0.82], [half - 4.1, 0.2, side * radius * 0.94]], 'glass');
    for (let x = -half + 8; x < half - 5.8; x += 0.9) seg(detail, x, 0.42, side * radius * 0.98, x + 0.28, 0.42, side * radius * 0.98);
    seg(detail, -4.3, -0.52, side * 2.1, -6.6, 0.78, side * (span / 2 - 1.0));
  }
  face([[-half + 6, 1.4, 0], [-half + 3.15, regional ? 6.0 : 7.05, 0], [-half + 0.9, regional ? 6.0 : 7.05, 0], [-half + 1.2, 0.9, 0]], 'tail');
  return { faces, detail, span, length, radius };
}
const AIRLINERS = [buildAircraft(false), buildAircraft(true)];
const AIRCRAFT_INTERVAL = 30, AIRCRAFT_HALF_PASS = 13.5;
const aircraft = { active: false, t: 8, dir: 1, pass: 0, s: 0, D: 1060, Y: 130, V: 103, heading: CAM.yaw };
aircraft.update = function (dt) {
  // Schedule starts, not a cooldown after exiting: both models cross the
  // middle of their flight path exactly 30 seconds apart at their own speed.
  this.t -= dt;
  if (this.t <= 0) {
    this.t += AIRCRAFT_INTERVAL;
    this.active = true; this.dir *= -1; this.pass++;
    this.D = this.pass % 2 ? 1060 : 1380;
    this.Y = this.pass % 2 ? 130 : 170;
    this.V = this.pass % 2 ? 103 : 116;
    this.s = -this.dir * this.V * AIRCRAFT_HALF_PASS;
    // Fixed world track: the aircraft never orbits or follows the viewer's camera.
    this.heading = CAM.yaw + (this.dir < 0 ? Math.PI : 0);
  }
  if (!this.active) return;
  this.s += this.dir * this.V * dt;
  if (Math.abs(this.s) > this.V * AIRCRAFT_HALF_PASS) this.active = false;
};
aircraft.pos = function () {
  return [CAM.x + Math.sin(CAM.yaw) * this.D + Math.cos(CAM.yaw) * this.s,
    this.Y, CAM.z + Math.cos(CAM.yaw) * this.D - Math.sin(CAM.yaw) * this.s];
};
aircraft.draw = function () {
  if (!this.active) return;
  const [px, py, pz] = this.pos(), model = AIRLINERS[(this.pass - 1) % 2];
  setTf(px, py, pz, this.heading, 0);
  const panels = [];
  for (const face of model.faces) {
    const projected = []; let depth = 0;
    for (const v of face.points) {
      l2w(v[0], v[1], v[2], _w);
      const p = projPoint(_w[0], _w[1], _w[2]);
      if (!p) break;
      projected.push(p); depth += p[2];
    }
    if (projected.length === face.points.length) panels.push({face, projected, depth: depth / projected.length});
  }
  panels.sort((a, b) => b.depth - a.depth);
  const fade = Math.min(1, Math.max(0, (this.D * 1.5 - Math.abs(this.s)) / 150),
    Math.max(0, AIRCRAFT_HALF_PASS - Math.abs(this.s) / this.V));
  const colors = { skin: [120,137,159], shadow: [52,67,89], glass: [17,30,50], tail: [133,86,102] };
  for (const panel of panels) {
    const v = panel.face.points;
    const uy = v[1][1] - v[0][1], uz = v[1][2] - v[0][2], ux = v[1][0] - v[0][0];
    const vx = v[2][0] - v[0][0], vy = v[2][1] - v[0][1], vz = v[2][2] - v[0][2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const shade = Math.abs(ny) / (Math.hypot(nx, ny, nz) || 1);
    ctx.beginPath(); panel.projected.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath();
    const color = colors[panel.face.material], illumination = 0.62 + shade * 0.3;
    ctx.fillStyle = `rgb(${color.map(c => Math.round(c * illumination)).join(',')})`;
    ctx.globalAlpha = fade; ctx.fill();
    ctx.strokeStyle = '#a8bacf'; ctx.lineWidth = 0.35; ctx.globalAlpha = fade * 0.08; ctx.stroke();
  }
  camLocal(_cl);
  ctx.beginPath();
  for (let i = 0; i < model.detail.length; i += 6) {
    const a = model.detail;
    if ((a[i + 2] + a[i + 5]) * _cl[2] >= 0) pathSegL(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], a[i + 5]);
  }
  ctx.strokeStyle = '#17263c'; ctx.globalAlpha = fade * 0.7; ctx.lineWidth = 0.7; ctx.stroke();
  const light = (x, y, z, kind, power, size) => {
    l2w(x, y, z, _w);
    queueGlow(_w[0], _w[1], _w[2], size || 0.5, kind, power * fade, true);
  };
  camLocal(_cl);
  // A side observer sees the near navigation light; aft observers see the white tail.
  if (_cl[2] >= -1 && _cl[0] > -this.D * 0.35) light(-6.1, 0.9, model.span / 2, 'red', 0.75);
  if (_cl[2] <= 1 && _cl[0] > -this.D * 0.35) light(-6.1, 0.9, -model.span / 2, 'green', 0.75);
  if (_cl[0] < this.D * 0.2) light(-model.length / 2, 0.5, 0, 'white', 0.55);
  const beacon = perf % 1.2;
  if (beacon < 0.12) light(0, _cl[1] > 0 ? model.radius : -model.radius, 0, 'red', 0.75, 0.65);
  const strobe = perf % 1.4;
  if (strobe < 0.045 || (strobe > 0.12 && strobe < 0.165)) {
    for (const side of [-1, 1]) light(-6.8, 1, side * model.span / 2, 'white', 0.9, 0.75);
  }
  ctx.globalAlpha = 1;
};

/* --- truck traffic: gate stop-and-go with follow behaviour --- */
const gate = { x: 132, stopX: 120.2, arm: 0, open: false };
const trucks = [
  { s: 34, v: 5, cleared: false, dwell: 0, wheel: 0, vmax: 5.6, tpl: TPL.truckChassis },
  { s: 96, v: 4, cleared: false, dwell: 0, wheel: 0, vmax: 5.2, tpl: TPL.truck },
  { s: -44, v: 5, cleared: false, dwell: 0, wheel: 0, vmax: 5.8, tpl: TPL.truckChassis }
];
function pickTrailer() { return rng() < 0.55 ? TPL.truckChassis : TPL.truck; }
const TRUCK_LEN = 19.5, T_ACC = 0.85, T_BRK = 1.8;

// Following uses the leader's stopping distance, a time headway, and bounded jerk.
function driveTruck(tr, leader, dir, stop, dt) {
  let desired = tr.vmax, distance = Infinity;
  if (leader) {
    distance = dir * (leader.s - tr.s) - TRUCK_LEN - 3.2;
    const room = Math.max(0, distance - tr.v * 1.1);
    desired = Math.min(desired, Math.sqrt(leader.v * leader.v + 2 * T_BRK * room));
  }
  if (stop !== null) {
    const remain = Math.max(0, dir * (stop - tr.s));
    distance = Math.min(distance, remain);
    desired = Math.min(desired, Math.sqrt(2 * T_BRK * remain), remain * 1.1);
  }
  const oldV = tr.v;
  const command = Math.max(-T_BRK, Math.min(T_ACC, (desired - oldV) * 1.6));
  tr.accel = approach(tr.accel || 0, command, 1.8 * dt);
  tr.v = Math.max(0, Math.min(tr.vmax, oldV + tr.accel * dt));
  let travel = (oldV + tr.v) * 0.5 * dt;
  // Contact protection is a final invariant, not the normal braking controller.
  if (travel > distance) { travel = Math.max(0, distance); tr.v = 0; tr.accel = 0; }
  if (stop !== null && distance < 0.025 && tr.v < 0.06) { tr.v = 0; tr.accel = 0; }
  tr.s += dir * travel;
  tr.wheel += travel / 0.55;
  tr.braking = tr.accel < -0.08 || (stop !== null && tr.v < 0.1);
}
function updateTrucks(dt) {
  const sorted = [...trucks].sort((a, b) => a.s - b.s);
  gate.open = false;
  for (let i = sorted.length - 1; i >= 0; i--) {
    const tr = sorted[i], leader = sorted[i + 1];
    if (!tr.cleared && gate.stopX - tr.s < 0.05 && tr.v < 0.08) {
      if (!tr.inspecting) { tr.inspecting = true; tr.dwell = 3.2; }
      tr.dwell = Math.max(0, tr.dwell - dt);
      if (tr.dwell === 0) {
        gate.open = true;
        if (gate.arm >= 1.28) tr.cleared = true;
      }
    }
    if (tr.cleared && tr.s < gate.x + TRUCK_LEN / 2 + 1.5) gate.open = true;
    driveTruck(tr, leader, 1, tr.cleared ? null : gate.stopX, dt);
    if (tr.s > 325) {
      tr.s = Math.min(-205 - rng() * 55, ...trucks.filter(t => t !== tr).map(t => t.s - 65));
      tr.v = tr.vmax * 0.8; tr.accel = 0; tr.cleared = false; tr.inspecting = false;
      tr.dwell = 0; tr.tpl = pickTrailer();
    }
  }
  gate.arm = approach(gate.arm, gate.open ? 1.32 : 0, 0.7 * dt);
}
function truckGlows(x, rz, dir, tr, f) {
  const t = tr.tpl;
  for (const l of t.lightsF) queueGlow(x + dir * l[0], l[1], rz + dir * l[2], 0.24, 'white', 0.8 * f, false, true);
  for (const l of t.lightsM) queueGlow(x + dir * l[0], l[1], rz + dir * l[2], 0.11, 'amber', 0.4 * f, true);
  for (const l of t.lightsR) queueGlow(x + dir * l[0], l[1], rz + dir * l[2], 0.2, 'red', (tr.braking ? 0.95 : 0.45) * f);
  for (const l of t.lightsRM) queueGlow(x + dir * l[0], l[1], rz + dir * l[2], 0.12, 'red', 0.4 * f, true);
  queueBeam(x + dir * 9.85, rz, dir, 15, f);
}

const gateArmObj = new Obj(gate.x, 2, ROAD_Z - 3.4);
function drawTrucks() {
  for (const tr of trucks) {
    const f = fog(dist(tr.s, 2, ROAD_Z));
    if (f <= FOG_MIN + 0.005 && (tr.s < -90 || tr.s > 220)) continue;
    push(tr.tpl, tr.s, 0, ROAD_Z, 0, 0, tr.wheel, f, 0);
    truckGlows(tr.s, ROAD_Z, 1, tr, f);
  }
  /* gate arm swings up when a truck is released */
  const armLen = 5.4;
  const py = 1.2, pz = ROAD_Z - 3.4;
  const ey = py + armLen * Math.sin(gate.arm), ez = pz + armLen * Math.cos(gate.arm);
  const a = gateArmObj.lines.red = [];
  seg(a, gate.x + 0.25, py, pz, gate.x + 0.25, ey, ez);
  seg(a, gate.x + 0.25, py + 0.22, pz, gate.x + 0.25, ey + 0.22 * Math.cos(gate.arm), ez - 0.22 * Math.sin(gate.arm));
  const d = gateArmObj.lines.redDim = [];
  wbox(d, gate.x - 0.1, 0, pz - 0.35, gate.x + 0.6, 1.3, pz + 0.35);   // arm pedestal
  push(gateArmObj, 0, 0, 0, 0, 0, null, fog(dist(gate.x, 1.5, ROAD_Z)), 0);
  queueGlow(gate.x + 0.25, ey, ez, 0.2, 'red', 0.7);
}

/* --- exit lane: trucks that already cleared the gate roll past the camera --- */
const trucks2 = [
  { s: 15, v: 6, vmax: 6.7, wheel: 0, tpl: TPL.truck },
  { s: -95, v: 6, vmax: 6.3, wheel: 0, tpl: TPL.truckChassis }
];
function updateTrucks2(dt) {
  const sorted = [...trucks2].sort((a, b) => a.s - b.s);
  for (let i = sorted.length - 1; i >= 0; i--) {
    const tr = sorted[i]; driveTruck(tr, sorted[i + 1], 1, null, dt);
    if (tr.s > 400) {
      tr.s = Math.min(-210 - rng() * 50, ...trucks2.filter(t => t !== tr).map(t => t.s - 65));
      tr.v = tr.vmax * 0.85; tr.accel = 0; tr.tpl = pickTrailer();
    }
  }
}
function drawTrucks2() {
  for (const tr of trucks2) {
    if (tr.s < -60) continue;
    const f = fog(dist(tr.s, 2, ROAD2_Z));
    push(tr.tpl, tr.s, 0, ROAD2_Z, 0, 0, tr.wheel, f, 0);
    truckGlows(tr.s, ROAD2_Z, 1, tr, f);
  }
}

/* --- inbound lane (outermost, far right): opposing traffic heading down-corridor --- */
const trucks3 = [
  { s: 120, v: 6, vmax: 6.4, wheel: 0, tpl: TPL.truckChassis },
  { s: 300, v: 6, vmax: 6.7, wheel: 0, tpl: TPL.truck }
];
function updateTrucks3(dt) {
  const sorted = [...trucks3].sort((a, b) => b.s - a.s);
  for (let i = sorted.length - 1; i >= 0; i--) {
    const tr = sorted[i]; driveTruck(tr, sorted[i + 1], -1, null, dt);
    if (tr.s < -180) {
      tr.s = Math.max(440 + rng() * 70, ...trucks3.filter(t => t !== tr).map(t => t.s + 65));
      tr.v = tr.vmax * 0.85; tr.accel = 0; tr.tpl = pickTrailer();
    }
  }
}
function drawTrucks3() {
  for (const tr of trucks3) {
    const f = fog(dist(tr.s, 2, ROAD3_Z));
    if (f <= FOG_MIN + 0.005 && tr.s > 200) continue;
    push(tr.tpl, tr.s, 0, ROAD3_Z, Math.PI, 0, tr.wheel, f, 0);
    truckGlows(tr.s, ROAD3_Z, -1, tr, f);
  }
}

/* --- forklift working the stack aisle: shuttles a pile of crates between the
       two aisle-end stacks, one box at a time --- */
const forklift = {
  x: 60, z: 34, yaw: Math.PI / 2, v: 0, dir: -1, phase: 'drive', pause: 0, wheel: 0, carry: false,
  lift: 0.25, liftTarget: 0.25,
  Z0: 22, Z1: 46, X: 60,
  VMAX: 1.8, ACC: 0.65, BRK: 1.0,
  LVL: 1.3,
  STANDOFF: 1.6, CREEP: 0.35, TURN_R: 1.7,
  stacks: {
    A: { x: 60, z: 20.42, yaw: Math.PI / 2, n: 3 },
    B: { x: 63.4, z: 47.58, yaw: -Math.PI / 2, n: 0 }
  }
};
forklift.endStack = function () { return this.dir > 0 ? this.stacks.B : this.stacks.A; };
forklift.update = function (dt) {
  const rate = this.liftTarget > this.lift ? 0.45 : 0.55;
  if (Math.abs(this.liftTarget - this.lift) > 0.02) {
    this.lift = approach(this.lift, this.liftTarget, rate * dt);
  }
  const stopZ = this.dir > 0 ? this.Z1 : this.Z0;
  const standZ = stopZ - this.dir * this.STANDOFF;
  if (this.phase === 'drive') {
    const remain = (standZ - this.z) * this.dir;
    const vAllow = Math.sqrt(Math.max(0, 2 * this.BRK * remain));
    this.v = Math.min(this.carry ? 1.35 : this.VMAX, vAllow, this.v + this.ACC * dt);
    this.z += this.dir * this.v * dt;
    this.wheel += this.v * dt / 0.45;
    if (remain <= 0.05 && this.v < 0.3) {
      this.v = 0; this.z = standZ;
      const st = this.endStack();
      if (this.carry) {
        this.liftTarget = st.n * this.LVL + 0.1;
        this.phase = 'raise';
      } else if (st.n > 0) {
        this.liftTarget = (st.n - 1) * this.LVL + 0.08;
        this.phase = 'raise';
      } else {
        this.phase = 'wait'; this.pause = 1.3;
      }
    }
  } else if (this.phase === 'raise') {
    if (Math.abs(this.lift - this.liftTarget) <= 0.03) this.phase = 'approach';
  } else if (this.phase === 'approach') {
    this.z += this.dir * this.CREEP * dt;
    this.wheel += this.CREEP * dt / 0.45;
    if ((stopZ - this.z) * this.dir <= 0.02) { this.z = stopZ; this.phase = 'hold'; this.pause = 0.6; }
  } else if (this.phase === 'hold') {
    this.pause -= dt;
    if (this.pause <= 0) {
      const st = this.endStack();
      if (this.carry) { st.n++; this.carry = false; }
      else { st.n--; this.carry = true; this.liftTarget = this.lift + 0.14; }
      this.phase = 'retreat';
    }
  } else if (this.phase === 'retreat') {
    this.z -= this.dir * this.CREEP * dt;
    this.wheel -= this.CREEP * dt / 0.45;
    if ((this.z - standZ) * this.dir <= 0.02) { this.z = standZ; this.liftTarget = 0.25; this.phase = 'lower'; }
  } else if (this.phase === 'lower') {
    if (Math.abs(this.lift - this.liftTarget) <= 0.03) { this.phase = 'wait'; this.pause = 0.5 + rng() * 0.8; }
  } else if (this.phase === 'wait') {
    this.pause -= dt;
    if (this.pause <= 0) {
      this.turnStart = this.yaw; this.turnTravel = 0; this.v = 0;
      this.turnCX = this.x + this.TURN_R * Math.sin(this.yaw);
      this.turnCZ = this.z + this.TURN_R * Math.cos(this.yaw);
      this.phase = 'turn';
    }
  } else if (this.phase === 'turn') {
    const remain = Math.PI * this.TURN_R - this.turnTravel;
    this.v = Math.min(0.65, Math.sqrt(Math.max(0, 2 * 0.5 * remain)), this.v + 0.45 * dt);
    const ds = Math.min(remain, this.v * dt);
    this.turnTravel += ds; this.wheel -= ds / 0.45;
    this.yaw = this.turnStart + this.turnTravel / this.TURN_R;
    this.x = this.turnCX - this.TURN_R * Math.sin(this.yaw);
    this.z = this.turnCZ - this.TURN_R * Math.cos(this.yaw);
    if (remain < 0.003) {
      this.yaw = this.turnStart + Math.PI;
      this.x = this.turnCX - this.TURN_R * Math.sin(this.yaw);
      this.z = this.turnCZ - this.TURN_R * Math.cos(this.yaw);
      this.v = 0; this.dir *= -1; this.phase = 'drive';
    }

  }
};
forklift.draw = function () {
  for (const k in this.stacks) {
    const st = this.stacks[k];
    if (!st.n) continue;
    const fs = fog(dist(st.x, 1, st.z));
    for (let i = 0; i < st.n; i++) push(TPL_CRATE, st.x, i * this.LVL, st.z, st.yaw, 0, null, fs, 0, i * 0.01);
  }
  const yawq = this.yaw;
  const f = fog(dist(this.x, 1.5, this.z));
  push(TPL.forklift, this.x, 0, this.z, yawq, 0, this.wheel, f, 0);
  push(TPL_CARR, this.x, this.lift, this.z, yawq, 0, null, f, 0, -0.05);
  if (this.carry) push(TPL_LOAD, this.x, this.lift, this.z, yawq, 0, null, f, 0, -0.06);
  const b = TPL.forklift.beacon;
  const cy = Math.cos(yawq), sy = Math.sin(yawq);
  queueGlow(this.x + b[0] * cy + b[2] * sy, b[1], this.z - b[0] * sy + b[2] * cy, 0.16, 'amber',
    this.v > 0.2 ? 0.6 + 0.35 * Math.sin(perf * 9) : 0.28, true);
};

/* ---------------------------------------------------------------- atmosphere: exhaust, river fog */

/* soft haze sprite in a given tint, shared by the exhaust puffs and the fog banks */
function makeHaze(rgb) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(' + rgb + ',0.85)');
  gr.addColorStop(0.4, 'rgba(' + rgb + ',0.42)');
  gr.addColorStop(0.75, 'rgba(' + rgb + ',0.1)');
  gr.addColorStop(1, 'rgba(' + rgb + ',0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return c;
}
const PUFF_SPR = makeHaze('126,146,196');   // diesel haze: grey-blue, lit by the yard
const FOG_SPR = makeHaze('120,150,215');

const WIND = { x: 0.5, z: 0.4 };   // light breeze up the corridor and across the yard

/* lamp spill reaching a point, same falloff the face shading uses */
function lampLit(x, y, z) {
  let lit = 0;
  for (const p of lightPools) {
    const dx = p.x - x, dy = p.y - y, dz = p.z - z;
    const d2 = dx * dx + dy * dy + dz * dz;
    const rr = p.r * p.r * 1.6;
    if (d2 > rr * 14) continue;
    lit += p.i * (rr / (d2 + rr));
  }
  return lit;
}

/* --- diesel exhaust: a puff leaves each locomotive's stack on a cadence set by the
       throttle. The mainline unit holds track speed and puffs steadily; a switcher
       notches up while it shoves its cut forward and idles between moves. Puffs keep the
       engine's speed for a moment, lose it to drag, rise, drift on the wind, swell and
       thin. Each is a solid in the painter list so stacks and sheds occlude it. --- */
const puffs = [], puffObjs = [];
const PUFF_MAX = 96;
function emitPuff(x, y, z, vx, k) {
  if (puffs.length >= PUFF_MAX) return;
  puffs.push({
    x, y, z, vx: vx + (rng() - 0.5) * 0.8, vy: 2.0 + rng() * 0.8 + k * 1.0, vz: (rng() - 0.5) * 1.2,
    age: 0, life: 3.2 + rng() * 1.4 + k * 1.5, r0: 0.6 + k * 0.4, k
  });
}
const exhaust = { tMain: 0, tCut: [0, 0] };
function updateExhaust(dt) {
  if (train.gap <= 0 && train.x > -200 && train.x < 420) {
    exhaust.tMain -= dt;
    if (exhaust.tMain <= 0) {
      exhaust.tMain = 0.26 + rng() * 0.1;
      emitPuff(train.x + 0.82, 4.25, TRACK_MAIN, train.v, 0.55);
    }
  }
  for (let i = 0; i < rail.list.length; i++) {
    const c = rail.list[i];
    if (c.state === 'idle' || c.fade < 0.3) continue;
    const moving = c.v > 0.05;
    exhaust.tCut[i] -= dt;
    if (exhaust.tCut[i] <= 0) {
      exhaust.tCut[i] = moving ? 0.22 + rng() * 0.08 : 0.9 + rng() * 0.4;
      emitPuff(c.x + LOCO_OFF + 0.82, 4.25, TRACK_CUT, c.v, moving ? 0.9 : 0.35);
    }
  }
  for (let i = puffs.length - 1; i >= 0; i--) {
    const p = puffs[i];
    p.age += dt;
    if (p.age >= p.life) { puffs[i] = puffs[puffs.length - 1]; puffs.pop(); continue; }
    const drag = Math.exp(-dt * 1.6);
    p.vx = WIND.x + (p.vx - WIND.x) * drag;
    p.vz = WIND.z + (p.vz - WIND.z) * drag;
    p.vy = 0.4 + (p.vy - 0.4) * Math.exp(-dt * 0.6);
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  }
}
function puffCustom(f) {
  const p = this.p;
  const s = projPoint(p.x, p.y, p.z);
  if (!s) return;
  const t = p.age / p.life;
  const r = p.r0 + p.age * (1.3 + p.k * 0.8);
  const rs = focal * r / s[2];
  if (rs < 0.8) return;
  const env = Math.min(1, t * 8) * Math.pow(1 - t, 1.1);
  const lit = 0.7 + 0.4 * Math.min(1.2, lampLit(p.x, p.y, p.z));
  const a = Math.min(0.5, (0.24 + 0.16 * p.k) * env * lit * f);
  const w = rs * (1 + 0.35 * t), h = rs * (1 - 0.1 * t);   // wind shear flattens it as it ages
  /* normal compositing: smoke dims what sits behind it rather than glowing */
  ctx.globalAlpha = a;
  ctx.drawImage(PUFF_SPR, s[0] - w, s[1] - h, w * 2, h * 2);
}
function drawPuffs() {
  for (let i = 0; i < puffs.length; i++) {
    const p = puffs[i];
    let o = puffObjs[i];
    if (!o) { o = puffObjs[i] = new Obj(0, 0, 0).done(); o.custom = puffCustom; o.selfLit = true; }
    o.p = p;
    o.ref[0] = p.x; o.ref[1] = p.y; o.ref[2] = p.z;
    o.radius = p.r0 + p.age * 2.2 + 0.5;
    push(o, 0, 0, 0, 0, 0, null, fog(dist(p.x, p.y, p.z)), 0);
  }
}

/* --- river fog: low banks off the Mississippi drifting across the far yard on the
       breeze. Each bank is a few overlapping lobes a couple of metres thick; it thickens
       where a lamp pool lights it and thins out again at the edges of its run. Banks are
       painter-sorted so the far sheds and the silos soften behind them while nearer
       solids stay crisp. --- */
const fogBanks = [], fogObjs = [];
const FOG_X0 = 160, FOG_X1 = 320, FOG_Z0 = -100, FOG_Z1 = 30;
function buildFogBanks() {
  for (let i = 0; i < 7; i++) {
    const lobes = [{ dx: 0, dz: 0, s: 1 }];
    const nl = 1 + Math.floor(rng() * 2);
    for (let l = 0; l < nl; l++) lobes.push({ dx: (rng() - 0.5) * 0.9, dz: (rng() - 0.5) * 0.6, s: 0.55 + rng() * 0.3 });
    fogBanks.push({
      x: FOG_X0 + rng() * (FOG_X1 - FOG_X0), z: FOG_Z0 + rng() * (FOG_Z1 - FOG_Z0),
      w: 40 + rng() * 48, d: 18 + rng() * 16, th: 2.4 + rng() * 1.6,
      vz: 0.3 + rng() * 0.45, vx: (rng() - 0.5) * 0.12,
      a: 0.36 + rng() * 0.16, ph: rng() * 6.3, lobes
    });
  }
}
function updateFogBanks(dt) {
  for (const b of fogBanks) {
    b.z += b.vz * dt; b.x += b.vx * dt;
    if (b.z > FOG_Z1) { b.z = FOG_Z0; b.x = FOG_X0 + rng() * (FOG_X1 - FOG_X0); }   // faded out: re-enter upwind
  }
}
function fogCustom(f) {
  const b = this.p;
  const edge = 28;
  const fade = Math.min(1, (b.z - FOG_Z0) / edge, (FOG_Z1 - b.z) / edge);
  if (fade <= 0) return;
  const breathe = 0.85 + 0.15 * Math.sin(perf * 0.25 + b.ph);
  const lit = 0.8 + Math.min(1.2, lampLit(b.x, 1, b.z) * 1.5);
  const fx = vSY, fz = vCY;   // view forward on the ground plane
  for (const l of b.lobes) {
    const cx = b.x + l.dx * b.w, cz = b.z + l.dz * b.d;
    const w = b.w * l.s, d = b.d * l.s, th = b.th * l.s;
    const c = projPoint(cx, th * 0.5, cz);
    if (!c) continue;
    const top = projPoint(cx + fx * d * 0.5, th, cz + fz * d * 0.5);
    const near = projPoint(cx - fx * d * 0.5, 0, cz - fz * d * 0.5);
    if (!top || !near) continue;
    const ws = focal * w * 0.5 / c[2];
    if (ws < 4) continue;
    const hs = Math.max(2.5, (near[1] - top[1]) * 0.5);
    const cy = (near[1] + top[1]) * 0.5;
    const a = Math.min(0.6, b.a * l.s * fade * breathe * lit * (0.5 + 0.5 * f));
    /* soft halo, then the denser core */
    ctx.globalAlpha = a * 0.55;
    ctx.drawImage(FOG_SPR, c[0] - ws * 1.5, cy - hs * 1.9, ws * 3, hs * 3.8);
    ctx.globalAlpha = a;
    ctx.drawImage(FOG_SPR, c[0] - ws, cy - hs, ws * 2, hs * 2);
  }
}
function drawFogBanks() {
  for (let i = 0; i < fogBanks.length; i++) {
    const b = fogBanks[i];
    let o = fogObjs[i];
    if (!o) { o = fogObjs[i] = new Obj(0, 0, 0).done(); o.custom = fogCustom; o.selfLit = true; }
    o.p = b;
    o.ref[0] = b.x; o.ref[1] = b.th * 0.5; o.ref[2] = b.z;
    o.radius = b.w * 0.75 + b.d;
    push(o, 0, 0, 0, 0, 0, null, fog(dist(b.x, 1, b.z)), 0, b.d * 0.5);
  }
}

/* ---------------------------------------------------------------- render */

function drawBackground() {
  const hy = halfH - focal * Math.tan(CAM.pitch + par.pitch);
  ctx.globalAlpha = 1;
  const sky = ctx.createLinearGradient(0, 0, 0, hy);
  sky.addColorStop(0, '#03071a');
  sky.addColorStop(0.55, '#060d24');
  sky.addColorStop(1, '#0c183a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, Math.ceil(hy) + 1);
  const gnd = ctx.createLinearGradient(0, hy, 0, H);
  gnd.addColorStop(0, '#0a1531');
  gnd.addColorStop(0.28, '#070f25');
  gnd.addColorStop(1, '#04091a');
  ctx.fillStyle = gnd;
  ctx.fillRect(0, hy, W, H - hy + 1);
  /* horizon haze */
  const band = ctx.createLinearGradient(0, hy - 80, 0, hy + 110);
  band.addColorStop(0, 'rgba(110,150,255,0)');
  band.addColorStop(0.5, 'rgba(110,150,255,0.07)');
  band.addColorStop(1, 'rgba(110,150,255,0)');
  ctx.fillStyle = band;
  ctx.fillRect(0, hy - 80, W, 190);
  /* faint sodium/city glow low on the horizon toward the corridor. Squashed into an
     ellipse that fits inside its fill rect, so the gradient never ends in a hard edge */
  ctx.save();
  ctx.translate(W * 0.68, hy + 10);
  ctx.scale(1, 0.28);
  const cr = W * 0.42;
  const cg = ctx.createRadialGradient(0, 0, 0, 0, 0, cr);
  cg.addColorStop(0, 'rgba(255,120,110,0.05)');
  cg.addColorStop(1, 'rgba(255,120,110,0)');
  ctx.fillStyle = cg;
  ctx.fillRect(-cr, -cr, cr * 2, cr * 2);
  ctx.restore();
}

/* soft haze straddling the horizon: fades the far plain and the mountain bases together */
function drawHorizonHaze() {
  const hy = halfH - focal * Math.tan(CAM.pitch + par.pitch);
  const g = ctx.createLinearGradient(0, hy - 26, 0, hy + 70);
  g.addColorStop(0, 'rgba(12,22,50,0)');
  g.addColorStop(0.3, 'rgba(12,22,50,0.75)');
  g.addColorStop(0.55, 'rgba(11,20,46,0.55)');
  g.addColorStop(1, 'rgba(8,15,36,0)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = g;
  ctx.fillRect(0, hy - 26, W, 96);
}

/* low ground mist over the far plain, lit faintly by the yard: dissolves the far edge of
   the paved grid into the ridge bases so the ground recedes instead of ending in a line.
   Screen rows come from ground distance: a ground point d metres out sits focal*camY/d
   below the horizon. */
function drawGroundHaze() {
  const hy = halfH - focal * Math.tan(CAM.pitch + par.pitch);
  const k = focal * CAM.y;
  const y0 = hy + k / 1100, y1 = hy + k / 390, y2 = hy + k / 210;
  if (y2 - y0 < 4) return;
  const g = ctx.createLinearGradient(0, y0, 0, y2);
  const m = (y1 - y0) / (y2 - y0);
  g.addColorStop(0, 'rgba(26,42,88,0)');
  g.addColorStop(m * 0.55, 'rgba(26,42,88,0.42)');
  g.addColorStop(m, 'rgba(24,39,82,0.62)');
  g.addColorStop(m + (1 - m) * 0.45, 'rgba(16,28,62,0.28)');
  g.addColorStop(1, 'rgba(12,22,50,0)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = g;
  ctx.fillRect(0, y0, W, y2 - y0);
}

function drawGround() {
  ctx.globalAlpha = 1;
  for (const t of groundFills) {
    const p0 = projPoint(t.x0, 0.01, t.z0), p1 = projPoint(t.x1, 0.01, t.z0);
    const p2 = projPoint(t.x1, 0.01, t.z1), p3 = projPoint(t.x0, 0.01, t.z1);
    if (!p0 || !p1 || !p2 || !p3) continue;
    ctx.fillStyle = t.c;
    ctx.beginPath();
    ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]);
    ctx.closePath();
    ctx.fill();
  }
  for (const key of STYLE_ORDER) {
    for (const ch of ground[key]) {
      ctx.beginPath();
      const a = ch.arr;
      for (let i = 0; i < a.length; i += 6) {
        pathSeg(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], a[i + 5]);
      }
      strokeStyled(key, ch.fog);
    }
  }
}

let perf = 0;
let lastFrameMs = 0;
let dbgEl = null;   // debug readout element (declared here: render() runs before the debug section below)
function render(t) {
  const t0 = DEBUG ? performance.now() : 0;
  perf = t;
  computeView(t);
  drawBackground();
  drawSky(t);
  drawMountains();
  drawHorizonHaze();
  aircraft.draw();
  drawGround();
  drawGroundHaze();

  /* collect this frame's solids */
  frameN = 0;
  for (const s of statics) push(s.o, s.px, s.py, s.pz, s.yaw, 0, null, s.f, 0);
  forklift.draw();
  rail.draw();
  delivery.draw();
  crane.draw();
  train.draw();
  drawTrucks();
  drawTrucks2();
  drawTrucks3();
  drawPuffs();
  drawFogBanks();
  const list = sortFrame(frame.slice(0, frameN));

  drawShadows(list);
  drawLighting();
  drawFrame(list);
  drawCones();
  drawGlows(t);
  ctx.globalAlpha = 1;
  if (DEBUG) { lastFrameMs = performance.now() - t0; drawDebug(); }
}

/* ---------------------------------------------------------------- loop */

let last = 0, frames = 0;
/* advance every actor by dt seconds */
function tick(dt) {
  train.update(dt);
  rail.update(dt);
  crane.update(dt);
  delivery.update(dt);
  aircraft.update(dt);
  updateTrucks(dt);
  updateTrucks2(dt);
  updateTrucks3(dt);
  forklift.update(dt);
  updateExhaust(dt);
  updateFogBanks(dt);

  par.yaw += (par.tYaw - par.yaw) * Math.min(1, dt * 2.5);
  par.pitch += (par.tPitch - par.pitch) * Math.min(1, dt * 2.5);
}

const STEP = 1 / 120;
let accumulator = 0, simulationTime = 0, raf = 0, inView = true, paused = REDUCED;
function canAnimate() { return !paused && !document.hidden && inView; }
function syncPlayback() {
  if (canAnimate() && !raf) { last = 0; raf = requestAnimationFrame(frameLoop); }
  else if (!canAnimate() && raf) { cancelAnimationFrame(raf); raf = 0; last = 0; }
}
function frameLoop(ms) {
  raf = 0;
  if (!canAnimate()) return;
  const now = ms / 1000;
  // Fixed substeps make springs, stopping distances and turns independent of display Hz.
  accumulator += Math.min(0.1, last ? now - last : STEP);
  last = now;
  while (accumulator >= STEP) {
    tick(STEP); simulationTime += STEP; accumulator -= STEP;
  }
  frames++; render(simulationTime);
  raf = requestAnimationFrame(frameLoop);
}
document.addEventListener('visibilitychange', syncPlayback);
new IntersectionObserver(entries => { inView = entries[0].isIntersecting; syncPlayback(); }, {threshold: 0}).observe(hero);
motionQuery.addEventListener('change', () => {
  REDUCED = motionQuery.matches; paused = REDUCED;
  par.yaw = par.pitch = par.tYaw = par.tPitch = 0;
  syncPlayback(); render(simulationTime);
});

/* ---------------------------------------------------------------- sizing & input */

function resize() {
  DPR = Math.min(1.5, window.devicePixelRatio || 1);
  W = hero.clientWidth;
  H = hero.clientHeight;
  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  halfW = W / 2;
  const portrait = W / H < 0.85;
  halfH = portrait ? H * 0.70 : H * 0.55;
  focal = (H / 2) / Math.tan((CAM.fov + (portrait ? 8 * Math.PI / 180 : 0)) / 2);
  viewYawOff = portrait ? -0.24 : 0;
  render(simulationTime);
}
buildWorld();
new ResizeObserver(resize).observe(hero);
resize();
/* paint one frame immediately so the hero is never blank before the first rAF
   (e.g. when the page opens in a background tab) */
computeView(0); render(0);

hero.addEventListener('pointermove', (e) => {
  if (REDUCED || paused || e.pointerType !== 'mouse') return;
  const r = hero.getBoundingClientRect();
  par.tYaw = ((e.clientX - r.left) / r.width - 0.5) * 0.018;
  par.tPitch = ((e.clientY - r.top) / r.height - 0.5) * 0.009;
});
hero.addEventListener('pointerleave', () => { par.tYaw = 0; par.tPitch = 0; });
syncPlayback();

/* ---------------------------------------------------------------- debug */

window.TUNE = {
  CAM,
  set(patch) { Object.assign(CAM, patch); focal = (H / 2) / Math.tan(CAM.fov / 2); },
  get() {
    return { x: CAM.x, y: CAM.y, z: CAM.z, yaw: +(CAM.yaw * 180 / Math.PI).toFixed(2),
      pitch: +(CAM.pitch * 180 / Math.PI).toFixed(2), fov: +(CAM.fov * 180 / Math.PI).toFixed(1) };
  },
  stats() { return { objects: frameN, statics: statics.length, frameMs: +lastFrameMs.toFixed(2), dpr: DPR, frames, reduced: REDUCED, paused, running: !!raf, simulationTime, size: [W, H] }; },
  resize,
  render() { render(perf); },
  crane, rail, delivery, forklift, train, trucks, trucks2, trucks3, gate, aircraft, puffs, fogBanks,
  pause(value = true) { paused = value; syncPlayback(); },
  models: { aircraft: AIRLINERS, vehicles: TPL },
  moon(p) { if (p !== undefined) moonPhase = ((p % 1) + 1) % 1; return moonPhase; },
  /* step the simulation by hand (n ticks of dt seconds) and paint the result */
  step(dt, n) { for (let i = 0; i < (n || 1); i++) { let remaining = dt; while (remaining > 1e-9) { const h = Math.min(STEP, remaining); tick(h); simulationTime += h; remaining -= h; } } render(simulationTime); },
  proj: projPoint,
  lightAt
};

function drawDebug() {
  if (!dbgEl) {
    dbgEl = document.createElement('div');
    dbgEl.style.cssText = 'position:fixed;top:70px;right:12px;z-index:99;font:11px monospace;color:#9fb;white-space:pre;background:rgba(0,0,0,.5);padding:8px;';
    document.body.appendChild(dbgEl);
  }
  dbgEl.textContent =
    `cam ${CAM.x.toFixed(1)}, ${CAM.y.toFixed(1)}, ${CAM.z.toFixed(1)}\n` +
    `yaw ${(CAM.yaw * 180 / Math.PI).toFixed(1)}  pitch ${(CAM.pitch * 180 / Math.PI).toFixed(1)}  fov ${(CAM.fov * 180 / Math.PI).toFixed(0)}\n` +
    `objects ${frameN}  render ${lastFrameMs.toFixed(1)} ms`;
}
if (DEBUG) {
  window.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === 'ArrowLeft') CAM.yaw -= 0.01;
    else if (k === 'ArrowRight') CAM.yaw += 0.01;
    else if (k === 'ArrowUp') CAM.pitch -= 0.005;
    else if (k === 'ArrowDown') CAM.pitch += 0.005;
    else if (k === 'a') CAM.x -= 2;
    else if (k === 'd') CAM.x += 2;
    else if (k === 'w') CAM.z += 2;
    else if (k === 's') CAM.z -= 2;
    else if (k === 'r') CAM.y += 1;
    else if (k === 'f') CAM.y -= 1;
    else if (k === '-') CAM.fov += 0.02;
    else if (k === '=') CAM.fov -= 0.02;
    else if (k === 'p') console.log(JSON.stringify(window.TUNE.get()));
    else return;
    focal = (H / 2) / Math.tan(CAM.fov / 2);
    e.preventDefault();
  });
}

})();
