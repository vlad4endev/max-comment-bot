/**
 * Ключи внешнего API `/api/v1`. В файле хранится только SHA-256 хеш.
 * Сырой ключ возвращается один раз при создании.
 */

import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { atomicWriteFile } from '../utils/atomicFile'
import { logger } from '../utils/logger'

export const PUBLIC_API_SCOPES = [
  'analytics:read',
  'autopost:read',
  'autopost:write',
  'logs:read',
  'channels:read',
  'errors:read',
  'errors:write',
  'system:read',
] as const

export type PublicApiScope = (typeof PUBLIC_API_SCOPES)[number]

export const PUBLIC_API_READ_SCOPES: PublicApiScope[] = PUBLIC_API_SCOPES.filter((s) =>
  s.endsWith(':read'),
)

export const PUBLIC_API_ALL_SCOPES: PublicApiScope[] = [...PUBLIC_API_SCOPES]

const DATA_PATH = join(process.cwd(), 'data', 'public-api-keys.json')
const KEY_PREFIX = 'mcb_'
const MAX_KEYS = 50
const LAST_USED_PERSIST_MS = 30_000

export interface PublicApiKeyRecord {
  id: string
  name: string
  prefix: string
  hash: string
  scopes: PublicApiScope[]
  created_at: string
  last_used_at: string | null
  revoked_at: string | null
}

export interface PublicApiKeyPublicView {
  id: string
  name: string
  prefix: string
  scopes: PublicApiScope[]
  created_at: string
  last_used_at: string | null
  revoked_at: string | null
  source: 'store' | 'env'
}

export interface PublicApiAuthContext {
  keyId: string
  name: string
  scopes: PublicApiScope[]
  source: 'store' | 'env'
}

interface StoreFile {
  keys: PublicApiKeyRecord[]
}

let cache: StoreFile | null = null
let lastUsedDirty = false
let lastUsedPersistTimer: ReturnType<typeof setTimeout> | null = null

function hashKey(plain: string): string {
  return createHash('sha256').update(plain, 'utf8').digest('hex')
}

function hashesEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, 'hex')
  const right = Buffer.from(b, 'hex')
  if (left.length !== 32 || right.length !== 32 || left.length !== right.length) {
    return false
  }
  return timingSafeEqual(left, right)
}

export function isPublicApiScope(value: unknown): value is PublicApiScope {
  return typeof value === 'string' && (PUBLIC_API_SCOPES as readonly string[]).includes(value)
}

export function parsePublicApiScopes(raw: unknown, fallback: PublicApiScope[]): PublicApiScope[] {
  if (raw == null || raw === '') {
    return [...fallback]
  }
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/[,\s]+/)
      : []
  const out: PublicApiScope[] = []
  for (const item of list) {
    if (isPublicApiScope(item) && !out.includes(item)) {
      out.push(item)
    }
  }
  return out.length > 0 ? out : [...fallback]
}

function emptyStore(): StoreFile {
  return { keys: [] }
}

function loadStore(): StoreFile {
  if (cache) {
    return cache
  }
  if (!existsSync(DATA_PATH)) {
    cache = emptyStore()
    return cache
  }
  try {
    const parsed = JSON.parse(readFileSync(DATA_PATH, 'utf8')) as unknown
    const keys =
      typeof parsed === 'object' &&
      parsed !== null &&
      Array.isArray((parsed as StoreFile).keys)
        ? (parsed as StoreFile).keys.filter(isStoredKey)
        : []
    cache = { keys }
    return cache
  } catch (err: unknown) {
    logger.warn('publicApiKeyStore: failed to read keys file', err)
    cache = emptyStore()
    return cache
  }
}

function isStoredKey(value: unknown): value is PublicApiKeyRecord {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const row = value as PublicApiKeyRecord
  return (
    typeof row.id === 'string' &&
    typeof row.name === 'string' &&
    typeof row.prefix === 'string' &&
    typeof row.hash === 'string' &&
    Array.isArray(row.scopes) &&
    typeof row.created_at === 'string'
  )
}

async function persistStore(): Promise<void> {
  const store = loadStore()
  await atomicWriteFile(DATA_PATH, `${JSON.stringify(store, null, 2)}\n`, 0o600)
}

function scheduleLastUsedPersist(): void {
  lastUsedDirty = true
  if (lastUsedPersistTimer) {
    return
  }
  lastUsedPersistTimer = setTimeout(() => {
    lastUsedPersistTimer = null
    if (!lastUsedDirty) {
      return
    }
    lastUsedDirty = false
    void persistStore().catch((err: unknown) => {
      logger.warn('publicApiKeyStore: last_used persist failed', err)
    })
  }, LAST_USED_PERSIST_MS)
  lastUsedPersistTimer.unref()
}

function toPublicView(row: PublicApiKeyRecord, source: 'store' | 'env'): PublicApiKeyPublicView {
  return {
    id: row.id,
    name: row.name,
    prefix: row.prefix,
    scopes: row.scopes.filter(isPublicApiScope),
    created_at: row.created_at,
    last_used_at: row.last_used_at,
    revoked_at: row.revoked_at,
    source,
  }
}

function envApiKey(): string {
  return (process.env.PUBLIC_API_KEY ?? '').trim()
}

function envScopes(): PublicApiScope[] {
  return parsePublicApiScopes(process.env.PUBLIC_API_SCOPES, PUBLIC_API_ALL_SCOPES)
}

export function isPublicApiConfigured(): boolean {
  if (envApiKey()) {
    return true
  }
  return loadStore().keys.some((k) => !k.revoked_at)
}

export function listPublicApiKeys(): PublicApiKeyPublicView[] {
  const rows = loadStore()
    .keys.filter((k) => !k.revoked_at)
    .map((k) => toPublicView(k, 'store'))
  if (envApiKey()) {
    rows.unshift({
      id: 'env',
      name: 'PUBLIC_API_KEY',
      prefix: envApiKey().slice(0, 8),
      scopes: envScopes(),
      created_at: '',
      last_used_at: null,
      revoked_at: null,
      source: 'env',
    })
  }
  return rows
}

export async function createPublicApiKey(input: {
  name: string
  scopes?: unknown
}): Promise<{ key: string; record: PublicApiKeyPublicView }> {
  const name = input.name.trim().slice(0, 80)
  if (!name) {
    throw new Error('name required')
  }
  const store = loadStore()
  const active = store.keys.filter((k) => !k.revoked_at)
  if (active.length >= MAX_KEYS) {
    throw new Error('too many api keys')
  }
  const plain = `${KEY_PREFIX}${randomBytes(24).toString('base64url')}`
  const record: PublicApiKeyRecord = {
    id: randomUUID(),
    name,
    prefix: plain.slice(0, 12),
    hash: hashKey(plain),
    scopes: parsePublicApiScopes(input.scopes, PUBLIC_API_READ_SCOPES),
    created_at: new Date().toISOString(),
    last_used_at: null,
    revoked_at: null,
  }
  store.keys.push(record)
  await persistStore()
  logger.info('public api key created', { id: record.id, name: record.name, scopes: record.scopes })
  return { key: plain, record: toPublicView(record, 'store') }
}

export async function revokePublicApiKey(id: string): Promise<boolean> {
  if (!id || id === 'env') {
    return false
  }
  const store = loadStore()
  const row = store.keys.find((k) => k.id === id && !k.revoked_at)
  if (!row) {
    return false
  }
  row.revoked_at = new Date().toISOString()
  await persistStore()
  logger.info('public api key revoked', { id })
  return true
}

export function verifyPublicApiKey(plain: string): PublicApiAuthContext | null {
  const key = plain.trim()
  if (!key) {
    return null
  }
  const envKey = envApiKey()
  if (envKey) {
    const a = Buffer.from(hashKey(key), 'hex')
    const b = Buffer.from(hashKey(envKey), 'hex')
    if (a.length === b.length && timingSafeEqual(a, b)) {
      return {
        keyId: 'env',
        name: 'PUBLIC_API_KEY',
        scopes: envScopes(),
        source: 'env',
      }
    }
  }
  const hashed = hashKey(key)
  for (const row of loadStore().keys) {
    if (row.revoked_at) {
      continue
    }
    if (hashesEqual(hashed, row.hash)) {
      row.last_used_at = new Date().toISOString()
      scheduleLastUsedPersist()
      return {
        keyId: row.id,
        name: row.name,
        scopes: row.scopes.filter(isPublicApiScope),
        source: 'store',
      }
    }
  }
  return null
}

export function hasPublicApiScope(ctx: PublicApiAuthContext, scope: PublicApiScope): boolean {
  return ctx.scopes.includes(scope)
}

/** Только для тестов: сбросить кэш файла ключей. */
export function resetPublicApiKeyStoreForTests(): void {
  cache = null
  lastUsedDirty = false
  if (lastUsedPersistTimer) {
    clearTimeout(lastUsedPersistTimer)
    lastUsedPersistTimer = null
  }
}
