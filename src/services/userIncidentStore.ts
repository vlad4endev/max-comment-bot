/**
 * Журнал сбоев, которые видит человек: миниприложение, ответ API 500, обработчик бота.
 * Запись никогда не бросает исключение наружу — сбой журнала не должен ломать запрос.
 */

import { createHash } from 'node:crypto'

import type { Database as SqliteDatabase } from 'better-sqlite3'

import { getDb } from '../db/database'
import { sendAdminAlert } from '../utils/alertService'
import { logger, redactSecrets } from '../utils/logger'

export type UserIncidentSource = 'miniapp' | 'api' | 'bot'

export type UserIncidentInput = {
  source: UserIncidentSource
  route?: string | null
  userMessage?: string | null
  rawError?: string | null
  platform?: string | null
  chatId?: string | null
  postId?: string | null
}

export type UserIncidentRow = {
  id: number
  source: string
  route: string | null
  user_message: string | null
  raw_error: string | null
  platform: string | null
  chat_id: string | null
  post_id: string | null
  hit_count: number
  first_seen_at: number
  last_seen_at: number
  status: string
}

const MAX_OPEN_LIST = 50
const MAX_ROWS = 2000
const MAX_NEW_PER_MINUTE = 30

const SOURCE_LABEL: Record<UserIncidentSource, string> = {
  miniapp: 'миниприложении',
  api: 'API',
  bot: 'боте',
}

let schemaReady = false
let newWindowStart = 0
let newFingerprints = 0

export function incidentFingerprint(source: string, route: string, rawError: string): string {
  const norm = rawError
    .toLowerCase()
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, '#')
    .replace(/\d{5,}/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180)
  return createHash('sha256').update(`${source}|${route}|${norm}`).digest('hex').slice(0, 32)
}

function clipText(value: unknown, max: number): string | null {
  if (value == null) {
    return null
  }
  const text = redactSecrets(String(value).replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim())
  if (!text) {
    return null
  }
  return text.slice(0, max)
}

function clipId(value: unknown, max: number): string | null {
  const text = clipText(value, max)
  if (!text || !/^[A-Za-z0-9_.:@-]+$/.test(text)) {
    return null
  }
  return text
}

function allowNewFingerprint(now: number): boolean {
  if (now - newWindowStart > 60_000) {
    newWindowStart = now
    newFingerprints = 0
  }
  if (newFingerprints >= MAX_NEW_PER_MINUTE) {
    return false
  }
  newFingerprints += 1
  return true
}

export function initUserIncidentSchema(db: SqliteDatabase): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_incidents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fingerprint TEXT NOT NULL UNIQUE,
      source TEXT NOT NULL,
      route TEXT,
      user_message TEXT,
      raw_error TEXT,
      platform TEXT,
      chat_id TEXT,
      post_id TEXT,
      hit_count INTEGER NOT NULL DEFAULT 1,
      first_seen_at INTEGER NOT NULL,
      last_seen_at INTEGER NOT NULL,
      acked_at INTEGER,
      status TEXT NOT NULL DEFAULT 'open'
    );
    CREATE INDEX IF NOT EXISTS idx_user_incidents_status_last
      ON user_incidents (status, last_seen_at DESC);
  `)
}

function ensureSchema(): boolean {
  if (schemaReady) {
    return true
  }
  try {
    initUserIncidentSchema(getDb())
    schemaReady = true
    return true
  } catch (err: unknown) {
    logger.warn('[userIncident] не удалось создать таблицу', err)
    return false
  }
}

function pruneOld(db: SqliteDatabase): void {
  const row = db.prepare('SELECT COUNT(*) AS n FROM user_incidents').get() as { n: number }
  if (row.n <= MAX_ROWS) {
    return
  }
  db.prepare(
    `DELETE FROM user_incidents WHERE id IN (
       SELECT id FROM user_incidents WHERE status = 'acked' ORDER BY last_seen_at ASC LIMIT 200
     )`,
  ).run()
  const left = db.prepare('SELECT COUNT(*) AS n FROM user_incidents').get() as { n: number }
  if (left.n <= MAX_ROWS) {
    return
  }
  db.prepare(
    `DELETE FROM user_incidents WHERE id IN (
       SELECT id FROM user_incidents ORDER BY last_seen_at ASC LIMIT ?
     )`,
  ).run(left.n - MAX_ROWS)
}

function notifyOperator(input: UserIncidentInput, source: UserIncidentSource, route: string | null, rawError: string | null, userMessage: string | null): void {
  const shown = userMessage || rawError || 'сбой без текста'
  const where = SOURCE_LABEL[source]
  void sendAdminAlert(`user_visible:${source}`, `Пользователь видит сбой в ${where}: ${shown}`, {
    route,
    raw: rawError,
    platform: input.platform ?? null,
    chatId: input.chatId ?? null,
    postId: input.postId ?? null,
  }).catch(() => {
    /* доставка алерта не должна ронять запись инцидента */
  })
}

export type IncidentWriteResult =
  | { action: 'ignored' | 'capped' }
  | {
      action: 'created' | 'updated' | 'reopened'
      source: UserIncidentSource
      route: string | null
      rawError: string | null
      userMessage: string | null
      platform: string | null
      chatId: string | null
      postId: string | null
    }

/** Пишет инцидент в переданную базу. Таблица должна уже существовать. */
export function writeUserIncident(db: SqliteDatabase, input: UserIncidentInput): IncidentWriteResult {
  const source = input.source
  const rawError = clipText(input.rawError, 500)
  const userMessage = clipText(input.userMessage, 200)
  const route = clipText(input.route, 160)
  const platform = clipId(input.platform, 16)
  const chatId = clipId(input.chatId, 32)
  const postId = clipId(input.postId, 64)
  const fingerprintSource = rawError || userMessage
  if (!fingerprintSource) {
    return { action: 'ignored' }
  }
  const fingerprint = incidentFingerprint(source, route ?? '', fingerprintSource)
  const existing = db
    .prepare('SELECT status FROM user_incidents WHERE fingerprint = ?')
    .get(fingerprint) as { status: string } | undefined
  const now = Date.now()
  if (!existing && !allowNewFingerprint(now)) {
    return { action: 'capped' }
  }
  db.prepare(
    `INSERT INTO user_incidents (
       fingerprint, source, route, user_message, raw_error, platform, chat_id, post_id,
       hit_count, first_seen_at, last_seen_at, acked_at, status
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, NULL, 'open')
     ON CONFLICT(fingerprint) DO UPDATE SET
       hit_count = user_incidents.hit_count + 1,
       last_seen_at = excluded.last_seen_at,
       user_message = COALESCE(excluded.user_message, user_incidents.user_message),
       raw_error = COALESCE(excluded.raw_error, user_incidents.raw_error),
       route = COALESCE(excluded.route, user_incidents.route),
       platform = COALESCE(excluded.platform, user_incidents.platform),
       chat_id = COALESCE(excluded.chat_id, user_incidents.chat_id),
       post_id = COALESCE(excluded.post_id, user_incidents.post_id),
       status = 'open',
       acked_at = NULL`,
  ).run(fingerprint, source, route, userMessage, rawError, platform, chatId, postId, now, now)
  try {
    pruneOld(db)
  } catch {
    /* строка уже записана */
  }
  const action = !existing ? 'created' : existing.status === 'acked' ? 'reopened' : 'updated'
  return { action, source, route, rawError, userMessage, platform, chatId, postId }
}

export function recordUserIncident(input: UserIncidentInput): void {
  try {
    if (!ensureSchema()) {
      return
    }
    const written = writeUserIncident(getDb(), input)
    if (written.action === 'created' || written.action === 'reopened') {
      notifyOperator(
        { ...input, platform: written.platform, chatId: written.chatId, postId: written.postId },
        written.source,
        written.route,
        written.rawError,
        written.userMessage,
      )
    }
  } catch (err: unknown) {
    logger.warn('[userIncident] record failed', err)
  }
}

export function listOpenUserIncidents(limit = 20): UserIncidentRow[] {
  return listUserIncidents({ status: 'open', limit, maxLimit: MAX_OPEN_LIST })
}

export function listUserIncidents(options: {
  status?: 'open' | 'acked' | 'all'
  limit?: number
  maxLimit?: number
} = {}): UserIncidentRow[] {
  try {
    if (!ensureSchema()) {
      return []
    }
    const maxLimit = options.maxLimit ?? 200
    const capped = Math.min(Math.max(1, options.limit ?? 50), maxLimit)
    const status = options.status ?? 'open'
    if (status === 'all') {
      return getDb()
        .prepare(
          `SELECT id, source, route, user_message, raw_error, platform, chat_id, post_id,
                  hit_count, first_seen_at, last_seen_at, status
           FROM user_incidents
           ORDER BY last_seen_at DESC
           LIMIT ?`,
        )
        .all(capped) as UserIncidentRow[]
    }
    return getDb()
      .prepare(
        `SELECT id, source, route, user_message, raw_error, platform, chat_id, post_id,
                hit_count, first_seen_at, last_seen_at, status
         FROM user_incidents
         WHERE status = ?
         ORDER BY last_seen_at DESC
         LIMIT ?`,
      )
      .all(status, capped) as UserIncidentRow[]
  } catch (err: unknown) {
    logger.warn('[userIncident] list failed', err)
    return []
  }
}

export function countOpenUserIncidents(): number {
  try {
    if (!ensureSchema()) {
      return 0
    }
    const row = getDb()
      .prepare(`SELECT COUNT(*) AS n FROM user_incidents WHERE status = 'open'`)
      .get() as { n: number }
    return row.n
  } catch (err: unknown) {
    logger.warn('[userIncident] count failed', err)
    return 0
  }
}

export function listOpenUserIncidentsUpdatedSince(sinceMs: number, limit = 8): UserIncidentRow[] {
  try {
    if (!ensureSchema()) {
      return []
    }
    const capped = Math.min(Math.max(1, limit), MAX_OPEN_LIST)
    return getDb()
      .prepare(
        `SELECT id, source, route, user_message, raw_error, platform, chat_id, post_id,
                hit_count, first_seen_at, last_seen_at, status
         FROM user_incidents
         WHERE status = 'open' AND last_seen_at >= ?
         ORDER BY hit_count DESC, last_seen_at DESC
         LIMIT ?`,
      )
      .all(sinceMs, capped) as UserIncidentRow[]
  } catch (err: unknown) {
    logger.warn('[userIncident] recent list failed', err)
    return []
  }
}

export function ackUserIncident(id: number): boolean {
  try {
    if (!ensureSchema() || !Number.isInteger(id) || id <= 0) {
      return false
    }
    const result = getDb()
      .prepare(
        `UPDATE user_incidents
         SET status = 'acked', acked_at = ?
         WHERE id = ? AND status = 'open'`,
      )
      .run(Date.now(), id)
    return result.changes > 0
  } catch (err: unknown) {
    logger.warn('[userIncident] ack failed', err)
    return false
  }
}
