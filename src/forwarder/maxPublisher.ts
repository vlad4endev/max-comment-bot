import fs from 'node:fs/promises'
import path from 'node:path'

import axios from 'axios'
import FormData from 'form-data'

import { formatAxiosRequestError } from '../utils/axiosApiError'
import { prepareMessengerHtmlText } from '../utils/messengerHtml'
import { imageUploadName, resolveTgDocumentKind, videoUploadName } from '../utils/tgDocumentKind'

/** Официальный API MAX (как в @maxhub/max-bot-api). Старый botapi.max.ru/messages/sendMessage даёт 404. */
const MAX_API = 'https://platform-api.max.ru'
/** Таймаут отправки сообщения (мс). */
const MAX_MESSAGE_TIMEOUT_MS = 20_000
/** Таймаут слота uploads + загрузки файла (мс). */
const MAX_UPLOAD_TIMEOUT_MS = 120_000
/** Таймаут скачивания внешнего медиа перед upload (мс). */
const MAX_DOWNLOAD_TIMEOUT_MS = 60_000

function maxAuthHeaders(token: string): Record<string, string> {
  return { Authorization: token.trim() }
}

async function postMessage(
  token: string,
  chatId: string,
  body: Record<string, unknown>,
): Promise<void> {
  try {
    await axios.post(`${MAX_API}/messages`, body, {
      params: { chat_id: chatId },
      headers: {
        ...maxAuthHeaders(token),
        'Content-Type': 'application/json',
      },
      timeout: MAX_MESSAGE_TIMEOUT_MS,
    })
  } catch (err: unknown) {
    throw new Error(formatAxiosRequestError(err))
  }
}

async function uploadBufferToMax(
  token: string,
  type: 'image' | 'video' | 'file',
  buffer: Buffer,
  filename: string,
  contentType: string,
): Promise<string> {
  try {
    const slot = await axios.post<{ url: string; token?: string }>(`${MAX_API}/uploads`, null, {
      params: { type },
      headers: maxAuthHeaders(token),
      timeout: MAX_UPLOAD_TIMEOUT_MS,
    })
    const uploadUrl = slot.data.url
    const uploadToken = slot.data.token
    const form = new FormData()
    form.append('data', buffer, { filename, contentType })
    await axios.post(uploadUrl, form, {
      headers: form.getHeaders(),
      timeout: MAX_UPLOAD_TIMEOUT_MS,
    })
    if (!uploadToken) {
      throw new Error('MAX upload: missing token in uploads response')
    }
    return uploadToken
  } catch (err: unknown) {
    throw new Error(formatAxiosRequestError(err))
  }
}

type MaxAttachmentType = 'image' | 'video' | 'file'

interface MaxAttachmentFromFile {
  type: MaxAttachmentType
  filePath: string
  filename?: string
  contentType?: string
}

function documentKindFromBuffer(
  buffer: Buffer,
  filename: string,
  contentType: string,
): { type: MaxAttachmentType; filename: string; contentType: string } {
  const kind = resolveTgDocumentKind({ file_name: filename, mime_type: contentType }, buffer)
  if (kind === 'image') {
    const meta = imageUploadName(buffer, filename, contentType)
    return { type: 'image', filename: meta.filename, contentType: meta.contentType }
  }
  if (kind === 'video') {
    const meta = videoUploadName(filename, contentType)
    return { type: 'video', filename: meta.filename, contentType: meta.contentType }
  }
  return {
    type: 'file',
    filename: filename.trim() || 'file.bin',
    contentType: contentType.trim() || 'application/octet-stream',
  }
}

async function uploadFileToMaxAttachmentToken(
  token: string,
  item: MaxAttachmentFromFile,
): Promise<{ type: MaxAttachmentType; payload: { token: string } }> {
  const buffer = await fs.readFile(item.filePath)
  const fallbackName = path.basename(item.filePath)
  let type = item.type
  let filename = item.filename ?? fallbackName
  let contentType =
    item.contentType ??
    (item.type === 'image'
      ? 'image/jpeg'
      : item.type === 'video'
        ? 'video/mp4'
        : 'application/octet-stream')
  if (item.type === 'file') {
    const kind = documentKindFromBuffer(buffer, filename, contentType)
    type = kind.type
    filename = kind.filename
    contentType = kind.contentType
  }
  const uploadToken = await uploadBufferToMax(token, type, buffer, filename, contentType)
  return { type, payload: { token: uploadToken } }
}

export interface MaxSendOptions {
  keyboard?: { text: string; url: string }[][] | null
  /** @deprecated use keyboard */
  button?: { text: string; url: string }
}

function resolveMaxKeyboard(options?: MaxSendOptions): { text: string; url: string }[][] | null {
  if (options?.keyboard?.length) return options.keyboard
  if (options?.button) return [[options.button]]
  return null
}

function buildMaxTextPayload(text: string, maxLen = 4000): { text: string; format?: 'html' } {
  const prepared = prepareMessengerHtmlText(text, { platform: 'max' })
  const payload: { text: string; format?: 'html' } = {
    text: prepared.text.slice(0, maxLen) || '\u00a0',
  }
  if (prepared.parseMode) {
    payload.format = 'html'
  }
  return payload
}

function maxInlineKeyboardAttachment(keyboard: { text: string; url: string }[][]): {
  type: 'inline_keyboard'
  payload: { buttons: { type: 'link'; text: string; url: string }[][] }
} {
  return {
    type: 'inline_keyboard',
    payload: {
      buttons: keyboard.map((row) =>
        row.map((btn) => ({ type: 'link' as const, text: btn.text.slice(0, 64), url: btn.url })),
      ),
    },
  }
}

export async function sendTextToMax(
  token: string,
  chatId: string,
  text: string,
  options?: MaxSendOptions,
): Promise<void> {
  const body = buildMaxTextPayload(text)
  const keyboard = resolveMaxKeyboard(options)
  const attachments = keyboard ? [maxInlineKeyboardAttachment(keyboard)] : undefined
  await postMessage(token, chatId, {
    ...body,
    ...(attachments ? { attachments } : {}),
  })
}

export async function sendPhotoFileToMax(
  token: string,
  chatId: string,
  filePath: string,
  caption: string,
  options?: MaxSendOptions,
): Promise<void> {
  const buffer = await fs.readFile(filePath)
  const name = path.basename(filePath)
  const uploadToken = await uploadBufferToMax(token, 'image', buffer, name, 'image/jpeg')
  const attachments: Record<string, unknown>[] = [
    { type: 'image', payload: { token: uploadToken } },
  ]
  const keyboard = resolveMaxKeyboard(options)
  if (keyboard) {
    attachments.push(maxInlineKeyboardAttachment(keyboard))
  }
  await postMessage(token, chatId, {
    ...buildMaxTextPayload(caption, 1024),
    attachments,
  })
}

export async function sendVideoFileToMax(
  token: string,
  chatId: string,
  filePath: string,
  caption: string,
  options?: MaxSendOptions,
): Promise<void> {
  const buffer = await fs.readFile(filePath)
  const name = path.basename(filePath)
  const ext = path.extname(name).toLowerCase()
  const contentType =
    ext === '.webm' ? 'video/webm' : ext === '.mov' ? 'video/quicktime' : 'video/mp4'
  const uploadToken = await uploadBufferToMax(token, 'video', buffer, name, contentType)
  const attachments: Record<string, unknown>[] = [
    { type: 'video', payload: { token: uploadToken } },
  ]
  const keyboard = resolveMaxKeyboard(options)
  if (keyboard) {
    attachments.push(maxInlineKeyboardAttachment(keyboard))
  }
  await postMessage(token, chatId, {
    ...buildMaxTextPayload(caption, 1024),
    attachments,
  })
}

export async function sendDocumentFileToMax(
  token: string,
  chatId: string,
  filePath: string,
  caption: string,
  options?: { filename?: string; contentType?: string },
): Promise<void> {
  const buffer = await fs.readFile(filePath)
  const name = options?.filename ?? path.basename(filePath)
  const contentType = options?.contentType ?? 'application/octet-stream'
  const kind = documentKindFromBuffer(buffer, name, contentType)
  const uploadToken = await uploadBufferToMax(token, kind.type, buffer, kind.filename, kind.contentType)
  await postMessage(token, chatId, {
    text: caption.substring(0, 1024) || '\u00a0',
    attachments: [{ type: kind.type, payload: { token: uploadToken } }],
  })
}

export async function sendPhotoToMax(
  token: string,
  chatId: string,
  photoUrl: string,
  caption: string,
): Promise<void> {
  const response = await axios.get(photoUrl, {
    responseType: 'arraybuffer',
    timeout: MAX_DOWNLOAD_TIMEOUT_MS,
  })
  const buffer = Buffer.from(response.data)
  const uploadToken = await uploadBufferToMax(
    token,
    'image',
    buffer,
    'photo.jpg',
    'image/jpeg',
  )
  await postMessage(token, chatId, {
    text: caption.substring(0, 1024) || '\u00a0',
    attachments: [{ type: 'image', payload: { token: uploadToken } }],
  })
}

export async function sendVideoToMax(
  token: string,
  chatId: string,
  videoUrl: string,
  caption: string,
): Promise<void> {
  const response = await axios.get(videoUrl, {
    responseType: 'arraybuffer',
    timeout: MAX_DOWNLOAD_TIMEOUT_MS,
  })
  const buffer = Buffer.from(response.data)
  const name = guessFilenameFromUrl(videoUrl, 'video.mp4')
  const ext = path.extname(name).toLowerCase()
  const filename = ext === '.mp4' || ext === '.webm' || ext === '.mov' ? name : `${name}.mp4`
  const contentType =
    ext === '.webm' ? 'video/webm' : ext === '.mov' ? 'video/quicktime' : 'video/mp4'
  const uploadToken = await uploadBufferToMax(token, 'video', buffer, filename, contentType)
  await postMessage(token, chatId, {
    text: caption.substring(0, 1024) || '\u00a0',
    attachments: [{ type: 'video', payload: { token: uploadToken } }],
  })
}

export async function sendDocumentToMax(
  token: string,
  chatId: string,
  documentUrl: string,
  caption: string,
  options?: { filename?: string; contentType?: string },
): Promise<void> {
  const response = await axios.get(documentUrl, {
    responseType: 'arraybuffer',
    timeout: MAX_DOWNLOAD_TIMEOUT_MS,
  })
  const buffer = Buffer.from(response.data)
  const name = options?.filename ?? guessFilenameFromUrl(documentUrl, 'file.bin')
  const contentType = options?.contentType ?? 'application/octet-stream'
  const kind = documentKindFromBuffer(buffer, name, contentType)
  const uploadToken = await uploadBufferToMax(token, kind.type, buffer, kind.filename, kind.contentType)
  await postMessage(token, chatId, {
    text: caption.substring(0, 1024) || '\u00a0',
    attachments: [{ type: kind.type, payload: { token: uploadToken } }],
  })
}

export async function sendMediaAlbumFilesToMax(
  token: string,
  chatId: string,
  caption: string,
  media: MaxAttachmentFromFile[],
  options?: MaxSendOptions,
): Promise<void> {
  if (media.length === 0) {
    throw new Error('MAX album: empty media list')
  }
  const uploaded = await Promise.all(media.map((item) => uploadFileToMaxAttachmentToken(token, item)))
  const gallery = uploaded.filter((item) => item.type !== 'file')
  const files = uploaded.filter((item) => item.type === 'file')
  const groups = [
    ...(gallery.length > 0 ? [gallery] : []),
    ...files.map((item) => [item]),
  ]
  for (let i = 0; i < groups.length; i += 1) {
    const attachments: Record<string, unknown>[] = groups[i]!.map((item) => item)
    const keyboard = i === 0 ? resolveMaxKeyboard(options) : null
    if (keyboard) {
      attachments.push(maxInlineKeyboardAttachment(keyboard))
    }
    await postMessage(token, chatId, {
      ...buildMaxTextPayload(i === 0 ? caption : '', 1024),
      attachments,
    })
  }
}

function guessFilenameFromUrl(url: string, fallback: string): string {
  try {
    const u = new URL(url)
    const base = path.basename(u.pathname)
    if (base && base !== '/' && base !== '') {
      return decodeURIComponent(base)
    }
  } catch {
    /* ignore */
  }
  return fallback
}
