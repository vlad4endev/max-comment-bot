'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');

const { verifyWebAppInitData } = require('../dist/utils/webAppInitData.js');

const TOKEN = 'test-bot-token:abc123';

function sign(dataCheckString, token) {
  const secretKey = createHmac('sha256', 'WebAppData').update(token).digest();
  return createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
}

function buildInitData({ authDate, user } = {}) {
  const auth = authDate ?? Math.floor(Date.now() / 1000);
  const userJson = JSON.stringify(user ?? { id: 12345, username: 'tester' });
  const dataCheckString = [`auth_date=${auth}`, `user=${userJson}`].sort().join('\n');
  const hash = sign(dataCheckString, TOKEN);
  return `auth_date=${auth}&user=${encodeURIComponent(userJson)}&hash=${hash}`;
}

test('принимает корректно подписанные initData', () => {
  const verified = verifyWebAppInitData(buildInitData(), TOKEN);
  assert.ok(verified);
  assert.equal(verified.userId, 12345);
  assert.equal(verified.username, 'tester');
});

test('принимает числовой id строкой', () => {
  const verified = verifyWebAppInitData(buildInitData({ user: { id: '777' } }), TOKEN);
  assert.ok(verified);
  assert.equal(verified.userId, 777);
  assert.equal(verified.username, null);
});

test('отклоняет подпись чужим токеном', () => {
  const initData = buildInitData();
  assert.equal(verifyWebAppInitData(initData, 'wrong-token'), null);
});

test('отклоняет подменённые данные при валидном формате hash', () => {
  const initData = buildInitData();
  const tampered = initData.replace(encodeURIComponent('"id":12345'), encodeURIComponent('"id":99999'));
  assert.notEqual(tampered, initData);
  assert.equal(verifyWebAppInitData(tampered, TOKEN), null);
});

test('отклоняет просроченные initData (старше 24ч)', () => {
  const stale = Math.floor(Date.now() / 1000) - 25 * 60 * 60;
  assert.equal(verifyWebAppInitData(buildInitData({ authDate: stale }), TOKEN), null);
});

test('отклоняет auth_date из будущего', () => {
  const future = Math.floor(Date.now() / 1000) + 3600;
  assert.equal(verifyWebAppInitData(buildInitData({ authDate: future }), TOKEN), null);
});

test('отклоняет мусор, пустую строку и отсутствие hash', () => {
  assert.equal(verifyWebAppInitData('not-a-query-string', TOKEN), null);
  assert.equal(verifyWebAppInitData('', TOKEN), null);
  assert.equal(verifyWebAppInitData(null, TOKEN), null);
  const noHash = buildInitData().replace(/&hash=[a-f0-9]+/, '');
  assert.equal(verifyWebAppInitData(noHash, TOKEN), null);
});
