import { createHash, createPublicKey, randomBytes, timingSafeEqual, verify as cryptoVerify } from 'node:crypto'
import type Database from 'better-sqlite3'
import { getDb } from '../db/database'

/** COSE: ES256 (Touch ID, Face ID, Windows Hello, Android) и RS256 (часть Windows Hello). */
export const SUPPORTED_PASSKEY_ALGS = [-7, -257] as const

const FLAG_USER_PRESENT = 0x01
const FLAG_USER_VERIFIED = 0x04
const FLAG_ATTESTED_DATA = 0x40

const CHALLENGE_TTL_MS = 5 * 60 * 1000
const MAX_PENDING_CHALLENGES = 500
const MAX_PASSKEYS = 20

export type PasskeyChallengeKind = 'register' | 'login'

export class PasskeyError extends Error {}

export interface AdminPasskey {
  id: string
  name: string
  created_at: string
  last_used_at: string | null
}

interface StoredPasskey {
  id: string
  public_key: Buffer
  alg: number
  sign_count: number
}

/** Адреса, с которых открыта панель; rpId — хост того адреса, который прислал браузер. */
export interface PasskeyRelyingParty {
  origins: string[]
}

function rpIdForOrigin(origin: string): string {
  try {
    return new URL(origin).hostname
  } catch {
    throw new PasskeyError('origin mismatch')
  }
}

const pendingChallenges = new Map<string, { kind: PasskeyChallengeKind; expiresAt: number }>()

function pruneChallenges(now: number): void {
  for (const [key, entry] of pendingChallenges) {
    if (entry.expiresAt <= now) {
      pendingChallenges.delete(key)
    }
  }
  while (pendingChallenges.size >= MAX_PENDING_CHALLENGES) {
    const oldest = pendingChallenges.keys().next().value
    if (oldest === undefined) break
    pendingChallenges.delete(oldest)
  }
}

export function issuePasskeyChallenge(kind: PasskeyChallengeKind, now = Date.now()): string {
  pruneChallenges(now)
  const challenge = randomBytes(32).toString('base64url')
  pendingChallenges.set(challenge, { kind, expiresAt: now + CHALLENGE_TTL_MS })
  return challenge
}

function consumeChallenge(challenge: string, kind: PasskeyChallengeKind, now: number): boolean {
  const entry = pendingChallenges.get(challenge)
  if (!entry) return false
  pendingChallenges.delete(challenge)
  return entry.kind === kind && entry.expiresAt > now
}

export function decodeBase64Url(value: unknown, field: string, maxBytes = 4096): Buffer {
  if (typeof value !== 'string' || value.length === 0 || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new PasskeyError(`invalid ${field}`)
  }
  const buf = Buffer.from(value, 'base64url')
  if (buf.length === 0 || buf.length > maxBytes) {
    throw new PasskeyError(`invalid ${field}`)
  }
  return buf
}

function sameBytes(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b)
}

interface ParsedClientData {
  type: string
  challenge: string
  origin: string
}

function parseClientData(raw: Buffer): ParsedClientData {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw.toString('utf8'))
  } catch {
    throw new PasskeyError('invalid clientDataJSON')
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new PasskeyError('invalid clientDataJSON')
  }
  const { type, challenge, origin } = parsed as Record<string, unknown>
  if (typeof type !== 'string' || typeof challenge !== 'string' || typeof origin !== 'string') {
    throw new PasskeyError('invalid clientDataJSON')
  }
  return { type, challenge, origin }
}

interface ParsedAuthData {
  flags: number
  signCount: number
  credentialId: Buffer | null
}

function parseAuthenticatorData(authData: Buffer, rpId: string): ParsedAuthData {
  if (authData.length < 37) {
    throw new PasskeyError('invalid authenticatorData')
  }
  const rpIdHash = createHash('sha256').update(rpId, 'utf8').digest()
  if (!sameBytes(authData.subarray(0, 32), rpIdHash)) {
    throw new PasskeyError('rpId mismatch')
  }
  const flags = authData[32]
  if ((flags & FLAG_USER_PRESENT) === 0 || (flags & FLAG_USER_VERIFIED) === 0) {
    throw new PasskeyError('user not verified')
  }
  const signCount = authData.readUInt32BE(33)
  let credentialId: Buffer | null = null
  if (flags & FLAG_ATTESTED_DATA) {
    // aaguid (16) + длина id (2) + id
    if (authData.length < 55) {
      throw new PasskeyError('invalid authenticatorData')
    }
    const idLen = authData.readUInt16BE(53)
    if (authData.length < 55 + idLen) {
      throw new PasskeyError('invalid authenticatorData')
    }
    credentialId = authData.subarray(55, 55 + idLen)
  }
  return { flags, signCount, credentialId }
}

function checkClientData(
  clientDataJSON: Buffer,
  expectedType: 'webauthn.create' | 'webauthn.get',
  kind: PasskeyChallengeKind,
  rp: PasskeyRelyingParty,
  now: number,
): string {
  const clientData = parseClientData(clientDataJSON)
  if (clientData.type !== expectedType) {
    throw new PasskeyError('unexpected ceremony type')
  }
  if (!rp.origins.includes(clientData.origin)) {
    throw new PasskeyError('origin mismatch')
  }
  if (!consumeChallenge(clientData.challenge, kind, now)) {
    throw new PasskeyError('challenge expired')
  }
  return rpIdForOrigin(clientData.origin)
}

function signatureAlgorithm(alg: number): 'sha256' {
  if (!(SUPPORTED_PASSKEY_ALGS as readonly number[]).includes(alg)) {
    throw new PasskeyError('unsupported algorithm')
  }
  return 'sha256'
}

export interface PasskeyRegistrationInput {
  id: Buffer
  clientDataJSON: Buffer
  authenticatorData: Buffer
  publicKey: Buffer
  alg: number
}

export interface VerifiedPasskeyRegistration {
  id: string
  publicKey: Buffer
  alg: number
  signCount: number
}

export function verifyPasskeyRegistration(
  input: PasskeyRegistrationInput,
  rp: PasskeyRelyingParty,
  now = Date.now(),
): VerifiedPasskeyRegistration {
  signatureAlgorithm(input.alg)
  const rpId = checkClientData(input.clientDataJSON, 'webauthn.create', 'register', rp, now)
  const auth = parseAuthenticatorData(input.authenticatorData, rpId)
  if (!auth.credentialId || !sameBytes(auth.credentialId, input.id)) {
    throw new PasskeyError('credential id mismatch')
  }
  try {
    const key = createPublicKey({ key: input.publicKey, format: 'der', type: 'spki' })
    const expectedType = input.alg === -7 ? 'ec' : 'rsa'
    if (key.asymmetricKeyType !== expectedType) {
      throw new PasskeyError('public key does not match algorithm')
    }
  } catch (err) {
    if (err instanceof PasskeyError) throw err
    throw new PasskeyError('invalid public key')
  }
  return {
    id: input.id.toString('base64url'),
    publicKey: input.publicKey,
    alg: input.alg,
    signCount: auth.signCount,
  }
}

export interface PasskeyAssertionInput {
  clientDataJSON: Buffer
  authenticatorData: Buffer
  signature: Buffer
}

/** Возвращает новый счётчик подписей; бросает PasskeyError, если подпись не прошла проверку. */
export function verifyPasskeyAssertion(
  input: PasskeyAssertionInput,
  stored: { public_key: Buffer; alg: number; sign_count: number },
  rp: PasskeyRelyingParty,
  now = Date.now(),
): number {
  const hashAlg = signatureAlgorithm(stored.alg)
  const rpId = checkClientData(input.clientDataJSON, 'webauthn.get', 'login', rp, now)
  const auth = parseAuthenticatorData(input.authenticatorData, rpId)
  const clientDataHash = createHash('sha256').update(input.clientDataJSON).digest()
  const signedData = Buffer.concat([input.authenticatorData, clientDataHash])
  let ok = false
  try {
    const key = createPublicKey({ key: stored.public_key, format: 'der', type: 'spki' })
    ok = cryptoVerify(hashAlg, signedData, key, input.signature)
  } catch {
    ok = false
  }
  if (!ok) {
    throw new PasskeyError('bad signature')
  }
  // Passkey из iCloud/Google всегда шлют 0 — проверяем только «живые» счётчики.
  if (stored.sign_count > 0 && auth.signCount <= stored.sign_count) {
    throw new PasskeyError('sign counter regressed')
  }
  return auth.signCount
}

function ensurePasskeysTable(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_passkeys (
      id            TEXT PRIMARY KEY,
      public_key    BLOB NOT NULL,
      alg           INTEGER NOT NULL,
      sign_count    INTEGER NOT NULL DEFAULT 0,
      name          TEXT NOT NULL,
      created_at    TEXT NOT NULL DEFAULT (datetime('now')),
      last_used_at  TEXT
    );
  `)
}

let tableReady = false

function passkeyDb(): Database.Database {
  const db = getDb()
  if (!tableReady) {
    ensurePasskeysTable(db)
    tableReady = true
  }
  return db
}

export function listAdminPasskeys(): AdminPasskey[] {
  return passkeyDb()
    .prepare('SELECT id, name, created_at, last_used_at FROM admin_passkeys ORDER BY created_at DESC')
    .all() as AdminPasskey[]
}

export function countAdminPasskeys(): number {
  const row = passkeyDb().prepare('SELECT COUNT(*) AS n FROM admin_passkeys').get() as { n: number }
  return row.n
}

export function getStoredPasskey(id: string): StoredPasskey | null {
  const row = passkeyDb()
    .prepare('SELECT id, public_key, alg, sign_count FROM admin_passkeys WHERE id = ?')
    .get(id) as StoredPasskey | undefined
  return row ?? null
}

export function saveAdminPasskey(passkey: VerifiedPasskeyRegistration, name: string): AdminPasskey {
  const db = passkeyDb()
  if (countAdminPasskeys() >= MAX_PASSKEYS) {
    throw new PasskeyError('too many passkeys')
  }
  db.prepare(
    'INSERT OR REPLACE INTO admin_passkeys (id, public_key, alg, sign_count, name) VALUES (?, ?, ?, ?, ?)',
  ).run(passkey.id, passkey.publicKey, passkey.alg, passkey.signCount, name)
  return db
    .prepare('SELECT id, name, created_at, last_used_at FROM admin_passkeys WHERE id = ?')
    .get(passkey.id) as AdminPasskey
}

export function markAdminPasskeyUsed(id: string, signCount: number): void {
  passkeyDb()
    .prepare("UPDATE admin_passkeys SET sign_count = ?, last_used_at = datetime('now') WHERE id = ?")
    .run(signCount, id)
}

export function deleteAdminPasskey(id: string): boolean {
  return passkeyDb().prepare('DELETE FROM admin_passkeys WHERE id = ?').run(id).changes > 0
}

/** Стабильный user.id для WebAuthn: один администратор панели — один user handle. */
export function adminPasskeyUserHandle(adminUser: string): string {
  return createHash('sha256').update(`admin-panel:${adminUser}`, 'utf8').digest().subarray(0, 16).toString('base64url')
}
