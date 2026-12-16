import { getDb } from '../db/database'

export interface ClientContact {
  user_id: number
  phone: string
  full_name: string | null
  updated_at: string
}

/** Digits with optional leading `+`, 7–15 digits (E.164 range). */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') {
    return null
  }
  const digits = raw.replace(/\D/g, '')
  if (digits.length < 7 || digits.length > 15) {
    return null
  }
  return `+${digits}`
}

/**
 * Phone numbers users shared with the bot themselves (MAX «Поделиться контактом»).
 * Shown to channel admins on the client card.
 */
export class ClientContactStore {
  upsert(userId: number, phoneRaw: string, fullName?: string | null): boolean {
    const phone = normalizePhone(phoneRaw)
    if (!phone || !Number.isInteger(userId) || userId <= 0) {
      return false
    }
    const name = typeof fullName === 'string' && fullName.trim() ? fullName.trim() : null
    getDb()
      .prepare(
        `INSERT INTO client_contacts (user_id, phone, full_name, updated_at)
         VALUES (?, ?, ?, datetime('now'))
         ON CONFLICT(user_id) DO UPDATE SET
           phone = excluded.phone,
           full_name = COALESCE(excluded.full_name, client_contacts.full_name),
           updated_at = datetime('now')`,
      )
      .run(userId, phone, name)
    return true
  }

  get(userId: number): ClientContact | null {
    const row = getDb()
      .prepare('SELECT user_id, phone, full_name, updated_at FROM client_contacts WHERE user_id = ?')
      .get(userId) as ClientContact | undefined
    return row ?? null
  }
}

export const clientContactStore = new ClientContactStore()
