import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLAYGROUNDS = [
  'playwright', 'typescript', 'java', 'selenium', 'appium', 'postman', 'rest-assured',
  'sql', 'jmeter', 'python', 'deepeval', 'git', 'cicd',
];
const GUARDED = [...PLAYGROUNDS, 'automation', 'dsa'];

test('all guarded routes exist in middleware matcher and include HUB-GUARD + timeout fallback', () => {
  const mw = fs.readFileSync(path.join(root, 'middleware.js'), 'utf8');
  for (const slug of GUARDED) {
    assert.match(mw, new RegExp(`'/${slug}/:path\\*'`), `${slug} missing from middleware.js matcher`);
    const html = fs.readFileSync(path.join(root, slug, 'index.html'), 'utf8');
    assert.ok(html.includes('<!--HUB-GUARD'), `${slug} missing HUB-GUARD`);
    assert.ok(html.includes('<!--HUB-GUARD-END-->'), `${slug} missing HUB-GUARD-END`);
    assert.ok(html.includes('hubTimeout'), `${slug} missing hubTimeout fallback`);
    assert.ok(html.includes('../auth/header.css'), `${slug} missing auth/header.css`);
    assert.ok(html.includes('../auth/guard.js'), `${slug} missing auth/guard.js`);
  }
});

test('all 13 playgrounds require 2-click confirmation before resetting progress', () => {
  for (const slug of PLAYGROUNDS) {
    const html = fs.readFileSync(path.join(root, slug, 'index.html'), 'utf8');
    assert.ok(html.includes('#resetProgress'), `${slug} missing #resetProgress`);
    assert.ok(html.includes('dataset.armed'), `${slug} missing 2-click confirmation on #resetProgress`);
  }
});

test('hub links all 13 playgrounds, training site, and automation-playground', () => {
  const hub = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const slug of GUARDED) {
    assert.ok(hub.includes(`data-compiler="${slug}"`), `index.html missing link for ${slug}`);
  }
  assert.ok(hub.includes('href="automation-playground"'), 'index.html missing link to automation-playground');
});

test('automation theory map uses updated branding and automation-playground avoids document.write', () => {
  const auto = fs.readFileSync(path.join(root, 'automation', 'index.html'), 'utf8');
  assert.match(auto, /<title>Automation Theory Map/);
  assert.ok(!auto.includes('Playwright TS | Theory Map'), 'stale title in automation/index.html');

  const pg = fs.readFileSync(path.join(root, 'automation-playground', 'index.html'), 'utf8');
  assert.ok(!pg.includes('document.write('), 'automation-playground/index.html still uses document.write');

  const reset = fs.readFileSync(path.join(root, 'reset.html'), 'utf8');
  assert.ok(reset.includes("localStorage.getItem('hub-theme')"), 'reset.html should sync hub-theme');
});

test('no email-sending resetPasswordForEmail calls exist in auth or hub', () => {
  for (const rel of ['index.html', 'auth/hub.js', 'auth/client.js', 'auth/guard.js', 'middleware.js', 'reset.html']) {
    const text = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.ok(!text.includes('resetPasswordForEmail'), `${rel} must not call resetPasswordForEmail`);
  }
});
