# Architecture

## Directory Structure

```
├── ai-conversation-navigator.user.js   # Main userscript (single deployable file)
├── package.json                        # Node metadata + test scripts
├── agent_docs/                         # AI assistant documentation (progressive disclosure)
├── modules/                            # Modular feature groups (reference/future integration)
│   ├── groupA-hover-zone.js            # Hover zone hitzone geometry
│   ├── groupB-context-tracking.js      # SSE interception, token counting
│   ├── groupC-settings.js              # Settings panel, language selection
│   ├── groupD-bookmarks-search.js      # Bookmarks, search, filtering
│   ├── groupE1-summary.js              # Summary panel, conversation analysis
│   └── groupE2-tools-gallery.js        # Tools, image gallery, exports, commands
├── tests/
│   ├── test-all-platforms.js           # Playwright test suite
│   ├── run-tests.sh                    # Convenience shell wrapper
│   └── mock-pages/                     # 15 mock HTML files matching real platform DOMs
├── probes/                             # Standalone probes; CI runs them (see probes/README.md)
├── reviews/                            # Review-pipeline records, one per reviewed change
├── docs/                               # Feature specs, design docs, agent plans
├── assets/                             # Demo GIFs for README
├── .github/workflows/                  # CI: cross-platform tests, Claude Code integration
├── CHANGELOG.md                        # Detailed version history
├── DECISIONS.md                        # Architectural decision log
├── TESTING.md                          # Comprehensive testing guide
├── TROUBLESHOOTING.md                  # Platform-specific diagnostics
├── DOM-REFERENCE.md                    # Real DOM structures for all 14 platforms
└── ROADMAP.md                          # Future directions
```

## Userscript Structure

The main file is organized into logical phases within a single IIFE:

Line numbers are v12.9's and drift with every release. Search the `// ====` section banners instead; they
move less.

1. **Initialization (~1–265):** duplicate guard, version, i18n strings, settings storage
2. **Platform registry and detection (~265–1130):** `var PLATFORMS` (12 entries; the 14 test targets include Claude Code, which runs as the `claude` entry, and Codex, which runs as `chatgpt`. Each entry: hostname matching, selectors, theme colors, message extraction), detection, the DOM/toast helpers, chat-boundary detection
3. **Conversation Index (~1131–4060):** `ci*` functions. The API index and the v12.9 transport ladder (~1131–2440), the virtualizer bridge and row map (~2444–3050), and the jump settle loop (~3050–4060) — see below
4. **Detection, observer, init, SSE, usage (~4062–5616):** question detection, the message observer, initialization, the SSE interceptor (~5111), turn counters, the Plan usage panel (~5356)
5. **Orbital UI (~5617–12340):** CSS injection, the render engine, panels (Navigate ~6289, Search ~6922, Bookmarks ~7378, Summary ~8605, Tools ~10416), the zone builder, main injection (~12296)
6. **Legacy ghost-notch and late handlers (~12341–end):** app-builder platforms, slash commands, panel resize, keyboard

## Conversation Index (v12.0)

**Read this before touching anything that enumerates messages.**

Claude virtualizes its message list with recycling — only ~3–5 user turns are mounted at any moment, so `document.querySelectorAll()` sees roughly 3% of a long conversation. `_questions` on `claude.ai/chat/<uuid>` is therefore populated from Claude's own conversation JSON, not from the DOM. See DEC-021 (the index) and DEC-022 (Layer 4: State Breaks).

**ChatGPT and Perplexity window too, and since v12.10 have index adapters of their own (DEC-046).** The index is a seam: `IX_ADAPTERS` holds one entry per platform with `getConversationId()`, `fetchIndex(cid, done)` and `locate(entry)`, and since v12.15 the bookmark and landing hooks: `bookmarkUrl(cid)` (the conversation's one store key), `pathId(pathname)`, `bookmarkables()` (the mounted questions and answers a flag goes on), `keyOf(el, type)` (the message's own id as the node shows it now: ChatGPT's `data-turn-key` and answer message id, Perplexity's `backend_uuid` and `backend_uuid:answer`; null when it has none yet) and `extent(el)` (an entry's whole box, for "near the view"). Not every hook is optional [code, v12.16]: the generic pipeline's entries (ChatGPT, Perplexity) must carry `id`, `origins`, `getConversationId`, `fetchIndex`, `locate`, `mounted`, and since v12.15 `bookmarkUrl`, `pathId`, `bookmarkables` and `keyOf`, all called without a guard (`ixAdapter()` reads `a.origins` directly). Only `extent` and `releaseScroll` are optional and guarded (`a.extent ?`, `if (a.releaseScroll)`); Perplexity has both, ChatGPT neither. **Since v12.19 the seam has four adapters** (DEC-063): Gemini's entry runs through the generic pipeline too, with every required hook, no `extent` or `releaseScroll`, and three optional hooks of its own, each guarded where it is read: `selfCheck()` (null, or `{ reason, permanent }` when the page contradicts the ready index; ixScan asks it first in its ready branch, on every scan, and drops the index on a mismatch), `scroller()` (the scroll container its jumps land in, `gmScroller`) and `pageUntil(opts, done)` (pages older history into the DOM, `gmPageUntil`; an adapter with one is handed to `gmIxJump` by ixJump's first statement, before any container lookup, so ChatGPT's and Perplexity's paths are unchanged). Claude's entry is `native: true` and carries only `id`, `origins`, `getConversationId`, `fetchIndex` and `locate`; `ixAdapter()` returns null for it. The far landing (`orbLandFarIn`) hands `ixLandOn` Claude's entry, or `{}` on Gemini, with its own check, so on that path `ixLandOn` reads only the guarded `releaseScroll`. Claude's entry wraps the v12.0 index below without changing it; ChatGPT's, Perplexity's and (since v12.19) Gemini's run through the generic pipeline (`ixScan` in `scanConversation`, `ixLoad`, `ixJump`, `ixRenderBanner`). `ixAdapter()` is their exact-origin guard. ChatGPT's and Perplexity's requests go through `ciLadderGet`, the ladder's one-request form (same transports, order, fallback rule and winner); Gemini's does not: `gmIxFetch` calls `ciApiGet` directly with the one transport `gmIxTransport()` names (`'fetch'`, DEC-063). Adding a platform: ROADMAP item 13.

**Since v12.15, an index-backed jump lands and checks (DEC-052).** `ixJump` steps toward the target, then lands through `ixLandOn(a, getEl, opts, done)` (on ChatGPT and Perplexity; since v12.19 Gemini's jumps leave ixJump at its first statement for `gmIxJump`, which lands through `gmLandFarEl` or `gmLandInEl`, below): instant `scrollTop` writes, each after releasing the site's pin, re-locating the target by identity after a 350 ms settle, until it is within 8 px of its intended position or 4 writes are spent. At the cap it logs `[ACN] jump: alignment cap reached …`, and a target still outside the scroller's content box is `'cap-out'`: a toast, not a resolution. Never end a jump with an unchecked smooth `scrollIntoView` on these sites: live, the glide was cut short 8 of 8 times. Perplexity compares a mounted question bubble with its `query_str` through `ixPplxTextKey` (on `ixPplxBubbleText`, the bubble without its buttons and our flag): full length, without the markdown the bubble renders and without whitespace; every other character counts, so an edit still reads as a different question. `_normalizeCompareFull` cannot do this, since `_mdFlatten` deletes every bracket and parenthesis.

**Since v12.16, a far mounted target on Claude lands the same way (DEC-055).** Claude keeps its latest rows mounted at
every scroll position, so a jump to the latest question from the top finds it mounted about 200,000 px away.
`ciLandFar(el, getEl, landed)` sends such a target (outside the view extended by one viewport each way) through
`ixLandOn` with its own check, re-locating it with the resolver of the route that found it (Navigate: by path index;
a bookmark: by uuid; Search's answer: by row identity). Every call on Claude bumps `_ixJumpToken` and `_ciJumpToken`
first. Near targets return false and glide as before. Callers: `orbScrollToQuestion`'s fast path and
`orbScrollToMessage(el, getEl)`.

**Gemini pages its history in, and keeps it (v12.16, DEC-057).** Ten turns at load, ten more each time the view
reaches the top, nothing ever removed: the DOM scan's list is complete once the history is. `gmHistObserve` (called
by the scan on Gemini) decides whether the chat's start is loaded, from the turn containers' count and the first
one's id (a first page under 10, a load above the first turn under 10, or 8 s at the top with nothing loading); until
then Navigate shows a note, `data-acn-history="partial"`. A far loaded question lands through `ixLandOn`
(`gmLandFar`, the core `orbLandFarIn` shared with Claude's `ciLandFar`): off-screen turns are
`content-visibility: auto`, so a glide renders and grows every turn it passes.

**Two Gemini pages are live (v12.25, DEC-077).** `gmTurnEls`, `gmTurnId`, `gmTurnById`, `gmTurnOf`, `gmQuestionIn`,
`gmAnswerIn` and `gmScrollerEl` are the one place that knows both; never name a Gemini container elsewhere. On the rebuilt
page the id is on the answer, so a question with no answer has none: `gmIxAlign` places it beside the index, and everything
that compares the page with the index goes through it. `gmHistCounts()` is false there: a short page proves nothing.

**Since v12.19, Gemini's `/app/<id>` chats have an index of their own (DEC-063).** The whole chat comes from Gemini's
own history read, `hNvQHb` (`gmIxFetch`): POSTed through `fetch` with a form body and the page token read from inline
script text (`gmIxReadAt`), page size 100 following the cursor, parsed by `gmIxParse` (`)]}'`, line frames, the
`wrb.fr` payload, newest first, reversed). Ids are the 16-hex turn ids (`q.ixId`; `q.element` is null outside the loaded
window). A refresh reads the newest page (10) and merges it by id (`gmIxMerge`). The self-check (`gmIxSelfCheck`)
compares the page's turns with the index on every scan, by id, order and question text. Jumps to a turn not loaded
page the DOM (`gmPageUntil`, counted by turns arriving above the old first one), then land checked: `gmLandFarEl`
when far, `gmLandInEl` (`orbLandIn` on the scroller: the same instant, re-measured writes without the distance test)
when a page brought the target in near the view (review round 1); a target mounted already keeps v12.18's path,
`gmLandFar` or the near glide (the agent's amendments M1, M2, approved by the owner on 2026-11-07). The pager's wait
counts visible time only: `spent` sums the intervals between two visible polls, and a hidden poll sets `last` to −1,
so a background tab's suspended timers never end a wait (GitHub Codex on PR #94, `c98b2d5`; gate F12). `gmIxJump`
takes the start as loaded once the chat's first TURN is in the DOM, `_ix.answers[0].at` (every turn has an answer record,
an image-only turn 1 included), falling back to `_ix.entries[0].id` (`597ebfe`). An answer whose turn has no question
(a prompt that is only an image: q −1, no Navigate row) pages in by its own turn: `_bmIxJump` hands `ixJump` the
turn-only target `_bmIxTurnTarget` builds (`{ ixId: rec.at, ixPosition, text: '', gmTurnOnly: true }`), which
`gmIxJump` finds by `gmTurnById`, and then lands the answer, marking no question resolved; only an adapter with
`pageUntil` takes that path, so ChatGPT's and Perplexity's are unchanged (`c98b2d5`; gate I12m, on a mock model of
that DOM). Where the index is `none` or `degraded` (`gmIxState`), DEC-057's tracker and note stay, and Navigate
offers "Load full history" (`gmLoad*`, `gmPageToStart`, `gmViewAnchor`). The readers that switch on it: `gmIxReady`,
`gmListPartial`, `gmListNote`, `_bmIxAdapter` (bookmarks take the `_bmIx*` path only while ready). The gallery stays
on its DOM path.

**Since v12.17, every feature reads the whole conversation (DEC-059).** The ChatGPT and Perplexity indexes keep each
answer's text and place: `_ix.answers` (`{ key, q, at, text, pos, ids }`, in order), `_ix.answerIdOf` (any shown
node's id → its answer's key: a ChatGPT turn can render its first text node as a turn of its own), and `_ix.images`
(identities and names, never URLs). `ixConversation()` merges questions and answers on one `pos` scale; Search,
Export (`_exportFromIx`) and Summary (`_sumBuildTimeline`, `generateFullSummary`) read it, and a summary is stamped by
`sumIndexStamp()` (Claude's or the adapters' index). An answer from Search, Summary or the gallery jumps by its key
through `_bmIxJump`. The gallery is `orbIndexedImages()` on the three index sites (a page-loaded thumbnail or a named
placeholder; never a new request) and the DOM path on Gemini. Gemini's turns are addressed by their 16-hex id
(`gmTurnOf`, `gmTurnById`, `gmQuestionIn`, `gmAnswerIn`); bookmarks there are the `_bmGm*` functions (since v12.19
only while the index is not ready: `_bmIxAdapter` sends them down the `_bmIx*` path while it is), and a far answer
lands through `gmLandFarEl`. `gmHistNote()` is the shared "older history not loaded" note. On Claude a
settle-loop result lands through `ciLandSettled` (`orbLandIn`, `orbLandFarIn` without its distance test). On ChatGPT,
`ixJump` waits for history pages (`pagesAtTop`, `IX_PAGE_WAIT_MS` 2,500, `IX_PAGE_SIZE_MIN` 5, `IX_PAGE_IDLE_MAX`
3, `_ixStartLoaded` keyed `cid|x<indexGen>`): a wait counts as a page when an older turn mounts or the view
re-anchors off the top. A platform's chrome inside a message (Perplexity's "Finished") is `platform.textExclude`,
honoured by `_cleanText` and `extractMarkdownContent`. The adapters' index refetches itself when it falls behind the
page (`IX_ANSWER_GROWTH` 2,000 characters, the latest answer's settle watch `_ix.watchLast` with `IX_SETTLE_MS` 3,000,
and on ChatGPT more `blob:` images on a turn than indexed). Summary's items carry a `jumpRef` (kinds `ixq`, `ixa`,
`gm`) that `_sumJumpRef` resolves at click time; its code and file inventory for an indexed answer is the union of
its markdown and its mounted units (`domEls`), matched by `codeKey`. `_bmIxCanon` maps a ChatGPT bookmark key to
its answer's key through `_ix.answerIdOf`; since v12.18 `_bmIxCanonicalize` rewrites such records in the store to
that key once per index build, and `_bmSyncFlags(key, on)` updates every mounted flag with the key on a click
(DEC-061). On Gemini, `_bmGmFinal` (a positively complete history) gates final
labels and proof binding (`_bmGmProveLegacy`).

**Claude is not the only virtualized platform — Emergent recycles too** (Virtuoso), and it is **not** handled the same way. Emergent has only *passive accumulation*: `scanConversation` keeps messages the user has already scrolled past, so on a long session the Navigate list is the mounted window plus whatever they happened to scroll. `DOM-REFERENCE.md` claimed a panel-open sweep for five months; that code never existed (ROADMAP backlog item 7). **Beware the `virtualScroll` platform flag: it selects that accumulation behaviour, not the platform property, so `claude` — the most virtualized platform here — is `virtualScroll: false`.** The `DOM-REFERENCE.md` table is the record of which platforms virtualize.

**The remaining twelve are "not observed", not "verified absent", and that is a fact with a date on it.** Virtualization is the standard fix for a slow chat page; Claude's own answer flipped between February and July 2026 with no announcement, no error, and a green test suite. Treat "platform X is not virtualized" as *unverified* rather than *verified false* — per-platform status and the two-command check are in `DOM-REFERENCE.md` → "Virtualization status".

If one of the other 12 flips, do **not** start from selectors. The order of operations is in `ROADMAP.md` → "Porting the Layer 4 response to another platform". Note what that section says about scope: the index loader, the jump bridge and the bookmark identity paths are all gated behind `ciIsClaudeChat()` (37 occurrences in the file), so resolve-on-arrival and identity-keyed bookmarks are **proven designs to extract and parameterize, not machinery to call**. What transfers is the reasoning about which failure modes to refuse rather than guess at. The reasoning behind the whole architecture — why a repair was impossible and why it took two releases — is in `TROUBLESHOOTING.md` → "Why v12.0 and v12.1 Exist".

**The single most transferable rule: a held element reference is not an identity.** Neither form of recycling throws: with same-node repurposing the browser reuses that node for another message and the code scrolls confidently to the **wrong content**; with detach-and-remount the node is destroyed and the stored reference is disconnected, so the action is a silent **no-op**. Which form Claude uses has never been measured live — this repo asserts both (the icon guard vs the mock), so **defend against both**. Checking only that a stored element still shows the right text misses the second.

| Function | Role |
|---|---|
| `ciIsClaudeChat()` | Guard — true only when the page origin is exactly `https://claude.ai` and the path is `/chat/<uuid>` (or `/project/<uuid>/chat/<uuid>`). The origin check is v12.9's. Claude itself serves every chat at `/chat/<uuid>`, in a project or not; the project form renders no conversation [measured, Chrome, 2026-10-24] |
| `ciLoadIndex(force, done)` | Resolves org, fetches, builds. Idempotent; `_ciInFlightCid` + `_ciInFlightGen` block concurrency. Runs the **transport ladder** (v12.9, DEC-045) |
| `ciApiGet(transport, path, cb)` | ONE request over ONE transport (`'gmxhr'` or `'fetch'`), normalised to `{ok, kind, status, json, errorType, transport, error}`; never throws, calls back exactly once |
| `ciWalkOrgs(transport, cid, cb)` | v12.8's org walk (cheap candidates → org list), run on one transport; reports a per-response `trace` the ladder decides from |
| `ciTransportOrder()` | `[first, second]` — this session's last winner, else `GM_info.scriptHandler` (Userscripts → fetch first). **Orders only**: the rule for trying the second transport is the same in either order |
| `ciResolveActivePath(data)` | Walks `current_leaf_message_uuid` → root, excluding abandoned branches |
| `ciExtractText(msg)` | `content[]` text blocks → attachment `extracted_content` → file names |
| `ciIsReady()` | **Check this before reading the index.** False on other platforms and while degraded |
| `ciUuidForText(text, el)` | A mounted row's message uuid (question bookmarks; Search). Since v12.15 the row's own id first (`ciRowIdPathChecked`); normalized text → uuid only for a row without a usable id |
| `ciRowTurnKey(row)` / `ciRowSender(row)` | v12.15 (DEC-054): the row's one uuid on a descendant `[data-turn-key]` (null, with one console line per conversation, when there is none, several or not a uuid), and its sender from `data-perf-row` |
| `ciRowIdPath(row)` / `ciRowIdPathChecked(row, di)` | The path index the row's id names: -1 when not on the fetched path (the page is ahead of the index), null when unusable. The checked form cross-checks the row's position where it is trusted: -2 on a disagreement, -3 for a question edited under the key it kept (`_ciKeyTextEdited`); both give the row no identity |
| `ciAnswerNodeInRow(row)` / `ciAnswerMap()` | v12.14 (DEC-051): an answer node found inside a feed row only, and each mounted answer row placed on its path entry by position (anchors, the adjacent question, the last row), never by text. Bookmarks only; `getAIMessages` and `ciMessageNodeWithin` are unchanged |
| `ciFindScrollContainer()` | Shared, class-name-free scroll-container locator |
| `ciTotalChars()` / `ciTotalThinkingChars()` | Whole-conversation counts for context tracking (now `ciCharsFrom(0)` / `ciThinkingCharsFrom(0)`) |
| `ciCompaction()` | v12.18 (DEC-060): the summaries on the active path, `{ n, at, from, chars, q }`. `ciBuildIndex` records each entry's `summaryChars` (`compaction_summary`'s text length, −1 when absent); `at` is the last carrier, `from` the question before it (the context counted after a summary starts there), `q` that question's Navigate number |
| `ciCharsFrom(start)` / `ciThinkingCharsFrom(start)` | Counts from a path index. After a summary the effective context is `ciCharsFrom(c.from) + c.chars` (the summary's own text) plus `ciThinkingCharsFrom(c.from)`, with `c = ciCompaction()`, and the overhead on top (both Paths A and B) |

State lives in `_ci*` module variables. `_ciIndex` holds human turns; `_ciFullPath` holds the full ordered path (human + assistant) and is what Export reads.

**Two transports, because `GM_xmlhttpRequest` is not one API (v12.9, DEC-045).** Each userscript manager implements it, and Safari's Userscripts app does not send the claude.ai session with it — 403 from every org — while a plain `fetch` from the same content-script world does. So the index can use either. The rules that matter when touching it:

- **The second transport is tried when every candidate *refused* the first (401, 403 or 404 — what the walk itself reads as "this org will not serve it") or the first could not run** (threw, does not exist, or — gmxhr only — never called back within 50s, past the manager's own 45s timeout). **Not** on network errors, manager-reported timeouts, 429s, 5xx or malformed bodies — an org list that parses but holds no usable org counts as one (`ciCountUnusableOrgList`): those are verdicts about the network, the account or the server, and falling back on a blip would move Firefox onto `fetch` for the rest of the session (the winner — the transport that delivered a usable index — is cached). They keep v12.8's classification on one transport — the one case where the order can matter.
- **The gmxhr request is byte-for-byte v12.8's** — Firefox + Tampermonkey is the proven path. `probes/check-transport-ladder.js` L2-shape compares every option.
- **The fetch request is exactly the measured one**: `fetch(location.origin + path, {credentials: 'include'})`, and only when the page origin is exactly `https://claude.ai`. No custom headers (Cache-Control would make it a non-simple, preflighted request) and no AbortSignal (an object crossing realms). The timeout is a timer plus a single-fire latch. A fetch is never cancelled, so two page-wide bounds apply before new attempts fail fast: two timed out and still pending (`CI_FETCH_STALL_MAX`) or six open at all (`CI_FETCH_OPEN_MAX`) — never a per-conversation count (DEC-045). Every path out of `ciFetchGet` must reach `ended()`, or a slot is held for the rest of the page; a response nobody will read goes through `discard()` first, which cancels its body.
- **A refusal is never declared PERMANENT until both transports have failed** (one owner-chosen exception: if the FIRST transport's cheap candidates are refused and its org list answers 200 with an array holding no usable org, that walk keeps v12.8's "(HTTP 403)" reason and ends PERMANENT alone — DEC-045), and a second transport that met nothing explaining its failure — only refusals, throws or silence; no 5xx, 429 or bad body — upholds the first's refusal (otherwise a logged-out tab re-polls every ~16s). A 429 or a malformed body on one transport still gets v12.8's PERMANENT backoff without the other being tried — deliberately. `ciIsPermanentReason()` is the one classifier; the ladder passes its decision to `ciSetDegraded` explicitly.
- **Every request logs one line naming its transport** (`[ACN] index: transport=… org=<8 chars>… status=…`), and every reason from the org walk starts with `[gmxhr]`/`[fetch]` (the two post-fetch validation reasons, `unexpected response shape` and `malformed message data`, carry none yet). Keep it that way: on a user's machine those lines are the only evidence of which transport failed.
- **The index adapters (DEC-046) log their own line** (`ixLog`): `[ACN] index: platform=<chatgpt|perplexity>
  transport=<gmxhr|fetch> endpoint=<session|conversation|thread>[ page=<n>] status=<n>`, plus ` questions=<n>` on the
  request that completed the index. Gemini's (v12.19): `[ACN] index: platform=gemini transport=fetch endpoint=hNvQHb
  page=<n> size=<100|10>[ retry=at-new|at-same] status=<n>` with one tail (` turns=<k> cursor=yes|no[ questions=<q>]`,
  ` payload=null code=<n>|?`, ` payload=bad`, or ixLog's own error), one `… measure load=full|newest|newest+full …`
  line per load, and `… self-check ok …` / `… self-check FAILED (…) — strike n of 5`. None carries a body, the token,
  `f.req`, a cursor, the query string or any question or answer text. Claude's `[ACN] index: transport=… org=…` (`ciLogAttempt`) never prints on those
  sites. Anything waiting for an adapter's index load matches `platform=<pid>` (the v12.18 probes wait on
  `/\[ACN\] index: platform=chatgpt .*endpoint=conversation /`; their first draft matched Claude's line and would never
  have fired).
- **The index runs only on the exact origin `https://claude.ai`** (`ciIsClaudeChat`), not wherever platform detection's `host.includes('claude.ai')` matches, and not on claude.ai at another port (`@match` patterns ignore ports) — it sends credentialed requests and renders the answer into the page.

### Runtime matrix — what differs by userscript manager (v12.9)

The code is the same everywhere; what differs is what each manager provides. Labels: **[code]** = read from the
userscript; **[US src]** = read from Userscripts' source (quoid/userscripts v4.8.6: `entry-userscripts.js`,
`api.js`, `Functions.swift`, the background `main.js`); **[measured: who, where]**; **[inferred]**. **Live
confirmation status: DEC-031.** A cell measured in the owner's v12.9 acceptance says so.

| Concern | Firefox + Tampermonkey | Chrome + Tampermonkey | Safari + Userscripts |
|---|---|---|---|
| Where the script runs | TM's sandbox; `exportFunction` exists [measured: owner, v12.0, DOM-REFERENCE.md] | the page's main world [inferred; DEC-021 addendum] | the extension's **content-script world**: any valid `@grant` makes Userscripts inject into content [US src; measured: its console line, owner, v12.8; and for the `GM.getValue`/`GM.setValue` grants, owner's B0 run, 2026-10-23] |
| `unsafeWindow` | provided, unused (the SSE interceptor returns first) [code] | the page window; the SSE interceptor patches `unsafeWindow.fetch` [code] | **absent** (not a supported grant) [US src] |
| `exportFunction` | present: SSE interceptor skipped (DEC-020); SPA history hooks wrapped [code] | absent: interceptor installs; hooks assigned directly [code] | absent [inferred], so the interceptor and the SPA history hooks land on the content world's own `window.fetch` / `history`, which page code never calls [inferred, not measured] |
| `GM_info.scriptHandler` | `Tampermonkey` [TM source] | `Tampermonkey` [inferred] | `Userscripts` [measured: owner's v12.9 acceptance, DEC-031; US src: since 4.1.0] |
| Index transport order (`ciTransportOrder`) | gmxhr → fetch [code] | gmxhr → fetch [code] | **fetch → gmxhr** [code; measured: owner's v12.9 acceptance, DEC-031] |
| `GM_xmlhttpRequest` and the claude.ai session | carries it [measured: owner, through v12.8; v12.9: DEC-031] | carries it; failed at least once, then recovered, unexplained (ROADMAP 0d) [owner report] | **403 from every org** [measured: owner's probe, v12.8, 6-message conversation]. Sent from Userscripts' background page [US src]; why the session is missing is inferred (WebKit SameSite cookies, bug 260676) |
| The index's `fetch` | runs only after gmxhr was refused or could not run; unmeasured in the sandbox | same; unmeasured | the primary path; **200** for the right org [measured: owner's probe, v12.8, content world; and v12.9's own index in the owner's acceptance, DEC-031]. It passes through our own `acnFetchProxy`, so a change to that proxy is a change to this transport (DEC-021 addendum) [code + US src] |
| SSE / context-window bar | interceptor skipped: the bar reads `(est.)` from index totals [code] | `(hybrid)` / `(last known)` from SSE [code] | the interceptor sees only the content world's own calls: no SSE, the bar reads `(est.)` [inferred, not measured] |
| SPA route hooks (the nine `spa:true` platforms; Claude is `spa:false`) | wrapped with `exportFunction` [code] | assigned to the page's `history` [code] | on the content world's `history`, so page navigations are not seen [inferred, not measured] |
| Plan usage panel | the transport ladder since v12.12 (`ciLadderGet`, DEC-044's rules kept): gmxhr → fetch [code]; works through `GM_xmlhttpRequest` [measured: owner, v12.8 and v12.10, DEC-031] | same; works [measured: owner, v12.10, DEC-031] | **fetch → gmxhr** [code]. A content-world `fetch` of `/api/organizations/<org>/usage` with `credentials: 'include'`: **200, `application/json`** [measured: owner's B0 probe, Userscripts 4.8.6, 2026-10-23, `probes/safari-gm-storage-check.user.js`]. Through `GM_xmlhttpRequest` (v12.11 and before) it read "Usage data unavailable" [measured: owner, v12.10 and v12.11, DEC-031]. v12.12's panel on Safari: DEC-031 |
| GM storage: `acn-settings` (language, platform toggles, and since v12.18 `chatgptPlan`), bookmarks, `acn-commands`, `acn-zone-positions`, `acn_ctx_cache`, the org cache | the synchronous `GM_getValue`/`GM_setValue`, called as before v12.12 (`acnGetValue`/`acnSetValue`) [code]. Two tabs: each save of a collection reads with `GM_getValue` right before its `GM_setValue`, with no copy of ours in between, as before v12.13 (`acnUpdateValue`, DEC-050) [code]. `GM_getValue` in one tab returns another open tab's write without a reload: "write #1 from tab 2ae8b29a (ANOTHER tab), written 4 s ago", `GM.getValue` the same [measured: owner's C0, Tampermonkey 5.5.0, 2026-10-24, `probes/cross-tab-gm-check.user.js`] | same code. `GM_getValue` returns another open tab's write: "write #1 from tab 98f05d4b (ANOTHER tab), written 5 s ago", `GM.getValue` the same [measured: owner's C0, Tampermonkey 5.5.1, 2026-10-24] | **no synchronous `GM_getValue`/`GM_setValue`** (`typeof` both `'undefined'` despite their grants); **`GM.getValue`/`GM.setValue` work**: a value written with `GM.setValue` read back equal, and the value read before the write showed it had persisted across reloads [measured: owner's B0 probe, Userscripts 4.8.6, 2026-10-23]. Since v12.12 the six keys are loaded through `GM.getValue` before the script runs, kept in memory, and written through `GM.setValue`; a failed or slower-than-2 s load runs on defaults and saves nothing (owner) [code]. Two tabs: on v12.12 a save wrote the page's startup copy back, so a second tab erased the first tab's bookmark [measured: owner's two-tab test, v12.12, 2026-10-24]. Since v12.13 the four collections save one change applied to the value as stored at the save, through a queue per key that re-reads with `GM.getValue` (DEC-050) [code]; `GM.getValue` in one tab returns another open tab's write without a reload: "write #1 from tab 50a3dbfe (ANOTHER tab), written 4 s ago" [measured: owner's C0, Userscripts 4.8.6, 2026-10-24, `probes/cross-tab-gm-check.user.js`]. `acn-settings` and the org cache stay last-write-wins [code]. Before v12.12 every call failed silently [code]. v12.12 on Safari: DEC-031 |
| `localStorage` (`_acnv10`: mode, scroll direction, panel width) | works | works | works [inferred: the page's storage is shared across worlds] |
| Gemini's history read (v12.19, DEC-063): `POST /_/BardChatUi/data/batchexecute?rpcids=hNvQHb&rt=c`, form body `f.req` + `at`, the page's cookies; one transport per manager, the first in G0's order that returned a payload (Phase 0, `probes/gemini-transport-check.user.js`, page size 1, chat `96b519c1`, visible tab) | **fetch** [code]. G0: `fetch` 200 + payload 538 ms; `GM_xmlhttpRequest` 200 + payload 968 ms; `GM.xmlHttpRequest` 200 + payload 585 ms [measured: owner, Tampermonkey 5.5.0, navigator 12.14 installed, 2026-11-05]. The navigator's own read in this runtime: owner acceptance (DEC-031) | **fetch** [code]. G0: `fetch` 200 + payload 532 ms; `GM_xmlhttpRequest` 200 + payload 900 ms; `GM.xmlHttpRequest` 200 + payload 687 ms [measured: agent, Tampermonkey 5.5.1, the owner's profile, navigator 12.18 installed, 2026-11-05]. The navigator's own read: `fetch`, 200, all 32 turns of `96b519c1` in one call, `self-check ok` [measured: the agent's live checks on 12.19 at `dde0b1a`, `3841805` and `597ebfe`, Tampermonkey 5.5.1, the owner's profile, visible tab, 2026-11-07; agent checks, not acceptance (DEC-031)] | **fetch** [code]. G0: `fetch` 200 + payload 616 ms; `GM_xmlhttpRequest` **HTTP 403**, no `wrb.fr`, 208 ms; `GM.xmlHttpRequest` **HTTP 403**, no `wrb.fr`, 107 ms [measured: owner, Userscripts 4.8.6, navigator turned off, 2026-11-05] — the same shape as Claude's GM 403 (v12.9). The page token comes from inline script text, which every world shares (no `unsafeWindow` here) [code]. The navigator's own read in this runtime: owner acceptance (DEC-031) |
| Exact-origin guard | the index (`ciIsClaudeChat` on Claude; `ixAdapter()` for the ChatGPT and Perplexity adapters, v12.10, and Gemini's, v12.19: `https://gemini.google.com` exactly) and, since v12.12, the usage panel (`maybeRefreshUsage`: `https://claude.ai` exactly). The SSE install is still gated by platform detection's `host.includes('claude.ai')` alone. OPEN, ROADMAP 0d [code] | same | same |
| `@connect` hosts | `claude.ai`, `chatgpt.com`, `perplexity.ai` (v12.10). Tampermonkey asks the user to accept the two new hosts on update [code; TM's re-prompt per ROADMAP's porting Step 2, not measured]. **No `gemini.google.com`** (v12.19): Gemini's read is `fetch` everywhere, and the owner's decision 3 allows the line only where `GM_xmlhttpRequest` is the transport that works (G0 itself declared it) [code] | same | Userscripts' handling of `@connect` not checked [unmeasured] |

**Design rules that follow, for any new feature:**
1. **Credentialed claude.ai requests** go through `ciApiGet`'s ladder and the exact-origin guard. `GM_xmlhttpRequest` alone is refused on Safari.
2. **Anything that must persist on Safari** goes through `acnGetValue` / `acnSetValue` (v12.12), with its key added to `acnStoreLoad`'s list, or lives in `localStorage`. Synchronous GM storage does not exist there (agent_docs/conventions.md → Storage Keys).
3. **Replacing a page global does nothing on Safari** (no `unsafeWindow`). The SSE tap and the SPA history hooks do not reach the page there.
4. **No Playwright engine is any of these runtimes.** The harness inlines the script into the page realm (TESTING.md). A claim that depends on the runtime stays owner acceptance until it is measured on the device (CLAUDE.md, measurement context).

### Jump-to-message (Phase 3)

Clicking a question must reach messages that are not in the DOM. `ciJumpToFullPathIndex()`
scrolls, waits for the virtualizer to remount, reads which rows landed, and interpolates
again from that real anchor.

| Function | Role |
|---|---|
| `ciJumpToFullPathIndex(idx, done)` | v12.23: the front door. On Claude's paged page, while history is held back (`ciHistoryPartial`), pages it in first (`ciPageHistoryIn`), then the settle loop; elsewhere the loop alone. `done(ok, element, reason)` |
| `ciJumpLoop(idx, done)` | the settle loop (v12.22's body; v12.23: the head rule's identity guard, the in-view anchor, the in-view tail exclusion) |
| `ciHistoryMarker()` / `ciHistoryPartial()` / `ciPageHistoryIn()` | v12.23 (DEC-075): the feed's `[data-older]` marker ("held" / loading / done), "rows held back", and the pager: `scrollTop = 0` until all is in, the marker says nothing is left, 4 s without a page, or 30 s; one `[ACN] history: paged in …` line |
| `ciRowShift()` / `_bmRowValid(b)` | v12.23: messages held back before row 0 (the snapshot boundary in the page's numbering), and a stored bookmark row read only while its `pendingShift` holds |
| `ciEntryRenders(entry)` / `ciBuildRenderable()` | v12.24 (DEC-076): an answer entry the page draws in the previous answer's row (`inPrevRow`: completed, no content blocks, right after an answer with a row of its own) renders no row, so the index predicts the page's rows on chats with such entries; the sole-answer rule and the pairs' exactness skip it |
| `_ciRowIsBare(row)` | v12.24: an attachment-only question's row (no user-message node, no answer node), identified by its own key when that names a question, so it is a pair and an anchor |
| `ciRowNamesOther(row, idx)` | v12.23: the row's own `data-turn-key` names another message (an answer's December key: its question's uuid + `-hub-reply`); the head rule and the text match refuse such a row |
| `ciMountedRows()` | mounted rows as `{dataIndex, el, isUser}` — reads the virtualizer's own `data-index` |
| `ciDeriveRowOffset()` | `data-index → _ciFullPath` offset, re-derived per jump from EVERY mounted user row; `null` on disagreement |
| `ciDataIndexToFullPath()` / `ciFullPathToDataIndex()` | named conversions; **return `null` rather than guessing** |
| `ciSelectCluster()` | contiguous runs, chosen by REAL GEOMETRY against the scroll offset — no index-based tail exclusion |
| `ciWaitForSettle()` | waits for the SELECTED CLUSTER to stabilise (not the whole set); rAF poll + timer escape hatch + single-fire latch |
| `ciFindScrollContainerStable()` | `[data-autoscroll-container="true"]`, computed-style walk-up as fallback |
| `orbSetJumpBusy()` / `orbSetJumpBusyFor(token, busy)` | visible progress. **The jump owns its own busy state** — callers must not set or clear it |
| `ciFeedRoot()` | the message-feed root; **every** row query must be scoped to it |
| `ciVerifyLandedRow()` | maps the row back through the offset AND compares text before success |
| `_normalizeCompare()` | markdown-insensitive comparison (API returns raw markdown, DOM holds rendered text) |
| `_textAsLegacy()` | reproduces v11.8's exact bookmark-hash input (our glyph removed, sr-only kept) |

Constants are measured, not guessed: `CI_JUMP_SETTLE_CAP_MS` 800 (median settle 309 ms,
max 668), `CI_JUMP_TOLERANCE_ROWS` 5 (window is 3–10 rows), `CI_JUMP_MAX_ITERATIONS` 24 (raised from 8 in `5f2a8be`, resolve-on-arrival).
There is deliberately no pinned-tail constant: the extra cluster is not a stable size
(one probe run showed none at all, another showed one at every sample).

**Since v12.23 the history may not all be in the virtualizer** (DEC-075; DOM-REFERENCE, "December 2026"). Claude loads
the newest 32 messages and prepends older pages as the view nears the top, numbering rows within what is loaded. A row
number is then not a place in the conversation: the loop runs only once `ciPageHistoryIn` has paged everything in, and a
bookmark's stored row is read only in its own numbering (`_bmRowValid`). Never persist or compare a `data-index` across
a page arriving.

**Invariants specific to the loop:**

- **Never hardcode the offset.** `+1` was measured once from a single row. Derive it per
  jump; refuse to convert when mounted rows disagree.
- **Re-read `scrollHeight` every iteration.** It drifts 3.2% as rows are measured, so a
  cached absolute pixel offset goes stale by ~9–10 messages.
- **Exclude the pinned tail from landing detection.** The last ~3 rows are mounted at every
  scroll position; plain set membership gives false hits for tail indices from anywhere.
- **Reposition ONLY — never dispatch a synthetic scroll event** (DEC-024). Dispatching
  causes a reproducible ~6-row overshoot. Read *actual* `scrollTop` after every move; the
  landed position is a constant −360 px off the requested one.
- **There is no pin-interference to defend against.** Do not add an abort for it.
- **Verify the landed row before reporting success.** `ciVerifyLandedRow` maps the row
  index back through the offset and compares text. The offset agreement check proves the
  offset only *locally* — all its samples come from one mount window.
- **Guard `document.visibilityState`.** A hidden tab throttles rAF and the virtualizer
  stops entirely, so the loop cannot converge. `requestAnimationFrame` polling needs a
  timer escape hatch for the same reason.
- **User input always wins.** Abort on a trusted scroll/wheel/key event; never fight the user.
- **Non-virtualized platforms short-circuit** to plain `scrollIntoView`.
- **Scope every `[data-index]` query to `ciFeedRoot()`.** That attribute is not unique to
  Claude's feed; a foreign row fragments a real contiguous cluster and its geometry is
  converted against the wrong container.
- **"Nothing to compare" must FAIL verification, never pass.** The index-mapping half of
  `ciVerifyLandedRow` is a tautology by construction — the text compare is the only real
  check, so an empty expectation would accept any row.
- **Compare with `_normalizeCompare`, not `_normalizeKey`,** anywhere API text meets DOM
  text. The API returns raw markdown; the DOM holds rendered text. Plain normalization
  makes assistant messages never match, which silently degrades their bookmarks and makes
  assistant-target jumps unverifiable.
- **The jump owns the busy flag.** A caller clearing it from its completion callback reads
  whichever jump wrote last, so a superseded jump clears a live one's flag — or, with two
  sequential jumps, nobody clears it and the panel stays locked.
- **`done(ok, el, reason)`** — `reason` is `'superseded'` or `'user'` for aborts. Callers
  must not show a failure toast for those: the user either started another jump or scrolled
  deliberately.
- **Use a `NodeFilter` returning `FILTER_REJECT` to skip subtrees.** `walker.nextSibling()`
  returns null *without moving currentNode* when the rejected element is the last child, so
  the `nextNode()` fallback descends straight back into it. Source-parsed mocks hide this
  because HTML indentation leaves whitespace text nodes; React-rendered DOM does not.

### Text extraction

`_cleanText()` is the single path for reading message text. It removes our own injected
bookmark icon (`[data-acn-bookmark]`) and the platform's hidden screen-reader labels —
`.sr-only` (ChatGPT's "You said:", Claude's "Claude responded:" and "Load earlier messages")
and, since v12.2, Angular CDK's `.cdk-visually-hidden` (Gemini's "You said" / "Gemini said").
All of it leaked into `textContent` and caused real defects: the icon broke index↔DOM
matching for short messages, the sr-only labels reached Search, Export and exported markdown,
and the cdk labels prefixed every Gemini surface. The hidden-label idiom is per-framework
(`sr-only`, `cdk-visually-hidden`, Bootstrap's `visually-hidden`), so a new platform — or a
redesign of a handled one — can reintroduce this class of leak; the predicate to extend is
`_isSrOnlyClassList`, which also serves the export walker.

`_readMessageText()` (user) and `_readAIText()` (assistant) both route through it. There is
no longer a `"You said:"` regex — a regex cannot distinguish the platform's label from a
user message that begins with those words.

### Invariants

- **Never delete the DOM scanner.** It is the fallback and the only path for the other 13 platforms.
- **`q.element` may be `null`** — any question outside the mounted window has no DOM node. Use `_relocateQuestionElement(q)`; if it returns null, fail *visibly*.
- **Never order messages with `compareDocumentPosition` across unmounted nodes.** Detached nodes return `DOCUMENT_POSITION_DISCONNECTED`, matching neither FOLLOWING nor PRECEDING, so the comparator returns 0 and the sort silently degrades to arbitrary order.
- **Never key persisted data to a DOM index.** Use the message uuid (bookmarks schema 2).
- **On Claude, never find answers with a document-wide selector, and never identify one by its text** (v12.14,
  DEC-051). In a project chat the first answer selector matches the project's name link outside every row, and a
  rendered answer opens with an activity line the payload lacks. Use `ciAnswerNodeInRow` / `ciAnswerMap`.
- **Do not hand answer nodes to the staleness check.** `ciMessageNodeWithin` returns the row for an answer, so
  `_ciAssistantStale` skips answers; giving it `assistant-message` would refetch the index for every window
  (the answer-bookmark gate's mutant M9).
- **Degradation must be visible.** `orbRenderIndexBanner()` renders `data-acn-index-status`. Silent fallback is what hid this bug.
- **Never refetch without the cooldown.** `_ciInFlightCid` prevents only *concurrent* fetches; `CI_REFETCH_COOLDOWN_MS` prevents a sequential loop of 3.3 MB downloads.

### Context meter (v12.18, DEC-060)

The meter sits in Navigate's panel (`#acn-ctx-pct`, the bar, `#acn-ctx-meta`) and is drawn by `orbUpdateContextBar`,
one renderer per site. The heading reads "Context window" on Claude and ChatGPT, "Context size" on Gemini and
Perplexity, and "Conversation turns" on the other platforms.

- **Claude:**
  - **Path A** (stream data, Chrome) and **Path B** (the index estimate, `_renderEstimatedBar` →
    `{ comp, eff, whole }`) both take the effective context from `ciCompaction().from`.
  - `orbRenderClaudeExtras(pct, info, comp, eff, whole)` writes the model line ("Opus 4.8 · 500K window", from
    `CLAUDE_MODEL_NAMES`), the summary line and the 95% alert (no marker on the path). It returns whether the alert
    shows, which suppresses Path A's 85% line.
  - `orbClaudeCtxLimit()` gives `known: !!model`, so "assumed" means only that no model was identified.
  - Since v12.23 both Sonnets (5.6, 5.5) read 500K for every account (DEC-074: the help center's rule for accounts
    that combine chat and Cowork, which Navi cannot detect).
- **ChatGPT:** `orbRenderGptMeter`.
  - The window is `GPT_CTX[plan][mode]`: the plan from `orbGptPlan()` (the `chatgptPlan` setting) and the mode from
    `GPT_MODE_BY_SLUG[orbGptLatestSlug()]`, the newest answer's `slug`, which the adapter keeps per answer.
  - With no window it shows the estimate and the plan control (`data-acn-role="gpt-plan-control"`; click, Enter or
    Space opens Settings at `#acn-gptplan-sel`).
- **Gemini and Perplexity** (`CTX_SIZE_ONLY`): `orbRenderSizeMeter` shows the estimate, the size dots against
  `CTX_SIZE_REF` (1M) and the caption (`orbSizeCaption`, naming `platform.title`).
  - `orbConvSizes()` reads the index's text on ChatGPT and Perplexity, and on Gemini since v12.19 too while its index
    is ready (`ixConversation()`); otherwise Gemini's loaded turns. With no ready index it counts the questions only
    and sets `partial`, and the meter shows `CTX_PARTIAL_NOTE` with positional
    dots.
- **Dots:** `_ctxDotMode` is `'meter'`, `'size'` or `null` (positional out of 40); `_renderTurnDots` writes
  `data-acn-dot-basis`.
- **Notices:**
  - `_ctxSeen` holds the last-seen model, summary count, plan and mode for the URL's conversation
    (`orbCtxSeenFor(cid)`, reset on a conversation change, ready or not), plus `pending` changes.
  - `orbCtxTrack()` runs on every scan with a ready index (Claude after `_questions = indexed`, the adapters after
    `_bmIxCanonicalize()`), on every draw, and on a plan change before it is saved. The first look records and never
    queues.
  - The next draw turns `pending` into texts with its own figures, and `orbRenderCtxNotices()` draws them, each with
    a ✕.
  - ChatGPT's notices wait for a ready index.
  - A ChatGPT plan change is always a notice (even Go ↔ Plus, whose windows are equal). Its mode notices follow three
    rules (Tier 3 rounds 2, 4 and 5); keep them:
    - A mode change is a notice only when the plan's window differs between the two modes. With no plan set there is
      no window on either side, so none fires.
    - A change to or from a mode `GPT_MODE_BY_SLUG` does not list counts ("Mode changed: Instant → unknown.", no
      percentage; `e47aba2`). A chat's first answer is not a change (`gs.modeAnswered`), nor is a branch whose path
      has no answer now (`answered`, `cebb015`).
    - Changes queued while Navigate was closed are written together at the next draw, so a mode notice's explanation
      reads its own target mode (`c.to`), not the mode at the draw (`c.kind === 'mode' ? !c.to : !mode`, `bf5c0c8`).
      **No check fails without `bf5c0c8`**: C9 does not run the queued Instant → unknown → Thinking sequence
      (ROADMAP 12).
- **Lines:** `CTX_LINE_ORDER` fixes their order under the meta line. `orbCtxSetLine(id, cls, text)` writes only when
  the text changed, and `''` removes the line.
  - **Keep it that way:** any `childList` mutation in the body schedules a scan in 500 ms, so an unconditional write
    would loop.
  - The redraw gate compares `_turnCounterSig()` and, on Gemini, `orbCtxSizeSig()` (the loaded turns and the last
    answer's length), because an answer that grows changes neither the list nor the count.
- `CTX_LIMITS` is still read as `orbUpdateContextBar`'s starting limit; Claude replaces it with the model's window, and
  no other site draws a percentage from it (measured on 12.17: only Claude's path drew one).

## Platform Registry Pattern

Each platform is an entry in the `PLATFORMS` object with properties:
```javascript
{
    id: 'claude',
    title: 'Claude',
    match: function (host) { return host.includes('claude.ai'); },
    theme: { accent: '#d97706', accentHover: '#b45309', accentLight: '...' },
    icon: '\u2733',
    layout: 'standard',           // 'standard' | 'left-chat'
    useOrbital: true,             // true = orbital cluster, false = legacy ghost-notch
    virtualScroll: false,
    spa: false,
    getUserMessages: function () { /* fallback selector chain */ },
    getAIMessages: function () { /* fallback selector chain */ },
    pathGuard: null,              // optional URL path filter
    initGuards: [],               // startup prerequisite checks
    // ... more properties
}
```

When adding a new platform, follow the existing entry structure exactly.

### Platform Quick Reference

There are 12 platform entries covering 14 platform variants (Claude/Claude Code share `claude`; ChatGPT/Codex share `chatgpt`).

| ID | Title | Hostname(s) | Layout | useOrbital |
|----|-------|-------------|--------|-----------|
| `claude` | Claude | `claude.ai` | standard | `true` |
| `chatgpt` | ChatGPT | `chatgpt.com`, `chat.openai.com` | standard | `true` |
| `grok` | Grok | `grok.com` | standard | `true` |
| `gemini` | Gemini | `gemini.google.com` | standard | `true` |
| `perplexity` | Perplexity | `perplexity.ai`, `www.perplexity.ai` | standard | `true` |
| `bolt` | Bolt | `bolt.new` | left-chat | `false` |
| `lovable` | Lovable | `lovable.dev` | left-chat | `false` |
| `replit` | Replit | `replit.com` | left-chat | `false` |
| `v0` | V0 | `v0.app` | left-chat | `false` |
| `base44` | Base44 | `app.base44.com` | left-chat | `false` |
| `emergent` | Emergent | `app.emergent.sh` | left-chat | `false` |
| `firebase_studio` | Firebase Studio | `studio.firebase.google.com`, `*.cloudworkstations.dev` | standard | `false` |

## Test Contract (`data-acn-*` Attributes)

Tests query **only** these stable DOM attributes — they are the public test API.

**Roles** (queried via `[data-acn-role="..."]`):
```
data-acn-role="zone"          -> Main container injected into the page
data-acn-role="styles"        -> Injected <style> element
data-acn-role="nav-trigger"   -> Element that opens the navigation panel on click
data-acn-role="nav-panel"     -> The navigation panel element
data-acn-role="nav-stat"      -> Shows the detected question count
data-acn-role="nav-list"      -> Container holding the question items
data-acn-role="nav-item"      -> Each individual question entry
data-acn-role="nav-item-text" -> Display text inside each nav-item
data-acn-role="panel-close"   -> Closes the currently open panel on click
```

**Data attributes** (queried on the elements above):
```
data-acn-accent="#hexcolor"              -> Platform accent colour (on the zone element)
data-acn-ui="orbital"|"legacy"          -> UI system (on zone; distinct from data-acn-mode which tracks arc/wheel/show-all)
data-acn-dot="nav|search|bookmarks|…"   -> Feature ID on each orbital dot (orbital platforms only)
data-acn-open="true"                    -> Present on nav-panel when open, absent when closed
data-acn-count="N"                      -> Number of detected questions (on nav-stat element). Refreshed only
                                           while Navigate is the open panel: a closed panel keeps the
                                           previous chat's count after an SPA navigation.
data-acn-index-status="degraded|loading|ready-with-notes"
                                        -> Conversation-index banner state (Claude only, v12.0+).
                                           Absent when the index is healthy with nothing to report.
                                           LOCATION: on the banner INSIDE the nav panel's list —
                                           never on the zone — and only refreshed while Navigate
                                           is the open panel. Not a readiness signal otherwise
                                           (a zone-scoped probe was a 0ms no-op; Tier 3 v12.3).
data-acn-jumping="true"                 -> On the Navigate, Bookmarks, Search and Summary panels while Claude's
                                           settle loop runs (`orbSetJumpBusyFor` in `ciJumpToFullPathIndex`;
                                           the only setter). Also blocks clicks on their rows via CSS. Index
                                           jumps (`ixJump`, `ixLandOn`) and far landings (`ciLandFar`,
                                           `gmLandFar`) do not set it, so clicks are not blocked during those.
data-acn-jump-resolved="N"              -> On the ZONE: the data-index a completed jump actually
                                           resolved. Durable — the resolved ELEMENT is detached by
                                           the re-render scrollIntoView triggers, so marking only
                                           the element is unreadable by the time a test looks.
                                           Stamped by BOTH routes (orbMarkJumpTarget): it names the
                                           resolution, never the route taken. Since v12.16 a far landing
                                           (`orbLandFarIn`, Claude and Gemini) that does not land, the
                                           user's own scroll included, removes it; only a superseded
                                           landing leaves it (DEC-055, DEC-057). Since v12.19 a Gemini
                                           answer reached by its turn alone (no question: an image-only
                                           prompt, `gmTurnOnly`) marks no question resolved (`c98b2d5`).
data-acn-bookmark                       -> The bookmark flag itself (an injected element). Excluded from every
                                           text read (`_isExcludedFromText`).
data-acn-bookmarked="<id>"              -> On the host element a flag was drawn for: the identity it stands for.
                                           The injection guard compares it (not the flag) to skip redrawing.
                                           Since v12.14, on a Claude answer it is the placed answer's uuid, or
                                           `<hash>@<row>` while the answer is not placed (`_bmAnswerKey`,
                                           DEC-051); only the harvest compares a mark to a uuid.
data-acn-role="sum-generate"            -> Summary panel generate button (v12.3)
data-acn-role="sum-results"             -> Summary results container (v12.3)
data-acn-role="sum-stats"               -> Stats section, with data-acn-sum-total / -user / -ai
                                           machine-readable counts (v12.3)
data-acn-role="sum-segment"             -> Conversation-map segment, with data-acn-sum-start / -end
                                           timeline span (v12.3)
data-acn-role="sum-subsegment"          -> Sub-segment (child) inside a segment, with
                                           data-acn-sub-start / -end timeline span (v12.5)
data-acn-role="tool-export"             -> Tools export option, with data-acn-export="full|bookmarks|summary" (v12.3)
data-acn-role="toast"                   -> The transient #acn-toast message (v12.3)
data-acn-ctx-limit="N"                  -> On #acn-ctx-pct (Claude): the context window the meter used (v12.16, DEC-056).
                                           Since v12.18 also on ChatGPT: the plan's window for the newest answer's
                                           mode, or empty when there is none
data-acn-ctx-limit-source="model|assumed" -> "model": a model was identified (since v12.18 also one the table lacks,
                                           which reads 200K); "assumed": no model identified (v12.16–v12.17: also
                                           a model the table lacks)
data-acn-ctx-model="<id>"               -> The conversation's model id from its JSON, or empty
data-acn-ctx-effective / -whole / -summaries -> On #acn-ctx-pct (Claude, v12.18, DEC-060): the context counted from
                                           the last summary, the whole history (both in tokens), the summaries on
                                           the path
data-acn-ctx-tokens / -plan / -mode     -> On #acn-ctx-pct (ChatGPT, Gemini, Perplexity, v12.18): the estimate;
                                           ChatGPT also its plan setting ('' / free / go / plus / pro) and the
                                           newest answer's mode (instant / thinking / '')
data-acn-dot-basis="meter|size|position" -> On the turn dots (v12.18): coloured from the meter, by estimated size
                                           against 1M, or by position out of 40
data-acn-notice="model|summary|window"  -> A context-meter notice (v12.18): model and summary on Claude; window on
                                           ChatGPT, for a plan change and a mode change alike. Its dismiss button is
                                           data-acn-role="ctx-notice-dismiss"
data-acn-role="summary-tag"             -> Navigate (Claude, v12.18): the "summary" tag on a question before the last
                                           summary; the item carries data-acn-summarized="true"
data-acn-role="summary-divider"         -> Navigate: the divider at the summary point, with data-acn-before="<Q#>"
data-acn-role="gpt-plan-control"        -> The meter's "Set your plan" / "<Plan> · change" control (ChatGPT, v12.18)
data-acn-role="gpt-plan"                -> Settings: the "ChatGPT plan" select (#acn-gptplan-sel)
data-acn-history="partial"              -> Gemini (v12.16, DEC-057): the note in Navigate's list while the chat's
                                           start is not loaded. Absent once it is, and on every other platform.
                                           Since v12.19 not drawn while Gemini's index is ready (gmListNote)
data-acn-index-check="ok|pending|mismatch" -> On #acn-zone (Gemini, v12.19, DEC-063): the self-check's verdict. ok:
                                           the turns shown matched the index; pending: nothing to compare yet (30 s
                                           grace), or a question with no id it cannot place (the rebuilt page, v12.25); mismatch: the last check failed, kept while the list is the DOM's
                                           (re-marked on a re-injected zone). Removed with the index (ixInvalidate)
data-acn-role="paging-status"           -> #acn-paging-status (Gemini, v12.19): "Loading earlier messages…" while a jump
                                           pages history in, with data-acn-paging-pages (pages in so far) and
                                           data-acn-paging-loaded (turns in the DOM). Owned by the jump token; removed
                                           on every end. Never shown by the "Load full history" button. Sampled every
                                           50 ms in two live jumps that paged 10 -> 32 (3 pages), -pages peaked at 2
                                           (the agent's checks at dde0b1a and 3841805, Chrome + Tampermonkey 5.5.1,
                                           2026-11-07); the count of record is the script's own line,
                                           "[ACN] paging: platform=gemini via=jump end=<why> pages=N" (pages=3 for
                                           the same jump, Q1 from the bottom, at 597ebfe). Probes watch the
                                           attribute with a MutationObserver
data-acn-role="history-load"            -> Navigate's "Load full history" button (Gemini, v12.19): a div role=button,
                                           with data-acn-history-load="idle|loading|restoring",
                                           data-acn-history-loaded (turns in the DOM, or loaded so far) and
                                           data-acn-history-total ("?": the button runs where no index knows it)
data-acn-history-load-end="<reason>"    -> On #acn-zone: how the last load ended (start, index, timeout, cap, click,
                                           user, superseded, path, container-gone, no-container)
data-acn-history-anchor="<turn id>"     -> On #acn-zone: the turn the view was on when the load started
data-acn-history-restore="<result>"     -> On #acn-zone: how the view went back: aligned, clamped, cap, lost, user,
                                           superseded, container-gone; "skipped" when no restore was due (the
                                           user's scroll, a jump or another chat owned the view, or no anchor)
```

Never remove or rename these attributes — tests depend on them.

### Mock pages and virtualization

`tests/mock-pages/claude-virtualized.html` is the reference for a **virtualizing** mock: it holds 40 turns in JavaScript and mounts 3, genuinely removing the rest from the document. Every other mock is static and mounts all its turns permanently.

**Assert on what the implementation RESOLVED, never on ambient DOM state.** A mutation
test proved the difference: with the row offset forced to 0 and verification stubbed out,
the navigator resolved the *assistant reply* instead of Question 1 — and the suite stayed
green, because checking "is row 0 mounted and does it read right" passes whenever the
6-row mount window happens to contain the intended row. Only `data-acn-jump-resolved`
distinguishes a correct jump from a confidently wrong one.

**And look the answer up in the backing data, not the DOM.** Resolving the row *index*
durably is only half of it. The first version then read that row's text back out of the
live DOM, where it is usually already recycled away again — the re-render `scrollIntoView`
triggers is what unmounts it. The check consequently tracked machine speed: green on Linux
and macOS, red on all three Windows engines, for the same correct jump. Use
`__mockVirtualization.rowText(i)`, which reads the mock's `MESSAGES` array. Same rule the
product follows — do not ask the DOM for data the index already holds (DEC-025).

This distinction is load-bearing. A suite of static mocks **structurally cannot fail** on a Layer 4 state break — the entire suite stayed green while Navigate was showing 3% of the conversation. If you add a platform that virtualizes, ship a mock that genuinely unmounts nodes; `display:none` does not reproduce the failure.

## Three Display Modes

1. **Show All** — all 6 orbital dots visible at equal opacity
2. **Arc** — polygon arc with 3 visible dots, scroll-driven rotation
3. **Wheel** — conveyor belt rotation, Navigate always highlighted

## Common Tasks

### Adding a New Platform

1. Add an entry to the `PLATFORMS` object in the main userscript following the existing pattern
2. Implement `getUserMessages()` and `getAIMessages()` with a fallback selector chain
3. Create a mock HTML page at `tests/mock-pages/{platform-id}.html` matching the real DOM
4. Add the platform to the test suite in `tests/test-all-platforms.js`
5. Add `@match` URL to the userscript header

### Modifying Panel UI

- Panel builders are functions named `orbBuildPanel{Name}()` (e.g., `orbBuildPanelNav()`, `orbBuildPanelSearch()`)
- Maintain `data-acn-role` attributes on key elements for test stability
- Use `acn-` prefixed CSS classes for all new styling

### Modifying the Orbital Zone

- Zone construction: `orbBuildZone()`
- Rendering: `orbRenderShowAll()`, `orbRenderArc()`, `orbRenderWheel()`
- CSS injection: `orbInjectCSS()`

## The `modules/` Directory

The `modules/` folder contains **extracted reference implementations** of feature groups from the main userscript. Each file isolates a logical subsystem with its own version and dependency notes. These are **not imported at runtime** — the main userscript is the single deployable file. The modules serve as:

- Development references when working on a specific feature area
- Historical snapshots of how features were integrated
- Potential future integration targets if the project ever moves to a build step

| File | Feature Area |
|------|-------------|
| `groupA-hover-zone.js` | Hover zone hitzone geometry (`orbUpdateHitzone()`) |
| `groupB-context-tracking.js` | SSE interception, token counting |
| `groupC-settings.js` | Settings panel, language selection |
| `groupD-bookmarks-search.js` | Bookmarks, search, filtering |
| `groupE1-summary.js` | Summary panel, conversation analysis |
| `groupE2-tools-gallery.js` | Tools, image gallery, exports, commands |

When modifying a feature, check the corresponding module file for design context, then make changes in the main userscript.

## The `docs/` Directory

The `docs/` folder contains detailed feature specs, design documents, and agent plans. These are valuable references when working on specific features:

| File | Topic |
|------|-------|
| `BOOKMARKS.md` | Bookmarks feature spec |
| `COMMANDS.md` | Commands feature spec |
| `CONTEXT-TRACKING.md` | Context tracking design |
| `FIX-V10.8-CONTEXT-TRACKING.md` | Context tracking v10.8 fix details |
| `FIX-V10.9-HYBRID-CONTEXT-TRACKING.md` | Hybrid context tracking v10.9 fix |
| `GET-AI-MESSAGES.md` | AI message extraction spec |
| `HOVER-ZONE-FIX.md` | Hover zone fix spec |
| `SEARCH-ENHANCEMENT.md` | Search enhancement spec |
| `SETTINGS.md` | Settings panel spec |
| `SUMMARY.md` | Summary panel spec |
| `TOOLS.md` | Tools panel spec |
| `PLAN-USAGE.md` | Usage/plan tracking spec |
| `V10-PLAN.md` | v10 release plan |
| `AGENT-PLAN.md` | Agent implementation plan |
| `claude_specific_context_tracking_calculation.md` | Claude-specific context math |
| `orbital/` | Orbital UI specs and reference HTML |

## Root-Level Documentation

These files at the repo root provide additional context:

| File | Purpose |
|------|---------|
| `TESTING.md` | Comprehensive testing guide (more detailed than `agent_docs/testing.md`) |
| `TROUBLESHOOTING.md` | Platform-specific diagnostics and known issues |
| `DOM-REFERENCE.md` | Real DOM structures for all 14 platforms — essential for selector work |
| `DECISIONS.md` | Architectural decision log with rationale |
| `CHANGELOG.md` | Detailed version history |
| `ROADMAP.md` | Future directions and planned features |
