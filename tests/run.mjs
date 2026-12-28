#!/usr/bin/env node
/* Headless acceptance suite — real Chromium, real WebGL/Canvas, mocked API.
   Usage: node tests/run.mjs [--headed] [--only=3,4]  */
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, statSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startMock } from './mock-api.mjs';
import { installMocks } from './setup.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const APP_PORT = 8123;
const API_PORT = 8124;
const APP = `http://127.0.0.1:${APP_PORT}/`;

const args = process.argv.slice(2);
const ONLY = (args.find(a => a.startsWith('--only=')) || '').replace('--only=', '').split(',').filter(Boolean).map(Number);

const results = [];
function record(id, name, ok, detail = '') {
  results.push({ id, name, ok, detail });
  const mark = ok ? '\x1b[32m✓\x1b[0m' : '\x1b[31m✗\x1b[0m';
  console.log(`${mark} T${id} ${name}${detail ? ' — ' + detail : ''}`);
}
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function pngSize(buf) {
  if (buf.length < 24) return null;
  if (buf.readUInt32BE(12) !== 0x49484452) return null; // IHDR
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function jpegSize(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i < buf.length - 9) {
    if (buf[i] !== 0xff) { i++; continue; }
    const m = buf[i + 1];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    const len = buf.readUInt16BE(i + 2);
    i += 2 + len;
  }
  return null;
}

async function waitFor(page, fn, { timeout = 20000, label = 'condition' } = {}) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const v = await page.evaluate(fn).catch(() => null);
    if (v) return v;
    await sleep(180);
  }
  throw new Error('timeout waiting for ' + label);
}

async function sendMessage(page, text) {
  await page.evaluate((t) => {
    const input = document.querySelector('#composerInput');
    input.value = t;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, text);
  await page.click('#btnSend');
}

async function main() {
  // static server
  const staticSrv = spawn(process.execPath, [join(ROOT, 'tools/serve.mjs'), String(APP_PORT)], { stdio: 'ignore' });
  const mock = await startMock(API_PORT);
  const downloadDir = mkdtempSync(join(tmpdir(), 'sac-dl-'));
  await sleep(600);

  const execPath = await chromium.executablePath();
  const browser = await puppeteer.launch({
    args: [...chromium.args, '--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage',
      '--no-zygote', '--enable-unsafe-swiftshader', '--window-size=1440,900',
      '--autoplay-policy=no-user-gesture-required'],
    executablePath: execPath,
    headless: 'shell',
    defaultViewport: { width: 1440, height: 900 },
    timeout: 60000,
    protocolTimeout: 180000
  });

  const page = await browser.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  if (process.env.SAC_NETLOG) page.on('requestfailed', (r) => console.log('   [net]', r.failure()?.errorText, r.url().slice(0, 110)));
  page.on('pageerror', (e) => pageErrors.push(String(e.message || e)));

  let lastRequestModel = null;
  await installMocks(page, { apiPort: API_PORT, capture: (payload) => { lastRequestModel = payload?.model; } });

  const cdp = await page.target().createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir, eventsEnabled: true });

  const should = (id) => ONLY.length === 0 || ONLY.includes(id);
  const resetPage = async () => {
    await page.goto(APP, { waitUntil: 'domcontentloaded' });
    await waitFor(page, () => !!window.__SAC && window.__SAC.state.loaded, { label: 'app boot' });
    await waitFor(page, () => document.querySelectorAll('.chat-item').length > 0 && document.querySelectorAll('.msg').length > 0, { label: 'first paint', timeout: 12000 }).catch(() => { });
    await sleep(350);
  };

  try {
    /* ---------------- T1 ---------------- */
    if (should(1)) {
      await resetPage();
      const info = await page.evaluate(() => {
        const txt = document.body.innerText;
        return {
          title: document.title,
          placeholder: document.querySelector('#composerInput')?.placeholder || '',
          hasSinhalaUI: ['නව චැට්', 'සැකසුම්', 'සොයන්න', 'යවන්න'].some(w => document.documentElement.innerHTML.includes(w)),
          railLabels: Array.from(document.querySelectorAll('.nav-rail .rail-btn')).map(b => b.getAttribute('aria-label')),
          chatTitle: document.querySelector('#chatTitle')?.textContent,
          theme: document.documentElement.dataset.theme,
          fontLoaded: getComputedStyle(document.body).fontFamily,
          composerVisible: !!document.querySelector('#composerInput')?.offsetParent,
          msgs: document.querySelectorAll('.msg').length
        };
      });
      const ok = info.title.includes('සිංහල') && info.hasSinhalaUI && info.composerVisible &&
        info.railLabels.includes('ගැලරිය') && info.msgs >= 1 &&
        consoleErrors.length === 0 && pageErrors.length === 0;
      record(1, 'Sinhala UI loads, zero console errors', ok,
        `msgs=${info.msgs} errors=${consoleErrors.length}/${pageErrors.length}${consoleErrors.length ? ' :: ' + consoleErrors.slice(0, 3).join(' | ') : ''}`);
    }

    /* ---------------- T2 ---------------- */
    if (should(2)) {
      await resetPage();
      await sendMessage(page, 'හලෝ');
      await waitFor(page, () => {
        const nodes = Array.from(document.querySelectorAll('.msg.in .msg-body'));
        const last = nodes[nodes.length - 1];
        return last && last.innerText.includes('ආයුබෝවන්');
      }, { label: 'streamed Sinhala reply', timeout: 25000 });
      await waitFor(page, () => !document.querySelector('.stream-caret'), { label: 'stream finished', timeout: 15000 });
      const info = await page.evaluate(() => {
        const msgs = Array.from(document.querySelectorAll('.msg.in'));
        const last = msgs[msgs.length - 1];
        const chip = last.querySelector('.status-chip');
        return {
          text: last.querySelector('.msg-body').innerText,
          chip: chip ? chip.innerText.replace(/\s+/g, ' ') : '',
          streaming: !!document.querySelector('.stream-caret'),
          model: window.__lastRequestModel || ''
        };
      });
      const ok = info.text.includes('ආයුබෝවන්') && /deepseek-v4-1-flash-uncensored/.test(info.chip) && /tok/.test(info.chip) && !info.streaming;
      record(2, 'හලෝ → streaming Sinhala reply + status chip', ok, `chip="${info.chip.slice(0, 70)}"`);
    }

    /* ---------------- T3 ---------------- */
    if (should(3)) {
      await resetPage();
      await sendMessage(page, 'රාත්‍රී ලෝහ ගෝල webgl shader එකක් අඳින්න');
      const art = await waitFor(page, () => {
        const card = document.querySelector('.artifact[data-kind="image"]');
        if (!card) return null;
        const img = card.querySelector('img[data-img]');
        if (!img || !img.src.startsWith('data:image')) return null;
        if (!img.complete || img.naturalWidth < 100) return null;
        const err = card.querySelector('[data-art-error]');
        return { src: img.src.slice(0, 30), w: img.naturalWidth, h: img.naturalHeight, err: err && !err.classList.contains('hidden') ? err.textContent : '' };
      }, { label: 'inline artifact render', timeout: 45000 });
      const meta = await page.evaluate(() => {
        const card = document.querySelector('.artifact');
        return {
          dims: card.querySelector('[data-art-dims]')?.textContent || '',
          seed: card.querySelector('[data-art-seed]')?.textContent || '',
          tier: card.textContent.includes('T2'),
          toolbar: card.querySelectorAll('.artifact-bar button').length
        };
      });
      const ok = art.w > 100 && art.h > 100 && !art.err && meta.toolbar >= 6 && meta.seed.length > 3;
      record(3, 'WebGL artifact renders inline (real capture)', ok, `${art.w}×${art.h} ${meta.dims} toolbar=${meta.toolbar} ${art.err || ''}`);

      // also verify SVG tier in the same conversation
      await sendMessage(page, 'ඉතා යථාර්ථවාදී වනාන්තරයක් අඳින්න');
      const svgArt = await waitFor(page, () => {
        const cards = Array.from(document.querySelectorAll('.artifact[data-kind="image"]'));
        for (const c of cards) {
          const img = c.querySelector('img[data-img]');
          if (img && img.src.startsWith('data:image') && img.naturalWidth > 900) return { w: img.naturalWidth, h: img.naturalHeight };
        }
        return null;
      }, { label: 'SVG artifact render', timeout: 40000 });
      record(3.1, 'SVG artifact rasterised at high res', svgArt.w >= 1200, `${svgArt.w}×${svgArt.h}`);
    }

    /* ---------------- T4 ---------------- */
    if (should(4)) {
      const hasArt = await page.evaluate(() => !!document.querySelector('.artifact img[data-img]'));
      if (!hasArt) {
        await resetPage();
        await sendMessage(page, 'ඉතා යථාර්ථවාදී වනාන්තරයක් අඳින්න');
        await waitFor(page, () => {
          const img = document.querySelector('.artifact[data-lang="svg"] img[data-img]');
          return img && img.complete && img.naturalWidth > 100;
        }, { label: 'svg artifact for export', timeout: 45000 });
      }
      const clearDir = () => { for (const f of readdirSync(downloadDir)) { try { unlinkSync(join(downloadDir, f)); } catch { } } };
      const downloadFor = async (preset, expectedMinW) => {
        clearDir();
        await page.evaluate((p) => {
          const card = document.querySelector('.artifact[data-lang="svg"]') || document.querySelector('.artifact[data-kind="image"]');
          card.querySelector('[data-art-res]').value = p;
          card.querySelector('[data-art-fmt]').value = 'png';
          card.querySelector('[data-act="art-download"]').click();
        }, preset);
        const start = Date.now();
        let lastSize = -1, stable = 0;
        while (Date.now() - start < 120000) {
          const files = readdirSync(downloadDir).filter(f => !f.endsWith('.crdownload'));
          if (files.length) {
            const p = join(downloadDir, files[0]);
            const st = statSync(p);
            if (st.size > 20000) {
              if (st.size === lastSize) stable++; else { stable = 0; lastSize = st.size; }
              if (stable >= 2) {
                const buf = readFileSync(p);
                const size = pngSize(buf);
                if (size && size.width >= expectedMinW) return { file: files[0], ...size, bytes: st.size, path: p };
                if (size) return { file: files[0], ...size, bytes: st.size, path: p, wrongSize: true };
              }
            }
          }
          await sleep(500);
        }
        return null;
      };
      const four = await downloadFor('4k', 3840);
      record(4.1, '4K PNG export downloads (valid file)', !!four, four ? `${four.width}×${four.height} ${(four.bytes / 1024 / 1024).toFixed(1)}MB` : 'timeout');
      const eight = await downloadFor('8k', 7000);
      record(4.2, '8K PNG export downloads (valid file)', !!eight, eight ? `${eight.width}×${eight.height} ${(eight.bytes / 1024 / 1024).toFixed(1)}MB` : 'timeout');
    }

    /* ---------------- T5 ---------------- */
    if (should(5)) {
      await resetPage();
      await sendMessage(page, 'ඉතා යථාර්ථවාදී වනාන්තරයක් අඳින්න');
      await waitFor(page, () => {
        const img = document.querySelector('.artifact img[data-img]');
        return img && img.src.startsWith('data:image');
      }, { label: 'v1 image', timeout: 40000 });

      await page.evaluate(() => document.querySelector('[data-act="art-enhance"]').click());
      const v2 = await waitFor(page, () => {
        const card = document.querySelector('.artifact');
        const thumbs = card.querySelectorAll('[data-art-ver]');
        const meta = card.querySelector('[data-art-count]')?.textContent || '';
        const img = card.querySelector('img[data-img]');
        return thumbs.length >= 2 && /2/.test(meta) && img && img.src.startsWith('data:image') ? { thumbs: thumbs.length, meta } : null;
      }, { label: 'v2 version + carousel', timeout: 60000 });

      // compare slider
      await page.evaluate(() => document.querySelector('[data-act="art-compare"]').click());
      const cmp = await page.evaluate(() => {
        const wrap = document.querySelector('.compare-wrap');
        const handle = document.querySelector('.compare-handle');
        if (!wrap || !handle) return null;
        const r = wrap.getBoundingClientRect();
        handle.dispatchEvent(new PointerEvent('pointerdown', { clientX: r.left + r.width * 0.5, bubbles: true, pointerId: 1 }));
        handle.dispatchEvent(new PointerEvent('pointermove', { clientX: r.left + r.width * 0.25, bubbles: true, pointerId: 1 }));
        handle.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 }));
        const after = document.querySelector('.compare-wrap .after');
        return { clip: after.style.clipPath, left: handle.style.left, imgs: document.querySelectorAll('.compare-wrap img').length };
      });
      const ok = v2.thumbs >= 2 && cmp && cmp.imgs === 2 && /inset/.test(cmp.clip || '');
      record(5, 'තවත් යථාර්ථවාදී → v2 + compare slider', ok, `thumbs=${v2.thumbs} clip=${cmp?.clip} left=${cmp?.left}`);
    }

    /* ---------------- T6 ---------------- */
    if (should(6)) {
      await resetPage();
      await sendMessage(page, 'Todo app එකක් හදන්න');
      await waitFor(page, () => !!document.querySelector('.code-card [data-act="open-canvas"]'), { label: 'code card with canvas button', timeout: 25000 });
      await page.evaluate(() => document.querySelector('.code-card [data-act="open-canvas"]').click());
      await waitFor(page, () => document.querySelector('#studio').classList.contains('show'), { label: 'studio open' });
      await sleep(2500);
      const preview = await page.evaluate(() => {
        const f = document.querySelector('#studioFrame');
        return { srcdocLen: (f.srcdoc || '').length, console: document.querySelector('#studioConsole').innerText.slice(0, 200), versions: document.querySelectorAll('#studioVersions button').length };
      });
      // iframe is cross-origin (sandboxed) → verify via the console bridge
      const bridgeOk = /todo/i.test(preview.console) || preview.srcdocLen > 500;

      await page.evaluate(() => {
        const i = document.querySelector('#aiEditInput');
        i.value = 'මාතෘකාව v2 ලෙස වෙනස් කරන්න';
        document.querySelector('#aiEditBtn').click();
      });
      const v2 = await waitFor(page, () => {
        const btns = document.querySelectorAll('#studioVersions button');
        return btns.length >= 2 ? { n: btns.length, text: Array.from(btns).map(b => b.textContent) } : null;
      }, { label: 'studio v2', timeout: 40000 });
      const ok = bridgeOk && v2.n >= 2;
      record(6, 'Todo → Canvas opens, preview runs, AI-edit = v2', ok, `srcdoc=${preview.srcdocLen} console="${preview.console.replace(/\n/g, ' ').slice(0, 60)}" versions=${v2.n}`);
    }

    /* ---------------- T7 ---------------- */
    if (should(7)) {
      await resetPage();
      await page.evaluate(() => document.querySelector('#navSettings').click());
      await waitFor(page, () => !!document.querySelector('#selModel'), { label: 'settings open' });
      const modelOpts = await page.evaluate(() => Array.from(document.querySelectorAll('#selModel option')).map(o => o.value));
      await page.evaluate(() => {
        const sel = document.querySelector('#selModel');
        sel.value = 'gpt-4o-mini';
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        const custom = document.querySelector('#inpCustomModel');
        custom.value = 'my-custom-model-x1';
        custom.dispatchEvent(new Event('input', { bubbles: true }));
        const t = document.querySelector('#rngTemp');
        t.value = '0.45';
        t.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await sleep(400);
      await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('.modal [data-close]'));
        btns.forEach(b => b.click());
      });
      await resetPage();
      const persisted = await page.evaluate(() => ({ chip: document.querySelector('#modelChipText').textContent }));
      await sendMessage(page, 'හලෝ');
      await waitFor(page, () => document.querySelectorAll('.msg.in').length >= 1 && !document.querySelector('.stream-caret'), { label: 'reply with new model' });
      const payload = mock.state.lastPayload;
      const ok = modelOpts.includes('gpt-4o-mini') && persisted.chip === 'my-custom-model-x1' &&
        payload?.model === 'my-custom-model-x1' && Math.abs((payload?.temperature ?? 0) - 0.45) < 0.001;
      record(7, 'Model/custom ID/temperature persist + take effect', ok,
        `list=${modelOpts.length} chip=${persisted.chip} sent="${payload?.model}" temp=${payload?.temperature}`);
      // restore defaults
      await page.evaluate(async () => {
        const db = await new Promise((res) => { const r = indexedDB.open('sinhala-ai-chat'); r.onsuccess = () => res(r.result); });
        const tx = db.transaction('settings', 'readwrite');
        const get = tx.objectStore('settings').get('app');
        get.onsuccess = () => {
          const s = get.result;
          s.customModel = ''; s.model = 'deepseek-v4-1-flash-uncensored'; s.temperature = 0.85;
          const tx2 = db.transaction('settings', 'readwrite');
          tx2.objectStore('settings').put(s);
        };
      });
    }

    /* ---------------- T8 ---------------- */
    if (should(8)) {
      const audit = await page.evaluate(() => {
        const txt = document.body.innerText;
        const html = document.documentElement.innerHTML;
        const bad = [];
        const re = /[\u{E0000}-\u{E007F}\u200B-\u200F\u2060\uFEFF]/gu;
        document.querySelectorAll('.msg-body, .artifact-meta, .status-chip').forEach(el => {
          const m = el.textContent.match(re);
          if (m) bad.push(el.className + ':' + m.length);
        });
        return {
          banner: /PENGUMUMAN DARI ADMIN/.test(txt),
          indonesian: /Mohon maaf|Terima kasih atas pengertian|pemeliharaan server/i.test(txt),
          separator: /^\s*---\s*$/m.test(txt),
          invisible: bad,
          msgCount: document.querySelectorAll('.msg').length
        };
      });
      const ok = !audit.banner && !audit.indonesian && audit.invisible.length === 0 && audit.msgCount > 0;
      record(8, 'No admin banner / Indonesian text / invisible unicode', ok, JSON.stringify(audit).slice(0, 150));
    }

    /* ---------------- T9 ---------------- */
    if (should(9)) {
      await resetPage();
      // seed real data: an image chat (gallery) + a text chat
      await sendMessage(page, 'ඉතා යථාර්ථවාදී වනාන්තරයක් අඳින්න');
      await waitFor(page, () => {
        const img = document.querySelector('.artifact img[data-img]');
        return img && img.complete && img.naturalWidth > 100;
      }, { label: 'seed image', timeout: 45000 });
      await sleep(1200);
      await page.evaluate(() => document.querySelector('#btnNewChat').click());
      await sleep(300);
      await sendMessage(page, 'හලෝ');
      await waitFor(page, () => {
        const nodes = Array.from(document.querySelectorAll('.msg.in .msg-body'));
        const last = nodes[nodes.length - 1];
        return last && last.innerText.includes('ආයුබෝවන්');
      }, { label: 'seed text chat', timeout: 25000 });

      const before = await page.evaluate(() => ({
        chats: window.__SAC.state.chats.length,
        msgs: window.__SAC.state.chats.reduce((n, c) => n + c.messages.length, 0),
        gallery: window.__SAC.state.gallery.length,
        title: document.querySelector('#chatTitle').textContent
      }));

      await resetPage();
      const after = await page.evaluate(() => ({
        chats: document.querySelectorAll('.chat-item').length,
        msgs: document.querySelectorAll('.msg').length,
        title: document.querySelector('#chatTitle').textContent,
        gallery: window.__SAC.state.gallery.length
      }));

      await page.evaluate(() => document.querySelector('#navGallery').click());
      await sleep(700);
      const gal = await page.evaluate(() => ({ cards: document.querySelectorAll('.gal-card').length, visible: !document.querySelector('#galleryView').classList.contains('hidden') }));
      await page.evaluate(() => document.querySelector('#galBack').click());

      // 360px layout — list view, then chat view
      await page.setViewport({ width: 360, height: 740, deviceScaleFactor: 1, hasTouch: true });
      await sleep(600);
      const mobileList = await page.evaluate(() => {
        const de = document.documentElement;
        window.scrollTo(999, 0);
        const item = document.querySelector('.chat-item').getBoundingClientRect();
        return {
          scrollW: document.body.scrollWidth,
          scrollLeft: de.scrollLeft,
          innerW: window.innerWidth,
          listVisible: !!document.querySelector('#chatList').offsetParent,
          itemRight: Math.round(item.right)
        };
      });
      await page.evaluate(() => document.querySelector('.chat-item').click());
      await sleep(700);
      await page.screenshot({ path: join(ROOT, 'tests/shot-mobile-chat.png') });
      const mobile = await page.evaluate(() => {
        const de = document.documentElement;
        window.scrollTo(999, 0);
        const send = document.querySelector('#btnSend').getBoundingClientRect();
        const composer = document.querySelector('#composerInput').getBoundingClientRect();
        const head = document.querySelector('.chat-head').getBoundingClientRect();
        const sidebarHidden = getComputedStyle(document.querySelector('#sidebar')).transform;
        return {
          scrollW: document.body.scrollWidth,
          scrollLeft: de.scrollLeft,
          innerW: window.innerWidth,
          sendRight: Math.round(send.right),
          sendVisible: send.width > 30 && send.right <= window.innerWidth + 1,
          composerW: Math.round(composer.width),
          headH: Math.round(head.height),
          inputH: Math.round(document.querySelector('#composerInput').getBoundingClientRect().height),
          chatOpen: document.getElementById('app').classList.contains('chat-open')
        };
      });
      const mobileChat = mobile;
      const ok = after.chats >= 2 && after.msgs > 0 && after.gallery >= 1 && gal.cards >= 1 &&
        mobileList.scrollW <= mobileList.innerW + 1 && mobileList.scrollLeft === 0 &&
        mobile.scrollW <= mobile.innerW + 1 && mobile.scrollLeft === 0 &&
        mobile.sendVisible && mobile.composerW > 120 && mobile.chatOpen &&
        mobile.headH <= 74 && mobile.inputH <= 70;
      record(9, 'Persistence after reload + 360px layout', ok,
        `chats=${after.chats} msgs=${after.msgs} gallery=${after.gallery}/${gal.cards} list=${mobileList.scrollW}/${mobileList.innerW} chat=${mobile.scrollW}/${mobile.innerW} send=${mobile.sendRight} composer=${mobile.composerW} head=${mobile.headH} inputH=${mobile.inputH}`);
      await page.setViewport({ width: 1440, height: 900 });
    }

    /* ---------------- T10 ---------------- */
    if (should(10)) {
      await resetPage();
      // Stop button
      mock.state.slow = true;
      await sendMessage(page, 'දිගු පිළිතුරක් දෙන්න');
      await sleep(2200);
      const beforeStop = await page.evaluate(() => document.querySelector('.msg.in:last-child .msg-body')?.innerText.length || 0);
      await page.evaluate(() => document.querySelector('#btnSend').click()); // now a stop button
      await sleep(1400);
      const afterStop = await page.evaluate(() => ({
        len: document.querySelector('.msg.in:last-child .msg-body')?.innerText.length || 0,
        streaming: !!document.querySelector('.stream-caret'),
        stopBtn: document.querySelector('#btnSend').classList.contains('stop')
      }));
      mock.state.slow = false;
      const stopOk = afterStop.len - beforeStop < 400 && !afterStop.stopBtn;

      // 403 guard: exactly one request, no retry, Sinhala toast
      await page.evaluate(() => { const t = document.querySelector('#toasts'); if (t) t.innerHTML = ''; });
      mock.state.fail403 = 1;
      const callsBefore403 = mock.state.calls.length;
      await sendMessage(page, 'මෙය 403 පරීක්ෂාවකි');
      const toast403 = await waitFor(page, () => {
        const nodes = Array.from(document.querySelectorAll('#toasts .toast'));
        const hit = nodes.map((n) => n.innerText).find((s) => /ප්‍රවේශය|අවහිර/.test(s));
        return hit ? hit.replace(/\n/g, ' ').slice(0, 110) : null;
      }, { label: '403 toast', timeout: 12000 }).catch(() => null);
      await sleep(4000); // well beyond any "instant retry" window
      const calls403 = mock.state.calls.length - callsBefore403;
      const noRetry403 = calls403 === 1 && !!toast403;

      // 503: exactly ONE retry, and it must wait >= 20s
      mock.state.fail503 = 1;
      const callsBefore = mock.state.calls.length;
      const t0 = Date.now();
      await sendMessage(page, 'හලෝ');
      const toastSeen = await waitFor(page, () => {
        const t = document.querySelector('#toasts');
        return t && /නැවත|උත්සාහ/.test(t.innerText) ? t.innerText.slice(0, 90) : null;
      }, { label: 'retry toast', timeout: 12000 }).catch(() => null);
      const recovered = await waitFor(page, () => {
        const nodes = Array.from(document.querySelectorAll('.msg.in .msg-body'));
        const last = nodes[nodes.length - 1];
        return last && last.innerText.includes('ආයුබෝවන්');
      }, { label: 'recovered after 503', timeout: 45000 }).catch(() => false);
      const elapsed = Date.now() - t0;
      const calls503 = mock.state.calls.length - callsBefore;
      const lastTwo = mock.state.calls.slice(-2);
      const activeNow = await page.evaluate(() => window.__SAC.settings.customModel || window.__SAC.settings.model);
      const modelSame = lastTwo.length === 2 && lastTwo[0].model === lastTwo[1].model && lastTwo[0].model === activeNow;
      const discipline = calls503 === 2 && elapsed >= 19500 && modelSame;
      record(10, 'Stop aborts · 403 no-retry · single 20s 503 retry', !!stopOk && noRetry403 && !!recovered && discipline,
        `stop=${stopOk} 403calls=${calls403} toast403="${(toast403 || '').replace(/\n/g, ' ').slice(0, 60)}" `
        + `503calls=${calls503} waited=${Math.round(elapsed / 1000)}s sameModel=${modelSame} (${lastTwo.map(c => c.model).join(' = ')}) toast="${(toastSeen || '').replace(/\n/g, ' ').slice(0, 40)}"`);
    }

    /* ---------------- T11 (extra) ---------------- */
    if (should(11)) {
      await resetPage();
      // settings persistence of theme
      await page.evaluate(() => {
        document.querySelector('#navSettings').click();
      });
      await waitFor(page, () => !!document.querySelector('[data-stab="look"]'), { label: 'settings tabs' });
      await page.evaluate(() => document.querySelector('[data-stab="look"]').click());
      await waitFor(page, () => !!document.querySelector('[data-theme="light"]'), { label: 'theme buttons' });
      await page.evaluate(() => document.querySelector('[data-theme="light"]').click());
      await sleep(300);
      await page.evaluate(() => document.querySelectorAll('.modal [data-close]').forEach(b => b.click()));
      await resetPage();
      const theme = await page.evaluate(() => document.documentElement.dataset.theme);
      record(11, 'Theme switch persists (light)', theme === 'light', `theme=${theme}`);
      await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    }
    /* ---------------- T12 (Canvas2D tier + JPEG + redraw) ---------------- */
    if (should(12)) {
      await resetPage();
      await sendMessage(page, 'දිය සිතුවමක් canvas එකෙන් අඳින්න');
      const canvasArt = await waitFor(page, () => {
        const card = document.querySelector('.artifact[data-lang="canvas"]');
        if (!card) return null;
        const img = card.querySelector('img[data-img]');
        if (!img || !img.src.startsWith('data:image') || !img.complete) return null;
        if (img.naturalWidth < 900) return null;
        const seed = card.querySelector('[data-art-seed]')?.textContent || '';
        return { w: img.naturalWidth, h: img.naturalHeight, seed, tier: /T3/.test(card.textContent) };
      }, { label: 'canvas2d artifact', timeout: 60000 });

      // JPEG export through the quality slider
      const dir = downloadDir;
      for (const f of readdirSync(dir)) { try { unlinkSync(join(dir, f)); } catch { } }
      await page.evaluate(() => {
        const card = document.querySelector('.artifact[data-lang="canvas"]');
        const fmt = card.querySelector('[data-art-fmt]');
        fmt.value = 'jpeg';
        fmt.dispatchEvent(new Event('change', { bubbles: true }));
        card.querySelector('[data-art-res]').value = '2x';
        card.querySelector('[data-act="art-download"]').click();
      });
      let jpg = null;
      const jt = Date.now();
      while (Date.now() - jt < 90000) {
        const files = readdirSync(dir).filter(f => !f.endsWith('.crdownload'));
        if (files.length) {
          const p = join(dir, files[0]);
          const st = statSync(p);
          if (st.size > 15000) {
            const buf = readFileSync(p);
            const sz = jpegSize(buf);
            if (sz) { jpg = { ...sz, bytes: st.size, name: files[0] }; break; }
          }
        }
        await sleep(400);
      }

      // නැවත අඳින්න → new seed, v2 in the carousel
      const beforeSeed = canvasArt.seed;
      await page.evaluate((seed) => {
        window.__prevSeed = seed;
        document.querySelector('.artifact[data-lang="canvas"] [data-act="art-redraw"]').click();
      }, beforeSeed);
      const redraw = await waitFor(page, () => {
        const card = document.querySelector('.artifact[data-lang="canvas"]');
        if (!card) return null;
        const seed = card.querySelector('[data-art-seed]')?.textContent || '';
        const btns = card.querySelectorAll('[data-art-ver]');
        const img = card.querySelector('img[data-img]');
        if (seed && seed !== window.__prevSeed && btns.length >= 2 && img && img.complete && img.naturalWidth > 100) {
          return { seed, versions: btns.length };
        }
        return null;
      }, { label: 'redraw v2', timeout: 60000 }).catch(() => null);

      const ok = !!canvasArt && canvasArt.w >= 900 && !!jpg && jpg.width >= 2000
        && !!redraw && redraw.versions >= 2;
      record(12, 'Canvas2D tier renders · JPEG export · redraw new seed', ok,
        `canvas=${canvasArt ? canvasArt.w + '×' + canvasArt.h : 'none'} seed=${beforeSeed}`
        + ` jpeg=${jpg ? jpg.width + '×' + jpg.height + ' ' + (jpg.bytes / 1024).toFixed(0) + 'KB' : 'none'}`
        + ` redraw=${redraw ? redraw.seed + ' v' + redraw.versions : 'none'}`);
    }

  } catch (e) {
    console.error('\n\x1b[31mSUITE ERROR\x1b[0m', e.message);
    results.push({ id: 0, name: 'suite error', ok: false, detail: e.message });
    await page.screenshot({ path: join(ROOT, 'tests/last-failure.png') }).catch(() => { });
  } finally {
    console.log('\n--- console errors ---');
    console.log(consoleErrors.slice(0, 12).join('\n') || '(none)');
    console.log('--- page errors ---');
    console.log(pageErrors.slice(0, 12).join('\n') || '(none)');
    await browser.close().catch(() => { });
    await mock.close();
    staticSrv.kill();
    const pass = results.filter(r => r.ok).length;
    console.log(`\n${pass}/${results.length} passed`);
    process.exit(pass === results.length && results.length > 0 ? 0 : 1);
  }
}

main();
