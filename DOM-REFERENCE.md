# DOM Reference — AI Conversation Navigator

This document records the **real DOM structure** of user messages on each supported platform, the selectors we chose, and the debugging history that led to each choice. This prevents context loss across sessions.

Last updated: Jul 29, 2026 (v12.1 — Probe E added: the conversation payload's thinking-block shape. Claude's DOM was fully re-inspected Jul 26, 2026 for v12.0; the other 13 platforms were last verified Feb 18, 2026 and have NOT been re-checked since)

> ⚠️ **Staleness warning.** Claude's selectors drifted substantially between Feb and Jul 2026 without anyone noticing, because the fallback chains absorbed it and the mock-based test suite stayed green. Assume the other 13 entries carry the same risk until re-inspected.

---

## Table of Contents
1. [Claude](#claude)
2. [ChatGPT](#chatgpt)
3. [Grok](#grok)
4. [Gemini](#gemini)
5. [Claude Code Web](#claude-code-web)
6. [Codex Web](#codex-web)
7. [Perplexity](#perplexity)
8. [Lovable](#lovable)
9. [Replit](#replit)
10. [Bolt.new](#boltnew)
11. [V0](#v0)
12. [Base44](#base44)
13. [Emergent](#emergent)
14. [Firebase Studio](#firebase-studio)

Before using any selector below: [Virtualization status](#virtualization-status--check-this-before-trusting-any-selector-count) — the DOM is only a complete record on platforms that do not virtualize.

Live probes (measurement context stated in each): [Probe D — no native scroll-to-index](#probe-d--no-native-scroll-to-index-2026-07-27-chromium-page-realm-live-claudeai) · [Probe E — conversation payload thinking-block shape](#probe-e--conversation-payload-thinking-block-shape-2026-07-29-chromium-page-realm-live-claudeai)

---

## Virtualization status — check this before trusting any selector count

**Every selector in this document describes what is in the DOM. On a virtualizing platform that is
not the same thing as what is in the conversation.** Claude proved that the hard way (see
`TROUBLESHOOTING.md` → "Why v12.0 and v12.1 Exist"), and there is no reason the others will not
follow — virtualization is the standard fix for a slow chat page, not a Claude quirk.

| Platform | Virtualizes? | Last checked | Strategy in use |
|---|---|---|---|
| **Claude** (`claude.ai/chat`) | **YES — Virtuoso-style recycling**, ~3–7 of N turns mounted | Jul 26, 2026 | **API-backed conversation index** (DEC-021). DOM is the labelled fallback. |
| **Emergent** (`app.emergent.sh`) | **YES — Virtuoso recycling**, `[data-testid="virtuoso-scroller"]` | Feb 15, 2026 | **Accumulation only** — scans keep messages the user has already scrolled past, plus click-time re-resolution of stale references. **Nothing sweeps.** See the ⚠️ below. |
| **Gemini** | **NO recycling — it KEEPS**, but **loads history in pages of 10** as the view reaches the top | Oct 31, 2026; history read Nov 5, 2026 | **API-backed index adapter** since v12.19 (Gemini's own history read, `hNvQHb`; DEC-063; "The history read" in the Gemini section). DOM, with the "history not loaded yet" note and a "Load full history" button, is the labelled fallback (v12.16, DEC-057; the button v12.19). Measured live (Chrome + Tampermonkey, the owner's profile, visible tab, a 32-question chat, the longest of the 29 in the sidebar): 10 turns at load (rendered at once, 0 → 10), then 20, 30, 32 as the view reached the top; back at the bottom all 32 stayed mounted and every held node stayed `isConnected`; zero `cdk-virtual-scroll-viewport`. Gemini re-anchors `scrollTop` on a load (5,975 → 9,064 when 10 turns were prepended) and blocks the page for about 4.6 s while it renders them. Nothing in the DOM marks that older history exists. Jul 30, 2026 (Chromium page realm, a 10-turn chat): no recycling at n≤10; that measurement could not see paging, since the chat was a single page. |
| **ChatGPT** (`chatgpt.com/c/<id>`) | **YES — a sliding window**, 4–7 user turns mounted, the rest removed | Oct 23, 2026 | **API-backed index adapter** (v12.10, DEC-046). DOM is the labelled fallback. Measured live (Chrome, page realm, owner's account, visible tab; 10- and 130-question conversations). |
| **Perplexity** (`perplexity.ai/search/<id>`, `/session/<id>`) | **YES — the entries in view plus the latest**, the rest removed | Oct 23, 2026 | **API-backed index adapter** (v12.10, DEC-046). DOM is the labelled fallback. Measured live (Chrome, page realm, owner's account; 12-entry thread). **A chat at `/session/<id>`** (Nov 18–19, 2026, 8 browsers; see the Perplexity section) got no adapter up to v12.19, which accepted `/search/` only (DOM only there, with no bookmark key); since v12.20 the adapter reads both (`ixPplxPathId`), measured live in all 8 browsers on Nov 29, 2026. |
| Grok | not observed (Feb 18, 2026); **possible signs Nov 18–19, 2026**: message rows placed by absolute position between invisible marker rows, read from 3-question structure captures, so not confirmed either way (see the Grok section) | Feb 18, 2026; structure only Nov 19, 2026 | DOM |
| Claude Code Web · Codex Web | not observed | Feb 18, 2026 | DOM |
| Bolt · Lovable · Replit · V0 · Base44 · Firebase Studio | not observed | Feb 18, 2026 | DOM |

> ⚠️ **"Not observed" is not "verified absent."** The rows marked "not observed" were checked in February, *before anyone
> knew to look for this failure mode*, and a short test conversation cannot distinguish a virtualized
> list from a complete one. Claude's own answer flipped between February and July with no
> announcement, no error, and a green test suite.

### ⚠️ The `virtualScroll` platform flag does NOT mean "this platform virtualizes"

Read this before using the flag to assess anything. In the platform registry:

```js
claude:   { virtualScroll: false, ... }   // the MOST virtualized platform in the project
emergent: { virtualScroll: true,  ... }   // the only `true` in the file
```

The flag selects **accumulative scanning** (keep messages across scans instead of clearing), not the
platform property. Claude is `false` because it does not use that strategy — it
uses the index instead. So grepping `virtualScroll` to find virtualized platforms returns exactly the
wrong answer, and the name invites that mistake. **This table, not the flag, is the record of which
platforms virtualize.** A rename is on the backlog; it touches 12 platform configs and so needs the
full acceptance matrix.

### Two questions, not one

"Does it virtualize?" only opens the decision. The second question decides the whole response, and
this project has a worked example of each answer:

| | **Sweep may be viable** | **Sweep is not viable** |
|---|---|---|
| Candidate | short sessions — estimate the cost before assuming | **Claude** — 147+ turns, ~372,000 px of scroll height, and a measured sweep across 0/25/50/75/100% never accumulated past 3 unique turns |
| Strategy | scroll the container in viewport steps, accumulate, re-resolve stale references at click time | non-DOM source of truth (API index) + resolve-on-arrival jumping |
| Cost | modest, but **nobody here has built one yet** | a release, plus a second one for persisted data |

Estimate the sweep cost before choosing: `scrollHeight / clientHeight` viewport steps at ~250 ms each.
Claude's would be roughly **500 steps — minutes on every panel open**, which rules it out on cost
alone.

**Be careful what the Claude coverage measurement actually supports.** It sampled five positions
(0/25/50/75/100%) and found the same 3 turns at each, cumulative unique 3. That is strong evidence
against a *coarse* sweep and it is **not** evidence that a viewport-step sweep would stay incomplete —
intermediate positions were never sampled and could expose different rows. Nobody has run the
fine-grained test on Claude, because the cost argument settled it first. If you are tempted to cite
this measurement for another platform, cite what it measured.

> ⚠️ **Emergent is NOT a worked example of the sweep strategy. It has no sweep.**
> This entry previously said otherwise, and the Emergent section below still claimed a
> "scroll-through collection ... on panel open (250 ms per viewport step)". **That code does not
> exist** — verified by enumerating every scroll mutation in the userscript: the only container
> scroll is Claude's jump machinery, the rest are `scrollIntoView` click handlers, and there is no
> stepped loop anywhere. It is not in `modules/` either, and git history shows no removal. It
> appears to have been documented as designed and never built.
>
> What Emergent *actually* has is **accumulation**: `scanConversation` keeps messages across scans
> instead of clearing, so the Navigate list holds whatever the user has scrolled past **and nothing
> else**. Open a long Emergent session, click Navigate without scrolling, and the panel shows the
> mounted window — the Claude v12.0 failure mode, unmitigated, on a platform the docs described as
> handled.
>
> Compounding it: accumulation dedupes on **normalized message text** (`_vsAccumulatedKeys`), so
> two identical prompts — "continue", "yes", "fix it", routine in an app-builder session — collapse
> into one entry even where coverage is complete. Virtuoso's `data-index` is read three lines later
> and would key it structurally.
>
> Neither issue is measured against a real long Emergent session yet. Both are legible in the code.
> Tracked in `ROADMAP.md` backlog item 7.

### The check, in full

Run on a conversation you **know** is long (100+ turns). A short conversation cannot distinguish a
virtualized list from a complete one — that ambiguity is exactly what hid the Claude break.

**This block is the canonical procedure.** `TROUBLESHOOTING.md` and `ROADMAP.md` point here rather
than restating it — earlier revisions of this PR kept three drifting copies and fixed them one at a
time.

```js
// STEP 0 — Is the selector still good? Do this FIRST.
//   Count what the selector matches, then count the user turns you can SEE on screen.
//   FEWER matches than visible turns => Layer 1 selector drift, not virtualization.
//   (A drifted selector produces the same single-digit, flat count as recycling.)
//   MORE matches than visible is not automatically drift — virtualizers mount overscan
//   rows above/below the viewport and often pin the first or last row permanently (our
//   own claude-virtualized mock mounts a 6-row window PLUS a pinned tail). But do not
//   accept the surplus blindly: a selector that has drifted BROAD matches assistant
//   turns, status rows and other chrome, which also inflates the count. Spot-check that
//   the extra matches are user turns before carrying the number into step 1.

// STEP 1 — How much of the conversation is in the DOM?
document.querySelectorAll('<the user-message selector for this platform>').length
// Single digit on a conversation you KNOW is long => virtualized. Continue.

// STEP 2 — Recycling or lazy loading? Scroll the full length, then re-run step 1.
//   Count grows and STAYS grown  -> lazy loading
//   Count stays flat             -> recycling

// STEP 3 — (recycling only) Does a STEPPED SWEEP accumulate the whole conversation?
//   Scroll in viewport-sized steps; at each stop, add the matches to a Set keyed on
//   something structural. Then ask: does the union reach BOTH ends of the conversation,
//   and how long did the sweep take?
```

**Step 2's two outcomes:**

- **Lazy loading** — nodes accumulate. A sweep before scanning fixes it and the DOM stays a valid
  source. Cheap.
- **Recycling** — the client serves a fixed-size window. Held element references stop being
  trustworthy, which is the expensive part regardless of what else you decide.

**Step 3 is the one that actually decides the architecture, and it is easy to skip.** A flat count in
step 2 proves recycling — *it does not prove that a sweep is futile*. The recycler exposes **different
rows** as the container moves, so scanning at each stop can accumulate the complete set even though
the instantaneous count never rises. Only two results force a non-DOM source of truth:

1. the union stays incomplete no matter how finely you step — **untested on Claude**; only five
   coarse positions were sampled there, see the caveat below — or
2. the sweep is too slow to run whenever a panel opens (Claude: ~500 steps, minutes). **This is the
   condition Claude actually met**, and it was sufficient on its own.

If neither holds, a sweep may be the entire fix. Key the accumulator on something **structural** —
Virtuoso exposes `data-index` — never on message text, or duplicate prompts silently collapse.

**Confirming recycling — accept either form.** Virtualizers come in two flavours and a test for one
gives a false negative on the other:

- **Same-node repurposing** — hold a reference to a mounted row, scroll far away, and inspect the
  reference **while the original row is still off-screen**: the same `Node` now shows *different
  text*. Do not scroll back before looking. A fixed node pool may hand that node to another row while
  you are away and return it to its original content when you come back, which reads as "no
  recycling" when the opposite is true.
- **Detach and remount** — the row is destroyed and a new node created in its place, so the held
  reference reads `isConnected === false` and will *never* show different text.
  `tests/mock-pages/claude-virtualized.html` models this form.

**Which form does Claude use? The repo asserts both, and neither claim is a live measurement.**
`injectBookmarkIcons` guards on recorded identity *because* "React reuses the same DOM node for a
different message" — a real guard written against an observed stale icon. Meanwhile
`claude-virtualized.html` models destroy-and-rebuild and the suite asserts `isConnected === false`
on a scrolled-away node. A mock is a model, not evidence about the live site, and React
reconciliation can legitimately do either depending on keying. **Nobody has characterized the live
behaviour, so defend against both** — which is what the code already does. Resolving it is an open
question (ROADMAP backlog).

Either one means every cached element reference in the codebase is a latent bug, though they fail
*differently*: same-node repurposing scrolls confidently to the **wrong message**, while
detach-and-remount usually produces a silent **no-op** on a disconnected node. Test for both:
`node.isConnected === false` **or** the node's text changed.

**If a platform is recycling, do not start with selectors.** The response is scoped in
`ROADMAP.md` → "Porting the Layer 4 response to another platform".

## Claude

**Inspected:** Jul 26, 2026 (live site — full re-inspection); December 2026's paging and row keys below
**Selector:** `[data-testid="user-message"]`
**Fallback:** `[data-testid="user-human-turn"]`, `.\!font-user-message`, `[data-testid="user_message"]`, `div.bg-bg-300` filtered by `.items-end`

> ⚠️ **Claude virtualizes its message list with recycling.** Only ~3–5 user turns are mounted at any moment; the rest are unmounted. Selector counts here describe the *mounted window*, not the conversation. Message enumeration comes from the API-backed conversation index (DEC-021), not from these selectors. They remain the degraded fallback.

### December 2026: the history is paged in, and the answers' keys changed (measured live: Chrome + Tampermonkey, the owner's profile, visible tab, viewport 943x673, Navi 12.22 installed, chat `3d7b6dc1` (140 questions, 280 path entries), page realm, GET reads only, 2026-12-29)

**Layer 4 again, a second shape: the page no longer holds the whole conversation.** Until now every row was in the
virtualizer from the load ("Load earlier messages is not a pagination gate", July, below). Now a load holds the newest
**32** messages, and older ones arrive in pages from the server:

| What | Measured |
|---|---|
| At load | `aria-setsize` **32** on a 280-entry path; rows `data-index` 28–31 mounted at the bottom; row 28 = path entry 276 |
| A page | when the view comes within 400 px of the top (`data-loads-older-within="400"`), the page POSTs `/claudeai-rpc/anthropic.bard.api.v1alpha.ConversationService/ReadConversationHistory` (Resource Timing: 125–153 ms, 101–116 KB each) and prepends about 30 messages: 32 → 62 → 90 → 122 → 154 → 186 → 218 → 250 → 280 |
| Row numbers | **renumbered from 0 on every page**: `data-index` counts within what is loaded, so a message's row changes as pages arrive (path 276: row 28 at load, row 276 once all is in); `aria-posinset = data-index + 1` still |
| The view | kept on the same content: `scrollTop` 0 → 28,842 after the first page |
| Time | held at the top, all 280 in after 8 pages and about 1.55 s (page by page 150–200 ms); one page at a time with 2.5 s waits, 211–853 ms each |
| The marker | a direct child of `[role="feed"]`: `div[data-older]` > `div[data-loads-older-within="400"]` + `div[role="status"]`. `data-older="held"` while older history waits; `""` with two children in the status (a spinner and 22 characters of text) while a page loads; `""` with an empty status once nothing is left (after the last page, `held` for about 30 ms first) |
| Once all is in | `data-index` equals the path position again (offset 0), and stays so for the page session (every later jump read `aria-setsize` 280) |
| Navi's own read | unchanged: `GET …/chat_conversations/<id>?tree=True&…` still returns the whole tree (294 messages, path 280) |

The page's own reads are new too (not used by Navi): `ConversationService/StreamTimeline`, `ReadConversation?via=rest`,
`ReadConversationHistory`, `ReportViewing`, and `chat_conversations_v2?limit=30&…` for the sidebar.

**Rows changed (Layer 1):**
- An **answer row's `data-turn-key`** is now its **question's** uuid followed by `-hub-reply` (46 characters), not
  the answer's own uuid; a question row's is still its uuid. So `ciRowTurnKey` gives answers no identity, and Navi's
  console says "row N has no usable data-turn-key (not a uuid)"; "2 of 4 mounted rows carry a usable data-turn-key".
- **A second answer entry is drawn in its first answer's row** (measured 2026-12-30, Chrome + Tampermonkey, the
  owner's profile, visible tab, read-only): some questions carry two answer entries on the path, the second completed
  (a `stop_reason`) with **no content blocks**. The page draws ONE row for both: chat `146d65d2` 124 rows for 126
  entries, `6e1441cf` 496 rows for 515; 21 of 21 such entries. That row carries one `data-turn-key`, its question's
  uuid + `-hub-reply`; the second entry's uuid appears nowhere in it. An element inside the row carries the first
  entry's own uuid as `data-of` (one row read; not used by Navi). v12.24 counts such an entry as no row (DEC-076).
- **An attachment-only question** (no text, files only) renders a row with no user-message node and no answer node;
  its one `data-turn-key` is its own uuid (36 characters), as any question row's (`146d65d2`, every row swept: 23 of 23
  such rows). v12.24 identifies it by that key (DEC-076).
- **`data-perf-row` is gone** (rows carry only `data-testid="transcript-row"`, `data-index`, `data-rs-index`, and
  `data-last-message` on the last).
- `aria-setsize` sits on an **`ARTICLE`** element with `role="article"` (November: a `div`).
- The feed is `div[data-turns][data-testid][role="feed"][aria-busy][data-perf-region][aria-label]…`; its children:
  `p.sr-only`, `div[data-warned]`, a `span`, `div[data-older]`, the sizer (`data-rocksteady-sizer`, 281 children
  with all loaded), `transcript-trailing`, `transcript-end`, `div[data-rows-end]`. No `transcript-sizer` testid.

**Heights** (every row measured by a sweep, all 280 loaded): 101–12,515 px, mean 1,179; questions mostly 312 px (the
300 px fold plus padding). `scrollHeight` with all loaded **grew** from 287,141 to 330,622 px as the sweep measured the
rows: the estimate for an unmeasured row now sits **below** the mean. July's record (below) measured it shrinking,
387,132 → 375,082, on another chat with another page: both stand in their contexts. The heights are in
`probes/fixtures/claude-row-heights-3d7b6dc1.json` (geometry only).

**Not measured:** whether a message sent while part of the history is held back changes the paging; Safari and
Firefox (this record is Chrome's); a project chat; a chat of 32 messages or fewer (all of it would load at once, if the
first page is a fixed 32).

### November 2026: Experiment 1's structure captures (measured live: 8 browser × OS pairs, free test accounts, Navi 12.19 installed, checker 0.3.2, one 3-question chat at `/chat/<uuid>`, text replaced by filler, 2026-11-18/19)

**Context, shared by the November 2026 records of all five sites below.** Experiment 1 of the live test system
(DEC-065) loaded each site's test chat once in eight browsers, on the owner's MacBook Air through UTM:
- **Navi Mac VM** (macOS 26.6.2), 2026-11-18 20:51–20:59 UTC: Safari 26.6.2 + Userscripts 4.8.6, Chrome 158 +
  Tampermonkey 5.5.1, Firefox 160.0.1 + Tampermonkey 5.5.0;
- **Navi Windows VM** (Windows 11 ARM64), 22:37–22:47 UTC: Chrome 157 and Edge 157 + Tampermonkey 5.5.1, Firefox 160 +
  Tampermonkey 5.5.0;
- **Navi Linux VM** (Ubuntu 26.04 ARM), 2026-11-19 01:48–02:07 UTC: Chromium 157 + Tampermonkey 5.5.1, Firefox 160 +
  Tampermonkey 5.5.0.

Free test accounts; one test chat per site, three one-line questions and their answers, so **every turn was mounted**;
visible windows (one Safari cell's window was covered, its jump skipped); one page load per cell. At the end of each
cell, **after** its Navigate, jump and bookmark checks, the checker saved the page body with every text node replaced
by `x` (length capped at 40), every `id` and `data-acn-*` attribute dropped, and attribute values kept only for
`class`, `role`, `data-testid`, `type` and `dir`. So counts, tags, classes and attribute **names** are real; a value a
selector matches (`="true"`, `="right"`, a uuid) is tested only for presence, or through a check that passed; there is
no text, no geometry and no computed style; and the page is in its after-check state. Counts come from parsing each
capture into an element tree. Three earlier captures (a Safari session in a second macOS user on the host, checker
0.2.0, hidden tab, 2026-11-18 04:38–04:43 UTC) and seven from a stopped Linux run (2026-11-19 01:34–01:37 UTC, the
display changed mid-run) are cited only where named. Navi's results in the 40 cells are in DEC-065; the jump checks
are uncalibrated (the owner's classification, 2026-11-18). The line-by-line comparison with the CI's mock pages is
the private lab's analysis; this record keeps what the public selectors need.

**Claude, all 8 captures (and the 3 extra):** 3 questions, 3 answers, 6 rows, every count identical.

| Selector | Navi's use | Nov 2026 (8 of 8) | July 2026 record | October 2026 record |
|---|---|---|---|---|
| `[data-testid="user-message"]` | `getUserMessages` first; row model | **3** | 3, the only live link | — |
| `[data-testid="user-human-turn"]`, `.\!font-user-message` / `.font-user-message`, `[data-testid="user_message"]`, `div.bg-bg-300…` in `.items-end` | question fallbacks 2–5 | 0 each (the bubble is `bg-[var(--cds-bg-user-message)]`; `.items-end` is still there, 3) | 0, 0 (`!font-user-message` on the node), 0, the bubble `bg-bg-300` | — |
| `.font-claude-response` | `getAIMessages` first | **0** | 5, the only live link | only on a project chat's project link |
| `[data-testid="assistant-message"]` | answer fallback 4; `ciAnswerNodeInRow` first | **3** | 0 | the answer node |
| `.\!font-claude-response`, `[data-testid="ai-turn"]`, `.font-claude-message`, `[data-testid$="-turn"]` | answer fallbacks | 0 each | 0 each | — |
| `[role="feed"]` / `[data-index]` / `[aria-setsize]` / `[data-turn-key]` / `data-perf-row` | the row model, row identity | 1 / 6 / 6 / exactly 1 per row / 6 | the first three as in the virtualizer table below | as recorded (row testid, turn key five levels down) |
| `[data-autoscroll-container]` | the scroller | 1 (value blanked) | `="true"` | — |
| `data-test-render-count` | — | **0** | on the render wrapper, level 7 | — |
| `div.ProseMirror[contenteditable]` | `/commands` input | 1 (`div.tiptap.ProseMirror`, `data-testid="chat-input"` on it, inside a `fieldset`; no `textarea` anywhere) | — | — |

- **Each chain runs on one link**, as in July, with the answer side on the other link: questions on their first
  selector, answers on their fourth, after three empty queries.
- **The row, now:** `div[data-testid="transcript-row"]` > `div[role="article"]` (with `aria-setsize`, `aria-posinset`) >
  `div[data-mini-claude-message].contents` > `div[data-transcript-row]` > `div[data-user-scope]` (question) or
  `div[data-reply-scope]` (answer), the `.group.group/message-row` div > the message node. `user-message` is 9 levels
  below the row; `assistant-message` 5 (October: 5). `data-turn-key` is 5 levels below the row for both senders: on the
  question's message-row div, and on `assistant-message` itself. The feed's direct children are `p.sr-only.select-none`
  and `[data-testid="transcript-sizer"]` (with `data-rocksteady-sizer`, `data-sizer-excess`), which holds
  `transcript-spacer`, the rows, `transcript-spacer`.
- **New markup:** `data-cap-unmeasured` on rows 0 and 2, every question but the newest (absent in the 04:38 capture);
  a fold wrapper `not-print:data-[unmeasured]:max-h-[var(--user-message-fold,300px)]` + `overflow-hidden` around each
  question, then `div.cds-user-message-body` (a long question is drawn at most 300 px tall until measured; its text
  stays in the DOM); answers `assistant-message[data-is-streaming][data-cds-reply-type]` > … >
  `div[data-transcript-engine-root]` > `div.prose` > `div.standard-markdown`; per row `user-message-actions` /
  `message-actions` and a sr-only `role="status"` `failed-send-status-region` in each question row;
  `[data-testid="pane-scroller"]` (`overflow-y-auto`) above the autoscroll container, whose classes are now
  `… scroll-pt-frame-row pt-[calc(var(--frame-row-h,3rem)+0.5rem)] …` (July: `mt-12 pt-2`; Navi does not select on
  these classes: it uses `data-autoscroll-container` or walks up, as the July note advises). No dialog in any capture.
- **Between captures:** Firefox adds `data-perf-reply-text` to each answer's markdown block on macOS, on Windows and
  in the stopped Linux run, but not in the counted Linux Firefox cell: Firefox-only, not on every load. `ground-next`
  (fold wrappers) and `data-cds-ground` appear on Windows and Linux, not on macOS, which ran first; an OS difference
  and a rollout between 20:57 and 22:37 UTC both fit. The question node's `style` attribute appears wherever Navi's
  jump flashed it: Navi's own leftover (`orbFlashElement` writes `el.style`), not Claude's markup.
- **Where the CI's mocks diverge:** `claude.html` (the `npm test` entry "Claude") carries only dead fallbacks
  (`user-human-turn`, `user_message`, `font-user-message`, `assistant-turn`, `bg-bg-300`) and no row model;
  `claude-virtualized.html` (12 `npm test` entries) uses the live question node but draws answers as
  `.font-claude-response` by default, puts `!font-user-message` and `data-test-render-count` on its rows, and gets the
  live answer node, `data-turn-key` and `data-perf-row` only through switches that only the probes set
  (`answerTestid`, `turnKeys`, `perfRow`). **A green `npm test` covers the live question link, not the live answer
  link.**
- **Not testable here:** the project-link decoy (the test chat is in no project), images (none uploaded), every value
  (a uuid, `="true"`, the row total), and unmounting (all 6 rows mounted).

### October 2026: answers, rows and the project link (measured live, Chrome page realm, 2026-10-23/24)

Context: the owner's real Chrome profile, Tampermonkey, v12.12 then v12.13, a visible tab, read through the page
console; seven of the owner's chats (4 to 147 questions, three in a project). Safari and Firefox were not measured
here; the owner's console counts from them are in TROUBLESHOOTING ("Claude answer bookmarks").

| What | Live (Oct 2026) | July 2026 record below |
|---|---|---|
| Answer node | `div[data-testid="assistant-message"]` inside the row; children: `h3.sr-only.select-none` ("Claude responded: <first words>…"), the content (`.prose`), `[data-testid="message-actions"]` | `.font-claude-response` (5 live); `assistant-message` 0 |
| `.font-claude-response` | **outside every row**: in a project chat, the project's name ("Tech", "Jobs") in `div.w-0 > … > a[href="/project/<uuid>"]`, a zero-width side panel (x beyond the window); none outside projects | the answer node |
| Row | `div[data-testid="transcript-row"][data-index][data-rs-index]`, plus `data-perf-row="human"\|"assistant"`, `data-perf-row-from-tail`, `data-perf-row-streaming`, `data-last-message`; the answer node sits five levels below the row (row > 4 `div`s > `assistant-message`) | `[data-index][data-rs-index]`, no testid |
| `aria-setsize` | on a descendant of the row (74 for a 37-question chat) | the `role="article"` wrapper |
| Mount window | about 5 rows at the bottom at load, even in a 4- or 8-question chat; scrolled up, the last ~3 rows stay mounted too (`7b4e5079` at `scrollTop` 0: rows 0–7 plus 13–15; `964bf232` after 50 wheel ticks up: rows 7–15 plus 19–21) | the last ~3 rows always mounted |

- **The project link, exactly** (`9f7c3684`, v12.13): `div.font-claude-response.text-secondary-control.leading-tight`
  (with `group-hover/project:underline`). Its ancestors, innermost first:
  - `a[href="/project/019c14db…"].group/project`
  - `div.rounded-lg.border.px-3.py-4`
  - `div.mt-4`
  - `div.flex.flex-col.gap-5`
  - `div.w-0`

  It also sits inside a `div.opacity-0`. Its box is x = 1249, y = 97, 32×18, in a 1214-px-wide window. Its
  `offsetParent` is not null: it is laid out, not `display: none`, so a visibility filter on `offsetParent` would not
  exclude it.
- **The activity line.** Some answers show a line above the text ("Organizing owner tasks…", "Clarifying refund
  timelines…"), which the payload's text blocks do not hold. An answer that shows it never equals its payload text.
  Where the line sits in the tree was not measured. The sr-only `h3` is dropped by `_cleanText` [code].
  - **The text differs beyond the line too.** On rows 291 and 293 of the 147-question chat (two answers that open with
    thinking, one text block and one `.prose` each), the payload's first 120 characters appear nowhere in the
    rendered text. Full equality, the 200-character key and the 120-character prefix all fail, with the first
    difference at character 1 and 0. The last `.prose` node's text does not equal the last text block either
    [measured, Chrome page realm, v12.12].
  - **Answers with no activity line can still match.** The claim "never equals" rests on the answers measured. An
    answer with no activity line, whose text normalizes equal, still gets a uuid in code (DEC-051).
  - **Against the thinking summaries** [measured, Chrome, v12.12]: rows 289, 291 and 293 open "Organizing owner
    tasks, clea…", "Checking overlooked details…" and "Explaining how federated aut…". Only row 293's text starts with
    its thinking summary. Rows 289 and 291, with two summaries each, contain none at the start. This is consistent
    with July's finding that the line is truncated. 130 of the 147 answers carry thinking summaries.
- **The actions bar holds text that changes:** in `57549439`, `[data-testid="message-actions"]` held 11 characters on
  the last answer (row 73) and 0 on rows 67, 69 and 71 [measured, Chrome page realm, v12.13]. `_cleanText` does not
  exclude it (DEC-051 has the consequence).
- **Rows still line up with the path:** `data-index` was the path position and `data-perf-row` the path's sender on
  every row checked. That was 53 row observations over 5 scroll stops on the 147-question chat (the tail rows were
  counted at every stop, so there were fewer distinct rows), plus the 7 and 5 rows of two other chats. The question
  flags' uuids equalled the path's (16 checked, 0 mismatches).
- **What the payload holds** (`65dfa4f2`, the 147-question chat) [measured, Chrome page realm, v12.12, 2026-10-24]:
  - **Counts:** `chat_messages` 301 (every branch). The active path is 294 (147 questions and 147 answers, strictly
    alternating), with 294 well-formed, unique uuids. No answer lacks a `stop_reason`, and `aria-setsize` is 294.
  - **Text blocks:** 18 of the 147 questions have no text block; every answer has one.
  - **How answers open:** the first block is thinking in 129, text in 16, and tool_use in 2.
  - **Answer block totals:** text 153, thinking 194, tool_use 121, tool_result 121.
  - **The per-message `index` field** runs 0 → 300, strictly increasing along the path, but it is NOT the path
    position. It counts across the whole tree. Production code never reads it; never key on it.
  - **"N messages in payload"** in the console's "conversation index ready" line counts `chat_messages.length` over
    every branch, not the path. DEC-031's v12.9 "295 messages in the payload" counts the same way.
  - A smaller chat, `7b4e5079`: 18 messages, path 16 (one off-path pair).
  - **Open:** whether DEC-031's "144-question conversation" (v12.9–v12.11) is this chat three turns earlier (v12.9
    logged "144 questions (295 messages)"), or whether Navigate's count differs because it drops questions with no
    text. Both fit; neither was verified.
- **Routing** [measured, Chrome page realm, the owner's profile, read-only, 2026-10-24; the installed userscript
  version was not checked]:
  - A project's page (`/project/019c14db…`) had 30 `a[href*="/chat/"]` links, none of the form
    `/project/<id>/chat/<id>`.
  - `/project/019c14db…/chat/9f7c3684…` kept that address (no redirect), showed the title "Claude", and had 0
    `[data-testid="transcript-row"]`.

  So a chat is served at `/chat/<id>` whether or not it is in a project. Bookmarks key on that address
  (docs/BOOKMARKS.md).
- **Questions** render a multi-line message as separate blocks (`<p>`, `<ol>`/`<li>`); the list numbers are CSS, so
  `textContent` lacks them and the breaks between blocks (row 290 of the 147-question chat: 8 `<p>`, 18 `<li>`,
  2 `<ol>`). July's record below has one pre-wrap `<p>` per question.
- `getAIMessages` stops at its first matching selector across the document, so in a project chat it returns only the
  project link. v12.14's bookmarks look for answers inside rows instead (DEC-051).

### The conversation JSON names the chat's model (v12.16; measured live, Chrome, 2026-10-31)

Not DOM, but read by the same index: `GET /api/organizations/<org>/chat_conversations/<id>?tree=True&…` (the
request `ciLoadIndex` already makes) has a top-level **`model`**, the chat's model id, e.g. `claude-opus-5`,
`claude-opus-5-5`, `claude-opus-4-8`, `claude-opus-4-7`, `claude-fable-5`, `claude-sonnet-5-5`. Measured [Chrome +
Tampermonkey page realm, the owner's profile, GET reads only]: present on 60 of 60 recent conversations, equal to the
conversation list's `model` every time; no message carries a model key. The context meter's window comes from it
(DEC-056). The ids are the API's dateless form; whether a conversation switched to another model mid-way reports
the newer one was not tested (2026-10-31). **Tested 2026-11-04**, below: it does, from the next message sent.

**A model switch, measured** [Chrome + Tampermonkey (12.17, `a17413c`'s build) page realm, the owner's profile, visible
tab, a throwaway chat created for the test with the owner's OK, 2026-11-04; n=1 each: one switch with nothing sent
(read at about +2 s and four times to +30 s, then a reload) and one switch followed by a send (read every 3 s to
+26 s), both in that one chat, not repeated. Consistent with the help center (article 8664678, read 2026-11-01): a
change applies from Claude's next response]:
- **The composer's picker** is `button[data-testid="model-selector-dropdown"]` in the composer's `fieldset`, its
  `aria-label` "Model: Opus 5.5 High": a display name and an effort level, not the API id. On load it showed the
  chat's stored model on 5 of 5 chats (Opus 5.5, Opus 4.8, Fable 5, Opus 5, Sonnet 5.5); on `/new`, "Opus 5.5 High".
- **Switching in the picker and sending nothing:** the label changed at once; the page sent
  `PUT …/chat_conversations/<id>?rendering_mode=raw` (202); the stored `model` stayed `claude-opus-5-5` for 30 s
  (`updated_at` unchanged). A reload put the picker back to "Opus 5.5 High": an unsent switch lives in the page only.
- **Switching and sending:** the stored `model` read `claude-opus-4-8` within 3 s of sending. The navigator followed
  on the refetch its new-message check triggers (`[provisional]`, gmxhr 200): the meter went from "3%, ~30.0K / 1M
  tokens (est.)" to "6%, ~30.0K / 500K", logging `model=claude-opus-4-8 limit=500000 source=model`.
- Messages carry no model: 0 of 885 messages on 20 chats plus the test chat (the only "model" keys inside messages
  were `io.modelcontextprotocol/serverInfo`). Which model wrote which answer is not stored.
- The picker's "More models" lists Opus 3, which `CLAUDE_CTX_BY_MODEL` does not know (on 12.17 it would read 200K,
  "limit assumed"; since v12.18 an identified model the table lacks reads a plain 200K, DEC-060); its stored id was not
  measured.

### Compaction: claude.ai's summaries, in the data, the stream and the DOM (measured live, Chrome + Tampermonkey (12.17, `a17413c`'s build), the owner's profile, visible tab, page realm, GET reads only, 2026-11-04)

claude.ai summarizes earlier messages when a chat grows long ("automatic context management", help article 8664678).
The summaries found are recorded in the conversation JSON `ciLoadIndex` already downloads: 87 markers, all the same
shape, and 7 of the 8 chats whose estimate exceeds their window carry one (the eighth, `bfef43ad`, is one large
attachment). **Not proven** (there is no independent count to check against): that every summary leaves a marker,
and what a failed or skipped summary leaves; nor whether the marker is present on the first refetch after the
summarizing response (ROADMAP 12, "Open").

- **The data marker: `chat_messages[].compaction_summary`.** Present only on the message where a summary happened:
  87 messages in 39 of the owner's 236 chats, every one from the assistant and on the active path. Always a
  one-element array holding a text block, `{type: "text", text, citations, start_timestamp, stop_timestamp}` (`flags`
  on 40 of 87); the text is 2,185–21,835 characters. **It carries no number** (no token count before or after). All 7
  chats whose estimate exceeds their window have it (2–5 each), and so do 6 of 7 long chats under it.
  Measured with `ciLoadIndex`'s path minus its `&consistency=strong` (the reads sent
  `?tree=True&rendering_mode=messages&render_all_tools=true`), through the page's `fetch`, not the gmxhr transport;
  Phase 1 compared neither difference. On `ccf551fb` the page's own query string (with `consistency=eventual`) added no
  keys, and `rendering_mode=raw` returned fewer. The navigator's own request (`consistency=strong`, transport not
  logged) later read 3 summaries on `ccf551fb` and 1 on `0ca88a77` [12.18 live check, Chrome + Tampermonkey, served
  build `b8934332…`, visible tab, 2026-11-05]. No other field marks a summary. The 7 over-window chats against 7 long
  controls (6 of which also carry summaries): the same block types (text, thinking, tool_use, tool_result; thinking
  in 3 of 7 against 6 of 7), senders and top-level keys; stop reasons alike but for one `error` among the controls;
  settings flags differing only in mode values (`paprika_mode`, `thinking_mode`, `effort_level`, `chat_memory_mode`),
  none summary-related. A key-name scan of all 236 chats (compact, horizon, summar, context, boundary) found no other
  marker. `ciBuildIndex` ignored the key through v12.17; since v12.18 it records each entry's
  `summaryChars` and `ciCompaction()` reads them (DEC-060) [code].
- **The persisted pill:** at a past summary the page renders "Compacted conversation" in a row
  `data-item-key="<message uuid>:t2000001"`, `data-state="done"`, inside `[data-testid="assistant-message"]` of exactly
  the message carrying `compaction_summary` (checked on one over-window chat, the first of its three). `data-compaction-status` was absent
  at rest. Only mounted rows show it (Layer 4), and the label is English (Layer 1): the data is the signal.
- **The stream** [code reading of claude.ai's bundle, 3,699 chunks]: the client's event list includes
  **`compaction_status`** (`{status, message}`; any status other than `"failed"` marks the turn compacted, and it logs
  `chat.sse_compaction_status`), beside `message_limit`, `model_update`, `model_fallback` and `cache_performance`.
  `parseSSEEvent` acts on four types only (`message_start`, `content_block_delta`, `message_delta`, `message_stop`)
  and drops these silently [code]. Its values and its order against `message_start` are unmeasured live (no fixture;
  v10.9's capture predates it). It would only reach Chrome: no SSE on Firefox (DEC-020) and, inferred, Safari.
- **Strings** [code]: "Compacting…", "Compacting our conversation so we can keep chatting...", "Compaction failed",
  "Compacted conversation", "This chat can’t be compacted any further. Start a new chat to continue." The phrase
  "organizing its thoughts" is in none of the 3,699 chunks. Token counts ("Compacted session · saved {tokens}
  tokens") belong to *session* compaction, whose `CompactionDivider` (`pre_tokens`, `post_tokens`) is in the
  `anthropic.bard.api.v1alpha` schema, not the chat API (inferred from the namespace). A setting's two descriptions
  tie how often a chat is summarized to tool loading: "Chats compact less since tools aren't pre-loaded." / "Chats
  compact more often since tools are always there." (with "Sessions …" twins). Skip and failure names:
  `compaction_skipped_no_messages`, `compaction_skipped_credential_expiring`, `compaction_skipped_no_valid_horizon`,
  `compaction_rate_limited`, `compaction_failed`, `chat_stream_compaction_failed`, and the properties
  `compaction_skipped_exceeds_context_limit` and `compaction_skipped_forbidden_taint` (that read-out was truncated)
  [code reading, the same 3,699 chunks, 2026-11-04]. Which apply to chats and which to sessions was not established,
  and none was seen live.
- **Size after a summary:** not reported. An estimate from the payload (overhead + the last summary ÷ 4 + the path
  from the message before it): 154K–291K, 31–58% of the window, on the 7 over-window chats; one opus-4-7 chat reads 620K on
  this screen's estimate and about 247K (49%) from its last summary. Assumes the context is "summary + what follows".
  (The screen's 620K used a 50K project overhead; the meter itself read ~600.1K, and the count v12.18 builds is ~227K:
  the v12.18 Phase 1 table below.)
- **Where summaries happened** (the same formula, the context just before each of the 87, the window from the chat's
  current `model`): scattered, and not by today's window. February 2026: median 76K (35–160K, n=48); March: 90K and
  244K (n=2); April: median 200K (107–279K, n=21); May: median 111K (54–226K, n=8); June: median 201K (197–218K, n=6);
  October, the two on Opus 5.5 (1M): 323K and 333K. By model (window in today's table): Opus 4.6 (500K) median 93K
  (50–279K, n=57); Opus 4.7 (500K) median 183K (54–226K, n=20); Fable 5 (500K) median 201K (197–206K, n=3); Opus 4.8
  (500K) 212K (n=1); Sonnet 4.6 (500K) 35K and 50K (n=2); Opus 4.5 (200K, not in the table) 80K and 87K (n=2). Date and
  model go together in this data: Opus 4.6's 57 summaries fall 2026-02-09..04-25 and Opus 4.7's 20 fall 04-16..06-03,
  both 500K in today's table, so the shift by date may as well be a shift by model. Neither a fixed size nor a fixed
  share of today's window; the windows in force then are unknown, and so is the estimate's accuracy (ROADMAP 12, step
  2). (The screen's overhead was 50K for a chat with a `project_uuid` and 30K otherwise. The meter's
  `_estimateClaudeOverhead` uses 50K only when the URL contains `/project/`, so a project chat opened at `/chat/<id>`
  reads about 20K above the meter's formula here, as `ccf551fb` did, 620K against the meter's ~600.1K. The two Opus
  5.5 summaries were the first in their chats: 273K and 283K of history, thinking included, before that 50K.)
  More cuts of the same 87:
  - By window: 500K median 171K, interquartile range 90–202K (from a partial run: 50 of the 83 summaries on
    500K-window models, 26 of the 39 chats); 1M 323–333K (n=2); 200K 80–87K (n=2).
  - First summaries against later ones: medians 106K and 98K.
  - Thinking excluded (a partial run): medians 175K and 183K.
- **The one over-window chat without a summary**, `bfef43ad` (opus-4-5, read against an assumed 200K: 247K, 2
  messages), is one large attachment, not a summary case.
- **Finding the pill takes a sweep.** On `ccf551fb` (one visible tab; a sweep of nine fractions, 900 ms waits)
  "Compacted conversation" was found at 0.21, 0.22, 0.52 and 0.54, and not at 0.2, 0.5 or 0.76–0.8. A single read at
  0.21 right afterwards missed it (probably recycled by the virtualizer; not checked), and a 0.18–0.26 sweep first
  found it at 0.22. The third summary's pill was not found.
- **Today's figure against the context since the last summary** (v12.18 Phase 1, 2026-11-05, the same context; a replica
  of the meter's formula that reproduces its "~600.1K" on `ccf551fb` exactly: overhead from the URL, 30K on `/chat/`,
  not the chat's `project_uuid`; a message with no text block counts its attachments' bodies, as `ciExtractText`):

  | Chat | Window | Summaries | Last at | Today | After the carrier (the spec's text) | With the carrier and its question (built) |
  |---|---|---|---|---|---|---|
  | 23f0a483 | 500K | 3 | Q#183/240 | 773.1K | 258K (52%) | 264K (53%) |
  | e7bb2a99 | 500K | 3 | Q#115/159 | 724.3K | 206K (41%) | 215K (43%) |
  | f22c4865 | 500K | 5 | Q#116/132 | 696.9K | 127K (25%) | 134K (27%) |
  | b3c603a4 | 500K | 3 | Q#105/149 | 690.1K | 260K (52%) | 271K (54%) |
  | c90ff09f | 500K | 3 | Q#113/153 | 662.7K | 201K (40%) | 208K (42%) |
  | ccf551fb | 500K | 3 | Q#72/90 | 600.1K | 191K (38%) | 227K (45%) |
  | 3de6c5a9 | 500K | 2 | Q#52/89 | 487.9K | 185K (37%) | — |

  The question that triggered a summary and the answer that carries it stay in the context after it: the owner chose
  to count them (2026-11-05). The 2026-11-04 screen above used the chat's `project_uuid` for the overhead (50K), which
  is why it put `ccf551fb` at 620K and `3de6c5a9` over its window. "Last at" is the first question after the
  carrier; the built count starts one question earlier, at the question that triggered the summary, which is where
  Navigate draws its divider (`ccf551fb`: the divider before Q#71, Q#1–70 tagged, live on 12.18, 2026-11-05).

### Images and full text for v12.17's features (measured live, Chrome + Tampermonkey (12.16 installed), the owner's profile, visible tab, page realm, 2026-11-01)

- **Images** are `files` entries on their message with `file_kind: "image"`, each with `preview_asset.url` and
  `thumbnail_asset.url` (`/api/<org>/files/<id>/preview|thumbnail`, same origin): 7 of 7 on the 147-question chat
  (`65dfa4f2`), on Q106–Q139. The page's own files panel loads every one of them (7 `<img>` with `/preview`, none
  inside a `[data-index]` row), which is why v12.16's document-wide gallery listed all 7, as "Upload" with no link to
  a message. A PDF (`file_kind: "document"`) has a `thumbnail_asset` too, and the panel shows it.
- Search, Export and Summary were already complete from the index on 12.16: an early question's and an early
  answer's word found from the bottom; Export 294 of 294 messages; Summary 294.
- A word that appears only inside a link's URL (`app2.greenhouse.io/...`) is not visible text, so Search does not
  find it, correctly.

### v12.0 selector drift (measured live, Jul 26 2026)

The structure documented for v11.x below is **stale**. What changed:

| Selector | v11.x role | Jul 2026 live count |
|---|---|---|
| `[data-testid="user-human-turn"]` | primary | **0** — removed from the turn wrapper |
| `[data-testid="user-message"]` | fallback ("not present in current DOM") | **3** — now the only live user selector |
| `.font-user-message` | fallback | **0** — class is now `!font-user-message` |
| `[data-testid="user_message"]` | fallback | **0** |
| `.font-claude-response` | AI primary | **5** — only live AI selector |
| `[data-testid="ai-turn"]` / `assistant-message` / `.font-claude-message` | AI fallbacks | **0** |
| `[data-testid$="-turn"]` | AI last resort | **0** |

Three things worth internalising:

1. **`data-testid="user-message"` moved.** It used to be a wrapper-level attribute; it now sits on the **inner content node** (old element J). Anything treating the returned element as a *turn* — bookmark icon placement, `getMessageContext`, scroll targets — is now operating on a different node than v11.x assumed. Its `textContent` is clean (no sr-only label, no doubling).
2. **`.font-user-message` → `!font-user-message`.** Tailwind's important prefix. A plain `.font-user-message` selector cannot match it; the escaped form `.\!font-user-message` is required.
3. **Both chains were down to a single working link.** The fallback chains had been silently absorbing this the whole time.

### Virtualizer metadata — the basis for jump-to-message (v12.0)

Claude's virtualizer identifies itself as **rocksteady** and publishes positional metadata
on every rendered row. This is what makes DOM→conversation mapping possible **without text
matching**, which matters because text matching already caused one CRITICAL in v12.0 (the
script's own injected bookmark icon contaminating `textContent`).

| Attribute | Where | Value / meaning |
|---|---|---|
| `data-index`, `data-rs-index` | turn wrapper (9 levels above the message node) | contiguous, **0-based**, covers **both senders** — it indexes MESSAGES, not turns |
| `aria-posinset`, `aria-setsize` | `role="article"` wrapper (level 8) | 1-based position / total row count (`aria-posinset === data-index + 1`) |
| `role="feed"` | the list (level 11) | the virtualized region |
| `data-rocksteady-sizer`, `data-sizer-excess` | sizer (level 10) | virtualizer internals |
| `data-autoscroll-container="true"` | scroller (level 15) | **stable selector for the scroll container** |
| `data-test-render-count` | render wrapper (level 7) | render bookkeeping |

There is **no message uuid anywhere in the DOM** — a full attribute scan of mounted rows,
all ancestors and all descendants returned zero matches against the API's message uuids.
`data-index` is the only stable identifier available.

**Contradicted 2026-10-24; both results stand in their contexts (DEC-023's addendum).** The July scan above recorded
no browser or realm. In October [measured live, Chrome + Tampermonkey page realm, the owner's profile, v12.14, one
147-question chat (`65dfa4f2`), at rest]: every `[data-index]` row has a descendant `[data-turn-key]`, five levels
down, equal to the uuid of `path[data-index]` (294 of 294 rows, both senders), and `data-perf-row` names the sender
(294 of 294); `data-perf-row-streaming` is "false" at rest; `[data-item-key]` on answer rows is never the uuid. v12.15
identifies rows by that key (DEC-054).

**Alignment is NOT assumed.** `aria-setsize` reported 294 while the API active path had 295
entries, i.e. one leading message is never rendered. The measured offset was +1, but from a
single matched row — so production re-derives it on every jump from every mounted user row
and refuses to convert when they disagree. Do not hardcode it.

**Corrected 2026-10-24: the non-rendered message is not a leading one.** The July record above is conversation
`b3c603a4` (the code's comment at the offset sweep names it). Read again through the API in October [Chrome page
realm, the owner's profile, 2026-10-24]: its active path now holds 299 entries (149 questions, the conversation has
grown), the first is a question, and the only answer without a `stop_reason` is at path index 199, as the
predicate's comment in the code says. So the offset is 0 before that entry and +1 after it; the "+1" July measured
came from a row after it. A different 147-question chat measured in October (`65dfa4f2`) has 294 entries, none
without a `stop_reason`, `aria-setsize` 294 and offset 0: not a conflict with July, two conversations. The code
derives the offset either way.

**The mounted set is NON-CONTIGUOUS.** The last ~3 rows stay mounted at *every* scroll
position. At `scrollTop = 0` the mounted set was `[0,1,2,3,291,292,293]`. Any "is my target
mounted?" check must use the cluster nearest the scroll position and exclude that tail —
plain set membership reports a false hit for tail indices from anywhere in the conversation.

**`scrollHeight` is not stable.** Measured across a scroll sweep it moved 387,132 → 375,082
(12,050 px / 3.21%), decreasing monotonically as the virtualizer measures real row heights.
That is ~9–10 messages of error, so any absolute pixel target computed once goes stale.

**"Load earlier messages" is not a pagination gate.** It is a `BUTTON` with class
`sr-only select-none`, 1×1 px, positioned off-screen — a keyboard affordance. All rows are
in the virtualizer from load: a single jump from the bottom to offset 0 mounted index 0 and
`aria-setsize` did not change.

**Contradicted 2026-12-29; both results stand in their contexts.** On the owner's 140-question chat `3d7b6dc1`
[Chrome + Tampermonkey, the owner's profile, visible tab, Navi 12.22 installed] the page held only the newest 32
messages at load (`aria-setsize` 32) and paged the rest in from the top, renumbering every row ("December 2026",
above). The July record was another chat, five months earlier; the December behaviour is the one Navi now handles
(DEC-075).

**Imperative API:** none for indexing. The container's React ref exposes
`getScrollContainer`, `scrollToBottom`, `setPinToBottom`, `isPinned`, `getLastUserInputAt`,
`markUserInput` — an autoscroll/pin controller. Do not couple to it: the component is
minified to `Oj` and renames every deploy.

### Current structure (Jul 2026, live)

```
A: div.overflow-y-auto.overflow-x-hidden.[scrollbar-gutter:stable].mt-12.pt-2.flex-1  (scroll container)
   └─ measured: scrollHeight 124064 / clientHeight 746 (166x) — full height reserved via spacers
  C: div.mb-1.group                                    (turn wrapper — NO data-testid any more)
    D: div.flex.flex-col.items-end.gap-1               (alignment — items-end for user)
      E: div.group.relative.inline-flex.gap-2.bg-bg-300.rounded-xl   (bubble — note bg-bg-300, not bg-bg-200)
        F: div.flex.flex-row.gap-2.relative
          G: div.flex-1
            H: div[data-testid="user-message"].font-large.!font-user-message.py-0.5.grid.grid-cols-1.gap-2   (OUR TARGET)
              I: p.whitespace-pre-wrap.break-words     (actual text)
```

Assistant turns: `div.font-claude-response`, left-aligned (`items-start`).

**Scroll container:** locate it by walking up from a mounted message for the first ancestor with computed `overflowY` of `auto`/`scroll` **and** `scrollHeight > clientHeight`, guarded by `clientHeight > innerHeight * 0.4` and `scrollHeight > clientHeight * 1.5`. Do **not** select on its class string — it has already changed once (`overflow-y-scroll` → `overflow-y-auto`, `pt-6` → `mt-12 pt-2`). The guard matters because code blocks and tables inside messages are themselves `overflow: auto`.

**`window.scrollY` is always `0`** — the conversation scrolls in the inner container, not the window.

**Driving the virtualizer: reposition ONLY. Do NOT dispatch a synthetic `scroll` event.**

An earlier revision of this file said the opposite. It was wrong twice over — see DEC-024.

| Approach | Result |
|---|---|
| `scrollTo({top})` alone | drift **exactly −360 px** across three identical runs; cluster lands where expected |
| `scrollTo({top})` + dispatched `scroll` | drift −2784 / −6249 / −6249 px, and **cluster identity moves ~6 rows** past the ±5 tolerance — a real, reproducible overshoot |

Dispatching makes the app run its own scroll handling, which triggers an extra
height-measurement pass and shifts the coordinate system mid-jump.

The old justification ("`scrollTop` alone did not remount on Chromium") came from a
measurement taken in a **hidden window**, where rAF is throttled and the virtualizer does
not run at all. `CLAUDE.md`'s measurement-context table lists it as a corrected finding.

**There is no pin/autoscroll interference.** A probe once reported "DISPATCH HARMFUL —
pin/autoscroll", but `scrollTop` and cluster identity were static across all eight samples
over 3.2 s, the drift was *negative* (away from the bottom; a pin pulls toward it), and
`SNAPPED_BACK_TO_BOTTOM` was false every time. Do not build a pin-interference abort.

| Condition | `scrollTop = x` alone | `scrollTo()` + dispatched `scroll` |
|---|---|---|
| Chromium, DevTools console (page realm) | ❌ no remount after 3 s | ✅ |
| Firefox, Tampermonkey sandbox | ✅ remounted | ✅ |

An earlier revision of this file stated flatly that `scrollTop` alone never works. Probe B disproved that on Firefox. The discrepancy is unresolved — it may be engine-, timing-, or warm-up-related — so do not rely on either mechanism alone.

**Realm safety:** verified from inside the Tampermonkey sandbox on Firefox (`exportFunction` present). Sandbox-created `Event` and `WheelEvent` both work; `unsafeWindow`-constructed events are **not** required. This is not a DEC-019/DEC-020-class boundary.

---

### Historical: v11.x structure (superseded — kept for context)

**Inspected:** Feb 16, 2026

### Real DOM Structure (A→K nesting)

```
A: div.overflow-y-scroll.overflow-x-hidden.pt-6.flex-1  (scroll container)
  B: div.mx-auto.font-size-full.max-w-3xl.flex-col.md:px-2
    C: div.flex-1.flex.px-4.max-w-3xl.mx-auto.w-full.pt-1
      D: div[data-test-render-count]  (render wrapper)
      E: div[data-testid="user-human-turn"].mb-1.mt-6.group  (message group — OUR PRIMARY TARGET)
        F: div.flex.flex-col.items-end.gap-1  (alignment — items-end for user)
          G: div.group.relative.inline-flex.gap-2.bg-bg-300.rounded-xl.pl-2.5.py-2.5.break-words.text-text-100.transition-all.max-w-[75ch].max-w-[85%]  (bubble)
            H: div.flex.flex-row.gap-2.relative
              I: div.flex-1
                J: div.font-large.font-user-message.grid.grid-cols-1.gap-2.py-0.5[data-testid="user_message"]  (text container — fallback targets)
                  K: <p class="whitespace-pre-wrap break-words">actual text</p>
          L: div.absolute.bottom-0.left-0.right-0.h-12.bg-gradient-to-t  (gradient overlay for "Show more")
```

AI messages use `items-start` (left-aligned), no `bg-bg-300`, `data-testid="assistant-turn"`.

### Notes
- Both Claude Chat and Claude Code Web share the same hostname (`claude.ai`), differentiated by path
- `data-testid="user-human-turn"` is the primary target (element E)
- `.font-user-message` class lives deeper at element J (fallback)
- `data-testid="user_message"` (underscore) also exists at J as additional fallback

### Debugging History
- v7.7 (Feb 16, 2026): Rebuilt mock from live DevTools screenshot. Real structure has 11-level nesting with render-count wrappers, bg-bg-300 bubble, font-user-message grid, and gradient overlays.

---

## ChatGPT

### November 2026: Experiment 1's structure captures (measured live: 8 browser × OS pairs, free test accounts, Navi 12.19 installed, checker 0.3.2, one 3-question chat at `/c/<uuid>`, text replaced by filler, 2026-11-18/19)

Context: Claude's November 2026 record above (machines, versions, times, what a capture keeps). 8 counted captures,
plus 2 from the stopped Linux run where named.

**The October 2026 chain below still holds, in order, in all 8**, with more wrapper layers between its levels.
Levels above the first bubble: `:user` unit 2, `data-chatgpt-search-unit-key` wrapper 3, `data-talvt-turn-state` 6,
`data-content-search-turn-key` 8, `data-turn-key` 9, `data-measured-turn` 10 (new), selection target 14,
navigation-content 15, the `role="region"` timeline 17, `main` 34.

| Selector | Navi's use | Nov 2026 (8 of 8) |
|---|---|---|
| `[data-app-action-timeline-scroll][role="region"]` | the scope of every query | 1, `role="region"`; no hidden `role="presentation"` copy at rest (the October note puts it during a navigation) |
| `[data-user-message-bubble="true"]` | questions | 3, all inside the region (value blanked; the checker's bookmark step found Q1 by this exact selector in 8 of 8) |
| `[data-content-search-unit-key$=":user"]` | question fallback | the attribute is on 6 elements: 3 hold a bubble, 3 are answer blocks (suffix untestable) |
| `[data-content-search-unit-key$=":assistant"]`, outermost | answers | 3: **one** element per turn carrying `data-content-search-unit-key`, `data-chatgpt-search-unit-key` and `data-chatgpt-search-message-ids`, holding `[data-response-body]` (the shape the 2026-11-05 "fallback turn" record below measured on one turn, here on every turn) |
| `[data-turn-key]` | the turn's identity | 3, each holding 1 bubble and 1 answer block (values blanked; Q1's flag was keyed in 8 of 8, which needs a uuid there) |
| `[data-message-author-role]`, `.markdown.prose`, `div.self-end.bg-token-bg-tertiary` | legacy fallbacks | 0 each |
| `#prompt-textarea` and the other composer selectors | `/commands` input | no `textarea` at all; one `div.ProseMirror[contenteditable][role="textbox"][data-composer-markdown]` inside the region's footer; ids are dropped, so `#prompt-textarea` is **untested** |

- **Signs of a virtual list (none in any mock):** `div[data-measured-turn]` wraps every turn except the newest (2 of 3),
  and every `[data-turn-key]` carries the class `[&_[data-virtualized-turn-content]]:[content-visibility:visible]`
  (no element carries `data-virtualized-turn-content` itself). A 3-question chat cannot show whether turns are
  removed; the October windowing record stands.
- **Other new markup:** `h4[data-conversation-role].sr-only` for each question ("You said:" by its filler length 9) and
  each answer ("ChatGPT said:", 13); `span[hidden][data-chatgpt-agent-turn-start]` before each answer;
  `data-user-message-has-prompt` on each bubble; `[data-search-result-target]` around each question's text; a date
  divider `div[role="separator"]` > `time` in the first turn only; the composer, a disclaimer and a
  `group/scroll-to-bottom` button inside the scroll area. Bubbles are `.bg-user-message.text-user-message`.
- **Two answer renderers.** macOS and Windows (6 of 6): `.MarkdownRoot-*` >
  `div[data-dil-source-message-id][data-chatgpt-copy-reference][data-markdown-copy]` > … >
  `div.DilRenderer-*[data-dil-response][data-dil-message-id]` > `p.TextBase-*`. Linux (2 of 2, and both stopped-run
  captures): `.MarkdownRoot-*` > `p.Paragraph-*` > `span` / `strong`, with no `DilRenderer` and no `data-dil-*`. Navi
  reads neither (its answer is the outermost unit above). Whether OS, build or time (Linux ran 3–5 h later) decides it
  is unknown.
- **A lead on the refused jumps, not a proven cause.** An invisible 1-pixel
  `div[aria-hidden].pointer-events-none.-mb-px.h-px.w-full.opacity-0` ends each turn's `[data-talvt-turn-state]` group
  (3 per capture) in exactly the 5 cells where Navi refused the jump with "That message is not currently rendered"
  (macOS Safari and Firefox, Windows Chrome and Edge, Linux Firefox), and is absent in the 3 counted cells where the
  jump moved the page (macOS Chrome, which flashed Q1 but settled 9 px above the view; Windows Firefox and Linux
  Chromium, landed) and in the stopped run's 2 (both landed). The bubble's `style` attribute is present in exactly
  those other 5: Navi's flash leftover. Captures are taken after the jump, so the element may cause the refusal or
  follow from the page not having moved; one load per cell. A capture before the jump would separate the two.
- **Browser extras outside the conversation:** `focusgroup` / `interestfor` attributes in every Chromium-family
  capture; a voice-orb canvas in macOS Chrome, Windows Chrome and Edge but not Linux Chromium; `role="tooltip"` hints
  in Firefox and Safari; a hidden, inert "quick chat" `section[role="dialog"]` everywhere; no visible banner or dialog.
- **Where the CI's mocks diverge:** `chatgpt.html` (`npm test`, `/c/test`) still draws answers the February way below
  (`article` > `[data-message-author-role="assistant"]` > `.markdown.prose`, outside the turns), so `npm test` meets
  answers only through the legacy fallback; and `/c/test` is not a uuid, so the index adapter does not start there
  [code: `ixGptPathId`]. `chatgpt-windowed.html` (probes) wraps the scroll area in the navigation-content element
  (live: the other way round), leaves `data-content-search-unit-key` off the answer in its default and jump modes, and
  splits the answer's markers over two nested elements in its bookmark mode (live: one element). **A green `npm test`
  covers the live question path, not the live answer path or the adapter.**

### Current structure (Oct 2026 app shell; measured live, Chrome, page realm, 2026-10-23)

**Selector (v12.10):** `[data-user-message-bubble="true"]`, then `[data-content-search-unit-key$=":user"]`,
both **scoped to `[data-app-action-timeline-scroll][role="region"]`**. The legacy selectors below match
nothing on the live site (0 of 10) and stay as harmless fallbacks. **The full list comes from the API**
(`/backend-api/conversation/<id>`, DEC-046); the DOM is the fallback.

User bubble, inner → outer (relevant attributes only):

```
div[data-user-message-bubble="true"]
div[data-content-search-unit-key="fallback-turn-N:0:user"]
div[data-chatgpt-search-unit-key="fallback-turn-N:0:user"][data-chatgpt-search-message-ids="<message-id>"]
div[data-talvt-turn-state="complete"]                        (fragile: do not use)
div[data-content-search-turn-key="fallback-turn-N"]
div[data-turn-key="<message-id>"]                            = the API node id: THE identity
div[data-chatgpt-conversation-selection-target="<conversation-id>"][data-thread-find-target="conversation"]
div[data-mcp-app-portal-target="true"][data-thread-user-message-navigation-content="true"]
div[data-app-action-timeline-scroll][role="region"]          THE scroller (overflow-y: auto)
main[data-codex-history-swipe-page="true"][data-app-shell-main-surface="browser"]
```

- **`data-content-search-turn-key` is not a reliable position.** While the page loaded it was
  window-relative (`fallback-turn-0` on question 5); after loading it equalled the 0-based position. Use
  `data-turn-key` against the index.
- **The `fallback-turn-N` prefix does not mark a fallback turn.** Every unit's `data-content-search-unit-key` /
  `data-chatgpt-search-unit-key`, and every `data-content-search-turn-key`, can read `fallback-turn-N…` on ordinary
  turns too (live on `69a0c6f8` on 12.17, 2026-11-05: uuid turns carried `fallback-turn-1`…`4`). Only a
  `data-turn-key` that is not a message id (`fallback-turn-0`) marks the wrapper that shows a turn's node on its own.
  To find a unit's turn, use its nearest `[data-turn-key]`. (v12.18's `check-gpt-fallback` F1 selected on the prefix
  and was INVALID on both builds until it did this, 2026-11-05.)
- **A hidden second timeline** (`role="presentation"`, every bubble 0×0) sits beside the real one during a
  navigation, doubling every unscoped count. Scope to `role="region"`.
- **Windowing:** 4–7 user turns mounted. Turn 0 mounted only after `scrollTop = 0` was set more than once,
  because the page re-estimates heights as it goes.

**Answers and bookmarks (v12.15; measured live, Chrome + Tampermonkey page realm, the owner's profile, 2026-10-24/25;
DEC-052, DEC-053):**
- Each `[data-turn-key]` turn holds its question **and** its answer unit, `[data-content-search-unit-key$=":assistant"]`.
  The unit's `data-chatgpt-search-message-ids` lists one id twice: the turn's final visible text node in the API
  mapping, never thoughts, a reasoning recap, code or a tool call (10 of 10 turns over two chats, one with 22
  assistant nodes in a turn). That id is the answer's bookmark key; the turn's `data-turn-key` is the question's.
- The February answer selectors (`[data-message-author-role="assistant"]`, `.markdown.prose`) match 0 nodes.
- Nodes are replaced, not recycled.
- Scrolling up prepends older turns with no reserved height, which moves everything below by the new turn's height
  (`scrollHeight` 40818 → 44784 in one prepend); a smooth scroll in progress ends far from its target.
- No visible native "jump between your messages" control was found (`data-thread-user-message-navigation-content`
  exists on one container; buttons read only Copy, Edit and Scroll to bottom). Reported, not acted on.
- Hashed classes (`block-…`) and `data-talvt-*` are unstable; do not select on them.

### History paging, answers and images (v12.17; measured live, Chrome + Tampermonkey (12.16 installed), the owner's profile, visible tab, page realm, 2026-11-01)

- **Paging.** A chat loads its newest ~10 turns; each time the view reaches the top, 5 older ones arrive, 734–1,089 ms
  later, with `scrollTop` re-anchored (to about 1,460). A 49-question project chat (`69a0c6f8`) took 9 pages, 10.6 s,
  to its start: `scrollHeight` 13,647 → 24,066 → … → 135,879, and every loaded turn keeps its height while about 5
  stay mounted. A 24-question chat (`69a1e127`) needs 5 pages. This is what made v12.16's jump to Q15 of 49 toast
  2 of 2 from a fresh load (DEC-059).
- **A page can arrive with its turns unmounted** [inferred from a live failure, same context, build `4f33990`,
  2026-11-02; the mounted set during the wait was not traced]. The view is re-anchored on what it showed, so after a
  page it sits below the top while only ~5 turns are mounted; the new turns above need not be among them. Measured:
  a jump that counted a page only when an older turn mounted stopped waiting, and Q15 of 49 toasted 1 of 2; counting
  the view leaving the top as a page too (`c88ed1c`) landed 2 of 2, then once more on `a17413c`. The ChatGPT mock
  mounts each page's turns, so it does not model this.
- **Answers.** v12.16's answer selectors (`[data-message-author-role]`, `.markdown.prose`) matched **0** nodes with 10
  answer units mounted. The answer is the outermost `[data-content-search-unit-key$=":assistant"]` of the visible
  timeline. A turn with two shown text nodes can render the first as a turn of its own with no question
  (`data-turn-key="fallback-turn-0"`, Q45 of the 49-question chat): that unit names the first node's id, not the
  turn's last. **Re-measured 2026-11-05** (below, "A fallback turn, re-measured"): on that chat the turn now has one
  shown text node, so the unit names the turn's only node, the index's key.
- **Images** are content parts `{ content_type: "image_asset_pointer", asset_pointer: "sediment://file_…" }` with no
  URL; the message's `metadata.attachments` names each by id (3 of 3: `name`, `mime_type`, `width`, `height`). The
  page shows a mounted turn's images as `blob:https://chatgpt.com/<id>` URLs it made itself, and loads none of a turn
  that is not mounted. A URL for an unmounted image would need `/backend-api/files/download/<id>` (a signed link): a
  new request, which the owner declined (DEC-059).

### Context windows, models and summaries (measured live, Chrome + Tampermonkey (12.17, `a17413c`'s build), the owner's profile, signed in, visible tab, page realm, GET reads only, 2026-11-04)

- **Code search** (234 chunks from `cdn.oaistatic.com`, 27.2 MB, crawled from `chatgpt.com/`, the new-chat page rather
  than a `/c/<id>` conversation, following every referenced `.js` from 78 seeds to an empty queue. Chat code was
  reached: `model_slug` ×190, `is_visually_hidden_from_conversation` ×47. But the literal `backend-api/conversation`
  had 0 hits, so the conversation request's own code was not seen, or it builds its path at run time; the
  120-conversation data check below is what carries the finding). Compaction strings exist ("Context
  compacted", "Context automatically compacted", "Compacting context", "Compaction interrupted", "Context may
  automatically compact."), but under i18n ids `localConversation.*`, beside "Optimized the conversation" and
  "Can't steer while compacting": an agent surface (Codex or the desktop agent; inferred from the namespace), not a
  chatgpt.com chat. `async_compaction`, `compaction_generation` and `showContextWindowUsage` sit in multi-agent and
  Codex chunks. The one chat-side candidate, `is_context_truncation_continuation`, is a field of the completion
  request beside `branching_from_conversation_id` / `branching_from_message_id`: a branch continuation, not a summary.
  Chat-side context strings found: "Message is too long".
- **Data** (`/backend-api/conversation/<id>`, the adapter's endpoint, the 120 most recently updated of the owner's 299
  conversations, 3,217 nodes). The role and content-type counts come from the run's first 47 conversations (1,565
  nodes; the final totals were not read out): roles user 484, assistant 772, tool 262; content types text 1,174,
  super_widget 123, thoughts 82, reasoning_recap 82, multimodal_text 31, code 10, execution_output 10,
  tether_browsing_display 5, system_error 1. Over all 120: **no node** had
  `is_visually_hidden_from_conversation` set, and no metadata key names a summary. Every conversation has top-level
  `context_truncation_continuation` and `context_scopes`: `null` on all 27 checked, the longest included (130
  questions, `gpt-4o`). (This line read "25" until 2026-11-05: the check was announced for 25 chats, and its result
  was `{"ctc":{"null":27},"scopes":{"null":27}}`.)
- **The model is per message:** `metadata.model_slug` on assistant messages (`gpt-4o`, `o3`, `gpt-5`, `gpt-5-1`,
  `gpt-5-2`, `gpt-5-2-thinking`, `gpt-5-4-thinking`, `gpt-6`, …), with the conversation's `default_model_slug`; 13 of
  120 conversations carry more than one slug. Unlike Claude, a mid-chat switch is recorded.
- **Published windows:** https://chatgpt.com/pricing/ (read live 2026-11-04) gives them per plan and mode, not per
  model: GPT Instant 27K / 54K / 54K / 128K and GPT Reasoning "Varies" / 256K / 256K / 400K for Free / Go / Plus /
  Pro, with the note that the part available for user input is smaller (system instructions and tools share it).
  A web search's summary (not read directly) attributed older figures to https://openai.com/chatgpt/pricing/
  (16K / 32K / 128K and 196K); third-party guides disagree by date. The plan is not in the conversation JSON (not
  looked for further).
- **Finding:** no summary mechanism for chats in the loaded code and no marker in the owner's chats; what ChatGPT does
  past the window is invisible to the page.

### Models by mode, and a fallback turn re-measured (v12.18 Phase 1; measured live, Chrome + Tampermonkey (12.17, `a17413c`'s build), the owner's profile, signed in, visible tab, page realm, GET reads only, 2026-11-05)

- **`metadata.model_slug` by mode**, over the final answers (author `assistant`, content `text` or `multimodal_text`,
  recipient `all`) of 196 of the owner's 299 conversations (the other 103 returned no `mapping`; not looked into).
  "Thoughts" is the share of answers whose turn has a `thoughts` or `reasoning_recap` node before the answer. No
  metadata key names a mode: the only mode-like keys are `model_slug`, `default_model_slug`, `model_switcher_deny`.

  | Slug | Answers | Chats | Thoughts | Seen | Mode (owner, 2026-11-05) |
  |---|---|---|---|---|---|
  | `gpt-4o` | 601 | 77 | 5% | 2024-05..2025-07 | Instant |
  | `gpt-4` | 158 | 30 | 0% | 2024-03..2024-05 | Instant |
  | `gpt-5-1` | 118 | 21 | 2% | 2025-11..2025-12 | Instant |
  | `gpt-5` | 81 | 19 | 0% | 2025-09..2025-11 | Instant |
  | `gpt-5-2` | 69 | 13 | 1% | 2025-12..2026-02 | Instant |
  | `gpt-5-3` | 3 | 2 | 0% | 2026-03 | Instant |
  | `gpt-6` | 1 | 1 | 0% | 2026-10 | Instant (the owner's call on one answer) |
  | `gpt-5-2-thinking` | 58 | 4 | 98% | 2026-02 | Thinking |
  | `gpt-5-4-thinking` | 25 | 5 | 100% | 2026-03..2026-04 | Thinking |
  | `gpt-5-thinking` | 15 | 2 | 100% | 2025-09 | Thinking |
  | `gpt-5-1-thinking` | 5 | 5 | 100% | 2025-11..2025-12 | Thinking |
  | `o3` | 38 | 6 | 100% | 2025-04..2025-05 | Thinking |
  | `o3-mini-high` | 31 | 6 | 19% | 2025-02..2025-06 | Thinking (by name) |
  | `o1-preview` / `o1` | 58 / 7 | 16 / 3 | 0% | 2024-09..2025-01 | Thinking (by name: they showed no thoughts) |
  | `text-davinci-002-render-sha`, none | 32, 2 | 1, 2 | — | 2024-02; 2025-03..2026-02 | unknown |

- **A fallback turn, re-measured.** On the 49-question chat (`69a0c6f8`), Q45's answer is mounted as a turn of its
  own while Q45's own turn is not: `[data-turn-key="fallback-turn-0"]` > `[data-content-search-turn-key="fallback-turn-0"]`
  > `div` > `[data-talvt-turn-state="complete"]` > ONE element carrying `data-content-search-unit-key` and
  `data-chatgpt-search-unit-key` (both `fallback-turn-0:1:assistant`) and `data-chatgpt-search-message-ids` (the node's
  id, twice); no user bubble; 4,325 characters. Two such wrappers in `main` (the same unit twice); the other 8 mounted
  turns kept uuid `data-turn-key`s. The turn's data now reads question → `thoughts` → `reasoning_recap` → ONE shown text
  node (4,497 characters) → Q46: the unit names the turn's only node, which is the index's key, and the navigator's
  flag there carried that key. **The 2026-11-01 case (the unit naming a first node the index does not key) did not
  reproduce on this chat today**; both results stand, each in its context. v12.18 keeps the fix for the two-node case
  (`_bmIxCanon`, `_bmSyncFlags`, `_bmIxCanonicalize`) and gates it on a mock of today's wrapper holding a two-node turn.
- **How many copies are mounted varies between loads.** On 12.18 [Chrome + Tampermonkey, the owner's profile, visible
  tab, served build `b8934332…`, 2026-11-05 16:58 UTC] the same chat was opened the same way (a Navigate click on Q45,
  then 9 s), and `main [data-turn-key^="fallback-turn"]` matched ONE wrapper, its flag unlit. 12.17's read at 04:55
  UTC matched two. n=1 each, and both results stand. The mock covers both: `fallbackCopies` defaults to 1, and
  `check-gpt-fallback` sets 2.

### Historical: Feb 2026 structure (superseded)

**Inspected:** Feb 16, 2026 (live site)
**Selector:** `[data-message-author-role]` filtered by value `=== 'user'`

### Real DOM Structure (A→K nesting)

```
A: article[data-testid="conversation-turn-N"][data-turn="user"][data-turn-id="{uuid}"][data-scroll-anchor="false"]  (turn wrapper)
  B: h5.sr-only  "You said:"
  C: div.text-base.my-auto.mx-auto.pt-12
    D: div[--thread-content-max-width:48rem].relative.flex.w-full.min-w-0.flex-col
      E: div.flex.max-w-full.flex-col.group
        F: div.min-h-8.text-message.relative.flex.w-full.flex-col.items-end[data-message-author-role="user"][data-message-id="{uuid}"]  (OUR TARGET)
          G: div.flex.w-full.flex-col.gap-1.empty:hidden.items-end
            H: div.user-message-bubble-color.corner-superellipse.relative.max-w-[var(--user-chat-width,70%)]  (bubble)
              I: div.whitespace-pre-wrap
                J: div  (text content)
          K: div.z-0.flex.justify-end  (action buttons)
  L: span.sr-only  (screen reader content)
```

AI messages use `article[data-turn="assistant"]`, `data-message-author-role="assistant"`, `items-start`, `h5.sr-only "ChatGPT said:"`.

### Notes
- `data-message-author-role` has values `"user"`, `"assistant"`, `"system"`
- Both ChatGPT Chat and Codex Web share the same hostname (`chatgpt.com`), differentiated by path
- User bubble has `.user-message-bubble-color.corner-superellipse` (superellipse border shape)
- `article` elements wrap each conversation turn with sequential `data-testid="conversation-turn-N"`

### Debugging History
- v7.7 (Feb 16, 2026): Rebuilt mock from live DevTools screenshot. Real structure uses article turn wrappers, sr-only headings, thread-content-max-width CSS variables, superellipse bubble corners, and items-end alignment.

---

## Grok

**Inspected:** Feb 16, 2026 (live site); structure re-read from captures Nov 18–19 and Nov 30, 2026 (below)
**Selector (v12.21):** questions `[data-testid="user-message"]`, text from its `[data-bubble-text]`; answers
`[data-testid="assistant-message"]`; `textExclude` `[data-no-copy], [role="toolbar"]`. Fallback: `div.message-bubble`
filtered by class containing `user`/`human`, or parent class, or even index

### December 2026: `div.message-bubble` is gone (the live test pipeline's structure capture, Chrome on macOS, Navi 12.20, the 3-question test chat, text replaced by filler, 2026-11-30)

- No element has the class `message-bubble` any more; the bubbles carry a `data-message-bubble` attribute instead. Every
  Grok selector of v12.20 matched 0, so Navigate listed 0 of 3 questions (all 6 browsers of the 2026-12-01 session).
- The test hooks of November are unchanged: `[data-testid="user-message"]` / `"assistant-message"` articles (3 / 3),
  `[data-user-message-row]`, `span[data-bubble-text]` in each question, `[data-response-markdown]` in each answer, the
  toolbar `[data-testid="user-message-actions"]` inside the question article, and a hidden `h2[data-no-copy]` label in
  each article (its class is generated now, so `_isSrOnlyClassList` cannot see it). A
  `[data-testid="response-footer-actions"]` toolbar follows each answer's markdown (inside the answer article or beside
  it: not read from the capture); both toolbars hold a `role="toolbar"` element (also in a Windows Chrome capture).
- v12.21 reads those hooks first; the mock `grok.html` now has this markup.

### November 2026: Experiment 1's structure captures (measured live: 8 browser × OS pairs, free test accounts, Navi 12.19 installed, checker 0.3.2, one 3-question chat at `/c/<uuid>`, text replaced by filler, 2026-11-18/19)

Context: Claude's November 2026 record (machines, versions, times, what a capture keeps). 8 counted captures, plus the
host-user Safari capture (04:43 UTC, hidden tab) and one from the stopped Linux run where named.

**The February record below is superseded.** Grok rebuilt the page with machine-generated class names (593–597
distinct `grok-xxxxxx` classes per page) and added stable test hooks. In all 8 (and the 2 extra):

| February record | Nov 2026 |
|---|---|
| bubble `div.message-bubble`, with `.user` on questions | `div.message-bubble` on all 6 bubbles; **no class on the page contains "user" or "human"** |
| wrapper `items-end` / `items-start`; corners `rounded-br-lg` / `rounded-bl-lg` | 0 / 0; 0 / 0 |
| `div.action-buttons` row beside each bubble; `p.break-words` | 0; 0 (the question's toolbar `[data-testid="user-message-actions"]` is now **inside** the bubble) |
| `.response-content-markdown` in every bubble | only in the 3 answers; a question's text sits in `span[data-bubble-text]` |
| `id="response-{uuid}"` wrappers | untestable (ids dropped) |
| — | `data-testid="user-message"` / `"assistant-message"` with `role="article"` on the bubbles (3 / 3, alternating); `[data-user-message-row]` (3); `h2.sr-only` in each bubble |
| — | the scroller `div[role="log"][data-testid="chat-transcript-scroller"][data-transcript-renderer]`, inside nested `role="presentation"` layers that flag `data-has-overflow-y` and `data-overflow-y-start` / `-end` |
| — | 8 `[data-plane-row]` rows: the 6 messages, all with `grok-10l6tqk grok-13vifvy`, and 2 `aria-hidden` marker rows (`data-plane-row-kind`, `absolute inset-x-0 top-0`); every row has a `style` (blanked) |
| — | the composer `div.tiptap.ProseMirror` in `[data-testid="chat-input"]`; and a hidden `<textarea tabindex aria-hidden>` that is a **direct child of `body`** |

**What Navi's Grok code does with it** (its filters simulated on the captures, user.js `getUserMessages` /
`getAIMessages`; not observed in a browser):
- **Questions: only the last resort works.** The class test and the ancestor test match 0 of 6 bubbles, so the
  even-index rule picks bubbles 0, 2, 4, which are exactly the 3 `user-message` bubbles: Navigate listed 3 of 3 in 8 of
  8. That is right only while the page starts on a question and the bubbles alternate. `[data-role="user"]` and
  `[class*="user-message"]` match 0 (live has `data-testid="user-message"`, which neither matches).
- **Answers: all 6 bubbles.** The generated class `grok-1naib08`, on every question bubble, contains "ai", so the
  answer filter's class test takes the 3 questions, and the odd-index rule adds the 3 answers. Answer flags, summaries
  and export would then include the questions (inferred from the call sites; Navi's flags are stripped from captures).
- **`/commands` input:** `findChatInput`'s first Grok selector, `textarea`, matches the hidden textarea under `body`
  before the real composer (inferred from structure and code).
- **Possible windowing (Layer 4):** in that atomic-CSS tool's usual naming, `grok-10l6tqk grok-13vifvy` is
  `position: absolute; top: 0` (an inference), so the message rows look absolutely placed between invisible marker
  rows, the shape of a windowed list. A 3-question chat can neither confirm nor rule it out; see the status table.
- **The jump against the scroll state** (the capture is after the jump): Chrome 158 on macOS, Chrome 157 on Windows
  and Edge 157 settled Q1 144 px above the view (~20 s, a fail); Safari, the three Firefoxes and **Linux Chromium 157**
  landed it at 128 px in 1.2–1.8 s. The scroller's generated class follows the same split (`grok-198ggbj` with
  `data-overflow-y-start` and an `inert` scroll-to-bottom button, against `grok-16n82f9` with `data-overflow-y-end`),
  and the hidden-tab Safari capture, where no jump ran, has the "at the bottom" set: the class tracks the scroll
  state, not the engine. What makes Google Chrome and Edge differ is not in the structure. The owner's hand check
  (Chrome, 2026-11-18): the first click after load needed a moment, later clicks went to the question (DEC-065).
- **Between captures:** Grok's own cookie dialog (`role="dialog"`, `data-cookie-banner`, fixed bottom-right) only in
  Windows Chrome and Edge; a hidden OneTrust preference centre everywhere. Generated names changed between two Linux
  loads 14 minutes apart (01:35 and 01:49 UTC: `grok-tfe5ea grok-1s8eo23` → `grok-yzexft grok-wctvdu` on the rows), a
  deploy by the look of it; `grok-1naib08` survived it. Do not select on generated names.
- **Where the CI's mock diverges:** `grok.html` is the February page: a `user` class on its question bubbles (lines
  76, 133, 178; its own comment says the live site has none), so `npm test` exercises the class branch the live page
  never takes; no "ai" in any class; no `data-testid`; no textarea; the path `/chat/test` (live `/c/<uuid>`). No
  windowed mock or probe exists for Grok. **A green `npm test` shows nothing about the live Grok branches.**

### Context and summaries: code search, signed out (Chrome, page realm, visible tab, not signed in, nothing sent, 2026-11-04)

- 203 chunks from `grok.com` / `x.ai` (14.5 MB, following every referenced `.js`, queue emptied; no build manifest).
  The signed-out page rendered a composer and the chat client's code loaded (`app-chat` ×170, `responseId` ×824,
  `modelName` ×197); routes that load only signed in (history, a conversation's own page) may not be among them, and
  Grok's i18n strings load outside the JS.
- **No summary mechanism found.** `beyondContextLength` is an error kind, beside `userPromptTooLong`,
  `modelNotAvailable`, `globalRateLimit` and `attachmentImageTooLarge`: a hard stop past the context, not a summary.
  `contextWindow` ×8; `convoSummary` belongs to memory import; `summarized_thinking` to reasoning display.
- **Partly conclusive:** the chat client was reachable, a signed-in session was not. Redo signed in, with the data
  steps, in the Grok PR.

### Real DOM Structure (A→F nesting)

```
A: div.flex.flex-col.items-center  (scroll/content container)
  B: div#response-{uuid}.relative.group.flex.flex-col.justify-center.w-full.max-w-[var(--content-max-width)].pb-0.5.items-end  (message wrapper — items-end for user)
    C: div.message-bubble.relative.rounded-3xl.text-primary.min-h-7.max-w-[100%].px-4.rounded-br-lg  (bubble — OUR TARGET, has .user class for user messages)
      D: div.relative
        E: div.response-content-markdown  (text container)
          F: <p class="break-words" dir="auto" style="white-space: pre-wrap;">actual text</p>
    G: section.inline-media-container.flex.flex-col.gap-1.clear-both  (media)
    H: section.auto-notification.flex.flex-col.gap-1  (notifications)
  I: div.action-buttons.h-8.mt-0.5.mb-2.flex.flex-row.flex-wrap.w-full.justify-end.print:hidden  (action buttons)
```

AI messages use `items-start` on element B, no `user` class on the bubble, `rounded-bl-lg` instead of `rounded-br-lg`.

### Notes
- `div.message-bubble` exists on ALL messages — filtered by `.user` class
- `id="response-{uuid}"` on each message wrapper
- Falls back to `[data-role="user"]` and `[class*="user-message"]`, then even-index heuristic
- `.response-content-markdown` contains the prose text
- Action buttons use `justify-end` for user, `justify-start` for AI

### Debugging History
- v7.7 (Feb 16, 2026): Rebuilt mock from live DevTools screenshot. Real structure uses response-{uuid} IDs, rounded-3xl bubbles, response-content-markdown text containers, section elements for media/notifications, and action-buttons rows.

---

## Gemini

**Inspected:** Feb 16, 2026 (live site); turn internals re-measured **Jul 30, 2026** (Chromium,
page realm, live site, owner's account, visible tab — ACN installed in the measurement browser,
version unknown; probes read raw DOM and the findings below are Gemini's own nodes)
**Selector:** `div.query-text`; on the rebuilt page `[data-testid="user-prompt-content"]`

### December 2026: a rebuilt page beside the old one (v12.25)

**Two pages are live at once.** Measured 2026-12-31: Navi Mac's Chrome (test account, the three-question chat, Navi
12.24, a structure capture and an id check) got the rebuilt page; the owner's Chrome (v12.24, a 32-question chat) still
got the page described below. Which account gets which, and for how long, is not known.

```
div[data-chat-scrollport]                      the scroller (overflow-y scroll; not reversed)
  div > article > h1 + div
    div                                        one per turn; the newest: data-testid="latest-turn-exchange"
      div
        section[data-test-id="user-query"]
          div[data-testid="user-prompt-bubble"] > div[data-testid="user-prompt-content"] > p
        section[data-test-id="model-response"][data-turn-status="settled"]
          div[data-model-response-turn-id="r_<16 hex>"][data-highlight-to-ask-turn-id="r_<16 hex>"]
```

- **The turn's id is on the answer only.** It equals the history read's id, 3 of 3 in order; the question's text equals
  the history's 3 of 3, and the answers' lengths 3 of 3. So saved bookmarks keep their keys.
- **Gone:** `div.conversation-container`, `infinite-scroller.chat-history`, `div.query-text`, `model-response`. The class
  names are hashed: Navi uses none of them.
- `data-turn-content-visibility="auto"` is on every section but the newest turn's: heights off screen are estimates.
- The history read (`hNvQHb`) is unchanged: the index was ready with 3 entries on the rebuilt page too.
- **Not measured:** how it loads older turns and how many at a time (the test chat has three), an uploaded image's markup,
  a turn whose answer was stopped or failed (Navi expects no id there), and its chat input, which is a new editor that
  `findChatInput` does not find (inserting text falls back to the clipboard).

### November 2026: Experiment 1's structure captures (measured live: 8 browser × OS pairs, free test accounts, Navi 12.19 installed, checker 0.3.2, one 3-question chat at `/app/<16 hex>`, text replaced by filler, 2026-11-18/19)

Context: Claude's November 2026 record (machines, versions, times, what a capture keeps). 8 counted captures, plus the
host-user Safari capture (04:41 UTC, hidden tab) and one from the stopped Linux run where named.

**The October 31 turn layout below holds in all 8:** `infinite-scroller.chat-history` whose only children are the 3
`div.conversation-container` turns, each holding `user-query`, `model-response`,
`div.restart-chat-button-scroll-placeholder` and `model-response-disclaimers`. The page has a second
`infinite-scroller` (the sidebar's chat list) **before** it in page order; Navi always qualifies with `.chat-history`.

| Selector | Navi's use | Nov 2026 (8 of 8) |
|---|---|---|
| `div.query-text` | questions (`getUserMessages`, `gmQuestionIn`) | **3** |
| `.query-text-line`, `p.query-text-line` | fallbacks 2–3; the self-check's question text | 3 / 3 (the `p` now has a `dir` attribute) |
| `[data-query-text]`, `.user-query` | fallbacks 4–5 | 0 / 0 |
| `div.model-response-text` | answers, first choice | **0** (the class is on `structured-content-container`, as since July) |
| `.response-content` | answers, the link in use | **3** |
| `model-response` | answer fallback 3 | 3 (a second live link) |
| `.conversation-container > div` with text | answer fallback 4 | its 3 matches are the empty restart placeholders, so it would return 0 |
| `infinite-scroller.chat-history` > `.conversation-container` | scroller, history paging, mounted turns, landing | 1, holding 3 of 3 |
| 16-hex `id` on each turn | turn identity | untestable (ids dropped). Navi's self-check marker (`data-acn-index-check`: `ok` = the turns shown matched the index by container id and question text, `pending` = nothing compared yet) read `ok` in macOS Chrome, macOS Safari and Linux Chromium (and the host-user Safari), `pending` in the other 5 counted cells |
| `div.ql-editor[contenteditable="true"]` | `/commands` input | 1 (value blanked); `rich-textarea [contenteditable]` 2 (the editor, then `div.ql-clipboard`) |

**What changed inside a turn since the July 30 record below** (all 8; none breaks a selector Navi uses):
- **Question:** `data-turn` on `div.query-content` is gone (0); `div.query-text` lost `role="heading"`,
  `aria-level="5"` and `query-text-animated` (no `role="heading"` anywhere on the page); the empty `div` (G) is replaced
  by `div.query-bubble-anchor`, which **wraps** the bubble; the "Expand text" button (L) is gone (no button inside
  `span.horizontal-container`); 2 `luminous-action-button`s per question.
- **The "You said" label (K0) is now an `h5`**, still `cdk-visually-hidden screen-reader-user-query-label`, still the
  first child of `div.query-text`, holding a `span` of 8 characters (the length of "You said") **followed by a second
  text node of 40 or more** (capped). Probably the question repeated for screen readers (inference: the text is
  filler). `_cleanText` strips the whole label, so Navigate's text is unaffected; the context-size fallback reads raw
  `textContent` of the question element (used only while the index is not ready) and may count each question about
  twice (inference).
- **Answer:** the label is an `h6` (July: `h2`), 13 characters; `structured-content-container.model-response-text` sits
  inside a new `model-response-content`, with `message-content` > `div.markdown.markdown-main-panel` below; the
  wrappers are `model-response` > `div` > `response-container` (element) > `div.response-container…` >
  `div.presented-response-container` > `div.response-container-content` > `div.response-content`; the footer now also
  holds `finance-info-disclaimer`, and is text-empty, as the July close-out found. The newest turn alone carries
  `response-container-has-multiple-responses` and a `regenerate-button`.
- **`turn-content-visibility`** is on turns 1–2, never the newest, in all 10 captures, **including Q1 after Navi's jump
  had put it in view** (8 of 8 jumped cells). The October 31 record calls these the off-screen turns (Chrome, the
  owner's account, 32 questions, computed `content-visibility: auto`). Both stand in their contexts: in these captures
  the class marks every turn but the newest; the computed value cannot be read from a capture.
- **Windows Chrome 157 and Edge 157 got Gemini's narrow "mobile" layout:** `chat-app.mobile` instead of
  `.side-nav-open`, no `bard-sidenav`, 77 `is-mobile` class tokens plus 1 `is-mobile-or-tablet`, larger icons
  (`lm-icon-l`), one more button per answer's action bar. Navi's jump landed the question 112 px from the top there,
  92 px in the six desktop-layout cells. Every count Navi matches is the same. Linux Chromium 157 and Linux Firefox got
  the desktop layout. On Linux only, 47 Material controls carry `_mat-animation-noopable` (animations off).
- The question box's `style` attribute is Navi's flash leftover (present wherever the jump ran).
- **Where the CI's mocks diverge:** `gemini.html` (`npm test`, `/app/test`) has no `infinite-scroller` (only in a
  comment), one `div.conversation-container` wrapping the whole chat, no turn ids, `input.prompt-input`, and 2 answers
  for 3 questions; `/app/test` fails the index's path gate (`/^\/app\/([0-9a-f]{16})$/`). So `npm test` never runs the
  Gemini index, bookmark keys, history paging or the self-check. `gemini-history.html` (probes) has the live outer
  layout but, like `gemini.html`, the July inner-turn markup (`data-turn`, `role="heading"`, the `span` and `h2` labels,
  the Expand button). **A green `npm test` covers `div.query-text` and `.response-content` on a static page, and the
  "You said" strip; nothing turn-by-turn.**

### Real DOM Structure (A→L nesting, Jul 30 2026)

```
A: user-query[_ngcontent-ng-c…]  (Angular custom element — NOTE: no longer carries class "user-query")
  B: span.user-query-container[_ngcontent-ng-c…]
    C: user-query-content.user-query-container.enable-luminous-prompt-bubble.enable-luminous-fast-follows
      D: div.user-query-container[_ngcontent-ng-c…]
        E: div.file-preview-container.ng-star-inserted[_ngcontent-ng-c…]
        F: div#user-query-content-N.query-content.ng-star-inserted[data-turn="user"]
          G: div.ng-star-inserted[_ngcontent-ng-c…]
          H: span.user-query-bubble-with-background.ng-star-inserted  (bubble)
            I: span.horizontal-container[_ngcontent-ng-c…]
              J: div.query-text.gds-body-l.query-text-animated[role="heading"][aria-level="5"]  (OUR TARGET)
                K0: span.cdk-visually-hidden.screen-reader-user-query-label  → "You said"  ⚠ INSIDE the target
                K:  p.query-text-line.ng-star-inserted  → the question text (bare text node in Feb)
              L: button.mdc-icon-button[aria-label="Expand text"]  (expand button)
```

**⚠ K0 is the "You said" leak** (v12.2): a hidden screen-reader label inside the primary selector
target. Every raw text read of J includes it. `_cleanText` strips `cdk-visually-hidden` since
v12.2 (it previously knew only `sr-only`). Not present in the Feb 2026 record — added by Gemini
between Feb and Jul 2026, or missed by the Feb inspection.

### AI messages (re-measured Jul 30, 2026)

```
model-response  (custom element)
  div.response-container.response-container-with-gpi
    div.presented-response-container
      div.response-container-content
        div.response-content
          thinking-overlay  (when present)
          div.model-response-label-announcer
            h2.cdk-visually-hidden.screen-reader-model-response-label  → "Gemini said"  ⚠
          structured-content-container.model-response-text  (the response body)
          div.response-footer
```

**⚠ `div.model-response-text` no longer exists** — the class moved to the
`structured-content-container` custom element, so the registry's tag-qualified primary AI
selector (`div.model-response-text`) matches nothing and the chain survives on the
`.response-content` fallback. That fallback over-captures the announcer (the "Gemini said"
h2 — stripped since v12.2 because it is `cdk-visually-hidden`) and `div.response-footer`.

**Footer measured Jul 30, 2026 (v12.3 close-out): text-empty on all 12 conversations on the
test account.** Its children (`sources-list`, `election-info-disclaimer`) carried no
textContent anywhere, and the total `.response-content` vs `.model-response-text` text delta
was exactly the stripped h2 (12 chars). **The re-chain is therefore closed-by-measurement:**
no assertion grounded in measured data can distinguish the selectors (DEC-032 — an
unprovable change), and inventing footer text for the mock would manufacture the evidence.
Re-opens the day a text-bearing footer is observed — a search-grounded response with a
populated sources-list is the expected shape — and that same observation makes the fix
ancestor-gatable.

### Notes
- Angular app with `_ngcontent-ng-c*` hash attributes (change per build)
- `<user-query>` custom element wraps each query, but the `.user-query` **class** is gone —
  fallback 5 (`.user-query`) now matches nothing (verified Jul 30, 2026)
- `[data-query-text]` (fallback 4) also matches nothing (verified Jul 30, 2026)
- `.query-text` lives deep inside (element J) — still reliable, only on user queries, 1 per turn
- `.query-text-line` / `p.query-text-line` (fallbacks 2–3) now match K, 1 per turn — they were
  designed for older Gemini builds and work again by coincidence of the Jul 2026 structure
- Virtualization: **none** (see the status table at the top of this file); the scroller is
  `<infinite-scroller class="chat-history">`, and it **pages history in** 10 turns at a time when
  the view reaches the top, keeping every turn (Oct 31, 2026; DEC-057)

### Turns and history paging (Oct 31, 2026)

Measured live [Chrome + Tampermonkey page realm, the owner's profile, visible tab, ACN 12.16
installed (Part A build; Gemini's code unchanged from v12.15), a 32-question chat]:

```
infinite-scroller.chat-history            (the scroller; its only children are the turns)
  div.conversation-container#ac1060697d5d3d07.message-actions-hover-boundary[.turn-content-visibility]
    user-query                            (A above; J inside is the question text)
      … div#user-query-content-N …        (N restarts at 0 on every render: 0–19 with 20 of 32 loaded)
    model-response
      … message-content#message-content-id-r_ac1060697d5d3d07 …
    div
    model-response-disclaimers
  div.conversation-container#…            (one per turn, oldest first)
```

- **Each turn has a stable id:** the container's 16-hex `id`, repeated in the answer's
  `message-content-id-r_<id>`. The first and last ids were the same across two reloads. *Corrected
  since this was written:* bookmarks key to it since v12.17 (DEC-059: `<id>` and `<id>:answer`), and
  since v12.19 it is the index's identity too (`q.ixId`), equal to the history read's `r_<id>` (below).
- **Paging:** 10 turns at load, rendered at once (0 → 10, ~10 s after navigation with the page
  blocked); each time the view reaches the top Gemini loads the previous 10 (`batchexecute`,
  `rpcids=hNvQHb`, followed by `ESY5D`, `aPya6c`, `qpEbW`; bodies not inspected then; `hNvQHb`'s were
  in v12.19's Phase 1, "The history read" below), blocks the page
  for about 4.6 s while it renders them, and re-anchors `scrollTop` so the view stays on the same
  turn (5,975 → 9,064). 32 questions: 10 → 20 → 30 → 32. A 10-question chat stayed at 10 at the
  top; a 12-question chat went 10 → 12.
- **Nothing marks "more history above":** the scroller holds only turns, the first turn looks like
  every other, and `user-query-content-N` is render-relative. v12.16 infers it (DEC-057).
- **Off-screen turns carry `turn-content-visibility`:** computed `content-visibility: auto` with
  `contain-intrinsic-size: auto 500px` (an estimated 500 px until a turn renders); the scroller keeps
  `overflow-anchor: auto`. Their `innerText` reads empty while scrolled away (the first question read `""`
  at the bottom); `_cleanText` reads `textContent`, which is unaffected. A smooth glide renders every turn
  it passes, so heights change under it: Q32 from the top missed 2 of 4 [v12.16 at `e252bd4`, Chrome +
  Tampermonkey], 6,139 px below the view on the first jump after paging in, then 4,240 px below on one of three
  consecutive runs (`scrollHeight` 59,324 → 63,126; the two that landed, 438 px into the view, left it unchanged).
  An instant write skips the turns between: v12.16's landing put Q32, Q1 and Q16 in view with one write
  each, `scrollHeight` unchanged (DEC-057).
- **Jumps:** v12.15's glide landed loaded questions 9 of 9 in Phase 1 (Q1 from the bottom 3/3 and Q32
  from the top 2/2 fully loaded; Q16; the earliest loaded question from the bottom 3/3 with history
  still loading, where the glide's arrival at the top loaded the next page and Gemini's re-anchoring
  held the target in view, 72 px from the top). All nine ran after the turns had rendered; right after
  paging in, the glide failed (above).

### The history read: `batchexecute` `rpcids=hNvQHb` (v12.19; DEC-063)

Measured live [Phase 1: Chrome + Tampermonkey with ACN 12.18 installed, the owner's profile, visible tab, **page realm**
(claude-in-chrome's javascript_tool), Gemini build `boq_gemini-web-uiserver_20261103.01_p0`, 2026-11-05; chat
`96b519c1` (32 questions) unless named; 30 read-only `hNvQHb` calls by the agent]. Contents are synthetic in the mock
(`tests/mock-pages/gemini-history.html`, `rpc`); only the shapes, orders and sizes below come from the live site.

**The page's own request** (captured twice by wrapping `fetch` briefly, then restored):

```
POST /_/BardChatUi/data/batchexecute?rpcids=hNvQHb&source-path=/app/<id>&bl=<build>&f.sid=<n>&hl=en&_reqid=<n>&rt=c
  fetch(Request), credentials same-origin, mode cors
  content-type: application/x-www-form-urlencoded;charset=UTF-8
  x-same-domain: 1, x-goog-ext-525001261-jspb (235 chars), x-goog-ext-73010989-jspb (3 chars)
  body: f.req=[[["hNvQHb","<args as a JSON string>",null,"generic"]]] & at=<the page token>
  args: ["c_<chat id>", <page size>, <cursor: the previous page's P[1], 145 chars; null for the newest page>,
         1, [1], [4], null, 1]
```

- **The page calls `fetch` with a `Request` object**, not `fetch(url, init)` [Phase 1: Chrome page realm, ACN 12.18
  installed, 2026-11-05]. The first capture assumed `(url, init)` and recorded a null body and no headers (parsing
  `f.req` threw `TypeError: Cannot read properties of null (reading '0')`); the body and headers above are the
  second capture's, which read `input.clone().text()` and `input.headers`. A wrapper that captures Gemini's requests
  reads those two when its first argument is a `Request` (or handles both forms): the wrong form fails quietly, as an
  empty capture, and each retry cost one more history page loaded in the owner's chat.
- **Required** (one call each, page size 1): `at` (missing or wrong → HTTP 400 with an `er` frame) and the session
  cookies (credentials omitted → **HTTP 200 with a null payload and error `[7]`**, a failure inside a success status).
- **Not required** (each removed alone, still 200): `bl` (absent, or two weeks stale), `f.sid`, `x-same-domain`,
  `source-path`, `_reqid`, `rt` (without it the trailing `e` frame is absent), both `x-goog-ext` headers, and the
  constant flags (`[c_id, size, cursor]` alone works on a first page; paging with it untested).
- **The navigator sends** `POST /_/BardChatUi/data/batchexecute?rpcids=hNvQHb&rt=c` with the page's argument list,
  through `fetch` with `credentials: 'include'` and only the Content-Type header (G0's shape, Phase 0, every manager).
- **`at`** (`WIZ_global_data`'s token): 42 characters, a 28-character head, `:`, a 13-digit millisecond timestamp. The
  timestamp matched the page's load time only at whole-minute rounding (both read 7 minutes old). It differs per page
  load. A second tab's token was accepted in the first, and the first's still after the second was issued; lifetime
  unmeasured. It is present in inline `<script>` text on both loads checked, which is where the navigator reads it
  (never a page global). Only the first tab's inline text was examined further: 4 of its 18 inline scripts carried
  `WIZ_global_data`, and `bl` and `f.sid` were in it too; the second tab's was checked for `at` alone.
  Not recorded here: its value, and the key's quoted form (the probes inline the userscript as an inline script, where
  the reader scans).
- The open request was not captured: reopening a chat inside the app sent no `hNvQHb` within 15 s. That the app
  reused an in-memory copy is an inference. The extension's network reader reported 503 for one page call where
  Resource Timing read 200 for both, and the page's 10 more turns arrived (recorded as a contradiction; the reader
  was wrong).

**The response framing:**

```
)]}'                                       anti-XSSI prefix
<blank line>
<length>                                   a length line (its unit, bytes or UTF-16 units, unmeasured; never used)
[["wrb.fr","hNvQHb","<payload as a JSON string>",…,"generic"]]      one JSON frame on one line
<length>
… a frame holding the "di" and "af.httprm" entries
<length>
… an "e" frame, present only with rt=c
```

The frames' other slots, as `tests/mock-pages/gemini-history.html` writes them, follow its header (synthetic values);
Phase 1 recorded the entries' names and the `wrb.fr` payload, not every slot.

- The payload is in `wrb.fr`'s third slot as JSON text; on a null payload the error code array is at `wrb.fr[5]`
  (G0 reads it there; the slot of the `[7]` above was not recorded in Phase 1). Public record, unverified: `[3]` a bad
  argument, `[5]` not found, `[7]` session invalid.
- **Payload** `P = [turns[], cursor (a 145-character string, or null on the oldest page: an explicit end-of-history
  marker), null, []]`, the turns **newest first**.
- **Turn** `T`:
  - `T[0] = [c_<chat>, r_<16 hex>]`: the hex equals the page's `div.conversation-container#id`, 10/10 on one page and
    32/32 in exact order over the whole chat.
  - `T[1] = [c_, r_, rc_]`.
  - `T[2][0][0]`: the question's text. It equals the page's `p.query-text-line` text after whitespace normalization,
    32/32; `user-query`'s own `textContent` reads 37–113 characters longer (the "You said" label, chips, buttons).
  - `T[3]`: the response block. `T[3][0]` lists the candidates and `T[3][3]` names the shown one (`rc_…`). A
    candidate's `[1]` was a one-element array holding the answer's markdown (731 characters on the turn inspected;
    119K over the 32 turns). Its text was not compared with the page's: the path is **measured by shape only**.
  - `T[4] = [seconds (10 digits), nanos (9 digits)]`.
- **Size** (`96b519c1`, 32 turns): payload 12.66M characters; the response blocks 12.63M; the candidate slot
  `[3][0][0][12]` 10.7M (85%, likely rich content; the navigator never reads it); the candidates' `[1]` slots (the
  answer text, by shape) 119K; the `T[2]` blocks 22,831 characters (the question strings with their sibling slots,
  not the questions alone). The page's own loads, by Resource Timing: 6,143,636 bytes decoded (`decodedBodySize`) from
  a 1,671,810-byte transfer in 2.9 s, and 4,329,009 B from 1,169,351 B in 1.9 s (about 3.7:1, bytes to bytes). Five
  flag variants (`args[5]=[]`, `args[4]=[]`, `args[3]=0`, `args[7]=0`, three arguments only) left the
  heavy slot unchanged (515,357 characters on the newest turn).
- **Paging:** page size 10 chained by the cursor gave 10 + 10 + 10 + 2 (the last cursor null), 32 unique ids in the
  DOM's order, ~6 s and 13.5M characters in all; page size 100 gave all 32 in one call, cursor null, 6.2 s, 13.5M
  characters. Four other chats (`f05be4c0`, `c023821d`, `027661f6`, `c95630b7`: 1, 1, 12 and 9 turns) came back whole
  at size 100 in 0.35–0.43 s (1.9K–11K characters per turn). The server's largest page above 32 turns is unmeasured
  (no longer chat in the account). The page's own history pages answered in 1.5–2.9 s.
- **Paths:** the 29 links matching `a[href*="/app/"]`, counted over the whole document (not the sidebar alone), were
  all `/app/<16 hex>`; no `/gem/` or `/u/N/` form was in the account (both unmeasured; the navigator gives them no
  index).

**Per manager (Phase 0, G0, page size 1, chat `96b519c1`, visible tab, 2026-11-05):** a content-world `fetch` returned
the payload on Chrome + Tampermonkey 5.5.1 (the agent), Firefox + Tampermonkey 5.5.0 and Safari + Userscripts 4.8.6
(the owner). `GM_xmlhttpRequest` and `GM.xmlHttpRequest` returned it on both Tampermonkeys, and HTTP 403 with no
`wrb.fr` on Userscripts. The table with timings: DEC-063.

**v12.19's own read and jumps on the live site** [the agent's checks, not owner acceptance (DEC-031): Chrome +
Tampermonkey 5.5.1, the owner's profile, visible tab, chat `96b519c1`, 2026-11-07; build `dde0b1a` on the owner's wifi,
`3841805` and `597ebfe` on a mobile hotspot; one reading each unless stated]:

- **The open is one read.** `[ACN] index: platform=gemini transport=fetch endpoint=hNvQHb page=1 size=100 status=200
  turns=32 cursor=no questions=32`, then `self-check ok compared=10 shown=10 indexed=32`: the whole chat in one call
  with 10 turns loaded, as Phase 1 found. The `measure` line read `chars=13526824 kept=136005` both times it was read
  (the index keeps about 1% of what it parses); `netMs=6047 parseMs=153 (frame=54 tree=95 extract=4)` at `dde0b1a`
  [wifi] and `netMs=10059 parseMs=133 (56/73/3)` at `3841805` [hotspot]. Its heap figures (MB used before the load >
  at the parsed tree > after) read 189.7>254.2>254.2 and 76.8>183.2>183.2, from Chrome's coarse `performance.memory`;
  nobody has analysed them.
- **On the wire** [Resource Timing, page realm, `597ebfe`, hotspot]: the navigator's size-100 read of the 32 turns
  transferred 3,114,652 B (200) in 29,395 ms; Gemini's own first page in the same load, 1,672,241 B in 2,114 ms. The
  agent put the 29.4 s down to the hotspot. That is an inference: Gemini's own page came at about 0.8 MB/s over the
  same link and the read at about 0.1 MB/s, so the cause is unmeasured. The read's network time was 6.0 s at `dde0b1a`
  (Phase 1: 6.2 s).
- **Paging in for a jump.** Q1 from the bottom, with 10 turns loaded, paged 10 → 32 and landed with
  `data-acn-jump-resolved` set in all four jumps. "Loading earlier messages…" showed and went in the three where the
  status was watched; the first jump, the one where toasts were read, gave no toast. The script's own end line, read
  at `597ebfe`: `[ACN] paging: platform=gemini via=jump end=found pages=3 loaded=32 ms=17650`, and after a reload
  `pages=3 ms=15981`, the first live 3-page count from the script itself. The two earlier jumps were timed by the
  agent's own loop: 20,065 ms at `dde0b1a` (it includes a fixed 1,200 ms wait and up to 500 ms of polling, so about
  18.4–18.9 s) and 16,642 ms at `3841805`. Those two sampled `data-acn-paging-pages` every 50 ms and saw it peak at 2:
  a sampled attribute understated the pages, so read the end line. Each page is Gemini's own `hNvQHb`, sent by the
  page, not counted among the navigator's reads.
- **v12.18 beside it** [the A/B, `597ebfe` against v12.18, minutes apart on the same hotspot]: v12.18 listed 10 rows
  (Q#1–Q#10, "10 questions detected") with the older-messages note, and Search for a word only in the first answer
  found nothing, with its note, where 12.19 had listed 32 and found the word as A#1. Resource Timing held one
  `hNvQHb` entry, Gemini's own first page (the agent's reading): v12.18 sends none of its own.
- **Not seen live:** a prompt that is only an image. v12.19 lets its answer page in by its own turn (GitHub Codex on
  PR #94, `c98b2d5`), gated on the mock's `noQuestion` knob, which models it as an empty `p.query-text-line` and an
  empty `T[2][0][0]`; that shape is a guess until measured.

### Text of turns that are not rendered (v12.17; measured live, Chrome + Tampermonkey (12.16 installed), the owner's profile, visible tab, page realm, 2026-11-01)

- With the view at the bottom of the 32-question chat (all loaded), Q1's and A1's `innerText` read **0** characters
  while `textContent` read 4,402: off-screen turns are `content-visibility: auto`. The navigator's readers
  (`_cleanText`) use `textContent`, so Search, Summary and Export already saw every loaded turn on 12.16.
- `div.model-response-text` matches 0 nodes; `.response-content` matches one per turn (32 of 32).
- The chat's 78 images ≥ 50 px are search-result product thumbnails (`rich-list-card`, `encrypted-tbn*.gstatic.com`)
  inside answers, none an upload; the gallery lists only `img[data-test-id="uploaded-img"]`.

### Context and summaries: code search (measured live, Chrome + Tampermonkey (12.17, `a17413c`'s build), the owner's profile, signed in, visible tab, page realm, 2026-11-04)

- 87 bundles (20.9 MB) from `gemini.gstatic.com` / `www.gstatic.com`, everything a chat page had loaded; Google loads
  modules on demand, so this is the loaded part of the app, not all of it.
- **No summary mechanism found:** no compaction or "conversation too long" string; the "Start a new chat to
  continue" strings concern deleted Gems and tools. `gws_context_window` is a notice kind rendered in a turn, beside
  `user-notice`, "Open Calendar" and "Open Tasks" (Workspace extensions, inferred; no string for it in the loaded
  code). `memory_summary` is a "personal snapshot" artifact; `summarize_auto` has no string beside it.
- With no marker to look for, the data step was not run.

### Debugging History
- v7.7 (Feb 16, 2026): Rebuilt mock from live DevTools screenshot. Real structure uses Angular custom elements (user-query, user-query-content, model-response), deep nesting with ngcontent hash attributes, horizontal-container spans, and Material Design icon buttons.
- v12.2 (Jul 30, 2026): Live probe found the hidden `cdk-visually-hidden` sender labels ("You
  said" / "Gemini said") leaking into every text read — the owner reported the prefix on every
  Navigate row. Same probe: AI primary selector dead (class moved off `div`), `.user-query` and
  `[data-query-text]` fallbacks dead, no recycling at n=10. Mock rebuilt to the measured
  structure; `_cleanText` extended to strip `cdk-visually-hidden`.
- v12.19 (Nov 5–7, 2026): "The history read" above was written at `546ab49` without six of the
  corrections Phase 1's fact-check had made (Nov 5, before that commit), and they reached it only on
  Nov 7: the 6.14M and 4.33M "characters decoded" are `decodedBodySize` **bytes**; the 29
  `/app/` links were counted document-wide, not in the sidebar; "questions 23K" is the whole `T[2]`
  block; the `at` timestamp equals the load time only at whole-minute rounding; the 4-of-18 script
  count is the first tab's alone; and the app reusing its copy on a reopen is an inference. The
  live v12.19 readings (above) were added the same day.

---

## Claude Code Web

**Inspected:** Feb 16, 2026 (live site)
**Selector:** `div.bg-bg-200.rounded-lg` filtered by `.items-end` parent

### Real DOM Structure (A→H nesting)

```
A: div.pb-4[content-visibility:auto][contain-intrinsic-size:auto 500px]  (lazy-rendered wrapper — one per message)
  B: div.flex.flex-col.items-end.gap-2.max-w-[85%]  (alignment — items-end for user)
    C: div.group\/message.flex.items-start.gap-1
      D: div.relative.bg-bg-200.rounded-lg.px-3.py-2.font-base.break-words.min-w-0.overflow-hidden.text-text-000  (bubble — OUR TARGET)
        E: div.relative[style="max-height: none; overflow: hidden;"]
          F: div.space-y-2
            G: <p>actual text</p>
    H: div.shrink-0.mt-2.5.flex.items-start.justify-center  (action buttons)
```

AI messages have NO `items-end` parent and NO `bg-bg-200` class.

### Notes
- Completely different DOM from Claude Chat — no `data-testid` attributes anywhere
- Uses `content-visibility: auto` for lazy rendering (performance optimization)
- `group/message` class on the flex wrapper (Tailwind group variant)
- Only activates as a fallback when all Claude Chat selectors find nothing (same hostname `claude.ai`)
- The selector chain: `[data-testid="user-human-turn"]` → `[data-testid="user-message"]` → `.font-user-message` → all miss → `bg-bg-200.rounded-lg` inside `.items-end` succeeds

### Debugging History
- v7.7 (Feb 16, 2026): Rebuilt mock from live DevTools screenshot. Real structure uses content-visibility lazy wrappers, group/message class, bg-bg-200 rounded-lg bubbles, space-y-2 text containers, and shrink-0 action button rows.

---

## Codex Web

**Inspected:** Feb 16, 2026 (live site)
**Selector:** `div.self-end.bg-token-bg-tertiary`

### Real DOM Structure (A→J nesting)

```
A: div.h-full.flex.w-full.scroll-pt-3.flex-col.items-center.overflow-y-auto.px-6  (scroll container)
  B: div.@container.w-full.md:max-w-3xl
    C: div.relative.h-full.w-full.flex-col
      D: div.flex.h-fit.min-h-full.shrink-0.flex-col.gap-6.pt-6.text-sm
        E: div.flex.flex-col.gap-4
          F: div.flex.flex-col.gap-2
            G: div.self-end.bg-token-bg-tertiary.text-token-text-primary.relative.group.py-2.scroll-mt-2.rounded-2xl  (user message — OUR TARGET)
              H: div.group.max-w-full.line-clamp-5.overflow-hidden[role="button"]  (clickable text wrapper)
                I: div.px-4.text-sm.break-words.whitespace-pre-wrap  (text)
              J: div.absolute.inset-x-0.-bottom-4.flex.justify-end.gap-1.pointer-events-none  (hover-reveal action buttons)
```

AI messages have NO `self-end` or `bg-token-bg-tertiary`. They use `markdown prose dark-prose-invert` styling and `border-token-border-default` separators.

### Notes
- Completely different DOM from ChatGPT Chat — no `data-message-author-role` attributes
- Uses a task/thread/item model rather than a traditional chat layout
- `role="button"` + `line-clamp-5` on the text wrapper (expandable)
- Only activates as a fallback when the ChatGPT Chat selector finds nothing (same hostname `chatgpt.com`)
- The selector chain: `[data-message-author-role]` → returns empty → `div.self-end.bg-token-bg-tertiary` succeeds

### Debugging History
- v7.7 (Feb 16, 2026): Rebuilt mock from live DevTools screenshot. Real structure uses @container wrapper, 10-level nesting depth, role="button" expandable text, line-clamp-5 overflow, and positioned hover-reveal action buttons.

---

## Perplexity

### December 2026: the thread read answers 403 to the test account (v12.25, no change in Navi)

Measured 2026-12-31 with Navi 12.24. Navi Mac's Chrome, test account, a three-question chat at `/session/<uuid>`:
`GET /rest/thread/<uuid>?limit=50&from_first=true` answers **403** through `GM_xmlhttpRequest` and through `fetch`.
The page itself made no read of that path that was seen, although it showed the three questions: how it gets them is not
known. Its other reads answered 200 (`/rest/billing/quota`: 403). No challenge page was seen. The same day the owner's Chrome, own account, got **200** with `entries` for three threads, all
`/session/<uuid>` too, so the address kind is not the cause. Why the test account is refused is **not known**. Navi then
lists the questions on the page and says that the full history is unavailable.

### November 2026: Experiment 1's structure captures (measured live: 8 browser × OS pairs, free test accounts, Navi 12.19 installed, checker 0.3.2, one 3-question chat at `/session/<uuid>`, text replaced by filler, 2026-11-18/19)

Context: Claude's November 2026 record (machines, versions, times, what a capture keeps). 8 counted captures, plus one
from the stopped Linux run where named.

**The address is the drift that breaks Navi.** The test chat lives at **`/session/<uuid>`** (8 of 8 reports, and the
stopped run's). v12.19's index adapter and its bookmark key accept only `^/search/<id>/?$` (`ixPplxPathId`), so on
this chat the adapter never starts: Navi scans the DOM, Navigate still listed 3 of 3, and every bookmark flag stayed
`nokey` for 10 s (bookmark fail, 8 of 8). The owner classed this as a probable real bug and reserved it as the first
end-to-end test of the finished pipeline (2026-11-18; not fixed). No mock, test or probe uses `/session/`: the
`npm test` entry runs at `/search/test`, and the probes hold 10 `perplexity.ai/search/` URLs. How many of a free
account's chats use `/session/` was not measured.

**The October 2026 thread record below holds in all 8:**

| Selector or rule | Navi's use | Nov 2026 (8 of 8) |
|---|---|---|
| `[data-message-bubble="right"]` | questions; the adapter's `locate` / `mounted` / `keyOf` | 3, each inside a `[data-workflow-entry]`, none inside a final-text (value blanked; Navigate's 3 of 3 with both fallbacks at 0 shows it matches) |
| `.group\/query`, `.group\/title .select-text` | question fallbacks | 0 / 0 |
| `[data-workflow-final-text]` | answers | 3, one per answer, 2 levels inside its answer slot, never inside an entry |
| `[class*="prose"]` | answer fallback | 3, one `div.prose` per answer, inside the final-text (0 `li` in these short answers, so the October overcount cannot show) |
| `.col-span-8 …`, `[class*="response"]` / `[class*="Result"]` | old fallbacks | 0 / 0 |
| `[class*="group/step-header"]` (`textExclude`) | keeps "Finished" out of answer text | 3, inside the final-text; 2 of 3 contain a button (the newest none); each also holds a `span.tabular-nums` (probably a duration) |
| two slots per entry | the adapter's positions | the list `div.flex.flex-col.gap-2` has exactly 6 children, question, answer, question, answer, question, answer; `[data-workflow-entry]` 2 levels inside each question slot |
| `div.scrollable-container` | the scroller | 1, an ancestor of the list |
| `textarea`, then `[contenteditable="true"]` | `/commands` input | 0 textarea; 1 `div[role="textbox"][contenteditable][data-lexical-editor]` (a Lexical editor; value blanked) |

- **Hashed classes:** `_root_128yu_7` (the October record's example) is on all 6 `[data-renderer]` nodes, the 3
  question renderers and the 3 answer `.prose` blocks. Still do not select on it.
- **The bubble:** a clip box `div.max-h-[144px].overflow-hidden` (3 of 3) and beside it a **hidden**
  `span[type="button"][aria-expanded][aria-haspopup][aria-controls][data-state]`. The October record has a
  `<button aria-expanded>` "Read more" on a long question (the owner's account); these are one-line questions, and
  both stand.
- **A native question rail (Layer 2, inferred from structure):** inside the scroller,
  `div.absolute.inset-y-0.left-0…hidden…@3xl/thread:flex` holds 3 `button.group/bar`, one per question, each a tiny
  tick with no text. It looks like Perplexity's own jump-to-question control, shown only when the thread column is
  wide; not confirmed visually.
- **Other new markup:** `[data-workflow-text-footer]` (an action row under each answer), `[data-workflow-items-first]`
  (6), `[data-workflow-items]` on one inner div of each slot (never on the list), `group/user-bubble`,
  `group/final-text`, `group/partition` (on question and answer partitions), `[data-thread-scroll-to-end-visible]`
  (7 of 8, not in Linux Chromium), `[data-upsell-slot]`; and an open popup at the end of the body (`data-radix-popper-content-wrapper` >
  `div[role="dialog"]`, a short text, a close and a link button) in 7 of 8, all but Linux Chromium; what opened it is
  unknown. The reports' `warningBanner` was false.
- **Between captures:** the thread list is the same in all 8. On Linux only, the thread grid has a **context-pane
  column** (`grid-cols-[1fr_var(--context-pane-width)]`, `div.group/context-pane-gutter`, a `[data-context-pane]`) where
  macOS and Windows have `grid-cols-1`; likely width-driven (the layout uses container queries; window widths are not
  recorded). macOS Chrome alone had a redesigned sidebar (`aside`, 9 session rows against 7). Navi reads neither.
- **Where the CI's mocks diverge:** `perplexity.html` (`npm test`) keeps the February wrappers below, puts
  `data-workflow-entry` on the slot itself with `hr.qa-divider`s between pairs (so the two-slots rule fails there),
  has **no answer markers at all** (Navi finds 0 answers on it, live 3) and a textarea. `perplexity-windowed.html`
  (probes) matches the live thread in its jump and bookmark modes, but in its default mode one `.entry` holds both
  question and answer, and it puts `data-workflow-items` on the list. **A green `npm test` covers the question
  selector only, and no test meets the `/session/` address.**

### Current structure (Oct 2026; measured live, Chrome, page realm, 2026-10-23)

**Selector (v12.10):** `[data-message-bubble="right"]` (the user bubble; answers never carry it). Position:
the nearest ancestor `[data-workflow-entry="N"]`, 0-based, equal to the API entry index. The legacy selectors
below match nothing on the live site and stay as fallbacks. **The full list comes from the API**
(`/rest/thread/<id>`, DEC-046); the DOM is the fallback.

- **Scroller:** `div.scrollable-container` (`overflow: auto`), found by walking up from a bubble.
  **It pins itself to the bottom:** a programmatic `scrollTop` reverted within 300ms every time until a wheel
  event arrived; after one (even a synthetic one) it stayed put.
- **Windowing:** the entries in view plus the latest. Bottom: entries 10–11 of 12; top: 0–4 and 11; middle:
  4–9 and 11.
- Long questions are clipped visually (`max-h-[144px] overflow-hidden`); the text is all in the DOM.
- Do not use `data-renderer="lm"` (answers carry it too) or hashed classes (`_root_128yu_7`).

**The thread's layout, answers and question text (v12.15; measured live, Chrome + Tampermonkey page realm, the owner's
profile, 2026-10-24/25; DEC-052, DEC-053):**
- **One list of two slots per entry**, [question slot, answer slot]: 24 sibling slots for 12 entries.
  `[data-workflow-entry="N"]` sits two levels inside the question slot only. An unmounted slot is an empty `div` that
  keeps its height (`scrollHeight` 9375 → 9407 over a whole sweep). 5–8 entries are mounted, the latest always; one
  answer was seen mounted while its question slot was empty.
- **Answers:** the slot after the question; exactly one `[data-workflow-final-text]` per mounted answer, the answer's
  anchor (no id of its own; its key is the entry's `backend_uuid` + `:answer`). It holds a "Finished" status label
  before the answer text. `[class*="prose"]` matched 22 nodes, 19 of them nested `<li>`.
- **The question bubble renders markdown** (measured on all 12 questions of one thread, 2026-10-25): images and links
  show as their alt text or label; headings, tables (no pipes, no separator row) and lists show without their
  markers; blocks are joined without whitespace. A long question also carries a `<button aria-expanded>` "Read more"
  inside `[data-message-bubble="right"]`. So the bubble's text never equals the entry's `query_str` for such a
  question: compare through `ixPplxTextKey` (agent_docs/architecture.md), never `_normalizeCompareFull`.
- `backend_uuid` was unique on 12 of 12 entries.

### Answer text, attachments and the "Finished" label (v12.17; measured live, Chrome + Tampermonkey (12.16 installed), the owner's profile, visible tab, page realm, 2026-11-01)

- **Answer text.** An entry's `text` is a JSON list of steps (`INITIAL_QUERY`, `SEARCH_WEB`, `SEARCH_RESULTS`,
  `URL_NAVIGATE`, `ATTACHMENT`, `FINAL`). The `FINAL` step's `content.answer` is itself JSON whose `answer` is the
  markdown shown: 12 of 12 entries of the 12-entry thread (`de5dd7ce`). `blocks` was empty there.
- **"Finished"** is not in the payload. The page draws it inside `[data-workflow-final-text]`, before the answer, in
  a `div.group/step-header` (sometimes inside a `button.reset`): 3 of 3 mounted answers.
- **Attachments** are signed links on `ppl-ai-file-upload.s3.amazonaws.com` (`X-Amz-*` query), 6 on entries 10 and 11;
  the page loads none of them (0 such `<img>`; it shows icon tiles). `media_items` were 3 video search results, not
  conversation images.
- v12.16's `[class*="prose"]` matched 22 nodes for 2 mounted answers: Search labelled the 12th answer A#18, Summary
  counted 22 AI messages, and Export wrote 22 fragments. `[data-workflow-final-text]` is one per answer.

### Context and summaries (measured live, Chrome + Tampermonkey (12.17, `a17413c`'s build), the owner's profile, signed in, visible tab, page realm, GET reads only, 2026-11-04)

- **Code search** (2,090 chunks from `pplx-next-static-public.perplexity.ai` and `www.perplexity.ai`, 62.8 MB, queue
  emptied; thread code reached: `rest/thread` ×49): no thread summary or compaction. The limits in the strings are on
  inputs: "File content exceeds the token limit for processing", "File {filename} exceeds the model's token
  limit.", "Content too long", "- note: content has been truncated"; `token_limit_exceeded` and `contextWindow` have
  no string beside them.
- **Data** (`/rest/thread/<id>`, the adapter's endpoint, every page): the Library page (`/library`, read 4 s after load, not
  scrolled) listed 3 threads, the same 3 the sidebar showed, with 12, 2 and 5 entries; whether the account holds more
  was not checked. Matching keys: `context_uuid` / `frontend_context_uuid` (19 entries; identities) and one
  `collection_info.project_status_summary_instruction`. **Too short to show anything.**

### Historical: Feb 2026 structure (superseded)

**Inspected:** Feb 16, 2026 (live site)
**Selector:** `.group\/query` (Tailwind group variant)
**Fallback:** `.group\/title .select-text`

### Real DOM Structure (A→L nesting)

```
A: div.relative.z-10
  B: div.group.relative.flex.items-end.gap-0.5
    C: div.-inset-md.pointer-events-none.absolute.select-none  (invisible overlay)
    D: div
      E: div.relative.min-v-0.flex-1.flex.justify-end
        F: div.flex.shrink-0.items-center.gap-1.opacity-0  (action buttons — hidden by default)
        G: div.group\/title.relative.inline-flex.flex-col  (fallback parent)
          H: div[style="transition: none; overflow: hidden;"]
            I: div
              J: div.group\/query.relative.whitespace-pre-line.!text-wrap.break-words  (OUR PRIMARY TARGET)
                K: div.min-w-[48px].select-none.p-3.bg-subtler.rounded-2xl.flex.items-center.justify-center  (bubble)
                  L: span.font-sans.text-base.text-foreground.font-normal.select-text  (text — fallback target)
```

### Notes
- Search/answer interface, NOT a chat sidebar — user queries appear above AI answers
- `group/query` class (literal forward slash) — must be escaped as `group\/query` in querySelectorAll
- `.group/title` parent + `.select-text` span for the fallback selector path
- `.bg-subtler.rounded-2xl` is the query bubble styling
- Answer sections include source citations with numbered badges
- Very reliable selector, minimal filtering needed

### Debugging History
- v7.7 (Feb 16, 2026): Rebuilt mock from live DevTools screenshot. Real structure has 12-level nesting with relative z-10 wrapper, items-end group, hidden action buttons, group/title parent, height-constrained overflow wrapper, bg-subtler rounded-2xl bubble, and font-sans text span.

---

## Lovable

**Inspected:** Feb 16, 2026 (live site)
**Selector:** `div[role="log"]` → query `.justify-end` children
**Path guard:** Only active on `/projects/` routes

### Real DOM Structure (A→L nesting)

```
A: div[position:absolute, width:100%, top:..., visibility:visible]  (positioned container — virtual scroll layout)
  B: div#umsg_{id}[data-message-id="umsg_{id}"].flex-col.pb-2.group  (message wrapper)
    C: div  (empty wrapper)
      D: div.mb-2.flex.w-full.flex-col.items-center.text-muted-foreground.@container
        E: div.relative
          F: div.group.flex.flex-col.gap-2.items-end.pr-4  (alignment — items-end for user)
            G: div.flex.w-full.items-start.gap-2.justify-end  (justify-end for user — OUR TARGET)
              H: div.overflow-wrap-anywhere.max-w-[75%].rounded-[18px].bg-muted.px-4.py-2.5  (bubble)
                I: div
                  J: div.flex.flex-col.gap-2
                    K: div.prose.prose-zinc.prose-markdown-mobile.max-w-full.PromptBox_customProse
                      L: <p>actual text</p>
            M: div.mt-1.flex.w-full.gap-1.justify-end  (action buttons — SVG icons, no text)
```

AI messages use `items-start` + `justify-start` instead, and `data-message-id="msg_{id}"` (no `umsg_` prefix).

### Selector Rationale
- `role="log"` scopes the search to the chat container
- `.justify-end` distinguishes user messages (right-aligned) from AI (left-aligned)
- `data-message-id="umsg_..."` could be used but `role="log"` + `.justify-end` works reliably
- Action button rows also have `.justify-end` but contain only SVG icons (no text content), so text-content filtering excludes them
- Split-panel layout: chat on left, preview iframe on right
- Uses positioned containers (`position: absolute`) suggesting virtual scroll layout

### Debugging History
- v7.4: Original mock worked but was not based on live DOM
- v7.7 (Feb 16, 2026): Rebuilt mock from live DevTools screenshot. Discovered real structure uses positioned containers, `data-message-id` with `umsg_`/`msg_` prefixes, `@container` class, and `prose-zinc prose-markdown-mobile` text containers. Fixed mock action buttons from emoji text to SVG to prevent false `.justify-end` matches.

---

## Replit

**Inspected:** Feb 2026 (live site)
**Selector:** `[data-cy="user-message"]`
**Boundary detection:** `[data-cy="user-message"], [data-event-type="user-message"], [role="log"]`

### Real DOM Structure (A→H nesting)

```
A: div.EventRenderer-module_{hash}_userMessage  (outer event wrapper)
  B: div[data-cy="user-message"][data-event-type="user-message"]  (message wrapper — OUR TARGET)
    C: div.UserMessage-module_{hash}_userMessageSurfaceShades  (outer surface)
      D: span  (layout wrapper)
        E: div.UserMessage-module_{hash}_userMessageSurfaceShades[data-acknowledged="true"]  (bubble)
          F: div.rendered-markdown
            G: div.Markdown-module_{hash}_markdownTheme
              H: <p>actual text</p>
```

### Debugging History & Selector Choice

**Problem (v7.5):** 3x duplicate questions detected per message.

**Root cause:** Elements A, C, and E all contain `userMessage` in their CSS module class names. A class-based selector like `[class*="userMessage"]` matched all three per message, giving 3x results.

**Why `[data-cy="user-message"]` was chosen:**
- It's a Cypress test attribute (stable, unlikely to change)
- Only exists on element B — exactly 1 per user message
- We originally used `[data-testid="user-message"]` which returned 0 (wrong attribute name!)
- `data-cy` is Replit's convention, NOT `data-testid`

**Other rejected selectors:**
- `[class*="userMessage"]` → 3x duplicates (matches A, C, E)
- `[data-testid="user-message"]` → 0 results (attribute doesn't exist)
- `[data-acknowledged="true"]` → would match the bubble (E), but less semantically clear

**Ghost notch first-load bug (also v7.5):** Boundary detection Strategy 2 had the same wrong `data-testid` selector. Fixing it to `data-cy` also fixed the ghost notch.

---

## Bolt.new

**Inspected:** Earlier sessions (live site)
**Selector:** `[data-message-id]` filtered by `.self-end` or `bg-bolt-elements-messages` class
**Boundary detection:** `[class*="backdrop-blur"][class*="rounded"], [class*="max-w-chat"]`

### DOM Structure

```
div[data-message-id="msg-{n}"].self-end.bg-bolt-elements-messages-background.rounded-lg
  div._MarkdownContent_{hash}_1
    <p>actual text</p>
```

AI messages have `data-message-id` but do NOT have `.self-end`.

### Debugging History & Selector Choice

**Problem:** Token/subscription warning alerts (`"You've used all your tokens"`) were being detected as user questions.

**Root cause:** The warning area has class `bg-bolt-elements-prompt-subscribeButton-background` and lives in the prompt section. A broad selector that just looked for text in the chat area would pick it up.

**Why `[data-message-id]` + `.self-end` filter was chosen:**
- `data-message-id` exists on actual message containers only (not warnings/alerts)
- `.self-end` distinguishes user messages (right-aligned) from AI messages
- Explicit exclusion of `[class*="subscribeButton"]` and `[class*="prompt-subscribe"]` as safety net
- Also supports bolt.diy fork which uses `backdrop-blur` + `ml-auto` pattern instead

**Other notes:**
- bolt.diy fork uses different classes — multiple fallbacks handle both versions
- `_MarkdownContent_` class has a hash suffix that can change between deployments

---

## V0

**Inspected:** Feb 15, 2026 (live site)
**Selector:** `[data-testid="message"]` filtered by `origin-right` + `items-end` classes
**Boundary detection:** `[data-testid="message"]`

### Real DOM Structure

```
A: div.flex.items-end.sm:max-w-[min(fit-content,80%)].max-w-[90%].origin-top-right  (outer alignment wrapper)
  B: div[data-testid="message"][role="listitem"].origin-right.items-end  (message container — OUR TARGET)
     id="B5MFcT4HjyB5mw53ouX4mT897ZCGZdsm" (unique hash)
     class="@container/message group w-full break-words flex flex-col gap-2 origin-right items-end"
     data-touch-active="false"
    C: div.flex.items-center.gap-1.5.pr-1  (avatar/link row)
      D: a[data-state="closed"] href="/chat/api/profile/redirect?..."  (user profile link)
    E: div.flex.items-end  (bubble wrapper, style="transform: none; opacity: 1")
      F: div.border.border-v0-gray-200.bg-v0-gray-200.group/message-bubble.rounded-[16px]  (the bubble)
        G: svg  (small decoration icon, absolute positioned)
        H: div.prose.prose-sm.prose-gray.min-w-0.break-words.w-full  (text container)
          I: <p>actual question text</p>
```

AI messages use the same `data-testid="message"` but with `origin-left items-start` instead.

### Debugging History & Selector Choice

**Problem (pre-v7.7):** 0 questions detected. Button invisible until page refresh.

**Root cause:** ALL 6 primary selectors were guesses that don't exist in V0's DOM:
- `[data-role="user"]` — doesn't exist
- `[data-message-role="user"]` — doesn't exist
- `[data-message-author-role="user"]` — doesn't exist
- `[data-message-author="user"]` — doesn't exist
- `[data-testid*="user-message"]` — actual value is `"message"` (no "user" in it)
- `[data-sender="user"]` — doesn't exist

ALL 6 fallbacks also failed because V0 doesn't use:
- `justify-end`, `self-end`, `ml-auto` (V0 uses `items-end`, `origin-right` instead)
- `bg-muted`, `bg-secondary` (V0 uses `bg-v0-gray-200`)
- `[data-message-id]` (V0 uses regular `id` attribute with hash)

**Why button was invisible:** Boundary detection Strategy 2 used `[data-role="user"]` which also doesn't exist. No boundary found → button stays hidden. Fixing to `[data-testid="message"]` fixes both problems.

**Why `[data-testid="message"]` + class filter was chosen:**
- `data-testid="message"` is on ALL messages (user + AI)
- User messages have `origin-right` and `items-end` classes
- AI messages have `origin-left` and `items-start` classes
- Filtering by `origin-right && items-end` reliably distinguishes user messages

**Other rejected approaches:**
- Using bubble class `bg-v0-gray-200` — less reliable, could change with themes
- Using `role="listitem"` — matches both user and AI, same filtering needed
- Using the unique `id` attribute — IDs are random hashes, not predictable

---

## Base44

**Inspected:** Feb 16, 2026 (live site)
**Selector:** `[id^="message-"]` filtered by containing `.justify-end` child

### Real DOM Structure (A→J nesting)

```
A: div.flex-grow.overflow-y-auto.px-4.space-y-2.pb-4.scrollbar-auto-hide.relative.z-10  (scroll container)
  B: div.relative
    C: div#message-{uuid}.transition-opacity.duration-300  (message wrapper — matched by [id^="message-"])
      D: div.mb-6.relative.flex.justify-end.items-start.gap-2  (alignment — justify-end for user)
        E: div.text-sm.rounded-xl.p-3.bg-slate-200.max-w-[85%].min-w-[250px].relative  (bubble)
          F: div
            G: div.prose.dark:prose-invert.max-w-none.base44-markdown.relative  (text container)
              H: <p>actual text</p>
          I: div.text-xs.text-gray-400.mt-2.flex.items-center.justify-between  (metadata/timestamp)
        J: span.relative.flex.overflow-hidden.rounded-full.h-6.w-6.shrink-0  (avatar)
```

AI messages use `justify-start` instead of `justify-end` in element D, and `bg-white` instead of `bg-slate-200` for the bubble.

### Selector Rationale
- `id="message-{uuid}"` exists on ALL messages (user + AI) — needs filtering
- User messages have a `.justify-end` child div (right-aligned)
- AI messages have `justify-start` (left-aligned)
- Fallback uses `bg-slate-200.rounded-xl` bubble color (user-specific)
- Parent container has `id="chat-panel-container"` and `scrollbar-auto-hide` class
- Avatar spans (`rounded-full h-6 w-6`) appear after user bubble, before AI bubble

### Debugging History
- v7.4: Original mock worked but was not based on live DOM
- v7.7 (Feb 16, 2026): Rebuilt mock from live DevTools screenshot. Discovered real structure uses `transition-opacity duration-300`, `chat-panel-container` parent, `base44-markdown` text class, avatar spans with `rounded-full h-6 w-6`, and timestamp metadata rows.

---

## Emergent

**Inspected:** Feb 15, 2026 (live site)
**Selector:** `[data-testid^="user-message"]` with innermost deduplication
**Boundary detection:** Emergent-specific: `[data-testid="virtuoso-scroller"]` → use right edge directly

### Real DOM Structure (A→M nesting)

```
A: div[data-index="N"][data-item-index="N"][data-known-size="..."]  (virtuoso item wrapper)
  B: div.flex.justify-center.w-full.min-h-[1px]  (centering)
    C: div.w-full.hover:bg-rgba(255,255,255,0.02)  (hover background)
      D: div.mx-auto.px-4  (auto margin)
        E: div#user-task[data-testid="user-message-user-task"].relative.group.flex.justify-center  (OUR TARGET)
          F: div.my-4.group.flex.flex-col.space-y-[10px]...justify-end.items-end  (alignment wrapper)
            G: div.px-4.py-1.rounded-xl.rounded-br-none.bg-[#273638]  (the bubble)
              H: div.flex.items-start.gap-3  (content row)
                I: div.flex-1.min-w-0  (text wrapper)
                  J: div.prose.prose-invert.max-w-none  (prose container)
                    K: div.my-1.overflow-hidden.text-[#acfe3e6]  (font styling)
                      L: div.text-wrap.break-words  (text wrap)
                        M: p.my-4.font-['Inter']  (actual text)
```

Chat container uses virtuoso virtual scroller:
```
div.relative.flex-1.w-full.h-full.overflow-hidden  (chat panel — flex child)
  div.absolute.inset-0  (full coverage overlay)
    div[data-testid="virtuoso-scroller"][data-virtuoso-scroller="true"]  (scroll container)
      div[data-testid="virtuoso-item-list"]  (virtual list)
        div[data-index="N"]  (individual items — recycled on scroll)
```

### Debugging History & Selector Choice

**Problem 1: Ghost notch button invisible (stays at opacity 0 until hover)**

**Root cause (boundary detection failure):** The standard `_walkUpToChatContainer` walks up from a message element looking for a container with `width < 65% viewport`. But Emergent's DOM uses `div.absolute.inset-0` which can span the full viewport width (because its positioned parent `div.relative.flex-1.w-full` inherits width from the flex layout). Walking up past this point hits full-width elements that fail the width check → `getChatBoundaryX()` returns null → `.ai-nav-positioned` class never added → opacity stays at 0.

**Root cause (recovery failure):** The periodic boundary check (every 3 seconds) was resetting `_lastBoundaryX = null` before each call to `updateLeftChatPositions()`. This prevented the two-consecutive-stable-polls requirement from ever being satisfied via the interval. Even if boundary detection eventually worked (after the page fully rendered), the null reset killed it.

**Fix:**
1. Added Emergent-specific boundary detection: find `[data-testid="virtuoso-scroller"]` directly and use its `rect.right` as the chat boundary (bypasses the walk-up entirely)
2. Removed `_lastBoundaryX = null` from the periodic interval to allow late-rendering platforms to eventually achieve stable detection

**Why `[data-testid^="user-message"]` was chosen for message detection:**
- `data-testid="user-message-user-task"` is a clear, specific attribute
- Only exists on user messages (AI messages use different testid patterns like `assistant-message-*`)
- Deduplication filter (keep innermost only) prevents nested matches

**Other notes:**
- User message bubbles have `rounded-br-none` (bottom-right corner sharp), AI bubbles have `rounded-bl-none`
- Virtual scrolling means DOM elements are recycled — messages scrolled far out of view may not be in the DOM
- **Accumulative scanning**: Because of virtuoso, `scanConversation` uses accumulation mode for Emergent — it adds new messages to the list without clearing existing ones. This prevents the list from changing as the user scrolls. The Refresh button does a full reset.
- ~~**Scroll-through collection**: On panel open, script programmatically scrolls through the entire virtuoso container (250ms per viewport step) to force-render and collect all user messages, then restores scroll position.~~
  **❌ THIS IS NOT TRUE AND APPEARS NEVER TO HAVE BEEN** (corrected 2026-07-29, found by Codex review of PR #60). No such traversal exists in the userscript: enumerating every `scrollTop=` / `scrollTo(` / `scrollBy(` / `scrollIntoView(` call finds only Claude's jump machinery and click handlers, with no stepped loop; it is absent from `modules/` and git history shows no removal. Coverage on Emergent is therefore **only what the user has scrolled past**, retained by the accumulation below. This entry is struck rather than deleted because a doc that described an unbuilt mitigation as shipped is exactly why the gap survived — see `ROADMAP.md` backlog item 7.
- **Stale DOM references**: When clicking a nav item, the original DOM element may have been recycled. The click handler re-searches the DOM for a matching element at click time using `isConnected` check.
- **Broad fallbacks removed**: Fallbacks 3-7 (rounded-br-none, items-end, text-wrap, etc.) were matching AI agent status messages when user messages scrolled out of view. Only the primary selector and user-task ID fallback remain.

---

## Firebase Studio

**Inspected:** Feb 16, 2026 (live site)
**Selector:** `[class*="_chatMessage_"][class*="_isUser_"]` (CSS module pattern)

### Real DOM Structure (A→K nesting)

```
A: div._pane._rxexh_5[style="flex: 0.3 1 0; min-width: 300px;"]  (right pane in split layout)
  B: div._chatbox._vnhv_1
    C: div._chatMessages._vnhv_58
      D: div._chatHistoryContainer._qlgvg_1
        E: div._chatHistory._qlgvg_1._scrollEdges._tclap_1._standardFadeTop._tclap_5._standardFadeBottom._tclap_6  (scroll container)
          F: div._chatHistoryContent._qlgvg_25
            G: div._chatMessage._qlgvg_30._isUser._qlgvg_47  (user message — OUR TARGET, grid layout)
              H: div._messageAvatar._qlgvg_59  (user avatar with initial)
              I: div._messageBody._qlgvg_55  (message body)
                J: <p>actual text</p>
              K: div._messageAttachments._qlgvg_209  (attachments area)
```

AI messages have `_chatMessage._qlgvg_30` but NOT `_isUser_`. Last message may also have `_isLastInThread._qlgvg_55`.

### Iframe Architecture (Critical — Unique to Firebase Studio)

Firebase Studio is the only supported platform where the chat UI lives in a cross-origin iframe, not the top-level document. The script must inject into the correct iframe to find chat elements.

```
Top frame: studio.firebase.google.com (shell, ~157 elements, no chat)
  ├── iframe #1: 6000-firebase-studio-{id}.cluster-{hash}.cloudworkstations.dev/capra/...
  │     ← WORKSPACE: contains the chat UI above + app preview. THIS IS WHERE THE SCRIPT RUNS.
  │     └── nested iframe: same 6000-firebase-studio-... domain, path "/"
  │           ← APP PREVIEW: renders user's generated app (e.g., FridgeChef). Script must NOT run here.
  ├── iframe #2: firebase-studio-{id}.cluster-{hash}.cloudworkstations.dev/env/msg/...
  │     ← MESSAGING ENDPOINT: blank internal page. Script must NOT run here.
  └── iframe #3: accounts.google.com/... (auth)
```

**Port-prefixed hostnames:** The workspace uses `6000-firebase-studio-...` where `6000-` is a port prefix. The messaging endpoint uses `firebase-studio-...` (no port prefix). The `@include` pattern must match both, and the script uses `/capra/` path check to select only the workspace.

**Hostname format:** `{port}-firebase-studio-{numeric-id}.cluster-{alphanum-hash}.cloudworkstations.dev`

### Notes
- CSS module classes with dynamic hash suffixes (e.g., `_qlgvg_30`) — change between deployments
- We match the stable prefix part: `_chatMessage_` and `_isUser_`
- Split layout: preview iframe on left, chat on right (within the workspace iframe)
- Messages use CSS Grid layout (`grid-template-columns: 32px 1fr`) with avatar + body
- Multiple fallbacks: `_isUser_` alone, then `_chatMessage_` filtered by `_isUser_`/`isUser`
- `_scrollEdges._tclap_1` on the scroll container provides fade effects
- Tampermonkey `@grant GM_addStyle` creates a sandbox — `window._aiNavAlreadyLoaded` is NOT visible from DevTools console. Use console log messages to verify script execution.

### Debugging History
- v7.7 (Feb 16, 2026): Rebuilt mock from live DevTools screenshot. Real structure uses split pane layout with _rxexh hash classes, deep wrapper hierarchy (_chatbox → _chatMessages → _chatHistoryContainer → _chatHistory), grid-based message layout with avatar/body/attachments columns, and _scrollEdges fade effects.
- v7.8 (Feb 16, 2026): Discovered multi-iframe architecture. Script was injecting into wrong iframes (messaging endpoint and app preview instead of workspace). Fixed with broader `@include` pattern, `hostname.includes()` instead of start-anchored regex in `detectSite()`, and `/capra/` path discrimination to select only the workspace iframe. Three bugs fixed: (1) `@include` pattern too narrow for port-prefixed hostnames, (2) `detectSite()` regex rejecting port-prefixed hostnames, (3) script running in app preview and messaging iframes creating duplicate buttons.

---

## General Patterns

1. **Best selectors** (in order of reliability):
   - `data-testid` / `data-cy` attributes (Claude, Replit, Emergent)
   - `data-message-author-role` attributes (ChatGPT)
   - Stable class names (Gemini's `query-text`, Perplexity's `group/query`)
   - `data-message-id` + alignment filter (Bolt, V0)
   - ARIA roles + alignment (Lovable)

2. **Common pitfalls**:
   - CSS module hash classes change between deploys — match prefix only
   - Nested elements sharing similar attributes → deduplication needed
   - Subscription/warning areas can match broad selectors → explicit exclusion
   - `data-testid` vs `data-cy` — platforms use different conventions
   - Alignment classes differ: `self-end`/`justify-end`/`ml-auto` vs `items-end`/`origin-right`


## Probe D — no native scroll-to-index (2026-07-27, Chromium page realm, live claude.ai)

Run so nobody repeats the investigation. Rocksteady exposes **no usable imperative path**:

- **Keyboard:** `role="feed"` does not hold focus (`document.activeElement` never lands
  inside it); ArrowUp/PageUp dispatched at it move nothing. The sr-only arrow-key
  instruction notwithstanding, keyboard is not a scroll-to-index channel.
- **Sizer:** one `div[data-rocksteady-sizer][data-sizer-excess="0"]` carrying only the
  total height (372,642px observed). No per-row offsets, no serialised position map on
  any element.
- **`offsetTop` is NOT in container-content coordinates** — 0/32 samples agreed with
  rect-derived positions. Compute row positions as
  `el.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop`.
- **Local density** varies 1,033→1,221 px/row across regions (~18%).
- **Newton-step trial:** from the bottom, one move computed from purely local geometry
  (nearest mounted row's rect + local px/row) mounted row 0. Local measurement is a
  sufficient positioning primitive; a global average is not.

Context: Chromium, page realm. API-surface findings (attributes, focus behaviour) are
engine-independent; re-verify only if Firefox behaves visibly differently.

---

## Probe E — conversation payload thinking-block shape (2026-07-29, Chromium page realm, live claude.ai)

Measured by fetching one real conversation with the userscript's own parameters —
`?tree=True&rendering_mode=messages&render_all_tools=true&consistency=strong` — and counting
shapes rather than reasoning about them. **Context: 297 messages, one conversation (n=1), page
realm, Chromium.** This is the evidence rule C of the legacy-bookmark ladder rests on (DEC-034).

| Observation | Count |
|---|---|
| Messages in the payload | 297 |
| Thinking content blocks | 61 |
| Thinking blocks carrying `summaries: [{ summary }]` | **55** |
| Thinking blocks with no summaries array | 6 |

Two properties that matter, neither derivable from the DOM:

1. **Shape is `block.summaries[].summary`** — an array of objects, not a string. A defensive
   `Array.isArray` guard is required: a string-valued `summaries` would iterate per character.
2. **The DOM header truncates the summary for display.** A bookmark preview captured from the
   collapsed activity header therefore holds a *truncated* — and frequently *doubled*, the header
   text repeated — copy, while the payload holds the full text. Whole-string prefix matching fails
   **in both directions** on 3 of the 6 live shapes tested; a 40-character bidirectional probe
   binds all 6, each uniquely.

**Regression signal.** The migration diagnostic prints `summaries=<n>` per unresolved record. On a
conversation that visibly contains extended thinking, `summaries=0` means this shape moved and rule
C is dead. That is the check to run before re-deriving anything here.

**Limit of this probe:** one conversation. It establishes the shape exists and how it is displayed;
it does not establish a distribution across account types, models, or older conversations.
