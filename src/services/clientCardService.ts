import type Database from 'better-sqlite3'

import { getDb } from '../db/database'

const MAX_CARD_POSTS = 50
const SNIPPET_LEN = 140

export interface ClientCardPost {
  post_id: string
  title: string
  photo_url: string | null
  /** The client wrote the first (non-channel) comment under the post — i.e. reserved the item. */
  is_booking: boolean
  comments_count: number
  first_comment_at: string
  last_comment_at: string
  last_comment_text: string
}

export interface ClientCardActivity {
  comments_count: number
  posts_count: number
  bookings_count: number
  first_seen_at: string | null
  last_comment_at: string | null
  /** Last known display name / source taken from the client's comments. */
  last_username: string | null
  last_avatar_url: string | null
  source: 'max' | 'telegram' | 'vk' | null
  posts: ClientCardPost[]
}

interface ActivityRow {
  comment_id: string
  post_id: string
  username: string
  text: string
  timestamp: string
  data: string
  /** `comments.source` column (telegram / vk / max); null on legacy rows. */
  source: string | null
  post_text: string | null
  post_photo_url: string | null
  first_comment_id: string | null
}

function snippet(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat
}

function postTitle(text: string | null | undefined): string {
  const first = (text ?? '').split('\n').map((l) => l.trim()).find((l) => l !== '')
  return first ? snippet(first, 90) : 'Пост без текста'
}

function parseData(raw: string): Record<string, unknown> {
  try {
    const v = JSON.parse(raw) as unknown
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/**
 * Everything the channel admin sees about a client in one channel: comment activity per post
 * («товар») and which posts the client reserved (first comment under the post).
 */
export function buildClientCardActivity(
  channelChatId: number,
  userId: number,
  db: Database.Database = getDb(),
): ClientCardActivity {
  const rows = db
    .prepare(
      `SELECT c.comment_id, c.post_id, c.username, c.text, c.timestamp, c.data, c.source,
              p.text AS post_text, p.photo_url AS post_photo_url,
              (SELECT c2.comment_id FROM comments c2
                 WHERE c2.post_id = c.post_id
                   AND COALESCE(json_extract(c2.data, '$.posted_as_channel'), 0) != 1
                 ORDER BY c2.timestamp ASC, c2.rowid ASC LIMIT 1) AS first_comment_id
       FROM comments c
       INNER JOIN posts p ON p.post_id = c.post_id
       WHERE c.user_id = ? AND ABS(p.chat_id) = ?
         AND COALESCE(json_extract(c.data, '$.posted_as_channel'), 0) != 1
       ORDER BY c.timestamp DESC, c.rowid DESC`,
    )
    .all(userId, Math.abs(channelChatId)) as ActivityRow[]

  const byPost = new Map<string, ClientCardPost>()
  let lastUsername: string | null = null
  let lastAvatar: string | null = null
  let source: ClientCardActivity['source'] = null
  let firstSeen: string | null = null

  for (const row of rows) {
    const data = parseData(row.data)
    if (lastUsername === null && row.username.trim()) {
      lastUsername = row.username.trim()
    }
    if (lastAvatar === null && typeof data.avatar_url === 'string' && data.avatar_url.trim()) {
      lastAvatar = data.avatar_url.trim()
    }
    if (source === null) {
      const s = row.source ?? data.source
      source = s === 'telegram' || s === 'vk' ? s : 'max'
    }
    if (firstSeen === null || row.timestamp < firstSeen) {
      firstSeen = row.timestamp
    }

    let entry = byPost.get(row.post_id)
    if (!entry) {
      entry = {
        post_id: row.post_id,
        title: postTitle(row.post_text),
        photo_url: row.post_photo_url?.trim() || null,
        is_booking: false,
        comments_count: 0,
        first_comment_at: row.timestamp,
        last_comment_at: row.timestamp,
        last_comment_text: snippet(row.text, SNIPPET_LEN),
      }
      byPost.set(row.post_id, entry)
    }
    entry.comments_count += 1
    if (row.timestamp < entry.first_comment_at) {
      entry.first_comment_at = row.timestamp
    }
    if (row.comment_id === row.first_comment_id) {
      entry.is_booking = true
    }
  }

  const posts = [...byPost.values()].sort((a, b) => b.last_comment_at.localeCompare(a.last_comment_at))
  return {
    comments_count: rows.length,
    posts_count: posts.length,
    bookings_count: posts.filter((p) => p.is_booking).length,
    first_seen_at: firstSeen,
    last_comment_at: rows[0]?.timestamp ?? null,
    last_username: lastUsername,
    last_avatar_url: lastAvatar,
    source,
    posts: posts.slice(0, MAX_CARD_POSTS),
  }
}
