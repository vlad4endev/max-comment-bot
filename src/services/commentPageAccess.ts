/**
 * Кто не должен открывать страницу комментариев.
 * Решение намеренно без текста «вас ограничили»: клиент просто не показывает ленту.
 */

export interface CommentPageAccessInput {
  userIds: readonly number[]
  disabledUserIds: readonly number[]
  antispamRestrictedUserIds: readonly number[]
  blacklistUserIds: readonly number[]
  whitelistUserIds: readonly number[]
  /** Админ канала: антиспам его не закрывает, явное «Ограничить» в панели — закрывает. */
  channelAdmin: boolean
}

function positiveIds(ids: readonly number[]): number[] {
  const out: number[] = []
  for (const id of ids) {
    if (typeof id === 'number' && Number.isInteger(id) && id > 0 && !out.includes(id)) {
      out.push(id)
    }
  }
  return out
}

export function isCommentPageDenied(input: CommentPageAccessInput): boolean {
  const ids = positiveIds(input.userIds)
  if (ids.length === 0) {
    return false
  }
  const disabled = new Set(positiveIds(input.disabledUserIds))
  if (ids.some((id) => disabled.has(id))) {
    return true
  }
  if (input.channelAdmin) {
    return false
  }
  const whitelist = new Set(positiveIds(input.whitelistUserIds))
  if (ids.some((id) => whitelist.has(id))) {
    return false
  }
  const blocked = new Set([
    ...positiveIds(input.antispamRestrictedUserIds),
    ...positiveIds(input.blacklistUserIds),
  ])
  return ids.some((id) => blocked.has(id))
}
