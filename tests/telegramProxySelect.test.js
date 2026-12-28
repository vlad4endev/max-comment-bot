'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  scoreProxy,
  pickBestWorking,
  decideAutoSwitch,
  failoverCandidates,
  buildNetworkAnalysis,
  SWITCH_LATENCY_MARGIN_MS,
  UPGRADE_COOLDOWN_MS,
} = require('../dist/services/telegramProxySelect.js');

function probe(quality, latency, ok) {
  return {
    at: '2026-12-28T10:00:00.000Z',
    quality,
    latency_ms: ok ? latency : null,
    telegram_ok: ok,
    server_ok: ok,
    error: ok ? null : 'down',
  };
}

function key(id, extras) {
  return {
    id,
    name: extras.name || id,
    kind: extras.kind || 'vless',
    last_probe: extras.last_probe === undefined ? probe('good', extras.latency ?? 200, true) : extras.last_probe,
    fail_streak: extras.fail_streak ?? 0,
    ewma_latency_ms: extras.ewma ?? extras.latency ?? 200,
  };
}

test('pickBestWorking выбирает самый быстрый живой ключ', () => {
  const best = pickBestWorking([
    key('slow', { latency: 800, name: 'slow' }),
    key('fast', { latency: 180, name: 'fast' }),
    key('dead', { last_probe: probe('down', null, false), fail_streak: 3, ewma: null, latency: null }),
  ]);
  assert.equal(best.id, 'fast');
  assert.ok(scoreProxy(best) > scoreProxy(key('slow', { latency: 800 })));
});

test('decideAutoSwitch делает failover, если активный ключ упал', () => {
  const decision = decideAutoSwitch({
    autoSelect: true,
    activeId: 'dead',
    items: [
      key('dead', { last_probe: probe('down', null, false), fail_streak: 2, ewma: null }),
      key('live', { latency: 240 }),
    ],
    lastSwitchAtMs: Date.now(),
    nowMs: Date.now(),
  });
  assert.equal(decision.switchTo, 'live');
  assert.equal(decision.reason, 'failover');
});

test('decideAutoSwitch не прыгает из-за небольшой разницы задержки', () => {
  const now = Date.now();
  const decision = decideAutoSwitch({
    autoSelect: true,
    activeId: 'current',
    items: [
      key('current', { latency: 300 }),
      key('other', { latency: 300 - SWITCH_LATENCY_MARGIN_MS + 20 }),
    ],
    lastSwitchAtMs: now - UPGRADE_COOLDOWN_MS - 1,
    nowMs: now,
  });
  assert.equal(decision.switchTo, null);
});

test('decideAutoSwitch переключается на заметно более быстрый ключ после паузы', () => {
  const now = Date.now();
  const decision = decideAutoSwitch({
    autoSelect: true,
    activeId: 'current',
    items: [key('current', { latency: 700 }), key('fast', { latency: 200 })],
    lastSwitchAtMs: now - UPGRADE_COOLDOWN_MS - 1,
    nowMs: now,
  });
  assert.equal(decision.switchTo, 'fast');
  assert.equal(decision.reason, 'lower_latency');
});

test('decideAutoSwitch улучшает слабую связь до хорошей', () => {
  const now = Date.now();
  const decision = decideAutoSwitch({
    autoSelect: true,
    activeId: 'poor',
    items: [
      key('poor', { last_probe: probe('poor', 1200, true), latency: 1200, ewma: 1200 }),
      key('good', { latency: 250 }),
    ],
    lastSwitchAtMs: now - UPGRADE_COOLDOWN_MS - 1,
    nowMs: now,
  });
  assert.equal(decision.switchTo, 'good');
  assert.equal(decision.reason, 'better_quality');
});

test('decideAutoSwitch молчит при выключенном автовыборе и во время cooldown', () => {
  const now = Date.now();
  const items = [key('current', { latency: 800 }), key('fast', { latency: 120 })];
  assert.equal(
    decideAutoSwitch({
      autoSelect: false,
      activeId: 'current',
      items,
      lastSwitchAtMs: null,
      nowMs: now,
    }).switchTo,
    null,
  );
  assert.equal(
    decideAutoSwitch({
      autoSelect: true,
      activeId: 'current',
      items,
      lastSwitchAtMs: now - 1_000,
      nowMs: now,
    }).switchTo,
    null,
  );
});

test('failoverCandidates сначала ставит рабочие и непроверенные ключи', () => {
  const order = failoverCandidates(
    [
      key('dead', { last_probe: probe('down', null, false), fail_streak: 4, ewma: null }),
      key('unknown', { last_probe: null, ewma: null }),
      key('live', { latency: 210 }),
      key('active', { latency: 190 }),
    ],
    'active',
  );
  assert.deepEqual(
    order.map((item) => item.id),
    ['live', 'unknown', 'dead'],
  );
});

test('buildNetworkAnalysis описывает стабильную сеть и запасные ключи', () => {
  const analysis = buildNetworkAnalysis({
    enabled: true,
    autoSelect: true,
    scanning: false,
    activeId: 'a',
    items: [key('a', { name: 'NL-1', latency: 180 }), key('b', { name: 'DE-2', latency: 260 })],
    directProbe: probe('down', null, false),
    lastSwitchAt: '2026-12-28T10:00:00.000Z',
    lastSwitchReason: 'failover',
    lastSwitchFromName: 'DE-2',
    lastSwitchToName: 'NL-1',
    applyError: null,
  });
  assert.equal(analysis.status, 'ok');
  assert.match(analysis.summary, /NL-1/);
  assert.match(analysis.summary, /Запасных ключей: 1/);
  assert.equal(analysis.best_id, 'a');
  assert.ok(analysis.details.some((line) => line.includes('Напрямую Telegram недоступен')));
});

test('buildNetworkAnalysis не считает сеть стабильной, если туннель не поднялся', () => {
  const analysis = buildNetworkAnalysis({
    enabled: true,
    autoSelect: true,
    scanning: false,
    activeId: 'a',
    items: [key('a', { name: 'NL-1', latency: 180 })],
    directProbe: probe('down', null, false),
    lastSwitchAt: null,
    lastSwitchReason: null,
    lastSwitchFromName: null,
    lastSwitchToName: null,
    applyError: 'hysteria вышел до SOCKS',
  });
  assert.equal(analysis.status, 'degraded');
  assert.match(analysis.summary, /туннель сейчас не поднят/);
});
