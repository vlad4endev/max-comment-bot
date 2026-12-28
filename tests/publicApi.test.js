'use strict';

process.env.BOT_TOKEN ||= 'test-bot-token';
process.env.ADMIN_CHAT_ID ||= '1';
process.env.OWNER_USER_ID ||= '1';
process.env.BOT_NICKNAME ||= 'testbot';
process.env.ADMIN_PANEL_USER ||= 'admin';
process.env.ADMIN_PANEL_PASSWORD ||= 'admin-pass';
process.env.PUBLIC_API_KEY = 'mcb_test_public_api_key_value';
process.env.PUBLIC_API_SCOPES = 'system:read,analytics:read,channels:read,logs:read,errors:read,autopost:read';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const TEST_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'public-api-test-'));
process.env.POSTS_DB_PATH = path.join(TEST_DIR, 'posts.db');

const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

const { createPublicApiRouter } = require('../dist/api/publicApiRoutes.js');
const {
  createPublicApiKey,
  resetPublicApiKeyStoreForTests,
  verifyPublicApiKey,
} = require('../dist/services/publicApiKeyStore.js');
const { createAdminRouter } = require('../dist/api/adminRoutes.js');
const { closePostsDb } = require('../dist/db/postsDatabase.js');
const { closeDb } = require('../dist/db/database.js');

const app = express();
app.use('/api/v1', createPublicApiRouter());
app.use('/api/admin', createAdminRouter({ bot: { api: {} } }));
const server = app.listen(0);
const origin = `http://127.0.0.1:${server.address().port}`;

async function req(method, url, { key, body, headers } = {}) {
  const res = await fetch(origin + url, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(key ? { Authorization: `Bearer ${key}` } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json, headers: res.headers };
}

test.after(() => {
  server.close();
  closePostsDb();
  closeDb();
  fs.rmSync(TEST_DIR, { recursive: true, force: true });
  fs.rmSync(path.join(process.cwd(), 'data', 'public-api-keys.json'), { force: true });
});

test('docs and openapi are public', async () => {
  const docs = await fetch(origin + '/api/v1/docs');
  assert.equal(docs.status, 200);
  const html = await docs.text();
  assert.match(html, /Публичный API v1/);

  const spec = await req('GET', '/api/v1/openapi.json');
  assert.equal(spec.status, 200);
  assert.equal(spec.json.openapi, '3.0.3');
  assert.ok(spec.json.paths['/analytics/dashboard']);
});

test('protected route rejects missing and wrong keys', async () => {
  const missing = await req('GET', '/api/v1/me');
  assert.equal(missing.status, 401);
  assert.equal(missing.json.error, 'unauthorized');

  const wrong = await req('GET', '/api/v1/me', { key: 'mcb_wrong' });
  assert.equal(wrong.status, 401);
});

test('env key can read system, analytics, channels, logs and errors', async () => {
  const key = process.env.PUBLIC_API_KEY;
  const me = await req('GET', '/api/v1/me', { key });
  assert.equal(me.status, 200);
  assert.equal(me.json.source, 'env');
  assert.ok(me.headers.get('x-request-id'));

  const summary = await req('GET', '/api/v1/analytics/summary', { key });
  assert.equal(summary.status, 200);
  assert.equal(typeof summary.json.channel_count, 'number');

  const dashboard = await req('GET', '/api/v1/analytics/dashboard?days=7', { key });
  assert.equal(dashboard.status, 200);
  assert.equal(dashboard.json.period_days, 7);

  const channels = await req('GET', '/api/v1/channels', { key });
  assert.equal(channels.status, 200);
  assert.ok(Array.isArray(channels.json.channels));

  const logs = await req('GET', '/api/v1/logs?limit=20', { key });
  assert.equal(logs.status, 200);
  assert.ok(Array.isArray(logs.json.entries));

  const errors = await req('GET', '/api/v1/errors', { key });
  assert.equal(errors.status, 200);
  assert.ok(errors.json.incidents);
  assert.ok(errors.json.dead_letters);

  const autoposts = await req('GET', '/api/v1/autoposts', { key });
  assert.equal(autoposts.status, 200);
  assert.ok(Array.isArray(autoposts.json.posts));
});

test('read-only env key cannot write autoposts or ack errors', async () => {
  const key = process.env.PUBLIC_API_KEY;
  const created = await req('POST', '/api/v1/autoposts', {
    key,
    body: {
      target_channel_id: '-1001',
      text: 'nope',
      schedule_type: 'once',
      scheduled_at: new Date(Date.now() + 86400000).toISOString(),
    },
  });
  assert.equal(created.status, 403);
  assert.equal(created.json.error, 'insufficient_scope');

  const ack = await req('POST', '/api/v1/errors/incidents/1/ack', { key });
  assert.equal(ack.status, 403);
});

test('X-Api-Key header is accepted', async () => {
  const res = await req('GET', '/api/v1/health', {
    headers: { 'X-Api-Key': process.env.PUBLIC_API_KEY },
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.ok, true);
});

test('admin can mint a scoped key and use it', async () => {
  resetPublicApiKeyStoreForTests();
  const login = await fetch(origin + '/api/admin/panel-login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: process.env.ADMIN_PANEL_USER,
      password: process.env.ADMIN_PANEL_PASSWORD,
    }),
  });
  assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie');
  assert.ok(cookie);

  const createdRes = await fetch(origin + '/api/admin/api-keys', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie },
    body: JSON.stringify({ name: 'crm', scopes: ['analytics:read'] }),
  });
  const created = await createdRes.json();
  assert.equal(createdRes.status, 200);
  assert.equal(typeof created.key, 'string');
  assert.ok(created.key.startsWith('mcb_'));

  const dash = await req('GET', '/api/v1/analytics/summary', { key: created.key });
  assert.equal(dash.status, 200);

  const denied = await req('GET', '/api/v1/logs', { key: created.key });
  assert.equal(denied.status, 403);

  const listed = await fetch(origin + '/api/admin/api-keys', { headers: { cookie } });
  const listedJson = await listed.json();
  assert.equal(listed.status, 200);
  assert.ok(listedJson.keys.some((k) => k.name === 'crm'));
  assert.equal(listedJson.keys.find((k) => k.name === 'crm').hash, undefined);

  resetPublicApiKeyStoreForTests();
  assert.equal(verifyPublicApiKey(created.key)?.name, 'crm');
});

test('createPublicApiKey stores only a hash', async () => {
  resetPublicApiKeyStoreForTests();
  const created = await createPublicApiKey({ name: 'hash-check', scopes: ['system:read'] });
  const file = path.join(process.cwd(), 'data', 'public-api-keys.json');
  const raw = fs.readFileSync(file, 'utf8');
  assert.equal(raw.includes(created.key), false);
  assert.match(raw, /"hash":/);
});
