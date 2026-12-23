/* CIU v3 — film direction (css/film.css).
   The page plays as one night shift in one continuous shot. Native scrolling
   throughout: nothing intercepts the wheel, anchors and keys behave as before,
   and held shots use position: sticky. With reduced motion the page keeps the
   v2 behaviour (the contact layout and fonts still apply).
   No dependencies. */
(function () {
  'use strict';
  const root = document.documentElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const $ = (s, el) => (el || document).querySelector(s);
  const all = (s, el) => Array.from((el || document).querySelectorAll(s));
  const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
  const smooth = t => t * t * (3 - 2 * t);
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const live = () => !motion.matches;
  const hero = $('#hero');
  let vh = innerHeight;

  // One scroll loop for every scroll-linked shot. Each task reads layout in measure()
  // and writes in mutate(); js/frame.js runs every measure of a frame before any
  // mutate, so the page lays out once per frame rather than once per task.
  const frame = window.CIU_FRAME || {
    measure: fn => requestAnimationFrame(fn), mutate: fn => requestAnimationFrame(fn),
    follow(e) { const run = () => requestAnimationFrame(() => { e.measure(); e.mutate(); }); addEventListener('scroll', run, { passive: true }); run(); this.update = run; },
    update() {}
  };
  const tasks = [], layouts = [];
  frame.follow({
    measure() { vh = innerHeight; for (const t of tasks) t.measure(); },
    mutate() { for (const t of tasks) t.mutate(); }
  });
  const invalidate = () => frame.update();
  function relayout() { vh = innerHeight; for (const l of layouts) l(); invalidate(); }

  /* ------------------------------------------------------- the cold open */
  // index.html flags the first visit of a session; the CSS runs the shot on its own,
  // so this only ends it early when the visitor acts, and clears the flag afterwards.
  function coldOpen() {
    if (!root.classList.contains('cold-open')) return;
    let done = false;
    const end = () => { if (!done) { done = true; root.classList.remove('cold-open'); } };
    const timer = setTimeout(end, 2750);
    const skip = () => { clearTimeout(timer); end(); };
    if (!hero || hero.classList.contains('skip-intro')) return skip();
    const mo = new MutationObserver(() => {
      if (hero.classList.contains('skip-intro')) { mo.disconnect(); skip(); }
    });
    mo.observe(hero, { attributes: true, attributeFilter: ['class'] });
  }

  /* -------------------------------------------------------- title cards */
  function titleCards() {
    for (const h of all('.section__title')) {
      const lines = h.innerHTML.split(/<br\s*\/?>/i).map(x => x.trim()).filter(Boolean);
      h.innerHTML = lines.map((l, i) => '<span class="ln" style="--i:' + i + '"><span class="ln__in">' + l + '</span></span>').join(' ');
    }
  }

  // Drawing labels decode into place, character by character (DM Mono keeps the width).
  const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/[]#+';
  function decoders() {
    const items = all('.section__index, .about__visual figcaption, .dispatch figcaption');
    const play = el => {
      const { text, out } = el._dc;
      out.style.visibility = '';
      const start = performance.now() + 90, dur = 240 + text.length * 13;
      let lastSwap = 0;
      const step = now => {
        const k = clamp((now - start) / dur);
        if (now - lastSwap > 34 || k >= 1) {
          lastSwap = now;
          const n = Math.floor(smooth(k) * text.length);
          let s = '';
          for (let i = 0; i < text.length; i++) {
            const c = text[i];
            s += i < n || /\s/.test(c) ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0];
          }
          out.textContent = s;
        }
        if (k < 1) requestAnimationFrame(step);
        else out.textContent = text;
      };
      requestAnimationFrame(step);
    };
    const io = new IntersectionObserver(entries => {
      for (const e of entries) if (e.isIntersecting) { io.unobserve(e.target); play(e.target); }
    }, { rootMargin: '0px 0px -6% 0px' });
    for (const el of items) {
      const text = el.textContent.trim();
      el.innerHTML = '<span class="sr-only">' + esc(text) + '</span><span class="dc" aria-hidden="true"></span>';
      el._dc = { text, out: el.lastChild };
      el._dc.out.textContent = text;
      el._dc.out.style.visibility = 'hidden';
      io.observe(el);
    }
  }

  /* ---------------------------------------------- chapters and timecode */
  function chapters() {
    const marks = all('.chapter').map(el => ({ el, section: el.closest('section'), head: el.parentElement, cy: null, live: null }));
    const tc = $('[data-tc]'), tcName = $('[data-tc-name]');
    const named = [{ el: $('#approach'), name: 'Alton, IL' }].concat(
      all('main > section.section').map(s => {
        const idx = $('.section__index', s);
        return { el: s, name: ($('.sr-only', idx) || idx).textContent.split('/').pop().replace(']', '').trim() };
      }));
    const RUN = (4 * 60 + 58) * 24;   // the page plays as a 4:58 reel at 24 fps
    let shown = '', shownName = '', code = '', name = '';
    const pad = n => String(n).padStart(2, '0');
    tasks.push({
      measure() {
        const focus = vh * .52;
        for (const m of marks) {
          const r = m.section.getBoundingClientRect();
          m.isLive = r.top <= focus && r.bottom > focus;
          m.near = !(r.bottom < -200 || r.top > vh + 200);
          if (m.near) m.ncy = Math.round(clamp((m.head.getBoundingClientRect().top - vh * .38) * .2, -170, 170));
        }
        if (!tc) return;
        const max = document.documentElement.scrollHeight - vh;
        const f = Math.round(clamp(max > 0 ? scrollY / max : 0) * RUN);
        code = '00:' + pad(Math.floor(f / 1440)) + ':' + pad(Math.floor(f / 24) % 60) + ':' + pad(f % 24);
        name = named[0].name;
        for (const n of named) if (n.el && n.el.getBoundingClientRect().top <= focus) name = n.name;
      },
      mutate() {
        for (const m of marks) {
          if (m.isLive !== m.live) { m.live = m.isLive; m.el.classList.toggle('is-live', m.isLive); }
          if (m.near && m.ncy !== m.cy) { m.cy = m.ncy; m.el.style.setProperty('--cy', m.cy + 'px'); }
        }
        if (!tc) return;
        if (code !== shown) { shown = code; tc.textContent = code; }
        if (name !== shownName) { shownName = name; tcName.textContent = name; }
      }
    });
  }

  /* ---------------------------------------------------------- the reticle */
  // The crosshair is the system cursor itself (an image set in css/film.css), so it moves
  // with the hand at hardware speed whatever the page is doing. The bracket ring and the
  // labels are drawn here and follow it, eased in real time so they keep the same pace at
  // 60 Hz, 120 Hz or a dropped frame. The ring is four corners moved by transform: no layout.
  function reticle() {
    if (!finePointer.matches) return;
    const c = document.createElement('div');
    c.className = 'cursor';
    c.setAttribute('aria-hidden', 'true');
    c.innerHTML = '<span class="cursor__label mono"></span><span class="cursor__xy mono"></span>';
    const ring = document.createElement('div');
    ring.className = 'cursor-ring';
    ring.setAttribute('aria-hidden', 'true');
    ring.innerHTML = '<i></i><i></i><i></i><i></i>';
    const [tl, tr, bl, br] = Array.from(ring.children);
    document.body.append(ring, c);
    root.classList.add('has-cursor');
    const label = $('.cursor__label', c), xy = $('.cursor__xy', c);
    const canvases = '#scene, .trades__stage, .dispatch__stage';
    const quietRing = '.sheet__call, .trades__menu button';
    const quietLabel = '.sheet__call';
    const ARM = 7;                       // bracket arm, px (css/film.css)
    let x = -100, y = -100, cx = -100, cy = -100, w = 30, h = 30, tx = 0, ty = 0, tw = 30, th = 30;
    let target = null, shownTarget = null, on = false, shownOn = false, overCanvas = false, shownCanvas = false;
    let relabel = false, xyText = '', queued = false, last = 0, recheck = false;
    const word = el => {
      const href = el.getAttribute('href') || '';
      if (href.startsWith('tel:')) return 'Call';
      if (/^https?:/.test(href)) return 'Open';
      if (el.closest('.trades__menu')) return 'View';
      if (el.closest('.rail')) return el.getAttribute('aria-label') || 'Go';
      if (el.matches('.nav__toggle')) return 'Menu';
      return 'Go';
    };
    const place = (el, px, py) => { el.style.transform = 'translate3d(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px,0)'; };
    const syncHit = el => {
      const t = el && el.closest ? el.closest('a, button') : null;
      if (t !== target) target = t;
      overCanvas = !t && !!(el && el.closest && el.closest(canvases));
    };
    const measure = () => {
      if (recheck) {
        recheck = false;
        if (on && x >= 0 && y >= 0) {
          syncHit(document.elementFromPoint(x, y));
          if (!target && !overCanvas) on = false;
        }
      }
      tx = x; ty = y; tw = 30; th = 30;
      if (target && target.isConnected && !target.matches(quietRing)) {
        const b = target.getBoundingClientRect();
        if (b.bottom > 0 && b.top < vh && b.width > 0) {
          tx = b.left + b.width / 2; ty = b.top + b.height / 2;
          tw = Math.min(b.width + 14, 640); th = Math.min(b.height + 12, 420);
        }
      }
    };
    const mutate = now => {
      queued = false;
      if (on !== shownOn) { shownOn = on; c.classList.toggle('is-on', on); ring.classList.toggle('is-on', on); }
      if (target !== shownTarget || relabel) {
        relabel = false;
        shownTarget = target;
        const qRing = !!(target && target.matches(quietRing));
        const qLabel = !!(target && target.matches(quietLabel));
        c.classList.toggle('is-hover', !!target);
        c.classList.toggle('is-quiet', qLabel);
        ring.classList.toggle('is-hover', !!target && !qRing);
        ring.classList.toggle('is-quiet', qRing);
        if (target && !qLabel) label.textContent = word(target);
      }
      if (overCanvas !== shownCanvas) { shownCanvas = overCanvas; c.classList.toggle('is-canvas', overCanvas); }
      if (overCanvas) {
        const t = 'X ' + String(Math.round(x)).padStart(4, '0') + '  Y ' + String(Math.round(y)).padStart(4, '0');
        if (t !== xyText) { xyText = t; xy.textContent = t; }
      }
      const dt = last ? Math.min(.1, (now - last) / 1000) : 1 / 60;
      last = now;
      const k = motion.matches ? 1 : 1 - Math.exp(-dt / .06);   // ≈ the old 0.24 per frame at 60 Hz
      cx += (tx - cx) * k; cy += (ty - cy) * k; w += (tw - w) * k; h += (th - h) * k;
      c.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
      const x0 = cx - w / 2, y0 = cy - h / 2, x1 = cx + w / 2 - ARM, y1 = cy + h / 2 - ARM;
      place(tl, x0, y0); place(tr, x1, y0); place(bl, x0, y1); place(br, x1, y1);
      if (Math.abs(tx - cx) + Math.abs(ty - cy) + Math.abs(tw - w) + Math.abs(th - h) > .4) kick();
      else last = 0;
    };
    const kick = () => { if (!queued) { queued = true; frame.measure(measure); frame.mutate(mutate); } };
    addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') { if (on) { on = false; kick(); } return; }
      x = e.clientX; y = e.clientY;
      if (!on) { cx = x; cy = y; on = true; }
      syncHit(e.target);
      kick();
    }, { passive: true });
    addEventListener('scroll', () => {
      if (!on) return;
      recheck = true;
      if (!target) { on = false; overCanvas = false; }
      kick();
    }, { passive: true });
    document.documentElement.addEventListener('mouseleave', () => { on = false; target = null; overCanvas = false; kick(); });
    addEventListener('click', () => { if (target) { relabel = true; kick(); } });
  }

  // A soft light follows the pointer across the framed figures. Like the pillar light
  // (js/main.js) it is a fixed gradient moved by transform, so nothing repaints.
  function spots() {
    if (!finePointer.matches) return;
    for (const el of all('.about__frame, .trades__stage')) {
      const s = document.createElement('span');
      s.className = 'spot';
      s.setAttribute('aria-hidden', 'true');
      s.innerHTML = '<i></i>';
      el.append(s);
      const light = s.firstChild;
      let x = 0, y = 0, box = null, queued = false;
      const measure = () => { box = el.getBoundingClientRect(); };
      const mutate = () => {
        queued = false;
        light.style.transform = 'translate3d(' + (x - box.left).toFixed(0) + 'px,' + (y - box.top).toFixed(0) + 'px,0)';
      };
      el.addEventListener('pointermove', e => {
        x = e.clientX; y = e.clientY;
        if (!queued) { queued = true; frame.measure(measure); frame.mutate(mutate); }
      }, { passive: true });
    }
  }

  /* --------------------------------------------------------------- stats */
  const STRIP = '0\n1\n2\n3\n4\n5\n6\n7\n8\n9\n0\n1\n2\n3\n4\n5\n6\n7\n8\n9';
  function odometers() {
    for (const stat of all('.stat')) {
      const num = $('.stat__num', stat);
      const text = num.textContent.trim();
      let k = 0;
      const html = Array.from(text).map(ch => /\d/.test(ch)
        ? '<span class="odo" style="--n:' + ch + ';--i:' + (k++) + '"><span class="odo__ghost">' + ch + '</span><span class="odo__strip">' + STRIP + '</span></span>'
        : '<span class="odo-c">' + esc(ch) + '</span>').join('');
      num.innerHTML = '<span class="sr-only">' + esc(text) + '</span><span class="odo-num' + (text === '$0' ? ' is-zero' : '') + '" aria-hidden="true">' + html + '</span>';
      if (text === '50') {
        const dots = document.createElement('span');
        dots.className = 'stat__dots';
        dots.setAttribute('aria-hidden', 'true');
        dots.innerHTML = Array.from({ length: 50 }, (_, i) => '<i style="--k:' + i + '"></i>').join('');
        stat.append(dots);
      }
    }
    const stats = $('.stats');
    if (stats) new IntersectionObserver((entries, io) => {
      if (entries[0].isIntersecting) { stats.classList.add('is-cut'); io.disconnect(); }
    }, { rootMargin: '0px 0px -10% 0px' }).observe(stats);
  }

  /* --------------------------------------------------------------- about */
  function about() {
    const fig = $('.about__visual');
    let p = null, shownP = null;
    if (fig) tasks.push({
      measure() {
        const r = fig.getBoundingClientRect();
        p = r.bottom < -100 || r.top > vh + 100 ? null : clamp((vh - r.top) / (vh + r.height)).toFixed(3);
      },
      mutate() { if (p !== null && p !== shownP) { shownP = p; fig.style.setProperty('--p', p); } }
    });
    const io = new IntersectionObserver(entries => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-inked'); io.unobserve(e.target); }
    }, { rootMargin: '0px 0px -38% 0px' });
    all('mark.ink').forEach(m => io.observe(m));

    // Interactive blueprint X-ray scanner on FIG. 01 once the initial laser reveal completes.
    const portrait = $('.portrait', fig);
    const printImg = $('.portrait__print', fig);
    const scan = $('.portrait__scan', fig);
    if (fig && portrait && scan && finePointer.matches) {
      let ready = false, hover = false, cur = 0, target = 0, width = 0, px = 0, box = null, queued = false, last = 0, armed = false;
      const activate = () => {
        if (ready) return;
        ready = true;
        portrait.classList.add('is-xray-ready');
        if (hover) kick();
      };
      const arm = () => {
        if (armed) return;
        armed = true;
        if (printImg) printImg.addEventListener('animationend', activate, { once: true });
        setTimeout(activate, 2300);
      };
      if (fig.classList.contains('is-visible')) arm();
      else {
        const mo = new MutationObserver(() => {
          if (fig.classList.contains('is-visible')) { mo.disconnect(); arm(); }
        });
        mo.observe(fig, { attributes: true, attributeFilter: ['class'] });
      }
      const measure = () => {
        box = portrait.getBoundingClientRect();
        width = box.width;
        if (hover && width > 0) target = clamp(1 - (px - box.left) / width);
      };
      const mutate = now => {
        queued = false;
        const dt = last ? Math.min(.1, (now - last) / 1000) : 1 / 60;
        last = now;
        const k = 1 - Math.exp(-dt / .075);
        cur += (target - cur) * k;
        if (Math.abs(target - cur) < .0015) { cur = target; last = 0; }
        portrait.style.setProperty('--xray', (cur * 100).toFixed(2) + '%');
        if (width > 0) scan.style.transform = 'translate3d(' + ((1 - cur) * width).toFixed(1) + 'px,0,0)';
        portrait.style.setProperty('--scan-on', hover || cur > .004 ? '1' : '0');
        if (cur !== target) kick();
      };
      const kick = () => { if (!queued) { queued = true; frame.measure(measure); frame.mutate(mutate); } };
      portrait.addEventListener('pointerenter', e => {
        if (e.pointerType === 'touch') return;
        hover = true; px = e.clientX;
        if (ready) kick();
      }, { passive: true });
      portrait.addEventListener('pointermove', e => {
        if (e.pointerType === 'touch') return;
        hover = true; px = e.clientX;
        if (ready) kick();
      }, { passive: true });
      portrait.addEventListener('pointerleave', () => {
        hover = false; target = 0;
        if (ready) kick();
      });
    }
  }

  /* ------------------------------------------------------------- why ciu */
  function pillars() {
    for (const card of all('.pillar')) {
      const d = parseFloat(card.style.getPropertyValue('--d')) || 0;
      const settle = () => setTimeout(() => card.classList.add('is-settled'), 1450 + d * 1700);
      if (card.classList.contains('is-visible')) settle();
      else {
        const mo = new MutationObserver(() => { if (card.classList.contains('is-visible')) { mo.disconnect(); settle(); } });
        mo.observe(card, { attributes: true, attributeFilter: ['class'] });
      }
      if (!finePointer.matches) continue;
      // one tilt per frame however fast the pointer reports; --rx/--ry are registered as
      // non-inherited (css/film.css), so setting them restyles the card, not its drawings
      let x = 0, y = 0, b = null, queued = false;
      const measure = () => { b = card.getBoundingClientRect(); };
      const mutate = () => {
        queued = false;
        if (!card.classList.contains('is-settled') || !b.width) return;
        const px = (x - b.left) / b.width - .5, py = (y - b.top) / b.height - .5;
        card.style.setProperty('--ry', (px * 9).toFixed(2) + 'deg');
        card.style.setProperty('--rx', (-py * 7).toFixed(2) + 'deg');
      };
      card.addEventListener('pointermove', e => {
        if (!card.classList.contains('is-settled')) return;
        x = e.clientX; y = e.clientY;
        if (!queued) { queued = true; frame.measure(measure); frame.mutate(mutate); }
      }, { passive: true });
      card.addEventListener('pointerleave', () => { frame.mutate(() => { card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg'); }); });
    }
  }

  /* ----------------------------------------------------- industries reel */
  // The section scrolls like any other (v4: no longer held while the page scrolls).
  // Tap or click a name, or use the arrow keys, to switch plates; while the reel is
  // on screen and nobody is pointing at it, it advances by itself every 10 seconds.
  function reel() {
    const wrap = $('.reel'), trades = $('.trades'), T = window.CIU_TRADES;
    if (!wrap || !trades || !T) return;
    const caption = $('.trades__plate figcaption');
    for (const b of all('.trades__menu button')) {
      const i = document.createElement('i');
      i.className = 'trades__prog';
      i.setAttribute('aria-hidden', 'true');
      b.append(i);
    }
    // scan wipe: the outgoing plate is held on a copy and cut away behind a crimson line
    const ghost = document.createElement('canvas');
    ghost.className = 'trades__ghost';
    ghost.setAttribute('aria-hidden', 'true');
    const scan = document.createElement('span');
    scan.className = 'trades__scan';
    scan.setAttribute('aria-hidden', 'true');
    T.canvas.after(ghost, scan);
    const gtx = ghost.getContext('2d');
    let wipes = [];
    document.addEventListener('trades:before', e => {
      if (!root.classList.contains('film') || !gtx || !ghost.animate) return;
      // the wireframe sets fade from one to the next by themselves (js/industries.js);
      // only the flat fallback plates need the outgoing picture held on a copy
      if (!T.gl) {
        const src = T.canvas;
        if (ghost.width !== src.width || ghost.height !== src.height) { ghost.width = src.width; ghost.height = src.height; }
        gtx.clearRect(0, 0, ghost.width, ghost.height);
        gtx.drawImage(src, 0, 0);
      }
      const fwd = e.detail.to > e.detail.from;
      wipes.forEach(a => a.cancel());
      const timing = { duration: 860, easing: 'cubic-bezier(.65,0,.25,1)', fill: 'forwards' };
      wipes = [
        !T.gl && ghost.animate([{ clipPath: 'inset(0 0 0 0)' }, { clipPath: fwd ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)' }], timing),
        scan.animate([
          { left: fwd ? '0%' : '100%', opacity: 0 },
          { opacity: 1, offset: .06 },
          { opacity: 1, offset: .92 },
          { left: fwd ? '100%' : '0%', opacity: 0 }
        ], timing)
      ].filter(Boolean);
    });
    document.addEventListener('trades:after', () => {
      caption.classList.remove('is-new'); void caption.offsetWidth; caption.classList.add('is-new');
      // cleanly restart the 10s progress bar on the newly active industry row
      const activeProg = $('.trades__menu button[aria-pressed=true] .trades__prog');
      if (activeProg) { activeProg.style.animation = 'none'; void activeProg.offsetWidth; activeProg.style.animation = ''; }
    });
    // auto-advance: the progress line under the current name runs for 10 seconds
    trades.addEventListener('animationend', e => {
      if (!wrap.classList.contains('is-auto') || !e.target.classList.contains('trades__prog')) return;
      if (!wrap.classList.contains('is-rolling')) return;
      const btn = e.target.closest('button');
      if (!btn || btn.getAttribute('aria-pressed') !== 'true') return;
      T.choose((T.index + 1) % T.count, 'auto');
    });
    new IntersectionObserver(entries => wrap.classList.toggle('is-rolling', entries[0].isIntersecting), { threshold: .35 }).observe(trades);
    layouts.push(() => wrap.classList.toggle('is-auto', root.classList.contains('film')));

    // Restrained 3D perspective micro-tilt on the Industries stage plate (fine pointers only)
    const stage = $('.trades__stage');
    if (stage && finePointer.matches) {
      let x = 0, y = 0, b = null, queued = false;
      const measure = () => { b = stage.getBoundingClientRect(); };
      const mutate = () => {
        queued = false;
        if (!b || !b.width) return;
        const px = (x - b.left) / b.width - .5, py = (y - b.top) / b.height - .5;
        stage.style.setProperty('--ty', (px * 4.4).toFixed(2) + 'deg');
        stage.style.setProperty('--tx', (-py * 3.4).toFixed(2) + 'deg');
      };
      stage.addEventListener('pointermove', e => {
        if (e.pointerType !== 'mouse') return;
        x = e.clientX; y = e.clientY;
        if (!queued) { queued = true; frame.measure(measure); frame.mutate(mutate); }
      }, { passive: true });
      stage.addEventListener('pointerleave', () => {
        frame.mutate(() => { stage.style.setProperty('--tx', '0deg'); stage.style.setProperty('--ty', '0deg'); });
      });
    }
  }

  /* -------------------------------------------- how we work: the headlamp */
  function track() {
    const section = $('#how'), wrap = $('.how__track'), list = $('.how__list');
    if (!wrap || !list) return;
    let shown = -1, lamp = -1, d = null;
    tasks.push({
      measure() {
        const r = list.getBoundingClientRect();
        d = r.bottom < -50 || r.top > vh + 50 ? null : clamp((vh * .52 - r.top) / r.height);
      },
      mutate() {
        if (d === null) return;
        const v = Math.round(d * 1000) / 1000;
        if (v !== shown) {
          shown = v;
          wrap.style.setProperty('--d', v);
          if (section) section.style.setProperty('--how-p', v);
        }
        const on = d > .002 && d < .998 ? 1 : 0;
        if (on !== lamp) { lamp = on; wrap.style.setProperty('--lamp', on); }
      }
    });
  }

  /* -------------------------------------------- magnetic tactile controls */
  function magnets() {
    if (!finePointer.matches) return;
    for (const el of all('.btn, .nav__call, .sheet__orb')) {
      el.classList.add('is-mag');
      const host = el.classList.contains('sheet__orb') ? el.closest('.sheet__call') || el : el;
      const pull = el.classList.contains('sheet__orb') ? 5 : 3.5;
      let x = 0, y = 0, b = null, queued = false;
      const measure = () => { b = el.getBoundingClientRect(); };
      const mutate = () => {
        queued = false;
        if (!b || !b.width) return;
        if (el.classList.contains('reveal') && !el.classList.contains('is-visible')) return;
        const dx = clamp((x - (b.left + b.width / 2)) / (b.width * .6), -1, 1) * pull;
        const dy = clamp((y - (b.top + b.height / 2)) / (b.height * .6), -1, 1) * pull;
        el.style.setProperty('--mx', dx.toFixed(1) + 'px');
        el.style.setProperty('--my', dy.toFixed(1) + 'px');
      };
      host.addEventListener('pointermove', e => {
        if (e.pointerType !== 'mouse') return;
        x = e.clientX; y = e.clientY;
        if (!queued) { queued = true; frame.measure(measure); frame.mutate(mutate); }
      }, { passive: true });
      host.addEventListener('pointerleave', () => {
        frame.mutate(() => { el.style.setProperty('--mx', '0px'); el.style.setProperty('--my', '0px'); });
      });
    }
  }

  /* --------------------------------------------- the quote: a held shot */
  function quote() {
    const q = $('.quote'), bq = $('.quote blockquote');
    if (!q || !bq) return;
    const words = bq.textContent.trim().split(/\s+/);
    bq.innerHTML = words.map((w, i) => '<span class="w" style="--k:' + (i / words.length).toFixed(3) + '">' + esc(w) + '</span>').join(' ');
    let held = false, said = null, bars = null, shown = -1;
    layouts.push(() => {
      held = root.classList.contains('film');
      q.classList.toggle('is-held', held);
      if (!held) { q.style.removeProperty('--q'); q.classList.remove('is-said'); setBars(false); }
    });
    function setBars(v) { if (v !== bars) { bars = v; root.classList.toggle('lb-on', v); } }
    let r = null, p = 0;
    tasks.push({
      measure() {
        if (!held) return;
        r = q.getBoundingClientRect();
        const range = r.height - vh;
        p = range > 0 ? clamp(-r.top / range) : 1;
      },
      mutate() {
        if (!held || !r) return;
        const v = Math.round(clamp((p - .08) / .64) * 500) / 500;
        if (v !== shown) { shown = v; q.style.setProperty('--q', v); }
        const isSaid = v > .985;
        if (isSaid !== said) { said = isSaid; q.classList.toggle('is-said', isSaid); }
        setBars(r.top < vh * .02 && r.bottom > vh * .98 && p > .02 && p < .97);
      }
    });
  }

  /* ------------------------------------- contact: Alton to the phone number */
  function leader() {
    const layout = $('.contact__layout'), fig = $('.dispatch'), call = $('.sheet__call'), number = $('.sheet__number');
    if (!layout || !fig || !call || !number) return;
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'leader');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = '<path pathLength="1"></path><circle r="3"></circle><circle r="2.5"></circle>';
    layout.append(svg);
    const path = svg.firstChild, dot0 = path.nextSibling, dot1 = dot0.nextSibling;
    const stage = $('.dispatch__stage', fig);
    let on = false, queued = false, drawn = '', L, S, C, N;
    const measure = () => {
      L = layout.getBoundingClientRect(); S = stage.getBoundingClientRect();
      C = call.getBoundingClientRect(); N = number.getBoundingClientRect();
    };
    const draw = () => {
      queued = false;
      if (!fig.hq || innerWidth < 1200) return;
      const bx = S.left - L.left + fig.hq[0], by = S.top - L.top + fig.hq[1];
      const ex = N.left - L.left - 14, ey = N.top - L.top + N.height / 2;
      const x1 = C.left - L.left - 24, k = 20;
      const d = 'M' + bx.toFixed(1) + ',' + by.toFixed(1) + ' L' + (bx + k).toFixed(1) + ',' + (by + k).toFixed(1) +
        ' L' + x1.toFixed(1) + ',' + (by + k).toFixed(1) + ' L' + x1.toFixed(1) + ',' + ey.toFixed(1) + ' L' + ex.toFixed(1) + ',' + ey.toFixed(1);
      if (d !== drawn) {   // the map moves with its camera; redraw the line only when it does
        drawn = d;
        path.setAttribute('d', d);
        dot0.setAttribute('cx', bx.toFixed(1)); dot0.setAttribute('cy', by.toFixed(1));
        dot1.setAttribute('cx', ex.toFixed(1)); dot1.setAttribute('cy', ey.toFixed(1));
      }
      if (on) loop();
    };
    const loop = () => { if (!queued) { queued = true; frame.measure(measure); frame.mutate(draw); } };
    const show = v => {
      on = v && root.classList.contains('film');
      svg.classList.toggle('is-on', on);
      if (on) loop();
    };
    call.addEventListener('pointerenter', () => show(true));
    call.addEventListener('pointerleave', () => show(false));
    call.addEventListener('focus', () => show(true));
    call.addEventListener('blur', () => show(false));
  }

  /* ---------------------------------------------------------------- start */
  const filmOn = () => root.classList.toggle('film', live());
  filmOn();
  if (live()) {
    coldOpen();
    titleCards();
    decoders();
    odometers();
    about();
    pillars();
    reel();
    track();
    quote();
    leader();
    chapters();
    reticle();
    spots();
    magnets();
  }
  motion.addEventListener('change', () => {
    filmOn();
    if (!live()) {
      root.classList.remove('cold-open', 'lb-on', 'has-cursor');
      all('.cursor, .cursor-ring').forEach(el => el.remove());
    }
    relayout();
  });
  addEventListener('resize', relayout);
  addEventListener('load', relayout);
  relayout();
})();
