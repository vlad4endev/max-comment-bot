import type Database from 'better-sqlite3'

import { getDb } from '../db/database'

/** Chat ids are stored as absolute values so MAX id sign variants map to one row. */
function key(channelChatId: number): number {
  return Math.abs(channelChatId)
}

/**
 * Delegated rights of channel admins, granted by the bot operator in the admin panel.
 * `can_manage_admins`: the admin sees the channel's admin list in the Mini App and can invite new admins.
 */
export class ChannelAdminPermissionStore {
  constructor(private readonly db: () => Database.Database = getDb) {}

  canManageAdmins(channelChatId: number, userId: number): boolean {
    const row = this.db()
      .prepare(
        'SELECT can_manage_admins AS v FROM channel_admin_permissions WHERE channel_chat_id = ? AND user_id = ?',
      )
      .get(key(channelChatId), userId) as { v: number } | undefined
    return row?.v === 1
  }

  setCanManageAdmins(channelChatId: number, userId: number, allowed: boolean, grantedBy?: number | null): void {
    this.db()
      .prepare(
        `INSERT INTO channel_admin_permissions (channel_chat_id, user_id, can_manage_admins, granted_by, updated_at)
         VALUES (?, ?, ?, ?, datetime('now'))
         ON CONFLICT(channel_chat_id, user_id) DO UPDATE SET
           can_manage_admins = excluded.can_manage_admins,
           granted_by = excluded.granted_by,
           updated_at = excluded.updated_at`,
      )
      .run(key(channelChatId), userId, allowed ? 1 : 0, grantedBy ?? null)
  }

  listManagerIds(channelChatId: number): number[] {
    const rows = this.db()
      .prepare(
        'SELECT user_id FROM channel_admin_permissions WHERE channel_chat_id = ? AND can_manage_admins = 1',
      )
      .all(key(channelChatId)) as Array<{ user_id: number }>
    return rows.map((r) => r.user_id)
  }

  removeChannel(channelChatId: number): void {
    this.db().prepare('DELETE FROM channel_admin_permissions WHERE channel_chat_id = ?').run(key(channelChatId))
  }
}

export const channelAdminPermissionStore = new ChannelAdminPermissionStore()
