/* Shared page setup for headless runs: offline CDN libs, local Sinhala font,
   API redirected to the mock server. */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const FONT_DIR = join(ROOT, 'node_modules/@fontsource/noto-sans-sinhala/files');

const FONT_CSS = `
@font-face{font-family:'Noto Sans Sinhala';font-style:normal;font-weight:400;font-display:block;
  src:url('https://fonts.test/sinhala-400.woff2') format('woff2');}
@font-face{font-family:'Noto Sans Sinhala';font-style:normal;font-weight:500;font-display:block;
  src:url('https://fonts.test/sinhala-500.woff2') format('woff2');}
@font-face{font-family:'Noto Sans Sinhala';font-style:normal;font-weight:600;font-display:block;
  src:url('https://fonts.test/sinhala-600.woff2') format('woff2');}
@font-face{font-family:'Noto Sans Sinhala';font-style:normal;font-weight:700;font-display:block;
  src:url('https://fonts.test/sinhala-700.woff2') format('woff2');}
`;

const read = (p) => readFileSync(p);

export async function installMocks(page, { apiPort = 8124, capture = null } = {}) {
  await page.setRequestInterception(true);
  page.on('request', async (req) => {
    const url = req.url();
    try {
      if (capture && url.includes('/v1/chat/completions')) {
        try { capture(JSON.parse(req.postData() || '{}')); } catch { }
      }
      if (url.includes('api.bariska.cloud')) {
        const path = new URL(url).pathname;
        if (req.method() === 'OPTIONS') {
          return req.respond({
            status: 204,
            headers: {
              'Access-Control-Allow-Origin': '*',
              'Access-Control-Allow-Headers': '*',
              'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'
            }
          });
        }
        return req.continue({ url: `http://127.0.0.1:${apiPort}${path}` });
      }
      if (url.endsWith('/sw.js')) return req.respond({ status: 404, body: '' });
      if (url.startsWith('https://fonts.googleapis.com')) {
        return req.respond({ status: 200, contentType: 'text/css', body: FONT_CSS });
      }
      if (url.startsWith('https://fonts.test/')) {
        const file = url.split('/').pop();
        return req.respond({
          status: 200,
          contentType: 'font/woff2',
          headers: { 'Access-Control-Allow-Origin': '*' },
          body: read(join(FONT_DIR, `noto-sans-sinhala-sinhala-${file.replace('sinhala-', '').replace('.woff2', '')}-normal.woff2`))
        });
      }
      if (url.startsWith('https://fonts.gstatic.com')) return req.respond({ status: 404, body: '' });
      if (url.includes('marked.min.js')) return req.respond({ status: 200, contentType: 'text/javascript', body: read(join(ROOT, 'node_modules/marked/marked.min.js')) });
      if (url.includes('purify.min.js')) return req.respond({ status: 200, contentType: 'text/javascript', body: read(join(ROOT, 'node_modules/dompurify/dist/purify.min.js')) });
      if (url.includes('highlight.js')) return req.respond({ status: 200, contentType: 'text/javascript', body: read(join(HERE, 'vendor/hljs.min.js')) });
      if (url.includes('katex.min.css')) return req.respond({ status: 200, contentType: 'text/css', body: read(join(ROOT, 'node_modules/katex/dist/katex.min.css')) });
      if (url.includes('katex.min.js')) return req.respond({ status: 200, contentType: 'text/javascript', body: read(join(ROOT, 'node_modules/katex/dist/katex.min.js')) });
      if (url.includes('auto-render.min.js')) return req.respond({ status: 200, contentType: 'text/javascript', body: read(join(ROOT, 'node_modules/katex/dist/contrib/auto-render.min.js')) });
      if (url.includes('codemirror.min.css')) return req.respond({ status: 200, contentType: 'text/css', body: read(join(ROOT, 'node_modules/codemirror/lib/codemirror.css')) });
      if (url.includes('/codemirror/5.65.16/codemirror.min.js')) return req.respond({ status: 200, contentType: 'text/javascript', body: read(join(ROOT, 'node_modules/codemirror/lib/codemirror.js')) });
      if (url.includes('/mode/xml/xml.min.js')) return req.respond({ status: 200, contentType: 'text/javascript', body: read(join(ROOT, 'node_modules/codemirror/mode/xml/xml.js')) });
      if (url.includes('/mode/javascript/javascript.min.js')) return req.respond({ status: 200, contentType: 'text/javascript', body: read(join(ROOT, 'node_modules/codemirror/mode/javascript/javascript.js')) });
      if (url.includes('/mode/css/css.min.js')) return req.respond({ status: 200, contentType: 'text/javascript', body: read(join(ROOT, 'node_modules/codemirror/mode/css/css.js')) });
      if (url.includes('/mode/htmlmixed/htmlmixed.min.js')) return req.respond({ status: 200, contentType: 'text/javascript', body: read(join(ROOT, 'node_modules/codemirror/mode/htmlmixed/htmlmixed.js')) });
      if (url.includes('/mode/')) return req.respond({ status: 404, body: '' });
      return req.continue();
    } catch {
      try { req.continue(); } catch { }
    }
  });
}
