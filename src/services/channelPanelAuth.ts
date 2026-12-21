import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

import type Database from 'better-sqlite3'

import { config } from '../config'
import { getDb } from '../db/database'

export const CHANNEL_PANEL_COOKIE_NAME = 'channel_panel'
export const CHANNEL_PANEL_SESSION_MAX_AGE_SEC = 7 * 24 * 60 * 60
export const CHANNEL_PANEL_LOGIN_TOKEN_TTL_MS = 15 * 60 * 1000

const SESSION_VERSION = 1

function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex')
}

/** Separate key so a channel-admin cookie can never pass as the operator's panel session. */
function sessionKey(secret: string): string {
  return `${secret}:channel-panel`
}

export function signChannelPanelSession(secret: string, userId: number, nowMs: number = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ v: SESSION_VERSION, uid: userId, iat: nowMs }), 'utf8').toString(
    'base64url',
  )
  const sig = createHmac('sha256', sessionKey(secret)).update(payload).digest('base64url')
  return `${payload}.${sig}`
}

export function verifyChannelPanelSession(
  secret: string,
  raw: string | null | undefined,
  nowMs: number = Date.now(),
): number | null {
  if (!raw) {
    return null
  }
  const dot = raw.indexOf('.')
  if (dot <= 0) {
    return null
  }
  const payload = raw.slice(0, dot)
  const sig = Buffer.from(raw.slice(dot + 1), 'utf8')
  const expected = Buffer.from(createHmac('sha256', sessionKey(secret)).update(payload).digest('base64url'), 'utf8')
  if (sig.length !== expected.length || !timingSafeEqual(sig, expected)) {
    return null
  }
  let parsed: { v?: unknown; uid?: unknown; iat?: unknown }
  try {
    parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as typeof parsed
  } catch {
    return null
  }
  if (parsed.v !== SESSION_VERSION || typeof parsed.iat !== 'number' || typeof parsed.uid !== 'number') {
    return null
  }
  if (!Number.isInteger(parsed.uid) || parsed.uid <= 0) {
    return null
  }
  if (nowMs - parsed.iat > CHANNEL_PANEL_SESSION_MAX_AGE_SEC * 1000 || parsed.iat > nowMs + 60_000) {
    return null
  }
  return parsed.uid
}

export function channelPanelSessionCookieHeader(value: string, secure: boolean): string {
  // Lax: the cabinet is opened from messenger links; mutations additionally require a custom header.
  const parts = [
    `${CHANNEL_PANEL_COOKIE_NAME}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${CHANNEL_PANEL_SESSION_MAX_AGE_SEC}`,
  ]
  if (secure) {
    parts.push('Secure')
  }
  return parts.join('; ')
}

export function channelPanelLogoutCookieHeader(secure: boolean): string {
  const parts = [`${CHANNEL_PANEL_COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0']
  if (secure) {
    parts.push('Secure')
  }
  return parts.join('; ')
}

/** One-time login links sent by the bot / Mini App; only the sha256 of a token is stored. */
export class ChannelPanelLoginTokenStore {
  constructor(private readonly db: () => Database.Database = getDb) {}

  create(userId: number, nowMs: number = Date.now()): string {
    const token = randomBytes(24).toString('base64url')
    const db = this.db()
    db.prepare('DELETE FROM channel_panel_login_tokens WHERE expires_at < ?').run(nowMs - 24 * 3600 * 1000)
    db.prepare('INSERT INTO channel_panel_login_tokens (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(
      hashToken(token),
      userId,
      nowMs + CHANNEL_PANEL_LOGIN_TOKEN_TTL_MS,
    )
    return token
  }

  /** Returns the user id and burns the token, or null when it is unknown, used or expired. */
  consume(token: string, nowMs: number = Date.now()): number | null {
    if (!/^[A-Za-z0-9_-]{16,128}$/.test(token)) {
      return null
    }
    const r = this.db()
      .prepare(
        `UPDATE channel_panel_login_tokens SET used_at = ?
         WHERE token_hash = ? AND used_at IS NULL AND expires_at >= ?
         RETURNING user_id`,
      )
      .get(nowMs, hashToken(token), nowMs) as { user_id: number } | undefined
    return r?.user_id ?? null
  }
}

export const channelPanelLoginTokenStore = new ChannelPanelLoginTokenStore()

/** Public origin of this server (where /admin is served), derived from the Mini App URL. */
export function resolvePublicBaseUrl(): string | null {
  const candidates = [process.env.PUBLIC_BASE_URL, config.miniAppUrl, process.env.WEBHOOK_URL]
  for (const raw of candidates) {
    const t = (raw ?? '').trim()
    if (!t) continue
    try {
      return new URL(t).origin
    } catch {
      /* try next */
    }
  }
  return null
}

export function createChannelPanelLoginLink(userId: number): { url: string; expires_in_sec: number } | null {
  const base = resolvePublicBaseUrl()
  if (!base) {
    return null
  }
  const token = channelPanelLoginTokenStore.create(userId)
  return {
    url: `${base}/admin/channel/login?token=${encodeURIComponent(token)}`,
    expires_in_sec: Math.round(CHANNEL_PANEL_LOGIN_TOKEN_TTL_MS / 1000),
  }
}
