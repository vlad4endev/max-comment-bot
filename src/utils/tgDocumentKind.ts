import { sniffImageExtension } from './imageSniffer'

/**
 * Как публиковать Telegram-document в MAX.
 * Картинка и видео, отправленные файлом (типичные UUID-имена без показа как фото),
 * должны остаться картинкой/видео, а не карточкой «Скачать».
 */
export type TgDocumentKind = 'image' | 'video' | 'file'

export interface TgDocumentLike {
  mime_type?: string
  file_name?: string
}

const IMAGE_NAME_RE = /\.(jpe?g|png|gif|webp|heic|heif|bmp|tiff?)$/i
const VIDEO_NAME_RE = /\.(mp4|mov|webm|mkv|m4v|avi)$/i

/** Бренды ISO-BMFF, которые являются картинкой, а не роликом. */
const IMAGE_FTYP_BRANDS = new Set([
  'heic',
  'heix',
  'hevc',
  'hevx',
  'heim',
  'heis',
  'mif1',
  'msf1',
  'avif',
  'avis',
])

export function classifyTgDocument(document: TgDocumentLike | undefined): TgDocumentKind {
  const mime = document?.mime_type?.trim().toLowerCase() ?? ''
  const name = document?.file_name?.trim() ?? ''
  if (mime.startsWith('image/') || IMAGE_NAME_RE.test(name)) return 'image'
  if (mime.startsWith('video/') || VIDEO_NAME_RE.test(name)) return 'video'
  return 'file'
}

/** Сигнатура файла, когда у document нет mime и расширения (имя вида UUID). */
export function classifyBufferMedia(buffer: Buffer): 'image' | 'video' | null {
  if (sniffImageExtension(buffer)) return 'image'
  if (buffer.length >= 12 && buffer.toString('ascii', 4, 8) === 'ftyp') {
    const brand = buffer.toString('ascii', 8, 12).toLowerCase()
    if (IMAGE_FTYP_BRANDS.has(brand)) return 'image'
    return 'video'
  }
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return 'video'
  }
  return null
}

/**
 * Сначала доверяем mime/имени из Telegram. Если это «просто файл» —
 * смотрим байты: JPEG с именем UUID всё равно картинка.
 */
export function resolveTgDocumentKind(
  document: TgDocumentLike | undefined,
  buffer: Buffer,
): TgDocumentKind {
  const declared = classifyTgDocument(document)
  if (declared !== 'file') return declared
  return classifyBufferMedia(buffer) ?? 'file'
}

/** Имя для загрузки картинки в MAX. UUID без расширения API отклоняет. */
export function imageUploadName(
  buffer: Buffer,
  fileName?: string,
  mimeType?: string,
): { filename: string; contentType: string } {
  const sniffed = sniffImageExtension(buffer)
  if (sniffed === '.png') return { filename: 'photo.png', contentType: 'image/png' }
  if (sniffed === '.gif') return { filename: 'photo.gif', contentType: 'image/gif' }
  if (sniffed === '.webp') return { filename: 'photo.webp', contentType: 'image/webp' }
  if (sniffed === '.jpg') return { filename: 'photo.jpg', contentType: 'image/jpeg' }
  const mime = mimeType?.trim().toLowerCase() ?? ''
  const name = fileName?.trim().toLowerCase() ?? ''
  if (mime === 'image/png' || name.endsWith('.png')) {
    return { filename: 'photo.png', contentType: 'image/png' }
  }
  if (mime === 'image/gif' || name.endsWith('.gif')) {
    return { filename: 'photo.gif', contentType: 'image/gif' }
  }
  if (mime === 'image/webp' || name.endsWith('.webp')) {
    return { filename: 'photo.webp', contentType: 'image/webp' }
  }
  return { filename: 'photo.jpg', contentType: 'image/jpeg' }
}

/** Имя для загрузки видео в MAX: без расширения API отвечает «File extension is forbidden». */
export function videoUploadName(
  fileName: string | undefined,
  mimeType: string | undefined,
): { filename: string; contentType: string } {
  const mime = mimeType?.trim() || ''
  const contentType = mime.toLowerCase().startsWith('video/') ? mime : 'video/mp4'
  const name = fileName?.trim() || ''
  if (VIDEO_NAME_RE.test(name)) return { filename: name, contentType }
  const ct = contentType.toLowerCase()
  const ext = ct.includes('webm') ? 'webm' : ct.includes('quicktime') ? 'mov' : 'mp4'
  return { filename: `video.${ext}`, contentType }
}
