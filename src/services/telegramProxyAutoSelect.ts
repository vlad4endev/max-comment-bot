import { logger } from '../utils/logger'
import {
  applyTelegramProxyRuntime,
  ensureTelegramProxyRuntime,
  getTelegramProxyApplyError,
  isTelegramProxyRequired,
  setTelegramProxyRecoveryHandler,
  setTelegramProxyWatchdogHandler,
} from '../utils/telegramProxyRuntime'
import { isMainTunnelRunning } from './telegramProxyTunnel'
import { probeAllTelegramProxies, probeProxyRecord } from './telegramProxyHealth'
import { telegramProxyStore, type TelegramProxyRecord } from './telegramProxyStore'
import {
  ACTIVE_FAILS_BEFORE_FAILOVER,
  activeNeedsFailover,
  decideAutoSwitch,
  failoverCandidates,
  type AutoSwitchReason,
} from './telegramProxySelect'

const ACTIVE_PROBE_MAX_AGE_MS = 25_000
const STANDBY_SCAN_MS = 180_000
const STARTUP_SCAN_DELAY_MS = 6_000

let loopLock: Promise<void> = Promise.resolve()
let startupTimer: ReturnType<typeof setTimeout> | null = null
let lastStandbyScanAt = 0
let lastActiveProbeAt = 0
let started = false
let tickRunning = false

function withLoopLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = loopLock.then(fn, fn)
  loopLock = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

function probeAgeMs(record: TelegramProxyRecord | null): number {
  const at = record?.last_probe?.at
  if (!at) {
    return Number.POSITIVE_INFINITY
  }
  const ms = Date.parse(at)
  return Number.isFinite(ms) ? Date.now() - ms : Number.POSITIVE_INFINITY
}

function lastSwitchAtMs(): number | null {
  const raw = telegramProxyStore.getState().lastSwitchAt
  if (!raw) {
    return null
  }
  const ms = Date.parse(raw)
  return Number.isFinite(ms) ? ms : null
}

function tunnelDeadFor(record: TelegramProxyRecord | null): boolean {
  if (!record) {
    return false
  }
  if (record.kind !== 'vless' && record.kind !== 'hysteria2') {
    return false
  }
  return isTelegramProxyRequired() && !isMainTunnelRunning()
}

async function switchToProxy(id: string, reason: AutoSwitchReason | string): Promise<boolean> {
  const fromId = telegramProxyStore.getState().activeId
  const target = telegramProxyStore.getById(id)
  if (!target) {
    return false
  }
  if (fromId !== id) {
    await telegramProxyStore.activate(id, { autoSelect: true })
  }
  await applyTelegramProxyRuntime()
  if (getTelegramProxyApplyError()) {
    await telegramProxyStore.markItemFailed(id, getTelegramProxyApplyError() ?? 'не удалось подключить ключ')
    return false
  }
  const probe = await probeProxyRecord(telegramProxyStore.getById(id) ?? target)
  if (!probe.telegram_ok) {
    return false
  }
  if (fromId !== id) {
    await telegramProxyStore.recordSwitch({ fromId, toId: id, reason })
    logger.info('[telegramProxy] auto-switched key', {
      fromId,
      toId: id,
      reason,
      name: target.name,
      kind: target.kind,
    })
  }
  return true
}

async function failoverFromActive(reason: string): Promise<boolean> {
  const state = telegramProxyStore.getState()
  const active = telegramProxyStore.getActive()
  if (active) {
    await telegramProxyStore.markItemFailed(
      active.id,
      getTelegramProxyApplyError() || active.last_probe?.error || reason,
    )
  }
  const candidates = failoverCandidates(telegramProxyStore.getState().proxies, active?.id ?? null)
  for (const candidate of candidates) {
    const ok = await switchToProxy(candidate.id, 'failover')
    if (ok) {
      return true
    }
  }
  if (active) {
    await telegramProxyStore.activate(active.id, { autoSelect: state.autoSelect })
    await applyTelegramProxyRuntime()
    if (!getTelegramProxyApplyError()) {
      const probe = await probeProxyRecord(telegramProxyStore.getById(active.id) ?? active)
      if (probe.telegram_ok) {
        return true
      }
    }
    logger.warn('[telegramProxy] all keys failed during failover', { active: active.name, reason })
  }
  return false
}

async function maybeUpgrade(reasonHint: AutoSwitchReason | 'watchdog' | 'analysis'): Promise<void> {
  const state = telegramProxyStore.getState()
  if (!state.enabled || !state.autoSelect) {
    return
  }
  const decision = decideAutoSwitch({
    autoSelect: state.autoSelect,
    activeId: state.activeId,
    items: state.proxies,
    lastSwitchAtMs: lastSwitchAtMs(),
    nowMs: Date.now(),
  })
  if (!decision.switchTo || !decision.reason) {
    return
  }
  if (decision.reason === 'failover' || decision.reason === 'no_active') {
    await failoverFromActive(reasonHint === 'watchdog' ? 'активный ключ недоступен' : 'нет рабочего ключа')
    return
  }
  await switchToProxy(decision.switchTo, decision.reason)
}

async function probeActiveIfNeeded(force: boolean): Promise<void> {
  const active = telegramProxyStore.getActive()
  if (!active) {
    return
  }
  if (!force && Date.now() - lastActiveProbeAt < ACTIVE_PROBE_MAX_AGE_MS && probeAgeMs(active) < ACTIVE_PROBE_MAX_AGE_MS) {
    return
  }
  await probeProxyRecord(active)
  lastActiveProbeAt = Date.now()
}

export async function runTelegramProxyAutoPass(opts?: {
  probeAll?: boolean
  failoverIfNeeded?: boolean
  reason?: string
}): Promise<void> {
  return withLoopLock(async () => {
    const state = telegramProxyStore.getState()
    if (!state.enabled) {
      return
    }
    await ensureTelegramProxyRuntime()
    if (opts?.probeAll) {
      await telegramProxyStore.setScanning(true)
    }
    try {
      if (opts?.probeAll) {
        await probeAllTelegramProxies()
        lastStandbyScanAt = Date.now()
        lastActiveProbeAt = Date.now()
      } else {
        await probeActiveIfNeeded(opts?.failoverIfNeeded === true)
      }

      const active = telegramProxyStore.getActive()
      const applyFailed = Boolean(getTelegramProxyApplyError())
      const deadTunnel = tunnelDeadFor(active)
      const needsFailover =
        opts?.failoverIfNeeded === true ||
        activeNeedsFailover(active, applyFailed, deadTunnel) ||
        (!active && state.proxies.length > 0)

      if (state.autoSelect && needsFailover) {
        const recovered = await failoverFromActive(opts?.reason ?? 'активный ключ недоступен')
        if (!recovered && active && !applyFailed && !deadTunnel && (active.fail_streak < ACTIVE_FAILS_BEFORE_FAILOVER)) {
          return
        }
        return
      }

      if (!state.autoSelect && (applyFailed || deadTunnel)) {
        await applyTelegramProxyRuntime()
        return
      }

      await maybeUpgrade(opts?.probeAll ? 'analysis' : 'watchdog')
    } finally {
      if (opts?.probeAll) {
        await telegramProxyStore.setScanning(false)
      }
    }
  })
}

export async function recoverTelegramProxyRuntime(): Promise<void> {
  const state = telegramProxyStore.getState()
  if (!state.enabled) {
    await applyTelegramProxyRuntime()
    return
  }
  await applyTelegramProxyRuntime()
  if (!state.autoSelect) {
    return
  }
  await runTelegramProxyAutoPass({
    failoverIfNeeded: Boolean(getTelegramProxyApplyError()),
    reason: 'туннель или ключ перестал работать',
  })
}

async function watchdogTick(): Promise<void> {
  if (tickRunning) {
    return
  }
  tickRunning = true
  try {
    const state = telegramProxyStore.getState()
    if (!state.enabled) {
      return
    }
    const dueStandby = Date.now() - lastStandbyScanAt >= STANDBY_SCAN_MS
    if (dueStandby) {
      await runTelegramProxyAutoPass({ probeAll: true, reason: 'плановая проверка ключей' })
      return
    }
    await runTelegramProxyAutoPass({ reason: 'сторожевая проверка' })
  } finally {
    tickRunning = false
  }
}

export function startTelegramProxyAutoSelect(): void {
  if (started) {
    return
  }
  started = true
  setTelegramProxyRecoveryHandler(() => recoverTelegramProxyRuntime())
  setTelegramProxyWatchdogHandler(() => watchdogTick())
  startupTimer = setTimeout(() => {
    void runTelegramProxyAutoPass({ probeAll: true, reason: 'стартовый мини-анализ сети' }).catch((err: unknown) => {
      logger.warn('[telegramProxy] startup analysis failed', err)
    })
  }, STARTUP_SCAN_DELAY_MS)
  startupTimer.unref?.()
  logger.info('[telegramProxy] auto-select started')
}

export function stopTelegramProxyAutoSelect(): void {
  started = false
  setTelegramProxyRecoveryHandler(null)
  setTelegramProxyWatchdogHandler(null)
  if (startupTimer) {
    clearTimeout(startupTimer)
    startupTimer = null
  }
}
