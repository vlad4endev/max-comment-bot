/**
 * miniappUploads.ts
 *
 * Локальное хранилище фото миниаппа (`miniapp/uploads/...`).
 */

import fs from 'node:fs'
import path from 'node:path'

export const MINIAPP_UPLOADS_DIR = path.join(process.cwd(), 'miniapp', 'uploads')
export const MINIAPP_UPLOADS_PUBLIC_PREFIX = '/miniapp/uploads'

/** Локальный путь файла миниапп-фото (`/miniapp/uploads/...`) или null, если не наш файл / не существует. */
export function resolveMiniappUploadPath(photoUrl: string): string | null {
  const trimmed = photoUrl.trim()
  const marker = `${MINIAPP_UPLOADS_PUBLIC_PREFIX}/`
  if (!trimmed.startsWith(marker)) {
    return null
  }
  const name = trimmed.slice(marker.length)
  if (!name || name.includes('/') || name.includes('\\') || name.includes('..')) {
    return null
  }
  const abs = path.join(MINIAPP_UPLOADS_DIR, name)
  return fs.existsSync(abs) ? abs : null
}
