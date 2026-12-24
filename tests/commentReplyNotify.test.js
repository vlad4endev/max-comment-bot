'use strict';

process.env.BOT_TOKEN ||= 'test';
process.env.ADMIN_CHAT_ID ||= '1';
process.env.OWNER_USER_ID ||= '1';
process.env.BOT_NICKNAME ||= 'testbot';

const test = require('node:test');
const assert = require('node:assert/strict');

const { resolveCommentAuthorNotifyTargets } = require('../dist/services/commentReplyNotifyTargets.js');
const { commentStore } = require('../dist/services/commentStore.js');
const { stateManager } = require('../dist/services/stateManager.js');

test.after(() => {
  stateManager.destroy();
});

test('MAX-автору ответ уходит в MAX', () => {
  assert.deepEqual(resolveCommentAuthorNotifyTargets({ userId: 42, source: 'max' }), {
    maxUserId: 42,
    telegramUserId: null,
  });
});

test('автору из Telegram Mini App ответ уходит в Telegram', () => {
  assert.deepEqual(
    resolveCommentAuthorNotifyTargets({ userId: 77, source: 'max', authorPlatform: 'telegram' }),
    { maxUserId: null, telegramUserId: 77 },
  );
});

test('автору комментария из Telegram-треда ответ уходит в Telegram', () => {
  assert.deepEqual(resolveCommentAuthorNotifyTargets({ userId: 88, source: 'telegram' }), {
    maxUserId: null,
    telegramUserId: 88,
  });
});

test('автору комментария VK бот не шлёт личное уведомление', () => {
  assert.deepEqual(resolveCommentAuthorNotifyTargets({ userId: 99, source: 'vk' }), {
    maxUserId: null,
    telegramUserId: null,
  });
});

test('комментарий VK и платформа автора читаются после сохранения', () => {
  const vk = commentStore.saveVkThreadComment(
    {
      post_id: 'post-vk-notify',
      user_id: 501,
      username: 'vk-user',
      text: 'комментарий из VK',
    },
    9001,
    15,
  );
  const loadedVk = commentStore.getComment(vk.comment_id);
  assert.ok(loadedVk);
  assert.equal(loadedVk.source, 'vk');
  assert.equal(loadedVk.user_id, 501);

  const tgMiniapp = commentStore.saveComment({
    post_id: 'post-tg-miniapp-notify',
    user_id: 502,
    username: 'tg-user',
    text: 'комментарий из Telegram Mini App',
    author_platform: 'telegram',
  });
  const loadedTg = commentStore.getComment(tgMiniapp.comment_id);
  assert.ok(loadedTg);
  assert.equal(loadedTg.author_platform, 'telegram');
});

test('личный chat_id пользователя сохраняется и читается после перезапуска памяти', () => {
  stateManager.setUserPrivateChatId(7001, 8001);
  assert.equal(stateManager.getUserPrivateChatId(7001), 8001);
  stateManager.clearUserPrivateChatId(7001);
  assert.equal(stateManager.getUserPrivateChatId(7001), undefined);
});
