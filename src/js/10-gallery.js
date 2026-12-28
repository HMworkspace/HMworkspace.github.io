/* ============================================================
   10 — GALLERY (auto-saved images, versions, lightbox)
   ============================================================ */

async function saveGalleryEntry(chat, msg, art) {
  const v = currentVersion(art);
  if (!v || !v.thumb) return;
  const existing = STATE.gallery.find(g => g.id === art.id);
  const entry = {
    id: art.id,
    chatId: chat ? chat.id : '',
    msgId: msg ? msg.id : '',
    title: art.title || 'AI රූපය',
    prompt: (msg && msg.role === 'user') ? msg.text : (chat ? lastUserText(chat) : ''),
    seed: v.seed,
    tier: art.tier || '',
    model: art.model || activeModel(),
    lang: art.lang,
    code: v.code,
    thumb: v.thumb,
    width: v.width || 0,
    height: v.height || 0,
    activeVersion: art.activeVersion || 0,
    versions: (art.versions || []).map(x => ({ code: x.code, seed: x.seed, thumb: x.thumb || '', width: x.width || 0, height: x.height || 0, label: x.label || '', ts: x.ts })),
    createdAt: existing ? existing.createdAt : Date.now(),
    updatedAt: Date.now()
  };
  if (existing) Object.assign(existing, entry);
  else STATE.gallery.unshift(entry);
  try { await dbPut('gallery', entry); } catch (e) { console.warn('[gallery] put failed', e); }
  if (STATE.view === 'gallery') renderGallery();
}

function lastUserText(chat) {
  const m = [...(chat.messages || [])].reverse().find(x => x.role === 'user');
  return m ? m.text : '';
}

function galleryArtifact(entry) {
  return {
    id: entry.id,
    lang: entry.lang,
    title: entry.title,
    seed: entry.seed,
    model: entry.model,
    kind: 'image',
    versions: entry.versions && entry.versions.length ? entry.versions : [{ code: entry.code, seed: entry.seed, thumb: entry.thumb, width: entry.width, height: entry.height, label: 'v1' }],
    activeVersion: entry.activeVersion || 0
  };
}

function renderGallery() {
  const grid = $('#galleryGrid');
  const empty = $('#galleryEmpty');
  if (!grid) return;
  let items = STATE.gallery;
  if (STATE.galleryFilter !== 'all') {
    items = items.filter(g => (g.lang || '').includes(STATE.galleryFilter === 'three' ? 'html' : STATE.galleryFilter));
  }
  empty.classList.toggle('hidden', items.length > 0);
  grid.innerHTML = items.map(g => `
    <div class="gal-card" data-gal="${g.id}" tabindex="0" role="button" aria-label="${escapeAttr(g.title)}">
      <img src="${escapeAttr(g.thumb)}" alt="${escapeAttr(g.title)}" loading="lazy">
      <button class="del" data-gal-del="${g.id}" aria-label="මකන්න"><svg width="14" height="14"><use href="#i-trash"/></svg></button>
      <div class="ov"><span class="t">${escapeHtml(g.title)}</span><span style="opacity:.75">v${(g.versions || []).length}</span></div>
    </div>`).join('');
  $$('[data-galfilter]').forEach(b => b.classList.toggle('on', b.dataset.galfilter === STATE.galleryFilter));
}

function openGalleryLightbox(id) {
  const g = STATE.gallery.find(x => x.id === id);
  if (!g) return;
  const art = galleryArtifact(g);
  const v = currentVersion(art);
  openLightbox({ title: g.title, src: g.thumb, art, v, galleryItem: g });
}

async function deleteGalleryItem(id) {
  STATE.gallery = STATE.gallery.filter(g => g.id !== id);
  try { await dbDel('gallery', id); } catch (e) { console.warn(e); }
  renderGallery();
  toast('මකා දමන ලදී.', { type: 'ok', timeout: 1600 });
}

async function downloadAllGallery() {
  if (!STATE.gallery.length) { toast('ගැලරිය හිස්.', { type: 'info' }); return; }
  const ok = await confirmDialog({
    title: 'සියල්ල බාගන්න?',
    message: `${STATE.gallery.length} රූප 2x PNG ලෙස එකින් එක බාගත වේ. (බ්‍රව්සරය එකවර බාගැනීම් කිහිපයක් අවහිර කළ හැක)`,
    confirmLabel: 'බාගන්න'
  });
  if (!ok) return;
  for (const g of STATE.gallery) {
    try {
      const art = galleryArtifact(g);
      const v = currentVersion(art);
      const out = await exportArtifactToBlob({ art, version: v, preset: '2x', format: 'png' });
      downloadBlob(out.blob, `${slug(g.title)}-${g.seed}.png`);
      await sleep(420);
    } catch (e) { console.warn('[gallery] export failed', e); }
  }
  toast('බාගැනීම් අවසන්.', { type: 'ok' });
}

function openGallery() {
  STATE.view = 'gallery';
  $('#galleryView').classList.remove('hidden');
  $('#galleryView').style.display = 'flex';
  renderGallery();
  $$('.nav-rail .rail-btn').forEach(b => b.setAttribute('aria-selected', String(b.id === 'navGallery')));
  if (isMobile()) document.getElementById('app').classList.remove('chat-open');
}

function closeGallery() {
  STATE.view = 'chat';
  $('#galleryView').classList.add('hidden');
  $$('.nav-rail .rail-btn').forEach(b => b.setAttribute('aria-selected', String(b.id === 'navChats')));
}
