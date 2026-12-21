(function () {
  'use strict';

  var API = '/api/admin';
  var LOCAL_KEY = 'cb.passkey.local';
  var OFFER_KEY = 'cb.passkey.offer';

  function toB64u(buf) {
    var bytes = new Uint8Array(buf);
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function fromB64u(str) {
    var b64 = str.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    var bin = atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out.buffer;
  }

  function storageGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function storageSet(key, value) {
    try {
      if (value == null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, value);
    } catch (e) {
      /* приватный режим Safari */
    }
  }

  function supported() {
    return !!(window.PublicKeyCredential && navigator.credentials && window.isSecureContext);
  }

  function platformAvailable() {
    if (!supported() || !PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) {
      return Promise.resolve(false);
    }
    return PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(function () {
      return false;
    });
  }

  function conditionalAvailable() {
    if (!supported() || !PublicKeyCredential.isConditionalMediationAvailable) return Promise.resolve(false);
    return PublicKeyCredential.isConditionalMediationAvailable().catch(function () {
      return false;
    });
  }

  function detectDevice() {
    var ua = navigator.userAgent || '';
    var uaPlatform = (navigator.userAgentData && navigator.userAgentData.platform) || '';
    var touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
    var os = 'Устройство';
    var method = 'ключ доступа';
    if (/iPhone/.test(ua)) {
      os = 'iPhone';
      method = 'Face ID';
    } else if (/iPad/.test(ua) || touchMac) {
      os = 'iPad';
      method = 'Touch ID';
    } else if (/Mac/.test(uaPlatform) || /Macintosh|Mac OS X/.test(ua)) {
      os = 'Mac';
      method = 'Touch ID';
    } else if (/Windows/.test(uaPlatform) || /Windows/.test(ua)) {
      os = 'Windows';
      method = 'Windows Hello';
    } else if (/Android/.test(uaPlatform) || /Android/.test(ua)) {
      os = 'Android';
      method = 'отпечаток';
    } else if (/Linux/.test(uaPlatform) || /Linux/.test(ua)) {
      os = 'Linux';
    }
    var browser = 'браузер';
    if (/YaBrowser/.test(ua)) browser = 'Яндекс Браузер';
    else if (/Edg\//.test(ua)) browser = 'Edge';
    else if (/OPR\//.test(ua)) browser = 'Opera';
    else if (/Firefox\//.test(ua)) browser = 'Firefox';
    else if (/Chrome\//.test(ua)) browser = 'Chrome';
    else if (/Safari\//.test(ua)) browser = 'Safari';
    return { os: os, browser: browser, method: method, name: os + ' · ' + browser };
  }

  function readJson(r) {
    return r
      .json()
      .catch(function () {
        return {};
      })
      .then(function (j) {
        if (!r.ok) {
          var err = new Error((j && j.error) || 'Ошибка ' + r.status);
          err.status = r.status;
          throw err;
        }
        return j;
      });
  }

  function request(path, opts) {
    opts = opts || {};
    return fetch(API + path, {
      method: opts.method || 'GET',
      credentials: 'same-origin',
      headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store',
    }).then(readJson);
  }

  function friendlyError(err) {
    if (!err) return new Error('Не удалось');
    var name = err.name || '';
    if (name === 'NotAllowedError' || name === 'AbortError') {
      var e = new Error('Подтверждение отменено');
      e.cancelled = true;
      return e;
    }
    if (name === 'InvalidStateError') {
      var dup = new Error('Этот ключ уже подключён на этом устройстве');
      dup.duplicate = true;
      return dup;
    }
    if (name === 'SecurityError') {
      return new Error('Браузер не разрешил ключ для этого адреса. Откройте панель по HTTPS-домену.');
    }
    return err instanceof Error ? err : new Error(String(err));
  }

  function loginOptions() {
    return request('/panel-passkey/options');
  }

  /** opts: { mediation?: 'conditional', signal?, options? } — options из loginOptions(), чтобы не просить второй challenge. */
  function login(opts) {
    opts = opts || {};
    var optsPromise = opts.options ? Promise.resolve(opts.options) : loginOptions();
    return optsPromise
      .then(function (o) {
        var req = {
          publicKey: {
            challenge: fromB64u(o.challenge),
            rpId: window.location.hostname,
            timeout: o.timeout,
            userVerification: 'required',
            allowCredentials: [],
          },
        };
        if (opts.mediation) req.mediation = opts.mediation;
        if (opts.signal) req.signal = opts.signal;
        return navigator.credentials.get(req);
      })
      .catch(function (err) {
        throw friendlyError(err);
      })
      .then(function (cred) {
        if (!cred) throw friendlyError({ name: 'NotAllowedError' });
        return request('/panel-passkey/login', {
          method: 'POST',
          body: {
            id: cred.id,
            clientDataJSON: toB64u(cred.response.clientDataJSON),
            authenticatorData: toB64u(cred.response.authenticatorData),
            signature: toB64u(cred.response.signature),
          },
        }).then(function (res) {
          storageSet(LOCAL_KEY, cred.id);
          return res;
        });
      });
  }

  function register(name) {
    return request('/passkeys/options', { method: 'POST', body: {} })
      .then(function (o) {
        return navigator.credentials.create({
          publicKey: {
            challenge: fromB64u(o.challenge),
            rp: { id: window.location.hostname, name: o.rp_name },
            user: { id: fromB64u(o.user.id), name: o.user.name, displayName: o.user.displayName },
            pubKeyCredParams: o.algs.map(function (alg) {
              return { type: 'public-key', alg: alg };
            }),
            authenticatorSelection: {
              authenticatorAttachment: 'platform',
              residentKey: 'required',
              requireResidentKey: true,
              userVerification: 'required',
            },
            excludeCredentials: o.exclude.map(function (id) {
              return { type: 'public-key', id: fromB64u(id) };
            }),
            attestation: 'none',
            timeout: o.timeout,
          },
        });
      })
      .catch(function (err) {
        throw friendlyError(err);
      })
      .then(function (cred) {
        var resp = cred.response;
        if (!resp.getPublicKey || !resp.getAuthenticatorData) {
          throw new Error('Браузер устарел: обновите его, чтобы включить вход по ключу.');
        }
        var publicKey = resp.getPublicKey();
        if (!publicKey) throw new Error('Этот способ подписи не поддерживается. Попробуйте другой браузер.');
        return request('/passkeys', {
          method: 'POST',
          body: {
            id: cred.id,
            clientDataJSON: toB64u(resp.clientDataJSON),
            authenticatorData: toB64u(resp.getAuthenticatorData()),
            publicKey: toB64u(publicKey),
            publicKeyAlgorithm: resp.getPublicKeyAlgorithm(),
            name: name || detectDevice().name,
          },
        }).then(function (res) {
          storageSet(LOCAL_KEY, cred.id);
          storageSet(OFFER_KEY, null);
          return res.passkey;
        });
      });
  }

  function list() {
    return request('/passkeys').then(function (j) {
      return j.passkeys || [];
    });
  }

  function remove(id) {
    return request('/passkeys/' + encodeURIComponent(id), { method: 'DELETE' }).then(function () {
      if (storageGet(LOCAL_KEY) === id) storageSet(LOCAL_KEY, null);
    });
  }

  window.CBPasskey = {
    supported: supported,
    platformAvailable: platformAvailable,
    conditionalAvailable: conditionalAvailable,
    device: detectDevice,
    loginOptions: loginOptions,
    login: login,
    register: register,
    list: list,
    remove: remove,
    localId: function () {
      return storageGet(LOCAL_KEY);
    },
    offerDismissed: function () {
      return storageGet(OFFER_KEY) === 'dismissed';
    },
    dismissOffer: function () {
      storageSet(OFFER_KEY, 'dismissed');
    },
  };
})();
