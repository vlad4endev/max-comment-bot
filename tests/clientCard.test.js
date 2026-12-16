'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');

const { buildClientCardActivity } = require('../dist/services/clientCardService.js');
const { normalizePhone } = require('../dist/services/clientContactStore.js');

function makeDb() {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE posts (post_id TEXT PRIMARY KEY, chat_id INTEGER, text TEXT, photo_url TEXT);
    CREATE TABLE comments (comment_id TEXT PRIMARY KEY, post_id TEXT, user_id INTEGER,
      username TEXT, text TEXT, timestamp TEXT, data TEXT, source TEXT DEFAULT 'max');
  `);
  const addPost = db.prepare('INSERT INTO posts VALUES (?, ?, ?, ?)');
  const addComment = db.prepare('INSERT INTO comments (comment_id, post_id, user_id, username, text, timestamp, data, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  addPost.run('p1', -100, 'Игрушка Собака\nЦена 1700', 'https://img/1.jpg');
  addPost.run('p2', -100, 'Плед', null);
  addPost.run('p3', -200, 'Чужой канал', null);
  addComment.run('c1', 'p1', 7, 'Мария', 'Беру!', '2026-01-01T10:00:00.000Z', JSON.stringify({ avatar_url: 'https://a/1.png' }), 'max');
  addComment.run('c2', 'p1', 8, 'Олег', 'Опоздал', '2026-01-01T10:05:00.000Z', '{}', 'max');
  addComment.run('c3', 'p1', 7, 'Мария', 'Заберу завтра', '2026-01-01T11:00:00.000Z', '{}', 'max');
  addComment.run('c4', 'p2', 8, 'Олег', 'Беру плед', '2026-01-02T09:00:00.000Z', '{}', 'telegram');
  addComment.run('c5', 'p2', 7, 'Мария', 'А размер?', '2026-01-02T09:30:00.000Z', '{}', 'max');
  addComment.run('c6', 'p3', 7, 'Мария', 'В другом канале', '2026-01-03T09:30:00.000Z', '{}', 'max');
  addComment.run('c0', 'p2', 99, 'Канал', 'Отвечаем', '2026-01-02T08:00:00.000Z', JSON.stringify({ posted_as_channel: true }), 'max');
  return db;
}

test('first non-channel comment under a post counts as a booking', () => {
  const card = buildClientCardActivity(-100, 7, makeDb());
  assert.equal(card.comments_count, 3);
  assert.equal(card.posts_count, 2);
  assert.equal(card.bookings_count, 1);
  const p1 = card.posts.find((p) => p.post_id === 'p1');
  const p2 = card.posts.find((p) => p.post_id === 'p2');
  assert.equal(p1.is_booking, true);
  assert.equal(p1.comments_count, 2);
  assert.equal(p1.title, 'Игрушка Собака');
  assert.equal(p1.photo_url, 'https://img/1.jpg');
  assert.equal(p2.is_booking, false);
  assert.equal(card.first_seen_at, '2026-01-01T10:00:00.000Z');
  assert.equal(card.last_comment_at, '2026-01-02T09:30:00.000Z');
  assert.equal(card.last_avatar_url, 'https://a/1.png');
  assert.equal(card.source, 'max');
});

test('channel replies never take the booking and other channels are excluded', () => {
  const db = makeDb();
  const card = buildClientCardActivity(-100, 8, db);
  assert.equal(card.bookings_count, 1);
  assert.equal(card.posts.find((p) => p.post_id === 'p2').is_booking, true);
  assert.equal(card.source, 'telegram');
  assert.equal(buildClientCardActivity(-300, 7, db).comments_count, 0);
});

test('normalizePhone keeps digits only and validates length', () => {
  assert.equal(normalizePhone('+7 (999) 123-45-67'), '+79991234567');
  assert.equal(normalizePhone('89991234567'), '+89991234567');
  assert.equal(normalizePhone('12'), null);
  assert.equal(normalizePhone(undefined), null);
});
