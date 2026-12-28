/* Live verification against the deployed GitHub Pages site.
   IMPORTANT: this script NEVER talks to the provider API.  Every request to
   api.bariska.cloud is aborted before it leaves the browser, so the guard
   budget is untouched; we only assert that the shipped app, its assets and
   its wiring are correct.

   Usage: node tests/live-check.mjs [url]
*/
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';

const URL_ = process.argv[2] || 'https://hmworkspace.github.io/';
const results = [];
const record = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? '\x1b[32m✓\x1b[0m' : '\x1b[31m✗\x1b[0m'} ${name} — ${detail}`);
};

const browser = await puppeteer.launch({
  args: [...chromium.args, '--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage',
    '--no-zygote', '--enable-unsafe-swiftshader'],
  executablePath: await chromium.executablePath(),
  headless: 'shell',
  protocolTimeout: 180000
});

try {
  const page = await browser.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  const blocked = [];
  const assetStatus = new Map();

  page.on('pageerror', (e) => pageErrors.push(String(e.message || e)));
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200)); });

  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const u = req.url();
    if (/api\.bariska\.cloud/i.test(u)) { blocked.push(u); return req.abort('blockedbyclient'); }
    return req.continue();
  });
  page.on('response', (res) => {
    const u = res.url();
    if (new RegExp(URL_.replace(/\/$/, '')).test(u) || /hmworkspace\.github\.io/.test(u)) {
      assetStatus.set(u.replace(URL_, '/'), res.status());
    }
  });

  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await new Promise((r) => setTimeout(r, 2500));

  /* ---- 1. Sinhala chrome ---- */
  const chromeInfo = await page.evaluate(() => ({
    title: document.title,
    sideTitle: document.querySelector('#sideTitle')?.textContent,
    chips: [...document.querySelectorAll('#filterChips .chip')].map((c) => c.textContent.trim()),
    placeholder: document.querySelector('#composerInput')?.placeholder || '',
    sendLabel: document.querySelector('#btnSend')?.getAttribute('aria-label') || '',
    nav: [...document.querySelectorAll('.rail-btn')].map((b) => b.getAttribute('aria-label')),
    lang: document.documentElement.lang
  }));
  const sinhala = (s) => /[\u0D80-\u0DFF]/.test(s || '');
  record('Live page loads with Sinhala UI',
    chromeInfo.title.includes('සිංහල') && sinhala(chromeInfo.sideTitle) && chromeInfo.chips.every(sinhala)
      && sinhala(chromeInfo.placeholder) && chromeInfo.nav.filter(sinhala).length >= 5,
    `title="${chromeInfo.title}" chips=${chromeInfo.chips.length} nav=${chromeInfo.nav.length} lang=${chromeInfo.lang}`);

  /* ---- 2. Pre-filled settings (default model, base URL, key) ---- */
  const cfg = await page.evaluate(() => ({
    base: window.__SAC?.settings?.baseUrl,
    key: window.__SAC?.settings?.apiKey || window.__SAC?.defaultApiKey,
    model: window.__SAC?.settings?.model,
    retries: window.__SAC?.settings?.retries,
    builtInKey: window.__SAC?.defaultApiKey,
    defaultModel: window.__SAC?.defaultModel,
    maxTokens: window.__SAC?.settings?.maxTokens
  }));
  record('Pre-filled API config (model / base / key / retry=1)',
    cfg.model === 'deepseek-v4-1-flash-uncensored'
      && cfg.base === 'https://api.bariska.cloud/v1'
      && String(cfg.builtInKey || '').startsWith('bariska_')
      && Number(cfg.retries) <= 1
      && Number(cfg.maxTokens) === 32768,
    `base=${cfg.base} model=${cfg.model} retries=${cfg.retries} maxTokens=${cfg.maxTokens} keyPrefix=${String(cfg.builtInKey).slice(0, 12)}…`);

  /* ---- 3. Code→image engine present (all four tiers) ---- */
  const engine = await page.evaluate(() => {
    const s = window.__SAC || {};
    return {
      render: typeof s.renderCodeToImage === 'function',
      export: typeof s.exportArtifactToBlob === 'function',
      extract: typeof s.extractArtifacts === 'function',
      withSeed: typeof s.withSeed === 'function',
      presets: Object.keys(s.exportPresets || {}),
      studio: !!document.querySelector('#studio #studioFrame'),
      gallery: !!document.querySelector('#galleryView'),
      artifactsHost: !!document.querySelector('#messagesInner'),
      codeCards: typeof s.renderMarkdown === 'function'
    };
  });
  record('Inline renderer + 4K/8K export + Canvas studio + Gallery wired',
    engine.render && engine.export && engine.extract && engine.withSeed
      && engine.presets.join(',') === '1x,2x,4k,8k' && engine.studio && engine.gallery,
    `presets=${engine.presets.join('/')} studio=${engine.studio} gallery=${engine.gallery}`);

  /* ---- 4. PWA assets ---- */
  const pwa = await page.evaluate(async () => {
    const get = async (u) => {
      try { const r = await fetch(u, { cache: 'no-store' }); return r.status; } catch { return 0; }
    };
    const manifest = await get('./manifest.webmanifest');
    const sw = await get('./sw.js');
    const icon = await get('./icons/icon-192.png');
    let m = null;
    try { m = await (await fetch('./manifest.webmanifest', { cache: 'no-store' })).json(); } catch { }
    return { manifest, sw, icon, name: m?.name, icons: (m?.icons || []).length, display: m?.display, start: m?.start_url };
  });
  record('Installable PWA (manifest + service worker + icons)',
    pwa.manifest === 200 && pwa.sw === 200 && pwa.icon === 200 && pwa.icons >= 3 && pwa.display === 'standalone',
    `manifest=${pwa.manifest} sw=${pwa.sw} icon=${pwa.icon} icons=${pwa.icons} display=${pwa.display} start=${pwa.start}`);

  /* ---- 5. Guard discipline: nothing was sent to the provider ---- */
  const guard = await page.evaluate(() => ({
    modelsFetchedFlag: !!(window.__SAC && window.__SAC.modelsFetchedThisSession),
    calls: (window.__SAC && window.__SAC.apiCallCount) || 0
  }));
  const onlyAllowedPaths = blocked.every((u) => /\/v1\/(chat\/completions|models)$/.test(new URL(u).pathname));
  record('Provider guard honoured (only 2 allowed paths, every request blocked client-side)',
    blocked.length >= 1 && onlyAllowedPaths && guard.calls === blocked.length,
    `attempts=${guard.calls} blocked=${blocked.length} paths=${[...new Set(blocked.map((u) => new URL(u).pathname))].join(',')}`);

  /* ---- 6. No console / page errors ---- */
  record('No page errors on the live site', pageErrors.length === 0,
    `${pageErrors.length} page errors, ${consoleErrors.length} console errors ${pageErrors[0] ? '— ' + pageErrors[0] : ''}`);

  /* ---- 7. Sinhala ↔ English switch ---- */
  await page.click('#langToggle');
  await new Promise((r) => setTimeout(r, 600));
  const en = await page.evaluate(() => ({
    title: document.querySelector('#sideTitle')?.textContent,
    placeholder: document.querySelector('#composerInput')?.placeholder
  }));
  await page.click('#langToggle');
  await new Promise((r) => setTimeout(r, 600));
  const si = await page.evaluate(() => document.querySelector('#sideTitle')?.textContent);
  record('SI/EN interface switch round-trips', en.title === 'Chats' && si !== 'Chats',
    `en="${en.title}" → si="${si}"`);

  console.log('\nAssets:', [...assetStatus.entries()].map(([u, s]) => `${s} ${u}`).join('\n        '));
  const passed = results.filter((r) => r.ok).length;
  console.log(`\n${passed}/${results.length} live checks passed`);
  process.exitCode = passed === results.length ? 0 : 1;
} catch (e) {
  console.error('LIVE CHECK ERROR', e.message);
  process.exitCode = 1;
} finally {
  await browser.close().catch(() => { });
}
