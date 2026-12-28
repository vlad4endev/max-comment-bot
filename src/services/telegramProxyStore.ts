import { randomUUID } from 'node:crypto'
import { mkdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

import { logger } from '../utils/logger'
import {
  parseHysteria2Uri,
  parseProxyInput,
  parseProxyLines,
  parseVlessUri,
  looksLikeHysteria2Uri,
  type ParsedProxyInput,
  type ProxyKind,
} from '../utils/vlessUri'
import { atomicWriteFile } from '../utils/atomicFile'
import {
  buildNetworkAnalysis,
  proxyRole,
  rankProxies,
  scoreProxy,
  type NetworkAnalysis,
  type ProxyRole,
  type SelectableProxy,
} from './telegramProxySelect'

const CONFIG_PATH = join(process.cwd(), 'data', 'telegram-proxies.json')
const MAX_PROXIES = 40
const MIN_SOCKS_PORT = 1024
const MAX_SOCKS_PORT = 65535

export type ProxyQuality = 'good' | 'poor' | 'down'

export interface ProxyProbeSnapshot {
  at: string
  quality: ProxyQuality
  latency_ms: number | null
  telegram_ok: boolean
  server_ok: boolean
  error: string | null
}

export interface TelegramProxyRecord {
  id: string
  name: string
  kind: ProxyKind
  uri: string
  host: string
  port: number
  username: string
  password: string
  created_at: string
  last_probe: ProxyProbeSnapshot | null
  fail_streak: number
  success_streak: number
  ewma_latency_ms: number | null
}

export interface TelegramProxyState {
  enabled: boolean
  autoSelect: boolean
  activeId: string | null
  localSocksPort: number
  proxies: TelegramProxyRecord[]
  directProbe: ProxyProbeSnapshot | null
  lastSwitchAt: string | null
  lastSwitchReason: string | null
  lastSwitchFromId: string | null
  lastSwitchToId: string | null
  scanning: boolean
  updatedAt: string
}

export interface TelegramProxyPublicItem {
  id: string
  name: string
  kind: ProxyKind
  host: string
  port: number
  security: string | null
  network: string | null
  username_set: boolean
  uri_preview: string
  active: boolean
  last_probe: ProxyProbeSnapshot | null
  fail_streak: number
  success_streak: number
  ewma_latency_ms: number | null
  score: number
  rank: number
  role: ProxyRole
}

export interface TelegramProxyPublicState {
  enabled: boolean
  auto_select: boolean
  active_id: string | null
  local_socks_port: number
  proxies: TelegramProxyPublicItem[]
  direct_probe: ProxyProbeSnapshot | null
  last_switch_at: string | null
  last_switch_reason: string | null
  last_switch_from_id: string | null
  last_switch_to_id: string | null
  analysis: NetworkAnalysis
  updated_at: string
}

function emptyState(): TelegramProxyState {
  return {
    enabled: false,
    autoSelect: true,
    activeId: null,
    localSocksPort: 10808,
    proxies: [],
    directProbe: null,
    lastSwitchAt: null,
    lastSwitchReason: null,
    lastSwitchFromId: null,
    lastSwitchToId: null,
    scanning: false,
    updatedAt: new Date().toISOString(),
  }
}

function toSelectable(item: TelegramProxyRecord): SelectableProxy {
  return {
    id: item.id,
    name: item.name,
    kind: item.kind,
    last_probe: item.last_probe,
    fail_streak: item.fail_streak,
    ewma_latency_ms: item.ewma_latency_ms,
  }
}

function nextEwma(prev: number | null, latency: number): number {
  if (prev == null || !Number.isFinite(prev)) {
    return Math.round(latency)
  }
  return Math.round(prev * 0.7 + latency * 0.3)
}

function maskSecret(value: string): string {
  const trimmed = value.trim()
  if (trimmed.length <= 4) {
    return '••••'
  }
  return `••••${trimmed.slice(-4)}`
}

function recordFromParsed(parsed: ParsedProxyInput, id?: string): TelegramProxyRecord {
  const now = new Date().toISOString()
  if (parsed.kind === 'vless') {
    return {
      id: id ?? randomUUID(),
      name: parsed.name,
      kind: 'vless',
      uri: parsed.uri,
      host: parsed.host,
      port: parsed.port,
      username: '',
      password: '',
      created_at: now,
      last_probe: null,
      fail_streak: 0,
      success_streak: 0,
      ewma_latency_ms: null,
    }
  }
  if (parsed.kind === 'hysteria2') {
    return {
      id: id ?? randomUUID(),
      name: parsed.name,
      kind: 'hysteria2',
      uri: parsed.uri,
      host: parsed.host,
      port: parsed.port,
      username: '',
      password: '',
      created_at: now,
      last_probe: null,
      fail_streak: 0,
      success_streak: 0,
      ewma_latency_ms: null,
    }
  }
  const scheme = parsed.kind === 'socks5' ? 'socks5' : 'http'
  const auth =
    parsed.username || parsed.password
      ? `${encodeURIComponent(parsed.username)}:${encodeURIComponent(parsed.password)}@`
      : ''
  return {
    id: id ?? randomUUID(),
    name: parsed.name,
    kind: parsed.kind,
    uri: `${scheme}://${auth}${parsed.host}:${parsed.port}`,
    host: parsed.host,
    port: parsed.port,
    username: parsed.username,
    password: parsed.password,
    created_at: now,
    last_probe: null,
    fail_streak: 0,
    success_streak: 0,
    ewma_latency_ms: null,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseProbe(raw: unknown): ProxyProbeSnapshot | null {
  if (!isRecord(raw)) {
    return null
  }
  const quality = raw.quality
  if (quality !== 'good' && quality !== 'poor' && quality !== 'down') {
    return null
  }
  return {
    at: typeof raw.at === 'string' ? raw.at : new Date().toISOString(),
    quality,
    latency_ms: typeof raw.latency_ms === 'number' && Number.isFinite(raw.latency_ms) ? raw.latency_ms : null,
    telegram_ok: raw.telegram_ok === true,
    server_ok: raw.server_ok === true,
    error: typeof raw.error === 'string' ? raw.error : null,
  }
}

function parseStoredProxy(raw: unknown): TelegramProxyRecord | null {
  if (!isRecord(raw)) {
    return null
  }
  let kind = raw.kind
  const uri = typeof raw.uri === 'string' ? raw.uri.trim() : ''
  if (looksLikeHysteria2Uri(uri)) {
    kind = 'hysteria2'
  }
  if (kind !== 'vless' && kind !== 'hysteria2' && kind !== 'socks5' && kind !== 'http') {
    return null
  }
  const host = typeof raw.host === 'string' ? raw.host.trim() : ''
  const port = typeof raw.port === 'number' ? raw.port : Number.parseInt(String(raw.port ?? ''), 10)
  if (!host || !Number.isFinite(port) || port <= 0) {
    return null
  }
  return {
    id: typeof raw.id === 'string' && raw.id.trim() !== '' ? raw.id : randomUUID(),
    name: typeof raw.name === 'string' && raw.name.trim() !== '' ? raw.name.trim() : host,
    kind,
    uri,
    host,
    port,
    username: typeof raw.username === 'string' ? raw.username : '',
    password: typeof raw.password === 'string' ? raw.password : '',
    created_at: typeof raw.created_at === 'string' ? raw.created_at : new Date().toISOString(),
    last_probe: parseProbe(raw.last_probe),
    fail_streak: typeof raw.fail_streak === 'number' && Number.isFinite(raw.fail_streak) ? Math.max(0, Math.round(raw.fail_streak)) : 0,
    success_streak:
      typeof raw.success_streak === 'number' && Number.isFinite(raw.success_streak)
        ? Math.max(0, Math.round(raw.success_streak))
        : 0,
    ewma_latency_ms:
      typeof raw.ewma_latency_ms === 'number' && Number.isFinite(raw.ewma_latency_ms) ? raw.ewma_latency_ms : null,
  }
}

class TelegramProxyStore {
  private state: TelegramProxyState = emptyState()

  getState(): TelegramProxyState {
    return this.state
  }

  getActive(): TelegramProxyRecord | null {
    if (!this.state.enabled || !this.state.activeId) {
      return null
    }
    return this.state.proxies.find((item) => item.id === this.state.activeId) ?? null
  }

  async loadFromDisk(): Promise<void> {
    try {
      const raw = await readFile(CONFIG_PATH, 'utf8')
      const parsed: unknown = JSON.parse(raw)
      if (!isRecord(parsed)) {
        this.state = emptyState()
        await this.seedFromEnvIfEmpty()
        return
      }
      const proxies = Array.isArray(parsed.proxies)
        ? parsed.proxies.map(parseStoredProxy).filter((item): item is TelegramProxyRecord => item !== null)
        : []
      const localSocksPort = typeof parsed.localSocksPort === 'number' ? parsed.localSocksPort : 10808
      const activeId = typeof parsed.activeId === 'string' ? parsed.activeId : null
      this.state = {
        enabled: parsed.enabled === true,
        autoSelect: parsed.autoSelect !== false,
        activeId: activeId && proxies.some((item) => item.id === activeId) ? activeId : (proxies[0]?.id ?? null),
        localSocksPort: Math.min(MAX_SOCKS_PORT, Math.max(MIN_SOCKS_PORT, Math.round(localSocksPort))),
        proxies: proxies.slice(0, MAX_PROXIES),
        directProbe: parseProbe(parsed.directProbe),
        lastSwitchAt: typeof parsed.lastSwitchAt === 'string' ? parsed.lastSwitchAt : null,
        lastSwitchReason: typeof parsed.lastSwitchReason === 'string' ? parsed.lastSwitchReason : null,
        lastSwitchFromId: typeof parsed.lastSwitchFromId === 'string' ? parsed.lastSwitchFromId : null,
        lastSwitchToId: typeof parsed.lastSwitchToId === 'string' ? parsed.lastSwitchToId : null,
        scanning: false,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      }
      await this.seedFromEnvIfEmpty()
    } catch (err: unknown) {
      const code = (err as NodeJS.ErrnoException)?.code
      if (code !== 'ENOENT') {
        logger.error('telegramProxyStore: read failed', err)
      }
      this.state = emptyState()
      await this.seedFromEnvIfEmpty()
    }
  }

  toPublic(applyError: string | null = null): TelegramProxyPublicState {
    const selectable = this.state.proxies.map(toSelectable)
    const ranked = rankProxies(selectable)
    const rankById = new Map(ranked.map((item, index) => [item.id, index + 1]))
    return {
      enabled: this.state.enabled,
      auto_select: this.state.autoSelect,
      active_id: this.state.activeId,
      local_socks_port: this.state.localSocksPort,
      proxies: this.state.proxies.map((item) => this.toPublicItem(item, rankById.get(item.id) ?? 0)),
      direct_probe: this.state.directProbe,
      last_switch_at: this.state.lastSwitchAt,
      last_switch_reason: this.state.lastSwitchReason,
      last_switch_from_id: this.state.lastSwitchFromId,
      last_switch_to_id: this.state.lastSwitchToId,
      analysis: this.buildAnalysis(applyError),
      updated_at: this.state.updatedAt,
    }
  }

  buildAnalysis(applyError: string | null = null): NetworkAnalysis {
    const from = this.state.lastSwitchFromId
      ? this.state.proxies.find((item) => item.id === this.state.lastSwitchFromId)
      : null
    const to = this.state.lastSwitchToId
      ? this.state.proxies.find((item) => item.id === this.state.lastSwitchToId)
      : null
    return buildNetworkAnalysis({
      enabled: this.state.enabled,
      autoSelect: this.state.autoSelect,
      scanning: this.state.scanning,
      activeId: this.state.activeId,
      items: this.state.proxies.map(toSelectable),
      directProbe: this.state.directProbe,
      lastSwitchAt: this.state.lastSwitchAt,
      lastSwitchReason: this.state.lastSwitchReason,
      lastSwitchFromName: from?.name ?? null,
      lastSwitchToName: to?.name ?? null,
      applyError,
    })
  }

  async setEnabled(enabled: boolean): Promise<TelegramProxyState> {
    this.state.enabled = enabled
    if (enabled && !this.state.activeId && this.state.proxies[0]) {
      this.state.activeId = this.state.proxies[0].id
    }
    await this.persist()
    return this.state
  }

  async setAutoSelect(autoSelect: boolean): Promise<TelegramProxyState> {
    this.state.autoSelect = autoSelect
    await this.persist()
    return this.state
  }

  async setScanning(scanning: boolean): Promise<void> {
    if (this.state.scanning === scanning) {
      return
    }
    this.state.scanning = scanning
    await this.persist()
  }

  async setLocalSocksPort(port: number): Promise<TelegramProxyState> {
    if (!Number.isFinite(port) || port < MIN_SOCKS_PORT || port > MAX_SOCKS_PORT) {
      throw new Error(`Порт локального SOCKS: ${MIN_SOCKS_PORT}–${MAX_SOCKS_PORT}`)
    }
    this.state.localSocksPort = Math.round(port)
    await this.persist()
    return this.state
  }

  async addFromInput(raw: string, name?: string): Promise<TelegramProxyRecord> {
    if (this.state.proxies.length >= MAX_PROXIES) {
      throw new Error(`Можно сохранить не больше ${MAX_PROXIES} прокси`)
    }
    const record = recordFromParsed(parseProxyInput(raw))
    if (name && name.trim()) {
      record.name = name.trim()
    }
    this.state.proxies.push(record)
    if (!this.state.activeId) {
      this.state.activeId = record.id
    }
    await this.persist()
    return record
  }

  async addSocksOrHttp(input: {
    kind: 'socks5' | 'http'
    host: string
    port: number
    username?: string
    password?: string
    name?: string
  }): Promise<TelegramProxyRecord> {
    if (this.state.proxies.length >= MAX_PROXIES) {
      throw new Error(`Можно сохранить не больше ${MAX_PROXIES} прокси`)
    }
    const host = input.host.trim()
    if (!host) {
      throw new Error('Укажите хост прокси')
    }
    if (!Number.isFinite(input.port) || input.port <= 0 || input.port > 65535) {
      throw new Error('Некорректный порт')
    }
    const record = recordFromParsed({
      kind: input.kind,
      host,
      port: Math.round(input.port),
      username: (input.username ?? '').trim(),
      password: input.password ?? '',
      name: (input.name ?? '').trim() || host,
    })
    this.state.proxies.push(record)
    if (!this.state.activeId) {
      this.state.activeId = record.id
    }
    await this.persist()
    return record
  }

  async replaceAllFromText(text: string): Promise<TelegramProxyState> {
    const parsed = parseProxyLines(text)
    if (parsed.length > MAX_PROXIES) {
      throw new Error(`Можно сохранить не больше ${MAX_PROXIES} прокси`)
    }
    const previousActive = this.getActive()
    this.state.proxies = parsed.map((item) => recordFromParsed(item))
    const same = previousActive
      ? this.state.proxies.find(
          (item) => item.kind === previousActive.kind && item.host === previousActive.host && item.port === previousActive.port,
        )
      : null
    this.state.activeId = same?.id ?? this.state.proxies[0]?.id ?? null
    await this.persist()
    return this.state
  }

  async updateItem(
    id: string,
    patch: { name?: string; uri?: string; host?: string; port?: number; username?: string; password?: string },
  ): Promise<TelegramProxyRecord> {
    const index = this.state.proxies.findIndex((item) => item.id === id)
    const current = this.state.proxies[index]
    if (!current) {
      throw new Error('Прокси не найден')
    }
    let next = { ...current }
    if (patch.uri && patch.uri.trim()) {
      next = { ...recordFromParsed(parseProxyInput(patch.uri.trim()), current.id), created_at: current.created_at }
    }
    if (patch.name !== undefined) {
      const name = patch.name.trim()
      next.name = name || next.host
    }
    if (next.kind !== 'vless' && next.kind !== 'hysteria2') {
      if (patch.host !== undefined) {
        const host = patch.host.trim()
        if (!host) {
          throw new Error('Укажите хост прокси')
        }
        next.host = host
      }
      if (patch.port !== undefined) {
        if (!Number.isFinite(patch.port) || patch.port <= 0 || patch.port > 65535) {
          throw new Error('Некорректный порт')
        }
        next.port = Math.round(patch.port)
      }
      if (patch.username !== undefined) {
        next.username = patch.username
      }
      if (patch.password !== undefined) {
        next.password = patch.password
      }
      const scheme = next.kind === 'socks5' ? 'socks5' : 'http'
      const auth =
        next.username || next.password
          ? `${encodeURIComponent(next.username)}:${encodeURIComponent(next.password)}@`
          : ''
      next.uri = `${scheme}://${auth}${next.host}:${next.port}`
    }
    this.state.proxies[index] = next
    await this.persist()
    return next
  }

  async removeItem(id: string): Promise<void> {
    const exists = this.state.proxies.some((item) => item.id === id)
    if (!exists) {
      throw new Error('Прокси не найден')
    }
    this.state.proxies = this.state.proxies.filter((item) => item.id !== id)
    if (this.state.activeId === id) {
      this.state.activeId = this.state.proxies[0]?.id ?? null
    }
    if (this.state.proxies.length === 0) {
      this.state.enabled = false
    }
    await this.persist()
  }

  async activate(id: string, opts?: { autoSelect?: boolean }): Promise<TelegramProxyRecord> {
    const item = this.state.proxies.find((row) => row.id === id)
    if (!item) {
      throw new Error('Прокси не найден')
    }
    this.state.activeId = id
    this.state.enabled = true
    if (opts?.autoSelect !== undefined) {
      this.state.autoSelect = opts.autoSelect
    }
    await this.persist()
    return item
  }

  async recordSwitch(input: {
    fromId: string | null
    toId: string
    reason: string
  }): Promise<void> {
    this.state.lastSwitchAt = new Date().toISOString()
    this.state.lastSwitchFromId = input.fromId
    this.state.lastSwitchToId = input.toId
    this.state.lastSwitchReason = input.reason
    await this.persist()
  }

  async setItemProbe(id: string, probe: ProxyProbeSnapshot): Promise<void> {
    const item = this.state.proxies.find((row) => row.id === id)
    if (!item) {
      return
    }
    item.last_probe = probe
    if (probe.telegram_ok) {
      item.fail_streak = 0
      item.success_streak += 1
      if (probe.latency_ms != null) {
        item.ewma_latency_ms = nextEwma(item.ewma_latency_ms, probe.latency_ms)
      }
    } else {
      item.fail_streak += 1
      item.success_streak = 0
    }
    await this.persist()
  }

  async markItemFailed(id: string, error: string): Promise<void> {
    const item = this.state.proxies.find((row) => row.id === id)
    if (!item) {
      return
    }
    if (item.last_probe && !item.last_probe.telegram_ok) {
      item.fail_streak += 1
      item.success_streak = 0
      await this.persist()
      return
    }
    await this.setItemProbe(id, {
      at: new Date().toISOString(),
      quality: 'down',
      latency_ms: null,
      telegram_ok: false,
      server_ok: item.last_probe?.server_ok === true,
      error,
    })
  }

  async setDirectProbe(probe: ProxyProbeSnapshot): Promise<void> {
    this.state.directProbe = probe
    await this.persist()
  }

  getById(id: string): TelegramProxyRecord | null {
    return this.state.proxies.find((item) => item.id === id) ?? null
  }

  toPublicItem(item: TelegramProxyRecord, rank = 0): TelegramProxyPublicItem {
    let security: string | null = null
    let network: string | null = null
    let uriPreview = item.uri
    if (item.kind === 'vless' && item.uri) {
      try {
        const parsed = parseVlessUri(item.uri)
        security = parsed.security || null
        network = parsed.network || null
        uriPreview = `vless://${maskSecret(parsed.uuid)}@${parsed.host}:${parsed.port}`
      } catch {
        uriPreview = `vless://${maskSecret('uuid')}@${item.host}:${item.port}`
      }
    } else if (item.kind === 'hysteria2' && item.uri) {
      try {
        const parsed = parseHysteria2Uri(item.uri)
        security = parsed.obfs || (parsed.insecure ? 'tls-insecure' : 'tls')
        network = /[,-]/.test(parsed.hopPorts) ? 'udp-hop' : 'udp'
        uriPreview = `hy2://${maskSecret(parsed.auth || 'auth')}@${parsed.host}:${parsed.port}`
      } catch {
        uriPreview = `hy2://${maskSecret('auth')}@${item.host}:${item.port}`
      }
    } else {
      const scheme = item.kind === 'socks5' ? 'socks5' : 'http'
      const user = item.username ? `${item.username}@` : ''
      uriPreview = `${scheme}://${user}${item.host}:${item.port}`
    }
    return {
      id: item.id,
      name: item.name,
      kind: item.kind,
      host: item.host,
      port: item.port,
      security,
      network,
      username_set: item.username.trim() !== '',
      uri_preview: uriPreview,
      active: this.state.activeId === item.id,
      last_probe: item.last_probe,
      fail_streak: item.fail_streak,
      success_streak: item.success_streak,
      ewma_latency_ms: item.ewma_latency_ms,
      score: scoreProxy(toSelectable(item)),
      rank,
      role: proxyRole(toSelectable(item), this.state.activeId),
    }
  }

  private async seedFromEnvIfEmpty(): Promise<void> {
    if (this.state.proxies.length > 0) {
      return
    }
    const raw = (process.env.TELEGRAM_PROXY_URL || '').trim()
    if (!raw) {
      return
    }
    try {
      const record = recordFromParsed(parseProxyInput(raw))
      this.state.proxies = [record]
      this.state.activeId = record.id
      this.state.enabled = true
      await this.persist()
      logger.info('[telegramProxy] seeded from TELEGRAM_PROXY_URL', { kind: record.kind, host: record.host })
    } catch (err: unknown) {
      logger.warn('[telegramProxy] TELEGRAM_PROXY_URL invalid', { err })
    }
  }

  private async persist(): Promise<void> {
    this.state.updatedAt = new Date().toISOString()
    const dir = dirname(CONFIG_PATH)
    await mkdir(dir, { recursive: true })
    await atomicWriteFile(CONFIG_PATH, `${JSON.stringify(this.state, null, 2)}\n`, 0o600)
  }
}

export const telegramProxyStore = new TelegramProxyStore()
