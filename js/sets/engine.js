/* CIU — the modelling kit for the Industries plates.
   Everything on those plates is built here, in metres, from js/sets/. There are no
   libraries, models or image files. Each solid keeps two things: its faces, which hide
   what is behind them, and its edges, which are what gets drawn.

   What is in the file, in order
     1. maths   vectors and column-major 4x4 matrices
     2. Geo     boxes, cylinders, lathes, prisms, lofts, tubes, and their drawing lines
   People are in people.js, the drawing itself is in render.js.
   Exposes window.CIU_SETS. */
(() => {
  'use strict';

  /* ------------------------------------------------------------------ 1. maths */
  const V = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
    mad: (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
    mix: (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: a => Math.hypot(a[0], a[1], a[2]),
    unit: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  };
  const M = {
    id: () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
    mul(a, b) {
      const o = new Float32Array(16);
      for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      return o;
    },
    chain: (...m) => m.reduce((a, b) => M.mul(a, b)),
    move: (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]),
    scale: (x, y = x, z = x) => new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]),
    rx(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); },
    ry(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); },
    rz(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); },
    /* a frame from an origin and three axes */
    frame: (o, x, y, z) => new Float32Array([x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, o[0], o[1], o[2], 1]),
    pt: (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]],
    dir: (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2], m[1] * p[0] + m[5] * p[1] + m[9] * p[2], m[2] * p[0] + m[6] * p[1] + m[10] * p[2]],
    look(eye, at, up = [0, 1, 0]) {
      const z = V.unit(V.sub(eye, at)), x = V.unit(V.cross(up, z)), y = V.cross(z, x);
      return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, eye), -V.dot(y, eye), -V.dot(z, eye), 1]);
    },
    persp(fovy, asp, n, f) {
      const t = 1 / Math.tan(fovy / 2);
      return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]);
    },
    ortho(w, h, n, f) { return new Float32Array([1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, 2 / (n - f), 0, 0, 0, (f + n) / (n - f), 1]); },
    inv(m) {
      const o = new Float32Array(16), [a, b, c, d, e, f, g, h, i, j, k, l, p, q, r, s] = m;
      const A = a * f - b * e, B = a * g - c * e, C = a * h - d * e, D = b * g - c * f, E = b * h - d * f, F = c * h - d * g;
      const G = i * q - j * p, H = i * r - k * p, I = i * s - l * p, J = j * r - k * q, K = j * s - l * q, L = k * s - l * r;
      const t = 1 / (A * L - B * K + C * J + D * I - E * H + F * G);
      o[0] = (f * L - g * K + h * J) * t; o[1] = (c * K - b * L - d * J) * t; o[2] = (q * F - r * E + s * D) * t; o[3] = (k * E - j * F - l * D) * t;
      o[4] = (g * I - e * L - h * H) * t; o[5] = (a * L - c * I + d * H) * t; o[6] = (r * C - p * F - s * B) * t; o[7] = (i * F - k * C + l * B) * t;
      o[8] = (e * K - f * I + h * G) * t; o[9] = (b * I - a * K - d * G) * t; o[10] = (p * E - q * C + s * A) * t; o[11] = (j * C - i * E - l * A) * t;
      o[12] = (f * H - e * J - g * G) * t; o[13] = (a * J - b * H + c * G) * t; o[14] = (q * B - p * D - r * A) * t; o[15] = (i * D - j * B + k * A) * t;
      return o;
    }
  };
  const TAU = Math.PI * 2;
  const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };   // also runs downhill when a > b
  const lerp = (a, b, k) => a + (b - a) * k;
  const fract = v => v - Math.floor(v);
  const hash = n => fract(Math.sin(n * 127.1 + 11.7) * 43758.5453);
  const rgb = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  /* sRGB hex to linear light */
  const lin = hex => rgb(hex).map(v => Math.pow(v / 255, 2.2));

  /* -------------------------------------------------------------------- 2. Geo */
  const LINE = 8;      // numbers per line in Geo.ln: two ends, colour, then glow, weight and radius
  const STRIDE = 40;   // pos 12, normal 4, colour+glow 4, rough/metal/pattern/extra 4, pattern coords 12, bones 4
  class Geo {
    constructor() {
      this.n = 0; this.cap = 2048;
      this.buf = new ArrayBuffer(this.cap * STRIDE);
      this.f = new Float32Array(this.buf); this.u = new Uint8Array(this.buf); this.s = new Int8Array(this.buf);
      this.ix = []; this.ln = []; this.stack = []; this.M = M.id(); this.seed = 0; this.lines = true; this.lw = 1;
      this.mat('#8090a4');
    }
    grow(k) {
      if (this.n + k <= this.cap) return;
      while (this.n + k > this.cap) this.cap *= 2;
      const b = new ArrayBuffer(this.cap * STRIDE); new Uint8Array(b).set(this.u);
      this.buf = b; this.f = new Float32Array(b); this.u = new Uint8Array(b); this.s = new Int8Array(b);
    }
    /* surface: colour, roughness, metalness, pattern, pattern extra, glow */
    mat(hex, ro = .6, me = 0, pat = 0, x = 0, glow = 0) {
      this.c = rgb(hex); this.ro = ro * 255 | 0; this.me = me * 255 | 0; this.pat = pat; this.x = x * 255 | 0; this.gl = clamp(glow) * 255 | 0;
      return this;
    }
    push(m) { this.stack.push(this.M); this.M = M.mul(this.M, m); return this; }
    pop() { this.M = this.stack.pop(); return this; }
    with(m, fn) { this.push(m); fn(this); this.pop(); return this; }
    vert(p, n, uv = p) {
      this.grow(1); if (this.whole) uv = M.pt(this.M, p);          // pattern runs across the whole object, not each part
      const m = this.M, o = this.n * STRIDE, q = o >> 2, f = this.f, u = this.u, s = this.s;
      f[q] = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12];
      f[q + 1] = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
      f[q + 2] = m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14];
      // normals by the cofactor matrix, so uneven scaling stays correct
      const nx = (m[5] * m[10] - m[6] * m[9]) * n[0] + (m[6] * m[8] - m[4] * m[10]) * n[1] + (m[4] * m[9] - m[5] * m[8]) * n[2];
      const ny = (m[2] * m[9] - m[1] * m[10]) * n[0] + (m[0] * m[10] - m[2] * m[8]) * n[1] + (m[1] * m[8] - m[0] * m[9]) * n[2];
      const nz = (m[1] * m[6] - m[2] * m[5]) * n[0] + (m[2] * m[4] - m[0] * m[6]) * n[1] + (m[0] * m[5] - m[1] * m[4]) * n[2];
      const l = 127 / (Math.hypot(nx, ny, nz) || 1);
      s[o + 12] = nx * l; s[o + 13] = ny * l; s[o + 14] = nz * l; s[o + 15] = 0;
      u[o + 16] = this.c[0]; u[o + 17] = this.c[1]; u[o + 18] = this.c[2]; u[o + 19] = this.gl;
      u[o + 20] = this.ro; u[o + 21] = this.me; u[o + 22] = this.pat; u[o + 23] = this.x;
      f[q + 6] = uv[0] + this.seed; f[q + 7] = uv[1]; f[q + 8] = uv[2];
      return this.n++;
    }
    tri(a, b, c) { this.ix.push(a, b, c); }
    quad(a, b, c, d) { this.ix.push(a, b, c, a, c, d); }
    /* A drawing line in the current colour. w is its weight; rad, for thin rods, is the
       radius: the line stands in for the rod once the rod itself is too fine to outline. */
    edge(a, b, w = 1, rad = 0) {
      if (!this.lines) return; const p = M.pt(this.M, a), q = M.pt(this.M, b);
      this.ln.push(p[0], p[1], p[2], q[0], q[1], q[2], this.c[0] | this.c[1] << 8 | this.c[2] << 16, this.gl | Math.min(255, w * this.lw * 100 | 0) << 8 | Math.min(255, rad * 4000 | 0) << 16);
    }
    /* Chamfered box: 24 vertices; the bevel strips interpolate between face normals,
       so every edge catches light like a real rolled or cut edge. */
    box(cx, cy, cz, w, h, d, b = .012) {
      const X = w / 2, Y = h / 2, Z = d / 2;
      if (this.low) {                                       // six plain faces, for things far from the lens
        for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
          const n = [0, 0, 0], H = [X, Y, Z], p = (a + 1) % 3, q = (a + 2) % 3; n[a] = s;
          const c = (u, v) => { const r = [cx, cy, cz]; r[a] += s * H[a]; r[p] += u * H[p]; r[q] += v * H[q]; return this.vert(r, n); };
          this.quad(c(-1, -1), c(1, -1), c(1, 1), c(-1, 1));
        }
        if (this.trace) for (let a = 0; a < 3; a++) { const p = (a + 1) % 3, q = (a + 2) % 3, H = [X, Y, Z]; for (const u of [-1, 1]) for (const v of [-1, 1]) { const r = [cx, cy, cz], t = [cx, cy, cz]; r[p] += u * H[p]; t[p] = r[p]; r[q] += v * H[q]; t[q] = r[q]; r[a] -= H[a]; t[a] += H[a]; this.edge(r, t); } }
        return this;
      }
      b = Math.min(b, X * .9, Y * .9, Z * .9);
      const id = [], c = [cx, cy, cz], half = [X, Y, Z];
      for (let k = 0; k < 8; k++) {
        const s = [k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1];
        for (let a = 0; a < 3; a++) {
          const p = [0, 1, 2].map(i => c[i] + s[i] * (half[i] - (i === a ? 0 : b))), n = [0, 0, 0]; n[a] = s[a];
          id.push(this.vert(p, n));
        }
      }
      const v = (k, a) => id[k * 3 + a], dim = [w, h, d], thin = dim.findIndex((q, i) => q < .013 && dim.every((r, j) => j === i || r > q * 5));
      if (thin >= 0) { const p = (thin + 1) % 3, q = (thin + 2) % 3, at = (a, b) => { const r = [cx, cy, cz]; r[p] += a * half[p]; r[q] += b * half[q]; return r; }; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this.edge(at(a, b), at(-b, a)); }
      for (let a = 0; a < 3; a++) {
        const i = 1 << a, j = 1 << ((a + 1) % 3), k = 1 << ((a + 2) % 3);
        for (const s of [0, i]) this.quad(v(s, a), v(s | j, a), v(s | j | k, a), v(s | k, a));          // faces
        for (const s of [0, j, k, j | k]) {                                                            // edge strips along axis a
          const p = (a + 1) % 3, q = (a + 2) % 3;
          this.quad(v(s, p), v(s | i, p), v(s | i, q), v(s, q));
          const e = o => [0, 1, 2].map(t => c[t] + ((o >> t) & 1 ? 1 : -1) * half[t]);
          if (thin < 0) this.edge(e(s), e(s | i));
        }
      }
      for (let k = 0; k < 8; k++) this.tri(v(k, 0), v(k, 1), v(k, 2));
      return this;
    }
    slab(x0, y0, z0, x1, y1, z1, b) { return this.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), b); }
    /* a box running from one point to another */
    bar(a, b, w, h = w, bev = .008, up = [0, 1, 0]) {
      const d = V.sub(b, a), L = V.len(d), y = V.unit(d);
      if (Math.abs(V.dot(y, up)) > .98) up = [0, 0, 1];
      const x = V.unit(V.cross(up, y)), z = V.cross(x, y);
      return this.with(M.frame(V.mix(a, b, .5), x, y, z), () => this.box(0, 0, 0, w, L, h, bev));
    }
    /* Cylinder or cone from a base point along an axis, with a small chamfer. */
    cyl(x, y, z, r0, r1, h, ax = 'y', seg = 20, caps = true) {
      const m = ax === 'x' ? M.mul(M.move(x, y, z), M.rz(-Math.PI / 2)) : ax === 'z' ? M.mul(M.move(x, y, z), M.rx(Math.PI / 2)) : M.move(x, y, z);
      const b = Math.min(.012, h * .2, Math.max(r0, r1) * .2), sl = (r0 - r1) / h;
      return this.with(m, () => {
        const rows = [];
        const ring = (r, yy, ny, rad = 1) => { const a = []; for (let i = 0; i <= seg; i++) { const t = i / seg * TAU, c = Math.cos(t), s = Math.sin(t); a.push(this.vert([c * r, yy, s * r], V.unit([c * rad, ny, s * rad]))); } rows.push(a); };
        if (caps && r0 > b) { ring(0, 0, -1, 0); ring(r0 - b, 0, -1, 0); }
        ring(r0, caps ? b : 0, sl); ring(r1, caps ? h - b : h, sl);
        if (caps && r1 > b) { ring(r1 - b, h, 1, 0); ring(0, h, 1, 0); }
        for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < seg; i++) this.quad(rows[k][i], rows[k][i + 1], rows[k + 1][i + 1], rows[k + 1][i]);
        if (this.lines) for (const [r, yy] of [[r0, 0], [r1, h]]) if (r > .012) for (let i = 0; i < seg; i++) {
          const t = i / seg * TAU, u = (i + 1) / seg * TAU;
          this.edge([Math.cos(t) * r, yy, Math.sin(t) * r], [Math.cos(u) * r, yy, Math.sin(u) * r]);
        }
        if (Math.max(r0, r1) < .062) this.edge([0, 0, 0], [0, h, 0], 1, Math.max(r0, r1));
      });
    }
    rod(a, b, r, seg = 8, r1 = r) {
      const d = V.sub(b, a), L = V.len(d), y = V.unit(d), up = Math.abs(y[1]) > .98 ? [0, 0, 1] : [0, 1, 0];
      const x = V.unit(V.cross(up, y)), z = V.cross(x, y);
      return this.with(M.frame(a, x, y, z), () => this.cyl(0, 0, 0, r, r1, L, 'y', seg, r > .015));
    }
    sph(x, y, z, rx, ry = rx, rz = rx, seg = 16) {
      const st = Math.max(5, seg * .6 | 0), id = [];
      for (let j = 0; j <= st; j++) for (let i = 0; i <= seg; i++) {
        const a = j / st * Math.PI, t = i / seg * TAU, d = [Math.sin(a) * Math.cos(t), Math.cos(a), Math.sin(a) * Math.sin(t)];
        id.push(this.vert([x + d[0] * rx, y + d[1] * ry, z + d[2] * rz], V.unit([d[0] / rx, d[1] / ry, d[2] / rz])));
      }
      for (let j = 0; j < st; j++) for (let i = 0; i < seg; i++) { const k = j * (seg + 1) + i; this.quad(id[k], id[k + 1], id[k + seg + 2], id[k + seg + 1]); }
      return this;
    }
    /* Any polygon mesh. Normals are smoothed across edges flatter than `crease`
       degrees; sharper edges stay hard and are kept as drawing lines. */
    mesh(P, F, crease = 38) {
      const cs = Math.cos(crease * Math.PI / 180), fn = [], at = P.map(() => []);
      F.forEach((f, i) => {
        let n = [0, 0, 0];
        for (let k = 0; k < f.length; k++) { const a = P[f[k]], b = P[f[(k + 1) % f.length]]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); }
        fn[i] = { u: V.unit(n), n };
        for (const v of f) at[v].push(i);
      });
      const edges = new Map();
      F.forEach((f, i) => {
        const id = f.map(v => {
          let n = [0, 0, 0];
          for (const j of at[v]) if (V.dot(fn[j].u, fn[i].u) > cs) n = V.add(n, fn[j].n);
          return this.vert(P[v], V.unit(n));
        });
        if (f.length <= 4) for (let k = 1; k < f.length - 1; k++) this.tri(id[0], id[k], id[k + 1]);
        else for (const [a, b, c] of ears(f.map(v => P[v]), fn[i].u)) this.tri(id[a], id[b], id[c]);
        if (this.lines) for (let k = 0; k < f.length; k++) {
          const a = f[k], b = f[(k + 1) % f.length], key = a < b ? a * 65536 + b : b * 65536 + a, e = edges.get(key);
          if (e) { if (V.dot(fn[e.i].u, fn[i].u) > cs) e.flat = true; } else edges.set(key, { a, b, i });
        }
      });
      for (const e of edges.values()) if (!e.flat) this.edge(P[e.a], P[e.b]);
      return this;
    }
    /* Outline [[a,b],...] pushed through a depth. plane: 'xy' (depth z), 'zy' (depth x), 'xz' (depth y). */
    prism(O, d0, d1, plane = 'xy', crease = 38, bev = 0) {
      const at = plane === 'xy' ? (a, b, d) => [a, b, d] : plane === 'zy' ? (a, b, d) => [d, b, a] : (a, b, d) => [a, d, b];
      const n = O.length, P = [], F = [];
      if (bev) {
        // inset caps: the outline shrunk along its corner normals
        let ar = 0; for (let i = 0; i < n; i++) { const p = O[i], q = O[(i + 1) % n]; ar += p[0] * q[1] - q[0] * p[1]; }
        const sg = ar > 0 ? 1 : -1, In = O.map((p, i) => {
          const a = O[(i + n - 1) % n], b = O[(i + 1) % n], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]];
          const lu = Math.hypot(...u) || 1, lv = Math.hypot(...v) || 1;
          const nx = -(u[1] / lu + v[1] / lv) * sg, ny = (u[0] / lu + v[0] / lv) * sg, l = Math.hypot(nx, ny) || 1;
          return [p[0] + nx / l * bev, p[1] + ny / l * bev];
        }), s = Math.sign(d1 - d0) * bev;
        for (const [R, d] of [[In, d0], [O, d0 + s], [O, d1 - s], [In, d1]]) for (const p of R) P.push(at(p[0], p[1], d));
        for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; F.push([k * n + i, k * n + j, k * n + n + j, k * n + n + i]); }
        F.push([...Array(n).keys()].reverse(), [...Array(n).keys()].map(i => 3 * n + i));
      } else {
        for (const d of [d0, d1]) for (const p of O) P.push(at(p[0], p[1], d));
        for (let i = 0; i < n; i++) { const j = (i + 1) % n; F.push([i, j, n + j, n + i]); }
        F.push([...Array(n).keys()].reverse(), [...Array(n).keys()].map(i => n + i));
      }
      return this.mesh(P, F, crease);
    }
    /* Skin over a run of rings with the same number of points. */
    loft(R, { caps = true, open = false, crease = 38 } = {}) {
      const n = R[0].length, P = R.flat(), F = [];
      for (let k = 0; k < R.length - 1; k++) for (let i = 0; i < (open ? n - 1 : n); i++) { const j = (i + 1) % n; F.push([k * n + i, k * n + j, k * n + n + j, k * n + n + i]); }
      if (caps && !open) { F.push([...Array(n).keys()].reverse()); F.push([...Array(n).keys()].map(i => (R.length - 1) * n + i)); }
      return this.mesh(P, F, crease);
    }
    /* Profile [[radius, height],...] turned about the y axis. */
    lathe(prof, seg = 28, crease = 38, arc = TAU) {
      const full = arc >= TAU - 1e-4, k = full ? seg : seg + 1, P = [], F = [];
      for (const [r, y] of prof) for (let i = 0; i < k; i++) { const t = i / seg * arc; P.push([Math.cos(t) * r, y, Math.sin(t) * r]); }
      for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < seg; i++) { const a = j * k + i, b = j * k + (i + 1) % k; F.push([a, b, b + k, a + k]); }
      const on = this.lines; this.lines = false; this.mesh(P, F, crease); this.lines = on;
      if (on) {
        const ring = (r, y, w) => { for (let i = 0; i < seg; i++) { const t = i / seg * arc, u = (i + 1) / seg * arc; this.edge([Math.cos(t) * r, y, Math.sin(t) * r], [Math.cos(u) * r, y, Math.sin(u) * r], w); } };
        prof.forEach(([r, y], i) => {
          if (r < .015) return; const a = prof[i - 1], b = prof[i + 1]; if (!a || !b) return ring(r, y, 1);
          const u = [r - a[0], y - a[1]], v = [b[0] - r, b[1] - y], k = (u[0] * v[0] + u[1] * v[1]) / ((Math.hypot(...u) * Math.hypot(...v)) || 1); if (k < .8) ring(r, y, 1);
        });
        const big = Math.max(...prof.map(p => p[0]));
        if (big > .3 && this.iso !== false) {
          for (let j = 0; j < 16; j++) { const t = (j + .5) / 16 * arc, c = Math.cos(t), n = Math.sin(t); for (let i = 0; i < prof.length - 1; i++) { const [r, y] = prof[i], [q, z] = prof[i + 1]; if (Math.max(r, q) > big * .4) this.edge([c * r, y, n * r], [c * q, z, n * q], .4); } }
          for (let i = 0; i < prof.length - 1; i++) { const [r, y] = prof[i], [q, z] = prof[i + 1], n = Math.round(Math.abs(z - y) / (big * .42)); for (let k = 1; k < n; k++) ring(r + (q - r) * k / n, y + (z - y) * k / n, .4); }
        }
      }
      return this;
    }
    /* Round tube along a path. */
    tube(pts, r, seg = 8, closed = false) {
      const n = pts.length, rings = []; let nrm = null;
      for (let i = 0; i < n; i++) {
        const a = pts[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], t = V.unit(V.sub(b, a));
        if (!nrm) nrm = Math.abs(t[1]) > .9 ? [1, 0, 0] : [0, 1, 0];
        nrm = V.unit(V.sub(nrm, V.mul(t, V.dot(nrm, t))));
        const bi = V.cross(t, nrm), R = typeof r === 'function' ? r(i / (n - 1)) : r, ids = [];
        for (let k = 0; k <= seg; k++) { const q = k / seg * TAU, d = V.add(V.mul(nrm, Math.cos(q)), V.mul(bi, Math.sin(q))); ids.push(this.vert(V.mad(pts[i], d, R), d, [q * R, i * .1, 0])); }
        rings.push(ids);
        if (i && R < .062) this.edge(pts[i - 1], pts[i], 1, R); else if (i && R > .15 && i % 3 === 0) for (let k = 0; k < 24; k++) { const at = q => V.add(pts[i], V.add(V.mul(nrm, Math.cos(q) * R), V.mul(bi, Math.sin(q) * R))); this.edge(at(k / 24 * TAU), at((k + 1) / 24 * TAU), .4); }
      }
      for (let i = 0; i < (closed ? n : n - 1); i++) for (let k = 0; k < seg; k++) { const a = rings[i], b = rings[(i + 1) % n]; this.quad(a[k], a[k + 1], b[k + 1], b[k]); }
      return this;
    }
    /* Rolled steel section between two points: h deep, w wide across the flanges. */
    ibeam(a, b, h = .3, w = .2, tf = .018, tw = .012, up = [0, 1, 0]) {
      const d = V.sub(b, a), L = V.len(d), z = V.unit(d);
      if (Math.abs(V.dot(z, up)) > .98) up = [1, 0, 0];
      const x = V.unit(V.cross(up, z)), y = V.cross(z, x), H = h / 2, W = w / 2, T = tw / 2;
      const O = [[-W, -H], [W, -H], [W, -H + tf], [T, -H + tf], [T, H - tf], [W, H - tf], [W, H], [-W, H], [-W, H - tf], [-T, H - tf], [-T, -H + tf], [-W, -H + tf]];
      return this.with(M.frame(a, x, y, z), () => this.prism(O, 0, L, 'xy', 50));
    }
  }
  /* Ear clipping for one planar polygon; returns index triples. */
  function ears(P, n) {
    const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
    const q = P.map(p => ax > ay && ax > az ? [p[1], p[2]] : ay > az ? [p[2], p[0]] : [p[0], p[1]]);
    const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    let ar = 0; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; ar += a[0] * b[1] - b[0] * a[1]; }
    const sg = ar > 0 ? 1 : -1, left = [...q.keys()], out = [];
    let guard = 0;
    while (left.length > 3 && guard++ < 900) {
      let cut = false;
      for (let i = 0; i < left.length; i++) {
        const a = left[(i + left.length - 1) % left.length], b = left[i], c = left[(i + 1) % left.length];
        if (cr(q[a], q[b], q[c]) * sg <= 1e-12) continue;
        let ok = true;
        for (const k of left) if (k !== a && k !== b && k !== c && cr(q[a], q[b], q[k]) * sg >= 0 && cr(q[b], q[c], q[k]) * sg >= 0 && cr(q[c], q[a], q[k]) * sg >= 0) { ok = false; break; }
        if (ok) { out.push([a, b, c]); left.splice(i, 1); cut = true; break; }
      }
      if (!cut) left.splice(guard % left.length, 1);
    }
    if (left.length === 3) out.push(left);
    return out;
  }

  window.CIU_SETS = { V, M, TAU, clamp, smooth, lerp, fract, hash, lin, rgb, Geo, STRIDE, LINE, scenes: [] };
})();
