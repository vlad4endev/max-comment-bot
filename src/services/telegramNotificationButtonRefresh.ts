import fs from 'node:fs'
import path from 'node:path'

import { config } from '../config'
import { getDb } from '../db/database'
import { logger } from '../utils/logger'
import { callTelegramBotApi } from '../utils/telegramRateLimiter'
import { commentStore } from './commentStore'
import { postStore } from './postStore'
import { resolveTelegramBotToken } from './resolveTelegramBotToken'
import { buildTelegramCommentNotificationKeyboard } from './telegramAdminNotificationService'

const LAST_URL_FILE = path.resolve(__dirname, '../../data/last-miniapp-url.txt')
const DEFAULT_DAYS = 30
const MAX_COMMENTS = 5000
/** Telegram не любит частые правки в одном личном чате: между правками одному админу — пауза. */
const PER_USER_GAP_MS = 700

export interface RefreshNotificationButtonsResult {
  comments: number
  edited: number
  skipped: number
  failed: number
}

interface Job {
  tgUserId: number
  messageId: number
  commentId: string
  postId: string
  chatId: number
  messageMid?: string
  answered: boolean
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

function collectJobs(days: number): Job[] {
  const since = new Date(Date.now() - days * 24 * 3600 * 1000).toISOString()
  const rows = getDb()
    .prepare(
      `SELECT comment_id FROM comments
       WHERE timestamp >= ? AND data LIKE '%"tg_notification_mids"%'
       ORDER BY timestamp DESC LIMIT ?`,
    )
    .all(since, MAX_COMMENTS) as Array<{ comment_id: string }>
  const jobs: Job[] = []
  for (const { comment_id } of rows) {
    const comment = commentStore.getComment(comment_id)
    if (!comment) continue
    const post = postStore.getPost(comment.post_id)
    if (!post) continue
    const answered = (Array.isArray(comment.replies) && comment.replies.length > 0) || !!comment.reply
    for (const m of comment.tg_notification_mids ?? []) {
      jobs.push({
        tgUserId: m.tg_user_id,
        messageId: m.message_id,
        commentId: comment_id,
        postId: comment.post_id,
        chatId: post.chat_id,
        messageMid: post.message_mid,
        answered,
      })
    }
  }
  return jobs
}

/**
 * Перевыпускает кнопку «Открыть комментарии» под старыми уведомлениями в Telegram:
 * ссылка в web_app-кнопке зашита в сообщение, поэтому после смены домена (или истёкшей подписи)
 * старые кнопки не открывались. Меняется только клавиатура, текст не трогаем.
 */
export async function refreshTelegramCommentNotificationButtons(
  options: { days?: number } = {},
): Promise<RefreshNotificationButtonsResult> {
  const token = resolveTelegramBotToken()
  const result: RefreshNotificationButtonsResult = { comments: 0, edited: 0, skipped: 0, failed: 0 }
  if (!token || !config.miniAppUrl) {
    return result
  }
  const jobs = collectJobs(options.days ?? DEFAULT_DAYS)
  result.comments = new Set(jobs.map((j) => j.commentId)).size

  const byUser = new Map<number, Job[]>()
  for (const job of jobs) {
    const list = byUser.get(job.tgUserId) ?? []
    list.push(job)
    byUser.set(job.tgUserId, list)
  }

  while (byUser.size > 0) {
    const roundStart = Date.now()
    for (const [userId, list] of [...byUser]) {
      const job = list.shift()
      if (list.length === 0) byUser.delete(userId)
      if (!job) continue
      try {
        const keyboard = buildTelegramCommentNotificationKeyboard({
          postId: job.postId,
          maxChatId: job.chatId,
          messageMid: job.messageMid,
          telegramUserId: job.tgUserId,
          commentId: job.commentId,
          answered: job.answered,
          includeModeration: !job.answered,
        })
        const data = await callTelegramBotApi<{ ok: boolean; description?: string }>(
          token,
          'editMessageReplyMarkup',
          { chat_id: job.tgUserId, message_id: job.messageId, reply_markup: keyboard },
          { method: 'editMessageReplyMarkup', chatId: job.tgUserId },
        )
        if (data.ok) {
          result.edited += 1
        } else if (/not modified|not found|can't be edited|chat not found|blocked/i.test(data.description ?? '')) {
          result.skipped += 1
        } else {
          result.failed += 1
        }
      } catch (err: unknown) {
        result.failed += 1
        logger.debug('refreshTelegramCommentNotificationButtons: edit failed', {
          commentId: job.commentId,
          err: err instanceof Error ? err.message : String(err),
        })
      }
    }
    const wait = PER_USER_GAP_MS - (Date.now() - roundStart)
    if (byUser.size > 0 && wait > 0) await sleep(wait)
  }
  logger.info('telegram notification buttons refreshed', { ...result })
  return result
}

function readLastMiniAppUrl(): string | null {
  try {
    return fs.readFileSync(LAST_URL_FILE, 'utf8').trim() || null
  } catch {
    return null
  }
}

function rememberMiniAppUrl(url: string): void {
  try {
    fs.mkdirSync(path.dirname(LAST_URL_FILE), { recursive: true })
    fs.writeFileSync(LAST_URL_FILE, `${url}\n`, 'utf8')
  } catch (err: unknown) {
    logger.warn('cannot persist last mini app url', { err: String(err) })
  }
}

/** При смене адреса мини-аппа в фоне обновляем кнопки в старых уведомлениях. */
export function refreshTelegramNotificationButtonsIfMiniAppUrlChanged(): void {
  const current = config.miniAppUrl?.trim()
  if (!current) return
  const last = readLastMiniAppUrl()
  if (last === current) return
  logger.info('mini app url changed — refreshing old Telegram notification buttons', { from: last ?? '(не запоминался)', to: current })
  void refreshTelegramCommentNotificationButtons()
    .then(() => rememberMiniAppUrl(current))
    .catch((err: unknown) => logger.warn('refresh notification buttons failed', { err: String(err) }))
}
