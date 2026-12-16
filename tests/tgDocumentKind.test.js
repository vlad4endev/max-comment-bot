'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  classifyBufferMedia,
  classifyTgDocument,
  imageUploadName,
  resolveTgDocumentKind,
  videoUploadName,
} = require('../dist/utils/tgDocumentKind.js');

test('картинка файлом по mime и по расширению — image, не file', () => {
  assert.equal(
    classifyTgDocument({
      mime_type: 'image/jpeg',
      file_name: '07591dab-a8fa-46de-b5d4-e6efe8c0a1b2',
    }),
    'image',
  );
  assert.equal(
    classifyTgDocument({ mime_type: 'application/octet-stream', file_name: 'photo.PNG' }),
    'image',
  );
  assert.equal(classifyTgDocument({ mime_type: 'video/mp4', file_name: 'clip' }), 'video');
  assert.equal(
    classifyTgDocument({ mime_type: 'application/pdf', file_name: 'price.pdf' }),
    'file',
  );
});

test('JPEG с именем UUID и без mime определяется по байтам', () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const doc = {
    mime_type: 'application/octet-stream',
    file_name: 'fb59a004-4bc6-4923-b3f0-eb67c0a1b2c3',
  };
  assert.equal(classifyTgDocument(doc), 'file');
  assert.equal(classifyBufferMedia(jpeg), 'image');
  assert.equal(resolveTgDocumentKind(doc, jpeg), 'image');
});

test('mp4 по ftyp — video, heic — image, pdf остаётся файлом', () => {
  const mp4 = Buffer.concat([Buffer.from([0x00, 0x00, 0x00, 0x18]), Buffer.from('ftypisom')]);
  const heic = Buffer.concat([Buffer.from([0x00, 0x00, 0x00, 0x18]), Buffer.from('ftypheic')]);
  assert.equal(classifyBufferMedia(mp4), 'video');
  assert.equal(classifyBufferMedia(heic), 'image');
  assert.equal(resolveTgDocumentKind({ file_name: 'notes.pdf' }, Buffer.from('%PDF-1.4')), 'file');
});

test('JPEG с именем UUID загружается как photo.jpg', () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  assert.deepEqual(imageUploadName(jpeg, '07591dab-a8fa-46de-b5d4-e6efe8c0a1b2'), {
    filename: 'photo.jpg',
    contentType: 'image/jpeg',
  });
});

test('ролик без имени становится video.mp4, mkv сохраняет расширение', () => {
  assert.deepEqual(videoUploadName(undefined, undefined), {
    filename: 'video.mp4',
    contentType: 'video/mp4',
  });
  assert.deepEqual(videoUploadName('clip.mkv', ''), {
    filename: 'clip.mkv',
    contentType: 'video/x-matroska',
  });
});

test('видео без расширения получает имя с расширением', () => {
  assert.deepEqual(videoUploadName('07591dab-a8fa-46de-b5d4-e6efe8', 'video/webm'), {
    filename: 'video.webm',
    contentType: 'video/webm',
  });
  assert.deepEqual(videoUploadName('clip.mp4', 'video/mp4'), {
    filename: 'clip.mp4',
    contentType: 'video/mp4',
  });
});
