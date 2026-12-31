/* ============================================================
   Site hero backdrop — 明菜の笔记
   ------------------------------------------------------------
   Rotates landscape stills (desktop) / portrait-or-crop frames
   (phone) as the page's bottom layer: fixed to the viewport so
   the photo stays full-bleed while content scrolls over it.

   Runs on the home page (#page-header.full_page), every menu
   module (#page-header.not-home-page), and article headers
   (#page-header.post-bg) — same full-bleed carousel + veil.

   Home keeps a bare full-viewport splash that dims as the list
   rises. Modules and articles lock the veil on so titles stay
   readable over the rotating stills.
   Side arrows let the visitor step the slideshow by hand; doing
   so resets the autoplay clock.

   Degrades quietly. No JS / no matching header / a failed first
   frame all leave Butterfly's own cover in place.
   Runs on first load and after every pjax navigation.
   ============================================================ */

(function () {
  'use strict';

  /* Desktop frames are 1440×810 landscapes in /images/hero.
     `srcM` is an 810×1440 phone frame — a portrait still or a
     tight crop of the landscape — so tall viewports keep a subject
     instead of empty side walls. `mobile` remains as a position
     fallback when a slide has no dedicated phone file. */
  var SLIDES = [
    { src: '/images/hero/hero-01.jpg', srcM: '/images/hero/hero-01-m.jpg', mobile: '60% center' },
    { src: '/images/hero/hero-02.jpg', srcM: '/images/hero/hero-02-m.jpg', mobile: '50% center' },
    { src: '/images/hero/hero-03.jpg', srcM: '/images/hero/hero-03-m.jpg', mobile: '62% center' },
    { src: '/images/hero/hero-04.jpg', srcM: '/images/hero/hero-04-m.jpg', mobile: '56% center' },
    { src: '/images/hero/hero-05.jpg', srcM: '/images/hero/hero-05-m.jpg', mobile: '50% center' },
    { src: '/images/hero/hero-06.jpg', srcM: '/images/hero/hero-06-m.jpg', mobile: '45% center' },
    { src: '/images/hero/hero-07.jpg', srcM: '/images/hero/hero-07-m.jpg', mobile: '55% 40%' },
    { src: '/images/hero/hero-08.jpg', srcM: '/images/hero/hero-08-m.jpg', mobile: '65% center' },
    { src: '/images/hero/hero-09.jpg', srcM: '/images/hero/hero-09-m.jpg', mobile: '48% 40%' },
    { src: '/images/hero/hero-10.jpg', srcM: '/images/hero/hero-10-m.jpg', mobile: '58% center' },
    { src: '/images/hero/hero-11.jpg', srcM: '/images/hero/hero-11-m.jpg', mobile: '40% 38%' },
    { src: '/images/hero/hero-12.jpg', srcM: '/images/hero/hero-12-m.jpg', mobile: '50% 35%' }
  ];

  var HOLD_MS = 6000;
  var WARM_DELAY_MS = 1200;

  /* Veil thresholds are hysteretic: dim at 50% of the first screen, lift again
     only below 38%, so a page parked right on the edge cannot flicker. */
  var DIM_AT = 0.5;
  var UNDIM_AT = 0.38;

  var timer = null;
  var warmTimer = null;
  var layers = [];
  var index = 0;
  var dimmed = false;
  var ticking = false;
  var bound = false;
  /* Module pages keep the veil locked on; only the home splash undims. */
  var lockDim = false;
  var reduceMotion = false;
  var navRoot = null;
  var mobileMq =
    window.matchMedia && window.matchMedia('(max-width: 768px)');

  function stopRotation() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  function killAll() {
    stopRotation();
    if (warmTimer) {
      clearTimeout(warmTimer);
      warmTimer = null;
    }
  }

  function isMobile() {
    return !!(mobileMq && mobileMq.matches);
  }

  function pickSrc(slide) {
    if (isMobile() && slide.srcM) return slide.srcM;
    return slide.src;
  }

  function paint(el, slide) {
    var src = pickSrc(slide);
    if (el.getAttribute('data-painted') === src) return;
    el.style.backgroundImage = 'url("' + src + '")';
    el.setAttribute('data-painted', src);
  }

  function showIndex(next) {
    if (layers.length < 2) return;
    index = (next + layers.length) % layers.length;
    for (var i = 0; i < layers.length; i++) {
      layers[i].classList.toggle('is-active', i === index);
    }
    paint(layers[index], SLIDES[index]);
  }

  function advance(delta) {
    if (typeof delta !== 'number') delta = 1;
    showIndex(index + delta);
  }

  /* The remaining frames load after the first paint has settled, so opening
     the page never competes with a dozen hero-sized downloads at once. */
  function warmRest() {
    warmTimer = setTimeout(function () {
      for (var i = 0; i < layers.length; i++) {
        if (i === index) continue;
        paint(layers[i], SLIDES[i]);
      }
    }, WARM_DELAY_MS);
  }

  /* A background tab would keep its interval and drift, so stop on hide and
     restart on show rather than skipping ticks. */
  function startRotation() {
    stopRotation();
    if (reduceMotion || layers.length < 2 || document.hidden) return;
    timer = setInterval(function () {
      advance(1);
    }, HOLD_MS);
  }

  function bumpRotation() {
    if (reduceMotion) return;
    startRotation();
  }

  function onVisibility() {
    if (document.hidden) {
      stopRotation();
    } else {
      startRotation();
    }
  }

  function setDim(on) {
    dimmed = on;
    document.body.classList.toggle('hero-dim', on);
  }

  function updateDim() {
    ticking = false;
    if (!layers.length || lockDim) return;
    var vh = window.innerHeight || 800;
    var y = window.pageYOffset || 0;
    if (!dimmed && y > vh * DIM_AT) {
      setDim(true);
    } else if (dimmed && y < vh * UNDIM_AT) {
      setDim(false);
    }
  }

  function onScroll() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(updateDim);
  }

  function stepBy(delta) {
    advance(delta);
    bumpRotation();
  }

  function onKey(event) {
    if (!document.body.classList.contains('hero-live')) return;
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    var tag = event.target && event.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || event.target.isContentEditable) {
      return;
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      stepBy(-1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      stepBy(1);
    }
  }

  function onBreakpoint() {
    if (!layers.length) return;
    for (var i = 0; i < layers.length; i++) {
      layers[i].removeAttribute('data-painted');
      if (i === index || layers[i].style.backgroundImage) {
        paint(layers[i], SLIDES[i]);
      }
    }
  }

  function buildNav() {
    var nav = document.createElement('div');
    nav.className = 'hero-nav';
    nav.setAttribute('aria-label', '背景轮播');
    nav.innerHTML =
      '<button type="button" class="hero-nav__btn hero-nav__btn--prev" aria-label="上一张">' +
      '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">' +
      '<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg></button>' +
      '<button type="button" class="hero-nav__btn hero-nav__btn--next" aria-label="下一张">' +
      '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">' +
      '<path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg></button>';

    nav.querySelector('.hero-nav__btn--prev').addEventListener('click', function () {
      stepBy(-1);
    });
    nav.querySelector('.hero-nav__btn--next').addEventListener('click', function () {
      stepBy(1);
    });

    document.body.appendChild(nav);
    return nav;
  }

  function bindOnce() {
    if (bound) return;
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    document.addEventListener('keydown', onKey);
    if (mobileMq) {
      if (mobileMq.addEventListener) mobileMq.addEventListener('change', onBreakpoint);
      else if (mobileMq.addListener) mobileMq.addListener(onBreakpoint);
    }
    bound = true;
  }

  function build() {
    var wrap = document.createElement('div');
    wrap.className = 'hero-backdrop';
    wrap.setAttribute('aria-hidden', 'true');

    layers = SLIDES.map(function (slide, i) {
      var el = document.createElement('div');
      el.className = 'hero-slide' + (i === 0 ? ' is-active' : '');
      /* Dedicated phone frames are already cropped; only landscape-only
         slides need an explicit focal point for the tall crop. */
      if (!slide.srcM && slide.mobile) {
        el.style.setProperty('--hero-pos-m', slide.mobile);
      }
      wrap.appendChild(el);
      return el;
    });

    document.body.insertBefore(wrap, document.body.firstChild);
    navRoot = buildNav();
    return wrap;
  }

  function dismantle() {
    var stale = document.querySelector('.hero-backdrop');
    if (stale && stale.parentNode) stale.parentNode.removeChild(stale);
    var staleNav = document.querySelector('.hero-nav');
    if (staleNav && staleNav.parentNode) staleNav.parentNode.removeChild(staleNav);
    document.body.classList.remove('hero-live', 'hero-dim');
    dimmed = false;
    lockDim = false;
    navRoot = null;
  }

  function init() {
    killAll();
    layers = [];
    index = 0;
    bindOnce();
    dismantle();

    /* Home + menu modules + article headers share the same backdrop. */
    var header = document.querySelector(
      '#page-header.full_page, #page-header.not-home-page, #page-header.post-bg'
    );
    if (!header || header.classList.contains('not-top-img')) return;

    /* Modules and articles land with the veil on (short banner / white
       post titles). Only the home splash undims until the list rises. */
    lockDim =
      header.classList.contains('not-home-page') ||
      header.classList.contains('post-bg');
    reduceMotion =
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    build();

    /* Only hand the header over to the backdrop once the first frame has
       actually decoded — until then Butterfly's cover is the better fallback,
       and a failed request simply leaves it in charge. */
    var first = SLIDES[0];
    var probe = new Image();
    probe.onload = function () {
      paint(layers[0], first);
      document.body.classList.add('hero-live');
      /* Modules show content at once, so the veil starts fully on. */
      if (lockDim) setDim(true);
      else updateDim();

      /* Reduced motion: one still frame, no autoplay — arrows still work. */
      if (reduceMotion) return;
      warmRest();
      startRotation();
    };
    probe.onerror = function () {
      dismantle();
    };
    probe.src = pickSrc(first);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
  document.addEventListener('pjax:complete', init);
  document.addEventListener('pjax:success', init);
})();
