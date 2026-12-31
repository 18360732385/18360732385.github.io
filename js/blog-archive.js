/* ============================================================
   /blog/ — merged blog index
   ------------------------------------------------------------
   Renders years, categories, tags, the article grid, pagination
   and the 10-cover hero carousel from the taxonomy JSON that
   scripts/taxonomy-data.js emits with the page.
   ============================================================ */
(function () {
  'use strict';

  var PAGE_SIZE = 14;
  var FALLBACK_FAMILY = 'toolchain';

  var FAMILIES = {
    concurrency: '#2D6F69',
    toolchain: '#5B6A31',
    jvm: '#3E6A4A',
    distributed: '#65518E',
    algorithm: '#8A5A22',
    mysql: '#2F5F9B',
    mybatis: '#3D6E96',
    redis: '#A24A3D',
    spec: '#0F737D'
  };

  var CAT_FAMILY = {
    '数据库': 'mysql',
    '中间件': 'redis',
    'Java基础': 'algorithm',
    '分布式与微服务': 'distributed',
    '设计模式': 'algorithm',
    'Java并发': 'concurrency',
    '工具与工程化': 'toolchain',
    'JVM': 'jvm',
    'Skills': 'spec'
  };

  var CHILD_FAMILY = {
    'MyBatis': 'mybatis',
    'MySQL': 'mysql',
    'Redis': 'redis',
    '消息队列': 'distributed',
    '注册中心': 'distributed'
  };

  var TAG_FAMILY = {
    'MyBatis': 'mybatis',
    'Redis': 'redis',
    'MySQL': 'mysql',
    'SQL': 'mysql',
    '索引': 'mysql',
    '并发': 'concurrency',
    'AQS': 'concurrency',
    '锁': 'concurrency',
    '分布式': 'distributed',
    '分布式锁': 'distributed',
    '高可用': 'distributed',
    '微服务': 'distributed',
    '消息队列': 'distributed',
    'ZooKeeper': 'distributed',
    '事务': 'distributed',
    '缓存': 'redis',
    '设计模式': 'algorithm',
    '集合': 'algorithm',
    '算法': 'algorithm',
    '加解密': 'algorithm',
    'IO': 'algorithm',
    'JVM': 'jvm',
    'GC': 'jvm',
    '工具': 'toolchain',
    'Docker': 'toolchain',
    'Spring': 'toolchain',
    '源码': 'toolchain',
    '工程化': 'spec',
    'Skills': 'spec'
  };

  var FAMILY_ORDER = ['spec', 'redis', 'algorithm', 'concurrency', 'mysql', 'distributed', 'jvm', 'mybatis', 'toolchain'];

  var carouselCtl = null;
  var searchInput = null;

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function $$(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function pad2(value) {
    return String(value).padStart(2, '0');
  }

  function familyInk(key) {
    return FAMILIES[key] || FAMILIES[FALLBACK_FAMILY];
  }

  function postFamily(post) {
    if (post && post.f && FAMILIES[post.f]) return post.f;
    var cats = (post && post.c) || [];
    for (var i = 0; i < cats.length; i += 1) {
      if (FAMILIES[CAT_FAMILY[cats[i]]]) return CAT_FAMILY[cats[i]];
      if (FAMILIES[CHILD_FAMILY[cats[i]]]) return CHILD_FAMILY[cats[i]];
    }
    var tags = (post && post.g) || [];
    for (var j = 0; j < tags.length; j += 1) {
      if (FAMILIES[TAG_FAMILY[tags[j]]]) return TAG_FAMILY[tags[j]];
    }
    return FALLBACK_FAMILY;
  }

  function coverSrc(post) {
    return String((post && post.v) || '') || '/img/cover.jpg';
  }

  function readData() {
    var nodes = $$('script.taxonomy-data');
    for (var i = 0; i < nodes.length; i += 1) {
      try {
        var data = JSON.parse(nodes[i].textContent);
        if (data && data.posts) return data;
      } catch (err) {
        // A malformed payload must not break the rest of the page.
      }
    }
    return null;
  }

  function init(shell, data) {
    var state = { cat: '', child: '', tag: '', year: '', q: '', page: 1 };
    var posts = data.posts;
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

    var refs = {
      statPosts: $('#blStatPosts', shell),
      statCats: $('#blStatCats', shell),
      statTags: $('#blStatTags', shell),
      statPages: $('#blStatPages', shell),
      years: $('#blYears', shell),
      carousel: $('#blCarousel', shell),
      stage: $('#blStage', shell),
      prev: $('#blPrev', shell),
      next: $('#blNext', shell),
      coverStatus: $('#blCoverStatus', shell),
      result: $('#blResult', shell),
      clear: $('#blClear', shell),
      album: $('#blAlbum', shell),
      empty: $('#blEmpty', shell),
      pager: $('#blPager', shell),
      search: $('#blSearch', shell),
      filterJump: $('#blFilterJump', shell),
      side: $('.bl-side', shell),
      catCount: $('#blCatCount', shell),
      cats: $('#blCats', shell),
      tagCount: $('#blTagCount', shell),
      tags: $('#blTags', shell),
      main: $('#blMain', shell)
    };

    var yearBtns = [];
    var catParents = [];
    var catKids = [];
    var tagBtns = [];

    function scrollToMain() {
      if (!refs.main) return;
      refs.main.scrollIntoView({
        behavior: reduce.matches ? 'auto' : 'smooth',
        block: 'start'
      });
    }

    function revealOnSmall() {
      if (!refs.main) return;
      if (window.matchMedia('(max-width: 1120px)').matches) {
        refs.main.scrollIntoView({ behavior: 'auto', block: 'start' });
      }
    }

    function findCat(name) {
      for (var i = 0; i < data.cats.length; i += 1) {
        if (data.cats[i].name === name) return data.cats[i];
      }
      return null;
    }

    function findChild(cat, name) {
      var children = (cat && cat.children) || [];
      for (var i = 0; i < children.length; i += 1) {
        if (children[i].name === name) return children[i];
      }
      return null;
    }

    function dominantFamily(indices) {
      var counts = {};
      var best = '';
      var bestCount = 0;
      (indices || []).forEach(function (index) {
        var post = posts[index];
        if (!post) return;
        var family = postFamily(post);
        counts[family] = (counts[family] || 0) + 1;
      });
      Object.keys(counts).forEach(function (family) {
        if (counts[family] > bestCount) {
          best = family;
          bestCount = counts[family];
        }
      });
      return best || FALLBACK_FAMILY;
    }

    function categoryFamily(cat) {
      var mapped = CAT_FAMILY[cat.name] || CHILD_FAMILY[cat.name];
      if (mapped) return mapped;
      return dominantFamily(cat.posts);
    }

    function childFamily(child) {
      return CHILD_FAMILY[child.name] || dominantFamily(child.posts);
    }

    function tagFamily(tag) {
      return TAG_FAMILY[tag.name] || dominantFamily(tag.posts);
    }

    /* ---------- hero stats + years ---------- */
    if (refs.statPosts) refs.statPosts.textContent = String(data.stats.posts);
    if (refs.statCats) refs.statCats.textContent = String(data.stats.cats);
    if (refs.statTags) refs.statTags.textContent = String(data.stats.tags);
    if (refs.statPages) refs.statPages.textContent = String(Math.ceil(posts.length / PAGE_SIZE));

    var yearTotals = {};
    posts.forEach(function (post) {
      var year = String(post.d || '').slice(0, 4);
      if (year) yearTotals[year] = (yearTotals[year] || 0) + 1;
    });
    var years = Object.keys(yearTotals).sort().reverse();

    function buildYears() {
      var all = document.createElement('button');
      all.type = 'button';
      all.className = 'bl-year';
      all.innerHTML = '全部<sup>' + posts.length + '</sup>';
      all.addEventListener('click', function () {
        state.year = '';
        state.page = 1;
        render();
        revealOnSmall();
      });
      refs.years.appendChild(all);
      yearBtns.push({ el: all, year: '' });

      years.forEach(function (year) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bl-year';
        btn.innerHTML = esc(year) + '<sup>' + yearTotals[year] + '</sup>';
        btn.addEventListener('click', function () {
          state.year = state.year === year ? '' : year;
          state.page = 1;
          render();
          revealOnSmall();
        });
        refs.years.appendChild(btn);
        yearBtns.push({ el: btn, year: year });
      });
    }

    /* ---------- categories ---------- */
    var maxCat = Math.max.apply(null, data.cats.map(function (cat) { return cat.count; }).concat([1]));

    function makeCatGroup(cat) {
      var family = categoryFamily(cat);
      var group = document.createElement('div');
      group.className = 'bl-cat-group';
      group.style.setProperty('--fam', familyInk(family));

      var parent = document.createElement('button');
      parent.type = 'button';
      parent.className = 'bl-cat-parent';
      parent.style.setProperty('--cat-size', (15 + (cat.count / maxCat) * 4.5).toFixed(1) + 'px');
      parent.innerHTML = esc(cat.name) + '<sup>' + cat.count + '</sup>';
      parent.addEventListener('click', function () {
        if (state.cat === cat.name && !state.child) {
          state.cat = '';
        } else {
          state.cat = cat.name;
          state.child = '';
        }
        state.page = 1;
        render();
        revealOnSmall();
      });
      group.appendChild(parent);
      catParents.push({ el: parent, name: cat.name });

      var children = cat.children || [];
      if (children.length) {
        var kids = document.createElement('span');
        kids.className = 'bl-cat-kids';
        children.forEach(function (child) {
          var kidFamily = childFamily(child);
          var kid = document.createElement('button');
          kid.type = 'button';
          kid.className = 'bl-cat-kid';
          kid.style.setProperty('--fam', familyInk(kidFamily));
          kid.innerHTML = esc(child.name) + '<sup>' + child.count + '</sup>';
          kid.addEventListener('click', function () {
            if (state.cat === cat.name && state.child === child.name) {
              state.cat = '';
              state.child = '';
            } else {
              state.cat = cat.name;
              state.child = child.name;
            }
            state.page = 1;
            render();
            revealOnSmall();
          });
          kids.appendChild(kid);
          catKids.push({ el: kid, parent: cat.name, name: child.name });
        });
        group.appendChild(kids);
      }

      return group;
    }

    function buildCats() {
      if (refs.catCount) {
        refs.catCount.textContent = data.stats.cats + ' 类 / ' + data.stats.allCats + ' 项';
      }
      var featured = data.cats.filter(function (cat) { return (cat.children || []).length; });
      var rest = data.cats.filter(function (cat) { return !(cat.children || []).length; });

      featured.forEach(function (cat) {
        refs.cats.appendChild(makeCatGroup(cat));
      });

      if (rest.length) {
        var grid = document.createElement('div');
        grid.className = 'bl-cat-grid';
        rest.forEach(function (cat) {
          grid.appendChild(makeCatGroup(cat));
        });
        refs.cats.appendChild(grid);
      }
    }

    /* ---------- tags ---------- */
    var maxTag = Math.max.apply(null, data.tags.map(function (tag) { return tag.count; }).concat([1]));

    function tagSize(count) {
      if (maxTag <= 1) return '14';
      var ratio = (Math.sqrt(count) - 1) / (Math.sqrt(maxTag) - 1);
      return (12.5 + ratio * 13.5).toFixed(1);
    }

    function buildTags() {
      if (refs.tagCount) refs.tagCount.textContent = data.stats.tags + ' 个';
      data.tags.forEach(function (tag) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bl-tag';
        btn.style.setProperty('--fam', familyInk(tagFamily(tag)));
        btn.style.setProperty('--tag-size', tagSize(tag.count) + 'px');
        btn.innerHTML = '<i class="bl-smear" aria-hidden="true"></i><span>' + esc(tag.name) + '</span><sup>' + tag.count + '</sup>';
        btn.addEventListener('click', function () {
          state.tag = state.tag === tag.name ? '' : tag.name;
          state.page = 1;
          render();
          revealOnSmall();
        });
        refs.tags.appendChild(btn);
        tagBtns.push({ el: btn, name: tag.name });
      });
    }

    /* ---------- filtering + rendering ---------- */
    function baseIndices() {
      if (!state.cat) return posts.map(function (_, index) { return index; });
      var cat = findCat(state.cat);
      if (!cat) return [];
      if (state.child) {
        var child = findChild(cat, state.child);
        return child ? child.posts.slice() : [];
      }
      return cat.posts.slice();
    }

    function filteredIndices() {
      var q = state.q.toLowerCase();
      var tag = state.tag;
      var year = state.year;
      return baseIndices().filter(function (index) {
        var post = posts[index];
        if (!post) return false;
        if (tag && post.g.indexOf(tag) === -1) return false;
        if (year && String(post.d || '').slice(0, 4) !== year) return false;
        if (q) {
          var haystack = (post.t + ' ' + post.c.join(' ') + ' ' + post.g.join(' ')).toLowerCase();
          if (haystack.indexOf(q) === -1) return false;
        }
        return true;
      }).sort(function (a, b) {
        var A = posts[a];
        var B = posts[b];
        if (A.d < B.d) return 1;
        if (A.d > B.d) return -1;
        return A.t.localeCompare(B.t, 'zh');
      });
    }

    function cardHtml(post) {
      var url = esc(post.u);
      var family = familyInk(postFamily(post));
      var cats = (post.c && post.c.length) ? post.c.join(' / ') : '未分类';
      return '<article class="bl-card">' +
        '<a class="bl-card-cover" href="' + url + '" tabindex="-1" aria-hidden="true">' +
          '<img class="no-lightbox" src="' + esc(coverSrc(post)) + '" alt="" loading="lazy">' +
        '</a>' +
        '<div class="bl-card-body">' +
          '<div class="bl-card-top">' +
            '<time datetime="' + esc(post.d) + '">' + esc(String(post.d || '').slice(5)) + '</time>' +
            '<span class="bl-card-cat"><i class="bl-dot" style="--fam:' + family + '"></i>' + esc(cats) + '</span>' +
          '</div>' +
          '<h3><a href="' + url + '">' + esc(post.t) + '</a></h3>' +
          '<p>' + esc(post.x) + '</p>' +
        '</div>' +
      '</article>';
    }

    function groupsHtml(rows) {
      var groups = [];
      rows.forEach(function (index) {
        var post = posts[index];
        var year = String(post.d || '').slice(0, 4);
        var month = String(post.d || '').slice(5, 7);
        var yearGroup = groups[groups.length - 1];
        if (!yearGroup || yearGroup.year !== year) {
          yearGroup = { year: year, count: 0, months: [] };
          groups.push(yearGroup);
        }
        var monthGroup = yearGroup.months[yearGroup.months.length - 1];
        if (!monthGroup || monthGroup.month !== month) {
          monthGroup = { month: month, count: 0, posts: [] };
          yearGroup.months.push(monthGroup);
        }
        yearGroup.count += 1;
        monthGroup.count += 1;
        monthGroup.posts.push(post);
      });

      return groups.map(function (yearGroup) {
        var months = yearGroup.months.map(function (monthGroup) {
          var cards = monthGroup.posts.map(cardHtml).join('');
          return '<div class="bl-month">' +
            '<div class="bl-month-note"><b>' + esc(monthGroup.month) + '</b><span>月 / ' + monthGroup.count + ' 篇</span></div>' +
            '<div class="bl-cards">' + cards + '</div>' +
          '</div>';
        }).join('');
        return '<section class="bl-year-block">' +
          '<div class="bl-year-head"><h2>' + esc(yearGroup.year) + '</h2><span class="bl-year-note">' +
            yearGroup.count + ' 篇 / ' + yearGroup.months.length + ' 个月</span></div>' +
          months +
        '</section>';
      }).join('');
    }

    function pageItems(current, total) {
      if (total <= 9) {
        var all = [];
        for (var i = 1; i <= total; i += 1) all.push(i);
        return all;
      }
      var items = [1];
      var start = Math.max(2, current - 1);
      var end = Math.min(total - 1, current + 1);
      if (start > 2) items.push('…');
      for (var j = start; j <= end; j += 1) items.push(j);
      if (end < total - 1) items.push('…');
      items.push(total);
      return items;
    }

    function renderPager(total, pages) {
      if (!refs.pager) return;
      if (!(total > 0 && pages > 1)) {
        refs.pager.innerHTML = '';
        refs.pager.hidden = true;
        return;
      }
      refs.pager.hidden = false;
      var html = '<button type="button" class="bl-edge" data-page="' + (state.page - 1) + '"' +
        (state.page <= 1 ? ' disabled' : '') + '>← 上一页</button>';
      pageItems(state.page, pages).forEach(function (item) {
        if (item === '…') {
          html += '<span class="bl-gap">…</span>';
          return;
        }
        html += '<button type="button" class="' + (item === state.page ? 'bl-on' : '') + '" data-page="' +
          item + '">' + pad2(item) + '</button>';
      });
      html += '<button type="button" class="bl-edge" data-page="' + (state.page + 1) + '"' +
        (state.page >= pages ? ' disabled' : '') + '>下一页 →</button>';
      refs.pager.innerHTML = html;
      $$('button[data-page]', refs.pager).forEach(function (btn) {
        btn.addEventListener('click', function () {
          var page = parseInt(btn.getAttribute('data-page'), 10);
          if (!page || page === state.page) return;
          state.page = page;
          render();
          scrollToMain();
        });
      });
    }

    function syncActive() {
      yearBtns.forEach(function (item) {
        item.el.classList.toggle('bl-on', item.year === state.year);
      });
      catParents.forEach(function (item) {
        item.el.classList.toggle('bl-on', item.name === state.cat);
      });
      catKids.forEach(function (item) {
        item.el.classList.toggle('bl-on', item.parent === state.cat && item.name === state.child);
      });
      tagBtns.forEach(function (item) {
        item.el.classList.toggle('bl-on', item.name === state.tag);
      });
    }

    function render() {
      var list = filteredIndices();
      var total = list.length;
      var pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
      if (state.page > pages) state.page = pages;
      if (state.page < 1) state.page = 1;
      var start = (state.page - 1) * PAGE_SIZE;
      var rows = list.slice(start, start + PAGE_SIZE);

      if (refs.result) refs.result.textContent = '本页 ' + rows.length + ' 篇 / 共 ' + total + ' 篇';
      if (refs.clear) refs.clear.hidden = !(state.q || state.cat || state.tag || state.year);
      if (refs.album) refs.album.innerHTML = groupsHtml(rows);
      if (refs.empty) refs.empty.hidden = rows.length > 0;

      renderPager(total, pages);
      syncActive();
    }

    /* ---------- search / clear ---------- */
    if (refs.search) {
      searchInput = refs.search;
      refs.search.addEventListener('input', function () {
        state.q = refs.search.value.trim();
        state.page = 1;
        render();
      });
      refs.search.addEventListener('change', function () {
        if (refs.search.value.trim()) revealOnSmall();
      });
    }

    if (refs.clear) {
      refs.clear.addEventListener('click', function () {
        state.cat = '';
        state.child = '';
        state.tag = '';
        state.year = '';
        state.q = '';
        state.page = 1;
        if (refs.search) refs.search.value = '';
        render();
      });
    }

    if (refs.filterJump && refs.side) {
      refs.filterJump.addEventListener('click', function () {
        refs.side.scrollIntoView({ behavior: 'auto', block: 'start' });
        if (refs.search) refs.search.focus({ preventScroll: true });
      });
    }

    /* ---------- cover carousel ---------- */
    function initCarousel() {
      if (!refs.carousel || !refs.stage) return;

      var picks = [];
      var used = {};
      FAMILY_ORDER.forEach(function (family) {
        for (var i = 0; i < posts.length; i += 1) {
          var post = posts[i];
          if (used[i] || !post.v) continue;
          if (postFamily(post) === family) {
            used[i] = true;
            picks.push(post);
            break;
          }
        }
      });
      posts.forEach(function (post, index) {
        if (picks.length < 10 && !used[index] && post.v) {
          used[index] = true;
          picks.push(post);
        }
      });
      picks = picks.slice(0, 10);

      if (!picks.length) {
        refs.carousel.hidden = true;
        return;
      }

      var total = picks.length;
      var index = 0;
      var timer = null;
      var hovering = false;
      var focusing = false;

      function slotFor(rel) {
        if (rel === 0) return 'bl-center';
        if (rel === 1) return 'bl-right';
        if (rel === total - 1) return 'bl-left';
        return rel < total / 2 ? 'bl-far-right' : 'bl-far-left';
      }

      refs.stage.innerHTML = picks.map(function (post, i) {
        var slot = slotFor(i);
        return '<div class="bl-print ' + slot + '" style="--fam:' + familyInk(postFamily(post)) + '" aria-hidden="' +
          (slot === 'bl-center' || slot === 'bl-right' || slot === 'bl-left' ? 'false' : 'true') + '">' +
          '<img class="no-lightbox" src="' + esc(coverSrc(post)) + '" alt="" loading="lazy">' +
        '</div>';
      }).join('');

      var cards = $$('.bl-print', refs.stage);

      function render() {
        cards.forEach(function (card, i) {
          var rel = (i - index + total) % total;
          var slot = slotFor(rel);
          card.className = 'bl-print ' + slot;
          card.setAttribute('aria-hidden', slot === 'bl-center' || slot === 'bl-right' || slot === 'bl-left' ? 'false' : 'true');
        });
        if (refs.coverStatus) {
          refs.coverStatus.textContent = '第 ' + (index + 1) + ' 张封面：' + picks[index].t + '，共 ' + total + ' 张';
        }
      }

      function go(target) {
        index = (target + total) % total;
        render();
      }

      function stop() {
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
      }

      function start() {
        stop();
        if (reduce.matches || document.hidden || hovering || focusing) return;
        timer = setInterval(function () {
          go(index + 1);
        }, 5000);
      }

      if (refs.prev) refs.prev.addEventListener('click', function () { go(index - 1); });
      if (refs.next) refs.next.addEventListener('click', function () { go(index + 1); });

      refs.carousel.addEventListener('keydown', function (event) {
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          go(index - 1);
        }
        if (event.key === 'ArrowRight') {
          event.preventDefault();
          go(index + 1);
        }
      });

      refs.carousel.addEventListener('mouseenter', function () {
        hovering = true;
        stop();
      });
      refs.carousel.addEventListener('mouseleave', function () {
        hovering = false;
        start();
      });
      refs.carousel.addEventListener('focusin', function () {
        focusing = true;
        stop();
      });
      refs.carousel.addEventListener('focusout', function (event) {
        if (!refs.carousel.contains(event.relatedTarget)) {
          focusing = false;
          start();
        }
      });

      function onVisibility() {
        if (document.hidden) stop();
        else start();
      }

      function onReduceChange() {
        start();
      }

      document.addEventListener('visibilitychange', onVisibility);
      if (reduce.addEventListener) reduce.addEventListener('change', onReduceChange);

      render();
      start();

      carouselCtl = {
        destroy: function () {
          stop();
          document.removeEventListener('visibilitychange', onVisibility);
          if (reduce.removeEventListener) reduce.removeEventListener('change', onReduceChange);
        }
      };
    }

    buildYears();
    buildCats();
    buildTags();
    initCarousel();
    render();
  }

  /* ---------- boot ---------- */
  function boot() {
    var shell = $('.bl-shell');
    if (!shell) {
      if (carouselCtl) {
        carouselCtl.destroy();
        carouselCtl = null;
      }
      searchInput = null;
      return;
    }
    if (shell.dataset.blBooted === '1') return;
    var data = readData();
    if (!data) return;
    shell.dataset.blBooted = '1';
    init(shell, data);
  }

  document.addEventListener('keydown', function (event) {
    if (event.key !== '/') return;
    if (!searchInput || !searchInput.isConnected) return;
    var target = event.target;
    if (target && target.closest && target.closest('input, textarea, select, [contenteditable="true"]')) return;
    event.preventDefault();
    searchInput.focus();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  document.addEventListener('pjax:complete', boot);
  document.addEventListener('pjax:success', boot);
  document.addEventListener('pjax:start', function () {
    if (carouselCtl) {
      carouselCtl.destroy();
      carouselCtl = null;
    }
    searchInput = null;
  });
  window.addEventListener('pagehide', function () {
    if (carouselCtl) {
      carouselCtl.destroy();
      carouselCtl = null;
    }
  });
})();
