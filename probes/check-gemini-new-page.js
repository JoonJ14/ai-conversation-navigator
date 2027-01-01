#!/usr/bin/env node
/* Gemini's REBUILT page (v12.25). Two Gemini pages are live at once, so Navi must work on both.
   Runs check-gemini-index.js, check-gemini-history.js (--history) or check-feature-gaps.js' Gemini half
   (--gaps) against the same mock with `markup: 'new'`: the same chats, history server, paging and
   assertions, with only the page's structure and these probes' own selectors changed. Every other
   argument goes to the probe it runs.

   The structure is measured (Navi Mac Chrome, the three-question test chat, 2026-12-31: a structure
   capture, and a check that data-model-response-turn-id equals the history's ids, 3 of 3 in order).
   How the live page LOADS OLDER TURNS is not: its paging here is the old page's model.

   Red on v12.24:  ACN_SCRIPT=<v12.24 file> node probes/check-gemini-new-page.js --only I1
*/
'use strict';
const fs = require('fs');
const path = require('path');
const Module = require('module');

const argv = process.argv;
const take = (k) => { const i = argv.indexOf(k); if (i === -1) return false; argv.splice(i, 1); return true; };
const name = take('--history') ? 'check-gemini-history.js' : take('--gaps') ? 'check-feature-gaps.js' : 'check-gemini-index.js';
const file = path.join(__dirname, name);
let src = fs.readFileSync(file, 'utf8');
function swap(from, to, must) {
    const n = src.split(from).length - 1;
    if (must && !n) { console.log('INVALID: ' + name + ' no longer holds ' + from); process.exit(1); }
    src = src.split(from).join(to);
}
src = src.replace(/window\.__MOCK_CONFIG = \$\{JSON\.stringify\(([^;]*)\)\};/, "window.__MOCK_CONFIG = ${JSON.stringify(Object.assign({ markup: 'new' }, $1))};");
if (src.indexOf("markup: 'new'") === -1) { console.log('INVALID: the mock config of ' + name + ' was not found'); process.exit(1); }
swap("document.querySelectorAll('infinite-scroller.chat-history > div.conversation-container').forEach(function (t) { t.id = ''; });",
     "document.querySelectorAll('[data-model-response-turn-id]').forEach(function (t) { t.removeAttribute('data-model-response-turn-id'); });");
swap("sc.querySelectorAll(':scope > div.conversation-container')", "sc.querySelectorAll('[data-mock-turn]')");
swap("test(t[i].id || '')) return { id: t[i].id,", "test(window.__mockGemini.idOf(t[i]))) return { id: window.__mockGemini.idOf(t[i]),");
swap('document.getElementById(a.id)', 'window.__mockGemini.turnEl(a.id)');
src = src.replace(/document\.getElementById\((window\.__mockGemini\.(?:domId|turnId)\([^)]*\))\)/g, 'window.__mockGemini.turnEl($1)');
src = src.replace(/div\.conversation-container\[id="' \+ (.+?) \+ '"\]/g, "[data-mock-turn]:has([data-model-response-turn-id=\"r_' + $1 + '\"])");
swap('infinite-scroller.chat-history', '[data-chat-scrollport]', true);
swap('div.query-text', '[data-testid="user-prompt-content"]', name !== 'check-feature-gaps.js');
swap('.response-content', '[data-model-response-turn-id]');
// The one intended difference: the size of the rebuilt page's history batches is unmeasured, so fewer than
// 10 turns proves nothing there (gmHistCounts). Bookmark numbers wait ("Q#\u2026") for the index, or for
// 8 s at the top with nothing loading.
if (name === 'check-gemini-index.js') {
    const at = src.indexOf("fixture(['I13']"), at2 = src.indexOf("fixture(['I13b']"), end = src.indexOf("fixture(['I14']");
    if (at < 0 || at2 < at || end < at2) { console.log('INVALID: I13 / I13b moved'); process.exit(1); }
    const one = (s, a, b) => { if (s.split(a).length !== 2) { console.log('INVALID: I13 / I13b changed: ' + a); process.exit(1); } return s.replace(a, () => b); };
    let i13 = src.slice(at, at2), i13b = src.slice(at2, end);
    i13 = one(i13, 'await loadPages(h);', "await loadPages(h); await h.page.evaluate(\"window.__mockGemini.userScroll('top')\"); await sleep(9500);");
    i13b = one(i13b, 'reads "Q#6" at once (as v12.18)', 'reads "Q#\u2026" (the rebuilt page: the start is not proven yet), never "Q#?"');
    i13b = one(i13b, "labels.join('|') === 'Q#6'", "labels.join('|') === 'Q#\u2026'");
    src = src.slice(0, at) + i13 + i13b + src.slice(end);
}
// The same difference in the other two probes: where the old page's short batch proves the start, the view
// sits at the top for over 8 s first. The note must be there BEFORE that wait, and gone after it.
function once(a, b) { if (src.split(a).length !== 2) { console.log('INVALID: ' + name + ' changed: ' + a); process.exit(1); } src = src.replace(a, () => b); }
const TOP = (p) => "await " + p + ".evaluate(\"window.__mockGemini.userScroll('top')\"); await " + p + ".waitForTimeout(9500); ";
if (name === 'check-gemini-history.js') {
    once('const last = samples[samples.length - 1] || v0;',
         'const noteFirst = !!(samples.length && samples[samples.length - 1].note); ' + TOP('h.page') +
         'if (samples.length) samples[samples.length - 1] = await h.nav(); const last = samples[samples.length - 1] || v0;');
    once('mid.every((s) => s.note) && !last.note,', 'mid.every((s) => s.note) && noteFirst && !last.note,');
    once('and goes when the last load adds 2 (< 10)', 'and goes once the view sat at the top > 8 s after the last load');
    once("check('H5', '[guard] a 6-turn chat: no note at load', v0.count === '6' && !v0.note, fmtNav(v0));",
         TOP('h.page') + "const vT = await h.nav(); check('H5', '[new] a 6-turn chat with no index: the note at load, gone after > 8 s at the top', " +
         "v0.count === '6' && v0.note && vT.count === '6' && !vT.note, fmtNav(v0) + ' then ' + fmtNav(vT));");
    const at = src.indexOf("const h = await open('H6b', C6);");
    if (at < 0) { console.log('INVALID: H6b moved'); process.exit(1); }
    const head = src.slice(0, at), tail = src.slice(at), w = 'const v0 = await h.waitCount(6);';
    if (tail.indexOf(w) === -1) { console.log('INVALID: H6b changed'); process.exit(1); }
    src = head + tail.replace(w, () => 'await h.waitCount(6); ' + TOP('h.page') + 'const v0 = await h.nav();');
}
if (name === 'check-feature-gaps.js') {
    const at = src.indexOf('async function gmLoadPages(pg) {'), w = 'await pg.waitForTimeout(600);\n    }', e = src.indexOf(w, at);
    if (at < 0 || e < at) { console.log('INVALID: gmLoadPages changed'); process.exit(1); }
    src = src.slice(0, e) + TOP('pg') + src.slice(e);
}
console.log('check-gemini-new-page: the rebuilt markup, through ' + name);

const m = new Module(file, module);
m.filename = file;
m.paths = Module._nodeModulePaths(__dirname);
m._compile(src, file);
