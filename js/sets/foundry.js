/* 02 — Manufacturing Plants. A foundry pour: the crane holds the ladle, one hand on the
   tilt wheel, one on the skimmer, and the steel itself lights the hall. */
(() => {
  'use strict';
  const S = window.CIU_SETS, { V, M, TAU, KIT, clamp, smooth, lerp, hash } = S;
  const PIV = [.62, 2.02, 0], TILT = .93, PITCH = 1.34, CUP = [-.36, 1.0, 0], P = 19;

  function ladle(g) {                                     // origin on the trunnion axis, spout to -x
    const out = [[.0, -.72], [.4, -.72], [.47, -.7], [.5, -.62], [.585, .5], [.62, .52], [.62, .6], [.54, .6], [.5, .56], [.42, -.5], [0, -.54]];
    g.mat('#4b4644', .62, .55, 5); g.lathe(out, 40, 32);
    g.mat('#39302b', .85, .2, 5); for (const y of [-.4, .05, .34]) g.with(M.move(0, y, 0), () => { const r = .5 + (y + .62) * .076; g.lathe([[r, -.035], [r + .035, -.03], [r + .035, .03], [r, .035]], 40, 30); });
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.with(M.chain(M.ry(a), M.rz(-.076)), () => g.box(.565, .0, 0, .03, 1.0, .045, .006)); }
    // spout
    g.mat('#4b4644', .7, .4, 5); g.prism([[-.5, .3], [-.76, .5], [-.79, .62], [-.52, .6]], -.13, .13, 'xy', 30, .012);
    g.mat('#201a17', .95); g.prism([[-.42, .52], [-.8, .625], [-.8, .635], [-.42, .62]], -.075, .075, 'xy', 30);
    // crimson trunnion plates and the pins
    g.mat('#a3172c', .38, .1, 3); for (const s of [-1, 1]) { g.box(0, 0, s * .555, .5, .42, .06, .015); g.mat('#8c96a2', .3, .9, 5); g.cyl(0, 0, s * .56, .085, .085, s * .26, 'z', 20); g.mat('#a3172c', .38, .1, 3); }
  }
  function flask(g) {                                     // sand mould in its steel box, standing on the rollers
    g.mat('#4a4f57', .55, .6, 5); for (const z of [-.42, .42]) g.box(0, .27, z, 1.12, .5, .05, .01); for (const x of [-.54, .54]) g.box(x, .27, 0, .05, .5, .84, .01);
    g.mat('#5d646e', .5, .6, 5); for (const y of [.03, .27, .51]) for (const z of [-.455, .455]) g.box(0, y, z, 1.18, .045, .035, .008); for (const x of [-.36, 0, .36]) for (const z of [-.46, .46]) g.box(x, .27, z, .04, .46, .03, .006);
    g.mat('#8c96a2', .35, .9, 5); for (const x of [-.6, .6]) g.rod([x - .03, .3, -.2], [x - .03, .3, .2], .018, 8);
    g.mat('#3d352e', .98, 0, 18); g.slab(-.52, .3, -.4, .52, .5, .4, .02);
    g.mat('#7a6a58', .95, 0, 18); g.with(M.move(0, .49, 0), () => g.lathe([[.11, 0], [.17, .0], [.15, .1], [.1, .1], [.075, .03]], 22, 40));
    for (const [x, z] of [[-.34, .22], [.34, -.2], [.32, .24]]) g.with(M.move(x, .49, z), () => g.lathe([[.03, 0], [.055, 0], [.045, .05], [.028, .05]], 12, 40));
  }

  S.scenes[1] = E => {
    const st = new S.Stage(E);
    st.env = { mirror: .9, fog: [.0008, .0036, .0118, .030] };
    st.look = { exp: 1, glow: .16, light: .16, dim: .34, far: 70, wire: 4.4 };

    st.add(g => {
      g.lines = false; g.mat('#35332f', .4, 0, 1, .8); g.slab(-24, -.2, -20, 24, 0, 12, .001); g.lines = true;
      // crane columns and runway
      for (let i = -3; i <= 3; i++) { const x = i * 5.2 + 1.1; g.mat('#2a3547', .55, .4, 3); g.ibeam([x, 0, -7], [x, 8.4, -7], .5, .36, .03, .02, [0, 0, 1]); g.box(x, .05, -7, .8, .1, .8, .01); g.bar([x, 6.4, -6.8], [x, 7.1, -6.0], .16, .16); g.mat('#d9a02e', .5, 0, 3); g.box(x, .75, -6.73, .37, 1.4, .02, .004); g.mat('#12151a', .6); for (let k = 0; k < 3; k++) g.with(M.chain(M.move(x, .35 + k * .42, -6.715), M.rz(.7)), () => g.box(0, 0, 0, .38, .1, .012, .002)); }
      g.mat('#2a3547', .5, .4, 3); g.ibeam([-20, 7.2, -6.1], [20, 7.2, -6.1], .7, .36, .03, .02);
      g.mat('#59636f', .4, .8, 5); g.box(0, 7.59, -6.1, 40, .08, .07, .01);
      // the back wall below its band of windows
      g.mat('#2c2f36', .85, 0, 8); g.slab(-24, 0, -12.4, 24, 5.1, -12, .01); g.mat('#1d2736', .7, .3, 7, 0); g.slab(-24, 9.4, -12.4, 24, 13, -12, .01);
      for (let i = -9; i <= 9; i++) i % 3 === 0 ? g.box(i * 2.4 + 1.2, 7.25, -12.2, 2.7, 4.3, .4, .01) : g.box(i * 2.4, 7.25, -12.2, .34, 4.3, .4, .01); g.mat('#3a4658', .5, .5, 5); for (let i = -30; i <= 30; i++) g.box(i * .8, 7.25, -12.1, .05, 4.3, .06, .004); for (let k = 0; k < 5; k++) g.box(0, 5.5 + k * .86, -12.1, 46, .05, .06, .004);
    });
    st.add(g => { g.lines = false; g.mat('#0d1420', .8); g.slab(-24, 12.8, -13, 24, 13, 12, .01); }, { mirror: false });
    st.add(g => { g.mat('#4f78b5', .5, 0, 0, 0, .075); g.slab(-24, 5.1, -12.6, 24, 9.4, -12.55, .001); }, { lines: false });   // night glass

    // the melting furnace behind, on its platform
    st.add(g => {
      g.with(M.move(-5.1, 0, -7.4), () => {
        g.mat('#2e3846', .5, .4, 3); g.box(0, .55, .4, 5.0, 1.1, 3.0, .03); g.mat('#4b535e', .6, .6, 5); g.box(0, 1.13, .6, 5.3, .06, 3.6, .01);
        g.with(M.move(0, 1.16, 0), () => { g.mat('#6d2028', .45, .15, 3); g.lathe([[0, 0], [1.24, 0], [1.3, .08], [1.3, 1.7], [1.22, 1.86], [1.0, 1.98], [.55, 2.12], [0, 2.16]], 40, 30); g.mat('#4b535e', .5, .7, 5); for (const y of [.35, .95, 1.55]) g.with(M.move(0, y, 0), () => g.lathe([[1.3, -.06], [1.38, -.05], [1.38, .05], [1.3, .06]], 40, 30)); for (const [x, z] of [[0, .4], [-.36, -.2], [.36, -.2]]) { g.mat('#1d2027', .7, .2, 5); g.cyl(x, 2.05, z, .13, .13, 2.6, 'y', 16); g.mat('#8c96a2', .4, .8, 5); g.cyl(x, 2.9, z, .2, .2, .22, 'y', 16); } });
        g.mat('#22262d', .8, .3, 5); g.box(.12, 1.95, 1.27, .92, .74, .16, .02);
        g.mat('#d9a02e', .45, 0, 3); for (const y of [1.62, 2.08]) { g.rod([-2.6, y, 2.35], [-.7, y, 2.35], .022, 8); g.rod([1.0, y, 2.35], [2.6, y, 2.35], .022, 8); } for (const x of [-2.6, -1.65, -.7, 1.0, 1.8, 2.6]) g.rod([x, 1.16, 2.35], [x, 2.1, 2.35], .022, 8);
        g.mat('#4b535e', .6, .5, 5); for (let i = 0; i < 5; i++) g.box(.15, .2 + i * .22, 3.25 - i * .22, 1.4, .04, .26, .006);
      });
      // ducting
      g.mat('#39434f', .45, .7, 5); g.tube(S.curve([[-5.1, 5.6, -7.4], [-5.1, 7.4, -7.6], [-3.2, 8.6, -8], [2, 8.8, -8], [12, 8.8, -8]], 8), .42, 18);
      // racks of castings and a slag pot
      g.with(M.move(4.9, 0, -4.4), () => { g.mat('#2e3846', .5, .4, 3); for (const x of [-1.5, 1.5]) for (const z of [-.5, .5]) g.box(x, 1.1, z, .1, 2.2, .1, .01); for (const y of [.35, 1.15, 1.95]) { g.mat('#3a4658', .5, .4, 3); g.box(0, y, 0, 3.1, .08, 1.1, .01); g.mat('#6a5f58', .55, .7, 5); for (let i = 0; i < 6; i++) g.with(M.move(-1.2 + i * .48, y + .05, 0), () => g.lathe([[0, 0], [.2, 0], [.2, .1], [.11, .13], [.11, .34], [.06, .36], [0, .36]], 18, 34)); } });
    });
    st.add(g => { g.mat('#ffffff', .5, 0, 10, .74, 1); g.box(-4.98, 1.95, -6.03, .74, .56, .02, .005); }, { lines: false });

    // the pouring line
    st.add(g => {
      g.mat('#3b424c', .5, .7, 5); for (const z of [-.3, .3]) g.ibeam([-9, .3, z], [9, .3, z], .2, .12, .014, .01); for (let i = -14; i <= 14; i++) { g.mat('#3b424c', .5, .7, 5); if (i % 2 === 0) g.box(i * .62, .1, 0, .1, .2, .74, .01); g.mat('#8c96a2', .28, .95, 5); g.cyl(i * .62 + .3, .42, -.38, .045, .045, .76, 'z', 12); }
    });
    const NF = 11, flasks = st.add(flask, { n: NF, live: true }), cups = st.add(g => { g.mat('#ffffff', .5, 0, 10, 1, 1); g.lines = false; g.cyl(0, .56, 0, .098, .098, .014, 'y', 18); for (const [x, z] of [[-.34, .22], [.34, -.2], [.32, .24]]) g.cyl(x, .515, z, .032, .032, .012, 'y', 10); }, { n: NF, live: true });

    // crane tackle, bail and ladle
    const tackle = st.add(g => {
      g.mat('#b3152d', .3, .05, 3); g.prism([[-.36, 1.62], [.36, 1.62], [.42, 1.76], [.42, 2.2], [.3, 2.42], [-.3, 2.42], [-.42, 2.2], [-.42, 1.76]], -.2, .2, 'xy', 30, .03);
      g.mat('#d9a02e', .4, 0, 3); g.box(0, 1.98, .206, .6, .14, .012, .003); g.mat('#12151a', .6); for (let i = 0; i < 5; i++) g.with(M.chain(M.move(-.24 + i * .12, 1.98, .213), M.rz(-.5)), () => g.box(0, 0, 0, .05, .15, .008, .001));
      g.mat('#8c96a2', .35, .9, 5); for (const x of [-.22, -.12, .12, .22]) for (const z of [-.07, .07]) g.rod([x, 2.4, z], [x, 11, z], .011, 6); g.cyl(0, 2.05, -.23, .3, .3, .06, 'z', 24);
      g.mat('#39414c', .4, .85, 5); g.tube(S.curve([[0, 1.66, 0], [0, 1.46, 0], [.19, 1.32, 0], [.23, 1.09, 0], [.1, .9, 0], [-.1, .9, 0], [-.22, 1.05, 0], [-.21, 1.2, 0]], 6), t => .062 - .03 * smooth(.6, 1, t), 12);
      // bail
      g.mat('#8f1428', .4, .1, 3); g.box(0, 1.03, 0, .2, .2, 1.72, .03); for (const s of [-1, 1]) { g.box(0, .46, s * .76, .19, 1.2, .075, .02); g.cyl(0, 0, s * .72, .19, .19, s * .1, 'z', 24); }
      // gear case and shaft to the tilt wheel
      g.mat('#2c3440', .4, .4, 3); g.box(0, 0, .9, .44, .46, .16, .04); g.mat('#8c96a2', .3, .9, 5); g.rod([.12, -.06, .98], [.86, -.48, 1.18], .022, 10);
    });
    const pot = st.add(ladle), bath = st.add(g => { g.mat('#ffffff', .5, 0, 10, .97, 1); g.lines = false; g.with(M.scale(1.25, 1, 1), () => g.cyl(0, 0, 0, .4, .4, .012, 'y', 30)); });
    const wheel = st.add(g => { g.mat('#d9a02e', .35, 0, 3); const p = []; for (let i = 0; i < 28; i++) { const a = i / 28 * TAU; p.push([Math.cos(a) * .27, Math.sin(a) * .27, 0]); } g.tube(p, .018, 8, true); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; g.rod([0, 0, 0], [Math.cos(a) * .27, Math.sin(a) * .27, 0], .012, 6); } g.cyl(0, 0, -.03, .045, .045, .06, 'z', 12); g.rod([.2, .18, 0], [.2, .18, .11], .015, 8); });
    const lip = th => { const c = Math.cos(th), s = Math.sin(th), a = -.8, b = .63; return [PIV[0] + a * c - b * s, PIV[1] + a * s + b * c, 0]; };
    const L1 = lip(TILT), tongue = st.add(g => { g.mat('#ffffff', .5, 0, 10, 1, 1); g.lines = false; g.with(M.chain(M.move(-.58, .632, 0), M.rz(-.02)), () => g.box(0, 0, 0, .46, .03, .13, .012)); }), stream = st.add(g => { g.mat('#ffffff', .5, 0, 10, 1, 1); g.lines = false; const p = []; for (let i = 0; i <= 14; i++) { const u = i / 14, y = L1[1] + .01 + (CUP[1] - L1[1]) * u; p.push([lerp(L1[0] + .06, CUP[0], Math.sqrt(u)), y, 0]); } g.tube(p, u => .05 - .02 * u, 12); });

    // tools and floor clutter
    const skim = st.add(g => { g.mat('#6d7681', .4, .9, 5); g.rod([0, 0, 0], [0, 0, 2.9], .014, 8); g.mat('#3a3330', .8, .4, 5); g.with(M.move(0, 0, 2.9), () => g.box(0, -.01, .05, .2, .018, .13, .004)); });
    st.add(g => {
      g.with(M.move(2.9, 0, 1.9), () => { g.mat('#3c3f45', .7, .5, 5); g.lathe([[0, .1], [.3, .1], [.36, .16], [.5, .72], [.56, .74], [.56, .8], [.47, .8], [.36, .3], [0, .26]], 30, 32); g.mat('#59636f', .5, .7, 5); for (const s of [-1, 1]) g.box(s * .55, .5, 0, .2, .14, .14, .02); });
      g.with(M.chain(M.move(-3.7, 0, 1.6), M.ry(.4)), () => { S.pallet(g); g.mat('#6a5f58', .5, .75, 5); for (let y = 0; y < 3; y++) for (let i = 0; i < 4; i++) g.with(M.move(0, .2 + y * .11, 0), () => y % 2 ? g.box(0, 0, -.36 + i * .24, 1.1, .1, .17, .02) : g.box(-.42 + i * .28, 0, 0, .19, .1, .94, .02)); });
      g.mat('#20242b', .6, .3, 0); g.tube(S.curve([[1.6, .03, 4.2], [2.3, .03, 3.4], [3.4, .03, 3.3], [4.3, .03, 2.4], [6, .03, 2.6]], 8), .03, 8);
    });
    const pendant = st.add(g => { g.mat('#d9a02e', .4, 0, 3); g.box(0, 0, 0, .1, .27, .08, .02); g.mat('#12151a', .5); for (let i = 0; i < 4; i++) g.cyl(0, .08 - i * .055, .04, .016, .014, .014, 'z', 10); g.mat('#ff2038', .4, 0, 0, 0, .5); g.cyl(0, .115, .04, .01, .01, .012, 'z', 8); g.mat('#12151a', .6); g.tube(S.hang([0, .13, 0], [-.5, 6.2, -.3], .02), .013, 6); });

    const skimmer = st.person('founder', KIT.founder), teemer = st.person('founder', KIT.founder), melter = st.person('melter', KIT.melter);

    const pour = st.light({ pos: [CUP[0] + .1, 1.42, .02], col: [1, .36, .085], i: 62, range: 24, dir: [-.12, -.22, 1] });
    const mouth = st.light({ pos: [.02, 2.46, 0], col: [1, .33, .07], i: 17, range: 12 }), oven = st.light({ pos: [-4.9, 1.95, -5.4], dir: [.1, -.2, 1], col: [1, .3, .06], i: 40, range: 12, cone: [80, 20] });
    const moon = st.light({ sun: true, dir: [.34, -.62, .7], col: [.32, .52, .95], i: .9 });
    st.light({ pos: [6.5, 6.4, 5.5], dir: [-.62, -.6, -.55], col: [.42, .62, 1], i: 120, range: 24, cone: [40, 12] });
    st.light({ pos: [-7, 4.5, 4], col: [.25, .4, .8], i: 16, range: 16 });
    const cool = [1, 2, 3].map(() => st.light({ pos: [0, 1.2, 0], col: [1, .22, .03], i: 2, range: 5 }));

    st.cam = t => ({ eye: [-2.9 + .55 * Math.sin(t * .12), 1.92 + .1 * Math.sin(t * .1), 7.7 - .35 * Math.sin(t * .08)], at: [.1, 1.62, -.1], fov: 32, focus: 7.9 });
    st.frame = t0 => {
      const t = t0 + 2.2, u = t % P, n = Math.floor(t / P), pourK = u > 1.5 && u < 15.3, w = pourK ? smooth(1.5, 2.1, u) * (1 - smooth(14.7, 15.3, u)) : 0;
      const th = TILT * (smooth(.2, 1.7, u) * (1 - smooth(15, 16.6, u))) - .06 * (1 - w) + .012 * Math.sin(t * 2.1) + .05 * smooth(2, 15, u) * w, sway = .008 * Math.sin(t * 1.3);
      tackle.set(0, M.chain(M.move(PIV[0] + sway, PIV[1], 0))); pot.set(0, M.chain(M.move(PIV[0] + sway, PIV[1], 0), M.rz(th))); bath.set(0, M.chain(M.move(PIV[0] + sway - .16 * Math.sin(Math.max(0, th)), PIV[1] + .4 - .34 * Math.sin(Math.max(0, th)), 0))); bath.on = th < .6;
      tongue.on = w > .01; tongue.set(0, M.chain(M.move(PIV[0] + sway, PIV[1], 0), M.rz(th)));
      const wc = [PIV[0] + .92, PIV[1] - .5, 1.21], wa = -th * 5; wheel.set(0, M.chain(M.move(...wc), M.ry(1.32), M.rz(wa)));
      stream.on = w > .01; stream.set(0, M.chain(M.move(CUP[0], 0, 0), M.scale(1, 1, 1), M.scale(.35 + .65 * w + .05 * Math.sin(t * 17), 1, .35 + .65 * w), M.move(-CUP[0], 0, 0)));
      const ind = smooth(16.9, 18.7, u), x0 = CUP[0] - ind * PITCH;
      for (let i = 0; i < NF; i++) { const k = i - 6, x = x0 + k * PITCH; flasks.set(i, M.move(x, .44, 0)); cups.set(i, M.move(x, .44, 0));
        const age = k > 0 ? -1 : k === 0 ? (u > 1.5 ? 0 : -1) : (-k - 1) * P + Math.max(0, u - 15) + 3.5; cups.glow(i, age < 0 ? 0 : k === 0 ? (u < 15 ? smooth(1.5, 2.2, u) : 1 - (u - 15) * .02) : Math.max(.18, .96 - age * .0095)); }
      cool.forEach((l, i) => { l.pos = [x0 - (i + 1) * PITCH, 1.25, .1]; l.i = 3.4 - i * .95; });
      const fl = .84 + .1 * Math.sin(t * 23) * Math.sin(t * 7.1) + .08 * Math.sin(t * 41); pour.on = Math.max(.1, w) * fl; pour.pos[1] = 1.4 + .04 * Math.sin(t * 19); mouth.on = .55 + .45 * w * fl; oven.on = .86 + .14 * Math.sin(t * 9) * Math.sin(t * 4.3);

      const b1 = S.breath(t, 1), b2 = S.breath(t, 2), b3 = S.breath(t, 3), work = Math.sin(t * 1.15) * w;
      // skimmer man: long rake to the lip, weight on the front foot
      const A = [-2.42, 0, .98], tip = V.add(L1, [-.12 + .05 * work, .1 + .03 * work, .1]), h1 = [-1.8 + .03 * work, 1.23 + .02 * work, 1.1], ax = V.unit(V.sub(tip, h1)), h0 = V.mad(h1, ax, -.58);
      skimmer.pose({ at: A, yaw: 1.9, pel: [b1.s, -.07 + b1.y, .05 + .03 * work], lean: .2 + .04 * work, twist: -.42, turn: .4, nod: .0, hands: [{ world: h0 }, { world: h1 }], bar: [{ world: ax }, { world: ax }], elbows: [[-.9, -.5, -.6], [.6, -.9, -.1]], feet: [[-.16, 0, -.28], [.15, 0, .3]], foot: [[-.5, 0], [.05, 0]] });
      { const sx = V.unit(V.cross([0, 1, 0], ax)); skim.set(0, M.frame(V.mad(h0, ax, -.35), sx, V.cross(ax, sx), ax)); }
      // teemer: both hands on the wheel, walking it round
      const gp = a => V.add(wc, [Math.cos(1.32) * Math.cos(a) * .27 + .03, Math.sin(a) * .27, -Math.sin(1.32) * Math.cos(a) * .27]), tw = Math.sin(wa) * .25;
      const tan = a => ({ world: [-Math.cos(1.32) * Math.sin(a), Math.cos(a), Math.sin(1.32) * Math.sin(a)] });
      teemer.pose({ at: [2.12, 0, 1.42], yaw: -1.72, pel: [b2.s, -.028 + b2.y, .02], lean: .12, bar: [tan(.5 + tw), tan(2.6 + tw)], twist: tw * .4, turn: .12, nod: -.02, hands: [{ world: gp(.5 + tw) }, { world: gp(2.6 + tw) }], elbows: [[-.9, -.6, -.2], [.9, -.6, -.2]], feet: [[-.15, 0, .14], [.15, 0, -.14]] });
      // melter with the crane pendant, watching the lip
      const pd = [3.36, 1.22, -.7]; pendant.set(0, M.chain(M.move(...pd), M.ry(-1.0)));
      melter.pose({ at: [3.6, 0, -.98], yaw: -1.25, pel: [b3.s, -.008 + b3.y, 0], bar: [{ world: [0, 1, 0] }, { world: [0, 1, 0] }], twist: .1, turn: .08 + b3.r, nod: -.08, hands: [{ world: V.add(pd, [.03, -.03, .0]) }, { world: V.add(pd, [.06, -.08, .1]) }], feet: [[-.13, 0, .06], [.15, 0, -.08]] });

      if (w > .02) {
        S.sparks(st, { n: Math.round(300 * w), t, at: [CUP[0], CUP[1] + .04, 0], speed: 2.5, lift: 1.3, life: 1.05, gain: 1.15, size: .0055, col: [11, 3.6, .55] });
        S.sparks(st, { n: 40, t: t + 50, at: L1, speed: .8, lift: .6, life: 1.0, size: .005, dir: [-.3, .2, 0], col: [10, 3.2, .5] });
        st.puff([CUP[0], CUP[1] + .06, .05], .5, [1.7 * w * fl, .52 * w * fl, .09 * w], 0); st.puff([CUP[0], CUP[1] + .05, .05], .2, [6 * w, 2.4 * w, .5 * w], 0);
      }
      const warm = p => { const d = V.len(V.sub(p, [CUP[0], 1.5, 0])), k = Math.max(w, .25) / (.5 + d * d * .42); return [.018 + .62 * k, .024 + .2 * k, .042 + .045 * k]; };
      S.smoke(st, { n: 16, t, at: [CUP[0], 1.1, 0], rise: .62, spread: .4, size: .5, a: .3, life: 5.5, wind: [.1, 0, -.06], tint: warm });
      S.smoke(st, { n: 14, t: t + 9, at: [PIV[0], 2.8, 0], rise: .5, spread: .6, size: .6, a: .28, life: 6, wind: [.12, 0, -.08], tint: warm });
      for (let k = 1; k < 5; k++) { const x = x0 - k * PITCH; S.smoke(st, { n: 5, t: t + k * 3, at: [x, 1.05, 0], rise: .34, spread: .16, size: .22, a: .2, life: 4, wind: [.05, 0, -.03], tint: (p, q) => [.05 + .22 * (1 - q) / k, .04 + .06 * (1 - q) / k, .05] }); if (k < 3) { const f = .6 + .4 * Math.sin(t * 13 + k * 2); st.puff([x, 1.06, .02], .12, [1.6 * f / k, .42 * f / k, .06], 0); } }
      for (let i = 0; i < 40; i++) { const q = hash(i) * 40 + t * (.1 + .1 * hash(i + 9)); st.puff([-5 + 10 * hash(i * 1.7) + .5 * Math.sin(q), .4 + (q * .7) % 5, 4 - 9 * hash(i * 2.9)], .008 + .01 * hash(i * 4.1), i % 3 ? [.3, .11, .03] : [.1, .15, .26], 0); }
    };
    return st;
  };
})();
