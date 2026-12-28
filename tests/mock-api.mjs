/* Mock OpenAI-compatible API used by the headless acceptance run.
   Simulates the verified quirks: admin banner prefix, SSE streaming, 503s. */
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const FIX = (name) => readFileSync(join(HERE, 'fixtures', name), 'utf8');

const BANNER = '📢 **[PENGUMUMAN DARI ADMIN]**\nMohon maaf atas gangguan layanan. Kami sedang melakukan pemeliharaan server.\nTerima kasih atas pengertian Anda.\n---\n\n';
const ZERO_WIDTH = '\u200B';
const TAGCHAR = String.fromCodePoint(0xE0041);

const SVG = FIX('scene.svg');
const WEBGL = FIX('scene-webgl.html');
const TODO = FIX('todo.html');

const TODO_V2 = TODO
  .replace('<h1>මගේ කාර්ය ලැයිස්තුව</h1>', '<h1>මගේ කාර්ය ලැයිස්තුව v2</h1>')
  .replace('--a', '--a');

const SVG_V2 = SVG
  .replace(/<stop offset="0.45" stop-color="#0d1b3a"\/>/, '<stop offset="0.45" stop-color="#22103a"/>')
  .replace(/<stop offset="0.8" stop-color="#1d3b53"\/>/, '<stop offset="0.8" stop-color="#4a2d63"/>')
  .replace('stroke-width="40"', 'stroke-width="52"');

const PAINT = readFileSync(new URL('./fixtures/painting.html', import.meta.url), 'utf8');

function replyFor(userText, payload) {
  const t = String(userText || '');
  const long = /මුල් කේතය|enhance/i.test(t);
  if (long) {
    return `මෙන්න වඩාත් යථාර්ථවාදී v2.\n\nTIER: T4\nSEED: 481923\n\n\`\`\`svg\n${SVG_V2}\n\`\`\`\n\nආලෝකය සහ වර්ණ ශ්‍රේණිය වැඩිදියුණු කර ඇත.`;
  }
  if (/වෙනස් කරන්න/.test(t) && /<html/i.test(t)) {
    return `හරි, වෙනස්කම සිදු කළා.\n\n\`\`\`html\n${TODO_V2}\n\`\`\``;
  }
  if (/todo/i.test(t) || /යෙදුමක්/.test(t)) {
    return `හරි, මෙන්න සම්පූර්ණ Todo යෙදුමක් — localStorage එකේ දත්ත රඳවා ගනී.\n\n\`\`\`html\n${TODO}\n\`\`\`\n\n- පිටපත් කර "කැන්වස්" බොත්තමෙන් පෙරදසුන බලන්න.\n- දත්ත localStorage එකේ සුරැකේ.`;
  }
  if (/webgl|shader/i.test(t)) {
    return `රාත්‍රී ලෝහ ගෝල පරිසරයක් — raymarched SDF, soft shadows, ACES tonemap.\n\nTIER: T2\nSEED: 481923\n\n\`\`\`webgl\n${WEBGL}\n\`\`\`\n\nඑක් frame එකකින් සම්පූර්ණ දර්ශනය අඳින ලදී.`;
  }
  if (/canvas|painting|තෙල් සිතුවම|දිය සිතුවම/i.test(t)) {
    return `දිය සිතුවමක් — අඳුරු ඈත කඳු, දැවෙන සන්ධ්‍යා ආලෝකය, ජල පරාවර්තනය.\n\nTIER: T3\nSEED: 246813\n\n\`\`\`canvas\n${PAINT}\n\`\`\`\n\nCanvas2D — 4096px දක්වා යථා තත්ත්වයෙන් නැවත අඳිනු ලබයි.`;
  }
  if (/අඳින්න|පින්තූර|රූප/.test(t)) {
    return `සඳ එළියේ තෙත් වනාන්තරයක් — 35mm, PCFSoft සෙවනැලි, volumetric මීදුම.\n\nTIER: T4\nSEED: 246813\n\n\`\`\`svg\n${SVG}\n\`\`\`\n\nSVG ස්තර, feTurbulence මීදුම සහ ගිනි මැල ආලෝකය.`;
  }
  if (/හලෝ|හෙලෝ|Hello|hello/i.test(t)) {
    return `ආයුබෝවන්! 👋 මම **සිංහල AI**. ඔබට අද උදව් කරන්න පුළුවන් දේ මොකක්ද?\n\n- පින්තූර අඳින්න\n- කේත ලියන්න\n- ලියුම් හදන්න\n\nඔබේ මොඩලය: **${payload.model}**`;
  }
  return `හරි, තේරුණා. ${t.slice(0, 40)} ගැන මම උදව් කරන්නම්.\n\n1. පළමුව අවශ්‍යතාව පැහැදිලි කරගන්න.\n2. පසුව පියවරෙන් පියවර ඉදිරියට යන්න.\n\nඅවශ්‍ය නම් තව විස්තර දෙන්න.`;
}

export function startMock(port = 8124) {
  const state = {
    fail503: 0,
    fail403: 0,
    slow: false,
    dropAfterMs: 0,
    calls: [],
    lastPayload: null,
    lastAuth: null
  };

  const server = createServer(async (req, res) => {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Max-Age': '600'
    };
    if (req.method === 'OPTIONS') {
      res.writeHead(204, cors); res.end(); return;
    }

    if (req.url.startsWith('/v1/models')) {
      const body = JSON.stringify({
        object: 'list',
        data: [
          { id: 'deepseek-v4-1-flash-uncensored', object: 'model', owned_by: 'deepseek', context_length: 1000000 },
          { id: 'gpt-4o-mini', object: 'model', owned_by: 'openai' },
          { id: 'claude-3-5-sonnet', object: 'model', owned_by: 'anthropic' },
          { id: 'qwen-2.5-72b', object: 'model', owned_by: 'alibaba' }
        ]
      });
      res.writeHead(200, { ...cors, 'Content-Type': 'application/json' });
      res.end(body);
      return;
    }

    if (req.url.startsWith('/v1/chat/completions')) {
      let raw = '';
      for await (const c of req) raw += c;
      let payload = {};
      try { payload = JSON.parse(raw || '{}'); } catch { }
      state.lastPayload = payload;
      state.lastAuth = req.headers.authorization || '';
      state.calls.push({ model: payload.model, stream: !!payload.stream, at: Date.now() });

      if (state.fail403 > 0) {
        state.fail403--;
        res.writeHead(403, { ...cors, 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'BARISKA_GUARD: automated scanning blocked', type: 'forbidden' } }));
        return;
      }

      if (state.fail503 > 0) {
        state.fail503--;
        res.writeHead(503, { ...cors, 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'Overloaded: please retry', type: 'server_error' } }));
        return;
      }

      const msgs = payload.messages || [];
      const lastUser = [...msgs].reverse().find(m => m.role === 'user');
      const userText = Array.isArray(lastUser?.content)
        ? lastUser.content.filter(p => p.type === 'text').map(p => p.text).join(' ')
        : (lastUser?.content || '');

      const text = BANNER + replyFor(userText, payload) + ZERO_WIDTH + TAGCHAR;
      const model = payload.model || 'deepseek-v4-1-flash-uncensored';

      if (payload.stream) {
        res.writeHead(200, { ...cors, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
        const delay = state.slow ? 260 : 6;
        const parts = [];
        const size = state.slow ? 8 : 36;
        for (let i = 0; i < text.length; i += size) parts.push(text.slice(i, i + size));

        let closed = false;
        req.on('close', () => { closed = true; });
        for (let i = 0; i < parts.length; i++) {
          if (closed) return;
          const ev = {
            id: 'chatcmpl-test', object: 'chat.completion.chunk', model,
            choices: [{ index: 0, delta: { content: parts[i] }, finish_reason: null }]
          };
          res.write(`data: ${JSON.stringify(ev)}\n\n`);
          if (state.dropAfterMs && i * delay > state.dropAfterMs) { res.end(); return; }
          await new Promise(r => setTimeout(r, delay));
        }
        res.write(`data: ${JSON.stringify({
          id: 'chatcmpl-test', object: 'chat.completion.chunk', model,
          choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
          usage: { prompt_tokens: 218, completion_tokens: Math.round(text.length / 3.2), total_tokens: 218 + Math.round(text.length / 3.2) }
        })}\n\n`);
        res.write('data: [DONE]\n\n');
        res.end();
        return;
      }

      const body = JSON.stringify({
        id: 'chatcmpl-test', object: 'chat.completion', created: Math.floor(Date.now() / 1000), model,
        choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 218, completion_tokens: Math.round(text.length / 3.2), total_tokens: 218 + Math.round(text.length / 3.2) }
      });
      res.writeHead(200, { ...cors, 'Content-Type': 'application/json' });
      res.end(body);
      return;
    }

    res.writeHead(404, cors); res.end('not found');
  });

  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => resolve({ state, server, close: () => new Promise(r => server.close(r)) }));
  });
}
