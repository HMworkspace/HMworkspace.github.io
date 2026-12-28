/* ============================================================
   09 — COMPOSER + SEND/STREAM + MESSAGE ACTIONS
   ============================================================ */

const SLASH_COMMANDS = [
  { cmd: '/image', desc: 'යථාර්ථවාදී රූපයක් අඳින්න', example: '/image සඳ එළියේ වනාන්තරය' },
  { cmd: '/canvas', desc: 'කැන්වස් යෙදුමක්/කේතයක් සාදන්න', example: '/canvas todo app' },
  { cmd: '/model', desc: 'මොඩලය මාරු කරන්න', example: '/model deepseek-v4-1-flash-uncensored' },
  { cmd: '/clear', desc: 'මෙම චැට් එකේ පණිවිඩ මකන්න', example: '/clear' },
  { cmd: '/export', desc: 'චැට් එක .txt ලෙස බාගන්න', example: '/export' },
  { cmd: '/gallery', desc: 'ගැලරිය විවෘත කරන්න', example: '/gallery' },
  { cmd: '/enhance', desc: 'අවසන් රූපය තවත් යථාර්ථවාදී කරන්න', example: '/enhance' }
];

/* ---------------- Composer ---------------- */
function autoGrow(el) {
  if (!el) return;
  if (!el.value) { el.style.height = ''; return; }
  el.style.height = 'auto';
  el.style.height = Math.min(160, el.scrollHeight) + 'px';
}

function renderComposerState() {
  const chat = currentChat();
  const input = $('#composerInput');
  const send = $('#btnSend');
  const streamingNow = STATE.streaming && STATE.streaming.chatId === STATE.currentChatId;
  if (input) {
    if (chat && document.activeElement !== input && !input.value) input.value = chat.draft || '';
    autoGrow(input);
    input.placeholder = STATE.replyTo
      ? (SETTINGS.lang === 'en' ? 'Replying…' : 'පිළිතුරු දෙමින්...')
      : composerPlaceholder();
  }
  if (send) {
    send.classList.toggle('stop', !!streamingNow);
    send.innerHTML = streamingNow
      ? '<svg width="20" height="20"><use href="#i-stop"/></svg>'
      : input && input.value.trim()
        ? '<svg width="22" height="22"><use href="#i-send"/></svg>'
        : '<svg width="22" height="22"><use href="#i-mic"/></svg>';
    send.setAttribute('aria-label', streamingNow ? 'නවත්වන්න' : input && input.value.trim() ? 'යවන්න' : 'හඬ');
  }
  renderAttachments();
  renderReplyBar();
  const dh = $('#draftHint');
  if (dh) dh.textContent = chat && chat.draft ? '· කෙටුම්පත සුරකින ලදී' : '';
}

function renderReplyBar() {
  let bar = $('#replyBar');
  if (!STATE.replyTo) { if (bar) bar.remove(); return; }
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'replyBar';
    bar.className = 'rec-bar';
    bar.style.background = 'color-mix(in srgb, var(--accent) 12%, var(--panel-2))';
    bar.style.borderColor = 'var(--accent)';
    $('.composer-wrap').insertBefore(bar, $('#composerInput').closest('.composer-inner'));
  }
  bar.innerHTML = `<div style="flex:1;min-width:0">
      <div style="font-size:.7rem;color:var(--accent);font-weight:700">${escapeHtml(STATE.replyTo.who)}</div>
      <div class="truncate" style="font-size:.78rem;color:var(--muted)">${escapeHtml(String(STATE.replyTo.text || '').slice(0, 110))}</div>
    </div>
    <button class="icon-btn small" id="btnCancelReply" aria-label="අවලංගු"><svg width="16" height="16"><use href="#i-close"/></svg></button>`;
  $('#btnCancelReply').onclick = () => { STATE.replyTo = null; renderComposerState(); $('#composerInput').focus(); };
}

function renderAttachments() {
  const row = $('#attachRow');
  if (!row) return;
  if (!STATE.attachments.length) { row.classList.add('hidden'); row.innerHTML = ''; return; }
  row.classList.remove('hidden');
  row.innerHTML = STATE.attachments.map((a, i) => `
    <div class="attach-pill">
      ${a.kind === 'image' ? `<img src="${escapeAttr(a.dataUrl)}" alt="">` : `<svg width="20" height="20"><use href="#i-attach"/></svg>`}
      <span class="truncate">${escapeHtml(a.name || 'ගොනුව')}</span>
      <button class="x" data-rm="${i}" aria-label="ඉවත් කරන්න">✕</button>
    </div>`).join('');
  row.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => {
    STATE.attachments.splice(Number(b.dataset.rm), 1);
    renderAttachments();
  });
}

async function handleFiles(fileList) {
  const files = Array.from(fileList || []);
  for (const f of files) {
    if (f.size > 12 * 1024 * 1024) { toast(`${f.name} — ගොනුව විශාල වැඩියි (12MB උපරිම).`, { type: 'error' }); continue; }
    if (f.type.startsWith('image/')) {
      try {
        const dataUrl = await shrinkImage(f, 1400, 0.86);
        STATE.attachments.push({ kind: 'image', name: f.name, dataUrl, type: f.type });
      } catch { toast('රූපය කියවීම අසාර්ථක: ' + f.name, { type: 'error' }); }
    } else if (f.type.startsWith('text/') || /\.(txt|json|js|html|css|md|csv)$/i.test(f.name)) {
      const text = await f.text();
      STATE.attachments.push({ kind: 'file', name: f.name, text: text.slice(0, 60000) });
    } else {
      toast('මෙම ගොනු වර්ගය තවම ආධාරක නොවේ: ' + f.name, { type: 'error' });
    }
  }
  renderAttachments();
}

function shrinkImage(file, maxW, quality) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxW / img.width);
        const cv = document.createElement('canvas');
        cv.width = Math.round(img.width * scale);
        cv.height = Math.round(img.height * scale);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        resolve(cv.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = fr.result;
    };
    fr.onerror = reject;
    fr.readAsDataURL(file);
  });
}

/* ---------------- Send ---------------- */
async function sendMessage(rawText) {
  const input = $('#composerInput');
  let text = (rawText != null ? rawText : input.value).trim();
  const atts = STATE.attachments.slice();

  if (!text && !atts.length) return;
  if (STATE.streaming) { toast('තවම පිළිතුරක් ලියමින්... නවත්වන්න හෝ ඉන්න.', { type: 'info' }); return; }

  // Slash commands
  if (text.startsWith('/') && !text.startsWith('//')) {
    const handled = await runSlashCommand(text);
    if (handled) {
      input.value = ''; autoGrow(input); renderComposerState();
      return;
    }
  }

  const chat = ensureChat();
  saveDraft.cancel();
  if (input) { input.value = ''; input.style.height = 'auto'; }
  chat.draft = '';
  STATE.attachments = [];
  renderAttachments();

  const userMsg = pushMessage(chat, {
    id: uid('msg'), role: 'user', createdAt: Date.now(), text,
    attachments: atts,
    quoted: STATE.replyTo ? { id: STATE.replyTo.id, text: String(STATE.replyTo.text || '').slice(0, 300), who: STATE.replyTo.who } : null,
    status: 'sent'
  });
  STATE.replyTo = null;
  renderChatList();
  renderMessages();
  renderComposerState();
  playNotify('out');

  await generateReply(chat, { imagePrompt: /(පින්තූර|රූප|අඳින්න|චිත්‍ර|ultra realistic|photorealistic|wallpaper|image|draw|logo|poster)/i.test(text) });
}

async function generateReply(chat, { imagePrompt = false } = {}) {
  const model = chat.model || activeModel();
  const aiMsg = {
    id: uid('msg'), role: 'ai', createdAt: Date.now(), text: '', model,
    status: 'streaming', metrics: {}, artifacts: [], reactions: {}
  };
  pushMessage(chat, aiMsg);

  // Optimistic DOM: append typing bubble
  const inner = $('#messagesInner');
  const tmp = document.createElement('div');
  tmp.innerHTML = messageHtml(aiMsg, chat, 'user');
  const node = tmp.firstElementChild;
  if (inner && chat.id === STATE.currentChatId) {
    inner.appendChild(node);
    const body = node.querySelector('[data-body]');
    if (body) body.innerHTML = '<div class="typing-bubble" aria-label="ටයිප් කරමින්"><i></i><i></i><i></i></div>';
    scrollToBottom();
  }
  updateChatHeader();

  const lastUser = [...chat.messages].reverse().find(m => m.role === 'user');
  if (lastUser) markTick(lastUser.id, 'delivered');

  const abort = new AbortController();
  STATE.streaming = { chatId: chat.id, msgId: aiMsg.id, abort, startedAt: performance.now() };
  renderComposerState();
  updateChatHeader();

  let lastPaint = 0;
  let pending = null;
  let firstToken = true;

  const paint = (text, force = false) => {
    const now = performance.now();
    if (!force && now - lastPaint < 110) {
      if (pending) clearTimeout(pending.timer);
      pending = { timer: setTimeout(() => { pending = null; paint(text, true); }, 120), text };
      return;
    }
    lastPaint = now;
    if (chat.id !== STATE.currentChatId) return;
    const el = document.querySelector(`.msg[data-msg="${aiMsg.id}"] [data-body]`);
    if (!el) return;
    if (firstToken) { firstToken = false; }
    el.innerHTML = renderMarkdown(text, { msgId: aiMsg.id });
    typesetMath(el);
    const scroller = $('#messages');
    if (scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 220) scrollToBottom(false);
  };

  try {
    const messages = buildApiMessages(chat);
    const res = await runCompletion({
      messages,
      model,
      signal: abort.signal,
      onToken: (t) => { aiMsg.text = t; paint(t); },
      onRetry: ({ attempt, max, waitMs, error }) => {
        toast(`නැවත උත්සාහ කරමින් (${attempt}/${max}) — තත්පර ${Math.round((waitMs || 20000) / 1000)}කින් · ${error?.message || 'දෝෂය'}`, { type: 'info', timeout: 5200 });
      }
    });

    aiMsg.text = stripAdminBanner(res.text);
    aiMsg.status = res.aborted ? 'sent' : 'sent';
    aiMsg.metrics = {
      model: res.model || model,
      latencyMs: Math.round(res.latencyMs),
      ttftMs: Math.round(res.ttftMs || 0),
      promptTokens: res.usage?.prompt_tokens || estimateTokens(JSON.stringify(messages)),
      completionTokens: res.usage?.completion_tokens || estimateTokens(aiMsg.text),
      tps: (res.usage?.completion_tokens || estimateTokens(aiMsg.text)) / Math.max(0.4, res.latencyMs / 1000)
    };
    if (res.aborted) aiMsg.metrics.note = 'නවත්වන ලදී';

    const arts = extractArtifacts(aiMsg.text);
    if (arts.length) {
      arts.forEach(a => { a.model = model; a.versions = [{ code: a.code, seed: a.seed, ts: Date.now(), label: 'v1' }]; a.activeVersion = 0; });
      aiMsg.artifacts = arts;
    }
    aiMsg.status = 'sent';
    if (lastUser) markTick(lastUser.id, 'read');
    playNotify('in');
    if (chat.id === STATE.currentChatId) {
      refreshMessageEl(aiMsg, chat);
      scrollToBottom();
    }
    if (chat.id !== STATE.currentChatId) {
      chat.unread = (chat.unread || 0) + 1;
      updateTitleCount();
    }
    saveChat(chat, { immediate: true });
    renderChatList();
  } catch (err) {
    const aborted = err.name === 'AbortError' || abort.signal.aborted;
    aiMsg.status = aborted ? 'sent' : 'error';
    if (!aiMsg.text) {
      aiMsg.text = aborted
        ? '_නවත්වන ලදී._'
        : `⚠️ **පිළිතුරු ලබා ගැනීමට නොහැකි විය.**\n\n${err.message || 'නොදන්නා දෝෂයක්'}\n\n_නැවත උත්සාහ කිරීමට පහත බොත්තම ඔබන්න._`;
    } else if (!aborted) {
      aiMsg.text += `\n\n_⚠️ ${err.message || 'දෝෂයක්'} — පිළිතුර අසම්පූර්ණ විය හැක._`;
    }
    if (chat.id === STATE.currentChatId) {
      refreshMessageEl(aiMsg, chat);
    }
    if (!aborted) {
      toast(`පිළිතුරු ලබා ගැනීම අසාර්ථක: ${err.message || ''}`, {
        type: 'error', timeout: 9000,
        action: { label: 'නැවත උත්සාහ', fn: () => { retryMessage(chat, aiMsg.id); } }
      });
    }
    saveChat(chat);
  } finally {
    STATE.streaming = null;
    renderComposerState();
    updateChatHeader();
    renderChatList();
  }
}

function refreshMessageEl(m, chat) {
  const node = document.querySelector(`.msg[data-msg="${m.id}"]`);
  if (!node) return;
  const tmp = document.createElement('div');
  tmp.innerHTML = messageHtml(m, chat, m.role === 'ai' ? 'user' : 'ai');
  const newNode = tmp.firstElementChild;
  node.replaceWith(newNode);
  hydrateMessage(newNode, m, chat);
}

async function retryMessage(chat, msgId) {
  const idx = chat.messages.findIndex(m => m.id === msgId);
  if (idx === -1) return;
  chat.messages.splice(idx, 1);
  saveChat(chat);
  renderMessages();
  await generateReply(chat);
}

/* ---------------- Regenerate with branches ---------------- */
async function regenerateMessage(msgId) {
  const chat = currentChat();
  const m = chat.messages.find(x => x.id === msgId);
  if (!m || m.role !== 'ai') return;
  if (STATE.streaming) { toast('තවම ලියමින්...', { type: 'info' }); return; }
  const branch = { text: m.text, metrics: m.metrics, artifacts: m.artifacts };
  m.branches = m.branches || [{ text: m.text, metrics: m.metrics, artifacts: m.artifacts }];
  m.branchIndex = (m.branches.length - 1);
  m.text = '';
  m.artifacts = [];
  m.status = 'streaming';
  renderMessages();
  await generateReply(chat);
  const fresh = chat.messages[chat.messages.length - 1];
  if (fresh && fresh.role === 'ai' && fresh.id !== msgId) {
    // fold the fresh answer into the original message as a new branch
    chat.messages.pop();
    m.branches.push({ text: fresh.text, metrics: fresh.metrics, artifacts: fresh.artifacts });
    m.branchIndex = m.branches.length - 1;
    m.text = fresh.text; m.metrics = fresh.metrics; m.artifacts = fresh.artifacts;
    m.status = 'sent';
    saveChat(chat);
    renderMessages();
    renderChatList();
  }
}

function switchBranch(msgId, dir) {
  const chat = currentChat();
  const m = chat.messages.find(x => x.id === msgId);
  if (!m || !m.branches || m.branches.length < 2) return;
  m.branchIndex = (m.branchIndex || 0) + dir;
  if (m.branchIndex < 0) m.branchIndex = m.branches.length - 1;
  if (m.branchIndex >= m.branches.length) m.branchIndex = 0;
  const b = m.branches[m.branchIndex];
  m.text = b.text; m.metrics = b.metrics; m.artifacts = b.artifacts || [];
  saveChat(chat);
  renderMessages();
}

/* ---------------- Message actions ---------------- */
async function handleMessageAction(act, msgEl, extra = {}) {
  const chat = currentChat();
  if (!chat || !msgEl) return;
  const msgId = msgEl.dataset.msg;
  const m = chat.messages.find(x => x.id === msgId);
  if (!m) return;

  switch (act) {
    case 'copy-msg':
      await copyText(m.text || '');
      toast('පිටපත් විය.', { type: 'ok', timeout: 1600 });
      break;
    case 'reply':
      openReplyFor(m);
      break;
    case 'jump-quote': {
      const target = extra.target || m.quoted?.id;
      const el = target && document.querySelector(`.msg[data-msg="${target}"]`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.style.transition = 'background .4s';
        el.style.background = 'color-mix(in srgb, var(--accent) 18%, transparent)';
        setTimeout(() => { el.style.background = ''; }, 1200);
      }
      break;
    }
    case 'edit-msg': {
      const val = await promptDialog({ title: 'පණිවිඩය සංස්කරණය', label: 'අලුත් පෙළ', value: m.text || '', multiline: true, confirmLabel: 'සුරකින්න' });
      if (val == null) break;
      m.branches = m.branches || [m.text];
      m.branchIndex = m.branches.length;
      m.branches.push(val);
      m.text = val; m.edited = true;
      saveChat(chat);
      renderMessages();
      toast('සංස්කරණය විය. නැවත පිළිතුරක් ලබා ගැනීමට "නැවත ජනනය" ඔබන්න.', { type: 'ok' });
      break;
    }
    case 'speak':
      speakText(m.text || '');
      break;
    case 'regen':
    case 'regenerate':
      await regenerateMessage(msgId);
      break;
    case 'branch-prev': switchBranch(msgId, -1); break;
    case 'branch-next': switchBranch(msgId, 1); break;
    case 'delete-msg': {
      const ok = await confirmDialog({ title: 'පණිවිඩය මකන්න?', message: 'මෙය ආපසු හැරවිය නොහැක.', danger: true, confirmLabel: 'මකන්න' });
      if (!ok) break;
      chat.messages = chat.messages.filter(x => x.id !== msgId);
      saveChat(chat); renderMessages(); renderChatList();
      toast('මකා දමන ලදී.', { type: 'ok' });
      break;
    }
    case 'react': {
      const emoji = extra.emoji;
      m.reactions = m.reactions || {};
      m.reactions[emoji] = (m.reactions[emoji] || 0) + 1;
      saveChat(chat);
      refreshMessageEl(m, chat);
      break;
    }
    case 'open-attach': {
      openLightbox({ title: 'ඇමුණුම', src: extra.src });
      break;
    }
    case 'pin-msg': {
      m.pinned = !m.pinned;
      saveChat(chat);
      toast(m.pinned ? 'පින් කරන ලදී.' : 'පින් ඉවත් කරන ලදී.', { type: 'ok' });
      break;
    }
  }
}

function openReplyFor(m) {
  STATE.replyTo = { id: m.id, text: m.text || '', who: m.role === 'user' ? 'මම' : 'සිංහල AI' };
  renderComposerState();
  $('#composerInput').focus();
}

function openMessageMenu(m, x, y, msgEl) {
  closeCtxMenu();
  const root = $('#ctxRoot');
  const menu = document.createElement('div');
  menu.className = 'ctx-menu';
  menu.style.left = Math.min(x, window.innerWidth - 210) + 'px';
  menu.style.top = Math.min(y, window.innerHeight - 320) + 'px';
  const emojis = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
  menu.innerHTML = `
    <div class="react-row">${emojis.map(e => `<button data-e="${e}" aria-label="ප්‍රතික්‍රියා ${e}">${e}</button>`).join('')}</div>
    <button data-a="reply"><svg width="16" height="16"><use href="#i-reply"/></svg>පිළිතුරු දෙන්න</button>
    <button data-a="copy-msg"><svg width="16" height="16"><use href="#i-copy"/></svg>පිටපත් කරන්න</button>
    ${m.role === 'ai'
      ? `<button data-a="speak"><svg width="16" height="16"><use href="#i-speaker"/></svg>කියවන්න</button>
         <button data-a="regenerate"><svg width="16" height="16"><use href="#i-refresh"/></svg>නැවත ජනනය</button>
         <button data-a="save-art"><svg width="16" height="16"><use href="#i-download"/></svg>රූප ගැලරියට</button>`
      : `<button data-a="edit-msg"><svg width="16" height="16"><use href="#i-edit"/></svg>සංස්කරණය</button>
         <button data-a="resend"><svg width="16" height="16"><use href="#i-send"/></svg>නැවත යවන්න</button>`}
    <button data-a="pin-msg"><svg width="16" height="16"><use href="#i-pin"/></svg>${m.pinned ? 'පින් ඉවත් කරන්න' : 'පින් කරන්න'}</button>
    <button class="danger" data-a="delete-msg"><svg width="16" height="16"><use href="#i-trash"/></svg>මකන්න</button>`;
  root.appendChild(menu);
  menu.addEventListener('click', (e) => {
    const react = e.target.closest('[data-e]');
    const btn = e.target.closest('[data-a]');
    if (react) { handleMessageAction('react', msgEl, { emoji: react.dataset.e }); closeCtxMenu(); return; }
    if (!btn) return;
    const a = btn.dataset.a;
    closeCtxMenu();
    if (a === 'resend') {
      const input = $('#composerInput');
      input.value = m.text || '';
      autoGrow(input); input.focus();
      return;
    }
    if (a === 'save-art') {
      (m.artifacts || []).forEach(a2 => saveGalleryEntry(currentChat(), m, a2));
      toast('ගැලරියට සුරකින ලදී.', { type: 'ok' });
      return;
    }
    handleMessageAction(a, msgEl);
  });
  setTimeout(() => {
    document.addEventListener('pointerdown', outside, { once: true });
  }, 10);
  function outside(ev) { if (!menu.contains(ev.target)) closeCtxMenu(); }
}
function closeCtxMenu() { $('#ctxRoot').innerHTML = ''; }

/* ---------------- TTS ---------------- */
let TTS_UTTER = null;
function speakText(text) {
  if (!('speechSynthesis' in window)) { toast('මෙම බ්‍රව්සරයේ හඬ කියවීම නොමැත.', { type: 'error' }); return; }
  if (TTS_UTTER) { speechSynthesis.cancel(); TTS_UTTER = null; toast('නවතා ලදී.', { type: 'info', timeout: 1200 }); return; }
  const clean = stripInvisible(stripAdminBanner(text))
    .replace(/```[\s\S]*?```/g, ' කේත කොටසක්. ')
    .replace(/[#*_>`~]/g, '').replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .replace(/\s+/g, ' ').trim();
  if (!clean) return;
  const u = new SpeechSynthesisUtterance(clean.slice(0, 3500));
  const voices = speechSynthesis.getVoices();
  const si = voices.find(v => /si[-_]LK/i.test(v.lang)) || voices.find(v => /sinhala/i.test(v.name));
  if (si) { u.voice = si; u.lang = 'si-LK'; } else u.lang = SETTINGS.lang === 'si' ? 'si-LK' : 'en-US';
  u.rate = 0.95;
  u.onend = () => { TTS_UTTER = null; };
  u.onerror = () => { TTS_UTTER = null; };
  TTS_UTTER = u;
  speechSynthesis.speak(u);
  if (!si) toast('සිංහල හඬක් මෙම උපාංගයේ නැත — ළඟාම හඬ භාවිත වේ.', { type: 'info', timeout: 2600 });
}

/* ---------------- STT / recording ---------------- */
let REC = { active: false, recognition: null, stream: null, analyser: null, raf: null, startedAt: 0, timer: null, finalText: '' };

async function startRecording() {
  if (REC.active) return stopRecording();
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  REC.active = true;
  REC.finalText = '';
  REC.startedAt = Date.now();
  $('#recBar').classList.remove('hidden');
  $('#btnMic')?.classList.add('active');
  $('#btnSend').classList.add('rec');
  REC.timer = setInterval(() => {
    const s = Math.floor((Date.now() - REC.startedAt) / 1000);
    $('#recTime').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }, 250);

  // Waveform via mic (best-effort)
  try {
    REC.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const ctx = audioCtx || (audioCtx = new (window.AudioContext || window.webkitAudioContext)());
    if (ctx.state === 'suspended') await ctx.resume();
    const src = ctx.createMediaStreamSource(REC.stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    src.connect(analyser);
    REC.analyser = analyser;
    const data = new Uint8Array(analyser.frequencyBinCount);
    const bars = $('#wave');
    bars.innerHTML = Array.from({ length: 36 }, () => '<i></i>').join('');
    const draw = () => {
      if (!REC.active) return;
      analyser.getByteFrequencyData(data);
      const els = bars.querySelectorAll('i');
      for (let i = 0; i < els.length; i++) {
        const v = data[i % data.length] / 255;
        els[i].style.height = Math.max(2, v * 26) + 'px';
      }
      REC.raf = requestAnimationFrame(draw);
    };
    draw();
  } catch (e) {
    const bars = $('#wave');
    bars.innerHTML = Array.from({ length: 36 }, () => `<i style="height:${2 + Math.random() * 20}px"></i>`).join('');
  }

  if (SR) {
    try {
      const reg = new SR();
      reg.lang = SETTINGS.voiceLang || 'si-LK';
      reg.continuous = true;
      reg.interimResults = true;
      reg.maxAlternatives = 1;
      reg.onresult = (ev) => {
        let interim = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const r = ev.results[i];
          if (r.isFinal) REC.finalText += r[0].transcript + ' ';
          else interim += r[0].transcript;
        }
        const input = $('#composerInput');
        input.value = (REC.finalText + interim).trim();
        autoGrow(input);
      };
      reg.onerror = (e) => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          toast('මයික්‍රොෆෝනයට අවසර දෙන්න.', { type: 'error' });
          stopRecording(true);
        } else if (e.error === 'no-speech') {
          /* keep listening */
        } else {
          toast('හඬ හඳුනාගැනීමේ දෝෂයක්: ' + e.error, { type: 'error' });
        }
      };
      reg.onend = () => { if (REC.active && !REC.stopping) { try { reg.start(); } catch { } } };
      reg.start();
      REC.recognition = reg;
    } catch (e) {
      toast('හඬ හඳුනාගැනීම ආරම්භ කළ නොහැක.', { type: 'error' });
    }
  } else {
    toast('මෙම බ්‍රව්සරයේ හඬ හඳුනාගැනීම නොමැත — Chrome භාවිත කරන්න. (පටිගත කිරීම දිගටම සිදු වේ)', { type: 'info', timeout: 5000 });
  }
}

function stopRecording(cancel = false) {
  REC.stopping = true;
  REC.active = false;
  clearInterval(REC.timer);
  if (REC.raf) cancelAnimationFrame(REC.raf);
  try { REC.recognition && REC.recognition.stop(); } catch { }
  try { REC.stream && REC.stream.getTracks().forEach(t => t.stop()); } catch { }
  REC.recognition = null; REC.stream = null; REC.analyser = null;
  $('#recBar').classList.add('hidden');
  $('#btnMic')?.classList.remove('active');
  $('#btnSend').classList.remove('rec');
  if (cancel) { $('#composerInput').value = ''; REC.finalText = ''; }
  autoGrow($('#composerInput'));
  renderComposerState();
  setTimeout(() => { REC.stopping = false; }, 300);
}

/* ---------------- Slash commands ---------------- */
async function runSlashCommand(text) {
  const [cmd, ...rest] = text.split(/\s+/);
  const arg = rest.join(' ').trim();
  switch (cmd.toLowerCase()) {
    case '/image': {
      if (!arg) { toast('භාවිතය: /image <විස්තරය>', { type: 'info' }); return true; }
      await sendMessage(`ඉතා යථාර්ථවාදී, ඡායාරූපීය රූපයක් අඳින්න: ${arg}`);
      return true;
    }
    case '/canvas': {
      if (!arg) { toast('භාවිතය: /canvas <යෙදුම>', { type: 'info' }); return true; }
      await sendMessage(`සම්පූර්ණ, ධාවනය වන එක්-ගොනු HTML යෙදුමක් හදන්න (CSS+JS inline, CDN අවසර): ${arg}`);
      return true;
    }
    case '/model': {
      if (!arg) { toast('භාවිතය: /model <මොඩලය>', { type: 'info' }); return true; }
      setModelForChat(arg.trim());
      toast('මොඩලය: ' + arg.trim(), { type: 'ok' });
      return true;
    }
    case '/clear': {
      const chat = currentChat();
      if (!chat) return true;
      const ok = await confirmDialog({ title: 'චැට් හිස් කරන්න?', message: 'මෙම චැට් එකේ සියලු පණිවිඩ ඉවත් වේ.', danger: true, confirmLabel: 'හිස් කරන්න' });
      if (ok) { chat.messages = []; saveChat(chat); renderMessages(); renderChatList(); toast('හිස් කරන ලදී.', { type: 'ok' }); }
      return true;
    }
    case '/export': {
      exportChatFile(currentChat(), 'txt');
      return true;
    }
    case '/gallery': {
      openGallery();
      return true;
    }
    case '/enhance': {
      const chat = currentChat();
      const lastArt = [...(chat?.messages || [])].reverse().flatMap(m => m.artifacts || [])[0];
      if (!lastArt) { toast('පළමුව රූපයක් අඳින්න.', { type: 'info' }); return true; }
      const card = document.querySelector(`.artifact[data-art="${lastArt.id}"]`);
      if (card) enhanceArtifact(card, lastArt, findArtifactOwner(lastArt.id));
      return true;
    }
    default:
      if (cmd === '/help' || cmd === '/?') {
        showSlashHelp();
        return true;
      }
      return false;
  }
}

function showSlashHelp() {
  openModal({
    title: 'ස්ලැෂ් විධාන',
    body: `<div style="display:flex;flex-direction:column;gap:10px">
      ${SLASH_COMMANDS.map(s => `<div class="row" style="align-items:flex-start;gap:10px">
        <code style="background:var(--panel-2);padding:2px 7px;border-radius:6px;font-size:.78rem">${escapeHtml(s.cmd)}</code>
        <div style="flex:1;font-size:.8rem">${escapeHtml(s.desc)}
          <div class="muted" style="font-size:.72rem">උදා: ${escapeHtml(s.example)}</div></div>
      </div>`).join('')}
    </div>`
  });
}

function setModelForChat(id) {
  const chat = currentChat();
  if (chat) { chat.model = id; saveChat(chat); }
  SETTINGS.model = id; SETTINGS.customModel = ''; saveSettings();
  applySettingsToDom();
  updateChatHeader();
  renderChatList();
}
