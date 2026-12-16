'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  buildTelegramCommentUrl,
  buildTelegramPostCommentsUrl,
  telegramPrivateChatDigits,
} = require('../dist/services/bookingLinks.js');

test('private chat ids map to t.me/c digits', () => {
  assert.equal(telegramPrivateChatDigits('-1001234567890'), '1234567890');
  assert.equal(telegramPrivateChatDigits(-1001234567890), '1234567890');
  assert.equal(telegramPrivateChatDigits('-12345'), null);
  assert.equal(telegramPrivateChatDigits(null), null);
});

test('comment link points at the exact discussion message inside its thread', () => {
  assert.equal(
    buildTelegramCommentUrl({ discussionChatId: -1001234567890, commentId: 42, threadRootId: 7 }),
    'https://t.me/c/1234567890/42?thread=7',
  );
  assert.equal(
    buildTelegramCommentUrl({ discussionChatId: -1001234567890, discussionUsername: '@shop_chat', commentId: 42 }),
    'https://t.me/shop_chat/42',
  );
  assert.equal(buildTelegramCommentUrl({ discussionChatId: -555, commentId: 42 }), null);
  assert.equal(buildTelegramCommentUrl({ discussionChatId: -1001234567890, commentId: 0 }), null);
});

test('post link opens the comments of the channel post', () => {
  assert.equal(
    buildTelegramPostCommentsUrl({ channelChatId: '-1009876543210', postMsgId: 15 }),
    'https://t.me/c/9876543210/15?comment=1',
  );
  assert.equal(
    buildTelegramPostCommentsUrl({ channelChatId: '-1009876543210', channelUsername: '@offline', postMsgId: 15 }),
    'https://t.me/offline/15?comment=1',
  );
  assert.equal(buildTelegramPostCommentsUrl({ channelChatId: '-1009876543210', postMsgId: 0 }), null);
});
