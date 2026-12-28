/* =====================================================================
   14-i18n.js — සිංහල / English interface switch
   Sinhala is the source language: every chrome string is authored in
   Sinhala and mapped to English here.  The switch translates the DOM in
   place (text nodes + placeholder/title/aria-label) so no rendering code
   needs a second copy of every label, and switches back losslessly.
   ===================================================================== */

const I18N_EN = {
  /* ---- static chrome ---- */
  'චැට්': 'Chats', 'චැට් ලැයිස්තුව': 'Chat list', 'චැට් මෙනුව': 'Chat menu',
  'චැට් හෝ පණිවිඩ සොයන්න...': 'Search chats or messages...',
  'පැති තීරුව': 'Sidebar', 'ප්‍රධාන මෙනුව': 'Main menu', 'මෙනුව': 'Menu',
  'නව චැට්': 'New chat', 'සැකසුම්': 'Settings', 'ගැලරිය': 'Gallery',
  'මගේ පැතිකඩ': 'My profile', 'සියල්ල': 'All', 'නොකියවූ': 'Unread',
  'පින් කළ': 'Pinned', 'සංරක්ෂිත': 'Archived', 'කසළ': 'Trash',
  'ෆෝල්ඩර': 'Folders', 'පෙරහන්': 'Filters', 'සොයන්න': 'Search',
  'සෙවුම හිස් කරන්න': 'Clear search', 'පණිවිඩ': 'Messages',
  'පණිවිඩ තුළ සොයන්න': 'Search inside messages',
  'පණිවිඩයක් ටයිප් කරන්න... (සිංහල ටයිප් කරන්න)': 'Type a message...',
  'යවන්න': 'Send', 'යවන්න ·': 'Send ·', 'නවත්වන්න': 'Stop',
  'ඉමෝජි': 'Emoji', 'ඉමෝජි තෝරන්න': 'Choose an emoji',
  'අමුණන්න': 'Attach', 'ගොනු අමුණන්න': 'Attach files',
  'හඬ': 'Voice', 'හඬ පටිගත කරන්න': 'Record voice message',
  'අච්චු': 'Templates', 'ප්‍රොම්ප්ට් අච්චු': 'Prompt templates',
  'විධාන': 'Commands', 'විධාන පැලට්': 'Command palette',
  'විධාන සොයන්න': 'Search commands',
  'විධානයක් හෝ චැට් එකක් සොයන්න...': 'Search a command or a chat...',
  'පහළට යන්න': 'Scroll to bottom', 'නව පේළිය': 'New line',
  'අවලංගු': 'Cancel', 'ආපසු': 'Back', 'වසන්න': 'Close', 'තවත්': 'More',
  'මොඩලය': 'Model', 'මෙම චැට් සඳහා මොඩලය වෙනස් කරන්න': 'Change model for this chat',
  'පෙරදසුන': 'Preview', 'කේතය': 'Code', 'කැන්වස්': 'Canvas',
  'කැන්වස් ස්ටුඩියෝ': 'Canvas studio', 'කේත සංස්කාරකය': 'Code editor',
  'කොන්සෝල්': 'Console', 'ධාවනය': 'Run', 'ධාවනය කරන්න': 'Run',
  'නැවුම් කරන්න': 'Refresh', 'උපාංග පළල': 'Device width',
  'පූර්ණ තිරය': 'Fullscreen', 'නව ටැබය': 'New tab',
  'නව ටැබයේ විවෘත කරන්න': 'Open in a new tab', 'HTML බාගන්න': 'Download HTML',
  'AI සමඟ වෙනස් කරන්න': 'Change with AI',
  'AI සමඟ වෙනස් කරන්න... උදා: පසුබිම අඳුරු කරන්න': 'Change with AI... e.g. darken the background',
  'බාගන්න': 'Download', 'සියල්ල බාගන්න': 'Download all', 'සියල්ල මකන්න': 'Delete all',
  'රූප පෙරදසුන': 'Image preview', 'තවම රූප නැත.': 'No images yet.',
  'සිංහල AI චැට්': 'Sinhala AI Chat', 'සිංහල AI සහායක': 'Sinhala AI Assistant',
  'ඔන්ලයින් · සිංහල AI': 'Online · Sinhala AI', 'සි': 'Si',
  'චැට් එකේ "අඳින්න" කියා ඉල්ලා බලන්න.': 'Try asking "අඳින්න" in a chat.',
  'මෙම යෙදුම ධාවනය කිරීමට JavaScript අවශ්‍යයි. කරුණාකර ඔබේ බ්‍රව්සරයේ JavaScript සක්‍රීය කරන්න.':
    'This app needs JavaScript. Please enable JavaScript in your browser.',
  'පිළිතුරු දෙන්න': 'Reply', 'පිටපත් කරන්න': 'Copy', 'මකන්න': 'Delete',
  'සංස්කරණය': 'Edit', 'කියවන්න': 'Read aloud', 'නැවත ජනනය': 'Regenerate',
  'මෙතැන වෙනස් කරන්න': 'Edit here', 'සුරකින්න': 'Save', 'තහවුරු': 'Confirm',
  'බෙදාගන්න': 'Share', 'පෙන්වන්න': 'Show', 'සඟවන්න': 'Hide',
  'සසඳන්න': 'Compare', 'නැවත අඳින්න': 'Redraw',
  'තවත් යථාර්ථවාදී කරන්න': 'Make it more realistic',
  'කේතය පෙන්වන්න': 'Show code', 'කැන්වස් එකේ විවෘත කරන්න': 'Open in Canvas',
  'කැන්වස් සංස්කරණය': 'Canvas editor', 'ගැලරිය විවෘත කරන්න': 'Open gallery',
  'ප්‍රමාණය': 'Size', 'ආකෘතිය': 'Format', 'කොන්සෝලය': 'Console',
  'අලුත් පෙළ': 'New block', 'අභ්‍යවකාශ නිහාරිකාව': 'Nebula',

  /* ---- composer / chat ---- */
  'ටයිප් කරමින්': 'typing', 'ටයිප් කරමින්...': 'typing...',
  'පිළිතුරු දෙමින්...': 'replying...', 'තවම ලියමින්...': 'still writing...',
  'පරීක්ෂා කරමින්...': 'checking...', 'දෝෂ නිරාකරණය කරමින්...': 'debugging...',
  'නැවත උත්සාහ': 'Retry', 'නැවත උත්සාහ කරන්න': 'Try again',
  '· කෙටුම්පත සුරකින ලදී': '· draft saved',
  'චැට් එකක් නැත.': 'No chats.', 'චැට් නැත. "නව චැට්" ඔබන්න.': 'No chats. Tap "New chat".',
  'ගැළපෙන චැට් නැත.': 'No matching chats.', 'ගැලරිය හිස්.': 'Gallery is empty.',
  'මම': 'Me', 'සිංහල AI': 'Sinhala AI', 'පිළිතුර': 'Reply', 'පරිශීලක': 'User',
  'ඇමුණුම': 'Attachment', 'ගොනුව': 'File', 'රූපය': 'Image', 'AI රූපය': 'AI image',
  'සිංහල AI රූපය': 'Sinhala AI image', 'චැට් නම': 'Chat name',
  'නම වෙනස් කරන්න': 'Rename', 'පින් කරන්න': 'Pin', 'පින් ඉවත් කරන්න': 'Unpin',
  'පින් කරන ලදී.': 'Pinned.', 'පින් ඉවත් කරන ලදී.': 'Unpinned.',
  'සංරක්ෂණය': 'Archive', 'සංරක්ෂණයෙන් ඉවත්': 'Unarchive',
  'ප්‍රතිස්ථාපනය': 'Restore', 'මකන්න?': 'Delete?', 'මෙම චැට් එකේ පණිවිඩ මකන්න': 'Clear this chat',
  'මෙම චැට් එකේ සියලු පණිවිඩ ඉවත් වේ.': 'All messages in this chat will be removed.',
  'මෙය ආපසු හැරවිය නොහැක.': 'This cannot be undone.',
  'සියලු පණිවිඩ ඉවත් වේ.': 'All messages will be removed.',
  'සියලු රූප මකා දැමේ.': 'All images will be deleted.',
  'ස්ථිරව මකන්න?': 'Delete permanently?', 'මකා දමන ලදී.': 'Deleted.',
  'චැට් එක කසළට යවනු ලැබේ.': 'The chat will be moved to trash.',
  'චැට් හිස් කරන්න?': 'Clear chat?', 'චැට් හිස් කරන්න': 'Clear chat',
  'ගැලරිය හිස් කරන්න?': 'Empty the gallery?', 'ගැලරිය හිස් කරන්න': 'Empty gallery',
  'සියල්ල මකන්න?': 'Delete all?', 'සියල්ල බාගන්න?': 'Download all?',
  'හිස් කරන්න?': 'Clear?', 'හිස් කරන්න': 'Clear', 'හිස් කරන ලදී.': 'Cleared.',
  'ඉමෝජි මෙනුව': 'Emoji menu', 'කසළ පෙට්ටිය හිස්.': 'Trash is empty.',
  'භාෂාව මාරු කරන්න': 'Switch language',

  /* ---- settings ---- */
  'මොඩලය සහ API': 'Model & API', 'පෙනුම': 'Appearance', 'ප්‍රොම්ප්ට්': 'Prompt',
  'දත්ත': 'Data', 'වෙනත්': 'Other', 'මොඩලය තෝරන්න': 'Choose a model',
  'මොඩල ලැයිස්තුව නැවුම් කරන්න': 'Refresh model list',
  'මොඩලය මාරු කරන්න': 'Change model', 'මොඩල ID ලියන්න': 'Type a model ID',
  'අභිරුචි මොඩල ID (අත්‍යවශ්‍ය නම්)': 'Custom model ID (optional)',
  'API යතුර': 'API key', 'තේමාව': 'Theme', 'අඳුරු': 'Dark', 'ආලෝකය': 'Light',
  'OLED කළු': 'OLED black', 'අකුරු ප්‍රමාණය': 'Font size', 'බිතුපත': 'Wallpaper',
  'බිතුපත යොදන ලදී.': 'Wallpaper applied.', 'බිතුපත කියවීම අසාර්ථක.': 'Could not read the wallpaper.',
  'පෙරනිමියට': 'Reset to default', 'පෙරනිමියට පත් විය.': 'Reset to defaults.',
  'සම්පූර්ණ උපස්ථය (JSON)': 'Full backup (JSON)', 'ආයාත': 'Import',
  'ආයාත කරන්න?': 'Import?', 'ආයාතය සාර්ථක විය.': 'Import complete.',
  'ආයාතය අසාර්ථක:': 'Import failed:', 'වලංගු උපස්ථ ගොනුවක් නොවේ': 'Not a valid backup file',
  'දැනට ඇති දත්ත සමඟ ඒකාබද්ධ වේ.': 'Merges with your current data.',
  'අනුවාදය ${i + 1}': 'Version ${i + 1}',
  'ස්ලැෂ් විධාන': 'Slash commands', 'ප්‍රොම්ප්ට් අච්චු එකතුව': 'Prompt template library',
  'සිංහල සහායක': 'Sinhala assistant', 'යථාර්ථවාදී කලාකරු': 'Ultra-realistic artist',
  'කේත මාස්ටර්': 'Code master', 'යෙදුම ස්ථාපනය (PWA)': 'Install app (PWA)',
  'යෙදුම ස්ථාපනය කරන්න': 'Install the app', 'TPM': 'TPM',
  'මොඩලය · ප්‍රමාදය · ටෝකන්': 'Model · latency · tokens',
  'මොඩලය:': 'Model:', 'ප්‍රොම්ප්ට්:': 'Prompt:', 'තේමාව:': 'Theme:',
  'මොඩලය යොදන ලදී:': 'Model applied:', 'ප්‍රතිචාරය ප්‍රමාද වැඩියි.': 'The response is too slow.',
  'තේමාව මාරු කරන්න (dark/light/oled)': 'Switch theme (dark/light/oled)',

  /* ---- errors / toasts ---- */
  'දෝෂය': 'Error', 'දෝෂයක්': 'Error', 'නොදන්නා දෝෂයක්': 'Unknown error',
  'දෝෂයක් සිදු විය.': 'Something went wrong.', 'අසාර්ථක:': 'Failed:',
  'අසාර්ථක': 'Failed', 'සාර්ථක': 'Done', 'බාගත විය.': 'Downloaded.',
  'බාගැනීම අසාර්ථක:': 'Download failed:', 'බාගැනීම් අවසන්.': 'All downloads finished.',
  'පිටපත් විය.': 'Copied.', 'පිටපත් කිරීම අසාර්ථක විය.': 'Copy failed.',
  'පිටපත් කිරීම නොහැකි නිසා බාගත කරන ලදී.': 'Copying is unavailable, so it was downloaded.',
  'බෙදාගැනීම අසාර්ථක විය.': 'Sharing failed.',
  'Share නොහැකි නිසා බාගත කරන ලදී.': 'Sharing is unavailable, so it was downloaded.',
  'රූපය පිටපත් විය.': 'Image copied.', 'රූපය කියවීම අසාර්ථක:': 'Could not read the image:',
  'රූපය තවම සූදානම් නැත.': 'The image is not ready yet.',
  'රූපය අඳිමින්...': 'Drawing the image...', 'SVG අඳිමින්...': 'Drawing SVG...',
  'වැඩිදියුණු කරමින්': 'Enhancing', 'වැඩිදියුණු කිරීම අසාර්ථක:': 'Enhancement failed:',
  'රූපයක් ජනනය නොවිණි (හිස් canvas).': 'No image was produced (empty canvas).',
  'රූපය ජනනය කිරීමේ දෝෂයක්:': 'Image rendering error:',
  'render කේතය කාලය ඉක්මවා ගියේය.': 'Rendering timed out.',
  'නව කේතයක් ලැබුණේ නැත.': 'No new code was returned.',
  'මොඩලය නව කේතයක් ලබා දුන්නේ නැත.': 'The model did not return new code.',
  'AI වෙනස්කම අසාර්ථක:': 'AI edit failed:', 'කේතය පිටපත් විය.': 'Code copied.',
  'කේත කොටසක්.': 'A code block.', 'නිර්මාණය': 'Created',
  'ගැලරියට සුරකින ලදී.': 'Saved to the gallery.', 'ගැලරිය හිස් කරන ලදී.': 'Gallery emptied.',
  'සියල්ල මකා දමන ලදී. නැවුම් කරමින්...': 'Everything deleted. Refreshing...',
  'නව චැට් එකක් සාදන ලදී.': 'New chat created.', 'නවත්වන ලදී': 'Stopped',
  'නවතා ලදී.': 'Stopped.', 'ආපසු ගන්නා ලදී.': 'Restored.',
  'ප්‍රතිස්ථාපනය විය.': 'Restored.', 'ප්‍රතිචාරය ප්‍රමාද වැඩියි.': 'The response is too slow.',
  'ඉල්ලීම් සීමාව ඉක්මවා ඇත (429).': 'Rate limit exceeded (429).',
  'ප්‍රවේශය අවහිර කර ඇත.': 'Access denied.',
  'API යතුර වැරදියි හෝ කල් ඉකුත් වී ඇත.': 'The API key is invalid or expired.',
  'සේවාව තාවකාලිකව නොමැත (503).': 'Service temporarily unavailable (503).',
  'සේවාදායක දෝෂයක් (500).': 'Server error (500).',
  'Gateway දෝෂයක් (502).': 'Gateway error (502).',
  'Gateway කාලය ඉක්මවා ඇත (504).': 'Gateway timeout (504).',
  'මොඩලය හෝ endpoint එක හමු නොවිණි.': 'Model or endpoint not found.',
  'ඉල්ලීම විශාල වැඩියි.': 'The request is too large.',
  'හිස් ප්‍රතිචාරයක්.': 'Empty response.', 'ප්‍රවාහය බිඳ වැටුණි.': 'The stream broke.',
  'මොඩල ලැයිස්තුව ලබා ගැනීම අසාර්ථක:': 'Could not load the model list:',
  'හඬ හඳුනාගැනීම ආරම්භ කළ නොහැක.': 'Could not start speech recognition.',
  'හඬ හඳුනාගැනීමේ දෝෂයක්:': 'Speech recognition error:',
  'මයික්‍රොෆෝනයට අවසර දෙන්න.': 'Please allow microphone access.',
  'මෙම බ්‍රව්සරයේ හඬ කියවීම නොමැත.': 'Speech synthesis is unavailable in this browser.',
  'මෙම ගොනු වර්ගය තවම ආධාරක නොවේ:': 'This file type is not supported yet:',
  'SVG රූපය විවෘත කළ නොහැක.': 'Could not open the SVG image.',
  'උපස්ථය බාගත විය (': 'Backup downloaded (',
  'සංරක්ෂණය විය.': 'Archived.', 'සංරක්ෂණයෙන් ඉවත් විය.': 'Unarchived.',
  'පළමුව රූපයක් අඳින්න.': 'Draw an image first.',
  'මට රූප හදන්න බැහැ': 'I can not make images',
  'මට බැහැ': 'I can not',
  'නව seed': 'New seed', 'ස්ථාපනය වෙමින්...': 'Installing...',
  'ස්ථාපනය අවලංගු විය.': 'Install was cancelled.',
  'භාවිතය: /image <විස්තරය>': 'Usage: /image <description>',
  'භාවිතය: /canvas <යෙදුම>': 'Usage: /canvas <app>',
  'භාවිතය: /model <මොඩලය>': 'Usage: /model <model>',
  'අවසන් රූපය තවත් යථාර්ථවාදී කරන්න': 'Make the last image more realistic',
  'කැන්වස් යෙදුමක්/කේතයක් සාදන්න': 'Build a canvas app/code',
  'යථාර්ථවාදී රූපයක් අඳින්න': 'Draw a realistic image',
  'චැට් ආරම්භ කරන්න...': 'Start a chat...',
  'ඡායාරූපීය ආලෝකය (portrait)': 'Portrait lighting',
  'නව seed එකකින් නැවත අඳින ලදී (seed': 'Redrawn with a new seed (seed',
  'අනුවාද': 'versions', 'අනුවාදය': 'Version',
  'ඔන්ලයින්': 'Online', 'අද': 'Today', 'ඊයේ': 'Yesterday', 'පෙරේදා': '2 days ago',
  'දැන්': 'now', 'සඳුදා': 'Monday', 'අඟහරුවාදා': 'Tuesday', 'බදාදා': 'Wednesday',
  'බ්‍රහස්පතින්දා': 'Thursday', 'සිකුරාදා': 'Friday', 'සෙනසුරාදා': 'Saturday', 'ඉරිදා': 'Sunday',
  'වනාන්තරය': 'Forest'
};

/* reverse map so re-rendered nodes (English text without our marker) can be
   recognised when switching back to Sinhala */
const I18N_SI = (() => {
  const out = {};
  for (const k of Object.keys(I18N_EN)) out[I18N_EN[k]] = k;
  return out;
})();

const SI_SCRIPT_RE = /[\u0D80-\u0DFF]/;
let I18N_ACTIVE = false;
let I18N_OBSERVER = null;

function i18nEnabled() {
  return typeof SETTINGS !== 'undefined' && SETTINGS.lang === 'en';
}

/* translate one Sinhala string (for JS callers) */
function t(str) {
  if (!i18nEnabled() || typeof str !== 'string') return str;
  return I18N_EN[str] || str;
}

const I18N_SKIP_SEL = [
  '#messagesInner', '.msg-body', '.ci-title', '.ci-preview', '.gc-title', '.gal-title',
  'script', 'style', '[data-no-i18n]'
].join(',');

function i18nTextNode(node) {
  if (node.__si === undefined) {
    const raw = node.nodeValue;
    if (!raw || !SI_SCRIPT_RE.test(raw)) return;
    node.__si = raw;
  }
  const key = node.__si.trim();
  if (!key) return;
  if (!i18nEnabled()) {
    if (node.nodeValue !== node.__si) node.nodeValue = node.__si;
    return;
  }
  const val = I18N_EN[key];
  if (val === undefined) {
    if (node.nodeValue !== node.__si) node.nodeValue = node.__si;
    return;
  }
  const lead = node.__si.match(/^\s*/)[0];
  const trail = node.__si.match(/\s*$/)[0];
  const next = lead + val + trail;
  if (node.nodeValue !== next) node.nodeValue = next;
}

function i18nAttrs(el) {
  for (const attr of ['placeholder', 'title', 'aria-label', 'alt']) {
    const store = 'data-i18n-' + attr;
    if (!el.hasAttribute || !el.hasAttribute(attr)) continue;
    if (!el.hasAttribute(store)) {
      const cur = el.getAttribute(attr);
      if (!cur || !SI_SCRIPT_RE.test(cur)) continue;
      el.setAttribute(store, cur);
    }
    const src = el.getAttribute(store);
    if (!src) continue;
    const val = i18nEnabled() ? (I18N_EN[src] || src) : src;
    if (el.getAttribute(attr) !== val) el.setAttribute(attr, val);
  }
}

function i18nWalk(root) {
  if (!root) return;
  const stack = [root];
  while (stack.length) {
    const node = stack.pop();
    if (node.nodeType === 3) { i18nTextNode(node); continue; }
    if (node.nodeType !== 1) continue;
    if (node !== root && node.matches(I18N_SKIP_SEL)) continue;
    i18nAttrs(node);
    if (node.matches('input, textarea, select')) continue;
    for (let i = node.childNodes.length - 1; i >= 0; i--) stack.push(node.childNodes[i]);
  }
}

/* Apply the current language to the whole chrome.  Cheap no-op in Sinhala
   mode once everything has been restored. */
function applyLang(root) {
  const target = root || (typeof document !== 'undefined' ? document.body : null);
  if (!target) return;
  if (!i18nEnabled() && !I18N_ACTIVE) return;
  i18nWalk(target);
  if (!i18nEnabled()) {
    I18N_ACTIVE = false;
    if (I18N_OBSERVER) { I18N_OBSERVER.disconnect(); I18N_OBSERVER = null; }
  }
}

/* keep dynamically rendered chrome (modals, menus, toasts, gallery, studio)
   in sync while English is selected */
function startI18n() {
  applyLang(document.body);
  if (i18nEnabled()) {
    I18N_ACTIVE = true;
    if (I18N_OBSERVER) I18N_OBSERVER.disconnect();
    let timer = null;
    I18N_OBSERVER = new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => { if (i18nEnabled()) { i18nWalk(document.body); } }, 60);
    });
    I18N_OBSERVER.observe(document.body, { childList: true, subtree: true });
  }
}

function setLang(lang) {
  SETTINGS.lang = lang === 'en' ? 'en' : 'si';
  applySettingsToDom();
  saveSettings();
  if (SETTINGS.lang === 'en') {
    I18N_ACTIVE = true;
    startI18n();
  } else {
    applyLang(document.body);
  }
  renderChatList();
  renderMessages();
}
