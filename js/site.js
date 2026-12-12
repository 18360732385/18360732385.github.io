/* ============================================================
   Site behaviour — 明菜の笔记
   ------------------------------------------------------------
   1. Article copyright: show only the article title, styled like
      the author link next to it. Clicking copies the full URL and
      pops a small "复制成功" toast.
   2. Reader tools in the right-side dock: jump to page bottom, and
      (post pages only) step the article font size up or down.
   Runs on first load and after every pjax navigation.
   ============================================================ */

(function () {
  'use strict';

  var COPIED_MS = 1600;
  var toastTimer = null;

  function decode(url) {
    try {
      return decodeURI(url);
    } catch (err) {
      try {
        return decodeURIComponent(url);
      } catch (err2) {
        return url;
      }
    }
  }

  function articleTitle(url) {
    var heading = document.querySelector('h1.post-title');
    if (heading && heading.textContent.trim()) return heading.textContent.trim();

    var meta = document.querySelector('meta[property="og:title"]');
    if (meta && meta.content.trim()) return meta.content.trim();

    var docTitle = document.title.split(/\s*[|｜]\s*/)[0].trim();
    if (docTitle) return docTitle;

    /* Last resort: the slug from the permalink. */
    var stripped = decode(url).replace(/^https?:\/\//, '').replace(/\/+$/, '');
    var segments = stripped.split('/').filter(Boolean);
    return segments.length ? segments[segments.length - 1] : stripped;
  }

  function legacyCopy(text) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (err) {
      ok = false;
    }
    document.body.removeChild(area);
    return ok;
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () {
        /* Clipboard API can be blocked (permissions, non-secure origin). */
        if (!legacyCopy(text)) throw new Error('copy failed');
      });
    }
    return new Promise(function (resolve, reject) {
      legacyCopy(text) ? resolve() : reject(new Error('copy failed'));
    });
  }

  function showToast(message, success, iconClass) {
    var toast = document.querySelector('.copy-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'copy-toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.appendChild(toast);
    }

    var icon = document.createElement('i');
    icon.className = (iconClass || (success ? 'fas fa-check' : 'fas fa-xmark')) + ' copy-toast__icon';
    icon.setAttribute('aria-hidden', 'true');
    var label = document.createElement('span');
    label.textContent = message;

    toast.textContent = '';
    toast.appendChild(icon);
    toast.appendChild(label);
    toast.classList.add('is-visible');

    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toast.classList.remove('is-visible');
    }, COPIED_MS);
  }

  function setupLink(anchor) {
    if (anchor.dataset.copyReady === '1') return;
    anchor.dataset.copyReady = '1';

    var url = anchor.getAttribute('href') || '';
    var fullUrl = decode(url);
    var title = articleTitle(url);
    var hint = '点击复制文章链接：' + fullUrl;
    var timer = null;

    /* Keep the anchor (and its native right-click "copy link") but show the
       article title, matching the author link's plain underlined format. */
    anchor.textContent = title;
    anchor.setAttribute('title', hint);
    anchor.setAttribute('aria-label', hint);

    function feedback(message, success) {
      anchor.setAttribute('title', message);
      showToast(message, success);
      clearTimeout(timer);
      timer = setTimeout(function () {
        anchor.setAttribute('title', hint);
      }, COPIED_MS);
    }

    anchor.addEventListener('click', function (event) {
      event.preventDefault();
      copyText(fullUrl).then(function () {
        feedback('复制成功', true);
      }).catch(function () {
        feedback('复制失败，请右键复制链接地址', false);
      });
    });
  }

  /* ============================================================
     Reader tools — right-side dock
     ------------------------------------------------------------
     Butterfly renders #rightside-config-show on every page, and pjax
     swaps that node out on each navigation. So the extra buttons are
     rebuilt in init() instead of being baked into the theme template,
     and the saved font scale is re-applied every time.
     ============================================================ */

  var FONT_KEY = 'reader-font-percent';
  var FONT_MIN = 90;
  var FONT_MAX = 140;
  var FONT_STEP = 10;
  var fontPercent = 100;

  function readFontPercent() {
    try {
      var saved = parseInt(window.localStorage.getItem(FONT_KEY), 10);
      if (saved && saved >= FONT_MIN && saved <= FONT_MAX) {
        return Math.round(saved / FONT_STEP) * FONT_STEP;
      }
    } catch (err) {
      /* localStorage can be blocked; fall back to the default. */
    }
    return 100;
  }

  function saveFontPercent(value) {
    try {
      window.localStorage.setItem(FONT_KEY, String(value));
    } catch (err) {
      /* Non-fatal: the size still applies for this page view. */
    }
  }

  function applyFontPercent(value) {
    document.documentElement.style.setProperty('--reader-font-scale', String(value / 100));
  }

  function makeDockButton(id, title, iconClass) {
    var button = document.createElement('button');
    button.type = 'button';
    button.id = id;
    button.title = title;
    button.setAttribute('aria-label', title);
    if (iconClass) {
      var icon = document.createElement('i');
      icon.className = iconClass;
      icon.setAttribute('aria-hidden', 'true');
      button.appendChild(icon);
    }
    return button;
  }

  function makeFontButton(id, sign, title) {
    var button = makeDockButton(id, title);
    var glyph = document.createElement('span');
    glyph.className = 'reader-fs';
    glyph.setAttribute('aria-hidden', 'true');
    glyph.appendChild(document.createTextNode('A'));
    var sup = document.createElement('sup');
    sup.textContent = sign;
    glyph.appendChild(sup);
    button.appendChild(glyph);
    return button;
  }

  function scrollToBottom() {
    var doc = document.documentElement;
    var height = Math.max(document.body.scrollHeight, doc.scrollHeight);
    var top = Math.max(0, height - window.innerHeight);
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* Skip the theme's helper: it subtracts a 70px nav offset, which
       would stop short of the real bottom. */
    if ('scrollBehavior' in doc.style) {
      window.scrollTo({ top: top, behavior: reduced ? 'auto' : 'smooth' });
      return;
    }
    window.scrollTo(0, top);
  }

  function syncFontButtons(plus, minus) {
    if (!plus || !minus) return;
    plus.disabled = fontPercent >= FONT_MAX;
    minus.disabled = fontPercent <= FONT_MIN;
  }

  function changeFont(step, plus, minus) {
    var next = Math.min(FONT_MAX, Math.max(FONT_MIN, fontPercent + step));
    if (next === fontPercent) {
      showToast(step > 0 ? '已经是最大字号' : '已经是最小字号', false, 'fas fa-font');
      return;
    }

    fontPercent = next;
    saveFontPercent(next);
    applyFontPercent(next);
    syncFontButtons(plus, minus);
    showToast('字号 ' + next + '%', true, 'fas fa-font');
  }

  /* ============================================================
     Clear screen — home only
     ------------------------------------------------------------
     The 清屏 entry in the settings group turns the page into the
     wallpaper alone: every layer goes away in the same frame.
     Hover then brings back only what that corner is for —
       · left/right edge  → both hero switches
       · bottom-right     → the clear toggle, click again to restore
     The dock stays disarmed until the pointer leaves the corner
     once, so the button that was just clicked cannot pop back
     under the cursor. Touch screens have no hover: a tap restores.
     Built here (not in the theme's pug) so pjax rebuilds it and a
     theme update keeps it.
     ============================================================ */

  var CLEAR_CLASS = 'screen-clear';
  var CLEAR_ARMED_CLASS = 'clear-armed';
  var clearArmed = false;

  function clearScreenOn() {
    return document.documentElement.classList.contains(CLEAR_CLASS);
  }

  function syncClearButton(active) {
    var button = document.getElementById('clear-screen');
    if (!button) return;
    var label = active ? '恢复页面' : '清屏';
    button.title = label;
    button.setAttribute('aria-label', label);
  }

  function onClearScreenClick() {
    exitClearScreen();
  }

  function onClearScreenKey(event) {
    if (event.key === 'Escape') exitClearScreen();
  }

  /* Matches the bottom-right hover target in design-system.css:
     200px wide, min(300px, 42vh) tall. */
  function inClearCorner(x, y) {
    var height = window.innerHeight || 0;
    return (
      x > (window.innerWidth || 0) - 200 &&
      y > height - Math.min(300, height * 0.42)
    );
  }

  function armClearHotzones(event) {
    if (!clearScreenOn() || clearArmed) return;
    if (inClearCorner(event.clientX, event.clientY)) return;

    clearArmed = true;
    document.body.classList.add(CLEAR_ARMED_CLASS);
    document.removeEventListener('pointermove', armClearHotzones);
  }

  function exitClearScreen() {
    if (!clearScreenOn()) return;
    clearArmed = false;
    document.documentElement.classList.remove(CLEAR_CLASS);
    document.body.classList.remove(CLEAR_CLASS, CLEAR_ARMED_CLASS);
    document.removeEventListener('pointermove', armClearHotzones);
    document.removeEventListener('click', onClearScreenClick);
    document.removeEventListener('keydown', onClearScreenKey);
    syncClearButton(false);
  }

  function enterClearScreen() {
    /* The backdrop only goes live once the first hero frame decodes. */
    if (!document.body.classList.contains('hero-live') || !document.querySelector('.hero-backdrop')) {
      showToast('壁纸还没准备好，请稍后再试', false, 'fas fa-image');
      return;
    }

    document.documentElement.classList.add(CLEAR_CLASS);
    document.body.classList.add(CLEAR_CLASS);
    syncClearButton(true);

    clearArmed = false;
    document.body.classList.remove(CLEAR_ARMED_CLASS);
    document.addEventListener('pointermove', armClearHotzones, { passive: true });
    document.addEventListener('keydown', onClearScreenKey);

    /* A tap is the only way back when nothing can be hovered. */
    if (window.matchMedia && window.matchMedia('(hover: none)').matches) {
      window.setTimeout(function () {
        if (clearScreenOn()) document.addEventListener('click', onClearScreenClick);
      }, 0);
    }
  }

  function onClearButtonClick() {
    if (clearScreenOn()) {
      exitClearScreen();
    } else {
      enterClearScreen();
    }
  }

  function setupClearScreen() {
    if (!document.querySelector('#page-header.full_page')) return;

    var dock = document.getElementById('rightside-config-hide');
    if (!dock || document.getElementById('clear-screen')) return;

    var button = makeDockButton('clear-screen', '清屏', 'fas fa-broom');
    button.addEventListener('click', onClearButtonClick);
    dock.appendChild(button);
  }

  function setupReaderTools() {
    var dock = document.getElementById('rightside-config-show');
    if (!dock) return;

    /* Jump to bottom, right below the theme's back-to-top button. */
    var goUp = document.getElementById('go-up');
    if (goUp && !document.getElementById('go-down')) {
      var goDown = makeDockButton('go-down', '跳转至页面最下方', 'fas fa-arrow-down');
      goDown.addEventListener('click', scrollToBottom);
      goUp.parentNode.insertBefore(goDown, goUp.nextSibling);
    }

    /* Font size controls belong to article detail pages only. */
    if (!document.getElementById('post')) return;

    var plus = document.getElementById('font-plus');
    var minus = document.getElementById('font-minus');
    if (plus && minus) {
      syncFontButtons(plus, minus);
      return;
    }

    plus = makeFontButton('font-plus', '+', '增大字号');
    minus = makeFontButton('font-minus', '−', '减小字号');
    plus.addEventListener('click', function () {
      changeFont(FONT_STEP, plus, minus);
    });
    minus.addEventListener('click', function () {
      changeFont(-FONT_STEP, plus, minus);
    });

    dock.insertBefore(plus, dock.firstChild);
    dock.insertBefore(minus, plus.nextSibling);
    syncFontButtons(plus, minus);
  }

  function init() {
    /* A pjax swap under a cleared screen would leave a blank page. */
    exitClearScreen();

    var anchors = document.querySelectorAll('.post-copyright__type .post-copyright-info a');
    Array.prototype.forEach.call(anchors, setupLink);
    setupClearScreen();
    setupReaderTools();
  }

  fontPercent = readFontPercent();
  applyFontPercent(fontPercent);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  document.addEventListener('pjax:complete', init);

  /* Butterfly's pjax lib also fires its own event name in some versions. */
  document.addEventListener('pjax:success', init);
})();
