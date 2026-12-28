/* ============================================================
   03 — API CLIENT (OpenAI-compatible REST, streaming + retries)
   ============================================================ */

class ApiError extends Error {
  constructor(message, { status = 0, retryable = false, code = '' } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.retryable = retryable;
    this.code = code;
  }
}

function apiBase() {
  return (SETTINGS.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
}

function apiHeaders(extra = {}) {
  return {
    'Content-Type': 'application/json',
    Authorization: 'Bearer ' + (SETTINGS.apiKey || DEFAULT_API_KEY),
    ...extra
  };
}

function classifyHttpError(status, bodyText) {
  let msg = '';
  try {
    const j = JSON.parse(bodyText);
    msg = j?.error?.message || j?.message || j?.detail || '';
  } catch { msg = (bodyText || '').slice(0, 240); }
  /* Provider guard: 401/403/429 are terminal — never retried, never probed.
     Only genuinely transient failures (5xx, 408, network) may be retried once. */
  const retryable = status === 408 || status >= 500;
  const friendly = {
    401: 'API යතුර වැරදියි හෝ කල් ඉකුත් වී ඇත.',
    403: 'ප්‍රවේශය අවහිර කර ඇත (403) — නැවත උත්සාහ නොකෙරේ.',
    404: 'මොඩලය හෝ endpoint එක හමු නොවිණි.',
    413: 'ඉල්ලීම විශාල වැඩියි.',
    429: 'ඉල්ලීම් සීමාව ඉක්මවා ඇත (429) — නැවත උත්සාහ නොකෙරේ.',
    500: 'සේවාදායක දෝෂයක් (500).',
    502: 'Gateway දෝෂයක් (502).',
    503: 'සේවාව තාවකාලිකව නොමැත (503).',
    504: 'Gateway කාලය ඉක්මවා ඇත (504).'
  }[status] || `දෝෂයක් සිදු විය (HTTP ${status}).`;
  return new ApiError(friendly + (msg ? ' — ' + String(msg).slice(0, 200) : ''), { status, retryable });
}

/* ---------------- Models ----------------
   GET /v1/models is called at most ONCE per session and cached for 24h in
   localStorage.  There is no polling, no scheduled refresh and no probing of
   any other endpoint — this is a hard requirement of the provider's guard. */
const MODELS_CACHE_KEY = 'sac.models.v1';
const MODELS_TTL_MS = 24 * 60 * 60 * 1000;
let MODELS_CACHE = (() => {
  try {
    const raw = localStorage.getItem(MODELS_CACHE_KEY);
    const j = raw ? JSON.parse(raw) : null;
    if (j && Array.isArray(j.list)) return { at: Number(j.at) || 0, list: j.list };
  } catch { /* ignore corrupt cache */ }
  return { at: 0, list: [] };
})();
let MODELS_FETCHED_THIS_SESSION = false;

/* Hard floor for the single allowed retry (provider guard: no retry storms). */
const MIN_RETRY_BACKOFF_MS = 20000;

/* Observability: every request to the provider increments this counter. */
let API_CALL_COUNT = 0;

function modelsFromCache() {
  return (MODELS_CACHE.list || []).slice();
}

function modelsCacheFresh() {
  return MODELS_CACHE.list.length > 0 && Date.now() - MODELS_CACHE.at < MODELS_TTL_MS;
}

/**
 * Fetch the model list exactly once (cached).  `force` only works when this
 * session has not fetched yet AND the persistent cache is unusable; callers
 * should treat a cached return as success.
 */
async function fetchModels({ force = false } = {}) {
  if (modelsCacheFresh()) return modelsFromCache();
  if (MODELS_FETCHED_THIS_SESSION) return modelsFromCache();
  MODELS_FETCHED_THIS_SESSION = true;
  API_CALL_COUNT++;
  const res = await fetch(apiBase() + '/models', { headers: apiHeaders() });
  if (!res.ok) throw classifyHttpError(res.status, await res.text().catch(() => ''));
  const json = await res.json();
  const list = (json.data || json.models || []).map(m => ({
    id: m.id || m.name,
    owned_by: m.owned_by || m.ownedBy || '',
    context: m.context_length || m.context_window || m.max_context || null,
    maxOut: m.max_output_tokens || null
  })).filter(m => m.id);
  MODELS_CACHE = { at: Date.now(), list };
  try { localStorage.setItem(MODELS_CACHE_KEY, JSON.stringify(MODELS_CACHE)); } catch { /* quota */ }
  return modelsFromCache();
}

/* ---------------- Streaming sanitizer (banner-aware) ---------------- */
function createStreamSanitizer() {
  let out = '';
  let lineBuf = '';
  let skipping = false;
  let nonEmpty = 0;
  let decided = false;
  let emittedAny = false;
  let partialRaw = '';   // raw chars of the current line already pushed to the view

  const clean = (s) => stripInvisible(s);

  function acceptLine(line) {
    const isBlank = !line.trim();
    if (!isBlank) nonEmpty++;
    if (nonEmpty > 2) decided = true;
    if (!decided && !skipping && ADMIN_LINE_RE.test(line)) { skipping = true; return false; }
    if (skipping) { if (SEP_LINE_RE.test(line)) skipping = false; return false; }
    if (!emittedAny) {
      if (isBlank || SEP_LINE_RE.test(line)) return false;
      emittedAny = true;
      return true;
    }
    return true;
  }

  return {
    push(chunk) {
      let added = '';
      lineBuf += chunk;
      let idx;
      while ((idx = lineBuf.indexOf('\n')) !== -1) {
        const line = lineBuf.slice(0, idx);
        lineBuf = lineBuf.slice(idx + 1);
        const ok = acceptLine(line);
        if (partialRaw) {
          if (ok) added += clean(line.slice(partialRaw.length)) + '\n';
          partialRaw = '';
        } else if (ok) {
          added += clean(line) + '\n';
        }
      }
      if (!skipping && emittedAny && lineBuf.length && !partialRaw) {
        partialRaw = lineBuf;
        added += clean(lineBuf);
      }
      out += added;
      return out;
    },
    reset() { out = ''; lineBuf = ''; skipping = false; nonEmpty = 0; decided = false; emittedAny = false; partialRaw = ''; }
  };
}

/* ---------------- Core completion ---------------- */
/**
 * Run a chat completion with same-model retries.
 * @returns {Promise<{text:string, usage:object, latencyMs:number, model:string, ttftMs:number, streamed:boolean}>}
 */
async function runCompletion({
  messages, model = activeModel(), onToken, signal,
  temperature = SETTINGS.temperature, maxTokens = SETTINGS.maxTokens, topP = SETTINGS.topP,
  useStream = SETTINGS.stream, onRetry, onStatus
} = {}) {
  /* Guard discipline: exactly one sequential attempt, at most ONE retry, and
     the retry waits >= 20s (plus jitter) so the provider never sees a burst. */
  const retries = clamp(Number(SETTINGS.retries) || 0, 0, 1);
  let lastErr = null;
  let preferNonStream = false;   // set when a stream broke → the retry goes non-streaming

  for (let attempt = 0; attempt <= retries; attempt++) {
    if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
    if (attempt > 0) {
      /* Guard discipline: the single retry waits >= 20s (+ jitter) so the
         provider never sees a burst; nothing runs in parallel. */
      const backoff = MIN_RETRY_BACKOFF_MS + Math.round(Math.random() * 3000);
      onRetry && onRetry({ attempt, max: retries, waitMs: backoff, error: lastErr });
      await sleep(backoff);
      if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
    }
    try {
      const started = performance.now();
      if (useStream && !preferNonStream) {
        try {
          return await streamOnce({ messages, model, onToken, signal, temperature, maxTokens, topP, started, onStatus });
        } catch (err) {
          if (err.name === 'AbortError') throw err;
          if (err.code === 'NO_TOKENS' || err.code === 'STREAM_FAIL') {
            /* The broken stream *is* the failure: fall back once, but only
               through the normal retry path (20s later, same model). */
            preferNonStream = true;
            onStatus && onStatus('stream-fallback', err);
          }
          throw err;
        }
      }
      return await nonStreamOnce({ messages, model, signal, temperature, maxTokens, topP, started, onToken });
    } catch (err) {
      if (err.name === 'AbortError') throw err;
      lastErr = err;
      const retryable = err instanceof ApiError ? err.retryable : true;
      if (!retryable || attempt === retries) break;
    }
  }
  throw lastErr || new ApiError('නොදන්නා දෝෂයක්', { status: 0, retryable: true });
}

function buildPayload({ messages, model, temperature, maxTokens, topP, stream }) {
  const payload = {
    model,
    messages,
    temperature: Number(temperature),
    max_tokens: clamp(Number(maxTokens) || 32768, 64, 128000),
    top_p: Number(topP) || 1,
    stream
  };
  if (stream) payload.stream_options = { include_usage: true };
  return payload;
}

async function streamOnce({ messages, model, onToken, signal, temperature, maxTokens, topP, started, onStatus }) {
  const ctrl = new AbortController();
  const onAbort = () => ctrl.abort();
  signal && signal.addEventListener('abort', onAbort, { once: true });
  let timedOut = false;
  let firstTokenTimer = setTimeout(() => { timedOut = true; ctrl.abort(); }, 20000);
  const clearFirst = () => { clearTimeout(firstTokenTimer); firstTokenTimer = null; };

  let res;
  try {
    API_CALL_COUNT++;
    res = await fetch(apiBase() + '/chat/completions', {
      method: 'POST',
      headers: apiHeaders({ Accept: 'text/event-stream' }),
      body: JSON.stringify(buildPayload({ messages, model, temperature, maxTokens, topP, stream: true })),
      signal: ctrl.signal
    });
  } catch (e) {
    clearFirst();
    if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
    if (timedOut) throw new ApiError('ප්‍රතිචාරය ප්‍රමාද වැඩියි.', { code: 'NO_TOKENS', retryable: true });
    throw new ApiError('ජාල සම්බන්ධතා දෝෂයක්. අන්තර්ජාලය පරීක්ෂා කරන්න.', { retryable: true });
  }

  if (!res.ok) {
    clearFirst();
    const bodyText = await res.text().catch(() => '');
    if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
    throw classifyHttpError(res.status, bodyText);
  }

  const ctype = (res.headers.get('content-type') || '').toLowerCase();
  if (!res.body || ctype.includes('application/json')) {
    clearFirst();
    const json = await res.json();
    const text = json?.choices?.[0]?.message?.content || '';
    const clean = stripAdminBanner(typeof text === 'string' ? text : JSON.stringify(text));
    onToken && onToken(clean, { final: true });
    return {
      text: clean, usage: json.usage || {}, latencyMs: performance.now() - started,
      model: json.model || model, ttftMs: performance.now() - started, streamed: false
    };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  const sanitizer = createStreamSanitizer();
  let buffer = '';
  let fullRaw = '';
  let usage = {};
  let ttft = 0;
  let gotToken = false;
  let serverModel = model;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nl;
      while ((nl = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, nl).replace(/\r$/, '');
        buffer = buffer.slice(nl + 1);
        if (!line || line.startsWith(':')) continue;
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') { buffer = ''; break; }
        let json;
        try { json = JSON.parse(data); } catch { continue; }
        if (json.usage) usage = json.usage;
        if (json.model) serverModel = json.model;
        const delta = json?.choices?.[0]?.delta;
        const piece = delta?.content;
        if (typeof piece === 'string' && piece.length) {
          if (!gotToken) { gotToken = true; ttft = performance.now() - started; clearFirst(); }
          fullRaw += piece;
          const shown = sanitizer.push(piece);
          onToken && onToken(shown, { partial: true });
        } else if (Array.isArray(piece)) {
          const joined = piece.map(p => p?.text || '').join('');
          if (joined) {
            if (!gotToken) { gotToken = true; ttft = performance.now() - started; clearFirst(); }
            fullRaw += joined;
            onToken && onToken(sanitizer.push(joined), { partial: true });
          }
        }
        const finish = json?.choices?.[0]?.finish_reason;
        if (finish && finish !== 'null') { /* keep reading for usage */ }
      }
    }
  } catch (err) {
    clearFirst();
    if (signal?.aborted) {
      const finalText = stripAdminBanner(fullRaw);
      onToken && onToken(finalText, { final: true });
      return { text: finalText, usage, latencyMs: performance.now() - started, model: serverModel, ttftMs: ttft, streamed: true, aborted: true };
    }
    // Stream broke mid-way but we already have text → keep it
    if (fullRaw.trim().length > 0) {
      const finalText = stripAdminBanner(fullRaw);
      onToken && onToken(finalText, { final: true });
      return { text: finalText, usage, latencyMs: performance.now() - started, model: serverModel, ttftMs: ttft, streamed: true, partial: true };
    }
    throw new ApiError('ප්‍රවාහය බිඳ වැටුණි.', { code: 'STREAM_FAIL', retryable: true });
  }
  clearFirst();
  if (!fullRaw.trim().length) throw new ApiError('හිස් ප්‍රතිචාරයක්.', { code: 'NO_TOKENS', retryable: true });

  const finalText = stripAdminBanner(fullRaw);
  onToken && onToken(finalText, { final: true });
  return {
    text: finalText,
    usage,
    latencyMs: performance.now() - started,
    model: serverModel,
    ttftMs: ttft,
    streamed: true
  };
}

async function nonStreamOnce({ messages, model, signal, temperature, maxTokens, topP, started, onToken }) {
  const ctrl = new AbortController();
  const onAbort = () => ctrl.abort();
  signal && signal.addEventListener('abort', onAbort, { once: true });
  const timeout = setTimeout(() => ctrl.abort(), 180000);
  let res;
  try {
    API_CALL_COUNT++;
    res = await fetch(apiBase() + '/chat/completions', {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify(buildPayload({ messages, model, temperature, maxTokens, topP, stream: false })),
      signal: ctrl.signal
    });
  } catch (e) {
    clearTimeout(timeout);
    if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
    throw new ApiError('ජාල සම්බන්ධතා දෝෂයක්. අන්තර්ජාලය පරීක්ෂා කරන්න.', { retryable: true });
  }
  clearTimeout(timeout);
  if (!res.ok) {
    const bodyText = await res.text().catch(() => '');
    if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
    throw classifyHttpError(res.status, bodyText);
  }
  const json = await res.json();
  const raw = json?.choices?.[0]?.message?.content;
  const text = typeof raw === 'string' ? raw : Array.isArray(raw) ? raw.map(p => p?.text || '').join('') : '';
  const clean = stripAdminBanner(text);
  const latency = performance.now() - started;
  onToken && onToken(clean, { final: true, notStreamed: true });
  return { text: clean, usage: json.usage || {}, latencyMs: latency, model: json.model || model, ttftMs: latency, streamed: false };
}

/* ---------------- System prompt context window ---------------- */
function buildApiMessages(chat) {
  const sys = buildSystemPrompt();
  const msgs = [{ role: 'system', content: sys }];
  const history = trimHistory(chat.messages, SETTINGS.contextChars);
  for (const m of history) {
    if (m.role === 'user') {
      const parts = [];
      let text = m.text || '';
      if (m.quoted) text = `(පිළිතුරු දෙන පණිවිඩය: "${String(m.quoted.text).slice(0, 400)}")\n` + text;
      parts.push({ type: 'text', text });
      (m.attachments || []).forEach(a => {
        if (a.kind === 'image' && a.dataUrl) parts.push({ type: 'image_url', image_url: { url: a.dataUrl } });
      });
      if (parts.length === 1 && !(m.attachments || []).some(a => a.kind === 'image')) {
        msgs.push({ role: 'user', content: text });
      } else {
        msgs.push({ role: 'user', content: parts });
      }
    } else if (m.role === 'ai' && m.text) {
      msgs.push({ role: 'assistant', content: m.text });
    }
  }
  return msgs;
}

/* Keep last N chars, compress older turns into one summary note */
function trimHistory(messages, budget) {
  const usable = messages.filter(m => (m.text && m.text.trim()) || (m.attachments || []).length);
  let total = usable.reduce((n, m) => n + (m.text || '').length, 0);
  if (total <= budget) return usable;
  const out = [];
  let acc = 0;
  for (let i = usable.length - 1; i >= 0; i--) {
    const m = usable[i];
    const len = (m.text || '').length;
    if (acc + len > budget && out.length >= 2) {
      const older = usable.slice(0, i + 1);
      const gist = older.slice(-8).map(x => `- ${x.role === 'user' ? 'පරිශීලක' : 'AI'}: ${String(x.text || '').replace(/\s+/g, ' ').slice(0, 110)}`).join('\n');
      out.unshift({
        role: 'user', text: `[සංක්ෂිප්ත සන්දර්භය — කලින් සිදු වූ දේ]\n${gist}`, synthetic: true
      });
      break;
    }
    acc += len;
    out.unshift(m);
  }
  return out;
}
