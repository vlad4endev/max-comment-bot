import { getDb } from '../db/database'
import { logger } from '../utils/logger'

export interface UserState {
  mode: 'idle' | 'commenting' | 'replying'
  /** Если mode === 'commenting' */
  postId?: string
  /** Если mode === 'replying' */
  replyToUserId?: number
  createdAt: Date
}

const CLEANUP_INTERVAL_MS = 5 * 60 * 1000
const STATE_MAX_AGE_MS = 30 * 60 * 1000

/**
 * Conversation state keyed by {@link chatId} then {@link userId} so users in different chats never share state.
 */
export class StateManager {
  private readonly states = new Map<number, Map<number, UserState>>()
  private cleanupTimer: ReturnType<typeof setInterval> | null = null

  /**
   * Maps MAX user id → private dialog `chat_id` where the user opened the bot (`bot_started`).
   * Used to DM the user during onboarding when `bot_added` does not include a reliable inviter.
   */
  private readonly userPrivateChatIdByUserId = new Map<number, number>()
  private privateChatsLoaded = false

  /**
   * Channel `chat_id` values where the bot was added but is not yet admin/owner — awaiting rights or `/connect`.
   */
  private readonly pendingAdminChannelIds = new Set<number>()

  constructor() {
    this.cleanupTimer = setInterval(() => {
      this.runCleanup()
    }, CLEANUP_INTERVAL_MS)
  }

  /**
   * Stores state for a user within a specific chat.
   */
  setState(chatId: number, userId: number, state: UserState): void {
    let inner = this.states.get(chatId)
    if (!inner) {
      inner = new Map()
      this.states.set(chatId, inner)
    }
    inner.set(userId, state)
  }

  /**
   * Returns state for a user in a chat, if any.
   */
  getState(chatId: number, userId: number): UserState | undefined {
    return this.states.get(chatId)?.get(userId)
  }

  /**
   * Deletes state for a user in a chat.
   */
  deleteState(chatId: number, userId: number): void {
    const inner = this.states.get(chatId)
    if (!inner) {
      return
    }
    inner.delete(userId)
    if (inner.size === 0) {
      this.states.delete(chatId)
    }
  }

  /**
   * Whether the user has an active state entry in the chat.
   */
  hasState(chatId: number, userId: number): boolean {
    return this.states.get(chatId)?.has(userId) ?? false
  }

  /**
   * Counts active state rows for a chat (for diagnostics / commands).
   */
  countStatesInChat(chatId: number): number {
    return this.states.get(chatId)?.size ?? 0
  }

  /**
   * Remembers the user's private chat id after `bot_started` so the bot can DM them later.
   */
  setUserPrivateChatId(userId: number, privateChatId: number): void {
    if (!Number.isInteger(userId) || userId <= 0 || !Number.isInteger(privateChatId) || privateChatId === 0) {
      return
    }
    this.ensurePrivateChatsLoaded()
    this.userPrivateChatIdByUserId.set(userId, privateChatId)
    try {
      getDb()
        .prepare(
          `INSERT INTO user_private_chats (user_id, chat_id, updated_at)
           VALUES (?, ?, datetime('now'))
           ON CONFLICT(user_id) DO UPDATE SET chat_id = excluded.chat_id, updated_at = excluded.updated_at`,
        )
        .run(userId, privateChatId)
    } catch (err: unknown) {
      logger.warn('stateManager: persist private chat id failed', { userId, privateChatId, err })
    }
  }

  /**
   * Returns the private dialog chat id previously stored for this user, if any.
   */
  getUserPrivateChatId(userId: number): number | undefined {
    this.ensurePrivateChatsLoaded()
    return this.userPrivateChatIdByUserId.get(userId)
  }

  /**
   * Removes remembered private dialog chat id for this user.
   */
  clearUserPrivateChatId(userId: number): void {
    this.ensurePrivateChatsLoaded()
    this.userPrivateChatIdByUserId.delete(userId)
    try {
      getDb().prepare('DELETE FROM user_private_chats WHERE user_id = ?').run(userId)
    } catch (err: unknown) {
      logger.warn('stateManager: delete private chat id failed', { userId, err })
    }
  }

  private ensurePrivateChatsLoaded(): void {
    if (this.privateChatsLoaded) {
      return
    }
    this.privateChatsLoaded = true
    try {
      const rows = getDb()
        .prepare('SELECT user_id, chat_id FROM user_private_chats')
        .all() as Array<{ user_id: number; chat_id: number }>
      for (const row of rows) {
        if (Number.isInteger(row.user_id) && row.user_id > 0 && Number.isInteger(row.chat_id) && row.chat_id !== 0) {
          this.userPrivateChatIdByUserId.set(row.user_id, row.chat_id)
        }
      }
    } catch (err: unknown) {
      logger.warn('stateManager: load private chat ids failed', { err })
    }
  }

  /**
   * Deletes all transient conversation states for this user across every chat.
   */
  clearAllStatesForUser(userId: number): void {
    for (const [chatId, inner] of this.states) {
      inner.delete(userId)
      if (inner.size === 0) {
        this.states.delete(chatId)
      }
    }
  }

  /**
   * Marks a channel as waiting for admin rights (or manual `/connect` after rights are granted).
   */
  markChannelPendingAdminRights(channelChatId: number): void {
    this.pendingAdminChannelIds.add(channelChatId)
  }

  /**
   * Clears the pending-admin marker when the channel is registered or no longer relevant.
   */
  clearChannelPendingAdminRights(channelChatId: number): void {
    this.pendingAdminChannelIds.delete(channelChatId)
  }

  /**
   * Whether the channel is still waiting for admin rights / activation.
   */
  isChannelPendingAdminRights(channelChatId: number): boolean {
    return this.pendingAdminChannelIds.has(channelChatId)
  }

  /**
   * Snapshot of all channel ids pending admin-based registration (for `/connect` sweep).
   */
  getPendingAdminChannelIds(): number[] {
    return [...this.pendingAdminChannelIds]
  }

  /**
   * Удаляет все transient-состояния в чате (комментирование, ответы и т.д.).
   */
  clearAllStatesInChat(chatId: number): void {
    this.states.delete(chatId)
  }

  /** userId → channelChatId: ожидание подтверждения join из deep link. */
  private readonly pendingAdminJoinByUserId = new Map<number, number>()

  setPendingAdminJoin(userId: number, channelChatId: number): void {
    this.pendingAdminJoinByUserId.set(userId, channelChatId)
  }

  getPendingAdminJoin(userId: number): number | undefined {
    return this.pendingAdminJoinByUserId.get(userId)
  }

  clearPendingAdminJoinForUser(userId: number): void {
    this.pendingAdminJoinByUserId.delete(userId)
  }

  clearPendingAdminJoinsForChannel(channelChatId: number): void {
    const targetAbs = Math.abs(channelChatId)
    for (const [userId, ch] of this.pendingAdminJoinByUserId) {
      if (Math.abs(ch) === targetAbs) {
        this.pendingAdminJoinByUserId.delete(userId)
      }
    }
  }

  /** user_id, ожидающие подтверждения join к этому каналу. */
  getUserIdsPendingJoinToChannel(channelChatId: number): number[] {
    const targetAbs = Math.abs(channelChatId)
    const out: number[] = []
    for (const [userId, ch] of this.pendingAdminJoinByUserId) {
      if (Math.abs(ch) === targetAbs) {
        out.push(userId)
      }
    }
    return out
  }

  destroy(): void {
    if (this.cleanupTimer !== null) {
      clearInterval(this.cleanupTimer)
      this.cleanupTimer = null
    }
  }

  private runCleanup(): void {
    const now = Date.now()
    for (const [chatId, inner] of this.states) {
      for (const [userId, state] of inner) {
        const createdAt = new Date(state.createdAt)
        if (now - createdAt.getTime() > STATE_MAX_AGE_MS) {
          inner.delete(userId)
          logger.debug('StateManager: удалено устаревшее состояние пользователя', {
            chatId,
            userId,
            mode: state.mode,
            createdAt,
          })
        }
      }
      if (inner.size === 0) {
        this.states.delete(chatId)
      }
    }
  }
}

export const stateManager = new StateManager()
