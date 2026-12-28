/* ============================================================
   05 — MARKDOWN (marked + DOMPurify + highlight.js + KaTeX)
   ============================================================ */

const ARTIFACT_LANGS = ['svg', 'canvas', 'webgl', 'html', 'three', 'threejs'];
const CODE_STORE = new Map(); // `${msgId}:${idx}` → { lang, code }

let MD_CTX = { msgId: 'x', artifactIdx: new Set(), idx: 0 };

function setupMarked() {
  if (!window.marked) return false;
  const renderer = new marked.Renderer();
  renderer.code = function (code, lang) {
    // marked v12+ passes an object token
    let text = code, info = lang;
    if (code && typeof code === 'object') { text = code.text; info = code.lang; }
    return buildCodeCard(text, info || '');
  };
  renderer.codespan = function (code) {
    const text = (code && typeof code === 'object') ? (code.text ?? '') : code;
    return `<code>${escapeHtml(text)}</code>`;
  };
  const opts = { renderer, gfm: true, breaks: true, headerIds: false, mangle: false, pedantic: false };
  if (marked.setOptions) marked.setOptions(opts);
  if (marked.use) marked.use(opts);
  return true;
}

function hljsHighlight(code, lang) {
  if (window.hljs && lang) {
    const alias = { html: 'xml', svg: 'xml', webgl: 'glsl', canvas: 'javascript', three: 'javascript', js: 'javascript', jsx: 'javascript', ts: 'typescript', sh: 'bash', py: 'python' }[lang] || lang;
    try {
      if (hljs.getLanguage(alias)) return hljs.highlight(code, { language: alias, ignoreIllegals: true }).value;
    } catch { /* fall through */ }
  }
  return escapeHtml(code);
}

function buildCodeCard(code, langRaw) {
  const lang = String(langRaw || '').split(/\s/)[0].toLowerCase();
  const idx = MD_CTX.idx++;
  if (MD_CTX.msgId) CODE_STORE.set(MD_CTX.msgId + ':' + idx, { lang, code });
  const lines = code.split('\n').length;
  const renderable = ARTIFACT_LANGS.includes(lang) || ['html', 'js', 'javascript'].includes(lang);
  const isArtifact = MD_CTX.artifactIdx.has(idx) || (lang === 'svg');
  const label = { js: 'javascript', javascript: 'javascript', ts: 'typescript', py: 'python', sh: 'shell', glsl: 'glsl', xml: 'xml', txt: 'text' }[lang] || lang || 'code';
  return `
<div class="code-card${lines > 22 ? ' collapsed' : ''}${isArtifact ? ' artifact-code hidden' : ''}" data-lang="${escapeAttr(lang)}" data-code-idx="${idx}" ${isArtifact ? 'data-artifact-code="1"' : ''}>
  <div class="code-card-head">
    <span class="lang">${escapeHtml(label || 'code')}</span>
    <span class="spacer"></span>
    ${lines > 22 ? `<button data-act="toggle-code" aria-label="දිග හරින්න"><svg width="14" height="14"><use href="#i-chevron"/></svg><span>දිග</span></button>` : ''}
    <button data-act="copy-code" aria-label="පිටපත් කරන්න"><svg width="14" height="14"><use href="#i-copy"/></svg><span>පිටපත්</span></button>
    <button data-act="download-code" aria-label="බාගන්න"><svg width="14" height="14"><use href="#i-download"/></svg><span>බාගන්න</span></button>
    ${renderable ? `<button data-act="open-canvas" aria-label="කැන්වස් එකේ විවෘත කරන්න"><svg width="14" height="14"><use href="#i-canvas"/></svg><span>කැන්වස්</span></button>` : ''}
  </div>
  <pre><code class="hljs language-${escapeAttr(lang || 'text')}">${hljsHighlight(code, lang)}</code></pre>
</div>`;
}

/* Minimal fallback if marked failed to load */
function fallbackMarkdown(text) {
  const parts = String(text).split(/```/);
  let out = '';
  parts.forEach((part, i) => {
    if (i % 2 === 1) {
      const nl = part.indexOf('\n');
      const lang = nl > -1 ? part.slice(0, nl).trim() : '';
      const code = nl > -1 ? part.slice(nl + 1) : part;
      out += buildCodeCard(code, lang);
    } else {
      let h = escapeHtml(part)
        .replace(/^######\s?(.+)$/gm, '<h4>$1</h4>')
        .replace(/^#####\s?(.+)$/gm, '<h4>$1</h4>')
        .replace(/^####\s?(.+)$/gm, '<h4>$1</h4>')
        .replace(/^###\s?(.+)$/gm, '<h3>$1</h3>')
        .replace(/^##\s?(.+)$/gm, '<h2>$1</h2>')
        .replace(/^#\s?(.+)$/gm, '<h1>$1</h1>')
        .replace(/^&gt;\s?(.+)$/gm, '<blockquote>$1</blockquote>')
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em>$1</em>')
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/^\s*[-*]\s+(.+)$/gm, '<li>$1</li>')
        .replace(/^---+$/gm, '<hr>');
      h = h.replace(/(<li>[\s\S]*?<\/li>)(?!\s*<li>)/g, '<ul>$1</ul>');
      h = h.split(/\n{2,}/).map(chunk => /^\s*<(h\d|ul|ol|blockquote|hr|table)/.test(chunk) ? chunk : `<p>${chunk.replace(/\n/g, '<br>')}</p>`).join('');
      out += h;
    }
  });
  return out;
}

function sanitizeHtml(html) {
  if (!window.DOMPurify) return html;
  return DOMPurify.sanitize(html, {
    ADD_TAGS: ['use', 'math', 'semantics', 'annotation', 'mrow', 'mi', 'mo', 'mn', 'msup', 'msub', 'mfrac', 'msqrt', 'mtext'],
    ADD_ATTR: ['data-act', 'data-code-idx', 'data-lang', 'data-artifact-code', 'aria-label', 'href', 'xlink:href', 'target', 'rel', 'viewBox', 'preserveAspectRatio', 'align'],
    ALLOW_DATA_ATTR: true,
    FORBID_TAGS: ['style', 'script', 'iframe', 'object', 'embed', 'form'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick']
  });
}

/**
 * Render assistant/user markdown into safe HTML.
 * @param {string} text
 * @param {{msgId?:string, artifactIdx?:Set<number>}} opts
 */
function renderMarkdown(text, opts = {}) {
  let clean = stripInvisible(stripAdminBanner(text || ''));
  // Hide artifact meta directives (they are surfaced in the image card instead)
  clean = clean.replace(/^[ \t]*(?:TIER|SEED)[ \t]*[:=][ \t]*\S+[ \t]*$/gim, '')
    .replace(/\n{3,}/g, '\n\n');
  MD_CTX = { msgId: opts.msgId || '', artifactIdx: opts.artifactIdx || new Set(), idx: 0 };
  let html;
  try {
    html = window.marked ? (marked.parse ? marked.parse(clean) : marked(clean)) : fallbackMarkdown(clean);
  } catch (e) {
    console.warn('[md] parse failed', e);
    html = fallbackMarkdown(clean);
  }
  return sanitizeHtml(html);
}

function typesetMath(root) {
  if (!window.renderMathInElement || !root) return;
  try {
    renderMathInElement(root, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '\\[', right: '\\]', display: true },
        { left: '$', right: '$', display: false },
        { left: '\\(', right: '\\)', display: false }
      ],
      throwOnError: false,
      ignoredClasses: ['code-card', 'hljs']
    });
  } catch { /* noop */ }
}

/* ---------------- Artifact extraction ---------------- */
const FENCE_RE = /```([a-zA-Z0-9+\-_]*)[ \t]*\n([\s\S]*?)```/g;

function isGraphicsHtml(code) {
  const hasCanvas = /<canvas|webgl|three\.|THREE\.|getContext\s*\(\s*['"]webgl/i.test(code);
  const isApp = /<input|<button|<form|<select/i.test(code);
  return hasCanvas && !isApp;
}

function extractArtifacts(text) {
  const clean = stripInvisible(stripAdminBanner(text || ''));
  const out = [];
  let m, idx = 0, fenceIndex = 0;
  FENCE_RE.lastIndex = 0;
  while ((m = FENCE_RE.exec(clean)) !== null) {
    const lang = (m[1] || '').toLowerCase();
    const code = m[2];
    const fenceAt = fenceIndex++;
    if (!ARTIFACT_LANGS.includes(lang)) { idx++; continue; }
    if (lang === 'html' || lang === 'three' || lang === 'threejs') {
      if (!isGraphicsHtml(code) && !/three|shader|canvas/i.test(code)) { idx++; continue; }
    }
    if (code.trim().length < 60) { idx++; continue; }
    const meta = readArtifactMeta(clean, m.index);
    out.push({
      id: uid('art'),
      lang: lang === 'three' || lang === 'threejs' ? 'html' : lang,
      kind: 'image',
      code,
      seed: meta.seed,
      tier: meta.tier,
      fenceIndex: fenceAt,
      title: meta.title || artifactTitleFromCode(code, lang),
      versions: [],
      activeVersion: 0
    });
    idx++;
  }
  return out;
}

function readArtifactMeta(text, at) {
  const before = text.slice(Math.max(0, at - 700), at);
  const seedM = before.match(/SEED\s*[:=]\s*(\d{4,12})/i);
  const tierM = before.match(/TIER\s*[:=]\s*(T[1-4])/i);
  const codeSeed = readCodeSeed(text.slice(at, at + 4000));
  const lines = before.split('\n').map(l => l.trim()).filter(Boolean);
  let title = '';
  for (let i = lines.length - 1; i >= 0 && i > lines.length - 6; i--) {
    const l = lines[i].replace(/^[#>*\-\s]+/, '').replace(/\*\*/g, '').trim();
    if (l && !/^(TIER|SEED)\s*[:=]/i.test(l) && /[\u0D80-\u0DFF]/.test(l)) { title = l; break; }
  }
  return {
    seed: seedM ? Number(seedM[1]) : codeSeed,
    tier: tierM ? tierM[1].toUpperCase() : '',
    title: title.slice(0, 90)
  };
}

function readCodeSeed(code = '') {
  const m = code.match(/(?:const|let|var)\s+SEED\s*=\s*(\d{1,12})/i) || code.match(/\bSEED\s*[:=]\s*(\d{4,12})/);
  return m ? Number(m[1]) : Math.floor(Math.random() * 900000 + 100000);
}

function artifactTitleFromCode(code, lang) {
  if (/three\.|THREE\./.test(code)) return 'three.js දර්ශනය';
  if (lang === 'webgl') return 'WebGL shader දර්ශනය';
  if (lang === 'svg') return 'SVG නිර්මාණය';
  if (lang === 'canvas') return 'Canvas චිත්‍රය';
  return 'නිර්මාණය';
}

/* Replace the single SEED literal for re-renders */
function withSeed(code, seed) {
  if (!code) return code;
  let out = code;
  const re1 = /((?:const|let|var)\s+SEED\s*=\s*)\d+/i;
  if (re1.test(out)) return out.replace(re1, `$1${seed}`);
  const re2 = /(\bSEED\s*[:=]\s*)\d+/;
  if (re2.test(out)) return out.replace(re2, `$1${seed}`);
  return out;
}

/* ---------------- Chat export ---------------- */
function chatToText(chat) {
  const lines = [`# ${chat.title}`, '', `ආරම්භය: ${new Date(chat.createdAt).toLocaleString('si-LK')}`, ''];
  chat.messages.forEach(m => {
    const who = m.role === 'user' ? 'මම' : 'සිංහල AI';
    const t = new Date(m.createdAt).toLocaleString('si-LK');
    lines.push(`## ${who} · ${t}`);
    if (m.quoted) lines.push(`> ${String(m.quoted.text).slice(0, 200).replace(/\n/g, ' ')}`);
    lines.push(stripInvisible(m.text || ''));
    lines.push('');
  });
  return lines.join('\n');
}
