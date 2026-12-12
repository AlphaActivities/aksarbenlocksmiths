import {VIEWPORTS} from './overnight-8019-evidence-capture.mjs';

const origin = 'https://alpha-v2-visual-fixture.invalid';
const queueUrl = origin + '/admin/queue';
const responses = {
  '/api/crm/session': {role: 'staff', email: 'visual-fixture@example.invalid', user_id: 'visual-fixture'},
  '/api/crm/queue': {leads: [], attention: 0, metrics: {}},
  '/api/crm/attention': {attention: 0},
  '/api/crm/notifications': {active: [], history: [], attention: 0}
};

// Use assets from the authenticated, version-pinned private Worker reader.
// CRM requests are fulfilled from fixtures and the browser has no external routes.
export function make8019PrivateBrowserCapture({browser, readDeployment}) {
  return async ({viewport, commit, version}) => {
    if (!VIEWPORTS.includes(viewport)) throw Error('Unsupported screenshot viewport');
    const deployment = await readDeployment(commit, version);
    if (deployment?.receipt?.state !== 'verified' || deployment.receipt.sha !== commit ||
        deployment.receipt.version !== version || typeof deployment.readAsset !== 'function' ||
        typeof deployment.verifyVersion !== 'function') {
      throw Error('Exact private staging deployment not available');
    }

    const context = await browser.newContext({
      viewport: {width: viewport, height: 1000}, deviceScaleFactor: 1,
      serviceWorkers: 'block', reducedMotion: 'reduce'
    });
    try {
      await context.routeWebSocket('**/*', socket => socket.close());
      await context.route('**/*', async route => {
        const request = route.request();
        const url = new URL(request.url());
        if (request.method() !== 'GET' || url.origin !== origin || url.username || url.password) return route.abort();
        if (Object.hasOwn(responses, url.pathname)) return route.fulfill({json: responses[url.pathname]});
        const path = url.pathname === '/admin/queue' ? '/admin/index.html' : url.pathname;
        if (path !== '/admin/index.html' && !/^\/assets\/[A-Za-z0-9_-]{1,120}\.(js|css)$/.test(path)) return route.abort();
        const asset = await deployment.readAsset(path);
        return route.fulfill({status: 200, contentType: asset.type, body: Buffer.from(asset.body)});
      });
      const page = await context.newPage();
      const response = await page.goto(queueUrl, {waitUntil: 'domcontentloaded', timeout: 20000});
      if (response?.status() !== 200 || page.url() !== queueUrl) throw Error('Private queue failed to load');
      await page.locator('.c1-queue-group').first().waitFor({state: 'visible', timeout: 10000});
      const bytes = await page.screenshot({type: 'png', animations: 'disabled', timeout: 10000});
      await deployment.verifyVersion();
      return {commit, version, privateAccessVerified: true, bytes};
    } finally {
      await context.close();
    }
  };
}
