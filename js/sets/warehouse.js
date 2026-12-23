/* 01 — Warehousing & Distribution. Second shift in a high-bay aisle. The lamps are on
   motion sensors, so they come up over the forklift as it brings a load out. */
(() => {
  'use strict';
  const S = window.CIU_SETS, { V, M, TAU, KIT, clamp, smooth, lerp, hash } = S;

  function forklift(g) {                                  // forks point +z
    const red = () => g.mat('#b3152d', .24, 0, 3), dark = () => g.mat('#14181f', .55, .2, 0), iron = () => g.mat('#59636f', .42, .7, 5);
    red(); g.prism([[-1.2, .3], [-1.33, .46], [-1.35, .82], [-1.24, 1.03], [-1.05, 1.1], [-.3, 1.1], [-.22, 1.02], [-.18, .64], [.4, .58], [.47, .96], [.56, 1.02], [.7, 1.0], [.74, .36], [.6, .26], [-1.0, .26]], -.54, .54, 'zy', 30, .035);
    g.mat('#262c36', .5, .3, 3); g.prism([[-1.36, .42], [-1.42, .55], [-1.42, .86], [-1.3, 1.0], [-1.16, 1.0], [-1.16, .42]], -.5, .5, 'zy', 30, .04);
    dark(); g.slab(-.555, .26, -1.1, .555, .56, -.6, .03); g.slab(-.555, .3, .3, .555, .66, .72, .03); g.slab(-.5, .6, -.2, .5, .635, .42, .01);
    // louvres and the grab step
    g.mat('#0c0f14', .7); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) g.box(s * .542, .74 + i * .045, -.72, .01, .02, .42, .003);
    iron(); for (const s of [-1, 1]) g.box(s * .57, .46, .02, .08, .03, .34, .006);
    // seat, wheel, levers
    dark(); g.box(0, 1.16, -.55, .5, .12, .48, .05); g.with(M.chain(M.move(0, 1.42, -.8), M.rx(-.16)), () => g.box(0, 0, 0, .46, .5, .1, .045));
    g.mat('#0d1015', .5); g.rod([0, .96, .52], [0, 1.24, .28], .025, 10);
    { const p = [], c = [0, 1.25, .27], n = V.unit([0, .86, -.5]), u = [1, 0, 0], v = V.cross(n, u); for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; p.push(V.add(c, V.add(V.mul(u, Math.cos(a) * .17), V.mul(v, Math.sin(a) * .17)))); } g.tube(p, .014, 8, true); g.rod(V.mad(c, u, -.16), V.mad(c, u, .16), .012, 6); }
    for (let i = 0; i < 3; i++) g.rod([-.3 - i * .06, 1.0, .5], [-.31 - i * .06, 1.2, .45], .009, 6);
    // overhead guard
    g.mat('#1a1f28', .38, .3, 3); const A = [[.49, 1.0, .58], [.47, 2.08, .3]], B = [[.47, 1.08, -1.08], [.45, 2.08, -.82]];
    for (const s of [-1, 1]) { for (const [a, b] of [A, B]) g.bar([a[0] * s, a[1], a[2]], [b[0] * s, b[1], b[2]], .055, .075, .012); g.bar([.46 * s, 2.09, .34], [.45 * s, 2.09, -.86], .055, .06, .012); }
    for (const z of [.33, -.84]) g.bar([-.47, 2.09, z], [.47, 2.09, z], .05, .06, .012); for (let i = 0; i < 6; i++) g.bar([-.33 + i * .132, 2.1, .33], [-.33 + i * .132, 2.1, -.84], .022, .035, .005);
    for (const s of [-1, 1]) { S.wheel(g, s * .47, .34, .66, .34, .24, '#d6dbe2', s); S.wheel(g, s * .44, .27, -.86, .27, .2, '#d6dbe2', s); }
    // outer mast
    iron(); for (const s of [-1, 1]) { g.box(s * .33, 1.2, .88, .06, 2.2, .13, .01); g.mat('#c4ccd6', .2, 1, 5); g.rod([s * .22, .2, .84], [s * .22, 1.9, .84], .028, 10); iron(); } for (const y of [.2, 1.15, 2.26]) g.box(0, y, .84, .72, .07, .06, .008);
    // lamps on the guard
    g.mat('#10141b', .5); for (const s of [-1, 1]) g.box(s * .4, 2.0, .4, .15, .11, .08, .02); g.mat('#eaf4ff', .3, 0, 0, 0, .62); for (const s of [-1, 1]) g.box(s * .4, 2.0, .444, .12, .08, .006, .003);
    g.mat('#ff9a2a', .3, 0, 0, 0, .55); g.cyl(0, 2.12, -.6, .05, .04, .1, 'y', 12); g.mat('#ff2038', .4, 0, 0, 0, .42); for (const s of [-1, 1]) g.box(s * .4, 1.0, -1.35, .12, .05, .02, .004);
  }
  function carriage(g) {                                  // rides the mast; y = 0 is fork height
    g.mat('#454e5a', .42, .7, 5); for (const s of [-1, 1]) g.box(s * .27, .98, .87, .05, 2.0, .09, .008);
    g.box(0, .1, .97, .98, .1, .05, .008); g.box(0, .48, .97, .98, .1, .05, .008);
    for (let i = 0; i < 8; i++) g.box(-.46 + i * .1314, .84, .97, .022, .72, .022, .004); g.box(0, 1.21, .97, .96, .035, .035, .006);
    g.mat('#20262f', .4, .6, 5); for (const s of [-1, 1]) g.with(M.move(s * .29, 0, 0), () => g.prism([[.99, .52], [1.03, .52], [1.035, .04], [2.1, .016], [2.1, 0], [.99, 0]], -.055, .055, 'zy', 30, .004));
  }

  S.scenes[0] = E => {
    const st = new S.Stage(E), bay = 2.75, NB = 12, LV = [0, 1.78, 3.5, 5.2, 6.9], rows = [-9.5, -3.15, 3.15, 9.5];
    st.env = { mirror: 1.0, fog: [.0008, .0036, .0118, .030] };
    st.look = { exp: 1, glow: .12, light: .075, dim: .40, far: 90, wire: 4.4 };

    st.add(g => {
      g.mat('#565e69', .26, 0, 1, 1); g.lines = false; g.slab(-30, -.2, -46, 30, 0, 16, .001); g.lines = true;
      g.mat('#d9a02e', .5, 0, 0); for (const s of [-1, 1]) g.slab(s * 1.74 - .045, 0, -34, s * 1.74 + .045, .0035, .4, .001); g.slab(-14, 0, .95, 14, .0035, 1.04, .001);
      for (let i = 0; i < 9; i++) g.with(M.chain(M.move(-7.6 + i * .5, 0, 3.4), M.ry(.0)), () => g.slab(-.09, 0, -1.4, .09, .0035, 1.4, .001));   // zebra crossing
      g.mat('#1b2738', .7, .2, 7, 0); g.slab(-30, 0, -46.2, 30, 11, -46, .001);
      g.mat('#111a27', .75, .3, 7, .3); g.lines = false; g.slab(-30, 10.7, -46, 30, 10.8, 16, .001); g.lines = true;
      g.mat('#9c1a2e', .4, 0, 3); for (const x of [-1.2, 5.1, -7.5]) { g.rod([x, 9.7, -46], [x, 9.7, 12], .05, 8); for (let z = -42; z < 10; z += 4) g.rod([x, 9.7, z], [x, 9.45, z], .02, 6); }
      // guards at the ends of the rows
      for (const x of rows) { g.mat('#d9a02e', .4, 0, 3); g.box(x, .24, .42, 2.5, .1, .09, .02); g.box(x, .5, .42, 2.5, .1, .09, .02); for (const s of [-1, 1]) g.box(x + s * 1.16, .3, .42, .14, .6, .12, .02); }
    });
    st.add(g => { g.mat('#28374c', .55, .5, 0); S.truss(g, 60, .85, 26); }, { n: 11, mirror: false }); { const it = st.items.at(-1); for (let i = 0; i < 11; i++) it.set(i, M.move(0, 9.75, -42 + i * 5)); }

    // racking: end frames, beams, loads
    const frames = st.add(g => {
      g.mat('#22395c', .36, .35, 3); for (const z of [-.52, .52]) { g.box(z, 4.1, 0, .09, 8.2, .075, .008); }
      g.mat('#1d3252', .4, .35, 3); for (let i = 0; i < 8; i++) { const y = .25 + i; g.bar([-.5, y, 0], [.5, y + .95, 0], .035, .035, .005); g.bar([-.5, y, 0], [.5, y, 0], .035, .035, .005); }
      g.mat('#8b96a4', .4, .8, 5); for (const z of [-.52, .52]) g.box(z, .008, 0, .16, .016, .14, .003);
      g.low = true; g.mat('#0b1220', .8); for (const z of [-.52, .52]) for (let i = 0; i < 30; i++) g.box(z, .5 + i * .24, .0378, .02, .05, .002, .0004);
    }, { n: rows.length * 2 * (NB + 1) });
    const beams = st.add(g => { for (const y of LV.slice(1)) { g.mat('#a3172c', .32, .1, 3); for (const x of [-.52, .52]) g.box(x, y - .06, -bay / 2, .05, .13, bay - .08, .008); g.mat('#7d8793', .5, .8, 5); g.low = true; for (let i = 0; i < 5; i++) g.box(0, y - .012, -bay * (.14 + i * .18), 1.0, .02, .05, .003); g.low = false; } }, { n: rows.length * 2 * NB });
    let f = 0, b = 0; const spots = Array.from({ length: 12 }, () => []);
    rows.forEach((x, r) => [-.62, .62].forEach((o, side) => {
      for (let k = 0; k <= NB; k++) frames.set(f++, M.move(x + o, 0, -k * bay));
      for (let k = 0; k < NB; k++) {
        beams.set(b++, M.move(x + o, 0, -k * bay));
        const seen = Math.abs(x + o) < 3 || (Math.abs(x) > 5 && Math.abs(x + o) < 9.3) || k < 2;
        LV.forEach((y, l) => { for (let q = 0; q < 2; q++) { const h = hash(r * 31 + side * 57 + k * 7.3 + l * 3.1 + q * 13.7); if (!seen && h > .35) continue; if (h > .93) continue; const kind = Math.min(5, hash(h * 91 + k) * 6 | 0);
          if (r === 2 && side === 0 && k === 0 && l === 1 && q === 0) continue;
          spots[kind + (k > 1 || Math.abs(x + o) > 3 ? 6 : 0)].push(M.chain(M.move(x + o + (hash(h * 7) - .5) * .05, y, -k * bay - .74 - q * 1.28), M.ry((x + o > 0 ? -1 : 1) * Math.PI / 2 + (hash(h * 17) - .5) * .05), M.scale(1, .82 + .3 * hash(h * 5), 1))); } });
      }
    }));
    spots.forEach((list, k) => { const it = st.add(g => { g.low = k > 5; S.load(g, k % 6); }, { n: Math.max(1, list.length) }); list.forEach((m, i) => { const v = .82 + .3 * hash(i * 3.7 + k); it.set(i, m, [v, v, v * (.96 + .08 * hash(i))]); }); });

    // high-bay lamps, one row over each aisle
    const LZ = []; for (let z = 5; z > -36; z -= 4.1) LZ.push(z);
    const lamp = st.add(g => { g.mat('#cfd6de', .4, .6, 5); g.box(0, .07, 0, .42, .05, 1.3, .015); g.mat('#5c6877', .5); g.box(0, .13, 0, .16, .09, .5, .02); g.mat('#dcecff', .4, 0, 0, 0, .72); for (const s of [-1, 1]) g.box(s * .1, .036, 0, .14, .014, 1.22, .004); g.mat('#8794a3', .5, .6); for (const s of [-1, 1]) g.rod([0, .1, s * .5], [0, .95, s * .5], .006, 5); }, { n: LZ.length * 3, live: true });
    const lampAt = []; for (let a = 0; a < 3; a++) for (const z of LZ) { const i = lampAt.length, x = [0, -6.32, 6.32][a]; lampAt.push([x, z]); lamp.set(i, M.move(x, 9.15, z)); }

    const truck = st.add(forklift), lift = st.add(carriage), freight = st.add(g => S.load(g, 3));
    const jack = st.add(g => {                            // pallet jack by the picker, with a part-built order
      S.pallet(g); let k = 0; for (const [x, z, y, w, h, d] of [[-.3, -.24, 0, .56, .36, .46], [.29, -.24, 0, .54, .3, .46], [-.3, .25, 0, .56, .3, .44], [.29, .25, 0, .54, .36, .44], [-.28, -.2, .36, .5, .28, .42]]) S.carton(g, x, .145 + y, z, w, h, d, k++, 1);
      g.mat('#b3152d', .3, 0, 3); g.box(-.78, .3, 0, .16, .4, .3, .03); g.box(-.66, .09, .18, .3, .06, .16, .01); g.box(-.66, .09, -.18, .3, .06, .16, .01); g.rod([-.82, .4, 0], [-1.1, 1.16, 0], .022, 10); g.mat('#12161c', .6); g.rod([-1.1, 1.14, -.16], [-1.1, 1.14, .16], .022, 10); g.rod([-1.04, 1.02, -.13], [-1.1, 1.14, -.16], .014, 6); g.rod([-1.04, 1.02, .13], [-1.1, 1.14, .16], .014, 6); S.wheel(g, -.8, .09, 0, .09, .1);
    });
    jack.set(0, M.chain(M.move(-3.5, 0, 1.75), M.ry(-.42)));
    const scanner = st.add(g => { g.mat('#12161d', .4, 0, 3); g.box(0, .04, .02, .055, .06, .15, .015); g.box(0, -.03, -.02, .04, .12, .045, .012); g.mat('#ff2038', .3, 0, 0, 0, .5); g.box(0, .045, .097, .036, .018, .004, .001); });
    const tablet = st.add(g => { g.mat('#12161d', .3, .2, 3); g.box(0, 0, 0, .2, .27, .014, .006); g.mat('#9cc8f2', .3, 0, 0, 0, .2); g.box(0, 0, .008, .175, .235, .002, .001); });
    const driver = st.person('forklift', KIT.forklift), picker = st.person('picker', KIT.picker, { size: 1.0 });

    const lights = [];
    for (let i = 0; i < 6; i++) lights.push(st.light({ pos: [0, 9.0, LZ[1 + i]], col: [.78, .9, 1.1], i: 0, range: 20, cone: [68, 18] }));
    const key = st.light({ pos: [-4.8, 8.4, 7.2], dir: [4.6, -7.6, -8], col: [1, .86, .68], i: 300, range: 30, cone: [34, 14] });
    const over = st.light({ pos: [0, 9, -6], dir: [0, -1, -.02], col: [.8, .92, 1.1], i: 430, range: 18, cone: [44, 14] });
    st.light({ pos: [-7, 7.5, 3.5], col: [.5, .7, 1.05], i: 34, range: 17 });
    const head = [-1, 1].map(() => st.light({ pos: [0, 2, 0], dir: [0, -.25, 1], col: [.9, .97, 1.1], i: 60, range: 17, cone: [26, 6] }));
    const blue = st.light({ pos: [0, 2.1, 0], dir: [0, -1, 1], col: [.05, .22, 1], i: 420, range: 9, cone: [6, 3] });
    const beacon = st.light({ pos: [0, 2.4, 0], col: [1, .5, .12], i: 5, range: 6 });

    st.cam = t => ({ eye: [-3.1 + .5 * Math.sin(t * .11), 2.5 + .1 * Math.sin(t * .09), 9.4 - .5 * smooth(0, 14, t % 28)], at: [.1, 1.62, -3.4], fov: 31, focus: 9.8 });
    st.frame = t => {
      const P = 27, u = t % P, trip = u < 11.5 ? smooth(-1.5, 11.5, u) : u < 15 ? 1 : 1 - smooth(15, P + 1, u);
      const z = lerp(-15.5, -1.5, trip), v = (u < 11.5 ? 1 : u < 15 ? 0 : -1), hum = .003 * Math.sin(t * 41), yaw = .1 * smooth(.72, 1, trip), x = .34 + .3 * smooth(.6, 1, trip);
      const T = M.chain(M.move(x, hum, z), M.ry(yaw)), up = .14 + .85 * smooth(11.6, 14.6, u) * (1 - smooth(15.5, 18.5, u)) + .006 * Math.sin(t * 3.1) * Math.abs(v);
      truck.set(0, T); lift.set(0, M.mul(T, M.move(0, up, 0))); freight.set(0, M.chain(T, M.move(0, up + .02, 1.62), M.ry(Math.PI / 2)));
      const w = p => M.pt(T, p), d = p => M.dir(T, p), back = v < 0 ? smooth(15, 16, u) * (1 - smooth(P - 1.4, P, u)) : 0;
      driver.pose({ at: w([0, .16, -.52]), yaw, pel: [0, .05, 0], lean: .04, turn: -.12 + .12 * Math.sin(t * .7) + back * .9, twist: back * .35, nod: .05,
        hands: [back > .3 ? { world: w([-.36, 1.24, .42]) } : { world: w([-.15, 1.29, .24]) }, { world: w([.13, 1.31, .2]) }], feet: [[-.14, .5, .72], [.14, .5, .72]], foot: [[-.1, -.25], [.1, -.25]], knees: [[-.25, .8, 1], [.25, .8, 1]], bar: [{ world: d([.6, .3, .7]) }, { world: d([.9, -.2, -.4]) }] });
      head.forEach((l, i) => { l.pos = w([i ? .4 : -.4, 2.0, .47]); l.dir = d([0, -.2, 1]); }); blue.pos = w([0, 2.1, .4]); blue.dir = d([0, -2.1, 3.7]); beacon.pos = w([0, 2.32, -.6]); beacon.on = Math.pow(.5 + .5 * Math.sin(t * 5.2), 6);
      // the lamps wake near the truck and fade behind it
      lampAt.forEach(([lx, lz], i) => { const near = lx ? 0 : smooth(9, 3.6, Math.abs(lz - z)), here = lz > -1 ? 1 : 0; lamp.glow(i, lx ? .5 : .32 + .68 * Math.max(near, here)); });
      const zi = LZ.reduce((b, q, i) => Math.abs(q - z) < Math.abs(LZ[b] - z) ? i : b, 0);
      lights.forEach((l, i) => { const k = clamp(zi - 2, 0, LZ.length - 6) + i; l.pos = [0, 9, LZ[k]]; l.i = 30 + 330 * smooth(9, 3.6, Math.abs(LZ[k] - z)); });
      over.pos = [x * .6, 9, z + .6];

      const br = S.breath(t, 1), scan = Math.max(0, Math.sin(t * .9)), aim = [-3.0, .62, 2.02];
picker.pose({ at: [-2.15, 0, 2.5], yaw: 4.15, pel: [.02 + br.s, -.012 + br.y, .01], hip: .06, roll: .025, lean: .15 + .04 * scan, side: -.02, twist: .06, nod: .26, turn: -.05,
        hands: [{ world: [-2.5, 1.14 - .05 * scan, 2.36] }, [.17, 1.13, .33]], elbows: [[-.8, -.7, -.3], [.75, -.75, -.3]], bar: [{ world: [.1, 1, -.1] }, null], palm: [null, [-.35, .75, -.5]], feet: [[-.12, 0, .09], [.13, 0, -.07]], foot: [[-.12, 0], [.34, 0]] });
      const h = picker.hand[0], sd = V.unit(V.sub(aim, h)), sx = V.unit(V.cross([0, 1, 0], sd)); scanner.set(0, M.frame(h, sx, V.cross(sd, sx), sd));
      const l = picker.hand[1]; tablet.set(0, M.chain(M.move(...V.add(l, [0, .06, 0])), M.ry(4.15 + .2), M.rx(-1.0), M.ry(Math.PI)));
      if (Math.sin(t * .9) > .1) { const n = [Math.cos(t * 30) * .07, 0, 0]; st.puff(V.add(aim, n), .1, [2.4, .06, .1], 0); st.puff(V.sub(aim, n), .05, [3, .1, .1], 0); st.puff(aim, .009, [1.1, .03, .05], 1, V.sub(aim, h)); }
      for (let i = 0; i < 46; i++) { const q = hash(i) * 40 + t * (.05 + .05 * hash(i + 9)); st.puff([-4 + 8 * hash(i * 1.7) + .4 * Math.sin(q), .6 + (q * .5) % 5.5, 6 - 15 * hash(i * 2.9)], .012 + .012 * hash(i * 4.1), [.22, .27, .34], 0); }
    };
    return st;
  };
})();
