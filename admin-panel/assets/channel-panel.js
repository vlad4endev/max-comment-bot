/* Кабинет администратора канала: /admin/channel */
(function () {
  'use strict';

  var ROUTES = {
    overview: { title: 'Обзор', icon: 'layout-dashboard', desc: 'Главное о канале: активность, ответы и самые обсуждаемые посты.' },
    comments: { title: 'Комментарии', icon: 'message-square', desc: 'Отвечайте подписчикам прямо отсюда — ответ уйдёт в MAX, Telegram и автору в личку.' },
    users: { title: 'Подписчики и пользователи', icon: 'users', desc: 'Все, кто подписан на канал или комментировал: активность, связь и ограничения.' },
    admins: { title: 'Администраторы', icon: 'shield-check', desc: 'Кто управляет каналом и получает уведомления о комментариях.' },
    settings: { title: 'Настройки канала', icon: 'settings', desc: 'Ссылка на менеджера, антиспам и ограниченные пользователи.' },
  };
  var ROUTE_ORDER = ['overview', 'comments', 'users', 'admins', 'settings'];
  var DEFAULT_TEMPLATES = [
    'Спасибо за комментарий! 🙌',
    'Ответили вам в личных сообщениях.',
    'Уточните, пожалуйста, детали — с радостью поможем.',
  ];
  var TZ = -new Date().getTimezoneOffset();

  var state = {
    me: null,
    channels: [],
    chatId: null,
    channel: null,
    access: { owner: false, can_manage_admins: false },
    counts: { all: 0, unanswered: 0, answered: 0 },
    route: 'overview',
    days: Number(localStorage.getItem('cp_days')) || 30,
    comments: { status: 'unanswered', q: '', source: 'all', order: 'new', items: [], total: 0, offset: 0, loading: false },
    users: { filter: 'all', q: '', sort: 'activity', items: [], total: 0, offset: 0, counts: {} },
    byId: {},
    renderSeq: 0,
  };

  // ---------- utils ----------

  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function icons(root) {
    if (window.lucide && window.lucide.createIcons) {
      try { window.lucide.createIcons({ root: root || document }); } catch (e) { window.lucide.createIcons(); }
    }
  }
  function plural(n, forms) {
    var a = Math.abs(n) % 100, b = a % 10;
    if (a > 10 && a < 20) return forms[2];
    if (b > 1 && b < 5) return forms[1];
    if (b === 1) return forms[0];
    return forms[2];
  }
  function fmtNum(n) { return n == null ? '—' : Number(n).toLocaleString('ru-RU'); }
  function fmtDateTime(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleString('ru-RU', { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  function fmtDate(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function timeAgo(iso) {
    if (!iso) return '—';
    var t = new Date(iso).getTime();
    if (isNaN(t)) return '—';
    var s = Math.max(0, Math.round((Date.now() - t) / 1000));
    if (s < 60) return 'только что';
    var m = Math.round(s / 60);
    if (m < 60) return m + ' мин назад';
    var h = Math.round(m / 60);
    if (h < 24) return h + ' ' + plural(h, ['час', 'часа', 'часов']) + ' назад';
    var d = Math.round(h / 24);
    if (d < 7) return d + ' ' + plural(d, ['день', 'дня', 'дней']) + ' назад';
    return fmtDateTime(iso);
  }
  function fmtDuration(sec) {
    if (sec == null) return '—';
    if (sec < 60) return '< 1 мин';
    var m = Math.round(sec / 60);
    if (m < 60) return m + ' мин';
    var h = Math.floor(m / 60), mm = m % 60;
    if (h < 24) return h + ' ч' + (mm ? ' ' + mm + ' мин' : '');
    var d = Math.floor(h / 24), hh = h % 24;
    return d + ' д' + (hh ? ' ' + hh + ' ч' : '');
  }
  function initials(name) {
    var parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return String(name || '?').trim().slice(0, 2).toUpperCase() || '?';
  }
  function avatar(name, url, size) {
    var cls = 'cp-av' + (size ? ' cp-av--' + size : '');
    if (url) return '<span class="' + cls + '"><img src="' + esc(url) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()"><b>' + esc(initials(name)) + '</b></span>';
    var hue = 0;
    var s = String(name || '');
    for (var i = 0; i < s.length; i++) hue = (hue * 31 + s.charCodeAt(i)) % 360;
    return '<span class="' + cls + '" style="--av-h:' + hue + '"><b>' + esc(initials(name)) + '</b></span>';
  }
  function debounce(fn, ms) {
    var t;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms);
    };
  }
  function trendHtml(cur, prev) {
    if (!prev && !cur) return '';
    if (!prev) return '<span class="cp-trend up">новые</span>';
    var pct = Math.round(((cur - prev) / prev) * 100);
    if (pct === 0) return '<span class="cp-trend">без изменений</span>';
    return '<span class="cp-trend ' + (pct > 0 ? 'up' : 'down') + '">' + (pct > 0 ? '+' : '') + pct + '% к прошлому периоду</span>';
  }
  function sourceBadge(source) {
    if (source === 'telegram') return '<span class="cp-src cp-src--tg">Telegram</span>';
    if (source === 'vk') return '<span class="cp-src cp-src--vk">VK</span>';
    return '<span class="cp-src cp-src--max">MAX</span>';
  }

  // ---------- api / ui primitives ----------

  function api(path, opts) {
    opts = opts || {};
    var init = { method: opts.method || 'GET', credentials: 'same-origin', headers: { Accept: 'application/json' } };
    if (init.method !== 'GET') {
      init.headers['Content-Type'] = 'application/json';
      init.headers['X-Channel-Panel'] = '1';
      init.body = JSON.stringify(opts.body || {});
    }
    return fetch('/api/channel-panel' + path, init).then(function (r) {
      if (r.status === 401) {
        location.replace('/admin/channel/login');
        throw new Error('Сессия истекла');
      }
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) {
          var e = new Error(data.error || data.message || 'Ошибка ' + r.status);
          e.status = r.status;
          throw e;
        }
        return data;
      });
    });
  }
  function chPath(p) { return '/channels/' + encodeURIComponent(state.chatId) + (p || ''); }

  function toast(msg, kind) {
    var root = qs('#toastRoot');
    var el = document.createElement('div');
    el.className = 'toast ' + (kind || 'success');
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(function () { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; }, 3200);
    setTimeout(function () { el.remove(); }, 3600);
  }

  function closeModal() {
    var root = qs('#modalRoot');
    root.innerHTML = '';
    document.removeEventListener('keydown', modalKeydown);
  }
  function modalKeydown(e) { if (e.key === 'Escape') closeModal(); }
  function openModal(html, opts) {
    opts = opts || {};
    var root = qs('#modalRoot');
    root.innerHTML = '<div class="modal-backdrop" data-modal-backdrop><div class="modal ' + (opts.wide ? 'cp-modal-wide' : '') + '" role="dialog" aria-modal="true">' + html + '</div></div>';
    qs('[data-modal-backdrop]', root).addEventListener('mousedown', function (e) {
      if (e.target === e.currentTarget) closeModal();
    });
    document.addEventListener('keydown', modalKeydown);
    icons(root);
    var focus = qs('[autofocus]', root);
    if (focus) setTimeout(function () { focus.focus(); }, 30);
    return root;
  }
  function confirmDialog(opts) {
    return new Promise(function (resolve) {
      var root = openModal(
        '<h2>' + esc(opts.title) + '</h2>' +
        (opts.text ? '<p>' + esc(opts.text) + '</p>' : '') +
        (opts.input ? '<textarea class="textarea mb-md" id="cpDlgInput" placeholder="' + esc(opts.input) + '" autofocus maxlength="' + (opts.maxlength || 500) + '"></textarea>' : '') +
        '<div class="modal-actions"><button class="btn btn-ghost" data-dlg="no">Отмена</button>' +
        '<button class="btn ' + (opts.danger ? 'btn-danger' : 'btn-primary') + '" data-dlg="yes">' + esc(opts.ok || 'Подтвердить') + '</button></div>'
      );
      qs('[data-dlg="no"]', root).onclick = function () { closeModal(); resolve(null); };
      qs('[data-dlg="yes"]', root).onclick = function () {
        var input = qs('#cpDlgInput', root);
        var val = input ? input.value.trim() : '';
        if (opts.input && opts.required && !val) { input.focus(); return; }
        closeModal();
        resolve({ value: val });
      };
      if (!opts.input) setTimeout(function () { var b = qs('[data-dlg="yes"]', root); if (b) b.focus(); }, 30);
    });
  }
  function busy(btn, on) {
    if (!btn) return;
    btn.disabled = !!on;
    if (on) { btn.dataset.label = btn.innerHTML; btn.innerHTML = '<span class="cp-spin"></span>'; }
    else if (btn.dataset.label) { btn.innerHTML = btn.dataset.label; icons(btn); }
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { toast('Скопировано'); });
    }
    var ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('Скопировано'); } catch (e) { toast('Не удалось скопировать', 'error'); }
    ta.remove();
    return Promise.resolve();
  }
  function templates() {
    try {
      var t = JSON.parse(localStorage.getItem('cp_reply_templates') || 'null');
      return Array.isArray(t) ? t : DEFAULT_TEMPLATES.slice();
    } catch (e) { return DEFAULT_TEMPLATES.slice(); }
  }
  function saveTemplates(list) { localStorage.setItem('cp_reply_templates', JSON.stringify(list.slice(0, 12))); }

  // ---------- layout ----------

  function currentChannel() {
    for (var i = 0; i < state.channels.length; i++) if (String(state.channels[i].chat_id) === String(state.chatId)) return state.channels[i];
    return null;
  }

  function renderSwitch() {
    var box = qs('#channelSwitch');
    var ch = currentChannel();
    if (!ch) { box.innerHTML = ''; return; }
    var multi = state.channels.length > 1;
    box.innerHTML =
      '<button type="button" class="cp-switch-btn" id="switchBtn" ' + (multi ? '' : 'disabled') + ' aria-haspopup="listbox">' +
      avatar(ch.title || 'Канал', ch.avatar_url, 'md') +
      '<span class="cp-switch-text"><span class="cp-switch-title">' + esc(ch.title || 'Канал') + '</span>' +
      '<span class="cp-switch-sub">' + (ch.subscribers != null ? fmtNum(ch.subscribers) + ' ' + plural(ch.subscribers, ['подписчик', 'подписчика', 'подписчиков']) : (ch.is_owner ? 'Вы создатель' : 'Администратор')) + '</span></span>' +
      (multi ? '<i data-lucide="chevrons-up-down"></i>' : '') +
      '</button>' +
      (multi
        ? '<div class="cp-switch-menu hidden" id="switchMenu" role="listbox">' +
          state.channels.map(function (c) {
            return '<button type="button" class="cp-switch-item' + (String(c.chat_id) === String(state.chatId) ? ' active' : '') + '" data-switch="' + esc(c.chat_id) + '">' +
              avatar(c.title || 'Канал', c.avatar_url, 'sm') +
              '<span class="cp-switch-item-title">' + esc(c.title || 'Канал') + '</span>' +
              (c.unanswered ? '<span class="cp-pill cp-pill--warn">' + fmtNum(c.unanswered) + '</span>' : '') +
              '</button>';
          }).join('') +
          '</div>'
        : '');
    icons(box);
    if (!multi) return;
    var menu = qs('#switchMenu');
    qs('#switchBtn').onclick = function (e) { e.stopPropagation(); menu.classList.toggle('hidden'); };
    qsa('[data-switch]', box).forEach(function (b) {
      b.onclick = function () { menu.classList.add('hidden'); selectChannel(b.getAttribute('data-switch'), state.route); };
    });
    document.addEventListener('click', function () { menu.classList.add('hidden'); });
  }

  function renderNav() {
    var nav = qs('#sidebarNav');
    var html = '<p class="nav-group-label">Канал</p>';
    ROUTE_ORDER.forEach(function (id) {
      var r = ROUTES[id];
      var badge = id === 'comments' && state.counts.unanswered ? '<span class="nav-badge cp-nav-badge-warn">' + fmtNum(state.counts.unanswered) + '</span>' : '';
      html += '<button type="button" class="nav-item' + (state.route === id ? ' active' : '') + '" data-route="' + id + '"><i data-lucide="' + r.icon + '"></i>' + esc(r.title) + badge + '</button>';
    });
    nav.innerHTML = html;
    qsa('.nav-item', nav).forEach(function (b) {
      b.onclick = function () { navigate(b.getAttribute('data-route')); closeSidebar(); };
    });
    icons(nav);
  }

  function renderMe() {
    var me = state.me;
    qs('#meBox').innerHTML = me
      ? avatar(me.user.name, me.user.avatar_url, 'sm') + '<div class="cp-me-text"><div class="cp-me-name">' + esc(me.user.name) + '</div><div class="cp-me-role">' + (me.operator ? 'Оператор бота' : (state.access.owner ? 'Создатель канала' : 'Администратор')) + '</div></div>'
      : '';
  }

  function setHeader(route, actionsHtml) {
    var r = ROUTES[route];
    var ch = currentChannel();
    qs('#pageTitle').textContent = r.title;
    qs('#pageSubtitle').textContent = r.desc;
    qs('#pageBreadcrumb').innerHTML = '<span class="breadcrumb-group">' + esc(ch ? ch.title || 'Канал' : 'Канал') + '</span><span class="breadcrumb-sep">/</span><span class="breadcrumb-current">' + esc(r.title) + '</span>';
    var actions = qs('#topbarActions');
    actions.innerHTML = actionsHtml || '';
    icons(actions);
    document.title = (state.counts.unanswered ? '(' + state.counts.unanswered + ') ' : '') + r.title + ' — ' + (ch ? ch.title || 'Кабинет канала' : 'Кабинет канала');
  }

  function closeSidebar() {
    qs('#sidebar').classList.remove('open');
    qs('#sidebarOverlay').classList.remove('visible');
  }

  function setContent(html) {
    var main = qs('#mainContent');
    main.innerHTML = html;
    icons(main);
    return main;
  }

  function loadingHtml() { return '<div class="cp-loading"><div class="cp-login-spinner"></div></div>'; }
  function errorHtml(e) {
    return '<div class="empty-state"><i data-lucide="alert-triangle"></i><h3>Не удалось загрузить</h3><p>' + esc(e && e.message ? e.message : 'Попробуйте обновить страницу') + '</p><button class="btn btn-ghost mt-md" data-action="reload"><i data-lucide="refresh-cw"></i>Повторить</button></div>';
  }

  // ---------- routing ----------

  function parseHash() {
    var m = /^#\/(-?\d+)(?:\/([a-z]+))?/.exec(location.hash || '');
    return m ? { chatId: m[1], route: ROUTES[m[2]] ? m[2] : 'overview' } : null;
  }
  function navigate(route) {
    location.hash = '#/' + state.chatId + '/' + route;
  }
  function selectChannel(chatId, route) {
    location.hash = '#/' + chatId + '/' + (route || 'overview');
  }

  function onHashChange() {
    var h = parseHash();
    var known = h && state.channels.some(function (c) { return String(c.chat_id) === h.chatId; });
    if (!known) {
      var saved = localStorage.getItem('cp_channel');
      var pick = state.channels.find(function (c) { return String(c.chat_id) === saved; }) || state.channels[0];
      history.replaceState(null, '', '#/' + pick.chat_id + '/' + (h ? h.route : 'overview'));
      h = { chatId: String(pick.chat_id), route: h ? h.route : 'overview' };
    }
    var channelChanged = String(state.chatId) !== h.chatId;
    state.chatId = h.chatId;
    state.route = h.route;
    localStorage.setItem('cp_channel', h.chatId);
    if (channelChanged) {
      state.comments = { status: 'unanswered', q: '', source: 'all', order: 'new', items: [], total: 0, offset: 0 };
      state.users = { filter: 'all', q: '', sort: 'activity', items: [], total: 0, offset: 0, counts: {} };
      loadChannel().then(renderRoute);
    } else {
      renderRoute();
    }
  }

  function loadChannel() {
    return api(chPath('')).then(function (d) {
      state.channel = d.channel;
      state.access = d.access;
      state.counts = d.counts;
      var ch = currentChannel();
      if (ch) { ch.unanswered = d.counts.unanswered; ch.avatar_url = d.channel.avatar_url || ch.avatar_url; ch.subscribers = d.channel.subscribers; }
      renderSwitch();
      renderMe();
    }).catch(function (e) {
      toast(e.message, 'error');
    });
  }

  function renderRoute() {
    renderNav();
    var seq = ++state.renderSeq;
    var fn = { overview: renderOverview, comments: renderComments, users: renderUsers, admins: renderAdmins, settings: renderSettings }[state.route];
    qs('#mainContent').scrollTop = 0;
    fn(seq);
  }

  function refreshCounts() {
    if (!state.chatId) return;
    api(chPath('')).then(function (d) {
      var before = state.counts.unanswered;
      state.counts = d.counts;
      var ch = currentChannel();
      if (ch) ch.unanswered = d.counts.unanswered;
      renderNav();
      setHeaderTitleOnly();
      if (state.route === 'comments' && d.counts.unanswered > before) showNewBanner(d.counts.unanswered - before);
    }).catch(function () {});
  }
  function setHeaderTitleOnly() {
    var ch = currentChannel();
    document.title = (state.counts.unanswered ? '(' + state.counts.unanswered + ') ' : '') + ROUTES[state.route].title + ' — ' + (ch ? ch.title || 'Кабинет канала' : 'Кабинет канала');
  }
  function showNewBanner(n) {
    var slot = qs('#newBannerSlot');
    if (!slot) return;
    slot.innerHTML = '<button class="cp-new-banner" data-action="reload"><i data-lucide="bell-ring"></i>' + n + ' ' + plural(n, ['новый комментарий', 'новых комментария', 'новых комментариев']) + ' — показать</button>';
    icons(slot);
  }

  // ---------- overview ----------

  function renderOverview(seq) {
    setHeader('overview',
      '<div class="cp-seg" role="tablist">' + [7, 30, 90].map(function (d) {
        return '<button class="cp-seg-btn' + (state.days === d ? ' active' : '') + '" data-days="' + d + '">' + d + ' дн</button>';
      }).join('') + '</div>' +
      '<button class="btn btn-ghost btn-sm" data-action="reload" title="Обновить"><i data-lucide="refresh-cw"></i></button>');
    qsa('[data-days]').forEach(function (b) {
      b.onclick = function () { state.days = Number(b.getAttribute('data-days')); localStorage.setItem('cp_days', state.days); renderOverview(++state.renderSeq); };
    });
    setContent(loadingHtml());
    api(chPath('/overview?days=' + state.days + '&tz=' + TZ)).then(function (o) {
      if (seq !== state.renderSeq) return;
      var p = o.period;
      var html = '';
      if (o.totals.unanswered > 0) {
        html += '<div class="cp-alert cp-alert--warn"><i data-lucide="message-circle-warning"></i><div><strong>' + fmtNum(o.totals.unanswered) + ' ' + plural(o.totals.unanswered, ['комментарий ждёт', 'комментария ждут', 'комментариев ждут']) + ' ответа</strong>' +
          (o.oldest_unanswered[0] ? '<span>Самый давний — ' + esc(timeAgo(o.oldest_unanswered[0].timestamp)) + '</span>' : '') +
          '</div><button class="btn btn-primary btn-sm" data-goto="comments">Ответить</button></div>';
      } else if (o.totals.comments > 0) {
        html += '<div class="cp-alert cp-alert--ok"><i data-lucide="check-circle-2"></i><div><strong>Все комментарии отвечены</strong><span>Отличная работа — подписчики не ждут.</span></div></div>';
      }
      html += '<div class="cp-kpis">';
      html += kpi('users', 'Подписчики', fmtNum(o.subscribers), o.notify_admins ? o.notify_admins + ' ' + plural(o.notify_admins, ['админ получает', 'админа получают', 'админов получают']) + ' уведомления' : '');
      html += kpi('message-square', 'Комментарии за ' + o.period_days + ' дн', fmtNum(p.comments), trendHtml(p.comments, o.previous_period.comments));
      html += kpi('message-circle-warning', 'Ждут ответа', fmtNum(o.totals.unanswered), p.unanswered ? fmtNum(p.unanswered) + ' за период' : 'за всё время', o.totals.unanswered ? 'warn' : '');
      html += kpi('check-check', 'Отвечено', p.answer_rate == null ? '—' : Math.round(p.answer_rate * 100) + '%', fmtNum(p.answered) + ' из ' + fmtNum(p.answered + p.unanswered), p.answer_rate != null && p.answer_rate >= 0.9 ? 'ok' : '');
      html += kpi('timer', 'Время ответа', fmtDuration(o.period.median_response_sec), o.period.avg_response_sec != null ? 'медиана · среднее ' + fmtDuration(o.period.avg_response_sec) : 'нет ответов за период');
      html += kpi('user-round', 'Комментаторы', fmtNum(p.commenters), trendHtml(p.commenters, o.previous_period.commenters));
      html += kpi('newspaper', 'Посты за период', fmtNum(p.posts), 'всего ' + fmtNum(o.totals.posts));
      html += kpi('ban', 'Ограничены', fmtNum(o.totals.bans), 'не могут комментировать');
      html += '</div>';

      html += '<div class="cp-grid-2">';
      html += '<section class="card-like cp-card cp-span-2"><div class="cp-card-head"><h3>Комментарии по дням</h3><div class="cp-legend"><span class="cp-dot ok"></span>отвечено<span class="cp-dot warn"></span>без ответа<span class="cp-dot own"></span>от канала</div></div>' + dailyChart(o.daily) + '</section>';
      html += '<section class="card-like cp-card"><div class="cp-card-head"><h3>Когда пишут подписчики</h3><span class="muted text-sm">по часам, ваше время</span></div>' + hourlyChart(o.hourly) + '</section>';
      html += '<section class="card-like cp-card"><div class="cp-card-head"><h3>Откуда комментарии</h3></div>' + sourceSplit(p.by_source) + '</section>';
      html += '<section class="card-like cp-card"><div class="cp-card-head"><h3>Самые обсуждаемые посты</h3></div>' + topPosts(o.top_posts) + '</section>';
      html += '<section class="card-like cp-card"><div class="cp-card-head"><h3>Самые активные подписчики</h3></div>' + topUsers(o.top_commenters) + '</section>';
      if (o.oldest_unanswered.length) {
        html += '<section class="card-like cp-card cp-span-2"><div class="cp-card-head"><h3>Дольше всех ждут ответа</h3><button class="btn btn-ghost btn-sm" data-goto="comments">Все без ответа</button></div>' +
          '<div class="cp-list">' + o.oldest_unanswered.map(function (c) {
            return '<button class="cp-list-row" data-goto="comments" data-order="old">' + avatar(c.username) +
              '<span class="cp-list-main"><span class="cp-list-title">' + esc(c.username) + ' <span class="muted">· ' + esc(timeAgo(c.timestamp)) + '</span></span><span class="cp-list-sub">' + esc(c.text || 'Фото') + '</span></span><i data-lucide="chevron-right"></i></button>';
          }).join('') + '</div></section>';
      }
      html += '</div>';
      setContent(html);
    }).catch(function (e) { if (seq === state.renderSeq) setContent(errorHtml(e)); });
  }

  function kpi(icon, label, value, sub, tone) {
    return '<div class="cp-kpi' + (tone ? ' cp-kpi--' + tone : '') + '"><div class="cp-kpi-icon"><i data-lucide="' + icon + '"></i></div><div class="cp-kpi-label">' + esc(label) + '</div><div class="cp-kpi-value">' + esc(value) + '</div><div class="cp-kpi-sub">' + (sub || '&nbsp;') + '</div></div>';
  }

  function dailyChart(daily) {
    var max = 1;
    daily.forEach(function (d) { if (d.comments > max) max = d.comments; });
    var step = daily.length > 45 ? 14 : daily.length > 14 ? 5 : 1;
    var total = daily.reduce(function (s, d) { return s + d.comments; }, 0);
    if (!total) return '<div class="cp-empty-mini">За этот период комментариев не было</div>';
    return '<div class="cp-chart" style="--cols:' + daily.length + '">' + daily.map(function (d, i) {
      var own = Math.max(0, d.comments - d.answered - d.unanswered);
      var h = function (n) { return (n / max * 100).toFixed(2) + '%'; };
      var label = new Date(d.date + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
      return '<div class="cp-chart-col" title="' + esc(label + ': ' + d.comments + ' · отвечено ' + d.answered + ' · без ответа ' + d.unanswered) + '">' +
        '<div class="cp-chart-stack"><span class="own" style="height:' + h(own) + '"></span><span class="warn" style="height:' + h(d.unanswered) + '"></span><span class="ok" style="height:' + h(d.answered) + '"></span></div>' +
        '<span class="cp-chart-lbl">' + ((daily.length - 1 - i) % step === 0 ? esc(label) : '') + '</span></div>';
    }).join('') + '</div>';
  }

  function hourlyChart(hourly) {
    var max = Math.max.apply(null, hourly.concat([1]));
    var peak = hourly.indexOf(Math.max.apply(null, hourly));
    return '<div class="cp-hours">' + hourly.map(function (n, h) {
      return '<div class="cp-hour" title="' + h + ':00 — ' + n + '"><span style="opacity:' + (0.12 + (n / max) * 0.88).toFixed(2) + '"></span><em>' + (h % 3 === 0 ? h : '') + '</em></div>';
    }).join('') + '</div>' +
      (hourly.some(Boolean) ? '<p class="muted text-sm cp-mt">Пик активности — около ' + peak + ':00. В это время ответы особенно важны.</p>' : '<p class="muted text-sm cp-mt">Пока нет данных.</p>');
  }

  function sourceSplit(src) {
    var total = src.max + src.telegram + src.vk;
    if (!total) return '<div class="cp-empty-mini">Нет комментариев за период</div>';
    var pct = function (n) { return Math.round((n / total) * 100); };
    var rows = [['max', 'MAX', src.max], ['tg', 'Telegram', src.telegram], ['vk', 'ВКонтакте', src.vk]].filter(function (r) { return r[2] > 0; });
    return '<div class="cp-split">' + rows.map(function (r) { return '<span class="cp-split-' + r[0] + '" style="width:' + pct(r[2]) + '%"></span>'; }).join('') + '</div>' +
      '<div class="cp-split-legend">' + rows.map(function (r) {
        return '<div><span class="cp-dot cp-split-' + r[0] + '"></span>' + r[1] + '<b>' + fmtNum(r[2]) + '</b><span class="muted">' + pct(r[2]) + '%</span></div>';
      }).join('') + '</div>';
  }

  function topPosts(list) {
    if (!list.length) return '<div class="cp-empty-mini">Нет обсуждений за период</div>';
    return '<div class="cp-list">' + list.map(function (p) {
      return '<div class="cp-list-row cp-list-row--static">' +
        (p.photo_url ? '<img class="cp-thumb" src="' + esc(p.photo_url) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '<span class="cp-thumb cp-thumb--empty"><i data-lucide="file-text"></i></span>') +
        '<span class="cp-list-main"><span class="cp-list-sub cp-clamp-2">' + esc(p.preview) + '</span><span class="cp-list-meta">' + esc(fmtDate(p.timestamp)) +
        (p.url ? ' · <a href="' + esc(p.url) + '" target="_blank" rel="noopener">открыть пост</a>' : '') + '</span></span>' +
        '<span class="cp-list-num"><b>' + fmtNum(p.comments) + '</b>' + (p.unanswered ? '<span class="cp-pill cp-pill--warn">' + p.unanswered + ' ждут</span>' : '') + '</span></div>';
    }).join('') + '</div>';
  }

  function topUsers(list) {
    if (!list.length) return '<div class="cp-empty-mini">Нет активности за период</div>';
    return '<div class="cp-list">' + list.map(function (u, i) {
      return '<button class="cp-list-row" data-action="user-open" data-user="' + u.user_id + '"><span class="cp-rank">' + (i + 1) + '</span>' + avatar(u.username, u.avatar_url) +
        '<span class="cp-list-main"><span class="cp-list-title">' + esc(u.username) + '</span><span class="cp-list-meta">' + fmtNum(u.comments) + ' ' + plural(u.comments, ['комментарий', 'комментария', 'комментариев']) + '</span></span>' +
        (u.unanswered ? '<span class="cp-pill cp-pill--warn">' + u.unanswered + ' ждут</span>' : '<i data-lucide="chevron-right"></i>') + '</button>';
    }).join('') + '</div>';
  }

  // ---------- comments ----------

  function renderComments(seq) {
    var c = state.comments;
    setHeader('comments', '<button class="btn btn-ghost btn-sm" data-action="reload" title="Обновить"><i data-lucide="refresh-cw"></i> Обновить</button>');
    var html = '<div class="cp-toolbar">' +
      '<div class="cp-tabs" role="tablist">' +
      tab('unanswered', 'Ждут ответа', state.counts.unanswered, 'warn') +
      tab('answered', 'Отвеченные', state.counts.answered) +
      tab('all', 'Все', state.counts.all) +
      '</div>' +
      '<div class="cp-filters">' +
      '<label class="cp-search"><i data-lucide="search"></i><input class="input" id="cSearch" type="search" placeholder="Текст, имя или ID…  ( / )" value="' + esc(c.q) + '"></label>' +
      '<select class="select cp-select" id="cSource"><option value="all">Все площадки</option><option value="max">MAX</option><option value="telegram">Telegram</option><option value="vk">ВКонтакте</option></select>' +
      '<select class="select cp-select" id="cOrder"><option value="new">Сначала новые</option><option value="old">Сначала старые</option></select>' +
      '</div></div><div id="newBannerSlot"></div><div id="commentList">' + loadingHtml() + '</div>';
    var main = setContent(html);
    qs('#cSource', main).value = c.source;
    qs('#cOrder', main).value = c.order;
    qsa('[data-status]', main).forEach(function (b) {
      b.onclick = function () { c.status = b.getAttribute('data-status'); renderComments(++state.renderSeq); };
    });
    qs('#cSearch', main).addEventListener('input', debounce(function (e) { c.q = e.target.value.trim(); loadComments(true, ++state.renderSeq); }, 300));
    qs('#cSource', main).onchange = function (e) { c.source = e.target.value; loadComments(true, ++state.renderSeq); };
    qs('#cOrder', main).onchange = function (e) { c.order = e.target.value; loadComments(true, ++state.renderSeq); };
    loadComments(true, seq);
  }

  function tab(id, label, n, tone) {
    var active = state.comments.status === id;
    return '<button class="cp-tab' + (active ? ' active' : '') + '" data-status="' + id + '">' + esc(label) + '<span class="cp-tab-count' + (tone && n ? ' ' + tone : '') + '">' + fmtNum(n || 0) + '</span></button>';
  }

  function loadComments(reset, seq) {
    var c = state.comments;
    if (reset) { c.offset = 0; c.items = []; }
    var params = new URLSearchParams({ status: c.status, source: c.source, order: c.order, q: c.q, offset: String(c.offset), limit: '30' });
    return api(chPath('/comments?' + params.toString())).then(function (d) {
      if (seq !== undefined && seq !== state.renderSeq) return;
      c.total = d.total;
      c.items = c.items.concat(d.comments);
      c.offset = c.items.length;
      if (!c.q && c.source === 'all') {
        state.counts = d.counts;
        qsa('[data-status]').forEach(function (b) {
          var id = b.getAttribute('data-status');
          var el = qs('.cp-tab-count', b);
          if (el) { el.textContent = fmtNum(d.counts[id] || 0); el.classList.toggle('warn', id === 'unanswered' && d.counts.unanswered > 0); }
        });
        renderNav();
        setHeaderTitleOnly();
      }
      d.comments.forEach(function (x) { state.byId[x.comment_id] = x; });
      paintCommentList();
    }).catch(function (e) {
      var list = qs('#commentList');
      if (list) list.innerHTML = errorHtml(e);
      icons(list);
    });
  }

  function paintCommentList() {
    var list = qs('#commentList');
    if (!list) return;
    var c = state.comments;
    if (!c.items.length) {
      list.innerHTML = c.status === 'unanswered' && !c.q
        ? '<div class="empty-state cp-empty-ok"><i data-lucide="party-popper"></i><h3>Все комментарии отвечены</h3><p>Новые комментарии появятся здесь. Бот также пришлёт уведомление в MAX.</p></div>'
        : '<div class="empty-state"><i data-lucide="inbox"></i><h3>Ничего не найдено</h3><p>Попробуйте изменить фильтры или поиск.</p></div>';
      icons(list);
      return;
    }
    list.innerHTML = '<div class="cp-comments">' + c.items.map(function (x) { return commentCard(x, { showPost: true }); }).join('') + '</div>' +
      (c.items.length < c.total
        ? '<div class="cp-more"><button class="btn btn-ghost" data-action="more-comments">Показать ещё · осталось ' + fmtNum(c.total - c.items.length) + '</button></div>'
        : '<p class="muted text-sm cp-center">Показаны все ' + fmtNum(c.total) + '</p>');
    icons(list);
  }

  function commentCard(c, opts) {
    opts = opts || {};
    var waiting = !c.answered && !c.posted_as_channel;
    var html = '<article class="cp-comment' + (waiting ? ' is-waiting' : '') + '" data-comment="' + esc(c.comment_id) + '">';
    if (opts.showPost && c.post) {
      html += '<div class="cp-post">' +
        (c.post.photo_url ? '<img src="' + esc(c.post.photo_url) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '') +
        '<span class="cp-post-text">' + esc(c.post.text || 'Пост без текста') + '</span>' +
        (c.post.url ? '<a class="cp-post-link" href="' + esc(c.post.url) + '" target="_blank" rel="noopener" title="Открыть пост в MAX"><i data-lucide="external-link"></i></a>' : '') +
        '</div>';
    }
    html += '<div class="cp-comment-body">' +
      (c.posted_as_channel ? avatar(c.username, c.avatar_url) : '<button class="cp-av-btn" data-action="user-open" data-user="' + c.user_id + '" title="Карточка пользователя">' + avatar(c.username, c.avatar_url) + '</button>') +
      '<div class="cp-comment-main"><div class="cp-comment-head">' +
      (c.posted_as_channel ? '<span class="cp-comment-author">' + esc(c.username) + '</span><span class="cp-pill">от канала</span>' : '<button class="cp-comment-author" data-action="user-open" data-user="' + c.user_id + '">' + esc(c.username) + '</button>') +
      sourceBadge(c.source) +
      (c.user_banned ? '<span class="cp-pill cp-pill--danger">ограничен</span>' : '') +
      (waiting ? '<span class="cp-pill cp-pill--warn">ждёт ответа</span>' : '') +
      '<time title="' + esc(fmtDateTime(c.timestamp)) + '">' + esc(timeAgo(c.timestamp)) + '</time>' +
      '</div>' +
      (c.text ? '<div class="cp-comment-text">' + esc(c.text) + '</div>' : '') +
      (c.photo_urls.length ? '<div class="cp-photos">' + c.photo_urls.map(function (u) { return '<a href="' + esc(u) + '" target="_blank" rel="noopener"><img src="' + esc(u) + '" alt="" loading="lazy"></a>'; }).join('') + '</div>' : '');
    if (c.replies.length) {
      html += '<div class="cp-replies">' + c.replies.map(function (r, i) {
        var last = i === c.replies.length - 1;
        return '<div class="cp-reply"><div class="cp-reply-head"><i data-lucide="corner-down-right"></i><b>' + esc(r.from_telegram ? 'Ответ в Telegram' : 'Канал') + '</b>' +
          (r.admin_name ? '<span class="muted">· ' + esc(r.admin_name) + '</span>' : '') + '<time title="' + esc(fmtDateTime(r.timestamp)) + '">' + esc(timeAgo(r.timestamp)) + '</time>' +
          (last && !r.from_telegram ? '<span class="cp-reply-actions"><button class="cp-link" data-action="reply-edit">изменить</button><button class="cp-link danger" data-action="reply-delete">удалить</button></span>' : '') +
          '</div><div class="cp-reply-text">' + esc(r.text) + '</div></div>';
      }).join('') + '</div>';
    } else if (c.answered_in_telegram) {
      html += '<div class="cp-replies"><div class="cp-reply"><div class="cp-reply-head"><i data-lucide="corner-down-right"></i><b>Отвечено в Telegram</b></div></div></div>';
    }
    html += '<div class="cp-comment-actions">' +
      (c.post && c.post.comments_closed
        ? '<span class="muted text-sm"><i data-lucide="lock"></i> Обсуждение ведётся в Telegram</span>'
        : '<button class="btn ' + (waiting ? 'btn-primary' : 'btn-ghost') + ' btn-sm" data-action="reply-open"><i data-lucide="reply"></i>' + (c.replies.length ? 'Ответить ещё' : 'Ответить') + '</button>') +
      (c.posted_as_channel ? '' : '<button class="btn btn-ghost btn-sm" data-action="user-ban" data-user="' + c.user_id + '" data-banned="' + (c.user_banned ? '1' : '0') + '"><i data-lucide="' + (c.user_banned ? 'user-check' : 'user-x') + '"></i>' + (c.user_banned ? 'Снять ограничение' : 'Ограничить') + '</button>') +
      '<button class="btn btn-ghost btn-sm cp-danger-ghost" data-action="comment-delete" title="Удалить комментарий"><i data-lucide="trash-2"></i></button>' +
      '</div><div class="cp-composer-slot"></div></div></div></article>';
    return html;
  }

  function openComposer(card, mode) {
    var id = card.getAttribute('data-comment');
    var c = state.byId[id];
    var slot = qs('.cp-composer-slot', card);
    if (slot.innerHTML) { qs('textarea', slot).focus(); return; }
    var initial = mode === 'edit' && c.replies.length ? c.replies[c.replies.length - 1].text : '';
    var tpls = templates();
    slot.innerHTML = '<div class="cp-composer" data-mode="' + (mode || 'new') + '">' +
      '<textarea class="textarea" maxlength="4000" placeholder="Ответ от имени канала…  Ctrl+Enter — отправить, Esc — отмена">' + esc(initial) + '</textarea>' +
      (mode === 'edit' ? '' : '<div class="cp-tpls">' + tpls.map(function (t, i) {
        return '<span class="cp-tpl"><button type="button" data-action="tpl-insert" data-i="' + i + '">' + esc(t.length > 42 ? t.slice(0, 40) + '…' : t) + '</button><button type="button" class="cp-tpl-x" data-action="tpl-remove" data-i="' + i + '" title="Удалить шаблон">×</button></span>';
      }).join('') + '<button type="button" class="cp-tpl-add" data-action="tpl-add" title="Сохранить текст как шаблон"><i data-lucide="bookmark-plus"></i>шаблон</button></div>') +
      '<div class="cp-composer-foot"><span class="muted text-sm">' + (mode === 'edit' ? 'Изменится текст последнего ответа' : 'Автор получит уведомление, ответ продублируется в Telegram') + '</span>' +
      '<span class="cp-composer-btns"><button class="btn btn-ghost btn-sm" data-action="reply-cancel">Отмена</button><button class="btn btn-primary btn-sm" data-action="reply-send"><i data-lucide="send"></i>' + (mode === 'edit' ? 'Сохранить' : 'Отправить') + '</button></span></div></div>';
    icons(slot);
    var ta = qs('textarea', slot);
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
    ta.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); sendReply(card); }
      if (e.key === 'Escape') { e.stopPropagation(); slot.innerHTML = ''; }
    });
  }

  function replaceCard(updated) {
    state.byId[updated.comment_id] = updated;
    var idx = state.comments.items.findIndex(function (x) { return x.comment_id === updated.comment_id; });
    if (idx >= 0) state.comments.items[idx] = updated;
    qsa('[data-comment="' + CSS.escape(updated.comment_id) + '"]').forEach(function (card) {
      var showPost = !!qs('.cp-post', card);
      var tmp = document.createElement('div');
      tmp.innerHTML = commentCard(updated, { showPost: showPost });
      var fresh = tmp.firstChild;
      card.replaceWith(fresh);
      icons(fresh);
    });
  }

  function removeFromList(commentId, animateCls) {
    var items = state.comments.items;
    var idx = items.findIndex(function (x) { return x.comment_id === commentId; });
    if (idx >= 0) { items.splice(idx, 1); state.comments.total = Math.max(0, state.comments.total - 1); state.comments.offset = items.length; }
    qsa('[data-comment="' + CSS.escape(commentId) + '"]').forEach(function (card) {
      if (card.closest('#modalRoot')) return;
      card.classList.add(animateCls || 'is-leaving');
      setTimeout(function () { card.remove(); if (!state.comments.items.length) paintCommentList(); }, 260);
    });
  }

  function sendReply(card) {
    var id = card.getAttribute('data-comment');
    var composer = qs('.cp-composer', card);
    var ta = qs('textarea', composer);
    var text = ta.value.trim();
    if (!text) { ta.focus(); return; }
    var mode = composer.getAttribute('data-mode');
    var btn = qs('[data-action="reply-send"]', composer);
    busy(btn, true);
    var wasWaiting = !state.byId[id].answered;
    api(chPath('/comments/' + encodeURIComponent(id) + '/reply'), { method: mode === 'edit' ? 'PATCH' : 'POST', body: { text: text } })
      .then(function (d) {
        toast(mode === 'edit' ? 'Ответ изменён' : 'Ответ отправлен');
        if (wasWaiting) {
          state.counts.unanswered = Math.max(0, state.counts.unanswered - 1);
          state.counts.answered += 1;
          updateCountsUi();
        }
        if (wasWaiting && state.comments.status === 'unanswered' && !card.closest('#modalRoot')) {
          state.byId[id] = d.comment;
          removeFromList(id, 'is-done');
          qsa('#modalRoot [data-comment="' + CSS.escape(id) + '"]').forEach(function () { replaceCard(d.comment); });
        } else {
          replaceCard(d.comment);
        }
      })
      .catch(function (e) { toast(e.message, 'error'); busy(btn, false); });
  }

  function updateCountsUi() {
    renderNav();
    setHeaderTitleOnly();
    qsa('[data-status]').forEach(function (b) {
      var id = b.getAttribute('data-status');
      var el = qs('.cp-tab-count', b);
      if (el) { el.textContent = fmtNum(state.counts[id] || 0); el.classList.toggle('warn', id === 'unanswered' && state.counts.unanswered > 0); }
    });
    var ch = currentChannel();
    if (ch) ch.unanswered = state.counts.unanswered;
  }

  // ---------- users ----------

  var USER_FILTERS = [
    ['all', 'Все'], ['waiting', 'Ждут ответа'], ['commenters', 'Комментировали'], ['subscribers', 'Подписчики канала'],
    ['bot', 'Подписаны на бота'], ['admins', 'Администраторы'], ['banned', 'Ограничены'],
  ];

  function renderUsers(seq) {
    var u = state.users;
    setHeader('users', '<button class="btn btn-ghost btn-sm" data-action="sync-users"><i data-lucide="refresh-ccw"></i> Обновить из MAX</button>');
    var html = '<div class="cp-toolbar cp-toolbar--users">' +
      '<div class="cp-chips" id="uChips"></div>' +
      '<div class="cp-filters"><label class="cp-search"><i data-lucide="search"></i><input class="input" id="uSearch" type="search" placeholder="Имя, @username, телефон или ID…  ( / )" value="' + esc(u.q) + '"></label>' +
      '<select class="select cp-select" id="uSort"><option value="activity">По активности</option><option value="comments">По числу комментариев</option><option value="joined">Новые подписчики</option><option value="name">По имени</option></select></div>' +
      '</div><p class="muted text-sm" id="uSyncInfo"></p><div id="userList">' + loadingHtml() + '</div>';
    var main = setContent(html);
    qs('#uSort', main).value = u.sort;
    qs('#uSearch', main).addEventListener('input', debounce(function (e) { u.q = e.target.value.trim(); loadUsers(true, ++state.renderSeq); }, 300));
    qs('#uSort', main).onchange = function (e) { u.sort = e.target.value; loadUsers(true, ++state.renderSeq); };
    loadUsers(true, seq);
  }

  function paintUserChips() {
    var box = qs('#uChips');
    if (!box) return;
    var counts = state.users.counts || {};
    box.innerHTML = USER_FILTERS.map(function (f) {
      return '<button class="cp-chip' + (state.users.filter === f[0] ? ' active' : '') + (f[0] === 'waiting' && counts.waiting ? ' warn' : '') + '" data-ufilter="' + f[0] + '">' + esc(f[1]) + '<span>' + fmtNum(counts[f[0]] || 0) + '</span></button>';
    }).join('');
    qsa('[data-ufilter]', box).forEach(function (b) {
      b.onclick = function () { state.users.filter = b.getAttribute('data-ufilter'); paintUserChips(); loadUsers(true, ++state.renderSeq); };
    });
  }

  function loadUsers(reset, seq) {
    var u = state.users;
    if (reset) { u.offset = 0; u.items = []; }
    var params = new URLSearchParams({ filter: u.filter, q: u.q, sort: u.sort, offset: String(u.offset), limit: '50' });
    return api(chPath('/users?' + params.toString())).then(function (d) {
      if (seq !== undefined && seq !== state.renderSeq) return;
      u.total = d.total;
      u.counts = d.counts;
      u.items = u.items.concat(d.users);
      u.offset = u.items.length;
      paintUserChips();
      var info = qs('#uSyncInfo');
      if (info) info.textContent = d.members_synced_at ? 'Список подписчиков из MAX обновлён ' + timeAgo(d.members_synced_at.replace(' ', 'T') + (/[zZ+]/.test(d.members_synced_at) ? '' : 'Z')) + '.' : 'Список подписчиков ещё не загружался из MAX — нажмите «Обновить из MAX».';
      paintUserList();
    }).catch(function (e) {
      var list = qs('#userList');
      if (list) { list.innerHTML = errorHtml(e); icons(list); }
    });
  }

  function userBadges(u) {
    var b = '';
    if (u.is_owner) b += '<span class="cp-pill cp-pill--accent">создатель</span>';
    else if (u.is_admin) b += '<span class="cp-pill cp-pill--accent">админ</span>';
    if (u.platform === 'telegram') b += '<span class="cp-src cp-src--tg">Telegram</span>';
    if (u.platform === 'vk') b += '<span class="cp-src cp-src--vk">VK</span>';
    if (u.is_member && !u.is_admin) b += '<span class="cp-pill">подписчик</span>';
    if (u.started_bot) b += '<span class="cp-pill cp-pill--ok" title="Получает ответы на комментарии в личку">бот</span>';
    if (u.banned) b += '<span class="cp-pill cp-pill--danger" title="' + esc(u.ban_reason || '') + '">ограничен</span>';
    return b;
  }

  function paintUserList() {
    var list = qs('#userList');
    if (!list) return;
    var u = state.users;
    if (!u.items.length) {
      list.innerHTML = '<div class="empty-state"><i data-lucide="users"></i><h3>Никого не нашли</h3><p>' + (u.q ? 'Попробуйте другой запрос.' : 'Когда подписчики начнут комментировать, они появятся здесь.') + '</p></div>';
      icons(list);
      return;
    }
    list.innerHTML = '<div class="card-like cp-table-card"><table class="cp-table"><thead><tr><th>Пользователь</th><th>Статус</th><th class="num">Комментарии</th><th>Активность</th><th></th></tr></thead><tbody>' +
      u.items.map(function (x) {
        return '<tr data-user-row="' + x.user_id + '">' +
          '<td data-label="Пользователь"><button class="cp-user-cell" data-action="user-open" data-user="' + x.user_id + '">' + avatar(x.name || ('ID ' + x.user_id), x.avatar_url) +
          '<span><b>' + esc(x.name || 'Без имени') + '</b><small>' + (x.username ? '@' + esc(x.username) + ' · ' : '') + 'ID ' + x.user_id + (x.phone ? ' · ' + esc(x.phone) : '') + '</small></span></button></td>' +
          '<td data-label="Статус"><div class="cp-badges">' + userBadges(x) + '</div></td>' +
          '<td data-label="Комментарии" class="num"><b>' + fmtNum(x.comments) + '</b>' + (x.unanswered ? ' <span class="cp-pill cp-pill--warn">' + x.unanswered + ' ждут</span>' : '') + '</td>' +
          '<td data-label="Активность"><span title="' + esc(fmtDateTime(x.last_comment_at || x.joined_at)) + '">' +
          (x.last_comment_at ? 'писал ' + esc(timeAgo(x.last_comment_at)) : x.joined_at ? 'подписался ' + esc(fmtDate(x.joined_at)) : '—') + '</span></td>' +
          '<td class="cp-row-actions">' +
          (x.platform === 'max' && !x.is_admin ? '<button class="btn btn-ghost btn-sm btn-icon" data-action="user-message" data-user="' + x.user_id + '" title="Написать через бота"><i data-lucide="send"></i></button>' : '') +
          (x.is_admin ? '' : '<button class="btn btn-ghost btn-sm btn-icon' + (x.banned ? ' cp-on' : '') + '" data-action="user-ban" data-user="' + x.user_id + '" data-banned="' + (x.banned ? '1' : '0') + '" title="' + (x.banned ? 'Снять ограничение' : 'Запретить комментировать') + '"><i data-lucide="' + (x.banned ? 'user-check' : 'user-x') + '"></i></button>') +
          '<button class="btn btn-ghost btn-sm btn-icon" data-action="user-open" data-user="' + x.user_id + '" title="Карточка"><i data-lucide="chevron-right"></i></button>' +
          '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      (u.items.length < u.total ? '<div class="cp-more"><button class="btn btn-ghost" data-action="more-users">Показать ещё · осталось ' + fmtNum(u.total - u.items.length) + '</button></div>' : '');
    icons(list);
  }

  function openUser(userId) {
    openModal('<div class="cp-loading"><div class="cp-login-spinner"></div></div>', { wide: true });
    api(chPath('/users/' + userId)).then(function (d) {
      var u = d.user;
      d.comments.forEach(function (x) { state.byId[x.comment_id] = x; });
      var html = '<div class="cp-user-head">' + avatar(u.name || ('ID ' + u.user_id), u.avatar_url, 'lg') +
        '<div class="cp-user-head-main"><h2>' + esc(u.name || 'Без имени') + '</h2><div class="muted text-sm">' + (u.username ? '@' + esc(u.username) + ' · ' : '') + 'ID ' + u.user_id + '</div><div class="cp-badges">' + userBadges(u) + '</div></div>' +
        '<button class="btn btn-ghost btn-sm btn-icon" data-action="modal-close" title="Закрыть"><i data-lucide="x"></i></button></div>' +
        '<div class="cp-user-stats">' +
        '<div><span>Комментарии</span><b>' + fmtNum(u.comments) + '</b></div>' +
        '<div><span>Ждут ответа</span><b class="' + (u.unanswered ? 'warn' : '') + '">' + fmtNum(u.unanswered) + '</b></div>' +
        '<div><span>Подписан</span><b>' + esc(u.joined_at ? fmtDate(u.joined_at) : u.is_member ? 'да' : '—') + '</b></div>' +
        '<div><span>Телефон</span><b>' + (u.phone ? '<a href="tel:' + esc(u.phone) + '">' + esc(u.phone) + '</a>' : '—') + '</b></div>' +
        '</div>' +
        (u.banned && u.ban_reason ? '<div class="cp-alert cp-alert--danger"><i data-lucide="ban"></i><div><strong>Ограничен</strong><span>' + esc(u.ban_reason) + '</span></div></div>' : '') +
        '<div class="cp-user-actions">' +
        (u.platform === 'max' && !u.is_admin ? '<button class="btn btn-primary btn-sm" data-action="user-message" data-user="' + u.user_id + '"><i data-lucide="send"></i>Написать через бота</button>' : '') +
        (u.is_admin ? '' : '<button class="btn ' + (u.banned ? 'btn-ghost' : 'btn-danger') + ' btn-sm" data-action="user-ban" data-user="' + u.user_id + '" data-banned="' + (u.banned ? '1' : '0') + '"><i data-lucide="' + (u.banned ? 'user-check' : 'user-x') + '"></i>' + (u.banned ? 'Снять ограничение' : 'Запретить комментировать') + '</button>') +
        (!u.started_bot && u.platform === 'max' ? '<span class="muted text-sm">Не подписан на бота — ответы в личку не получает.</span>' : '') +
        '</div>' +
        '<h3 class="cp-mt">Комментарии в канале' + (d.comments_total > d.comments.length ? ' · последние ' + d.comments.length + ' из ' + d.comments_total : '') + '</h3>' +
        (d.comments.length ? '<div class="cp-comments cp-comments--modal">' + d.comments.map(function (x) { return commentCard(x, { showPost: true }); }).join('') + '</div>' : '<div class="cp-empty-mini">Пользователь ещё не комментировал</div>');
      var modal = qs('#modalRoot .modal');
      if (modal) { modal.innerHTML = html; icons(modal); }
    }).catch(function (e) {
      var modal = qs('#modalRoot .modal');
      if (modal) { modal.innerHTML = errorHtml(e); icons(modal); }
    });
  }

  function toggleBan(userId, banned) {
    var p = banned
      ? confirmDialog({ title: 'Снять ограничение?', text: 'Пользователь снова сможет комментировать посты канала.', ok: 'Снять' })
      : confirmDialog({ title: 'Запретить комментировать?', text: 'Пользователь не сможет оставлять комментарии к постам этого канала через мини-приложение. Остальные каналы это не затронет.', input: 'Причина (видна только администраторам)', ok: 'Ограничить', danger: true });
    return p.then(function (r) {
      if (!r) return;
      return api(chPath('/users/' + userId + '/ban'), { method: 'POST', body: { banned: !banned, reason: r.value } }).then(function () {
        toast(banned ? 'Ограничение снято' : 'Пользователь ограничен');
        state.comments.items.forEach(function (c) { if (c.user_id === userId) c.user_banned = !banned; });
        if (state.route === 'users') loadUsers(true, ++state.renderSeq);
        if (state.route === 'comments') paintCommentList();
        if (state.route === 'settings') renderSettings(++state.renderSeq);
      });
    }).catch(function (e) { toast(e.message, 'error'); });
  }

  function messageUser(userId) {
    return confirmDialog({ title: 'Сообщение через бота', text: 'Бот отправит сообщение в личку от имени администратора канала.', input: 'Текст сообщения…', required: true, maxlength: 2000, ok: 'Отправить' })
      .then(function (r) {
        if (!r) return;
        return api(chPath('/users/' + userId + '/message'), { method: 'POST', body: { text: r.value } }).then(function () { toast('Сообщение отправлено'); });
      }).catch(function (e) { toast(e.message, 'error'); });
  }

  // ---------- admins ----------

  function renderAdmins(seq) {
    setHeader('admins', '<button class="btn btn-ghost btn-sm" data-action="reload" title="Обновить"><i data-lucide="refresh-cw"></i></button>');
    setContent(loadingHtml());
    api(chPath('/admins')).then(function (d) {
      if (seq !== state.renderSeq) return;
      var v = d.viewer;
      var html = '';
      if (d.invite_url) {
        html += '<section class="card-like cp-card cp-invite"><div class="cp-invite-icon"><i data-lucide="user-plus"></i></div><div class="cp-invite-main"><h3>Пригласить администратора</h3>' +
          '<p class="muted text-sm">1. Назначьте человека администратором канала в MAX. 2. Отправьте ему ссылку — он подключит бота и начнёт получать уведомления о комментариях.</p>' +
          '<div class="cp-copy"><input class="input" readonly value="' + esc(d.invite_url) + '"><button class="btn btn-primary btn-sm" data-action="copy" data-text="' + esc(d.invite_url) + '"><i data-lucide="copy"></i>Копировать</button></div>' +
          (d.invite_url_telegram ? '<div class="cp-copy"><input class="input" readonly value="' + esc(d.invite_url_telegram) + '"><button class="btn btn-ghost btn-sm" data-action="copy" data-text="' + esc(d.invite_url_telegram) + '"><i data-lucide="copy"></i>Для Telegram</button></div>' : '') +
          '</div></section>';
      }
      if (!v.owner) {
        html += '<div class="cp-alert"><i data-lucide="info"></i><div><strong>Права и отключение администраторов меняет создатель канала</strong><span>' + (v.can_manage_admins ? 'Вы можете приглашать новых администраторов.' : 'Попросите создателя канала выдать вам право управлять администраторами.') + '</span></div></div>';
      }
      html += '<section class="card-like cp-card"><div class="cp-card-head"><h3>Администраторы · ' + d.admins.length + '</h3></div><div class="cp-admins">' +
        d.admins.map(function (a) {
          var canToggle = v.owner && !a.is_owner && a.platform === 'max' && !a.disabled;
          return '<div class="cp-admin' + (a.disabled ? ' is-disabled' : '') + '">' + avatar(a.name, a.avatar_url, 'md') +
            '<div class="cp-admin-main"><div class="cp-admin-name">' + esc(a.name) + (a.is_self ? ' <span class="muted">(вы)</span>' : '') + '</div>' +
            '<div class="cp-badges">' +
            (a.is_owner ? '<span class="cp-pill cp-pill--accent">создатель</span>' : '') +
            (a.platform === 'telegram' ? '<span class="cp-src cp-src--tg">Telegram</span>' : '<span class="cp-src cp-src--max">MAX</span>') +
            (a.disabled ? '<span class="cp-pill cp-pill--danger">отключён от бота</span>' : a.notify_linked ? '<span class="cp-pill cp-pill--ok">получает уведомления</span>' : '<span class="cp-pill" title="Не подключил бота по ссылке-приглашению">без уведомлений</span>') +
            (!a.is_owner && a.can_manage_admins ? '<span class="cp-pill">управляет админами</span>' : '') +
            '</div></div><div class="cp-admin-ctrl">' +
            (canToggle ? '<label class="cp-switch-label" title="Может приглашать администраторов и видеть их список"><span>Управляет админами</span><button type="button" class="switch' + (a.can_manage_admins ? ' on' : '') + '" data-action="admin-perm" data-user="' + a.user_id + '" data-on="' + (a.can_manage_admins ? '1' : '0') + '" aria-pressed="' + (a.can_manage_admins ? 'true' : 'false') + '"></button></label>' : '') +
            (v.owner && !a.is_owner && !a.is_self
              ? (a.disabled
                ? '<button class="btn btn-ghost btn-sm" data-action="admin-enable" data-user="' + a.user_id + '"><i data-lucide="rotate-ccw"></i>Вернуть</button>'
                : '<button class="btn btn-ghost btn-sm cp-danger-ghost" data-action="admin-disable" data-user="' + a.user_id + '" data-platform="' + a.platform + '" data-name="' + esc(a.name) + '"><i data-lucide="user-minus"></i>Отключить</button>')
              : '') +
            '</div></div>';
        }).join('') + '</div></section>' +
        '<p class="muted text-sm">Список администраторов берётся из MAX. Чтобы добавить или снять администратора в самом канале, используйте настройки канала в MAX — здесь управляются права в боте и уведомления.</p>';
      setContent(html);
    }).catch(function (e) { if (seq === state.renderSeq) setContent(errorHtml(e)); });
  }

  // ---------- settings ----------

  function renderSettings(seq) {
    setHeader('settings', '');
    setContent(loadingHtml());
    api(chPath('/settings')).then(function (s) {
      if (seq !== state.renderSeq) return;
      var html = '<div class="cp-grid-2">' +
        '<section class="card-like cp-card"><h3>Связь с менеджером</h3><p class="muted text-sm">Кнопка «Написать менеджеру» в мини-приложении. Полная ссылка на профиль или чат менеджера (https://…). Пустое поле — кнопка скрыта.</p>' +
        '<div class="cp-copy"><input class="input" id="sManager" type="url" placeholder="https://max.ru/…" value="' + esc(s.manager_url || '') + '"><button class="btn btn-primary btn-sm" data-action="save-manager">Сохранить</button></div></section>' +
        '<section class="card-like cp-card"><h3>Антиспам</h3>' +
        '<div class="toggle-row"><div><div class="toggle-label">Блокировать ссылки</div><div class="toggle-hint">Комментарии со ссылками не публикуются</div></div><button class="switch' + (s.block_links ? ' on' : '') + '" data-action="save-toggle" data-key="block_links"></button></div>' +
        '<div class="toggle-row"><div><div class="toggle-label">Антифлуд</div><div class="toggle-hint">Ограничивает слишком частые комментарии одного человека</div></div><button class="switch' + (s.flood_protection ? ' on' : '') + '" data-action="save-toggle" data-key="flood_protection"></button></div>' +
        '</section>' +
        '<section class="card-like cp-card cp-span-2"><h3>Стоп-слова</h3><p class="muted text-sm">Комментарии с этими словами блокируются. Через запятую или с новой строки.</p>' +
        '<textarea class="textarea" id="sStop" rows="4" placeholder="казино, ставки, …">' + esc((s.stopwords || []).join(', ')) + '</textarea>' +
        '<div class="cp-right"><button class="btn btn-primary btn-sm" data-action="save-stopwords">Сохранить стоп-слова</button></div></section>' +
        '<section class="card-like cp-card cp-span-2"><h3>Ограниченные пользователи · ' + s.bans.length + '</h3>' +
        (s.bans.length
          ? '<div class="cp-list">' + s.bans.map(function (b) {
            return '<div class="cp-list-row cp-list-row--static">' + avatar(b.name || ('ID ' + b.user_id)) + '<span class="cp-list-main"><button class="cp-link cp-link--title" data-action="user-open" data-user="' + b.user_id + '">' + esc(b.name || ('ID ' + b.user_id)) + '</button><span class="cp-list-meta">с ' + esc(fmtDate(b.created_at.replace(' ', 'T') + 'Z')) + (b.reason ? ' · ' + esc(b.reason) : '') + '</span></span><button class="btn btn-ghost btn-sm" data-action="user-ban" data-user="' + b.user_id + '" data-banned="1">Снять</button></div>';
          }).join('') + '</div>'
          : '<div class="cp-empty-mini">Никто не ограничен. Ограничить можно из карточки пользователя или комментария.</div>') +
        '</section>' +
        '<section class="card-like cp-card cp-span-2"><h3>Вход в кабинет</h3><p class="muted text-sm">Ссылку для входа присылает бот по команде /panel в MAX. Сессия действует 7 дней на этом устройстве.</p><button class="btn btn-ghost btn-sm" data-action="logout"><i data-lucide="log-out"></i>Выйти на этом устройстве</button></section>' +
        '</div>';
      setContent(html);
    }).catch(function (e) { if (seq === state.renderSeq) setContent(errorHtml(e)); });
  }

  /** Resolves with the saved settings, or null after showing the error. */
  function saveSettings(patch, msg) {
    return api(chPath('/settings'), { method: 'POST', body: patch }).then(function (r) { toast(msg || 'Сохранено'); return r; })
      .catch(function (e) { toast(e.message, 'error'); return null; });
  }

  // ---------- actions ----------

  function onAction(e) {
    var el = e.target.closest('[data-action],[data-goto]');
    if (!el) return;
    if (el.hasAttribute('data-goto')) {
      if (el.getAttribute('data-order') === 'old') { state.comments.order = 'old'; state.comments.status = 'unanswered'; }
      navigate(el.getAttribute('data-goto'));
      return;
    }
    var action = el.getAttribute('data-action');
    var card = el.closest('[data-comment]');
    var userId = Number(el.getAttribute('data-user')) || null;
    switch (action) {
      case 'reload': renderRoute(); break;
      case 'modal-close': closeModal(); break;
      case 'more-comments': busy(el, true); loadComments(false); break;
      case 'more-users': busy(el, true); loadUsers(false); break;
      case 'reply-open': openComposer(card, 'new'); break;
      case 'reply-edit': openComposer(card, 'edit'); break;
      case 'reply-cancel': qs('.cp-composer-slot', card).innerHTML = ''; break;
      case 'reply-send': sendReply(card); break;
      case 'tpl-insert': {
        var ta = qs('textarea', card);
        var t = templates()[Number(el.getAttribute('data-i'))] || '';
        ta.value = ta.value.trim() ? ta.value.trim() + ' ' + t : t;
        ta.focus();
        break;
      }
      case 'tpl-add': {
        var text = qs('textarea', card).value.trim();
        if (!text) { toast('Сначала напишите текст ответа', 'info'); break; }
        var list = templates();
        if (list.indexOf(text) < 0) { list.push(text); saveTemplates(list); }
        qs('.cp-composer-slot', card).innerHTML = '';
        openComposer(card, 'new');
        qs('textarea', card).value = text;
        toast('Шаблон сохранён');
        break;
      }
      case 'tpl-remove': {
        var l = templates();
        l.splice(Number(el.getAttribute('data-i')), 1);
        saveTemplates(l);
        var keep = qs('textarea', card).value;
        qs('.cp-composer-slot', card).innerHTML = '';
        openComposer(card, 'new');
        qs('textarea', card).value = keep;
        break;
      }
      case 'reply-delete': {
        var cid = card.getAttribute('data-comment');
        confirmDialog({ title: 'Удалить ответ?', text: 'Последний ответ канала будет удалён.', ok: 'Удалить', danger: true }).then(function (r) {
          if (!r) return;
          api(chPath('/comments/' + encodeURIComponent(cid) + '/reply/delete'), { method: 'POST' }).then(function (d) {
            toast('Ответ удалён');
            if (!d.comment.answered) { state.counts.unanswered += 1; state.counts.answered = Math.max(0, state.counts.answered - 1); updateCountsUi(); }
            replaceCard(d.comment);
          }).catch(function (err) { toast(err.message, 'error'); });
        });
        break;
      }
      case 'comment-delete': {
        var id = card.getAttribute('data-comment');
        var c = state.byId[id];
        confirmDialog({ title: 'Удалить комментарий?', text: 'Комментарий исчезнет из MAX и из Telegram-обсуждения. Это действие нельзя отменить.', ok: 'Удалить', danger: true }).then(function (r) {
          if (!r) return;
          api(chPath('/comments/' + encodeURIComponent(id) + '/delete'), { method: 'POST' }).then(function () {
            toast('Комментарий удалён');
            state.counts.all = Math.max(0, state.counts.all - 1);
            if (c && !c.posted_as_channel) {
              if (c.answered) state.counts.answered = Math.max(0, state.counts.answered - 1);
              else state.counts.unanswered = Math.max(0, state.counts.unanswered - 1);
            }
            updateCountsUi();
            removeFromList(id);
            qsa('#modalRoot [data-comment="' + CSS.escape(id) + '"]').forEach(function (n) { n.remove(); });
          }).catch(function (err) { toast(err.message, 'error'); });
        });
        break;
      }
      case 'user-open': if (userId) openUser(userId); break;
      case 'user-ban': if (userId) toggleBan(userId, el.getAttribute('data-banned') === '1').then(function () { if (qs('#modalRoot .cp-user-head')) openUser(userId); }); break;
      case 'user-message': if (userId) messageUser(userId); break;
      case 'sync-users':
        busy(el, true);
        api(chPath('/users/sync'), { method: 'POST' }).then(function (r) {
          toast(r.running ? 'Обновление уже идёт' : 'Загружено подписчиков: ' + fmtNum(r.members_total));
          busy(el, false);
          loadUsers(true, ++state.renderSeq);
        }).catch(function (err) { toast(err.message, 'error'); busy(el, false); });
        break;
      case 'copy': copyText(el.getAttribute('data-text')); break;
      case 'admin-perm': {
        var on = el.getAttribute('data-on') === '1';
        el.disabled = true;
        api(chPath('/admins/' + userId + '/permissions'), { method: 'POST', body: { can_manage_admins: !on } }).then(function () {
          toast(!on ? 'Право управлять администраторами выдано' : 'Право отозвано');
          renderAdmins(++state.renderSeq);
        }).catch(function (err) { toast(err.message, 'error'); el.disabled = false; });
        break;
      }
      case 'admin-disable':
        confirmDialog({
          title: 'Отключить ' + (el.getAttribute('data-name') || 'администратора') + '?',
          text: el.getAttribute('data-platform') === 'telegram'
            ? 'Он перестанет получать уведомления о комментариях этого канала в Telegram.'
            : 'Бот перестанет присылать ему уведомления и он потеряет доступ к ответам через бота и кабинет. Права администратора в самом канале MAX не меняются.',
          ok: 'Отключить', danger: true,
        }).then(function (r) {
          if (!r) return;
          api(chPath('/admins/' + userId + '/disable'), { method: 'POST', body: { platform: el.getAttribute('data-platform') } })
            .then(function () { toast('Администратор отключён'); renderAdmins(++state.renderSeq); })
            .catch(function (err) { toast(err.message, 'error'); });
        });
        break;
      case 'admin-enable':
        api(chPath('/admins/' + userId + '/enable'), { method: 'POST' })
          .then(function () { toast('Доступ возвращён'); renderAdmins(++state.renderSeq); })
          .catch(function (err) { toast(err.message, 'error'); });
        break;
      case 'save-manager':
        busy(el, true);
        saveSettings({ manager_url: qs('#sManager').value.trim() || null }, 'Ссылка сохранена').finally(function () { busy(el, false); });
        break;
      case 'save-toggle': {
        var key = el.getAttribute('data-key');
        var next = !el.classList.contains('on');
        el.classList.toggle('on', next);
        var patch = {}; patch[key] = next;
        saveSettings(patch).then(function (r) { if (!r) el.classList.toggle('on', !next); });
        break;
      }
      case 'save-stopwords': {
        var words = qs('#sStop').value.split(/[,\n]/).map(function (w) { return w.trim(); }).filter(Boolean);
        busy(el, true);
        saveSettings({ stopwords: words }, 'Стоп-слова сохранены').then(function (r) {
          if (r) qs('#sStop').value = (r.stopwords || []).join(', ');
        }).finally(function () { busy(el, false); });
        break;
      }
      case 'logout': logout(); break;
    }
  }

  function logout() {
    api('/logout', { method: 'POST' }).catch(function () {}).then(function () { location.replace('/admin/channel/login'); });
  }

  // ---------- boot ----------

  function renderNoChannels() {
    qs('#channelSwitch').innerHTML = '';
    qs('#sidebarNav').innerHTML = '';
    qs('#pageTitle').textContent = 'Нет доступных каналов';
    setContent('<div class="empty-state"><i data-lucide="radio-tower"></i><h3>Вы пока не администратор подключённых каналов</h3><p>Добавьте бота @' + esc(state.me.bot_nickname) + ' администратором в свой канал MAX, затем обновите страницу.</p><button class="btn btn-ghost mt-md" onclick="location.reload()"><i data-lucide="refresh-cw"></i>Обновить</button></div>');
  }

  function boot() {
    document.addEventListener('click', onAction);
    qs('#logoutBtn').onclick = logout;
    qs('#sidebarToggle').onclick = function () { qs('#sidebar').classList.add('open'); qs('#sidebarOverlay').classList.add('visible'); };
    qs('#sidebarOverlay').onclick = closeSidebar;
    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '') && !qs('#modalRoot .modal')) {
        var s = qs('#cSearch') || qs('#uSearch');
        if (s) { e.preventDefault(); s.focus(); }
      }
    });
    icons();
    api('/me').then(function (me) {
      state.me = me;
      state.channels = me.channels;
      renderMe();
      if (!me.channels.length) { renderNoChannels(); return; }
      window.addEventListener('hashchange', onHashChange);
      onHashChange();
      setInterval(function () { if (!document.hidden) refreshCounts(); }, 60000);
      document.addEventListener('visibilitychange', function () { if (!document.hidden) refreshCounts(); });
    }).catch(function (e) {
      setContent(errorHtml(e));
    });
  }

  boot();
})();
