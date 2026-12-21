import type { Bot } from '@maxhub/max-bot-api'

import { logger } from '../utils/logger'
import type { Comment } from './commentStore'
import { commentStore } from './commentStore'
import { notifyUserAboutMiniappReply, syncAdminCommentNotification } from './notificationService'
import type { Post } from './postStore'
import { postStore } from './postStore'
import { syncTelegramAdminCommentNotification } from './telegramAdminNotificationService'
import { deleteMaxCommentInTelegram, syncAdminReplyToTelegramThread } from './telegramThreadReplySync'

/** Copies a fresh channel reply to Telegram, refreshes admin notifications and notifies the author. Never throws. */
export async function runChannelReplySideEffects(
  bot: Bot,
  input: { updated: Comment; post: Post; chatId: number; adminText: string; photoUrls: string[] },
): Promise<void> {
  const { updated, post, chatId } = input
  const commentId = updated.comment_id
  void syncAdminReplyToTelegramThread(bot, updated, post).catch((err: unknown) => {
    logger.warn('channel reply: sync TG thread failed', { commentId, err })
  })
  try {
    await syncAdminCommentNotification(bot, updated, post.post_id, chatId)
  } catch (err: unknown) {
    logger.warn('channel reply: sync admin notification failed', { commentId, err })
  }
  try {
    await syncTelegramAdminCommentNotification({
      comment: updated,
      postId: post.post_id,
      channelChatId: chatId,
      messageMid: post.message_mid,
    })
  } catch (err: unknown) {
    logger.warn('channel reply: sync TG admin notification failed', { commentId, err })
  }
  void notifyUserAboutMiniappReply(bot, {
    userId: Number(updated.user_id),
    commentId,
    postText: post.text,
    userCommentText: updated.text,
    adminReplyText: input.adminText,
    adminReplyPhotoUrls: input.photoUrls,
    postId: post.post_id,
    channelChatId: chatId,
  }).catch((err: unknown) => {
    logger.warn('channel reply: notify user failed', { commentId, err })
  })
}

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
