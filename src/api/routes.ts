import fs from 'node:fs'
import path from 'node:path'
import { createHash, randomUUID } from 'node:crypto'

import type { Bot } from '@maxhub/max-bot-api'
import type { ChatMember } from '@maxhub/max-bot-api/types'
import express from 'express'
import multer from 'multer'

import { config, getTelegramToken } from '../config'
import { sniffImageExtension } from '../utils/imageSniffer'
import { verifyWebAppInitData } from '../utils/webAppInitData'
import { createRateLimiter } from '../middleware/rateLimit'
import { getDb } from '../db/database'
import { listTelegramChatAdministrators } from '../services/integrationPlatformClient'
import { buildBotJoinUrl } from '../utils/deeplink'
import { channelNotifyLinkStore } from '../services/channelNotifyLinkStore'
import { channelRegistry } from '../services/channelRegistry'
import { channelSubscriberSnapshotStore } from '../services/channelSubscriberSnapshotStore'
import {
  channelSettingsStore,
  parseManagerUrlInput,
} from '../services/channelSettingsStore'
import { channelAdminPermissionStore } from '../services/channelAdminPermissionStore'
import pLimit from 'p-limit'
import { disabledAdminStore } from '../services/disabledAdminStore'
import {
  resolveCanonicalChannelChatId,
  resolveChannelChatIdFromInviteParam,
} from '../services/resolveChannelChatId'
import { ensurePostFromChannelMessage, isUserChannelAdmin } from '../services/channelPostActions'
import { evaluateComment } from '../services/antispamService'
import {
  expandCommentAccessUserIds,
  isCommentPageDeniedForUsers,
} from '../services/commentPageGate'
import type { Comment } from '../services/commentStore'
import { commentStore } from '../services/commentStore'
import { subscriberStore } from '../services/subscriberStore'
import { clientContactStore } from '../services/clientContactStore'
import { buildClientCardActivity } from '../services/clientCardService'
import {
  channelActivityStatsBatch,
  listPendingBookings,
  resolveSinceIso,
} from '../services/homeOverviewService'
import { notifyUserAboutMiniappReply, syncAdminCommentNotification } from '../services/notificationService'
import { notifyAdminsAboutNewComment } from '../services/commentAdminNotify'
import { syncTelegramAdminCommentNotification } from '../services/telegramAdminNotificationService'
import {
  deleteMaxCommentInTelegram,
  syncAdminReplyToTelegramThread,
  syncEditedMaxCommentToTelegram,
  syncMaxCommentToTelegramThread,
} from '../services/telegramThreadReplySync'
import { canManageMaxCommentViaTelegram } from '../services/telegramCommentModerationService'
import { telegramBotUserStore } from '../services/telegramBotUserStore'
import { verifyTelegramMiniappAuth } from '../services/telegramMiniappAuth'
import {
  getTelegramChannelAdminsForMiniapp,
  getTelegramChannelLiveMeta,
  getTelegramMiniappStats,
  listTelegramMiniappChannelsForUser,
  registerTelegramChannelByKeyForMiniappUser,
  registerTelegramChannelNotifyLink,
  resolveTelegramChannelInviteAccess,
} from '../services/telegramMiniappService'
import { telegramChannelRegistry } from '../services/telegramChannelRegistry'
import { buildTelegramHomeOverview } from '../services/telegramHomeService'
import { attachBookingLinks } from '../services/bookingLinks'
import { telegramChannelNotifyLinkStore } from '../services/telegramChannelNotifyLinkStore'
import type { Post } from '../services/postStore'
import { isPostCommentsClosedInMax, postStore, resolveChannelPostUrl } from '../services/postStore'

const MAX_POST_GALLERY_PHOTOS = 10

/** MAX timestamps are unix milliseconds; tolerate seconds just in case. */
function epochToIso(value: number | null | undefined): string | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return null
  }
  const ms = value < 1e12 ? value * 1000 : value
  const d = new Date(ms)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/** Every image of the channel post (album order), first one is always {@link Post.photo_url}. */
export function collectPostPhotoUrls(post: Post): string[] {
  const out: string[] = []
  const push = (value: unknown): void => {
    if (typeof value !== 'string' || out.length >= MAX_POST_GALLERY_PHOTOS) {
      return
    }
    const url = value.trim()
    if (/^https?:\/\//i.test(url) && !out.includes(url)) {
      out.push(url)
    }
  }
  push(post.photo_url)
  for (const att of post.media_attachments ?? []) {
    if (att.type === 'image') {
      push((att as { payload?: { url?: unknown } }).payload?.url)
    }
  }
  return out
}
import { commentsClosedInMaxMessage, commentsClosedUntilIso } from '../services/commentsBookingService'
import { findPostByAlias, rememberPostIdAlias } from '../services/postIdAliasStore'
import { resolveMiniappPostOpen } from '../services/miniappPostRecovery'
import { parseStartappPayload } from '../utils/startappPayload'
import { stateManager } from '../services/stateManager'
import {
  parseMiniappFeatureKey,
  userMiniappSettingsStore,
} from '../services/userMiniappSettingsStore'
import { fullyRemoveUserFromBot } from '../services/userAccessCleanup'
import {
  extractMemberAvatarUrl,
  resolveMemberAvatarUrls,
  resolveMemberDisplayName,
} from '../utils/memberAvatar'
import {
  confirmChannelLinkDraft,
  createChannelLinkDraft,
  getChannelLinkDraftPreview,
  getOwnerProfileBundle,
  listChannelLinksForMaxUser,
  listChannelLinksForTelegramUser,
  syncOwnerProfileFromMiniapp,
} from '../services/channelLinkService'
import {
  profilePairingForPlatformUser,
  syncAllChannelLinkAdminTeamsForUser,
  syncChannelLinkAdminTeam,
} from '../services/channelLinkAdminTeamSync'
import { ensureAdminPanelStateLoaded, listTgChains } from '../api/adminPanelState'
import { integrationsStore } from '../services/integrationsStore'
import {
  createMaxPairingInvite,
  createTelegramPairingInvite,
  getAccountPairingStatus,
} from '../services/accountPairingService'
import { ownerProfileStore } from '../services/ownerProfileStore'
import {
  buildTelegramNotifyInviteUrlForMaxChannel,
  listSupplementalTelegramAdminsForMaxChannel,
  resolvePrimaryTelegramChannelChatIdForMax,
} from '../services/maxChannelTelegramAdminInvite'
import { cacheGetJson, cacheGetOrCompute, cacheSetJson } from '../cache/tieredCache'
import { logger } from '../utils/logger'
import { recordUserIncident } from '../services/userIncidentStore'

export interface CommentApiRouterDeps {
  bot: Bot
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parsePositiveInt(value: unknown): number | null {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) {
    return value
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number.parseInt(value, 10)
    if (Number.isInteger(n) && n > 0) {
      return n
    }
  }
  return null
}

/** Channel / group chat ids are negative (e.g. -100…); reject 0 only. */
function parseNonZeroInt(value: unknown): number | null {
  if (typeof value === 'number' && Number.isInteger(value) && value !== 0) {
    return value
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number.parseInt(value, 10)
    if (Number.isInteger(n) && n !== 0) {
      return n
    }
  }
  return null
}

function parseNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null
  }
  const t = value.trim()
  return t === '' ? null : t
}

function parseOptionalString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

/** NFKC: compatibility superscripts etc. → plain ASCII digits/letters for consistent rendering. */
function normalizeUserFacingText(value: string): string {
  try {
    return value.normalize('NFKC')
  } catch {
    return value
  }
}

const OWN_UPLOAD_PATH_RE = /^\/miniapp\/uploads\/[A-Za-z0-9._%-]+$/

/**
 * Comment photos may only point to files uploaded through /api/upload-photos.
 * Any other URL would be rendered as <img> for every viewer (IP / User-Agent leak to a foreign host)
 * and forwarded to Telegram/MAX as-is.
 */
function isOwnUploadUrl(value: string): boolean {
  if (OWN_UPLOAD_PATH_RE.test(value)) {
    return true
  }
  const base = config.miniAppUrl?.trim()
  if (!base) {
    return false
  }
  try {
    const ours = new URL(base)
    const candidate = new URL(value)
    return (
      candidate.origin === ours.origin &&
      OWN_UPLOAD_PATH_RE.test(candidate.pathname) &&
      candidate.search === '' &&
      candidate.hash === ''
    )
  } catch {
    return false
  }
}

function normalizePhotoUrl(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null
  }
  const trimmed = value.trim()
  if (!trimmed) {
    return null
  }
  if (trimmed.length > 2048) {
    return null
  }
  if (!isOwnUploadUrl(trimmed)) {
    return null
  }
  return trimmed
}

function parsePhotoUrls(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }
  const out: string[] = []
  for (const raw of value) {
    const normalized = normalizePhotoUrl(raw)
    if (normalized) {
      out.push(normalized)
    }
  }
  return [...new Set(out)].slice(0, 10)
}

/** Брони на главном экране: общий снимок переиспользуется между админами (см. listPendingBookings). */
const PENDING_SNAPSHOT_TTL_MS = 3_000

function isTelegramMiniappPlatform(req: express.Request): boolean {
  const fromHeader = parseHeaderString(req.headers['x-miniapp-platform'])
  const fromQuery = parseNonEmptyString(req.query.platform)
  const raw = (fromHeader ?? fromQuery ?? '').toLowerCase()
  return raw === 'telegram' || raw === 'tg'
}

/**
 * When WebView sends signed initData, bind user_id from it.
 * If initData is absent or invalid, returns null (caller keeps body user_id).
 */
function resolveVerifiedMiniappUserId(req: express.Request): number | null {
  const bodyInit =
    isRecord(req.body) ? parseNonEmptyString(req.body.init_data) : null
  const initData =
    parseHeaderString(req.headers['x-miniapp-init-data']) ?? bodyInit
  if (!initData) {
    return null
  }
  const isTelegram = isTelegramMiniappPlatform(req)
  const token = isTelegram ? getTelegramToken() : config.BOT_TOKEN
  const verified = verifyWebAppInitData(initData, token)
  return verified?.userId ?? null
}

type MiniappAuthMode = 'log' | 'enforce'

/**
 * `MINIAPP_AUTH_MODE=log` (по умолчанию) — только предупреждения о запросах без подписи;
 * `enforce` — такие запросы получают 401. Включайте enforce после проверки логов.
 */
function miniappAuthMode(): MiniappAuthMode {
  return (process.env.MINIAPP_AUTH_MODE ?? '').trim().toLowerCase() === 'enforce' ? 'enforce' : 'log'
}

const UNSIGNED_WARN_TTL_MS = 10 * 60 * 1000
const unsignedWarnedAt = new Map<string, number>()

function warnMiniappAuthOnce(key: string, message: string, extra: Record<string, unknown>): void {
  const now = Date.now()
  const last = unsignedWarnedAt.get(key)
  if (last !== undefined && now - last < UNSIGNED_WARN_TTL_MS) {
    return
  }
  if (unsignedWarnedAt.size > 5000) {
    unsignedWarnedAt.clear()
  }
  unsignedWarnedAt.set(key, now)
  logger.warn(message, extra)
}

/**
 * Личность в мутирующих маршрутах Mini App: подписанный initData всегда главнее `user_id` из тела.
 * Запрос без подписи (или без валидной Telegram-подписи для MAX-чата) пока пропускается с
 * предупреждением; в режиме enforce отклоняется с 401. Возвращает id актора или null (ответ уже отправлен).
 */
function gateMiniappActor(
  req: express.Request,
  res: express.Response,
  input: { route: string; claimedUserId: number; chatId?: number | null },
): number | null {
  const verified = resolveVerifiedMiniappUserId(req)
  if (verified !== null) {
    if (verified !== input.claimedUserId) {
      if (miniappAuthMode() === 'enforce') {
        logger.warn('miniapp auth: user_id differs from signed initData — rejected', {
          route: input.route,
          claimed: input.claimedUserId,
          verified,
        })
        res.status(403).json({ error: 'Доступ запрещён' })
        return null
      }
      warnMiniappAuthOnce(
        `mismatch:${input.route}:${input.claimedUserId}:${verified}`,
        'miniapp auth: user_id differs from signed initData — using signed id',
        { route: input.route, claimed: input.claimedUserId, verified },
      )
    }
    return verified
  }
  if (input.chatId != null) {
    const body = isRecord(req.body) ? req.body : {}
    const tgSigned = verifyTelegramMiniappAuth({
      telegramUserId: input.claimedUserId,
      maxChatId: input.chatId,
      tgUidRaw:
        parseHeaderString(req.headers['x-miniapp-tg-uid']) ??
        parseHeaderString(req.query.tg_uid) ??
        parseNonEmptyString(body.tg_uid),
      tgExpRaw:
        parseHeaderString(req.headers['x-miniapp-tg-exp']) ??
        parseHeaderString(req.query.tg_exp) ??
        parseNonEmptyString(body.tg_exp),
      tgSigRaw:
        parseHeaderString(req.headers['x-miniapp-tg-sig']) ??
        parseHeaderString(req.query.tg_sig) ??
        parseNonEmptyString(body.tg_sig),
    })
    if (tgSigned) {
      return input.claimedUserId
    }
  }
  if (miniappAuthMode() === 'enforce') {
    logger.warn('miniapp auth: unsigned request rejected', {
      route: input.route,
      claimed: input.claimedUserId,
    })
    res.status(401).json({ error: 'Не удалось подтвердить личность. Откройте Mini App заново.' })
    return null
  }
  warnMiniappAuthOnce(
    `unsigned:${input.route}:${input.claimedUserId}`,
    'miniapp auth: unsigned request accepted (MINIAPP_AUTH_MODE=log)',
    { route: input.route, claimed: input.claimedUserId },
  )
  return input.claimedUserId
}

/** Upload / mutating miniapp routes require a client identity hint. */
function hasMiniappClientIdentity(req: express.Request): boolean {
  if (parseHeaderString(req.headers['x-miniapp-user-id'])) {
    return true
  }
  if (parseHeaderString(req.headers['x-miniapp-start-param'])) {
    return true
  }
  if (
    parseHeaderString(req.headers['x-miniapp-tg-uid']) &&
    parseHeaderString(req.headers['x-miniapp-tg-exp']) &&
    parseHeaderString(req.headers['x-miniapp-tg-sig'])
  ) {
    return true
  }
  if (parseHeaderString(req.headers['x-miniapp-init-data'])) {
    return true
  }
  return false
}

function parseTelegramChatIdQuery(value: unknown): string | null {
  const raw = parseNonEmptyString(value)
  if (!raw || !/^-?\d+$/.test(raw)) {
    return null
  }
  return raw
}

function parseHeaderString(value: unknown): string | null {
  if (typeof value === 'string') {
    const t = value.trim()
    return t === '' ? null : t
  }
  if (Array.isArray(value) && typeof value[0] === 'string') {
    const t = value[0].trim()
    return t === '' ? null : t
  }
  return null
}

function parseBoolean(value: unknown): boolean | null {
  if (typeof value === 'boolean') {
    return value
  }
  if (value === 'true' || value === '1') {
    return true
  }
  if (value === 'false' || value === '0') {
    return false
  }
  return null
}

function isChannelAdminOrOwnerMember(m: ChatMember): boolean {
  return !m.is_bot && (m.is_admin || m.is_owner)
}

function adminDisplayInitials(name: string): string {
  const t = name.trim()
  if (t === '') {
    return '?'
  }
  const parts = t.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    const a = parts[0].charAt(0)
    const b = parts[parts.length - 1].charAt(0)
    return `${a}${b}`.toUpperCase()
  }
  return t.slice(0, 2).toUpperCase()
}

/**
 * Lists channel admins/owners: paginates {@link Bot.api.getChatMembers}, filters roles; if none found, uses {@link Bot.api.getChatAdmins}.
 */
async function listChannelAdminsForMiniApp(bot: Bot, chatId: number): Promise<ChatMember[]> {
  try {
    const { members } = await bot.api.getChatAdmins(chatId)
    const admins = members.filter(isChannelAdminOrOwnerMember)
    if (admins.length > 0) {
      return [...new Map(admins.map((m) => [m.user_id, m])).values()].sort(
        (a, b) => a.user_id - b.user_id,
      )
    }
  } catch (err: unknown) {
    logger.warn('listChannelAdminsForMiniApp: getChatAdmins failed, falling back to members list', {
      chatId,
      err,
    })
  }

  const byId = new Map<number, ChatMember>()
  let marker: number | undefined
  const pageSize = 100
  for (let page = 0; page < 100; page += 1) {
    const res = await bot.api.getChatMembers(chatId, {
      count: pageSize,
      ...(marker !== undefined ? { marker } : {}),
    })
    for (const m of res.members) {
      if (isChannelAdminOrOwnerMember(m)) {
        byId.set(m.user_id, m)
      }
    }
    const next = res.marker
    if (next === undefined || next === null) {
      break
    }
    marker = next
  }
  if (byId.size > 0) {
    return [...byId.values()].sort((a, b) => a.user_id - b.user_id)
  }
  const { members } = await bot.api.getChatAdmins(chatId)
  return members.filter(isChannelAdminOrOwnerMember).sort((a, b) => a.user_id - b.user_id)
}

interface MaxAdminScan {
  ids: number[]
  /** Сколько каналов не удалось проверить из-за ошибки MAX API. */
  failed: number
}

/** Общий лимит параллельных запросов членства к MAX API на весь процесс (а не на пользователя). */
const maxAdminLookupLimit = pLimit(12)

async function scanChannelsWhereUserIsAdmin(
  bot: Bot,
  userId: number,
  previous: number[],
): Promise<MaxAdminScan> {
  if (disabledAdminStore.isDisabled(userId)) {
    return { ids: [], failed: 0 }
  }
  const registered = channelRegistry
    .getAllChannels()
    .filter((c) => c.type === 'channel')
    .map((c) => c.chat_id)
  let failed = 0
  const flags = await Promise.all(
    registered.map((chatId) =>
      maxAdminLookupLimit(async () => {
        try {
          const { members } = await bot.api.getChatMembers(chatId, { user_ids: [userId] })
          const m = members[0]
          return m !== undefined && isChannelAdminOrOwnerMember(m) ? chatId : null
        } catch (err: unknown) {
          failed += 1
          logger.warn('miniapp: admin lookup failed', { chatId, userId, err: String(err) })
          // Сбой API — не «не админ»: берём прошлое известное значение для этого канала.
          return previous.includes(chatId) ? chatId : null
        }
      }),
    ),
  )
  return { ids: flags.filter((x): x is number => x !== null).sort((a, b) => a - b), failed }
}

const MINIAPP_ADMIN_CHANNELS_TTL_SEC = 120
const MINIAPP_ADMIN_CHANNELS_PARTIAL_TTL_SEC = 15
const MINIAPP_ADMIN_CHANNELS_STALE_TTL_SEC = 24 * 3600
const MINIAPP_CHANNEL_BRANDING_TTL_SEC = 300

const maxAdminScanInFlight = new Map<number, Promise<number[]>>()

async function listChannelChatIdsWhereUserIsAdminCached(bot: Bot, userId: number): Promise<number[]> {
  const key = `miniapp:admin-channels:${userId}`
  const cached = await cacheGetJson<number[]>(key)
  if (cached) {
    return cached
  }
  const running = maxAdminScanInFlight.get(userId)
  if (running) {
    return running
  }
  const task = (async () => {
    try {
      const staleKey = `miniapp:admin-channels-stale:${userId}`
      const previous = (await cacheGetJson<number[]>(staleKey)) ?? []
      const scan = await scanChannelsWhereUserIsAdmin(bot, userId, previous)
      if (scan.failed === 0) {
        await cacheSetJson(staleKey, scan.ids, MINIAPP_ADMIN_CHANNELS_STALE_TTL_SEC)
        await cacheSetJson(key, scan.ids, MINIAPP_ADMIN_CHANNELS_TTL_SEC)
      } else {
        // Частичный результат кэшируем ненадолго, чтобы быстро перепроверить.
        await cacheSetJson(key, scan.ids, MINIAPP_ADMIN_CHANNELS_PARTIAL_TTL_SEC)
      }
      return scan.ids
    } finally {
      maxAdminScanInFlight.delete(userId)
    }
  })()
  maxAdminScanInFlight.set(userId, task)
  return task
}

function userHasAnyComment(userId: number): boolean {
  const row = getDb()
    .prepare('SELECT 1 AS ok FROM comments WHERE user_id = ? LIMIT 1')
    .get(userId) as { ok: number } | undefined
  return row !== undefined
}

function userHasCommentsInChannel(userId: number, channelChatId: number): boolean {
  const row = getDb()
    .prepare(
      `SELECT 1 AS ok FROM comments c
       INNER JOIN posts p ON p.post_id = c.post_id
       WHERE c.user_id = ? AND p.chat_id = ?
       LIMIT 1`,
    )
    .get(userId, channelChatId) as { ok: number } | undefined
  return row !== undefined
}

function isChannelAdminFromSnapshot(userId: number, channelChatId: number): boolean {
  const targetAbs = Math.abs(channelChatId)
  for (const member of channelSubscriberSnapshotStore.listMembersForUser(userId)) {
    if (Math.abs(member.channel_chat_id) !== targetAbs) {
      continue
    }
    if (member.is_admin || member.is_owner) {
      return true
    }
  }
  return false
}

const MINIAPP_CHANNEL_OWNER_TTL_SEC = 300

/** True when the user created (owns) the MAX channel. Snapshot first, live membership as fallback. */
async function isUserOwnerOfChannel(bot: Bot, channelChatId: number, userId: number): Promise<boolean> {
  const targetAbs = Math.abs(channelChatId)
  const fromSnapshot = channelSubscriberSnapshotStore
    .listMembersForUser(userId)
    .find((m) => Math.abs(m.channel_chat_id) === targetAbs)
  if (fromSnapshot?.is_owner) {
    return true
  }
  return cacheGetOrCompute(`miniapp:channel-owner:${targetAbs}:${userId}`, MINIAPP_CHANNEL_OWNER_TTL_SEC, async () => {
    try {
      const { members } = await bot.api.getChatMembers(channelChatId, { user_ids: [userId] })
      return members.find((m) => m.user_id === userId)?.is_owner === true
    } catch {
      return false
    }
  })
}

interface ChannelAdminAccess {
  owner: boolean
  canManageAdmins: boolean
}

/** Owner (or bot operator) manages admins freely; other admins need the right granted in the admin panel. */
async function resolveChannelAdminAccess(
  bot: Bot,
  channelChatId: number,
  userId: number,
): Promise<ChannelAdminAccess> {
  const owner =
    userId === config.ownerUserId || (await isUserOwnerOfChannel(bot, channelChatId, userId))
  return {
    owner,
    canManageAdmins: owner || channelAdminPermissionStore.canManageAdmins(channelChatId, userId),
  }
}

async function isUserAdminOfChannel(
  bot: Bot,
  channelChatId: number,
  userId: number,
): Promise<boolean> {
  if (isChannelAdminFromSnapshot(userId, channelChatId)) {
    return true
  }
  if (await isUserChannelAdmin(bot, channelChatId, userId)) {
    return true
  }
  const adminChannels = await listChannelChatIdsWhereUserIsAdminCached(bot, userId)
  return adminChannels.some((id) => Math.abs(id) === Math.abs(channelChatId))
}

function collectGateUserIds(platformUserId: number, isTelegram: boolean): number[] {
  const ids = [platformUserId]
  if (isTelegram) {
    const pairing = profilePairingForPlatformUser('telegram', platformUserId)
    if (pairing.max_user_id != null && !ids.includes(pairing.max_user_id)) {
      ids.push(pairing.max_user_id)
    }
  }
  return ids
}

function collectRequestCommentAccessIds(req: express.Request): number[] {
  const isTelegram = isTelegramMiniappPlatform(req)
  const seeds: number[] = []
  const verified = resolveVerifiedMiniappUserId(req)
  if (verified) {
    seeds.push(verified)
  }
  const headerId = parsePositiveInt(parseHeaderString(req.headers['x-miniapp-user-id']))
  if (headerId) {
    seeds.push(headerId)
  }
  const queryId = parsePositiveInt(req.query.user_id)
  if (queryId) {
    seeds.push(queryId)
  }
  if (isRecord(req.body)) {
    const bodyId = parsePositiveInt(req.body.user_id)
    if (bodyId) {
      seeds.push(bodyId)
    }
  }
  const out = new Set<number>()
  for (const id of seeds) {
    for (const linked of expandCommentAccessUserIds(id, isTelegram)) {
      out.add(linked)
    }
    if (!isTelegram) {
      for (const linked of expandCommentAccessUserIds(id, true)) {
        out.add(linked)
      }
    }
  }
  return [...out]
}

/**
 * Ограниченный пользователь не должен получить ленту.
 * Ответ вызывающего кода — как у отсутствующего поста, без причины.
 */
function isRequestCommentPageDenied(
  req: express.Request,
  chatId: number | null,
  channelAdminOverride?: boolean,
): boolean {
  const ids = collectRequestCommentAccessIds(req)
  if (ids.length === 0) {
    return false
  }
  const channelAdmin =
    channelAdminOverride ??
    (chatId !== null && ids.some((id) => isChannelAdminFromSnapshot(id, chatId)))
  return isCommentPageDeniedForUsers(ids, channelAdmin)
}

function userHasPriorMiniappActivity(userIds: number[], channelChatId: number | null): boolean {
  for (const id of userIds) {
    if (userHasAnyComment(id)) {
      return true
    }
    if (channelChatId !== null && userHasCommentsInChannel(id, channelChatId)) {
      return true
    }
  }
  return false
}

async function resolveChannelBrandingCached(
  bot: Bot,
  chatId: number,
): Promise<{ title: string; avatar_url: string | null }> {
  return cacheGetOrCompute(
    `miniapp:channel-branding:${chatId}`,
    MINIAPP_CHANNEL_BRANDING_TTL_SEC,
    () => resolveChannelBranding(bot, chatId),
  )
}

async function resolveChannelBranding(
  bot: Bot,
  chatId: number,
): Promise<{ title: string; avatar_url: string | null }> {
  const title = channelRegistry.getChannel(chatId)?.title?.trim() || 'Канал'
  let avatar_url: string | null = null
  try {
    const chat = await Promise.race([
      bot.api.getChat(chatId),
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('getChat timeout')), 800)
      }),
    ])
    const raw = chat.icon?.url
    if (typeof raw === 'string') {
      const trimmed = raw.trim()
      if (trimmed) {
        avatar_url = trimmed
      }
    }
  } catch (err: unknown) {
    logger.warn('resolveChannelBranding: getChat failed', { chatId, err })
  }
  return { title, avatar_url }
}

function toWireComment(c: Comment): {
  comment_id: string
  post_id: string
  user_id: number
  username: string
  text: string
  timestamp: string
  avatar_url?: string
  photo_urls?: string[]
  posted_as_channel?: boolean
  source?: 'telegram' | 'max' | 'vk'
  answered_in_telegram?: boolean
  reply?: {
    reply_id?: string
    text: string
    timestamp: string
    admin_name?: string
    photo_urls?: string[]
    from_telegram?: boolean
  }
  replies?: {
    reply_id?: string
    text: string
    timestamp: string
    admin_name?: string
    photo_urls?: string[]
    from_telegram?: boolean
  }[]
} {
  const replies =
    Array.isArray(c.replies) && c.replies.length > 0
      ? c.replies
      : c.reply
        ? [c.reply]
        : undefined
  return {
    comment_id: c.comment_id,
    post_id: c.post_id,
    user_id: c.user_id,
    username: c.username,
    text: c.text,
    timestamp: c.timestamp,
    ...(c.avatar_url ? { avatar_url: c.avatar_url } : {}),
    ...(Array.isArray(c.photo_urls) && c.photo_urls.length > 0
      ? { photo_urls: c.photo_urls }
      : {}),
    ...(c.posted_as_channel ? { posted_as_channel: true } : {}),
    ...(c.source === 'telegram' || c.source === 'vk' ? { source: c.source } : {}),
    ...(c.answered_in_telegram ? { answered_in_telegram: true } : {}),
    ...(c.reply ? { reply: c.reply } : {}),
    ...(replies ? { replies } : {}),
  }
}

async function enrichCommentsWithAvatars(
  bot: Bot,
  channelChatId: number,
  comments: Comment[],
): Promise<Comment[]> {
  const missingUserIds = new Set<number>()
  for (const c of comments) {
    if (c.posted_as_channel) {
      continue
    }
    if (!c.avatar_url?.trim()) {
      missingUserIds.add(c.user_id)
    }
  }
  if (missingUserIds.size === 0) {
    return comments
  }
  const urls = await resolveMemberAvatarUrls(bot, channelChatId, [...missingUserIds])
  if (urls.size === 0) {
    return comments
  }
  for (const c of comments) {
    if (c.posted_as_channel || c.avatar_url?.trim()) {
      continue
    }
    const url = urls.get(c.user_id)
    if (url) {
      commentStore.setCommentAvatarUrl(c.comment_id, url)
      c.avatar_url = url
    }
  }
  return comments
}

type AdminCommentAccess =
  | { ok: true; comment: Comment; post: Post }
  | { ok: false; status: number; error: string }

interface AdminModerationInput {
  commentId: string
  postId: string
  chatId: number
  userId: number
}

interface DisableChannelAdminInput {
  actorUserId: number
  targetUserId: number
  chatId: number
  targetPlatform: 'max' | 'telegram'
}

function parseAdminModerationBody(body: unknown): AdminModerationInput | null {
  if (!isRecord(body)) {
    return null
  }
  const commentId = parseNonEmptyString(body.comment_id)
  const postId = parseNonEmptyString(body.post_id)
  const chatId = parseNonZeroInt(body.chat_id)
  const userId = parsePositiveInt(body.user_id)
  if (!commentId || !postId || !chatId || !userId) {
    return null
  }
  return { commentId, postId, chatId, userId }
}

function parseDisableChannelAdminBody(body: unknown): DisableChannelAdminInput | null {
  if (!isRecord(body)) {
    return null
  }
  const actorUserId = parsePositiveInt(body.user_id)
  const targetUserId = parsePositiveInt(body.target_user_id)
  const chatId = parseNonZeroInt(body.chat_id)
  if (!actorUserId || !targetUserId || !chatId) {
    return null
  }
  const targetPlatform = body.target_platform === 'telegram' ? 'telegram' : 'max'
  return { actorUserId, targetUserId, chatId, targetPlatform }
}

async function resolveAdminCommentAccess(
  bot: Bot,
  input: { commentId: string; postId: string; chatId: number; userId: number },
): Promise<AdminCommentAccess> {
  let post = postStore.getPost(input.postId) ?? findPostByAlias(input.postId)
  if (!post) {
    const comment = commentStore.getComment(input.commentId)
    if (comment) {
      post = postStore.getPost(comment.post_id)
    }
  }
  const canonicalPostChatId = post ? (resolveCanonicalChannelChatId(post.chat_id) ?? post.chat_id) : null
  const canonicalRequestChatId = resolveCanonicalChannelChatId(input.chatId) ?? input.chatId
  if (!post || canonicalPostChatId !== canonicalRequestChatId) {
    return { ok: false, status: 404, error: 'post not found' }
  }
  if (!(await isUserChannelAdmin(bot, post.chat_id, input.userId))) {
    return { ok: false, status: 403, error: 'Только администраторы могут изменять комментарии' }
  }
  const comment = commentStore.getComment(input.commentId)
  if (!comment || comment.post_id !== post.post_id) {
    return { ok: false, status: 404, error: 'comment not found' }
  }
  return { ok: true, comment, post }
}

const MINIAPP_UPLOADS_PUBLIC_PREFIX = '/miniapp/uploads'
const MINIAPP_UPLOADS_DIR = path.join(process.cwd(), 'miniapp', 'uploads')
const MAX_UPLOAD_FILES = 10
const MAX_UPLOAD_SIZE_BYTES = 8 * 1024 * 1024

function readFileHead(filePath: string, length: number): Buffer | null {
  try {
    const fd = fs.openSync(filePath, 'r')
    try {
      const buf = Buffer.alloc(length)
      const read = fs.readSync(fd, buf, 0, length, 0)
      return read > 0 ? buf.subarray(0, read) : null
    } finally {
      fs.closeSync(fd)
    }
  } catch {
    return null
  }
}

/**
 * Пост-проверка загруженного файла по магическим байтам. Не-изображения удаляются;
 * при расхождении расширения с содержимым файл переименовывается под реальный тип.
 * Возвращает финальное имя файла или null.
 */
function validateUploadedImage(file: Express.Multer.File): string | null {
  const head = readFileHead(file.path, 16)
  const sniffed = head ? sniffImageExtension(head) : null
  if (sniffed === null) {
    try {
      fs.unlinkSync(file.path)
    } catch (err: unknown) {
      logger.warn('upload-photos: failed to remove non-image upload', { path: file.path, err })
    }
    return null
  }
  const name = path.basename(file.filename)
  if (path.extname(name).toLowerCase() === sniffed) {
    return name
  }
  const renamed = `${name.slice(0, name.length - path.extname(name).length)}${sniffed}`
  try {
    fs.renameSync(file.path, path.join(MINIAPP_UPLOADS_DIR, renamed))
    return renamed
  } catch (err: unknown) {
    logger.warn('upload-photos: rename to sniffed extension failed', { path: file.path, err })
    return name
  }
}

const miniappPhotoUpload = multer({
  storage: multer.diskStorage({
    destination(_req, _file, cb) {
      fs.mkdirSync(MINIAPP_UPLOADS_DIR, { recursive: true })
      cb(null, MINIAPP_UPLOADS_DIR)
    },
    filename(_req, file, cb) {
      const ext = path.extname(file.originalname || '').toLowerCase()
      const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext) ? ext : '.jpg'
      cb(null, `${Date.now()}-${randomUUID()}${safeExt}`)
    },
  }),
  limits: {
    files: MAX_UPLOAD_FILES,
    fileSize: MAX_UPLOAD_SIZE_BYTES,
  },
  fileFilter(_req, file, cb) {
    if (!file.mimetype || !file.mimetype.startsWith('image/')) {
      cb(new Error('Можно загружать только изображения'))
      return
    }
    cb(null, true)
  },
})

/** Пишет пользовательский 500 в журнал. Не бросает. */
function noteApiFailure(req: express.Request, statusCode: number, body: unknown): void {
  if (statusCode < 500 || req.path === '/client-error') {
    return
  }
  let errorText = `HTTP ${statusCode}`
  if (isRecord(body) && body.error != null) {
    errorText = String(body.error)
  }
  let chatId: string | undefined
  if (typeof req.query.chat_id === 'string') {
    chatId = req.query.chat_id
  } else if (isRecord(req.body) && (typeof req.body.chat_id === 'string' || typeof req.body.chat_id === 'number')) {
    chatId = String(req.body.chat_id)
  }
  let postId: string | undefined
  const paramPostId = req.params.postId
  if (typeof paramPostId === 'string' && paramPostId) {
    postId = paramPostId
  } else if (isRecord(req.body) && (typeof req.body.post_id === 'string' || typeof req.body.post_id === 'number')) {
    postId = String(req.body.post_id)
  }
  const platformHeader = req.header('x-miniapp-platform')
  recordUserIncident({
    source: 'api',
    route: `${req.method} /api${req.path}`,
    rawError: errorText,
    userMessage: 'Сервис временно недоступен. Попробуйте чуть позже.',
    platform: platformHeader === 'telegram' ? 'telegram' : 'max',
    chatId,
    postId,
  })
}

/**
 * Express router for Mini App REST API (`/api/...`).
 */
export function createCommentApiRouter(deps: CommentApiRouterDeps): express.Router {
  const router = express.Router()
  router.use(express.json({ limit: '2mb' }))
  router.use((req, res, next) => {
    const originalJson = res.json.bind(res)
    res.json = ((body?: unknown) => {
      try {
        noteApiFailure(req, res.statusCode, body)
      } catch {
        /* журнал не должен ломать ответ клиенту */
      }
      return originalJson(body)
    }) as typeof res.json
    next()
  })

  const uploadLimiter = createRateLimiter({
    name: 'upload-photos',
    windowMs: 60_000,
    max: 20,
    message: 'Слишком много загрузок. Попробуйте через минуту.',
  })
  const commentPostLimiter = createRateLimiter({
    name: 'comment-post',
    windowMs: 60_000,
    max: 60,
    message: 'Слишком много комментариев подряд. Попробуйте через минуту.',
  })
  const replyPostLimiter = createRateLimiter({
    name: 'reply-post',
    windowMs: 60_000,
    max: 30,
    message: 'Слишком много ответов подряд. Попробуйте через минуту.',
  })
  const registerSubscriberLimiter = createRateLimiter({
    name: 'register-subscriber',
    windowMs: 60_000,
    max: 60,
  })
  /** Refresh запускает сканирование ленты MAX — ограничиваем и по IP, и по посту. */
  const refreshIpLimiter = createRateLimiter({
    name: 'post-refresh-ip',
    windowMs: 60_000,
    max: 10,
    message: 'Слишком часто обновляете пост. Подождите минуту.',
  })
  const refreshPostLimiter = createRateLimiter({
    name: 'post-refresh-post',
    windowMs: 30_000,
    max: 3,
    key: (req) => String(req.params.postId ?? ''),
    message: 'Пост уже обновляется. Подождите 30 секунд и нажмите ещё раз.',
  })
  const clientErrorLimiter = createRateLimiter({
    name: 'client-error',
    windowMs: 60_000,
    max: 20,
    message: 'Слишком много сообщений об ошибках. Попробуйте позже.',
  })

  router.post('/client-error', clientErrorLimiter, (req, res) => {
    try {
      const body = isRecord(req.body) ? req.body : {}
      const message = typeof body.message === 'string' ? body.message : ''
      if (message.trim()) {
        const context = typeof body.context === 'string' ? body.context : 'client'
        const path = typeof body.route === 'string' ? body.route : ''
        recordUserIncident({
          source: 'miniapp',
          route: `miniapp:${context}${path ? ` ${path}` : ''}`,
          rawError: message,
          userMessage: typeof body.user_message === 'string' ? body.user_message : null,
          platform: body.platform === 'telegram' ? 'telegram' : 'max',
          chatId: typeof body.chat_id === 'string' || typeof body.chat_id === 'number' ? String(body.chat_id) : null,
          postId: typeof body.post_id === 'string' || typeof body.post_id === 'number' ? String(body.post_id) : null,
        })
      }
    } catch {
      /* beacon не должен отвечать ошибкой */
    }
    res.status(204).end()
  })

  router.get('/config', (_req, res) => {
    res.json({
      bot_nickname: config.botNickname,
      telegram_bot_username: 'commentvmax_bot',
      mini_app_url: config.miniAppUrl ?? null,
      /** Bump when join UI changes — helps verify deploy (grep join-heading in /miniapp/index.html). */
      miniapp_join_ui: 'admin-invite-v2',
    })
  })

  router.get('/channel-info', async (req, res) => {
    if (isTelegramMiniappPlatform(req)) {
      const chatId = parseTelegramChatIdQuery(req.query.chat_id)
      if (!chatId) {
        res.status(400).json({ error: 'missing or invalid chat_id' })
        return
      }
      const cached = telegramChannelRegistry.getChannel(chatId)
      res.json({ title: cached?.title ?? null })
      return
    }
    const chatId = parseNonZeroInt(req.query.chat_id)
    if (chatId === null) {
      res.status(400).json({ error: 'missing or invalid chat_id' })
      return
    }
    const cached = channelRegistry.getChannel(chatId)
    if (cached?.title) {
      res.json({ title: cached.title })
      return
    }
    try {
      const chat = await deps.bot.api.getChat(chatId)
      res.json({ title: chat.title ?? null })
    } catch (err: unknown) {
      logger.warn('GET /channel-info: getChat failed', { chatId, err })
      res.json({ title: cached?.title ?? null })
    }
  })

  router.get('/user-status', async (req, res) => {
    const userId = parsePositiveInt(req.query.user_id)
    if (!userId) {
      res.status(400).json({ error: 'missing or invalid user_id' })
      return
    }
    const chatId = parseNonZeroInt(req.query.chat_id)
    const isTelegram = isTelegramMiniappPlatform(req)
    const gateUserIds = collectGateUserIds(userId, isTelegram)
    const hasPriorActivity = userHasPriorMiniappActivity(gateUserIds, chatId)

    let isSubscriber = false
    let isAdmin = false

    if (isTelegram) {
      const pairing = profilePairingForPlatformUser('telegram', userId)
      isSubscriber =
        telegramBotUserStore.hasStarted(userId) ||
        subscriberStore.hasSubscriber(userId) ||
        (pairing.max_user_id != null && subscriberStore.hasSubscriber(pairing.max_user_id)) ||
        hasPriorActivity

      if (chatId !== null) {
        const maxChatId = Math.abs(chatId)
        if (
          verifyTelegramMiniappAuth({
            telegramUserId: userId,
            maxChatId,
            tgUidRaw: parseNonEmptyString(req.query.tg_uid),
            tgExpRaw: parseNonEmptyString(req.query.tg_exp),
            tgSigRaw: parseNonEmptyString(req.query.tg_sig),
          })
        ) {
          isAdmin = true
        } else {
          try {
            isAdmin = await canManageMaxCommentViaTelegram(deps.bot, userId, maxChatId)
          } catch {
            isAdmin = false
          }
          if (!isAdmin) {
            for (const gateUserId of gateUserIds) {
              if (await isUserAdminOfChannel(deps.bot, chatId, gateUserId)) {
                isAdmin = true
                break
              }
            }
          }
        }
        // ?admin=1 alone does NOT grant admin — only HMAC or live membership checks above.
      } else {
        for (const gateUserId of gateUserIds) {
          const adminChannels = await listChannelChatIdsWhereUserIsAdminCached(deps.bot, gateUserId)
          if (adminChannels.length > 0) {
            isAdmin = true
            break
          }
        }
      }
    } else {
      isSubscriber = subscriberStore.hasSubscriber(userId) || hasPriorActivity
      if (chatId !== null) {
        isAdmin = await isUserAdminOfChannel(deps.bot, chatId, userId)
      } else {
        const adminChannels = await listChannelChatIdsWhereUserIsAdminCached(deps.bot, userId)
        isAdmin = adminChannels.length > 0
      }
    }

    if (isAdmin) {
      isSubscriber = true
    }

    const showSubscribeBanner = !isSubscriber && !isAdmin
    const accessIds = new Set<number>(expandCommentAccessUserIds(userId, isTelegram))
    const verifiedAccessId = resolveVerifiedMiniappUserId(req)
    if (verifiedAccessId) {
      for (const id of expandCommentAccessUserIds(verifiedAccessId, isTelegram)) {
        accessIds.add(id)
      }
    }
    const commentsAvailable = !isCommentPageDeniedForUsers([...accessIds], isAdmin)
    res.json({
      started: isSubscriber,
      is_admin: isAdmin,
      show_subscribe_banner: showSubscribeBanner,
      comments_available: commentsAvailable,
      bot_nickname: isTelegram ? 'commentvmax_bot' : config.BOT_NICKNAME,
      telegram_bot_username: isTelegram ? 'commentvmax_bot' : null,
    })
  })

  async function isMiniappChannelAdmin(
    req: express.Request,
    userId: number,
    chatId: number,
  ): Promise<boolean> {
    if (!isTelegramMiniappPlatform(req)) {
      return isUserAdminOfChannel(deps.bot, chatId, userId)
    }
    const maxChatId = Math.abs(chatId)
    if (
      verifyTelegramMiniappAuth({
        telegramUserId: userId,
        maxChatId,
        tgUidRaw:
          parseHeaderString(req.headers['x-miniapp-tg-uid']) ?? parseNonEmptyString(req.query.tg_uid),
        tgExpRaw:
          parseHeaderString(req.headers['x-miniapp-tg-exp']) ?? parseNonEmptyString(req.query.tg_exp),
        tgSigRaw:
          parseHeaderString(req.headers['x-miniapp-tg-sig']) ?? parseNonEmptyString(req.query.tg_sig),
      })
    ) {
      return true
    }
    try {
      if (await canManageMaxCommentViaTelegram(deps.bot, userId, maxChatId)) {
        return true
      }
    } catch {
      // fall through to membership checks
    }
    for (const gateUserId of collectGateUserIds(userId, true)) {
      if (await isUserAdminOfChannel(deps.bot, chatId, gateUserId)) {
        return true
      }
    }
    return false
  }

  /** Admin-only client card: profile, phone (if the client shared it), subscription date, reservations. */
  router.get('/client-card', async (req, res) => {
    const claimedActorId = parsePositiveInt(req.query.user_id)
    const clientId = parsePositiveInt(req.query.client_id)
    const chatIdRaw = parseNonZeroInt(req.query.chat_id)
    if (!claimedActorId || !clientId || !chatIdRaw) {
      res.status(400).json({ error: 'missing or invalid user_id, client_id or chat_id' })
      return
    }
    const actorId = gateMiniappActor(req, res, {
      route: 'GET /client-card',
      claimedUserId: claimedActorId,
      chatId: chatIdRaw,
    })
    if (actorId === null) {
      return
    }
    const chatId = resolveCanonicalChannelChatId(chatIdRaw) ?? chatIdRaw
    try {
      if (!(await isMiniappChannelAdmin(req, actorId, chatId))) {
        res.status(403).json({ error: 'Доступ запрещён' })
        return
      }

      const activity = buildClientCardActivity(chatId, clientId)
      let member: ChatMember | null = null
      try {
        const { members } = await deps.bot.api.getChatMembers(chatId, { user_ids: [clientId] })
        member = members.find((m) => m.user_id === clientId) ?? null
      } catch (err: unknown) {
        logger.debug('GET /client-card: getChatMembers failed', { chatId, clientId, err })
      }
      const snapshot =
        member === null
          ? (channelSubscriberSnapshotStore
              .listMembersForUser(clientId)
              .find((m) => Math.abs(m.channel_chat_id) === Math.abs(chatId)) ?? null)
          : null

      if (member === null && snapshot === null && activity.comments_count === 0) {
        res.status(404).json({ error: 'client not found' })
        return
      }

      const contact = clientContactStore.get(clientId)
      const joinTime = member?.join_time ?? snapshot?.join_time ?? null
      const lastActivityTime = member?.last_activity_time ?? snapshot?.last_activity_time ?? null
      const name =
        member?.name?.trim() ||
        snapshot?.name?.trim() ||
        activity.last_username ||
        contact?.full_name ||
        null
      const avatar =
        extractMemberAvatarUrl(member ?? undefined) ?? snapshot?.avatar_url ?? activity.last_avatar_url

      res.setHeader('Cache-Control', 'private, no-store')
      res.json({
        user_id: clientId,
        name,
        username: member?.username ?? snapshot?.username ?? null,
        avatar_url: avatar ?? null,
        phone: contact?.phone ?? null,
        source: activity.source ?? 'max',
        is_admin: Boolean(member?.is_admin ?? snapshot?.is_admin),
        is_owner: Boolean(member?.is_owner ?? snapshot?.is_owner),
        subscribed_at: epochToIso(joinTime),
        last_activity_at: epochToIso(lastActivityTime) ?? activity.last_comment_at,
        first_seen_at: activity.first_seen_at,
        stats: {
          comments: activity.comments_count,
          posts: activity.posts_count,
          bookings: activity.bookings_count,
        },
        posts: activity.posts,
      })
    } catch (err: unknown) {
      logger.error('GET /api/client-card failed', { chatId, clientId, err })
      res.status(500).json({ error: 'internal error' })
    }
  })

  router.post('/register-subscriber', registerSubscriberLimiter, (req, res) => {
    const body = req.body
    if (!isRecord(body)) {
      res.status(400).json({ error: 'invalid body' })
      return
    }
    const userId = parsePositiveInt(body.user_id)
    if (!userId) {
      res.status(400).json({ error: 'missing or invalid user_id' })
      return
    }
    const chatId = parseNonZeroInt(body.chat_id)
    const source = parseNonEmptyString(body.source)
    const wasAlreadySubscribed = subscriberStore.hasSubscriber(userId)

    logger.info('register-subscriber called', {
      userId: body.user_id,
      chatId: body.chat_id,
      source: body.source,
      wasAlreadySubscribed,
    })

    if (isTelegramMiniappPlatform(req)) {
      telegramBotUserStore.markStarted({ id: userId })
    }
    subscriberStore.addSubscriber(userId)
    logger.info('subscriber registered', { userId, chatId, source })
    res.json({ ok: true })
  })

  router.get('/stats', async (req, res) => {
    const userId = parsePositiveInt(req.query.user_id)
    if (!userId) {
      res.status(400).json({ error: 'missing or invalid user_id' })
      return
    }
    if (isTelegramMiniappPlatform(req)) {
      try {
        const stats = await getTelegramMiniappStats(userId)
        res.json(stats)
      } catch (err: unknown) {
        logger.error('GET /api/stats (telegram) failed', { err })
        res.status(500).json({ error: 'internal error' })
      }
      return
    }
    try {
      const adminChannelIds = await listChannelChatIdsWhereUserIsAdminCached(deps.bot, userId)
      let posts = 0
      let comments = 0
      for (const chatId of adminChannelIds) {
        posts += postStore.countPostsByChatId(chatId)
        comments += commentStore.countCommentsByChatId(chatId)
      }
      res.json({
        channels: adminChannelIds.length,
        posts,
        comments,
        bot_nickname: config.BOT_NICKNAME,
      })
    } catch (err: unknown) {
      logger.error('GET /api/stats failed', { err })
      res.status(500).json({ error: 'internal error' })
    }
  })

  /** Admin home: today's unanswered bookings from MAX and Telegram comments (VK is not counted). */
  router.get('/pending-bookings', async (req, res) => {
    const claimedUserId = parsePositiveInt(req.query.user_id)
    if (!claimedUserId) {
      res.status(400).json({ error: 'missing or invalid user_id' })
      return
    }
    const userId = gateMiniappActor(req, res, { route: 'GET /pending-bookings', claimedUserId })
    if (userId === null) {
      return
    }
    if (isTelegramMiniappPlatform(req)) {
      try {
        const overview = await buildTelegramHomeOverview(userId, resolveSinceIso(req.query.since))
        res.setHeader('Cache-Control', 'private, no-store')
        res.json({
          supported: true,
          platform: 'telegram',
          total: overview.total,
          by_source: overview.bySource,
          items: attachBookingLinks(overview.bookings).map((b) => ({
            ...b,
            channel_title:
              (b.tg_channel_id ? telegramChannelRegistry.getChannel(b.tg_channel_id)?.title : null) ??
              channelRegistry.getChannel(b.chat_id)?.title ??
              null,
          })),
        })
      } catch (err: unknown) {
        logger.error('GET /api/pending-bookings (telegram) failed', { userId, err })
        res.status(500).json({ error: 'internal error' })
      }
      return
    }
    if (disabledAdminStore.isDisabled(userId)) {
      res.json({ supported: true, total: 0, items: [] })
      return
    }
    try {
      const adminChannelIds = await listChannelChatIdsWhereUserIsAdminCached(deps.bot, userId)
      const all = listPendingBookings(adminChannelIds, resolveSinceIso(req.query.since), {
        cacheTtlMs: PENDING_SNAPSHOT_TTL_MS,
      })
      const items = all.slice(0, 100)
      const bySource = { max: 0, telegram: 0 }
      for (const b of all) {
        bySource[b.source] += 1
      }

      const missingByChat = new Map<number, number[]>()
      for (const b of items) {
        // Аватары MAX-пользователей берём из MAX; id Telegram-авторов в MAX не существуют.
        if (!b.avatar_url && b.source === 'max') {
          const list = missingByChat.get(b.chat_id) ?? []
          list.push(b.user_id)
          missingByChat.set(b.chat_id, list)
        }
      }
      const avatars = new Map<number, string>()
      await Promise.all(
        [...missingByChat.entries()].map(async ([chatId, ids]) => {
          const found = await resolveMemberAvatarUrls(deps.bot, chatId, ids)
          for (const [uid, url] of found) {
            avatars.set(uid, url)
          }
        }),
      )

      res.setHeader('Cache-Control', 'private, no-store')
      res.json({
        supported: true,
        total: all.length,
        by_source: bySource,
        items: attachBookingLinks(items).map((b) => ({
          ...b,
          avatar_url: b.avatar_url ?? avatars.get(b.user_id) ?? null,
          channel_title: channelRegistry.getChannel(b.chat_id)?.title ?? null,
        })),
      })
    } catch (err: unknown) {
      logger.error('GET /api/pending-bookings failed', { userId, err })
      res.status(500).json({ error: 'internal error' })
    }
  })

  router.get('/channels', async (req, res) => {
    const userId = parsePositiveInt(req.query.user_id)
    if (!userId) {
      res.status(400).json({ error: 'missing or invalid user_id' })
      return
    }
    if (isTelegramMiniappPlatform(req)) {
      try {
        const payload = await listTelegramMiniappChannelsForUser(userId)
        const sinceIso = resolveSinceIso(req.query.since)
        const live = req.query.live === '1' || req.query.live === 'true'
        const [overview, metaList] = await Promise.all([
          buildTelegramHomeOverview(userId, sinceIso).catch((err: unknown) => {
            logger.warn('GET /api/channels (telegram): overview failed', { err })
            return null
          }),
          live
            ? Promise.all(payload.channels.map((c) => getTelegramChannelLiveMeta(c.chat_id)))
            : Promise.resolve(null),
        ])
        res.setHeader('Cache-Control', 'private, no-store')
        res.json({
          channels: payload.channels.map((c, i) => ({
            ...c,
            subscribers: metaList?.[i]?.subscribers ?? c.subscribers,
            avatar_url: metaList?.[i]?.avatar_url ?? c.avatar_url,
            ...(overview?.stats.has(c.chat_id) ? { stats: overview.stats.get(c.chat_id) } : {}),
          })),
          bot_nickname: payload.bot_username.replace(/^@/, ''),
          stale: payload.stale === true,
        })
      } catch (err: unknown) {
        logger.error('GET /api/channels (telegram) failed', { err })
        res.status(500).json({ error: 'internal error' })
      }
      return
    }
    try {
      const adminChannelIds = await listChannelChatIdsWhereUserIsAdminCached(deps.bot, userId)
      const live = req.query.live === '1' || req.query.live === 'true'
      const sinceIso = resolveSinceIso(req.query.since)
      const pendingByChat = new Map<number, number>()
      for (const b of listPendingBookings(adminChannelIds, sinceIso, { cacheTtlMs: PENDING_SNAPSHOT_TTL_MS })) {
        const key = Math.abs(b.chat_id)
        pendingByChat.set(key, (pendingByChat.get(key) ?? 0) + 1)
      }
      const statsByChat = channelActivityStatsBatch(adminChannelIds, sinceIso, pendingByChat)
      const channels = await Promise.all(
        adminChannelIds.map(async (chatId) => {
          const reg = channelRegistry.getChannel(chatId)
          let subscribers: number | null = null
          let avatar_url: string | null = null
          if (live) {
            try {
              const chat = await deps.bot.api.getChat(chatId)
              const raw = (chat as { participants_count?: unknown }).participants_count
              if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) {
                subscribers = raw
              }
              const iconRaw = chat.icon?.url
              if (typeof iconRaw === 'string') {
                const trimmed = iconRaw.trim()
                if (trimmed) {
                  avatar_url = trimmed
                }
              }
            } catch {
              subscribers = null
              avatar_url = null
            }
          }
          const pending = stateManager.isChannelPendingAdminRights(chatId)
          const access = await resolveChannelAdminAccess(deps.bot, chatId, userId)
          return {
            chat_id: chatId,
            title: reg?.title ?? null,
            subscribers,
            avatar_url,
            status: pending ? ('pending' as const) : ('active' as const),
            is_owner: access.owner,
            can_manage_admins: access.canManageAdmins,
            stats: statsByChat.get(Math.abs(chatId)),
          }
        }),
      )
      res.json({ channels, bot_nickname: config.BOT_NICKNAME })
    } catch (err: unknown) {
      logger.error('GET /api/channels failed', { err })
      res.status(500).json({ error: 'internal error' })
    }
  })

  router.post('/telegram/channels/register', async (req, res) => {
    if (!isTelegramMiniappPlatform(req)) {
      res.status(400).json({ error: 'telegram miniapp only' })
      return
    }
    const body = req.body
    if (!isRecord(body)) {
      res.status(400).json({ error: 'invalid body' })
      return
    }
    const userId = parsePositiveInt(body.user_id)
    const channelKey = parseNonEmptyString(body.channel)
    if (!userId || !channelKey) {
      res.status(400).json({ error: 'missing user_id or channel' })
      return
    }
    const registerActorId = gateMiniappActor(req, res, {
      route: 'POST /telegram/channels/register',
      claimedUserId: userId,
    })
    if (registerActorId === null) {
      return
    }
    try {
      const channel = await registerTelegramChannelByKeyForMiniappUser(registerActorId, channelKey)
      res.json({ ok: true, channel })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      if (msg === 'channel not found') {
        res.status(404).json({ error: 'channel not found' })
        return
      }
      if (msg === 'forbidden') {
        res.status(403).json({ error: 'forbidden' })
        return
      }
      if (msg === 'not a channel') {
        res.status(400).json({ error: 'not a channel' })
        return
      }
      if (msg === 'telegram not configured') {
        res.status(503).json({ error: 'telegram not configured' })
        return
      }
      logger.error('POST /api/telegram/channels/register failed', { err })
      res.status(500).json({ error: 'internal error' })
    }
  })

  router.get('/channel-admins', async (req, res) => {
    const userId = parsePositiveInt(req.query.user_id)
    if (!userId) {
      res.status(400).json({ error: 'missing or invalid user_id or chat_id' })
      return
    }
    if (isTelegramMiniappPlatform(req)) {
      const chatId = parseTelegramChatIdQuery(req.query.chat_id)
      if (!chatId) {
        res.status(400).json({ error: 'missing or invalid user_id or chat_id' })
        return
      }
      try {
        const payload = await getTelegramChannelAdminsForMiniapp(userId, chatId)
        res.json(payload)
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err)
        if (msg === 'channel not connected') {
          res.status(404).json({ error: 'channel not connected' })
          return
        }
        if (msg === 'forbidden') {
          res.status(403).json({ error: 'Доступ запрещён' })
          return
        }
        logger.error('GET /api/channel-admins (telegram) failed', { err })
        res.status(500).json({ error: 'internal error' })
      }
      return
    }
    const chatIdRaw = parseNonZeroInt(req.query.chat_id)
    if (!chatIdRaw) {
      res.status(400).json({ error: 'missing or invalid user_id or chat_id' })
      return
    }
    const chatId = resolveCanonicalChannelChatId(chatIdRaw)
    if (chatId === null || !channelRegistry.getChannel(chatId)) {
      res.status(404).json({ error: 'channel not connected' })
      return
    }
    try {
      if (!(await isUserChannelAdmin(deps.bot, chatId, userId))) {
        res.status(403).json({ error: 'Доступ запрещён' })
        return
      }
      const access = await resolveChannelAdminAccess(deps.bot, chatId, userId)
      if (!access.canManageAdmins) {
        res.status(403).json({ error: 'Нет прав на управление администраторами канала' })
        return
      }
      const members = await listChannelAdminsForMiniApp(deps.bot, chatId)
      const linkedIds = new Set(channelNotifyLinkStore.getUserIdsForChannel(chatId))
      const admins = members
        .map((m) => {
          const pairing = profilePairingForPlatformUser('max', m.user_id)
          return {
            user_id: m.user_id,
            name: m.name,
            initials: adminDisplayInitials(m.name),
            linked: linkedIds.has(m.user_id),
            paired: pairing.paired,
            max_user_id: pairing.max_user_id,
            tg_user_id: pairing.tg_user_id,
            peer_platform:
              pairing.tg_user_id != null
                ? ('telegram' as const)
                : pairing.paired
                  ? ('telegram' as const)
                  : null,
          }
        })
        .filter((a) => !disabledAdminStore.isDisabled(a.user_id))
      const listedIds = new Set(admins.map((a) => a.user_id))
      for (const linkedUserId of linkedIds) {
        if (listedIds.has(linkedUserId)) {
          continue
        }
        try {
          const { members: linkedMembers } = await deps.bot.api.getChatMembers(chatId, {
            user_ids: [linkedUserId],
          })
          const m = linkedMembers[0]
          if (m && isChannelAdminOrOwnerMember(m)) {
            if (disabledAdminStore.isDisabled(m.user_id)) {
              continue
            }
            const pairing = profilePairingForPlatformUser('max', m.user_id)
            admins.push({
              user_id: m.user_id,
              name: m.name,
              initials: adminDisplayInitials(m.name),
              linked: true,
              paired: pairing.paired,
              max_user_id: pairing.max_user_id,
              tg_user_id: pairing.tg_user_id,
              peer_platform:
                pairing.tg_user_id != null
                  ? ('telegram' as const)
                  : pairing.paired
                    ? ('telegram' as const)
                    : null,
            })
            listedIds.add(m.user_id)
          }
        } catch (err: unknown) {
          logger.warn('GET /api/channel-admins: could not resolve linked admin', {
            chatId,
            linkedUserId,
            err,
          })
        }
      }
      const maxAdminIds = new Set(admins.map((a) => a.user_id))
      await integrationsStore.load()
      const tgToken = (integrationsStore.getTelegramIntegration()?.token?.trim() || getTelegramToken()).trim()
      const supplemental = await listSupplementalTelegramAdminsForMaxChannel(chatId, maxAdminIds, tgToken)
      for (const row of supplemental.admins) {
        if (disabledAdminStore.isDisabled(row.user_id)) {
          continue
        }
        admins.push(row)
      }
      admins.sort((a, b) => a.name.localeCompare(b.name, 'ru'))
      logger.info('GET /api/channel-admins', {
        chatId,
        chatIdRaw,
        requestUserId: userId,
        linkedUserIds: [...linkedIds],
        adminUserIds: admins.map((a) => a.user_id),
        tgOnlyCount: supplemental.admins.length,
      })
      const invite_url = buildBotJoinUrl(chatId)
      const invite_url_telegram = buildTelegramNotifyInviteUrlForMaxChannel(chatId)
      res.json({
        admins,
        can_remove: access.owner,
        invite_url,
        ...(invite_url_telegram ? { invite_url_telegram } : {}),
      })
    } catch (err: unknown) {
      logger.error('GET /api/channel-admins failed', { err })
      res.status(500).json({ error: 'internal error' })
    }
  })

  router.post('/channel-admins/disable', async (req, res) => {
    const input = parseDisableChannelAdminBody(req.body)
    if (!input) {
      res.status(400).json({ error: 'missing or invalid fields' })
      return
    }
    const gatedActorId = gateMiniappActor(req, res, {
      route: 'POST /channel-admins/disable',
      claimedUserId: input.actorUserId,
      chatId: isTelegramMiniappPlatform(req) ? null : input.chatId,
    })
    if (gatedActorId === null) {
      return
    }
    input.actorUserId = gatedActorId
    if (isTelegramMiniappPlatform(req)) {
      const body = req.body
      if (!isRecord(body)) {
        res.status(400).json({ error: 'missing or invalid fields' })
        return
      }
      const actorUserId = input.actorUserId
      const targetUserId = parsePositiveInt(body.target_user_id)
      const chatId = parseTelegramChatIdQuery(body.chat_id)
      if (!actorUserId || !targetUserId || !chatId) {
        res.status(400).json({ error: 'missing or invalid fields' })
        return
      }
      if (!telegramChannelRegistry.getChannel(chatId)) {
        res.status(404).json({ error: 'channel not connected' })
        return
      }
      try {
        const token = getTelegramToken()
        const admins = await listTelegramChatAdministrators(token, chatId)
        const isActorAdmin = admins.some((a) => a.userId === actorUserId)
        if (!isActorAdmin) {
          res.status(403).json({ error: 'Доступ запрещён' })
          return
        }
        telegramChannelNotifyLinkStore.removeUserFromChannel(targetUserId, chatId)
        res.json({ ok: true })
      } catch (err: unknown) {
        logger.error('POST /api/channel-admins/disable (telegram) failed', {
          err,
          actorUserId,
          targetUserId,
          chatId,
        })
        res.status(500).json({ error: 'internal error' })
      }
      return
    }
    const chatId = resolveCanonicalChannelChatId(input.chatId)
    if (chatId === null || !channelRegistry.getChannel(chatId)) {
      res.status(404).json({ error: 'channel not connected' })
      return
    }
    if (input.targetUserId === config.ownerUserId) {
      res.status(400).json({ error: 'owner cannot be disabled' })
      return
    }
    try {
      if (!(await isUserChannelAdmin(deps.bot, chatId, input.actorUserId))) {
        res.status(403).json({ error: 'Доступ запрещён' })
        return
      }
      const actorAccess = await resolveChannelAdminAccess(deps.bot, chatId, input.actorUserId)
      if (!actorAccess.owner) {
        res.status(403).json({ error: 'Отключать администраторов может только создатель канала' })
        return
      }
      if (input.targetPlatform === 'telegram') {
        await integrationsStore.load()
        const tgChatId = resolvePrimaryTelegramChannelChatIdForMax(chatId)
        if (!tgChatId) {
          res.status(400).json({ error: 'telegram channel not linked' })
          return
        }
        const tgToken = (integrationsStore.getTelegramIntegration()?.token?.trim() || getTelegramToken()).trim()
        if (!tgToken) {
          res.status(400).json({ error: 'telegram not connected' })
          return
        }
        const tgAdmins = await listTelegramChatAdministrators(tgToken, tgChatId)
        if (!tgAdmins.some((a) => a.userId === input.targetUserId)) {
          res.status(400).json({ error: 'target user is not a telegram channel admin' })
          return
        }
        telegramChannelNotifyLinkStore.removeUserFromChannel(input.targetUserId, tgChatId)
        res.json({ ok: true })
        return
      }
      if (!(await isUserChannelAdmin(deps.bot, chatId, input.targetUserId))) {
        res.status(400).json({ error: 'target user is not a channel admin' })
        return
      }
      disabledAdminStore.disableUser(input.targetUserId)
      fullyRemoveUserFromBot(input.targetUserId)
      res.json({ ok: true })
    } catch (err: unknown) {
      logger.error('POST /api/channel-admins/disable failed', { err, chatId, input })
      res.status(500).json({ error: 'internal error' })
    }
  })

  router.get('/settings', (req, res) => {
    const userId = parsePositiveInt(req.query.user_id)
    if (!userId) {
      res.status(400).json({ error: 'missing or invalid user_id' })
      return
    }
    res.json(userMiniappSettingsStore.getMerged(userId))
  })

  router.post('/settings', (req, res) => {
    const body = req.body
    if (!isRecord(body)) {
      res.status(400).json({ error: 'invalid body' })
      return
    }
    const userId = parsePositiveInt(body.user_id)
    const feature = parseMiniappFeatureKey(body.feature)
    const enabled = parseBoolean(body.enabled)
    if (!userId || !feature || enabled === null) {
      res.status(400).json({ error: 'missing or invalid fields' })
      return
    }
    const actorId = gateMiniappActor(req, res, { route: 'POST /settings', claimedUserId: userId })
    if (actorId === null) {
      return
    }
    const next = userMiniappSettingsStore.setFeature(actorId, feature, enabled)
    res.json(next)
  })

  router.get('/channel-settings', async (req, res) => {
    const chatIdRaw = parseNonZeroInt(req.query.chat_id)
    if (!chatIdRaw) {
      res.status(400).json({ error: 'missing or invalid chat_id' })
      return
    }
    const chatId = resolveCanonicalChannelChatId(chatIdRaw)
    if (chatId === null || !channelRegistry.getChannel(chatId)) {
      res.status(404).json({ error: 'channel not connected' })
      return
    }
    const fields = parseNonEmptyString(req.query.fields)
    const userId = parsePositiveInt(req.query.user_id)
    const managerOnly =
      fields === 'manager_url' || userId === null

    if (managerOnly) {
      res.json({ manager_url: channelSettingsStore.getManagerUrl(chatId) })
      return
    }

    try {
      if (!(await isUserChannelAdmin(deps.bot, chatId, userId))) {
        res.json({ manager_url: channelSettingsStore.getManagerUrl(chatId) })
        return
      }
      res.json(channelSettingsStore.getSettings(chatId))
    } catch (err: unknown) {
      logger.error('GET /api/channel-settings failed', { err, chatId })
      res.status(500).json({ error: 'internal error' })
    }
  })

  router.post('/channel-settings', async (req, res) => {
    const body = req.body
    if (!isRecord(body)) {
      res.status(400).json({ error: 'invalid body' })
      return
    }
    const userId = parsePositiveInt(body.user_id)
    const chatIdRaw = parseNonZeroInt(body.chat_id)
    if (!userId || !chatIdRaw) {
      res.status(400).json({ error: 'missing or invalid user_id or chat_id' })
      return
    }
    const settingsActorId = gateMiniappActor(req, res, {
      route: 'POST /channel-settings',
      claimedUserId: userId,
      chatId: chatIdRaw,
    })
    if (settingsActorId === null) {
      return
    }
    const chatId = resolveCanonicalChannelChatId(chatIdRaw)
    if (chatId === null || !channelRegistry.getChannel(chatId)) {
      res.status(404).json({ error: 'channel not connected' })
      return
    }
    if (!('manager_url' in body)) {
      res.status(400).json({ error: 'missing manager_url' })
      return
    }
    const managerUrl = parseManagerUrlInput(body.manager_url)
    if (managerUrl === 'invalid') {
      res.status(400).json({ error: 'invalid manager_url' })
      return
    }
    try {
      if (!(await isUserChannelAdmin(deps.bot, chatId, settingsActorId))) {
        res.status(403).json({ error: 'Доступ запрещён' })
        return
      }
      const next = channelSettingsStore.setManagerUrl(chatId, managerUrl)
      res.json(next)
    } catch (err: unknown) {
      logger.error('POST /api/channel-settings failed', { err, chatId, userId })
      res.status(500).json({ error: 'internal error' })
    }
  })

  async function resolveChannelInviteAccess(
    userId: number,
    joinChannelIdRaw: string | null,
  ): Promise<
    | { ok: true; channelChatId: number; title: string | null }
    | { ok: false; status: 400 | 403 | 404; error: string }
  > {
    if (!joinChannelIdRaw) {
      return { ok: false, status: 400, error: 'missing or invalid join_channel_id' }
    }
    const channelChatId = resolveChannelChatIdFromInviteParam(joinChannelIdRaw)
    if (channelChatId === null) {
      return { ok: false, status: 400, error: 'missing or invalid join_channel_id' }
    }
    const reg = channelRegistry.getChannel(channelChatId)
    if (!reg) {
      return { ok: false, status: 404, error: 'channel is not connected to this bot' }
    }
    return { ok: true, channelChatId, title: reg.title }
  }

  router.get('/channel-invite', async (req, res) => {
    const userId = parsePositiveInt(req.query.user_id)
    const joinChannelIdRaw = parseNonEmptyString(req.query.join_channel_id)
    if (!userId || !joinChannelIdRaw) {
      res.status(400).json({ error: 'missing user_id or join_channel_id' })
      return
    }
    if (isTelegramMiniappPlatform(req)) {
      try {
        const access = await resolveTelegramChannelInviteAccess(userId, joinChannelIdRaw)
        if (!access.ok) {
          res.status(access.status).json({ error: access.error })
          return
        }
        res.json({
          ok: true,
          channel_title: access.title,
          already_linked: telegramChannelNotifyLinkStore.isLinked(userId, access.channelChatId),
        })
      } catch (err: unknown) {
        logger.error('GET /api/channel-invite (telegram) failed', { err })
        res.status(500).json({ error: 'internal error' })
      }
      return
    }
    try {
      const access = await resolveChannelInviteAccess(userId, joinChannelIdRaw)
      if (!access.ok) {
        res.status(access.status).json({ error: access.error })
        return
      }
      res.json({
        ok: true,
        channel_title: access.title,
        already_linked: channelNotifyLinkStore.isLinked(userId, access.channelChatId),
      })
    } catch (err: unknown) {
      logger.error('GET /api/channel-invite failed', { err })
      res.status(500).json({ error: 'internal error' })
    }
  })

  router.post('/channel-invite', async (req, res) => {
    const body = req.body
    if (!isRecord(body)) {
      res.status(400).json({ error: 'invalid body' })
      return
    }
    const userId = parsePositiveInt(body.user_id)
    const joinChannelIdRaw = parseNonEmptyString(body.join_channel_id)
    if (!userId || !joinChannelIdRaw) {
      res.status(400).json({ error: 'missing user_id or join_channel_id' })
      return
    }
    // Привязка канала к пользователю — мутация: гейтим актора как остальные
    // мутирующие маршруты (раньше можно было звать от имени любого user_id).
    if (gateMiniappActor(req, res, { route: 'POST /channel-invite', claimedUserId: userId }) === null) {
      return
    }
    if (isTelegramMiniappPlatform(req)) {
      try {
        const result = await registerTelegramChannelNotifyLink(userId, joinChannelIdRaw)
        res.json({
          ok: true,
          channel_title: result.channel_title,
          already_linked: result.already_linked,
        })
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err)
        if (msg.includes('not connected')) {
          res.status(404).json({ error: 'channel is not connected to this bot' })
          return
        }
        logger.error('POST /api/channel-invite (telegram) failed', { err })
        res.status(500).json({ error: 'internal error' })
      }
      return
    }
    try {
      const access = await resolveChannelInviteAccess(userId, joinChannelIdRaw)
      if (!access.ok) {
        res.status(access.status).json({ error: access.error })
        return
      }
      const wasLinked = channelNotifyLinkStore.isLinked(userId, access.channelChatId)
      channelNotifyLinkStore.register(userId, access.channelChatId)
      subscriberStore.addSubscriber(userId)
      await channelNotifyLinkStore.forcePersist()
      res.json({
        ok: true,
        channel_title: access.title,
        already_linked: wasLinked,
      })
    } catch (err: unknown) {
      logger.error('POST /api/channel-invite failed', { err })
      res.status(500).json({ error: 'internal error' })
    }
  })

  function parseOwnerAccountFromBody(
    body: Record<string, unknown>,
    platform: 'max' | 'telegram',
    userId: number,
  ) {
    return {
      platform,
      platformUserId: userId,
      username: parseOptionalString(body.username) || null,
      firstName: parseOptionalString(body.first_name) || null,
      lastName: parseOptionalString(body.last_name) || null,
      photoUrl: normalizePhotoUrl(body.photo_url),
    }
  }

  function mapChannelLinkError(err: unknown): { status: number; error: string } {
    const msg = err instanceof Error ? err.message : String(err)
    if (msg === 'forbidden') {
      return { status: 403, error: 'Доступ запрещён' }
    }
    if (msg === 'invalid code' || msg === 'code not available' || msg === 'code expired') {
      return { status: 404, error: 'Код не найден или истёк' }
    }
    if (msg === 'not awaiting confirm') {
      return { status: 409, error: 'Связка уже подтверждена или код недоступен' }
    }
    if (msg === 'max channel already linked' || msg === 'pair already linked') {
      return { status: 409, error: 'Эта связка уже существует' }
    }
    if (msg === 'max channel not connected' || msg === 'telegram channel not connected') {
      return { status: 404, error: 'Канал не подключён к боту' }
    }
    if (msg === 'max channel pending admin rights' || msg === 'telegram bot is not admin') {
      return { status: 400, error: 'Боту нужны права администратора в канале' }
    }
    if (msg === 'invalid tg channel') {
      return { status: 400, error: 'Некорректный Telegram-канал' }
    }
    if (msg === 'chain not found' || msg === 'chain has no telegram channel id') {
      return { status: 404, error: 'Связка не найдена' }
    }
    return { status: 500, error: 'internal error' }
  }

  router.post('/owner-profile/sync', async (req, res) => {
    const body = req.body
    if (!isRecord(body)) {
      res.status(400).json({ error: 'invalid body' })
      return
    }
    const userId = parsePositiveInt(body.user_id)
    if (!userId) {
      res.status(400).json({ error: 'missing or invalid user_id' })
      return
    }
    const platform = isTelegramMiniappPlatform(req) ? 'telegram' : 'max'
    try {
      const result = await syncOwnerProfileFromMiniapp(
        platform,
        parseOwnerAccountFromBody(body, platform, userId),
      )
      res.json({ ok: true, ...result, accounts: getOwnerProfileBundle(result.profile_id).accounts })
    } catch (err: unknown) {
      logger.error('POST /api/owner-profile/sync failed', { err })
      res.status(500).json({ error: 'internal error' })
    }
  })

  function mapAccountPairingError(err: unknown): { status: number; error: string } {
    const msg = err instanceof Error ? err.message : String(err)
    if (msg === 'telegram already linked' || msg === 'max already linked') {
      return { status: 409, error: 'Аккаунт уже привязан' }
    }
    if (msg === 'invalid initiator platform') {
      return { status: 400, error: 'Неверная платформа' }
    }
    return { status: 500, error: 'internal error' }
  }

  router.get('/account-pairing/status', async (req, res) => {
    const userId = parsePositiveInt(req.query.user_id)
    if (!userId) {
      res.status(400).json({ error: 'missing or invalid user_id' })
      return
    }
    const platform = isTelegramMiniappPlatform(req) ? 'telegram' : 'max'
    res.json(getAccountPairingStatus(platform, userId))
  })

  router.post('/account-pairing/invite-telegram', async (req, res) => {
    if (isTelegramMiniappPlatform(req)) {
      res.status(400).json({ error: 'only from MAX miniapp' })
      return
    }
    const body = req.body
    if (!isRecord(body)) {
      res.status(400).json({ error: 'invalid body' })
      return
    }
    const userId = parsePositiveInt(body.user_id)
    if (!userId) {
      res.status(400).json({ error: 'missing or invalid user_id' })
      return
    }
    try {
      const invite = createTelegramPairingInvite(parseOwnerAccountFromBody(body, 'max', userId))
      res.json({ ok: true, ...invite })
    } catch (err: unknown) {
      const mapped = mapAccountPairingError(err)
      if (mapped.status >= 500) {
        logger.error('POST /api/account-pairing/invite-telegram failed', { err })
      }
      res.status(mapped.status).json({ error: mapped.error })
    }
  })

  router.post('/account-pairing/invite-max', async (req, res) => {
    if (!isTelegramMiniappPlatform(req)) {
      res.status(400).json({ error: 'only from Telegram miniapp' })
      return
    }
    const body = req.body
    if (!isRecord(body)) {
      res.status(400).json({ error: 'invalid body' })
      return
    }
    const userId = parsePositiveInt(body.user_id)
    if (!userId) {
      res.status(400).json({ error: 'missing or invalid user_id' })
      return
    }
    try {
      const invite = createMaxPairingInvite(parseOwnerAccountFromBody(body, 'telegram', userId))
      res.json({ ok: true, ...invite })
    } catch (err: unknown) {
      const mapped = mapAccountPairingError(err)
      if (mapped.status >= 500) {
        logger.error('POST /api/account-pairing/invite-max failed', { err })
      }
      res.status(mapped.status).json({ error: mapped.error })
    }
  })

  router.get('/owner-profile', async (req, res) => {
    const userId = parsePositiveInt(req.query.user_id)
    if (!userId) {
      res.status(400).json({ error: 'missing or invalid user_id' })
      return
    }
    const platform = isTelegramMiniappPlatform(req) ? 'telegram' : 'max'
    const profileId = ownerProfileStore.getProfileId(platform, userId)
    if (!profileId) {
      res.json({ profile_id: null, accounts: [] })
      return
    }
    res.json(getOwnerProfileBundle(profileId))
  })

  router.post('/channel-links/sync-admin-team', async (req, res) => {
    const body = req.body
    if (!isRecord(body)) {
      res.status(400).json({ error: 'invalid body' })
      return
    }
    let userId = parsePositiveInt(body.user_id)
    if (!userId) {
      res.status(400).json({ error: 'missing or invalid user_id' })
      return
    }
    const syncActorId = gateMiniappActor(req, res, {
      route: 'POST /channel-links/sync-admin-team',
      claimedUserId: userId,
    })
    if (syncActorId === null) {
      return
    }
    userId = syncActorId
    const linkId = parseNonEmptyString(body.link_id)
    try {
      await integrationsStore.load()
      const integ = integrationsStore.getTelegramIntegration()
      const tgToken = (integ?.token?.trim() || getTelegramToken()).trim()
      if (!tgToken) {
        res.status(400).json({ error: 'telegram not connected' })
        return
      }
      await ensureAdminPanelStateLoaded()
      const isTg = isTelegramMiniappPlatform(req)
      let linkIds: string[] = []
      if (linkId) {
        linkIds = [linkId]
      } else if (isTg) {
        const links = await listChannelLinksForTelegramUser(tgToken, userId)
        linkIds = links.map((l) => l.id)
      } else {
        const links = await listChannelLinksForMaxUser(deps.bot, userId)
        linkIds = links.map((l) => l.id)
      }
      const chains = (await listTgChains()).filter((c) => linkIds.includes(c.id))
      if (chains.length === 0) {
        res.status(404).json({ error: 'Нет связок для синхронизации' })
        return
      }
      const results = await syncAllChannelLinkAdminTeamsForUser(deps.bot, tgToken, {
        chains,
        actorMaxUserId: isTg ? undefined : userId,
        actorTgUserId: isTg ? userId : undefined,
      })
      if (results.length === 0 && linkId) {
        const single = await syncChannelLinkAdminTeam(deps.bot, tgToken, {
          chainId: linkId,
          actorMaxUserId: isTg ? undefined : userId,
          actorTgUserId: isTg ? userId : undefined,
        })
        res.json({ ok: true, results: [single] })
        return
      }
      res.json({ ok: true, results })
    } catch (err: unknown) {
      const mapped = mapChannelLinkError(err)
      if (mapped.status >= 500) {
        logger.error('POST /api/channel-links/sync-admin-team failed', { err })
      }
      res.status(mapped.status).json({ error: mapped.error })
    }
  })

  router.get('/channel-links', async (req, res) => {
    const userId = parsePositiveInt(req.query.user_id)
    if (!userId) {
      res.status(400).json({ error: 'missing or invalid user_id' })
      return
    }
    try {
      if (isTelegramMiniappPlatform(req)) {
        await integrationsStore.load()
        const integ = integrationsStore.getTelegramIntegration()
        const token = (integ?.token?.trim() || getTelegramToken()).trim()
        if (!token) {
          res.json({ links: [] })
          return
        }
        const links = await listChannelLinksForTelegramUser(token, userId)
        res.json({ links })
        return
      }
      const links = await listChannelLinksForMaxUser(deps.bot, userId)
      res.json({ links })
    } catch (err: unknown) {
      logger.error('GET /api/channel-links failed', { err })
      res.status(500).json({ error: 'internal error' })
    }
  })

  router.post('/channel-link-drafts', async (req, res) => {
    if (isTelegramMiniappPlatform(req)) {
      res.status(400).json({ error: 'create draft from MAX miniapp only' })
      return
    }
    const body = req.body
    if (!isRecord(body)) {
      res.status(400).json({ error: 'invalid body' })
      return
    }
    let userId = parsePositiveInt(body.user_id)
    const maxChatId = parseNonZeroInt(body.max_chat_id)
    if (!userId || maxChatId === null) {
      res.status(400).json({ error: 'missing user_id or max_chat_id' })
      return
    }
    const draftActorId = gateMiniappActor(req, res, {
      route: 'POST /channel-link-drafts',
      claimedUserId: userId,
      chatId: maxChatId,
    })
    if (draftActorId === null) {
      return
    }
    userId = draftActorId
    try {
      const payload = await createChannelLinkDraft(deps.bot, {
        maxUserId: userId,
        maxChatId,
        account: parseOwnerAccountFromBody(body, 'max', userId),
      })
      res.json({ ok: true, ...payload })
    } catch (err: unknown) {
      const mapped = mapChannelLinkError(err)
      if (mapped.status >= 500) {
        logger.error('POST /api/channel-link-drafts failed', { err })
      }
      res.status(mapped.status).json({ error: mapped.error })
    }
  })

  router.get('/channel-link-drafts/:code', async (req, res) => {
    const code = parseNonEmptyString(req.params.code)
    if (!code) {
      res.status(400).json({ error: 'invalid code' })
      return
    }
    const preview = getChannelLinkDraftPreview(code)
    if (!preview) {
      res.status(404).json({ error: 'Код не найден' })
      return
    }
    res.json(preview)
  })

  router.post('/channel-link-drafts/:code/confirm', async (req, res) => {
    if (!isTelegramMiniappPlatform(req)) {
      res.status(400).json({ error: 'confirm from Telegram miniapp only' })
      return
    }
    const code = parseNonEmptyString(req.params.code)
    const body = req.body
    if (!code || !isRecord(body)) {
      res.status(400).json({ error: 'invalid code or body' })
      return
    }
    let userId = parsePositiveInt(body.user_id)
    const tgChannelId = parseTelegramChatIdQuery(body.tg_channel_id)
    if (!userId || !tgChannelId) {
      res.status(400).json({ error: 'missing user_id or tg_channel_id' })
      return
    }
    const confirmActorId = gateMiniappActor(req, res, {
      route: 'POST /channel-link-drafts/:code/confirm',
      claimedUserId: userId,
    })
    if (confirmActorId === null) {
      return
    }
    userId = confirmActorId
    await integrationsStore.load()
    const integ = integrationsStore.getTelegramIntegration()
    const token = (integ?.token?.trim() || getTelegramToken()).trim()
    if (!token) {
      res.status(503).json({ error: 'telegram bot not configured' })
      return
    }
    try {
      const forwardPosts = parseBoolean(body.forward_posts)
      const addCommentsButton = parseBoolean(body.add_comments_button)
      const result = await confirmChannelLinkDraft(
        token,
        {
          code,
          tgUserId: userId,
          tgChannelId,
          account: parseOwnerAccountFromBody(body, 'telegram', userId),
          forwardPosts: forwardPosts === null ? true : forwardPosts,
          addCommentsButton: addCommentsButton === null ? true : addCommentsButton,
        },
        { maxBot: deps.bot },
      )
      res.json({
        ok: true,
        status: result.status,
        profile_id: result.profile_id,
        max_title: result.max_title,
        tg_title: result.tg_title,
        message:
          'Код принят. Инициатору в MAX отправлено сообщение — нужно нажать «Подтвердить связку» в боте.',
      })
    } catch (err: unknown) {
      const mapped = mapChannelLinkError(err)
      if (mapped.status >= 500) {
        logger.error('POST /api/channel-link-drafts/confirm failed', { err })
      }
      res.status(mapped.status).json({ error: mapped.error })
    }
  })

  interface MiniappPostLookup {
    postId: string
    chatIdRaw: number | null
    messageMid: string | null
    startParamUsed: string | null
  }

  function buildMiniappPostLookup(
    pathPostId: string,
    chatIdRaw: number | null,
    messageMid: string | null,
    startParamRaw: string | null,
  ): MiniappPostLookup {
    let postId = pathPostId.trim()
    let chatId = chatIdRaw
    let mid = messageMid
    let startParamUsed: string | null = null

    const startCandidates = [
      startParamRaw,
      pathPostId.trim().toLowerCase().startsWith('pid_') ? pathPostId.trim() : null,
    ].filter((v): v is string => typeof v === 'string' && v.trim() !== '')

    for (const raw of startCandidates) {
      const parsed = parseStartappPayload(raw)
      if (!parsed?.post_id) {
        continue
      }
      startParamUsed = raw.trim()
      postId = parsed.post_id
      if (parsed.chat_id !== undefined) {
        chatId = parsed.chat_id
      }
      if (parsed.message_mid) {
        mid = parsed.message_mid
      }
    }

    return { postId, chatIdRaw: chatId, messageMid: mid, startParamUsed }
  }

  function resolvePostForMiniApp(postId: string, chatIdRaw: number | null, messageMid: string | null) {
    const id = postId.trim()
    const mid = messageMid?.trim() ?? ''
    if (chatIdRaw !== null && mid !== '') {
      const byChannelMessage = postStore.findPostByChannelMessage(chatIdRaw, mid)
      if (byChannelMessage) {
        if (id !== '' && byChannelMessage.post_id !== id) {
          logger.warn('GET /post: post_id в ссылке не совпадает с message_mid — берём пост по mid', {
            requestedPostId: id,
            postId: byChannelMessage.post_id,
            chatId: chatIdRaw,
            messageMid: mid,
          })
          rememberPostIdAlias(id, byChannelMessage)
        }
        return byChannelMessage
      }
    }
    if (mid !== '') {
      const byMessageMid = postStore.findByMessageMid(mid)
      if (byMessageMid) {
        if (id !== '' && byMessageMid.post_id !== id) {
          logger.warn('GET /post: post_id в ссылке не совпадает с глобальным поиском по message_mid', {
            requestedPostId: id,
            postId: byMessageMid.post_id,
            chatId: chatIdRaw,
            messageMid: mid,
          })
          rememberPostIdAlias(id, byMessageMid)
        }
        return byMessageMid
      }
    }
    if (!id) {
      return null
    }
    return postStore.findPost(id, chatIdRaw ?? undefined, { logNotFound: false })
  }

  async function resolvePostForMiniAppOpen(
    pathPostId: string,
    chatIdRaw: number | null,
    messageMid: string | null,
    startParamRaw: string | null = null,
    options?: { allowFeedScan?: boolean },
  ): Promise<Post | null> {
    const lookup = buildMiniappPostLookup(pathPostId, chatIdRaw, messageMid, startParamRaw)
    if (lookup.startParamUsed) {
      logger.info('miniapp: resolved lookup from start_param', {
        pathPostId,
        startParam: lookup.startParamUsed,
        postId: lookup.postId,
        chatId: lookup.chatIdRaw,
        messageMid: lookup.messageMid,
      })
    }
    return resolveMiniappPostOpen(deps.bot, lookup, resolvePostForMiniApp, options)
  }

  router.get('/post/:postId', async (req, res) => {
    const chatIdRaw = parseNonZeroInt(req.query.chat_id)
    const messageMid = parseNonEmptyString(req.query.message_mid)
    const startParamHeader = parseNonEmptyString(req.headers['x-miniapp-start-param'])
    const requestUserId =
      parseNonEmptyString(req.headers['x-miniapp-user-id']) ?? parseNonEmptyString(req.query.user_id)
    logger.info('miniapp: opened', {
      startParam: startParamHeader,
      userId: requestUserId,
      chatId: chatIdRaw,
    })
    const ARCHIVE_TTL_DAYS = Number(process.env.COMMENT_TTL_DAYS ?? 21)
    const archiveCutoff = new Date(
      Date.now() - ARCHIVE_TTL_DAYS * 24 * 60 * 60 * 1000,
    ).toISOString()

    if (isRequestCommentPageDenied(req, chatIdRaw)) {
      res.status(200).json({
        ok: false,
        is_archived: false,
        error: 'post_not_found',
        archived_reason: 'deleted',
        retryable: false,
        ttl_days: ARCHIVE_TTL_DAYS,
      })
      return
    }

    const post = await resolvePostForMiniAppOpen(
      req.params.postId,
      chatIdRaw,
      messageMid,
      startParamHeader,
    )
    if (!post) {
      res.status(200).json({
        ok: false,
        is_archived: false,
        error: 'post_not_found',
        archived_reason: 'deleted',
        retryable: true,
        ttl_days: ARCHIVE_TTL_DAYS,
      })
      return
    }

    const isArchived = post.timestamp < archiveCutoff
    const channelBranding = await resolveChannelBrandingCached(deps.bot, post.chat_id)
    const channel_post_url = post.channel_post_url?.trim() || null
    const commentsClosed = isPostCommentsClosedInMax(post)
    // После истечения TTL брони вернём обычную кнопку «Комментарии» на посте в MAX.
    if (
      !commentsClosed &&
      (post.comments_booked_by === 'telegram' || post.comments_booked_by === 'vk')
    ) {
      void postStore.updateButtonCaption(deps.bot, post).catch((err: unknown) => {
        logger.warn('[api] restore comment button after booking TTL failed', {
          postId: post.post_id,
          err,
        })
      })
    }
    res.json({
      post_id: post.post_id,
      text: post.text,
      photo_url: post.photo_url ?? null,
      photo_urls: collectPostPhotoUrls(post),
      channel_post_url,
      chat_id: post.chat_id,
      message_mid: post.message_mid,
      comment_count: post.comment_count,
      comments_booked_by: post.comments_booked_by ?? null,
      comments_closed: commentsClosed,
      comments_closed_until: commentsClosed ? commentsClosedUntilIso(post) : null,
      channel_title: channelBranding.title,
      channel_avatar_url: channelBranding.avatar_url,
      is_archived: isArchived,
      archived_reason: isArchived ? 'expired' : null,
      ttl_days: ARCHIVE_TTL_DAYS,
    })
  })

  router.post('/post/:postId/refresh', refreshIpLimiter, refreshPostLimiter, async (req, res) => {
    const chatIdRaw = parseNonZeroInt(req.query.chat_id)
    const messageMid = parseNonEmptyString(req.query.message_mid)
    const startParamHeader = parseNonEmptyString(req.headers['x-miniapp-start-param'])
    const lookup = buildMiniappPostLookup(req.params.postId, chatIdRaw, messageMid, startParamHeader)
    const hadRowBefore =
      (lookup.messageMid &&
        lookup.chatIdRaw !== null &&
        postStore.findPostByChannelMessage(
          resolveCanonicalChannelChatId(lookup.chatIdRaw) ?? lookup.chatIdRaw,
          lookup.messageMid,
        )) ||
      (lookup.postId ? postStore.getPost(lookup.postId) : null)

    const post = await resolvePostForMiniAppOpen(
      req.params.postId,
      chatIdRaw,
      messageMid,
      startParamHeader,
      { allowFeedScan: true },
    )
    if (!post) {
      res.status(404).json({ error: 'post not found' })
      return
    }
    res.json({
      ok: true,
      restored: !hadRowBefore,
      post_id: post.post_id,
      chat_id: post.chat_id,
      message_mid: post.message_mid,
    })
  })

  router.get('/post/:postId/channel-url', async (req, res) => {
    const chatIdRaw = parseNonZeroInt(req.query.chat_id)
    const messageMid = parseNonEmptyString(req.query.message_mid)
    const startParamHeader = parseNonEmptyString(req.headers['x-miniapp-start-param'])
    const post = await resolvePostForMiniAppOpen(
      req.params.postId,
      chatIdRaw,
      messageMid,
      startParamHeader,
    )
    if (!post) {
      res.status(404).json({ error: 'post not found' })
      return
    }
    let url: string | null = null
    try {
      url = await resolveChannelPostUrl(deps.bot, post)
    } catch (err: unknown) {
      logger.warn('GET /post/:postId/channel-url: resolve failed', {
        postId: post.post_id,
        err,
      })
    }
    res.json({ url })
  })

  router.get('/comments/:postId', async (req, res) => {
    const postId = req.params.postId
    const chatIdRaw = parseNonZeroInt(req.query.chat_id)
    const messageMid = parseNonEmptyString(req.query.message_mid)
    const startParamHeader = parseNonEmptyString(req.headers['x-miniapp-start-param'])
    const requestUserId =
      parseNonEmptyString(req.headers['x-miniapp-user-id']) ?? parseNonEmptyString(req.query.user_id)
    logger.info('miniapp: opened', {
      startParam: startParamHeader,
      userId: requestUserId,
      chatId: chatIdRaw,
    })
    if (isRequestCommentPageDenied(req, chatIdRaw)) {
      res.status(404).json({ error: 'post not found' })
      return
    }
    const post = await resolvePostForMiniAppOpen(postId, chatIdRaw, messageMid, startParamHeader)
    if (!post) {
      res.status(404).json({ error: 'post not found' })
      return
    }
    const resolvedPostId = post.post_id
    try {
      const comments = commentStore.getComments(resolvedPostId)
      const enriched = await enrichCommentsWithAvatars(deps.bot, post.chat_id, comments)
      const wire = enriched.map(toWireComment)
      // ETag по содержимому: фоновый поллинг каждые 15с получает 304 вместо полного списка.
      const body = JSON.stringify(wire)
      const etag = `"${createHash('sha1').update(body).digest('hex')}"`
      res.setHeader('ETag', etag)
      res.setHeader('Cache-Control', 'private, no-cache')
      const ifNoneMatch = parseHeaderString(req.headers['if-none-match'])
      if (ifNoneMatch !== null && ifNoneMatch === etag) {
        res.status(304).end()
        return
      }
      logger.info('miniapp: comments loaded', {
        postId: resolvedPostId,
        commentCount: wire.length,
      })
      res.type('application/json').send(body)
    } catch (err: unknown) {
      logger.error('GET /api/comments/:postId failed', { postId: resolvedPostId, err })
      res.status(500).json({ error: 'internal error' })
    }
  })

  router.post('/upload-photos', uploadLimiter, (req, res) => {
    if (!hasMiniappClientIdentity(req)) {
      res.status(401).json({ error: 'miniapp identity required' })
      return
    }
    // Раньше здесь не было gateMiniappActor: в режиме enforce загрузки
    // принимались по одному лишь подделываемому заголовку X-Miniapp-User-Id.
    const claimedUploadUserId = parsePositiveInt(
      parseHeaderString(req.headers['x-miniapp-user-id']),
    )
    if (
      claimedUploadUserId != null &&
      gateMiniappActor(req, res, { route: 'POST /upload-photos', claimedUserId: claimedUploadUserId }) === null
    ) {
      return
    }
    miniappPhotoUpload.array('photos', MAX_UPLOAD_FILES)(req, res, (err: unknown) => {
      if (err instanceof Error) {
        res.status(400).json({ error: err.message || 'Ошибка загрузки фото' })
        return
      }
      const files = Array.isArray(req.files) ? req.files : []
      const urls: string[] = []
      for (const f of files) {
        const name = validateUploadedImage(f)
        if (name !== null) {
          urls.push(`${MINIAPP_UPLOADS_PUBLIC_PREFIX}/${encodeURIComponent(name)}`)
        }
        if (urls.length >= MAX_UPLOAD_FILES) {
          break
        }
      }
      if (files.length > 0 && urls.length === 0) {
        res.status(400).json({ error: 'Файлы не похожи на изображения (JPEG, PNG, WebP или GIF)' })
        return
      }
      res.json({ photo_urls: urls })
    })
  })

  router.post('/comment', commentPostLimiter, async (req, res) => {
    const body = req.body
    if (!isRecord(body)) {
      res.status(400).json({ error: 'invalid body' })
      return
    }
    const postId = parseNonEmptyString(body.post_id)
    const chatId = parseNonZeroInt(body.chat_id)
    const messageMid = parseNonEmptyString(body.message_mid)
    const startParamHeader = parseNonEmptyString(req.headers['x-miniapp-start-param'])
    const verifiedUserId = resolveVerifiedMiniappUserId(req)
    const userId = verifiedUserId ?? parsePositiveInt(body.user_id)
    const username = parseNonEmptyString(body.username)
    const text = normalizeUserFacingText(parseOptionalString(body.text))
    const photoUrls = parsePhotoUrls(body.photo_urls)
    const avatarFromClient =
      parseNonEmptyString(body.avatar_url) ?? parseNonEmptyString(body.photo_url)
    if (!postId || !chatId || !userId || !username || (text === '' && photoUrls.length === 0)) {
      res.status(400).json({ error: 'missing or invalid fields' })
      return
    }
    if (gateMiniappActor(req, res, { route: 'POST /comment', claimedUserId: userId, chatId }) === null) {
      return
    }

    const post = await resolvePostForMiniAppOpen(postId, chatId, messageMid, startParamHeader)
    if (!post) {
      res.status(404).json({ error: 'post not found' })
      return
    }
    const canonicalPostChatId = resolveCanonicalChannelChatId(post.chat_id) ?? post.chat_id
    const canonicalRequestChatId = resolveCanonicalChannelChatId(chatId) ?? chatId
    if (canonicalPostChatId !== canonicalRequestChatId) {
      res.status(403).json({ error: 'Доступ запрещён' })
      return
    }
    if (isPostCommentsClosedInMax(post)) {
      res.status(403).json({
        error: 'comments_closed',
        message: commentsClosedInMaxMessage(post.comments_booked_by),
      })
      return
    }

    // Snapshot + live API: админов антиспам не трогает даже если getChatMembers временно падает.
    const isChannelAdmin = await isUserAdminOfChannel(deps.bot, chatId, userId)
    if (isRequestCommentPageDenied(req, chatId, isChannelAdmin)) {
      res.status(404).json({ error: 'post not found' })
      return
    }
    const postAsChannel = isChannelAdmin
    let saveUsername = username
    let avatarUrl = avatarFromClient
    let postedAsChannel = false
    if (postAsChannel) {
      const branding = await resolveChannelBranding(deps.bot, chatId)
      saveUsername = branding.title
      avatarUrl = branding.avatar_url ?? null
      postedAsChannel = true
    } else if (!avatarUrl) {
      const resolved = await resolveMemberAvatarUrls(deps.bot, chatId, [userId])
      avatarUrl = resolved.get(userId) ?? null
    }

    if (text) {
      const antispam = evaluateComment({
        text,
        userId,
        username: saveUsername,
        channelChatId: chatId,
        source: 'max',
        isChannelAdmin,
      })
      if (!antispam.allowed) {
        res.status(403).json({
          error: 'spam_blocked',
          message: antispam.userMessage ?? 'Комментарий не прошёл проверку на спам.',
          spam_score: antispam.spamScore,
        })
        return
      }
    }

    // resolvePostForMiniAppOpen мог вернуть канонический пост, отличный от post_id
    // в ссылке (алиас pid_... / start_param). Пишем и синхронизируем только
    // по каноническому post_id — иначе комментарий «теряется» и не уходит в TG.
    if (post.post_id !== postId) {
      logger.warn('POST /api/comment: post_id алиас — сохраняем под каноническим', {
        requestedPostId: postId,
        canonicalPostId: post.post_id,
        chatId,
      })
    }
    const saved = commentStore.saveComment({
      post_id: post.post_id,
      user_id: userId,
      username: saveUsername,
      text,
      ...(photoUrls.length > 0 ? { photo_urls: photoUrls } : {}),
      ...(avatarUrl ? { avatar_url: avatarUrl } : {}),
      ...(postedAsChannel ? { posted_as_channel: true } : {}),
    })

    const newCount = postStore.incrementCommentCount(post.post_id)
    if (newCount === null) {
      res.status(500).json({ error: 'post update failed' })
      return
    }
    res.json({
      comment_id: saved.comment_id,
      post_id: post.post_id,
      timestamp: saved.timestamp,
      ...(saved.posted_as_channel ? { posted_as_channel: true } : {}),
      ...(saved.avatar_url ? { avatar_url: saved.avatar_url } : {}),
      username: saved.username,
      text: saved.text,
      ...(Array.isArray(saved.photo_urls) && saved.photo_urls.length > 0
        ? { photo_urls: saved.photo_urls }
        : {}),
    })

    // Побочные эффекты — после ответа, чтобы сетевые вызовы MAX/TG не растягивали POST.
    const updatedPost = postStore.getPost(post.post_id)
    if (updatedPost) {
      void postStore.updateButtonCaption(deps.bot, updatedPost).catch((err: unknown) => {
        logger.warn('POST /api/comment: updateButtonCaption failed after response', {
          postId: post.post_id,
          err,
        })
      })
    }

    void syncMaxCommentToTelegramThread(deps.bot, saved, post).catch((err: unknown) => {
      logger.warn('POST /api/comment: sync TG thread failed', { commentId: saved.comment_id, err })
    })

    const channelTitle = channelRegistry.getChannel(chatId)?.title ?? '—'
    void notifyAdminsAboutNewComment(deps.bot, {
      commentId: saved.comment_id,
      channelChatId: chatId,
      postText: post.text,
      channelTitle,
      username: saveUsername,
      commentText: text,
      commentPhotoUrls: photoUrls,
      postId: post.post_id,
      messageMid: post.message_mid,
    }).catch((err: unknown) => {
      logger.warn('POST /api/comment: notify admins failed', { err })
    })
  })

  router.post('/reply', replyPostLimiter, async (req, res) => {
    const body = req.body
    if (!isRecord(body)) {
      res.status(400).json({ error: 'invalid body' })
      return
    }
    const commentId = parseNonEmptyString(body.comment_id)
    const postId = parseNonEmptyString(body.post_id)
    const chatId = parseNonZeroInt(body.chat_id)
    const verifiedUserId = resolveVerifiedMiniappUserId(req)
    const replierUserId = verifiedUserId ?? parsePositiveInt(body.user_id)
    const adminText = normalizeUserFacingText(parseOptionalString(body.admin_text))
    const replyPhotoUrls = parsePhotoUrls(body.photo_urls)
    if (!commentId || !postId || !chatId || !replierUserId || (adminText === '' && replyPhotoUrls.length === 0)) {
      res.status(400).json({ error: 'missing or invalid fields' })
      return
    }
    if (gateMiniappActor(req, res, { route: 'POST /reply', claimedUserId: replierUserId, chatId }) === null) {
      return
    }
    if (isRequestCommentPageDenied(req, chatId, true)) {
      res.status(404).json({ error: 'post not found' })
      return
    }
    // Пост мог быть открыт по алиасу (pid_... / start_param): ищем и по алиасу,
    // и через сам комментарий — иначе ответ «теряется» с ложным 404.
    let post = postStore.getPost(postId) ?? findPostByAlias(postId)
    if (!post) {
      const comment = commentStore.getComment(commentId)
      if (comment) {
        post = postStore.getPost(comment.post_id)
      }
    }
    const canonicalPostChatId = post ? (resolveCanonicalChannelChatId(post.chat_id) ?? post.chat_id) : null
    const canonicalRequestChatId = resolveCanonicalChannelChatId(chatId) ?? chatId
    if (!post || canonicalPostChatId !== canonicalRequestChatId) {
      res.status(404).json({ error: 'post not found' })
      return
    }
    if (isPostCommentsClosedInMax(post)) {
      res.status(403).json({
        error: 'comments_closed',
        message: commentsClosedInMaxMessage(post.comments_booked_by),
      })
      return
    }
    const channelReplyName = (await resolveChannelBranding(deps.bot, chatId)).title

    const isMaxAdmin = await isUserChannelAdmin(deps.bot, post.chat_id, replierUserId)
    let isTelegramAuthorizedAdmin = false
    if (!isMaxAdmin) {
      const tgUidRaw =
        parseHeaderString(req.headers['x-miniapp-tg-uid']) ??
        parseHeaderString(req.query.tg_uid) ??
        parseNonEmptyString(body.tg_uid)
      const tgExpRaw =
        parseHeaderString(req.headers['x-miniapp-tg-exp']) ??
        parseHeaderString(req.query.tg_exp) ??
        parseNonEmptyString(body.tg_exp)
      const tgSigRaw =
        parseHeaderString(req.headers['x-miniapp-tg-sig']) ??
        parseHeaderString(req.query.tg_sig) ??
        parseNonEmptyString(body.tg_sig)
      isTelegramAuthorizedAdmin = verifyTelegramMiniappAuth({
        telegramUserId: replierUserId,
        maxChatId: post.chat_id,
        tgUidRaw,
        tgExpRaw,
        tgSigRaw,
      })
    }
    if (!isMaxAdmin && !isTelegramAuthorizedAdmin) {
      res.status(403).json({ error: 'Только администраторы могут отвечать' })
      return
    }

    const replierNameForStatus =
      (await resolveMemberDisplayName(deps.bot, post.chat_id, replierUserId)) ?? 'администратор'

    const existing = commentStore.getComment(commentId)
    if (!existing || existing.post_id !== post.post_id) {
      res.status(404).json({ error: 'comment not found' })
      return
    }

    const updated = commentStore.addReply(
      commentId,
      adminText,
      channelReplyName,
      replyPhotoUrls,
      replierNameForStatus,
    )
    if (!updated) {
      res.status(404).json({ error: 'comment not found' })
      return
    }

    const [enriched] = await enrichCommentsWithAvatars(deps.bot, chatId, [updated])
    res.json(toWireComment(enriched ?? updated))

    // Синхронизация копий и уведомления — после ответа админу.
    void syncAdminReplyToTelegramThread(deps.bot, updated, post).catch((err: unknown) => {
      logger.warn('POST /api/reply: sync TG thread failed', { commentId, err })
    })

    try {
      await syncAdminCommentNotification(deps.bot, updated, post.post_id, chatId)
    } catch (err: unknown) {
      logger.warn('POST /api/reply: sync admin notification failed', { commentId, err })
    }
    try {
      await syncTelegramAdminCommentNotification({
        comment: updated,
        postId: post.post_id,
        channelChatId: chatId,
        messageMid: post.message_mid,
      })
    } catch (err: unknown) {
      logger.warn('POST /api/reply: sync TG admin notification failed', { commentId, err })
    }

    void notifyUserAboutMiniappReply(deps.bot, {
      userId: Number(updated.user_id),
      commentId: updated.comment_id,
      postText: post.text,
      userCommentText: updated.text,
      adminReplyText: adminText,
      adminReplyPhotoUrls: replyPhotoUrls,
      postId: post.post_id,
      channelChatId: chatId,
    }).catch((err: unknown) => {
      logger.warn('POST /api/reply: notify user failed', { commentId, err })
    })
  })

  router.patch('/comment', async (req, res) => {
    const body = req.body
    if (!isRecord(body)) {
      res.status(400).json({ error: 'invalid body' })
      return
    }
    const commentId = parseNonEmptyString(body.comment_id)
    const postId = parseNonEmptyString(body.post_id)
    const chatId = parseNonZeroInt(body.chat_id)
    const editorUserId = parsePositiveInt(body.user_id)
    const rawText = parseNonEmptyString(body.text)
    const text = rawText != null ? normalizeUserFacingText(rawText) : null
    if (!commentId || !postId || !chatId || !editorUserId || !text) {
      res.status(400).json({ error: 'missing or invalid fields' })
      return
    }
    const actorUserId = gateMiniappActor(req, res, {
      route: 'PATCH /comment',
      claimedUserId: editorUserId,
      chatId,
    })
    if (actorUserId === null) {
      return
    }
    if (isRequestCommentPageDenied(req, chatId, true)) {
      res.status(404).json({ error: 'post not found' })
      return
    }

    const access = await resolveAdminCommentAccess(deps.bot, {
      commentId,
      postId,
      chatId,
      userId: actorUserId,
    })
    if (!access.ok) {
      res.status(access.status).json({ error: access.error })
      return
    }

    const updated = commentStore.updateCommentText(commentId, text)
    if (!updated) {
      res.status(404).json({ error: 'comment not found' })
      return
    }
    res.json(toWireComment(updated))
    // Копия комментария в Telegram-треде — в фоне, чтобы не задерживать ответ админу.
    void syncEditedMaxCommentToTelegram(updated, access.post).catch((err: unknown) => {
      logger.warn('admin edit comment: TG copy sync failed', { commentId, err })
    })
  })

  const adminDeleteComment = async (
    req: express.Request,
    res: express.Response,
    input: AdminModerationInput,
  ): Promise<void> => {
    const actorUserId = gateMiniappActor(req, res, {
      route: 'DELETE /comment',
      claimedUserId: input.userId,
      chatId: input.chatId,
    })
    if (actorUserId === null) {
      return
    }
    if (isRequestCommentPageDenied(req, input.chatId, true)) {
      res.status(404).json({ error: 'post not found' })
      return
    }
    const access = await resolveAdminCommentAccess(deps.bot, {
      commentId: input.commentId,
      postId: input.postId,
      chatId: input.chatId,
      userId: actorUserId,
    })
    if (!access.ok) {
      res.status(access.status).json({ error: access.error })
      return
    }

    const removed = commentStore.deleteComment(input.commentId)
    if (!removed) {
      res.status(404).json({ error: 'comment not found' })
      return
    }

    void deleteMaxCommentInTelegram(removed, access.post).catch((err: unknown) => {
      logger.warn('adminDeleteComment: TG copy delete failed', { commentId: input.commentId, err })
    })

    try {
      await syncTelegramAdminCommentNotification({
        comment: removed,
        postId: input.postId,
        channelChatId: input.chatId,
        messageMid: access.post.message_mid,
        deleted: true,
      })
    } catch (err: unknown) {
      logger.warn('adminDeleteComment: sync TG admin notification failed', {
        commentId: input.commentId,
        err,
      })
    }

    const newCount = postStore.decrementCommentCount(input.postId)
    res.json({ ok: true, comment_count: newCount })
    if (newCount !== null) {
      const updatedPost = postStore.getPost(input.postId)
      if (updatedPost) {
        void postStore.updateButtonCaption(deps.bot, updatedPost).catch((err: unknown) => {
          logger.warn('adminDeleteComment: updateButtonCaption failed after response', {
            postId: input.postId,
            err,
          })
        })
      }
    }
  }

  router.delete('/comment', async (req, res) => {
    const input = parseAdminModerationBody(req.body)
    if (!input) {
      res.status(400).json({ error: 'missing or invalid fields' })
      return
    }
    await adminDeleteComment(req, res, input)
  })

  router.post('/comment/delete', async (req, res) => {
    const input = parseAdminModerationBody(req.body)
    if (!input) {
      res.status(400).json({ error: 'missing or invalid fields' })
      return
    }
    await adminDeleteComment(req, res, input)
  })

  router.patch('/reply', async (req, res) => {
    const body = req.body
    if (!isRecord(body)) {
      res.status(400).json({ error: 'invalid body' })
      return
    }
    const commentId = parseNonEmptyString(body.comment_id)
    const postId = parseNonEmptyString(body.post_id)
    const chatId = parseNonZeroInt(body.chat_id)
    const editorUserId = parsePositiveInt(body.user_id)
    const adminText = normalizeUserFacingText(parseOptionalString(body.admin_text))
    const photoUrlsInBody = 'photo_urls' in body
    const replyPhotoUrls = photoUrlsInBody ? parsePhotoUrls(body.photo_urls) : undefined
    if (
      !commentId ||
      !postId ||
      !chatId ||
      !editorUserId ||
      (adminText === '' &&
        !(replyPhotoUrls !== undefined
          ? replyPhotoUrls.length > 0
          : !!(commentStore.getComment(commentId)?.reply?.photo_urls?.length)))
    ) {
      res.status(400).json({ error: 'missing or invalid fields' })
      return
    }
    const actorUserId = gateMiniappActor(req, res, {
      route: 'PATCH /reply',
      claimedUserId: editorUserId,
      chatId,
    })
    if (actorUserId === null) {
      return
    }
    if (isRequestCommentPageDenied(req, chatId, true)) {
      res.status(404).json({ error: 'post not found' })
      return
    }
    const access = await resolveAdminCommentAccess(deps.bot, {
      commentId,
      postId,
      chatId,
      userId: actorUserId,
    })
    if (!access.ok) {
      res.status(access.status).json({ error: access.error })
      return
    }

    const channelReplyName =
      channelRegistry.getChannel(access.post.chat_id)?.title?.trim() || 'Канал'
    const updated = commentStore.updateReply(
      commentId,
      adminText,
      channelReplyName,
      replyPhotoUrls,
    )
    if (!updated) {
      res.status(404).json({ error: 'reply not found' })
      return
    }
    try {
      await syncAdminCommentNotification(deps.bot, updated, postId, chatId)
    } catch (err: unknown) {
      logger.warn('PATCH /api/reply: sync admin notification failed', { commentId, err })
    }
    res.json(toWireComment(updated))
  })

  const adminDeleteReply = async (
    req: express.Request,
    res: express.Response,
    input: AdminModerationInput,
  ): Promise<void> => {
    const actorUserId = gateMiniappActor(req, res, {
      route: 'DELETE /reply',
      claimedUserId: input.userId,
      chatId: input.chatId,
    })
    if (actorUserId === null) {
      return
    }
    if (isRequestCommentPageDenied(req, input.chatId, true)) {
      res.status(404).json({ error: 'post not found' })
      return
    }
    const access = await resolveAdminCommentAccess(deps.bot, {
      commentId: input.commentId,
      postId: input.postId,
      chatId: input.chatId,
      userId: actorUserId,
    })
    if (!access.ok) {
      res.status(access.status).json({ error: access.error })
      return
    }

    const updated = commentStore.deleteReply(input.commentId)
    if (!updated) {
      res.status(404).json({ error: 'reply not found' })
      return
    }
    try {
      await syncAdminCommentNotification(deps.bot, updated, input.postId, input.chatId)
    } catch (err: unknown) {
      logger.warn('DELETE /api/reply: sync admin notification failed', {
        commentId: input.commentId,
        err,
      })
    }
    res.json(toWireComment(updated))
  }

  router.delete('/reply', async (req, res) => {
    const input = parseAdminModerationBody(req.body)
    if (!input) {
      res.status(400).json({ error: 'missing or invalid fields' })
      return
    }
    await adminDeleteReply(req, res, input)
  })

  router.post('/reply/delete', async (req, res) => {
    const input = parseAdminModerationBody(req.body)
    if (!input) {
      res.status(400).json({ error: 'missing or invalid fields' })
      return
    }
    await adminDeleteReply(req, res, input)
  })

  return router
}
