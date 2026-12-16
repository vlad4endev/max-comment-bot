import fs from 'node:fs'
import path from 'node:path'

import { getDb } from '../db/database'
import { logger } from '../utils/logger'

/**
 * Сборщик осиротевших фото Mini App: файл попадает в uploads при выборе в композиторе,
 * а привязывается к комментарию только после успешной отправки. Брошенные файлы
 * (композитор закрыли, отправка упала) копились бы бесконечно.
 * Тот же каталог, что MINIAPP_UPLOADS_DIR в api/routes.ts: <cwd>/miniapp/uploads.
 */
const UPLOADS_DIR = path.join(process.cwd(), 'miniapp', 'uploads')
/** Файл считается брошенным только спустя сутки — запас на медленную отправку. */
const ORPHAN_MIN_AGE_MS = 24 * 60 * 60 * 1000
const GC_INTERVAL_MS = 60 * 60 * 1000
const FIRST_RUN_DELAY_MS = 5 * 60 * 1000

const SAFE_NAME_RE = /^[A-Za-z0-9._-]+$/

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (m) => `\\${m}`)
}

export interface UploadsGcResult {
  candidates: number
  removed: number
}

export function runUploadsGcOnce(nowMs: number = Date.now()): UploadsGcResult {
  let entries: fs.Dirent[]
  try {
    entries = fs.readdirSync(UPLOADS_DIR, { withFileTypes: true })
  } catch {
    return { candidates: 0, removed: 0 }
  }

  const isReferenced = getDb().prepare(
    "SELECT 1 AS ok FROM comments WHERE data LIKE ? ESCAPE '\\' LIMIT 1",
  )

  let candidates = 0
  let removed = 0
  for (const entry of entries) {
    if (!entry.isFile() || !SAFE_NAME_RE.test(entry.name)) {
      continue
    }
    const filePath = path.join(UPLOADS_DIR, entry.name)
    let stat: fs.Stats
    try {
      stat = fs.statSync(filePath)
    } catch {
      continue
    }
    if (nowMs - stat.mtimeMs < ORPHAN_MIN_AGE_MS) {
      continue
    }
    candidates += 1
    const row = isReferenced.get(`%${escapeLike(entry.name)}%`) as { ok: number } | undefined
    if (row !== undefined) {
      continue
    }
    try {
      fs.unlinkSync(filePath)
      removed += 1
    } catch (err: unknown) {
      logger.warn('uploads GC: failed to remove orphan file', { file: entry.name, err })
    }
  }
  return { candidates, removed }
}

/** Запускает периодическую чистку; возвращает функцию остановки. */
export function startUploadsGc(): () => void {
  const run = (): void => {
    try {
      const result = runUploadsGcOnce()
      if (result.removed > 0) {
        logger.info('uploads GC: removed orphan files', result)
      }
    } catch (err: unknown) {
      logger.warn('uploads GC: run failed', { err })
    }
  }
  const timer = setInterval(run, GC_INTERVAL_MS)
  timer.unref()
  const first = setTimeout(run, FIRST_RUN_DELAY_MS)
  first.unref()
  return () => {
    clearInterval(timer)
    clearTimeout(first)
  }
}
