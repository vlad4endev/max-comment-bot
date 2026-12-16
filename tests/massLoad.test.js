'use strict';

process.env.BOT_TOKEN ||= 'test';
process.env.ADMIN_CHAT_ID ||= '1';
process.env.OWNER_USER_ID ||= '1';
process.env.BOT_NICKNAME ||= 'testbot';
process.env.MINIAPP_BASE_URL ||= 'https://example.com';

const test = require('node:test');
const assert = require('node:assert/strict');

const { dedupeInFlight } = require('../dist/utils/inflight.js');
const { cacheGetOrCompute, cacheDelete } = require('../dist/cache/tieredCache.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('dedupeInFlight shares one run between concurrent callers and does not cache', async () => {
  let runs = 0;
  const fn = async () => {
    runs += 1;
    await sleep(20);
    return runs;
  };
  const results = await Promise.all(Array.from({ length: 50 }, () => dedupeInFlight('k1', fn)));
  assert.equal(runs, 1);
  assert.ok(results.every((r) => r === 1));
  assert.equal(await dedupeInFlight('k1', fn), 2);
});

test('dedupeInFlight releases the key after a failure', async () => {
  let runs = 0;
  const failing = async () => {
    runs += 1;
    await sleep(5);
    throw new Error('boom');
  };
  const settled = await Promise.allSettled([dedupeInFlight('k2', failing), dedupeInFlight('k2', failing)]);
  assert.equal(runs, 1);
  assert.ok(settled.every((s) => s.status === 'rejected'));
  assert.equal(await dedupeInFlight('k2', async () => 'ok'), 'ok');
});

test('cacheGetOrCompute computes once for a concurrent burst, then serves from cache', async () => {
  await cacheDelete('test:burst');
  let runs = 0;
  const compute = async () => {
    runs += 1;
    await sleep(20);
    return { v: 42 };
  };
  const burst = await Promise.all(Array.from({ length: 100 }, () => cacheGetOrCompute('test:burst', 30, compute)));
  assert.equal(runs, 1);
  assert.ok(burst.every((r) => r.v === 42));
  await cacheGetOrCompute('test:burst', 30, compute);
  assert.equal(runs, 1);
});

test('cacheGetOrCompute does not cache a failed computation', async () => {
  await cacheDelete('test:fail');
  let runs = 0;
  await assert.rejects(
    cacheGetOrCompute('test:fail', 30, async () => {
      runs += 1;
      throw new Error('api down');
    }),
  );
  const ok = await cacheGetOrCompute('test:fail', 30, async () => {
    runs += 1;
    return 'recovered';
  });
  assert.equal(ok, 'recovered');
  assert.equal(runs, 2);
});
