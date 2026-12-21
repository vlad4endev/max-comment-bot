import type Database from 'better-sqlite3'

import { getDb } from '../db/database'

const SNIPPET_LEN = 160
const DAY_MS = 24 * 3600 * 1000

/** Comment counts as answered after a channel reply in MAX or an answer in the Telegram discussion. */
const ANSWERED_SQL = `(
  (c.reply IS NOT NULL AND TRIM(c.reply) != '')
  OR (json_valid(c.data) AND COALESCE(json_extract(c.data, '$.answered_in_telegram'), 0) = 1)
)`
/** Comments the admins wrote on behalf of the channel are not «waiting for an answer». */
const OWN_SQL = `(json_valid(c.data) AND COALESCE(json_extract(c.data, '$.posted_as_channel'), 0) = 1)`
const FIRST_REPLY_TS_SQL = `COALESCE(
  CASE WHEN json_valid(c.data) THEN json_extract(c.data, '$.replies[0].timestamp') END,
  CASE WHEN json_valid(c.reply) THEN json_extract(c.reply, '$.timestamp') END
)`

export type CommentStatusFilter = 'all' | 'unanswered' | 'answered'
export type CommentSourceFilter = 'all' | 'max' | 'telegram' | 'vk'

function chatIdParams(chatId: number): [number, number] {
  const abs = Math.abs(chatId)
  return [abs, -abs]
}

function snippet(text: string | null | undefined, max = SNIPPET_LEN): string {
  const flat = (text ?? '').replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat
}

function parseJson(raw: unknown): Record<string, unknown> {
  if (typeof raw !== 'string') return {}
  try {
    const v = JSON.parse(raw) as unknown
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10)
  if (!Number.isFinite(n)) return fallback
  return Math.min(Math.max(Math.trunc(n), min), max)
}

/** Client timezone offset in minutes (e.g. 180 for UTC+3) used for daily / hourly buckets. */
export function parseTzOffsetMinutes(value: unknown): number {
  return clampInt(value, -14 * 60, 14 * 60, 0)
}

function tzModifier(tzMinutes: number): string {
  return `${tzMinutes >= 0 ? '+' : '-'}${Math.abs(tzMinutes)} minutes`
}

function median(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]
}

export interface ChannelOverview {
  period_days: number
  totals: {
    posts: number
    comments: number
    unanswered: number
    commenters: number
    bans: number
  }
  period: {
    posts: number
    comments: number
    answered: number
    unanswered: number
    own: number
    commenters: number
    answer_rate: number | null
    avg_response_sec: number | null
    median_response_sec: number | null
    by_source: Record<'max' | 'telegram' | 'vk', number>
  }
  previous_period: { comments: number; commenters: number }
  daily: Array<{ date: string; comments: number; answered: number; unanswered: number }>
  hourly: number[]
  top_posts: Array<{
    post_id: string
    preview: string
    photo_url: string | null
    url: string | null
    timestamp: string
    comments: number
    unanswered: number
  }>
  top_commenters: Array<{
    user_id: number
    username: string
    avatar_url: string | null
    comments: number
    unanswered: number
  }>
  oldest_unanswered: Array<{
    comment_id: string
    post_id: string
    user_id: number
    username: string
    text: string
    timestamp: string
  }>
}

export function buildChannelOverview(
  chatId: number,
  options: { days?: unknown; tz?: unknown; now?: Date } = {},
  db: Database.Database = getDb(),
): ChannelOverview {
  const days = clampInt(options.days, 1, 365, 30)
  const tz = parseTzOffsetMinutes(options.tz)
  const now = options.now ?? new Date()
  const sinceIso = new Date(now.getTime() - days * DAY_MS).toISOString()
  const prevSinceIso = new Date(now.getTime() - 2 * days * DAY_MS).toISOString()
  const ids = chatIdParams(chatId)

  const posts = db.prepare('SELECT COUNT(*) AS n FROM posts WHERE chat_id IN (?, ?)').get(...ids) as { n: number }
  const postsPeriod = db
    .prepare('SELECT COUNT(*) AS n FROM posts WHERE chat_id IN (?, ?) AND timestamp >= ?')
    .get(...ids, sinceIso) as { n: number }

  const totals = db
    .prepare(
      `SELECT COUNT(*) AS comments,
              SUM(CASE WHEN NOT ${OWN_SQL} AND NOT ${ANSWERED_SQL} THEN 1 ELSE 0 END) AS unanswered,
              COUNT(DISTINCT CASE WHEN NOT ${OWN_SQL} THEN c.user_id END) AS commenters
       FROM comments c INNER JOIN posts p ON p.post_id = c.post_id
       WHERE p.chat_id IN (?, ?)`,
    )
    .get(...ids) as { comments: number; unanswered: number | null; commenters: number }

  const period = db
    .prepare(
      `SELECT COUNT(*) AS comments,
              SUM(CASE WHEN ${OWN_SQL} THEN 1 ELSE 0 END) AS own,
              SUM(CASE WHEN NOT ${OWN_SQL} AND ${ANSWERED_SQL} THEN 1 ELSE 0 END) AS answered,
              SUM(CASE WHEN NOT ${OWN_SQL} AND NOT ${ANSWERED_SQL} THEN 1 ELSE 0 END) AS unanswered,
              COUNT(DISTINCT CASE WHEN NOT ${OWN_SQL} THEN c.user_id END) AS commenters,
              SUM(CASE WHEN COALESCE(c.source, 'max') = 'max' THEN 1 ELSE 0 END) AS src_max,
              SUM(CASE WHEN c.source = 'telegram' THEN 1 ELSE 0 END) AS src_tg,
              SUM(CASE WHEN c.source = 'vk' THEN 1 ELSE 0 END) AS src_vk
       FROM comments c INNER JOIN posts p ON p.post_id = c.post_id
       WHERE p.chat_id IN (?, ?) AND c.timestamp >= ?`,
    )
    .get(...ids, sinceIso) as {
    comments: number
    own: number | null
    answered: number | null
    unanswered: number | null
    commenters: number
    src_max: number | null
    src_tg: number | null
    src_vk: number | null
  }

  const prev = db
    .prepare(
      `SELECT COUNT(*) AS comments,
              COUNT(DISTINCT CASE WHEN NOT ${OWN_SQL} THEN c.user_id END) AS commenters
       FROM comments c INNER JOIN posts p ON p.post_id = c.post_id
       WHERE p.chat_id IN (?, ?) AND c.timestamp >= ? AND c.timestamp < ?`,
    )
    .get(...ids, prevSinceIso, sinceIso) as { comments: number; commenters: number }

  const responseRows = db
    .prepare(
      `SELECT (julianday(${FIRST_REPLY_TS_SQL}) - julianday(c.timestamp)) * 86400.0 AS sec
       FROM comments c INNER JOIN posts p ON p.post_id = c.post_id
       WHERE p.chat_id IN (?, ?) AND c.timestamp >= ? AND NOT ${OWN_SQL}
         AND ${FIRST_REPLY_TS_SQL} IS NOT NULL`,
    )
    .all(...ids, sinceIso) as Array<{ sec: number | null }>
  const responseSecs = responseRows
    .map((r) => Number(r.sec))
    .filter((s) => Number.isFinite(s) && s >= 0 && s < 365 * 86400)

  const mod = tzModifier(tz)
  const dailyRows = db
    .prepare(
      `SELECT date(c.timestamp, ?) AS d,
              COUNT(*) AS comments,
              SUM(CASE WHEN NOT ${OWN_SQL} AND ${ANSWERED_SQL} THEN 1 ELSE 0 END) AS answered,
              SUM(CASE WHEN NOT ${OWN_SQL} AND NOT ${ANSWERED_SQL} THEN 1 ELSE 0 END) AS unanswered
       FROM comments c INNER JOIN posts p ON p.post_id = c.post_id
       WHERE p.chat_id IN (?, ?) AND c.timestamp >= ?
       GROUP BY d`,
    )
    .all(mod, ...ids, sinceIso) as Array<{ d: string; comments: number; answered: number; unanswered: number }>
  const byDate = new Map(dailyRows.map((r) => [r.d, r]))
  const daily: ChannelOverview['daily'] = []
  const localNow = new Date(now.getTime() + tz * 60_000)
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(localNow.getTime() - i * DAY_MS).toISOString().slice(0, 10)
    const r = byDate.get(d)
    daily.push({
      date: d,
      comments: Number(r?.comments) || 0,
      answered: Number(r?.answered) || 0,
      unanswered: Number(r?.unanswered) || 0,
    })
  }

  const hourlyRows = db
    .prepare(
      `SELECT CAST(strftime('%H', c.timestamp, ?) AS INTEGER) AS h, COUNT(*) AS n
       FROM comments c INNER JOIN posts p ON p.post_id = c.post_id
       WHERE p.chat_id IN (?, ?) AND c.timestamp >= ? AND NOT ${OWN_SQL}
       GROUP BY h`,
    )
    .all(mod, ...ids, sinceIso) as Array<{ h: number; n: number }>
  const hourly = new Array<number>(24).fill(0)
  for (const r of hourlyRows) {
    if (r.h >= 0 && r.h < 24) hourly[r.h] = Number(r.n) || 0
  }

  const topPostRows = db
    .prepare(
      `SELECT p.post_id, p.text, p.photo_url, p.timestamp, p.data AS post_data,
              COUNT(*) AS comments,
              SUM(CASE WHEN NOT ${OWN_SQL} AND NOT ${ANSWERED_SQL} THEN 1 ELSE 0 END) AS unanswered
       FROM comments c INNER JOIN posts p ON p.post_id = c.post_id
       WHERE p.chat_id IN (?, ?) AND c.timestamp >= ?
       GROUP BY p.post_id
       ORDER BY comments DESC
       LIMIT 5`,
    )
    .all(...ids, sinceIso) as Array<{
    post_id: string
    text: string | null
    photo_url: string | null
    timestamp: string
    post_data: string
    comments: number
    unanswered: number | null
  }>

  const topUserRows = db
    .prepare(
      `SELECT c.user_id, COUNT(*) AS comments,
              SUM(CASE WHEN NOT ${ANSWERED_SQL} THEN 1 ELSE 0 END) AS unanswered,
              MAX(c.timestamp) AS last_at
       FROM comments c INNER JOIN posts p ON p.post_id = c.post_id
       WHERE p.chat_id IN (?, ?) AND c.timestamp >= ? AND NOT ${OWN_SQL}
       GROUP BY c.user_id
       ORDER BY comments DESC, last_at DESC
       LIMIT 5`,
    )
    .all(...ids, sinceIso) as Array<{ user_id: number; comments: number; unanswered: number | null }>
  const latestIdentity = db.prepare(
    `SELECT c.username, CASE WHEN json_valid(c.data) THEN json_extract(c.data, '$.avatar_url') END AS avatar_url
     FROM comments c INNER JOIN posts p ON p.post_id = c.post_id
     WHERE c.user_id = ? AND p.chat_id IN (?, ?) AND NOT ${OWN_SQL}
     ORDER BY c.timestamp DESC LIMIT 1`,
  )

  const oldestRows = db
    .prepare(
      `SELECT c.comment_id, c.post_id, c.user_id, c.username, c.text, c.timestamp
       FROM comments c INNER JOIN posts p ON p.post_id = c.post_id
       WHERE p.chat_id IN (?, ?) AND NOT ${OWN_SQL} AND NOT ${ANSWERED_SQL}
       ORDER BY c.timestamp ASC
       LIMIT 5`,
    )
    .all(...ids) as ChannelOverview['oldest_unanswered']

  const bans = db
    .prepare('SELECT COUNT(*) AS n FROM channel_user_bans WHERE channel_chat_id = ?')
    .get(Math.abs(chatId)) as { n: number }

  const answered = Number(period.answered) || 0
  const unanswered = Number(period.unanswered) || 0
  const responseAvg =
    responseSecs.length > 0 ? responseSecs.reduce((a, b) => a + b, 0) / responseSecs.length : null
  const responseMedian = median(responseSecs)

  return {
    period_days: days,
    totals: {
      posts: Number(posts.n) || 0,
      comments: Number(totals.comments) || 0,
      unanswered: Number(totals.unanswered) || 0,
      commenters: Number(totals.commenters) || 0,
      bans: Number(bans.n) || 0,
    },
    period: {
      posts: Number(postsPeriod.n) || 0,
      comments: Number(period.comments) || 0,
      answered,
      unanswered,
      own: Number(period.own) || 0,
      commenters: Number(period.commenters) || 0,
      answer_rate: answered + unanswered > 0 ? answered / (answered + unanswered) : null,
      avg_response_sec: responseAvg === null ? null : Math.round(responseAvg),
      median_response_sec: responseMedian === null ? null : Math.round(responseMedian),
      by_source: {
        max: Number(period.src_max) || 0,
        telegram: Number(period.src_tg) || 0,
        vk: Number(period.src_vk) || 0,
      },
    },
    previous_period: { comments: Number(prev.comments) || 0, commenters: Number(prev.commenters) || 0 },
    daily,
    hourly,
    top_posts: topPostRows.map((r) => {
      const data = parseJson(r.post_data)
      return {
        post_id: r.post_id,
        preview: snippet(r.text) || 'Пост без текста',
        photo_url: r.photo_url ?? null,
        url: typeof data.channel_post_url === 'string' ? data.channel_post_url : null,
        timestamp: r.timestamp,
        comments: Number(r.comments) || 0,
        unanswered: Number(r.unanswered) || 0,
      }
    }),
    top_commenters: topUserRows.map((r) => {
      const ident = latestIdentity.get(r.user_id, ...ids) as { username: string; avatar_url: unknown } | undefined
      return {
        user_id: r.user_id,
        username: ident?.username?.trim() || `ID ${r.user_id}`,
        avatar_url: typeof ident?.avatar_url === 'string' && ident.avatar_url.trim() ? ident.avatar_url : null,
        comments: Number(r.comments) || 0,
        unanswered: Number(r.unanswered) || 0,
      }
    }),
    oldest_unanswered: oldestRows.map((r) => ({ ...r, text: snippet(r.text, 200) })),
  }
}

export interface ChannelCommentFilter {
  status?: CommentStatusFilter
  source?: CommentSourceFilter
  q?: string
  userId?: number | null
  postId?: string | null
  order?: 'new' | 'old'
  limit?: number
  offset?: number
}

export interface ChannelCommentPage {
  comment_ids: string[]
  total: number
  counts: { all: number; unanswered: number; answered: number }
}

/** Pages comment ids of a channel with filters; the caller loads full comments from {@link commentStore}. */
export function listChannelCommentIds(
  chatId: number,
  filter: ChannelCommentFilter = {},
  db: Database.Database = getDb(),
): ChannelCommentPage {
  const ids = chatIdParams(chatId)
  const base: string[] = ['p.chat_id IN (?, ?)']
  const baseParams: unknown[] = [...ids]
  const q = (filter.q ?? '').trim().toLowerCase().slice(0, 200)
  if (q) {
    base.push('(LOWER(c.text) LIKE ? OR LOWER(c.username) LIKE ? OR CAST(c.user_id AS TEXT) = ?)')
    baseParams.push(`%${q}%`, `%${q}%`, q)
  }
  if (filter.source && filter.source !== 'all') {
    base.push(filter.source === 'max' ? "COALESCE(c.source, 'max') = 'max'" : 'c.source = ?')
    if (filter.source !== 'max') baseParams.push(filter.source)
  }
  if (filter.userId) {
    base.push('c.user_id = ?')
    baseParams.push(filter.userId)
  }
  if (filter.postId) {
    base.push('c.post_id = ?')
    baseParams.push(filter.postId)
  }
  const from = 'FROM comments c INNER JOIN posts p ON p.post_id = c.post_id'
  const counts = db
    .prepare(
      `SELECT COUNT(*) AS all_n,
              SUM(CASE WHEN NOT ${OWN_SQL} AND NOT ${ANSWERED_SQL} THEN 1 ELSE 0 END) AS unanswered,
              SUM(CASE WHEN NOT ${OWN_SQL} AND ${ANSWERED_SQL} THEN 1 ELSE 0 END) AS answered
       ${from} WHERE ${base.join(' AND ')}`,
    )
    .get(...baseParams) as { all_n: number; unanswered: number | null; answered: number | null }

  const where = [...base]
  if (filter.status === 'unanswered') {
    where.push(`NOT ${OWN_SQL} AND NOT ${ANSWERED_SQL}`)
  } else if (filter.status === 'answered') {
    where.push(`NOT ${OWN_SQL} AND ${ANSWERED_SQL}`)
  }
  const limit = clampInt(filter.limit, 1, 100, 30)
  const offset = clampInt(filter.offset, 0, 1_000_000, 0)
  const order = filter.order === 'old' ? 'ASC' : 'DESC'
  const rows = db
    .prepare(`SELECT c.comment_id ${from} WHERE ${where.join(' AND ')} ORDER BY c.timestamp ${order} LIMIT ? OFFSET ?`)
    .all(...baseParams, limit, offset) as Array<{ comment_id: string }>
  const total = db
    .prepare(`SELECT COUNT(*) AS n ${from} WHERE ${where.join(' AND ')}`)
    .get(...baseParams) as { n: number }

  return {
    comment_ids: rows.map((r) => r.comment_id),
    total: Number(total.n) || 0,
    counts: {
      all: Number(counts.all_n) || 0,
      unanswered: Number(counts.unanswered) || 0,
      answered: Number(counts.answered) || 0,
    },
  }
}

export type ChannelUserFilter = 'all' | 'commenters' | 'waiting' | 'subscribers' | 'bot' | 'banned' | 'admins'

export interface ChannelUserRow {
  user_id: number
  name: string | null
  username: string | null
  avatar_url: string | null
  platform: 'max' | 'telegram' | 'vk'
  is_member: boolean
  is_admin: boolean
  is_owner: boolean
  joined_at: string | null
  last_activity_at: string | null
  comments: number
  answered: number
  unanswered: number
  last_comment_at: string | null
  started_bot: boolean
  notify_linked: boolean
  banned: boolean
  ban_reason: string | null
  phone: string | null
}

export interface ChannelUsersPage {
  users: ChannelUserRow[]
  total: number
  counts: Record<ChannelUserFilter, number>
  members_synced_at: string | null
}

function epochToIso(value: number | null | undefined): string | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null
  const ms = value < 1e12 ? value * 1000 : value
  const d = new Date(ms)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/**
 * Everyone related to a channel: subscribers from the last membership snapshot plus everybody who commented,
 * enriched with comment stats, bot subscription, notification link, phone and channel ban.
 */
export function collectChannelUsers(
  chatId: number,
  extras: { notifyLinkedIds: ReadonlySet<number> },
  db: Database.Database = getDb(),
): { users: ChannelUserRow[]; members_synced_at: string | null } {
  const ids = chatIdParams(chatId)
  const byId = new Map<number, ChannelUserRow>()
  const touch = (userId: number): ChannelUserRow => {
    let row = byId.get(userId)
    if (!row) {
      row = {
        user_id: userId,
        name: null,
        username: null,
        avatar_url: null,
        platform: 'max',
        is_member: false,
        is_admin: false,
        is_owner: false,
        joined_at: null,
        last_activity_at: null,
        comments: 0,
        answered: 0,
        unanswered: 0,
        last_comment_at: null,
        started_bot: false,
        notify_linked: false,
        banned: false,
        ban_reason: null,
        phone: null,
      }
      byId.set(userId, row)
    }
    return row
  }

  const members = db
    .prepare(
      `SELECT user_id, name, username, avatar_url, is_admin, is_owner, join_time, last_activity_time
       FROM channel_subscribers WHERE channel_chat_id IN (?, ?)`,
    )
    .all(...ids) as Array<{
    user_id: number
    name: string | null
    username: string | null
    avatar_url: string | null
    is_admin: number
    is_owner: number
    join_time: number | null
    last_activity_time: number | null
  }>
  for (const m of members) {
    const row = touch(m.user_id)
    row.is_member = true
    row.name = m.name ?? row.name
    row.username = m.username ?? row.username
    row.avatar_url = m.avatar_url ?? row.avatar_url
    row.is_admin = m.is_admin === 1 || m.is_owner === 1
    row.is_owner = m.is_owner === 1
    row.joined_at = epochToIso(m.join_time)
    row.last_activity_at = epochToIso(m.last_activity_time)
  }

  const commenters = db
    .prepare(
      `SELECT c.user_id,
              COUNT(*) AS total,
              SUM(CASE WHEN ${ANSWERED_SQL} THEN 1 ELSE 0 END) AS answered,
              MAX(c.timestamp) AS last_at,
              SUM(CASE WHEN COALESCE(c.source, 'max') = 'max' THEN 1 ELSE 0 END) AS max_n,
              SUM(CASE WHEN c.source = 'vk' THEN 1 ELSE 0 END) AS vk_n
       FROM comments c INNER JOIN posts p ON p.post_id = c.post_id
       WHERE p.chat_id IN (?, ?) AND NOT ${OWN_SQL}
       GROUP BY c.user_id`,
    )
    .all(...ids) as Array<{
    user_id: number
    total: number
    answered: number | null
    last_at: string | null
    max_n: number | null
    vk_n: number | null
  }>
  const latestIdentity = db.prepare(
    `SELECT c.username, CASE WHEN json_valid(c.data) THEN json_extract(c.data, '$.avatar_url') END AS avatar_url
     FROM comments c INNER JOIN posts p ON p.post_id = c.post_id
     WHERE c.user_id = ? AND p.chat_id IN (?, ?) AND NOT ${OWN_SQL}
     ORDER BY c.timestamp DESC LIMIT 1`,
  )
  for (const c of commenters) {
    const row = touch(c.user_id)
    row.comments = Number(c.total) || 0
    row.answered = Number(c.answered) || 0
    row.unanswered = row.comments - row.answered
    row.last_comment_at = c.last_at
    if (!row.is_member && (Number(c.max_n) || 0) === 0) {
      row.platform = (Number(c.vk_n) || 0) > 0 ? 'vk' : 'telegram'
    }
    if (!row.name || !row.avatar_url) {
      const ident = latestIdentity.get(c.user_id, ...ids) as { username: string; avatar_url: unknown } | undefined
      row.name = row.name ?? (ident?.username?.trim() || null)
      if (!row.avatar_url && typeof ident?.avatar_url === 'string' && ident.avatar_url.trim()) {
        row.avatar_url = ident.avatar_url
      }
    }
  }

  const userIds = [...byId.keys()]
  if (userIds.length > 0) {
    const inList = (n: number): string => new Array(n).fill('?').join(', ')
    for (let i = 0; i < userIds.length; i += 500) {
      const chunk = userIds.slice(i, i + 500)
      const started = db
        .prepare(`SELECT user_id FROM subscribers WHERE user_id IN (${inList(chunk.length)})`)
        .all(...chunk) as Array<{ user_id: number }>
      for (const s of started) {
        const row = byId.get(s.user_id)
        if (row) row.started_bot = true
      }
      const phones = db
        .prepare(`SELECT user_id, phone FROM client_contacts WHERE user_id IN (${inList(chunk.length)})`)
        .all(...chunk) as Array<{ user_id: number; phone: string }>
      for (const p of phones) {
        const row = byId.get(p.user_id)
        if (row) row.phone = p.phone
      }
    }
  }
  const bans = db
    .prepare('SELECT user_id, reason FROM channel_user_bans WHERE channel_chat_id = ?')
    .all(Math.abs(chatId)) as Array<{ user_id: number; reason: string | null }>
  for (const b of bans) {
    const row = touch(b.user_id)
    row.banned = true
    row.ban_reason = b.reason
  }
  for (const uid of extras.notifyLinkedIds) {
    const row = byId.get(uid)
    if (row) row.notify_linked = true
  }

  const sync = db
    .prepare('SELECT last_synced_at FROM channel_subscribers_sync WHERE channel_chat_id IN (?, ?) LIMIT 1')
    .get(...ids) as { last_synced_at: string } | undefined

  return { users: [...byId.values()], members_synced_at: sync?.last_synced_at ?? null }
}

function matchesFilter(u: ChannelUserRow, filter: ChannelUserFilter): boolean {
  switch (filter) {
    case 'commenters':
      return u.comments > 0
    case 'waiting':
      return u.unanswered > 0
    case 'subscribers':
      return u.is_member
    case 'bot':
      return u.started_bot
    case 'banned':
      return u.banned
    case 'admins':
      return u.is_admin
    default:
      return true
  }
}

const USER_FILTERS: ChannelUserFilter[] = ['all', 'commenters', 'waiting', 'subscribers', 'bot', 'banned', 'admins']

export function parseChannelUserFilter(value: unknown): ChannelUserFilter {
  return USER_FILTERS.includes(value as ChannelUserFilter) ? (value as ChannelUserFilter) : 'all'
}

export function pageChannelUsers(
  all: ChannelUserRow[],
  options: { filter?: ChannelUserFilter; q?: string; sort?: string; limit?: unknown; offset?: unknown },
): Omit<ChannelUsersPage, 'members_synced_at'> {
  const q = (options.q ?? '').trim().toLowerCase().replace(/^@/, '')
  const searched = q
    ? all.filter(
        (u) =>
          String(u.user_id) === q ||
          (u.name ?? '').toLowerCase().includes(q) ||
          (u.username ?? '').toLowerCase().includes(q) ||
          (u.phone ?? '').replace(/\D/g, '').includes(q.replace(/\D/g, '') || '\u0000'),
      )
    : all
  const counts = Object.fromEntries(USER_FILTERS.map((f) => [f, 0])) as Record<ChannelUserFilter, number>
  for (const u of searched) {
    for (const f of USER_FILTERS) {
      if (matchesFilter(u, f)) counts[f] += 1
    }
  }
  const filter = options.filter ?? 'all'
  const rows = searched.filter((u) => matchesFilter(u, filter))
  const activity = (u: ChannelUserRow): string => u.last_comment_at ?? u.last_activity_at ?? u.joined_at ?? ''
  if (options.sort === 'comments') {
    rows.sort((a, b) => b.comments - a.comments || activity(b).localeCompare(activity(a)))
  } else if (options.sort === 'name') {
    rows.sort((a, b) => (a.name ?? '\uffff').localeCompare(b.name ?? '\uffff', 'ru'))
  } else if (options.sort === 'joined') {
    rows.sort((a, b) => (b.joined_at ?? '').localeCompare(a.joined_at ?? ''))
  } else {
    rows.sort(
      (a, b) =>
        Number(b.unanswered > 0) - Number(a.unanswered > 0) ||
        activity(b).localeCompare(activity(a)) ||
        a.user_id - b.user_id,
    )
  }
  const limit = clampInt(options.limit, 1, 200, 50)
  const offset = clampInt(options.offset, 0, 1_000_000, 0)
  return { users: rows.slice(offset, offset + limit), total: rows.length, counts }
}
