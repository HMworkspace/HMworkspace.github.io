/* ============================================================
   13 — WIRING + PALETTE + SHORTCUTS + BOOT
   ============================================================ */

function renderAll() {
  renderChatList();
  renderMessages({ preserveScroll: true });
  renderGallery();
  updateChatHeader();
}

/* ---------------- Composer wiring ---------------- */
function wireComposer() {
  const input = $('#composerInput');
  const send = $('#btnSend');

  input.addEventListener('input', () => {
    autoGrow(input);
    renderComposerState();
    const chat = currentChat();
    if (chat) {
      chat.draft = input.value;
      saveDraft(chat.id, input.value);
    }
  });

  input.addEventListener('keydown', (e) => {
    const enterSends = SETTINGS.enterToSend;
    if (e.key === 'Enter' && !e.shiftKey && ((enterSends && !e.ctrlKey && !e.metaKey) || e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      sendMessage();
    }
    if (e.key === 'Escape' && STATE.replyTo) { STATE.replyTo = null; renderComposerState(); }
    if (e.key === 'ArrowUp' && !input.value.trim() && currentChat() && currentChat().messages.length) {
      const lastUser = [...currentChat().messages].reverse().find(m => m.role === 'user');
      if (lastUser) { input.value = lastUser.text; autoGrow(input); }
    }
  });

  send.addEventListener('click', () => {
    if (STATE.streaming) { stopStreaming(); return; }
    if (input.value.trim()) { sendMessage(); return; }
    if (STATE.attachments.length) { sendMessage(); return; }
    startRecording();
  });

  $('#btnMic').addEventListener('click', () => startRecording());
  $('#btnAttach').addEventListener('click', () => $('#fileInput').click());
  $('#fileInput').addEventListener('change', async (e) => {
    await handleFiles(e.target.files);
    e.target.value = '';
  });
  $('#btnRecStop').addEventListener('click', () => {
    stopRecording();
    const v = $('#composerInput').value.trim();
    if (v) sendMessage();
  });
  $('#btnRecCancel').addEventListener('click', () => stopRecording(true));

  $('#btnEmoji').addEventListener('click', (e) => {
    e.stopPropagation();
    const pop = $('#emojiPop');
    if (!pop.classList.contains('hidden')) { pop.classList.add('hidden'); return; }
    const set = ['😀', '😂', '🥰', '😍', '🤔', '😮', '😢', '🙏', '👍', '❤️', '🔥', '✨', '🎉', '💯', '🙌', '👏', '😎', '🤝', '🥲', '😴', '🌸', '🌙', '⭐', '🌟', '🎨', '🖼️', '📷', '💡', '📌', '✅', '⚠️', '🚀', '🌊', '🏔️', '🌅', '🍜', '☕', '🎵', '📝', '🗂️'];
    pop.innerHTML = set.map(s => `<button data-emo="${s}" aria-label="${s}">${s}</button>`).join('');
    pop.classList.remove('hidden');
    pop.onclick = (ev) => {
      const b = ev.target.closest('[data-emo]');
      if (!b) return;
      insertAtCursor(input, b.dataset.emo);
      pop.classList.add('hidden');
    };
  });

  document.addEventListener('click', (e) => {
    const pop = $('#emojiPop');
    if (pop && !pop.classList.contains('hidden') && !e.target.closest('#emojiPop') && !e.target.closest('#btnEmoji')) {
      pop.classList.add('hidden');
    }
  });
}

const saveDraft = debounce((chatId, text) => {
  const chat = getChat(chatId);
  if (chat) { chat.draft = text; saveChat(chat); }
}, 500);

function insertAtCursor(input, text) {
  const start = input.selectionStart || 0;
  const end = input.selectionEnd || 0;
  const val = input.value;
  input.value = val.slice(0, start) + text + val.slice(end);
  input.selectionStart = input.selectionEnd = start + text.length;
  input.focus();
  autoGrow(input);
  renderComposerState();
}

function stopStreaming() {
  if (!STATE.streaming) return;
  STATE.streaming.abort.abort();
  toast('නවතා ලදී.', { type: 'info', timeout: 1600 });
}

/* ---------------- Sidebar / nav wiring ---------------- */
function wireSidebar() {
  $('#btnNewChat').addEventListener('click', () => {
    const chat = createChat({ title: 'නව චැට්' });
    STATE.filter = 'all';
    STATE.search = '';
    $('#searchInput').value = '';
    openChat(chat.id, { focusComposer: true });
    toast('නව චැට් එකක් සාදන ලදී.', { type: 'ok', timeout: 1600 });
  });

  const search = $('#searchInput');
  search.addEventListener('input', debounce(() => {
    STATE.search = search.value;
    $('#btnClearSearch').classList.toggle('hidden', !search.value);
    renderChatList();
  }, 140));
  $('#btnClearSearch').addEventListener('click', () => {
    search.value = ''; STATE.search = ''; $('#btnClearSearch').classList.add('hidden'); renderChatList();
  });

  $('#filterChips').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-filter]');
    if (!chip) return;
    STATE.filter = chip.dataset.filter;
    $$('#filterChips .chip').forEach(c => { c.classList.toggle('on', c === chip); c.setAttribute('aria-selected', String(c === chip)); });
    renderChatList();
  });

  $('#chatList').addEventListener('click', (e) => {
    const item = e.target.closest('[data-chat]');
    if (item) openChat(item.dataset.chat);
  });
  $('#chatList').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const item = e.target.closest('[data-chat]');
      if (item) openChat(item.dataset.chat);
    }
  });
  let lpTimer = null;
  $('#chatList').addEventListener('pointerdown', (e) => {
    const item = e.target.closest('[data-chat]');
    if (!item) return;
    lpTimer = setTimeout(() => openChatMenu(item.dataset.chat, e.clientX, e.clientY), 520);
  });
  ['pointerup', 'pointercancel', 'pointermove'].forEach(ev => $('#chatList').addEventListener(ev, () => clearTimeout(lpTimer)));
  $('#chatList').addEventListener('contextmenu', (e) => {
    const item = e.target.closest('[data-chat]');
    if (!item) return;
    e.preventDefault();
    openChatMenu(item.dataset.chat, e.clientX, e.clientY);
  });

  $('#btnSidebarMenu').addEventListener('click', () => openSidebarMenu());
  $('#btnChatMenu').addEventListener('click', () => openChatSettingsMenu());
  $('#btnChatSearch').addEventListener('click', () => openInChatSearch());
  $('#modelChip').addEventListener('click', () => openModelPicker());
  $('#btnBack').addEventListener('click', () => document.getElementById('app').classList.remove('chat-open'));

  $('#navChats').addEventListener('click', () => {
    closeGallery();
    document.getElementById('app').classList.add('chat-open');
    setRail('navChats');
  });
  $('#navGallery').addEventListener('click', () => { openGallery(); setRail('navGallery'); });
  $('#navStudio').addEventListener('click', () => {
    const chat = currentChat();
    const art = [...(chat?.messages || [])].reverse().flatMap(m => m.artifacts || []).find(a => a.lang === 'html');
    const lastCode = CODE_STORE.size ? Array.from(CODE_STORE.values()).pop() : null;
    if (art) { const v = currentVersion(art); openStudio({ code: v.code, lang: art.lang, title: art.title, artId: art.id }); }
    else if (lastCode) openStudio({ code: lastCode.code, lang: lastCode.lang, title: 'කැන්වස්' });
    else openStudio({ code: '<!doctype html>\n<html><body style="font-family:system-ui;display:grid;place-items:center;height:100vh;margin:0;background:#0b141a;color:#e9edef">\n<h1>ආයුබෝවන් 👋</h1>\n<p>මෙහි ඔබේ කේතය ලියන්න හෝ AI සමඟ වෙනස් කරන්න.</p>\n</body></html>', lang: 'html', title: 'නව කැන්වස්' });
    setRail('navStudio');
  });
  $('#navTemplates').addEventListener('click', () => { openTemplateLibrary(); setRail('navTemplates'); });
  $('#navSettings').addEventListener('click', () => openSettings());
  $('#navAvatar').addEventListener('click', () => openSidebarMenu());

  const galleryView = $('#galleryView');
  $('#galBack').addEventListener('click', () => { closeGallery(); setRail('navChats'); });
  $('#galDownloadAll').addEventListener('click', downloadAllGallery);
  $('#galClear').addEventListener('click', async () => {
    if (!STATE.gallery.length) return;
    const ok = await confirmDialog({ title: 'ගැලරිය හිස් කරන්න?', message: 'සියලු රූප මකා දැමේ.', danger: true, confirmLabel: 'මකන්න' });
    if (!ok) return;
    STATE.gallery = [];
    await dbClear('gallery');
    renderGallery();
    toast('ගැලරිය හිස් කරන ලදී.', { type: 'ok' });
  });
  galleryView.addEventListener('click', (e) => {
    const del = e.target.closest('[data-gal-del]');
    if (del) { e.stopPropagation(); deleteGalleryItem(del.dataset.galDel); return; }
    const card = e.target.closest('[data-gal]');
    if (card) openGalleryLightbox(card.dataset.gal);
    const f = e.target.closest('[data-galfilter]');
    if (f) { STATE.galleryFilter = f.dataset.galfilter; renderGallery(); }
  });
  $('#galleryView').addEventListener('click', (e) => {
    const f = e.target.closest('[data-galfilter]');
    if (f) { STATE.galleryFilter = f.dataset.galfilter; renderGallery(); }
  });

  $('#wallpaperInput').addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const dataUrl = await shrinkImage(f, 1600, 0.8);
      SETTINGS.wallpaper = dataUrl;
      applySettingsToDom(); saveSettings();
      toast('බිතුපත යොදන ලදී.', { type: 'ok' });
    } catch { toast('බිතුපත කියවීම අසාර්ථක.', { type: 'error' }); }
  });
  $('#importInput').addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (f) importBackup(f);
  });

  const scroller = $('#messages');
  scroller.addEventListener('scroll', () => updateScrollFab(), { passive: true });
  $('#scrollFab').addEventListener('click', () => { scrollToBottom(); const c = currentChat(); if (c) { c.unread = 0; saveChat(c); updateScrollFab(); updateTitleCount(); } });
}

function setRail(id) {
  $$('.nav-rail .rail-btn').forEach(b => b.setAttribute('aria-selected', String(b.id === id)));
}

/* ---------------- Chat list context menu ---------------- */
function openChatMenu(chatId, x, y) {
  closeCtxMenu();
  const chat = getChat(chatId);
  if (!chat) return;
  const menu = document.createElement('div');
  menu.className = 'ctx-menu';
  menu.style.left = Math.min(x, window.innerWidth - 220) + 'px';
  menu.style.top = Math.min(y, window.innerHeight - 330) + 'px';
  menu.innerHTML = `
    <button data-a="pin"><svg width="16" height="16"><use href="#i-pin"/></svg>${chat.pinned ? 'පින් ඉවත් කරන්න' : 'පින් කරන්න'}</button>
    <button data-a="rename"><svg width="16" height="16"><use href="#i-edit"/></svg>නම වෙනස් කරන්න</button>
    <button data-a="folder"><svg width="16" height="16"><use href="#i-folder"/></svg>ෆෝල්ඩරයකට දමන්න</button>
    <button data-a="archive"><svg width="16" height="16"><use href="#i-archive"/></svg>${chat.archived ? 'සංරක්ෂණයෙන් ඉවත්' : 'සංරක්ෂණය'}</button>
    <button data-a="unread"><svg width="16" height="16"><use href="#i-check"/></svg>නොකියවූ ලෙස සලකන්න</button>
    ${chat.deleted
      ? `<button data-a="restore"><svg width="16" height="16"><use href="#i-refresh"/></svg>ප්‍රතිස්ථාපනය</button>`
      : `<button class="danger" data-a="delete"><svg width="16" height="16"><use href="#i-trash"/></svg>කසළට දමන්න</button>`}
    <button class="danger" data-a="purge"><svg width="16" height="16"><use href="#i-close"/></svg>ස්ථිරව මකන්න</button>`;
  $('#ctxRoot').appendChild(menu);
  menu.onclick = async (e) => {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    const a = b.dataset.a;
    closeCtxMenu();
    if (a === 'pin') { chat.pinned = !chat.pinned; saveChat(chat); renderChatList(); }
    if (a === 'rename') {
      const v = await promptDialog({ title: 'නම වෙනස් කරන්න', label: 'චැට් නම', value: chat.title, confirmLabel: 'සුරකින්න' });
      if (v) { chat.title = v.trim().slice(0, 80); saveChat(chat); renderChatList(); updateChatHeader(); }
    }
    if (a === 'folder') {
      const folders = Array.from(new Set(STATE.chats.map(c => c.folder).filter(Boolean)));
      const v = await promptDialog({ title: 'ෆෝල්ඩරය', label: `ෆෝල්ඩර නම (දැනට: ${folders.join(', ') || 'නැත'}) — හිස් කළොත් ඉවත් වේ`, value: chat.folder, confirmLabel: 'යොදන්න' });
      if (v != null) { chat.folder = v.trim().slice(0, 24); saveChat(chat); renderChatList(); }
    }
    if (a === 'archive') { chat.archived = !chat.archived; saveChat(chat); renderChatList(); toast(chat.archived ? 'සංරක්ෂණය විය.' : 'ආපසු ගන්නා ලදී.', { type: 'ok', timeout: 1500 }); }
    if (a === 'unread') { chat.unread = 1; saveChat(chat); renderChatList(); updateTitleCount(); }
    if (a === 'delete') {
      chat.deleted = true; chat.deletedAt = Date.now(); saveChat(chat);
      if (STATE.currentChatId === chat.id) { const next = STATE.chats.find(c => !c.deleted); STATE.currentChatId = next ? next.id : null; renderMessages(); }
      renderChatList(); updateTitleCount();
      toast('කසළට දමන ලදී.', { type: 'ok', action: { label: 'ප්‍රතිස්ථාපනය', fn: () => { chat.deleted = false; saveChat(chat); renderChatList(); } } });
    }
    if (a === 'restore') { chat.deleted = false; saveChat(chat); renderChatList(); toast('ප්‍රතිස්ථාපනය විය.', { type: 'ok' }); }
    if (a === 'purge') {
      const ok = await confirmDialog({ title: 'ස්ථිරව මකන්න?', message: 'මෙම චැට් සහ එහි සියලු රූප ස්ථිරව මකා දැමේ.', danger: true, confirmLabel: 'මකන්න' });
      if (!ok) return;
      STATE.chats = STATE.chats.filter(c => c.id !== chat.id);
      await dbDel('chats', chat.id);
      if (STATE.currentChatId === chat.id) { const next = STATE.chats.find(c => !c.deleted); STATE.currentChatId = next ? next.id : null; renderMessages(); }
      renderChatList();
    }
  };
  setTimeout(() => document.addEventListener('pointerdown', outside, { once: true }), 10);
  function outside(ev) { if (!menu.contains(ev.target)) closeCtxMenu(); }
}

function openSidebarMenu() {
  const m = openModal({
    title: 'මෙනුව',
    body: `<div style="display:flex;flex-direction:column;gap:6px">
      <button class="btn block" data-a="new"><svg width="16" height="16"><use href="#i-plus"/></svg> නව චැට්</button>
      <button class="btn block" data-a="templates"><svg width="16" height="16"><use href="#i-sparkle"/></svg> ප්‍රොම්ප්ට් අච්චු</button>
      <button class="btn block" data-a="gallery"><svg width="16" height="16"><use href="#i-image"/></svg> ගැලරිය</button>
      <button class="btn block" data-a="settings"><svg width="16" height="16"><use href="#i-settings"/></svg> සැකසුම්</button>
      <button class="btn block" data-a="backup"><svg width="16" height="16"><use href="#i-download"/></svg> සම්පූර්ණ උපස්ථය</button>
      <button class="btn block" data-a="install"><svg width="16" height="16"><use href="#i-upload"/></svg> යෙදුම ස්ථාපනය (PWA)</button>
      <button class="btn block" data-a="about"><svg width="16" height="16"><use href="#i-info"/></svg> ගැන</button>
    </div>`,
    onMount(body, close, overlay) {
      body.onclick = (e) => {
        const b = e.target.closest('[data-a]');
        if (!b) return;
        close();
        const a = b.dataset.a;
        if (a === 'new') $('#btnNewChat').click();
        if (a === 'templates') openTemplateLibrary();
        if (a === 'gallery') { openGallery(); setRail('navGallery'); }
        if (a === 'settings') openSettings();
        if (a === 'backup') exportBackup();
        if (a === 'install') installPwa();
        if (a === 'about') openAbout();
      };
    }
  });
}

function openChatSettingsMenu() {
  const chat = currentChat();
  if (!chat) return;
  const m = openModal({
    title: 'චැට් සැකසුම්',
    body: `<div style="display:flex;flex-direction:column;gap:6px">
      <button class="btn block" data-a="rename"><svg width="16" height="16"><use href="#i-edit"/></svg> නම වෙනස් කරන්න</button>
      <button class="btn block" data-a="model"><svg width="16" height="16"><use href="#i-sparkle"/></svg> මොඩලය තෝරන්න</button>
      <button class="btn block" data-a="search"><svg width="16" height="16"><use href="#i-search"/></svg> මෙම චැට් එකේ සොයන්න</button>
      <button class="btn block" data-a="txt"><svg width="16" height="16"><use href="#i-download"/></svg> .txt ලෙස බාගන්න</button>
      <button class="btn block" data-a="json"><svg width="16" height="16"><use href="#i-download"/></svg> .json ලෙස බාගන්න</button>
      <button class="btn block" data-a="clear"><svg width="16" height="16"><use href="#i-refresh"/></svg> පණිවිඩ හිස් කරන්න</button>
      <button class="btn block danger" data-a="del"><svg width="16" height="16"><use href="#i-trash"/></svg> චැට් එක මකන්න</button>
    </div>`,
    onMount(body, close, overlay) {
      body.onclick = async (e) => {
        const b = e.target.closest('[data-a]');
        if (!b) return;
        const a = b.dataset.a;
        if (a === 'rename') {
          close();
          const v = await promptDialog({ title: 'නම වෙනස් කරන්න', label: 'චැට් නම', value: chat.title });
          if (v) { chat.title = v.trim(); saveChat(chat); renderChatList(); updateChatHeader(); }
          return;
        }
        close();
        if (a === 'model') openModelPicker();
        if (a === 'search') openInChatSearch();
        if (a === 'txt') exportChatFile(chat, 'txt');
        if (a === 'json') exportChatFile(chat, 'json');
        if (a === 'clear') {
          const ok = await confirmDialog({ title: 'හිස් කරන්න?', message: 'සියලු පණිවිඩ ඉවත් වේ.', danger: true, confirmLabel: 'හිස් කරන්න' });
          if (ok) { chat.messages = []; saveChat(chat); renderMessages(); renderChatList(); }
        }
        if (a === 'del') {
          const ok = await confirmDialog({ title: 'මකන්න?', message: 'චැට් එක කසළට යවනු ලැබේ.', danger: true, confirmLabel: 'මකන්න' });
          if (ok) { chat.deleted = true; saveChat(chat); renderChatList(); const next = STATE.chats.find(c => !c.deleted); STATE.currentChatId = next ? next.id : null; renderMessages(); if (isMobile()) document.getElementById('app').classList.remove('chat-open'); }
        }
      };
    }
  });
}

function openInChatSearch() {
  const chat = currentChat();
  if (!chat) return;
  openModal({
    title: 'සොයන්න',
    body: `<div class="search-box" style="margin-bottom:10px"><svg width="16" height="16" style="color:var(--muted)"><use href="#i-search"/></svg>
      <input id="icsInput" placeholder="පණිවිඩ තුළ සොයන්න..." aria-label="සොයන්න" autocomplete="off"></div>
      <div id="icsResults" style="max-height:52vh;overflow:auto"></div>`,
    onMount(body, close, overlay) {
      const inp = $('#icsInput');
      const out = $('#icsResults');
      const run = () => {
        const q = inp.value.trim().toLowerCase();
        if (!q) { out.innerHTML = '<div class="muted" style="font-size:.8rem;padding:8px">ටයිප් කරන්න...</div>'; return; }
        const hits = chat.messages.filter(m => (m.text || '').toLowerCase().includes(q));
        if (!hits.length) { out.innerHTML = '<div class="muted" style="font-size:.8rem;padding:8px">ගැළපෙන පණිවිඩ නැත.</div>'; return; }
        const re = new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig');
        out.innerHTML = hits.map(m => {
          const t = (m.text || '').replace(/\s+/g, ' ');
          const i = t.toLowerCase().indexOf(q);
          const snippet = t.slice(Math.max(0, i - 40), i + q.length + 60);
          return `<button class="palette-item" data-jump="${m.id}" style="width:100%;text-align:left;display:block;padding:9px 10px;border-bottom:1px solid var(--line)">
            <div style="font-size:.68rem;color:var(--accent);font-weight:700">${m.role === 'user' ? 'මම' : 'සිංහල AI'} · ${fmtTime(m.createdAt)}</div>
            <div style="font-size:.8rem">${escapeHtml(snippet).replace(re, '<mark style="background:var(--accent);color:var(--accent-ink)">$1</mark>')}</div>
          </button>`;
        }).join('');
        out.onclick = (e) => {
          const b = e.target.closest('[data-jump]');
          if (!b) return;
          close();
          const el = document.querySelector(`.msg[data-msg="${b.dataset.jump}"]`);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.style.background = 'color-mix(in srgb, var(--accent) 20%, transparent)';
            setTimeout(() => el.style.background = '', 1600);
          }
        };
      };
      inp.addEventListener('input', debounce(run, 120));
      setTimeout(() => inp.focus(), 60);
      run();
    }
  });
}

/* ---------------- Message area events ---------------- */
function wireMessages() {
  const scroller = $('#messages');

  scroller.addEventListener('click', async (e) => {
    const msgEl = e.target.closest('.msg');

    // Artifact actions
    const artBtn = e.target.closest('[data-act^="art-"]');
    if (artBtn) {
      const card = artBtn.closest('.artifact');
      if (card) { await handleArtifactAction(artBtn.dataset.act, card); return; }
    }
    const verBtn = e.target.closest('[data-art-ver]');
    if (verBtn) {
      const card = verBtn.closest('.artifact');
      const art = findArtifact(card.dataset.art);
      if (art) {
        art.activeVersion = Number(verBtn.dataset.artVer);
        card.querySelector('[data-stage]').dataset.compare = '0';
        card.querySelector('[data-stage]').innerHTML = `<div class="artifact-loading" data-loading><div class="spinner"></div><div data-loadtext>අනුවාදය මාරු කරමින්...</div><div class="progress-line" data-progress></div></div>`;
        $$('[data-art-ver]', card).forEach(b => b.setAttribute('aria-selected', String(Number(b.dataset.artVer) === art.activeVersion)));
        await renderArtifactInto(card, art, art.activeVersion);
        const owner = findArtifactOwner(art.id);
        if (owner) saveChat(owner.chat);
      }
      return;
    }
    const img = e.target.closest('[data-img]');
    if (img) {
      const card = img.closest('.artifact');
      const art = findArtifact(card.dataset.art);
      if (art) openLightboxFromArtifact(art);
      return;
    }

    // Code card actions
    const codeBtn = e.target.closest('[data-act^="copy-code"],[data-act^="download-code"],[data-act^="open-canvas"],[data-act^="toggle-code"]');
    if (codeBtn) {
      const card = codeBtn.closest('.code-card');
      const msgId = msgEl ? msgEl.dataset.msg : '';
      const store = CODE_STORE.get(msgId + ':' + card.dataset.codeIdx) || { code: '', lang: card.dataset.lang };
      const act = codeBtn.dataset.act;
      if (act === 'copy-code') { await copyText(store.code); toast('කේතය පිටපත් විය.', { type: 'ok', timeout: 1500 }); }
      if (act === 'download-code') {
        const ext = ({ html: 'html', svg: 'svg', canvas: 'html', webgl: 'html', javascript: 'js', js: 'js', css: 'css', json: 'json' })[store.lang] || 'txt';
        downloadBlob(new Blob([store.code], { type: 'text/plain;charset=utf-8' }), `${slug('code-' + (store.lang || 'txt'))}.${ext}`);
      }
      if (act === 'open-canvas') openStudio({ code: store.code, lang: store.lang || 'html', title: 'කැන්වස්' });
      if (act === 'toggle-code') {
        card.classList.toggle('collapsed');
        card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      return;
    }

    if (!msgEl) return;
    const actionBtn = e.target.closest('[data-act]');
    if (actionBtn && actionBtn.dataset.act && !actionBtn.dataset.act.startsWith('art-')) {
      const a = actionBtn.dataset.act;
      if (a === 'more') {
        const r = actionBtn.getBoundingClientRect();
        const m = msgEl.__msg || null;
        const chat = currentChat();
        const msg = chat.messages.find(x => x.id === msgEl.dataset.msg);
        if (msg) openMessageMenu(msg, r.left - 170, r.bottom + 6, msgEl);
        return;
      }
      await handleMessageAction(a, msgEl, { emoji: actionBtn.dataset.emoji, target: actionBtn.dataset.target, src: actionBtn.dataset.src });
    }
  });

  // long-press / context menu on messages
  let pressTimer = null;
  scroller.addEventListener('pointerdown', (e) => {
    const msgEl = e.target.closest('.msg');
    if (!msgEl || e.target.closest('button, a, select, input, .code-card, .artifact')) return;
    pressTimer = setTimeout(() => {
      const chat = currentChat();
      const msg = chat && chat.messages.find(x => x.id === msgEl.dataset.msg);
      if (msg) openMessageMenu(msg, e.clientX, e.clientY, msgEl);
    }, 500);
  });
  ['pointerup', 'pointercancel', 'pointermove', 'pointerleave'].forEach(ev =>
    scroller.addEventListener(ev, () => clearTimeout(pressTimer), { passive: true }));
  scroller.addEventListener('contextmenu', (e) => {
    const msgEl = e.target.closest('.msg');
    if (!msgEl) return;
    e.preventDefault();
    const chat = currentChat();
    const msg = chat && chat.messages.find(x => x.id === msgEl.dataset.msg);
    if (msg) openMessageMenu(msg, e.clientX, e.clientY, msgEl);
  });

  // swipe-to-reply on touch
  let swipeStart = null;
  scroller.addEventListener('touchstart', (e) => {
    const msgEl = e.target.closest('.msg');
    if (!msgEl) return;
    swipeStart = { x: e.touches[0].clientX, y: e.touches[0].clientY, el: msgEl };
  }, { passive: true });
  scroller.addEventListener('touchmove', (e) => {
    if (!swipeStart) return;
    const dx = e.touches[0].clientX - swipeStart.x;
    const dy = e.touches[0].clientY - swipeStart.y;
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.6) {
      swipeStart.el.style.transform = `translateX(${clamp(dx, -80, 80)}px)`;
    }
  }, { passive: true });
  scroller.addEventListener('touchend', () => {
    if (!swipeStart) return;
    const el = swipeStart.el;
    const m = /translateX\((-?\d+(?:\.\d+)?)px\)/.exec(el.style.transform || '');
    const dx = m ? Number(m[1]) : 0;
    el.style.transform = '';
    if (Math.abs(dx) > 54) {
      const chat = currentChat();
      const msg = chat && chat.messages.find(x => x.id === el.dataset.msg);
      if (msg) openReplyFor(msg);
    }
    swipeStart = null;
  }, { passive: true });
}

/* ---------------- Template library ---------------- */
function openTemplateLibrary() {
  openModal({
    title: 'ප්‍රොම්ප්ට් අච්චු එකතුව',
    wide: true,
    body: `<p class="muted" style="margin:0 0 12px;font-size:.82rem">එකක් තෝරන්න — එවිට චැට් එකට යවනු ලැබේ (ඔබට යැවීමට පෙර සංස්කරණය කළ හැක).</p>
      <div class="tpl-grid">
        ${PROMPT_TEMPLATES.map(t => `<button class="tpl-card" data-tpl="${t.id}">
          <div style="font-size:1.3rem;line-height:1">${t.icon}</div>
          <b>${escapeHtml(t.title)}</b>
          <span>${escapeHtml(t.sub)}</span>
          <span style="font-size:.66rem;color:var(--accent);font-weight:700">${escapeHtml(t.tier)}</span>
        </button>`).join('')}
      </div>
      <div style="margin-top:16px;border-top:1px solid var(--line);padding-top:12px">
        <label class="muted" style="font-size:.78rem">ඔබේම ප්‍රොම්ප්ට්</label>
        <div class="row" style="gap:8px;margin-top:6px">
          <input class="input grow" id="tplCustom" placeholder="උදා: නිල් පැහැති ගිනි කඳු මුදුනක් අඳින්න">
          <button class="btn primary sm" id="tplSend">යවන්න</button>
        </div>
      </div>`,
    onMount(body, close, overlay) {
      body.onclick = (e) => {
        const c = e.target.closest('[data-tpl]');
        if (!c) return;
        const tpl = PROMPT_TEMPLATES.find(t => t.id === c.dataset.tpl);
        close();
        const input = $('#composerInput');
        input.value = tpl.prompt;
        autoGrow(input);
        if (isMobile()) document.getElementById('app').classList.add('chat-open');
        input.focus();
      };
      $('#tplSend').onclick = () => {
        const v = $('#tplCustom').value.trim();
        if (!v) return;
        close();
        $('#composerInput').value = v;
        sendMessage();
      };
    }
  });
}

/* ---------------- Command palette ---------------- */
let PALETTE = { items: [], index: 0, open: false };

function paletteCommands() {
  const cmds = [
    { id: 'new', label: 'නව චැට්', hint: 'Ctrl+Shift+O', icon: 'i-plus', run: () => $('#btnNewChat').click() },
    { id: 'gallery', label: 'ගැලරිය විවෘත කරන්න', icon: 'i-image', run: () => { openGallery(); setRail('navGallery'); } },
    { id: 'settings', label: 'සැකසුම්', icon: 'i-settings', run: () => openSettings() },
    { id: 'templates', label: 'ප්‍රොම්ප්ට් අච්චු', icon: 'i-sparkle', run: () => openTemplateLibrary() },
    { id: 'model', label: 'මොඩලය මාරු කරන්න', icon: 'i-sparkle', run: () => openModelPicker() },
    { id: 'studio', label: 'කැන්වස් ස්ටුඩියෝ', icon: 'i-canvas', run: () => $('#navStudio').click() },
    { id: 'theme', label: 'තේමාව මාරු කරන්න (dark/light/oled)', icon: 'i-moon', run: () => { const order = ['dark', 'light', 'oled']; SETTINGS.theme = order[(order.indexOf(SETTINGS.theme) + 1) % 3]; applySettingsToDom(); saveSettings(); toast('තේමාව: ' + SETTINGS.theme, { type: 'ok' }); } },
    { id: 'export', label: 'චැට් .txt ලෙස බාගන්න', icon: 'i-download', run: () => exportChatFile(currentChat(), 'txt') },
    { id: 'backup', label: 'සම්පූර්ණ උපස්ථය (JSON)', icon: 'i-upload', run: () => exportBackup() },
    { id: 'image', label: '/image — රූපයක් අඳින්න', icon: 'i-wand', run: () => { const i = $('#composerInput'); i.value = '/image '; i.focus(); } },
    { id: 'clear', label: 'චැට් හිස් කරන්න', icon: 'i-trash', run: () => runSlashCommand('/clear') },
    { id: 'install', label: 'යෙදුම ස්ථාපනය (PWA)', icon: 'i-download', run: () => installPwa() }
  ];
  const chatItems = STATE.chats.filter(c => !c.deleted).slice(0, 8).map(c => ({
    id: 'chat:' + c.id, label: c.title, hint: 'චැට්', icon: 'i-chat', run: () => openChat(c.id)
  }));
  return [...cmds, ...chatItems];
}

function openPalette() {
  const pal = $('#palette');
  pal.classList.add('show');
  PALETTE.open = true;
  const input = $('#paletteInput');
  input.value = '';
  input.focus();
  PALETTE.items = paletteCommands();
  PALETTE.index = 0;
  renderPalette('');
}

function renderPalette(q) {
  const list = $('#paletteList');
  const items = PALETTE.items.filter(i => !q || i.label.toLowerCase().includes(q.toLowerCase()));
  PALETTE.filtered = items;
  PALETTE.index = clamp(PALETTE.index, 0, Math.max(0, items.length - 1));
  list.innerHTML = items.length ? items.map((i, n) => `
    <div class="palette-item" role="option" aria-selected="${n === PALETTE.index}" data-pi="${n}">
      <span class="ic"><svg width="16" height="16"><use href="#${i.icon || 'i-command'}"/></svg></span>
      <span>${escapeHtml(i.label)}</span>
      ${i.hint ? `<span class="k">${escapeHtml(i.hint)}</span>` : ''}
    </div>`).join('') : '<div class="palette-item muted">ගැළපෙන දෙයක් නැත</div>';
}

function wirePalette() {
  const pal = $('#palette');
  const input = $('#paletteInput');
  input.addEventListener('input', () => { PALETTE.index = 0; renderPalette(input.value); });
  input.addEventListener('keydown', (e) => {
    const items = PALETTE.filtered || [];
    if (e.key === 'ArrowDown') { e.preventDefault(); PALETTE.index = Math.min(items.length - 1, PALETTE.index + 1); renderPalette(input.value); }
    if (e.key === 'ArrowUp') { e.preventDefault(); PALETTE.index = Math.max(0, PALETTE.index - 1); renderPalette(input.value); }
    if (e.key === 'Enter') { e.preventDefault(); const it = items[PALETTE.index]; if (it) { closePalette(); it.run(); } }
    if (e.key === 'Escape') closePalette();
  });
  $('#paletteList').addEventListener('click', (e) => {
    const it = e.target.closest('[data-pi]');
    if (!it) return;
    const cmd = (PALETTE.filtered || [])[Number(it.dataset.pi)];
    if (cmd) { closePalette(); cmd.run(); }
  });
  pal.addEventListener('mousedown', (e) => { if (e.target === pal) closePalette(); });
}
function closePalette() { $('#palette').classList.remove('show'); PALETTE.open = false; }

function wireShortcuts() {
  document.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); PALETTE.open ? closePalette() : openPalette(); return; }
    if (mod && e.shiftKey && e.key.toLowerCase() === 'o') { e.preventDefault(); $('#btnNewChat').click(); return; }
    if (e.key === 'Escape') {
      if ($('#studio').classList.contains('show')) { closeStudio(); return; }
      if (PALETTE.open) { closePalette(); return; }
      closeCtxMenu();
      if (STATE.streaming) stopStreaming();
    }
    if (mod && e.key.toLowerCase() === 'f') { e.preventDefault(); openInChatSearch(); }
  });
}

/* ---------------- Studio wiring ---------------- */
function wireStudio() {
  $('#studioClose').addEventListener('click', closeStudio);
  $('#studioRun').addEventListener('click', runStudio);
  $('#studioRefresh').addEventListener('click', runStudio);
  $('#studioDownload').addEventListener('click', studioDownload);
  $('#studioNewTab').addEventListener('click', studioNewTab);
  $('#studioFull').addEventListener('click', () => {
    const el = $('#studio');
    el.classList.toggle('full');
    if (STUDIO.cm) setTimeout(() => STUDIO.cm.refresh(), 80);
  });
  $('#studioConsoleToggle').addEventListener('click', () => $('#studioConsole').classList.toggle('show'));
  $('#deviceSelect').addEventListener('change', (e) => setStudioDevice(e.target.value));
  $$('[data-studio-tab]').forEach(b => b.addEventListener('click', () => setStudioTab(b.dataset.studioTab)));
  $('#studioVersions').addEventListener('click', (e) => {
    const b = e.target.closest('[data-studio-ver]');
    if (b) applyStudioVersion(Number(b.dataset.studioVer));
  });
  $('#aiEditBtn').addEventListener('click', () => studioAiEdit($('#aiEditInput').value));
  $('#aiEditInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') studioAiEdit(e.target.value); });

  window.addEventListener('message', (e) => {
    const d = e.data || {};
    if (d.type === 'studio-console') {
      const con = $('#studioConsole');
      con.classList.add('show');
      const line = document.createElement('div');
      line.className = 'console-line ' + (d.level === 'error' ? 'error' : d.level === 'warn' ? 'warn' : '');
      line.innerHTML = `<span class="lv">${d.level === 'error' ? '✕' : d.level === 'warn' ? '!' : '›'}</span><span>${escapeHtml(String(d.text).slice(0, 500))}</span>`;
      con.appendChild(line);
      con.scrollTop = con.scrollHeight;
    }
  });

  // split divider drag (desktop)
  const body = $('#studioBody');
  const handle = document.createElement('div');
  handle.className = 'split-handle';
  handle.setAttribute('role', 'separator');
  handle.setAttribute('aria-label', 'පෙරදසුන සහ කේතය අතර බෙදුම');
  handle.setAttribute('aria-orientation', 'vertical');
  handle.tabIndex = 0;
  const previewPane = body.querySelector('.pane-preview');
  body.insertBefore(handle, previewPane);
  let dragging = false;
  handle.addEventListener('pointerdown', (e) => {
    dragging = true;
    handle.setPointerCapture?.(e.pointerId);
    document.body.style.userSelect = 'none';
  });
  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const rect = body.getBoundingClientRect();
    const pct = clamp(((e.clientX - rect.left) / rect.width) * 100, 18, 82);
    body.style.gridTemplateColumns = `${pct}fr 6px ${100 - pct}fr`;
    if (STUDIO.cm) STUDIO.cm.refresh();
  });
  handle.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const rect = body.getBoundingClientRect();
    const cur = body.querySelector('.pane-code').getBoundingClientRect().width;
    const pct = clamp(((cur + (e.key === 'ArrowLeft' ? -24 : 24)) / rect.width) * 100, 18, 82);
    body.style.gridTemplateColumns = `${pct}fr 6px ${100 - pct}fr`;
    if (STUDIO.cm) STUDIO.cm.refresh();
  });
  window.addEventListener('pointerup', () => {
    if (dragging) { dragging = false; document.body.style.userSelect = ''; if (STUDIO.cm) STUDIO.cm.refresh(); }
  });

  $('#studio').addEventListener('dblclick', (e) => {
    if (e.target === handle) return;
  });
}

/* ---------------- PWA ---------------- */
let INSTALL_PROMPT = null;
function wirePwa() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    INSTALL_PROMPT = e;
  });
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(err => console.warn('[sw] register failed', err));
    });
  }
}
function installPwa() {
  if (INSTALL_PROMPT) {
    INSTALL_PROMPT.prompt();
    INSTALL_PROMPT.userChoice.then(c => {
      toast(c.outcome === 'accepted' ? 'ස්ථාපනය වෙමින්...' : 'ස්ථාපනය අවලංගු විය.', { type: c.outcome === 'accepted' ? 'ok' : 'info' });
      INSTALL_PROMPT = null;
    });
    return;
  }
  openModal({
    title: 'යෙදුම ස්ථාපනය කරන්න',
    body: `<p style="margin:0 0 10px;font-size:.86rem;line-height:1.7">මෙය PWA එකකි — මුල් තිරයේ ස්ථාපනය කර යෙදුමක් ලෙස භාවිත කළ හැක.</p>
      <ul style="font-size:.82rem;line-height:1.9;padding-left:20px">
        <li><b>Chrome / Edge (desktop):</b> ලිපින තීරුවේ ⊕ ස්ථාපන අයිකනය ඔබන්න</li>
        <li><b>Android Chrome:</b> ⋮ මෙනුව → "Add to Home screen"</li>
        <li><b>iOS Safari:</b> Share → "Add to Home Screen"</li>
      </ul>
      <p class="muted" style="font-size:.76rem">ස්ථාපනය කළ පසු අන්තර්ජාලය නොමැතිවද shell එක විවෘත වේ.</p>`
  });
}

function openAbout() {
  openModal({
    title: 'සිංහල AI චැට් ගැන',
    body: `<div style="font-size:.86rem;line-height:1.75">
      <p><b>සිංහල AI චැට්</b> — සිංහල-පළමු AI චැට් යෙදුමක්. WhatsApp විලාසයේ UI, කේතයෙන් රූප අඳින CODE ARTIST මොඩියුලය, කැන්වස් ස්ටුඩියෝ සහ ගැලරිය.</p>
      <p><b>මොඩලය:</b> <code>${escapeHtml(DEFAULT_MODEL)}</code> (පෙරනිමි)<br>
      <b>API:</b> OpenAI-අනුකූල · ${escapeHtml(SETTINGS.baseUrl)}<br>
      <b>ගබඩාව:</b> IndexedDB (ඔබේ බ්‍රව්සරයේ පමණි — කිසිවක් සේවාදායකයකට නොයැවේ)</p>
      <p class="muted" style="font-size:.78rem">සියලු රූප කේතයෙන් ජනනය වේ (three.js / WebGL2 / Canvas2D / SVG). කිසිදු බාහිර රූප සේවාවක් භාවිත නොවේ.</p>
    </div>`
  });
}

/* ---------------- Boot ---------------- */
function updateLangToggle() {
  const btn = $('#langToggle');
  if (!btn) return;
  const en = SETTINGS.lang === 'en';
  btn.textContent = en ? 'සි' : 'EN';
  btn.setAttribute('aria-pressed', String(en));
  btn.title = en ? 'Switch to Sinhala' : 'භාෂාව මාරු කරන්න (සිංහල/English)';
  btn.setAttribute('aria-label', btn.title);
  document.documentElement.lang = SETTINGS.lang === 'si' ? 'si' : 'en';
}

const COMPOSER_PH = {
  si: { long: 'පණිවිඩයක් ටයිප් කරන්න... (සිංහල ටයිප් කරන්න)', short: 'පණිවිඩයක් ලියන්න...' },
  en: { long: 'Type a message...', short: 'Message...' }
};

function composerPlaceholder() {
  const lang = SETTINGS.lang === 'en' ? 'en' : 'si';
  const narrow = typeof window !== 'undefined' && window.innerWidth <= 460;
  return COMPOSER_PH[lang][narrow ? 'short' : 'long'];
}

function refreshComposerPlaceholder() {
  const input = $('#composerInput');
  if (!input) return;
  input.placeholder = composerPlaceholder();
  input.removeAttribute('data-i18n-placeholder');
}

function wireLang() {
  const btn = $('#langToggle');
  if (!btn) return;
  btn.addEventListener('click', () => {
    setLang(SETTINGS.lang === 'en' ? 'si' : 'en');
    updateLangToggle();
    updateChatHeader();
    refreshComposerPlaceholder();
  });
  let rt = null;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(refreshComposerPlaceholder, 150);
  });
}

async function boot() {
  applySettingsToDom();
  await loadSettings();
  setupMarked();
  wireComposer();
  wireSidebar();
  wireMessages();
  wireStudio();
  wirePalette();
  wireShortcuts();
  wirePwa();
  wireLang();

  await loadDatabase();
  renderChatList();
  renderMessages();
  updateTitleCount();
  renderComposerState();
  startI18n();
  updateLangToggle();
  refreshComposerPlaceholder();
  if (isMobile()) {
    const hasChats = STATE.chats.length > 0;
    document.getElementById('app').classList.toggle('chat-open', false);
  }

  // Models (non-blocking)
  fetchModels().then(list => {
    STATE.models = list;
    console.info('[models]', list.length, 'available');
  }).catch(err => console.warn('[models] fetch failed:', err.message));

  // Warm up speech voices
  if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => { };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      const c = currentChat();
      if (c) c.unread = 0;
      updateTitleCount();
    }
  });

  window.addEventListener('beforeunload', (e) => {
    flushAllChatSaves();
    if (STATE.streaming) { e.preventDefault(); e.returnValue = ''; }
  });
  window.addEventListener('pagehide', () => { flushAllChatSaves(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushAllChatSaves();
  });

  console.info('%c සිංහල AI චැට් ready ', 'background:#00a884;color:#0b141a;font-weight:700;padding:2px 6px;border-radius:4px');
}

/* Test/debug hook (harmless in production, used by the acceptance suite) */
window.__SAC = {
  get state() { return STATE; },
  get settings() { return SETTINGS; },
  get streaming() { return STATE.streaming; },
  get modelsFetchedThisSession() { return MODELS_FETCHED_THIS_SESSION; },
  get apiCallCount() { return API_CALL_COUNT; },
  get defaultApiKey() { return DEFAULT_API_KEY; },
  get defaultModel() { return DEFAULT_MODEL; },
  get exportPresets() { return EXPORT_PRESETS; },
  EXPORT_PRESETS,
  renderMarkdown, extractArtifacts, stripAdminBanner, stripInvisible, withSeed,
  renderCodeToImage, exportArtifactToBlob, activeModel, findArtifact, currentVersion,
  chatToText, deriveTitle, fetchModels, modelsFromCache, applyLang, t
};

document.addEventListener('DOMContentLoaded', boot);
