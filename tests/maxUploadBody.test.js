'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { tokenFromMaxUploadBody } = require('../dist/utils/maxMediaUpload.js');

test('XML retval 1 использует токен из POST /uploads', () => {
  assert.equal(
    tokenFromMaxUploadBody('<retval>1</retval>', 'video-token', 'https://cdn.example/upload'),
    'video-token',
  );
});

test('пустой ответ CDN тоже успех, если токен уже выдан', () => {
  assert.equal(tokenFromMaxUploadBody('', 'video-token', null), 'video-token');
});

test('retval не 1 — ошибка, токен не подставляется', () => {
  assert.throws(
    () => tokenFromMaxUploadBody('<retval>0</retval>', 'video-token', null),
    /retval 0/,
  );
});

test('JSON-токен картинки читается из тела', () => {
  assert.equal(
    tokenFromMaxUploadBody('{"token":"img-1"}', null, 'https://cdn.example/upload'),
    'img-1',
  );
});
