'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');

const {
  listPendingBookings,
  channelActivityStatsBatch,
  resolveSinceIso,
  resolveBookingWindow,
} = require('../dist/services/homeOverviewService.js');

const TODAY = '2026-03-10T00:00:00.000Z';
const maxOnly = (ids, since, db) => listPendingBookings(ids, since, { sources: ['max'] }, db);

function makeDb() {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE posts (post_id TEXT PRIMARY KEY, chat_id INTEGER, text TEXT, photo_url TEXT, data TEXT DEFAULT '{}', message_mid TEXT);
    CREATE TABLE comments (comment_id TEXT PRIMARY KEY, post_id TEXT, user_id INTEGER,
      username TEXT, text TEXT, timestamp TEXT, data TEXT, source TEXT DEFAULT 'max', tg_comment_id INTEGER, tg_chat_id INTEGER);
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
  const list = maxOnly([-100], TODAY, makeDb());
  assert.deepEqual(list.map((b) => b.comment_id), ['c1']);
  assert.equal(list[0].post_title, 'Плед');
  assert.equal(list[0].username, 'Анна');
  assert.equal(list[0].post_photo_url, 'https://img/p1.jpg');
});

test('channels are filtered by id and an empty list yields nothing', () => {
  const db = makeDb();
  assert.deepEqual(maxOnly([-200], TODAY, db).map((b) => b.comment_id), ['c5']);
  assert.deepEqual(maxOnly([], TODAY, db), []);
});

test('channel stats count posts, comments and today comments (batch, sign-agnostic)', () => {
  const db = makeDb();
  const stats = channelActivityStatsBatch([-100, -200], TODAY, new Map([[100, 1]]), db);
  const a = stats.get(100);
  assert.equal(a.posts, 5);
  assert.equal(a.comments, 8);
  assert.equal(a.comments_today, 7);
  assert.equal(a.pending_today, 1);
  assert.equal(stats.get(200).posts, 1);
  assert.equal(stats.get(200).comments, 1);
  assert.equal(stats.get(200).pending_today, 0);
  assert.equal(channelActivityStatsBatch([], TODAY, new Map(), db).size, 0);
  assert.equal(channelActivityStatsBatch([-999], TODAY, new Map(), db).get(999).posts, 0);
});

test('resolveSinceIso clamps the client-provided midnight', () => {
  const now = new Date('2026-03-10T12:00:00.000Z');
  assert.equal(resolveSinceIso('2026-03-10T00:00:00.000Z', now), '2026-03-10T00:00:00.000Z');
  assert.equal(resolveSinceIso('2020-01-01T00:00:00.000Z', now), '2026-03-09T00:00:00.000Z');
  assert.equal(resolveSinceIso('2030-01-01T00:00:00.000Z', now), now.toISOString());
  assert.equal(resolveSinceIso('garbage', now), '2026-03-09T12:00:00.000Z');
});

test('booking window runs from yesterday 20:00 to today 20:00', () => {
  const now = new Date('2026-03-10T12:00:00.000Z');
  assert.deepEqual(resolveBookingWindow('2026-03-10T00:00:00.000Z', undefined, now), {
    sinceIso: '2026-03-09T20:00:00.000Z',
    untilIso: '2026-03-10T20:00:00.000Z',
  });
  assert.deepEqual(
    resolveBookingWindow('2026-03-09T21:00:00.000Z', '2026-03-10T17:00:00.000Z', now),
    {
      sinceIso: '2026-03-09T17:00:00.000Z',
      untilIso: '2026-03-10T17:00:00.000Z',
    },
  );
});

test('booking window falls back to Europe/Moscow when the client sends no midnight', () => {
  const now = new Date('2026-03-10T18:30:00.000Z');
  assert.deepEqual(resolveBookingWindow(undefined, undefined, now), {
    sinceIso: '2026-03-09T17:00:00.000Z',
    untilIso: '2026-03-10T17:00:00.000Z',
  });
});

test('bookings before 20:00 stay on that day, bookings from 20:00 wait until the next day', () => {
  const db = makeDb();
  const addPost = db.prepare('INSERT INTO posts (post_id, chat_id, text, photo_url) VALUES (?, ?, ?, ?)');
  const add = db.prepare(
    'INSERT INTO comments (comment_id, post_id, user_id, username, text, timestamp, data, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  );
  addPost.run('p-eve', -100, 'Вечерний товар', null);
  addPost.run('p-cut', -100, 'Ровно в 20', null);
  addPost.run('p-late', -100, 'После закрытия', null);
  addPost.run('p-prev', -100, 'Вчера после 20', null);
  add.run('c-eve', 'p-eve', 31, 'Вечер', 'Беру', '2026-03-10T19:59:00.000Z', '{}', 'max');
  add.run('c-cut', 'p-cut', 32, 'Ровно', 'Беру', '2026-03-10T20:00:00.000Z', '{}', 'max');
  add.run('c-late', 'p-late', 33, 'Поздно', 'Беру', '2026-03-10T21:10:00.000Z', '{}', 'max');
  add.run('c-prev', 'p-prev', 34, 'Вчера', 'Беру', '2026-03-09T21:00:00.000Z', '{}', 'max');

  const today = listPendingBookings(
    [-100],
    '2026-03-09T20:00:00.000Z',
    { sources: ['max'], untilIso: '2026-03-10T20:00:00.000Z' },
    db,
  ).map((b) => b.comment_id);
  assert.deepEqual(today.sort(), ['c-eve', 'c-prev', 'c1'].sort());

  const nextDay = listPendingBookings(
    [-100],
    '2026-03-10T20:00:00.000Z',
    { sources: ['max'], untilIso: '2026-03-11T20:00:00.000Z' },
    db,
  ).map((b) => b.comment_id);
  assert.deepEqual(nextDay.sort(), ['c-cut', 'c-late'].sort());
});

test('an admin of several channels sees only those channels, never others', () => {
  const db = makeDb();
  db.prepare("INSERT INTO posts (post_id, chat_id, text, photo_url) VALUES ('p9', -300, 'Третий канал', NULL)").run();
  db.prepare(
    "INSERT INTO comments (comment_id, post_id, user_id, username, text, timestamp, data, source) VALUES ('c9', 'p9', 9, 'Третий', 'Беру', '2026-03-10T13:00:00.000Z', '{}', 'max')",
  ).run();
  const ids = (chats) => maxOnly(chats, TODAY, db).map((b) => b.comment_id).sort();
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

  const all = listPendingBookings([-100], TODAY, { sources: ['telegram'] }, db);
  assert.deepEqual(all.map((b) => b.comment_id).sort(), ['c3', 'c4a', 't1'].sort());
  assert.ok(all.every((b) => b.source === 'telegram'));

  const scoped = listPendingBookings(
    [-100],
    TODAY,
    { sources: ['telegram'], tgChannelIds: new Set(['-1001']) },
    db,
  );
  assert.deepEqual(scoped.map((b) => b.comment_id).sort(), ['c3', 't1'].sort());
  assert.equal(scoped.find((b) => b.comment_id === 'c3').tg_channel_id, '-1001');

  const max = maxOnly([-100], TODAY, db);
  assert.deepEqual(max.map((b) => b.comment_id), ['c1']);
});

test('both platforms: first comment of each post, tagged with its platform and link data', () => {
  const db = makeDb();
  db.prepare("UPDATE posts SET message_mid = 'mid3', data = ? WHERE post_id = 'p3'").run(
    JSON.stringify({ tg_channel_id: '-1001', tg_msg_id: 77, channel_post_url: 'https://max.ru/c/3' }),
  );
  db.prepare("UPDATE comments SET tg_comment_id = 555, tg_chat_id = -1009 WHERE comment_id = 'c3'").run();
  const both = listPendingBookings([-100], TODAY, {}, db);
  const byId = Object.fromEntries(both.map((b) => [b.comment_id, b]));
  assert.deepEqual(Object.keys(byId).sort(), ['c1', 'c3', 'c4a']);
  assert.equal(byId.c1.source, 'max');
  assert.equal(byId.c3.source, 'telegram');
  assert.equal(byId.c3.tg_comment_id, 555);
  assert.equal(byId.c3.tg_chat_id, -1009);
  assert.equal(byId.c3.tg_post_msg_id, 77);
  assert.equal(byId.c3.max_post_url, 'https://max.ru/c/3');
  assert.equal(byId.c3.message_mid, 'mid3');
  assert.equal(byId.c1.tg_comment_id, null);
});

test('snapshot cache is reused within the ttl and bypassed by default', () => {
  const db = makeDb();
  const opts = { sources: ['max'], cacheTtlMs: 60_000 };
  const first = listPendingBookings([-100], TODAY, opts, db).map((b) => b.comment_id);
  assert.deepEqual(first, ['c1']);
  db.prepare("INSERT INTO posts (post_id, chat_id, text, photo_url) VALUES ('pn', -100, 'Новый', NULL)").run();
  db.prepare(
    "INSERT INTO comments (comment_id, post_id, user_id, username, text, timestamp, data, source) VALUES ('cn', 'pn', 70, 'Новая', 'Беру', '2026-03-10T14:00:00.000Z', '{}', 'max')",
  ).run();
  assert.deepEqual(listPendingBookings([-100], TODAY, opts, db).map((b) => b.comment_id), ['c1']);
  assert.deepEqual(
    listPendingBookings([-100], TODAY, { sources: ['max'] }, db).map((b) => b.comment_id).sort(),
    ['c1', 'cn'],
  );
});

test('malformed json in comment or post data does not break the list', () => {
  const db = makeDb();
  db.prepare("INSERT INTO posts (post_id, chat_id, text, photo_url, data) VALUES ('pb', -100, NULL, NULL, 'not json')").run();
  db.prepare(
    "INSERT INTO comments (comment_id, post_id, user_id, username, text, timestamp, data, source) VALUES ('cb', 'pb', 71, 'Битый', 'Беру', '2026-03-10T15:00:00.000Z', '{oops', 'max')",
  ).run();
  const list = listPendingBookings([-100], TODAY, { sources: ['max'] }, db);
  assert.ok(list.some((b) => b.comment_id === 'cb' && b.post_title === 'Пост без текста'));
});
