/**
 * Ссылки «Ответить» для брони на главном экране: на пост/комментарий в Telegram и на пост в MAX.
 */

import type Database from 'better-sqlite3'

import { getDb } from '../db/database'
import type { PendingBooking } from './homeOverviewService'
import { telegramChannelRegistry } from './telegramChannelRegistry'

export interface BookingLinks {
  /** Комментарий (для TG-брони) или ветка комментариев поста в Telegram. */
  telegram: string | null
  /** Публичная ссылка на пост в MAX. */
  max: string | null
}

interface MappingRow {
  tg_chat_id: number | null
  tg_msg_id: number | null
  tg_thread_chat_id: number | null
  tg_thread_msg_id: number | null
}

/** `-1001234567890` -> `1234567890` (формат ссылок t.me/c/…). */
export function telegramPrivateChatDigits(chatId: string | number | null | undefined): string | null {
  const m = /^-100(\d+)$/.exec(String(chatId ?? '').trim())
  return m ? m[1] : null
}

function telegramBase(chatId: string | number, username: string | null | undefined): string | null {
  const name = (username ?? '').trim().replace(/^@/, '')
  if (name) {
    return `https://t.me/${name}`
  }
  const digits = telegramPrivateChatDigits(chatId)
  return digits ? `https://t.me/c/${digits}` : null
}

export function buildTelegramCommentUrl(input: {
  discussionChatId: string | number
  discussionUsername?: string | null
  commentId: number
  threadRootId?: number | null
}): string | null {
  const base = telegramBase(input.discussionChatId, input.discussionUsername)
  if (!base || !(input.commentId > 0)) {
    return null
  }
  const thread =
    input.threadRootId != null && input.threadRootId > 0 ? `?thread=${input.threadRootId}` : ''
  return `${base}/${input.commentId}${thread}`
}

export function buildTelegramPostCommentsUrl(input: {
  channelChatId: string | number
  channelUsername?: string | null
  postMsgId: number
}): string | null {
  const base = telegramBase(input.channelChatId, input.channelUsername)
  if (!base || !(input.postMsgId > 0)) {
    return null
  }
  return `${base}/${input.postMsgId}?comment=1`
}

function usernameOf(chatId: string | number | null | undefined): string | null {
  if (chatId == null) {
    return null
  }
  return telegramChannelRegistry.getChannel(String(chatId))?.username ?? null
}

export function attachBookingLinks<T extends PendingBooking>(
  items: T[],
  db: Database.Database = getDb(),
): Array<T & { links: BookingLinks }> {
  if (items.length === 0) {
    return []
  }
  const find = db.prepare(
    `SELECT tg_chat_id, tg_msg_id, tg_thread_chat_id, tg_thread_msg_id
     FROM post_comment_mapping WHERE max_mid = ?
     ORDER BY (tg_thread_msg_id IS NULL) ASC LIMIT 1`,
  )
  const cache = new Map<string, MappingRow | null>()
  const mappingFor = (mid: string | null): MappingRow | null => {
    if (!mid) return null
    if (!cache.has(mid)) {
      cache.set(mid, (find.get(mid) as MappingRow | undefined) ?? null)
    }
    return cache.get(mid) ?? null
  }

  return items.map((b) => {
    const mapping = mappingFor(b.message_mid)
    const channelId = b.tg_channel_id ?? (mapping?.tg_chat_id != null ? String(mapping.tg_chat_id) : null)
    const postMsgId = b.tg_post_msg_id ?? mapping?.tg_msg_id ?? null
    const postUrl =
      channelId && postMsgId
        ? buildTelegramPostCommentsUrl({
            channelChatId: channelId,
            channelUsername: usernameOf(channelId),
            postMsgId,
          })
        : null

    let telegram: string | null = null
    if (b.source === 'telegram' && b.tg_comment_id) {
      const discussionId = b.tg_chat_id ?? mapping?.tg_thread_chat_id ?? null
      if (discussionId != null) {
        telegram = buildTelegramCommentUrl({
          discussionChatId: discussionId,
          discussionUsername: usernameOf(discussionId),
          commentId: b.tg_comment_id,
          threadRootId: mapping?.tg_thread_msg_id ?? null,
        })
      }
    }
    return { ...b, links: { telegram: telegram ?? postUrl, max: b.max_post_url } }
  })
}
