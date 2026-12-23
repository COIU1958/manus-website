/* 05 — Grocery Store Employees. The early evening rush: a produce clerk builds the apple
   display under the pendants while the checkout behind him keeps moving. */
(() => {
  'use strict';
  const S = window.CIU_SETS, { V, M, TAU, KIT, clamp, smooth, lerp, fract, hash } = S;

  const FRUIT = {
    apple: g => { g.mat('#a30e1c', .26, 0, 15, .55); g.lathe([[0, -.034], [.012, -.037], [.026, -.033], [.037, -.012], [.039, .008], [.033, .027], [.018, .036], [.007, .031], [0, .024]], 13, 70); g.mat('#4a3320', .8); g.rod([0, .024, 0], [.004, .046, .002], .0022, 5); },
    green: g => { g.mat('#6f9a24', .28, 0, 15, .2); g.lathe([[0, -.034], [.012, -.037], [.026, -.033], [.037, -.012], [.039, .008], [.033, .027], [.018, .036], [.007, .031], [0, .024]], 13, 70); g.mat('#4a3320', .8); g.rod([0, .024, 0], [.004, .046, .002], .0022, 5); },
    orange: g => { g.mat('#d9650a', .42, 0, 15, .1); g.sph(0, 0, 0, .04, .038, .04, 13); },
    lemon: g => { g.mat('#e2b010', .36, 0, 15, 0); g.sph(0, 0, 0, .031, .03, .043, 13); g.sph(0, 0, .04, .009, .009, .012, 8); g.sph(0, 0, -.04, .007, .007, .008, 8); },
    tomato: g => { g.mat('#c2200f', .16, 0, 15, .1); g.sph(0, 0, 0, .042, .034, .042, 13); g.mat('#3d6a1f', .7); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; g.bar([0, .034, 0], [Math.cos(a) * .022, .031, Math.sin(a) * .022], .006, .002, .0005); } },
    pear: g => { g.mat('#a8a02c', .36, 0, 15, .35); g.lathe([[0, -.044], [.022, -.041], [.036, -.02], [.034, 0], [.021, .024], [.015, .042], [.008, .05], [0, .049]], 12, 70); g.mat('#4a3320', .8); g.rod([0, .048, 0], [.006, .066, 0], .002, 5); },
    greens: g => {                                       // a head of romaine: folded leaves round a heart
      g.mat('#5f7f86', .6, 0, 16); g.lw = .5; for (let i = 0; i < 9; i++) {
        const a = i * 2.4, k = i / 9, t = .30 + .85 * k, L = .10 + .035 * k; g.with(M.chain(M.move(Math.cos(a) * .018, .0, Math.sin(a) * .018), M.ry(-a), M.rz(-t)), () => {
          const mid = [[0, 0, 0], [.010, L * .4, 0], [.006, L * .8, 0], [-.012, L, 0]], sd = s => [[-.006, L * .28, s * .020], [-.010, L * .58, s * .036], [-.014, L * .86, s * .026]]; g.mesh([...mid, ...sd(1), ...sd(-1)], [[0, 1, 4], [1, 5, 4], [1, 2, 5], [2, 6, 5], [2, 3, 6], [1, 0, 7], [1, 7, 8], [2, 1, 8], [2, 8, 9], [3, 2, 9]], 24); });
      }
    },
    beet: g => { g.mat('#d9dfe2', .5, 0, 16); g.sph(0, 0, 0, .036, .034, .036, 9); g.mat('#3f7a26', .6, 0, 16); for (let i = 0; i < 5; i++) { const a = i * 1.3; g.bar([0, .02, 0], [Math.cos(a) * .05, .12, Math.sin(a) * .05], .022, .004, .002); } }
  };

  S.scenes[4] = E => {
    const st = new S.Stage(E);
    st.env = { mirror: .9, fog: [.0008, .0036, .0118, .030] };
    st.look = { exp: 1, glow: .12, light: .09, dim: .5, far: 60, wire: 4.4 };

    st.add(g => {
      g.lines = false; g.mat('#b3aca2', .2, 0, 17, .9); g.slab(-14, -.2, -14, 14, 0, 9, .001); g.lines = true;
      g.mat('#4a4e58', .85); g.slab(-14, 0, -11.4, 14, 5.4, -11.2, .01); g.slab(-14, 0, -11.4, -13.8, 5.4, 9, .01); g.slab(13.8, 0, -11.4, 14, 5.4, 9, .01);
      g.mat('#9a7148', .7, 0, 4, 0); for (let i = 0; i < 56; i++) g.box(-13.8 + i * .5, 3.95, -8.7, .44, 1.7, .06, .008); g.mat('#fff0d8', .3, 0, 0, 0, .55); g.box(0, 3.08, -8.6, 27, .03, .05, .004);
    });
    st.add(g => { g.lines = false; g.mat('#12161e', .9); g.slab(-14, 5.35, -12, 14, 5.5, 9, .01); g.lines = true; g.mat('#1a202a', .5, .5, 3); g.tube([[-14, 4.75, -5.2], [14, 4.75, -5.2]], .28, 16); g.tube([[-14, 4.95, 1.5], [14, 4.95, 1.5]], .2, 14); for (let i = -4; i < 5; i++) g.box(i * 3, 5.2, -1, .12, .2, 20, .01); }, { mirror: false });

    // --- produce island: raked timber bins over a crimson plinth
    const IX = -1.75, COL = 6, CW = .72, RK = .42, bins = [];
    const binAt = (c, r) => M.chain(M.move(IX + (c - (COL - 1) / 2) * CW, r ? 1.06 : .78, r ? .92 : 1.62), M.rx(RK));
    st.add(g => {
      g.mat('#7a1424', .4, 0, 3); g.slab(IX - 2.26, .1, .42, IX + 2.26, .52, 1.86, .02); g.mat('#15181e', .6); g.slab(IX - 2.2, 0, .5, IX + 2.2, .1, 1.78, .01);
      g.mat('#8f6a42', .7, 0, 4, .5); for (let i = 0; i < 3; i++) g.box(IX, .6 + i * .0, 1.9 - i * 0, 4.56, .13, .03, .006); g.slab(IX - 2.26, .52, .44, IX + 2.26, .56, 1.9, .01);
      g.mat('#7d5936', .75, 0, 4, 0); for (const s of [-1, 1]) g.prism([[.4, .5], [1.94, .5], [1.94, .74], [.62, 1.36], [.4, 1.36]], IX + s * 2.2 - .025, IX + s * 2.2 + .025, 'zy', 30, .006); g.slab(IX - 2.2, .5, .4, IX + 2.2, 1.36, .43, .006);
      for (let r = 0; r < 2; r++) for (let c = 0; c < COL; c++) g.with(binAt(c, r), () => { g.mat('#a27c50', .72, 0, 4, .5); g.box(0, -.055, 0, CW - .03, .02, .66, .004); for (const s of [-1, 1]) for (const k of [0, 1]) g.box(0, -.012 + k * .062, s * .325, CW - .02, .05, .018, .005); g.mat('#8f6a42', .74, 0, 4, 1); for (const s of [-1, 1]) for (const k of [0, 1]) g.box(s * (CW / 2 - .018), -.012 + k * .062, 0, .018, .05, .64, .005);
        g.mat('#0f1319', .5); g.box(0, .062, .352, .17, .1, .008, .002); g.mat('#e9e4d8', .6); g.box(0, .07, .357, .14, .055, .003, .001); g.mat('#b51d36', .5); g.box(0, .028, .357, .14, .018, .003, .001); });
    });
    const kinds = [['lemon', 'tomato', 'green', 'orange', 'pear', 'apple'], ['greens', 'beet', 'orange', 'greens', 'lemon', 'apple']], heap = {};
    for (let r = 0; r < 2; r++) for (let c = 0; c < COL; c++) {
      const k = r ? kinds[1][c] : kinds[0][c], leaf = k === 'greens', bt = k === 'beet', p = leaf ? .15 : bt ? .1 : .078, nx = Math.floor((CW - .07) / p), nz = Math.floor(.6 / p), B = binAt(c, r); heap[k] = heap[k] || [];
      for (let l = 0; l < (leaf || bt ? 1 : 3); l++) for (let i = 0; i < nx - l; i++) for (let j = 0; j < nz - l; j++) {
        if (l === 2 && (i < 1 || j < 1 || i > nx - l - 2 || hash(i * 3 + j * 7 + c) > .8)) continue; const h = hash(i * 13.1 + j * 7.7 + l * 3.3 + c * 91 + r * 37);
        if (r === 1 && c === 5 && l > 0 && i > 4) continue;                    // the gap the clerk is filling
        heap[k].push(M.chain(B, M.move((i - (nx - l - 1) / 2) * p + (h - .5) * .008, (leaf ? 0 : -.008) + l * p * .74, (j - (nz - l - 1) / 2) * p + (hash(h * 9) - .5) * .008), M.ry(h * TAU), M.rx((hash(h * 5) - .5) * (leaf ? .4 : 1.3)), M.scale(.92 + .16 * hash(h * 21))));
      }
    }
    // a crate of apples on a stand at the clerk's left hand
    const CR = [1.12, .78, 1.72]; st.add(g => { g.mat('#2b3442', .4, .5, 3); for (const x of [-.26, .26]) for (const z of [-.18, .18]) g.rod([CR[0] + x, 0, CR[2] + z], [CR[0] + x, .67, CR[2] + z], .014, 6); g.box(CR[0], .67, CR[2], .62, .03, .44, .006); g.mat('#b08a5a', .75, 0, 4, .5); g.box(CR[0], .70, CR[2], .58, .02, .4, .003); for (const s of [-1, 1]) for (const k of [0, 1]) { g.box(CR[0], .74 + k * .075, CR[2] + s * .2, .6, .06, .014, .004); g.box(CR[0] + s * .3, .74 + k * .075, CR[2], .014, .06, .4, .004); } });
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) for (let l = 0; l < 2; l++) heap.apple.push(M.chain(M.move(CR[0] - .22 + i * .088 + l * .03, .75 + l * .062, CR[2] - .13 + j * .088), M.ry(i * 2 + j), M.rx(hash(i + j * 7) - .5)));
    for (const k in heap) { const it = st.add(FRUIT[k], { n: heap[k].length, lines: k === 'greens' }); heap[k].forEach((m, i) => { const v = .8 + .36 * hash(i * 3.1); it.set(i, m, [v * (.95 + .12 * hash(i * 1.7)), v, v]); }); }
    const held = st.add(FRUIT.apple);

    // --- the chilled case along the back
    st.add(g => {
      g.with(M.move(-3.0, 0, -7.6), () => {
        g.mat('#151a22', .35, .3, 3); g.slab(-5.2, 0, -1, 5.2, .34, .1, .02); g.slab(-5.2, 2.5, -1, 5.2, 2.86, .1, .02); g.slab(-5.2, 0, -1, 5.2, 2.8, -.9, .01); for (let i = 0; i <= 10; i++) g.box(-5.2 + i * 1.04, 1.42, .05, .05, 2.2, .07, .008);
        g.mat('#c7d2de', .3, .5, 5); for (let k = 0; k < 5; k++) g.box(0, .42 + k * .42, -.42, 10.3, .02, .84, .003); g.mat('#dff0ff', .3, 0, 0, 0, .62); for (let i = 0; i <= 10; i++) g.box(-5.2 + i * 1.04, 1.42, -.02, .024, 2.0, .012, .002); g.box(0, 2.47, -.1, 10.2, .02, .04, .003); g.mat('#a3172c', .3, 0, 3); g.box(0, 2.68, .11, 10.4, .1, .02, .004);
      });
    });
    const CC = ['#d8dde2', '#b51d36', '#d9a02e', '#2d5b8f', '#4e7a35', '#e8e2d2', '#7a3a22'], bottle = st.add(g => { g.mat('#ffffff', .2, 0, 0); g.lathe([[0, 0], [.04, 0], [.042, .01], [.042, .17], [.018, .23], [.016, .27], [0, .27]], 9, 50); g.mat('#ffffff', .4); g.cyl(0, .262, 0, .019, .019, .018, 'y', 8); }, { n: 620, lines: false }), box = st.add(g => { g.mat('#ffffff', .5); g.low = true; g.trace = true; g.box(0, .5, 0, 1, 1, 1); g.trace = false; }, { n: 1100 });
    let nb = 0, nx = 0; const col = (h, k = 1) => { const c = S.lin(CC[h * CC.length | 0]), g = (c[0] + c[1] + c[2]) / 3; return c.map(v => lerp(v, g, .3) * k * .82); };
    for (let k = 0; k < 5; k++) for (let i = 0; i < 100; i++) { const x = -8.15 + i * .103, run = Math.floor(i / 6) + k * 31, h = hash(run * 3.7), z = -7.82; if ((i % 10.1) < .8) continue; if (k < 4 ? h < .62 : false) { if (nb < 620) bottle.set(nb++, M.chain(M.move(x, .44 + k * .42, z), M.scale(1, 1 + .25 * hash(run), 1)), col(hash(run * 1.9))); } else if (nx < 1100) box.set(nx++, M.chain(M.move(x, .44 + k * .42, z), M.scale(.094, .2 + .12 * hash(run * 2.1), .1)), col(hash(run * 5.3))); }
    bottle.count = nb;
    // gondolas to the right, running away from the lens
    st.add(g => { for (const X of [4.9, 7.6]) { g.mat('#3a4453', .5, .3, 3); g.box(X, .95, -7, .05, 1.9, 6.4, .01); g.slab(X - .5, 0, -10.2, X + .5, .16, -3.8, .01); g.mat('#9aa6b4', .4, .4, 3); for (const s of [-1, 1]) for (let k = 0; k < 4; k++) g.box(X + s * .25, .18 + k * .44, -7, .46, .025, 6.4, .004); g.mat('#b51d36', .4); for (const s of [-1, 1]) for (let k = 0; k < 4; k++) g.box(X + s * .485, .18 + k * .44, -7, .008, .045, 6.4, .001); g.mat('#2b3442', .5); g.box(X, .95, -3.76, 1.0, 1.9, .05, .01); g.mat('#9aa6b4', .4, .4, 3); for (let k = 0; k < 4; k++) g.box(X, .3 + k * .42, -3.56, .94, .022, .36, .004); } });
    for (const X of [4.9, 7.6]) { for (let k = 0; k < 4; k++) { for (let i = 0; i < 44; i++) { const run = Math.floor(i / 4) + k * 17 + X * 3, h = hash(run * 2.3); if (nx < 1100) box.set(nx++, M.chain(M.move(X - .3, .195 + k * .44, -10 + i * .14), M.ry(-Math.PI / 2), M.scale(.125, .22 + .14 * hash(run), .2)), col(h)); } for (let i = 0; i < 7; i++) { const run = Math.floor(i / 2.4) + k * 9 + X; if (nx < 1100) box.set(nx++, M.chain(M.move(X - .39 + i * .13, .312 + k * .42, -3.54), M.scale(.115, .2 + .12 * hash(run), .16)), col(hash(run * 6.1))); } } } box.count = nx;

    // --- checkout
    const LX = 1.2, LZ = -1.5; st.add(g => {
      g.mat('#7a1424', .36, 0, 3); g.slab(LX, .08, LZ - .4, LX + 2.7, .8, LZ + .4, .02); g.mat('#15181e', .6); g.slab(LX + .04, 0, LZ - .36, LX + 2.66, .08, LZ + .36, .01); g.mat('#b9c2cd', .24, .7, 5); g.slab(LX - .04, .8, LZ - .44, LX + 2.74, .87, LZ + .44, .015); g.mat('#0f1217', .7); g.slab(LX + 1.35, .862, LZ - .26, LX + 2.62, .884, LZ + .3, .008);
      g.mat('#0b0d12', .12, .2, 0); g.box(LX + 1.0, .874, LZ + .02, .36, .012, .34, .003); g.mat('#ff2038', .3, 0, 0, 0, .34); for (const a of [-.6, .6]) g.with(M.chain(M.move(LX + 1.0, .882, LZ + .02), M.ry(a)), () => g.box(0, 0, 0, .26, .002, .006, .0005));
      g.mat('#1a1f28', .3, .3, 3); g.rod([LX + .62, .87, LZ - .3], [LX + .62, 1.24, LZ - .3], .018, 8); g.with(M.chain(M.move(LX + .62, 1.33, LZ - .28), M.ry(-.3), M.rx(-.12)), () => { g.box(0, 0, 0, .4, .27, .03, .008); g.mat('#4a7fb8', .3, 0, 0, 0, .16); g.box(0, 0, -.017, .36, .23, .002, .001); }); g.mat('#1a1f28', .3, .3, 3); g.box(LX + .3, .93, LZ - .05, .34, .1, .32, .015);
      g.mat('#8c96a2', .3, .9, 5); g.rod([LX + 2.55, .8, LZ - .36], [LX + 2.55, 2.3, LZ - .36], .022, 8); g.mat('#ff2a44', .3, 0, 0, 0, .13); g.box(LX + 2.55, 2.4, LZ - .36, .26, .26, .26, .03);
    });
    const bag = st.add(g => { g.mat('#b08a5c', .85, 0, 2); const w = .15, d = .09, h = .38; for (const s of [-1, 1]) { g.box(0, h / 2, s * d, 2 * w, h, .004, .001); g.box(s * w, h / 2, 0, .004, h, 2 * d, .001); } g.mat('#a3172c', .5, 0, 15); g.sph(-.06, h, 0, .042, .042, .042, 10); g.mat('#3f7a26', .6, 0, 16); for (let i = 0; i < 6; i++) g.bar([.05, h - .1, 0], [.05 + .1 * Math.cos(i), h + .14, .08 * Math.sin(i * 2)], .03, .006, .002); g.mat('#c89a5e', .7, 0, 4); g.rod([.02, h - .1, .02], [-.05, h + .2, .03], .03, 10); }, { n: 2 }); bag.set(0, M.chain(M.move(LX + .35, .87, LZ + .2), M.ry(.2))); bag.set(1, M.chain(M.move(LX + .05, .87, LZ + .16), M.ry(-.3)));
    const goods = st.add(g => { g.mat('#ffffff', .4); g.box(0, .5, 0, 1, 1, 1, .06); g.mat('#f1ece0', .5); g.low = true; g.box(0, .52, .505, .7, .4, .01); }, { n: 9, live: true });

    // shopping cart
    const cart = st.add(g => { g.mat('#a9b4c1', .25, .95, 5); const T = [[-.26, .98, -.42], [.26, .98, -.42], [.22, .94, .44], [-.22, .94, .44]], Bt = [[-.2, .56, -.3], [.2, .56, -.3], [.17, .6, .4], [-.17, .6, .4]]; g.tube(T, .011, 6, true); g.tube(Bt, .009, 6, true); for (let s = 0; s < 4; s++) { const a = T[s], b = T[(s + 1) % 4], c = Bt[s], d = Bt[(s + 1) % 4]; for (let i = 0; i < 9; i++) g.rod(V.mix(a, b, i / 9), V.mix(c, d, i / 9), .0035, 4); for (const k of [.33, .66]) g.rod(V.mix(a, c, k), V.mix(b, d, k), .0035, 4); } for (let i = 0; i < 7; i++) g.rod(V.mix(Bt[0], Bt[1], i / 6), V.mix(Bt[3], Bt[2], i / 6), .0035, 4); for (const s of [-1, 1]) { g.tube([[s * .26, 1.0, -.44], [s * .25, .6, -.44], [s * .24, .2, -.4], [s * .2, .16, .42]], .012, 6); for (const z of [-.38, .42]) S.wheel(g, s * .22, .06, z, .06, .03); } g.mat('#b51d36', .4); g.rod([-.27, 1.02, -.46], [.27, 1.02, -.46], .017, 8); let i = 0; for (const [x, y, z, c] of [[-.08, .64, .1, '#d9a02e'], [.09, .64, .2, '#4e7a35'], [.02, .64, -.12, '#d8dde2'], [-.07, .8, .16, '#2d5b8f'], [.08, .82, .0, '#b08a5c']]) { g.mat(c, .5); g.with(M.ry(i++ * .3), () => g.box(x, y + .06, z, .15, .16, .12, .01)); } });

    // pendants
    const PD = [[IX - 1.5, 1.35], [IX, 1.35], [IX + 1.5, 1.35], [LX + .9, LZ + .2], [LX + 2.1, LZ + .2]], pend = st.add(g => { g.mat('#a3172c', .22, .1, 3); g.lathe([[.04, .26], [.07, .24], [.1, .17], [.24, .03], [.26, 0], [.24, .005], [.09, .15], [0, .17]], 28, 40); g.mat('#12151a', .6); g.rod([0, .24, 0], [0, 2.8, 0], .008, 6); g.mat('#ffdfae', .3, 0, 0, 0, .92); g.sph(0, .06, 0, .058, .07, .058, 12); }, { n: PD.length }); PD.forEach(([x, z], i) => pend.set(i, M.move(x, 2.72, z)));
    st.add(g => { g.mat('#ffe9cc', .3, 0, 0, 0, .7); for (let i = 0; i < 4; i++) for (const x of [-7.5, 5.6]) g.box(x, 4.3, -2.6 - i * 2.4, 1.6, .03, .12, .005); });

    const clerk = st.person('clerk', KIT.clerk), cashier = st.person('cashier', KIT.cashier, { size: .95 }), shopper = st.person('shopper', KIT.shopper, { size: .96 }), roamer = st.person('roamer', KIT.roamer);

    const key = st.light({ pos: [IX - 1.9, 4.4, 4.7], dir: [.36, -.8, -.86], col: [1, .84, .64], i: 88, range: 16, cone: [62, 26] }); 
    PD.slice(0, 3).forEach(([x, z], i) => st.light({ pos: [x, 2.72, z], dir: [0, -1, -.05], col: [1, .74, .44], i: 9.5, range: 7, cone: [66, 30] }));
    const chk = st.light({ pos: [LX + 1.1, 4.2, LZ + 2.2], dir: [.05, -1, -.72], col: [1, .82, .62], i: 58, range: 12, cone: [58, 26] }); 
    for (const x of [-6.6, -3.0, .6]) st.light({ pos: [x, 1.9, -6.6], col: [.72, .88, 1.08], i: 9, range: 8 }); for (const x of [-4.5, 2]) st.light({ pos: [x, 3.3, -7.2], col: [1, .78, .5], i: 9, range: 9 }); st.light({ pos: [6.2, 3.6, -5.6], col: [1, .85, .68], i: 17, range: 10 }); st.light({ pos: [LX + 2.55, 2.4, LZ - .2], col: [1, .07, .12], i: 1.6, range: 4 });
    st.light({ pos: [-5.8, 2.6, 5], col: [.5, .62, .95], i: 10, range: 12 });

    st.cam = t => ({ eye: [1.0 - .5 * Math.sin(t * .11 + .2), 1.74 + .08 * Math.sin(t * .09), 6.0 - .25 * Math.sin(t * .07)], at: [.5, 1.1, -.6], fov: 33, focus: 5.1 });
    st.frame = t => {
      // clerk: crate to display, one apple every few seconds, checking the row between
      const P = 3.4, u = fract(t / P), A = [CR[0] - .16, .94, CR[2] - .14], n = Math.floor(t / P), slot = [IX + 2.5 * CW + .1 + .06 * (n % 3), 1.17 - .02 * (n % 2), .9 + .08 * (n % 2)], k = smooth(.16, .44, u) * (1 - smooth(.62, .9, u)), arc = Math.sin(Math.PI * clamp(k)) * .12;
      const hR = V.add(V.mix(A, slot, k), [0, arc + .03 * smooth(.9, 1, u) + .02, 0]), b1 = S.breath(t, 1), hold = u > .12 && u < .56; held.on = true; held.set(0, M.chain(M.move(...(hold ? V.add(hR, [0, -.045, .012]) : u >= .56 ? V.add(slot, [0, -.02, .01]) : V.add(A, [0, -.045, .012]))), M.ry(n)));
      clerk.pose({ at: [.86, 0, 1.06], yaw: -1.02 - .34 * k, pel: [b1.s + .02 * (1 - k), -.02 + b1.y, .02 * k], hip: .30 * (1 - k), lean: .22 + .04 * k, side: -.10 * (1 - k), twist: .42 - .52 * k, turn: .10 - .10 * k, nod: .22, hands: [{ world: [IX + 2.5 * CW + .30, 1.24, .74] }, { world: hR }], palm: [{ world: [-.2, -1, 0] }, { world: [-.1, -1, 0] }], elbows: [[-.9, -.6, -.3], [.9, -.35, -.5]], feet: [[-.12, 0, .12], [.14, 0, -.08]], foot: [[-.1, 0], [.3, 0]] });

      // belt: an item every 2.6 s; the cashier draws it over the window and into the bag
      const Q = 2.6, v = t / Q, m = Math.floor(v), e = v - m, by = .884, SP = .34, X0 = LX + 1.45, Z0 = LZ + .04, size = j => [.09 + .05 * hash(j * 1.7), .12 + .12 * hash(j * 2.9), .08 + .04 * hash(j * 4.3)], cl = j => { const c = S.lin(CC[hash(j * 7.1) * 7 | 0]); return c; };
      for (let i = 1; i < 9; i++) { const j = m + i, z = size(j), x = X0 + (i - e) * SP; goods.set(i, M.chain(M.move(x > LX + 2.6 ? 90 : x, by, Z0 + .06 * (hash(j) - .5)), M.ry((hash(j * 3) - .5) * .7), M.scale(...z)), cl(j)); goods.glow(i, 1); }
      const zc = size(m), scan = [LX + 1.0, by + .03, LZ + .02], drop = [LX + .35, 1.3, LZ + .2], start = [X0, by, Z0], g = e < .4 ? V.mix(start, scan, smooth(.06, .38, e)) : V.mix(scan, drop, smooth(.46, .74, e)); g[1] += .05 * Math.sin(Math.PI * smooth(.06, .38, e)) + .1 * Math.sin(Math.PI * smooth(.46, .74, e)) - .3 * Math.pow(smooth(.76, .92, e), 2); goods.set(0, M.chain(M.move(...g), M.ry(.3 * e), M.scale(...(e > .9 ? [.001, .001, .001] : zc))), cl(m));
      const top = V.add(g, [.02, zc[1] + .015, -.02]), wait = [X0 + SP * .3, by + .2, LZ - .06], hA = e < .42 ? top : V.mix(top, wait, smooth(.42, .7, e)), hB = e < .34 ? V.mix([LX + .55, 1.02, LZ - .08], top, smooth(.12, .34, e)) : e < .78 ? V.add(top, [-.03, 0, .01]) : V.mix(V.add(drop, [-.03, zc[1], 0]), [LX + .55, 1.02, LZ - .08], smooth(.78, 1, e)), b2 = S.breath(t, 2);
      cashier.pose({ at: [LX + .98, 0, LZ - .72], yaw: .05, pel: [b2.s + .05 * Math.sin(e * TAU), -.012 + b2.y, .04], lean: .16, twist: .22 * Math.cos(e * TAU), turn: .12 * Math.cos(e * TAU + .6), nod: .22, hands: [{ world: hB }, { world: hA }], elbows: [[-.9, -.6, -.2], [.9, -.6, -.2]], feet: [[-.12, 0, .02], [.12, 0, -.02]] });
      const beep = Math.exp(-Math.pow((e - .42) / .035, 2)); if (beep > .02) { st.puff([LX + 1.0, by + .03, LZ + .05], .2, [4 * beep, .12 * beep, .2 * beep], 0); st.puff([LX + 1.0, by + .03, LZ + .08], .05, [9 * beep, .5 * beep, .6 * beep], 0); }
      const b3 = S.breath(t, 3), rh = .5 + .5 * Math.sin(t * 1.2); shopper.pose({ at: [LX + 1.95, 0, LZ + .95], yaw: 3.0, pel: [.03 + b3.s, -.012 + b3.y, 0], roll: .035, hip: .08, side: -.03, lean: .07 + .06 * rh, twist: .06, nod: .16, turn: .14, tilt: .03, hands: [{ world: [LX + 1.86, 1.04 + .12 * (1 - rh), LZ + .44] }, [.215, .83, .10]], elbows: [null, [.55, -.5, -.8]], feet: [[-.11, 0, .06], [.12, 0, -.05]], foot: [[-.12, 0], [.36, 0]] });
      // someone shopping the chilled case
      const wx = -9.2 + (t * .62 + 3.4) % 13.5, W = S.walk(t * .47 + .2, 1.2); W.hands = [[-.2, 1.0, .36], [.2, 1.0, .36]]; W.lean = .08; W.turn = -.35 * smooth(-.2, .8, Math.sin(t * .4)); roamer.pose(Object.assign(W, { at: [wx, 0, -4.9], yaw: Math.PI / 2 })); cart.set(0, M.chain(M.move(wx + .82, 0, -4.9), M.ry(Math.PI / 2)));
      for (let i = 0; i < 22; i++) { const q = hash(i) * 40 + t * (.04 + .04 * hash(i + 9)); st.puff([-4 + 8 * hash(i * 1.7) + .3 * Math.sin(q), .9 + (q * .4) % 2.4, 3.6 - 6 * hash(i * 2.9)], .005 + .006 * hash(i * 4.1), [.4, .3, .18], 0); }
    };
    return st;
  };
})();
