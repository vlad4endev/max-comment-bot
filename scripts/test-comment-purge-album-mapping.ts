/**
 * Регрессия SQL синхронизации комментариев:
 *  - purge/подсчёт «недоставляемых» не списывает комментарий, если у max_mid есть
 *    хотя бы одна строка маппинга с рабочим тредом (альбом = несколько строк);
 *  - chat-scoped очередь MAX→TG не зависит от знака chat_id (ABS);
 *  - повтор из dead-letter сбрасывает бэкофф отправки;
 *  - markCommentUndeliverable убирает пустой комментарий из очереди.
 * Пишет в data/ — запускайте на копии проекта (см. TESTING.md).
 *   BOT_TOKEN=x ADMIN_CHAT_ID=1 BOT_NICKNAME=x npx ts-node scripts/test-comment-purge-album-mapping.ts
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
  const { getDb } = await import('../src/db/database')
  const { commentStore } = await import('../src/services/commentStore')
  const {
    countStaleUndeliverableComments,
    countFreshBlockedComments,
    purgeStaleUndeliverableComments,
  } = await import('../src/services/commentSyncDiagnostics')
  const deadLetter = await import('../src/services/commentDeadLetterStore')
  const backoff = await import('../src/services/commentSyncBackoff')
  const db = getDb()

  const old = '2020-01-01T00:00:00.000Z'
  db.pragma('foreign_keys = OFF')
  const insertPost = db.prepare(
    "INSERT INTO posts (post_id, chat_id, message_mid, text, comment_count, timestamp, data) VALUES (?, ?, ?, 't', 0, ?, '{}')",
  )
  const insertMapping = db.prepare(
    `INSERT INTO post_comment_mapping (chain_id, tg_msg_id, max_mid, tg_chat_id, tg_thread_chat_id, tg_thread_msg_id)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )

  // 1. Альбом: у одного max_mid несколько строк маппинга (у остальных кадров треда нет),
  //    но у первого — есть. Комментарий доставляем — purge не должен его списывать.
  insertPost.run('pAlbum', 1, 'midAlbum', old)
  insertMapping.run('chainA', 201, 'midAlbum', -100, -100, 9001)
  insertMapping.run('chainA', 202, 'midAlbum', -100, null, null)
  insertMapping.run('chainA', 203, 'midAlbum', -100, -100, 0)
  const albumComment = commentStore.saveComment({
    post_id: 'pAlbum',
    user_id: 1,
    username: 'u',
    text: 'к альбому',
  })
  assert.equal(countStaleUndeliverableComments('chainA'), 0, 'album comment is deliverable')
  assert.equal(countFreshBlockedComments('chainA'), 0, 'album comment is not fresh-blocked')
  assert.equal(purgeStaleUndeliverableComments('chainA', 100), 0, 'album comment not purged')
  assert.ok(
    commentStore
      .listCommentsPendingMaxToTelegramForChat(1, 10)
      .some((c) => c.comment_id === albumComment.comment_id),
    'album comment stays in the pending queue',
  )

  // 2. Пост без единого рабочего треда — списывается как раньше.
  insertPost.run('pLonely', 1, 'midLonely', old)
  insertMapping.run('chainA', 301, 'midLonely', -100, null, null)
  const lonelyComment = commentStore.saveComment({
    post_id: 'pLonely',
    user_id: 1,
    username: 'u',
    text: 'к одинокому',
  })
  assert.equal(countStaleUndeliverableComments('chainA'), 1, 'threadless comment is undeliverable')
  assert.equal(purgeStaleUndeliverableComments('chainA', 100), 1, 'threadless comment purged')
  const purgedRow = db
    .prepare('SELECT tg_comment_id FROM comments WHERE comment_id = ?')
    .get(lonelyComment.comment_id) as { tg_comment_id: number }
  assert.ok(purgedRow.tg_comment_id < 0, 'written off with sentinel')

  // 3. Повтор из dead-letter сбрасывает бэкофф — иначе «повторить» не работает до часа.
  const retryKey = backoff.commentSendRetryKey('comment', lonelyComment.comment_id)
  backoff.recordSendFailure(retryKey)
  assert.equal(backoff.isInBackoff(retryKey), true, 'backoff recorded')
  const dead = deadLetter.listDeadLetters({ chainId: 'chainA', kind: 'dead' })
  assert.equal(dead.length, 1)
  assert.equal(dead[0]!.comment_id, lonelyComment.comment_id)
  assert.equal(deadLetter.retryDeadLetter(dead[0]!.id), true, 'dead letter retried')
  assert.equal(backoff.isInBackoff(retryKey), false, 'backoff cleared on retry')
  const backRow = db
    .prepare('SELECT tg_comment_id FROM comments WHERE comment_id = ?')
    .get(lonelyComment.comment_id) as { tg_comment_id: number | null }
  assert.equal(backRow.tg_comment_id, null, 'comment back in the queue')

  // 4. Знак chat_id не важен: связка с max_chat_id = 1 видит пост с chat_id = -1.
  insertPost.run('pSigned', -1, 'midSigned', new Date().toISOString())
  const signedComment = commentStore.saveComment({
    post_id: 'pSigned',
    user_id: 1,
    username: 'u',
    text: 'к знаковому',
  })
  assert.ok(
    commentStore
      .listCommentsPendingMaxToTelegramForChat(1, 10)
      .some((c) => c.comment_id === signedComment.comment_id),
    'ABS(chat_id) matches chain.max_chat_id of the other sign',
  )

  // 5. Пустой комментарий списывается и покидает очередь (не крутится вечно).
  const emptyComment = commentStore.saveComment({
    post_id: 'pAlbum',
    user_id: 1,
    username: 'u',
    text: '',
  })
  assert.equal(commentStore.markCommentUndeliverable(emptyComment.comment_id), true)
  assert.equal(
    commentStore.markCommentUndeliverable(emptyComment.comment_id),
    false,
    'second write-off is a no-op',
  )
  assert.ok(
    !commentStore
      .listCommentsPendingMaxToTelegramForChat(1, 100)
      .some((c) => c.comment_id === emptyComment.comment_id),
    'empty comment left the pending queue',
  )

  console.log('OK: comment purge/queue regressions')
  process.exit(0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
