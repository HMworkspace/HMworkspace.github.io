/* ============================================================
   11 — CANVAS CREATION STUDIO
   ============================================================ */

const STUDIO = {
  open: false,
  code: '',
  lang: 'html',
  title: 'කැන්වස්',
  artId: null,
  versions: [],
  index: 0,
  cm: null,
  debounce: null,
  fullscreen: false,
  tab: 'split'
};

let CM_LOADING = null;
function ensureCodeMirror() {
  if (window.CodeMirror) return Promise.resolve(true);
  if (CM_LOADING) return CM_LOADING;
  CM_LOADING = new Promise((resolve) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = 'https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.16/codemirror.min.css';
    document.head.appendChild(css);
    const base = 'https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.16/';
    const files = ['codemirror.min.js', 'mode/xml/xml.min.js', 'mode/javascript/javascript.min.js', 'mode/css/css.min.js', 'mode/htmlmixed/htmlmixed.min.js'];
    let loaded = 0;
    files.forEach((f, i) => {
      const s = document.createElement('script');
      s.src = base + f;
      s.async = false;
      s.onload = () => { if (++loaded === files.length) resolve(true); };
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
    setTimeout(() => resolve(!!window.CodeMirror), 6000);
  });
  return CM_LOADING;
}

function openStudio({ code, lang = 'html', title = 'කැන්වස්', artId = null }) {
  STUDIO.open = true;
  STUDIO.code = code || '';
  STUDIO.lang = normalizeStudioLang(lang, code);
  STUDIO.title = title || 'කැන්වස්';
  STUDIO.artId = artId;
  STUDIO.index = 0;
  STUDIO.versions = [{ code: code || '', ts: Date.now(), label: 'v1' }];
  const el = $('#studio');
  el.classList.add('show');
  el.setAttribute('aria-hidden', 'false');
  $('#studioTitle').textContent = STUDIO.title;
  $('#studioLang').textContent = STUDIO.lang;
  $('#studioConsole').innerHTML = '';
  renderStudioVersions();
  mountEditor();
  runStudio();
  if (isMobile()) el.classList.add('full');
  document.body.style.overflow = 'hidden';
}

function normalizeStudioLang(lang, code) {
  const l = String(lang || '').toLowerCase();
  if (['svg', 'html', 'canvas', 'webgl', 'js', 'javascript', 'css', 'xml'].includes(l)) {
    return l === 'canvas' || l === 'webgl' ? 'html' : l === 'js' ? 'javascript' : l;
  }
  if (/<svg/i.test(code)) return 'svg';
  if (/<html|<body|<div/i.test(code)) return 'html';
  return 'javascript';
}

function closeStudio() {
  STUDIO.open = false;
  $('#studio').classList.remove('show', 'full');
  $('#studio').setAttribute('aria-hidden', 'true');
  $('#studioFrame').srcdoc = '';
  document.body.style.overflow = '';
}

async function mountEditor() {
  const host = $('#codeEditor');
  host.innerHTML = '';
  const ok = await ensureCodeMirror();
  if (!ok || !window.CodeMirror) {
    const ta = document.createElement('textarea');
    ta.value = STUDIO.code;
    ta.spellcheck = false;
    ta.setAttribute('aria-label', 'කේත සංස්කාරකය');
    ta.addEventListener('input', () => { STUDIO.code = ta.value; scheduleStudioRun(); });
    host.appendChild(ta);
    STUDIO.cm = { getValue: () => ta.value, setValue: (v) => { ta.value = v; }, ta };
    return;
  }
  STUDIO.cm = CodeMirror(host, {
    value: STUDIO.code,
    mode: { svg: 'xml', html: 'htmlmixed', xml: 'xml', css: 'css', javascript: 'javascript' }[STUDIO.lang] || 'htmlmixed',
    lineNumbers: true,
    lineWrapping: true,
    theme: 'default',
    viewportMargin: 40
  });
  STUDIO.cm.on('change', () => { STUDIO.code = STUDIO.cm.getValue(); scheduleStudioRun(); });
  setTimeout(() => STUDIO.cm.refresh(), 60);
}

function scheduleStudioRun() {
  clearTimeout(STUDIO.debounce);
  STUDIO.debounce = setTimeout(runStudio, 800);
}

function studioDoc(code, lang) {
  const isFull = /<html[\s>]/i.test(code) || /<!doctype/i.test(code);
  const bridge = TAG_S + `
  (function(){
    function post(m){ try{ parent.postMessage(m,'*'); }catch(e){} }
    function fmt(a){ try{ return (a && typeof a==='object') ? JSON.stringify(a) : String(a); }catch(e){ return String(a); } }
    ['log','warn','error','info'].forEach(function(k){
      var o = console[k];
      console[k] = function(){ post({type:'studio-console', level:k, text:Array.prototype.map.call(arguments,fmt).join(' ')}); o.apply(console, arguments); };
    });
    window.addEventListener('error', function(e){
      post({type:'studio-console', level:'error', text: (e.message||'දෝෂයක්') + ' — පේළිය ' + e.lineno});
      var box = document.createElement('div');
      box.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147483647;background:rgba(120,20,20,.95);color:#fff;font:12px/1.5 system-ui,sans-serif;padding:10px 12px;white-space:pre-wrap;max-height:45%;overflow:auto;border-top:2px solid #ff6b5e';
      box.textContent = '⚠ දෝෂයක්: ' + (e.message||'') + (e.lineno ? ('\\nපේළිය ' + e.lineno + ':' + (e.colno||0)) : '');
      document.documentElement.appendChild(box);
    });
    window.addEventListener('unhandledrejection', function(e){
      post({type:'studio-console', level:'error', text:'Promise: ' + fmt(e.reason && (e.reason.message||e.reason))});
    });
    post({type:'studio-ready'});
  })();` + TAG_E;
  if (isFull) {
    let doc = code;
    if (!/^<!doctype/i.test(doc)) doc = '<!doctype html>\n' + doc;
    if (/<head[^>]*>/i.test(doc)) return doc.replace(/<head[^>]*>/i, (m) => m + bridge);
    if (/<html[^>]*>/i.test(doc)) return doc.replace(/<html[^>]*>/i, (m) => m + '<head>' + bridge + '</head>');
    return `<!doctype html><html><head><meta charset="utf-8">${bridge}</head><body>${doc}</body></html>`;
  }
  if (lang === 'svg') {
    return `<!doctype html><html><head><meta charset="utf-8">${bridge}
      <style>
        html,body{margin:0;min-height:100%;background:#111}
        body{display:flex;align-items:center;justify-content:center;padding:8px;box-sizing:border-box;min-height:100vh}
        svg{display:block;width:100%;height:auto;max-width:1400px;max-height:calc(100vh - 16px)}
      </style>
      </head><body>${code}</body></html>`;
  }
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${bridge}
    <style>html,body{margin:0;height:100%;font-family:system-ui,sans-serif}</style>
    </head><body>${code}</body></html>`;
}

function runStudio() {
  const frame = $('#studioFrame');
  if (!frame || !STUDIO.open) return;
  STUDIO.code = STUDIO.cm ? STUDIO.cm.getValue() : STUDIO.code;
  STUDIO.versions[STUDIO.index] = { ...(STUDIO.versions[STUDIO.index] || {}), code: STUDIO.code, ts: Date.now() };
  frame.srcdoc = studioDoc(STUDIO.code, STUDIO.lang);
  const con = $('#studioConsole');
  con.innerHTML = `<div class="console-line"><span class="lv">▶</span><span>ධාවනය — ${new Date().toLocaleTimeString('si-LK')}</span></div>`;
}

function setStudioTab(tab) {
  STUDIO.tab = tab;
  const body = $('#studioBody');
  body.classList.toggle('code-only', tab === 'code');
  body.classList.toggle('preview-only', tab === 'preview');
  $$('[data-studio-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.studioTab === tab)));
  if (STUDIO.cm && typeof STUDIO.cm.refresh === 'function') setTimeout(() => STUDIO.cm.refresh(), 60);
}

function setStudioDevice(cls) {
  const f = $('#deviceFrame');
  f.className = 'device-frame ' + cls;
}

function renderStudioVersions() {
  const host = $('#studioVersions');
  host.innerHTML = STUDIO.versions.map((v, i) =>
    `<button data-studio-ver="${i}" aria-selected="${i === STUDIO.index}">v${i + 1}</button>`).join('');
}

async function studioAiEdit(instruction) {
  if (!instruction.trim()) return;
  const btn = $('#aiEditBtn');
  setBusy(btn, true);
  const con = $('#studioConsole');
  con.classList.add('show');
  con.insertAdjacentHTML('beforeend', `<div class="console-line"><span class="lv">AI</span><span>වෙනස් කරමින්: ${escapeHtml(instruction)}</span></div>`);
  try {
    const prompt = `පහත ${STUDIO.lang} කේතය පරිශීලකයාගේ ඉල්ලීමට අනුව සම්පූර්ණයෙන් වෙනස් කරන්න.

ඉල්ලීම: ${instruction}

නියම:
- සම්පූර්ණ, ධාවනය වන ගොනුවක් පමණක් එක් \`\`\`${STUDIO.lang} fence එකකින් ලබා දෙන්න.
- කිසිදු කොටසක් කපා නොදමන්න. කේතය ස්වයංපෝෂිත විය යුතුය (CDN අවසර).
- console errors ඇති නොවිය යුතුය.

\`\`\`${STUDIO.lang}
${STUDIO.code}
\`\`\``;
    const res = await runCompletion({
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.6,
      maxTokens: Math.min(SETTINGS.maxTokens, 32768),
      useStream: false
    });
    const code = extractLargestFence(res.text) || '';
    if (code.trim().length < 20) throw new Error('නව කේතයක් ලැබුණේ නැත.');
    STUDIO.versions = STUDIO.versions.slice(0, STUDIO.index + 1);
    STUDIO.versions.push({ code, ts: Date.now(), label: instruction.slice(0, 40) });
    STUDIO.index = STUDIO.versions.length - 1;
    applyStudioVersion(STUDIO.index);
    con.insertAdjacentHTML('beforeend', `<div class="console-line"><span class="lv" style="color:#7bd88f">✓</span><span>v${STUDIO.index + 1} යොදන ලදී</span></div>`);
    toast(`v${STUDIO.index + 1} සාදන ලදී.`, { type: 'ok' });
    syncStudioToArtifact(code);
  } catch (e) {
    con.insertAdjacentHTML('beforeend', `<div class="console-line error"><span class="lv">✕</span><span>${escapeHtml(e.message || 'දෝෂයක්')}</span></div>`);
    toast('AI වෙනස්කම අසාර්ථක: ' + (e.message || ''), { type: 'error' });
  } finally {
    setBusy(btn, false);
    $('#aiEditInput').value = '';
  }
}

function applyStudioVersion(i) {
  STUDIO.index = clamp(i, 0, STUDIO.versions.length - 1);
  const v = STUDIO.versions[STUDIO.index];
  STUDIO.code = v.code;
  if (STUDIO.cm) STUDIO.cm.setValue(v.code);
  renderStudioVersions();
  runStudio();
}

/* Push studio edits back into the chat artifact card */
async function syncStudioToArtifact(code) {
  if (!STUDIO.artId) return;
  const owner = findArtifactOwner(STUDIO.artId);
  if (!owner) return;
  const art = owner.art;
  const last = currentVersion(art);
  art.versions.push({ code, seed: last ? last.seed : readCodeSeed(code), ts: Date.now(), label: 'කැන්වස් සංස්කරණය' });
  art.activeVersion = art.versions.length - 1;
  saveChat(owner.chat);
  const card = document.querySelector(`.artifact[data-art="${art.id}"]`);
  if (card) {
    card.querySelector('[data-stage]').innerHTML = `<div class="artifact-loading" data-loading><div class="spinner"></div><div data-loadtext>යාවත්කාලීන කරමින්...</div><div class="progress-line" data-progress></div></div>`;
    await renderArtifactInto(card, art, art.activeVersion);
  }
}

function studioDownload() {
  const code = STUDIO.cm ? STUDIO.cm.getValue() : STUDIO.code;
  const ext = STUDIO.lang === 'svg' ? 'svg' : 'html';
  const doc = STUDIO.lang === 'svg' ? code : studioDoc(code, STUDIO.lang);
  downloadBlob(new Blob([doc], { type: ext === 'svg' ? 'image/svg+xml' : 'text/html' }), `${slug(STUDIO.title)}.${ext}`);
}

function studioNewTab() {
  const code = STUDIO.cm ? STUDIO.cm.getValue() : STUDIO.code;
  const blob = new Blob([studioDoc(code, STUDIO.lang)], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 20000);
}
