/* Terminus hero scene — 3D wireframe intermodal yard on <canvas>.
   World units are meters: X runs down the corridor (receding upper-right on screen),
   Y is up, Z runs across the yard (increasing toward screen-left).

   Rendering model — hidden-line wireframe. Buildings, containers and the crane
   use boxes with face-bound detail. Every vehicle — trucks, the terminal
   tractor, pickups, the forklift, locomotives and container flatcars — is built from
   profiled body sections with opaque panels, glazing and trim over paired wheel
   banks, drawn far to near along its length, with side tags for sills and
   sideframes that must change order with the viewing side. All of it sits on
   soft contact shadows and shares the yard's night lighting (lamp pools, cones,
   headlight beams, wet-ground reflections). */
(function () {
'use strict';

/* Performance: the yard draws some 80,000 canvas calls a frame. Everything that draws
   lives in yardScene(), which touches no DOM, so the page hands the canvas to a
   worker (OffscreenCanvas) and the yard renders on its own thread: the cursor, the
   scroll effects and the rest of the page never wait on it. Where a browser can't
   do that, or with ?debug (window.TUNE needs the page), it runs on the page as
   before. The page side (scroll position, pointer, sizes) is at the end of the file. */
function yardScene(host) {
'use strict';

/* ---------------------------------------------------------------- setup */

const canvas = host.canvas;
const ctx = canvas.getContext('2d');
if (!ctx) return null;
const economical = host.economical;
const view = { target: 0, u: 0, compact: false };
const unit = x => Math.max(0, Math.min(1, x));
const ease = q => q*q*(3-2*q);
let REDUCED = host.reduced;
const DEBUG = host.debug;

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

// Keep the real camera on the track axis. The vehicles and sky share this projection.
// The page reads the scroll position and passes it in as q (0 at the top of the approach).

function dolly(t) {
  if (DEBUG) return;
  const intro = REDUCED ? 0 : .13 * ease(unit((t - .7) / 4));
  const u = REDUCED ? 0 : intro + (1 - intro) * ease(view.u);
  const travel = 1.31 * u - .31 * u * u;
  CAM.x = -43 + 38 * travel;
  CAM.y = 30 - 22 * travel;
  CAM.z = -46 + 27 * travel;
  CAM.yaw = (64 + u) * Math.PI / 180;
  CAM.pitch = (13.8 - 5.1 * u - 7.7 * u * u) * Math.PI / 180;
  CAM.fov = (46 - 3 * travel) * Math.PI / 180;
  const shift = ease(unit((u - .12) / .85));
  halfH = H * (view.compact ? .745 - .165 * shift : .55);
  viewYawOff = view.compact ? -.235 - .015 * u : -.10 * shift;
  const extra = view.compact ? 8 + 11 * u : 0;
  focal = H * .5 / Math.tan((CAM.fov + extra * Math.PI / 180) / 2);
}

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

/* ---------------------------------------------------------------- noise (far shore) */

const noiseTab = new Float32Array(256);
{ const r = mulberry32(1958); for (let i = 0; i < 256; i++) noiseTab[i] = r(); }
function vnoise(x) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  const a = noiseTab[i & 255], b = noiseTab[(i + 1) & 255];
  return a + (b - a) * u;
}

/* ---------------------------------------------------------------- styles */

const STYLES = {
  bluff:     { c: [140, 170, 250], a: 0.11, w: 1,    nofog: true },
  shore:     { c: [150, 180, 255], a: 0.22, w: 1,    nofog: true },
  current:   { c: [158, 188, 255], a: 0.25, w: 1,    nofog: true },
  levee:     { c: [165, 190, 255], a: 0.34, w: 1,    nofog: true },
  bridge:    { c: [204, 219, 253], a: 0.70, w: 1,    nofog: true },
  bridgeDim: { c: [170, 194, 244], a: 0.40, w: 1,    nofog: true },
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
const STYLE_ORDER = ['bluff', 'shore', 'current', 'levee', 'bridge', 'bridgeDim', 'grid', 'gridMaj', 'road', 'tie', 'rail',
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
  if (this.upperBase) for (const cmd of this.upperBase) for (const point of cmd.points) grow(...point);
  if (this.road) for (const section of [...this.road, ...(this.upper || [])]) {
    for (const cmd of [...section.back, ...section.frame, ...section.body]) {
      for (const point of cmd.points) grow(...point);
    }
    if (section.solid) for (const b of section.solid.boxes) { grow(b.x0, b.y0, b.z0); grow(b.x1, b.y1, b.z1); }
  }
  if (this.wheels) for (const w of this.wheels) {
    grow(w.x-w.r,w.y-w.r,w.z);
    grow(w.x+w.r,w.y+w.r,w.z);
  }
  this.radius = Math.sqrt(r2) + 0.5;
  this.bounds = Number.isFinite(min[0]) ? { min, max } : null;
  if (this.road) for (const section of [...this.road, ...(this.upper || [])]) {
    for (const key of ['back', 'frame', 'body']) section[key] = mergeWires(section[key]);
  }
  if (this.upperBase) this.upperBase = mergeWires(this.upperBase);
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
/* A tire has two end faces and a tread. Paint the far bank before the frame
   and the near bank after it, so a view under the chassis sees both tracks.
   z is the outer sidewall. A dual axle has two separate casings per side. */
const tireRings = [8, 12, 20, 36].map(n => Array.from({ length: n }, (_, i) => {
  const a = i * 2 * Math.PI / n;
  return [Math.cos(a), Math.sin(a)];
}));
const tirePath = [new Float32Array(72), new Float32Array(72)];

function drawWheelBank(o, near, roll, light) {
  const side = (_cl[2] < 0 ? -1 : 1) * (near ? 1 : -1);
  const wheels = o.wheels;
  const forward = _cl[0] >= (o.x || 0);
  for (let k = 0; k < wheels.length; k++) {
    // Axles are stored rear to front. Reverse the draw order from behind.
    let index = forward ? k : wheels.length - 1 - k;
    // Each dual pair is stored inner, outer. Its nearer casing is drawn last.
    if (wheels[index].dual && near !== forward) index ^= 1;
    const w = wheels[index];
    if (Math.sign(w.z) !== side) continue;
    const width = w.width || w.r * (o.rail ? 0.24 : 0.55);
    const inner = w.z - side * width;
    const outside = (_cl[2] - w.z) * side > 0;
    const z = outside ? w.z : inner, back = outside ? inner : w.z;
    l2w(w.x, w.y, z, _w);
    const center = projPoint(_w[0], _w[1], _w[2]);
    if (!center) continue;
    const size = focal * w.r / center[2];
    if (center[0] < -3 * size || center[0] > W + 3 * size ||
        center[1] < -3 * size || center[1] > H + 3 * size) continue;
    const ring = tireRings[size < 3 ? 0 : size < 8 ? 1 : size < 20 ? 2 : 3];
    const n = ring.length;
    const brightness = light * (outside ? 1 : 0.64);
    // Both ends share a projected axis, even when viewed directly head-on.
    let clipped = false;
    for (let j = 0; j < 2; j++) {
      const pts = tirePath[j];
      for (let i = 0; i < n; i++) {
        l2w(w.x + ring[i][0] * w.r, w.y + ring[i][1] * w.r, j ? back : z, _w);
        toCam(_w[0], _w[1], _w[2], _a);
        if (_a[2] < NEAR) { clipped = true; break; }
        pts[2*i] = halfW + _a[0] * focal / _a[2];
        pts[2*i+1] = halfH - _a[1] * focal / _a[2];
      }
    }
    if (clipped) continue;
    // Join the two arcs at their tangents. No hidden loops through the rubber.
    const angle = Math.atan2(_cl[1] - w.y, _cl[0] - w.x);
    const first = Math.round(n * (angle / (2 * Math.PI) + 0.75));
    const p = tirePath[0], q = tirePath[1];
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const j = 2 * ((first + i) % n);
      if (i <= n/2) ctx.lineTo(q[j], q[j+1]);
      if (i >= n/2) ctx.lineTo(p[j], p[j+1]);
    }
    const start = 2 * (first % n);
    ctx.lineTo(p[start], p[start+1]);
    ctx.closePath();
    ctx.fillStyle = o.rail ? '#243246' : '#152136';
    ctx.globalAlpha = 1;
    ctx.fill();
    strokeStyled('wheel', brightness, 0.93, 0);
    const rotation = -(roll || 0) * (o.wheelRadius || 0.55) / w.r;
    if (size > 9 && !o.rail) {
      ctx.beginPath();
      const offset = (rotation * n / (Math.PI * 2) % 1 + 1) % 1;
      for (let i = 0; i < n/2; i++) {
        const j = 2 * ((first + i) % n), next = (j + 2) % (2*n);
        ctx.moveTo(p[j] + (p[next]-p[j])*offset, p[j+1] + (p[next+1]-p[j+1])*offset);
        ctx.lineTo(q[j] + (q[next]-q[j])*offset, q[j+1] + (q[next+1]-q[j+1])*offset);
      }
      strokeStyled('vehDim', brightness, 0.58, 0);
      if (size > 15) {
        ctx.beginPath();
        for (const u of [0.26, 0.74]) {
          for (let i = 0; i<=n/2; i++) {
            const j = 2 * ((first+i) % n);
            const x = p[j] + (q[j]-p[j])*u, y = p[j+1] + (q[j+1]-p[j+1])*u;
            if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
          }
        }
        strokeStyled('vehDim', brightness, 0.7, 0);
      }
    }
    if ((_cl[2] - z) * (z - back) <= 0) continue;
    // Inset rings retain the perspective of the sidewall at grazing angles.
    const disc = (r, fill, alpha) => {
      ctx.beginPath();
      for (let i = 0; i < 2*n; i += 2) {
        ctx.lineTo(center[0] + (p[i]-center[0])*r, center[1] + (p[i+1]-center[1])*r);
      }
      ctx.closePath();
      ctx.globalAlpha = 1;
      ctx.fillStyle = fill;
      ctx.fill();
      strokeStyled('wheel', brightness, alpha, 0);
    };
    disc(1, '#080e19', 0.72);
    if (size < 2 || Math.abs(_cl[2] - z) < w.r * 0.25) continue;
    if (size > 17 && !o.rail) disc(0.84, '#0c1321', 0.38);
    if (o.rail && size < 6) continue;
    disc(o.rail ? 0.84 : 0.57, outside ? '#33445e' : '#192336', 1);
    if (size < 5) continue;
    if (size > 12) disc(o.rail ? 0.69 : 0.46, '#18263c', 0.85);
    disc(0.22, '#394962', 0.92);
    if (size > 18) disc(0.125, '#19283d', 0.87);
    if (!outside) continue;
    if (o.rail) {
      // A witness mark on the steel wheel makes rotation legible at yard scale.
      const dx = Math.cos(rotation) * w.r, dy = Math.sin(rotation) * w.r;
      ctx.beginPath();
      pathSegLRaw(w.x + dx*0.32, w.y + dy*0.32, z, w.x + dx*0.78, w.y + dy*0.78, z);
      strokeStyled('wheel', brightness, 0.9, 0);
      continue;
    }
    if (size < 8) continue;
    ctx.beginPath();
    const count = w.r > 0.48 ? 10 : 6;
    for (let i = 0; i < count; i++) {
      const a = rotation + 2 * Math.PI * i / count;
      const dx = Math.cos(a) * w.r, dy = Math.sin(a) * w.r;
      pathSegLRaw(w.x + dx*0.30, w.y + dy*0.30, z, w.x + dx*0.43, w.y + dy*0.43, z);
    }
    strokeStyled('wheel', brightness, 0.9, 0);
  }
}

/* draw one Obj at a pose: fills, ghosted hidden edges, free lines, then visible edges
   and the face-bound details that are actually facing the camera */
function drawObj(o, px, py, pz, yaw, roll, wheelRoll, fogMul, redT, aux) {
  lineShadows = [];
  setTf(px, py, pz, yaw, roll);
  camLocal(_cl);
  if (o.road) { drawRoadModel(o, wheelRoll, fogMul, redT, aux); return; }
  drawBoxes(o, wheelRoll, fogMul, redT);
}
/* Box solids in the current object frame. Road models call this for a load
   (a container on a railcar) so it is painted between the far and near sills. */
function drawBoxes(o, wheelRoll, fogMul, redT) {
  lineShadows = [];
  if (o.wheels) drawWheelBank(o, false, wheelRoll, fogMul);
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
  if (o.wheels) drawWheelBank(o, true, wheelRoll, fogMul);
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
    pathArrL(o.lines[s]);
    strokeStyled(s, fogMul, 1, o.containerTintOnly ? 0 : redT);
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

  /* --- the river behind the yard, the far shore and the Clark Bridge --- */
  buildRiver();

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
      s.behindBridge = true;      // the bridge approach passes in front of the elevator
      addStatic(s);
    }
    {
      const leg = new Obj(322, 14, 108);
      const a = leg.L('faint');
      seg(a, 322, 0, 116, 322, 28, 116);                                       // bucket elevator leg
      seg(a, 323.2, 0, 116, 323.2, 28, 116);
      seg(a, 322, 28, 116, 332, 22, 108);                                      // conveyor to silos
      leg.behindBridge = true;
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

  /* Docked dry vans have their rear doors against the warehouse. */
  for (const z of [24.3,42.3]) addStatic(TPL.parkedTrailer,120.3,0,z,Math.PI);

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
  const bays = [];
  for (const x of [25.3, 29.6, 33.9, 38.2]) seg(bays, x, 0.02, 51.9, x, 0.02, 58.55);
  addGround('dim', bays, 33.3, 0, 55.3);
  addStatic(TPL.pickup, 27.45, 0, 55.23, Math.PI/2-0.05);
  addStatic(TPL.servicePickup, 31.75, 0, 55.58, -Math.PI/2);
  addStatic(TPL.pickup, 36.05, 0, 55.14, Math.PI/2+0.09);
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
    for (let tz = -70; tz < 130; tz += 40) {   // the paving stops at the levee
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
        glowsStatic.push({ x: fx, y: CRANE.girderY - 0.6, z: fz, r: 0.46, kind: 'white', i: 0.9 * dim, phase: fz + fx, streak: !parked, flood: true });
      }
      const fi = fog(dist(CX, 0, fz)) * dim;
      lightPools.push({ x: CX, y: CRANE.girderY - 0.6, z: fz, r: 8.5, i: fi, gain: parked ? 1 : 1.9, spill: parked ? 0 : 1.7, spillY: 2.2, flood: true });
      lightCones.push({ x: CX, y: CRANE.girderY - 0.6, z: fz, r: 7.5, i: fi * (parked ? 0.6 : 2.1), flood: true });
    }
    lightPools.push({ x: CX, y: CRANE.girderY - 0.6, z: 8, r: 11, i: fog(dist(CX, 0, 8)) * 0.45 * dim, flood: true });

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

/* ---------------------------------------------------------------- the Mississippi at Alton */

/* The yard's back fence is the levee. Beyond it the river runs left to right, parallel
   to the tracks, to the low wooded Missouri shore (930 m across here; about 1,200 m in life). Everything here is
   drawn after the ground and before the yard's solids, so the yard stands in front. */
const RIVER = { y: -5, near: 132, far: 1060, x0: -60, x1: 7000 };

/* Clark Bridge (US 67, opened 1994), in metres. Local axes: u runs along the deck from
   the Illinois pylon toward Missouri, v across it (negative is the yard's side), y up from
   the water. Proportions follow the published figures and photographs:
   - 756 ft (230 m) main span, side spans of about 300 ft (92 m, scaled from photographs),
     deck 108 ft (33 m) wide on slender 5 ft edge girders, crowning gently over the channel;
   - one slim concrete pylon at each end of the main span, standing in the median, its top
     250 ft (76 m) above the river and flared to carry the cable saddles;
   - 44 stays, each draped over a saddle and down to both edges of the deck, so every
     pylon carries two leaning fans of eleven a side, in the bridge's pale yellow;
   - after dark the pylons are washed in gold from below, with a red beacon on each cap. */
const BR = { span: 230.4, side: 92, half: 14.6, deck: 22.4, top: 76, girder: 1.55 };
/* where the Illinois pylon stands in the yard's world, and the heading of the deck (from +Z
   toward +X). Phones get a smaller bridge turned a little, so both pylons fit the narrow
   frame under the buttons. */
const BR_VIEW = {
  wide:    { x: 275, z: 180, s: 1, yaw: 0, channel: 284, tow: 1 },
  compact: { x: 243, z: 146, s: .64, yaw: .13, channel: 246, tow: .74 }
};
let bv = BR_VIEW.wide, bvs = 0, bvc = 1;
const bridge = { stays: [], ties: [], deck: [], lamps: [], piers: [], cars: [], lugs: [] };
const leveeTrees = { pts: [], base: 0, style: 'shore', top: [10, 19, 43], foot: [8, 15, 35] };
const shore = [], shoreLights = [], currents = [], glints = [], tow = { units: [], boat: null, head: 0, x: 226, v: 2.4 };

/* deck elevation: a shallow vertical curve over the river, then an even grade to each shore */
function deckY(u) {
  const d = Math.abs(u - BR.span / 2), k = 207;
  return d < k ? BR.deck + 0.66 - 0.00005 * d * d : BR.deck + 0.66 - 0.00005 * k * k - 0.0207 * (d - k);
}
/* the Illinois approach leaves the side span on a 1,910 ft (582 m) curve */
function deckUV(s, v, out) {
  if (s >= -BR.side) { out[0] = s; out[1] = v; return; }
  const R = 582, a = (-BR.side - s) / R;
  out[0] = -BR.side - (R - v) * Math.sin(a);
  out[1] = R - (R - v) * Math.cos(a);
}
/* bridge axes -> world */
const _bw = [0, 0, 0], _uv = [0, 0];
function brW(u, v, y, out) {
  const s = bv.s;
  out[0] = bv.x + s * (u * bvs + v * bvc);
  out[1] = RIVER.y + s * y;
  out[2] = bv.z + s * (u * bvc - v * bvs);
}
function brP(u, v, y) { brW(u, v, y, _bw); return projPoint(_bw[0], _bw[1], _bw[2]); }
function brSeg(u1, v1, y1, u2, v2, y2) {
  brW(u1, v1, y1, _bw);
  const x = _bw[0], y = _bw[1], z = _bw[2];
  brW(u2, v2, y2, _bw);
  pathSeg(x, y, z, _bw[0], _bw[1], _bw[2]);
}
/* filled, outlined panel in bridge axes; the outline is optional */
function brPanel(pts, fill, alpha, style, mul) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const p = brP(pts[i][0], pts[i][1], pts[i][2]);
    if (!p) return;
    if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]);
  }
  ctx.closePath();
  if (fill) { ctx.globalAlpha = alpha; ctx.fillStyle = fill; ctx.fill(); }
  if (style) strokeStyled(style, 1, mul);
}
/* aerial perspective for the bridge: gentler than the yard's fog, so the span stays legible */
const brFade = z => Math.max(0.2, Math.min(1, 1.2 - z / 1500));

function buildRiver() {
  const r = mulberry32(1994);          // own sequence: the yard's layout doesn't change

  /* far side: a long low line of bluffs well back from the water, then the treeline of
     the Missouri bottomland along the bank. Nothing rises more than a finger's width. */
  const bluff = [], trees = [];
  for (let az = CAM.yaw - 0.95; az <= CAM.yaw + 0.95; az += 0.006) {
    const D = 2300;
    const h = 33 + 24 * vnoise(az * 3.4 + 7.4) + 6 * vnoise(az * 13 + 31) + 2.4 * vnoise(az * 90);
    bluff.push([CAM.x + Math.sin(az) * D, h, CAM.z + Math.cos(az) * D]);
  }
  for (let az = CAM.yaw - 0.95; az <= CAM.yaw + 0.95; az += 0.0032) {
    const c = Math.cos(az), D = c > 0.4 ? Math.min(2050, (RIVER.far - CAM.z) / c) : 2050;
    const n = az * D / 26;             // crowns about 26 m apart, whatever the distance
    const crown = 1 - Math.pow(2 * (n - Math.floor(n)) - 1, 2);
    const h = 9 + 9 * vnoise(n * 0.31 + 3) + 5.5 * crown * (0.5 + vnoise(n + 50));
    trees.push([CAM.x + Math.sin(az) * D, RIVER.y + h, CAM.z + Math.cos(az) * D]);
  }
  shore.push({ pts: bluff, base: -5, style: 'bluff', top: [22, 37, 78], foot: [16, 29, 63] });
  shore.push({ pts: trees, base: RIVER.y, style: 'shore', top: [9, 18, 41], foot: [7, 14, 33] });
  /* cottonwoods along the levee past the end of the yard, running off to the bend */
  const near = [];
  for (let x = 404, n = 0; x < 6600; n++) {
    const w = 9 + 6 * vnoise(n * .7 + 5) + (x - 404) * .012, tall = Math.min(1, n / 5) * (4.5 + 6.5 * vnoise(n * .37 + 11));
    for (let k = 0; k < 6; k++) {
      const c = 2 * k / 6 - 1;
      near.push([x + w * k / 6, tall * (.62 + .38 * Math.sqrt(1 - c * c)), RIVER.near]);
    }
    x += w;
  }
  leveeTrees.pts = near;
  leveeTrees.drawn = near.findIndex(p => p[0] > 1900);      // beyond this the outline only piles up
  for (const [x, kind, i] of [[560, 'sodium', .5], [604, 'white', .4], [742, 'sodium', .55], [765, 'sodium', .4], [781, 'white', .35],
    [980, 'red', .5], [1160, 'sodium', .5], [1195, 'white', .4], [1480, 'sodium', .5], [1560, 'sodium', .4], [1990, 'white', .4]]) {
    shoreLights.push({ x, y: RIVER.y + 5 + r() * 4, z: RIVER.far - 4, kind, i, ph: r() * 6.3 });
  }

  /* surface: short current lines, closer together with distance, all sliding downstream */
  const count = economical ? 260 : 460;
  for (let i = 0; i < count; i++) {
    const q = r(), z = RIVER.near + 3 + (RIVER.far - RIVER.near - 12) * Math.pow(q, 1.9);
    const len = 7 + r() * 26 + (z - RIVER.near) * 0.05;
    currents.push({ x: r(), z, len, bow: (r() - .5) * 2.2, v: 1.5 + r() * 1.1, ph: r() * 6.3, b: z < 260 ? 0 : z < 520 ? 1 : 2 });
  }
  for (let i = 0; i < 110; i++) glints.push({ q: Math.pow(r(), 1.5), o: (r() + r() + r() - 1.5) / 1.5, w: .5 + r(), ph: r() * 6.3, sp: 1.3 + r() * 2.4 });

  /* stays: eleven a side to each edge of the deck, landing on every other edge girder and
     bunching toward the anchor pier in the side spans */
  const mainAt = [], sideAt = [];
  for (let k = 0; k < 11; k++) mainAt.push(9 + 10.15 * k);
  for (const d of [9, 19.2, 29.4, 39.6, 49.8, 60, 69.4, 76.6, 81.6, 85.6, 89.2]) sideAt.push(d);
  for (const [tu, dir] of [[0, 1], [BR.span, -1]]) {
    for (const [list, sgn] of [[mainAt, dir], [sideAt, -dir]]) {
      for (const side of [1, -1]) {
        const fan = { tu, sgn, side, lines: [] };
        list.forEach((d, k) => {
          const u = tu + sgn * d;
          fan.lines.push([tu + sgn * (2.2 + k * .06), side * 1.35, BR.top - 5.6 + k * .44, u, side * BR.half, deckY(u) + .4]);
          bridge.lugs.push([u, side]);
        });
        bridge.stays.push(fan);
        /* the fine cross-ties that keep the stays from galloping in the wind */
        for (const [a, b] of [[.34, .62], [.66, .8]]) {
          const first = fan.lines[2], last = fan.lines[10];
          const p = first.slice(0, 3).map((c, i) => c + (first[i + 3] - c) * b);
          const q = last.slice(0, 3).map((c, i) => c + (last[i + 3] - c) * a);
          bridge.ties.push([...p, ...q, side]);
        }
      }
    }
  }

  /* deck stations, end to end */
  for (let s = -430; s < -BR.side; s += 13) bridge.deck.push(s);
  for (let s = -BR.side; s <= BR.span + BR.side + .1; s += 10.36) bridge.deck.push(s);
  for (let s = BR.span + BR.side + 20; s <= 815; s += 20) bridge.deck.push(s);

  /* piers: twin columns under a cap beam. The two at the ends of the cable-stayed span are
     heavier. Approach spans are 154 ft on the Illinois side and 200 ft on the Missouri side. */
  for (let k = 7; k >= 1; k--) bridge.piers.push({ s: -BR.side - 47 * k, w: 1.5 });
  bridge.piers.push({ s: -BR.side, w: 2.1, big: true }, { s: BR.span + BR.side, w: 2.1, big: true });
  for (let k = 1; k <= 8; k++) bridge.piers.push({ s: BR.span + BR.side + 61 * k, w: 1.6 });

  for (let s = -420, i = 0; s < 800; s += 23, i++) bridge.lamps.push({ s, side: i % 2 ? 1 : -1, ph: r() * 6.3 });
  for (let i = 0; i < 34; i++) {
    const dir = i % 2 ? 1 : -1;
    bridge.cars.push({ s: r() * 1230, dir, lane: dir * (3.4 + (r() < .5 ? 0 : 3.7)), v: 19 + r() * 5, truck: r() < .22 });
  }

  /* the tow, stored far to near so it paints in order */
  tow.boat = buildTowboat();
  const kinds = { lead: buildBarge(true, false), box: buildBarge(false, false), rust: buildBarge(false, true) };
  for (let col = 2; col >= 0; col--) for (let row = 1; row >= -1; row--) {
    tow.units.push({ g: col === 2 ? kinds.lead : col === 1 && row === -1 ? kinds.rust : kinds.box,
      dx: 22 + 29.7 + col * 59.6, dz: row * 10.8, lead: col === 2, aft: col === 0 });
  }
  tow.units.push({ dx: 0, dz: 0 });
  tow.head = 22 + 2 * 59.6 + 59.4;
}

function updateTow(dt) {
  tow.x += tow.v * dt;
  if (tow.x > 1050) tow.x = -230;      // gone round the bend; the next one is coming down
}

/* during the cold open the bridge lights up after the yard: lamps run out along the deck
   from the Illinois side, then the pylons warm to gold */
function brPower(at, ramp) { return coldOn ? unit((coldS - at) / ramp) : 1; }

/* low far shore: replaces the horizon line; drawn under the haze */
function drawShore(layers) {
  for (const L of layers) {
    let first = true, top = 1e9, foot = -1e9;
    ctx.beginPath();
    for (const p of L.pts) {
      const s = projPoint(p[0], p[1], p[2]);
      if (!s) continue;
      if (first) ctx.moveTo(s[0], s[1]); else ctx.lineTo(s[0], s[1]);
      first = false;
      if (s[1] < top) top = s[1];
    }
    if (first) continue;
    const a = L.pts[L.pts.length - 1], b = L.pts[0];
    const pa = projPoint(a[0], L.base - 1, a[2]), pb = projPoint(b[0], L.base - 1, b[2]);
    if (!pa || !pb) continue;
    ctx.lineTo(pa[0], pa[1] + 3); ctx.lineTo(pb[0], pb[1] + 3);
    foot = Math.max(pa[1], pb[1]) + 3;
    ctx.closePath();
    const g = ctx.createLinearGradient(0, top, 0, Math.max(top + 4, foot));
    g.addColorStop(0, 'rgb(' + L.top.join(',') + ')');
    g.addColorStop(1, 'rgb(' + L.foot.join(',') + ')');
    ctx.globalAlpha = 1;
    ctx.fillStyle = g;
    ctx.fill();
    ctx.beginPath();
    for (let i = 1; i < (L.drawn || L.pts.length); i++) {
      const p = L.pts[i - 1], q = L.pts[i];
      pathSeg(p[0], p[1], p[2], q[0], q[1], q[2]);
    }
    strokeStyled(L.style, 1);
  }
}

/* outline of the visible water: the levee's edge hides the near margin */
function riverPath() {
  const R = RIVER;
  const a = projPoint(R.x0, 0, R.near), b = projPoint(R.x1, 0, R.near);
  const c = projPoint(R.x1, R.y, R.far), d = projPoint(R.x0, R.y, R.far);
  if (!a || !b || !c || !d) return null;
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]);
  ctx.closePath();
  return [d[1], a[1], c[1]];
}

const CURRENT_A = [0.99, 0.8, 0.52];     // near, middle, far
function drawRiver(t) {
  bv = view.compact ? BR_VIEW.compact : BR_VIEW.wide;
  bvs = Math.sin(bv.yaw); bvc = Math.cos(bv.yaw);
  ctx.save();
  const edge = riverPath();
  if (!edge) { ctx.restore(); return; }
  ctx.clip();
  const hy = halfH - focal * Math.tan(CAM.pitch + par.pitch);
  const depth = Math.max(30, focal * (CAM.y - RIVER.y) / 210);
  const g = ctx.createLinearGradient(0, hy, 0, hy + depth);
  g.addColorStop(0, '#1f346a');
  g.addColorStop(.22, '#172a5a');
  g.addColorStop(.55, '#0e1c42');
  g.addColorStop(1, '#0a1430');
  ctx.globalAlpha = 1;
  ctx.fillStyle = g;
  ctx.fillRect(0, hy - 4, W, Math.max(edge[0], edge[1]) - hy + 40);

  /* the reach upstream to the right slips into the same mist as the end of the yard */
  const mist = ctx.createLinearGradient(W * .42, 0, W * .86, 0);
  mist.addColorStop(0, 'rgba(12,22,50,0)');
  mist.addColorStop(1, 'rgba(12,22,50,.8)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, hy - 4, W, Math.max(edge[0], edge[1]) - hy + 40);

  /* current lines */
  for (let b = 0; b < 3; b++) {
    ctx.beginPath();
    for (const c of currents) {
      if (c.b !== b) continue;
      const span = 420 + (c.z - RIVER.near) * 2.6;                  // wraps well outside the frame
      const x0 = (c.z - CAM.z) * .42 - 90;
      const x = x0 + ((c.x * span + c.v * t) % span);
      const m = c.bow + .5 * Math.sin(t * .5 + c.ph);
      pathSeg(x, RIVER.y, c.z, x + c.len * .5, RIVER.y, c.z + m);
      pathSeg(x + c.len * .5, RIVER.y, c.z + m, x + c.len, RIVER.y, c.z);
    }
    strokeStyled('current', 1, CURRENT_A[b]);
  }

  ctx.globalCompositeOperation = 'lighter';
  /* moonlight: a broken path of light on the water below the moon, brighter near full */
  const lit = .45 + .55 * (1 - Math.cos(moonPhase * Math.PI * 2)) / 2;
  const az = view.compact ? MOON.azCompact : MOON.az, mx = Math.sin(az), mz = Math.cos(az);
  const dn = (RIVER.near - CAM.z) / mz, df = (RIVER.far - CAM.z) / mz;
  ctx.fillStyle = '#c4d6ff';
  for (const s of glints) {
    const d = dn * Math.pow(df / dn, s.q);
    const p = projPoint(CAM.x + mx * d, RIVER.y, CAM.z + mz * d);
    if (!p) continue;
    const tw = REDUCED ? .6 : .5 + .5 * Math.sin(t * s.sp + s.ph);
    const spread = focal * (3 + d * .017) / p[2] , w = (2 + 7 * s.w) * (.45 + .55 * (1 - s.q)) * (H / 900);
    ctx.globalAlpha = lit * (.12 + .5 * tw * tw) * (1 - .55 * Math.abs(s.o));
    ctx.fillRect(p[0] + s.o * spread - w, p[1], w * 2, 1.15);
  }

  /* the pylons' gold and the lamps' white, drawn down into the water and broken by it */
  const gold = brPower(1.75, .9);
  for (const tu of [0, BR.span]) {
    for (let j = 0; j < 34; j++) {
      const q = (j + .5) / 34, y = q * BR.top;
      const p = brP(tu, 0, -y);
      if (!p) break;
      const wob = REDUCED ? 0 : Math.sin(t * 1.5 + j * 1.9 + tu) * (.6 + q * 2.4) + Math.sin(t * .7 + j * .8) * q * 2;
      const w = focal * bv.s * (2.2 + 1.6 * q) / p[2] * (.75 + .35 * Math.sin(j * 5.1 + t * 1.1));
      ctx.globalAlpha = gold * brFade(p[2]) * (.24 + .5 * q * q) * (.72 + .28 * Math.sin(t * 2.1 + j * 2.7));
      ctx.fillStyle = '#ffa63d';
      ctx.fillRect(p[0] - w + wob, p[1], w * 2, 1.7);
    }
    const r = brP(tu, 0, -BR.top - 2);
    if (r) {
      ctx.globalAlpha = .3 * gold * brBlink(t, tu);
      ctx.drawImage(GLOW_RED, r[0] - 4, r[1] - 12, 8, 24);
    }
  }
  for (const l of bridge.lamps) {
    if (l.s < -20) continue;
    const p = brP(l.s, l.side * 12.5, -(deckY(l.s) + 10.4));
    if (!p) continue;
    const s = Math.max(1.6, focal * bv.s * .85 / p[2]);
    const h = s * (7.5 + (REDUCED ? 0 : 1.2 * Math.sin(t * 2 + l.ph)));
    ctx.globalAlpha = .55 * brFade(p[2]) * brPower(1.1 + unit((l.s + 420) / 1220) * .8, .12);
    ctx.drawImage(GLOW_WHITE, p[0] - s, p[1] - h, s * 2, h * 2);
  }
  for (const l of shoreLights) {
    const p = projPoint(l.x, RIVER.y - 4, l.z);
    if (!p) continue;
    ctx.globalAlpha = l.i * .5;
    ctx.drawImage(GLOWS[l.kind], p[0] - 1.6, p[1] - 1, 3.2, 11 * H / 900);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();

  for (const l of shoreLights) {
    const p = projPoint(l.x, l.y, l.z);
    if (!p) continue;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = l.i * (REDUCED ? 1 : .85 + .15 * Math.sin(t * 1.3 + l.ph));
    ctx.drawImage(GLOWS[l.kind], p[0] - 2.6, p[1] - 2.6, 5.2, 5.2);
    ctx.globalCompositeOperation = 'source-over';
  }

  drawShore([leveeTrees]);

  /* levee: a coping line and its joints along the yard's back edge */
  for (let x = RIVER.x0; x < 900; x += 60) {
    ctx.beginPath();
    pathSeg(x, .02, RIVER.near, x + 60, .02, RIVER.near);
    pathSeg(x, .02, RIVER.near - 3.4, x + 60, .02, RIVER.near - 3.4);
    if (x < 480) for (let k = x; k < x + 60; k += 7.5) pathSeg(k, .02, RIVER.near - 3.4, k, .02, RIVER.near);
    strokeStyled('levee', 1, Math.max(.25, 1 - x / 900));
  }
}
const brBlink = (t, tu) => REDUCED ? .9 : .3 + .7 * Math.pow(.5 + .5 * Math.sin(t * 2.2 + tu), 2);

/* ---- the bridge itself ---- */

/* half-widths of a pylon along the deck (a) and across it (b), by height */
const PYLON = [[21, 2.65, 1.8], [44, 2.4, 1.7], [62, 2.15, 1.6], [66.5, 2.2, 1.6], [70.4, 3.05, 1.75], [73.4, 3.3, 1.8], [BR.top, 3.0, 1.7]];
const PYLON_GOLD = [[0, .5], [.16, .3], [.42, .2], [.7, .5], [.9, .92], [1, .8]];
const camBr = [0, 0];                     // camera on the bridge's plan axes

function pylonFace(tu, face, k, gold) {
  const near = [], far = [];
  for (const [y, a, b] of PYLON) {
    if (face === 'v') { near.push([tu - a, -b, y]); far.push([tu + a, -b, y]); }
    else { near.push([tu + k * a, -b, y]); far.push([tu + k * a, b, y]); }
  }
  const outline = near.concat(far.reverse());
  const lo = brP(tu, 0, PYLON[0][0]), hi = brP(tu, 0, BR.top);
  if (!lo || !hi) return;
  brPanel(outline, face === 'v' ? '#1b2a47' : '#111c34', 1);
  const g = ctx.createLinearGradient(0, lo[1], 0, hi[1]);
  const dim = face === 'v' ? 1 : .55;
  for (const [q, a] of PYLON_GOLD) g.addColorStop(q, `rgba(255,${Math.round(190 + 22 * q)},${Math.round(98 + 44 * q)},${(a * dim * gold).toFixed(3)})`);
  ctx.globalAlpha = .82;
  ctx.fillStyle = g;
  ctx.fill();
  strokeStyled('bridge', 1, .8 + .15 * gold);
}

function drawPylon(tu, t) {
  const gold = brPower(1.75 + (tu ? .2 : 0), .8);
  const k = camBr[0] < tu ? -1 : 1;
  /* pier below the deck, with a haunch taking the edge girders */
  const y1 = BR.deck - BR.girder;
  brPanel([[tu + k * 2.9, -3, 0], [tu + k * 2.9, 3, 0], [tu + k * 2.9, 2.9, y1], [tu + k * 2.9, -2.9, y1]], '#0f1a31', 1, 'bridgeDim');
  brPanel([[tu - 2.9, -3, 0], [tu + 2.9, -3, 0], [tu + 2.9, -2.9, y1], [tu - 2.9, -2.9, y1]], '#18263f', 1, 'bridgeDim');
  /* haunched cap reaching out to the edge girders */
  brPanel([[tu + k * 2.4, -2.9, y1 - 3.4], [tu + k * 2.4, 2.9, y1 - 3.4], [tu + k * 2.4, 13, y1], [tu + k * 2.4, -13, y1]], '#121e37', 1, 'bridgeDim');
  brPanel([[tu - 2.4, -2.9, y1 - 3.4], [tu + 2.4, -2.9, y1 - 3.4], [tu + 2.4, -13, y1], [tu - 2.4, -13, y1]], '#1a2943', 1, 'bridgeDim');
  return function above() {
    pylonFace(tu, 'u', k, gold);
    pylonFace(tu, 'v', k, gold);
    ctx.beginPath();
    for (const e of [-.42, .42]) brSeg(tu + e * 2.6, -1.82, 24, tu + e * 2.15, -1.62, 64);       // recessed centre panel
    brSeg(tu - 3.3, -1.8, 73.4, tu + 3.3, -1.8, 73.4);
    strokeStyled('bridgeDim', 1, 1);
    /* cap: railed platform and the beacon mast */
    ctx.beginPath();
    for (const v of [-2.1, 2.1]) {
      brSeg(tu - 3.4, v, BR.top + 1.2, tu + 3.4, v, BR.top + 1.2);
      for (const u of [-3.4, -1.1, 1.1, 3.4]) brSeg(tu + u, v, BR.top, tu + u, v, BR.top + 1.2);
    }
    brSeg(tu, 0, BR.top, tu, 0, BR.top + 3);
    strokeStyled('bridge', 1, .75);
    const head = brP(tu, 0, BR.top - 4), b = brP(tu, 0, BR.top + 3.2);
    if (!head || !b) return;
    ctx.globalCompositeOperation = 'lighter';
    const r = focal * bv.s * 15 / head[2];
    ctx.globalAlpha = .3 * gold;
    ctx.drawImage(GLOW_SODIUM, head[0] - r, head[1] - r, r * 2, r * 2);
    const i = brBlink(t, tu), s = Math.max(4, focal * bv.s * 3 / b[2]);
    ctx.globalAlpha = i;
    ctx.drawImage(GLOW_RED, b[0] - s, b[1] - s, s * 2, s * 2);
    ctx.globalCompositeOperation = 'source-over';
  };
}

/* one leaning plane of stays. Gold light catches them at the saddle and fades down the fan
   to the cool steel of the yard */
function drawStays(side) {
  for (const f of bridge.stays) {
    if (f.side !== side) continue;
    const a = brP(f.tu, side, BR.top - 3), b = brP(f.tu, side * BR.half, BR.deck);
    if (!a || !b) continue;
    const gold = brPower(1.75 + (f.tu ? .2 : 0), .8), k = brFade(a[2]) * (side < 0 ? 1 : .62);
    const g = ctx.createLinearGradient(0, a[1], 0, b[1]);
    const mix = (c, w) => c.map((v, i) => Math.round(w[i] + (v - w[i]) * gold)).join(',');
    g.addColorStop(0, `rgba(${mix([255, 224, 150], [176, 196, 236])},.95)`);
    g.addColorStop(.3, `rgba(${mix([246, 222, 168], [176, 196, 236])},.72)`);
    g.addColorStop(.75, 'rgba(196,212,244,.5)');
    g.addColorStop(1, 'rgba(178,202,250,.44)');
    ctx.beginPath();
    for (const l of f.lines) brSeg(l[0], l[1], l[2], l[3], l[4], l[5]);
    ctx.strokeStyle = g;
    ctx.lineWidth = side < 0 ? 1 : .8;
    ctx.globalAlpha = k;
    ctx.stroke();
  }
  ctx.beginPath();
  for (const l of bridge.ties) if (l[6] === side) brSeg(l[0], l[1], l[2], l[3], l[4], l[5]);
  strokeStyled('bridgeDim', 1, .45);
}

function drawPier(p) {
  const k = camBr[0] < p.s ? -1 : 1, w = p.w, top = deckY(p.s) - BR.girder;
  deckUV(p.s, 0, _uv);
  const a = p.s < -BR.side ? (-BR.side - p.s) / 582 : 0, ca = Math.cos(a), sa = Math.sin(a);
  const cu = _uv[0], cv = _uv[1];
  const at = (du, dv, y) => [cu + du * ca + dv * sa, cv - du * sa + dv * ca, y];
  brW(cu, cv, 0, _bw);
  const foot = _bw[2] < RIVER.near ? -RIVER.y / bv.s : 0;            // the yard-side piers stand on land
  const base = brP(cu, cv, foot);
  if (!base || base[0] < -200 || base[0] > W + 200) return;
  const m = brFade(base[2]), cap = p.big ? 4.2 : 2.4;
  const slab = (v0, v1, y0, y1) => {
    brPanel([at(k * w, v0, y0), at(k * w, v1, y0), at(k * w, v1, y1), at(k * w, v0, y1)], '#101b33', 1, 'bridgeDim', m);
    brPanel([at(-w, v0, y0), at(w, v0, y0), at(w, v0, y1), at(-w, v0, y1)], '#17243d', 1, 'bridgeDim', m);
  };
  slab(4.4, 8.6, foot, top - cap);
  slab(-8.6, -4.4, foot, top - cap);
  slab(-14.2, 14.2, top - cap, top);
}

function drawDeck() {
  /* project the four edges once */
  const near = [], low = [], far = [], rail = [], railF = [];
  for (const s of bridge.deck) {
    const y = deckY(s);
    deckUV(s, -BR.half - 1.4, _uv);
    const n = brP(_uv[0], _uv[1], y), l = brP(_uv[0], _uv[1], y - BR.girder), r = brP(_uv[0], _uv[1], y + 1.1);
    deckUV(s, BR.half + 1.4, _uv);
    const f = brP(_uv[0], _uv[1], y), rf = brP(_uv[0], _uv[1], y + 1.1), fl = brP(_uv[0], _uv[1], y - BR.girder);
    if (!n || !l || !f || !r || !rf || !fl) continue;
    near.push(n); low.push(l); far.push(CAM.y > RIVER.y + bv.s * y ? f : fl); rail.push(r); railF.push(rf);
  }
  if (near.length < 2) return;
  const band = (a, b, fill, alpha) => {
    ctx.beginPath();
    a.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
    for (let i = b.length - 1; i >= 0; i--) ctx.lineTo(b[i][0], b[i][1]);
    ctx.closePath();
    ctx.globalAlpha = alpha; ctx.fillStyle = fill; ctx.fill();
  };
  const line = (a, style, mul) => {
    ctx.beginPath();
    a.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
    strokeStyled(style, 1, mul);
  };
  line(railF, 'bridgeDim', .7);
  band(CAM.y > RIVER.y + bv.s * BR.deck ? near : low, far, '#0e1930', 1);
  line(far, 'bridgeDim', .8);
  return function front() {
    band(near, low, '#22334f', 1);
    line(near, 'bridge', 1);
    line(low, 'bridgeDim', 1);
    line(rail, 'bridgeDim', 1);
    ctx.beginPath();
    for (const [u, side] of bridge.lugs) if (side < 0) brSeg(u - .9, -BR.half - 1.5, deckY(u) - .1, u + .9, -BR.half - 1.5, deckY(u) - BR.girder);
    strokeStyled('bridge', 1, .6);
  };
}

function drawLamps(side, t) {
  ctx.beginPath();
  for (const l of bridge.lamps) {
    if (l.side !== side) continue;
    const y = deckY(l.s);
    deckUV(l.s, side * (BR.half + .9), _uv);
    const u = _uv[0], v = _uv[1];
    brSeg(u, v, y, u, v, y + 10);
    brSeg(u, v, y + 10, u, v - side * 2.4, y + 10.8);
  }
  strokeStyled('bridgeDim', 1, .75);
  ctx.globalCompositeOperation = 'lighter';
  for (const l of bridge.lamps) {
    if (l.side !== side) continue;
    deckUV(l.s, side * (BR.half + .9), _uv);
    const p = brP(_uv[0], _uv[1] - side * 2.4, deckY(l.s) + 10.6);
    if (!p || p[0] < -20 || p[0] > W + 20) continue;
    const on = brPower(1.1 + unit((l.s + 420) / 1220) * .8, .12);
    const s = Math.max(2.1, focal * bv.s * 2.1 / p[2]);
    ctx.globalAlpha = on * brFade(p[2]) * (REDUCED ? .8 : .76 + .06 * Math.sin(t * 1.9 + l.ph));
    ctx.drawImage(GLOW_WHITE, p[0] - s, p[1] - s, s * 2, s * 2);
  }
  ctx.globalCompositeOperation = 'source-over';
}

/* US 67 at night: white coming, red going */
function drawTraffic(t) {
  ctx.globalCompositeOperation = 'lighter';
  for (const c of bridge.cars) {
    const s = -430 + (((c.s + c.dir * c.v * t) % 1230) + 1230) % 1230, y = deckY(s) + .9, len = c.truck ? 14 : 4.4;
    deckUV(s, c.lane, _uv);
    const nose = brP(_uv[0], _uv[1], y);
    deckUV(s - c.dir * len, c.lane, _uv);
    const tail = brP(_uv[0], _uv[1], y);
    if (!nose || !tail || nose[0] < -20 || nose[0] > W + 20) continue;
    const toward = nose[2] < tail[2], k = brFade(nose[2]), r = Math.max(1.7, focal * bv.s * 1.4 / nose[2]);
    ctx.globalAlpha = k * (toward ? .95 : .28);
    ctx.drawImage(GLOW_WHITE, nose[0] - r, nose[1] - r, r * 2, r * 2);
    ctx.globalAlpha = k * (toward ? .3 : .95);
    ctx.drawImage(GLOW_RED, tail[0] - r, tail[1] - r, r * 2, r * 2);
  }
  ctx.globalCompositeOperation = 'source-over';
}

/* ---- the tow ---- */

/* A line-haul tow bound downriver, in metres: nine covered hopper barges lashed three wide
   and three long, and the towboat faced up behind them. Local axes: x toward the head of
   the tow, y up from the water, z across (negative is the yard's side). Hull figures are
   the common 195 x 35 x 12 ft jumbo hopper loaded to 9 ft: 3 ft of side above the water, a
   27 ft 6 in raked bow on the lead barges and square ends behind them, 4-5 ft coamings,
   eight arched fibreglass covers that telescope over one another. */
const TOW_PAINT = {
  hull:  [[9, 14, 26], [38, 49, 70]],   deck:  [[9, 14, 25], [31, 41, 60]],
  coam:  [[11, 18, 32], [52, 67, 94]],  cover: [[20, 30, 50], [96, 115, 148]],
  rust:  [[50, 14, 25], [150, 44, 60]], house: [[22, 32, 52], [108, 126, 158]],
  stack: [[9, 12, 21], [40, 46, 62]],   roof:  [[13, 20, 35], [58, 73, 100]]
};
const TOW_INK = { pale: '214,226,255', cool: '176,198,246', red: '255,92,100', lamp: '255,214,150' };

/* face: outline, outward normal, paint, ink and its strength; d = line work and glass lying
   on the face, each with the smallest scale (px per metre) worth drawing it at */
function towFace(list, p, n, paint, ink, a) {
  const l = Math.hypot(n[0], n[1], n[2]) || 1;
  n = n.map(v => v / l);
  const [dark, lit] = TOW_PAINT[paint];
  const s = Math.min(1, .16 + .9 * Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]));
  const f = { p, n, rgb: dark.map((v, i) => v + (lit[i] - v) * s), css: [], ink: ink || 'pale', a: a === undefined ? .5 : a, d: [] };
  list.push(f);
  return f;
}
/* a house or trunk standing on [x0,x1] x [-z,z]; the top may be drawn in or raked. Only the
   faces the yard can ever see are built: near side, after end, top */
function towBlock(list, x0, x1, z, y0, y1, paint, o) {
  o = o || {};
  const a0 = x0 + (o.aft || 0), a1 = x1 + (o.fore || 0), zt = z - (o.in || 0), za = o.z0 === undefined ? -z : o.z0, zb = o.z1 === undefined ? z : o.z1;
  const n0 = za + (o.in || 0), n1 = zb - (o.in || 0);
  return {
    end: towFace(list, [[x0, y0, za], [x0, y0, zb], [a0, y1, n1], [a0, y1, n0]], [-1, (o.aft || 0) / (y1 - y0), 0], paint, o.ink, o.a),
    side: towFace(list, [[x0, y0, za], [x1, y0, za], [a1, y1, n0], [a0, y1, n0]], [0, (o.in || 0) / (y1 - y0), -1], paint, o.ink, o.a),
    top: towFace(list, [[a0, y1, n0], [a1, y1, n0], [a1, y1, n1], [a0, y1, n1]], [0, 1, 0], o.top || 'roof', o.ink, o.a),
    zt
  };
}
const towLine = (f, p, a, min, ink, close) => { f.d.push({ p, a, min: min || 0, ink: ink || 'cool', close }); };
const towGlass = (f, x0, x1, y0, y1, z, lit, min) => {
  f.d.push({ p: [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], a: lit ? .8 : .45, min: min || 1.6, ink: lit ? 'lamp' : 'cool', close: true, fill: lit ? '#d99a4e' : '#0b1830', fa: lit ? .62 : .9 });
};

const BARGE = { l: 29.7, b: 5.33, deck: .95, coam: 2.5, rise: 1.75, strips: 6 };
function buildBarge(rake, rust) {
  const B = BARGE, F = [], cA = -B.l + 2, cB = rake ? B.l - 9.6 : B.l - 2, bow = rake ? 1.32 : B.deck;
  const kn = rake ? B.l - 8.4 : B.l;
  /* hull: the raked bow lifts a little to its headlog */
  towFace(F, [[-B.l, 0, -B.b], [-B.l, 0, B.b], [-B.l, B.deck, B.b], [-B.l, B.deck, -B.b]], [-1, 0, 0], 'hull', 'cool', .5);
  const side = towFace(F, rake
    ? [[-B.l, 0, -B.b], [-B.l, B.deck, -B.b], [kn, B.deck, -B.b], [B.l, bow, -B.b], [B.l, .42, -B.b], [B.l - 2.6, 0, -B.b]]
    : [[-B.l, 0, -B.b], [-B.l, B.deck, -B.b], [B.l, B.deck, -B.b], [B.l, 0, -B.b]], [0, 0, -1], 'hull', 'pale', .55);
  towLine(side, [[-B.l, B.deck * .55, -B.b], [B.l - (rake ? .4 : 0), B.deck * .6, -B.b]], .3, 3);          // rub rail
  for (let x = -B.l + 7.4; x < kn; x += 7.4) towLine(side, [[x, .05, -B.b], [x, B.deck, -B.b]], .26, 2.4);   // plating seams
  const deck = towFace(F, [[-B.l, B.deck, -B.b], [kn, B.deck, -B.b], [B.l, bow, -B.b], [B.l, bow, B.b], [kn, B.deck, B.b], [-B.l, B.deck, B.b]], [0, 1, 0], 'deck', 'cool', .4);
  for (const z of [-3.4, 3.4]) towLine(deck, [[cB + .4, B.deck, z], [B.l - .3, bow, z]], .25, 3);
  /* timberheads and kevels where the lashings make fast */
  for (const x of [-B.l + 1, -B.l + 8, 0, kn - 7, B.l - 1.2]) towLine(deck, [[x, B.deck, -B.b + .35], [x, B.deck + .75, -B.b + .35]], .7, 2, 'pale');
  /* coaming: a steel wall with a bracket at every frame */
  const cz = B.b - .95;
  const c = towBlock(F, cA, cB, cz, B.deck, B.coam, 'coam', { ink: 'cool', a: .5 });
  c.side.ribs = [];
  for (let x = cA + 1.25, i = 0; x < cB - .4; x += 1.25, i++) c.side.ribs.push([x, i % 4 === 0 ? 0 : i % 2 === 0 ? 1 : 2]);
  towLine(c.side, [[cA, B.coam - .28, -cz], [cB, B.coam - .28, -cz]], .4, 2.6);
  F.pop();                                                                        // the covers close the top
  /* covers: an arch, hipped down at both ends */
  const arch = (k, up) => {
    const out = [];
    for (let i = 0; i <= B.strips; i++) {
      const q = Math.PI * i / B.strips;
      out.push([B.coam + Math.pow(Math.sin(q), .82) * B.rise * k + up, -(cz + .18) * Math.cos(q)]);
    }
    return out;
  };
  const paint = rust ? 'rust' : 'cover', ink = rust ? 'red' : 'pale';
  const full = arch(1, 0), low = arch(.34, 0), high = arch(1, .16), a1 = cA + 2.4, b1 = cB - 2.4;
  const strip = (x0, p, x1, q, i, a) => {
    const j = Math.max(0, i - 1), k = .14, e = (c, m) => c[i][m] + (c[j][m] - c[i][m]) * k;      // tucked under its nearer neighbour
    const v = [[x0, e(p, 0), e(p, 1)], [x1, e(q, 0), e(q, 1)], [x1, q[i + 1][0], q[i + 1][1]], [x0, p[i + 1][0], p[i + 1][1]]];
    const dx = x1 - x0, dy = (q[i][0] + q[i + 1][0] - p[i][0] - p[i + 1][0]) / 2, ey = p[i + 1][0] - p[i][0], ez = p[i + 1][1] - p[i][1];
    return towFace(F, v, [-dy * ez, dx * ez, -dx * ey], paint, ink, a);
  };
  const lid = towFace(F, [[cA, B.coam, -cz], ...low.map(p => [cA, p[0], p[1]]), [cA, B.coam, cz]], [-1, 0, 0], paint, ink, .4);
  towLine(lid, [[cA, B.coam + .06, -cz], [cA, B.coam + .06, cz]], .3, 3);
  for (let i = B.strips - 1; i >= 0; i--) { strip(b1, full, cB, low, i, 0); strip(a1, full, b1, full, i, 0); }
  for (let i = B.strips - 1; i >= 0; i--) strip(cA, low, a1, full, i, 0);
  const n = 8, len = (b1 - a1) / n;
  for (let s = n - 1; s >= 0; s--) if (s % 2) for (let i = B.strips - 1; i >= 0; i--) strip(a1 + s * len - .2, high, a1 + (s + 1) * len + .2, high, i, 0).min = 4.2;
  /* cover line work: section laps, then ribs between them as the scale allows */
  const arcs = [];
  for (let s = 0; s <= n; s++) for (const o of s === 0 || s === n ? [0] : [-.2, .2]) arcs.push({ x: a1 + s * len + (s % 2 ? -Math.abs(o) : Math.abs(o)), p: s === 0 || s === n ? full : high, lv: 0 });
  for (let s = 0; s < n; s++) for (let k = 1; k < 6; k++) arcs.push({ x: a1 + (s + k / 6) * len, p: s % 2 ? high : full, lv: k === 3 ? 1 : 2 });
  const hips = [];
  for (const [xe, xf] of [[cA, a1], [cB, b1]]) for (const i of [1, 2, 3, 4, 5]) hips.push([[xe, low[i][0], low[i][1]], [xf, full[i][0], full[i][1]]]);
  /* outward normal of each strip of the arch, to find how far over the crown the eye can see */
  const turn = [];
  for (let i = 0; i < B.strips; i++) turn.push([full[i], full[i + 1][1] - full[i][1], -(full[i + 1][0] - full[i][0])]);
  return { F, turn, arcs, hips, eave: [[cA, low[0][0], low[0][1]], [cB, low[0][0], low[0][1]]], ends: [low.map(p => [cA, p[0], p[1]]), low.map(p => [cB, p[0], p[1]])], ink, crown: [[cA, low[3][0], 0], [a1, full[3][0] + .1, 0], [b1, full[3][0] + .1, 0], [cB, low[3][0], 0]] };
}

function buildTowboat() {
  const F = [], W0 = 6.3;
  /* hull with a square, slightly tucked stern, black below a pale guard */
  const h = towBlock(F, -22, 20.5, W0, 0, 1.55, 'hull', { top: 'deck', ink: 'pale', a: .62, aft: -.5 });
  towLine(h.side, [[-22.3, 1.05, -W0], [20.5, 1.05, -W0]], .45, 2);
  towLine(h.end, [[-22.3, 1.05, -W0], [-22.3, 1.05, W0]], .45, 2);
  /* push knees: two steel towers bearing on the barges, rungs up their backs */
  for (const z of [3.3, -4.9]) {
    const k = towBlock(F, 20.3, 21.9, 0, .4, 6.1, 'stack', { z0: z, z1: z + 1.6, ink: 'pale', a: .6 });
    for (let y = 1.2; y < 6; y += .7) towLine(k.end, [[20.3, y, z + .3], [20.3, y, z + 1.3]], .5, 3);
  }
  /* main deck: engine room, galley, deckhands' quarters */
  const m = towBlock(F, -17.5, 16.4, 5.1, 1.55, 4.35, 'house', { a: .6 });
  const z1 = -5.12;
  [-15.2, -12.6, -9.2, -5.4, -2.6, .4, 5.2, 8, 12.6].forEach((x, i) => towGlass(m.side, x, x + 1.05, 2.75, 3.7, z1, [1, 0, 1, 1, 0, 1, 1, 0, 1][i]));
  for (const x of [-11, -7, 3, 10.4, 14.4]) towLine(m.side, [[x, 1.6, z1], [x, 3.75, z1], [x + .95, 3.75, z1], [x + .95, 1.6, z1]], .5, 2.4, 'cool');   // doors
  for (const z of [-3.4, -.55, 2.3]) m.end.d.push({ p: [[-17.52, 2.6, z], [-17.52, 2.6, z + 1.1], [-17.52, 3.6, z + 1.1], [-17.52, 3.6, z]], a: .7, min: 1.6, ink: 'lamp', close: true, fill: '#d99a4e', fa: .55 });
  /* boiler deck overhang with its red edge */
  const o1 = towBlock(F, -18.6, 17.4, 5.9, 4.35, 4.7, 'house', { a: .55, top: 'deck' });
  towLine(o1.side, [[-18.6, 4.42, -5.92], [17.4, 4.42, -5.92]], .95, 0, 'red');
  towLine(o1.end, [[-18.62, 4.42, -5.9], [-18.62, 4.42, 5.9]], .95, 0, 'red');
  /* second deck: crew cabins forward, stacks and the skiff on the open deck aft */
  const s = towBlock(F, -3.2, 15.6, 4.5, 4.7, 7.2, 'house', { a: .6 });
  [-1.8, .9, 3.6, 7, 9.7, 12.6].forEach((x, i) => towGlass(s.side, x, x + 1.05, 5.75, 6.65, -4.52, [1, 0, 1, 1, 0, 1][i]));
  const o2 = towBlock(F, -4.2, 16.5, 5.2, 7.2, 7.5, 'house', { a: .55, top: 'deck' });
  towLine(o2.side, [[-4.2, 7.26, -5.22], [16.5, 7.26, -5.22]], .95, 0, 'red');
  towLine(o2.end, [[-4.22, 7.26, -5.2], [-4.22, 7.26, 5.2]], .8, 0, 'red');
  /* captain's deck, then the pilothouse: raked glass all the way round under a deep brow */
  const c = towBlock(F, 3.4, 14.6, 3.9, 7.5, 9.8, 'house', { a: .6, aft: .9 });
  [6, 8.8, 11.6].forEach((x, i) => towGlass(c.side, x, x + 1.05, 8.45, 9.3, -3.92, i !== 1));
  const p = towBlock(F, 6, 13.6, 3.4, 9.8, 12.2, 'house', { a: .7, in: -.25, aft: -.3, fore: .3 });
  for (let i = 0; i < 5; i++) { const x = 6.25 + i * 1.46; towGlass(p.side, x, x + 1.26, 10.75, 11.95, -3.58, true, 0); }
  for (let i = 0; i < 4; i++) { const z = -3.2 + i * 1.62; p.end.d.push({ p: [[5.85, 10.75, z], [5.85, 10.75, z + 1.4], [5.74, 11.95, z + 1.4], [5.74, 11.95, z]], a: .8, min: 0, ink: 'lamp', close: true, fill: '#d99a4e', fa: .55 }); }
  const r = towBlock(F, 5, 14.7, 4.3, 12.2, 12.5, 'house', { a: .7 });
  towLine(r.side, [[5, 12.24, -4.32], [14.7, 12.24, -4.32]], .95, 0, 'red');
  /* stacks, drawn nearest last */
  for (const z of [1.5, -4.3]) {
    const k = towBlock(F, -10.6, -7.6, 0, 4.7, 9.7, 'stack', { z0: z, z1: z + 2.8, in: .22, aft: .25, fore: -.25, ink: 'pale', a: .62 });
    for (const y of [8.7, 9.2]) { const q = (y - 4.7) / 5;
      towLine(k.side, [[-10.6 + .25 * q, y, z + .22 * q], [-7.6 - .25 * q, y, z + .22 * q]], .95, 0, 'red');
      towLine(k.end, [[-10.6 + .25 * q, y, z + .22 * q], [-10.6 + .25 * q, y, z + 2.8 - .22 * q]], .85, 0, 'red'); }
  }
  /* open line work: rails, mast, exhaust elbows, skiff davit */
  const L = [], rail = (y, x0, x1, z, min) => {
    L.push({ p: [[x0, y + 1.05, -z], [x1, y + 1.05, -z]], a: .55, min }, { p: [[x0, y + .55, -z], [x1, y + .55, -z]], a: .3, min: min + 1 });
    L.push({ p: [[x0, y + 1.05, -z], [x0, y + 1.05, z]], a: .5, min });
    for (let x = x0; x <= x1 + .01; x += (x1 - x0) / Math.round((x1 - x0) / 2.2)) L.push({ p: [[x, y, -z], [x, y + 1.05, -z]], a: .42, min: min + .4 });
  };
  rail(1.55, -21.8, -17.6, 6.1, 1.8);
  rail(4.7, -18.4, -3.4, 5.8, 1.6);
  rail(7.5, -4, 3.2, 5.1, 1.6);
  rail(9.8, 4.6, 14.4, 3.95, 2.4);
  L.push({ p: [[-1.4, 4.7, -4.9], [2.8, 7.5, -4.9]], a: .5, min: 2 }, { p: [[3, 7.5, -4.4], [6, 9.8, -4.1]], a: .5, min: 2 });            // stairs
  for (const z of [2.9, -2.9]) L.push({ p: [[-9.1, 9.7, z], [-9.1, 10.5, z], [-10.1, 10.9, z]], a: .7, min: 1 });
  L.push({ p: [[9.2, 12.5, -1.1], [9.8, 16.2, 0], [9.2, 12.5, 1.1]], a: .7, min: 0 }, { p: [[10.6, 12.5, 0], [9.8, 16.2, 0]], a: .6, min: 0 },
    { p: [[9.4, 14.2, -.7], [9.4, 14.2, .7]], a: .5, min: 1.8 }, { p: [[6.2, 12.5, 3.2], [6.2, 17.4, 3.2]], a: .4, min: 1.4 }, { p: [[13.6, 12.5, -3.4], [13.6, 16.6, -3.4]], a: .4, min: 1.4 });
  L.push({ p: [[-15.2, 4.7, -3.2], [-15.2, 8.1, -3.2], [-18.6, 8.5, -3.2], [-18.6, 6.9, -3.2]], a: .7, min: 1, ink: 'lamp' });
  L.push({ p: [[-20.6, 6.4, -3.9], [-14, 6.4, -3.9], [-12.6, 6.9, -3.2], [-14, 6.4, -2.4], [-20.6, 6.4, -2.4], [-20.6, 6.4, -3.9], [-19.9, 5.5, -3.2], [-14.4, 5.5, -3.2], [-12.6, 6.9, -3.2]], a: .6, min: 1.6 });
  return { F, L };
}

/* place, scale and fog of the unit being drawn */
let twx = 0, twz = 0, tws = 1, twq = 0, twf = 1;
function towP(v) { return projPoint(twx + tws * v[0], RIVER.y + tws * v[1], twz + tws * v[2]); }
function towPath(p, close) {
  for (let i = 0; i < p.length; i++) {
    const q = towP(p[i]);
    if (!q) return;
    if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]);
  }
  if (close) ctx.closePath();
}
/* line work batches: one stroke per ink and strength */
let towBatch = new Map();
function towInk(p, ink, a, close) {
  const k = ink + '|' + Math.round(a * 20);
  let b = towBatch.get(k);
  if (!b) towBatch.set(k, b = []);
  b.push([p, close]);
}
function towFlush() {
  for (const [k, list] of towBatch) {
    const [ink, a] = k.split('|');
    ctx.beginPath();
    for (const [p, close] of list) towPath(p, close);
    ctx.strokeStyle = 'rgb(' + TOW_INK[ink] + ')';
    ctx.globalAlpha = Math.min(1, a / 20 * twf);
    ctx.stroke();
  }
  towBatch.clear();
}
function towFaces(faces, scale, batch) {
  const cx = (CAM.x - twx) / tws, cy = (CAM.y - RIVER.y) / tws, cz = (CAM.z - twz) / tws;
  for (const f of faces) {
    if (f.min > scale) continue;
    const p = f.p[0];
    if (f.n[0] * (cx - p[0]) + f.n[1] * (cy - p[1]) + f.n[2] * (cz - p[2]) <= 0) continue;
    let css = f.css[twq];
    if (!css) {                                          // distance fades paint toward the water, never to glass
      const q = twq / 10;
      css = f.css[twq] = 'rgb(' + f.rgb.map((v, i) => Math.round([13, 25, 56][i] + (v - [13, 25, 56][i]) * q)).join(',') + ')';
    }
    ctx.beginPath();
    towPath(f.p, true);
    ctx.globalAlpha = 1;
    ctx.fillStyle = css;
    ctx.fill();
    if (!f.a) continue;
    if (batch) towInk(f.p, f.ink, f.a, true);
    else {
      ctx.lineWidth = .9;
      ctx.strokeStyle = 'rgb(' + TOW_INK[f.ink] + ')';
      ctx.globalAlpha = f.a * twf;
      ctx.stroke();
    }
    if (f.ribs) for (const [x, lv] of f.ribs) {
      const px = scale * 1.25 * (lv === 0 ? 4 : lv === 1 ? 2 : 1), a = .42 * unit((px - 2.2) / 3);
      if (a > .04) towInk([[x, f.p[0][1], f.p[0][2]], [x, f.p[2][1] - .2, f.p[2][2]]], 'cool', a);
    }
    for (const d of f.d) {
      if (scale < d.min) continue;
      if (d.fill) {
        ctx.beginPath(); towPath(d.p, true);
        ctx.fillStyle = d.fill; ctx.globalAlpha = d.fa * (d.ink === 'lamp' ? .35 + .65 * twf : 1); ctx.fill();
      }
      towInk(d.p, d.ink, d.a * (d.min ? unit((scale - d.min) / .8 + .35) : 1), d.close);
    }
    if (!batch && f.d.length) towFlush();
  }
}

function drawBarge(g, scale) {
  towFaces(g.F, scale, true);
  ctx.lineWidth = .8;
  /* only the part of each rib that faces the camera: the rest is over the crown */
  const cy = (CAM.y - RIVER.y) / tws, cz = (CAM.z - twz) / tws;
  let seen = 0;
  while (seen < g.turn.length && g.turn[seen][1] * (cy - g.turn[seen][0][0]) + g.turn[seen][2] * (cz - g.turn[seen][0][1]) > 0) seen++;
  for (const r of g.arcs) {
    const px = scale * (r.lv === 0 ? 5 : r.lv === 1 ? 2.6 : .87) * .62, a = (r.lv ? .34 : .62) * unit((px - 1.3) / 1.6);
    if (a > .04) towInk(r.p.slice(0, seen + 1).map(p => [r.x, p[0], p[1]]), g.ink, a);
  }
  if (scale > 1.6) g.hips.forEach((h, i) => { if (i % 5 < seen) towInk(h, g.ink, .3); });
  towInk(g.eave, g.ink, .75);
  towInk(g.ends[0], g.ink, .55);
  towInk(g.ends[1].slice(0, seen + 1), g.ink, .5);
  towInk(g.crown, g.ink, .55);
  towFlush();
}

/* lamps are painted with the tow, so the yard's buildings and the pylons can cover them */
function towGlow(x, y, z, kind, r, a) {
  const p = towP([x, y, z]);
  if (!p) return;
  const s = Math.max(1.8, focal * tws * r / p[2]);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(1, a * (.3 + .7 * twf));
  ctx.drawImage(GLOWS[kind], p[0] - s, p[1] - s, s * 2, s * 2);
  ctx.globalCompositeOperation = 'source-over';
}

function drawTowboat(t, scale) {
  towFaces(tow.boat.F, scale);
  ctx.lineWidth = .8;
  for (const l of tow.boat.L) if (scale >= l.min) towInk(l.p, l.ink || 'pale', l.a, false);
  /* two radars turning at their own pace */
  for (const [y, w, sp, o] of [[15, 1.9, 2.4, 0], [13.6, 1.4, 1.7, 1]]) {
    const q = REDUCED ? o : t * sp + o, c = Math.cos(q) * w, s = Math.sin(q) * w;
    towInk([[9.6 - c, y, -s], [9.6 + c, y, s]], 'pale', .9);
  }
  towFlush();
  /* running lights by the Inland Rules for the Western Rivers: sidelights show from ahead
     to just abaft the beam, two amber towing lights, one over the other, from astern */
  const ahead = twx - CAM.x < .414 * (twz - CAM.z);
  if (ahead) towGlow(12, 12.9, -4.2, 'green', 1.1, .8);
  else for (const y of [15.4, 14.3]) towGlow(8.6, y, 0, 'amber', 1.15, .85);
  for (const x of [-14, 1.6, 13.4]) towGlow(x, 4, -5.5, 'sodium', 1.7, .5);      // deck lamps under the overhang
  towGlow(-19, 5.4, 0, 'sodium', 1.8, .45);
  towGlow(9.6, 11.3, -3.6, 'sodium', 3.4, .3);                                    // the pilothouse
  towGlow(9.8, 16.4, 0, 'red', .9, .5 * (REDUCED ? 1 : .6 + .4 * Math.sin(t * 2)));
}

/* what the tow does to the river: its dark reflection, the bow wave, the wheel wash */
function drawTowWater(t) {
  const s = tws = bv.tow, x0 = tow.x - 22 * s, x1 = tow.x + tow.head * s, z = bv.channel, nz = z - 16.4 * s;
  if (x1 < -60) return;
  const f = unit(1.15 - dist(tow.x, RIVER.y, z) / 900), P = (x, y, zz) => projPoint(x, RIVER.y + y * s, zz);
  if (f < .05) return;
  /* a dark mirror of the hull, houses and covers, strongest at the waterline */
  const mirror = (xa, xb, zz, h, al) => {
    const steps = 9, a = P(xa, 0, zz), b = P(xb, 0, zz);
    if (!a || !b) return;
    ctx.fillStyle = '#040918';
    for (let i = 0; i < steps; i++) {
      const y0 = -h * i / steps, y1 = -h * (i + 1) / steps, sw = REDUCED ? 0 : Math.sin(t * 1.4 + i * 1.7) * i * .16;
      const p = P(xa + sw + i * .35, y0, zz), q = P(xb + sw - i * .35, y0, zz), v = P(xb + sw - i * .35, y1, zz), w = P(xa + sw + i * .35, y1, zz);
      if (!p || !q || !v || !w) return;
      ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.lineTo(v[0], v[1]); ctx.lineTo(w[0], w[1]); ctx.closePath();
      ctx.globalAlpha = al * f * Math.pow(1 - i / steps, 1.5);
      ctx.fill();
    }
  };
  const bx = Math.max(-58, tow.x + 22.4 * s), sx = Math.max(-58, x0), bz = z - 6.4 * s;
  mirror(bx, x1, nz, 6, .7);
  mirror(sx, bx, bz, 7, .66);
  mirror(Math.max(-58, tow.x - 3 * s), tow.x + 15 * s, bz, 14, .3);
  ctx.globalCompositeOperation = 'lighter';
  /* lamplight in the water below the towboat */
  for (const [dx, y] of [[-14, 4], [-19, 5], [1.6, 4], [9.6, 11], [13.4, 4]]) {
    const p = P(tow.x + dx * s, -y - 1.5, bz);
    if (!p || tow.x + dx * s < -50) continue;
    const w = Math.max(1.3, focal * s * .8 / p[2]), h = w * (4.6 + (REDUCED ? 0 : .7 * Math.sin(t * 2.3 + dx)));
    ctx.globalAlpha = .42 * f;
    ctx.drawImage(GLOW_SODIUM, p[0] - w, p[1] - h, w * 2, h * 2);
  }
  ctx.globalCompositeOperation = 'source-over';
  /* water breaking along the near side and the bows */
  ctx.strokeStyle = '#cfdfff';
  ctx.lineWidth = 1;
  const drift = REDUCED ? 0 : t * tow.v;
  ctx.beginPath();
  for (let i = 0; i < 26; i++) {
    const L = x1 - bx, d = ((i * 37.7 + drift) % L + L) % L, a = x1 - d;
    pathSeg(a, RIVER.y, nz - .3 - .25 * (i % 3), a - (2.2 + i % 4) * s, RIVER.y, nz - .4 - .3 * (i % 2));
  }
  ctx.globalAlpha = .34 * f; ctx.stroke();
  ctx.beginPath();
  for (const lane of [-10.8, 0, 10.8]) for (let k = 0; k < 3; k++) {
    const u = x1 + (.7 + k * 1.5) * s, w = (4.6 - k * .9) * s, c = z + lane * s;
    pathSeg(u - .8 * s, RIVER.y, c - w, u, RIVER.y, c - w * .3);
    pathSeg(u, RIVER.y, c + w * .3, u - .8 * s, RIVER.y, c + w);
  }
  ctx.globalAlpha = .4 * f; ctx.stroke();
  /* the V opening from the head of the tow, and the boil astern */
  for (let b = 0; b < 3; b++) {
    ctx.beginPath();
    for (let i = b; i < 66; i += 3) {
      const L = 190, d = ((i * 23.3 + drift) % L + L) % L, q = d / L;
      if (Math.floor(q * 3) !== b) continue;
      const x = x0 - d, o = Math.sin(i * 12.9898) * (3.5 + d * .055) * s;
      pathSeg(x, RIVER.y, z + o, x - (2 + 5 * q) * s, RIVER.y, z + o * 1.04);
    }
    for (let i = 0; i < 30; i++) {
      const L = 330, d = ((i * 11 + drift * .6) % L + L) % L;
      if (Math.floor(d / L * 3) !== b) continue;
      for (const sd of [-1, 1]) pathSeg(x1 - d, RIVER.y, z + sd * (17 * s + d * .15), x1 - d - 8, RIVER.y, z + sd * (17 * s + (d + 8) * .15));
    }
    ctx.globalAlpha = [.42, .25, .11][b] * f; ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/* a deckhand on the head of the tow: work vest, hard hat, flashlight */
function drawDeckhand(x, y, z, turn) {
  const c = Math.cos(turn) * .24, s = Math.sin(turn) * .24;
  towInk([[x - c, y, z - s], [x, y + .85, z], [x + c, y, z + s]], 'pale', .85);
  towInk([[x, y + .85, z], [x, y + 1.45, z]], 'red', 1);
  towInk([[x - s * 1.2, y + 1.4, z - c * 1.2], [x + s * 1.2, y + 1.4, z + c * 1.2]], 'red', 1);
  towInk([[x, y + 1.5, z], [x, y + 1.8, z]], 'pale', 1);
}

/* barges and towboat, far to near; `beyond` picks the units on the far side of the bridge */
function drawTow(beyond, t) {
  const line = bv.x + (bv.channel - bv.z) * Math.tan(bv.yaw);      // where the deck crosses the channel
  tws = bv.tow;
  for (const m of tow.units) {
    twx = tow.x + m.dx * tws; twz = bv.channel + m.dz * tws;
    if ((twx > line) !== beyond || twx < -95) continue;
    const c = projPoint(twx, RIVER.y, twz);
    if (!c || c[0] < -260 || c[0] > W + 260) continue;
    twf = Math.max(0, Math.min(1, 1.2 - c[2] / 1000));
    if (twf < .08) continue;
    twq = Math.round(twf * 10);
    const scale = focal * tws / c[2];
    if (!m.g) { drawTowboat(t, scale); continue; }
    drawBarge(m.g, scale);
    ctx.lineWidth = .8;
    if (m.lead) {
      /* jackstaffs at the head, as pilots line up on */
      towInk([[28.6, 1.3, 0], [28.6, 6.4, 0]], 'pale', .55);
      if (m.dz < 0) {
        drawDeckhand(25.6, 1.15, -1.6, .4); drawDeckhand(23.2, 1.05, -4.3, 1.3);
        towFlush();
        towGlow(26, 2, -1.8, 'white', .8, .55);
      }
    } else if (scale > 2 && m.dz < 0) {
      /* ratchet wires crossed over the coupling to the barge ahead */
      towInk([[26, .98, -4.9], [33.4, .98, -4.9]], 'pale', .5);
      towInk([[26, .98, -4.2], [33.4, .98, -5.1]], 'pale', .4);
    }
    towFlush();
    if (m.aft && m.dz !== 0) {
      /* face wires from the towboat's winches to the outer stern corners */
      const e = m.dz < 0 ? 1 : -1;
      towInk([[-28.9, 1.6, -4.6 * e], [-38.5, 1.7, 4.6 * e]], 'pale', .55);
      towInk([[-28.9, 1.6, 2 * e], [-36, 1.7, 4.6 * e]], 'pale', .4);
      towFlush();
    }
  }
  ctx.globalAlpha = 1;
}

function drawBridge(t) {
  const dx = CAM.x - bv.x, dz = CAM.z - bv.z;
  camBr[0] = (dx * bvs + dz * bvc) / bv.s; camBr[1] = (dx * bvc - dz * bvs) / bv.s;
  drawTowWater(t);
  for (const s of statics) if (s.o.behindBridge) drawObj(s.o, s.px, s.py, s.pz, s.yaw, 0, null, s.f, 0);
  drawTow(true, t);
  const caps = [];
  for (let i = bridge.piers.length - 1; i >= 0; i--) drawPier(bridge.piers[i]);
  for (const tu of [BR.span, 0]) caps.push(drawPylon(tu, t));
  drawStays(1);
  drawLamps(1, t);
  const front = drawDeck();
  drawTraffic(t);
  for (const cap of caps) cap && cap();
  if (front) front();
  drawStays(-1);
  drawLamps(-1, t);
  drawTow(false, t);
  ctx.globalAlpha = 1;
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
  /* denser band low over the river */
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

/* over the main span; lower on phones, where the copy stands above the bridge */
const MOON = { az: CAM.yaw - 0.345, el: 0.103, azCompact: CAM.yaw - 0.275, elCompact: 0.021, R: 1500, r: 18 };

/* moon phase from the visitor's clock: fraction of the synodic month elapsed since the
   reference new moon of 2000-01-06 18:14 UTC (0 new, 0.25 first quarter, 0.5 full,
   0.75 last quarter). ?moon=0.xx forces a phase for checking the drawing. */
const SYNODIC_DAYS = 29.530588853;
function moonPhaseAt(date) {
  const p = ((date.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000 / SYNODIC_DAYS) % 1;
  return p < 0 ? p + 1 : p;
}
const moonQ = /[?&]moon=([\d.]+)/.exec(host.search);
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
  /* moon: wire sphere with a soft halo, hung between the
     bridge's two pylons. The sunlit part of the disc
     follows tonight's phase; the rest stays as faint earthshine under the wire */
  {
    const el = view.compact ? MOON.elCompact : MOON.el, az = view.compact ? MOON.azCompact : MOON.az;
    const cx = CAM.x + Math.sin(az) * Math.cos(el) * MOON.R;
    const cy = CAM.y + Math.sin(el) * MOON.R;
    const cz = CAM.z + Math.cos(az) * Math.cos(el) * MOON.R;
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

/* Road models are assembled once in metres. Each section runs from rear
   to front, with a frame between the wheel banks and bodywork over both.
   Draw from both ends toward the camera to handle broadside views too. */
// Numeric materials use the yard's opaque steel palette at a given shade.
// Lights and glass have their own colours.
const STEEL = 0.7, SHADE = 0.38, TOP = 1, GLASS = '#0a172b';
const REAR = [-1, 0, 0], FRONT = [1, 0, 0], UP = [0, 1, 0];
const SIDES = [-1, 1];
function roadModel(x, y) {
  const o = new Obj(x, y, 0);
  o.road = [];
  o.wheels = [];
  return o;
}
function roadSection(o, x) {
  const section = { x, wheels: [], back: [], frame: [], body: [], solid: null };
  o.road.push(section);
  return section;
}
function axle(o, section, x, radius, track, dual = false) {
  const width = dual ? 0.265 : radius * 0.62;
  for (const side of SIDES) {
    for (let i = dual ? 1 : 0; i >= 0; i--) {
      const wheel = { x, y: radius, z: side * (track - i*(width + 0.045)), r: radius, width, dual };
      o.wheels.push(wheel);
      section.wheels.push(wheel);
    }
  }
  block(section.frame, x-0.09, radius-0.09, -track+width, x+0.09, radius+0.09, track-width, SHADE, 0.42, 7);
}

// Surface normals also keep trim and glazing on the visible face only.
// minScale is in CSS pixels per metre, so fine detailing fades with distance.
function panel(part, points, fill, alpha, normal, minScale = 0, stroke = STYLES.veh.css) {
  const facing = normal && normal.reduce((v, n, i) => v + n * points[0][i], 0);
  part.push({ points, fill, alpha, normal, facing, minScale, stroke });
}
function wire(part, points, normal, alpha = 0.42, minScale = 10, stroke) {
  panel(part, points, null, alpha, normal, minScale, stroke);
}
function flank(part, z, outline, fill, alpha = 0.57, minScale = 0) {
  panel(part, outline.map(([x, y]) => [x, y, z]), fill, alpha, [0, 0, Math.sign(z)], minScale);
}
function endPanel(part, face, x, y0, y1, z0, z1, fill, alpha = 0.6, minScale = 0) {
  panel(part, [[x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]], fill, alpha, face, minScale);
}
function block(part, x0, y0, z0, x1, y1, z1, fill = STEEL, alpha = 0.52, minScale = 0) {
  const outline = [[x0, y0], [x0, y1], [x1, y1], [x1, y0]];
  for (const z of [z0, z1]) {
    panel(part, outline.map(([x, y]) => [x, y, z]), fill, alpha, [0, 0, z===z0 ? -1 : 1], minScale);
  }
  endPanel(part, REAR, x0, y0, y1, z0, z1, fill, alpha, minScale);
  endPanel(part, FRONT, x1, y0, y1, z0, z1, fill, alpha, minScale);
  panel(part, [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], TOP, alpha, UP, minScale);
}

// Clockwise side profile. The optional third coordinate changes the half-width
// along a hood, windshield or roof. Wheel cutouts remain open through the body.
function coachwork(part, profile, half, fill = STEEL) {
  const rings = SIDES.map(s => profile.map(([x, y, z = half]) => [x, y, s*z]));
  for (let i = 0; i < profile.length; i++) {
    const j = (i+1) % profile.length;
    const dx = profile[j][0]-profile[i][0], dy = profile[j][1]-profile[i][1];
    if (dx < 0) continue; // underside of the arch stays in shadow
    panel(part, [rings[0][i], rings[0][j], rings[1][j], rings[1][i]],
      dx > Math.abs(dy) ? TOP : fill, 0.51, [-dy, dx, 0]);
  }
  for (let i = 0; i < 2; i++) panel(part, rings[i], fill, 0.78, [0, 0, SIDES[i]]);
}
function arch(x, r, clearance) {
  const points = [];
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * i / 10;
    points.push([x + (r+clearance)*Math.cos(a), r + (r+clearance)*Math.sin(a)]);
  }
  return points;
}

/* Prisms for rail equipment and machinery. The winding of each profile is read
   from its signed area, so concave outlines (a flatcar's fish-belly sill, a
   sideframe) still get outward strip normals. Faces turned down are omitted:
   the camera never sees an underside. `tag` applies a side tag to every panel. */
function tagFrom(part, start, side) {
  if (side) for (let i = start; i < part.length; i++) part[i].side = side;
}
function prismZ(part, profile, z0, z1, fill = STEEL, alpha = 0.6, minScale = 0, side = 0, capAlpha) {
  const start = part.length;
  let area = 0;
  for (let i = 0; i < profile.length; i++) {
    const [x0, y0] = profile[i], [x1, y1] = profile[(i+1) % profile.length];
    area += x0*y1 - x1*y0;
  }
  const ccw = area > 0;
  for (let i = 0; i < profile.length; i++) {
    const [x0, y0] = profile[i], [x1, y1] = profile[(i+1) % profile.length];
    const dx = x1-x0, dy = y1-y0, len = Math.hypot(dx, dy);
    if (len < 1e-6) continue;
    const nx = (ccw ? dy : -dy)/len, ny = (ccw ? -dx : dx)/len;
    if (ny < -0.6) continue;
    panel(part, [[x0, y0, z0], [x1, y1, z0], [x1, y1, z1], [x0, y0, z1]],
      ny > 0.6 && fill !== GLASS && typeof fill === 'number' ? Math.min(1, fill*1.3) : fill, alpha*0.85, [nx, ny, 0], minScale);
  }
  panel(part, profile.map(([x, y]) => [x, y, z0]), fill, capAlpha || alpha, [0, 0, -1], minScale);
  panel(part, profile.map(([x, y]) => [x, y, z1]), fill, capAlpha || alpha, [0, 0, 1], minScale);
  tagFrom(part, start, side);
}
/* Profile in the cross-section plane as [z, y]; extruded from x0 to x1. */
function prismX(part, profile, x0, x1, fill = STEEL, alpha = 0.6, minScale = 0, side = 0, ends = 3) {
  const start = part.length;
  let area = 0;
  for (let i = 0; i < profile.length; i++) {
    const [z0, y0] = profile[i], [z1, y1] = profile[(i+1) % profile.length];
    area += z0*y1 - z1*y0;
  }
  const ccw = area > 0;
  for (let i = 0; i < profile.length; i++) {
    const [z0, y0] = profile[i], [z1, y1] = profile[(i+1) % profile.length];
    const dz = z1-z0, dy = y1-y0, len = Math.hypot(dz, dy);
    if (len < 1e-6) continue;
    const nz = (ccw ? dy : -dy)/len, ny = (ccw ? -dz : dz)/len;
    if (ny < -0.6) continue;
    panel(part, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1]],
      ny > 0.6 && typeof fill === 'number' ? Math.min(1, fill*1.3) : fill, alpha*0.85, [0, ny, nz], minScale);
  }
  if (ends & 1) panel(part, profile.map(([z, y]) => [x0, y, z]), fill, alpha, REAR, minScale);
  if (ends & 2) panel(part, profile.map(([z, y]) => [x1, y, z]), fill, alpha, FRONT, minScale);
  tagFrom(part, start, side);
}
const ring = (n, r, cy, cz, a0 = 0) => Array.from({ length: n }, (_, i) => {
  const a = a0 + i * 2 * Math.PI / n;
  return [cz + Math.cos(a) * r, cy + Math.sin(a) * r];
});
function cylX(part, x0, x1, y, z, r, n = 12, fill = STEEL, alpha = 0.5, minScale = 0, side = 0, ends = 3) {
  prismX(part, ring(n, r, y, z, Math.PI / n), x0, x1, fill, alpha, minScale, side, ends);
}
/* Vertical cylinder: a ring of strips and a lid. */
function cylY(part, x, z, y0, y1, r, n = 10, fill = STEEL, alpha = 0.55, minScale = 0, lid = true) {
  for (let i = 0; i < n; i++) {
    const a0 = i * 2 * Math.PI / n, a1 = (i + 1) * 2 * Math.PI / n, am = (a0 + a1) / 2;
    const p = a => [x + Math.cos(a) * r, z + Math.sin(a) * r];
    const [ax, az] = p(a0), [bx, bz] = p(a1);
    panel(part, [[ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]], fill, alpha, [Math.cos(am), 0, Math.sin(am)], minScale);
  }
  if (lid) panel(part, Array.from({ length: n }, (_, i) => {
    const a = i * 2 * Math.PI / n;
    return [x + Math.cos(a) * r, y1, z + Math.sin(a) * r];
  }), typeof fill === 'number' ? Math.min(1, fill * 1.3) : fill, alpha, UP, minScale);
}
/* A handrail run: posts down to `base` and a top rail, unculled thin wire. */
function handrail(part, pts, base, alpha = 0.6, minScale = 7, posts = true, stroke) {
  wire(part, pts, null, alpha, minScale, stroke);
  if (posts) for (const p of pts) wire(part, [p, [p[0], base, p[2]]], null, alpha * 0.85, minScale, stroke);
}
/* Steel railway wheelsets drawn by the wheel banks. Tread centre near the rail
   head (gauge 1.435 m), outer face at z, flange inside. */
function railAxle(section, x, r) {
  for (const s of SIDES) section.wheels.push({ x, y: r, z: s * 0.835, r, width: 0.15 });
  section.rail = true;
  section.wheelRadius = r;
}

/* Runs of line work on one face (hatching, seams, louvres) become one stroke. */
function mergeWires(part) {
  const out = [];
  for (const cmd of part) {
    const prev = out[out.length - 1];
    if (!cmd.fill && prev && prev.polys && prev.alpha === cmd.alpha && prev.minScale === cmd.minScale &&
        prev.stroke === cmd.stroke && prev.side === cmd.side && !prev.mirror && !cmd.mirror &&
        (prev.normal ? cmd.normal && prev.normal.every((v, i) => v === cmd.normal[i]) && Math.abs(prev.facing - cmd.facing) < 1e-6 : !cmd.normal)) {
      prev.polys.push(cmd.points);
      continue;
    }
    out.push(cmd.fill ? cmd : { ...cmd, polys: [cmd.points] });
  }
  return out;
}
const _cp = new Float64Array(3 * 64);
function nearLine(i, j, move) {
  // Point on segment i-j where it crosses the near plane.
  const az = _cp[3*i+2], t = (NEAR - az) / (_cp[3*j+2] - az);
  const x = _cp[3*i] + (_cp[3*j] - _cp[3*i]) * t, y = _cp[3*i+1] + (_cp[3*j+1] - _cp[3*i+1]) * t;
  const sx = halfW + x * focal / NEAR, sy = halfH - y * focal / NEAR;
  if (move) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
}
function vertexTo(i, move) {
  const sx = halfW + _cp[3*i] * focal / _cp[3*i+2], sy = halfH - _cp[3*i+1] * focal / _cp[3*i+2];
  if (move) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
}
function projectLine(pts) {
  const np = pts.length;
  for (let i = 0; i < np; i++) {
    const pt = pts[i];
    l2w(pt[0], pt[1], pt[2], _w);
    toCam(_w[0], _w[1], _w[2], _a);
    _cp[3*i] = _a[0]; _cp[3*i+1] = _a[1]; _cp[3*i+2] = _a[2];
  }
  let open = false;
  for (let i = 0; i + 1 < np; i++) {
    const ain = _cp[3*i+2] >= NEAR, bin = _cp[3*i+5] >= NEAR;
    if (!ain && !bin) { open = false; continue; }
    if (!open || !ain) { if (ain) vertexTo(i, true); else nearLine(i, i + 1, true); }
    if (bin) { vertexTo(i + 1, false); open = true; } else { nearLine(i, i + 1, false); open = false; }
  }
}
function drawPanels(part, scale, light) {
  for (const cmd of part) {
    if (scale < cmd.minScale || (cmd.side && _cl[2]*cmd.side < 0)) continue;
    if (cmd.mirror && _cl[2]*cmd.mirror < -0.17*Math.abs(_cl[0]-cmd.points[0][0])) continue;
    const n = cmd.normal;
    if (n && _cl[0]*n[0]+_cl[1]*n[1]+_cl[2]*n[2] <= cmd.facing) continue;
    if (cmd.polys) {
      ctx.beginPath();
      for (const line of cmd.polys) projectLine(line);
      const fade = cmd.minScale ? Math.min(1, (scale/cmd.minScale-1)*3) : 1;
      ctx.strokeStyle = cmd.stroke;
      ctx.lineWidth = cmd.alpha > 0.6 ? 1.05 : 0.85;
      ctx.globalAlpha = Math.min(1, light*cmd.alpha*fade);
      ctx.stroke();
      continue;
    }
    const pts = cmd.points, np = pts.length;
    let behind = 0;
    for (let i = 0; i < np; i++) {
      const pt = pts[i];
      l2w(pt[0], pt[1], pt[2], _w);
      toCam(_w[0], _w[1], _w[2], _a);
      _cp[3*i] = _a[0]; _cp[3*i+1] = _a[1]; _cp[3*i+2] = _a[2];
      if (_a[2] < NEAR) behind++;
    }
    if (behind === np) continue;
    ctx.beginPath();
    if (!behind) {
      for (let i = 0; i < np; i++) vertexTo(i, !i);
    } else if (cmd.fill) {
      // A long sill passing beside the camera keeps its visible part.
      let first = true;
      for (let i = 0; i < np; i++) {
        const j = (i + 1) % np, ain = _cp[3*i+2] >= NEAR, bin = _cp[3*j+2] >= NEAR;
        if (ain) { vertexTo(i, first); first = false; }
        if (ain !== bin) { nearLine(i, j, first); first = false; }
      }
    } else {
      for (let i = 0; i + 1 < np; i++) {
        const ain = _cp[3*i+2] >= NEAR, bin = _cp[3*i+5] >= NEAR;
        if (!ain && !bin) continue;
        if (ain) vertexTo(i, true); else nearLine(i, i + 1, true);
        if (bin) vertexTo(i + 1, false); else nearLine(i, i + 1, false);
      }
    }
    const fade = cmd.minScale ? Math.min(1, (scale/cmd.minScale-1)*3) : 1;
    if (cmd.fill) {
      ctx.closePath();
      ctx.globalAlpha = fade;
      ctx.fillStyle = typeof cmd.fill === 'number' ? fillCss('std', cmd.fill, light, true) : cmd.fill;
      ctx.fill();
    }
    ctx.strokeStyle = cmd.stroke;
    ctx.lineWidth = cmd.alpha > 0.6 ? 1.05 : 0.85;
    ctx.globalAlpha = Math.min(1, light*cmd.alpha*fade);
    ctx.stroke();
  }
}
function sideBlock(part, side, ...args) {
  const start = part.length;
  block(part, ...args);
  for (let i = start; i < part.length; i++) part[i].side = side;
}
// Per section, far to near: outboard parts behind the far wheels, far wheels,
// frame, near wheels, an optional box-built load, then bodywork. Side tags on
// panels move a sill or sideframe between the first and last passes.
function drawRoadModel(o, roll, light, redT, aux) {
  drawSections(o.road, roll, light, redT, aux);
  // Locomotives: the running gear is painted first, then the deck and the
  // superstructure that overhangs it (the camera is always above the deck).
  if (o.upper) {
    if (o.upperBase.length) {
      l2w(0, 2, 0, _w); toCam(_w[0], _w[1], _w[2], _a);
      drawPanels(o.upperBase, focal / Math.max(NEAR, _a[2]), light);
    }
    drawSections(o.upper, roll, light, redT);
  }
}
function drawSections(sections, roll, light, redT, aux) {
  let lo = 0, hi = sections.length-1;
  while (lo <= hi) {
    const section = _cl[0]-sections[lo].x > sections[hi].x-_cl[0] ? sections[lo++] : sections[hi--];
    // A lifting section (forklift mast, carriage) is raised in the object frame.
    const dy = section.lift ? section.lift(aux || 0) : 0;
    if (dy) { tpy += dy; camLocal(_cl); }
    l2w(section.x, 1.5, 0, _w);
    toCam(_w[0], _w[1], _w[2], _a);
    const scale = focal / Math.max(NEAR, _a[2]);
    if (section.back.length) drawPanels(section.back, scale, light);
    drawWheelBank(section, false, roll, light);
    drawPanels(section.frame, scale, light);
    drawWheelBank(section, true, roll, light);
    if (section.solid) drawBoxes(section.solid, roll, light, redT || 0);
    drawPanels(section.body, scale, light);
    if (dy) { tpy -= dy; camLocal(_cl); }
  }
}

const TAIL = '#ff5059', MARKER = '#f4ad6e', CHROME = '#a8bee1';
function trailerFrame(o, rear, nose, deck, parked, yard) {
  const bumper = roadSection(o, rear).body;
  const section = roadSection(o, (rear+nose)/2);
  const {frame, body} = section;
  const tandem = rear + (yard ? 1.03 : 1.55);
  for (const x of [tandem, tandem+1.22]) axle(o, section, x, 0.5, 1.22, true);
  block(frame, tandem-0.62, 0.68, -0.62, tandem+1.84, 1.03, 0.62, SHADE);
  for (const s of SIDES) {
    // Main beams, mudflaps, landing jacks and rear underride supports.
    block(frame, rear, 0.99, 0.51*s-0.07, nose, deck, 0.51*s+0.07, SHADE, 0.5);
    endPanel(body, REAR, tandem-0.59, 0.18, 1.02, 0.64*s, 1.22*s, SHADE, 0.36, 8);
    if (!yard) {
      const jack = nose-3.15, foot = parked ? 0 : 0.5;
      block(frame, jack-0.08, foot, 0.88*s-0.08, jack+0.08, deck, 0.88*s+0.08);
      block(frame, jack-0.18, foot, 0.88*s-0.14, jack+0.18, foot+0.08, 0.88*s+0.14, STEEL, 0.4, 9);
      wire(frame, [[jack, foot+0.18, 0.88*s], [jack, deck, -0.15*s]], null, 0.42, 8);
    }
    block(bumper, rear+0.04, 0.45, s*0.87-0.06, rear+0.19, 1, s*0.87+0.06, SHADE, 0.36, 7);
  }
  for (let x = rear+0.25; x < nose; x += 2.1) {
    block(frame, x, deck-0.15, -0.99, x+0.1, deck, 0.99, SHADE, 0.35, 11);
  }
  block(bumper, rear, 0.4, -1.18, rear+0.15, 0.54, 1.18, STEEL, 0.64);
  block(bumper, rear, 0.88, -1.27, rear+0.32, deck, 1.27, SHADE);
  block(body, nose-0.27, deck-0.17, -1.25, nose, deck, 1.25, STEEL);
  for (const s of SIDES) {
    endPanel(bumper, REAR, rear-0.01, 0.98, 1.1, s*0.77, s*1.12, TAIL, 0.25, 5);
    wire(bumper, [[rear, 0.48, s*0.45], [rear, 0.48, s*1.14]], REAR, 0.9, 10, TAIL);
  }
  o.lightsR = SIDES.map(s => [rear-0.04, 1.04, s*0.95]);
  o.shadow(rear, -1.23, nose, 1.23);
  return section;
}

function trailer(o, chassis, parked = false) {
  const rear = parked ? -7.3 : -9.3, nose = parked ? 7.3 : 4.4;
  const x0 = chassis ? -8.9 : rear, x1 = chassis ? 3.3 : nose;
  const low = chassis ? 1.3 : 1.4, high = low + (chassis ? 2.6 : 2.85);
  const half = chassis ? 1.28 : 1.3;
  const {body} = trailerFrame(o, rear, nose, low, parked, false);
  block(body, x0, low, -half, x1, high, half, chassis ? SHADE : STEEL, 0.73);
  for (const s of SIDES) {
    const z = half*s, side = [0, 0, s];
    const h = low+0.14;
    // Pressed corrugations on the ocean box, panel seams on the dry van.
    // (two passes so each set of ribs strokes as one path)
    for (let x = x0+0.27; x < x1-0.16; x += chassis ? 0.46 : 1.19) {
      wire(body, [[x, h, z], [x, high-0.1, z]], side, chassis ? 0.33 : 0.31, 4);
    }
    if (chassis) for (let x = x0+0.27; x < x1-0.16; x += 0.46) {
      wire(body, [[x+0.16, h, z], [x+0.16, high-0.1, z]], side, 0.22, 16);
    }
    for (const y of [h, high-0.1]) wire(body, [[x0, y, z], [x1, y, z]], side, 0.58, 6);
    for (const x of [x0+0.12, x1-0.12]) {
      wire(body, [[x, low, z], [x, high, z]], side, 0.65, 8);
      for (const y of [low+0.07, high-0.05]) wire(body, [[x-0.05, y, z], [x+0.05, y, z]], side, 1, 10, MARKER);
    }
    for (let x = x0+0.2; x < x1-0.5; x += 0.92) {
      wire(body, [[x, low+0.065, z], [x+0.4, low+0.065, z]], side, 0.92, 9, TAIL);
    }
    // Twin swing doors, compression rods with handles, hinges and clearance lights.
    endPanel(body, REAR, x0-0.01, low+0.09, high-0.11, s*0.03, s*1.19, SHADE, 0.53, 4);
    if (chassis) {
      for (const dy of [0.3, 1.02, 1.74]) {
        endPanel(body, REAR, x0-0.02, h+dy, h+dy+0.24, s*0.15, s*1.08, GLASS, 0.38, 14);
      }
    }
    for (const t of [0.24, 0.91]) {
      const zz = t*s;
      wire(body, [[x0-0.04, low+0.07, zz], [x0-0.04, high-0.1, zz]], REAR, 0.81, 7);
      for (const y of [h+0.14, high-0.27]) {
        endPanel(body, REAR, x0-0.05, y, y+0.07, zz-0.065, zz+0.065, STEEL, 0.66, 15);
      }
      wire(body, [[x0-0.06, h+0.68, zz], [x0-0.1, h+0.59, zz], [x0-0.1, h+0.59, zz+s*0.22]], REAR, 0.75, 12);
    }
    for (let y = h+0.18; y < high-0.18; y += 0.7) {
      wire(body, [[x0-0.05, y, s*1.02], [x0-0.05, y, s*1.28]], REAR, 0.8, 10);
    }
    wire(body, [[x0, high-0.04, s*1.07], [x0, high-0.04, s*1.25]], REAR, 1, 4, TAIL);
  }
  for (let x = x0+0.62; x < x1-0.1; x += chassis ? 0.46 : 1.95) {
    wire(body, [[x, high, -1.18], [x, high, 1.18]], UP, 0.16, 12);
  }
  o.lightsRM = SIDES.map(s => [x0-0.03, high-0.04, 1.19*s]);
}

function buildParkedTrailer() {
  const o = roadModel(0, 2.2);
  trailer(o, false, true);
  return o.done();
}

// Raked glass with pillars, gasket, two blades and a narrow reflected edge.
function windshield(part, x, y, topX, topY, w, topW) {
  const normal = [topY-y, x-topX, 0];
  const glass = (u, v) => [x+(topX-x)*v, y+(topY-y)*v, u*(w+(topW-w)*v)];
  panel(part, [glass(-1, 0), glass(-1, 1), glass(1, 1), glass(1, 0)], GLASS, 0.79, normal);
  wire(part, [glass(-0.96, 0.89), glass(0.96, 0.89)], normal, 0.45, 13);
  for (const u of [-0.66, 0.28]) {
    wire(part, [glass(u, 0.015), glass(u+0.22, 0.15), glass(u+0.55, 0.18)], normal, 0.65, 21);
  }
}

function mirrors(part, x, y, w, size) {
  for (const s of SIDES) {
    const z = s*(w+0.29*size), side = [0, 0, s];
    const start = part.length;
    for (const face of [REAR, FRONT]) {
      endPanel(part, face, x+0.07*face[0]*size, y-0.2*size, y+0.21*size, z-0.11*size, z+0.11*size, SHADE, 0.77, 6);
      wire(part, [[x, y-0.18*size, w*s], [x, y-0.18*size, z]], face, 0.75, 6);
    }
    for (let i = start; i < part.length; i++) part[i].mirror = s;
    wire(part, [[x-0.12*size, y-0.2*size, w*s], [x+0.06*size, y-0.15*size, z], [x, y, z]], side, 0.78, 6);
    const a = size*0.11, b = size*0.22;
    flank(part, z, [[x-a, y-b], [x-a, y+b], [x+0.6*a, y+b], [x+a, y+b*0.7], [x+a, y-b]], SHADE, 0.8, 6);
    wire(part, [[x-a, y-b*0.4, z], [x+a, y-b*0.4, z]], side, 0.61, 19);
  }
}
function grille(part, x, base, top, half, lampY, outer) {
  const g = (y, z) => [x, y, z];
  panel(part, [g(base, -half+0.12), g(base+0.1, -half), g(top-0.07, -half), g(top, -half+0.07),
    g(top, half-0.07), g(top-0.07, half), g(base+0.1, half), g(base, half-0.12)], GLASS, 0.9, FRONT);
  for (let y = base+0.13; y < top-0.05; y += 0.12) {
    wire(part, [g(y, -half+0.045), g(y, half-0.045)], FRONT, 0.54, 13);
  }
  wire(part, [g(base, 0), g(top, 0)], FRONT, 0.77, 16);
  for (let z = -half+0.14; z < half-0.05; z += 0.14) {
    wire(part, [g(base+0.07, z), g(top-0.06, z)], FRONT, 0.26, 26);
  }
  const y = top-(top-base)*0.32;
  endPanel(part, FRONT, x+0.01, y-0.045, y+0.045, -0.12, 0.12, STEEL, 0.78, 15);
  for (const s of SIDES) {
    const inner = half + 0.06;
    panel(part, [g(lampY-0.085, s*inner), g(lampY+0.1, s*inner), g(lampY+0.17, s*outer),
      g(lampY-0.085, s*outer)], CHROME, 0.97, FRONT, 4);
    wire(part, [g(lampY-0.06, s*inner), g(lampY-0.06, s*outer), g(lampY+0.13, s*outer)], FRONT, 1, 12);
    wire(part, [g(lampY-0.07, s*outer), g(lampY+0.12, s*outer)], FRONT, 1, 9, MARKER);
  }
}

// Strapped cylindrical fuel tanks between the steps and drive wheels.
function tanks(part, x0, x1, y, z, r) {
  for (const s of SIDES) {
    const start = part.length;
    const circle = x => Array.from({length: 14}, (_, i) =>
      [x, y+r*Math.cos(i*Math.PI/7), s*(z+r*Math.sin(i*Math.PI/7))]);
    const a = circle(x0), b = circle(x1);
    for (let i = 0; i < a.length; i++) {
      const j = (i+1)%a.length;
      const mid = (i+0.5)*Math.PI/7;
      panel(part, [a[i], a[j], b[j], b[i]], Math.cos(mid)>0.45 ? TOP : SHADE, 0.23,
        [0, Math.cos(mid), s*Math.sin(mid)], 9);
    }
    for (const x of [x0+0.14, x1-0.14]) wire(part, circle(x).slice(0, 8), [0, 0, s], 0.81, 12);
    panel(part, a, STEEL, 0.57, REAR, 9);
    panel(part, b, STEEL, 0.57, FRONT, 9);
    for (let i = start; i < part.length; i++) part[i].side = s;
  }
}

function buildTruckTemplate(kind) {
  const o = roadModel(0, 2);
  trailer(o, kind === 'chassis');
  const drive = roadSection(o, 3.8);
  for (const x of [3.18, 4.46]) axle(o, drive, x, 0.55, 1.22, true);
  block(drive.frame, 2.38, 0.69, -0.53, 5.12, 1.06, 0.53, SHADE);
  block(drive.body, 3.13, 1.11, -0.58, 4.48, 1.29, 0.58, STEEL, 0.45, 6);
  for (const s of SIDES) {
    endPanel(drive.body, REAR, 2.54, 0.16, 1.1, 0.58*s, 1.2*s, SHADE, 0.4, 9);
    wire(drive.body, [[2.54, 0.92, s*1.21], [2.76, 1.14, s*1.21], [4.96, 1.14, s*1.21]], [0, 0, s], 0.53, 7);
  }

  const cab = roadSection(o, 6.04);
  block(cab.frame, 5.02, 0.67, -0.6, 7.28, 1.03, 0.6, SHADE);
  tanks(cab.frame, 5.13, 6.15, 0.72, 0.89, 0.32);
  const c = cab.body;
  // Integrated high-roof sleeper and wind deflector, narrowing at the crown.
  coachwork(c, [[5.03, 1.08], [5.03, 3.96, 1.18], [5.27, 4.06, 1.14], [5.79, 4.02, 1.1],
    [6.37, 3.8, 1.06], [6.89, 3.38, 1.02], [7.33, 2.28, 1.14], [7.31, 1.1]], 1.16);
  windshield(c, 7.31, 2.38, 6.93, 3.28, 1.04, 0.94);
  for (const s of SIDES) {
    const side = [0, 0, s], z = 1.166*s;
    flank(c, z, [[6.17, 2.19], [6.17, 3.24], [6.78, 3.24], [7.16, 2.38], [6.94, 2.19]], GLASS, 0.77, 3);
    flank(c, z, [[5.28, 2.6], [5.28, 3.06], [5.84, 3.06], [5.84, 2.6]], GLASS, 0.57, 7);
    wire(c, [[6.03, 3.4, z], [6.03, 1.22, z], [7.04, 1.22, z], [7.16, 2.18, z]], side, 0.61, 8);
    wire(c, [[6.16, 1.99, z], [6.38, 1.99, z]], side, 0.94, 13);
    wire(c, [[5.06, 1.57, z], [7.16, 1.57, z]], side, 0.28, 12);
    flank(c, z, [[5.23, 1.75], [5.23, 2.27], [5.8, 2.27], [5.8, 1.75]], SHADE, 0.49, 15);
    wire(c, [[5.43, 2.18, z], [5.58, 2.18, z]], side, 0.84, 17);
    wire(c, [[5.13, 3.77, z], [5.72, 3.76, z], [6.34, 3.55, 1.09*s]], side, 0.44, 10);
    wire(c, [[5.08, 3.36, z], [6.87, 3.36, z]], side, 0.67, 7);
    // Exhaust stack with heat shield and offset tip.
    wire(c, [[5.16, 1.14, z], [4.93, 1.47, z], [4.93, 3.88, z], [4.83, 4.01, z]], side, 0.94, 7);
    for (const y of [1.8, 2.81]) wire(c, [[4.89, y, z], [5.14, y, z]], side, 0.72, 15);
    flank(c, z, [[4.86, 1.61], [4.86, 3.1], [5.01, 3.1], [5.01, 1.61]], STEEL, 0.58, 11);
    for (let i = 0; i < 3; i++) {
      const y = 0.39+i*0.24;
      sideBlock(c, s, 6.22, y, s*1.01-0.18, 7.07, y+0.08, s*1.01+0.18, STEEL, 0.49, 7);
    }
  }
  mirrors(c, 7.09, 2.57, 1.15, 1.04);
  o.lightsM = [-0.84, -0.32, 0, 0.32, 0.84].map(z => [6.9, 3.39, z]);
  for (const [x, y, z] of o.lightsM) wire(c, [[x, y, z-0.05], [x, y, z+0.05]], FRONT, 1, 7, MARKER);

  const front = roadSection(o, 8.47);
  axle(o, front, 7.94, 0.56, 1.19);
  block(front.frame, 7.18, 0.64, -0.59, 9.52, 0.94, 0.59, SHADE);
  const h = front.body;
  coachwork(h, [[7.14, 1.32, 1.04], [7.14, 2.33, 1.04], [7.63, 2.28, 0.94],
    [9.21, 1.96, 0.78], [9.49, 1.79, 0.73], [9.49, 1.11]], 0.72);
  for (const s of SIDES) {
    const z = 1.23*s, side = [0, 0, s];
    const edge = [[7.11, 1.35], [7.46, 1.53], [7.95, 1.55], [8.27, 1.5], [9.37, 1.22], [9.51, 1.14]];
    const fender = [[7.11, 0.56], ...edge, [9.51, 0.74], [8.64, 0.65], ...arch(7.94, 0.56, 0.09)];
    // The upper flange is piecewise planar where the fender rolls over the wheel.
    for (let i = 1; i < edge.length; i++) {
      const [x0, y0] = edge[i-1], [x1, y1] = edge[i];
      panel(h, [[x0, y0, z], [x1, y1, z], [x1, y1+0.06, s*0.78], [x0, y0+0.06, s*0.78]], TOP, 0.25, [y0-y1, x1-x0, 0]);
      h[h.length-1].side = s;
    }
    wire(h, edge.map(([x, y]) => [x, y+0.06, s*0.78]), side, 0.53, 9);
    flank(h, z, fender, STEEL, 0.67);
    wire(h, arch(7.94, 0.56, 0.15).map(([x, y]) => [x, y, z]), side, 0.56, 10);
    wire(h, [[7.31, 2.34, s*0.68], [9.21, 1.97, s*0.47], [9.47, 1.82, s*0.47]], UP, 0.6, 10);
    wire(h, [[8.93, 1.04, z], [9.34, 1.04, z], [9.44, 1.11, z]], side, 0.86, 12, MARKER);
    wire(h, [[8.74, 0.81, z], [9.44, 0.81, z]], side, 0.54, 12);
    for (let i = 0; i < 5; i++) {
      const x = 7.47+i*0.11;
      wire(h, [[x, 1.73, s*0.83], [x+0.08, 1.99, s*0.91]], side, 0.62, 18);
    }
  }
  const bumper = roadSection(o, 9.56).body;
  block(bumper, 9.31, 0.48, -1.22, 9.71, 0.8, 1.22, STEEL, 0.71);
  endPanel(bumper, FRONT, 9.72, 0.55, 0.71, -0.57, 0.57, GLASS, 0.53, 12);
  endPanel(bumper, FRONT, 9.51, 0.8, 1.18, -1.22, 1.22, STEEL, 0.58);
  grille(bumper, 9.53, 0.82, 1.83, 0.69, 1.01, 1.19);
  o.lightsF = SIDES.map(s => [9.56, 1.02, 0.94*s]);
  o.shadow(2.52, -1.15, 9.71, 1.15);
  return o.done();
}

/* Terminal tractor on a 40 ft yard chassis, after the Kalmar Ottawa / Capacity
   type: a narrow one-seat cab offset to the driver's side, the engine under a
   low hood beside it, a vertical stack, and a hydraulic fifth wheel behind the
   cab that carries the chassis' upper coupler plate. The crane sets its load on
   the chassis at (0, 1.25, 0); the twist locks stay at that datum and the cab,
   stack and air lines stay clear of the spreader. `loaded` carries that same
   container inside the model so it occludes and is occluded correctly. */
function buildYardTruckTemplate(loaded) {
  const o = roadModel(1.5, 1.6);
  const DECK = 1.25, REARX = -6.6, NOSE = 6.25, KING = 5.45;
  /* chassis: tandem and rear bolster, main beams, coupling at the front */
  const tail = roadSection(o, -5.2), mid = roadSection(o, -0.4), hitch = roadSection(o, 5.2);
  const beams = (sec, x0, x1) => { for (const s of SIDES) block(sec.frame, x0, 0.99, s * 0.51 - 0.07, x1, DECK, s * 0.51 + 0.07, SHADE, 0.5); };
  beams(tail, REARX, -3.6); beams(mid, -3.6, 4.4); beams(hitch, 4.4, NOSE);
  for (const x of [-4.25, -2.15, -0.05, 2.05]) block((x < -3.6 ? tail : mid).frame, x, DECK - 0.15, -0.99, x + 0.1, DECK, 0.99, SHADE, 0.35, 9);
  for (const x of [-5.57, -4.35]) axle(o, tail, x, 0.5, 1.22, true);
  block(tail.frame, -5.9, 0.68, -0.62, -4.02, 1.0, 0.62, SHADE, 0.45, 6);                 // tandem slider
  // Bolsters with twist locks at the four corners, upper coupler plate at the kingpin.
  block(tail.body, REARX, DECK - 0.17, -1.25, REARX + 0.27, DECK, 1.25, STEEL, 0.6);
  block(hitch.body, NOSE - 0.27, DECK - 0.17, -1.25, NOSE, DECK, 1.25, STEEL, 0.6);
  for (const x of [REARX + 0.13, NOSE - 0.13]) for (const sz of SIDES) {
    block((x < 0 ? tail : hitch).body, x - 0.08, DECK, sz * 1.18 - 0.06, x + 0.08, DECK + 0.05, sz * 1.18 + 0.06, TOP, 0.6, 12);
  }
  block(hitch.frame, 4.85, 0.93, -0.62, NOSE - 0.27, 0.99, 0.62, SHADE, 0.45, 6);
  // Rear underride guard, lamps and reflectors.
  for (const sz of SIDES) {
    block(tail.body, REARX + 0.04, 0.45, sz * 0.87 - 0.06, REARX + 0.19, 0.99, sz * 0.87 + 0.06, SHADE, 0.36, 7);
    endPanel(tail.body, REAR, REARX - 0.01, 1.1, 1.22, sz * 0.72, sz * 1.08, TAIL, 0.3, 5);
  }
  block(tail.body, REARX, 0.4, -1.18, REARX + 0.15, 0.54, 1.18, STEEL, 0.64);
  for (const sz of SIDES) endPanel(tail.body, REAR, -5.0, 0.16, 0.98, sz * 0.66, sz * 1.24, SHADE, 0.36, 8);   // mud flaps
  if (loaded) {
    const box = new Obj(0, DECK + 1.3, 0);
    container(box, -6.1, DECK, -1.28, 12.2, 2.6, 2.56, 2, 'veh', 'vehDim', 'std');
    mid.solid = box.done();
  }

  /* tractor: rails, lifting fifth wheel and rear ramp under the chassis plate */
  const fw = hitch.frame;
  for (const s of SIDES) block(fw, 4.28, 0.52, s * 0.42 - 0.06, 9.3, 0.86, s * 0.42 + 0.06, SHADE, 0.5);
  panel(fw, [[4.28, 0.6, -0.62], [4.28, 0.6, 0.62], [4.82, 0.86, 0.62], [4.82, 0.86, -0.62]], STEEL, 0.55, [-0.43, 0.9, 0]);
  block(fw, 4.82, 0.74, -0.46, 6.05, 0.86, 0.46, SHADE, 0.5, 5);                              // lift boom
  block(fw, KING - 0.52, 0.86, -0.52, KING + 0.46, 0.93, 0.52, STEEL, 0.6);                 // fifth wheel
  const plate = ring(14, 0.47, 0, KING).map(([x, z]) => [x, 0.932, z]);
  wire(fw, [...plate, plate[0]], UP, 0.5, 8);
  wire(fw, [[KING - 0.5, 0.934, 0], [KING, 0.934, 0]], UP, 0.7, 8);                           // throat
  axle(o, hitch, 5.15, 0.52, 1.22, true);
  for (const s of SIDES) {
    sided(hitch, s, (part, near) => {
      // Quarter fender over the drive duals, with its mud flap.
      panel(part, [[4.55, 1.13, s * 0.72], [5.78, 1.13, s * 0.72], [5.78, 1.13, s * 1.27], [4.55, 1.13, s * 1.27]], TOP, 0.6, UP);
      flank(part, s * 1.27, [[4.55, 0.98], [4.55, 1.13], [5.78, 1.13], [5.78, 0.98]], STEEL, 0.6, 0);
      if (!near) return;
      endPanel(part, REAR, 4.5, 0.3, 1.13, s * 0.72, s * 1.25, SHADE, 0.45, 6);
      wire(part, [[5.2, 1.13, s * 0.75], [5.2, 0.76, s * 0.75]], null, 0.4, 12);
    });
  }
  // Coiled air and electrical lines from the back of the cab to the chassis.
  for (const [z, st] of [[-0.62, '#d07a86'], [-0.48, STYLES.veh.css], [-0.34, '#7ea2d8']]) {
    const line = [];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      line.push([6.54 - 0.16 * t + Math.sin(t * Math.PI * 3) * 0.04, 2.05 - 0.9 * t + 0.25 * t * t, z + Math.cos(t * Math.PI * 3) * 0.04]);
    }
    wire(hitch.body, line, null, 0.55, 9, st);
  }

  /* cab offset to the driver's side (-z); engine hood and stack beside it */
  const cabSec = roadSection(o, 7.65), c = cabSec.body;
  const CZ0 = -1.28, CZ1 = 0.12, CY = 1.22, ROOF = 3.28;
  const hood = part => {
    prismZ(part, [[6.55, 1.12], [6.55, 2.08], [8.72, 2.08], [9.16, 1.78], [9.16, 1.12]], 0.17, 1.28, STEEL, 0.64);
    for (let x = 6.9; x < 8.6; x += 0.18) wire(part, [[x, 2.082, 0.45], [x, 2.082, 1.0]], UP, 0.34, 11);
    wire(part, [[6.62, 1.3, 1.282], [8.9, 1.3, 1.282]], [0, 0, 1], 0.4, 8);
    // Vertical stack with a heat shield and rain-cap elbow.
    cylY(part, 6.82, 0.98, 2.08, 3.52, 0.085, 8, SHADE, 0.6, 5, false);
    wire(part, [[6.82, 3.52, 0.98], [6.9, 3.62, 0.98], [7.02, 3.65, 0.98]], null, 0.7, 6);
    flank(part, 1.08, [[6.7, 2.35], [6.7, 3.0], [6.95, 3.0], [6.95, 2.35]], STEEL, 0.55, 8);
  };
  let start = cabSec.back.length; hood(cabSec.back); tagFrom(cabSec.back, start, -1);
  // Fuel tank, steps and the cab mounts on the driver's side.
  block(cabSec.frame, 6.62, 0.42, -1.26, 7.05, 1.12, -0.74, STEEL, 0.55);
  for (const y of [0.52, 0.86]) block(cabSec.frame, 7.12, y - 0.05, -1.3, 7.98, y, -0.96, TOP, 0.55, 6);
  block(cabSec.frame, 6.6, 0.86, -1.2, 8.7, CY, 0.1, SHADE, 0.45);
  prismZ(c, [[6.55, CY], [6.55, ROOF - 0.08], [6.66, ROOF], [8.6, ROOF], [8.76, ROOF - 0.14], [8.76, CY]], CZ0, CZ1, STEEL, 0.66);
  // Wrap-around glazing: big side lights, the rear door window over the fifth wheel.
  flank(c, CZ0 - 0.002, [[6.72, 1.98], [6.72, 3.1], [8.6, 3.1], [8.6, 1.98]], GLASS, 0.74, 3);
  flank(c, CZ1 + 0.002, [[6.72, 2.2], [6.72, 3.1], [8.6, 3.1], [8.6, 2.2]], GLASS, 0.74, 3);
  endPanel(c, FRONT, 8.765, 1.9, 3.08, CZ0 + 0.08, CZ1 - 0.06, GLASS, 0.78, 3);
  endPanel(c, REAR, 6.545, 1.95, 3.06, -1.12, -0.14, GLASS, 0.72, 3);
  wire(c, [[6.54, 1.3, -1.16], [6.54, 3.14, -1.16], [6.54, 3.14, -0.08], [6.54, 1.3, -0.08]], REAR, 0.5, 8);  // rear door
  wire(c, [[7.95, 1.98, CZ0 - 0.004], [7.95, 3.1, CZ0 - 0.004]], [0, 0, -1], 0.7, 6);
  wire(c, [[7.0, 1.3, CZ0 - 0.004], [7.0, 3.15, CZ0 - 0.004], [7.95, 3.15, CZ0 - 0.004], [7.95, 1.3, CZ0 - 0.004]], [0, 0, -1], 0.5, 8);
  wire(c, [[7.78, 1.75, CZ0 - 0.006], [7.9, 1.75, CZ0 - 0.006]], [0, 0, -1], 0.9, 12);
  wire(c, [[8.765, 2.5, CZ0 + 0.1], [8.765, 2.04, -0.5]], FRONT, 0.6, 14);                    // wiper
  for (const gx of [7.04, 7.92]) wire(c, [[gx, 1.45, -1.32], [gx, 2.7, -1.32]], null, 0.6, 9);   // grab handles
  block(c, 7.45, ROOF, -0.78, 7.85, ROOF + 0.18, -0.38, MARKER, 0.4, 5);                     // amber beacon
  mirrors(c, 8.62, 2.6, 1.28, 0.8);
  start = c.length; hood(c); tagFrom(c, start, 1);

  /* front axle, fenders, bumper and lamps */
  const front = roadSection(o, 8.75);
  axle(o, front, 8.1, 0.52, 1.12);
  for (const s of SIDES) {
    const z = s * 1.27;
    wire(front.body, arch(8.1, 0.52, 0.1).map(([x, y]) => [x, y, z]), [0, 0, s], 0.6, 7);
  }
  block(front.body, 9.12, 0.42, -1.28, 9.42, 0.86, 1.28, STEEL, 0.7);
  endPanel(front.body, FRONT, 9.161, 1.18, 1.68, 0.36, 1.08, GLASS, 0.62, 4);
  for (let k = 0; k < 4; k++) wire(front.body, [[9.163, 1.24 + k * 0.12, 0.4], [9.163, 1.24 + k * 0.12, 1.04]], FRONT, 0.5, 9);
  // Head lamps on the hood corner and under the windshield, small bumper reflectors.
  endPanel(front.body, FRONT, 9.165, 1.36, 1.56, 1.1, 1.24, CHROME, 0.9, 5);
  endPanel(front.body, FRONT, 8.77, 1.42, 1.6, -1.18, -1.0, CHROME, 0.9, 5);
  for (const z of [-1.08, 1.08]) endPanel(front.body, FRONT, 9.425, 0.6, 0.68, z - 0.07, z + 0.07, MARKER, 0.8, 9);
  o.road.sort((a, b) => a.x - b.x);
  o.lightsF = [[9.18, 1.46, 1.17], [8.79, 1.51, -1.09]];
  o.lightsR = SIDES.map(s => [REARX - 0.03, 1.16, 0.9 * s]);
  o.front = 9.42;
  o.beacon = [7.65, ROOF + 0.22, -0.58];
  o.shadow(REARX, -1.25, 9.42, 1.28);
  return o.done();
}

/* Crew-cab pickups, including a utility variant with a lockbox and rack. */
function buildPickupTemplate(service = false) {
  const o = roadModel(0, 0.98);
  const tail = roadSection(o, -2.8).body;
  const bed = roadSection(o, -1.93);
  axle(o, bed, -1.83, 0.405, 1.02);
  block(bed.frame, -2.73, 0.46, -0.54, -0.78, 0.69, 0.54, SHADE);
  const b = bed.body;
  // Recessed bed liner, inner walls and rolled bed rails.
  block(bed.frame, -2.75, 0.66, -0.91, -0.87, 0.84, 0.91, SHADE);
  panel(bed.frame, [[-2.67, 0.85, -0.87], [-0.92, 0.85, -0.87], [-0.92, 0.85, 0.87], [-2.67, 0.85, 0.87]], GLASS, 0.37, UP);
  for (let z = -0.72; z<=0.72; z += 0.18) wire(bed.frame, [[-2.66, 0.85, z], [-0.94, 0.85, z]], UP, 0.41, 14);
  endPanel(bed.frame, FRONT, -2.66, 0.83, 1.31, -0.89, 0.89, SHADE, 0.48);
  for (const s of SIDES) {
    const z = s*1.017, side = [0, 0, s], inner = 0.88*s;
    panel(bed.frame, [[-2.7, 0.84, inner], [-2.7, 1.32, inner], [-0.86, 1.32, inner], [-0.86, 0.84, inner]], SHADE, 0.47, [0, 0, -s]);
    panel(b, [[-2.76, 1.32, z], [-2.76, 1.32, inner], [-0.86, 1.32, inner], [-0.86, 1.32, z]], TOP, 0.65, UP);
    flank(b, z, [[-2.77, 0.52], [-2.77, 1.32], [-0.85, 1.32], [-0.85, 0.48], ...arch(-1.83, 0.405, 0.065)], STEEL, 0.76);
    wire(b, arch(-1.83, 0.405, 0.12).map(([x, y]) => [x, y, z]), side, 0.63, 10);
    wire(b, [[-2.77, 1.17, z], [-0.86, 1.17, z]], side, 0.6, 8);
    if (s < 0) flank(b, z, [[-1.39, 0.93], [-1.39, 1.11], [-1.17, 1.11], [-1.17, 0.93]], STEEL, 0.56, 14);
    flank(b, z, [[-2.78, 0.71], [-2.78, 1.23], [-2.58, 1.23], [-2.58, 0.75]], '#982a40', 0.58, 5);
  }
  panel(tail, [[-2.79, 1.32, -1.02], [-2.66, 1.32, -1.02], [-2.66, 1.32, 1.02], [-2.79, 1.32, 1.02]], TOP, 0.76, UP);
  block(tail, -2.9, 0.4, -1.03, -2.65, 0.62, 1.03, STEEL, 0.74);
  endPanel(tail, REAR, -2.78, 0.62, 1.31, -1.02, 1.02, STEEL, 0.68);
  endPanel(tail, REAR, -2.79, 0.72, 1.02, -0.7, 0.7, SHADE, 0.48, 12);
  endPanel(tail, REAR, -2.79, 1.08, 1.16, -0.19, 0.19, GLASS, 0.74, 7);
  endPanel(tail, REAR, -2.91, 0.42, 0.59, -0.25, 0.25, SHADE, 0.58, 11);
  for (const s of SIDES) endPanel(tail, REAR, -2.8, 0.7, 1.24, 0.85*s, s, TAIL, 0.57, 3);
  if (service) {
    block(b, -1.42, 1.31, -0.98, -0.88, 1.56, 0.98, TOP, 0.77);
    for (const x of [-2.54, -1.03]) {
      wire(b, [[x, 1.32, -0.98], [x, 2.12, -0.88], [x, 2.12, 0.88], [x, 1.32, 0.98]], null, 0.91, 3);
    }
    for (const s of SIDES) {
      wire(b, [[-2.8, 2.12, s*0.88], [0.72, 2.12, s*0.88]], null, 0.9, 3);
      wire(b, [[-2.54, 1.75, s*0.93], [-2.23, 2.12, s*0.88]], null, 0.79, 8);
      wire(b, [[-1.03, 1.72, s*0.93], [-1.34, 2.12, s*0.88]], null, 0.79, 8);
    }
    endPanel(b, REAR, -1.43, 1.37, 1.47, -0.17, 0.17, GLASS, 0.64, 12);
  }
  const cab = roadSection(o, 0.27);
  const c = cab.body;
  block(cab.frame, -0.87, 0.44, -0.62, 1.33, 0.61, 0.62, SHADE);
  coachwork(c, [[-0.84, 0.49], [-0.84, 1.34], [-0.75, 1.96, 0.87], [-0.56, 2.01, 0.84],
    [0.66, 2.01, 0.84], [0.84, 1.94, 0.86], [1.46, 1.31, 0.98], [1.37, 0.49]], 1);
  windshield(c, 1.42, 1.34, 0.88, 1.91, 0.91, 0.78);
  panel(c, [[-0.83, 1.36, -0.83], [-0.76, 1.89, -0.76], [-0.76, 1.89, 0.76], [-0.83, 1.36, 0.83]], GLASS, 0.76, REAR);
  wire(c, [[-0.77, 1.95, -0.23], [-0.77, 1.95, 0.23]], REAR, 0.96, 6, TAIL);
  if (service) block(c, 0.09, 2.01, -0.54, 0.29, 2.12, 0.54, MARKER, 0.54, 4);
  for (const s of SIDES) {
    const side = [0, 0, s];
    panel(c, [[-0.7, 1.29, s], [-0.63, 1.88, 0.88*s], [0.07, 1.88, 0.88*s], [0.07, 1.29, s]], GLASS, 0.68, side);
    panel(c, [[0.18, 1.29, s], [0.18, 1.88, 0.88*s], [0.76, 1.88, 0.88*s], [1.32, 1.29, s]], GLASS, 0.68, side);
    for (const x of [-0.72, 0.12, 1.28]) wire(c, [[x, 1.28, s], [x, 0.61, s]], side, 0.56, 9);
    wire(c, [[-0.72, 0.61, s], [1.28, 0.61, s]], side, 0.52, 9);
    for (const x of [-0.59, 0.26]) wire(c, [[x, 1.14, s], [x+0.2, 1.14, s]], side, 0.97, 13);
    wire(c, [[-0.79, 1.06, s], [1.36, 1.06, s]], side, 0.31, 12);
    wire(c, [[-0.82, 0.7, s], [1.26, 0.7, s]], side, 0.46, 10);
    sideBlock(c, s, -0.86, 0.36, s-0.1, 1.23, 0.44, s+0.1, SHADE, 0.67, 7);
  }
  mirrors(c, 1.11, 1.43, 1, 0.62);
  const hood = roadSection(o, 2.1);
  axle(o, hood, 1.89, 0.405, 1.02);
  block(hood.frame, 1.27, 0.5, -0.54, 2.74, 0.75, 0.54, SHADE);
  const h = hood.body;
  coachwork(h, [[1.34, 0.49], [1.34, 1.32], [2.42, 1.27], [2.77, 1.19], [2.8, 0.58],
    [2.39, 0.5], ...arch(1.89, 0.405, 0.065)], 1.015);
  for (const s of SIDES) {
    wire(h, arch(1.89, 0.405, 0.12).map(([x, y]) => [x, y, 1.02*s]), [0, 0, s], 0.69, 10);
    wire(h, [[1.41, 1.33, s*0.59], [2.57, 1.25, s*0.45], [2.71, 1.21, s*0.45]], UP, 0.7, 8);
    wire(h, [[2.56, 1.09, s*1.02], [2.74, 1.09, s*1.02], [2.74, 0.91, s*1.02]], [0, 0, s], 0.86, 12, MARKER);
    wire(h, [[1.37, 1.17, s*1.02], [2.76, 1.09, s*1.02]], [0, 0, s], 0.52, 8);
  }
  const bumper = roadSection(o, 2.85).body;
  block(bumper, 2.67, 0.39, -1.01, 2.91, 0.65, 1.01, STEEL, 0.73);
  grille(bumper, 2.81, 0.67, 1.17, 0.59, 0.98, 0.98);
  endPanel(bumper, FRONT, 2.92, 0.45, 0.58, -0.48, 0.48, GLASS, 0.58, 8);
  o.shadow(-2.92, -1, 2.93, 1);
  return o.done();
}

/* ---- Diesel-electric locomotives ----
   Running gear (trucks, fuel tank) is a lower layer of sections; the frame deck
   is a base drawn after it; hoods, cab, nose and the end platforms are upper
   sections ordered along the unit. Two original models:
   - a six-axle wide-cab road unit in GE Evolution proportions (22.3 m over the
     couplers, 42 in. wheels, flared rear radiator, 4.6 m tall);
   - a four-axle low-nose road switcher in EMD GP proportions (18.0 m, 40 in.
     wheels, Blomberg-style trucks) working the crane track. */
function upperSection(o, x) {
  const section = { x, wheels: [], back: [], frame: [], body: [], solid: null };
  o.upper.push(section);
  return section;
}
function locoTruck(section, tc, offsets, r, len) {
  for (const a of offsets) railAxle(section, tc + a, r);
  const L = len / 2;
  for (const s of SIDES) {
    sided(section, s, (part, near) => {
      prismZ(part, [[tc - L, 0.8], [tc - L, 1.03], [tc - L + 0.24, 1.14], [tc + L - 0.24, 1.14], [tc + L, 1.03], [tc + L, 0.8]],
        ...zr(s, 1.0, 1.15), SHADE, 0.66, near ? 0 : 3);
      if (!near) return;
      const n = [0, 0, s];
      for (const a of offsets) {
        const x = tc + a;
        // Journal box in its pedestal, bearing cap, and the coil spring above it.
        prismZ(part, [[x - 0.24, 0.3], [x - 0.24, 0.8], [x + 0.24, 0.8], [x + 0.24, 0.3]], ...zr(s, 0.99, 1.19), STEEL, 0.62);
        panel(part, ring(8, 0.13, r, x, Math.PI / 8).map(([xx, y]) => [xx, y, s * 1.195]), TOP, 0.62, n, 6);
        const coil = [];
        for (let k = 0; k <= 5; k++) coil.push([x + (k % 2 ? 0.09 : -0.09), 0.84 + k * 0.05, s * 1.152]);
        wire(part, coil, n, 0.55, 14);
      }
      // Brake cylinders between the axles.
      for (let i = 0; i < offsets.length - 1; i++) {
        const x = tc + (offsets[i] + offsets[i + 1]) / 2;
        cylX(part, x - 0.2, x + 0.2, 0.62, s * 1.08, 0.12, 8, STEEL, 0.55, 9, 0, 3);
      }
    });
  }
  block(section.frame, tc - 0.32, 0.66, -1.0, tc + 0.32, 1.08, 1.0, SHADE, 0.45, 5);
  for (let i = 0; i < offsets.length - 1; i++) {
    const x = tc + (offsets[i] + offsets[i + 1]) / 2;
    cylX(section.frame, x - 0.3, x + 0.3, 0.6, 0, 0.36, 10, SHADE, 0.35, 8);   // traction motor
  }
}
/* Pilot, coupler, plow, ditch-light posts and the step wells at one end. */
function locoEnd(sec, d, P, plow) {
  const x1 = d * P.pilot, xin = d * (P.pilot - 0.62), face = d > 0 ? FRONT : REAR, b = sec.body;
  const lo = Math.min(x1, xin), hi = Math.max(x1, xin);
  // Pilot sheet and the anticlimber across the end of the frame.
  endPanel(b, face, x1, 0.36, P.deck - 0.42, -P.half + 0.04, P.half - 0.04, STEEL, 0.66);
  block(b, Math.min(x1, x1 + d * 0.06), P.deck - 0.5, -P.half, Math.max(x1, x1 + d * 0.06), P.deck - 0.36, P.half, TOP, 0.55, 6);
  // Reflective safety chevrons on the pilot.
  for (let k = -5; k <= 5; k++) {
    const z = k * 0.27;
    wire(b, [[x1 + d * 0.005, 0.46, z - 0.16], [x1 + d * 0.005, 0.98, z + 0.16]], face, 0.42, 11, MARKER);
  }
  if (plow) {
    const tip = x1 + d * 0.3;
    panel(b, [[x1, 0.62, -P.half + 0.1], [x1, 0.62, P.half - 0.1], [tip, 0.12, 0.95], [tip + d * 0.08, 0.12, 0], [tip, 0.12, -0.95]],
      SHADE, 0.62, [d * 0.85, 0.53, 0]);
    wire(b, [[x1, 0.62, 0], [tip + d * 0.08, 0.12, 0]], face, 0.45, 9);
  }
  // Coupler shank and knuckle at 34.5 in. above the rail, MU and brake hoses.
  block(b, Math.min(x1, x1 + d * 0.3), 0.8, -0.12, Math.max(x1, x1 + d * 0.3), 0.96, 0.12, SHADE, 0.62, 4);
  block(b, Math.min(x1 + d * 0.28, d * P.couple), 0.71, -0.2, Math.max(x1 + d * 0.28, d * P.couple), 1.03, 0.16, STEEL, 0.7, 3);
  for (const z of [-0.55, -0.35, 0.38, 0.58]) {
    wire(b, [[x1 + d * 0.02, 0.92, z], [x1 + d * 0.16, 0.6, z * 1.1], [x1 + d * 0.22, 0.66, z * 1.15]], face, 0.45, 13);
  }
  // Step wells at both corners: three treads, an inner wall and the grab rails.
  for (const s of SIDES) {
    const zo = s * P.half, zi = s * (P.half - 0.36), [za, zb] = zr(s, P.half - 0.36, P.half);
    sided(sec, s, (part, near) => {
      panel(part, [[lo, 0.34, zi], [lo, P.deck - 0.42, zi], [hi, P.deck - 0.42, zi], [hi, 0.34, zi]], SHADE, 0.45, [0, 0, s], 5);
      if (!near) return;
      for (const y of [0.42, 0.82, 1.22]) block(part, lo + 0.04, y - 0.05, za, hi - 0.04, y, zb, TOP, 0.55, 6);
      wire(part, [[lo + 0.02, 0.36, zo], [lo + 0.02, P.deck - 0.42, zo]], null, 0.5, 8);
      wire(part, [[hi - 0.02, 0.36, zo], [hi - 0.02, P.deck - 0.42, zo]], null, 0.5, 8);
      wire(part, [[xin, P.deck + 1.0, zo], [xin, P.deck + 0.2, zo], [xin + d * 0.02, 0.5, zo + s * 0.02]], null, 0.55, 7);
    });
  }
}
/* Frame deck with walkway, side sill and lifting pads: one base slab. */
function locoFrame(o, P) {
  const b = o.upperBase;
  block(b, -P.pilot, P.deck - 0.42, -P.half, P.pilot, P.deck, P.half, STEEL, 0.68);
  for (const s of SIDES) {
    const z = s * (P.half + 0.002), n = [0, 0, s];
    wire(b, [[-P.pilot + 0.1, P.deck - 0.12, z], [P.pilot - 0.1, P.deck - 0.12, z]], n, 0.4, 9);
    for (const x of [-P.tc, P.tc]) panel(b, [[x - 0.45, P.deck - 0.4, z], [x - 0.45, P.deck - 0.18, z], [x + 0.45, P.deck - 0.18, z], [x + 0.45, P.deck - 0.4, z]], SHADE, 0.55, n, 7);
    wire(b, [[-P.pilot + 0.12, P.deck + 0.004, s * (P.half - 0.08)], [P.pilot - 0.12, P.deck + 0.004, s * (P.half - 0.08)]], UP, 0.3, 12);
  }
}
/* Side walkway handrails from x0 to x1, posts about every 1.9 m. */
function locoRails(sec, P, x0, x1, inner) {
  for (const s of SIDES) {
    const z = s * (P.half - 0.07), y = P.deck + 1.0, pts = [];
    const n = Math.max(1, Math.round((x1 - x0) / 1.9));
    for (let i = 0; i <= n; i++) pts.push([x0 + (x1 - x0) * i / n, y, z]);
    sided(sec, s, (part, near) => {
      handrail(part, pts, P.deck, 0.58, 6, near);
      if (!near) return;
      wire(part, [[x0, P.deck + 0.52, z], [x1, P.deck + 0.52, z]], null, 0.36, 10);
      if (inner) wire(part, [[x0, P.deck + 0.004, s * inner], [x1, P.deck + 0.004, s * inner]], UP, 0.25, 12);
    });
  }
}

function buildRoadUnitTemplate() {
  const P = { couple: 11.15, pilot: 10.72, deck: 1.72, half: 1.56, tc: 7.45, r: 0.533 };
  const o = roadModel(0, 2.4);
  o.upper = []; o.upperBase = [];
  const D = P.deck, HW = 1.12;
  /* running gear */
  const axles = [-2.03, 0, 2.03];
  for (const d of [-1, 1]) locoTruck(roadSection(o, d * P.tc), d * P.tc, axles, P.r, 5.2);
  const tank = roadSection(o, 0);
  prismX(tank.frame, [[-1.3, 1.3], [1.3, 1.3], [1.3, 0.84], [1.04, 0.5], [-1.04, 0.5], [-1.3, 0.84]], -4.55, 4.55, STEEL, 0.62);
  for (const s of SIDES) {
    const z = s * 1.302, n = [0, 0, s];
    wire(tank.frame, [[-4.4, 1.08, z], [4.4, 1.08, z]], n, 0.32, 9);
    for (const x of [-2.25, 0, 2.25]) wire(tank.frame, [[x, 0.86, z], [x, 1.28, z]], n, 0.3, 12);
    panel(tank.frame, [[1.3, 0.98, z], [1.3, 1.18, z], [1.9, 1.18, z], [1.9, 0.98, z]], GLASS, 0.6, n, 12);   // fuel gauge
  }
  o.road.sort((a, b) => a.x - b.x);
  locoFrame(o, P);

  /* superstructure, rear to front */
  const rearEnd = upperSection(o, -10.3), rad = upperSection(o, -8.2), hood = upperSection(o, -1.0);
  const cab = upperSection(o, 5.8), nose = upperSection(o, 8.8), frontEnd = upperSection(o, 10.3);
  // Flared radiator cab at the rear: angled cores and a roof fan.
  const radProfile = [[-HW, D], [HW, D], [HW, 3.02], [1.5, 3.74], [1.5, 4.2], [1.26, 4.6], [-1.26, 4.6], [-1.5, 4.2], [-1.5, 3.74], [-HW, 3.02]];
  prismX(rad.body, radProfile, -10.36, -6.05, STEEL, 0.66);
  for (const s of SIDES) {
    const n = [0, 0, s];
    for (let y = 3.8; y < 4.18; y += 0.075) wire(rad.body, [[-10.2, y, s * 1.502], [-6.2, y, s * 1.502]], n, 0.3, 10);
    for (let x = -10.05; x < -6.3; x += 0.62) wire(rad.body, [[x, 3.76, s * 1.502], [x, 4.18, s * 1.502]], n, 0.42, 8);
    panel(rad.body, [[-10.2, 1.95, s * (HW + 0.002)], [-10.2, 2.88, s * (HW + 0.002)], [-6.2, 2.88, s * (HW + 0.002)], [-6.2, 1.95, s * (HW + 0.002)]], SHADE, 0.45, n, 7);
  }
  for (const fx of [-9.15, -7.25]) {
    const fan = ring(16, 0.78, 0, fx).map(([x, z]) => [x, 4.605, z]);
    wire(rad.body, [...fan, fan[0]], UP, 0.55, 6);
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 4 + 0.3;
      wire(rad.body, [[fx - Math.cos(a) * 0.74, 4.606, -Math.sin(a) * 0.74], [fx + Math.cos(a) * 0.74, 4.606, Math.sin(a) * 0.74]], UP, 0.32, 12);
    }
  }
  endPanel(rad.body, REAR, -10.37, 4.12, 4.36, -0.32, 0.32, GLASS, 0.7, 6);                       // rear headlight housing
  // Long hood: engine-room doors, inertial filter grilles, stack and the grid box.
  const hoodProfile = [[-HW, D], [HW, D], [HW, 3.98], [HW - 0.16, 4.18], [-HW + 0.16, 4.18], [-HW, 3.98]];
  prismX(hood.body, hoodProfile, -6.05, 3.98, STEEL, 0.66, 0, 0, 0);
  for (const s of SIDES) {
    const z = s * (HW + 0.003), n = [0, 0, s];
    for (let x = -5.7; x < 0.4; x += 1.02) {
      wire(hood.body, [[x, D + 0.12, z], [x, 3.88, z]], n, 0.4, 7);
      wire(hood.body, [[x + 0.42, 2.8, z], [x + 0.58, 2.8, z]], n, 0.6, 14);
    }
    panel(hood.body, [[0.7, 2.92, z], [0.7, 3.86, z], [3.6, 3.86, z], [3.6, 2.92, z]], GLASS, 0.6, n, 4);
    for (let y = 3.0; y < 3.82; y += 0.09) wire(hood.body, [[0.76, y, z], [3.54, y, z]], n, 0.34, 11);
    for (const x of [1.7, 2.65]) wire(hood.body, [[x, 2.92, z], [x, 3.86, z]], n, 0.5, 8);
  }
  for (let x = -5.4; x < 3.6; x += 1.5) wire(hood.body, [[x, 4.183, -HW + 0.2], [x, 4.183, HW - 0.2]], UP, 0.3, 9);
  block(hood.body, -3.88, 4.18, -0.34, -2.98, 4.46, 0.34, SHADE, 0.66, 0);                         // exhaust stack
  wire(hood.body, [[-3.8, 4.462, 0], [-3.06, 4.462, 0]], UP, 0.5, 9);
  block(hood.body, -0.15, 4.18, -0.92, 3.7, 4.38, 0.92, STEEL, 0.6, 0);                             // dynamic brake grids
  for (let x = 0.05; x < 3.6; x += 0.22) wire(hood.body, [[x, 4.383, -0.82], [x, 4.383, 0.82]], UP, 0.3, 10);
  locoRails(hood, P, -10.5, 3.86, HW + 0.08);
  // Wide safety cab: rounded roof, sloped windshield, side sash, number boards.
  coachwork(cab.body, [[3.98, D], [3.98, 4.42], [7.26, 4.42], [7.62, 3.26], [7.62, D]], 1.52);
  prismX(cab.body, [[-1.4, 4.42], [1.4, 4.42], [1.05, 4.62], [-1.05, 4.62]], 4.08, 7.18, TOP, 0.6);
  windshield(cab.body, 7.6, 3.32, 7.29, 4.34, 1.4, 1.34);
  wire(cab.body, [[7.6, 3.3, 0], [7.29, 4.36, 0]], [0.96, 0.28, 0], 0.7, 5);
  for (const s of SIDES) {
    const z = s * 1.522;
    flank(cab.body, z, [[4.4, 3.02], [4.4, 3.98], [5.58, 3.98], [5.58, 3.02]], GLASS, 0.74, 3);
    flank(cab.body, z, [[5.72, 3.02], [5.72, 3.98], [6.98, 3.98], [7.18, 3.28], [7.18, 3.02]], GLASS, 0.74, 3);
    wire(cab.body, [[5.0, 3.02, z], [5.0, 3.98, z]], [0, 0, s], 0.5, 9);
    wire(cab.body, [[4.1, 2.25, z], [7.45, 2.25, z]], [0, 0, s], 0.28, 10);
    endPanel(cab.body, REAR, 3.97, D + 0.1, 3.95, s * 1.17, s * 1.48, null, 0.45, 8);            // walkway door
    endPanel(cab.body, FRONT, 7.3, 4.27, 4.41, s * 0.9, s * 1.38, '#2c3d58', 0.7, 6);            // number board
  }
  block(cab.body, 5.2, 4.62, -0.18, 5.9, 4.72, 0.18, SHADE, 0.55, 8);                               // horn base
  for (const hz of [-0.12, 0, 0.12]) cylX(cab.body, 5.25, 5.75, 4.8, hz, 0.05, 6, STEEL, 0.5, 18, 0, 2);
  // Wide nose with the crew door, headlights, and the front platform rails.
  coachwork(nose.body, [[7.62, D], [7.62, 3.26, 1.5], [9.7, 2.98, 1.36], [10.03, 2.8, 1.16], [10.03, D, 1.16]], 1.5);
  endPanel(nose.body, FRONT, 10.04, D + 0.12, 2.5, -0.38, 0.38, SHADE, 0.6, 5);
  endPanel(nose.body, FRONT, 10.045, 2.52, 2.72, -0.42, 0.42, GLASS, 0.75, 4);
  wire(nose.body, [[10.05, 1.95, 0.27], [10.05, 2.25, 0.27]], FRONT, 0.6, 14);
  for (const s of SIDES) {
    handrail(frontEnd.body, [[10.12, D + 1.0, s * 1.5], [10.6, D + 1.0, s * 1.5], [10.6, D + 1.0, s * 0.42]], D, 0.6, 6);
    block(frontEnd.body, 10.52, D, s * 1.18 - 0.1, 10.7, D + 0.42, s * 1.18 + 0.1, SHADE, 0.6, 6);    // ditch light post
    handrail(rearEnd.body, [[-10.58, D + 1.0, s * 1.5], [-10.58, D + 1.0, s * 0.42]], D, 0.6, 6);
  }
  locoEnd(frontEnd, 1, P, true);
  locoEnd(rearEnd, -1, P, false);
  o.upper.sort((a, b) => a.x - b.x);

  o.wheels = o.road.flatMap(section => section.wheels);
  o.stack = [-3.43, 4.46];
  o.r = P.r;
  o.lightsF = [[10.06, 2.62, -0.25, 'white', 0.32, 0.95, true], [10.06, 2.62, 0.25, 'white', 0.32, 0.95, true],
    [10.62, D + 0.36, -1.18, 'white', 0.2, 0.55], [10.62, D + 0.36, 1.18, 'white', 0.2, 0.55]];
  o.lightsR = [[-10.38, 4.24, 0, 'white', 0.22, 0.35]];
  o.front = P.couple;
  o.shadow(-P.pilot, -P.half, P.pilot, P.half);
  return o.done();
}

function buildSwitcherTemplate() {
  const P = { couple: 9.02, pilot: 8.62, deck: 1.68, half: 1.55, tc: 5.18, r: 0.508 };
  const o = roadModel(0, 2.3);
  o.upper = []; o.upperBase = [];
  const D = P.deck, HW = 1.07;
  for (const d of [-1, 1]) locoTruck(roadSection(o, d * P.tc), d * P.tc, [-1.37, 1.37], P.r, 3.7);
  const tank = roadSection(o, 0);
  prismX(tank.frame, [[-1.22, 1.26], [1.22, 1.26], [1.22, 0.86], [0.98, 0.56], [-0.98, 0.56], [-1.22, 0.86]], -2.95, 2.95, STEEL, 0.62);
  for (const s of SIDES) {
    wire(tank.frame, [[-2.8, 1.06, s * 1.222], [2.8, 1.06, s * 1.222]], [0, 0, s], 0.32, 9);
  }
  o.road.sort((a, b) => a.x - b.x);
  locoFrame(o, P);

  const rearEnd = upperSection(o, -8.3), rad = upperSection(o, -6.4), hood = upperSection(o, -0.9);
  const cab = upperSection(o, 3.95), nose = upperSection(o, 6.6), frontEnd = upperSection(o, 8.3);
  const hoodProfile = [[-HW, D], [HW, D], [HW, 3.82], [HW - 0.16, 4.02], [-HW + 0.16, 4.02], [-HW, 3.82]];
  // Radiator end: upper side intake grilles and two roof fans.
  prismX(rad.body, hoodProfile, -8.24, -4.58, STEEL, 0.66, 0, 0, 1);
  for (const s of SIDES) {
    const z = s * (HW + 0.003), n = [0, 0, s];
    panel(rad.body, [[-8.0, 3.02, z], [-8.0, 3.78, z], [-4.8, 3.78, z], [-4.8, 3.02, z]], GLASS, 0.62, n, 4);
    for (let y = 3.09; y < 3.75; y += 0.085) wire(rad.body, [[-7.95, y, z], [-4.85, y, z]], n, 0.32, 10);
    wire(rad.body, [[-6.4, 3.02, z], [-6.4, 3.78, z]], n, 0.5, 8);
  }
  for (const fx of [-7.35, -5.55]) {
    const fan = ring(16, 0.66, 0, fx).map(([x, z]) => [x, 4.025, z]);
    wire(rad.body, [...fan, fan[0]], UP, 0.55, 6);
    wire(rad.body, [[fx - 0.6, 4.026, 0], [fx + 0.6, 4.026, 0]], UP, 0.3, 12);
    wire(rad.body, [[fx, 4.026, -0.6], [fx, 4.026, 0.6]], UP, 0.3, 12);
  }
  endPanel(rad.body, REAR, -8.25, 3.62, 3.86, -0.3, 0.3, GLASS, 0.7, 6);
  prismX(hood.body, hoodProfile, -4.58, 2.9, STEEL, 0.66, 0, 0, 0);
  for (const s of SIDES) {
    const z = s * (HW + 0.003), n = [0, 0, s];
    for (let x = -4.3; x < 2.5; x += 0.86) {
      wire(hood.body, [[x, D + 0.12, z], [x, 3.72, z]], n, 0.4, 7);
      wire(hood.body, [[x + 0.36, 2.7, z], [x + 0.5, 2.7, z]], n, 0.6, 14);
    }
  }
  block(hood.body, -1.32, 4.02, -0.3, -0.72, 4.3, 0.3, SHADE, 0.66, 0);                            // exhaust stack
  block(hood.body, 1.1, 4.02, -0.85, 2.85, 4.16, 0.85, STEEL, 0.55, 5);                            // inertial filter hatch
  for (let x = -4.2; x < 2.6; x += 1.36) wire(hood.body, [[x, 4.023, -HW + 0.2], [x, 4.023, HW - 0.2]], UP, 0.3, 9);
  locoRails(hood, P, -8.42, 2.84, HW + 0.08);
  // Cab with a peaked roof, two-pane windshield over the low nose, side sash.
  prismX(cab.body, [[-1.55, D], [1.55, D], [1.55, 4.3], [1.2, 4.5], [0, 4.6], [-1.2, 4.5], [-1.55, 4.3]], 2.9, 5.02, STEEL, 0.66);
  for (const s of SIDES) {
    const z = s * 1.552, n = [0, 0, s];
    flank(cab.body, z, [[3.18, 3.1], [3.18, 3.95], [4.0, 3.95], [4.0, 3.1]], GLASS, 0.74, 3);
    flank(cab.body, z, [[4.12, 3.1], [4.12, 3.95], [4.8, 3.95], [4.8, 3.1]], GLASS, 0.74, 3);
    wire(cab.body, [[3.0, 2.2, z], [4.95, 2.2, z]], n, 0.28, 10);
    endPanel(cab.body, FRONT, 5.025, 3.18, 4.06, s * 0.16, s * 1.36, GLASS, 0.78, 3);
    endPanel(cab.body, REAR, 2.895, D + 0.1, 3.92, s * 1.14, s * 1.47, null, 0.45, 8);
    endPanel(cab.body, FRONT, 5.03, 4.12, 4.28, s * 0.95, s * 1.4, '#2c3d58', 0.7, 6);
  }
  block(cab.body, 3.6, 4.6, -0.15, 4.2, 4.7, 0.15, SHADE, 0.55, 8);
  // Low short hood with a rounded nose top and the dual headlight.
  coachwork(nose.body, [[5.02, D], [5.02, 3.02], [7.62, 3.02], [8.02, 2.88], [8.18, 2.62], [8.18, D]], 1.05);
  for (const s of SIDES) {
    const z = s * 1.053, n = [0, 0, s];
    for (const x of [5.9, 6.8]) wire(nose.body, [[x, D + 0.12, z], [x, 2.92, z]], n, 0.4, 8);
    handrail(frontEnd.body, [[5.1, D + 1.0, s * 1.48], [8.48, D + 1.0, s * 1.48], [8.48, D + 1.0, s * 0.42]], D, 0.6, 6);
    handrail(rearEnd.body, [[-8.48, D + 1.0, s * 1.48], [-8.48, D + 1.0, s * 0.42]], D, 0.6, 6);
    block(frontEnd.body, 8.38, D, s * 1.2 - 0.1, 8.58, D + 0.38, s * 1.2 + 0.1, SHADE, 0.6, 6);
  }
  endPanel(nose.body, FRONT, 8.19, 2.32, 2.56, -0.3, 0.3, GLASS, 0.75, 4);
  locoEnd(frontEnd, 1, P, true);
  locoEnd(rearEnd, -1, P, false);
  o.upper.sort((a, b) => a.x - b.x);

  o.wheels = o.road.flatMap(section => section.wheels);
  o.stack = [-1.02, 4.3];
  o.r = P.r;
  o.lightsF = [[8.21, 2.44, -0.15, 'white', 0.3, 0.9, true], [8.21, 2.44, 0.15, 'white', 0.3, 0.9, true],
    [8.52, D + 0.33, -1.2, 'white', 0.18, 0.5], [8.52, D + 0.33, 1.2, 'white', 0.18, 0.5]];
  o.lightsR = [[-8.27, 3.74, 0, 'white', 0.22, 0.35]];
  o.front = P.couple;
  o.shadow(-P.pilot, -P.half, P.pilot, P.half);
  return o.done();
}

/* Build a part once into both passes of a section: the copy in `back` is drawn
   only while this side is the far one, the copy in `body` only while it is near. */
function sided(section, s, build) {
  let start = section.back.length; build(section.back, false); tagFrom(section.back, start, -s);
  start = section.body.length; build(section.body, true); tagFrom(section.body, start, s);
}
const zr = (s, a, b) => s > 0 ? [a, b] : [-b, -a];   // ordered z span on side s

/* A three-piece freight truck (two cast sideframes, a bolster on spring nests,
   roller-bearing ends) under 38 in. wheels. Sideframes are outboard of the
   wheels, so the far one is painted first and the near one last. */
function freightTruck(section, tc, wb, r) {
  const h = wb / 2;
  railAxle(section, tc - h, r);
  railAxle(section, tc + h, r);
  const side = [[-1.12, 0.6], [-1.12, 0.77], [-0.92, 0.86], [0.92, 0.86], [1.12, 0.77], [1.12, 0.6],
    [0.74, 0.6], [0.4, 0.21], [-0.4, 0.21], [-0.74, 0.6]].map(([x, y]) => [tc + x, y]);
  for (const s of SIDES) {
    sided(section, s, (part, near) => {
      prismZ(part, side, ...zr(s, 0.95, 1.09), SHADE, 0.62, near ? 0 : 7);
      if (!near) return;
      const z = s * 1.093, n = [0, 0, s];
      // Spring window: the bolster end above three coil nests.
      panel(part, [[tc - 0.31, 0.33, z], [tc - 0.31, 0.74, z], [tc + 0.31, 0.74, z], [tc + 0.31, 0.33, z]], GLASS, 0.5, n, 6);
      panel(part, [[tc - 0.27, 0.57, z], [tc - 0.27, 0.72, z], [tc + 0.27, 0.72, z], [tc + 0.27, 0.57, z]], STEEL, 0.55, n, 9);
      for (const dx of [-0.18, 0, 0.18]) {
        const coil = [];
        for (let k = 0; k <= 6; k++) coil.push([tc + dx + (k % 2 ? 0.07 : -0.07), 0.35 + k * 0.035, z]);
        wire(part, coil, n, 0.6, 14);
      }
      // Roller-bearing end caps on each journal.
      for (const ax of [tc - h, tc + h]) {
        panel(part, ring(8, 0.12, r, ax, Math.PI / 8).map(([x, y]) => [x, y, s * 1.12]), STEEL, 0.75, n, 5);
        panel(part, ring(6, 0.055, r, ax).map(([x, y]) => [x, y, s * 1.125]), TOP, 0.6, n, 14);
      }
    });
  }
  block(section.frame, tc - 0.2, 0.5, -0.95, tc + 0.2, 0.74, 0.95, SHADE, 0.45, 7);
  for (const bx of [tc - h + 0.52, tc + h - 0.52]) block(section.frame, bx - 0.05, 0.36, -0.9, bx + 0.05, 0.46, 0.9, SHADE, 0.35, 16);
}

/* Intermodal container flatcar: a 40 ft single-stack car, 19.6 m over the
   couplers (the length of Trinity's 40' stand-alone car, 64 ft 2 in). The deck
   runs level from end to end 1.25 m above the rail (about 4 ft 1 in, a usual
   flatcar deck height), carried on fish-belly side sills and a centre sill, and
   the container stands on four corner pedestals just above it. The car was a
   double-stack well car with its box 0.27 m above the rail, where the sills
   hid the lower third of every load and the boxes read as sunk into the car. */
const CAR = { pitch: 19.6, end: 9.3, coupler: 9.8, tc: 7.75, wb: 1.78, r: 0.47, span: 6.38, top: 1.25, floor: 1.33 };
function buildFlatcarTemplate(loaded) {
  const o = roadModel(0, 1.4);
  const E = CAR.end, WL = CAR.span, TOPY = CAR.top;
  const ends = [-1, 1].map(d => roadSection(o, d * CAR.tc));
  const mid = roadSection(o, 0);
  o.road.sort((a, b) => a.x - b.x);

  /* --- between the trucks: fish-belly side sills under a level deck --- */
  // Sill bottom: 1.02 m where it meets the end structures, 0.72 m mid-car.
  const belly = [[WL, 1.02], [WL - 1.1, 0.8], [WL - 2.4, 0.72]];
  const bottomAt = x => {
    const ax = Math.abs(x);
    if (ax >= WL) return 1.02;
    for (let i = 0; i < belly.length - 1; i++) {
      const [x0, y0] = belly[i], [x1, y1] = belly[i + 1];
      if (ax <= x0 && ax >= x1) return y1 + (y0 - y1) * (ax - x1) / (x0 - x1);
    }
    return 0.72;
  };
  const sill = [[-WL, TOPY], [WL, TOPY], ...belly, ...belly.slice().reverse().map(([x, y]) => [-x, y])];
  for (const s of SIDES) {
    sided(mid, s, (part, near) => {
      prismZ(part, sill, ...zr(s, 1.31, 1.56), STEEL, 0.64, 0, 0, 0.72);
      if (!near) return;
      const z = s * 1.563, n = [0, 0, s];
      // Top flange and the bottom flange following the belly.
      wire(part, [[-WL, TOPY - 0.07, z], [WL, TOPY - 0.07, z]], n, 0.5, 4);
      wire(part, sill.slice(2).map(([x, y]) => [x, y + 0.05, z]).sort((p, q) => p[0] - q[0]), n, 0.5, 4);
      // Vertical stiffeners: a lit edge and a shadowed edge on each.
      for (let x = -WL + 0.62; x < WL - 0.4; x += 1.03) wire(part, [[x - 0.045, bottomAt(x) + 0.05, z], [x - 0.045, TOPY - 0.07, z]], n, 0.55, 4);
      for (let x = -WL + 0.62; x < WL - 0.4; x += 1.03) wire(part, [[x + 0.045, bottomAt(x) + 0.05, z], [x + 0.045, TOPY - 0.07, z]], n, 0.3, 9);
      // Load-limit stencil block and the light weight panel near the B end.
      wire(part, [[-4.75, 0.87, z], [-4.75, 1.12, z], [-3.45, 1.12, z], [-3.45, 0.87, z], [-4.75, 0.87, z]], n, 0.24, 11);
      for (const y of [0.94, 1.0, 1.06]) wire(part, [[-4.65, y, z], [-3.6 + (y > 1.03 ? -0.3 : 0), y, z]], n, 0.22, 16);
    });
  }
  // Centre sill, cross-bearers and stringers make an open skeleton deck.
  block(mid.frame, -WL, 0.8, -0.3, WL, TOPY - 0.03, 0.3, SHADE, 0.45, 8);
  for (let x = -WL + 0.55; x < WL - 0.3; x += 1.34) {
    panel(mid.frame, [[x - 0.09, TOPY, -1.31], [x + 0.09, TOPY, -1.31], [x + 0.09, TOPY, 1.31], [x - 0.09, TOPY, 1.31]], STEEL, 0.42, UP, 3);
  }
  for (const s of SIDES) {
    const [za, zb] = zr(s, 0.84, 0.98);
    panel(mid.frame, [[-WL, TOPY - 0.01, za], [WL, TOPY - 0.01, za], [WL, TOPY - 0.01, zb], [-WL, TOPY - 0.01, zb]], SHADE, 0.38, UP, 6);
  }
  // Corner pedestals with twist locks under the container's corner castings.
  for (const s of SIDES) {
    const [pa, pb] = zr(s, 1.04, 1.28);
    for (const x of [-5.99, 5.99]) {
      block(mid.frame, x - 0.15, TOPY - 0.02, pa, x + 0.15, CAR.floor, pb, STEEL, 0.55, 6);
      if (!loaded) block(mid.frame, x - 0.05, CAR.floor, s * 1.16 - 0.04, x + 0.05, CAR.floor + 0.07, s * 1.16 + 0.04, SHADE, 0.6, 12);
    }
  }
  if (loaded) {
    const box = new Obj(0, CAR.floor + 1.3, 0);
    container(box, -6.1, CAR.floor, -1.28, 12.2, 2.6, 2.56, 2, 'veh', 'vehDim', 'std');
    mid.solid = box.done();
  }

  /* --- end structures over the trucks --- */
  for (const sec of ends) {
    const d = Math.sign(sec.x), x0 = d * WL, x1 = d * E, xs = [Math.min(x0, x1), Math.max(x0, x1)];
    const face = d > 0 ? FRONT : REAR;
    freightTruck(sec, sec.x, CAR.wb, CAR.r);
    // Body bolster and draft sill carry the car on the truck centre plate.
    block(sec.frame, sec.x - 0.26, 0.78, -1.3, sec.x + 0.26, 1.02, 1.3, SHADE, 0.45, 12);
    block(sec.frame, xs[0], 0.8, -0.3, xs[1], 1.02, 0.3, SHADE, 0.45, 12);
    for (const s of SIDES) {
      sided(sec, s, (part, near) => {
        prismZ(part, [[xs[0], 1.02], [xs[0], TOPY], [xs[1], TOPY], [xs[1], 1.02]], ...zr(s, 1.31, 1.56), STEEL, 0.64);
        if (!near) return;
        // Sill step and vertical grab at the outer corner.
        const cx = x1 - d * 0.32, z = s * 1.5;
        wire(part, [[cx - 0.2, 1.02, z], [cx - 0.2, 0.52, z], [cx + 0.18, 0.52, z], [cx + 0.18, 1.02, z]], null, 0.62, 6);
        wire(part, [[x1 - d * 0.55, 1.05, s * 1.59], [x1 - d * 0.55, 1.22, s * 1.59]], null, 0.55, 10);
      });
    }
    const b = sec.body;
    // Deck plate with tread lines, end sill, coupler and cut lever.
    panel(b, [[xs[0], TOPY, -1.31], [xs[1], TOPY, -1.31], [xs[1], TOPY, 1.31], [xs[0], TOPY, 1.31]], TOP, 0.55, UP);
    for (let x = xs[0] + 0.3; x < xs[1] - 0.15; x += 0.3) wire(b, [[x, TOPY + 0.002, -1.2], [x, TOPY + 0.002, 1.2]], UP, 0.2, 16);
    endPanel(b, face, x1, 0.8, TOPY, -1.58, 1.58, STEEL, 0.62);
    endPanel(b, face, x1 + d * 0.01, 1.02, 1.14, -1.4, -0.95, '#7d5d45', 0.5, 9);   // reflective end markings
    endPanel(b, face, x1 + d * 0.01, 1.02, 1.14, 0.95, 1.4, '#7d5d45', 0.5, 9);
    block(b, Math.min(x1, x1 + d * 0.34), 0.8, -0.11, Math.max(x1, x1 + d * 0.34), 0.95, 0.11, SHADE, 0.6, 10);
    block(b, Math.min(x1 + d * 0.32, x1 + d * 0.5), 0.72, -0.19, Math.max(x1 + d * 0.32, x1 + d * 0.5), 1.02, 0.15, STEEL, 0.68, 7);
    wire(b, [[x1 + d * 0.06, 1.12, -1.42], [x1 + d * 0.06, 1.12, 0.05], [x1 + d * 0.16, 1.02, 0.1]], face, 0.6, 9);
    wire(b, [[x1 + d * 0.05, 0.78, 0.35], [x1 + d * 0.22, 0.6, 0.42], [x1 + d * 0.32, 0.66, 0.5]], face, 0.5, 14);   // air hose
    // Crossover handrail along the end of the platform.
    handrail(b, [[x1 - d * 0.12, TOPY + 0.98, -1.42], [x1 - d * 0.12, TOPY + 0.98, -0.55]], TOPY, 0.5, 8);
    handrail(b, [[x1 - d * 0.12, TOPY + 0.98, 0.55], [x1 - d * 0.12, TOPY + 0.98, 1.42]], TOPY, 0.5, 8);
    if (d < 0) {
      // Hand brake on the B end: housing, chain and a vertical wheel.
      const hx = x1 - 0.06;
      const hy = TOPY + 0.7;
      block(b, hx - 0.14, TOPY + 0.1, 0.32, hx, TOPY + 0.46, 0.74, SHADE, 0.6, 7);
      const wheel = ring(14, 0.27, hy, 0.53).map(([z, y]) => [hx - 0.1, y, z]);
      wire(b, [...wheel, wheel[0]], null, 0.75, 6);
      for (let k = 0; k < 3; k++) {
        const a = k * 2 * Math.PI / 3 + 0.4;
        wire(b, [[hx - 0.1, hy, 0.53], [hx - 0.1, hy + Math.sin(a) * 0.26, 0.53 + Math.cos(a) * 0.26]], null, 0.5, 12);
      }
    }
  }
  o.wheels = o.road.flatMap(section => section.wheels);
  o.shadow(-E, -1.58, E, 1.58);
  return o.done();
}

/* Palletised load: a 1200 x 1000 pallet with fork pockets under a
   stretch-wrapped stack of cartons, 1.3 m overall so loads stack level. */
function palletLoad(o, cx, y0) {
  const p = o.box(cx - 0.6, y0, -0.5, cx + 0.6, y0 + 0.145, 0.5, 'veh', 'std');
  o.boxes[p].solid = true;
  for (const k of ['-x', '+x']) {
    const x = cx + (k === '-x' ? -0.601 : 0.601), a = o.F(p, k, 'vehDim');
    for (const [z0, z1] of [[-0.4, -0.12], [0.12, 0.4]]) rectX(a, x, z0, y0 + 0.024, z1, y0 + 0.118);
  }
  for (const k of ['-z', '+z']) {
    const z = k === '-z' ? -0.501 : 0.501, a = o.F(p, k, 'vehDim');
    for (const dx of [-0.42, 0, 0.42]) rectZ(a, z, cx + dx - 0.07, y0 + 0.024, cx + dx + 0.07, y0 + 0.118);
  }
  const b = o.box(cx - 0.57, y0 + 0.145, -0.48, cx + 0.57, y0 + 1.3, 0.48, 'veh', 'std');
  o.boxes[b].solid = true;
  for (const k of ['-x', '+x', '-z', '+z']) {
    const a = o.F(b, k, 'vehDim'), sx = k[0] === '-' ? -1 : 1;
    for (let y = y0 + 0.375; y < y0 + 1.28; y += 0.23) {
      if (k[1] === 'x') seg(a, cx + sx * 0.571, y, -0.48, cx + sx * 0.571, y, 0.48);
      else seg(a, cx - 0.57, y, sx * 0.481, cx + 0.57, y, sx * 0.481);
    }
    if (k[1] === 'x') seg(a, cx + sx * 0.571, y0 + 0.145, 0, cx + sx * 0.571, y0 + 1.3, 0);
    else for (const dx of [-0.19, 0.19]) seg(a, cx + dx, y0 + 0.145, sx * 0.481, cx + dx, y0 + 1.3, sx * 0.481);
  }
  const top = o.F(b, '+y', 'vehDim');
  seg(top, cx - 0.57, y0 + 1.301, 0, cx + 0.57, y0 + 1.301, 0);
  seg(top, cx, y0 + 1.301, -0.48, cx, y0 + 1.301, 0.48);
}

/* Counterbalance lift truck, about 2.5 t: drive wheels under the mast, steer
   wheels under the counterweight, LPG cylinder on the counterweight, a seated
   operator under the overhead guard, and a two-stage mast. The inner channels
   and the carriage are sections lifted at draw time (aux = carriage height). */
function buildForkliftTemplate(carrying) {
  const o = roadModel(0, 1.0);
  const body = roadSection(o, -0.45);
  body.wheelRadius = 0.45;
  axle(o, body, 0.42, 0.33, 0.56);
  axle(o, body, -1.18, 0.27, 0.47);
  const c = body.body;
  const front = [], rear = [];
  for (let k = 0; k <= 6; k++) { const t = (62 + k * 118 / 6) * Math.PI / 180; front.push([0.42 + 0.385 * Math.cos(t), 0.33 + 0.385 * Math.sin(t)]); }
  for (let k = 0; k <= 6; k++) { const t = k * Math.PI / 6; rear.push([-1.18 + 0.33 * Math.cos(t), 0.27 + 0.33 * Math.sin(t)]); }
  coachwork(c, [[-1.74, 0.34], [-1.78, 0.98], [-1.64, 1.22], [-1.1, 1.26], [-1.0, 1.08], [-0.25, 1.08], [-0.2, 0.74],
    [0.18, 0.74], [0.26, 1.2], [0.58, 1.14], ...front, [-0.86, 0.32], ...rear], 0.52);
  for (const s of SIDES) {
    const z = s * 0.522, n = [0, 0, s];
    wire(c, [[-1.7, 0.6, z], [-1.06, 0.62, z]], n, 0.35, 9);                                      // counterweight casting line
    wire(c, [[-0.98, 0.78, z], [-0.98, 1.06, z], [-0.3, 1.06, z]], n, 0.35, 10);                   // hood seam
  }
  // Counterweight face: tow pin, tail lamps.
  endPanel(c, REAR, -1.79, 0.55, 0.72, -0.12, 0.12, SHADE, 0.6, 9);
  for (const s of SIDES) endPanel(c, REAR, -1.785, 0.98, 1.08, s * 0.3, s * 0.42, TAIL, 0.55, 8);
  // Seat on the hood, LPG cylinder behind it.
  block(c, -0.82, 1.08, -0.24, -0.36, 1.2, 0.24, SHADE, 0.6);
  prismZ(c, [[-0.86, 1.18], [-0.95, 1.66], [-0.83, 1.68], [-0.74, 1.2]], -0.24, 0.24, SHADE, 0.6);
  prismZ(c, ring(12, 0.17, 1.47, -1.38), -0.38, 0.38, STEEL, 0.55);
  wire(c, [[-1.38, 1.3, -0.2], [-1.38, 1.64, -0.2]], null, 0.5, 10);
  block(c, -1.44, 1.47, 0.38, -1.32, 1.58, 0.46, SHADE, 0.55, 12);                              // valve
  // Steering column and wheel tilted toward the seat.
  wire(c, [[0.3, 1.18, 0], [0.13, 1.46, 0]], null, 0.6, 8);
  const sw = [];
  for (let k = 0; k <= 16; k++) { const t = k * Math.PI / 8; sw.push([0.1 + 0.16 * Math.sin(t) * 0.82, 1.5 + 0.16 * Math.sin(t) * 0.57, 0.16 * Math.cos(t)]); }
  wire(c, sw, null, 0.75, 7);
  // Operator: hard hat, vest, hands on the wheel.
  block(c, -0.72, 1.2, -0.19, -0.5, 1.74, 0.19, SHADE, 0.6, 5);
  for (const s of SIDES) wire(c, [[-0.5, 1.42, s * 0.19], [-0.5, 1.42, s * 0.05], [-0.72, 1.42, s * 0.05]], null, 0.8, 10, MARKER);
  cylY(c, -0.6, 0, 1.76, 1.94, 0.1, 8, SHADE, 0.55, 7, false);
  cylY(c, -0.6, 0, 1.94, 2.02, 0.135, 8, '#a8893f', 0.65, 7);
  for (const s of SIDES) {
    wire(c, [[-0.56, 1.7, s * 0.2], [-0.25, 1.48, s * 0.2], [0.06, 1.52, s * 0.14]], null, 0.6, 8);
    wire(c, [[-0.5, 1.24, s * 0.1], [-0.12, 1.3, s * 0.12], [0.0, 0.76, s * 0.12]], null, 0.5, 8);
  }
  // Overhead guard: raked front posts, rear posts, slatted canopy.
  for (const s of SIDES) {
    for (const dz of [0, 0.05]) wire(c, [[0.52, 1.16, s * (0.46 - dz)], [0.3, 2.12, s * (0.46 - dz)]], null, 0.7, dz ? 9 : 0);
    for (const dz of [0, 0.05]) wire(c, [[-1.08, 1.26, s * (0.48 - dz)], [-1.08, 2.12, s * (0.48 - dz)]], null, 0.7, dz ? 9 : 0);
  }
  wire(c, [[-1.12, 2.12, -0.5], [0.34, 2.12, -0.5], [0.34, 2.12, 0.5], [-1.12, 2.12, 0.5], [-1.12, 2.12, -0.5]], null, 0.75, 0);
  wire(c, [[-1.12, 2.08, -0.5], [0.34, 2.08, -0.5], [0.34, 2.08, 0.5], [-1.12, 2.08, 0.5], [-1.12, 2.08, -0.5]], null, 0.4, 10);
  for (let x = -0.9; x < 0.3; x += 0.24) wire(c, [[x, 2.12, -0.5], [x, 2.12, 0.5]], null, 0.45, 6);
  block(c, -1.06, 2.12, -0.08, -0.9, 2.24, 0.08, MARKER, 0.45, 6);                              // beacon

  /* mast: outer channels, crossheads, tilt and lift cylinders */
  const mast = roadSection(o, 0.8), m = mast.body;
  for (const s of SIDES) {
    block(m, 0.74, 0.12, s * 0.33 - 0.04, 0.86, 2.18, s * 0.33 + 0.04, STEEL, 0.66);
    for (const dz of [0, 0.04]) wire(mast.frame, [[0.48, 0.96, s * (0.42 - dz)], [0.74, 1.08, s * (0.42 - dz)]], null, 0.6, 7);
    for (const dz of [-0.03, 0.03]) wire(mast.frame, [[0.68, 0.22, s * 0.2 + dz], [0.68, 1.9, s * 0.2 + dz]], null, 0.5, 8);
  }
  block(m, 0.74, 2.1, -0.37, 0.86, 2.18, 0.37, STEEL, 0.66);
  block(m, 0.74, 0.52, -0.37, 0.86, 0.6, 0.37, SHADE, 0.55, 6);

  /* inner channels: rise half the carriage travel above free lift */
  const inner = roadSection(o, 0.9);
  inner.lift = h => Math.max(0, h - 0.3) * 0.5;
  for (const s of SIDES) block(inner.body, 0.86, 0.2, s * 0.27 - 0.035, 0.95, 2.3, s * 0.27 + 0.035, STEEL, 0.6);
  block(inner.body, 0.86, 2.22, -0.3, 0.95, 2.3, 0.3, STEEL, 0.6);

  /* carriage with the load backrest, then the forks (and load) ahead of it */
  const carriage = roadSection(o, 1.0), k = carriage.body;
  carriage.lift = h => h;
  block(k, 0.95, -0.06, -0.54, 1.03, 0.08, 0.54, STEEL, 0.66);
  block(k, 0.95, 0.38, -0.54, 1.03, 0.5, 0.54, STEEL, 0.66);
  const grid = [[1.0, 0.5, -0.54], [1.0, 1.32, -0.54], [1.0, 1.32, 0.54], [1.0, 0.5, 0.54]];
  wire(k, [...grid, grid[0]], null, 0.7, 0);
  for (let z = -0.36; z < 0.4; z += 0.18) wire(k, [[1.0, 0.5, z], [1.0, 1.32, z]], null, 0.5, 6);
  wire(k, [[1.0, 0.91, -0.54], [1.0, 0.91, 0.54]], null, 0.5, 6);
  for (const s of SIDES) block(k, 1.03, -0.05, s * 0.3 - 0.05, 1.08, 0.5, s * 0.3 + 0.05, SHADE, 0.66);
  const forks = roadSection(o, 1.6);
  forks.lift = h => h;
  for (const s of SIDES) {
    block(forks.frame, 1.08, -0.05, s * 0.3 - 0.05, 2.12, -0.005, s * 0.3 + 0.05, STEEL, 0.7);
    panel(forks.frame, [[2.12, -0.005, s * 0.3 - 0.05], [2.22, -0.03, s * 0.3 - 0.04], [2.22, -0.03, s * 0.3 + 0.04], [2.12, -0.005, s * 0.3 + 0.05]], TOP, 0.7, UP);
  }
  if (carrying) {
    const load = new Obj(1.58, 0.6, 0);
    palletLoad(load, 1.58, -0.08);
    forks.solid = load.done();
  }
  o.road.sort((a, b) => a.x - b.x);
  o.beacon = [-0.98, 2.24, 0];
  o.shadow(-1.78, -0.56, 0.9, 0.56);
  o.done();
  o.bounds.max[1] += 3.2;                       // the carriage and load rise with the mast
  o.radius += 3.2;
  return o;
}

const TPL = {
  pickup: buildPickupTemplate(),
  servicePickup: buildPickupTemplate(true),
  parkedTrailer: buildParkedTrailer(),
  truck: buildTruckTemplate('box'),
  truckChassis: buildTruckTemplate('chassis'),
  loco: buildRoadUnitTemplate(),
  switcher: buildSwitcherTemplate(),
  carLoaded: buildFlatcarTemplate(true),
  carEmpty: buildFlatcarTemplate(false),
  forklift: buildForkliftTemplate(false),
  forkliftLoaded: buildForkliftTemplate(true),
  yard: buildYardTruckTemplate(false),
  yardLoaded: buildYardTruckTemplate(true)
};


/* container carried by crane / sitting loose — local, centered, y0 = 0 */
const TPL_BOX = (() => {
  const o = new Obj(0, 1.3, 0);
  container(o, -6.1, 0, -1.28, 12.2, 2.6, 2.56, 2, 'veh', 'vehDim', 'std');
  return o.done();
})();

/* loose palletised load matching the forklift's — centred, y0 at the pallet base */
const TPL_CRATE = (() => {
  const o = new Obj(0, 0.65, 0);
  palletLoad(o, 0, 0);
  o.shadow(-0.6, -0.5, 0.6, 0.5);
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
function push(o, px, py, pz, yaw, roll, wr, f, redT, dBias, aux) {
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
  e.f = o.selfLit ? f : f * solidLight(wx, wz, d); e.redT = redT || 0; e.aux = aux || 0;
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
  const c = host.makeCanvas();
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
  for (const e of list) drawObj(e.o, e.px, e.py, e.pz, e.yaw, e.roll, e.wr, e.f, e.redT, e.aux);
}

/* ---------------------------------------------------------------- glow sprites & lighting */

function makeGlow(core, mid) {
  const c = host.makeCanvas();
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
  const c = host.makeCanvas();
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

/* Cold open (first visit of a session, see index.html): the yard's lights come on one
   by one, near masts first and on down the corridor, the crane floods last. Sodium
   lamps strike, flicker and warm up slowly; LEDs blink twice and hold. Any input, or
   the page dropping the cold-open class, brings every light up at once. */
const COLD_AT = !REDUCED && host.cold ? host.coldAt : 0;
let coldOn = !REDUCED && !!host.cold, coldS = 99;
function coldTick() {
  if (!coldOn) return;
  coldS = (performance.now() - COLD_AT) / 1000;
  if (coldS > 3.4 || host.coldDone()) { coldOn = false; coldS = 99; }
}
function power(L) {
  if (!coldOn) return 1;
  const jitter = ((L.x * 7.31 + L.z * 3.17) % 1 + 1) % 1;
  const at = L.flood ? 1.52 + jitter * .08 : .42 + Math.min(1, Math.max(0, (L.x + 50) / 320)) * .78 + jitter * .14;
  const s = coldS - at;
  if (s <= 0) return 0;
  if (L.warm || L.kind === 'sodium') {
    if (s < .26) return Math.sin(s * 95 + jitter * 4) > .15 ? .42 : .04;
    return Math.min(1, .3 + (s - .26) * .85);
  }
  if (s < .13) return s < .035 || (s > .075 && s < .105) ? 1 : .08;
  return 1;
}

const frameBeams = [];
function queueBeam(x, z, dir, len, i) {
  frameBeams.push({ x, z, dir, len, i });
}

/* ground-level light: static pools under the lamps + headlight beam wedges */
function drawLighting() {
  ctx.globalCompositeOperation = 'lighter';
  for (const p of lightPools) {
    const pw = power(p);
    if (!pw) continue;
    const c = projPoint(p.x, 0.02, p.z);
    if (!c) continue;
    const rx = Math.min(190, focal * p.r * (p.gain ? 1.25 : 1) / c[2]);
    if (rx < 3) continue;
    ctx.save();
    ctx.translate(c[0], c[1]);
    ctx.scale(1, 0.34);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    const rgb = POOL_RGB[p.warm ? 'warm' : 'cool'];
    g.addColorStop(0, `rgba(${rgb},${Math.min(0.32, (p.warm ? 0.13 : 0.10) * p.i * pw * (p.gain || 1))})`);
    g.addColorStop(0.45, `rgba(${rgb},${Math.min(0.14, (p.warm ? 0.05 : 0.04) * p.i * pw * (p.gain || 1))})`);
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
  ctx.globalCompositeOperation = 'source-over';
}

/* volumetric-ish cones under the mast lights, drawn over the scene */
function drawCones() {
  ctx.globalCompositeOperation = 'lighter';
  // Brief cool spill alongside moving headlights on the container walls.
  for (const b of frameBeams) {
    if (!REDUCED && b.i > .4 && b.x > -40 && b.x < 170) {
      const p = projPoint(b.x + b.dir * b.len * .56, 1.7, b.z + (b.z < -20 ? 4 : -4));
      if (!p || p[2] < 6) continue;
      const r = Math.min(155, focal * 7 / p[2]);
      ctx.globalAlpha = b.i * .23;
      ctx.drawImage(GLOW_WHITE, p[0] - r, p[1] - r * .42, 2*r, r*.84);
    }
  }
  frameBeams.length = 0;
  ctx.globalAlpha = 1;
  /* light spill: a soft additive wash around strong or warm sources, drawn over the
     solids so the crane bay and the sodium-lit walls take on their light */
  for (const p of lightPools) {
    if (!p.spill) continue;
    const pw = power(p);
    if (!pw) continue;
    const c = projPoint(p.x, p.spillY || 1.5, p.z);
    if (!c) continue;
    const rx = Math.min(240, focal * p.r * (p.warm ? 1.35 : 1.2) / c[2]);
    if (rx < 4) continue;
    ctx.save();
    ctx.translate(c[0], c[1]);
    ctx.scale(1, p.warm ? 0.5 : 0.38);
    const rgb = POOL_RGB[p.warm ? 'warm' : 'cool'];
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    const sk = p.spill * p.i * pw * (p.warm ? 1.5 : 1);
    g.addColorStop(0, `rgba(${rgb},${0.075 * sk})`);
    g.addColorStop(0.5, `rgba(${rgb},${0.028 * sk})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.globalAlpha = 1;
    ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
    ctx.restore();
  }
  for (const c of lightCones) {
    const pw = power(c);
    if (!pw) continue;
    const h = projPoint(c.x, c.y, c.z);
    const gl = projPoint(c.x - c.r * vCY, 0.02, c.z + c.r * vSY);
    const gr = projPoint(c.x + c.r * vCY, 0.02, c.z - c.r * vSY);
    if (!h || !gl || !gr) continue;
    const g = ctx.createLinearGradient(h[0], h[1], h[0], (gl[1] + gr[1]) / 2);
    const rgb = CONE_RGB[c.warm ? 'warm' : 'cool'];
    const ci = c.i * pw * (c.warm ? 2 : 1);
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
    const pw = power(g);
    if (!pw) continue;
    let i = g.i * pw;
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
        ctx.drawImage(GLOWS[g.kind], q[0] - sr * 0.75, q[1] - sr * 2.2, sr * 1.5, sr * (4.4 + .55 * Math.sin(t * 2.6 + g.x)));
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
// Car centres behind the road unit; couplers meet at the car pitch.
const trainCar = i => train.x - TPL.loco.front - CAR.coupler - i * CAR.pitch;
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
  this.wheel += this.v * dt;                      // metres rolled; each wheelset turns at its own radius
  if (trainCar(this.CARS - 1) > 470) this.gap = 18 + rng() * 30;
};
/* Head-end lamps face forward and the marker faces back. A sprite drawn over an
   opaque hood would shine through it, so each shows only from its own side. */
function locoGlows(t, x, z, f, lead) {
  if (CAM.x > x + t.lightsF[0][0] - 0.05) {
    for (const l of t.lightsF) queueGlow(x + l[0], l[1], z + l[2], l[4], l[3], l[5] * f * (lead ? 1 : 0.55), false, !!l[6]);
  }
  if (CAM.x < x + t.lightsR[0][0]) for (const l of t.lightsR) queueGlow(x + l[0], l[1], z + l[2], l[4], l[3], l[5] * f, true);
}
train.draw = function () {
  if (this.gap > 0) return;
  const f = fog(dist(this.x, 2, TRACK_MAIN));
  if (this.x > -240 && this.x < 480 && f > 0.02) {
    push(TPL.loco, this.x, 0, TRACK_MAIN, 0, 0, this.wheel / TPL.loco.r, f, 0);
    locoGlows(TPL.loco, this.x, TRACK_MAIN, f, true);
    queueBeam(this.x + TPL.loco.front, TRACK_MAIN, 1, 21, f);
  }
  for (let i = 0; i < this.CARS; i++) {
    const cx = trainCar(i);
    if (cx < -240 || cx > 480) continue;
    push(TPL.carLoaded, cx, 0, TRACK_MAIN, 0, 0, this.wheel / CAR.r, fog(dist(cx, 2, TRACK_MAIN)), 0);
  }
  /* end-of-train device on the last car's rear coupler */
  const lx = trainCar(this.CARS - 1) - CAR.coupler + 0.12;
  if (lx > -240) queueGlow(lx, 1.32, TRACK_MAIN, 0.2, 'red', 0.5 + 0.45 * Math.sin(perf * 6));
};

/* --- rail cuts: a switcher locomotive pulls each string of flatcars.
       The working consist indexes forward one car-length per load; once every
       car is loaded it departs up the corridor while a fresh string of
       empties, already waiting behind, pulls in and spots under the hook. --- */
const CAR_OFFS = [-2, -1, 0, 1, 2].map(k => k * CAR.pitch);
const LOAD_TOP = CAR.floor + 2.6;                          // top of a container on a car
const HEAD = CAR_OFFS[4];                                  // head car: first under the hook
const CUT_REAR = HEAD + CAR.coupler;                       // consist x to its rear coupler face
const LOCO_OFF = HEAD + CAR.coupler + TPL.switcher.front;  // switcher coupled ahead of the head car
const SPOT = CRANE.x - HEAD;
function mkConsist(x, working) {
  return {
    x, v: 0, wheel: 0, fade: working ? 1 : 0,
    state: working ? 'work' : 'approach',   // work|depart|idle|approach|spot
    target: x, delay: 0, pendingAdvance: false,
    cars: CAR_OFFS.map(off => ({ off, loaded: false, redT: 0 }))
  };
}
const rail = { list: [mkConsist(SPOT, true), mkConsist(-300, false)] };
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
function rollCut(c, dt) { c.x += c.v * dt; c.wheel += c.v * dt; }
rail.update = function (dt) {
  for (const c of this.list) {
    if (c.fade < 1 && c.state !== 'idle') c.fade = Math.min(1, c.fade + dt / 2.4);
    for (const car of c.cars) if (car.redT > 0) car.redT = Math.max(0, car.redT - dt / 2.2);
    if ((c.pendingAdvance || c.state === 'depart') && Math.abs(crane.troZ - TRACK_CUT) < 2.6 && crane.clearance() < LOAD_TOP + 0.6) continue;
    if (c.delay > 0) {
      c.delay -= dt;
      if (c.delay <= 0 && c.pendingAdvance) {
        c.target = c.x + CAR.pitch;
        c.pendingAdvance = false;
      }
      if (c.delay > 0) continue;
    }
    if (c.state === 'work') {
      const remain = c.target - c.x;
      if (remain > 0.02) {
        const vAllow = Math.sqrt(Math.max(0, 2 * 0.35 * remain));
        c.v = Math.min(1.6, vAllow, c.v + 0.3 * dt);
        rollCut(c, dt);
      } else c.v = 0;
    } else if (c.state === 'depart') {
      c.v = Math.min(6.5, c.v + 0.35 * dt);
      rollCut(c, dt);
      if (c.x > 460) { c.state = 'idle'; c.v = 0; }
    } else if (c.state === 'approach') {
      const blocker = this.list.find(o => o !== c &&
        (o.state === 'work' || o.state === 'spot' || (o.state === 'depart' && o.x - CUT_REAR < 128)));
      if (!blocker) { c.state = 'spot'; continue; }
      const holdX = Math.min(blocker.x - CUT_REAR - 6 - (LOCO_OFF + TPL.switcher.front + 0.5), SPOT);
      const remain = holdX - c.x;
      if (remain > 0.05) {
        const vAllow = Math.sqrt(Math.max(0, 2 * 0.3 * remain));
        c.v = Math.min(5.5, vAllow, c.v + 0.25 * dt);
        rollCut(c, dt);
      } else c.v = 0;
    } else if (c.state === 'spot') {
      const remain = SPOT - c.x;
      if (remain > 0.03) {
        const vAllow = Math.sqrt(Math.max(0, 2 * 0.3 * remain));
        c.v = Math.min(4.5, vAllow, c.v + 0.25 * dt);
        rollCut(c, dt);
      } else {
        c.v = 0; c.x = SPOT; c.target = c.x; c.state = 'work';
      }
    } else if (c.state === 'idle') {
      const other = this.list.find(o => o !== c);
      if (other && other.state === 'work') {
        c.x = -300 - rng() * 20;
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
      push(TPL.switcher, locoX, 0, TRACK_CUT, 0, 0, c.wheel / TPL.switcher.r, fL, 0);
      locoGlows(TPL.switcher, locoX, TRACK_CUT, fL, c.v > 0.2);
      if (c.v > 0.2) queueBeam(locoX + TPL.switcher.front, TRACK_CUT, 1, 19, fL);
    }
    for (const car of c.cars) {
      const cx = c.x + car.off;
      const f = fog(dist(cx, 2, TRACK_CUT)) * c.fade;
      if (f < 0.02) continue;
      // Keep load and chassis in one render object so the container also masks
      // the far sill on working cars, including immediately after a crane drop.
      push(car.loaded ? TPL.carLoaded : TPL.carEmpty, cx, 0, TRACK_CUT, 0, 0, c.wheel / CAR.r, f, car.redT);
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
    { op: 'hoist', L: CRANE.trolleyY - 0.36 - 2.6 - CAR.floor },   // container bottom lands on the car's pedestals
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
const HOVER_LOADED = CRANE.trolleyY - 0.36 - 2.6 - (TPL.switcher.bounds.max[1] + 0.7);
crane.spreaderBottom = function () { return CRANE.trolleyY - this.L * Math.cos(this.theta) - 0.36; };
crane.loadBottom = function () { return this.spreaderBottom() - 2.6; };
// Lowest point of whatever hangs from the hoist: the load, or the bare spreader.
crane.clearance = function () { return this.carrying ? this.loadBottom() : this.spreaderBottom(); };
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
    // A load held over the track waits high enough to clear a passing switcher.
    const target = waiting ? Math.min(this.L, this.carrying ? HOVER_LOADED : 8.0) : (step.L > 9 && unsettled ? Math.min(step.L - 0.65, this.L + 0.1) : step.L);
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
    // The load rides inside the model until the spreader takes it.
    push(t.loaded ? TPL.yardLoaded : TPL.yard, t.x, 0, PAD_Z, 0, 0, t.wheel, f, 0);
    if (CAM.x > t.x + TPL.yard.front) for (const l of TPL.yard.lightsF) queueGlow(t.x + l[0], l[1], PAD_Z + l[2], 0.22, 'white', 0.8 * f, false, true);
    if (CAM.x < t.x + TPL.yard.lightsR[0][0]) for (const l of TPL.yard.lightsR) queueGlow(t.x + l[0], l[1], PAD_Z + l[2], 0.18, 'red', 0.4 * f);
    const b = TPL.yard.beacon;
    queueGlow(t.x + b[0], b[1], PAD_Z + b[2], 0.16, 'amber',
      t.v > 0.2 ? 0.6 + 0.35 * Math.sin(perf * 8) : 0.3, true);
    if (t.v > 0.5) queueBeam(t.x + TPL.yard.front + 0.2, PAD_Z, 1, 16, f);
  }
};

/* --- Civil aircraft: original polygon models, in metres, local nose = +X.
   Narrowbody proportions reference Airbus A320 public dimensions (37.57 × 35.80 m).
   FAA position-light convention: port red, starboard green, aft white. --- */
function buildAircraft(regional) {
  const faces = [], detail = [];
  const length = regional ? 29.9 : 37.57, span = regional ? 27.8 : 35.8;
  const radius = regional ? 1.35 : 1.975, half = length / 2;
  const face = (points, material, closed) => faces.push({ points, material: material || 'skin', closed: !!closed });
  function body(stations, cy, cz, radial, material) {
    const rings = stations.map(([x, r, y]) => Array.from({length: radial}, (_, i) => {
      const a = i / radial * Math.PI * 2;
      return [x, cy + (y || 0) + Math.sin(a) * r, cz + Math.cos(a) * r];
    }));
    // Tube faces wind consistently, so the far side of a fuselage or nacelle is culled.
    for (let i = 1; i < rings.length; i++) for (let j = 0; j < radial; j++) {
      const k = (j + 1) % radial;
      face([rings[i - 1][j], rings[i][j], rings[i][k], rings[i - 1][k]], material, true);
    }
    return rings;
  }
  body([[-half, 0.08, 0.48], [-half + 2.3, radius * 0.42, 0.4], [-half + 6, radius * 0.88, 0.1],
    [-half + 9, radius, 0], [half - 5.8, radius, 0], [half - 3.2, radius * 0.83, -0.04],
    [half - 1.2, radius * 0.43, -0.25], [half, 0.05, -0.38]], 0, 0, 14);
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
    body([[-1.6, er * 0.65], [-0.7, er * 0.92], [1.65, er], [2.65, er * 0.88]], -2.05, ez, 12);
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
const AIR_FRONT = 1;   // screen winding of an outward-facing tube panel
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
    if (projected.length !== face.points.length) continue;
    if (face.closed) {
      let area = 0;
      for (let i = 0; i < projected.length; i++) {
        const a = projected[i], b = projected[(i + 1) % projected.length];
        area += a[0] * b[1] - b[0] * a[1];
      }
      if (area * AIR_FRONT <= 0) continue;
    }
    panels.push({face, projected, depth: depth / projected.length});
  }
  panels.sort((a, b) => b.depth - a.depth);
  const fade = Math.min(1, Math.max(0, (this.D * 1.5 - Math.abs(this.s)) / 150),
    Math.max(0, AIRCRAFT_HALF_PASS - Math.abs(this.s) / this.V));
  // Night-sky wireframe: dark skin lit faintly from above, light panel edges,
  // a crimson fin. The mesh lines carry the same blueprint language as the yard.
  const colors = { skin: [27, 40, 64], shadow: [16, 25, 43], glass: [9, 17, 31], tail: [78, 24, 42] };
  const edges = { skin: '#bcd0f4', shadow: '#a3b9e2', glass: '#c9dbff', tail: '#ff6b7d' };
  for (const panel of panels) {
    const v = panel.face.points;
    const uy = v[1][1] - v[0][1], uz = v[1][2] - v[0][2], ux = v[1][0] - v[0][0];
    const vx = v[2][0] - v[0][0], vy = v[2][1] - v[0][1], vz = v[2][2] - v[0][2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const shade = Math.abs(ny) / (Math.hypot(nx, ny, nz) || 1);
    ctx.beginPath(); panel.projected.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath();
    const m = panel.face.material, color = colors[m], illumination = 0.78 + shade * 0.5;
    ctx.fillStyle = `rgb(${color.map(c => Math.round(c * illumination)).join(',')})`;
    ctx.globalAlpha = fade; ctx.fill();
    ctx.strokeStyle = edges[m]; ctx.lineWidth = 0.6;
    ctx.globalAlpha = fade * (m === 'tail' ? 0.55 : m === 'glass' ? 0.5 : 0.3); ctx.stroke();
  }
  camLocal(_cl);
  ctx.beginPath();
  for (let i = 0; i < model.detail.length; i += 6) {
    const a = model.detail;
    if ((a[i + 2] + a[i + 5]) * _cl[2] >= 0) pathSegL(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], a[i + 5]);
  }
  ctx.strokeStyle = '#ffd9a8'; ctx.globalAlpha = fade * 0.55; ctx.lineWidth = 0.8; ctx.stroke();   // lit cabin windows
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
  // A light sprite drawn over an opaque trailer would shine through it.
  const viewX = (CAM.x - x)*dir;
  if (viewX > t.lightsF[0][0]) for (const l of t.lightsF) queueGlow(x + dir * l[0], l[1], rz + dir * l[2], 0.24, 'white', 0.8 * f, false, true);
  if (viewX > t.lightsM[0][0]) for (const l of t.lightsM) queueGlow(x + dir * l[0], l[1], rz + dir * l[2], 0.11, 'amber', 0.4 * f, true);
  if (viewX < t.lightsR[0][0]) for (const l of t.lightsR) queueGlow(x + dir * l[0], l[1], rz + dir * l[2], 0.2, 'red', (tr.braking ? 0.95 : 0.45) * f);
  if (viewX < t.lightsRM[0][0]) for (const l of t.lightsRM) queueGlow(x + dir * l[0], l[1], rz + dir * l[2], 0.12, 'red', 0.4 * f, true);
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
  // Mast, carriage and any load are sections of one model, raised to `lift`.
  push(this.carry ? TPL.forkliftLoaded : TPL.forklift, this.x, 0, this.z, yawq, 0, this.wheel, f, 0, 0, this.lift);
  const b = TPL.forklift.beacon;
  const cy = Math.cos(yawq), sy = Math.sin(yawq);
  queueGlow(this.x + b[0] * cy + b[2] * sy, b[1], this.z - b[0] * sy + b[2] * cy, 0.16, 'amber',
    this.v > 0.2 ? 0.6 + 0.35 * Math.sin(perf * 9) : 0.28, true);
};

/* ---------------------------------------------------------------- atmosphere: exhaust, river fog */

/* soft haze sprite in a given tint, shared by the exhaust puffs and the fog banks */
function makeHaze(rgb) {
  const c = host.makeCanvas();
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
      emitPuff(train.x + TPL.loco.stack[0], TPL.loco.stack[1], TRACK_MAIN, train.v, 0.55);
    }
  }
  for (let i = 0; i < rail.list.length; i++) {
    const c = rail.list[i];
    if (c.state === 'idle' || c.fade < 0.3) continue;
    const moving = c.v > 0.05;
    exhaust.tCut[i] -= dt;
    if (exhaust.tCut[i] <= 0) {
      exhaust.tCut[i] = moving ? 0.22 + rng() * 0.08 : 0.9 + rng() * 0.4;
      emitPuff(c.x + LOCO_OFF + TPL.switcher.stack[0], TPL.switcher.stack[1], TRACK_CUT, c.v, moving ? 0.9 : 0.35);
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
  ctx.fillRect(0, 0, W + 1, Math.ceil(hy) + 1);
  const gnd = ctx.createLinearGradient(0, hy, 0, H);
  gnd.addColorStop(0, '#0a1531');
  gnd.addColorStop(0.28, '#070f25');
  gnd.addColorStop(1, '#04091a');
  ctx.fillStyle = gnd;
  ctx.fillRect(0, hy, W + 1, H - hy + 1);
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

/* soft haze straddling the horizon: fades the far plain and the foot of the far shore together */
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
   the paved grid into the far shore so the ground recedes instead of ending in a line.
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

// Thin steam above the two existing roof vents, drifting with the river wind.
function drawSteam(t) {
  if (economical) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const z of [41,85]) {
    for (let i=0; i<10; i++) {
      const a = (t * .087 + i * .1 + z * .17) % 1;
      const p = projPoint(137 + 11*a, 11.6 + a*13, z + 9*a*a + Math.sin(i + t*.35)*a);
      if (!p) continue;
      const r = (2 + a*7) * focal / p[2];
      ctx.globalAlpha = .065 * Math.sin(Math.PI * a);
      ctx.drawImage(FOG_SPR, p[0]-r*1.45, p[1]-r, r*2.9, r*2);
    }
  }
  ctx.restore();
}

// Drizzle is visible mostly in the work lights. Use an independent sequence
// so the weather never changes the motion of the original yard simulation.
const rainRandom = mulberry32(1958);
const drops = Array.from({length: 330}, () => [rainRandom(), rainRandom(), rainRandom()]);
function drawRain(t) {
  if (REDUCED || economical) return;
  const strength = ease(unit((Math.sin(t*.154+.35) + .05) * 1.5));
  if (strength < .015) return;
  const light = projPoint(26, 11, 9);
  if (!light) return;
  const count = view.compact ? 125 : 330;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineWidth = .8;
  ctx.strokeStyle = '#b7d0ff';
  for (let i=0; i<count; i++) {
    const [px,py,k] = drops[i];
    const y = (py + t*(.38 + k*.44)) % 1;
    const x = (px + y*.08 + t*.013) % 1;
    const dx = (x*W - light[0]) / H, dy = y - light[1]/H;
    const a = .027 + .24 * Math.exp(-18*(dx*dx + dy*dy));
    ctx.globalAlpha = a*strength*(.4 + k*.6);
    const len = (2+k*8)*(view.compact ? .68 : 1);
    ctx.beginPath();
    ctx.moveTo(x*W, y*H);
    ctx.lineTo(x*W+len*.17, y*H+len);
    ctx.stroke();
  }
  ctx.restore();
}

// Pick out the two rail edges as the shot hands off to the statistics grid.
function drawTrackLight() {
  const q = ease(unit((view.u - .58) / .42));
  if (!q) return;
  ctx.save();
  const g = ctx.createLinearGradient(0,H*.44,0,H);
  g.addColorStop(0,'rgba(239,42,72,0)');
  g.addColorStop(.63,'rgba(239,42,72,.5)');
  g.addColorStop(1,'rgba(255,119,141,.92)');
  ctx.globalAlpha = q;
  ctx.strokeStyle = g;
  ctx.shadowColor = '#ef2a48';
  ctx.shadowBlur = 9;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (const z of [TRACK_MAIN-.86,TRACK_MAIN+.86]) pathSeg(-8,.16,z,180,.16,z);
  ctx.stroke();
  ctx.restore();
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
  coldTick();
  dolly(t);
  computeView(t);
  drawBackground();
  drawSky(t);
  drawShore(shore);
  drawHorizonHaze();
  aircraft.draw();
  drawGround();
  drawGroundHaze();
  drawRiver(t);
  drawBridge(t);
  drawSteam(t);

  /* collect this frame's solids */
  frameN = 0;
  for (const s of statics) if (!s.o.behindBridge) push(s.o, s.px, s.py, s.pz, s.yaw, 0, null, s.f, 0);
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
  drawTrackLight();
  drawFrame(list);
  drawCones();
  drawGlows(t);
  drawRain(t);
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
  updateTow(dt);

  par.yaw += (par.tYaw - par.yaw) * Math.min(1, dt * 2.5);
  par.pitch += (par.tPitch - par.pitch) * Math.min(1, dt * 2.5);
}

const STEP = 1 / 120;
let accumulator = 0, simulationTime = 0, raf = 0, visible = true, paused = REDUCED;
function canAnimate() { return !paused && visible; }
function syncPlayback() {
  if (canAnimate() && !raf) { last = 0; raf = host.raf(frameLoop); }
  else if (!canAnimate() && raf) { host.caf(raf); raf = 0; last = 0; }
}
let lastPaint = -100;
function frameLoop(ms) {
  raf = 0;
  if (!canAnimate()) return;
  // Cap work on smaller or low-power devices without slowing the simulation.
  const cadence = economical ? 40 : view.compact ? 33.3 : 16.5;
  if (!DEBUG && ms - lastPaint < cadence - 1) {
    raf = host.raf(frameLoop);
    return;
  }
  lastPaint = ms;
  const now = ms / 1000;
  view.u += (view.target - view.u) * (last ? 1 - Math.exp(-11 * Math.min(.1, now - last)) : 1);
  if (Math.abs(view.target - view.u) < .0001) view.u = view.target;
  // Fixed substeps make springs, stopping distances and turns independent of display Hz.
  accumulator += Math.min(0.1, last ? now - last : STEP);
  last = now;
  while (accumulator >= STEP) {
    tick(STEP); simulationTime += STEP; accumulator -= STEP;
  }
  frames++; render(simulationTime);
  raf = host.raf(frameLoop);
}

/* ---------------------------------------------------------------- sizing */

// w, h: the hero in CSS pixels; dpr: raster scale; q: scroll position through the approach (0–1)
let lastSize = [1, 1, 1, 0];
function resize(w, h, dpr, q) {
  lastSize = [w, h, dpr, q];
  DPR = dpr;
  W = w;
  H = h;
  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  halfW = W / 2;
  const portrait = view.compact = W <= 980 || W/H < .85;
  view.target = view.u = REDUCED ? 0 : q;
  halfH = portrait ? H * 0.745 : H * 0.55;
  focal = (H / 2) / Math.tan((CAM.fov + (portrait ? 8 * Math.PI / 180 : 0)) / 2);
  viewYawOff = portrait ? -0.24 : 0;
  render(simulationTime);
}
buildWorld();

/* what the page (or the worker wrapper) can ask of the scene */
const api = {
  resize,
  scroll(q) { view.target = REDUCED ? 0 : q; },
  pointer(yaw, pitch) { if (REDUCED || paused) return; par.tYaw = yaw; par.tPitch = pitch; },
  play(on) { visible = on; syncPlayback(); },
  reduced(on, w, h, dpr, q) {
    REDUCED = on; paused = on;
    par.yaw = par.pitch = par.tYaw = par.tPitch = 0;
    resize(w, h, dpr, q); syncPlayback();
  }
};

/* ---------------------------------------------------------------- debug */

if (typeof window !== 'undefined') window.TUNE = {
  CAM,
  set(patch) { Object.assign(CAM, patch); focal = (H / 2) / Math.tan(CAM.fov / 2); },
  get() {
    return { x: CAM.x, y: CAM.y, z: CAM.z, yaw: +(CAM.yaw * 180 / Math.PI).toFixed(2),
      pitch: +(CAM.pitch * 180 / Math.PI).toFixed(2), fov: +(CAM.fov * 180 / Math.PI).toFixed(1) };
  },
  stats() { return { objects: frameN, statics: statics.length, frameMs: +lastFrameMs.toFixed(2), dpr: DPR, frames, reduced: REDUCED, paused, running: !!raf, simulationTime, size: [W, H] }; },
  resize() { resize(...lastSize); },
  render() { render(perf); },
  crane, rail, delivery, forklift, train, trucks, trucks2, trucks3, gate, aircraft, puffs, fogBanks,
  river: RIVER, bridge: BR_VIEW, tow,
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

return api;
}

/* ---------------------------------------------------------------- worker side */

// Runs inside the worker: builds the scene on the transferred canvas and relays the page's calls.
function yardWorker() {
  const raf = typeof requestAnimationFrame === 'function'
    ? f => requestAnimationFrame(f)
    : f => setTimeout(() => f(performance.now()), 16);
  const caf = typeof cancelAnimationFrame === 'function' ? id => cancelAnimationFrame(id) : id => clearTimeout(id);
  let scene = null, coldDone = false;
  self.onmessage = e => {
    const m = e.data;
    if (m.t === 'init') {
      const c = m.config;
      try {
        scene = yardScene({
          canvas: m.canvas, makeCanvas: () => new OffscreenCanvas(1, 1), raf, caf,
          economical: c.economical, reduced: c.reduced, debug: false, search: c.search,
          cold: c.cold, coldAt: c.coldAt - performance.timeOrigin, coldDone: () => coldDone
        });
        if (scene) { scene.resize(...m.size); scene.play(m.play); }
      } catch (err) { scene = null; }
      self.postMessage({ t: scene ? 'ready' : 'fail' });
      return;
    }
    if (m.t === 'coldEnd') coldDone = true;
    else if (scene && scene[m.t]) scene[m.t](...m.a);
  };
}

/* ---------------------------------------------------------------- page side */

let canvas = document.getElementById('scene');
if (!canvas) return;
const hero = canvas.parentElement;
const journey = document.getElementById('approach');
const storyActions = hero.querySelector('.hero__actions');
const storyFoot = hero.querySelector('.hero__foot');
const root = document.documentElement;
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const unit = x => Math.max(0, Math.min(1, x));
const ease = q => q*q*(3-2*q);
const debug = /[?&]debug/.test(location.search);
const economical = (navigator.hardwareConcurrency || 8) <= 4 || !!(navigator.connection && navigator.connection.saveData);
let reduced = motionQuery.matches;
const cold = !reduced && root.classList.contains('cold-open');
const coldAt = performance.now();
const coldOver = () => hero.classList.contains('skip-intro') || !root.classList.contains('cold-open');
const pixelRatio = () => Math.min(economical ? 1 : 1.5, window.devicePixelRatio || 1);

let W = 0, H = 0, reach = 0, q = 0, heroLeft = 0, heroTop = 0, inView = true;
const playing = () => inView && !document.hidden;

function onPage(el) {
  const s = yardScene({
    canvas: el, makeCanvas: () => document.createElement('canvas'),
    raf: f => requestAnimationFrame(f), caf: id => cancelAnimationFrame(id),
    economical, reduced, debug, search: location.search,
    cold, coldAt, coldDone: coldOver
  });
  return s && { call: (name, ...a) => { if (s[name]) s[name](...a); } };
}

function inWorker() {
  if (debug || typeof canvas.transferControlToOffscreen !== 'function' ||
      typeof OffscreenCanvas !== 'function' || typeof Worker !== 'function') return null;
  let worker;
  try {
    if (!new OffscreenCanvas(1, 1).getContext('2d')) return null;
    const src = yardScene.toString() + '\n;(' + yardWorker.toString() + ')();';
    worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  } catch (err) { return null; }
  const off = canvas.transferControlToOffscreen();
  canvas.classList.add('is-pending');
  worker.postMessage({
    t: 'init', canvas: off, size: [W, H, pixelRatio(), q], play: playing(),
    config: { economical, reduced, search: location.search, cold, coldAt: performance.timeOrigin + coldAt }
  }, [off]);
  // If the worker can't run the scene, draw it on the page after all, on a fresh canvas.
  let failed = false;
  const fail = () => {
    if (failed) return;
    failed = true;
    worker.terminate();
    const fresh = canvas.cloneNode(false);
    fresh.classList.remove('is-pending');
    canvas.replaceWith(fresh);
    canvas = fresh;
    scene = onPage(fresh);
    if (scene) { scene.call('resize', W, H, pixelRatio(), q); scene.call('play', playing()); }
  };
  worker.addEventListener('message', e => {
    if (e.data.t === 'ready') canvas.classList.remove('is-pending');
    else if (e.data.t === 'fail') fail();
  });
  worker.addEventListener('error', e => { e.preventDefault(); fail(); });
  return { call: (name, ...a) => { if (!failed) worker.postMessage({ t: name, a }); }, worker: true };
}

// How far through the approach the page has scrolled; the headline fades and lifts with it.
function measure() {
  W = hero.clientWidth;
  H = hero.clientHeight;
  reach = Math.max(0, journey.offsetHeight - H);
}
const progress = top => reduced || !reach ? 0 : unit(-top / reach);
let inert = false;
function apply(v) {
  if (v === q) return false;
  q = v;
  const fade = ease(unit((q - .16) / .60));
  hero.style.setProperty('--fade', (1 - fade).toFixed(4));
  hero.style.setProperty('--rise', (-64 * fade).toFixed(2) + 'px');
  hero.style.setProperty('--blend', ease(unit((q - .58) / .42)).toFixed(3));
  if ((fade > .96) !== inert) storyActions.inert = storyFoot.inert = inert = fade > .96;
  return true;
}

journey.classList.add('live');
measure();
apply(progress(journey.getBoundingClientRect().top));
let scene = inWorker();
if (!scene) {
  scene = onPage(canvas);
  if (!scene) return;
  scene.call('resize', W, H, pixelRatio(), q);
}

// Scroll: read in the frame's measure phase, write in its mutate phase (js/frame.js).
let journeyTop = 0;
const frame = window.CIU_FRAME;
const follower = {
  measure() {
    journeyTop = journey.getBoundingClientRect().top;
    const r = hero.getBoundingClientRect();
    heroLeft = r.left; heroTop = r.top;
  },
  mutate() { if (apply(progress(journeyTop))) scene.call('scroll', q); }
};
if (frame) frame.follow(follower);
else window.addEventListener('scroll', () => { follower.measure(); follower.mutate(); }, { passive: true });

let sized = '';
new ResizeObserver(() => {
  measure();
  apply(progress(journey.getBoundingClientRect().top));
  const key = [W, H, pixelRatio(), reach].join();
  if (key === sized) return;
  sized = key;
  scene.call('resize', W, H, pixelRatio(), q);
}).observe(journey);

new IntersectionObserver(entries => { inView = entries[0].isIntersecting; scene.call('play', playing()); }, { threshold: 0 }).observe(hero);
document.addEventListener('visibilitychange', () => scene.call('play', playing()));
motionQuery.addEventListener('change', () => {
  reduced = motionQuery.matches;
  measure();
  apply(progress(journey.getBoundingClientRect().top));
  scene.call('reduced', reduced, W, H, pixelRatio(), q);
});

// pointer parallax (mouse only)
hero.addEventListener('pointermove', e => {
  if (reduced || e.pointerType !== 'mouse' || !W || !H) return;
  scene.call('pointer', ((e.clientX - heroLeft) / W - 0.5) * 0.018, ((e.clientY - heroTop) / H - 0.5) * 0.009);
}, { passive: true });
hero.addEventListener('pointerleave', () => scene.call('pointer', 0, 0));

// the cold open ends early on any input; a worker can't see the page, so tell it
if (cold && scene.worker) {
  const mo = new MutationObserver(() => { if (coldOver()) { mo.disconnect(); scene.call('coldEnd'); } });
  mo.observe(hero, { attributes: true, attributeFilter: ['class'] });
  mo.observe(root, { attributes: true, attributeFilter: ['class'] });
}
scene.call('play', playing());
})();
