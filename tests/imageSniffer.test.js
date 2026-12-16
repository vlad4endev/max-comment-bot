'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { sniffImageExtension } = require('../dist/utils/imageSniffer.js');

test('распознаёт JPEG по FF D8 FF', () => {
  assert.equal(sniffImageExtension(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00])), '.jpg');
});

test('распознаёт PNG по полной сигнатуре', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
  assert.equal(sniffImageExtension(png), '.png');
});

test('распознаёт GIF87a и GIF89a', () => {
  assert.equal(sniffImageExtension(Buffer.from('GIF87a.....')), '.gif');
  assert.equal(sniffImageExtension(Buffer.from('GIF89a.....')), '.gif');
});

test('распознаёт WebP (RIFF....WEBP)', () => {
  const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP')]);
  assert.equal(sniffImageExtension(webp), '.webp');
});

test('отклоняет HTML-polyglot и прочий не-изображение контент', () => {
  assert.equal(sniffImageExtension(Buffer.from('<html><script>alert(1)</script>')), null);
  assert.equal(sniffImageExtension(Buffer.from('plain text file')), null);
});

test('отклоняет слишком короткие буферы', () => {
  assert.equal(sniffImageExtension(Buffer.alloc(0)), null);
  assert.equal(sniffImageExtension(Buffer.from([0xff, 0xd8])), null);
  assert.equal(sniffImageExtension(Buffer.from('RIFF')), null);
});
