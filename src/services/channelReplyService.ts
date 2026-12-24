import type { Bot } from '@maxhub/max-bot-api'

import { logger } from '../utils/logger'
import type { Comment } from './commentStore'
import { notifyUserAboutMiniappReply, syncAdminCommentNotification } from './notificationService'
import type { Post } from './postStore'
import { syncTelegramAdminCommentNotification } from './telegramAdminNotificationService'
import { syncAdminReplyToTelegramThread } from './telegramThreadReplySync'

/**
 * Side effects of a saved channel reply: TG thread copy, admin notifications (MAX + TG)
 * and the DM to the comment author. Call after the HTTP response is sent.
 */
export async function propagateChannelReply(
  bot: Bot,
  input: {
    comment: Comment
    post: Post
    channelChatId: number
    replyText: string
    replyPhotoUrls: string[]
    logContext: string
  },
): Promise<void> {
  const { comment, post, channelChatId, logContext } = input
  const commentId = comment.comment_id

  void syncAdminReplyToTelegramThread(bot, comment, post).catch((err: unknown) => {
    logger.warn(`${logContext}: sync TG thread failed`, { commentId, err })
  })

  try {
    await syncAdminCommentNotification(bot, comment, post.post_id, channelChatId)
  } catch (err: unknown) {
    logger.warn(`${logContext}: sync admin notification failed`, { commentId, err })
  }
  try {
    await syncTelegramAdminCommentNotification({
      comment,
      postId: post.post_id,
      channelChatId,
      messageMid: post.message_mid,
    })
  } catch (err: unknown) {
    logger.warn(`${logContext}: sync TG admin notification failed`, { commentId, err })
  }

  try {
    await notifyUserAboutMiniappReply(bot, {
      userId: Number(comment.user_id),
      commentId,
      postText: post.text,
      userCommentText: comment.text,
      adminReplyText: input.replyText,
      adminReplyPhotoUrls: input.replyPhotoUrls,
      postId: post.post_id,
      channelChatId: post.chat_id,
      commentSource: comment.source,
      authorPlatform: comment.author_platform,
    })
  } catch (err: unknown) {
    logger.warn(`${logContext}: notify user failed`, { commentId, err })
  }
}
