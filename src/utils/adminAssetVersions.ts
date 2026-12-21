import { createHash } from 'node:crypto'
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const ASSET_REF_RE = /(\/admin\/assets\/([A-Za-z0-9._/-]+\.(?:js|css)))\?v=[A-Za-z0-9._-]+/g

const hashCache = new Map<string, { mtimeMs: number; size: number; hash: string }>()

function assetContentHash(assetsRoot: string, relPath: string): string | null {
  if (relPath.split('/').includes('..')) {
    return null
  }
  const full = join(assetsRoot, relPath)
  try {
    const st = statSync(full)
    const cached = hashCache.get(full)
    if (cached && cached.mtimeMs === st.mtimeMs && cached.size === st.size) {
      return cached.hash
    }
    const hash = createHash('sha1').update(readFileSync(full)).digest('hex').slice(0, 12)
    hashCache.set(full, { mtimeMs: st.mtimeMs, size: st.size, hash })
    return hash
  } catch {
    return null
  }
}

/**
 * Подменяет `?v=…` у ссылок на `/admin/assets/*.js|css` хешем содержимого файла.
 * Ассеты с `?v=` кэшируются браузером надолго, поэтому версия обязана меняться
 * вместе с файлом — даже если её забыли поднять руками в HTML.
 */
export function withAdminAssetHashes(html: string, assetsRoot: string): string {
  return html.replace(ASSET_REF_RE, (match: string, url: string, relPath: string) => {
    const hash = assetContentHash(assetsRoot, relPath)
    return hash ? `${url}?v=${hash}` : match
  })
}
