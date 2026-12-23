'use strict';
// Guards the parts a static site has no build step for: the offline list and relative links.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

const precache = [...read('sw.js').match(/PRECACHE = \[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
const pages = fs.readdirSync(root, { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => /(^|\/)index\.html$/.test(f) && !f.startsWith('.'));

test('everything in PRECACHE exists', () => {
  for (const p of precache) assert.ok(fs.existsSync(path.join(root, p.endsWith('/') ? p + 'index.html' : p)), p);
});

test('every page, script and stylesheet is available offline', () => {
  assert.ok(pages.length >= 5);
  for (const page of pages) {
    const dir = page.slice(0, -'index.html'.length);
    assert.ok(precache.includes(dir || './'), page);
    for (const [, url] of read(page).matchAll(/(?:src|href)="([^"#]+)"/g)) {
      if (/^https:/.test(url)) continue;
      assert.ok(!url.startsWith('/'), `${page}: ${url} must be relative`);
      assert.ok(precache.includes(path.posix.join(dir, url)), `${page}: ${url} is not in PRECACHE`);
    }
  }
});
