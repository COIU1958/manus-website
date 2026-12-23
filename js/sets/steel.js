/* 03 — Building & Construction Trades. High steel at blue hour: a beam comes in on the
   hook and three ironworkers land it, with the river and the lit city far below. */
(() => {
  'use strict';
  const S = window.CIU_SETS, { V, M, TAU, KIT, clamp, smooth, lerp, hash } = S;
  const DECK = 0, BX = 5.5, HX = BX / 2, BZ = 6.0, H = 3.9;            // bay sizes; y = 0 is the top of the working steel

  S.scenes[2] = E => {
    const st = new S.Stage(E), sun = [-.62, .05, -1];
    st.env = { sky: 1, moon: sun, fog: [.0008, .0036, .0118, .0019] };
    st.look = { exp: 1, glow: .13, light: .05, dim: .62, near: .3, far: 1400, wire: 4.4 };

    const PR = '#8fa3bd', prime = g => g.mat(PR, .52, .15, 3);     
    const bolts = (g, x, y, z, ax, n, m, p = .085) => { g.mat('#a3adb8', .35, .9, 5); g.low = false; for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) { const a = (i - (n - 1) / 2) * p, b = (k - (m - 1) / 2) * p; ax === 'z' ? g.cyl(x + a, y + b, z, .017, .017, .022, 'z', 6) : g.cyl(x, y + b, z + a, .017, .017, .022, 'x', 6); } prime(g); };
    st.add(g => {
      prime(g);
      // columns rise 1.1 m above the working level with splice plates; one bay to the right goes higher
      for (let i = -1; i <= 2; i++) for (let k = -2; k <= 0; k++) {
        const x = i * BX - HX, z = k * BZ, up = k === 0 ? .46 : i === 2 ? 3.6 : k === -1 && i === 0 ? 4.6 : 1.15;
        g.ibeam([x, -34, z], [x, up, z], .36, .36, .026, .018, [0, 0, 1]);
        for (const s of [-1, 1]) { if (k === 0 && s < 0) { g.box(x, .0, z + .2, .3, .8, .014, .003); bolts(g, x, .0, z + .208, 'z', 3, 8, .092); } else if (k < 0) { g.box(x + s * .1, up - .06, z + .2, .14, .5, .014, .003); bolts(g, x + s * .1, up - .06, z + .208, 'z', 2, 4); } }
        g.box(x, up + .012, z, .42, .024, .42, .004);
      }
      for (let f = 0; f < 5; f++) { const y = -f * H - .23;
        for (let k = -2; k <= 0; k++) for (let i = -1; i < 2; i++) { if (f === 0 && k === 0 && i === 0) continue; const x = i * BX - HX; g.ibeam([x + .19, y, k * BZ], [x + BX - .19, y, k * BZ], .46, .22, .02, .013); for (const s of [0, 1]) { const px = x + (s ? BX - .2 : .2); g.box(px - (s ? .05 : -.05), y, k * BZ + .014, .12, .32, .014, .003); bolts(g, px - (s ? .05 : -.05), y, k * BZ + .021, 'z', 1, 4); } }
        for (let k = -2; k < 0; k++) for (let i = -1; i <= 2; i++) { const x = i * BX - HX; g.ibeam([x, y, k * BZ + .19], [x, y, k * BZ + BZ - .19], .46, .2, .02, .013); }
        for (let k = -2; k < 0; k++) for (let i = -1; i < 2; i++) for (const q of [1 / 3, 2 / 3]) { if (f === 0 && i > -1) continue; const x = (i + q) * BX - HX; g.ibeam([x, y + .05, k * BZ + .12], [x, y + .05, k * BZ + BZ - .12], .34, .16, .014, .01); }
      }
      // corrugated deck on the floors below and on the far left bay
      g.mat('#8d99a8', .42, .75, 7, .1); for (let f = 1; f < 5; f++) g.slab(-BX - HX, -f * H + .01, -2 * BZ, f > 2 ? 2 * BX - HX : -HX - .1, -f * H + .05, 0, .004); g.slab(-BX - HX, .01, -2 * BZ + .1, -HX - .15, .05, -.12, .004);
      // cross bracing in the far frame
      prime(g); g.bar([-HX + .2, -H, -BZ], [HX - .2, -.5, -BZ], .1, .1); g.bar([-HX + .2, -.5, -BZ + .12], [HX - .2, -H, -BZ + .12], .1, .1);
      // bundles, bolt keg, tools on the deck
      g.with(M.move(-5.4, .05, -4.3), () => { for (let y = 0; y < 2; y++) for (let i = 0; i < 4 - y; i++) { g.mat('#6b7684', .4, .8, 5); g.ibeam([-1.6, .2 + y * .27, i * .26 + y * .13], [1.8, .2 + y * .27, i * .26 + y * .13], .22, .18, .014, .01); } g.mat('#8a6a45', .85, 0, 4, 0); for (const x of [-1, 1.1]) g.box(x, .04, .4, .1, .09, 1.3, .006); });
      g.with(M.move(-3.55, .05, -1.1), () => { g.mat('#2b4a78', .4, .3, 3); g.lathe([[0, 0], [.17, 0], [.18, .3], [.19, .32], [.19, .36], [.17, .36], [.16, .06], [0, .06]], 20, 40); g.mat('#a3adb8', .35, .9, 5); for (let i = 0; i < 16; i++) g.cyl((hash(i) - .5) * .22, .27, (hash(i + 5) - .5) * .22, .018, .018, .09, i % 2 ? 'x' : 'z', 6); });
      // safety cable on posts round the decked bay
      g.mat('#d9a02e', .4, .2, 3); for (let i = 0; i <= 4; i++) { const x = -BX - HX + i * 1.33; g.rod([x, .05, -.2], [x, 1.12, -.2], .022, 8); } g.mat('#c4ccd6', .3, .9, 5); for (const y of [.55, 1.06]) for (let i = 0; i < 4; i++) g.tube(S.hang([-BX - HX + i * 1.33, y, -.2], [-BX - HX + (i + 1) * 1.33, y, -.2], .012, 6), .006, 5);
      for (let i = 0; i < 2; i++) g.tube(S.hang([-HX + i * BX, .95, -BZ + .2], [-HX + (i + 1) * BX, .95, -BZ + .2], .03, 10), .007, 5);
    });
    // a halogen stand on the deck
    const stand = [-6.1, 0, -2.2];
    st.add(g => g.with(M.move(...stand), () => { g.mat('#d9a02e', .4, .1, 3); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .4; g.rod([0, .75, 0], [Math.cos(a) * .5, .06, Math.sin(a) * .5], .016, 6); } g.rod([0, .6, 0], [0, 2.0, 0], .02, 8); g.mat('#1a1f28', .5, .3, 3); g.box(0, 2.02, 0, .8, .05, .05, .01); for (const s of [-1, 1]) g.box(s * .24, 2.16, .03, .34, .24, .12, .02); g.mat('#ffe2b0', .3, 0, 0, 0, .8); for (const s of [-1, 1]) g.box(s * .24, 2.16, .094, .28, .18, .006, .002); }));

    // the pick: a crimson beam on two slings
    const LEN = BX - .42, beam = st.add(g => {
      g.mat('#c81c1c', .34, .1, 3); g.ibeam([-LEN / 2, 0, 0], [LEN / 2, 0, 0], .46, .22, .02, .013); for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { g.mat('#0e131b', .7); g.cyl(s * (LEN / 2 - .06), -.13 + k * .085, .007, .012, .012, .002, 'z', 8); }
      for (const x of [-1.2, 0, 1.2]) for (const z of [-1, 1]) g.box(x, 0, z * .06, .012, .41, .1, .002);
      g.mat('#d9b04a', .6, 0, 12); for (const s of [-1, 1]) { g.box(s * 1.35, 0, 0, .06, .485, .245, .01); g.rod([s * 1.35, .24, .0], [0, 2.35, 0], .018, 8); }
      g.mat('#c4ccd6', .3, .9, 5); g.tube([...Array(13).keys()].map(i => [Math.sin(i / 12 * TAU) * .07, 2.4 + Math.cos(i / 12 * TAU) * .09, 0]), .014, 8);
    });
    const block = st.add(g => {
      g.mat('#39414c', .35, .85, 5); g.tube(S.curve([[0, .5, 0], [0, .34, 0], [.12, .24, 0], [.1, .08, 0], [-.04, .04, 0], [-.12, .13, 0]], 6), t => .035 - .016 * t, 10);
      g.mat('#d9a02e', .36, 0, 3); g.prism([[-.2, .5], [.2, .5], [.24, .62], [.24, 1.02], [.14, 1.14], [-.14, 1.14], [-.24, 1.02], [-.24, .62]], -.1, .1, 'xy', 30, .02); g.mat('#12151a', .6); for (let i = 0; i < 3; i++) g.with(M.chain(M.move(-.12 + i * .12, .8, .103), M.rz(-.6)), () => g.box(0, 0, 0, .04, .4, .006, .001));
      g.mat('#8f9aa6', .3, .9, 5); for (const x of [-.13, .13]) g.rod([x, 1.1, 0], [x * .8, 60, 0], .012, 5);
    });
    const tag = st.add(g => { g.mat('#d8c9a0', .8, 0, 12); g.tube(S.hang([0, 0, 0], [0, 0, 1], .06, 18), .009, 6); }), spud = st.add(g => { g.mat('#a3adb8', .25, .95, 5); g.rod([0, 0, -.14], [0, 0, .26], .011, 8, .006); g.box(0, 0, -.17, .05, .02, .08, .006); });

    // tower crane on the next block
    const crane = st.add(g => {
      const lat = (a, b, w, n, c) => { const d = V.sub(b, a), vert = Math.abs(d[1]) > Math.abs(d[0]); for (const s of [-1, 1]) for (const q of [-1, 1]) { const o = vert ? [s * w, 0, q * w] : [0, s * w, q * w]; g.bar(V.add(a, o), V.add(b, o), .16, .16, .02); } for (let i = 0; i < n; i++) { const p = V.mix(a, b, i / n), r = V.mix(a, b, (i + 1) / n), f = i % 2 ? 1 : -1; for (const q of [-1, 1]) { const u = vert ? [f * w, 0, q * w] : [0, f * w, q * w], v = vert ? [-f * w, 0, q * w] : [0, -f * w, q * w], x = vert ? [q * w, 0, f * w] : [0, q * w, f * w], y = vert ? [q * w, 0, -f * w] : [0, q * w, -f * w]; g.bar(V.add(p, u), V.add(r, v), .08, .08, .01); g.bar(V.add(p, x), V.add(r, y), .08, .08, .01); } } };
      g.mat('#b3152d', .45, .1, 3); lat([0, -60, 0], [0, 22, 0], .85, 40); lat([-13, 24, 0], [46, 24, 0], .6, 40); g.bar([0, 22, 0], [0, 31, 0], .5, .5); g.mat('#8f9aa6', .4, .8, 5); g.rod([0, 31, 0], [34, 24.6, 0], .06, 5); g.rod([0, 31, 0], [-12, 24.6, 0], .06, 5);
      g.mat('#4a525d', .8, 0, 0); g.box(-11, 22.6, 0, 3, 2.6, 1.6, .05); g.mat('#22314a', .3, .2, 3); g.box(1.5, 22.6, 1.3, 1.6, 2, 1.5, .08); g.mat('#ffdca0', .3, 0, 0, 0, .36); g.box(1.6, 22.8, 2.06, 1.2, 1, .02, .01);
    }); crane.set(0, M.chain(M.move(15, -19, -84), M.ry(2.75)));
    const reds = st.add(g => { g.mat('#ff2038', .4, 0, 0, 0, .9); g.sph(0, 0, 0, .28, .28, .28, 8); }, { n: 3, live: true, lines: false }); const cm = crane.data; [[0, 31.3, 0], [46, 24.7, 0], [-13, 24.7, 0]].forEach((p, i) => reds.set(i, M.move(...M.pt(M.chain(M.move(15, -19, -84), M.ry(2.75)), p))));

    // the city, the river and its far bank
    const NT = 420, G0 = -118, city = st.add(g => { g.mat('#51627a', .5, .2, 9, .6); g.box(0, .5, 0, 1, 1, 1, .001); }, { n: NT });
    for (let i = 0, k = 0; i < NT; k++) {
      const a = (hash(k * 1.13) - .5) * 1.9, d = 95 + 620 * Math.pow(hash(k * 2.7 + 4), 1.25), x = Math.sin(a) * d - 10, z = -Math.cos(a) * d; if (z > -70) continue; if (z < -250 && z > -385) continue;
      const near = 1 - Math.min(1, d / 620), down = Math.exp(-Math.pow((x + 150) / 95, 2)) * (z > -330 ? 0 : 1), h = 14 + 40 * Math.pow(hash(k * 5.1), 2.2) + 74 * down * hash(k * 3.9) + 22 * near * hash(k * 8.3), w = 14 + 20 * hash(k * 7.7), e = 14 + 20 * hash(k * 9.1);
      if ((Math.abs(x - 15) < 16 && z > -110) || Math.abs(Math.atan2(x - 2.6, 9.6 - z) + .435) < .135 && h > 26) continue; city.set(i++, M.chain(M.move(x, G0, z), M.ry(.18 + (hash(k) > .8 ? .5 : 0)), M.scale(w, h, e)));
    }
    st.add(g => { g.mat('#0a0f18', .95, 0, 18); g.slab(-900, G0 - 1, -250, 900, G0, 60, .1); g.slab(-1200, G0 - 1, -1350, 1200, G0 + .4, -385, .1); g.mat('#0c1626', .12, 0, 20); g.slab(-1200, G0 - 2, -386, 1200, G0 - .6, -249, .1); }, { lines: false });
    // the Arch, small on the skyline
    st.add(g => { g.mat('#b9c4d2', .24, .95, 5); const p = []; for (let i = 0; i <= 44; i++) { const u = i / 44 * 2 - 1; p.push([u * 48, 100 * (1 - (Math.cosh(u * 1.95) - 1) / (Math.cosh(1.95) - 1)), 0]); } g.with(M.chain(M.move(-190, G0, -402), M.ry(.42)), () => g.tube(p, u => 3.4 - 2.0 * Math.sin(u * Math.PI), 6)); });
    // street and quay lights
    const NS = 520, street = st.add(g => { g.mat('#ffb45a', .4, 0, 0, 0, 1); g.low = true; g.box(0, 0, 0, .85, .85, .85); }, { n: NS, lines: false });
    for (let i = 0; i < NS; i++) { const m = i % 4; let x, z; if (m === 0) { x = -420 + 840 * hash(i * 1.9); z = -246; } else if (m === 1) { x = -500 + 1000 * hash(i * 2.3); z = -390; } else if (m === 2) { x = -280 + 70 * (hash(i * 3.1) * 9 | 0); z = -80 - 165 * hash(i * 1.1); } else { x = -300 + 600 * hash(i * 4.7); z = -90 - 40 * (hash(i * 3.3) * 4 | 0); } const c = hash(i * 9.7); street.set(i, M.move(x, G0 + 6, z), c > .82 ? [.7, .85, 1.25, .95] : [1, .82, .7, .8 + .35 * c]); }

    const w1 = st.person('iron1', KIT.iron1), w2 = st.person('iron2', KIT.iron2), w3 = st.person('iron3', KIT.iron3);

    const work = st.light({ pos: V.add(stand, [.2, 2.2, .25]), dir: [1, -.13, .16], col: [1, .7, .38], i: 60, range: 30, cone: [66, 24] });
    const glow = st.light({ sun: true, dir: [.62, -.14, 1], col: [1, .34, .16], i: 1.15 });
    st.light({ sun: true, dir: [-.45, -.75, -.5], col: [.2, .33, .7], i: .95 });
    st.light({ pos: [4.6, 4.2, 6.6], col: [.62, .76, 1], i: 46, range: 17 });
    const under = [st.light({ pos: [-1, -1.6, -3], col: [1, .62, .3], i: 14, range: 11 }), st.light({ pos: [6, -5.2, -5], col: [1, .6, .3], i: 16, range: 12 })];
    const arc = st.light({ pos: [7.4, -3.5, -6.2], col: [.6, .8, 1.3], i: 30, range: 16 });

    st.cam = t => ({ eye: [2.2 - .55 * Math.sin(t * .1 + .4), 2.35 + .14 * Math.sin(t * .09), 8.0 - .3 * Math.sin(t * .07)], at: [-.02, .62, -1.6], fov: 33.5, focus: 8.2 });
    st.frame = t => {
      // the beam swings in, settles, and is held a hand above its seat; then it is walked in again
      const P = 24, u = t % P, land = smooth(0, 12.5, u) * (1 - smooth(20, P, u)), sw = (1 - land) * .16 + .012, yaw = .3 * (1 - land) + sw * .3 * Math.sin(t * .82), c = [0 + .5 * (1 - land) + sw * .4 * Math.sin(t * .7), lerp(1.05, .16, land) + .012 * Math.sin(t * 1.4), lerp(.75, .02, land) + sw * .5 * Math.sin(t * .95 + 1)];
      const T = M.chain(M.move(...c), M.ry(yaw), M.rz(.016 * Math.sin(t * .77) * (1.2 - land))), end = s => M.pt(T, [s * LEN / 2, 0, 0]);
      beam.set(0, T); block.set(0, M.chain(M.move(c[0], c[1] + 2.12, c[2]), M.ry(yaw + .8), M.rz(-.004 * Math.sin(t * .7))));
      const b1 = S.breath(t, 1), b2 = S.breath(t, 2), b3 = S.breath(t, 3), wind = .02 * Math.sin(t * 2.3) + .012 * Math.sin(t * 5.1);

      // the connectors wait on one knee and reach once the beam is home: `near` is that reach
      const near = smooth(.70, .93, land), wait = (x, yaw, p, to) => V.mix(M.pt(M.chain(M.move(x, 0, 0), M.ry(yaw)), p), to, near);
      // left: on the deck edge, both hands on the beam end
      const L = end(-1), g0 = M.pt(T, [-LEN / 2 + .05, .25, -.09]), g1 = M.pt(T, [-LEN / 2 + .1, .25, .1]);
      w1.pose({ at: [-HX - .56, 0, .0], yaw: 1.5, pel: [b1.s, -.4 - .06 * land + b1.y, -.06], lean: lerp(.34, .82, near), twist: .06, turn: lerp(-.25, 0, near), nod: lerp(-.12, -.3, near), hands: [{ world: wait(-HX - .56, 1.5, [-.10, .66, .37], g1) }, { world: wait(-HX - .56, 1.5, [.17, .86, .36], g0) }], elbows: [[-.9, -.4, -.4], [.9, -.4, -.4]], palm: [{ world: [0, -1, 0] }, { world: [0, -1, 0] }], feet: [[-.05, 0, .24], [.06, 0, -.26]], foot: [[-.1, 0], [.3, 0]] });
      // right: the other connector, one hand on the beam, spud wrench ready in the other
      const r0 = M.pt(T, [LEN / 2 - .1, .25, -.08]);
      w2.pose({ at: [HX + .56, 0, .0], yaw: -1.5, pel: [b2.s, -.38 - .06 * land + b2.y, -.06], lean: lerp(.36, .78, near), twist: .2 * near, turn: lerp(.25, 0, near), nod: lerp(-.1, -.2, near), hands: [{ world: wait(HX + .56, -1.5, [-.12, .70, .36], r0) }, { world: V.add([HX + .42, .74, .42], [.02 * Math.sin(t * 1.1), 0, 0]) }], palm: [{ world: [0, -1, 0] }, null], feet: [[-.05, 0, -.24], [.06, 0, .24]], foot: [[-.3, 0], [.1, 0]] });
      spud.set(0, M.chain(M.move(...w2.hand[1]), M.ry(-1.2), M.rx(-.9)));
      // far: on the back beam with the tagline, hand up to the crane
      const te = M.pt(T, [LEN / 2 - .5, -.1, -.05]), sg = .5 + .5 * Math.sin(t * 2.4), up = smooth(.1, .5, Math.sin(t * .45));
      w3.pose({ at: [1.3, 0, -BZ], yaw: .12, pel: [.025 + b3.s + wind, -.008 + b3.y, 0], roll: .03, hip: -.08, lean: -.02, side: -wind, twist: .05, turn: -.15, nod: -.05, hands: [{ world: [1.07, lerp(1.05, 1.98 + .05 * sg, up), -BZ + lerp(.24, .14, up)] }, [.26, 1.12, .34]], elbows: [[-1, -.3, 0], [.9, -.6, -.3]], feet: [[-.12, 0, .02], [.13, 0, .06]] });
      const h = w3.hand[1], d = V.sub(te, h), Lt = V.len(d), z = V.unit(d), x = V.unit(V.cross([0, 1, 0], z)); tag.set(0, M.chain(M.frame(h, x, V.cross(z, x), z), M.scale(1, 1.6 + 1.2 * (1 - land), Lt)));

      const bl = Math.pow(.5 + .5 * Math.sin(t * 2.1), 3); for (let i = 0; i < 3; i++) reds.glow(i, .2 + .8 * bl);
      const on = Math.sin(t * 1.1) + Math.sin(t * 2.7) > -.3 ? 1 : 0, f = on * (.7 + .3 * Math.sin(t * 61) * Math.sin(t * 37)); arc.on = f; if (f) { st.puff([7.4, -3.55, -6.1], .5, [1.6 * f, 2.2 * f, 3.4 * f], 0); S.sparks(st, { n: 46, t, at: [7.4, -3.55, -6.1], speed: 1.1, lift: .4, life: 1.5, floor: -40, size: .012, col: [8, 4.4, 1.4], gate: q => Math.sin(q * 1.1) + Math.sin(q * 2.7) > -.3 }); }
      under.forEach((l, i) => l.on = 1);
      for (let i = 0; i < 26; i++) { const q = t * (.16 + .1 * hash(i)) + hash(i * 3.1), k = q % 1; st.puff([-9 + 20 * k, -1 + 4.4 * hash(i * 1.7) + .3 * Math.sin(q * 9), 2 - 9 * hash(i * 2.9)], .008 + .006 * hash(i * 4.1), V.mul([.42, .26, .13], Math.sin(k * Math.PI)), 0); }
    };
    return st;
  };
})();
