'use strict';

process.env.BOT_TOKEN ||= 'test';
process.env.ADMIN_CHAT_ID ||= '1';
process.env.OWNER_USER_ID ||= '1';
process.env.BOT_NICKNAME ||= 'testbot';
process.env.MINIAPP_BASE_URL ||= 'https://example.com';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Изолированная база автопостов для тестов, чтобы не трогать data/posts.db.
const TEST_DB_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'autoposts-test-'));
process.env.POSTS_DB_PATH = path.join(TEST_DB_DIR, 'posts.db');

const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

const { createAutopostRouter } = require('../dist/api/autopostRoutes.js');
const {
  listAutoposts,
  getAutopostById,
  markAutopostSent,
} = require('../dist/services/autopostStore.js');
const { POSTS_DB_PATH, closePostsDb } = require('../dist/db/postsDatabase.js');

const app = express();
app.use(express.json());
app.use('/autoposts', createAutopostRouter());
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}/autoposts`;

async function api(method, url, body) {
  const res = await fetch(base + url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

function localDateTimePlusDays(days, hour = 9, minute = 0) {
  const d = new Date(Date.now() + days * 86_400_000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(hour)}:${pad(minute)}`;
}

test('POST creates a one-time post from local datetime in the given timezone', async () => {
  const { status, json } = await api('POST', '', {
    target_channel_id: '-100123',
    channel_title: 'Тестовый канал',
    platform: 'telegram',
    text: 'Разовый пост',
    schedule_type: 'once',
    scheduled_local: localDateTimePlusDays(1, 12, 30),
    timezone: 'Europe/Moscow',
  });
  assert.equal(status, 200);
  assert.equal(json.post.status, 'active');
  assert.equal(json.post.schedule_type, 'once');
  // 12:30 по Москве ≠ 12:30 UTC: время должно быть пересчитано из зоны поста.
  const scheduled = new Date(json.post.scheduled_at);
  const moscowHour = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Moscow',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(scheduled);
  assert.equal(moscowHour, '12:30');
});

test('POST recurring daily computes the next slot strictly in the future', async () => {
  const { status, json } = await api('POST', '', {
    target_channel_id: '-100123',
    platform: 'telegram',
    text: 'Ежедневная серия',
    schedule_type: 'recurring',
    recurring_time: '23:59',
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    timezone: 'Europe/Moscow',
    scheduled_at: new Date().toISOString(),
  });
  assert.equal(status, 200);
  assert.ok(Date.parse(json.post.scheduled_at) > Date.now(), 'slot must be in the future');
  assert.equal(json.post.status, 'active');
});

test('POST recurring with a passed end date returns a clear error', async () => {
  const { status, json } = await api('POST', '', {
    target_channel_id: '-100123',
    platform: 'telegram',
    text: 'Прошедшая серия',
    schedule_type: 'recurring',
    recurring_time: '09:00',
    weekdays: [1],
    end_date: '2020-01-01',
    timezone: 'Europe/Moscow',
    scheduled_at: new Date().toISOString(),
  });
  assert.equal(status, 400);
  assert.match(json.error, /окончания/);
});

test('PATCH can move a post to another channel and keeps its status', async () => {
  const created = await api('POST', '', {
    target_channel_id: '-100123',
    platform: 'telegram',
    text: 'Пост для переноса',
    schedule_type: 'once',
    scheduled_local: localDateTimePlusDays(2, 10, 0),
    timezone: 'Europe/Moscow',
  });
  assert.equal(created.status, 200);
  const id = created.json.post.id;

  const paused = await api('PATCH', `/${id}/pause`);
  assert.equal(paused.status, 200);
  assert.equal(paused.json.post.status, 'paused');

  const moved = await api('PATCH', `/${id}`, {
    target_channel_id: '-100456',
    channel_title: 'Другой канал',
  });
  assert.equal(moved.status, 200);
  assert.equal(moved.json.post.target_channel_id, '-100456');
  assert.equal(moved.json.post.status, 'paused', 'status must survive a content edit');
});

test('PATCH reschedule of a sent post can re-activate it', async () => {
  const created = await api('POST', '', {
    target_channel_id: '-100123',
    platform: 'telegram',
    text: 'Отправленный пост',
    schedule_type: 'once',
    scheduled_local: localDateTimePlusDays(-1, 10, 0),
    timezone: 'Europe/Moscow',
    status: 'sent',
  });
  const id = created.json.post.id;
  assert.equal(created.json.post.status, 'sent');

  const rescheduled = await api('PATCH', `/${id}`, {
    schedule_type: 'once',
    scheduled_local: localDateTimePlusDays(3, 9, 15),
    timezone: 'Europe/Moscow',
    status: 'active',
  });
  assert.equal(rescheduled.status, 200);
  assert.equal(rescheduled.json.post.status, 'active');
});

test('publish-now failure keeps an active recurring series alive', async () => {
  const created = await api('POST', '', {
    target_channel_id: '-100123',
    platform: 'telegram',
    text: 'Серия с ручной публикацией',
    schedule_type: 'recurring',
    recurring_time: '23:59',
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    timezone: 'Europe/Moscow',
    scheduled_at: new Date().toISOString(),
  });
  const id = created.json.post.id;

  // У поста нет медиа-файлов и токен невалиден — отправка упадёт.
  const failed = await api('POST', `/${id}/publish-now`);
  assert.equal(failed.status, 502);

  const after = getAutopostById(id);
  assert.equal(after.status, 'active', 'series must stay active after a failed manual publish');
  assert.ok(after.last_error, 'failure reason must be recorded');
  assert.ok(Date.parse(after.scheduled_at) > Date.now(), 'next slot must stay in the future');
});

test('GET /:id/log returns the publish history', async () => {
  const created = await api('POST', '', {
    target_channel_id: '-100123',
    platform: 'telegram',
    text: 'Пост с историей',
    schedule_type: 'once',
    scheduled_local: localDateTimePlusDays(1, 8, 0),
    timezone: 'Europe/Moscow',
  });
  const id = created.json.post.id;

  markAutopostSent(id, { status: 'sent', platformMessageId: 'msg-1' });
  markAutopostSent(id, { status: 'sent', platformMessageId: 'msg-2' });

  const { status, json } = await api('GET', `/${id}/log`);
  assert.equal(status, 200);
  assert.ok(json.log.length >= 2);
  assert.ok(json.log.every((e) => ['success', 'failed', 'skipped'].includes(e.status)));
  assert.ok(json.log.every((e) => typeof e.created_at === 'string'));
});

test('GET / lists posts and filters work server-side', async () => {
  const { status, json } = await api('GET', '?status=active');
  assert.equal(status, 200);
  assert.ok(json.posts.every((p) => p.status === 'active'));
});

test('scheduler status endpoint reports db path and counters', async () => {
  const { status, json } = await api('GET', '/scheduler');
  assert.equal(status, 200);
  assert.equal(json.scheduler.dbPath, POSTS_DB_PATH);
  assert.ok(Array.isArray(listAutoposts()));
});

test.after(() => {
  server.close();
  closePostsDb();
  fs.rmSync(TEST_DB_DIR, { recursive: true, force: true });
});
