/**
 * Проверка реального типа изображения по магическим байтам.
 * mimetype от клиента недоверенный: polyglot-файл (HTML в .jpg) с нашего origin
 * мог бы выполниться в браузере зрителя без nosniff.
 */

export type SniffedImageExt = '.jpg' | '.png' | '.gif' | '.webp'

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

function matchesAt(buf: Buffer, bytes: number[], offset: number): boolean {
  if (buf.length < offset + bytes.length) {
    return false
  }
  for (let i = 0; i < bytes.length; i += 1) {
    if (buf[offset + i] !== bytes[i]) {
      return false
    }
  }
  return true
}

function matchesAscii(buf: Buffer, text: string, offset: number): boolean {
  if (buf.length < offset + text.length) {
    return false
  }
  return buf.subarray(offset, offset + text.length).toString('ascii') === text
}

/** Возвращает расширение по сигнатуре или null, если содержимое — не растровое изображение. */
export function sniffImageExtension(head: Buffer): SniffedImageExt | null {
  if (matchesAt(head, [0xff, 0xd8, 0xff], 0)) {
    return '.jpg'
  }
  if (matchesAt(head, PNG_SIG, 0)) {
    return '.png'
  }
  if (matchesAscii(head, 'GIF87a', 0) || matchesAscii(head, 'GIF89a', 0)) {
    return '.gif'
  }
  if (matchesAscii(head, 'RIFF', 0) && matchesAscii(head, 'WEBP', 8)) {
    return '.webp'
  }
  return null
}
