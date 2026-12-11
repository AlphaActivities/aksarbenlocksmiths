import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {chromium} from '@playwright/test';
import {preview} from 'vite';

const candidates = {
  '8019': {sha: 'd39a24009d420f00e1d9bc6b0715f4a326a32069',
    base: '5881856e33b53e849c36d0ba1b9c598ed49f4388', radius: '12px'},
  '8020': {sha: '241564f990cfaf22e3fc618830895aa76114dc46',
    base: 'd39a24009d420f00e1d9bc6b0715f4a326a32069', radius: '18px'}
};
const assignmentId = process.argv[2];
const expected = candidates[assignmentId];
assert.ok(expected);
const git = (...args) => execFileSync('git', args, {encoding: 'utf8'}).trim();
assert.equal(git('rev-parse', 'HEAD'), expected.sha);
assert.equal(git('show', '-s', '--format=%P', 'HEAD'), expected.base);
assert.equal(git('diff', '--name-only', expected.base, expected.sha), 'src/admin/admin.css');

const origin = 'http://127.0.0.1:4180';
const server = await preview({preview: {host: '127.0.0.1', port: 4180, strictPort: true}});
let browser;
try {
  browser = await chromium.launch();
  const checks = [];
  for (const width of [390, 820, 1440]) {
    const page = await browser.newPage({viewport: {width, height: 1000}, serviceWorkers: 'block', reducedMotion: 'reduce'});
    try {
      await page.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        if (!url.pathname.startsWith('/api/')) return route.continue();
        const response = {
          '/api/crm/session': {role: 'staff', email: 'qa@example.invalid', user_id: 'mike-acceptance-fixture'},
          '/api/crm/queue': {attention: 0, leads: [], metrics: {}},
          '/api/crm/attention': {attention: 0},
          '/api/crm/notifications': {attention: 0, active: [], history: []}
        }[url.pathname];
        if (!response || route.request().method() !== 'GET') return route.abort();
        return route.fulfill({json: response});
      });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const navigation = await page.goto(origin + '/admin/queue', {waitUntil: 'domcontentloaded'});
      assert.equal(navigation.status(), 200);
      await page.getByRole('heading', {name: 'Your callback queue'}).waitFor();
      const groups = page.locator('.c1-queue-group');
      await groups.first().waitFor({state: 'visible'});
      const styles = await groups.evaluateAll(elements => elements.map(element => {
        const style = getComputedStyle(element);
        return {marginTop: style.marginTop, marginBottom: style.marginBottom,
          radius: style.borderTopLeftRadius, accent: style.borderInlineStartWidth};
      }));
      assert.equal(styles.length, 3);
      for (const style of styles) assert.deepEqual(style, {
        marginTop: '28px', marginBottom: '28px', radius: expected.radius, accent: '5px'
      });
      assert.deepEqual(errors, []);
      checks.push({width, groups: styles.length, ...styles[0]});
    } finally {
      await page.close();
    }
  }
  console.log(JSON.stringify({assignmentId, candidateSha: expected.sha, baseCommit: expected.base,
    browser: 'chromium', fixtureDataOnly: true, verified: true, checks}));
} finally {
  await browser?.close();
  await new Promise((resolve, reject) => server.httpServer.close(error => error ? reject(error) : resolve()));
}
