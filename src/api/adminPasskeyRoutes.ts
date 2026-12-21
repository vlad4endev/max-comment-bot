import express from 'express'
import { config } from '../config'
import { createRateLimiter } from '../middleware/rateLimit'
import {
  PasskeyError,
  SUPPORTED_PASSKEY_ALGS,
  adminPasskeyUserHandle,
  countAdminPasskeys,
  decodeBase64Url,
  deleteAdminPasskey,
  getStoredPasskey,
  issuePasskeyChallenge,
  listAdminPasskeys,
  markAdminPasskeyUsed,
  saveAdminPasskey,
  verifyPasskeyAssertion,
  verifyPasskeyRegistration,
  type PasskeyRelyingParty,
} from '../services/adminPasskeys'
import { adminPanelSessionCookieHeader } from '../utils/adminPanelSession'
import { logger } from '../utils/logger'

const CEREMONY_TIMEOUT_MS = 120_000

function originOf(url: string | undefined): string | null {
  if (!url) return null
  try {
    return new URL(url).origin
  } catch {
    return null
  }
}

/**
 * За reverse-proxy без X-Forwarded-* запрос выглядит как http://127.0.0.1:3000,
 * поэтому публичные адреса бота тоже считаются адресами панели.
 */
function relyingParty(req: express.Request): PasskeyRelyingParty {
  const candidates = [
    `${req.protocol}://${req.host}`,
    originOf(process.env.WEBHOOK_URL?.trim()),
    originOf(config.miniAppUrl),
    ...(process.env.ADMIN_PANEL_ORIGIN ?? '').split(',').map((v) => originOf(v.trim())),
  ]
  return { origins: [...new Set(candidates.filter((v): v is string => Boolean(v)))] }
}

function body(req: express.Request): Record<string, unknown> {
  return req.body && typeof req.body === 'object' && !Array.isArray(req.body)
    ? (req.body as Record<string, unknown>)
    : {}
}

function passkeyName(raw: unknown): string {
  const name = typeof raw === 'string' ? raw.normalize('NFKC').replace(/\s+/g, ' ').trim() : ''
  return name.slice(0, 60) || 'Ключ доступа'
}

export interface AdminPasskeyRouteOptions {
  sessionMaxAgeSec: number
  secureCookie: boolean
}

/** Публичные маршруты входа по passkey (Touch ID / Face ID / Windows Hello). */
export function registerPasskeyLoginRoutes(router: express.Router, options: AdminPasskeyRouteOptions): void {
  const loginLimiter = createRateLimiter({
    name: 'panel-passkey-login',
    windowMs: 15 * 60 * 1000,
    max: 20,
    skipSuccessful: true,
    message: 'Слишком много неудачных попыток входа. Подождите несколько минут.',
  })
  const optionsLimiter = createRateLimiter({
    name: 'panel-passkey-options',
    windowMs: 60 * 1000,
    max: 30,
    message: 'Слишком много запросов. Подождите минуту.',
  })

  router.get('/panel-passkey/options', optionsLimiter, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.json({
      has_passkeys: countAdminPasskeys() > 0,
      challenge: issuePasskeyChallenge('login'),
      timeout: CEREMONY_TIMEOUT_MS,
    })
  })

  router.post('/panel-passkey/login', loginLimiter, (req, res) => {
    const b = body(req)
    try {
      const id = decodeBase64Url(b.id, 'id', 1024).toString('base64url')
      const stored = getStoredPasskey(id)
      if (!stored) {
        res.status(401).json({ error: 'Этот ключ не привязан к панели. Войдите по паролю и добавьте его в настройках.' })
        return
      }
      const signCount = verifyPasskeyAssertion(
        {
          clientDataJSON: decodeBase64Url(b.clientDataJSON, 'clientDataJSON'),
          authenticatorData: decodeBase64Url(b.authenticatorData, 'authenticatorData'),
          signature: decodeBase64Url(b.signature, 'signature', 1024),
        },
        stored,
        relyingParty(req),
      )
      markAdminPasskeyUsed(id, signCount)
      res.setHeader(
        'Set-Cookie',
        adminPanelSessionCookieHeader(config.adminPanelSessionSecret, options.sessionMaxAgeSec, options.secureCookie),
      )
      res.json({ ok: true })
    } catch (err) {
      if (err instanceof PasskeyError) {
        logger.warn('admin passkey login rejected', { reason: err.message, ip: req.ip })
        const expired = err.message === 'challenge expired'
        res.status(401).json({
          error: expired ? 'Время на подтверждение истекло. Попробуйте ещё раз.' : 'Не удалось подтвердить вход ключом.',
        })
        return
      }
      throw err
    }
  })
}

/** Управление ключами доступа — только из авторизованной сессии. */
export function registerPasskeyManagementRoutes(secured: express.Router): void {
  secured.get('/passkeys', (_req, res) => {
    res.json({ passkeys: listAdminPasskeys() })
  })

  secured.post('/passkeys/options', (_req, res) => {
    res.json({
      challenge: issuePasskeyChallenge('register'),
      rp_name: 'CommentBot',
      user: {
        id: adminPasskeyUserHandle(config.adminPanelUser),
        name: config.adminPanelUser,
        displayName: `CommentBot · ${config.adminPanelUser}`,
      },
      algs: SUPPORTED_PASSKEY_ALGS,
      exclude: listAdminPasskeys().map((p) => p.id),
      timeout: CEREMONY_TIMEOUT_MS,
    })
  })

  secured.post('/passkeys', (req, res) => {
    const b = body(req)
    try {
      const alg = Number(b.publicKeyAlgorithm)
      const verified = verifyPasskeyRegistration(
        {
          id: decodeBase64Url(b.id, 'id', 1024),
          clientDataJSON: decodeBase64Url(b.clientDataJSON, 'clientDataJSON'),
          authenticatorData: decodeBase64Url(b.authenticatorData, 'authenticatorData'),
          publicKey: decodeBase64Url(b.publicKey, 'publicKey'),
          alg,
        },
        relyingParty(req),
      )
      const saved = saveAdminPasskey(verified, passkeyName(b.name))
      res.status(201).json({ passkey: saved })
    } catch (err) {
      if (err instanceof PasskeyError) {
        logger.warn('admin passkey registration rejected', { reason: err.message })
        const message =
          err.message === 'too many passkeys'
            ? 'Слишком много ключей. Удалите неиспользуемые.'
            : err.message === 'challenge expired'
              ? 'Время на подтверждение истекло. Попробуйте ещё раз.'
              : 'Не удалось сохранить ключ. Попробуйте ещё раз.'
        res.status(400).json({ error: message })
        return
      }
      throw err
    }
  })

  secured.delete('/passkeys/:id', (req, res) => {
    const id = typeof req.params.id === 'string' ? req.params.id : ''
    if (!/^[A-Za-z0-9_-]{1,1400}$/.test(id) || !deleteAdminPasskey(id)) {
      res.status(404).json({ error: 'Ключ не найден' })
      return
    }
    res.json({ ok: true })
  })
}
