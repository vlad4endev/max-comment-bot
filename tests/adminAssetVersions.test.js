'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { withAdminAssetHashes } = require('../dist/utils/adminAssetVersions.js');

function makeAssets() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'admin-assets-'));
  fs.mkdirSync(path.join(root, 'vendor'));
  fs.writeFileSync(path.join(root, 'admin.js'), 'console.log(1)');
  fs.writeFileSync(path.join(root, 'vendor', 'lib.min.js'), 'lib');
  return root;
}

test('replaces manual ?v= with a content hash, including nested paths', () => {
  const root = makeAssets();
  const html =
    '<script src="/admin/assets/admin.js?v=old"></script><script src="/admin/assets/vendor/lib.min.js?v=1.0"></script>';
  const out = withAdminAssetHashes(html, root);
  const versions = [...out.matchAll(/\?v=([0-9a-f]+)/g)].map((m) => m[1]);
  assert.equal(versions.length, 2);
  assert.ok(versions.every((v) => v.length === 12));
  assert.notEqual(versions[0], versions[1]);
});

test('hash changes when the file content changes', () => {
  const root = makeAssets();
  const html = '<script src="/admin/assets/admin.js?v=x"></script>';
  const before = withAdminAssetHashes(html, root);
  fs.writeFileSync(path.join(root, 'admin.js'), 'console.log(2); // longer');
  const after = withAdminAssetHashes(html, root);
  assert.notEqual(before, after);
});

test('leaves missing files and traversal attempts untouched', () => {
  const root = makeAssets();
  const html =
    '<link href="/admin/assets/missing.css?v=keep" /><script src="/admin/assets/../secret.js?v=keep"></script>';
  assert.equal(withAdminAssetHashes(html, root), html);
});
