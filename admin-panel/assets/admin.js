(function () {
  'use strict';

  var API_BASE = '/api/admin';
  var API_CHANNEL_IMPORT = '/api/channel-import';
  var API_INTEGRATIONS = '/api/integrations';
  var API_FLOWS = '/api/flows';
  var API_INT_ANALYTICS = '/api/integrations-analytics';
  var integrationsTab = 'connections';
  var integrationsCache = [];
  var flowsCache = [];
  var intMaxMeta = null;
  var tgLinkedChatsCache = [];
  var maxLinkedChatsCache = [];
  var maxChannelsRefreshedAt = null;
  var currentRoute = '';
  var dashRefreshTimer = null;
  var dashLoadSeq = 0;
  var logsRefreshTimer = null;
  var dashPeriodDays = 7;
  var channelsCache = [];
  var channelsCacheLight = false;
  var channelsLoadSeq = 0;
  var channelsMetaRetryTimer = null;
  var channelDetailMetaRetryFor = null;
  var selectedChannelId = null;
  var channelDetailTab = 'stats';
  var channelSettingsEditing = false;
  var channelAntispamEditing = false;
  var commentsChatId = null;
  var commentsQuery = '';
  var commentsStatusFilter = '';
  var usersCache = [];
  var selectedUserId = null;
  var userDetailCache = {};
  var usersFilterQuery = '';
  var usersFilterStatus = 'all';
  var usersFilterStarted = 'all';
  var usersFilterChannel = 'all';
  var channelImportPollTimer = null;
  var channelImportJobId = null;
  var chainsPlatformTab = 'tg';
  var chainsListFilter = 'all';
  var chainsListSearch = '';
  var chainsWizardCollapsed = false;
  var vkPageTgChainsCache = [];
  var antispamTab = 'overview';
  var antispamLogCache = [];
  var sidebarRendered = false;
  var routeAbort = null;
  var DEFAULT_FETCH_TIMEOUT_MS = 12000;

  var NAV = [
    {
      group: 'Обзор',
      items: [{ id: 'dashboard', label: 'Дашборд', icon: 'layout-dashboard' }],
    },
    {
      group: 'Контент',
      items: [
        { id: 'channels', label: 'Каналы', icon: 'radio' },
        { id: 'comments', label: 'Комментарии', icon: 'message-square' },
        { id: 'autoposts', label: 'Автопостинг', icon: 'calendar-clock' },
      ],
    },
    {
      group: 'Мосты',
      items: [
        { id: 'tgchains', label: 'Цепочки', icon: 'link-2' },
        { id: 'integrations', label: 'Интеграции', icon: 'plug' },
        { id: 'channelimport', label: 'Импорт архива', icon: 'upload-cloud' },
      ],
    },
    {
      group: 'Модерация',
      items: [
        { id: 'antispam', label: 'Антиспам', icon: 'shield' },
        { id: 'users', label: 'Пользователи', icon: 'users' },
      ],
    },
    {
      group: 'Система',
      items: [
        { id: 'logs', label: 'Логи', icon: 'terminal' },
        { id: 'ailog', label: 'ИИ-анализ', icon: 'sparkles' },
        { id: 'backup', label: 'Резервная копия', icon: 'hard-drive' },
        { id: 'settings', label: 'Настройки', icon: 'settings' },
      ],
    },
  ];

  var PAGE_META = {
    dashboard: {
      title: 'Дашборд',
      group: 'Обзор',
      desc: 'Сводка по MAX и Telegram: каналы, комментарии, активность и эффективность.',
    },
    channels: {
      title: 'Каналы',
      group: 'Контент',
      desc: 'Подключённые MAX-каналы, статистика, настройки комментариев и антиспам.',
    },
    comments: {
      title: 'Комментарии',
      group: 'Контент',
      desc: 'Отвечайте подписчикам, ищите и модерируйте комментарии по каналам.',
    },
    autoposts: {
      title: 'Автопостинг',
      group: 'Контент',
      desc: 'Планировщик публикаций в Telegram-каналы: расписание, серии, статистика и шаблоны.',
    },
    tgchains: {
      title: 'Цепочки',
      group: 'Мосты',
      desc: 'Пересылка Telegram → MAX и Telegram → VK (текст и фото как в TG), синхронизация комментариев.',
    },
    channelimport: {
      title: 'Импорт архива',
      group: 'Мосты',
      desc: 'Перенос истории канала из Telegram в MAX через MTProto.',
    },
    integrations: {
      title: 'Интеграции',
      group: 'Мосты',
      desc: 'Токены платформ, списки каналов и простые потоки пересылки.',
    },
    antispam: {
      title: 'Антиспам',
      group: 'Модерация',
      desc: 'Глобальные стоп-слова, правила фильтрации и журнал блокировок.',
    },
    users: {
      title: 'Пользователи',
      group: 'Модерация',
      desc: 'Список пользователей, ограничения, уведомления и история комментариев.',
    },
    logs: {
      title: 'Логи',
      group: 'Система',
      desc: 'Журнал работы бота, статистика БД и ИИ-анализ проблем.',
    },
    ailog: {
      title: 'ИИ-анализ',
      group: 'Система',
      desc: 'Отчёты о проблемах бота простым языком. Настройка оператора — в разделе «Настройки».',
    },
    backup: {
      title: 'Резервная копия',
      group: 'Система',
      desc: 'Полный архив баз данных, настроек, токенов и медиа — чтобы ничего не потерять.',
    },
    settings: {
      title: 'Настройки',
      group: 'Система',
      desc: 'Интервал опроса, прокси Telegram (Hysteria2/VLESS/SOCKS), оператор ИИ и опасные операции.',
    },
  };

  var PAGE_TITLES = {
    dashboard: 'Дашборд',
    channels: 'Каналы',
    tgchains: 'Цепочки',
    channelimport: 'Импорт архива',
    autoposts: 'Автопостинг',
    integrations: 'Интеграции',
    antispam: 'Антиспам',
    comments: 'Комментарии',
    users: 'Пользователи',
    logs: 'Логи',
    ailog: 'ИИ-анализ',
    backup: 'Резервная копия',
    settings: 'Настройки',
  };

  var ACTIVITY_LABELS = {
    new_subscriber: 'Новый подписчик',
    new_comment: 'Новый комментарий',
    new_post_button: 'Кнопка на посте',
    admin_reply: 'Ответ администратора',
    channel_added: 'Канал подключён',
    channel_removed: 'Канал отключён',
    antispam_block: 'Блокировка антиспама',
  };

  function qs(sel, root) {
    return (root || document).querySelector(sel);
  }

  function qsa(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }

  function esc(s) {
    if (s == null) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function escTextarea(s) {
    return String(s == null ? '' : s).replace(/<\/textarea/gi, '<\\/textarea');
  }

  function copyTextToClipboard(text, okMessage) {
    var v = String(text || '');
    if (!v) {
      showToast('Нечего копировать', 'info');
      return;
    }
    function onOk() {
      showToast(okMessage || 'Скопировано в буфер обмена', 'success');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(v).then(onOk).catch(fallbackCopy);
      return;
    }
    fallbackCopy();

    function fallbackCopy() {
      var ta = document.createElement('textarea');
      ta.value = v;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      try {
        if (document.execCommand('copy')) onOk();
        else showToast(v.slice(0, 500), 'info');
      } catch (_e) {
        showToast(v.slice(0, 500), 'info');
      }
      document.body.removeChild(ta);
    }
  }

  function channelInitials(title) {
    var t = String(title || '').trim();
    if (!t) return '?';
    var parts = t.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
    }
    return t.slice(0, 2).toUpperCase();
  }

  function channelAvatarHtml(url, title, extraClass) {
    var cls = 'channel-avatar' + (extraClass ? ' ' + extraClass : '');
    var avUrl = url && String(url).trim() ? String(url).trim() : '';
    if (avUrl) {
      return (
        '<span class="' +
        esc(cls) +
        ' with-photo"><img src="' +
        esc(avUrl) +
        '" alt="" loading="lazy" /></span>'
      );
    }
    return '<span class="' + esc(cls) + '">' + esc(channelInitials(title)) + '</span>';
  }

  function userInitials(name, userId) {
    var t = String(name || '').trim();
    if (t) {
      var parts = t.split(/\s+/).filter(Boolean);
      if (parts.length >= 2) return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
      return t.slice(0, 2).toUpperCase();
    }
    var tail = String(userId || '').slice(-2);
    return tail ? ('U' + tail).slice(0, 2).toUpperCase() : 'U';
  }

  function userAvatarHtml(user, extraClass) {
    var cls = 'user-avatar' + (extraClass ? ' ' + extraClass : '');
    var avUrl = user && user.avatar_url ? String(user.avatar_url).trim() : '';
    if (avUrl) {
      return (
        '<span class="' +
        esc(cls) +
        ' with-photo"><img src="' +
        esc(avUrl) +
        '" alt="" loading="lazy" /></span>'
      );
    }
    return '<span class="' + esc(cls) + '">' + esc(userInitials(user && user.name, user && user.user_id)) + '</span>';
  }

  function fmtDateTime(iso) {
    if (!iso) return '—';
    var t = Date.parse(iso);
    if (!Number.isFinite(t)) return String(iso);
    return new Date(t).toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function formatBytes(n) {
    var v = Number(n);
    if (!Number.isFinite(v) || v < 0) return '—';
    if (v < 1024) return v + ' Б';
    if (v < 1024 * 1024) return (v / 1024).toFixed(v < 10 * 1024 ? 1 : 0) + ' КБ';
    if (v < 1024 * 1024 * 1024) return (v / (1024 * 1024)).toFixed(v < 10 * 1024 * 1024 ? 1 : 0) + ' МБ';
    return (v / (1024 * 1024 * 1024)).toFixed(1) + ' ГБ';
  }

  function truncateText(text, maxLen) {
    var s = String(text || '').trim();
    if (!s) return '';
    if (s.length <= maxLen) return s;
    return s.slice(0, maxLen - 1) + '…';
  }

  function boolLabel(on) {
    return on ? 'Включено' : 'Выключено';
  }

  function renderRecentComments(comments) {
    if (!comments || !comments.length) {
      return '<p class="muted">Нет комментариев</p>';
    }
    var html = '<div class="recent-comments">';
    comments.forEach(function (c) {
      var answered = c.reply_status === 'answered' || (c.reply && c.reply.text);
      var post = c.post_context || {};
      var postText = truncateText(post.text || 'Пост без текста', 140);
      var postAuthor = post.sender_name ? String(post.sender_name).trim() : '';
      html += '<article class="comment-card">';
      html += '<div class="comment-card-head">';
      html += '<div class="comment-card-user"><strong>' + esc(c.username || 'Пользователь') + '</strong>';
      if (c.source === 'telegram') {
        html += '<span class="comment-source-tag">TG</span>';
      }
      html += '<span class="comment-card-time">' + esc(formatRelativeTime(c.timestamp)) + '</span></div>';
      html +=
        '<span class="comment-status ' +
        (answered ? 'answered' : 'pending') +
        '">' +
        esc(answered ? 'Отвечено' : 'Без ответа') +
        '</span>';
      html += '</div>';
      html += '<div class="comment-card-text">' + esc(c.text || '') + '</div>';
      var postUrl =
        post.channel_post_url && String(post.channel_post_url).trim()
          ? String(post.channel_post_url).trim()
          : '';
      html += postUrl
        ? '<a class="comment-post-context" href="' +
          esc(postUrl) +
          '" target="_blank" rel="noopener noreferrer" title="Открыть пост в MAX">'
        : '<div class="comment-post-context">';
      html += '<span class="comment-post-label">К посту</span>';
      if (post.photo_url) {
        html +=
          '<img class="comment-post-thumb" src="' +
          esc(post.photo_url) +
          '" alt="" loading="lazy" />';
      }
      html += '<div class="comment-post-body">';
      if (postAuthor) {
        html += '<div class="comment-post-author">' + esc(postAuthor) + '</div>';
      }
      html += '<div class="comment-post-text">' + esc(postText) + '</div>';
      if (post.timestamp) {
        html +=
          '<span class="comment-post-time">' +
          esc(formatRelativeTime(post.timestamp)) +
          '</span>';
      }
      html += '</div>' + (postUrl ? '</a>' : '</div>');
      if (answered && c.reply) {
        var adminName = c.reply.admin_name ? String(c.reply.admin_name).trim() : '';
        html += '<div class="comment-reply-block">';
        html += '<div class="comment-reply-label">Ответ администратора';
        if (adminName) html += ' · ' + esc(adminName);
        html += '</div>';
        html += '<div class="comment-reply-text">' + esc(c.reply.text || '') + '</div>';
        html +=
          '<span class="comment-reply-time">' +
          esc(formatRelativeTime(c.reply.timestamp)) +
          '</span>';
        html += '</div>';
      }
      html += '</article>';
    });
    html += '</div>';
    return html;
  }

  function settingsSummaryRow(label, value) {
    return (
      '<div class="settings-summary-row"><dt>' +
      esc(label) +
      '</dt><dd>' +
      esc(value) +
      '</dd></div>'
    );
  }

  function renderChannelSettingsPanel(settings, editing) {
    if (!editing) {
      var html = '<div class="settings-summary">';
      html += '<h3 class="settings-summary-title">Текущие настройки</h3>';
      html += '<dl class="settings-summary-list">';
      html += settingsSummaryRow(
        'Текст кнопки',
        settings.button_text && String(settings.button_text).trim()
          ? String(settings.button_text).trim()
          : '—',
      );
      html += settingsSummaryRow(
        'Приветствие',
        settings.welcome_message && String(settings.welcome_message).trim()
          ? truncateText(settings.welcome_message, 200)
          : '—',
      );
      html += settingsSummaryRow('Уведомлять админа', boolLabel(!!settings.notify_admin));
      html += settingsSummaryRow('Показывать реакции', boolLabel(!!settings.show_reactions));
      html += settingsSummaryRow('Режим модерации', boolLabel(!!settings.moderation_mode));
      html += '</dl>';
      html +=
        '<button type="button" class="btn btn-primary mt-sm" id="btnEditChannelSettings">Изменить</button>';
      html += '</div>';
      return html;
    }
    var form =
      '<div class="settings-editor"><p class="muted text-sm mb-sm">Подтвердите сохранение — изменения применятся к каналу.</p>';
    form += '<div id="chSettingsForm">';
    form += '<div class="form-group"><label>Текст кнопки</label>';
    form +=
      '<input class="input" id="f_btn_text" value="' + esc(settings.button_text || '') + '"/></div>';
    form += '<div class="form-group"><label>Приветствие</label>';
    form +=
      '<textarea class="textarea" id="f_welcome">' +
      esc(settings.welcome_message || '') +
      '</textarea></div>';
    form += '<div id="setToggles">';
    form += toggleRow('notify_admin', 'Уведомлять админа', 'О новых комментариях', !!settings.notify_admin);
    form += toggleRow('show_reactions', 'Показывать реакции', '', !!settings.show_reactions);
    form += toggleRow('moderation_mode', 'Режим модерации', '', !!settings.moderation_mode);
    form += '</div>';
    form += '<div class="flex gap-sm mt-sm">';
    form +=
      '<button type="button" class="btn btn-ghost" id="btnCancelChannelSettings">Отмена</button>';
    form +=
      '<button type="button" class="btn btn-primary" id="btnSaveChannel">Сохранить</button>';
    form += '</div></div></div>';
    return form;
  }

  function renderChannelAntispamPanel(settings, editing) {
    var words = Array.isArray(settings.stopwords) ? settings.stopwords : [];
    var html = '<div class="as-channel-panel">';
    html +=
      '<div class="as-hint-box"><i data-lucide="info"></i><div><strong>Наследование правил</strong><p>Глобальные фильтры из раздела «Антиспам» действуют на все каналы. Здесь можно добавить стоп-слова и переопределить отдельные правила только для этого канала.</p></div></div>';
    if (!editing) {
      html += '<div class="as-channel-rules">';
      html += '<div class="as-rule-pill' + (settings.block_links ? ' on' : '') + '"><i data-lucide="link-2"></i> Ссылки: ' + esc(boolLabel(!!settings.block_links)) + '</div>';
      html += '<div class="as-rule-pill' + (settings.flood_protection ? ' on' : '') + '"><i data-lucide="timer"></i> Антифлуд: ' + esc(boolLabel(!!settings.flood_protection)) + '</div>';
      html += '<div class="as-rule-pill' + (settings.auto_mute ? ' on' : '') + '"><i data-lucide="volume-x"></i> Авто-мут: ' + esc(boolLabel(!!settings.auto_mute)) + '</div>';
      html += '</div>';
      html += '<div class="settings-summary mt-sm">';
      html += '<h3 class="settings-summary-title">Стоп-слова канала</h3>';
      if (words.length) {
        html += '<div class="as-word-chips">';
        words.forEach(function (w) {
          html += '<span class="as-word-chip">' + esc(w) + '</span>';
        });
        html += '</div>';
      } else {
        html += '<p class="muted text-sm" style="margin:0">Дополнительных стоп-слов нет — используются только глобальные.</p>';
      }
      html += '</div>';
      html +=
        '<button type="button" class="btn btn-primary mt-sm" id="btnEditChannelAntispam">Настроить для канала</button>';
      html += '</div>';
      return html;
    }
    html += '<div class="settings-editor" id="chAntispamForm">';
    html += '<div class="form-group"><label>Дополнительные стоп-слова</label>';
    html += '<p class="field-hint">Добавляются к глобальному списку. Одно слово или фраза — Enter.</p>';
    html += '<div class="tags-input-wrap" id="chStopwords"></div></div>';
    html += '<h4 class="as-section-label">Правила канала</h4>';
    html += '<div class="as-rule-cards" id="asToggles">';
    html += antispamRuleCard('block_links', 'Блокировать ссылки', 'Удалять комментарии с URL и t.me-ссылками', !!settings.block_links);
    html += antispamRuleCard('flood_protection', 'Антифлуд', 'Ограничивать слишком частые комментарии от одного пользователя', !!settings.flood_protection);
    html += antispamRuleCard('auto_mute', 'Авто-мут при бане', 'Автоматически ограничивать пользователя при срабатывании бана', !!settings.auto_mute);
    html += '</div>';
    html += '<div class="flex gap-sm mt-md">';
    html +=
      '<button type="button" class="btn btn-ghost" id="btnCancelChannelAntispam">Отмена</button>';
    html +=
      '<button type="button" class="btn btn-primary" id="btnSaveAntispamCh">Сохранить</button>';
    html += '</div></div></div>';
    return html;
  }

  function apiPath(path) {
    return API_BASE + (path.charAt(0) === '/' ? path : '/' + path);
  }

  function handleAuth(res) {
    if (res.status === 403 || res.status === 401) {
      window.location.href = '/admin/login';
      throw new Error('auth');
    }
    return res;
  }

  function beginRouteLoads() {
    if (routeAbort) {
      try {
        routeAbort.abort();
      } catch (_e) {
        /* ignore */
      }
    }
    routeAbort = typeof AbortController === 'function' ? new AbortController() : null;
  }

  function authFetch(url, opts) {
    opts = opts || {};
    opts.credentials = 'same-origin';
    if (!opts.headers) opts.headers = {};
    var timeoutMs =
      typeof opts.timeoutMs === 'number' && Number.isFinite(opts.timeoutMs)
        ? opts.timeoutMs
        : DEFAULT_FETCH_TIMEOUT_MS;
    delete opts.timeoutMs;
    if (opts.body && typeof opts.body === 'object' && !(opts.body instanceof FormData)) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(opts.body);
    }
    var controller = null;
    var timer = null;
    var method = String(opts.method || 'GET').toUpperCase();
    var ignoreRouteAbort = opts.ignoreRouteAbort === true;
    delete opts.ignoreRouteAbort;
    var followRouteAbort = method === 'GET' && routeAbort && !ignoreRouteAbort;
    if (typeof AbortController === 'function' && (timeoutMs > 0 || followRouteAbort)) {
      controller = new AbortController();
      opts.signal = controller.signal;
      if (timeoutMs > 0) {
        timer = window.setTimeout(function () {
          controller.abort();
        }, timeoutMs);
      }
      if (followRouteAbort) {
        if (routeAbort.signal.aborted) {
          controller.abort();
        } else {
          routeAbort.signal.addEventListener('abort', function () {
            controller.abort();
          });
        }
      }
    }
    var req = fetch(url, opts).then(handleAuth);
    if (timer != null) {
      return req.finally(function () {
        window.clearTimeout(timer);
      });
    }
    return req;
  }

  function parseApiJsonResponse(r) {
    var ct = (r.headers.get('content-type') || '').toLowerCase();
    return r.text().then(function (text) {
      var trimmed = (text || '').trim();
      if (trimmed.charAt(0) === '<' || ct.indexOf('text/html') !== -1) {
        throw new Error(
          'Сервер вернул HTML вместо JSON (HTTP ' +
            r.status +
            '). Проверьте nginx и выполните: git pull && docker compose up -d --build',
        );
      }
      if (!trimmed) return {};
      try {
        return JSON.parse(trimmed);
      } catch (e) {
        throw new Error('Ответ API не JSON (HTTP ' + r.status + ')');
      }
    });
  }

  function mapFetchError(err) {
    if (err && err.name === 'AbortError') {
      return new Error('Сервер не ответил вовремя');
    }
    return err;
  }

  function getJson(path, extraOpts) {
    return authFetch(apiPath(path), extraOpts || {}).then(function (r) {
      return parseApiJsonResponse(r).then(function (j) {
        if (!r.ok) throw new Error((j && j.error) || 'HTTP ' + r.status);
        return j;
      });
    }).catch(function (err) {
      throw mapFetchError(err);
    });
  }

  function postJson(path, body) {
    var timeoutMs = 20000;
    if (path === '/refresh-buttons') timeoutMs = 60000;
    if (path === '/backup') timeoutMs = 300000;
    if (path === '/logs/analyze') timeoutMs = 120000;
    if (path === '/logs/ai-test') timeoutMs = 60000;
    if (path.indexOf('/telegram-proxy') === 0) timeoutMs = 180000;
    if (path.indexOf('/vk-chains') === 0 && path.indexOf('check') !== -1) timeoutMs = 25000;
    return authFetch(apiPath(path), {
      method: 'POST',
      body: body || {},
      timeoutMs: timeoutMs,
    }).then(function (r) {
      return parseApiJsonResponse(r).then(function (j) {
        if (!r.ok) {
          throw new Error((j && j.error) || (j && j.message) || 'Ошибка');
        }
        return j;
      });
    });
  }

  function postForm(path, formData) {
    return authFetch(apiPath(path), { method: 'POST', body: formData }).then(function (r) {
      if (!r.ok) {
        return r.json().then(function (j) {
          throw new Error(j.error || j.message || 'Ошибка');
        });
      }
      return r.json();
    });
  }

  function patchJson(path, body) {
    return authFetch(apiPath(path), { method: 'PATCH', body: body || {} }).then(function (r) {
      return parseApiJsonResponse(r).then(function (j) {
        if (!r.ok) throw new Error((j && j.error) || (j && j.message) || 'Ошибка');
        return j;
      });
    });
  }

  function deleteReq(path) {
    return authFetch(apiPath(path), { method: 'DELETE' }).then(function (r) {
      return parseApiJsonResponse(r).then(function (j) {
        if (!r.ok) throw new Error((j && j.error) || (j && j.message) || 'Ошибка');
        return j;
      });
    });
  }

  function putJsonAbs(url, body) {
    return authFetch(url, { method: 'PUT', body: body || {} }).then(function (r) {
      return parseApiJsonResponse(r).then(function (j) {
        if (!r.ok) throw new Error((j && j.error) || (j && j.message) || 'Ошибка');
        return j;
      });
    });
  }

  function getJsonAbs(url) {
    return authFetch(url).then(function (r) {
      return parseApiJsonResponse(r).then(function (j) {
        if (!r.ok) throw new Error((j && j.error) || 'HTTP ' + r.status);
        return j;
      });
    }).catch(function (err) {
      throw mapFetchError(err);
    });
  }

  function postJsonAbs(url, body) {
    return authFetch(url, { method: 'POST', body: body || {} }).then(function (r) {
      return parseApiJsonResponse(r).then(function (j) {
        if (!r.ok) throw new Error((j && j.error) || (j && j.message) || 'Ошибка');
        return j;
      });
    });
  }

  function deleteAbs(url) {
    return authFetch(url, { method: 'DELETE' }).then(function (r) {
      return parseApiJsonResponse(r).then(function (j) {
        if (!r.ok) throw new Error((j && j.error) || (j && j.message) || 'Ошибка');
        return j;
      });
    });
  }

  function patchJsonAbs(url, body) {
    return authFetch(url, { method: 'PATCH', body: body || {} }).then(function (r) {
      return parseApiJsonResponse(r).then(function (j) {
        if (!r.ok) throw new Error((j && j.error) || (j && j.message) || 'Ошибка');
        return j;
      });
    });
  }

  function ensureIntegrationsCache() {
    if (integrationsCache.length) {
      return Promise.resolve(integrationsCache);
    }
    return getJsonAbs(API_INTEGRATIONS)
      .then(function (data) {
        integrationsCache = data.integrations || [];
        var tgRec = integrationsCache.find(function (i) {
          return i.platform === 'telegram' && i.status === 'connected';
        });
        if (tgRec && tgRec.linkedChats && tgRec.linkedChats.length) {
          tgLinkedChatsCache = tgRec.linkedChats;
        }
        return integrationsCache;
      })
      .catch(function () {
        return integrationsCache;
      });
  }

  function renderChainsPlatformTabs(active, counts) {
    counts = counts || {};
    var tgCount = counts.tg != null ? counts.tg : 0;
    var vkCount = counts.vk != null ? counts.vk : 0;
    return (
      '<div class="chains-platform-tabs" role="tablist">' +
      '<button type="button" role="tab" class="chains-platform-tab' +
      (active === 'tg' ? ' active' : '') +
      '" data-chains-tab="tg" aria-selected="' +
      (active === 'tg' ? 'true' : 'false') +
      '"><i data-lucide="send"></i> Telegram → MAX<span class="chains-tab-count">' +
      esc(String(tgCount)) +
      '</span></button>' +
      '<button type="button" role="tab" class="chains-platform-tab' +
      (active === 'vk' ? ' active' : '') +
      '" data-chains-tab="vk" aria-selected="' +
      (active === 'vk' ? 'true' : 'false') +
      '"><i data-lucide="share-2"></i> TG → VK<span class="chains-tab-count">' +
      esc(String(vkCount)) +
      '</span></button>' +
      '</div>'
    );
  }

  function renderChainsPageHead(platform, stats) {
    var st = stats || {};
    var isTg = platform === 'tg';
    var title = isTg ? 'Пересылка Telegram → MAX' : 'Публикация Telegram → VK';
    var desc = isTg
      ? 'Автоматическая публикация постов из Telegram в MAX с опциональной синхронизацией комментариев.'
      : 'Посты из выбранного Telegram-канала (через уже настроенную TG→MAX) уходят на стену сообщества VK с тем же текстом и фото.';
    var errNum = Number(st.errors_today) || 0;
    var html = '<header class="chains-page-head">';
    html += '<div class="chains-page-head-text"><h2>' + esc(title) + '</h2><p>' + esc(desc) + '</p></div>';
    html += '<div class="chains-inline-stats">';
    html +=
      '<span class="chains-stat-pill"><i data-lucide="link"></i> Активных: <strong>' +
      esc(fmtNum(st.active)) +
      '</strong></span>';
    html +=
      '<span class="chains-stat-pill"><i data-lucide="arrow-right-left"></i> Сегодня: <strong>' +
      esc(fmtNum(st.forwarded_today)) +
      '</strong></span>';
    if (errNum > 0) {
      html +=
        '<span class="chains-stat-pill is-warn"><i data-lucide="alert-circle"></i> Ошибок: <strong>' +
        esc(fmtNum(errNum)) +
        '</strong></span>';
    }
    html += '</div></header>';
    return html;
  }

  function renderChainsToolbar(filteredCount, totalCount) {
    var html = '<div class="chains-toolbar">';
    html += '<div class="chains-search-wrap"><i data-lucide="search"></i>';
    html +=
      '<input type="search" class="chains-search-input" id="chains_search" placeholder="' +
      (chainsPlatformTab === 'vk' ? 'Поиск по каналу или сообществу…' : 'Поиск по каналу…') +
      '" value="' +
      esc(chainsListSearch) +
      '" autocomplete="off" /></div>';
    html += '<div class="chains-filter-chips" role="group" aria-label="Фильтр">';
    ['all', 'active', 'paused'].forEach(function (f) {
      var labels = { all: 'Все', active: 'Активные', paused: 'На паузе' };
      html +=
        '<button type="button" class="chains-filter-chip' +
        (chainsListFilter === f ? ' active' : '') +
        '" data-chains-filter="' +
        f +
        '">' +
        esc(labels[f]) +
        '</button>';
    });
    html += '</div></div>';
    if (totalCount > 0) {
      html +=
        '<div class="chains-list-meta">Показано ' +
        esc(String(filteredCount)) +
        ' из ' +
        esc(String(totalCount)) +
        '</div>';
    }
    return html;
  }

  function renderChainsEmptyState(platform, hasFilter) {
    var isTg = platform === 'tg';
    var html = '<div class="chains-empty">';
    html += '<div class="chains-empty-icon"><i data-lucide="' + (hasFilter ? 'search-x' : 'link-2') + '"></i></div>';
    if (hasFilter) {
      html += '<p class="chains-empty-title">Ничего не найдено</p>';
      html += '<p class="chains-empty-hint">Измените поиск или сбросьте фильтр</p>';
    } else {
      html +=
        '<p class="chains-empty-title">' +
        (isTg ? 'Пока нет цепочек' : 'Пока нет связок') +
        '</p>';
      html +=
        '<p class="chains-empty-hint">' +
        (isTg
          ? 'Настройте пару каналов слева и нажмите «Включить пересылку»'
          : 'Выберите канал Telegram из связки TG→MAX и сообщество VK') +
        '</p>';
    }
    html += '</div>';
    return html;
  }

  function chainMatchesSearch(chain, search, platform) {
    if (!search) return true;
    var q = search.toLowerCase();
    if (platform === 'vk') {
      var mx = tgChainMaxDisplayName(chain);
      var tgSrc = findTgChainForVk(chain, vkPageTgChainsCache);
      var tg = tgSrc ? tgChainTgDisplayName(tgSrc) : { title: '', sub: '' };
      var parts = [
        mx.title,
        mx.sub,
        tg.title,
        tg.sub,
        chain.vk_group_id,
        chain.vk_name,
        chain.vk_screen_name,
        chain.id,
      ];
      return parts.some(function (p) {
        return p && String(p).toLowerCase().indexOf(q) !== -1;
      });
    }
    var tg = tgChainTgDisplayName(chain);
    var mx2 = tgChainMaxDisplayName(chain);
    var parts2 = [tg.title, tg.sub, mx2.title, mx2.sub, chain.tg_username, chain.tg_channel_id, chain.id];
    return parts2.some(function (p) {
      return p && String(p).toLowerCase().indexOf(q) !== -1;
    });
  }

  function filterChainsList(chains, platform) {
    return (chains || []).filter(function (c) {
      if (chainsListFilter === 'active' && !c.active) return false;
      if (chainsListFilter === 'paused' && c.active) return false;
      return chainMatchesSearch(c, chainsListSearch, platform);
    });
  }

  function bindChainsListToolbar(main, platform, chains) {
    var searchInp = qs('#chains_search', main);
    if (searchInp && searchInp.getAttribute('data-bound') !== '1') {
      var debounceTimer;
      searchInp.addEventListener('input', function () {
        chainsListSearch = String(searchInp.value || '');
        window.clearTimeout(debounceTimer);
        debounceTimer = window.setTimeout(function () {
          renderTgChains();
        }, 220);
      });
      searchInp.setAttribute('data-bound', '1');
    }
    qsa('[data-chains-filter]', main).forEach(function (btn) {
      if (btn.getAttribute('data-bound') === '1') return;
      btn.addEventListener('click', function () {
        chainsListFilter = btn.getAttribute('data-chains-filter') || 'all';
        renderTgChains();
      });
      btn.setAttribute('data-bound', '1');
    });
    var wizardToggle = qs('[data-chains-wizard-toggle]', main);
    var wizardPanel = qs('[data-chains-wizard-panel]', main);
    if (wizardToggle && wizardPanel && wizardToggle.getAttribute('data-bound') !== '1') {
      wizardToggle.addEventListener('click', function () {
        chainsWizardCollapsed = !chainsWizardCollapsed;
        wizardPanel.classList.toggle('is-collapsed', chainsWizardCollapsed);
        wizardToggle.setAttribute('aria-expanded', chainsWizardCollapsed ? 'false' : 'true');
        refreshIcons();
      });
      wizardToggle.setAttribute('data-bound', '1');
    }
  }

  function renderChainsWizardPanelHead(title, icon) {
    var collapsed = chainsWizardCollapsed ? ' is-collapsed' : '';
    var html =
      '<section class="chains-panel chains-panel--wizard' +
      collapsed +
      '" data-chains-wizard-panel>';
    html += '<div class="chains-panel-head">';
    html += '<h3><i data-lucide="' + esc(icon) + '"></i> ' + esc(title) + '</h3>';
    html +=
      '<button type="button" class="chains-wizard-toggle" data-chains-wizard-toggle aria-expanded="' +
      (chainsWizardCollapsed ? 'false' : 'true') +
      '" aria-label="Свернуть панель"><i data-lucide="chevron-down"></i></button>';
    html += '</div><div class="chains-panel-body">';
    return html;
  }

  function renderChainsRequirementsTg() {
    return (
      '<div class="chains-requirements"><strong>Перед запуском</strong><ul>' +
      '<li>Бот Telegram — админ в <em>исходном</em> канале</li>' +
      '<li>Бот MAX — админ в <em>целевом</em> канале</li>' +
      '<li>У TG-бота нет webhook (иначе перехват не работает)</li>' +
      '</ul></div>'
    );
  }

  function updateChainsWizardSteps(root) {
    var tgRaw = readTelegramChannelPick('tc_tg_select', 'tc_tg_manual', root);
    var maxId = qs('#tc_max', root) ? qs('#tc_max', root).value : '';
    var step1 = qs('[data-wizard-step="1"]', root);
    var step2 = qs('[data-wizard-step="2"]', root);
    if (step1) step1.classList.toggle('is-done', !!tgRaw);
    if (step2) step2.classList.toggle('is-done', !!maxId);
  }

  function bindChainsPlatformTabs(root) {
    qsa('[data-chains-tab]', root).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var next = btn.getAttribute('data-chains-tab') || 'tg';
        if (next === chainsPlatformTab) return;
        chainsPlatformTab = next;
        chainsListFilter = 'all';
        chainsListSearch = '';
        renderTgChains();
      });
    });
  }

  function renderTelegramConnectBanner() {
    var tgInt = integrationsCache.find(function (i) {
      return i.platform === 'telegram' && i.status === 'connected';
    });
    if (tgInt) return '';
    return (
      '<div class="chains-connect-banner">' +
      '<span>Telegram-бот не подключён — списки каналов могут быть пустыми.</span>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-route-jump="integrations">Подключить в «Интеграции»</button>' +
      '</div>'
    );
  }

  function bindRouteJumpButtons(root) {
    qsa('[data-route-jump]', root).forEach(function (btn) {
      btn.addEventListener('click', function () {
        navigate(btn.getAttribute('data-route-jump') || 'integrations');
      });
    });
  }

  function fmtRelativeTime(iso) {
    if (!iso) return '—';
    var t = new Date(iso).getTime();
    if (!t) return '—';
    var diff = Date.now() - t;
    var min = Math.floor(diff / 60000);
    if (min < 1) return 'только что';
    if (min < 60) return min + ' мин назад';
    var h = Math.floor(min / 60);
    if (h < 24) return h + ' ч назад';
    var d = Math.floor(h / 24);
    return d + ' дн назад';
  }

  function platformIconClass(p) {
    if (p === 'telegram') return 'telegram';
    if (p === 'vk') return 'vk';
    return 'max';
  }

  function platformLabel(p) {
    if (p === 'telegram') return 'Telegram';
    if (p === 'vk') return 'ВКонтакте';
    return 'MAX';
  }

  function telegramChatTypeLabel(type) {
    if (type === 'channel') return 'канал';
    if (type === 'supergroup') return 'супергруппа';
    if (type === 'group') return 'группа';
    if (type === 'private') return 'личный чат';
    return 'чат';
  }

  function fetchTelegramLinkedChats(refresh) {
    var q = refresh ? '?refresh=1' : '';
    return getJsonAbs(API_INTEGRATIONS + '/telegram/linked-chats' + q).then(function (data) {
      tgLinkedChatsCache = data.channels || [];
      if (data.integrationId) {
        var tg = integrationsCache.find(function (i) {
          return i.id === data.integrationId;
        });
        if (tg) {
          tg.linkedChats = data.channels || [];
          if (data.linkedChatsUpdatedAt) {
            tg.linkedChatsUpdatedAt = data.linkedChatsUpdatedAt;
          }
        }
      }
      return data;
    });
  }

  function integrationHasToken(record) {
    if (!record) return false;
    if (record.hasToken === true) return true;
    if (record.token && String(record.token).trim()) return true;
    if (record.tokenPreview && String(record.tokenPreview).replace(/[•\s]/g, '').length > 0) {
      return true;
    }
    return false;
  }

  function integrationTokenPreview(record) {
    if (!record) return '';
    if (record.token && String(record.token).trim()) {
      var t = String(record.token);
      return t.length <= 8 ? '••••' : '••••••••' + t.slice(-4);
    }
    return record.tokenPreview ? String(record.tokenPreview) : '';
  }

  function telegramChannelPickValue(ch) {
    return ch.id || ch.username || '';
  }

  function telegramChannelPickValuesEqual(a, b) {
    if (!a || !b) return false;
    return String(a).replace(/^@/, '') === String(b).replace(/^@/, '');
  }

  function renderTelegramChatItemHtml(ch, opts) {
    opts = opts || {};
    var pick = telegramChannelPickValue(ch);
    var meta =
      telegramChatTypeLabel(ch.type) +
      (ch.botIsAdmin ? ' · админ' : ' · не админ') +
      ' · ID ' +
      ch.id;
    var html =
      '<li class="tg-chat-item' +
      (ch.botIsAdmin ? ' tg-chat-item--admin' : '') +
      '"><div class="tg-chat-main"><strong>' +
      esc(ch.title) +
      '</strong>';
    if (ch.username) {
      html += ' <span class="mono text-sm">' + esc(ch.username) + '</span>';
    }
    html += '</div><div class="tg-chat-meta muted">' + esc(meta) + '</div>';
    var admins = Array.isArray(ch.admins) ? ch.admins : [];
    if (admins.length) {
      var started = admins.filter(function (a) {
        return a.started_bot === true;
      }).length;
      html +=
        '<div class="tg-chat-meta" style="margin-top:6px"><strong>Администраторы:</strong> ' +
        started +
        '/' +
        admins.length +
        ' запустили бота</div>';
      html += '<ul class="tg-chat-admin-list" style="margin:6px 0 0 16px;padding:0">';
      admins.forEach(function (a) {
        var role = a.is_creator ? 'владелец' : 'админ';
        var startedMark = a.started_bot ? '✅' : '⚠️';
        var uname = a.username ? ' ' + String(a.username) : '';
        html +=
          '<li class="tg-chat-meta" style="list-style:disc">' +
          startedMark +
          ' ' +
          esc(a.name || String(a.user_id)) +
          (uname ? ' <span class="mono text-sm">' + esc(uname) + '</span>' : '') +
          ' <span class="muted">(' +
          esc(role) +
          ')</span>' +
          '</li>';
      });
      html += '</ul>';
    } else {
      html +=
        '<div class="tg-chat-meta muted" style="margin-top:6px">Администраторы канала недоступны</div>';
    }
    if (opts.copyable !== false) {
      html +=
        '<button type="button" class="btn btn-ghost btn-sm" data-copy-tg-channel="' +
        esc(pick) +
        '">Копировать</button>';
    }
    html += '</li>';
    return html;
  }

  function renderTelegramChatsListHtml(chats, opts) {
    opts = opts || {};
    if (!chats || !chats.length) {
      return (
        '<div class="tg-chats-empty muted">' +
        esc(
          opts.emptyText ||
            'Чаты не найдены. Добавьте бота администратором в канал/группу, отправьте сообщение и нажмите «Загрузить».',
        ) +
        '</div>'
      );
    }
    var adminChats = chats.filter(function (ch) {
      return ch.botIsAdmin === true;
    });
    var otherChats = chats.filter(function (ch) {
      return ch.botIsAdmin !== true;
    });
    var html = '';
    if (adminChats.length) {
      html +=
        '<div class="tg-chats-section-label muted text-sm">Где бот администратор (' +
        adminChats.length +
        ')</div><ul class="tg-chats-list">';
      adminChats.forEach(function (ch) {
        html += renderTelegramChatItemHtml(ch, opts);
      });
      html += '</ul>';
    }
    if (otherChats.length) {
      html +=
        '<div class="tg-chats-section-label muted text-sm" style="margin-top:10px">Прочие чаты (' +
        otherChats.length +
        ')</div><ul class="tg-chats-list">';
      otherChats.forEach(function (ch) {
        html += renderTelegramChatItemHtml(ch, opts);
      });
      html += '</ul>';
    }
    return html;
  }

  function mountTelegramChatsPanel(panel, integrationId, chats) {
    if (!panel) return;
    var list = chats || [];
    var updatedAt = '';
    var tg = integrationsCache.find(function (i) {
      return i.id === integrationId;
    });
    if (tg && tg.linkedChatsUpdatedAt) {
      updatedAt = 'Обновлено: ' + fmtRelativeTime(tg.linkedChatsUpdatedAt);
    }
    var adminCount = list.filter(function (c) {
      return c.botIsAdmin === true;
    }).length;
    panel.innerHTML =
      '<div class="tg-chats-panel-head flex-between">' +
      '<div class="tg-chats-panel-summary">' +
      '<span class="int-channel-stat"><strong>' +
      esc(String(list.length)) +
      '</strong> чатов</span>' +
      '<span class="int-channel-stat is-ok"><strong>' +
      esc(String(adminCount)) +
      '</strong> с правами админа</span>' +
      (updatedAt ? '<span class="muted text-sm">' + esc(updatedAt) + '</span>' : '') +
      '</div>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-refresh-tg-chats="' +
      esc(integrationId) +
      '"><i data-lucide="refresh-cw"></i> Обновить</button></div>' +
      '<p class="int-channels-hint muted text-sm">Каналы, где бот — администратор, доступны в цепочках, потоках и автопостинге.</p>' +
      renderTelegramChatsListHtml(list);
  }

  function fetchMaxLinkedChannels(refresh) {
    var q = refresh ? '?refresh=1' : '';
    return getJsonAbs(API_INTEGRATIONS + '/max/linked-channels' + q).then(function (data) {
      maxLinkedChatsCache = data.channels || [];
      maxChannelsRefreshedAt = data.refreshedAt || null;
      intMaxMeta = {
        channelCount: data.channelCount != null ? data.channelCount : maxLinkedChatsCache.length,
        tokenPreview: data.tokenPreview || (intMaxMeta && intMaxMeta.tokenPreview) || '',
        channels: maxLinkedChatsCache,
        adminCount: data.adminCount,
      };
      return data;
    });
  }

  function maxChannelAccessLabel(access) {
    if (access === 'ok') return 'админ';
    if (access === 'bot_not_admin') return 'не админ';
    if (access === 'bot_not_in_chat') return 'бот не в канале';
    return 'недоступен';
  }

  function renderMaxChatsListHtml(chats) {
    if (!chats || !chats.length) {
      return (
        '<div class="tg-chats-empty muted">' +
        'Каналы не найдены. Добавьте бота администратором в MAX-канал — после подключения нажмите «Загрузить».' +
        '</div>'
      );
    }
    var adminChats = chats.filter(function (ch) {
      return ch.botIsAdmin === true;
    });
    var otherChats = chats.filter(function (ch) {
      return ch.botIsAdmin !== true;
    });
    var html = '';
    function itemHtml(ch) {
      var meta =
        (ch.type === 'channel' ? 'канал' : ch.type || 'чат') +
        ' · ' +
        maxChannelAccessLabel(ch.access) +
        ' · ID ' +
        ch.id;
      var html =
        '<li class="tg-chat-item' +
        (ch.botIsAdmin ? ' tg-chat-item--admin' : '') +
        '"><div class="tg-chat-main"><strong>' +
        esc(ch.title) +
        '</strong></div><div class="tg-chat-meta muted">' +
        esc(meta) +
        '</div>';
      var admins = Array.isArray(ch.admins) ? ch.admins : [];
      if (admins.length) {
        html += '<div class="tg-chat-meta" style="margin-top:6px"><strong>Администраторы:</strong></div>';
        html += '<ul class="tg-chat-admin-list" style="margin:6px 0 0 16px;padding:0">';
        admins.forEach(function (a) {
          html +=
            '<li class="tg-chat-meta" style="list-style:disc">👤 ' +
            esc(a.name || String(a.user_id)) +
            ' <span class="muted">(' +
            esc(a.is_owner ? 'владелец' : 'админ') +
            ')</span></li>';
        });
        html += '</ul>';
      }
      html +=
        '<button type="button" class="btn btn-ghost btn-sm" data-copy-max-channel="' +
        esc(ch.id) +
        '">Копировать ID</button></li>';
      return html;
    }
    if (adminChats.length) {
      html +=
        '<div class="tg-chats-section-label muted text-sm">Где бот администратор (' +
        adminChats.length +
        ')</div><ul class="tg-chats-list">';
      adminChats.forEach(function (ch) {
        html += itemHtml(ch);
      });
      html += '</ul>';
    }
    if (otherChats.length) {
      html +=
        '<div class="tg-chats-section-label muted text-sm" style="margin-top:10px">Прочие (' +
        otherChats.length +
        ')</div><ul class="tg-chats-list">';
      otherChats.forEach(function (ch) {
        html += itemHtml(ch);
      });
      html += '</ul>';
    }
    return html;
  }

  function mountMaxChatsPanel(panel, chats) {
    if (!panel) return;
    panel.removeAttribute('data-max-bound');
    var list = chats || [];
    var updatedAt = maxChannelsRefreshedAt
      ? 'Обновлено: ' + fmtRelativeTime(maxChannelsRefreshedAt)
      : '';
    var adminCount = list.filter(function (c) {
      return c.botIsAdmin === true;
    }).length;
    panel.innerHTML =
      '<div class="tg-chats-panel-head flex-between">' +
      '<div class="tg-chats-panel-summary">' +
      '<span class="int-channel-stat"><strong>' +
      esc(String(list.length)) +
      '</strong> каналов</span>' +
      '<span class="int-channel-stat is-ok"><strong>' +
      esc(String(adminCount)) +
      '</strong> с правами админа</span>' +
      (updatedAt ? '<span class="muted text-sm">' + esc(updatedAt) + '</span>' : '') +
      '</div>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-refresh-max-chats="1"><i data-lucide="refresh-cw"></i> Обновить</button></div>' +
      '<p class="int-channels-hint muted text-sm">Добавьте бота администратором в MAX-канал, затем обновите список.</p>' +
      renderMaxChatsListHtml(list);
  }

  function bindMaxChatsPanel(panel) {
    if (!panel || panel.getAttribute('data-max-bound') === '1') return;
    panel.setAttribute('data-max-bound', '1');
    qsa('[data-copy-max-channel]', panel).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var v = btn.getAttribute('data-copy-max-channel') || '';
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(v).then(function () {
            showToast('Скопировано: ' + v, 'success');
          });
        } else {
          showToast(v, 'info');
        }
      });
    });
    qsa('[data-refresh-max-chats]', panel).forEach(function (ref) {
      ref.addEventListener('click', function () {
        qsa('[data-refresh-max-chats]', panel).forEach(function (b) {
          b.disabled = true;
        });
        fetchMaxLinkedChannels(true)
          .then(function (data) {
            mountMaxChatsPanel(panel, data.channels || []);
            bindMaxChatsPanel(panel);
            refreshIcons();
            var n = (data.channels || []).length;
            var admins = data.adminCount != null ? data.adminCount : 0;
            var msg = n
              ? 'Каналов MAX: ' + n + (admins ? ', админ: ' + admins : '')
              : data.hint || 'Каналы не найдены';
            showToast(msg, n ? 'success' : 'info');
            var metaEl = qs('[data-max-channels-meta]');
            if (metaEl) {
              var admins = data.adminCount != null ? data.adminCount : 0;
              var vals = metaEl.querySelectorAll('.int-stat-val');
              if (vals[0]) vals[0].textContent = String(n);
              if (vals[1]) vals[1].textContent = String(admins);
            }
            var badge = qs('.int-card--max .int-details-badge', panel.closest('.integration-card') || document);
            if (badge) badge.textContent = String(n);
          })
          .catch(function (e) {
            showToast(e.message || 'Ошибка', 'error');
          })
          .finally(function () {
            qsa('[data-refresh-max-chats]', panel).forEach(function (b) {
              b.disabled = false;
            });
          });
      });
    });
  }

  function maxIntegrationCardHtml(meta) {
    var channels = maxLinkedChatsCache.length ? maxLinkedChatsCache : (meta && meta.channels) || [];
    var adminCount = channels.filter(function (c) {
      return c.botIsAdmin === true;
    }).length;
    var tokenPreview = (meta && meta.tokenPreview) || '';
    var channelsOpen = channels.length ? '' : ' open';
    return (
      '<article class="integration-card connected int-card--max">' +
      '<div class="int-card-header">' +
      '<div class="int-logo max">М</div>' +
      '<div class="int-info">' +
      '<div class="int-name">MAX</div>' +
      '<div class="int-desc">Целевая платформа — бот подключён через MAX_TOKEN</div>' +
      '</div>' +
      '<span class="int-status connected"><i data-lucide="circle-check"></i> Подключён</span>' +
      '</div>' +
      '<div class="int-quick-stats" data-max-channels-meta>' +
      '<div class="int-stat"><span class="int-stat-val">' +
      esc(String(channels.length)) +
      '</span><span class="int-stat-label">каналов</span></div>' +
      '<div class="int-stat"><span class="int-stat-val">' +
      esc(String(adminCount)) +
      '</span><span class="int-stat-label">админ</span></div>' +
      '<div class="int-stat"><span class="int-stat-val mono">••••' +
      esc(tokenPreview) +
      '</span><span class="int-stat-label">токен</span></div>' +
      '</div>' +
      '<details class="int-details"' +
      channelsOpen +
      '><summary><i data-lucide="radio"></i> Каналы MAX <span class="int-details-badge">' +
      esc(String(channels.length)) +
      '</span></summary>' +
      '<div class="int-details-body tg-chats-panel-wrap" data-max-chats-panel="1"></div></details>' +
      '</article>'
    );
  }

  function bindTelegramChatsPanel(panel) {
    if (!panel) return;
    qsa('[data-copy-tg-channel]', panel).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var v = btn.getAttribute('data-copy-tg-channel') || '';
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(v).then(function () {
            showToast('Скопировано: ' + v, 'success');
          });
        } else {
          showToast(v, 'info');
        }
      });
    });
    qsa('[data-refresh-tg-chats]', panel).forEach(function (ref) {
      ref.addEventListener('click', function () {
        var integrationId = ref.getAttribute('data-refresh-tg-chats');
        qsa('[data-refresh-tg-chats]', panel).forEach(function (b) {
          b.disabled = true;
        });
        fetchTelegramLinkedChats(true)
          .then(function (data) {
            mountTelegramChatsPanel(panel, integrationId, data.channels || []);
            bindTelegramChatsPanel(panel);
            refreshIcons();
            var n = (data.channels || []).length;
            var admins =
              data.adminCount != null
                ? data.adminCount
                : (data.channels || []).filter(function (c) {
                    return c.botIsAdmin;
                  }).length;
            var msg = n
              ? 'Сохранено чатов: ' + n + (admins ? ', админ: ' + admins : '')
              : data.hint || 'Чаты не найдены';
            showToast(msg, n ? 'success' : 'info');
          })
          .catch(function (e) {
            showToast(e.message || 'Ошибка', 'error');
          })
          .finally(function () {
            qsa('[data-refresh-tg-chats]', panel).forEach(function (b) {
              b.disabled = false;
            });
          });
      });
    });
  }

  function buildTelegramChannelSelect(id, chats, extraManualId, options) {
    options = options || {};
    var list = chats || [];
    if (options.adminOnly) {
      var adminOnly = list.filter(function (ch) {
        return ch.botIsAdmin === true;
      });
      if (adminOnly.length) list = adminOnly;
    }
    if (options.groupsOnly) {
      list = list.filter(function (ch) {
        return ch.type === 'group' || ch.type === 'supergroup';
      });
    }
    var savedValue = options.selectedValue || options.manualValue || '';
    var opts = '<option value="">— выберите канал/чат —</option>';
    list.forEach(function (ch) {
      var val = telegramChannelPickValue(ch);
      var label = ch.title + (ch.username ? ' (' + ch.username + ')' : '') + ' · ' + telegramChatTypeLabel(ch.type);
      if (ch.botIsAdmin) label += ' · админ';
      opts +=
        '<option value="' +
        esc(val) +
        '"' +
        (savedValue && telegramChannelPickValuesEqual(val, savedValue) ? ' selected' : '') +
        '>' +
        esc(label) +
        '</option>';
    });
    var html =
      '<select class="select" id="' +
      esc(id) +
      '">' +
      opts +
      '</select>';
    if (extraManualId) {
      html +=
        '<input class="input mt-sm mono" id="' +
        esc(extraManualId) +
        '" placeholder="или введите @username / -100..."';
      var savedInList =
        savedValue &&
        list.some(function (ch) {
          return telegramChannelPickValuesEqual(telegramChannelPickValue(ch), savedValue);
        });
      if (savedValue && !savedInList) {
        html += ' value="' + esc(String(savedValue)) + '"';
      }
      html += '/>';
    }
    return html;
  }

  function readTelegramChannelPick(selectId, manualId, root) {
    var sel = qs('#' + selectId, root);
    var fromSelect = sel ? String(sel.value || '').trim() : '';
    if (fromSelect) return fromSelect;
    var manual = manualId ? qs('#' + manualId, root) : null;
    return manual ? String(manual.value || '').trim() : '';
  }

  function showToast(msg, type) {
    var root = qs('#toastRoot');
    if (!root) return;
    var el = document.createElement('div');
    el.className = 'toast ' + (type === 'error' ? 'error' : type === 'success' ? 'success' : 'info');
    el.textContent = String(msg || '');
    root.appendChild(el);
    window.setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 4200);
  }

  function showConfirm(title, body, onConfirm) {
    var host = qs('#modalRoot');
    if (!host) return;
    var backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    var modal = document.createElement('div');
    modal.className = 'modal';
    var h = document.createElement('h2');
    h.textContent = String(title || '');
    var p = document.createElement('p');
    p.textContent = String(body || '');
    var actions = document.createElement('div');
    actions.className = 'modal-actions';
    var btnCancel = document.createElement('button');
    btnCancel.type = 'button';
    btnCancel.className = 'btn btn-ghost';
    btnCancel.textContent = 'Отмена';
    var btnOk = document.createElement('button');
    btnOk.type = 'button';
    btnOk.className = 'btn btn-danger';
    btnOk.textContent = 'Подтвердить';
    function close() {
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    }
    btnCancel.addEventListener('click', close);
    btnOk.addEventListener('click', function () {
      close();
      if (typeof onConfirm === 'function') onConfirm();
    });
    actions.appendChild(btnCancel);
    actions.appendChild(btnOk);
    modal.appendChild(h);
    modal.appendChild(p);
    modal.appendChild(actions);
    backdrop.appendChild(modal);
    host.appendChild(backdrop);
  }

  var refreshIconsTimer = null;
  function refreshIcons(root) {
    if (typeof lucide === 'undefined' || !lucide.createIcons) return;
    if (refreshIconsTimer) {
      window.clearTimeout(refreshIconsTimer);
    }
    refreshIconsTimer = window.setTimeout(function () {
      refreshIconsTimer = null;
      var opts = { attrs: { 'stroke-width': 2 } };
      if (root && root.querySelectorAll) {
        try {
          lucide.createIcons(Object.assign({}, opts, { root: root }));
          return;
        } catch (_e) {
          /* fallback below */
        }
      }
      lucide.createIcons(opts);
    }, 16);
  }

  function toggleRow(key, label, hint, on) {
    return (
      '<div class="toggle-row" data-toggle-key="' +
      esc(key) +
      '">' +
      '<div><div class="toggle-label">' +
      esc(label) +
      '</div>' +
      (hint ? '<div class="toggle-hint">' + esc(hint) + '</div>' : '') +
      '</div><div class="switch' +
      (on ? ' on' : '') +
      '" role="switch" tabindex="0" aria-checked="' +
      (on ? 'true' : 'false') +
      '"></div></div>'
    );
  }

  function bindToggleRows(root, readState) {
    qsa('.toggle-row', root).forEach(function (row) {
      if (row.getAttribute('data-toggle-bound') === '1') return;
      var sw = qs('.switch', row);
      if (!sw) return;
      var key = row.getAttribute('data-toggle-key');
      if (!key) return;
      function flip() {
        var cur = sw.classList.contains('on');
        if (cur) {
          sw.classList.remove('on');
          sw.setAttribute('aria-checked', 'false');
        } else {
          sw.classList.add('on');
          sw.setAttribute('aria-checked', 'true');
        }
        if (readState) readState(key, !cur);
      }
      sw.addEventListener('click', flip);
      sw.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          flip();
        }
      });
      row.setAttribute('data-toggle-bound', '1');
    });
  }

  function readSwitches(root) {
    var out = {};
    qsa('.toggle-row', root).forEach(function (row) {
      var key = row.getAttribute('data-toggle-key');
      var sw = qs('.switch', row);
      if (key && sw) out[key] = sw.classList.contains('on');
    });
    return out;
  }

  function bindTagsInput(wrap, initialTags, onChange) {
    var tags = (initialTags || []).slice();
    function getTags(includePending) {
      var out = tags.slice();
      if (includePending !== false) {
        var inp = wrap.querySelector('.tags-input');
        var pending = inp ? String(inp.value || '').trim() : '';
        if (pending && out.indexOf(pending) === -1) out.push(pending);
      }
      return out;
    }
    wrap.__tagsGet = getTags;
    function render() {
      wrap.textContent = '';
      tags.forEach(function (t, idx) {
        var tag = document.createElement('span');
        tag.className = 'tag';
        tag.appendChild(document.createTextNode(t));
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.appendChild(document.createTextNode('×'));
        btn.addEventListener('click', function () {
          tags = tags.filter(function (_, i) {
            return i !== idx;
          });
          if (onChange) onChange(tags.slice());
          render();
        });
        tag.appendChild(btn);
        wrap.appendChild(tag);
      });
      var inp = document.createElement('input');
      inp.className = 'tags-input';
      inp.setAttribute('placeholder', 'Введите слово и Enter');
      inp.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        var v = inp.value.trim();
        if (v === '') return;
        if (tags.indexOf(v) === -1) tags.push(v);
        inp.value = '';
        if (onChange) onChange(tags.slice());
        render();
      });
      wrap.appendChild(inp);
    }
    render();
  }

  function clearDashTimer() {
    if (dashRefreshTimer) {
      window.clearInterval(dashRefreshTimer);
      dashRefreshTimer = null;
    }
  }

  function clearLogsTimer() {
    if (logsRefreshTimer) {
      window.clearInterval(logsRefreshTimer);
      logsRefreshTimer = null;
    }
  }

  function scheduleDashRefresh() {
    clearDashTimer();
    dashRefreshTimer = window.setInterval(function () {
      if (currentRoute === 'dashboard' && !document.hidden) {
        renderDashboard(false);
      }
    }, 60000);
  }

  function clearChannelImportPoll() {
    if (channelImportPollTimer) {
      window.clearInterval(channelImportPollTimer);
      channelImportPollTimer = null;
    }
    channelImportJobId = null;
  }

  function parseHashRoute() {
    var raw = (location.hash || '').replace(/^#/, '').trim();
    if (raw === '') return 'dashboard';
    var id = raw.split(/[/?]/)[0];
    if (id === 'dashboard_tg') {
      return 'dashboard';
    }
    var allowed = {
      dashboard: 1,
      channels: 1,
      tgchains: 1,
      channelimport: 1,
      autoposts: 1,
      integrations: 1,
      antispam: 1,
      comments: 1,
      users: 1,
      logs: 1,
      ailog: 1,
      backup: 1,
      settings: 1,
    };
    return allowed[id] ? id : 'dashboard';
  }

  function navigate(route) {
    if (location.hash.replace(/^#/, '') !== route) {
      location.hash = route;
    } else {
      handleRoute();
    }
  }

  function setSidebarActive() {
    qsa('#sidebarNav .nav-item').forEach(function (btn) {
      btn.classList.toggle('active', (btn.getAttribute('data-route') || '') === currentRoute);
    });
  }

  function renderSidebar() {
    var nav = qs('#sidebarNav');
    if (!nav) return;
    if (sidebarRendered) {
      setSidebarActive();
      return;
    }
    var html = '';
    NAV.forEach(function (g) {
      html += '<p class="nav-group-label">' + esc(g.group) + '</p>';
      g.items.forEach(function (it) {
        html +=
          '<button type="button" class="nav-item' +
          (currentRoute === it.id ? ' active' : '') +
          '" data-route="' +
          esc(it.id) +
          '">' +
          '<i data-lucide="' +
          esc(it.icon) +
          '"></i>' +
          esc(it.label) +
          (it.badge
            ? '<span class="nav-badge">' + esc(it.badge) + '</span>'
            : '') +
          '</button>';
      });
    });
    nav.innerHTML = html;
    qsa('.nav-item', nav).forEach(function (btn) {
      btn.addEventListener('click', function () {
        navigate(btn.getAttribute('data-route') || 'dashboard');
        closeSidebarMobile();
      });
    });
    sidebarRendered = true;
    refreshIcons(nav);
  }

  function setPageTitle() {
    var meta = PAGE_META[currentRoute] || { title: PAGE_TITLES[currentRoute] || 'Панель', group: '', desc: '' };
    var t = qs('#pageTitle');
    if (t) t.textContent = meta.title;
    var sub = qs('#pageSubtitle');
    if (sub) sub.textContent = meta.desc || '';
    var bc = qs('#pageBreadcrumb');
    if (bc) {
      if (meta.group && meta.group !== meta.title) {
        bc.innerHTML =
          '<span class="breadcrumb-group">' +
          esc(meta.group) +
          '</span><span class="breadcrumb-sep">/</span><span class="breadcrumb-current">' +
          esc(meta.title) +
          '</span>';
      } else {
        bc.innerHTML = '<span class="breadcrumb-current">' + esc(meta.title) + '</span>';
      }
    }
    document.title = meta.title + ' — CommentBot';
  }

  function closeSidebarMobile() {
    var sidebar = qs('#sidebar');
    var overlay = qs('#sidebarOverlay');
    if (sidebar) sidebar.classList.remove('open');
    if (overlay) overlay.classList.remove('visible');
  }

  function openSidebarMobile() {
    var sidebar = qs('#sidebar');
    var overlay = qs('#sidebarOverlay');
    if (sidebar) sidebar.classList.add('open');
    if (overlay) overlay.classList.add('visible');
  }

  function sectionHead(title, desc) {
    return (
      '<div class="content-block-head"><div><h3>' +
      esc(title) +
      '</h3>' +
      (desc ? '<p class="block-desc">' + esc(desc) + '</p>' : '') +
      '</div></div>'
    );
  }

  function emptyState(iconName, title, desc, btnHtml) {
    return (
      '<div class="empty-state">' +
      '<i data-lucide="' +
      esc(iconName) +
      '" style="width:40px;height:40px;opacity:0.35"></i>' +
      '<h3>' +
      esc(title) +
      '</h3>' +
      '<p>' +
      esc(desc) +
      '</p>' +
      (btnHtml || '') +
      '</div>'
    );
  }

  function skeletonPage(rows) {
    var n = rows || 4;
    var cards = '';
    for (var i = 0; i < (n > 4 ? 4 : n); i++) {
      cards +=
        '<div class="metric-card"><div class="skeleton skeleton-text" style="width:55%;margin-bottom:0.5rem"></div><div class="skeleton skeleton-title"></div></div>';
    }
    return (
      '<div class="metrics-grid">' +
      cards +
      '</div>' +
      '<div class="panel"><div class="skeleton skeleton-text"></div><div class="skeleton skeleton-text" style="width:80%"></div><div class="skeleton skeleton-text" style="width:60%"></div></div>'
    );
  }

  function setTopbarActions(html) {
    var el = qs('#topbarActions');
    if (el) el.innerHTML = html || '';
    refreshIcons();
  }

  function activityIconName(type) {
    switch (type) {
      case 'new_subscriber':
        return 'user-plus';
      case 'new_comment':
        return 'message-square';
      case 'new_post_button':
        return 'pointer';
      case 'admin_reply':
        return 'reply';
      case 'channel_added':
        return 'radio';
      case 'channel_removed':
        return 'slash';
      case 'antispam_block':
        return 'shield-off';
      default:
        return 'activity';
    }
  }

  function fmtNum(n) {
    if (n == null || !Number.isFinite(Number(n))) return '—';
    return Number(n).toLocaleString('ru-RU');
  }

  function fmtPct(n) {
    if (n == null || !Number.isFinite(Number(n))) return '—';
    return (Math.round(Number(n) * 10) / 10).toLocaleString('ru-RU') + '%';
  }

  function fmtDate(value) {
    if (!value) return '—';
    var t = Date.parse(value);
    if (!Number.isFinite(t)) return String(value);
    return new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
  }


  function formatRelativeTime(iso) {
    if (!iso) return '—';
    var t = Date.parse(iso);
    if (!Number.isFinite(t)) return String(iso);
    var diff = Date.now() - t;
    var sec = Math.floor(diff / 1000);
    if (sec < 45) return 'только что';
    var min = Math.floor(sec / 60);
    if (min < 60) return min + ' мин назад';
    var hr = Math.floor(min / 60);
    if (hr < 24) return hr + ' ч назад';
    var day = Math.floor(hr / 24);
    if (day === 1) return 'вчера';
    if (day < 7) return day + ' дн назад';
    return new Date(t).toLocaleString('ru-RU', {
      day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
    });
  }

  function renderHomeBotLauncher() {
    var tgUrl = 'https://t.me/commentvmax_bot';
    var maxUrl = 'https://max.ru/id683003981770_bot';
    return (
      '<section class="home-bot-launcher">' +
      '<div class="home-bot-launcher-head">' +
      '<h2 class="home-bot-launcher-title">Боты CommentBot</h2>' +
      '<p class="home-bot-launcher-sub muted">Откройте нужную платформу — управление каналами и комментариями в одном месте.</p>' +
      '</div>' +
      '<div class="home-bot-grid">' +
      '<a class="home-bot-card home-bot-card--tg" target="_blank" rel="noopener noreferrer" href="' +
      esc(tgUrl) +
      '">' +
      '<div class="home-bot-card-top">' +
      '<span class="home-bot-platform tg">Telegram</span>' +
      '<i data-lucide="send"></i></div>' +
      '<div class="home-bot-card-title">@commentvmax_bot</div>' +
      '<p class="home-bot-card-desc">Уведомления админам, TG-каналы и переход к комментариям из Telegram.</p>' +
      '<span class="home-bot-card-cta">Открыть в Telegram <i data-lucide="external-link"></i></span>' +
      '</a>' +
      '<a class="home-bot-card home-bot-card--max" target="_blank" rel="noopener noreferrer" href="' +
      esc(maxUrl) +
      '">' +
      '<div class="home-bot-card-top">' +
      '<span class="home-bot-platform max">MAX</span>' +
      '<i data-lucide="layout-dashboard"></i></div>' +
      '<div class="home-bot-card-title">MAX CommentBot</div>' +
      '<p class="home-bot-card-desc">Комментарии к постам MAX-каналов, мини-приложение и ответы администраторов.</p>' +
      '<span class="home-bot-card-cta">Открыть в MAX <i data-lucide="external-link"></i></span>' +
      '</a></div></section>'
    );
  }

  function renderDashPlatformHeading(platform, title, subtitle) {
    var badgeClass = platform === 'telegram' ? 'tg' : 'max';
    var badgeLabel = platform === 'telegram' ? 'Telegram' : 'MAX';
    return (
      '<div class="dash-platform-head">' +
      '<h2 class="dash-platform-title"><span class="dash-platform-badge ' +
      esc(badgeClass) +
      '">' +
      esc(badgeLabel) +
      '</span>' +
      esc(title) +
      '</h2>' +
      (subtitle ? '<p class="dash-platform-sub muted">' + esc(subtitle) + '</p>' : '') +
      '</div>'
    );
  }

  function sparklineSvg(values) {
    if (!values || values.length < 2) return '';
    var max = 1;
    values.forEach(function (v) {
      if (v > max) max = v;
    });
    var w = 120;
    var h = 36;
    var step = w / (values.length - 1);
    var pts = values.map(function (v, i) {
      return (i * step).toFixed(1) + ',' + (h - 3 - (v / max) * (h - 6)).toFixed(1);
    });
    var area = '0,' + h + ' ' + pts.join(' ') + ' ' + w + ',' + h;
    return (
      '<svg class="spark" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true">' +
      '<polygon points="' + area + '" class="spark-area"/>' +
      '<polyline points="' + pts.join(' ') + '" class="spark-line"/></svg>'
    );
  }

  function kpiCard(o) {
    var tag = o.route ? 'button' : 'div';
    var html =
      '<' + tag + (o.route ? ' type="button" data-kpi-route="' + esc(o.route) + '"' : '') +
      ' class="kpi-card' + (o.tone ? ' kpi-card--' + esc(o.tone) : '') + (o.route ? ' is-link' : '') + '">';
    html += '<div class="kpi-head"><span class="kpi-icon"><i data-lucide="' + esc(o.icon) + '"></i></span>';
    html += '<span class="kpi-label">' + esc(o.label) + '</span></div>';
    html += '<div class="kpi-body"><div class="kpi-value">' + esc(o.value) + '</div>';
    if (o.spark) html += sparklineSvg(o.spark);
    html += '</div>';
    html += '<div class="kpi-sub">';
    if (o.delta) html += '<span class="kpi-delta">' + esc(o.delta) + '</span> ';
    html += esc(o.sub || '') + '</div>';
    html += '</' + tag + '>';
    return html;
  }

  function attentionItems(d) {
    var totals = d.totals || {};
    var items = [];
    (d.channels || [])
      .filter(function (c) { return (c.unanswered_count || 0) > 0; })
      .sort(function (a, b) { return (b.unanswered_count || 0) - (a.unanswered_count || 0); })
      .slice(0, 4)
      .forEach(function (c) {
        items.push({
          tone: 'warn',
          icon: 'message-circle-warning',
          title: c.title || 'Канал ' + c.chat_id,
          meta: 'Комментарии ждут ответа',
          count: c.unanswered_count,
          action: 'comments',
          chatId: c.chat_id,
        });
      });
    (d.channels || [])
      .filter(function (c) { return c.status === 'pending'; })
      .forEach(function (c) {
        items.push({
          tone: 'danger',
          icon: 'shield-alert',
          title: c.title || 'Канал ' + c.chat_id,
          meta: 'Боту не выданы права администратора — новые посты не обрабатываются',
          count: null,
          action: 'channel',
          chatId: c.chat_id,
        });
      });
    if ((totals.restricted_users || 0) > 0) {
      items.push({
        tone: 'muted',
        icon: 'user-x',
        title: 'Ограниченные пользователи',
        meta: 'Не могут открыть комментарии',
        count: totals.restricted_users,
        action: 'restricted',
        chatId: null,
      });
    }
    return items;
  }

  function renderAttentionPanel(d) {
    var items = attentionItems(d);
    var html = '<section class="panel dash-panel attention-panel">';
    html += '<div class="dash-panel-head"><h3>Требует внимания</h3>';
    if (items.length) html += '<span class="count-pill">' + esc(String(items.length)) + '</span>';
    html += '</div>';
    if (!items.length) {
      html +=
        '<div class="attention-empty"><i data-lucide="check-circle-2"></i><div><strong>Всё под контролем</strong><p>Нет комментариев без ответа и каналов без прав.</p></div></div>';
    } else {
      html += '<div class="attention-list">';
      items.forEach(function (it) {
        html +=
          '<button type="button" class="attention-row attention-row--' + esc(it.tone) + '" data-attention="' + esc(it.action) + '"' +
          (it.chatId != null ? ' data-chat-id="' + esc(String(it.chatId)) + '"' : '') + '>';
        html += '<span class="attention-row-icon"><i data-lucide="' + esc(it.icon) + '"></i></span>';
        html += '<span class="attention-row-body"><span class="attention-row-title">' + esc(it.title) + '</span>';
        html += '<span class="attention-row-meta">' + esc(it.meta) + '</span></span>';
        if (it.count != null) html += '<span class="attention-row-count">' + esc(fmtNum(it.count)) + '</span>';
        html += '<i data-lucide="chevron-right" class="attention-row-go"></i></button>';
      });
      html += '</div>';
    }
    html += '</section>';
    return html;
  }

  function renderActivityChart(ts, totals, periodLabel) {
    var maxC = 0;
    ts.forEach(function (pt) {
      maxC = Math.max(maxC, pt.comments || 0);
    });
    var scaleMax = maxC > 0 ? maxC : 1;
    var labelEvery = ts.length > 14 ? Math.ceil(ts.length / 10) : 1;
    var html = '<section class="panel dash-panel chart-panel">';
    html += '<div class="dash-panel-head"><div><h3>Комментарии по дням</h3>';
    html +=
      '<p class="dash-panel-sub">' + esc(fmtNum(totals.comments_in_period)) + ' комментариев и ' +
      esc(fmtNum(totals.posts_in_period)) + ' постов · ' + esc(periodLabel) + '</p></div></div>';
    if (!ts.length) {
      html += '<p class="muted">Нет данных за период</p></section>';
      return html;
    }
    html += '<div class="bar-chart"><div class="bar-chart-grid"><span>' + esc(fmtNum(maxC)) + '</span><span>' +
      esc(fmtNum(Math.round(maxC / 2))) + '</span><span>0</span></div><div class="bar-chart-bars">';
    ts.forEach(function (pt, i) {
      var c = pt.comments || 0;
      var hPct = Math.max(c > 0 ? 3 : 0, Math.round((c / scaleMax) * 100));
      var date = String(pt.date || '');
      var label = date.slice(8, 10) + '.' + date.slice(5, 7);
      html += '<div class="bar-col" title="' + esc(label + ': ' + c + ' комм., ' + (pt.posts || 0) + ' постов') + '">';
      html += '<div class="bar-track-v"><div class="bar-v" style="height:' + esc(String(hPct)) + '%">' +
        (ts.length <= 14 && c > 0 ? '<span class="bar-v-val">' + esc(fmtNum(c)) + '</span>' : '') + '</div></div>';
      html += '<span class="bar-lbl">' + (i % labelEvery === 0 || i === ts.length - 1 ? esc(label) : '') + '</span>';
      html += '</div>';
    });
    html += '</div></div></section>';
    return html;
  }

  function renderEffectivenessPanel(eff, periodLabel) {
    var score = Number(eff.score) || 0;
    var rows = [
      { label: 'Ответы админов', val: eff.reply_rate || 0, text: fmtPct(eff.reply_rate || 0), hint: 'доля комментариев с ответом' },
      { label: 'Охват каналов', val: eff.coverage_rate || 0, text: fmtPct(eff.coverage_rate || 0), hint: 'каналы, где есть комментарии' },
      { label: 'Активация', val: eff.activation_rate || 0, text: fmtPct(eff.activation_rate || 0), hint: 'подписчики, которые комментируют' },
      {
        label: 'Комментариев на пост',
        val: Math.min(100, (eff.engagement_rate || 0) * 25),
        text: (Math.round((eff.engagement_rate || 0) * 10) / 10).toLocaleString('ru-RU'),
        hint: 'в среднем',
      },
    ];
    var html = '<section class="panel dash-panel eff-panel">';
    html += '<div class="dash-panel-head"><h3>Эффективность</h3><span class="eff-grade ' + esc(eff.grade || 'fair') + '">' +
      esc(eff.label || '') + '</span></div>';
    html += '<div class="eff-compact"><div class="eff-ring" style="--pct:' + esc(String(Math.min(100, Math.max(0, score)))) +
      '"><span class="eff-score">' + esc(String(Math.round(score))) + '</span></div>';
    html += '<p class="eff-caption">Индекс из 100 за ' + esc(periodLabel) + '</p></div>';
    html += '<div class="eff-rows">';
    rows.forEach(function (r) {
      html += '<div class="eff-row"><div class="eff-row-top"><span>' + esc(r.label) + '</span><strong>' + esc(r.text) + '</strong></div>';
      html += '<div class="eff-row-track"><div class="eff-row-fill" style="width:' + esc(String(Math.min(100, Math.max(0, r.val)))) + '%"></div></div>';
      html += '<span class="eff-row-hint">' + esc(r.hint) + '</span></div>';
    });
    html += '</div></section>';
    return html;
  }

  function renderDashChannelsTable(chans) {
    var html = '<section class="panel dash-panel panel-flush-x">';
    html += '<div class="dash-panel-head"><div><h3>Каналы</h3><p class="dash-panel-sub">Отсортированы по активности за период. Нажмите на строку, чтобы открыть канал.</p></div></div>';
    if (!chans.length) {
      html += emptyState('radio', 'Каналы не подключены', 'Добавьте бота администратором в канал MAX — он появится здесь.') + '</section>';
      return html;
    }
    html += '<div class="table-wrap"><table class="data-table"><thead><tr>';
    html += '<th>Канал</th><th class="num">Комментарии</th><th class="num">Без ответа</th><th class="num">Ответы</th><th class="num">Посты</th><th>Активность</th>';
    html += '</tr></thead><tbody>';
    chans.forEach(function (c) {
      var title = c.title || 'Канал ' + c.chat_id;
      var unanswered = c.unanswered_count || 0;
      html += '<tr class="is-link" data-open-channel="' + esc(String(c.chat_id)) + '">';
      html += '<td><div class="cell-channel">' + channelAvatarHtml(c.avatar_url, title, 'table-avatar') +
        '<div class="cell-channel-text"><span class="cell-title">' + esc(title) + '</span>' +
        (c.status === 'pending'
          ? '<span class="status-chip status-chip--warn">Нет прав</span>'
          : '<span class="status-chip status-chip--ok">Активен</span>') +
        '</div></div></td>';
      html += '<td class="num"><strong>' + esc(fmtNum(c.comments_in_period)) + '</strong><span class="cell-sub">всего ' + esc(fmtNum(c.comment_count)) + '</span></td>';
      html += '<td class="num">' + (unanswered > 0
        ? '<span class="count-pill count-pill--warn">' + esc(fmtNum(unanswered)) + '</span>'
        : '<span class="cell-muted">0</span>') + '</td>';
      html += '<td class="num">' + esc(fmtPct(c.reply_rate)) + '</td>';
      html += '<td class="num">' + esc(fmtNum(c.posts_in_period)) + '<span class="cell-sub">всего ' + esc(fmtNum(c.post_count)) + '</span></td>';
      html += '<td class="cell-muted">' + esc(c.last_activity_at ? formatRelativeTime(c.last_activity_at) : '—') + '</td>';
      html += '</tr>';
    });
    html += '</tbody></table></div></section>';
    return html;
  }

  function renderActivityFeedPanel(events) {
    var html = '<section class="panel dash-panel"><div class="dash-panel-head"><h3>Лента событий</h3></div>';
    if (!events.length) {
      html += '<p class="muted">Событий пока нет</p></section>';
      return html;
    }
    html += '<div class="feed">';
    events.slice(0, 10).forEach(function (ev) {
      var label = ACTIVITY_LABELS[ev.type] || ev.type;
      html += '<div class="feed-item feed-item--' + esc(ev.type) + '"><span class="feed-icon"><i data-lucide="' + esc(activityIconName(ev.type)) + '"></i></span>';
      html += '<div class="feed-body"><div class="feed-title"><span>' + esc(label) + '</span><time title="' + esc(fmtDateTime(ev.timestamp)) + '">' +
        esc(formatRelativeTime(ev.timestamp)) + '</time></div>';
      if (ev.channel_name) html += '<div class="feed-meta">' + esc(ev.channel_name) + '</div>';
      if (ev.preview) html += '<div class="feed-preview">' + esc(truncateText(ev.preview, 140)) + '</div>';
      html += '</div></div>';
    });
    html += '</div></section>';
    return html;
  }

  function renderInsightsPanel(insights, funnel) {
    var html = '<section class="panel dash-panel"><div class="dash-panel-head"><h3>Аудитория</h3></div>';
    var steps = [
      { label: 'Подписчики бота', v: funnel.bot_subscribers },
      { label: 'Включили уведомления', v: funnel.notify_opt_ins },
      { label: 'Оставили комментарий', v: funnel.unique_commenters },
      { label: 'Открывали мини-приложение', v: funnel.miniapp_users },
    ];
    var top = Math.max(1, Number(funnel.bot_subscribers) || 0, Number(funnel.unique_commenters) || 0, Number(funnel.miniapp_users) || 0);
    html += '<div class="funnel-v2">';
    steps.forEach(function (s) {
      var pct = Math.round(((Number(s.v) || 0) / top) * 100);
      html += '<div class="funnel-v2-row"><div class="funnel-v2-top"><span>' + esc(s.label) + '</span><strong>' + esc(fmtNum(s.v)) + '</strong></div>';
      html += '<div class="funnel-v2-track"><div class="funnel-v2-fill" style="width:' + esc(String(pct)) + '%"></div></div></div>';
    });
    html += '</div>';
    if (insights.length) {
      html += '<h4 class="dash-subhead">Подсказки</h4><ul class="insights-v2">';
      insights.forEach(function (line) {
        html += '<li><i data-lucide="lightbulb"></i><span>' + esc(line) + '</span></li>';
      });
      html += '</ul>';
    }
    html += '</section>';
    return html;
  }

  function renderMaxDashboardSection(d, act, periodLabel) {
    var eff = d.effectiveness || {};
    var funnel = d.funnel || {};
    var totals = d.totals || {};
    var ts = d.timeseries || [];
    var chans = d.channels || [];
    var events = (act && act.events) || [];
    var commentsSeries = ts.map(function (p) { return p.comments || 0; });
    var subsSeries = ts.map(function (p) { return p.subscribers || 0; });
    var unanswered = totals.unanswered_comments || 0;
    var html = '<div class="dash-v2">';
    html += '<div class="kpi-grid">';
    html += kpiCard({
      icon: 'message-square',
      label: 'Комментарии',
      value: fmtNum(totals.comments_in_period),
      sub: 'за ' + periodLabel + ' · всего ' + fmtNum(totals.comments),
      spark: commentsSeries,
      route: 'comments',
    });
    html += kpiCard({
      icon: 'message-circle-warning',
      label: 'Ждут ответа',
      value: fmtNum(unanswered),
      sub: unanswered > 0 ? 'из них за период: ' + fmtNum(totals.unanswered_in_period) : 'все комментарии отвечены',
      tone: unanswered > 0 ? 'warn' : 'ok',
      route: 'comments-pending',
    });
    html += kpiCard({
      icon: 'reply',
      label: 'Доля ответов',
      value: fmtPct(eff.reply_rate || 0),
      sub: 'ответов админов: ' + fmtNum(totals.admin_replies_in_period),
    });
    html += kpiCard({
      icon: 'users',
      label: 'Подписчики бота',
      value: fmtNum(totals.bot_subscribers),
      delta: totals.subscribers_in_period ? '+' + fmtNum(totals.subscribers_in_period) : '',
      sub: 'за ' + periodLabel,
      spark: subsSeries,
      route: 'users',
    });
    html += '</div>';
    html += '<div class="dash-row dash-row--main">' + renderActivityChart(ts, totals, periodLabel) + renderAttentionPanel(d) + '</div>';
    html += renderDashChannelsTable(chans);
    html += '<div class="dash-row dash-row--triple">' +
      renderActivityFeedPanel(events) +
      renderInsightsPanel(eff.insights || [], funnel) +
      renderEffectivenessPanel(eff, periodLabel) +
      '</div>';
    html += '</div>';
    return html;
  }

  function openCommentsFor(chatId, status) {
    if (chatId != null) commentsChatId = Number(chatId);
    commentsStatusFilter = status || '';
    commentsQuery = '';
    navigate('comments');
  }

  function bindDashboardV2(root) {
    if (!root) return;
    qsa('[data-kpi-route]', root).forEach(function (el) {
      el.addEventListener('click', function () {
        var r = el.getAttribute('data-kpi-route');
        if (r === 'comments-pending') {
          openCommentsFor(null, 'pending');
        } else if (r === 'comments') {
          openCommentsFor(null, '');
        } else {
          navigate(r);
        }
      });
    });
    qsa('[data-attention]', root).forEach(function (el) {
      el.addEventListener('click', function () {
        var kind = el.getAttribute('data-attention');
        var chatId = el.getAttribute('data-chat-id');
        if (kind === 'comments') {
          openCommentsFor(chatId, 'pending');
        } else if (kind === 'channel') {
          selectedChannelId = Number(chatId);
          navigate('channels');
        } else if (kind === 'restricted') {
          usersFilterStatus = 'restricted';
          navigate('users');
        }
      });
    });
    qsa('[data-open-channel]', root).forEach(function (row) {
      row.addEventListener('click', function () {
        selectedChannelId = Number(row.getAttribute('data-open-channel'));
        navigate('channels');
      });
    });
  }

  function renderTelegramDashboardSection(data) {
    var totals = data.totals || {};
    var channels = data.channels || [];
    var recent = data.recent_forwarded || [];
    var html =
      '<section class="dash-platform-section dash-platform-section--tg">' +
      renderDashPlatformHeading(
        'telegram',
        'Метрики Telegram',
        'Каналы, администраторы и журнал пересылок TG → MAX.',
      ) +
      '<div class="dash-platform-body">';
        html += '<div class="stats-grid">';
        html +=
          '<div class="stat-card"><div class="label">Telegram каналы</div><div class="value">' +
          esc(fmtNum(totals.channels)) +
          '</div><div class="sub">бот админ: ' +
          esc(fmtNum(totals.channels_admin)) +
          '</div></div>';
        html +=
          '<div class="stat-card"><div class="label">Администраторы Telegram</div><div class="value">' +
          esc(fmtNum(totals.admins_total)) +
          '</div><div class="sub">запустили бота: ' +
          esc(fmtNum(totals.admins_started)) +
          '</div></div>';
        html +=
          '<div class="stat-card"><div class="label">Активные TG потоки</div><div class="value">' +
          esc(fmtNum(totals.flows_active)) +
          '</div><div class="sub">связки TG ↔ MAX</div></div>';
        html +=
          '<div class="stat-card"><div class="label">Последние пересылки</div><div class="value">' +
          esc(fmtNum(totals.forwarded_total)) +
          '</div><div class="sub">из журнала интеграций</div></div>';
        html += '</div>';
        html += '<h3>Telegram каналы</h3><div class="channel-cards">';
        channels.forEach(function (ch) {
          var admins = Array.isArray(ch.admins) ? ch.admins : [];
          html += '<div class="channel-card">';
          html +=
            '<div class="channel-card-title"><span class="channel-avatar">TG</span><span><strong>' +
            esc(ch.title || 'Telegram канал') +
            '</strong><span class="channel-card-meta mono">' +
            esc(ch.username || ch.id || '—') +
            '</span></span><span class="badge ' +
            (ch.botIsAdmin ? 'badge-active' : 'badge-pending') +
            '">' +
            esc(ch.botIsAdmin ? 'бот админ' : 'бот не админ') +
            '</span></div>';
          html +=
            '<div class="channel-card-meta">' +
            esc(telegramChatTypeLabel(ch.type)) +
            ' · ID ' +
            esc(String(ch.id || '')) +
            ' · админов: ' +
            esc(String(ch.admins_total || admins.length || 0)) +
            ' · запустили: ' +
            esc(String(ch.admins_started || 0)) +
            '</div>';
          if (admins.length) {
            html += '<ul class="muted" style="margin:8px 0 0 16px;padding:0">';
            admins.forEach(function (a) {
              html +=
                '<li style="list-style:disc">' +
                (a.started_bot ? '✅ ' : '⚠️ ') +
                esc(a.name || String(a.user_id)) +
                (a.username ? ' <span class="mono text-sm">' + esc(String(a.username)) + '</span>' : '') +
                (a.is_creator ? ' <span class="muted">(владелец)</span>' : '') +
                '</li>';
            });
            html += '</ul>';
          }
          html += '</div>';
        });
        if (!channels.length) {
          html +=
            '<p class="muted">Telegram каналы не найдены. <button type="button" class="btn btn-ghost btn-sm" data-route-jump="integrations">Подключить Telegram</button></p>';
        }
        html += '</div>';

        html += '<h3 class="mt-md">Журнал TG пересылок</h3><div class="activity-feed">';
        recent.forEach(function (ev) {
          html += '<div class="activity-item">';
          html += '<div class="activity-icon"><i data-lucide="arrow-right-left"></i></div>';
          html += '<div class="activity-body">';
          html +=
            '<div class="activity-title">' +
            esc((ev.fromPlatform || '?') + ' → ' + (ev.toPlatform || '?')) +
            '</div>';
          html +=
            '<div class="activity-meta">' +
            esc((ev.fromChannel || '—') + ' → ' + (ev.toChannel || '—')) +
            ' · ' +
            esc(formatRelativeTime(ev.forwardedAt)) +
            '</div>';
          if (ev.preview) {
            html += '<div class="activity-preview">' + esc(ev.preview) + '</div>';
          }
          html += '</div></div>';
        });
    if (!recent.length) {
      html += '<p class="muted">Пока нет событий Telegram пересылок</p>';
    }
    html += '</div></div></section>';
    return html;
  }

  function renderDashboard(showLoading) {
    var main = qs('#mainContent');
    if (!main) return;
    var seq = ++dashLoadSeq;
    if (showLoading !== false) {
      main.innerHTML = skeletonPage();
    }
    var periodLabel =
      dashPeriodDays === 0 ? 'всё время' : dashPeriodDays === 30 ? '30 дней' : '7 дней';
    var dashPath = '/dashboard?days=' + encodeURIComponent(String(dashPeriodDays));
    var tgPath = '/dashboard-telegram?days=' + encodeURIComponent(String(dashPeriodDays));

    Promise.all([getJson(dashPath), getJson('/activity?limit=20')])
      .then(function (parts) {
        if (seq !== dashLoadSeq || currentRoute !== 'dashboard') return;
        var d = parts[0];
        var act = parts[1];
        var html = renderMaxDashboardSection(d, act, periodLabel);
        html +=
          '<div id="dashTgSlot" class="dash-loading muted" style="padding:1rem 0">Загрузка метрик Telegram…</div>';
        html += renderHomeBotLauncher();
        main.innerHTML = html;
        bindDashboardV2(main);
        refreshIcons(main);

        getJson(tgPath)
          .then(function (tgData) {
            if (seq !== dashLoadSeq || currentRoute !== 'dashboard') return;
            var slot = qs('#dashTgSlot', main);
            if (!slot) return;
            slot.outerHTML = renderTelegramDashboardSection(tgData);
            bindRouteJumpButtons(main);
            refreshIcons(main);
          })
          .catch(function () {
            if (seq !== dashLoadSeq || currentRoute !== 'dashboard') return;
            var slot = qs('#dashTgSlot', main);
            if (slot) {
              slot.outerHTML =
                '<section class="dash-platform-section dash-platform-section--tg"><p class="muted">Метрики Telegram временно недоступны</p></section>';
            }
          });
      })
      .catch(function (err) {
        if (err && err.message === 'auth') return;
        if (seq !== dashLoadSeq || currentRoute !== 'dashboard') return;
        main.innerHTML =
          '<p class="muted">Не удалось загрузить дашборд: ' + esc(err.message || String(err)) + '</p>';
      });
  }

  function channelListItemHtml(c) {
    var active = c.chat_id === selectedChannelId;
    var title = c.title || 'Канал ' + c.chat_id;
    var commentsLabel =
      typeof c.comment_count === 'number' ? fmtNum(c.comment_count) + ' коммент.' : 'считаем…';
    var unanswered =
      typeof c.unanswered_count === 'number' && c.unanswered_count > 0
        ? ' · без ответа: ' + fmtNum(c.unanswered_count)
        : '';
    var html =
      '<button type="button" class="list-item list-item-channel' +
      (active ? ' active' : '') +
      '" data-cid="' +
      esc(String(c.chat_id)) +
      '">';
    html += '<div class="list-item-row">';
    html += channelAvatarHtml(c.avatar_url, title, 'list-avatar');
    html += '<div class="list-item-body">';
    html += '<div class="list-item-title">' + esc(title) + '</div>';
    html +=
      '<div class="list-item-sub">' +
      esc(c.status === 'pending' ? 'Ожидает прав' : 'Активен') +
      ' · ' +
      esc(commentsLabel) +
      esc(unanswered) +
      '</div>';
    html += '</div></div></button>';
    return html;
  }

  function channelListHtml() {
    if (channelsCache.length === 0) {
      return '<p class="muted" style="padding:0.5rem">Каналы не подключены</p>';
    }
    var html = '';
    channelsCache.forEach(function (c) {
      html += channelListItemHtml(c);
    });
    return html;
  }

  function bindChannelList(main) {
    qsa('.list-item-channel', main).forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectedChannelId = Number(btn.getAttribute('data-cid'));
        channelDetailTab = 'stats';
        channelSettingsEditing = false;
        channelAntispamEditing = false;
        qsa('.list-item-channel', main).forEach(function (item) {
          item.classList.toggle('active', Number(item.getAttribute('data-cid')) === selectedChannelId);
        });
        var slot = qs('#channelDetail', main);
        if (slot) {
          slot.innerHTML = '<div class="dash-loading muted">Загрузка…</div>';
        }
        loadChannelDetail(selectedChannelId);
      });
    });
  }

  function paintChannelsList(main, opts) {
    if (!main) main = qs('#mainContent');
    if (!main) return;
    var keepDetail = Boolean(opts && opts.keepDetail && qs('#channelDetail', main));
    if (keepDetail) {
      var list = qs('.split-list', main);
      if (list) {
        list.innerHTML = channelListHtml();
        bindChannelList(main);
      }
      return;
    }
    var html = '<div class="split-view"><div class="split-list">';
    html += channelListHtml();
    html += '</div><div class="split-detail" id="channelDetail">';
    if (!selectedChannelId) {
      html += '<p class="muted">Выберите канал слева</p>';
    } else {
      html += '<div class="dash-loading muted">Загрузка…</div>';
    }
    html += '</div></div>';
    main.innerHTML = html;
    bindChannelList(main);
    if (selectedChannelId) {
      loadChannelDetail(selectedChannelId);
    } else {
      refreshIcons(main);
    }
  }

  function applyChannelsPayload(data, light) {
    channelsCache = (data && data.channels) || [];
    channelsCacheLight = light;
    if (selectedChannelId && !channelsCache.some(function (c) { return c.chat_id === selectedChannelId; })) {
      selectedChannelId = null;
    }
  }

  function scheduleChannelsMetaRetry(seq) {
    if (channelsMetaRetryTimer) return;
    channelsMetaRetryTimer = setTimeout(function () {
      channelsMetaRetryTimer = null;
      if (currentRoute !== 'channels' || seq !== channelsLoadSeq) return;
      getJson('/channels')
        .then(function (data) {
          if (currentRoute !== 'channels' || seq !== channelsLoadSeq) return;
          applyChannelsPayload(data, false);
          paintChannelsList(qs('#mainContent'), { keepDetail: true });
        })
        .catch(function () {});
    }, 1400);
  }

  function renderChannels(forceReload) {
    var main = qs('#mainContent');
    if (!main) return;
    if (forceReload === false && channelsCache.length && !channelsCacheLight) {
      paintChannelsList(main);
      return;
    }
    var seq = ++channelsLoadSeq;
    if (!channelsCache.length || channelsCacheLight) {
      if (!qs('.split-view', main)) {
        main.innerHTML = skeletonPage();
      }
      getJson('/channels?summary=1')
        .then(function (data) {
          if (seq !== channelsLoadSeq || currentRoute !== 'channels') return;
          if (!channelsCacheLight && channelsCache.length) return;
          applyChannelsPayload(data, true);
          paintChannelsList(main);
        })
        .catch(function () {});
    } else if (!qs('.split-view', main)) {
      main.innerHTML = skeletonPage();
    }
    getJson('/channels')
      .then(function (data) {
        if (seq !== channelsLoadSeq || currentRoute !== 'channels') return;
        var keepDetail = Boolean(qs('#channelDetail .channel-detail-head', main));
        applyChannelsPayload(data, false);
        paintChannelsList(main, { keepDetail: keepDetail });
        if (data && data.meta_pending) {
          scheduleChannelsMetaRetry(seq);
        }
      })
      .catch(function (err) {
        if (err && err.message === 'auth') return;
        if (seq !== channelsLoadSeq || currentRoute !== 'channels') return;
        if (!qs('.split-view', main)) {
          main.innerHTML =
            '<p class="muted">Ошибка: ' + esc(err.message || String(err)) + '</p>';
        }
      });
  }

  function loadChannelAdminsTab(chatId, slot) {
    var host = qs('#chAdminsList', slot);
    if (!host) return;
    getJson('/channel/' + encodeURIComponent(String(chatId)) + '/admins')
      .then(function (data) {
        if (channelDetailTab !== 'admins' || selectedChannelId !== chatId) return;
        var admins = (data && data.admins) || [];
        if (!admins.length) {
          host.innerHTML = '<p class="muted">Не удалось получить список администраторов канала.</p>';
          return;
        }
        var html = '<div class="ch-admin-list">';
        admins.forEach(function (a) {
          var initials = String(a.name || '?').trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0); }).join('').toUpperCase() || '?';
          html += '<div class="ch-admin-row" data-user-id="' + esc(String(a.user_id)) + '">';
          html += '<div class="ch-admin-av">' + esc(initials) + '</div>';
          html += '<div class="ch-admin-meta"><div class="ch-admin-name">' + esc(a.name || ('ID ' + a.user_id)) + '</div>';
          html += '<div class="ch-admin-sub muted text-sm">' + (a.username ? '@' + esc(a.username) + ' · ' : '') + 'ID ' + esc(String(a.user_id)) + '</div></div>';
          if (a.is_owner) {
            html += '<span class="ch-admin-owner-badge">Создатель</span>';
          } else {
            html += '<div class="ch-admin-perm"><span class="ch-admin-perm-label">Может добавлять администраторов</span>';
            html += '<div class="switch' + (a.can_manage_admins ? ' on' : '') + '" role="switch" tabindex="0" aria-checked="' + (a.can_manage_admins ? 'true' : 'false') + '"></div></div>';
          }
          html += '</div>';
        });
        html += '</div>';
        host.innerHTML = html;
        qsa('.ch-admin-row', host).forEach(function (row) {
          var sw = qs('.switch', row);
          if (!sw) return;
          var userId = row.getAttribute('data-user-id');
          function flip() {
            if (sw.getAttribute('data-busy') === '1') return;
            var next = !sw.classList.contains('on');
            sw.classList.toggle('on', next);
            sw.setAttribute('aria-checked', next ? 'true' : 'false');
            sw.setAttribute('data-busy', '1');
            postJson('/channel/' + encodeURIComponent(String(chatId)) + '/admins/' + encodeURIComponent(String(userId)) + '/permissions', { can_manage_admins: next })
              .then(function () {
                showToast(next ? 'Право выдано' : 'Право снято', 'success');
              })
              .catch(function (e) {
                sw.classList.toggle('on', !next);
                sw.setAttribute('aria-checked', !next ? 'true' : 'false');
                showToast(e.message || 'Ошибка', 'error');
              })
              .then(function () {
                sw.removeAttribute('data-busy');
              });
          }
          sw.addEventListener('click', flip);
          sw.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              flip();
            }
          });
        });
      })
      .catch(function (e) {
        host.innerHTML = '<p class="muted">Ошибка: ' + esc((e && e.message) || String(e)) + '</p>';
      });
  }

  function loadChannelDetail(chatId) {
    var slot = qs('#channelDetail');
    if (!slot) return;
    getJson('/channel/' + encodeURIComponent(String(chatId)))
      .then(function (detail) {
        if (currentRoute !== 'channels' || selectedChannelId !== chatId) return;
        var ch = detail.channel || {};
        var settings = detail.settings || {};
        var channelTitle = ch.title || 'Канал ' + chatId;
        var statusLabel = ch.status === 'pending' ? 'Ожидает прав' : 'Активен';
        var html = '<div class="channel-detail-head flex-between mb-md">';
        html += '<div class="channel-detail-intro">';
        html += channelAvatarHtml(ch.avatar_url, channelTitle, 'channel-detail-avatar');
        html += '<div class="channel-detail-head-text">';
        html += '<h2 style="margin:0">' + esc(channelTitle) + '</h2>';
        html +=
          '<span class="channel-detail-status ' +
          esc(ch.status === 'pending' ? 'pending' : 'active') +
          '">' +
          esc(statusLabel) +
          '</span>';
        html += '</div></div>';
        html += '<div class="flex gap-sm">';
        html +=
          '<button type="button" class="btn btn-ghost btn-sm" id="btnRefreshBtns">Обновить кнопки</button>';
        html += '<span id="refreshButtonsStatus" class="muted text-sm" style="align-self:center"></span>';
        html +=
          '<button type="button" class="btn btn-danger btn-sm" id="btnRemoveChannel">Отключить</button>';
        html += '</div></div>';
        html += '<div class="tabs" id="chTabs">';
        html +=
          '<button type="button" class="tab' +
          (channelDetailTab === 'stats' ? ' active' : '') +
          '" data-tab="stats">Статистика</button>';
        html +=
          '<button type="button" class="tab' +
          (channelDetailTab === 'settings' ? ' active' : '') +
          '" data-tab="settings">Настройки</button>';
        html +=
          '<button type="button" class="tab' +
          (channelDetailTab === 'antispam' ? ' active' : '') +
          '" data-tab="antispam">Антиспам</button>';
        html +=
          '<button type="button" class="tab' +
          (channelDetailTab === 'admins' ? ' active' : '') +
          '" data-tab="admins">Администраторы</button>';
        html += '</div>';
        if (channelDetailTab === 'stats') {
          var chUnanswered = Number(ch.unanswered_count) || 0;
          html += '<div class="kpi-grid kpi-grid--compact">';
          html += kpiCard({ icon: 'users', label: 'Подписчики', value: fmtNum(ch.subscribers), sub: 'в канале MAX' });
          html += kpiCard({ icon: 'file-text', label: 'Посты', value: fmtNum(ch.post_count), sub: 'с подключения бота' });
          html += kpiCard({ icon: 'message-square', label: 'Комментарии', value: fmtNum(ch.comment_count), sub: 'открыть все', route: 'ch-comments' });
          html += kpiCard({
            icon: 'message-circle-warning',
            label: 'Без ответа',
            value: fmtNum(chUnanswered),
            sub: chUnanswered > 0 ? 'перейти к ответам' : 'все отвечены',
            tone: chUnanswered > 0 ? 'warn' : 'ok',
            route: chUnanswered > 0 ? 'ch-comments-pending' : '',
          });
          html += '</div>';
          html += '<p class="ch-added">Канал подключён ' + esc(fmtDate(ch.date_added)) + '</p>';
          html += '<h3 class="section-title">Последние комментарии</h3>';
          html += renderRecentComments(detail.recent_comments || []);
        } else if (channelDetailTab === 'settings') {
          html += renderChannelSettingsPanel(settings, channelSettingsEditing);
        } else if (channelDetailTab === 'admins') {
          html +=
            '<div class="ch-admins-tab"><p class="muted text-sm mb-sm">Администраторы канала в MAX. Включите право «Может добавлять администраторов» — тогда этот человек увидит канал в мини-приложении, список админов и ссылку-приглашение. Создатель канала управляет администраторами всегда.</p><div id="chAdminsList"><p class="muted">Загрузка…</p></div></div>';
        } else {
          html += renderChannelAntispamPanel(settings, channelAntispamEditing);
        }
        slot.innerHTML = html;
        if (ch.meta_pending && channelDetailTab === 'stats' && channelDetailMetaRetryFor !== chatId) {
          channelDetailMetaRetryFor = chatId;
          setTimeout(function () {
            if (currentRoute !== 'channels' || selectedChannelId !== chatId || channelDetailTab !== 'stats') return;
            loadChannelDetail(chatId);
          }, 1400);
        }
        qsa('[data-kpi-route]', slot).forEach(function (el) {
          el.addEventListener('click', function () {
            openCommentsFor(chatId, el.getAttribute('data-kpi-route') === 'ch-comments-pending' ? 'pending' : '');
          });
        });
        qsa('#chTabs .tab', slot).forEach(function (t) {
          t.addEventListener('click', function () {
            var nextTab = t.getAttribute('data-tab') || 'stats';
            if (nextTab !== channelDetailTab) {
              channelSettingsEditing = false;
              channelAntispamEditing = false;
            }
            channelDetailTab = nextTab;
            loadChannelDetail(chatId);
          });
        });
        if (channelDetailTab === 'admins') {
          loadChannelAdminsTab(chatId, slot);
        }
        var btnRef = qs('#btnRefreshBtns', slot);
        var refreshStatusEl = qs('#refreshButtonsStatus', slot);
        function setRefreshStatus(text, isError) {
          if (!refreshStatusEl) return;
          refreshStatusEl.textContent = text || '';
          refreshStatusEl.style.color = isError ? '#ef4444' : '';
        }
        if (btnRef) {
          btnRef.addEventListener('click', function () {
            btnRef.disabled = true;
            var prevText = btnRef.textContent;
            btnRef.textContent = 'Обновляем...';
            setRefreshStatus('Проверяем посты и восстанавливаем ссылки…', false);
            postJson('/refresh-buttons', { chat_id: chatId })
              .then(function (r) {
                var created = r && typeof r.created === 'number' ? r.created : 0;
                var refreshed = r && typeof r.refreshed === 'number' ? r.refreshed : 0;
                var failed = r && typeof r.failed === 'number' ? r.failed : 0;
                var fetched = r && typeof r.messages_fetched === 'number' ? r.messages_fetched : 0;
                var postsInDb = r && typeof r.posts_in_db === 'number' ? r.posts_in_db : 0;
                var restoredFromLogs =
                  r && typeof r.restored_from_logs === 'number' ? r.restored_from_logs : 0;
                var diagSignals =
                  r && r.diagnostics && typeof r.diagnostics.signals_total === 'number'
                    ? r.diagnostics.signals_total
                    : 0;
                if (fetched === 0 && postsInDb === 0) {
                  setRefreshStatus('Не удалось получить сообщения канала', true);
                  showToast('Сообщения канала не получены — проверьте права бота', 'error');
                  return;
                }
                if (created === 0 && refreshed === 0) {
                  var errHint =
                    failed > 0
                      ? 'ошибок при привязке: ' + failed
                      : 'нет прав или только служебные сообщения';
                  showToast(
                    'Кнопки не обновлены (' +
                      errHint +
                      '). В базе ' +
                      postsInDb +
                      ' постов, просмотрено ' +
                      fetched +
                      ' сообщ.',
                    'error',
                  );
                  setRefreshStatus('Кнопки не обновлены: ' + errHint, true);
                  return;
                }
                showToast(
                  'Готово: ' +
                    created +
                    ' новых, ' +
                    refreshed +
                    ' обновлено (в базе ' +
                    postsInDb +
                    ' постов, просмотрено ' +
                    fetched +
                    ' сообщ., восстановлено по диагностике ' +
                    restoredFromLogs +
                    ', сигналов в логах ' +
                    diagSignals +
                    ')',
                  'success',
                );
                setRefreshStatus(
                  'Готово: обновлено ' + refreshed + ', новых ' + created + ', восстановлено ' + restoredFromLogs,
                  false,
                );
                loadChannelDetail(chatId);
              })
              .catch(function (e) {
                var msg = e && e.message ? e.message : 'неизвестно';
                if (msg === 'Failed to fetch') {
                  msg = 'Нет ответа от сервера. Проверьте, что бот запущен и /api/admin доступен.';
                } else if (msg === 'The operation was aborted.') {
                  msg = 'Запрос выполнялся слишком долго и был прерван. Повторите ещё раз.';
                }
                setRefreshStatus('Ошибка: ' + msg, true);
                showToast(msg, 'error');
              })
              .finally(function () {
                btnRef.disabled = false;
                btnRef.textContent = prevText || 'Обновить кнопки';
              });
          });
        }
        var btnRm = qs('#btnRemoveChannel', slot);
        if (btnRm) {
          btnRm.addEventListener('click', function () {
            showConfirm(
              'Отключить канал?',
              'CommentBot покинет канал, все данные (посты, комментарии, привязки) будут удалены. Администраторам канала придёт уведомление. Продолжить?',
              function () {
                postJson('/remove-channel', { chat_id: chatId })
                  .then(function () {
                    showToast('Канал отключён', 'success');
                    selectedChannelId = null;
                    channelsCache = [];
                    channelsCacheLight = false;
                    renderChannels(true);
                  })
                  .catch(function (e) {
                    showToast(e.message || 'Ошибка', 'error');
                  });
              },
            );
          });
        }
        var btnEditSettings = qs('#btnEditChannelSettings', slot);
        if (btnEditSettings) {
          btnEditSettings.addEventListener('click', function () {
            channelSettingsEditing = true;
            loadChannelDetail(chatId);
          });
        }
        var btnCancelSettings = qs('#btnCancelChannelSettings', slot);
        if (btnCancelSettings) {
          btnCancelSettings.addEventListener('click', function () {
            channelSettingsEditing = false;
            loadChannelDetail(chatId);
          });
        }
        var setRoot = qs('#chSettingsForm', slot);
        if (setRoot) {
          bindToggleRows(setRoot, null);
          var save = qs('#btnSaveChannel', slot);
          if (save) {
            save.addEventListener('click', function () {
              showConfirm(
                'Сохранить настройки?',
                'Изменения будут применены к каналу.',
                function () {
                  var sw = readSwitches(setRoot);
                  var body = {
                    button_text: (qs('#f_btn_text', slot) && qs('#f_btn_text', slot).value) || '',
                    welcome_message: (qs('#f_welcome', slot) && qs('#f_welcome', slot).value) || '',
                    notify_admin: !!sw.notify_admin,
                    show_reactions: !!sw.show_reactions,
                    moderation_mode: !!sw.moderation_mode,
                  };
                  postJson('/channel/' + encodeURIComponent(String(chatId)) + '/settings', body)
                    .then(function () {
                      showToast('Сохранено', 'success');
                      channelSettingsEditing = false;
                      loadChannelDetail(chatId);
                    })
                    .catch(function (e) {
                      showToast(e.message || 'Ошибка', 'error');
                    });
                },
              );
            });
          }
        }
        var btnEditAntispam = qs('#btnEditChannelAntispam', slot);
        if (btnEditAntispam) {
          btnEditAntispam.addEventListener('click', function () {
            channelAntispamEditing = true;
            loadChannelDetail(chatId);
          });
        }
        var btnCancelAntispam = qs('#btnCancelChannelAntispam', slot);
        if (btnCancelAntispam) {
          btnCancelAntispam.addEventListener('click', function () {
            channelAntispamEditing = false;
            loadChannelDetail(chatId);
          });
        }
        var asRoot = qs('#chAntispamForm', slot);
        if (asRoot) {
          bindToggleRows(asRoot, null);
          var wrap = qs('#chStopwords', slot);
          if (wrap) {
            bindTagsInput(wrap, settings.stopwords || [], function () {});
          }
          var saveAs = qs('#btnSaveAntispamCh', slot);
          if (saveAs) {
            saveAs.addEventListener('click', function () {
              showConfirm(
                'Сохранить антиспам?',
                'Правила будут применены к каналу.',
                function () {
                  var sw2 = readSwitches(asRoot);
                  var tags = [];
                  if (wrap) {
                    qsa('.tag', wrap).forEach(function (tg) {
                      var txt = tg.firstChild;
                      if (txt && txt.nodeType === 3) tags.push(String(txt.textContent || '').trim());
                    });
                  }
                  postJson('/antispam/channel/' + encodeURIComponent(String(chatId)), {
                    stopwords: tags,
                    block_links: !!sw2.block_links,
                    flood_protection: !!sw2.flood_protection,
                    auto_mute: !!sw2.auto_mute,
                  })
                    .then(function () {
                      showToast('Сохранено', 'success');
                      channelAntispamEditing = false;
                      loadChannelDetail(chatId);
                    })
                    .catch(function (e) {
                      showToast(e.message || 'Ошибка', 'error');
                    });
                },
              );
            });
          }
        }
        refreshIcons();
      })
      .catch(function (err) {
        if (err && err.message === 'auth') return;
        slot.innerHTML = '<p class="muted">Ошибка загрузки канала</p>';
      });
  }

  function lookupTgChatByKey(key) {
    var raw = String(key || '').trim().replace(/^@/, '');
    if (!raw) return null;
    return (
      (tgLinkedChatsCache || []).find(function (ch) {
        return String(ch.id) === raw || (ch.username && ch.username.replace(/^@/, '') === raw);
      }) || null
    );
  }

  function lookupMaxChatById(id) {
    var n = String(id || '').trim();
    if (!n) return null;
    return (maxLinkedChatsCache || []).find(function (ch) {
      return String(ch.id) === n;
    });
  }

  function tgChainTgDisplayName(chainOrKey) {
    var key = chainOrKey;
    var title = '';
    var sub = '';
    if (chainOrKey && typeof chainOrKey === 'object') {
      var c = chainOrKey;
      key = c.tg_channel_id || (c.tg_username ? '@' + c.tg_username : '');
      var hit = lookupTgChatByKey(key);
      title = hit ? hit.title : c.tg_username ? '@' + c.tg_username : String(key || 'Telegram');
      sub = c.tg_channel_id ? 'ID ' + c.tg_channel_id : hit && hit.username ? hit.username : '';
    } else {
      var ch = lookupTgChatByKey(key);
      title = ch ? ch.title : key ? (String(key).startsWith('-') ? 'Канал ' + key : '@' + key) : '—';
      sub = ch ? ch.username || 'ID ' + ch.id : '';
    }
    return { title: title, sub: sub };
  }

  function tgChainMaxDisplayName(chainOrId) {
    var id = chainOrId;
    var title = '';
    var sub = '';
    if (chainOrId && typeof chainOrId === 'object') {
      id = chainOrId.max_chat_id;
      title = chainOrId.max_title || String(id);
      sub = 'ID ' + id;
    } else {
      var ch = lookupMaxChatById(id);
      title = ch ? ch.title : id ? String(id) : '—';
      sub = id ? 'ID ' + id : '';
    }
    return { title: title, sub: sub };
  }

  function updateTgChainPairPreview(root) {
    var el = qs('#tc_pair_preview', root);
    if (!el) return;
    var tgRaw = readTelegramChannelPick('tc_tg_select', 'tc_tg_manual', root);
    var maxId = qs('#tc_max', root) ? qs('#tc_max', root).value : '';
    if (!tgRaw || !maxId) {
      el.className = 'tg-chain-pair-live is-empty';
      el.innerHTML =
        'Выберите <strong>канал Telegram</strong> (откуда) и <strong>канал MAX</strong> (куда публиковать посты).';
      return;
    }
    var tg = tgChainTgDisplayName(tgRaw);
    var mx = tgChainMaxDisplayName(maxId);
    el.className = 'tg-chain-pair-live';
    el.innerHTML =
      'Пара: <strong>' +
      esc(tg.title) +
      '</strong> → <strong>' +
      esc(mx.title) +
      '</strong>. Новые посты в Telegram сразу появятся в MAX.';
  }

  function readTagsFromWrap(wrap) {
    if (!wrap) return [];
    if (typeof wrap.__tagsGet === 'function') {
      return wrap.__tagsGet(true);
    }
    var tags = [];
    qsa('.tag', wrap).forEach(function (tg) {
      var text = '';
      for (var i = 0; i < tg.childNodes.length; i++) {
        var n = tg.childNodes[i];
        if (n.nodeType === 3) text += n.textContent || '';
        else if (n.nodeType === 1 && String(n.tagName || '').toUpperCase() !== 'BUTTON') {
          text += n.textContent || '';
        }
      }
      text = text.trim();
      if (text) tags.push(text);
    });
    var inp = qs('.tags-input', wrap);
    var pending = inp ? String(inp.value || '').trim() : '';
    if (pending && tags.indexOf(pending) === -1) tags.push(pending);
    return tags;
  }

  function updateTgChainCommentSyncVisibility(root) {
    var block = qs('#tc_comment_sync_block', root);
    if (!block) return;
    var row = qs('[data-toggle-key="forward_comments"]', root);
    var sw = row ? qs('.switch', row) : null;
    var on = sw && sw.classList.contains('on');
    block.classList.toggle('hidden', !on);
  }

  function tgChainDomId(chainId) {
    return String(chainId || '').replace(/-/g, '');
  }

  function buildCommentSyncMatchModeSelect(selectedMode, attrs) {
    var mode = selectedMode || 'contains';
    var attrStr = attrs ? ' ' + attrs : '';
    var modes = [
      { value: 'contains', label: 'Содержит фразу' },
      { value: 'equals', label: 'Точное совпадение (весь текст)' },
      { value: 'word', label: 'Отдельное слово' },
      { value: 'starts_with', label: 'Начинается с' },
      { value: 'ends_with', label: 'Заканчивается на' },
    ];
    var html =
      '<select class="input" data-chain-comment-match-mode' +
      attrStr +
      ' style="width:100%">';
    modes.forEach(function (m) {
      html +=
        '<option value="' +
        esc(m.value) +
        '"' +
        (mode === m.value ? ' selected' : '') +
        '>' +
        esc(m.label) +
        '</option>';
    });
    html += '</select>';
    return html;
  }

  function readCommentSyncMatchMode(root, selector) {
    var el = qs(selector || '[data-chain-comment-match-mode]', root);
    var value = el ? String(el.value || '').trim() : '';
    if (
      value === 'contains' ||
      value === 'equals' ||
      value === 'word' ||
      value === 'starts_with' ||
      value === 'ends_with'
    ) {
      return value;
    }
    return 'contains';
  }

  var commentSyncKeywordHelp =
    'Enter — добавить тег. Для одного слова можно задать свой режим префиксом: <code>=да</code> (точно), <code>#вопрос</code> (отдельное слово), <code>^привет</code> (начало), <code>$!</code> (конец), <code>~help</code> (содержит). Без слов переносятся все обычные комментарии.';

  function updateChainCardCommentSyncVisibility(card) {
    var sw = qs('[data-chain-comment-forward]', card);
    var fields = qs('[data-chain-comment-fields]', card);
    if (!sw || !fields) return;
    fields.classList.toggle('hidden', !sw.classList.contains('on'));
  }

  function renderTgChainCommentSettingsHtml(c, tgChats) {
    var sid = tgChainDomId(c.id);
    var kw = Array.isArray(c.comment_sync_keywords) ? c.comment_sync_keywords : [];
    var discVal = c.tg_discussion_chat_id ? String(c.tg_discussion_chat_id) : '';
    var html = '<details class="tg-chain-comment-settings">';
    html += '<summary>Комментарии TG → MAX';
    if (c.forward_comments) {
      html += ' · вкл';
      if (discVal) html += ' · чат ' + esc(discVal);
      if (kw.length) html += ' · ' + esc(String(kw.length)) + ' сл.';
      else html += ' · все';
    } else {
      html += ' · выкл';
    }
    html += '</summary>';
    html += '<div class="tg-chain-comment-sync">';
    html +=
      '<p class="muted text-sm" style="margin:0 0 10px;line-height:1.45">Без слов переносятся все комментарии из Telegram — они появляются в miniapp и в счётчике на кнопке в MAX. Если задать слова — обычные комментарии переносятся только при совпадении. Комментарии админа при фильтре — если он отвечает пользователю или если в MAX ещё нет комментариев.</p>';
    html +=
      '<label class="tg-chain-mini-toggle" style="margin-bottom:10px"><span>Синхронизировать комментарии</span><span class="switch' +
      (c.forward_comments ? ' on' : '') +
      '" data-chain-comment-forward role="switch" tabindex="0"></span></label>';
    html +=
      '<div data-chain-comment-fields' +
      (c.forward_comments ? '' : ' class="hidden"') +
      '>';
    var sendAsVal = c.tg_discussion_send_as === 'chat' ? 'chat' : 'channel';
    html +=
      '<div class="form-group"><label>От чьего имени в TG (MAX → TG)</label><p class="muted text-sm" style="margin:0 0 6px">Нужна MTProto user-сессия (блок выше на странице TG→MAX). «Чат» — как анонимный админ группы обсуждений.</p>';
    html +=
      '<select class="input" data-chain-discussion-send-as style="width:100%"><option value="channel"' +
      (sendAsVal === 'channel' ? ' selected' : '') +
      '>От имени канала</option><option value="chat"' +
      (sendAsVal === 'chat' ? ' selected' : '') +
      '>От имени чата обсуждений</option></select></div>';
    html +=
      '<div class="form-group"><label>Чат комментариев</label><p class="muted text-sm" style="margin:0 0 6px">Группа обсуждений. Пусто — linked chat канала.</p>';
    html +=
      buildTelegramChannelSelect('tc_disc_' + sid + '_select', tgChats, 'tc_disc_' + sid + '_manual', {
        adminOnly: true,
        groupsOnly: true,
        selectedValue: discVal,
      });
    html += '</div>';
    html +=
      '<div class="form-group"><label>Условие для слов</label><p class="muted text-sm" style="margin:0 0 6px">Как сравнивать каждое слово с текстом комментария. Префиксы в тегах переопределяют это для отдельных слов.</p>';
    html += buildCommentSyncMatchModeSelect(c.comment_sync_match_mode || 'contains');
    html += '</div>';
    html +=
      '<div class="form-group"><label>Слова для переноса</label><p class="muted text-sm" style="margin:0 0 6px">' +
      commentSyncKeywordHelp +
      '</p>';
    html += '<div class="tags-input-wrap" id="tc_disc_' + esc(sid) + '_kw"></div></div>';
    html += '</div>';
    html +=
      '<button type="button" class="btn btn-primary btn-sm mt-sm" data-chain-comment-save>Сохранить комментарии</button>';
    html += '</div></details>';
    return html;
  }

  function bindTgChainCommentSettings(card, chain) {
    var sid = tgChainDomId(chain.id);
    var kwWrap = qs('#tc_disc_' + sid + '_kw', card);
    if (kwWrap && kwWrap.getAttribute('data-bound-tags') !== '1') {
      bindTagsInput(kwWrap, chain.comment_sync_keywords || [], function () {});
      kwWrap.setAttribute('data-bound-tags', '1');
    }
    var fwdSw = qs('[data-chain-comment-forward]', card);
    if (fwdSw && fwdSw.getAttribute('data-bound-click') !== '1') {
      fwdSw.addEventListener('click', function (e) {
        e.stopPropagation();
        fwdSw.classList.toggle('on');
        updateChainCardCommentSyncVisibility(card);
      });
      fwdSw.setAttribute('data-bound-click', '1');
    }
    var saveBtn = qs('[data-chain-comment-save]', card);
    if (saveBtn && saveBtn.getAttribute('data-bound-click') !== '1') {
      saveBtn.addEventListener('click', function () {
        var patch = {
          forward_comments: !!(fwdSw && fwdSw.classList.contains('on')),
          comment_sync_keywords: readTagsFromWrap(kwWrap),
          comment_sync_match_mode: readCommentSyncMatchMode(card),
        };
        var discRaw = readTelegramChannelPick('tc_disc_' + sid + '_select', 'tc_disc_' + sid + '_manual', card);
        var sendAsEl = qs('[data-chain-discussion-send-as]', card);
        if (sendAsEl && (sendAsEl.value === 'channel' || sendAsEl.value === 'chat')) {
          patch.tg_discussion_send_as = sendAsEl.value;
        }
        if (discRaw) {
          patch.tg_discussion_chat_id = discRaw.replace(/^@/, '');
        } else if (chain.tg_discussion_chat_id) {
          patch.tg_discussion_chat_id = String(chain.tg_discussion_chat_id);
        } else {
          patch.tg_discussion_chat_id = null;
        }
        saveBtn.disabled = true;
        patchJson('/tg-chains/' + encodeURIComponent(chain.id), patch)
          .then(function () {
            showToast('Настройки комментариев сохранены', 'success');
            renderTgChains();
          })
          .catch(function (err) {
            showToast(err.message || 'Ошибка', 'error');
          })
          .finally(function () {
            saveBtn.disabled = false;
          });
      });
      saveBtn.setAttribute('data-bound-click', '1');
    }
  }

  function submitTgChainFromForm(root, onDone) {
    var chatId = Number(qs('#tc_max', root).value);
    var tgRaw = readTelegramChannelPick('tc_tg_select', 'tc_tg_manual', root);
    var tgKey = String(tgRaw || '').trim();
    var tokenEl = qs('#tc_token', root);
    var token = tokenEl ? String(tokenEl.value || '').trim() : '';
    var sw = readSwitches(root);
    if (!chatId || !tgKey) {
      showToast('Выберите канал Telegram и канал MAX', 'error');
      return;
    }
    var btn = qs('#tc_submit', root);
    if (btn) btn.disabled = true;
    var isNumeric = /^-?\d+$/.test(tgKey.replace(/^@/, ''));
    var payload = {
      max_chat_id: chatId,
      tg_channel: tgKey,
      forward_posts: sw.forward_posts !== false,
      forward_comments: !!sw.forward_comments,
      add_comments_button: sw.add_comments_button !== false,
      add_signature: !!sw.add_signature,
    };
    if (sw.forward_comments) {
      var discRaw = readTelegramChannelPick('tc_discussion_select', 'tc_discussion_manual', root);
      if (discRaw) payload.tg_discussion_chat_id = discRaw.replace(/^@/, '');
      var kwWrap = qs('#tc_comment_keywords', root);
      payload.comment_sync_keywords = readTagsFromWrap(kwWrap);
      payload.comment_sync_match_mode = readCommentSyncMatchMode(root);
    } else {
      payload.comment_sync_keywords = [];
    }
    if (!isNumeric) payload.tg_username = tgKey.replace(/^@/, '');
    if (token) payload.bot_token = token;
    postJson('/tg-chains', payload)
      .then(function () {
        showToast('Пересылка включена', 'success');
        if (onDone) onDone();
      })
      .catch(function (e) {
        showToast(e.message || 'Ошибка', 'error');
      })
      .finally(function () {
        if (btn) btn.disabled = false;
      });
  }

  var chainErrorsOutcomeLabel = { fail: 'сбой', retry: 'повтор', partial: 'частично', skip: 'пропуск' };

  function chainErrorsPanelHtml(data) {
    var html = '<div class="chain-errors-panel__head">';
    html +=
      '<span>Ошибок сегодня: <strong>' + esc(fmtNum(data.errors_today)) + '</strong>' +
      ' · Перенесено: <strong>' + esc(fmtNum(data.forwarded_today)) + '</strong></span>';
    html +=
      '<button type="button" class="btn btn-ghost btn-sm" data-chain-errors-refresh="' +
      esc(data.chain_id) + '" title="Обновить"><i data-lucide="refresh-cw"></i></button>';
    html += '</div>';

    var postQueue = (data.queue && data.queue.posts) || [];
    var commentQueue = (data.queue && data.queue.comments) || [];
    var deadLetters = data.dead_letters || [];
    var events = data.events || [];

    if (postQueue.length === 0 && commentQueue.length === 0 && deadLetters.length === 0 && events.length === 0) {
      html += '<div class="chain-errors-panel__empty">Ошибок нет — перенос работает чисто.</div>';
      return html;
    }

    if (deadLetters.length > 0) {
      html += '<div class="chain-errors-panel__section"><div class="chain-errors-panel__title">Dead-letter (' + deadLetters.length + ') — можно повторить</div>';
      deadLetters.forEach(function (dl) {
        var dirLabel = dl.direction === 'tg_to_max' ? 'TG→MAX' : 'MAX→TG';
        var kindLabel = dl.kind === 'dead' ? 'потерян' : 'пропущен';
        html += '<div class="chain-errors-panel__row is-dead">';
        html += '<div class="chain-errors-panel__row-main">';
        html += '<span class="chain-errors-panel__badge">' + esc(dirLabel) + ' · ' + esc(kindLabel) + '</span>';
        if (dl.attempts) html += '<span class="chain-errors-panel__muted">попыток: ' + esc(fmtNum(dl.attempts)) + '</span>';
        html += '<span class="chain-errors-panel__muted">' + esc(formatRelativeTime(dl.created_at)) + '</span>';
        html += '</div>';
        html += '<div class="chain-errors-panel__text">' + esc(dl.reason || dl.last_error || '—') + '</div>';
        if (dl.last_error && dl.reason && dl.last_error !== dl.reason) {
          html += '<div class="chain-errors-panel__muted">' + esc(dl.last_error) + '</div>';
        }
        html += '<div class="chain-errors-panel__actions">';
        html +=
          '<button type="button" class="btn btn-ghost btn-sm" data-dl-retry="' + esc(String(dl.id)) +
          '" data-dl-chain="' + esc(data.chain_id) + '"><i data-lucide="rotate-ccw"></i> Повторить</button>';
        html +=
          '<button type="button" class="btn btn-ghost btn-sm" data-dl-resolve="' + esc(String(dl.id)) +
          '" data-dl-chain="' + esc(data.chain_id) + '"><i data-lucide="check"></i> Закрыть</button>';
        html += '</div></div>';
      });
      html += '</div>';
    }

    if (postQueue.length > 0) {
      html += '<div class="chain-errors-panel__section"><div class="chain-errors-panel__title">В очереди на повтор — посты (' + postQueue.length + ')</div>';
      postQueue.forEach(function (j) {
        html += '<div class="chain-errors-panel__row">';
        html += '<div class="chain-errors-panel__row-main">';
        html += '<span class="chain-errors-panel__muted">TG ' + esc((j.message_ids || []).join(', ')) + '</span>';
        html += '<span class="chain-errors-panel__muted">попытка ' + esc(fmtNum(j.attempts)) + '</span>';
        html += '<span class="chain-errors-panel__muted">повтор: ' + esc(formatRelativeTime(new Date(j.next_retry_at).toISOString())) + '</span>';
        html += '</div>';
        if (j.last_error) html += '<div class="chain-errors-panel__text">' + esc(j.last_error) + '</div>';
        html += '</div>';
      });
      html += '</div>';
    }

    if (commentQueue.length > 0) {
      html += '<div class="chain-errors-panel__section"><div class="chain-errors-panel__title">В очереди — комментарии (' + commentQueue.length + ')</div>';
      commentQueue.forEach(function (j) {
        html += '<div class="chain-errors-panel__row">';
        html += '<div class="chain-errors-panel__row-main">';
        html += '<span class="chain-errors-panel__muted">TG ' + esc(j.message_id != null ? String(j.message_id) : '—') + '</span>';
        html += '<span class="chain-errors-panel__muted">попытка ' + esc(fmtNum(j.attempts)) + '</span>';
        html += '</div>';
        if (j.last_error) html += '<div class="chain-errors-panel__text">' + esc(j.last_error) + '</div>';
        html += '</div>';
      });
      html += '</div>';
    }

    if (events.length > 0) {
      html += '<div class="chain-errors-panel__section"><div class="chain-errors-panel__title">Последние события (' + events.length + ')</div>';
      events.forEach(function (e) {
        html += '<div class="chain-errors-panel__row">';
        html += '<div class="chain-errors-panel__row-main">';
        html += '<span class="chain-errors-panel__badge">' + esc(chainErrorsOutcomeLabel[e.outcome] || e.outcome) + '</span>';
        html += '<span class="chain-errors-panel__muted">' + esc(formatRelativeTime(e.ts)) + '</span>';
        html += '</div>';
        html += '<div class="chain-errors-panel__text">' + esc(e.message || '—') + '</div>';
        if (e.error && e.message && e.message.indexOf(e.error) === -1) {
          html += '<div class="chain-errors-panel__muted">' + esc(e.error) + '</div>';
        }
        html += '</div>';
      });
      html += '</div>';
    }

    return html;
  }

  function bindChainErrorsPanelActions(panel, chainId, card) {
    qsa('[data-chain-errors-refresh]', panel).forEach(function (btn) {
      btn.addEventListener('click', function () {
        loadChainErrorsPanel(card, chainId);
      });
    });
    qsa('[data-dl-retry]', panel).forEach(function (btn) {
      btn.addEventListener('click', function () {
        btn.disabled = true;
        postJson('/comment-sync/dead-letters/' + encodeURIComponent(btn.getAttribute('data-dl-retry')) + '/retry')
          .then(function (j) {
            if (j && j.requeued) {
              showToast('Возвращено в очередь — перенос продолжится', 'success');
            } else {
              showToast('Уже в очереди или повтор невозможен', 'info');
            }
            loadChainErrorsPanel(card, chainId);
          })
          .catch(function (err) {
            btn.disabled = false;
            showToast(err.message || 'Не удалось повторить', 'error');
          });
      });
    });
    qsa('[data-dl-resolve]', panel).forEach(function (btn) {
      btn.addEventListener('click', function () {
        btn.disabled = true;
        postJson('/comment-sync/dead-letters/' + encodeURIComponent(btn.getAttribute('data-dl-resolve')) + '/resolve')
          .then(function () {
            showToast('Запись закрыта', 'success');
            loadChainErrorsPanel(card, chainId);
          })
          .catch(function (err) {
            btn.disabled = false;
            showToast(err.message || 'Не удалось закрыть', 'error');
          });
      });
    });
  }

  function loadChainErrorsPanel(card, chainId) {
    var panel = qs('[data-chain-errors-panel="' + chainId + '"]', card);
    if (!panel) return Promise.resolve();
    panel.innerHTML = '<div class="chain-errors-panel__empty">Загрузка…</div>';
    return getJson('/logs/chains/' + encodeURIComponent(chainId) + '/details')
      .then(function (data) {
        panel.innerHTML = chainErrorsPanelHtml(data);
        bindChainErrorsPanelActions(panel, chainId, card);
        refreshIcons(panel);
      })
      .catch(function (err) {
        panel.innerHTML = '<div class="chain-errors-panel__empty">Не удалось загрузить: ' + esc(err.message || 'ошибка') + '</div>';
      });
  }

  function toggleChainErrorsPanel(card, chainId) {
    var panel = qs('[data-chain-errors-panel="' + chainId + '"]', card);
    if (!panel) return;
    if (panel.hidden) {
      panel.hidden = false;
      loadChainErrorsPanel(card, chainId);
    } else {
      panel.hidden = true;
    }
  }

  function bindTgChainCard(card, chain) {
    var chainId = chain.id;
    var errorsToggle = qs('[data-chain-errors]', card);
    if (errorsToggle) {
      errorsToggle.addEventListener('click', function (e) {
        e.stopPropagation();
        toggleChainErrorsPanel(card, chainId);
      });
    }
    var logToggle = qs('[data-chain-log]', card);
    if (logToggle) {
      logToggle.addEventListener('click', function (e) {
        e.stopPropagation();
        toggleChainErrorsPanel(card, chainId);
      });
    }
    var activeSw = qs('[data-chain-field="active"]', card);
    if (activeSw) {
      activeSw.addEventListener('click', function (e) {
        e.stopPropagation();
        var next = !activeSw.classList.contains('on');
        patchJson('/tg-chains/' + encodeURIComponent(chainId), { active: next })
          .then(function () {
            activeSw.classList.toggle('on', next);
            card.classList.toggle('is-paused', !next);
            var badge = qs('.chain-status-badge', card);
            if (badge) {
              badge.className = 'chain-status-badge chain-status-badge--' + (next ? 'active' : 'paused');
              badge.textContent = next ? 'Активна' : 'На паузе';
            }
            showToast(next ? 'Пересылка включена' : 'На паузе', 'success');
          })
          .catch(function (err) {
            showToast(err.message || 'Ошибка', 'error');
          });
      });
    }
    qsa('[data-chain-field]:not([data-chain-field="active"])', card).forEach(function (sw) {
      sw.addEventListener('click', function (e) {
        e.stopPropagation();
        var field = sw.getAttribute('data-chain-field');
        var next = !sw.classList.contains('on');
        var patch = {};
        patch[field] = next;
        patchJson('/tg-chains/' + encodeURIComponent(chainId), patch)
          .then(function () {
            sw.classList.toggle('on', next);
            showToast('Сохранено', 'success');
          })
          .catch(function (err) {
            showToast(err.message || 'Ошибка', 'error');
          });
      });
    });
    var del = qs('[data-del-chain]', card);
    if (del) {
      del.addEventListener('click', function () {
        showConfirm('Удалить эту цепочку?', 'Пересылка между каналами прекратится.', function () {
          deleteReq('/tg-chains/' + encodeURIComponent(chainId))
            .then(function () {
              showToast('Удалено', 'success');
              renderTgChains();
            })
            .catch(function (err) {
              showToast(err.message || 'Ошибка', 'error');
            });
        });
      });
    }
    bindTgChainCommentSettings(card, chain);
  }

  function renderTgChainCardHtml(c, tgChats) {
    var tg = tgChainTgDisplayName(c);
    var mx = tgChainMaxDisplayName(c);
    var shortId = String(c.id || '').slice(0, 8);
    var html =
      '<article class="chain-card tg-chain-card' +
      (c.active ? '' : ' is-paused') +
      '" data-chain-id="' +
      esc(c.id) +
      '">';
    html += '<header class="chain-card__header">';
    html +=
      '<span class="chain-status-badge chain-status-badge--' +
      (c.active ? 'active' : 'paused') +
      '">' +
      (c.active ? 'Активна' : 'На паузе') +
      '</span>';
    if (shortId) html += '<span class="chain-card__id" title="' + esc(c.id) + '">#' + esc(shortId) + '</span>';
    html += '</header>';
    html += '<div class="chain-card__flow">';
    html += '<div class="chain-card__node chain-card__node--tg">';
    html += '<span class="chain-card__platform-icon">TG</span>';
    html += '<div class="chain-card__node-info">';
    html += '<span class="chain-card__node-name" title="' + esc(tg.title) + '">' + esc(tg.title) + '</span>';
    if (tg.sub) html += '<span class="chain-card__node-id">' + esc(tg.sub) + '</span>';
    html += '</div></div>';
    html += '<div class="chain-card__connector"><i data-lucide="arrow-right"></i></div>';
    html += '<div class="chain-card__node chain-card__node--max">';
    html += '<span class="chain-card__platform-icon">MAX</span>';
    html += '<div class="chain-card__node-info">';
    html += '<span class="chain-card__node-name" title="' + esc(mx.title) + '">' + esc(mx.title) + '</span>';
    if (mx.sub) html += '<span class="chain-card__node-id">' + esc(mx.sub) + '</span>';
    html += '</div></div></div>';
    html += '<div class="chain-card__stats">';
    html +=
      '<span><i data-lucide="send"></i> Сегодня: <strong>' + esc(fmtNum(c.forwarded_today)) + '</strong></span>';
    if (c.forward_comments) {
      html += '<span><i data-lucide="message-circle"></i> Комментарии</span>';
    }
    if (c.add_signature) html += '<span><i data-lucide="pen-line"></i> Подпись TG</span>';
    if (c.errors_today) {
      html +=
        '<button type="button" class="is-error chain-errors-toggle" data-chain-errors="' +
        esc(c.id) +
        '" title="Показать детали ошибок"><i data-lucide="alert-triangle"></i> Ошибок: ' +
        esc(fmtNum(c.errors_today)) +
        '</button>';
    }
    html += '</div>';
    html += '<div class="chain-errors-panel" data-chain-errors-panel="' + esc(c.id) + '" hidden></div>';
    html += renderTgChainCommentSettingsHtml(c, tgChats || []);
    html += '<footer class="chain-card__footer">';
    html += '<div class="chain-card__toggles">';
    html +=
      '<label class="tg-chain-mini-toggle"><span>Пересылка</span><span class="switch' +
      (c.active ? ' on' : '') +
      '" data-chain-field="active" role="switch" tabindex="0"></span></label>';
    html +=
      '<label class="tg-chain-mini-toggle"><span>Кнопка 💬</span><span class="switch' +
      (c.add_comments_button !== false ? ' on' : '') +
      '" data-chain-field="add_comments_button" role="switch" tabindex="0"></span></label>';
    html +=
      '<label class="tg-chain-mini-toggle"><span>Подпись TG</span><span class="switch' +
      (c.add_signature ? ' on' : '') +
      '" data-chain-field="add_signature" role="switch" tabindex="0"></span></label>';
    html += '</div>';
    html += '<div class="chain-card__actions-end">';
    html +=
      '<button type="button" class="btn btn-ghost btn-sm" data-chain-log="' +
      esc(c.id) +
      '" title="Журнал ошибок и очередь этой цепочки"><i data-lucide="scroll-text"></i></button>';
    html +=
      '<button type="button" class="btn btn-danger btn-sm" data-del-chain="' +
      esc(c.id) +
      '"><i data-lucide="trash-2"></i></button>';
    html += '</div></footer></article>';
    return html;
  }

  function bindTgChainSetupPage(main) {
    var tgSel = qs('#tc_tg_select', main);
    var maxSel = qs('#tc_max', main);
    var manual = qs('#tc_tg_manual', main);
    function onPickChange() {
      updateTgChainPairPreview(main);
      updateChainsWizardSteps(main);
    }
    if (tgSel && tgSel.getAttribute('data-bound-change') !== '1') {
      tgSel.addEventListener('change', onPickChange);
      tgSel.setAttribute('data-bound-change', '1');
    }
    if (maxSel && maxSel.getAttribute('data-bound-change') !== '1') {
      maxSel.addEventListener('change', onPickChange);
      maxSel.setAttribute('data-bound-change', '1');
    }
    if (manual && manual.getAttribute('data-bound-input') !== '1') {
      manual.addEventListener('input', onPickChange);
      manual.setAttribute('data-bound-input', '1');
    }
    var kwWrap = qs('#tc_comment_keywords', main);
    if (kwWrap && kwWrap.getAttribute('data-bound-tags') !== '1') {
      bindTagsInput(kwWrap, [], function () {});
      kwWrap.setAttribute('data-bound-tags', '1');
    }
    qsa('[data-toggle-key="forward_comments"] .switch', main).forEach(function (sw) {
      if (sw.getAttribute('data-bound-comment-sync') === '1') return;
      sw.addEventListener('click', function () {
        window.setTimeout(function () {
          updateTgChainCommentSyncVisibility(main);
        }, 0);
      });
      sw.setAttribute('data-bound-comment-sync', '1');
    });
    updateTgChainCommentSyncVisibility(main);
    var refreshMax = qs('#tc_refresh_max', main);
    if (refreshMax && refreshMax.getAttribute('data-bound-click') !== '1') {
      refreshMax.addEventListener('click', function () {
        refreshMax.disabled = true;
        fetchMaxLinkedChannels(true)
          .then(function (data) {
            var sel = qs('#tc_max', main);
            if (sel) sel.innerHTML = buildMaxChannelSelectOptions(data.channels || [], { adminOnly: true });
            updateTgChainPairPreview(main);
            showToast((data.channels || []).length ? 'MAX обновлён' : 'Каналы не найдены', 'info');
          })
          .catch(function (e) {
            showToast(e.message || 'Ошибка', 'error');
          })
          .finally(function () {
            refreshMax.disabled = false;
            refreshIcons();
          });
      });
      refreshMax.setAttribute('data-bound-click', '1');
    }
    var refreshTg = qs('#tc_refresh_tg', main);
    if (refreshTg && refreshTg.getAttribute('data-bound-click') !== '1') {
      refreshTg.addEventListener('click', function () {
        refreshTg.disabled = true;
        fetchTelegramLinkedChats(true)
          .then(function (data) {
            var wrap = qs('#tc_tg_wrap', main);
            if (wrap) {
              wrap.innerHTML =
                '<div class="flex-between" style="align-items:center;gap:8px;margin-bottom:6px"><label style="margin:0">① Канал Telegram — откуда</label><button type="button" class="btn btn-ghost btn-sm" id="tc_refresh_tg"><i data-lucide="refresh-cw"></i> Обновить</button></div>' +
                buildTelegramChannelSelect('tc_tg_select', data.channels || [], 'tc_tg_manual', { adminOnly: true });
              bindTgChainSetupPage(main);
            }
            var discSel = qs('#tc_discussion_select', main);
            if (discSel) {
              var frag = document.createElement('div');
              frag.innerHTML = buildTelegramChannelSelect(
                'tc_discussion_select',
                data.channels || [],
                'tc_discussion_manual',
                { adminOnly: true, groupsOnly: true },
              );
              var newSel = qs('#tc_discussion_select', frag);
              if (newSel) discSel.innerHTML = newSel.innerHTML;
            }
            updateTgChainPairPreview(main);
            showToast((data.channels || []).length ? 'Telegram обновлён' : 'Чаты не найдены', 'info');
          })
          .catch(function (e) {
            showToast(e.message || 'Ошибка', 'error');
          })
          .finally(function () {
            refreshTg.disabled = false;
            refreshIcons();
          });
      });
      refreshTg.setAttribute('data-bound-click', '1');
    }
    var submit = qs('#tc_submit', main);
    if (submit && submit.getAttribute('data-bound-click') !== '1') {
      submit.addEventListener('click', function () {
        submitTgChainFromForm(main, function () {
          renderTgChains();
        });
      });
      submit.setAttribute('data-bound-click', '1');
    }
    bindToggleRows(main, null);
    updateTgChainPairPreview(main);
    updateChainsWizardSteps(main);
  }

  function renderTgChains() {
    var main = qs('#mainContent');
    if (!main) return;
    main.innerHTML = skeletonPage();
    ensureIntegrationsCache().then(function () {
      if (chainsPlatformTab === 'vk') {
        renderVkChainsPage(main);
        return;
      }
      renderTgChainsPage(main);
    });
  }

  function renderTgChainsPage(main) {
    Promise.all([
      getJson('/tg-chains'),
      getJson('/vk-chains').catch(function () {
        return { chains: [] };
      }),
      fetchMaxLinkedChannels(false).catch(function () {
        return { channels: maxLinkedChatsCache };
      }),
      fetchTelegramLinkedChats(false).catch(function () {
        return { channels: tgLinkedChatsCache };
      }),
    ])
      .then(function (bundle) {
        if (currentRoute !== 'tgchains' || chainsPlatformTab !== 'tg') return;
        var data = bundle[0];
        var vkData = bundle[1];
        var maxChannels = bundle[2].channels || maxLinkedChatsCache || [];
        var tgChats = bundle[3].channels || tgLinkedChatsCache || [];
        var chains = data.chains || [];
        var st = data.stats || {};
        var tgInt = integrationsCache.find(function (i) {
          return i.platform === 'telegram' && i.status === 'connected';
        });
        var filtered = filterChainsList(chains, 'tg');
        if (!chains.length) chainsWizardCollapsed = false;

        var html = '<div class="chains-hub tg-chains-page">';
        html += renderChainsPageHead('tg', st);
        html += renderChainsPlatformTabs('tg', {
          tg: chains.length,
          vk: (vkData.chains || []).length,
        });
        html += renderTelegramConnectBanner();
        html += '<div class="chains-layout">';

        html += renderChainsWizardPanelHead('Новая цепочка', 'plus-circle');
        html += '<div class="chains-wizard-steps">';
        html += '<div class="chains-wizard-step" data-wizard-step="1">① Telegram</div>';
        html += '<div class="chains-wizard-step" data-wizard-step="2">② MAX</div>';
        html += '<div class="chains-wizard-step" data-wizard-step="3">③ Опции</div>';
        html += '</div>';
        html += renderChainsRequirementsTg();
        html +=
          '<details class="chains-mtproto-fold"><summary>MTProto — синхронизация комментариев</summary>';
        html += buildMtprotoPanelHtml().replace('class="card-like mb-md mtproto-panel"', 'class="mtproto-panel"');
        html += '</details>';
        html += '<div class="forwarding-add-form forwarding-add-form--picks">';
        html +=
          '<div class="form-group" id="tc_tg_wrap"><div class="flex-between" style="align-items:center;gap:8px;margin-bottom:6px"><label style="margin:0">Канал Telegram — откуда</label><button type="button" class="btn btn-ghost btn-sm" id="tc_refresh_tg"><i data-lucide="refresh-cw"></i></button></div>';
        html += buildTelegramChannelSelect('tc_tg_select', tgChats, 'tc_tg_manual', { adminOnly: true }) + '</div>';
        html +=
          '<div class="form-group"><div class="flex-between" style="align-items:center;gap:8px;margin-bottom:6px"><label style="margin:0">Канал MAX — куда</label><button type="button" class="btn btn-ghost btn-sm" id="tc_refresh_max"><i data-lucide="refresh-cw"></i></button></div>';
        html += '<select class="select" id="tc_max">' + buildMaxChannelSelectOptions(maxChannels, { adminOnly: true }) + '</select></div>';
        html += '<div id="tc_pair_preview" class="tg-chain-pair-live is-empty"></div>';
        html += '<div id="tcToggles">';
        html += toggleRow('forward_posts', 'Пересылать посты', 'Новые публикации в TG → MAX', true);
        html += toggleRow('add_comments_button', 'Кнопка «Комментарии» в MAX', '', true);
        html += toggleRow('forward_comments', 'Синхронизация комментариев', 'MAX ↔ Telegram (обсуждения)', true);
        html += '</div>';
        html += '<details class="tg-chain-advanced"><summary>Дополнительно</summary><div style="margin-top:10px">';
        html += toggleRow('add_signature', 'Подпись «— TG»', '', false);
        html += '</div></details>';
        html += '<div id="tc_comment_sync_block" class="tg-chain-comment-sync hidden">';
        html +=
          '<p class="muted text-sm" style="margin:0 0 10px;line-height:1.45">Без слов переносятся все комментарии из Telegram — они появляются в miniapp и в счётчике на кнопке в MAX. Если задать слова — обычные комментарии переносятся только при совпадении. Комментарии админа при фильтре — если он отвечает пользователю или если в MAX ещё нет комментариев.</p>';
        html +=
          '<div class="form-group"><label>Чат комментариев Telegram</label><p class="muted text-sm" style="margin:0 0 6px">Группа обсуждений канала. Если не указать — берётся linked chat канала.</p>';
        html +=
          buildTelegramChannelSelect('tc_discussion_select', tgChats, 'tc_discussion_manual', {
            adminOnly: true,
            groupsOnly: true,
          }) + '</div>';
        html +=
          '<div class="form-group"><label>Условие для слов</label><p class="muted text-sm" style="margin:0 0 6px">Как сравнивать слова с текстом комментария. Префиксы в тегах переопределяют режим для отдельных слов.</p>';
        html += buildCommentSyncMatchModeSelect('contains');
        html += '</div>';
        html +=
          '<div class="form-group"><label>Слова для переноса</label><p class="muted text-sm" style="margin:0 0 6px">' +
          commentSyncKeywordHelp +
          '</p>';
        html += '<div class="tags-input-wrap" id="tc_comment_keywords"></div></div>';
        html += '</div>';
        if (!tgInt) {
          html +=
            '<div class="form-group mt-sm"><label>Токен бота Telegram</label><input class="input mono" id="tc_token" type="password" placeholder="Или подключите в «Интеграции»"/></div>';
        }
        html += '<div class="forwarding-add-form-actions" style="margin-top:14px">';
        html += '<button type="button" class="btn btn-primary btn-block" id="tc_submit"><i data-lucide="zap"></i> Включить пересылку</button>';
        html += '</div></div></div></section>';

        html += '<section class="chains-panel chains-panel--list">';
        html += '<div class="chains-panel-head"><h3><i data-lucide="layers"></i> Настроенные пары</h3></div>';
        html += '<div class="chains-panel-body">';
        html += renderChainsToolbar(filtered.length, chains.length);
        html += '<div class="chains-list-grid">';
        if (filtered.length) {
          filtered.forEach(function (c) {
            html += renderTgChainCardHtml(c, tgChats);
          });
        } else {
          html += renderChainsEmptyState('tg', chains.length > 0);
        }
        html += '</div></div></section>';

        html += '</div></div>';
        main.innerHTML = html;
        bindChainsPlatformTabs(main);
        bindRouteJumpButtons(main);
        bindChainsListToolbar(main, 'tg', chains);
        bindMtprotoPanel(main);
        refreshMtprotoPanel(main);
        qsa('.tg-chain-card', main).forEach(function (card) {
          var chainId = card.getAttribute('data-chain-id');
          var chain = chains.find(function (c) {
            return c.id === chainId;
          });
          if (chain) bindTgChainCard(card, chain);
        });
        bindTgChainSetupPage(main);
        refreshIcons();
      })
      .catch(function (err) {
        if (err && err.message === 'auth') return;
        main.innerHTML = '<p class="muted">Ошибка: ' + esc(err.message || '') + '</p>';
      });
  }

  function findTgChainForVk(vkChain, tgChains) {
    if (!vkChain) return null;
    var maxId = Math.abs(Number(vkChain.max_chat_id));
    if (!maxId) return null;
    var list = tgChains || vkPageTgChainsCache || [];
    var matches = list.filter(function (c) {
      return Math.abs(Number(c.max_chat_id)) === maxId;
    });
    return (
      matches.find(function (c) {
        return c.active;
      }) ||
      matches[0] ||
      null
    );
  }

  function buildVkTgChainSelect(tgChains) {
    var active = (tgChains || []).filter(function (c) {
      return c.active;
    });
    if (!active.length) {
      return (
        '<select class="select" id="vc_tg_chain" disabled>' +
        '<option value="">— сначала создайте связку Telegram → MAX —</option>' +
        '</select>'
      );
    }
    var opts = '<option value="">— выберите канал Telegram —</option>';
    active.forEach(function (c) {
      var tg = tgChainTgDisplayName(c);
      var mx = tgChainMaxDisplayName(c);
      var label = tg.title + (tg.sub ? ' · ' + tg.sub : '') + '  →  MAX: ' + mx.title;
      opts +=
        '<option value="' +
        esc(c.id) +
        '" data-max-chat-id="' +
        esc(String(c.max_chat_id)) +
        '">' +
        esc(label) +
        '</option>';
    });
    return '<select class="select" id="vc_tg_chain">' + opts + '</select>';
  }

  function readVkFormTgChainId(root) {
    var sel = qs('#vc_tg_chain', root);
    return sel ? String(sel.value || '').trim() : '';
  }

  function readVkFormMaxChatId(root) {
    var sel = qs('#vc_tg_chain', root);
    if (sel && sel.selectedIndex >= 0) {
      var opt = sel.options[sel.selectedIndex];
      var fromOpt = opt && opt.getAttribute('data-max-chat-id');
      if (fromOpt) return Number(fromOpt);
    }
    var hidden = qs('#vc_max', root);
    return hidden ? Number(hidden.value || '') : 0;
  }

  function syncVkMaxHiddenFromTgSelect(root) {
    var hidden = qs('#vc_max', root);
    var maxId = readVkFormMaxChatId(root);
    if (hidden) hidden.value = maxId ? String(maxId) : '';
    var hint = qs('#vc_tg_max_hint', root);
    if (hint) {
      var tgId = readVkFormTgChainId(root);
      var tgChain = (vkPageTgChainsCache || []).find(function (c) {
        return c.id === tgId;
      });
      if (!tgChain) {
        hint.innerHTML = '';
        hint.classList.add('hidden');
        return;
      }
      var mx = tgChainMaxDisplayName(tgChain);
      hint.classList.remove('hidden');
      hint.innerHTML =
        'Якорь MAX (из TG→MAX): <strong>' + esc(mx.title) + '</strong>' + (mx.sub ? ' · ' + esc(mx.sub) : '');
    }
  }

  function updateVkChainPairPreview(root) {
    var el = qs('#vc_pair_preview', root);
    if (!el) return;
    var tgId = readVkFormTgChainId(root);
    var groupIdEl = qs('#vc_group_id', root);
    var groupId = groupIdEl ? String(groupIdEl.value || '').trim() : '';
    var resultEl = qs('#vc_community_result', root);
    var nameEl = resultEl ? qs('.vk-group-preview__name', resultEl) : null;
    var vkName = nameEl ? String(nameEl.textContent || '').trim() : '';
    if (!tgId || !groupId) {
      el.className = 'tg-chain-pair-live is-empty';
      el.innerHTML =
        'Выберите <strong>канал Telegram</strong> и <strong>сообщество VK</strong>. Посты из TG появятся на стене сообщества.';
      return;
    }
    var tgChain = (vkPageTgChainsCache || []).find(function (c) {
      return c.id === tgId;
    });
    var tg = tgChain ? tgChainTgDisplayName(tgChain) : { title: 'Telegram', sub: '' };
    el.className = 'tg-chain-pair-live';
    el.innerHTML =
      'Пара: <strong>' +
      esc(tg.title) +
      '</strong> → <strong>' +
      esc(vkName || 'сообщество ' + groupId) +
      '</strong>. Новые посты в Telegram сразу появятся на стене VK.';
  }

  function updateVkChainWizardSteps(root) {
    var tgId = readVkFormTgChainId(root);
    var groupIdEl = qs('#vc_group_id', root);
    var groupId = groupIdEl ? String(groupIdEl.value || '').trim() : '';
    var listEl = qs('#vc_groups_list', root);
    var multi = listEl ? qsa('.vk-group-item__cb:checked', listEl).length > 0 : false;
    var step1 = qs('[data-wizard-step="1"]', root);
    var step2 = qs('[data-wizard-step="2"]', root);
    if (step1) step1.classList.toggle('is-done', !!tgId);
    if (step2) step2.classList.toggle('is-done', !!groupId || multi);
  }

  function renderVkCheckResult(result) {
    var checks = (result && result.checks) || [];
    var html =
      '<div class="vk-check-result' + (result && result.ok ? ' is-ok' : ' is-fail') + '">';
    html +=
      '<div class="vk-check-result__title">' +
      (result && result.ok ? 'Связка настроена верно' : 'Связка пока не готова') +
      '</div>';
    checks.forEach(function (c) {
      html +=
        '<div class="vk-check-item' +
        (c.ok ? ' is-ok' : ' is-fail') +
        '"><i data-lucide="' +
        (c.ok ? 'check' : 'x') +
        '"></i><div><strong>' +
        esc(c.label) +
        '</strong>' +
        (c.detail ? '<span>' + esc(c.detail) + '</span>' : '') +
        '</div></div>';
    });
    html += '</div>';
    return html;
  }

  function runVkChainCheck(opts) {
    opts = opts || {};
    var slot = opts.slot;
    var publishTest = !!opts.publishTest;
    var path = opts.chainId
      ? '/vk-chains/' + encodeURIComponent(opts.chainId) + '/check'
      : '/vk-chains/check';
    var body = opts.chainId
      ? { publish_test: publishTest }
      : Object.assign({}, opts.body || {}, { publish_test: publishTest });
    if (slot) slot.innerHTML = '<p class="muted text-sm">Проверяем связку…</p>';
    return postJson(path, body)
      .then(function (result) {
        if (slot) {
          slot.innerHTML = renderVkCheckResult(result);
          refreshIcons();
        }
        showToast(
          result.ok ? 'Связка работает' : 'Есть проблемы — смотрите результат проверки',
          result.ok ? 'success' : 'error',
        );
        return result;
      })
      .catch(function (e) {
        if (slot) {
          slot.innerHTML =
            '<p class="muted text-sm" style="color:var(--danger)">' +
            esc(e.message || 'Ошибка проверки') +
            '</p>';
        }
        showToast(e.message || 'Ошибка проверки', 'error');
        return null;
      });
  }

  /** Превью одного выбранного сообщества VK (после резолвинга). */
  function renderVkGroupPreview(g, compact) {
    var url = g.url || ('https://vk.com/' + (g.screenName || ('club' + g.id)));
    var html = '<div class="vk-group-preview' + (compact ? ' vk-group-preview--compact' : '') + '">';
    if (g.photo) html += '<img src="' + esc(g.photo) + '" class="vk-group-avatar" alt=""/>';
    html += '<div class="vk-group-preview__info">';
    html += '<span class="vk-group-preview__name">' + esc(g.name || g.id) + '</span>';
    html += '<a href="' + esc(url) + '" target="_blank" class="vk-group-preview__url">' + esc(url.replace('https://', '')) + '</a>';
    html += '</div>';
    html += '<i data-lucide="check-circle" class="vk-group-preview__check"></i>';
    html += '</div>';
    return html;
  }

  /** Один элемент списка сообществ — с чекбоксом для мульти-выбора. */
  function renderVkGroupPickerItem(g) {
    var url = g.url || ('https://vk.com/' + (g.screenName || ('club' + g.id)));
    return (
      '<label class="vk-group-item" data-pick-vk-group="' + esc(g.id) + '"' +
      ' data-vk-name="' + esc(g.name || '') + '" data-vk-screen="' + esc(g.screenName || '') +
      '" data-vk-url="' + esc(url) + '" data-vk-photo="' + esc(g.photo || '') + '">' +
      '<input type="checkbox" class="vk-group-item__cb" value="' + esc(g.id) + '"/>' +
      (g.photo ? '<img src="' + esc(g.photo) + '" class="vk-group-avatar" alt=""/>' : '<span class="vk-group-avatar vk-group-avatar--empty">VK</span>') +
      '<span class="vk-group-item__info">' +
      '<span class="vk-group-item__name">' + esc(g.name || g.id) + '</span>' +
      '<span class="vk-group-item__url">' + esc(url.replace('https://', '')) + '</span>' +
      '</span>' +
      '<i data-lucide="check" class="vk-group-item__check"></i>' +
      '</label>'
    );
  }

  function getVkTokenFromForm(root, vkInt) {
    var tokenEl = qs('#vc_token', root);
    var token = tokenEl ? String(tokenEl.value || '').trim() : '';
    if (!token && vkInt && vkInt.token) token = String(vkInt.token).trim();
    return token || null;
  }

  /** Привязывает логику пикера сообществ VK с поиском и мульти-выбором. */
  function bindVkCommunityPicker(root, vkInt) {
    var resolveBtn = qs('#vc_resolve_btn', root);
    var loadGroupsBtn = qs('#vc_load_groups_btn', root);
    var communityInput = qs('#vc_community_input', root);
    var resultEl = qs('#vc_community_result', root);
    var listEl = qs('#vc_groups_list', root);
    var groupIdHidden = qs('#vc_group_id', root);
    var multiBarEl = qs('#vc_multi_bar', root);
    var loadedGroups = [];

    function refreshPreviewAndSteps() {
      updateVkChainPairPreview(root);
      updateVkChainWizardSteps(root);
    }

    function refreshMultiBar() {
      if (!multiBarEl || !listEl) return;
      var checked = qsa('.vk-group-item__cb:checked', listEl);
      if (checked.length > 1) {
        multiBarEl.innerHTML =
          '<div class="vk-multi-bar">' +
          '<span>Выбрано сообществ: <strong>' +
          checked.length +
          '</strong></span>' +
          '<button type="button" class="btn btn-primary btn-sm" id="vc_multi_submit">' +
          '<i data-lucide="zap"></i> Создать ' +
          checked.length +
          ' связки</button>' +
          '</div>';
        refreshIcons();
        var multiBtn = qs('#vc_multi_submit', multiBarEl);
        if (multiBtn) {
          multiBtn.addEventListener('click', function () {
            submitVkChainsMulti(root, vkInt);
          });
        }
      } else {
        multiBarEl.innerHTML = '';
      }
    }

    function applySelectionFromList() {
      if (!listEl) return;
      var allChecked = qsa('.vk-group-item__cb:checked', listEl);
      qsa('[data-pick-vk-group]', listEl).forEach(function (item) {
        var cb = qs('.vk-group-item__cb', item);
        item.classList.toggle('is-selected', !!(cb && cb.checked));
      });
      if (allChecked.length === 1) {
        var parentItem = allChecked[0].closest
          ? allChecked[0].closest('[data-pick-vk-group]')
          : null;
        if (groupIdHidden) groupIdHidden.value = allChecked[0].value;
        if (resultEl && parentItem) {
          resultEl.innerHTML = renderVkGroupPreview(
            {
              id: allChecked[0].value,
              name: parentItem.getAttribute('data-vk-name') || '',
              screenName: parentItem.getAttribute('data-vk-screen') || '',
              url: parentItem.getAttribute('data-vk-url') || '',
              photo: parentItem.getAttribute('data-vk-photo') || '',
            },
            true,
          );
          refreshIcons();
        }
      } else if (allChecked.length === 0) {
        if (groupIdHidden) groupIdHidden.value = '';
        if (resultEl) resultEl.innerHTML = '';
      } else {
        if (groupIdHidden) groupIdHidden.value = '';
        if (resultEl) {
          resultEl.innerHTML =
            '<p class="form-hint" style="margin:0">Выбрано ' +
            allChecked.length +
            ' сообществ — связки создадутся пакетом.</p>';
        }
      }
      refreshMultiBar();
      refreshPreviewAndSteps();
    }

    function selectSingleGroup(g) {
      if (groupIdHidden) groupIdHidden.value = String(g.id || '');
      if (resultEl) {
        resultEl.innerHTML = renderVkGroupPreview(g, true);
        refreshIcons();
      }
      qsa('.vk-group-item__cb', listEl || root).forEach(function (cb) {
        cb.checked = String(cb.value) === String(g.id);
      });
      qsa('[data-pick-vk-group]', listEl || root).forEach(function (item) {
        item.classList.toggle('is-selected', item.getAttribute('data-pick-vk-group') === String(g.id));
      });
      if (multiBarEl) multiBarEl.innerHTML = '';
      refreshPreviewAndSteps();
    }

    function bindGroupItemEvents() {
      if (!listEl) return;
      qsa('.vk-group-item', listEl).forEach(function (item) {
        var cb = qs('.vk-group-item__cb', item);
        if (!cb || cb.getAttribute('data-bound') === '1') return;
        cb.setAttribute('data-bound', '1');
        cb.addEventListener('change', function () {
          applySelectionFromList();
        });
      });
    }

    function groupMatchesQuery(g, q) {
      if (!q) return true;
      var hay = [g.name, g.screenName, g.id, g.url].join(' ').toLowerCase();
      return hay.indexOf(q) !== -1;
    }

    function renderGroupsList(groups, query) {
      var q = String(query || '').trim().toLowerCase();
      var filtered = (groups || []).filter(function (g) {
        return groupMatchesQuery(g, q);
      });
      if (!listEl) return;
      if (!(groups || []).length) {
        listEl.innerHTML =
          '<p class="muted" style="padding:8px 0">Сообществ не найдено. Вставьте ссылку и нажмите «Найти», либо проверьте права токена.</p>';
        return;
      }
      if (!filtered.length) {
        listEl.innerHTML =
          '<p class="muted" style="padding:8px 0">Нет совпадений по «' +
          esc(query) +
          '». Попробуйте другое имя или вставьте ссылку.</p>';
        return;
      }
      var html =
        '<p class="form-hint" style="margin-bottom:6px">Нажмите сообщество, чтобы выбрать. Можно отметить несколько.</p>';
      html += '<div class="vk-groups-picker">';
      filtered.forEach(function (g) {
        html += renderVkGroupPickerItem(g);
      });
      html += '</div>';
      listEl.innerHTML = html;
      bindGroupItemEvents();
      refreshIcons();
    }

    function loadGroups() {
      var token = getVkTokenFromForm(root, vkInt);
      if (!token) {
        if (listEl) {
          listEl.innerHTML =
            '<p class="muted" style="padding:8px 0">Сначала укажите токен VK или подключите VK в «Интеграциях».</p>';
        }
        return;
      }
      if (loadGroupsBtn) {
        loadGroupsBtn.disabled = true;
        loadGroupsBtn.innerHTML = '<i data-lucide="loader"></i> Загрузка…';
        refreshIcons();
      }
      if (listEl) listEl.innerHTML = '<p class="muted" style="padding:8px 0">Загружаем сообщества…</p>';
      var reqBody = {};
      var tokenEl = qs('#vc_token', root);
      if (tokenEl && tokenEl.value.trim()) reqBody.vk_token = tokenEl.value.trim();
      postJson('/vk-groups', reqBody)
        .then(function (res) {
          loadedGroups = res.groups || [];
          if (res.error && loadedGroups.length) showToast(res.error, 'info');
          renderGroupsList(loadedGroups, communityInput ? communityInput.value : '');
        })
        .catch(function (e) {
          loadedGroups = [];
          if (listEl) {
            listEl.innerHTML =
              '<p class="muted" style="padding:8px 0">' +
              esc(e.message || 'Не удалось загрузить сообщества') +
              '</p>';
          }
          showToast(e.message || 'Ошибка загрузки', 'error');
        })
        .finally(function () {
          if (loadGroupsBtn) {
            loadGroupsBtn.disabled = false;
            loadGroupsBtn.innerHTML = '<i data-lucide="refresh-cw"></i> Обновить список';
            refreshIcons();
          }
        });
    }

    if (resolveBtn) {
      resolveBtn.addEventListener('click', function () {
        var val = communityInput ? String(communityInput.value || '').trim() : '';
        if (!val) {
          showToast('Введите ссылку, username или ID', 'error');
          return;
        }
        var token = getVkTokenFromForm(root, vkInt);
        if (!token) {
          showToast('Сначала укажите токен VK или подключите VK в «Интеграциях»', 'error');
          return;
        }
        resolveBtn.disabled = true;
        resolveBtn.textContent = '…';
        var body = { input: val };
        var tokenEl = qs('#vc_token', root);
        if (tokenEl && tokenEl.value.trim()) body.vk_token = tokenEl.value.trim();
        postJson('/vk-resolve-group', body)
          .then(function (res) {
            selectSingleGroup(res.group);
          })
          .catch(function (e) {
            showToast(e.message || 'Сообщество не найдено', 'error');
          })
          .finally(function () {
            resolveBtn.disabled = false;
            resolveBtn.textContent = 'Найти';
          });
      });
    }

    if (communityInput) {
      communityInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (loadedGroups.length) {
            var q = String(communityInput.value || '').trim().toLowerCase();
            var exact = loadedGroups.filter(function (g) {
              return groupMatchesQuery(g, q);
            });
            if (exact.length === 1) {
              selectSingleGroup(exact[0]);
              return;
            }
            if (exact.length > 1) {
              renderGroupsList(loadedGroups, communityInput.value);
              return;
            }
          }
          if (resolveBtn) resolveBtn.click();
        }
      });
      communityInput.addEventListener('input', function () {
        if (loadedGroups.length) renderGroupsList(loadedGroups, communityInput.value);
      });
    }

    if (loadGroupsBtn) {
      loadGroupsBtn.addEventListener('click', function () {
        loadGroups();
      });
    }

    var tokenField = qs('#vc_token', root);
    if (tokenField && tokenField.type === 'password') {
      tokenField.addEventListener('change', function () {
        if (String(tokenField.value || '').trim()) loadGroups();
      });
    }

    var tgSel = qs('#vc_tg_chain', root);
    if (tgSel) {
      tgSel.addEventListener('change', function () {
        syncVkMaxHiddenFromTgSelect(root);
        refreshPreviewAndSteps();
      });
    }

    loadGroups();
    syncVkMaxHiddenFromTgSelect(root);
    refreshPreviewAndSteps();
  }

  /** Пакетное создание связок для всех отмеченных сообществ. */
  function submitVkChainsMulti(root, vkInt) {
    var tgChainId = readVkFormTgChainId(root);
    var maxId = readVkFormMaxChatId(root);
    if (!tgChainId && !maxId) {
      showToast('Выберите канал Telegram', 'error');
      return;
    }
    var sw = readSwitches(root);
    var tokenEl = qs('#vc_token', root);
    var listEl = qs('#vc_groups_list', root);
    var checked = listEl ? qsa('.vk-group-item__cb:checked', listEl) : [];
    if (!checked.length) {
      showToast('Отметьте хотя бы одно сообщество', 'error');
      return;
    }

    var btn = qs('#vc_multi_submit', root);
    if (btn) btn.disabled = true;

    var tasks = Array.prototype.slice.call(checked).map(function (cb) {
      var body = {
        vk_group_id: cb.value,
        forward_posts: sw.forward_posts !== false,
        sync_comments: !!sw.sync_comments,
      };
      if (tgChainId) body.tg_chain_id = tgChainId;
      else body.max_chat_id = maxId;
      if (tokenEl && tokenEl.value.trim()) body.vk_token = tokenEl.value.trim();
      return postJson('/vk-chains', body);
    });

    Promise.allSettled(tasks).then(function (results) {
      var ok = results.filter(function (r) { return r.status === 'fulfilled'; }).length;
      var fail = results.length - ok;
      if (ok) showToast('Создано связок: ' + ok + (fail ? (', ошибок: ' + fail) : ''), ok === results.length ? 'success' : 'info');
      else showToast('Не удалось создать связки', 'error');
      renderTgChains();
    });
  }

  function renderVkConnectBanner() {
    var vkInt = integrationsCache.find(function (i) {
      return i.platform === 'vk' && i.status === 'connected';
    });
    if (vkInt) return '';
    return (
      '<div class="chains-connect-banner">' +
      '<span>VK не подключён — укажите токен сообщества вручную или подключите в «Интеграции».</span>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-route-jump="integrations">Подключить VK</button>' +
      '</div>'
    );
  }

  function renderVkChainCardHtml(c, tgChains) {
    var tgSrc = findTgChainForVk(c, tgChains);
    var tg = tgSrc ? tgChainTgDisplayName(tgSrc) : { title: 'Telegram', sub: 'нет связки TG→MAX' };
    var mx = tgChainMaxDisplayName(c);
    var shortId = String(c.id || '').slice(0, 8);
    var html =
      '<article class="chain-card tg-chain-card' +
      (c.active ? '' : ' is-paused') +
      (!tgSrc || !tgSrc.active ? ' is-warn' : '') +
      '" data-vk-chain-id="' +
      esc(c.id) +
      '">';
    html += '<header class="chain-card__header">';
    html +=
      '<span class="chain-status-badge chain-status-badge--' +
      (c.active ? 'active' : 'paused') +
      '">' +
      (c.active ? 'Активна' : 'На паузе') +
      '</span>';
    if (!tgSrc) {
      html += '<span class="chain-status-badge chain-status-badge--paused">нет TG→MAX</span>';
    }
    if (shortId) html += '<span class="chain-card__id" title="' + esc(c.id) + '">#' + esc(shortId) + '</span>';
    html += '</header>';
    html += '<div class="chain-card__flow">';
    html += '<div class="chain-card__node chain-card__node--tg">';
    html += '<span class="chain-card__platform-icon">TG</span>';
    html += '<div class="chain-card__node-info">';
    html += '<span class="chain-card__node-name">' + esc(tg.title) + '</span>';
    html +=
      '<span class="chain-card__node-id">' +
      esc(tg.sub || (mx.title ? 'MAX: ' + mx.title : '')) +
      '</span>';
    html += '</div></div>';
    html += '<div class="chain-card__connector"><i data-lucide="arrow-right"></i></div>';
    html += '<div class="chain-card__node chain-card__node--vk">';
    html += '<span class="chain-card__platform-icon">VK</span>';
    html += '<div class="chain-card__node-info">';
    var vkDisplayName = c.vk_name || 'Сообщество ' + (c.vk_group_id || '—');
    var vkUrl = c.vk_screen_name ? 'vk.com/' + c.vk_screen_name : 'vk.com/club' + (c.vk_group_id || '');
    html += '<span class="chain-card__node-name">' + esc(vkDisplayName) + '</span>';
    html +=
      '<a href="https://' +
      esc(vkUrl) +
      '" target="_blank" class="chain-card__node-id chain-card__node-link">' +
      esc(vkUrl) +
      '</a>';
    html += '</div></div></div>';
    html += '<div class="chain-card__stats">';
    html +=
      '<span><i data-lucide="send"></i> Сегодня: <strong>' + esc(fmtNum(c.forwarded_today)) + '</strong></span>';
    if (c.sync_comments) html += '<span><i data-lucide="message-circle"></i> Комментарии VK↔MAX</span>';
    if (c.errors_today) {
      html +=
        '<span class="is-error"><i data-lucide="alert-triangle"></i> Ошибок: ' +
        esc(fmtNum(c.errors_today)) +
        '</span>';
    }
    html += '</div>';
    html += '<div class="vk-chain-check-slot"></div>';
    html += '<footer class="chain-card__footer">';
    html += '<div class="chain-card__toggles">';
    html +=
      '<label class="tg-chain-mini-toggle"><span>Посты</span><span class="switch' +
      (c.forward_posts !== false ? ' on' : '') +
      '" data-vk-chain-field="forward_posts" role="switch" tabindex="0"></span></label>';
    html +=
      '<label class="tg-chain-mini-toggle"><span>Комментарии</span><span class="switch' +
      (c.sync_comments ? ' on' : '') +
      '" data-vk-chain-field="sync_comments" role="switch" tabindex="0"></span></label>';
    html +=
      '<label class="tg-chain-mini-toggle"><span>Пересылка</span><span class="switch' +
      (c.active ? ' on' : '') +
      '" data-vk-chain-field="active" role="switch" tabindex="0"></span></label>';
    html += '</div>';
    html += '<div class="chain-card__actions-end">';
    html +=
      '<button type="button" class="btn btn-ghost btn-sm" data-check-vk-chain title="Проверить токен, права и TG→MAX"><i data-lucide="shield-check"></i> Проверить</button>';
    html +=
      '<button type="button" class="btn btn-ghost btn-sm" data-test-vk-chain title="Короткий пост на стену, сразу удаляется">Тест</button>';
    html +=
      '<button type="button" class="btn btn-danger btn-sm" data-del-vk-chain><i data-lucide="trash-2"></i></button>';
    html += '</div></footer></article>';
    return html;
  }

  function bindVkChainCard(card, chain) {
    var chainId = chain.id;
    qsa('[data-vk-chain-field]', card).forEach(function (sw) {
      sw.addEventListener('click', function (e) {
        e.stopPropagation();
        var field = sw.getAttribute('data-vk-chain-field');
        var next = !sw.classList.contains('on');
        var patch = {};
        patch[field] = next;
        patchJson('/vk-chains/' + encodeURIComponent(chainId), patch)
          .then(function () {
            sw.classList.toggle('on', next);
            if (field === 'active') {
              card.classList.toggle('is-paused', !next);
              var badge = qs('.chain-status-badge', card);
              if (badge) {
                badge.className = 'chain-status-badge chain-status-badge--' + (next ? 'active' : 'paused');
                badge.textContent = next ? 'Активна' : 'На паузе';
              }
            }
            showToast('Сохранено', 'success');
          })
          .catch(function (err) {
            showToast(err.message || 'Ошибка', 'error');
          });
      });
    });
    var checkBtn = qs('[data-check-vk-chain]', card);
    if (checkBtn) {
      checkBtn.addEventListener('click', function () {
        var slot = qs('.vk-chain-check-slot', card);
        checkBtn.disabled = true;
        runVkChainCheck({ chainId: chainId, slot: slot }).finally(function () {
          checkBtn.disabled = false;
        });
      });
    }
    var testBtn = qs('[data-test-vk-chain]', card);
    if (testBtn) {
      testBtn.addEventListener('click', function () {
        showConfirm(
          'Отправить тестовый пост?',
          'На стену сообщества уйдёт короткий пост «Проверка связки» и сразу будет удалён.',
          function () {
            var slot = qs('.vk-chain-check-slot', card);
            testBtn.disabled = true;
            runVkChainCheck({ chainId: chainId, slot: slot, publishTest: true }).finally(function () {
              testBtn.disabled = false;
            });
          },
        );
      });
    }
    var del = qs('[data-del-vk-chain]', card);
    if (del) {
      del.addEventListener('click', function () {
        showConfirm('Удалить VK-связку?', 'Публикация в VK для этого канала прекратится.', function () {
          deleteReq('/vk-chains/' + encodeURIComponent(chainId))
            .then(function () {
              showToast('Удалено', 'success');
              renderTgChains();
            })
            .catch(function (err) {
              showToast(err.message || 'Ошибка', 'error');
            });
        });
      });
    }
  }

  function submitVkChainFromForm(root) {
    var tgChainId = readVkFormTgChainId(root);
    var maxId = readVkFormMaxChatId(root);
    var groupIdEl = qs('#vc_group_id', root);
    var tokenEl = qs('#vc_token', root);
    var vkGroup = groupIdEl ? String(groupIdEl.value || '').trim().replace(/^-/, '') : '';
    var vkToken = tokenEl ? String(tokenEl.value || '').trim() : '';
    var vkInt = integrationsCache.find(function (i) {
      return i.platform === 'vk' && i.status === 'connected';
    });
    if (!vkToken && vkInt && vkInt.token) vkToken = String(vkInt.token).trim();
    var sw = readSwitches(root);
    if (!tgChainId && !maxId) {
      showToast('Выберите канал Telegram из связки TG→MAX', 'error');
      return;
    }
    if (!vkGroup) {
      var listEl = qs('#vc_groups_list', root);
      var checked = listEl ? qsa('.vk-group-item__cb:checked', listEl) : [];
      if (checked.length > 1) {
        submitVkChainsMulti(root, vkInt);
        return;
      }
      showToast('Выберите сообщество ВКонтакте из списка или найдите по ссылке', 'error');
      return;
    }
    if (!vkToken) {
      showToast('Укажите токен VK или подключите VK в «Интеграциях»', 'error');
      return;
    }
    var btn = qs('#vc_submit', root);
    if (btn) btn.disabled = true;
    var body = {
      vk_group_id: vkGroup,
      forward_posts: sw.forward_posts !== false,
      sync_comments: !!sw.sync_comments,
    };
    if (tgChainId) body.tg_chain_id = tgChainId;
    else body.max_chat_id = maxId;
    if (tokenEl && tokenEl.value.trim()) body.vk_token = tokenEl.value.trim();
    postJson('/vk-chains', body)
      .then(function () {
        showToast('VK-связка создана', 'success');
        renderTgChains();
      })
      .catch(function (e) {
        showToast(e.message || 'Ошибка', 'error');
      })
      .finally(function () {
        if (btn) btn.disabled = false;
      });
  }

  function renderVkChainsPage(main) {
    Promise.all([
      getJson('/vk-chains'),
      getJson('/tg-chains').catch(function () {
        return { chains: [] };
      }),
      fetchTelegramLinkedChats(false).catch(function () {
        return { channels: tgLinkedChatsCache };
      }),
    ])
      .then(function (bundle) {
        if (currentRoute !== 'tgchains' || chainsPlatformTab !== 'vk') return;
        var data = bundle[0];
        var tgData = bundle[1];
        var tgChats = bundle[2].channels || tgLinkedChatsCache || [];
        if (tgChats.length) tgLinkedChatsCache = tgChats;
        var tgChains = tgData.chains || [];
        vkPageTgChainsCache = tgChains;
        var chains = data.chains || [];
        var st = data.stats || {};
        var vkInt = integrationsCache.find(function (i) {
          return i.platform === 'vk' && i.status === 'connected';
        });
        var filtered = filterChainsList(chains, 'vk');
        if (!chains.length) chainsWizardCollapsed = false;
        var activeTgChains = tgChains.filter(function (c) {
          return c.active;
        });

        var html = '<div class="chains-hub tg-chains-page">';
        html += renderChainsPageHead('vk', st);
        html += renderChainsPlatformTabs('vk', {
          tg: tgChains.length,
          vk: chains.length,
        });
        html += renderVkConnectBanner();
        html += '<div class="chains-layout">';

        html += renderChainsWizardPanelHead('Новая связка', 'plus-circle');
        html += '<div class="chains-wizard-steps">';
        html += '<div class="chains-wizard-step" data-wizard-step="1">① Telegram</div>';
        html += '<div class="chains-wizard-step" data-wizard-step="2">② VK</div>';
        html += '<div class="chains-wizard-step" data-wizard-step="3">③ Проверка</div>';
        html += '</div>';
        html +=
          '<div class="chains-requirements"><strong>Как это работает</strong><ul>' +
          '<li>Выберите <strong>канал Telegram</strong> из уже настроенной пересылки Telegram → MAX</li>' +
          '<li>Выберите <strong>сообщество VK</strong> из списка (или вставьте ссылку)</li>' +
          '<li>Нажмите «Проверить», чтобы убедиться, что публикация на стену возможна</li>' +
          '</ul></div>';
        html += '<div class="forwarding-add-form forwarding-add-form--picks">';

        html += '<div class="form-group">';
        html += '<label>Канал Telegram — откуда брать посты</label>';
        html += buildVkTgChainSelect(tgChains);
        html += '<p class="form-hint" id="vc_tg_max_hint"></p>';
        html += '<input type="hidden" id="vc_max" value=""/>';
        if (!activeTgChains.length) {
          html +=
            '<div class="chains-connect-banner" style="margin-top:8px">' +
            '<span>Сначала создайте связку Telegram → MAX — из неё подтянется канал.</span>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-chains-tab="tg">Настроить TG → MAX</button>' +
            '</div>';
        }
        html += '</div>';

        if (!vkInt) {
          html +=
            '<div class="form-group">' +
            '<label>Токен пользователя VK <span class="label-hint">— права: wall, photos, video (не токен сообщества)</span></label>' +
            '<input class="input mono" id="vc_token" type="password" placeholder="vk1.a.xxxxxxxx"/>' +
            '<p class="form-hint">Токен сообщества публикует только текст: VK не даёт ему загрузку фото и видео на стену.</p>' +
            '</div>';
        } else {
          html += '<input type="hidden" id="vc_token" value=""/>';
        }

        html += '<div class="form-group">';
        html += '<div class="flex-between" style="align-items:center;gap:8px;margin-bottom:6px">';
        html += '<label style="margin:0">Сообщество ВКонтакте</label>';
        html +=
          '<button type="button" class="btn btn-ghost btn-sm" id="vc_load_groups_btn"><i data-lucide="refresh-cw"></i> Обновить список</button>';
        html += '</div>';
        html += '<div class="vk-community-search-row">';
        html +=
          '<input class="input" id="vc_community_input" placeholder="Поиск по названию или вставьте vk.com/…" autocomplete="off"/>';
        html +=
          '<button type="button" class="btn btn-secondary btn-sm" id="vc_resolve_btn" style="white-space:nowrap">Найти</button>';
        html += '</div>';
        html +=
          '<p class="form-hint">Список сообществ, где вы админ, загружается сам. Поиск фильтрует его; «Найти» — если сообщества нет в списке.</p>';
        html += '<div id="vc_community_result" style="margin-top:8px"></div>';
        html += '<div id="vc_groups_list" style="margin-top:8px"></div>';
        html += '<div id="vc_multi_bar"></div>';
        html += '<input type="hidden" id="vc_group_id"/>';
        html += '</div>';

        html += '<div id="vc_pair_preview" class="tg-chain-pair-live is-empty"></div>';
        html += '<div id="vcToggles">';
        html += toggleRow('forward_posts', 'Публиковать посты Telegram → VK', 'Текст и фото как в Telegram', true);
        html += toggleRow('sync_comments', 'Синхронизировать комментарии', 'VK ↔ MAX miniapp', false);
        html += '</div>';
        html += '<div id="vc_check_result" class="vk-check-slot"></div>';
        html += '<div class="forwarding-add-form-actions vk-chain-form-actions">';
        html +=
          '<button type="button" class="btn btn-ghost" id="vc_check"><i data-lucide="shield-check"></i> Проверить связку</button>';
        html +=
          '<button type="button" class="btn btn-ghost" id="vc_test_post" title="Опубликует короткий пост и сразу удалит его">Тестовый пост</button>';
        html +=
          '<button type="button" class="btn btn-primary" id="vc_submit"><i data-lucide="zap"></i> Создать связку</button>';
        html += '</div></div></div></section>';

        html += '<section class="chains-panel chains-panel--list">';
        html += '<div class="chains-panel-head"><h3><i data-lucide="layers"></i> Настроенные связки</h3></div>';
        html += '<div class="chains-panel-body">';
        html += renderChainsToolbar(filtered.length, chains.length);
        html += '<div class="chains-list-grid">';
        if (filtered.length) {
          filtered.forEach(function (c) {
            html += renderVkChainCardHtml(c, tgChains);
          });
        } else {
          html += renderChainsEmptyState('vk', chains.length > 0);
        }
        html += '</div></div></section>';

        html += '</div></div>';
        main.innerHTML = html;
        bindChainsPlatformTabs(main);
        bindRouteJumpButtons(main);
        bindChainsListToolbar(main, 'vk', chains);
        bindVkCommunityPicker(main, vkInt || null);
        var submit = qs('#vc_submit', main);
        if (submit) {
          submit.addEventListener('click', function () {
            submitVkChainFromForm(main);
          });
        }
        var checkBtn = qs('#vc_check', main);
        if (checkBtn) {
          checkBtn.addEventListener('click', function () {
            var body = {
              vk_group_id: qs('#vc_group_id', main) ? String(qs('#vc_group_id', main).value || '').trim() : '',
            };
            var tgChainId = readVkFormTgChainId(main);
            var maxId = readVkFormMaxChatId(main);
            if (tgChainId) body.tg_chain_id = tgChainId;
            if (maxId) body.max_chat_id = maxId;
            var tokenEl = qs('#vc_token', main);
            if (tokenEl && tokenEl.value.trim()) body.vk_token = tokenEl.value.trim();
            if (!body.tg_chain_id && !body.max_chat_id) {
              showToast('Выберите канал Telegram', 'error');
              return;
            }
            if (!body.vk_group_id) {
              showToast('Выберите сообщество VK', 'error');
              return;
            }
            checkBtn.disabled = true;
            runVkChainCheck({ body: body, slot: qs('#vc_check_result', main) }).finally(function () {
              checkBtn.disabled = false;
            });
          });
        }
        var testBtn = qs('#vc_test_post', main);
        if (testBtn) {
          testBtn.addEventListener('click', function () {
            showConfirm(
              'Отправить тестовый пост?',
              'На стену сообщества уйдёт короткий пост «Проверка связки» и сразу будет удалён.',
              function () {
                var body = {
                  vk_group_id: qs('#vc_group_id', main)
                    ? String(qs('#vc_group_id', main).value || '').trim()
                    : '',
                };
                var tgChainId = readVkFormTgChainId(main);
                var maxId = readVkFormMaxChatId(main);
                if (tgChainId) body.tg_chain_id = tgChainId;
                if (maxId) body.max_chat_id = maxId;
                var tokenEl = qs('#vc_token', main);
                if (tokenEl && tokenEl.value.trim()) body.vk_token = tokenEl.value.trim();
                if (!body.vk_group_id) {
                  showToast('Выберите сообщество VK', 'error');
                  return;
                }
                testBtn.disabled = true;
                runVkChainCheck({
                  body: body,
                  slot: qs('#vc_check_result', main),
                  publishTest: true,
                }).finally(function () {
                  testBtn.disabled = false;
                });
              },
            );
          });
        }
        bindToggleRows(main, null);
        qsa('[data-vk-chain-id]', main).forEach(function (card) {
          var chainId = card.getAttribute('data-vk-chain-id');
          var chain = chains.find(function (c) {
            return c.id === chainId;
          });
          if (chain) bindVkChainCard(card, chain);
        });
        refreshIcons();
      })
      .catch(function (err) {
        if (err && err.message === 'auth') return;
        main.innerHTML = '<p class="muted">Ошибка: ' + esc(err.message || '') + '</p>';
      });
  }

  function buildMaxChannelSelectOptions(channels, options) {
    options = options || {};
    var list = channels || [];
    if (options.adminOnly) {
      var adminOnly = list.filter(function (ch) {
        return ch.botIsAdmin === true;
      });
      if (adminOnly.length) list = adminOnly;
    }
    if (!list.length) {
      return '<option value="">— нет каналов MAX (загрузите в «Интеграции») —</option>';
    }
    var opts = '<option value="">— выберите канал MAX —</option>';
    list.forEach(function (ch) {
      var label = (ch.title || 'Канал') + ' · ID ' + ch.id;
      if (ch.botIsAdmin) label += ' · админ';
      opts += '<option value="' + esc(String(ch.id)) + '">' + esc(label) + '</option>';
    });
    return opts;
  }

  function formatTgChainSource(c) {
    if (c.tg_channel_id) {
      var u = c.tg_username ? '@' + c.tg_username : '';
      return (
        '<span class="mono">' +
        esc(c.tg_channel_id) +
        '</span>' +
        (u ? '<div class="muted text-sm">' + esc(u) + '</div>' : '')
      );
    }
    return '<span class="mono">' + esc(c.tg_username ? '@' + c.tg_username : '—') + '</span>';
  }

  var mtprotoLoginId = null;
  var mtprotoNeedsPassword = false;

  function mtprotoStatusLabel(st) {
    if (!st) return 'Не загружено';
    if (st.configured && st.session_valid === true) {
      return st.user_display ? 'Подключено: ' + st.user_display : 'Подключено';
    }
    if (st.has_session && st.session_valid === false) return 'Сессия недействительна';
    if (st.configured) return st.user_display || 'Сессия сохранена';
    if (st.has_credentials && !st.has_session) return 'Нужен вход по телефону';
    return 'Не настроено';
  }

  function buildMtprotoPanelHtml() {
    var html = '<div class="card-like mb-md mtproto-panel" id="ci_mtproto_panel">';
    html += '<div class="flex-between" style="align-items:flex-start;gap:12px;flex-wrap:wrap">';
    html += '<div><h2 class="forwarding-section-title" style="margin:0">MTProto — user-аккаунт Telegram</h2>';
    html +=
      '<p class="muted text-sm" style="margin:6px 0 0;line-height:1.45">Нужен для синхронизации комментариев MAX↔TG и переноса архива канала. Ключи — на <a href="https://my.telegram.org/apps" target="_blank" rel="noopener">my.telegram.org</a>. Аккаунт должен видеть канал (участник или админ).</p></div>';
    html += '<span class="mtproto-status-badge" id="ci_mtproto_badge">…</span></div>';
    html += '<div id="ci_mtproto_hint" class="muted text-sm mt-sm" style="line-height:1.45"></div>';
    html += '<div class="mtproto-grid mt-md">';
    html +=
      '<div class="form-group"><label>api_id</label><input class="input" id="ci_mtproto_api_id" inputmode="numeric" placeholder="12345678" /></div>';
    html +=
      '<div class="form-group"><label>api_hash</label><input class="input" id="ci_mtproto_api_hash" type="password" autocomplete="off" placeholder="из my.telegram.org" /></div>';
    html += '</div>';
    html += '<div class="mt-sm"><button type="button" class="btn btn-ghost btn-sm" id="ci_mtproto_save_creds">Сохранить ключи</button></div>';
    html += '<div id="ci_mtproto_login_block" class="mtproto-login-block mt-md hidden">';
    html += '<div class="mtproto-grid">';
    html +=
      '<div class="form-group"><label>Телефон</label><input class="input" id="ci_mtproto_phone" placeholder="+79001234567" autocomplete="tel" /></div>';
    html +=
      '<div class="form-group"><label>Код из Telegram</label><input class="input" id="ci_mtproto_code" inputmode="numeric" autocomplete="one-time-code" placeholder="12345" /></div>';
    html += '</div>';
    html +=
      '<div class="form-group hidden" id="ci_mtproto_pw_wrap"><label>Пароль 2FA</label><input class="input" id="ci_mtproto_password" type="password" autocomplete="current-password" placeholder="если включён" /></div>';
    html += '<div class="flex-between mt-sm" style="flex-wrap:wrap;gap:8px">';
    html += '<button type="button" class="btn btn-ghost btn-sm" id="ci_mtproto_send_code">Отправить код</button>';
    html += '<button type="button" class="btn btn-primary btn-sm" id="ci_mtproto_confirm">Подтвердить вход</button>';
    html += '</div></div>';
    html += '<div class="mtproto-actions mt-md">';
    html += '<button type="button" class="btn btn-ghost btn-sm" id="ci_mtproto_test">Проверить подключение</button>';
    html += '<button type="button" class="btn btn-danger btn-sm" id="ci_mtproto_logout">Выйти из аккаунта</button>';
    html += '</div></div>';
    return html;
  }

  function applyMtprotoStatusToPanel(main, st) {
    var badge = qs('#ci_mtproto_badge', main);
    var hint = qs('#ci_mtproto_hint', main);
    var arch = qs('#ci_archive', main);
    var loginBlock = qs('#ci_mtproto_login_block', main);
    var pwWrap = qs('#ci_mtproto_pw_wrap', main);
    var apiIdIn = qs('#ci_mtproto_api_id', main);
    var apiHashIn = qs('#ci_mtproto_api_hash', main);
    if (badge) {
      badge.textContent = mtprotoStatusLabel(st);
      badge.className =
        'mtproto-status-badge' +
        (st && st.session_valid === true
          ? ' is-ok'
          : st && st.session_valid === false
            ? ' is-err'
            : '');
    }
    if (hint) {
      hint.textContent = (st && st.hint) || '';
    }
    if (arch && st) {
      arch.disabled = !st.configured;
    }
    if (loginBlock && st) {
      if (st.has_session) {
        loginBlock.classList.add('hidden');
      } else {
        loginBlock.classList.remove('hidden');
      }
    }
    if (pwWrap) {
      if (mtprotoNeedsPassword) pwWrap.classList.remove('hidden');
      else pwWrap.classList.add('hidden');
    }
    if (apiIdIn && st && st.api_id != null && !apiIdIn.value) {
      apiIdIn.value = String(st.api_id);
    }
  }

  function refreshMtprotoPanel(main) {
    return getJsonAbs(API_CHANNEL_IMPORT + '/mtproto')
      .then(function (st) {
        applyMtprotoStatusToPanel(main, st);
        return st;
      })
      .catch(function () {
        applyMtprotoStatusToPanel(main, null);
      });
  }

  function bindMtprotoPanel(main) {
    refreshMtprotoPanel(main);
    var saveCreds = qs('#ci_mtproto_save_creds', main);
    if (saveCreds) {
      saveCreds.addEventListener('click', function () {
        var apiId = (qs('#ci_mtproto_api_id', main).value || '').trim();
        var apiHash = (qs('#ci_mtproto_api_hash', main).value || '').trim();
        if (!apiId || !apiHash) {
          showToast('Укажите api_id и api_hash', 'error');
          return;
        }
        saveCreds.disabled = true;
        putJsonAbs(API_CHANNEL_IMPORT + '/mtproto/credentials', {
          api_id: apiId,
          api_hash: apiHash,
        })
          .then(function () {
            showToast('Ключи сохранены', 'success');
            mtprotoLoginId = null;
            mtprotoNeedsPassword = false;
            return refreshMtprotoPanel(main);
          })
          .catch(function (e) {
            showToast(e.message || 'Ошибка', 'error');
          })
          .finally(function () {
            saveCreds.disabled = false;
          });
      });
    }
    var sendCode = qs('#ci_mtproto_send_code', main);
    if (sendCode) {
      sendCode.addEventListener('click', function () {
        var phone = (qs('#ci_mtproto_phone', main).value || '').trim();
        if (!phone) {
          showToast('Укажите номер телефона', 'error');
          return;
        }
        sendCode.disabled = true;
        postJsonAbs(API_CHANNEL_IMPORT + '/mtproto/send-code', { phone: phone })
          .then(function (data) {
            mtprotoLoginId = data.login_id || null;
            mtprotoNeedsPassword = false;
            var pw = qs('#ci_mtproto_pw_wrap', main);
            if (pw) pw.classList.add('hidden');
            showToast(
              data.is_code_via_app
                ? 'Код отправлен в приложение Telegram'
                : 'Код отправлен (SMS или Telegram)',
              'success',
            );
          })
          .catch(function (e) {
            showToast(e.message || 'Ошибка', 'error');
          })
          .finally(function () {
            sendCode.disabled = false;
          });
      });
    }
    var confirmBtn = qs('#ci_mtproto_confirm', main);
    if (confirmBtn) {
      confirmBtn.addEventListener('click', function () {
        if (mtprotoNeedsPassword && mtprotoLoginId) {
          var password = (qs('#ci_mtproto_password', main).value || '').trim();
          if (!password) {
            showToast('Введите пароль 2FA', 'error');
            return;
          }
          confirmBtn.disabled = true;
          postJsonAbs(API_CHANNEL_IMPORT + '/mtproto/password', {
            login_id: mtprotoLoginId,
            password: password,
          })
            .then(function (data) {
              mtprotoLoginId = null;
              mtprotoNeedsPassword = false;
              showToast('Вход выполнен: ' + (data.user_display || 'OK'), 'success');
              return refreshMtprotoPanel(main);
            })
            .catch(function (e) {
              showToast(e.message || 'Ошибка', 'error');
            })
            .finally(function () {
              confirmBtn.disabled = false;
            });
          return;
        }
        if (!mtprotoLoginId) {
          showToast('Сначала отправьте код', 'error');
          return;
        }
        var code = (qs('#ci_mtproto_code', main).value || '').trim();
        if (!code) {
          showToast('Введите код', 'error');
          return;
        }
        confirmBtn.disabled = true;
        postJsonAbs(API_CHANNEL_IMPORT + '/mtproto/confirm', {
          login_id: mtprotoLoginId,
          code: code,
        })
          .then(function (data) {
            if (data.needs_password) {
              mtprotoNeedsPassword = true;
              mtprotoLoginId = data.login_id || mtprotoLoginId;
              var pw = qs('#ci_mtproto_pw_wrap', main);
              if (pw) pw.classList.remove('hidden');
              showToast('Нужен пароль двухфакторной аутентификации', 'info');
              return;
            }
            mtprotoLoginId = null;
            mtprotoNeedsPassword = false;
            showToast('Вход выполнен: ' + (data.user_display || 'OK'), 'success');
            return refreshMtprotoPanel(main);
          })
          .catch(function (e) {
            showToast(e.message || 'Ошибка', 'error');
          })
          .finally(function () {
            confirmBtn.disabled = false;
          });
      });
    }
    var testBtn = qs('#ci_mtproto_test', main);
    if (testBtn) {
      testBtn.addEventListener('click', function () {
        testBtn.disabled = true;
        postJsonAbs(API_CHANNEL_IMPORT + '/mtproto/test', {})
          .then(function (data) {
            showToast('OK: ' + (data.user_display || 'подключено'), 'success');
            return getJsonAbs(API_CHANNEL_IMPORT + '/mtproto').then(function (st) {
              st.session_valid = true;
              if (data.user_display) st.user_display = data.user_display;
              applyMtprotoStatusToPanel(main, st);
            });
          })
          .catch(function (e) {
            showToast(e.message || 'Ошибка', 'error');
          })
          .finally(function () {
            testBtn.disabled = false;
          });
      });
    }
    var logoutBtn = qs('#ci_mtproto_logout', main);
    if (logoutBtn) {
      logoutBtn.addEventListener('click', function () {
        showConfirm('Выйти из user-аккаунта?', 'Сессия MTProto будет удалена с сервера.', function () {
          deleteAbs(API_CHANNEL_IMPORT + '/mtproto/session')
            .then(function () {
              mtprotoLoginId = null;
              mtprotoNeedsPassword = false;
              showToast('Сессия удалена', 'success');
              return refreshMtprotoPanel(main);
            })
            .catch(function (e) {
              showToast(e.message || 'Ошибка', 'error');
            });
        });
      });
    }
  }

  function renderChannelImport() {
    var main = qs('#mainContent');
    if (!main) return;
    clearChannelImportPoll();
    channelImportJobId = null;
    main.innerHTML = skeletonPage();

    Promise.all([
      fetchMaxLinkedChannels(false).catch(function () {
        return { channels: maxLinkedChatsCache };
      }),
      fetchTelegramLinkedChats(false).catch(function () {
        return { channels: tgLinkedChatsCache };
      }),
    ])
      .then(function (bundle) {
        if (currentRoute !== 'channelimport') return;
        var maxChannels = bundle[0].channels || maxLinkedChatsCache || [];
        var tgChats = bundle[1].channels || tgLinkedChatsCache || [];

        var html = buildMtprotoPanelHtml();
        html += '<div class="card-like mb-md forwarding-section" id="forwarding-section">';
        html += '<h2 class="forwarding-section-title">Импорт канала Telegram → MAX</h2>';
        html +=
          '<p class="muted text-sm" style="margin:0 0 16px;line-height:1.45">Выберите каналы. Без «Архива» — только <em>очередь обновлений</em> reader-бота. С «Архивом» — последние посты через MTProto (блок выше). Reader-бот <code>TG_READER_BOT_TOKEN</code> — админ в TG-канале.</p>';
        html += '<div class="forwarding-add-form forwarding-add-form--picks">';
        html +=
          '<div class="form-group"><div class="flex-between" style="align-items:center;gap:8px;margin-bottom:6px"><label style="margin:0">Канал MAX</label><button type="button" class="btn btn-ghost btn-sm" id="ci_refresh_max"><i data-lucide="refresh-cw"></i> Обновить</button></div><select class="select" id="ci_max">' +
          buildMaxChannelSelectOptions(maxChannels) +
          '</select></div>';
        html +=
          '<div class="form-group" id="ci_tg_wrap"><div class="flex-between" style="align-items:center;gap:8px;margin-bottom:6px"><label style="margin:0">Telegram-канал / чат</label><button type="button" class="btn btn-ghost btn-sm" id="ci_refresh_tg"><i data-lucide="refresh-cw"></i> Обновить</button></div>' +
          buildTelegramChannelSelect('ci_tg_select', tgChats, 'ci_tg_manual') +
          '</div>';
        html += '<div class="form-group" style="margin:0"><label class="checkbox-label">';
        html += '<input type="checkbox" id="ci_archive" disabled /> <strong>Архив канала</strong> (user-аккаунт, до 100 постов)</label>';
        html +=
          '<span class="muted text-sm" style="display:block;margin-top:4px">Включите после настройки MTProto выше</span></div>';
        html += '<div class="forwarding-add-form-actions">';
        html += '<button type="button" class="btn btn-primary" id="ci_start">Запустить анализ</button>';
        html += '<button type="button" class="btn btn-ghost" id="ci_cancel_job" disabled>Отменить задачу</button>';
        html += '</div>';
        html += '</div>';
        html +=
          '<div id="ci_meta_warn" class="hidden mt-sm" style="padding:10px 12px;border-radius:var(--radius-md);border:1px solid #f59e0b55;background:#fef3c722"></div>';
        html += '<div id="ci_pair" class="muted text-sm mt-sm"></div>';
        html += '<div class="mt-md"><span class="muted">Статус: </span><strong id="ci_status">—</strong></div>';
        html += '<div id="ci_hint" class="muted text-sm mt-sm" style="line-height:1.45"></div>';
        html += '<div class="mt-sm"><span class="muted">Подготовлено постов: </span><strong id="ci_count">0</strong></div>';
        html +=
          '<div id="ci_ready_block" class="hidden mt-md" style="padding:14px;border:1px solid var(--accent-border);border-radius:var(--radius-md);background:var(--accent-muted)">';
        html += '<p id="ci_ready_txt" class="text-sm" style="margin:0 0 10px"></p>';
        html += '<button type="button" class="btn btn-primary" id="ci_publish">Опубликовать в MAX</button>';
        html += '</div>';
        html += '</div>';
        main.innerHTML = html;

        var refreshMaxBtn = qs('#ci_refresh_max', main);
        if (refreshMaxBtn) {
          refreshMaxBtn.addEventListener('click', function () {
            refreshMaxBtn.disabled = true;
            fetchMaxLinkedChannels(true)
              .then(function (data) {
                var sel = qs('#ci_max', main);
                if (sel) sel.innerHTML = buildMaxChannelSelectOptions(data.channels || []);
                var n = (data.channels || []).length;
                showToast(
                  n ? 'Список MAX обновлён: ' + n : data.hint || 'Каналы не найдены',
                  n ? 'success' : 'info',
                );
              })
              .catch(function (e) {
                showToast(e.message || 'Ошибка', 'error');
              })
              .finally(function () {
                refreshMaxBtn.disabled = false;
              });
          });
        }

        var refreshTgBtn = qs('#ci_refresh_tg', main);
        if (refreshTgBtn) {
          refreshTgBtn.addEventListener('click', function () {
            refreshTgBtn.disabled = true;
            fetchTelegramLinkedChats(true)
              .then(function (data) {
                var wrap = qs('#ci_tg_wrap', main);
                if (wrap) {
                  var labelRow = wrap.querySelector('.flex-between');
                  wrap.innerHTML = '';
                  if (labelRow) wrap.appendChild(labelRow);
                  var frag = document.createElement('div');
                  frag.innerHTML = buildTelegramChannelSelect(
                    'ci_tg_select',
                    data.channels || [],
                    'ci_tg_manual',
                  );
                  while (frag.firstChild) wrap.appendChild(frag.firstChild);
                }
                var n = (data.channels || []).length;
                showToast(
                  n ? 'Список Telegram обновлён: ' + n : data.hint || 'Чаты не найдены',
                  n ? 'success' : 'info',
                );
              })
              .catch(function (e) {
                showToast(e.message || 'Ошибка', 'error');
              })
              .finally(function () {
                refreshTgBtn.disabled = false;
                refreshIcons();
              });
          });
        }

        bindChannelImportHandlers(main);
        bindMtprotoPanel(main);
        refreshIcons();
      })
      .catch(function (err) {
        if (err && err.message === 'auth') return;
        if (currentRoute !== 'channelimport') return;
        main.innerHTML =
          '<p class="muted">Не удалось загрузить списки каналов: ' + esc(err.message || '') + '</p>';
      });
  }

  function bindChannelImportHandlers(main) {
    var readyBlock = qs('#ci_ready_block', main);
    var publishBtn = qs('#ci_publish', main);
    var startBtn = qs('#ci_start', main);

    function applyImportMeta(meta) {
      var warn = qs('#ci_meta_warn', main);
      if (meta && meta.mtproto) {
        applyMtprotoStatusToPanel(main, meta.mtproto);
      } else if (meta && meta.user_archive_ready) {
        var archOnly = qs('#ci_archive', main);
        if (archOnly) archOnly.disabled = false;
      }
      if (!warn || !meta) return;
      if (!meta.reader_token_ok) {
        warn.textContent = meta.hint || 'Не настроен токен Telegram для импорта.';
        warn.classList.remove('hidden');
      } else if (meta.reader_uses_main_token && meta.hint) {
        warn.textContent = meta.hint;
        warn.classList.remove('hidden');
      } else {
        warn.classList.add('hidden');
      }
    }

    function setUi(job) {
      var st = qs('#ci_status', main);
      var cnt = qs('#ci_count', main);
      var hint = qs('#ci_hint', main);
      var cancelBtn = qs('#ci_cancel_job', main);
      var pair = qs('#ci_pair', main);
      var labels = {
        scanning: 'Сканирование Telegram…',
        archive_fetch: 'Загрузка архива…',
        ready: 'Анализ завершён',
        publishing: 'Публикация в MAX…',
        error: 'Ошибка',
      };
      if (pair && job.tg_channel && job.max_channel_id) {
        pair.textContent = 'Маршрут: ' + job.tg_channel + ' → MAX ' + job.max_channel_id;
      }
      if (st) {
        if (job.status === 'error' && job.error_message) {
          st.textContent = 'Ошибка: ' + String(job.error_message);
        } else if (job.status === 'scanning' && job.scan_idle_rounds != null && job.scan_idle_max) {
          st.textContent =
            labels.scanning +
            ' (' +
            Math.min(Number(job.scan_idle_rounds) + 1, job.scan_idle_max) +
            '/' +
            job.scan_idle_max +
            ')';
        } else {
          st.textContent = labels[job.status] || job.status;
        }
      }
      if (hint) {
        hint.textContent = job.status_hint ? String(job.status_hint) : '';
      }
      if (cnt) cnt.textContent = String(job.staged_count != null ? job.staged_count : 0);
      if (startBtn) {
        startBtn.disabled = job.status === 'scanning' || job.status === 'archive_fetch' || job.status === 'publishing';
      }
      if (cancelBtn) {
        cancelBtn.disabled = !(
          channelImportJobId &&
          (job.status === 'scanning' || job.status === 'archive_fetch' || job.status === 'ready' || job.status === 'error')
        );
      }
      if (job.status === 'ready' && readyBlock) {
        readyBlock.classList.remove('hidden');
        var n = Number(job.staged_count || 0);
        var rt = qs('#ci_ready_txt', main);
        if (publishBtn) publishBtn.disabled = !job.can_publish;
        if (rt) {
          rt.textContent = n
            ? 'Готово к переносу: ' +
              n +
              ' сообщ. Публикация выполняется по одному с паузами (медиа сохраняются).'
            : 'Постов для переноса не найдено. См. подсказку выше.';
        }
      } else if (readyBlock) {
        readyBlock.classList.add('hidden');
      }
    }

    function beginPolling(jobId) {
      channelImportJobId = Number(jobId);
      if (startBtn) startBtn.disabled = true;
      qs('#ci_cancel_job', main).disabled = false;
      clearChannelImportPoll();
      channelImportPollTimer = window.setInterval(tickPoll, 1200);
      tickPoll();
    }

    function tickPoll() {
      if (channelImportJobId == null) return;
      var id = channelImportJobId;
      postJsonAbs(API_CHANNEL_IMPORT + '/jobs/' + encodeURIComponent(String(id)) + '/scan', {})
        .catch(function () {
          return getJsonAbs(API_CHANNEL_IMPORT + '/jobs/' + encodeURIComponent(String(id)));
        })
        .then(function (payload) {
          var job = payload && payload.job ? payload.job : payload;
          if (currentRoute !== 'channelimport') return;
          if (!job) return;
          setUi(job);
          if (job.status === 'ready' || job.status === 'error' || job.status === 'publishing') {
            clearChannelImportPoll();
            if (startBtn) startBtn.disabled = false;
            if (job.status === 'error' && job.error_message) {
              showToast(String(job.error_message), 'error');
            } else if (job.status === 'ready') {
              showToast(
                Number(job.staged_count || 0) > 0
                  ? 'Найдено постов: ' + job.staged_count
                  : 'Анализ завершён: постов в очереди нет',
                Number(job.staged_count || 0) > 0 ? 'success' : 'info',
              );
            }
          }
        })
        .catch(function (e) {
          if (e && e.message === 'auth') return;
          var msg = e && e.message ? String(e.message) : '';
          if (msg.indexOf('404') >= 0) {
            clearChannelImportPoll();
            if (startBtn) startBtn.disabled = false;
            setUi({
              status: 'ready',
              staged_count: 0,
              status_hint:
                'Задача завершена: в очереди Telegram не осталось постов для этого канала.',
              can_publish: false,
            });
            showToast('Постов не найдено', 'info');
            channelImportJobId = null;
            return;
          }
          clearChannelImportPoll();
          if (startBtn) startBtn.disabled = false;
          showToast(msg || 'Ошибка опроса задачи', 'error');
        });
    }

    getJsonAbs(API_CHANNEL_IMPORT + '/meta')
      .then(function (meta) {
        applyImportMeta(meta);
      })
      .catch(function () {});

    getJsonAbs(API_CHANNEL_IMPORT + '/jobs/active')
      .then(function (data) {
        if (data && data.job && data.job.id) {
          setUi(data.job);
          if (data.job.status === 'scanning' || data.job.status === 'archive_fetch') {
            beginPolling(data.job.id);
          } else if (data.job.status === 'ready') {
            channelImportJobId = Number(data.job.id);
          }
        }
      })
      .catch(function () {});

    qs('#ci_start', main).addEventListener('click', function () {
      var tg = readTelegramChannelPick('ci_tg_select', 'ci_tg_manual', main);
      var maxId = (qs('#ci_max', main).value || '').trim();
      if (!tg || !maxId) {
        showToast('Выберите Telegram- и MAX-канал', 'error');
        return;
      }
      if (startBtn) startBtn.disabled = true;
      var useArchive = qs('#ci_archive', main) && qs('#ci_archive', main).checked;
      var payload = { tg_channel: tg, max_channel_id: maxId };
      if (useArchive) {
        payload.archive = true;
        payload.archive_limit = 100;
      }
      setUi({
        status: useArchive ? 'archive_fetch' : 'scanning',
        staged_count: 0,
        tg_channel: tg,
        max_channel_id: maxId,
        scan_idle_rounds: 0,
        scan_idle_max: 5,
        status_hint: useArchive ? 'Загрузка архива канала…' : 'Запуск анализа…',
        can_publish: false,
      });
      postJsonAbs(API_CHANNEL_IMPORT + '/jobs', payload)
        .then(function (res) {
          if (!res || res.id == null) {
            showToast('Нет id задачи', 'error');
            if (startBtn) startBtn.disabled = false;
            return;
          }
          showToast('Анализ запущен', 'success');
          if (readyBlock) readyBlock.classList.add('hidden');
          if (res.job) setUi(res.job);
          beginPolling(res.id);
        })
        .catch(function (e) {
          if (startBtn) startBtn.disabled = false;
          showToast(e.message || 'Ошибка', 'error');
        });
    });

    qs('#ci_cancel_job', main).addEventListener('click', function () {
      if (!channelImportJobId) return;
      var id = channelImportJobId;
      showConfirm('Отменить задачу?', 'Черновик импорта будет удалён из базы.', function () {
        deleteAbs(API_CHANNEL_IMPORT + '/jobs/' + encodeURIComponent(String(id)))
          .then(function () {
            showToast('Отменено', 'success');
            clearChannelImportPoll();
            channelImportJobId = null;
            renderChannelImport();
          })
          .catch(function () {
            showToast('Не удалось отменить', 'error');
          });
      });
    });

    if (publishBtn) {
      publishBtn.addEventListener('click', function () {
        if (!channelImportJobId) {
          showToast('Нет активной задачи', 'error');
          return;
        }
        var id = channelImportJobId;
        publishBtn.disabled = true;
        setUi({ status: 'publishing', staged_count: 0, can_publish: false });
        postJsonAbs(API_CHANNEL_IMPORT + '/jobs/' + encodeURIComponent(String(id)) + '/publish', {})
          .then(function () {
            showToast('Готово. Данные импорта удалены из базы.', 'success');
            clearChannelImportPoll();
            channelImportJobId = null;
            renderChannelImport();
          })
          .catch(function (e) {
            publishBtn.disabled = false;
            showToast(e.message || 'Ошибка публикации', 'error');
          });
      });
    }

    refreshIcons();
  }
  function openChainModal() {
    renderTgChains();
    showToast('Форма настройки — на странице выше', 'info');
  }

  function apStatusLabel(status) {
    var map = {
      active: 'Активен',
      sent: 'Отправлен',
      paused: 'Пауза',
      failed: 'Ошибка',
    };
    return map[status] || status;
  }

  function renderAutoposts() {
    if (window.AutopostHub && window.AutopostHub.render) {
      window.AutopostHub.render();
      return;
    }
    var main = qs('#mainContent');
    if (main) main.innerHTML = '<p class="muted">Модуль автопостинга не загружен</p>';
  }

  function bindIntTabs(main) {
    qsa('[data-int-tab]', main).forEach(function (btn) {
      btn.addEventListener('click', function () {
        integrationsTab = btn.getAttribute('data-int-tab') || 'connections';
        renderIntegrations();
      });
    });
  }

  function integrationPlatformConnected(record) {
    return !!(record && record.status === 'connected' && integrationHasToken(record));
  }

  function renderIntegrationsPageHead(tg, vk, maxMeta, flows, analytics) {
    var tgOk = integrationPlatformConnected(tg);
    var vkOk = integrationPlatformConnected(vk);
    var maxChannels = (maxMeta && maxMeta.channelCount) || (maxMeta && maxMeta.channels && maxMeta.channels.length) || 0;
    var activeFlows = (flows || []).filter(function (f) {
      return f.enabled;
    }).length;
    var forwarded = (analytics && analytics.telegram && analytics.telegram.forwarded) || 0;
    var html = '<header class="int-page-head">';
    html += '<div class="int-page-head-text">';
    html += '<h2>Подключение платформ</h2>';
    html +=
      '<p>Здесь задаются API-токены и загружаются каналы. Чтобы связать каналы для пересылки — откройте раздел «Цепочки».</p>';
    html += '</div>';
    html += '<div class="int-status-pills">';
    html +=
      '<span class="int-status-pill' +
      (tgOk ? ' is-ok' : '') +
      '"><span class="int-pill-dot telegram"></span> Telegram · ' +
      (tgOk ? 'подключён' : 'не настроен') +
      '</span>';
    html +=
      '<span class="int-status-pill is-ok"><span class="int-pill-dot max"></span> MAX · ' +
      esc(String(maxChannels)) +
      ' кан.</span>';
    html +=
      '<span class="int-status-pill' +
      (vkOk ? ' is-ok' : '') +
      '"><span class="int-pill-dot vk"></span> VK · ' +
      (vkOk ? 'подключён' : 'не настроен') +
      '</span>';
    if (activeFlows > 0) {
      html +=
        '<span class="int-status-pill is-muted"><i data-lucide="git-branch"></i> Потоков: <strong>' +
        esc(String(activeFlows)) +
        '</strong></span>';
    }
    if (forwarded > 0) {
      html +=
        '<span class="int-status-pill is-muted"><i data-lucide="arrow-right-left"></i> Переслано: <strong>' +
        esc(String(forwarded)) +
        '</strong></span>';
    }
    html += '</div></header>';
    return html;
  }

  function renderIntegrationsGuide() {
    return (
      '<div class="int-guide">' +
      '<div class="int-guide-item"><div class="int-guide-icon telegram">1</div><div><strong>Платформы</strong><p>Токены Telegram и VK, списки каналов с правами бота.</p></div></div>' +
      '<div class="int-guide-arrow"><i data-lucide="arrow-right"></i></div>' +
      '<div class="int-guide-item"><div class="int-guide-icon max">2</div><div><strong>Цепочки</strong><p>Пары каналов TG→MAX с комментариями и опциями.</p><button type="button" class="btn btn-ghost btn-sm" data-route-jump="tgchains">Открыть цепочки</button></div></div>' +
      '<div class="int-guide-arrow"><i data-lucide="arrow-right"></i></div>' +
      '<div class="int-guide-item"><div class="int-guide-icon vk">3</div><div><strong>Потоки</strong><p>Простые правила «источник → MAX» с фильтрами по словам.</p></div></div>' +
      '</div>'
    );
  }

  function renderIntegrationsTabBar(flowsCount, logCount) {
    var tabs = [
      { id: 'connections', label: 'Платформы', icon: 'plug' },
      { id: 'flows', label: 'Потоки', icon: 'git-branch', badge: flowsCount || null },
      { id: 'analytics', label: 'Журнал', icon: 'bar-chart-2', badge: logCount || null },
    ];
    var html = '<div class="int-tabs" role="tablist">';
    tabs.forEach(function (tab) {
      html +=
        '<button type="button" role="tab" class="int-tab' +
        (integrationsTab === tab.id ? ' active' : '') +
        '" data-int-tab="' +
        tab.id +
        '" aria-selected="' +
        (integrationsTab === tab.id ? 'true' : 'false') +
        '"><i data-lucide="' +
        tab.icon +
        '"></i> ' +
        esc(tab.label);
      if (tab.badge) {
        html += ' <span class="int-tab-badge">' + esc(String(tab.badge)) + '</span>';
      }
      html += '</button>';
    });
    html += '</div>';
    return html;
  }

  function renderIntegrations() {
    var main = qs('#mainContent');
    if (!main) return;
    main.innerHTML = skeletonPage();
    Promise.all([
      getJson('/channels?summary=1').catch(function () { return { channels: [] }; }),
      getJsonAbs(API_INTEGRATIONS),
      getJsonAbs(API_FLOWS),
      getJsonAbs(API_INTEGRATIONS + '/meta/max'),
      getJsonAbs(API_INT_ANALYTICS),
      getJsonAbs(API_FLOWS + '/log?limit=50'),
    ])
      .then(function (bundle) {
        if (currentRoute !== 'integrations') return;
        channelsCache = (bundle[0].channels || channelsCache).length ? bundle[0].channels : channelsCache;
        integrationsCache = bundle[1].integrations || [];
        flowsCache = bundle[2].flows || [];
        intMaxMeta = bundle[3];
        var analytics = bundle[4];
        var logItems = bundle[5].items || [];
        var tg = integrationsCache.find(function (i) { return i.platform === 'telegram'; });
        var vk = integrationsCache.find(function (i) { return i.platform === 'vk'; });

        var html = '<div class="int-page">';
        html += renderIntegrationsPageHead(tg, vk, intMaxMeta, flowsCache, analytics);
        html += renderIntegrationsGuide();
        html += renderIntegrationsTabBar(flowsCache.length, logItems.length);

        if (integrationsTab === 'connections') {
          html += '<section class="int-section-block">';
          html += sectionHead(
            'Платформы',
            'MAX уже подключён через переменные окружения. Добавьте Telegram-бота и при необходимости VK.',
          );
          html += '<div class="integrations-stack">';
          maxLinkedChatsCache =
            intMaxMeta && intMaxMeta.channels && intMaxMeta.channels.length
              ? intMaxMeta.channels
              : maxLinkedChatsCache;
          html += maxIntegrationCardHtml(intMaxMeta);
          html += integrationCardHtml(
            'telegram',
            'Telegram Bot',
            'Источник постов и комментариев — токен от @BotFather',
            tg,
            'tg',
          );
          html += integrationCardHtml(
            'vk',
            'ВКонтакте',
            'Публикация Telegram → VK и работа с сообществами',
            vk,
            'vk',
          );
          html += '</div></section>';
        } else if (integrationsTab === 'flows') {
          html +=
            '<div class="int-info-callout"><i data-lucide="info"></i><div><strong>Потоки</strong> — упрощённые правила пересылки с фильтрами. Для полноценной связки TG→MAX с комментариями используйте <button type="button" class="btn btn-ghost btn-sm" data-route-jump="tgchains">Цепочки</button>.</div></div>';
          html += sectionHead('Активные потоки', 'Источник → MAX. Можно включать, тестировать и удалять.');
          html += '<div class="flows-list">';
          if (flowsCache.length) {
            flowsCache.forEach(function (f) {
              html += flowCardHtml(f);
            });
          } else {
            html += emptyState(
              'git-branch',
              'Потоков пока нет',
              'Создайте правило пересылки из Telegram или VK в MAX-канал.',
              '<button type="button" class="btn btn-primary" id="btnOpenFlowBuilder"><i data-lucide="plus"></i> Создать поток</button>',
            );
          }
          html += '</div>';
          if (flowsCache.length) {
            html +=
              '<div class="int-flows-toolbar"><button type="button" class="btn btn-primary" id="btnOpenFlowBuilder"><i data-lucide="plus"></i> Новый поток</button></div>';
          }
          html += '<div class="flow-builder hidden" id="flow-builder"></div>';
        } else {
          html += sectionHead('Статистика платформ', 'Сводка по подключённым источникам.');
          html += '<div class="analytics-grid">';
          html += analyticsCardHtml('telegram', analytics.telegram);
          html += analyticsCardHtml('vk', analytics.vk);
          html += '</div>';
          html +=
            '<div class="card-like mt-md int-log-card"><div class="card-header flex-between"><div><strong>Журнал пересылок</strong><p class="muted text-sm" style="margin:4px 0 0">Последние посты, прошедшие через потоки</p></div>';
          html += '<select class="select" id="flow-filter-select"><option value="">Все потоки</option>';
          flowsCache.forEach(function (f) {
            html += '<option value="' + esc(f.id) + '">' + esc(f.name || f.id) + '</option>';
          });
          html += '</select></div>';
          html += '<div class="forwarded-list">';
          logItems.forEach(function (item) {
            html += forwardedItemHtml(item);
          });
          if (!logItems.length) {
            html += emptyState(
              'inbox',
              'Пока пусто',
              'Когда потоки начнут пересылать посты, записи появятся здесь.',
            );
          }
          html += '</div></div>';
        }
        html += '</div>';
        main.innerHTML = html;
        bindIntTabs(main);
        bindIntegrationsPage(main);
        bindRouteJumpButtons(main);
        var tgRec = integrationsCache.find(function (i) {
          return i.platform === 'telegram' && i.status === 'connected';
        });
        if (tgRec) {
          tgLinkedChatsCache = tgRec.linkedChats || tgLinkedChatsCache;
          var panel = qs('[data-tg-chats-panel="' + tgRec.id + '"]', main);
          if (panel) {
            mountTelegramChatsPanel(panel, tgRec.id, tgLinkedChatsCache);
            bindTelegramChatsPanel(panel);
            fetchTelegramLinkedChats(true)
              .then(function (data) {
                mountTelegramChatsPanel(panel, tgRec.id, data.channels || []);
                bindTelegramChatsPanel(panel);
                var badge = qs('[data-int-tg-channels-badge="' + tgRec.id + '"]', main);
                if (badge) badge.textContent = String((data.channels || []).length);
                refreshIcons();
              })
              .catch(function () {});
          }
        }
        var maxPanel = qs('[data-max-chats-panel]', main);
        if (maxPanel) {
          mountMaxChatsPanel(maxPanel, maxLinkedChatsCache);
          bindMaxChatsPanel(maxPanel);
          fetchMaxLinkedChannels(true)
            .then(function (data) {
              mountMaxChatsPanel(maxPanel, data.channels || []);
              bindMaxChatsPanel(maxPanel);
              var metaEl = qs('[data-max-channels-meta]', main);
              if (metaEl && data.channels) {
                var admins = data.adminCount != null ? data.adminCount : 0;
                var vals = metaEl.querySelectorAll('.int-stat-val');
                if (vals[0]) vals[0].textContent = String(data.channels.length);
                if (vals[1]) vals[1].textContent = String(admins);
              }
              var badge = qs('.int-card--max .int-details-badge', main);
              if (badge) badge.textContent = String((data.channels || []).length);
              refreshIcons();
            })
            .catch(function () {});
        }
        refreshIcons();
      })
      .catch(function (err) {
        if (err && err.message === 'auth') return;
        main.innerHTML = '<p class="muted">Ошибка: ' + esc(err.message || '') + '</p>';
      });
  }

  function savedTokenBlockHtml(prefix, record) {
    if (!record || record.status !== 'connected' || !integrationHasToken(record)) {
      return '';
    }
    var token = record.token ? String(record.token) : '';
    var preview = integrationTokenPreview(record);
    var display = token || preview;
    var canCopy = token.length > 0;
    return (
      '<div class="saved-token-block">' +
      '<label class="saved-token-label">Токен бота</label>' +
      '<div class="saved-token-row">' +
      '<input class="input mono saved-token-input" type="password" readonly id="' +
      esc(prefix) +
      '-token-saved" value="' +
      esc(display) +
      '" placeholder="Токен сохранён"/>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-toggle-token="' +
      esc(prefix) +
      '-token-saved">Показать</button>' +
      (canCopy
        ? '<button type="button" class="btn btn-ghost btn-sm" data-copy-token="' +
          esc(prefix) +
          '-token-saved">Копировать</button>'
        : '') +
      '</div><p class="muted text-sm saved-token-hint">' +
      (token
        ? 'Токен сохранён. Введите новый в «Настроить» только для замены.'
        : 'Токен сохранён (' +
          esc(preview) +
          '). Полный токен не отображается — введите новый только для замены.') +
      '</p></div>'
    );
  }

  function integrationCardHtml(platform, title, desc, record, prefix) {
    var connected = record && record.status === 'connected';
    var hasToken = integrationHasToken(record);
    var savedToken = record && record.token ? String(record.token) : '';
    var logo = platform === 'vk' ? 'VK' : 'TG';
    var linkedCount = (record && record.linkedChats && record.linkedChats.length) || 0;
    var adminCount =
      record && record.linkedChats
        ? record.linkedChats.filter(function (c) {
            return c.botIsAdmin === true;
          }).length
        : 0;
    var settingsOpen = !connected || !hasToken ? ' open' : '';
    var channelsOpen = platform === 'telegram' && connected && linkedCount === 0 ? ' open' : '';

    var html =
      '<article class="integration-card' +
      (connected && hasToken ? ' connected' : '') +
      ' int-card--' +
      platform +
      '"><div class="int-card-header"><div class="int-logo ' +
      platform +
      '">' +
      logo +
      '</div><div class="int-info"><div class="int-name">' +
      esc(title) +
      '</div><div class="int-desc">' +
      esc(desc) +
      '</div></div><span class="int-status ' +
      (connected && hasToken ? 'connected' : 'disconnected') +
      '">' +
      (connected && hasToken
        ? '<i data-lucide="circle-check"></i> Подключён'
        : connected
          ? '<i data-lucide="alert-circle"></i> Нужен токен'
          : 'Не подключён') +
      '</span></div>';

    if (connected && record && !hasToken) {
      html +=
        '<div class="int-alert"><i data-lucide="alert-triangle"></i> Токен не задан — откройте «Настройки» и вставьте токен от ' +
        (platform === 'vk' ? 'VK' : '@BotFather') +
        '</div>';
    }

    if (connected && record) {
      html += '<div class="int-quick-stats">';
      if (platform === 'telegram') {
        html +=
          '<div class="int-stat"><span class="int-stat-val">' +
          esc(String(linkedCount)) +
          '</span><span class="int-stat-label">чатов</span></div>';
        html +=
          '<div class="int-stat"><span class="int-stat-val">' +
          esc(String(adminCount)) +
          '</span><span class="int-stat-label">админ</span></div>';
      }
      if (record.name) {
        html +=
          '<div class="int-stat"><span class="int-stat-val">' +
          esc(record.name) +
          '</span><span class="int-stat-label">бот</span></div>';
      }
      if (platform === 'vk' && record.groupId) {
        html +=
          '<div class="int-stat"><span class="int-stat-val">' +
          esc(String(record.groupId)) +
          '</span><span class="int-stat-label">сообщество</span></div>';
      }
      html += '</div>';
    }

    html +=
      '<details class="int-details int-details--settings"' +
      settingsOpen +
      '><summary><i data-lucide="settings"></i> Настройки подключения</summary><div class="int-details-body int-body" id="' +
      prefix +
      '-form">';
    if (connected && record) {
      html += savedTokenBlockHtml(prefix, record);
    }
    html +=
      '<div class="form-group"><label>' +
      (platform === 'vk' ? 'Access Token пользователя VK' : 'Bot Token') +
      '</label><input class="input mono" type="password" id="' +
      prefix +
      '-token" value="' +
      esc(savedToken) +
      '" placeholder="' +
      (hasToken ? 'Оставьте пустым, чтобы не менять · ' : '') +
      (platform === 'vk' ? 'Токен VK API (user, не community)' : 'Токен от @BotFather') +
      '" autocomplete="off"/><p class="muted text-sm form-hint">' +
      (platform === 'vk'
        ? 'Нужен user-токен с правами wall + photos + video. Токен сообщества публикует посты без фото и видео.'
        : 'Создайте бота через @BotFather. Без webhook — иначе перехват постов не работает.') +
      '</p></div>';

    if (platform === 'vk') {
      html +=
        '<div class="form-group"><label>ID сообщества VK</label><input class="input" id="vk-group" value="' +
        esc((record && record.groupId) || '') +
        '" placeholder="123456789"/></div>';
    } else {
      html +=
        '<div class="form-group"><label>Имя бота (необязательно)</label><input class="input" id="tg-name" value="' +
        esc((record && record.name) || '') +
        '" placeholder="@my_bot"/></div>';
    }

    html += '<div class="int-actions">';
    html +=
      '<button type="button" class="btn btn-primary" data-connect="' +
      platform +
      '"><i data-lucide="plug"></i> ' +
      (connected ? 'Сохранить' : 'Подключить') +
      '</button>';
    if (record && connected) {
      html +=
        '<button type="button" class="btn btn-ghost" data-test-int="' +
        esc(record.id) +
        '"><i data-lucide="activity"></i> Проверить связь</button>';
    }
    html += '</div></div></details>';

    if (platform === 'telegram' && connected && record) {
      html +=
        '<details class="int-details"' +
        channelsOpen +
        '><summary><i data-lucide="radio"></i> Каналы Telegram <span class="int-details-badge" data-int-tg-channels-badge="' +
        esc(record.id) +
        '">' +
        esc(String(linkedCount)) +
        '</span></summary><div class="int-details-body tg-chats-panel-wrap" data-tg-chats-panel="' +
        esc(record.id) +
        '"></div></details>';
    }

    html += '</article>';
    return html;
  }

  function testFlow(flowId, btn) {
    if (!flowId) return;
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Проверяю...';
    }
    postJsonAbs(API_FLOWS + '/' + encodeURIComponent(flowId) + '/test', {})
      .then(function (data) {
        if (data.ok) {
          showToast(
            'Тест: найдено ' +
              String(data.fetchedPosts ?? 0) +
              ', переслано ' +
              String(data.forwarded ?? 0),
            'success',
          );
        } else {
          showToast('Ошибка: ' + (data.error || 'неизвестно'), 'error');
        }
      })
      .catch(function () {
        showToast('Сетевая ошибка', 'error');
      })
      .finally(function () {
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = '<i data-lucide="activity"></i> Проверить';
          if (window.lucide) window.lucide.createIcons();
        }
      });
  }

  function flowCardHtml(f) {
    var srcName = f.source.channelUsername || f.source.channelId || f.source.platform;
    var destName = channelRegistryTitle(f.destination.channelId) || f.destination.channelId;
    var filterCount =
      (f.filters.keywords && f.filters.keywords.length ? 1 : 0) +
      (f.filters.excludeKeywords && f.filters.excludeKeywords.length ? 1 : 0) +
      (f.filters.mediaOnly ? 1 : 0) +
      (f.filters.delaySeconds > 0 ? 1 : 0);
    var flowTitle = f.name || srcName + ' → ' + destName;
    var html =
      '<article class="flow-card' +
      (f.enabled ? ' is-active' : ' is-paused') +
      '" data-flow-id="' +
      esc(f.id) +
      '">';
    html += '<div class="flow-card-head flex-between">';
    html +=
      '<div><div class="flow-card-title">' +
      esc(flowTitle) +
      '</div><div class="flow-card-sub muted text-sm">' +
      (f.enabled ? 'Активен' : 'На паузе') +
      (filterCount ? ' · ' + filterCount + ' фильтр(ов)' : '') +
      '</div></div>';
    html +=
      '<span class="switch' +
      (f.enabled ? ' on' : '') +
      '" data-flow-toggle="' +
      esc(f.id) +
      '" role="switch" tabindex="0" aria-label="Включить поток"></span>';
    html += '</div>';
    html += '<div class="flow-pipeline">';
    html += flowNodeHtml(f.source.platform, srcName);
    html += '<div class="flow-arrow"><i data-lucide="arrow-right"></i>';
    if (filterCount) {
      html += '<span class="flow-filter-badge"><i data-lucide="filter"></i> ' + filterCount + '</span>';
    }
    html += '</div>' + flowNodeHtml(f.destination.platform, destName);
    html += '</div>';
    html +=
      '<div class="flow-meta"><span class="flow-stat"><i data-lucide="send"></i> Переслано: <strong>' +
      esc(String(f.stats.totalForwarded || 0)) +
      '</strong></span><span class="flow-stat"><i data-lucide="clock"></i> Последний: <strong>' +
      esc(fmtRelativeTime(f.stats.lastForwardedAt)) +
      '</strong></span></div>';
    html +=
      '<div class="flow-actions"><button type="button" class="btn btn-ghost btn-sm" data-test-flow="' +
      esc(f.id) +
      '"><i data-lucide="activity"></i> Тест</button><button type="button" class="btn btn-ghost btn-sm" data-del-flow="' +
      esc(f.id) +
      '"><i data-lucide="trash-2"></i> Удалить</button></div></article>';
    return html;
  }

  function channelRegistryTitle(chatId) {
    var id = Number(chatId);
    var c = channelsCache.find(function (x) { return Number(x.chat_id) === id; });
    return c ? c.title || String(c.chat_id) : null;
  }

  function flowNodeHtml(platform, name) {
    var icon = platform === 'max' ? 'М' : platform === 'vk' ? 'VK' : 'TG';
    return (
      '<div class="flow-node"><div class="flow-node-icon ' +
      platformIconClass(platform) +
      '">' +
      icon +
      '</div><div class="flow-node-info"><div class="flow-node-platform">' +
      esc(platformLabel(platform)) +
      '</div><div class="flow-node-name">' +
      esc(name) +
      '</div></div></div>'
    );
  }

  function analyticsCardHtml(platform, stats) {
    var connected = stats && stats.connected;
    var icon = platform === 'vk' ? 'VK' : 'TG';
    var html =
      '<div class="analytics-card"><div class="analytics-header"><div class="int-logo ' +
      platformIconClass(platform) +
      '" style="width:28px;height:28px;font-size:12px">' +
      icon +
      '</div><span>' +
      esc(platformLabel(platform)) +
      '</span><span class="badge ' +
      (connected ? 'success' : 'disconnected') +
      '">' +
      (connected ? 'подключён' : 'не подключён') +
      '</span></div>';
    if (!connected) {
      return html + '<div class="analytics-empty"><i data-lucide="plug"></i><span>Подключите платформу</span></div></div>';
    }
    html +=
      '<div class="analytics-stats"><div class="a-stat"><div class="a-stat-val">' +
      esc(String(stats.totalPosts)) +
      '</div><div class="a-stat-label">постов</div></div><div class="a-stat"><div class="a-stat-val">' +
      esc(String(stats.forwarded)) +
      '</div><div class="a-stat-label">переслано</div></div><div class="a-stat"><div class="a-stat-val">' +
      esc(String(stats.channels)) +
      '</div><div class="a-stat-label">каналов</div></div></div></div>';
    return html;
  }

  function forwardedItemHtml(item) {
    var fromTag = item.fromPlatform === 'telegram' ? 'TG' : item.fromPlatform === 'vk' ? 'VK' : 'MAX';
    var toTag = item.toPlatform === 'telegram' ? 'TG' : item.toPlatform === 'vk' ? 'VK' : 'MAX';
    return (
      '<div class="forwarded-item" data-flow-id="' +
      esc(item.flowId) +
      '"><div class="fwd-from"><span class="fwd-platform ' +
      platformIconClass(item.fromPlatform) +
      '">' +
      fromTag +
      '</span><span class="fwd-channel">' +
      esc(item.fromChannel) +
      '</span></div><i data-lucide="arrow-right"></i><div class="fwd-to"><span class="fwd-platform ' +
      platformIconClass(item.toPlatform) +
      '">' +
      toTag +
      '</span><span class="fwd-channel">' +
      esc(item.toChannel) +
      '</span></div><div class="fwd-preview">' +
      esc(item.preview) +
      '</div><div class="fwd-time">' +
      esc(fmtRelativeTime(item.forwardedAt)) +
      '</div></div>'
    );
  }

  function bindIntegrationsPage(main) {
    qsa('[data-toggle-token]', main).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-toggle-token');
        var el = id ? qs('#' + id, main) : null;
        if (!el) return;
        var show = el.type === 'password';
        el.type = show ? 'text' : 'password';
        btn.textContent = show ? 'Скрыть' : 'Показать';
      });
    });
    qsa('[data-copy-token]', main).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-copy-token');
        var el = id ? qs('#' + id, main) : null;
        var v = el ? String(el.value || '') : '';
        if (!v) return;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(v).then(function () {
            showToast('Токен скопирован', 'success');
          });
        } else {
          showToast(v, 'info');
        }
      });
    });
    qsa('[data-connect]', main).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var platform = btn.getAttribute('data-connect');
        var el = qs('#' + (platform === 'vk' ? 'vk' : 'tg') + '-token', main);
        var token = el ? String(el.value || '').trim() : '';
        var body = { platform: platform, token: token };
        if (platform === 'telegram') {
          var n = qs('#tg-name', main);
          if (n && n.value.trim()) body.name = n.value.trim();
        } else {
          var g = qs('#vk-group', main);
          if (g && g.value.trim()) body.groupId = g.value.trim();
        }
        var rec = integrationsCache.find(function (i) { return i.platform === platform; });
        if (!token && !(rec && integrationHasToken(rec))) { showToast('Укажите токен', 'error'); return; }
        postJsonAbs(API_INTEGRATIONS + '/connect', body)
          .then(function (res) {
            if (res.integration) {
              var idx = integrationsCache.findIndex(function (i) {
                return i.id === res.integration.id || i.platform === res.integration.platform;
              });
              if (idx >= 0) integrationsCache[idx] = res.integration;
              else integrationsCache.push(res.integration);
            }
            if (res.channels && res.channels.length) {
              tgLinkedChatsCache = res.channels;
            }
            var n = (res.channels && res.channels.length) || 0;
            var msg = n ? 'Подключено. Найдено чатов: ' + n : (res.hint || 'Подключено');
            showToast(msg, n ? 'success' : 'info');
            renderIntegrations();
          })
          .catch(function (e) { showToast(e.message || 'Ошибка', 'error'); });
      });
    });
    qsa('[data-test-int]', main).forEach(function (btn) {
      btn.addEventListener('click', function () {
        postJsonAbs(API_INTEGRATIONS + '/' + encodeURIComponent(btn.getAttribute('data-test-int')) + '/test', {})
          .then(function (r) { showToast(r.ok ? r.info || 'OK' : r.error || 'Ошибка', r.ok ? 'success' : 'error'); })
          .catch(function (e) { showToast(e.message || 'Ошибка', 'error'); });
      });
    });
    qsa('[data-flow-toggle]', main).forEach(function (sw) {
      sw.addEventListener('click', function () {
        var id = sw.getAttribute('data-flow-toggle');
        var next = !sw.classList.contains('on');
        patchJsonAbs(API_FLOWS + '/' + encodeURIComponent(id) + '/toggle', { enabled: next })
          .then(function () { sw.classList.toggle('on', next); })
          .catch(function (e) { showToast(e.message || 'Ошибка', 'error'); });
      });
    });
    qsa('[data-test-flow]', main).forEach(function (btn) {
      btn.addEventListener('click', function () {
        testFlow(btn.getAttribute('data-test-flow'), btn);
      });
    });
    qsa('[data-del-flow]', main).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-del-flow');
        showConfirm('Удалить поток?', '', function () {
          deleteAbs(API_FLOWS + '/' + encodeURIComponent(id)).then(function () {
            showToast('Удалено', 'success');
            renderIntegrations();
          });
        });
      });
    });
    var ob = qs('#btnOpenFlowBuilder', main);
    if (ob) ob.addEventListener('click', function () { openFlowBuilder(main); });
    var ff = qs('#flow-filter-select', main);
    if (ff) {
      ff.addEventListener('change', function () {
        var fid = ff.value;
        qsa('.forwarded-item', main).forEach(function (row) {
          row.style.display = !fid || row.getAttribute('data-flow-id') === fid ? '' : 'none';
        });
      });
    }
  }

  function openFlowBuilder(main) {
    var host = qs('#flow-builder', main);
    if (!host) return;
    host.classList.remove('hidden');
    host.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    var tgBots = integrationsCache.filter(function (i) { return i.platform === 'telegram' && i.status === 'connected'; });
    var vkGroups = integrationsCache.filter(function (i) { return i.platform === 'vk' && i.status === 'connected'; });
    var maxChannels = (intMaxMeta && intMaxMeta.channels) || [];
    host.innerHTML =
      '<div class="flow-builder-head flex-between"><h3>Новый поток</h3><button type="button" class="btn btn-ghost btn-sm" id="fb_cancel"><i data-lucide="x"></i></button></div>' +
      '<div class="flow-builder-steps"><span class="flow-builder-step">① Источник</span><span class="flow-builder-step">② Фильтры</span><span class="flow-builder-step">③ MAX</span></div>' +
      '<div class="builder-grid">' +
      '<div class="builder-step"><div class="step-label"><span class="step-num">1</span> Источник</div>' +
      '<div class="form-group"><label>Платформа</label><select class="select" id="fb_src_platform"><option value="telegram">Telegram</option><option value="vk">VK</option></select></div>' +
      '<div class="form-group"><label>Интеграция</label><select class="select" id="fb_src_int">' +
      tgBots.map(function (b) { return '<option value="' + esc(b.id) + '">' + esc(b.name) + '</option>'; }).join('') +
      '</select></div><div id="fb_src_channel_wrap"></div></div>' +
      '<div class="builder-step"><div class="step-label"><span class="step-num">2</span> Фильтры <span class="step-optional">необязательно</span></div>' +
      '<div class="form-group"><label>Слова (через запятую)</label><input class="input" id="fb_kw" placeholder="новость, анонс"/></div>' +
      '<div class="form-group"><label>Исключить</label><input class="input" id="fb_ex" placeholder="реклама"/></div>' +
      '<label class="checkbox-label"><input type="checkbox" id="fb_media"/> Только посты с медиа</label></div>' +
      '<div class="builder-step"><div class="step-label"><span class="step-num">3</span> Куда в MAX</div>' +
      '<div class="form-group"><label>MAX-канал</label><select class="select" id="fb_dest_channel">' +
      (maxChannels.length
        ? maxChannels.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.title) + '</option>'; }).join('')
        : '<option value="">— сначала загрузите каналы MAX —</option>') +
      '</select></div>' +
      '<div class="form-group"><label>Подпись к посту</label><input class="input" id="fb_signature" placeholder="— TG"/></div></div></div>' +
      '<div class="builder-actions"><button type="button" class="btn btn-primary" id="fb_save"><i data-lucide="check"></i> Создать поток</button><button type="button" class="btn btn-ghost" id="fb_cancel2">Отмена</button></div>';
    if (!tgBots.length && !vkGroups.length) {
      host.innerHTML =
        '<div class="int-info-callout"><i data-lucide="alert-circle"></i><div>Сначала подключите Telegram или VK на вкладке «Платформы», затем создайте поток.</div></div>' +
        '<div class="builder-actions"><button type="button" class="btn btn-ghost" id="fb_cancel">Закрыть</button></div>';
      qs('#fb_cancel', host).addEventListener('click', function () {
        host.classList.add('hidden');
        host.innerHTML = '';
      });
      refreshIcons();
      return;
    }
    function applyFbSourceChannelUi() {
      var wrap = qs('#fb_src_channel_wrap', host);
      if (!wrap || !srcPlatform) return;
      if (srcPlatform.value === 'telegram') {
        wrap.innerHTML =
          '<div class="form-group"><label>Telegram-канал / чат</label>' +
          buildTelegramChannelSelect('fb_src_channel_select', tgLinkedChatsCache, 'fb_src_channel_manual') +
          '</div>';
      } else {
        wrap.innerHTML =
          '<div class="form-group"><label>Канал</label><input class="input" id="fb_src_channel" placeholder="@channel или ID"/></div>';
      }
    }

    var srcPlatform = qs('#fb_src_platform', host);
    var srcInt = qs('#fb_src_int', host);
    fetchTelegramLinkedChats(false)
      .catch(function () { return { channels: tgLinkedChatsCache }; })
      .then(function () { applyFbSourceChannelUi(); });
    if (srcPlatform) {
      srcPlatform.addEventListener('change', function () {
        var list = srcPlatform.value === 'vk' ? vkGroups : tgBots;
        srcInt.innerHTML = list.map(function (b) { return '<option value="' + esc(b.id) + '">' + esc(b.name) + '</option>'; }).join('');
        applyFbSourceChannelUi();
      });
    }
    function closeFlowBuilder() {
      host.classList.add('hidden');
      host.innerHTML = '';
    }
    qs('#fb_cancel', host).addEventListener('click', closeFlowBuilder);
    var cancel2 = qs('#fb_cancel2', host);
    if (cancel2) cancel2.addEventListener('click', closeFlowBuilder);
    qs('#fb_save', host).addEventListener('click', function () {
      var platform = srcPlatform.value;
      var integrationId = srcInt.value;
      var channel =
        readTelegramChannelPick('fb_src_channel_select', 'fb_src_channel_manual', host) ||
        ((qs('#fb_src_channel', host) && qs('#fb_src_channel', host).value) || '').trim();
      var destId = qs('#fb_dest_channel', host).value;
      if (!integrationId || !channel || !destId) { showToast('Заполните поля', 'error'); return; }
      var kw = (qs('#fb_kw', host).value || '').trim();
      var ex = (qs('#fb_ex', host).value || '').trim();
      postJsonAbs(API_FLOWS, {
        source: {
          platform: platform,
          integrationId: integrationId,
          channelUsername: channel.startsWith('@') || !/^-?\d/.test(channel) ? channel : undefined,
          channelId: /^-?\d/.test(channel) ? channel : undefined,
        },
        destination: { platform: 'max', channelId: destId, addCommentsButton: true, signature: (qs('#fb_signature', host).value || '').trim() || undefined },
        filters: {
          keywords: kw ? kw.split(',').map(function (s) { return s.trim(); }).filter(Boolean) : [],
          excludeKeywords: ex ? ex.split(',').map(function (s) { return s.trim(); }).filter(Boolean) : [],
          mediaOnly: qs('#fb_media', host).checked,
          delaySeconds: 0,
        },
      }).then(function () {
        showToast('Поток создан', 'success');
        closeFlowBuilder();
        integrationsTab = 'flows';
        renderIntegrations();
      }).catch(function (e) { showToast(e.message || 'Ошибка', 'error'); });
    });
    refreshIcons();
  }
  function antispamRuleCard(key, label, desc, on) {
    return (
      '<div class="as-rule-card">' +
      toggleRow(key, label, desc, on) +
      '</div>'
    );
  }

  function antispamScoreClass(score, engine) {
    var captcha = engine.captcha_required_score != null ? engine.captcha_required_score : 15;
    var spam = engine.spam_threshold != null ? engine.spam_threshold : 20;
    var ban = engine.ban_threshold != null ? engine.ban_threshold : 100;
    if (score >= ban) return 'danger';
    if (score >= spam) return 'warn';
    if (score >= captcha) return 'caution';
    return 'ok';
  }

  function antispamOutcomeText(result) {
    if (!result) return '—';
    if (result.allowed) {
      if (result.action === 'whitelist') return 'В белом списке';
      if (result.action === 'leave') return 'Комментарий пропущен';
      return 'Разрешено (режим журнала)';
    }
    var map = {
      delete: 'Удаление комментария',
      delete_and_ban: 'Удаление и бан',
      captcha: 'Требуется капча',
      flood: 'Антифлуд',
      blacklist: 'Чёрный список',
      restricted: 'Ограничен',
    };
    return map[result.action] || map[result.reason] || 'Заблокировано';
  }

  function renderAntispamScoreScale(engine) {
    var captcha = engine.captcha_required_score != null ? engine.captcha_required_score : 15;
    var spam = engine.spam_threshold != null ? engine.spam_threshold : 20;
    var ban = engine.ban_threshold != null ? engine.ban_threshold : 100;
    var max = Math.max(ban + 20, 120);
    var pct = function (v) {
      return Math.min(100, Math.max(0, (v / max) * 100));
    };
    var html = '<div class="as-score-scale">';
    html += '<div class="as-score-track">';
    html += '<div class="as-score-zone ok" style="width:' + pct(captcha) + '%"></div>';
    html += '<div class="as-score-zone caution" style="width:' + (pct(spam) - pct(captcha)) + '%"></div>';
    html += '<div class="as-score-zone warn" style="width:' + (pct(ban) - pct(spam)) + '%"></div>';
    html += '<div class="as-score-zone danger" style="flex:1"></div>';
    html += '<span class="as-score-marker" style="left:' + pct(captcha) + '%" title="Капча"><span>' + esc(String(captcha)) + '</span></span>';
    html += '<span class="as-score-marker spam" style="left:' + pct(spam) + '%" title="Удаление"><span>' + esc(String(spam)) + '</span></span>';
    html += '<span class="as-score-marker ban" style="left:' + pct(ban) + '%" title="Бан"><span>' + esc(String(ban)) + '</span></span>';
    html += '</div>';
    html += '<div class="as-score-legend">';
    html += '<span><i class="as-dot ok"></i> Пропуск</span>';
    html += '<span><i class="as-dot caution"></i> Капча ≥ ' + esc(String(captcha)) + '</span>';
    html += '<span><i class="as-dot warn"></i> Удаление ≥ ' + esc(String(spam)) + '</span>';
    html += '<span><i class="as-dot danger"></i> Бан ≥ ' + esc(String(ban)) + '</span>';
    html += '</div></div>';
    return html;
  }

  function renderAntispamThresholdField(id, label, hint, value, min, max) {
    var v = value != null ? value : 0;
    var lo = min != null ? min : 0;
    var hi = max != null ? max : 200;
    var html = '<div class="as-threshold-field">';
    html += '<div class="as-threshold-head"><label for="' + esc(id) + '">' + esc(label) + '</label>';
    html += '<input class="input as-threshold-num" id="' + esc(id) + '" type="number" min="' + lo + '" max="' + hi + '" value="' + esc(String(v)) + '"></div>';
    if (hint) html += '<p class="field-hint">' + esc(hint) + '</p>';
    html +=
      '<input class="as-threshold-range" type="range" min="' +
      lo +
      '" max="' +
      hi +
      '" value="' +
      esc(String(v)) +
      '" data-range-for="' +
      esc(id) +
      '">';
    html += '</div>';
    return html;
  }

  function collectTagsFromWrap(wrap) {
    if (!wrap) return [];
    if (typeof wrap.__tagsGet === 'function') return wrap.__tagsGet(true);
    var tags = [];
    qsa('.tag', wrap).forEach(function (tg) {
      var txt = tg.firstChild;
      if (txt && txt.nodeType === 3) tags.push(String(txt.textContent || '').trim());
    });
    return tags.filter(Boolean);
  }

  function parseUserIdTags(tags) {
    return (tags || [])
      .map(function (s) {
        return parseInt(String(s).trim(), 10);
      })
      .filter(function (n) {
        return !isNaN(n) && n > 0;
      });
  }

  var ANTISPAM_SCORE_META = {
    100: { label: 'Критичные', hint: 'Мгновенный бан при сумме ≥ порога бана' },
    80: { label: 'Сильные', hint: 'Явный спам-сигнал' },
    10: { label: 'Финансы', hint: 'Заработок, казино, инвестиции' },
    9: { label: 'Доход', hint: 'Подработка, удалёнка' },
    8: { label: 'Вакансии и ссылки', hint: 't.me, вакансии, шабашки' },
    7: { label: 'ЛС и работа', hint: '«пиши в лс», разгрузка' },
    6: { label: 'Средние', hint: 'Общие маркеры' },
    5: { label: 'Широкие', hint: 'Темки, валюта, заработок' },
    4: { label: 'Слабые', hint: 'работа, ищу, деньги' },
    3: { label: 'Очень слабые', hint: 'кредит, крипта' },
    0: { label: 'Безопасные', hint: 'Снижают score (−15 за совпадение)' },
  };

  function antispamScoreTierClass(score) {
    if (score >= 100) return 'tier-critical';
    if (score >= 80) return 'tier-high';
    if (score >= 10) return 'tier-medium';
    if (score >= 5) return 'tier-low';
    if (score === 0) return 'tier-safe';
    return 'tier-muted';
  }

  function collectScoredWordsFromEditor(main, tiers) {
    var out = {};
    (tiers || []).forEach(function (tier) {
      var wrap = qs('#as_words_tier_' + tier, main);
      out[String(tier)] = collectTagsFromWrap(wrap);
    });
    return out;
  }

  function saveScoredWordsBase(main, tiers) {
    var btn = qs('#btnSaveScoredWords', main);
    if (btn) btn.disabled = true;
    return postJson('/antispam/scored-words', {
      scored_words: collectScoredWordsFromEditor(main, tiers),
    })
      .then(function () {
        showToast('База стоп-слов сохранена', 'success');
        renderAntispam();
      })
      .catch(function (e) {
        showToast(e.message || 'Ошибка сохранения', 'error');
      })
      .finally(function () {
        if (btn) btn.disabled = false;
      });
  }

  function bindAntispamWordsSearch(main) {
    var input = qs('#as_words_search', main);
    if (!input) return;
    input.addEventListener('input', function () {
      var q = String(input.value || '')
        .trim()
        .toLowerCase();
      qsa('.as-words-tier', main).forEach(function (tierEl) {
        var visible = 0;
        qsa('.tag', tierEl).forEach(function (tag) {
          var text = String(tag.textContent || '').toLowerCase();
          var show = !q || text.indexOf(q) !== -1;
          tag.style.display = show ? '' : 'none';
          if (show) visible += 1;
        });
        tierEl.style.display = !q || visible > 0 ? '' : 'none';
      });
    });
  }

  function collectAntispamPayload(main) {
    var gStop = qs('#g_stop', main);
    var wlWrap = qs('#as_whitelist_wrap', main);
    var blWrap = qs('#as_blacklist_wrap', main);
    var sw = readSwitches(main);
    return {
      global: collectTagsFromWrap(gStop),
      rules: {
        block_links: !!sw.block_links,
        flood_protection: !!sw.flood_protection,
        emoji_spam: !!sw.emoji_spam,
      },
      engine: {
        enabled: !!sw.antispam_enabled,
        soft_mode: !!sw.soft_mode,
        spam_threshold: parseInt(qs('#as_spam_threshold', main).value, 10) || 20,
        ban_threshold: parseInt(qs('#as_ban_threshold', main).value, 10) || 100,
        captcha_required_score: parseInt(qs('#as_captcha_score', main).value, 10) || 15,
        emoji_overuse_limit: parseInt(qs('#as_emoji_limit', main).value, 10) || 20,
        whitelist_user_ids: parseUserIdTags(collectTagsFromWrap(wlWrap)),
        blacklist_user_ids: parseUserIdTags(collectTagsFromWrap(blWrap)),
      },
    };
  }

  function saveAntispamSettings(main) {
    var btn = qs('#btnSaveGlobalAs', main);
    if (btn) btn.disabled = true;
    return postJson('/antispam/words', collectAntispamPayload(main))
      .then(function () {
        showToast('Настройки антиспама сохранены', 'success');
        renderAntispam();
      })
      .catch(function (e) {
        showToast(e.message || 'Ошибка сохранения', 'error');
      })
      .finally(function () {
        if (btn) btn.disabled = false;
      });
  }

  function bindAntispamThresholdRanges(root) {
    qsa('.as-threshold-range', root).forEach(function (range) {
      var targetId = range.getAttribute('data-range-for');
      var num = targetId ? qs('#' + targetId, root) : null;
      if (!num) return;
      function syncFromRange() {
        num.value = range.value;
      }
      function syncFromNum() {
        var v = parseInt(num.value, 10);
        if (!isNaN(v)) range.value = String(v);
      }
      range.addEventListener('input', syncFromRange);
      num.addEventListener('input', syncFromNum);
    });
  }

  function bindAntispamLogFilters(main, log) {
    var tbody = qs('#asp_log_body', main);
    if (!tbody) return;
    var chanSel = qs('#asp_filter_chan', main);
    var reasonSel = qs('#asp_filter_reason', main);
    var qInput = qs('#asp_filter_q', main);
    function apply() {
      var chan = chanSel ? chanSel.value : '';
      var reason = reasonSel ? reasonSel.value : '';
      var q = qInput ? String(qInput.value || '').trim().toLowerCase() : '';
      qsa('tr', tbody).forEach(function (row) {
        var rChan = row.getAttribute('data-chan') || '';
        var rReason = row.getAttribute('data-reason') || '';
        var rText = row.getAttribute('data-text') || '';
        var ok =
          (!chan || rChan === chan) &&
          (!reason || rReason === reason) &&
          (!q || rText.indexOf(q) !== -1 || rReason.toLowerCase().indexOf(q) !== -1);
        row.style.display = ok ? '' : 'none';
      });
    }
    if (chanSel) chanSel.addEventListener('change', apply);
    if (reasonSel) reasonSel.addEventListener('change', apply);
    if (qInput) qInput.addEventListener('input', apply);
  }

  function renderAntispamTestResult(main, result) {
    var host = qs('#as_test_result', main);
    if (!host) return;
    var r = result || {};
    var engine = { captcha_required_score: 15, spam_threshold: 20, ban_threshold: 100 };
    var score = r.spamScore != null ? r.spamScore : 0;
    var cls = r.allowed ? 'ok' : antispamScoreClass(score, engine);
    if (r.action === 'captcha') cls = 'caution';
    var html = '<div class="as-test-card ' + cls + '">';
    html += '<div class="as-test-verdict">' + esc(antispamOutcomeText(r)) + '</div>';
    html += '<div class="as-test-meta">';
    html += '<span>Баллы: <strong>' + esc(String(score)) + '</strong></span>';
    if (r.categories && r.categories.length) {
      html += '<span>Категории: ' + esc(r.categories.join(', ')) + '</span>';
    }
    if (r.reason) html += '<span>Причина: ' + esc(r.reason) + '</span>';
    html += '</div>';
    if (r.userMessage) {
      html += '<p class="as-test-user-msg">' + esc(r.userMessage) + '</p>';
    }
    html += '</div>';
    host.innerHTML = html;
  }

  function bindAntispamTabs(main) {
    qsa('[data-as-tab]', main).forEach(function (btn) {
      btn.addEventListener('click', function () {
        antispamTab = btn.getAttribute('data-as-tab') || 'overview';
        renderAntispam();
      });
    });
  }

  function renderAntispam() {
    var main = qs('#mainContent');
    if (!main) return;
    main.innerHTML = skeletonPage();
    setTopbarActions('');
    Promise.all([getJson('/antispam/words'), getJson('/antispam/log?limit=100')])
      .then(function (pair) {
        if (currentRoute !== 'antispam') return;
        var w = pair[0];
        var log = pair[1].entries || [];
        antispamLogCache = log;
        var rules = w.rules || {};
        var engine = w.engine || {};
        var globalWords = w.global || [];
        var scoredWords = w.scored_words || {};
        var scoreTiers = w.score_tiers || [100, 80, 10, 9, 8, 7, 6, 5, 4, 3, 0];
        var scoredTotal = w.scored_words_total != null ? w.scored_words_total : 0;
        var tabLabels = {
          overview: 'Обзор',
          words: 'База слов',
          settings: 'Настройки',
          test: 'Проверка',
          log: 'Журнал',
        };

        var html = '<div class="as-page">';
        html += '<div class="as-page-head">';
        html += '<div><h2 class="as-page-title">Антиспам</h2>';
        html += '<p class="as-page-desc">Скоринговая фильтрация комментариев: стоп-слова, ссылки, эмодзи и пороги реакции</p></div>';
        html += '<div class="as-status-pills">';
        if (engine.enabled === false) {
          html += '<span class="as-status-pill off"><i data-lucide="shield-off"></i> Выключен</span>';
        } else if (engine.soft_mode) {
          html += '<span class="as-status-pill soft"><i data-lucide="eye"></i> Только журнал</span>';
        } else {
          html += '<span class="as-status-pill on"><i data-lucide="shield-check"></i> Активен</span>';
        }
        html += '</div></div>';

        html += '<div class="as-tabs">';
        Object.keys(tabLabels).forEach(function (tab) {
          html +=
            '<button type="button" class="as-tab' +
            (antispamTab === tab ? ' active' : '') +
            '" data-as-tab="' +
            tab +
            '">' +
            esc(tabLabels[tab]) +
            '</button>';
        });
        html += '</div>';

        if (antispamTab === 'overview') {
          html += '<div class="metrics-grid as-metrics">';
          html +=
            '<div class="metric-card"><div class="label">Блокировок сегодня</div><div class="value">' +
            esc(String(w.blocked_today || 0)) +
            '</div></div>';
          html +=
            '<div class="metric-card"><div class="label">База стоп-слов</div><div class="value">' +
            esc(String(scoredTotal)) +
            '</div></div>';
          html +=
            '<div class="metric-card"><div class="label">Доп. стоп-слов</div><div class="value">' +
            esc(String(globalWords.length)) +
            '</div></div>';
          html +=
            '<div class="metric-card"><div class="label">Белый список</div><div class="value">' +
            esc(String((engine.whitelist_user_ids || []).length)) +
            '</div></div>';
          html +=
            '<div class="metric-card"><div class="label">Чёрный список</div><div class="value">' +
            esc(String((engine.blacklist_user_ids || []).length)) +
            '</div></div>';
          html += '</div>';

          var tgAsBot = w.telegram_antispam_bot || {};
          html += '<div class="as-hint-box mt-md"><i data-lucide="bot"></i><div><strong>Telegram-бот антиспама</strong>';
          if (tgAsBot.configured) {
            html +=
              '<p>Отдельный бот: <code>' +
              esc(tgAsBot.bot_username ? '@' + tgAsBot.bot_username : tgAsBot.token_preview || '—') +
              '</code> — ' +
              (tgAsBot.api_ok === true
                ? 'подключён'
                : tgAsBot.api_ok === false
                  ? 'ошибка API'
                  : 'токен задан') +
              '. Модерирует группы обсуждений, основной CommentBot занимается синхронизацией.</p>';
          } else {
            html +=
              '<p>Не задан <code>TG_ANTISPAM_BOT_TOKEN</code> — антиспам выполняет основной CommentBot. Для разделения создайте второго бота через @BotFather, добавьте его админом в группу обсуждений (удаление + ограничение) и пропишите токен в <code>.env</code>.</p>';
          }
          html += '</div></div>';

          html += '<div class="panel">';
          html += sectionHead('Как работает скоринг', 'Каждому комментарию начисляются баллы за подозрительные признаки. Итоговое действие зависит от суммы.');
          html += renderAntispamScoreScale(engine);
          html += '<div class="as-scoring-hints">';
          html += '<div class="as-scoring-item"><strong>Телефон, крипто, adult</strong><span>+60…150 баллов, категория hard</span></div>';
          html += '<div class="as-scoring-item"><strong>Ссылки</strong><span>+60 баллов при включённом фильтре</span></div>';
          html += '<div class="as-scoring-item"><strong>Стоп-слова</strong><span>вес зависит от слова, до +90 за кастомные</span></div>';
          html += '<div class="as-scoring-item"><strong>Эмодзи-спам</strong><span>+30 при превышении лимита, +50 за «чистые» эмодзи</span></div>';
          html += '<div class="as-scoring-item"><strong>Антифлуд</strong><span>80 баллов при слишком частых комментариях</span></div>';
          html += '</div></div>';

          html += '<div class="panel mt-md">';
          html += sectionHead('Активные фильтры', 'Текущее состояние глобальных правил');
          html += '<div class="as-channel-rules">';
          html += '<div class="as-rule-pill' + (rules.block_links ? ' on' : '') + '"><i data-lucide="link-2"></i> Ссылки</div>';
          html += '<div class="as-rule-pill' + (rules.flood_protection ? ' on' : '') + '"><i data-lucide="timer"></i> Антифлуд</div>';
          html += '<div class="as-rule-pill' + (rules.emoji_spam ? ' on' : '') + '"><i data-lucide="smile"></i> Эмодзи</div>';
          html += '</div>';
          html +=
            '<p class="muted text-sm mt-sm" style="margin-bottom:0">Редактируйте базу на вкладке «База слов». Дополнительные слова (+90 баллов) — в «Настройки» или в карточке канала.</p>';
          html += '</div>';
        } else if (antispamTab === 'words') {
          html += '<div class="panel">';
          html += sectionHead(
            'Стоп-слова по баллам',
            'Каждое совпадение добавляет баллы к spam score. Enter — добавить, × — удалить.',
          );
          html += '<div class="search-bar as-words-toolbar">';
          html +=
            '<input class="input" id="as_words_search" placeholder="Поиск по словам и фразам…" style="flex:1;min-width:160px">';
          html +=
            '<button type="button" class="btn btn-ghost" id="btnResetScoredWords"><i data-lucide="rotate-ccw"></i> Сбросить базу</button>';
          html += '</div>';
          html += '<div class="as-words-list" id="as_words_list">';
          scoreTiers.forEach(function (tier) {
            var meta = ANTISPAM_SCORE_META[tier] || { label: 'Уровень ' + tier, hint: '' };
            var words = scoredWords[tier] || scoredWords[String(tier)] || [];
            var tierCls = antispamScoreTierClass(tier);
            html += '<details class="as-words-tier ' + tierCls + '" open>';
            html += '<summary class="as-words-tier-head">';
            html += '<span class="as-tier-badge">' + esc(String(tier)) + '</span>';
            html += '<span class="as-tier-title">' + esc(meta.label) + '</span>';
            html += '<span class="as-tier-count">' + esc(String(words.length)) + '</span>';
            if (meta.hint) html += '<span class="as-tier-hint muted">' + esc(meta.hint) + '</span>';
            html += '</summary>';
            html += '<div class="as-words-tier-body">';
            html +=
              '<div class="tags-input-wrap as-words-tags" id="as_words_tier_' +
              esc(String(tier)) +
              '"></div>';
            html += '</div></details>';
          });
          html += '</div>';
          html += '<div class="as-save-bar mt-md">';
          html +=
            '<button type="button" class="btn btn-primary" id="btnSaveScoredWords"><i data-lucide="save"></i> Сохранить базу слов</button>';
          html += '</div></div>';
        } else if (antispamTab === 'settings') {
          html += '<div class="panel">';
          html += sectionHead('Режим работы', 'Глобальные переключатели движка');
          html += '<div id="engineToggles" class="as-mode-toggles">';
          html += toggleRow('antispam_enabled', 'Антиспам включён', 'Полностью отключает проверку комментариев', engine.enabled !== false);
          html += toggleRow('soft_mode', 'Режим наблюдения', 'Записывать срабатывания в журнал, но не блокировать комментарии', !!engine.soft_mode);
          html += '</div></div>';

          html += '<div class="panel mt-md">';
          html += sectionHead('Фильтры контента', 'Что именно проверять в каждом комментарии');
          html += '<div class="as-rule-cards" id="gRules">';
          html += antispamRuleCard('block_links', 'Блокировать ссылки', 'URL, t.me и www в тексте комментария', !!rules.block_links);
          html += antispamRuleCard('flood_protection', 'Антифлуд', 'Ограничение частоты комментариев от одного пользователя', !!rules.flood_protection);
          html += antispamRuleCard('emoji_spam', 'Контроль эмодзи', 'Штраф за избыток эмодзи и сообщения только из эмодзи', !!rules.emoji_spam);
          html += '</div></div>';

          html += '<div class="panel mt-md">';
          html += sectionHead('Дополнительные стоп-слова', 'Поверх базы: +90 баллов за каждое совпадение');
          html += '<div class="form-group"><div class="tags-input-wrap" id="g_stop"></div>';
          html += '<p class="field-hint">Одно слово или фраза — Enter. Не путать с базой на вкладке «База слов».</p></div>';
          html += '</div>';

          html += '<div class="panel mt-md">';
          html += sectionHead('Пороги реакции', 'При какой сумме баллов применяется каждое действие');
          html += renderAntispamScoreScale(engine);
          html += '<div class="as-thresholds-grid mt-md">';
          html += renderAntispamThresholdField(
            'as_captcha_score',
            'Капча',
            'Пользователю предлагается пройти проверку',
            engine.captcha_required_score != null ? engine.captcha_required_score : 15,
            1,
            80,
          );
          html += renderAntispamThresholdField(
            'as_spam_threshold',
            'Удаление',
            'Комментарий удаляется при достаточном числе категорий или hard-нарушении',
            engine.spam_threshold != null ? engine.spam_threshold : 20,
            5,
            120,
          );
          html += renderAntispamThresholdField(
            'as_ban_threshold',
            'Бан',
            'Удаление комментария и блокировка пользователя',
            engine.ban_threshold != null ? engine.ban_threshold : 100,
            40,
            250,
          );
          html += renderAntispamThresholdField(
            'as_emoji_limit',
            'Лимит эмодзи',
            'Сколько эмодзи в одном комментарии считается избыточным',
            engine.emoji_overuse_limit != null ? engine.emoji_overuse_limit : 20,
            5,
            60,
          );
          html += '</div></div>';

          html += '<div class="panel mt-md">';
          html += sectionHead('Списки доступа', 'ID пользователей MAX — всегда пропускать или всегда блокировать');
          html += '<div class="form-row">';
          html += '<div class="form-group"><label>Белый список</label><div class="tags-input-wrap" id="as_whitelist_wrap"></div>';
          html += '<p class="field-hint">Комментарии этих пользователей не проверяются</p></div>';
          html += '<div class="form-group"><label>Чёрный список</label><div class="tags-input-wrap" id="as_blacklist_wrap"></div>';
          html += '<p class="field-hint">Комментарии блокируются без проверки текста</p></div>';
          html += '</div></div>';

          html += '<div class="as-save-bar">';
          html +=
            '<button type="button" class="btn btn-primary" id="btnSaveGlobalAs"><i data-lucide="save"></i> Сохранить настройки</button>';
          html += '</div>';
        } else if (antispamTab === 'test') {
          html += '<div class="panel">';
          html += sectionHead('Проверка текста', 'Симуляция без публикации комментария в канал');
          html += '<div class="form-group"><label>Канал (необязательно)</label>';
          html += '<select class="select" id="as_test_chan" style="max-width:320px"><option value="">Глобальные правила</option></select>';
          html += '<p class="field-hint">Если выбрать канал — учтутся его дополнительные стоп-слова и переопределения</p></div>';
          html += '<div class="form-group"><label>Текст комментария</label>';
          html += '<textarea class="input" id="as_test_text" rows="4" placeholder="Вставьте текст для проверки…"></textarea></div>';
          html += '<button type="button" class="btn btn-primary" id="btnTestAntispam"><i data-lucide="scan-search"></i> Проверить</button>';
          html += '<div id="as_test_result" class="mt-md"></div>';
          html += '</div>';
        } else {
          html += '<div class="panel">';
          html += '<div class="flex-between mb-sm">';
          html += sectionHead('Журнал срабатываний', 'Последние ' + log.length + ' записей');
          html += '<button type="button" class="btn btn-danger btn-sm" id="asp_clear_log"><i data-lucide="trash-2"></i> Очистить</button>';
          html += '</div>';
          if (log.length) {
            html += '<div class="search-bar as-log-filters">';
            html += '<input class="input" id="asp_filter_q" placeholder="Поиск по тексту или причине" style="flex:1;min-width:140px">';
            html += '<select class="select" id="asp_filter_chan"><option value="">Все каналы</option></select>';
            html += '<select class="select" id="asp_filter_reason"><option value="">Все причины</option></select>';
            html += '</div>';
            html += '<div class="table-wrap"><table><thead><tr>';
            html += '<th>Время</th><th>Канал</th><th>Пользователь</th><th>Баллы</th><th>Действие</th><th>Текст</th>';
            html += '</tr></thead><tbody id="asp_log_body">';
            log.forEach(function (e) {
              var chan = e.channel_title || String(e.channel_chat_id);
              var score = e.spam_score != null ? e.spam_score : 0;
              var scoreCls = antispamScoreClass(score, engine);
              html +=
                '<tr data-chan="' +
                esc(chan) +
                '" data-reason="' +
                esc(e.reason || '') +
                '" data-text="' +
                esc(String(e.text || '').toLowerCase()) +
                '">';
              html += '<td class="mono text-sm">' + esc(fmtDateTime(e.created_at)) + '</td>';
              html += '<td>' + esc(chan) + '</td>';
              html += '<td>' + esc(e.username || String(e.user_id)) + '</td>';
              html += '<td><span class="as-score-badge ' + scoreCls + '">' + esc(String(score)) + '</span></td>';
              html += '<td class="text-sm">' + esc(e.reason || '—') + '</td>';
              html +=
                '<td class="as-log-text" title="' +
                esc(e.text) +
                '">' +
                esc(truncateText(e.text, 72)) +
                '</td>';
              html += '</tr>';
            });
            html += '</tbody></table></div>';
          } else {
            html += emptyState('shield-check', 'Срабатываний нет', 'Антиспам ещё не блокировал комментарии');
          }
          html += '</div>';
        }

        html += '</div>';
        main.innerHTML = html;

        if (antispamTab === 'words') {
          scoreTiers.forEach(function (tier) {
            var wrap = qs('#as_words_tier_' + tier, main);
            var words = scoredWords[tier] || scoredWords[String(tier)] || [];
            if (wrap) bindTagsInput(wrap, words, function () {});
          });
          bindAntispamWordsSearch(main);
          var saveWordsBtn = qs('#btnSaveScoredWords', main);
          if (saveWordsBtn) {
            saveWordsBtn.addEventListener('click', function () {
              saveScoredWordsBase(main, scoreTiers);
            });
          }
          var resetBtn = qs('#btnResetScoredWords', main);
          if (resetBtn) {
            resetBtn.addEventListener('click', function () {
              if (!confirm('Сбросить базу стоп-слов к заводским значениям? Текущие правки будут потеряны.')) {
                return;
              }
              postJson('/antispam/scored-words/reset', {})
                .then(function () {
                  showToast('База восстановлена', 'success');
                  renderAntispam();
                })
                .catch(function (e) {
                  showToast(e.message || 'Ошибка', 'error');
                });
            });
          }
          setTopbarActions(
            '<button type="button" class="btn btn-primary btn-sm" id="topbarSaveScoredWords"><i data-lucide="save"></i> Сохранить базу</button>',
          );
          var topSaveWords = qs('#topbarSaveScoredWords');
          if (topSaveWords) {
            topSaveWords.addEventListener('click', function () {
              saveScoredWordsBase(main, scoreTiers);
            });
          }
        }

        if (antispamTab === 'settings') {
          var gStop = qs('#g_stop', main);
          if (gStop) bindTagsInput(gStop, globalWords, function () {});
          var wlWrap = qs('#as_whitelist_wrap', main);
          if (wlWrap) {
            bindTagsInput(
              wlWrap,
              (engine.whitelist_user_ids || []).map(String),
              function () {},
            );
          }
          var blWrap = qs('#as_blacklist_wrap', main);
          if (blWrap) {
            bindTagsInput(
              blWrap,
              (engine.blacklist_user_ids || []).map(String),
              function () {},
            );
          }
          bindToggleRows(main, null);
          bindAntispamThresholdRanges(main);
          var saveBtn = qs('#btnSaveGlobalAs', main);
          if (saveBtn) {
            saveBtn.addEventListener('click', function () {
              saveAntispamSettings(main);
            });
          }
          setTopbarActions(
            '<button type="button" class="btn btn-primary btn-sm" id="topbarSaveAntispam"><i data-lucide="save"></i> Сохранить</button>',
          );
          var topSave = qs('#topbarSaveAntispam');
          if (topSave) {
            topSave.addEventListener('click', function () {
              saveAntispamSettings(main);
            });
          }
        }

        if (antispamTab === 'test') {
          var chanSel = qs('#as_test_chan', main);
          if (chanSel) {
            var chans = channelsCache.length ? channelsCache : [];
            var loadChans = chans.length
              ? Promise.resolve({ channels: chans })
              : getJson('/channels?summary=1');
            loadChans.then(function (data) {
              if (currentRoute !== 'antispam') return;
              var list = data.channels || [];
              if (!channelsCache.length) channelsCache = list;
              chanSel.innerHTML =
                '<option value="">Глобальные правила</option>' +
                list
                  .map(function (c) {
                    return (
                      '<option value="' +
                      esc(String(c.chat_id)) +
                      '">' +
                      esc(c.title || String(c.chat_id)) +
                      '</option>'
                    );
                  })
                  .join('');
            });
          }
          var btnTest = qs('#btnTestAntispam', main);
          if (btnTest) {
            btnTest.addEventListener('click', function () {
              var text = String(qs('#as_test_text', main).value || '');
              if (!text.trim()) {
                showToast('Введите текст для проверки', 'error');
                return;
              }
              var chatId = chanSel ? Number(chanSel.value) || 0 : 0;
              btnTest.disabled = true;
              postJson('/antispam/test', { text: text, chat_id: chatId })
                .then(function (data) {
                  renderAntispamTestResult(main, data.result || {});
                })
                .catch(function (e) {
                  showToast(e.message || 'Ошибка', 'error');
                })
                .finally(function () {
                  btnTest.disabled = false;
                });
            });
          }
        }

        if (antispamTab === 'log' && log.length) {
          var chanFilter = qs('#asp_filter_chan', main);
          var reasonFilter = qs('#asp_filter_reason', main);
          var chans = [];
          var reasons = [];
          log.forEach(function (e) {
            var ch = e.channel_title || String(e.channel_chat_id);
            if (chans.indexOf(ch) === -1) chans.push(ch);
            if (e.reason && reasons.indexOf(e.reason) === -1) reasons.push(e.reason);
          });
          if (chanFilter) {
            chans.forEach(function (ch) {
              chanFilter.innerHTML += '<option value="' + esc(ch) + '">' + esc(ch) + '</option>';
            });
          }
          if (reasonFilter) {
            reasons.forEach(function (r) {
              reasonFilter.innerHTML += '<option value="' + esc(r) + '">' + esc(r) + '</option>';
            });
          }
          bindAntispamLogFilters(main, log);
        }

        var clearBtn = qs('#asp_clear_log', main);
        if (clearBtn) {
          clearBtn.addEventListener('click', function () {
            showConfirm('Очистить журнал?', 'Все записи будут удалены без возможности восстановления.', function () {
              postJson('/antispam/log/clear', {})
                .then(function () {
                  showToast('Журнал очищен', 'success');
                  renderAntispam();
                })
                .catch(function (e) {
                  showToast(e.message || 'Ошибка', 'error');
                });
            });
          });
        }

        bindAntispamTabs(main);
        refreshIcons();
      })
      .catch(function (err) {
        if (err && err.message === 'auth') return;
        main.innerHTML = '<p class="muted">Ошибка загрузки настроек антиспама</p>';
      });
  }

  var commentsSearchTimer = null;

  function commentStatusTabsHtml(counts) {
    var c = counts || {};
    var tabs = [
      { v: '', label: 'Все', n: c.total },
      { v: 'pending', label: 'Ждут ответа', n: c.pending },
      { v: 'answered', label: 'Отвечено', n: c.answered },
    ];
    return tabs
      .map(function (t) {
        return (
          '<button type="button" class="seg-btn' + (commentsStatusFilter === t.v ? ' active' : '') +
          (t.v === 'pending' ? ' seg-btn--warn' : '') + '" data-com-status="' + esc(t.v) + '">' +
          esc(t.label) + (t.n != null ? '<span class="seg-count">' + esc(fmtNum(t.n)) + '</span>' : '') +
          '</button>'
        );
      })
      .join('');
  }

  function commentInboxItemHtml(c) {
    var answered = !!(c.reply && c.reply.text);
    var user = { name: c.username, user_id: c.user_id, avatar_url: c.avatar_url };
    var html = '<article class="inbox-item' + (answered ? '' : ' inbox-item--pending') + '" data-comment-id="' + esc(c.comment_id) + '">';
    html += userAvatarHtml(user, 'inbox-avatar');
    html += '<div class="inbox-main">';
    html += '<div class="inbox-head"><button type="button" class="inbox-author" data-open-user="' + esc(String(c.user_id)) + '">' +
      esc(c.username || 'Без имени') + '</button>';
    if (c.source === 'telegram') html += '<span class="src-tag src-tag--tg">Telegram</span>';
    if (c.source === 'vk') html += '<span class="src-tag src-tag--vk">VK</span>';
    html += '<time class="inbox-time" title="' + esc(fmtDateTime(c.timestamp)) + '">' + esc(formatRelativeTime(c.timestamp)) + '</time>';
    html += answered
      ? '<span class="status-chip status-chip--ok">Отвечено</span>'
      : '<span class="status-chip status-chip--warn">Ждёт ответа</span>';
    html += '</div>';
    html += '<p class="inbox-text">' + esc(c.text) + '</p>';
    html += '<div class="inbox-post"><i data-lucide="file-text"></i><span>' + esc(truncateText(c.post_preview || c.post_id, 110)) + '</span></div>';
    if (answered) {
      html += '<div class="inbox-reply"><div class="inbox-reply-head"><i data-lucide="corner-down-right"></i>' +
        esc(c.reply.admin_name || 'Ответ канала') +
        (c.reply.timestamp ? ' · ' + esc(formatRelativeTime(c.reply.timestamp)) : '') + '</div>' +
        '<p>' + esc(c.reply.text) + '</p></div>';
    }
    if (!answered) {
      html += '<div class="inbox-reply-bar"><button type="button" class="btn btn-primary btn-sm" data-reply-open="' + esc(c.comment_id) +
        '"><i data-lucide="reply"></i>Ответить</button></div>';
      html += '<form class="inbox-reply-form hidden" data-reply-form="' + esc(c.comment_id) + '">' +
        '<textarea class="input" rows="3" maxlength="4000" placeholder="Ответ от имени канала. Автор получит уведомление."></textarea>' +
        '<div class="inbox-reply-form-actions"><span class="inbox-reply-hint">Ctrl + Enter — отправить</span>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-reply-cancel>Отмена</button>' +
        '<button type="submit" class="btn btn-primary btn-sm">Отправить</button></div></form>';
    }
    html += '</div>';
    html += '<div class="inbox-actions"><button type="button" class="icon-btn icon-btn--danger" title="Удалить комментарий" aria-label="Удалить комментарий" data-del-com="' +
      esc(c.comment_id) + '"><i data-lucide="trash-2"></i></button></div>';
    html += '</article>';
    return html;
  }

  function renderComments() {
    var main = qs('#mainContent');
    if (!main) return;
    main.innerHTML =
      '<div class="inbox">' +
      '<div class="inbox-toolbar">' +
      '<label class="field-inline"><span>Канал</span><select class="select" id="com_chat"><option value="">Загрузка…</option></select></label>' +
      '<div class="search-field"><i data-lucide="search"></i><input class="input" id="com_q" type="search" placeholder="Текст, автор или пост" value="' +
      esc(commentsQuery) + '"/></div>' +
      '</div>' +
      '<div class="seg" id="com_tabs" role="tablist">' + commentStatusTabsHtml(null) + '</div>' +
      '<div id="com_list" class="inbox-list"><div class="inbox-loading">Загрузка…</div></div>' +
      '</div>';
    refreshIcons(main);
    bindCommentStatusTabs(main);
    var qEl = qs('#com_q', main);
    if (qEl) {
      qEl.addEventListener('input', function () {
        if (commentsSearchTimer) clearTimeout(commentsSearchTimer);
        commentsSearchTimer = setTimeout(function () {
          commentsQuery = (qEl.value || '').trim();
          loadCommentsList();
        }, 300);
      });
    }
    getJson('/channels?summary=1')
      .then(function (data) {
        if (currentRoute !== 'comments') return;
        channelsCache = data.channels || [];
        channelsCacheLight = true;
        var known = channelsCache.some(function (c) { return c.chat_id === commentsChatId; });
        if ((!commentsChatId || !known) && channelsCache[0]) commentsChatId = channelsCache[0].chat_id;
        var chatEl = qs('#com_chat', main);
        if (chatEl) {
          chatEl.innerHTML =
            channelsCache
              .map(function (c) {
                return '<option value="' + esc(String(c.chat_id)) + '"' + (c.chat_id === commentsChatId ? ' selected' : '') + '>' +
                  esc(c.title || String(c.chat_id)) + '</option>';
              })
              .join('') || '<option value="">Нет каналов</option>';
          chatEl.addEventListener('change', function () {
            commentsChatId = Number(chatEl.value);
            loadCommentsList();
          });
        }
        if (commentsChatId) {
          loadCommentsList();
        } else {
          var host = qs('#com_list', main);
          if (host) host.innerHTML = emptyState('radio', 'Нет подключённых каналов', 'Добавьте бота администратором в канал MAX.');
          refreshIcons(main);
        }
      })
      .catch(function () {
        main.innerHTML = '<p class="muted">Не удалось загрузить каналы</p>';
      });
  }

  function bindCommentStatusTabs(root) {
    qsa('[data-com-status]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        commentsStatusFilter = b.getAttribute('data-com-status') || '';
        qsa('[data-com-status]', root).forEach(function (x) {
          x.classList.toggle('active', x === b);
        });
        loadCommentsList();
      });
    });
  }

  function bindInboxReplies(host, list, counts) {
    var byId = {};
    list.forEach(function (c) {
      byId[c.comment_id] = c;
    });
    qsa('[data-reply-open]', host).forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-reply-open');
        var form = qs('[data-reply-form="' + id + '"]', host);
        if (!form) return;
        form.classList.remove('hidden');
        b.parentNode.classList.add('hidden');
        var ta = qs('textarea', form);
        if (ta) ta.focus();
      });
    });
    qsa('[data-reply-form]', host).forEach(function (form) {
      var id = form.getAttribute('data-reply-form');
      var ta = qs('textarea', form);
      var submitBtn = qs('button[type="submit"]', form);
      qs('[data-reply-cancel]', form).addEventListener('click', function () {
        form.classList.add('hidden');
        var bar = qs('[data-reply-open="' + id + '"]', host);
        if (bar) bar.parentNode.classList.remove('hidden');
      });
      ta.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          form.requestSubmit ? form.requestSubmit() : submitBtn.click();
        } else if (e.key === 'Escape') {
          qs('[data-reply-cancel]', form).click();
        }
      });
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var text = (ta.value || '').trim();
        if (!text) {
          ta.focus();
          return;
        }
        submitBtn.disabled = true;
        submitBtn.textContent = 'Отправка…';
        postJson('/comments/reply', { comment_id: id, text: text })
          .then(function (res) {
            var c = byId[id];
            if (c) c.reply = res.reply || { text: text, timestamp: new Date().toISOString(), admin_name: 'Администратор' };
            showToast('Ответ отправлен — автор получит уведомление', 'success');
            if (counts) {
              counts.answered = (counts.answered || 0) + 1;
              counts.pending = Math.max(0, (counts.pending || 0) - 1);
              var tabs = qs('#com_tabs');
              if (tabs) {
                tabs.innerHTML = commentStatusTabsHtml(counts);
                bindCommentStatusTabs(tabs);
              }
            }
            var item = qs('[data-comment-id="' + id + '"]', host);
            if (item && c) {
              if (commentsStatusFilter === 'pending') {
                item.classList.add('is-leaving');
                setTimeout(function () {
                  item.remove();
                  if (!qs('.inbox-item', host)) {
                    host.innerHTML = emptyState('check-circle-2', 'Всё отвечено', 'В этом канале нет комментариев, ожидающих ответа.');
                    refreshIcons(host);
                  }
                }, 260);
              } else {
                var tmp = document.createElement('div');
                tmp.innerHTML = commentInboxItemHtml(c);
                var fresh = tmp.firstChild;
                item.replaceWith(fresh);
                refreshIcons(fresh);
                bindInboxItemCommon(fresh);
              }
            }
            loadNavCounts();
          })
          .catch(function (err) {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Отправить';
            showToast(err.message || 'Не удалось отправить ответ', 'error');
          });
      });
    });
  }

  function bindInboxItemCommon(root) {
    qsa('[data-open-user]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        openUserCard(b.getAttribute('data-open-user'));
      });
    });
    qsa('[data-del-com]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-del-com');
        showConfirm('Удалить комментарий?', 'Комментарий будет удалён из базы без возможности восстановления.', function () {
          postJson('/comments/delete', { comment_id: id })
            .then(function () {
              showToast('Комментарий удалён', 'success');
              loadCommentsList();
              loadNavCounts();
            })
            .catch(function (e) {
              showToast(e.message || 'Ошибка', 'error');
            });
        });
      });
    });
  }

  function loadCommentsList() {
    var host = qs('#com_list');
    if (!host || !commentsChatId) return;
    var seq = (loadCommentsList.seq = (loadCommentsList.seq || 0) + 1);
    host.classList.add('is-loading');
    var q = commentsQuery ? '&q=' + encodeURIComponent(commentsQuery) : '';
    var statusQ = commentsStatusFilter ? '&status=' + encodeURIComponent(commentsStatusFilter) : '';
    getJson('/comments?chat_id=' + encodeURIComponent(String(commentsChatId)) + q + statusQ + '&limit=150')
      .then(function (data) {
        if (seq !== loadCommentsList.seq) return;
        host.classList.remove('is-loading');
        var list = data.comments || [];
        var tabs = qs('#com_tabs');
        if (tabs && data.counts) {
          tabs.innerHTML = commentStatusTabsHtml(data.counts);
          bindCommentStatusTabs(tabs);
        }
        var html = '';
        if (data.truncated) {
          html += '<p class="inbox-note">Показаны последние ' + esc(fmtNum(data.returned || list.length)) +
            '. Воспользуйтесь поиском, чтобы найти более ранние.</p>';
        }
        if (!list.length) {
          html += commentsQuery
            ? emptyState('search-x', 'Ничего не найдено', 'По запросу «' + commentsQuery + '» комментариев нет.')
            : commentsStatusFilter === 'pending'
              ? emptyState('check-circle-2', 'Всё отвечено', 'В этом канале нет комментариев, ожидающих ответа.')
              : emptyState('message-square-off', 'Комментариев пока нет', 'Они появятся, когда подписчики начнут комментировать посты.');
        } else {
          list.forEach(function (c) {
            html += commentInboxItemHtml(c);
          });
        }
        host.innerHTML = html;
        bindInboxReplies(host, list, data.counts);
        bindInboxItemCommon(host);
        refreshIcons(host);
      })
      .catch(function (e) {
        if (seq !== loadCommentsList.seq) return;
        host.classList.remove('is-loading');
        host.innerHTML = '<p class="muted">' + esc(e.message || 'Ошибка') + '</p>';
      });
  }

  function userRoleLabel(role) {
    if (role === 'owner') return 'Владелец';
    if (role === 'admin') return 'Администратор';
    return 'Пользователь';
  }

  function renderUserStatusBadges(user) {
    var html = '';
    html += '<span class="badge ' + (user.is_restricted ? 'badge-danger' : 'badge-active') + '">' + esc(user.is_restricted ? 'Ограничен' : 'Активен') + '</span>';
    html += '<span class="badge badge-muted">' + esc(userRoleLabel(user.role)) + '</span>';
    html += '<span class="badge ' + (user.started_bot ? 'badge-accent' : 'badge-muted') + '">' + esc(user.started_bot ? 'Бот запущен' : 'Бот не запускал') + '</span>';
    return html;
  }

  function filterUsersList() {
    var q = String(usersFilterQuery || '').trim().toLowerCase();
    var channelFilterNum = /^-?\d+$/.test(String(usersFilterChannel || ''))
      ? Number(usersFilterChannel)
      : null;
    var filtered = usersCache.filter(function (u) {
      if (usersFilterStatus === 'restricted' && !u.is_restricted) return false;
      if (usersFilterStatus === 'active' && u.is_restricted) return false;
      if (usersFilterStarted === 'started' && !u.started_bot) return false;
      if (usersFilterStarted === 'not_started' && u.started_bot) return false;
      if (channelFilterNum !== null) {
        var hasChannel = (u.channel_links || []).some(function (link) {
          return Number(link.chat_id) === channelFilterNum;
        });
        if (!hasChannel) return false;
      }
      if (!q) return true;
      var channelText = (u.channel_links || [])
        .map(function (x) {
          return String(x.channel_title || x.chat_id || '');
        })
        .join(' ')
        .toLowerCase();
      var hay = [
        String(u.user_id || ''),
        String(u.name || ''),
        String(u.role || ''),
        channelText,
      ]
        .join(' ')
        .toLowerCase();
      return hay.indexOf(q) !== -1;
    });
    filtered.sort(function (a, b) {
      var au = (a.comment_stats && a.comment_stats.unanswered) || 0;
      var bu = (b.comment_stats && b.comment_stats.unanswered) || 0;
      if (bu !== au) return bu - au;
      var at = (a.comment_stats && a.comment_stats.last_comment_at) || '';
      var bt = (b.comment_stats && b.comment_stats.last_comment_at) || '';
      if (at !== bt) return bt.localeCompare(at);
      return String(a.name || '').localeCompare(String(b.name || ''), 'ru');
    });
    return filtered;
  }

  function usersChannelFilterOptionsHtml() {
    var byChat = {};
    usersCache.forEach(function (u) {
      (u.channel_links || []).forEach(function (link) {
        var key = String(link.chat_id);
        if (!byChat[key]) {
          byChat[key] = {
            chat_id: link.chat_id,
            title: link.channel_title || 'Канал ' + link.chat_id,
          };
        }
      });
    });
    var list = Object.keys(byChat)
      .map(function (k) {
        return byChat[k];
      })
      .sort(function (a, b) {
        return String(a.title).localeCompare(String(b.title), 'ru');
      });
    var html =
      '<option value="all"' +
      (usersFilterChannel === 'all' ? ' selected' : '') +
      '>Все каналы</option>';
    list.forEach(function (ch) {
      var value = String(ch.chat_id);
      html +=
        '<option value="' +
        esc(value) +
        '"' +
        (usersFilterChannel === value ? ' selected' : '') +
        '>' +
        esc(ch.title) +
        '</option>';
    });
    return html;
  }

  function usersListHtml(list) {
    if (!list.length) {
      return emptyState('users', 'Нет пользователей', 'Пользователи появятся после первых взаимодействий с ботом');
    }
    var html = '';
    list.forEach(function (u) {
      var channels = u.channel_links || [];
      html +=
        '<button type="button" class="user-list-item' +
        (u.user_id === selectedUserId ? ' active' : '') +
        '" data-user-id="' +
        esc(String(u.user_id)) +
        '">';
      var stats = u.comment_stats || {};
      html += '<div class="user-list-head user-list-head-clean">';
      html += '<div class="user-list-identity">';
      html += '<div class="user-list-name">' + esc(u.name || 'Без имени') + '</div>';
      html += '<div class="user-list-sub mono">ID ' + esc(String(u.user_id)) + '</div>';
      html += '</div>';
      html += '<div class="user-list-flags">';
      if (u.is_restricted) {
        html += '<span class="badge badge-danger">Ограничен</span>';
      }
      html += '<span class="badge badge-muted">' + esc(userRoleLabel(u.role)) + '</span>';
      html += '</div>';
      html += '</div>';
      html +=
        '<div class="user-list-stats">' +
        esc(String(stats.total || 0)) +
        ' комм. · ответов ' +
        esc(String(stats.answered || 0)) +
        ' · без ответа ' +
        esc(String(stats.unanswered || 0)) +
        (u.started_bot ? ' · бот запущен' : ' · бот не запускал') +
        '</div>';
      html += '<div class="user-list-channels">';
      if (!channels.length) {
        html += '<span class="user-channel-tag user-channel-tag-empty">Не привязан к каналу</span>';
      } else {
        channels.forEach(function (link) {
          var title = link.channel_title || ('Канал ' + link.chat_id);
          html += '<span class="user-channel-tag" title="' + esc(title) + '">' + esc(title) + '</span>';
        });
      }
      html += '</div>';
      html += '</button>';
    });
    return html;
  }

  function renderUserCommentsHistory(detail, filter) {
    var bucket = detail && detail.comments ? detail.comments : {};
    var list =
      filter === 'answered'
        ? bucket.answered || []
        : filter === 'unanswered'
          ? bucket.unanswered || []
          : (bucket.answered || []).concat(bucket.unanswered || []);
    if (!list.length) {
      return '<p class="muted">Комментариев по фильтру нет.</p>';
    }
    var html = '<div class="recent-comments">';
    list.forEach(function (c) {
      var post = c.post_context || {};
      var channelLabel = post.channel_title ? String(post.channel_title) : post.chat_id ? 'Канал ' + post.chat_id : 'Канал не найден';
      html += '<article class="comment-card">';
      html += '<div class="comment-card-head">';
      html += '<div class="comment-card-user"><strong>' + esc(channelLabel) + '</strong>';
      html += '<span class="comment-card-time">' + esc(fmtDateTime(c.timestamp)) + '</span></div>';
      html +=
        '<span class="comment-status ' +
        (c.status === 'answered' ? 'answered' : 'pending') +
        '">' +
        esc(c.status === 'answered' ? 'Отвечено' : 'Без ответа') +
        '</span>';
      html += '</div>';
      html += '<div class="comment-card-text">' + esc(c.text || '') + '</div>';
      var postUrl = post.channel_post_url && String(post.channel_post_url).trim() ? String(post.channel_post_url).trim() : '';
      html += postUrl
        ? '<a class="comment-post-context" href="' + esc(postUrl) + '" target="_blank" rel="noopener noreferrer">'
        : '<div class="comment-post-context">';
      html += '<span class="comment-post-label">Пост</span>';
      if (post.photo_url) {
        html += '<img class="comment-post-thumb" src="' + esc(post.photo_url) + '" alt="" loading="lazy" />';
      }
      html += '<div class="comment-post-body">';
      html += '<div class="comment-post-text">' + esc(truncateText(post.text || 'Без текста', 140)) + '</div>';
      if (post.timestamp) {
        html += '<span class="comment-post-time">' + esc(fmtDateTime(post.timestamp)) + '</span>';
      }
      html += '</div>' + (postUrl ? '</a>' : '</div>');
      if (c.reply && c.reply.text) {
        html += '<div class="comment-reply-block">';
        html += '<div class="comment-reply-label">Ответ администратора' + (c.reply.admin_name ? ' · ' + esc(c.reply.admin_name) : '') + '</div>';
        html += '<div class="comment-reply-text">' + esc(c.reply.text) + '</div>';
        html += '<span class="comment-reply-time">' + esc(fmtDateTime(c.reply.timestamp)) + '</span>';
        html += '</div>';
      }
      html += '</article>';
    });
    html += '</div>';
    return html;
  }

  function renderUserDetail(userId) {
    var detailHost = qs('#usersDetail');
    if (!detailHost) return;
    if (!userId) {
      detailHost.innerHTML =
        '<div class="empty-state"><i data-lucide="user"></i><h3>Выберите пользователя</h3><p>Слева откройте карточку, чтобы увидеть профиль, каналы и историю комментариев.</p></div>';
      refreshIcons();
      return;
    }
    detailHost.innerHTML = '<div class="dash-loading muted">Загрузка карточки пользователя…</div>';
    getJson('/users/' + encodeURIComponent(String(userId)))
      .then(function (data) {
        if (currentRoute !== 'users' || selectedUserId !== userId) return;
        userDetailCache[userId] = data;
        var u = data.user || {};
        var stats = u.comment_stats || {};
        var links = u.channel_links || [];
        var html = '<section class="panel user-detail-panel">';
        html += '<div class="user-detail-header">';
        html += userAvatarHtml(u, 'user-detail-avatar');
        html += '<div class="user-detail-head-main">';
        html += '<h2>' + esc(u.name || 'Без имени') + '</h2>';
        html += '<div class="user-detail-id mono">ID: ' + esc(String(u.user_id || userId)) + '</div>';
        html += '<div class="user-detail-badges">' + renderUserStatusBadges(u) + '</div>';
        html += '</div>';
        html += '</div>';

        html += '<div class="user-kpi-grid">';
        html += '<div class="stat-card"><div class="label">Дата подписки</div><div class="value user-kpi-value">' + esc(fmtDateTime(u.registered_at)) + '</div></div>';
        html += '<div class="stat-card"><div class="label">Последний комментарий</div><div class="value user-kpi-value">' + esc(fmtDateTime(stats.last_comment_at)) + '</div></div>';
        html += '<div class="stat-card"><div class="label">Комментарии</div><div class="value">' + esc(String(stats.total || 0)) + '</div><div class="sub">Ответов: ' + esc(String(stats.answered || 0)) + ' · Без ответа: ' + esc(String(stats.unanswered || 0)) + '</div></div>';
        html += '<div class="stat-card"><div class="label">Привязанный чат</div><div class="value user-kpi-value mono">' + esc(u.private_chat_id ? String(u.private_chat_id) : '—') + '</div></div>';
        html += '</div>';

        html += '<h3 class="section-title">Привязанные каналы</h3>';
        if (!links.length) {
          html += '<p class="muted">' + esc(u.context_hint || 'Нет привязанных каналов') + '</p>';
        } else {
          html += '<div class="user-channel-links">';
          links.forEach(function (l) {
            html += '<div class="user-channel-card">';
            html += '<strong>' + esc(l.channel_title || ('Канал ' + l.chat_id)) + '</strong>';
            html += '<div class="text-sm text-secondary mono">chat_id: ' + esc(String(l.chat_id)) + '</div>';
            html += '<div class="text-sm">' + esc((l.relations || []).join(', ') || '—') + '</div>';
            html += '</div>';
          });
          html += '</div>';
        }

        html += '<div class="user-actions-row">';
        html += '<button type="button" class="btn btn-ghost btn-sm" data-user-action="notify" data-user-id="' + esc(String(u.user_id || userId)) + '"><i data-lucide="send"></i> Уведомить</button>';
        if (u.role !== 'owner') {
          html += '<button type="button" class="btn btn-ghost btn-sm" data-user-action="restrict" data-user-id="' + esc(String(u.user_id || userId)) + '" data-restricted="' + (u.is_restricted ? '1' : '0') + '"><i data-lucide="' + (u.is_restricted ? 'unlock' : 'shield-ban') + '"></i> ' + esc(u.is_restricted ? 'Снять ограничение' : 'Ограничить') + '</button>';
          html += '<button type="button" class="btn btn-danger btn-sm" data-user-action="remove" data-user-id="' + esc(String(u.user_id || userId)) + '"><i data-lucide="user-minus"></i> Удалить</button>';
        }
        html += '</div>';

        html += '<div class="tabs user-comments-tabs">';
        html += '<button type="button" class="tab active" data-user-comments-filter="all">Все (' + esc(String(data.comments && data.comments.total ? data.comments.total : 0)) + ')</button>';
        html += '<button type="button" class="tab" data-user-comments-filter="answered">С ответом (' + esc(String((data.comments && data.comments.answered ? data.comments.answered.length : 0))) + ')</button>';
        html += '<button type="button" class="tab" data-user-comments-filter="unanswered">Без ответа (' + esc(String((data.comments && data.comments.unanswered ? data.comments.unanswered.length : 0))) + ')</button>';
        html += '</div>';
        html += '<div id="userCommentsHost">' + renderUserCommentsHistory(data, 'all') + '</div>';
        html += '</section>';
        detailHost.innerHTML = html;
        bindUserDetailEvents();
        refreshIcons();
      })
      .catch(function (e) {
        detailHost.innerHTML = '<p class="muted">' + esc(e.message || 'Не удалось загрузить карточку пользователя') + '</p>';
      });
  }

  function openNotifyUserModal(userId) {
    var host = qs('#modalRoot');
    if (!host) return;
    var backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    var modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML =
      '<h2>Отправить уведомление</h2>' +
      '<p>Пользователь получит сообщение от бота в личный чат.</p>' +
      '<div class="form-group"><label for="userNotifyText">Текст сообщения</label><textarea id="userNotifyText" class="textarea" rows="5" maxlength="2000" placeholder="Введите текст уведомления"></textarea></div>' +
      '<div class="modal-actions">' +
      '<button type="button" class="btn btn-ghost" data-close-modal>Отмена</button>' +
      '<button type="button" class="btn btn-primary" data-send-notify>Отправить</button>' +
      '</div>';
    backdrop.appendChild(modal);
    host.appendChild(backdrop);
    function close() {
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    }
    var closeBtn = qs('[data-close-modal]', modal);
    var sendBtn = qs('[data-send-notify]', modal);
    var textArea = qs('#userNotifyText', modal);
    if (closeBtn) closeBtn.addEventListener('click', close);
    if (sendBtn) {
      sendBtn.addEventListener('click', function () {
        var text = textArea ? String(textArea.value || '').trim() : '';
        if (!text) {
          showToast('Введите текст уведомления', 'error');
          return;
        }
        sendBtn.disabled = true;
        postJson('/users/notify', { user_id: userId, text: text })
          .then(function () {
            showToast('Уведомление отправлено', 'success');
            close();
          })
          .catch(function (e) {
            showToast(e.message || 'Не удалось отправить уведомление', 'error');
          })
          .finally(function () {
            sendBtn.disabled = false;
          });
      });
    }
    if (textArea) textArea.focus();
  }

  function bindUserDetailEvents() {
    var root = qs('#usersDetail');
    if (!root) return;
    qsa('[data-user-comments-filter]', root).forEach(function (tab) {
      tab.addEventListener('click', function () {
        qsa('[data-user-comments-filter]', root).forEach(function (x) {
          x.classList.remove('active');
        });
        tab.classList.add('active');
        var filter = tab.getAttribute('data-user-comments-filter') || 'all';
        var detail = selectedUserId ? userDetailCache[selectedUserId] : null;
        var host = qs('#userCommentsHost', root);
        if (host) host.innerHTML = renderUserCommentsHistory(detail, filter);
      });
    });
    qsa('[data-user-action]', root).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var action = btn.getAttribute('data-user-action');
        var uid = Number(btn.getAttribute('data-user-id'));
        if (!uid || !action) return;
        if (action === 'notify') {
          openNotifyUserModal(uid);
          return;
        }
        if (action === 'restrict') {
          var restricted = btn.getAttribute('data-restricted') === '1';
          var next = !restricted;
          postJson('/users/restrict', { user_id: uid, restricted: next })
            .then(function () {
              showToast(next ? 'Пользователь ограничен' : 'Ограничение снято', 'success');
              renderUsers();
            })
            .catch(function (e) {
              showToast(e.message || 'Ошибка', 'error');
            });
          return;
        }
        if (action === 'remove') {
          showConfirm('Удалить пользователя?', 'Пользователь ' + uid + ' будет отключён от бота.', function () {
            postJson('/users/remove', { user_id: uid })
              .then(function () {
                showToast('Пользователь удалён', 'success');
                renderUsers();
              })
              .catch(function (e) {
                showToast(e.message || 'Ошибка', 'error');
              });
          });
        }
      });
    });
  }

  function bindUsersListItemEvents(main) {
    qsa('.user-list-item[data-user-id]', main).forEach(function (item) {
      item.addEventListener('click', function () {
        var uid = Number(item.getAttribute('data-user-id'));
        if (!uid || uid === selectedUserId) return;
        selectedUserId = uid;
        qsa('.user-list-item', main).forEach(function (x) {
          x.classList.remove('active');
        });
        item.classList.add('active');
        renderUserDetail(uid);
      });
    });
  }

  function openUserCard(userId) {
    selectedUserId = Number(userId);
    usersFilterQuery = '';
    usersFilterStatus = 'all';
    usersFilterStarted = 'all';
    usersFilterChannel = 'all';
    navigate('users');
  }

  function ensureSelectedUserVisible(filtered) {
    var visible = filtered.some(function (u) { return u.user_id === selectedUserId; });
    if (visible) return false;
    selectedUserId = filtered.length ? filtered[0].user_id : null;
    return true;
  }

  function refreshUsersList(main) {
    var filtered = filterUsersList();
    var changed = ensureSelectedUserVisible(filtered);
    var listHost = qs('#usersListHost', main);
    if (listHost) listHost.innerHTML = usersListHtml(filtered);
    var count = qs('.users-toolbar-count strong', main);
    if (count) count.textContent = fmtNum(filtered.length);
    if (changed) renderUserDetail(selectedUserId);
  }

  function bindUsersPageEvents() {
    var main = qs('#mainContent');
    if (!main) return;
    var search = qs('#usersSearch', main);
    var status = qs('#usersStatusFilter', main);
    var started = qs('#usersStartedFilter', main);
    var channel = qs('#usersChannelFilter', main);
    if (search && search.getAttribute('data-bound') !== '1') {
      search.setAttribute('data-bound', '1');
      search.addEventListener('input', function () {
        usersFilterQuery = String(search.value || '');
        refreshUsersList(main);
        bindUsersListItemEvents(main);
        refreshIcons();
      });
    }
    if (status && status.getAttribute('data-bound') !== '1') {
      status.setAttribute('data-bound', '1');
      status.addEventListener('change', function () {
        usersFilterStatus = String(status.value || 'all');
        refreshUsersList(main);
        bindUsersListItemEvents(main);
        refreshIcons();
      });
    }
    if (started && started.getAttribute('data-bound') !== '1') {
      started.setAttribute('data-bound', '1');
      started.addEventListener('change', function () {
        usersFilterStarted = String(started.value || 'all');
        refreshUsersList(main);
        bindUsersListItemEvents(main);
        refreshIcons();
      });
    }
    if (channel && channel.getAttribute('data-bound') !== '1') {
      channel.setAttribute('data-bound', '1');
      channel.addEventListener('change', function () {
        usersFilterChannel = String(channel.value || 'all');
        refreshUsersList(main);
        bindUsersListItemEvents(main);
        refreshIcons();
      });
    }
    bindUsersListItemEvents(main);
  }

  function renderUsers() {
    var main = qs('#mainContent');
    if (!main) return;
    main.innerHTML = skeletonPage();
    getJson('/users')
      .then(function (data) {
        if (currentRoute !== 'users') return;
        usersCache = (data && data.users) || [];
        if (!selectedUserId && usersCache.length) {
          selectedUserId = usersCache[0].user_id;
        }
        if (selectedUserId && !usersCache.some(function (u) { return u.user_id === selectedUserId; })) {
          selectedUserId = usersCache.length ? usersCache[0].user_id : null;
        }
        var filtered = filterUsersList();
        ensureSelectedUserVisible(filtered);
        var html = '<section class="users-page">';
        var unansweredUsers = usersCache.filter(function (u) {
          return u.comment_stats && u.comment_stats.unanswered > 0;
        }).length;
        var restrictedUsers = usersCache.filter(function (u) { return u.is_restricted; }).length;
        var startedUsers = usersCache.filter(function (u) { return u.started_bot; }).length;
        html += '<div class="mini-stats">';
        [
          { label: 'Всего', v: usersCache.length, icon: 'users' },
          { label: 'Запустили бота', v: startedUsers, icon: 'bot' },
          { label: 'Ждут ответа', v: unansweredUsers, icon: 'message-circle-warning', tone: unansweredUsers ? 'warn' : '' },
          { label: 'Ограничены', v: restrictedUsers, icon: 'user-x', tone: restrictedUsers ? 'danger' : '' },
        ].forEach(function (m) {
          html += '<div class="mini-stat' + (m.tone ? ' mini-stat--' + m.tone : '') + '"><i data-lucide="' + esc(m.icon) + '"></i><div><strong>' +
            esc(fmtNum(m.v)) + '</strong><span>' + esc(m.label) + '</span></div></div>';
        });
        html += '</div>';
        html += '<div class="panel users-toolbar users-toolbar-v2">';
        html += '<div class="search-field"><i data-lucide="search"></i><input id="usersSearch" class="input" type="search" placeholder="Имя, ID или канал" value="' + esc(usersFilterQuery) + '" /></div>';
        html += '<select id="usersStatusFilter" class="select" aria-label="Статус"><option value="all"' + (usersFilterStatus === 'all' ? ' selected' : '') + '>Любой статус</option><option value="active"' + (usersFilterStatus === 'active' ? ' selected' : '') + '>Активные</option><option value="restricted"' + (usersFilterStatus === 'restricted' ? ' selected' : '') + '>Ограниченные</option></select>';
        html += '<select id="usersStartedFilter" class="select" aria-label="Бот"><option value="all"' + (usersFilterStarted === 'all' ? ' selected' : '') + '>Бот: все</option><option value="started"' + (usersFilterStarted === 'started' ? ' selected' : '') + '>Запускали бота</option><option value="not_started"' + (usersFilterStarted === 'not_started' ? ' selected' : '') + '>Не запускали</option></select>';
        html += '<select id="usersChannelFilter" class="select" aria-label="Канал">' + usersChannelFilterOptionsHtml() + '</select>';
        html += '<span class="users-toolbar-count">Найдено: <strong>' + esc(fmtNum(filtered.length)) + '</strong></span>';
        html += '</div>';
        html += '<div class="panel panel-flush users-split">';
        html += '<aside class="users-list-pane"><div id="usersListHost" class="users-list-host">' + usersListHtml(filtered) + '</div></aside>';
        html += '<section id="usersDetail" class="users-detail-pane"></section>';
        html += '</div></section>';
        main.innerHTML = html;
        bindUsersPageEvents();
        renderUserDetail(selectedUserId);
        refreshIcons();
      })
      .catch(function (err) {
        if (err && err.message === 'auth') return;
        main.innerHTML = '<p class="muted">Не удалось загрузить пользователей</p>';
      });
  }

  var LOG_LEVEL_LABELS = {
    INFO: 'Инфо',
    WARN: 'Внимание',
    ERROR: 'Ошибка',
    DEBUG: 'Отладка',
    UNKNOWN: 'Прочее',
  };

  function formatLogTimestamp(ts) {
    if (!ts) return '—';
    var d = new Date(ts);
    if (Number.isNaN(d.getTime())) return String(ts);
    return d.toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }

  function formatLogExtra(extra) {
    if (extra === undefined || extra === null) return '';
    if (typeof extra === 'string') return extra;
    try {
      return JSON.stringify(extra, null, 2);
    } catch (_e) {
      return String(extra);
    }
  }

  function formatLogEntryForCopy(entry) {
    var level = entry.level || 'UNKNOWN';
    var ts = entry.ts || '';
    var msg = entry.message || entry.raw || '';
    var extraText = formatLogExtra(entry.extra);
    var lines = [];
    lines.push('[' + (ts || '—') + '] ' + level);
    lines.push(msg);
    if (extraText) {
      lines.push('');
      lines.push('--- details ---');
      lines.push(extraText);
    }
    if (entry.raw && entry.raw !== msg && entry.raw !== JSON.stringify(entry)) {
      lines.push('');
      lines.push('--- raw ---');
      lines.push(String(entry.raw));
    }
    return lines.join('\n');
  }

  function highlightLogText(text, needle) {
    var safe = esc(String(text || ''));
    if (!needle) return safe;
    var n = String(needle).toLowerCase();
    if (!n) return safe;
    var src = String(text || '');
    var lower = src.toLowerCase();
    var out = '';
    var i = 0;
    while (true) {
      var idx = lower.indexOf(n, i);
      if (idx === -1) {
        out += esc(src.slice(i));
        break;
      }
      out += esc(src.slice(i, idx));
      out += '<mark class="log-hl">' + esc(src.slice(idx, idx + n.length)) + '</mark>';
      i = idx + n.length;
    }
    return out;
  }

  function isChainLogEntry(entry) {
    var msg = (entry && entry.message) || '';
    var extra = entry && entry.extra;
    if (msg.indexOf('[цепочка]') !== -1 || msg.indexOf('[tgChain]') !== -1 || msg.indexOf('[vkChain]') !== -1) {
      return true;
    }
    return extra && extra.scope === 'chain';
  }

  function logEntryHtml(entry, filter) {
    var level = entry.level || 'UNKNOWN';
    var label = LOG_LEVEL_LABELS[level] || level;
    var extraText = formatLogExtra(entry.extra);
    var copyPayload = formatLogEntryForCopy(entry);
    var html =
      '<article class="log-entry level-' +
      esc(level.toLowerCase()) +
      '">' +
      '<div class="log-entry-head">' +
      '<time class="log-time mono" datetime="' +
      esc(entry.ts || '') +
      '">' +
      esc(formatLogTimestamp(entry.ts)) +
      '</time>' +
      '<span class="log-badge">' +
      esc(label) +
      '</span>' +
      (isChainLogEntry(entry)
        ? '<span class="log-badge log-badge-chain">цепочка</span>'
        : '') +
      '<div class="log-entry-actions">' +
      '<button type="button" class="btn btn-ghost btn-sm log-copy-btn" data-copy-log-entry title="Скопировать запись целиком">' +
      '<i data-lucide="copy"></i> Копировать</button>' +
      '</div>' +
      '</div>' +
      '<textarea class="log-copy-payload" readonly tabindex="-1" aria-hidden="true">' +
      escTextarea(copyPayload) +
      '</textarea>' +
      '<p class="log-message">' +
      highlightLogText(entry.message || entry.raw || '', filter) +
      '</p>';
    if (extraText) {
      var lineCount = extraText.split('\n').length;
      var useDetails = extraText.length > 120 || lineCount > 6;
      if (useDetails) {
        html +=
          '<details class="log-extra-wrap"><summary class="log-extra-summary">Детали (' +
          esc(String(lineCount)) +
          ' строк)</summary>' +
          '<div class="log-extra-toolbar">' +
          '<button type="button" class="btn btn-ghost btn-sm log-copy-btn" data-copy-log-entry title="Скопировать сообщение и детали ошибки">' +
          '<i data-lucide="copy"></i> Копировать ошибку</button>' +
          '</div>' +
          '<pre class="log-extra mono">' +
          esc(extraText) +
          '</pre></details>';
      } else {
        html += '<pre class="log-extra mono">' + esc(extraText) + '</pre>';
      }
    }
    html += '</article>';
    return html;
  }

  function bindLogViewer(body) {
    if (!body || body.getAttribute('data-log-bound') === '1') return;
    body.setAttribute('data-log-bound', '1');
    body.addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-copy-log-entry]');
      if (!btn || !body.contains(btn)) return;
      ev.preventDefault();
      ev.stopPropagation();
      var article = btn.closest('.log-entry');
      if (!article) return;
      var ta = qs('.log-copy-payload', article);
      var text = ta ? ta.value : '';
      if (!text) {
        var msg = qs('.log-message', article);
        var extra = qs('.log-extra', article);
        var time = qs('.log-time', article);
        text = (time ? time.getAttribute('datetime') || time.textContent : '') + '\n' + (msg ? msg.textContent : '');
        if (extra) text += '\n\n--- details ---\n' + extra.textContent;
      }
      copyTextToClipboard(text, 'Запись скопирована — можно вставить в анализ');
    });
  }

  function logAiStatusLabel(status) {
    if (status === 'ok') return 'В норме';
    if (status === 'critical') return 'Критично';
    return 'Нужно внимание';
  }

  function logAiSeverityLabel(severity) {
    if (severity === 'critical') return 'Критично';
    if (severity === 'warning') return 'Внимание';
    return 'Инфо';
  }

  function renderLogAiReport(report, root) {
    var panel = qs('#log_ai_report', root);
    if (!panel || !report) return;
    var score = typeof report.health_score === 'number' ? report.health_score : 0;
    var status = report.status || 'attention';
    var html = '<div class="log-ai-head">';
    html += '<div class="log-ai-score log-ai-score-' + esc(status) + '" title="Оценка здоровья проекта">' + esc(String(score)) + '</div>';
    html += '<div class="log-ai-head-text">';
    html += '<div class="log-ai-status log-ai-status-' + esc(status) + '">' + esc(logAiStatusLabel(status)) + '</div>';
    html += '<p class="log-ai-summary">' + esc(report.summary || '') + '</p>';
    html += '<div class="log-ai-meta muted text-sm">Проанализировано записей: ' + esc(String(report.logs_analyzed || 0));
    if (report.model) html += ' · модель: ' + esc(report.model);
    if (report.analyzed_at) html += ' · ' + esc(fmtDateTime(report.analyzed_at));
    html += '</div></div>';
    html += '<div class="log-ai-head-actions">';
    html += '<button type="button" class="btn btn-ghost btn-sm" id="log_ai_copy"><i data-lucide="copy"></i> Копировать</button>';
    html += '<button type="button" class="btn btn-ghost btn-sm" id="log_ai_close"><i data-lucide="x"></i></button>';
    html += '</div></div>';

    var problems = Array.isArray(report.problems) ? report.problems : [];
    if (problems.length) {
      html += '<div class="log-ai-section"><h4 class="log-ai-section-title"><i data-lucide="alert-circle"></i> Проблемы</h4><div class="log-ai-problems">';
      problems.forEach(function (p) {
        var sev = p.severity || 'info';
        html += '<article class="log-ai-problem log-ai-problem-' + esc(sev) + '">';
        html += '<div class="log-ai-problem-head"><span class="log-ai-badge log-ai-badge-' + esc(sev) + '">' + esc(logAiSeverityLabel(sev)) + '</span>';
        html += '<strong>' + esc(p.title || 'Проблема') + '</strong>';
        if (p.count) html += '<span class="muted text-sm">×' + esc(String(p.count)) + '</span>';
        html += '</div>';
        html += '<p>' + esc(p.description || '') + '</p>';
        if (p.what_to_do) html += '<div class="log-ai-fix"><span>Что сделать:</span> ' + esc(p.what_to_do) + '</div>';
        html += '</article>';
      });
      html += '</div></div>';
    }

    var working = Array.isArray(report.working_well) ? report.working_well : [];
    if (working.length) {
      html += '<div class="log-ai-section"><h4 class="log-ai-section-title"><i data-lucide="check-circle-2"></i> Работает нормально</h4><ul class="log-ai-list">';
      working.forEach(function (item) {
        html += '<li>' + esc(item) + '</li>';
      });
      html += '</ul></div>';
    }

    var recs = Array.isArray(report.recommendations) ? report.recommendations : [];
    if (recs.length) {
      html += '<div class="log-ai-section"><h4 class="log-ai-section-title"><i data-lucide="lightbulb"></i> Рекомендации</h4><ul class="log-ai-list log-ai-recs">';
      recs.forEach(function (item) {
        html += '<li>' + esc(item) + '</li>';
      });
      html += '</ul></div>';
    }

    panel.innerHTML = html;
    panel.hidden = false;
    refreshIcons();

    var copyBtn = qs('#log_ai_copy', panel);
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        var text = report.summary || '';
        if (problems.length) {
          text += '\n\nПроблемы:\n';
          problems.forEach(function (p, i) {
            text += i + 1 + '. [' + logAiSeverityLabel(p.severity) + '] ' + (p.title || '') + '\n';
            text += (p.description || '') + '\n';
            if (p.what_to_do) text += 'Что сделать: ' + p.what_to_do + '\n';
          });
        }
        if (recs.length) {
          text += '\nРекомендации:\n' + recs.map(function (r, i) { return i + 1 + '. ' + r; }).join('\n');
        }
        copyTextToClipboard(text, 'Отчёт скопирован');
      });
    }
    var closeBtn = qs('#log_ai_close', panel);
    if (closeBtn) {
      closeBtn.addEventListener('click', function () {
        panel.hidden = true;
      });
    }
  }

  function renderAiOperatorModelFields(presets, provider, currentModel) {
    var preset = presets && presets[provider] ? presets[provider] : {};
    var models = Array.isArray(preset.models) ? preset.models : [];
    var current = currentModel || preset.default_model || '';
    var isCustom = current && models.indexOf(current) === -1;
    var html = '<div class="form-group"><label>Модель</label>';
    if (provider === 'custom') {
      html +=
        '<input class="input mono" id="set_ai_model_custom" value="' +
        esc(current) +
        '" placeholder="название-модели"/>';
      html += '<input type="hidden" id="set_ai_model" value="' + esc(current) + '"/>';
    } else {
      html += '<select class="select" id="set_ai_model_select">';
      models.forEach(function (m) {
        html += '<option value="' + esc(m) + '"' + (m === current && !isCustom ? ' selected' : '') + '>' + esc(m) + '</option>';
      });
      html += '<option value="__custom__"' + (isCustom ? ' selected' : '') + '>Другая модель…</option>';
      html += '</select>';
      html +=
        '<input class="input mono" id="set_ai_model_custom" value="' +
        esc(isCustom ? current : '') +
        '" placeholder="Введите ID модели" style="margin-top:0.45rem;' +
        (isCustom ? '' : 'display:none') +
        '"/>';
      html += '<input type="hidden" id="set_ai_model" value="' + esc(current) + '"/>';
    }
    if (provider === 'openrouter') {
      html +=
        '<p class="muted text-sm" style="margin-top:0.35rem">Каталог: <a href="https://openrouter.ai/models" target="_blank" rel="noopener">openrouter.ai/models</a></p>';
    }
    html += '</div>';
    return html;
  }

  function renderAiOperatorPanel(ai) {
    var provider = (ai && ai.provider) || 'openrouter';
    var presets = (ai && ai.presets) || {};
    var preset = presets[provider] || presets.openrouter || {};
    var configured = !!(ai && ai.configured);
    var html = '<div class="panel ai-operator-panel" id="ai_operator_panel" style="margin-bottom:0.75rem">';
    html += sectionHead('Оператор ИИ', 'Ключ и модель для ИИ-анализа логов');
    html +=
      '<div class="ai-operator-status ' +
      (configured ? 'is-ok' : 'is-off') +
      '"><span class="ai-operator-status-dot"></span>' +
      (configured
        ? esc((ai.provider_label || preset.label || 'Оператор') + ' подключён')
        : 'Оператор не настроен') +
      '</div>';

    if (configured) {
      html += '<dl class="settings-summary-list ai-operator-summary">';
      html += settingsSummaryRow('Оператор', ai.provider_label || preset.label || provider);
      html += settingsSummaryRow('Модель', ai.model || '—');
      html += settingsSummaryRow('Base URL', ai.base_url || '—');
      if (ai.api_key_preview) html += settingsSummaryRow('Ключ', ai.api_key_preview);
      html += '</dl>';
    }

    html += '<div class="form-group"><label>Оператор</label>';
    html += '<select class="select" id="set_ai_provider">';
    html += '<option value="openrouter"' + (provider === 'openrouter' ? ' selected' : '') + '>OpenRouter</option>';
    html += '<option value="openai"' + (provider === 'openai' ? ' selected' : '') + '>OpenAI</option>';
    html += '<option value="custom"' + (provider === 'custom' ? ' selected' : '') + '>Свой API (OpenAI-совместимый)</option>';
    html += '</select></div>';

    html += '<div class="form-group"><label>API-ключ</label>';
    html +=
      '<input class="input mono" id="set_ai_key" type="password" autocomplete="new-password" placeholder="' +
      (configured ? 'Оставьте пустым, чтобы не менять' : provider === 'openai' ? 'sk-…' : 'sk-or-v1-…') +
      '"/>';
    if (preset.docs_url) {
      html +=
        '<p class="muted text-sm" style="margin-top:0.35rem"><a href="' +
        esc(preset.docs_url) +
        '" target="_blank" rel="noopener">Получить ключ</a></p>';
    }
    html += '</div>';

    html += '<div class="form-group" id="set_ai_base_wrap"' + (provider === 'custom' ? '' : ' hidden') + '>';
    html += '<label>Base URL</label>';
    html +=
      '<input class="input mono" id="set_ai_base" value="' +
      esc(ai.base_url || preset.base_url || '') +
      '" placeholder="https://…/v1"/></div>';

    html += '<div id="set_ai_model_fields">';
    html += renderAiOperatorModelFields(presets, provider, ai.model || preset.default_model || '');
    html += '</div>';

    html += '<div id="set_ai_test_result" class="ai-operator-test-result" hidden></div>';
    html += '<div class="ai-operator-actions">';
    html += '<button type="button" class="btn btn-primary" id="set_save_ai"><i data-lucide="save"></i> Сохранить</button>';
    html += '<button type="button" class="btn btn-ghost" id="set_test_ai"><i data-lucide="plug-zap"></i> Проверить</button>';
    html += '</div>';
    html += '</div>';
    return html;
  }

  function bindAiOperatorPanel(main, ai) {
    var presets = (ai && ai.presets) || {};
    var providerEl = qs('#set_ai_provider', main);
    var baseWrap = qs('#set_ai_base_wrap', main);
    var baseEl = qs('#set_ai_base', main);
    var keyEl = qs('#set_ai_key', main);
    var testResult = qs('#set_ai_test_result', main);
    var configured = !!(ai && ai.configured);

    function getSelectedModel() {
      var provider = providerEl ? providerEl.value : 'openrouter';
      if (provider === 'custom') {
        var customOnly = qs('#set_ai_model_custom', main);
        return customOnly ? String(customOnly.value || '').trim() : '';
      }
      var selectEl = qs('#set_ai_model_select', main);
      var customEl = qs('#set_ai_model_custom', main);
      if (!selectEl) {
        var hidden = qs('#set_ai_model', main);
        return hidden ? String(hidden.value || '').trim() : '';
      }
      if (selectEl.value === '__custom__') {
        return customEl ? String(customEl.value || '').trim() : '';
      }
      return String(selectEl.value || '').trim();
    }

    function syncHiddenModelField() {
      var hidden = qs('#set_ai_model', main);
      if (hidden) hidden.value = getSelectedModel();
    }

    function bindModelControls() {
      var selectEl = qs('#set_ai_model_select', main);
      var customEl = qs('#set_ai_model_custom', main);
      if (selectEl) {
        selectEl.addEventListener('change', function () {
          if (customEl) {
            customEl.style.display = selectEl.value === '__custom__' ? '' : 'none';
            if (selectEl.value !== '__custom__') customEl.value = '';
          }
          syncHiddenModelField();
        });
      }
      if (customEl) {
        customEl.addEventListener('input', syncHiddenModelField);
      }
      syncHiddenModelField();
    }

    function replaceModelFields(nextProvider, modelValue) {
      var preset = presets[nextProvider] || {};
      var wrap = qs('#set_ai_model_fields', main);
      if (!wrap) return;
      wrap.innerHTML = renderAiOperatorModelFields(presets, nextProvider, modelValue || preset.default_model || '');
      bindModelControls();
    }

    function applyProviderPreset(nextProvider, forceDefaults) {
      var preset = presets[nextProvider] || {};
      if (baseWrap) baseWrap.hidden = nextProvider !== 'custom';
      if (baseEl && (forceDefaults || !baseEl.value.trim())) {
        baseEl.value = preset.base_url || '';
      }
      if (keyEl && forceDefaults) {
        keyEl.placeholder =
          nextProvider === 'openai' ? 'sk-…' : nextProvider === 'openrouter' ? 'sk-or-v1-…' : 'API-ключ';
      }
      if (forceDefaults) {
        replaceModelFields(nextProvider, preset.default_model || '');
      }
    }

    bindModelControls();

    if (providerEl) {
      providerEl.addEventListener('change', function () {
        applyProviderPreset(providerEl.value, true);
      });
    }

    var saveAiBtn = qs('#set_save_ai', main);
    if (saveAiBtn) {
      saveAiBtn.addEventListener('click', function () {
        syncHiddenModelField();
        var model = getSelectedModel();
        if (!model) {
          showToast('Выберите или введите модель', 'error');
          return;
        }
        var payload = {
          provider: providerEl ? providerEl.value : undefined,
          model: model,
        };
        if (providerEl && providerEl.value === 'custom' && baseEl) {
          payload.base_url = baseEl.value || undefined;
        }
        if (keyEl && String(keyEl.value || '').trim()) {
          payload.api_key = String(keyEl.value).trim();
        } else if (!configured) {
          showToast('Укажите API-ключ оператора', 'error');
          return;
        }
        postJson('/logs/ai-config', payload)
          .then(function (saved) {
            showToast('Настройки оператора сохранены', 'success');
            if (keyEl) keyEl.value = '';
            if (testResult) testResult.hidden = true;
            configured = !!saved.configured;
            var panel = qs('#ai_operator_panel', main);
            var statusEl = panel ? qs('.ai-operator-status', panel) : null;
            if (statusEl && saved.configured) {
              statusEl.className = 'ai-operator-status is-ok';
              statusEl.innerHTML =
                '<span class="ai-operator-status-dot"></span>' + esc((saved.provider_label || 'Оператор') + ' подключён');
            }
          })
          .catch(function (e) {
            showToast(e.message || 'Ошибка', 'error');
          });
      });
    }

    var testAiBtn = qs('#set_test_ai', main);
    if (testAiBtn) {
      testAiBtn.addEventListener('click', function () {
        if (testResult) {
          testResult.hidden = false;
          testResult.className = 'ai-operator-test-result is-loading';
          testResult.textContent = 'Проверяем подключение к оператору…';
        }
        testAiBtn.disabled = true;
        postJson('/logs/ai-test', {})
          .then(function (r) {
            if (testResult) {
              testResult.hidden = false;
              testResult.className = 'ai-operator-test-result is-ok';
              testResult.innerHTML =
                '<strong>Подключение успешно</strong><br><span class="muted text-sm">Ответ: ' +
                esc(r.reply || 'OK') +
                ' · ' +
                esc(r.model || '') +
                '</span>';
            }
            showToast('Оператор отвечает', 'success');
          })
          .catch(function (e) {
            if (testResult) {
              testResult.hidden = false;
              testResult.className = 'ai-operator-test-result is-error';
              testResult.innerHTML = '<strong>Ошибка подключения</strong><br><span class="muted text-sm">' + esc(e.message || 'Ошибка') + '</span>';
            }
            showToast(e.message || 'Ошибка', 'error');
          })
          .finally(function () {
            testAiBtn.disabled = false;
          });
      });
    }
  }

  function renderLogAiAnalysisControls(options) {
    options = options || {};
    var compact = !!options.compact;
    var html = '';
    if (!compact) {
      html += '<div class="panel log-ai-action-panel">';
      html += sectionHead('Анализ журнала', 'ИИ прочитает логи и метрики БД, выдаст отчёт на русском');
    } else {
      html += '<div class="log-ai-action-panel log-ai-action-panel--inline">';
    }
    html += '<div class="log-ai-action-row">';
    if (!compact) {
      html +=
        '<select class="select" id="log_level" style="max-width:150px"><option value="">Все уровни</option>' +
        '<option value="ERROR">Ошибки</option><option value="WARN">Предупреждения</option>' +
        '<option value="INFO">Инфо</option><option value="DEBUG">Отладка</option></select>';
      html += '<input class="input" id="log_filter" placeholder="Поиск по тексту…" style="max-width:220px"/>';
      html +=
        '<input class="input mono" id="log_limit" style="max-width:80px" placeholder="200" value="' +
        esc(String(options.limit || 200)) +
        '" title="Сколько строк"/>';
    }
    html += '<select class="select" id="log_ai_focus" style="max-width:200px" title="Фокус ИИ-анализа">';
    html += '<option value="general">Общий обзор</option>';
    html += '<option value="errors">Только ошибки</option>';
    html += '<option value="comment_buttons">Кнопки комментариев</option>';
    html += '<option value="database">База данных</option>';
    html += '<option value="rate_limit">Rate limit</option>';
    html += '<option value="integrations">Интеграции</option>';
    html += '<option value="chains">Цепочки / перенос</option>';
    html += '</select>';
    html +=
      '<button type="button" class="btn btn-primary" id="log_ai_run"><i data-lucide="sparkles"></i> Запустить ИИ-анализ</button>';
    if (compact) {
      html += '<a class="btn btn-ghost" href="#/settings">Настройки оператора</a>';
    }
    html += '</div>';
    html += '<div id="log_ai_report" class="log-ai-panel" hidden></div>';
    html += '</div>';
    return html;
  }

  function bindLogAiAnalysis(main, routeGuard) {
    var aiLoading = false;
    var btn = qs('#log_ai_run', main);
    if (!btn) return;
    btn.addEventListener('click', function () {
      if (aiLoading) return;
      var guardRoute = routeGuard || currentRoute;
      var levelEl = qs('#log_level', main);
      var filterEl = qs('#log_filter', main);
      var level = (levelEl && levelEl.value) || '';
      var filter = (filterEl && filterEl.value) || '';
      var lim = (qs('#log_limit', main) && qs('#log_limit', main).value) || '200';
      var focusEl = qs('#log_ai_focus', main);
      var focus = (focusEl && focusEl.value) || 'general';
      var panel = qs('#log_ai_report', main);
      aiLoading = true;
      btn.disabled = true;
      btn.innerHTML = '<span class="log-ai-spinner"></span> Анализ…';
      if (panel) {
        panel.hidden = false;
        panel.innerHTML =
          '<div class="log-ai-loading"><span class="log-ai-spinner"></span> ИИ изучает логи и метрики БД…</div>';
      }
      postJson('/logs/analyze', {
        limit: Number(lim) || 200,
        level: level || undefined,
        filter: filter || undefined,
        focus: focus,
      })
        .then(function (report) {
          if (currentRoute !== guardRoute) return;
          renderLogAiReport(report, main);
          showToast('ИИ-отчёт готов', 'success');
        })
        .catch(function (e) {
          if (currentRoute !== guardRoute) return;
          var msg = e.message || 'Ошибка анализа';
          if (panel) {
            panel.hidden = false;
            panel.innerHTML =
              '<div class="log-ai-error">' +
              '<strong>Не удалось выполнить анализ</strong>' +
              '<p>' +
              esc(msg) +
              '</p>' +
              '<p class="muted text-sm">Настройте оператора в <a href="#/settings">Настройках → Оператор ИИ</a>: ключ и модель.</p>' +
              '</div>';
          }
          showToast(msg, 'error');
        })
        .finally(function () {
          aiLoading = false;
          btn.disabled = false;
          btn.innerHTML = '<i data-lucide="sparkles"></i> Запустить ИИ-анализ';
          refreshIcons();
        });
    });
    var filterInput = qs('#log_filter', main);
    if (filterInput) {
      filterInput.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') btn.click();
      });
    }
  }

  function renderAiOperatorStatusBanner(ai) {
    var preset = (ai && ai.presets && ai.presets[ai.provider]) || {};
    if (!ai || !ai.configured) {
      return (
        '<div class="panel" style="margin-bottom:0.75rem;border-color:color-mix(in srgb, var(--warning) 40%, var(--border))">' +
        '<p class="muted text-sm" style="margin:0">Оператор не настроен. Укажите ключ и модель в <a href="#/settings">Настройках → Оператор ИИ</a>, затем вернитесь сюда.</p>' +
        '</div>'
      );
    }
    return (
      '<p class="text-sm muted" style="margin-bottom:0.75rem">' +
      'Оператор: <strong>' +
      esc(ai.provider_label || preset.label || ai.provider || '—') +
      '</strong>, модель <strong>' +
      esc(ai.model || '—') +
      '</strong>. <a href="#/settings">Изменить в настройках</a>' +
      '</p>'
    );
  }

  function renderAiLogPage() {
    var main = qs('#mainContent');
    if (!main) return;
    main.innerHTML = skeletonPage();
    getJson('/logs/ai-config')
      .then(function (ai) {
        if (currentRoute !== 'ailog') return;
        var html = renderAiOperatorStatusBanner(ai || {});
        html += renderLogAiAnalysisControls({ limit: 200, compact: false });
        main.innerHTML = html;
        bindLogAiAnalysis(main, 'ailog');
        refreshIcons();
      })
      .catch(function (e) {
        if (currentRoute !== 'ailog') return;
        main.innerHTML =
          '<p class="muted">Не удалось загрузить настройки ИИ: ' + esc(e.message || 'ошибка') + '</p>';
      });
  }

  function fmtWaitMs(ms) {
    if (ms == null || !Number.isFinite(ms) || ms < 0) return '';
    if (ms < 60000) return Math.max(1, Math.round(ms / 1000)) + ' с';
    var min = Math.round(ms / 60000);
    if (min < 60) return min + ' мин';
    return Math.floor(min / 60) + ' ч';
  }

  function chainStatusClass(status) {
    if (status === 'ok') return 'is-ok';
    if (status === 'paused' || status === 'idle') return 'is-idle';
    if (status === 'stuck' || status === 'failing') return 'is-bad';
    return 'is-warn';
  }

  function chainKindLabel(kind) {
    if (kind === 'tg_vk') return 'TG→VK';
    return 'TG→MAX';
  }

  function chainOutcomeLabel(outcome) {
    var map = {
      success: 'успех',
      fail: 'ошибка',
      retry: 'повтор',
      skip: 'пропуск',
      received: 'получен',
      partial: 'частично',
      queue: 'очередь',
    };
    return map[outcome] || outcome || '';
  }

  function renderChainTransferPanelHtml(data) {
    data = data || {};
    var health = data.health || 'ok';
    var healthClass = health === 'critical' ? 'is-bad' : health === 'attention' ? 'is-warn' : 'is-ok';
    var html = '<div class="chain-log-head">';
    html +=
      '<div class="chain-log-health ' +
      healthClass +
      '"><span class="chain-log-health-dot"></span><strong>' +
      esc(data.health_label || 'Перенос постов') +
      '</strong></div>';
    html += '<div class="chain-log-metrics">';
    html +=
      '<span title="Опрос Telegram">опрос: <strong>' +
      esc(String(data.poll_loops || 0)) +
      '</strong></span>';
    html +=
      '<span title="Опубликовано сегодня">сегодня: <strong>' +
      esc(String(data.forwarded_today || 0)) +
      '</strong></span>';
    html +=
      '<span' +
      (data.errors_today ? ' class="is-warn"' : '') +
      ' title="Ошибки сегодня">ошибок: <strong>' +
      esc(String(data.errors_today || 0)) +
      '</strong></span>';
    html +=
      '<span' +
      (data.queue_posts ? ' class="is-warn"' : '') +
      ' title="Посты в очереди переноса">очередь постов: <strong>' +
      esc(String(data.queue_posts || 0)) +
      '</strong></span>';
    html +=
      '<span' +
      (data.queue_comments ? ' class="is-warn"' : '') +
      ' title="Комментарии в очереди">очередь коммент.: <strong>' +
      esc(String(data.queue_comments || 0)) +
      '</strong></span>';
    if (data.in_flight_forwards) {
      html +=
        '<span title="Сейчас публикуются">в работе: <strong>' +
        esc(String(data.in_flight_forwards)) +
        '</strong></span>';
    }
    if (data.album_buffer) {
      html +=
        '<span title="Альбомы ждут сборки">альбомы: <strong>' +
        esc(String(data.album_buffer)) +
        '</strong></span>';
    }
    html += '</div></div>';

    var chains = data.chains || [];
    if (chains.length) {
      html += '<div class="chain-log-cards">';
      chains.forEach(function (c) {
        html +=
          '<article class="chain-log-card ' +
          chainStatusClass(c.status) +
          '" data-chain-filter="' +
          esc(c.id) +
          '">';
        html += '<header>';
        html += '<span class="chain-log-kind">' + esc(chainKindLabel(c.kind)) + '</span>';
        html +=
          '<span class="chain-log-status">' + esc(c.status_label || c.status || '') + '</span>';
        html += '</header>';
        html += '<div class="chain-log-title" title="' + esc(c.title || '') + '">' + esc(c.title || '—') + '</div>';
        html +=
          '<div class="chain-log-path muted text-sm">' +
          esc(c.source || '') +
          ' → ' +
          esc(c.target || '') +
          '</div>';
        html += '<div class="chain-log-card-stats">';
        html += '<span>сегодня ' + esc(String(c.forwarded_today || 0)) + '</span>';
        if (c.errors_today) html += '<span class="is-warn">ошибок ' + esc(String(c.errors_today)) + '</span>';
        if (c.queue_posts) html += '<span class="is-warn">очередь ' + esc(String(c.queue_posts)) + '</span>';
        if (c.oldest_wait_ms) html += '<span>ждёт ' + esc(fmtWaitMs(c.oldest_wait_ms)) + '</span>';
        html += '</div>';
        if (c.last_forwarded_at) {
          html +=
            '<div class="muted text-sm">последний перенос: ' +
            esc(fmtRelativeTime(c.last_forwarded_at)) +
            '</div>';
        } else if (c.active && c.forward_posts) {
          html += '<div class="muted text-sm">успешных переносов ещё не было</div>';
        }
        if (c.last_error) {
          html += '<div class="chain-log-error">' + esc(c.last_error) + '</div>';
        }
        html += '</article>';
      });
      html += '</div>';
    } else {
      html += '<p class="muted text-sm" style="margin:0.35rem 0 0">Нет настроенных цепочек.</p>';
    }

    var queues = data.queues || {};
    var postJobs = queues.posts || [];
    if (postJobs.length) {
      html += '<div class="chain-log-queue">';
      html += '<h4>Накопление очереди</h4>';
      postJobs.slice(0, 8).forEach(function (job) {
        var chain = chains.find(function (row) {
          return row.id === job.chain_id;
        });
        html += '<div class="chain-log-queue-row">';
        html +=
          '<span>' +
          esc((chain && chain.title) || job.chain_id.slice(0, 8)) +
          '</span>';
        html +=
          '<span>попытка ' +
          esc(String(job.attempts || 0)) +
          (job.created_at ? ' · ' + esc(fmtWaitMs(Date.now() - job.created_at)) : '') +
          '</span>';
        if (job.last_error) html += '<span class="is-warn">' + esc(job.last_error) + '</span>';
        html += '</div>';
      });
      html += '</div>';
    }

    var events = (data.events || []).slice().reverse().slice(0, 12);
    if (events.length) {
      html += '<div class="chain-log-events">';
      html += '<h4>Последние переносы</h4>';
      events.forEach(function (ev) {
        html +=
          '<div class="chain-log-event outcome-' +
          esc(ev.outcome || '') +
          '"><time>' +
          esc(formatLogTimestamp(ev.ts)) +
          '</time><span class="chain-log-event-tag">' +
          esc(chainOutcomeLabel(ev.outcome)) +
          '</span><span>' +
          esc((ev.chainId === '*' ? '' : '«' + (ev.title || '') + '»: ') + (ev.message || '')) +
          '</span></div>';
      });
      html += '</div>';
    }
    return html;
  }

  function bindChainTransferPanel(root) {
    if (!root) return;
    qsa('[data-chain-filter]', root).forEach(function (card) {
      card.addEventListener('click', function () {
        var chainId = card.getAttribute('data-chain-filter') || '';
        var filterEl = qs('#log_filter');
        if (filterEl && chainId) {
          filterEl.value = chainId;
          var runBtn = qs('#log_run');
          if (runBtn) runBtn.click();
        }
      });
    });
  }

  function incidentSourceLabel(source) {
    if (source === 'miniapp') return 'Миниприложение';
    if (source === 'api') return 'API';
    if (source === 'bot') return 'Бот';
    return source || 'Сбой';
  }

  function renderUserIncidentsHtml(data) {
    var ready = (data && data.ready) || { ok: true, reasons: [] };
    var incidents = (data && data.incidents) || [];
    var openCount = data && typeof data.open_count === 'number' ? data.open_count : incidents.length;
    var html = '<div class="chain-log-head">';
    html +=
      '<div class="chain-log-health"><span class="chain-log-health-dot" style="background:' +
      (ready.ok ? 'var(--success,#1a9f4a)' : 'var(--danger,#c0392b)') +
      '"></span><strong>' +
      (ready.ok ? 'Для пользователей всё отвечает' : 'Пользователи могут видеть сбой') +
      '</strong></div>';
    html += '<span class="muted text-sm">открытых: ' + esc(String(openCount)) + '</span></div>';
    if (!ready.ok && ready.reasons && ready.reasons.length) {
      html += '<p class="text-sm" style="margin:8px 0 0;color:var(--danger)">';
      ready.reasons.forEach(function (reason, idx) {
        if (idx) html += '<br>';
        html += esc(String(reason));
      });
      html += '</p>';
    }
    if (!incidents.length) {
      html +=
        '<p class="muted text-sm" style="margin:8px 0 0">Сбоев, которые видели пользователи, сейчас нет.</p>';
      return html;
    }
    incidents.forEach(function (row) {
      html += '<div class="incident-row">';
      html +=
        '<div class="chain-log-head"><strong>' +
        esc(incidentSourceLabel(row.source)) +
        '</strong><span class="muted text-sm">' +
        esc(formatLogTimestamp(row.last_seen_at)) +
        ' · ' +
        esc(String(row.hit_count || 1)) +
        '×</span></div>';
      html +=
        '<p style="margin:4px 0 0">' +
        esc(row.user_message || 'Пользователь видит общую фразу об ошибке') +
        '</p>';
      var meta = [];
      if (row.platform) meta.push(row.platform === 'telegram' ? 'Telegram' : 'MAX');
      if (row.route) meta.push(row.route);
      if (row.chat_id) meta.push('чат ' + row.chat_id);
      if (row.post_id) meta.push('пост ' + row.post_id);
      if (meta.length) {
        html += '<p class="muted text-sm" style="margin:4px 0 0">' + esc(meta.join(' · ')) + '</p>';
      }
      if (row.raw_error) {
        html += '<p class="incident-raw">' + esc(row.raw_error) + '</p>';
      }
      html +=
        '<button type="button" class="btn btn-ghost btn-sm" data-incident-ack="' +
        esc(String(row.id)) +
        '" style="margin-top:6px">Видел</button>';
      html += '</div>';
    });
    var extra = openCount - incidents.length;
    if (extra > 0) {
      html += '<p class="muted text-sm" style="margin:8px 0 0">И ещё ' + esc(String(extra)) + '.</p>';
    }
    return html;
  }

  function loadUserIncidents(main) {
    var panel = qs('#user_incidents_panel', main);
    if (!panel) return;
    getJson('/logs/incidents')
      .then(function (data) {
        if (currentRoute !== 'logs') return;
        panel.innerHTML = renderUserIncidentsHtml(data);
      })
      .catch(function () {
        if (currentRoute !== 'logs') return;
        panel.innerHTML =
          '<p class="muted text-sm" style="margin:0">Не удалось загрузить сбои пользователей.</p>';
      });
  }

  function loadChainTransferPanel(main) {
    var panel = qs('#chain_transfer_panel', main);
    if (!panel) return;
    getJson('/logs/chains')
      .then(function (data) {
        if (currentRoute !== 'logs') return;
        panel.innerHTML = renderChainTransferPanelHtml(data);
        bindChainTransferPanel(panel);
        refreshIcons();
      })
      .catch(function () {
        if (currentRoute !== 'logs') return;
        panel.innerHTML =
          '<p class="muted text-sm" style="margin:0">Не удалось загрузить статус переноса цепочек.</p>';
      });
  }

  function renderLogs() {
    var main = qs('#mainContent');
    if (!main) return;
    clearLogsTimer();
    main.innerHTML =
      '<p class="text-sm muted">Журнал работы бота: события, предупреждения и ошибки. Новые записи сверху.</p>' +
      '<div id="user_incidents_panel" class="incident-panel"><p class="muted text-sm" style="margin:0">Загрузка сбоев пользователей…</p></div>' +
      '<div id="chain_transfer_panel" class="chain-log-panel"><p class="muted text-sm" style="margin:0">Загрузка статуса переноса…</p></div>' +
      '<div id="db_stats_bar" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px;padding:10px 12px;background:var(--surface-2,#f4f5f7);border-radius:8px;font-size:13px;align-items:center">' +
      '<span style="font-weight:600;color:var(--text-2,#555)">БД:</span>' +
      '<span id="dbs_posts" class="log-stat" title="Всего постов в БД">📄 посты: <strong>…</strong></span>' +
      '<span id="dbs_pending" class="log-stat" title="Посты без кнопки (pending)">⏳ без кнопки: <strong>…</strong></span>' +
      '<span id="dbs_channels" class="log-stat" title="Активных каналов">📡 каналы: <strong>…</strong></span>' +
      '<span id="dbs_comments" class="log-stat" title="Комментариев">💬 коммент: <strong>…</strong></span>' +
      '<span id="dbs_retry" class="log-stat" title="В очереди повторной привязки кнопки">🔄 ретрай: <strong>…</strong></span>' +
      '<span id="dbs_auto_recovery" class="log-stat" title="Автовосстановление ссылок по лог-сигналам">🛠 авто-восст.: <strong>…</strong></span>' +
      '<button type="button" class="btn btn-ghost btn-sm" id="dbs_refresh" style="margin-left:auto">↻ Обновить</button>' +
      '</div>' +
      '<div class="search-bar log-toolbar">' +
      '<select class="select" id="log_level" style="max-width:150px"><option value="">Все уровни</option>' +
      '<option value="ERROR">Ошибки</option>' +
      '<option value="WARN">Предупреждения</option>' +
      '<option value="INFO">Инфо</option>' +
      '<option value="DEBUG">Отладка</option>' +
      '</select>' +
      '<input class="input" id="log_filter" placeholder="Поиск по тексту…" style="max-width:220px"/>' +
      '<input class="input mono" id="log_limit" style="max-width:80px" placeholder="200" value="200" title="Сколько строк"/>' +
      '<label class="log-auto-label"><input type="checkbox" id="log_auto" checked/> Авто 5 с</label>' +
      '<button type="button" class="btn btn-primary" id="log_run">Обновить</button>' +
      '</div>' +
      renderLogAiAnalysisControls({ limit: 200, compact: true }) +
      '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px">' +
      '<button type="button" class="btn btn-ghost btn-sm log-quick-filter" data-filter="цепочка">🔗 Цепочки</button>' +
      '<button type="button" class="btn btn-ghost btn-sm log-quick-filter" data-filter="очередь">📥 Очередь</button>' +
      '<button type="button" class="btn btn-ghost btn-sm log-quick-filter" data-filter="db:">🗄 БД</button>' +
      '<button type="button" class="btn btn-ghost btn-sm log-quick-filter" data-filter="commentButton">🔘 Кнопки</button>' +
      '<button type="button" class="btn btn-ghost btn-sm log-quick-filter" data-filter="attach_failed">❌ attach_failed</button>' +
      '<button type="button" class="btn btn-ghost btn-sm log-quick-filter" data-filter="commentButtonRetry">🔄 Ретрай</button>' +
      '<button type="button" class="btn btn-ghost btn-sm log-quick-filter" data-filter="rate limit">⚡ Rate limit</button>' +
      '<button type="button" class="btn btn-ghost btn-sm log-quick-filter" data-filter="postStore.savePost">💾 savePost</button>' +
      '<button type="button" class="btn btn-ghost btn-sm log-quick-filter" data-filter="" data-level="ERROR">🔴 Все ошибки</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" id="log_clear_filter" title="Сбросить фильтры">✕ Сброс</button>' +
      '</div>' +
      '<div class="log-stats" id="log_stats"></div>' +
      '<div class="log-viewer" id="log_body"></div>';
    var loading = false;

    function renderStats(stats) {
      var el = qs('#log_stats', main);
      if (!el || !stats) return;
      el.innerHTML =
        '<span class="log-stat">Всего: <strong>' +
        esc(String(stats.total || 0)) +
        '</strong></span>' +
        '<span class="log-stat stat-info">Инфо: <strong>' +
        esc(String(stats.info || 0)) +
        '</strong></span>' +
        '<span class="log-stat stat-warn">Внимание: <strong>' +
        esc(String(stats.warn || 0)) +
        '</strong></span>' +
        '<span class="log-stat stat-error">Ошибки: <strong>' +
        esc(String(stats.error || 0)) +
        '</strong></span>' +
        (stats.debug
          ? '<span class="log-stat stat-debug">Отладка: <strong>' + esc(String(stats.debug)) + '</strong></span>'
          : '');
    }

    function run(silent) {
      if (loading) return;
      var level = (qs('#log_level', main) && qs('#log_level', main).value) || '';
      var filter = (qs('#log_filter', main) && qs('#log_filter', main).value) || '';
      var lim = (qs('#log_limit', main) && qs('#log_limit', main).value) || '200';
      var q =
        '/logs?limit=' +
        encodeURIComponent(lim) +
        (level ? '&level=' + encodeURIComponent(level) : '') +
        (filter ? '&filter=' + encodeURIComponent(filter) : '');
      var body = qs('#log_body', main);
      if (!body) return;
      var atTop = body.scrollTop <= 8;
      if (!silent) body.innerHTML = '<p class="muted log-loading">Загрузка…</p>';
      loading = true;
      getJson(q)
        .then(function (data) {
          if (currentRoute !== 'logs') return;
          var entries = data.entries || [];
          if (!entries.length && data.lines && data.lines.length) {
            entries = data.lines.map(function (line) {
              return { ts: '', level: 'UNKNOWN', message: line, raw: line };
            });
          }
          renderStats(data.stats);
          if (!entries.length) {
            body.innerHTML = '<p class="muted log-empty">Нет записей по выбранным фильтрам</p>';
            return;
          }
          var html = '';
          entries
            .slice()
            .reverse()
            .forEach(function (entry) {
              html += logEntryHtml(entry, filter);
            });
          body.innerHTML = html;
          refreshIcons();
          if (atTop || !silent) {
            body.scrollTop = 0;
          }
        })
        .catch(function (e) {
          if (currentRoute !== 'logs') return;
          body.innerHTML =
            '<p class="log-empty" style="color:var(--danger)">' + esc(e.message || 'Ошибка загрузки') + '</p>';
        })
        .finally(function () {
          loading = false;
        });
    }

    var logBody = qs('#log_body', main);
    if (logBody) bindLogViewer(logBody);

    function scheduleLogsRefresh() {
      clearLogsTimer();
      var auto = qs('#log_auto', main);
      if (!auto || !auto.checked) return;
      logsRefreshTimer = window.setInterval(function () {
        if (currentRoute === 'logs' && !document.hidden) {
          run(true);
          loadChainTransferPanel(main);
          loadUserIncidents(main);
        }
      }, 5000);
    }

    function loadDbStats() {
      getJson('/db-stats')
        .then(function (d) {
          var posts = qs('#dbs_posts', main);
          var pending = qs('#dbs_pending', main);
          var channels = qs('#dbs_channels', main);
          var comments = qs('#dbs_comments', main);
          var retry = qs('#dbs_retry', main);
          var autoRecovery = qs('#dbs_auto_recovery', main);
          if (posts) posts.querySelector('strong').textContent = String(d.posts ?? '?');
          if (pending) {
            var n = d.pending_buttons ?? 0;
            pending.querySelector('strong').textContent = String(n);
            pending.style.color = n > 0 ? 'var(--warning,#e07b00)' : '';
          }
          if (channels) channels.querySelector('strong').textContent = String(d.channels ?? '?');
          if (comments) comments.querySelector('strong').textContent = String(d.comments ?? '?');
          if (retry) {
            var nr = d.retry_queue ?? 0;
            retry.querySelector('strong').textContent = String(nr);
            retry.style.color = nr > 0 ? 'var(--warning,#e07b00)' : '';
          }
          if (autoRecovery) {
            var ar = d.auto_recovery || {};
            var todayRecovered = typeof ar.today_recovered === 'number' ? ar.today_recovered : 0;
            var todayFailed = typeof ar.today_failed === 'number' ? ar.today_failed : 0;
            var totalRecovered = typeof ar.total_recovered === 'number' ? ar.total_recovered : 0;
            var totalFailed = typeof ar.total_failed === 'number' ? ar.total_failed : 0;
            autoRecovery.querySelector('strong').textContent =
              String(todayRecovered) + ' / ' + String(todayFailed);
            autoRecovery.title =
              'Сегодня: восстановлено ' +
              todayRecovered +
              ', не удалось ' +
              todayFailed +
              '. Всего: восстановлено ' +
              totalRecovered +
              ', не удалось ' +
              totalFailed;
            autoRecovery.style.color = todayFailed > 0 ? 'var(--warning,#e07b00)' : '';
          }
        })
        .catch(function () {});
    }

    var dbsRefreshBtn = qs('#dbs_refresh', main);
    if (dbsRefreshBtn) dbsRefreshBtn.addEventListener('click', function () {
      loadDbStats();
      loadChainTransferPanel(main);
      loadUserIncidents(main);
    });
    var incidentPanel = qs('#user_incidents_panel', main);
    if (incidentPanel) {
      incidentPanel.addEventListener('click', function (ev) {
        var target = ev.target;
        var el = target && target.nodeType === 1 ? target : target && target.parentElement;
        if (!el || !el.closest) return;
        var btn = el.closest('[data-incident-ack]');
        if (!btn) return;
        var id = btn.getAttribute('data-incident-ack');
        if (!id) return;
        btn.disabled = true;
        postJson('/logs/incidents/' + encodeURIComponent(id) + '/ack', {})
          .then(function () {
            loadUserIncidents(main);
          })
          .catch(function () {
            btn.disabled = false;
          });
      });
    }
    loadDbStats();
    loadChainTransferPanel(main);
    loadUserIncidents(main);

    qsa('.log-quick-filter', main).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var filterVal = btn.getAttribute('data-filter') || '';
        var levelVal = btn.getAttribute('data-level') || '';
        var filterEl2 = qs('#log_filter', main);
        var levelEl = qs('#log_level', main);
        if (filterEl2) filterEl2.value = filterVal;
        if (levelEl) levelEl.value = levelVal;
        run(false);
      });
    });

    var clearFilterBtn = qs('#log_clear_filter', main);
    if (clearFilterBtn) {
      clearFilterBtn.addEventListener('click', function () {
        var filterEl2 = qs('#log_filter', main);
        var levelEl = qs('#log_level', main);
        if (filterEl2) filterEl2.value = '';
        if (levelEl) levelEl.value = '';
        run(false);
      });
    }

    qs('#log_run', main).addEventListener('click', function () {
      run(false);
      loadChainTransferPanel(main);
    });
    bindLogAiAnalysis(main, 'logs');
    var autoEl = qs('#log_auto', main);
    if (autoEl) {
      autoEl.addEventListener('change', scheduleLogsRefresh);
    }
    var filterEl = qs('#log_filter', main);
    if (filterEl) {
      filterEl.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') run(false);
      });
    }
    run(false);
    scheduleLogsRefresh();
    refreshIcons();
  }

  function renderBackup() {
    var main = qs('#mainContent');
    if (!main) return;
    main.innerHTML = skeletonPage(3);
    getJson('/backup')
      .then(function (data) {
        if (currentRoute !== 'backup') return;
        paintBackupPage(main, data || {});
      })
      .catch(function (e) {
        main.innerHTML = '<p class="muted">Не удалось загрузить раздел: ' + esc(e.message || 'ошибка') + '</p>';
      });
  }

  function paintBackupPage(main, data) {
    var source = data.source || {};
    var items = Array.isArray(data.items) ? data.items : [];
    var creating = !!data.creating;
    var dbs = Array.isArray(source.databases) ? source.databases : [];
    var html = '';

    html += '<div class="backup-layout">';
    html += '<div class="panel backup-create-panel">';
    html += sectionHead(
      'Полный архив проекта',
      'Снимок баз данных, всех настроек, токенов и медиа. Скачайте файл и храните его отдельно от сервера.',
    );
    html +=
      '<div class="as-hint-box backup-secret-hint"><i data-lucide="shield-alert"></i><div><strong>В архиве есть секреты</strong><p>Токены ботов, пароль админки и сессия Telegram. Не отправляйте файл в открытый чат и не кладите в публичный репозиторий.</p></div></div>';

    html += '<ul class="backup-include-list">';
    html +=
      '<li><i data-lucide="database"></i><div><strong>Базы SQLite</strong><span>' +
      esc(
        dbs
          .map(function (d) {
            return d.name + (d.exists ? ' (' + formatBytes(d.size_bytes) + ')' : ' — нет файла');
          })
          .join(', ') || 'bot.db, posts.db, antispam.db',
      ) +
      '</span></div></li>';
    html +=
      '<li><i data-lucide="sliders"></i><div><strong>Настройки и цепочки</strong><span>JSON-конфиги админки, интеграций, антиспама, MTProto — файлов: ' +
      esc(String(source.json_files != null ? source.json_files : '—')) +
      '</span></div></li>';
    html +=
      '<li><i data-lucide="key-round"></i><div><strong>Переменные окружения</strong><span>' +
      (source.env_file ? 'Файл .env будет включён. ' : '') +
      'Даже в Docker снимок текущих токенов попадёт в env/settings.env.</span></div></li>';
    html +=
      '<li><i data-lucide="image"></i><div><strong>Медиа и загрузки</strong><span>Автопостинг: ' +
      esc(String(source.media_files || 0)) +
      ' файл(ов)' +
      (source.uploads ? ', плюс загрузки Mini App' : '') +
      '</span></div></li>';
    html += '</ul>';
    html +=
      '<p class="muted text-sm backup-skip-note">Журналы runtime.log не входят в архив — для восстановления бота они не нужны.</p>';
    html +=
      '<button type="button" class="btn btn-primary" id="backupCreateBtn"' +
      (creating ? ' disabled' : '') +
      '><i data-lucide="download"></i> ' +
      (creating ? 'Создаём архив…' : 'Создать резервную копию') +
      '</button>';
    html += '</div>';

    html += '<div class="panel">';
    html += sectionHead(
      'Скачать копии',
      items.length
        ? 'Хранится на сервере: ' + items.length + ', всего ' + formatBytes(data.total_size_bytes || 0)
        : 'Пока нет ни одной копии — создайте первую.',
    );
    if (!items.length) {
      html += emptyState(
        'hard-drive',
        'Копий ещё нет',
        'Нажмите «Создать резервную копию», затем скачайте архив на свой компьютер.',
      );
    } else {
      html += '<div class="table-wrap"><table class="backup-table"><thead><tr>';
      html += '<th>Создана</th><th>Размер</th><th>Состав</th><th></th>';
      html += '</tr></thead><tbody>';
      items.forEach(function (it) {
        var bits = [];
        if (it.databases) {
          if (it.databases.bot) bits.push('bot.db');
          if (it.databases.posts) bits.push('posts.db');
          if (it.databases.antispam) bits.push('antispam.db');
        }
        if (it.includes_env_file || it.includes_runtime_env) bits.push('env');
        if (it.includes_uploads) bits.push('uploads');
        html += '<tr data-backup-id="' + esc(it.id) + '">';
        html += '<td>' + esc(fmtDateTime(it.created_at)) + '</td>';
        html += '<td class="mono">' + esc(formatBytes(it.size_bytes)) + '</td>';
        html += '<td class="muted text-sm">' + esc(bits.join(' · ') || 'архив') + '</td>';
        html += '<td class="backup-row-actions">';
        html +=
          '<a class="btn btn-primary btn-sm" href="' +
          esc(apiPath('/backup/download/' + it.id)) +
          '" download="' +
          esc(it.filename || '') +
          '"><i data-lucide="download"></i> Скачать</a>';
        html +=
          '<button type="button" class="btn btn-ghost btn-sm backup-delete-btn" data-id="' +
          esc(it.id) +
          '"><i data-lucide="trash-2"></i></button>';
        html += '</td></tr>';
      });
      html += '</tbody></table></div>';
    }
    html += '</div></div>';

    main.innerHTML = html;
    refreshIcons();

    var createBtn = qs('#backupCreateBtn', main);
    if (createBtn) {
      createBtn.addEventListener('click', function () {
        createBtn.disabled = true;
        createBtn.innerHTML = '<i data-lucide="loader-circle"></i> Создаём архив…';
        refreshIcons();
        postJson('/backup', {})
          .then(function (rec) {
            showToast('Архив готов — можно скачать', 'success');
            renderBackup();
            if (rec && rec.id) {
              var a = document.createElement('a');
              a.href = apiPath('/backup/download/' + rec.id);
              a.setAttribute('download', rec.filename || '');
              a.style.display = 'none';
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
            }
          })
          .catch(function (e) {
            showToast(e.message || 'Не удалось создать копию', 'error');
            renderBackup();
          });
      });
    }

    qsa('.backup-delete-btn', main).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-id') || '';
        if (!id) return;
        showConfirm(
          'Удалить копию?',
          'Файл будет удалён с сервера. Скачанные ранее архивы на вашем компьютере не затронуты.',
          function () {
            deleteReq('/backup/' + encodeURIComponent(id))
              .then(function () {
                showToast('Копия удалена', 'success');
                renderBackup();
              })
              .catch(function (e) {
                showToast(e.message || 'Не удалось удалить', 'error');
              });
          },
        );
      });
    });
  }

  function proxyQualityBadge(probe) {
    if (!probe) {
      return '<span class="tg-proxy-badge">Не проверялась</span>';
    }
    if (probe.quality === 'good') {
      return '<span class="tg-proxy-badge is-good">Хорошая</span>';
    }
    if (probe.quality === 'poor') {
      return '<span class="tg-proxy-badge is-poor">Плохая</span>';
    }
    return '<span class="tg-proxy-badge is-down">Нет связи</span>';
  }

  function proxyLatencyLabel(probe) {
    if (!probe || probe.latency_ms == null || !Number.isFinite(Number(probe.latency_ms))) {
      return '';
    }
    return '<span class="tg-proxy-ms">' + esc(String(Math.round(probe.latency_ms))) + ' мс</span>';
  }

  function proxyKindLabel(kind) {
    if (kind === 'vless') return 'VLESS';
    if (kind === 'hysteria2') return 'Hysteria2';
    if (kind === 'socks5') return 'SOCKS5';
    if (kind === 'http') return 'HTTP';
    return kind || '—';
  }

  function proxyRoleLabel(item, data) {
    if (item.role === 'active' && data.enabled) return 'Сейчас работает';
    if (item.role === 'standby') return item.rank === 1 ? 'Лучший запасной' : 'Резерв';
    if (item.role === 'down') return 'Нет связи';
    if (item.role === 'unknown') return 'Ещё не проверен';
    return '';
  }

  function proxyAnalysisBadge(analysis) {
    var status = analysis && analysis.status;
    if (status === 'ok') return '<span class="tg-proxy-badge is-good">Стабильно</span>';
    if (status === 'degraded') return '<span class="tg-proxy-badge is-poor">Слабая связь</span>';
    if (status === 'down') return '<span class="tg-proxy-badge is-down">Нет рабочих ключей</span>';
    if (status === 'scanning') return '<span class="tg-proxy-badge">Идёт анализ</span>';
    return '<span class="tg-proxy-badge">Ожидание</span>';
  }

  function renderTelegramProxyPanel(data) {
    var d = data || {};
    var runtime = d.runtime || {};
    var proxies = Array.isArray(d.proxies) ? d.proxies : [];
    var analysis = d.analysis || {};
    var html = '<div class="panel tg-proxy-panel" id="tgProxyPanel">';
    html += sectionHead(
      'Прокси Telegram',
      'Можно сохранить несколько ключей Hysteria2, VLESS, SOCKS5 и HTTP. Система сама выбирает лучший, следит за сетью и переключается, если ключ перестал работать.',
    );

    html += '<div class="tg-proxy-analysis tg-proxy-analysis-' + esc(analysis.status || 'idle') + '">';
    html += '<div class="tg-proxy-analysis-top">';
    html += '<div class="tg-proxy-status-kicker">Мини-анализ сети</div>';
    html += proxyAnalysisBadge(analysis);
    html += '</div>';
    html += '<div class="tg-proxy-analysis-summary">' + esc(analysis.summary || 'Анализ ещё не запускался.') + '</div>';
    if (Array.isArray(analysis.details) && analysis.details.length) {
      html += '<ul class="tg-proxy-analysis-details">';
      analysis.details.forEach(function (line) {
        html += '<li>' + esc(line) + '</li>';
      });
      html += '</ul>';
    }
    html += '</div>';

    html += '<div class="tg-proxy-status-row">';
    html +=
      '<div class="tg-proxy-status-card"><div class="tg-proxy-status-kicker">Напрямую</div>' +
      proxyQualityBadge(d.direct_probe) +
      proxyLatencyLabel(d.direct_probe) +
      '</div>';
    var active = null;
    for (var i = 0; i < proxies.length; i++) {
      if (proxies[i].active) active = proxies[i];
    }
    html += '<div class="tg-proxy-status-card">';
    html += '<div class="tg-proxy-status-kicker">' + (d.auto_select ? 'Автовыбор' : 'Закреплённый ключ') + '</div>';
    if (!d.enabled) {
      html += '<span class="tg-proxy-badge">Выключен</span>';
    } else if (active) {
      html +=
        '<div class="tg-proxy-active-name">' +
        esc(active.name || active.host) +
        ' · ' +
        esc(proxyKindLabel(active.kind)) +
        '</div>';
      html += proxyQualityBadge(active.last_probe) + proxyLatencyLabel(active.last_probe);
      if (d.auto_select && analysis.status === 'ok') {
        html += '<span class="tg-proxy-ms">система держит лучший рабочий ключ</span>';
      } else if (d.auto_select && analysis.status === 'down') {
        html += '<span class="tg-proxy-ms">ищу рабочий ключ среди сохранённых</span>';
      } else if (d.auto_select && analysis.status === 'degraded') {
        html += '<span class="tg-proxy-ms">проверяю запасные ключи</span>';
      }
    } else {
      html += '<span class="tg-proxy-badge">Не выбран</span>';
    }
    html += '</div>';
    var tunnelNeedsCore = runtime.mode === 'vless' || runtime.mode === 'hysteria2' || runtime.tunnel_running;
    var tunnelBadge;
    if (runtime.tunnel_running) {
      var engineName = runtime.tunnel_engine === 'hysteria' ? 'hysteria' : 'xray';
      tunnelBadge = '<span class="tg-proxy-badge is-good">' + esc(engineName) + ' работает</span>';
    } else if (runtime.mode === 'hysteria2') {
      tunnelBadge = runtime.hysteria_available
        ? '<span class="tg-proxy-badge">hysteria установлен</span>'
        : runtime.xray_available
          ? '<span class="tg-proxy-badge">xray установлен</span>'
          : '<span class="tg-proxy-badge is-poor">hysteria/xray не найден</span>';
    } else if (runtime.xray_available) {
      tunnelBadge = '<span class="tg-proxy-badge">xray установлен</span>';
    } else if (tunnelNeedsCore || runtime.mode === 'vless') {
      tunnelBadge = '<span class="tg-proxy-badge is-poor">xray не найден</span>';
    } else {
      tunnelBadge = '<span class="tg-proxy-badge">не нужен</span>';
    }
    html +=
      '<div class="tg-proxy-status-card"><div class="tg-proxy-status-kicker">Туннель</div>' +
      tunnelBadge +
      (runtime.applied ? '<span class="tg-proxy-ms">трафик через прокси</span>' : '') +
      '</div>';
    html += '</div>';

    if (runtime.warning) {
      html += '<p class="tg-proxy-warn">' + esc(runtime.warning) + '</p>';
    }

    html += toggleRow(
      'tg_proxy_enabled',
      'Использовать прокси',
      'Запросы к Telegram пойдут через выбранные ключи',
      !!d.enabled,
    );
    html += toggleRow(
      'tg_proxy_auto',
      'Автовыбор лучшего ключа',
      'Если ключ упал или появился более быстрый, система переключится сама',
      d.auto_select !== false,
    );

    html += '<div class="tg-proxy-toolbar">';
    html +=
      '<button type="button" class="btn btn-ghost btn-sm" id="tgProxyProbeAll"><i data-lucide="activity"></i> Проверить связь и выбрать лучший</button>';
    html += '</div>';

    if (proxies.length === 0) {
      html +=
        '<p class="muted text-sm">Пока нет сохранённых соединений. Вставьте ключи Hysteria2, VLESS или SOCKS5 ниже.</p>';
    } else {
      html += '<div class="tg-proxy-list">';
      proxies.forEach(function (item) {
        html += '<div class="tg-proxy-card' + (item.active && d.enabled ? ' is-active' : '') + '" data-proxy-id="' + esc(item.id) + '">';
        html += '<div class="tg-proxy-card-top">';
        html += '<div>';
        html += '<div class="tg-proxy-card-name">' + esc(item.name || item.host);
        if (item.rank) html += ' <span class="tg-proxy-rank">#' + esc(String(item.rank)) + '</span>';
        html += '</div>';
        html +=
          '<div class="tg-proxy-card-meta">' +
          esc(proxyKindLabel(item.kind)) +
          ' · ' +
          esc(item.host + ':' + item.port);
        if (item.security) html += ' · ' + esc(item.security);
        if (item.network && item.network !== 'tcp') html += '/' + esc(item.network);
        var role = proxyRoleLabel(item, d);
        if (role) html += ' · ' + esc(role);
        html += '</div>';
        html += '<div class="tg-proxy-card-uri mono">' + esc(item.uri_preview || '') + '</div>';
        html += '</div>';
        html += '<div class="tg-proxy-card-quality">' + proxyQualityBadge(item.last_probe) + proxyLatencyLabel(item.last_probe);
        if (item.last_probe && item.last_probe.error) {
          html += '<div class="tg-proxy-err">' + esc(item.last_probe.error) + '</div>';
        }
        html += '</div></div>';
        html += '<div class="tg-proxy-card-actions">';
        if (!item.active) {
          html +=
            '<button type="button" class="btn btn-primary btn-sm" data-proxy-act="activate"><i data-lucide="check"></i> ' +
            (d.auto_select ? 'Закрепить этот ключ' : 'Сделать активным') +
            '</button>';
        } else {
          html +=
            '<span class="tg-proxy-active-pill">' +
            (d.auto_select && d.enabled ? 'Автовыбор' : 'Активен') +
            '</span>';
        }
        html +=
          '<button type="button" class="btn btn-ghost btn-sm" data-proxy-act="probe"><i data-lucide="activity"></i> Проверить</button>';
        html +=
          '<button type="button" class="btn btn-ghost btn-sm" data-proxy-act="delete"><i data-lucide="trash-2"></i> Удалить</button>';
        html += '</div></div>';
      });
      html += '</div>';
    }

    html += '<div class="tg-proxy-forms">';
    html += '<div class="form-group"><label>Заменить все ключи Hysteria2, VLESS и прокси</label>';
    html +=
      '<textarea class="textarea mono" id="tgProxyBulk" rows="5" placeholder="hysteria2://password@host:443?insecure=1&sni=example.com#NL-1&#10;hy2://…&#10;vless://uuid@host:443?security=reality&pbk=…#VLESS-1&#10;socks5://user:pass@127.0.0.1:1080"></textarea>';
    html +=
      '<p class="muted text-sm" style="margin-top:0.35rem">По одной ссылке на строку. Старый список будет заменён целиком.</p></div>';
    html +=
      '<button type="button" class="btn btn-primary" id="tgProxyReplace"><i data-lucide="refresh-cw"></i> Заменить все ключи</button>';

    html += '<div class="tg-proxy-add">';
    html += '<div class="form-group"><label>Добавить одно соединение</label>';
    html +=
      '<input class="input" id="tgProxyAddName" placeholder="Название (необязательно)"/>';
    html +=
      '<textarea class="textarea mono" id="tgProxyAddUri" rows="2" placeholder="hysteria2://… или hy2://… или vless://… или socks5://host:1080" style="margin-top:8px"></textarea></div>';
    html +=
      '<button type="button" class="btn btn-ghost" id="tgProxyAdd"><i data-lucide="plus"></i> Добавить</button>';
    html += '</div></div>';

    html += '</div>';
    return html;
  }

  var tgProxyRefreshTimer = null;

  function scheduleTelegramProxyRefresh(main, data) {
    if (tgProxyRefreshTimer) {
      clearTimeout(tgProxyRefreshTimer);
      tgProxyRefreshTimer = null;
    }
    var scanning = data && data.analysis && data.analysis.status === 'scanning';
    if (!scanning) {
      var badge = qs('.tg-proxy-analysis .tg-proxy-badge', main);
      scanning = !!(badge && badge.textContent === 'Идёт анализ');
    }
    if (!scanning) return;
    tgProxyRefreshTimer = setTimeout(function () {
      tgProxyRefreshTimer = null;
      if (currentRoute !== 'settings') return;
      reloadTelegramProxyPanel(main).catch(function () {
        scheduleTelegramProxyRefresh(main, { analysis: { status: 'scanning' } });
      });
    }, 2500);
  }

  function applyTelegramProxyPanel(main, data) {
    var panel = qs('#tgProxyPanel', main);
    if (!panel) return;
    var tmp = document.createElement('div');
    tmp.innerHTML = renderTelegramProxyPanel(data);
    var next = tmp.firstElementChild;
    if (!next) return;
    panel.replaceWith(next);
    bindTelegramProxyPanel(main);
    refreshIcons();
    scheduleTelegramProxyRefresh(main, data);
  }

  function reloadTelegramProxyPanel(main) {
    return getJson('/telegram-proxy').then(function (data) {
      applyTelegramProxyPanel(main, data);
      return data;
    });
  }

  function bindTelegramProxyPanel(main) {
    var panel = qs('#tgProxyPanel', main);
    if (!panel) return;
    bindToggleRows(panel, function (key, on) {
      if (key !== 'tg_proxy_enabled' && key !== 'tg_proxy_auto') return;
      var payload = key === 'tg_proxy_auto' ? { auto_select: on } : { enabled: on };
      postJson('/telegram-proxy', payload)
        .then(function (data) {
          applyTelegramProxyPanel(main, data);
          if (key === 'tg_proxy_auto') {
            showToast(on ? 'Автовыбор включён, система выберет лучший ключ' : 'Автовыбор выключен, ключ закреплён', 'success');
            return;
          }
          showToast(on ? 'Прокси включён' : 'Прокси выключен, Telegram напрямую', 'success');
        })
        .catch(function (e) {
          showToast(e.message || 'Не удалось сохранить', 'error');
          reloadTelegramProxyPanel(main);
        });
    });

    var probeAll = qs('#tgProxyProbeAll', panel);
    if (probeAll) {
      probeAll.addEventListener('click', function () {
        probeAll.disabled = true;
        postJson('/telegram-proxy/probe', {})
          .then(function (data) {
            applyTelegramProxyPanel(main, data);
            showToast(
              data && data.auto_select ? 'Проверка завершена, выбран лучший ключ' : 'Проверка связи завершена',
              'success',
            );
          })
          .catch(function (e) {
            showToast(e.message || 'Не удалось проверить', 'error');
          })
          .finally(function () {
            var btn = qs('#tgProxyProbeAll', main);
            if (btn) btn.disabled = false;
          });
      });
    }

    var replaceBtn = qs('#tgProxyReplace', panel);
    if (replaceBtn) {
      replaceBtn.addEventListener('click', function () {
        var text = (qs('#tgProxyBulk', panel).value || '').trim();
        if (!text) {
          showToast('Вставьте хотя бы одну ссылку', 'error');
          return;
        }
        showConfirm(
          'Заменить все ключи?',
          'Текущий список Hysteria2, VLESS и прокси будет полностью заменён вставленными ссылками.',
          function () {
            replaceBtn.disabled = true;
            postJson('/telegram-proxy/replace', { text: text })
              .then(function (data) {
                applyTelegramProxyPanel(main, data);
                showToast('Ключи обновлены, система выбрала лучший', 'success');
              })
              .catch(function (e) {
                showToast(e.message || 'Не удалось заменить ключи', 'error');
              })
              .finally(function () {
                var btn = qs('#tgProxyReplace', main);
                if (btn) btn.disabled = false;
              });
          },
        );
      });
    }

    var addBtn = qs('#tgProxyAdd', panel);
    if (addBtn) {
      addBtn.addEventListener('click', function () {
        var uri = (qs('#tgProxyAddUri', panel).value || '').trim();
        var name = (qs('#tgProxyAddName', panel).value || '').trim();
        if (!uri) {
          showToast('Вставьте ссылку hysteria2://, hy2://, vless://, socks5:// или http://', 'error');
          return;
        }
        addBtn.disabled = true;
        postJson('/telegram-proxy/items', { uri: uri, name: name })
          .then(function (data) {
            applyTelegramProxyPanel(main, data);
            showToast('Соединение добавлено', 'success');
          })
          .catch(function (e) {
            showToast(e.message || 'Не удалось добавить', 'error');
          })
          .finally(function () {
            var btn = qs('#tgProxyAdd', main);
            if (btn) btn.disabled = false;
          });
      });
    }

    qsa('[data-proxy-act]', panel).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var card = btn.closest('.tg-proxy-card');
        var id = card ? card.getAttribute('data-proxy-id') : '';
        var act = btn.getAttribute('data-proxy-act');
        if (!id || !act) return;
        if (act === 'delete') {
          showConfirm('Удалить прокси?', 'Соединение будет убрано из списка. Если автовыбор включён, система подхватит лучший оставшийся ключ.', function () {
            deleteReq('/telegram-proxy/items/' + encodeURIComponent(id))
              .then(function (data) {
                applyTelegramProxyPanel(main, data);
                showToast('Удалено', 'success');
              })
              .catch(function (e) {
                showToast(e.message || 'Не удалось удалить', 'error');
              });
          });
          return;
        }
        btn.disabled = true;
        var req =
          act === 'activate'
            ? postJson('/telegram-proxy/items/' + encodeURIComponent(id) + '/activate', {})
            : postJson('/telegram-proxy/items/' + encodeURIComponent(id) + '/probe', {});
        req
          .then(function (data) {
            applyTelegramProxyPanel(main, data);
            showToast(act === 'activate' ? 'Ключ закреплён, автовыбор выключен' : 'Проверка готова', 'success');
          })
          .catch(function (e) {
            showToast(e.message || 'Ошибка', 'error');
          })
          .finally(function () {
            btn.disabled = false;
          });
      });
    });
  }

  function renderSettings() {
    var main = qs('#mainContent');
    if (!main) return;
    main.innerHTML = skeletonPage();
    Promise.all([
      getJson('/settings'),
      getJson('/telegram-proxy').catch(function () {
        return null;
      }),
    ])
      .then(function (pair) {
        var s = pair[0];
        var proxy = pair[1];
        if (currentRoute !== 'settings') return;
        var logAi = (s && s.log_ai) || {};
        if (!logAi.presets) {
          return getJson('/logs/ai-config')
            .catch(function () {
              return logAi;
            })
            .then(function (aiCfg) {
              if (currentRoute !== 'settings') return;
              paintSettingsPage(main, s, aiCfg && aiCfg.presets ? aiCfg : logAi, proxy);
            });
        }
        paintSettingsPage(main, s, logAi, proxy);
      })
      .catch(function () {
        main.innerHTML = '<p class="muted">Ошибка загрузки</p>';
      });
  }

  function sqliteUtc(value) {
    return value ? String(value).replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(value) ? '' : 'Z') : value;
  }

  function passkeyItemHtml(pk, localId) {
    var used = pk.last_used_at ? 'вход ' + formatRelativeTime(sqliteUtc(pk.last_used_at)) : 'ещё не использовался';
    return (
      '<div class="passkey-item" data-passkey-id="' + esc(pk.id) + '">' +
      '<span class="passkey-item-icon"><i data-lucide="fingerprint"></i></span>' +
      '<div class="passkey-item-body">' +
      '<div class="passkey-item-name">' + esc(pk.name) +
      (pk.id === localId ? ' <span class="badge badge-active">Это устройство</span>' : '') +
      '</div>' +
      '<div class="passkey-item-meta">Добавлен ' + esc(fmtDate(sqliteUtc(pk.created_at))) + ' · ' + esc(used) + '</div>' +
      '</div>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-passkey-remove title="Отключить ключ"><i data-lucide="trash-2"></i></button>' +
      '</div>'
    );
  }

  function loadPasskeyPanel(host) {
    var PK = window.CBPasskey;
    if (!host || !PK) return;
    var device = PK.device();
    host.innerHTML = sectionHead('Вход без пароля', 'Touch ID, Face ID, Windows Hello') + '<p class="muted">Загрузка…</p>';
    Promise.all([PK.list(), PK.platformAvailable()])
      .then(function (res) {
        if (!document.body.contains(host)) return;
        var keys = res[0];
        var platform = res[1];
        var localId = PK.localId();
        var html = sectionHead('Вход без пароля', 'Touch ID, Face ID, Windows Hello');
        if (keys.length) {
          html += '<div class="passkey-list">' + keys.map(function (k) { return passkeyItemHtml(k, localId); }).join('') + '</div>';
        } else {
          html +=
            '<p class="passkey-empty">Подключите ' + esc(device.method) +
            ', чтобы входить в панель одним касанием. Пароль продолжит работать.</p>';
        }
        if (!PK.supported()) {
          html += '<p class="muted" style="font-size:0.8rem">Откройте панель по HTTPS в современном браузере, чтобы подключить ключ.</p>';
        } else if (!platform) {
          html += '<p class="muted" style="font-size:0.8rem">На этом устройстве нет Touch ID или другого встроенного способа подтверждения.</p>';
        } else if (!keys.some(function (k) { return k.id === localId; })) {
          html +=
            '<button type="button" class="btn btn-primary" id="passkeyAdd"><i data-lucide="fingerprint"></i> Подключить ' +
            esc(device.method) + ' на этом ' + (device.os === 'Устройство' ? 'устройстве' : esc(device.os)) + '</button>';
        }
        host.innerHTML = html;
        refreshIcons();
        var add = qs('#passkeyAdd', host);
        if (add) {
          add.addEventListener('click', function () {
            add.disabled = true;
            PK.register()
              .then(function () {
                showToast(device.method + ' подключён — теперь можно входить без пароля', 'success');
                loadPasskeyPanel(host);
              })
              .catch(function (err) {
                add.disabled = false;
                if (err.duplicate) {
                  showToast('Ключ этого устройства уже подключён', 'info');
                  return;
                }
                if (!err.cancelled) showToast(err.message || 'Не удалось подключить', 'error');
              });
          });
        }
        qsa('[data-passkey-remove]', host).forEach(function (btn) {
          btn.addEventListener('click', function () {
            var item = btn.closest('[data-passkey-id]');
            var id = item.getAttribute('data-passkey-id');
            showConfirm('Отключить ключ?', 'Вход с этого устройства без пароля перестанет работать. Ключ также можно удалить в «Пароли» на устройстве.', function () {
              PK.remove(id)
                .then(function () {
                  showToast('Ключ отключён', 'success');
                  loadPasskeyPanel(host);
                })
                .catch(function (err) {
                  showToast(err.message || 'Ошибка', 'error');
                });
            });
          });
        });
      })
      .catch(function () {
        if (document.body.contains(host)) host.innerHTML = sectionHead('Вход без пароля', '') + '<p class="muted">Не удалось загрузить ключи</p>';
      });
  }

  function paintSettingsPage(main, s, logAi, proxy) {
        var sec = s.poll_interval_sec != null ? s.poll_interval_sec : 30;
        var html = renderTelegramProxyPanel(proxy);
        html += '<div class="two-col">';

        html += '<div>';
        html += '<div class="panel" style="margin-bottom:0.75rem">';
        html += sectionHead('Основные', 'Параметры работы бота');
        html += '<div class="form-group"><label>Интервал опроса каналов (сек)</label>';
        html +=
          '<input class="input" id="set_poll" type="number" step="1" min="1" value="' +
          esc(String(sec)) +
          '"/></div>';
        html += '<div class="form-group"><label>Никнейм бота</label>';
        html +=
          '<input class="input" value="' +
          esc(s.bot_nickname || '—') +
          '" readonly style="color:var(--text-muted);cursor:default"/></div>';
        html += '<button type="button" class="btn btn-primary" id="set_save_poll"><i data-lucide="save"></i> Сохранить</button>';
        html += '</div>';

        html += renderAiOperatorPanel(logAi);

        html += '<div class="panel" style="margin-top:0.75rem">';
        html += sectionHead('Уведомления', 'Когда получать оповещения');
        html += toggleRow('notify_errors', 'Уведомлять об ошибках', 'Критические сбои в работе бота', true);
        html += toggleRow('notify_antispam', 'Блокировки антиспама', 'При срабатывании фильтров', false);
        html += toggleRow('notify_subscribers', 'Новые подписчики', 'Каждый новый пользователь', false);
        html += '</div>';
        html += '</div>';

        html += '<div>';
        html += '<div class="panel" id="passkeyPanel" style="margin-bottom:0.75rem"></div>';
        html += '<div class="panel panel-danger" style="border-color:rgba(239,68,68,0.3)">';
        html += '<div class="content-block-head"><div><h3 style="color:var(--danger)"><i data-lucide="alert-triangle" style="width:14px;height:14px;vertical-align:-2px;margin-right:4px"></i>Опасная зона</h3>';
        html += '<p class="block-desc">Необратимые операции — только при необходимости</p></div></div>';

        html += '<div class="danger-zone-item">';
        html += '<div class="danger-zone-item-title">Сбросить посты и комментарии</div>';
        html += '<div class="danger-zone-item-desc">Удалятся все посты и комментарии из локальной базы.</div>';
        html += '<button type="button" class="btn btn-danger btn-sm" id="set_reset_posts"><i data-lucide="trash-2"></i> Сбросить посты</button>';
        html += '</div>';

        html += '<div class="danger-zone-item">';
        html += '<div class="danger-zone-item-title">Сбросить подписчиков</div>';
        html += '<div class="danger-zone-item-desc">Список подписчиков бота будет очищен.</div>';
        html += '<button type="button" class="btn btn-danger btn-sm" id="set_reset_subs"><i data-lucide="trash-2"></i> Сбросить подписчиков</button>';
        html += '</div>';
        html += '</div>';

        html += '</div>';
        main.innerHTML = html;
        bindTelegramProxyPanel(main);
        scheduleTelegramProxyRefresh(main, proxy);
        bindToggleRows(main, null);
        bindAiOperatorPanel(main, logAi);
        loadPasskeyPanel(qs('#passkeyPanel', main));
        qs('#set_save_poll', main).addEventListener('click', function () {
          var v = Number(qs('#set_poll', main).value);
          postJson('/settings', { poll_interval: v })
            .then(function () {
              showToast('Интервал обновлён', 'success');
            })
            .catch(function (e) {
              showToast(e.message || 'Ошибка', 'error');
            });
        });
        qs('#set_reset_posts', main).addEventListener('click', function () {
          showConfirm('Сбросить посты?', 'Удалятся все посты и комментарии из локальной базы.', function () {
            postJson('/reset', { target: 'posts' })
              .then(function () {
                showToast('Сброшено', 'success');
              })
              .catch(function (e) {
                showToast(e.message || 'Ошибка', 'error');
              });
          });
        });
        qs('#set_reset_subs', main).addEventListener('click', function () {
          showConfirm('Сбросить подписчиков?', 'Список подписчиков бота будет очищен.', function () {
            postJson('/reset', { target: 'subscribers' })
              .then(function () {
                showToast('Сброшено', 'success');
              })
              .catch(function (e) {
                showToast(e.message || 'Ошибка', 'error');
              });
          });
        });
        refreshIcons();
  }

  function renderTopbarForRoute() {
    if (currentRoute === 'dashboard') {
      var periodValue = dashPeriodDays;
      setTopbarActions(
        '<div class="period-tabs">' +
          '<button type="button" class="period-tab' +
          (periodValue === 7 ? ' active' : '') +
          '" data-days="7">7 дн.</button>' +
          '<button type="button" class="period-tab' +
          (periodValue === 30 ? ' active' : '') +
          '" data-days="30">30 дн.</button>' +
          '<button type="button" class="period-tab' +
          (periodValue === 0 ? ' active' : '') +
          '" data-days="0">Всё время</button></div>',
      );
      var tb = qs('#topbarActions');
      if (tb) {
        qsa('.period-tab', tb).forEach(function (b) {
          b.addEventListener('click', function () {
            var picked = Number(b.getAttribute('data-days'));
            if (currentRoute === 'dashboard') {
              dashPeriodDays = picked;
              renderTopbarForRoute();
              renderDashboard(true);
            }
          });
        });
      }
    } else if (currentRoute === 'users') {
      setTopbarActions(
        '<button type="button" class="btn btn-ghost btn-sm" id="usersSyncBtn"><i data-lucide="refresh-cw"></i> Обновить подписчиков каналов</button>',
      );
      var syncBtn = qs('#usersSyncBtn');
      if (syncBtn) {
        syncBtn.addEventListener('click', function () {
          syncBtn.disabled = true;
          postJson('/users/sync-channel-subscribers', {})
            .then(function (data) {
              var synced = Number(data && data.synced_channels ? data.synced_channels : 0);
              var failed = Number(data && data.failed_channels ? data.failed_channels : 0);
              var members = Number(data && data.members_total ? data.members_total : 0);
              showToast(
                'Синхронизация завершена: каналов ' +
                  synced +
                  ', участников ' +
                  members +
                  (failed > 0 ? ', ошибок ' + failed : ''),
                failed > 0 ? 'info' : 'success',
              );
              renderUsers();
            })
            .catch(function (e) {
              showToast(e.message || 'Не удалось синхронизировать подписчиков', 'error');
            })
            .finally(function () {
              syncBtn.disabled = false;
            });
        });
      }
    } else {
      setTopbarActions('');
    }
  }

  function handleRoute() {
    var prev = currentRoute;
    var next = parseHashRoute();
    if (prev === 'channelimport' && next !== 'channelimport') {
      clearChannelImportPoll();
    }
    if (next !== currentRoute) {
      clearDashTimer();
      clearLogsTimer();
    }
    currentRoute = next;
    var rawHash = (location.hash || '').replace(/^#/, '').trim();
    var hashBase = rawHash.split(/[/?]/)[0];
    if (hashBase !== currentRoute) {
      if (window.history && typeof window.history.replaceState === 'function') {
        window.history.replaceState(null, '', '#' + currentRoute);
      } else {
        location.hash = currentRoute;
      }
    }
    beginRouteLoads();
    setPageTitle();
    renderSidebar();
    renderTopbarForRoute();
    if (currentRoute === 'dashboard') {
      scheduleDashRefresh();
      renderDashboard(true);
    } else if (currentRoute === 'channels') {
      renderChannels();
    } else if (currentRoute === 'tgchains') {
      renderTgChains();
    } else if (currentRoute === 'channelimport') {
      renderChannelImport();
    } else if (currentRoute === 'autoposts') {
      renderAutoposts();
    } else if (currentRoute === 'integrations') {
      renderIntegrations();
    } else if (currentRoute === 'antispam') {
      renderAntispam();
    } else if (currentRoute === 'comments') {
      renderComments();
    } else if (currentRoute === 'users') {
      renderUsers();
    } else if (currentRoute === 'logs') {
      renderLogs();
    } else if (currentRoute === 'ailog') {
      renderAiLogPage();
    } else if (currentRoute === 'backup') {
      renderBackup();
    } else if (currentRoute === 'settings') {
      renderSettings();
    }
  }

  function loadBotStatus() {
    getJson('/bot-status', { ignoreRouteAbort: true })
      .then(function (s) {
        var el = qs('#botStatus');
        if (!el) return;
        var dot = qs('.status-dot', el);
        var labelEl = qs('.bot-status-label', el);
        var subEl = qs('.bot-status-sub', el);
        var platforms = s.platforms || {};
        var tg = platforms.telegram || {};
        var vk = platforms.vk || {};
        var ok = s.active !== false;
        if (labelEl) labelEl.textContent = s.label || (ok ? 'MAX бот активен' : 'Неактивен');
        if (subEl) {
          var parts = [];
          if (tg.label) parts.push(tg.label);
          if (typeof tg.chains_active === 'number' && tg.chains_active > 0) {
            parts.push('TG→MAX: ' + tg.chains_active);
          }
          if (vk.label) parts.push(vk.label);
          if (typeof vk.chains_active === 'number' && vk.chains_active > 0) {
            parts.push('MAX→VK: ' + vk.chains_active);
          }
          if (s.mtproto_ready === false) parts.push('MTProto: нет');
          else if (s.mtproto_ready === true) parts.push('MTProto: OK');
          subEl.textContent = parts.join(' · ');
        }
        if (dot) {
          var tgOk = tg.connected !== false;
          dot.style.background = ok && tgOk ? 'var(--success)' : ok ? 'var(--warning)' : 'var(--danger)';
        }
      })
      .catch(function () {
        var el = qs('#botStatus');
        if (!el) return;
        var labelEl = qs('.bot-status-label', el);
        var subEl = qs('.bot-status-sub', el);
        if (labelEl) labelEl.textContent = 'Нет связи с API';
        if (subEl) subEl.textContent = 'Проверьте, что бот запущен';
      });
  }

  var navCountsTimer = null;

  function setNavCount(route, n, tone) {
    var btn = qs('#sidebarNav .nav-item[data-route="' + route + '"]');
    if (!btn) return;
    var badge = qs('.nav-count', btn);
    if (!n) {
      if (badge) badge.remove();
      return;
    }
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'nav-count' + (tone ? ' nav-count--' + tone : '');
      btn.appendChild(badge);
    }
    badge.textContent = n > 999 ? '999+' : String(n);
    btn.setAttribute('title', route === 'comments' ? 'Ждут ответа: ' + n : 'Без прав администратора: ' + n);
  }

  function loadNavCounts() {
    if (document.hidden) return;
    getJson('/nav-counts', { ignoreRouteAbort: true })
      .then(function (c) {
        setNavCount('comments', Number(c.unanswered_comments) || 0, 'warn');
        setNavCount('channels', Number(c.channels_pending) || 0, 'danger');
      })
      .catch(function () {
        /* бейджи — вспомогательные */
      });
  }

  function startNavCounts() {
    loadNavCounts();
    if (navCountsTimer) window.clearInterval(navCountsTimer);
    navCountsTimer = window.setInterval(loadNavCounts, 60000);
  }

  var cmdk = { open: false, items: [], filtered: [], active: 0, users: null, loadingUsers: false };

  function cmdkBaseItems() {
    var items = [];
    NAV.forEach(function (g) {
      g.items.forEach(function (it) {
        items.push({ kind: 'route', id: it.id, icon: it.icon, title: it.label, sub: g.group });
      });
    });
    items.push({ kind: 'action', id: 'comments-pending', icon: 'message-circle-warning', title: 'Комментарии без ответа', sub: 'Быстрое действие' });
    items.push({ kind: 'action', id: 'users-restricted', icon: 'user-x', title: 'Ограниченные пользователи', sub: 'Быстрое действие' });
    (channelsCache || []).forEach(function (c) {
      items.push({ kind: 'channel', id: c.chat_id, icon: 'radio', title: c.title || 'Канал ' + c.chat_id, sub: 'Канал' });
    });
    (cmdk.users || usersCache || []).forEach(function (u) {
      items.push({
        kind: 'user',
        id: u.user_id,
        icon: 'user',
        title: u.name || u.username || 'Пользователь ' + u.user_id,
        sub: 'Пользователь · ID ' + u.user_id,
        extra: String(u.user_id) + ' ' + (u.username || ''),
      });
    });
    return items;
  }

  var LAYOUT_EN = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`";
  var LAYOUT_RU = 'йцукенгшщзхъфывапролджэячсмитьбюё';

  function switchLayout(q) {
    var out = '';
    for (var i = 0; i < q.length; i++) {
      var ch = q.charAt(i);
      var en = LAYOUT_EN.indexOf(ch);
      var ru = LAYOUT_RU.indexOf(ch);
      out += en !== -1 ? LAYOUT_RU.charAt(en) : ru !== -1 ? LAYOUT_EN.charAt(ru) : ch;
    }
    return out;
  }

  function cmdkScore(it, q) {
    var title = it.title.toLowerCase();
    if (title.indexOf(q) === 0) return 0;
    if (title.split(/[^0-9a-zа-яё]+/i).some(function (w) { return w.indexOf(q) === 0; })) return 1;
    if (title.indexOf(q) !== -1) return 2;
    if ((it.sub + ' ' + (it.extra || '')).toLowerCase().indexOf(q) !== -1) return 3;
    return -1;
  }

  function cmdkFilter(q) {
    q = String(q || '').trim().toLowerCase();
    var all = cmdk.items;
    if (!q) {
      cmdk.filtered = all.filter(function (it) { return it.kind === 'route' || it.kind === 'action'; });
    } else {
      var alt = switchLayout(q);
      cmdk.filtered = all
        .map(function (it, i) {
          var score = cmdkScore(it, q);
          if (score < 0 && alt !== q) {
            var altScore = cmdkScore(it, alt);
            if (altScore >= 0) score = altScore + 4;
          }
          return { it: it, score: score, i: i };
        })
        .filter(function (x) { return x.score >= 0; })
        .sort(function (a, b) { return a.score - b.score || a.i - b.i; })
        .slice(0, 40)
        .map(function (x) { return x.it; });
    }
    cmdk.active = 0;
    cmdkRenderList();
  }

  function cmdkRenderList() {
    var list = qs('#cmdkList');
    if (!list) return;
    if (!cmdk.filtered.length) {
      list.innerHTML = '<div class="cmdk-empty">Ничего не найдено</div>';
      return;
    }
    list.innerHTML = cmdk.filtered
      .map(function (it, i) {
        return (
          '<button type="button" class="cmdk-item' + (i === cmdk.active ? ' active' : '') + '" data-idx="' + i + '">' +
          '<i data-lucide="' + esc(it.icon) + '"></i><span class="cmdk-item-title">' + esc(it.title) + '</span>' +
          '<span class="cmdk-item-sub">' + esc(it.sub) + '</span></button>'
        );
      })
      .join('');
    refreshIcons(list);
    var act = qs('.cmdk-item.active', list);
    if (act && act.scrollIntoView) act.scrollIntoView({ block: 'nearest' });
  }

  function cmdkRun(it) {
    closeCmdk();
    if (!it) return;
    if (it.kind === 'route') {
      navigate(it.id);
    } else if (it.kind === 'channel') {
      selectedChannelId = Number(it.id);
      navigate('channels');
    } else if (it.kind === 'user') {
      openUserCard(it.id);
    } else if (it.id === 'comments-pending') {
      openCommentsFor(null, 'pending');
    } else if (it.id === 'users-restricted') {
      usersFilterStatus = 'restricted';
      navigate('users');
    }
    closeSidebarMobile();
  }

  function openCmdk() {
    if (cmdk.open) return;
    cmdk.open = true;
    var root = document.createElement('div');
    root.id = 'cmdkRoot';
    root.className = 'cmdk-backdrop';
    root.innerHTML =
      '<div class="cmdk" role="dialog" aria-modal="true" aria-label="Быстрый переход">' +
      '<div class="cmdk-input-row"><i data-lucide="search"></i><input id="cmdkInput" class="cmdk-input" placeholder="Раздел, канал или пользователь…" autocomplete="off" />' +
      '<kbd>Esc</kbd></div><div id="cmdkList" class="cmdk-list"></div>' +
      '<div class="cmdk-foot"><span><kbd>↑</kbd><kbd>↓</kbd> выбор</span><span><kbd>Enter</kbd> открыть</span></div></div>';
    document.body.appendChild(root);
    refreshIcons(root);
    cmdk.items = cmdkBaseItems();
    var input = qs('#cmdkInput');
    cmdkFilter('');
    input.focus();
    input.addEventListener('input', function () {
      cmdkFilter(input.value);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        var n = cmdk.filtered.length;
        if (!n) return;
        cmdk.active = (cmdk.active + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
        cmdkRenderList();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        cmdkRun(cmdk.filtered[cmdk.active]);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeCmdk();
      }
    });
    root.addEventListener('mousedown', function (e) {
      if (e.target === root) closeCmdk();
    });
    qs('#cmdkList').addEventListener('click', function (e) {
      var b = e.target.closest('.cmdk-item');
      if (b) cmdkRun(cmdk.filtered[Number(b.getAttribute('data-idx'))]);
    });
    if (!channelsCache || !channelsCache.length) {
      getJson('/channels?summary=1', { ignoreRouteAbort: true })
        .then(function (d) {
          channelsCache = d.channels || [];
          channelsCacheLight = true;
          if (!cmdk.open) return;
          cmdk.items = cmdkBaseItems();
          cmdkFilter(input.value);
        })
        .catch(function () {});
    }
    if (!cmdk.users && !(usersCache && usersCache.length) && !cmdk.loadingUsers) {
      cmdk.loadingUsers = true;
      getJson('/users', { ignoreRouteAbort: true })
        .then(function (d) {
          cmdk.users = (d && d.users) || [];
          if (!cmdk.open) return;
          cmdk.items = cmdkBaseItems();
          cmdkFilter(input.value);
        })
        .catch(function () {})
        .then(function () {
          cmdk.loadingUsers = false;
        });
    }
  }

  function closeCmdk() {
    cmdk.open = false;
    var root = qs('#cmdkRoot');
    if (root) root.remove();
  }

  function isTypingTarget(el) {
    if (!el) return false;
    var tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  }

  function bindGlobalShortcuts() {
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K' || e.key === 'л' || e.key === 'Л')) {
        e.preventDefault();
        if (cmdk.open) closeCmdk();
        else openCmdk();
        return;
      }
      if (e.key === '/' && !cmdk.open && !isTypingTarget(document.activeElement) && !qs('#modalRoot .modal')) {
        var search = qs('#com_q') || qs('#usersSearch');
        if (search) {
          e.preventDefault();
          search.focus();
        }
      }
    });
    var trigger = qs('#cmdkOpen');
    if (trigger) trigger.addEventListener('click', openCmdk);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      loadNavCounts();
      if (currentRoute === 'dashboard') renderDashboard(false);
    });
  }

  function boot() {
    function startShell() {
      var app = qs('#app');
      if (app) app.classList.remove('hidden');
      var logout = qs('#logoutBtn');
      if (logout) {
        logout.addEventListener('click', function () {
          postJson('/panel-logout', {})
            .then(function () {
              window.location.href = '/admin/login';
            })
            .catch(function () {
              window.location.href = '/admin/login';
            });
        });
      }
      loadBotStatus();
      startNavCounts();
      bindGlobalShortcuts();
      var sidebarToggle = qs('#sidebarToggle');
      var sidebarOverlay = qs('#sidebarOverlay');
      if (sidebarToggle) {
        sidebarToggle.addEventListener('click', function () {
          var sidebar = qs('#sidebar');
          if (sidebar && sidebar.classList.contains('open')) closeSidebarMobile();
          else openSidebarMobile();
        });
      }
      if (sidebarOverlay) {
        sidebarOverlay.addEventListener('click', closeSidebarMobile);
      }
      var mainEl = qs('#mainContent');
      if (mainEl && mainEl.dataset.channelNavBound !== '1') {
        mainEl.dataset.channelNavBound = '1';
        mainEl.addEventListener('click', function (e) {
          var card = e.target.closest('a.channel-card[data-chat-id]');
          if (!card) return;
          e.preventDefault();
          selectedChannelId = Number(card.getAttribute('data-chat-id'));
          location.hash = 'channels';
        });
      }
      window.addEventListener('hashchange', handleRoute);
      handleRoute();
      refreshIcons();
    }

    startShell();
    getJson('/settings', { ignoreRouteAbort: true }).catch(function () {
      /* handleAuth redirects */
    });
  }

  window.addEventListener('load', function () {
    refreshIcons();
  });

  window.AdminShell = {
    showToast: showToast,
    showConfirm: showConfirm,
    setTopbarActions: setTopbarActions,
    getCurrentRoute: function () {
      return currentRoute;
    },
  };

  boot();
})();
