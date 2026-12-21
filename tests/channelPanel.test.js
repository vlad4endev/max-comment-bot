'use strict';

process.env.BOT_TOKEN ||= 'test';
process.env.ADMIN_CHAT_ID ||= '1';
process.env.OWNER_USER_ID ||= '1';
process.env.BOT_NICKNAME ||= 'testbot';

const test = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');

const {
  buildChannelOverview,
  listChannelCommentIds,
  collectChannelUsers,
  pageChannelUsers,
  parseTzOffsetMinutes,
} = require('../dist/services/channelPanelService.js');
const { ChannelUserBanStore } = require('../dist/services/channelUserBanStore.js');
const {
  ChannelPanelLoginTokenStore,
  signChannelPanelSession,
  verifyChannelPanelSession,
  CHANNEL_PANEL_LOGIN_TOKEN_TTL_MS,
} = require('../dist/services/channelPanelAuth.js');

const NOW = new Date('2026-03-10T12:00:00.000Z');

function makeDb() {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE posts (post_id TEXT PRIMARY KEY, chat_id INTEGER, text TEXT, photo_url TEXT,
      timestamp TEXT, data TEXT DEFAULT '{}');
    CREATE TABLE comments (comment_id TEXT PRIMARY KEY, post_id TEXT, user_id INTEGER, username TEXT,
      text TEXT, timestamp TEXT, reply TEXT, data TEXT DEFAULT '{}', source TEXT DEFAULT 'max');
    CREATE TABLE channel_user_bans (channel_chat_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
      banned_by INTEGER, reason TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (channel_chat_id, user_id));
    CREATE TABLE channel_subscribers (channel_chat_id INTEGER, user_id INTEGER, name TEXT, username TEXT,
      avatar_url TEXT, is_admin INTEGER DEFAULT 0, is_owner INTEGER DEFAULT 0, join_time INTEGER,
      last_activity_time INTEGER);
    CREATE TABLE channel_subscribers_sync (channel_chat_id INTEGER PRIMARY KEY, last_synced_at TEXT);
    CREATE TABLE subscribers (user_id INTEGER PRIMARY KEY);
    CREATE TABLE client_contacts (user_id INTEGER PRIMARY KEY, phone TEXT);
    CREATE TABLE channel_panel_login_tokens (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL,
      expires_at INTEGER NOT NULL, used_at INTEGER, created_at TEXT DEFAULT (datetime('now')));
  `);
  const post = db.prepare('INSERT INTO posts (post_id, chat_id, text, photo_url, timestamp, data) VALUES (?, ?, ?, ?, ?, ?)');
  const add = db.prepare(
    'INSERT INTO comments (comment_id, post_id, user_id, username, text, timestamp, reply, data, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  );
  post.run('p1', -100, 'Плед', 'https://img/p1.jpg', '2026-03-08T10:00:00.000Z', JSON.stringify({ channel_post_url: 'https://max.ru/c/p1' }));
  post.run('p2', 100, 'Чашка', null, '2026-03-01T10:00:00.000Z', '{}');
  post.run('p9', -200, 'Чужой канал', null, '2026-03-09T10:00:00.000Z', '{}');
  // waiting MAX comment
  add.run('c1', 'p1', 1, 'Анна', 'Сколько стоит?', '2026-03-10T09:00:00.000Z', null, '{}', 'max');
  // answered after 30 minutes
  add.run('c2', 'p1', 2, 'Олег', 'Есть синий?', '2026-03-09T09:00:00.000Z',
    JSON.stringify({ text: 'Да', timestamp: '2026-03-09T09:30:00.000Z' }), '{}', 'max');
  // answered in Telegram discussion
  add.run('c3', 'p2', 3, 'Иван', 'Доставка?', '2026-03-08T08:00:00.000Z', null,
    JSON.stringify({ answered_in_telegram: true }), 'telegram');
  // written by the channel itself: neither waiting nor answered
  add.run('c4', 'p1', 9, 'Канал', 'Спасибо всем!', '2026-03-09T10:00:00.000Z', null,
    JSON.stringify({ posted_as_channel: true }), 'max');
  // old comment outside of a 7-day window, still waiting
  add.run('c5', 'p2', 1, 'Анна', 'Ещё актуально?', '2026-02-20T08:00:00.000Z', null, '{}', 'max');
  // another channel: must never leak
  add.run('c9', 'p9', 1, 'Анна', 'Чужое', '2026-03-10T08:00:00.000Z', null, '{}', 'max');
  return db;
}

test('comment list: answered / waiting split, own comments excluded from both, filters and sign-agnostic chat id', () => {
  const db = makeDb();
  const all = listChannelCommentIds(-100, {}, db);
  assert.deepEqual(all.counts, { all: 5, unanswered: 2, answered: 2 });
  assert.deepEqual(all.comment_ids, ['c1', 'c4', 'c2', 'c3', 'c5']);
  assert.deepEqual(listChannelCommentIds(100, { status: 'unanswered', order: 'old' }, db).comment_ids, ['c5', 'c1']);
  assert.deepEqual(listChannelCommentIds(-100, { status: 'answered' }, db).comment_ids, ['c2', 'c3']);
  assert.deepEqual(listChannelCommentIds(-100, { source: 'telegram' }, db).comment_ids, ['c3']);
  assert.deepEqual(listChannelCommentIds(-100, { q: 'синий' }, db).comment_ids, ['c2']);
  assert.deepEqual(listChannelCommentIds(-100, { userId: 1 }, db).comment_ids, ['c1', 'c5']);
  const page = listChannelCommentIds(-100, { limit: 2, offset: 1 }, db);
  assert.deepEqual(page.comment_ids, ['c4', 'c2']);
  assert.equal(page.total, 5);
});

test('overview: totals, period, response time, top lists and oldest waiting', () => {
  const db = makeDb();
  const o = buildChannelOverview(-100, { days: 7, tz: 180, now: NOW }, db);
  assert.equal(o.period_days, 7);
  assert.deepEqual(o.totals, { posts: 2, comments: 5, unanswered: 2, commenters: 3, bans: 0 });
  assert.equal(o.period.comments, 4);
  assert.equal(o.period.answered, 2);
  assert.equal(o.period.unanswered, 1);
  assert.equal(o.period.own, 1);
  assert.equal(o.period.posts, 1);
  assert.equal(o.period.answer_rate, 2 / 3);
  assert.equal(o.period.median_response_sec, 1800);
  assert.deepEqual(o.period.by_source, { max: 3, telegram: 1, vk: 0 });
  assert.equal(o.daily.length, 7);
  assert.equal(o.daily[6].date, '2026-03-10');
  assert.deepEqual(o.daily[6], { date: '2026-03-10', comments: 1, answered: 0, unanswered: 1 });
  assert.equal(o.hourly[12], 2); // c1 and c2 at 09:00Z = 12:00 in UTC+3
  assert.equal(o.hourly[13], 0); // c4 is written by the channel
  assert.equal(o.top_posts[0].post_id, 'p1');
  assert.equal(o.top_posts[0].url, 'https://max.ru/c/p1');
  assert.equal(o.top_posts[0].unanswered, 1);
  assert.ok(!o.top_commenters.some((u) => u.user_id === 9));
  assert.deepEqual(o.oldest_unanswered.map((c) => c.comment_id), ['c5', 'c1']);
});

test('ban store: per channel, sign-agnostic, listed and cleared with the channel', () => {
  const db = makeDb();
  const bans = new ChannelUserBanStore(() => db);
  assert.equal(bans.isBanned(-100, 1), false);
  bans.ban(-100, 1, 42, 'спам');
  assert.equal(bans.isBanned(100, 1), true);
  assert.equal(bans.isBanned(-200, 1), false);
  bans.ban(-100, 1, 42, 'повтор');
  const list = bans.listForChannel(-100);
  assert.equal(list.length, 1);
  assert.equal(list[0].reason, 'повтор');
  bans.unban(-100, 1);
  assert.equal(bans.isBanned(-100, 1), false);
  bans.ban(-100, 2, 42, null);
  bans.removeChannel(100);
  assert.deepEqual(bans.listForChannel(-100), []);
});

test('users: subscribers and commenters merged with stats, bot, phone, ban and notify link; filters and search', () => {
  const db = makeDb();
  db.prepare('INSERT INTO channel_subscribers VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(100, 1, 'Анна К', 'anna', null, 0, 0, 1767225600, null);
  db.prepare('INSERT INTO channel_subscribers VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(100, 7, 'Админ', null, null, 1, 0, null, null);
  db.prepare('INSERT INTO channel_subscribers VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(100, 8, 'Тихий', null, null, 0, 0, null, null);
  db.prepare("INSERT INTO channel_subscribers_sync VALUES (100, '2026-03-10 10:00:00')").run();
  db.prepare('INSERT INTO subscribers VALUES (1)').run();
  db.prepare("INSERT INTO client_contacts VALUES (2, '+7 900 111-22-33')").run();
  new ChannelUserBanStore(() => db).ban(-100, 2, 7, 'флуд');

  const { users, members_synced_at } = collectChannelUsers(-100, { notifyLinkedIds: new Set([7]) }, db);
  assert.equal(members_synced_at, '2026-03-10 10:00:00');
  const byId = Object.fromEntries(users.map((u) => [u.user_id, u]));
  assert.deepEqual(Object.keys(byId).map(Number).sort((a, b) => a - b), [1, 2, 3, 7, 8]);
  assert.equal(byId[1].name, 'Анна К');
  assert.equal(byId[1].comments, 2);
  assert.equal(byId[1].unanswered, 2);
  assert.equal(byId[1].started_bot, true);
  assert.equal(byId[1].joined_at, '2026-01-01T00:00:00.000Z');
  assert.equal(byId[2].banned, true);
  assert.equal(byId[2].ban_reason, 'флуд');
  assert.equal(byId[2].phone, '+7 900 111-22-33');
  assert.equal(byId[3].platform, 'telegram');
  assert.equal(byId[7].is_admin, true);
  assert.equal(byId[7].notify_linked, true);

  const page = pageChannelUsers(users, {});
  assert.equal(page.users[0].user_id, 1, 'people waiting for an answer come first');
  assert.deepEqual(page.counts, { all: 5, commenters: 3, waiting: 1, subscribers: 3, bot: 1, banned: 1, admins: 1 });
  assert.deepEqual(pageChannelUsers(users, { filter: 'banned' }).users.map((u) => u.user_id), [2]);
  assert.deepEqual(pageChannelUsers(users, { q: '@anna' }).users.map((u) => u.user_id), [1]);
  assert.deepEqual(pageChannelUsers(users, { q: '9001112233' }).users.map((u) => u.user_id), [2]);
  assert.equal(pageChannelUsers(users, { limit: 2 }).users.length, 2);
});

test('login tokens are one-time, expire and are stored hashed', () => {
  const db = makeDb();
  const store = new ChannelPanelLoginTokenStore(() => db);
  const t0 = Date.parse('2026-03-10T12:00:00Z');
  const token = store.create(55, t0);
  const stored = db.prepare('SELECT token_hash FROM channel_panel_login_tokens').get();
  assert.notEqual(stored.token_hash, token);
  assert.equal(store.consume(token, t0 + 1000), 55);
  assert.equal(store.consume(token, t0 + 2000), null);

  const late = store.create(56, t0);
  assert.equal(store.consume(late, t0 + CHANNEL_PANEL_LOGIN_TOKEN_TTL_MS + 1), null);
  assert.equal(store.consume('short', t0), null);
  assert.equal(store.consume("x' OR 1=1 --aaaaaaaaaaaa", t0), null);
});

test('cabinet session cookie: signed per secret, expires, rejects tampering', () => {
  const now = Date.parse('2026-03-10T12:00:00Z');
  const cookie = signChannelPanelSession('s3cret', 77, now);
  assert.equal(verifyChannelPanelSession('s3cret', cookie, now + 1000), 77);
  assert.equal(verifyChannelPanelSession('other', cookie, now), null);
  assert.equal(verifyChannelPanelSession('s3cret', cookie, now + 8 * 24 * 3600 * 1000), null);
  const [payload, sig] = cookie.split('.');
  const forged = Buffer.from(JSON.stringify({ v: 1, uid: 1, iat: now }), 'utf8').toString('base64url');
  assert.equal(verifyChannelPanelSession('s3cret', `${forged}.${sig}`, now), null);
  assert.equal(verifyChannelPanelSession('s3cret', payload, now), null);
  assert.equal(verifyChannelPanelSession('s3cret', '', now), null);
});

test('timezone offset is clamped', () => {
  assert.equal(parseTzOffsetMinutes('180'), 180);
  assert.equal(parseTzOffsetMinutes('-99999'), -840);
  assert.equal(parseTzOffsetMinutes('abc'), 0);
});
