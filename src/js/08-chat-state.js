/* ============================================================
   08 — CHAT STATE + SIDEBAR + MESSAGE RENDER
   ============================================================ */

const STATE = {
  chats: [],
  currentChatId: null,
  filter: 'all',
  search: '',
  models: [],
  streaming: null,          // { chatId, msgId, abort, startedAt }
  attachments: [],
  replyTo: null,
  editingMessageId: null,
  followUp: null,
  gallery: [],
  galleryFilter: 'all',
  loaded: false
};

const SAVE_QUEUE = new Set();
const flushChatSaves = debounce(async () => {
  const ids = Array.from(SAVE_QUEUE); SAVE_QUEUE.clear();
  for (const id of ids) {
    const chat = getChat(id);
    if (!chat) continue;
    try { await dbPut('chats', chat); } catch (e) { console.warn('[chat] save failed', e && e.name, e && e.message); }
  }
}, 350);

function saveChat(chat, { immediate = false } = {}) {
  if (!chat) return;
  SAVE_QUEUE.add(chat.id);
  if (immediate) {
    SAVE_QUEUE.delete(chat.id);
    dbPut('chats', chat).catch((e) => console.warn('[chat] save failed', e && e.name, e && e.message));
    return;
  }
  flushChatSaves();
}

/* Flush everything pending right now (used on pagehide/visibilitychange) */
function flushAllChatSaves() {
  flushChatSaves.cancel();
  const ids = Array.from(SAVE_QUEUE);
  SAVE_QUEUE.clear();
  ids.forEach((id) => {
    const chat = getChat(id);
    if (chat) dbPut('chats', chat).catch(() => { });
  });
}

function getChat(id) { return STATE.chats.find(c => c.id === id) || null; }
function currentChat() { return getChat(STATE.currentChatId); }

function createChat({ title = 'නව චැට්', model = '' } = {}) {
  const chat = {
    id: uid('chat'),
    title,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    pinned: false,
    archived: false,
    deleted: false,
    folder: '',
    model,
    unread: 0,
    messages: [],
    draft: ''
  };
  STATE.chats.unshift(chat);
  saveChat(chat);
  return chat;
}

function ensureChat() {
  let chat = currentChat();
  if (!chat) {
    chat = STATE.chats.find(c => !c.deleted && !c.archived) || createChat();
    STATE.currentChatId = chat.id;
  }
  return chat;
}

function pushMessage(chat, msg) {
  chat.messages.push(msg);
  chat.updatedAt = Date.now();
  if (msg.role === 'user' && SETTINGS.autoTitle && chat.messages.filter(m => m.role === 'user').length === 1) {
    const t = deriveTitle(msg.text);
    if (t && t !== 'නව චැට්') chat.title = t;
  }
  saveChat(chat, { immediate: true });
  return msg;
}

function deriveTitle(text = '') {
  const clean = stripInvisible(text).replace(/```[\s\S]*?```/g, ' ').replace(/[#*_>`]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return 'නව චැට්';
  const words = clean.split(' ');
  let title = words.slice(0, 7).join(' ');
  if (title.length > 38) title = title.slice(0, 38) + '…';
  return title || 'නව චැට්';
}

async function loadDatabase() {
  try {
    const [chats, gallery] = await Promise.all([dbAll('chats'), dbAll('gallery')]);
    STATE.chats = (chats || []).map(normalizeChat).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    STATE.gallery = (gallery || []).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  } catch (e) {
    console.warn('[db] load failed', e);
    STATE.chats = []; STATE.gallery = [];
  }
  STATE.loaded = true;
  if (!STATE.chats.length) {
    const c = createChat({ title: 'සිංහල AI සමඟ ආරම්භය' });
    STATE.currentChatId = c.id;
    pushMessage(c, {
      id: uid('msg'), role: 'ai', createdAt: Date.now(),
      text: 'ආයුබෝවන්! 👋 මම **සිංහල AI**. මට පින්තූර අඳින්න, කේත ලියන්න, ලියුම් හදන්න, පරිවර්තනය කරන්න පුළුවන්.\n\nඋදාහරණයක් විදිහට ට්‍රයි කරලා බලන්න:\n\n- *"ඉතා යථාර්ථවාදී සඳ එළියේ වනාන්තරයක් අඳින්න"*\n- *"Todo app එකක් හදන්න"*\n- *"මගේ ව්‍යාපාරයට Instagram post එකක් ලියන්න"*\n\nපහළින් ටයිප් කර ආරම්භ කරන්න. ✨',
      model: activeModel()
    });
  }
  STATE.currentChatId = STATE.currentChatId || (STATE.chats.find(c => !c.deleted && !c.archived) || STATE.chats[0] || {}).id || null;
  return STATE;
}

function normalizeChat(c) {
  return {
    id: c.id || uid('chat'),
    title: c.title || 'නව චැට්',
    createdAt: c.createdAt || Date.now(),
    updatedAt: c.updatedAt || c.createdAt || Date.now(),
    pinned: !!c.pinned,
    archived: !!c.archived,
    deleted: !!c.deleted,
    folder: c.folder || '',
    model: c.model || '',
    unread: c.unread || 0,
    draft: c.draft || '',
    messages: (c.messages || []).map(m => ({
      ...m,
      id: m.id || uid('msg'),
      attachments: m.attachments || [],
      artifacts: (m.artifacts || []).map(a => ({
        ...a,
        versions: a.versions || [],
        activeVersion: a.activeVersion || 0
      })),
      reactions: m.reactions || {}
    }))
  };
}

/* ---------------- Rendering: sidebar list ---------------- */
function visibleChats() {
  const q = STATE.search.trim().toLowerCase();
  let list = STATE.chats.filter(c => {
    if (STATE.filter === 'trash') return c.deleted;
    if (c.deleted) return false;
    if (STATE.filter === 'archived') return c.archived;
    if (c.archived) return false;
    if (STATE.filter === 'unread') return c.unread > 0;
    if (STATE.filter === 'pinned') return c.pinned;
    if (STATE.filter === 'folder') return !!c.folder;
    return true;
  });
  if (q) {
    list = list.filter(c => {
      if (c.title.toLowerCase().includes(q)) return true;
      return c.messages.some(m => (m.text || '').toLowerCase().includes(q));
    });
  }
  return list.sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return (b.updatedAt || 0) - (a.updatedAt || 0);
  });
}

function lastMessagePreview(chat) {
  const m = [...chat.messages].reverse().find(x => x.text || (x.artifacts || []).length);
  if (!m) return { html: 'චැට් ආරම්භ කරන්න...', tick: '' };
  let text = (m.text || '').replace(/```[\s\S]*?```/g, ' [කේතය] ').replace(/[#*_>`]/g, '').replace(/\s+/g, ' ').trim();
  if (!text && (m.artifacts || []).length) text = '🖼 රූපයක්';
  const q = STATE.search.trim().toLowerCase();
  if (q && text.toLowerCase().includes(q)) {
    const i = text.toLowerCase().indexOf(q);
    text = text.slice(Math.max(0, i - 24), i + q.length + 34);
    text = escapeHtml(text).replace(new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'), '<mark style="background:var(--accent);color:var(--accent-ink);border-radius:2px">$1</mark>');
  } else {
    text = escapeHtml(text).slice(0, 120);
  }
  return { html: text, tick: m.role === 'user' ? tickHtml(m) : '' };
}

function tickHtml(m) {
  const st = m.status || 'sent';
  if (st === 'failed') return '<span class="tick failed" title="යැවීම අසාර්ථක">!</span>';
  if (st === 'sent') return `<span class="tick" title="යවන ලදී"><svg width="15" height="15"><use href="#i-check"/></svg></span>`;
  return `<span class="tick${st === 'read' ? ' read' : ''}" title="${st === 'read' ? 'කියවන ලදී' : 'ලැබුණි'}"><svg width="15" height="15"><use href="#i-checks"/></svg></span>`;
}

/* live tick update without re-rendering the whole list */
function markTick(msgId, status) {
  const chat = currentChat();
  if (!chat) return;
  const m = (chat.messages || []).find(x => x.id === msgId);
  if (!m || m.role !== 'user') return;
  m.status = status;
  const node = document.querySelector(`.msg[data-msg="${msgId}"]`);
  const tick = node && node.querySelector('.tick');
  if (tick) tick.outerHTML = tickHtml(m);
  saveChat(chat);
}

function renderChatList() {
  const host = $('#chatList');
  if (!host) return;
  const list = visibleChats();
  if (!list.length) {
    host.innerHTML = `<div class="empty-state">
      <svg width="44" height="44"><use href="#i-chat"/></svg>
      <div>${STATE.search ? 'ගැළපෙන චැට් නැත.' : STATE.filter === 'trash' ? 'කසළ පෙට්ටිය හිස්.' : 'චැට් නැත. "නව චැට්" ඔබන්න.'}</div>
    </div>`;
    return;
  }
  host.innerHTML = list.map(chat => {
    const prev = lastMessagePreview(chat);
    const sel = chat.id === STATE.currentChatId;
    const [a, b] = gradientFor(chat.title);
    return `<div class="chat-item" role="option" aria-selected="${sel}" data-chat="${chat.id}" tabindex="0">
      <span class="avatar" style="--a:${a};--b:${b}" aria-hidden="true">${escapeHtml(initials(chat.title))}</span>
      <div class="meta">
        <div class="row1">
          <span class="name">${chat.pinned ? '<span class="pin-mark" aria-label="පින්">📌</span> ' : ''}${escapeHtml(chat.title)}</span>
          <span class="time">${relTime(chat.updatedAt)}</span>
        </div>
        <div class="row1">
          <span class="preview">${prev.tick}${prev.html || '&nbsp;'}</span>
          ${chat.unread ? `<span class="badge-unread" aria-label="${chat.unread} නොකියවූ">${chat.unread > 99 ? '99+' : chat.unread}</span>` : ''}
          ${chat.folder ? `<span class="pin-mark" title="${escapeAttr(chat.folder)}" style="transform:none;font-size:.62rem;opacity:.9">🏷</span>` : ''}
        </div>
      </div>
    </div>`;
  }).join('');
}

/* ---------------- Rendering: messages ---------------- */
function renderMessages({ preserveScroll = false } = {}) {
  const host = $('#messagesInner');
  const scroller = $('#messages');
  if (!host) return;
  const chat = currentChat();
  if (!chat) {
    host.innerHTML = '';
    return;
  }
  const nearBottom = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 160;
  host.innerHTML = '';
  let lastDay = '';
  let prevRole = '';
  chat.messages.forEach((m, i) => {
    const day = dayLabel(m.createdAt);
    if (day !== lastDay) {
      const sep = document.createElement('div');
      sep.className = 'date-sep';
      sep.innerHTML = `<span>${escapeHtml(day)}</span>`;
      host.appendChild(sep);
      lastDay = day;
      prevRole = '';
    }
    if (m.synthetic) {
      const note = document.createElement('div');
      note.className = 'sys-note';
      note.innerHTML = `<span>${escapeHtml(m.text)}</span>`;
      host.appendChild(note);
      return;
    }
    const el = document.createElement('div');
    el.innerHTML = messageHtml(m, chat, prevRole);
    const node = el.firstElementChild;
    host.appendChild(node);
    prevRole = m.role;
    hydrateMessage(node, m, chat);
  });
  updateChatHeader();
  if (!preserveScroll || nearBottom) scrollToBottom(false);
  updateScrollFab();
}

function messageHtml(m, chat, prevRole) {
  const out = m.role === 'user';
  const sameAuthor = prevRole === m.role;
  const artifactFenceIdx = new Set((m.artifacts || []).map(a => a.fenceIndex).filter(x => x != null));
  const body = m.role === 'ai'
    ? renderMarkdown(m.text || '', { msgId: m.id, artifactIdx: artifactFenceIdx })
    : renderUserText(m.text || '');
  const arts = (m.artifacts || []).map(a => artifactCardHtml(a, m.id)).join('');
  const quotes = m.quoted ? `<button class="quote" data-act="jump-quote" data-target="${escapeAttr(m.quoted.id || '')}">
      <b>${escapeHtml(m.quoted.who || 'පිළිතුර')}</b>${escapeHtml(String(m.quoted.text || '').slice(0, 120))}
    </button>` : '';
  const attach = (m.attachments || []).filter(a => a.kind === 'image').map(a =>
    `<img src="${escapeAttr(a.dataUrl)}" alt="${escapeAttr(a.name || 'රූපය')}" style="max-width:220px;border-radius:8px;margin:4px 0;display:block;cursor:zoom-in" data-act="open-attach" data-src="${escapeAttr(a.dataUrl)}">`).join('');
  const reactions = Object.keys(m.reactions || {}).filter(k => m.reactions[k]).map(k =>
    `<button class="reaction" data-act="react" data-emoji="${escapeAttr(k)}" aria-pressed="true">${k}<span style="font-size:.66rem">${m.reactions[k] > 1 ? m.reactions[k] : ''}</span></button>`).join('');
  const status = m.status === 'error'
    ? `<span style="color:#ff9b8f">අසාර්ථක</span>`
    : m.status === 'streaming'
      ? `<span class="stream-caret"></span>`
      : `${fmtTime(m.createdAt)} ${out ? tickHtml(m) : ''}`;
  const chip = (m.role === 'ai' && SETTINGS.showStatusChip && m.role === 'ai' && m.metrics && m.status !== 'streaming')
    ? statusChipHtml(m) : '';
  const edited = m.edited ? ' <span class="edited">(සංස්කරණය කළ)</span>' : '';
  const branchNav = (m.branches && m.branches.length > 1)
    ? `<div class="row" style="gap:4px;font-size:.68rem;color:var(--muted);align-items:center">
         <button class="icon-btn small" data-act="branch-prev" aria-label="පෙර අනුවාදය">‹</button>
         <span>${(m.branchIndex || 0) + 1}/${m.branches.length}</span>
         <button class="icon-btn small" data-act="branch-next" aria-label="ඊළඟ අනුවාදය">›</button>
       </div>` : '';

  return `<div class="msg ${out ? 'out' : 'in'}${sameAuthor ? ' same' : ' tail'}" data-msg="${m.id}" data-role="${m.role}">
    <div class="msg-actions">
      <button data-act="reply" aria-label="පිළිතුරු දෙන්න" title="පිළිතුරු දෙන්න"><svg width="14" height="14"><use href="#i-reply"/></svg></button>
      <button data-act="copy-msg" aria-label="පිටපත් කරන්න" title="පිටපත් කරන්න"><svg width="14" height="14"><use href="#i-copy"/></svg></button>
      ${m.role === 'ai' ? `<button data-act="speak" aria-label="කියවන්න" title="කියවන්න"><svg width="14" height="14"><use href="#i-speaker"/></svg></button>
      <button data-act="regenerate" aria-label="නැවත ජනනය" title="නැවත ජනනය"><svg width="14" height="14"><use href="#i-refresh"/></svg></button>`
      : `<button data-act="edit-msg" aria-label="සංස්කරණය" title="සංස්කරණය"><svg width="14" height="14"><use href="#i-edit"/></svg></button>`}
      <button data-act="more" aria-label="තවත්" title="තවත්"><svg width="14" height="14"><use href="#i-more"/></svg></button>
    </div>
    <div class="bubble${(m.artifacts || []).length ? ' wide' : ''}">
      ${m.role === 'ai' ? `<div class="msg-head" style="display:none">සිංහල AI</div>` : ''}
      ${quotes}
      <div class="msg-body" data-body>${body}</div>
      ${attach}
      ${arts}
      ${reactions ? `<div class="reactions">${reactions}</div>` : ''}
      ${branchNav}
      <div class="msg-foot"><span>${status}${edited}</span></div>
      ${chip}
    </div>
  </div>`;
}

function renderUserText(text) {
  const clean = stripInvisible(text || '');
  const html = escapeHtml(clean).replace(/\n/g, '<br>');
  return `<div style="white-space:pre-wrap">${html}</div>`;
}

function statusChipHtml(m) {
  const mt = m.metrics || {};
  const tokens = mt.completionTokens || estimateTokens(m.text || '');
  const tps = mt.tps || (mt.latencyMs ? (tokens / (mt.latencyMs / 1000)) : 0);
  return `<div class="status-chip" title="මොඩලය · ප්‍රමාදය · ටෝකන්">
    <span class="dotp"></span><b>${escapeHtml(mt.model || m.model || activeModel())}</b>
    <span>· ${mt.latencyMs ? (mt.latencyMs / 1000).toFixed(1) + 's' : '—'}</span>
    <span>· ${fmtNum(tokens)} tok</span>
    <span>· ${tps ? tps.toFixed(0) + ' tok/s' : '—'}</span>
  </div>`;
}

function hydrateMessage(node, m, chat) {
  // Math typesetting + lazy artifact mount
  const body = node.querySelector('[data-body]');
  if (body && m.role === 'ai') typesetMath(body);
  mountArtifacts(node);
}

function updateChatHeader() {
  const chat = currentChat();
  if (!chat) return;
  $('#chatTitle').textContent = chat.title;
  $('#modelChipText').textContent = chat.model || activeModel();
  const streamingNow = STATE.streaming && STATE.streaming.chatId === chat.id;
  $('#chatSub').textContent = streamingNow
    ? t('ටයිප් කරමින්...')
    : `${t('ඔන්ලයින්')} · ${(chat.model || activeModel())}`;
}

function scrollToBottom(smooth = true) {
  const s = $('#messages');
  if (!s) return;
  s.scrollTo({ top: s.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
}

function updateScrollFab() {
  const s = $('#messages');
  const fab = $('#scrollFab');
  if (!s || !fab) return;
  const away = s.scrollHeight - s.scrollTop - s.clientHeight;
  fab.classList.toggle('show', away > 240);
  const countEl = $('#fabCount');
  const chat = currentChat();
  const n = chat ? (chat.unread || 0) : 0;
  countEl.textContent = n > 99 ? '99+' : String(n);
  countEl.classList.toggle('hidden', !n);
}

function openChat(id, { focusComposer = false } = {}) {
  const chat = getChat(id);
  if (!chat) return;
  if (STATE.streaming && STATE.streaming.chatId !== id) { /* keep streaming in background */ }
  STATE.currentChatId = id;
  STATE.replyTo = null;
  STATE.editingMessageId = null;
  chat.unread = 0;
  saveChat(chat);
  document.getElementById('app').classList.add('chat-open');
  renderChatList();
  renderMessages();
  renderComposerState();
  updateTitleCount();
  if (focusComposer && !isMobile()) $('#composerInput').focus();
}

function updateTitleCount() {
  const total = STATE.chats.reduce((n, c) => n + (c.deleted ? 0 : (c.unread || 0)), 0);
  document.title = total ? `(${total}) සිංහල AI චැට්` : 'සිංහල AI චැට්';
}

/* ---------------- Notification sound (WebAudio) ---------------- */
let audioCtx = null;
function playNotify(kind = 'in') {
  if (!SETTINGS.sound) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const t = audioCtx.currentTime;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.connect(g); g.connect(audioCtx.destination);
    o.type = 'sine';
    if (kind === 'in') {
      o.frequency.setValueAtTime(660, t);
      o.frequency.exponentialRampToValueAtTime(990, t + 0.09);
    } else {
      o.frequency.setValueAtTime(520, t);
      o.frequency.exponentialRampToValueAtTime(420, t + 0.08);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.075, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.start(t); o.stop(t + 0.22);
  } catch { /* noop */ }
}
