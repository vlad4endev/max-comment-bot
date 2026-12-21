import type { Bot } from '@maxhub/max-bot-api'

import { logger } from '../utils/logger'
import type { Comment } from './commentStore'
import { commentStore } from './commentStore'
import { syncAdminCommentNotification } from './notificationService'
import type { Post } from './postStore'
import { postStore } from './postStore'
import { syncTelegramAdminCommentNotification } from './telegramAdminNotificationService'
import { deleteMaxCommentInTelegram } from './telegramThreadReplySync'

/**
 * Removes a comment and its copies: Telegram thread message, admin notifications, post button counter.
 * Returns the new comment count of the post, or `undefined` when the comment did not exist.
 */
export async function deleteChannelComment(
  bot: Bot,
  input: { commentId: string; post: Post; chatId: number },
): Promise<{ commentCount: number | null } | undefined> {
  const removed = commentStore.deleteComment(input.commentId)
  if (!removed) {
    return undefined
  }
  void deleteMaxCommentInTelegram(removed, input.post).catch((err: unknown) => {
    logger.warn('channel comment delete: TG copy delete failed', { commentId: input.commentId, err })
  })
  try {
    await syncTelegramAdminCommentNotification({
      comment: removed,
      postId: input.post.post_id,
      channelChatId: input.chatId,
      messageMid: input.post.message_mid,
      deleted: true,
    })
  } catch (err: unknown) {
    logger.warn('channel comment delete: sync TG admin notification failed', { commentId: input.commentId, err })
  }
  const commentCount = postStore.decrementCommentCount(input.post.post_id)
  if (commentCount !== null) {
    const updatedPost = postStore.getPost(input.post.post_id)
    if (updatedPost) {
      void postStore.updateButtonCaption(bot, updatedPost).catch((err: unknown) => {
        logger.warn('channel comment delete: updateButtonCaption failed', { postId: input.post.post_id, err })
      })
    }
  }
  return { commentCount }
}

/** Drops the latest channel reply and refreshes admin notifications. Returns the updated comment or null. */
export async function deleteChannelReply(
  bot: Bot,
  input: { commentId: string; postId: string; chatId: number },
): Promise<Comment | null> {
  const updated = commentStore.deleteReply(input.commentId)
  if (!updated) {
    return null
  }
  try {
    await syncAdminCommentNotification(bot, updated, input.postId, input.chatId)
  } catch (err: unknown) {
    logger.warn('channel reply delete: sync admin notification failed', { commentId: input.commentId, err })
  }
  return updated
}
