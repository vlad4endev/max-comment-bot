(function () {
  'use strict';

  var PK = window.CBPasskey;
  var NEXT = '/admin#dashboard';

  function $(id) {
    return document.getElementById(id);
  }

  function icons() {
    if (window.lucide && window.lucide.createIcons) window.lucide.createIcons();
  }

  var form = $('loginForm');
  var submit = $('loginSubmit');
  var errorEl = $('loginError');
  var passkeyBtn = $('passkeyBtn');
  var conditionalAbort = null;
  var loginOptions = null;
  var loginOptionsAt = 0;
  var device = PK.device();
  var platformReady = false;

  function showError(el, message) {
    el.textContent = message || '';
    el.hidden = !message;
    if (message) {
      var card = el.closest('.auth-card');
      card.classList.remove('is-shaking');
      void card.offsetWidth;
      card.classList.add('is-shaking');
    }
  }

  function setBusy(btn, busy, label) {
    btn.disabled = busy;
    btn.classList.toggle('is-busy', busy);
    if (label) btn.querySelector('.auth-submit-label').textContent = label;
  }

  function go() {
    window.location.replace(NEXT);
  }

  function shouldOfferPasskey() {
    return platformReady && !PK.localId() && !PK.offerDismissed();
  }

  function showOffer() {
    $('offerTitle').textContent = 'Входить по ' + device.method + '?';
    $('offerEnableLabel').textContent = 'Включить ' + device.method;
    $('offerLead').textContent =
      device.method === 'Touch ID' || device.method === 'отпечаток'
        ? 'В следующий раз не нужно вводить пароль — достаточно приложить палец. Пароль продолжит работать.'
        : 'В следующий раз не нужно вводить пароль — достаточно подтвердить вход через ' +
          device.method +
          '. Пароль продолжит работать.';
    $('loginCard').hidden = true;
    $('offerCard').hidden = false;
    $('offerEnable').focus();
  }

  function stopConditional() {
    if (conditionalAbort) {
      conditionalAbort.abort();
      conditionalAbort = null;
    }
  }

  function startConditional() {
    PK.conditionalAvailable().then(function (ok) {
      if (!ok) return;
      conditionalAbort = new AbortController();
      PK.login({ mediation: 'conditional', signal: conditionalAbort.signal })
        .then(go)
        .catch(function (err) {
          if (err && err.cancelled) return;
          showError(errorEl, err.message);
        });
    });
  }

  function passkeyLogin() {
    stopConditional();
    showError(errorEl, '');
    passkeyBtn.disabled = true;
    passkeyBtn.classList.add('is-busy');
    var opts = loginOptions && Date.now() - loginOptionsAt < 4 * 60 * 1000 ? loginOptions : null;
    loginOptions = null;
    PK.login({ options: opts })
      .then(go)
      .catch(function (err) {
        passkeyBtn.disabled = false;
        passkeyBtn.classList.remove('is-busy');
        if (!err.cancelled) showError(errorEl, err.message);
      });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var username = $('username').value.trim();
    var password = $('password').value;
    if (!username || !password) {
      showError(errorEl, 'Введите логин и пароль');
      (username ? $('password') : $('username')).focus();
      return;
    }
    stopConditional();
    showError(errorEl, '');
    setBusy(submit, true, 'Входим…');
    fetch('/api/admin/panel-login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: username, password: password }),
    })
      .then(function (r) {
        if (r.status === 429) throw new Error('Слишком много попыток. Подождите несколько минут.');
        if (!r.ok) throw new Error('Неверный логин или пароль');
        if (shouldOfferPasskey()) {
          showOffer();
        } else {
          go();
        }
      })
      .catch(function (ex) {
        setBusy(submit, false, 'Войти');
        showError(errorEl, ex.message === 'Failed to fetch' ? 'Нет связи с сервером' : ex.message);
        $('password').select();
      });
  });

  $('togglePassword').addEventListener('click', function () {
    var input = $('password');
    var show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    this.setAttribute('aria-label', show ? 'Скрыть пароль' : 'Показать пароль');
    this.title = show ? 'Скрыть пароль' : 'Показать пароль';
    this.innerHTML = '<i data-lucide="' + (show ? 'eye-off' : 'eye') + '"></i>';
    icons();
    input.focus();
  });

  function capsCheck(e) {
    if (e.getModifierState) $('capsHint').hidden = !e.getModifierState('CapsLock');
  }
  $('password').addEventListener('keyup', capsCheck);
  $('password').addEventListener('keydown', capsCheck);
  $('password').addEventListener('blur', function () {
    $('capsHint').hidden = true;
  });

  passkeyBtn.addEventListener('click', passkeyLogin);

  $('offerSkip').addEventListener('click', function () {
    PK.dismissOffer();
    go();
  });

  $('offerEnable').addEventListener('click', function () {
    var btn = this;
    showError($('offerError'), '');
    setBusy(btn, true);
    PK.register()
      .then(go)
      .catch(function (err) {
        setBusy(btn, false);
        if (err.duplicate) {
          go();
          return;
        }
        if (!err.cancelled) showError($('offerError'), err.message);
      });
  });

  icons();

  if (!PK.supported()) {
    $('username').focus();
    return;
  }

  Promise.all([PK.platformAvailable(), PK.loginOptions().catch(function () { return null; })]).then(function (res) {
    platformReady = res[0];
    var opts = res[1];
    if (opts && opts.has_passkeys) {
      loginOptions = opts;
      loginOptionsAt = Date.now();
      $('passkeyLabel').textContent = platformReady ? 'Войти с ' + device.method : 'Войти с ключом доступа';
      $('passkeySub').textContent = platformReady
        ? 'Без пароля — ' + (device.method === 'Face ID' ? 'взгляните на экран' : 'подтвердите на ' + device.os)
        : 'Подтвердите вход на телефоне или ключе';
      $('passkeyBlock').hidden = false;
      if (PK.localId()) {
        passkeyBtn.focus();
      } else {
        $('username').focus();
      }
      startConditional();
    } else {
      $('username').focus();
      if (platformReady) {
        $('passkeyNote').innerHTML =
          '<i data-lucide="fingerprint"></i> После входа можно включить вход по ' + device.method + '.';
        $('passkeyNote').hidden = false;
        icons();
      }
    }
  });
})();
