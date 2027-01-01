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
const one = (s, a, b) => { if (s.split(a).length !== 2) { console.log('INVALID: the wrapped probe changed: ' + a); process.exit(1); } return s.replace(a, () => b); };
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
    let i13 = src.slice(at, at2), i13b = src.slice(at2, end);
    i13 = one(i13, 'await loadPages(h);', "await loadPages(h); await h.page.evaluate(\"window.__mockGemini.userScroll('top')\"); await sleep(9500);");
    i13b = one(i13b, 'reads "Q#6" at once (as v12.18)', 'reads "Q#\u2026" (the rebuilt page: the start is not proven yet), never "Q#?"');
    i13b = one(i13b, "labels.join('|') === 'Q#6'", "labels.join('|') === 'Q#\u2026'");
    // v12.25's review (Tier 2): a question with no answer has no id on this page.
    const own = `
    const sendIn = async (h, text) => {   // past the first load's 15 s cooldown, so only Navi's own wait holds a read back
        await sleep(17000);
        const c0 = (await h.calls()).list.length, t0 = Date.now();
        await h.page.evaluate((t) => window.__mockGemini.send(t), text);
        return { t0, reads: async () => (await h.calls()).list.length - c0, first: async (ms) => {
            while (Date.now() - t0 < ms) { if ((await h.calls()).list.length > c0) return Date.now() - t0; await sleep(200); } return null; } };
    };
    const hash = (text, at) => fnv(String(at) + '|' + text.substring(0, 200));
    const oldMark = (id, text, at) => ({ id, schema: 1, entityType: 'user-msg', contentHash: hash(text, at), msgUuid: null, preview: text, msgIndex: at, createdAt: 1, platform: 'gemini.google.com' });
    const boundTo = async (h, url) => { const s = await h.page.evaluate(() => { const v = window.__acnStore ? window.__acnStore()['acn-bookmarks-v1'] : null; return typeof v === 'string' ? JSON.parse(v) : v; });
        return s && s[url] && s[url].bookmarks[0] ? s[url].bookmarks[0].msgUuid || null : 'no record'; };
    const jumpTo = async (h, n) => {
        await h.page.evaluate("window.__mockGemini.userScroll('bottom')");
        await sleep(600);
        await h.page.evaluate((n) => { const q = document.querySelectorAll('[data-acn-role="nav-item"]')[n - 1]; if (q) q.click(); }, n);
        const settled = await h.settle(60000, 1500);
        return h.page.evaluate(([n, settled]) => {
            const e = document.querySelector('[data-mock-turn="' + n + '"] [data-testid="user-prompt-content"]'), b = e && e.getBoundingClientRect();
            const m = document.querySelector('[data-acn-jump-target]'), toasts = (window.__acnToasts || []).slice();
            const inView = !!b && b.bottom > 0 && b.top < innerHeight, marked = !!e && !!m && (e === m || e.contains(m) || m.contains(e)) && !m.querySelector('[data-mock-turn]');
            return { ok: settled && inView && marked && !toasts.length, settled, inView, marked, toasts };
        }, [n, settled]);
    };
    await par([
        fixture(['N1'], async (r) => {
            const h = await open(r, ['N1'], C32, { noAnswer: { 30: true } });
            if (!h) return;
            await h.openNav();
            const v0 = await h.waitReady(32, 8000);
            await sleep(2000);
            const v = await h.nav(), s = await jumpTo(h, 30);
            r.check('N1', 'new', 'turn 30 has no answer, so no id: the index stays ready and "ok" with 32 listed, one read, and its question is jumped to',
                    v0.count === '32' && v.count === '32' && v.check === 'ok' && v.banner === null && h.hits.length === 1 && s.ok,
                    fmt(v) + ' reads=' + h.hits.length + ' landing=' + JSON.stringify(s));
            await h.close();
        }),
        fixture(['N2'], async (r) => {
            const SENT = 'A question whose answer never starts, about Roche limits?';
            const h = await open(r, ['N2'], C32, { noAnswer: { 33: true } });
            if (!h) return;
            await h.openNav();
            const v0 = await h.waitReady(32, 8000), s = await sendIn(h, SENT);
            await sleep(3000);
            const mid = await h.nav(), at = await s.first(40000), v = await h.until((x) => x.count === '33', 10000, 300);
            await sleep(25000);
            const n = await s.reads(), w = await h.nav();
            r.check('N2', 'new', 'a question sent whose answer never starts: index-check not "ok" while it is unlisted, one read 20-26 s after the send, 33 listed with it last, "ok", and no further read 25 s later',
                    v0.count === '32' && mid.check === 'pending' && at >= 19500 && at < 26000 && v.count === '33' && v.items[32] === SENT && n === 1 && w.count === '33' && w.check === 'ok' && w.banner === null,
                    'mid=' + mid.check + ' first read at ' + at + ' ms, reads=' + n + ' ' + fmt(w));
            await h.close();
        }),
        fixture(['N3'], async (r) => {
            const SENT = 'A question whose answer starts six seconds later, about Lagrange points?';
            const h = await open(r, ['N3'], C32, { answerAfterMs: { 33: 6000 } });
            if (!h) return;
            await h.openNav();
            await h.waitReady(32, 8000);
            const s = await sendIn(h, SENT), at = await s.first(20000), v = await h.until((x) => x.count === '33', 10000, 300);
            await sleep(22000);
            const k = await h.page.evaluate(() => Array.prototype.map.call(document.querySelectorAll('[data-mock-turn="33"] [data-acn-bookmark]'), (f) => f.getAttribute('data-acn-bookmark')));
            const n = await s.reads(), w = await h.nav(), id = turnId(C32, 33), keys = k.sort().join() === [id, id + ':answer'].join();
            r.check('N3', 'new', 'a question whose answer, and id, come 6 s later: no read before them, one after; 33 listed, index "ok", both flags keyed by the id',
                    at >= 5800 && at < 12000 && v.count === '33' && v.items[32] === SENT && n === 1 && w.check === 'ok' && keys,
                    'first read at ' + at + ' ms, reads=' + n + ' keys ok=' + keys + ' ' + fmt(w));
            await h.close();
        }),
        fixture(['N4'], async (r) => {
            const h = await open(r, ['N4'], C6, { noAnswer: { 1: true } });
            if (!h) return;
            await h.openNav();
            await h.waitReady(6, 8000);
            await sleep(1500);
            const v = await h.nav(), s = await jumpTo(h, 1);
            r.check('N4', 'new', 'the chat\\'s FIRST question has no answer: 6 listed, "ok", and it is jumped to', v.count === '6' && v.check === 'ok' && s.ok,
                    fmt(v) + ' landing=' + JSON.stringify(s));
            await h.close();
        }),
        fixture(['N5'], async (r) => {
            const h = await open(r, ['N5'], C32, { noAnswer: { 23: true }, loadDelayMs: 60000 });
            if (!h) return;
            await h.openNav();
            const v0 = await h.waitReady(32, 8000);
            await h.page.evaluate("window.__mockGemini.userScroll('top')");
            await sleep(12000);
            const g = await h.page.evaluate('window.__h.gallery()'), v = await h.nav();
            r.check('N5', 'new', 'the first LOADED question has no answer and 12 s at the top bring nothing: the history is still not called complete (the gallery keeps its note)',
                    v0.count === '32' && v.loaded === 10 && g.note === true, fmt(v) + ' gallery note=' + g.note);
            await h.close();
        }),
        fixture(['N6'], async (r) => {
            const SENT = 'A question the server lists late, about Trojan asteroids?';
            const h = await open(r, ['N6'], C32, { noAnswer: { 33: true }, rpc: { firstNewest: 'drop' } });
            if (!h) return;
            await h.openNav();
            await h.waitReady(32, 8000);
            const s = await sendIn(h, SENT);
            await sleep(3000);
            const x = await h.page.evaluate('window.__h.exportFull()');
            await h.openNav();   // the export's own panel replaced Navigate
            let second = null, bad = false, v = await h.nav();
            while (Date.now() - s.t0 < 80000 && v.count !== '33') {
                bad = bad || v.banner === 'degraded' || v.check === 'mismatch';
                await sleep(300);
                v = await h.nav();
            }
            const n = await s.reads(), sent = h.hits.filter((x) => x.t > s.t0);
            if (sent.length > 1) second = sent[1].t - s.t0;
            r.check('N6', 'new', 'the first newest page leaves the unanswered question out: asked again at 60 s, then listed (2 reads, never degraded); an export before that says a message on screen is not in the file',
                    /1 message on screen/.test(x || '') && !/complete conversation history/.test(x || '') && v.count === '33' && v.items[32] === SENT && n === 2 && v.banner === null && !bad && second >= 59500,
                    'second read at ' + second + ' ms, degraded meanwhile=' + bad + ' export names it=' + /1 message on screen/.test(x || '') + ' reads=' + n + ' ' + fmt(v));
            await h.close();
        }),
        fixture(['N7'], async (r) => {
            const h = await open(r, ['N7'], C32, { noAnswer: { 23: true, 13: true, 3: true } });
            if (!h) return;
            await h.openNav();
            await h.waitReady(32, 8000);
            const s = await jumpTo(h, 1), v = await h.nav();
            r.check('N7', 'new', 'every page\\'s first question has no answer: the jump to Q1 still pages to it', s.ok && v.count === '32', fmt(v) + ' landing=' + JSON.stringify(s));
            await h.close();
        }),
        fixture(['N10'], async (r) => {
            const X = 'A prompt that failed and was sent again, about libration points?', url = 'https://gemini.google.com/app/' + C6;
            const store = { 'acn-bookmarks-v1': JSON.stringify({ [url]: { bookmarks: [oldMark('bm_x', X, 2)] } }) };
            const h = await open(r, ['N10'], C6, { qText: { 3: X, 4: X }, noAnswer: { 3: true }, rpc: { omit: { 3: true } } }, { store });
            if (!h) return;
            await h.openNav();
            const v = await h.waitReady(5, 8000);
            await sleep(3000);
            const u = await boundTo(h, url);
            r.check('N10', 'new', 'an old positional bookmark on a failed question the index does not hold: never bound to its retry, which took its place in the index', v.count === '5' && u === null, fmt(v) + ' bound=' + u);
            await h.close();
        }),
        fixture(['N11'], async (r) => {
            const url = 'https://gemini.google.com/app/' + C32, Q5 = 'The fifth question, asked again much later?';
            const store = { 'acn-bookmarks-v1': JSON.stringify({ [url]: { bookmarks: [oldMark('bm_5', Q5, 4)] } }) };
            const h = await open(r, ['N11'], C32, { qText: { 5: Q5, 27: Q5 }, loadDelayMs: 60000, rpc: { delayMs: { full: 14000 } } }, { store });
            if (!h) return;
            await h.openNav();
            await h.page.evaluate("window.__mockGemini.userScroll('top')");
            await sleep(11000);
            const mid = await h.nav(), u0 = await boundTo(h, url), v = await h.waitReady(32, 15000);
            await sleep(1500);
            const u = await boundTo(h, url);
            r.check('N11', 'new', 'an old positional bookmark on Q5, repeated by Q27, with the history and the index both slow: 11 s at the top bind nothing and call nothing complete (the note stays), nor does the index bind',
                    mid.count === '10' && mid.note === true && u0 === null && v.count === '32' && u === null, 'mid=' + fmt(mid) + ' bound=' + u0 + ' then ' + fmt(v) + ' bound=' + u);
            await h.close();
        }),
        fixture(['N13'], async (r) => {
            const X = 'A prompt that failed above the loaded part, about tidal locking?', url = 'https://gemini.google.com/app/' + C32;
            const store = { 'acn-bookmarks-v1': JSON.stringify({ [url]: { bookmarks: [oldMark('bm_x', X, 21)] } }) };
            const h = await open(r, ['N13'], C32, { qText: { 22: X, 23: X }, noAnswer: { 22: true }, rpc: { omit: { 22: true } } }, { store });
            if (!h) return;
            await h.openNav();
            const v = await h.waitReady(31, 8000);
            await sleep(3000);
            const u = await boundTo(h, url);
            r.check('N13', 'new', 'the same with the failed question not loaded yet: still never bound to its retry', v.count === '31' && u === null, fmt(v) + ' bound=' + u);
            await h.close();
        }),
        fixture(['N14'], async (r) => {
            const X = 'continue';
            const h = await open(r, ['N14'], C32, { qText: { 28: X, 29: X }, noAnswer: { 28: true, 29: true }, rpc: { omit: { 29: true } } });
            if (!h) return;
            await h.openNav();
            await h.waitReady(31, 8000);
            await sleep(5000);
            const v = await h.nav();
            r.check('N14', 'new', 'two unanswered questions that read the same, one of them in the index: neither is guessed at, and the index is kept ("pending", 31 listed, one read)',
                    v.count === '31' && v.check === 'pending' && v.banner === 'ready-with-notes' && h.hits.length === 1, fmt(v) + ' reads=' + h.hits.length);
            await h.close();
        }),
        fixture(['N12'], async (r) => {
            const url = 'https://gemini.google.com/app/' + C6, Q3 = 'A question of its own, about Hill spheres?';
            const store = { 'acn-bookmarks-v1': JSON.stringify({ [url]: { bookmarks: [oldMark('bm_3', Q3, 2)] } }) };
            const h = await open(r, ['N12'], C6, { qText: { 3: Q3 } }, { store });
            if (!h) return;
            await h.openNav();
            const v = await h.waitReady(6, 8000);
            await sleep(2000);
            const u = await boundTo(h, url);
            r.check('N12', 'new', 'an old positional bookmark is not bound there even where every test would pass: no test can tell it from a repeat of a question the index leaves out', v.count === '6' && u === null, fmt(v) + ' bound=' + u + ' turn 3=' + turnId(C6, 3));
            await h.close();
        }),
        fixture(['N9'], async (r) => {
            const h = await open(r, ['N9'], C32, { noAnswer: { 30: true }, rpc: { omit: { 30: true } } });
            if (!h) return;
            await h.openNav();
            await h.waitReady(31, 8000);
            await sleep(23000);
            const v = await h.nav(), text = await h.page.evaluate(() => { const b = document.querySelector('.acn-ci-note'); return b ? b.textContent : ''; });
            const note = await h.page.evaluate("window.__h.search('Gemini question')");
            r.check('N9', 'new', 'an unanswered question the index never held, between two it holds: Navigate and Search say one question on the page is not listed, and 23 s later no read is repeated',
                    /1 unanswered question on the page not listed/.test(text) && v.check === 'pending' && h.hits.length === 1 && /1 unanswered question on the page not listed/.test(JSON.stringify(note)), fmt(v) + ' note=' + JSON.stringify(text) + ' reads=' + h.hits.length);
            await h.close();
        }),
        fixture(['N8'], async (r) => {
            const h = await open(r, ['N8'], C32, { noAnswer: { 30: true } });
            if (!h) return;
            await h.openNav();
            await h.waitReady(32, 8000);
            await sleep(1500);
            await h.page.evaluate(() => { document.querySelector('[data-mock-turn="30"] [data-testid="user-prompt-content"] > p').textContent = 'Another question altogether?'; });
            const v = await h.until((x) => x.banner === 'degraded', 8000, 300);
            r.check('N8', 'new', 'an unanswered question that is not the one the index has there: a mismatch, never "ok"', v.banner === 'degraded' && v.check === 'mismatch', fmt(v));
            await h.close();
        }),
    ]);
`;
    src = src.slice(0, at) + i13 + i13b + src.slice(end);
    const at14 = src.lastIndexOf('\n', src.indexOf("await seq(fixture(['I14']")) + 1;
    src = src.slice(0, at14) + own + src.slice(at14);
    src = one(src, "'I13', 'I13b', 'I14',", "'I13', 'I13b', 'N1', 'N2', 'N3', 'N4', 'N5', 'N6', 'N7', 'N8', 'N9', 'N10', 'N11', 'N12', 'N13', 'N14', 'I14',");
    src = one(src, `document.querySelectorAll('img[data-test-id="uploaded-img"]'), function (i) { return i.getAttribute('src'); }`,
              `document.querySelectorAll('[data-mock-turn] img'), function (i) { return i.getAttribute('src'); }`);
    // A jump's page cap there is the chat's turns + 2 (the page size is unmeasured).
    {
        const a = src.indexOf("fixture(['I12l']"), b = src.indexOf("fixture(['I12m']");
        if (a < 0 || b < a) { console.log('INVALID: I12l moved'); process.exit(1); }
        let c = src.slice(a, b);
        c = one(c, 'loadDelayMs: 1500', 'loadDelayMs: 600'); c = one(c, 'ceil(32/10)+2 = 6 pages ("cap=6"', '32+2 = 34 pages ("cap=34"');
        c = one(c, '"end=cap pages=6" line', '"end=cap pages=34" line');
        c = one(c, ' cap=6\\b', ' cap=34\\b'); c = one(c, 'end=cap pages=6\\b', 'end=cap pages=34\\b'); c = one(c, 'timeout: 60000', 'timeout: 120000');
        src = src.slice(0, a) + c + src.slice(b);
    }
    src = one(src, "g.cards.length === 2 && srcs.length === 2 &&", "g.cards.length === 2 && srcs.length === 2 && g.cards.map((c) => c.label).join() === 'Q#3,Q#9' &&");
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
    if (argv.indexOf('--only') === -1) argv.push('--only', 'G');   // the other sites' fixtures run in their own probe
    const at = src.indexOf('async function gmLoadPages(pg) {'), w = 'await pg.waitForTimeout(600);\n    }', e = src.indexOf(w, at);
    if (at < 0 || e < at) { console.log('INVALID: gmLoadPages changed'); process.exit(1); }
    src = src.slice(0, e) + TOP('pg') + src.slice(e);
    // There an old positional record is never bound (N10-N13).
    src = one(src, 'binds to its turn only on proof ("Q#5"); one that does not prove reads "Q#?"', 'is never bound there: both read "Q#?"');
    src = one(src, "proof.msgUuid === gmTurnIdNode(5) && !wrong.msgUuid", "!proof.msgUuid && !wrong.msgUuid");
    src = one(src, "=== 'Q#5|Q#?'", "=== 'Q#?|Q#?'");
    src = one(src, "and a provable positional record binds then'", "and a positional record is still not bound there'");
    src = one(src, "b1.msgUuid === tid(5) && shownLabel === 'Q#5'", "!b1.msgUuid && shownLabel === 'Q#?'");
}
console.log('check-gemini-new-page: the rebuilt markup, through ' + name);

const m = new Module(file, module);
m.filename = file;
m.paths = Module._nodeModulePaths(__dirname);
m._compile(src, file);
