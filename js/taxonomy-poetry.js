/* ============================================================
   Taxonomy & poetry pages — behaviour
   ------------------------------------------------------------
   Powers the merged 分类 page and the 诗集 directory. Data is
   embedded per page as an inert JSON script by the
   {% taxonomy_data %} tag, so pjax swaps stay self-contained.
   Boots on first load and on every pjax navigation.
   ============================================================ */

(function () {
  'use strict';

  var drawerCtl = null;
  var readerCtl = null;
  var searchInput = null;

  function $(sel, root) {
    return (root || document).querySelector(sel);
  }

  function $$(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function readData(shell) {
    var el = $('.taxonomy-data', shell);
    if (!el) return null;
    try {
      return JSON.parse(el.textContent);
    } catch (err) {
      if (window.console && console.warn) console.warn('[taxo] bad data payload', err);
      return null;
    }
  }

  function lock() {
    document.body.classList.add('taxo-locked');
  }

  function unlock() {
    document.body.classList.remove('taxo-locked');
  }

  /* ------------------------------------------------------------
     Taxonomy
     ------------------------------------------------------------ */
  function initTaxonomy(shell, data) {
    var state = { cat: null, child: null, tag: null, q: '' };

    var railAll = $('#tx-rail-all', shell);
    var railGroups = $('#tx-rail-groups', shell);
    var tagList = $('#tx-tag-list', shell);
    var tagsNote = $('#tx-tags-note', shell);
    var scopeLine = $('#tx-scope', shell);
    var articleList = $('#tx-article-list', shell);
    var resultCount = $('#tx-result-count', shell);
    var tagCount = $('#tx-tag-count', shell);
    var emptyNote = $('#tx-empty', shell);
    var clearAll = $('#tx-clear', shell);
    var qInput = $('#tx-q', shell);

    var drawer = $('#tx-drawer', shell);
    var drawerVeil = $('#tx-drawer-veil', shell);
    var drawerTrigger = null;

    $('#tx-stat-cats', shell).textContent = data.stats.cats;
    $('#tx-stat-tags', shell).textContent = data.stats.tags;
    $('#tx-stat-posts', shell).textContent = data.stats.posts;
    $('#tx-rail-count', shell).textContent = data.stats.allCats + ' 项';
    railAll.querySelector('span').textContent = data.stats.posts;

    function catByName(name) {
      for (var i = 0; i < data.cats.length; i += 1) {
        if (data.cats[i].name === name) return data.cats[i];
      }
      return null;
    }

    function baseSet() {
      if (!state.cat) return data.posts.map(function (_, i) { return i; });
      var cat = catByName(state.cat);
      if (!cat) return data.posts.map(function (_, i) { return i; });
      if (state.child) {
        for (var i = 0; i < cat.children.length; i += 1) {
          if (cat.children[i].name === state.child) return cat.children[i].posts.slice();
        }
        return [];
      }
      return cat.posts.slice();
    }

    function hit(post, q) {
      if (!q) return true;
      var s = q.toLowerCase();
      return post.t.toLowerCase().indexOf(s) !== -1
        || post.c.join(' ').toLowerCase().indexOf(s) !== -1
        || post.g.join(' ').toLowerCase().indexOf(s) !== -1;
    }

    function currentPosts() {
      return baseSet().filter(function (i) {
        var post = data.posts[i];
        if (!hit(post, state.q)) return false;
        if (state.tag && post.g.indexOf(state.tag) === -1) return false;
        return true;
      }).sort(function (a, b) {
        var A = data.posts[a];
        var B = data.posts[b];
        if (A.d < B.d) return 1;
        if (A.d > B.d) return -1;
        return A.t.localeCompare(B.t, 'zh');
      });
    }

    function buildRail() {
      var frag = document.createDocumentFragment();
      data.cats.forEach(function (cat) {
        var li = document.createElement('li');

        var btn = document.createElement('button');
        btn.className = 'taxo-rail-cat';
        btn.dataset.cat = cat.name;
        btn.innerHTML = '<span class="taxo-rail-name">' + esc(cat.name) + '</span>'
          + '<span class="taxo-rail-count">' + cat.count + '</span>';
        btn.addEventListener('click', function () {
          if (state.cat === cat.name && !state.child) {
            state.cat = null;
          } else {
            state.cat = cat.name;
            state.child = null;
          }
          render();
        });
        li.appendChild(btn);

        if (cat.children.length) {
          var ul = document.createElement('ul');
          ul.className = 'taxo-rail-children';
          cat.children.forEach(function (child) {
            var cli = document.createElement('li');
            var cbtn = document.createElement('button');
            cbtn.className = 'taxo-rail-child';
            cbtn.dataset.cat = cat.name;
            cbtn.dataset.child = child.name;
            cbtn.innerHTML = '<span>' + esc(child.name) + '</span><span>' + child.count + '</span>';
            cbtn.addEventListener('click', function () {
              var same = state.cat === cat.name && state.child === child.name;
              state.cat = same ? null : cat.name;
              state.child = same ? null : child.name;
              render();
            });
            cli.appendChild(cbtn);
            ul.appendChild(cli);
          });
          li.appendChild(ul);
        }
        frag.appendChild(li);
      });
      railGroups.appendChild(frag);
    }

    railAll.addEventListener('click', function () {
      state.cat = null;
      state.child = null;
      render();
    });

    var lastTagSig = '';

    function renderTags(visiblePosts) {
      var counts = {};
      visiblePosts.forEach(function (i) {
        data.posts[i].g.forEach(function (name) {
          counts[name] = (counts[name] || 0) + 1;
        });
      });

      var rows = data.tags
        .filter(function (t) { return counts[t.name]; })
        .map(function (t) { return { name: t.name, count: counts[t.name] }; })
        .sort(function (a, b) {
          return b.count - a.count || a.name.localeCompare(b.name, 'zh');
        });

      if (state.tag && !counts[state.tag]) state.tag = null;

      var sig = rows.map(function (r) { return r.name + r.count; }).join('|') + '#' + state.tag;
      if (sig === lastTagSig) return;
      lastTagSig = sig;

      var max = rows[0] ? rows[0].count : 1;
      tagList.innerHTML = '';
      rows.forEach(function (row) {
        var ratio = row.count / max;
        var size = ratio > 0.66 ? 17.5 : ratio > 0.33 ? 16 : 14.5;
        var weight = ratio > 0.66 ? 600 : ratio > 0.33 ? 500 : 400;
        var btn = document.createElement('button');
        btn.className = 'taxo-tag' + (state.tag === row.name ? ' is-active' : '');
        btn.style.setProperty('--tag-size', size + 'px');
        btn.style.setProperty('--tag-weight', weight);
        btn.innerHTML = esc(row.name) + '<sup>' + row.count + '</sup>';
        btn.setAttribute('aria-pressed', state.tag === row.name ? 'true' : 'false');
        btn.addEventListener('click', function () {
          state.tag = state.tag === row.name ? null : row.name;
          render();
        });
        tagList.appendChild(btn);
      });

      tagCount.textContent = rows.length + ' 个';
      tagsNote.textContent = state.cat
        ? '只列出「' + (state.child || state.cat) + '」范围内出现过的标签。'
        : '标签按出现次数排列；字号越大，文章越多。';
    }

    function renderArticles(posts) {
      articleList.innerHTML = '';
      resultCount.textContent = posts.length + ' 篇';
      emptyNote.hidden = posts.length !== 0;

      var frag = document.createDocumentFragment();
      posts.forEach(function (i) {
        var post = data.posts[i];
        var li = document.createElement('li');
        var btn = document.createElement('button');
        btn.className = 'taxo-article-row';
        var catLine = post.c.length ? post.c.join(' / ') : '未分类';
        var tagLine = post.g.length ? '标签：' + post.g.join('、') : '没有标签';
        btn.innerHTML = '<span class="taxo-a-date">' + post.d + '</span>'
          + '<span class="taxo-a-main">'
          + '<span class="taxo-a-title">' + esc(post.t) + '</span>'
          + '<span class="taxo-a-meta"><em>' + esc(catLine) + '</em>　' + esc(tagLine) + '</span>'
          + '</span>';
        btn.addEventListener('click', function () { openDrawer(post, btn); });
        li.appendChild(btn);
        frag.appendChild(li);
      });
      articleList.appendChild(frag);
    }

    function renderScope() {
      var has = state.cat || state.tag;
      scopeLine.hidden = !has;
      clearAll.hidden = !(has || state.q);
      if (!has) {
        scopeLine.innerHTML = '';
        return;
      }

      var parts = [];
      if (state.cat) {
        var cat = catByName(state.cat);
        var count = 0;
        var label = state.cat;
        if (cat) {
          if (state.child) {
            label = state.cat + ' / ' + state.child;
            cat.children.forEach(function (k) {
              if (k.name === state.child) count = k.count;
            });
          } else {
            count = cat.count;
          }
        }
        parts.push('<span class="taxo-scope-chip">' + esc(label) + ' · ' + count + ' 篇'
          + '<button data-clear-cat aria-label="清除分类筛选">×</button></span>');
      }
      if (state.tag) {
        var tag = null;
        data.tags.forEach(function (t) { if (t.name === state.tag) tag = t; });
        parts.push('<span class="taxo-scope-chip">标签 ' + esc(state.tag)
          + (tag ? ' · ' + tag.count + ' 篇' : '')
          + '<button data-clear-tag aria-label="清除标签筛选">×</button></span>');
      }
      scopeLine.innerHTML = parts.join('');

      var cbtn = $('[data-clear-cat]', scopeLine);
      if (cbtn) cbtn.addEventListener('click', function () {
        state.cat = null;
        state.child = null;
        render();
      });
      var tbtn = $('[data-clear-tag]', scopeLine);
      if (tbtn) tbtn.addEventListener('click', function () {
        state.tag = null;
        render();
      });
    }

    function render() {
      railAll.classList.toggle('is-active', !state.cat);
      $$('.taxo-rail-cat', railGroups).forEach(function (b) {
        var active = state.cat === b.dataset.cat && !state.child;
        b.classList.toggle('is-active', active);
        if (active) b.setAttribute('aria-current', 'true');
        else b.removeAttribute('aria-current');
      });
      $$('.taxo-rail-child', railGroups).forEach(function (b) {
        var active = state.cat === b.dataset.cat && state.child === b.dataset.child;
        b.classList.toggle('is-active', active);
        if (active) b.setAttribute('aria-current', 'true');
        else b.removeAttribute('aria-current');
      });

      var base = baseSet().filter(function (i) { return hit(data.posts[i], state.q); });
      if (state.tag) {
        var alive = base.some(function (i) { return data.posts[i].g.indexOf(state.tag) !== -1; });
        if (!alive) state.tag = null;
      }
      renderTags(base);
      renderScope();
      renderArticles(currentPosts());
    }

    qInput.addEventListener('input', function () {
      state.q = qInput.value.trim();
      render();
    });

    clearAll.addEventListener('click', function () {
      state.cat = null;
      state.child = null;
      state.tag = null;
      state.q = '';
      qInput.value = '';
      lastTagSig = '';
      render();
    });

    function openDrawer(post, trigger) {
      drawerTrigger = trigger || document.activeElement;
      $('#tx-drawer-title', shell).textContent = post.t;
      $('#tx-drawer-date', shell).textContent = post.d;
      $('#tx-drawer-desc', shell).textContent = post.x || '这篇文章没有写摘要。';
      $('#tx-drawer-cats', shell).innerHTML = '<b>分类</b>'
        + (post.c.map(function (c) { return '<em>' + esc(c) + '</em>'; }).join('') || '未分类');
      $('#tx-drawer-tags', shell).innerHTML = '<b>标签</b>'
        + (post.g.map(function (g) { return '<span>' + esc(g) + '</span>'; }).join('') || '没有标签');
      $('#tx-drawer-link', shell).href = post.u;
      drawer.classList.add('open');
      drawerVeil.classList.add('open');
      drawer.setAttribute('aria-hidden', 'false');
      lock();
      setTimeout(function () { $('#tx-drawer-close', shell).focus(); }, 50);
    }

    function closeDrawer() {
      if (!drawer.classList.contains('open')) return;
      drawer.classList.remove('open');
      drawerVeil.classList.remove('open');
      drawer.setAttribute('aria-hidden', 'true');
      unlock();
      if (drawerTrigger && drawerTrigger.focus) drawerTrigger.focus();
    }

    $('#tx-drawer-close', shell).addEventListener('click', closeDrawer);
    drawerVeil.addEventListener('click', closeDrawer);

    drawerCtl = {
      isOpen: function () { return drawer.classList.contains('open'); },
      close: closeDrawer
    };

    searchInput = qInput;

    buildRail();
    render();
  }

  /* ------------------------------------------------------------
     Poetry
     ------------------------------------------------------------ */
  function initPoetry(shell, data) {
    var poemList = $('#pm-list', shell);
    var poemCount = $('#pm-count', shell);
    var poemEmpty = $('#pm-empty', shell);
    var poemQ = $('#pm-q', shell);
    var randomBtn = $('#pm-random', shell);

    var reader = $('#pm-reader', shell);
    var readerTitle = $('#pm-reader-title', shell);
    var readerLines = $('#pm-reader-lines', shell);
    var readerPos = $('#pm-reader-pos', shell);
    var readerPrev = $('#pm-reader-prev', shell);
    var readerNext = $('#pm-reader-next', shell);
    var readerScroll = $('#pm-reader-scroll', shell);

    var poemState = { q: '', current: 0, trigger: null };
    var filteredPoems = data.poems.slice();

    var linesTotal = data.poems.reduce(function (n, p) { return n + p.n; }, 0);
    $('#pm-stat-count', shell).textContent = data.stats.poems;
    $('#pm-stat-lines', shell).textContent = linesTotal;

    function renderPoems() {
      var q = poemState.q.toLowerCase();
      filteredPoems = data.poems.filter(function (p) {
        if (!q) return true;
        if (p.t.toLowerCase().indexOf(q) !== -1) return true;
        return p.lines.some(function (line) {
          return line.toLowerCase().indexOf(q) !== -1;
        });
      });

      poemList.innerHTML = '';
      poemCount.textContent = filteredPoems.length + ' 首';
      poemEmpty.hidden = filteredPoems.length !== 0;

      filteredPoems.forEach(function (p, idx) {
        var btn = document.createElement('button');
        btn.className = 'taxo-poem-entry';
        var firstLine = p.lines.find(function (line) { return !!line; }) || '';
        btn.innerHTML = '<span class="taxo-p-title">' + esc(p.t)
          + '<small>' + String(p.n).padStart(2, '0') + ' 行</small></span>'
          + '<span class="taxo-p-line">' + esc(firstLine) + '</span>';
        btn.addEventListener('click', function () { openReader(idx, btn); });
        poemList.appendChild(btn);
      });
    }

    function renderReader() {
      var p = filteredPoems[poemState.current];
      if (!p) return;
      readerTitle.textContent = p.t;
      readerLines.innerHTML = p.lines.map(function (line) {
        return line ? '<p>' + esc(line) + '</p>' : '<p class="blank"></p>';
      }).join('');
      readerPos.textContent = '第 ' + (poemState.current + 1) + ' 首，共 ' + filteredPoems.length + ' 首';

      readerPrev.disabled = poemState.current <= 0;
      readerNext.disabled = poemState.current >= filteredPoems.length - 1;
      var prev = filteredPoems[poemState.current - 1];
      var next = filteredPoems[poemState.current + 1];
      $('.taxo-nav-title', readerPrev).textContent = prev ? prev.t : '已是第一首';
      $('.taxo-nav-title', readerNext).textContent = next ? next.t : '已是最后一首';
      readerScroll.scrollTop = 0;
    }

    function openReader(idx, trigger) {
      poemState.current = idx;
      poemState.trigger = trigger || document.activeElement;
      renderReader();
      reader.classList.add('open');
      reader.setAttribute('aria-hidden', 'false');
      lock();
      setTimeout(function () { $('#pm-reader-close', shell).focus(); }, 50);
    }

    function closeReader() {
      if (!reader.classList.contains('open')) return;
      reader.classList.remove('open');
      reader.setAttribute('aria-hidden', 'true');
      unlock();
      if (poemState.trigger && poemState.trigger.focus) poemState.trigger.focus();
    }

    function stepPoem(delta) {
      var next = poemState.current + delta;
      if (next < 0 || next >= filteredPoems.length) return;
      poemState.current = next;
      renderReader();
      readerScroll.scrollTop = 0;
    }

    poemQ.addEventListener('input', function () {
      poemState.q = poemQ.value.trim();
      renderPoems();
    });

    randomBtn.addEventListener('click', function () {
      if (!filteredPoems.length) return;
      var idx = Math.floor(Math.random() * filteredPoems.length);
      if (filteredPoems.length > 1 && idx === poemState.current) {
        idx = (idx + 1) % filteredPoems.length;
      }
      openReader(idx, randomBtn);
    });

    $('#pm-reader-close', shell).addEventListener('click', closeReader);
    $('#pm-reader-back', shell).addEventListener('click', closeReader);
    readerPrev.addEventListener('click', function () { stepPoem(-1); });
    readerNext.addEventListener('click', function () { stepPoem(1); });

    readerCtl = {
      isOpen: function () { return reader.classList.contains('open'); },
      close: closeReader,
      step: stepPoem
    };

    renderPoems();
  }

  /* ------------------------------------------------------------
     Boot + global keys
     ------------------------------------------------------------ */
  function boot() {
    var shell = $('.taxo-shell');
    unlock();

    var page = document.getElementById('page');
    var inner = document.getElementById('content-inner');

    if (!shell) {
      // Leaving the page through pjax: #content-inner may survive
      // the swap, so strip its full-bleed class explicitly.
      $$('.taxo-page').forEach(function (el) { el.classList.remove('taxo-page'); });
      $$('.taxo-layout-on').forEach(function (el) { el.classList.remove('taxo-layout-on'); });
      drawerCtl = null;
      readerCtl = null;
      searchInput = null;
      return;
    }

    if (page) page.classList.add('taxo-page');
    if (inner) inner.classList.add('taxo-layout-on');

    if (shell.dataset.taxoBooted === '1') return;
    shell.dataset.taxoBooted = '1';

    var data = readData(shell);
    if (!data) return;

    if (shell.dataset.page === 'taxonomy') initTaxonomy(shell, data);
    else if (shell.dataset.page === 'poetry') initPoetry(shell, data);
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (readerCtl && readerCtl.isOpen()) {
        readerCtl.close();
        e.preventDefault();
        return;
      }
      if (drawerCtl && drawerCtl.isOpen()) {
        drawerCtl.close();
        e.preventDefault();
        return;
      }
    }

    if (readerCtl && readerCtl.isOpen()) {
      if (e.key === 'ArrowLeft') {
        readerCtl.step(-1);
        e.preventDefault();
      }
      if (e.key === 'ArrowRight') {
        readerCtl.step(1);
        e.preventDefault();
      }
      return;
    }

    if (e.key === '/'
      && !document.body.classList.contains('taxo-locked')
      && searchInput
      && searchInput.isConnected
      && document.querySelector('.taxo-shell[data-page="taxonomy"]')) {
      var el = e.target;
      if (el && el.closest && el.closest('input, textarea, select')) return;
      e.preventDefault();
      searchInput.focus();
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  document.addEventListener('pjax:complete', boot);
  document.addEventListener('pjax:success', boot);
})();
