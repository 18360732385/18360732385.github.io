/* ============================================================
   Site behaviour — 明菜の笔记
   ------------------------------------------------------------
   1. Article copyright: turn the long, percent-encoded permalink
      into a short readable pill that copies the full URL on click.
   Runs on first load and after every pjax navigation.
   ============================================================ */

(function () {
  'use strict';

  var COPIED_LABEL = '已复制';
  var COPIED_MS = 1600;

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

  function shortLabel(url) {
    var decoded = decode(url);
    var stripped = decoded.replace(/^https?:\/\//, '').replace(/\/+$/, '');
    var slash = stripped.indexOf('/');
    if (slash === -1) return stripped;

    var host = stripped.slice(0, slash).replace(/^www\./, '');
    var segments = stripped.slice(slash + 1).split('/').filter(Boolean);
    if (!segments.length) return host;

    /* Keep it short: origin + the article slug, no date path. */
    return host + '/…/' + segments[segments.length - 1];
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

  function buildPill(anchor) {
    if (anchor.dataset.copyReady === '1') return;
    anchor.dataset.copyReady = '1';

    var url = anchor.getAttribute('href') || '';
    var label = shortLabel(url);

    var pill = document.createElement('span');
    pill.className = 'copyright-url';
    pill.setAttribute('role', 'button');
    pill.setAttribute('tabindex', '0');
    pill.setAttribute('title', decode(url));
    pill.setAttribute('aria-label', '复制文章链接: ' + decode(url));

    var text = document.createElement('span');
    text.className = 'copyright-url__text';
    text.textContent = label;

    var icon = document.createElement('i');
    icon.className = 'fas fa-copy copyright-url__icon';
    icon.setAttribute('aria-hidden', 'true');

    pill.appendChild(text);
    pill.appendChild(icon);
    anchor.replaceWith(pill);

    var timer = null;
    function copied() {
      pill.classList.add('is-copied');
      text.textContent = COPIED_LABEL;
      icon.className = 'fas fa-check copyright-url__icon';
      clearTimeout(timer);
      timer = setTimeout(function () {
        pill.classList.remove('is-copied');
        text.textContent = label;
        icon.className = 'fas fa-copy copyright-url__icon';
      }, COPIED_MS);
    }

    function onActivate(event) {
      if (event) event.preventDefault();
      copyText(decode(url)).then(copied).catch(function () {
        text.textContent = '复制失败';
        clearTimeout(timer);
        timer = setTimeout(function () {
          text.textContent = label;
        }, COPIED_MS);
      });
    }

    pill.addEventListener('click', onActivate);
    pill.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
        onActivate(event);
      }
    });
  }

  function init() {
    var anchors = document.querySelectorAll('.post-copyright__type .post-copyright-info a');
    Array.prototype.forEach.call(anchors, buildPill);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  document.addEventListener('pjax:complete', init);

  /* Butterfly's pjax lib also fires its own event name in some versions. */
  document.addEventListener('pjax:success', init);
})();
