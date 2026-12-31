/* ============================================================
   Hero wordmark dock — 明菜の笔记
   ------------------------------------------------------------
   On the home full-page hero, the centre logotype rides the
   scroll into the nav masthead and lands on top of the small
   「明菜の笔记」. One continuous motion; no second choreography.

   Geometry: the title stays in flow (so page scroll carries it
   up) and we add a translate+scale toward the live nav target.
   Near the end the PNG crossfades into the brush text, because
   the sticky bar flips light and a white mark would vanish.

   Pjax-safe. Honours prefers-reduced-motion. Skips non-home.
   ============================================================ */

(function () {
  'use strict';

  var hero = null;
  var title = null;
  var navName = null;
  var subtitle = null;
  var social = null;
  var resting = null;
  var range = 1;
  var ticking = false;
  var active = false;
  var lastP = -1;
  var generation = 0;

  function reducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function clamp(n, a, b) {
    return n < a ? a : n > b ? b : n;
  }

  function easeInOut(t) {
    /* Smoothstep — no bounce, just a soft accelerate / settle. */
    return t * t * (3 - 2 * t);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function isHomeHero() {
    return !!document.querySelector('#page-header.full_page #site-title');
  }

  function measureRest() {
    if (!title || !navName) return false;

    title.style.transform = '';
    title.style.opacity = '';

    var from = title.getBoundingClientRect();
    var to = navName.getBoundingClientRect();
    var scrollY = window.scrollY || document.documentElement.scrollTop || 0;

    /* Document-space box of the hero mark at the current scroll,
       so later frames can reconstruct the untransformed screen
       rect as `top - (scrollY - scroll0)` without clearing style. */
    resting = {
      scroll: scrollY,
      width: from.width,
      height: from.height,
      left: from.left,
      top: from.top + scrollY,
      cx: from.left + from.width / 2,
      cy: from.top + scrollY + from.height / 2
    };

    /* Cover most of the first viewport so the dock rides the
       leave-hero scroll, not a short flick at the top. */
    var travel = resting.cy - (to.top + to.height / 2 + scrollY);
    range = Math.max(travel * 1.05, window.innerHeight * 0.62, 240);
    return from.width > 0 && to.width > 0;
  }

  function apply(p) {
    if (!title || !navName || !resting) return;

    var scrollY = window.scrollY || document.documentElement.scrollTop || 0;
    var to = navName.getBoundingClientRect();

    /* Untransformed screen box of the hero mark right now. */
    var fromTop = resting.top - scrollY;
    var fromLeft = resting.left;
    var fromCx = fromLeft + resting.width / 2;
    var fromCy = fromTop + resting.height / 2;
    var toCx = to.left + to.width / 2;
    var toCy = to.top + to.height / 2;

    var e = easeInOut(p);
    var scale = lerp(1, to.width / resting.width, e);
    var tx = lerp(0, toCx - fromCx, e);
    var ty = lerp(0, toCy - fromCy, e);

    title.style.transform =
      'translate3d(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) + 'px,0) scale(' + scale.toFixed(4) + ')';

    /* Hold the PNG until the boxes nearly coincide, then hand
       off to the nav brush text so the sticky light bar stays
       legible. */
    var fade = clamp((p - 0.78) / 0.22, 0, 1);
    var fadeE = easeInOut(fade);
    title.style.opacity = String(1 - fadeE);
    navName.style.opacity = String(fadeE);

    var soft = 1 - easeInOut(clamp(p / 0.45, 0, 1));
    if (subtitle) subtitle.style.opacity = String(soft);
    if (social) social.style.opacity = String(soft);

    document.body.classList.toggle('hero-docking', p > 0.02 && p < 0.999);
    document.body.classList.toggle('hero-docked', p >= 0.999);

    lastP = p;
  }

  function onScroll() {
    if (!active || !resting) return;
    var scrollY = window.scrollY || document.documentElement.scrollTop || 0;
    var p = clamp(scrollY / range, 0, 1);
    if (p === lastP) return;
    apply(p);
  }

  function requestTick() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(function () {
      ticking = false;
      onScroll();
    });
  }

  function clearInline() {
    if (title) {
      title.classList.remove('hero-dock-mark');
      title.style.transform = '';
      title.style.opacity = '';
    }
    if (navName) navName.style.opacity = '';
    if (subtitle) subtitle.style.opacity = '';
    if (social) social.style.opacity = '';
    document.body.classList.remove('hero-docking', 'hero-docked', 'hero-dock-ready');
  }

  function teardown() {
    active = false;
    lastP = -1;
    resting = null;
    window.removeEventListener('scroll', requestTick);
    window.removeEventListener('resize', onResize);
    clearInline();
    hero = title = navName = subtitle = social = null;
  }

  var resizeTimer = null;
  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      if (!active) return;
      if (!measureRest()) return;
      lastP = -1;
      onScroll();
    }, 120);
  }

  function bind() {
    teardown();

    if (!isHomeHero() || reducedMotion()) return;

    var token = ++generation;

    hero = document.querySelector('#page-header.full_page');
    title = document.querySelector('#page-header.full_page #site-title');
    navName = document.querySelector('#nav .nav-site-title .site-name');
    subtitle = document.querySelector('#page-header.full_page #site-subtitle');
    social = document.querySelector('#page-header.full_page #site_social_icons');

    if (!hero || !title || !navName) return;

    title.classList.add('hero-dock-mark');
    document.body.classList.add('hero-dock-ready');

    /* Wait out the hero-settle transform so the resting box is true. */
    whenSettled(function () {
      if (token !== generation || !title || !navName) return;
      if (!measureRest()) {
        clearInline();
        return;
      }
      active = true;
      /* Seed nav mark hidden at the top of the page. */
      navName.style.opacity = '0';
      window.addEventListener('scroll', requestTick, { passive: true });
      window.addEventListener('resize', onResize);
      onScroll();
    });
  }

  function whenSettled(cb) {
    var info = document.querySelector('#page-header.full_page #site-info');
    var scrollY = window.scrollY || document.documentElement.scrollTop || 0;
    if (!info || scrollY > 0 || reducedMotion()) {
      window.requestAnimationFrame(cb);
      return;
    }
    var done = false;
    function finish() {
      if (done) return;
      done = true;
      info.removeEventListener('animationend', onEnd);
      cb();
    }
    function onEnd(ev) {
      if (ev.target !== info) return;
      finish();
    }
    info.addEventListener('animationend', onEnd);
    window.setTimeout(finish, 850);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bind);
  } else {
    bind();
  }

  document.addEventListener('pjax:complete', bind);
  document.addEventListener('pjax:success', bind);
})();
