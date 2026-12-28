/* ============================================================
   06a — RENDER ENGINE
   Sandboxed offscreen iframe → canvas capture / SVG rasterisation
   ============================================================ */

const TAG_S = '<' + 'script>';
const TAG_E = '<' + '/script>';

const PRELUDE_JS = `
(function(){
  var rid = window.__RID || '';
  var sentReady = false;
  function post(msg){ msg.rid = rid; try { parent.postMessage(msg, '*'); } catch(e){} }
  window.__artifactPost = post;

  /* Force WebGL contexts to keep their drawing buffer so toDataURL() works */
  var origGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function(type, attrs){
    if (type === '2d') return origGetContext.call(this, type, attrs);
    attrs = attrs ? Object.assign({}, attrs) : {};
    attrs.preserveDrawingBuffer = true;
    if (attrs.antialias === undefined) attrs.antialias = true;
    if (!attrs.powerPreference) attrs.powerPreference = 'high-performance';
    return origGetContext.call(this, type, attrs);
  };

  var errCount = 0;
  window.addEventListener('error', function(e){
    if (errCount++ > 6) return;
    post({ type: 'artifact-error', message: String((e && e.message) || 'දෝෂයක්'),
           line: e && e.lineno, col: e && e.colno,
           stack: e && e.error && e.error.stack ? String(e.error.stack).slice(0, 1200) : '' });
  });
  window.addEventListener('unhandledrejection', function(e){
    var r = e && e.reason;
    post({ type: 'artifact-error', message: 'Promise: ' + String((r && (r.message || r)) || 'unknown') });
  });
  var origError = console.error;
  console.error = function(){
    try {
      post({ type: 'artifact-console', level: 'error',
        text: Array.prototype.map.call(arguments, function(a){
          try { return (a && typeof a === 'object') ? JSON.stringify(a) : String(a); } catch(err){ return String(a); }
        }).join(' ') });
    } catch(e){}
    origError.apply(console, arguments);
  };

  window.__artifactReady = function(){
    if (sentReady) return;
    sentReady = true;
    post({ type: 'artifact-ready' });
  };

  function biggestCanvas(){
    var list = Array.prototype.slice.call(document.querySelectorAll('canvas'));
    list.sort(function(a,b){ return (b.width*b.height) - (a.width*a.height); });
    for (var i=0;i<list.length;i++){
      if (list[i].width > 2 && list[i].height > 2) return list[i];
    }
    return null;
  }

  function svgString(){
    var svg = document.querySelector('svg');
    if (!svg) return null;
    try {
      var clone = svg.cloneNode(true);
      if (!clone.getAttribute('xmlns')) clone.setAttribute('xmlns','http://www.w3.org/2000/svg');
      var vb = (clone.getAttribute('viewBox') || '').split(/[\\s,]+/).map(Number);
      if (vb.length === 4) {
        clone.setAttribute('width', vb[2]);
        clone.setAttribute('height', vb[3]);
      }
      return new XMLSerializer().serializeToString(clone);
    } catch(e){ return null; }
  }

  function capture(tries){
    tries = tries || 0;
    var cv = biggestCanvas();
    if (cv) {
      var url = '';
      try { url = cv.toDataURL('image/png'); } catch(err){ post({ type:'artifact-error', message:'toDataURL: ' + err }); }
      if (url && url.length > 2600) {
        post({ type: 'artifact-capture-result', kind: 'canvas', dataUrl: url, width: cv.width, height: cv.height });
        return;
      }
      if (tries < 4) { setTimeout(function(){ capture(tries+1); }, 420); return; }
    }
    var s = svgString();
    if (s) { post({ type: 'artifact-capture-result', kind: 'svg', svg: s }); return; }
    if (tries < 3) { setTimeout(function(){ capture(tries+1); }, 420); return; }
    post({ type: 'artifact-blank' });
  }

  window.addEventListener('message', function(e){
    var d = e.data || {};
    if (d.type === 'artifact-capture' && (!d.rid || d.rid === rid)) {
      requestAnimationFrame(function(){ setTimeout(capture, 60); });
    }
  });

  /* If the code never calls __artifactReady, fire it after load + idle */
  window.addEventListener('load', function(){
    setTimeout(function(){ window.__artifactReady(); }, 900);
    setTimeout(function(){ window.__artifactReady(); }, 2600);
  });
  setTimeout(function(){ window.__artifactReady(); }, 6000);
})();
`;

function buildHarnessDoc({ code, lang, seed, rid }) {
  const isFullDoc = /<html[\s>]/i.test(code) || /<!doctype/i.test(code) || /<body[\s>]/i.test(code);
  const seedy = withSeed(code, seed);
  const headBits = `<meta charset="utf-8"><base target="_blank">` +
    TAG_S + `window.__RID=${JSON.stringify(rid)};window.__SEED=${Number(seed) || 0};` + TAG_E +
    TAG_S + PRELUDE_JS + TAG_E +
    `<style>html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#05070a;}</style>`;
  if (isFullDoc) {
    let doc = seedy;
    if (!/^<!doctype/i.test(doc)) doc = '<!doctype html>\n' + doc;
    if (/<head[^>]*>/i.test(doc)) return doc.replace(/<head[^>]*>/i, (m) => m + headBits);
    if (/<html[^>]*>/i.test(doc)) return doc.replace(/<html[^>]*>/i, (m) => m + '<head>' + headBits + '</head>');
    return `<!doctype html><html><head>${headBits}</head><body>${doc}</body></html>`;
  }
  return `<!doctype html><html><head>${headBits}</head><body>${seedy}</body></html>`;
}

const RENDER_CACHE = new Map(); // key: lang|seed|w|h|hash → {dataUrl|svg}

function hashStr(s = '') {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

/**
 * Render artifact code to a PNG data URL (or SVG markup) at a given pixel size.
 * @returns {Promise<{dataUrl?:string, svg?:string, width:number, height:number, kind:string}>}
 */
function renderCodeToImage({ code, lang, seed = readCodeSeed(code), width = 1280, height = 720, timeout = 20000, onProgress }) {
  const cacheKey = `${lang}|${seed}|${width}x${height}|${hashStr(code)}`;
  if (RENDER_CACHE.has(cacheKey)) return Promise.resolve(RENDER_CACHE.get(cacheKey));

  if (lang === 'svg') {
    return svgStringToPng(code, width, height).then(res => {
      RENDER_CACHE.set(cacheKey, res);
      return res;
    });
  }

  const rid = uid('r');
  return new Promise((resolve, reject) => {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('sandbox', 'allow-scripts allow-pointer-lock');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.cssText = `position:fixed;left:-12000px;top:0;width:${width}px;height:${height}px;border:0;opacity:0;pointer-events:none;`;
    let done = false;
    let readyTimer = null;
    let globalTimer = null;
    const errors = [];

    function cleanup() {
      clearTimeout(readyTimer); clearTimeout(globalTimer);
      window.removeEventListener('message', onMsg);
      setTimeout(() => { try { iframe.remove(); } catch (e) { } }, 60);
    }
    function finish(res) {
      if (done) return; done = true; cleanup();
      RENDER_CACHE.set(cacheKey, res);
      resolve(res);
    }
    function fail(err) {
      if (done) return; done = true; cleanup();
      reject(err);
    }

    function requestCapture() {
      if (done) return;
      try { iframe.contentWindow.postMessage({ type: 'artifact-capture', rid }, '*'); } catch (e) { }
    }

    function onMsg(e) {
      if (!e.source || e.source !== iframe.contentWindow) return;
      const d = e.data || {};
      if (d.rid && d.rid !== rid) return;
      if (d.type === 'artifact-error') {
        errors.push(d.message + (d.line ? ` (පේළිය ${d.line}${d.col ? ':' + d.col : ''})` : ''));
        onProgress && onProgress({ errors: errors.slice() });
      } else if (d.type === 'artifact-console' && d.level === 'error') {
        onProgress && onProgress({ console: d.text });
      } else if (d.type === 'artifact-ready') {
        clearTimeout(readyTimer);
        setTimeout(requestCapture, 90);
      } else if (d.type === 'artifact-capture-result') {
        if (d.kind === 'svg' && d.svg) {
          svgStringToPng(d.svg, width, height).then(finish).catch(fail);
        } else if (d.dataUrl) {
          finish({ dataUrl: d.dataUrl, width: d.width || width, height: d.height || height, kind: 'canvas' });
        }
      } else if (d.type === 'artifact-blank') {
        fail(new ArtifactRenderError('රූපයක් ජනනය නොවිණි (හිස් canvas).', errors));
      }
    }

    window.addEventListener('message', onMsg);
    iframe.srcdoc = buildHarnessDoc({ code, lang, seed, rid });
    document.body.appendChild(iframe);

    readyTimer = setTimeout(() => { requestCapture(); }, timeout * 0.62);
    globalTimer = setTimeout(() => {
      if (done) return;
      requestCapture();
      setTimeout(() => {
        fail(new ArtifactRenderError('render කේතය කාලය ඉක්මවා ගියේය.', errors));
      }, 2500);
    }, timeout);
  });
}

class ArtifactRenderError extends Error {
  constructor(message, errors = []) {
    super(message);
    this.name = 'ArtifactRenderError';
    this.errors = errors;
  }
}

/* ---------------- SVG rasterisation (true vector → raster) ---------------- */
function normalizeSvg(svgText) {
  let s = String(svgText).trim();
  s = stripInvisible(s);
  if (!/^<svg/i.test(s)) {
    const at = s.indexOf('<svg');
    if (at > -1) s = s.slice(at);
  }
  if (!/xmlns=/.test(s)) s = s.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  // Ensure explicit width/height exist based on viewBox so <img> has an intrinsic size
  const vbM = s.match(/viewBox\s*=\s*["']([^"']+)["']/i);
  const wM = s.match(/<svg[^>]*\swidth\s*=\s*["']([\d.]+)/i);
  const hM = s.match(/<svg[^>]*\sheight\s*=\s*["']([\d.]+)/i);
  let vw = 1024, vh = 1024;
  if (vbM) {
    const p = vbM[1].split(/[\s,]+/).map(Number);
    if (p.length === 4 && p[2] > 0 && p[3] > 0) { vw = p[2]; vh = p[3]; }
  } else if (wM && hM) {
    vw = Number(wM[1]); vh = Number(hM[1]);
    s = s.replace(/<svg/i, `<svg viewBox="0 0 ${vw} ${vh}"`);
  }
  if (!wM) s = s.replace(/<svg/i, `<svg width="${vw}"`);
  if (!hM) s = s.replace(/<svg/i, `<svg height="${vh}"`);
  return { svg: s, vw, vh };
}

function svgStringToPng(svgText, targetW, targetH) {
  return new Promise((resolve, reject) => {
    let norm;
    try { norm = normalizeSvg(svgText); } catch (e) { return reject(e); }
    const aspect = norm.vw / norm.vh;
    let w = Math.round(targetW || 1400);
    let h = Math.round(targetH || w / aspect);
    if (!targetH && aspect) h = Math.round(w / aspect);
    const sized = norm.svg
      .replace(/(<svg[^>]*?)\swidth\s*=\s*["'][^"']*["']/i, `$1 width="${w}"`)
      .replace(/(<svg[^>]*?)\sheight\s*=\s*["'][^"']*["']/i, `$1 height="${h}"`);
    const blob = new Blob([sized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.decoding = 'async';
    const cleanup = () => URL.revokeObjectURL(url);
    img.onload = () => {
      try {
        const cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = cv.toDataURL('image/png');
        cleanup();
        resolve({ dataUrl, width: w, height: h, kind: 'svg' });
      } catch (e) { cleanup(); reject(e); }
    };
    img.onerror = () => { cleanup(); reject(new ArtifactRenderError('SVG රූපය විවෘත කළ නොහැක.')); };
    img.src = url;
  });
}

/* ---------------- Thumbnails ---------------- */
function makeThumb(dataUrl, maxW = 1400, quality = 0.9) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxW / img.width);
      const w = Math.max(2, Math.round(img.width * scale));
      const h = Math.max(2, Math.round(img.height * scale));
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      try { resolve(cv.toDataURL('image/jpeg', quality)); } catch { resolve(dataUrl); }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/* ---------------- Export presets (true re-render, never upscale) ---------------- */
const EXPORT_PRESETS = {
  '1x': { label: '1x', width: 1280 },
  '2x': { label: '2x', width: 2560 },
  '4k': { label: '4K', width: 3840 },
  '8k': { label: '8K', width: 7680 }
};

async function exportArtifactToBlob({ art, version, preset = '2x', format = 'png', quality = 0.92, onProgress }) {
  const p = EXPORT_PRESETS[preset] || EXPORT_PRESETS['2x'];
  const base = version.width && version.height ? version.width / version.height : 16 / 9;
  let width = p.width;
  let height = Math.round(width / (base || 16 / 9));
  if (format === 'jpeg') { width = Math.round(width); height = Math.round(height); }
  let result;
  try {
    result = await renderCodeToImage({
      code: version.code, lang: art.lang, seed: version.seed,
      width, height, timeout: preset === '8k' ? 45000 : preset === '4k' ? 35000 : 25000, onProgress
    });
  } catch (e) {
    // Graceful downscale of the request (never the pixels)
    if (preset === '8k' || preset === '4k') {
      const fallbackW = 2560;
      result = await renderCodeToImage({
        code: version.code, lang: art.lang, seed: version.seed,
        width: fallbackW, height: Math.round(fallbackW / (base || 16 / 9)), timeout: 25000
      });
      toast('විශාල ප්‍රමාණය මෙම උපාංගයේ නොහැකි විය — 2x ප්‍රමාණයෙන් බාගන්නා ලදී.', { type: 'error' });
    } else throw e;
  }
  if (format === 'png') return { blob: dataUrlToBlob(result.dataUrl), width: result.width, height: result.height, ext: 'png', mime: 'image/png' };
  const jpegUrl = await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement('canvas');
      cv.width = img.width; cv.height = img.height;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(img, 0, 0);
      resolve(cv.toDataURL('image/jpeg', quality));
    };
    img.onerror = reject;
    img.src = result.dataUrl;
  });
  return { blob: dataUrlToBlob(jpegUrl), width: result.width, height: result.height, ext: 'jpg', mime: 'image/jpeg' };
}

/* ---------------- Web Share ---------------- */
async function shareImage(dataUrl, title) {
  try {
    const blob = dataUrlToBlob(dataUrl);
    const file = new File([blob], `${slug(title)}.png`, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: title || 'සිංහල AI රූපය' });
      return true;
    }
    if (navigator.share) { await navigator.share({ title: title || 'සිංහල AI', url: location.href }); return true; }
    downloadDataUrl(dataUrl, `${slug(title)}.png`);
    toast('Share නොහැකි නිසා බාගත කරන ලදී.', { type: 'info' });
    return true;
  } catch (e) {
    if (e.name === 'AbortError') return false;
    toast('බෙදාගැනීම අසාර්ථක විය.', { type: 'error' });
    return false;
  }
}
