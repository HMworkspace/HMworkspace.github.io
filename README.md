# සිංහල AI චැට් — WhatsApp-style Sinhala AI chat

**Live:** https://hmworkspace.github.io/

A single self-contained `index.html` (no build step at runtime, no bundler on the
page) that turns a browser tab into a WhatsApp-styled, Sinhala-first AI chat with
a code-drawn image engine and a Canvas creation studio.

---

## Provider guard — read this before touching `src/js/03-api.js`

The upstream provider (`api.bariska.cloud`) bans automated scanners. The app is
written to stay inside a deliberately tiny envelope and **must stay that way**:

| Rule | Where it lives |
|---|---|
| Only `POST /v1/chat/completions` and `GET /v1/models` are ever requested | `03-api.js` (3 `fetch(apiBase() + …)` sites, nothing else) |
| `/v1/models` is fetched **once**, cached in `localStorage` for 24 h, never polled | `fetchModels()` |
| Exactly one request per user action; the only extra request is one stream→non-stream fallback | `runCompletion()` |
| At most **one** retry, never sooner than **20 s** (20 s + ≤3 s jitter), same model | `MIN_RETRY_BACKOFF_MS` |
| `403` / `429` are terminal — no retry, Sinhala toast, stop | `classifyHttpError()` |
| No health pings, no quota checks, no telemetry, no auto title generation (titles are derived locally) | everywhere |
| Admin banner (`📢 **PENGUMUMAN…**` up to the first `---`) and invisible Unicode (U+E0000–U+E007F, ZWSP/ZWNJ/ZWJ/BOM) are stripped from every reply | `stripAdminBanner()`, `stripInvisible()`, streaming sanitizer |

`window.__SAC.apiCallCount` counts every outgoing provider request, so the budget
is observable from the console.

## Features

* **Sinhala-first UI** — Noto Sans Sinhala + Inter, every label in Sinhala, plus a
  real SI/EN interface switch (`#langToggle`, dictionary-driven, round-trips
  losslessly) and `si-LK` speech recognition + per-message TTS.
* **Code-drawn images** — the system prompt runs a four-tier "CODE ARTIST"
  (three.js / WebGL2 raymarch / Canvas2D / SVG). Replies are parsed for
  `svg|canvas|webgl|html` fences, rendered in a sandboxed offscreen iframe and
  captured to PNG. True 1x/2x/4K/8K re-render, JPEG quality slider, copy, Web
  Share, show code, open in Canvas, redraw with a new seed, enhance loop
  (`තවත් යථාර්ථවාදී කරන්න` → v2/v3 + before/after slider) and a gallery.
* **Canvas studio** — CodeMirror 5, `කේතය | පෙරදසුන | Split` tabs, draggable
  divider, device widths (390/768/100%), sandboxed `srcdoc` preview, `postMessage`
  console, Sinhala error overlay, version history, “AI සමඟ වෙනස් කරන්න”.
* **Chat** — WhatsApp palette (dark/light/OLED, custom accent, wallpaper, font
  slider, doodle), bubble tails, ✓/✓✓/blue ticks, date separators, typing bubble,
  scroll FAB, pins/archive/trash, folders, search with highlight, reply-quote,
  edit-and-resend with branches, reactions, swipe-to-reply, long-press menu,
  markdown + KaTeX + highlight.js, emoji picker, attachments, dictation, drafts.
* **Data** — IndexedDB persistence, JSON backup/export, Sinhala auto titles,
  ~24 k-char context trimming, unread count in the tab title.
* **PWA** — `manifest.webmanifest`, maskable icons, offline app shell service
  worker, install prompt.

## Repo layout

```
index.html                 ← generated bundle (do not edit by hand)
src/head.html, body.html   ← markup shell
src/style.css              ← all styles
src/js/01…14*.js           ← app modules (14-i18n = SI/EN switch)
manifest.webmanifest, sw.js, icons/
tools/build.mjs            ← inlines CSS+HTML+JS, syntax-checks the bundle
tools/serve.mjs            ← static server (node tools/serve.mjs 8123)
tools/make_icons.py        ← generates the PNG icon set
tests/                     ← headless-Chromium acceptance suite (mock API only)
```

### Build

```bash
node tools/build.mjs          # → index.html
node tools/serve.mjs 8123     # → http://127.0.0.1:8123/
```

### Test

The suite never calls the real provider: `tests/mock-api.mjs` speaks the same
protocol (banner prefix, SSE, 403/503) on `127.0.0.1`.

```bash
npm install                                   # puppeteer-core, chromium, marked, dompurify, katex…
node tests/run.mjs                            # 14 acceptance tests
node tests/run.mjs --only=3,4                 # subset
node tests/live-check.mjs http://127.0.0.1:8123/   # shipped-build checks (aborts all API traffic)
node tests/screenshot.mjs                     # tests/shot-*.png
```

`tests/live-check.mjs` blocks every `api.bariska.cloud` request before it leaves
the browser, so it can be pointed at the deployed URL without spending the
provider budget.
