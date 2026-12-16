/**
 * telegramThreadReplySync.ts
 *
 * MAX miniapp → TG discussion group: пользовательские комментарии и ответы админа.
 */

import fs from 'node:fs'

import type { Bot } from '@maxhub/max-bot-api'
import FormData from 'form-data'

import { listTgChainsSync } from '../api/adminPanelState'
import type { Comment } from './commentStore'
import { commentStore } from './commentStore'
import {
  findMappingByMaxMid,
  hasUsableThread,
  resolveTelegramChannelKeyForMapping,
} from './postCommentMappingStore'
import { ensurePostThreadMapping, refreshPostThreadMapping } from './telegramDiscussionThreadResolver'
import type { Post } from './postStore'
import { postStore } from './postStore'
import { resolveTelegramBotToken } from './resolveTelegramBotToken'
import { isCommentSynced, markCommentSynced, tgMessageGuardKey } from '../utils/commentSyncGuard'
import { withSyncLease } from './commentSyncLease'
import { recordDeadLetter } from './commentDeadLetterStore'
import { resolveMiniappUploadPath } from '../utils/miniappUploads'
import {
  MAX_ANSWERED_IN_MAX_MARKER,
  MAX_REPLY_TG_PREFIX,
  formatMaxCommentForTelegram,
  isTelegramCommentMarkedAnsweredInMax,
} from '../utils/commentSyncFilter'
import {
  claimAndPropagateCommentsBooking,
  isCommentSyncBlockedByBooking,
} from './commentsBookingService'
import { logger } from '../utils/logger'
import {
  extractTelegramErrorText,
  isBotNotMemberError,
  isInvalidTelegramMessageIdError,
  isSendAsPeerInvalidError,
  isTelegramForbiddenError,
  suggestActionForTelegramSyncError,
} from '../utils/telegramSyncErrors'
import { sendAdminAlert } from '../utils/alertService'
import {
  sendDiscussionMessageAsPeer,
  type DiscussionSendAsMode,
} from './telegramMtprotoDiscussionSender'
import type { PostCommentMappingRow } from './postCommentMappingStore'
import { callTelegramBotApi } from '../utils/telegramRateLimiter'
import {
  clearSendFailure,
  commentSendRetryKey,
  recordSendFailure,
} from './commentSyncBackoff'

type TgMessageTarget = {
  token: string
  chatId: number
  messageId: number
  messageThreadId?: number
}

type ThreadTarget = {
  chainId: string
  token: string
  threadChatId: number
  threadMsgId: number
  channelKey: string | null
  sendAsMode: DiscussionSendAsMode
}

const DISCUSSION_FORBIDDEN_BACKOFF_MS = 15 * 60_000
const discussionSendBlockedUntil = new Map<number, number>()

function isDiscussionChatBlocked(chatId: number): boolean {
  const until = discussionSendBlockedUntil.get(chatId)
  return until != null && Date.now() < until
}

function blockDiscussionChat(chatId: number): void {
  discussionSendBlockedUntil.set(chatId, Date.now() + DISCUSSION_FORBIDDEN_BACKOFF_MS)
}

function chainTitle(chainId: string): string {
  return listTgChainsSync().find((c) => c.id === chainId)?.max_title ?? chainId
}

/**
 * После успешной отправки в TG запись в БД обязана дойти: иначе следующий цикл
 * отправит тот же комментарий второй раз. Повторяем при SQLITE_BUSY и т.п.
 */
async function persistDelivery(what: string, commentId: string, write: () => unknown): Promise<void> {
  let lastErr: unknown
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      write()
      return
    } catch (err: unknown) {
      lastErr = err
      await new Promise((resolve) => setTimeout(resolve, 100 * attempt))
    }
  }
  logger.error(`[telegramThreadReplySync] delivered to TG but ${what} not persisted — duplicate risk`, {
    commentId,
    err: lastErr,
  })
}

async function handleDiscussionSendForbidden(
  target: ThreadTarget,
  commentId: string,
  err: unknown,
  retryKey: string,
): Promise<void> {
  const errText = extractTelegramErrorText(err)
  const suggestion = suggestActionForTelegramSyncError(errText)
  const attempts = recordSendFailure(retryKey)
  const forbidden = isBotNotMemberError(errText) || isTelegramForbiddenError(errText)
  if (forbidden) {
    blockDiscussionChat(target.threadChatId)
  }
  if (!forbidden) {
    // Временный сбой (сеть, 5xx, 429): без ложного алерта «бот не может писать» —
    // комментарий повторится по бэкоффу.
    logger.warn('[telegramThreadReplySync] send to TG thread failed, will retry with backoff', {
      commentId,
      chainId: target.chainId,
      threadChatId: target.threadChatId,
      attempts,
      error: errText,
    })
    return
  }
  logger.warn('[telegramThreadReplySync] send to TG thread failed', {
    commentId,
    chainId: target.chainId,
    chainTitle: chainTitle(target.chainId),
    threadChatId: target.threadChatId,
    error: errText,
    suggestion,
  })
  await sendAdminAlert(
    `tg_discussion_forbidden:${target.threadChatId}`,
    `Бот не может писать в группу обсуждений ${target.threadChatId}`,
    {
      chain: chainTitle(target.chainId),
      threadChatId: target.threadChatId,
      commentId,
      error: errText,
      action: suggestion,
    },
  )
}

function resolveDiscussionSendAs(chainId: string): DiscussionSendAsMode {
  const chain = listTgChainsSync().find((c) => c.id === chainId)
  return chain?.tg_discussion_send_as === 'chat' ? 'chat' : 'channel'
}

function resolveTelegramBotTokenForChain(chainId: string): string {
  const chain = listTgChainsSync().find((c) => c.id === chainId)
  const fromChain = chain?.bot_token?.trim()
  if (fromChain) {
    return fromChain
  }
  return resolveTelegramBotToken()
}

function isCommentForwardEnabled(chainId: string): boolean {
  const chain = listTgChainsSync().find((c) => c.id === chainId)
  return chain?.active !== false && chain?.forward_comments === true
}

function resolveChannelKeyForMapping(mapping: PostCommentMappingRow): string | null {
  return resolveTelegramChannelKeyForMapping(mapping)
}

function resolvePostThreadTargetFromMapping(mapping: PostCommentMappingRow): ThreadTarget | null {
  if (!hasUsableThread(mapping)) {
    return null
  }
  if (!isCommentForwardEnabled(mapping.chain_id)) {
    return null
  }
  const token = resolveTelegramBotTokenForChain(mapping.chain_id)
  if (!token) {
    return null
  }
  return {
    chainId: mapping.chain_id,
    token,
    threadChatId: mapping.tg_thread_chat_id,
    threadMsgId: mapping.tg_thread_msg_id,
    channelKey: resolveChannelKeyForMapping(mapping),
    sendAsMode: resolveDiscussionSendAs(mapping.chain_id),
  }
}

async function resolvePostThreadTarget(messageMid: string): Promise<ThreadTarget | null> {
  await ensurePostThreadMapping(messageMid)
  const mapping = findMappingByMaxMid(messageMid)
  if (!mapping) {
    return null
  }
  return resolvePostThreadTargetFromMapping(mapping)
}

function buildMaxCommentTelegramText(comment: Comment): string {
  const stored = comment.tg_message_text?.trim()
  if (stored) {
    return stored
  }
  const text = comment.text.trim()
  const name = comment.username.trim() || 'Пользователь'
  if (text) {
    return formatMaxCommentForTelegram(name, text)
  }
  if (Array.isArray(comment.photo_urls) && comment.photo_urls.length > 0) {
    // Фото уйдут во вложении: подпись — просто автор, без устаревшей заглушки «📷 Фото».
    return formatMaxCommentForTelegram(name, '')
  }
  return ''
}

/** Локальный путь файла миниапп-фото (`/miniapp/uploads/...`) или null, если не наш файл. */
function resolveMiniappPhotoPath(photoUrl: string): string | null {
  return resolveMiniappUploadPath(photoUrl)
}

/**
 * Отправляет фото-комментарий из MAX в TG-тред: sendPhoto / sendMediaGroup
 * c reply на корень треда. Бот-токен обязателен (mtproto send-as медиа не умеет).
 * @returns id первого доставленного сообщения или null (тогда вызывающий код шлёт текст).
 */
async function deliverTelegramThreadPhotos(
  target: ThreadTarget,
  photoUrls: string[],
  caption: string,
  replyToId: number,
): Promise<number | null> {
  const files: string[] = []
  for (const url of photoUrls) {
    const abs = resolveMiniappPhotoPath(url)
    if (abs) {
      files.push(abs)
    }
  }
  if (files.length === 0) {
    return null
  }

  const buildForm = (): { form: FormData; payload: Record<string, unknown> } => {
    const form = new FormData()
    const payload: Record<string, unknown> = { chat_id: target.threadChatId }
    form.append('chat_id', String(target.threadChatId))
    form.append('reply_to_message_id', String(replyToId))
    payload.reply_to_message_id = replyToId
    if (typeof target.threadMsgId === 'number' && target.threadMsgId > 0) {
      form.append('message_thread_id', String(target.threadMsgId))
      payload.message_thread_id = target.threadMsgId
    }
    if (files.length === 1) {
      if (caption) {
        form.append('caption', caption.slice(0, 1024))
      }
      form.append('photo', fs.createReadStream(files[0]!))
      return { form, payload }
    }
    const media = files.map((file, index) => {
      const item: Record<string, unknown> = { type: 'photo', media: `attach://file${index}` }
      if (index === 0 && caption) {
        item.caption = caption.slice(0, 1024)
      }
      return item
    })
    form.append('media', JSON.stringify(media))
    for (let i = 0; i < files.length; i += 1) {
      form.append(`file${i}`, fs.createReadStream(files[i]!))
    }
    return { form, payload }
  }

  const method = files.length === 1 ? 'sendPhoto' : 'sendMediaGroup'
  const { form, payload } = buildForm()
  const data = await callTelegramBot<{
    ok: boolean
    description?: string
    result?: { message_id?: number } | Array<{ message_id?: number }>
  }>(target.token, method, payload, { chatId: target.threadChatId, method }, {
    formData: form,
    maxFloodRetries: 2,
  })
  if (!data.ok) {
    throw new Error(data.description ?? `Telegram ${method} failed`)
  }
  const result = data.result
  if (Array.isArray(result)) {
    return result[0]?.message_id ?? null
  }
  const messageId = result?.message_id
  return typeof messageId === 'number' ? messageId : null
}

function tgPayload(
  target: TgMessageTarget,
  extra: Record<string, unknown>,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    chat_id: target.chatId,
    message_id: target.messageId,
    ...extra,
  }
  if (typeof target.messageThreadId === 'number' && target.messageThreadId > 0) {
    payload.message_thread_id = target.messageThreadId
  }
  return payload
}

async function callTelegramBot<T extends { ok: boolean; description?: string }>(
  token: string,
  method: string,
  payload: Record<string, unknown>,
  logContext: Record<string, unknown>,
  options?: { formData?: FormData; maxFloodRetries?: number },
): Promise<T> {
  const data = await callTelegramBotApi<T>(token, method, payload, {
    method,
    chatId: typeof payload.chat_id === 'number' || typeof payload.chat_id === 'string'
      ? payload.chat_id
      : undefined,
  }, options?.maxFloodRetries ?? 3, options?.formData)
  if (!data.ok) {
    const description = data.description ?? ''
    logger.warn(`[telegramThreadReplySync] ${method} failed`, {
      ...logContext,
      description,
      errorKind: isInvalidTelegramMessageIdError(description)
        ? 'invalid_message_id'
        : isTelegramForbiddenError(description)
          ? 'forbidden'
          : 'other',
      suggestion: suggestActionForTelegramSyncError(description),
    })
  }
  return data
}

async function deliverTelegramThreadMessage(
  target: ThreadTarget,
  text: string,
  replyToId: number,
  useMtprotoSendAs: boolean,
  botFallbackText?: string,
): Promise<number | null> {
  if (useMtprotoSendAs && (target.sendAsMode === 'chat' || target.channelKey)) {
    try {
      const tgMsgId = await sendDiscussionMessageAsPeer(
        target.sendAsMode,
        target.threadChatId,
        target.channelKey,
        text,
        replyToId,
      )
      if (tgMsgId != null) {
        return tgMsgId
      }
      logger.warn('[telegramThreadReplySync] sendAs peer unavailable, fallback to bot', {
        chainId: target.chainId,
        sendAsMode: target.sendAsMode,
        channelKey: target.channelKey,
      })
    } catch (err: unknown) {
      const errText = extractTelegramErrorText(err)
      if (isSendAsPeerInvalidError(errText) && target.sendAsMode === 'channel') {
        try {
          const tgMsgId = await sendDiscussionMessageAsPeer(
            'chat',
            target.threadChatId,
            target.channelKey,
            text,
            replyToId,
          )
          if (tgMsgId != null) {
            logger.info('[telegramThreadReplySync] sendAs channel failed, chat mode succeeded', {
              chainId: target.chainId,
            })
            return tgMsgId
          }
        } catch (chatErr: unknown) {
          logger.warn('[telegramThreadReplySync] sendAs chat fallback failed', {
            chainId: target.chainId,
            err: chatErr,
          })
        }
      }
      logger.warn('[telegramThreadReplySync] sendAs peer failed, fallback to bot', {
        chainId: target.chainId,
        sendAsMode: target.sendAsMode,
        channelKey: target.channelKey,
        err,
        errorKind: isSendAsPeerInvalidError(errText) ? 'send_as_peer_invalid' : 'other',
        suggestion: suggestActionForTelegramSyncError(errText),
      })
    }
  }

  const botText = botFallbackText ?? text
  return sendTelegramThreadMessage(
    target.token,
    target.threadChatId,
    botText,
    replyToId,
    target.threadMsgId,
  )
}

async function sendTelegramThreadMessage(
  token: string,
  chatId: number,
  text: string,
  replyToMessageId: number,
  messageThreadId?: number,
): Promise<number | null> {
  const payload: Record<string, unknown> = {
    chat_id: chatId,
    text,
    reply_to_message_id: replyToMessageId,
  }
  if (typeof messageThreadId === 'number' && messageThreadId > 0) {
    payload.message_thread_id = messageThreadId
  }
  const data = await callTelegramBot<{
    ok: boolean
    description?: string
    result?: { message_id?: number }
  }>(token, 'sendMessage', payload, { chatId, replyToMessageId, messageThreadId })
  if (!data.ok) {
    throw new Error(data.description ?? 'Telegram sendMessage failed')
  }
  const messageId = data.result?.message_id
  return typeof messageId === 'number' ? messageId : null
}

type DeliveredThreadMessage = { messageId: number; chatId: number }

async function deliverTelegramThreadMessageWithRetry(
  messageMid: string,
  target: ThreadTarget,
  text: string,
  replyToId: number,
  useMtprotoSendAs: boolean,
  botFallbackText?: string,
): Promise<DeliveredThreadMessage | null> {
  try {
    const messageId = await deliverTelegramThreadMessage(
      target,
      text,
      replyToId,
      useMtprotoSendAs,
      botFallbackText,
    )
    return messageId == null ? null : { messageId, chatId: target.threadChatId }
  } catch (err: unknown) {
    const errText = extractTelegramErrorText(err)
    const canRefreshMapping =
      isInvalidTelegramMessageIdError(errText) || isBotNotMemberError(errText)
    if (!canRefreshMapping) {
      throw err
    }

    logger.warn('[telegramThreadReplySync] thread target rejected, refreshing mapping', {
      messageMid,
      chainId: target.chainId,
      threadChatId: target.threadChatId,
      threadMsgId: target.threadMsgId,
      replyToId,
      errText,
    })

    const refreshed = await refreshPostThreadMapping(messageMid)
    const refreshedTarget = refreshed ? resolvePostThreadTargetFromMapping(refreshed) : null
    if (!refreshedTarget) {
      throw err
    }
    if (isBotNotMemberError(errText) && refreshedTarget.threadChatId === target.threadChatId) {
      throw err
    }

    const messageId = await deliverTelegramThreadMessage(
      refreshedTarget,
      text,
      isInvalidTelegramMessageIdError(errText) ? refreshedTarget.threadMsgId : replyToId,
      useMtprotoSendAs,
      botFallbackText,
    )
    return messageId == null ? null : { messageId, chatId: refreshedTarget.threadChatId }
  }
}

async function tryEditTelegramMessageText(
  target: TgMessageTarget,
  text: string,
): Promise<boolean> {
  const data = await callTelegramBot<{ ok: boolean; description?: string }>(
    target.token,
    'editMessageText',
    tgPayload(target, { text }),
    { chatId: target.chatId, messageId: target.messageId },
  )
  return data.ok === true
}

async function tryEditTelegramMessageCaption(
  target: TgMessageTarget,
  caption: string,
): Promise<boolean> {
  const data = await callTelegramBot<{ ok: boolean; description?: string }>(
    target.token,
    'editMessageCaption',
    tgPayload(target, { caption }),
    { chatId: target.chatId, messageId: target.messageId },
  )
  return data.ok === true
}

async function tryEditTelegramMessageReplyMarkup(target: TgMessageTarget): Promise<boolean> {
  const data = await callTelegramBot<{ ok: boolean; description?: string }>(
    target.token,
    'editMessageReplyMarkup',
    tgPayload(target, {
      reply_markup: {
        inline_keyboard: [[{ text: MAX_ANSWERED_IN_MAX_MARKER, callback_data: 'max:booked' }]],
      },
    }),
    { chatId: target.chatId, messageId: target.messageId },
  )
  return data.ok === true
}

async function trySetTelegramMessageReaction(
  target: TgMessageTarget,
  emoji: string,
): Promise<boolean> {
  const data = await callTelegramBot<{ ok: boolean; description?: string }>(
    target.token,
    'setMessageReaction',
    tgPayload(target, {
      reaction: [{ type: 'emoji', emoji }],
    }),
    { chatId: target.chatId, messageId: target.messageId, emoji },
  )
  return data.ok === true
}

async function trySendBookedMarkerReply(
  token: string,
  chatId: number,
  replyToMessageId: number,
  messageThreadId?: number,
): Promise<boolean> {
  const payload: Record<string, unknown> = {
    chat_id: chatId,
    text: MAX_ANSWERED_IN_MAX_MARKER,
    reply_to_message_id: replyToMessageId,
  }
  if (typeof messageThreadId === 'number' && messageThreadId > 0) {
    payload.message_thread_id = messageThreadId
  }
  const data = await callTelegramBot<{ ok: boolean; description?: string }>(
    token,
    'sendMessage',
    payload,
    { chatId, replyToMessageId, messageThreadId },
  )
  return data.ok === true
}

async function tryEditTelegramPostBody(
  target: TgMessageTarget,
  markedText: string,
): Promise<boolean> {
  return (
    (await tryEditTelegramMessageCaption(target, markedText)) ||
    (await tryEditTelegramMessageText(target, markedText))
  )
}

/**
 * Помечает исходный комментарий в TG-треде как отвеченный в MAX.
 * @returns true если сообщение успешно помечено (edit или reaction)
 */
export async function markTelegramCommentAnsweredInMax(
  token: string,
  chatId: number,
  tgCommentId: number,
  commentText: string,
  options?: { messageThreadId?: number; commentId?: string },
): Promise<boolean> {
  if (options?.commentId) {
    const existing = commentStore.getComment(options.commentId)
    if (existing?.booked_in_max_tg) {
      return true
    }
  }

  const target: TgMessageTarget = {
    token,
    chatId,
    messageId: tgCommentId,
    messageThreadId: options?.messageThreadId,
  }

  const baseText = commentText.trim()
  if (!baseText) {
    logger.warn('[telegramThreadReplySync] empty TG message text for booked marker', {
      tgCommentId,
      chatId,
      commentId: options?.commentId ?? null,
    })
    return false
  }
  if (isTelegramCommentMarkedAnsweredInMax(baseText)) {
    if (options?.commentId) {
      commentStore.markBookedInMaxTelegram(options.commentId)
    }
    return true
  }

  const markedText = `${baseText}\n\n${MAX_ANSWERED_IN_MAX_MARKER}`

  const edited =
    (await tryEditTelegramMessageText(target, markedText)) ||
    (await tryEditTelegramMessageCaption(target, markedText))
  if (edited) {
    logger.info('[telegramThreadReplySync] marked TG comment as answered in MAX (edit)', {
      tgCommentId,
      chatId,
    })
    if (options?.commentId) {
      commentStore.markBookedInMaxTelegram(options.commentId)
    }
    return true
  }

  if (await tryEditTelegramMessageReplyMarkup(target)) {
    logger.info('[telegramThreadReplySync] marked TG comment as answered in MAX (reply markup)', {
      tgCommentId,
      chatId,
    })
    if (options?.commentId) {
      commentStore.markBookedInMaxTelegram(options.commentId)
    }
    return true
  }

  for (const emoji of ['✅', '👍', '🔒']) {
    if (await trySetTelegramMessageReaction(target, emoji)) {
      logger.info('[telegramThreadReplySync] marked TG comment as answered in MAX (reaction)', {
        tgCommentId,
        chatId,
        emoji,
      })
      if (options?.commentId) {
        commentStore.markBookedInMaxTelegram(options.commentId)
      }
      return true
    }
  }

  if (
    await trySendBookedMarkerReply(token, chatId, tgCommentId, options?.messageThreadId)
  ) {
    logger.info('[telegramThreadReplySync] marked TG comment as answered in MAX (reply marker)', {
      tgCommentId,
      chatId,
    })
    if (options?.commentId) {
      commentStore.markBookedInMaxTelegram(options.commentId)
    }
    return true
  }

  logger.warn('[telegramThreadReplySync] failed to mark TG comment as answered in MAX', {
    tgCommentId,
    chatId,
    commentId: options?.commentId ?? null,
  })
  return false
}

/**
 * Отправляет пользовательский комментарий из MAX miniapp в TG-тред.
 */
export async function syncMaxCommentToTelegramThread(
  bot: Bot,
  comment: Comment,
  post: Post,
): Promise<void> {
  // Роут «создать комментарий» и фоновый цикл могут прийти одновременно —
  // аренда в БД не даёт отправить один комментарий в Telegram дважды.
  const ran = await withSyncLease(`max-comment:${comment.comment_id}`, () =>
    syncMaxCommentToTelegramThreadLocked(bot, comment, post),
  )
  if (ran === undefined) {
    logger.debug('[telegramThreadReplySync] MAX→TG comment already being sent elsewhere', {
      commentId: comment.comment_id,
    })
  }
}

async function syncMaxCommentToTelegramThreadLocked(
  _bot: Bot,
  comment: Comment,
  post: Post,
): Promise<void> {
  const freshPost = postStore.getPost(post.post_id) ?? post
  if (isCommentSyncBlockedByBooking(freshPost, 'max')) {
    markCommentSynced(`max-comment-tg-blocked:${comment.comment_id}`)
    logger.debug('[telegramThreadReplySync] skip MAX→TG: post booked elsewhere', {
      commentId: comment.comment_id,
      postId: freshPost.post_id,
      bookedBy: freshPost.comments_booked_by,
    })
    return
  }

  await ensurePostThreadMapping(post.message_mid)

  const freshComment = commentStore.getComment(comment.comment_id) ?? comment
  if (freshComment.source === 'telegram' || freshComment.source === 'vk' || freshComment.tg_comment_id) {
    return
  }

  const target = await resolvePostThreadTarget(post.message_mid)
  if (!target) {
    const mapping = findMappingByMaxMid(post.message_mid)
    const logPayload = {
      commentId: freshComment.comment_id,
      messageMid: post.message_mid,
      chainId: mapping?.chain_id ?? null,
      tgThreadChatId: mapping?.tg_thread_chat_id ?? null,
      tgThreadMsgId: mapping?.tg_thread_msg_id ?? null,
    }
    if (!mapping) {
      logger.debug('[telegramThreadReplySync] skip MAX→TG: post not linked to Telegram', logPayload)
    } else {
      logger.warn('[telegramThreadReplySync] no thread mapping for MAX comment', logPayload)
    }
    return
  }

  if (isDiscussionChatBlocked(target.threadChatId)) {
    logger.debug('[telegramThreadReplySync] skip MAX→TG: discussion chat blocked', {
      commentId: freshComment.comment_id,
      chainId: target.chainId,
      threadChatId: target.threadChatId,
    })
    return
  }

  const body = buildMaxCommentTelegramText(freshComment)
  const photoUrls = Array.isArray(freshComment.photo_urls) ? freshComment.photo_urls : []
  if (!body && photoUrls.length === 0) {
    // Пустой комментарий нечего отправлять — раньше он вечно крутился в очереди.
    if (commentStore.markCommentUndeliverable(freshComment.comment_id)) {
      recordDeadLetter({
        direction: 'max_to_tg',
        kind: 'skipped',
        chainId: target.chainId,
        refKey: freshComment.comment_id,
        commentId: freshComment.comment_id,
        reason: 'пустой комментарий (нет ни текста, ни фото) — нечего отправлять',
      })
      logger.warn('[telegramThreadReplySync] wrote off empty MAX comment', {
        commentId: freshComment.comment_id,
        chainId: target.chainId,
      })
    }
    return
  }

  const guardKey = `max-comment:${freshComment.comment_id}`
  if (isCommentSynced(guardKey)) {
    return
  }

  try {
    let delivered: DeliveredThreadMessage | null = null
    if (photoUrls.length > 0) {
      // Фото-комментарий: сначала пробуем отправить вложения ботом (send-as медиа не умеет).
      try {
        const photoMsgId = await deliverTelegramThreadPhotos(target, photoUrls, body, target.threadMsgId)
        if (photoMsgId != null) {
          delivered = { messageId: photoMsgId, chatId: target.threadChatId }
        }
      } catch (err: unknown) {
        const errText = extractTelegramErrorText(err)
        logger.warn('[telegramThreadReplySync] photo send failed, falling back to text', {
          commentId: freshComment.comment_id,
          threadChatId: target.threadChatId,
          error: errText,
        })
      }
    }
    if (delivered == null) {
      delivered = await deliverTelegramThreadMessageWithRetry(
        post.message_mid,
        target,
        body,
        target.threadMsgId,
        false,
      )
    }
    if (delivered == null) {
      return
    }
    const tgMsgId = delivered.messageId

    markCommentSynced(tgMessageGuardKey(delivered.chatId, tgMsgId))
    markCommentSynced(guardKey)
    await persistDelivery('tg_comment_id', freshComment.comment_id, () =>
      commentStore.setTgCommentId(freshComment.comment_id, delivered.chatId, tgMsgId, body),
    )
    clearSendFailure(commentSendRetryKey('comment', freshComment.comment_id))

    await claimAndPropagateCommentsBooking(freshPost.post_id, 'max', _bot)

    logger.info('[telegramThreadReplySync] delivered MAX comment to TG thread', {
      commentId: freshComment.comment_id,
      tgMsgId,
      threadChatId: target.threadChatId,
      username: freshComment.username,
    })
  } catch (err: unknown) {
    await handleDiscussionSendForbidden(
      target,
      freshComment.comment_id,
      err,
      commentSendRetryKey('comment', freshComment.comment_id),
    )
  }
}

/**
 * Отправляет ответ администратора из MAX в TG-тред только если комментарий
 * не привязан к TG (fallback). Для MAX→TG комментариев — только правка маркера.
 */
export async function syncAdminReplyToTelegramThread(
  bot: Bot,
  comment: Comment,
  post: Post,
): Promise<void> {
  const ran = await withSyncLease(`max-reply:${comment.comment_id}`, () =>
    syncAdminReplyToTelegramThreadLocked(bot, comment, post),
  )
  if (ran === undefined) {
    logger.debug('[telegramThreadReplySync] MAX→TG admin reply already being sent elsewhere', {
      commentId: comment.comment_id,
    })
  }
}

async function syncAdminReplyToTelegramThreadLocked(
  _bot: Bot,
  comment: Comment,
  post: Post,
): Promise<void> {
  const freshPost = postStore.getPost(post.post_id) ?? post
  if (isCommentSyncBlockedByBooking(freshPost, 'max')) {
    logger.debug('[telegramThreadReplySync] skip admin MAX→TG: post booked elsewhere', {
      commentId: comment.comment_id,
      postId: freshPost.post_id,
      bookedBy: freshPost.comments_booked_by,
    })
    return
  }

  const freshComment = commentStore.getComment(comment.comment_id) ?? comment
  const maxReply = commentStore.latestMaxAdminReply(freshComment)
  if (!maxReply) {
    return
  }

  const replyText = maxReply.text.trim()
  const replyPhotoUrls = Array.isArray(maxReply.photo_urls) ? maxReply.photo_urls : []
  if (!replyText && replyPhotoUrls.length === 0) {
    return
  }

  if (freshComment.tg_thread_reply_id) {
    return
  }

  const guardKey = `max-reply:${freshComment.comment_id}:${replyText}`
  if (isCommentSynced(guardKey)) {
    return
  }

  if (freshComment.booked_in_max_tg) {
    markCommentSynced(guardKey)
    commentStore.markTelegramThreadReplyHandled(freshComment.comment_id)
    return
  }

  const target = await resolvePostThreadTarget(post.message_mid)
  if (!target) {
    const mapping = findMappingByMaxMid(post.message_mid)
    const logPayload = {
      commentId: freshComment.comment_id,
      messageMid: post.message_mid,
      chainId: mapping?.chain_id ?? null,
      tgThreadChatId: mapping?.tg_thread_chat_id ?? null,
      tgThreadMsgId: mapping?.tg_thread_msg_id ?? null,
    }
    if (!mapping) {
      logger.debug('[telegramThreadReplySync] skip admin MAX→TG: post not linked to Telegram', logPayload)
    } else {
      logger.warn('[telegramThreadReplySync] no thread mapping for post', logPayload)
    }
    return
  }

  if (isDiscussionChatBlocked(target.threadChatId)) {
    logger.debug('[telegramThreadReplySync] skip admin MAX→TG: discussion chat blocked', {
      commentId: freshComment.comment_id,
      threadChatId: target.threadChatId,
    })
    return
  }

  const { token, threadChatId } = target

  // TG→MAX / VK→MAX: ответы идут только в miniapp, в Telegram ничего не отправляем.
  if (freshComment.source === 'telegram' || freshComment.source === 'vk') {
    markCommentSynced(guardKey)
    commentStore.markTelegramThreadReplyHandled(freshComment.comment_id)
    logger.info('[telegramThreadReplySync] skipped outbound TG reply for TG-origin comment', {
      commentId: freshComment.comment_id,
    })
    return
  }

  // MAX→TG: сначала убедимся, что комментарий уже в TG-треде.
  let commentForMark = commentStore.getComment(freshComment.comment_id) ?? freshComment
  if (!commentForMark.tg_comment_id) {
    await syncMaxCommentToTelegramThread(_bot, commentForMark, post)
    commentForMark = commentStore.getComment(freshComment.comment_id) ?? commentForMark
  }

  // MAX→TG: правим исходное сообщение, текст ответа в TG не отправляем.
  if (commentForMark.tg_comment_id) {
    const tgMessageText = buildMaxCommentTelegramText(commentForMark)
    const marked = await markTelegramCommentAnsweredInMax(
      token,
      commentForMark.tg_chat_id ?? threadChatId,
      commentForMark.tg_comment_id,
      tgMessageText,
      {
        messageThreadId: target.threadMsgId,
        commentId: commentForMark.comment_id,
      },
    )
    if (marked) {
      markCommentSynced(guardKey)
      commentStore.markTelegramThreadReplyHandled(freshComment.comment_id)
      logger.info('[telegramThreadReplySync] marked MAX comment as booked in MAX (TG edit only)', {
        commentId: freshComment.comment_id,
        tgCommentId: commentForMark.tg_comment_id,
        threadChatId,
      })
    } else {
      recordSendFailure(commentSendRetryKey('reply', freshComment.comment_id))
      logger.warn('[telegramThreadReplySync] could not mark MAX comment in TG thread', {
        commentId: freshComment.comment_id,
        tgCommentId: commentForMark.tg_comment_id,
        threadChatId,
      })
    }
    return
  }

  const { threadMsgId: mappingThreadMsgId } = target
  let replyToId = mappingThreadMsgId

  try {
    let delivered: DeliveredThreadMessage | null = null
    if (replyPhotoUrls.length > 0) {
      // Ответ с фото: медиа шлёт бот (send-as peer медиа не умеет).
      try {
        const photoMsgId = await deliverTelegramThreadPhotos(
          target,
          replyPhotoUrls,
          `${MAX_REPLY_TG_PREFIX} ${replyText}`.trim(),
          replyToId,
        )
        if (photoMsgId != null) {
          delivered = { messageId: photoMsgId, chatId: target.threadChatId }
        }
      } catch (err: unknown) {
        logger.warn('[telegramThreadReplySync] admin reply photo send failed, falling back to text', {
          commentId: freshComment.comment_id,
          threadChatId: target.threadChatId,
          error: extractTelegramErrorText(err),
        })
      }
    }
    if (delivered == null) {
      delivered = await deliverTelegramThreadMessageWithRetry(
        post.message_mid,
        target,
        replyText,
        replyToId,
        true,
        `${MAX_REPLY_TG_PREFIX} ${replyText}`,
      )
    }
    if (delivered == null) {
      return
    }
    const tgMsgId = delivered.messageId

    markCommentSynced(tgMessageGuardKey(delivered.chatId, tgMsgId))
    markCommentSynced(guardKey)
    await persistDelivery('tg_thread_reply_id', freshComment.comment_id, () =>
      commentStore.setTgThreadReplyId(freshComment.comment_id, tgMsgId),
    )
    clearSendFailure(commentSendRetryKey('reply', freshComment.comment_id))

    logger.info('[telegramThreadReplySync] delivered admin reply to TG thread (fallback)', {
      commentId: freshComment.comment_id,
      tgMsgId,
      threadChatId,
      replyToId,
    })
  } catch (err: unknown) {
    await handleDiscussionSendForbidden(
      target,
      freshComment.comment_id,
      err,
      commentSendRetryKey('reply', freshComment.comment_id),
    )
  }
}

/** Токен бота и чат, где лежит TG-копия комментария из MAX. */
function resolveMirrorTarget(
  comment: Comment,
  post: Post,
): { token: string; chatId: number; messageId: number } | null {
  if (comment.source === 'telegram' || comment.source === 'vk') {
    return null
  }
  const messageId = comment.tg_comment_id
  if (typeof messageId !== 'number' || messageId <= 0) {
    return null
  }
  const mapping = findMappingByMaxMid(post.message_mid)
  if (!mapping) {
    return null
  }
  const token = resolveTelegramBotTokenForChain(mapping.chain_id)
  const chatId = comment.tg_chat_id ?? mapping.tg_thread_chat_id
  if (!token || typeof chatId !== 'number' || chatId === 0) {
    return null
  }
  return { token, chatId, messageId }
}

/** Текст TG-копии после правки в MAX (с сохранением маркера «забронирован в MAX»). */
export function buildEditedMaxCommentTelegramText(comment: Comment, newText: string): string {
  const base = formatMaxCommentForTelegram(comment.username, newText)
  return comment.booked_in_max_tg ? `${base}\n\n${MAX_ANSWERED_IN_MAX_MARKER}` : base
}

/**
 * Комментарий из MAX отредактирован в miniapp → правим его копию в TG-треде.
 * @returns true — копия обновлена (или уже актуальна) либо править нечего.
 */
export async function syncEditedMaxCommentToTelegram(comment: Comment, post: Post): Promise<boolean> {
  const done = await withSyncLease(`max-edit:${comment.comment_id}`, async () => {
    const fresh = commentStore.getComment(comment.comment_id) ?? comment
    const target = resolveMirrorTarget(fresh, post)
    if (!target) {
      return true
    }
    const newText = fresh.text.trim()
    if (!newText) {
      return true
    }
    const body = buildEditedMaxCommentTelegramText(fresh, newText)
    if (fresh.tg_message_text?.trim() === body) {
      return true
    }

    const data = await callTelegramBot<{ ok: boolean; description?: string }>(
      target.token,
      'editMessageText',
      tgPayload(
        { token: target.token, chatId: target.chatId, messageId: target.messageId },
        { text: body },
      ),
      { chatId: target.chatId, messageId: target.messageId, commentId: fresh.comment_id },
    )
    const notModified = /message is not modified/i.test(data.description ?? '')
    if (!data.ok && !notModified) {
      logger.warn('[telegramThreadReplySync] could not edit TG copy of edited MAX comment', {
        commentId: fresh.comment_id,
        chatId: target.chatId,
        description: data.description ?? null,
      })
      return false
    }
    commentStore.setTgCommentId(fresh.comment_id, target.chatId, target.messageId, body)
    logger.info('[telegramThreadReplySync] edited TG copy of MAX comment', {
      commentId: fresh.comment_id,
      chatId: target.chatId,
      tgMessageId: target.messageId,
    })
    return true
  })
  return done ?? false
}

/**
 * Комментарий из MAX удалён в miniapp → удаляем его копию в TG-треде.
 * Комментарии Telegram-происхождения в Telegram не трогаем.
 * @returns true — копии больше нет (или её не было).
 */
export async function deleteMaxCommentInTelegram(comment: Comment, post: Post): Promise<boolean> {
  const target = resolveMirrorTarget(comment, post)
  if (!target) {
    return true
  }
  const data = await callTelegramBot<{ ok: boolean; description?: string }>(
    target.token,
    'deleteMessage',
    { chat_id: target.chatId, message_id: target.messageId },
    { chatId: target.chatId, messageId: target.messageId, commentId: comment.comment_id },
  )
  if (data.ok || /message to delete not found/i.test(data.description ?? '')) {
    logger.info('[telegramThreadReplySync] deleted TG copy of removed MAX comment', {
      commentId: comment.comment_id,
      chatId: target.chatId,
      tgMessageId: target.messageId,
    })
    return true
  }
  logger.warn('[telegramThreadReplySync] could not delete TG copy of removed MAX comment', {
    commentId: comment.comment_id,
    chatId: target.chatId,
    description: data.description ?? null,
  })
  const mapping = findMappingByMaxMid(post.message_mid)
  if (mapping) {
    recordDeadLetter({
      direction: 'max_to_tg',
      kind: 'skipped',
      chainId: mapping.chain_id,
      refKey: `delete:${comment.comment_id}`,
      commentId: comment.comment_id,
      tgMessageId: target.messageId,
      discussionChatId: target.chatId,
      reason: `копия удалённого комментария осталась в Telegram: ${data.description ?? 'нет прав на удаление'}`,
    })
  }
  return false
}
