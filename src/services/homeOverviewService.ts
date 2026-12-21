import type Database from 'better-sqlite3'

import { getDb } from '../db/database'
import { zonedLocalToUtc, zonedParts } from './autopostSchedule'

const MAX_SCAN_ROWS = 500
const SNIPPET_LEN = 180

export interface PendingBooking {
  comment_id: string
  post_id: string
  chat_id: number
  user_id: number
  username: string
  avatar_url: string | null
  text: string
  photo_count: number
  timestamp: string
  post_title: string
  post_photo_url: string | null
  /** Платформа, где оставлена бронь (источник комментария). */
  source: BookingSource
  /** Канал-источник поста в Telegram, если пост пришёл из TG. */
  tg_channel_id: string | null
  /** Для TG-брони: id комментария и чата обсуждений в Telegram. */
  tg_comment_id: number | null
  tg_chat_id: number | null
  /** ID сообщения поста в MAX и его публичная ссылка. */
  message_mid: string | null
  max_post_url: string | null
  /** ID поста в TG-канале (если пост пересылался из Telegram). */
  tg_post_msg_id: number | null
}

export type BookingSource = 'max' | 'telegram'

interface PendingRow {
  comment_id: string
  post_id: string
  user_id: number
  username: string
  text: string
  timestamp: string
  data: string
  chat_id: number
  post_text: string | null
  post_photo_url: string | null
  post_data: string
  tg_comment_id: number | null
  tg_chat_id: number | null
  message_mid: string | null
  source: string
}

function snippet(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat
}

function parseData(raw: string): Record<string, unknown> {
  try {
    const v = JSON.parse(raw) as unknown
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function isAnswered(data: Record<string, unknown>): boolean {
  if (data.answered_in_telegram === true) {
    return true
  }
  if (Array.isArray(data.replies) && data.replies.length > 0) {
    return true
  }
  return typeof data.reply === 'object' && data.reply !== null
}

export interface PendingBookingsOptions {
  /** Платформы, брони с которых нужны. По умолчанию обе. */
  sources?: readonly BookingSource[]
  /**
   * ID TG-каналов пользователя. Посты, у которых известен канал-источник вне этого списка,
   * пропускаются (один MAX-канал может быть связан с несколькими TG-каналами).
   */
  tgChannelIds?: ReadonlySet<string>
  /**
   * Сколько миллисекунд можно переиспользовать общий снимок броней за период. better-sqlite3
   * синхронный: без снимка каждый запрос каждого админа блокирует event loop заново.
   */
  cacheTtlMs?: number
  /** Верхняя граница окна броней (не включая). Брони с этого момента относятся к следующему дню. */
  untilIso?: string
}

/** Верхняя граница общего снимка: защита памяти при аномальном потоке комментариев. */
const GLOBAL_SCAN_LIMIT = 20_000

interface PendingSnapshot {
  at: number
  items: PendingBooking[]
}

const snapshotsByDb = new WeakMap<Database.Database, Map<string, PendingSnapshot>>()

function scanPendingSnapshot(
  sinceIso: string,
  sources: readonly BookingSource[],
  db: Database.Database,
  untilIso?: string,
): PendingBooking[] {
  const sourcePlaceholders = sources.map(() => '?').join(', ')
  const untilClause = untilIso ? 'AND c.timestamp < ?' : ''
  const rows = db
    .prepare(
      `SELECT c.comment_id, c.post_id, c.user_id, c.username, c.text, c.timestamp, c.data,
              p.chat_id AS chat_id, p.text AS post_text, p.photo_url AS post_photo_url,
              p.data AS post_data, p.message_mid AS message_mid,
              c.tg_comment_id AS tg_comment_id, c.tg_chat_id AS tg_chat_id,
              COALESCE(c.source, 'max') AS source
       FROM comments c
       INNER JOIN posts p ON p.post_id = c.post_id
       WHERE c.timestamp >= ?
         ${untilClause}
         AND COALESCE(c.source, 'max') IN (${sourcePlaceholders})
         AND CASE WHEN json_valid(c.data) THEN COALESCE(json_extract(c.data, '$.posted_as_channel'), 0) ELSE 0 END != 1
         AND c.comment_id = (
           SELECT c2.comment_id FROM comments c2
           WHERE c2.post_id = c.post_id
             AND CASE WHEN json_valid(c2.data) THEN COALESCE(json_extract(c2.data, '$.posted_as_channel'), 0) ELSE 0 END != 1
           ORDER BY c2.timestamp ASC, c2.rowid ASC LIMIT 1)
       ORDER BY c.timestamp DESC
       LIMIT ${GLOBAL_SCAN_LIMIT}`,
    )
    .all(...(untilIso ? [sinceIso, untilIso, ...sources] : [sinceIso, ...sources])) as PendingRow[]

  const out: PendingBooking[] = []
  for (const row of rows) {
    const data = parseData(row.data)
    if (isAnswered(data)) {
      continue
    }
    const postData = parseData(row.post_data)
    const postTgChannel =
      typeof postData.tg_channel_id === 'string' && postData.tg_channel_id.trim()
        ? postData.tg_channel_id.trim()
        : null
    const source: BookingSource = row.source === 'telegram' ? 'telegram' : 'max'
    const tgPostMsgId =
      typeof postData.tg_msg_id === 'number' && postData.tg_msg_id > 0 ? postData.tg_msg_id : null
    const maxPostUrl =
      typeof postData.channel_post_url === 'string' && postData.channel_post_url.trim()
        ? postData.channel_post_url.trim()
        : null
    const firstLine = (row.post_text ?? '')
      .split('\n')
      .map((l) => l.trim())
      .find((l) => l !== '')
    const photos = Array.isArray(data.photo_urls) ? data.photo_urls.length : 0
    out.push({
      comment_id: row.comment_id,
      post_id: row.post_id,
      chat_id: row.chat_id,
      user_id: row.user_id,
      username: row.username,
      avatar_url:
        typeof data.avatar_url === 'string' && data.avatar_url.trim() ? data.avatar_url.trim() : null,
      text: snippet(row.text, SNIPPET_LEN),
      photo_count: photos,
      timestamp: row.timestamp,
      post_title: firstLine ? snippet(firstLine, 90) : 'Пост без текста',
      post_photo_url: row.post_photo_url?.trim() || null,
      source,
      tg_channel_id: postTgChannel,
      tg_comment_id: source === 'telegram' ? row.tg_comment_id : null,
      tg_chat_id: source === 'telegram' ? row.tg_chat_id : null,
      message_mid: row.message_mid,
      max_post_url: maxPostUrl,
      tg_post_msg_id: tgPostMsgId,
    })
  }
  return out
}

function getPendingSnapshot(
  sinceIso: string,
  sources: readonly BookingSource[],
  ttlMs: number,
  db: Database.Database,
  untilIso?: string,
): PendingBooking[] {
  if (ttlMs <= 0) {
    return scanPendingSnapshot(sinceIso, sources, db, untilIso)
  }
  let perDb = snapshotsByDb.get(db)
  if (!perDb) {
    perDb = new Map()
    snapshotsByDb.set(db, perDb)
  }
  const key = `${sinceIso}|${untilIso ?? ''}|${[...sources].sort().join(',')}`
  const now = Date.now()
  const hit = perDb.get(key)
  if (hit && now - hit.at < ttlMs) {
    return hit.items
  }
  const items = scanPendingSnapshot(sinceIso, sources, db, untilIso)
  if (perDb.size > 50) {
    for (const [k, v] of perDb) {
      if (now - v.at >= ttlMs) perDb.delete(k)
    }
    if (perDb.size > 50) perDb.clear()
  }
  perDb.set(key, { at: now, items })
  return items
}

/**
 * Брони с `since` (и до `untilIso`, если задан) без ответа админа. Бронь — первый не-канальный комментарий под постом;
 * платформа брони — платформа этого комментария (MAX или Telegram). Брони ВКонтакте не учитываются.
 * Ответ из любой платформы (ответ в MAX или в TG-обсуждении) снимает бронь.
 *
 * Общий снимок за период считается один раз (и кэшируется на `cacheTtlMs`), а каналы конкретного
 * пользователя выбираются из него в памяти — стоимость не растёт с числом одновременных админов.
 */
export function listPendingBookings(
  channelChatIds: number[],
  sinceIso: string,
  options: PendingBookingsOptions = {},
  db: Database.Database = getDb(),
): PendingBooking[] {
  const sources = [...new Set(options.sources ?? (['max', 'telegram'] as const))]
  const ids = new Set(channelChatIds.map((id) => Math.abs(id)))
  if (sources.length === 0 || ids.size === 0) {
    return []
  }
  const snapshot = getPendingSnapshot(sinceIso, sources, options.cacheTtlMs ?? 0, db, options.untilIso)
  const out: PendingBooking[] = []
  for (const b of snapshot) {
    if (!ids.has(Math.abs(b.chat_id))) continue
    if (options.tgChannelIds && b.tg_channel_id && !options.tgChannelIds.has(b.tg_channel_id)) {
      continue
    }
    out.push(b)
  }
  return out
}

export interface ChannelActivityStats {
  posts: number
  comments: number
  comments_today: number
  pending_today: number
}

/**
 * Счётчики карточек каналов одним проходом по индексам (`chat_id IN (…)` вместо `ABS(chat_id)`,
 * который заставлял сканировать все посты и комментарии на каждый канал).
 */
export function channelActivityStatsBatch(
  channelChatIds: readonly number[],
  sinceIso: string,
  pendingByChat: ReadonlyMap<number, number> = new Map(),
  db: Database.Database = getDb(),
): Map<number, ChannelActivityStats> {
  const absIds = [...new Set(channelChatIds.map((id) => Math.abs(id)))]
  const result = new Map<number, ChannelActivityStats>()
  for (const id of absIds) {
    result.set(id, { posts: 0, comments: 0, comments_today: 0, pending_today: pendingByChat.get(id) ?? 0 })
  }
  if (absIds.length === 0) {
    return result
  }
  const params = [...absIds, ...absIds.map((id) => -id)]
  const placeholders = params.map(() => '?').join(', ')
  const posts = db
    .prepare(`SELECT chat_id, COUNT(*) AS n FROM posts WHERE chat_id IN (${placeholders}) GROUP BY chat_id`)
    .all(...params) as Array<{ chat_id: number; n: number }>
  for (const row of posts) {
    const st = result.get(Math.abs(row.chat_id))
    if (st) st.posts += Number(row.n) || 0
  }
  const comments = db
    .prepare(
      `SELECT p.chat_id AS chat_id, COUNT(*) AS n,
              SUM(CASE WHEN c.timestamp >= ? THEN 1 ELSE 0 END) AS today
       FROM posts p INNER JOIN comments c ON c.post_id = p.post_id
       WHERE p.chat_id IN (${placeholders})
       GROUP BY p.chat_id`,
    )
    .all(sinceIso, ...params) as Array<{ chat_id: number; n: number; today: number | null }>
  for (const row of comments) {
    const st = result.get(Math.abs(row.chat_id))
    if (!st) continue
    st.comments += Number(row.n) || 0
    st.comments_today += Number(row.today) || 0
  }
  return result
}

/** Start of "today" sent by the client (its local midnight); sanity-clamped to the last 36 hours. */
export function resolveSinceIso(raw: unknown, now: Date = new Date()): string {
  const fallback = new Date(now.getTime() - 24 * 3600 * 1000)
  if (typeof raw !== 'string') {
    return fallback.toISOString()
  }
  const parsed = new Date(raw)
  if (Number.isNaN(parsed.getTime())) {
    return fallback.toISOString()
  }
  const minMs = now.getTime() - 36 * 3600 * 1000
  const clamped = Math.min(Math.max(parsed.getTime(), minMs), now.getTime())
  return new Date(clamped).toISOString()
}

/** Магазины работают до 20:00: бронь до этого часа видна в тот же день, позже — на следующий. */
export const BOOKING_DAY_CUTOFF_HOUR = 20
const BOOKING_DAY_TZ = 'Europe/Moscow'
const HOUR_MS = 3600 * 1000

export interface BookingWindow {
  sinceIso: string
  untilIso: string
}

function parseIsoDate(raw: unknown): Date | null {
  if (typeof raw !== 'string' || raw.trim() === '') {
    return null
  }
  const parsed = new Date(raw)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function moscowBookingWindow(now: Date): BookingWindow {
  const parts = zonedParts(now, BOOKING_DAY_TZ)
  const until = zonedLocalToUtc(parts.year, parts.month, parts.day, BOOKING_DAY_CUTOFF_HOUR, 0, BOOKING_DAY_TZ)
  return {
    sinceIso: new Date(until.getTime() - 24 * HOUR_MS).toISOString(),
    untilIso: until.toISOString(),
  }
}

/**
 * Окно неотвеченных броней для текущего календарного дня клиента.
 * `since` — локальная полночь, `until` — локальные 20:00. Брони с `until` и позже
 * в это окно не входят и появляются после следующей полуночи.
 */
export function resolveBookingWindow(
  rawSince: unknown,
  rawUntil: unknown,
  now: Date = new Date(),
): BookingWindow {
  const since = parseIsoDate(rawSince)
  const until = parseIsoDate(rawUntil)
  const minMs = now.getTime() - 36 * HOUR_MS
  const maxUntilMs = now.getTime() + 28 * HOUR_MS

  let cutoff: Date | null = null
  if (until && until.getTime() >= minMs && until.getTime() <= maxUntilMs) {
    cutoff = until
  } else if (since) {
    const dayStartMs = Date.parse(resolveSinceIso(rawSince, now))
    cutoff = new Date(dayStartMs + BOOKING_DAY_CUTOFF_HOUR * HOUR_MS)
  }
  if (!cutoff) {
    return moscowBookingWindow(now)
  }
  return {
    sinceIso: new Date(cutoff.getTime() - 24 * HOUR_MS).toISOString(),
    untilIso: cutoff.toISOString(),
  }
}
