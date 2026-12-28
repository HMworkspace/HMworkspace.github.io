#!/usr/bin/env node
/* Build: inline CSS + body + JS into a single self-contained index.html */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const JS_ORDER = [
  '01-util.js',
  '02-store.js',
  '14-i18n.js',
  '03-api.js',
  '04-prompts.js',
  '05-markdown.js',
  '06-render-engine.js',
  '07-artifact-ui.js',
  '08-chat-state.js',
  '09-chat.js',
  '10-gallery.js',
  '11-studio.js',
  '12-settings-ui.js',
  '13-init.js'
];

const css = read('src/style.css');
const body = read('src/body.html');
const head = read('src/head.html');

let js = '';
for (const f of JS_ORDER) {
  const chunk = read('src/js/' + f);
  if (/<\/script/i.test(chunk)) {
    console.error(`✗ ${f} contains a literal </script — escape it as <\\/script>`);
    process.exit(1);
  }
  js += `\n/* ==================== ${f} ==================== */\n` + chunk;
}

// Syntax check inside the IIFE wrapper (catches duplicate consts, unbalanced braces, etc.)
const wrapped = `(function(){'use strict';\n${js}\n})();`;
try {
  new vm.Script(wrapped, { filename: 'app.bundle.js' });
} catch (e) {
  console.error('✗ JS syntax error:', e.message);
  process.exit(1);
}

const html = head
  .replace('/*__STYLE__*/', () => css)
  .replace('<!--__BODY__-->', () => body)
  .replace('/*__SCRIPT__*/', () => wrapped);

if (/<\/script/i.test(body) || /<\/script/i.test(css)) {
  console.error('✗ unexpected script terminator in body/css');
  process.exit(1);
}

writeFileSync(join(ROOT, 'index.html'), html, 'utf8');
console.log(`✓ index.html written — ${(html.length / 1024).toFixed(1)} KB (css ${(css.length / 1024).toFixed(1)} KB, js ${(js.length / 1024).toFixed(1)} KB)`);
