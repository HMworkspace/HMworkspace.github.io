/* Visual capture driver — local mock only, never touches the provider API.
   node tests/screenshot.mjs  → tests/shot-*.png  */
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { startMock } from './mock-api.mjs';
import { installMocks } from './setup.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const srv = spawn(process.execPath, [join(ROOT, 'tools/serve.mjs'), '8127'], { stdio: 'ignore' });
const mock = await startMock(8128);
await new Promise((r) => setTimeout(r, 800));
const browser = await puppeteer.launch({
  args: [...chromium.args, '--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage',
    '--no-zygote', '--enable-unsafe-swiftshader'],
  executablePath: await chromium.executablePath(), headless: 'shell', protocolTimeout: 180000
});
const page = await browser.newPage();
await installMocks(page, { apiPort: 8128 });
const send = async (t) => {
  await page.evaluate((x) => {
    const i = document.querySelector('#composerInput');
    i.value = x; i.dispatchEvent(new Event('input', { bubbles: true }));
  }, t);
  await page.click('#btnSend');
};
await page.setViewport({ width: 1440, height: 900 });
await page.goto('http://127.0.0.1:8127/', { waitUntil: 'domcontentloaded' });
await new Promise((r) => setTimeout(r, 1400));
await send('හලෝ');
await new Promise((r) => setTimeout(r, 2200));
await send('ඉතා යථාර්ථවාදී සඳ එළියේ වනාන්තරයක් අඳින්න');
await new Promise((r) => setTimeout(r, 6500));
await page.evaluate(() => { const s = document.querySelector('#messages'); s.scrollTop = s.scrollHeight; });
await new Promise((r) => setTimeout(r, 800));
await page.screenshot({ path: join(ROOT, 'tests/shot-desktop.png') });
await page.evaluate(() => document.querySelector('#navSettings').click());
await new Promise((r) => setTimeout(r, 700));
await page.screenshot({ path: join(ROOT, 'tests/shot-settings.png') });
await page.evaluate(() => document.querySelectorAll('.modal [data-close]').forEach((b) => b.click()));
await page.evaluate(() => document.querySelector('#langToggle').click());
await new Promise((r) => setTimeout(r, 600));
await page.screenshot({ path: join(ROOT, 'tests/shot-en.png') });
await page.evaluate(() => document.querySelector('#langToggle').click());
await new Promise((r) => setTimeout(r, 500));
await page.setViewport({ width: 360, height: 740, deviceScaleFactor: 2, hasTouch: true });
await new Promise((r) => setTimeout(r, 600));
await page.screenshot({ path: join(ROOT, 'tests/shot-mobile-list.png') });
await page.evaluate(() => document.querySelector('.chat-item').click());
await new Promise((r) => setTimeout(r, 800));
await page.screenshot({ path: join(ROOT, 'tests/shot-mobile-chat.png') });
await browser.close();
await mock.close();
srv.kill();
console.log('screenshots written');
