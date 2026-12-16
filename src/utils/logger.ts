/**
 * Примеры:
 * logger.info('Бот запущен')
 * logger.error('Ошибка подключения', error)
 * logger.warn('Большой payload', { size: 150 })
 * logger.debug('Переменные окружения загружены')
 */

import { existsSync, openSync, readSync, closeSync, renameSync, statSync } from 'node:fs'
import { appendFile, mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { serializeAdminLogLine } from './adminLogFormat'

const RUNTIME_LOG_PATH = join(process.cwd(), 'data', 'runtime.log')
const MAX_LOG_SIZE = 50 * 1024 * 1024
const ADMIN_LOG_BUFFER_MAX = 500
/** Max bytes to read from the end of runtime.log for admin/log analysis. */
const RUNTIME_LOG_TAIL_BYTES = 512 * 1024
const adminLogLines: string[] = []
type LoggerLevel = 'INFO' | 'WARN' | 'ERROR' | 'DEBUG'
type LoggerListener = (event: {
  ts: string
  level: LoggerLevel
  message: string
  extra?: unknown
}) => void
const loggerListeners = new Set<LoggerListener>()

export function rotateRuntimeLogIfNeeded(): void {
  try {
    if (!existsSync(RUNTIME_LOG_PATH)) {
      return
    }
    if (statSync(RUNTIME_LOG_PATH).size > MAX_LOG_SIZE) {
      renameSync(RUNTIME_LOG_PATH, `${RUNTIME_LOG_PATH}.old`)
    }
  } catch {
    /* ignore rotation errors */
  }
}

const LOG_ROTATION_INTERVAL_MS = 60 * 60 * 1000
let logRotationInterval: ReturnType<typeof setInterval> | undefined

/** Проверка размера при старте и раз в час. */
export function startRuntimeLogRotationScheduler(): void {
  rotateRuntimeLogIfNeeded()
  stopRuntimeLogRotationScheduler()
  logRotationInterval = setInterval(() => {
    rotateRuntimeLogIfNeeded()
  }, LOG_ROTATION_INTERVAL_MS)
}

export function stopRuntimeLogRotationScheduler(): void {
  if (logRotationInterval !== undefined) {
    clearInterval(logRotationInterval)
    logRotationInterval = undefined
  }
}

function pushAdminLogLine(line: string): void {
  adminLogLines.push(line)
  if (adminLogLines.length > ADMIN_LOG_BUFFER_MAX) {
    adminLogLines.splice(0, adminLogLines.length - ADMIN_LOG_BUFFER_MAX)
  }
  rotateRuntimeLogIfNeeded()
  void mkdir(dirname(RUNTIME_LOG_PATH), { recursive: true })
    .then(() => appendFile(RUNTIME_LOG_PATH, `${line}\n`, 'utf8'))
    .catch(() => {
      /* ignore disk errors for log tail */
    })
}

export function subscribeLoggerEvents(listener: LoggerListener): () => void {
  loggerListeners.add(listener)
  return () => {
    loggerListeners.delete(listener)
  }
}

/** Последние строки консольного лога (и дубль в data/runtime.log при возможности). */
export function getAdminLogTail(maxLines: number): string[] {
  const n = Math.min(Math.max(1, maxLines), adminLogLines.length)
  return adminLogLines.slice(-n)
}

/**
 * Reads only the last ~512KB of data/runtime.log and returns up to maxLines
 * non-empty lines. Avoids loading a multi‑MB log into memory.
 */
export function readRuntimeLogTailLines(maxLines = 500): string[] {
  const capped = Math.min(Math.max(1, maxLines), 2000)
  try {
    if (!existsSync(RUNTIME_LOG_PATH)) {
      return []
    }
    const size = statSync(RUNTIME_LOG_PATH).size
    if (size <= 0) {
      return []
    }
    const readSize = Math.min(size, RUNTIME_LOG_TAIL_BYTES)
    const fd = openSync(RUNTIME_LOG_PATH, 'r')
    try {
      const buf = Buffer.alloc(readSize)
      readSync(fd, buf, 0, readSize, size - readSize)
      let text = buf.toString('utf8')
      if (size > readSize) {
        const firstNl = text.indexOf('\n')
        if (firstNl >= 0) {
          text = text.slice(firstNl + 1)
        }
      }
      return text
        .split(/\r?\n/)
        .filter((l) => l.trim() !== '')
        .slice(-capped)
    } finally {
      closeSync(fd)
    }
  } catch {
    return []
  }
}

export function getRuntimeLogPath(): string {
  return RUNTIME_LOG_PATH
}

const RESET = '\x1b[0m'
const GREEN = '\x1b[32m'
const RED = '\x1b[31m'
const YELLOW = '\x1b[33m'
const CYAN = '\x1b[36m'

const isDevelopment = process.env.NODE_ENV === 'development'

const BOT_TOKEN_IN_URL_RE = /\/bot\d+:[A-Za-z0-9_-]+\//g
const BOT_TOKEN_RE = /bot\d+:[A-Za-z0-9_-]{10,}/g
const BEARER_RE = /Bearer\s+[A-Za-z0-9._\-]+/gi
const SECRET_ASSIGN_RE =
  /((?:api[_-]?key|access[_-]?token|bot[_-]?token|password|secret|init[_-]?data)\s*["']?\s*[:=]\s*["']?)([^"',\s}]+)/gi

export function redactSecrets(value: string): string {
  return value
    .replace(BOT_TOKEN_IN_URL_RE, '/bot***/')
    .replace(BOT_TOKEN_RE, 'bot***')
    .replace(BEARER_RE, 'Bearer ***')
    .replace(SECRET_ASSIGN_RE, '$1***')
}

function axiosDataPreview(data: unknown): string | null {
  let text = ''
  try {
    if (typeof data === 'string') {
      text = data
    } else if (data == null) {
      return null
    } else if (typeof data === 'object') {
      text = JSON.stringify(data)
    } else {
      text = String(data)
    }
  } catch {
    return null
  }
  text = redactSecrets(text).replace(/\s+/g, ' ').trim()
  if (!text) {
    return null
  }
  return text.slice(0, 500)
}

function sanitizeLogExtra(extra: unknown): unknown {
  if (extra == null) {
    return extra
  }
  if (typeof extra === 'string') {
    return redactSecrets(extra)
  }
  if (typeof extra !== 'object') {
    return extra
  }
  const record = extra as {
    isAxiosError?: boolean
    name?: unknown
    message?: unknown
    code?: unknown
    response?: { status?: unknown; data?: unknown }
    err?: unknown
    cause?: { code?: unknown; name?: unknown }
  }
  if (record.isAxiosError === true || record.name === 'AxiosError' || record.name === 'AggregateError') {
    const responseData = axiosDataPreview(record.response?.data)
    return {
      name: record.name,
      message: typeof record.message === 'string' ? redactSecrets(record.message) : record.message,
      code: record.code ?? record.cause?.code ?? null,
      status: record.response?.status ?? null,
      ...(responseData ? { responseData } : {}),
    }
  }
  if (record.err != null) {
    return { ...record, err: sanitizeLogExtra(record.err) }
  }
  return extra
}

export class Logger {
  /**
   * @example logger.info('Бот запущен')
   * @example logger.info('Событие', { id: 1 })
   */
  info(message: string, data?: any): void {
    this.emit('INFO', GREEN, message, console.log, data)
  }

  /**
   * @example logger.error('Ошибка подключения', error)
   */
  error(message: string, error?: any): void {
    this.emit('ERROR', RED, message, console.error, error)
  }

  /**
   * @example logger.warn('Большой payload', { size: 150 })
   */
  warn(message: string, data?: any): void {
    this.emit('WARN', YELLOW, message, console.warn, data)
  }

  /**
   * Только при NODE_ENV === 'development'.
   * @example logger.debug('Переменные окружения загружены')
   */
  debug(message: string, data?: any): void {
    if (!isDevelopment) {
      return
    }
    this.emit('DEBUG', CYAN, message, console.log, data)
  }

  private emit(
    level: string,
    color: string,
    message: string,
    write: typeof console.log,
    extra?: any,
  ): void {
    const timestamp = new Date().toISOString()
    const header = `${color}${timestamp} [${level}] ${message}${RESET}`
    pushAdminLogLine(serializeAdminLogLine(level, message, extra !== undefined ? sanitizeLogExtra(extra) : extra))

    const safeExtra = extra !== undefined ? sanitizeLogExtra(extra) : undefined
    if (safeExtra !== undefined) {
      write(header, safeExtra)
    } else {
      write(header)
    }
    const normalizedLevel = level as LoggerLevel
    for (const listener of loggerListeners) {
      try {
        listener({
          ts: timestamp,
          level: normalizedLevel,
          message,
          ...(safeExtra !== undefined ? { extra: safeExtra } : {}),
        })
      } catch {
        /* never break logging due to listener errors */
      }
    }
  }
}

/**
 * @example logger.info('Бот запущен')
 * @example logger.error('Ошибка подключения', error)
 * @example logger.warn('Большой payload', { size: 150 })
 * @example logger.debug('Переменные окружения загружены')
 */
export const logger = new Logger()
