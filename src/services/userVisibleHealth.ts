/**
 * Сводка «людям сейчас плохо» для /health/ready и редкого напоминания оператору.
 * Не меняет GET /health и не перезапускает процесс.
 */

import { sendAdminAlert } from '../utils/alertService'
import { logger } from '../utils/logger'
import { getChainTransferHealthSnapshot } from './chainTransferHealth'
import { getTelegramHealthSnapshot } from './telegramHealthService'
import { listOpenUserIncidentsUpdatedSince } from './userIncidentStore'
import { evaluateReady, type ReadyVerdict } from './userVisibleReady'

export type UserVisibleReady = {
  ok: boolean
  reasons: string[]
  checked_at: string
  chain_critical: boolean
}

const READY_CACHE_MS = 15_000
const MONITOR_FIRST_DELAY_MS = 2 * 60_000
const MONITOR_INTERVAL_MS = 5 * 60_000
const DIGEST_WINDOW_MS = 15 * 60_000

let cached: { at: number; value: UserVisibleReady } | null = null
let criticalStreak = 0
let firstTimer: ReturnType<typeof setTimeout> | null = null
let intervalTimer: ReturnType<typeof setInterval> | null = null

function readChain(): { health: 'ok' | 'attention' | 'critical' | null; label: string | null } {
  try {
    const snap = getChainTransferHealthSnapshot()
    return { health: snap.health, label: snap.health_label }
  } catch (err: unknown) {
    logger.warn('[userVisibleHealth] снимок цепочек не прочитался', err)
    return { health: null, label: null }
  }
}

export function getUserVisibleReady(): UserVisibleReady {
  const now = Date.now()
  if (cached && now - cached.at < READY_CACHE_MS) {
    return cached.value
  }
  const chain = readChain()
  const telegram = getTelegramHealthSnapshot()
  let verdict: ReadyVerdict
  try {
    verdict = evaluateReady({
      uptimeSec: process.uptime(),
      chainHealth: chain.health,
      chainLabel: chain.label,
      telegramHasToken: telegram.has_token,
      telegramApiOk: telegram.api_ok,
      telegramCheckedAtMs: Date.parse(telegram.checked_at) || 0,
      nowMs: now,
    })
  } catch (err: unknown) {
    logger.warn('[userVisibleHealth] оценка готовности не выполнилась', err)
    verdict = {
      ok: false,
      reasons: ['Не удалось проверить готовность'],
      chainCritical: false,
    }
  }
  const value: UserVisibleReady = {
    ok: verdict.ok,
    reasons: verdict.reasons,
    checked_at: new Date(now).toISOString(),
    chain_critical: verdict.chainCritical,
  }
  cached = { at: now, value }
  return value
}

function incidentLine(row: {
  source: string
  hit_count: number
  route: string | null
  user_message: string | null
  raw_error: string | null
}): string {
  const where = row.source === 'miniapp' ? 'миниприложение' : row.source === 'api' ? 'API' : row.source === 'bot' ? 'бот' : row.source
  const text = (row.user_message || row.raw_error || 'без текста').replace(/\s+/g, ' ').slice(0, 140)
  const route = row.route ? ` · ${row.route}` : ''
  return `${where} · ${row.hit_count}×${route}: ${text}`
}

function tick(): void {
  try {
    cached = null
    const ready = getUserVisibleReady()
    if (ready.chain_critical) {
      criticalStreak += 1
      if (criticalStreak >= 2) {
        void sendAdminAlert(
          'chain_health_critical',
          ready.reasons[0] || 'Перенос постов не работает',
          { reasons: ready.reasons.slice(0, 4) },
        ).catch(() => {
          /* напоминание не должно ронять таймер */
        })
      }
    } else {
      criticalStreak = 0
    }

    const since = Date.now() - DIGEST_WINDOW_MS
    const recent = listOpenUserIncidentsUpdatedSince(since, 5)
    const repeated = recent.filter((row) => row.hit_count >= 2)
    if (repeated.length === 0 && recent.length < 3) {
      return
    }
    const lines = recent.slice(0, 3).map(incidentLine)
    void sendAdminAlert(
      'user_visible_digest',
      `Пользователи снова упираются в сбои (${recent.length}).\n${lines.join('\n')}\nАдминка → Журнал, блок «Сбои у пользователей».`,
      { types: recent.length },
    ).catch(() => {
      /* то же */
    })
  } catch (err: unknown) {
    logger.warn('[userVisibleHealth] тик мониторинга не выполнился', err)
  }
}

export function startUserVisibleHealthMonitor(): void {
  if (firstTimer || intervalTimer) {
    return
  }
  firstTimer = setTimeout(() => {
    firstTimer = null
    tick()
    intervalTimer = setInterval(tick, MONITOR_INTERVAL_MS)
    intervalTimer.unref?.()
  }, MONITOR_FIRST_DELAY_MS)
  firstTimer.unref?.()
  logger.info('[userVisibleHealth] мониторинг пользовательских сбоев запущен', {
    firstDelayMs: MONITOR_FIRST_DELAY_MS,
    intervalMs: MONITOR_INTERVAL_MS,
  })
}

export function stopUserVisibleHealthMonitor(): void {
  if (firstTimer) {
    clearTimeout(firstTimer)
    firstTimer = null
  }
  if (intervalTimer) {
    clearInterval(intervalTimer)
    intervalTimer = null
  }
  criticalStreak = 0
  cached = null
}
