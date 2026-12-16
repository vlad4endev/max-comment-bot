'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');

const { ChannelAdminPermissionStore } = require('../dist/services/channelAdminPermissionStore.js');

function makeStore() {
  const db = new Database(':memory:');
  db.exec(`CREATE TABLE channel_admin_permissions (
    channel_chat_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
    can_manage_admins INTEGER NOT NULL DEFAULT 0, granted_by INTEGER,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (channel_chat_id, user_id));`);
  return new ChannelAdminPermissionStore(() => db);
}

test('no right by default; grant and revoke per channel and user', () => {
  const store = makeStore();
  assert.equal(store.canManageAdmins(-100, 7), false);
  store.setCanManageAdmins(-100, 7, true, 1);
  assert.equal(store.canManageAdmins(-100, 7), true);
  assert.equal(store.canManageAdmins(-100, 8), false);
  assert.equal(store.canManageAdmins(-200, 7), false);
  store.setCanManageAdmins(-100, 7, false);
  assert.equal(store.canManageAdmins(-100, 7), false);
});

test('chat id sign does not matter and removeChannel clears rights', () => {
  const store = makeStore();
  store.setCanManageAdmins(-100, 7, true);
  store.setCanManageAdmins(100, 8, true);
  assert.deepEqual(store.listManagerIds(-100).sort(), [7, 8]);
  store.removeChannel(-100);
  assert.equal(store.canManageAdmins(-100, 7), false);
  assert.deepEqual(store.listManagerIds(100), []);
});
