    window.__apiBase = String(location.origin || '').replace(/\/+$/, '')
    window.__miniappAppJsLoaded = true
    window.__tgScriptPromise = null

    /* Единый набор линейных иконок (стиль Lucide, 24px). Эмодзи в интерфейсе не используем. */
    var MINI_ICONS = {
      send: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
      image: '<rect width="18" height="18" x="3" y="3" rx="4"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
      x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
      reply: '<path d="M9 17 4 12l5-5"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/>',
      lock: '<rect width="18" height="11" x="3" y="11" rx="3"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
      chevronRight: '<path d="m9 18 6-6-6-6"/>',
      chevronLeft: '<path d="m15 18-6-6 6-6"/>',
      message: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
      messages: '<path d="M14 9a2 2 0 0 1-2 2H6l-4 4V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z"/><path d="M18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-1"/>',
      bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
      bellRing: '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M22 8c0-2.3-.8-4.3-2-6"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/><path d="M4 2C2.8 3.7 2 5.7 2 8"/>',
      checkCircle: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
      xCircle: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
      badgeCheck: '<path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"/><path d="m9 12 2 2 4-4"/>',
      check: '<path d="M20 6 9 17l-5-5"/>',
      sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
      moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
      sparkles: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>',
      sliders: '<path d="M21 4h-7"/><path d="M10 4H3"/><path d="M21 12h-9"/><path d="M8 12H3"/><path d="M21 20h-5"/><path d="M12 20H3"/><path d="M14 2v4"/><path d="M8 10v4"/><path d="M16 18v4"/>',
      mail: '<rect width="20" height="16" x="2" y="4" rx="3"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
      clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
      plane: '<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/>',
      arrowLeft: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
      search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
      link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
      plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
      phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
      calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
      shoppingBag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
      copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
      activity: '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.48 12H2"/>',
      shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
      smile: '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><path d="M9 9h.01"/><path d="M15 9h.01"/>',
      keyboard: '<path d="M10 8h.01"/><path d="M12 12h.01"/><path d="M14 8h.01"/><path d="M16 12h.01"/><path d="M18 8h.01"/><path d="M6 8h.01"/><path d="M7 16h10"/><path d="M8 12h.01"/><rect width="20" height="16" x="2" y="4" rx="3"/>',
      backspace: '<path d="M10 5a2 2 0 0 0-1.344.519l-6.328 5.74a1 1 0 0 0 0 1.481l6.328 5.741A2 2 0 0 0 10 19h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z"/><path d="m12 9 6 6"/><path d="m18 9-6 6"/>',
      hand: '<path d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2"/><path d="M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2"/><path d="M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>',
      paw: '<circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="20" cy="16" r="2"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z"/>',
      utensils: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
      trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
      car: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
      lightbulb: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
      heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
      users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'
    }

    function miniIcon(name, cls) {
      return (
        '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
        'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
        (MINI_ICONS[name] || '') +
        '</svg>'
      )
    }

    function hydrateIcons(root) {
      var nodes = (root || document).querySelectorAll('[data-icon]')
      for (var i = 0; i < nodes.length; i++) {
        var el = nodes[i]
        if (el.getAttribute('data-icon-ready') === '1') continue
        el.innerHTML = miniIcon(el.getAttribute('data-icon'))
        el.setAttribute('data-icon-ready', '1')
      }
    }
    hydrateIcons(document)

    function loadTelegramWebAppScript() {
      if (window.Telegram && window.Telegram.WebApp) {
        return Promise.resolve(window.Telegram.WebApp)
      }
      if (window.__tgScriptPromise) {
        return window.__tgScriptPromise
      }
      window.__tgScriptPromise = new Promise(function (resolve) {
        var settled = false
        var s = document.createElement('script')
        s.src = 'https://telegram.org/js/telegram-web-app.js'
        s.async = true
        function done() {
          if (settled) return
          settled = true
          resolve(window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null)
        }
        s.onload = done
        s.onerror = done
        document.head.appendChild(s)
        window.setTimeout(function () {
          if (!settled && s.parentNode) {
            s.parentNode.removeChild(s)
          }
          done()
        }, 1200)
      })
      return window.__tgScriptPromise
    }

    function hideMiniappLoading() {
      var el = document.getElementById('miniappLoading')
      if (el) el.classList.add('hidden')
    }

    function showMiniappLoading() {
      var el = document.getElementById('miniappLoading')
      if (!el) return
      el.textContent = 'Загрузка…'
      el.classList.remove('hidden')
    }

    function fetchWithTimeout(url, options, timeoutMs) {
      var ms = timeoutMs || 8000
      if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
        return fetch(url, Object.assign({}, options || {}, { signal: AbortSignal.timeout(ms) }))
      }
      return new Promise(function (resolve, reject) {
        var timer = window.setTimeout(function () {
          reject(new Error('timeout'))
        }, ms)
        fetch(url, options || {})
          .then(function (r) {
            window.clearTimeout(timer)
            resolve(r)
          })
          .catch(function (e) {
            window.clearTimeout(timer)
            reject(e)
          })
      })
    }

    /** Signed WebApp initData (MAX or Telegram bridge), ASCII-only; '' when unavailable. */
    function readSignedInitData() {
      try {
        var maxRaw =
          window.WebApp && typeof window.WebApp.initData === 'string' ? window.WebApp.initData.trim() : ''
        var tgRaw =
          window.Telegram && window.Telegram.WebApp && typeof window.Telegram.WebApp.initData === 'string'
            ? window.Telegram.WebApp.initData.trim()
            : ''
        // The server verifies against the bot token of the platform header, so pick the matching bridge.
        var isTg = isMiniappTelegramRuntime() || isLikelyTelegramWebView()
        var raw = isTg ? tgRaw || maxRaw : maxRaw || tgRaw
        return String(raw).replace(/[^\x20-\x7E]/g, '')
      } catch (e) {
        return ''
      }
    }

    var MAX_INIT_DATA_HEADER_LEN = 3500

    /**
     * Identity headers for every API call. Caller-supplied headers always win, so existing
     * per-screen headers (platform, start param, user id) keep working unchanged.
     */
    function withMiniappAuthHeaders(headers) {
      var out = Object.assign({}, headers || {})
      var has = {}
      Object.keys(out).forEach(function (k) {
        has[k.toLowerCase()] = true
      })
      if (!has['x-miniapp-platform'] && (isMiniappTelegramRuntime() || isLikelyTelegramWebView())) {
        out['X-Miniapp-Platform'] = 'telegram'
      }
      if (!has['x-miniapp-init-data']) {
        var init = readSignedInitData()
        if (init && init.length <= MAX_INIT_DATA_HEADER_LEN) {
          out['X-Miniapp-Init-Data'] = init
        }
      }
      try {
        var sp = new URLSearchParams(location.search)
        var tgUid = sp.get('tg_uid')
        var tgExp = sp.get('tg_exp')
        var tgSig = sp.get('tg_sig')
        if (!has['x-miniapp-tg-uid'] && tgUid && /^\d+$/.test(tgUid)) out['X-Miniapp-Tg-Uid'] = tgUid
        if (!has['x-miniapp-tg-exp'] && tgExp && /^\d+$/.test(tgExp)) out['X-Miniapp-Tg-Exp'] = tgExp
        if (!has['x-miniapp-tg-sig'] && tgSig && /^[a-f0-9]{64}$/i.test(tgSig)) {
          out['X-Miniapp-Tg-Sig'] = tgSig.toLowerCase()
        }
      } catch (e) {}
      return out
    }

    /**
     * initData too long for a header (proxies drop big headers) travels in the JSON body instead;
     * the server reads `init_data` from the body as a fallback.
     */
    function withInitDataInBody(body, headers) {
      if (typeof body !== 'string' || body.charAt(0) !== '{') return body
      if (headers['X-Miniapp-Init-Data']) return body
      var init = readSignedInitData()
      if (!init) return body
      try {
        var obj = JSON.parse(body)
        if (obj && typeof obj === 'object' && !Array.isArray(obj) && obj.init_data == null) {
          obj.init_data = init
          return JSON.stringify(obj)
        }
      } catch (e) {}
      return body
    }

    var API_DEFAULT_TIMEOUT_MS = 20000
    var API_UPLOAD_TIMEOUT_MS = 60000

    /**
     * apiFetch() for /api: adds identity headers and a timeout so a flaky mobile network can never
     * leave the UI stuck forever. Timeouts reject with Error('timeout') (mapped to a Russian message).
     */
    function apiFetch(url, options, timeoutMs) {
      var opts = Object.assign({}, options || {})
      opts.headers = withMiniappAuthHeaders(opts.headers)
      var method = String(opts.method || 'GET').toUpperCase()
      if (method !== 'GET' && method !== 'HEAD') {
        opts.body = withInitDataInBody(opts.body, opts.headers)
      }
      var isUpload = typeof FormData !== 'undefined' && opts.body instanceof FormData
      var ms = timeoutMs || (isUpload ? API_UPLOAD_TIMEOUT_MS : API_DEFAULT_TIMEOUT_MS)
      if (typeof AbortController === 'undefined' || opts.signal) {
        return fetch(url, opts)
      }
      var ctl = new AbortController()
      var timedOut = false
      var timer = window.setTimeout(function () {
        timedOut = true
        ctl.abort()
      }, ms)
      opts.signal = ctl.signal
      return fetch(url, opts).then(
        function (r) {
          window.clearTimeout(timer)
          return r
        },
        function (e) {
          window.clearTimeout(timer)
          throw timedOut ? new Error('timeout') : e
        }
      )
    }

    function apiUrl(path) {
      var p = path.charAt(0) === '/' ? path : '/' + path
      return (window.__apiBase || '') + p
    }

    var KNOWN_USER_ERRORS = {
      'missing or invalid user_id': 'Не удалось определить ваш профиль. Откройте приложение из бота.',
      'missing or invalid chat_id': 'Канал не найден. Откройте комментарии из поста ещё раз.',
      'missing or invalid user_id or chat_id': 'Не хватает данных для канала. Откройте приложение из бота.',
      'missing or invalid fields': 'Проверьте, что все поля заполнены.',
      'invalid body': 'Не удалось отправить данные. Попробуйте ещё раз.',
      'internal error': 'Сервис временно недоступен. Попробуйте чуть позже.',
      'channel not connected': 'Канал ещё не подключён к боту.',
      'channel not found': 'Канал не найден. Проверьте @username и что бот добавлен в канал.',
      'not a channel': 'Укажите канал, а не чат или бота.',
      forbidden: 'Вы не администратор этого канала.',
      'post not found': 'Пост не найден или удалён.',
      post_not_found: 'Пост не найден или удалён.',
      'comment not found': 'Комментарий не найден.',
      comments_closed: 'Комментарии временно закрыты. Обсуждение ведётся в Telegram.',
      banned: 'Администратор канала ограничил вам возможность комментировать.',
      'Доступ запрещён': 'Недостаточно прав для этого действия.',
      'Только администраторы могут изменять комментарии': 'Изменять комментарии могут только администраторы.',
      'owner cannot be disabled': 'Владельца канала нельзя отключить.',
      'target user is not a channel admin': 'Этот пользователь не администратор канала.',
      timeout: 'Слишком долго ждём ответ. Проверьте интернет и попробуйте снова.',
      'Failed to fetch': 'Нет связи с сервером. Проверьте интернет.',
      'NetworkError': 'Нет связи с сервером. Проверьте интернет.',
    }

    function incidentText(raw) {
      if (raw == null) return ''
      if (typeof raw === 'string') return raw
      if (typeof raw === 'object') {
        if (raw.message) return String(raw.message)
        if (raw.status) {
          return 'HTTP ' + raw.status + (raw.snippet ? ' ' + String(raw.snippet) : '')
        }
        try {
          return JSON.stringify(raw)
        } catch (e) {
          return ''
        }
      }
      return String(raw)
    }

    function reportClientIncident(context, raw, userMessage) {
      try {
        var message = incidentText(raw).replace(/\s+/g, ' ').trim().slice(0, 300)
        if (!message) return
        var key = String(context || '') + '|' + message.slice(0, 120)
        var now = Date.now()
        if (!window.__incidentDedupe) window.__incidentDedupe = {}
        if (window.__incidentDedupe[key] && now - window.__incidentDedupe[key] < 60000) return
        window.__incidentDedupe[key] = now
        var path = ''
        try {
          path = String(location.pathname || '').slice(0, 120)
        } catch (ePath) {}
        var payload = JSON.stringify({
          context: String(context || 'client').slice(0, 40),
          message: message,
          user_message: userMessage ? String(userMessage).slice(0, 200) : '',
          route: path,
          platform: isMiniappTelegramRuntime() ? 'telegram' : 'max',
        })
        var url = apiUrl('/api/client-error')
        if (navigator.sendBeacon) {
          var blob = new Blob([payload], { type: 'application/json' })
          if (navigator.sendBeacon(url, blob)) return
        }
        fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          keepalive: true,
        }).catch(function () {})
      } catch (eReport) {}
    }

    function logMiniappError(context, raw, userMessage) {
      if (raw != null && String(raw).trim() !== '') {
        console.warn('[miniapp]' + (context ? ' ' + context + ':' : ''), raw)
      }
      try {
        reportClientIncident(context, raw, userMessage)
      } catch (eLog) {}
    }

    function isTechnicalErrorMessage(msg) {
      var s = String(msg || '').trim()
      if (!s) return true
      if (/^health |^config |api_html|api_invalid|telegram-web-app|max-web-app/i.test(s)) return true
      if (/\b(400|401|403|404|500|502|503)\b/.test(s) && /HTTP|status|error/i.test(s)) return true
      if (/missing or invalid|internal error|invalid body|not found$/i.test(s)) return true
      if (/\.js:|\/api\/|nginx|docker|git pull|compose|JSON|HTML|прокси|контейнер/i.test(s)) return true
      if (/user_id|chat_id|post_id|message_mid|Bridge|WebApp|initData/i.test(s) && /нет|missing|invalid/i.test(s)) {
        return true
      }
      if (/^[a-z0-9_.-]+$/i.test(s) && s.indexOf(' ') < 0 && s.length < 40) return true
      return false
    }

    function formatUserError(raw, fallback) {
      var fb = fallback || 'Что-то пошло не так. Попробуйте ещё раз.'
      var msg = ''
      if (raw == null) return fb
      if (typeof raw === 'object') {
        if (raw.message) msg = String(raw.message)
        else if (raw.error) msg = String(raw.error)
        else msg = String(raw)
      } else {
        msg = String(raw)
      }
      msg = msg.trim()
      if (!msg || msg === 'pending') return fb

      var lower = msg.toLowerCase()
      var key
      for (key in KNOWN_USER_ERRORS) {
        if (Object.prototype.hasOwnProperty.call(KNOWN_USER_ERRORS, key)) {
          if (lower === String(key).toLowerCase() || lower.indexOf(String(key).toLowerCase()) >= 0) {
            return KNOWN_USER_ERRORS[key]
          }
        }
      }

      if (/[а-яё]/i.test(msg) && !isTechnicalErrorMessage(msg)) {
        return msg.length > 160 ? fb : msg
      }

      if (isTechnicalErrorMessage(msg)) {
        logMiniappError('sanitized', msg, fb)
        return fb
      }

      return msg.length > 160 ? fb : msg
    }

    function showBootError(message, fallback) {
      var el = document.getElementById('miniappBootError')
      if (!el) return
      console.warn('[miniapp] boot:', message)
      var shown = formatUserError(
        message,
        fallback || 'Не удалось загрузить приложение. Закройте и откройте снова из бота.',
      )
      if (!isTechnicalErrorMessage(incidentText(message))) {
        try {
          reportClientIncident('boot', message, shown)
        } catch (eBoot) {}
      }
      el.textContent = shown
      el.classList.remove('hidden')
    }

    function hideBootError() {
      var el = document.getElementById('miniappBootError')
      if (el) el.classList.add('hidden')
    }

    function isMiniappTelegramRuntime() {
      return !!window.__miniappPreferTelegram
    }

    function hasPostContextInLocation() {
      try {
        var sp = new URLSearchParams(location.search)
        if (sp.get('post_id') && sp.get('chat_id')) return true
        var rawStart = String(sp.get('startapp') || sp.get('start_param') || '').trim()
        if (/^pid_/i.test(rawStart) || /post_id=/i.test(rawStart)) return true
      } catch (e) {}
      var hash = String(location.hash || '').replace(/^#/, '').trim()
      if (/^pid_/i.test(hash)) return true
      if (hash.indexOf('post_id=') >= 0) return true
      return false
    }

    /** Telegram WebView (MAX script also defines `window.WebApp`, so UA/URL must be checked). */
    function isLikelyTelegramWebView() {
      if (isMiniappTelegramRuntime()) return true
      var ua = String(navigator.userAgent || '')
      if (/Telegram/i.test(ua)) return true
      if (/tgWebApp/i.test(String(location.hash || ''))) return true
      try {
        var sp = new URLSearchParams(location.search)
        if (sp.get('platform') === 'telegram') return true
        if (/[?&]tg_/i.test(location.search || '')) return true
      } catch (e) {}
      var tgApi = window.Telegram && window.Telegram.WebApp
      if (!tgApi) return false
      var tgUnsafe = tgApi.initDataUnsafe || {}
      var tgUser = tgUnsafe.user
      if (tgUser && getBridgeNumericUserId(tgUser) != null) return true
      return typeof tgApi.initData === 'string' && tgApi.initData.trim() !== ''
    }

    function parseTelegramInitDataString(raw) {
      if (!raw || typeof raw !== 'string') return null
      try {
        var p = new URLSearchParams(raw.trim())
        var userJson = p.get('user')
        if (!userJson) return null
        return { user: JSON.parse(userJson) }
      } catch (e) {
        return null
      }
    }

    function parseUserFromWebAppHash(hash, dataKey) {
      if (!hash || !dataKey) return null
      try {
        var h = String(hash).replace(/^#/, '')
        var hp = new URLSearchParams(h)
        var data = hp.get(dataKey)
        if (!data) return null
        var inner = new URLSearchParams(data)
        var userStr = inner.get('user')
        if (!userStr) return null
        return JSON.parse(userStr)
      } catch (e) {
        return null
      }
    }

    function getBridgeUserFromHash() {
      var hashes = [location.hash]
      try {
        var nav = performance.getEntriesByType('navigation')[0]
        if (nav && nav.name) {
          var navHash = new URL(nav.name).hash
          if (navHash) hashes.push(navHash)
        }
      } catch (e) {}
      var dataKeys = ['WebAppData', 'tgWebAppData']
      for (var i = 0; i < hashes.length; i++) {
        for (var k = 0; k < dataKeys.length; k++) {
          var user = parseUserFromWebAppHash(hashes[i], dataKeys[k])
          if (user) return user
        }
      }
      return null
    }

    /** MAX mini app host (platform set or MAX SDK loaded), even before initData arrives. */
    function isLikelyMaxMiniapp() {
      if (isMiniappTelegramRuntime()) return false
      if (isLikelyTelegramWebView() && window.Telegram && window.Telegram.WebApp) return false
      var maxApi = window.WebApp
      if (!maxApi || window.__miniappPreferTelegram) return false
      if (getBridgeUserFromHash()) return true
      var maxPlatform =
        typeof maxApi.platform === 'string' ? maxApi.platform.trim().toLowerCase() : ''
      if (maxPlatform === 'ios' || maxPlatform === 'android' || maxPlatform === 'desktop') {
        return true
      }
      if (maxPlatform === 'web') {
        var maxUnsafe = maxApi.initDataUnsafe || {}
        var maxUser = normalizeBridgeUser(maxUnsafe.user || {})
        if (getBridgeNumericUserId(maxUser) != null) return true
        if (typeof maxApi.initData === 'string' && maxApi.initData.trim() !== '') return true
        return typeof maxApi.version === 'string' && maxApi.version.trim() !== ''
      }
      return false
    }

    function tryReadyBridge(bridge) {
      if (!bridge || bridge.__miniappReadyCalled) return
      try {
        if (typeof bridge.ready === 'function') {
          bridge.ready()
          bridge.__miniappReadyCalled = true
        }
      } catch (e) {}
    }

    function syncHomeUserBadge(uid) {
      var badge = document.getElementById('homeUserBadge')
      if (!badge) return
      if (uid != null) {
        badge.textContent = 'Активен'
        badge.classList.remove('hidden')
      } else {
        badge.classList.add('hidden')
      }
    }

    function resolveBridgeUser(bridge) {
      var unsafe = (bridge && bridge.initDataUnsafe) || {}
      var user = normalizeBridgeUser(unsafe.user || {})
      if (getBridgeNumericUserId(user) != null) return user
      if (bridge && typeof bridge.initData === 'string' && bridge.initData.trim() !== '') {
        var fromInit = parseTelegramInitDataString(bridge.initData)
        if (fromInit && fromInit.user) {
          user = normalizeBridgeUser(fromInit.user)
          if (getBridgeNumericUserId(user) != null) return user
        }
      }
      var fromHash = getBridgeUserFromHash()
      if (fromHash) return normalizeBridgeUser(fromHash)
      return user
    }

    function isActiveMaxBridge(maxApi) {
      if (!maxApi || window.__miniappPreferTelegram) return false
      var maxUnsafe = maxApi.initDataUnsafe || {}
      var maxUser = normalizeBridgeUser(maxUnsafe.user || {})
      if (getBridgeNumericUserId(maxUser) != null) return true
      return typeof maxApi.initData === 'string' && maxApi.initData.trim() !== ''
    }

    function isActiveTelegramBridge(tgApi) {
      if (!tgApi) return false
      var tgUnsafe = tgApi.initDataUnsafe || {}
      var tgUser = tgUnsafe.user
      if (tgUser && getBridgeNumericUserId(tgUser) != null) return true
      return typeof tgApi.initData === 'string' && tgApi.initData.trim() !== ''
    }

    /** MAX `window.WebApp` or Telegram `Telegram.WebApp` when opened from TG bot. */
    function getWebAppBridge() {
      var maxApi = window.WebApp
      var tgApi = window.Telegram && window.Telegram.WebApp
      var likelyTg = isLikelyTelegramWebView()

      if (isMiniappTelegramRuntime() || likelyTg) {
        if (tgApi && isActiveTelegramBridge(tgApi)) return tgApi
        if (tgApi) return tgApi
        return null
      }

      if (maxApi && isLikelyMaxMiniapp()) return maxApi

      if (tgApi && isActiveTelegramBridge(tgApi)) return tgApi

      if (likelyTg && tgApi) return tgApi
      return tgApi || maxApi || null
    }

    function isMaxMiniappBridge(bridge) {
      if (isMiniappTelegramRuntime()) return false
      return !!(
        bridge &&
        window.WebApp &&
        bridge === window.WebApp &&
        isLikelyMaxMiniapp()
      )
    }

    function isTelegramMiniappBridge(bridge) {
      // Prefer-Telegram runtime must stay on TG API path even if Max WebApp is also injected.
      if (isMiniappTelegramRuntime()) return true
      if (window.Telegram && window.Telegram.WebApp && bridge === window.Telegram.WebApp) {
        return true
      }
      if (!window.Telegram || !window.Telegram.WebApp) {
        return isLikelyTelegramWebView()
      }
      if (bridge && window.WebApp && bridge === window.WebApp) return false
      return isLikelyTelegramWebView()
    }

    function normalizeBridgeUser(rawUser) {
      if (!rawUser || typeof rawUser !== 'object') return {}
      if (rawUser.user_id == null && rawUser.id != null) {
        return Object.assign({}, rawUser, { user_id: rawUser.id })
      }
      return rawUser
    }

    function openBridgeExternalLink(url) {
      var bridge = getWebAppBridge()
      if (!bridge) {
        window.location.href = url
        return
      }
      try {
        if (typeof bridge.openMaxLink === 'function') {
          bridge.openMaxLink(url)
          return
        }
      } catch (e1) {}
      try {
        if (typeof bridge.openLink === 'function') {
          bridge.openLink(url)
          return
        }
      } catch (e2) {}
      window.location.href = url
    }

    function readStartParamFromWebAppHash(hashKey) {
      try {
        var outer = new URLSearchParams(String(location.hash || '').replace(/^#/, ''))
        var packed = outer.get(hashKey)
        if (!packed) return ''
        var inner = new URLSearchParams(packed)
        return (
          inner.get('start_param') ||
          inner.get('startapp') ||
          inner.get('startApp') ||
          ''
        )
      } catch (e) {
        return ''
      }
    }

    function collectStartParam(unsafe, webApp) {
      var candidates = []
      if (unsafe && typeof unsafe === 'object') {
        candidates.push(unsafe.start_param, unsafe.startapp, unsafe.startApp)
      }
      if (webApp && typeof webApp === 'object') {
        candidates.push(webApp.start_param, webApp.startapp)
      }
      try {
        var sp = new URLSearchParams(location.search)
        candidates.push(sp.get('startapp'), sp.get('start_param'))
      } catch (e) {}
      candidates.push(readStartParamFromWebAppHash('WebAppData'))
      candidates.push(readStartParamFromWebAppHash('tgWebAppData'))
      var hash = String(location.hash || '').replace(/^#/, '').trim()
      if (hash) {
        if (hash.indexOf('=') >= 0) {
          try {
            var hp = new URLSearchParams(hash.indexOf('?') >= 0 ? hash.split('?').pop() : hash)
            candidates.push(hp.get('startapp'), hp.get('start_param'))
          } catch (e2) {}
        } else if (/^pid_/i.test(hash) || /^join\d+$/i.test(hash)) {
          candidates.push(hash)
        }
      }
      for (var i = 0; i < candidates.length; i++) {
        var v = candidates[i]
        if (v != null && String(v).trim() !== '' && String(v).trim() !== 'start') {
          return String(v).trim()
        }
      }
      return ''
    }

    function decodeStartParam(raw) {
      if (!raw || raw === 'start') return null
      var trimmed = String(raw).trim()
      if (/^linkmax$/i.test(trimmed)) {
        return { open_channel_link: true }
      }
      var joinTgMatch = /^jointg(\d+)$/i.exec(trimmed)
      if (joinTgMatch) {
        return { join_channel_id: '-' + joinTgMatch[1], join_platform: 'telegram' }
      }
      var joinMatch = /^join(\d+)$/i.exec(trimmed)
      if (joinMatch) {
        return { join_channel_id: '-' + joinMatch[1], join_platform: 'max' }
      }
      var m = trimmed.match(/^pid_([a-f0-9]+|\d+)_cid_(\d+)(?:_mid_([A-Za-z0-9_-]+))?(_admin)?$/i)
      if (!m) return null
      var id = m[1]
      var postId = null
      if (/^\d+$/.test(id)) {
        postId = id
      } else {
        if (id.length !== 32) return null
        postId = [id.slice(0,8), id.slice(8,12), id.slice(12,16), id.slice(16,20), id.slice(20)].join('-')
      }
      var out = { post_id: postId, chat_id: '-' + m[2], admin: !!m[4] }
      if (m[3]) {
        try {
          var padded = m[3] + '='.repeat((4 - (m[3].length % 4)) % 4)
          var bin = atob(padded.replace(/-/g, '+').replace(/_/g, '/'))
          var mid = ''
          for (var i = 0; i < bin.length; i++) mid += String.fromCharCode(bin.charCodeAt(i))
          if (mid) out.message_mid = mid
        } catch (e) {}
      }
      return out
    }

    /** Same numeric id as MAX API / bot (`user_id`); Bridge may also expose `id`. */
    function getBridgeNumericUserId(bridgeUser) {
      if (!bridgeUser || typeof bridgeUser !== 'object') return null
      var apiId = bridgeUser.user_id
      var bridgeId = bridgeUser.id
      if (typeof apiId === 'number' && apiId > 0) return apiId
      if (typeof bridgeId === 'number' && bridgeId > 0) return bridgeId
      if (typeof apiId === 'string' && /^\d+$/.test(apiId)) {
        var fromApi = parseInt(apiId, 10)
        if (Number.isFinite(fromApi) && fromApi > 0) return fromApi
      }
      if (typeof bridgeId === 'string' && /^\d+$/.test(bridgeId)) {
        var fromBridge = parseInt(bridgeId, 10)
        if (Number.isFinite(fromBridge) && fromBridge > 0) return fromBridge
      }
      return null
    }

    /** Profile photo from MAX WebApp bridge (`photo_url` and fallbacks). */
    function getBridgeUserPhotoUrl(bridgeUser) {
      if (!bridgeUser || typeof bridgeUser !== 'object') return null
      var raw =
        bridgeUser.photo_url ||
        bridgeUser.avatar_url ||
        (bridgeUser.photo &&
          (typeof bridgeUser.photo === 'string'
            ? bridgeUser.photo
            : bridgeUser.photo.url)) ||
        null
      if (typeof raw !== 'string') return null
      var trimmed = raw.trim()
      return trimmed || null
    }

    function isAdminParamValue(value) {
      if (value == null) return false
      var normalized = String(value).trim().toLowerCase()
      return normalized === '1' || normalized === 'true' || normalized === 'yes'
    }

    function buildMergedSearchParams(user, startParam) {
      var sp = new URLSearchParams(location.search);
      var bridgeUser = user;
      var bid = getBridgeNumericUserId(bridgeUser);
      if (bid != null && !sp.get('user_id')) sp.set('user_id', String(bid));
      // Telegram WebApp fallback: when opened from TG bot link, use signed tg_uid
      // as runtime identity so UI/API can work without manual ?user_id.
      if (!sp.get('user_id')) {
        var tgUid = (sp.get('tg_uid') || '').trim();
        if (/^\d+$/.test(tgUid)) {
          sp.set('user_id', tgUid);
        }
      }
      var uname =
        (bridgeUser.username && String(bridgeUser.username).trim()) ||
        (bridgeUser.first_name && String(bridgeUser.first_name).trim()) ||
        '';
      if (uname && !sp.get('username')) sp.set('username', uname);
      var raw = String(startParam || '').trim();
      var fromStart = decodeStartParam(raw);
      if (fromStart) {
        if (fromStart.post_id) sp.set('post_id', fromStart.post_id);
        if (fromStart.chat_id) sp.set('chat_id', fromStart.chat_id);
        if (fromStart.message_mid) sp.set('message_mid', fromStart.message_mid);
        if (fromStart.admin) sp.set('admin', '1');
        if (fromStart.join_channel_id) {
          sp.set('join_channel_id', fromStart.join_channel_id);
        }
      }
      if (raw && raw !== 'start' && raw.indexOf('post_id=') !== -1) {
        var inner = raw.charAt(0) === '?' ? raw.slice(1) : raw;
        try {
          var q2 = new URLSearchParams(inner);
          ['post_id', 'chat_id', 'message_mid', 'user_id', 'username', 'admin', 'subscribers', 'join_channel_id'].forEach(function (k) {
            var v = q2.get(k);
            if (v) sp.set(k, v);
          });
        } catch (e) {}
      }
      return sp;
    }

    function scrollToBottom() {
      var feed = document.getElementById('feed')
      if (feed) {
        feed.scrollTop = feed.scrollHeight
      }
    }

    function showToast(msg, fallback) {
      var t = document.getElementById('toast')
      if (!t) return
      t.textContent = formatUserError(msg, fallback || (msg ? String(msg) : 'Что-то пошло не так'))
      t.style.opacity = '1'
      if (t._toastTimer) window.clearTimeout(t._toastTimer)
      t._toastTimer = window.setTimeout(function () {
        t.style.opacity = '0'
      }, 2000)
    }

    function updateToggleUI() {
      var pref = 'auto'
      if (window.ThemeManager && typeof window.ThemeManager.get === 'function') {
        pref = window.ThemeManager.get() || 'auto'
      }
      if (pref !== 'auto' && pref !== 'light' && pref !== 'dark') pref = 'auto'

      var themeMap = {
        auto: { icon: 'sparkles', label: 'Авто' },
        light: { icon: 'sun', label: 'Светлая' },
        dark: { icon: 'moon', label: 'Тёмная' },
      }
      var config = themeMap[pref] || themeMap.auto
      var iconEl = document.getElementById('themeIcon')
      var labelEl = document.getElementById('themeLabel')
      var toggleEl = document.getElementById('themeToggle')

      if (iconEl) iconEl.innerHTML = miniIcon(config.icon)
      if (labelEl) labelEl.textContent = config.label
      if (toggleEl) {
        toggleEl.dataset.theme = pref
        toggleEl.setAttribute('aria-label', 'Тема: ' + config.label)
      }
    }

    function cycleTheme() {
      var order = ['auto', 'light', 'dark']
      var current = 'auto'
      if (window.ThemeManager && typeof window.ThemeManager.get === 'function') {
        current = window.ThemeManager.get() || 'auto'
      }
      var idx = order.indexOf(current)
      if (idx === -1) idx = 0
      var next = order[(idx + 1) % order.length]

      if (window.ThemeManager && typeof window.ThemeManager.set === 'function') {
        window.ThemeManager.set(next)
      } else {
        document.documentElement.setAttribute('data-theme', next === 'auto' ? 'light' : next)
      }
      updateToggleUI()
    }

    var currentSettingsChatId = null
    var channelsCache = []
    var homeSettingsUid = null

    function openChannelSettings(chatId) {
      currentSettingsChatId = chatId
      var overlay = document.getElementById('settingsOverlay')
      if (!overlay) return
      overlay.style.display = 'flex'
      hideManagerPasteZone()
      wireManagerUrlPasteButton()

      var ch =
        channelsCache.find(function (c) {
          return String(c.chat_id) === String(chatId)
        }) || {}
      var title = (ch.title && String(ch.title).trim()) || 'Канал'
      var nameEl = document.getElementById('settingsChName')
      var avEl = document.getElementById('settingsChAv')
      if (nameEl) nameEl.textContent = title
      if (avEl) {
        var ini = title.trim()
        avEl.textContent =
          ini.length >= 2
            ? ini.slice(0, 2).toUpperCase()
            : ini.slice(0, 1).toUpperCase() || '?'
      }

      var saveStatus = document.getElementById('settingsSaveStatus')
      if (saveStatus) saveStatus.textContent = ''

      var workStatus = document.getElementById('settingsWorkStatus')
      if (workStatus) workStatus.style.display = 'none'

      var uid = homeSettingsUid
      if (uid == null) return

      apiFetch(
        '/api/channel-settings?chat_id=' +
          encodeURIComponent(String(chatId)) +
          '&user_id=' +
          encodeURIComponent(String(uid))
      )
        .then(function (r) {
          return r.json()
        })
        .then(function (data) {
          var mgr = document.getElementById('settingsManagerUrl')
          var wh = document.getElementById('settingsWorkHours')
          var ws = document.getElementById('settingsWorkStatus')
          if (mgr) mgr.value = data.manager_url || ''
          if (wh) wh.value = data.work_hours || ''
          if (ws && data.is_open !== undefined) {
            ws.style.display = 'block'
            ws.className = 'settings-work-status ' + (data.is_open ? 'is-open' : 'is-closed')
            ws.innerHTML = '<span class="status-dot" aria-hidden="true"></span>' + (data.is_open ? 'Сейчас открыто' : 'Сейчас закрыто')
          }
        })
        .catch(function () {})
    }

    function closeChannelSettings() {
      var overlay = document.getElementById('settingsOverlay')
      if (overlay) overlay.style.display = 'none'
      hideManagerPasteZone()
      currentSettingsChatId = null
    }

    function applyManagerUrlText(text) {
      var input = document.getElementById('settingsManagerUrl')
      if (!input) return false
      var t = String(text || '').trim()
      if (!t) return false
      input.value = t
      try {
        input.dispatchEvent(new Event('input', { bubbles: true }))
      } catch (e) {}
      return true
    }

    function showManagerPasteZone() {
      var zone = document.getElementById('settingsPasteZone')
      var helper = document.getElementById('settingsManagerPasteHelper')
      if (zone) zone.classList.add('show')
      if (helper) {
        helper.value = ''
        setTimeout(function () {
          helper.focus()
        }, 80)
      }
    }

    function hideManagerPasteZone() {
      var zone = document.getElementById('settingsPasteZone')
      var helper = document.getElementById('settingsManagerPasteHelper')
      if (zone) zone.classList.remove('show')
      if (helper) helper.value = ''
    }

    function onManagerUrlPasteEvent(e) {
      var text = ''
      if (e && e.clipboardData) {
        text = e.clipboardData.getData('text/plain') || e.clipboardData.getData('text') || ''
      }
      if (!text && e && e.target && e.target.value) {
        text = e.target.value
      }
      if (!applyManagerUrlText(text)) return
      hideManagerPasteZone()
      var input = document.getElementById('settingsManagerUrl')
      if (input) input.focus()
      showToast('Ссылка вставлена')
    }

    function pasteIntoManagerUrlField() {
      var input = document.getElementById('settingsManagerUrl')
      if (!input) return
      showManagerPasteZone()
      if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
        navigator.clipboard
          .readText()
          .then(function (text) {
            if (applyManagerUrlText(text)) {
              hideManagerPasteZone()
              input.focus()
              showToast('Ссылка вставлена')
            }
          })
          .catch(function () {
            showToast('Нажмите в поле ниже → «Вставить»')
          })
        return
      }
      input.focus()
      showToast('Нажмите в поле → «Вставить»')
    }

    function wireManagerUrlPasteButton() {
      var pasteBtn = document.getElementById('settingsManagerPaste')
      if (pasteBtn && pasteBtn.dataset.bound !== '1') {
        pasteBtn.dataset.bound = '1'
        pasteBtn.addEventListener('click', function (e) {
          e.preventDefault()
          pasteIntoManagerUrlField()
        })
      }
      var input = document.getElementById('settingsManagerUrl')
      var helper = document.getElementById('settingsManagerPasteHelper')
      if (input && input.dataset.pasteBound !== '1') {
        input.dataset.pasteBound = '1'
        input.addEventListener('paste', onManagerUrlPasteEvent)
      }
      if (helper && helper.dataset.pasteBound !== '1') {
        helper.dataset.pasteBound = '1'
        helper.addEventListener('paste', onManagerUrlPasteEvent)
        helper.addEventListener('input', function () {
          if (applyManagerUrlText(helper.value)) {
            hideManagerPasteZone()
            showToast('Ссылка вставлена')
          }
        })
      }
    }

    function saveChannelSettings() {
      if (!currentSettingsChatId) return
      var uid = homeSettingsUid
      if (uid == null) return
      var btn = document.getElementById('settingsSaveBtn')
      var status = document.getElementById('settingsSaveStatus')
      if (btn) {
        btn.disabled = true
        btn.textContent = 'Сохранение...'
      }
      if (status) {
        status.textContent = ''
        status.style.color = 'var(--teal)'
      }

      apiFetch('/api/channel-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: currentSettingsChatId,
          user_id: uid,
          manager_url:
            document.getElementById('settingsManagerUrl').value.trim() || null,
          work_hours: document.getElementById('settingsWorkHours').value.trim() || null,
        }),
      })
        .then(function (r) {
          return r.json().then(function (data) {
            return { ok: r.ok, data: data }
          })
        })
        .then(function (x) {
          if (x.ok && !(x.data && x.data.error)) {
            if (status) status.innerHTML = miniIcon('checkCircle') + ' Сохранено'
            setTimeout(closeChannelSettings, 1200)
          } else if (status) {
            status.textContent = formatUserError((x.data && x.data.error) || '', 'Не удалось сохранить настройки')
            status.style.color = 'var(--danger)'
          }
        })
        .catch(function () {
          if (status) {
            status.textContent = 'Ошибка сети'
            status.style.color = 'var(--danger)'
          }
        })
        .finally(function () {
          if (btn) {
            btn.disabled = false
            btn.textContent = 'Сохранить настройки'
          }
        })
    }

    function openChannelWebPanel() {
      var btn = document.getElementById('settingsWebPanelBtn')
      if (btn) btn.disabled = true
      apiFetch('/api/channel-panel-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      })
        .then(function (r) {
          return r.json().then(function (data) {
            return { ok: r.ok, data: data || {} }
          })
        })
        .then(function (x) {
          if (!x.ok || !x.data.url) {
            showToast(x.data.message || x.data.error, 'Не удалось открыть веб-кабинет')
            return
          }
          var url = x.data.url
          var bridge = getWebAppBridge()
          try {
            if (bridge && typeof bridge.openLink === 'function') {
              bridge.openLink(url)
              return
            }
          } catch (e) {}
          if (!window.open(url, '_blank', 'noopener,noreferrer')) window.location.href = url
        })
        .catch(function () {
          showToast('', 'Ошибка сети')
        })
        .finally(function () {
          if (btn) btn.disabled = false
        })
    }

    function initApp() {
      window.__miniappReady = true
      hideMiniappLoading()
      var bridge = getWebAppBridge()
      if (!bridge && isMiniappTelegramRuntime() && window.Telegram && window.Telegram.WebApp) {
        bridge = window.Telegram.WebApp
      }
      bridge = bridge || {}
      var inTelegram = isTelegramMiniappBridge(bridge) || isMiniappTelegramRuntime();
      var inMax = isMaxMiniappBridge(bridge) && !inTelegram;
      try {
        if (typeof bridge.ready === 'function') {
          bridge.ready();
        }
      } catch (eReady) {}
      if (bridge.colorScheme && window.ThemeManager && typeof window.ThemeManager.get === 'function' && window.ThemeManager.get() === 'auto') {
        var bridgeTheme = String(bridge.colorScheme).toLowerCase();
        if (bridgeTheme === 'light' || bridgeTheme === 'dark') {
          document.documentElement.setAttribute('data-theme', bridgeTheme);
        }
      }
      updateToggleUI();
      var themeToggleEl = document.getElementById('themeToggle');
      if (themeToggleEl && themeToggleEl.dataset.bound !== '1') {
        themeToggleEl.dataset.bound = '1';
        themeToggleEl.addEventListener('click', cycleTheme);
      }
      try {
        if (typeof bridge.expand === 'function') {
          bridge.expand();
        }
      } catch (e) {}

      var unsafe = bridge.initDataUnsafe || {};
      var user = resolveBridgeUser(bridge);
      var startParam = collectStartParam(unsafe, bridge);
      var mergedParams = buildMergedSearchParams(user, startParam);
      console.info('miniapp: opened', {
        startParam: startParam || null,
        userId: getBridgeNumericUserId(user),
        chatId: mergedParams.get('chat_id'),
        platform: inTelegram ? 'telegram' : inMax ? 'max' : 'unknown',
        preferTelegram: !!window.__miniappPreferTelegram,
      });
      var postId = mergedParams.get('post_id');
      var chatId = mergedParams.get('chat_id');
      var joinChannelId = mergedParams.get('join_channel_id');
      var hasPostContext = !!(postId && chatId);
      var adminParam = isAdminParamValue(mergedParams.get('admin'));

      var viewHome = document.getElementById('view-home');
      var viewComments = document.getElementById('view-comments');
      var viewGate = document.getElementById('view-gate');
      var viewJoin = document.getElementById('view-join');

      if (joinChannelId) {
        viewJoin.classList.remove('hidden');
        viewHome.classList.add('hidden');
        viewComments.classList.add('hidden');
        if (viewGate) viewGate.classList.add('hidden');
      } else if (hasPostContext) {
        viewHome.classList.add('hidden');
        viewJoin.classList.add('hidden');
        viewComments.classList.add('hidden');
        if (viewGate) viewGate.classList.add('hidden');
        showMiniappLoading();
      } else {
        viewHome.classList.remove('hidden');
        viewComments.classList.add('hidden');
        viewJoin.classList.add('hidden');
        if (viewGate) viewGate.classList.add('hidden');
      }

    /* ——— JOIN (admin invite) ——— */
    function showJoinPage(channelId) {
      var cid = channelId || joinChannelId;
      if (!cid) return;

      document.querySelectorAll('.view').forEach(function (v) {
        v.classList.add('hidden');
      });
      var viewJoin = document.getElementById('view-join');
      if (viewJoin) viewJoin.classList.remove('hidden');

      var channelNameEl = document.getElementById('joinChannelName');
      if (channelNameEl) channelNameEl.textContent = 'Канал';

      apiFetch(
        '/api/channel-info?chat_id=' +
          encodeURIComponent(cid) +
          (inTelegram ? '&platform=telegram' : '')
      )
        .then(function (r) {
          return r.json();
        })
        .then(function (data) {
          if (channelNameEl) {
            channelNameEl.textContent = (data && data.title) || 'Канал';
          }
        })
        .catch(function () {});

      apiFetch('/api/config')
        .then(function (r) {
          return r.json();
        })
        .then(function (cfg) {
          var launchBtn = document.getElementById('joinLaunchBtn');
          if (!launchBtn) return;
          var url = '';
          if (inTelegram) {
            var tgDigits = String(cid).trim().replace(/^-/, '');
            if (!/^\d+$/.test(tgDigits)) return;
            url =
              'https://t.me/commentvmax_bot?start=' + encodeURIComponent('jointg' + tgDigits);
          } else {
            var nick = String((cfg && cfg.bot_nickname) || '').replace(/^@/, '');
            if (!nick) return;
            var absId = Math.abs(parseInt(cid, 10));
            if (!Number.isFinite(absId) || absId <= 0) return;
            url = 'https://max.ru/' + nick + '?start=' + encodeURIComponent('join' + absId);
          }
          launchBtn.href = url;
          launchBtn.onclick = function (e) {
            e.preventDefault();
            openBridgeExternalLink(url);
          };
        })
        .catch(function () {});

      var learnBtn = document.getElementById('joinLearnBtn');
      var howOverlay = document.getElementById('joinHowOverlay');
      var howClose = document.getElementById('joinHowClose');
      if (learnBtn && howOverlay && learnBtn.dataset.bound !== '1') {
        learnBtn.dataset.bound = '1';
        learnBtn.addEventListener('click', function () {
          howOverlay.classList.remove('hidden');
          howOverlay.setAttribute('aria-hidden', 'false');
        });
        if (howClose) {
          howClose.addEventListener('click', function () {
            howOverlay.classList.add('hidden');
            howOverlay.setAttribute('aria-hidden', 'true');
          });
        }
        howOverlay.addEventListener('click', function (e) {
          if (e.target === howOverlay) {
            howOverlay.classList.add('hidden');
            howOverlay.setAttribute('aria-hidden', 'true');
          }
        });
      }
    }

    /* ——— HOME ——— */
    function bootHome() {
      if (hasPostContext || joinChannelId) return;
      var homeErr = document.getElementById('homeErr');
      var botNick = '@bot';
      // Always pin TG platform when opened as Telegram miniapp (never hit Max registry by mistake).
      var useTelegramPlatform = !!(inTelegram || isMiniappTelegramRuntime());
      var platformQs = useTelegramPlatform ? '&platform=telegram' : '';
      var homeBootGen = (window.__miniappHomeBootGen = (window.__miniappHomeBootGen || 0) + 1);
      function homeApiHeaders(withJson) {
        var h = withJson ? { 'Content-Type': 'application/json' } : {};
        if (useTelegramPlatform) h['X-Miniapp-Platform'] = 'telegram';
        return h;
      }
      function isStaleHomeBoot() {
        return homeBootGen !== window.__miniappHomeBootGen;
      }

      function setHomeErr(t, fallback) {
        homeErr.textContent = t ? formatUserError(t, fallback || String(t)) : '';
      }

      function initials(name) {
        var t = String(name || '').trim();
        if (!t) return '?';
        var parts = t.split(/\s+/);
        if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
        return t.slice(0, 2).toUpperCase();
      }

      function esc(s) {
        return String(s)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      }

      var channelsById = {}
      var homeRole = null

      function findChannelBlock(channelChatId) {
        return document.querySelector(
          '.channel-block[data-channel-id="' + String(channelChatId) + '"]'
        )
      }

      function renderChannelAdminsIntoPanel(ch, data, panelEl) {
        if (!panelEl) return
        if (!data || !Array.isArray(data.admins)) {
          panelEl.innerHTML =
            '<div class="admins-card"><div style="font-size:12px;color:var(--muted);padding:4px 0;">Не удалось загрузить список администраторов.</div></div>'
          return
        }
        var inviteRaw = data.invite_url ? String(data.invite_url) : ''
        var inviteTgRaw = data.invite_url_telegram ? String(data.invite_url_telegram) : ''
        var inviteAttr = inviteRaw ? esc(inviteRaw) : ''
        var inviteTgAttr = inviteTgRaw ? esc(inviteTgRaw) : ''
        var rows = (data.admins || [])
          .map(function (a) {
            var nm = esc(String(a.name || '—'))
            var tgOnly = a.admin_platform === 'telegram' && !a.max_user_id
            var peerBadge =
              a.peer_platform === 'telegram' || tgOnly
                ? '<span class="admin-peer-badge admin-peer-badge--tg" title="Telegram" aria-label="Telegram">' + miniIcon('plane') + '</span>'
                : a.peer_platform === 'max'
                  ? '<span class="admin-peer-badge admin-peer-badge--max" title="MAX привязан" aria-label="MAX">M</span>'
                  : ''
            var ini = esc(String(a.initials || initials(a.name)))
            var connected = !!a.linked
            var cross = !!(a.paired || (a.max_user_id && a.tg_user_id))
            var statusCls = cross
              ? 'admin-status-connected'
              : connected
                ? 'admin-status-connected'
                : 'admin-status-pending'
            var dotCls = cross || connected ? 'admin-status-dot teal' : 'admin-status-dot yellow'
            var label = tgOnly
              ? connected
                ? 'Telegram · подключён'
                : 'Telegram · не в MAX'
              : cross
                ? 'MAX + Telegram'
                : connected
                  ? 'подключён'
                  : 'не подключён'
            var adminPlatform = tgOnly ? 'telegram' : 'max'
            var removeBtn = data.can_remove === false
              ? ''
              : '<button type="button" class="btn-admin-disable" data-channel-id="' +
              esc(String(ch.chat_id)) +
              '" data-admin-user-id="' +
              esc(String(a.user_id)) +
              '" data-admin-platform="' +
              adminPlatform +
              '" data-admin-name="' +
              nm +
              '">Отключить</button>'
            return (
              '<div class="admin-row">' +
              '<div class="admin-av">' +
              ini +
              '</div>' +
              '<div class="admin-name">' +
              nm +
              peerBadge +
              '</div>' +
              '<div class="admin-row-controls"><div class="' +
              statusCls +
              '"><span class="' +
              dotCls +
              '" aria-hidden="true"></span>' +
              label +
              '</div>' +
              removeBtn +
              '</div></div>'
            )
          })
          .join('')
        var inviteBtnMax =
          inviteAttr !== ''
            ? '<button type="button" class="btn-invite">' + miniIcon('copy') + 'Скопировать ссылку для MAX</button>'
            : ''
        var inviteBtnTg =
          inviteTgAttr !== ''
            ? '<button type="button" class="btn-invite-tg">' + miniIcon('plane') + 'Скопировать ссылку для Telegram</button>'
            : ''
        var inviteBlock =
          inviteAttr !== '' || inviteTgAttr !== ''
            ? '<div class="admins-invite">' +
              '<div class="admins-invite-title">' + miniIcon('plus') + 'Добавить администратора</div>' +
              '<ol class="admins-invite-steps">' +
              '<li>Скопируйте ссылку-приглашение</li>' +
              '<li>Отправьте её человеку в личные сообщения</li>' +
              '<li>Он откроет ссылку и подтвердит — и сразу появится в списке</li>' +
              '</ol>' +
              inviteBtnMax +
              inviteBtnTg +
              (inviteTgAttr !== ''
                ? '<div class="admins-invite-hint">Ссылка для Telegram нужна тем, кто не пользуется MAX.</div>'
                : '') +
              '</div>'
            : '<div class="admins-invite"><div class="admins-invite-hint">Ссылка-приглашение пока недоступна. Попробуйте обновить экран.</div></div>'
        var adminCount = (data.admins || []).length
        var bodyRows =
          rows !== ''
            ? rows
            : '<div style="font-size:12px;color:var(--muted);padding:4px 0;">Пока нет администраторов.</div>'
        panelEl.innerHTML =
          '<div class="admins-card" role="article"' +
          (inviteAttr !== '' ? ' data-invite-url="' + inviteAttr + '"' : '') +
          (inviteTgAttr !== '' ? ' data-invite-url-telegram="' + inviteTgAttr + '"' : '') +
          '>' +
          '<div class="admins-list-title">Администраторы канала · ' + adminCount + '</div>' +
          bodyRows +
          inviteBlock +
          '</div>'
        var countEl = panelEl.closest('.channel-block') && panelEl.closest('.channel-block').querySelector('.ch-admins-count')
        if (countEl) countEl.textContent = String(adminCount)
        panelEl.dataset.adminsLoaded = '1'
      }

      function loadChannelAdminsPanel(channelChatId, apiUid) {
        var block = findChannelBlock(channelChatId)
        if (!block || apiUid == null) return Promise.resolve()
        var panel = block.querySelector('.channel-admins-panel')
        if (!panel) return Promise.resolve()
        panel.innerHTML = '<div class="channel-admins-loading">Загрузка администраторов…</div>'
        return apiFetch(
          '/api/channel-admins?chat_id=' +
            encodeURIComponent(String(channelChatId)) +
            '&user_id=' +
            encodeURIComponent(String(apiUid)) +
            platformQs,
          { headers: homeApiHeaders(false) }
        )
          .then(function (r) {
            return r.ok ? r.json() : null
          })
          .then(function (admData) {
            var ch = channelsById[String(channelChatId)] || { chat_id: channelChatId, title: null }
            renderChannelAdminsIntoPanel(ch, admData, panel)
          })
      }

      function toggleChannelAdminsBlock(block, apiUid) {
        if (!block) return
        var willExpand = !block.classList.contains('expanded')
        block.classList.toggle('expanded', willExpand)
        var toggle = block.querySelector('.ch-admins-toggle')
        if (toggle) {
          toggle.setAttribute('aria-expanded', willExpand ? 'true' : 'false')
        }
        if (!willExpand) return
        var panel = block.querySelector('.channel-admins-panel')
        if (!panel || panel.dataset.adminsLoaded === '1') return
        var chatId = block.getAttribute('data-channel-id')
        if (!chatId) return
        loadChannelAdminsPanel(chatId, apiUid)
      }

      function refreshChannelAdminsCard(channelChatId, apiUid) {
        if (apiUid == null) return Promise.resolve()
        var ch = channelsById[String(channelChatId)] || { chat_id: channelChatId, title: null }
        return apiFetch(
          '/api/channel-admins?chat_id=' +
            encodeURIComponent(String(channelChatId)) +
            '&user_id=' +
            encodeURIComponent(String(apiUid)) +
            platformQs,
          { headers: homeApiHeaders(false) }
        )
          .then(function (r) {
            return r.ok ? r.json() : null
          })
          .then(function (admData) {
            var block = findChannelBlock(channelChatId)
            var panel = block && block.querySelector('.channel-admins-panel')
            if (!panel) return
            var ch = channelsById[String(channelChatId)] || { chat_id: channelChatId, title: null }
            renderChannelAdminsIntoPanel(ch, admData, panel)
          })
      }

      var displayName =
        [user.first_name, user.last_name].filter(Boolean).join(' ').trim() ||
        (user.username && String(user.username)) ||
        'Гость';
      document.getElementById('homeUserName').textContent = displayName;
      var uid = getBridgeNumericUserId(user);
      var uidFromQuery = mergedParams.get('user_id');
      if (uid == null && uidFromQuery) {
        var parsed = parseInt(uidFromQuery, 10);
        if (Number.isFinite(parsed) && parsed > 0) uid = parsed;
      }
      document.getElementById('homeUserId').textContent =
        uid != null
          ? 'ID: ' + uid + (inTelegram ? ' · Telegram' : '')
          : 'ID: — (откройте из MAX или Telegram)';

      var avEl = document.getElementById('homeUserAv');
      var homePhotoUrl = getBridgeUserPhotoUrl(user);
      if (homePhotoUrl) {
        avEl.innerHTML = '<img src="' + esc(homePhotoUrl) + '" alt="" />';
      } else {
        avEl.textContent = initials(displayName);
      }

      var testFb = document.getElementById('testUserFallback');
      var testIn = document.getElementById('testUserIdInput');
      var testBtn = document.getElementById('testUserIdApply');
      function wireTestUserApply() {
        if (!testBtn || testBtn.dataset.wired === '1') return;
        testBtn.dataset.wired = '1';
        testBtn.addEventListener('click', function () {
          var raw = testIn && testIn.value ? String(testIn.value).trim() : '';
          var parsed = parseInt(raw, 10);
          if (!Number.isFinite(parsed) || parsed <= 0) {
            setHomeErr('Введите положительное число — ваш ID из бота');
            return;
          }
          var sp = new URLSearchParams(location.search);
          sp.set('user_id', String(parsed));
          var q = sp.toString();
          location.search = q ? '?' + q : '';
        });
      }

      syncHomeUserBadge(uid);

      if (uid == null) {
        var inHostApp = inMax || inTelegram || isLikelyMaxMiniapp() || isLikelyTelegramWebView();
        if (inHostApp) {
          if (testFb) testFb.classList.remove('show');
          setHomeErr('');
          document.getElementById('homeUserName').textContent = 'Загрузка…';
          document.getElementById('homeUserId').textContent = 'ID: …';
          return;
        }
        if (testFb) testFb.classList.add('show');
        wireTestUserApply();
        setHomeErr('Откройте приложение из MAX или Telegram. Для проверки в браузере введите ID ниже.');
        return;
      }

      if (testFb) testFb.classList.remove('show');

      homeSettingsUid = uid;

      var settingsOverlayEl = document.getElementById('settingsOverlay');
      if (settingsOverlayEl && settingsOverlayEl.dataset.bound !== '1') {
        settingsOverlayEl.dataset.bound = '1';
        settingsOverlayEl.addEventListener('click', function (e) {
          if (e.target === settingsOverlayEl) closeChannelSettings();
        });
      }
      wireManagerUrlPasteButton();

      ;(function bindAdminsActions() {
        var host = document.getElementById('homeChannelList')
        if (!host || host.dataset.actionsBound === '1') return
        host.dataset.actionsBound = '1'
        host.addEventListener('click', function (ev) {
          var toggleBtn = ev.target.closest('.ch-admins-toggle')
          if (toggleBtn) {
            var block = toggleBtn.closest('.channel-block')
            toggleChannelAdminsBlock(block, uid)
            return
          }
          var inviteBtn = ev.target.closest('.btn-invite, .btn-invite-tg')
          if (inviteBtn) {
            var cardForInvite = inviteBtn.closest('.admins-card')
            var url =
              inviteBtn.classList.contains('btn-invite-tg')
                ? cardForInvite && cardForInvite.getAttribute('data-invite-url-telegram')
                : cardForInvite && cardForInvite.getAttribute('data-invite-url')
            if (!url) return
            var p =
              navigator.clipboard && navigator.clipboard.writeText
                ? navigator.clipboard.writeText(url)
                : Promise.reject()
            p.catch(function () {
              try {
                var ta = document.createElement('textarea')
                ta.value = url
                ta.setAttribute('readonly', '')
                ta.style.position = 'fixed'
                ta.style.left = '-9999px'
                document.body.appendChild(ta)
                ta.select()
                document.execCommand('copy')
                document.body.removeChild(ta)
                return Promise.resolve()
              } catch (e) {
                return Promise.reject(e)
              }
            })
              .then(function () {
                showToast(
                  inviteBtn.classList.contains('btn-invite-tg')
                    ? 'Ссылка Telegram скопирована! Для админов без MAX'
                    : 'Ссылка MAX скопирована! Отправьте администраторам канала'
                )
              })
              .catch(function () {
                showToast('Не удалось скопировать ссылку')
              })
            return
          }

          var disableBtn = ev.target.closest('.btn-admin-disable')
          if (!disableBtn) return
          if (disableBtn.disabled) return
          var channelChatId = parseInt(disableBtn.getAttribute('data-channel-id') || '', 10)
          var targetUserId = parseInt(disableBtn.getAttribute('data-admin-user-id') || '', 10)
          var targetPlatform = disableBtn.getAttribute('data-admin-platform') || 'max'
          var targetName = String(disableBtn.getAttribute('data-admin-name') || '').trim()
          if (!Number.isFinite(channelChatId) || !Number.isFinite(targetUserId)) {
            showToast('Некорректные данные администратора')
            return
          }
          var actorUserId = uid
          if (!actorUserId) {
            showToast('Сначала откройте приложение из бота')
            return
          }
          var displayTarget = targetName || ('ID ' + targetUserId)
          if (
            !confirm(
              'Отключить администратора «' +
                displayTarget +
                '»?\n\nПользователь будет удалён из базы бота и потеряет админ-права в CommentBot.'
            )
          ) {
            return
          }
          disableBtn.disabled = true
          var prevText = disableBtn.textContent
          disableBtn.textContent = 'Отключение...'
          apiFetch('/api/channel-admins/disable' + (inTelegram ? '?platform=telegram' : ''), {
            method: 'POST',
            headers: homeApiHeaders(true),
            body: JSON.stringify({
              user_id: actorUserId,
              target_user_id: targetUserId,
              chat_id: inTelegram ? String(channelChatId) : channelChatId,
              ...(targetPlatform === 'telegram' ? { target_platform: 'telegram' } : {}),
            }),
          })
            .then(function (r) {
              return r.json().then(function (j) {
                return { ok: r.ok, body: j }
              })
            })
            .then(function (x) {
              if (!x.ok) {
                throw new Error((x.body && x.body.error) || 'Не удалось отключить администратора')
              }
              showToast('Администратор отключён')
              return refreshChannelAdminsCard(channelChatId, actorUserId)
            })
            .catch(function (e) {
              showToast(e, 'Не удалось отключить администратора')
            })
            .finally(function () {
              disableBtn.disabled = false
              disableBtn.textContent = prevText || 'Отключить'
            })
        })
      })()

      function patchChannelRowLive(ch) {
        if (!ch || ch.chat_id == null) return
        var key = String(ch.chat_id)
        channelsById[key] = Object.assign({}, channelsById[key] || { chat_id: ch.chat_id }, ch)
        var block = findChannelBlock(ch.chat_id)
        if (!block) return
        var subsEl = block.querySelector('.ch-subs')
        if (subsEl && typeof ch.subscribers === 'number') {
          subsEl.textContent = 'подписчики: ' + ch.subscribers
        }
        var avUrl =
          ch.avatar_url && String(ch.avatar_url).trim() ? String(ch.avatar_url).trim() : ''
        if (!avUrl) return
        var icon = block.querySelector('.ch-icon')
        if (!icon) return
        icon.classList.add('with-photo')
        icon.innerHTML = '<img src="' + esc(avUrl) + '" alt="" />'
      }

      function enrichChannelsLive(apiUid) {
        if (apiUid == null) return
        apiFetch(
          '/api/channels?user_id=' +
            encodeURIComponent(String(apiUid)) +
            platformQs +
            sinceQs() +
            '&live=1',
          { headers: homeApiHeaders(false) }
        )
          .then(function (r) {
            return r.ok ? r.json() : null
          })
          .then(function (data) {
            if (!data || !Array.isArray(data.channels)) return
            data.channels.forEach(patchChannelRowLive)
          })
          .catch(function () {})
      }

      function homeNameHue(name) {
        var str = String(name || '')
        var h = 0
        for (var i = 0; i < str.length; i++) {
          h = (h * 31 + str.charCodeAt(i)) >>> 0
        }
        var palette = [205, 228, 258, 286, 318, 346, 14, 164, 186]
        return palette[h % palette.length]
      }

      function startOfTodayIso() {
        var d = new Date()
        d.setHours(0, 0, 0, 0)
        return d.toISOString()
      }

      function bookingCutoffIso() {
        var d = new Date()
        d.setHours(20, 0, 0, 0)
        return d.toISOString()
      }

      function sinceQs() {
        return (
          '&since=' +
          encodeURIComponent(startOfTodayIso()) +
          '&until=' +
          encodeURIComponent(bookingCutoffIso())
        )
      }

      function setRolePill(role) {
        var badge = document.getElementById('homeUserBadge')
        if (!badge) return
        badge.classList.remove('hidden', 'badge-active', 'role-pill', 'owner')
        if (role === 'owner') {
          badge.classList.add('role-pill', 'owner')
          badge.textContent = 'Создатель'
        } else if (role === 'admin' || role === 'manager') {
          badge.classList.add('role-pill')
          badge.textContent = 'Администратор'
        } else {
          badge.classList.add('badge-active')
          badge.textContent = 'Активен'
        }
      }

      function showHomeSection(id, visible) {
        var el = document.getElementById(id)
        if (el) el.classList.toggle('hidden', !visible)
      }

      function metricHtml(n, label, extra, warn) {
        return (
          '<div class="ch-metric' + (warn ? ' warn' : '') + '"><div class="n">' +
          esc(String(n)) + (extra || '') + '</div><div class="l">' + esc(label) + '</div></div>'
        )
      }

      function applyHomeChannelsData(data) {
        var list = document.getElementById('homeChannelList')
        if (!list) return
        list.innerHTML = ''
        channelsById = {}
        channelsCache = []
        if (data.bot_nickname) botNick = '@' + String(data.bot_nickname).replace(/^@/, '')
        var all = data.channels || []
        // Telegram has no owner info: every channel is treated as the user's own.
        // MAX: owners, plus admins who were granted "manage admins" in the admin panel.
        var owned = inTelegram
          ? all
          : all.filter(function (ch) {
              return ch.is_owner === true || ch.can_manage_admins === true
            })
        var hasOwned = inTelegram || all.some(function (ch) { return ch.is_owner === true })
        var role = hasOwned || !all.length ? 'owner' : owned.length ? 'manager' : 'admin'
        homeRole = role
        setRolePill(all.length ? role : null)

        showHomeSection('homeChannelsBlock', role === 'owner' || role === 'manager')
        showHomeSection('homeOwnerLinks', role === 'owner')
        var connectBtn = document.getElementById('btnConnect')
        if (connectBtn) connectBtn.classList.toggle('hidden', role === 'manager')
        var channelsTitle = document.getElementById('homeChannelsTitle')
        if (channelsTitle) channelsTitle.textContent = role === 'manager' ? 'Каналы' : 'Мои каналы'
        if (role === 'admin' && !inTelegram) {
          // Admins manage only the bookings queue; channels stay in the cache for settings sheets.
          all.forEach(function (ch) {
            channelsById[String(ch.chat_id)] = ch
            channelsCache.push(ch)
          })
          return
        }
        if (!owned.length) {
          list.innerHTML =
            '<div class="booking-empty"><strong>Каналов пока нет</strong>' +
            (inTelegram
              ? 'Добавьте @commentvmax_bot администратором в канал или укажите @username ниже.'
              : 'Подключите бота в свой канал, и здесь появятся данные по нему.') +
            '</div>'
          return
        }
        owned.forEach(function (ch) {
          channelsById[String(ch.chat_id)] = ch
          channelsCache.push(ch)
          var title = (ch.title && String(ch.title).trim()) || 'Канал ' + ch.chat_id
          var subs =
            typeof ch.subscribers === 'number'
              ? 'подписчики: ' + ch.subscribers
              : inTelegram
                ? 'Telegram-канал'
                : 'подписчики: —'
          var dotClass = ch.status === 'pending' ? 'pending' : 'active'
          var avUrl =
            ch.avatar_url && String(ch.avatar_url).trim()
              ? String(ch.avatar_url).trim()
              : ''
          var iconHtml = avUrl
            ? '<div class="ch-icon with-photo"><img src="' +
              esc(avUrl) +
              '" alt="" /></div>'
            : '<div class="ch-icon">' + esc(initials(title)) + '</div>'
          var gearBtn = inTelegram || ch.is_owner !== true
            ? ''
            : '<button type="button" class="ch-gear-btn" ' +
              'onclick="openChannelSettings(' +
              JSON.stringify(ch.chat_id) +
              ')" ' +
              'aria-label="Настройки канала">' + miniIcon('sliders') + '</button>'
          var st = ch.stats
          var metrics = st
            ? '<div class="ch-metrics">' +
              metricHtml(st.posts, 'постов') +
              metricHtml(
                st.comments,
                'комментариев',
                st.comments_today ? '<small>+' + esc(String(st.comments_today)) + '</small>' : ''
              ) +
              metricHtml(st.pending_today, 'броней без ответа', '', st.pending_today > 0) +
              '</div>'
            : ''
          var row =
            '<div class="channel-block" data-channel-id="' +
            esc(String(ch.chat_id)) +
            '">' +
            '<div class="channel-item">' +
            iconHtml +
            '<div class="ch-body"><div class="ch-name">' +
            esc(title) +
            '</div><div class="ch-subs">' +
            esc(subs) +
            '</div></div>' +
            (!inTelegram && ch.is_owner !== true
              ? '<span class="ch-role-tag" title="Право выдано создателем канала">доступ выдан</span>'
              : '') +
            '<span class="status-dot ' +
            dotClass +
            '" title="' +
            (ch.status === 'pending' ? 'Ожидает прав бота' : 'Активен') +
            '"></span>' +
            gearBtn +
            '</div>' +
            metrics +
            '<button type="button" class="ch-admins-toggle" aria-expanded="false">' +
            '<span class="ch-admins-toggle-ic">' + miniIcon('users') + '</span>' +
            '<span class="ch-admins-toggle-text">Администраторы</span>' +
            '<span class="ch-admins-count">' +
            (typeof ch.admins_count === 'number' && ch.admins_count > 0 ? esc(String(ch.admins_count)) : '') +
            '</span>' +
            '<span class="ch-admins-toggle-add">' + miniIcon('plus') + 'Добавить</span>' +
            '<span class="ch-admins-toggle-chev">' + miniIcon('chevronRight') + '</span>' +
            '</button>' +
            '<div class="channel-admins-panel" data-admins-loaded="0"></div>' +
            '</div>'
          list.insertAdjacentHTML('beforeend', row)
        })
      }

      function bookingWaitLabel(iso) {
        var mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
        if (mins < 1) return { text: 'только что', late: false }
        if (mins < 60) return { text: mins + ' мин', late: false }
        var h = Math.floor(mins / 60)
        return { text: h + ' ч ' + (mins % 60 ? (mins % 60) + ' мин' : '').trim(), late: h >= 2 }
      }

      function bookingTimeLabel(iso) {
        var d = new Date(iso)
        if (isNaN(d.getTime())) return ''
        var time = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
        var today = new Date()
        today.setHours(0, 0, 0, 0)
        return d.getTime() < today.getTime() ? 'вчера ' + time : time
      }

      function openPostLink(url) {
        var bridge = getWebAppBridge()
        var isTgUrl = /^https:\/\/t\.me\//i.test(url)
        try {
          if (bridge) {
            if (isTgUrl && typeof bridge.openTelegramLink === 'function') {
              bridge.openTelegramLink(url)
              return
            }
            if (!isTgUrl && typeof bridge.openMaxLink === 'function' && !inTelegram) {
              bridge.openMaxLink(url)
              return
            }
            if (typeof bridge.openLink === 'function') {
              bridge.openLink(url)
              return
            }
          }
        } catch (e) {}
        if (!window.open(url, '_blank')) window.location.href = url
      }

      /**
       * Куда ведёт «Ответить»: первичная кнопка — платформа, где оставлена бронь; вторая — пост на другой
       * платформе. Telegram — ссылка на ветку комментариев; MAX внутри MAX-аппа — окно комментариев аппа,
       * внутри Telegram-аппа — публичная ссылка на пост в MAX (если она известна).
       */
      function bookingActions(b) {
        var links = b.links || {}
        var tgTarget = links.telegram ? { label: 'Telegram', url: links.telegram } : null
        var maxTarget = { label: 'MAX', url: inTelegram && links.max ? links.max : null }
        var fromTg = b.source === 'telegram'
        var primary = fromTg ? tgTarget : maxTarget
        var secondary = fromTg ? maxTarget : tgTarget
        if (!primary) {
          return {
            primary: { label: '', url: null, text: 'Ответить' },
            secondary: null,
          }
        }
        return {
          primary: { label: primary.label, url: primary.url, text: 'Ответить в ' + primary.label },
          secondary: secondary
            ? { label: secondary.label, url: secondary.url, text: 'Пост в ' + secondary.label }
            : null,
        }
      }

      function openBookingPost(b) {
        var sp = new URLSearchParams(location.search)
        sp.set('post_id', String(b.post_id))
        sp.set('chat_id', String(b.chat_id))
        sp.set('comment_id', String(b.comment_id))
        location.search = '?' + sp.toString()
      }

      var bookingsCache = []
      var bookingsPayload = {}
      var bookingsExpanded = false

      function renderBookings(payload) {
        var host = document.getElementById('homeBookingsList')
        var countEl = document.getElementById('homeBookingsCount')
        if (!host) return
        bookingsCache = payload.items || []
        bookingsPayload = payload
        var total = typeof payload.total === 'number' ? payload.total : bookingsCache.length
        if (countEl) {
          countEl.textContent = String(total)
          countEl.classList.toggle('warn', total > 0)
        }
        var subEl = document.getElementById('homeBookingsSub')
        if (subEl) {
          var bySrc = payload.by_source
          subEl.textContent =
            bySrc && typeof bySrc.max === 'number' && typeof bySrc.telegram === 'number'
              ? 'До 20:00: MAX — ' + bySrc.max + ' · Telegram — ' + bySrc.telegram
              : 'До 20:00 за сегодня, после 20:00 — на следующий день.'
        }
        if (!bookingsCache.length) {
          host.innerHTML =
            '<div class="booking-empty">' + miniIcon('checkCircle') +
            '<strong>Все брони обработаны</strong>Новые брони из MAX и Telegram появятся здесь.</div>'
          return
        }
        var shown = bookingsExpanded ? bookingsCache : bookingsCache.slice(0, 3)
        host.innerHTML =
          shown
            .map(function (b, i) {
              var wait = bookingWaitLabel(b.timestamp)
              var acts = bookingActions(b)
              var avInner = b.avatar_url
                ? '<img src="' + esc(b.avatar_url) + '" alt="" loading="lazy" />'
                : esc(initials(b.username))
              var thumb = b.post_photo_url
                ? '<img class="booking-post-thumb" src="' + esc(b.post_photo_url) + '" alt="" loading="lazy" />'
                : ''
              return (
                '<article class="booking-card" style="--h:' + homeNameHue(b.username) + '" data-idx="' + i + '">' +
                '<div class="booking-head">' +
                '<div class="booking-av">' + avInner + '</div>' +
                '<div class="booking-who"><div class="booking-name">' + esc(b.username || 'Клиент') + '</div>' +
                '<div class="booking-meta">в ' + esc(bookingTimeLabel(b.timestamp)) +
                '<span class="bk-src ' + (b.source === 'telegram' ? 'bk-src-tg' : 'bk-src-max') + '">' +
                (b.source === 'telegram' ? 'Telegram' : 'MAX') + '</span></div></div>' +
                '<span class="booking-wait' + (wait.late ? ' late' : '') + '">ждёт ' + esc(wait.text) + '</span>' +
                '</div>' +
                '<p class="booking-text">' + esc(b.text || (b.photo_count ? 'Фото' : '…')) + '</p>' +
                '<div class="booking-post">' + thumb +
                '<div style="min-width:0;flex:1"><div class="booking-post-title">' + esc(b.post_title) + '</div>' +
                (b.channel_title ? '<div class="booking-post-channel">' + esc(b.channel_title) + '</div>' : '') +
                '</div></div>' +
                '<div class="booking-actions">' +
                '<button type="button" class="booking-reply" data-act="primary">' + esc(acts.primary.text) + '</button>' +
                (acts.secondary
                  ? '<button type="button" class="booking-alt" data-act="secondary">' + esc(acts.secondary.text) + '</button>'
                  : '') +
                '</div>' +
                '</article>'
              )
            })
            .join('') +
          (bookingsCache.length > 3 && !bookingsExpanded
            ? '<button type="button" class="booking-more" data-act="more">Показать все (' + bookingsCache.length + ')</button>'
            : '')
      }

      function bindBookingActions() {
        var host = document.getElementById('homeBookingsList')
        if (!host || host.dataset.bound === '1') return
        host.dataset.bound = '1'
        host.addEventListener('click', function (ev) {
          var actEl = ev.target.closest('[data-act]') || ev.target.closest('.booking-card')
          if (!actEl) return
          var act = actEl.getAttribute('data-act') || 'open'
          if (act === 'more') {
            bookingsExpanded = true
            renderBookings(bookingsPayload)
            return
          }
          var card = actEl.closest('.booking-card')
          var b = card ? bookingsCache[parseInt(card.getAttribute('data-idx'), 10)] : null
          if (!b) return
          if (act === 'open') {
            openBookingPost(b)
            return
          }
          var target = bookingActions(b)[act === 'secondary' ? 'secondary' : 'primary']
          if (target && target.url) openPostLink(target.url)
          else openBookingPost(b)
        })
      }

      function loadPendingBookings(apiUid) {
        if (apiUid == null || isStaleHomeBoot()) return
        var host = document.getElementById('homeBookingsList')
        showHomeSection('homeBookingsBlock', true)
        if (host && !bookingsCache.length) {
          host.innerHTML = '<div class="booking-skeleton"></div><div class="booking-skeleton"></div>'
        }
        bindBookingActions()
        apiFetch('/api/pending-bookings?user_id=' + encodeURIComponent(String(apiUid)) + platformQs + sinceQs(), {
          headers: homeApiHeaders(false),
        })
          .then(function (r) {
            if (!r.ok) throw new Error('bookings')
            return r.json()
          })
          .then(function (data) {
            if (isStaleHomeBoot()) return
            if (data && data.supported === false) {
              showHomeSection('homeBookingsBlock', false)
              return
            }
            renderBookings(data || {})
            writeHomeCache('bookings', apiUid, data || {})
          })
          .catch(function () {
            if (isStaleHomeBoot()) return
            if (host && bookingsCache.length) return
            if (host) host.innerHTML = '<div class="booking-empty">Не удалось загрузить брони. Потяните вниз и попробуйте ещё раз.</div>'
          })
      }

      var lastChannelsStale = false

      var HOME_CACHE_TTL_MS = 24 * 3600 * 1000
      function homeCacheKey(kind, apiUid) {
        return 'cb:home:' + kind + ':' + apiUid
      }
      /** Telegram-WebView медленно ходит к серверу: показываем прошлый снимок сразу и обновляем поверх. */
      function readHomeCache(kind, apiUid) {
        if (!inTelegram || apiUid == null) return null
        try {
          var raw = window.localStorage.getItem(homeCacheKey(kind, apiUid))
          if (!raw) return null
          var rec = JSON.parse(raw)
          if (!rec || !rec.d || Date.now() - rec.t > HOME_CACHE_TTL_MS) return null
          if (kind === 'bookings' && rec.day !== startOfTodayIso()) return null
          return rec.d
        } catch (e) {
          return null
        }
      }
      function writeHomeCache(kind, apiUid, data) {
        if (!inTelegram || apiUid == null || !data) return
        try {
          window.localStorage.setItem(
            homeCacheKey(kind, apiUid),
            JSON.stringify({ t: Date.now(), day: startOfTodayIso(), d: data })
          )
        } catch (e) {}
      }
      function paintHomeFromCache(apiUid) {
        var channelsSnap = readHomeCache('channels', apiUid)
        if (!channelsSnap || !Array.isArray(channelsSnap.channels)) return
        applyHomeChannelsData(channelsSnap)
        if (channelsSnap.channels.length) {
          var bookingsSnap = readHomeCache('bookings', apiUid)
          if (bookingsSnap && Array.isArray(bookingsSnap.items)) {
            showHomeSection('homeBookingsBlock', true)
            bindBookingActions()
            renderBookings(bookingsSnap)
          }
        }
      }

      function reloadHomeChannels(apiUid) {
        if (apiUid == null) return Promise.resolve()
        return apiFetch(
          '/api/channels?user_id=' + encodeURIComponent(String(apiUid)) + platformQs + sinceQs(),
          { headers: homeApiHeaders(false) }
        )
          .then(function (r) {
            if (!r.ok) throw new Error('ch')
            return r.json()
          })
          .then(function (data) {
            if (isStaleHomeBoot()) return data
            lastChannelsStale = data && data.stale === true
            applyHomeChannelsData(data)
            writeHomeCache('channels', apiUid, data)
            if ((data.channels || []).length) {
              loadPendingBookings(apiUid)
            } else {
              showHomeSection('homeBookingsBlock', false)
            }
            enrichChannelsLive(apiUid)
            var sel = document.getElementById('linkTgChannelSelect')
            if (sel) {
              fillLinkChannelSelect(sel, channelsCache, 'TG')
            }
            return data
          })
      }

      function registerTelegramChannelByKey(apiUid, channelRaw) {
        var raw = String(channelRaw || '').trim()
        if (!raw) {
          showToast('Введите @username канала')
          return Promise.resolve()
        }
        return apiFetch('/api/telegram/channels/register', {
          method: 'POST',
          headers: homeApiHeaders(true),
          body: JSON.stringify({ user_id: apiUid, channel: raw }),
        })
          .then(function (r) {
            return r.json().then(function (j) {
              return { ok: r.ok, body: j }
            })
          })
          .then(function (x) {
            if (!x.ok) throw new Error((x.body && x.body.error) || 'Ошибка')
            return reloadHomeChannels(apiUid)
          })
          .then(function () {
            showToast('Канал добавлен')
            setHomeErr('')
          })
          .catch(function (e) {
            showToast(e, 'Не удалось найти канал')
          })
      }

      function wireTelegramChannelManualRegister(apiUid) {
        if (!inTelegram || apiUid == null) return
        var block = document.getElementById('tgChannelManual')
        if (block) block.classList.remove('hidden')
        var homeIn = document.getElementById('tgChannelManualInput')
        var homeBtn = document.getElementById('tgChannelManualBtn')
        if (homeBtn && homeBtn.dataset.bound !== '1') {
          homeBtn.dataset.bound = '1'
          homeBtn.addEventListener('click', function () {
            homeBtn.disabled = true
            registerTelegramChannelByKey(apiUid, homeIn ? homeIn.value : '').finally(function () {
              homeBtn.disabled = false
            })
          })
        }
        var linkBtn = document.getElementById('linkTgChannelManualBtn')
        var linkIn = document.getElementById('linkTgChannelManualInput')
        if (linkBtn && linkBtn.dataset.bound !== '1') {
          linkBtn.dataset.bound = '1'
          linkBtn.addEventListener('click', function () {
            linkBtn.disabled = true
            registerTelegramChannelByKey(apiUid, linkIn ? linkIn.value : '')
              .then(function () {
                var sel = document.getElementById('linkTgChannelSelect')
                if (sel && channelsCache.length) {
                  sel.value = String(channelsCache[0].chat_id)
                }
              })
              .finally(function () {
                linkBtn.disabled = false
              })
          })
        }
      }

      paintHomeFromCache(uid)
      reloadHomeChannels(uid)
        .then(function () {
          if (isStaleHomeBoot()) return;
          if (pendingOpenChannelLink && inTelegram) {
            fillLinkChannelSelect(
              document.getElementById('linkTgChannelSelect'),
              channelsCache,
              'TG'
            )
            showChannelLinkOverlay('tg')
          }
          // Server answered from its stale snapshot (or found nothing yet) while Telegram discovery
          // runs in the background: re-read a couple of times, then stop.
          if (useTelegramPlatform && (lastChannelsStale || !channelsCache.length)) {
            var followUps = [3500, 9000]
            var runFollowUp = function () {
              var delay = followUps.shift()
              if (delay == null) return
              window.setTimeout(function () {
                if (isStaleHomeBoot()) return
                reloadHomeChannels(uid)
                  .then(function () {
                    loadChannelLinks(uid)
                    if (lastChannelsStale || !channelsCache.length) runFollowUp()
                  })
                  .catch(function () {})
              }, delay)
            }
            runFollowUp()
          }
        })
        .catch(function () {
          if (isStaleHomeBoot()) return;
          setHomeErr('Не удалось загрузить список каналов')
        })

      wireTelegramChannelManualRegister(uid)

      {
        var refreshBookings = function () {
          if (isStaleHomeBoot() || document.hidden) return
          var block = document.getElementById('homeBookingsBlock')
          if (block && !block.classList.contains('hidden')) loadPendingBookings(uid)
        }
        window.setInterval(refreshBookings, 60000)
        document.addEventListener('visibilitychange', refreshBookings)
      }

      var hint = document.getElementById('connectHint');
      document.getElementById('btnConnect').addEventListener('click', function () {
        hint.textContent = inTelegram
          ? 'Добавьте @commentvmax_bot в Telegram-канал как администратора, затем перезайдите в мини-приложение.'
          : 'Добавь бота ' + botNick + ' в канал как администратора.';
        hint.classList.toggle('show', !hint.classList.contains('show'));
      });

      var pendingOpenChannelLink = false
      var linkDecode = decodeStartParam(startParam)
      if (linkDecode && linkDecode.open_channel_link) {
        pendingOpenChannelLink = true
      }

      function ownerProfilePayload(apiUid) {
        return {
          user_id: apiUid,
          username: user.username || null,
          first_name: user.first_name || null,
          last_name: user.last_name || null,
          photo_url: getBridgeUserPhotoUrl(user),
        }
      }

      function reloadHomeAdmins(apiUid) {
        if (apiUid == null || !channelsCache.length) return
        channelsCache.forEach(function (ch) {
          var block = findChannelBlock(ch.chat_id)
          if (!block) return
          var panel = block.querySelector('.channel-admins-panel')
          if (!panel) return
          if (block.classList.contains('expanded')) {
            panel.dataset.adminsLoaded = '0'
            loadChannelAdminsPanel(ch.chat_id, apiUid)
          } else {
            panel.dataset.adminsLoaded = '0'
            panel.innerHTML = ''
          }
        })
      }

      function loadChannelLinks(apiUid) {
        var host = document.getElementById('homeChannelLinksList')
        if (!host || apiUid == null) return
        apiFetch('/api/channel-links?user_id=' + encodeURIComponent(String(apiUid)) + platformQs, {
          headers: homeApiHeaders(false),
        })
          .then(function (r) {
            return r.ok ? r.json() : { links: [] }
          })
          .then(function (data) {
            if (isStaleHomeBoot()) return
            var links = data.links || []
            window.__channelLinksCache = links
            host.innerHTML = ''
            if (!links.length) {
              host.innerHTML =
                '<div style="color:var(--muted);font-size:13px;padding:8px 4px;">' +
                (inTelegram
                  ? 'Связок пока нет. Получите код в MAX → здесь введите его и подтвердите в боте MAX.'
                  : 'Связок пока нет. Создайте код и завершите привязку в Telegram.') +
                '</div>'
              return
            }
            links.forEach(function (lnk) {
              var tgT = esc(String(lnk.tg_title || lnk.tg_username || 'Telegram'))
              var mxT = esc(String(lnk.max_title || 'MAX ' + lnk.max_chat_id))
              var st = lnk.active ? 'active' : 'pending'
              var meta =
                (lnk.forward_posts ? 'посты' : '') +
                (lnk.add_comments_button !== false ? ' · кнопка «Комментарии»' : '') +
                ' · сегодня ' +
                String(lnk.forwarded_today || 0)
              host.insertAdjacentHTML(
                'beforeend',
                '<div class="channel-link-item">' +
                  '<div class="channel-link-flow">' +
                  tgT +
                  '<div class="channel-link-sub">→ ' +
                  mxT +
                  '</div><div class="channel-link-sub">' +
                  esc(meta) +
                  '</div></div>' +
                  '<span class="status-dot ' +
                  st +
                  '" title="' +
                  (lnk.active ? 'Активна' : 'Пауза') +
                  '"></span></div>'
              )
            })
          })
          .catch(function () {
            if (host) {
              host.innerHTML =
                '<div style="color:var(--muted);font-size:13px;padding:8px 4px;">Не удалось загрузить связки. Обновите мини-приложение.</div>'
            }
          })
      }

      function setLinkWizardProgress(step) {
        var wrap = document.getElementById('linkWizardSteps')
        var d1 = document.getElementById('linkWizardDot1')
        var d2 = document.getElementById('linkWizardDot2')
        var d3 = document.getElementById('linkWizardDot3')
        if (!wrap || !d1 || !d2 || !d3) return
        if (inTelegram) {
          wrap.classList.add('hidden')
          wrap.setAttribute('aria-hidden', 'true')
          return
        }
        wrap.classList.remove('hidden')
        wrap.setAttribute('aria-hidden', 'false')
        d1.classList.toggle('on', step >= 1)
        d2.classList.toggle('on', step >= 2)
        d3.classList.toggle('on', step >= 3)
      }

      function hideAllChannelLinkPanes() {
        ;['channelLinkStepMax', 'channelLinkStepCode', 'channelLinkStepTg', 'channelLinkStepTgDone'].forEach(
          function (id) {
            var el = document.getElementById(id)
            if (el) el.classList.add('hidden')
          }
        )
      }

      function showChannelLinkOverlay(mode, subStep) {
        var ov = document.getElementById('channelLinkOverlay')
        var stepMax = document.getElementById('channelLinkStepMax')
        var stepCode = document.getElementById('channelLinkStepCode')
        var stepTg = document.getElementById('channelLinkStepTg')
        var stepTgDone = document.getElementById('channelLinkStepTgDone')
        var title = document.getElementById('channelLinkOverlayTitle')
        var desc = document.getElementById('channelLinkOverlayDesc')
        if (!ov || !stepMax || !stepCode || !stepTg) return
        hideAllChannelLinkPanes()
        if (mode === 'max') {
          title.textContent = 'Связка с Telegram'
          if (subStep === 'code') {
            desc.textContent = 'Скопируйте код и завершите шаги в Telegram, затем подтвердите в боте MAX.'
            stepCode.classList.remove('hidden')
            setLinkWizardProgress(2)
          } else {
            desc.textContent = 'Сначала MAX: выберите канал и получите код.'
            stepMax.classList.remove('hidden')
            setLinkWizardProgress(1)
          }
        } else if (subStep === 'done') {
          title.textContent = 'Почти готово'
          desc.textContent = 'Остался последний шаг в MAX.'
          if (stepTgDone) stepTgDone.classList.remove('hidden')
        } else {
          title.textContent = 'Связка с MAX'
          desc.textContent = 'Введите код из MAX и выберите активный Telegram-канал.'
          stepTg.classList.remove('hidden')
        }
        ov.classList.remove('hidden')
        ov.setAttribute('aria-hidden', 'false')
      }

      function hideChannelLinkOverlay() {
        var ov = document.getElementById('channelLinkOverlay')
        if (!ov) return
        ov.classList.add('hidden')
        ov.setAttribute('aria-hidden', 'true')
        hideAllChannelLinkPanes()
        var codeIn = document.getElementById('linkCodeInput')
        if (codeIn) codeIn.value = ''
        window.__linkDraftCode = ''
      }

      function linkableChannelsForWizard(arr) {
        return (arr || []).filter(function (ch) {
          return ch.status !== 'pending'
        })
      }

      function fillLinkChannelSelect(selectEl, arr, platformLabel, options) {
        if (!selectEl) return []
        var list = options && options.allowPending ? arr || [] : linkableChannelsForWizard(arr)
        var hint = document.getElementById('linkTgNoChannelsHint')
        selectEl.innerHTML = ''
        if (!list.length) {
          var opt = document.createElement('option')
          opt.value = ''
          opt.textContent = 'Нет готовых каналов'
          selectEl.appendChild(opt)
          if (hint && inTelegram) {
            hint.textContent =
              'Нет каналов с правами бота. Добавьте @commentvmax_bot администратором в Telegram-канал и обновите список.'
            hint.classList.remove('hidden')
          }
          var confirmBtnEmpty = document.getElementById('linkTgConfirmBtn')
          if (confirmBtnEmpty && inTelegram) confirmBtnEmpty.disabled = true
          return list
        }
        if (hint) hint.classList.add('hidden')
        var confirmBtn = document.getElementById('linkTgConfirmBtn')
        if (confirmBtn && inTelegram) confirmBtn.disabled = false
        list.forEach(function (ch) {
          var opt = document.createElement('option')
          opt.value = String(ch.chat_id)
          var t = (ch.title && String(ch.title).trim()) || platformLabel + ' ' + ch.chat_id
          opt.textContent = t
          selectEl.appendChild(opt)
        })
        return list
      }

      function renderAccountPairingRow(status) {
        var row = document.getElementById('accountPairRow')
        if (!row) return
        row.innerHTML = ''
        if (!status) return
        if (inTelegram) {
          if (status.max_linked) {
            var mxName = status.max_account && status.max_account.name ? status.max_account.name : 'MAX'
            row.innerHTML =
              '<span class="account-pair-status">' + miniIcon('checkCircle') + ' MAX привязан · ' +
              esc(mxName) +
              '</span>'
            return
          }
          var btnMax = document.createElement('button')
          btnMax.type = 'button'
          btnMax.className = 'btn-pair-peer btn-pair-peer--max'
          btnMax.id = 'btnPairMaxAccount'
          btnMax.textContent = 'Связать MAX'
          row.appendChild(btnMax)
          return
        }
        if (status.telegram_linked) {
          var tgName =
            status.telegram_account && status.telegram_account.name
              ? status.telegram_account.name
              : 'Telegram'
          row.innerHTML =
            '<span class="account-pair-status">' + miniIcon('checkCircle') + ' Telegram привязан · ' +
            esc(tgName) +
            '</span>'
          return
        }
        var btnTg = document.createElement('button')
        btnTg.type = 'button'
        btnTg.className = 'btn-pair-peer btn-pair-peer--tg'
        btnTg.id = 'btnPairTelegramAccount'
        btnTg.innerHTML = miniIcon('plane') + ' Связать Telegram'
        row.appendChild(btnTg)
      }

      function loadAccountPairingStatus(apiUid) {
        if (apiUid == null) return
        apiFetch(
          '/api/account-pairing/status?user_id=' + encodeURIComponent(String(apiUid)) + platformQs,
          { headers: homeApiHeaders(false) }
        )
          .then(function (r) {
            return r.ok ? r.json() : null
          })
          .then(function (st) {
            renderAccountPairingRow(st)
            wireAccountPairingButtons(apiUid, st)
          })
          .catch(function () {})
      }

      function openExternalInviteUrl(url) {
        if (!url) return
        try {
          if (inTelegram && bridge.openLink) {
            bridge.openLink(url)
            return
          }
          if (!inTelegram && bridge.openMaxLink) {
            bridge.openMaxLink(url)
            return
          }
        } catch (e) {}
        window.open(url, '_blank', 'noopener,noreferrer')
      }

      function wireAccountPairingButtons(apiUid, status) {
        if (apiUid == null || !status) return
        var btnTg = document.getElementById('btnPairTelegramAccount')
        var btnMax = document.getElementById('btnPairMaxAccount')
        if (btnTg && btnTg.dataset.bound !== '1') {
          btnTg.dataset.bound = '1'
          btnTg.addEventListener('click', function () {
            btnTg.disabled = true
            apiFetch('/api/account-pairing/invite-telegram', {
              method: 'POST',
              headers: homeApiHeaders(true),
              body: JSON.stringify(ownerProfilePayload(apiUid)),
            })
              .then(function (r) {
                return r.json().then(function (j) {
                  return { ok: r.ok, body: j }
                })
              })
              .then(function (x) {
                if (!x.ok) throw new Error((x.body && x.body.error) || 'Ошибка')
                openExternalInviteUrl(x.body.invite_url)
                showToast('Откройте Telegram и нажмите Start в боте')
              })
              .catch(function (e) {
                showToast(e, 'Не удалось создать ссылку')
              })
              .finally(function () {
                btnTg.disabled = false
              })
          })
        }
        if (btnMax && btnMax.dataset.bound !== '1') {
          btnMax.dataset.bound = '1'
          btnMax.addEventListener('click', function () {
            btnMax.disabled = true
            apiFetch('/api/account-pairing/invite-max', {
              method: 'POST',
              headers: homeApiHeaders(true),
              body: JSON.stringify(ownerProfilePayload(apiUid)),
            })
              .then(function (r) {
                return r.json().then(function (j) {
                  return { ok: r.ok, body: j }
                })
              })
              .then(function (x) {
                if (!x.ok) throw new Error((x.body && x.body.error) || 'Ошибка')
                openExternalInviteUrl(x.body.invite_url)
                showToast('Откройте MAX и запустите бота по ссылке')
              })
              .catch(function (e) {
                showToast(e, 'Не удалось создать ссылку')
              })
              .finally(function () {
                btnMax.disabled = false
              })
          })
        }
      }

      if (uid != null) {
        window.setTimeout(function () {
          apiFetch('/api/owner-profile/sync', {
            method: 'POST',
            headers: homeApiHeaders(true),
            body: JSON.stringify(ownerProfilePayload(uid)),
          }).catch(function () {})
          loadAccountPairingStatus(uid)
          loadChannelLinks(uid)
        }, 0)
      }

      var btnCreateLink = document.getElementById('btnCreateChannelLink')
      if (btnCreateLink && btnCreateLink.dataset.bound !== '1') {
        btnCreateLink.dataset.bound = '1'
        btnCreateLink.addEventListener('click', function () {
          if (uid == null) {
            showToast('Не удалось определить ваш профиль')
            return
          }
          if (inTelegram) {
            fillLinkChannelSelect(
              document.getElementById('linkTgChannelSelect'),
              channelsCache,
              'TG'
            )
            var codeIn = document.getElementById('linkCodeInput')
            if (codeIn) codeIn.value = ''
            var prev = document.getElementById('linkTgPreview')
            if (prev) prev.textContent = ''
            showChannelLinkOverlay('tg')
            return
          }
          fillLinkChannelSelect(
            document.getElementById('linkMaxChannelSelect'),
            channelsCache,
            'MAX'
          )
          showChannelLinkOverlay('max', 'pick')
        })
      }

      var linkMaxBtn = document.getElementById('linkMaxGenerateBtn')
      if (linkMaxBtn && linkMaxBtn.dataset.bound !== '1') {
        linkMaxBtn.dataset.bound = '1'
        linkMaxBtn.addEventListener('click', function () {
          if (uid == null) return
          var sel = document.getElementById('linkMaxChannelSelect')
          var maxId = sel ? parseInt(sel.value, 10) : NaN
          if (!Number.isFinite(maxId) || maxId === 0) {
            showToast('Выберите канал MAX')
            return
          }
          linkMaxBtn.disabled = true
          apiFetch('/api/channel-link-drafts', {
            method: 'POST',
            headers: homeApiHeaders(true),
            body: JSON.stringify(
              Object.assign({ max_chat_id: maxId }, ownerProfilePayload(uid))
            ),
          })
            .then(function (r) {
              return r.json().then(function (j) {
                return { ok: r.ok, body: j }
              })
            })
            .then(function (x) {
              if (!x.ok) throw new Error((x.body && x.body.error) || 'Ошибка')
              var codeEl = document.getElementById('linkCodeValue')
              if (codeEl) codeEl.textContent = String(x.body.code || '')
              var hint = document.getElementById('linkCodeHint')
              if (hint) {
                hint.textContent =
                  'Для «' +
                  (x.body.max_title || 'MAX') +
                  '». Действует 15 минут.'
              }
              window.__linkDraftCode = String(x.body.code || '')
              showChannelLinkOverlay('max', 'code')
            })
            .catch(function (e) {
              showToast(e, 'Не удалось создать код')
            })
            .finally(function () {
              linkMaxBtn.disabled = false
            })
        })
      }

      var linkCopyBtn = document.getElementById('linkCodeCopyBtn')
      if (linkCopyBtn && linkCopyBtn.dataset.bound !== '1') {
        linkCopyBtn.dataset.bound = '1'
        linkCopyBtn.addEventListener('click', function () {
          var code = window.__linkDraftCode || ''
          if (!code) return
          try {
            navigator.clipboard.writeText(code)
            showToast('Код скопирован')
          } catch (e) {
            showToast(code)
          }
        })
      }

      var linkTgBtn = document.getElementById('linkTgConfirmBtn')
      if (linkTgBtn && linkTgBtn.dataset.bound !== '1') {
        linkTgBtn.dataset.bound = '1'
        linkTgBtn.addEventListener('click', function () {
          if (uid == null) return
          var sel = document.getElementById('linkTgChannelSelect')
          var tgId = sel ? String(sel.value).trim() : ''
          var code = document.getElementById('linkCodeInput')
          var codeVal = code ? String(code.value || '').trim().toUpperCase() : ''
          if (!tgId) {
            showToast('Выберите Telegram-канал (бот должен быть админом)')
            return
          }
          if (!/^[A-Z0-9]{6}$/.test(codeVal)) {
            showToast('Введите 6-символьный код из MAX')
            return
          }
          var picked = channelsCache.find(function (c) {
            return String(c.chat_id) === tgId
          })
          if (picked && picked.status === 'pending') {
            showToast('Сначала выдайте боту права администратора в канале')
            return
          }
          linkTgBtn.disabled = true
          apiFetch(
            '/api/channel-link-drafts/' + encodeURIComponent(codeVal) + '/confirm',
            {
              method: 'POST',
              headers: homeApiHeaders(true),
              body: JSON.stringify(
                Object.assign(
                  { tg_channel_id: tgId },
                  ownerProfilePayload(uid)
                )
              ),
            }
          )
            .then(function (r) {
              return r.json().then(function (j) {
                return { ok: r.ok, body: j }
              })
            })
            .then(function (x) {
              if (!x.ok) throw new Error((x.body && x.body.error) || 'Ошибка')
              showToast('Код принят — подтвердите в боте MAX')
              showChannelLinkOverlay('tg', 'done')
              if (uid != null) {
                setTimeout(function () {
                  loadChannelLinks(uid)
                }, 1500)
              }
            })
            .catch(function (e) {
              showToast(e, 'Не удалось связать каналы')
            })
            .finally(function () {
              linkTgBtn.disabled = false
            })
        })
      }

      var linkCodeInput = document.getElementById('linkCodeInput')
      if (linkCodeInput && linkCodeInput.dataset.bound !== '1') {
        linkCodeInput.dataset.bound = '1'
        linkCodeInput.addEventListener('input', function () {
          var v = String(linkCodeInput.value || '')
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, '')
            .slice(0, 6)
          linkCodeInput.value = v
          var preview = document.getElementById('linkTgPreview')
          if (!preview || v.length !== 6) {
            if (preview) preview.textContent = ''
            return
          }
          apiFetch('/api/channel-link-drafts/' + encodeURIComponent(v), {
            headers: homeApiHeaders(false),
          })
            .then(function (r) {
              return r.ok ? r.json() : null
            })
            .then(function (data) {
              if (!preview || !data) {
                if (preview) preview.textContent = ''
                return
              }
              if (data.status === 'pending') {
                preview.textContent = 'MAX: «' + (data.max_title || 'канал') + '»'
              } else if (data.status === 'awaiting_max_confirm') {
                preview.textContent = 'Код уже использован — ждёт кнопку в боте MAX'
              } else if (data.status === 'completed') {
                preview.textContent = 'Связка уже создана'
              } else if (data.status === 'expired') {
                preview.textContent = 'Код истёк — создайте новый в MAX'
              } else {
                preview.textContent = 'Код недоступен'
              }
            })
            .catch(function () {})
        })
      }

      var linkOvClose = document.getElementById('channelLinkOverlayClose')
      var linkOv = document.getElementById('channelLinkOverlay')
      if (linkOvClose && linkOvClose.dataset.bound !== '1') {
        linkOvClose.dataset.bound = '1'
        linkOvClose.addEventListener('click', hideChannelLinkOverlay)
      }
      if (linkOv && linkOv.dataset.bound !== '1') {
        linkOv.dataset.bound = '1'
        linkOv.addEventListener('click', function (e) {
          if (e.target === linkOv) hideChannelLinkOverlay()
        })
      }

      var overlay = document.getElementById('instructionOverlay');
      document.getElementById('btnInstruction').addEventListener('click', function () {
        overlay.classList.remove('hidden');
        overlay.setAttribute('aria-hidden', 'false');
      });
      document.getElementById('instructionClose').addEventListener('click', function () {
        overlay.classList.add('hidden');
        overlay.setAttribute('aria-hidden', 'true');
      });
      overlay.addEventListener('click', function (e) {
        if (e.target === overlay) {
          overlay.classList.add('hidden');
          overlay.setAttribute('aria-hidden', 'true');
        }
      });
    }

    function showGate() {
      if (viewGate) viewGate.classList.remove('hidden');
      viewComments.classList.add('hidden');

      var gateChannelEl = document.getElementById('gateChannelName');
      var gateHintEl = document.getElementById('gateLaunchHint');
      var gateBtnEl = document.getElementById('gateLaunchBtn');
      if (inTelegram && gateHintEl) {
        gateHintEl.textContent =
          'Откроется @commentvmax_bot в Telegram. Нажмите «Запустить» или напишите любое сообщение боту.';
      }

      if (chatId && gateChannelEl) {
        var channelInfoQs = inTelegram ? '?platform=telegram&' : '?';
        apiFetch(
          '/api/channel-info' +
            channelInfoQs +
            'chat_id=' +
            encodeURIComponent(inTelegram ? String(chatId) : chatId)
        )
          .then(function (r) {
            return r.json();
          })
          .then(function (data) {
            gateChannelEl.textContent = data.title ? '«' + data.title + '»' : '';
          })
          .catch(function () {});
      }

      apiFetch('/api/config')
        .then(function (r) {
          return r.json();
        })
        .then(function (cfg) {
          var nick = String(
            (inTelegram && cfg.telegram_bot_username) || cfg.bot_nickname || 'commentvmax_bot'
          ).replace(/^@/, '');
          var url = inTelegram ? 'https://t.me/' + nick : 'https://max.ru/' + nick;
          if (gateBtnEl) {
            gateBtnEl.href = url;
            gateBtnEl.innerHTML = miniIcon('message') + '<span>' + (inTelegram ? 'Открыть бота в Telegram' : 'Написать боту') + '</span>';
          }
        })
        .catch(function () {
          if (gateBtnEl) {
            gateBtnEl.href = inTelegram ? 'https://t.me/commentvmax_bot' : 'https://max.ru/bot';
          }
        });
    }

    function closeCommentsQuietly() {
      window.__miniappCommentsSuppressed = true;
      if (typeof window.__miniappCommentsPollStop === 'function') {
        window.__miniappCommentsPollStop();
      }
      viewHome.classList.add('hidden');
      viewJoin.classList.add('hidden');
      viewComments.classList.add('hidden');
      if (viewGate) viewGate.classList.add('hidden');
      showMiniappLoading();
      var bridges = [];
      var active = getWebAppBridge();
      if (active) bridges.push(active);
      if (window.WebApp) bridges.push(window.WebApp);
      if (window.Telegram && window.Telegram.WebApp) bridges.push(window.Telegram.WebApp);
      bridges.forEach(function (b) {
        try {
          if (b && typeof b.close === 'function') b.close();
        } catch (eClose) {}
      });
    }

    function bootComments(options) {
      if (!hasPostContext || joinChannelId) return;
      if (window.__miniappCommentsBooted) return;

      var uid =
        getBridgeNumericUserId(user) ||
        parseInt(mergedParams.get('user_id') || '', 10) ||
        null;
      var allowWithoutUser = !!(options && options.allowWithoutUser);
      if (!uid && !allowWithoutUser) return;

      window.__miniappCommentsBooted = true;

      viewHome.classList.add('hidden');
      viewJoin.classList.add('hidden');
      if (viewGate) viewGate.classList.add('hidden');
      viewComments.classList.add('hidden');
      showMiniappLoading();

      if (window.visualViewport) {
        var shellEl = document.querySelector('.shell')
        var commentsViewEl = document.getElementById('view-comments')
        var rootEl = document.documentElement
        var MIN_KEYBOARD_HEIGHT = 120
        var keyboardFocused = false
        var isTextField = function (el) {
          if (!el || !el.tagName) return false
          var tag = String(el.tagName).toLowerCase()
          return tag === 'input' || tag === 'textarea'
        }
        var syncViewportLayout = function () {
          var vv = window.visualViewport
          if (!vv) return
          if (shellEl) {
            shellEl.style.top = vv.offsetTop + 'px'
            shellEl.style.bottom = 'auto'
            shellEl.style.height = vv.height + 'px'
          }
          var layoutHeight = Math.max(window.innerHeight || 0, document.documentElement.clientHeight || 0)
          var keyboardInset = layoutHeight - (vv.height + vv.offsetTop)
          var keyboardOpen = keyboardFocused || keyboardInset > MIN_KEYBOARD_HEIGHT
          rootEl.style.setProperty(
            '--composer-safe-bottom',
            keyboardOpen ? '0px' : 'env(safe-area-inset-bottom)'
          )
        }
        if (commentsViewEl && commentsViewEl.dataset.keyboardBound !== '1') {
          commentsViewEl.dataset.keyboardBound = '1'
          commentsViewEl.addEventListener('focusin', function (e) {
            if (!isTextField(e.target)) return
            keyboardFocused = true
            rootEl.style.setProperty('--composer-safe-bottom', '0px')
            syncViewportLayout()
          })
          commentsViewEl.addEventListener('focusout', function (e) {
            if (!isTextField(e.target)) return
            keyboardFocused = false
            window.setTimeout(syncViewportLayout, 80)
          })
        }
        window.visualViewport.addEventListener('resize', syncViewportLayout)
        window.visualViewport.addEventListener('scroll', syncViewportLayout)
        syncViewportLayout()
      }

      function openCommentsAfterStatusCheck() {
        hideMiniappLoading();
        if (viewGate) viewGate.classList.add('hidden');
        viewComments.classList.remove('hidden');
        loadPostAndComments();
      }

      function beginComments(statusData) {
        if (statusData && statusData.is_admin) {
          mergedParams.set('admin', '1');
        }
        openCommentsAfterStatusCheck();
      }

      if (!uid) {
        beginComments(null);
        return;
      }

      var statusQs =
        '?user_id=' +
        encodeURIComponent(String(uid)) +
        (inTelegram ? '&platform=telegram' : '') +
        (chatId ? '&chat_id=' + encodeURIComponent(chatId) : '');
      if (inTelegram) {
        var tgUidQ = mergedParams.get('tg_uid');
        var tgExpQ = mergedParams.get('tg_exp');
        var tgSigQ = mergedParams.get('tg_sig');
        if (tgUidQ) statusQs += '&tg_uid=' + encodeURIComponent(String(tgUidQ));
        if (tgExpQ) statusQs += '&tg_exp=' + encodeURIComponent(String(tgExpQ));
        if (tgSigQ) statusQs += '&tg_sig=' + encodeURIComponent(String(tgSigQ));
        if (adminParam) statusQs += '&admin=1';
      }

      var statusHeaders = inTelegram ? { 'X-Miniapp-Platform': 'telegram' } : {};
      apiFetch('/api/user-status' + statusQs, { headers: statusHeaders })
        .then(function (r) {
          return r.json();
        })
        .then(function (data) {
          if (data && data.comments_available === false) {
            closeCommentsQuietly();
            return;
          }
          beginComments(data);
        })
        .catch(function () {
          beginComments(null);
        });
    }

    function loadPostAndComments() {
      viewComments.classList.remove('hidden');
      if (viewGate) viewGate.classList.add('hidden');

      var chatIdForReg = mergedParams.get('chat_id');
      var uid =
        getBridgeNumericUserId(user) ||
        parseInt(mergedParams.get('user_id') || '', 10) ||
        null;
      if (uid && chatIdForReg) {
        apiFetch('/api/register-subscriber', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user_id: uid,
            chat_id: Number(chatIdForReg),
            source: 'miniapp_open',
          }),
        }).catch(function () {});
      }

      var params = mergedParams;
      var postId = params.get('post_id');
      var chatId = params.get('chat_id');
      var userIdRaw = params.get('user_id');
      var userId =
        userIdRaw && String(userIdRaw).trim() ? String(userIdRaw).trim() : '';
      if (!userId) {
        var bidComments = getBridgeNumericUserId(user);
        if (bidComments != null) userId = String(bidComments);
      }
      var username = params.get('username');
      if (!username || !String(username).trim()) {
        username =
          [user.first_name, user.last_name].filter(Boolean).join(' ').trim() ||
          (user.username && String(user.username).trim()) ||
          'Гость';
      }
      var adminNameForReply =
        [user.first_name, user.last_name]
          .filter(Boolean)
          .map(function (s) {
            return String(s).trim();
          })
          .filter(Boolean)
          .join(' ') ||
        (user.username && String(user.username).trim()) ||
        (username && String(username).trim()) ||
        'Админ';
      var isAdmin = isAdminParamValue(params.get('admin'));
      function promoteAdminMode() {
        if (isAdmin) return false;
        isAdmin = true;
        params.set('admin', '1');
        mergedParams.set('admin', '1');
        return true;
      }

      var chAvatarEl = document.getElementById('chAvatar');
      var chNameEl = document.getElementById('chName');
      var countBadgeEl = document.getElementById('countBadge');
      var postPreviewTextEl = document.getElementById('postPreviewText');
      var postPreviewActionEl = document.getElementById('postPreviewAction');
      var postThumbEl = document.getElementById('postThumb');
      var postPreviewBtnEl = document.getElementById('postPreviewBtn');
      var postDetailOverlayEl = document.getElementById('postDetailOverlay');
      var postDetailTitleEl = document.getElementById('postDetailTitle');
      var postDetailTextEl = document.getElementById('postDetailText');
      var postThumbBadgeEl = document.getElementById('postThumbBadge');
      var postGalleryEl = document.getElementById('postGallery');
      var postGalleryTrackEl = document.getElementById('postGalleryTrack');
      var postGalleryCounterEl = document.getElementById('postGalleryCounter');
      var postGalleryDotsEl = document.getElementById('postGalleryDots');
      var postGalleryPrevEl = document.getElementById('postGalleryPrev');
      var postGalleryNextEl = document.getElementById('postGalleryNext');
      var postGalleryUrls = [];
      var postGalleryIndex = 0;
      var postGalleryRaf = 0;
      var postDetailCloseEl = document.getElementById('postDetailClose');
      var postDetailOpenChannelEl = document.getElementById('postDetailOpenChannel');
      var currentPostSnapshot = null;
      var postPreviewReady = false;
      var replyBannerEl = document.getElementById('replyBanner');
      var replyBannerNameEl = document.getElementById('replyBannerName');
      var replyBannerCloseEl = document.getElementById('replyBannerClose');
      var feedEl = document.getElementById('feed');
      var errEl = document.getElementById('err');
      var composerWrapEl = document.querySelector('#view-comments .composer-wrap');
      var commentsClosedBannerEl = document.getElementById('commentsClosedBanner');
      var inputEl = document.getElementById('input');
      var sendBtn = document.getElementById('sendBtn');
      var photoBtnEl = document.getElementById('photoBtn');
      var photoInputEl = document.getElementById('photoInput');
      var composerAttachmentsEl = document.getElementById('composerAttachments');
      var currentPostId = postId;
      var COMPOSER_INPUT_MAX_HEIGHT = 120;

      var knownIds = new Set();
      var lastCommentsEtag = null;
      var postCommentCount = null;
      var channelPostUrl = null;
      var replyContext = null; // { comment_id, username, post_id }
      var pendingPhotoFiles = [];
      var postRecoveryUiVisible = false;
      var postArchivedUiVisible = false;
      var postRecoveryInFlight = false;
      var postRecoveryAutoTried = false;
      var lastCommentsSnapshot = null;
      var commentsClosed = false;

      function applyCommentsClosedUi(closed, closedMessage) {
        commentsClosed = !!closed;
        if (composerWrapEl) {
          composerWrapEl.classList.toggle('is-comments-closed', commentsClosed);
        }
        if (commentsClosedBannerEl) {
          if (commentsClosed) {
            var textEl = commentsClosedBannerEl.querySelector('.comments-closed-text');
            if (textEl && closedMessage) {
              textEl.textContent = closedMessage;
            }
            commentsClosedBannerEl.removeAttribute('hidden');
          } else {
            commentsClosedBannerEl.setAttribute('hidden', '');
          }
        }
        if (commentsClosed) {
          if (typeof window.__miniappCloseEmojiPanel === 'function') window.__miniappCloseEmojiPanel();
          hideReplyBanner();
          clearComposerPhotos();
          clearComposerInput();
          if (inputEl) {
            inputEl.disabled = true;
            inputEl.placeholder = 'Комментарии временно закрыты';
          }
          if (sendBtn) sendBtn.disabled = true;
          if (photoBtnEl) photoBtnEl.disabled = true;
        } else {
          if (inputEl) {
            inputEl.disabled = false;
            inputEl.placeholder = 'Написать комментарий…';
          }
          if (photoBtnEl) photoBtnEl.disabled = false;
          updateSendEnabled();
        }
      }

      function setPostPreviewLink(url) {
        channelPostUrl = url && String(url).trim() ? String(url).trim() : null;
        if (!postPreviewBtnEl) return;
        if (channelPostUrl) {
          postPreviewBtnEl.classList.add('has-channel-link');
          if (postPreviewActionEl) postPreviewActionEl.textContent = 'В канале';
        } else {
          postPreviewBtnEl.classList.remove('has-channel-link');
          if (postPreviewActionEl) postPreviewActionEl.textContent = 'Подробнее';
        }
      }

      function setPostPreviewReady(ready) {
        postPreviewReady = !!ready;
        if (!postPreviewBtnEl) return;
        if (ready) {
          postPreviewBtnEl.classList.add('clickable');
          postPreviewBtnEl.removeAttribute('disabled');
        } else {
          postPreviewBtnEl.classList.remove('clickable');
          postPreviewBtnEl.setAttribute('disabled', 'disabled');
        }
      }

      function openExternalUrl(url) {
        if (!url) return false;
        try {
          var bridge = getWebAppBridge();
          if (bridge) {
            if (typeof bridge.openMaxLink === 'function') {
              bridge.openMaxLink(url);
              return true;
            }
            if (typeof bridge.openLink === 'function') {
              bridge.openLink(url);
              return true;
            }
          }
        } catch (err) {}
        try {
          var opened = window.open(url, '_blank', 'noopener,noreferrer');
          if (opened) return true;
        } catch (e2) {}
        window.location.href = url;
        return true;
      }

      function showPostDetailOverlay() {
        if (!postDetailOverlayEl || !currentPostSnapshot) return;
        var snap = currentPostSnapshot;
        if (postDetailTitleEl) {
          postDetailTitleEl.textContent = snap.channel_title || 'Пост канала';
        }
        if (postDetailTextEl) {
          postDetailTextEl.textContent =
            snap.text && snap.text.trim() ? normalizeDisplayText(snap.text) : 'Текст поста отсутствует';
        }
        renderPostGallery(snapshotPhotoUrls(snap));
        if (postDetailOpenChannelEl) {
          if (channelPostUrl) {
            postDetailOpenChannelEl.classList.remove('hidden');
          } else {
            postDetailOpenChannelEl.classList.add('hidden');
          }
        }
        postDetailOverlayEl.classList.remove('hidden');
        postDetailOverlayEl.classList.add('open');
        postDetailOverlayEl.setAttribute('aria-hidden', 'false');
        if (postGalleryTrackEl) postGalleryTrackEl.scrollLeft = 0;
      }

      function snapshotPhotoUrls(snap) {
        if (snap && Array.isArray(snap.photo_urls) && snap.photo_urls.length) return snap.photo_urls;
        return snap && snap.photo_url ? [snap.photo_url] : [];
      }

      function updatePostGalleryUi() {
        var n = postGalleryUrls.length;
        if (postGalleryCounterEl) {
          postGalleryCounterEl.textContent = n > 1 ? postGalleryIndex + 1 + ' / ' + n : '';
        }
        if (postGalleryDotsEl) {
          var dots = postGalleryDotsEl.children;
          for (var i = 0; i < dots.length; i++) {
            dots[i].classList.toggle('active', i === postGalleryIndex);
          }
        }
        if (postGalleryPrevEl) postGalleryPrevEl.classList.toggle('disabled', postGalleryIndex <= 0);
        if (postGalleryNextEl) postGalleryNextEl.classList.toggle('disabled', postGalleryIndex >= n - 1);
      }

      function scrollPostGalleryTo(idx) {
        if (!postGalleryTrackEl) return;
        var n = postGalleryUrls.length;
        var target = Math.max(0, Math.min(idx, n - 1));
        postGalleryTrackEl.scrollTo({
          left: target * postGalleryTrackEl.clientWidth,
          behavior: 'smooth',
        });
      }

      function renderPostGallery(urls) {
        if (!postGalleryEl || !postGalleryTrackEl) return;
        postGalleryUrls = urls || [];
        postGalleryIndex = 0;
        if (!postGalleryUrls.length) {
          postGalleryEl.hidden = true;
          postGalleryTrackEl.innerHTML = '';
          if (postGalleryDotsEl) postGalleryDotsEl.innerHTML = '';
          return;
        }
        postGalleryEl.hidden = false;
        postGalleryEl.classList.toggle('single', postGalleryUrls.length < 2);
        postGalleryTrackEl.innerHTML = postGalleryUrls
          .map(function (u, i) {
            return (
              '<img class="post-gallery-slide" draggable="false" data-idx="' + i + '" src="' + esc(u) +
              '" alt="Фото ' + (i + 1) + '"' + (i > 0 ? ' loading="lazy"' : '') + ' />'
            );
          })
          .join('');
        if (postGalleryDotsEl) {
          postGalleryDotsEl.innerHTML = postGalleryUrls
            .map(function () {
              return '<span class="post-gallery-dot"></span>';
            })
            .join('');
        }
        postGalleryTrackEl.scrollLeft = 0;
        updatePostGalleryUi();
      }

      if (postGalleryTrackEl && postGalleryTrackEl.dataset.bound !== '1') {
        postGalleryTrackEl.dataset.bound = '1';
        postGalleryTrackEl.addEventListener(
          'scroll',
          function () {
            if (postGalleryRaf) return;
            postGalleryRaf = requestAnimationFrame(function () {
              postGalleryRaf = 0;
              var w = postGalleryTrackEl.clientWidth || 1;
              var idx = Math.round(postGalleryTrackEl.scrollLeft / w);
              idx = Math.max(0, Math.min(idx, postGalleryUrls.length - 1));
              if (idx !== postGalleryIndex) {
                postGalleryIndex = idx;
                updatePostGalleryUi();
              }
            });
          },
          { passive: true },
        );
        postGalleryTrackEl.addEventListener('click', function (e) {
          var slide = e.target.closest ? e.target.closest('.post-gallery-slide') : null;
          if (!slide) return;
          openPhotoViewer(postGalleryUrls, Number(slide.getAttribute('data-idx')) || 0);
        });
        if (postGalleryPrevEl) {
          postGalleryPrevEl.addEventListener('click', function () {
            scrollPostGalleryTo(postGalleryIndex - 1);
          });
        }
        if (postGalleryNextEl) {
          postGalleryNextEl.addEventListener('click', function () {
            scrollPostGalleryTo(postGalleryIndex + 1);
          });
        }
      }

      function hidePostDetailOverlay() {
        if (!postDetailOverlayEl) return;
        postDetailOverlayEl.classList.add('hidden');
        postDetailOverlayEl.classList.remove('open');
        postDetailOverlayEl.setAttribute('aria-hidden', 'true');
      }

      function fetchChannelPostUrl() {
        var ids = resolveLookupIds();
        if (!ids.postId) return Promise.resolve(null);
        return apiFetch(
          '/api/post/' + encodeURIComponent(ids.postId) + '/channel-url' + postApiQuery(),
          { headers: miniappLookupHeaders() },
        )
          .then(function (r) {
            if (!r.ok) return null;
            return r.json();
          })
          .then(function (data) {
            var url = data && data.url && String(data.url).trim() ? String(data.url).trim() : null;
            if (url) {
              setPostPreviewLink(url);
            }
            return url;
          })
          .catch(function () {
            return null;
          });
      }

      function openChannelPost() {
        if (!postPreviewReady) return;
        function afterUrl(url) {
          if (url && openExternalUrl(url)) {
            hidePostDetailOverlay();
            return;
          }
          showPostDetailOverlay();
        }
        if (channelPostUrl) {
          afterUrl(channelPostUrl);
          return;
        }
        fetchChannelPostUrl().then(afterUrl);
      }

      function setErr(msg, fallback) {
        errEl.textContent = msg ? formatUserError(msg, fallback || 'Не удалось выполнить действие. Попробуйте ещё раз.') : '';
      }

      function setPostRecoveryStatus(text, isError) {
        var statusEl = document.getElementById('postRecoveryStatus');
        if (!statusEl) return;
        var shown = text || '';
        if (isError) {
          shown = formatUserError(text, 'Не удалось восстановить пост. Попробуйте ещё раз.');
        }
        statusEl.textContent = shown;
        statusEl.classList.toggle('is-error', !!isError);
      }

      function showPostRecoveryCard() {
        if (!feedEl) return;
        postRecoveryUiVisible = true;
        setErr('');
        if (composerWrapEl) composerWrapEl.style.display = 'none';
        if (replyBannerEl) hideReplyBanner();
        feedEl.innerHTML =
          '<div class="post-missing-card">' +
          '<img class="post-missing-illustration" src="/miniapp/assets/post-missing-max.png" alt="Грустный MAX ищет пост" />' +
          
          '<div class="post-missing-title">Упс, что я не найду данный пост, эх опять этот МАКС.</div>' +
          '<div class="post-missing-text">Нажмите «Обновить», и я попробую вернуть кнопку именно для этого поста. Без общей паники и системных страшилок.</div>' +
          '<button type="button" class="post-missing-refresh" id="postRecoveryRefreshBtn">Обновить</button>' +
          '<div class="post-missing-status" id="postRecoveryStatus"></div>' +
          '</div>';
        var btn = document.getElementById('postRecoveryRefreshBtn');
        if (btn && btn.dataset.bound !== '1') {
          btn.dataset.bound = '1';
          btn.addEventListener('click', refreshMissingPost);
        }
      }

      function hidePostRecoveryCard() {
        if (!postRecoveryUiVisible) return;
        postRecoveryUiVisible = false;
        if (composerWrapEl && !commentsClosed) composerWrapEl.style.display = '';
      }

      function showArchivedPage(ttlDays) {
        if (postArchivedUiVisible) return;
        postArchivedUiVisible = true;
        document.body.style.overflow = 'hidden';

        var main = document.querySelector('.app-container, .comments-wrap, main, #app');
        if (main) main.style.display = 'none';

        var loader = document.querySelector('.loader, #loader, .loading');
        if (loader) loader.style.display = 'none';

        var days = ttlDays || 21;
        var el = document.createElement('div');
        el.id = 'archived-page';
        el.innerHTML =
          '<div class="arc-wrap">' +
          '<div class="arc-dino" aria-hidden="true">' +
          '<svg width="120" height="120" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">' +
          '<ellipse cx="60" cy="110" rx="36" ry="6" fill="rgba(255,255,255,0.04)"/>' +
          '<rect x="44" y="72" width="16" height="30" rx="4" fill="#444441"/>' +
          '<rect x="44" y="72" width="16" height="7" rx="2" fill="#2C2C2A"/>' +
          '<text x="52" y="84" text-anchor="middle" fill="rgba(255,255,255,0.3)" font-size="9" font-family="system-ui" letter-spacing="0.05em" font-weight="500">R.I.P</text>' +
          '<text x="52" y="93" text-anchor="middle" fill="rgba(255,255,255,0.2)" font-size="7" font-family="system-ui">пост</text>' +
          '<ellipse cx="50" cy="32" rx="18" ry="14" fill="#1D9E75"/>' +
          '<ellipse cx="64" cy="26" rx="10" ry="8" fill="#1D9E75"/>' +
          '<circle cx="69" cy="22" r="3" fill="#1D9E75"/>' +
          '<ellipse cx="32" cy="44" rx="5" ry="3" fill="#0F6E56" transform="rotate(-30 32 44)"/>' +
          '<ellipse cx="42" cy="48" rx="5" ry="3" fill="#0F6E56" transform="rotate(-20 42 48)"/>' +
          '<circle cx="68" cy="20" r="2" fill="#04342C"/>' +
          '<path d="M70 24 L74 22 L72 26" fill="#5DCAA5"/>' +
          '<circle cx="47" cy="8" r="4" fill="rgba(93,202,165,0.2)"/>' +
          '<circle cx="60" cy="4" r="3" fill="rgba(93,202,165,0.15)"/>' +
          '<circle cx="37" cy="12" r="2.5" fill="rgba(93,202,165,0.15)"/>' +
          '<path d="M62 36 Q66 40 62 44" stroke="#0F6E56" stroke-width="2.5" stroke-linecap="round" fill="none"/>' +
          '</svg>' +
          '</div>' +
          '<div class="arc-badge">' +
          days +
          ' день — и всё</div>' +
          '<h2 class="arc-title">Пост устарел и удалён</h2>' +
          '<p class="arc-desc">' +
          'Комментарии живут&nbsp;' +
          days +
          '&nbsp;недели, потом уходят<br>' +
          'в лучший мир. Этот пост уже не&nbsp;с&nbsp;нами.' +
          '</p>' +
          '<div class="arc-stats">' +
          '<div class="arc-stat"><span class="arc-num">' +
          days +
          '</span><span class="arc-lbl">дней хранится</span></div>' +
          '<div class="arc-stat"><span class="arc-num">∞</span><span class="arc-lbl">новых постов</span></div>' +
          '<div class="arc-stat"><span class="arc-num">0</span><span class="arc-lbl">шансов вернуть</span></div>' +
          '</div>' +
          '<button type="button" class="arc-btn" id="archivedBackBtn">' + miniIcon('arrowLeft') + ' Вернуться назад</button>' +
          '</div>';
        document.body.appendChild(el);
        var backBtn = document.getElementById('archivedBackBtn');
        if (backBtn) {
          backBtn.addEventListener('click', function () {
            window.history.back();
          });
        }
      }

      function refreshMissingPost() {
        return recoverMissingPost({ fromCard: true });
      }

      function recoverMissingPost(options) {
        options = options || {};
        var fromCard = !!options.fromCard;
        if (postRecoveryInFlight) return Promise.resolve(false);
        var btn = document.getElementById('postRecoveryRefreshBtn');
        var ids = resolveLookupIds();
        if (!ids.postId) {
          if (fromCard) {
            setPostRecoveryStatus(
              'Не удалось определить пост. Откройте комментарии ещё раз из кнопки под публикацией.',
              true,
            );
          } else {
            setErr('Не удалось определить пост');
          }
          return Promise.resolve(false);
        }

        postRecoveryInFlight = true;
        postRecoveryAutoTried = true;
        if (btn) {
          btn.disabled = true;
          btn.textContent = 'Обновляю…';
        }
        if (fromCard) {
          setPostRecoveryStatus('Пинаю MAX аккуратно, чтобы вернуть именно этот пост…', false);
        } else {
          postPreviewTextEl.textContent = 'Ищу пост в канале…';
        }

        return apiFetch('/api/post/' + encodeURIComponent(ids.postId) + '/refresh' + postApiQuery(), {
          method: 'POST',
          headers: Object.assign({ 'Content-Type': 'application/json' }, miniappLookupHeaders()),
        })
          .then(function (r) {
            return parseApiJsonResponse(r).then(function (j) {
              if (!r.ok) {
                throw new Error(
                  (j && j.error) ||
                    (r.status === 404
                      ? 'Пост пока прячется. Дайте MAX секунду и нажмите ещё раз.'
                      : 'Не получилось обновить пост'),
                );
              }
              return j || {};
            });
          })
          .then(function (data) {
            if (data.post_id && data.post_id !== postId) {
              postId = data.post_id;
              currentPostId = data.post_id;
            }
            if (data.chat_id) {
              chatId = String(data.chat_id);
              params.set('chat_id', chatId);
              mergedParams.set('chat_id', chatId);
            }
            if (data.message_mid) {
              params.set('message_mid', String(data.message_mid));
              mergedParams.set('message_mid', String(data.message_mid));
            }
            if (fromCard) {
              setPostRecoveryStatus('Нашёл следы поста, перезагружаю страницу комментариев…', false);
            } else {
              postPreviewTextEl.textContent = 'Нашёл пост, открываю комментарии…';
            }
            return loadPost({ allowAutoRecover: false }).then(function (ok) {
              if (!ok) {
                throw new Error('Почти получилось, но пост ещё не прогрузился. Нажмите «Обновить» ещё раз.');
              }
              if (fromCard) {
                return loadComments(true).then(function () {
                  return true;
                });
              }
              return true;
            });
          })
          .catch(function (e) {
            if (fromCard) {
              setPostRecoveryStatus(e, true);
            }
            return false;
          })
          .finally(function () {
            postRecoveryInFlight = false;
            if (btn) {
              btn.disabled = false;
              btn.textContent = 'Обновить';
            }
          });
      }

      function resizeComposerInput() {
        if (!inputEl) return;
        inputEl.style.height = 'auto';
        var next = Math.min(inputEl.scrollHeight, COMPOSER_INPUT_MAX_HEIGHT);
        inputEl.style.height = Math.max(44, next) + 'px';
        inputEl.style.overflowY = inputEl.scrollHeight > COMPOSER_INPUT_MAX_HEIGHT ? 'auto' : 'hidden';
      }

      function clearComposerInput() {
        if (!inputEl) return;
        inputEl.value = '';
        resizeComposerInput();
      }

      function updateSendEnabled() {
        var hasText = !!inputEl.value.trim();
        var hasPhotos = pendingPhotoFiles.length > 0;
        sendBtn.disabled = !hasText && !hasPhotos;
      }

      if (!postId) {
        setErr('Не удалось определить пост');
        return;
      }
      if (!chatId) {
        setErr('Не удалось определить канал');
        return;
      }
      if (!userId || !String(userId).trim()) {
        setErr('Войдите через MAX или Telegram');
        return;
      }

      function esc(s) {
        return String(s)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      }

      /** NFKC: superscript/subscript digits etc. -> normal ASCII so system font does not look broken. */
      function normalizeDisplayText(s) {
        if (s == null) return '';
        try {
          return String(s).normalize('NFKC');
        } catch (_) {
          return String(s);
        }
      }

      function escDisplay(s) {
        return esc(normalizeDisplayText(s));
      }

      function cssEsc(s) {
        var v = String(s);
        if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
          return CSS.escape(v);
        }
        return v.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
      }

      function initials(name) {
        var t = String(name || '').trim();
        if (!t) return '?';
        var parts = t.split(/\s+/);
        if (parts.length >= 2) {
          return (parts[0][0] + parts[1][0]).toUpperCase();
        }
        return t.slice(0, 2).toUpperCase();
      }

      var currentUserPhotoUrl = getBridgeUserPhotoUrl(user);

      function setAvatarEl(el, photoUrl, fallbackName) {
        if (!el) return;
        var url = photoUrl && String(photoUrl).trim();
        if (url) {
          el.innerHTML = '<img src="' + esc(url) + '" alt="" />';
        } else {
          el.textContent = initials(fallbackName);
        }
      }

      function avatarBlockHtml(photoUrl, fallbackName) {
        var url = photoUrl && String(photoUrl).trim();
        if (url) {
          return '<img src="' + esc(url) + '" alt="" />';
        }
        return esc(initials(fallbackName));
      }

      /**
       * Comment photos are only ever our own uploads. Anything else (external host) is not rendered:
       * an <img> to a foreign URL would leak every viewer's IP / User-Agent to its owner.
       */
      function isTrustedPhotoUrl(u) {
        if (/^\/miniapp\/uploads\/[A-Za-z0-9._%-]+$/.test(u)) return true;
        try {
          var parsed = new URL(u, location.origin);
          return (
            parsed.origin === location.origin &&
            /^\/miniapp\/uploads\/[A-Za-z0-9._%-]+$/.test(parsed.pathname) &&
            !parsed.search &&
            !parsed.hash
          );
        } catch (e) {
          return false;
        }
      }

      function normalizePhotoUrls(value) {
        if (!Array.isArray(value)) return [];
        var out = [];
        value.forEach(function (v) {
          if (typeof v !== 'string') return;
          var t = v.trim();
          if (!t || !isTrustedPhotoUrl(t)) return;
          out.push(t);
        });
        return out.slice(0, 10);
      }

      function buildMediaGridHtml(photoUrls) {
        var urls = normalizePhotoUrls(photoUrls);
        if (!urls.length) return '';
        var imgs = urls
          .map(function (u) {
            return '<img class="media-zoomable" src="' + esc(u) + '" alt="Фото" loading="lazy" />';
          })
          .join('');
        return '<div class="media-grid">' + imgs + '</div>';
      }

      var photoViewerOverlayEl = document.getElementById('photoViewerOverlay');
      var photoViewerImgEl = document.getElementById('photoViewerImg');
      var photoViewerCloseEl = document.getElementById('photoViewerClose');
      var photoViewerPrevEl = document.getElementById('photoViewerPrev');
      var photoViewerNextEl = document.getElementById('photoViewerNext');
      var photoViewerCounterEl = document.getElementById('photoViewerCounter');
      var photoViewerUrls = [];
      var photoViewerIndex = 0;

      function photoViewerSrc(img) {
        return (img && (img.getAttribute('src') || img.src || '')).trim();
      }

      function collectZoomableUrls(container) {
        if (!container) return [];
        var out = [];
        container.querySelectorAll('img.media-zoomable').forEach(function (img) {
          var s = photoViewerSrc(img);
          if (s) out.push(s);
        });
        return out;
      }

      function updatePhotoViewerUi() {
        if (!photoViewerImgEl) return;
        photoViewerImgEl.src = photoViewerUrls[photoViewerIndex] || '';
        var multi = photoViewerUrls.length > 1;
        if (photoViewerPrevEl) photoViewerPrevEl.classList.toggle('hidden', !multi);
        if (photoViewerNextEl) photoViewerNextEl.classList.toggle('hidden', !multi);
        if (photoViewerCounterEl) {
          if (multi) {
            photoViewerCounterEl.textContent =
              photoViewerIndex + 1 + ' / ' + photoViewerUrls.length;
            photoViewerCounterEl.classList.remove('hidden');
          } else {
            photoViewerCounterEl.textContent = '';
            photoViewerCounterEl.classList.add('hidden');
          }
        }
      }

      function openPhotoViewer(urls, startIndex) {
        if (!photoViewerOverlayEl || !photoViewerImgEl) return;
        var list = (urls || []).filter(function (u) {
          return typeof u === 'string' && u.trim();
        });
        if (!list.length) return;
        photoViewerUrls = list;
        photoViewerIndex = Math.max(0, Math.min(startIndex || 0, list.length - 1));
        updatePhotoViewerUi();
        photoViewerOverlayEl.classList.remove('hidden');
        photoViewerOverlayEl.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
      }

      function closePhotoViewer() {
        if (!photoViewerOverlayEl) return;
        photoViewerOverlayEl.classList.add('hidden');
        photoViewerOverlayEl.setAttribute('aria-hidden', 'true');
        photoViewerUrls = [];
        photoViewerIndex = 0;
        if (photoViewerImgEl) photoViewerImgEl.removeAttribute('src');
        document.body.style.overflow = '';
      }

      function shiftPhotoViewer(delta) {
        if (photoViewerUrls.length < 2) return;
        photoViewerIndex =
          (photoViewerIndex + delta + photoViewerUrls.length) % photoViewerUrls.length;
        updatePhotoViewerUi();
      }

      function openPhotoViewerFromImg(img) {
        if (!img) return;
        var grid = img.closest('.media-grid');
        var urls = collectZoomableUrls(grid || img.parentElement);
        var idx = urls.indexOf(photoViewerSrc(img));
        openPhotoViewer(urls, idx >= 0 ? idx : 0);
      }

      if (photoViewerOverlayEl && photoViewerOverlayEl.dataset.bound !== '1') {
        photoViewerOverlayEl.dataset.bound = '1';
        if (photoViewerCloseEl) {
          photoViewerCloseEl.addEventListener('click', function (e) {
            e.stopPropagation();
            closePhotoViewer();
          });
        }
        if (photoViewerPrevEl) {
          photoViewerPrevEl.addEventListener('click', function (e) {
            e.stopPropagation();
            shiftPhotoViewer(-1);
          });
        }
        if (photoViewerNextEl) {
          photoViewerNextEl.addEventListener('click', function (e) {
            e.stopPropagation();
            shiftPhotoViewer(1);
          });
        }
        photoViewerOverlayEl.addEventListener('click', function (e) {
          if (
            e.target === photoViewerOverlayEl ||
            (e.target.classList && e.target.classList.contains('photo-viewer-stage'))
          ) {
            closePhotoViewer();
          }
        });
        if (photoViewerImgEl) {
          photoViewerImgEl.addEventListener('click', function (e) {
            e.stopPropagation();
          });
        }
        var pvTouch = null;
        photoViewerOverlayEl.addEventListener(
          'touchstart',
          function (e) {
            if (photoViewerUrls.length < 2 || e.touches.length !== 1) {
              pvTouch = null;
              return;
            }
            pvTouch = { x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0 };
            if (photoViewerImgEl) photoViewerImgEl.style.transition = 'none';
          },
          { passive: true },
        );
        photoViewerOverlayEl.addEventListener(
          'touchmove',
          function (e) {
            if (!pvTouch || !photoViewerImgEl) return;
            var t = e.touches[0];
            pvTouch.dx = t.clientX - pvTouch.x;
            if (Math.abs(pvTouch.dx) > Math.abs(t.clientY - pvTouch.y)) {
              photoViewerImgEl.style.transform = 'translateX(' + pvTouch.dx + 'px)';
            }
          },
          { passive: true },
        );
        function endPhotoViewerSwipe() {
          if (!pvTouch) return;
          var dx = pvTouch.dx;
          pvTouch = null;
          if (!photoViewerImgEl) return;
          photoViewerImgEl.style.transition = 'transform 0.2s ease, opacity 0.2s ease';
          photoViewerImgEl.style.transform = '';
          if (Math.abs(dx) > 60) {
            shiftPhotoViewer(dx < 0 ? 1 : -1);
            photoViewerImgEl.style.opacity = '0';
            requestAnimationFrame(function () {
              photoViewerImgEl.style.opacity = '1';
            });
          }
        }
        photoViewerOverlayEl.addEventListener('touchend', endPhotoViewerSwipe, { passive: true });
        photoViewerOverlayEl.addEventListener('touchcancel', endPhotoViewerSwipe, { passive: true });
        document.addEventListener('keydown', function (e) {
          if (!photoViewerOverlayEl || photoViewerOverlayEl.classList.contains('hidden')) return;
          if (e.key === 'Escape') closePhotoViewer();
          if (e.key === 'ArrowLeft') shiftPhotoViewer(-1);
          if (e.key === 'ArrowRight') shiftPhotoViewer(1);
        });
      }

      if (feedEl && feedEl.dataset.photoViewerBound !== '1') {
        feedEl.dataset.photoViewerBound = '1';
        feedEl.addEventListener('click', function (e) {
          var img = e.target.closest('.media-grid img.media-zoomable');
          if (!img) return;
          e.preventDefault();
          e.stopPropagation();
          openPhotoViewerFromImg(img);
        });
      }


      var clientCardOverlayEl = document.getElementById('clientCardOverlay');
      var clientCardBodyEl = document.getElementById('clientCardBody');
      var clientCardCloseEl = document.getElementById('clientCardClose');
      var clientCardToken = 0;

      function ccDate(iso) {
        var d = iso ? new Date(iso) : null;
        if (!d || isNaN(d.getTime())) return '';
        return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
      }

      function ccAgo(iso) {
        var d = iso ? new Date(iso) : null;
        if (!d || isNaN(d.getTime())) return '';
        var days = Math.floor((Date.now() - d.getTime()) / 86400000);
        if (days < 1) return 'сегодня';
        if (days === 1) return 'вчера';
        if (days < 31) return days + ' ' + pluralRu(days, 'день', 'дня', 'дней') + ' назад';
        var months = Math.floor(days / 30.4);
        if (months < 12) return months + ' ' + pluralRu(months, 'месяц', 'месяца', 'месяцев') + ' назад';
        var years = Math.floor(days / 365);
        return years + ' ' + pluralRu(years, 'год', 'года', 'лет') + ' назад';
      }

      function ccHeroHtml(name, username, avatarUrl, uid, chipsHtml) {
        var shown = name || 'Клиент';
        var avatar = avatarUrl
          ? '<img src="' + esc(avatarUrl) + '" alt="" />'
          : esc(initials(shown));
        return (
          '<div class="cc-hero" style="--h:' + nameHue(shown) + '">' +
          '<button type="button" class="cc-avatar' + (avatarUrl ? ' zoomable' : '') + '" id="ccAvatar"' +
          (avatarUrl ? ' data-photo="' + esc(avatarUrl) + '" aria-label="Открыть фото"' : ' tabindex="-1"') +
          '>' + avatar + '</button>' +
          '<div class="cc-name">' + escDisplay(shown) + '</div>' +
          (username ? '<div class="cc-username">@' + esc(username) + '</div>' : '') +
          (chipsHtml ? '<div class="cc-chips">' + chipsHtml + '</div>' : '') +
          '</div>'
        );
      }

      function ccRowHtml(icon, tone, label, value, sub, actionsHtml, muted) {
        return (
          '<div class="cc-row">' +
          '<div class="cc-row-ic' + (tone ? ' ' + tone : '') + '">' + miniIcon(icon) + '</div>' +
          '<div class="cc-row-body">' +
          '<div class="cc-row-label">' + esc(label) + '</div>' +
          '<div class="cc-row-value' + (muted ? ' muted' : '') + '">' + value + '</div>' +
          (sub ? '<div class="cc-row-sub">' + esc(sub) + '</div>' : '') +
          '</div>' +
          (actionsHtml ? '<div class="cc-row-actions">' + actionsHtml + '</div>' : '') +
          '</div>'
        );
      }

      function ccPostHtml(p) {
        var thumb = p.photo_url
          ? '<img src="' + esc(p.photo_url) + '" alt="" loading="lazy" />'
          : miniIcon('image');
        var n = p.comments_count || 0;
        return (
          '<div class="cc-item' + (p.is_booking ? ' booking' : '') + '">' +
          '<div class="cc-item-thumb">' + thumb + '</div>' +
          '<div class="cc-item-body">' +
          '<div class="cc-item-title">' + escDisplay(p.title || 'Пост') + '</div>' +
          '<div class="cc-item-meta">' +
          (p.is_booking
            ? '<span class="cc-tag booking">Бронь</span>'
            : '<span class="cc-tag">Комментарий</span>') +
          '<span>' + esc(ccDate(p.first_comment_at)) + '</span>' +
          (n > 1 ? '<span>' + n + ' ' + pluralRu(n, 'сообщение', 'сообщения', 'сообщений') + '</span>' : '') +
          '</div>' +
          (p.last_comment_text ? '<div class="cc-item-quote">«' + escDisplay(p.last_comment_text) + '»</div>' : '') +
          '</div>' +
          '</div>'
        );
      }

      function renderClientCard(d) {
        var chips = '';
        if (d.is_owner) chips += '<span class="cc-chip accent">' + miniIcon('shield') + 'Владелец</span>';
        else if (d.is_admin) chips += '<span class="cc-chip accent">' + miniIcon('shield') + 'Админ</span>';
        var src = d.source === 'telegram' ? 'Telegram' : d.source === 'vk' ? 'ВКонтакте' : 'MAX';
        chips += '<span class="cc-chip">' + esc(src) + '</span>';
        chips += '<span class="cc-chip">ID ' + esc(String(d.user_id)) + '</span>';

        var phoneActions = d.phone
          ? '<button type="button" class="cc-icon-btn" data-cc-copy="' + esc(d.phone) + '" aria-label="Скопировать номер">' + miniIcon('copy') + '</button>' +
            '<a class="cc-icon-btn" href="tel:' + esc(d.phone) + '" aria-label="Позвонить">' + miniIcon('phone') + '</a>'
          : '';
        var rows = ccRowHtml(
          'phone', 'teal', 'Телефон',
          d.phone ? esc(d.phone) : 'Не указан',
          d.phone ? '' : 'Клиент ещё не делился номером с ботом',
          phoneActions, !d.phone
        );
        if (d.subscribed_at) {
          rows += ccRowHtml('calendar', '', 'Подписан на канал', esc(ccDate(d.subscribed_at)), ccAgo(d.subscribed_at), '', false);
        } else {
          rows += ccRowHtml(
            'calendar', '', 'Подписан на канал', 'Нет данных',
            d.first_seen_at ? 'В комментариях с ' + ccDate(d.first_seen_at) : '', '', true
          );
        }
        if (d.last_activity_at) {
          rows += ccRowHtml('activity', '', 'Последняя активность', esc(ccDate(d.last_activity_at)), ccAgo(d.last_activity_at), '', false);
        }

        var st = d.stats || {};
        var stats =
          '<div class="cc-stats">' +
          '<div class="cc-stat hl"><b>' + (st.bookings || 0) + '</b><span>' + pluralRu(st.bookings || 0, 'бронь', 'брони', 'броней') + '</span></div>' +
          '<div class="cc-stat"><b>' + (st.posts || 0) + '</b><span>' + pluralRu(st.posts || 0, 'товар', 'товара', 'товаров') + '</span></div>' +
          '<div class="cc-stat"><b>' + (st.comments || 0) + '</b><span>' + pluralRu(st.comments || 0, 'комментарий', 'комментария', 'комментариев') + '</span></div>' +
          '</div>';

        var posts = Array.isArray(d.posts) ? d.posts : [];
        var list = posts.length
          ? '<div class="cc-list">' + posts.map(ccPostHtml).join('') + '</div>'
          : '<div class="cc-empty">Пока нет комментариев к товарам</div>';

        clientCardBodyEl.innerHTML =
          ccHeroHtml(d.name, d.username, d.avatar_url, d.user_id, chips) +
          stats +
          '<div class="cc-section-title">Контакты</div><div class="cc-info">' + rows + '</div>' +
          '<div class="cc-section-title">Брони и товары</div>' + list;
      }

      function closeClientCard() {
        if (!clientCardOverlayEl) return;
        clientCardToken++;
        clientCardOverlayEl.classList.add('hidden');
        clientCardOverlayEl.classList.remove('open');
        clientCardOverlayEl.setAttribute('aria-hidden', 'true');
      }

      function openClientCard(clientId, nameHint, avatarHint) {
        if (!isAdmin || !clientCardOverlayEl || !clientCardBodyEl) return;
        var token = ++clientCardToken;
        clientCardBodyEl.innerHTML =
          ccHeroHtml(nameHint, '', avatarHint, clientId, '') +
          '<div class="cc-skel"></div><div class="cc-skel"></div><div class="cc-skel"></div>';
        clientCardOverlayEl.classList.remove('hidden');
        clientCardOverlayEl.classList.add('open');
        clientCardOverlayEl.setAttribute('aria-hidden', 'false');
        var ids = resolveLookupIds();
        var url =
          '/api/client-card?user_id=' + encodeURIComponent(String(userId || '')) +
          '&client_id=' + encodeURIComponent(String(clientId)) +
          '&chat_id=' + encodeURIComponent(String(ids.chatId || chatId || '')) +
          (inTelegram ? '&platform=telegram' : '');
        apiFetch(url, { headers: miniappLookupHeaders() })
          .then(function (r) {
            return r.json().then(
              function (j) { return { ok: r.ok, status: r.status, data: j }; },
              function () { return { ok: false, status: r.status, data: null }; }
            );
          })
          .then(function (res) {
            if (token !== clientCardToken) return;
            if (res.ok && res.data) {
              renderClientCard(res.data);
              return;
            }
            var msg =
              res.status === 403
                ? 'Карточка клиента доступна только администраторам канала'
                : res.status === 404
                  ? 'Клиент не найден'
                  : 'Не удалось загрузить карточку. Попробуйте ещё раз';
            clientCardBodyEl.innerHTML =
              ccHeroHtml(nameHint, '', avatarHint, clientId, '') +
              '<div class="cc-error">' + esc(msg) + '</div>';
          })
          .catch(function () {
            if (token !== clientCardToken) return;
            clientCardBodyEl.innerHTML =
              ccHeroHtml(nameHint, '', avatarHint, clientId, '') +
              '<div class="cc-error">Не удалось загрузить карточку. Проверьте соединение</div>';
          });
      }

      function copyClientPhone(phone) {
        function done() { showToast('Номер скопирован'); }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(phone).then(done, function () { showToast('Не удалось скопировать'); });
          return;
        }
        try {
          var ta = document.createElement('textarea');
          ta.value = phone;
          ta.style.cssText = 'position:fixed;opacity:0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
          done();
        } catch (e) {
          showToast('Не удалось скопировать');
        }
      }

      if (clientCardOverlayEl && clientCardOverlayEl.dataset.bound !== '1') {
        clientCardOverlayEl.dataset.bound = '1';
        clientCardOverlayEl.addEventListener('click', function (e) {
          if (e.target === clientCardOverlayEl) {
            closeClientCard();
            return;
          }
          var copyBtn = e.target.closest ? e.target.closest('[data-cc-copy]') : null;
          if (copyBtn) {
            copyClientPhone(copyBtn.getAttribute('data-cc-copy'));
            return;
          }
          var av = e.target.closest ? e.target.closest('#ccAvatar') : null;
          if (av && av.getAttribute('data-photo')) {
            openPhotoViewer([av.getAttribute('data-photo')], 0);
          }
        });
        if (clientCardCloseEl) clientCardCloseEl.addEventListener('click', closeClientCard);
        document.addEventListener('keydown', function (e) {
          if (e.key === 'Escape' && clientCardOverlayEl.classList.contains('open')) closeClientCard();
        });
      }

      if (feedEl && feedEl.dataset.clientCardBound !== '1') {
        feedEl.dataset.clientCardBound = '1';
        var onClientAvatar = function (e) {
          var av = e.target.closest ? e.target.closest('.av-clickable[data-client-id]') : null;
          if (!av) return;
          if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          e.stopPropagation();
          openClientCard(
            av.getAttribute('data-client-id'),
            av.getAttribute('data-client-name') || '',
            av.getAttribute('data-client-avatar') || ''
          );
        };
        feedEl.addEventListener('click', onClientAvatar);
        feedEl.addEventListener('keydown', onClientAvatar);
      }

      function renderComposerAttachments() {
        if (!composerAttachmentsEl) return;
        if (!pendingPhotoFiles.length) {
          composerAttachmentsEl.classList.remove('show');
          composerAttachmentsEl.innerHTML = '';
          return;
        }
        composerAttachmentsEl.classList.add('show');
        composerAttachmentsEl.innerHTML = pendingPhotoFiles
          .map(function (item, idx) {
            return (
              '<div class="composer-attachment">' +
              '<img class="media-zoomable" src="' +
              esc(item.previewUrl) +
              '" alt="Фото ' +
              (idx + 1) +
              '" />' +
              '<button type="button" data-remove-photo="' +
              idx +
              '" aria-label="Удалить фото">' + miniIcon('x') + '</button>' +
              '</div>'
            );
          })
          .join('');
      }

      function clearComposerPhotos() {
        pendingPhotoFiles.forEach(function (item) {
          try {
            URL.revokeObjectURL(item.previewUrl);
          } catch (_) {}
        });
        pendingPhotoFiles = [];
        if (photoInputEl) photoInputEl.value = '';
        renderComposerAttachments();
      }

      var UPLOAD_IMAGE_MAX_SIDE = 2048;
      var UPLOAD_IMAGE_JPEG_QUALITY = 0.85;
      var UPLOAD_IMAGE_SKIP_BYTES = 800 * 1024;

      /**
       * Мобильные фото 3–10 МБ не проходят серверный лимит 8 МБ и долго грузятся
       * на слабой сети — ужимаем через canvas. GIF не трогаем (анимация),
       * при любой ошибке уходит исходник.
       */
      function prepareImageFileForUpload(file) {
        return new Promise(function (resolve) {
          function done(f) {
            if (!f) {
              resolve(null);
              return;
            }
            resolve({ file: f, previewUrl: URL.createObjectURL(f) });
          }
          try {
            if (!file || !file.type || file.type.indexOf('image/') !== 0) {
              resolve(null);
              return;
            }
            if (file.type === 'image/gif' || file.size <= UPLOAD_IMAGE_SKIP_BYTES) {
              done(file);
              return;
            }
            if (typeof Image === 'undefined') {
              done(file);
              return;
            }
            var objectUrl = URL.createObjectURL(file);
            var img = new Image();
            img.onload = function () {
              try {
                var w = img.naturalWidth || img.width;
                var h = img.naturalHeight || img.height;
                URL.revokeObjectURL(objectUrl);
                if (!w || !h) {
                  done(file);
                  return;
                }
                var scale = Math.min(1, UPLOAD_IMAGE_MAX_SIDE / Math.max(w, h));
                if (scale >= 1 && file.size <= 2 * 1024 * 1024) {
                  done(file);
                  return;
                }
                var cw = Math.max(1, Math.round(w * scale));
                var ch = Math.max(1, Math.round(h * scale));
                var canvas = document.createElement('canvas');
                canvas.width = cw;
                canvas.height = ch;
                var ctx = canvas.getContext('2d');
                if (!ctx) {
                  done(file);
                  return;
                }
                ctx.drawImage(img, 0, 0, cw, ch);
                canvas.toBlob(
                  function (blob) {
                    if (!blob || blob.size >= file.size) {
                      done(file);
                      return;
                    }
                    var base = String(file.name || 'photo').replace(/\.[A-Za-z0-9]+$/, '');
                    var out = blob;
                    try {
                      if (typeof File === 'function') {
                        out = new File([blob], base + '.jpg', { type: 'image/jpeg' });
                      }
                    } catch (eFile) {}
                    done(out);
                  },
                  'image/jpeg',
                  UPLOAD_IMAGE_JPEG_QUALITY,
                );
              } catch (eInner) {
                done(file);
              }
            };
            img.onerror = function () {
              URL.revokeObjectURL(objectUrl);
              done(file);
            };
            img.src = objectUrl;
          } catch (eOuter) {
            done(file);
          }
        });
      }

      resizeComposerInput();

      function pluralRu(n, one, few, many) {
        var m10 = n % 10;
        var m100 = n % 100;
        if (m10 === 1 && m100 !== 11) return one;
        if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
        return many;
      }

      function updateBadgeFromCount(n) {
        var v = typeof n === 'number' && n >= 0 ? n : knownIds.size;
        countBadgeEl.textContent =
          v === 0
            ? 'Пока без комментариев'
            : v + ' ' + pluralRu(v, 'комментарий', 'комментария', 'комментариев');
      }

      function emptyFeedHtml() {
        return (
          '<div class="feed-empty">' +
          '<div class="feed-empty-icon" aria-hidden="true">' +
          miniIcon('messages') +
          '</div>' +
          '<div class="feed-empty-title">Пока нет комментариев</div>' +
          '<div class="feed-empty-sub">Начните обсуждение первым — напишите комментарий ниже</div>' +
          '</div>'
        );
      }

      /** Подряд идущие сообщения одного автора (до 5 минут) визуально склеиваются в серию. */
      var GROUP_WINDOW_MS = 5 * 60 * 1000;
      var regroupQueued = false;

      function regroupFeed() {
        regroupQueued = false;
        if (!feedEl) return;
        var groups = feedEl.querySelectorAll('.comment-group');
        var prev = null;
        for (var i = 0; i < groups.length; i++) {
          var g = groups[i];
          g.classList.remove('grp-cont', 'grp-more');
          var isUser = !!g.querySelector('.msg-user');
          if (
            isUser &&
            prev &&
            g.previousElementSibling === prev &&
            !prev.classList.contains('has-channel-reply') &&
            prev.getAttribute('data-author') &&
            prev.getAttribute('data-author') === g.getAttribute('data-author') &&
            prev.getAttribute('data-date-key') === g.getAttribute('data-date-key') &&
            Math.abs(Number(g.getAttribute('data-ts')) - Number(prev.getAttribute('data-ts'))) <= GROUP_WINDOW_MS
          ) {
            g.classList.add('grp-cont');
            prev.classList.add('grp-more');
          }
          prev = isUser ? g : null;
        }
      }

      function scheduleRegroup() {
        if (regroupQueued) return;
        regroupQueued = true;
        window.requestAnimationFrame(regroupFeed);
      }

      if (feedEl && typeof MutationObserver === 'function') {
        new MutationObserver(scheduleRegroup).observe(feedEl, { childList: true });
      }

      function nameHue(name) {
        var str = String(name || '');
        var h = 0;
        for (var i = 0; i < str.length; i++) {
          h = (h * 31 + str.charCodeAt(i)) >>> 0;
        }
        var palette = [205, 228, 258, 286, 318, 346, 14, 164, 186];
        return palette[h % palette.length];
      }

      function setChannelHeader(title, avatarUrl) {
        var name = title && String(title).trim() ? title.trim() : 'Канал';
        chNameEl.textContent = name;
        if (avatarUrl) {
          chAvatarEl.innerHTML = '<img src="' + esc(avatarUrl) + '" alt="" />';
        } else {
          chAvatarEl.textContent = initials(name);
        }
      }

      function elFromHTML(html) {
        var d = document.createElement('div');
        d.innerHTML = html.trim();
        return d.firstChild;
      }

      var RU_MONTHS_GEN = [
        'января',
        'февраля',
        'марта',
        'апреля',
        'мая',
        'июня',
        'июля',
        'августа',
        'сентября',
        'октября',
        'ноября',
        'декабря',
      ];

      function pad2(n) {
        return (n < 10 ? '0' : '') + n;
      }

      function parseCommentTimestamp(raw) {
        if (raw == null || raw === '') return null;
        var d = new Date(String(raw));
        return isNaN(d.getTime()) ? null : d;
      }

      function dateKeyLocal(d) {
        if (!d) return '';
        return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
      }

      function formatCommentClock(d) {
        if (!d) return '—';
        return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
      }

      function formatDateDividerLabel(d) {
        if (!d) return '';
        var now = new Date();
        var key = dateKeyLocal(d);
        if (key === dateKeyLocal(now)) return 'Сегодня';
        var yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
        if (key === dateKeyLocal(yest)) return 'Вчера';
        var day = d.getDate();
        var mon = RU_MONTHS_GEN[d.getMonth()];
        if (d.getFullYear() === now.getFullYear()) return day + ' ' + mon;
        return day + ' ' + mon + ' ' + d.getFullYear();
      }

      function buildDateDividerNode(d) {
        var label = formatDateDividerLabel(d);
        if (!label) return null;
        return elFromHTML(
          '<div class="date-divider" role="separator"><span>' + esc(label) + '</span></div>'
        );
      }

      function maybePrependDateDividerBeforeComment(commentDate) {
        if (!commentDate) return;
        var key = dateKeyLocal(commentDate);
        if (!key) return;
        var lastGroup = feedEl.querySelector('.comment-group:last-of-type');
        var prevKey = lastGroup ? lastGroup.getAttribute('data-date-key') || '' : '';
        if (prevKey === key) return;
        var div = buildDateDividerNode(commentDate);
        if (div) feedEl.appendChild(div);
      }

      function buildAdminActionsHtml(commentId, kind) {
        if (!isAdmin) return '';
        var labelEdit = kind === 'reply' ? 'Изменить ответ' : 'Изменить';
        var labelDel = kind === 'reply' ? 'Удалить ответ' : 'Удалить';
        var extraClass = kind === 'reply' ? ' reply-actions' : '';
        var editAttr = kind === 'reply' ? 'data-edit-reply' : 'data-edit-comment';
        var delAttr = kind === 'reply' ? 'data-delete-reply' : 'data-delete-comment';
        return (
          '<div class="admin-actions admin-context-menu' +
          extraClass +
          '" data-admin-actions="' +
          esc(commentId) +
          '" data-admin-menu-kind="' +
          (kind === 'reply' ? 'reply' : 'comment') +
          '">' +
          '<button type="button" class="admin-act-btn" ' +
          editAttr +
          '="' +
          esc(commentId) +
          '">' +
          labelEdit +
          '</button>' +
          '<button type="button" class="admin-act-btn danger" ' +
          delAttr +
          '="' +
          esc(commentId) +
          '">' +
          labelDel +
          '</button>' +
          '</div>' +
          '<div class="admin-edit-inline" data-admin-edit-box="' +
          esc(commentId) +
          '" data-edit-kind="' +
          kind +
          '">' +
          '<textarea data-admin-edit-input="' +
          esc(commentId) +
          '"></textarea>' +
          '<button type="button" class="admin-edit-save" data-admin-edit-save="' +
          esc(commentId) +
          '">Сохранить</button>' +
          '</div>'
        );
      }

      function listCommentReplies(c) {
        if (Array.isArray(c.replies) && c.replies.length) {
          return c.replies;
        }
        if (c.reply) {
          return [c.reply];
        }
        return [];
      }

      function channelDisplayName() {
        var name =
          chNameEl && chNameEl.textContent ? String(chNameEl.textContent).trim() : '';
        return name || 'Канал';
      }

      function channelAvatarBlockHtml() {
        var name = channelDisplayName();
        if (chAvatarEl) {
          var img = chAvatarEl.querySelector('img');
          if (img) {
            var src = img.getAttribute('src') || img.src || '';
            if (src) {
              return '<img src="' + esc(src) + '" alt="" />';
            }
          }
        }
        return esc(initials(name));
      }

      function commentQuoteSnippet(c) {
        var t = c && c.text ? String(c.text).trim() : '';
        if (t) return t;
        if (c && Array.isArray(c.photo_urls) && c.photo_urls.length) return 'Фото';
        return '';
      }

      function buildReplyQuoteHtml(replyToUsername, replyToText) {
        var who = replyToUsername ? String(replyToUsername).trim() : 'Пользователь';
        var raw = replyToText ? String(replyToText).trim() : '';
        var snip = raw;
        if (snip.length > 140) {
          snip = snip.slice(0, 137) + '…';
        }
        return (
          '<div class="tg-reply-to">' +
          '<div class="tg-reply-to-name">' +
          escDisplay(who) +
          '</div>' +
          (snip
            ? '<div class="tg-reply-to-text">' + escDisplay(snip) + '</div>'
            : '<div class="tg-reply-to-text">Комментарий</div>') +
          '</div>'
        );
      }

      function buildChannelMsgHtml(
        reply,
        commentId,
        isLastReply,
        showChannelAvatar,
        replyToUsername,
        replyToText,
        adminMenuKind
      ) {
        var adminTrim =
          reply && typeof reply.admin_name === 'string' ? reply.admin_name.trim() : '';
        var replyNameRaw = adminTrim || channelDisplayName();
        if (reply && reply.from_telegram) {
          replyNameRaw = replyNameRaw + ' · TG';
        }
        var replyLabel = escDisplay(replyNameRaw);
        var menuKind = adminMenuKind || 'reply';
        var adminReplyActs = isLastReply ? buildAdminActionsHtml(commentId, menuKind) : '';
        var replyT = reply && reply.timestamp ? parseCommentTimestamp(reply.timestamp) : null;
        var replyClock = formatCommentClock(replyT);
        var replyText = reply && typeof reply.text === 'string' ? reply.text : '';
        var replyMedia = buildMediaGridHtml(reply && reply.photo_urls);
        var rid =
          reply && reply.reply_id
            ? String(reply.reply_id)
            : reply && reply.timestamp
              ? String(reply.timestamp)
              : '';
        var lastCls = isLastReply ? ' msg-channel-last' : '';
        var stackCls = showChannelAvatar ? '' : ' msg-channel-stacked';
        var nameHtml = showChannelAvatar
          ? '<div class="tg-name">' + replyLabel + miniIcon('badgeCheck', 'ic-verified') + '</div>'
          : '';
        var quoteHtml = '';
        if (replyToUsername || replyToText) {
          quoteHtml = buildReplyQuoteHtml(replyToUsername, replyToText);
        }
        return (
          '<div class="feed-msg msg-channel msg-out' +
          lastCls +
          stackCls +
          '" data-reply-id="' +
          esc(rid) +
          '">' +
          '<div class="av av-ch">' +
          (showChannelAvatar ? channelAvatarBlockHtml() : '') +
          '</div>' +
          '<div class="tg-bubble bubble-ch">' +
          nameHtml +
          quoteHtml +
          (replyText ? '<div class="tg-text">' + escDisplay(replyText) + '</div>' : '') +
          replyMedia +
          '<span class="tg-time">' +
          esc(replyClock) +
          '</span>' +
          '</div>' +
          adminReplyActs +
          '</div>'
        );
      }

      function resolveCommentAvatarUrl(c) {
        if (c.avatar_url && String(c.avatar_url).trim()) {
          return String(c.avatar_url).trim();
        }
        if (c.user_id != null && String(c.user_id) === String(userId) && currentUserPhotoUrl) {
          return currentUserPhotoUrl;
        }
        return null;
      }

      function buildChannelOnlyCommentGroup(c) {
        var synthetic = {
          text: c.text || '',
          timestamp: c.timestamp,
          admin_name: c.username,
          photo_urls: c.photo_urls,
          reply_id: c.comment_id,
        };
        var cts = parseCommentTimestamp(c.timestamp);
        var dk = cts ? dateKeyLocal(cts) : '';
        var dkAttr = dk ? ' data-date-key="' + esc(dk) + '"' : '';
        var channelHtml = buildChannelMsgHtml(
          synthetic,
          c.comment_id,
          true,
          true,
          null,
          null,
          'comment'
        );
        return (
          '<div class="comment-group has-channel-reply" data-comment-id="' +
          esc(c.comment_id) +
          '"' +
          dkAttr +
          '>' +
          channelHtml +
          '</div>'
        );
      }

      function clientAvatarAttrs(c) {
        if (!isAdmin || c.user_id == null || c.source === 'vk') return '"';
        var cidStr = String(c.comment_id || '');
        if (cidStr.indexOf('temp-') === 0) return '"';
        return (
          ' av-clickable" role="button" tabindex="0" aria-label="Карточка клиента" data-client-id="' +
          esc(String(c.user_id)) +
          '" data-client-name="' +
          esc(String(c.username || '')) +
          '" data-client-avatar="' +
          esc(String(resolveCommentAvatarUrl(c) || '')) +
          '"'
        );
      }

      function buildUserBlock(c) {
        if (c.posted_as_channel) {
          return buildChannelOnlyCommentGroup(c);
        }
        var av = avatarBlockHtml(resolveCommentAvatarUrl(c), c.username);
        var commentMedia = buildMediaGridHtml(c.photo_urls);
        var replies = listCommentReplies(c);
        var replyHtml = '';
        if (replies.length) {
          replyHtml = replies
            .map(function (r, idx) {
              return buildChannelMsgHtml(
                r,
                c.comment_id,
                idx === replies.length - 1,
                idx === 0,
                c.username,
                commentQuoteSnippet(c)
              );
            })
            .join('');
        }
        var commentAdminActs = buildAdminActionsHtml(c.comment_id, 'comment');
        var cts = parseCommentTimestamp(c.timestamp);
        var timeShown = formatCommentClock(cts);
        var dk = cts ? dateKeyLocal(cts) : '';
        var dkAttr = dk ? ' data-date-key="' + esc(dk) + '"' : '';
        var cidStr = String(c.comment_id || '');
        var groupExtraCls = replies.length ? ' has-channel-reply' : '';
        var replyBelow =
          isAdmin && cidStr.indexOf('temp-') !== 0
            ? '<div class="msg-reply-row">' +
              '<button type="button" class="reply-below-btn" data-reply-comment="' +
              esc(c.comment_id) +
              '" aria-label="Ответить от имени канала">Ответить</button>' +
              '</div>'
            : '';
        var isOwnComment =
          c.user_id != null && String(c.user_id) === String(userId);
        var userMsgCls = 'feed-msg msg-user ' + (isOwnComment ? 'msg-out' : 'msg-in');
        var userNameLabel = c.username || 'Пользователь';
        if (c.source === 'telegram') {
          userNameLabel = userNameLabel + ' · TG';
        } else if (c.source === 'vk') {
          userNameLabel = userNameLabel + ' · ВК';
        }
        var nameHtml = isOwnComment
          ? (c.source === 'telegram'
              ? '<div class="tg-name tg-source-tag">' + escDisplay('TG') + '</div>'
              : c.source === 'vk'
                ? '<div class="tg-name vk-source-tag">' + escDisplay('ВК') + '</div>'
                : '')
          : '<div class="tg-name">' + escDisplay(userNameLabel) + '</div>';
        var answeredInTg =
          c.answered_in_telegram ||
          replies.some(function (r) {
            return r && r.from_telegram;
          });
        var answeredTgBadge = answeredInTg
          ? '<div class="tg-answered-badge">' + miniIcon('checkCircle') + '<span>Отвечено в Telegram</span>' + '</div>'
          : '';
        return (
          '<div class="comment-group' +
          groupExtraCls +
          '" data-comment-id="' +
          esc(c.comment_id) +
          '" data-author="' +
          esc(String(c.user_id != null ? c.user_id : c.username || '')) +
          '" data-ts="' +
          (cts ? cts.getTime() : 0) +
          '" style="--h:' +
          nameHue(c.username || c.user_id) +
          '"' +
          dkAttr +
          '>' +
          '<div class="' +
          userMsgCls +
          '">' +
          '<div class="av av-u' +
          clientAvatarAttrs(c) +
          '>' +
          av +
          '</div>' +
          '<div class="tg-bubble bubble-u">' +
          nameHtml +
          (c.text ? '<div class="tg-text">' + escDisplay(c.text) + '</div>' : '') +
          answeredTgBadge +
          commentMedia +
          '<span class="tg-time">' +
          esc(timeShown) +
          '</span>' +
          '</div>' +
          commentAdminActs +
          '</div>' +
          replyBelow +
          replyHtml +
          '</div>'
        );
      }

      var commentActionsTouchBound = false;

      function closeAllAdminContextMenus() {
        feedEl.querySelectorAll('.comment-group.admin-menu-open').forEach(function (g) {
          g.classList.remove('admin-menu-open', 'admin-menu--comment', 'admin-menu--reply');
        });
      }

      function openAdminContextMenu(node, which) {
        closeAllAdminContextMenus();
        node.classList.add(
          'admin-menu-open',
          which === 'reply' ? 'admin-menu--reply' : 'admin-menu--comment'
        );
      }

      function wireCommentNode(node) {
        if (isAdmin) {
          var pressTimer = null;
          var msgEl = node.querySelector('.msg-user');
          if (msgEl && msgEl.dataset.modWired !== '1') {
            msgEl.dataset.modWired = '1';
            var swipe = { active: false, sx: 0, sy: 0 };
            msgEl.addEventListener(
              'touchstart',
              function (e) {
                clearTimeout(pressTimer);
                if (e.touches && e.touches.length === 1) {
                  swipe.active = true;
                  swipe.sx = e.touches[0].clientX;
                  swipe.sy = e.touches[0].clientY;
                } else {
                  swipe.active = false;
                }
                pressTimer = window.setTimeout(function () {
                  openAdminContextMenu(node, 'comment');
                }, 500);
              },
              { passive: true }
            );
            msgEl.addEventListener(
              'touchmove',
              function (e) {
                if (!swipe.active || !e.touches || e.touches.length !== 1) return;
                var dx = e.touches[0].clientX - swipe.sx;
                var dy = e.touches[0].clientY - swipe.sy;
                if (dx < -14 && Math.abs(dx) > Math.abs(dy) * 1.15) {
                  clearTimeout(pressTimer);
                  node.classList.add('swipe-reply');
                } else {
                  if (dx > -10) node.classList.remove('swipe-reply');
                  if (Math.abs(dx) > 26 || Math.abs(dy) > 26) {
                    clearTimeout(pressTimer);
                  }
                }
              },
              { passive: true }
            );
            msgEl.addEventListener(
              'touchend',
              function (e) {
                clearTimeout(pressTimer);
                if (swipe.active && e.changedTouches && e.changedTouches.length === 1) {
                  var dx = e.changedTouches[0].clientX - swipe.sx;
                  var dy = e.changedTouches[0].clientY - swipe.sy;
                  if (dx < -56 && Math.abs(dx) > Math.abs(dy) + 18) {
                    var cidSwipe = node.getAttribute('data-comment-id');
                    var unameEl = node.querySelector('.tg-name, .uname');
                    var unameSwipe = unameEl
                      ? String(unameEl.textContent || '').trim()
                      : 'пользователю';
                    activateReplyContext(cidSwipe, unameSwipe || 'пользователю');
                  }
                }
                swipe.active = false;
                node.classList.remove('swipe-reply');
              },
              { passive: true }
            );
            msgEl.addEventListener('contextmenu', function (e) {
              e.preventDefault();
              openAdminContextMenu(node, 'comment');
            });
          }
          var replyEl = node.querySelector('.msg-channel.msg-channel-last');
          if (replyEl && replyEl.dataset.channelWired !== '1') {
            replyEl.dataset.channelWired = '1';
            var replyTouch = { sx: 0, sy: 0, active: false };
            replyEl.addEventListener(
              'touchstart',
              function (e) {
                clearTimeout(pressTimer);
                if (e.touches && e.touches.length === 1) {
                  replyTouch.sx = e.touches[0].clientX;
                  replyTouch.sy = e.touches[0].clientY;
                  replyTouch.active = true;
                } else {
                  replyTouch.active = false;
                }
                pressTimer = window.setTimeout(function () {
                  openAdminContextMenu(node, 'reply');
                }, 500);
              },
              { passive: true }
            );
            replyEl.addEventListener(
              'touchmove',
              function (e) {
                if (!replyTouch.active || !e.touches || e.touches.length !== 1) return;
                var dx = e.touches[0].clientX - replyTouch.sx;
                var dy = e.touches[0].clientY - replyTouch.sy;
                if (Math.abs(dx) > 26 || Math.abs(dy) > 26) {
                  clearTimeout(pressTimer);
                }
              },
              { passive: true }
            );
            replyEl.addEventListener(
              'touchend',
              function () {
                clearTimeout(pressTimer);
                replyTouch.active = false;
              },
              { passive: true }
            );
            replyEl.addEventListener('contextmenu', function (e) {
              e.preventDefault();
              openAdminContextMenu(node, 'reply');
            });
          }
          var replyQuick = node.querySelector('[data-reply-comment]');
          if (replyQuick && replyQuick.dataset.replyWired !== '1') {
            replyQuick.dataset.replyWired = '1';
            replyQuick.addEventListener('click', function (e) {
              e.preventDefault();
              e.stopPropagation();
              clearTimeout(pressTimer);
              closeAllAdminContextMenus();
              var rid = replyQuick.getAttribute('data-reply-comment');
              var unameEl = node.querySelector('.tg-name, .uname');
              var nm = unameEl ? String(unameEl.textContent || '').trim() : '';
              activateReplyContext(rid, nm || 'пользователю');
            });
          }
          if (!commentActionsTouchBound) {
            commentActionsTouchBound = true;
            function closeAdminMenuIfOutside(e) {
              var t = e.target;
              if (
                t &&
                t.closest &&
                (t.closest('.admin-actions') ||
                  t.closest('.admin-confirm-overlay') ||
                  t.closest('.admin-confirm-card'))
              ) {
                return;
              }
              feedEl.querySelectorAll('.comment-group.admin-menu-open').forEach(function (g) {
                if (!g.contains(t)) {
                  g.classList.remove('admin-menu-open', 'admin-menu--comment', 'admin-menu--reply');
                }
              });
            }
            document.addEventListener('touchstart', closeAdminMenuIfOutside, true);
            document.addEventListener('mousedown', closeAdminMenuIfOutside, true);
          }
        }
        wireAdminModeration(node);
      }

      var adminConfirmOverlayEl = document.getElementById('adminConfirmOverlay');
      var adminConfirmMessageEl = document.getElementById('adminConfirmMessage');
      var adminConfirmOkEl = document.getElementById('adminConfirmOk');
      var adminConfirmCancelEl = document.getElementById('adminConfirmCancel');
      var adminConfirmCallback = null;

      function hideAdminConfirm() {
        if (!adminConfirmOverlayEl) return;
        adminConfirmOverlayEl.classList.add('hidden');
        adminConfirmOverlayEl.setAttribute('aria-hidden', 'true');
        adminConfirmCallback = null;
      }

      function showAdminConfirm(message, onOk) {
        if (!adminConfirmOverlayEl) {
          if (onOk) onOk();
          return;
        }
        adminConfirmCallback = onOk;
        if (adminConfirmMessageEl) adminConfirmMessageEl.textContent = message;
        adminConfirmOverlayEl.classList.remove('hidden');
        adminConfirmOverlayEl.setAttribute('aria-hidden', 'false');
      }

      if (adminConfirmOkEl) {
        adminConfirmOkEl.addEventListener('click', function () {
          var cb = adminConfirmCallback;
          hideAdminConfirm();
          if (cb) cb();
        });
      }
      if (adminConfirmCancelEl) {
        adminConfirmCancelEl.addEventListener('click', hideAdminConfirm);
      }
      if (adminConfirmOverlayEl) {
        adminConfirmOverlayEl.addEventListener('click', function (e) {
          if (e.target === adminConfirmOverlayEl) hideAdminConfirm();
        });
      }

      function adminApiBase(cid) {
        return {
          comment_id: cid,
          post_id: currentPostId || postId,
          chat_id: Number(chatId),
          user_id: Number(userId),
        };
      }

      function runAdminDeleteRequest(url, cid, block, btn, onSuccess) {
        btn.disabled = true;
        setErr('');
        apiFetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(adminApiBase(cid)),
        })
          .then(function (r) {
            if (!r.ok) {
              return r.json().then(function (j) {
                throw new Error(j.error || String(r.status));
              });
            }
            return r.json();
          })
          .then(onSuccess)
          .catch(function (e) {
            setErr(e, 'Не удалось выполнить действие');
          })
          .finally(function () {
            btn.disabled = false;
          });
      }

      function wireAdminModeration(block) {
        if (!isAdmin) return;
        var cid = block.getAttribute('data-comment-id');
        if (!cid || cid.indexOf('temp-') === 0) return;

        block.querySelectorAll('.admin-actions.admin-context-menu').forEach(function (menu) {
          if (menu.dataset.menuShield === '1') return;
          menu.dataset.menuShield = '1';
          function stopMenuEvent(e) {
            // Не глушим клики по кнопкам меню — иначе «Удалить»/«Изменить» не срабатывают.
            if (e.target && e.target.closest && e.target.closest('.admin-act-btn')) return;
            e.stopPropagation();
          }
          menu.addEventListener('touchstart', stopMenuEvent, { passive: true, capture: true });
          menu.addEventListener('touchend', stopMenuEvent, { passive: true, capture: true });
          menu.addEventListener('mousedown', stopMenuEvent, true);
          menu.addEventListener('click', stopMenuEvent, true);
        });


        block.querySelectorAll('[data-edit-comment]').forEach(function (btn) {
          if (btn.dataset.actWired === '1') return;
          btn.dataset.actWired = '1';
          btn.addEventListener('click', function () {
            block.classList.remove('admin-menu-open', 'admin-menu--comment', 'admin-menu--reply');
            var box = block.querySelector(
              '[data-admin-edit-box="' + cssEsc(cid) + '"][data-edit-kind="comment"]'
            );
            var ta = box && box.querySelector('textarea');
            var utext = block.querySelector('.bubble-u .tg-text, .bubble-u .utext');
            if (!box || !ta) return;
            ta.value = utext ? utext.textContent || '' : '';
            box.classList.add('open');
            ta.focus();
          });
        });

        block.querySelectorAll('[data-edit-reply]').forEach(function (btn) {
          if (btn.dataset.actWired === '1') return;
          btn.dataset.actWired = '1';
          btn.addEventListener('click', function () {
            block.classList.remove('admin-menu-open', 'admin-menu--comment', 'admin-menu--reply');
            var box = block.querySelector(
              '[data-admin-edit-box="' + cssEsc(cid) + '"][data-edit-kind="reply"]'
            );
            var rtext = block.querySelector('.msg-channel.msg-channel-last .tg-text, .msg-channel.msg-channel-last .ctext');
            var ta = box && box.querySelector('textarea');
            var hasReplyMedia = !!block.querySelector('.msg-channel.msg-channel-last .media-grid');
            if (!box || !ta) return;
            if (rtext) {
              ta.value = rtext.textContent || '';
            } else if (hasReplyMedia) {
              ta.value = '';
            } else {
              return;
            }
            box.classList.add('open');
            ta.focus();
          });
        });

        block.querySelectorAll('[data-admin-edit-save]').forEach(function (btn) {
          if (btn.dataset.actWired === '1') return;
          btn.dataset.actWired = '1';
          btn.addEventListener('click', function () {
            var box = btn.closest('[data-admin-edit-box]');
            if (!box) return;
            var kind = box.getAttribute('data-edit-kind');
            var ta = box.querySelector('textarea');
            var text = ta && ta.value.trim();
            if (!text && kind !== 'reply') return;
            if (!text && kind === 'reply') {
              var hasReplyImg = !!block.querySelector('.msg-channel.msg-channel-last .media-grid');
              if (!hasReplyImg) return;
            }
            btn.disabled = true;
            setErr('');
            var url = kind === 'reply' ? '/api/reply' : '/api/comment';
            var body =
              kind === 'reply'
                ? Object.assign(adminApiBase(cid), {
                    admin_text: text,
                    admin_name: adminNameForReply,
                  })
                : Object.assign(adminApiBase(cid), { text: text });
            apiFetch(url, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(body),
            })
              .then(function (r) {
                if (!r.ok) {
                  return r.json().then(function (j) {
                    throw new Error(j.error || String(r.status));
                  });
                }
                return r.json();
              })
              .then(function (updated) {
                box.classList.remove('open');
                if (ta) ta.value = '';
                block.classList.remove('admin-menu-open', 'admin-menu--comment', 'admin-menu--reply');
                mergeOrUpdateComment(updated);
                scrollToBottom();
              })
              .catch(function (e) {
                setErr(e, 'Не удалось выполнить действие');
              })
              .finally(function () {
                btn.disabled = false;
              });
          });
        });

        block.querySelectorAll('[data-delete-comment]').forEach(function (btn) {
          if (btn.dataset.delWired === '1') return;
          btn.dataset.delWired = '1';
          function doDeleteComment() {
            closeAllAdminContextMenus();
            runAdminDeleteRequest('/api/comment/delete', cid, block, btn, function (res) {
              knownIds.delete(cid);
              block.remove();
              if (typeof res.comment_count === 'number') {
                postCommentCount = res.comment_count;
                updateBadgeFromCount(postCommentCount);
              } else {
                bumpCommentCount(-1);
              }
              if (!feedEl.querySelector('.comment-group')) {
                feedEl.innerHTML = emptyFeedHtml();
              }
            });
          }
          function onDeleteCommentTap(e) {
            e.preventDefault();
            e.stopPropagation();
            showAdminConfirm('Удалить этот комментарий?', doDeleteComment);
          }
          btn.addEventListener('click', onDeleteCommentTap);
        });

        block.querySelectorAll('[data-delete-reply]').forEach(function (btn) {
          if (btn.dataset.delWired === '1') return;
          btn.dataset.delWired = '1';
          function doDeleteReply() {
            closeAllAdminContextMenus();
            runAdminDeleteRequest('/api/reply/delete', cid, block, btn, function (updated) {
              mergeOrUpdateComment(updated);
            });
          }
          function onDeleteReplyTap(e) {
            e.preventDefault();
            e.stopPropagation();
            showAdminConfirm('Удалить ответ канала?', doDeleteReply);
          }
          btn.addEventListener('click', onDeleteReplyTap);
        });
      }

      function hideReplyBanner() {
        replyContext = null;
        if (replyBannerEl) replyBannerEl.style.display = 'none';
        updateSendEnabled();
      }

      function showReplyBanner(name) {
        if (!replyBannerEl || !replyBannerNameEl) return;
        replyBannerNameEl.textContent = name || 'пользователю';
        replyBannerEl.style.display = 'block';
      }

      function activateReplyContext(commentId, targetName) {
        if (!commentId || commentsClosed) return;
        replyContext = {
          comment_id: commentId,
          username: targetName || 'пользователю',
          post_id: currentPostId,
        };
        showReplyBanner(replyContext.username);
        inputEl.focus();
        updateSendEnabled();
      }

      function mergeOrUpdateComment(c) {
        var existing = feedEl.querySelector(
          '.comment-group[data-comment-id="' + cssEsc(c.comment_id) + '"]'
        );
        if (!existing) {
          maybePrependDateDividerBeforeComment(parseCommentTimestamp(c.timestamp));
          var node = elFromHTML(buildUserBlock(c));
          feedEl.appendChild(node);
          wireCommentNode(node);
          knownIds.add(c.comment_id);
          return;
        }
        var newReplies = listCommentReplies(c);
        var channelEls = existing.querySelectorAll('.msg-channel');
        var prevCount = channelEls.length;
        if (newReplies.length > prevCount) {
          for (var i = prevCount; i < newReplies.length; i++) {
            existing.insertAdjacentHTML(
              'beforeend',
              buildChannelMsgHtml(
                newReplies[i],
                c.comment_id,
                i === newReplies.length - 1,
                i === prevCount,
                c.username,
                commentQuoteSnippet(c)
              )
            );
          }
          existing.querySelectorAll('.msg-channel').forEach(function (el, idx, all) {
            if (idx < all.length - 1) {
              el.classList.remove('msg-channel-last');
              el.querySelectorAll('.admin-actions').forEach(function (a) {
                a.remove();
              });
            }
          });
          wireCommentNode(existing);
          return;
        }
        var fresh = elFromHTML(buildUserBlock(c));
        existing.replaceWith(fresh);
        wireCommentNode(fresh);
      }

      function renderInitial(list) {
        if (!feedEl) { console.error('renderInitial: feedEl is null'); return; }
        lastCommentsSnapshot = Array.isArray(list) ? list.slice() : [];
        knownIds.clear();
        feedEl.innerHTML = '';
        if (!list.length) {
          feedEl.innerHTML = emptyFeedHtml();
          return;
        }
        var frag = document.createDocumentFragment();
        var lastDayKey = null;
        list.forEach(function (c) {
          knownIds.add(c.comment_id);
          var cts = parseCommentTimestamp(c.timestamp);
          var dk = cts ? dateKeyLocal(cts) : '';
          if (dk && dk !== lastDayKey) {
            var divn = buildDateDividerNode(cts);
            if (divn) frag.appendChild(divn);
            lastDayKey = dk;
          }
          var node = elFromHTML(buildUserBlock(c));
          frag.appendChild(node);
          wireCommentNode(node);
        });
        feedEl.appendChild(frag);
      }

      function reconcileCommentsWithServer(list) {
        if (!Array.isArray(list)) return;
        var serverIds = new Set();
        list.forEach(function (c) {
          if (c && c.comment_id) serverIds.add(String(c.comment_id));
        });
        feedEl.querySelectorAll('.comment-group[data-comment-id]').forEach(function (node) {
          var id = node.getAttribute('data-comment-id');
          if (!id || String(id).indexOf('temp-') === 0) return;
          if (!serverIds.has(id)) {
            knownIds.delete(id);
            node.remove();
          }
        });
        if (!feedEl.querySelector('.comment-group') && list.length === 0) {
          feedEl.innerHTML = emptyFeedHtml();
        }
        appendNewOnly(list);
      }

      function appendNewOnly(list) {
        if (!Array.isArray(list)) return;
        var hadEmpty = !!feedEl.querySelector('.feed-empty');
        list.forEach(function (c) {
          if (knownIds.has(c.comment_id)) {
            mergeOrUpdateComment(c);
            return;
          }
          if (hadEmpty) {
            feedEl.innerHTML = '';
            hadEmpty = false;
          }
          maybePrependDateDividerBeforeComment(parseCommentTimestamp(c.timestamp));
          var node = elFromHTML(buildUserBlock(c));
          feedEl.appendChild(node);
          wireCommentNode(node);
          knownIds.add(c.comment_id);
          if (typeof postCommentCount === 'number') {
            postCommentCount += 1;
            updateBadgeFromCount(postCommentCount);
          }
        });
      }

      function resolveLookupIds() {
        var lookupPostId = postId;
        var lookupChatId = chatId;
        var lookupMid = params.get('message_mid');
        if ((!lookupPostId || !lookupChatId) && startParam) {
          var decoded = decodeStartParam(startParam);
          if (decoded) {
            if (decoded.post_id) lookupPostId = decoded.post_id;
            if (decoded.chat_id) lookupChatId = decoded.chat_id;
            if (decoded.message_mid) lookupMid = decoded.message_mid;
          }
        }
        return {
          postId: lookupPostId,
          chatId: lookupChatId,
          messageMid: lookupMid,
        };
      }

      function postApiQuery() {
        var ids = resolveLookupIds();
        var parts = [];
        if (inTelegram) parts.push('platform=telegram');
        if (ids.chatId) parts.push('chat_id=' + encodeURIComponent(ids.chatId));
        if (ids.messageMid) parts.push('message_mid=' + encodeURIComponent(ids.messageMid));
        return parts.length ? '?' + parts.join('&') : '';
      }

      function miniappLookupHeaders() {
        var hdr = {};
        if (inTelegram) hdr['X-Miniapp-Platform'] = 'telegram';
        // Only ASCII-safe values may be used as HTTP header values.
        // X-Miniapp-Start-Param is always ASCII (hex + base64url payload).
        if (startParam) {
          var spSafe = String(startParam).replace(/[^\x20-\x7E]/g, '');
          if (spSafe) hdr['X-Miniapp-Start-Param'] = spSafe;
        }
        // X-Miniapp-User-Id is a numeric string — always ASCII.
        if (userId && String(userId).trim()) hdr['X-Miniapp-User-Id'] = String(userId).trim();
        var tgUid = params.get('tg_uid');
        var tgExp = params.get('tg_exp');
        var tgSig = params.get('tg_sig');
        if (tgUid && /^\d+$/.test(String(tgUid))) hdr['X-Miniapp-Tg-Uid'] = String(tgUid);
        if (tgExp && /^\d+$/.test(String(tgExp))) hdr['X-Miniapp-Tg-Exp'] = String(tgExp);
        if (tgSig && /^[a-f0-9]{64}$/i.test(String(tgSig))) {
          hdr['X-Miniapp-Tg-Sig'] = String(tgSig).toLowerCase();
        }
        // Signed WebApp initData when available (MAX or Telegram).
        try {
          var initRaw =
            (bridge && typeof bridge.initData === 'string' && bridge.initData.trim()) ||
            (window.WebApp &&
              typeof window.WebApp.initData === 'string' &&
              window.WebApp.initData.trim()) ||
            (window.Telegram &&
              window.Telegram.WebApp &&
              typeof window.Telegram.WebApp.initData === 'string' &&
              window.Telegram.WebApp.initData.trim()) ||
            '';
          if (initRaw) {
            // Headers must be ASCII; initData is URL-encoded ASCII.
            // Some proxies (nginx 8k buffer) drop the whole request if this is huge.
            var initSafe = String(initRaw).replace(/[^\x20-\x7E]/g, '');
            if (initSafe && initSafe.length <= 3500) {
              hdr['X-Miniapp-Init-Data'] = initSafe;
            }
          }
        } catch (eInit) {}
        return hdr;
      }

      /** Parses API body; HTML error pages are logged and surfaced as a short user message. */
      function parseApiJsonResponse(r) {
        var ct = (r.headers.get('content-type') || '').toLowerCase();
        return r.text().then(function (text) {
          var trimmed = (text || '').trim();
          if (trimmed.charAt(0) === '<' || ct.indexOf('text/html') !== -1) {
            logMiniappError('api_html_response', { status: r.status, snippet: trimmed.slice(0, 200) });
            var err = new Error(
              r.status === 404
                ? 'Сервис временно недоступен. Попробуйте позже.'
                : 'Сервис временно недоступен. Попробуйте позже.',
            );
            err.code = 'api_html_response';
            err.httpStatus = r.status;
            throw err;
          }
          if (!trimmed) {
            return {};
          }
          try {
            return JSON.parse(trimmed);
          } catch (parseErr) {
            logMiniappError('api_invalid_json', { status: r.status, snippet: trimmed.slice(0, 200) });
            var err2 = new Error('Сервис временно недоступен. Попробуйте позже.');
            err2.code = 'api_invalid_json';
            throw err2;
          }
        });
      }

      function applyLoadedPost(p) {
        hidePostRecoveryCard();
        hideBootError();
        window.__miniappContentReady = true;
        if (p.post_id && p.post_id !== postId) {
          postId = p.post_id;
          currentPostId = p.post_id;
        }
        if (!chatId && p.chat_id) {
          chatId = String(p.chat_id);
          params.set('chat_id', chatId);
          mergedParams.set('chat_id', chatId);
        }
        setChannelHeader(p.channel_title, p.channel_avatar_url);
        currentPostSnapshot = {
          text: p.text || '',
          photo_url: p.photo_url || null,
          photo_urls:
            Array.isArray(p.photo_urls) && p.photo_urls.length
              ? p.photo_urls
              : p.photo_url
                ? [p.photo_url]
                : [],
          channel_title: p.channel_title || '',
        };
        if (postThumbBadgeEl) {
          var extraPhotos = currentPostSnapshot.photo_urls.length - 1;
          postThumbBadgeEl.hidden = extraPhotos < 1;
          postThumbBadgeEl.textContent = extraPhotos > 0 ? '+' + extraPhotos : '';
        }
        postPreviewTextEl.textContent =
          p.text && p.text.trim() ? normalizeDisplayText(p.text) : '\u00a0';
        if (p.photo_url) {
          postThumbEl.src = p.photo_url;
          postThumbEl.classList.add('show');
        } else {
          postThumbEl.removeAttribute('src');
          postThumbEl.classList.remove('show');
        }
        if (typeof p.comment_count === 'number') {
          postCommentCount = p.comment_count;
          updateBadgeFromCount(postCommentCount);
        }
        applyCommentsClosedUi(
          !!p.comments_closed,
          p.comments_closed
            ? (p.comments_booked_by === 'vk'
                ? 'Комментарии временно закрыты. Обсуждение ведётся во ВКонтакте.'
                : 'Комментарии временно закрыты. Обсуждение ведётся в Telegram.')
            : null,
        );
        setPostPreviewLink(p.channel_post_url || null);
        setPostPreviewReady(true);
        return true;
      }

      function isExpiredArchive(p) {
        return !!(p && p.is_archived && p.archived_reason === 'expired');
      }

      function isMissingPostPayload(p) {
        if (!p) return true;
        if (p.error === 'post_not_found') return true;
        if (p.is_archived && p.archived_reason === 'deleted') return true;
        return false;
      }

      function fetchPostPayload() {
        var ids = resolveLookupIds();
        return apiFetch('/api/post/' + encodeURIComponent(ids.postId) + postApiQuery(), {
          headers: miniappLookupHeaders(),
        }).then(function (r) {
          return parseApiJsonResponse(r).then(function (p) {
            if (r.status === 404) {
              var notFoundErr = new Error('post_not_found');
              notFoundErr.code = 'post_not_found';
              throw notFoundErr;
            }
            if (!r.ok) {
              throw new Error((p && p.error) || 'Не удалось загрузить пост');
            }
            return p;
          });
        });
      }

      function loadPost(options) {
        options = options || {};
        var allowAutoRecover = options.allowAutoRecover !== false;
        var ids = resolveLookupIds();
        if (!ids.postId) {
          setErr('Не удалось определить пост');
          postPreviewTextEl.textContent = '';
          return Promise.resolve(false);
        }
        hidePostRecoveryCard();
        setPostPreviewReady(false);
        postPreviewTextEl.textContent = 'Загрузка…';
        console.info('miniapp: post lookup request', {
          postId: ids.postId,
          chatId: ids.chatId,
          messageMid: ids.messageMid || null,
          startParam: startParam || null,
        });
        var attempt = 0;
        var maxAttempts = 2;
        function handleMissingPost() {
          if (allowAutoRecover && !postRecoveryAutoTried && !postRecoveryInFlight) {
            postPreviewTextEl.textContent = 'Ищу пост в канале…';
            return recoverMissingPost({ fromCard: false }).then(function (ok) {
              if (ok) return true;
              showPostRecoveryCard();
              return false;
            });
          }
          showPostRecoveryCard();
          return false;
        }
        function runAttempt() {
          return fetchPostPayload()
            .then(function (p) {
              if (isExpiredArchive(p)) {
                showArchivedPage(p.ttl_days || 21);
                return false;
              }
              if (isMissingPostPayload(p)) {
                if (p && p.retryable === false) {
                  closeCommentsQuietly();
                  return false;
                }
                if (attempt < maxAttempts - 1) {
                  attempt += 1;
                  postPreviewTextEl.textContent = 'Подключаем комментарии…';
                  return new Promise(function (resolve) {
                    window.setTimeout(function () {
                      resolve(runAttempt());
                    }, 450 * attempt);
                  });
                }
                return handleMissingPost();
              }
              return applyLoadedPost(p);
            })
            .catch(function (e) {
              if (e && e.code === 'post_not_found' && attempt < maxAttempts - 1) {
                attempt += 1;
                postPreviewTextEl.textContent = 'Подключаем комментарии…';
                return new Promise(function (resolve) {
                  window.setTimeout(function () {
                    resolve(runAttempt());
                  }, 450 * attempt);
                });
              }
              if (e && e.code === 'post_not_found') {
                return handleMissingPost();
              }
              setErr(e, 'Не удалось загрузить комментарии');
              postPreviewTextEl.textContent = '';
              currentPostSnapshot = null;
              setPostPreviewLink(null);
              setPostPreviewReady(false);
              return false;
            });
        }
        return runAttempt();
      }

      function refreshAdminStateFromServer() {
        if (isAdmin) return Promise.resolve(false);
        if (!userId || !String(userId).trim() || !chatId) return Promise.resolve(false);
        var url =
          '/api/user-status?user_id=' +
          encodeURIComponent(String(userId)) +
          (inTelegram ? '&platform=telegram' : '') +
          '&chat_id=' +
          encodeURIComponent(String(chatId));
        return apiFetch(url)
          .then(function (r) {
            if (!r.ok) return null;
            return r.json();
          })
          .then(function (data) {
            if (data && data.is_admin) {
              var promoted = promoteAdminMode();
              if (promoted && lastCommentsSnapshot && lastCommentsSnapshot.length) {
                renderInitial(lastCommentsSnapshot);
                scrollToBottom();
              }
              return promoted;
            }
            return false;
          })
          .catch(function () {
            return false;
          });
      }

      /** True when the feed is scrolled to (near) the bottom, so background updates may follow it. */
      function isFeedNearBottom() {
        if (!feedEl) return true;
        return feedEl.scrollHeight - feedEl.scrollTop - feedEl.clientHeight < 120;
      }

      /**
       * Resolves true on success, false on failure, undefined when skipped.
       * `options.silent` (background polling): no error banner, no forced scroll unless the user is at the bottom.
       */
      function loadComments(initial, options) {
        var silent = !!(options && options.silent);
        if (postRecoveryUiVisible || postArchivedUiVisible) return Promise.resolve();
        var ids = resolveLookupIds();
        if (!ids.postId) return Promise.resolve();
        var followBottom = !silent || isFeedNearBottom();
        var commentsHeaders = miniappLookupHeaders();
        // 304 экономит трафик фонового поллинга: список не менялся — тело не нужно.
        if (lastCommentsEtag) {
          commentsHeaders['If-None-Match'] = lastCommentsEtag;
        }
        return apiFetch('/api/comments/' + encodeURIComponent(ids.postId) + postApiQuery(), {
          headers: commentsHeaders,
        })
          .then(function (r) {
            if (r.status === 304) {
              return { notModified: true, list: null };
            }
            return parseApiJsonResponse(r).then(function (list) {
              if (r.status === 404) {
                var notFoundErr = new Error('post_not_found');
                notFoundErr.code = 'post_not_found';
                throw notFoundErr;
              }
              if (!r.ok) {
                throw new Error(
                  (list && list.error) || 'Не удалось загрузить комментарии',
                );
              }
              var nextEtag = r.headers.get('etag');
              lastCommentsEtag = nextEtag || null;
              return { notModified: false, list: list };
            });
          })
          .then(function (result) {
            if (result.notModified) {
              if (followBottom) scrollToBottom();
              return true;
            }
            var arr = Array.isArray(result.list) ? result.list : [];
            if (initial) {
              renderInitial(arr);
            } else {
              reconcileCommentsWithServer(arr);
            }
            if (postCommentCount == null) {
              updateBadgeFromCount(arr.length);
            }
            if (followBottom) scrollToBottom();
            return true;
          })
          .catch(function (e) {
            if (e && e.code === 'post_not_found') {
              showPostRecoveryCard();
              return false;
            }
            if (silent) {
              logMiniappError('background comments refresh', e);
              return false;
            }
            setErr(e, 'Не удалось загрузить комментарии');
            return false;
          });
      }

      function bumpCommentCount(delta) {
        if (typeof postCommentCount === 'number') {
          postCommentCount += delta;
          updateBadgeFromCount(postCommentCount);
        } else {
          updateBadgeFromCount(null);
        }
      }

      function uploadComposerPhotos() {
        if (!pendingPhotoFiles.length) {
          return Promise.resolve([]);
        }
        var fd = new FormData();
        pendingPhotoFiles.forEach(function (item) {
          fd.append('photos', item.file);
        });
        return apiFetch('/api/upload-photos', {
          method: 'POST',
          headers: miniappLookupHeaders(),
          body: fd,
        })
          .then(function (r) {
            return r.json().then(function (j) {
              if (!r.ok) throw new Error(j.error || String(r.status));
              return j;
            });
          })
          .then(function (data) {
            return Array.isArray(data.photo_urls) ? data.photo_urls : [];
          });
      }

      function submitComment() {
        if (commentsClosed) {
          setErr('comments_closed');
          return;
        }
        if (!postId) {
          setErr('Не удалось определить пост');
          return;
        }
        if (!chatId) {
          setErr('Не удалось определить канал');
          return;
        }
        if (!userId || !String(userId).trim()) {
          var lateUid = window.__miniappLateUserId;
          if (lateUid != null) userId = String(lateUid);
        }
        if (!userId || !String(userId).trim()) {
          setErr('Войдите через MAX или Telegram');
          return;
        }
        var text = inputEl.value.trim();
        if (!text && pendingPhotoFiles.length === 0) return;

        sendBtn.disabled = true;
        setErr('');

        var uploadPromise =
          pendingPhotoFiles.length > 0 ? uploadComposerPhotos() : Promise.resolve([]);

        uploadPromise
          .then(function (photoUrls) {
            var urls = Array.isArray(photoUrls) ? photoUrls : [];

            if (replyContext) {
              if (
                !replyContext.comment_id ||
                String(replyContext.comment_id).indexOf('temp-') === 0
              ) {
                setErr('Дождитесь отправки комментария');
                return Promise.reject(new Error('pending'));
              }
              return apiFetch('/api/reply', {
                method: 'POST',
                headers: Object.assign(
                  { 'Content-Type': 'application/json' },
                  miniappLookupHeaders(),
                ),
                body: JSON.stringify({
                  comment_id: replyContext.comment_id,
                  post_id: replyContext.post_id,
                  chat_id: Number(chatId),
                  user_id: Number(userId),
                  admin_text: text,
                  photo_urls: urls.length ? urls : undefined,
                }),
              })
                .then(function (r) {
                  if (!r.ok) {
                    return r.json().then(function (j) {
                      throw new Error(j.error || String(r.status));
                    });
                  }
                  return r.json();
                })
                .then(function (data) {
                  clearComposerPhotos();
                  clearComposerInput();
                  hideReplyBanner();
                  if (data && data.comment_id) {
                    mergeOrUpdateComment(data);
                    scrollToBottom();
                    return;
                  }
                  return loadComments(false);
                });
            }

            var tempId = 'temp-' + Date.now();
            var optimistic = {
              comment_id: tempId,
              user_id: Number(userId),
              username: isAdmin ? channelDisplayName() : username,
              text: text,
              timestamp: new Date().toISOString(),
              photo_urls: urls.length ? urls : undefined,
            };
            if (isAdmin) {
              optimistic.posted_as_channel = true;
            } else if (currentUserPhotoUrl) {
              optimistic.avatar_url = currentUserPhotoUrl;
            }
            if (feedEl.querySelector('.feed-empty')) {
              feedEl.innerHTML = '';
            }
            maybePrependDateDividerBeforeComment(parseCommentTimestamp(optimistic.timestamp));
            var node = elFromHTML(buildUserBlock(optimistic));
            feedEl.appendChild(node);
            wireCommentNode(node);
            knownIds.add(tempId);
            bumpCommentCount(1);
            scrollToBottom();

            var commentIds = resolveLookupIds();
            return apiFetch('/api/comment', {
              method: 'POST',
              headers: Object.assign(
                { 'Content-Type': 'application/json' },
                miniappLookupHeaders(),
              ),
              body: JSON.stringify({
                post_id: commentIds.postId || postId,
                chat_id: Number(commentIds.chatId || chatId),
                message_mid: commentIds.messageMid || undefined,
                user_id: Number(userId),
                username: isAdmin ? channelDisplayName() : username,
                text: text,
                photo_urls: urls.length ? urls : undefined,
              }),
            })
              .then(function (r) {
                return parseApiJsonResponse(r).then(function (j) {
                  if (!r.ok) {
                    var err = new Error((j && j.error) || String(r.status));
                    if (j && j.message) err.message = j.message;
                    if (j && j.error) err.code = j.error;
                    throw err;
                  }
                  return j;
                });
              })
              .then(function (res) {
                // Композер очищаем только после успешной публикации: раньше
                // фото и текст стирались до запроса и терялись при ошибке.
                clearComposerPhotos();
                clearComposerInput();
                knownIds.delete(tempId);
                knownIds.add(res.comment_id);
                if (optimistic.posted_as_channel) {
                  node.remove();
                  var saved = {
                    comment_id: res.comment_id,
                    user_id: Number(userId),
                    username: res.username || optimistic.username,
                    text: res.text != null ? res.text : text,
                    timestamp: res.timestamp || optimistic.timestamp,
                    photo_urls: res.photo_urls || optimistic.photo_urls,
                  };
                  if (res.posted_as_channel) {
                    saved.posted_as_channel = true;
                    if (res.avatar_url) saved.avatar_url = res.avatar_url;
                  } else if (res.avatar_url || currentUserPhotoUrl) {
                    saved.avatar_url = res.avatar_url || currentUserPhotoUrl;
                  }
                  mergeOrUpdateComment(saved);
                  return;
                }
                node.setAttribute('data-comment-id', res.comment_id);
                var tEl = node.querySelector('.bubble-u .utime');
                if (tEl && res.timestamp) {
                  var tx = parseCommentTimestamp(res.timestamp);
                  tEl.textContent = tx ? formatCommentClock(tx) : String(res.timestamp);
                }
                if (res.timestamp) {
                  var tx2 = parseCommentTimestamp(res.timestamp);
                  if (tx2) node.setAttribute('data-date-key', dateKeyLocal(tx2));
                }
              })
              .catch(function (e) {
                setErr(e, 'Не удалось выполнить действие');
                knownIds.delete(tempId);
                node.remove();
                bumpCommentCount(-1);
                inputEl.value = text;
                resizeComposerInput();
              });
          })
          .catch(function (e) {
            if (e && e.message !== 'pending') {
              setErr(e, 'Не удалось отправить комментарий');
            }
          })
          .finally(function () {
            updateSendEnabled();
            resizeComposerInput();
            scrollToBottom();
          });
      }

      sendBtn.addEventListener('click', submitComment);
      if (photoBtnEl && photoInputEl && !photoBtnEl.dataset.bound) {
        photoBtnEl.dataset.bound = '1';
        photoBtnEl.addEventListener('click', function () {
          photoInputEl.click();
        });
        photoInputEl.addEventListener('change', function () {
          var files = photoInputEl.files ? Array.from(photoInputEl.files) : [];
          photoInputEl.value = '';
          if (!files.length) return;
          var maxAdd = Math.max(0, 10 - pendingPhotoFiles.length);
          Promise.all(files.slice(0, maxAdd).map(prepareImageFileForUpload)).then(
            function (items) {
              items.forEach(function (item) {
                if (item) pendingPhotoFiles.push(item);
              });
              renderComposerAttachments();
              updateSendEnabled();
            },
          );
        });
      }
      if (composerAttachmentsEl && !composerAttachmentsEl.dataset.bound) {
        composerAttachmentsEl.dataset.bound = '1';
        composerAttachmentsEl.addEventListener('click', function (e) {
          var rm = e.target.closest('[data-remove-photo]');
          if (rm) {
            var idx = parseInt(rm.getAttribute('data-remove-photo') || '', 10);
            if (!Number.isFinite(idx) || idx < 0 || idx >= pendingPhotoFiles.length) return;
            var removed = pendingPhotoFiles.splice(idx, 1)[0];
            if (removed) {
              try {
                URL.revokeObjectURL(removed.previewUrl);
              } catch (_) {}
            }
            renderComposerAttachments();
            updateSendEnabled();
            return;
          }
          var img = e.target.closest('.composer-attachment img.media-zoomable');
          if (!img) return;
          e.preventDefault();
          e.stopPropagation();
          var urls = pendingPhotoFiles.map(function (item) {
            return item.previewUrl;
          });
          var startIdx = urls.indexOf(photoViewerSrc(img));
          openPhotoViewer(urls, startIdx >= 0 ? startIdx : 0);
        });
      }
      if (replyBannerCloseEl && !replyBannerCloseEl.dataset.bound) {
        replyBannerCloseEl.dataset.bound = '1';
        replyBannerCloseEl.addEventListener('click', function () {
          hideReplyBanner();
        });
      }
      if (postPreviewBtnEl && postPreviewBtnEl.dataset.bound !== '1') {
        postPreviewBtnEl.dataset.bound = '1';
        setPostPreviewReady(false);
        postPreviewBtnEl.addEventListener('click', function () {
          openChannelPost();
        });
      }
      if (postDetailCloseEl && postDetailCloseEl.dataset.bound !== '1') {
        postDetailCloseEl.dataset.bound = '1';
        postDetailCloseEl.addEventListener('click', hidePostDetailOverlay);
      }
      if (postDetailOverlayEl && postDetailOverlayEl.dataset.bound !== '1') {
        postDetailOverlayEl.dataset.bound = '1';
        postDetailOverlayEl.addEventListener('click', function (e) {
          if (e.target === postDetailOverlayEl) hidePostDetailOverlay();
        });
      }
      if (postDetailOpenChannelEl && postDetailOpenChannelEl.dataset.bound !== '1') {
        postDetailOpenChannelEl.dataset.bound = '1';
        postDetailOpenChannelEl.addEventListener('click', function () {
          if (channelPostUrl) {
            openExternalUrl(channelPostUrl);
          } else {
            fetchChannelPostUrl().then(function (url) {
              if (url) openExternalUrl(url);
            });
          }
        });
      }

      /* ——— Emoji picker (как в Telegram): панель вместо клавиатуры, недавние, поиск по разделам ——— */
      var EMOJI_CATEGORIES = [
        { id: 'smileys', title: 'Смайлы', icon: 'smile', list: '😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😗 😙 😚 😋 😛 😝 😜 🤪 🤨 🧐 🤓 😎 🤩 🥳 😏 😒 😞 😔 😟 😕 🙁 ☹️ 😣 😖 😫 😩 🥺 😢 😭 😤 😠 😡 🤬 🤯 😳 🥵 🥶 😱 😨 😰 😥 😓 🤗 🤔 🤭 🤫 🤥 😶 😐 😑 😬 🙄 😯 😦 😧 😮 😲 😴 🤤 😪 😵 🤐 🥴 🤢 🤮 🤧 😷 🤒 🤕 🤑 🤠 😈 👿 👹 👺 🤡 💩 👻 💀 ☠️ 👽 👾 🤖 🎃 😺 😸 😹 😻 😼 😽 🙀 😿 😾' },
        { id: 'people', title: 'Люди и жесты', icon: 'hand', list: '👋 🤚 🖐 ✋ 🖖 👌 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ 👍 👎 ✊ 👊 🤛 🤜 👏 🙌 👐 🤲 🤝 🙏 ✍️ 💅 🤳 💪 👀 👁 👅 👄 🧠 👶 🧒 👦 👧 🧑 👨 👩 🧓 👴 👵 🙍 🙎 🙅 🙆 💁 🙋 🙇 🤦 🤷 💆 💇 🚶 🏃 💃 🕺 👯 🧘' },
        { id: 'nature', title: 'Животные и природа', icon: 'paw', list: '🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🙈 🙉 🙊 🐔 🐧 🐦 🐤 🦆 🦅 🦉 🦇 🐺 🐗 🐴 🦄 🐝 🐛 🦋 🐌 🐞 🐜 🐢 🐍 🦎 🐙 🦑 🦀 🐠 🐟 🐬 🐳 🐋 🦈 🐊 🐅 🐆 🦓 🐘 🦒 🐪 🐕 🐈 🐓 🦃 🕊 🐇 🐿 🌵 🎄 🌲 🌳 🌴 🌱 🌿 ☘️ 🍀 🍁 🍂 🍃 🌺 🌻 🌹 🥀 🌷 🌼 🌸 💐 🌞 🌝 🌙 ⭐ 🌟 ✨ ⚡ 🔥 🌈 ☀️ ⛅ ☁️ ❄️ ☃️ 💧 🌊' },
        { id: 'food', title: 'Еда и напитки', icon: 'utensils', list: '🍏 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🍈 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🥑 🍆 🥔 🥕 🌽 🌶 🥒 🥦 🍄 🥜 🌰 🍞 🥐 🥖 🥨 🧀 🍖 🍗 🥩 🥓 🍔 🍟 🍕 🌭 🥪 🌮 🌯 🥗 🍝 🍜 🍲 🍛 🍣 🍱 🥟 🍤 🍙 🍚 🍘 🍥 🍦 🍧 🍨 🍩 🍪 🎂 🍰 🧁 🥧 🍫 🍬 🍭 🍮 🍯 🍼 🥛 ☕ 🍵 🍶 🍾 🍷 🍸 🍹 🍺 🍻 🥂 🥃 🥤 🍽 🍴 🥄' },
        { id: 'activity', title: 'Активности', icon: 'trophy', list: '⚽ 🏀 🏈 ⚾ 🎾 🏐 🏉 🎱 🏓 🏸 🥅 🏒 🏏 ⛳ 🏹 🎣 🥊 🥋 ⛸ 🎿 🏂 🏋️ 🤸 🏆 🥇 🥈 🥉 🏅 🎖 🎗 🎫 🎟 🎪 🎭 🎨 🎬 🎤 🎧 🎼 🎹 🥁 🎷 🎺 🎸 🎻 🎲 🎯 🎳 🎮 🎰 🧩' },
        { id: 'travel', title: 'Путешествия', icon: 'car', list: '🚗 🚕 🚙 🚌 🚎 🏎 🚓 🚑 🚒 🚐 🚚 🚛 🚜 🛵 🏍 🚲 🛴 🚨 🚔 🚍 🚘 🚖 🚡 🚠 🚟 🚃 🚋 🚞 🚝 🚄 🚅 🚈 🚂 ✈️ 🛫 🛬 🚀 🛸 🚁 ⛵ 🚤 🛥 🚢 ⚓ 🚧 ⛽ 🚏 🚦 🏠 🏡 🏢 🏬 🏥 🏦 🏨 🏪 🏫 🏰 🗼 🗽 ⛪ 🕌 ⛲ ⛺ 🌁 🌃 🌄 🌅 🌆 🌇 🌉 🎠 🎡 🎢 🗺 🏖 🏝 🏔 🗻' },
        { id: 'objects', title: 'Предметы', icon: 'lightbulb', list: '⌚ 📱 💻 ⌨️ 🖥 🖨 🖱 💽 💾 📷 📸 📹 🎥 📞 ☎️ 📺 📻 ⏰ ⌛ 🔋 🔌 💡 🔦 🕯 💸 💵 💴 💶 💷 💰 💳 💎 ⚖️ 🔧 🔨 ⚒ 🛠 ⛏ 🔩 ⚙️ 🔫 💣 🔪 🛡 🔮 💈 🔭 🔬 💊 💉 🧬 🌡 🧹 🧺 🧻 🚽 🚿 🛁 🔑 🗝 🚪 🛋 🛏 🎁 🎈 🎉 🎊 🎀 ✉️ 📩 📦 📫 📝 📁 📅 📌 📍 📎 ✂️ 🔒 🔓 🔔 🔕 📣 📢' },
        { id: 'symbols', title: 'Символы', icon: 'heart', list: '❤️ 🧡 💛 💚 💙 💜 🖤 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💟 ☮️ ✝️ ☪️ ☯️ ♈ ♉ ♊ ♋ ♌ ♍ ♎ ♏ ♐ ♑ ♒ ♓ 🆘 ❌ ⭕ 🛑 ⛔ 📛 🚫 💯 💢 ♨️ ❗ ❕ ❓ ❔ ‼️ ⁉️ ⚠️ ✅ ✔️ ☑️ ❎ ➕ ➖ ➗ ✖️ ➰ 〰️ ➡️ ⬅️ ⬆️ ⬇️ ↗️ ↘️ ↙️ ↖️ 🔄 🔁 🔙 🔚 🔛 🔜 🔝 ♻️ 🔱 ©️ ®️ ™️ 🆗 🆕 🆒 🆓 🔴 🔵 ⚫ ⚪ 🔶 🔷 🔺 🔻 ▶️ ⏸ ⏹ 🎵 🎶 ➿ 🏁 🚩 🏳️ 🏴' },
      ];
      var EMOJI_RECENT_KEY = 'commentbot_recent_emoji';
      var EMOJI_RECENT_MAX = 24;

      function readRecentEmoji() {
        try {
          var raw = JSON.parse(localStorage.getItem(EMOJI_RECENT_KEY) || '[]');
          return Array.isArray(raw)
            ? raw.filter(function (x) { return typeof x === 'string' && x; }).slice(0, EMOJI_RECENT_MAX)
            : [];
        } catch (e) {
          return [];
        }
      }

      function pushRecentEmoji(ch) {
        var list = readRecentEmoji().filter(function (x) { return x !== ch; });
        list.unshift(ch);
        try {
          localStorage.setItem(EMOJI_RECENT_KEY, JSON.stringify(list.slice(0, EMOJI_RECENT_MAX)));
        } catch (e) {}
      }

      function initEmojiPicker() {
        var btn = document.getElementById('emojiBtn');
        var panel = document.getElementById('emojiPanel');
        if (!btn || !panel || !inputEl || btn.dataset.bound === '1') return;
        btn.dataset.bound = '1';
        var tabsEl = panel.querySelector('.emoji-tabs');
        var scrollEl = panel.querySelector('.emoji-scroll');
        var delBtn = document.getElementById('emojiDelete');
        var built = false;
        var isOpen = false;
        var tabButtons = {};

        function sectionHtml(id, title, items) {
          return (
            '<section class="emoji-section" data-cat="' + id + '">' +
            '<div class="emoji-cat-title">' + esc(title) + '</div>' +
            '<div class="emoji-grid">' +
            items.map(function (ch) {
              return '<button type="button" class="emoji-item" data-emoji="' + ch + '" aria-label="' + ch + '">' + ch + '</button>';
            }).join('') +
            '</div></section>'
          );
        }

        function renderRecent() {
          var recent = readRecentEmoji();
          var host = scrollEl.querySelector('[data-cat="recent"]');
          if (host && host.parentNode) host.parentNode.removeChild(host);
          if (!recent.length) {
            if (tabButtons.recent) tabButtons.recent.hidden = true;
            return;
          }
          if (tabButtons.recent) tabButtons.recent.hidden = false;
          scrollEl.insertAdjacentHTML('afterbegin', sectionHtml('recent', 'Недавние', recent));
        }

        function setActiveTab(id) {
          Object.keys(tabButtons).forEach(function (k) {
            tabButtons[k].classList.toggle('active', k === id);
          });
        }

        function build() {
          if (built) return;
          built = true;
          var cats = [{ id: 'recent', title: 'Недавние', icon: 'clock' }].concat(EMOJI_CATEGORIES);
          tabsEl.innerHTML = cats.map(function (c) {
            return '<button type="button" class="emoji-tab" data-tab="' + c.id + '" aria-label="' + esc(c.title) + '">' + miniIcon(c.icon) + '</button>';
          }).join('');
          cats.forEach(function (c) { tabButtons[c.id] = tabsEl.querySelector('[data-tab="' + c.id + '"]'); });
          scrollEl.innerHTML = EMOJI_CATEGORIES.map(function (c) {
            return sectionHtml(c.id, c.title, c.list.split(/\s+/).filter(Boolean));
          }).join('');
          renderRecent();
        }

        function currentSectionId() {
          var secs = scrollEl.querySelectorAll('.emoji-section');
          var top = scrollEl.scrollTop + 12;
          var active = secs.length ? secs[0].getAttribute('data-cat') : '';
          for (var i = 0; i < secs.length; i++) {
            if (secs[i].offsetTop <= top) active = secs[i].getAttribute('data-cat');
          }
          return active;
        }

        function fireInput() {
          inputEl.dispatchEvent(new Event('input', { bubbles: true }));
        }

        function insertEmoji(ch) {
          var start = typeof inputEl.selectionStart === 'number' ? inputEl.selectionStart : inputEl.value.length;
          var end = typeof inputEl.selectionEnd === 'number' ? inputEl.selectionEnd : start;
          inputEl.setRangeText(ch, start, end, 'end');
          fireInput();
          pushRecentEmoji(ch);
        }

        function deleteBeforeCaret() {
          var start = inputEl.selectionStart;
          var end = inputEl.selectionEnd;
          if (typeof start !== 'number') return;
          if (start !== end) {
            inputEl.setRangeText('', start, end, 'end');
          } else if (start > 0) {
            var before = inputEl.value.slice(0, start);
            var parts;
            if (typeof Intl !== 'undefined' && Intl.Segmenter) {
              parts = Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(before)).map(function (x) { return x.segment; });
            } else {
              parts = Array.from(before);
            }
            var cut = parts.length ? parts[parts.length - 1].length : 1;
            inputEl.setRangeText('', start - cut, start, 'end');
          }
          fireInput();
        }

        function setOpen(next) {
          next = !!next && !commentsClosed;
          if (next === isOpen) return;
          var follow = isFeedNearBottom();
          isOpen = next;
          if (next) {
            build();
            renderRecent();
            panel.hidden = false;
            btn.setAttribute('aria-expanded', 'true');
            btn.setAttribute('aria-label', 'Клавиатура');
            btn.innerHTML = miniIcon('keyboard');
            var sel = inputEl.selectionStart;
            inputEl.blur();
            try { inputEl.setSelectionRange(sel, sel); } catch (e) {}
            scrollEl.scrollTop = 0;
            setActiveTab(currentSectionId());
          } else {
            panel.hidden = true;
            btn.setAttribute('aria-expanded', 'false');
            btn.setAttribute('aria-label', 'Эмодзи');
            btn.innerHTML = miniIcon('smile');
          }
          if (follow) window.setTimeout(scrollToBottom, 30);
        }

        btn.innerHTML = miniIcon('smile');
        btn.addEventListener('click', function () {
          if (isOpen) {
            setOpen(false);
            inputEl.focus();
          } else {
            setOpen(true);
          }
        });
        inputEl.addEventListener('focus', function () {
          if (isOpen) setOpen(false);
        });
        window.__miniappCloseEmojiPanel = function () { setOpen(false); };

        tabsEl.addEventListener('click', function (e) {
          var t = e.target.closest ? e.target.closest('[data-tab]') : null;
          if (!t) return;
          var sec = scrollEl.querySelector('[data-cat="' + t.getAttribute('data-tab') + '"]');
          if (sec) scrollEl.scrollTo ? scrollEl.scrollTo({ top: sec.offsetTop - 4, behavior: 'smooth' }) : (scrollEl.scrollTop = sec.offsetTop - 4);
        });
        var spyTimer = null;
        scrollEl.addEventListener('scroll', function () {
          if (spyTimer) return;
          spyTimer = window.setTimeout(function () {
            spyTimer = null;
            setActiveTab(currentSectionId());
          }, 60);
        }, { passive: true });
        scrollEl.addEventListener('click', function (e) {
          var it = e.target.closest ? e.target.closest('[data-emoji]') : null;
          if (!it) return;
          insertEmoji(it.getAttribute('data-emoji'));
        });

        var delTimer = null;
        var delRepeat = null;
        function stopDelete() {
          if (delTimer) window.clearTimeout(delTimer);
          if (delRepeat) window.clearInterval(delRepeat);
          delTimer = delRepeat = null;
        }
        delBtn.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          deleteBeforeCaret();
          stopDelete();
          delTimer = window.setTimeout(function () {
            delRepeat = window.setInterval(deleteBeforeCaret, 55);
          }, 380);
        });
        ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) {
          delBtn.addEventListener(ev, stopDelete);
        });

      }

      inputEl.addEventListener('input', function () {
        resizeComposerInput();
        updateSendEnabled();
      });
      inputEl.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          if (inputEl.value.trim() || pendingPhotoFiles.length > 0) submitComment();
        }
      });
      initEmojiPicker();

      updateSendEnabled();

      var postLoadPromise = loadPost();
      postLoadPromise.catch(function () {});
      Promise.all([postLoadPromise, refreshAdminStateFromServer()])
        .then(function () {
          if (window.__miniappCommentsSuppressed) return;
          return loadComments(true);
        })
        .catch(function () {})
        .then(function () {
        if (chatId && userId) {
          apiFetch(
            '/api/channel-settings?chat_id=' +
              encodeURIComponent(chatId) +
              '&user_id=' +
              encodeURIComponent(userId || '0')
          )
            .then(function (r) {
              return r.json();
            })
            .then(function (data) {
              if (data.manager_url) {
                var btn = document.getElementById('managerBtn');
                btn.href = data.manager_url;
                btn.style.display = 'inline-flex';
              }
            })
            .catch(function () {});
        }
        });

      // Background refresh: pauses while the WebView is hidden, backs off on failures, never nags the user.
      var COMMENTS_POLL_BASE_MS = 15000;
      var COMMENTS_POLL_MAX_MS = 120000;
      var commentsPollDelay = COMMENTS_POLL_BASE_MS;
      var commentsPollTimer = null;
      var commentsPollBusy = false;
      function scheduleCommentsPoll(delay) {
        if (commentsPollTimer) window.clearTimeout(commentsPollTimer);
        commentsPollTimer = window.setTimeout(runCommentsPoll, delay);
      }
      function runCommentsPoll() {
        commentsPollTimer = null;
        if (document.hidden || commentsPollBusy) {
          scheduleCommentsPoll(commentsPollDelay);
          return;
        }
        commentsPollBusy = true;
        loadComments(false, { silent: true })
          .then(function (ok) {
            if (ok === false) {
              commentsPollDelay = Math.min(commentsPollDelay * 2, COMMENTS_POLL_MAX_MS);
            } else if (ok === true) {
              commentsPollDelay = COMMENTS_POLL_BASE_MS;
            }
          })
          .catch(function () {})
          .then(function () {
            commentsPollBusy = false;
            scheduleCommentsPoll(commentsPollDelay);
          });
      }
      function onCommentsPollVisibility() {
        if (!document.hidden) {
          // Coming back to the app: refresh right away instead of waiting out the interval.
          commentsPollDelay = COMMENTS_POLL_BASE_MS;
          scheduleCommentsPoll(300);
        }
      }
      // bootComments() can run again (late user/start-param detection): keep a single poller.
      if (typeof window.__miniappCommentsPollStop === 'function') window.__miniappCommentsPollStop();
      window.__miniappCommentsPollStop = function () {
        if (commentsPollTimer) window.clearTimeout(commentsPollTimer);
        commentsPollTimer = null;
        document.removeEventListener('visibilitychange', onCommentsPollVisibility);
      };
      if (window.__miniappCommentsSuppressed) return;
      document.addEventListener('visibilitychange', onCommentsPollVisibility);
      scheduleCommentsPoll(COMMENTS_POLL_BASE_MS);
    }

    showJoinPage();
    bootHome();
    bootComments();

    if (getBridgeNumericUserId(user) == null) {
      var homeUserRetry = 0;
      var homeUserRetryTimer = window.setInterval(function () {
        homeUserRetry += 1;
        var freshBridge = getWebAppBridge();
        tryReadyBridge(freshBridge);
        var freshUser = resolveBridgeUser(freshBridge);
        var freshUid = getBridgeNumericUserId(freshUser);
        var freshStart = collectStartParam((freshBridge && freshBridge.initDataUnsafe) || {}, freshBridge);
        if (freshStart && freshStart !== startParam) {
          startParam = freshStart;
        }
        if (freshUid != null) {
          window.clearInterval(homeUserRetryTimer);
          user = freshUser;
          window.__miniappLateUserId = freshUid;
          mergedParams = buildMergedSearchParams(user, startParam);
          postId = mergedParams.get('post_id');
          chatId = mergedParams.get('chat_id');
          joinChannelId = mergedParams.get('join_channel_id');
          hasPostContext = !!(postId && chatId);
          if (hasPostContext && !joinChannelId) {
            viewHome.classList.add('hidden');
            viewJoin.classList.add('hidden');
            viewComments.classList.add('hidden');
            if (viewGate) viewGate.classList.add('hidden');
            showMiniappLoading();
            bootComments();
          } else if (!hasPostContext) {
            bootHome();
          }
          return;
        }
        if (homeUserRetry >= 50) {
          window.clearInterval(homeUserRetryTimer);
          if (hasPostContext && !joinChannelId) {
            viewHome.classList.add('hidden');
            viewJoin.classList.add('hidden');
            viewComments.classList.add('hidden');
            if (viewGate) viewGate.classList.add('hidden');
            showMiniappLoading();
            bootComments({ allowWithoutUser: true });
            return;
          }
          var homeErrEl = document.getElementById('homeErr');
          if (homeErrEl) {
            homeErrEl.textContent = inTelegram
              ? 'Не удалось определить профиль. Закройте мини-приложение и откройте снова из @commentvmax_bot.'
              : 'Не удалось определить профиль. Закройте приложение и откройте снова из бота MAX.';
          }
          syncHomeUserBadge(null);
        }
      }, 200);
    }

    if (!hasPostContext && !joinChannelId) {
      var lateStartRetry = 0;
      var lateStartTimer = window.setInterval(function () {
        lateStartRetry += 1;
        var lateBridge = getWebAppBridge();
        tryReadyBridge(lateBridge);
        var lateStart = collectStartParam((lateBridge && lateBridge.initDataUnsafe) || {}, lateBridge);
        if (lateStart) {
          startParam = lateStart;
          mergedParams = buildMergedSearchParams(user, startParam);
          postId = mergedParams.get('post_id');
          chatId = mergedParams.get('chat_id');
          joinChannelId = mergedParams.get('join_channel_id');
          hasPostContext = !!(postId && chatId);
          if (hasPostContext && !joinChannelId) {
            window.clearInterval(lateStartTimer);
            viewHome.classList.add('hidden');
            viewJoin.classList.add('hidden');
            viewComments.classList.add('hidden');
            if (viewGate) viewGate.classList.add('hidden');
            showMiniappLoading();
            bootComments();
            return;
          }
        }
        if (lateStartRetry >= 40) {
          window.clearInterval(lateStartTimer);
        }
      }, 200);
    }
    }

    window.addEventListener('error', function (ev) {
      console.error('[miniapp] Uncaught error:', ev.message, 'at', ev.filename + ':' + ev.lineno, ev.error);
    });
    window.addEventListener('unhandledrejection', function (ev) {
      console.error('[miniapp] Unhandled promise rejection:', ev.reason);
    });

    function preflightBackendInBackground() {
      var healthUrl = apiUrl('/health')
      fetchWithTimeout(healthUrl, { cache: 'no-store' }, 6000)
        .then(function (r) {
          if (!r.ok) throw new Error('health ' + r.status)
          return fetchWithTimeout(apiUrl('/api/config'), { cache: 'no-store' }, 6000)
        })
        .then(function (r) {
          if (!r.ok) throw new Error('config ' + r.status)
          return r.json()
        })
        .then(function () {
          hideBootError()
        })
        .catch(function (e) {
          if (window.__miniappContentReady) {
            hideBootError()
            return
          }
          var commentsView = document.getElementById('view-comments')
          var homeView = document.getElementById('view-home')
          if (
            (commentsView && !commentsView.classList.contains('hidden')) ||
            (homeView && !homeView.classList.contains('hidden'))
          ) {
            hideBootError()
            return
          }
          console.warn('[miniapp] preflight:', e)
          showBootError(
            e,
            'Медленная связь с сервером. Закройте приложение и откройте снова из бота.'
          )
        })
    }

    function startAppWhenReady() {
      var started = false;
      function launchApp() {
        if (started) return;
        started = true;
        initApp();
        if (!hasPostContextInLocation()) {
          preflightBackendInBackground();
        }
      }

      if (hasPostContextInLocation()) {
        launchApp();
        return;
      }

      var attempts = 0;
      var tgScriptRequested = false;
      function run() {
        if (started) return;
        attempts += 1;
        var bridge = getWebAppBridge();
        tryReadyBridge(bridge);
        var unsafe = (bridge && bridge.initDataUnsafe) || {};
        var sp = collectStartParam(unsafe, bridge);
        if (
          !tgScriptRequested &&
          isMiniappTelegramRuntime() &&
          !(window.Telegram && window.Telegram.WebApp)
        ) {
          tgScriptRequested = true;
          loadTelegramWebAppScript().catch(function () {});
        }
        if (sp || hasPostContextInLocation() || attempts >= 5) {
          launchApp();
          return;
        }
        window.setTimeout(run, 50);
      }

      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () {
          window.setTimeout(run, 0);
        });
      } else {
        window.setTimeout(run, 0);
      }
    }

    startAppWhenReady();
