/**
 * telegramCommentMedia.ts
 *
 * Фото из комментариев Telegram → локальное хранилище миниаппа
 * (`miniapp/uploads/...`), чтобы комментарий-фото появился в MAX.
 * Раньше фото из TG-комментариев молча выбрасывались (переносился только текст).
 */

import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

import { getTgFileUrl } from '../forwarder/telegramReader'
import { telegramAxios } from '../utils/telegramAxios'
import { logger } from '../utils/logger'
import { MINIAPP_UPLOADS_DIR, MINIAPP_UPLOADS_PUBLIC_PREFIX } from '../utils/miniappUploads'

const DOWNLOAD_TIMEOUT_MS = 45_000
const MAX_BYTES = 8 * 1024 * 1024

const EXT_BY_MAGIC: Array<{ test: (b: Buffer) => boolean; ext: string }> = [
  {
    test: (b) => b.length >= 3 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46,
    ext: '.gif',
  },
  {
    test: (b) =>
      b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
    ext: '.png',
  },
  {
    test: (b) =>
      b.length >= 12 &&
      b[0] === 0x52 &&
      b[1] === 0x49 &&
      b[2] === 0x46 &&
      b[3] === 0x46 &&
      b[8] === 0x57 &&
      b[9] === 0x45 &&
      b[10] === 0x42 &&
      b[11] === 0x50,
    ext: '.webp',
  },
]

function guessExtension(buffer: Buffer): string {
  for (const { test, ext } of EXT_BY_MAGIC) {
    if (test(buffer)) {
      return ext
    }
  }
  return '.jpg'
}

/**
 * Скачивает TG-фото (file_id) и сохраняет в miniapp/uploads.
 * @returns публичный URL (`/miniapp/uploads/...`) или null при сбое скачивания.
 */
export async function saveTgPhotoToMiniappUploads(
  tgToken: string,
  fileId: string,
): Promise<string | null> {
  try {
    const url = await getTgFileUrl(tgToken, fileId)
    if (!url) {
      return null
    }
    const res = await telegramAxios.get<ArrayBuffer>(url, {
      responseType: 'arraybuffer',
      timeout: DOWNLOAD_TIMEOUT_MS,
      maxContentLength: MAX_BYTES,
      maxBodyLength: MAX_BYTES,
    })
    const buffer = Buffer.from(res.data)
    if (buffer.length === 0) {
      return null
    }
    fs.mkdirSync(MINIAPP_UPLOADS_DIR, { recursive: true })
    const filename = `${Date.now()}-${randomUUID()}${guessExtension(buffer)}`
    fs.writeFileSync(path.join(MINIAPP_UPLOADS_DIR, filename), buffer)
    return `${MINIAPP_UPLOADS_PUBLIC_PREFIX}/${filename}`
  } catch (err: unknown) {
    logger.warn('[tgCommentSync] photo download failed', {
      fileIdSuffix: fileId.slice(-8),
      err,
    })
    return null
  }
}
