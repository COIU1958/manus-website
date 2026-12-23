// CIU page motion. Native scrolling, anchors and phone links work independently.
(function () {
  'use strict';
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const $ = selector => document.querySelector(selector);
  const all = selector => Array.from(document.querySelectorAll(selector));
  const clamp = n => Math.min(1, Math.max(0, n));
  // js/frame.js batches layout reads before style writes; fall back to plain rAF without it
  const frame = window.CIU_FRAME || {
    measure: fn => requestAnimationFrame(fn), mutate: fn => requestAnimationFrame(fn),
    follow(e) { const run = () => requestAnimationFrame(() => { e.measure(); e.mutate(); }); addEventListener('scroll', run, { passive: true }); addEventListener('resize', run); run(); },
    update() {}
  };

  function initNav() {
    var nav = document.getElementById("nav");
    var fill = document.getElementById("progressFill");
    const hero = $('#hero');
    const skipIntro = () => hero.classList.add('skip-intro');
    // The staged opening never delays navigation or a visitor already scrolling.
    if (window.scrollY || location.hash) skipIntro();
    for (const event of ['pointerdown','keydown','focusin']) {
      document.addEventListener(event,skipIntro,{once:true,passive:true});
    }
    window.addEventListener('scroll',skipIntro,{once:true,passive:true});
    // The bar scales on the compositor (transform) instead of re-laying out its width.
    let y = 0, max = 0, scrolled = null, shown = -1;
    frame.follow({
      measure() { y = window.scrollY; max = document.documentElement.scrollHeight - window.innerHeight; },
      mutate() {
        if ((y > 40) !== scrolled) { scrolled = y > 40; nav.classList.toggle('is-scrolled', scrolled); }
        const p = Math.round((max > 0 ? clamp(y / max) : 0) * 2000) / 2000;
        if (p !== shown) { shown = p; fill.style.transform = 'scaleX(' + p + ')'; }
      }
    });

    var toggle = document.getElementById("navToggle");
    var menu = document.getElementById("mobileMenu");
    var main = document.querySelector('main');
    var footer = document.querySelector('footer');
    menu.inert = true;
    function setMenu(open, restoreFocus) {
      menu.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      menu.setAttribute('aria-hidden', String(!open));
      menu.inert = !open;
      main.inert = open;
      if (footer) footer.inert = open;
      document.body.style.overflow = open ? 'hidden' : '';
      if (open) menu.querySelector('a').focus();
      else if (restoreFocus) toggle.focus();
    }
    toggle.addEventListener('click', function () { setMenu(!menu.classList.contains('is-open'), true); });
    menu.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () { setMenu(false, false); });
    });
    document.addEventListener('keydown', function (event) {
      if (!menu.classList.contains('is-open')) return;
      if (event.key === 'Escape') { event.preventDefault(); setMenu(false, true); }
      if (event.key === 'Tab') {
        var links = Array.from(menu.querySelectorAll('a'));
        var focusable = [toggle].concat(links);
        var i = focusable.indexOf(document.activeElement);
        event.preventDefault();
        focusable[(i + (event.shiftKey ? -1 : 1) + focusable.length) % focusable.length].focus();
      }
    });
    window.matchMedia('(min-width: 981px)').addEventListener('change', function (e) {
      if (e.matches) setMenu(false, false);
    });
  }

  /* ------------------------------------------------------------------ */

  function revealSections() {
    const items = all('.reveal');
    if (!('IntersectionObserver' in window)) return;
    const show = el => {
      el.classList.add('is-visible');
      const counter = el.querySelector('[data-count]');
      if (!counter || motion.matches || !+counter.dataset.count) return;
      const start = performance.now();
      const update = now => {
        const q = motion.matches ? 1 : clamp((now - start) / 1400);
        counter.textContent = Math.round(+counter.dataset.count * (1 - (1 - q) ** 4)).toLocaleString('en-US');
        if (q < 1) requestAnimationFrame(update);
      };
      requestAnimationFrame(update);
    };
    const io = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) {
        show(entry.target);
        io.unobserve(entry.target);
      }
    }, {rootMargin:'0px 0px -4% 0px'});
    for (const item of items) {
      const box = item.getBoundingClientRect();
      if (box.top < innerHeight && box.bottom > 0) show(item);
      else io.observe(item);
    }
    document.documentElement.classList.add('enhanced');
    document.addEventListener('focusin', e => {
      const section = e.target.closest('section');
      if (section) section.querySelectorAll('.reveal:not(.is-visible)').forEach(show);
    });
    const flag = $('.quote');
    new IntersectionObserver(entries => {
      flag.classList.toggle('on-screen', entries[0].isIntersecting);
    }).observe(flag);
  }

  function chapters() {
    const links = all('#rail a');
    const navLinks = all('.nav__links a');
    const sections = links.map(link => document.getElementById(link.dataset.rail));
    links.forEach((link,i) => {
      const label = sections[i].querySelector('.section__index').textContent;
      link.setAttribute('aria-label', label.split('/').pop().replace(']', '').trim());
    });
    const list = $('.how__list');
    const steps = all('.how__item');
    const map = $('.dispatch__fallback');
    let current = -2, index = -1, pin = 1, listOn = false, mapOn = false, arrival = 1;
    let shownPin = '', shownArrival = '', currentStep = -1, shownStep = -2;
    const passed = steps.map(() => false), shownPassed = steps.map(() => null);
    // measure: every read for this frame, against a clean layout
    function measure() {
      const focus = innerHeight * .52;
      index = -1;
      sections.forEach((s, i) => { if (s.getBoundingClientRect().top <= focus) index = i; });
      const box = list.getBoundingClientRect();
      pin = clamp((focus - box.top) / box.height);
      listOn = box.top < innerHeight && box.bottom > 0;
      if (listOn) {
        currentStep = -1;
        steps.forEach((item, i) => {
          const r = item.getBoundingClientRect();
          passed[i] = r.top + 38 < focus;
          if (r.top <= focus && r.bottom > focus * .55) currentStep = i;
        });
        if (currentStep === -1) {
          for (let i = steps.length - 1; i >= 0; i--) if (passed[i]) { currentStep = i; break; }
        }
      }
      mapOn = !!(map && map.offsetParent);
      if (mapOn) {
        const rect = map.getBoundingClientRect();
        arrival = clamp((innerHeight - rect.top) / (innerHeight * .85));
      }
    }
    // mutate: write only what changed
    function mutate() {
      if (current !== index) {
        current = index;
        links.forEach((link,i) => {
          link.classList.toggle('is-active',i === index);
          if (i === index) link.setAttribute('aria-current','location');
          else link.removeAttribute('aria-current');
        });
        navLinks.forEach((link,i) => {
          link.classList.toggle('is-active',i === index);
          if (i === index) link.setAttribute('aria-current','location');
          else link.removeAttribute('aria-current');
        });
      }
      const d = motion.matches ? '1' : pin.toFixed(4);
      if (d !== shownPin) { shownPin = d; list.style.setProperty('--distance', d); }
      if (listOn) {
        steps.forEach((item, i) => {
          if (passed[i] !== shownPassed[i]) { shownPassed[i] = passed[i]; item.classList.toggle('passed', passed[i]); }
        });
        const activeStep = motion.matches ? -1 : currentStep;
        if (activeStep !== shownStep) {
          shownStep = activeStep;
          steps.forEach((item, i) => item.classList.toggle('is-current', i === activeStep));
        }
      }
      if (mapOn) {
        const a = motion.matches ? '1' : arrival.toFixed(4);
        if (a !== shownArrival) { shownArrival = a; map.style.setProperty('--arrival', a); }
      }
    }
    frame.follow({ measure, mutate });
    motion.addEventListener('change', frame.update);
  }
  // A soft light follows the pointer across the pillar cards (fine pointers only).
  // Both surface glow and border rim are fixed gradients moved by transform: no style
  // is recalculated inside the card's drawings and nothing is repainted as it moves.
  function spotlight() {
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    for (const card of all('.pillar')) {
      const glow = document.createElement('i');
      glow.className = 'pillar__glow';
      glow.setAttribute('aria-hidden', 'true');
      const rim = document.createElement('span');
      rim.className = 'pillar__rim';
      rim.setAttribute('aria-hidden', 'true');
      const rimLight = document.createElement('i');
      rim.append(rimLight);
      card.prepend(glow, rim);
      let x = 0, y = 0, box = null, queued = false;
      const measure = () => { box = card.getBoundingClientRect(); };
      const mutate = () => {
        queued = false;
        const tr = 'translate3d(' + (x - box.left).toFixed(1) + 'px,' + (y - box.top).toFixed(1) + 'px,0)';
        glow.style.transform = tr;
        rimLight.style.transform = tr;
      };
      card.addEventListener('pointermove', event => {
        x = event.clientX; y = event.clientY;
        if (!queued) { queued = true; frame.measure(measure); frame.mutate(mutate); }
      }, {passive:true});
    }
  }
  // The time in Alton, and whether it falls in office hours (Mon–Fri, 9–5 Central).
  function altonClock() {
    const cell = $('[data-alton]');
    if (!cell || !window.Intl) return;
    let parts;
    try {
      parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/Chicago', weekday: 'short', hour: 'numeric', minute: '2-digit',
        second: '2-digit', hour12: true, timeZoneName: 'short'
      });
    } catch (err) { return; }
    const timeEl = cell.querySelector('[data-alton-time]');
    const zoneEl = cell.querySelector('[data-alton-zone]');
    const status = cell.querySelector('[data-alton-status]');
    const text = cell.querySelector('[data-alton-text]');
    const days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
    let timer = 0, shown = '';
    function render() {
      const p = {};
      for (const part of parts.formatToParts(new Date())) p[part.type] = part.value;
      const day = days.indexOf(p.weekday);
      const h12 = +p.hour % 12, pm = /p/i.test(p.dayPeriod || '');
      const minutes = (h12 + (pm ? 12 : 0)) * 60 + +p.minute;
      timeEl.innerHTML = p.hour + ':' + p.minute + '<span class="sec">:' + p.second + '</span>';
      const zone = (p.dayPeriod || '') + ' ' + (p.timeZoneName || 'CT');
      if (zoneEl.textContent !== zone) zoneEl.textContent = zone;
      const weekday = day >= 1 && day <= 5;
      const open = weekday && minutes >= 540 && minutes < 1020;
      let line;
      if (open) line = 'Office hours now · until 5:00 PM';
      else if (weekday && minutes < 540) line = 'Opens today at 9:00 AM';
      else if (day >= 1 && day <= 4) line = 'Opens tomorrow at 9:00 AM';
      else line = 'Opens Monday at 9:00 AM';
      if (line !== shown) {
        shown = line;
        text.textContent = line;
        status.classList.toggle('is-open', open);
        status.hidden = false;
      }
    }
    render();
    const run = on => {
      clearInterval(timer);
      if (on) { render(); timer = setInterval(render, 1000); }
    };
    if ('IntersectionObserver' in window) new IntersectionObserver(e => run(e[0].isIntersecting)).observe(cell);
    else run(true);
  }

  $('#year').textContent = String(new Date().getFullYear());
  initNav();
  chapters();
  revealSections();
  spotlight();
  altonClock();
})();
