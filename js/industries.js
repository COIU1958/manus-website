/* CIU — Industries: the menu, the clock and the camera operator.
   The six plates are 3D wireframe sets (js/sets/). Nothing of them loads until the
   section is near; then the renderer, then the plate on screen, then the others while
   the page is idle. A plate is a line drawing from the first frame to the last; changing
   plates is a short fade. If the sets can't run, js/industries-flat.js draws them instead. */
(() => {
  'use strict';
  let canvas = document.getElementById('trade-scene');
  const trades = document.querySelector('.trades');
  if (!canvas || !trades) return;
  const stage = canvas.parentElement;
  const controls = Array.from(document.querySelectorAll('.trades__menu button'));
  const caption = document.querySelector('.trades__plate figcaption');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const lowPower = (navigator.hardwareConcurrency || 8) <= 4 || navigator.connection?.saveData;
  const SETS = ['warehouse', 'foundry', 'steel', 'railcar', 'market', 'bridge'];
  const STILL = [5.2, 5, 11, 7, 3.1, 9];                  // the frame shown when motion is reduced
  const OUT = .22, IN = .5, SETTLE = 1.5;                 // seconds: fade down, fade up, camera coming to rest
  const dir = (document.currentScript?.src || 'js/industries.js').replace(/industries\.js.*$/, '');

  let selected = 0, inView = false, near = false, seen = false, raf = 0, last = 0, clock = 0;
  let E = null, flat = null, booting = false, S = null;
  const built = [], loading = [];

  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = dir + src; s.onload = ok; s.onerror = () => no(new Error('could not load ' + src)); document.head.append(s); });
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const idle = () => new Promise(r => window.requestIdleCallback ? requestIdleCallback(r, { timeout: 900 }) : setTimeout(r, 120));

  /* ---- quality: a pixel budget, edge smoothing and the floor's reflection, stepped down if frames run long */
  const TIERS = [
    { px: 1840, q: { msaa: 4, refl: .5 } },
    { px: 1400, q: { msaa: 4, refl: .5 } },
    { px: 1040, q: { msaa: 4, refl: .4 } },
    { px: 780, q: { msaa: 2, refl: .35 } }
  ];
  let tier = lowPower || matchMedia('(pointer: coarse)').matches ? 2 : 0, slow = 0, half = false;
  const use = n => { tier = n; Object.assign(E.q, TIERS[n].q); E.stale = true; fit(); };
  function fit() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w) return false;
    if (flat) { flat.size(Math.max(600, Math.round(Math.min(1450, w * Math.min(lowPower ? 1.2 : 2, devicePixelRatio || 1))))); return true; }
    if (!E) return false;
    const k = Math.min(devicePixelRatio || 1, 2.5, TIERS[tier].px / w);
    E.size(Math.round(w * k), Math.round(h * k), k); return true;
  }

  /* ---- loading */
  async function boot() {
    if (booting) return; booting = true;
    try {
      if (!window.WebGL2RenderingContext) throw new Error('no webgl2');
      for (const f of ['engine', 'people', 'render', 'props']) if (!window.CIU_SETS || f !== 'engine') await script('sets/' + f + '.js');
      S = window.CIU_SETS; const e = new S.Engine(canvas);
      while (!e.ready()) await wait(30);
      E = e; use(tier); await build(selected);
      phase = 'in'; at = 0; shown = selected; sync(); if (reduce.matches) still();
      for (let i = 0; i < SETS.length; i++) { await idle(); while (!near) await wait(400); if (E === e) await build(i); }
    } catch (err) {
      if (E) { console.warn('Industries set:', err); return; }
      await fallback();
    }
  }
  async function fallback() {
    // a canvas that has tried WebGL can't draw in 2D, so start from a clean one
    const c = canvas.cloneNode(); canvas.replaceWith(c); canvas = c; E = null;
    if (!window.CIU_FLAT) await script('industries-flat.js');
    flat = window.CIU_FLAT(canvas); if (!flat) return;
    API.gl = false; stage.classList.add('is-flat'); fit(); flat.paint(selected, clock, !lowPower); sync();
  }
  function build(i) {
    return loading[i] || (loading[i] = (async () => { if (!S.scenes[i]) await script('sets/' + SETS[i] + '.js'); built[i] = S.scenes[i](E); })().catch(e => { loading[i] = null; throw e; }));
  }

  /* ---- the shot */
  let phase = 'in', at = 0, shown = 0, px = 0, py = 0, tx = 0, ty = 0;
  const ease = t => 1 - Math.pow(1 - t, 3), inout = t => t * t * (3 - 2 * t);
  function shot(t, show, push) {
    const st = built[shown]; if (!st) return;
    st.np = 0; st.frame(t);
    const c = st.cam(t), V = S.V, f = V.unit(V.sub(c.at, c.eye)), r = V.unit(V.cross(f, [0, 1, 0])), k = c.focus * .05;
    c.eye = V.add(c.eye, V.add(V.mul(r, px * k), [0, -py * k * .55, 0]));
    if (push) { c.eye = V.add(c.eye, V.add(V.mul(f, -c.focus * .07 * push), V.add(V.mul(r, c.focus * .03 * push), [0, .12 * push, 0]))); }
    c.eye[1] = Math.max(.25, c.eye[1]); E.show = show; E.render(st, c, t);
  }
  function still() { if (E && built[selected]) { shown = selected; fit(); shot(STILL[selected], 1, 0); } else if (flat) { fit(); flat.paint(selected, 0, !lowPower); } }

  function draw(ms) {
    raf = requestAnimationFrame(draw);
    const gap = last ? ms - last : 16.7;
    if (last && gap < (flat ? (lowPower ? 60 : 38) : half ? 30 : 14.5)) return;     // 60 a second is plenty, also on 120 Hz screens
    const dt = Math.min(.1, gap / 1000); last = ms;
    if (flat) { clock += dt; flat.paint(selected, clock, !lowPower); return; }
    clock += dt; at += dt; px += (tx - px) * Math.min(1, dt * 3.2); py += (ty - py) * Math.min(1, dt * 3.2);
    let show = 1, push = 0;
    if (phase === 'out') {
      const k = Math.min(1, at / OUT); show = 1 - inout(k);
      if (k >= 1) { if (built[selected]) { shown = selected; phase = 'in'; at = 0; clock = 0; show = 0; } else build(selected).catch(() => {}); }
    } else if (phase === 'in') {
      if (!seen) at = 0;                                                               // the first plate waits until the stage is well on screen
      show = inout(Math.min(1, at / IN)); push = 1 - ease(Math.min(1, at / SETTLE)); if (at >= SETTLE) phase = 'live';
    }
    shot(clock, show, push);
    // sustained long frames: step the quality down; at the last step, halve the rate
    if (phase === 'live' && gap < 200) { slow = gap > (half ? 46 : 25) ? slow + 1 : Math.max(0, slow - .5); if (slow > 26) { slow = 0; if (tier < TIERS.length - 1) use(tier + 1); else half = true; } }
  }
  function sync() {
    if (inView && !document.hidden && !reduce.matches && (flat || (E && built[shown]))) { if (!raf) { fit(); last = 0; raf = requestAnimationFrame(draw); } }
    else { cancelAnimationFrame(raf); raf = 0; }
  }

  /* ---- choosing a plate. js/film.js listens for these to keep the reel in step. */
  const tell = (type, detail) => document.dispatchEvent(new CustomEvent(type, { detail }));
  function choose(n, source = 'user') {
    if (n === selected) return;
    tell('trades:before', { from: selected, to: n, source });
    selected = n;
    controls.forEach((button, i) => button.setAttribute('aria-pressed', String(i === n)));
    const name = controls[n].textContent.replace(/^\s*\d+\s*/, '');
    caption.textContent = 'Fig. 03.0' + (n + 1) + ' — ' + name;
    if (E) {
      if (reduce.matches) build(n).then(() => { if (selected === n) still(); }).catch(() => {});
      else if (phase !== 'out') {
        // turning back mid-arrival: fade out from the level already on screen
        const k = phase === 'in' ? inout(Math.min(1, at / IN)) : 1; let a = 0; while (a < 1 && 1 - inout(a) > k) a += .02;
        phase = 'out'; at = OUT * a;
      }
    } else if (flat) { clock = 0; last = 0; fit(); flat.paint(n, 0, !lowPower); }
    tell('trades:after', { index: n, source });
  }
  controls.forEach((button, i) => {
    button.addEventListener('click', () => choose(i));
    button.addEventListener('keydown', e => {
      const n = controls.length;
      const next = { ArrowDown: (i + 1) % n, ArrowRight: (i + 1) % n, ArrowUp: (i + n - 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
      if (typeof next === 'number') { e.preventDefault(); controls[next].focus(); choose(next); }
    });
  });

  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    stage.addEventListener('pointermove', e => { const b = stage.getBoundingClientRect(); tx = ((e.clientX - b.left) / b.width - .5) * 2; ty = ((e.clientY - b.top) / b.height - .5) * 2; }, { passive: true });
    stage.addEventListener('pointerleave', () => { tx = ty = 0; });
  }
  stage.addEventListener('webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(raf); raf = 0; E = null; built.length = loading.length = 0; }, true);
  stage.addEventListener('webglcontextrestored', () => { booting = false; boot(); }, true);
  new IntersectionObserver(es => { near = es[0].isIntersecting; if (near) boot(); }, { rootMargin: '1100px 0px' }).observe(stage);
  new IntersectionObserver(es => { if (es[0].isIntersecting) seen = true; }, { threshold: .45 }).observe(stage);
  new IntersectionObserver(es => { inView = es[0].isIntersecting; if (inView && reduce.matches) still(); sync(); }).observe(stage);
  new ResizeObserver(() => { if (!inView) return; if (reduce.matches || !raf) still(); else fit(); }).observe(stage);
  document.addEventListener('visibilitychange', sync);
  reduce.addEventListener('change', () => { if (reduce.matches) { phase = 'live'; still(); } sync(); });
  trades.classList.add('ready');
  const API = window.CIU_TRADES = { choose: (n, source) => choose(n, source), get index() { return selected; }, get canvas() { return canvas; }, count: SETS.length, gl: true };
  if (new URLSearchParams(location.search).has('debug')) window.SETS_DEBUG = { get E() { return E; }, built, get tier() { return tier; }, use: n => use(n), get phase() { return phase; }, still };
})();
