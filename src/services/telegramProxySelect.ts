export type ProxyQuality = 'good' | 'poor' | 'down'

export interface ProxyProbeLike {
  at: string
  quality: ProxyQuality
  latency_ms: number | null
  telegram_ok: boolean
  server_ok: boolean
  error: string | null
}

export interface SelectableProxy {
  id: string
  name: string
  kind: string
  last_probe: ProxyProbeLike | null
  fail_streak: number
  ewma_latency_ms: number | null
}

export type ProxyRole = 'active' | 'standby' | 'down' | 'unknown'
export type AutoSwitchReason = 'failover' | 'better_quality' | 'lower_latency' | 'startup' | 'no_active'

export const SWITCH_LATENCY_MARGIN_MS = 250
export const UPGRADE_COOLDOWN_MS = 90_000
export const ACTIVE_FAILS_BEFORE_FAILOVER = 2

export interface NetworkAnalysis {
  at: string
  status: 'idle' | 'ok' | 'degraded' | 'down' | 'scanning'
  summary: string
  details: string[]
  working_count: number
  poor_count: number
  down_count: number
  unknown_count: number
  best_id: string | null
  active_id: string | null
  last_switch_at: string | null
  last_switch_reason: string | null
}

export function isWorkingProxy(item: SelectableProxy): boolean {
  return item.last_probe?.telegram_ok === true && item.last_probe.quality !== 'down'
}

export function proxyLatencyMs(item: SelectableProxy): number | null {
  if (item.ewma_latency_ms != null && Number.isFinite(item.ewma_latency_ms)) {
    return item.ewma_latency_ms
  }
  const latency = item.last_probe?.latency_ms
  return latency != null && Number.isFinite(latency) ? latency : null
}

export function scoreProxy(item: SelectableProxy): number {
  const probe = item.last_probe
  if (!probe) {
    return 0
  }
  if (!probe.telegram_ok || probe.quality === 'down') {
    return -10_000 - item.fail_streak * 10
  }
  const latency = proxyLatencyMs(item) ?? 5_000
  const base = probe.quality === 'good' ? 4_000 : 2_000
  return base - latency - item.fail_streak * 40
}

export function rankProxies<T extends SelectableProxy>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const diff = scoreProxy(b) - scoreProxy(a)
    if (diff !== 0) {
      return diff
    }
    return a.id.localeCompare(b.id)
  })
}

export function pickBestWorking<T extends SelectableProxy>(items: T[]): T | null {
  return rankProxies(items).find((item) => isWorkingProxy(item)) ?? null
}

export function proxyRole(item: SelectableProxy, activeId: string | null): ProxyRole {
  if (!item.last_probe) {
    return item.id === activeId ? 'active' : 'unknown'
  }
  if (!isWorkingProxy(item)) {
    return 'down'
  }
  if (item.id === activeId) {
    return 'active'
  }
  return 'standby'
}

export function failoverCandidates<T extends SelectableProxy>(items: T[], excludeId: string | null): T[] {
  const pool = items.filter((item) => item.id !== excludeId)
  const working = rankProxies(pool.filter((item) => isWorkingProxy(item)))
  const unknown = pool.filter((item) => !item.last_probe)
  const rest = rankProxies(pool.filter((item) => item.last_probe && !isWorkingProxy(item)))
  return [...working, ...unknown, ...rest]
}

export function activeNeedsFailover(item: SelectableProxy | null, applyFailed: boolean, tunnelDead: boolean): boolean {
  if (applyFailed || tunnelDead) {
    return true
  }
  if (!item) {
    return true
  }
  if (item.fail_streak >= ACTIVE_FAILS_BEFORE_FAILOVER) {
    return true
  }
  return item.last_probe?.quality === 'down' && item.fail_streak >= ACTIVE_FAILS_BEFORE_FAILOVER
}

export function decideAutoSwitch(input: {
  autoSelect: boolean
  activeId: string | null
  items: SelectableProxy[]
  lastSwitchAtMs: number | null
  nowMs: number
  forceFailover?: boolean
}): { switchTo: string | null; reason: AutoSwitchReason | null } {
  if (!input.autoSelect || input.items.length === 0) {
    return { switchTo: null, reason: null }
  }
  const active = input.items.find((item) => item.id === input.activeId) ?? null
  const best = pickBestWorking(input.items)
  const missingActive = !active
  const needsFailover = input.forceFailover === true || missingActive || activeNeedsFailover(active, false, false)

  if (needsFailover) {
    if (best && best.id !== input.activeId) {
      return { switchTo: best.id, reason: missingActive ? 'no_active' : 'failover' }
    }
    const fallback = failoverCandidates(input.items, input.activeId)[0]
    if (fallback && (!active || !isWorkingProxy(active))) {
      return { switchTo: fallback.id, reason: missingActive ? 'no_active' : 'failover' }
    }
    return { switchTo: null, reason: null }
  }

  if (!best || !active || best.id === active.id) {
    return { switchTo: null, reason: null }
  }

  const cooldownOk =
    input.lastSwitchAtMs == null || input.nowMs - input.lastSwitchAtMs >= UPGRADE_COOLDOWN_MS
  if (!cooldownOk) {
    return { switchTo: null, reason: null }
  }

  const activeQuality = active.last_probe?.quality
  const bestQuality = best.last_probe?.quality
  if (activeQuality === 'poor' && bestQuality === 'good') {
    return { switchTo: best.id, reason: 'better_quality' }
  }

  const activeLat = proxyLatencyMs(active)
  const bestLat = proxyLatencyMs(best)
  if (activeLat != null && bestLat != null && bestLat + SWITCH_LATENCY_MARGIN_MS < activeLat) {
    return { switchTo: best.id, reason: 'lower_latency' }
  }
  return { switchTo: null, reason: null }
}

export function switchReasonLabel(reason: string | null): string {
  if (reason === 'failover') {
    return 'активный ключ перестал работать'
  }
  if (reason === 'better_quality') {
    return 'найден ключ со стабильной связью'
  }
  if (reason === 'lower_latency') {
    return 'найден более быстрый ключ'
  }
  if (reason === 'startup') {
    return 'выбран лучший ключ при запуске'
  }
  if (reason === 'no_active') {
    return 'не было активного ключа'
  }
  return reason ?? ''
}

function kindLabel(kind: string): string {
  if (kind === 'vless') return 'VLESS'
  if (kind === 'hysteria2') return 'Hysteria2'
  if (kind === 'socks5') return 'SOCKS5'
  if (kind === 'http') return 'HTTP'
  return kind
}

function latencyText(item: SelectableProxy | null): string {
  const ms = item ? proxyLatencyMs(item) : null
  return ms == null ? '' : `, ${Math.round(ms)} мс`
}

export function buildNetworkAnalysis(input: {
  enabled: boolean
  autoSelect: boolean
  scanning: boolean
  activeId: string | null
  items: SelectableProxy[]
  directProbe: ProxyProbeLike | null
  lastSwitchAt: string | null
  lastSwitchReason: string | null
  lastSwitchFromName: string | null
  lastSwitchToName: string | null
  applyError: string | null
}): NetworkAnalysis {
  const working = input.items.filter((item) => isWorkingProxy(item) && item.last_probe?.quality === 'good')
  const poor = input.items.filter((item) => isWorkingProxy(item) && item.last_probe?.quality === 'poor')
  const down = input.items.filter((item) => item.last_probe && !isWorkingProxy(item))
  const unknown = input.items.filter((item) => !item.last_probe)
  const best = pickBestWorking(input.items)
  const active = input.items.find((item) => item.id === input.activeId) ?? null
  const details: string[] = []

  if (input.directProbe) {
    details.push(
      input.directProbe.telegram_ok
        ? `Напрямую Telegram отвечает${input.directProbe.latency_ms != null ? ` за ${Math.round(input.directProbe.latency_ms)} мс` : ''}.`
        : 'Напрямую Telegram недоступен.',
    )
  } else {
    details.push('Прямой доступ к Telegram ещё не проверялся.')
  }

  if (input.items.length > 0) {
    details.push(
      `Ключи: ${working.length} хороших, ${poor.length} слабых, ${down.length} без связи, ${unknown.length} ещё не проверены.`,
    )
  }

  if (best) {
    details.push(`Лучший сейчас: ${best.name} (${kindLabel(best.kind)}${latencyText(best)}).`)
  }

  if (input.lastSwitchAt && input.lastSwitchToName) {
    const from = input.lastSwitchFromName ? `${input.lastSwitchFromName} → ` : ''
    const why = switchReasonLabel(input.lastSwitchReason)
    details.push(`Последнее переключение: ${from}${input.lastSwitchToName}${why ? ` — ${why}` : ''}.`)
  }

  if (input.applyError) {
    const compact = input.applyError.replace(/\s+/g, ' ').trim()
    details.push(`Ошибка туннеля: ${compact.length > 220 ? `${compact.slice(0, 217)}…` : compact}`)
  }

  let status: NetworkAnalysis['status'] = 'idle'
  let summary = 'Прокси выключен.'

  if (!input.enabled) {
    status = 'idle'
    summary = input.directProbe?.telegram_ok
      ? 'Прокси выключен, Telegram доступен напрямую.'
      : input.directProbe
        ? 'Прокси выключен, напрямую Telegram недоступен.'
        : 'Прокси выключен.'
  } else if (input.scanning) {
    status = 'scanning'
    summary = 'Идёт мини-анализ сети: проверяю ключи и выбираю лучший.'
  } else if (input.items.length === 0) {
    status = 'down'
    summary = 'Прокси включён, но ключей нет. Добавьте Hysteria2 или VLESS.'
  } else if (!active || !isWorkingProxy(active)) {
    status = working.length + poor.length > 0 ? 'degraded' : 'down'
    summary =
      working.length + poor.length > 0
        ? input.autoSelect
          ? 'Активный ключ не отвечает. Система переключится на рабочий ключ.'
          : 'Активный ключ не отвечает. Включите автовыбор или закрепите другой ключ.'
        : 'Ни один ключ не отвечает Telegram. Повторная проверка уже запущена.'
  } else if (active.last_probe?.quality === 'poor') {
    status = 'degraded'
    summary = input.autoSelect
      ? `Связь слабая: ${active.name}${latencyText(active)}. Ищу более стабильный ключ.`
      : `Связь слабая: ${active.name}${latencyText(active)}. Можно выбрать другой ключ.`
  } else {
    status = 'ok'
    const standbys = working.length + poor.length - 1
    summary = input.autoSelect
      ? `Сеть стабильна. Работает ${active.name} (${kindLabel(active.kind)}${latencyText(active)}). Запасных ключей: ${Math.max(0, standbys)}.`
      : `Работает закреплённый ключ ${active.name} (${kindLabel(active.kind)}${latencyText(active)}).`
  }

  if (input.enabled && input.applyError && !input.scanning && status === 'ok') {
    status = 'degraded'
    summary = input.autoSelect
      ? `Ключ ${active?.name ?? 'активный'} выбран, но туннель сейчас не поднят. Система восстанавливает связь или переключится на другой ключ.`
      : `Закреплённый ключ ${active?.name ?? ''} сейчас не поднял туннель. Проверьте ключ или включите автовыбор.`
  }

  return {
    at: new Date().toISOString(),
    status,
    summary,
    details,
    working_count: working.length,
    poor_count: poor.length,
    down_count: down.length,
    unknown_count: unknown.length,
    best_id: best?.id ?? null,
    active_id: input.activeId,
    last_switch_at: input.lastSwitchAt,
    last_switch_reason: input.lastSwitchReason,
  }
}
