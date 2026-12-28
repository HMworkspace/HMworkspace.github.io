/* ============================================================
   07 — ARTIFACT UI (inline images, toolbar, versions, compare)
   ============================================================ */

const FULL_IMG = new Map();          // `${artId}:${v}` → full-res dataUrl (memory only)
const ART_QUEUE = [];
let ART_ACTIVE = 0;
const ART_MAX_CONCURRENT = 2;

function currentVersion(art) {
  const i = clamp(art.activeVersion || 0, 0, Math.max(0, (art.versions || []).length - 1));
  return art.versions && art.versions[i] ? art.versions[i] : null;
}

function artifactCardHtml(art, msgId) {
  const v = currentVersion(art);
  const kind = art.kind || 'image';
  const has = art.versions && art.versions.length > 1;
  return `<figure class="artifact" data-art="${art.id}" data-msg="${msgId}" data-kind="${kind}" data-lang="${escapeAttr(art.lang || '')}">
  <div class="artifact-stage" data-stage>
    ${v && v.thumb ? `<img data-img src="${escapeAttr(v.thumb)}" alt="${escapeAttr(art.title || 'AI රූපය')}" loading="lazy">` : ''}
    <div class="artifact-loading" data-loading>
      <div class="spinner"></div>
      <div data-loadtext>රූපය අඳිමින්...</div>
      <div class="progress-line" data-progress></div>
    </div>
  </div>
  <div class="artifact-bar">
    <button class="abtn primary" data-act="art-download" aria-label="බාගන්න"><svg width="15" height="15"><use href="#i-download"/></svg><span>බාගන්න</span></button>
    <select data-art-res aria-label="ප්‍රමාණය">
      <option value="1x">1x</option><option value="2x" selected>2x</option><option value="4k">4K</option><option value="8k">8K</option>
    </select>
    <select data-art-fmt aria-label="ආකෘතිය"><option value="png">PNG</option><option value="jpeg">JPEG</option></select>
    <input type="range" data-art-q min="0.4" max="1" step="0.02" value="0.92" class="hidden" style="width:64px" aria-label="JPEG ගුණත්වය">
    <span class="sep"></span>
    <button class="abtn" data-act="art-copy" aria-label="පිටපත් කරන්න"><svg width="15" height="15"><use href="#i-copy"/></svg><span>පිටපත්</span></button>
    <button class="abtn" data-act="art-share" aria-label="බෙදාගන්න"><svg width="15" height="15"><use href="#i-share"/></svg><span>බෙදාගන්න</span></button>
    <button class="abtn" data-act="art-code" aria-label="කේතය පෙන්වන්න"><svg width="15" height="15"><use href="#i-code"/></svg><span>කේතය</span></button>
    <button class="abtn" data-act="art-canvas" aria-label="කැන්වස්"><svg width="15" height="15"><use href="#i-canvas"/></svg><span>කැන්වස්</span></button>
    <button class="abtn" data-act="art-redraw" aria-label="නැවත අඳින්න"><svg width="15" height="15"><use href="#i-refresh"/></svg><span>නැවත අඳින්න</span></button>
    <button class="abtn" data-act="art-enhance" aria-label="තවත් යථාර්ථවාදී කරන්න"><svg width="15" height="15"><use href="#i-wand"/></svg><span>තවත් යථාර්ථවාදී කරන්න</span></button>
    <button class="abtn${has ? '' : ' hidden'}" data-act="art-compare" aria-label="සසඳන්න"><svg width="15" height="15"><use href="#i-grid"/></svg><span>සසඳන්න</span></button>
  </div>
  <div class="artifact-meta">
    <span data-art-model>${escapeHtml(art.model || activeModel())}</span>
    <span>· seed <b data-art-seed>${v ? v.seed : art.seed}</b></span>
    ${art.tier ? `<span>· ${escapeHtml(art.tier)}</span>` : ''}
    <span>· <span class="v-badge">v${(art.activeVersion || 0) + 1}</span></span>
    <span data-art-dims>${v && v.width ? v.width + '×' + v.height : ''}</span>
    <span style="flex:1"></span>
    <span data-art-count>${(art.versions || []).length} අනුවාද</span>
  </div>
  <div class="version-carousel${has ? '' : ' hidden'}" data-art-versions></div>
  <div class="artifact-error hidden" data-art-error></div>
</figure>`;
}

function versionCarouselHtml(art) {
  return (art.versions || []).map((v, i) => `
    <button class="version-thumb" data-art-ver="${i}" aria-selected="${i === (art.activeVersion || 0)}" aria-label="අනුවාදය ${i + 1}">
      ${v.thumb ? `<img src="${escapeAttr(v.thumb)}" alt="v${i + 1}">` : ''}
      <span class="n">v${i + 1}</span>
    </button>`).join('');
}

/* Mount + render all artifacts inside a container */
function mountArtifacts(root) {
  $$('.artifact[data-art]', root).forEach(card => {
    if (card.dataset.mounted === '1') return;
    card.dataset.mounted = '1';
    const art = findArtifact(card.dataset.art);
    if (!art) return;
    const carousel = card.querySelector('[data-art-versions]');
    if (carousel) { carousel.innerHTML = versionCarouselHtml(art); }
    const hasImg = !!card.querySelector('[data-img]');
    if (!hasImg) enqueueRender(card, art, art.activeVersion || 0);
    else hideLoading(card);
    if ((art.kind || 'image') === 'embed') mountEmbedPreview(card, art);
  });
}

function findArtifact(artId) {
  for (const chat of STATE.chats) {
    for (const m of chat.messages) {
      for (const a of (m.artifacts || [])) if (a.id === artId) return a;
    }
  }
  return null;
}
function findArtifactOwner(artId) {
  for (const chat of STATE.chats) {
    for (const m of chat.messages) {
      for (const a of (m.artifacts || [])) if (a.id === artId) return { chat, msg: m, art: a };
    }
  }
  return null;
}

function hideLoading(card) {
  const l = card.querySelector('[data-loading]');
  if (l) l.classList.add('hidden');
}
function showLoading(card, text = 'රූපය අඳිමින්...', progress = true) {
  const l = card.querySelector('[data-loading]');
  if (!l) return;
  l.classList.remove('hidden');
  const t = l.querySelector('[data-loadtext]');
  if (t) t.textContent = text;
  const bar = l.querySelector('[data-progress]');
  if (bar) {
    bar.style.width = '8%';
    if (progress) {
      clearInterval(card._progTimer);
      card._progTimer = setInterval(() => {
        const w = parseFloat(bar.style.width) || 8;
        if (w < 88) bar.style.width = Math.min(88, w + Math.random() * 9) + '%';
      }, 320);
    }
  }
}
function finishLoading(card) {
  const l = card.querySelector('[data-loading]');
  if (card._progTimer) clearInterval(card._progTimer);
  if (l) {
    const bar = l.querySelector('[data-progress]');
    if (bar) bar.style.width = '100%';
    setTimeout(() => l.classList.add('hidden'), 160);
  }
}

function enqueueRender(card, art, vIdx) {
  ART_QUEUE.push({ card, art, vIdx });
  pumpQueue();
}
function pumpQueue() {
  while (ART_ACTIVE < ART_MAX_CONCURRENT && ART_QUEUE.length) {
    const job = ART_QUEUE.shift();
    ART_ACTIVE++;
    renderArtifactInto(job.card, job.art, job.vIdx)
      .catch(err => console.warn('[artifact] render failed', err))
      .finally(() => { ART_ACTIVE--; pumpQueue(); });
  }
}

async function renderArtifactInto(card, art, vIdx = 0) {
  if (!card.isConnected) return;
  const v = art.versions[vIdx];
  if (!v) return;
  showLoading(card, art.lang === 'svg' ? 'SVG අඳිමින්...' : 'රූපය අඳිමින්...');
  const errorBox = card.querySelector('[data-art-error]');
  if (errorBox) { errorBox.classList.add('hidden'); errorBox.textContent = ''; }
  try {
    const previewW = 1280, previewH = 800;
    const res = await renderCodeToImage({
      code: v.code, lang: art.lang, seed: v.seed, width: previewW, height: previewH,
      timeout: 22000,
      onProgress: (p) => {
        if (p.console) return;
        if (p.errors && p.errors.length) {
          const t = card.querySelector('[data-loadtext]');
          if (t) t.textContent = 'දෝෂ නිරාකරණය කරමින්...';
        }
      }
    });
    const dataUrl = res.dataUrl;
    FULL_IMG.set(art.id + ':' + vIdx, dataUrl);
    const thumb = await makeThumb(dataUrl, 1400, 0.9);
    v.thumb = thumb;
    v.width = res.width; v.height = res.height;
    v.ts = v.ts || Date.now();

    const stage = card.querySelector('[data-stage]');
    let img = stage.querySelector('[data-img]');
    if (!img) {
      img = document.createElement('img');
      img.dataset.img = '1';
      img.alt = art.title || 'AI රූපය';
      img.loading = 'lazy';
      stage.insertBefore(img, stage.firstChild);
    }
    img.src = thumb;
    img.onclick = () => openLightboxFromArtifact(art);
    finishLoading(card);

    const dims = card.querySelector('[data-art-dims]');
    if (dims) dims.textContent = `${res.width}×${res.height}`;
    const seedEl = card.querySelector('[data-art-seed]');
    if (seedEl) seedEl.textContent = v.seed;
    const car = card.querySelector('[data-art-versions]');
    if (car) {
      car.innerHTML = versionCarouselHtml(art);
      car.classList.toggle('hidden', art.versions.length < 2);
    }
    const cmp = card.querySelector('[data-act="art-compare"]');
    if (cmp) cmp.classList.toggle('hidden', art.versions.length < 2);
    const cnt = card.querySelector('[data-art-count]');
    if (cnt) cnt.textContent = `${art.versions.length} අනුවාද`;

    persistArtifactChange(art, v);
  } catch (err) {
    finishLoading(card);
    const msg = err && err.message ? err.message : 'නොදන්නා දෝෂයක්';
    if (errorBox) {
      errorBox.classList.remove('hidden');
      errorBox.textContent = '⚠ ' + msg + (err.errors && err.errors.length ? '\n' + err.errors.slice(0, 4).join('\n') : '');
    }
    toast('රූපය ජනනය කිරීමේ දෝෂයක්: ' + msg, { type: 'error' });
  }
}

const persistArtifactChange = debounce((art, v) => {
  const owner = findArtifactOwner(art.id);
  if (!owner) return;
  saveChat(owner.chat);
  saveGalleryEntry(owner.chat, owner.msg, art);
}, 400);

/* ---------------- HTML (interactive) preview cards ---------------- */
function mountEmbedPreview(card, art) {
  const stage = card.querySelector('[data-stage]');
  if (!stage || stage.dataset.embed === '1') return;
  stage.dataset.embed = '1';
  hideLoading(card);
  const v = currentVersion(art);
  if (!v) return;
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-scripts allow-forms allow-modals allow-popups');
  frame.setAttribute('title', art.title || 'පෙරදසුන');
  frame.style.cssText = 'width:100%;height:420px;border:0;background:#fff;pointer-events:none;display:block';
  frame.srcdoc = buildHarnessDoc({ code: v.code, lang: 'html', seed: v.seed || 1, rid: uid('pv') });
  stage.appendChild(frame);
  const overlay = document.createElement('button');
  overlay.className = 'artifact-loading';
  overlay.style.cssText = 'background:transparent;cursor:pointer;color:transparent';
  overlay.setAttribute('aria-label', 'කැන්වස් එකේ විවෘත කරන්න');
  overlay.onclick = () => openStudio({ code: v.code, lang: 'html', title: art.title, artId: art.id });
  stage.appendChild(overlay);
}

/* ---------------- Actions ---------------- */
async function handleArtifactAction(act, card) {
  const art = findArtifact(card.dataset.art);
  if (!art) return;
  const owner = findArtifactOwner(art.id);
  const vIdx = art.activeVersion || 0;
  const v = art.versions[vIdx];

  if (act === 'art-download') {
    const resSel = card.querySelector('[data-art-res]');
    const fmtSel = card.querySelector('[data-art-fmt]');
    const q = card.querySelector('[data-art-q]');
    const preset = resSel ? resSel.value : '2x';
    const format = fmtSel ? fmtSel.value : 'png';
    const quality = q ? Number(q.value) : 0.92;
    const btn = card.querySelector('[data-act="art-download"]');
    showLoading(card, `${preset.toUpperCase()} ලෙස නැවත අඳිමින්...`);
    setBusy(btn, true);
    try {
      const out = await exportArtifactToBlob({ art, version: v, preset, format, quality });
      downloadBlob(out.blob, `${slug(art.title)}-${art.seed || v.seed}-${preset}.${out.ext}`);
      finishLoading(card);
      toast(`${out.width}×${out.height} ${out.ext.toUpperCase()} බාගත විය (${fmtBytes(out.blob.size)})`, { type: 'ok' });
    } catch (e) {
      finishLoading(card);
      toast('බාගැනීම අසාර්ථක: ' + (e.message || ''), { type: 'error' });
    } finally { setBusy(btn, false); }
    return;
  }

  if (act === 'art-copy') {
    try {
      const dataUrl = FULL_IMG.get(art.id + ':' + vIdx) || v.thumb;
      const blob = dataUrlToBlob(dataUrl);
      if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        toast('රූපය පිටපත් විය.', { type: 'ok' });
      } else {
        downloadDataUrl(dataUrl, slug(art.title) + '.png');
        toast('පිටපත් කිරීම නොහැකි නිසා බාගත කරන ලදී.', { type: 'info' });
      }
    } catch { toast('පිටපත් කිරීම අසාර්ථක විය.', { type: 'error' }); }
    return;
  }

  if (act === 'art-share') {
    const dataUrl = FULL_IMG.get(art.id + ':' + vIdx) || v.thumb;
    if (dataUrl) shareImage(dataUrl, art.title);
    else toast('රූපය තවම සූදානම් නැත.', { type: 'error' });
    return;
  }

  if (act === 'art-code') {
    const codeCard = card.closest('.bubble')?.querySelector('.artifact-code');
    if (codeCard) {
      codeCard.classList.toggle('hidden');
      if (codeCard.classList.contains('collapsed')) codeCard.classList.remove('collapsed');
      codeCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else {
      openCodeModal(art, v);
    }
    return;
  }

  if (act === 'art-canvas') {
    openStudio({ code: v.code, lang: art.lang, title: art.title, artId: art.id });
    return;
  }

  if (act === 'art-redraw') {
    const newSeed = Math.floor(Math.random() * 900000 + 100000);
    const newCode = withSeed(v.code, newSeed);
    art.versions.push({ code: newCode, seed: newSeed, ts: Date.now(), label: 'නව seed' });
    art.activeVersion = art.versions.length - 1;
    card.querySelector('[data-stage]').innerHTML = `<div class="artifact-loading" data-loading><div class="spinner"></div><div data-loadtext>නව රූපය අඳිමින්...</div><div class="progress-line" data-progress></div></div>`;
    await renderArtifactInto(card, art, art.activeVersion);
    toast('නව seed එකකින් නැවත අඳින ලදී (seed ' + newSeed + ')', { type: 'ok' });
    return;
  }

  if (act === 'art-compare') {
    toggleCompare(card, art);
    return;
  }

  if (act === 'art-enhance') {
    enhanceArtifact(card, art, owner);
    return;
  }
}

function openCodeModal(art, v) {
  const m = openModal({
    title: 'නිර්මාණ කේතය · ' + (art.lang || 'code'),
    wide: true,
    body: `<pre style="margin:0;max-height:60vh;overflow:auto;font-family:ui-monospace,monospace;font-size:.76rem;line-height:1.5"><code>${escapeHtml(v ? v.code : art.code)}</code></pre>`,
    foot: `<button class="btn" data-copy>පිටපත් කරන්න</button>
           <button class="btn primary" data-dl>බාගන්න</button>`,
    onMount(body, close, overlay) {
      overlay.querySelector('[data-copy]').onclick = () => { copyText(v ? v.code : art.code); toast('පිටපත් විය.', { type: 'ok' }); };
      overlay.querySelector('[data-dl]').onclick = () => {
        const ext = art.lang === 'svg' ? 'svg' : 'html';
        downloadBlob(new Blob([v ? v.code : art.code], { type: 'text/plain' }), slug(art.title) + '.' + ext);
      };
    }
  });
}

/* ---------------- Compare slider ---------------- */
function toggleCompare(card, art) {
  if (art.versions.length < 2) return;
  const stage = card.querySelector('[data-stage]');
  if (stage.dataset.compare === '1') {
    stage.dataset.compare = '0';
    stage.innerHTML = `<img data-img src="${escapeAttr(currentVersion(art).thumb || '')}" alt="${escapeAttr(art.title || '')}">
      <div class="artifact-loading" data-loading><div class="spinner"></div><div data-loadtext>...</div><div class="progress-line" data-progress></div></div>`;
    hideLoading(card);
    stage.querySelector('[data-img]').onclick = () => openLightboxFromArtifact(art);
    return;
  }
  const idxA = Math.max(0, (art.activeVersion || 0) - 1);
  const idxB = art.activeVersion || 0;
  const a = art.versions[idxA], b = art.versions[idxB];
  if (!a || !b) return;
  stage.dataset.compare = '1';
  stage.innerHTML = `
    <div class="compare-wrap" style="width:100%;aspect-ratio:${(b.width || 1280)}/${(b.height || 800)}">
      <img src="${escapeAttr(a.thumb || '')}" alt="v${idxA + 1}" style="width:100%;height:100%;object-fit:cover">
      <div class="after" style="clip-path:inset(0 0 0 50%)"><img src="${escapeAttr(b.thumb || '')}" alt="v${idxB + 1}" style="width:100%;height:100%;object-fit:cover"></div>
      <div class="compare-handle" tabindex="0" role="slider" aria-label="සංසන්දනය" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"></div>
      <span class="compare-label l">v${idxA + 1}</span>
      <span class="compare-label r">v${idxB + 1}</span>
    </div>`;
  const wrap = stage.querySelector('.compare-wrap');
  const after = wrap.querySelector('.after');
  const handle = wrap.querySelector('.compare-handle');
  let dragging = false;
  function setPos(clientX) {
    const r = wrap.getBoundingClientRect();
    const p = clamp(((clientX - r.left) / r.width) * 100, 0, 100);
    after.style.clipPath = `inset(0 0 0 ${p}%)`;
    handle.style.left = p + '%';
    handle.setAttribute('aria-valuenow', String(Math.round(p)));
  }
  handle.addEventListener('pointerdown', (e) => { dragging = true; handle.setPointerCapture(e.pointerId); setPos(e.clientX); });
  handle.addEventListener('pointermove', (e) => { if (dragging) setPos(e.clientX); });
  handle.addEventListener('pointerup', () => { dragging = false; });
  wrap.addEventListener('pointerdown', (e) => { if (e.target !== handle) setPos(e.clientX); });
  handle.addEventListener('keydown', (e) => {
    const cur = parseFloat(handle.style.left) || 50;
    if (e.key === 'ArrowLeft') { e.preventDefault(); setPos(wrap.getBoundingClientRect().left + (cur - 4) / 100 * wrap.offsetWidth); }
    if (e.key === 'ArrowRight') { e.preventDefault(); setPos(wrap.getBoundingClientRect().left + (cur + 4) / 100 * wrap.offsetWidth); }
  });
}

/* ---------------- Enhance loop (AI) ---------------- */
async function enhanceArtifact(card, art, owner) {
  const v = currentVersion(art);
  if (!v) return;
  const btn = card.querySelector('[data-act="art-enhance"]');
  if (card.dataset.enhancing === '1') return;
  card.dataset.enhancing = '1';
  setBusy(btn, true, 'වැඩිදියුණු කරමින්');
  showLoading(card, `v${art.versions.length + 1} — තවත් යථාර්ථවාදී කරමින්...`);
  try {
    const directive = ENHANCE_DIRECTIVE(v.code, art.lang, art.versions.length + 1);
    const res = await runCompletion({
      messages: [{ role: 'user', content: directive }],
      temperature: 0.7,
      maxTokens: Math.min(SETTINGS.maxTokens, 32768),
      useStream: false,
      onStatus: (s, e) => { if (s === 'stream-fallback') console.info('[enhance] fallback', e?.message); }
    });
    const found = extractArtifacts(res.text);
    const codeOut = found.length ? found[0].code : extractLargestFence(res.text) || '';
    if (!codeOut || codeOut.length < 60) throw new Error('මොඩලය නව කේතයක් ලබා දුන්නේ නැත.');
    art.versions.push({ code: withSeed(codeOut, v.seed), seed: v.seed, ts: Date.now(), label: 'AI වැඩිදියුණු කිරීම' });
    art.activeVersion = art.versions.length - 1;
    card.querySelector('[data-stage]').innerHTML = `<div class="artifact-loading" data-loading><div class="spinner"></div><div data-loadtext>v${art.versions.length} අඳිමින්...</div><div class="progress-line" data-progress></div></div>`;
    await renderArtifactInto(card, art, art.activeVersion);
    const car = card.querySelector('[data-art-versions]');
    if (car) { car.innerHTML = versionCarouselHtml(art); car.classList.remove('hidden'); }
    card.querySelector('[data-act="art-compare"]')?.classList.remove('hidden');
    toast(`v${art.versions.length} සූදානම් — "සසඳන්න" ඔබන්න.`, { type: 'ok' });
  } catch (e) {
    finishLoading(card);
    toast('වැඩිදියුණු කිරීම අසාර්ථක: ' + (e.message || ''), { type: 'error', action: { label: 'නැවත', fn: () => { card.dataset.enhancing = '0'; enhanceArtifact(card, art, owner); } } });
  } finally {
    card.dataset.enhancing = '0';
    setBusy(btn, false);
  }
}

function extractLargestFence(text) {
  const re = /```[a-zA-Z0-9+\-_]*[ \t]*\n([\s\S]*?)```/g;
  let m, best = '';
  while ((m = re.exec(text)) !== null) if (m[1].length > best.length) best = m[1];
  return best;
}

/* ---------------- Lightbox ---------------- */
let LB_STATE = null;
function openLightboxFromArtifact(art) {
  const vIdx = art.activeVersion || 0;
  const v = art.versions[vIdx];
  if (!v) return;
  openLightbox({
    title: art.title || 'AI රූපය',
    src: FULL_IMG.get(art.id + ':' + vIdx) || v.thumb,
    art, v
  });
}

function openLightbox({ title, src, art, v, galleryItem }) {
  const lb = $('#lightbox');
  LB_STATE = { title, src, art, v, galleryItem };
  $('#lbStage').innerHTML = `<img src="${escapeAttr(src)}" alt="${escapeAttr(title || '')}">`;
  const bar = $('#lbBar');
  bar.innerHTML = `
    <button data-lb="dl2x"><svg width="16" height="16"><use href="#i-download"/></svg>2x PNG</button>
    <button data-lb="dl4k"><svg width="16" height="16"><use href="#i-download"/></svg>4K PNG</button>
    <button data-lb="dl8k"><svg width="16" height="16"><use href="#i-download"/></svg>8K PNG</button>
    <button data-lb="copy"><svg width="16" height="16"><use href="#i-copy"/></svg>පිටපත්</button>
    <button data-lb="share"><svg width="16" height="16"><use href="#i-share"/></svg>බෙදාගන්න</button>
    ${art ? `<button data-lb="canvas"><svg width="16" height="16"><use href="#i-canvas"/></svg>කැන්වස්</button>` : ''}
    ${galleryItem ? `<button data-lb="del"><svg width="16" height="16"><use href="#i-trash"/></svg>මකන්න</button>` : ''}
    <button data-lb="close"><svg width="16" height="16"><use href="#i-close"/></svg>වසන්න</button>`;
  lb.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  const untrap = trapFocus(lb);
  lb.dataset.untrap = '1';
  function close() {
    lb.classList.add('hidden');
    document.body.style.overflow = '';
    untrap();
    document.removeEventListener('keydown', onEsc);
  }
  function onEsc(e) { if (e.key === 'Escape') close(); }
  document.addEventListener('keydown', onEsc);
  $('#lbClose').onclick = close;
  bar.onclick = async (e) => {
    const b = e.target.closest('[data-lb]');
    if (!b) return;
    const act = b.dataset.lb;
    if (act === 'close') return close();
    if (act === 'copy') { try { await copyText(src); } catch { } toast('පිටපත් විය.', { type: 'ok' }); }
    if (act === 'share') shareImage(src, title);
    if (act === 'canvas' && art) openStudio({ code: v.code, lang: art.lang, title: art.title, artId: art.id });
    if (act === 'del' && galleryItem) { await deleteGalleryItem(galleryItem.id); close(); }
    if (act.startsWith('dl') && art) {
      setBusy(b, true);
      try {
        const preset = act === 'dl8k' ? '8k' : act === 'dl4k' ? '4k' : '2x';
        const out = await exportArtifactToBlob({ art, version: v, preset, format: 'png' });
        downloadBlob(out.blob, `${slug(title)}-${preset}.png`);
        toast(`${out.width}×${out.height} බාගත විය.`, { type: 'ok' });
      } catch (err) { toast('බාගැනීම අසාර්ථක: ' + err.message, { type: 'error' }); }
      finally { setBusy(b, false); }
    }
    if (act.startsWith('dl') && !art && src) downloadDataUrl(src, slug(title) + '-' + act + '.png');
  };
}
