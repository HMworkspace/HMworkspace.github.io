/* ============================================================
   01 — UTIL
   ============================================================ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

const uid = (p = 'id') => p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

const debounce = (fn, ms = 200) => {
  let t;
  const d = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  d.flush = (...a) => { clearTimeout(t); fn(...a); };
  d.cancel = () => clearTimeout(t);
  return d;
};

const escapeHtml = (s = '') => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const escapeAttr = escapeHtml;

/* Invisible unicode (tag chars U+E0000–U+E007F, zero-width, bidi marks) */
const INVISIBLE_RE = /[\u{E0000}-\u{E007F}\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF\u00AD\u180E\u061C]/gu;

function stripInvisible(s = '') {
  return String(s).replace(INVISIBLE_RE, '');
}

/* Verified API quirk: Indonesian admin banner prefix */
const ADMIN_LINE_RE = /PENGUMUMAN\s+DARI\s+ADMIN/i;
const SEP_LINE_RE = /^\s*(?:-{3,}|\*{3,}|_{3,}|—{3,})\s*$/;

function stripAdminBanner(input = '') {
  let text = stripInvisible(String(input).replace(/\r\n/g, '\n'));
  if (!ADMIN_LINE_RE.test(text)) {
    // Still drop a leading horizontal rule / stray megaphone line left behind
    text = text.replace(/^\s*(?:📢[^\n]*\n)?\s*(?:-{3,}|\*{3,}|_{3,})\s*\n/, '');
    return text.replace(/^\s+/, '');
  }
  const lines = text.split('\n');
  const out = [];
  let skip = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!skip && ADMIN_LINE_RE.test(line)) { skip = true; continue; }
    if (skip) {
      if (SEP_LINE_RE.test(line)) skip = false;
      continue;
    }
    out.push(line);
  }
  let res = out.join('\n');
  // Remove leading horizontal rules / megaphone leftovers and blank space
  res = res.replace(/^(?:\s*(?:-{3,}|\*{3,}|_{3,})\s*\n)+/, '');
  res = res.replace(/^(?:\s*📢[^\n]*\n)+/, '');
  res = res.replace(/^\s*\n+/, '');
  // If the banner was mid-reply and a dangling separator remains at the very top
  res = res.replace(/^---+\s*\n/, '');
  return res.replace(/[ \t]+$/gm, '').trimStart();
}

/* Sinhala-aware token estimate (usage from API is preferred) */
const estimateTokens = (s = '') => Math.max(1, Math.round(String(s).length / 3.4));

const nowMs = () => Date.now();

function fmtTime(ts) {
  return new Date(ts).toLocaleTimeString('si-LK', { hour: '2-digit', minute: '2-digit', hour12: true });
}

function startOfDay(ts) {
  const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime();
}

function dayLabel(ts) {
  const today = startOfDay(nowMs());
  const d = startOfDay(ts);
  const diff = Math.round((today - d) / 86400000);
  if (diff === 0) return t('අද');
  if (diff === 1) return t('ඊයේ');
  if (diff === 2) return t('පෙරේදා');
  if (diff > 2 && diff < 7) return t(['ඉරිදා', 'සඳුදා', 'අඟහරුවාදා', 'බදාදා', 'බ්‍රහස්පතින්දා', 'සිකුරාදා', 'සෙනසුරාදා'][new Date(ts).getDay()]);
  return new Date(ts).toLocaleDateString(SETTINGS.lang === 'en' ? 'en-GB' : 'si-LK', { year: 'numeric', month: 'long', day: 'numeric' });
}

function relTime(ts) {
  const diff = nowMs() - ts;
  if (diff < 60000) return t('දැන්');
  if (diff < 3600000) return Math.floor(diff / 60000) + ' මිනි';
  if (diff < 86400000) return fmtTime(ts);
  if (diff < 172800000) return t('ඊයේ');
  return new Date(ts).toLocaleDateString(SETTINGS.lang === 'en' ? 'en-GB' : 'si-LK', { day: '2-digit', month: '2-digit' });
}

function fmtBytes(b) {
  if (b < 1024) return b + ' B';
  if (b < 1048576) return (b / 1024).toFixed(1) + ' KB';
  return (b / 1048576).toFixed(1) + ' MB';
}

function fmtNum(n) {
  if (n == null) return '—';
  if (n >= 1000) return (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'k';
  return String(n);
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function copyText(text) {
  const t = stripInvisible(text);
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(t).catch(() => fallbackCopy(t));
  }
  return Promise.resolve(fallbackCopy(t));
}
function fallbackCopy(t) {
  const ta = document.createElement('textarea');
  ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); } catch (e) { /* noop */ }
  ta.remove();
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function downloadDataUrl(dataUrl, filename) {
  const a = document.createElement('a');
  a.href = dataUrl; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
}
function dataUrlToBlob(dataUrl) {
  const [head, body] = dataUrl.split(',');
  const mime = (head.match(/data:([^;]+)/) || [, 'image/png'])[1];
  const bin = atob(body);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}
function slug(s = 'image') {
  return stripInvisible(s).toLowerCase().replace(/[^\w\u0D80-\u0DFF]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'image';
}

/* ---------------- Toasts ---------------- */
function toast(msg, opts = {}) {
  const { type = 'info', action, timeout = 4200 } = opts;
  const host = $('#toasts');
  const el = document.createElement('div');
  el.className = 'toast ' + (type === 'error' ? 'err' : type === 'ok' ? 'ok' : '');
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  el.innerHTML = `<span style="flex:1">${escapeHtml(msg)}</span>`;
  if (action) {
    const b = document.createElement('button');
    b.textContent = action.label;
    b.onclick = () => { try { action.fn(); } finally { dismiss(); } };
    el.appendChild(b);
  }
  const x = document.createElement('button');
  x.innerHTML = '✕'; x.setAttribute('aria-label', 'වසන්න');
  x.onclick = dismiss;
  el.appendChild(x);
  host.appendChild(el);
  let done = false;
  function dismiss() {
    if (done) return; done = true;
    el.classList.add('out');
    setTimeout(() => el.remove(), 220);
  }
  const timer = setTimeout(dismiss, timeout);
  el.addEventListener('mouseenter', () => clearTimeout(timer));
  return dismiss;
}

/* ---------------- Modal ---------------- */
let modalStack = [];
function openModal({ title, body, foot, wide, tall, onMount, onClose, icon }) {
  const root = $('#modalRoot');
  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  overlay.innerHTML = `
    <div class="modal${wide ? ' wide' : ''}${tall ? ' tall' : ''}" role="dialog" aria-modal="true" aria-label="${escapeAttr(title || '')}">
      <div class="modal-head">
        ${icon ? `<svg width="20" height="20" style="color:var(--accent)"><use href="#${icon}"/></svg>` : ''}
        <h2>${escapeHtml(title || '')}</h2>
        <button class="icon-btn" data-close aria-label="වසන්න"><svg width="20" height="20"><use href="#i-close"/></svg></button>
      </div>
      <div class="modal-body"></div>
      ${foot ? '<div class="modal-foot"></div>' : ''}
    </div>`;
  const bodyEl = overlay.querySelector('.modal-body');
  if (typeof body === 'string') bodyEl.innerHTML = body; else if (body) bodyEl.appendChild(body);
  if (foot) {
    const f = overlay.querySelector('.modal-foot');
    if (typeof foot === 'string') f.innerHTML = foot; else if (foot) f.appendChild(foot);
  }
  function close() {
    overlay.remove();
    modalStack = modalStack.filter(m => m !== close);
    document.removeEventListener('keydown', onKey);
    onClose && onClose();
  }
  function onKey(e) { if (e.key === 'Escape' && modalStack[modalStack.length - 1] === close) { e.stopPropagation(); close(); } }
  overlay.querySelector('[data-close]').onclick = close;
  overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
  document.addEventListener('keydown', onKey);
  root.appendChild(overlay);
  modalStack.push(close);
  onMount && onMount(bodyEl, close, overlay);
  const first = bodyEl.querySelector('input, textarea, select, button');
  if (first && window.innerWidth > 900) setTimeout(() => first.focus(), 60);
  return { close, el: overlay, body: bodyEl };
}

function confirmDialog({ title, message, confirmLabel = 'තහවුරු', danger = false }) {
  return new Promise((resolve) => {
    const m = openModal({
      title,
      body: `<p style="margin:0;line-height:1.6">${escapeHtml(message)}</p>`,
      foot: `<button class="btn ghost" data-no>අවලංගු</button><button class="btn ${danger ? 'danger' : 'primary'}" data-yes>${escapeHtml(confirmLabel)}</button>`,
      onMount(body, close, overlay) {
        overlay.querySelector('[data-no]').onclick = () => { close(); resolve(false); };
        overlay.querySelector('[data-yes]').onclick = () => { close(); resolve(true); };
      },
      onClose: () => resolve(false)
    });
  });
}

function promptDialog({ title, label, value = '', placeholder = '', multiline = false, confirmLabel = 'තහවුරු' }) {
  return new Promise((resolve) => {
    let settled = false;
    const m = openModal({
      title,
      body: `<div class="field"><label>${escapeHtml(label)}</label>
        ${multiline
          ? `<textarea class="input" data-inp rows="7" placeholder="${escapeAttr(placeholder)}">${escapeHtml(value)}</textarea>`
          : `<input class="input" data-inp value="${escapeAttr(value)}" placeholder="${escapeAttr(placeholder)}">`}
      </div>`,
      foot: `<button class="btn ghost" data-no>අවලංගු</button><button class="btn primary" data-yes>${escapeHtml(confirmLabel)}</button>`,
      onMount(body, close, overlay) {
        const inp = body.querySelector('[data-inp]');
        setTimeout(() => inp.focus(), 80);
        overlay.querySelector('[data-no]').onclick = () => { settled = true; close(); resolve(null); };
        overlay.querySelector('[data-yes]').onclick = () => { settled = true; close(); resolve(inp.value); };
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' && (!multiline || e.ctrlKey)) { e.preventDefault(); settled = true; close(); resolve(inp.value); }
        });
      },
      onClose: () => { if (!settled) resolve(null); }
    });
  });
}

/* ---------------- Misc UI ---------------- */
function setBusy(btn, busy, label) {
  if (!btn) return;
  if (busy) {
    btn.dataset.prevHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner" style="width:14px;height:14px;border-width:2px"></span>${label ? ' ' + escapeHtml(label) : ''}`;
  } else {
    btn.disabled = false;
    if (btn.dataset.prevHtml) btn.innerHTML = btn.dataset.prevHtml;
  }
}

function initials(name = 'AI') {
  const clean = stripInvisible(name).trim();
  if (!clean) return 'AI';
  const parts = clean.split(/\s+/);
  if (parts.length > 1) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2);
}

const AV_GRADIENTS = [
  ['#00a884', '#005c4b'], ['#7f66ff', '#4b2fd6'], ['#ff8a65', '#c2410c'],
  ['#4fc3f7', '#0277bd'], ['#f06292', '#ad1457'], ['#ffd54f', '#f57f17'],
  ['#81c784', '#2e7d32'], ['#ba68c8', '#6a1b9a']
];
function gradientFor(seed = '') {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return AV_GRADIENTS[h % AV_GRADIENTS.length];
}
function avatarHtml(name, cls = '') {
  const [a, b] = gradientFor(name || 'AI');
  return `<span class="avatar ${cls}" style="--a:${a};--b:${b}" aria-hidden="true">${escapeHtml(initials(name))}</span>`;
}

function isMobile() { return window.matchMedia('(max-width: 900px)').matches; }

/* Focus trap helper for dialogs opened outside openModal */
function trapFocus(container) {
  const sel = 'a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])';
  function onKey(e) {
    if (e.key !== 'Tab') return;
    const items = $$(sel, container).filter(x => x.offsetParent !== null);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  container.addEventListener('keydown', onKey);
  return () => container.removeEventListener('keydown', onKey);
}
