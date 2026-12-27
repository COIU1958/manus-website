/* 06 — Transportation. A tracking shot over the Clark Bridge after rain: the same bridge
   that stands in the hero, seen from beside a driver bringing a load home. */
(() => {
  'use strict';
  const S = window.CIU_SETS, { V, M, TAU, KIT, clamp, smooth, lerp, hash, fract } = S;
  const SPAN = 230, LAMP = SPAN / 8, WR = .52;

  /* The tractor heads along +x; its right side (+z) faces the camera. */
  function tractor(g) {
    const red = () => g.mat('#a80f22', .16, 0, 3), chrome = () => g.mat('#e2e8ef', .1, 1, 0), dark = () => g.mat('#0d1015', .6, .2, 0), steel = () => g.mat('#59636f', .4, .7, 5);
    dark(); for (const s of [-1, 1]) g.slab(-5.7, .74, s * .43 - .05, 2.9, 1.0, s * .43 + .05, .015); for (const x of [-4.9, -3.0, -.4, 2.2]) g.box(x, .87, 0, .12, .18, .9, .01);
    // hood: a tapered nose, crowned across
    const sec = (x, w, y0, y1, r) => { const p = [[-w, y0], [-w, y1 - r]]; for (let i = 1; i <= 5; i++) { const a = i / 5 * Math.PI / 2; p.push([-w + r - Math.cos(a) * r, y1 - r + Math.sin(a) * r]); } p.push([0, y1 + .03]); for (let i = 5; i >= 1; i--) { const a = i / 5 * Math.PI / 2; p.push([w - r + Math.cos(a) * r, y1 - r + Math.sin(a) * r]); } p.push([w, y1 - r], [w, y0]); return p.map(([z, y]) => [x, y, z]); };
    red(); g.loft([sec(.72, .84, 1.0, 2.3, .22), sec(1.2, .78, 1.0, 2.24, .22), sec(2.0, .66, .98, 2.13, .2), sec(2.86, .53, .92, 2.0, .16)], { crease: 30 });
    chrome(); g.loft([sec(2.86, .555, .7, 2.03, .16), sec(3.0, .55, .7, 2.02, .16)], { crease: 30 }); dark(); g.slab(2.99, .93, -.46, 3.012, 1.9, .46, .01); chrome(); for (let i = 0; i < 17; i++) g.box(3.02, 1.41, -.44 + i * .055, .02, .96, .014, .003); g.box(3.02, 1.41, 0, .024, .96, .03, .004); g.box(1.9, 2.24, 0, 1.6, .02, .03, .006);
    for (const s of [-1, 1]) { chrome(); for (let i = 0; i < 6; i++) g.box(1.35 + i * .07, 1.62, s * (.765 - i * .012), .03, .34, .02, .005); }
    // bumper, tow pins, plate lamps
    chrome(); g.prism([[3.1, -1.2], [3.22, -1.12], [3.3, -.9], [3.3, .9], [3.22, 1.12], [3.1, 1.2], [3.02, 1.2], [3.02, -1.2]], .3, .76, 'xz', 24, .02); g.mat('#ffb04a', .3, 0, 0, 0, .5); for (const z of [-.95, -.7, .7, .95]) g.cyl(3.29, .53, z, .035, .03, .025, 'x', 10);
    // fenders over the steer tyres: tail, arch and nose are one outline that never crosses itself.
    // The arch sweeps down to a low nose behind the bumper; the inner side is buried in the hood
    // and the grille shell, and a dark wheelhouse stands behind the tyre
    const arc = (r, a0, a1, n) => { const o = []; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); o.push([1.92 + Math.cos(a) * r, WR + Math.sin(a) * r]); } return o; };
    const nose = []; for (let i = 0; i < 9; i++) { const u = i / 9, v = 1 - u, w = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u]; nose.push([0, 1].map(k => w[0] * [2.98, 1.0][k] + w[1] * [2.78, 1.02][k] + w[2] * [2.5, 1.086][k] + w[3] * [2.308, 1.197][k])); }
    const side = x => x < 1.2 ? lerp(.84, .78, (x - .72) / .48) : x < 2 ? lerp(.78, .66, (x - 1.2) / .8) : x < 2.86 ? lerp(.66, .53, (x - 2) / .86) : .555;      // the hood's half width
    for (const s of [-1, 1]) { red(); g.prism([[2.98, .62], ...nose, ...arc(.78, 1.05, 2.8, 14), [1.12, .67], [1.02, .585], [.87, .525], [.62, .5], [.62, .42], ...arc(.655, Math.PI + .15, .153, 20)], s * .5, s * 1.24, 'xy', 25, .03);
      g.lines = false; g.mat('#0b0c0e', .8); g.prism([[2.6, .56], ...arc(.7, .06, Math.PI - .06, 14), [1.24, .5]], s * .79, s * .805, 'xy', 30); g.lines = true;
      // the seam where the fender's top meets the hood, from the grille shell back to the cowl
      red(); const top = [...nose, ...arc(.78, 1.05, 2.3, 10)].map(([x, y]) => [x, y + .004, s * (side(x) + .006)]); for (let i = 1; i < top.length; i++) g.edge(top[i - 1], top[i]);
      // headlamp pods, each on a short pedestal clear of the fender
      chrome(); g.slab(2.82, 1.0, s * .93 - .07, 2.94, 1.15, s * .93 + .07, .01); g.box(2.9, 1.3, s * .93, .26, .32, .5, .012); g.mat('#f3f8ff', .2, 0, 0, 0, 1); for (const k of [-.115, .115]) g.cyl(3.028, 1.3, s * .93 + k, .092, .088, .014, 'x', 18); }
    // cab: sills, pillars, header, so the glass is really open
    red(); g.slab(-1.1, .98, -1.02, .74, 2.16, 1.02, .03);
    for (const s of [-1, 1]) { const a = s * .965, b = s * 1.03; g.prism([[.74, 2.1], [.62, 2.14], [.27, 2.82], [.42, 2.86], [.8, 2.18]], a, b, 'xy', 30, .008); g.prism([[-1.1, 2.1], [-.66, 2.1], [-.66, 2.84], [-1.1, 2.84]], a, b, 'xy', 30, .01); g.prism([[-1.1, 2.76], [.36, 2.76], [.3, 2.9], [-1.1, 2.92]], a, b, 'xy', 30, .01); }
    g.box(.77, 2.17, 0, .1, .07, 2.0, .015); g.loft([[[.44, 2.8, -1.02], [.44, 2.8, 1.02], [.36, 2.92, .98], [.3, 2.97, 0], [.36, 2.92, -.98]], [[-1.1, 2.82, -1.02], [-1.1, 2.82, 1.02], [-1.1, 2.96, .98], [-1.1, 3.02, 0], [-1.1, 2.96, -.98]]], { crease: 24 });
    dark(); g.rod([.79, 2.2, 0], [.42, 2.82, 0], .014, 6); g.slab(-1.09, 1.0, -.96, -1.02, 2.8, .96, .01); g.box(.5, 2.1, 0, .5, .12, 1.86, .04); g.box(-.55, 2.0, .48, .14, .9, .5, .05); g.box(-.3, 1.62, .48, .6, .16, .5, .05); g.box(-.55, 2.0, -.48, .14, .9, .5, .05);
    chrome(); g.prism([[.5, 2.74], [.92, 2.62], [.93, 2.65], [.47, 2.88]], -1.0, 1.0, 'xy', 30, .006);                                         // visor
    // door shut lines, handle, crimson-on-crimson swage
    g.mat('#3d0610', .6); for (const z of [1.032]) { g.box(-.68, 1.6, z, .012, 1.1, .004, .001); g.box(.62, 1.6, z, .012, 1.06, .004, .001); g.box(-.03, 1.07, z, 1.3, .012, .004, .001); } chrome(); g.box(-.52, 1.86, 1.045, .2, .035, .03, .01); g.box(-.03, 1.32, 1.034, 1.24, .03, .012, .004);
    // sleeper with its raked fairing
    red(); g.loft([[[-1.12, 1.0, -1.1], [-1.12, 1.0, 1.1], [-1.12, 3.0, 1.1], [-1.12, 3.12, .98], [-1.12, 3.12, -.98], [-1.12, 3.0, -1.1]], [[-1.75, 1.0, -1.12], [-1.75, 1.0, 1.12], [-1.75, 3.5, 1.12], [-1.75, 3.64, .98], [-1.75, 3.64, -.98], [-1.75, 3.5, -1.12]], [[-3.0, 1.0, -1.12], [-3.0, 1.0, 1.12], [-3.0, 3.82, 1.12], [-3.0, 3.96, .98], [-3.0, 3.96, -.98], [-3.0, 3.82, -1.12]]], { crease: 26 });
    chrome(); g.box(-2.05, 1.32, 1.128, 1.7, .03, .012, .004); g.box(-2.05, 1.06, 1.128, 1.7, .03, .012, .004); g.mat('#12202f', .06, .5, 0); g.prism([[-1.6, 2.3], [-2.3, 2.3], [-2.3, 2.75], [-1.6, 2.75]], 1.122, 1.13, 'xy', 30, .003); chrome(); g.tube([[-1.58, 2.28, 1.13], [-2.32, 2.28, 1.13], [-2.32, 2.77, 1.13], [-1.58, 2.77, 1.13]], .014, 6, true); g.mat('#3d0610', .6); g.box(-2.62, 1.75, 1.123, .5, .72, .004, .001);
    // stacks, air cleaners, tanks, steps
    for (const s of [-1, 1]) {
      chrome(); g.cyl(-3.22, 1.2, s * .98, .075, .075, 3.1, 'y', 18); g.cyl(-3.22, 1.5, s * .98, .115, .115, 1.5, 'y', 20); g.with(M.chain(M.move(-3.22, 4.28, s * .98), M.rz(.35)), () => g.cyl(0, 0, 0, .075, .078, .28, 'y', 18)); dark(); for (let i = 0; i < 9; i++) for (const k of [-1, 1]) g.box(-3.22 + k * .045, 1.68 + i * .14, s * 1.092, .03, .075, .012, .004);
      chrome(); g.cyl(.55, 1.72, s * 1.2, .165, .165, .62, 'y', 24); g.cyl(.55, 2.34, s * 1.2, .165, .09, .1, 'y', 24); g.cyl(.55, 1.62, s * 1.2, .09, .165, .1, 'y', 24); for (const y of [1.82, 2.2]) g.cyl(.55, y, s * 1.2, .172, .172, .03, 'y', 24);
      g.cyl(-2.75, .78, s * .92, .33, .33, 2.2, 'x', 30); dark(); for (const x of [-2.4, -1.65, -.9]) g.cyl(x, .78, s * .92, .336, .336, .05, 'x', 30); chrome(); g.cyl(-.98, 1.1, s * .92, .06, .06, .06, 'y', 12); g.mat('#8b95a1', .4, .8, 5); g.box(-.1, .5, s * 1.08, .74, .04, .24, .01); g.box(-.1, .8, s * 1.02, .74, .04, .2, .01); chrome(); g.slab(-.5, .44, s * 1.0 - .2, .3, .96, s * 1.0 - .1, .02);
      // mirrors
      g.tube([[.72, 2.62, s * 1.04], [.76, 2.72, s * 1.38], [.76, 1.84, s * 1.38], [.7, 1.8, s * 1.04]], .012, 6); g.box(.75, 2.3, s * 1.4, .05, .56, .2, .02);
      // amber row along the sleeper skirt
      g.mat('#ff9a2a', .3, 0, 0, 0, .62); for (let i = 0; i < 6; i++) g.box(-1.3 - i * .32, .97, s * 1.128, .07, .028, .012, .003);
    }
    // roof: amber markers, horns, aerial
    g.mat('#ff9a2a', .3, 0, 0, 0, .72); for (const z of [-.82, -.41, 0, .41, .82]) g.box(.2, 2.985 + (z ? 0 : .03), z, .11, .05, .07, .015); chrome(); for (const z of [-.55, .55]) { g.cyl(-.75, 3.06, z, .018, .024, .5, 'x', 10); g.cyl(-.25, 3.06, z, .024, .07, .16, 'x', 14); } dark(); g.rod([-.3, 2.9, 1.05], [-.5, 4.1, 1.1], .007, 5);
    // fifth wheel, rear lamps, flaps
    steel(); g.box(-4.1, 1.12, 0, .9, .07, .95, .02); for (const x of [-3.4, -4.7]) { dark(); g.cyl(x, WR, -.9, .1, .1, 1.8, 'z', 12); g.sph(x, WR, 0, .24, .24, .2, 14); } g.mat('#0b0c0e', .8); for (const s of [-1, 1]) g.box(-5.6, .56, s * .93, .02, .72, .6, .004); g.mat('#ff1a30', .3, 0, 0, 0, .6); for (const s of [-1, 1]) g.box(-5.72, .9, s * .6, .02, .09, .22, .01);
  }
  function trailer(g) {                                   // 48 ft dry van
    const F = -3.62, B = -17.6; g.mat('#c9d0d8', .3, .15, 3); g.slab(B, 1.22, -1.28, F, 4.05, 1.28, .03);
    g.mat('#aab4c0', .25, .85, 5); for (const y of [1.18, 4.03]) for (const s of [-1, 1]) g.box((F + B) / 2, y, s * 1.285, F - B + .02, .13, .05, .012); for (const x of [F + .0, B - .0]) for (const s of [-1, 1]) g.box(x, 2.62, s * 1.27, .1, 2.9, .07, .02); g.mat('#b7c0ca', .32, .3, 3); for (let i = 1; i < 28; i++) for (const s of [-1, 1]) g.box(B + i * .5, 2.62, s * 1.284, .05, 2.72, .012, .004);
    // crimson band and a raked flash
    g.mat('#a80f22', .2, 0, 3); g.box((F + B) / 2, 1.62, 1.2895, F - B - .1, .34, .008, .001); for (const [a, b] of [[-5.2, .7], [-6.35, .4], [-7.05, .2]]) g.prism([[a, 1.8], [a + b, 1.8], [a + b + 1.25, 3.94], [a + 1.25, 3.94]], 1.282, 1.2935, 'xy', 30);
    for (let i = 0; i < 34; i++) { g.mat(i % 2 ? '#dfe5ea' : '#d01a30', .3, 0, 0, 0, .1); g.box(B + .2 + i * .41, 1.17, 1.314, .3, .05, .003, .0008); }
    g.mat('#ff9a2a', .3, 0, 0, 0, .66); for (let i = 0; i <= 7; i++) for (const y of [1.3, 4.0]) g.box(F - .15 - i * 1.96, y, 1.3, .1, .045, .03, .008);
    g.mat('#101318', .6, .3, 0); g.slab(B + .2, .98, -.55, F - .3, 1.16, .55, .02); for (const x of [-15.1, -16.35]) { g.cyl(x, WR, -.95, .08, .08, 1.9, 'z', 12); g.box(x, .86, 0, .9, .16, 1.0, .03); } for (const s of [-1, 1]) { g.box(-7.0, .74, s * .62, .12, .8, .12, .015); g.box(-7.0, .33, s * .62, .3, .03, .26, .006); g.box(-17.2, .6, s * .95, .02, .66, .6, .004); }
    g.mat('#c9d0d8', .4, .1, 3); g.slab(-14.0, .52, 1.18, -8.0, 1.14, 1.22, .015); g.mat('#aab4c0', .3, .8, 5); g.box(-11, .5, 1.2, 6.0, .04, .05, .008);
  }

  S.scenes[5] = E => {
    const st = new S.Stage(E), moonD = [-.76, .25, -1];
    // the hero's moon: tonight's phase from the same reckoning (js/hero-scene.js), lit side tipped the same way; ?moon=0.xx forces one
    const mq = /[?&]moon=([\d.]+)/.exec(location.search), ph = fract(mq ? parseFloat(mq[1]) : (Date.now() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000 / 29.530588853) * TAU;
    st.env = { sky: 2, moon: moonD, sun: [Math.sin(ph) * Math.cos(.42), -Math.sin(ph) * Math.sin(.42), -Math.cos(ph)], mirror: 1.1, fog: [.0008, .0036, .0118, .0050] };
    st.look = { exp: 1, glow: .13, light: .05, dim: .5, near: .3, far: 1500, wire: 4.4 };

    const cab = st.add(tractor), van = st.add(trailer), glass = st.add(g => {
      g.mat('#0b1420', .05, 0, 0, .1); g.prism([[.79, 2.2], [.8, 2.21], [.44, 2.81], [.43, 2.8]], -.97, .97, 'xy'); for (const s of [-1, 1]) g.prism([[.6, 2.16], [.26, 2.76], [-.66, 2.76], [-.66, 2.16]], s * .985, s * .99, 'xy');
    }, { glass: true }), rimw = st.add(g => S.wheel(g, 0, 0, 0, WR, .27, '#dfe5ec', 1), { n: 20, live: true }), WP = [];
    for (const s of [-1, 1]) { WP.push([1.92, s * 1.0, s, 0]); for (const x of [-3.4, -4.7]) for (const k of [.76, 1.06]) WP.push([x, s * k, s, 1]); for (const x of [-15.1, -16.35]) for (const k of [.78, 1.08]) WP.push([x, s * k, s, 2]); } rimw.count = WP.length;
    const driver = st.person('driver', KIT.driver);

    // roadway, shoulders, joints
    st.add(g => { g.lines = false; g.mat('#2b2d31', .5, 0, 11); g.slab(-190, -.3, -6.6, 120, 0, 9, .001); g.slab(-190, -.3, -18.2, 120, 0, -8.6, .001); g.lines = true; g.mat('#d8dadd', .4, 0, 0); g.slab(-190, 0, 1.98, 120, .004, 2.12, .001); g.slab(-190, 0, -17.0, 120, .004, -16.86, .001); g.mat('#d9a02e', .4, 0, 0); g.slab(-190, 0, -5.62, 120, .004, -5.48, .001); g.slab(-190, 0, -9.6, 120, .004, -9.46, .001); });
    const dash = st.add(g => { g.mat('#d8dadd', .4, 0, 0); g.slab(-1.5, 0, -1.87, 1.5, .004, -1.73, .001); g.slab(-1.5, 0, -13.3, 1.5, .004, -13.16, .001); }, { n: 26, live: true });

    // one span of the bridge, drawn three times and run past the truck
    const span = st.add(g => {
      const conc = () => g.mat('#a39c90', .72, 0, 0), stay = (k) => g.mat('#d8a84c', .4, .2, 0, 0, .055 + .06 * k);
      // median barrier runs the length (drawn turned to the roadway)
      conc(); g.slab(-SPAN / 2, 0, -8.1, SPAN / 2, .62, -7.1, .05);
      // the pylon: slender below, flared at the saddle
      const ring = (y, a, b) => [[-a, y, -7.6 - b], [a, y, -7.6 - b], [a, y, -7.6 + b], [-a, y, -7.6 + b]]; g.mat('#c79a4e', .7, 0, 0, 0, .062); g.loft([ring(0, 1.7, 1.05), ring(8, 1.35, .95), ring(38, 1.15, .85), ring(43, 1.7, .9), ring(56, 1.55, .85), ring(57.5, 1.2, .7)], { crease: 20 });
      // eleven stays a side in two planes
      for (const d of [-1, 1]) for (const s of [-1, 1]) for (let i = 0; i < 11; i++) { const x = d * (14 + i * 9.4), y = 43.5 + i * 1.06; stay(1 - i / 11); g.rod([x, .4, -7.6 + s * .55], [d * 1.2, y, -7.6 + s * .5], .085, 7); g.mat('#8b95a1', .35, .8, 5); g.rod([x, .3, -7.6 + s * .55], V.mix([x, .4, -7.6 + s * .55], [d * 1.2, y, -7.6 + s * .5], .045), .13, 8); }
      // far rail and its posts
      g.mat('#8b95a1', .4, .7, 5); for (const y of [.55, .85, 1.12]) g.box(0, y, -18.05, SPAN, .07, .07, .01); for (let i = 0; i < 77; i++) g.box(-SPAN / 2 + i * 3, .56, -18.05, .09, 1.12, .12, .01); conc(); g.slab(-SPAN / 2, 0, -18.35, SPAN / 2, .28, -17.8, .03);
      // lamp standards on the far side
      for (let i = 0; i < 8; i++) { const x = -SPAN / 2 + (i + .5) * LAMP; g.mat('#59636f', .4, .7, 5); g.rod([x, .2, -18.2], [x, 8.4, -18.2], .1, 8, .06); g.tube(S.curve([[x, 8.3, -18.2], [x, 8.9, -17.8], [x, 9.0, -16.6]], 5), .045, 6); g.mat('#ffd08a', .3, 0, 0, 0, 1); g.box(x, 8.93, -16.4, .32, .08, .7, .02); g.mat('#3a3d42', .8); g.box(x, .002, -.0, .14, .004, 13.2, .001); g.box(x, .002, -13, .14, .004, 9, .001); }
    }, { n: 3, live: true });
    const cap = st.add(g => { g.mat('#ff2038', .4, 0, 0, 0, 1); g.sph(0, 57.9, -7.6, .3, .3, .3, 10); }, { n: 3, live: true });

    // river, wooded shore and the lights of Alton
    st.add(g => { g.lines = false; g.mat('#0a1420', .1, 0, 20); g.slab(-1100, -24, -640, 1100, -23, -20, .1); g.mat('#070b12', .95, 0, 18); const p = []; for (let i = 0; i <= 70; i++) p.push([-1100 + i * 31.4, -8 + 13 * hash(i * 1.7) + 26 * Math.pow(Math.max(0, Math.sin(i * .11 + .4)), 2)]); g.prism([[-1100, -24], ...p, [1100, -24]], -700, -640, 'xy', 30); });
    const NL = 260, town = st.add(g => { g.mat('#ffffff', .4, 0, 0, 0, 1); g.low = true; g.box(0, 0, 0, 1.5, 1.5, 1.5); g.mat('#ffffff', .4, 0, 0, 0, .3); g.box(0, -25, 14, .9, 22, .1); }, { n: NL, lines: false }); for (let i = 0; i < NL; i++) { const c = hash(i * 9.7), x = -1000 + 2000 * hash(i * 1.9); town.set(i, M.move(x, -19 + 24 * Math.pow(hash(i * 3.1), 2.2), -638), c > .85 ? [.7, .85, 1.2, .85] : c < .06 ? [1, .15, .2, .8] : [1, .68, .34, .55 + .5 * c]); }

    // oncoming traffic
    const cars = st.add(g => { g.mat('#1a2433', .2, .3, 3); g.loft([[-.86, .5], [-.9, .85], [-.72, .95], [.72, .95], [.9, .85], [.86, .5]].length ? [[2.2, .3, .72], [2.1, .28, .86], [.9, .28, .96], [-1.0, .28, .98], [-2.1, .3, .92]].map(([x, y0, y1]) => [[x, y0, -.88], [x, y1 - .1, -.9], [x, y1, -.76], [x, y1, .76], [x, y1 - .1, .9], [x, y0, .88]]) : [], { crease: 30 }); g.mat('#0a1018', .06, .5, 0); g.loft([[1.0, .94, .7, .8], [.35, 1.42, .56, .62], [-.9, 1.44, .56, .62], [-1.7, .96, .7, .8]].map(([x, y, w]) => [[x, .9, -.8], [x, y, -w], [x, y, w], [x, .9, .8]]), { crease: 30 }); g.mat('#f3f8ff', .2, 0, 0, 0, .95); for (const s of [-1, 1]) g.box(2.17, .62, s * .66, .05, .11, .26, .02); g.mat('#ff1a30', .3, 0, 0, 0, .7); for (const s of [-1, 1]) g.box(-2.1, .74, s * .7, .05, .09, .26, .02); for (const x of [-1.35, 1.35]) for (const s of [-1, 1]) S.wheel(g, x, .32, s * .82, .32, .2, '#aab4c0', 1); }, { n: 3, live: true });

    // lights: two lamps over the near lane take turns casting the truck's shadow
    const lampL = [0, 1].map(k => { const l = st.light({ pos: [0, 8.6, 4.4], dir: [0, -1, -.34], col: [1, .7, .4], i: 260, range: 26, cone: [66, 14] }); return l; });
    const farL = [0, 1].map(() => st.light({ pos: [0, 8.8, -16], dir: [0, -1, .3], col: [1, .68, .38], i: 190, range: 24, cone: [68, 16] }));
    const head = [-1, 1].map(() => st.light({ pos: [3.1, 1.3, 0], dir: [1, -.085, 0], col: [1, .95, .86], i: 190, range: 38, cone: [21, 4] })), dash1 = st.light({ pos: [.4, 2.32, .48], col: [1, .74, .46], i: 1.0, range: 2.2 });
    const moon = st.light({ sun: true, dir: V.mul(moonD, -1), col: [.42, .6, 1], i: .55 }), rimL = st.light({ pos: [11, 3.2, 5.4], col: [.56, .7, 1], i: 120, range: 22 }), fillA = st.light({ pos: [.5, 5.6, 8.6], col: [1, .8, .62], i: 62, range: 20 }), fillB = st.light({ pos: [-8.5, 5.4, 8.6], col: [1, .8, .62], i: 62, range: 18 }), amber = st.light({ pos: [-2, .7, 1.7], col: [1, .5, .12], i: 1.1, range: 4 }), onc = st.light({ pos: [0, .8, -12], dir: [-1, -.05, 0], col: [.95, .97, 1], i: 90, range: 26, cone: [28, 6] });

    st.cam = t => ({ eye: [8.0 - .9 * smooth(0, 16, t % 40) + .4 * Math.sin(t * .13) + .012 * Math.sin(t * 9), 1.62 + .12 * Math.sin(t * .11) + .008 * Math.sin(t * 13.7), 8.0 + .3 * Math.sin(t * .09)], at: [-.75, 2.02, -.3], fov: 33, focus: 9.6 });
    st.frame = t => {
      const v = 16.5, s = v * t + 62, bob = .008 * Math.sin(t * 7.3) + .006 * Math.sin(t * 11.9), roll = .0022 * Math.sin(t * 2.2); st.scroll = s;
      const T = M.chain(M.move(0, bob, .03 * Math.sin(t * .5)), M.rx(roll)); cab.set(0, T); glass.set(0, T); van.set(0, M.chain(M.move(0, .6 * bob, 0), M.rx(-roll * .7)));
      WP.forEach(([x, z, sd], i) => rimw.set(i, M.chain(M.move(x, WR, z), M.rz(-s / WR + i), M.ry(sd > 0 ? -Math.PI / 2 : Math.PI / 2))));
      for (let i = 0; i < 3; i++) { const x = (i - 1) * SPAN - ((s % SPAN) - SPAN / 2) + SPAN / 2 - SPAN * .5; span.set(i, M.move(x, 0, 0)); cap.set(i, M.move(x, 0, 0)); cap.glow(i, .25 + .75 * Math.pow(.5 + .5 * Math.sin(t * 2.2), 3)); }
      for (let i = 0; i < 26; i++) dash.set(i, M.move(-180 + i * 12 - (s % 12), 0, 0));
      const base = -((s % LAMP) - LAMP / 2) + LAMP / 2, nL = Math.floor(s / LAMP); lampL.forEach((l, k) => { let q = nL + k; const e = ((q % 2) + 2) % 2, L = lampL[e]; const x = (q + .5) * LAMP - s; L.pos = [x - (k ? 0 : 0), 8.6, 4.4]; L.on = smooth(LAMP * .98, LAMP * .5, Math.abs(x + 1)); });
      farL.forEach((l, k) => { const x = (nL + k + .5) * LAMP - s; l.pos = [x, 8.8, -16]; l.on = smooth(LAMP * .98, LAMP * .5, Math.abs(x + 1)); });
      head.forEach((l, i) => { l.pos = [3.12, 1.3 + bob, i ? .93 : -.93]; });
      const b = S.breath(t, 1), st1 = .05 * Math.sin(t * .9) + .03 * Math.sin(t * 2.3), wh = a => [.22 + .1 * Math.sin(a) * .5, 2.3 + bob + .19 * Math.sin(a) * .86, .48 + .19 * Math.cos(a)];
      driver.pose({ at: [-.4, 1.02 + bob, .48], yaw: Math.PI / 2, pel: [0, -.02, 0], lean: -.06, turn: -.05 + .3 * smooth(.55, .95, Math.sin(t * .42)) , nod: .02, hands: [{ world: wh(.5 + st1) }, { world: wh(2.6 + st1) }], bar: [{ world: [Math.cos(.5 + st1) * .45, Math.cos(.5 + st1), -Math.sin(.5 + st1)] }, { world: [Math.cos(2.6 + st1) * .45, Math.cos(2.6 + st1), -Math.sin(2.6 + st1)] }], elbows: [[-.8, -.8, -.1], [.8, -.8, -.1]], feet: [[-.13, .1, .72], [.13, .1, .7]], knees: [[-.2, 1, .6], [.2, 1, .6]] });

      let near = null; for (let i = 0; i < 3; i++) { const P = 9.5 + i * 2.1, k = fract(t / P + i * .37 + .2), x = 95 - 190 * k, z = i === 1 ? -14.9 : -11.4; cars.set(i, M.chain(M.move(x, 0, z), M.ry(Math.PI))); st.puff([x - 2.25, .66, z + .66], .5, [1.1, 1.15, 1.25], 0); st.puff([x - 2.25, .66, z - .66], .5, [1.1, 1.15, 1.25], 0); if (x > -8 && (near === null || x < near[0])) near = [x, z]; }
      onc.on = near ? smooth(70, 30, near[0]) : 0; if (near) onc.pos = [near[0] - 2.3, .8, near[1]];
      // flare on the headlamps, spray off the tyres, last of the rain. The flare is a flat sprite facing the
      // lens, so it stands nearer than the lamp; level with it, it would cut through the fender and bumper
      const lens = st.cam(t).eye; for (const z of [-.93, .93]) { const p = [3.08, 1.3 + bob, z], d = V.unit(V.sub(lens, p)); st.puff(V.add(p, V.mul(d, .42)), .285, [1.5, 1.55, 1.7], 0); st.puff(V.add(p, V.mul(d, 1.4)), .84, [.07, .08, .11], 0); }
      [[1.4, 1.1, 0], [-3.9, 1.15, 1], [-5.2, 1.15, 2], [-15.6, 1.15, 3], [-16.9, 1.15, 4]].forEach(([x, z, k]) => S.smoke(st, { n: k ? 13 : 8, t: t + k * 7, at: [x, .16, z], rise: .5, spread: .3, size: k ? .5 : .32, a: .08, life: .9, wind: [-7.5, 0, .7], tint: (p, u) => [.15 + .06 * (1 - u), .145, .15] }));
      const ey = st.cam(t).eye; for (let i = 0; i < 210; i++) { const L = .62, ph = t / L + hash(i * 3.3), k = Math.floor(ph), u = ph - k, q = i * 7.7 + k * 13.1, p = [ey[0] - 12 + 14 * hash(q) - v * .22 * u, ey[1] + 4.6 - 7 * u, ey[2] - 1.6 - 10 * hash(q + 2)]; if (p[1] < 0) continue; st.puff(p, .0032, [.17, .19, .24], 1, [-.09, -.2, 0]); }
      for (let i = 0; i < 60; i++) { const h = hash(i * 1.9 + Math.floor(t * 5 + hash(i) * 9) * 3.7); st.puff([-6 + 15 * h, .015, -1.6 + 7.4 * hash(h * 91 + i)], .012, [.2, .22, .28], 0); }
    };
    return st;
  };
})();
