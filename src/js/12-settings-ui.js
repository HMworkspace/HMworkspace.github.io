/* ============================================================
   12 — SETTINGS UI (model, API, appearance, prompt, data)
   ============================================================ */

function openSettings(tab = 'model') {
  const m = openModal({
    title: 'සැකසුම්',
    wide: true,
    tall: true,
    icon: 'i-settings',
    body: `
      <div class="tabs" role="tablist">
        <button class="tab" data-stab="model" role="tab" aria-selected="${tab === 'model'}">මොඩලය සහ API</button>
        <button class="tab" data-stab="look" role="tab" aria-selected="${tab === 'look'}">පෙනුම</button>
        <button class="tab" data-stab="prompt" role="tab" aria-selected="${tab === 'prompt'}">ප්‍රොම්ප්ට්</button>
        <button class="tab" data-stab="data" role="tab" aria-selected="${tab === 'data'}">දත්ත</button>
      </div>
      <div id="settingsPane"></div>`,
    onMount(body, close, overlay) {
      const render = (which) => {
        $$('[data-stab]', body).forEach(b => b.setAttribute('aria-selected', String(b.dataset.stab === which)));
        $('#settingsPane').innerHTML = settingsPaneHtml(which);
        wireSettingsPane(which, close);
      };
      body.addEventListener('click', (e) => {
        const t = e.target.closest('[data-stab]');
        if (t) render(t.dataset.stab);
      });
      render(tab);
    }
  });
  return m;
}

function settingsPaneHtml(which) {
  if (which === 'look') return lookPaneHtml();
  if (which === 'prompt') return promptPaneHtml();
  if (which === 'data') return dataPaneHtml();
  return modelPaneHtml();
}

/* ---------------- Model + API ---------------- */
function modelPaneHtml() {
  const models = STATE.models || [];
  const known = models.length ? models.map(mm => mm.id) : [DEFAULT_MODEL];
  const list = Array.from(new Set([...known, SETTINGS.model, DEFAULT_MODEL])).filter(Boolean);
  return `
  <div class="field">
    <label for="selModel">මොඩලය</label>
    <div class="row">
      <select class="input grow" id="selModel" aria-label="මොඩලය">
        ${list.map(id => `<option value="${escapeAttr(id)}" ${id === SETTINGS.model ? 'selected' : ''}>${escapeHtml(id)}${id === DEFAULT_MODEL ? ' (පෙරනිමි)' : ''}</option>`).join('')}
      </select>
      <button class="btn sm" id="btnRefreshModels" title="මොඩල ලැයිස්තුව නැවුම් කරන්න"><svg width="15" height="15"><use href="#i-refresh"/></svg> නැවුම්</button>
    </div>
    <div class="hint" id="modelCount">${models.length ? `${models.length} මොඩල හමු විය (සජීවී ලැයිස්තුවෙන්)` : 'ලැයිස්තුව තවම පූරණය නොවීය — "නැවුම්" ඔබන්න.'}</div>
  </div>
  <div class="field">
    <label for="inpCustomModel">අභිරුචි මොඩල ID (අත්‍යවශ්‍ය නම්)</label>
    <input class="input" id="inpCustomModel" value="${escapeAttr(SETTINGS.customModel)}" placeholder="උදා: deepseek-v4-1-flash-uncensored">
    <div class="hint">මෙය පිරවූ විට ඉහත ලැයිස්තුවට වඩා මෙය භාවිත වේ. හිස් කළ විට ලැයිස්තුවේ තේරීම භාවිත වේ.</div>
  </div>
  <div class="field">
    <label for="inpApiKey">API යතුර</label>
    <div class="row">
      <input class="input grow" id="inpApiKey" type="password" value="${escapeAttr(SETTINGS.apiKey)}" autocomplete="off" spellcheck="false">
      <button class="btn sm" id="btnToggleKey" aria-label="පෙන්වන්න">පෙන්වන්න</button>
    </div>
    <div class="hint">⚠ මෙය browser එකේ ධාවනය වන client-side යෙදුමකි — මෙම යතුර page source එකේ දකින ඕනෑම අයෙකුට පෙනේ. පොදු භාවිතයට ඔබේම proxy එකක් සලකා බලන්න.</div>
  </div>
  <div class="field">
    <label for="inpBaseUrl">Base URL</label>
    <input class="input" id="inpBaseUrl" value="${escapeAttr(SETTINGS.baseUrl)}" placeholder="https://api.bariska.cloud/v1">
  </div>
  <div class="row wrap" style="gap:12px">
    <div class="field grow" style="min-width:200px">
      <label for="rngTemp">Temperature — <b id="lblTemp">${SETTINGS.temperature}</b></label>
      <input type="range" id="rngTemp" min="0" max="2" step="0.05" value="${SETTINGS.temperature}">
    </div>
    <div class="field grow" style="min-width:200px">
      <label for="rngTopP">Top P — <b id="lblTopP">${SETTINGS.topP}</b></label>
      <input type="range" id="rngTopP" min="0.1" max="1" step="0.05" value="${SETTINGS.topP}">
    </div>
  </div>
  <div class="field">
    <label for="rngMaxTok">Max tokens — <b id="lblMaxTok">${SETTINGS.maxTokens}</b> <span class="muted">(128000 දක්වා)</span></label>
    <input type="range" id="rngMaxTok" min="1024" max="128000" step="1024" value="${SETTINGS.maxTokens}">
    <div class="row mt8" style="gap:6px;flex-wrap:wrap">
      ${[8192, 32768, 65536, 128000].map(v => `<button class="chip" data-max="${v}">${v / 1024}k</button>`).join('')}
    </div>
  </div>
  <div class="field">
    <label for="selRetries">නැවත උත්සාහ ගණන (retry)</label>
    <select class="input" id="selRetries" aria-describedby="retryHint">
      <option value="0" ${Number(SETTINGS.retries) === 0 ? 'selected' : ''}>0 — නැවත උත්සාහ නැත</option>
      <option value="1" ${Number(SETTINGS.retries) === 1 ? 'selected' : ''}>1 — උපරිම (20s පසු)</option>
    </select>
    <div class="hint" id="retryHint">උපරිම එක් නැවත උත්සාහයක් පමණි — තත්පර 20කට පසුව, එකම මොඩලය සමඟ පමණක්. 403/429 දෝෂ සඳහා නැවත උත්සාහ නොකරයි.</div>
  </div>
  <div class="switch-row">
    <div class="lbl">ප්‍රවාහනය (streaming)<small>ටෝකන් එකින් එක ලෙස ලබා ගන්න</small></div>
    <label class="switch"><input type="checkbox" id="swStream" ${SETTINGS.stream ? 'checked' : ''} aria-label="streaming"><span></span></label>
  </div>
  <div class="switch-row">
    <div class="lbl">උපස්ථ මොඩලය (backup)<small>පෙරනිමියෙන් <b>අක්‍රීය</b> — ප්‍රධාන මොඩලය සම්පූර්ණයෙන් අසාර්ථක වූ පසුව පමණක්</small></div>
    <label class="switch"><input type="checkbox" id="swBackup" ${SETTINGS.backupEnabled ? 'checked' : ''} aria-label="backup model"><span></span></label>
  </div>
  <div class="field" style="margin-top:12px">
    <label for="inpBackupModel">උපස්ථ මොඩල ID</label>
    <input class="input" id="inpBackupModel" value="${escapeAttr(SETTINGS.backupModel)}" placeholder="උදා: gpt-4o-mini">
  </div>
  <div class="switch-row">
    <div class="lbl">ස්ථිති තත්ත්ව චිපය<small>මොඩලය · ප්‍රමාදය · ටෝකන් · tok/s</small></div>
    <label class="switch"><input type="checkbox" id="swChip" ${SETTINGS.showStatusChip ? 'checked' : ''} aria-label="status chip"><span></span></label>
  </div>
  <div class="row mt8" style="gap:8px;flex-wrap:wrap">
    <button class="btn sm" id="btnTestApi"><svg width="15" height="15"><use href="#i-play"/></svg> API පරීක්ෂාව</button>
    <span class="muted" id="apiTestOut" style="font-size:.76rem"></span>
  </div>`;
}

/* ---------------- Look ---------------- */
function lookPaneHtml() {
  return `
  <div class="field">
    <label>තේමාව</label>
    <div class="row wrap" style="gap:8px">
      ${[['dark', 'අඳුරු', '#0b141a'], ['light', 'ආලෝකය', '#efeae2'], ['oled', 'OLED කළු', '#000000']].map(([v, l, c]) => `
        <button class="btn sm" data-theme="${v}" style="border-color:${SETTINGS.theme === v ? 'var(--accent)' : 'var(--line)'}">
          <span style="width:14px;height:14px;border-radius:4px;background:${c};display:inline-block;border:1px solid #ffffff33"></span> ${l}
        </button>`).join('')}
    </div>
  </div>
  <div class="field">
    <label for="inpAccent">උච්ච වර්ණය (accent)</label>
    <div class="row">
      <input type="color" id="inpAccent" value="${SETTINGS.accent}" style="width:56px;height:38px;border:1px solid var(--line-strong);border-radius:8px;background:var(--panel-2)">
      <div class="row" style="gap:6px;flex-wrap:wrap">
        ${['#00a884', '#008069', '#7f66ff', '#ff7043', '#4fc3f7', '#ec407a', '#ffc107'].map(c =>
          `<button data-accent="${c}" style="width:26px;height:26px;border-radius:50%;background:${c};border:2px solid ${SETTINGS.accent === c ? 'var(--text)' : 'transparent'}" aria-label="${c}"></button>`).join('')}
      </div>
    </div>
  </div>
  <div class="field">
    <label for="rngFont">අකුරු ප්‍රමාණය — <b id="lblFont">${SETTINGS.fontSize}px</b></label>
    <input type="range" id="rngFont" min="12" max="22" step="1" value="${SETTINGS.fontSize}">
  </div>
  <div class="switch-row">
    <div class="lbl">ඩූඩල් බිතුපත<small>WhatsApp විලාසයේ SVG රටාව</small></div>
    <label class="switch"><input type="checkbox" id="swDoodle" ${SETTINGS.doodle ? 'checked' : ''} aria-label="doodle"><span></span></label>
  </div>
  <div class="field" style="margin-top:12px">
    <label for="rngWall">බිතුපත් දීප්තිය — <b id="lblWall">${Math.round(SETTINGS.wallpaperOpacity * 100)}%</b></label>
    <input type="range" id="rngWall" min="0.05" max="1" step="0.05" value="${SETTINGS.wallpaperOpacity}">
  </div>
  <div class="row wrap" style="gap:8px">
    <button class="btn sm" id="btnWallUpload"><svg width="15" height="15"><use href="#i-upload"/></svg> බිතුපතක් උඩුගත කරන්න</button>
    ${SETTINGS.wallpaper ? `<button class="btn sm" id="btnWallClear">ඉවත් කරන්න</button>` : ''}
  </div>
  <div class="switch-row" style="margin-top:12px">
    <div class="lbl">Enter = යවන්න<small>අක්‍රීය නම් Ctrl+Enter යවයි</small></div>
    <label class="switch"><input type="checkbox" id="swEnter" ${SETTINGS.enterToSend ? 'checked' : ''} aria-label="enter to send"><span></span></label>
  </div>
  <div class="switch-row">
    <div class="lbl">දැනුම් හඬ<small>WebAudio chime</small></div>
    <label class="switch"><input type="checkbox" id="swSound" ${SETTINGS.sound ? 'checked' : ''} aria-label="sound"><span></span></label>
  </div>
  <div class="switch-row">
    <div class="lbl">ස්වයං කියවීම<small>සෑම AI පිළිතුරක්ම හඬින් කියවන්න</small></div>
    <label class="switch"><input type="checkbox" id="swTts" ${SETTINGS.ttsAuto ? 'checked' : ''} aria-label="tts auto"><span></span></label>
  </div>
  <div class="field" style="margin-top:12px">
    <label for="selLang">භාෂාව (UI)</label>
    <select class="input" id="selLang">
      <option value="si" ${SETTINGS.lang === 'si' ? 'selected' : ''}>සිංහල (පෙරනිමි)</option>
      <option value="en" ${SETTINGS.lang === 'en' ? 'selected' : ''}>English</option>
    </select>
  </div>`;
}

/* ---------------- Prompt ---------------- */
function promptPaneHtml() {
  return `
  <div class="field">
    <label>පෙරනිමි ප්‍රොම්ප්ට්</label>
    <div class="row wrap" style="gap:8px">
      ${Object.entries(PRESETS).map(([k, p]) => `<button class="chip${SETTINGS.promptPreset === k && !SETTINGS.useCustomPrompt ? ' on' : ''}" data-preset="${k}">${escapeHtml(p.label)}</button>`).join('')}
    </div>
  </div>
  <div class="switch-row">
    <div class="lbl">අභිරුචි ප්‍රොම්ප්ට් භාවිත කරන්න<small>ඔබේම පද්ධති ප්‍රොම්ප්ට් එකක් ලියන්න</small></div>
    <label class="switch"><input type="checkbox" id="swCustomPrompt" ${SETTINGS.useCustomPrompt ? 'checked' : ''} aria-label="custom prompt"><span></span></label>
  </div>
  <div class="field" style="margin-top:12px">
    <label for="txPrompt">පද්ධති ප්‍රොම්ප්ට්</label>
    <textarea class="input" id="txPrompt" rows="14" placeholder="ඔබ සිංහල AI සහායකයෙකි...">${escapeHtml(SETTINGS.customSystemPrompt || '')}</textarea>
    <div class="hint">දැනට සක්‍රීය ප්‍රොම්ප්ට් පෙරදසුන පහත. "පෙරනිමියට" ඔබන්න සියල්ල යථා තත්ත්වයට පත් වේ.</div>
  </div>
  <div class="row wrap" style="gap:8px">
    <button class="btn sm" id="btnLoadPreset">සක්‍රීය පෙරනිමිය පූරණය කරන්න</button>
    <button class="btn sm" id="btnResetPrompt">පෙරනිමියට</button>
  </div>
  <div class="field" style="margin-top:16px">
    <label>ප්‍රොම්ප්ට් පෙරදසුන</label>
    <pre style="max-height:220px;overflow:auto;background:var(--panel-2);padding:10px;border-radius:9px;font-size:.7rem;line-height:1.5;white-space:pre-wrap">${escapeHtml(buildSystemPrompt().slice(0, 4000))}</pre>
  </div>`;
}

/* ---------------- Data ---------------- */
function dataPaneHtml() {
  const count = STATE.chats.filter(c => !c.deleted).length;
  return `
  <div class="field">
    <label>උපස්ථ / ප්‍රතිස්ථාපනය</label>
    <div class="row wrap" style="gap:8px">
      <button class="btn sm primary" id="btnExportAll"><svg width="15" height="15"><use href="#i-download"/></svg> සම්පූර්ණ උපස්ථය (JSON)</button>
      <button class="btn sm" id="btnImportAll"><svg width="15" height="15"><use href="#i-upload"/></svg> ආයාත කරන්න</button>
    </div>
    <div class="hint">චැට්, ගැලරිය, සැකසුම් සහ අනුවාද සියල්ල එක ගොනුවක.</div>
  </div>
  <div class="field">
    <label>දැනට</label>
    <div class="muted" style="font-size:.82rem;line-height:1.9">
      චැට්: <b>${count}</b><br>
      රූප (ගැලරිය): <b>${STATE.gallery.length}</b><br>
      පණිවිඩ: <b>${STATE.chats.reduce((n, c) => n + c.messages.length, 0)}</b><br>
      ගබඩාව: <b>${storageEngineLabel()}</b>
    </div>
  </div>
  <div class="field">
    <label>සංදර්භ කවුළුව (context)</label>
    <input class="input" id="inpContext" type="number" min="4000" max="200000" step="1000" value="${SETTINGS.contextChars}">
    <div class="hint">පැරණි පණිවිඩ මෙම අක්ෂර සීමාවට වඩා වැඩි වූ විට සාරාංශ සටහනකට සම්පීඩිත වේ (පෙරනිමි 24000).</div>
  </div>
  <div class="row wrap" style="gap:8px;margin-top:16px">
    <button class="btn sm" id="btnExportChatTxt">චැට් .txt</button>
    <button class="btn sm" id="btnExportChatJson">චැට් .json</button>
    <button class="btn sm" id="btnInstall">යෙදුම ස්ථාපනය (PWA)</button>
  </div>
  <div style="margin-top:22px;padding-top:14px;border-top:1px solid var(--line)">
    <button class="btn sm danger" id="btnWipe">සියලු දත්ත මකන්න</button>
  </div>
  <div class="hint" style="margin-top:18px;line-height:1.7">
    <b>සිංහල AI චැට්</b> · v1.0<br>
    OpenAI-අනුකූල API · client-side · GitHub Pages<br>
    පෙරනිමි මොඩලය: <code>${DEFAULT_MODEL}</code>
  </div>`;
}

function storageEngineLabel() { return 'IndexedDB'; }

/* ---------------- Wiring ---------------- */
function wireSettingsPane(which, close) {
  const pane = $('#settingsPane');
  const persist = () => saveSettings();

  pane.oninput = (e) => {
    const id = e.target.id;
    if (id === 'rngTemp') { SETTINGS.temperature = Number(e.target.value); $('#lblTemp').textContent = SETTINGS.temperature; persist(); }
    if (id === 'rngTopP') { SETTINGS.topP = Number(e.target.value); $('#lblTopP').textContent = SETTINGS.topP; persist(); }
    if (id === 'rngMaxTok') { SETTINGS.maxTokens = Number(e.target.value); $('#lblMaxTok').textContent = SETTINGS.maxTokens; persist(); }
    if (id === 'rngFont') { SETTINGS.fontSize = Number(e.target.value); $('#lblFont').textContent = SETTINGS.fontSize + 'px'; applySettingsToDom(); persist(); }
    if (id === 'rngWall') { SETTINGS.wallpaperOpacity = Number(e.target.value); $('#lblWall').textContent = Math.round(SETTINGS.wallpaperOpacity * 100) + '%'; applySettingsToDom(); persist(); }
    if (id === 'inpAccent') { SETTINGS.accent = e.target.value; applySettingsToDom(); persist(); }
    if (id === 'inpContext') { SETTINGS.contextChars = clamp(Number(e.target.value) || 24000, 4000, 200000); persist(); }
    if (id === 'txPrompt') { SETTINGS.customSystemPrompt = e.target.value; persist(); }
    if (id === 'inpApiKey') { SETTINGS.apiKey = e.target.value; persist(); }
    if (id === 'inpBaseUrl') { SETTINGS.baseUrl = e.target.value; persist(); }
    if (id === 'inpCustomModel') { SETTINGS.customModel = e.target.value; persist(); applySettingsToDom(); updateChatHeader(); }
    if (id === 'inpBackupModel') { SETTINGS.backupModel = e.target.value; persist(); }
    if (id === 'selRetries') { SETTINGS.retries = clamp(Number(e.target.value) || 0, 0, 1); persist(); }
  };

  pane.onchange = (e) => {
    const id = e.target.id;
    const map = { swStream: 'stream', swBackup: 'backupEnabled', swChip: 'showStatusChip', swDoodle: 'doodle', swEnter: 'enterToSend', swSound: 'sound', swTts: 'ttsAuto', swCustomPrompt: 'useCustomPrompt' };
    if (map[id]) { SETTINGS[map[id]] = e.target.checked; applySettingsToDom(); persist(); if (map[id] === 'useCustomPrompt' || id === 'swChip') renderMessages(); }
    if (id === 'selModel') { SETTINGS.model = e.target.value; SETTINGS.customModel = ''; saveSettings(); applySettingsToDom(); updateChatHeader(); const ci = $('#inpCustomModel'); if (ci) ci.value = ''; toast('මොඩලය: ' + SETTINGS.model, { type: 'ok' }); }
    if (id === 'selLang') { setLang(e.target.value); updateLangToggle(); wireSettingsPaneReload('look', close); toast(t('භාෂාව මාරු කරන්න') + ': ' + (SETTINGS.lang === 'en' ? 'English' : 'සිංහල'), { type: 'ok' }); }
  };

  pane.onclick = async (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.theme) { SETTINGS.theme = t.dataset.theme; applySettingsToDom(); persist(); wireSettingsPaneReload('look', close); }
    if (t.dataset.accent) { SETTINGS.accent = t.dataset.accent; applySettingsToDom(); persist(); wireSettingsPaneReload('look', close); }
    if (t.dataset.preset) {
      SETTINGS.promptPreset = t.dataset.preset; SETTINGS.useCustomPrompt = false;
      persist(); wireSettingsPaneReload('prompt', close);
      toast('ප්‍රොම්ප්ට්: ' + PRESETS[t.dataset.preset].label, { type: 'ok' });
    }
    if (t.dataset.max) { SETTINGS.maxTokens = Number(t.dataset.max); persist(); const r = $('#rngMaxTok'); if (r) { r.value = SETTINGS.maxTokens; $('#lblMaxTok').textContent = SETTINGS.maxTokens; } }
    if (t.id === 'btnToggleKey') {
      const inp = $('#inpApiKey');
      inp.type = inp.type === 'password' ? 'text' : 'password';
      t.textContent = inp.type === 'password' ? 'පෙන්වන්න' : 'සඟවන්න';
    }
    if (t.id === 'btnRefreshModels') {
      setBusy(t, true);
      try {
        const before = modelsFromCache().length;
        const list = await fetchModels();
        STATE.models = list;
        toast(MODELS_FETCHED_THIS_SESSION && list.length === before && before > 0
          ? `මෙම සැසියේ දැනටමත් ලබාගෙන ඇත — ${list.length} මොඩල (cache)`
          : `${list.length} මොඩල හමු විය.`, { type: 'ok' });
        wireSettingsPaneReload('model', close);
      } catch (err) {
        toast('මොඩල ලැයිස්තුව ලබා ගැනීම අසාර්ථක: ' + err.message, { type: 'error' });
      } finally { setBusy(t, false); }
    }
    if (t.id === 'btnTestApi') {
      /* No probe requests: the provider guard forbids extra endpoint hits.
         We report the resolved configuration instead of firing a request. */
      const out = $('#apiTestOut');
      out.style.color = 'var(--muted)';
      out.textContent = `ⓘ ${apiBase()} · ${activeModel()} · key ${(SETTINGS.apiKey || DEFAULT_API_KEY).slice(0, 8)}… · `
        + `${modelsFromCache().length} ${t('මොඩලය')} (cache) · retry ${Number(SETTINGS.retries) || 0} × 20s`;
    }
    if (t.id === 'btnWallUpload') { $('#wallpaperInput').click(); }
    if (t.id === 'btnWallClear') { SETTINGS.wallpaper = ''; applySettingsToDom(); persist(); wireSettingsPaneReload('look', close); }
    if (t.id === 'btnLoadPreset') {
      SETTINGS.customSystemPrompt = (PRESETS[SETTINGS.promptPreset] || PRESETS.assistant).prompt;
      persist(); wireSettingsPaneReload('prompt', close);
      toast('පෙරනිමිය පූරණය විය — සංස්කරණය කර අභිරුචි ලෙස සක්‍රීය කරන්න.', { type: 'ok' });
    }
    if (t.id === 'btnResetPrompt') {
      SETTINGS.customSystemPrompt = ''; SETTINGS.useCustomPrompt = false; SETTINGS.promptPreset = 'artist';
      persist(); wireSettingsPaneReload('prompt', close);
      toast('පෙරනිමියට පත් විය.', { type: 'ok' });
    }
    if (t.id === 'btnExportAll') exportBackup();
    if (t.id === 'btnImportAll') $('#importInput').click();
    if (t.id === 'btnExportChatTxt') exportChatFile(currentChat(), 'txt');
    if (t.id === 'btnExportChatJson') exportChatFile(currentChat(), 'json');
    if (t.id === 'btnInstall') installPwa();
    if (t.id === 'btnWipe') {
      const ok = await confirmDialog({ title: 'සියල්ල මකන්න?', message: 'සියලු චැට්, ගැලරිය සහ සැකසුම් ස්ථිරවම මකා දැමේ.', danger: true, confirmLabel: 'මකන්න' });
      if (!ok) return;
      await dbClear('chats'); await dbClear('gallery'); await dbClear('studio'); await dbClear('settings');
      localStorage.clear();
      toast('සියල්ල මකා දමන ලදී. නැවුම් කරමින්...', { type: 'ok' });
      setTimeout(() => location.reload(), 900);
    }
  };
}

function wireSettingsPaneReload(which, close) {
  $$('[data-stab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.stab === which)));
  $('#settingsPane').innerHTML = settingsPaneHtml(which);
  wireSettingsPane(which, close);
}

/* ---------------- Backup / export ---------------- */
async function exportBackup() {
  const payload = {
    app: 'sinhala-ai-chat',
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: { ...SETTINGS },
    chats: STATE.chats,
    gallery: STATE.gallery
  };
  const blob = new Blob([JSON.stringify(payload, null, 1)], { type: 'application/json' });
  downloadBlob(blob, `sinhala-ai-backup-${new Date().toISOString().slice(0, 10)}.json`);
  toast('උපස්ථය බාගත විය (' + fmtBytes(blob.size) + ')', { type: 'ok' });
}

async function importBackup(file) {
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!data || (!data.chats && !data.gallery)) throw new Error('වලංගු උපස්ථ ගොනුවක් නොවේ');
    const ok = await confirmDialog({ title: 'ආයාත කරන්න?', message: 'දැනට ඇති දත්ත සමඟ ඒකාබද්ධ වේ.', confirmLabel: 'ආයාත' });
    if (!ok) return;
    if (data.settings) {
      const { id, ...rest } = data.settings;
      SETTINGS = { ...DEFAULT_SETTINGS, ...rest, id: 'app' };
      await dbPut('settings', { ...SETTINGS });
      applySettingsToDom();
    }
    for (const c of (data.chats || [])) {
      const chat = normalizeChat(c);
      const i = STATE.chats.findIndex(x => x.id === chat.id);
      if (i > -1) STATE.chats[i] = chat; else STATE.chats.push(chat);
      await dbPut('chats', chat);
    }
    for (const g of (data.gallery || [])) {
      const i = STATE.gallery.findIndex(x => x.id === g.id);
      if (i > -1) STATE.gallery[i] = g; else STATE.gallery.unshift(g);
      await dbPut('gallery', g);
    }
    renderChatList(); renderMessages(); renderGallery();
    toast('ආයාතය සාර්ථක විය.', { type: 'ok' });
  } catch (e) {
    toast('ආයාතය අසාර්ථක: ' + e.message, { type: 'error' });
  }
}

function exportChatFile(chat, format = 'txt') {
  if (!chat) { toast('චැට් එකක් නැත.', { type: 'error' }); return; }
  const name = slug(chat.title);
  if (format === 'json') {
    const blob = new Blob([JSON.stringify(chat, null, 2)], { type: 'application/json' });
    downloadBlob(blob, `${name}.json`);
  } else {
    const blob = new Blob([chatToText(chat)], { type: 'text/plain;charset=utf-8' });
    downloadBlob(blob, `${name}.txt`);
  }
  toast('බාගත විය.', { type: 'ok' });
}

/* ---------------- Model picker (chat header chip) ---------------- */
function openModelPicker() {
  const chat = currentChat();
  const models = STATE.models || [];
  const list = Array.from(new Set([...models.map(m => m.id), DEFAULT_MODEL, SETTINGS.model])).filter(Boolean);
  const m = openModal({
    title: 'මොඩලය තෝරන්න',
    body: `<div class="field">
        <label for="mpSel">මෙම චැට් එකේ මොඩලය</label>
        <select class="input" id="mpSel">
          <option value="">— ගෝලීය පෙරනිමිය (${escapeHtml(activeModel())}) —</option>
          ${list.map(id => `<option value="${escapeAttr(id)}" ${chat && chat.model === id ? 'selected' : ''}>${escapeHtml(id)}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label for="mpCustom">අභිරුචි මොඩල ID</label>
        <input class="input" id="mpCustom" placeholder="මොඩල ID ලියන්න">
      </div>
      <div class="row" style="gap:8px"><button class="btn sm" id="mpRefresh"><svg width="15" height="15"><use href="#i-refresh"/></svg> ලැයිස්තුව නැවුම් කරන්න</button>
      <span class="muted" style="font-size:.74rem">${models.length} මොඩල ලබා ගන්නා ලදී</span></div>`,
    foot: `<button class="btn ghost" data-cancel>අවලංගු</button><button class="btn primary" data-ok>යොදන්න</button>`,
    onMount(body, close, overlay) {
      overlay.querySelector('[data-cancel]').onclick = close;
      overlay.querySelector('[data-ok]').onclick = () => {
        const sel = $('#mpSel').value;
        const custom = $('#mpCustom').value.trim();
        if (chat) { chat.model = custom || sel || ''; saveChat(chat); }
        if (custom) { SETTINGS.customModel = custom; saveSettings(); }
        applySettingsToDom(); updateChatHeader(); renderChatList();
        toast('මොඩලය යොදන ලදී: ' + (custom || sel || activeModel()), { type: 'ok' });
        close();
      };
      $('#mpRefresh').onclick = async (ev) => {
        const btn = ev.currentTarget;
        setBusy(btn, true);
        try {
          STATE.models = await fetchModels();
          const sel = $('#mpSel');
          sel.innerHTML = `<option value="">— ගෝලීය පෙරනිමිය (${escapeHtml(activeModel())}) —</option>` +
            STATE.models.map(m2 => `<option value="${escapeAttr(m2.id)}">${escapeHtml(m2.id)}</option>`).join('');
          toast(`${STATE.models.length} මොඩල හමු විය.`, { type: 'ok' });
        } catch (e) { toast('අසාර්ථක: ' + e.message, { type: 'error' }); }
        finally { setBusy(btn, false); }
      };
    }
  });
}
