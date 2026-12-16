import axios from 'axios'
import FormData from 'form-data'

/** Кусок resumable-загрузки. Видео на CDN MAX (okcdn) принимается Content-Range, не multipart. */
const VIDEO_RANGE_CHUNK_BYTES = 4 * 1024 * 1024

export function tokenFromUploadUrl(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    for (const key of ['token', 'tk', 'upload_token']) {
      const value = parsed.searchParams.get(key)?.trim()
      if (value) return value
    }
  } catch {
    /* ignore */
  }
  return null
}

function tokenFromJson(value: unknown): string | null {
  if (typeof value === 'string' && value.trim() && !value.trim().startsWith('<')) {
    return value.trim()
  }
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  if (typeof record.token === 'string' && record.token.trim()) return record.token.trim()
  if (record.photos && typeof record.photos === 'object') {
    const entries = Object.values(record.photos as Record<string, unknown>)
    for (let i = entries.length - 1; i >= 0; i -= 1) {
      const token = tokenFromJson(entries[i])
      if (token) return token
    }
  }
  if (record.payload && typeof record.payload === 'object') {
    return tokenFromJson(record.payload)
  }
  return null
}

/**
 * Тело ответа CDN. Видео часто приходит как XML `<retval>1</retval>` при уже выданном токене.
 * JSON.parse на таком теле роняет загрузку, и пост уходит в MAX без ролика.
 */
export function tokenFromMaxUploadBody(
  body: unknown,
  slotToken?: string | null,
  uploadUrl?: string | null,
): string {
  const text = typeof body === 'string' ? body.trim() : ''
  const fallback = slotToken?.trim() || tokenFromUploadUrl(uploadUrl)
  if (!text || text.startsWith('<')) {
    const match = text.match(/<retval>\s*(-?\d+)\s*<\/retval>/i)
    const code = match ? Number(match[1]) : null
    if (code != null && code !== 1) {
      throw new Error(`MAX upload rejected (retval ${code})`)
    }
    if (fallback) return fallback
    throw new Error(`MAX upload: no token (${text.slice(0, 180) || 'empty body'})`)
  }
  let parsed: unknown = text
  if (text.startsWith('{') || text.startsWith('[')) {
    try {
      parsed = JSON.parse(text) as unknown
    } catch {
      parsed = text
    }
  }
  const token = tokenFromJson(parsed) ?? fallback
  if (token) return token
  throw new Error(`MAX upload: no token (${text.slice(0, 180)})`)
}

function safeUploadFilename(filename: string): string {
  return filename.replace(/[\r\n"]/g, '').trim() || 'file.bin'
}

async function uploadVideoByRange(
  uploadUrl: string,
  buffer: Buffer,
  filename: string,
  timeoutMs: number,
  maxBytes: number,
): Promise<void> {
  const size = buffer.length
  if (size <= 0) {
    throw new Error('MAX video upload: empty file')
  }
  const safeName = safeUploadFilename(filename)
  for (let start = 0; start < size; start += VIDEO_RANGE_CHUNK_BYTES) {
    const end = Math.min(start + VIDEO_RANGE_CHUNK_BYTES, size) - 1
    const chunk = buffer.subarray(start, end + 1)
    const res = await axios.post<string>(uploadUrl, chunk, {
      headers: {
        'Content-Disposition': `attachment; filename="${safeName}"`,
        'Content-Range': `bytes ${start}-${end}/${size}`,
        'Content-Type': 'application/x-binary; charset=x-user-defined',
        'X-File-Name': safeName,
        'X-Uploading-Mode': 'parallel',
        Connection: 'keep-alive',
      },
      timeout: timeoutMs,
      maxBodyLength: maxBytes,
      maxContentLength: maxBytes,
      responseType: 'text',
      transformResponse: [(data) => data],
      validateStatus: () => true,
    })
    if (res.status >= 400) {
      throw new Error(`MAX video upload HTTP ${res.status}: ${String(res.data).slice(0, 200)}`)
    }
    const text = typeof res.data === 'string' ? res.data : ''
    const match = text.match(/<retval>\s*(-?\d+)\s*<\/retval>/i)
    const code = match ? Number(match[1]) : null
    if (code != null && code !== 1) {
      throw new Error(`MAX video upload rejected (retval ${code})`)
    }
  }
}

/** Загрузка байтов на URL из POST /uploads. Видео с токеном — resumable, остальное — multipart. */
export async function uploadToMaxCdn(options: {
  uploadUrl: string
  slotToken?: string | null
  type: 'image' | 'video' | 'file' | 'audio'
  buffer: Buffer
  filename: string
  contentType: string
  timeoutMs: number
  maxBytes: number
}): Promise<string> {
  const slotToken = options.slotToken?.trim() || null
  if (options.type === 'video' && slotToken) {
    await uploadVideoByRange(
      options.uploadUrl,
      options.buffer,
      options.filename,
      options.timeoutMs,
      options.maxBytes,
    )
    return slotToken
  }
  const form = new FormData()
  form.append('data', options.buffer, {
    filename: safeUploadFilename(options.filename),
    contentType: options.contentType,
  })
  const uploaded = await axios.post<string>(options.uploadUrl, form, {
    headers: form.getHeaders(),
    timeout: options.timeoutMs,
    maxContentLength: options.maxBytes,
    maxBodyLength: options.maxBytes,
    responseType: 'text',
    transformResponse: [(data) => data],
  })
  return tokenFromMaxUploadBody(uploaded.data, slotToken, options.uploadUrl)
}
