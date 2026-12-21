import type { Bot } from '@maxhub/max-bot-api'

import { config } from '../config'
import { cacheGetOrCompute } from '../cache/tieredCache'
import { channelAdminPermissionStore } from './channelAdminPermissionStore'
import { channelSubscriberSnapshotStore } from './channelSubscriberSnapshotStore'

const CHANNEL_OWNER_TTL_SEC = 300

/** True when the user created (owns) the MAX channel. Snapshot first, live membership as fallback. */
export async function isUserOwnerOfChannel(bot: Bot, channelChatId: number, userId: number): Promise<boolean> {
  const targetAbs = Math.abs(channelChatId)
  const fromSnapshot = channelSubscriberSnapshotStore
    .listMembersForUser(userId)
    .find((m) => Math.abs(m.channel_chat_id) === targetAbs)
  if (fromSnapshot?.is_owner) {
    return true
  }
  return cacheGetOrCompute(`miniapp:channel-owner:${targetAbs}:${userId}`, CHANNEL_OWNER_TTL_SEC, async () => {
    try {
      const { members } = await bot.api.getChatMembers(channelChatId, { user_ids: [userId] })
      return members.find((m) => m.user_id === userId)?.is_owner === true
    } catch {
      return false
    }
  })
}

export interface ChannelAdminAccess {
  owner: boolean
  canManageAdmins: boolean
}

/** Owner (or bot operator) manages admins freely; other admins need the right granted in the admin panel. */
export async function resolveChannelAdminAccess(
  bot: Bot,
  channelChatId: number,
  userId: number,
): Promise<ChannelAdminAccess> {
  const owner =
    userId === config.ownerUserId || (await isUserOwnerOfChannel(bot, channelChatId, userId))
  return {
    owner,
    canManageAdmins: owner || channelAdminPermissionStore.canManageAdmins(channelChatId, userId),
  }
}
