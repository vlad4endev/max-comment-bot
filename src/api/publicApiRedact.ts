import type { TgChainRecord, VkChainRecord } from './adminPanelState'
import type { DeadLetterRow } from '../services/commentDeadLetterStore'
import type { UserIncidentRow } from '../services/userIncidentStore'

export function publicTgChain(chain: TgChainRecord): Record<string, unknown> {
  const { bot_token: _botToken, ...rest } = chain
  return {
    ...rest,
    has_bot_token: Boolean(chain.bot_token?.trim()),
  }
}

export function publicVkChain(chain: VkChainRecord): Record<string, unknown> {
  const { vk_token: _vkToken, ...rest } = chain
  return {
    ...rest,
    has_vk_token: Boolean(chain.vk_token?.trim()),
  }
}

export function publicDeadLetter(row: DeadLetterRow): Record<string, unknown> {
  const { payload: _payload, ...rest } = row
  return {
    ...rest,
    created_at: new Date(row.created_at).toISOString(),
    resolved_at: row.resolved_at ? new Date(row.resolved_at).toISOString() : null,
    has_payload: Boolean(row.payload),
  }
}

export function publicIncident(row: UserIncidentRow): Record<string, unknown> {
  return {
    id: row.id,
    source: row.source,
    route: row.route,
    user_message: row.user_message,
    raw_error: row.raw_error,
    platform: row.platform,
    chat_id: row.chat_id,
    post_id: row.post_id,
    hit_count: row.hit_count,
    status: row.status,
    first_seen_at: new Date(row.first_seen_at).toISOString(),
    last_seen_at: new Date(row.last_seen_at).toISOString(),
  }
}

export function parseQueryString(value: unknown): string | null {
  if (typeof value === 'string') {
    const t = value.trim()
    return t === '' ? null : t
  }
  if (Array.isArray(value) && typeof value[0] === 'string') {
    const t = value[0].trim()
    return t === '' ? null : t
  }
  return null
}

export function parsePositiveInt(value: unknown, fallback: number, max: number): number {
  const raw = typeof value === 'string' ? Number.parseInt(value, 10) : typeof value === 'number' ? value : NaN
  if (!Number.isInteger(raw) || raw <= 0) {
    return fallback
  }
  return Math.min(raw, max)
}

export function parseNonZeroInt(value: unknown): number | null {
  const raw = Array.isArray(value) ? value[0] : value
  const n = typeof raw === 'string' ? Number.parseInt(raw, 10) : typeof raw === 'number' ? raw : NaN
  if (!Number.isInteger(n) || n === 0) {
    return null
  }
  return n
}
