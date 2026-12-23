/* CIU — props and outfits shared by the Industries plates. Metres; y is up. */
(() => {
  'use strict';
  const S = window.CIU_SETS, { V, M, TAU } = S, SK = S.FIGSKIN;

  /* Who is on the plates. f: a woman's build; hands: right then left, how each is held
     (hold, rest, flat, pinch); gear: solids from people.js. Red marks what the trade wears
     to be seen: vests, aprons, hats. */
  const KIT = {
    forklift: { skin: SK[0], rolled: true, c: { shirt: '#8fa3bd', pants: '#5c6f8a', vest: '#c3203a', hat: '#e8edf4', hair: '#51627a' } },
    picker: { skin: SK[1], c: { shirt: '#8fa3bd', pants: '#5c6f8a', vest: '#c3203a', hat: '#e8edf4', hair: '#51627a' }, hands: ['hold', 'pinch'] },
    founder: { hood: true, coat: .52, bulk: .012, gear: ['hood'], c: { shirt: '#dbe5f1', pants: '#c3d0e0', boot: '#6d7f99', glove: '#dbe5f1' } },
    melter: { skin: SK[4], c: { shirt: '#8fa3bd', pants: '#5c6f8a', hat: '#c3203a', hair: '#51627a', glove: '#cfd9e6', beard: '#51627a' }, bulk: .004, gear: ['glasses'] },
    iron1: { skin: SK[0], belt: true, bulk: .005, harness: true, gear: ['pouches'], hands: ['flat', 'flat'], c: { shirt: '#9fb1c9', pants: '#5c6f8a', hat: '#e8edf4', hair: '#51627a', glove: '#cfd9e6', beard: '#51627a' } },
    iron2: { skin: SK[3], belt: true, bulk: .004, harness: true, gear: ['pouches'], hands: ['flat', 'hold'], c: { shirt: '#8fa3bd', pants: '#5c6f8a', hat: '#c3203a', hair: '#51627a', glove: '#cfd9e6' } },
    iron3: { skin: SK[5], belt: true, bulk: .004, harness: true, gear: ['pouches'], hands: ['flat', 'hold'], c: { shirt: '#9fb1c9', pants: '#5c6f8a', hat: '#e8edf4', hair: '#51627a', glove: '#cfd9e6' } },
    welder: { helmet: true, bulk: .008, gear: ['helmet'], c: { shirt: '#9fb1c9', pants: '#5c6f8a', glove: '#dbe5f1' } },
    painter: { skin: SK[1], bulk: .010, loose: true, mask: true, gear: ['mask', 'glasses'], c: { shirt: '#dbe5f1', pants: '#dbe5f1', cap: '#c3203a', hair: '#51627a', glove: '#8fa3bd' } },
    fitter: { f: true, long: true, skin: SK[5], rolled: true, c: { shirt: '#8fa3bd', pants: '#5c6f8a', vest: '#c3203a', hat: '#e8edf4', hair: '#51627a' }, hands: ['hold', 'rest'] },
    clerk: { skin: SK[3], rolled: true, c: { shirt: '#c5d2e3', pants: '#5c6f8a', apron: '#c3203a', hair: '#51627a' }, hands: ['flat', 'pinch'] },
    cashier: { f: true, long: true, skin: SK[2], rolled: true, c: { shirt: '#c5d2e3', pants: '#5c6f8a', apron: '#c3203a', hair: '#51627a' }, hands: ['pinch', 'pinch'] },
    shopper: { f: true, long: true, loose: true, skin: SK[4], bulk: .004, c: { shirt: '#8fa3bd', pants: '#5c6f8a', hair: '#51627a' }, hands: ['pinch', 'rest'] },
    roamer: { skin: SK[1], loose: true, c: { shirt: '#8fa3bd', pants: '#5c6f8a', hair: '#51627a', cap: '#6b7f9b' } },
    driver: { skin: SK[0], rolled: true, c: { shirt: '#8fa3bd', pants: '#5c6f8a', cap: '#c3203a', hair: '#51627a', beard: '#51627a' } }
  };

  /* 48 x 40 in timber pallet, centred, standing on y = 0 */
  function pallet(g, w = 1.2, d = 1.0) {
    if (g.low) { g.mat('#8a6a45', .85, 0, 4, 1); g.box(0, .134, 0, w, .02, d); g.box(0, .02, 0, w, .025, d); for (const z of [-1, 0, 1]) g.box(0, .075, z * (d / 2 - .03), w, .09, .042); return; }
    g.mat('#8a6a45', .85, 0, 4, 0);
    for (const z of [-1, 0, 1]) g.box(0, .075, z * (d / 2 - .03), w, .09, .042, .004);
    g.mat('#a07c52', .85, 0, 4, 1);
    for (let i = 0; i < 7; i++) g.box(-w / 2 + .05 + i * (w - .1) / 6, .134, 0, .095, .02, d, .003);
    for (const i of [-1, 0, 1]) g.box(i * (w / 2 - .055), .018, 0, .1, .02, d, .003);
  }
  const KRAFT = ['#a5774a', '#94683e', '#b28456', '#8a6240'];
  function carton(g, x, y, z, w, h, d, k = 0, face = 1) {
    g.seed = k * 1.37; g.mat(KRAFT[k % 4], .82, 0, 2); g.box(x, y + h / 2, z, w, h, d, .008);
    if (g.low) return;
    g.low = true; g.trace = false; g.mat('#c8a878', .35, 0, 0); g.box(x, y + h + .0006, z, w * .995, .0014, .055, .0005);
    for (const s of [-1, 1]) g.box(x + s * (w / 2 + .0006), y + h - .05, z, .0014, .1, .055, .0005);
    g.mat('#dfe5ea', .6, 0, 0); g.box(x + w * .22, y + h * .56, z + face * (d / 2 + .0008), w * .3, h * .3, .0016, .0005);
    g.mat('#1a1d24', .6, 0, 0); for (let i = 0; i < 6; i++) g.box(x + w * .22 + (i - 2.5) * w * .042, y + h * .52, z + face * (d / 2 + .0018), w * (.012 + .01 * (i % 3)), h * .13, .001, .0003);
    g.low = false; g.seed = 0;
  }
  /* pallet loads, about 1.2 x 1.0 m; k picks the freight */
  function load(g, k) {
    pallet(g); const top = .145, low = g.low; g.trace = low;
    if (k === 0 || k === 1 || k === 2) {
      const nx = [3, 2, 3][k], ny = [3, 3, 4][k], nz = 2, w = 1.18 / nx, d = .98 / nz, h = [.4, .42, .3][k];
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) for (let z = 0; z < nz; z++) {
        if (y === ny - 1 && k !== 1 && S.hash(x * 7 + z * 3 + k * 11) > .62) continue;
        carton(g, -.59 + w * (x + .5) + (S.hash(x + y * 5 + z * 9) - .5) * .014, top + y * h, -.49 + d * (z + .5), w - .012, h - .006, d - .012, x + y + z * 2 + k, z ? 1 : -1);
      }
    } else if (k === 3) {                                                     // totes
      for (let y = 0; y < 4; y++) for (const x of [-1, 1]) for (const z of [-1, 1]) {
        g.mat('#a81d33', .38, 0, 3); const X = x * .295, Y = top + y * .3, Z = z * .245;
        g.box(X, Y + .14, Z, .55, .27, .45, .03); g.mat('#8c1529', .4, 0, 3); g.box(X, Y + .272, Z, .585, .035, .485, .01);
        g.mat('#dfe5ea', .6); g.box(X, Y + .15, Z + z * .2265, .16, .08, .002, .0005);
      }
    } else if (k === 4) {                                                     // steel drums
      for (const x of [-1, 1]) for (const z of [-1, 1]) {
        g.mat('#2b4a78', .34, 0, 3); const X = x * .3, Z = z * .245;
        g.with(M.move(X * .98, top, Z * .98), () => g.lathe([[.0, 0], [.235, 0], [.24, .02], [.235, .04], [.235, .28], [.243, .3], [.235, .32], [.235, .56], [.243, .58], [.235, .6], [.235, .84], [.242, .86], [.236, .88], [.225, .872], [0, .872]], g.low ? 10 : 22, 50));
        if (g.low) continue; g.mat('#c8d0da', .3, .9, 5); g.cyl(X + .1, top + .872, Z, .03, .03, .015, 'y', 10);
      }
    } else {                                                                  // wrapped sacks
      g.mat('#b9c1c9', .22, 0, 0); g.box(0, top + .5, 0, 1.16, 1.0, .96, .06);
      for (let y = 0; y < 7; y++) { g.mat(y % 2 ? '#a9b2bc' : '#c6cdd4', .3, 0, 0); g.box(0, top + .07 + y * .143, 0, 1.19, .125, .99, .055); }
      g.mat('#dfe5ea', .6); g.box(.3, top + .6, .5, .25, .2, .004, .001);
    }
  }
  /* tyre and rim lying along x; r tyre radius, w width */
  function wheel(g, x, y, z, r, w, rim = '#c9d1db', side = 1) {
    g.with(M.chain(M.move(x, y, z), M.rz(-Math.PI / 2 * side)), () => {
      g.mat('#0b0c0e', .82, 0, 0); g.lathe([[r * .56, -w / 2], [r * .9, -w / 2], [r * .985, -w * .4], [r, -w * .3], [r, w * .3], [r * .985, w * .4], [r * .9, w / 2], [r * .56, w / 2]], 30, 34);
      g.mat(rim, .3, .85, 5); g.lathe([[0, w * .22], [r * .16, w * .24], [r * .2, w * .16], [r * .42, w * .1], [r * .5, w * .34], [r * .585, w * .44], [r * .585, -w * .4], [0, -w * .3]], 26, 30);
      g.mat('#69737f', .4, .8, 5); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; g.cyl(Math.cos(a) * r * .3, w * .12, Math.sin(a) * r * .3, r * .035, r * .03, w * .1, 'y', 6); }
    });
  }
  /* a hose or cable that hangs between points, with droop */
  function hang(a, b, sag, n = 16) { const p = []; for (let i = 0; i <= n; i++) { const t = i / n, q = V.mix(a, b, t); q[1] -= sag * 4 * t * (1 - t); p.push(q); } return p; }
  /* Catmull-Rom through points */
  function curve(P, n = 8) {
    const o = [];
    for (let i = 0; i < P.length - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)]; for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; o.push([0, 1, 2].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3))); } }
    o.push(P[P.length - 1]); return o;
  }
  /* flat roof truss spanning x, depth h, along z = 0 */
  function truss(g, w, h, n) {
    const b = .05; g.box(0, h, 0, w, .1, .12, .01); g.box(0, 0, 0, w, .08, .1, .01);
    for (let i = 0; i < n; i++) { const x0 = -w / 2 + i * w / n, x1 = x0 + w / n; g.bar([x0, h, 0], [(x0 + x1) / 2, 0, 0], b, b, .006); g.bar([(x0 + x1) / 2, 0, 0], [x1, h, 0], b, b, .006); }
  }
  function gasBottle(g, x, z, col, h = 1.35, r = .115) {
    g.with(M.move(x, 0, z), () => { g.mat(col, .38, 0, 3); g.lathe([[0, 0], [r, .01], [r, h * .8], [r * .86, h * .88], [r * .4, h * .94], [r * .34, h * .97]], 18, 50); g.mat('#b08a44', .3, .9, 5); g.cyl(0, h * .97, 0, .028, .024, .08, 'y', 10); g.cyl(-.03, h + .04, 0, .02, .02, .1, 'x', 8); });
  }

  /* Sparks and smoke are pure functions of time, so any frame can be drawn cold. */
  function sparks(st, o) {
    const g = 9.8, H = S.hash;
    for (let i = 0; i < o.n; i++) {
      const L = (o.life || .8) * (.45 + 1.0 * H(i * 1.31 + 3)), ph = o.t / L + H(i * 3.3), k = Math.floor(ph), u = (ph - k) * L, q = i * 7.7 + k * 13.1;
      if (o.gate && !o.gate(o.t - u)) continue;
      const a = H(q) * TAU, sp = o.speed * (.25 + .95 * Math.pow(H(q + 1.7), 1.6)), el = (o.lift === undefined ? .8 : o.lift) * (.2 + H(q + 2.9)), D = o.dir || [0, 0, 0];
      let v = [Math.cos(a) * sp + D[0], el * sp + D[1], Math.sin(a) * sp + D[2]], p = V.mad(o.at, v, u), vy = v[1] - g * u, fl = o.floor || 0; p[1] -= .5 * g * u * u;
      if (p[1] < fl) { const y0 = o.at[1] - fl, t1 = (v[1] + Math.sqrt(v[1] * v[1] + 2 * g * y0)) / g, w = u - t1, vb = (g * t1 - v[1]) * (.22 + .3 * H(q + 5)), x = V.mad(o.at, v, t1); vy = vb - g * w; const y = vb * w - .5 * g * w * w; if (y < 0) continue; p = [x[0] + v[0] * w * .55, fl + y, x[2] + v[2] * w * .55]; v = [v[0] * .55, vy, v[2] * .55]; }
      const b = Math.pow(1 - u / L, 1.4) * (.35 + 1.1 * H(q + 8)) * (o.gain || 1), c = o.col || [9, 3.4, .7], hot = 1 - u / L;
      st.puff(p, (o.size || .006) * (.7 + .8 * H(q + 4)), [c[0] * b, c[1] * b * (.45 + .55 * hot), c[2] * b * hot], 1, V.mul([v[0], vy, v[2]], o.trail || .028));
    }
  }
  function smoke(st, o) {
    const H = S.hash;
    for (let i = 0; i < o.n; i++) {
      const L = (o.life || 5) * (.7 + .6 * H(i * 2.3)), ph = o.t / L + H(i * 5.1 + 2), k = Math.floor(ph), u = ph - k, q = i * 3.1 + k * 7.9;
      if (o.gate && !o.gate(o.t - u * L)) continue;
      const sw = o.spread || .3, D = o.wind || [0, 0, 0], p = [o.at[0] + (H(q) - .5) * sw + D[0] * u * L + Math.sin(u * 5 + q) * sw * .3 * u, o.at[1] + o.rise * u * L, o.at[2] + (H(q + 1) - .5) * sw + D[2] * u * L], a = o.a * Math.sin(Math.PI * Math.min(1, u * 1.15 + .04)) * (1 - u * .35);
      const c = o.tint ? o.tint(p, u) : o.col; st.puff(p, o.size * (.45 + 1.5 * u) * (.8 + .5 * H(q + 2)), c, 2, [q + u * (H(q + 3) - .5) * 1.6, 0, 0], a);
    }
  }
  /* a breath and a small shift of weight, so nobody stands frozen */
  const breath = (t, k = 0) => ({ y: .0028 * Math.sin(t * 1.9 + k * 2.1), s: .012 * Math.sin(t * .52 + k * 1.7), r: .05 * Math.sin(t * .37 + k * 3.1) });

  Object.assign(S, { KIT, pallet, carton, load, wheel, hang, curve, truss, gasBottle, breath, sparks, smoke });
})();
