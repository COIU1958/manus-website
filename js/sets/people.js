/* CIU — the people on the Industries plates.
   Each one is modelled at true proportions (1.78 m, about seven and a half heads) and
   dressed in separate garments, so sleeves, hems, vests and boots overlap the way
   clothes do. Every garment is a distance field turned into a fine mesh, cut along its
   real seams, and given two coordinates that js/sets/render.js draws as wire: how far
   along the limb, and how far round it. Hats, masks and tool pouches are solids from
   engine.js that ride on a bone.

   What is in the file, in order
     1. skeleton   27 bones, with half-turn bones at the big joints so they don't pinch
     2. fields     limbs as stacks of measured cross-sections, blended together
     3. mesher     surface nets, cutting along seams, packing
     4. wardrobe   head, hands, shirt, trousers, boots, vest, apron, coat, gear
     5. Figure     poses: spine, shoulders, two-bone arms and legs, hands that hold things
   The resting body faces +z. Index 0 is the right side (x negative), 1 the left. */
(() => {
  'use strict';
  const S = window.CIU_SETS, { V, M, TAU, Geo, clamp, smooth, lerp } = S;

  /* -------------------------------------------------------------- 1. skeleton */
  const PEL = 0, SPI = 1, CHE = 2, NEC = 3, HEA = 4, SHO = 5, UPP = 7, ELB = 9, FOR = 11, HAN = 13, HIP = 15, THI = 17, KNE = 19, SHI = 21, FOO = 23, TOE = 25, BONES = 27;
  const L1 = .298, L2 = .262;                                                      // upper arm, forearm
  const REST = (() => {
    const J = { pel: [0, .95, -.01], spi: [0, 1.07, -.02], che: [0, 1.21, -.022], nec: [0, 1.488, -.03], hea: [0, 1.572, -.014], hip: [], kne: [], ank: [], sho: [], elb: [], wri: [], arm: [] };
    for (const s of [-1, 1]) {
      const d = V.unit([s * .6, -.8, 0]), sh = [s * .174, 1.424, -.022];
      J.hip.push([s * .09, .92, -.006]); J.kne.push([s * .1, .5, .008]); J.ank.push([s * .105, .09, -.012]);
      J.arm.push(d); J.sho.push(sh); J.elb.push(V.mad(sh, d, L1)); J.wri.push(V.mad(sh, d, L1 + L2));
    }
    return J;
  })();
  const LEG1 = V.len(V.sub(REST.kne[0], REST.hip[0])), LEG2 = V.len(V.sub(REST.ank[0], REST.kne[0]));

  /* ---------------------------------------------------------------- 2. fields */
  const cap = (a, b, r0, r1 = r0) => { const d = V.sub(b, a), k = 1 / (V.dot(d, d) || 1); return (x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2]; let t = (px * d[0] + py * d[1] + pz * d[2]) * k; t = t < 0 ? 0 : t > 1 ? 1 : t; const u = px - d[0] * t, v = py - d[1] * t, w = pz - d[2] * t; return Math.sqrt(u * u + v * v + w * w) - (r0 + (r1 - r0) * t); }; };
  const ell = (c, r) => { const m = Math.min(...r); return (x, y, z) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k = Math.sqrt(a * a + b * b + d * d), e = a / r[0], f = b / r[1], g = d / r[2]; return k < .001 ? -m : (k - 1) * k / Math.sqrt(e * e + f * f + g * g); }; };
  const rbx = (c, h, r) => (x, y, z) => { const a = Math.abs(x - c[0]) - h[0] + r, b = Math.abs(y - c[1]) - h[1] + r, d = Math.abs(z - c[2]) - h[2] + r, e = a > 0 ? a : 0, f = b > 0 ? b : 0, g = d > 0 ? d : 0; return Math.sqrt(e * e + f * f + g * g) + Math.min(Math.max(a, b, d), 0) - r; };
  const flip = f => (x, y, z) => f(-x, y, z);
  /* A stack of cross-sections [along, half-width, half-depth, x offset, z offset], eased
     through smoothly. n > 2 squares the section off. ends: round, or left to be cut. */
  const N = 160;
  function stack(st, n = 2) {
    const a = st[0][0], b = st[st.length - 1][0], T = [0, 1, 2, 3].map(() => new Float32Array(N + 1));
    for (let i = 0; i <= N; i++) {
      const y = a + (b - a) * i / N; let k = 0; while (k < st.length - 2 && st[k + 1][0] < y) k++;
      const p1 = st[k], p2 = st[k + 1], p0 = st[Math.max(0, k - 1)], p3 = st[Math.min(st.length - 1, k + 2)], h = p2[0] - p1[0], u = (y - p1[0]) / h, u2 = u * u, u3 = u2 * u;
      for (let c = 0; c < 4; c++) { const v = p => p[c + 1] || 0, m1 = p2 === p0 ? 0 : (v(p2) - v(p0)) / ((p2[0] - p0[0]) || 1) * h, m2 = (v(p3) - v(p1)) / ((p3[0] - p1[0]) || 1) * h; T[c][i] = (2 * u3 - 3 * u2 + 1) * v(p1) + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * v(p2) + (u3 - u2) * m2; }
    }
    const [A, B, C, D] = T, k = N / (b - a);
    const f = (u, y, v) => {
      let t = (y - a) * k, e = 0; if (t < 0) { e = a - y; t = 0; } else if (t > N) { e = y - b; t = N; } const i = t >= N ? N - 1 : t | 0, q = t - i;
      const rx = A[i] + (A[i + 1] - A[i]) * q, rz = B[i] + (B[i + 1] - B[i]) * q, x = u - C[i] - (C[i + 1] - C[i]) * q, z = v - D[i] - (D[i + 1] - D[i]) * q, r = Math.sqrt(x * x + z * z);
      let g; if (r < 1e-5) g = -Math.min(rx, rz); else { const s = n === 2 ? Math.sqrt(x * x / (rx * rx) + z * z / (rz * rz)) : Math.pow(Math.pow(Math.abs(x) / rx, n) + Math.pow(Math.abs(z) / rz, n), 1 / n); g = r - r / s; }
      if (e > 0) g = g > 0 ? Math.sqrt(g * g + e * e) : Math.max(g, e); return g;
    };
    /* the section at a height: used to space lines evenly round it */
    f.at = y => { const t = clamp((y - a) * k, 0, N - .001), i = t | 0, q = t - i; return [A[i] + (A[i + 1] - A[i]) * q, B[i] + (B[i + 1] - B[i]) * q, C[i] + (C[i + 1] - C[i]) * q, D[i] + (D[i + 1] - D[i]) * q]; };
    return f;
  }
  /* the same stack, run down an arm: u is towards the body, w is forward */
  const armAt = (k, x, y, z) => { const o = REST.sho[k], d = REST.arm[k], s = k ? 1 : -1, px = x - o[0], py = y - o[1]; return [px * d[0] + py * d[1], -s * .8 * px - .6 * py, z - o[2]]; };
  const onArm = (k, f) => (x, y, z) => { const o = REST.sho[k], d = REST.arm[k], s = k ? 1 : -1, px = x - o[0], py = y - o[1]; return f(-s * .8 * px - .6 * py, px * d[0] + py * d[1], z - o[2]); };
  const gauss = (v, m, s) => { const q = (v - m) / s; return Math.exp(-q * q); };

  /* ---------------------------------------------------------------- 3. mesher */
  /* parts: [field, blend, subtract?]; wear: a small displacement for folds */
  function grow(parts, lo, hi, h, wear) {
    const P = parts.map(p => Array.isArray(p) ? { f: p[0], k: p[1] || .02, sub: !!p[2] } : { f: p, k: .02, sub: false }), Q = 4;
    let near = P;
    const ev = (x, y, z) => {
      let r = 9; for (let i = 0; i < near.length; i++) { const p = near[i], d = p.f(x, y, z), k = p.k; if (p.sub) { const b = -d, q = Math.max(k - Math.abs(r - b), 0) / k; r = Math.max(r, b) + q * q * k * .25; } else { const q = Math.max(k - Math.abs(r - d), 0) / k; r = Math.min(r, d) - q * q * k * .25; } }
      return wear ? r + wear(x, y, z) : r;
    };
    const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1, nn = nx * ny, F = new Float32Array(nn * nz).fill(1), lists = new Map(), R = Q * h * .87;
    for (let k = 0; k < nz; k += Q) for (let j = 0; j < ny; j += Q) for (let i = 0; i < nx; i += Q) {
      near = P; const X = lo[0] + (i + Q / 2) * h, Y = lo[1] + (j + Q / 2) * h, Z = lo[2] + (k + Q / 2) * h, d = ev(X, Y, Z);
      if (Math.abs(d) > R * 1.7 + .008) { if (d < 0) for (let c = k; c < Math.min(k + Q, nz); c++) for (let b = j; b < Math.min(j + Q, ny); b++) for (let a = i; a < Math.min(i + Q, nx); a++) F[a + nx * b + nn * c] = -1; continue; }
      near = P.filter(p => p.f(X, Y, Z) < R * 1.9 + .012 + p.k); lists.set(i / Q + 256 * (j / Q + 256 * (k / Q)), near);
      for (let c = k; c < Math.min(k + Q, nz); c++) for (let b = j; b < Math.min(j + Q, ny); b++) for (let a = i; a < Math.min(i + Q, nx); a++) F[a + nx * b + nn * c] = ev(lo[0] + a * h, lo[1] + b * h, lo[2] + c * h);
    }
    const cell = new Int32Array(nn * nz).fill(-1), v = [], t = [], e = .0025, c8 = new Float32Array(8), off = [0, 1, nx, nx + 1, nn, nn + 1, nn + nx, nn + nx + 1];
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const o = i + nx * j + nn * k; let mask = 0; for (let q = 0; q < 8; q++) if ((c8[q] = F[o + off[q]]) < 0) mask |= 1 << q;
      if (mask === 0 || mask === 255) continue; let cx = 0, cy = 0, cz = 0, c = 0;
      for (let a = 0; a < 8; a++) for (let w = 1; w < 8; w <<= 1) { if (a & w) continue; const b = a | w; if ((c8[a] < 0) === (c8[b] < 0)) continue; const q = c8[a] / (c8[a] - c8[b]); c++; cx += (a & 1) + (w === 1 ? q : 0); cy += (a >> 1 & 1) + (w === 2 ? q : 0); cz += (a >> 2) + (w === 4 ? q : 0); }
      near = lists.get((i / Q | 0) + 256 * ((j / Q | 0) + 256 * (k / Q | 0))) || P;
      let x = lo[0] + (i + cx / c) * h, y = lo[1] + (j + cy / c) * h, z = lo[2] + (k + cz / c) * h, gx, gy, gz, l;
      for (let pass = 0; pass < 2; pass++) {               // settle onto the true surface, then take its slope
        const a = ev(x + e, y - e, z - e), b = ev(x - e, y - e, z + e), d = ev(x - e, y + e, z - e), g = ev(x + e, y + e, z + e); gx = a - b - d + g; gy = -a - b + d + g; gz = -a + b - d + g; l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
        if (!pass) { const m = clamp((a + b + d + g) * .25 / (l / (4 * e)), -h * .6, h * .6) / l; x -= gx * m; y -= gy * m; z -= gz * m; }
      }
      cell[o] = v.length / 6; v.push(x, y, z, gx / l, gy / l, gz / l);
    }
    const quad = (a, b, c, d) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; t.push(a, b, c, a, c, d); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const o = i + nx * j + nn * k, s = F[o] < 0;
      if (s !== F[o + 1] < 0) quad(cell[o], cell[o - nx], cell[o - nx - nn], cell[o - nn]);
      if (s !== F[o + nx] < 0) quad(cell[o], cell[o - 1], cell[o - 1 - nn], cell[o - nn]);
      if (s !== F[o + nn] < 0) quad(cell[o], cell[o - 1], cell[o - 1 - nx], cell[o - nx]);
    }
    return { v, t };
  }
  /* keep the side where s > 0, cutting triangles exactly on the line */
  function cutAt(m, s) {
    const n = m.v.length / 6, d = new Float32Array(n), map = new Int32Array(n).fill(-1), v = [], t = [], mid = new Map();
    for (let i = 0; i < n; i++) { const q = s(m.v[i * 6], m.v[i * 6 + 1], m.v[i * 6 + 2]); d[i] = Math.abs(q) < 2e-5 ? 0 : q; }
    const keep = i => { if (map[i] < 0) { map[i] = v.length / 6; for (let k = 0; k < 6; k++) v.push(m.v[i * 6 + k]); } return map[i]; };
    const at = (a, b) => { if (d[a] === 0) return keep(a); if (d[b] === 0) return keep(b); const key = a < b ? a * n + b : b * n + a; let r = mid.get(key); if (r === undefined) { const q = d[a] / (d[a] - d[b]); r = v.length / 6; for (let k = 0; k < 6; k++) v.push(m.v[a * 6 + k] + (m.v[b * 6 + k] - m.v[a * 6 + k]) * q); mid.set(key, r); } return r; };
    for (let i = 0; i < m.t.length; i += 3) {
      const a = m.t[i], b = m.t[i + 1], c = m.t[i + 2], A = d[a] >= 0, B = d[b] >= 0, C = d[c] >= 0, k = A + B + C;
      if (k === 3) { if (d[a] > 0 || d[b] > 0 || d[c] > 0) t.push(keep(a), keep(b), keep(c)); } else if (k === 1) { const [p, q, r] = A ? [a, b, c] : B ? [b, c, a] : [c, a, b]; if (d[p] > 0) t.push(keep(p), at(p, q), at(r, p)); } else if (k === 2) { const [p, q, r] = !A ? [b, c, a] : !B ? [c, a, b] : [a, b, c], x = at(q, r), y = at(r, p); t.push(keep(p), keep(q), x, keep(p), x, y); }
    }
    return { v, t };
  }
  /* cut on a line but keep both sides, so a stitched line lands exactly on it */
  const score = (m, s) => { const a = cutAt(m, s), b = cutAt(m, (x, y, z) => -s(x, y, z)), n = a.v.length / 6; for (const q of b.v) a.v.push(q); for (const q of b.t) a.t.push(q + n); return a; };
  const neg = f => (x, y, z) => -f(x, y, z);
  const mirror = m => { const v = m.v.slice(); for (let i = 0; i < v.length; i += 6) { v[i] = -v[i]; v[i + 3] = -v[i + 3]; } return { v, t: m.t }; };

  /* One body as a single vertex buffer. put(mesh, look, coordinates, bones, edges) */
  class Body {
    constructor() { this.n = 0; this.cap = 1 << 15; this.buf = new ArrayBuffer(this.cap * 52); this.view(); this.ix = []; this.gear = []; }
    view() { this.f = new Float32Array(this.buf); this.u = new Uint8Array(this.buf); this.s = new Int16Array(this.buf); }
    put(m, look, wire, bind, edges = []) {
      const n = m.v.length / 6, base = this.n; while (base + n > this.cap) { this.cap *= 2; const b = new ArrayBuffer(this.cap * 52); new Uint8Array(b).set(this.u); this.buf = b; this.view(); }
      const c = S.rgb(look.c), { f, u, s } = this;
      for (let i = 0; i < n; i++) {
        const o = i * 6, x = m.v[o], y = m.v[o + 1], z = m.v[o + 2], q = (base + i) * 13, b = (base + i) * 52, l = 32767 / (Math.hypot(m.v[o + 3], m.v[o + 4], m.v[o + 5]) || 1), w = wire(x, y, z), j = bind(x, y, z);
        f[q] = x; f[q + 1] = y; f[q + 2] = z; s[(b >> 1) + 6] = m.v[o + 3] * l; s[(b >> 1) + 7] = m.v[o + 4] * l; s[(b >> 1) + 8] = m.v[o + 5] * l;
        j.sort((p, q) => q[1] - p[1]); let sum = 0; for (let k = 0; k < 4 && k < j.length; k++) sum += j[k][1]; let left = 255; for (let k = 3; k >= 0; k--) { const e = k < j.length ? j[k] : null, g = e && k ? Math.round(e[1] / sum * 255) : 0; u[b + 20 + k] = e ? e[0] : 0; u[b + 24 + k] = k ? g : left; left -= g; }
        f[q + 7] = w[0]; f[q + 8] = w[1]; f[q + 9] = w[2]; let e = .5; for (const g of edges) e = Math.min(e, Math.abs(g(x, y, z))); f[q + 10] = e;
        u[b + 44] = c[0]; u[b + 45] = c[1]; u[b + 46] = c[2]; u[b + 47] = 0; u[b + 48] = look.k; u[b + 49] = (look.part || 0) * 255; u[b + 50] = (look.w === undefined ? 1 : look.w) * 100; u[b + 51] = 0;
      }
      for (const i of m.t) this.ix.push(base + i); this.n += n;
    }
    done() { return { data: new Uint8Array(this.buf, 0, this.n * 52), ix: new Uint32Array(this.ix), gear: this.gear }; }
  }

  /* -------------------------------------------------------------- 4. wardrobe */
  const FIGSKIN = ['#d9b39b', '#b08568', '#e8c6ae', '#96705a', '#c99a7c', '#dfb79c'];
  const WHO = { m: { sh: 1, wa: 1, hi: 1, ch: 1, bust: 0, jaw: 1 }, f: { sh: .9, wa: .86, hi: 1.0, ch: .92, bust: 1, jaw: 0 } };

  // bones by place. Each returns [[bone, weight], ...]
  const trunkBones = (y, w = 1) => { const a = smooth(.97, 1.12, y), b = smooth(1.08, 1.27, y); return [[PEL, w * (1 - a)], [SPI, w * a * (1 - b)], [CHE, w * a * b]]; };
  const armBones = (k, t) => { if (t < L1) { const e = smooth(L1 - .075, L1, t); return [[UPP + k, 1 - e], [ELB + k, e]]; } const e = smooth(L1, L1 + .075, t), w = smooth(L1 + L2 - .03, L1 + L2 + .012, t); return [[ELB + k, 1 - e], [FOR + k, e * (1 - w)], [HAN + k, e * w]]; };
  const legBones = (k, x, y) => {
    if (y > .66) { const a = smooth(1.0, .85, y) * smooth(-.015, .05, Math.abs(x)), b = smooth(.88, .74, y); return [[PEL, 1 - a], [HIP + k, a * (1 - b)], [THI + k, a * b]]; }
    if (y > .5) { const e = smooth(.6, .5, y); return [[THI + k, 1 - e], [KNE + k, e]]; } const e = smooth(.5, .4, y); return [[KNE + k, 1 - e], [SHI + k, e]];
  };
  const skirtBones = (x, y) => { const a = smooth(.98, .56, y) * .80, l = smooth(-.15, .15, x); return [[PEL, 1 - a], [THI, a * (1 - l)], [THI + 1, a * l]]; };
  /* loose hems ride over the hips, so they follow the thighs a little */
  const hemBones = (x, y) => { if (y > .99) return trunkBones(y); const a = smooth(.99, .87, y) * .5, l = smooth(-.07, .07, x); return [[PEL, 1 - a], [HIP, a * (1 - l)], [HIP + 1, a * l]]; };
  const neckBones = (y, z) => { const h = y + Math.max(0, z) * .9, a = smooth(1.46, 1.505, h), b = smooth(1.52, 1.585, h); return [[CHE, 1 - a], [NEC, a * (1 - b)], [HEA, a * b]]; };

  const torsoStack = (w, e = 0, tuck) => stack([
    [.86, (tuck ? .170 : .186 * w.hi) + e, (tuck ? .118 : .138) + e, 0, -.013], [.95, (tuck ? .152 : .176 * w.hi) + e, (tuck ? .106 : .126) + e, 0, -.010], [1.01, .153 * w.wa + e, .107 + e, 0, -.004], [1.05, .152 * w.wa + e + (tuck ? .006 : 0), .107 + e + (tuck ? .007 : 0), 0, -.002], [1.12, .152 * w.wa + e, .107 + e, 0, .0], [1.21, .160 * w.ch + e, .112 + e, 0, .002],
    [1.30, .168 * w.ch + e, .117 + e, 0, .003], [1.36, .170 * w.ch + e, .113 + e, 0, -.004], [1.41, .156 * w.ch + e, .100 + e, 0, -.014], [1.45, .112 + e, .082 + e, 0, -.024], [1.48, .078 + e, .068 + e, 0, -.027], [1.51, .062 + e * .5, .060 + e * .5, 0, -.026], [1.535, .058 + e * .4, .058 + e * .4, 0, -.022]], 2.3);
  const armStack = (e, c = e) => stack([[-.012, .054 + e, .058 + e], [.05, .055 + e, .060 + e], [.13, .050 + e, .053 + e, .002], [.22, .045 + e, .047 + e, .002], [L1, .042 + e, .044 + e], [.35, .043 + e, .044 + e], [.42, .038 + c, .038 + c], [.50, .029 + c, .031 + c], [L1 + L2, .021 + c, .029 + c]]);

  function shirt(B, kit, w) {
    const e = .010 + (kit.bulk || 0), c = kit.c.shirt, tuck = !kit.coat && !kit.loose, end = kit.rolled ? .36 : .54, tor = torsoStack(w, e, tuck), arm = armStack(e, e + .004);
    const yoke = [0, 1].map(k => { const s = k ? 1 : -1; return cap([s * .040, 1.488, -.036], [s * .150, 1.430, -.024], .034 + e, .046 + e); }), A = [0, 1].map(k => onArm(k, arm));
    const trunk = (x, y, z) => Math.min(tor(x, y, z), yoke[x > 0 ? 1 : 0](x, y, z)), hole = k => (x, y, z) => (trunk(x, y, z) - A[k](x, y, z)) * .62;
    const parts = [[tor, .03], [yoke[0], .045], [yoke[1], .045]]; if (w.bust) for (const s of [-1, 1]) parts.push([ell([s * .068, 1.285, .068], [.066, .064, .062]), .05]); for (const f of A) parts.push([f, .07]);
    const wear = (x, y, z) => {
      const k = x > 0 ? 1 : 0, ax = Math.abs(x); let d = 0;
      if (ax > .17) { const [t, u, v] = armAt(k, x, y, z); if (t > .03) d += .0052 * gauss(t, L1, .062) * Math.sin(t * 128 + v * 26 + k * 2) * (.55 - 7 * v) + .0036 * gauss(t, end - .05, .05) * Math.sin(t * 150 + u * 34 + k) + .0036 * gauss(t, .1, .055) * Math.sin(t * 92 - v * 46 + k * 3); }
      if (y < 1.2) d += .0046 * gauss(y, 1.075, .05) * Math.sin(Math.atan2(z, x) * 8 + y * 42); if (ax < .2) d += .0034 * Math.exp(-(ax - .12) * (ax - .12) / .0022 - (y - 1.24) * (y - 1.24) / .009) * Math.sin((y * .8 + ax * .9) * 105 + k);
      return d;
    };
    let m = grow(parts, [-.56, kit.loose ? .84 : .96, -.2], [.56, 1.56, .2], .0135, wear);
    // cut the neck, the hem and the cuffs
    const neck = (x, y, z) => { const f = smooth(-.01, .07, z); return Math.min(1.522 - .03 * f - y, z > 0 ? (Math.abs(x) - (y - 1.437) * .5) * .8 + (1 - f) * .06 : 9); }, hemY = kit.loose ? .872 : 1.012, hem = (x, y) => y - hemY;
    const cuff = k => (x, y, z) => { const [t, u, v] = armAt(k, x, y, z); return Math.max(end - t, Math.sqrt(u * u + v * v) - .1); };
    m = cutAt(cutAt(m, hem), neck); for (const k of [0, 1]) m = cutAt(m, cuff(k));
    const look = { c, k: 1, part: kit.harness ? 1 : 0 }, wt = k => (x, y, z) => { const a = smooth(-.10, .055, hole(k)(x, y, z)), [t] = armAt(k, x, y, z), r = smooth(.015, .15, t); return [...(kit.loose && y < .99 ? hemBones(x, y).map(([b, q]) => [b, q * (1 - a)]) : trunkBones(y, 1 - a)), ...(t > .2 ? armBones(k, t).map(([b, q]) => [b, q * a]) : [[SHO + k, a * (1 - r)], [UPP + k, a * r]])]; };
    let body = m;
    for (const k of [0, 1]) {
      const s = k ? 1 : -1, side = (x, y, z) => Math.min(hole(k)(x, y, z), s * x - .06), sl = cutAt(m, side); body = cutAt(body, neg(side));
      const roll = kit.rolled ? [(x, y, z) => armAt(k, x, y, z)[0] - end + .03] : [(x, y, z) => armAt(k, x, y, z)[0] - end + .055];
      B.put(score(sl, roll[0]), { c, k: 10 }, (x, y, z) => { const [t, u, v] = armAt(k, x, y, z), r = arm.at(t); return [t, u / r[0], v / r[1]]; }, wt(k), [hole(k), cuff(k), ...roll]);
    }
    B.put(body, look, (x, y, z) => { const r = tor.at(y); return [y, x / r[0], (z - r[3]) / r[1]]; }, (x, y, z) => wt(x > 0 ? 1 : 0)(x, y, z), [hole(0), hole(1), neck, ...(tuck ? [] : [hem])]);
    return { tor, e };
  }

  function trousers(B, kit, w) {
    const e = (kit.bulk || 0) * .6, c = kit.c.pants, h = w.hi, slim = w.bust ? -.006 : 0;
    const pel = stack([[.80, .10 * h + e, .075 + e, 0, -.012], [.84, .150 * h + e, .108 + e, 0, -.014], [.885, .168 * h + e, .121 + e, 0, -.015], [.94, .168 * h + e, .120 + e, 0, -.012], [.99, .161 * h + e, .114 + e, 0, -.006], [1.04, .158 * w.wa + .004 + e, .112 + e, 0, -.003]], 2.35);
    const f = slim + e, leg = stack([[.022, .070 + f, .086 + f, .110, .012], [.06, .070 + f, .084 + f, .110, .006], [.12, .068 + f, .079 + f, .108, -.006], [.22, .067 + f, .077 + f, .106, -.013], [.34, .069 + f, .080 + f, .104, -.012], [.43, .070 + f, .078 + f, .102, -.004], [.50, .071 + f, .077 + f, .101, .004], [.58, .075 + f, .081 + f, .099, .004], [.68, .083 + f, .092 + f, .096, -.001], [.78, .090 + f, .103 + f, .092, -.007], [.86, .094 + e, .112 + e, .089, -.012], [.93, .090 + e, .108 + e, .086, -.012]], 2.15);
    const wear = (x, y, z) => { const ax = Math.abs(x), k = x > 0 ? 1.7 : 0; let d = .0042 * gauss(y, .49, .075) * Math.sin(y * 92 + z * 34 + k) * (.7 - 5 * z) + .0058 * gauss(y, .105, .06) * Math.sin(y * 118 + z * 36 + k * 1.3) + .0022 * gauss(y, .3, .09) * Math.sin(y * 60 - z * 40 + k); if (y > .7) d += .0036 * gauss(y, .83, .05) * Math.sin((y - ax * .95) * 105) * (z > 0 ? 1 : .6); return d; };
    let m = grow([[pel, .03], [leg, .04], [flip(leg), .04]], [-.24, -.02, -.18], [.24, 1.07, .18], .0135, wear);
    const hem = (x, y, z) => y - .038 - .03 * smooth(-.04, .09, z), top = (x, y) => 1.028 - y, band = (x, y) => .99 - y, fork = (x, y, z) => (.80 + lerp(.42, .72, smooth(-.06, .06, z)) * Math.abs(x) - y) * .8;
    m = cutAt(cutAt(m, hem), top);
    const hips = cutAt(m, neg(fork)), legs = cutAt(m, fork), wire = (x, y, z) => { const r = pel.at(y); return [y, x / r[0], (z - r[3]) / r[1]]; }, bones = (x, y) => legBones(x > 0 ? 1 : 0, x, y);
    B.put(cutAt(hips, band), { c, k: 2 }, wire, bones, [band]); B.put(cutAt(hips, neg(band)), { c: kit.belt ? '#5b6b80' : c, k: 10, w: .5 }, wire, bones, [band, top]);
    for (const k of [0, 1]) { const s = k ? 1 : -1; B.put(cutAt(legs, x => s * x), { c, k: 2, part: .5 }, (x, y, z) => { const r = leg.at(y); return [y, (s * x - r[2]) / r[0], (z - r[3]) / r[1]]; }, bones, [hem]); }
  }

  function boots(B, kit) {
    const c = kit.c.boot || '#5a6676', f = (x, y, z) => x;
    const shaft = stack([[.05, .040, .050, .105, -.018], [.11, .042, .052, .105, -.014], [.17, .046, .056, .105, -.016], [.24, .050, .060, .105, -.018]]);
    let m = grow([[shaft, .03], [ell([.105, .047, -.045], [.037, .048, .040]), .025], [cap([.105, .088, .012], [.110, .050, .118], .040, .034), .03], [ell([.111, .044, .135], [.048, .036, .060]), .022], [cap([.095, .034, .06], [.088, .034, .115], .028, .030), .03]], [.03, -.01, -.12], [.18, .22, .22], .0092);
    const vamp = (x, y, z) => z - .098 - .3 * (y - .05); m = score(cutAt(cutAt(m, (x, y) => y - .022), (x, y) => .2 - y), vamp);
    const cen = z => .105 + .006 * smooth(0, .12, z), wire = s => (x, y, z) => { const q = smooth(.05, .12, y); return [(z * .8 - y * .6) * (1 - q) + (y - .1) * -1 * q, (s * x - cen(z)) / .045, lerp((y - .045) / .04, (z + .015) / .05, q)]; };
    const bones = k => (x, y, z) => { const a = smooth(.2, .1, y), t = smooth(.066, .1, z) * smooth(.12, .07, y); return [[SHI + k, 1 - a], [FOO + k, a * (1 - t)], [TOE + k, a * t]]; };
    // sole: heel and tread, outlined to the last
    let so = grow([[(x, y, z) => { const w = lerp(.037, .050, smooth(-.03, .09, z)) * (1 - .22 * Math.exp(-Math.pow((z - .02) / .035, 2))), cx = .105 + .007 * smooth(0, .1, z), a = z < -.045 ? z + .045 : z > .135 ? z - .135 : 0, r = Math.hypot((x - cx) / w * .05, a * (z > .1 ? .75 : 1.15)); return Math.max(r - .05, Math.abs(y - .012) - .012) * .9; }, .004]], [.03, -.008, -.12], [.18, .034, .23], .0066);
    for (const k of [0, 1]) { const s = k ? 1 : -1, M1 = k ? m : mirror(m), M2 = k ? so : mirror(so); B.put(M1, { c, k: 7, w: .8 }, wire(s), bones(k), [(x, y, z) => (y - .022) * 1, (x, y) => .2 - y, vamp]); B.put(M2, { c, k: 7, w: .3 }, wire(s), bones(k), [(x, y) => y - .023]); }
  }

  /* hands: palm, four fingers and a thumb, closed to suit the job. Local axes: along the fingers, out of the palm, towards the thumb. */
  const HOLDS = { hold: [[70, 82, 42], [72, 84, 44], [74, 84, 44], [76, 80, 40]], rest: [[20, 30, 16], [26, 36, 20], [32, 40, 22], [38, 42, 24]], flat: [[4, 6, 4], [3, 5, 4], [4, 6, 4], [8, 8, 5]], pinch: [[48, 52, 24], [54, 58, 28], [64, 68, 34], [70, 72, 36]] };
  const THUMB = { hold: [[.50, .62, .46], [.42, .88, -.12], [.30, .74, -.56]], rest: [[.70, .36, .54], [.86, .38, .16], [.90, .40, .02]], flat: [[.66, .16, .70], [.90, .08, .36], [.96, .04, .16]], pinch: [[.66, .58, .40], [.70, .70, -.02], [.72, .64, -.18]] };
  const handMesh = {};
  function handShape(how, glove) {
    const key = how + (glove ? 1 : 0); if (handMesh[key]) return handMesh[key]; const g = glove ? .0034 : 0, P = [], fi = [[.031, .0092, [.043, .026, .021]], [.0105, .0096, [.047, .030, .022]], [-.0105, .0092, [.043, .028, .021]], [-.0300, .0080, [.034, .021, .018]]];
    P.push([rbx([.051, 0, 0], [.047, .0125 + g, .0405 + g], .0122), .012], [ell([.036, .010, .026], [.034, .016 + g, .017 + g]), .014], [ell([.04, .008, -.026], [.036, .014 + g, .014 + g]), .014], [stack([[-.09, .021 + g * 3.4, .029 + g * 3], [-.03, .0215 + g * 2, .0290 + g * 2], [.0, .0205 + g, .0280 + g], [.03, .017 + g, .031 + g]]), .02]);
    P[3][0] = (f => (a, n, w) => f(n, a, w))(P[3][0]);
    fi.forEach(([w, r, L], i) => { let p = [.092 - (i === 3 ? .009 : i === 0 ? .002 : 0), .001, w], a = 0; const sp = (how === 'flat' ? .10 : .02) * (1.5 - i); L.forEach((l, j) => { a += HOLDS[how][i][j] * Math.PI / 180; const q = [p[0] + Math.cos(a) * l, p[1] + Math.sin(a) * l, p[2] + sp * l * (how === 'hold' ? -.6 : 1)]; P.push([cap(p, q, r + g - j * .0007, r + g - (j + 1) * .0009), .0042]); p = q; }); });
    { let p = [.020, .006, .027]; [.043, .033, .026].forEach((l, j) => { const q = V.mad(p, V.unit(THUMB[how][j]), l); P.push([cap(p, q, .0128 + g - j * .0012, .0116 + g - j * .0014), .007]); p = q; }); }
    let m = grow(P, [-.075, -.05, -.075], [.225, .125, .1], .0050); m = cutAt(m, a => a + (glove ? .056 : .018)); return handMesh[key] = m;
  }
  function hands(B, kit) {
    const gl = kit.c.glove, c = gl || kit.skin, how = kit.hands || ['hold', 'hold'];
    for (const k of [0, 1]) {
      const m = handShape(how[k], gl), s = k ? 1 : -1, o = REST.wri[k], d = REST.arm[k], n = [-s * .8, -.6, 0], v = m.v.slice();
      for (let i = 0; i < v.length; i += 6) for (const [q, t] of [[i, 1], [i + 3, 0]]) { const a = v[q], b = v[q + 1], w = v[q + 2]; v[q] = o[0] * t + d[0] * a + n[0] * b; v[q + 1] = o[1] * t + d[1] * a + n[1] * b; v[q + 2] = o[2] * t + w; }
      const loc = (x, y, z) => { const p = [x - o[0], y - o[1], z - o[2]]; return [V.dot(p, d), V.dot(p, n), p[2]]; };
      B.put({ v, t: m.t }, { c, k: gl ? 9 : 4, w: .8 }, (x, y, z) => { const [a, b, w] = loc(x, y, z); return [a + b * .5, b / .02, w / .04]; }, (x, y, z) => { const a = loc(x, y, z)[0], q = smooth(-.032, .012, a); return [[FOR + k, 1 - q], [HAN + k, q]]; }, gl ? [(x, y, z) => loc(x, y, z)[0] + .056, (x, y, z) => loc(x, y, z)[0] + .008] : []);
      if (kit.rolled) {
        const arm = armStack(0), lo = V.mad(REST.sho[k], d, .3), hi = V.mad(REST.sho[k], d, .58), bx = [0, 1, 2].map(i => Math.min(lo[i], hi[i]) - .07), by = [0, 1, 2].map(i => Math.max(lo[i], hi[i]) + .07);
        let f = grow([[onArm(k, arm), .01]], bx, by, .0105); f = cutAt(cutAt(f, (x, y, z) => armAt(k, x, y, z)[0] - .335), (x, y, z) => L1 + L2 - .016 - armAt(k, x, y, z)[0]);
        B.put(f, { c: kit.skin, k: 4 }, (x, y, z) => { const [t, u, w] = armAt(k, x, y, z), r = arm.at(t); return [t, u / r[0], w / r[1]]; }, (x, y, z) => armBones(k, armAt(k, x, y, z)[0]));
      }
    }
  }

  /* head: a skull in cross-sections, then brow, sockets, nose, lips, jaw and ears */
  const skull = w => stack([[1.549, .017, .020, 0, .062], [1.558, .030, .034, 0, .052], [1.575, .0435 + .003 * w.jaw, .052, 0, .036], [1.60, .0515 + .003 * w.jaw, .064, 0, .022], [1.625, .0585, .073, 0, .013], [1.65, .0655, .084, 0, .001], [1.675, .070, .0915, 0, -.008], [1.70, .0735, .0955, 0, -.011], [1.725, .0735, .0945, 0, -.013], [1.75, .0655, .0815, 0, -.015], [1.768, .049, .060, 0, -.017], [1.779, .026, .032, 0, -.018], [1.782, .008, .010, 0, -.018]], 2.12);
  function headParts(w) {
    const P = [[skull(w), .02], [cap([0, 1.49, -.034], [0, 1.60, -.026], .057 - .006 * w.bust, .050 - .005 * w.bust), .025]];
    for (const s of [-1, 1]) {
      P.push([cap([s * .048, 1.60, -.034], [s * .016, 1.478, .020], .011, .010), .022], [cap([s * .010, 1.6885, .0825], [s * .044, 1.6865, .062], .0085 * (.7 + .3 * w.jaw), .0075), .014], [ell([s * .044, 1.6475, .056], [.021, .014, .021]), .022], [ell([s * .0315, 1.6705, .096], [.0165, .0112, .0165]), .011, true], [ell([s * .0310, 1.6700, .0715], [.0128, .0112, .0128]), .004]);
      P.push([ell([s * .0755, 1.657, -.010], [.0075, .031, .0185]), .007], [ell([s * .0845, 1.6585, -.004], [.007, .018, .0095]), .005, true]); if (w.jaw) P.push([ell([s * .047, 1.592, .004], [.013, .018, .022]), .02]);
    }
    P.push([cap([0, 1.678, .083], [0, 1.6405, .103], .0068, .0108), .012], [ell([0, 1.6325, .098], [.0165, .0072, .0125]), .007], [cap([-.013, 1.6045, .0845], [.013, 1.6045, .0845], .0062, .0062), .007], [cap([-.012, 1.5935, .0835], [.012, 1.5935, .0835], .0068, .0068), .006], [ell([0, 1.5675, .0745], [.019, .0125, .0145]), .016]);
    return P;
  }
  const HAIRLINE = [[-.13, 1.565], [-.075, 1.572], [-.045, 1.605], [-.03, 1.645], [-.012, 1.690], [.006, 1.660], [.016, 1.662], [.026, 1.700], [.05, 1.722], [.07, 1.736], [.13, 1.742]];
  const BOB = [[-.13, 1.545], [-.05, 1.548], [.0, 1.562], [.022, 1.585], [.034, 1.640], [.048, 1.700], [.066, 1.733], [.13, 1.742]];
  const hairAt = (z, H = HAIRLINE) => { let i = 0; while (i < H.length - 2 && H[i + 1][0] < z) i++; const a = H[i], b = H[i + 1]; return lerp(a[1], b[1], clamp((z - a[0]) / (b[0] - a[0]))); };
  const headMesh = {};
  function head(B, kit, w) {
    const id = w.jaw ? 'm' : 'f', bone = (x, y, z) => neckBones(y, z), round = (x, y, z) => { const r = y > 1.545 ? .075 : .058; return [y, x / r, (z + (y > 1.545 ? .012 : .03)) / r]; }, sk = skull(w);
    if (!kit.hood) {
      if (!headMesh[id]) headMesh[id] = cutAt(grow(headParts(w), [-.1, 1.462, -.13], [.1, 1.8, .13], .0056), (x, y) => y - 1.468);
      B.put(headMesh[id], { c: kit.skin, k: 3 }, round, bone, []);
    }
    const crown = (x, y, z) => [y, x / .08, (z + .034) / .08];
    if (kit.c.hair && !kit.hood && !kit.helmet) {
      const d = w.bust ? .013 : .0085, P = [[(x, y, z) => Math.max(sk(x, y, z) - d, y - 1.728), .012], [ell([0, 1.692, -.0145], [.0735 + d, .0935 + d, .0955 + d]), .012]]; if (w.bust) for (const s of [-1, 1]) P.push([stack([[1.535, .010, .030, s * .066, -.030], [1.575, .018, .050, s * .068, -.022], [1.64, .021, .058, s * .069, -.012], [1.70, .016, .050, s * .062, -.012]]), .02]); if (w.bust) P.push([ell([0, 1.60, -.082], [.068, .062, .034]), .03]); if (kit.long && !w.bust) P.push([ell([0, 1.665, -.118], [.034, .036, .032]), .014]);
      const line = (x, y, z) => (y - hairAt(z, w.bust ? BOB : HAIRLINE)) * .7; let m = cutAt(grow(P, [-.115, 1.52, -.165], [.115, 1.815, .11], .0085, (x, y, z) => .0011 * Math.sin(Math.atan2(x, z + .034) * 21 + y * 40)), line); B.put(m, { c: kit.c.hair, k: 8, w: 1.1 }, crown, () => [[HEA, 1]], [line]);
    }
    if (kit.c.beard && !kit.hood && !kit.helmet && !kit.mask) {
      const lip = (x, y, z) => Math.min((z - .004 + (1.62 - y) * .25) * .8, 1.6215 + .35 * Math.max(0, .02 - z) + Math.max(0, Math.abs(x) - .028) * .9 - y), gap = (x, y) => Math.hypot(x / .0185, (y - 1.5985) / .0062) * .0062 - .0062; let m = cutAt(cutAt(grow([[(x, y, z) => sk(x, y, z) - .0075, .01], [ell([0, 1.566, .074], [.027, .021, .021]), .02], [cap([-.018, 1.6165, .086], [.018, 1.6165, .086], .0068), .008]], [-.09, 1.52, -.05], [.09, 1.66, .13], .0062), lip), gap); B.put(m, { c: kit.c.beard, k: 8, w: .9 }, (x, y, z) => [y, x / .06, (z - .02) / .07], (x, y, z) => neckBones(y, Math.max(z, .06)), [lip]);
    }
  }

  function vest(B, kit, w) {
    const e = (kit.bulk || 0) + (w.bust ? .008 : 0), W = w.bust ? .93 : 1, st = stack([[.885, .193 * W + e, .149 + e, 0, -.008], [.97, .186 * W + e, .141 + e, 0, -.006], [1.06, .178 * W + e, .133 + e, 0, 0], [1.18, .180 * W + e, .135 + e, 0, .002], [1.30, .187 * W + e, .140 + e, 0, .003], [1.37, .186 * W + e, .134 + e, 0, -.004], [1.42, .172 + e, .119 + e, 0, -.014], [1.46, .137 + e, .101 + e, 0, -.024], [1.49, .100 + e, .087 + e, 0, -.028], [1.53, .078 + e, .076 + e, 0, -.028]], 2.3);
    const yk = [-1, 1].map(s => [cap([s * .05, 1.488, -.036], [s * .142, 1.438, -.024], .052 + e, .062 + e), .04]);
    let m = grow([[st, .03], ...yk], [-.23, .87, -.19], [.23, 1.58, .19], .0145, (x, y, z) => .0052 * smooth(1.2, .92, y) * Math.sin(Math.atan2(z, x) * 7 + 1.2) + .003 * gauss(y, 1.1, .1) * Math.sin(y * 62 + Math.abs(x) * 40));
    const hem = (x, y) => y - .896, arm = (x, y, z) => { const a = (y - 1.352) / .182, b = (z + .012) / .104, q = Math.sqrt(a * a + b * b); return Math.max((q - 1) * .11, .152 * lerp(1, W, .5) - Math.abs(x)); }, neck = (x, y, z) => { const o = y > 1.40 ? (Math.hypot(x / .086, (z + .030) / .084) - 1) * .084 : 9, v = Math.max((Math.abs(x) - Math.max(0, y - 1.275) * .385) * .85, 1.275 - y); return Math.min(o, z > -.03 ? v : 9); };
    m = cutAt(cutAt(cutAt(m, hem), arm), neck); B.put(m, { c: kit.c.vest, k: 5 }, (x, y, z) => { const r = st.at(y); return [y, x / r[0], (z - r[3]) / r[1]]; }, hemBones, [hem, arm, neck]);
  }

  function apron(B, kit, w) {
    const c = kit.c.apron, W = w.bust ? .92 : 1, st = stack([[.50, .206 * W, .154, 0, .012], [.62, .202 * W, .152, 0, .010], [.78, .198 * W, .150, 0, .004], [.90, .194 * W, .147, 0, -.004], [1.0, .170 * W, .131, 0, -.002], [1.08, .168 * W, .131, 0, .002], [1.2, .174 * W, .133 + .012 * w.bust, 0, .006], [1.32, .180 * W, .136 + .012 * w.bust, 0, .006], [1.42, .170, .118, 0, -.004]], 2.3);
    let m = grow([[st, .02]], [-.23, .48, -.02], [.23, 1.44, .2], .0145, (x, y, z) => .007 * smooth(.95, .55, y) * Math.sin(x * 62 + 1) + .003 * gauss(y, 1.03, .05) * Math.sin(x * 90));
    const side = (x, y, z) => Math.min(z - .020 - .012 * smooth(.98, 1.06, y) + .016 * smooth(.8, .6, y), (y > 1.04 ? .108 + .072 * smooth(1.17, 1.04, y) : .30) - Math.abs(x)), hem = (x, y) => y - .535, top = (x, y) => 1.352 - y; m = cutAt(cutAt(cutAt(m, side), hem), top); for (const y0 of [1.022, 1.052]) m = score(m, (x, y) => y - y0);
    B.put(m, { c, k: 6 }, (x, y, z) => { const r = st.at(y); return [y, x / r[0], (z - r[3]) / r[1]]; }, (x, y) => y > .97 ? trunkBones(y) : skirtBones(x, y), [side, hem, top, (x, y) => y - 1.022, (x, y) => y - 1.052]);
    // the neck strap and the ties
    B.gear.push([CHE, g => { g.mat(c); for (const s of [-1, 1]) g.tube(S.curve([[s * .098, 1.345, .138], [s * .098, 1.40, .118], [s * .088, 1.462, .066], [s * .078, 1.508, .0], [s * .058, 1.522, -.062], [0, 1.524, -.088]], 5), .0062, 6); }], [SPI, g => { g.mat(c); g.tube([[-.166, 1.036, .0], [-.12, 1.034, -.09], [0, 1.034, -.134], [.12, 1.034, -.09], [.166, 1.036, .0]], .007, 6); for (const s of [-1, 1]) g.tube(S.curve([[0, 1.034, -.136], [s * .035, 1.045, -.15], [s * .045, 1.0, -.148], [s * .03, .93, -.142]], 4), .005, 5); }]);
  }

  function coat(B, kit, w) {                                // the founder's aluminised coat, to the knee
    const e = kit.bulk || 0, c = kit.c.shirt, y0 = kit.coat, st = stack([[y0 - .03, .232 + e, .190 + e, 0, -.004], [.62, .218 + e, .176 + e, 0, -.004], [.78, .200 + e, .157 + e, 0, -.008], [.92, .184 + e, .140 + e, 0, -.010], [1.03, .172 + e, .125 + e, 0, -.004], [1.07, .166 + e, .119 + e, 0, -.002]], 2.25);
    let m = grow([[st, .02]], [-.28, y0 - .05, -.24], [.28, 1.1, .24], .0155, (x, y, z) => .006 * smooth(1.0, .55, y) * Math.sin(Math.atan2(z, x) * 6 + .6) + .003 * Math.sin(y * 52 + x * 14)); const hem = (x, y) => y - y0, top = (x, y) => 1.056 - y; m = score(cutAt(cutAt(m, hem), top), (x, y) => y - 1.03);
    B.put(m, { c, k: 10 }, (x, y, z) => { const r = st.at(y); return [y, x / r[0], (z - r[3]) / r[1]]; }, (x, y) => y > .97 ? trunkBones(y) : skirtBones(x, y), [hem, (x, y) => y - 1.03]);
  }

  /* gear: solids in the resting body's own space, carried by one bone */
  const dome = (g, rx, rz, h, y0, zc, pw = .72) => { const R = [], n = 40; for (let j = 0; j <= 9; j++) { const a = j / 9.35 * Math.PI / 2, r = Math.pow(Math.cos(a), pw), y = y0 + h * Math.sin(a); R.push([...Array(n).keys()].map(i => { const t = i / n * TAU; return [Math.sin(t) * rx * r, y, zc + Math.cos(t) * rz * r]; })); } g.loft(R, { caps: false }); const T = R[9]; g.mesh(T, [[...T.keys()]], 80); return a => (x, s) => { const q = Math.asin(clamp(a)), r = Math.pow(Math.cos(q), pw); return r; }; };
  const GEAR = {
    hat(g, kit) {
      const rx = .113, rz = .137, h = .106, y0 = 1.702, zc = -.006, n = 40; g.mat(kit.c.hat); dome(g, rx, rz, h, y0, zc, .6);
      const br = (o, dy) => [...Array(n).keys()].map(i => { const t = i / n * TAU, f = Math.max(0, Math.cos(t)), p = o * (.009 + .044 * Math.pow(f, 1.5)); return [Math.sin(t) * (rx + p * (.75 + .1 * f)), y0 + dy - o * (.004 + .010 * f), zc + Math.cos(t) * (rz + p)]; }); g.loft([br(0, .004), br(1, 0), br(1, -.004), br(0, -.006)], { caps: false, crease: 30 });
      // three pressed ribs over the crown
      const rib = (x, a0, a1, w) => { let p = null; for (let i = 0; i <= 26; i++) { const t = lerp(a0, a1, i / 26), y = Math.sin(t), r = Math.pow(Math.max(.0001, Math.abs(Math.cos(t))), .6) * Math.sign(Math.cos(t)), q = Math.sqrt(Math.max(0, 1 - Math.pow(x / rx, 2) * .9)), v = [x * (.55 + .45 * Math.abs(r)), y0 + h * y * (1.012 - .1 * Math.pow(Math.abs(x) / .05, 2) * .5), zc + rz * r * q * 1.012]; if (p) g.edge(p, v, w); p = v; } }; for (const s of [-1, 1]) { rib(s * .011, .42, Math.PI - .42, .8); rib(s * .040, .62, Math.PI - .62, .55); }
    },
    cap(g, kit) {
      const n = 40, rx = .094, rz = .112, y0 = 1.700, zc = -.006; g.mat(kit.c.cap); dome(g, rx, rz, .098, y0, zc, .8);
      const F = [], a = [], b = []; for (let i = 0; i <= 14; i++) { const t = (i / 14 - .5) * 1.9, x = Math.sin(t) * rx * 1.0; a.push([x, y0 + .006, zc + Math.cos(t) * rz]); b.push([Math.sin(t) * rx * .92, y0 - .004 - .020 * Math.pow(Math.abs(t) / .95, 2), zc + Math.cos(t) * rz + .075 * Math.pow(Math.max(0, Math.cos(t * 1.62)), .55)]); } for (let i = 0; i < 14; i++) F.push([i, i + 1, 16 + i, 15 + i]); g.mesh([...a, ...b], F, 60);
      for (const x of [0, .055, -.055]) { let p = null; for (let i = 0; i <= 18; i++) { const t = lerp(.05, Math.PI - .05, i / 18), r = Math.pow(Math.abs(Math.cos(t)), .8) * Math.sign(Math.cos(t)), v = [x * Math.abs(r), y0 + .099 * Math.sin(t), zc + rz * r * (1 - Math.abs(x) * 2)]; if (p) g.edge(p, v, .5); p = v; } }
    },
    glasses(g) { g.mat('#e8f0fa'); for (const s of [-1, 1]) { const p = []; for (let i = 0; i < 18; i++) { const t = i / 18 * TAU, c = Math.cos(t), n = Math.sin(t), x = s * (.0325 + .0245 * Math.sign(c) * Math.pow(Math.abs(c), .6)); p.push([x, 1.671 + .0165 * Math.sign(n) * Math.pow(Math.abs(n), .7), .0985 - 7.5 * x * x]); } g.tube(p, .0012, 4, true); g.tube([[s * .057, 1.676, .074], [s * .072, 1.676, .040], [s * .077, 1.670, -.006]], .0012, 4); } g.edge([-.009, 1.675, .098], [.009, 1.675, .098]); },
    mask(g) { g.mat('#cfd9e6'); const R = [[1.632, .020, .110], [1.622, .032, .116], [1.605, .038, .117], [1.586, .036, .108], [1.570, .026, .094]].map(([y, r, z]) => [...Array(12).keys()].map(i => { const t = (i / 11 - .5) * Math.PI; return [Math.sin(t) * r * 1.15, y, z - (1 - Math.cos(t)) * .045]; })); g.loft(R, { open: true, caps: false, crease: 30 }); g.mat('#c3203a'); for (const s of [-1, 1]) g.with(M.chain(M.move(s * .036, 1.592, .098), M.ry(s * .85), M.rx(.2)), () => g.cyl(0, 0, 0, .027, .025, .02, 'z', 18)); g.mat('#cfd9e6'); for (const s of [-1, 1]) g.tube([[s * .040, 1.61, .085], [s * .073, 1.618, .0], [s * .055, 1.63, -.088]], .003, 5); },
    helmet(g) {                                             // welding helmet, down
      g.mat('#8fa6c4'); const sec = (y, w, f, b) => { const p = []; for (let i = 0; i <= 16; i++) { const t = (i / 16 - .5) * Math.PI, c = Math.cos(t), s = Math.sin(t); p.push([Math.sign(s) * Math.pow(Math.abs(s), .62) * w, y, b + Math.pow(c, .5) * (f - b)]); } return p; };
      g.loft([sec(1.530, .070, .120, .010), sec(1.565, .090, .139, -.004), sec(1.62, .102, .150, -.018), sec(1.70, .106, .151, -.026), sec(1.75, .104, .138, -.030), sec(1.79, .092, .108, -.030), sec(1.815, .066, .062, -.030)], { open: true, caps: false, crease: 24 });
      const T = sec(1.815, .066, .062, -.030); g.mesh(T, [[...T.keys()]], 60); g.box(0, 1.692, .152, .112, .066, .012, .004); g.mat('#dff0ff', .3, 0, 0, 0, .12); g.box(0, 1.692, .1585, .092, .046, .004, .002); g.mat('#8fa6c4'); g.tube([...Array(20).keys()].map(i => { const t = Math.PI * (.5 + i / 19); return [Math.cos(t + Math.PI / 2 - Math.PI / 2) * 0 + Math.sin(t) * .084, 1.722, -.012 + Math.cos(t) * .104]; }), .006, 6); for (const s of [-1, 1]) g.cyl(s * .1, 1.722, -.02, .016, .016, s * .016, 'x', 12);
    },
    hood(g) {                                               // aluminised hood, gold window, cape over the shoulders
      g.mat('#dbe5f1'); const n = 36, ring = (y, rx, rz, z, p = 2.3) => [...Array(n).keys()].map(i => { const t = i / n * TAU, s = Math.sin(t), c = Math.cos(t); return [Math.sign(s) * Math.pow(Math.abs(s), 2 / p) * rx, y, z + Math.sign(c) * Math.pow(Math.abs(c), 2 / p) * rz]; });
      const R = [ring(1.345, .205, .158, -.004, 2.1), ring(1.42, .178, .146, -.008, 2.1), ring(1.475, .134, .128, -.008), ring(1.525, .112, .122, 0), ring(1.60, .114, .134, .010), ring(1.70, .117, .138, .010), ring(1.76, .110, .130, .004), ring(1.80, .090, .108, -.002), ring(1.825, .055, .066, -.004), ring(1.832, .015, .018, -.004)]; g.loft(R, { caps: false, crease: 60 }); for (const k of [0, 3]) for (let i = 0; i < n; i++) g.edge(R[k][i], R[k][(i + 1) % n], k ? .7 : 1.1);
      for (let j = 0; j < 8; j++) { const i = Math.round((j + .5) * n / 8) % n; for (let k = 0; k < R.length - 1; k++) g.edge(R[k][i], R[k + 1][i], .45); } for (const k of [1, 5, 7]) for (let i = 0; i < n; i++) g.edge(R[k][i], R[k][(i + 1) % n], .4);
      g.mat('#ffb45a', .2, 0, 0, 0, .1); const P = []; for (const y of [1.612, 1.722]) for (let i = 0; i <= 10; i++) { const t = (i / 10 - .5) * 1.7, s = Math.sin(t), c = Math.cos(t); P.push([Math.sign(s) * Math.pow(Math.abs(s), 2 / 2.3) * .118, y, .010 + Math.pow(c, 2 / 2.3) * .143]); } g.mesh(P, [...Array(10).keys()].map(i => [i, i + 1, 12 + i, 11 + i]), 60);
    },
    pouches(g) { g.mat('#a9b8cb'); for (const s of [-1, 1]) { g.with(M.chain(M.move(s * .192, .925, .012), M.ry(s * .12)), () => { g.box(0, -.02, .0, .055, .15, .12, .014); g.box(s * .006, .045, 0, .062, .05, .128, .012); }); } g.with(M.chain(M.move(.07, .925, -.155), M.ry(.4)), () => g.box(0, -.01, 0, .11, .11, .05, .014)); g.mat('#dfe7f2'); g.rod([-.222, .985, .02], [-.232, .70, .035], .010, 8); g.box(-.222, .992, .02, .03, .032, .115, .006); },
    radio(g) { g.mat('#cfd9e6'); g.box(.085, 1.33, .148, .044, .075, .026, .006); g.rod([.098, 1.365, .148], [.098, 1.44, .142], .004, 6); }
  };

  function growFigure(kit) {
    const B = new Body(), w = WHO[kit.f ? 'f' : 'm']; kit = Object.assign({ skin: FIGSKIN[0] }, kit);
    head(B, kit, w); shirt(B, kit, w); trousers(B, kit, w); boots(B, kit); hands(B, kit); if (kit.c.vest) vest(B, kit, w); if (kit.c.apron) apron(B, kit, w); if (kit.coat) coat(B, kit, w);
    const G = kit.gear || []; if (kit.c.hat) G.includes('hat') || G.push('hat'); if (kit.c.cap) G.includes('cap') || G.push('cap');
    for (const k of G) B.gear.push([k === 'pouches' ? PEL : k === 'radio' ? CHE : HEA, g => GEAR[k](g, kit)]);
    return B.done();
  }

  /* ---------------------------------------------------------------- 5. Figure */
  // two-bone reach: returns [joint, end]
  function reach(root, target, l1, l2, pole) {
    const d = V.sub(target, root); let L = V.len(d); const mx = (l1 + l2) * .998, mn = Math.abs(l1 - l2) * 1.05 + .02, dir = V.mul(d, 1 / (L || 1)); L = clamp(L, mn, mx);
    const a = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), side = V.unit(V.sub(pole, V.mul(dir, V.dot(pole, dir))));
    return [V.add(V.mad(root, dir, a), V.mul(side, h)), V.mad(root, dir, L)];
  }
  const frame = (o, dir, pole) => { const y = V.unit(dir), x = V.unit(V.cross(y, pole)), z = V.cross(x, y); return M.frame(o, x, y, z); };
  const hand = (o, y, th) => { y = V.unit(y); const z = V.unit(V.sub(th, V.mul(y, V.dot(th, y)))); return M.frame(o, V.cross(y, z), y, z); };
  const quat = m => { const t = m[0] + m[5] + m[10]; let q; if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(m[6] - m[9]) / s, (m[8] - m[2]) / s, (m[1] - m[4]) / s, s / 4]; } else if (m[0] > m[5] && m[0] > m[10]) { const s = Math.sqrt(1 + m[0] - m[5] - m[10]) * 2; q = [s / 4, (m[4] + m[1]) / s, (m[8] + m[2]) / s, (m[6] - m[9]) / s]; } else if (m[5] > m[10]) { const s = Math.sqrt(1 + m[5] - m[0] - m[10]) * 2; q = [(m[4] + m[1]) / s, s / 4, (m[9] + m[6]) / s, (m[8] - m[2]) / s]; } else { const s = Math.sqrt(1 + m[10] - m[0] - m[5]) * 2; q = [(m[8] + m[2]) / s, (m[9] + m[6]) / s, s / 4, (m[1] - m[4]) / s]; } return q; };
  /* halfway between two bones, still passing through the joint: at -> to */
  function half(a, b, at, to, k = .5) {
    const p = quat(a), q = quat(b), d = p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3], s = d < 0 ? -1 : 1, r = [0, 1, 2, 3].map(i => p[i] * (1 - k) + q[i] * s * k), l = Math.hypot(...r) || 1, [x, y, z, w] = r.map(v => v / l);
    const R = new Float32Array([1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0, 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0, 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0, 0, 0, 0, 1]), o = M.dir(R, at);
    R[12] = to[0] - o[0]; R[13] = to[1] - o[1]; R[14] = to[2] - o[2]; return R;
  }
  const RI = (() => {
    const J = REST, R = { pel: M.inv(M.move(...J.pel)), spi: M.inv(M.move(...J.spi)), che: M.inv(M.move(...J.che)), nec: M.inv(M.move(...J.nec)), hea: M.inv(M.move(...J.hea)), up: [], fo: [], ha: [], th: [], sh: [] };
    for (const k of [0, 1]) { const d = J.arm[k], b = [0, 0, -1], f = [0, 0, 1]; R.up.push(M.inv(frame(J.sho[k], d, b))); R.fo.push(M.inv(frame(J.elb[k], d, b))); R.ha.push(M.inv(hand(J.wri[k], d, f))); R.th.push(M.inv(frame(J.hip[k], V.sub(J.kne[k], J.hip[k]), f))); R.sh.push(M.inv(frame(J.kne[k], V.sub(J.ank[k], J.kne[k]), f))); }
    return R;
  })();
  const GRIP = { hold: [.081, .027], rest: [.07, .02], flat: [.085, .013], pinch: [.112, .036] };

  class Figure {
    constructor(st, key, kit, opt = {}) {
      const mesh = this.mesh = st.E.figure(key, kit); this.bones = new Float32Array(BONES * 16); this.size = opt.size || 1; this.how = kit.hands || ['hold', 'hold']; this.hand = []; this.on = true; this.mid = [0, 1, 0];
      this.gear = mesh.gear.map(([b, make]) => ({ b, it: st.add(make) })); this.pose({});
    }
    show(on) { this.on = on; for (const g of this.gear) g.it.on = on; }
    /* at, yaw: where the figure stands and faces (yaw 0 faces +z).
       pel: hip offset; lean, twist, side: the trunk, shared down the spine; nod, turn, tilt: the head.
       hands, feet: targets in the figure's own frame, or in the world as { world: [...] }.
       elbows, knees: which way they point; foot: per foot [yaw, pitch].
       bar: per hand, the direction of the thing it holds; palm: which way the palm faces;
       wrist: which way the fingers point. All three may be { world: [...] }. */
    pose(p) {
      const J = REST, k = this.size, root = M.chain(M.move(...(p.at || [0, 0, 0])), M.ry(p.yaw || 0), M.scale(k)), inv = M.inv(root), D = [];
      const loc = t => t && t.world ? M.pt(inv, t.world) : t, dir = t => t ? V.unit(t.world ? M.dir(inv, t.world) : t) : null, po = p.pel || [0, 0, 0], hip = p.hip || 0, tw = p.twist || 0, le = p.lean || 0, si = p.side || 0, turn = p.turn || 0, nod = p.nod || 0, tilt = p.tilt || 0;
      const turnTo = (y, x, z) => M.chain(M.ry(y), M.rx(x), M.rz(z)), under = (P, a, b) => M.pt(P, V.sub(b, a));
      const Tp = M.mul(M.move(J.pel[0] + po[0], J.pel[1] + po[1], J.pel[2] + po[2]), turnTo(hip, le * .3, p.roll || 0)), Ts = M.mul(M.move(...under(Tp, J.pel, J.spi)), turnTo(hip + tw * .45, le * .68, si * .5 + (p.roll || 0) * .3)), Tc = M.mul(M.move(...under(Ts, J.spi, J.che)), turnTo(hip + tw, le, si));
      const Tn = M.mul(M.move(...under(Tc, J.che, J.nec)), turnTo(hip + tw + turn * .45, le * .66 + nod * .4, si * .6 + tilt * .4)), Th = M.mul(M.move(...under(Tn, J.nec, J.hea)), turnTo(hip + tw + turn, le * .35 + nod, tilt + si * .2));
      D[PEL] = M.mul(Tp, RI.pel); D[SPI] = M.mul(Ts, RI.spi); D[CHE] = M.mul(Tc, RI.che); D[NEC] = M.mul(Tn, RI.nec); D[HEA] = M.mul(Th, RI.hea); this.hand = []; this.palm = [];
      for (const i of [0, 1]) {
        const s = i ? 1 : -1, tg = loc(p.hands && p.hands[i]) || [s * .27, .86, .06], b0 = under(Tc, J.che, J.sho[i]), to = V.sub(tg, b0), far = V.len(to), dl = M.dir(M.inv(Tc), V.mul(to, 1 / (far || 1)));
        // the shoulder travels with the arm: up when it lifts, forward when it reaches
        const sh = M.pt(Tc, V.add(V.sub(J.sho[i], J.che), [-s * (.012 * smooth(-.2, .9, dl[1]) + .02 * smooth(.2, .9, -s * dl[0])), .042 * smooth(-.15, .95, dl[1]), .038 * smooth(.3, .62, far) * Math.max(0, dl[2]) - .012 * Math.max(0, -dl[2])]));
        const pole = dir(p.elbows && p.elbows[i]) || [s * .62, -.62, -.55], bar = dir(p.bar && p.bar[i]), pal = dir(p.palm && p.palm[i]), wri = dir(p.wrist && p.wrist[i]), g = GRIP[this.how[i]]; let fd = wri || V.unit(V.sub(tg, sh)), th = null, el, en, wr, Du, Df;
        for (let n = 0; n < 3; n++) {
          const out = th ? V.mul(V.cross(fd, th), s) : pal || [0, 0, 0]; wr = V.sub(tg, V.add(V.mul(fd, g[0]), V.mul(out, g[1]))); [el, en] = reach(sh, wr, L1, L2, pole);
          const m = V.mul(V.add(sh, en), .5), bend = V.len(V.sub(el, m)) > .004 ? V.unit(V.sub(el, m)) : pole; Du = M.mul(frame(sh, V.sub(el, sh), bend), RI.up[i]); Df = M.mul(frame(el, V.sub(en, el), bend), RI.fo[i]);
          const fo = V.unit(V.sub(en, el)), up = M.dir(Df, [0, 0, 1]); if (!wri) { fd = fo; if (bar) fd = V.unit(V.sub(fo, V.mul(bar, V.dot(fo, bar) * .85))); if (pal) fd = V.unit(V.sub(fo, V.mul(pal, V.dot(fo, pal) * .8))); }
          th = bar ? V.mul(bar, V.dot(bar, up) < 0 ? -1 : 1) : pal ? V.mul(V.cross(pal, fd), s) : up; th = V.unit(V.sub(th, V.mul(fd, V.dot(th, fd))));
        }
        const Hw = hand(en, fd, th), Dh = M.mul(Hw, RI.ha[i]);
        // half the turn of the hand happens in the forearm
        const fo = V.unit(V.sub(en, el)), up = M.dir(Df, [0, 0, 1]), t2 = V.unit(V.sub(th, V.mul(fo, V.dot(th, fo)))), an = Math.atan2(V.dot(V.cross(up, t2), fo), V.dot(up, t2)) * .5, z = V.add(V.mul(up, Math.cos(an)), V.mul(V.cross(fo, up), Math.sin(an))); Df = M.mul(frame(el, fo, V.mul(z, -1)), RI.fo[i]);
        D[SHO + i] = half(D[CHE], Du, J.sho[i], sh); D[UPP + i] = Du; D[ELB + i] = half(Du, Df, J.elb[i], el); D[FOR + i] = Df; D[HAN + i] = Dh;
        const out = V.mul(V.cross(fd, th), s); this.hand.push(M.pt(root, V.add(en, V.add(V.mul(fd, g[0]), V.mul(out, g[1]))))); this.palm.push({ y: M.dir(root, fd), z: M.dir(root, th), out: M.dir(root, out) });
        // legs
        const hp = under(Tp, J.pel, J.hip[i]), ft = loc(p.feet && p.feet[i]) || [s * .11, 0, 0], fo2 = (p.foot && p.foot[i]) || [s * .16, 0], pit = fo2[1], lift = Math.max(0, pit), ank = [ft[0], ft[1] + .09 * Math.cos(pit) + Math.sin(lift) * .1, ft[2] - .012 + (1 - Math.cos(lift)) * .09], kp = dir(p.knees && p.knees[i]) || V.unit([s * .10 + Math.sin(fo2[0]) * .7, .1, 1]);
        const [kn, ae] = reach(hp, ank, LEG1, LEG2, kp), D1 = M.mul(frame(hp, V.sub(kn, hp), kp), RI.th[i]), D2 = M.mul(frame(kn, V.sub(ae, kn), kp), RI.sh[i]), A = M.chain(M.move(...ae), M.ry(fo2[0]), M.rx(pit)), Df2 = M.mul(A, M.move(...V.mul(J.ank[i], -1))), tj = [J.ank[i][0], .018, .082];
        D[HIP + i] = half(D[PEL], D1, J.hip[i], hp); D[THI + i] = D1; D[KNE + i] = half(D1, D2, J.kne[i], kn); D[SHI + i] = D2; D[FOO + i] = Df2; D[TOE + i] = M.chain(M.move(...M.pt(Df2, tj)), M.ry(fo2[0]), M.rx(pit - Math.min(lift, .95)), M.move(...V.mul(tj, -1)));
      }
      for (let i = 0; i < BONES; i++) { const m = D[i] = M.mul(root, D[i]); this.bones.set(m, i * 16); } for (const g of this.gear) g.it.set(0, D[g.b]);
      this.head = M.pt(D[HEA], [0, 1.68, .02]); this.mid = M.pt(D[SPI], [0, 1.1, 0]); this.root = root; this.D = D; return this;
    }
  }
  /* A walk: phase 0..1 per two steps; v is the stride in metres. */
  function walk(ph, st = 1.3) {
    const foot = q => { q = S.fract(q); if (q < .6) { const u = q / .6; return { z: st * .5 * (.5 - u) * 1.2, y: 0, p: u > .7 ? (u - .7) * 1.6 : u < .12 ? -(.12 - u) * 2.4 : 0 }; } const u = (q - .6) / .4, e = u * u * (3 - 2 * u); return { z: st * .5 * (e - .5) * 1.2, y: Math.sin(u * Math.PI) * .09, p: .48 * (1 - u) - .28 * u }; };
    const a = foot(ph), b = foot(ph + .5), s = Math.sin(ph * TAU);
    return { pel: [0, -.03 - .018 * Math.cos(ph * 2 * TAU), .02], hip: .1 * s, twist: -.2 * s, lean: .05, feet: [[-.08, a.y, a.z], [.08, b.y, b.z]], foot: [[-.08, a.p], [.08, b.p]], hands: [[-.26, .9 + .02 * Math.abs(s), .05 - .25 * s], [.26, .9 + .02 * Math.abs(s), .05 + .25 * s]] };
  }

  Object.assign(S, { BONES, FIGSKIN, REST, growFigure, Figure, walk });
})();
