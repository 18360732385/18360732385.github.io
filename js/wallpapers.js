/* ============================================================
   Wallpapers — /wallpapers/
   ------------------------------------------------------------
   Two jobs:
     1. Masonry placement. The tile widths are fluid, so each
        figure spans a computed number of 8px grid rows based on
        its intrinsic aspect ratio (carried in data-w / data-h,
        so nothing waits for images to decode).
     2. A lightbox of our own instead of the theme's fancybox:
        we need prev/next inside the *filtered* set, a download
        action and keyboard/swipe navigation.

   Runs on first load and after every pjax navigation, like
   site.js. The lightbox lives on <body> so it survives pjax.
   ============================================================ */

(function () {
  'use strict';

  var RATIO_TEXT = { landscape: '横版', portrait: '竖版', square: '方图' };

  var grid = null;
  var items = [];
  var visible = [];
  var activeFilter = 'all';
  var index = 0;
  var lastFocus = null;

  var lb = null;
  var lbImg = null;
  var lbNo = null;
  var lbTitle = null;
  var lbRes = null;
  var lbDl = null;
  var lbOpen = null;
  var lbPrev = null;
  var lbNext = null;

  /* ---------------------------------------------------------- utils */

  function pad(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function debounce(fn, wait) {
    var timer = null;
    return function () {
      clearTimeout(timer);
      timer = setTimeout(fn, wait);
    };
  }

  /* ------------------------------------------------------- masonry */

  function layout() {
    if (!grid) return;

    var style = window.getComputedStyle(grid);
    var gap = parseFloat(style.rowGap) || 18;
    var rowH = parseFloat(style.gridAutoRows) || 8;
    var cols = style.gridTemplateColumns.split(' ').filter(Boolean).length;
    var width = grid.clientWidth;
    if (!width || !cols) return;

    var colW = (width - gap * (cols - 1)) / cols;
    var bar = 46;
    var firstBar = grid.querySelector('.wp-item:not(.is-hidden) .wp-item__bar');
    if (firstBar) bar = firstBar.offsetHeight || 46;

    for (var i = 0; i < visible.length; i++) {
      var el = visible[i];
      var w = parseFloat(el.getAttribute('data-w')) || 16;
      var h = parseFloat(el.getAttribute('data-h')) || 9;
      var height = colW * (h / w) + bar + 2; /* +2 for the hairline frame */
      var span = Math.max(1, Math.ceil((height + gap) / (rowH + gap)));
      el.style.gridRowEnd = 'span ' + span;
    }
  }

  /* ------------------------------------------------------- filters */

  function applyFilter(key) {
    activeFilter = key;

    visible = items.filter(function (el) {
      var on = key === 'all' || el.getAttribute('data-ep') === key;
      el.classList.toggle('is-hidden', !on);
      return on;
    });

    var chips = document.querySelectorAll('#wallpaper-gallery .wp-chip');
    for (var i = 0; i < chips.length; i++) {
      var on = chips[i].getAttribute('data-filter') === key;
      chips[i].classList.toggle('is-active', on);
      chips[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }

    layout();
  }

  /* ------------------------------------------------------ lightbox */

  function buildLightbox() {
    if (lb) return;

    lb = document.createElement('div');
    lb.className = 'wp-lb';
    lb.id = 'wp-lightbox';
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.setAttribute('aria-label', '壁纸预览');
    lb.setAttribute('aria-hidden', 'true');
    lb.innerHTML =
      '<button class="wp-lb__close" type="button" aria-label="关闭预览">&#10005;</button>' +
      '<button class="wp-lb__nav wp-lb__nav--prev" type="button" aria-label="上一张">&#8249;</button>' +
      '<button class="wp-lb__nav wp-lb__nav--next" type="button" aria-label="下一张">&#8250;</button>' +
      '<div class="wp-lb__stage"><img class="wp-lb__img" alt=""></div>' +
      '<div class="wp-lb__bar">' +
      '<div class="wp-lb__meta">' +
      '<span class="wp-lb__no"></span>' +
      '<span class="wp-lb__title"></span>' +
      '<span class="wp-lb__res"></span>' +
      '</div>' +
      '<div class="wp-lb__actions">' +
      '<a class="wp-lb__btn wp-lb__btn--primary wp-lb__dl" href="#" download>' +
      '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">' +
      '<path d="M12 3v11m0 0 4.2-4.2M12 14l-4.2-4.2M4 17.5V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg>下载原图</a>' +
      '<a class="wp-lb__btn wp-lb__open" href="#" target="_blank" rel="noopener">新标签打开</a>' +
      '</div>' +
      '</div>';

    document.body.appendChild(lb);

    lbImg = lb.querySelector('.wp-lb__img');
    lbNo = lb.querySelector('.wp-lb__no');
    lbTitle = lb.querySelector('.wp-lb__title');
    lbRes = lb.querySelector('.wp-lb__res');
    lbDl = lb.querySelector('.wp-lb__dl');
    lbOpen = lb.querySelector('.wp-lb__open');
    lbPrev = lb.querySelector('.wp-lb__nav--prev');
    lbNext = lb.querySelector('.wp-lb__nav--next');

    lbImg.addEventListener('load', function () {
      lbImg.classList.add('is-ready');
    });

    lb.querySelector('.wp-lb__close').addEventListener('click', closeLightbox);
    lbPrev.addEventListener('click', function () { step(-1); });
    lbNext.addEventListener('click', function () { step(1); });

    /* Click on the empty stage closes; click on the picture does not. */
    lb.querySelector('.wp-lb__stage').addEventListener('click', function (event) {
      if (event.target === lbImg) return;
      closeLightbox();
    });

    /* Swipe, one gesture at a time. */
    var startX = 0;
    var startY = 0;
    var tracking = false;

    lb.addEventListener('touchstart', function (event) {
      if (event.touches.length !== 1) return;
      tracking = true;
      startX = event.touches[0].clientX;
      startY = event.touches[0].clientY;
    }, { passive: true });

    lb.addEventListener('touchend', function (event) {
      if (!tracking) return;
      tracking = false;
      var touch = event.changedTouches[0];
      var dx = touch.clientX - startX;
      var dy = touch.clientY - startY;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        step(dx < 0 ? 1 : -1);
      }
    }, { passive: true });
  }

  function render() {
    var el = visible[index];
    if (!el) return;

    var src = el.getAttribute('data-src');
    var w = el.getAttribute('data-w');
    var h = el.getAttribute('data-h');
    var ratio = el.getAttribute('data-ratio');
    var file = el.getAttribute('data-file');
    var title = el.getAttribute('data-title');
    var size = el.getAttribute('data-size');

    lbImg.classList.remove('is-ready');
    lbImg.setAttribute('width', w);
    lbImg.setAttribute('height', h);
    lbImg.setAttribute('alt', '《In Another Universe》剧照 · ' + title + '（' + (RATIO_TEXT[ratio] || '') + '）');

    /* A cached image can settle before the load event is attached. */
    if (lbImg.getAttribute('src') === src && lbImg.complete && lbImg.naturalWidth) {
      lbImg.classList.add('is-ready');
    } else {
      lbImg.setAttribute('src', src);
    }

    lbNo.textContent = pad(index + 1) + ' / ' + pad(visible.length);
    lbTitle.textContent = title;
    lbRes.textContent = w + ' × ' + h + ' · ' + size + ' · ' + (RATIO_TEXT[ratio] || '');
    lbDl.setAttribute('href', src);
    lbDl.setAttribute('download', file);
    lbOpen.setAttribute('href', src);

    var many = visible.length > 1;
    lbPrev.hidden = !many;
    lbNext.hidden = !many;

    /* Warm the neighbours so paging feels instant. */
    [index + 1, index - 1].forEach(function (i) {
      var next = visible[i];
      if (!next) return;
      var pre = new Image();
      pre.src = next.getAttribute('data-src');
    });
  }

  function step(delta) {
    if (visible.length < 2) return;
    index = (index + delta + visible.length) % visible.length;
    render();
  }

  function openLightbox(el) {
    buildLightbox();
    index = Math.max(0, visible.indexOf(el));
    lastFocus = el.querySelector('.wp-item__frame');
    render();
    lb.classList.add('is-open');
    lb.setAttribute('aria-hidden', 'false');
    document.body.classList.add('wp-no-scroll');
    lb.querySelector('.wp-lb__close').focus({ preventScroll: true });
  }

  function closeLightbox() {
    if (!lb) return;
    lb.classList.remove('is-open');
    lb.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('wp-no-scroll');
    if (lastFocus && document.contains(lastFocus)) {
      lastFocus.focus({ preventScroll: true });
    }
    lastFocus = null;
  }

  function isOpen() {
    return !!lb && lb.classList.contains('is-open');
  }

  /* --------------------------------------------------------- wiring */

  function bind() {
    var root = document.getElementById('wallpaper-gallery');
    if (!root) {
      grid = null;
      items = [];
      visible = [];
      return;
    }

    grid = root.querySelector('#wp-grid');
    if (!grid || grid.getAttribute('data-bound') === '1') {
      if (grid) layout();
      return;
    }
    grid.setAttribute('data-bound', '1');

    items = Array.prototype.slice.call(grid.querySelectorAll('.wp-item'));
    visible = items.slice();
    activeFilter = 'all';

    root.addEventListener('click', function (event) {
      var chip = event.target.closest('.wp-chip');
      if (chip) {
        applyFilter(chip.getAttribute('data-filter'));
        return;
      }

      var random = event.target.closest('.wp-random');
      if (random) {
        var pick = visible[Math.floor(Math.random() * visible.length)];
        if (pick) openLightbox(pick);
        return;
      }

      var dl = event.target.closest('.wp-item__dl');
      if (dl) {
        event.stopPropagation();
        return;
      }

      var item = event.target.closest('.wp-item');
      if (!item) return;

      /* Let modified clicks fall through to the plain <a href>. */
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openLightbox(item);
    });

    layout();

    /* Re-measure once fonts settle — a bar can grow by a pixel. */
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(layout);
    }

    if (!window.__wpResize) {
      window.__wpResize = debounce(function () {
        if (grid && document.body.contains(grid)) layout();
      }, 160);
      window.addEventListener('resize', window.__wpResize);
      window.addEventListener('orientationchange', window.__wpResize);
    }
  }

  /* Global keys — bound once, they no-op while the lightbox is closed. */
  if (!window.__wpKeys) {
    window.__wpKeys = true;
    document.addEventListener('keydown', function (event) {
      if (!isOpen()) return;
      if (event.key === 'Escape') {
        closeLightbox();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        step(1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        step(-1);
      }
    });
  }

  function init() {
    /* A pjax navigation while the viewer is open would leave the page with
       the scroll lock still applied and the old set behind the overlay. */
    if (isOpen()) closeLightbox();
    bind();
  }

  document.addEventListener('DOMContentLoaded', init);
  document.addEventListener('pjax:complete', init);
  document.addEventListener('pjax:success', init);
})();
