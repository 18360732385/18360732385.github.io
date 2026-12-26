/* ============================================================
   Interaction effects — 明菜の笔记
   ------------------------------------------------------------
   Custom cursor (oiloil-style arrow / link disc / text caret),
   click ripples, and scroll-in reveals. Tuned for Butterfly +
   pjax: the cursor node lives on <body> so it survives swaps;
   reveals are re-bound after every navigation.
   ============================================================ */

(function () {
  'use strict';

  var root = document.documentElement;
  var cursor = null;
  var cursorReady = false;
  var isText = false;
  var isLink = false;
  var isPress = false;
  var revealObserver = null;
  var cleanups = [];

  var LINK_SEL = "a, button, [role='button'], select, label, summary, .cursor-pointer, #rightside > div > button, #rightside > div > a";
  var TEXT_SEL = "input, textarea, [contenteditable='true'], [contenteditable='']";
  var REVEAL_SEL = '#recent-posts .recent-post-item, #aside-content .card-widget, .pagination, .relatedPosts > .relatedPosts-list > div';

  function finePointer() {
    return window.matchMedia && window.matchMedia('(pointer: fine)').matches;
  }

  function reducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function wideEnough() {
    return window.matchMedia && window.matchMedia('(min-width: 769px)').matches;
  }

  function canUseCursor() {
    return finePointer() && !reducedMotion() && wideEnough();
  }

  function canUseMotion() {
    return !reducedMotion();
  }

  function ensureCursor() {
    cursor = document.querySelector('.cursor-fx');
    if (cursor) {
      /* Hot-reload / older markup: rebuild so size changes take effect. */
      if (!cursor.querySelector('.cf-arrow[width="28"]')) {
        if (cursor.parentNode) cursor.parentNode.removeChild(cursor);
        cursor = null;
      } else {
        return cursor;
      }
    }

    cursor = document.createElement('div');
    cursor.className = 'cursor-fx';
    cursor.setAttribute('aria-hidden', 'true');
    cursor.innerHTML =
      '<span class="cf-shell">' +
      '<svg class="cf-arrow" viewBox="0 0 24 24" width="28" height="28">' +
      '<path d="M5.5 3.2 L18.8 11.4 L12.6 12.8 L9.9 19.6 Z"></path>' +
      '</svg><i></i>' +
      '</span>';
    document.body.appendChild(cursor);
    return cursor;
  }

  function setCursorMode(nextText, nextLink) {
    if (!cursor) return;
    if (nextText === isText && nextLink === isLink) return;
    isText = nextText;
    isLink = nextLink;
    cursor.classList.toggle('is-text', isText);
    cursor.classList.toggle('is-link', isLink && !isText);
  }

  function hideCursor() {
    if (!cursor) return;
    cursorReady = false;
    isText = false;
    isLink = false;
    isPress = false;
    cursor.classList.remove('on', 'is-text', 'is-link', 'is-press');
  }

  function onPointerMove(event) {
    if (!cursor) return;
    cursor.style.transform =
      'translate3d(' + event.clientX + 'px,' + event.clientY + 'px,0)';
    if (!cursorReady) {
      cursorReady = true;
      cursor.classList.add('on');
    }
  }

  function onPointerOver(event) {
    var target = event.target;
    if (!(target instanceof Element)) return;

    /* Cross-origin iframes (comments, embeds) can't inherit cursor:none. */
    if (target.closest('iframe')) {
      hideCursor();
      return;
    }

    var text = !!target.closest(TEXT_SEL);
    var link = !text && !!target.closest(LINK_SEL);
    setCursorMode(text, link);
  }

  function spawnRipple(x, y) {
    var el = document.createElement('span');
    el.className = 'cursor-ripple';
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    document.body.appendChild(el);
    el.addEventListener('animationend', function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    });
  }

  function onPointerDown(event) {
    if (event.button !== 0) return;
    isPress = true;
    if (cursor) cursor.classList.add('is-press');
    if (canUseCursor()) spawnRipple(event.clientX, event.clientY);
  }

  function onPointerUp() {
    isPress = false;
    if (cursor) cursor.classList.remove('is-press');
  }

  function bindCursor() {
    if (!canUseCursor()) {
      root.classList.remove('has-cursor-fx');
      if (cursor) hideCursor();
      return;
    }

    ensureCursor();
    root.classList.add('has-cursor-fx');

    var move = onPointerMove;
    var over = onPointerOver;
    var down = onPointerDown;
    var up = onPointerUp;
    var leave = hideCursor;

    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerover', over, { passive: true });
    window.addEventListener('pointerdown', down, { passive: true });
    window.addEventListener('pointerup', up, { passive: true });
    window.addEventListener('pointercancel', up, { passive: true });
    root.addEventListener('mouseleave', leave);

    cleanups.push(function () {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerover', over);
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      root.removeEventListener('mouseleave', leave);
      root.classList.remove('has-cursor-fx');
      hideCursor();
    });
  }

  function clearReveals() {
    if (revealObserver) {
      revealObserver.disconnect();
      revealObserver = null;
    }
    var nodes = document.querySelectorAll('.fx-reveal');
    Array.prototype.forEach.call(nodes, function (node) {
      node.classList.remove('fx-reveal', 'is-in');
    });
  }

  function bindReveals() {
    clearReveals();
    if (!canUseMotion()) {
      root.classList.remove('has-motion-fx');
      return;
    }

    root.classList.add('has-motion-fx');

    var nodes = document.querySelectorAll(REVEAL_SEL);
    if (!nodes.length) return;

    if (!('IntersectionObserver' in window)) {
      Array.prototype.forEach.call(nodes, function (node) {
        node.classList.add('fx-reveal', 'is-in');
      });
      return;
    }

    revealObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-in');
          revealObserver.unobserve(entry.target);
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.12 }
    );

    Array.prototype.forEach.call(nodes, function (node) {
      node.classList.add('fx-reveal');
      revealObserver.observe(node);
    });

    cleanups.push(function () {
      clearReveals();
      root.classList.remove('has-motion-fx');
    });
  }

  function teardown() {
    while (cleanups.length) {
      try {
        cleanups.pop()();
      } catch (err) {
        /* Non-fatal: keep tearing down the rest. */
      }
    }
  }

  function init() {
    teardown();
    bindCursor();
    bindReveals();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  document.addEventListener('pjax:complete', init);
  document.addEventListener('pjax:success', init);

  window.addEventListener(
    'resize',
    (function () {
      var timer = null;
      return function () {
        clearTimeout(timer);
        timer = setTimeout(init, 180);
      };
    })()
  );
})();
