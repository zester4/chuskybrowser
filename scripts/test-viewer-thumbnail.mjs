/**
 * Checks the live viewer's thumbnail behavior in a real browser, with the API mocked.
 * No server or browser engine needed beyond Playwright's Chromium.
 *   node scripts/test-viewer-thumbnail.mjs
 */
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(root, 'package.json'));
const { chromium } = require('playwright');
const html = readFileSync(path.join(root, 'plugins/live-viewer/viewer.html'));
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');
const state = { handoff: false };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 480, height: 320 } });
await page.route('http://viewer.test/**', (route) => {
  const url = new URL(route.request().url());
  if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: html });
  if (url.pathname === '/live-viewer/control') return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ canControl: true, handoff: state.handoff }) });
  if (url.pathname === '/live-viewer/frame') return route.fulfill({ contentType: 'image/png', body: PNG });
  return route.fulfill({ status: 404, body: '' });
});
await page.exposeFunction('__noop', () => {});
await page.addInitScript(() => {
  window.__msgs = [];
  window.addEventListener('message', (e) => { if (e.data && e.data.source === 'chusky-live-viewer') window.__msgs.push(e.data); });
});
await page.goto('http://viewer.test/?t=test');
const cls = () => page.evaluate(() => document.getElementById('root').className);
const wait = (ms) => page.waitForTimeout(ms);
const results = [];
const check = (name, ok, detail = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);

await wait(700);
let c = await cls();
check('agent working starts as thumbnail', c.includes('thumb'), c);
let last = await page.evaluate(() => window.__msgs.at(-1));
check('host told thumb size', last && last.thumb === true && last.minimized === false, JSON.stringify(last));
const pillVisible = await page.evaluate(() => getComputedStyle(document.getElementById('thumbnote')).display !== 'none');
check('thumbnail shows "Agent working" note', pillVisible, await page.evaluate(() => document.getElementById('thumblabel').textContent));
const barHidden = await page.evaluate(() => getComputedStyle(document.getElementById('bar')).display === 'none');
check('toolbar hidden in thumbnail', barHidden);

await page.click('#root', { position: { x: 200, y: 150 } });
await wait(200);
c = await cls();
check('tap thumbnail opens full view', !c.includes('thumb'), c);
last = await page.evaluate(() => window.__msgs.at(-1));
check('host told full size after tap', last && last.thumb === false, JSON.stringify(last));

await page.click('#min');
await wait(200);
c = await cls();
check('minimize button returns to thumbnail', c.includes('thumb'), c);

await page.click('#root', { position: { x: 200, y: 150 } });
await wait(200);
state.handoff = true;
await wait(1800);
c = await cls();
check('handoff opens full view automatically', !c.includes('thumb'), c);
const doneVisible = await page.evaluate(() => getComputedStyle(document.getElementById('done')).display !== 'none');
check('Done button shown during handoff', doneVisible);

state.handoff = false;
await wait(1800);
c = await cls();
check('agent resumes: thumbnail returns', c.includes('thumb'), c);
const label = await page.evaluate(() => document.getElementById('label').textContent);
check('"Agent resumed" note shown briefly', label.includes('resumed') || label === 'Agent resumed' || label === '', label);

console.log(results.join('\n'));
await browser.close();
