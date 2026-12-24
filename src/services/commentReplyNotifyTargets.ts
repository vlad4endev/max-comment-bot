import type { Comment } from './commentStore'

export interface CommentAuthorNotifyTargets {
  maxUserId: number | null
  telegramUserId: number | null
}

function parseNotifyUserId(value: number): number | null {
  const userId = Number(value)
  if (!Number.isInteger(userId) || userId <= 0) {
    return null
  }
  return userId
}

/**
 * Кому слать ответ канала: MAX-автору — в MAX, автору из Telegram — в Telegram.
 * Если основной канал недоступен, доставка пробует связанный аккаунт.
 */
export function resolveCommentAuthorNotifyTargets(input: {
  userId: number
  source?: Comment['source']
  authorPlatform?: Comment['author_platform']
}): CommentAuthorNotifyTargets {
  const userId = parseNotifyUserId(input.userId)
  if (userId === null) {
    return { maxUserId: null, telegramUserId: null }
  }

  const telegramAuthor = input.source === 'telegram' || input.authorPlatform === 'telegram'
  if (telegramAuthor) {
    return { maxUserId: null, telegramUserId: userId }
  }
  if (input.source === 'vk') {
    return { maxUserId: null, telegramUserId: null }
  }
  return { maxUserId: userId, telegramUserId: null }
}
