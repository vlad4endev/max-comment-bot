import type Database from 'better-sqlite3'

import { getDb } from '../db/database'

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
}

/**
 * Брони с `since` без ответа админа. Бронь — первый не-канальный комментарий под постом;
 * платформа брони — платформа этого комментария (MAX или Telegram). Брони ВКонтакте не учитываются.
 * Ответ из любой платформы (ответ в MAX или в TG-обсуждении) снимает бронь.
 */
export function listPendingBookings(
  channelChatIds: number[],
  sinceIso: string,
  options: PendingBookingsOptions = {},
  db: Database.Database = getDb(),
): PendingBooking[] {
  const sources = [...new Set(options.sources ?? (['max', 'telegram'] as const))]
  if (sources.length === 0) {
    return []
  }
  const ids = [...new Set(channelChatIds.map((id) => Math.abs(id)))]
  if (ids.length === 0) {
    return []
  }
  const placeholders = ids.map(() => '?').join(', ')
  const sourcePlaceholders = sources.map(() => '?').join(', ')
  const rows = db
    .prepare(
      `SELECT c.comment_id, c.post_id, c.user_id, c.username, c.text, c.timestamp, c.data,
              p.chat_id AS chat_id, p.text AS post_text, p.photo_url AS post_photo_url,
              p.data AS post_data, p.message_mid AS message_mid,
              c.tg_comment_id AS tg_comment_id, c.tg_chat_id AS tg_chat_id,
              COALESCE(c.source, 'max') AS source
       FROM comments c
       INNER JOIN posts p ON p.post_id = c.post_id
       WHERE ABS(p.chat_id) IN (${placeholders})
         AND c.timestamp >= ?
         AND COALESCE(c.source, 'max') IN (${sourcePlaceholders})
         AND COALESCE(json_extract(c.data, '$.posted_as_channel'), 0) != 1
         AND c.comment_id = (
           SELECT c2.comment_id FROM comments c2
           WHERE c2.post_id = c.post_id
             AND COALESCE(json_extract(c2.data, '$.posted_as_channel'), 0) != 1
           ORDER BY c2.timestamp ASC, c2.rowid ASC LIMIT 1)
       ORDER BY c.timestamp DESC
       LIMIT ${MAX_SCAN_ROWS}`,
    )
    .all(...ids, sinceIso, ...sources) as PendingRow[]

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
    if (options.tgChannelIds && postTgChannel && !options.tgChannelIds.has(postTgChannel)) {
      continue
    }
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

export interface ChannelActivityStats {
  posts: number
  comments: number
  comments_today: number
  pending_today: number
}

/** Counters shown on the owner's channel cards. */
export function channelActivityStats(
  channelChatId: number,
  sinceIso: string,
  pendingToday: number,
  db: Database.Database = getDb(),
): ChannelActivityStats {
  const abs = Math.abs(channelChatId)
  const posts = db
    .prepare('SELECT COUNT(*) AS n FROM posts WHERE ABS(chat_id) = ?')
    .get(abs) as { n: number }
  const comments = db
    .prepare(
      `SELECT COUNT(*) AS n,
              SUM(CASE WHEN c.timestamp >= ? THEN 1 ELSE 0 END) AS today
       FROM comments c INNER JOIN posts p ON p.post_id = c.post_id
       WHERE ABS(p.chat_id) = ?`,
    )
    .get(sinceIso, abs) as { n: number; today: number | null }
  return {
    posts: Number(posts.n) || 0,
    comments: Number(comments.n) || 0,
    comments_today: Number(comments.today) || 0,
    pending_today: pendingToday,
  }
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
