import type Database from 'better-sqlite3'

import { getDb } from '../db/database'

/** Chat ids are stored as absolute values so MAX id sign variants map to one row. */
function key(channelChatId: number): number {
  return Math.abs(channelChatId)
}

export interface ChannelUserBan {
  user_id: number
  banned_by: number | null
  reason: string | null
  created_at: string
}

/**
 * Users blocked from commenting in one channel by its admins (channel cabinet).
 * Unlike {@link disabledAdminStore} the block is scoped to a single channel.
 */
export class ChannelUserBanStore {
  constructor(private readonly db: () => Database.Database = getDb) {}

  isBanned(channelChatId: number, userId: number): boolean {
    const row = this.db()
      .prepare('SELECT 1 AS ok FROM channel_user_bans WHERE channel_chat_id = ? AND user_id = ?')
      .get(key(channelChatId), userId) as { ok: number } | undefined
    return row !== undefined
  }

  ban(channelChatId: number, userId: number, bannedBy: number | null, reason?: string | null): void {
    const trimmed = typeof reason === 'string' ? reason.trim().slice(0, 500) : ''
    this.db()
      .prepare(
        `INSERT INTO channel_user_bans (channel_chat_id, user_id, banned_by, reason, created_at)
         VALUES (?, ?, ?, ?, datetime('now'))
         ON CONFLICT(channel_chat_id, user_id) DO UPDATE SET
           banned_by = excluded.banned_by,
           reason = excluded.reason`,
      )
      .run(key(channelChatId), userId, bannedBy, trimmed || null)
  }

  unban(channelChatId: number, userId: number): boolean {
    const r = this.db()
      .prepare('DELETE FROM channel_user_bans WHERE channel_chat_id = ? AND user_id = ?')
      .run(key(channelChatId), userId)
    return r.changes > 0
  }

  listForChannel(channelChatId: number): ChannelUserBan[] {
    return this.db()
      .prepare(
        `SELECT user_id, banned_by, reason, created_at FROM channel_user_bans
         WHERE channel_chat_id = ? ORDER BY created_at DESC`,
      )
      .all(key(channelChatId)) as ChannelUserBan[]
  }

  removeChannel(channelChatId: number): void {
    this.db().prepare('DELETE FROM channel_user_bans WHERE channel_chat_id = ?').run(key(channelChatId))
  }
}

export const channelUserBanStore = new ChannelUserBanStore()
