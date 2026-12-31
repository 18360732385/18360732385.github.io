/* ============================================================
   Homepage sidebar: merged 分类 + 标签 word cloud (A · 字重)
   ------------------------------------------------------------
   Reads the injected taxonomy sidebar payload, hides the theme's
   two cards and inserts one cloud. Layout measures the real DOM
   boxes (font fallback included) and searches for the largest
   uniform scale where every word fits without touching a neighbour.
   ============================================================ */
(function () {
  'use strict';

  var INK = {
    mysql: '#2F5F9B',
    mybatis: '#3D6E96',
    redis: '#A24A3D',
    concurrency: '#2D6F69',
    distributed: '#65518E',
    algorithm: '#8A5A22',
    toolchain: '#5B6A31',
    jvm: '#3E6A4A',
    spec: '#0F737D'
  };
  var FALLBACK = 'toolchain';

  function ink(family) {
    return INK[family] || INK[FALLBACK];
  }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function readData() {
    if (window.__htcSidebarData) return window.__htcSidebarData;
    var node = document.querySelector('script.taxonomy-sidebar-data');
    if (!node) return null;
    try {
      window.__htcSidebarData = JSON.parse(node.textContent);
    } catch (err) {
      return null;
    }
    return window.__htcSidebarData;
  }

  function wordsFromData(data) {
    var names = {};
    var words = [];

    (data.cats || []).forEach(function (cat) {
      names[cat.n] = 1;
      words.push({ name: cat.n, count: cat.c, u: cat.u, f: cat.f, kind: 'top' });
      (cat.k || []).forEach(function (child) {
        names[child.n] = 1;
        words.push({ name: child.n, count: child.c, u: child.u, f: child.f, kind: 'child' });
      });
    });

    (data.tags || []).forEach(function (tag) {
      if (names[tag.n]) return;
      words.push({ name: tag.n, count: tag.c, u: tag.u, f: tag.f, kind: 'tag' });
    });

    words.sort(function (a, b) {
      if (b.count !== a.count) return b.count - a.count;
      return a.name.localeCompare(b.name, 'zh');
    });

    var max = Math.max.apply(null, words.map(function (word) { return word.count; }).concat([1]));
    words.forEach(function (word) {
      word.size = 11 + ((word.count - 1) / Math.max(1, max - 1)) * 23;
    });
    return words;
  }

  function makeWord(word, scale, extra) {
    var el = document.createElement('a');
    el.className = 'htc-w htc-' + word.kind + (extra ? ' ' + extra : '');
    el.href = word.u;
    el.style.setProperty('--htc-fam', ink(word.f));
    el.style.setProperty('--htc-size', (word.size * scale).toFixed(1) + 'px');
    el.innerHTML = (word.kind === 'tag'
      ? '<i class="htc-smear"></i>'
      : (word.kind === 'child'
        ? '<i class="htc-hollow"></i>'
        : '<i class="htc-mark"></i>')) +
      '<span>' + esc(word.name) + '</span><sup>' + word.count + '</sup>';
    return el;
  }

  function findSpot(W, H, boxes, m, gap) {
    var cx = W / 2;
    var cy = H / 2;
    var maxR = Math.sqrt(cx * cx + cy * cy);
    for (var r = 18; r <= maxR; r += 3) {
      var steps = Math.max(12, Math.round(r * 0.8));
      for (var i = 0; i < steps; i += 1) {
        var angle = (i / steps) * Math.PI * 2 + (r % 13) * 0.07;
        var x = cx + Math.cos(angle) * r;
        var y = cy + Math.sin(angle) * r;
        if (x - m.w / 2 < 4 || x + m.w / 2 > W - 4 || y - m.h / 2 < 4 || y + m.h / 2 > H - 4) continue;
        var box = {
          left: x - m.w / 2 - gap,
          right: x + m.w / 2 + gap,
          top: y - m.h / 2 - gap,
          bottom: y + m.h / 2 + gap
        };
        var hit = false;
        for (var j = 0; j < boxes.length; j += 1) {
          var other = boxes[j];
          if (box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top) {
            hit = true;
            break;
          }
        }
        if (!hit) return { x: x, y: y };
      }
    }
    return null;
  }

  function layout(cloud, words) {
    if (!cloud || !words.length) return;
    var W = cloud.clientWidth;
    if (!W) return;
    var H = cloud.clientHeight || W;
    var center = words[0];
    var rest = words.slice(1);

    for (var scale = 1.6; scale >= 0.62; scale -= 0.04) {
      cloud.innerHTML = '';

      var centerEl = makeWord(center, scale, 'htc-center');
      cloud.appendChild(centerEl);

      var items = rest.map(function (word) {
        var el = makeWord(word, scale);
        cloud.appendChild(el);
        return { word: word, el: el };
      });

      var cw = centerEl.offsetWidth;
      var ch = centerEl.offsetHeight;
      var boxes = [{
        left: W / 2 - cw / 2 - 3,
        right: W / 2 + cw / 2 + 3,
        top: H / 2 - ch / 2 - 3,
        bottom: H / 2 + ch / 2 + 3
      }];

      var ok = true;
      items.slice().sort(function (a, b) { return b.word.count - a.word.count; }).forEach(function (item) {
        if (!ok) return;
        var m = { w: item.el.offsetWidth + 4, h: item.el.offsetHeight + 2 };
        var pos = findSpot(W, H, boxes, m, 4);
        if (!pos) {
          ok = false;
          return;
        }
        item.el.style.left = pos.x + 'px';
        item.el.style.top = pos.y + 'px';
        item.el.style.visibility = 'visible';
        boxes.push({
          left: pos.x - m.w / 2,
          right: pos.x + m.w / 2,
          top: pos.y - m.h / 2,
          bottom: pos.y + m.h / 2
        });
      });

      if (ok) return;
    }

    // Every scale down to 0.62 failed (not expected with 35 words):
    // leave the unplaced words hidden so nothing overlaps.
    Array.prototype.forEach.call(cloud.querySelectorAll('.htc-w'), function (el) {
      if (el.style.visibility !== 'visible') el.style.visibility = 'hidden';
    });
  }

  function buildCard(aside, data) {
    var words = wordsFromData(data);
    if (!words.length) return null;

    var card = document.createElement('div');
    card.className = 'card-widget htc-card';
    card.innerHTML =
      '<div class="item-headline">' +
        '<i class="fas fa-layer-group"></i><span>分类与标签</span>' +
        '<span class="htc-count">' + words.length + '</span>' +
        '<a class="card-more-btn" href="/blog/" title="打开博客索引"><i class="fas fa-angle-right"></i></a>' +
      '</div>' +
      '<div class="htc-cloud" role="group" aria-label="分类与标签词云，字号大小与文章篇数成正比"></div>' +
      '<div class="htc-foot">' +
        '<span class="htc-key"><i class="htc-sq"></i>大类</span>' +
        '<span class="htc-key"><i class="htc-sq htc-hollow"></i>子类</span>' +
        '<span class="htc-key"><i class="htc-smudge"></i>标签</span>' +
        '<span class="htc-hint">字号随篇数</span>' +
      '</div>';

    var first = aside.querySelector('.card-categories, .card-tags');
    if (first && first.parentNode) first.parentNode.insertBefore(card, first);
    else aside.appendChild(card);

    var cloud = card.querySelector('.htc-cloud');
    layout(cloud, words);
    requestAnimationFrame(function () { layout(cloud, words); });

    // Web fonts are wider or narrower than the fallback, so the first
    // measurement can be stale. Re-pack once the real glyphs are ready.
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        if (document.body.contains(card)) layout(cloud, words);
      });
    }

    var resizeTimer = 0;
    window.addEventListener('resize', function () {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(function () {
        if (document.body.contains(card)) layout(cloud, words);
      }, 160);
    });
    return card;
  }

  function boot() {
    var site = window.GLOBAL_CONFIG_SITE;
    if (site && site.pageType && site.pageType !== 'home') return;

    var aside = document.getElementById('aside-content');
    if (!aside) return;
    var oldCards = aside.querySelectorAll('.card-widget.card-categories, .card-widget.card-tags');
    if (!oldCards.length) return;

    var data = readData();
    if (!data) return;

    if (!aside.querySelector('.htc-card')) buildCard(aside, data);

    Array.prototype.forEach.call(oldCards, function (el) {
      el.style.display = 'none';
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
  document.addEventListener('pjax:complete', boot);
  document.addEventListener('pjax:success', boot);
})();
