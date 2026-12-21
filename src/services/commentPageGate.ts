import { logger } from '../utils/logger'
import { profilePairingForPlatformUser } from './channelLinkAdminTeamSync'
import { isCommentPageDenied } from './commentPageAccess'
import { disabledAdminStore } from './disabledAdminStore'
import { getAntispamEngineSync, isAntispamRestrictedUserSync } from './antispamStore'

/** Сам id и привязанный аккаунт MAX/Telegram, чтобы ограничение действовало в обоих клиентах. */
export function expandCommentAccessUserIds(userId: number, isTelegram: boolean): number[] {
  const ids = new Set<number>()
  if (Number.isInteger(userId) && userId > 0) {
    ids.add(userId)
  }
  try {
    const pairing = profilePairingForPlatformUser(isTelegram ? 'telegram' : 'max', userId)
    if (pairing.max_user_id) {
      ids.add(pairing.max_user_id)
    }
    if (pairing.tg_user_id) {
      ids.add(pairing.tg_user_id)
    }
  } catch (err: unknown) {
    logger.warn('comment page access: pairing lookup failed', { userId, err })
  }
  return [...ids]
}

export function isCommentPageDeniedForUsers(userIds: readonly number[], channelAdmin: boolean): boolean {
  const disabledUserIds: number[] = []
  for (const id of userIds) {
    if (disabledAdminStore.isDisabled(id)) {
      disabledUserIds.push(id)
    }
  }

  let antispamRestrictedUserIds: number[] = []
  let blacklistUserIds: number[] = []
  let whitelistUserIds: number[] = []
  try {
    const engine = getAntispamEngineSync()
    blacklistUserIds = engine.blacklist_user_ids
    whitelistUserIds = engine.whitelist_user_ids
    antispamRestrictedUserIds = userIds.filter((id) => isAntispamRestrictedUserSync(id))
  } catch (err: unknown) {
    logger.warn('comment page access: antispam lookup failed', { err })
  }

  return isCommentPageDenied({
    userIds,
    disabledUserIds,
    antispamRestrictedUserIds,
    blacklistUserIds,
    whitelistUserIds,
    channelAdmin,
  })
}
