import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function resolvePlaywright() {
  for (const id of [
    '@playwright/test',
    'playwright',
    'C:/Users/User/AppData/Roaming/npm/node_modules/@playwright/test',
  ]) {
    try { return require(id); } catch { /* try next */ }
  }
  return null;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
};

let server;
let baseUrl;
let browser;

before(async () => {
  server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url, 'http://127.0.0.1');
    let rel = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, '');
    if (rel === '_vercel/insights/script.js') {
      res.writeHead(200, { 'content-type': 'application/javascript' });
      res.end('/* test stub */');
      return;
    }
    let target = path.join(root, rel);
    if (!rel) target = path.join(root, 'index.html');
    else if (fs.existsSync(target) && fs.statSync(target).isDirectory()) target = path.join(target, 'index.html');
    else if (!fs.existsSync(target) && fs.existsSync(target + '.html')) target += '.html';

    if (!target.startsWith(root) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(target).toLowerCase();
    res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(target).pipe(res);
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const pw = resolvePlaywright();
  if (pw) {
    browser = await pw.chromium.launch({ headless: true });
  }
});

after(async () => {
  if (browser) await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});

test('hub page: search, sort, theme toggle, modal accessibility, and ?next selector safety', async (t) => {
  if (!browser) return t.skip('Playwright not available');
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto(baseUrl + '/');
  assert.equal(await page.locator('.card:not([hidden])').count(), 14);

  // Category filter pills
  await page.click('.cats [data-cat="languages"]');
  assert.equal(await page.locator('.card:not([hidden])').count(), 3); // TS, Java, Python
  await page.click('.cats [data-cat="ui"]');
  assert.equal(await page.locator('.card:not([hidden])').count(), 2); // Playwright, Selenium
  await page.click('.cats [data-cat="mobile"]');
  assert.equal(await page.locator('.card:not([hidden])').count(), 1); // Appium
  await page.click('.cats [data-cat="api"]');
  assert.equal(await page.locator('.card:not([hidden])').count(), 2); // Postman, REST Assured
  await page.click('.cats [data-cat="dsa"]');
  assert.equal(await page.locator('.card:not([hidden])').count(), 1); // DSA Studio
  await page.click('.cats [data-cat="all"]');
  assert.equal(await page.locator('.card:not([hidden])').count(), 14);

  // Search filter + empty-state clear button
  await page.fill('#q', 'pytest');
  assert.equal(await page.locator('.card:not([hidden])').count(), 2); // Python + DeepEval
  await page.fill('#q', 'zzzz-nonexistent');
  assert.equal(await page.locator('.card:not([hidden])').count(), 0);
  await page.waitForSelector('#clearq:visible');
  await page.click('#clearq');
  assert.equal(await page.locator('.card:not([hidden])').count(), 14);

  // Sort A-Z and back
  await page.click('[data-sort="az"]');
  const firstAz = await page.locator('.card h3 a').first().textContent();
  assert.match(firstAz, /AI Testing/);
  await page.click('[data-sort="path"]');
  const firstPath = await page.locator('.card h3 a').first().textContent();
  assert.match(firstPath, /Playwright/);

  // Theme toggle
  await page.click('#theme');
  assert.equal(await page.getAttribute('html', 'data-theme'), 'dark');
  assert.equal(await page.evaluate(() => localStorage.getItem('hub-theme')), 'dark');
  await page.click('#theme');
  assert.equal(await page.getAttribute('html', 'data-theme'), 'light');

  // Auth modal open, focus trap, Escape restores focus
  const loginBtn = page.locator('#authBox button');
  await loginBtn.focus();
  await loginBtn.click();
  await page.waitForSelector('#authModal:not([hidden])');
  await page.keyboard.press('Escape');
  await page.locator('#authModal').waitFor({ state: 'hidden' });
  const activeId = await page.evaluate(() => document.activeElement?.textContent);
  assert.match(activeId || '', /Log in \/ Register/);

  // Crafted ?next selector should not throw SyntaxError
  await page.goto(baseUrl + '/?login=1&next=' + encodeURIComponent('/foo"bar'));
  await page.waitForSelector('#authModal:not([hidden])');

  // "Forgot password?" must NOT trigger any network/mail request and must show contact info
  const outboundAuthCalls = [];
  page.on('request', (req) => { if (req.url().includes('supabase.co')) outboundAuthCalls.push(req.url()); });
  await page.click('#auForgot');
  assert.match((await page.textContent('#authMsg')) || '', /Email resets are turned off/i);
  assert.match((await page.textContent('#authMsg')) || '', /hussain\.psum@gmail\.com/i);
  assert.deepEqual(outboundAuthCalls, []);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('logged-in header Change password flow verifies current password and updates without sending email', async (t) => {
  if (!browser) return t.skip('Playwright not available');
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const calls = [];
  const fakeSdk = `
    export function createBrowserClient() {
      let currentPw = 'OldPass123';
      let session = { user: { email: 'learner@example.com', user_metadata: { name: 'Learner' } } };
      const listeners = [];
      return {
        auth: {
          async getSession() { return { data: { session } }; },
          onAuthStateChange(fn) { listeners.push(fn); return { data: { subscription: { unsubscribe() {} } } }; },
          async signInWithPassword({ password }) {
            window.__testAuthCalls.push('verify:' + password);
            if (password !== currentPw) return { data: { session: null }, error: { message: 'Invalid login credentials' } };
            return { data: { session }, error: null };
          },
          async updateUser({ password }) {
            window.__testAuthCalls.push('update:' + password);
            currentPw = password;
            return { data: { user: session.user }, error: null };
          },
          async signOut() {
            session = null;
            listeners.forEach((fn) => fn('SIGNED_OUT', null));
            return { error: null };
          }
        }
      };
    }
  `;
  await page.addInitScript(() => { window.__testAuthCalls = []; });
  await page.route((u) => u.hostname.includes('jsdelivr'), (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: fakeSdk })
  );
  page.on('request', (req) => { if (req.url().includes('supabase.co')) calls.push(req.url()); });

  await page.goto(baseUrl + '/');
  await page.waitForSelector('#changePwBtn');
  await page.click('#changePwBtn');
  await page.waitForSelector('#pwForm:not([hidden])');

  // Wrong current password should stop before updateUser
  await page.fill('#pwCur', 'WrongPass');
  await page.fill('#pwNew', 'NewPass123');
  await page.fill('#pwNew2', 'NewPass123');
  await page.click('#pwGo');
  await page.waitForFunction(() => /Current password is incorrect/i.test(document.getElementById('pwMsg')?.textContent || ''));

  // Correct current password verifies then calls updateUser
  await page.fill('#pwCur', 'OldPass123');
  await page.click('#pwGo');
  await page.waitForFunction(() => /Password updated/i.test(document.getElementById('pwMsg')?.textContent || ''));

  const sdkCalls = await page.evaluate(() => window.__testAuthCalls);
  assert.deepEqual(sdkCalls, ['verify:WrongPass', 'verify:OldPass123', 'update:NewPass123']);
  assert.deepEqual(calls, []);
  await ctx.close();
});

test('auth guard: redirects logged-out desktop, blocks mobile, and shows timeout fallback when CDN hangs', async (t) => {
  if (!browser) return t.skip('Playwright not available');

  // Desktop redirect when logged out
  const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const p1 = await ctx1.newPage();
  await Promise.all([
    p1.waitForURL((u) => u.pathname === '/' && u.searchParams.get('login') === '1'),
    p1.goto(baseUrl + '/playwright'),
  ]);
  await p1.waitForSelector('#authModal:not([hidden])');
  await ctx1.close();

  // Mobile block on compiler, allowed on automation theory map
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const p2 = await ctx2.newPage();
  await p2.goto(baseUrl + '/playwright');
  await p2.waitForSelector('#mobileBlock');
  await p2.goto(baseUrl + '/automation');
  await p2.waitForURL((u) => u.pathname === '/');
  await ctx2.close();

  // Timeout fallback if user has sb-cookie and jsdelivr is blocked/slow
  const ctx3 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx3.addCookies([{ name: 'sb-test-auth-token', value: 'fake', url: baseUrl }]);
  const p3 = await ctx3.newPage();
  await p3.route((u) => u.hostname.includes('jsdelivr'), (route) => route.abort());
  await p3.goto(baseUrl + '/playwright');
  await p3.waitForSelector('#hubTimeout', { timeout: 9500 });
  const htText = await p3.textContent('#hubTimeout');
  assert.match(htText || '', /Could not verify your session/);
  await ctx3.close();
});

test('reset.html: syncs hub-theme and guards missing recovery link', async (t) => {
  if (!browser) return t.skip('Playwright not available');
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => localStorage.setItem('hub-theme', 'dark'));
  await page.goto(baseUrl + '/reset');
  assert.equal(await page.getAttribute('html', 'data-theme'), 'dark');
  await page.waitForFunction(() => document.getElementById('go')?.disabled === true);
  assert.match((await page.textContent('#m')) || '', /Email resets are disabled/i);
  await ctx.close();
});

test('automation-playground: widgets, frames, shadow DOM, and login page', async (t) => {
  if (!browser) return t.skip('Playwright not available');
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  const bad404s = [];
  page.on('response', (res) => {
    if (res.status() === 404 && !res.url().endsWith('/missing-image.png')) bad404s.push(res.url());
  });

  await page.goto(baseUrl + '/automation-playground/');
  assert.ok(await page.locator('[id^="btn-dynamic-part-"]').count() === 1);

  // Shadow DOM button
  await page.locator('#shadow-host button').click();
  assert.equal(await page.locator('#shadow-host #shadow-msg').textContent(), 'Shadow DOM action triggered');

  // Nested iframe
  const outer = page.frameLocator('#demo-frame');
  await outer.locator('#frame-btn').click();
  assert.equal(await outer.locator('#frame-text').textContent(), 'Iframe action triggered');
  const inner = outer.frameLocator('#inner-frame');
  await inner.locator('#inner-btn').click();
  assert.equal(await inner.locator('#inner-text').textContent(), 'Inner action triggered');

  // Login page repeated login does not duplicate activity rows
  await page.goto(baseUrl + '/automation-playground/login.html');
  await page.fill('#username', 'student');
  await page.fill('#password', 'Password123');
  await page.click('#loginButton');
  await page.waitForFunction(() => document.querySelectorAll('#activity .row').length === 8);
  await page.click('#loginButton');
  await page.waitForTimeout(1400);
  assert.equal(await page.locator('#activity .row').count(), 8);
  assert.deepEqual(pageErrors, []);
  assert.deepEqual(bad404s, []);
  // Only the intentional #broken-img (missing-image.png) 404 is expected on automation-playground
  assert.ok(consoleErrors.every((e) => /404 \(Not Found\)/.test(e)), `Unexpected console errors: ${consoleErrors.join('; ')}`);
  await ctx.close();
});

test('all 13 playgrounds and training map boot without errors, run lesson 1, and guard resetProgress', async (t) => {
  if (!browser) return t.skip('Playwright not available');
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  // Stub auth/config.js to local preview mode (empty keys) so every simulator can be tested offline
  await ctx.route('**/auth/config.js', (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.HUB_AUTH = { url: "", anonKey: "" };' })
  );

  const pages = [
    { slug: 'automation', runSel: null },
    { slug: 'dsa', runSel: null },
    { slug: 'playwright', runSel: '#run' },
    { slug: 'typescript', runSel: '#runBtn' },
    { slug: 'java', runSel: '#runBtn' },
    { slug: 'python', runSel: '#runBtn' },
    { slug: 'selenium', runSel: '#runBtn' },
    { slug: 'appium', runSel: '#runBtn' },
    { slug: 'postman', runSel: '#runBtn' },
    { slug: 'rest-assured', runSel: '#runBtn' },
    { slug: 'sql', runSel: '#runBtn' },
    { slug: 'jmeter', runSel: '#runBtn' },
    { slug: 'deepeval', runSel: '#runBtn' },
    { slug: 'git', runSel: '#showBtn' },
    { slug: 'cicd', runSel: '#runBtn' },
  ];

  for (const item of pages) {
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`${item.slug}: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${item.slug}: ${m.text()}`); });

    await page.goto(`${baseUrl}/${item.slug}`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#hubHome', { timeout: 5000 });

    if (item.runSel) {
      // Verify 2-click resetProgress confirmation
      await page.click('#lessonsBtn');
      await page.waitForSelector('#drawer:not([hidden])');
      await page.click('#resetProgress');
      assert.match(await page.textContent('#resetProgress') || '', /Click again|Sure\?/i, `${item.slug} resetProgress did not arm`);
      await page.click('#drawerClose');

      // Run lesson 1
      await page.click(item.runSel);
      await page.waitForTimeout(400);
    }

    assert.deepEqual(errors, [], `Console/page errors on ${item.slug}: ${errors.join('; ')}`);
    await page.close();
  }

  await ctx.close();
});
