/**
 * Главный экран Telegram-мини-аппа: статистика по TG-каналам пользователя и брони,
 * оставленные в Telegram-обсуждении и ещё не отвеченные.
 *
 * Данные Telegram живут в общей БД как комментарии/посты MAX-канала, связанного с TG-каналом
 * (связка `tg_chain` или flow интеграции), поэтому TG-канал сопоставляется с MAX-чатами.
 */

import { ensureAdminPanelStateLoaded, listTgChainsSync } from '../api/adminPanelState'
import {
  channelActivityStatsBatch,
  listPendingBookings,
  type BookingSource,
  type ChannelActivityStats,
  type PendingBooking,
} from './homeOverviewService'
import { integrationsStore } from './integrationsStore'
import { listTelegramMiniappChannelsForUser } from './telegramMiniappService'

const MAX_ITEMS = 100
const PENDING_SNAPSHOT_TTL_MS = 3_000

/** TG-канал → MAX-чаты, куда он пересылается (по связкам и интеграциям). */
export async function resolveTelegramChannelLinks(
  tgChannelIds: Iterable<string>,
): Promise<Map<string, number[]>> {
  await ensureAdminPanelStateLoaded()
  await integrationsStore.load()
  const wanted = new Set([...tgChannelIds].map((id) => id.trim()))
  const out = new Map<string, Set<number>>()
  const add = (tgId: string, maxChatId: number): void => {
    if (!wanted.has(tgId) || !Number.isFinite(maxChatId) || maxChatId === 0) return
    const set = out.get(tgId) ?? new Set<number>()
    set.add(Math.abs(maxChatId))
    out.set(tgId, set)
  }

  for (const chain of listTgChainsSync()) {
    const tgId = chain.tg_channel_id?.trim()
    if (tgId) add(tgId, chain.max_chat_id)
  }
  for (const flow of integrationsStore.getFlows()) {
    if (flow.source.platform !== 'telegram' || flow.destination.platform !== 'max') continue
    const tgId = flow.source.channelId?.trim()
    const dest = Number.parseInt(flow.destination.channelId, 10)
    if (tgId) add(tgId, dest)
  }
  return new Map([...out].map(([k, v]) => [k, [...v]]))
}

export interface TelegramHomeOverview {
  stats: Map<string, ChannelActivityStats>
  bookings: PendingBooking[]
  total: number
  bySource: Record<BookingSource, number>
}

/**
 * Брони без ответа (из Telegram и из MAX, под постами связанных MAX-каналов) и счётчики по
 * каждому TG-каналу пользователя.
 */
export async function buildTelegramHomeOverview(
  telegramUserId: number,
  sinceIso: string,
  bookingSinceIso: string = sinceIso,
  bookingUntilIso?: string,
): Promise<TelegramHomeOverview> {
  const { channels } = await listTelegramMiniappChannelsForUser(telegramUserId)
  const tgIds = new Set(channels.map((c) => c.chat_id))
  const links = await resolveTelegramChannelLinks(tgIds)

  const maxToTg = new Map<number, string[]>()
  for (const [tgId, maxIds] of links) {
    for (const maxId of maxIds) {
      const list = maxToTg.get(maxId) ?? []
      list.push(tgId)
      maxToTg.set(maxId, list)
    }
  }

  const all = listPendingBookings([...maxToTg.keys()], bookingSinceIso, {
    tgChannelIds: tgIds,
    cacheTtlMs: PENDING_SNAPSHOT_TTL_MS,
    untilIso: bookingUntilIso,
  }).map((b) => {
    if (b.tg_channel_id) return b
    const candidates = maxToTg.get(Math.abs(b.chat_id)) ?? []
    return candidates.length === 1 ? { ...b, tg_channel_id: candidates[0] } : b
  })

  const pendingByTg = new Map<string, number>()
  for (const b of all) {
    if (!b.tg_channel_id) continue
    pendingByTg.set(b.tg_channel_id, (pendingByTg.get(b.tg_channel_id) ?? 0) + 1)
  }

  const statsByMaxChat = channelActivityStatsBatch([...maxToTg.keys()], sinceIso)
  const stats = new Map<string, ChannelActivityStats>()
  for (const ch of channels) {
    const sum: ChannelActivityStats = { posts: 0, comments: 0, comments_today: 0, pending_today: 0 }
    for (const maxId of links.get(ch.chat_id) ?? []) {
      const part = statsByMaxChat.get(Math.abs(maxId))
      if (!part) continue
      sum.posts += part.posts
      sum.comments += part.comments
      sum.comments_today += part.comments_today
    }
    sum.pending_today = pendingByTg.get(ch.chat_id) ?? 0
    stats.set(ch.chat_id, sum)
  }

  const bySource: Record<BookingSource, number> = { max: 0, telegram: 0 }
  for (const b of all) {
    bySource[b.source] += 1
  }

  return { stats, bookings: all.slice(0, MAX_ITEMS), total: all.length, bySource }
}
