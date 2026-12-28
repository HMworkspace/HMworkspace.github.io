/* ============================================================
   02 — PERSISTENCE (IndexedDB with graceful fallback)
   ============================================================ */
const DB_NAME = 'sinhala-ai-chat';
const DB_VERSION = 1;
const STORES = ['chats', 'gallery', 'settings', 'studio'];

let _dbPromise = null;

function openDb() {
  if (_dbPromise) return _dbPromise;
  _dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('no-idb'));
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = req.result;
      STORES.forEach((s) => { if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' }); });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('idb-open-failed'));
    req.onblocked = () => reject(new Error('idb-blocked'));
  }).catch((err) => { console.warn('[db] IndexedDB unavailable, using fallback', err); return null; });
  return _dbPromise;
}

/* Fallback storage: localStorage (single JSON doc per store) */
const LS_PREFIX = 'sac:';
function lsRead(store) {
  try { return JSON.parse(localStorage.getItem(LS_PREFIX + store) || '[]'); } catch { return []; }
}
function lsWrite(store, arr) {
  try { localStorage.setItem(LS_PREFIX + store, JSON.stringify(arr)); } catch (e) { console.warn('[db] localStorage full', e); }
}

async function dbPut(store, value) {
  const db = await openDb();
  if (!db) {
    const arr = lsRead(store).filter(x => x.id !== value.id);
    arr.push(value); lsWrite(store, arr); return value;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(value);
    tx.oncomplete = () => resolve(value);
    tx.onerror = () => {
      // Quota exceeded → trim gallery thumbnails then retry once
      if (tx.error && tx.error.name === 'QuotaExceededError') {
        reject(tx.error);
      } else reject(tx.error);
    };
  });
}

async function dbGet(store, id) {
  const db = await openDb();
  if (!db) return lsRead(store).find(x => x.id === id) || null;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function dbAll(store) {
  const db = await openDb();
  if (!db) return lsRead(store);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function dbDel(store, id) {
  const db = await openDb();
  if (!db) { lsWrite(store, lsRead(store).filter(x => x.id !== id)); return; }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function dbClear(store) {
  const db = await openDb();
  if (!db) { lsWrite(store, []); return; }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/* ---------------- Settings store ---------------- */
const DEFAULT_API_KEY = 'bariska_Rgjwcw7Ly0uvWr4sWHLxIV3mS05ZHj2hxBo9W2Tj';
const DEFAULT_BASE_URL = 'https://api.bariska.cloud/v1';
const DEFAULT_MODEL = 'deepseek-v4-1-flash-uncensored';

const DEFAULT_SETTINGS = {
  id: 'app',
  apiKey: DEFAULT_API_KEY,
  baseUrl: DEFAULT_BASE_URL,
  model: DEFAULT_MODEL,
  customModel: '',
  temperature: 0.85,
  maxTokens: 32768,
  topP: 1,
  stream: true,
  retries: 1,                   // guard: 0 or 1 only, >=20s backoff
  backupModel: '',
  backupEnabled: false,
  promptPreset: 'artist',       // assistant | artist | coder
  customSystemPrompt: '',
  useCustomPrompt: false,
  theme: 'dark',                // dark | light | oled
  accent: '#00a884',
  fontSize: 15,
  doodle: true,
  wallpaper: '',
  wallpaperOpacity: 0.18,
  lang: 'si',                   // si | en
  enterToSend: true,
  sound: true,
  ttsAuto: false,
  autoTitle: true,
  contextChars: 24000,
  voiceLang: 'si-LK',
  showStatusChip: true
};

let SETTINGS = { ...DEFAULT_SETTINGS };

function applySettingsToDom() {
  document.documentElement.dataset.theme = SETTINGS.theme;
  document.documentElement.style.setProperty('--accent', SETTINGS.accent);
  document.documentElement.style.setProperty('--accent-ink',
    pickInkFor(SETTINGS.accent));
  document.documentElement.style.setProperty('--fs', SETTINGS.fontSize + 'px');
  document.documentElement.lang = SETTINGS.lang === 'si' ? 'si' : 'en';
  const main = $('#main');
  if (main) {
    main.classList.toggle('no-doodle', !SETTINGS.doodle);
    if (SETTINGS.wallpaper) {
      main.style.setProperty('--wallpaper', `url("${SETTINGS.wallpaper}")`);
      main.style.setProperty('--wallpaper-opacity', String(SETTINGS.wallpaperOpacity));
    } else {
      main.style.setProperty('--wallpaper', 'none');
    }
  }
  const chip = $('#modelChipText');
  if (chip) chip.textContent = activeModel();
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.content = SETTINGS.theme === 'light' ? '#efeae2' : SETTINGS.theme === 'oled' ? '#000000' : '#0b141a';
}

function pickInkFor(hex) {
  const c = hex.replace('#', '');
  if (c.length !== 6) return '#0b141a';
  const r = parseInt(c.slice(0, 2), 16), g = parseInt(c.slice(2, 4), 16), b = parseInt(c.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? '#0b141a' : '#ffffff';
}

function activeModel() {
  return (SETTINGS.customModel && SETTINGS.customModel.trim()) || SETTINGS.model || DEFAULT_MODEL;
}

const saveSettings = debounce(async () => {
  try { await dbPut('settings', { ...SETTINGS }); } catch (e) { console.warn('[settings] save failed', e); }
}, 250);

async function loadSettings() {
  try {
    const s = await dbGet('settings', 'app');
    if (s) {
      const { id, ...rest } = s;
      SETTINGS = { ...DEFAULT_SETTINGS, ...rest };
    }
  } catch (e) { console.warn('[settings] load failed', e); }
  // Model must never be silently empty
  if (!SETTINGS.model) SETTINGS.model = DEFAULT_MODEL;
  applySettingsToDom();
  return SETTINGS;
}

function setSetting(key, value, { persist = true, render = false } = {}) {
  SETTINGS[key] = value;
  applySettingsToDom();
  if (persist) saveSettings();
  if (render && typeof renderAll === 'function') renderAll();
}
