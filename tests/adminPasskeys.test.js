'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

process.env.BOT_TOKEN = process.env.BOT_TOKEN || 'test-token';
process.env.ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID || '1';
process.env.BOT_NICKNAME = process.env.BOT_NICKNAME || 'test_bot';

const {
  PasskeyError,
  issuePasskeyChallenge,
  verifyPasskeyRegistration,
  verifyPasskeyAssertion,
} = require('../dist/services/adminPasskeys.js');

const rp = { origins: ['http://127.0.0.1:3000', 'https://admin.example.ru'] };
const RP_ID = 'admin.example.ru';
const ORIGIN = 'https://admin.example.ru';

function authData({ rpId = RP_ID, flags = 0x05, signCount = 0, credentialId = null } = {}) {
  const head = Buffer.alloc(37);
  crypto.createHash('sha256').update(rpId).digest().copy(head, 0);
  head[32] = credentialId ? flags | 0x40 : flags;
  head.writeUInt32BE(signCount, 33);
  if (!credentialId) return head;
  const len = Buffer.alloc(2);
  len.writeUInt16BE(credentialId.length);
  return Buffer.concat([head, Buffer.alloc(16), len, credentialId]);
}

function clientData(type, challenge, origin = ORIGIN) {
  return Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
}

function makeKey() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  return { privateKey, spki: publicKey.export({ format: 'der', type: 'spki' }) };
}

function register(key, overrides = {}) {
  const id = crypto.randomBytes(16);
  const challenge = issuePasskeyChallenge('register');
  return verifyPasskeyRegistration(
    {
      id,
      clientDataJSON: clientData('webauthn.create', challenge),
      authenticatorData: authData({ credentialId: id }),
      publicKey: key.spki,
      alg: -7,
      ...overrides,
    },
    rp,
  );
}

function assertion(key, { challenge = issuePasskeyChallenge('login'), origin, signCount = 0, rpId } = {}) {
  const clientDataJSON = clientData('webauthn.get', challenge, origin);
  const authenticatorData = authData({ signCount, rpId });
  const hash = crypto.createHash('sha256').update(clientDataJSON).digest();
  const signature = crypto.sign('sha256', Buffer.concat([authenticatorData, hash]), key.privateKey);
  return { clientDataJSON, authenticatorData, signature };
}

test('passkey: registration then login with a valid signature', () => {
  const key = makeKey();
  const reg = register(key);
  const stored = { public_key: reg.publicKey, alg: reg.alg, sign_count: reg.signCount };
  assert.equal(verifyPasskeyAssertion(assertion(key), stored, rp), 0);
});

test('passkey: rejects a signature from another key', () => {
  const reg = register(makeKey());
  const stored = { public_key: reg.publicKey, alg: -7, sign_count: 0 };
  assert.throws(() => verifyPasskeyAssertion(assertion(makeKey()), stored, rp), PasskeyError);
});

test('passkey: challenge is single-use and bound to the ceremony', () => {
  const key = makeKey();
  const reg = register(key);
  const stored = { public_key: reg.publicKey, alg: -7, sign_count: 0 };
  const challenge = issuePasskeyChallenge('login');
  verifyPasskeyAssertion(assertion(key, { challenge }), stored, rp);
  assert.throws(() => verifyPasskeyAssertion(assertion(key, { challenge }), stored, rp), /challenge expired/);
  const regChallenge = issuePasskeyChallenge('register');
  assert.throws(
    () => verifyPasskeyAssertion(assertion(key, { challenge: regChallenge }), stored, rp),
    /challenge expired/,
  );
  assert.throws(
    () => verifyPasskeyAssertion(assertion(key, { challenge: 'unknown' }), stored, rp),
    /challenge expired/,
  );
});

test('passkey: rejects foreign origin and rpId', () => {
  const key = makeKey();
  const reg = register(key);
  const stored = { public_key: reg.publicKey, alg: -7, sign_count: 0 };
  assert.throws(
    () => verifyPasskeyAssertion(assertion(key, { origin: 'https://evil.example' }), stored, rp),
    /origin mismatch/,
  );
  assert.throws(
    () => verifyPasskeyAssertion(assertion(key, { rpId: 'evil.example' }), stored, rp),
    /rpId mismatch/,
  );
});

test('passkey: detects a regressed signature counter', () => {
  const key = makeKey();
  const reg = register(key);
  const stored = { public_key: reg.publicKey, alg: -7, sign_count: 5 };
  assert.throws(() => verifyPasskeyAssertion(assertion(key, { signCount: 5 }), stored, rp), /counter/);
  assert.equal(verifyPasskeyAssertion(assertion(key, { signCount: 6 }), stored, rp), 6);
});

test('passkey: registration requires matching credential id, user verification and algorithm', () => {
  const key = makeKey();
  const id = crypto.randomBytes(16);
  assert.throws(
    () =>
      register(key, {
        id,
        authenticatorData: authData({ credentialId: crypto.randomBytes(16) }),
      }),
    /credential id mismatch/,
  );
  assert.throws(
    () => register(key, { id, authenticatorData: authData({ credentialId: id, flags: 0x01 }) }),
    /user not verified/,
  );
  assert.throws(() => register(key, { alg: -8 }), /unsupported algorithm/);
  assert.throws(() => register(key, { alg: -257 }), /does not match algorithm/);
});
