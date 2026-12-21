'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { isCommentPageDenied } = require('../dist/services/commentPageAccess.js');

function decide(overrides) {
  return isCommentPageDenied(
    Object.assign(
      {
        userIds: [42],
        disabledUserIds: [],
        antispamRestrictedUserIds: [],
        blacklistUserIds: [],
        whitelistUserIds: [],
        channelAdmin: false,
      },
      overrides,
    ),
  );
}

test('обычный пользователь открывает комментарии', () => {
  assert.equal(decide(), false);
});

test('без идентификатора страницу не закрываем', () => {
  assert.equal(decide({ userIds: [] }), false);
  assert.equal(decide({ userIds: [0, -1] }), false);
});

test('явное ограничение закрывает страницу даже админу канала', () => {
  assert.equal(decide({ disabledUserIds: [42], channelAdmin: true }), true);
});

test('антиспам и чёрный список закрывают страницу', () => {
  assert.equal(decide({ antispamRestrictedUserIds: [42] }), true);
  assert.equal(decide({ blacklistUserIds: [42] }), true);
});

test('админ канала и белый список не попадают под антиспам', () => {
  assert.equal(decide({ antispamRestrictedUserIds: [42], channelAdmin: true }), false);
  assert.equal(decide({ blacklistUserIds: [42], whitelistUserIds: [42] }), false);
});

test('белый список не снимает явное ограничение', () => {
  assert.equal(
    decide({ disabledUserIds: [42], whitelistUserIds: [42], channelAdmin: true }),
    true,
  );
});

test('связанный аккаунт тоже закрывает страницу', () => {
  assert.equal(
    decide({ userIds: [7, 42], antispamRestrictedUserIds: [42] }),
    true,
  );
});
