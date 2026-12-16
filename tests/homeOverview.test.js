'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');

const {
  listPendingMaxBookings,
  listPendingBookings,
  channelActivityStats,
  resolveSinceIso,
} = require('../dist/services/homeOverviewService.js');

const TODAY = '2026-03-10T00:00:00.000Z';

function makeDb() {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE posts (post_id TEXT PRIMARY KEY, chat_id INTEGER, text TEXT, photo_url TEXT, data TEXT DEFAULT '{}');
    CREATE TABLE comments (comment_id TEXT PRIMARY KEY, post_id TEXT, user_id INTEGER,
      username TEXT, text TEXT, timestamp TEXT, data TEXT, source TEXT DEFAULT 'max');
  `);
  const addPost = db.prepare('INSERT INTO posts (post_id, chat_id, text, photo_url) VALUES (?, ?, ?, ?)');
  const add = db.prepare(
    'INSERT INTO comments (comment_id, post_id, user_id, username, text, timestamp, data, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  );
  addPost.run('p1', -100, 'Плед\nЦена 900', 'https://img/p1.jpg');
  addPost.run('p2', -100, 'Чашка', null);
  addPost.run('p3', -100, 'Шарф', null);
  addPost.run('p4', -100, 'Сумка', null);
  addPost.run('p5', -200, 'Чужой канал', null);
  addPost.run('p6', -100, 'Вчерашний товар', null);
  // pending MAX booking
  add.run('c1', 'p1', 1, 'Анна', 'Беру!', '2026-03-10T09:00:00.000Z', '{}', 'max');
  // second comment under the same post is not a booking
  add.run('c1b', 'p1', 2, 'Олег', 'Я тоже', '2026-03-10T09:05:00.000Z', '{}', 'max');
  // booking but already answered by a channel admin
  add.run('c2', 'p2', 3, 'Мария', 'Беру', '2026-03-10T10:00:00.000Z', JSON.stringify({ reply: { text: 'Ок', timestamp: 'x' } }), 'max');
  // synced from Telegram: must not appear
  add.run('c3', 'p3', 4, 'Иван', 'Беру', '2026-03-10T11:00:00.000Z', '{}', 'telegram');
  // MAX comment under a post whose first comment came from Telegram: not a booking
  add.run('c4a', 'p4', 5, 'Пётр', 'Беру', '2026-03-10T11:30:00.000Z', '{}', 'telegram');
  add.run('c4b', 'p4', 6, 'Света', 'И я', '2026-03-10T11:40:00.000Z', '{}', 'max');
  // other channel
  add.run('c5', 'p5', 7, 'Чужой', 'Беру', '2026-03-10T12:00:00.000Z', '{}', 'max');
  // yesterday
  add.run('c6', 'p6', 8, 'Вчера', 'Беру', '2026-03-09T12:00:00.000Z', '{}', 'max');
  // channel's own message under a post does not take the booking
  add.run('c7a', 'p3', 99, 'Канал', 'Привет', '2026-03-10T08:00:00.000Z', JSON.stringify({ posted_as_channel: true }), 'max');
  return db;
}

test('only unanswered bookings made in MAX today are listed', () => {
  const list = listPendingMaxBookings([-100], TODAY, makeDb());
  assert.deepEqual(list.map((b) => b.comment_id), ['c1']);
  assert.equal(list[0].post_title, 'Плед');
  assert.equal(list[0].username, 'Анна');
  assert.equal(list[0].post_photo_url, 'https://img/p1.jpg');
});

test('channels are filtered by id and an empty list yields nothing', () => {
  const db = makeDb();
  assert.deepEqual(listPendingMaxBookings([-200], TODAY, db).map((b) => b.comment_id), ['c5']);
  assert.deepEqual(listPendingMaxBookings([], TODAY, db), []);
});

test('channel stats count posts, comments and today comments', () => {
  const stats = channelActivityStats(-100, TODAY, 1, makeDb());
  assert.equal(stats.posts, 5);
  assert.equal(stats.comments, 8);
  assert.equal(stats.comments_today, 7);
  assert.equal(stats.pending_today, 1);
});

test('resolveSinceIso clamps the client-provided midnight', () => {
  const now = new Date('2026-03-10T12:00:00.000Z');
  assert.equal(resolveSinceIso('2026-03-10T00:00:00.000Z', now), '2026-03-10T00:00:00.000Z');
  assert.equal(resolveSinceIso('2020-01-01T00:00:00.000Z', now), '2026-03-09T00:00:00.000Z');
  assert.equal(resolveSinceIso('2030-01-01T00:00:00.000Z', now), now.toISOString());
  assert.equal(resolveSinceIso('garbage', now), '2026-03-09T12:00:00.000Z');
});

test('an admin of several channels sees only those channels, never others', () => {
  const db = makeDb();
  db.prepare("INSERT INTO posts (post_id, chat_id, text, photo_url) VALUES ('p9', -300, 'Третий канал', NULL)").run();
  db.prepare(
    "INSERT INTO comments (comment_id, post_id, user_id, username, text, timestamp, data, source) VALUES ('c9', 'p9', 9, 'Третий', 'Беру', '2026-03-10T13:00:00.000Z', '{}', 'max')",
  ).run();
  const ids = (chats) => listPendingMaxBookings(chats, TODAY, db).map((b) => b.comment_id).sort();
  assert.deepEqual(ids([-100, -200]), ['c1', 'c5']);
  assert.deepEqual(ids([-300]), ['c9']);
  assert.ok(!ids([-100, -200]).includes('c9'));
});

test('telegram bookings: first unanswered Telegram comment under a post, scoped by TG channel', () => {
  const db = makeDb();
  db.prepare('UPDATE posts SET data = ? WHERE post_id = ?').run(JSON.stringify({ tg_channel_id: '-1001' }), 'p3');
  db.prepare('UPDATE posts SET data = ? WHERE post_id = ?').run(JSON.stringify({ tg_channel_id: '-1002' }), 'p4');
  const add = db.prepare(
    'INSERT INTO comments (comment_id, post_id, user_id, username, text, timestamp, data, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  );
  db.prepare("INSERT INTO posts (post_id, chat_id, text, photo_url, data) VALUES ('p7', -100, 'Лампа', NULL, '{\"tg_channel_id\":\"-1001\"}')").run();
  db.prepare("INSERT INTO posts (post_id, chat_id, text, photo_url) VALUES ('p8', -100, 'Ваза', NULL)").run();
  add.run('t1', 'p7', 20, 'Нина', 'Беру в тг', '2026-03-10T13:00:00.000Z', '{}', 'telegram');
  add.run('t2', 'p8', 21, 'Лёва', 'Отвечено в тг', '2026-03-10T13:10:00.000Z', JSON.stringify({ answered_in_telegram: true }), 'telegram');

  const all = listPendingBookings([-100], TODAY, { source: 'telegram' }, db);
  assert.deepEqual(all.map((b) => b.comment_id).sort(), ['c3', 'c4a', 't1'].sort());
  assert.ok(all.every((b) => b.source === 'telegram'));

  const scoped = listPendingBookings(
    [-100],
    TODAY,
    { source: 'telegram', tgChannelIds: new Set(['-1001']) },
    db,
  );
  assert.deepEqual(scoped.map((b) => b.comment_id).sort(), ['c3', 't1'].sort());
  assert.equal(scoped.find((b) => b.comment_id === 'c3').tg_channel_id, '-1001');

  const max = listPendingBookings([-100], TODAY, {}, db);
  assert.deepEqual(max.map((b) => b.comment_id), ['c1']);
});
