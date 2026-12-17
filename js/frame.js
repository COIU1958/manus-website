/* CIU — one frame loop for every scroll- and pointer-linked effect.
   Each effect splits its work into measure() (reads layout: getBoundingClientRect,
   scrollY, sizes) and mutate() (writes styles, classes, text). In a frame every
   measure runs before any mutate, so the browser lays the page out once per frame
   instead of once per script. Load this before the other scripts. */
(function () {
  'use strict';
  const followers = [];          // effects that track the scroll position
  let reads = [], writes = [], raf = 0, scrolled = false;

  function flush(now) {
    raf = 0;
    if (scrolled) {
      scrolled = false;
      for (const f of followers) {
        if (f.measure) reads.push(f.measure);
        if (f.mutate) writes.push(f.mutate);
      }
    }
    const r = reads, w = writes;
    reads = []; writes = [];
    for (let i = 0; i < r.length; i++) r[i](now);
    for (let i = 0; i < w.length; i++) w[i](now);
  }
  const request = () => { if (!raf) raf = requestAnimationFrame(flush); };
  const update = () => { scrolled = true; request(); };

  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  addEventListener('load', update);

  window.CIU_FRAME = {
    /* run fn in the read phase of the next frame */
    measure(fn) { reads.push(fn); request(); },
    /* run fn in the write phase of the next frame */
    mutate(fn) { writes.push(fn); request(); },
    /* { measure, mutate } run on every frame the page scrolls, resizes or loads */
    follow(effect) { followers.push(effect); update(); },
    /* ask the scroll followers to run next frame (after a layout change) */
    update
  };
})();
