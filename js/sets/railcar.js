/* 04 — Rail-Car Restoration. One boxcar, two lives: rust on the right, fresh crimson on
   the left, and the painter moving the line between them while a welder mends the sill. */
(() => {
  'use strict';
  const S = window.CIU_SETS, { V, M, TAU, KIT, clamp, smooth, lerp, hash } = S;
  const HL = 6.3, HW = 1.5, Y0 = 1.12, Y1 = 3.86, RED = '#a5131c';

  function truckFrame(g) {                                // one freight truck, wheels along x, centred on y = 0 at the rail
    const iron = () => g.mat('#4a4644', .62, .5, 5), W = [-.84, .84];
    for (const x of W) { for (const s of [-1, 1]) g.with(M.chain(M.move(x, .42, s * .72), M.rx(Math.PI / 2 * s)), () => { g.mat('#5a5654', .45, .75, 5); g.lathe([[0, .02], [.1, .06], [.13, .03], [.3, .0], [.37, .055], [.42, .06], [.425, -.03], [.455, -.045], [.45, -.075], [.38, -.075], [.3, -.05], [0, -.05]], 34, 28); }); g.mat('#3a3735', .5, .7, 5); g.cyl(x, .42, -.95, .075, .075, 1.9, 'z', 14); }
    for (const s of [-1, 1]) {
      iron(); const z = s * .98;
      g.prism([[-1.12, .36], [-1.12, .56], [-.86, .64], [-.42, .7], [.42, .7], [.86, .64], [1.12, .56], [1.12, .36], [.62, .36], [.36, .22], [-.36, .22], [-.62, .36]], z - .07, z + .07, 'xy', 30, .02);
      g.mat('#0c0c0e', .9); for (const x of [-.55, .55]) g.prism([[x - .16, .44], [x + .16, .44], [x + .1, .59], [x - .1, .59]], z + s * .071, z + s * .074, 'xy', 30); g.box(0, .455, z + s * .072, .5, .3, .004, .001);
      g.mat('#6b6663', .45, .7, 5); for (const x of [-.16, 0, .16]) { const p = []; for (let i = 0; i <= 44; i++) { const a = i / 44 * TAU * 4.5; p.push([x + Math.cos(a) * .062, .33 + i / 44 * .26, z + s * .02 + Math.sin(a) * .05]); } g.tube(p, .014, 6); }
      iron(); for (const x of W) { g.box(x, .43, z + s * .02, .26, .26, .2, .03); g.mat('#8b8683', .4, .8, 5); g.cyl(x, .43, z + s * .12, .1, .08, s * .035, 'z', 16); iron(); }
    }
    iron(); g.box(0, .52, 0, .34, .2, 1.9, .03); g.cyl(0, .6, 0, .2, .2, .2, 'y', 18);
  }

  S.scenes[3] = E => {
    const st = new S.Stage(E);
    st.env = { mirror: .8, fog: [.0008, .0036, .0118, .022] };
    st.look = { exp: 1, glow: .14, light: .06, dim: .42, far: 80, wire: 4.4 };

    // the shop
    st.add(g => {
      g.lines = false; g.mat('#4c4a47', .42, 0, 1, .8); g.slab(-26, -.3, -22, 26, 0, 13, .001); g.lines = true;
      for (const z0 of [0, -6.4]) for (const s of [-1, 1]) { g.mat('#1a1a1c', .9); g.slab(-26, .001, z0 + s * .72 - .12, 26, .004, z0 + s * .72 + .1, .001); g.mat('#9aa3ad', .22, .95, 5); g.slab(-26, .0, z0 + s * .72 - .035, 26, .035, z0 + s * .72 + .035, .008); }
      g.mat('#4a3229', .86, 0, 8); g.slab(-26, 0, -10.9, 26, 2.7, -10.5, .01); g.slab(-26, 9.3, -10.9, 26, 13, -10.5, .01);
      for (let i = -5; i <= 5; i++) { const x = i * 4.4 + .9; g.mat('#4a3229', .86, 0, 8); g.slab(x - .8, 2.7, -10.9, x + .8, 9.3, -10.5, .01); g.mat('#20304a', .5, .4, 3); g.ibeam([x, 0, -9.9], [x, 9, -9.9], .4, .3, .025, .016, [0, 0, 1]); g.bar([x, 7.9, -9.7], [x, 9.1, -8.4], .13, .13); }
      g.mat('#33415a', .5, .5, 5); for (let i = -5; i < 5; i++) { const x = i * 4.4 + 3.1; for (let k = -2; k <= 2; k++) g.box(x + k * .55, 6, -10.7, .055, 6.6, .07, .005); for (let k = 0; k < 7; k++) g.box(x, 2.9 + k * 1.02, -10.7, 2.8, .055, .07, .005); g.mat('#8a8078', .8); g.box(x, 2.72, -10.42, 3, .1, .3, .01); g.mat('#33415a', .5, .5, 5); }
      g.mat('#20304a', .5, .4, 3); g.ibeam([-26, 8.7, -8.5], [26, 8.7, -8.5], .7, .34, .03, .02);
    });
    st.add(g => { g.lines = false; g.mat('#0e1520', .8); g.slab(-26, 12.6, -22, 26, 12.8, 13, .01); }, { mirror: false });
    const tr = st.add(g => { g.mat('#22314a', .55, .4, 3); g.with(M.ry(Math.PI / 2), () => S.truss(g, 24, 1.2, 14)); }, { n: 9, mirror: false }); for (let i = 0; i < 9; i++) tr.set(i, M.move(-16.7 + i * 4.4, 9.4, 1));
    st.add(g => { g.mat('#5a86c8', .5, 0, 0, 0, .085); g.lines = false; g.slab(-26, 2.7, -11.0, 26, 9.3, -10.95, .001); });

    // the boxcar
    st.add(g => {
      g.whole = true; const body = () => g.mat(RED, .2, 0, 6), sheet = () => g.mat(RED, .2, 0, 6);
      sheet(); g.slab(-HL, Y0, -HW, HL, Y1, HW, .015);
      body(); g.slab(-HL - .02, Y0 - .16, HW - .1, HL + .02, Y0 + .06, HW + .06, .012); g.slab(-HL - .02, Y0 - .16, -HW - .06, HL + .02, Y0 + .06, -HW + .1, .012);
      g.slab(-HL - .02, Y1 - .1, HW - .05, HL + .02, Y1 + .05, HW + .075, .015);
      // hat-section posts, rivets and the diagonal end panels
      for (let i = 0; i <= 16; i++) { const x = -HL + .06 + i * (2 * HL - .12) / 16; if (Math.abs(x) < 1.35) continue; body(); g.box(x, (Y0 + Y1) / 2, HW + .03, .1, Y1 - Y0 - .1, .06, .014); g.box(x, (Y0 + Y1) / 2, HW + .007, .2, Y1 - Y0 - .1, .014, .004); for (let k = 0; k < 13; k++) for (const s of [-1, 1]) g.sph(x + s * .078, Y0 + .18 + k * .2, HW + .013, .013, .013, .009, 6); }
      // sliding door, its rails, latch and rollers
      body(); g.slab(-1.2, Y0 + .02, HW + .03, 1.2, Y1 - .16, HW + .085, .012); for (const y of [Y0 + .34, Y0 + .95, Y0 + 1.56, Y0 + 2.17]) g.box(0, y, HW + .1, 2.3, .11, .045, .016); for (const x of [-1.14, 1.14]) g.box(x, (Y0 + Y1) / 2 - .05, HW + .1, .09, Y1 - Y0 - .26, .05, .014);
      g.slab(-1.3, Y1 - .2, HW + .05, 3.9, Y1 - .13, HW + .13, .01); g.slab(-1.3, Y0 - .02, HW + .06, 3.9, Y0 + .035, HW + .14, .01); for (const x of [-.8, .8]) g.cyl(x, Y0 + .1, HW + .08, .06, .06, .05, 'z', 12); g.box(1.02, Y0 + 1.25, HW + .13, .07, .7, .035, .01); g.box(1.02, Y0 + 1.25, HW + .16, .16, .06, .04, .01);
      // ladder, grab irons and stirrups at both ends
      for (const e of [-1, 1]) { const x = e * (HL - .34); for (let k = 0; k < 7; k++) g.tube([[x - .22, Y0 + .16 + k * .39, HW + .02], [x - .22, Y0 + .16 + k * .39, HW + .1], [x + .22, Y0 + .16 + k * .39, HW + .1], [x + .22, Y0 + .16 + k * .39, HW + .02]], .013, 6); g.tube([[x - .2, Y0 - .1, HW + .04], [x - .2, Y0 - .5, HW + .05], [x + .2, Y0 - .5, HW + .05], [x + .2, Y0 - .1, HW + .04]], .018, 6); }
      // roof with ribs, running board
      const roof = []; for (const x of [-HL - .03, HL + .03]) roof.push([[x, Y1 + .02, -HW - .06], [x, Y1 + .02, HW + .06], [x, Y1 + .1, HW * .8], [x, Y1 + .3, 0], [x, Y1 + .1, -HW * .8]]); g.loft(roof, { crease: 20 }); for (let i = 0; i <= 14; i++) { const x = -HL + .05 + i * (2 * HL - .1) / 14; for (const s of [-1, 1]) g.bar([x, Y1 + .06, s * (HW + .02)], [x, Y1 + .33, 0], .07, .045, .012, [1, 0, 0]); }
      g.box(0, Y1 + .43, 0, 2 * HL, .035, .5, .006);
      // end corrugations and brake wheel
      for (const e of [-1, 1]) for (let k = 0; k < 7; k++) g.box(e * (HL + .03), Y0 + .3 + k * .36, 0, .09, .15, 2 * HW - .3, .04);
      g.whole = false; g.mat('#2c2a29', .7, .4, 5); g.slab(-HL + .1, Y0 - .42, -.3, HL - .1, Y0 - .14, .3, .02); for (let i = 0; i < 9; i++) g.box(-5 + i * 1.25, Y0 - .22, 0, .12, .16, 2.7, .01); g.with(M.move(-1.6, .66, 0), () => g.cyl(0, 0, .62, .2, .2, .9, 'z', 18)); g.rod([-4, .62, .5], [4.4, .62, .5], .02, 6); g.box(1.4, .66, .9, .7, .34, .4, .03);
      for (const e of [-1, 1]) { g.mat('#4a4644', .55, .6, 5); g.box(e * (HL + .35), .82, 0, .7, .2, .2, .03); g.prism([[.62, -.17], [.95, -.17], [1.02, -.06], [.86, .02], [.98, .13], [.9, .2], [.62, .17]].map(p => [e * (HL + p[0]), p[1]]), .68, .98, 'xz', 30, .02); }
    }, { painted: true });
    const tk = st.add(truckFrame, { n: 4 }); tk.set(0, M.move(-4.35, .035, 0)); tk.set(1, M.move(4.35, .035, 0)); tk.set(2, M.move(-8.5, .035, -6.4)); tk.set(3, M.move(-1.6, .035, -6.4));

    // a tank car waiting behind
    st.add(g => { g.mat('#26313f', .5, .2, 3); g.with(M.chain(M.move(-5.05, 2.35, -6.4), M.rz(Math.PI / 2)), () => g.lathe([[0, -5.6], [.7, -5.5], [1.15, -5.2], [1.38, -4.7], [1.38, 4.7], [1.15, 5.2], [.7, 5.5], [0, 5.6]], 36, 26)); g.mat('#1c2531', .6, .3, 3); g.slab(-10.4, .95, -6.9, .3, 1.2, -5.9, .02); g.cyl(-5.05, 3.6, -6.4, .5, .5, .4, 'y', 22); for (const x of [-8.4, -5.05, -1.7]) g.with(M.chain(M.move(x, 2.35, -6.4), M.rz(Math.PI / 2)), () => g.lathe([[1.38, -.06], [1.41, -.06], [1.41, .06], [1.38, .06]], 36, 26)); });

    // the painter's scaffold, masking and pots
    st.add(g => {
      const X = 1.35, Z = 2.55; g.mat('#d9a02e', .42, .15, 3); for (const x of [-1.15, 1.15]) for (const z of [-.42, .42]) { g.rod([X + x, .12, Z + z], [X + x, 1.95, Z + z], .024, 8); S.wheel(g, X + x, .08, Z + z, .08, .05); } for (const x of [-1.15, 1.15]) for (const y of [.35, 1.35, 1.92]) g.rod([X + x, y, Z - .42], [X + x, y, Z + .42], .018, 6); for (const y of [1.45, 1.92]) g.rod([X - 1.15, y, Z + .42], [X + 1.15, y, Z + .42], .018, 6); g.rod([X - 1.15, .2, Z + .42], [X + 1.15, .84, Z + .42], .014, 6);
      g.mat('#8f7650', .8, 0, 4, .5); for (const z of [-.28, 0, .28]) g.box(X, .88, Z + z, 2.4, .045, .265, .006);
      g.mat('#8c96a2', .3, .8, 5); g.cyl(X + .85, .905, Z + .1, .11, .11, .24, 'y', 18); g.mat(RED, .1); g.cyl(X + .85, 1.13, Z + .1, .1, .1, .02, 'y', 18);
      g.mat('#8c96a2', .3, .8, 5); for (const [x, z] of [[-.4, 2.6], [-.05, 2.95]]) { g.cyl(x, 0, z, .15, .15, .32, 'y', 20); g.tube([[x - .15, .28, z], [x - .1, .5, z], [x + .1, .5, z], [x + .15, .28, z]], .006, 5); } g.mat('#d8d2c4', .9, 0, 12); g.box(-.2, .008, 2.7, 1.8, .012, 1.3, .004);
    });
    // welding set, bottles, wheelset in the foreground
    st.add(g => {
      g.with(M.chain(M.move(6.0, 0, 3.1), M.ry(-.35)), () => { g.mat('#a3172c', .34, .1, 3); g.box(0, .5, 0, .85, .62, .52, .04); g.mat('#12161c', .5); g.box(0, .52, .265, .7, .42, .01, .004); g.mat('#9fd0ff', .3, 0, 0, 0, .3); g.box(-.18, .6, .272, .2, .09, .004, .001); g.mat('#d9a02e', .4); for (const x of [.08, .22]) g.cyl(x, .6, .27, .035, .03, .03, 'z', 12); g.mat('#8c96a2', .3, .9, 5); g.tube([[-.38, .8, 0], [-.38, 1.0, 0], [.38, 1.0, 0], [.38, .8, 0]], .018, 8); for (const x of [-.32, .32]) for (const z of [-.24, .24]) S.wheel(g, x, .1, z, .1, .06); });
      for (const [x, c] of [[6.95, '#2b4a78'], [7.25, '#a3172c']]) S.gasBottle(g, x, 2.7, c);
      g.mat('#0e0f12', .7); g.tube(S.curve([[5.6, .3, 3.3], [5.2, .02, 3.6], [4.3, .02, 3.3], [3.9, .02, 2.9], [3.5, .02, 2.75], [3.25, .3, 2.5]], 9), .018, 8); g.mat('#7a1626', .6); g.tube(S.curve([[1.0, .9, 3.0], [.9, .02, 3.4], [-1.4, .02, 3.6], [-3, .02, 3.1], [-6, .02, 3.8]], 9), .014, 7);
      g.with(M.chain(M.move(-4.9, .0, 4.7), M.ry(.5)), () => { for (const s of [-1, 1]) g.with(M.chain(M.move(0, .43, s * .72), M.rx(Math.PI / 2 * s)), () => { g.mat('#8a9099', .28, .9, 5); g.lathe([[0, .02], [.1, .06], [.13, .03], [.3, .0], [.37, .055], [.42, .06], [.425, -.03], [.455, -.045], [.45, -.075], [.38, -.075], [.3, -.05], [0, -.05]], 40, 28); }); g.mat('#9aa1ab', .25, .95, 5); g.cyl(0, .43, -.95, .08, .08, 1.9, 'z', 18); g.mat('#8a6a45', .85, 0, 4, 1); for (const s of [-1, 1]) for (const x of [-.46, .46]) g.prism([[x - .14, 0], [x + .14, 0], [x > 0 ? x + .14 : x - .14, .16]], s * .72 - .06, s * .72 + .06, 'xy'); });
    });
    // pendant lamps
    const PL = [[-5.4, 4.3], [-.4, 4.9], [4.6, 4.3], [-3, -3.4], [3.4, -3.4]], pend = st.add(g => { g.mat('#1f3a34', .3, .2, 3); g.lathe([[.05, .3], [.09, .26], [.16, .2], [.36, .02], [.38, 0], [.35, .01], [.14, .17], [0, .2]], 26, 40); g.mat('#12151a', .6); g.rod([0, .28, 0], [0, 4.4, 0], .012, 6); g.mat('#ffd9a0', .3, 0, 0, 0, .95); g.sph(0, .07, 0, .085, .1, .085, 12); }, { n: PL.length }); PL.forEach(([x, z], i) => pend.set(i, M.move(x, 5.5, z)));

    const gun = st.add(g => { g.mat('#c4ccd6', .22, .95, 5); g.rod([0, .02, -.03], [0, .02, .13], .014, 10); g.box(0, -.04, -.01, .024, .12, .034, .008); g.cyl(0, .035, .05, .04, .045, .1, 'y', 14); g.mat('#12151a', .5); g.rod([0, -.1, -.01], [0, -.22, -.03], .009, 6); }), torch = st.add(g => { g.mat('#12151a', .5); g.rod([0, 0, -.16], [0, 0, .04], .016, 8); g.mat('#b9793a', .3, .9, 5); g.tube(S.curve([[0, 0, .04], [0, .005, .12], [0, -.02, .19], [0, -.055, .225]], 5), .011, 8); });
    const lampT = st.add(g => { g.mat('#12151a', .4, .3, 3); g.rod([0, 0, -.1], [0, 0, .06], .016, 10); g.cyl(0, 0, .06, .02, .028, .05, 'z', 12); g.mat('#eaf4ff', .3, 0, 0, 0, .9); g.cyl(0, 0, .108, .024, .024, .005, 'z', 12); });
    const painter = st.person('painter', KIT.painter), welder = st.person('welder', KIT.welder), fitter = st.person('fitter', KIT.fitter, { size: .97 });

    const AX = 3.0, arcP = [AX, Y0 - .07, HW + .12];
    const arc = st.light({ pos: [AX, Y0 - .04, HW + .2], dir: [-.12, -.02, 1], col: [.55, .76, 1.25], i: 44, range: 22 }); 
    const moon = st.light({ sun: true, dir: [.3, -.6, .74], col: [.36, .58, 1.05], i: 1.5 }); 
    PL.slice(0, 3).forEach(([x, z], i) => st.light({ pos: [x, 5.45, z], dir: [0, -1, -.32], col: [1, .72, .42], i: [88, 100, 96][i], range: 15, cone: [58, 12] }));
    st.light({ pos: [-7.5, 3.6, 6.5], col: [.4, .56, .95], i: 22, range: 17 });
    const torchL = st.light({ pos: [0, 1, 3], dir: [0, 0, -1], col: [1, .95, .86], i: 26, range: 7, cone: [15, 5] });

    st.cam = t => ({ eye: [-2.7 + .6 * Math.sin(t * .11 - .3), 1.72 + .12 * Math.sin(t * .09), 11.2 - .35 * Math.sin(t * .07)], at: [.05, 1.98, .3], fov: 34.5, focus: 9.2 });
    st.frame = t => {
      const edge = .1 + 1.25 * (1 - Math.exp(-t / 24)); st.paint = [edge, edge + .85, 0, 0];
      // spray: long vertical passes, wrist square to the panel
      const ps = t * .95, sy = 2.25 + .52 * Math.sin(ps), gx = edge + .02 + .07 * Math.sin(ps * .5), gz = HW + .42, b1 = S.breath(t, 1);
      const px = edge - .1, dirG = V.unit([.0, -.04 * Math.cos(ps), -1]), gp = [gx, sy, gz];
      painter.pose({ at: [px + .28, .9, 2.62], yaw: Math.PI - .12, pel: [b1.s, -.014 - .07 * smooth(2.1, 1.75, sy) + b1.y, 0], lean: .1 + .2 * smooth(2.3, 1.75, sy), twist: .1, nod: .12 - .22 * (sy - 2.2), turn: -.05, hands: [{ world: gp }, [.27, .90, .16]], bar: [{ world: [0, 1, .1] }, null], elbows: [[-.8, -.7, -.1], [.8, -.7, -.2]], feet: [[-.15, 0, .08], [.15, 0, -.1]] });
      gun.set(0, M.chain(M.move(...painter.hand[0]), M.ry(Math.PI), M.rx(.04 * Math.cos(ps))));
      const noz = V.add(painter.hand[0], [0, .02, -.14]), hit = [noz[0], noz[1], HW + .05];
      for (let i = 0; i < 26; i++) { const u = S.fract(t * 2.6 + i / 26), q = hash(i * 3.7 + Math.floor(t * 2.6 + i / 26)), a = q * TAU, r = u * .15; st.puff([noz[0] + Math.cos(a) * r * .5, noz[1] + Math.sin(a) * r, lerp(noz[2], hit[2], u)], .03 + .08 * u, [1.0 * (1 - u * .5), .07, .1], 2, [i, 0, 0], .4 * (1 - u * .45)); }
      S.smoke(st, { n: 10, t, at: [hit[0], hit[1], hit[2] + .1], rise: .16, spread: .5, size: .34, a: .2, life: 3.2, wind: [-.06, 0, .16], tint: () => [.62, .06, .085] });

      // welder on one knee at the side sill
      const wx = AX + .1 * Math.sin(t * .21), b2 = S.breath(t, 2), on = Math.sin(t * 1.25) + .55 * Math.sin(t * 3.1) > -.72, fl = on ? .78 + .22 * Math.sin(t * 71) * Math.sin(t * 43) : 0, P = [wx, Y0 - .07, HW + .1];
      welder.pose({ at: [wx + .3, 0, HW + .86], yaw: Math.PI + .3, pel: [b2.s, -.44 + b2.y, .0], lean: .34, twist: -.05, nod: .16, turn: .06, hands: [{ world: V.add(P, [.06, .03, .2]) }, { world: V.add(P, [-.2, -.02, .14]) }], bar: [{ world: [.3, .5, -1] }, { world: [1, .2, 0] }], elbows: [[-.9, -.6, -.1], [.9, -.6, -.1]], feet: [[-.17, 0, .3], [.16, .0, -.36]], foot: [[-.1, 0], [.1, .9]], knees: [[-.2, .3, 1], [.15, -.5, 1]] });
      { const h = welder.hand[0], d = V.unit(V.sub(V.add(P, [0, .06, 0]), h)), x = V.unit(V.cross([0, 1, 0], d)); torch.set(0, M.frame(h, x, V.cross(d, x), d)); }
      arc.pos = V.add(P, [0, .035, .07]); arc.on = fl;
      if (on) {
        st.puff(V.add(P, [0, .02, .05]), .5, [1.0 * fl, 1.4 * fl, 2.4 * fl], 0); st.puff(V.add(P, [0, .02, .05]), .14, [16 * fl, 19 * fl, 26 * fl], 0); 
      }
      S.sparks(st, { n: 210, t, at: V.add(P, [0, 0, .05]), speed: 2.0, lift: .75, dir: [0, .15, .8], life: .95, size: .0048, col: [11, 5.4, 1.6], gate: q => Math.sin(q * 1.25) + .55 * Math.sin(q * 3.1) > -.72 });
      S.smoke(st, { n: 12, t: t + 5, at: V.add(P, [0, .15, .1]), rise: .5, spread: .12, size: .24, a: .2, life: 4, wind: [.07, 0, .05], tint: (p, u) => { const k = fl * Math.exp(-u * 3.2); return [.03 + .5 * k, .04 + .68 * k, .06 + 1.05 * k]; } });

      // fitter checks the springs of the far truck with a flashlight
      const b3 = S.breath(t, 3), sweep = Math.sin(t * .7), aim = [-4.3 + .55 * sweep, .5 + .08 * Math.sin(t * 1.1), 1.02];
      fitter.pose({ at: [-3.62, 0, 2.16], yaw: Math.PI + .5, pel: [b3.s, -.45 + b3.y, -.02], lean: .36, twist: -.12 + .06 * sweep, nod: .02, turn: .05 + .1 * sweep, hands: [{ world: [-3.93 + .05 * sweep, .84, 1.60] }, [.165, .615, .36]], palm: [null, [0, -1, .1]], elbows: [[-.8, -.6, -.3], [.9, -.2, -.3]], feet: [[-.15, 0, -.34], [.16, 0, .30]], foot: [[-.05, .95], [.14, 0]], knees: [[-.12, -.5, 1], [.16, .3, 1]] });
      { const h = fitter.hand[0], d = V.unit(V.sub(aim, h)), x = V.unit(V.cross([0, 1, 0], d)); lampT.set(0, M.frame(h, x, V.cross(d, x), d)); torchL.pos = V.mad(h, d, .12); torchL.dir = d; }
      for (let i = 0; i < 44; i++) { const q = hash(i) * 40 + t * (.05 + .05 * hash(i + 9)); st.puff([-7 + 14 * hash(i * 1.7) + .4 * Math.sin(q), .5 + (q * .5) % 5.5, 5 - 11 * hash(i * 2.9)], .008 + .01 * hash(i * 4.1), i % 2 ? [.3, .22, .12] : [.16, .22, .36], 0); }
    };
    return st;
  };
})();
