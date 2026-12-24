/**
 * tgCommentSyncService.ts
 *
 * Слушает новые сообщения из TG-треда обсуждения канала
 * и записывает их как комментарии в miniapp БД Max.
 *
 * Подключается к существующему polling-циклу tgChainForwarder.
 */

import type { Bot } from '@maxhub/max-bot-api'

import type { TgChainRecord } from '../api/adminPanelState'
import type { TgMessage } from '../forwarder/telegramReader'
import type { Comment } from './commentStore'
import { commentStore } from './commentStore'
import {
  notifyUserAboutMiniappReply,
  syncAdminCommentNotification,
} from './notificationService'
import { notifyAdminsAboutNewComment } from './commentAdminNotify'
import { syncTelegramAdminCommentNotification } from './telegramAdminNotificationService'
import { channelRegistry } from './channelRegistry'
import {
  ensureMappingFromForwarded,
  findMappingByTgMsgId,
  findMappingByThreadMsgId,
  isChannelPostSkippedForForward,
  linkThreadMessageToChannelPost,
  listRecentUnmappedForwarded,
  type PostCommentMappingRow,
} from './postCommentMappingStore'
import { postStore } from './postStore'
import type { Post } from './postStore'
import { claimAndPropagateCommentsBooking, isCommentSyncBlockedByBooking } from './commentsBookingService'
import { recordDeadLetter } from './commentDeadLetterStore'
import { ensurePostFromChannelMessage } from './channelPostActions'
import { saveTgPhotoToMiniappUploads } from './telegramCommentMedia'
import { tryBlockTelegramCommentByAntispam } from './telegramAntispamBotService'
import { resolveCanonicalChannelChatId } from './resolveChannelChatId'
import { resolveTelegramBotToken } from './resolveTelegramBotToken'
import { resolveTelegramAntispamBotToken } from './resolveTelegramAntispamBotToken'
import { isCommentSynced, markCommentSynced, tgMessageGuardKey } from '../utils/commentSyncGuard'
import { chainForwardQueueContainsMessage } from './tgChainForwardQueue'
import {
  ensurePostThreadMapping,
  resolveChannelMsgIdFromDiscussionRoot,
} from './telegramDiscussionThreadResolver'
import {
  isMaxAdminReplyInTelegram,
  isMaxCommentInTelegram,
  isTgCommentFromAdmin,
  collectCommentMappingHints,
  resolveDiscussionThreadRootMsgId,
  resolveTgCommentAuthor,
  shouldSyncTgCommentToMax,
} from '../utils/commentSyncFilter'
import { logger } from '../utils/logger'
import { TtlCache } from '../utils/ttlCache'

export function isDiscussionAutoForward(message: TgMessage): boolean {
  return Boolean(
    message.is_automatic_forward ||
      message.forward_origin?.type === 'channel' ||
      (message.sender_chat && message.forward_from_message_id != null),
  )
}

/**
 * Связывает авто-репост канала в discussion group с post_comment_mapping.
 */
export function handleDiscussionAutoForward(message: TgMessage, chainId: string): void {
  const channelMsgId =
    message.forward_origin?.message_id ?? message.forward_from_message_id ?? null
  if (channelMsgId == null) {
    return
  }
  linkThreadMessageToChannelPost(chainId, channelMsgId, message.chat.id, message.message_id)
  logger.info('[tgCommentSync] linked discussion post', {
    chainId,
    channelMsgId,
    threadMsgId: message.message_id,
    threadChatId: message.chat.id,
  })
}

function listExistingReplyTexts(comment: Comment): string[] {
  const thread =
    Array.isArray(comment.replies) && comment.replies.length > 0
      ? comment.replies
      : comment.reply?.text?.trim()
        ? [comment.reply]
        : []
  return thread.map((r) => r.text.trim()).filter(Boolean)
}

/**
 * Реплай в TG на комментарий, известный в MAX (из TG или из miniapp):
 * пометка «отвечено в Telegram» в MAX, без исходящего сообщения в TG.
 */
async function handleTgReplyToMaxComment(
  message: TgMessage,
  parentComment: Comment,
  chain: TgChainRecord,
  bot: Bot,
  maxChatId: number,
  post: Post,
  tgCommentId: number,
  isAdmin: boolean,
): Promise<void> {
  const text = (message.text || message.caption || '').trim()
  if (text && (isMaxAdminReplyInTelegram(text) || isMaxCommentInTelegram(text))) {
    markCommentSynced(tgMessageGuardKey(message.chat.id, tgCommentId))
    return
  }

  commentStore.markAnsweredInTelegram(parentComment.comment_id)

  if (!isAdmin || !text) {
    markCommentSynced(tgMessageGuardKey(message.chat.id, tgCommentId))
    logger.info('[tgCommentSync] marked MAX comment as answered in Telegram', {
      chainId: chain.id,
      tgCommentId,
      parentCommentId: parentComment.comment_id,
      parentSource: parentComment.source ?? null,
      isAdmin,
    })
    return
  }

  if (listExistingReplyTexts(parentComment).includes(text)) {
    markCommentSynced(tgMessageGuardKey(message.chat.id, tgCommentId))
    return
  }

  const channelTitle =
    channelRegistry.getChannel(maxChatId)?.title?.trim() || chain.max_title?.trim() || 'Канал'

  const updated = commentStore.addReply(
    parentComment.comment_id,
    text,
    channelTitle,
    [],
    'Telegram',
    true,
  )
  if (!updated) {
    markCommentSynced(tgMessageGuardKey(message.chat.id, tgCommentId))
    return
  }

  markCommentSynced(tgMessageGuardKey(message.chat.id, tgCommentId))
  markCommentSynced(`max-reply:${updated.comment_id}:${text}`)

  try {
    await syncAdminCommentNotification(bot, updated, post.post_id, maxChatId)
  } catch (err: unknown) {
    logger.warn('[tgCommentSync] sync MAX admin notification failed', {
      commentId: updated.comment_id,
      err,
    })
  }
  try {
    await syncTelegramAdminCommentNotification({
      comment: updated,
      postId: post.post_id,
      channelChatId: maxChatId,
      messageMid: post.message_mid,
    })
  } catch (err: unknown) {
    logger.warn('[tgCommentSync] sync TG admin notification failed', {
      commentId: updated.comment_id,
      err,
    })
  }
  try {
    await notifyUserAboutMiniappReply(bot, {
      userId: Number(updated.user_id),
      commentId: updated.comment_id,
      postText: post.text,
      userCommentText: updated.text,
      adminReplyText: text,
      postId: post.post_id,
      channelChatId: maxChatId,
      commentSource: updated.source,
      authorPlatform: updated.author_platform,
    })
  } catch (err: unknown) {
    logger.warn('[tgCommentSync] notify user about TG admin reply failed', {
      commentId: updated.comment_id,
      err,
    })
  }

  logger.info('[tgCommentSync] synced TG admin reply to MAX comment', {
    chainId: chain.id,
    tgCommentId,
    parentCommentId: parentComment.comment_id,
    parentSource: parentComment.source ?? null,
    postId: post.post_id,
  })
}

export type TgCommentHandleResult = 'ok' | 'retry' | 'skip'

/** Неудачные попытки восстановления не блокируют повтор навсегда — только на паузу. */
const RECOVERY_RETRY_PAUSE_MS = 5 * 60_000
const inboundThreadRepairTried = new TtlCache<string, true>()
const ensurePostTried = new TtlCache<string, true>()

function lookupPostCommentMapping(
  chainId: string,
  hints: { threadMsgIds: number[]; channelMsgIds: number[] },
  discussionChatId: number,
): PostCommentMappingRow | null {
  for (const threadId of hints.threadMsgIds) {
    const byThread = findMappingByThreadMsgId(chainId, threadId, discussionChatId)
    if (byThread?.max_mid) {
      return byThread
    }
  }
  for (const channelMsgId of hints.channelMsgIds) {
    const byChannel =
      findMappingByTgMsgId(chainId, channelMsgId) ??
      ensureMappingFromForwarded(chainId, channelMsgId)
    if (!byChannel?.max_mid) {
      continue
    }
    const threadMsgId = hints.threadMsgIds[0]
    if (threadMsgId) {
      linkThreadMessageToChannelPost(chainId, channelMsgId, discussionChatId, threadMsgId)
      return findMappingByTgMsgId(chainId, channelMsgId) ?? byChannel
    }
    return byChannel
  }
  return null
}

async function recoverPostCommentMapping(
  chain: TgChainRecord,
  hints: { threadMsgIds: number[]; channelMsgIds: number[] },
  discussionChatId: number,
): Promise<PostCommentMappingRow | null> {
  let mapping = lookupPostCommentMapping(chain.id, hints, discussionChatId)
  if (mapping?.max_mid) {
    return mapping
  }

  if (hints.channelMsgIds.length === 0 && hints.threadMsgIds[0]) {
    const channelMsgId = await resolveChannelMsgIdFromDiscussionRoot(
      discussionChatId,
      hints.threadMsgIds[0],
    )
    if (channelMsgId) {
      hints.channelMsgIds.push(channelMsgId)
      mapping = lookupPostCommentMapping(chain.id, hints, discussionChatId)
      if (mapping?.max_mid) {
        return mapping
      }
    }
  }

  const repairKey = `${chain.id}:${hints.threadMsgIds.join(',')}`
  if (!inboundThreadRepairTried.has(repairKey)) {
    inboundThreadRepairTried.set(repairKey, true, RECOVERY_RETRY_PAUSE_MS)
    for (const row of listRecentUnmappedForwarded(chain.id, 8)) {
      try {
        await ensurePostThreadMapping(row.maxMid)
      } catch (err: unknown) {
        logger.warn('[tgCommentSync] ensurePostThreadMapping during inbound repair failed', {
          chainId: chain.id,
          maxMid: row.maxMid,
          err,
        })
      }
    }
    mapping = lookupPostCommentMapping(chain.id, hints, discussionChatId)
  }
  return mapping
}

function resolvePostFromMapping(maxChatId: number, mapping: PostCommentMappingRow | null): Post | null {
  const maxMid = mapping?.max_mid?.trim()
  if (!maxMid) {
    return null
  }
  return (
    postStore.findPostByChannelMessage(maxChatId, maxMid) ??
    postStore.findPost(maxMid, maxChatId) ??
    postStore.findByMessageMid(maxMid)
  )
}

/**
 * Комментарий в TG discussion group → комментарий в miniapp.
 */
export async function handleTgComment(
  message: TgMessage,
  chain: TgChainRecord,
  bot: Bot,
  discussionChatId: number,
): Promise<TgCommentHandleResult> {
  if (!chain.forward_comments) {
    return 'skip'
  }

  try {
    if (!message.reply_to_message && !(typeof message.message_thread_id === 'number' && message.message_thread_id > 0)) {
      return 'skip'
    }

    const tgCommentId = message.message_id
    const threadRootMsgId = resolveDiscussionThreadRootMsgId(message)
    if (threadRootMsgId == null) {
      return 'skip'
    }

    if (isCommentSynced(tgMessageGuardKey(message.chat.id, tgCommentId))) {
      return 'ok'
    }

    if (commentStore.findCommentByTgMessage(discussionChatId, tgCommentId)) {
      return 'ok'
    }

    // Антиспам всегда здесь: отдельный TG_ANTISPAM_BOT — ускорение/параллель,
    // а при совпадении токена с forwarder'ом это единственный путь с удалением.
    if (await tryBlockTelegramCommentByAntispam(message, chain, discussionChatId, tgCommentId)) {
      return 'skip'
    }

    const hints = collectCommentMappingHints(message)
    if (hints.channelMsgIds.some((id) => isChannelPostSkippedForForward(chain.id, id))) {
      logger.info('[tgCommentSync] skip comment — channel post was not forwarded', {
        chainId: chain.id,
        tgCommentId,
        channelMsgIds: hints.channelMsgIds,
      })
      return 'skip'
    }

    const mapping = await recoverPostCommentMapping(chain, hints, discussionChatId)
    if (mapping && hints.threadMsgIds[0] && mapping.tg_msg_id) {
      linkThreadMessageToChannelPost(
        chain.id,
        mapping.tg_msg_id,
        message.chat.id,
        hints.threadMsgIds[0],
      )
    }

    const maxChatId = resolveCanonicalChannelChatId(chain.max_chat_id) ?? chain.max_chat_id
    let post = resolvePostFromMapping(maxChatId, mapping)

    const directReplyId = message.reply_to_message?.message_id ?? threadRootMsgId
    if (!post) {
      const parentComment = commentStore.findCommentByTgMessage(discussionChatId, directReplyId)
      if (parentComment) {
        post = postStore.getPost(parentComment.post_id)
      }
    }
    if (!post && mapping?.max_mid && !ensurePostTried.has(mapping.max_mid)) {
      ensurePostTried.set(mapping.max_mid, true, RECOVERY_RETRY_PAUSE_MS)
      post = await ensurePostFromChannelMessage(bot, maxChatId, mapping.max_mid)
      if (post) {
        logger.info('[tgCommentSync] recovered MAX post for inbound comment', {
          chainId: chain.id,
          tgCommentId,
          maxMid: mapping.max_mid,
          postId: post.post_id,
        })
      }
    }
    if (!post) {
      const queued = hints.channelMsgIds.some((id) =>
        chainForwardQueueContainsMessage(chain.id, id),
      )
      logger.debug('[tgCommentSync] no post mapping for thread', {
        chainId: chain.id,
        threadRootMsgId,
        tgCommentId,
        threadMsgIds: hints.threadMsgIds,
        channelMsgIds: hints.channelMsgIds,
        hasMapping: Boolean(mapping?.max_mid),
        queued,
      })
      return 'retry'
    }

    const tgToken = chain.bot_token?.trim() || resolveTelegramBotToken()
    if (!tgToken) {
      return 'retry'
    }

    const isAdmin = await isTgCommentFromAdmin(message, tgToken, chain, discussionChatId, [
      resolveTelegramAntispamBotToken(),
      resolveTelegramBotToken(),
    ].filter((t) => Boolean(t.trim())))

    // Only admin replies to a known MAX/TG comment stay as thread replies.
    // Regular users replying in the discussion are still comments — they must
    // appear in the miniapp and bump the MAX inline button count.
    if (isAdmin && directReplyId !== threadRootMsgId) {
      const parentComment = commentStore.findCommentByTgMessage(discussionChatId, directReplyId)
      if (parentComment) {
        await handleTgReplyToMaxComment(
          message,
          parentComment,
          chain,
          bot,
          maxChatId,
          post,
          tgCommentId,
          isAdmin,
        )
        return 'ok'
      }
    }

    const text = (message.text || message.caption || '').trim()
    const hasPhoto = Boolean(message.photo?.length)
    const hasMedia = Boolean(
      message.photo?.length || message.video || message.animation || message.document,
    )
    if (!text && !hasMedia) {
      return 'skip'
    }
    if (!text && !hasPhoto) {
      // Видео/документ/GIF без подписи в MAX пока не переносится — фиксируем, а не теряем молча.
      recordDeadLetter({
        direction: 'tg_to_max',
        kind: 'skipped',
        chainId: chain.id,
        refKey: `${discussionChatId}:${tgCommentId}`,
        discussionChatId,
        tgMessageId: tgCommentId,
        reason: 'комментарий-вложение без текста не переносится в MAX',
      })
      return 'skip'
    }

    if (isCommentSyncBlockedByBooking(post, 'telegram')) {
      recordDeadLetter({
        direction: 'tg_to_max',
        kind: 'skipped',
        chainId: chain.id,
        refKey: `${discussionChatId}:${tgCommentId}`,
        discussionChatId,
        tgMessageId: tgCommentId,
        reason: `обсуждение забронировано на другой платформе (${post.comments_booked_by})`,
      })
      return 'skip'
    }

    const shouldSync = await shouldSyncTgCommentToMax({
      message,
      chain,
      token: tgToken,
      discussionChatId,
      postCommentCount: post.comment_count,
      threadRootMsgId,
      commentsBookedBy: post.comments_booked_by ?? null,
      commentsBookedAt: post.comments_booked_at ?? null,
    })
    if (!shouldSync) {
      logger.debug('[tgCommentSync] skipped by filter', {
        chainId: chain.id,
        tgCommentId,
        postId: post.post_id,
      })
      return 'skip'
    }

    const { userId, username: authorName } = resolveTgCommentAuthor(
      message,
      chain,
      discussionChatId,
    )

    // Фото из TG-комментария — в хранилище миниаппа, чтобы комментарий-фото
    // появился в MAX (раньше переносился только текст). Качаем после резолва
    // поста, чтобы ретраи «нет маппинга» не дублировали файлы.
    const photoUrls: string[] = []
    if (hasPhoto && message.photo?.length) {
      const largest = message.photo[message.photo.length - 1]!
      const url = await saveTgPhotoToMiniappUploads(tgToken, largest.file_id)
      if (url) {
        photoUrls.push(url)
      }
    }
    if (!text && photoUrls.length === 0) {
      recordDeadLetter({
        direction: 'tg_to_max',
        kind: 'skipped',
        chainId: chain.id,
        refKey: `${discussionChatId}:${tgCommentId}`,
        discussionChatId,
        tgMessageId: tgCommentId,
        reason: 'фото комментария не удалось скачать из Telegram',
      })
      return 'skip'
    }

    const { comment: saved, created } = commentStore.saveTelegramThreadCommentIfNew(
      {
        post_id: post.post_id,
        user_id: userId,
        username: authorName,
        text,
        ...(photoUrls.length > 0 ? { photo_urls: photoUrls } : {}),
      },
      tgCommentId,
      discussionChatId,
    )

    markCommentSynced(`max:${saved.comment_id}`)
    markCommentSynced(tgMessageGuardKey(message.chat.id, tgCommentId))

    if (!created) {
      // Параллельный обработчик (polling + webhook) уже сохранил этот комментарий —
      // счётчик и уведомления не дублируем.
      logger.debug('[tgCommentSync] duplicate TG comment ignored', {
        chainId: chain.id,
        tgCommentId,
        commentId: saved.comment_id,
      })
      return 'ok'
    }

    const newCount = postStore.incrementCommentCount(post.post_id)
    const claimed = await claimAndPropagateCommentsBooking(post.post_id, 'telegram', bot)
    if (claimed) {
      logger.info('[tgCommentSync] post booked by Telegram (cross-platform markers applied)', {
        chainId: chain.id,
        postId: post.post_id,
        tgCommentId,
      })
    } else if (newCount !== null) {
      const updatedPost = postStore.getPost(post.post_id)
      if (updatedPost) {
        await postStore.updateButtonCaption(bot, updatedPost).catch((err: unknown) => {
          logger.warn('[tgCommentSync] updateButtonCaption failed', {
            commentId: saved.comment_id,
            postId: post.post_id,
            err,
          })
        })
      }
    }

    const channelTitle =
      channelRegistry.getChannel(maxChatId)?.title?.trim() || chain.max_title?.trim() || 'Канал'
    try {
      await notifyAdminsAboutNewComment(bot, {
        commentId: saved.comment_id,
        channelChatId: maxChatId,
        postText: post.text,
        channelTitle,
        username: authorName,
        commentText: text,
        commentPhotoUrls: photoUrls,
        postId: post.post_id,
        messageMid: post.message_mid,
      })
    } catch (err: unknown) {
      logger.warn('[tgCommentSync] notify admins failed', {
        commentId: saved.comment_id,
        err,
      })
    }

    logger.info('[tgCommentSync] synced TG comment to miniapp', {
      chainId: chain.id,
      tgCommentId,
      commentId: saved.comment_id,
      postId: post.post_id,
    })
    return 'ok'
  } catch (err: unknown) {
    logger.error('[tgCommentSync] unhandled error', err)
    return 'retry'
  }
}

