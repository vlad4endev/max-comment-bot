/**
 * Регрессия переноса постов TG→MAX (по инциденту из продакшена):
 *  - альбом с 2+ файловыми вложениями больше не уходит бесконечным ретраем
 *    с 400 «Must be only one file attachment in message» — вложения делятся
 *    на отдельные сообщения MAX;
 *  - задержка ретраев постов эскалируется (30 сек навсегда → минута/15 мин/час);
 *  - зависший пост уходит в dead-letter и повторяется в очередь ПОСТОВ
 *    (а не комментариев).
 * Пишет в data/ — запускайте на копии проекта (см. TESTING.md).
 *   BOT_TOKEN=x ADMIN_CHAT_ID=1 BOT_NICKNAME=x npx ts-node scripts/test-forward-album-retry.ts
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const dataDir = path.resolve(__dirname, '../data')
fs.rmSync(dataDir, { recursive: true, force: true })
fs.mkdirSync(dataDir, { recursive: true })
fs.writeFileSync(
  path.join(process.cwd(), 'data', 'admin-panel-state.json'),
  JSON.stringify({
    tg_chains: [{ id: 'chainA', active: true, forward_comments: true, max_chat_id: 1, max_title: 'A' }],
  }),
)

async function main(): Promise<void> {
  const { ensureAdminPanelStateLoaded } = await import('../src/api/adminPanelState')
  await ensureAdminPanelStateLoaded()
  const queue = await import('../src/services/tgChainForwardQueue')
  const { splitAlbumAttachmentsForMax } = await import('../src/services/tgChainForwarder')
  const deadLetter = await import('../src/services/commentDeadLetterStore')

  // 1. MAX не принимает 2+ файловых вложения в одном сообщении: делим.
  const att = (type: 'image' | 'video' | 'file', n: number) => ({
    type,
    payload: { token: `t${n}` },
  })
  const groups = splitAlbumAttachmentsForMax([
    att('image', 1),
    att('file', 2),
    att('image', 3),
    att('video', 4),
    att('file', 5),
  ])
  assert.equal(groups.length, 4, 'images together, every non-image separately')
  assert.deepEqual(
    groups[0]!.map((a) => a.type),
    ['image', 'image'],
    'images stay in one message',
  )
  for (const group of groups.slice(1)) {
    assert.equal(group.length, 1, 'one non-image attachment per message')
  }
  assert.deepEqual(splitAlbumAttachmentsForMax([]), [])
  assert.deepEqual(
    splitAlbumAttachmentsForMax([att('image', 1), att('image', 2)]).length,
    1,
    'photo album stays one message',
  )

  // 2. Эскалация задержки ретраев постов: без неё зависший пост долбит MAX
  //    каждые 30 секунд вечно (60k+ попыток в проде).
  assert.equal(queue.forwardRetryDelayMs(1), 1_000)
  assert.equal(queue.forwardRetryDelayMs(5), 16_000)
  assert.equal(queue.forwardRetryDelayMs(6), 60_000)
  assert.equal(queue.forwardRetryDelayMs(20), 15 * 60_000)
  assert.equal(queue.forwardRetryDelayMs(60), 60 * 60_000)
  assert.equal(queue.forwardRetryDelayMs(5_000), 60 * 60_000, 'quarantine delay after 60 attempts')

  // 3. Зависший пост: dead-letter → «повторить» возвращает его в очередь ПОСТОВ.
  const messages = [
    { message_id: 212467, chat: { id: -1001824489499 }, media_group_id: 'g1', photo: [{ file_id: 'p1' }] },
    { message_id: 212468, chat: { id: -1001824489499 }, media_group_id: 'g1', document: { file_id: 'd1' } },
  ]
  deadLetter.recordDeadLetter({
    direction: 'tg_to_max',
    kind: 'dead',
    chainId: 'chainA',
    refKey: 'chainA:-1001824489499:g1',
    tgMessageId: 212467,
    reason: 'пост не перенесён за 80 попыток — 400: Must be only one file attachment in message',
    attempts: 80,
    payload: JSON.stringify({ forwardJob: { tgToken: 'tokA', messages } }),
  })
  assert.equal(queue.countForwardQueueJobs(), 0)
  const open = deadLetter.listDeadLetters({ chainId: 'chainA', kind: 'dead' })
  assert.equal(open.length, 1)
  assert.equal(deadLetter.retryDeadLetter(open[0]!.id), true, 'post job requeued')
  assert.equal(queue.countForwardQueueJobs(), 1, 'post job back in the forward queue')
  const views = queue.listForwardQueueJobViews()
  assert.deepEqual(views[0]!.message_ids, [212467, 212468], 'both album messages restored')
  assert.equal(views[0]!.attempts, 0, 'fresh attempt counter')
  assert.equal(deadLetter.listDeadLetters({ chainId: 'chainA', kind: 'dead' }).length, 0)

  console.log('OK: forward album/retry regressions')
  process.exit(0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
