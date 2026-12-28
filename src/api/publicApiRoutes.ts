import express from 'express'

import {
  ensureAdminPanelStateLoaded,
  getChannelExtrasSync,
  listTgChains,
  listVkChains,
} from './adminPanelState'
import { createAutopostRouter } from './autopostRoutes'
import { buildPublicApiDocsHtml } from './publicApiDocsHtml'
import { buildPublicApiOpenApi } from './publicApiOpenApi'
import {
  parseNonZeroInt,
  parsePositiveInt,
  parseQueryString,
  publicDeadLetter,
  publicIncident,
  publicTgChain,
  publicVkChain,
} from './publicApiRedact'
import {
  attachPublicApiRequestId,
  requirePublicApiAuth,
  requirePublicApiScope,
  sendPublicApiError,
  type PublicApiRequest,
} from '../middleware/publicApiAuth'
import { createRateLimiter } from '../middleware/rateLimit'
import { getDb } from '../db/database'
import {
  buildAdminNavCounts,
  buildDashboardAnalytics,
  parseDashboardPeriodDays,
} from '../services/analyticsService'
import { getRecentAdminActivity } from '../services/adminActivityStore'
import {
  computeAutopostStats,
  listAutoposts,
} from '../services/autopostStore'
import { getAutopostSchedulerStatus } from '../services/autopostScheduler'
import { getChainTransferHealthSnapshot } from '../services/chainTransferHealth'
import { listChainTransferEvents } from '../services/chainTransferLog'
import { channelRegistry } from '../services/channelRegistry'
import {
  countOpenDeadLetters,
  listDeadLetters,
  resolveDeadLetter,
  retryDeadLetter,
} from '../services/commentDeadLetterStore'
import { commentStore } from '../services/commentStore'
import { diagnoseCommentSync } from '../services/commentSyncDiagnostics'
import { buildIntegrationsAnalytics } from '../services/flowProcessor'
import { integrationsStore } from '../services/integrationsStore'
import { postStore } from '../services/postStore'
import { listPublicApiKeys } from '../services/publicApiKeyStore'
import { stateManager } from '../services/stateManager'
import { subscriberStore } from '../services/subscriberStore'
import { getTelegramHealthSnapshot } from '../services/telegramHealthService'
import {
  listCommentInboundJobViews,
  listForwardQueueJobViews,
} from '../services/tgChainForwardQueue'
import {
  ackUserIncident,
  countOpenUserIncidents,
  listUserIncidents,
} from '../services/userIncidentStore'
import { getUserVisibleReady } from '../services/userVisibleHealth'
import { formatAdminLogExtra, parseAdminLogLine, type AdminLogEntry, type AdminLogLevel } from '../utils/adminLogFormat'
import { getAdminLogTail, logger, readRuntimeLogTailLines } from '../utils/logger'
import { normalizeTelegramLinkedChatsForApi } from '../utils/telegramLinkedChats'

function unansweredCommentsByChatId(): Map<number, number> {
  const rows = getDb()
    .prepare(
      `SELECT p.chat_id AS chat_id, COUNT(*) AS n
       FROM comments c
       INNER JOIN posts p ON p.post_id = c.post_id
       WHERE c.reply IS NULL OR TRIM(c.reply) = ''
       GROUP BY p.chat_id`,
    )
    .all() as Array<{ chat_id: number; n: number }>
  const out = new Map<number, number>()
  for (const row of rows) {
    out.set(row.chat_id, Number(row.n) || 0)
  }
  return out
}

function applyCors(req: express.Request, res: express.Response, next: express.NextFunction): void {
  const allowed = (process.env.PUBLIC_API_CORS_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  if (allowed.length === 0) {
    next()
    return
  }
  const origin = req.get('origin') ?? ''
  if (origin && (allowed.includes('*') || allowed.includes(origin))) {
    res.setHeader('Access-Control-Allow-Origin', allowed.includes('*') ? '*' : origin)
    res.setHeader('Vary', 'Origin')
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Api-Key, X-Request-Id')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS')
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return
  }
  next()
}

function wrap(
  handler: (req: express.Request, res: express.Response) => unknown | Promise<unknown>,
): express.RequestHandler {
  return (req, res, next) => {
    Promise.resolve(handler(req, res)).catch((err: unknown) => {
      logger.error('public api handler failed', { path: req.originalUrl, err })
      if (!res.headersSent) {
        sendPublicApiError(req, res, 500, 'internal_error', 'Внутренняя ошибка API.')
      } else {
        next(err)
      }
    })
  }
}

export function createPublicApiRouter(): express.Router {
  const router = express.Router()
  router.use(attachPublicApiRequestId)
  router.use(applyCors)
  router.use(express.json({ limit: '256kb' }))

  router.get('/', (_req, res) => {
    res.json({
      name: 'max-comment-bot public api',
      version: '1.0.0',
      docs: '/api/v1/docs',
      openapi: '/api/v1/openapi.json',
      auth: {
        headers: ['Authorization: Bearer <key>', 'X-Api-Key: <key>'],
      },
      resources: [
        '/me',
        '/health',
        '/status',
        '/analytics/*',
        '/channels',
        '/chains/*',
        '/logs',
        '/errors',
        '/autoposts',
      ],
    })
  })

  router.get('/openapi.json', (_req, res) => {
    res.json(buildPublicApiOpenApi())
  })

  router.get('/docs', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.type('html').send(buildPublicApiDocsHtml())
  })

  const authed = express.Router()
  authed.use(
    createRateLimiter({
      name: 'public-api',
      windowMs: 60_000,
      max: 120,
      message: 'Слишком много запросов к API. Подождите минуту.',
    }),
  )
  authed.use(requirePublicApiAuth)

  authed.get(
    '/me',
    requirePublicApiScope('system:read'),
    wrap((req, res) => {
      const ctx = (req as PublicApiRequest).publicApi!
      res.json({
        key_id: ctx.keyId,
        name: ctx.name,
        source: ctx.source,
        scopes: ctx.scopes,
        keys_configured: listPublicApiKeys().length,
      })
    }),
  )

  authed.get(
    '/health',
    requirePublicApiScope('system:read'),
    wrap((_req, res) => {
      res.json({
        ok: true,
        uptime: Math.round(process.uptime()),
        memory: { heapUsedMb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024) },
        timestamp: new Date().toISOString(),
      })
    }),
  )

  authed.get(
    '/health/ready',
    requirePublicApiScope('system:read'),
    wrap((req, res) => {
      try {
        const snap = getUserVisibleReady()
        res.status(snap.ok ? 200 : 503).json(snap)
      } catch (err: unknown) {
        logger.error('public api /health/ready failed', err)
        sendPublicApiError(req, res, 503, 'not_ready', 'Не удалось проверить готовность.')
      }
    }),
  )

  authed.get(
    '/status',
    requirePublicApiScope('system:read'),
    wrap(async (_req, res) => {
      await integrationsStore.load()
      await ensureAdminPanelStateLoaded()
      const tg = integrationsStore.getTelegramIntegration()
      const vk = integrationsStore.getIntegrations().find((i) => i.platform === 'vk' && i.status === 'connected')
      const tgHealth = getTelegramHealthSnapshot()
      const tgChains = await listTgChains()
      const vkChains = await listVkChains()
      const linked = normalizeTelegramLinkedChatsForApi(tg?.linkedChats)
      res.json({
        max: { active: true },
        telegram: {
          connected: Boolean(tg),
          has_token: Boolean(tg?.token?.trim()),
          api_ok: tgHealth.api_ok,
          bot_username: tgHealth.bot_username,
          api_error: tgHealth.error,
          checked_at: tgHealth.checked_at,
          chains_active: tgChains.filter((c) => c.active).length,
          channels_total: linked.length,
          channels_admin: linked.filter((c) => c.botIsAdmin).length,
        },
        vk: {
          connected: Boolean(vk),
          chains_active: vkChains.filter((c) => c.active).length,
        },
      })
    }),
  )

  authed.get(
    '/analytics/summary',
    requirePublicApiScope('analytics:read'),
    wrap((_req, res) => {
      const channels = channelRegistry.getAllChannels().filter((c) => c.type === 'channel')
      res.json({
        channel_count: channels.length,
        bot_subscribers: subscriberStore.getAllSubscribers().length,
        comment_count: commentStore.totalCount,
        post_count: postStore.getTotalPostCount(),
        nav: buildAdminNavCounts(),
      })
    }),
  )

  authed.get(
    '/analytics/dashboard',
    requirePublicApiScope('analytics:read'),
    wrap((req, res) => {
      res.json(buildDashboardAnalytics(parseDashboardPeriodDays(req.query.days)))
    }),
  )

  authed.get(
    '/analytics/telegram',
    requirePublicApiScope('analytics:read'),
    wrap(async (_req, res) => {
      await integrationsStore.load()
      const integ = integrationsStore.getTelegramIntegration()
      const channels = normalizeTelegramLinkedChatsForApi(integ?.linkedChats)
      const flows = integrationsStore.getFlows().filter((f) => f.source.platform === 'telegram')
      const forwarded = integrationsStore.getForwardedLog(50).filter((e) => e.fromPlatform === 'telegram')
      res.json({
        totals: {
          channels: channels.length,
          channels_admin: channels.filter((c) => c.botIsAdmin).length,
          flows_active: flows.filter((f) => f.enabled).length,
          forwarded_total: forwarded.length,
        },
        channels,
        recent_forwarded: forwarded.slice(0, 15),
      })
    }),
  )

  authed.get(
    '/analytics/integrations',
    requirePublicApiScope('analytics:read'),
    wrap(async (_req, res) => {
      await integrationsStore.load()
      const { maxTokenPreview: _preview, ...rest } = buildIntegrationsAnalytics()
      res.json(rest)
    }),
  )

  authed.get(
    '/analytics/autoposts',
    requirePublicApiScope('analytics:read'),
    wrap((_req, res) => {
      const posts = listAutoposts()
      res.json({
        stats: computeAutopostStats(posts, 0),
        scheduler: getAutopostSchedulerStatus(),
      })
    }),
  )

  authed.get(
    '/channels',
    requirePublicApiScope('channels:read'),
    wrap((_req, res) => {
      const snapshot = channelRegistry.getAllChannels().filter((c) => c.type === 'channel')
      const unanswered = unansweredCommentsByChatId()
      res.json({
        channels: snapshot.map((c) => ({
          chat_id: c.chat_id,
          title: c.title,
          type: c.type,
          post_count: postStore.countPostsByChatId(c.chat_id),
          comment_count: commentStore.countCommentsByChatId(c.chat_id),
          unanswered_count: unanswered.get(c.chat_id) ?? 0,
          date_added: c.date_added,
          status: stateManager.isChannelPendingAdminRights(c.chat_id) ? 'pending' : 'active',
        })),
      })
    }),
  )

  authed.get(
    '/channels/telegram',
    requirePublicApiScope('channels:read'),
    wrap(async (_req, res) => {
      await integrationsStore.load()
      const integ = integrationsStore.getTelegramIntegration()
      res.json({
        connected: Boolean(integ),
        updated_at: integ?.linkedChatsUpdatedAt ?? null,
        channels: normalizeTelegramLinkedChatsForApi(integ?.linkedChats),
      })
    }),
  )

  authed.get(
    '/channels/:chatId',
    requirePublicApiScope('channels:read'),
    wrap(async (req, res) => {
      const chatId = parseNonZeroInt(req.params.chatId)
      if (chatId === null) {
        sendPublicApiError(req, res, 400, 'invalid_chat_id', 'Некорректный chat_id.')
        return
      }
      const ch = channelRegistry.getChannel(chatId)
      if (!ch || ch.type !== 'channel') {
        sendPublicApiError(req, res, 404, 'not_found', 'Канал не найден.')
        return
      }
      await ensureAdminPanelStateLoaded()
      const unanswered = unansweredCommentsByChatId().get(chatId) ?? 0
      const comments = commentStore.listCommentsForChannelChatId(chatId, 20).map((c) => ({
        comment_id: c.comment_id,
        post_id: c.post_id,
        username: c.username,
        text: c.text,
        timestamp: c.timestamp,
        source: c.source ?? 'max',
        reply_status: c.reply?.text ? 'answered' : 'unanswered',
      }))
      const chains = (await listTgChains()).filter((c) => c.max_chat_id === chatId).map(publicTgChain)
      res.json({
        channel: {
          chat_id: chatId,
          title: ch.title,
          status: stateManager.isChannelPendingAdminRights(chatId) ? 'pending' : 'active',
          post_count: postStore.countPostsByChatId(chatId),
          comment_count: commentStore.countCommentsByChatId(chatId),
          unanswered_count: unanswered,
          date_added: ch.date_added,
        },
        settings: getChannelExtrasSync(chatId),
        recent_comments: comments,
        tg_chains: chains,
      })
    }),
  )

  authed.get(
    '/chains/telegram',
    requirePublicApiScope('channels:read'),
    wrap(async (_req, res) => {
      await ensureAdminPanelStateLoaded()
      const chains = await listTgChains()
      res.json({ chains: chains.map(publicTgChain) })
    }),
  )

  authed.get(
    '/chains/vk',
    requirePublicApiScope('channels:read'),
    wrap(async (_req, res) => {
      await ensureAdminPanelStateLoaded()
      const chains = await listVkChains()
      res.json({ chains: chains.map(publicVkChain) })
    }),
  )

  authed.get(
    '/logs',
    requirePublicApiScope('logs:read'),
    wrap((req, res) => {
      const levelRaw = (parseQueryString(req.query.level) ?? '').toUpperCase()
      const levelFilter: AdminLogLevel | null =
        levelRaw === 'INFO' || levelRaw === 'WARN' || levelRaw === 'ERROR' || levelRaw === 'DEBUG'
          ? levelRaw
          : null
      const filter = (parseQueryString(req.query.filter) ?? '').toLowerCase()
      const limit = parsePositiveInt(req.query.limit, 200, 500)

      let lines = getAdminLogTail(500)
      try {
        const fromFile = readRuntimeLogTailLines(500)
        if (fromFile.length > lines.length) {
          lines = fromFile
        }
      } catch {
        /* memory only */
      }

      let entries: AdminLogEntry[] = lines
        .map(parseAdminLogLine)
        .filter((e): e is AdminLogEntry => e !== null)
      if (levelFilter) {
        entries = entries.filter((e) => e.level === levelFilter)
      }
      if (filter) {
        entries = entries.filter((e) => {
          const extraStr = e.extra !== undefined ? formatAdminLogExtra(e.extra) : ''
          return `${e.message} ${e.raw} ${extraStr}`.toLowerCase().includes(filter)
        })
      }
      const slice = entries.slice(-limit)
      res.json({
        entries: slice,
        stats: {
          total: slice.length,
          info: slice.filter((e) => e.level === 'INFO').length,
          warn: slice.filter((e) => e.level === 'WARN').length,
          error: slice.filter((e) => e.level === 'ERROR').length,
          debug: slice.filter((e) => e.level === 'DEBUG').length,
        },
      })
    }),
  )

  authed.get(
    '/logs/chains',
    requirePublicApiScope('logs:read'),
    wrap((_req, res) => {
      res.json(getChainTransferHealthSnapshot())
    }),
  )

  authed.get(
    '/logs/chains/:chainId',
    requirePublicApiScope('logs:read'),
    wrap(async (req, res) => {
      const chainId = parseQueryString(req.params.chainId)
      if (!chainId) {
        sendPublicApiError(req, res, 400, 'invalid_chain_id', 'Нужен chain_id.')
        return
      }
      await ensureAdminPanelStateLoaded()
      const chains = await listTgChains()
      const chain = chains.find((c) => c.id === chainId) ?? null
      const problemOutcomes = new Set(['fail', 'retry', 'partial', 'skip'])
      const events = listChainTransferEvents(400)
        .filter((e) => e.chainId === chainId && problemOutcomes.has(e.outcome))
        .slice(-40)
        .reverse()
      res.json({
        chain_id: chainId,
        title: chain?.max_title ?? null,
        errors_today: chain?.errors_today ?? 0,
        forwarded_today: chain?.forwarded_today ?? 0,
        events,
        queue: {
          posts: listForwardQueueJobViews(300).filter((j) => j.chain_id === chainId),
          comments: listCommentInboundJobViews(300).filter((j) => j.chain_id === chainId),
        },
        dead_letters: listDeadLetters({ chainId, includeResolved: false, limit: 50 }).map(publicDeadLetter),
      })
    }),
  )

  authed.get(
    '/logs/activity',
    requirePublicApiScope('logs:read'),
    wrap((req, res) => {
      const limit = parsePositiveInt(req.query.limit, 15, 50)
      res.json({ events: getRecentAdminActivity(limit) })
    }),
  )

  authed.get(
    '/errors',
    requirePublicApiScope('errors:read'),
    wrap(async (_req, res) => {
      await ensureAdminPanelStateLoaded()
      let ready: { ok: boolean; reasons: string[]; checked_at: string } = {
        ok: true,
        reasons: [],
        checked_at: new Date().toISOString(),
      }
      try {
        ready = getUserVisibleReady()
      } catch (err: unknown) {
        logger.warn('public api /errors ready snapshot failed', err)
        ready = { ok: false, reasons: ['Не удалось проверить готовность'], checked_at: new Date().toISOString() }
      }
      const incidents = listUserIncidents({ status: 'open', limit: 50 }).map(publicIncident)
      const dead = listDeadLetters({ includeResolved: false, limit: 50 }).map(publicDeadLetter)
      let chains: unknown = null
      try {
        chains = getChainTransferHealthSnapshot()
      } catch (err: unknown) {
        logger.warn('public api /errors chain health failed', err)
      }
      res.json({
        ready,
        incidents: { open_count: countOpenUserIncidents(), items: incidents },
        dead_letters: { open_counts: countOpenDeadLetters(), items: dead },
        chains,
      })
    }),
  )

  authed.get(
    '/errors/incidents',
    requirePublicApiScope('errors:read'),
    wrap((req, res) => {
      const statusRaw = parseQueryString(req.query.status) ?? 'open'
      const status = statusRaw === 'acked' || statusRaw === 'all' ? statusRaw : 'open'
      const limit = parsePositiveInt(req.query.limit, 50, 200)
      res.json({
        open_count: countOpenUserIncidents(),
        items: listUserIncidents({ status, limit }).map(publicIncident),
      })
    }),
  )

  authed.post(
    '/errors/incidents/:id/ack',
    requirePublicApiScope('errors:write'),
    wrap((req, res) => {
      const id = Number.parseInt(String(req.params.id ?? ''), 10)
      if (!Number.isInteger(id) || id <= 0) {
        sendPublicApiError(req, res, 400, 'invalid_id', 'Некорректный id инцидента.')
        return
      }
      res.json({ ok: ackUserIncident(id) })
    }),
  )

  authed.get(
    '/errors/dead-letters',
    requirePublicApiScope('errors:read'),
    wrap((req, res) => {
      const kindRaw = parseQueryString(req.query.kind)
      const includeResolved =
        req.query.include_resolved === '1' ||
        req.query.include_resolved === 'true' ||
        req.query.includeResolved === 'true'
      const rows = listDeadLetters({
        chainId: parseQueryString(req.query.chain_id) ?? undefined,
        kind: kindRaw === 'dead' || kindRaw === 'skipped' ? kindRaw : undefined,
        includeResolved,
        limit: parsePositiveInt(req.query.limit, 100, 500),
      })
      res.json({
        open_counts: countOpenDeadLetters(),
        items: rows.map(publicDeadLetter),
      })
    }),
  )

  authed.post(
    '/errors/dead-letters/:id/retry',
    requirePublicApiScope('errors:write'),
    wrap((req, res) => {
      const id = Number.parseInt(String(req.params.id ?? ''), 10)
      if (!Number.isInteger(id) || id <= 0) {
        sendPublicApiError(req, res, 400, 'invalid_id', 'Некорректный id.')
        return
      }
      res.json({ ok: retryDeadLetter(id) })
    }),
  )

  authed.post(
    '/errors/dead-letters/:id/resolve',
    requirePublicApiScope('errors:write'),
    wrap((req, res) => {
      const id = Number.parseInt(String(req.params.id ?? ''), 10)
      if (!Number.isInteger(id) || id <= 0) {
        sendPublicApiError(req, res, 400, 'invalid_id', 'Некорректный id.')
        return
      }
      res.json({ ok: resolveDeadLetter(id) })
    }),
  )

  authed.get(
    '/errors/comment-sync',
    requirePublicApiScope('errors:read'),
    wrap(async (req, res) => {
      const chainId = parseQueryString(req.query.chain_id)
      const report = await diagnoseCommentSync(chainId ?? undefined)
      res.json(report)
    }),
  )

  authed.use('/autoposts', (req, res, next) => {
    const write = req.method !== 'GET' && req.method !== 'HEAD'
    requirePublicApiScope(write ? 'autopost:write' : 'autopost:read')(req, res, next)
  })
  authed.use('/autoposts', createAutopostRouter())

  router.use(authed)

  router.use((req, res) => {
    sendPublicApiError(req, res, 404, 'not_found', 'Маршрут API не найден.')
  })

  return router
}
