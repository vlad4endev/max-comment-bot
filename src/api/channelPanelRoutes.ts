import type { Bot } from '@maxhub/max-bot-api'
import type { ChatMember } from '@maxhub/max-bot-api/types'
import express from 'express'
import pLimit from 'p-limit'

import { config, getTelegramToken } from '../config'
import { getChannelExtras, saveChannelExtras } from './adminPanelState'
import { isAdminPanelSessionValid, parseCookieHeader } from '../middleware/adminAuth'
import { createRateLimiter } from '../middleware/rateLimit'
import { resolveChannelAdminAccess } from '../services/channelAdminAccess'
import { channelAdminPermissionStore } from '../services/channelAdminPermissionStore'
import { deleteChannelComment, deleteChannelReply } from '../services/channelCommentActions'
import { propagateChannelReply } from '../services/channelReplyService'
import { channelNotifyLinkStore } from '../services/channelNotifyLinkStore'
import {
  CHANNEL_PANEL_COOKIE_NAME,
  channelPanelLoginTokenStore,
  channelPanelLogoutCookieHeader,
  channelPanelSessionCookieHeader,
  signChannelPanelSession,
  verifyChannelPanelSession,
} from '../services/channelPanelAuth'
import {
  buildChannelOverview,
  collectChannelUsers,
  listChannelCommentIds,
  pageChannelUsers,
  parseChannelUserFilter,
  type CommentSourceFilter,
  type CommentStatusFilter,
} from '../services/channelPanelService'
import { channelRegistry } from '../services/channelRegistry'
import { channelSettingsStore, parseManagerUrlInput } from '../services/channelSettingsStore'
import { channelSubscriberSnapshotStore } from '../services/channelSubscriberSnapshotStore'
import { channelUserBanStore } from '../services/channelUserBanStore'
import type { Comment } from '../services/commentStore'
import { commentStore } from '../services/commentStore'
import { commentsClosedInMaxMessage } from '../services/commentsBookingService'
import { disabledAdminStore } from '../services/disabledAdminStore'
import { integrationsStore } from '../services/integrationsStore'
import {
  buildTelegramNotifyInviteUrlForMaxChannel,
  listSupplementalTelegramAdminsForMaxChannel,
  resolvePrimaryTelegramChannelChatIdForMax,
} from '../services/maxChannelTelegramAdminInvite'
import { sendUserDirectMessage, syncAdminCommentNotification } from '../services/notificationService'
import type { Post } from '../services/postStore'
import { isPostCommentsClosedInMax, postStore } from '../services/postStore'
import { resolveCanonicalChannelChatId } from '../services/resolveChannelChatId'
import { stateManager } from '../services/stateManager'
import { telegramChannelNotifyLinkStore } from '../services/telegramChannelNotifyLinkStore'
import { fullyRemoveUserFromBot } from '../services/userAccessCleanup'
import { buildBotJoinUrl } from '../utils/deeplink'
import { logger } from '../utils/logger'
import { extractMemberAvatarUrl } from '../utils/memberAvatar'
import { cacheGetOrCompute } from '../cache/tieredCache'

export interface ChannelPanelRouterDeps {
  bot: Bot
}

interface PanelActor {
  userId: number
  /** Bot operator browsing the cabinet with the main admin panel session. */
  operator: boolean
}

interface ChannelAccess {
  chatId: number
  owner: boolean
  canManageAdmins: boolean
}

type PanelRequest = express.Request & { panelActor?: PanelActor; channelAccess?: ChannelAccess }

const ACCESS_TTL_MS = 60_000
const MAX_TEXT_LEN = 4000

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parsePositiveInt(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10)
  return Number.isInteger(n) && n > 0 ? n : null
}

function parseNonZeroInt(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10)
  return Number.isInteger(n) && n !== 0 ? n : null
}

function parseText(value: unknown): string {
  if (typeof value !== 'string') return ''
  try {
    return value.normalize('NFKC').trim()
  } catch {
    return value.trim()
  }
}

function param(req: express.Request, name: string): string {
  const raw = (req.params as Record<string, string | string[] | undefined>)[name]
  return String(Array.isArray(raw) ? raw[0] : (raw ?? ''))
}

function isChannelAdminMember(m: ChatMember | undefined): m is ChatMember {
  return m !== undefined && !m.is_bot && (m.is_admin || m.is_owner)
}

function toWireComment(c: Comment, post: Post | null, banned: boolean) {
  const replies = Array.isArray(c.replies) && c.replies.length > 0 ? c.replies : c.reply ? [c.reply] : []
  const answered = replies.length > 0 || c.answered_in_telegram === true
  return {
    comment_id: c.comment_id,
    post_id: c.post_id,
    user_id: c.user_id,
    username: c.username,
    avatar_url: c.avatar_url ?? null,
    text: c.text,
    photo_urls: Array.isArray(c.photo_urls) ? c.photo_urls : [],
    timestamp: c.timestamp,
    source: c.source ?? 'max',
    posted_as_channel: c.posted_as_channel === true,
    answered,
    answered_in_telegram: c.answered_in_telegram === true,
    replies: replies.map((r) => ({
      reply_id: r.reply_id ?? null,
      text: r.text,
      timestamp: r.timestamp,
      admin_name: r.admin_name ?? null,
      photo_urls: r.photo_urls ?? [],
      from_telegram: r.from_telegram === true,
    })),
    user_banned: banned,
    post: post
      ? {
          post_id: post.post_id,
          text: post.text.replace(/\s+/g, ' ').trim().slice(0, 280),
          photo_url: post.photo_url ?? null,
          url: post.channel_post_url ?? null,
          timestamp: post.timestamp,
          comments_closed: isPostCommentsClosedInMax(post),
        }
      : null,
  }
}

/**
 * Web cabinet for channel admins (`/api/channel-panel`). Identity comes from a one-time login link
 * (bot command /panel or the Mini App); every channel route re-checks that the user still administers the channel.
 */
export function createChannelPanelRouter(deps: ChannelPanelRouterDeps): express.Router {
  const router = express.Router()
  router.use(express.json({ limit: '64kb' }))
  const secureCookie = config.NODE_ENV === 'production'

  const accessCache = new Map<string, { value: ChannelAccess | null; expiresAt: number }>()
  const channelListCache = new Map<number, { ids: number[]; expiresAt: number }>()
  const syncInFlight = new Set<number>()
  const lookupLimit = pLimit(8)

  const loginLimiter = createRateLimiter({
    name: 'channel-panel-login',
    windowMs: 15 * 60 * 1000,
    max: 20,
    skipSuccessful: true,
    message: 'Слишком много попыток входа. Подождите несколько минут.',
  })
  const messageLimiter = createRateLimiter({
    name: 'channel-panel-message',
    windowMs: 10 * 60 * 1000,
    max: 30,
    key: (req) => String((req as PanelRequest).panelActor?.userId ?? req.ip),
    message: 'Слишком много сообщений подряд. Попробуйте через несколько минут.',
  })
  const replyLimiter = createRateLimiter({
    name: 'channel-panel-reply',
    windowMs: 60_000,
    max: 40,
    key: (req) => String((req as PanelRequest).panelActor?.userId ?? req.ip),
    message: 'Слишком много ответов подряд. Попробуйте через минуту.',
  })

  function resolveActor(req: express.Request): PanelActor | null {
    const raw = parseCookieHeader(req.headers.cookie, CHANNEL_PANEL_COOKIE_NAME)
    const userId = verifyChannelPanelSession(config.adminPanelSessionSecret, raw)
    if (userId !== null && !disabledAdminStore.isDisabled(userId)) {
      return { userId, operator: false }
    }
    if (isAdminPanelSessionValid(req)) {
      return { userId: config.ownerUserId, operator: true }
    }
    return null
  }

  /** Live membership first; on MAX API errors fall back to the last subscriber snapshot. */
  async function isAdminOf(chatId: number, userId: number): Promise<boolean> {
    if (disabledAdminStore.isDisabled(userId)) {
      return false
    }
    try {
      const { members } = await deps.bot.api.getChatMembers(chatId, { user_ids: [userId] })
      return isChannelAdminMember(members.find((m) => m.user_id === userId))
    } catch (err: unknown) {
      logger.warn('channel-panel: membership check failed, using snapshot', { chatId, userId, err: String(err) })
      return channelSubscriberSnapshotStore
        .listMembersForUser(userId)
        .some((m) => Math.abs(m.channel_chat_id) === Math.abs(chatId) && (m.is_admin || m.is_owner))
    }
  }

  async function resolveAccess(actor: PanelActor, chatIdRaw: number): Promise<ChannelAccess | null> {
    const chatId = resolveCanonicalChannelChatId(chatIdRaw) ?? chatIdRaw
    const reg = channelRegistry.getChannel(chatId)
    if (!reg || reg.type !== 'channel') {
      return null
    }
    if (actor.operator) {
      return { chatId, owner: true, canManageAdmins: true }
    }
    const key = `${actor.userId}:${Math.abs(chatId)}`
    const hit = accessCache.get(key)
    if (hit && hit.expiresAt > Date.now()) {
      return hit.value
    }
    let value: ChannelAccess | null = null
    if (await isAdminOf(chatId, actor.userId)) {
      const access = await resolveChannelAdminAccess(deps.bot, chatId, actor.userId)
      value = { chatId, owner: access.owner, canManageAdmins: access.canManageAdmins }
    }
    if (accessCache.size > 5000) accessCache.clear()
    accessCache.set(key, { value, expiresAt: Date.now() + ACCESS_TTL_MS })
    return value
  }

  function dropAccessCache(chatId: number): void {
    for (const k of accessCache.keys()) {
      if (k.endsWith(`:${Math.abs(chatId)}`)) accessCache.delete(k)
    }
    channelListCache.clear()
  }

  async function listActorChannelIds(actor: PanelActor, fresh = false): Promise<number[]> {
    const all = channelRegistry
      .getAllChannels()
      .filter((c) => c.type === 'channel')
      .map((c) => c.chat_id)
    if (actor.operator) {
      return all
    }
    const hit = channelListCache.get(actor.userId)
    if (!fresh && hit && hit.expiresAt > Date.now()) {
      return hit.ids
    }
    const flags = await Promise.all(
      all.map((chatId) => lookupLimit(async () => ((await resolveAccess(actor, chatId)) ? chatId : null))),
    )
    const ids = flags.filter((x): x is number => x !== null)
    channelListCache.set(actor.userId, { ids, expiresAt: Date.now() + ACCESS_TTL_MS })
    return ids
  }

  async function channelMeta(chatId: number): Promise<{ subscribers: number | null; avatar_url: string | null }> {
    return cacheGetOrCompute(`channel-panel:meta:${Math.abs(chatId)}`, 120, async () => {
      try {
        const chat = await deps.bot.api.getChat(chatId)
        const raw = (chat as { participants_count?: unknown }).participants_count
        const icon = chat.icon?.url
        return {
          subscribers: typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 ? raw : null,
          avatar_url: typeof icon === 'string' && icon.trim() ? icon.trim() : null,
        }
      } catch {
        return { subscribers: null, avatar_url: null }
      }
    })
  }

  async function resolveActorProfile(actor: PanelActor): Promise<{ name: string; avatar_url: string | null }> {
    if (actor.operator) {
      return { name: 'Оператор бота', avatar_url: null }
    }
    const snap = channelSubscriberSnapshotStore.listMembersForUser(actor.userId).find((m) => m.name)
    if (snap?.name) {
      return { name: snap.name, avatar_url: snap.avatar_url }
    }
    return { name: commentStore.latestUsernameForUser(actor.userId) ?? `ID ${actor.userId}`, avatar_url: null }
  }

  async function resolveReplierName(actor: PanelActor, chatId: number): Promise<string> {
    if (actor.operator) return 'оператор'
    try {
      const { members } = await deps.bot.api.getChatMembers(chatId, { user_ids: [actor.userId] })
      const name = members[0]?.name?.trim()
      if (name) return name
    } catch {
      /* fall through */
    }
    return (await resolveActorProfile(actor)).name
  }

  function loadChannelComment(
    chatId: number,
    commentId: string,
  ): { comment: Comment; post: Post } | null {
    const comment = commentStore.getComment(commentId)
    if (!comment) return null
    const post = postStore.getPost(comment.post_id)
    if (!post) return null
    const postChat = resolveCanonicalChannelChatId(post.chat_id) ?? post.chat_id
    if (Math.abs(postChat) !== Math.abs(chatId)) return null
    return { comment, post }
  }

  // ---------- public: login / logout ----------

  router.post('/login', loginLimiter, async (req, res) => {
    const token = isRecord(req.body) && typeof req.body.token === 'string' ? req.body.token.trim() : ''
    const userId = token ? channelPanelLoginTokenStore.consume(token) : null
    if (userId === null) {
      res.status(401).json({ error: 'Ссылка для входа устарела или уже использована. Запросите новую у бота командой /panel.' })
      return
    }
    if (disabledAdminStore.isDisabled(userId)) {
      res.status(403).json({ error: 'Доступ к кабинету отключён.' })
      return
    }
    res.setHeader(
      'Set-Cookie',
      channelPanelSessionCookieHeader(signChannelPanelSession(config.adminPanelSessionSecret, userId), secureCookie),
    )
    channelListCache.delete(userId)
    logger.info('channel-panel: login', { userId })
    res.json({ ok: true })
  })

  router.post('/logout', (_req, res) => {
    res.setHeader('Set-Cookie', channelPanelLogoutCookieHeader(secureCookie))
    res.json({ ok: true })
  })

  // ---------- authenticated ----------

  const authed = express.Router()
  authed.use((req, res, next) => {
    const actor = resolveActor(req)
    if (!actor) {
      res.status(401).json({ error: 'auth required' })
      return
    }
    // JSON + custom header: cross-site forms cannot forge mutations with the Lax cookie.
    if (req.method !== 'GET' && req.headers['x-channel-panel'] !== '1') {
      res.status(403).json({ error: 'csrf check failed' })
      return
    }
    ;(req as PanelRequest).panelActor = actor
    res.setHeader('Cache-Control', 'private, no-store')
    next()
  })

  authed.get('/me', async (req, res) => {
    const actor = (req as PanelRequest).panelActor!
    try {
      const ids = await listActorChannelIds(actor, req.query.fresh === '1')
      const profile = await resolveActorProfile(actor)
      const channels = await Promise.all(
        ids.map(async (chatId) => {
          const access = await resolveAccess(actor, chatId)
          const meta = await channelMeta(chatId)
          const page = listChannelCommentIds(chatId, { status: 'unanswered', limit: 1 })
          return {
            chat_id: chatId,
            title: channelRegistry.getChannel(chatId)?.title ?? null,
            avatar_url: meta.avatar_url,
            subscribers: meta.subscribers,
            unanswered: page.counts.unanswered,
            comments: page.counts.all,
            is_owner: access?.owner === true,
            can_manage_admins: access?.canManageAdmins === true,
          }
        }),
      )
      channels.sort((a, b) => b.unanswered - a.unanswered || (a.title ?? '').localeCompare(b.title ?? '', 'ru'))
      res.json({
        user: { user_id: actor.userId, name: profile.name, avatar_url: profile.avatar_url },
        operator: actor.operator,
        bot_nickname: config.botNickname,
        channels,
      })
    } catch (err: unknown) {
      logger.error('channel-panel GET /me failed', { err })
      res.status(500).json({ error: 'internal error' })
    }
  })

  const channel = express.Router({ mergeParams: true })
  channel.use(async (req, res, next) => {
    const actor = (req as PanelRequest).panelActor!
    const chatIdRaw = parseNonZeroInt(param(req, 'chatId'))
    if (chatIdRaw === null) {
      res.status(400).json({ error: 'invalid chat_id' })
      return
    }
    try {
      const access = await resolveAccess(actor, chatIdRaw)
      if (!access) {
        res.status(403).json({ error: 'Вы не администратор этого канала' })
        return
      }
      ;(req as PanelRequest).channelAccess = access
      next()
    } catch (err: unknown) {
      logger.error('channel-panel: access check failed', { chatIdRaw, err })
      res.status(500).json({ error: 'internal error' })
    }
  })

  channel.get('/', async (req, res) => {
    const access = (req as PanelRequest).channelAccess!
    const reg = channelRegistry.getChannel(access.chatId)
    const meta = await channelMeta(access.chatId)
    const counts = listChannelCommentIds(access.chatId, { limit: 1 }).counts
    res.json({
      channel: {
        chat_id: access.chatId,
        title: reg?.title ?? null,
        date_added: reg?.date_added ?? null,
        avatar_url: meta.avatar_url,
        subscribers: meta.subscribers,
        status: stateManager.isChannelPendingAdminRights(access.chatId) ? 'pending' : 'active',
      },
      counts,
      access: { owner: access.owner, can_manage_admins: access.canManageAdmins },
    })
  })

  channel.get('/overview', async (req, res) => {
    const access = (req as PanelRequest).channelAccess!
    try {
      const overview = buildChannelOverview(access.chatId, { days: req.query.days, tz: req.query.tz })
      const meta = await channelMeta(access.chatId)
      const members = channelSubscriberSnapshotStore
        .listChannelSyncMeta()
        .find((m) => Math.abs(m.channel_chat_id) === Math.abs(access.chatId))
      res.json({
        ...overview,
        subscribers: meta.subscribers ?? members?.members_total ?? null,
        notify_admins: channelNotifyLinkStore.getUserIdsForChannel(access.chatId).length,
      })
    } catch (err: unknown) {
      logger.error('channel-panel GET overview failed', { chatId: access.chatId, err })
      res.status(500).json({ error: 'internal error' })
    }
  })

  // ---------- comments ----------

  channel.get('/comments', (req, res) => {
    const access = (req as PanelRequest).channelAccess!
    const status = (['all', 'unanswered', 'answered'] as const).includes(req.query.status as CommentStatusFilter)
      ? (req.query.status as CommentStatusFilter)
      : 'unanswered'
    const source = (['all', 'max', 'telegram', 'vk'] as const).includes(req.query.source as CommentSourceFilter)
      ? (req.query.source as CommentSourceFilter)
      : 'all'
    try {
      const page = listChannelCommentIds(access.chatId, {
        status,
        source,
        q: typeof req.query.q === 'string' ? req.query.q : '',
        userId: parsePositiveInt(req.query.user_id),
        postId: typeof req.query.post_id === 'string' && req.query.post_id.trim() ? req.query.post_id.trim() : null,
        order: req.query.order === 'old' ? 'old' : 'new',
        limit: parsePositiveInt(req.query.limit) ?? 30,
        offset: Number.parseInt(String(req.query.offset ?? '0'), 10) || 0,
      })
      const banned = new Set(channelUserBanStore.listForChannel(access.chatId).map((b) => b.user_id))
      const posts = new Map<string, Post | null>()
      const comments = page.comment_ids
        .map((id) => commentStore.getComment(id))
        .filter((c): c is Comment => c !== null)
        .map((c) => {
          if (!posts.has(c.post_id)) posts.set(c.post_id, postStore.getPost(c.post_id))
          return toWireComment(c, posts.get(c.post_id) ?? null, banned.has(c.user_id))
        })
      res.json({ comments, total: page.total, counts: page.counts })
    } catch (err: unknown) {
      logger.error('channel-panel GET comments failed', { chatId: access.chatId, err })
      res.status(500).json({ error: 'internal error' })
    }
  })

  channel.post('/comments/:commentId/reply', replyLimiter, async (req, res) => {
    const actor = (req as PanelRequest).panelActor!
    const access = (req as PanelRequest).channelAccess!
    const text = parseText(isRecord(req.body) ? req.body.text : '')
    if (!text || text.length > MAX_TEXT_LEN) {
      res.status(400).json({ error: 'Введите текст ответа (до 4000 символов)' })
      return
    }
    const found = loadChannelComment(access.chatId, param(req, 'commentId'))
    if (!found) {
      res.status(404).json({ error: 'Комментарий не найден' })
      return
    }
    if (isPostCommentsClosedInMax(found.post)) {
      res.status(409).json({ error: commentsClosedInMaxMessage(found.post.comments_booked_by) })
      return
    }
    const channelName = channelRegistry.getChannel(access.chatId)?.title?.trim() || 'Канал'
    const replierName = await resolveReplierName(actor, access.chatId)
    const updated = commentStore.addReply(found.comment.comment_id, text, channelName, [], replierName)
    if (!updated) {
      res.status(404).json({ error: 'Комментарий не найден' })
      return
    }
    logger.info('channel-panel: reply', { chatId: access.chatId, commentId: updated.comment_id, by: actor.userId })
    res.json({ comment: toWireComment(updated, found.post, channelUserBanStore.isBanned(access.chatId, updated.user_id)) })
    await propagateChannelReply(deps.bot, {
      comment: updated,
      post: found.post,
      channelChatId: access.chatId,
      replyText: text,
      replyPhotoUrls: [],
      logContext: 'channel-panel reply',
    })
  })

  channel.patch('/comments/:commentId/reply', async (req, res) => {
    const access = (req as PanelRequest).channelAccess!
    const text = parseText(isRecord(req.body) ? req.body.text : '')
    if (!text || text.length > MAX_TEXT_LEN) {
      res.status(400).json({ error: 'Введите текст ответа (до 4000 символов)' })
      return
    }
    const found = loadChannelComment(access.chatId, param(req, 'commentId'))
    if (!found) {
      res.status(404).json({ error: 'Комментарий не найден' })
      return
    }
    const channelName = channelRegistry.getChannel(access.chatId)?.title?.trim() || 'Канал'
    const updated = commentStore.updateReply(found.comment.comment_id, text, channelName, undefined)
    if (!updated) {
      res.status(404).json({ error: 'Ответ не найден' })
      return
    }
    try {
      await syncAdminCommentNotification(deps.bot, updated, found.post.post_id, access.chatId)
    } catch (err: unknown) {
      logger.warn('channel-panel: edit reply notification sync failed', { err })
    }
    res.json({ comment: toWireComment(updated, found.post, channelUserBanStore.isBanned(access.chatId, updated.user_id)) })
  })

  channel.post('/comments/:commentId/reply/delete', async (req, res) => {
    const access = (req as PanelRequest).channelAccess!
    const found = loadChannelComment(access.chatId, param(req, 'commentId'))
    if (!found) {
      res.status(404).json({ error: 'Комментарий не найден' })
      return
    }
    const updated = await deleteChannelReply(deps.bot, {
      commentId: found.comment.comment_id,
      postId: found.post.post_id,
      chatId: access.chatId,
    })
    if (!updated) {
      res.status(404).json({ error: 'Ответ не найден' })
      return
    }
    res.json({ comment: toWireComment(updated, found.post, channelUserBanStore.isBanned(access.chatId, updated.user_id)) })
  })

  channel.post('/comments/:commentId/delete', async (req, res) => {
    const actor = (req as PanelRequest).panelActor!
    const access = (req as PanelRequest).channelAccess!
    const found = loadChannelComment(access.chatId, param(req, 'commentId'))
    if (!found) {
      res.status(404).json({ error: 'Комментарий не найден' })
      return
    }
    const result = await deleteChannelComment(deps.bot, {
      commentId: found.comment.comment_id,
      post: found.post,
      chatId: access.chatId,
    })
    if (!result) {
      res.status(404).json({ error: 'Комментарий не найден' })
      return
    }
    logger.info('channel-panel: comment deleted', { chatId: access.chatId, commentId: found.comment.comment_id, by: actor.userId })
    res.json({ ok: true })
  })

  // ---------- users & subscribers ----------

  function channelUsers(chatId: number) {
    return collectChannelUsers(chatId, {
      notifyLinkedIds: new Set(channelNotifyLinkStore.getUserIdsForChannel(chatId)),
    })
  }

  channel.get('/users', (req, res) => {
    const access = (req as PanelRequest).channelAccess!
    try {
      const { users, members_synced_at } = channelUsers(access.chatId)
      const page = pageChannelUsers(users, {
        filter: parseChannelUserFilter(req.query.filter),
        q: typeof req.query.q === 'string' ? req.query.q : '',
        sort: typeof req.query.sort === 'string' ? req.query.sort : 'activity',
        limit: req.query.limit,
        offset: req.query.offset,
      })
      res.json({ ...page, members_synced_at, sync_running: syncInFlight.has(Math.abs(access.chatId)) })
    } catch (err: unknown) {
      logger.error('channel-panel GET users failed', { chatId: access.chatId, err })
      res.status(500).json({ error: 'internal error' })
    }
  })

  channel.get('/users/:userId', (req, res) => {
    const access = (req as PanelRequest).channelAccess!
    const userId = parsePositiveInt(param(req, 'userId'))
    if (!userId) {
      res.status(400).json({ error: 'invalid user_id' })
      return
    }
    const user = channelUsers(access.chatId).users.find((u) => u.user_id === userId)
    if (!user) {
      res.status(404).json({ error: 'Пользователь не связан с этим каналом' })
      return
    }
    const page = listChannelCommentIds(access.chatId, { status: 'all', userId, limit: 50 })
    const posts = new Map<string, Post | null>()
    const comments = page.comment_ids
      .map((id) => commentStore.getComment(id))
      .filter((c): c is Comment => c !== null)
      .map((c) => {
        if (!posts.has(c.post_id)) posts.set(c.post_id, postStore.getPost(c.post_id))
        return toWireComment(c, posts.get(c.post_id) ?? null, user.banned)
      })
    res.json({ user, comments, comments_total: page.total })
  })

  channel.post('/users/:userId/ban', async (req, res) => {
    const actor = (req as PanelRequest).panelActor!
    const access = (req as PanelRequest).channelAccess!
    const userId = parsePositiveInt(param(req, 'userId'))
    const banned = isRecord(req.body) ? req.body.banned : undefined
    if (!userId || typeof banned !== 'boolean') {
      res.status(400).json({ error: 'invalid request' })
      return
    }
    if (banned) {
      if (userId === actor.userId || userId === config.ownerUserId) {
        res.status(400).json({ error: 'Нельзя ограничить этого пользователя' })
        return
      }
      if (await isAdminOf(access.chatId, userId)) {
        res.status(400).json({ error: 'Администратора канала нельзя ограничить' })
        return
      }
      const reason = isRecord(req.body) ? parseText(req.body.reason).slice(0, 500) : ''
      channelUserBanStore.ban(access.chatId, userId, actor.userId, reason || null)
    } else {
      channelUserBanStore.unban(access.chatId, userId)
    }
    logger.info('channel-panel: user ban changed', { chatId: access.chatId, userId, banned, by: actor.userId })
    res.json({ ok: true, user_id: userId, banned })
  })

  channel.post('/users/:userId/message', messageLimiter, async (req, res) => {
    const actor = (req as PanelRequest).panelActor!
    const access = (req as PanelRequest).channelAccess!
    const userId = parsePositiveInt(param(req, 'userId'))
    const text = parseText(isRecord(req.body) ? req.body.text : '')
    if (!userId || !text || text.length > 2000) {
      res.status(400).json({ error: 'Введите текст сообщения (до 2000 символов)' })
      return
    }
    const user = channelUsers(access.chatId).users.find((u) => u.user_id === userId)
    if (!user || user.platform !== 'max') {
      res.status(404).json({ error: 'Писать можно только пользователям MAX, связанным с каналом' })
      return
    }
    const title = channelRegistry.getChannel(access.chatId)?.title?.trim() || 'канала'
    try {
      await sendUserDirectMessage(
        deps.bot,
        userId,
        `✉️ Сообщение от администратора канала «${title}»:\n\n${text}`,
      )
      logger.info('channel-panel: message sent', { chatId: access.chatId, userId, by: actor.userId })
      res.json({ ok: true })
    } catch (err: unknown) {
      logger.warn('channel-panel: message failed', { chatId: access.chatId, userId, err: String(err) })
      res.status(502).json({
        error: 'Не удалось доставить сообщение. Пользователь должен хотя бы раз написать боту или нажать «Старт».',
      })
    }
  })

  channel.post('/users/sync', async (req, res) => {
    const access = (req as PanelRequest).channelAccess!
    const key = Math.abs(access.chatId)
    if (syncInFlight.has(key)) {
      res.status(202).json({ ok: true, running: true })
      return
    }
    syncInFlight.add(key)
    try {
      const r = await channelSubscriberSnapshotStore.syncChannelSubscribers(deps.bot, access.chatId)
      res.json({ ok: true, members_total: r.members_total })
    } catch (err: unknown) {
      logger.warn('channel-panel: subscriber sync failed', { chatId: access.chatId, err: String(err) })
      res.status(502).json({ error: 'Не удалось обновить список подписчиков из MAX. Попробуйте позже.' })
    } finally {
      syncInFlight.delete(key)
    }
  })

  // ---------- admins ----------

  channel.get('/admins', async (req, res) => {
    const actor = (req as PanelRequest).panelActor!
    const access = (req as PanelRequest).channelAccess!
    const chatId = access.chatId
    try {
      let members: ChatMember[] = []
      try {
        const r = await deps.bot.api.getChatAdmins(chatId)
        members = r.members.filter(isChannelAdminMember)
      } catch (err: unknown) {
        logger.warn('channel-panel: getChatAdmins failed', { chatId, err: String(err) })
        members = channelSubscriberSnapshotStore
          .listAllMembers()
          .filter((m) => Math.abs(m.channel_chat_id) === Math.abs(chatId) && (m.is_admin || m.is_owner))
          .map((m) => ({
            user_id: m.user_id,
            name: m.name ?? `ID ${m.user_id}`,
            username: m.username,
            avatar_url: m.avatar_url ?? undefined,
            is_admin: m.is_admin,
            is_owner: m.is_owner,
            is_bot: false,
          })) as unknown as ChatMember[]
      }
      const linked = new Set(channelNotifyLinkStore.getUserIdsForChannel(chatId))
      const unique = [...new Map(members.map((m) => [m.user_id, m])).values()]
      const admins = unique.map((m) => ({
        user_id: m.user_id,
        name: m.name,
        username: typeof m.username === 'string' && m.username.trim() ? m.username.trim() : null,
        avatar_url: extractMemberAvatarUrl(m),
        platform: 'max' as const,
        is_owner: m.is_owner === true,
        is_self: m.user_id === actor.userId,
        can_manage_admins: m.is_owner === true || channelAdminPermissionStore.canManageAdmins(chatId, m.user_id),
        notify_linked: linked.has(m.user_id),
        disabled: disabledAdminStore.isDisabled(m.user_id),
      }))
      await integrationsStore.load()
      const tgToken = (integrationsStore.getTelegramIntegration()?.token?.trim() || getTelegramToken()).trim()
      const supplemental = await listSupplementalTelegramAdminsForMaxChannel(
        chatId,
        new Set(admins.map((a) => a.user_id)),
        tgToken,
      ).catch(() => ({ tgChannelChatId: null, admins: [] }))
      const tgAdmins = supplemental.admins.map((a) => ({
        user_id: a.user_id,
        name: a.name,
        username: null,
        avatar_url: null,
        platform: 'telegram' as const,
        is_owner: false,
        is_self: false,
        can_manage_admins: false,
        notify_linked: a.linked,
        disabled: false,
      }))
      const all = [...admins, ...tgAdmins].sort(
        (a, b) => Number(b.is_owner) - Number(a.is_owner) || a.name.localeCompare(b.name, 'ru'),
      )
      res.json({
        admins: all,
        viewer: { owner: access.owner, can_manage_admins: access.canManageAdmins },
        invite_url: access.canManageAdmins ? buildBotJoinUrl(chatId) : null,
        invite_url_telegram: access.canManageAdmins ? buildTelegramNotifyInviteUrlForMaxChannel(chatId) : null,
      })
    } catch (err: unknown) {
      logger.error('channel-panel GET admins failed', { chatId, err })
      res.status(500).json({ error: 'internal error' })
    }
  })

  function requireOwner(req: express.Request, res: express.Response): ChannelAccess | null {
    const access = (req as PanelRequest).channelAccess!
    if (!access.owner) {
      res.status(403).json({ error: 'Это действие доступно только создателю канала' })
      return null
    }
    return access
  }

  async function findMaxAdmin(chatId: number, userId: number): Promise<ChatMember | null> {
    const { members } = await deps.bot.api.getChatMembers(chatId, { user_ids: [userId] })
    const m = members.find((x) => x.user_id === userId)
    return isChannelAdminMember(m) ? m : null
  }

  channel.post('/admins/:userId/permissions', async (req, res) => {
    const access = requireOwner(req, res)
    if (!access) return
    const actor = (req as PanelRequest).panelActor!
    const userId = parsePositiveInt(param(req, 'userId'))
    const allowed = isRecord(req.body) ? req.body.can_manage_admins : undefined
    if (!userId || typeof allowed !== 'boolean') {
      res.status(400).json({ error: 'invalid request' })
      return
    }
    try {
      const target = await findMaxAdmin(access.chatId, userId)
      if (!target) {
        res.status(404).json({ error: 'Пользователь не администратор канала' })
        return
      }
      if (target.is_owner) {
        res.status(400).json({ error: 'Создатель канала всегда управляет администраторами' })
        return
      }
      channelAdminPermissionStore.setCanManageAdmins(access.chatId, userId, allowed, actor.userId)
      dropAccessCache(access.chatId)
      logger.info('channel-panel: manage-admins right changed', { chatId: access.chatId, userId, allowed, by: actor.userId })
      res.json({ ok: true, user_id: userId, can_manage_admins: allowed })
    } catch (err: unknown) {
      logger.error('channel-panel: permissions change failed', { err })
      res.status(500).json({ error: 'internal error' })
    }
  })

  channel.post('/admins/:userId/disable', async (req, res) => {
    const access = requireOwner(req, res)
    if (!access) return
    const actor = (req as PanelRequest).panelActor!
    const userId = parsePositiveInt(param(req, 'userId'))
    const platform = isRecord(req.body) && req.body.platform === 'telegram' ? 'telegram' : 'max'
    if (!userId) {
      res.status(400).json({ error: 'invalid request' })
      return
    }
    if (userId === actor.userId || userId === config.ownerUserId) {
      res.status(400).json({ error: 'Нельзя отключить этого администратора' })
      return
    }
    try {
      if (platform === 'telegram') {
        const tgChatId = resolvePrimaryTelegramChannelChatIdForMax(access.chatId)
        if (!tgChatId) {
          res.status(400).json({ error: 'Telegram-канал не связан' })
          return
        }
        telegramChannelNotifyLinkStore.removeUserFromChannel(userId, tgChatId)
        res.json({ ok: true })
        return
      }
      const target = await findMaxAdmin(access.chatId, userId)
      if (!target) {
        res.status(404).json({ error: 'Пользователь не администратор канала' })
        return
      }
      if (target.is_owner) {
        res.status(400).json({ error: 'Создателя канала отключить нельзя' })
        return
      }
      disabledAdminStore.disableUser(userId)
      fullyRemoveUserFromBot(userId)
      dropAccessCache(access.chatId)
      logger.info('channel-panel: admin disabled', { chatId: access.chatId, userId, by: actor.userId })
      res.json({ ok: true })
    } catch (err: unknown) {
      logger.error('channel-panel: admin disable failed', { err })
      res.status(500).json({ error: 'internal error' })
    }
  })

  channel.post('/admins/:userId/enable', async (req, res) => {
    const access = requireOwner(req, res)
    if (!access) return
    const userId = parsePositiveInt(param(req, 'userId'))
    if (!userId) {
      res.status(400).json({ error: 'invalid request' })
      return
    }
    try {
      if (!(await findMaxAdmin(access.chatId, userId))) {
        res.status(404).json({ error: 'Пользователь не администратор канала' })
        return
      }
      disabledAdminStore.enableUser(userId)
      dropAccessCache(access.chatId)
      res.json({ ok: true })
    } catch (err: unknown) {
      logger.error('channel-panel: admin enable failed', { err })
      res.status(500).json({ error: 'internal error' })
    }
  })

  // ---------- settings ----------

  channel.get('/settings', async (req, res) => {
    const access = (req as PanelRequest).channelAccess!
    const extras = await getChannelExtras(access.chatId)
    res.json({
      manager_url: channelSettingsStore.getManagerUrl(access.chatId),
      block_links: extras.block_links,
      flood_protection: extras.flood_protection,
      stopwords: extras.stopwords,
      bans: channelUserBanStore.listForChannel(access.chatId).map((b) => ({
        ...b,
        name:
          channelSubscriberSnapshotStore.listMembersForUser(b.user_id).find((m) => m.name)?.name ??
          commentStore.latestUsernameForUser(b.user_id),
      })),
    })
  })

  channel.post('/settings', async (req, res) => {
    const access = (req as PanelRequest).channelAccess!
    const body = isRecord(req.body) ? req.body : {}
    if ('manager_url' in body) {
      const managerUrl = parseManagerUrlInput(body.manager_url)
      if (managerUrl === 'invalid') {
        res.status(400).json({ error: 'Укажите полную ссылку, начинающуюся с https://' })
        return
      }
      channelSettingsStore.setManagerUrl(access.chatId, managerUrl)
    }
    const patch: { block_links?: boolean; flood_protection?: boolean; stopwords?: string[] } = {}
    if (typeof body.block_links === 'boolean') patch.block_links = body.block_links
    if (typeof body.flood_protection === 'boolean') patch.flood_protection = body.flood_protection
    if (Array.isArray(body.stopwords)) {
      patch.stopwords = [
        ...new Set(
          body.stopwords
            .filter((w): w is string => typeof w === 'string')
            .map((w) => w.trim().toLowerCase())
            .filter((w) => w.length > 0 && w.length <= 60),
        ),
      ].slice(0, 300)
    }
    if (Object.keys(patch).length > 0) {
      await saveChannelExtras(access.chatId, patch)
    }
    const extras = await getChannelExtras(access.chatId)
    res.json({
      ok: true,
      manager_url: channelSettingsStore.getManagerUrl(access.chatId),
      block_links: extras.block_links,
      flood_protection: extras.flood_protection,
      stopwords: extras.stopwords,
    })
  })

  authed.use('/channels/:chatId', channel)
  router.use(authed)
  return router
}
