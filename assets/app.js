/* =========================================================================
   기호원의 금융·매크로 아카이브 — app.js
   순수 바닐라 JS. 빌드 도구 없음.
   ========================================================================= */
(function () {
  'use strict';

  var DATA_URL = 'data/posts.json';
  var PAGE_SIZE = 12;
  var WEEK = ['일', '월', '화', '수', '목', '금', '토'];

  var CAT_COLOR = {
    '경제 뉴스브리핑': 'var(--c-econ)',
    '정치 뉴스브리핑': 'var(--c-pol)',
    '은행권 규제·제도 특보': 'var(--c-bank)',
    '금융 개념학습': 'var(--c-study)',
    '연구기관 리포트': 'var(--c-report)'
  };

  var state = {
    posts: [],
    q: '',
    cat: 'all',
    sort: 'new',
    view: 'card',
    limit: PAGE_SIZE
  };

  var el = {
    grid: document.getElementById('grid'),
    empty: document.getElementById('empty'),
    resultCount: document.getElementById('resultCount'),
    resultHint: document.getElementById('resultHint'),
    search: document.getElementById('search'),
    sort: document.getElementById('sort'),
    filters: document.getElementById('filters'),
    loadMore: document.getElementById('loadMore'),
    moreCount: document.getElementById('moreCount'),
    reset: document.getElementById('resetFilters'),
    stats: document.getElementById('heroStats'),
    modal: document.getElementById('modal'),
    mPanel: document.querySelector('.modal-panel'),
    mScroll: document.getElementById('mScroll'),
    mCat: document.getElementById('mCat'),
    mDate: document.getElementById('mDate'),
    mTitle: document.getElementById('mTitle'),
    mMeta: document.getElementById('mMeta'),
    mBody: document.getElementById('mBody'),
    mTags: document.getElementById('mTags'),
    mOrigin: document.getElementById('mOrigin'),
    mCopy: document.getElementById('mCopy'),
    mClose: document.getElementById('mClose'),
    mPrev: document.getElementById('mPrev'),
    mNext: document.getElementById('mNext'),
    toast: document.getElementById('toast'),
    themeToggle: document.getElementById('themeToggle')
  };

  var currentId = null;
  var lastFocused = null;

  /* ---------------- helpers ---------------- */

  function stripHtml(html) {
    var d = document.createElement('div');
    d.innerHTML = html;
    return (d.textContent || '').replace(/\u200b/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function sanitize(html) {
    var allowed = {
      P: 1, BR: 1, STRONG: 1, B: 1, EM: 1, I: 1, A: 1, H3: 1, BLOCKQUOTE: 1,
      UL: 1, OL: 1, LI: 1, TABLE: 1, THEAD: 1, TBODY: 1, TR: 1, TH: 1, TD: 1,
      DIV: 1, IMG: 1, SPAN: 1, FIGURE: 1, FIGCAPTION: 1, HR: 1
    };
    var doc = document.createElement('div');
    doc.innerHTML = html;
    (function walk(node) {
      var kids = Array.prototype.slice.call(node.childNodes);
      kids.forEach(function (n) {
        if (n.nodeType === 1) {
          if (!allowed[n.tagName]) { node.removeChild(n); return; }
          Array.prototype.slice.call(n.attributes).forEach(function (a) {
            var name = a.name.toLowerCase();
            if (name.indexOf('on') === 0) { n.removeAttribute(a.name); return; }
            if (n.tagName === 'A' && name === 'href') {
              if (!/^https?:/i.test(a.value)) n.removeAttribute('href');
              return;
            }
            if (n.tagName === 'IMG' && name === 'src') {
              if (!/^https?:/i.test(a.value)) n.removeAttribute('src');
              return;
            }
            if (['href', 'src', 'alt', 'target', 'rel', 'colspan', 'rowspan', 'class'].indexOf(name) === -1) {
              n.removeAttribute(a.name);
            }
          });
          if (n.tagName === 'A') {
            n.setAttribute('target', '_blank');
            n.setAttribute('rel', 'noopener noreferrer');
          }
          walk(n);
        }
      });
    })(doc);
    return doc.innerHTML;
  }

  function escapeReg(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function fmtDate(iso) {
    if (!iso) return '';
    var p = iso.split('-');
    if (p.length !== 3) return iso;
    return p[0] + '.' + p[1] + '.' + p[2];
  }

  function weekday(iso) {
    var d = new Date(iso + 'T00:00:00');
    return isNaN(d) ? '' : WEEK[d.getDay()];
  }

  function readingTime(chars) {
    return Math.max(1, Math.round(chars / 620));
  }

  var toastTimer;
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    requestAnimationFrame(function () { el.toast.classList.add('is-shown'); });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.toast.classList.remove('is-shown');
      setTimeout(function () { el.toast.hidden = true; }, 260);
    }, 2200);
  }

  /* ---------------- filtering ---------------- */

  function tokens() {
    return state.q.toLowerCase().split(/\s+/).filter(Boolean);
  }

  function matches(post, tk) {
    if (!tk.length) return true;
    for (var i = 0; i < tk.length; i++) {
      if (post._haystack.indexOf(tk[i]) === -1) return false;
    }
    return true;
  }

  function filtered() {
    var tk = tokens();
    var list = state.posts.filter(function (p) {
      if (state.cat !== 'all' && p.category !== state.cat) return false;
      return matches(p, tk);
    });
    if (state.sort === 'old') {
      list.sort(function (a, b) { return a.date === b.date ? (a.id > b.id ? 1 : -1) : (a.date < b.date ? -1 : 1); });
    } else if (state.sort === 'title') {
      list.sort(function (a, b) { return a.title.localeCompare(b.title, 'ko'); });
    }
    /* default: newest first — feed order already newest, but sort defensively */
    else {
      list.sort(function (a, b) { return a.date === b.date ? (a.id < b.id ? 1 : -1) : (a.date > b.date ? -1 : 1); });
    }
    return list;
  }

  /* ---------------- highlighting ---------------- */

  function highlight(text, tk) {
    var frag = document.createDocumentFragment();
    if (!tk.length) { frag.appendChild(document.createTextNode(text)); return frag; }
    var re = new RegExp('(' + tk.map(escapeReg).join('|') + ')', 'gi');
    var last = 0, m;
    while ((m = re.exec(text)) !== null) {
      if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
      var mark = document.createElement('mark');
      mark.textContent = m[0];
      frag.appendChild(mark);
      last = m.index + m[0].length;
      if (m[0].length === 0) re.lastIndex++;
    }
    if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
    return frag;
  }

  /* ---------------- rendering ---------------- */

  function skeleton(n) {
    el.grid.innerHTML = '';
    for (var i = 0; i < n; i++) {
      var d = document.createElement('div');
      d.className = 'card';
      d.style.setProperty('--cat', 'var(--line)');
      d.style.minHeight = '190px';
      d.style.opacity = '.55';
      el.grid.appendChild(d);
    }
  }

  function makeCard(post, tk, index) {
    var card = document.createElement('article');
    card.className = 'card';
    card.style.setProperty('--cat', CAT_COLOR[post.category] || 'var(--line-strong)');
    card.style.animationDelay = Math.min(index, 12) * 24 + 'ms';
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', post.title + ' — 본문 열기');
    card.dataset.id = post.id;

    var top = document.createElement('div');
    top.className = 'card-top';
    var cat = document.createElement('span');
    cat.className = 'card-cat';
    cat.textContent = post.category;
    var date = document.createElement('span');
    date.className = 'card-date';
    date.textContent = fmtDate(post.date);
    top.appendChild(cat);
    top.appendChild(date);

    var h3 = document.createElement('h3');
    h3.appendChild(highlight(post.title, tk));

    var ex = document.createElement('p');
    ex.className = 'excerpt';
    ex.appendChild(highlight(post.excerpt, tk));

    var main = document.createElement('div');
    main.className = 'card-main';
    main.appendChild(h3);
    main.appendChild(ex);

    var foot = document.createElement('div');
    foot.className = 'card-foot';
    var tags = document.createElement('div');
    tags.className = 'card-tags';
    (post.tags || []).slice(0, 3).forEach(function (t) {
      var s = document.createElement('span');
      s.textContent = t;
      tags.appendChild(s);
    });
    var more = document.createElement('span');
    more.className = 'card-more';
    more.appendChild(document.createTextNode(readingTime(post.chars) + '분 읽기 '));
    var arrow = document.createElement('span');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '→';
    more.appendChild(arrow);
    foot.appendChild(tags);
    foot.appendChild(more);

    var side = document.createElement('div');
    side.className = 'card-side';

    if (state.view === 'list') {
      side.appendChild(cat);
      side.appendChild(date);
      var rt = document.createElement('span');
      rt.className = 'card-date';
      rt.textContent = readingTime(post.chars) + '분 읽기';
      side.appendChild(rt);
      card.appendChild(main);
      card.appendChild(side);
    } else {
      card.appendChild(top);
      card.appendChild(main);
      card.appendChild(foot);
    }

    card.addEventListener('click', function () { openById(post.id, { push: true }); });
    card.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openById(post.id, { push: true });
      }
    });
    return card;
  }

  function render() {
    var tk = tokens();
    var list = filtered();
    var shown = list.slice(0, state.limit);

    el.grid.setAttribute('data-view', state.view);
    el.grid.innerHTML = '';

    shown.forEach(function (p, i) { el.grid.appendChild(makeCard(p, tk, i)); });

    el.empty.hidden = list.length !== 0;

    if (state.q.trim()) {
      el.resultCount.innerHTML = '검색 결과 <b>' + list.length + '</b>편';
    } else if (state.cat !== 'all') {
      el.resultCount.innerHTML = '‘' + state.cat + '’ <b>' + list.length + '</b>편';
    } else {
      el.resultCount.innerHTML = '전체 <b>' + list.length + '</b>편';
    }
    if (list.length > shown.length) {
      el.resultHint.hidden = false;
      el.resultHint.textContent = shown.length + '편 표시 중';
    } else {
      el.resultHint.hidden = true;
    }

    var remaining = list.length - shown.length;
    el.loadMore.hidden = remaining <= 0;
    el.moreCount.textContent = remaining > 0 ? '(' + Math.min(PAGE_SIZE, remaining) + '편 더)' : '';
  }

  function setCat(cat, scroll) {
    state.cat = cat;
    state.limit = PAGE_SIZE;
    Array.prototype.forEach.call(el.filters.querySelectorAll('.chip[data-cat]'), function (b) {
      var on = b.dataset.cat === cat;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    render();
    if (scroll) {
      var target = document.getElementById('archive');
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  /* ---------------- modal ---------------- */

  function listForModal() {
    return filtered();
  }

  function openById(id, opts) {
    var post = state.posts.find(function (p) { return p.id === id; });
    if (!post) return;
    opts = opts || {};
    currentId = id;

    if (!el.modal.hidden && el.modal.dataset.open === '1') {
      /* already open: swap content */
    } else {
      lastFocused = document.activeElement;
    }

    el.modal.hidden = false;
    el.modal.dataset.open = '1';
    document.body.classList.add('is-locked');

    el.mCat.textContent = post.category;
    el.mDate.textContent = fmtDate(post.date) + ' (' + weekday(post.date) + ') · ' + readingTime(post.chars) + '분 분량';
    el.mTitle.textContent = post.title;
    el.mMeta.textContent = post.category + ' · ' + post.chars.toLocaleString('ko-KR') + '자';
    el.mBody.innerHTML = sanitize(post.contentHtml);
    el.mBody.querySelectorAll('a').forEach(function (a) {
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
    });

    el.mTags.innerHTML = '';
    (post.tags || []).forEach(function (t) {
      var li = document.createElement('li');
      li.textContent = t;
      el.mTags.appendChild(li);
    });

    el.mOrigin.href = post.url;

    var list = listForModal();
    var idx = list.findIndex(function (p) { return p.id === id; });
    var prev = idx > 0 ? list[idx - 1] : null;          /* newer */
    var next = idx > -1 && idx < list.length - 1 ? list[idx + 1] : null; /* older */
    bindNav(el.mPrev, prev, '← 이전 글');
    bindNav(el.mNext, next, '다음 글 →');

    el.mScroll.scrollTop = 0;
    if (opts.focus !== false) el.mPanel.focus({ preventScroll: true });

    if (opts.push) {
      history.pushState({ post: id, fromPage: true }, '', '#/post/' + id);
    } else if (opts.replace) {
      var prevState = history.state || {};
      history.replaceState({ post: id, fromPage: !!prevState.fromPage }, '', '#/post/' + id);
    }
  }

  function bindNav(btn, post, dirLabel) {
    var titleEl = btn.querySelector('.nav-title');
    btn.disabled = !post;
    if (post) {
      titleEl.textContent = post.title;
      btn.onclick = function () {
        openById(post.id, { replace: true });
        /* keep the entry list scroll in sync */
        var card = el.grid.querySelector('[data-id="' + post.id + '"]');
        if (card) card.scrollIntoView({ block: 'nearest' });
      };
      btn.title = post.title;
    } else {
      titleEl.textContent = '글이 없습니다';
      btn.onclick = null;
      btn.title = '';
    }
  }

  function hideModal() {
    if (el.modal.hidden) return;
    el.modal.hidden = true;
    el.modal.dataset.open = '0';
    document.body.classList.remove('is-locked');
    currentId = null;
    if (lastFocused && typeof lastFocused.focus === 'function') {
      lastFocused.focus({ preventScroll: true });
    }
  }

  function closeModal() {
    hideModal();
    if (history.state && history.state.fromPage) {
      history.back();
    } else if (location.hash.indexOf('#/post/') === 0) {
      history.replaceState(null, '', location.pathname + location.search);
    }
  }

  /* ---------------- theme ---------------- */

  function syncThemeLabel() {
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    el.themeToggle.setAttribute('aria-label', dark ? '라이트 모드로 전환' : '다크 모드로 전환');
  }

  el.themeToggle.addEventListener('click', function () {
    var now = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', now);
    try { localStorage.setItem('gd-theme', now); } catch (e) {}
    syncThemeLabel();
  });

  /* ---------------- events ---------------- */

  var searchTimer;
  el.search.addEventListener('input', function () {
    clearTimeout(searchTimer);
    var v = el.search.value;
    searchTimer = setTimeout(function () {
      state.q = v;
      state.limit = PAGE_SIZE;
      render();
    }, 120);
  });
  el.search.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { el.search.value = ''; state.q = ''; render(); el.search.blur(); }
  });

  el.sort.addEventListener('change', function () {
    state.sort = el.sort.value;
    state.limit = PAGE_SIZE;
    render();
  });

  Array.prototype.forEach.call(document.querySelectorAll('.view-btn'), function (b) {
    b.addEventListener('click', function () {
      state.view = b.dataset.view;
      Array.prototype.forEach.call(document.querySelectorAll('.view-btn'), function (x) {
        var on = x === b;
        x.classList.toggle('is-active', on);
        x.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      render();
    });
  });

  el.filters.addEventListener('click', function (e) {
    var btn = e.target.closest('.chip[data-cat]');
    if (!btn || btn.disabled) return;
    setCat(btn.dataset.cat, false);
  });

  Array.prototype.forEach.call(document.querySelectorAll('.cat-card'), function (c) {
    c.addEventListener('click', function () { setCat(c.dataset.cat, true); });
  });

  el.loadMore.addEventListener('click', function () {
    state.limit += PAGE_SIZE;
    render();
  });

  el.reset.addEventListener('click', function () {
    el.search.value = '';
    state.q = '';
    state.limit = PAGE_SIZE;
    setCat('all', false);
  });

  el.mClose.addEventListener('click', closeModal);
  el.modal.querySelector('.modal-backdrop').addEventListener('click', closeModal);

  el.mCopy.addEventListener('click', function () {
    var url = location.origin + location.pathname + '#/post/' + currentId;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { toast('이 글의 링크를 복사했습니다'); },
        function () { toast('복사하지 못했습니다. 주소창의 링크를 사용해 주세요'); });
    } else {
      toast('주소창의 링크를 복사해 주세요');
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !el.modal.hidden) { closeModal(); return; }
    if (e.key === '/' && document.activeElement !== el.search) {
      e.preventDefault();
      el.search.focus();
      el.search.select();
    }
  });

  window.addEventListener('popstate', function () {
    var m = location.hash.match(/^#\/post\/(\d+)$/);
    if (m) openById(m[1], {});
    else hideModal();
  });

  /* ---------------- boot ---------------- */

  function fillStats() {
    var total = state.posts.length;
    var cats = Object.keys(CAT_COLOR).filter(function (c) {
      return state.posts.some(function (p) { return p.category === c; });
    }).length;
    var latest = state.posts.reduce(function (a, p) { return p.date > a ? p.date : a; }, '');
    var set = function (k, v) {
      var n = el.stats.querySelector('[data-stat="' + k + '"]');
      if (n) n.textContent = v;
    };
    set('total', total + '편');
    set('cats', cats + '개');
    set('latest', latest ? latest.slice(5).replace('-', '.') : '—');

    var counts = { all: total };
    state.posts.forEach(function (p) { counts[p.category] = (counts[p.category] || 0) + 1; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-count]'), function (n) {
      var k = n.dataset.count;
      n.textContent = counts[k] || 0;
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-cat-count]'), function (n) {
      n.textContent = counts[n.dataset.catCount] || 0;
    });
  }

  function init() {
    var year = document.getElementById('year');
    if (year) year.textContent = new Date().getFullYear();
    syncThemeLabel();

    skeleton(9);

    fetch(DATA_URL, { cache: 'no-cache' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (posts) {
        state.posts = posts.map(function (p) {
          p.chars = p.chars || stripHtml(p.contentHtml).length;
          p._haystack = (p.title + ' ' + (p.tags || []).join(' ') + ' ' + p.category + ' ' + stripHtml(p.contentHtml)).toLowerCase();
          if (!p.excerpt) p.excerpt = stripHtml(p.contentHtml).slice(0, 160);
          return p;
        });
        fillStats();
        render();

        var m = location.hash.match(/^#\/post\/(\d+)$/);
        if (m) openById(m[1], {});
      })
      .catch(function (err) {
        el.grid.innerHTML = '';
        el.resultCount.textContent = '글을 불러오지 못했습니다.';
        el.empty.hidden = false;
        el.empty.querySelector('.empty-title').textContent = '데이터를 불러올 수 없습니다';
        el.empty.querySelector('.empty-note').textContent = '잠시 후 새로고침해 주세요. (' + err.message + ')';
        el.reset.hidden = true;
      });
  }

  init();
})();
