// Checks for Claude's paged history (v12.23, DEC-075): jumps, bookmarks and answer flags when the page
// holds older messages back.
//
// Run: node probes/check-claude-paged-jump.js [--browser chromium|firefox|webkit|all] [-j N] [--only PJ1,PJ4] [--quiet]
//      ACN_SCRIPT=/path/to/other.user.js node probes/check-claude-paged-jump.js   (v12.22: every [new] check fails)
// Exits non-zero on any failed check or invalid run. CI runs it through check-claude-far-jump.js, which calls
// runEngine() after its own checks on each engine (so .github/scripts/probe-lanes.sh is unchanged).
//
// THE BUG THIS GATES (the owner, 2026-12-29; measured live by the agent the same day: Chrome + Tampermonkey
// 5.5, the owner's profile, visible tab, chat 3d7b6dc1, 140 questions, v12.22; TROUBLESHOOTING, "Claude's
// paged history"). Claude no longer puts the whole conversation in its virtualizer: a load holds the newest
// 32 messages (aria-setsize 32, rows numbered 0-31 within them), and each time the view comes within 400 px
// of the top the page fetches about 30 older ones and prepends them, renumbering every row. Navi's jump
// assumed every row was there from the load. Measured on v12.22, three clicks each:
//   - Navigate or a question bookmark to Q1 from the bottom: the jump went to the top of what was loaded,
//     found row 0 mounted and called it Q1 by construction (path 248), with no toast; each click loaded one
//     more page and landed one page further up;
//   - Navigate, a question or an answer bookmark to Q70 or A1 from the bottom: the toast "That message is
//     not currently rendered", and the view put back where it was;
//   - with the whole history loaded by hand, Navigate to Q70 from the bottom still failed: the loop anchored
//     its geometry on a pinned-tail row (the answers' data-turn-key is no longer a uuid, so the cluster in
//     view held one question pair against the tail's two);
//   - an answer flag made on a row loaded after the first page stayed "A#?": the answer map places answers
//     only below the row count taken at load (32).
//
// The fixture: the virtualizing mock with 140 questions (280 rows) and its pagedHistory knob (first 32,
// pages of 30, 190 ms each, the data-older marker and the 400 px trigger, all from the live measurement),
// the row heights of the live chat (probes/fixtures/claude-row-heights-3d7b6dc1.json, every row measured
// by a sweep) with the live estimate for an unmeasured row (287,141 px / 280 rows = 1025.5, rounded to 1026 px), the last 4
// rows pinned at the end of the scroll height (live: rows 276-279 mounted at every position), a 3-row
// window (live: the cluster 165-167 where the first aim for Q70 landed), the October answer markup with its
// activity line (answers never match their payload text, as live), and the December keys: a question's
// data-turn-key is its uuid, an answer's is its question's uuid + '-hub-reply' (live). No data-perf-row
// (gone live). The live header over the scroller's top (45 px, scroll-padding-top 45px). The viewport is
// sized so the scroller is about the live 673 px. "In view" is below that header.
//
// Preconditions (INVALID, not FAIL; they describe the fixture and the harness only):
//   P1  the index is ready and the page is visible
//   P2  Navigate lists 140 and the target's item exists (nav runs); the seeded card is the only one (bm runs)
//   P3  at click time: the start position holds (the bottom, or the top for PJ3), and the mock holds the
//       target back (PJ1, PJ2, PJ5, PJ6) or holds nothing back (PJ3, PJ4, PJ7)
// Checks (each on a fresh page, one click; [new] fails on v12.22, [guard] passes on both):
//   PJ1  [new]   Navigate to Q1 from the bottom of a fresh load: Q1's bubble (found by its turn key) is in
//               view once the view has been still for 800 ms, still in view 1.5 s later, no toast
//   PJ2  [new]   the same for Q70
//   PJ3  [guard] the whole history loaded, from the top: Navigate to Q140 (mounted, pinned) lands it
//   PJ4  [new]   the whole history loaded and scrolled through by hand (every row measured), from the
//               bottom: Navigate to Q70 lands it. With the live heights the first aim lands on rows
//               164-166, 27 past the target, as live (165-167), where v12.22 anchored on the tail
//   PJ5  [new]   the Q#1 bookmark card (a seeded schema-2 record keyed by the message uuid), from the bottom
//               of a fresh load, lands Q1
//   PJ6  [new]   the answer bookmark to A70 (seeded, bound by uuid), from the bottom of a fresh load, lands
//               A70's answer (its top in view)
//   PJ7  [new]   the whole history loaded by hand: A70's answer, mounted, is placed (its flag's host
//               carries its uuid in data-acn-bookmarked, not "<hash>@<row>"), and a flag clicked on it
//               makes a card labelled "Answer to Q#70". Read before the click: the click refetches the
//               index for an unplaced answer, and a rebuild resets the row count on v12.22 too
//   PJ8  [new]   PJ1's jump logs one "[ACN] history: paged in ... end=loaded" line (the evidence on a user's
//               console of what the pager did)
//   PJ9  [new]   older pages never arrive (the mock's page takes 60 s; its spinner shows): Navigate to Q1
//               from the bottom fails visibly, a toast, no resolved jump, and the view back at the bottom where
//               it started (within 50 px), instead of calling the oldest
//               LOADED row Q1 (v12.22 called row 0 Q1 with no toast; v12.23 pages for 4 s, then the loop
//               must not resolve the head by construction on a partial history)
//   PJ11 [new]  the whole history loaded (one run as loaded, one with every row measured as after the user
//               scrolled through it): Navigate from the bottom to Q10, Q29, Q50, Q100 and Q120 lands each
//               (v12.22's bisect kept the pinned tail in its window: with the live 4-row tail its lower bracket
//               was never recorded; Codex Tier 3 round 1 simulated Q29 ending nudge-cap)
//   PJ12 [new]  the A70 answer bookmark's landing (PJ6's run): a target taller than the view lands with its top
//               just below the live 45 px header (the scroller's scroll-padding-top), 43 to 69 px from the
//               scroller's top; v12.22 put it at 0, its first lines under the header
//   PJ13 [new]  two pages loaded by hand (92 of 280 rows): a flag on A125's answer (row 61 in that numbering,
//               past the load-time count of 32) binds at once, its card "Answer to Q#125" and its host's uuid;
//               after the rest is loaded the card still names A125 (v12.22: "A#?", a row number from the partial
//               numbering that a twin could later prove; Codex Tier 3 round 1's CRITICAL)
//   PJ14 [guard] a stored row is read only at its own row count: two pages loaded by hand, A125's answer made
//               unplaceable (Q125 and Q126 with the same short text and no usable key, and A125's own key no
//               question's uuid) and given the same text
//               as A31; its flag makes an unbound record (row 61 of 92); after the rest is loaded, row 61 shows
//               A31, the twin. The record must stay unbound ("A#?"), never "Answer to Q#31". v12.22 passes it
//               (its bound stays 32, so row 61 is never placed); v12.23 without _bmRowValid binds it to A31
//               (Codex Tier 3 rounds 2 and 3: a stored row read in another numbering)
//   PJ15 [guard] a record from before v12.23 (no pendingShift), seeded as v12.22 saved it for A125 at row 61 of a
//               92-row page, with the twin hash (the fixture of PJ14): after a fresh load and the rest loaded by
//               hand, A31 sits at row 61; the record stays "A#?". v12.22 passes it (its bound stays 32); v12.23
//               without the stamp-less limit binds it to A31 (Codex Tier 3 round 5's CRITICAL)
//   PJ16 [new]  the payload holds a second, completed answer entry after A31 and after A58 that the page draws no row
//               for (live: chat 146d65d2, 124 rows for 126 entries), and the question after each target is attachment-only
//               (no user-message node, as live after A19): the A19, A40 and A60 answer bookmarks, each clicked
//               from the bottom (A19 on a fresh load), land their answers. v12.23 ended A19 nudge-cap with its row on
//               screen: the bracket's far pair (the pinned tail) carried offset 2 against the adjacent question's 0, and
//               the resolved row was called a guess (v12.24)
//   PJ17 [new]  the same payload, the history loaded by hand: A31's answer (its question carries the second entry) is
//               placed, its uuid on its flag's host, and a flag on it makes "Answer to Q#31". v12.23 placed an answer
//               only as its question's SOLE answer: "A#?" (live: 19 of 248 questions in chat 6e1441cf) (v12.24)
//   PJ18 [guard] the whole history loaded by hand, A40's answer row showing Q100's December key and A100's own row
//               no question's: a flag on A40's row makes "A#?", never "Answer to Q#100". 1f2cb0e (v12.24's first
//               placement by key) placed it as A100 (Tier 2 of the v12.24 review)
//   PJ19 [guard] the same rows, A40's row on screen: the A100 bookmark lands A100's own row, no toast. 1f2cb0e's key
//               match took A40's row, the only one claiming A100
//   PJ20 [guard] the same wrong key with two merged rows (the predicate warns, so the position is not trusted) and
//               A40's row at the window's top (Q40 not mounted, Q41 below): its flag makes "A#?". 2022d4f checked only
//               the question row above and placed it as A100 (Codex Tier 3 round 1's CRITICAL)
//   PJ21 [new]  PJ14's unplaceable A125 with two merged rows held back (92 of 280 rows loaded): its record stores 188
//               rows held back, as the page draws them; 372028e stored 190, the rendered entries, which grows as merged
//               rows appear above the newest question, so a stored row could match again elsewhere (Codex Tier 3
//               round 2's CRITICAL)
//   PJ22 [guard] PJ20 with Q41 keyless, named by its text only: A40's flag makes "A#?". 372028e read only a question's id
//               and placed it as A100 (Codex Tier 3 round 2's CRITICAL)
//   PJ31 [new]  one merged row and the snapshot's last answer still being written, all loaded: Search lists it once.
//               c66dc3e listed it twice (its row read as past the snapshot; GitHub Codex on PR #120)
//   PJ32 [new]  the same, the snapshot holding only the start of A140, its row too short to anchor: Search finds the
//               text the page shows since, once. 6991d2b found nothing (GitHub Codex on PR #120)
//   PJ10 [new]  the same paging with no marker in the feed (markup drift): Navigate to Q1 from the bottom
//               lands Q1, or fails visibly with a toast and nothing resolved; never row 0 of the loaded part
//               called Q1 (with no marker the count cannot see the paging: only the row's own key can)
//   E           no page errors in any run
//
// CONTEXT of these results: Playwright <engine>, page realm, headless, this machine; the userscript inlined
// into the mock, GM storage and the conversation request stubbed. The mock's paging is a model of the live
// page built from one live measurement, not Claude's code: real-browser acceptance on Safari + Userscripts,
// Chrome + Tampermonkey and Firefox + Tampermonkey is the owner's (DEC-031).

'use strict';

const fs = require('fs');
const path = require('path');

const REPO = path.join(__dirname, '..');
let playwright;
try { playwright = require(path.join(REPO, 'node_modules', 'playwright')); }
catch (e) { playwright = require('playwright'); }

const ORG  = '99999999-9999-4999-8999-999999999999';
const CONV = 'c5c5c5c5-c5c5-4c5c-8c5c-c5c5c5c5c5c5';
const CHAT_URL = 'https://claude.ai/chat/' + CONV;
const MOCK = process.env.ACN_MOCK || path.join(REPO, 'tests/mock-pages/claude-virtualized.html');
const TURNS = 140;
const ROWS = TURNS * 2;
const SUFFIX = ' VISIBLE-NOT-SR-ONLY';
const REPLY = '-hub-reply';   // live: an answer row's data-turn-key is its question's uuid + this
const rowOfQ = (turn) => (turn - 1) * 2;
const uuidFor = (i) => CONV.slice(0, 24) + String(i).padStart(12, '0');
const keyOf = (i) => (i % 2 === 0 ? uuidFor(i) : uuidFor(i - 1) + REPLY);
const LIVE = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'claude-row-heights-3d7b6dc1.json'), 'utf8'));

// blindAfter: turns after whose answer the payload holds a second, completed answer entry that the page draws no row
// for (live, chat 146d65d2, 2026-12-30: 124 rows for 126 entries, the two such entries at path 62 and 115). The DOM rows
// keep their uuids (uuidFor(row)); the extra entries get their own.
function buildPayload(opts) {
    const blind = (opts && opts.blindAfter) || [];
    // Attachment-only questions: files and no text, as live (146d65d2: 23 of 23 such questions, Tier 3 round 5).
    const chips = (opts && opts.chipTurns) || [];
    const msgs = [];
    let prev = '00000000-0000-4000-8000-000000000000';
    for (let t = 1; t <= TURNS; t++) {
        const q = { uuid: uuidFor((t - 1) * 2), parent_message_uuid: prev, sender: 'human',   // its DOM row's uuid
                    content: [{ type: 'text', text: 'Question number ' + t + ': how do I handle case ' + t + ' when the input is unusual?' + SUFFIX }],
                    attachments: [], files: [] };
        if (chips.indexOf(t) !== -1) { q.content = []; q.files = [{ file_name: 'attachment-' + t + '.png', file_kind: 'image' }]; }
        msgs.push(q); prev = q.uuid;
        const a = { uuid: uuidFor((t - 1) * 2 + 1), parent_message_uuid: prev, sender: 'assistant', stop_reason: 'end_turn',
                    content: [{ type: 'text', text: 'Answer number ' + t + ': validate the input first, then branch on the result.' }],
                    attachments: [], files: [] };
        msgs.push(a); prev = a.uuid;
        if (blind.indexOf(t) !== -1) {
            const x = { uuid: CONV.slice(0, 24) + 'ffff' + String(t).padStart(8, '0'), parent_message_uuid: prev, sender: 'assistant',
                        stop_reason: 'end_turn', content: [],   // live: completed, no content blocks (146d65d2, 6e1441cf)
                        attachments: [], files: [] };
            msgs.push(x); prev = x.uuid;
        }
    }
    // PJ31: the snapshot ends in an answer still being written (no stop_reason yet), which the page draws.
    if (opts && opts.tailUnfinished) {
        for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i].sender === 'assistant') {
            msgs[i].stop_reason = null;
            // PJ32: the snapshot caught only the start of it; the page shows what came since.
            if (opts.tailStale) msgs[i].content = [{ type: 'text', text: 'Answer number ' + TURNS + ':' }];
            break;
        }
    }
    msgs.forEach((m, i) => { m.index = 1000 + i * 3; m.created_at = '2026-12-01T00:00:00Z'; m.text = ''; });
    return { uuid: CONV, name: 'paged history checks', model: 'claude-opus-5-6', current_leaf_message_uuid: prev, chat_messages: msgs };
}

function buildPage(scriptContent, mockConfig, payload, seed) {
    const mockHTML = fs.readFileSync(MOCK, 'utf8');
    const bodyMatch = mockHTML.match(/<body[^>]*>([\s\S]*)<\/body>/i);
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>paged history checks</title></head><body>
<script>window.__MOCK_CONFIG = ${JSON.stringify(mockConfig)};</script>
${bodyMatch ? bodyMatch[1] : mockHTML}
<script>delete window._aiNavAlreadyLoaded;</script>
<script>
(function () {
    var BODY = ${JSON.stringify(JSON.stringify(payload))};
    var SEED = ${JSON.stringify(seed ? JSON.stringify(seed) : null)};
    window.__acn = { toasts: [] };
    if (${JSON.stringify(!!process.env.PAGED_DEBUG)}) localStorage.setItem('acnJumpDebug', '1');   // PAGED_DEBUG=1: the jump log
    if (SEED !== null) localStorage.setItem('__gmsync:acn-bookmarks-v1', JSON.stringify(SEED));
    window.GM_getValue = function (k, d) { var t = localStorage.getItem('__gmsync:' + k); return t === null ? d : JSON.parse(t); };
    window.GM_setValue = function (k, v) { localStorage.setItem('__gmsync:' + k, JSON.stringify(v)); };
    window.GM_xmlhttpRequest = function (opts) {
        var url = opts.url || '';
        function respond(status, body) {
            setTimeout(function () {
                if (status === 200 && opts.onload) opts.onload({ status: 200, responseText: body });
                else if (opts.onerror) opts.onerror({ status: status });
            }, 10);
        }
        if (/\\/usage$/.test(url)) { respond(500, ''); return; }
        if (/\\/api\\/organizations$/.test(url)) {
            respond(200, JSON.stringify([{ uuid: ${JSON.stringify(ORG)}, name: 'Fixture Org', capabilities: ['chat'] }]));
            return;
        }
        if (/chat_conversations\\//.test(url)) { respond(200, BODY); return; }
        respond(404, '');
    };
    try { document.cookie = 'lastActiveOrg=' + ${JSON.stringify(ORG)} + '; path=/'; } catch (e) {}
    new MutationObserver(function (recs) {
        for (var i = 0; i < recs.length; i++) {
            for (var j = 0; j < recs[i].addedNodes.length; j++) {
                var n = recs[i].addedNodes[j];
                if (n.nodeType === 1 && n.getAttribute('data-acn-role') === 'toast') {
                    window.__acn.toasts.push({ at: performance.now(), text: n.textContent });
                }
            }
        }
    }).observe(document.documentElement, { childList: true, subtree: true });
}());
</script>
<script>${scriptContent}</script></body></html>`;
}

// Where the target is. kind 'question': its bubble, under the element carrying its turn key; 'answer':
// the answer node of the row whose key is its question's uuid + REPLY. In view: fully inside the scroller,
// or, for a node taller than 0.8 of it, its top inside.
const MEASURE = `(function (a) {
    var sc = document.getElementById('mock-scroll-container');
    var r = sc.getBoundingClientRect();
    var keyed = document.querySelectorAll('#mock-feed [data-turn-key="' + a.key + '"]');
    var node = null;
    if (keyed.length === 1) {
        node = a.kind === 'question'
            ? keyed[0].querySelector('[data-user-message-bubble="true"]')
            : (keyed[0].closest('[data-index]') || keyed[0]).querySelector('[data-testid="assistant-message"]');
    }
    var mv = window.__mockVirtualization;
    var hdr = mv.stickyHeader || 0;   // the visible area starts below the header
    var out = { scrollTop: Math.round(sc.scrollTop), max: sc.scrollHeight - sc.clientHeight, clientHeight: sc.clientHeight, keyed: keyed.length, mounted: !!node,
                inView: false, offTop: null, heldBack: mv.heldBack(), toasts: window.__acn.toasts.slice(),
                visible: document.visibilityState };
    if (node) {
        var s = node.getBoundingClientRect();
        out.offTop = Math.round(s.top - r.top);
        out.inView = s.height > (sc.clientHeight - hdr) * 0.8
            ? (s.top >= r.top + hdr - 1 && s.top <= r.bottom - 20)
            : (s.top >= r.top + hdr - 1 && s.bottom <= r.bottom + 1);
    }
    return out;
})`;

const R_DENSE_BLIND = [48, 60, 72, 84, 96, 98, 99, 102, 104, 106, 108, 112, 116, 120, 124, 128, 132, 136, 138];
const RUNS = [
    { id: 'NAV1', checks: ['PJ1', 'PJ8'], via: 'nav', turn: 1, start: 'bottom', held: true },
    { id: 'NAV70', checks: ['PJ2'], via: 'nav', turn: 70, start: 'bottom', held: true },
    { id: 'NAV140T', checks: ['PJ3'], via: 'nav', turn: 140, start: 'top', loadAll: true },
    { id: 'NAV70L', checks: ['PJ4'], via: 'nav', turn: 70, start: 'bottom', loadAll: true, measureAll: true },
    { id: 'BMQ1', checks: ['PJ5'], via: 'bookmark', turn: 1, start: 'bottom', held: true },
    { id: 'BMA70', checks: ['PJ6', 'PJ12'], via: 'bookmark', turn: 70, answer: true, start: 'bottom', held: true },
    { id: 'FLAG70', checks: ['PJ7'], via: 'flag', turn: 70, answer: true, start: 'none', loadAll: true },
    { id: 'STALL1', checks: ['PJ9'], via: 'nav', turn: 1, start: 'bottom', held: true, stall: true },
    { id: 'NOMARK1', checks: ['PJ10'], via: 'nav', turn: 1, start: 'bottom', held: true, noMarker: true },
    { id: 'FLAG125P', checks: ['PJ13'], via: 'flagPartial', turn: 125, answer: true, start: 'none', pages: 2 },
    { id: 'TWIN125B', checks: ['PJ21'], via: 'flagPartial', turn: 125, answer: true, start: 'none', pages: 2, twin: true, blind: [31, 58] },
    { id: 'TWIN125', checks: ['PJ14'], via: 'flagPartial', turn: 125, answer: true, start: 'none', pages: 2, twin: true },
    { id: 'LEGACY132', checks: ['PJ25'], via: 'legacyTwin', turn: 132, answer: true, start: 'none', twin15: true },
    { id: 'STAMP23', checks: ['PJ26'], via: 'flagPartial', turn: 125, answer: true, start: 'none', pages: 2, blind: [31, 58], twinIdent: true,
      noClick: true, seedStamp: { pendingShift: 188 } },
    { id: 'NOMARK', checks: ['PJ27'], via: 'legacyTwin', turn: 31, answer: true, start: 'none', unpaged: true, blind: [31, 58], twinIdent: true,
      seedStamp: { pendingShift: 188, pendingShiftRows: true } },
    { id: 'BARE31', checks: ['PJ28'], via: 'flag', turn: 31, answer: true, start: 'none', loadAll: true, blind: [31, 58], bareAround: [31, 32] },
    { id: 'BARETAIL', checks: ['PJ29'], via: 'flagPartial', turn: 139, answer: true, start: 'none', pages: 2, bareAround: [135, 136, 137, 138, 139, 140] },
    { id: 'STALEBARE', checks: ['PJ30'], via: 'flagPartial', turn: 125, answer: true, start: 'none', pages: 2, bareAround: [126], staleBare: true, atTop: true },
    { id: 'SEARCHTAIL', checks: ['PJ31'], via: 'search', start: 'none', loadAll: true, blind: [31], tailUnfinished: true,
      query: 'Answer number 140:' },
    { id: 'SEARCHFRESH', checks: ['PJ32'], via: 'search', start: 'none', loadAll: true, blind: [31], tailUnfinished: true, tailStale: true,
      identTail: true, query: 'Identical answer text' },
    { id: 'LEGACY125', checks: ['PJ15'], via: 'legacyTwin', turn: 125, answer: true, start: 'none', twin: true },
    { id: 'FLAG31B', checks: ['PJ17', 'PJ24'], via: 'flag', turn: 31, answer: true, start: 'none', loadAll: true, blind: [31, 58] },
    { id: 'WRONGKEY40', checks: ['PJ18'], via: 'flag', turn: 40, answer: true, start: 'none', loadAll: true, wrongKey: true },
    { id: 'WRONGKEY40T', checks: ['PJ20'], via: 'flag', turn: 40, answer: true, start: 'none', loadAll: true, wrongKey: true, blind: [31, 58], atTop: true },
    { id: 'WRONGKEY40K', checks: ['PJ22'], via: 'flag', turn: 40, answer: true, start: 'none', loadAll: true, wrongKey: true, blind: [31, 58], atTop: true, keylessNext: true },
    { id: 'WRONGKEY100', checks: ['PJ19'], via: 'blindBookmarks', start: 'none', turns: [100], loadAll: true, wrongKey: true },
    { id: 'DENSE', checks: ['PJ23'], via: 'blindBookmarks', start: 'bottom', turns: [100, 30, 130], window: 6, noChips: true,
      blind: R_DENSE_BLIND },
    { id: 'BLIND', checks: ['PJ16'], via: 'blindBookmarks', start: 'bottom', blind: [31, 58], turns: [19, 31, 40, 58, 60] },
    { id: 'SWEEP', checks: ['PJ11'], via: 'sweep', turns: [10, 29, 50, 100, 120], loadAll: true },
    { id: 'SWEEPM', checks: ['PJ11'], via: 'sweep', turns: [10, 29, 50, 100, 120], loadAll: true, measureAll: true },
];

async function runEngine(engine, opts) {
    const scriptPath = process.env.ACN_SCRIPT || path.join(REPO, 'ai-conversation-navigator.user.js');
    const raw = fs.readFileSync(scriptPath, 'utf8').replace(/\/\/ ==UserScript==[\s\S]*?\/\/ ==\/UserScript==\s*/, '');
    const browser = await playwright[engine].launch({
        headless: true,
        args: engine === 'chromium' ? ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage'] : [],
    });
    const payload = buildPayload();
    const turnKeys = [];
    for (let i = 0; i < ROWS; i++) turnKeys.push(keyOf(i));
    const mockConfig = { totalMessages: ROWS, tailRows: 4, tailAtEnd: true, answerTestid: true, answerHeaders: true,
                         turnKeys, windowSize: 3, pagedHistory: { first: 32, page: 30, ms: 190 },
                         rowHeights: LIVE.heights, estimatedHeight: Math.round(LIVE.scrollHeightAllLoadedBeforeSweep / ROWS),
                         stickyHeader: true };
    let failures = 0, invalid = 0;
    const lines = [], pageErrors = [];
    const t00 = Date.now();
    function check(id, desc, ok, detail) {
        if (!ok) failures++;
        if (!ok || !opts.quiet) lines.push({ id, text: '  ' + (ok ? 'PASS' : 'FAIL') + '  ' + id + ' ' + desc + (detail ? ' — ' + detail : '') });
    }
    function precondition(id, ok, detail) {
        if (ok) return true;
        invalid++;
        lines.push({ id, text: '  INVALID  ' + id + ' precondition failed' + (detail ? ' — ' + detail : '') });
        return false;
    }

    async function openPage(seed, cfg, payloadOverride) {
        // 943 x 770: the mock's scroller is then about the live 673 px (its header and input take the rest).
        const context = await browser.newContext({ viewport: { width: 943, height: 770 } });
        const page = await context.newPage();
        const logs = [], errors = [];
        page.on('console', (m) => logs.push(m.text()));
        page.on('pageerror', (e) => errors.push(String(e && e.message || e)));
        const html = buildPage(raw, cfg || mockConfig, payloadOverride || payload, seed);
        await page.route('**/*', (route) => {
            if (/^https:\/\/claude\.ai\/chat\//.test(route.request().url())) {
                route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html }).catch(() => {});
            } else route.abort().catch(() => {});
        });
        await page.goto(CHAT_URL, { waitUntil: 'domcontentloaded', timeout: 120000 });
        return { context, page, logs, errors };
    }
    async function ready(page, logs) {
        const t0 = Date.now();
        while (Date.now() - t0 < 30000 && !logs.some((l) => /conversation index ready/.test(l))) await page.waitForTimeout(200);
        await page.waitForTimeout(1500);
        const vis = await page.evaluate('document.visibilityState');
        return { ok: logs.some((l) => /conversation index ready/.test(l)) && vis === 'visible', vis };
    }
    // The user scrolls to the top until the page holds nothing back (writes only, as a person's scroll would
    // move the view; the mock pages on its scroll event).
    async function loadAllByHand(page) {
        for (let k = 0; k < 60; k++) {
            const held = await page.evaluate(() => {
                const sc = document.getElementById('mock-scroll-container');
                if (sc.scrollTop > 0) sc.scrollTop = 0;
                return window.__mockVirtualization.heldBack();
            });
            if (held === 0) break;
            await page.waitForTimeout(120);
        }
        await page.waitForTimeout(1500);   // the scan after the last page
        return page.evaluate('window.__mockVirtualization.heldBack()');
    }
    async function toBottom(page) {
        for (let k = 0; k < 4; k++) {
            await page.evaluate(() => { const sc = document.getElementById('mock-scroll-container'); sc.scrollTop = sc.scrollHeight; });
            await page.waitForTimeout(250);
        }
    }
    async function toTop(page) {
        for (let k = 0; k < 4; k++) {
            await page.evaluate(() => { document.getElementById('mock-scroll-container').scrollTop = 0; });
            await page.waitForTimeout(250);
        }
    }
    // Brings the target's node into the middle of the view (FLAG70), re-applied until the mock leaves it there.
    // This chat's stored answer records, as the userscript saved them (the mock's GM shim keeps them in localStorage).
    async function storedAnswers(page) {
        return page.evaluate((url) => {
            const t = localStorage.getItem('__gmsync:acn-bookmarks-v1');
            if (t === null) return [];
            let v = JSON.parse(t);
            if (typeof v === 'string') v = JSON.parse(v);
            const set = v[url];
            return ((set && set.bookmarks) || []).filter((b) => b.entityType === 'ai-msg')
                .map((b) => ({ msgUuid: b.msgUuid || null, pendingRow: b.pendingRow, pendingShift: b.pendingShift, pendingShiftRows: b.pendingShiftRows }));
        }, CHAT_URL);
    }

    async function bringIntoView(page, key, kind, wantRow) {
        for (let k = 0; k < 40; k++) {
            const st = await page.evaluate((a) => {
                const sc = document.getElementById('mock-scroll-container');
                const keyed = document.querySelectorAll('#mock-feed [data-turn-key="' + a.key + '"]');
                const S = sc.getBoundingClientRect();
                if (keyed.length !== 1) {
                    // Not mounted: step toward it by the mounted rows' keys (questions carry their path index).
                    const rows = [].slice.call(document.querySelectorAll('#mock-feed [data-index]'));
                    const vis = rows.filter((r) => { const R = r.getBoundingClientRect(); return R.bottom > S.top && R.top < S.bottom; });
                    const ix = vis.map((r) => +r.getAttribute('data-index'));
                    const lo = Math.min.apply(null, ix), want = a.row;
                    sc.scrollTop = sc.scrollTop + (want < lo ? -1 : 1) * Math.max(400, Math.abs(want - lo) * 600);
                    return 'stepped';
                }
                const n = a.kind === 'question' ? keyed[0] : (keyed[0].closest('[data-index]') || keyed[0]);
                const off = n.getBoundingClientRect().top - S.top;
                if (off >= 40 && off <= 200) return 'ok';
                sc.scrollTop = sc.scrollTop + off - 100;
                return 'moved';
            }, { key, kind, row: wantRow !== undefined ? wantRow : rowOfQ(70) + 1 });
            if (st === 'ok') return true;
            await page.waitForTimeout(250);
        }
        return false;
    }

    async function run(R) {
        const row = rowOfQ(R.turn) + (R.answer ? 1 : 0);
        // The twin fixture gives A125's answer row a key that names no question (below).
        const key = (R.twin && row === rowOfQ(125) + 1) ? 'not-a-uuid-125a'
                  : (R.wrongKey && row === rowOfQ(40) + 1) ? keyOf(rowOfQ(100) + 1) : keyOf(row);
        const kind = R.answer ? 'answer' : 'question';
        let seed = null;
        // The questions the mock draws attachment-only (chipRows), files-only in the payload too.
        const chipTurns = R.bareAround || (R.via === 'blindBookmarks' && !R.noChips ? R.turns.map((t2) => t2 + 1) : null);
        let payloadOverride = (R.blind || chipTurns) ? buildPayload({ blindAfter: R.blind || [], chipTurns: chipTurns || [], tailUnfinished: !!R.tailUnfinished,
                                                                      tailStale: !!R.tailStale }) : null;
        if (R.via === 'blindBookmarks') {
            seed = {};
            seed[CHAT_URL] = { bookmarks: R.turns.map((t, i) => ({ id: 'bm_blind' + t, schema: 2, entityType: 'ai-msg',
                contentHash: uuidFor(rowOfQ(t) + 1), msgUuid: uuidFor(rowOfQ(t) + 1), preview: 'Answer number ' + t, msgIndex: t - 1,
                createdAt: 1792898179730 + i, platform: 'claude.ai', pendingHash: null, pendingSender: null, pendingOrdinal: -1, pendingRow: -1 })) };
        }
        if (R.via === 'legacyTwin' && R.twin15) {
            // As v12.22 saved an unplaced answer flag on A132, row 15 of the fresh load (the newest 32 messages).
            seed = {};
            seed[CHAT_URL] = { bookmarks: [{ id: 'bm_legacy132', entityType: 'ai-msg', contentHash: 'e88db299', msgUuid: null,
                preview: 'Identical answer text used twice', msgIndex: 131, createdAt: 1792898179730, platform: 'claude.ai',
                pendingHash: 'aaaaaaaa', pendingSender: 'ai-msg', pendingOrdinal: -1, pendingRow: 15 }] };
        }
        else if (R.via === 'legacyTwin' && !R.seedStamp) {
            // As v12.22 saved an unplaced answer flag: a hash on its row, no uuid, no pendingShift. The hash is the
            // twin text's as this fixture renders it (PJ14's flag reads "e88db299@61").
            seed = {};
            seed[CHAT_URL] = { bookmarks: [{ id: 'bm_legacy125', entityType: 'ai-msg', contentHash: 'e88db299', msgUuid: null,
                preview: 'Identical answer text used twice', msgIndex: 124, createdAt: 1792898179730, platform: 'claude.ai',
                pendingHash: 'aaaaaaaa', pendingSender: 'ai-msg', pendingOrdinal: -1, pendingRow: 61 }] };
        }
        // PJ26: as v12.23 stamped a record (rendered entries, no pendingShiftRows) at row 61 with 188 before row 0;
        // PJ27: as v12.24 stamps one (drawn rows). Both carry the twin text's hash.
        if (R.seedStamp) {
            seed = {};
            seed[CHAT_URL] = { bookmarks: [Object.assign({ id: 'bm_twin', entityType: 'ai-msg', contentHash: 'e88db299', msgUuid: null, preview: 'Identical answer text used twice', msgIndex: 124, createdAt: 1792898179730, platform: 'claude.ai', pendingHash: 'aaaaaaaa', pendingSender: 'ai-msg', pendingOrdinal: -1, pendingRow: 61 }, R.seedStamp)] };
        }
        if (R.via === 'bookmark') {
            seed = {};
            seed[CHAT_URL] = { bookmarks: [R.answer
                ? { id: 'bm_pagedA70', schema: 2, entityType: 'ai-msg', contentHash: uuidFor(row), msgUuid: uuidFor(row),
                    preview: 'Answer number ' + R.turn, msgIndex: R.turn - 1, createdAt: 1792898179730, platform: 'claude.ai',
                    pendingHash: null, pendingSender: null, pendingOrdinal: -1, pendingRow: -1 }
                : { id: 'bm_pagedQ1', schema: 2, entityType: 'user-msg', contentHash: uuidFor(row), msgUuid: uuidFor(row),
                    preview: 'Question number ' + R.turn + ': how do I handle case ' + R.turn + ' when the input is unusual?' + SUFFIX,
                    msgIndex: R.turn - 1, createdAt: 1792898179730, platform: 'claude.ai',
                    pendingHash: null, pendingSender: null, pendingOrdinal: -1, pendingRow: -1 }] };
        }
        let cfg = null;
        if (R.stall) cfg = Object.assign({}, mockConfig, { pagedHistory: { first: 32, page: 30, ms: 60000 } });
        else if (R.noMarker) cfg = Object.assign({}, mockConfig, { pagedHistory: { first: 32, page: 30, ms: 190, noMarker: true } },
                                                 R.twinIdent ? { identicalAnswerRows: [rowOfQ(31) + 1, rowOfQ(125) + 1] } : {});
        // PJ27: the whole history in the page at load and no marker (a chat the page does not page).
        else if (R.unpaged) cfg = Object.assign({}, mockConfig, { pagedHistory: null, identicalAnswerRows: [rowOfQ(31) + 1, rowOfQ(125) + 1] });
        else if (R.twinIdent) cfg = Object.assign({}, mockConfig, { identicalAnswerRows: [rowOfQ(31) + 1, rowOfQ(125) + 1] });
        // PJ32: A140 (and A1, far off) render a short text no snapshot holds, below the text-matching floor.
        else if (R.identTail) cfg = Object.assign({}, mockConfig, { identicalAnswerRows: [rowOfQ(1) + 1, rowOfQ(TURNS) + 1] });
        // Attachment-only questions (no user-message node; their own uuid as the key, as live).
        else if (R.bareAround) {
            cfg = Object.assign({}, mockConfig, { chipRows: R.bareAround.map((t2) => rowOfQ(t2)) });
            // PJ30: the attachment-only Q126 shows Q100's key (Q100 has text): a stale or foreign key.
            if (R.staleBare) { const tk = turnKeys.slice(); tk[rowOfQ(126)] = keyOf(rowOfQ(100)); cfg.turnKeys = tk; }
        }
        else if (R.wrongKey) {
            // A40's answer row shows Q100's December key, the shape of turnkeys' G6 for an answer (Tier 2 of the
            // v12.24 review); A100's own row carries no question's key, so A40's row is the only one claiming A100.
            // Far apart on purpose: next to each other, A100's row would be placed by adjacency too, and two rows
            // claiming one answer leave both unplaced, which hides the claim.
            const tk = turnKeys.slice();
            tk[rowOfQ(40) + 1] = keyOf(rowOfQ(100) + 1); tk[rowOfQ(100) + 1] = 'not-a-uuid-100a';
            // PJ22: the question below with no usable key, so only its text names it.
            if (R.keylessNext) tk[rowOfQ(41)] = 'not-a-uuid-41';
            cfg = Object.assign({}, mockConfig, { turnKeys: tk });
        }
        else if (R.via === 'blindBookmarks') {
            // Live (146d65d2): the question after A19 had no user-message node (an attachment-only question), so no pair
            // above the target sat in the window and the bracket's far side was the pinned tail. The same after A40, A60.
            cfg = Object.assign({}, mockConfig, R.noChips ? {} : { chipRows: R.turns.map((t) => rowOfQ(t + 1)) });
            // Live (6e1441cf): 9 to 15 rows mounted around the view.
            if (R.window) cfg.windowSize = R.window;
        }
        else if (R.twin15) {
            // A8 (row 15 once all is in) and A132 (row 15 of the fresh load) render the same text.
            cfg = Object.assign({}, mockConfig, { identicalAnswerRows: [rowOfQ(8) + 1, rowOfQ(132) + 1] });
        }
        else if (R.twin) {
            // A125 unplaceable at 92 rows: its question and the next one share a short text and carry no usable
            // key, so neither names an entry, and its own answer row's key is no question's (v12.24 places an
            // answer by that key); A31 (message 61) and A125 (message 249) render the same text.
            const tk = turnKeys.slice();
            tk[rowOfQ(125)] = 'not-a-uuid-125'; tk[rowOfQ(126)] = 'not-a-uuid-126'; tk[rowOfQ(125) + 1] = 'not-a-uuid-125a';
            cfg = Object.assign({}, mockConfig, { turnKeys: tk, duplicateRows: [rowOfQ(125), rowOfQ(126)],
                                                  identicalAnswerRows: [rowOfQ(31) + 1, rowOfQ(125) + 1] });
        }
        const o = await openPage(seed, cfg, payloadOverride);
        const res = { R, errors: o.errors, logs: o.logs };
        try {
            const rd = await ready(o.page, o.logs);
            if (!precondition('P1:' + R.id, rd.ok, 'index ready=' + o.logs.some((l) => /conversation index ready/.test(l)) + ' visibility=' + rd.vis)) return res;
            if (R.loadAll) {
                const held = await loadAllByHand(o.page);
                if (!precondition('P3:' + R.id, held === 0, 'the mock still holds ' + held + ' messages back after paging by hand')) return res;
                if (R.measureAll) {
                    await o.page.evaluate('window.__mockVirtualization.measureAll()');
                    await o.page.waitForTimeout(1500);
                }
            }
            if (R.via === 'search') {
                await o.page.evaluate("document.getElementById('acn-dot-search').click()");
                await o.page.waitForTimeout(500);
                await o.page.evaluate((q2) => {
                    const i = document.getElementById('acn-search-input');
                    i.value = q2; i.dispatchEvent(new Event('input', { bubbles: true }));
                }, R.query);
                await o.page.waitForTimeout(1200);
                res.items = await o.page.evaluate(() => [].map.call(document.querySelectorAll('#acn-search-list .acn-qi'),
                    (c) => (c.querySelector('.acn-qn') || {}).textContent || null));
                res.tailMounted = await o.page.evaluate((k) => document.querySelectorAll('#mock-feed [data-turn-key="' + k + '"]').length === 1,
                    keyOf(rowOfQ(TURNS) + 1));
                return res;
            }
            if (R.via === 'blindBookmarks') {
                await o.page.evaluate("document.getElementById('acn-dot-bookmarks').click()");
                await o.page.waitForTimeout(900);
                res.cards = await o.page.evaluate(() => [].map.call(document.querySelectorAll('#acn-panel-bookmarks .acn-bk'),
                    (x) => (x.querySelector('.acn-bk-type') || {}).textContent || null));
                res.blind = [];
                for (let i = 0; i < R.turns.length; i++) {
                    const t = R.turns[i], key = (R.wrongKey && t === 100) ? 'not-a-uuid-100a' : keyOf(rowOfQ(t) + 1);
                    // From A40's row on screen (WRONGKEY100), else from the bottom.
                    if (R.wrongKey) res.startShown = await bringIntoView(o.page, keyOf(rowOfQ(100) + 1), 'answer', rowOfQ(40) + 1);
                    else await toBottom(o.page);
                    const held = await o.page.evaluate('window.__mockVirtualization.heldBack()');
                    await o.page.evaluate(() => { window.__acn.toasts = []; document.getElementById('acn-zone').removeAttribute('data-acn-jump-resolved'); });
                    const clicked = await o.page.evaluate((idx) => {
                        const c = document.querySelectorAll('#acn-panel-bookmarks .acn-bk')[idx];
                        if (!c) return false;
                        c.click();
                        return true;
                    }, i);
                    if (!clicked) { res.blind.push({ turn: t, heldAtClick: held, settled: false, inView: false, toasts: 0, offTop: null, resolved: null, noCard: true }); continue; }
                    await o.page.waitForTimeout(400);
                    let last = null, still = 0;
                    for (let k = 0; k < 600 && still < 16; k++) {
                        const st = await o.page.evaluate(() => [document.getElementById('mock-scroll-container').scrollTop,
                            !!document.querySelector('[data-acn-jumping="true"]')]);
                        if (st[0] === last && !st[1]) still++; else { still = 0; last = st[0]; }
                        await o.page.waitForTimeout(50);
                    }
                    const m = await o.page.evaluate(MEASURE + '(' + JSON.stringify({ key, kind: 'answer' }) + ')');
                    await o.page.waitForTimeout(1500);
                    const m2 = await o.page.evaluate(MEASURE + '(' + JSON.stringify({ key, kind: 'answer' }) + ')');
                    const resolved = await o.page.evaluate("document.getElementById('acn-zone').getAttribute('data-acn-jump-resolved')");
                    res.blind.push({ turn: t, heldAtClick: held, settled: still >= 16, inView: m.inView && m2.inView, toasts: m2.toasts.length, offTop: m2.offTop, resolved });
                }
                return res;
            }
            if (R.via === 'legacyTwin') {
                res.heldAfter = await loadAllByHand(o.page);
                const tw = R.twin15 ? rowOfQ(8) + 1 : rowOfQ(31) + 1;
                res.twinShown = await bringIntoView(o.page, keyOf(tw), 'answer', tw);
                await o.page.waitForTimeout(2000);
                await o.page.evaluate("document.getElementById('acn-dot-bookmarks').click()");
                await o.page.waitForTimeout(900);
                res.cardsAll = await o.page.evaluate(() => [].map.call(document.querySelectorAll('#acn-panel-bookmarks .acn-bk'),
                    (x) => (x.querySelector('.acn-bk-type') || {}).textContent || null));
                return res;
            }
            if (R.via === 'flagPartial') {
                // Page in R.pages pages by hand.
                for (let k = 0; k < 60; k++) {
                    // Count first: a write at the top after the last page wanted would fetch one more.
                    const st = await o.page.evaluate((want) => {
                        const mv = window.__mockVirtualization, sc = document.getElementById('mock-scroll-container');
                        if (mv.pagesLoaded() >= want) return mv.pagesLoaded();
                        if (sc.scrollTop > 0) sc.scrollTop = 0;
                        return mv.pagesLoaded();
                    }, R.pages);
                    if (st >= R.pages) break;
                    await o.page.waitForTimeout(120);
                }
                // Away from the top, so the mock does not page again while the flag is made.
                await o.page.evaluate(() => { const sc = document.getElementById('mock-scroll-container'); sc.scrollTop = sc.scrollHeight; });
                await o.page.waitForTimeout(800);
                const held = await o.page.evaluate('window.__mockVirtualization.heldBack()');
                if (!precondition('P3:' + R.id, held > 0 && held <= row - 32, 'heldBack=' + held + ' (want a partial page with A' + R.turn +
                    '\'s row past 32 in its numbering)')) return res;
                // Bring A125 into view (rows are numbered within what is loaded: its row is row - held).
                for (let k = 0; k < 40; k++) {
                    const st = await o.page.evaluate((a) => {
                        const sc = document.getElementById('mock-scroll-container');
                        const keyed = document.querySelectorAll('#mock-feed [data-turn-key="' + a.key + '"]');
                        if (keyed.length === 1) {
                            const n = keyed[0].closest('[data-index]');
                            const off = n.getBoundingClientRect().top - sc.getBoundingClientRect().top;
                            if (off >= 60 && off <= 300) return 'ok:' + n.getAttribute('data-index');
                            sc.scrollTop = sc.scrollTop + off - 150;
                            return 'moved';
                        }
                        sc.scrollTop = sc.scrollHeight - sc.clientHeight - (a.fromEnd * 900);
                        return 'stepped';
                    }, { key, fromEnd: (ROWS - row) });
                    if (/^ok/.test(st)) { res.flagRow = st.slice(3); break; }
                    await o.page.waitForTimeout(250);
                }
                if (R.atTop && res.flagRow !== undefined) {
                    // The row at the scroller's top, so the mock mounts it and the rows below it, not the question above.
                    for (let k = 0; k < 3; k++) {
                        await o.page.evaluate((k2) => {
                            const sc = document.getElementById('mock-scroll-container');
                            const n = document.querySelector('#mock-feed [data-turn-key="' + k2 + '"]').closest('[data-index]');
                            sc.scrollTop = sc.scrollTop + (n.getBoundingClientRect().top - sc.getBoundingClientRect().top) + 5;
                        }, key);
                        await o.page.waitForTimeout(400);
                    }
                    const d0 = +res.flagRow;
                    const m = await o.page.evaluate((a) => {
                        const has = (i) => !!document.querySelector('#mock-feed [data-index="' + i + '"]');
                        return { q: has(a.q), a: has(a.a), next: has(a.next) };
                    }, { q: d0 - 1, a: d0, next: d0 + 1 });
                    if (!precondition('P5:' + R.id, !m.q && m.a && m.next, 'mounted: its question ' + m.q + ', the answer ' + m.a +
                        ', the next question ' + m.next + ' (want false, true, true)')) return res;
                }
                await o.page.waitForTimeout(1500);   // a scan places the mounted answer
                const readId = () => o.page.evaluate((k) => {
                    const keyed = document.querySelectorAll('#mock-feed [data-turn-key="' + k + '"]');
                    const rowEl = keyed.length === 1 ? keyed[0].closest('[data-index]') : null;
                    const hosts = rowEl ? rowEl.querySelectorAll('[data-acn-bookmarked]') : [];
                    return hosts.length === 1 ? hosts[0].getAttribute('data-acn-bookmarked') : 'hosts=' + hosts.length;
                }, key);
                res.identity = await readId();
                res.flagged = R.noClick ? 'not clicked' : await o.page.evaluate((k) => {
                    const keyed = document.querySelectorAll('#mock-feed [data-turn-key="' + k + '"]');
                    const rowEl = keyed.length === 1 ? keyed[0].closest('[data-index]') : null;
                    const icons = rowEl ? rowEl.querySelectorAll('.acn-bm-icon') : [];
                    if (icons.length !== 1) return 'icons=' + icons.length;
                    icons[0].click();
                    return 'clicked';
                }, key);
                await o.page.waitForTimeout(1000);
                const cards = async () => {
                    await o.page.evaluate("document.getElementById('acn-dot-bookmarks').click()");
                    await o.page.waitForTimeout(900);
                    const c = await o.page.evaluate(() => [].map.call(document.querySelectorAll('#acn-panel-bookmarks .acn-bk'),
                        (x) => (x.querySelector('.acn-bk-type') || {}).textContent || null));
                    await o.page.evaluate("document.getElementById('acn-dot-bookmarks').click()");
                    return c;
                };
                res.heldAtFlag = held;
                res.stored = await storedAnswers(o.page);
                res.cardsPartial = await cards();
                res.heldAfter = await loadAllByHand(o.page);
                if (R.twin) {
                    // The twin's row (A31, message 61, row 61 now) on screen, so a proof by row can run on it.
                    res.twinShown = await bringIntoView(o.page, keyOf(rowOfQ(31) + 1), 'answer', rowOfQ(31) + 1);
                    await o.page.waitForTimeout(2000);
                }
                res.cardsAll = await cards();
                return res;
            }
            if (R.via === 'sweep') {
                await o.page.evaluate("document.getElementById('acn-dot-nav').click()");
                await o.page.waitForTimeout(1000);
                res.sweep = [];
                for (const turn of R.turns) {
                    const prow = rowOfQ(turn), pkey = keyOf(prow);
                    await toBottom(o.page);
                    await o.page.evaluate(() => { window.__acn.toasts = []; });
                    await o.page.evaluate((t) => document.querySelectorAll('[data-acn-role="nav-item"]')[t - 1].click(), turn);
                    await o.page.waitForTimeout(400);
                    let last = null, still = 0, k = 0;
                    for (; k < 600 && still < 16; k++) {
                        const st = await o.page.evaluate(() => [document.getElementById('mock-scroll-container').scrollTop,
                            !!document.querySelector('[data-acn-jumping="true"]')]);
                        if (st[0] === last && !st[1]) still++; else { still = 0; last = st[0]; }
                        await o.page.waitForTimeout(50);
                    }
                    const m = await o.page.evaluate(MEASURE + '(' + JSON.stringify({ key: pkey, kind: 'question' }) + ')');
                    const resolved = await o.page.evaluate("document.getElementById('acn-zone').getAttribute('data-acn-jump-resolved')");
                    res.sweep.push({ turn, settled: still >= 16, inView: m.inView, offTop: m.offTop, toasts: m.toasts.length,
                                     resolvedOk: resolved === String(prow) });
                }
                return res;
            }
            if (R.via === 'flag') {
                const inV = await bringIntoView(o.page, key, kind, row);
                if (!precondition('P3:' + R.id, inV, 'A' + R.turn + '\'s answer could not be brought into view')) return res;
                if (R.atTop) {
                    // The row at the scroller's top, so the mock mounts it and the rows below it, not the question above.
                    for (let k = 0; k < 3; k++) {
                        await o.page.evaluate((k2) => {
                            const sc = document.getElementById('mock-scroll-container');
                            const n = document.querySelector('#mock-feed [data-turn-key="' + k2 + '"]').closest('[data-index]');
                            sc.scrollTop = sc.scrollTop + (n.getBoundingClientRect().top - sc.getBoundingClientRect().top) + 5;
                        }, key);
                        await o.page.waitForTimeout(400);
                    }
                    const m = await o.page.evaluate((a) => {
                        const has = (i) => !!document.querySelector('#mock-feed [data-index="' + i + '"]');
                        return { q: has(a.q), a: has(a.a), next: has(a.next) };
                    }, { q: rowOfQ(R.turn), a: row, next: rowOfQ(R.turn + 1) });
                    if (!precondition('P5:' + R.id, !m.q && m.a && m.next, 'mounted: its question ' + m.q + ', the answer ' + m.a +
                        ', the next question ' + m.next + ' (want false, true, true)')) return res;
                }
                await o.page.waitForTimeout(1500);   // a scan places the mounted answer
                res.identity = await o.page.evaluate((k) => {
                    const keyed = document.querySelectorAll('#mock-feed [data-turn-key="' + k + '"]');
                    const rowEl = keyed.length === 1 ? (keyed[0].closest('[data-index]') || keyed[0]) : null;
                    const hosts = rowEl ? rowEl.querySelectorAll('[data-acn-bookmarked]') : [];
                    return hosts.length === 1 ? hosts[0].getAttribute('data-acn-bookmarked') : 'hosts=' + hosts.length;
                }, key);
                res.flagged = await o.page.evaluate((k) => {
                    const keyed = document.querySelectorAll('#mock-feed [data-turn-key="' + k + '"]');
                    const rowEl = keyed.length === 1 ? (keyed[0].closest('[data-index]') || keyed[0]) : null;
                    const icons = rowEl ? rowEl.querySelectorAll('.acn-bm-icon') : [];
                    if (icons.length !== 1) return 'icons=' + icons.length;
                    icons[0].click();
                    return 'clicked';
                }, key);
                await o.page.waitForTimeout(1000);
                await o.page.evaluate("document.getElementById('acn-dot-bookmarks').click()");
                await o.page.waitForTimeout(1000);
                res.cards = await o.page.evaluate(() => [].map.call(document.querySelectorAll('#acn-panel-bookmarks .acn-bk'),
                    (c) => (c.querySelector('.acn-bk-type') || {}).textContent || null));
                res.stored = await storedAnswers(o.page);
                return res;
            }
            if (R.via === 'nav') {
                await o.page.evaluate("document.getElementById('acn-dot-nav').click()");
                let count = null;
                try {
                    await o.page.waitForFunction(`(function () { var s = document.querySelector('[data-acn-role="nav-stat"]');
                        return s && s.getAttribute('data-acn-count') === '${TURNS}'; }())`, null, { timeout: 20000 });
                    count = TURNS;
                } catch (e) {
                    count = await o.page.evaluate("(function(){var s=document.querySelector('[data-acn-role=\"nav-stat\"]');return s&&s.getAttribute('data-acn-count');})()");
                }
                const items = await o.page.evaluate('document.querySelectorAll(\'[data-acn-role="nav-item"]\').length');
                if (!precondition('P2:' + R.id, count === TURNS && items === TURNS, 'count=' + count + ' items=' + items)) return res;
            } else {
                await o.page.evaluate("document.getElementById('acn-dot-bookmarks').click()");
                await o.page.waitForTimeout(800);
                const cards = await o.page.evaluate(() => document.querySelectorAll('#acn-panel-bookmarks .acn-bk').length);
                if (!precondition('P2:' + R.id, cards === 1, 'cards=' + cards)) return res;
            }
            if (R.start === 'top') await toTop(o.page); else await toBottom(o.page);
            const pre = await o.page.evaluate(MEASURE + '(' + JSON.stringify({ key, kind }) + ')');
            const startOk = R.start === 'top' ? pre.scrollTop === 0 : pre.max - pre.scrollTop <= 50;
            const heldOk = R.held ? pre.heldBack > row : pre.heldBack === 0;
            if (!precondition('P3:' + R.id, startOk && heldOk, 'start=' + R.start + ' scrollTop=' + pre.scrollTop +
                ' heldBack=' + pre.heldBack + ' (want ' + (R.held ? '> ' + row : '0') + ')')) return res;
            await o.page.evaluate(() => { window.__acn.toasts = []; document.getElementById('acn-zone').removeAttribute('data-acn-jump-resolved'); });
            const logsBefore = o.logs.length;
            const t0 = Date.now();
            res.clicked = await o.page.evaluate((a) => {
                const el = a.via === 'nav' ? document.querySelectorAll('[data-acn-role="nav-item"]')[a.turn - 1]
                                           : document.querySelector('#acn-panel-bookmarks .acn-bk');
                if (el) el.click();
                return !!el;
            }, { via: R.via, turn: R.turn });
            await o.page.waitForTimeout(400);
            // Until the view has been still for 800 ms and no jump is busy (cap 30 s).
            let last = null, still = 0;
            for (let k = 0; k < 600 && still < 16; k++) {
                const st = await o.page.evaluate(() => [document.getElementById('mock-scroll-container').scrollTop,
                    !!document.querySelector('[data-acn-jumping="true"]')]);
                if (st[0] === last && !st[1]) still++; else { still = 0; last = st[0]; }
                await o.page.waitForTimeout(50);
            }
            res.settled = still >= 16;   // the view still for 800 ms with no jump busy, within the 30 s cap
            res.row = row;
            res.m = await o.page.evaluate(MEASURE + '(' + JSON.stringify({ key, kind }) + ')');
            res.m.ms = Date.now() - t0;
            await o.page.waitForTimeout(1500);
            res.m2 = await o.page.evaluate(MEASURE + '(' + JSON.stringify({ key, kind }) + ')');
            res.resolved = await o.page.evaluate("document.getElementById('acn-zone').getAttribute('data-acn-jump-resolved')");
            res.newLogs = o.logs.slice(logsBefore);
        } finally {
            await o.context.close();
        }
        return res;
    }

    const desc = (r) => r.m ? ('inView=' + r.m.inView + ' then ' + r.m2.inView + ' offTop=' + r.m.offTop + 'px then ' + r.m2.offTop +
        'px keyed=' + r.m.keyed + ' heldBack=' + r.m.heldBack + ' scrollTop=' + r.m.scrollTop + ' toasts=' +
        JSON.stringify(r.m2.toasts.map((t) => t.text.slice(0, 40))) + ' ' + r.m.ms + 'ms' +
        ((r.newLogs || []).filter((l) => /^\[ACN\] history: paged/.test(l)).map((l) => ' | ' + l).join(''))) : 'no measurement';
    // Landed: settled, in view (below the header) and staying, no toast, and on a fully loaded page the jump
    // resolved the target's own row (on a partial page a row number is not the message's: not compared).
    const landed = (r) => !!r.m && r.clicked && r.settled && r.m.mounted && r.m.inView && r.m2.mounted && r.m2.inView &&
        r.m2.toasts.length === 0 && (r.m2.heldBack !== 0 || r.resolved === String(r.row));

    function judge(r) {
        const id = r.R.id;
        if (id === 'DENSE') {
            if (!r.blind) return;
            const okOne = (x) => x.settled && x.inView && x.toasts === 0 && x.resolved === String(rowOfQ(x.turn) + 1);
            check('PJ23', '[guard] merged rows as dense as live (' + R_DENSE_BLIND.length + ' of 140 questions, ' + R_DENSE_BLIND.filter((b) => b < 100).length +
                ' above A100): the A100, A30 and A130 bookmarks from the bottom land their answers, no toast (A100 on a fresh load)',
                !!r.cards && r.cards.length === 3 && r.blind.length === 3 && r.blind[0].heldAtClick > 0 && r.blind.every(okOne),
                'cards=' + JSON.stringify(r.cards) + ' ' + r.blind.map((x) => 'A' + x.turn + (okOne(x) ? ' ok' : ' FAIL') + ' (held at click=' + x.heldAtClick +
                    ' resolved=' + x.resolved + ' inView=' + x.inView + ' offTop=' + x.offTop + ' toasts=' + x.toasts + (x.noCard ? ' no card' : '') + (x.settled ? '' : ' never settled') + ')').join(', '));
            return;
        }
        if (id === 'BLIND') {
            if (!r.blind) return;
            const okOne = (x) => x.settled && x.inView && x.toasts === 0 && x.resolved === String(rowOfQ(x.turn) + 1);
            check('PJ16', '[new] a second answer entry drawn in the same row (twice): the A19, A31, A40, A58 and A60 bookmarks from the bottom land their answers (A31 and A58 the merged rows), no toast',
                !!r.cards && r.cards.length === 5 && r.blind.length === 5 && r.blind[0].heldAtClick > 0 && r.blind.every(okOne),
                'cards=' + JSON.stringify(r.cards) + ' ' + r.blind.map((x) => 'A' + x.turn + (okOne(x) ? ' ok' : ' FAIL') + ' (held at click=' + x.heldAtClick +
                    ' resolved=' + x.resolved + ' inView=' + x.inView + ' offTop=' + x.offTop + ' toasts=' + x.toasts + (x.noCard ? ' no card' : '') + (x.settled ? '' : ' never settled') + ')').join(', '));
            return;
        }
        if (id === 'STAMP23') {
            if (!r.cardsPartial) return;
            check('PJ26', '[guard] a record stamped by v12.23 (rendered entries) at row 61 on a chat with merged rows is not read where the drawn rows happen to give the same number (92 of 280 loaded, A125 at row 61, the twin text): the card stays "A#?"',
                r.heldAtFlag === ROWS - 92 && !!r.flagRow && !/^hosts=/.test(r.identity || 'hosts=') &&
                    r.cardsPartial.length === 1 && r.cardsPartial[0] === 'A#?',
                'heldAtFlag=' + r.heldAtFlag + ' A125 on screen=' + !!r.flagRow + ' cards=' + JSON.stringify(r.cardsPartial) + ' identity at row 61=' + JSON.stringify(r.identity));
            return;
        }
        if (id === 'NOMARK') {
            if (!r.cardsAll) return;
            check('PJ27', '[new] a chat the page shows whole, with no history marker: a record stamped on the paged page is not read; A31 (its twin, merged) at row 61, the card stays "A#?"',
                r.heldAfter === 0 && r.twinShown === true && r.cardsAll.length === 1 && r.cardsAll[0] === 'A#?',
                'cards=' + JSON.stringify(r.cardsAll) + ' heldAfter=' + r.heldAfter + ' twin shown=' + r.twinShown);
            return;
        }
        if (id === 'BARE31') {
            if (!r.cards) return;
            const want = uuidFor(rowOfQ(31) + 1);
            const st = r.stored || [];
            check('PJ28', '[new] A31, a merged row between two attachment-only questions (Q31, Q32): its flag saves its uuid and makes "Answer to Q#31"',
                r.identity === want && r.flagged === 'clicked' && r.cards.length === 1 && r.cards[0] === 'Answer to Q#31' &&
                    st.length === 1 && st[0].msgUuid === want,
                'identity=' + (r.identity === want ? 'its uuid' : JSON.stringify(r.identity)) + ' flag=' + r.flagged + ' cards=' + JSON.stringify(r.cards) +
                    ' stored=' + (st.length === 1 ? (st[0].msgUuid === want ? 'its uuid' : JSON.stringify(st[0].msgUuid)) : st.length + ' records'));
            return;
        }
        if (id === 'BARETAIL') {
            if (!r.cardsPartial) return;
            const want = uuidFor(rowOfQ(139) + 1);
            check('PJ29', '[new] 92 of 280 rows loaded and only attachment-only questions (Q135-Q140) near A139, the pinned tail included: A139 is placed (its uuid) and its flag makes "Answer to Q#139"',
                r.heldAtFlag === ROWS - 92 && r.identity === want && r.flagged === 'clicked' && r.cardsPartial.length === 1 && r.cardsPartial[0] === 'Answer to Q#139',
                'heldAtFlag=' + r.heldAtFlag + ' identity=' + (r.identity === want ? 'its uuid' : JSON.stringify(r.identity)) + ' flag=' + r.flagged + ' cards=' + JSON.stringify(r.cardsPartial));
            return;
        }
        if (id === 'STALEBARE') {
            if (!r.cardsPartial) return;
            const wrong = uuidFor(rowOfQ(99) + 1);
            check('PJ30', '[new] 92 of 280 rows loaded, A125 at the window\'s top (Q125 not mounted) and the attachment-only Q126 below it showing Q100\'s key (Q100 has text): A125\'s flag is never placed as A99',
                r.flagged === 'clicked' && !!r.flagRow && r.identity !== wrong && r.cardsPartial.length === 1 && r.cardsPartial[0] !== 'Answer to Q#99',
                'identity=' + (r.identity === wrong ? 'A99\'s uuid' : JSON.stringify(r.identity)) + ' flag=' + r.flagged + ' cards=' + JSON.stringify(r.cardsPartial));
            return;
        }
        if (id === 'SEARCHTAIL') {
            if (!r.items) return;
            if (!precondition('P6:' + id, r.tailMounted === true, 'A140\'s row is not mounted at the bottom')) return;
            check('PJ31', '[new] one merged row, the snapshot ending in A140 still being written, the whole history loaded: Search for its text lists it once (GitHub Codex on PR #120: twice, the copy numbered A#141)',
                r.items.length === 1 && /^A#/.test(r.items[0] || ''),
                'results=' + JSON.stringify(r.items));
            return;
        }
        if (id === 'SEARCHFRESH') {
            if (!r.items) return;
            if (!precondition('P6:' + id, r.tailMounted === true, 'A140\'s row is not mounted at the bottom')) return;
            check('PJ32', '[new] the same, the snapshot holding only the start of A140 and its row too short to anchor: Search finds text the page shows since, once (GitHub Codex on PR #120: 6991d2b found nothing)',
                r.items.length === 1 && r.items[0] === 'A#140',
                'results=' + JSON.stringify(r.items));
            return;
        }
        if (id === 'LEGACY132') {
            if (!r.cardsAll) return;
            check('PJ25', '[new] a record from before v12.23 at row 15, below the load\'s first count (A132 then), is not proven once the rest is loaded and A8, its twin, sits at row 15: the card stays "A#?"',
                r.heldAfter === 0 && r.twinShown === true && r.cardsAll.length === 1 && r.cardsAll[0] === 'A#?',
                'cards=' + JSON.stringify(r.cardsAll) + ' heldAfter=' + r.heldAfter + ' twin shown=' + r.twinShown);
            return;
        }
        if (id === 'LEGACY125') {
            if (!r.cardsAll) return;
            check('PJ15', '[guard] a record from before v12.23 at row 61 is not proven by the twin now at row 61: the card stays "A#?"',
                r.heldAfter === 0 && r.twinShown === true && r.cardsAll.length === 1 && r.cardsAll[0] === 'A#?',
                'cards=' + JSON.stringify(r.cardsAll) + ' heldAfter=' + r.heldAfter + ' twin shown=' + r.twinShown);
            return;
        }
        if (id === 'TWIN125B') {
            if (!r.stored) return;
            const st = r.stored, want = ROWS - 92;
            check('PJ21', '[new] the same unplaceable A125 with two merged rows in the held-back part: its record stores the rows held back (' + want + '), counted as the page draws them, not the entries (' + (want + 2) + ')',
                r.heldAtFlag === want && r.flagged === 'clicked' && /@/.test(r.identity || '') && st.length === 1 &&
                    st[0].pendingShift === want && st[0].pendingShiftRows === true &&
                    r.heldAfter === 0 && r.twinShown === true && !!r.cardsAll && r.cardsAll.length === 1 && r.cardsAll[0] === 'A#?',
                'heldAtFlag=' + r.heldAtFlag + ' identity=' + JSON.stringify(r.identity) + ' flag=' + r.flagged + ' stored=' + JSON.stringify(st) +
                    ' cards once all is loaded=' + JSON.stringify(r.cardsAll));
            return;
        }
        if (id === 'TWIN125') {
            if (!r.cardsAll) return;
            check('PJ14', '[guard] an unbound record taken at 92 rows is not proven at 280 by the twin now at its row: the card stays "A#?"',
                r.heldAtFlag === ROWS - 92 && r.flagged === 'clicked' && /@/.test(r.identity || '') && r.heldAfter === 0 && r.twinShown === true &&
                r.cardsPartial.length === 1 && r.cardsAll.length === 1 && r.cardsAll[0] === 'A#?',
                'identity at the flag=' + JSON.stringify(r.identity) + ' cards partial=' + JSON.stringify(r.cardsPartial) +
                ' all=' + JSON.stringify(r.cardsAll) + ' heldAtFlag=' + r.heldAtFlag + ' heldAfter=' + r.heldAfter + ' twin shown=' + r.twinShown);
            return;
        }
        if (id === 'FLAG125P') {
            if (!r.cardsAll) return;
            const want = uuidFor(rowOfQ(125) + 1);
            // Two pages: 92 rows loaded, A125 (message 249) at row 249 - 188 = 61, past the load-time 32.
            check('PJ13', '[new] two pages loaded by hand: a flag on A125 (row ' + r.flagRow + ' of the partial numbering) binds at once to A125, and still names it once all is loaded',
                r.heldAtFlag === ROWS - 92 && +r.flagRow === rowOfQ(125) + 1 - r.heldAtFlag && +r.flagRow >= 32 &&
                r.identity === want && r.flagged === 'clicked' && r.cardsPartial.length === 1 && r.cardsPartial[0] === 'Answer to Q#125' &&
                r.heldAfter === 0 && r.cardsAll.length === 1 && r.cardsAll[0] === 'Answer to Q#125',
                'identity=' + (r.identity === want ? 'its uuid' : JSON.stringify(r.identity)) + ' flag=' + r.flagged +
                ' cards partial=' + JSON.stringify(r.cardsPartial) + ' all=' + JSON.stringify(r.cardsAll) +
                ' heldAtFlag=' + r.heldAtFlag + ' heldAfter=' + r.heldAfter);
            return;
        }
        if (id === 'SWEEP' || id === 'SWEEPM') {
            if (!r.sweep) return;
            const ok1 = (x) => x.settled && x.inView && x.toasts === 0 && x.resolvedOk;
            const bad = r.sweep.filter((x) => !ok1(x));
            check('PJ11', '[new] the whole history loaded' + (id === 'SWEEPM' ? ' and every row measured' : '') +
                ': Navigate from the bottom to Q10, Q29, Q50, Q100, Q120 lands each, no toast',
                bad.length === 0, r.sweep.map((x) => 'Q' + x.turn + (ok1(x) ? ' ok' : ' FAIL') +
                    ' (inView=' + x.inView + ' offTop=' + x.offTop + ' toasts=' + x.toasts + (x.settled ? '' : ' never settled') +
                    (x.resolvedOk ? '' : ' resolved another row') + ')').join(', '));
            return;
        }
        if (id === 'WRONGKEY40') {
            if (!r.cards) return;
            check('PJ18', '[guard] an answer row showing a far answer\'s December key (A40\'s row, Q100\'s key) is never placed as A100: its flag never saves A100\'s uuid or makes "Answer to Q#100"',
                r.flagged === 'clicked' && r.identity !== uuidFor(rowOfQ(100) + 1) && r.cards.length === 1 && r.cards[0] !== 'Answer to Q#100',
                'identity=' + (r.identity === uuidFor(rowOfQ(100) + 1) ? 'A100\'s uuid' : JSON.stringify(r.identity)) + ' flag=' + r.flagged + ' cards=' + JSON.stringify(r.cards));
            return;
        }
        if (id === 'WRONGKEY40T') {
            if (!r.cards) return;
            check('PJ20', '[guard] the same wrong key with merged rows and A40\'s row at the window\'s top (Q40 not mounted, Q41 below it): never placed as A100',
                r.flagged === 'clicked' && r.identity !== uuidFor(rowOfQ(100) + 1) && r.cards.length === 1 && r.cards[0] !== 'Answer to Q#100',
                'identity=' + (r.identity === uuidFor(rowOfQ(100) + 1) ? 'A100\'s uuid' : JSON.stringify(r.identity)) + ' flag=' + r.flagged + ' cards=' + JSON.stringify(r.cards));
            return;
        }
        if (id === 'WRONGKEY40K') {
            if (!r.cards) return;
            check('PJ22', '[guard] PJ20 with Q41 keyless (named by its text only): never placed as A100',
                r.flagged === 'clicked' && r.identity !== uuidFor(rowOfQ(100) + 1) && r.cards.length === 1 && r.cards[0] !== 'Answer to Q#100',
                'identity=' + (r.identity === uuidFor(rowOfQ(100) + 1) ? 'A100\'s uuid' : JSON.stringify(r.identity)) + ' flag=' + r.flagged + ' cards=' + JSON.stringify(r.cards));
            return;
        }
        if (id === 'WRONGKEY100') {
            if (!r.blind) return;
            if (!precondition('P4:' + id, r.startShown === true, 'A40\'s row could not be brought on screen before the click')) return;
            const x = r.blind[0], want = String(rowOfQ(100) + 1);
            check('PJ19', '[guard] the same rows, the history loaded by hand and A40\'s row on screen: the A100 bookmark lands A100\'s own row (row ' + want + '), no toast, not A40\'s row that shows Q100\'s key',
                !!r.cards && r.cards.length === 1 && !!x && x.settled && x.inView && x.toasts === 0 && x.resolved === want,
                'cards=' + JSON.stringify(r.cards) + (x ? ' resolved=' + x.resolved + ' inView=' + x.inView +
                    ' offTop=' + x.offTop + ' toasts=' + x.toasts + (x.settled ? '' : ' never settled') : ' no run'));
            return;
        }
        if (id === 'FLAG31B') {
            if (!r.cards) return;
            const want31 = uuidFor(rowOfQ(31) + 1);
            check('PJ24', '[new] with two merged rows and the whole history loaded, Navi\'s row model matches the page: "[ACN] history: all 280 rows loaded; the rows line up with the index again" (each entry drawn in the previous answer\'s row counted as no row)',
                (r.logs || []).some((l) => /all 280 rows loaded; the rows line up with the index again/.test(l)),
                ((r.logs || []).filter((l) => /^\[ACN\] history:|renderable-entry predicate/.test(l)).join(' | ') || 'no history lines').slice(0, 300));
            const st = r.stored || [];
            check('PJ17', '[new] a question with a second answer entry drawn in the same row: its answer A31, mounted, is placed (its uuid) and its flag saves A31\'s uuid and makes "Answer to Q#31", not "A#?"',
                r.identity === want31 && r.flagged === 'clicked' && r.cards.length === 1 && r.cards[0] === 'Answer to Q#31' &&
                    st.length === 1 && st[0].msgUuid === want31,
                'identity=' + (r.identity === want31 ? 'its uuid' : JSON.stringify(r.identity)) + ' flag=' + r.flagged + ' cards=' + JSON.stringify(r.cards) +
                    ' stored=' + (st.length === 1 ? (st[0].msgUuid === want31 ? 'its uuid' : JSON.stringify(st[0].msgUuid)) : st.length + ' records'));
            return;
        }
        if (id === 'FLAG70') {
            if (!r.cards) return;
            const want = uuidFor(rowOfQ(70) + 1);
            check('PJ7', '[new] the whole history loaded by hand: A70\'s mounted answer is placed (its uuid, not <hash>@<row>), and its flag makes "Answer to Q#70"',
                r.identity === want && r.flagged === 'clicked' && r.cards.length === 1 && r.cards[0] === 'Answer to Q#70',
                'identity=' + (r.identity === want ? 'its uuid' : JSON.stringify(r.identity)) + ' flag=' + r.flagged + ' cards=' + JSON.stringify(r.cards));
            return;
        }
        if (!r.m) return;
        const det = desc(r);
        if (id === 'NAV1') {
            check('PJ1', '[new] Navigate to Q1 from the bottom of a fresh load (32 of 280 rows loaded): Q1 in view and staying, no toast',
                landed(r), det);
            const paged = r.newLogs.filter((l) => /^\[ACN\] history: paged in /.test(l));
            check('PJ8', '[new] the same jump logs one "[ACN] history: paged in ... end=loaded" line',
                paged.length === 1 && / end=loaded$/.test(paged[0]), JSON.stringify(paged));
        } else if (id === 'NAV70') {
            check('PJ2', '[new] Navigate to Q70 from the bottom of a fresh load: Q70 in view and staying, no toast', landed(r), det);
        } else if (id === 'NAV140T') {
            check('PJ3', '[guard] the whole history loaded, from the top: Navigate to Q140 lands it, no toast', landed(r), det);
        } else if (id === 'NAV70L') {
            check('PJ4', '[new] the whole history loaded and scrolled through by hand, from the bottom: Navigate to Q70 lands it, no toast', landed(r), det);
        } else if (id === 'BMQ1') {
            check('PJ5', '[new] the Q#1 bookmark card from the bottom of a fresh load lands Q1, no toast', landed(r), det);
        } else if (id === 'STALL1') {
            const toasted = r.m2.toasts.some((t) => /not currently rendered/.test(t.text));
            check('PJ9', '[new] older pages never arrive: Navigate to Q1 from the bottom shows the toast and resolves nothing (not row 0 of the loaded part)',
                r.clicked && r.settled && toasted && r.resolved === null && !r.m2.inView && r.m2.max - r.m2.scrollTop <= 50,
                'resolved=' + JSON.stringify(r.resolved) + ' view ' + (r.m2.max - r.m2.scrollTop) + ' px above the bottom (started at it) ' + det);
        } else if (id === 'NOMARK1') {
            // Without the marker nothing pages first; the loop's own move to the top may load pages. Either Q1
            // is really landed, or the jump fails visibly: never row 0 of a partial page called Q1.
            const toasted = r.m2.toasts.some((t) => /not currently rendered/.test(t.text));
            check('PJ10', '[new] the marker gone (markup drift): Navigate to Q1 from the bottom lands Q1, or fails visibly; it never calls row 0 of the loaded part Q1',
                r.clicked && r.settled && (landed(r) || (toasted && r.resolved === null)), 'resolved=' + JSON.stringify(r.resolved) + ' ' + det);
        } else if (id === 'BMA70') {
            check('PJ6', '[new] the A70 answer bookmark from the bottom of a fresh load lands its answer, no toast', landed(r), det);
            check('PJ12', '[new] the same landing: the tall answer\'s top lands just below the 45 px header (43 to 69 px), not under it',
                !!r.m2 && r.m2.mounted && r.m2.offTop !== null && r.m2.offTop >= 43 && r.m2.offTop <= 69, 'offTop=' + (r.m2 ? r.m2.offTop : null) + 'px');
        }
    }

    const runs = RUNS.filter((R) => !opts.only || R.checks.some((c) => opts.only.indexOf(c) !== -1));
    console.log('check-claude-paged-jump — engine=' + engine + ', script=' + path.basename(scriptPath) + ', -j ' + opts.jobs);
    let next = 0;
    const results = [];
    async function worker() {
        while (next < runs.length) {
            const R = runs[next++];
            try { results.push(await run(R)); }
            catch (e) { invalid++; lines.push({ id: R.checks[0], text: '  INVALID  ' + R.id + ' threw — ' + (e && e.stack || e) }); }
        }
    }
    await Promise.all(Array.from({ length: Math.min(opts.jobs, runs.length) }, worker));
    results.sort((a, b) => RUNS.indexOf(a.R) - RUNS.indexOf(b.R)).forEach((r) => {
        // PAGED_LOGS=1: the run's own [ACN] lines (debugging a check, not part of any verdict).
        if (process.env.PAGED_LOGS) (r.logs || []).filter((l) => /^\[ACN/.test(l)).forEach((l) => lines.push({ id: 'PJ0', text: '    ' + r.R.id + ': ' + l }));
        judge(r);
        r.errors.forEach((e) => pageErrors.push(r.R.id + ': ' + e));
    });
    check('E', 'no page errors in any run', pageErrors.length === 0, pageErrors.slice(0, 2).join(' / '));
    await browser.close();
    const order = (l) => { const m = /^(PJ|P|E)(\d*)/.exec(l.id); return m ? ({ P: 0, PJ: 100, E: 1000 }[m[1]] + (+m[2] || 0)) : 500; };
    lines.sort((a, b) => order(a) - order(b)).forEach((l) => console.log(l.text));
    if (invalid) console.log('\n' + invalid + ' run(s) INVALID: their checks did not run');
    const secs = ((Date.now() - t00) / 1000).toFixed(1);
    const nChecks = runs.reduce((n, R) => n + R.checks.length, 0) + 1;
    console.log(failures || invalid ? '\n' + failures + ' check(s) FAILED (' + engine + ', ' + nChecks + ' checks, ' + secs + ' s)'
                                    : '\nall checks passed (' + engine + ', ' + nChecks + ' checks, ' + secs + ' s)');
    return failures || invalid ? 1 : 0;
}

module.exports = { runEngine };

if (require.main === module) (async () => {
    const argv = process.argv;
    const arg = (n) => (argv.indexOf(n) !== -1 ? argv[argv.indexOf(n) + 1] : null);
    const b = arg('--browser') || 'chromium';
    const engines = b === 'all' ? ['chromium', 'firefox', 'webkit'] : b.split(',');
    const ALL = ['PJ1', 'PJ2', 'PJ3', 'PJ4', 'PJ5', 'PJ6', 'PJ7', 'PJ8', 'PJ9', 'PJ10', 'PJ11', 'PJ12', 'PJ13', 'PJ14', 'PJ15', 'PJ16', 'PJ17', 'PJ18', 'PJ19', 'PJ20', 'PJ21', 'PJ22', 'PJ23', 'PJ24', 'PJ25', 'PJ26', 'PJ27', 'PJ28', 'PJ29', 'PJ30', 'PJ31', 'PJ32'];
    const only = arg('--only') ? arg('--only').split(',') : null;
    if (engines.some((e) => ['chromium', 'firefox', 'webkit'].indexOf(e) === -1)) {
        console.log('INVALID: --browser takes chromium, firefox, webkit or all; got ' + b);
        process.exit(1);
    }
    if (only && (!only.length || only.some((id) => ALL.indexOf(id) === -1))) {
        console.log('INVALID: --only takes check ids from ' + ALL.join(',') + '; got ' + arg('--only'));
        process.exit(1);
    }
    const jobs = arg('-j') !== null ? parseInt(arg('-j'), 10) : 2;
    if (!(jobs >= 1)) { console.log('INVALID: -j takes a positive integer'); process.exit(1); }
    const opts = { quiet: argv.includes('--quiet'), only, jobs };
    let code = 0;
    for (const e of engines) code = Math.max(code, await runEngine(e, opts));
    process.exit(code);
})().catch((e) => { console.error(e); process.exit(2); });
