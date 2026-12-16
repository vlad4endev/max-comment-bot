/**
 * Журнал пользовательских сбоев и оценка /health/ready.
 * База в памяти, data/ не трогает.
 *   npx ts-node scripts/test-user-incidents.ts
 */
import assert from 'node:assert/strict'

import Database from 'better-sqlite3'

process.env.BOT_TOKEN = process.env.BOT_TOKEN || 'test-token'
process.env.ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID || '1'
process.env.BOT_NICKNAME = process.env.BOT_NICKNAME || 'testbot'
process.env.MAX_RECEIVE_MODE = process.env.MAX_RECEIVE_MODE || 'polling'
process.env.NODE_ENV = process.env.NODE_ENV || 'development'

async function main(): Promise<void> {
  const { incidentFingerprint, initUserIncidentSchema, writeUserIncident } = await import(
    '../src/services/userIncidentStore'
  )
  const { evaluateReady } = await import('../src/services/userVisibleReady')
  const { describeSuppressedAlerts } = await import('../src/utils/alertService')

const now = Date.parse('2026-12-17T00:00:00Z')

const duringBoot = evaluateReady({
  uptimeSec: 30,
  chainHealth: 'critical',
  chainLabel: 'Опрос Telegram не запущен — перенос не работает',
  telegramHasToken: false,
  telegramApiOk: false,
  telegramCheckedAtMs: 0,
  nowMs: now,
})
assert.equal(duringBoot.ok, true)
assert.equal(duringBoot.chainCritical, false)

const stuck = evaluateReady({
  uptimeSec: 200,
  chainHealth: 'critical',
  chainLabel: 'Есть застрявшие задачи в очереди',
  telegramHasToken: true,
  telegramApiOk: true,
  telegramCheckedAtMs: now,
  nowMs: now,
})
assert.equal(stuck.ok, false)
assert.equal(stuck.chainCritical, true)
assert.equal(stuck.reasons[0], 'Есть застрявшие задачи в очереди')

const delayed = evaluateReady({
  uptimeSec: 200,
  chainHealth: 'attention',
  chainLabel: 'Перенос работает с задержками или ошибками',
  telegramHasToken: true,
  telegramApiOk: true,
  telegramCheckedAtMs: now,
  nowMs: now,
})
assert.equal(delayed.ok, true)
assert.equal(delayed.chainCritical, false)

const telegramDown = evaluateReady({
  uptimeSec: 200,
  chainHealth: 'ok',
  chainLabel: 'Перенос постов работает',
  telegramHasToken: true,
  telegramApiOk: false,
  telegramCheckedAtMs: now,
  nowMs: now,
})
assert.equal(telegramDown.ok, false)
assert.ok(telegramDown.reasons.some((reason) => reason.includes('Telegram Bot API')))

const noToken = evaluateReady({
  uptimeSec: 200,
  chainHealth: 'ok',
  chainLabel: null,
  telegramHasToken: false,
  telegramApiOk: false,
  telegramCheckedAtMs: now,
  nowMs: now,
})
assert.equal(noToken.ok, true)

const notProbed = evaluateReady({
  uptimeSec: 200,
  chainHealth: 'ok',
  chainLabel: null,
  telegramHasToken: true,
  telegramApiOk: false,
  telegramCheckedAtMs: 0,
  nowMs: now,
})
assert.equal(notProbed.ok, true)

assert.equal(
  incidentFingerprint('api', 'GET /api/comments', 'missing post 123456789'),
  incidentFingerprint('api', 'GET /api/comments', 'missing post 987654321'),
)
assert.notEqual(
  incidentFingerprint('api', 'GET /api/comments', 'internal error'),
  incidentFingerprint('api', 'GET /api/stats', 'internal error'),
)

assert.equal(describeSuppressedAlerts(0, 'тихо'), '')
assert.match(describeSuppressedAlerts(3, 'последняя ошибка'), /ещё 3/)
assert.match(describeSuppressedAlerts(3, 'последняя ошибка'), /последняя ошибка/)

const db = new Database(':memory:')
initUserIncidentSchema(db)

const created = writeUserIncident(db, {
  source: 'miniapp',
  route: 'miniapp:sanitized /miniapp',
  rawError: 'internal error user 11111111',
  userMessage: 'Что-то пошло не так. Попробуйте ещё раз.',
  platform: 'max',
  chatId: '-100123456789',
  postId: 'post_15',
})
assert.equal(created.action, 'created')

const updated = writeUserIncident(db, {
  source: 'miniapp',
  route: 'miniapp:sanitized /miniapp',
  rawError: 'internal error user 22222222',
  userMessage: 'Что-то пошло не так. Попробуйте ещё раз.',
  platform: 'telegram',
  chatId: 'не канал',
  postId: 'post_16',
})
assert.equal(updated.action, 'updated')

const grouped = db
  .prepare(
    `SELECT hit_count, chat_id, post_id, platform, status FROM user_incidents`,
  )
  .get() as { hit_count: number; chat_id: string; post_id: string; platform: string; status: string }
assert.equal(grouped.hit_count, 2)
assert.equal(grouped.chat_id, '-100123456789')
assert.equal(grouped.post_id, 'post_16')
assert.equal(grouped.platform, 'telegram')
assert.equal(grouped.status, 'open')

db.prepare(`UPDATE user_incidents SET status = 'acked', acked_at = 1`).run()
const reopened = writeUserIncident(db, {
  source: 'miniapp',
  route: 'miniapp:sanitized /miniapp',
  rawError: 'internal error user 33333333',
  userMessage: 'Что-то пошло не так. Попробуйте ещё раз.',
})
assert.equal(reopened.action, 'reopened')
const afterReopen = db.prepare(`SELECT status, hit_count FROM user_incidents`).get() as {
  status: string
  hit_count: number
}
assert.equal(afterReopen.status, 'open')
assert.equal(afterReopen.hit_count, 3)

const empty = writeUserIncident(db, { source: 'api' })
assert.equal(empty.action, 'ignored')

const secret = writeUserIncident(db, {
  source: 'api',
  route: 'GET /api/stats',
  rawError: 'request failed https://api.telegram.org/bot123456789:AAEeeeeSecretTokenValue/getMe',
})
assert.equal(secret.action, 'created')
assert.equal(secret.action === 'created' && secret.rawError?.includes('AAEeeeeSecretTokenValue'), false)
const stored = db
  .prepare(`SELECT raw_error FROM user_incidents WHERE route = ?`)
  .get('GET /api/stats') as { raw_error: string }
assert.equal(stored.raw_error.includes('AAEeeeeSecretTokenValue'), false)
assert.match(stored.raw_error, /bot\*\*\*/)

  console.log('user incident checks passed')
}

main().catch((err: unknown) => {
  console.error(err)
  process.exit(1)
})
