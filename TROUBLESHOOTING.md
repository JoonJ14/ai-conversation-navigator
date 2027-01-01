# Troubleshooting

Platform-specific issues, root causes, and how they were resolved. Each entry follows the full diagnostic journey: what the problem looked like, why it was happening technically, what approach we chose and why, and how it resolved the issue.

If you run into a problem, check here first — you might find we've already solved it.

---

## Why v12.0 and v12.1 Exist — Claude Changed How It Renders a Conversation

**Read this before the two entries below.** They document *what broke and how it was fixed*.
This documents *why the fix had to be an architectural change rather than a repair*, and why it
took two releases. It is the piece that is hardest to reconstruct from the code, because the code
now looks like it was always designed this way.

### Nothing broke. That is the whole problem.

Claude did not ship a bug, remove an attribute, or change a class name. It shipped a **performance
optimization**: the message list became *virtualized with recycling*. The client keeps roughly three
to seven message rows mounted in the document and unmounts the rest. (Whether it destroys those nodes
or keeps a pool and swaps their contents has never been characterized on the live site — the repo
contains evidence pointing both ways. It changes how a stale reference fails; see "Why jumping had to
be redesigned" below.) On a 147-question conversation that is
about 3% coverage at any instant.

For Claude's users this is strictly good — a long conversation stops consuming hundreds of
megabytes and scrolls smoothly. Nothing about the page is wrong. The conversation is all still
there, in memory, in the client's own store.

It just isn't in the DOM any more.

### The assumption that quietly became false

Every version of this userscript before v12.0 rested on one unstated premise:

> **The DOM is the conversation.** If you want to know what the user asked, query the page.

That premise held on twelve of the fourteen platforms, and the architecture was built on it as
though it held everywhere: `getUserMessages()` is a `querySelectorAll` call, and the entire feature
set — navigation, search, summary, export, bookmarks, context tracking — is different views over one
DOM scan.

**It was already false on Emergent before Claude broke it.** Emergent has recycled rows via Virtuoso
since it was added in v7.7, so its Navigate list has only ever held the mounted window plus whatever
the user scrolled past. That was mitigated with accumulation and *documented* as also having a
panel-open sweep — a sweep that was never built (see the previous section). So the premise did not
fail for the first time in July 2026; it failed quietly in 2026 on a low-traffic platform, was
half-fixed, and the docs recorded it as solved. Claude is where the same failure hit a platform
enough people used to notice.

Virtualization did not make that premise *fail*. It made it **partially true**, which is far
worse. `querySelectorAll('[data-testid="user-message"]')` still returned results. Every result was
still a real user message. Every selector still matched. There were simply three of them instead
of 147, and nothing in the browser reports that as an error.

So the tool reported success on 3% of the data:

| Feature | What the user saw | What was actually happening |
|---|---|---|
| Navigate | a short list that *changed while scrolling* | it was listing the viewport, not the conversation |
| Search | "no results" for text they clearly remembered writing | it could only search the mounted window |
| Summary | a segment map of the last few turns | it segmented 3% and presented it as the whole |
| Export | a markdown file missing almost everything | **with an authoritative `**Messages:** 8` header** |
| Context bar | implausibly low percentage | measuring `innerText` of a container holding 3 turns |
| Bookmarks | a jump to the **wrong message**, highlighted as correct | the position fallback resolved to whatever was mounted |

The export line is the one to sit with. A truncated file is recoverable. A truncated file that
*states its own completeness* is a data-loss bug that the user has no way to detect.

This failure mode was distinct enough from anything previously seen that it was given its own
category in the project's risk model — **Layer 4: state breaks** (DEC-022). Layers 1–3 either
degrade visibly or crash something. Layer 4 is the only one that **reports success on a fraction
of the data**, which is precisely why it went unnoticed for a full release cycle: a four-question
panel on a 147-question conversation looks exactly like a short conversation.

### Why the obvious repairs do not work

Three fixes suggest themselves immediately. All three are dead ends, and knowing *why* is what
justifies the size of the change that was actually made.

**"Update the selectors."** There is nothing to select. The nodes do not exist in the document.
This is the reflex response to a broken integration and it is exactly wrong here — the selectors
were never the problem, and a selector refresh would have produced a green diff, a shipped
release, and zero improvement. (There *was* a genuine selector drift underneath, found during the
same investigation, and the fallback chains had been silently absorbing it. Fixing it changed
nothing about coverage.)

**"Scroll the conversation to load everything, then scan."** On Claude this fails for two measured
reasons. First, a sweep across 0/25/50/75/100% of a 96-turn conversation kept the identical three
turns mounted at every stop — cumulative unique total **3**, no accumulation at all. Second, even a
sweep that did accumulate would be prohibitive: the scroll container measured 372,642 px against a
746 px viewport, so a viewport-step sweep at ~250 ms is roughly 500 steps — minutes before the panel
can be drawn, on every conversation.

It is worth stating what this does *not* prove, because an early draft of this section got it wrong.
It does not establish that sweeping is a bad idea in general — on a platform with short sessions a
sweep may be the entire fix, and the question is properly **"does it virtualize, *and* is a sweep
viable here?"** (comparison table: `DOM-REFERENCE.md` → "Two questions, not one"). What made the
draft wrong was citing Emergent as the working counterexample. Emergent recycles, but it has **no
sweep** — the panel-open traversal its documentation described for five months was never built, so
its real coverage is only what the user has already scrolled past. A claim inherited from a document
rather than checked against the code; see backlog item 7 in `ROADMAP.md`.

**"Cache what we see as the user scrolls."** This produces a partial, stale, order-unknown record
that depends on where the user happened to look — and it fails the moment they open a conversation
and use the panel without scrolling, which is the normal case. It also cannot answer the question
the panel exists to answer: *how many questions are there?*

### What the fix actually required

If the DOM is no longer a complete record, the tool needs a source that is. The conversation is
already in the browser — Claude's own client downloads the whole thing on page load and *chooses*
to render a window of it. So v12.0 reads that same conversation JSON directly and builds an
**API-backed conversation index** (DEC-021), with the DOM scan demoted to a fallback.

Three constraints shaped how, and each one is a scar from an earlier incident:

1. **It is an ordinary outbound request, not fetch interception.** v11.6 taught this the hard way:
   replacing `window.fetch` from the Tampermonkey sandbox crashed claude.ai to a black screen on
   Firefox when a vendor bundle called `.bind()` on it (DEC-019/DEC-020 — a Layer 3 *execution*
   break, where our code kills the host page rather than degrading our own features). The index
   uses `GM_xmlhttpRequest`, which touches no page globals — and, since v12.9, a plain `fetch` as its
   second transport, which calls `fetch` without replacing anything (DEC-045).
2. **It walks the message tree from the current leaf**, so questions the user edited or
   regenerated away do not reappear as if they were still part of the conversation. A flat list of
   all messages would be wrong in a different direction.
3. **When the read fails, the panel says so.** A degraded state is labelled in the UI and exports
   taken in that state carry the caveat in their header. The v12.0 bug was silence about
   incompleteness; a fix that reintroduced silent incompleteness on the error path would have been
   the same bug wearing a different hat.

### Why jumping had to be redesigned too

Reading the conversation solves *listing* it. Clicking a row is a separate problem, and it is the
one that makes recycling genuinely hard.

Pre-v12.0, "jump to question 47" meant: keep the element you found during the scan, call
`scrollIntoView` on it later. Under recycling a stored element stops being a reliable handle, and
**how** it fails depends on which kind of virtualizer you are on:

- **Detach and remount** — the row is destroyed, the stored reference is left `isConnected === false`,
  and `scrollIntoView` on it does nothing at all: a silent no-op, no error, no movement.
- **Same-node repurposing** — the node is kept and its content swapped, so the same call lands
  confidently on the **wrong message** and reports success.

**Claude has shown evidence of both and neither has been characterized live** — the bookmark icon
guard exists because a node was observed being reused for a different message, while the virtualizing
mock models destroy-and-rebuild and the suite asserts `isConnected === false`. A mock is a model, not
a measurement of the site.

That ambiguity is itself an argument for the design chosen: both failure modes are unacceptable,
neither throws, and no cheap validity check covers both. Re-identifying on arrival covers all of it
without needing to know which the platform is doing this week.

The replacement (DEC-027) inverts the order of operations: **aim, land, then resolve on arrival.**
The jump estimates a scroll position, waits for the virtualizer to mount whatever belongs there,
and only then identifies the target among the rows actually present — by the message's own text
first, then by structural position. If it cannot identify the target after arriving, it **refuses
and says so** rather than scrolling somewhere plausible.

That refusal is a deliberate product decision, not a limitation. On a virtualized list a
navigation tool has exactly two possible failure modes, and only one of them is acceptable:
landing on the wrong message *silently*, or admitting it could not find the right one. The second
is annoying; the first destroys the user's trust in every jump that came before it.

### Why bookmarks needed a whole second release

v12.0 fixed listing and jumping. Bookmarks looked fine — new ones worked — so they were not
obviously part of the same problem. They were, and the reason is a distinction worth internalising:

> **A bookmark stores an identity. Pre-v12.0 it was storing a position.**

Old records key to a hash of *(message text + its index in the DOM enumeration)*. Under a static
DOM that index is stable, so a position behaves like an identity and the difference never shows.
Under recycling the index means nothing, and worse, a hash keyed to it can *collide with a
different message* that now happens to sit at the same position. That is how a bookmark jumps
somewhere wrong and highlights it as correct.

v12.0 re-keyed bookmarks to message UUIDs and deleted the positional fallback. But that only
helped bookmarks created *after* the change. Every pre-existing record still carried a hash and no
UUID — and without a UUID a click cannot enter the jump bridge that pages the virtualizer to an
unmounted message. Those bookmarks resolved **only while their message happened to be on screen**,
which on a long conversation is never.

So they were silently dead, in a released version, for every existing user. v12.1 exists to
recover them, and the design principle it settled on generalises beyond bookmarks:

> **You cannot rewrite a stored record into a new identity scheme. You have to *earn* the new
> identity from evidence the old record already carries, and refuse when the evidence is
> insufficient.**

That produced the evidence ladder (DEC-034): several matching channels of differing strength, all
uniqueness-gated, plus one **proof-grade** channel that reproduces the stored hash against
currently rendered text — where equality is identity rather than inference. And it produced the
rule that a proof channel must never have its inputs destroyed by an inference channel that ran
first (DEC-035), which was a real bug: the migration was overwriting the very hash the proof
channel needed, making a wrong guess permanent *and* unverifiable.

### Why it took two releases instead of one

Honestly: because the second problem was invisible while the first one was being fixed. Bookmarks
kept working throughout v12.0 development — the ones being created during testing were new, and
new ones carry UUIDs. Nothing in the test suite modelled a record created by an older version of
the software, and no amount of reviewing v12.0's diff would have surfaced it. It took the owner
installing the release and clicking a bookmark made months earlier.

That is the generalisable lesson, and it is the reason `DEC-031` (a live confirmation certifies
one commit) and `DEC-028` (a fixture's defaults are part of the finding) both exist: **a test
suite models the world you thought to model.** Data written by previous versions of your own
software is part of the world and is easy to leave out of it.

### This will happen to the other platforms

Virtualization is not a Claude quirk. It is the standard answer to "our chat page gets slow on long
conversations", and every platform this userscript supports will eventually have that conversation
internally. **Claude was not even the first here** — Emergent has used a Virtuoso recycling scroller
since before this was recognised as a category, and is *not* adequately handled (backlog item 7).
Gemini's status was contested (two docs said it virtualizes, the registry said it does not) until it
was measured on 2026-10-31 [Chrome + Tampermonkey, the owner's profile, visible tab; DOM-REFERENCE, Gemini;
DEC-057]: it keeps every loaded turn and pages history in 10 at a time as the view reaches the top. It
lazy-renders off-screen turns (`content-visibility: auto`, an estimated 500 px) without unmounting them. That
is not Layer 4 recycling, but it breaks an unchecked glide (the Gemini far-jump entry below). As of the last inspection (February 2026, before anyone was looking for this)
Grok rendered long threads the naive way Claude used to (ChatGPT has windowed since v12.10, DEC-046; Gemini is
measured above) — treat that as the last
observation, not as current fact.

**When one of them does it, the tool will not report an error.** It will quietly start describing
a fraction of the conversation, exactly as it did here, and the test suite will stay green. So the
detection has to be deliberate and periodic rather than reactive:

```js
// Run on a conversation you KNOW is long, on each platform:
document.querySelectorAll(SELECTOR_FOR_THAT_PLATFORM).length
```

A single-digit answer on a long conversation is the first signal — but it is only the first, and the
full procedure has four steps, in `DOM-REFERENCE.md` → "Virtualization status". Do not shortcut it.
Two of the steps exist because shortcutting produced wrong answers here:

- **Validate the selector before concluding anything.** A drifted selector gives the same
  single-digit, flat count as recycling, and this project has had drift sit unnoticed for months.
- **A flat count proves recycling — it does not prove a sweep is futile.** The recycler exposes
  *different* rows as the container moves, so a stepped sweep can accumulate the whole conversation
  even though the instantaneous count never rises. Only an incomplete union, or a sweep too slow to
  run on panel open, forces a non-DOM source. Claude was ruled out **on cost** (~500 steps, minutes
  per panel open); its coarse five-position sweep never accumulated past 3, but the fine-grained
  union was never measured. Cite that precisely — it is Claude's result at Claude's resolution, not
  a general law.

Per-platform status and the check procedure live in `DOM-REFERENCE.md` ("Virtualization status").
**What to actually do when one of them flips is in `ROADMAP.md` → "Porting the Layer 4 response to
another platform"** — the order of operations, and an honest accounting of scope: the existing
mechanisms are Claude-gated, so they are designs to extract rather than machinery to call.

And note what could *not* have caught this: the Playwright suite was green throughout, because
every mock page mounts all of its turns permanently. **A suite of static mocks structurally cannot
fail on a Layer 4 break.** `tests/mock-pages/claude-virtualized.html` exists for exactly that
reason — 40 turns, 3 mounted, the rest genuinely removed from the document rather than hidden with
`display: none`, which does not reproduce the failure. Any new virtualizing platform needs a mock
of that kind before its fix can be called verified.

**Further reading:** DEC-021 (the index and the tree walk) · DEC-022 (the Layer 4 category) ·
DEC-027 (resolve-on-arrival) · DEC-034 (the evidence ladder) · DEC-035 (proof outranks inference) ·
`ROADMAP.md` "Platform Risk Model" for all four break layers · the two entries below for the
symptom-level detail.

---

## RESOLVED (v12.25) — Gemini's rebuilt page: jumps and bookmark flags gone, while the list still worked (2026-12-31)
**Layer:** 1 | **PR:** #122 | **Decision:** DEC-077

**Symptom.** v12.24, four browsers of the live session: Navigate listed every question in order, but the jump to question
1 failed, no message had a bookmark flag, and `data-acn-index-check` was not "ok". 44 of 51 Gemini selectors
matched nothing.

**Why only half of it broke.** Since v12.19 the list, Search and the export come from Gemini's history read, which did not
change. Jumps and flags need the turn's element, and every function that found one named the old containers itself. The
self-check compares the page with the index, and with no turn found it had nothing to compare.

**Diagnosis.** The owner's Chrome still got the old page, so the new one was read in Navi Mac's Chrome (test account, a
structure capture and an id check; counts and shapes only). The question that decided the design was whether the 16-hex id
was still there, because bookmarks are keyed by it: it is, on the answer element, equal to the history's id 3 of 3.

**Solutions considered.**
- *New selectors in each function:* the shape of the v12.24 break. Rejected for one block of helpers.
- *Replace the old selectors:* rejected, both pages are live.
- *Match turns by position:* rejected by the owner's rule and by DEC-053: a partial page has the wrong positions.

**What the first version missed, found in review.** The id sits on the answer, so a question whose answer was stopped,
failed or has not started has none. The first build then dropped a correct index ("a turn carries no id"), and left a new
such question out of Navigate and the export without a word. Each place was first patched by itself; Codex's first round
showed the patches disagreeing, and they became one alignment (`gmIxAlign`).

**The bookmark that kept being bound to the wrong question.** Bookmarks made before v12.17 store a place, not an id, and
are bound to a turn once text, place and uniqueness agree. If a failed question is missing from the history, its retry
takes its place and passes all three. Rounds 2, 3 and 4 each found a further variant (the failed one on the page; above
the loaded part; before the first loaded turn). Two were reproduced on the previous build (N10, N11) and one more (N13).
No test on that page can tell them apart, so binding there was removed.

**Lesson.** A rule that needs a fourth exception is the wrong rule. And ask of any new id where it sits, and what has no
id yet.

**Verification.** CHANGELOG 12.25, Results. Not verified live: older turns, far jumps and the gallery on the rebuilt page;
whether Gemini ever leaves a failed question out of its history.

---

## OPEN — Perplexity: the thread read answers 403 to the test account, so Navi lists the page's questions only (2026-12-31)
**Layer:** 3, the quiet face, or an access rule (not known) | **Change in Navi:** none

**Symptom.** Navigate shows "Showing only on-screen messages", bookmark flags have no key and standing bookmarks fail. The
session's loads took about 275 s against about 80.

**Measured.** v12.24, Navi Mac Chrome, test account, a three-question chat at `/session/<uuid>`:
`GET /rest/thread/<uuid>?limit=50&from_first=true` answers 403 through `GM_xmlhttpRequest` and through `fetch`; no
challenge page was seen; `/rest/billing/quota` answers 403 too, other reads 200. The same day the owner's own account got
200 with `entries` for three threads, also at `/session/`. So neither the address kind nor Navi's request form explains it.

**Ruled out:** a changed answer shape (the owner's reads parse), the address kind, a transport fault. **Not known:** whether
the account, its plan, its network or its use is what is refused.

**Why nothing was built.** A 403 is a refusal; the owner's rule is to stop and not work around it. Navi already says in the
panel that the full history is unavailable. If ordinary users report the same banner, start here.

---

## RESOLVED (v12.24) — Claude: answer bookmarks far up a long chat failed while questions landed (2026-12-30)

**Phase:** v12.24 | **Severity:** Medium-high — answer bookmarks (and Search and Summary answer jumps) on Claude chats
where a question carries a second, empty answer entry, and answer flags there | **Status:** fixed in v12.24 (DEC-076);
live on Chrome only; Safari and Firefox owed (DEC-031)

### Symptom
The owner's report on v12.23 (2026-12-30, Safari + Userscripts, a 61-question chat): Navigate to Q1, Q2 and Q3
worked, but the bookmark on the answer to Q19 failed. On v12.22 it did not move and said the message is not rendered;
on v12.23 it moved up a little, then said the same.

### Measurement context
Chrome + Tampermonkey, the owner's profile, a visible tab, v12.23 and then each v12.24 build installed, `acnJumpDebug`
on, the page realm for the measuring helpers and read-only GETs, 2026-12-30. Chats `146d65d2` (62 questions, the
owner's case reproduced on a chat of the same shape), `38aa0886` (106) and `6e1441cf` (248). Test bookmarks made and
deleted by the agent; the owner's own untouched.

### Diagnosis / root cause
1. **Reproduced on Chrome, v12.23, `146d65d2`:** the A19 card from the bottom: `paged in 3 page(s), rows 32 -> 124 of
   124 …, end=start`, then `EXIT=nudge-cap` with A19's row mounted, and the toast.
2. **The rows:** 124 rows for 126 path entries. Two questions carry a second, completed answer entry with no content,
   which the page draws in the first answer's row (DOM-REFERENCE, "December 2026"). Navi counted it as a row of its
   own, so every row past it was one off, the pairs in view disagreed across it, and the loop gave up.
3. **The same on a 248-question chat** (`6e1441cf`, 19 such entries): the A100 card ended `nudge-cap` (on a v12.24
   build that still counted them), and flags on those questions' answers made "A#?" (not a sole answer).
4. **Attachment-only questions gave no pair:** the question after A19 has files only; its row has no user-message node,
   so Navi never read its key, and once Q19 scrolled out the landing had no adjacent pair.

### What was tried
- **An offset rule for merged rows in the pairs:** the loop landed, the landing did not. Reverted.
- **Trusting the answer row's own key** (its question's uuid plus `-hub-reply`) for the jump and the placement: it
  landed every case tried live, but three review rounds (8 CRITICALs) kept finding ways around the guards against a
  key that names another answer, and the live A100 failure showed the row model was still wrong. Removed.
- **Counting rows as the page draws them:** kept.

### Fix
The render predicate treats an empty answer entry right after an answer as no row (`inPrevRow`); the sole-answer rule
and the pairs' exactness skip it; an attachment-only question's row is identified by its own key and counts as a
neighbour; stored rows' stamps count drawn rows (`pendingShiftRows`), a v12.23 stamp is read only on a chat without
merged entries, a record with no stamp never once the paged page has been seen, and a stamped record never without
the history marker.

### Verification
See CHANGELOG 12.24. Live on Chrome, the final build: every answer and question jump tried on the three chats landed
with no toast, and the page-in reported "the rows line up with the index again".

### Lesson
A path entry is not a row. When the page draws two entries in one row, every count-based mapping below it shifts;
model the page's rows, and prefer that to trusting a new identity the review cannot bound.

---

## RESOLVED (v12.23) — Claude's paged history: jumps stopped landing once a chat grew past its first page (2026-12-29)

**Phase:** v12.23 | **Severity:** High — Navigate, bookmarks, Search and Summary jumps on any Claude chat longer than
its first 32 messages | **Status:** fixed in v12.23 (DEC-075); live on Chrome only; Safari and Firefox owed (DEC-031)

### Symptom
The owner's report (2026-12-29): in a Claude chat that had grown by about 5 to 10 messages, jumps stopped landing, with
"That message is not currently rendered"; some jumps did not move the page; after scrolling up by hand a jump went past
the message or stopped short. The chat was not named; the browser, by the owner's recollection afterwards (2026-12-29),
was Firefox ("i believe it was firefox"), with the same symptom as the agent's Chrome reproduction.

### Measurement context
Chrome + Tampermonkey, the owner's profile, a visible tab (943×673, scroller 673 px), Navi 12.22 installed, chat
`3d7b6dc1` (140 questions, 280 path entries, Opus 5), `acnJumpDebug` on, the page realm for the measuring helpers and
read-only GETs; 2026-12-29. Every target found by its own `data-turn-key`, never by text.

### Diagnosis / root cause
1. **The page changed first.** `aria-setsize` read 32 with rows 28-31 mounted, and Navi's own warning said "predicted 280
   rendered rows, aria-setsize reports 32". Scrolling to the top grew it 32 → 62 → 90 → … → 280, each page a
   `ReadConversationHistory` request, with every row renumbered from 0 (DOM-REFERENCE, "December 2026").
2. **The log named each exit.** Navigate to Q1 from the bottom: `ARRIVE via extreme-row row=0` at path 248 (the row-0
   rule took the oldest loaded row for Q1); Q70: `EXIT=no-progress` (the target, path 138, below the loaded part, which
   began at 158; the loop aimed at row 138 and clamped). The failed jumps restore the start position, which is why the
   page "did not move".
3. **With everything loaded,** Q70 still toasted: `EXIT=no-progress` after 22 iterations, the trace showing the high
   bound set to row 276 at the view's 145,112 px. The median pair was a pinned-tail row: the answers' keys
   (`<question uuid>-hub-reply`) gave no pairs, so the cluster held one and the tail two.
4. **A70's flag stayed "A#?":** `_ciSnapshotRows()` kept the load-time 32, so an answer at row 139 was never placed.
5. Measured, not inferred: items 1–4. Inferred: that the owner's chat crossed 32 messages between the bookmark that worked
   and the jumps that failed (the owner's chat was not named, so it was not checked).

### What was tried
- **Page only to the target, then translate rows in the loop:** set aside (the loop's aim, extremes and anchors all
  read row numbers; the spec: do not redesign the jump). Paging everything first keeps the loop in the model it was
  built for. Its cost is latency on very long chats (ROADMAP 33).
- **Stored bookmark rows (Tier 3 rounds 1-4):** a row number taken while history is held back names another message
  after a page. Tried in order: keeping no row (a rowless record reached the pre-v12.0 text match), the whole history's
  numbering (regressed v12.22's own records and checks), the row count as a stamp (an appended turn plus a reload fooled
  it). Kept: the shift, how many messages lie before row 0 (`pendingShift`), which an appended turn does not change and a
  page or a reload does.

### Fix
DEC-075, and CHANGELOG 12.23: the page-in, identity over counts, the boundary in the page's numbering, the in-view
anchor and tail exclusion, the landing below the header, and stored rows read only at their own shift.

### Results & verification
- [live, the agent's check, not acceptance: Chrome + Tampermonkey, the owner's profile, a visible tab, chat
  `3d7b6dc1`, 2026-12-29] **v12.22:** Navigate and the Q#1 card to Q1 from the bottom: 3 of 3 each on the wrong
  message, no toast; Navigate, the Q#70 and A#70 cards to Q70/A70 from the bottom and the A#1 card: the toast, 3 of 3
  each; with the history loaded by hand, Navigate to Q70: the toast 3 of 3; Q140 and A140 from the top: landed.
  **v12.23, the final build (`058785e`, verified by its log line's source line):** 32 of 32 jumps landed in one click
  with no toast, the target in view below the header and still there 2 s later: the first click after a fresh load for
  Navigate Q1 and Q70 and the Q1, A1, Q70 and A70 cards; then Navigate Q1 (2), Q70 (3) and Q140 from the top (3), and the
  six cards from their opposite ends (3 each). The page-in: 8 pages, 32 → 280 rows, 3.5–4.9 s. The test card on A70,
  "A#?" on v12.22, read "Answer to Q#70".
- [live, the same context] **The meter** on an Opus 5.6 chat (`165b2f2c`): v12.22 `limit=200000`, "17%", "~34.2K / 200K
  tokens (est.)", line `claude-opus-5-6 · 200K window`; v12.23 `limit=1000000`, "3%", "~34.2K / 1M tokens (est.)",
  "Opus 5.6 · 1M window". No Sonnet 5.6 chat exists to read; the one Sonnet 5.5 chat was not opened (`check-ctx-limit`
  L14 covers its 500K).
- **Not checked live:** Safari + Userscripts and Firefox + Tampermonkey (owner acceptance, DEC-031); a chat that grows
  while you watch (the chat at rest failed, so the growing case was not needed); the owner's own chat (not named).
- [probe, Playwright, headless, this Mac] `check-claude-paged-jump` 17 of 17 on this build; v12.22 fails 13 (PJ3 and
  PJ14/PJ15, the guards, and PJ11's unmeasured run pass on both). Every fix has a mutant its check fails on (the commit
  messages). `check-ctx-limit` 15 of 15; v12.22 fails L12-L14.
- [local, Playwright, headless, this Mac, 2026-12-29 02:26–03:08Z, head `058785e`] `npm test` 562 of 562 on Chromium,
  Firefox and WebKit (no retries); every probe on Chromium, and the 15 three-engine probes on Firefox and WebKit: 51 of
  51 runs exit 0. `check-claude-far-jump` 25 PASS lines per engine (its own 8 and the paged probe's 17);
  `check-ctx-limit` 15.
- [review] Tier 1 Fable, Tier 2 Opus, Tier 3 the Codex CLI on `gpt-6.3-astra` at xhigh (the owner's model choice that
  day, in place of the start file's `gpt-6.2-astra`), five rounds, the cap: 1 CRITICAL / 9 WARN, 4 / 8, 6 / 3, 1 / 5,
  1 / 4; the last round's fixes were reviewed by no local round (GitHub's Codex next) (`reviews/review-2026-12-29-058785e.md`).

---

## RESOLVED — Summary Generate/Export Freezes Firefox on Long Conversations (since v12.0)

**Severity:** Medium-High — features completed correctly, but the tab near-froze |
**Status:** **RESOLVED.** Fix live-confirmed 2026-07-31 (owner, Firefox + Tampermonkey, the real
~147-question conversation, probe build 12.4-perf1 over the PR #66 head): no
"slowing down Firefox" banner, export = cache HIT at 11ms with no second computation,
dedup 1ms over 1,135 candidates. **The residual was then resolved too** — v12.5 cut the map's
segment-merge churn and generate now runs ~1.2s live, and **ROADMAP item 11 is CLOSED by owner
decision** ("~1.2s is good enough, and correctness outranks further optimization"). See
"Residual resolved 2026-07-31 — v12.5" below | **Reported:** 2026-07-30

> **Heading corrected 2026-08-05.** This entry read `## OPEN` with a status line still quoting
> the pre-v12.5 residual (~7.7–8.5s, item 11 as the open follow-up lever) — while its own body,
> a hundred lines down, recorded that residual as resolved. A cold session reading only the
> heading would have reopened performance work the owner had explicitly closed. The body was
> right; the headline was two releases stale.

### Symptom

On a ~147-question conversation (Firefox + Tampermonkey, v12.3), clicking Summary → Generate or
Tools → Summary export locks the tab long enough that Firefox shows its **"This page is slowing
down Firefox"** banner. The operation eventually completes and the output is correct. The owner
reports this has been consistent **since v12**, not new to v12.3 — which fits: v12.0 is when the
summarizer started receiving the whole conversation instead of the ~3 mounted turns.

### What is known from the code (read, NOT yet measured — do not fix from this list)

1. **The summary export pays full price twice.** `exportSummary` → `getSummaryForExport()` →
   `generateFullSummary()` — a complete fresh analysis, even seconds after the panel generated.
   Nothing memoizes on `ciIndexStamp()`.
2. **The entire pipeline is one synchronous main-thread block.** `_sumBuildConversationMap`'s
   word-overlap segmentation (per-message `split(/\s+/)` against a rolling window), topics, key
   points, `_sumScanEntities`, `_sumBuildSubSegments`, inventory — then render. The genBtn
   handler's 40ms `setTimeout` delays the freeze; it does not chunk it.
3. **Cost scales with total characters.** The mock's messages are ~70 chars; real messages are
   paragraphs. A green, fast suite says nothing about this (fixture defaults are claims about the
   environment — DEC-028).

### Measurement plan (next session's priority 1)

Instrument the phases of `generateFullSummary` (`console.time` per sub-function in a probe build)
and run on the live 147-question conversation, Firefox, visible tab. Deliverables: per-phase ms,
total ms, and the double-run confirmation for export. Only then choose:
**v12.4** if memoize-per-index-generation + reuse-for-export + chunking suffices;
**v13** if the pipeline needs restructuring (owner's explicit framing, 2026-07-30).

### Measured 2026-07-30 — synthetic contexts (probes/; live Firefox+Tampermonkey run still pending)

**Context of every number below:** Playwright Chromium 145 and Firefox 146 on the Linux DGX,
page realm (no Tampermonkey sandbox), `claude-virtualized.html` + GM shim serving a seeded
paragraph-scale payload (`probes/perf-payload.js`; avgUser≈305, avgAi≈2,200 chars/message —
the committed harness fixture's ~70-char messages measure the wrong environment). Headless
and headed (visible window) produced the same numbers; both engines agree on attribution.
Firefox `performance.now` granularity is 1ms (probe-reported), so inner sub-ms sums are
statistical estimates; phase-level numbers are exact enough at these magnitudes.

1. **The quadratic term — and the freeze mechanism — is `_sumDeduplicatePoints`.** Key-point
   candidates grow linearly with conversation length (q=25→90 points, q=147→673, q=200→943),
   the dedup compares every kept pair via `_sumWordOverlap`, and **every comparison re-tokenizes
   both texts** — at q=147 baseline: 111k overlap calls, 224k `_sumTokenize` calls, ~1.2s of the
   ~1.9s Firefox total. All of it feeds `.slice(0, cap)` with cap ≤ 10: the O(p²) pass runs
   BEFORE the cap. (`_sumExtractKeyPoints` at 8277, `_sumDeduplicatePoints` at 8266.)
2. **Freeze magnitude reproduced by scaling text to the real payload's size.** With
   `PARA_BOOST=3 KP_RATE=2` (avgAi≈6.5KB, ~1MB total text — the live payload is multi-MB
   JSON): **11.5s synchronous block per generate in Firefox, 9.1s of it in dedup** (3,504
   points → 838k overlap calls → 1.68M tokenize calls over 202M chars). Panel-open +
   export ≈ 23s of blocked main thread — "slowing down Firefox" banner territory.
3. **The export double-run is confirmed numerically at every size and in both engines:**
   run#3 (`exportSummary` → fresh `generateFullSummary`) costs ≈ the preceding generate run.
4. **The second phase is the map** (~2s at 1MB text): `_sumBuildSubSegments` re-runs on every
   post-merge rebuild, and per-segment `_sumExtractTopicsFromText` re-tokenizes joined segment
   text (869 calls / 2.15M chars at q=147 baseline). `mergeExcess` appears only at q≥147
   (~0.1–0.5s). Roughly linear in text volume with a large constant.
5. **The freeze is analysis, not DOM:** render ≤50ms, post-turn layout gap ≤135ms, topics
   ≤300ms, stats+inventory ≈0 in every run.

Implication (for the decision, not a change made): the dominant term dies with dedup-side
memoization/early-termination at the cap, and the double-run with memoize-per-`ciIndexStamp`
reuse — small-fix shaped. **The decision stays gated on the live run** (probes/README.md
Path A: instrumented probe build + one-shot owner procedure), per the owner's framing.

### Fix measured 2026-07-31 — v12.4, same synthetic contexts (Firefox 146, q=147, seeded payload)

The owner authorized proceeding to the small fix on the synthetic measurement. v12.4 =
`_sumDeduplicatePoints` stops at the cap (output-identical: append-only kept list, so the
first `cap` appends cannot be changed by later candidates) + `getSummaryForExport` reuses
the panel's computation keyed by `{ciIndexStamp(), provisional-set signature}` (content
identity, not count — a Tier 3 skeptic proved count-membership swaps under a frozen
stamp are a steady state during retained-degrade backoff). Before/after on the
same machine, payload and interactions:

| Config | v12.3 generate | v12.4 generate | v12.3 keyPoints | v12.4 keyPoints | v12.3 export | v12.4 export |
|---|---|---|---|---|---|---|
| q=147 baseline (~363KB text) | 1,920–1,990ms | **767–826ms** | 1,188–1,195ms | **21–26ms** | 2,179ms (full re-run) | **cache reuse — no recompute at all** |
| q=147 boosted (~1MB text) | 11,229–11,751ms | **2,180–2,605ms** | 8,932–9,018ms | **49–58ms** | 11,336ms (full re-run) | 2,164–2,379ms (recompute — see below) |

- **Output equivalence verified empirically**, not just argued: the exported summary files
  (key-point-rich probes payload, both scales) are byte-identical between v12.3 and v12.4
  builds except the date line — Key Points sections included. **Scope (Tier 3 skeptic):
  this measurement exercises only the API-text derivation branch** — the probe never
  scrolls between generate and export and its mock renders no `pre`/`img`/`a` — so it
  proves the dedup change and structurally cannot see the mounted-window
  entities/inventory nuance, which is a separate, documented cache property (see the
  `getSummaryForExport` comment and TESTING.md).
- **The boosted export recomputed CORRECTLY, and the cause was measured, not guessed:**
  the probe logs both sides of the cache key; it showed `cached stamp …|g1` vs
  `current …|g2` — the larger payload's second index build re-mints the generation
  between the panel's generate and the export, and the cache must refuse a moved stamp
  (that refusal is the same guard `_sumScrollToElement` relies on). On the base payload
  the rebuild lands before the panel opens and the export reuses (`exportRecomputed=false`,
  zero additional cost). Either way the worst case is now one ~2s recompute, not an ~11s
  double-payment.
- Remaining cost is the map (~2s at ~1MB: per-segment re-tokenization + sub-segment
  rebuilds) — linear, and the v13 lever if the live numbers still show pain.
- S5 fixture gates both cache directions with named killing mutations (TESTING.md).

### LIVE-CONFIRMED 2026-07-31 — owner, Firefox + Tampermonkey (GM-sandbox), visible tab, real ~147-question conversation, probe 12.4-perf1 over the PR #66 head, perf.now granularity ~1ms

- **Symptom resolved:** no "slowing down Firefox" banner; owner reports "significantly
  faster" against an accidental same-day v12.3 control run (they had been testing 12.3
  believing it was 12.4 — an inadvertent A/B on the same conversation).
- **Both fix mechanisms confirmed in the target realm:** `keyPoints` 89/81ms with
  `dedup` at **1ms over 1,135 candidates** (the term that cost ~9s at this scale
  pre-fix), and the export a **cache HIT at 11ms, no second computation**
  (`export cache: …|g2 == …|g2, provSig.len:0 -> HIT`).
- **Residual, measured (both results kept per the contexts rule):** generate totalled
  **8,545ms / 7,659ms** — far above the synthetic ~2s at ~1MB. The gap is the map's
  segment-merge churn, which the seeded payload's topic-block structure
  underrepresents: live, ONE generate ran `_sumBuildSubSegments` **431×** (6.2–6.9s
  inclusive) and `_sumExtractTopicsFromText` **3,895×** over 27.1M chars (5.5–6.1s
  inclusive), with `_sumMergeExcessSegments` alone at 5.2–5.7s — real vocabulary
  produces many initial segments, and every merge re-tokenizes whole segments.
  Render 66/67ms; post-turn gap ~220ms. This is a lesser, banner-free cost, recorded
  as ROADMAP item 11's follow-up lever (per-message token memoization / merge-loop
  restructuring), not a v12.4 blocker.
- **Re-confirmed same day on the round-5 head `ce26aa6`** (cache release at
  `ciBuildIndex` commit): immediate export `HIT` at 3ms; after a live send the index
  rebuilt g2→g4 and the export's cache line read **`cached=null`** — the release
  observed directly (a pre-round-5 build would have shown the stale g2 entry still
  pinned, refused by stamp) — then one recompute and a correct file. Also observed,
  pre-existing: the renderable-entry predicate off-by-2 diagnostic (predicted 294 vs
  aria-setsize 296) with its measured-anchor fallback holding; jumps landed correctly.

### Residual resolved 2026-07-31 — v12.5, the map's segment-merge churn

**The live counts identified the mechanism without a new live probe.** Sub-segments were
built at every segment commit and again at every merge, so the rebuild count is an identity:
`subSegments = commits + merges = 2 × initialSegments − finalSegments`. The map harness
reproduced that identity EXACTLY at every synthetic configuration (11 = 2·8−5;
369 = 2·187−5; 521 = 2·263−5), so the live **431 rebuilds ⇒ ≈218 initial segments from ~294
messages** (exactly 218 if the live map ended at the 5-segment cap, 217 if the min-size
pass had already taken it to 3 — the fragmentation reading is the same either way) — near-total fragmentation, every merge re-deriving sub-segments for a segment
about to be merged again. Nothing during construction ever reads `children`; the renderer is
the only consumer.

**Why every earlier synthetic run underrepresented it (fidelity finding, worth carrying):**
`_sumWordOverlap` divides the intersection by `max(|A|,|B|)`, so the initial segment count is
driven by DISTINCT VOCABULARY, not by text volume. The seeded payload's ~115-word pool let a
long assistant answer cover nearly every word a user message could draw, overlap stayed above
the 0.15 split threshold, and q=147 produced **8** segments where the real conversation
produces ~218. `PARA_BOOST` (the "make it bigger and more realistic" knob) moves chars and
barely moves segments; `VOCAB_MULT` (added in v12.5) is the axis that matters.
`VOCAB_MULT=4 PARA_BOOST=3` at q=147 reproduces the live shape: 263 segments, 521 rebuilds,
36.4M chars (live: 218 / 431 / 27.1M).

**Fix (DEC-039):** `children: null` during construction, `_sumAttachSubSegments` builds them
once per SURVIVING segment at both return points of `_sumBuildConversationMap`.
Output-identical by construction — `children` is a pure function of `messages`, no merge
decision reads it, and `messages` arrays are never mutated after a segment is built.

| Context | rebuilds | topicsFromText | tokenized | map |
|---|---|---|---|---|
| v12.4, Firefox 146 page realm, q=147, VOCAB_MULT=4 PARA_BOOST=3 | 521 | 4,998× / 36.4M | 63.9M | 7,803 / 7,585 ms |
| v12.5, same machine/payload/engine | 5 | 727× / 4.8M | 10.3M | **1,260 / 1,144 ms** |
| v12.4 → v12.5, same but VOCAB_MULT=4 PARA_BOOST=1 | 369 → 5 | 4,914 → 658 | 22.9M → 3.9M | 3,076/2,551 → 509/568 ms |

(Two repeats per cell, in order; the first is JIT-cold. Counts and character totals are exact —
they are counters, not timings — and identical across repeats.)

`_sumMergeExcessSegments` fell from 3,238ms to ~1ms. Equivalence gate: the map's structural
fingerprint is identical across **32/32** config/engine combinations (chromium + firefox,
q ∈ {2,3,25,147} × PARA_BOOST ∈ {1,3} × VOCAB_MULT ∈ {1,4}) —
`node probes/run-map-harness.js --baseline <fp.json>`.

**Where the residual now sits (measured, same contexts):** of the post-fix 1,144–1,260ms,
**827ms is the five surviving `_sumBuildSubSegments` calls** — their fragment-absorb loop
re-extracts topics over ever-growing combined text and restarts from index 0 after each
absorb. The initial segmentation scan plus the per-commit topic/entity work is the remaining
~300ms, and `mergeExcess` is ~1ms. So the next lever, if one is wanted, is that absorb loop —
and unlike v12.5 it changes a loop whose output matters, so it needs the same fingerprint gate.

**LIVE-CONFIRMED 2026-08-01** (owner, Firefox + Tampermonkey, plain v12.5 build pinned at
`9d535a9`, real ~147-question conversation): generate AND regenerate "really fast… roughly a
second or two" (from 7.7–8.8s), no banner; the map renders its sub-segments; a sub-segment click
jumps to that child's first message, first shot; `msgs N–M` present on every sub-row; Tools →
Summary export "works really fast also compared to how it was before", file correct; **no console
errors**. DEC-031 satisfied for v12.5. The probe was deliberately NOT used — the timing question
was already settled, so the live pass was scoped to function, not measurement.

**Found by that same pass (pre-existing, NOT introduced by v12.5): sub-segments are all minimum
size.** See the "sub-segmentation is not content-driven" entry below.

**Scope of these numbers (contexts rule):** Playwright Firefox/Chromium, PAGE realm, synthetic
payload, `element:null` messages (so `_sumScanEntities` returns `[]` — the unmounted shape,
which is all but ~3 messages live, but not the mounted one). The decision-grade context is
still the owner's Firefox + Tampermonkey visible tab: **the live re-measure is outstanding**
(expect generate ≈1.5–2.5s; the pre-fix live figure was 7.7–8.8s).

---

## RESOLVED (CI) — one jump of 147 missed on `chromium on macos-latest` on `main`, and `ci-ok` went red with it: the same bytes passed before and after (2026-11-19)

**Phase:** CI, main run 44457020951 | **Severity:** Medium — `main` red with no code change; the run was never
re-run, so it stayed red until the next push | **Status:** handled by the retry and the re-run (DEC-066); the miss
itself not reproduced

### Symptom
[GitHub Actions, run 44457020951, push of `2dbf1f4` (the merge of PR #96) to `main`, attempt 1, 2026-11-19 04:15-04:24Z;
job `chromium on macos-latest` (job 135334473894): `cpus 5, memory 15.0 GB`, Chrome for Testing 158.0.8127.18,
Playwright 1.65.0 (chromium 1254), node 22.23.4]
- 559 of 560 passed. The one failure, in `Claude (294 rows, N=10 unrendered)` (72.9 s):
  `ACCEPTANCE: every targeted question reaches its exact row: 1/147 failed — Q62: expected row 122, got null
  busySeen=true idx=null "Q#62Question number 62: how do" (2938ms, vis=visible, raf10=625ms)`.
  The same entry's budget check passed: `avg 435ms (<=1500), max 2938ms (<=6500)`.
- The other 19 jobs green. `ci-ok` failed 4 s after it started (04:24:47-04:24:51Z): it only reports the jobs it
  needs, and one had failed. The owner read that, rightly, as "failing after four seconds".

### Measurement context
- **The same bytes passed.** `ai-conversation-navigator.user.js` and `tests/` are identical between `2dbf1f4`, PR
  #96's head `33ba064` (run 44455754924, 11 minutes earlier) and PR #97's `b57cc50` (run 44934979583, 2026-11-21).
  On those runs and on `main`'s `b0a6df9` (run 44936401351) the same job passed this entry in 65.3 s, 63.4 s and
  69.2 s, averages 386, 376 and 414 ms. A pass and a fail on identical input refute any code hypothesis (DEC-036).
- **The runner was slow at that moment:** `raf10=625ms` is 10 animation frames in 625 ms, against ~160-170 ms healthy
  (DEC-036), about 3.7 times slower; the entry took 72.9 s against 63-69 s on the green runs.
- **Not reproduced on this Mac** [Playwright Chromium 1254, headless, page realm]: 6 instrumented sweeps of the entry
  (882 jumps), unthrottled and under CDP CPU throttling at 4x and 20x (averages 332-446 ms, the failing run's 435 ms
  inside that range): 0 misses.

### Diagnosis
- Read from the code, not measured (the failure line had no toast or course to tell): a `null` at the first poll
  after busy cleared means no row was ever stamped, so Navi's settle loop gave up on its own (its iteration, nudge or
  progress caps; 2.9 s is under its 5 s hard cap) and showed its failure toast. That is the product's honest give-up
  on a slow host, the DEC-036 class, at a rate of about one jump in several hundred runs of the entry.
- Found on the way, and measured: the sweep's read itself raced Navi's landing. Busy covers only the settle loop;
  Navi then lands the row with up to 4 writes 350 ms apart and stamps it again, or clears the stamp and toasts. A
  read at the first poll after busy cleared fell inside that landing. With a planted wrong-row landing (a scratch
  copy of the userscript, through `ACN_SCRIPT`), the old read caught 3 of 147 misses; the new one 146 of 147.

### Solutions considered
- **Loosen the assertion or the budget:** rejected (DEC-025, DEC-036): the row stays exact.
- **Re-run by hand:** what TESTING.md said to do; nobody did it this time, and the owner does not want a red CI.
- **A retry in the harness and an automatic re-run of failed jobs:** the owner chose both (DEC-066).

### Fix
- The suite runs a failed entry once more in a fresh browser context; FLAKY if that passes (warning annotation,
  `tests/output/flaky.json`), GENUINE if not. The probe lanes do the same per probe.
- `.github/workflows/ci-rerun.yml` re-runs a run's failed jobs once when attempt 1 fails, and logs each flake as a
  comment on the "CI flake log" issue.
- The sweep reads its verdict after the jump is over (bounded at 5 s), and its failure line now carries how the read
  settled and the jump's course, so a recurrence of this miss says which part of Navi gave up.

### Results & verification
- [this Mac, Playwright Chromium] `ACN_RETRY_SELFTEST=first`: FLAKY, exit 0, the annotation and flaky.json written;
  `twice`: GENUINE, exit 1; `same`: GENUINE (deterministic), exit 1; in CI the variable is refused (exit 2).
- [this Mac, Playwright Chromium, the verifier] Two holes found and closed before the push. A planted returning-user
  bug (Navi gives up on `/code/` when an earlier claude.ai entry left a localStorage key) came back FLAKY, exit 0,
  from the empty retry context; with the retry context seeded from the entry's starting `storageState` it is GENUINE
  (deterministic), exit 1. A first-run failure the retry never asserted also counted as FLAKY (the old `first`
  self-test was that shape); now `vanish` shows it GENUINE, exit 1, and `first` re-asserts the test and stays FLAKY.
- The planted wrong row (Q62 stamped as row 124): GENUINE, deterministic, on both the old and the new read.
- Not verified yet: `ci-rerun.yml` on GitHub (it runs only from the default branch, so first after the merge); its
  scripts were run against a fake `gh`.

---

## THE LIVE TEST SYSTEM, DECEMBER 2026 (DEC-067 to DEC-073, private lab repo) — what the next 14 entries share (2026-12-02 to 12-13)

**What this work was.** Item E part 1 (29 new live checks, DEC-067), its follow-ups, the loops switched on (DEC-071), the
export files' removal (DEC-072) and the as-built `docs/SYSTEM.md` (DEC-073), all in the private lab repo (lab PRs #77 to
#97). Navi was not changed (v12.22). Sessions ran in the three VMs (Navi Mac: Safari, Chrome, Firefox; Navi Windows:
Chrome, Edge, Firefox; Navi Linux: Chromium, Firefox) on the five sites' short test chats. Every measurement below carries
its context; "live" means a real site in a VM browser, "mock" a Playwright page on this Mac.

## RESOLVED — Crash dialogs for "Firefox" and "Playwright" on the owner's Mac: the Codex CLI review launched browsers inside its sandbox

**Phase:** the lab's review rounds | **Severity:** Low (nothing broke; the owner's screen filled with crash notices) |
**Status:** Resolved **Date resolved:** 2026-12-03

### Symptom
The owner (2026-12-02, 23:30 Central): "multiple notifications back to back saying both the Firefox and the playwright has
quit unexpectedly". Again at 00:18. macOS crash reports: Firefox at 23:07 and 23:29, "Playwright" at 23:12 and 23:29, and two
at 00:18:03, every one a SIGABRT in HIServices `_RegisterApplication` less than a second after launch. "Firefox" was
Playwright's Firefox build (Nightly.app) and "Playwright" its WebKit app; no VM was running.

### Diagnosis / root cause
The 00:18:03 crashes landed in the same second the local Codex CLI review round 4 started, and their parent had already
exited. Codex runs in a `workspace-write` sandbox; its own logs showed it running browser-launching tests, and its round-1
output said browsers "could not launch in this sandbox". The sandbox refuses the window-server registration, so each
launched browser aborts at start and macOS shows a crash notice.

### Solutions considered
- **The Mac was overloaded** (the first explanation): 16 GB of memory, 8.1 of 9.2 GB swap used, three unit suites and four
  browser runs at once, and an orphaned test runner left alive 46 minutes after its bash wrapper was killed. The orphan was
  real and was killed by process tree, and one three-engine browser run at a time became the rule. But it did not explain
  00:18:03, so it was not the cause.
- **Turn macOS's crash dialog off system-wide** (`defaults write com.apple.CrashReporter DialogType none`): offered as the
  owner's call, not changed: it would hide real crashes.

### Fix
Every Codex CLI prompt now says "DO NOT LAUNCH ANY BROWSER"; reviewer subagents carry the same rule. Saved as a standing rule
(memory `codex-no-browser-launch`).

### Results & verification
No crash notice from a review round after the rule. Lesson kept: read the crash report's parent and launch time and match
them to what ran in that second before explaining a crash.

## RESOLVED — Safari's "allow downloads" prompt, then "A download is in progress … quit?", stopped a session at its first Safari load

**Phase:** item E part 1, the first session with the export check | **Severity:** Medium (the whole session stopped) |
**Status:** Resolved **Date resolved:** 2026-12-03 (the setting); 2026-12-04 (the export file read before the close, lab #79)

### Symptom
`session-2026-12-03T1808`, Navi Mac Safari on Gemini: "accepted — and the browser did not quit"; the stop rule stopped
everything. On the VM's screen: Safari's "Do you want to allow downloads on <site>?" (Cancel / Allow), then at the quit "A
download is in progress … If you quit now, Safari won't finish downloading this file." (Don't Quit / Quit).

### Diagnosis / root cause
The new check `exp.full-toast` clicks Navi's Full Conversation export, which saves `conversation-export.md` through a link
click. Safari's per-site download setting was "Ask", so the download waited for an answer; the runner's quit then met
Safari's "download in progress" alert, and the close answered NOT-QUIT. The check itself passed: it judges Navi's toast.

### Solutions considered
- **A dialog step that screenshots the VM, recognises the dialog and clicks it from the Mac** (the owner's ask: "If you see
  any alert messages like that, you need to be able to click it"): built and reviewed, then removed before merge, because a
  click from the Mac lands at global screen coordinates and can reach the owner's own window, and it takes the Mac's focus
  (DEC-070). The owner then held it (2026-12-04).
- **Prevent it by setting, and wait for the file before the quit** (chosen).

### Fix
As the owner asked from the VM screen ("you should click 'Don't Quit', and then, allow"), the orchestrator clicked "Don't
Quit" and "Allow" by hand (the file arrived, 575 bytes), then set Safari > Settings >
Websites > Downloads to "Allow" for every site. Lab #79 reads the VM's download folder after each export load's report and
before its close, so the download has finished first (information only; it never changes a result).

### Results & verification
`session-2026-12-03T1820` and later sessions saved the export in every Navi Mac cell with no prompt; `session-2026-12-04T1155`
saved it in all 40 cells.

## RESOLVED (one run shows it) — Navi Linux Firefox did not quit after its loads: the downloads panel took the runner's Alt+F4

**Phase:** item E part 1 | **Severity:** Medium (the session stopped; three cells not visited) | **Status:** Resolved,
shown by one run **Date resolved:** 2026-12-04

### Symptom
`session-2026-12-04T0253`: `navilinux-firefox-claude` "accepted — and the browser did not quit" ("Alt+F4 was sent; Firefox
still runs 20 s later"); the last three Linux Firefox cells were not visited.

### Diagnosis / root cause
Not proven. By the time the VM was looked at, Firefox had exited by itself and no window showed. The profile's prefs held
`browser.download.panel.shown = true`: Firefox's downloads panel had opened after the exports. The hypothesis is that with the
panel open, the runner's Alt+F4 closed the panel and not the window. Against it: the Gemini cell before it, also with a
download, quit in 0.2 s.

### Fix
`user_pref("browser.download.alwaysOpenPanel", false);` in that profile's `user.js` (the orchestrator's). The owner's rule:
a VM setting is a guess until a run shows it.

### Results & verification
`session-2026-12-04T1155`: all five Navi Linux Firefox cells closed 0.1 to 0.4 s after Alt+F4, each with its export saved.
One run; the cause stays a hypothesis.

## RESOLVED — The export-file helper answered nothing on Navi Windows: PowerShell bound `-Seen -` as a parameter token

**Phase:** lab #79 | **Severity:** Low (caught by a real-VM smoke test before merge) | **Status:** Resolved **Date
resolved:** 2026-12-03

### Symptom
On Navi Windows, the helper's clock mode answered; every list call returned `helper-no-answer`.

### Diagnosis / root cause
PowerShell binds an argument written `-Seen -` (the "nothing remembered" value) as a parameter token with an empty name and
throws `PSArgumentException`. The unit tests could not see it: there is no PowerShell on the Mac, and the `.ps1` had never
run anywhere.

### Fix
Every Windows argument is passed in colon form (`-Mode:list -Since:<s> -Seen:-`), with a test that no argument token is a
bare dash or starts with one.

### Results & verification
Re-run on Navi Windows: an empty folder gave `saved:false`; a 12-byte test file gave `saved:true, bytes:12` (the file was then
removed).

## OPEN — Windows Edge on Claude gave no report for 19 minutes, then did not quit (`session-2026-12-03T1820`)

**Phase:** item E part 1 | **Severity:** Medium (the session stopped; 19 cells not visited) | **Status:** Open (not
recurred)

### Symptom
`naviwin-edge-claude`: "no report — 1 page claimed (the checks page), none reported; 1141 s NOT-QUIT". The receiver log showed
Navi starting 5 s after the loader asked (usually under 1 s). By the time the VM was looked at, Edge had exited and no window
showed.

### Diagnosis / root cause
Not established. The Mac (16 GB memory) was under heavy pressure: swap grew from about 9.8 GB to 12.5 GB during the session,
and a helper lane ran a 3-minute headless Chromium unit test inside that window. Windows' error events at that time were
Microsoft Store update scans, not Edge. Edge on Claude had passed before, and Claude passed that day in the other four
browsers.

### Solutions considered / fix
No code change. Every lane's browser runs were paused for the following sessions ("every VM off, no test browser and no lane
run on the Mac" became the owner's rule before a session).

### Results & verification
`session-2026-12-04T0253`: Edge on Claude passed in 49 s. It has not recurred.

## OPEN (part 2) — The frozen jump on Claude ends above the view in three browsers, the same with the old checker

**Phase:** item E part 1 | **Severity:** Low (the jump check is uncalibrated; no job) | **Status:** Open, moved to item E
part 2 by the owner

### Symptom
`session-2026-12-04T0253` and `T1155`: `jump.q1-from-bottom` failed on Claude in both Linux browsers with the target at
`top=-264` (viewport 763 Chromium, 708 Firefox), and in Windows Edge at −285 px. The same Linux cells had passed on
2026-12-01 at +93 px.

### Diagnosis / root cause
The new checker adds a settled wait before the frozen four, so it was the first suspect. The owner's rule: if it fails again,
rerun with the checker as it was (`8c0b0c7`, no settled wait). `session-2026-12-04T1328` ran the two Linux Claude cells with
that logic swapped in for one `--cells` run (then restored and verified identical): −264 px in both. Both checkers fail, so
the cause is Claude's page or Navi, not the wait. A standing bookmark on Linux Claude failed the same way (Navi's row click
did not bring question 2 on screen).

### Results & verification
Open. The check stays uncalibrated; its rows were not re-seeded, so the result keeps showing as a change.

## RESOLVED — Two temporary bookmark cards were left on Linux ChatGPT: Navi's index text holds one character more on Linux

**Phase:** item E group 3 (lab #81, #87) | **Severity:** Medium (a test card left in the owner's chat; the safety rule
worked) | **Status:** Resolved **Date resolved:** 2026-12-06

### Symptom
`session-2026-12-04T1155`, Navi Linux Chromium and Firefox on ChatGPT: "not judged: the answer bookmark's card is not
certainly the checker's"; the Bookmarks panel held four cards where cleanup expected three, and "Q#3" and "Answer to Q#3"
stayed behind.

### Diagnosis / root cause
On ChatGPT, Navi's card shows the answer text from Navi's index, built from ChatGPT's conversation JSON, not from the page.
On the Linux browsers that JSON holds one character per answer the page does not show (Mac and Windows texts are equal;
every Linux page capture since 2026-11-19 lacks an attribute the others carry). The short third answer is 20 characters, so
the whole 21-character card fell inside the checker's 30-character comparison window and matched nothing; for the second
answer the extra character fell past the window and it still matched. The checker's own comment claimed it compared "the
preview as Navi reads it"; it compared the stored preview, not what the card shows.

### Solutions considered
Each was the orchestrator's decision; five local Codex rounds and GitHub's Codex. Every new test was red on the commit
before.
- **Compare letters, digits and spaces only:** Codex constructed two different replies differing by one operator that tie, so
  cleanup could delete a user's card; and page text joins nodes without spaces while the card puts spaces between blocks.
- **Remove all whitespace and invisible characters, allow exactly one extra character:** a substitution at an answer's end
  still left a substring that tied.
- **Claim only when the target message's own Navi flag reads lit after the click** (kept): text is a weak identity.
- **A guard over the first 12 letters:** blocked every answer add on the Claude mock, whose answers open alike. Replaced by a
  30-character window (at least 12).
- **Read Navi's key from the card:** impossible: the card (`div.acn-bk`) carries no record id; only the flag holds the key.

### Fix
The claim rests on the lit target flag, the new last card, the counts and the label (DEC-068). The page text is compared in
both forms, as rendered and through Navi's own markdown line rules (`_mdVisible`, mirrored with a test keeping them equal), so
a list marker one side drops still ties. The flag must read unlit twice, 1 s apart, before a cleanup click. The two cards were
removed by hand through Navi's panel (an armed `load.ok`-only load in both Linux browsers).

### Results & verification
- Checker suites 58/58 in Chromium, Firefox and WebKit; red before on 12 of 194 text assertions.
- The two-cell live run `session-2026-12-06T1039` (Linux ChatGPT): both bookmark adds passed, and cleanup removed the
  checker's three temporary cards and kept the standing pair.

## RESOLVED — A chat's words reached disk: the loader record kept Perplexity's `/search/` slug, which is built from the question

**Phase:** the long chat's read-back (lab #89) | **Severity:** Medium (privacy rule) | **Status:** Resolved **Date
resolved:** 2026-12-06

### Symptom
Codex's round 2 of the read-back: `<cell>.loader.json` held the page path, and a Perplexity `/search/<slug>` slug is made from
the question's own words. The re-sign-in preview also kept each id's first four characters in `summary.md`, `session.json`
and Discord.

### Diagnosis / root cause
The receiver stored the path the installed shell and loader send with each ask, as it arrived. Later rounds found the same
class elsewhere:
- a refused capture's findings kept scan literals;
- the selector census copied a chat-authored `language-<word>` class;
- a 200-character cap cut a slug before the scrub ran;
- check details bypassed the path scrub.

### Solutions considered
- **Pages send only a SHA-256 of their path:** rejected (needs a new installed shell and loader and a reinstall in seven
  browsers; SubtleCrypto in Tampermonkey on the live sites unmeasured).
- **Scrub at the receiver; store only the path's shape** (chosen, DEC-069).

### Fix
`lib/chat-path.js`: every stored record keeps the path's shape and whether the page was on the armed chat. Free text is
scrubbed from its raw value, then cut. No answer carries the armed path. This applies in every session.

### Results & verification
The read-back specs 68/68 in each of Chromium, Firefox and WebKit on the PR's head; the installed shell and loader unchanged (checked by hash); no reinstall.

## RESOLVED — 103 unit tests failed on lab main: pins and anchors reviewed for older Navi versions

**Phase:** the owner's item 7 (lab #91) | **Severity:** Medium (a red suite hides new failures) | **Status:** Resolved
**Date resolved:** 2026-12-06

### Symptom
The full unit suite on lab main `52f114b`: 103 failing tests.

### Diagnosis / root cause
Grouped by cause before any change (the orchestrator's method):
- 61: the admin build's anchors were reviewed for v12.21 while the public build is v12.22, so every admin-build path read
  "blocked:admin-build";
- 18: tests pinned to v12.19, v12.20 or v12.21;
- 14: selector overrides reviewed for v12.19;
- 4: the fix-loop simulation's version check;
- 6: other, among them one regression from lab #88 (a fixture lacking the router's visit row).

### Solutions considered
A test may be removed only if what it checks no longer exists; no test is weakened; nothing read-first is touched.

### Fix
- Re-pinned the admin anchors after reading the v12.22 diff (`build-admin.js --repin`; all 15 plants apply exactly once,
  and the admin build is byte-identical to the one a session builds).
- Reviewed all 37 overrides and regenerated the inventory.
- Tests that need "main + 1" now derive the version at run time.
- The reviews found two tests that passed with none of their assertions run, and fixed them.

### Results & verification
2,387 passed, 0 failed; GitHub's Codex clean twice (lab #91).

## RESOLVED — One integration test red on main after two PRs met: its stand-in answered only the frozen four

**Phase:** the owner's item 3 (lab #93) | **Severity:** Low | **Status:** Resolved **Date resolved:** 2026-12-11

### Symptom
The full suite on lab main `ebdb609`: 2,469 passed, 1 failed. `unit-integration-phase34`'s fix-check test ended "stuck",
not "ready to merge": "the full run has 1120 check results not judged".

### Diagnosis / root cause
Lab #90 makes a fix check's loads run every calibrated check. The test runs on Experiment 1's baseline fixture, which listed
only the jump check as uncalibrated, so every new check counted as calibrated and went into each load (32 per load). The
test's stand-in receiver answered only the frozen four.

### Solutions considered / fix
- Make the stand-in answer every armed check by the real checker's rules: a check of another site is skipped; a missing
  position is not judged; a frozen check not asked for is not run.
- Give the test the tracked baseline's uncalibrated list.
- Two local Codex rounds caught two ways the first stand-in was looser than the checker; both were fixed.

### Results & verification
14/14 on `301c235`; GitHub's Codex clean twice (lab #93).

## RESOLVED — Tampermonkey's changelog tab opened over the armed page in all three Firefoxes, mid-session

**Phase:** the first session with `--dispatch` | **Severity:** Medium (one load judged behind it) | **Status:** Resolved
(setting changed; a guess until a session shows it) **Date resolved:** 2026-12-13

### Symptom
`session-2026-12-12T1846`: in each Firefox (Navi Mac, Navi Windows, Navi Linux), about two minutes after the browser opened,
during its second site load, Tampermonkey's changelog tab (`version=5.5.1 … updated=true`) opened in front of the Claude tab.
The owner saw it on the VM screen. The page carries advert boxes ("Go to Install Page", "Download …"). In Navi Mac the tab
covered the load long enough that its jump read `skip` and two other checks changed.

### Diagnosis / root cause
Tampermonkey updated itself from 5.5.0 to 5.5.1, and its setting Appearance > "Show update notification" was "Open
changelog" in every Tampermonkey browser.

### Solutions considered
- **Close it each time by hand:** done in that session, on the owner's word: "whenever you see those, install tampermonkey
  and update to latest version and move on. save it in the doc in repo". The tab was closed and the adverts never clicked.
- **Turn the notification off at its source** (the owner, the next day).

### Fix
"Show update notification: Disabled" in all seven Tampermonkey browsers, each read back after the reload; the protocol in
runbook 10.34. The install tool's `--setting` could not do it: it read the options page's "Support development" dialog
fields as the row's value and does not answer the reload confirm, so the orchestrator clicked each step and read it back.

### Results & verification
Every boot check and all 8 pre-checks passed afterwards. A guess until a session shows it (the owner's words); the owner's
first daily session had no stop.

## RESOLVED (a guess until a session shows it) — Windows Chrome's "Set Google Chrome as your default browser" dialog over its pre-check page

**Phase:** the first session with `--dispatch` | **Severity:** Low | **Status:** Resolved by policy **Date resolved:**
2026-12-13

### Symptom
`session-2026-12-12T1846`, Navi Windows Chrome's pre-check: the dialog covered the page (answered "Set later" by hand).

### Fix
Machine policies, written beside the existing ones (the VM user is an administrator):
- Chrome: `DefaultBrowserSettingEnabled = 0`;
- Edge: `DefaultBrowserSettingEnabled = 0` and `DefaultBrowserSettingsCampaignEnabled = 0`.

Chrome and Edge may now show "Managed by your organization". Navi Linux Chromium's "isn't your default browser" bar was left
as it is (56 px of the page area; a backlog line).

### Results & verification
All 8 pre-checks passed afterwards; not yet shown by a session directly.

## RESOLVED — The export files piled up in the VMs' Downloads (57, 53 and 35); Safari numbers its copies with a hyphen

**Phase:** lab #95 | **Severity:** Low | **Status:** Resolved **Date resolved:** 2026-12-13

### Symptom
Every export load saves one `conversation-export*.md`, and the files stayed:
- Navi Mac 57 (Chrome ` (1)` to ` (22)`, Firefox `(1)` to `(20)`, Safari `-2` to `-15`, and the plain name);
- Navi Windows 53;
- Navi Linux 35.

### Diagnosis / root cause
The download check was built list-only. The first delete step was dropped in review because it could reach past the folder.
Clearing stayed a backlog line, done by hand.

### Solutions considered
- **Delete in the listing helper:** dropped (it could reach too far).
- **A separate narrow helper at each stage's end** (chosen; DEC-072).
- **Three local Codex rounds** hardened it against races: two with critical findings, the third without.

### Fix
`export-clear.sh` and `naviwin-export-clear.ps1`, called after the stage's last browser closed and before the VM shuts down.
They remove only regular files of the export form directly in the browsers' folder, outright, and remove nothing if anything
is unexpected. The listing before the first removal measured Safari's hyphen: the code had a space and would have removed
none of Safari's copies, so the form was corrected before anything was deleted.

### Results & verification
- In each real VM: by hand once, 57, 53 and 35 removed; every refusal tried removed nothing; the stage end removed the
  planted files.
- No VM's Trash or Recycle Bin held any of these files.
- The owner's first daily session removed 18, 15 and 12, none left.
- Full unit suite 2,484/0.

## RESOLVED — Discord said "0 with every check passing" on a clean session: short chats' long-chat checks counted against every cell

**Phase:** lab #96 | **Severity:** Low (a misleading count) | **Status:** Resolved **Date resolved:** 2026-12-13

### Symptom
`session-2026-12-12T1846`: "Cells: 40 of 40 accepted (0 with every check passing)" with no new and no known failure; the
progress grid showed "+J" in every cell.

### Diagnosis / root cause
`everyCheckPasses` (session.js) and the grid's mark counted every "not judged" against a cell. On the three-question chats
every cell carries such reasons. Counted across the 40 cells:
- "needs a long chat": 40 each for six checks;
- "nothing to move": 32 or 33 per jump check;
- "this page's jumps cannot be judged (nothing to move)": 33 per card and search jump.

### Solutions considered
- **Count "needs a long chat" only:** still 0 of 40, because of the jump group's "nothing to move".
- **Also count "no scroller found" as not applicable:** rejected. It came from Grok alone, in six browsers, while every
  other site found its scroller on the same chats.
- **A skip counts as fine only when worded "skipped: …"** (round 1): it would have counted a fix check's planned-out checks
  against its rows (round 2). Replaced by counting only run-time skips against a cell.

### Fix
`pipeline/lib/applicable.js` and the row's `chatKind` (DEC-067 rule 7). The grid shows "NJ" for a not-judged or
not-comparable row.

### Results & verification
- Under the rule, the 2026-12-12 session would read 27 of 40; the other 13 hold real findings.
- The owner's first daily session read 30 of 40.
- Two local Codex rounds; GitHub's Codex clean twice.

## THE LIVE TEST SYSTEM (DEC-065, private lab repo) — Stage 0 and Experiment 1 on this Mac and its three VMs: what the next 18 entries share (2026-11-12 to 2026-11-19; the v12.21 Grok entry, from the pipeline's regular sessions of 2026-11-30, is filed beside v12.20's)

**What this work is.** The owner's live test system for Navi (the navigator): the public navigator, a checker
userscript that tests outcomes on the published build, and a generated admin build (not built yet). All tooling lives
in the private repo `ai-conversation-navigator-private-lab` (branch `phase-a/stage-0`): the receiver
`exp1/receiver.js`, the runner `exp1/run-stage.js`, the checker `exp1/navi-checker.user.js`, the VM helpers
`machine/mac/vm-lib.sh`, the Stage 0 scripts `stage0/`. The public record is DEC-065 in DECISIONS.md, with the owner's
two specs `docs/specs/live-test-system-spec.md` (2026-11-16, `6911977`) and `docs/specs/live-test-system-redesign.md`
(2026-11-17, `9d146de`). **Navi itself was not changed:** it stayed at v12.19, the published build (SHA-256
`1a46e54a8e104e9b…`), and from 2026-11-18 by the owner's decision ("no fine-tuning of the checks now, and no Navi
fixes").

**The sequence.** Stage 0 (2026-11-16/17) measured the first spec's scripted design (WebDriver, `safaridriver`,
AppleScript) in a macOS test user and two UTM VMs. claude.ai challenged every measured automated Chrome path and
Firefox under WebDriver; the
owner decided on no automated claude.ai access (2026-11-16, local time) and then redesigned the system (2026-11-17):
the owner starts every session and is present; normal browsers open each test chat the way a bookmark would; a checker
userscript reports to a receiver on the Mac; nothing is hidden from the sites. Experiment 1 then made one page load
per site per browser: Stage A in the macOS test user (stopped by the owner after 6 of 15 cells, 2026-11-18), Stage A
again in the Navi Mac VM (15 of 15), Stage B in Navi Windows (15 of 15) and Stage C in Navi Linux (10 of 10, after a
stopped first run). Result: 40 of 40 counted cells accepted, signed in, no site objected (2026-11-19 02:08Z; DEC-065,
"Experiment 1 complete").

**Measurement context for every entry below, unless it says otherwise.** Times are UTC (`Z`); the Mac and the VMs run
US Central time (CST, UTC−6), written "CST" where a source logged local time.
- **This Mac:** the owner's MacBook Air (Apple Silicon, 4 performance + 4 efficiency cores, 16 GB; macOS grew its swap
  as needed, 17.4-22.6 GB in use during the stages), macOS 26.6.2, FileVault on, UTM 5.0.8. The owner works in their
  own account throughout. Their USB-C dock drives three USB displays (X90G-L, X90G-T, X90G-R), which macOS InstantView
  creates as virtual displays.
- **Navi Test:** the macOS Standard user `navi` (full name "Navi Test", uid 503), created by the owner on 2026-11-17
  02:43Z and used through fast user switching: it runs in the background while the owner is in their own account. A
  LaunchAgent in its session (`com.navi.lab.jobrunner`) runs the jobs the owner's account drops into
  `/Users/Shared/navi-lab/jobs/inbox`. Safari 26.6.2 + Userscripts 4.8.6, Chrome 157.0.8103.79 + Tampermonkey 5.5.1,
  Firefox 160.0 + Tampermonkey 5.5.0. Frozen as of 2026-11-18 ~17:30Z (DEC-065, "Navi Test, frozen"); the owner signed
  out of it at 2026-11-18 20:33Z.
- **Navi Mac:** UTM, Apple Virtualization backend, macOS 26.6.2, 4 cores, 8 GB, then 6 GB from 2026-11-18 (the owner's
  setting), user `navi` (administrator), automatic sign-in, FileVault off, no Apple Account, address 192.168.64.4.
  Safari 26.6.2 + Userscripts 4.8.6 (copied from the Mac), Chrome 158.0.8127.37 + Tampermonkey 5.5.1, Firefox
  160.0.1 + Tampermonkey 5.5.0.
- **Navi Windows:** UTM, QEMU backend, Windows 11 Pro ARM64 build 26300, 4 cores, 6 GB, user `navi`, address
  192.168.64.3. Chrome 157.0.8103.79 and Edge 157.0.4341.60 with Tampermonkey 5.5.1, Firefox 160.0 with Tampermonkey
  5.5.0 (the manager versions as the checker's reports give them).
- **Navi Linux:** UTM, Apple Virtualization backend, Ubuntu 26.04.1 LTS aarch64, 2 cores, 4 GB, user `navi`, GNOME on
  Wayland, address 192.168.64.2. Chromium 157.0.8103.50 (snap) + Tampermonkey 5.5.1, Firefox 160.0-1 (snap) +
  Tampermonkey 5.5.0.
- **The harness:** the receiver on port 8790 at 127.0.0.1 and at UTM's host address 192.168.64.1; the checker 0.2.0
  (Stage A in Navi Test), 0.3.0 and 0.3.1 (2026-11-18, the pre-check), 0.3.2 (every counted cell; adds the example.com
  probe); free test accounts. "The local test page" is the receiver's `/exp1/render` page, which counts frames per
  second (requestAnimationFrame) and reads `document.visibilityState`.
- Only two entries are about Navi itself (the Perplexity bookmark and the jump findings), and neither is confirmed.
  Everything else is the harness, the browsers, the OSes or the sites. Where the record holds two results that
  disagree, both are kept with their contexts.

**Navi Test from here on (the owner, at the end of the session, 2026-11-19 UTC):** with every OS now tested in a VM,
the owner expects not to use Navi Test, and noted that the problems met there are why the Mac's cells moved to Navi
Mac (the owner's decision, 2026-11-18: "I'm done with Safari testing in Navi Test. The Mac's cells move to the Navi
Mac VM, all three browsers, so every OS is tested in a VM."). The owner also confirmed they ran `chmod 700 ~` and that
Navi Test cannot reach the home folders (the entry on the owner's home folder, below).

---

## RESOLVED — Linux Firefox's example.com probe never reported: Firefox's "closed unexpectedly while starting… Troubleshoot Mode" prompt held its start, after the harness's own quick open/quit cycles (found 2026-11-19)

**Phase:** DEC-065, Experiment 1, Stage C (the full re-run) | **Severity:** Medium — the required pre-check blocked
all five Linux Firefox cells (none visited, so no site load was spent); the prompt would have come back in any VM
whose Firefox the harness opens and quits quickly | **Status:** fixed in all three VMs' Firefox on 2026-11-19 (the
agent's fix, after the owner asked for one); held in the counted Linux Firefox run

### Symptom
[Navi Linux, Firefox 160.0-1 snap + Tampermonkey 5.5.0, checker 0.3.2, Navi v12.19, run `exp1-C-2026-11-19T0147`,
2026-11-19 01:50-01:51Z; the example.com probe, a public page, no AI site]
- Firefox's local pre-check passed (visible, 60 fps). The example.com probe that follows it: "PRE-CHECK FAILED: no
  report within 90 s" (01:51:41Z, 92 s). The runner marked all five Firefox cells "not visited (pre-check failed:
  example.com probe: no report within 90 s)". Chromium's five cells in the same run were all accepted.
- The same probe had passed 15 minutes earlier, in the stopped first run (`exp1-C-2026-11-19T0134`, 01:37Z, visible,
  61 fps).
- The owner saw the prompt on the VM's screen (2026-11-19 01:52Z): "I keep getting this alert from Firefox ... Firefox
  closed unexpectedly while starting ... It's either open or refresh. I need you to come up with the way to make sure
  that, that doesn't keep happening." The owner also guessed it was why the five Firefox cells never ran.

### Diagnosis / root cause [read in the VM after the run, 2026-11-19 01:52-01:53Z, no browser started]
- The receiver had no claim from the probe page: the checker never ran there. The probe's Firefox had run 90 s on 2.6
  s of CPU, and its history held no visit: nothing loaded.
- The profile's `prefs.js` held `toolkit.startup.recent_crashes` 4. Firefox counts a quit that comes while it still
  considers itself starting as a startup crash; above `toolkit.startup.max_resumed_crashes` (3 by default) the next
  start shows the "closed unexpectedly … Troubleshoot Mode / Refresh" prompt instead of the page, and waits for a
  person.
- What drove the counter up was the agent's own pattern: the Stage C rehearsal and restore check (8 pages, 2026-11-18
  23:04-23:08Z), a start and a quit for every pre-check and probe, and stopping the first run at 01:42Z mid-start
  (Firefox / Gemini was armed and never loaded). The owner's reading was right.

### Solutions considered
- **Dismiss the prompt each time** (the owner by hand, or a synthetic click): rejected. It recurs, it needs a person
  at the VM, and synthetic input on the owner's desktop is avoided.
- **Slow the harness so no quit lands inside Firefox's start-up:** not chosen. It only lowers the odds, and an
  interrupted run (as at 01:42Z) still counts as a crash.
- **Turn the prompt off** (chosen, the agent's decision): a `user.js` in each VM's Firefox profile sets
  `toolkit.startup.max_resumed_crashes` to -1 (never offer Troubleshoot Mode) and resets
  `toolkit.startup.recent_crashes` to 0 (in `prefs.js` too). Firefox re-applies `user.js` at every start. Local
  start-up behaviour only; nothing a site can see.

### Fix (2026-11-19 01:53-02:00Z)
- Navi Linux (`~/snap/firefox/common/.mozilla/firefox/*.default`): counter 4 → 0, `user.js` with the two prefs.
- Navi Windows (`*default-release`): counter not set before; `user.js` now holds the two prefs and
  `browser.startup.windowsLaunchOnLogin.enabled` false (from the autostart entry below).
- Navi Mac (`*.default-release`): counter not set (0) before; Firefox quit normally first; the same two prefs.
  (Applying it is how the agent found Navi Mac starting Firefox by itself, the autostart entry below.)

### Results & verification
- [Navi Linux, Firefox 160.0-1, local test page, 01:53-01:54Z] Three deliberate early quits, each 2 s into the start,
  then two normal starts: no prompt; both pages visible at 46 and 51 fps. The counter read 1 afterwards; with the
  limit at -1 the prompt is never offered.
- The counted Linux Firefox run (`exp1-C-2026-11-19T0205`, 02:04-02:08Z; the owner's go: "yes run the firefox 5 cells
  now with the fix. it would be good to test if the fix works with our vm settings and on forward too"): pre-check
  passed (61 fps), then the example.com probe passed in 10 s, right after the pre-check's quit (visible, 61 fps), and
  all five cells were accepted.
- Proposed in Experiment 1's report (the agent's) and now written as a standing practice: keep Firefox's Troubleshoot
  prompt off in every test VM (DEC-065, "Standing harness rules").

---

## RESOLVED (HARNESS) — the display changed mid-stage: the owner unplugged the USB-C dock, and Linux Chromium's viewport went from 763 to 1,645 px tall (2026-11-19)

**Phase:** DEC-065, Experiment 1, Stage C, first run | **Severity:** Medium — results taken on a distorted page; none
was kept; it cost two more Claude loads than planned | **Status:** that run was stopped and the whole stage re-run
(the owner's choice); the guard (the viewport in the pre-check) is proposed, not built

### Symptom
[Navi Linux, Chromium 157.0.8103.50 + Tampermonkey 5.5.1 and Firefox 160.0-1 + Tampermonkey 5.5.0, checker 0.3.2, Navi
v12.19, run `exp1-C-2026-11-19T0134`, 2026-11-19 01:34-01:42Z, live sites]
- The owner unplugged their USB-C dock at 01:34:51Z, 2 s after the Chromium / Claude cell's checks finished. macOS
  moved every window to the built-in screen and the VM's display was rearranged.
- The checker's reports give Chromium's viewport height (`innerHeight`) as 1,645 px for ChatGPT, Grok and Perplexity,
  against 763 px just before. Firefox's cells ran at 708 px.
- The owner (01:42Z): "the page was super zoomed out and every question was so small and it all fit on top of the
  page. i dont think the testing would be accurate."

### Diagnosis
- Nothing in the harness watched the display. The pre-check proves the checker, the visibility and the frame rate, not
  the page's size.
- The cells still passed (Chromium's ChatGPT, Grok and Perplexity jumps landed at 1,645 px). That is the problem: they
  passed under a condition the stage never meant to test, and a 3-question chat fits completely in a 1,645-px view.

### Solutions considered
- **Keep the results:** rejected by the owner (the quote above).
- **Re-run only the 9 affected cells** (the agent's recommendation, 01:44Z): Chromium's ChatGPT, Gemini, Grok and
  Perplexity and all five Firefox cells, keeping Chromium / Claude (finished 2 s before the unplug): one more Claude
  load, 11 in the experiment.
- **Re-run all 10 cells** (the owner's choice, 01:47Z: "don't just count the nine affected cells, let's just go
  through all of it again, as if I just finished setting it up"): two more Claude loads, 12 in the experiment,
  accepted by the owner.

### Fix
- The agent stopped the run cleanly at 01:42Z: runner stopped, the receiver's armed job cleared, Firefox quit the
  normal way. Firefox / Gemini was armed but never loaded (no history visit). Cells that had run, all accepted with no
  stop rule: Chromium Claude, ChatGPT, Gemini, Grok, Perplexity; Firefox Claude, ChatGPT.
- Before the re-run: the display checked (Chromium's viewport 1,541 × 763 at pixel ratio 1, 01:44Z, the height from
  before the unplug), and the installs, both scripts and the sign-in cookies checked again (01:47Z).

### Results & verification
- The re-run `exp1-C-2026-11-19T0147` (01:47-01:51Z): Chromium's five cells at 763 px, all accepted. Firefox's probe
  was then blocked by its start-up prompt (the entry above); its cells ran in `exp1-C-2026-11-19T0205` at 708 px.
- Not counted in Experiment 1's totals: this stopped run. Claude loads in the experiment: 12, the owner's accepted
  total.
- Proposed in Experiment 1's report (the agent's; not built): have the pre-check record the VM's screen and viewport
  size and compare them with that VM's normal value, so a display change stops a browser's cells instead of spoiling
  them. Recurring owner step: keep the display setup unchanged during a session.

---

## RESOLVED — browsers started by themselves at sign-in: Windows Firefox's own `-os-autostart`, and Navi Mac's macOS "reopen apps" list (found 2026-11-18 and 2026-11-19)

**Phase:** DEC-065, Experiment 1, Stage B preparation and Stage C | **Severity:** High as a risk, none as an outcome —
with the test account signed in, a browser that starts by itself could restore and load an AI site nobody asked for
(an unattended site visit, against the redesign's rules); neither loaded a page | **Status:** removed in both VMs (the
agent's decisions); Navi Linux checked clean; Navi Mac to be re-checked after its next stage

### Symptom
- **Navi Windows** [Windows 11 ARM64, Firefox 160.0; read-only inventory 2026-11-18 21:29-21:32Z, before the owner's
  sign-ins there]: a windowless Firefox had been running in navi's session since the boot (pid 4692, started 15:29:25
  CST with `-os-autostart`, 10 processes). `HKCU\…\Run` held `Mozilla-Firefox-308046B0AF4A39CB = "C:\Program
  Files\Mozilla Firefox\firefox.exe" -os-autostart`, and `prefs.js` had
  `browser.startup.windowsLaunchOnLogin.alreadyApplied` true. The receiver had no page from the VM since that boot.
- **Navi Mac** [macOS 26.6.2, Firefox 160.0.1; found 2026-11-19 ~01:57Z while applying the Troubleshoot fix]: Firefox
  was running right after a boot (started 19:57:09 CST on 2026-11-18). loginwindow's log at that sign-in: "Container
  loaded from …/group.com.apple.loginwindow.persistent-apps/persistantApps … previouslyRunningApps count:2 … Index:0,
  bundleID:org.mozilla.firefox". No page loaded: Firefox's latest history visits were Stage A's (2026-11-18
  20:58-20:59Z), and the receiver had no request.

### Root cause
- Windows: Firefox 160 registers itself to start windowless at every Windows sign-in (its own default: the Run entry
  plus its `windowsLaunchOnLogin` prefs). Windows' own "restart apps after sign-in" was already off.
- Navi Mac: macOS 26 keeps a "reopen apps" list in `~/Library/Group
  Containers/group.com.apple.loginwindow.persistent-apps/persistantApps` (an XML file, written 14:59 CST on
  2026-11-18, naming `org.mozilla.firefox`). It still held Firefox from the shutdown right after Stage A in Navi Mac;
  the runner shuts the VM down with a shell `shutdown -h now`, which never rewrites the list.

### Solutions considered (Navi Mac)
- **`defaults write com.apple.loginwindow TALLogoutSavesState -bool false` and `LoginwindowLaunchesRelaunchApps -bool
  false`** (tried first, 01:58-01:59Z): not enough. After a clean boot (+20 s) Firefox was running again, because the
  existing list was still read at sign-in.
- **Remove the list** (chosen): Firefox quit normally first, the file backed up to
  `~/NaviLab/backup/persistantApps.2026-11-19` in the VM, then deleted; the two defaults stay false.

### Fix
- Navi Windows (2026-11-18, `exp1/windows-vm/no-autostart.ps1`, run once): the windowless Firefox ended (a forced
  close, the only way for a windowless process; it had no site session to restore), its Run entry removed, and
  `user.js` sets `browser.startup.windowsLaunchOnLogin.enabled` false.
- Navi Mac (2026-11-19 ~02:00Z): the list removed, as above.
- Navi Linux (2026-11-18 ~23:02-23:10Z, after the owner's go at 23:01:38Z; the owner asked for the same check "as you did on Windows"): no user or system
  autostart entries, GNOME does not save sessions, and neither browser reopens old tabs (defaults). Nothing changed.
- In every VM, checked before its stage: no browser restores old tabs at start (Chrome's default new tab page,
  Firefox's default home page, Safari's default new window; the Windows and Linux defaults).

### Results & verification
- Navi Mac: after the removal, a clean boot (+25 s) had no Safari, Chrome or Firefox process (2026-11-19 ~02:01Z).
  DEC-065 asks for a re-check after the next Navi Mac stage.
- Navi Windows: after a cold boot on 2026-11-19 (~01:55Z, booted +34 s), no Firefox process was running when the
  Troubleshoot fix's script checked for one; Stage B had no unexpected checker request. Indirect: no dedicated reboot
  test was recorded.
- Proposed in Experiment 1's report (the agent's): at every VM boot, check that no browser started by itself, and stop
  if one did.

---

## RESOLVED (PROCESS) — the stages' Discord messages miscounted: "21 cells" included the pre-checks, "5 without a report" counted cells never visited, and the Windows stage's header said "Mac" (2026-11-18 and 2026-11-19)

**Phase:** DEC-065, Experiment 1, the runner's Discord summary (webhook from the Keychain item
`navi-discord-webhook`) | **Severity:** Low — the runs' tables were right; the one-line summaries misled | **Status:**
each fixed in the runner after the message that showed it; the posted messages stay as sent

### Symptom [the 4 messages posted, each HTTP 204]
- Stage A in Navi Mac (2026-11-18 20:59Z): "**Mac** — Navi live session, Experiment 1 Stage A-navimac (Mac (Navi Mac
  VM)) / 21 cells: 15 accepted (7 with every check passing), 0 stopped, 0 without a report, 0 not visited. / No site
  objected. / Duration: 9 min 54 s." The 21 counted the 6 pre-check and probe rows as cells.
- Stage B (2026-11-18 22:48Z): "Pre-checks: 6 of 6 passed. 15 site cells: 15 accepted (8 with every check passing), 0
  stopped, 0 without a report, 0 not visited. No site objected. Duration: 11 min 29 s." Its header still said "Mac".
- Stage C re-run (2026-11-19 01:51Z): "Pre-checks: 3 of 4 passed. 10 site cells: 5 accepted (4 with every check
  passing), 0 stopped, 5 without a report, 5 not visited… Duration: 3 min 58 s." The 5 Firefox cells were counted
  twice, as "without a report" and as "not visited".
- Stage C's Firefox cells (2026-11-19 02:08Z): "Pre-checks: 2 of 2 passed. 5 site cells: 5 accepted (3 with every
  check passing)… Duration: 2 min 18 s." None of the three bugs.

### Root cause
The summary counted rows of the results table rather than site cells by outcome; the header carried a fixed machine
name; "without a report" and "not visited" were tested independently, so a cell could be both.

### Fix (the runner, private repo; Navi and the checker unchanged)
Pre-checks counted apart from site cells (after Stage A in Navi Mac); the header names the stage's machine (after
Stage B); a not-visited cell counts only as "not visited" (after Stage C).

---

## RESOLVED (v12.20) — Perplexity: no bookmark key on `/session/<id>` chats in all 8 browsers; v12.19's index adapter matched `/search/` only (found 2026-11-18)

**Phase:** DEC-065, Experiment 1, all three counted stages | **Severity:** Medium for users if Perplexity now serves
chats at `/session/`: no bookmarks there, and the index adapter is off | **Status:** fixed in v12.20 (PR #108, merged
2026-11-28), the first fix carried end to end by the live test pipeline; reserved until then by the owner (2026-11-18)

### Symptom
[Navi v12.19, checker 0.3.2, the owner's 3-question test chat at `www.perplexity.ai/session/<id>`; Navi Mac Safari,
Chrome and Firefox, Navi Windows Chrome, Edge and Firefox, Navi Linux Chromium and Firefox; 2026-11-18 20:53Z to
2026-11-19 02:08Z, live site]
- Bookmark: fail in 8 of 8 counted cells, each "flag still nokey after 10 s; not clicked". Navi's bookmark flag on the
  first question never got a message key, so the checker did not click it, and nothing was written.
- Load, Navigate and Jump passed in all 8 (the jumps landed 72-88 px from the top).
- Predicted from the code before any visit (2026-11-18 04:36Z): the test chat is at `/session/`, and v12.19 recognises
  only `/search/<id>`.

### Diagnosis [v12.19's code; not confirmed live with an admin build]
- v12.19's Perplexity index adapter (DEC-046) takes the chat id only from `/search/<id>` (`ixPplxPathId`). On
  `/session/<id>` it never starts, so Navi falls back to its DOM scan, which has no stable message key: hence the
  `nokey:` flags.
- Navigate still passed because a 3-question chat is fully on the page (the agent had expected a partial list). On a
  long chat the windowed list (a Layer 4 site) would make the DOM list partial: not tested.
- Every mock, test and probe in this repo uses `/search/`, so the CI cannot see it (Experiment 1's drift report).
- Whether every new Perplexity chat now opens at `/session/`, or only some, was not measured.

### Solutions considered (none built)
- Fix the adapter's path match now: not done, by the owner's decision (2026-11-18): no Navi fixes until the whole
  pipeline is built; this bug is kept to prove the loop end to end (failure → admin diagnosis → fix PR → live retest).
- The receiver already accepts both paths (`/^\/(search|session)\/[^/?#]+$/`), so the checker visits the chat either
  way.

### Fix (v12.20, PR #108)
- `ixPplxPathId` accepts `/session/<id>` as well as `/search/<id>` (one regex), written by the lab's code fix loop.
- [live, the lab's fix check, 2026-11-29] the bookmark check failed with v12.19 and passed with v12.20 in all 8 browsers;
  [live, the first regular session after the merge] green in all 8 browsers, no new failure. See the CHANGELOG's 12.20 entry.

---

## RESOLVED (v12.21) — Grok: Navigate listed 0 of 3 questions in all 8 browsers; Grok replaced its chat markup and every Grok selector matched nothing (found 2026-11-30)

**Phase:** DEC-065, the live test pipeline's regular sessions | **Severity:** High for Grok users: no question list, no
jump, no question flag | **Status:** fixed in v12.21 (PR #111, merged 2026-12-01), the second fix carried end to end by
the pipeline

### Symptom
[Navi v12.20, the pipeline's checker, its 3-question Grok test chat; Navi Mac Safari, Chrome and Firefox, Navi Windows
Chrome and Edge (session of 2026-11-30, the 5 Grok cells visited) and all 8 browsers (sessions of 2026-12-01); live
site]
- Navigate: fail in every browser, Navi listing 0 questions; Jump skipped; Bookmark "ground-truth-unavailable"; the
  structure capture found no question and no answer.
- The session read it as a site change: Grok's question selectors now matched 0.

### Diagnosis
- Layer 1 (DOM). `div.message-bubble` no longer exists. A question is a `[data-testid="user-message"]` article with its
  text in a `[data-bubble-text]` span, beside an icon toolbar and a hidden label; an answer is a
  `[data-testid="assistant-message"]` article (the pipeline's structure capture, Chrome on macOS, 2026-11-30). Grok
  serves two page layouts to the 8 browsers; both changed.
- Not Layer 4: the 3-question chat is fully on the page.

### What the pipeline needed on the way (the lab, not this repo)
- Its CI copy of Grok's page, captured while v12.20 found no question, kept no test marker, so no build could pass
  Navigate on it and the code fix loop could not show red then green (lab PR #72: the copy builder writes the recorded
  markers on a page where Navi found no question). The other trips are in the lab's report for item F.

### Fix (v12.21, PR #111)
- Grok reads the new articles first (`getUserMessages`, `getAIMessages`), the question text from its `[data-bubble-text]`
  span (`textExtractor`), and keeps the hidden labels and toolbars out (`textExclude`); the old path stays as the
  fallback. Written by the lab's code fix loop.
- [live, the lab's fix check, 2026-12-01] Navigate failed with v12.20 and passed with v12.21 in the 6 failing browsers;
  the full run 40 of 40 judged, no new failure. [live, the first regular session after the merge] Grok's Navigate green
  in all 8 browsers. See the CHANGELOG's 12.21 entry.
- **Open after the fix (ROADMAP item 22):** Grok's Jump failed in 6 of 8 browsers in that session (uncalibrated); Grok's
  image gallery probably finds no images on the new markup; the DOM-scan export writes Navi's flag glyph.

---

## OPEN (UNCALIBRATED) — Experiment 1's jump findings: ChatGPT "not currently rendered" in 5 of 8 browsers, Grok landing exactly 144 px above the view in Chrome and Edge, Safari / Claude skipped; the owner's hand checks disagree (found 2026-11-18 and 2026-11-19)

**Phase:** DEC-065, Experiment 1, Stages A (Navi Mac), B and C | **Severity:** unknown — "found by an uncalibrated
checker, not confirmed" (the owner's classification, 2026-11-18) | **Status:** open; not to be investigated until the
whole pipeline is built and the checks are calibrated (the owner's decision, 2026-11-18)

### Symptom
[Navi v12.19, checker 0.3.2 (one click on the first question's Navigate item; up to 20 s to land; "in view" means the
question's top edge is inside the viewport), the owner's 3-question test chats (each fits one screen), one load per
site per browser, live sites; runs `exp1-A-navimac-2026-11-18T2049`, `exp1-B-2026-11-18T2236`,
`exp1-C-2026-11-19T0147`, `exp1-C-2026-11-19T0205`. Values from the checker's reports: `top` = the question's top edge
relative to the viewport]

| Browser (VM) | Viewport height | ChatGPT jump | Grok jump | Claude jump |
|---|---|---|---|---|
| Safari 26.6.2 (Navi Mac) | 676 px | fail: Navi's toast "That message is not currently rendered — scroll toward it and try again" after 0.33 s; the checker found no question element to measure (`top=null`) | pass, top 128 px, 1.35 s | skip: page hidden (window covered 33 s) |
| Chrome 158 (Navi Mac) | 641 px | fail: Navi flashed the right question, which settled 9 px above the top (`top=-9`) and stayed there 20 s | fail: flashed, settled 144 px above the top (`top=-144`), 20 s | pass |
| Firefox 160.0.1 (Navi Mac) | 615 px | fail: toast after 3.7 s; question 9 px above the top | pass, top 128 px | pass |
| Chrome 157 (Navi Windows) | 653 px | fail: toast after 2.0 s, question in view (top 3 px) | fail: top -144 px | pass |
| Edge 157 (Navi Windows) | 656 px | fail: toast after 1.9 s, question in view (top 6 px) | fail: top -144 px | pass |
| Firefox 160.0 (Navi Windows) | 683 px | pass, top 136 px | pass, top 128 px | pass |
| Chromium 157 (Navi Linux) | 763 px | pass, top 136 px | pass, top 128 px | pass |
| Firefox 160.0-1 (Navi Linux) | 708 px | fail: toast after 0.29 s, question in view (top 58 px) | pass, top 128 px | pass |

- Totals (DEC-065): ChatGPT 2 of 8 (Navi refused in 5, landed 9 px above in 1), Grok 5 of 8, Claude 7 of 8 (Safari
  skipped), Gemini 8 of 8, Perplexity 8 of 8.
- **The same cell, opposite results:** Linux Firefox / ChatGPT passed (top 136 px, the same 708-px viewport) in the
  stopped first run `exp1-C-2026-11-19T0134` at ~01:37Z, and failed in the counted run 30 minutes later.
- **Safari / Claude's skip:** inside the VM, WebKit logged that cell's Safari window `occluded 1` from 14:50:27.8 to
  14:51:00.0 CST (33 s), across the start of the jump stage; in the other four Safari cells the window turned visible
  within 1 s. The checker skips a jump on a hidden page (Claude aborts a jump in a hidden tab). Cause not determined:
  the Mac's window tracker does not follow UTM's window.
- **Not lag:** every refusal is Navi's own toast within 0.29-3.7 s, and every -9 and -144 position held for the full
  20 s. The Mac had 31-43% memory free during the cells.

### The owner's observations, by hand (2026-11-18 21:27Z; the owner's own browsers, versions not given; the 2026-11-12 handoff had the owner's Chrome at Navi 12.19)
- In the owner's own Safari: ChatGPT's jump works and Claude's jump works.
- In Chrome, on Grok: the jump works; the first click after load needed a moment, after which one click went to the
  question every time. In the owner's words: "Record that first-click behavior as something to look at later; it may
  be Navi's, not only the checker's."
- The owner, watching the Mac VM during Stage A: the click on the first question changed nothing on screen.

### Why the checker counts as uncalibrated (the owner's items for the later fine-tuning, 2026-11-18)
- **a. The test chats are too short.** Three one-line questions and answers fit on one screen, so a jump does not have
  to move the page. Longer chats are needed on all five sites, designed together with the full check list.
- **b. The checker acts too fast.** It should wait for the page to finish loading before clicking, retry the way a
  person would, and judge the landing with tolerance. Today it clicks once, right after Navi is ready, and counts a
  question 9 px above the top as a miss.

### Diagnosis (none attempted, by decision)
- The agent's live reading during Stage A called the ChatGPT result "a real Navi issue, not lag" and "the clearest
  real finding of the stage", and listed three "real Navi problems … for the fix loop" (2026-11-18 21:01Z). The
  owner's decision (21:27Z) classified all of them except Perplexity's as found by an uncalibrated checker, not
  confirmed. This entry follows the owner's classification.
- Leads only, not causes: (1) the -144 px landing appears in all three Chromium-family browsers on macOS and Windows,
  but not in Linux Chromium, and it fits the owner's first-click observation (the checker's single click comes right
  after load). (2) The drift analysis of Stages A and B (33 captures, private `local/exp1/drift-synthesis.md`) found
  an invisible 1-pixel element ending each turn in exactly the 4 ChatGPT captures where the jump gave up, and none in
  the 2 where it reached the question; one load per cell, captured after the jump. Re-checked over all 10 ChatGPT
  captures (8 counted, 2 from Stage C's stopped run, 4 of them Linux): present in all 5 refusals, absent in the other
  5. Since the captures follow the jump, it may result from the page not moving rather than cause the refusal. (3) Chrome's viewport in Navi Mac was shorter than Safari's
  (641 vs 676 px).
- Related history, not examined: v12.17 fixed a "not currently rendered" toast on ChatGPT for early questions of long
  chats (the 2026-11-01 entry in this file).

### Solutions considered
- **Investigate and fix now** (offered by the agent, 21:01Z): rejected by the owner: "We build the whole pipeline
  first (Windows, Linux, the full session, the fix loop, the CI), then calibrate the checks, then run it as if for the
  first time."
- **Slow the checker down for Stage B** after the owner's note (22:35Z: "dont check the state like right after the
  click"): not done. The checker stayed frozen at 0.3.2 (the owner's decision); it already waits up to 20 s for a
  landing and 10 s for a bookmark flag, and the agent labelled any timing-shaped failure as possibly lag. None timed
  out.

---

## EXPLAINED — the VM browsers felt "slow and laggy": the Mac had compressed or swapped out almost all of the idle VM's memory; the agent's first "not tight" was wrong (2026-11-18)

**Phase:** DEC-065, Experiment 1, Navi Mac preparation | **Severity:** Low for the stages (unaffected), real for the
owner's hand steps in the VMs | **Status:** explained and accepted by the owner ("as long as it doesnt lag while we
are testing, i think its okay", 20:49Z); the VM stays at 6 GB

### Symptom
- The owner (2026-11-18 19:39Z), after installing Tampermonkey and making the 15 sign-ins in Navi Mac: "the vm
  browsers were slow and laggy i have to say ... for me it was definitely laggy." Later, of Navi Windows (22:35Z):
  "they do lag a little bit than the mac vm".
- Three minutes earlier the agent had reported (19:36Z, DEC-065 "Navi Mac ready"): "the VM itself is not tight (75%
  free inside; its process resident at up to 1.7 GB while a browser runs …)" and "the browsers in the VM were not
  slowed by it (56-61 fps)".

### Diagnosis [this Mac, macOS 26.6.2, Navi Mac at 6 GB, Navi Test still signed in, 2026-11-18 ~19:40Z; no AI site]
- **The agent's "not tight" rested on the wrong numbers:** frame rates of a near-empty test page, drawn while nobody
  used the browser, and the VM process's resident size, which is not its real memory. The agent corrected DEC-065.
- **The Mac had pushed the VM's memory out.** The VM process's footprint was 6.18 GB (its whole 6 GB), of which 0.17
  GB was in RAM; the rest was compressed or in swap. Pressure level "warning", swap 17.5-17.9 of 19.5 GB, the kernel's
  compressor at ~23% CPU in `kernel_task`.
- **How it was measured** (over SSH inside Navi Mac; the scripts were session scratch files): `/usr/bin/python3`
  maps 1 GB and writes one byte per 16 KB page, timed, twice (cold, then warm), while the host's `vm_stat` swap-ins and
  decompressions are read before and after each pass. The VM's real memory comes from `footprint -p` on the
  `com.apple.Virtualization.VirtualMachine.xpc` process (`ps` RSS is only the resident part, which misled the first
  answer). Stalls inside the VM: 500 × 10 ms sleeps woke a median 6.88 ms and at most 9.2 ms late.
- **Causal test:** touching 1 GB inside the VM took 1.44 s the first time (the Mac read back 178 MB from swap and
  decompressed 1.7 GB) and 0.16 s right after (18 MB, 0.4 GB): about 9× slower while evicted. A browser touches
  hundreds of MB on each tab switch, keystroke burst or page load: seconds of stall.
- **Why the Mac is short:** 16 GB for the owner's account (6.8 GB resident: Safari tabs ~2.9 GB, WindowServer ~2.2
  GB), Navi Test still signed in (2.2 GB), the system, and the 6 GB VM.
- **Contributing, not separated:** CPU with the VM idle — UPDD Daemon (a touch-screen driver) ~57% of a core, macOS
  InstantView ~45%, WindowServer ~43%, Creative Cloud ~20%; load 6.7-11. And the display path: the VM window sat on
  X90G-T, an InstantView USB virtual display that captures and compresses everything shown on it before sending it
  over USB.
- Inside the VM, idle: 73% free; a 10 ms timer woke 7-9 ms late, never more.

### Solutions considered
- **Sign out of Navi Test** (frees ~2.2 GB) and **move the VM window to the built-in screen** (out of the USB display
  path): done by the owner (20:28-20:33Z). The owner kept their other apps open ("i cant close more windows as they
  are all necessary to me").
- **4 GB instead of 6** (the owner asked whether it would make the lag worse, 20:28Z): rejected after the measurement
  below. macOS compresses an idle VM whatever its size: a smaller VM changes how much there is to compress, not
  whether, and leaves the browsers less room inside.

### Results & verification [this Mac, after the sign-out, 2026-11-18 20:33-20:46Z]
- Right after the sign-out: pressure still "warning", swap 18.8 GB; 0.05 GB of the VM in RAM; a 1 GB touch took 2.24 s
  cold vs 0.11 s warm (20×).
- After a warm-up (1.53 GB in RAM at 20:33Z) and 10 idle minutes: pressure "normal" (43% free), but 0.20 GB in RAM
  again; 1 GB touch 1.82 s cold vs 0.07 s warm. Ordinary macOS behaviour (memory not in use is compressed for active
  apps), so the lag returns whenever the VM has sat idle and is then used by hand, worst in the first seconds.
- **For the stage it costs little:** the required pre-check on the idle, compressed VM passed in all three browsers at
  58-61 fps, 12-17 s per round trip, the same as warm (12-19 s); each browser's pre-check runs right before its sites.
  In Stage A (20:49-20:59Z) no check timed out; the Mac stayed at 31-37% free, swap 17.4-18.4 GB. Stage B started at
  22.6 GB of swap (falling to 19.6 GB); no check timed out.
- The owner's concern was a lag mistaken for a failed jump; the reports separate the two (a timeout vs a recorded
  landing position).

### Also found: the runner's memory sampler matched the agent's own shell
- In the idle-VM pre-check run the runner's VM column read about 1 MB. The sampler took the first process whose
  command line matched the VM's path, and the agent's own shell command contained that same path. Run alone it read
  0.23 GB. Fixed (20:47Z): take the largest match; it then read 0.32 GB with the agent's shell present, and 1.38 GB at
  Stage A's first pre-check.
- Navi Linux and Navi Mac run under the same Apple Virtualization process name, so the host cannot tell them apart by
  process (`vm-lib.sh`): one more reason for one VM at a time.

---

## RESOLVED — the Navi Mac VM locked itself after 20 idle minutes although its lock setting read "off", and Chrome's pages went hidden; idle timers turned off in all three VMs (found 2026-11-18)

**Phase:** DEC-065, Experiment 1, Navi Mac preparation, then Stage B and C preparation | **Severity:** Medium — a
lock, screen saver or dark display mid-stage makes pages hidden (jumps skipped, 0 fps) | **Status:** fixed in all
three VMs (the agent's decisions, the VMs' own setup)

### Symptom [Navi Mac, macOS 26.6.2, Chrome 158.0.8127.37 / Firefox 160.0.1, local test page, 2026-11-18 ~18:51-18:58Z]
- Chrome's test pages reported hidden, and the VM's front app was `loginwindow`. Firefox kept drawing (it ignores
  occlusion for its key/main window).
- loginwindow's log: `-[LWScreenLock startScreenLock:] | entered kLWLockFromScreenSaverIdleLaunch (3)` at 12:51:39
  CST: after 20 minutes without input, macOS 26 started the screen saver and locked the screen.
- The settings, read at 12:57 CST: `sysadminctl -screenLock status` "screenLock is off"; the screen saver's `idleTime`
  (current host) not set, so the default; `pmset` `sleep 1` (prevented by powerd) and `displaysleep 0`.

### Root cause
macOS 26 locked the screen from the screen saver's idle start although its screen-lock setting read "off" (measured
once in this VM; not found documented). The screen saver occludes all windows (Apple's energy guide), and Chromium
marks its windows occluded when macOS does, and while displays sleep (`WebContentsOcclusionCheckerMac`); so Chrome's
pages went hidden.

### Fix (the agent's decisions, each VM's own setup)
- Navi Mac: screen-saver `idleTime` 0 (never) for navi; system sleep 0 (was 1 min), set as root over SSH with the
  password piped from the Keychain item `navi-vm-mac`, never typed; display sleep already 0. The owner unlocked the VM
  once by hand (their step: the agent does not type passwords).
- Navi Windows (2026-11-18 21:29-21:43Z): display-off and sleep timers from 5 and 15 min to never. A stage outlasts
  both, and Chrome and Edge treat a dark display as covered.
- Navi Linux (2026-11-18 ~23:02-23:10Z, after the owner's go at 23:01:38Z): GNOME's idle blank (5 min), dimming and idle screen-saver activation off;
  sleep "nothing" (was "suspend", timeout 0); the screen lock has been off since 2026-11-16.

### Results & verification
- Navi Mac: no lock during Stage A (20:49-20:59Z). Pages visible in every cell except Safari / Claude's 33 s (cause
  not determined; the jump entry above).
- Navi Windows: Edge's page went hidden once during the first Stage B rehearsal (~21:33Z), not reproduced in 4 later
  Edge pages; Stage B's pre-checks were visible at 45-65 fps.
- Navi Linux: the rehearsal and restore check, 8 pages, visible at 49-53 fps; Stage C's pre-checks 60-61 fps.

### Also in Navi Mac: zsh's `log` is a built-in
In the VM's login shell, zsh, `log` is a built-in command, so every `log show …` the agent sent there over SSH
returned nothing, silently (found 2026-11-18 18:59Z). Use `/usr/bin/log`.

---

## RESOLVED — a Safari closed with `killall` restored and reloaded its last page at the next start; every browser in every VM now quits the normal way (found 2026-11-18)

**Phase:** DEC-065, Experiment 1, Navi Mac preparation, then Stages B and C | **Severity:** High as a risk — in a
stage, a reloaded page is a second load of the previous cell's AI site, against "one page load per site per browser" |
**Status:** fixed in the runner for all three VMs (the agent's decision); checked with restore tests on the local page

### Symptom [Navi Mac, Safari 26.6.2 + Userscripts 4.8.6, local test page, 2026-11-18 ~18:2x-18:49Z]
- First observation (during the Userscripts proof): a Safari killed with `killall` kept two of its old tabs at the
  next launch ("Google", "Userscripts page"), but the killed test pages did not load again (none re-posted to the
  receiver).
- Then: a Safari killed with `killall` restored its last tab and loaded it again. A closed test page re-reported 3.5
  min later, at the next launch, and another when the owner clicked in Safari.
- The two observations disagree on whether the killed page loads again; both stand. The Navi Mac evaluation
  (2026-11-18 02:37-02:57Z) had also closed every browser with `killall`, and did not check for restored pages.

### Root cause [inferred from the behaviour; the browsers' restore logic was not read]
A killed browser is, for the browser, a crash, and it offers or performs a restore of the last session at the next
start. A normal quit saves the state it ends in.

### Solutions considered
- **Keep `killall` and clear the session files before each start:** rejected as browser-internal and fragile.
- **Quit normally** (chosen): the quit Apple Event (`osascript -e 'tell application "<app>" to quit'` with a 30 s
  timeout), as Cmd-Q. macOS asked for no consent in the VM.

### Fix (the runner)
- Navi Mac: Safari, Chrome and Firefox quit with the quit Apple Event.
- Navi Windows: a task pair, NaviOpen and NaviClose, runs in navi's interactive session (a `taskkill` from SSH cannot
  reach another session's windows); NaviClose runs `taskkill` without `/f`.
- Navi Linux: SIGTERM to the browser's main process; both browsers treat it as a clean quit.
- Never forced: a browser that does not quit within 20 s is reported NOT-QUIT and its remaining cells are stopped. (A
  VM likewise gets `utmctl stop --force` only as a logged last resort.)
- Earlier, in Navi Test (2026-11-17/18): the runner closed only the Safari tabs it had opened, and the Stage 0 runner
  profiles were set never to reopen the previous session.

### Results & verification [local test page]
- Navi Mac: 3 pages each in Safari, Chrome and Firefox, 40 s apart, normal quits: none loaded twice.
- Navi Windows (2026-11-18 21:36-21:42Z): 9 pages, 3 per browser, none twice; Chrome and Edge 56-57 fps, Firefox 34-40
  fps, all visible.
- Navi Linux (2026-11-18 23:04-23:08Z): 8 pages, none twice, 49-53 fps.
- In the stages: every browser quit cleanly in Stage A (Navi Mac), B and C, and the receiver logged no checker request
  it had not asked for.
- The one forced close since: Windows Firefox's windowless autostart process (the autostart entry above), which had no
  site session to restore.

---

## RESOLVED — Userscripts (Safari) ignored an `@match` with a port, and did not pick up a new script file until a Safari window gained focus; the earlier "a click per update" record was a spoiled measurement (found 2026-11-18)

**Phase:** DEC-065, Experiment 1, the required pre-check (Navi Test) and Navi Mac preparation | **Severity:** Medium —
the checker silently did not run on its pre-check page, and every checker update looked as if it needed the owner's
click | **Status:** fixed: port-free match patterns (checker 0.3.1), and the runner reloads Userscripts' index by
moving focus (`open -a Finder; open -a Safari`)

### Symptom
- Navi Test [Safari 26.6.2, Userscripts 4.8.6, background session, 2026-11-18 ~05:1x-05:4xZ]: after checker 0.3.0 was
  written into Userscripts' folder, Safari's pre-check page never contacted the receiver. The agent recorded it
  (DEC-065, `d28cdfe`) as "each checker update in Safari needs the owner's click on the Userscripts toolbar icon (its
  README's quirk, now measured)", and asked the owner for that click per update.
- Navi Test, ~05:4xZ: a test script matching `http://127.0.0.1:8790/exp1/*` did not run; one matching
  `http://127.0.0.1/exp1/*` did.
- Navi Mac [Safari 26.6.2, Userscripts 4.8.6 copied from the Mac, 2026-11-18 18:21-18:34Z]: a new one-line script
  ("Navi diag (VM proof)", matching `http://192.168.64.1/exp1/*`, no port) did not run in 4 loads, including after a
  Safari restart and after the owner's popup click (18:31Z: "clicked it, navi diag is listed, try again"). The owner
  also saw it (18:32Z): the script was listed but not active on the probe page, "so make sure that the sites match".

### Root cause [Userscripts' own source, v4.8.6; measured in Navi Mac]
- **Port:** Userscripts matches the host without the port (and the path with its query), so a pattern with `:8790`
  never matches.
- **Index:** injection reads only an index (`manifest.json` in the extension's container), whose `match` table was
  empty. The index is rebuilt on the extension's install and whenever a Safari window gains focus
  (`browser.windows.onFocusChanged` → `NATIVE_CHECKS`); opening the popup does not rebuild it.
- So the Navi Test record mixed two causes: 0.3.0's pre-check patterns carried the port (it could not run there at
  all), and what reloads the index was never isolated. In Navi Test the owner's click came with a visit that focused a
  Safari window, which also rebuilds the index [inferred].

### Solutions considered
- **One owner click per update:** dropped once the source showed what rebuilds the index.
- **An App Store sign-in in Navi Mac with a new Apple Account** (the owner's fallback, 2026-11-18): not needed; the
  copied app works.
- **Move focus from the runner** (chosen): `open -a Finder; open -a Safari`, no click.

### Fix
- Checker 0.3.1 (2026-11-18 ~05:49Z): port-free pre-check patterns beside 0.3.0's ported ones.
- The runner moves focus to rebuild Userscripts' index before Safari's pre-check; script files are copied into
  `~/NaviLab/userscripts` over SSH, no click.

### Results & verification
- Navi Mac: after `open -a Finder; open -a Safari`, the index held `http://192.168.64.1/exp1/*`, and the next load ran
  the script (`data-navi-diag-vm=ran`; visible, 53 fps).
- Checker 0.3.2 then went in by file copy alone; Safari's full pre-check passed (local page 53 fps, example.com 59
  fps), and again in Stage A (60-61 fps). Navi v12.19 in that folder is byte-identical to the published build.
- Navi Test: 0.3.1 loaded after the owner's click (its pre-check report arrived at 06:02Z; the page was hidden, the
  Safari entry below).

### Also: copying the app into the VM
`/Applications/Userscripts.app` (4.8.6, Mac App Store signature) was copied from the Mac into Navi Mac with `ditto`
over SSH (the owner's "cheap way first", 2026-11-18): signature valid, accepted as App Store software with no Apple
Account in the VM, started and stayed running; macOS registered its Safari extension after `lsregister`. Apps copied
in over SSH (Chrome and Firefox too, 2026-11-18 ~02:41Z) are not found by `open -a` until registered with
`lsregister`. The owner's four clicks in the VM: enable the extension in Safari, allow it on all websites, set its
save folder to `~/NaviLab/userscripts` (its default folder is inside its app container, which macOS protects from
other programs).

---

## RESOLVED (HARNESS) — Stage A's Chrome cell never reached the receiver: the owner's installs had gone into copied profiles the runner no longer used; and the runner's 180 s cap was shorter than the checker's 300 s deadline (found 2026-11-18)

**Phase:** DEC-065, Experiment 1, Stage A in Navi Test (run `exp1-A-2026-11-18T0437`) | **Severity:** High for the
stage — 3 of its 6 cells gave no result, and each still spent its one page load (Chrome / Claude was Chrome's one
Claude visit) | **Status:** resolved: launchers deleted, installs verified in the normal profiles, cap 420 s, the
required pre-check; both faults the agent's

### Symptom [Navi Test in the background; Safari 26.6.2 + Userscripts 4.8.6; Chrome 157.0.8103.79 with the occlusion switches + Tampermonkey 5.5.1; checker 0.2.0; Navi v12.19; 2026-11-18 04:37-04:51Z; live sites]
The receiver's log:
- Safari / ChatGPT armed 04:38:22Z, claimed 04:38:29Z (+7 s), no report: the runner closed the tab at its 180 s cap.
  Safari / Perplexity armed 04:43:54Z, claimed 04:44:03Z (+9 s), cut off the same way.
- Chrome / Claude armed 04:47:16Z and never claimed: the checker never contacted the receiver.
- The owner, after the checker update in Navi Test (05:41Z): "did you remove ai conversaton navigator on chrome and
  firefox? i only saw the navi exp1 that is now updated to 0.3.0 but no ai conversation navigator." Earlier (04:32Z)
  the owner had found in Firefox's Tampermonkey "your earlier 'Navi probe' script" and deleted it: a script the agent
  had installed only into the copied profile.

### Root cause chain
- **The cap:** the runner's per-cell cap (180 s) was shorter than the checker's own deadline (5 minutes, plus its
  report). Safari's ChatGPT and Perplexity checkers were still running when their tabs closed.
- **Why copies existed:** in Stage 0 (WebDriver, 2026-11-16/17) Chrome refused automation on its default data folder,
  so the agent made the runner's `release` profiles copies of Navi Test's default profiles
  (`~/NaviLab/profiles/chrome-release` and `firefox-release`) and gave the owner launchers for them in
  `~/NaviLab/launchers` ("Navi Chrome (release).command", "Navi Firefox (release).command"; their last-access times, 2026-11-17 22:20
  and 22:26 CST, are when the owner opened them for the first installs, which landed 22:29-22:30 CST).
- **A signal missed before Stage A:** at 2026-11-18 04:34Z the agent's read of the normal profiles found no
  Tampermonkey script names in either, and the agent told the owner the lists "can't be read: both browsers store
  them compressed". At 06:00Z a fixed-string search of the same storage found both names and the version: the 04:34Z
  result was most likely a true absence, reported as "unreadable".
- **The switch not carried through:** after the redesign the runner opens Navi Test's normal profiles (the way a
  bookmark would), but the agent did not withdraw the launchers, and its install steps (2026-11-17 22:28Z) did not say
  how to open the browsers.
- **Evidence** (2026-11-18 05:42Z, file times only, read as navi): Tampermonkey storage last written 22:29-22:30 CST
  on 2026-11-17 in the copies (the owner's first installs: Navi and checker 0.2.0) and 23:38 CST in the normal
  profiles (Chrome `Default`, Firefox `*.default-release`: the 0.3.0 update only). The Chrome the runner started had
  no checker and no Navi.

### Solutions considered (the decision log)
- **Raise the cap and run the 9 remaining cells**, all now or Firefox first (the agent's options, 04:51Z): not taken.
  The owner stopped Stage A (05:05Z), the 6 cells standing, and required before any further site visit: fix the cap;
  prove the full round trip on the local page under the real managers in Navi Test; find why Chrome's checker never
  reached the receiver; find why Safari reported hidden; and make the local round trip a required pre-check before
  every stage.
- **A permission prompt hidden in the background session** (the agent's first guess, 04:51Z), then **Chrome's Local
  Network Access blocking a public page's request to 127.0.0.1** (the agent's "lead suspect", 05:17Z): both wrong. The
  planned test, a page served from 192.168.64.1 reaching 127.0.0.1, passed in Chrome and Firefox once the checker was
  in the right profile: Chrome blocked nothing.
- **Reading the installed scripts from the profiles:** before the stage the agent said Tampermonkey's lists "can't be
  read from the files: both browsers store them compressed" (04:36Z) and relied on the owner's installs. At 06:00Z it
  found the scripts' names and the version string in each profile's Tampermonkey storage, read as files. Since then
  installs are verified from the files before every stage.
- It was the owner's question at 05:41Z that exposed the mix-up.

### Fix
- The cap is 420 s (`REPORT_CAP_S`; the checker's deadline is 300 s).
- The launchers were deleted (05:49Z). The owner installed Navi v12.19 and checker 0.3.1 in the normal profiles,
  Chrome and Firefox opened from the Dock (06:00Z). The two copied profiles (339 MB and 284 MB) were deleted at the
  owner's request (17:24Z).
- **The required pre-check** (checker 0.3.0 and the runner; the owner's requirement, 2026-11-18): before a browser's
  site cells, the receiver's local page is opened the stage's way; the checker must report through the real manager,
  and the page must be visible and draw at least 20 fps within 90 s, or none of that browser's site cells is visited.
  Reports carry the manager's name and version and the receiver addresses tried. From checker 0.3.2 (the owner's
  addition, 2026-11-18): `https://example.com/` is then loaded once and the checker must report from it.
- **`--cells`** (the agent's, 06:05Z): the runner opens exactly the listed cells after pre-checking their browsers.
  Before, it could run only whole browsers, so re-running Chrome's other sites would also have reopened claude.ai in
  Chrome.
- A gap the agent noted (05:57Z): the pre-check proves the checker is installed, not Navi (Navi runs only on the five
  sites). Covered by verifying both scripts from the profile files before a stage.

### Results & verification
- Pre-check in Navi Test [checker 0.3.1, local page, 2026-11-18 06:02-06:03Z]: Chrome (switches) with Tampermonkey
  5.5.1 visible at 61 fps, 127.0.0.1 answered first try; Firefox with Tampermonkey 5.5.0 visible at 61 fps. From a
  page served at 192.168.64.1 (before 05:49Z): both passed at 60/61 fps. Safari failed (hidden, 0 fps; the next
  entry).
- Counted as page loads although lost: Safari / ChatGPT, Safari / Perplexity and Chrome / Claude. None was re-run in
  Navi Test (the owner's decision, 2026-11-18); the 9 unvisited cells were never run there.
- In the counted runs every pre-check and probe passed except Linux Firefox's probe in `exp1-C-2026-11-19T0147`, which
  blocked its cells as designed (the Troubleshoot entry above).

---

## OPEN — Safari in a background fast-user-switching session (Navi Test) draws its pages hidden at 0 fps; why it rendered on 2026-11-17 is unexplained (found 2026-11-18)

**Phase:** DEC-065, Experiment 1, Stage A in Navi Test and the local investigation the owner required after it |
**Severity:** High for the Navi Test design — no Safari cell can be measured there (jumps skipped, any timing
invalid) | **Status:** open and parked. The owner (2026-11-18 17:21Z): "I'm done with Safari testing in Navi Test. The
Mac's cells move to the Navi Mac VM, all three browsers, so every OS is tested in a VM. No lock, display-sleep, dock
or sleep tests." Safari renders in Navi Mac, even minimized. Navi Test frozen as of ~17:30Z.

### Symptom
[this Mac, macOS 26.6.2, Safari 26.6.2 (user agent `Version/26.6.2 Safari/605.1.15` on both days), Userscripts 4.8.6,
Navi Test in the background with the owner in their own account; the local test page unless stated]

| When | The Safari process, and how it was launched | Result |
|---|---|---|
| 2026-11-17 03:21-03:22Z | not identified (Stage 0 probe, AppleScript, example.com) | `hidden` once, `visible` once; no frame count |
| 2026-11-17 20:46Z | 53256, started by the owner inside Navi Test at 03:43:19Z (WindowServer: on console) | visible, 24/48/48 fps, 3 runs |
| 2026-11-17 22:08Z | 53256 | visible, 53 fps (the runner's rehearsal) |
| 2026-11-18 04:35-04:44Z | 89154, started by the runner's rehearsal (`open -a Safari`) at 04:35:06Z (off console) | hidden, 0 fps: the rehearsal, then Stage A's Safari pages (Claude 24 s, Gemini 21 s, Grok 109 s accepted with jump `skip: hidden-tab`; Grok's Navi panel needed a second click, `orb.reinject`) |
| 2026-11-18 ~05:0x-05:1xZ | 89154, then 97631, started by the agent's "not running" case at 05:08:38Z (off console) | hidden, 0 fps, 9 of 9: Safari running with no window, not running, with a window already open; the same rounds gave Chrome (switches) and Firefox 54/54/54 fps, visible |
| 2026-11-18 ~05:46Z | 97631 (recorded then as "Safari started by the owner") | hidden, 0 fps |
| 2026-11-18 06:01Z | 97631, three tabs in a window the owner opened while in Navi Test | hidden, 0 fps, 3 of 3 |
| 2026-11-18 06:02Z | 97631, the pre-check (checker 0.3.1) | report received, hidden, 0 fps |
| 2026-11-18 06:13Z | 3 new processes, each quit and relaunched from the background (off console) | hidden, 0 fps, 3 of 3 |
| 2026-11-18 06:25-06:27Z | 26809, started by the owner from the Dock inside Navi Test (on console) | hidden, 0 fps, 9 of 9: tabs in its window, a new window, the no-window case |
| 2026-11-18 17:12-17:13Z | 82025, started by the owner (on console), four ordinary pages loading when the owner switched away at 57 s | hidden, 0 fps, 4 of 4 |

No sleep, wake or display-off happened from 2026-11-17 16:45:30Z on (the last wake, before every run). Process 53256
ended at 2026-11-18 04:30:11Z, as the owner finished the pre-Stage-A steps; nothing launched Safari on console again
until 26809.

### The mechanism [WebKit `main` at f9968b516f1b, read by the research workflow wf_08b7a130-5aa, 2026-11-18; Safari 26.6.2 writes the same log lines, so inferred to match]
- A page is visible only while its window is not occluded (`PageClientImpl::isViewVisible`). An occluded window makes
  the page `hidden` and suspends requestAnimationFrame: the 0 fps.
- Occlusion detection is on by default; only an app that embeds WebKit can turn it off (the private SPI
  `_setWindowOcclusionDetectionEnabled:`). Safari has no setting or defaults key for it: there is no Safari equivalent
  of Chrome's switches. Console state itself does not feed WebKit's visibility (it mutes media capture only).
- **Measured in this Mac's logs:** leaving the console marks navi's windows occluded within ~160 ms. Process 26809:
  `occluded 0` while on console; 06:23:55.054Z the session switch; 06:23:55.199Z WindowServer "updated window … from
  "visible" to "occluded""; 06:23:55.216Z Safari `window occluded 1`. Windows created while navi is off console start
  occluded (both periods). In 97631, while the owner was inside Navi Test (~05:39Z), its window logged `occluded 0`
  and `viewIsBecomingVisible`; a window created after the switch away logged `occluded 1`.
- So hidden is the expected state, and the anomaly is 2026-11-17: 53256's window was not occluded. 53256 left no
  window-state record: macOS quarantined its logging 3 s after launch ("QUARANTINED DUE TO HIGH LOGGING VOLUME",
  2026-11-17 03:43:22Z), so its state that day cannot be read. The owner switched away from Navi Test 35 s after
  launching it, and Navi Test then stayed off console until 2026-11-18 04:06:57Z.
- Firefox 160 ignores macOS occlusion for its key or main window (bug 2033230, since 154.0a1): the likely reason
  Firefox renders in the background session [inferred]. Chromium honours occlusion (the Chrome entry below).

### Hypotheses, in the order tested (the decision log)
| Hypothesis | Whose, when | Why it looked right | Test | Result |
|---|---|---|---|---|
| Background Safari never renders | the agent, 05:17Z | 9 of 9 hidden in three states | the 11-17 record | wrong: 53256 rendered at 24/48/48 and 53 fps |
| A Safari the owner starts inside Navi Test keeps rendering | the agent's inference, 05:17Z | 53256 was the owner's | the ~05:46Z run | invalid: that Safari (97631) was launched off console by the agent's script; the owner had only used it (the Userscripts click, closing its windows) |
| Who created the window | the agent, 05:52Z, after the owner asked: "if safari cant be rendered at all then why did it work on very first try?" | every hidden run's window was made in the background; on 11-17 the pages opened as tabs in the owner's window (inferred: no window count was taken then) | the owner opened one window in Navi Test and switched back; 3 tabs in it (06:01Z) | hidden 3 of 3, but in 97631: tested in an off-console Safari, the wrong process |
| How Safari was launched (on or off console) | the agent, 06:14Z, reported as "I found why" before its success half was tested | WindowServer's launch lines: 53256 on console, 89154 and 97631 off | the failure half replicated, 3 of 3 (06:13Z); the success half: the owner quit Safari and started it from the Dock (26809, on console), 9 runs at 06:25-06:27Z | hidden 9 of 9: refuted; the on/off split was a coincidence |
| Sleep and wake re-evaluate existing windows | the agent's next suspect, 06:30Z | the lid was closed (Clamshell Sleep, 2026-11-17 05:00:44Z) after 53256's launch; full wakes at 15:32, 16:04 and 16:45:30Z; the visible runs followed; nothing slept since | not run | the owner decided not to test it (17:21Z) |
| A loaded, busy window at the moment of the switch | the owner's idea (06:30Z: "the very first safari run, i signed into all 5 sites myself and left it with 5 sites"), sharpened by the research's skeptic (candidate 3: an occlusion update missed while Safari was busy, 35 s after launch) | 11-17's window held five pages the owner had just loaded; every later test left Safari on its start page | the owner quit Safari, started it (82025, on console), opened four ordinary pages (they forgot the fifth) and switched away 57 s after launch (17:09-17:11Z); 3 test tabs plus a new-window control | hidden 4 of 4. WebKit: `occluded 0` from 11:10:40 to 11:10:51 CST (182 log lines), `occluded 1` in the same second the owner switched away. Weakened (one trial, 57 s not 35 s, ordinary pages not the five AI sites) |

**Untested, by the owner's decision (2026-11-18):** lock and unlock; display sleep and wake; the USB-C dock replug
(InstantView's three virtual displays were created at 2026-11-17 20:41:10Z, 5 min 24 s before the first visible run,
and none existed from 2026-11-17 03:05Z until then); a real sleep; whether the 11-17 window was full screen, on its
own Space or playing media (the agent asked; no answer before the decision); 17 hours off console. One data point
against "a display change alone un-occludes": 26809 went occluded at 06:23:55Z, three displays were added at
06:24:00-06:24:04Z, and it still logged `window occluded 1` at 06:25:35Z (one trial).

**Two data points recorded only in the 2026-11-19 docs pass (DEC-065, "Corrections and additions"):**
- The Stage 0 probe of 2026-11-17 03:21-03:22Z (AppleScript, Navi Test in the background) read `visible` once in
  Safari, before 53256 existed and before the lid-closed sleep at 05:00:44Z. One read, no frame count, the process not
  identified; no InstantView display existed then either.
- **53256 itself read hidden two minutes after its launch:** at 03:45:48Z (an in-page read) and 03:47:18Z (the
  sign-in check), with the owner in their own account, all five of the owner's AI-site tabs returned
  `document.visibilityState = "hidden"` (the tab in front and the window count were not recorded). So 53256's window
  was most likely occluded after the switch, like every later one, and became un-occluded some time before 20:46Z:
  after the lid-closed sleep, the wakes and the dock plug at 20:41Z. This weakens "busy at the switch" and points at
  the sleep/wake and dock candidates.
- **The research skeptic's caveat:** the record cannot tell wake/unlock from the dock: no Safari run fell between the
  16:45Z full wake and the 20:41:04Z dock plug; the dock and InstantView event recurred on 2026-11-18 04:34:10-22Z with
  no Navi Test Safari running; and the 06:24Z "display change" data point above had no USB plug or InstantView
  restart, so it does not test the dock. Its ranking: wake/unlock ~40%, the dock ~15%, a missed update at the switch
  ~10%; its dock test (unplug ~10 s, replug, wait for `virtualDisplayCreate`, open a tab in the existing window) was not
  run (the owner's decision).
- AppleScript's window `visible` is not WebKit's page visibility: at 06:00Z the owner's window read visible, not
  minimized, while all 3 pages opened in it drew hidden at 0 fps.
- When the owner asked (06:07Z) to quit Safari, reopen it and "visit the site", the agent used the local test page:
  it was the page that rendered on 11-17, and a second AI-site load would break the one-load rule.

### The agent's errors, and the corrections (all recorded in DEC-065)
- **Causes stated before they were tested:** "most likely … a Safari you had started while Navi Test was the active
  session" (05:17Z), "can't render … whoever started it" (05:49Z), then "I found why … how the Safari app itself was
  started" (06:14Z). Each was corrected after the owner's questions (05:51Z, 06:07Z: "i need you to actually research
  and experiment and find out and replicate the issue"): `04bcdda` (the window idea as a hypothesis), `ef83c16`, then
  the refutation. The agent to the owner (06:30Z): "the logs lined up perfectly for that one, so I was sure too.
  That's exactly why I should have tested it before calling it the cause."
- **Tests run in the wrong process:** the runs labelled "Safari started by you" and "your own window" both ran in
  97631, which the agent's script had launched off console. The "window already open" case had also been called "the
  earlier condition" although the agent's script had created that window in the background.
- **An inference written as a fact:** that the 11-17 pages opened as tabs in the owner's window; no window count was
  taken then (corrected at the context re-read, 05:57Z).
- **A side effect:** the research job's (b2) step closed the owner's on-console window at 06:26:50Z (intended: Stage
  A's no-window state).

### Outcome and how to pick it up
- The owner's decision (17:21Z): the Mac's cells moved to Navi Mac. There [UTM, Apple Virtualization, macOS 26.6.2,
  local page, 2026-11-18 ~02:4x-03:0xZ]: Safari 43/36/46 fps visible with the VM window on screen, 47/45/47 minimized
  (inside the VM its own user is always on console). In Stage A there Safari's pre-checks passed at 60-61 fps, and
  four of five cells were visible within 1 s.
- The required pre-check (visible, at least 20 fps) now blocks any browser that does not render, before any site
  visit.
- **Reproduce the hidden result:** with the receiver running and the owner in their own account, submit
  `stage0/mac/27-safari-hidden-repro.sh` (private repo) through `/Users/Shared/navi-lab/bin/navijob.sh` (it runs as
  navi). Its header lists the log commands: WebKit's `isViewVisible … window occluded 1` by Safari's pid,
  WindowServer's `PID <pid> in session … on/off console` launch line, and WindowServer's "updated window" states.
- Navi Test's installed state, frozen: DEC-065, "Navi Test, frozen as of 2026-11-18 ~17:30Z".

---

## RESOLVED — Chrome in the background Navi Test session drew 4-8 fps and turned hidden; three Chrome switches fixed it (accepted by the owner), then moot in Navi Mac; Firefox's first background run drew 0 frames once (found 2026-11-17)

**Phase:** DEC-065, Stage 0 and Experiment 1 preparation | **Severity:** High for the Navi Test design — a hidden page
gives plausible but wrong jump results | **Status:** resolved by the switches for Stage A in Navi Test; moot since the
move to Navi Mac, where Chrome renders with no switches

### Symptom
[this Mac, macOS 26.6.2, Navi Test in the background, the local test page opened normally (the way a bookmark opens),
3 runs each, 2026-11-17 ~20:46Z]

| Browser | fps | Visibility |
|---|---|---|
| Safari 26.6.2 | 24/48/48 | visible (process 53256; the Safari entry above) |
| Firefox 160.0 | 48/48/48 | visible |
| Chrome 157.0.8103.79 | 4/8/8 | turns hidden |

Earlier single runs disagree [Stage 0, 2026-11-17 03:22:09Z, Navi Test in the background; WebDriver sessions with
fresh temporary profiles on example.com for Chrome and Firefox, AppleScript for Safari]: Firefox (WebDriver) "visible,
0 frames in 4 s"; Chrome (WebDriver, defaults) visible at 56 fps; Chrome (WebDriver, the three switches) visible at 47
fps; Safari visible once, hidden once. The agent called them single runs, "not a conclusion yet". So under WebDriver,
default Chrome rendered and Firefox did not: the reverse of the later normal-open runs. Which switches chromedriver
itself passes was not read [not investigated].

### Diagnosis
- Chrome (Chromium's `WebContentsOcclusionCheckerMac`) follows macOS's occlusion state for its windows, and an
  off-console session's windows are occluded (the Safari entry), so Chrome throttles the page and then marks it
  hidden. Chromium added `--disable-backgrounding-occluded-windows` because test windows were being backgrounded by
  occlusion.
- Firefox 160 ignores occlusion for its key or main window (bug 2033230) [inferred as the reason it renders]. Its
  0-fps run was never seen again: 48/48/48 (2026-11-17), 54/54/54 (2026-11-18, Navi Test), 60-61 fps in every
  pre-check.

### Solutions considered (the owner asked for three measurements first, 2026-11-17 21:48Z)
[Chrome 157.0.8103.79, local page, 3 runs each, 2026-11-17 21:49-21:53Z]

| Option | fps | Visible? |
|---|---|---|
| 1. The owner's account, a new dedicated Chrome profile, window visible but not focused | 53/54/54 | yes |
| 2. The same, window fully covered | 0/0/0 | hidden from the start |
| 3. Navi Test in the background with `--disable-backgrounding-occluded-windows --disable-renderer-backgrounding --disable-background-timer-throttling` | 54/53/54 | yes |

- The agent first advised against the switches (20:58Z): "the page would then report itself visible while nothing is
  on screen, which is close to the masking you've ruled out". After measuring, it set out that they change nothing a
  site can identify (such as the user agent) but make the page count as visible while no one sees it, and left the
  call to the owner.
- Option 1 works only while the window stays uncovered for the whole Chrome stage, and runs in the owner's macOS
  account: it shares that account's reach, the "Chrome Safe Storage" Keychain key, the Chrome app and its macOS
  permissions, the Downloads folder and the screen.
- A macOS VM: the owner's rule was to try it only if options 1 and 3 both failed.

### Fix (the owner's decisions, 2026-11-17 22:06Z)
1. Chrome's three switches in background Navi Test are acceptable under the "nothing hidden" rule (they change nothing
   a site can identify); such cells are labelled "background session, occlusion switches on".
2. Stage A runs in Navi Test: Safari and Firefox as they are, Chrome with the switches.
3. Nothing runs in the owner's account or with Navi Test as the active session: the active-session watcher dropped,
   and the dedicated profile folder (`~/Library/Application Support/NaviLab/chrome-exp`, 63 MB) removed with its empty
   parent.
4. Navi Mac evaluated in parallel as a possible permanent home for the Mac's browsers.

### Also found: a running Chrome takes a URL without the switches
In the rehearsal before Stage A (2026-11-18 ~04:33-04:36Z), an `open` with a URL went to an already-running Chrome,
which had been started without the switches. The runner now quits Chrome and Firefox before opening each cell; the
rehearsal's fresh Chrome then carried all three switches (`chrome://version`), every page reported, and nothing was
left running.

### Results & verification
- Navi Test: Chrome's pre-check with the switches visible at 61 fps (2026-11-18 06:03Z). Its one site cell was lost to
  the harness (the Stage A entry above).
- Navi Mac [Chrome 158.0.8127.37, no switches, local page]: 49/46/49 fps visible with the VM window on screen,
  49/49/46 minimized. Its first runs reported nothing until given 20 s (a slower cold start, not a rendering fault).
  No Chrome, Edge or Chromium cell in the counted stages used the switches.

---

## NOT A BUG (SITE POLICY) — claude.ai showed Cloudflare's "Just a moment" on every automated Chrome path and on Firefox WebDriver; ChatGPT stuck on it under Chrome WebDriver; `safaridriver` sessions start with no cookies (2026-11-17)

**Phase:** DEC-065, Stage 0 item 2 (the first spec's scripted design) | **Severity:** blocking for that design, and
the reason it was replaced | **Status:** not a bug: the site enforcing its terms. The owner's decisions: no automated
claude.ai access (2026-11-16, local time), a terms review of the other four sites, then the redesign (2026-11-17)

### Symptom
[Navi Test in the background; macOS 26.6.2; Chrome 157.0.8103.79, Firefox 160.0, Safari 26.6.2; Tampermonkey 5.5.1
(Chrome) and 5.5.0 (Firefox), Userscripts 4.8.6; the navigator NOT installed; the free test accounts the owner had
just signed in (all 15, 2026-11-17 03:45Z); the runner's check was each site's own session GET, booleans only (Grok by
its conversation list's status); 2026-11-17 03:47-04:05Z]

| Site | Safari (AppleScript) | Chrome attached | Chrome WebDriver | Firefox WebDriver |
|---|---|---|---|---|
| ChatGPT | yes | yes | signed in, but the page stays on Cloudflare's "Just a moment" (25 s) | yes |
| Gemini | yes | yes | yes | yes |
| Grok | yes | yes | yes | yes |
| Perplexity | yes | yes | yes | yes |
| Claude | yes | Cloudflare: a 403 HTML page, then "Just a moment" that did not clear in 25 s | Cloudflare | Cloudflare |

- The challenge grew stricter after about ten automated Claude visits in twenty minutes (Chrome and Firefox), so no
  further Claude visits were made. The owner's five Safari tabs (claude.ai among them) were read three times: an
  in-page read at 03:45:48Z and session GETs at 03:47:18Z and 04:04:41Z.
- Firefox's attached (remote-debugging) path was implemented and tried once, at 04:12:06Z, on Grok and Perplexity only
  (after the owner's first answer, "cool down, re-measure", and before their "Option 4" arrived); it failed to connect
  ("unknown error") before any page loaded, so it was never measured.
- The first signed-in check (03:47-03:54Z) ran on the copied `release` profiles before the agent found the sign-ins were
  in the default profiles: Chrome WebDriver, Chrome attached and Firefox WebDriver were signed out on all five sites
  (Chrome attached on claude.ai landed on its login page with an hCaptcha).
- `safaridriver` (WebDriver) sessions start with an empty cookie store and keep nothing for the next session, so they
  can never be signed in (logins are never automated); Userscripts does run in them, with `navigator.webdriver` true.
- Other Stage 0 path details: chromedriver normally starts Chrome with `--use-mock-keychain`, which cannot read a
  signed-in profile's cookies (the runner dropped it, checked on `chrome://version`); Chrome refuses automation on its
  default data folder (hence the copied profiles of the Stage A entry); `safaridriver` needed a one-time `safaridriver
  --enable` with an administrator's password (the owner's), beyond the "Allow remote automation" checkbox; the
  runner's control of Safari needed macOS's Apple Events permission (error `-1743` until the prompt was accepted).

### Diagnosis
Cloudflare's protection on claude.ai, meeting automation (WebDriver; the attached path drives Chrome through remote
debugging). Anthropic's Consumer Terms (section 3, effective 2025-10-08) prohibit accessing the Services "through
automated or non-human means, whether through a bot, script, or otherwise", except via an API key or explicit
permission (the owner's reading; the agent's review confirmed it word for word).

### Solutions considered (the spec's stop-and-ask, 2026-11-17 04:08Z)
- The agent's three options: "Cool down, re-measure" (recommended), "Claude on Safari only", "I clear it by hand". The
  owner picked "Cool down, re-measure" (04:11Z), then replaced it a minute later with their own decision (04:12Z,
  below).
- Never considered, by rule: solving challenges, hiding automation, or picking a channel because a site's protection
  cannot see it (the agent's stance in DEC-065; rule 4 of the redesign).

### Fix (the owner's decisions)
- **2026-11-16, local time (04:12Z on 11-17):** no automated visits to claude.ai, on any path, Safari included ("an
  unchallenged path doesn't make it allowed"); Claude cells only on demand, by hand; the owner creates the Claude
  canaries; no Claude re-measurements or retries; automated visits to ChatGPT, Gemini, Grok and Perplexity paused
  until the owner reviews each site's terms.
- **The terms review** (the agent's, 2026-11-17 04:22Z; private repo `docs/site-terms.md`, `ebaff73`; a plain reading,
  not legal advice): Claude prohibited; Grok (xAI Acceptable Use Policy) prohibited; Perplexity (Terms of Service
  §5.2) prohibited; Gemini prohibited for the chat pages (Google's terms plus gemini.google.com's robots.txt
  disallowing `/app/` and `/chat/`, archived 2026-11-07); ChatGPT unclear, leaning prohibited. openai.com and x.ai
  refuse automated fetches, so their text was read on Internet Archive copies (2026-11-14 to 11-16).
- **The redesign (2026-11-17):** no WebDriver, `safaridriver`, remote debugging or AppleScript `do JavaScript` on an
  AI site; normal browsers opened the way a bookmark would; nothing hidden; Claude included with a stop rule, and the
  owner asking Anthropic for permission separately.

### Results & verification
Experiment 1 under the redesign: 40 of 40 counted cells accepted and signed in, with no challenge, warning or
unusual-activity notice on any site: 10 Claude loads in the VMs (2026-11-18 20:49Z to 2026-11-19 02:08Z, the counted
runs and Stage C's stopped first run), plus 2 earlier in Navi Test (Safari reported no challenge; Chrome's had no
checker, so no signal was read there): 12 in the experiment.

---

## RESOLVED (THE OWNER'S STEP) — the owner's home folder was readable by the test user Navi Test; the owner's `chmod 700 ~` closed it (found 2026-11-17; confirmed by the owner 2026-11-19)

**Phase:** DEC-065, Stage 0 item 6 (the macOS test user) | **Severity:** Medium — the test user's browsers visit AI
sites; a compromised browser in Navi Test could have read the owner's files | **Status:** resolved by the owner's
`chmod 700 ~` (the owner's report, 2026-11-19); the agent measured the home folder's mode (700, changed 2026-11-18
20:55 CST); the boundary job `stage0/mac/00-boundary.sh` was not re-run as navi (Navi Test is signed out)

### Symptom [this Mac, macOS 26.6.2; the agent's boundary proof, run as navi through the job runner, 2026-11-17 02:54Z; permission bits only, no file read]
- **Writing held.** navi could write only its own home, `/Users/Shared/navi-lab/jobs/out` and the system's shared
  temporary places, and could delete but not create jobs in `jobs/inbox`. Nothing the owner's account runs (the
  orchestrator, Node, the app copy, anything with Keychain access to the Discord webhook or the VM passwords) was
  writable by navi: the owner's rule (2026-11-16) that nothing their account runs may live in a folder the test user
  can write, and that the test user's outputs are data, never executed.
- **Reading did not.** The owner's home folder, Desktop and Documents were `drwxr-xr-x`, readable by every local user.
  Open to navi: a container tool's settings file that can hold registry passwords (`~/.docker/config.json`,
  `-rw-r--r--`), the `~/.claude` and `~/.gemini` folders, and the Desktop with both repos (the private lab included).
  Files already private to the owner (`-rw-------`) stayed closed.

### Contradiction kept
DEC-065 (the agent's decisions, written 2026-11-16, before navi existed) says the code runs from a copy at
`/Users/Shared/navi-lab/app` "because navi cannot read the owner's Desktop". The boundary proof as navi (2026-11-17
02:54Z) read `~/Desktop` as `read=yes` by its permission bits. macOS's privacy protection of Desktop and Documents may
still have stopped actual reads by navi's processes: not measured. The copy stayed the design either way.

### Fixes
- The agent's (2026-11-16 22:38Z): the job helper had printed navi's output with plain `cat`. It now reads only
  regular files owned by navi, refuses symlinks, strips control characters, and accepts only a number as the exit
  code.
- The owner's step, recommended by the agent (2026-11-17 02:55Z, and listed as open in four later messages): `chmod
  700 ~` in the owner's own account. No other user may enter the home folder; the owner's own access, apps and Time
  Machine are unaffected; it closes `~/Public`'s drop box for other local users; `chmod 755 ~` reverses it.

### Results & verification
The owner, at the end of the session (2026-11-19 UTC): "i ran the chmod 700 and the navi test cant reach the home
folders." The agent's re-run of the boundary proof (planned for "afterwards") was not done in this session. Navi Test
is signed out and frozen, and the owner expects not to use it with the VM design.

---

## RESOLVED — the Windows VM "stopped by itself" (2026-11-16 ~22:40Z) was a start that never booted; the agent's wait loop had printed success unconditionally (found 2026-11-16)

**Phase:** DEC-065, Stage 0 item 5a | **Severity:** Medium — a false "booted" would have run cells against a VM that
was not there; the agent's first report to the owner was wrong | **Status:** the helpers fixed (fail loudly; a
boot-time check); the host-side cause undetermined

### Symptom [this Mac, UTM 5.0.8, Navi Windows (QEMU, Windows 11 Pro ARM64 build 26300), 2026-11-16 22:39-22:46Z]
- The agent started the VM to set its time zone; its file copy failed with "Connection closed", and it reported the VM
  to the owner as having "stopped by itself". Its wait loop had printed "SSH up after 220 s" for that start.
- Its next message (22:45:53Z) guessed: "the 220-second boot before was probably update work" (unverified).
- The owner asked for the cause (23:15Z): the System event log's 1074, 6008, 41 and Windows Update entries; "If it's
  update-related, make sure updates can't restart or shut it down during a run."

### Diagnosis [the System log read in RecordId order, 2026-11-16 23:17-23:19Z]
- The log's timestamps were off: UTM gives the guest the Mac's local time, and the wrong zone ("Easter Island Standard
  Time") shifted Windows' UTC by an hour. So the log was read by record number and anchored on each boot's firmware
  time.
- Record 1197, the agent's clean shutdown at 21:42:14Z, is followed directly by the boot at 22:45:41Z (record 1198),
  which reports a clean previous shutdown and a successful previous boot. No 1074, 6008, 41 or Windows Update event:
  Windows never started on that attempt. Not update-related; no update settings changed.
- "SSH up after 220 s" came from a wait loop that printed unconditionally after timing out; each probe had failed at
  once with "Host is down".
- The host side: the QEMU process launched at 22:39:46Z (the launcher re-executed itself, pid 791), UTM's helper
  logged "Operation not permitted" opening files, a macOS privacy (TCC) request was attributed to UTM, and the process
  was gone by 22:44Z, with no crash report and no UTM error. The host-side cause was not determined.

### Fix (`machine/mac/vm-lib.sh`, private repo)
Every wait fails loudly on timeout. A VM counts as booted only when the guest reports a boot time later than the start
command (Windows `LastBootUpTime`, Linux `/proc/stat` `btime`, macOS `kern.boottime`; a first version read the
microseconds field on macOS, since fixed to the seconds). A separate wait for the signed-in desktop. A VM that does
not boot is reported and its cells skipped, with no retries.

### Results & verification
- With the new helpers (2026-11-16): Windows booted at +25 to +26 s twice (desktop ready at boot), shutdown 7-9 s;
  Linux at +6 to +7 s, desktop about 12 s later, shutdown 4-5 s; each VM window closed afterwards. Later Windows
  starts: +18 to +26 s, five times. In Experiment 1 every VM booted on its first start (Navi Windows signed-in desktop
  at +31 s on 2026-11-17; booted at +34 s on 2026-11-19).
- The owner's question was answered on 2026-11-16 (23:25Z) and again on 2026-11-17 (20:42Z), when the redesign
  repeated it.
- **Still open: Windows Update can restart the VM during a session.** Read on 2026-11-16 ~23:17Z
  (`stage0/windows-vm/stop-investigation.ps1`): no Windows Update policy is set (`NoAutoUpdate`, `AUOptions`,
  `NoAutoRebootWithLoggedOnUsers` all absent), no reboot was pending, and updates had installed that day (a 2026-11
  cumulative security update KB5132061, a .NET Framework update KB5127694, Defender platform updates). The owner's
  instruction ("If it's update-related, make sure updates can't restart or shut it down during a run") was
  conditional, and the stop was not update-related, so nothing was set.

---

## RESOLVED — Stage 0 and preparation problems in the VMs and the test user: UTM, Windows, Ubuntu, Apple's VM keyboard, browser installs, and the agent's own shell traps (2026-11-16 to 2026-11-18)

**Phase:** DEC-065, Stage 0 (2026-11-16/17) and Experiment 1's preparation (2026-11-17/18) | **Severity:** Low to
Medium each; none reached a site | **Status:** each resolved as below. The fix is the agent's decision unless marked
as the owner's

**UTM 5.0.8, on this Mac.**
- **Polling `utmctl` brought UTM forward on every call.** The owner (2026-11-16 21:35Z): "the UTM keeps firing up and
  shutting down constantly", during the agent's 2-second poll; the owner also thought nothing in the Windows VM was
  working because nobody had signed in there. The agent's fix: `utmctl` is called only to start a VM; VM state comes
  from SSH, the network and the host process list (a bootstrap-only helper that needs the guest agent polls every 10
  s). The owner (22:38Z): "Good fixes on the utmctl polling, the in-guest shutdown and the window cleanup. Keep it
  that way."
- **`utmctl start --hide` fails** with OSStatus -10004 (the hide request; the VM still starts, ~8 s to `started`, and
  its window opens). So a start always opens the window, and cleanup closes it through its close button after the
  guest has shut down.
- **`utmctl file pull` exits 0 even for a missing file:** check the pulled content, not the exit code.
- Useful: `utmctl exec` runs as `NT AUTHORITY\SYSTEM` at Windows' login screen, so setup needs no sign-in; the guest
  agent itself runs as x64 under emulation on the ARM64 OS.

**Navi Windows (Windows 11 Pro ARM64).**
- **OpenSSH Server was unreachable** after its install through the guest agent: the VM's network is in Windows' Public
  profile, and the rule `OpenSSH-Server-In-TCP` allowed only Private. Fixed: all profiles, UTM's subnet only,
  key-only.
- **The time zone read "Easter Island Standard Time".** The owner meant Central: "Easter Island sits next to Central
  in Windows' list and is on summer time now" (the owner, 2026-11-16). Set to `Central Standard Time`, "(UTC-06:00)
  Central Time (US & Canada)", with "Set time zone automatically" off (`tzautoupdate` Start=4); the VM's clock matched
  the Mac's to the second. Ubuntu was already `America/Chicago`.
- **PowerShell's `-Command -` reads standard input line by line**, so a multi-line script piped into it produced no
  output at all (2026-11-16 22:47Z; the same trap again on 2026-11-18 21:29Z). Copy the script in and run it with
  `-File`.
- **Windows' "Get Started" window** (`WebExperienceHostApp`) opened at the first sign-in and would take focus from the
  browsers during a run: closed, and its first-run prompts turned off for navi.
- **Automatic sign-in** stores the password as the LSA secret Winlogon reads, piped from the Mac's Keychain
  (`navi-vm-windows`), never in plain text (the approach the owner approved, 2026-11-16). Proven from a cold start:
  off at 22:46:39Z, started at 22:46:44Z, `sshd` at +16 s, navi on the console with `explorer.exe` and no
  `LogonUI.exe` at +23 s.
- **A `taskkill` over SSH cannot reach the windows of navi's interactive session:** a task pair (NaviOpen / NaviClose)
  runs inside it (the `killall` entry above).
- **First starts:** Windows Chrome stayed on its first-run screen and needed the forced last resort until its first
  start was done by hand; Firefox's first start shows a terms-of-use screen, the owner's to accept (2026-11-17).

**Navi Linux (Ubuntu 26.04.1, Apple Virtualization).**
- **Apple's VM view ignores every synthetic modifier key.** UTM's `input keystroke` is QEMU-only; the Apple VM view
  takes real key codes but ignores the Shift flag, a separate Shift key-down, a flags-changed event and HID-state
  events alike: the test string `Ab1!@zZ.-_9(` arrived as `ab112zz.--99` (2026-11-16 ~22:51Z). Before finding this,
  the agent sent the VM's password twice through synthetic keystrokes, guarded only by focus checks: first as
  keystroke text events (ignored by the VM view, then a Return), then as key codes, which reached the field and were
  submitted; the sign-in failed. The owner's rule (2026-11-16): never type a secret through synthetic keystrokes into a window on the
  owner's desktop, even with focus checks; a password typed by hand is the owner's step. The helper can no longer read
  the Keychain.
- **So the one-time SSH bootstrap was the owner's:** sign in, open Terminal, one `curl … | bash` line served from the
  Mac on UTM's host address only. A normal macOS user cannot serve on port 80 there (`EACCES`), so the line carries a
  port. `sudo` (sudo-rs 0.2.13) asked no password, which confused the owner; it had worked. The agent's reading, not
  checked: it still remembered a password the owner had typed in that terminal shortly before. SSH: key-only, `AllowUsers navi@192.168.64.1`.
- **GNOME refuses a shutdown or reboot from a terminal while the desktop session is signed in** (its session
  inhibitor; measured by the owner during the VM's setup): a sudoers rule lets navi run exactly `systemctl poweroff
  -i` and `reboot -i` without a password; the VM is off 4 s after the command.
- **GNOME's login keyring stays locked after the automatic sign-in** (`gkr-pam: couldn't unlock the login keyring`),
  so the runner's Chromium runs with `--password-store=basic`. Before the owner's sign-ins (2026-11-18) the agent
  added the same switch to Chromium's menu entries: started from the menu without it, Chromium would have asked to
  unlock the keyring and stored the sign-ins where the runner's Chromium could not read them. Verified 2026-11-19
  01:33Z: every sign-in cookie carried the basic store's `v10` prefix, not the keyring's `v11` (prefixes counted,
  never values).
- **Ubuntu's Firefox snap was stuck at 154** (tracking `latest/stable/ubuntu-26.04`, last refreshed 2026-08-26) until
  refreshed by hand to 160.0. The runner should refresh the browsers at a session's start and record their versions (a
  later stage).

**Navi Mac (macOS 26.6.2, Apple Virtualization).**
- **Chrome and Firefox copied in over SSH were not found by `open -a`** until registered with `lsregister` (2026-11-18
  ~02:41Z); opened by full path since. The same for Userscripts.app (the Userscripts entry above).
- **The agent's `lipo` call raised the developer-tools install prompt** in the VM; the owner chose to install the
  Command Line Tools themselves (disclosed in DEC-065). The owner also saw the measuring browsers "pop up and quit
  very soon" (2026-11-18 02:45Z) and asked for a re-measure because Chrome and Firefox were not fully set up yet. The
  open-count-quit was intended, but the first round was indeed not trustworthy (first starts; Chrome's cold start
  needed about 20 s) and was run again.
- navi may run exactly `shutdown -h now` and `-r now` without a password; clipboard sharing off (the original settings
  backed up), as in the other VMs.

**Navi Test and the Stage 0 browsers (this Mac).**
- **Userscripts' default save folder sits in its app container**, which macOS protects from other programs ("Operation
  not permitted" for the runner); the agent chose `~/NaviLab/userscripts` (its job created the folder) and the owner
  set it in Userscripts' folder picker. macOS also protects the test user's
  Desktop from the runner, so launchers lived in `~/NaviLab/launchers` (the source of the Stage A mix-up).
- **Tampermonkey installs:** Firefox with no click (geckodriver's add-on install of Mozilla's signed XPI into the test
  profile; a userscript install through Tampermonkey's page also needed geckodriver's `--allow-system-access`). Chrome
  needs the Web Store's own confirmation box (the owner's two clicks per profile) and "Allow User Scripts"; the
  no-click routes were a Chrome policy (on this Mac it would also land in the owner's personal Chrome) or macOS
  Accessibility rights for the runner, and neither was taken. Opening a userscript URL in Chrome redirects to
  tampermonkey.net's installer, which waits for a person. In the VMs, Tampermonkey installs by browser policy (the
  owner allowed it).
- **The runtime:** a standalone Node v24.22.2 (`/Users/Shared/navi-lab/node`, SHA-256 checked), because the Mac's
  Homebrew Node 25 is outside `selenium-webdriver` 4.52.0's engines range.
- **The Claude extension (claude-in-chrome) found no browser** (2026-11-16 21:27Z) after a Chrome launch, a wait and a
  `Default`-profile window (the extension is installed only in Chrome's `Default` profile, not in Profile 1 or 2);
  the owner had opened an Incognito window to keep the testing apart from their own accounts. The cause was not found;
  it matters for the redesign's decision 9 (live investigation in the owner's Chrome through that connection). Resolved by the owner's choice: Phase 1's live read of the navigator's markers happens later, in the test
  profiles, not in the owner's Chrome.
- **Clipboard sharing was on in both VM configs** although the spec says sharing is off: turned off, the originals
  backed up (the owner: "fine that you turned it off; it matches what I intended").

**The agent's own shell traps (this Mac, bash 3.2.57).**
- **macOS has no `timeout` command:** a command wrapped in it exited 127 at once (2026-11-16 22:45:59Z), the trap
  agent_docs/conventions.md already warns about. SSH's keep-alive options end a dead connection instead.
- **A command using bash arrays was refused** (2026-11-17 20:50Z): rewritten without them.
- **The receiver did not start** the first time: its log was redirected into a `local/` folder that did not exist yet,
  so the shell refused before Node ran (2026-11-17 20:45Z).
- In Navi Mac's zsh, `log` is a built-in (the lock entry above).

---

## FIXED IN v12.19 (MERGED, PR #94 as b0fee35) ON MOCKS — Gemini: a history read that timed out was sent again every ~45 s, with no limit (found 2026-11-06)

**Phase:** v12.19, stage 2, the adapter step (DEC-063) | **Severity:** High had it shipped — an unbounded loop of
whole-chat reads against the user's own account; the host page was unaffected | **Status:** fixed in `0662d27`,
PR #94, merged 2026-11-08 as `b0fee35`; gated on the mock only

### Symptom
[Playwright page realm, headless chromium, the userscript inlined, no real manager, this Mac; the mock answering every
read in 47 s]
- The adapter step's verifier found it on `3b68873`: with a server slower than the 45 s timeout, the adapter read the
  whole chat again and again. Gate I22, written for it, saw reads at 0, 45, 90, 135 and 180 s on `3b68873`. The
  verifier's own run: 5 reads in 200 s, 4 of them delivered in full, and no PERMANENT line.
- Nothing in the code bounded the loop (the verifier's reading at `3b68873`).

### Diagnosis / root cause [code at `3b68873`]
Three rules, each reasonable alone, made the loop together:
- **A timeout was transient.** The ladder's permanent reasons are a malformed body and HTTP 401/403/429
  (`ciIsPermanentReason`), so a timeout cost no strike and no backoff. That classification dates from the Claude
  index (v12.0's review, 2026-07-27; `ciIsPermanentReason` since the v12.9 ladder) and was not revisited for a read
  of 13.5M characters (Phase 1, `96b519c1`). For a read that size, a timeout is more likely the read's size on that
  link than a passing fault, so it repeats [inferred].
- **The cooldown ran from the load's start.** `ixScan`'s 15 s cooldown is measured from when the load began. By the
  time the 45 s timeout (`CI_FETCH_TIMEOUT_MS`) fired, the cooldown had long passed, and the next read went out at
  once.
- **The calls cap counted only answered calls.** `GM_IX_CALLS_MAX` (100 per visit) counted `ok` and `http` outcomes,
  so timed-out reads never spent it.
- And each lap cost the whole transfer: a timed-out read still downloads in full, because `ciFetchGet` drops a body
  only when its headers arrive after the timer (it has no `AbortSignal`).

### Solutions considered
- **One transient timeout, then permanent.** Rejected by the implementer: on the 47 s mock it made 3 reads in 3
  minutes, past I22's bound of 2.
- **Permanent from the first timeout** (chosen): the loop ends at the first strike's backoff, and the strike cap
  bounds a visit.

### Fix (`0662d27`)
- `st.calls++` runs before every `ciApiGet`: every request asked of the transport counts toward `GM_IX_CALLS_MAX`.
- A Gemini timeout is permanent from the first: a strike plus `ixDegrade`'s backoff (60 s, then ×4), at most
  `GM_IX_STRIKES_MAX` (5) timed-out reads per chat visit. The banner names it ("([fetch] timeout)").
- Gate I22 [new]: the 47 s server, at most 2 reads in 3 minutes, the PERMANENT "next retry in 60s" line, the banner.
  Since `b6f1aa2` it also counts the strikes.

### Results & verification [same context]
- I22 on `0662d27`: reads at 0 and 106 s, backoff 60 s then 240 s: PASS. On `3b68873`: FAIL. On v12.18 under
  `--proof`: no read sent, FAIL as a `[new]` gate must ("proof: 3 as wanted, 0 not").
- The verifier's second round was clean, with three minors that shaped later steps:
  - Every timeout was now permanent, including `ciFetchGet`'s own open/stall-cap refusal (`CI_FETCH_OPEN_MAX` 6), so
    opening a seventh chat inside that window cost a strike, a 60 s backoff and the banner. `cf91e23` made the cap
    refusal transient and strike-free.
  - The commit's link-speed estimate (~1 MB/s) ignored compression. A 100-turn read is about 11 MB on the wire (about
    three times `96b519c1`'s 13.5M characters, at Phase 1's 3.7:1), so it crosses 45 s only below about 0.25 MB/s.
    `cf91e23` put that in the code comment, still labelled an estimate.
  - No gate covered the page cap, the 5-strike stop or the calls cap. Review round 1 found defects behind two of
    them, the page cap and the calls cap (the next entry).
- Live: no read has timed out in the agent's checks. The one slow reading (29.4 s on a hotspot) has its own entry
  below.

---

## FIXED IN v12.19 (MERGED, PR #94 as b0fee35) ON MOCKS — Gemini: the index's failure paths re-read the chat at every backoff, ran out of requests in normal use, and kept a stale list "ready" (found 2026-11-07)

**Phase:** v12.19, review round 1 (fix-plan items A1, A2, A3 and A8; DEC-063) | **Severity:** High for A1 (repeated
whole-chat reads), Medium for A2 and A3 (a stale list kept "ready") | **Status:** fixed in `b9d413d`, its verifier's
findings in `f0cce04`, PR #94, merged 2026-11-08 as `b0fee35`; gated on the mock only

### Symptom
Found on the frozen build `546ab49` by the 47-agent adversarial review (each finding upheld by 3 of 3 skeptics), each
shown in a scratch run [Playwright page realm, headless chromium, the userscript inlined, this Mac]:
- **A1, the page cap re-read the same pages at every backoff** (findings transport-1 and spec-2). The 10-page cap
  (`GM_IX_MAX_PAGES`, 1,000 turns) ended `{permanent: true, noStrike: true}`, so every backoff (60 s, ×4, up to
  1,800 s) read the same 10 pages again, until the calls cap: 10 loads over about 3.4 h. At the review's estimate of
  about 11 MB per 100-turn page on the wire, that is about 110 MB per load and about 1.1 GB per chat visit. A scratch
  I3c held 85 s logged `calls full=2 next=18 … hits=20 lines=20 permanent=["next retry in 60s","next retry in
  240s"]`. I3c itself had waited only 15 s, inside the first backoff. A server that clamps the page size below 100
  (unmeasured above 32 turns) would trip the cap early.
- **A2, normal use reached the 100-request backstop** (transport-2). `GM_IX_CALLS_MAX` counted the whole visit and
  reset only on a chat change or a reload. Each sent message costs 1–2 refreshes, so after about 50–99 messages every
  refresh ended permanent with no strike. The status stayed `ready` with `refreshFailed`, the self-check stayed `ok`,
  and new questions were never listed; the reload advice went to the console only. Scratch, cap scaled to 3, four
  messages 22 s apart: the count stayed 34, the banner read "refresh failed — showing the last good snapshot", check
  `ok`, calls 3.
- **A3, a permanent refresh failure kept a stale list `ready`** (spec-1). A refresh ending in `[7]` or `[3]`, a bad
  shape, two 400s or "stopped" after 5 strikes took `ixDegrade`'s keep path. The spec asks for a visible degrade. The
  button and the DOM list were never offered, and new questions bookmarked "Q#?". Scratch, ready, `rpc.mode='null7'`,
  one message, 30 s: count 32 (the sent question missing), 11 loaded.

### Diagnosis / root cause [code at `546ab49`]
- **A1.** The cap's ending was permanent (so it backed off) but strike-free (so it never counted toward the 5-strike
  stop), and nothing remembered that the cap had been reached. After each backoff a fresh load read the same 10 pages
  and hit the same cap.
- **A2.** The backstop (`GM_IX_CALLS_MAX`, from the adapter step; counting every request since `0662d27`) was a
  lifetime count for the visit, so a long visit spent it in normal use. Its ending was permanent, strike-free and
  kept the snapshot, so the list went stale behind a "refresh failed" banner, with the reload advice in the console
  only.
- **A3.** The keep path is the one ChatGPT and Perplexity use for a failed refresh (they keep the last good snapshot).
  Gemini's permanent refresh failures took it too.
- **Why the gates missed all three:** I3c ended inside the first backoff, no gate sent enough messages to spend 100
  requests, and no gate failed a refresh permanently. The adapter verifier's round 2 had already noted the missing
  cap and backstop gates (the entry above).

### Solutions considered
No alternatives were weighed per finding. The fix plan (the lead agent's decisions, 2026-11-07; a session file,
summarized in `reviews/review-2026-11-07-v12.19.md`) set one rule for each, from the mechanism the review measured.
Two of its choices shape what remains; A8's cost is logged as a residual (ROADMAP 13):
- A3 drops the index only on a PERMANENT refresh failure; a transient one keeps the snapshot. ChatGPT and Perplexity
  stay byte-identical.
- A8 makes every sent failure a strike. So five failed loads (about 65 s offline, one per ~16 s; I26 in the mock) stop
  the index for the visit, even once the network is back. The DOM list, the note and "Load full history" stay.

### Fix (`b9d413d`; its verifier's findings in `f0cce04`)
- **A1:** the page cap is final for the chat visit (`st.capped`). Later full loads end at once, with nothing sent.
- **A2:** `GM_IX_CALLS_MAX` counts requests since the visit's last load that succeeded.
- **A3:** a PERMANENT refresh failure sets `err.drop`, and `ixLoad`'s finish drops the index: the banner, v12.18's DOM
  list, the note and the button. ChatGPT and Perplexity never set it.
- **A8:** every failed load is a strike, except a superseded one and endings that sent nothing of the chat's own (the
  cap refusal, the calls backstop, the page cap, "stopped"). Refreshes check the strikes. A superseded 400 neither
  re-reads nor clears the token.
- Gates: I3c extended past the first backoff; I24 (`null7` on a refresh); I25 (a 990-turn chat, 100 good requests,
  then 12 sends); I26 (the abort mode).

### Results & verification [same context, 2026-11-07]
- All four gates FAIL on `a85ab2f` and each on a mutant without its own fix, and PASS on `b9d413d`. Full run 70/70;
  `--proof` against v12.18: 70 as wanted, 0 INVALID (the commit's record).
- Before the fix, at `a85ab2f`, a network error was re-read about every 16 s until the 100 backstop (about 27 min, by
  arithmetic); I26 in the abort mode counted 9 reads in 130 s. After it: 5 reads, then the index stops for the visit.
- The step's verifier was **not** clean: 1 major (I26's leak scan checked the wrong text) and 6 minors (comments, the
  moved strike check, the docs' counts). `f0cce04` fixed them with no verifier re-run: the owner had dropped
  per-step verifiers (15:46Z), and the agent stopped the workflow before its verifier could run again (see the
  attribution entry below). The milestone on `3841805` covered them: check-gemini-index 79/79 on three engines.
- Not live: no failure of these kinds was provoked in a real browser.

---

## FIXED IN v12.19 (MERGED, PR #94 as b0fee35) ON MOCKS — Gemini: a sent question its first refresh missed was never listed, and an answer caught mid-write stayed short while Export said "complete" (found 2026-11-07)

**Phase:** v12.19, review round 1 (A4, A5); GitHub Codex raised both too | **Severity:** Medium — a silently
incomplete list or export | **Status:** fixed in `57cba35`, PR #94, merged 2026-11-08 as `b0fee35`; gated on the
mock only. The fix's cost depends on live Gemini's timing (NOTE N1, open).

### Symptom
[Playwright page realm, headless chromium, the userscript inlined, this Mac; found on `546ab49` by the adversarial
review]
- **A4** (selfcheck-refresh-1): a sent question missing from its first newest-page read was never listed for the rest
  of the visit. Scratch: 32 listed; 45 s after a send, still 32, 1 read, check `ok`, no banner; the same after a
  second send.
- **A5** (selfcheck-refresh-2): an answer caught mid-write, which finished before the read landed, was held short for
  the visit, and Export printed "complete conversation history (API)". Scratch, 2 of 2: one `newest/10` read at
  0.51 s, the answer's fifth part missing (1,240 characters shown), and the "complete" source line 40 s after the
  send.
- GitHub Codex posted both on `434a886` after the PR opened (comments 4502861270 and 4502861273, P2). They were
  already in the fix plan.

### Diagnosis / root cause [code at `546ab49`]
- **A4.** A refresh is triggered once per signature (`actedSig`), and nothing cleared the signature after a refresh
  that missed the turn. The self-check accepted a page turn newer than the index (the `172cc57` rule: a just-sent turn
  is newer than the index until its refresh lands). With nothing to retry and nothing to fail, the missed turn stayed
  missing, and the check read `ok`.
- **A5.** A refresh's build started the latest-answer watch as "unmoved", even when the answer on the page differed in
  length from the one held. So an answer the read caught mid-write was never read again, and Export still printed
  "complete conversation history (API)".
- **Why the gates missed them:** no mock knob left a sent turn out of the newest page or caught an answer mid-write.
  The fix added `rpc.firstNewest` (`'drop'`, `'half'`).

### Solutions considered
- **A4's rule** (the fix plan, the lead agent's): an unknown newer turn is fine only for the 30 s grace, then a
  mismatch. Its cost is NOTE N1: if live Gemini shows a sent turn's id before the newest page lists it and the answer
  streams past ~30 s, the self-check strikes mid-stream (ROADMAP 13; unmeasured live).
- **The grace's timer.** The plan said to keep the grace on the shared rescan timer (`_ciScheduleRescan`). The build
  gave it its own, because through the shared one the 30 s rescan held back the answer's settle and cooldown rescans
  (I11g's second read went out at 31 s). That deviates from the plan's wording; the code comment gives the reason
  (NOTE N3 of the milestone's Tiers 1–2, in `reviews/review-2026-11-07-v12.19.md`).

### Fix (`57cba35`)
- **A4:** a page turn newer than the index is `pending` for the 30 s grace, then a mismatch: a strike, and the chat is
  read whole after the cooldown. The grace scans on its own timer.
- **A5:** a refresh's build starts the latest-answer watch as moved when the answer shown and the answer held differ
  in length (whitespace removed), once per signature, so the answer is read again when it settles. A full load's
  build starts unmoved.
- Gates I11f (the mock's `rpc.firstNewest: 'drop'`) and I11g (`'half'`).

### Results & verification [same context, 2026-11-07]
- I11f: the sent question listed at 47.6 s (`pending` through the grace, one "self-check FAILED (turn … newer than the
  index for 30 s) … strike 1 of 5" line and the banner, then a whole read: 33 listed, `ok`). On `434a886`: never
  listed.
- I11g: the second read at 16 s, the export partial and then complete. On `434a886`: one read only.
- The step's four new gates (I11f, I11g, I12k, F9) passed on Firefox and WebKit, 5 of 5 each with E; `--proof` against
  v12.18: 4 `[new]` FAIL, E PASS.
- Open: NOTE N1, and NOTE N2 (A5's length comparison costs one more newest-page read per signature if live rendering
  always differs in length from the markdown). Both are logged in ROADMAP 13 and unmeasured live.

---

## FIXED IN v12.19 (MERGED, PR #94 as b0fee35) ON MOCKS — Gemini paging in a background tab: three stages that could finish while hidden, found one at a time (found 2026-11-07)

**Phase:** v12.19, stage 3 (jumps), review round 1 (A7) and GitHub Codex's babysit (comment 4503051633) |
**Severity:** Medium — a jump toasted and landed nothing, or "Load full history" stopped early with a partial list |
**Status:** fixed in `2a75498`, `57cba35` and `c98b2d5`, PR #94, merged 2026-11-08 as `b0fee35`; gated on the mock
only. Whether live Gemini loads a page in a hidden tab is unmeasured.

### Symptom
[Playwright page realm, headless chromium, the userscript inlined, this Mac; `document.visibilityState` and `hidden`
overridden in the page realm]
1. **A jump whose pager ended in a hidden tab toasted there and landed nothing** (the jumps step's verifier, a MAJOR,
   on `3412bff`). The pager could end `found` while hidden. The landing then hit `orbLandIn`'s hidden-tab check: the
   mark was cleared, "That message is not currently rendered…" toasted in the hidden tab, and nothing landed once
   the tab was visible. Gate I12i on `3412bff`: the toast while hidden, Q1 at top −1,026 px, resolved null.
2. **"Load full history" in a hidden tab ended `start` early** (A7, the adversarial review's button-1, on
   `546ab49`). The start tracker's 8 s timer ran out while hidden, so the load ended `start` with 30 of 32 loaded,
   and Navigate silently listed a partial chat with no note and no button. Scratch: C32, the read refused, the view
   at turn 28, hidden 1.5 s after the first page. GitHub Codex posted it too (4502861278).
3. **The pager's own clock counted the hidden gap** (GitHub Codex 4503051633, P2, on `57cba35`, user.js:8367). The
   wait reset its start on each hidden poll, so the first visible poll after a background tab's throttled or
   suspended timers counted the whole silent gap as visible waiting and ended the run at once. A jump's pager ended
   `no-page`; "Load full history" ended `timeout` and restored the view. Gate F12 on `3841805`: it ended `timeout`
   106 ms after the tab was visible again, with the view restored.

### Diagnosis / root cause
A hidden tab was handled one stage at a time, each where its finding pointed:
- `3412bff` paused the pager's clock only. The pager's other ends (the page that brings the target in, and the
  350 ms settle after it) could still finish while hidden, and the landing that follows refuses a hidden tab by
  design (`orbLandIn`'s checks).
- The button's start decision used DEC-057's tracker, whose 8 s "no new page" timer fired while the tab was hidden.
- `gmPageUntil`'s wait set its start (`w0`) again on each hidden poll. Background timers are throttled or suspended,
  so the gap between the last hidden poll and the first visible one counted as visible time.
- Each fix covered the stage its finding named, and the next finding was the same class one stage over. The jumps
  step had noted that headless probes could not easily cover a hidden tab; `Object.defineProperty` on
  `visibilityState` in the page realm covers it (I12i, then F9 and F12).

### Solutions considered
- **Stage by stage** (what happened): each finding fixed where it was found, each with its own gate. Each fix held,
  but that is why one class took three findings, across stage 3, review round 1 and GitHub Codex.
- **One rule for every stage that can finish while hidden.** Not adopted as a code change; proposed for the
  conventions as a lesson, and written there on the owner's choice (2026-11-07, `221c02c`; agent_docs/conventions.md,
  Lessons Learned).

### Fix
- **`2a75498`:** `gmIxJump`'s end polls every `GM_PAGE_POLL_MS` while hidden. A user scroll, a newer jump or another
  chat ends it at once, silently. The landing, the `land === false` hand-over and every failure the callers toast
  wait until the tab is visible. Gate I12i.
- **`57cba35` (A7):** the pager decides no start while hidden, and a tracker wait that ran hidden, whole or in part,
  starts over. Gate F9.
- **`c98b2d5` (comment 4503051633):** the wait sums only visible-to-visible poll intervals (`spent`, with `last = −1`
  after a hidden poll); the page test still runs first; `w0` stays for the log line only. Gate F12: the tab hidden,
  then visible with the page's `Date.now` 20 s ahead, the history stalled.

### Results & verification [same context]
- I12i: FAIL on `3412bff`, PASS 5 of 5 on `2a75498`, FAIL on v12.18 under `--proof`. The failing run count is
  recorded three ways: the commit says 2 of 2 (one failing log is traceable), the probe's comment 1 of 1, and the
  userscript's comment 3 of 3, which was the verifier's scratch check X4, not I12i.
- F9: on `57cba35` the load ends `start` at 32 after 20 s hidden. On `434a886` it ended `start` at 30 while hidden.
- F12: FAIL on `3841805`, PASS on `c98b2d5`; `--proof --only F12,I12m,E` against v12.18: "3 as wanted, 0 not".
- Residual, v12.18's behaviour: hiding the tab during `gmLandFarEl`'s own instant writes still hits `orbLandIn`'s
  hidden-tab toast.
- Unmeasured live: whether Gemini loads a history page in a hidden tab at all.

---

## FIXED IN v12.19 (MERGED, PR #94 as b0fee35) ON MOCKS — Gemini jumps: a near landing after paging was unchecked, an image-only prompt's answer could not be reached, and the start was the first question's turn (found 2026-11-07)

**Phase:** v12.19, review round 1 (A6) and GitHub Codex's babysit (comment 4503114443, and an edge found while fixing
it) | **Severity:** Low to Medium — a jump that ended out of view, or a toast in place of a jump | **Status:** fixed in
`57cba35`, `c98b2d5` and `597ebfe`, PR #94, merged 2026-11-08 as `b0fee35`; gated on the mock only. An image-only
prompt's real DOM is unmeasured.

### Symptom
[Playwright page realm, headless chromium, the userscript inlined, this Mac]
- **A6, the near glide after paging was unchecked** (the adversarial review's jumps-01, on `546ab49`). A jump whose
  target is the last turn of the page that brought it in (Q22 after one page, Q12 after two) ended with v12.18's
  near glide, which nothing checked. No gate covered it: every gate, and acceptance step 34, jumps to Q1 or to an
  answer. A mutant that replaced the near branch with a toast passed `--only I12,I12b,I12f,I12h,I4b` (11 checks,
  174 s). Gate I12k, built for it, showed `434a886`'s glide leaving Q22 4,514 px below the view, 3 of 3 runs.
- **An image-only prompt's answer could not be reached** (GitHub Codex 4503114443, P2, on `fa67846`,
  user.js:3553). An answer whose turn has no textual question has no question record (q −1) and no Navigate row.
  `_bmIxJump` toasted "That message is not currently rendered…" from Search, Summary and answer bookmarks, without
  paging. Gate I12m on `3841805`: the toast, nothing paged.
- **The jump's start was the first question's turn** (found by the agent while fixing the comment above; code
  reading, no gate of its own). `gmIxJump` decided "the start is loaded" from the first question's turn. With an
  image-only turn 1 and 10-turn pages, paging could take turn 2 for the start and end `not-found`.

### Diagnosis / root cause [code]
- **A6.** The gates never jumped to a near target after paging. And the mock's scroller differs from live there: it
  uses `overflow-anchor: none` where live Gemini uses `auto`, and DOM-REFERENCE records a glide failing live right
  after a page-in [Chrome + Tampermonkey, 2026-10-31].
- **The image-only answer.** `_bmIxJump` paged only toward a question (`if (!q || type === user-msg)` → the toast). An
  answer without one had no target to page to. The mock had no turn without a question, so no gate could reach the
  case.
- **The start.** `gmIxJump` took the start from the question list, which skips a turn with no question. Every turn
  has an answer record (`gmIxBuild`), and that is the complete list.

### Solutions considered
- **A6** (the fix plan, the lead agent's): land a paged-in near target through `orbLandIn`, checked as far targets
  are, with an optional `overflow-anchor: auto` knob for the mock. A target mounted before the jump keeps v12.18's
  glide (the agent's amendment M2, approved by the owner on 2026-11-07).
- **The image-only answer** (the fix brief, the agent's): page by the answer's own turn id, on Gemini only. ChatGPT
  and Perplexity were left unchanged (their adapters have no `pageUntil`, the Gemini pager's hook). Whether they have
  the same gap is unknown (ROADMAP 13).

### Fix
- **`57cba35` (A6):** a paged-in near target lands through `orbLandIn` (`gmLandInEl`); one mounted already keeps
  v12.18's path. Gate I12k (the mock's content-visibility model, with the two turns above long).
- **`c98b2d5` (comment 4503114443):** for a Gemini answer with no question, `_bmIxJump` pages in by that answer's own
  turn (`_bmIxTurnTarget`: a `gmTurnOnly` target that `gmIxJump` finds through `gmTurnById`), then lands the answer.
  No question is marked resolved. ChatGPT and Perplexity take the old path. Gate I12m, with the mock's new
  `noQuestion` knob. The knob is a model: the real DOM of an image-only prompt is unmeasured.
- **`597ebfe`:** the start is the chat's first turn, `_ix.answers[0].at`, falling back to `_ix.entries[0].id`.
  Gemini only.

### Results & verification [same context, 2026-11-07]
- I12k: in view on `57cba35`; Q22 4,514 px below on `434a886` (3 of 3).
- I12m: FAIL on `3841805`, PASS on `c98b2d5`; `--proof` against v12.18 with F12 and E: "3 as wanted, 0 not". On
  `c98b2d5`: `--only F,I12,I4b,I14,I21` 31/31 (432.4 s); `check-ix-jumps` K1–K8 9/9; `check-ix-bookmarks` 59/59.
- `597ebfe`: I12, I12b–I12m, I4b and E, 15/15 (228.8 s).
- GitHub Codex was clean twice on `597ebfe`. Neither `c98b2d5` nor `597ebfe` went through the local review pipeline.
- Live [Chrome + Tampermonkey 5.5.1, the owner's profile, visible tab, `96b519c1`; the agent's checks]: the jump to
  Q1 from the bottom landed on `3841805` and on `597ebfe` (`end=found pages=3`). Neither I12m's case nor a near target
  after paging was run live.

---

## OPEN — Gemini: the navigator's 32-turn read took 29.4 s on a mobile hotspot, while Gemini's own page took 2.1 s (found 2026-11-07)

**Phase:** v12.19, the A/B after GitHub Codex's babysit | **Severity:** Low as observed (the read finished and the list
was right); a risk on a slower link or a bigger chat, where it would pass the 45 s timeout | **Status:** open. One
reading; the cause is unmeasured. The timeout risk is logged (DEC-063, ROADMAP 13).

### Symptom
[Chrome + Tampermonkey 5.5.1, the owner's profile, visible tab, `96b519c1`, build `597ebfe`, 2026-11-07 about 19:57Z,
on a mobile hotspot; the agent's check, not acceptance]
After the A/B's Update back to 12.19, the index check was still unset 14 s after the load, and read `ok` about 26 s
after it. Resource Timing, read from the page realm:

| Request | Duration | Transfer | Status |
|---|---|---|---|
| The navigator's read (size 100, 32 turns) | 29,395 ms | 3,114,652 B | 200 |
| Gemini's own first page | 2,114 ms | 1,672,241 B | 200 |

The same chat's read in other contexts:

| Reading | Context | Network time |
|---|---|---|
| Phase 1, E2 (size 100, 32 turns, 13,506,389 characters) | Chrome page realm, Tampermonkey with 12.18, 2026-11-05 | 6,215 ms |
| `measure` line on `dde0b1a` | Chrome + Tampermonkey 5.5.1, visible tab, 2026-11-07, wifi | `netMs=6047` |
| `measure` line on `3841805` | the same, on the hotspot | `netMs=10059` |
| Resource Timing on `597ebfe` (above) | the same, on the hotspot | 29,395 ms |

### Diagnosis (incomplete)
- Over the same link in the same minute, Gemini's own page arrived at about 0.8 MB/s and the navigator's read at
  about 0.1 MB/s (arithmetic from the first table). So the link's speed alone likely does not explain the read
  [inferred; one reading of each].
- The agent put the 29.4 s down to the hotspot. That is an inference, not a measurement. Only the duration, the
  transfer size and the status were read, not Resource Timing's phases (connection, time to first byte, download),
  so whether the time went to Gemini building a 32-turn answer or to the transfer is unknown.
- On the same hotspot, the `3841805` read took 10.1 s (its `measure` line's `netMs`, not Resource Timing). One reading
  of 29.4 s says nothing yet about how often it happens.

### Why it matters
- A Gemini read that times out (`CI_FETCH_TIMEOUT_MS`, 45 s) is permanent from the first (`0662d27`, above): a strike,
  a 60 s backoff, the degraded banner and the button.
- The timeout comment estimates that a 100-turn read (about 11 MB on the wire) crosses 45 s below about 0.25 MB/s.
  This read ran at about 0.1 MB/s. On such a link a chat with much more rich content than `96b519c1` would likely
  pass 45 s [inferred]. Bounded: at most 5 strikes per chat visit, then the DOM list, the note and the button.

### Solutions considered (none built)
- Nothing was changed. The spec put shrinking the payload out of scope, and Phase 1 found no flag that shrinks it
  (five variants; the heavy slot stayed at 515,357 characters on a one-turn read).
- What would settle the cause: Resource Timing's phases for the navigator's read, on a slow link and on a normal one,
  repeated. Not taken.

---

## NOT A BUG (TEST HARNESS), RESOLVED — WebKit failed I3b on every run: the routed probe page decoded as windows-1252, a recorded lesson half-applied (found 2026-11-07)

**Phase:** v12.19, review round 1 (B1) | **Severity:** Low — a probe page's encoding; the userscript is not at fault |
**Status:** resolved in `f0cce04` (check-gemini-index) and `dde0b1a` (check-gemini-history, check-feature-gaps)

**Symptom** [Playwright, headless, page realm, the userscript inlined, this Mac; `546ab49`; the adversarial review's
gates-webkit-charset]: `check-gemini-index` on WebKit: "1 check(s) FAILED (webkit, 64 checks, 574.0 s)", only I3b, on
every run. The mock's Korean question 7 read as mojibake. Firefox passed 64/64 (576.9 s), and Chromium had passed it
throughout the build.

**Root cause chain.**
- The probe serves its generated page through `page.route`, with `contentType: 'text/html; charset=utf-8'`, but the
  page had no `<meta charset>`. Playwright's WebKit ignored the charset given to `route.fulfill` and decoded the page
  as windows-1252 (the review's reading; the failure and the fix agree with it). Chromium and Firefox honoured it.
- The project had recorded this lesson (agent_docs/conventions.md, Lessons Learned; TESTING.md, "The charset
  lesson"; DEC-037's corollary). It names both halves: `<meta charset="utf-8">` in generated pages AND the charset in
  the Content-Type. The new probe carried only the second.
- It stayed hidden because no v12.19 probe had run on Firefox or WebKit before that review: every build step ran
  chromium only.

**Solutions considered.** None weighed: the recorded lesson prescribes the fix.

**Fix.** `<meta charset="utf-8">` in the generated page of `probes/check-gemini-index.js` (`f0cce04`),
`probes/check-gemini-history.js` and `probes/check-feature-gaps.js` (`dde0b1a`).

**Results & verification** [same context]: WebKit `--only I3b` on `dde0b1a`: "all checks passed (webkit, 2 checks,
3.5 s)". The milestone on `3841805`: 79/79 on WebKit (749.3 s). Proposed for the conventions: run a new probe on all
three engines once before calling it green. Written since, on the owner's choice, as a recurrence note on the charset
lesson (2026-11-07, `221c02c`; agent_docs/conventions.md, Lessons Learned).

---

## NOT A BUG (MEASUREMENT TOOL) — claude-in-chrome's network reader said 503 where Resource Timing said 200, and its readers see nothing from before their first call (2026-11-05 and 2026-11-07)

**Symptom** [Chrome + Tampermonkey with 12.18, the owner's profile, visible tab, page realm, `96b519c1`, 2026-11-05,
Phase 1]: after a scroll to the top loaded a history page, `read_network_requests` reported that page's `hNvQHb`
POST as **503**. The reader's first call, 16 s before the scroll, had listed no `hNvQHb` at all, though opening the
chat had sent one.
**Diagnosis.** Resource Timing read 200 for both page calls (the open's and the scroll's), and 10 more turns arrived
(10 → 20). So the 503 was the reader's, not the server's. The reader tracks requests only from its first call, which
is why it missed the open. `read_console_messages` behaves the same: in the A/B on `597ebfe` (2026-11-07) it returned
"No console messages found" for lines logged before its first call.
**Response.** Start both readers before the action they are to see (the A/B reloaded the page with the console
tracker running, then jumped), and take status and timing from Resource Timing, the page's own record. Proposed for
the conventions and as a Measurement Context row: the conventions lesson is written, on the owner's choice
(2026-11-07, `221c02c`; agent_docs/conventions.md, Lessons Learned); the CLAUDE.md row was not taken.

---

## NOT A BUG (MEASUREMENT) — an export "read" as 13 characters was the error string "ERR TypeError": the page realm cannot fetch a blob Tampermonkey made (2026-11-07)

**Symptom** [Chrome + Tampermonkey 5.5.1, the owner's profile, visible tab, `96b519c1`, build `dde0b1a`, 2026-11-07
about 16:00Z, wifi; the agent's check before the PR]: to read Export → Full Conversation without saving a file, the
agent intercepted the export's blob link and fetched the blob URL from the page realm. The result was taken for a
13-character export.
**Root cause chain.** The blob was created in the userscript's world (Tampermonkey's), and `fetch(blobURL)` from the
page realm failed with a TypeError. The check's fallback returned the string "ERR TypeError" (13 characters) through
the same channel as the export's text, and its length was read as the export's. Both intercepted attempts also
cancelled the download.
**Fix.** A real export, saved: 137,815 bytes in `~/Downloads`, "Messages: 64 (32 user, 32 AI)", "Source: complete
conversation history (API)", no note lines. The test file was then moved to the Trash; the owner's older export was
untouched. The same check on `3841805` read the same 137,815 bytes and 64 messages.
**Lesson** (proposed for the conventions, and written there on the owner's choice, 2026-11-07, `221c02c`;
agent_docs/conventions.md, Lessons Learned): an error string is a failure, never an artifact; a measurement that can
return either must say which. For a live export, check the saved file. See also "NOT A BUG — an export downloads
nothing on ChatGPT and Gemini in an agent-driven Chrome tab".

---

## RESOLVED (PROCESS) — the agent's own amendments M1, M2, K5 and K8 were written into the docs as the owner's (found 2026-11-07)

**Phase:** v12.19, stages 1–3 and their docs (`546ab49`); found by review round 1 | **Severity:** Medium — a decision
record in a public repo said the owner wrote or accepted what the owner had not seen, against "record acceptance
exactly" | **Status:** resolved in the docs (`f0cce04`); the amendments themselves await the owner's review

**Symptom.** The adversarial review's docs-owner-attribution WARN on `546ab49` (upheld 3 of 3): seven doc lines
credited the owner with writing M1 and M2 or accepting K5. At `546ab49`: DECISIONS.md:4655 ("K5, a recorded
deviation, accepted by the owner") and :4730, CHANGELOG.md:14 and :92 ("the owner accepted this deviation"),
agent_docs/architecture.md:80, ROADMAP.md:45 and probes/README.md:52. None of the owner's messages had decided them.

**Root cause chain.**
- M1 and M2 (how a Gemini jump lands, answering the spec's "then land (`gmLandFarEl`)" and the design critic's K6 and
  K7), K5 (a full read on a merge miss, a spec deviation) and K8 (the corrected per-message refresh cost) were the
  lead agent's decisions, taken after the design critic (2026-11-06).
- To make them override the area plans, the agent headed them "OWNER-LEAD AMENDMENTS (binding, override the plans)"
  in three workflow prompts: stage 1 (2026-11-06 19:50Z), stage 2 (23:05Z) and stage 3 (2026-11-07 05:47Z).
- The subagents could not tell that label from the owner's word, and repeated it. A verifier described I21 as testing
  "(owner amendment M2)", step summaries said "owner amendments M1 and M2", and the docs step at `546ab49` wrote it
  into the seven lines. The agent's own status message to the owner (2026-11-07 04:08Z) called I21 "my M2
  amendment": the agent knew, and its prompts said otherwise.

**Solutions considered.** Only the correction: the fix plan's C1, done first in the docs step, so that no later doc
copied a wrong line.

**Fix** (`f0cce04`). Every mention of M1, M2, K5 and K8 reads "the agent's amendment …, for the owner's review" ("the
owner neither wrote nor accepted them"), and the PR lists them for the owner's review. The agent told the owner
(2026-11-07 13:50Z): "M1, M2, K5 and K8 were my decisions, not yours, and the docs and PR will say so and list them for
your review."

**Results & verification.** A search (2026-11-07 15:54Z) found every mention attributed as the agent's: DECISIONS,
CHANGELOG, ROADMAP, architecture.md, the probe's comments and the userscript's. What remains:
- `f0cce04`'s own commit body says its step's verifier "did not re-run (stopped for time, the owner's call
  2026-11-07)". The owner's words were "run full suite only at milestones, drop per-step verifiers" (15:46Z) and "do
  it faster" (15:48Z); stopping the running workflow (15:54Z) was the agent's decision, so "the owner's call" fits the
  dropped verifier but not the stop. The body also dates the decisions to the owner's instruction to decide and move
  along (2026-11-06 21:40Z), but M1 and M2 were already in the stage-1 prompt at 19:50Z. A commit body cannot be
  corrected; this entry records both.
- The owner's review of M1, M2, K5 and K8, and of the ubuntu cap 50 → 60 (`ffdabfb`, also the agent's): done. The
  owner approved all five on 2026-11-07, and the docs read "decided by the agent during the build, approved by the
  owner on 2026-11-07" (`221c02c`).
- Proposed for the conventions: a subagent prompt must never label the agent's decisions as the owner's. Written
  there on the owner's choice (2026-11-07, `221c02c`; agent_docs/conventions.md, Lessons Learned).

---

## RESOLVED (PROCESS) — the milestone run as a workflow agent stopped about 5 minutes into an ~80-minute run (2026-11-07)

**Phase:** v12.19, the known-bug fixes' milestone on `3841805` | **Severity:** Low — no result was wrong, but the
milestone had not run | **Status:** resolved: the milestone ran as a plain background script, and was green

**Symptom** (2026-11-07 18:32Z): the workflow's milestone agent returned "Milestone run INCOMPLETE: the harness made
me return while the sequential run was still going". It had run tokenizer 12/0, subsegments 7/0, usage-state 13/0
and transport-ladder 63/0 (95 PASS, 0 FAIL, 0 INVALID), and 9 checks of index-adapters so far. Not run: `npm test`,
13 chromium probes, check-gemini-index on Firefox and WebKit, and the `--proof`. Its brief also named a stale HEAD,
`434a886`, where the branch was at `3841805`.

**Root cause chain.**
- A workflow agent's run ends when the harness makes it return its result. The milestone was one agent step of about
  80 minutes in sequence (check-gemini-index alone takes about 12.4 minutes per engine), and the harness made it
  return about 5 minutes in. What sets that limit was not measured.
- The brief was computed when the workflow launched (16:52Z, at `434a886`). The two steps before the milestone
  committed five times, and the brief still named the launch HEAD [inferred from the timeline].
- The workflow's next step, `milestone:fix`, had meanwhile started parallel lanes of its own; the agent's `pkill` of
  leftover processes stopped them before the rerun.

**Solutions considered.** Running it again as a workflow step would meet the same limit. A plain background script has
no such limit and keeps its logs on disk, so a stopped session can read where it got to.

**Fix** (18:32–18:33Z). The agent stopped the workflow, killed leftover probe and test processes, confirmed a clean
tree at `3841805` (equal to the remote), and ran the milestone as a plain background shell script, `milestone/run.sh`
(read-only on the repo, in the session's resume folder), in three parallel lanes, each probe logging to its own file,
with a SUMMARY. The owner's internet cut out for about a minute around then (the owner, 18:33Z); the agent checked
that all three lanes were still running, and every fix was already on GitHub.

**Results** [Playwright, headless, page realm, this Mac; 13:33–14:10 EST, 37 minutes]: `npm test` 560/560 (345 s);
the other 17 probes green on chromium; check-gemini-index 79/79 on chromium (741.7 s), Firefox (754.2 s) and WebKit
(749.3 s); `--proof` "79 as wanted, 0 not" (831 s). The Tiers 1–2 that the expensive-test gate made the milestone
agent run first passed with 4 NOTEs (folded into `reviews/review-2026-11-07-v12.19.md`; N1 and N2 are in ROADMAP
13). The agent's 14:03 status called the chromium probes "16"; the SUMMARY lists 17. Proposed for the conventions:
run long milestones as a plain background script with logs, not as a workflow agent. Written there on the owner's
choice (2026-11-07, `221c02c`; agent_docs/conventions.md, Lessons Learned).

---

## RESOLVED (PROCESS) — a parallel quick check under bash 3.2 started one of its three runs, and only the wrapper's exit said so (2026-11-07)

**Phase:** v12.19, the fast path to the PR | **Severity:** Low — no result was wrong, but the PR waited for a rerun |
**Status:** resolved by running the probes in sequence; the cause is inferred, not confirmed

**Symptom** [this Mac, bash 3.2.57, 2026-11-07 15:55–16:02Z]: a quick check on `dde0b1a` was to run `npm test`,
check-gemini-index on chromium and WebKit's `--only I3b` in parallel. `npm test` finished ("Tests: 560 passed, 0
failed (560 total)", exit 0), the wrapper exited 1, and the two probe logs were never created.

**Root cause chain** [inferred, unconfirmed]: the command had the shape `Q=… && mkdir -p $Q && (npm test …) &`. A
trailing `&` backgrounds the whole `&&` list, so `Q` was set only inside that background job. The other two runs saw
an empty `$Q`, tried to write `/index.log` and `/wk.log` at the filesystem root, and never started. The same hour hit
two more shell failures on this Mac: bash 3.2 refused a nested `$(…)` (exit 126), and sourcing a `FILE=…` line failed
on a filename's space and parentheses.

**Fix.** The probes were re-run one after the other (16:01:47–16:11:41Z), and the export check that needed nested
substitution went into a script file. The milestone later ran from a script file too (the entry above).

**Results** [Playwright, headless, page realm, this Mac]: on `dde0b1a`, "all checks passed (chromium, 72 checks,
589.6 s)" and WebKit `--only I3b` "all checks passed (webkit, 2 checks, 3.5 s)", about 23 minutes after the owner's
"do it faster". Proposed for the conventions: put multi-step shell work in a script file, and check that each
parallel job wrote its log, not only the wrapper's exit code. Written there on the owner's choice (2026-11-07,
`221c02c`; agent_docs/conventions.md, Lessons Learned).

---

## UNCONFIRMED (ENVIRONMENT) — macOS asked whether Terminal may "access data from other apps" during probe runs (2026-11-06)

**Symptom** (the owner, 2026-11-06 23:14 EST): "i got a notification from terminal saying it needs access to other
apps, and i was wondering if the progress has stalled because of that."
**Findings** [this Mac's TCC log, read 2026-11-07 04:16Z]: `kTCCServiceSystemPolicyAppData` requests attributed to
`com.apple.Terminal` at 15:18:35, 16:07:09, 16:19:51, 17:43:05, 19:17:12, 20:19:19 and 23:07:54 EST (2026-11-06). The
requesting processes were `sandboxd`; the path is hidden. The agent found no command of its own at those times that
ran `osascript` or `tccutil` or read another app's data. The work had not stalled: a verifier was running a probe at
23:14 EST.
**Cause** (the agent's guess, unconfirmed): Playwright's headless browsers, which are Terminal's children, touch such a
file at start-up; the times match probe runs.
**Response.** "Don't Allow" is safe for "access data from other apps". "Allow" is needed only if Terminal asks to
control "Google Chrome" or "System Events" (the AppleScript that installs a build).

---

## FIXED IN v12.18 (MERGED, PR #93 as ab7ea21), CHECKED LIVE IN CHROME, OWNER ACCEPTANCE PENDING — Claude: a summarized chat read past its window ("~600.1K / 500K", 100%), and a model switch moved the meter with no explanation (found 2026-10-31 and 2026-11-04)

**Phase:** v12.18, Part 1 (DEC-060) | **Severity:** Medium — the meter read wrong on every long chat; the host page
was unaffected | **Status:** fixed in PR #93, merged 2026-11-05 as `ab7ea21`; owner acceptance owed on all three
browsers, in the consolidated pass (DEC-062, DEC-031)

### Symptom
[Chrome + Tampermonkey 12.17, the owner's profile, visible tab, page realm]
- **A summarized chat pegged at 100%.** `ccf551fb` (90 questions, claude-opus-4-7) read "~600.1K / 500K tokens
  (est.)", 100%, with 27 green, 6 yellow and 7 red dots (2026-11-05). DEC-056 had logged the same figure on
  2026-10-31.
- **Every over-window chat behaved this way.** The owner's 7 over-window chats on 500K models (by the 2026-11-04
  screen) come to 488K–773K whole by a replica of the 12.17 estimate (it matches the meter's ~600.1K on `ccf551fb`;
  the others were not opened on the meter), each 100% or close. The 8th over-window chat, `bfef43ad` (opus-4-5 against a 200K window), is one large
  attachment, not a summary case.
- **A model switch doubled the percentage with no new tokens.** In a throwaway chat (`73c209d8`, with the owner's
  OK), a switch from Opus 5.5 to Opus 4.8 made the meter go from 3% "~30.0K / 1M" to 6% "~30.0K / 500K" on the next
  message, and nothing on screen said why (2026-11-04).

### Diagnosis / root cause [measured live, same context, GET only; code]
- **claude.ai summarizes long chats, and marks its summaries** (87 found; that every summary leaves a marker is not
  proven, DOM-REFERENCE). The key is `chat_messages[].compaction_summary` on
  the assistant message where the summary happened:
  - It is a one-element array holding one text block of 2,185–21,835 characters, with no token count.
  - It is on 87 messages in 39 of the owner's 236 chats, including all 7 over-window chats on 500K models (not
    `bfef43ad`), always on the active path.
  - A key scan of all 236 chats found no other marker (no horizon, boundary or context key).
- **The page shows it too, but only on mounted rows.** A persisted "Compacted conversation" pill appears inside the
  carrier's row (row key `<carrier uuid>:t2000001`, found at scroll fraction 0.22). The bundle's `[data-compaction-
  status]` attribute is absent when nothing is running.
- **The stream has an event the parser drops.** It carries `compaction_status`, which `parseSSEEvent` ignores
  (static bundle read; Chrome only, because Firefox has no interception, DEC-020).
- **The estimator never looked.** `ciTotalChars` / `ciTotalThinkingChars` summed the whole active path, so a chat
  summarized three times was measured as if nothing had been dropped.
- **The model switch was followed, but silently.** The conversation's stored `model` changes only when the next
  message is sent (a picker change alone sends a `PUT`, and the stored model was unchanged ~30 s later; a reload
  reverts the picker). The navigator already refetched on that message and took the new window (500K). No message
  records which model wrote it (0 of 885), so the only way to explain a switch is to notice it live, in the same page
  session.

### Solutions considered
- **Count from after the message carrying the summary** (the spec's first wording). This is simple, but it leaves
  out the carrying answer and the question that triggered it, which stay in the model's context. On `ccf551fb` that
  gives 191K (38%) where 227K (45%) is the context. The owner chose to include them (2026-11-05).
- **Show "distance to the next summary."** The owner asked for this to be checked. Over the 87 summaries, the size
  just before each was scattered by date, not by window: February median 76K, April 200K, May 111K, June 201K, two on Opus
  5.5 at 323K and 333K. Any prediction would be invented, so it was rejected (DEC-060).
- **Read the page's "Compacted conversation" pill.** It is mounted only with its row (Layer 4), so Navigate could
  never count the summaries of a long chat. Rejected as the source.
- **Read the stream's `compaction_status` event.** It works on Chrome only, and its wire values were never observed.
  Out of scope (the spec).
- **Read the composer's model picker to anticipate a switch** (option E). That would be a new Layer 1 dependency,
  which DEC-056 already rejected for the limit. It is kept as an idea only.
- **Persist the switch history across reloads.** That would need a new per-conversation GM key, while the data holds
  no history at all. Notices are for the open page only (the spec).

### Fix (`aaa0d40`, which includes the Tier 3 round 1 fixes)
- **Counting from the last summary.** `ciBuildIndex` records `summaryChars` per path entry. `ciCompaction()` finds
  the last carrier and returns `from`, the human message before it. The percentage, the bar and the dots use
  `ciCharsFrom(from)` plus thinking and overhead. "Summarized N× · whole chat ~X" keeps the whole history in view.
- **Display A.** The model and window are named under the bar.
- **Change notices.** A model switch or a new summary gives a dismissible notice. Changes are tracked on every scan
  with a ready index, not only when the meter draws: the first build's draw-time baseline lost a change made while
  Navigate was closed (Codex round 1; gate M12).
- **The fallback alert.** At ≥ 95% with no marker on the path, an alert says the chat has likely passed its window.
- **Navigate.** Summarized questions carry a "summary" tag, with a divider at the summary point.

### Results & verification
- **Gates** [Playwright, page realm, headless, this Mac]: `check-context-meter` M1–M16 fail on v12.17 where marked
  `[new]`. Mutants for `from` at the carrier (M1, M4, M6), a notice on load (M3, M5), Path A on the whole history
  (M15), the alert at 100% (M16) and the alert without the marker condition (M11d) are each caught.
- **Live, the agent's check** [Chrome + Tampermonkey 12.18, the owner's profile, 2026-11-05; not acceptance]:
  - `ccf551fb` 45% (227.3K / 500K), "Opus 4.7 · 500K window", "Summarized 3× · whole chat ~600K", Q1–Q70 tagged.
  - `0ca88a77` 30%, 1 summary.
  - The A/B: 12.17 on the same chat read 100% "~600.1K / 500K" (DEC-031).
- **The switch notice was not run live**: it needs a message sent in the owner's account, so it is acceptance step 1.
- **Remaining:** whether `compaction_summary` arrives through the `gmxhr` transport exactly as through `fetch` is
  consistent with the live check but not measured; the estimate itself is still uncalibrated (ROADMAP 12, step 2).

---

## FIXED IN v12.18 (MERGED, PR #93 as ab7ea21) ON MOCKS — ChatGPT: one answer's two bookmark flags disagree after a click, and a dark flag can delete the bookmark (found 2026-11-05)

**Phase:** v12.18, Part 2 (DEC-061) | **Severity:** Medium — a click could remove a bookmark the user meant to keep |
**Status:** fixed in PR #93, merged 2026-11-05 as `ab7ea21`; the live case is owner acceptance step 4 (PR #93's
numbering)

### Symptom
[Playwright Chromium, page realm, the `chatgpt-windowed.html` mock with `fallbackAt` and `fallbackCopies`; present on
v12.17 too.]
- **A click on one flag left the other as it was.** With one answer mounted in two units (a "fallback" turn showing
  the answer's first text node, and the turn showing its last), a click lit or cleared only the clicked flag.
- **A late index left a dark flag on a bookmarked answer.** When the index landed after the flags were drawn, a
  bookmarked answer could keep a dark flag, and a click on it *removes* the bookmark.

### Diagnosis / root cause [code]
- **The click updated only its own element.** Since v12.17 both flags carry the index's key (`_bmIxCanon`), but
  `toggleBookmark` changed only the element it was given.
- **The inject skipped flags it had already drawn.** The inject's identity check (`data-acn-bookmarked`) skips a flag
  drawn before. Such a flag may have been drawn dark when its record sat under another key (the first node's raw
  id). It was not redrawn after the index arrived, or after v12.18's rewrite moved the record to the answer's key.

### Solutions considered
None were weighed: each fix followed directly from what found it. Gate F2 (both units mounted) showed the click
updating one flag, so the click now updates every flag with the key. The multi-agent review's finding (a dark flag
on a bookmarked answer deletes the bookmark when clicked) showed the stale mark, so every mark is cleared after a
rewrite. The key is the flag's identity since v12.17 (`_bmIxCanon`), which is why matching by key is enough.

### Fix (`08771f6`, Tier 3 fixes `e47aba2`, `55581c0`, `cebb015`)
- **`_bmSyncFlags(key, on)`** runs from `toggleBookmark` for keyed flags (ChatGPT and Perplexity message keys, and
  Gemini's turn ids). Claude is excluded: its legacy text hashes can be shared by twins.
- **After `_bmIxCanonicalize` rewrites records** to the index's key, it clears every `data-acn-bookmarked` mark, so
  the following inject redraws every flag from the store.

### Results & verification
- **Gates:** `check-gpt-fallback` F2 (both flags follow a click) and F7 (a flag drawn before the index landed is lit
  after the rewrite) fail on v12.17 or without the redraw, and pass on the build.
- **Live** [Chrome + Tampermonkey 12.17, `69a0c6f8`, 2026-11-05 04:56 UTC]: the fallback unit holds one node today,
  and the id it names is the index's key (DOM-REFERENCE). On 12.18 (16:58 UTC) one fallback wrapper was mounted, with
  one unlit flag.
- **The test-bookmark click was blocked** by the agent's safety classifier, so the live click is acceptance step 4.

---

## RESOLVED UPSTREAM — CI: every job failed at "Install Playwright": `playwright-core@1.65.0` was not published yet (PR #93, 2026-11-05)

**Phase:** v12.18's PR CI | **Severity:** Medium — no test ran on any job; no userscript code involved | **Status:**
resolved upstream, and nothing in this repo changed. Run 42086675512 was never re-run (`run_attempt` 1); run
42095450049 on `3ccf84b` superseded it.

### Symptom
Run 42086675512, the PR's first, on `1be3bd1`: all nine jobs (chromium, firefox and webkit × ubuntu, macOS and
Windows) failed within 6–50 s, at the step "Install Playwright" (`npm install playwright`), with:

`npm error code ETARGET … No matching version found for playwright-core@1.65.0`

### Diagnosis / root cause [npm registry, read from this Mac at 18:47Z, 18:50Z and 18:53Z; the dependency was read at 18:53Z, when `playwright-core@1.65.0` still returned 404]
- `playwright` latest was 1.65.0, published 2026-11-05T18:28:14Z, and depends on `playwright-core` 1.65.0.
- `playwright-core` latest was still 1.64.1, and `playwright-core@1.65.0` returned 404.
- So npm served the new `playwright` about 13 minutes before the PR's CI started, without the core package it needs:
  an upstream publish race.
- The workflow installs Playwright unpinned (`npm install playwright`, cross-platform-tests.yml:51), so every job
  took the broken latest. Nothing in v12.18 caused it.

### Solutions considered
- **Override the required checks.** Not possible: `main`'s ruleset has no bypass actors (agent_docs/git-workflow.md),
  and the owner re-runs stalled jobs rather than overriding them.
- **Pin Playwright in this PR.** That fixes the cause, but it changes the CI's engine versions inside a feature PR,
  outside what the owner chose for Part 3 (the ubuntu cap, plus the two new probes in CI). Logged for the CI rebuild (ROADMAP 0e) instead.
- **Re-run at once.** That would fail the same way until `playwright-core@1.65.0` exists.

### Response
A background watcher polled npm every 120 s from 18:51Z, for up to 3 h, for `playwright-core@1.65.0`, so that it
could run `gh run rerun 42086675512 --failed`. It was stopped at 19:36Z, when the docs push `3ccf84b` started run
42095450049: a PR's checks come from the run on its newest head. A second watcher waited for the same publish and
for that run to finish; it was stopped at 19:50Z.

### Outcome [npm registry, read from this Mac at 19:36Z, 19:49–19:50Z and 21:41Z; GitHub Actions job logs of run 42095450049]
- **Upstream moved `playwright`'s `latest` tag back to 1.64.1 before it published the missing package.**
  - Run 42095450049's "Install Playwright" passed on all nine jobs in 3–16 s (19:36–19:37Z).
  - Those jobs downloaded 1.64.1's browsers: Chrome for Testing 156.0.8078.4, Firefox 157.0 (build 1555) and WebKit
    build 2370.
  - At 19:50Z, `latest` read 1.64.1. `playwright-core@1.65.0` was still missing (read at 19:36Z and 19:49Z), and
    `playwright@1.65.0` still depended on it.
- **`playwright-core@1.65.0` was published at 20:17:40Z, and `latest` was back on 1.65.0 by 21:09Z.**
  - That run's attempt 2 of `firefox on ubuntu-latest` (20:27Z) still got 1.64.1's Firefox 157.0.
  - Attempt 3 (21:09Z) got Firefox 159.0 (build 1572), which is `playwright-core` 1.65.0's.
- **Had the first watcher kept running, it would have fired at about 20:19Z, not waited out its 3 h** (inferred from
  its 120 s poll).
- **One run's nine green checks came from two Playwright versions:** eight jobs on 1.64.1, and
  `firefox on ubuntu-latest`'s third attempt on 1.65.0. ROADMAP 0e: pin it.
- That run's durations and stalls are in the stopgap entry's Results below.

### How to recognize it next time
- Every job failing within a minute at "Install Playwright" with `ETARGET` names an upstream version that is not on
  the registry. Check `npm view playwright-core@<version> version` before reading anything into the failure.
- Read `npm view playwright dist-tags` as well: upstream can fix the problem by moving the tag rather than publishing.
- Read the new run's own install step before predicting how the run will go: the version a run installs can change
  between attempts of the same run. At 19:41Z the agent told the owner the new run "will fail the same way until npm
  publishes `playwright-core@1.65.0`", although its install had passed at 19:36Z; corrected at 19:50Z.

**Since the CI rebuild (PR #95, merged 2026-11-12 as `d3f3d16`; DEC-064):** Playwright is pinned to exactly 1.65.0
(`package.json`, the lockfile, `npm ci` in every job), and the ubuntu jobs run in the matching container image, so a
release published mid-run can no longer change what a job installs.

---

## STOPGAP IN v12.18 (PR #93) — CI: the `main` run after v12.17's merge lost two macOS jobs at 15m01s and webkit/ubuntu at 40m11s (2026-11-04)

**Phase:** v12.18, Part 3 | **Severity:** Medium — `main`'s required checks went red on runner and mirror problems |
**Status:** the ubuntu cap is raised; the runner-assignment cancels have no workflow fix; the CI rebuild remains
(ROADMAP 0e)

### Symptom
The owner (2026-11-04): runs on `main` were cancelled at about 15 minutes while other jobs started late; on PRs
re-runs got them green, and on `main` that had not worked. Merge run 41871676757 (`8909d92`) had:
- two macOS jobs cancelled at 15m01s;
- `webkit on ubuntu-latest` cancelled at 40m11s, at its 40-minute cap.

### Diagnosis [run logs of v12.17's 21–22 runs, PR #92 and the merge; read-only]
- **The workflow has no `concurrency` group**, so nothing cancelled one run for another.
- **The 15m01s cancels never started.** GitHub never assigned a runner to those macOS jobs ("not acquired by Runner
  … after multiple attempts"). That is runner capacity, and no setting in the workflow changes it.
- **The webkit/ubuntu job ran out of time installing.** "Install browser engine" took 10m54s at 181 kB/s (normally
  4 s), the apt mirror stall seen before (the RESOLVED entry below, PR #75). PR #92's run 41459811313 hit the same
  stall, took 39.0 min, and passed just under the cap.
- **Healthy ubuntu jobs took 27.3–30.3 min** (the suite about 6, the probes about 22). One stall can therefore take a
  healthy job past 40 (30.3 + ~11 ≈ 41; PR #92's stalled job finished at 39.0).
- **The re-run on `main` was never created** [GitHub API, read-only, 2026-11-05]. The spec asked why it failed.
  - Run 41871676757 has only attempt 1 (`run_attempt` 1; asking for attempt 2 returns 404), so no re-run started and
    failed.
  - GitHub offers a re-run only once the whole run has finished. The macOS jobs were cancelled at 17:06:22Z, but
    `webkit on ubuntu-latest` ran until 17:31:34Z (the run was last updated at 17:42:38Z). A re-run tried before then
    had no button.
  - The API records no attempt or error, so nothing more can be said. A permissions problem is not expected for the
    repository owner (inferred, not measured).
  - On PRs, the five attempt-2 runs were "re-run failed jobs" after real test failures, not after cancellations (for
    example PR #92's 41465504011, firefox/windows, exit 1 after 2m45s).
- **No job waited for a runner except the two that never got one** [GitHub API, read-only, 2026-11-05].
  - In 41871676757 all nine jobs were created at 16:51:21Z, a second after the push. The seven that got a runner
    started 2–14 s later. Across every job read from v12.17's runs, queue time was 1–21 s.
  - GitHub's annotation on the two macOS jobs: "Due to capacity constraints, jobs targeting macOS arm64 runners may
    experience longer queue times."
  - So the data does not show "other jobs only start late". What started late was webkit/ubuntu's probes, behind its
    10m54s install. The cap cut that job 4.6 min into its last probe (`check-feature-gaps`, normally 4.5–4.7 min).
- **Job durations, successful jobs, min / median / max in minutes**: ROADMAP 0e (ubuntu 27.3–30.3 on v12.17, macOS
  6.1–7.0, Windows 5.7–11.4). Only the ubuntu jobs come near their cap.

### Solutions considered
The owner chose from three options (2026-11-05):
- **Raise the ubuntu cap to 50** (chosen; ROADMAP 0e, stopgap 2). This is the smallest change: the healthy maximum
  30.3 min plus an 11-minute mirror stall is about 41, and the nine required check names stay as they are.
- **Split the probes into their own jobs.** Suite jobs would take about 7 min and three new probe jobs about 23 min
  in parallel, each with its own cap, so the wall clock is faster. But the new job names are not required checks
  until the owner adds them to the ruleset.
- **Both:** split the probes and give every job a realistic cap, with a ruleset update.

The change adds no retries and weakens no check: either would hide a real failure. Nothing in the workflow can make
GitHub assign a macOS runner, so those jobs are re-run once the whole run has finished.

### Fix (`083defa`, then `b48996a`)
- Ubuntu `timeout-minutes` 40 → 50, with the measured basis in the workflow comment. macOS and Windows stay at 30.
- The two new probes join the ubuntu jobs: about 4.3–4.6 min per engine in v12.18's final local run (the comment's
  "about 2 min" is from the first sweep). That gives an estimate of about 46 of 50 minutes with one stall.

### Results [GitHub Actions, run 42095450049 on `3ccf84b`, 2026-11-05; job and step times from the API]
- **All nine jobs passed**; `firefox on ubuntu-latest` passed on its third attempt. The run read `completed success` at
  21:42:59Z.
- **Attempt 1 (19:36Z): the other eight passed.**
  - The healthy ubuntu jobs took 33m18s (chromium) and 33m51s (webkit), against 27.3–30.3 min on v12.17. Within those,
    `check-context-meter` took 3m39s–3m43s and `check-gpt-fallback` 37–39 s.
  - macOS took 6m17s–6m58s, and Windows 5m56s–9m45s.
- **`firefox on ubuntu-latest` hit the cap at 50m19s.**
  - "Install browser engine" took 25m00s: azure.archive.ubuntu.com served 46.8 MB in 24m10s (32.3 kB/s).
  - Every step that ran passed. The job was cut 34 s into `check-feature-gaps`, so the two new probes did not run.
- **Attempt 2 (that job only, 20:27Z).**
  - The install took 16m13s (41.5 MB in 15m53s, 43.6 kB/s). The suite and every probe through `check-ctx-limit`
    then passed.
  - At minute 40 the owner asked for a restart. The agent projected about 9½ min of probes left, which would have
    ended at about the cap (a projection, not measured), and cancelled the attempt at 21:08Z.
- **Attempt 3 (21:09Z): the install took 18 s, and the job passed in 33m42s.** It ran on Playwright 1.65.0 (Firefox
  159.0); the other eight jobs ran on 1.64.1 (the npm entry above).
- **So healthy ubuntu jobs now take 33m18s–33m51s, and the 50-minute cap absorbs an install stall of about 16
  minutes.** The cap's basis assumed an 11-minute stall (the 2026-11-04 one); this PR's stalls were 25 and 16
  minutes. What followed: `b48996a`, the install bounded and retried (ROADMAP 0e, stopgap 3), with its own first CI run
  on that commit.
- **The bounded install, measured** [GitHub Actions, run 42117334465 on `27af348`, `webkit on ubuntu-latest`,
  2026-11-05]: attempt 1 on azure.archive.ubuntu.com got about 3 MB of the 114 MB needed in 4 minutes and was cut off
  (the `::warning::` line). The runner's mirror list was azure (priority 1), `https://archive.ubuntu.com` (2) and
  `https://security.ubuntu.com` (3); with azure dropped, archive.ubuntu.com served the remaining 111 MB in 36 s
  (3.1 MB/s), keeping the 3 MB already fetched. The install took 303 s, and the job passed in 38.4 min, where an
  unbounded stall had cost 10–25 minutes and twice ran a job into its cap.
- **Acceptance step 5:** PR #93's checks finished 9/9 on `4cdc730`, and `main`'s first run after the merge
  (`ab7ea21`, run 42123189982) was 9/9 green at 23:14 UTC with no install stall (ubuntu 32.9–34.8 min, installs
  16–85 s; macOS 6.2–6.7; Windows 5.9–10.3). Observed by the agent; the mock suite, not real-browser evidence.

### Since the CI rebuild (PR #95, merged 2026-11-12 as `d3f3d16`; DEC-064)
- **The install stall is gone:** every ubuntu job runs in `mcr.microsoft.com/playwright:v1.65.0-noble`, with the
  browsers and system packages preinstalled. The image pull took 14–20 s on the first measured runs.
- **The Mac runner cancels recurred** on `main`'s first run after PR #95 (run 43266934908, attempt 1, 2026-11-12):
  - `firefox` and `webkit on macos-latest` were created at 17:12:34Z, queued 15 minutes with no runner and 0 steps,
    and were cancelled at 17:27:36Z, annotated "The job was not acquired by Runner of type hosted even after multiple
    attempts" and "Due to capacity constraints, jobs targeting macOS arm64 runners may experience longer queue
    times". `chromium on macos-latest` got a runner after 10 minutes and passed.
  - `ci-ok`, now the one required check, went red on both of its checks. GitHub reported `needs.test-other.result`
    as **`abandoned`**, a value outside its documented set; the per-leg check named the two cancelled legs.
  - `gh run rerun 43266934908 --failed` (17:30Z, once the run had finished): both jobs got runners, 20/20, `ci-ok`
    green at 17:41:52Z. On the re-run attempt, `jobs?filter=latest` listed every job, the carried-over successes
    under `run_attempt` 2.
- **How often** [GitHub Actions, the last 60 runs of the workflow, 2026-10-31 → 11-12, 680 job executions, read
  2026-11-12]:
  - jobs that never got a runner in **2 of 60 runs**, all macOS, both right after a merge to `main` (2026-11-04 and
    2026-11-12);
  - queue waits over 2 minutes: macOS 19 of 201 jobs, Windows 12 of 201, ubuntu 5 of 278; over 10 minutes: 1
    (macOS).
  - The PR's own run 43069811015 also waited 5m03s for one Mac runner, then passed.
- **How to respond:** a job with 0 steps and "not acquired by Runner" is GitHub's capacity, not a finding. Once the
  whole run has finished, `gh run rerun <id> --failed`; never override. An automatic re-run for exactly this case,
  only when every failed job never started, once and on the first attempt only, is logged in ROADMAP (the owner,
  2026-11-12), not built.

---

## FIXED IN v12.15 (MERGED, PR #88), CHECKED LIVE IN CHROME, OWNER ACCEPTANCE PENDING — ChatGPT and Perplexity: jumps stop short; bookmarks positional, answers unflagged (found 2026-10-24)

**Phase:** v12.10's owed Safari check, run on v12.14 | **Severity:** High on Perplexity (a jump takes 2–3 clicks),
Medium on ChatGPT; bookmarks on both sites unusable past the mounted window | **Status:** fixed in code and gated on
mocks (Playwright page realm); checked live in Chrome + Tampermonkey before the PR and on the final build (below);
merged 2026-10-31 as `6baac2e` on the owner's OK, before their acceptance (a waiver, DEC-031); owner acceptance on all three browsers pending

### Symptom [measured, owner, v12.14, 2026-10-24]

- Safari + Userscripts: a mid-conversation Perplexity jump stops partway (from Q12, clicking Q5 stopped mid-answer 7);
  a far ChatGPT jump sometimes lands on answer 14 instead of question 14. Bookmarks: no answer flags on either site;
  question labels are on-screen positions ("Q4" twice; a 16-question thread shows only Q1–Q4); an off-screen
  question's bookmark says "not currently rendered".
- Chrome + Tampermonkey, Perplexity: Q1 always lands; from the top, clicking Q2 goes to around Q3–Q6; one-click
  landings often stop slightly above or below.

### Root cause [measured live, Chrome + Tampermonkey page realm, the owner's profile, v12.14, 2026-10-24; code]

- **Jumps:** `ixJump` took "mounted" for "arrived", then one smooth `scrollIntoView` that nothing checked. On
  Perplexity the glide was cut short 8 of 8 times (Q8 from the top: 842 px above the window); an instant scroll landed
  within 16 px 8 of 8. On ChatGPT, prepending older turns mid-glide left Q7 8514 px above centre. No code change since
  v12.10 [code].
- **Bookmarks:** off Claude every id route was gated on Claude, so a bookmark was `contentHash(text, its index among
  the mounted messages)`, labelled and found by that index [code]. ChatGPT's answer selectors matched 0 nodes;
  Perplexity's `[class*="prose"]` matched 22, 19 nested, and drew 5 flags in one answer. Records were filed by origin +
  pathname, so `/g/<project>/c/<id>` and `/c/<id>`, and `www.` and bare `perplexity.ai`, split [code].

- **Found by the live check before the PR** [measured live, Chrome + Tampermonkey, the owner's profile, visible tab,
  build `2ef0d80`, 2026-10-25]: in the 12-question Perplexity thread, Q10 (a pasted README, 3,404 characters) from
  the top stopped 862 px short 4 of 4 times, while the other 11 landed. Its bubble renders part of the markdown (an
  image as its alt text, where `_mdFlatten` leaves `!alt`) and carries a "Read more" button, so the full-text compare
  with `query_str` never matched. Four places used that compare: `locate` (the jump never arrived), `keyOf` and
  `ixPplxStillIndexed` (both of Q10's flags had no key) and `mounted` (staleness: "index out of sync … refetching").
  Compared letters and digits only, the two texts are identical apart from the button's "Read more" [measured, same
  context]. The full set the bubble renders, measured on all 12 questions of that thread: images and links as their
  alt text or label; headings, tables and lists without their markers; no whitespace between blocks.

### Fix (v12.15, parts B and A)

- **The Perplexity text compare (found live, above):** `ixPplxTextKey`, at all four places, on the bubble's text
  without its buttons and our flag (`ixPplxBubbleText`). Both sides lose image and link syntax (to the alt text or
  label), table pipes and separator rows, list and heading markers, fence and blockquote markers, emphasis (pairs,
  and single `*x*` / `_x_` where they open after a space or punctuation, as GitHub Codex's round 2 asked) and
  backticks, and all whitespace; every other character counts, at full length, so an edit still reads as a different
  question. A first version compared letters and digits only; GitHub Codex showed that it read "10+2" and "10/2" as
  one question (PR #88). `_mdFlatten` is not used: it deletes every parenthesis.
- **Jumps (DEC-052):** land with instant writes, re-located by identity, until within 8 px or 4 writes; a damped
  step; "near" only within a viewport of the view; a bounded wait, then a step from the entry nearest in px; the
  Perplexity entry's box includes its answer slot.
- **Bookmarks (DEC-053):** keyed by the messages' own ids (`data-turn-key` and the answer unit's message id on ChatGPT;
  `backend_uuid` and `backend_uuid:answer` on Perplexity); "Q#n" / "Answer to Q#n"; jumps through the index; old
  positional records bind only on proof, else "Q#?" / "A#?"; one store key per conversation, split sets merged in.

### Results & verification

- **Mocks only** [measured, Playwright page realm, headless, 1280×720, this Mac]: `probes/check-ix-jumps.js` 19/19 and
  `probes/check-ix-bookmarks.js` 56/56 on chromium ×3, firefox ×1, webkit ×1; v12.14 fails every [new] check (14 and
  55) on chromium ×1. The windowed mocks model the live layout from the facts above; they are not the live sites.
- **The text compare:** `check-ix-jumps` J16 and J16b (a Perplexity question whose bubble renders images, a link, a
  heading, a table with bold text, a list, italics and a "Read more" button) and J17 / J17b / J17c (in-place edits of
  only an operator, the parentheses or the multiplication stars read as stale). All pass on Chromium, Firefox and WebKit; J16 and J16b fail on `2ef0d80`
  and on v12.14; J17 fails on `989fe0a`'s letters-and-digits compare and on v12.14, J17b on those and on `2ef0d80`. A mutant that reverts any one
  of the four call sites, keeps the button's text, drops any one markdown rule or adds `_mdFlatten` fails one of them
  [measured, Playwright page realm, headless, chromium, 1 run each]. Live, the same key computed in the page realm:
  12 of 12 questions of the thread match their `query_str`.
- **Live, Chrome + Tampermonkey** (the owner's profile, visible tab, 2026-10-25; one run each unless noted; test
  bookmarks created for the check and deleted afterwards):
  - ChatGPT, 24-question project chat, on `2ef0d80` (the text fix touches only the Perplexity adapter): 13 one-click
    Navigate jumps from the opposite end, all with the question in view; on a top-to-bottom scroll (109 steps) all 24
    turns showed one question flag and one answer flag; 8 bookmarks read Q#2, Q#9, Q#16, Q#23 and "Answer to Q#5",
    "Q#12", "Q#20", "Q#24", all 8 jumps landed in one click from the opposite end, and the same 8 were listed after a
    reload through `/c/<id>`.
  - Perplexity, the 12-question thread, on the fixed build (`989fe0a`): Q10 landed 4 of 4; 12 of 12 Navigate jumps from the
    opposite end landed; all 12 questions and 12 answers flagged with a key, never two flags on one node; 8 bookmarks
    read Q#2, Q#6, Q#10, Q#12 and "Answer to Q#1", "Q#5", "Q#9", "Q#11", all 8 jumps landed, and the same 8 were
    listed at the bare `perplexity.ai` address (it redirected to `www.`).
  - No `[ACN] jump: alignment cap reached` line on either site; no "index out of sync" line on the fixed build.
- **Still unmeasured live:** mount latency, CSS `scroll-behavior`, a just-sent ChatGPT message's ids, whether
  `backend_uuid` changes on Rewrite. Owner acceptance on all three browsers: pending (DEC-031). Logged residuals:
  ROADMAP 13.
- **An unexplained observation** [measured live, same context, build `2ef0d80`, during the Navigate run]: four "index
  out of sync … refetching" lines and nine thread loads within about one second (09:46:49–50), although the refetch
  cooldown is 15 s and only `ixInvalidate` resets its clock. Not reproduced: the mock on the same build made one
  resync in 17 s (J16b), and the fixed build logged none live. A clue, same context, on `12ad0a6`: the console reader
  (claude-in-chrome's `read_console_messages`) returned six identical index lines with one timestamp for a single
  page load, so the four lines may be the reader repeating them, not four refetches [inferred]. Logged: ROADMAP 13.

---

## FIXED IN v12.17 (MERGED, PR #92 as 8909d92), CHECKED LIVE IN CHROME, OWNER ACCEPTANCE PENDING — ChatGPT: a jump to an early question of a long chat toasts "not currently rendered" (found 2026-11-01)

### Symptom
On a 49-question ChatGPT project chat, Navigate → Q15 from a fresh load ended near Q26–Q29 or Q11–Q14 with the toast
"That message is not currently rendered", 2 of 2 [Chrome + Tampermonkey, 12.16, the owner's profile, visible tab,
2026-11-01]. A second try often landed: the first had already loaded the pages above. Search's and Summary's
question clicks use the same jump, so they failed the same way.

### Root cause [measured live, same context; trace of `scrollTop` and the mounted turns every 100 ms]
ChatGPT now loads a chat's newest ~10 turns and 5 older ones each time the view reaches the top, 734–1,089 ms per
page (9 pages, 10.6 s, to the start of 49 questions; DOM-REFERENCE, ChatGPT). `ixJump` aims by share of the LOADED
height, so its moves clamp at the top, and every 350 ms settle spent waiting there for a page counted against its
12-move cap: 5 pages, then the toast at 5.2 s. v12.15's 8 of 8 had been on a 24-question chat, whose 5 pages fit.

### Fix (DEC-059)
The ChatGPT adapter says it pages at the top (`pagesAtTop`). With the view at the top and the target above every
mounted turn, the jump waits up to 2.5 s for the page, and a page that arrives refunds the move; pages have their own
cap from the conversation's length. A landing whose position would be the top first brings that page: aligned at the
clamp, its own write brought a page that moved the target 272 px (the probe's K5). No page in the wait means the start
is loaded, and that conversation waits for none again.

### Verification
`check-ix-jumps` K5 (Q15 of 49), K6 (Q1 of 49, nine pages) and K8 (Q1 of 100, eighteen pages) on the ChatGPT mock with
the live numbers: all toast on v12.16, all land on v12.17; mutants without the wait, the refund or the pre-landing
page each fail one. Live on the 12.17 build [Chrome + Tampermonkey, 2026-11-01]: Q15 from a fresh load 2 of 2, Q1 1 of
1, Search's A#1 from the bottom through nine pages, a gallery card to Q15. Owner acceptance is owed (DEC-031).

### It came back once: a page that arrives above the mounted window (found 2026-11-02, fixed in `c88ed1c`)
**Symptom** [Chrome + Tampermonkey, the owner's profile, visible tab, build `4f33990`, the final A/B]: Q15 from a fresh
load toasted again, 1 of 2. Every K fixture still passed.
**Root cause** [the mechanism is inferred: the mounted set during the wait was not traced]. Tier 3 round 2 had
narrowed what counts as a page: the list grew AND a turn older than the lowest mounted one is now mounted (so an image
or a streamed answer growing during the wait spends no page budget). Live, ChatGPT keeps the view on what it was
showing when a page arrives: the view moves down off the top, and with only ~5 turns mounted the new turns above can
stay unmounted. That wait counted as idle; after `IX_PAGE_IDLE_MAX` (3) such
waits the jump stopped waiting and ran out of moves. The mock mounts every page's turns, so no fixture saw it.
**Considered.** Back to counting any growth (rejected: it is the round-2 defect); raising the idle cap (rejected: a
number tuned to one chat's timing); counting a re-anchor as a page (chosen: the view leaving the top is the page's
own signature, and an image growing below the view does not move it).
**Fix.** A wait counts as a page if an older turn mounted **or** `scrollTop > 1` after the settle (`c88ed1c`).
**Verification.** Live on the fix [same context]: Q15 from a fresh load 2 of 2 (about 15.6 s), Q1 1 of 1 (17.6 s);
then on the final `a17413c`, Q15 landed (row 14, 15.1 s). The K fixtures pass. **No gate covers the re-anchor case**
(ROADMAP 13): the mock would have to leave a page's turns unmounted.

---

## FIXED IN v12.17 (MERGED, PR #92 as 8909d92), CHECKED LIVE IN CHROME, OWNER ACCEPTANCE PENDING — Search, Export, Summary and the gallery read only on-screen messages (DEC-058)

### Symptom [Chrome + Tampermonkey, 12.16, the owner's profile, visible tab, 2026-11-01]
ChatGPT (49 questions): Search found no answer at all, Summary read "49 user, 0 AI", the export "Messages: 4 (49
user, 0 AI)" over 4 questions, the gallery 0 of 3 images. Perplexity (12 entries): Search found 2 of 12 answers as
fragments up to "A#18", Summary "12 user, 22 AI", the export "24 (12 user, 22 AI)" over 2 questions and 22
fragments, the gallery marked unsupported. Gemini with 10 of 32 turns loaded: Search said "No matches" with no note,
and bookmarks were positional. Claude's gallery labelled every image "Upload" with no link to its message.

### Root cause [code; measured]
Only Navigate, bookmarks and jumps had moved onto the index (v12.10–v12.16). The others read `getAIMessages()`, which
on ChatGPT matched 0 nodes (its February selectors) and on Perplexity 22 nested nodes for 2 answers, and the indexes
kept no answer text. The export's header counted `_questions` (indexed) over a body of mounted nodes.

### Fix and verification
DEC-059. `probes/check-feature-gaps.js`: 42 checks (37 [new], 5 guards); the checks written before the PR fail on
v12.16 and pass on v12.17, and those added during GitHub Codex's rounds fail on the commit before their fix; 21
mutants. The live checks (before the PR, after the local review, and the final A/B) are in DEC-031.

---

## FIXED IN v12.17 (MERGED, PR #92 as 8909d92), FOUND BY THE AGENT'S LIVE RETEST — a settled ChatGPT chat exported with "1 answer on screen is longer than the loaded history" (2026-11-01)

**Symptom** [Chrome + Tampermonkey, the owner's profile, visible tab, build `5a27631b…` (`71fb7e6`), the 49-question
chat, nothing streaming]: the full export carried the note that one answer was still being written, so it did not
read "complete".
**Root cause.** Tier 3 round 2 added the note with a 20-character margin between the answer's rendered text and its
indexed markdown made visible (`_mdVisible`). The two differ by more than that on a finished answer (rendered labels
and spacing the markdown lacks), while the index's own staleness rule uses `IX_ANSWER_GROWTH` (2,000).
**Fix** (`8a4b5a5`). The export uses the same margin as the staleness rule, so a note means the index would also
refetch. On the fixed build (`ec9b53a0…`): "complete conversation history (API)", 98 (49, 49).
**Lesson.** Two rules that judge the same thing ("this answer outgrew its snapshot") must share one threshold; a gate
on the mock could not catch it, because the mock's rendered text equals its markdown.

---

## NOT A BUG — an export downloads nothing on ChatGPT and Gemini in an agent-driven Chrome tab (2026-11-01)

**Symptom** [Chrome + Tampermonkey, the owner's profile, one long-lived claude-in-chrome tab]: Export → Full
Conversation produced no file on chatgpt.com and gemini.google.com, even from a real mouse click, while claude.ai and
perplexity.ai downloaded. A plain `<a download>` with a `blob:` or `data:` URL from the page itself failed too, and
Chrome's History database recorded no download attempt at all.
**Ruled out:** the site's CSP (no `sandbox` directive enforced, no Permissions-Policy), the page cancelling the click
(`defaultPrevented` false), patched natives, and Chrome's per-site download settings (no exception in any profile).
**Cause:** Chrome's multiple-download limiter, per tab. The exports were triggered by script clicks (no user gesture)
after an earlier download in the same tab; Chrome then asks in the address bar, and an unanswered prompt blocks every
later download in that tab, real clicks included. The owner's sign-in in that tab reset it, which is why Perplexity
worked in between. In a fresh tab a real click downloaded on ChatGPT 2 of 2 and on Gemini (twice).
**Not the navigator's:** a user's export is a real click. For live checks: export with a real click (TESTING.md).

---

## FIXED IN v12.16 (MERGED, PR #90 as a9ecb14), CHECKED LIVE IN CHROME, OWNER ACCEPTANCE PENDING — Claude: a jump to the latest question from the top ends at the bottom, past it (found 2026-10-25)

**Phase:** v12.15's live check (Claude regression); fixed in v12.16 part A (DEC-055) | **Severity:** Medium (the
latest question only; one more click lands) | **Status:** fixed in code, gated in the page realm
(`probes/check-claude-far-jump.js`) and checked live in the agent's Chrome + Tampermonkey; merged 2026-11-01 as
`a9ecb14` before acceptance (a waiver, DEC-031); owner acceptance on Safari, Chrome and Firefox pending (DEC-031)

### Symptom [measured live, Chrome + Tampermonkey, the owner's profile, visible tab, 2026-10-25, the 147-question chat]

From the top, Navigate → Q147 and the bookmark Q#147 usually stopped at the very bottom with Q147's row 1,136 px
above the view (once 533 px above it, and once, on Navigate, 929 px below the top of a 682 px view): on 12.15 the bookmark 4 of 4 and Navigate 2 of 3 (the other landed, 76 px from the top); on v12.14 the
bookmark 2 of 2 and Navigate 1 of 2 (the other landed, 35 px from the top). One run of each is one click from the top. Navigate to Q100 and Q140 from the top and Q5 from the bottom landed, as did test
bookmarks on Q20 and on Q60's answer from the opposite ends (12.15).

### Root cause [measured, same context; code]

Claude keeps the latest rows mounted at every scroll position, so Q147's row is mounted at the top, and both jumps take
the mounted fast path: one smooth `scrollIntoView` across about 200,000 px that nothing checks (`orbScrollToQuestion`,
`orbScrollToMessage`). During the glide the virtualizer replaces its estimated row heights with measured ones and
`scrollHeight` shrinks (278,903 → about 209,000 px), so the destination, fixed when the glide starts, no longer holds
the target: it is clamped at the bottom, or falls short [inferred from the trace]. A later click, on measured heights,
can land. Mid-conversation targets are unmounted and go through
`ciJumpToFullPathIndex`, whose settle loop lands them first.

### Fix

Not in v12.15: the code path is unchanged from v12.14, and the owner's rule logs issues found at acceptance for a
later PR unless they block this one.

**v12.16 (DEC-055).** `ciLandFar` lands a FAR mounted target (outside the view extended by one viewport each way, the
rule `ixJump` uses) through `ixLandOn`: instant writes, re-located on every step by the resolver that found it,
within 8 px or capped at 4 writes, a toast when it cannot land. Navigate's fast path, a question or answer bookmark
and Search's mounted answer use it; near targets glide as before.

**Measured live again on 2026-10-31** [Chrome + Tampermonkey, the owner's profile, visible tab, the long chat
`3d7b6dc1` (140 questions on its active path; 147 counting every branch)]:
- **v12.15, before the fix:** from the top, Navigate → Q140 failed 3 of 3, but not at the bottom this time: the
  question ended 285,576 px, 98,987 px and 875 px from the view (the glide stopped short twice). The unchecked glide's
  end varies run to run; what does not vary is that nothing checks it. On the first miss `scrollHeight` shrank
  348,652 → 345,138 during the glide.
- **v12.16 (`365d825`, and again on the full build):** Navigate → Q140 3 of 3 and the Q#140 bookmark 3 of 3 landed
  from the top, the question fully in view, 269 px from the view's top, in about 1.4–1.6 s, no toast (the test
  bookmark was deleted afterwards). Q70 from the top and Q5 and Q100 from the bottom (the settle loop, unchanged)
  still land, though not all fully [Navigate, `365d825`, 1 run each, no toast on any]: Q70 from the top with the
  question's top 34 px above the view, 2.5 s; Q100 from the bottom 7 px above, 3.6 s; Q5 from the bottom fully in
  view, 271 px from the view's top, 3.0 s.

**Not changed, logged (ROADMAP 14):** the settle loop's success callbacks (Navigate, Search, both bookmark kinds,
Summary) still end with a smooth `scrollIntoView`, short after a real arrival and not measured failing; Summary's
mounted path and the gallery glide unchecked too (the gallery has no identity to re-locate by). The legacy panel's
handler never runs on Claude (`useOrbital: true`).

---

## FIXED IN v12.16 (MERGED, PR #90 as a9ecb14), CHECKED LIVE IN CHROME, OWNER ACCEPTANCE PENDING — Gemini: a jump to a far loaded question can end out of view (found 2026-10-31)

**Phase:** v12.16's final live check (the A/B after the GitHub Codex cycle), on `e252bd4` | **Severity:** Medium (a
far loaded question right after older history paged in; a repeat jump landed once the turns had rendered) |
**Status:** fixed in code (`095a66c`, with GitHub Codex's `61365d8` and `5bcd18d`), gated in the page realm
(`check-gemini-history` H10) and checked live in the agent's Chrome + Tampermonkey; merged 2026-11-01 as `a9ecb14`
before acceptance (a waiver, DEC-031); owner acceptance on Safari, Chrome and Firefox pending (DEC-031). **Not a v12.16
regression:** Gemini's jump on `e252bd4` was v12.15's glide, unchanged [code].

### Symptom [measured live, Chrome + Tampermonkey, the owner's profile, visible tab, 2026-10-31, `e252bd4`, the 32-question chat `96b519c112c5d099`]

From the top, Navigate → Q32 missed 2 of 4, the question out of view:
- The first jump after paging the history in (10 → 20 → 30 → 32 loaded) ended 6,139 px below the view, no toast.
- Three consecutive runs followed: 438 px into the view (`scrollHeight` unchanged at 59,324), 4,240 px below
  (59,324 → 63,126), then 438 px into the view (63,126 unchanged).

Q1 from the bottom landed. Phase 1's nine jumps on v12.15's code all landed (DOM-REFERENCE, Gemini); all nine ran after
the turns had rendered [inferred].

### Root cause [measured, same context; code]

Computed live: each turn container (`div.conversation-container`, class `turn-content-visibility`) is
`content-visibility: auto` with `contain-intrinsic-size: auto 500px`, and the scroller (`infinite-scroller.chat-history`)
keeps `overflow-anchor: auto`. A turn that has not rendered since it paged in counts as an estimated 500 px. Gemini
keeps every loaded turn, so Navigate's fast path (`orbScrollToQuestion`) found Q32 mounted and ran one smooth
`scrollIntoView` that nothing checked. The glide renders every turn it passes, they take their real heights and
`scrollHeight` grows under it, so the destination fixed when the glide started no longer holds the target [inferred
from the measured heights; the Claude entry above is the same shape with heights that shrink]. The runs that landed
started with `scrollHeight` unchanged: the turns had already rendered.

### Solutions considered

- **Leave Gemini's jumps as they were** (Phase 1: 9 of 9 landed live). Rejected after this check: those nine ran after
  the turns had rendered.
- **Land through the Claude fix's core** (chosen): an instant write skips the turns between, so nothing renders under
  it, and every write is checked against the target re-located.

### Fix (v12.16, DEC-057)

- **`gmLandFar` → `orbLandFarIn`** (`095a66c`), the core `ciLandFar` uses (DEC-055): a far loaded question (outside
  the view extended by one viewport each way) lands through `ixLandOn`, with instant writes, re-located on every step
  by `_relocateQuestionElement`, within 8 px or capped at 4 writes, a toast when it cannot land. Near targets glide as
  before. Called from Navigate's fast path.
- **GitHub Codex's two P2s (PR #90):**
  - `61365d8`: a direct glide (Summary, the gallery, a plain message scroll) supersedes a Gemini landing in flight
    (`ciSupersedeLanding` bumps `_ixJumpToken`).
  - `5bcd18d`: a switch to another chat ends one (`stillValid` compares `location.pathname` with the path at the
    jump's start).
  - No gate check covers either; each was verified by `npm test` chromium 560/560 and the Gemini and far-jump gates.

### Results & verification

- **Gate** [Playwright page realm, headless, this Mac]: `check-gemini-history` H10. The mock's `cv` model gives a turn
  an estimated height until it comes within half a view, settled like the browser's, with anchoring on; H10 runs it at
  a 120 px estimate, below the live 500 px (DEC-057). Q32 from the top and Q1 from the bottom land. H10 fails on v12.15
  (Q32 4,520–5,024 px below the view) and on the mutant that turns `gmLandFar` off, and passes on chromium, firefox and
  webkit.
- **Live, `095a66c`** [Chrome + Tampermonkey, the owner's profile, visible tab, 2026-10-31; the tested build
  byte-identical to the commit]: Q32 from the top 2 of 2, Q1 from the bottom and Q16 from the top landed fully in view
  with one instant write each, `scrollHeight` unchanged, 8 turns still unrendered, no toast.
- **Live, the final build `5bcd18d`** (DEC-031): from a fresh load, Q32 from the top twice, Q1 from the bottom and Q16
  from the top landed fully in view, 8 turns still unrendered, `scrollHeight` unchanged.
- These are the agent's checks, not owner acceptance: owed on all three browsers (DEC-031).

---

## FIXED IN v12.14 — Claude answer bookmarks: no flags in project chats, labels by position, jumps failing (found 2026-10-23)

**Phase:** v12.12 acceptance; fixed in v12.14 (the answer-bookmark PR) | **Severity:** High — answers could not be
bookmarked in most long chats, and existing answer bookmarks were mislabelled and unreachable, on all three browsers
| **Status:** fixed in code and gated in the page realm; accepted by the owner on all three browsers (DEC-031:
steps 1–3 PASS everywhere; Chrome's and Firefox's steps 4–5 not reported)

### Symptom

The owner [measured, owner, Safari + Userscripts, Chrome + Tampermonkey, Firefox + Tampermonkey]:
- **v12.12 (2026-10-23), the 147-question chat:**
  - Answer flags only on the last ~3 answers in Safari and Firefox, none above them even after scrolling, and none at
    all in Chrome.
  - Labels "answer 1, 3, 2" for answers 49–51.
  - Safari: "Across a reload and in a second tab, DIFFERENT answers end up with the SAME label: two new, different
    answers bookmarked later also show as 'answer 3' and 'answer 1'. It looks like answers are keyed by on-screen
    position and collide or overwrite."
  - Every answer jump showed "That message is not currently rendered — scroll toward it and try again", even for an
    answer on screen.
  - Answer bookmarks survived a reload.
  - Firefox: "The last answer can be bookmarked but is labelled 'answer 3'."
  - Questions were right on all three browsers (questions 49 and 51 labelled correctly), and their jumps worked.
- **Console counts the owner ran, v12.12, the 147-question chat:**
  - Safari, after a hard reload: answers 2, answerFlags 2, oldClass 1 (inRows 0), decoyFlags 1. After scrolling up
    about 15 answers: answers 5, answerFlags 2, decoyFlags 1. Safari won the race once at load; answers mounted
    later got no flag. "oldClass 1, inRows 0" is Safari's own measurement that the old class sits outside the rows.
  - Firefox (v12.12 confirmed in the console), after a reload: answers 2, answerFlags 0, decoyFlags 1. After
    scrolling up: answers 7, answerFlags 0, decoyFlags 1. Firefox lost the race.

  The owner's first report had Firefox "same as Safari" (flags on the last ~3). The console run shows 0. Both are
  recorded; the outcome can differ from one load to the next [inferred].
- **Not reported:** two questions asked of the owner came back as unfilled templates twice, so they stay unanswered:
  how answers 49–51 got their flags (scrolling, a Navigate jump, a switch from another chat, a reload), and whether
  "flag" meant the hover flag or the orange one.
- **v12.13 (2026-10-24):**
  - Long chats (144, 30 and 20 questions): no answer flags at all.
  - Short chats: flags on the last ~3 answers; labels wrong ("answer 3" for answer 6 or 8), two answers both "answer
    1". But "clicking those bookmarks DOES jump to the right answer there (unlike long conversations, where answer
    jumps always failed)".
- A correction and its retraction, both the owner's, 2026-10-24.
  - **The correction:** "in non-project chats, once I scroll past the last ~3 answers, the older answers show NO flag
    on hover". Its chat-name and browser fields arrived unfilled ("[chat name(s)]", "[browser(s), or 'all three']"),
    so they are not reported. It asked for four things:
    1. reproduce in Chrome on a non-project chat with 8+ questions;
    2. fix it in this PR;
    3. gate the exact case, failing on v12.13;
    4. add a per-browser acceptance step.
  - **The retraction**, after re-testing: "as I scroll up, every answer shows a
  flag on hover, even the 1st and 11th answers"; "Project chat: no answer flags anywhere"; answer labels 1–4 (the
  position on screen), question labels right (Q1, Q140), in both kinds of chat. Decision: "No change to the plan:
  proceed with the fix and gate as approved, and drop the extra investigation I asked for". That dropped a planned
  Safari/Firefox console check of the flag's position.

### Diagnosis / root cause

Measured in Chrome's page realm, the owner's real profile, visible tab, v12.12 then v12.13 (2026-10-23/24):
- **No flags in project chats.** Answers are `[data-testid="assistant-message"]`. `getAIMessages` tries its selectors
  across the whole document and stops at the first that matches anything [code]; `.font-claude-response`, first in
  the list, now matches only the project's name link ("Tech", "Jobs", "ai-newsroom") in a zero-width side panel
  outside every row. So the only answer flag went on that hidden link. Answer flags: 0 at every scroll stop on the
  147-question chat (swept from 0.8 to 0.0, and 0.5), and 0 on the 20- and 37-question chats, checked at the bottom
  about 9 s after load. Every chat with 12+ questions among the owner's 60 most recent is in a project
  (the API's `project_uuid`; the sidebar's "Chats and tasks" list shows project chats too). A scan can still beat
  the link's render (about 58 ms after the rows), which is Safari's "won once at load".
  - **How the race works** [code]. Debounced scans run 500 ms after the last change to the page, and the link
    appearing restarts that timer. So only a scan that is not debounced can win: the 2 s start-up timer, the end of
    an index load or refetch, or `_ciScheduleRescan`.
  - **Why the won flags then vanish** [code]. Flags made in that window stay, through the attribute guard. But any
    removal (`_bmResetIconState`), and on Safari v12.13 every `acnWatch` call, rebuilt the flags from `getAIMessages`,
    which returned only the link, so the answer flags were wiped. On v12.12 in a project chat, removing any bookmark,
    from the panel's ✕ or by un-flagging anything, left the answers without flags for the rest of the page load. v12.14
    rebuilds them from the rows (A13).
  - **Tampermonkey on v12.12 vs v12.13** [inferred]. The only difference between the two builds is outside flag
    creation, so "tail flags in v12.12, none in v12.13" is the race's outcome in the live context, not a code change.
  - **Chrome lost it 2 of 2 times** [measured, Chrome page realm, v12.12, visible tab]:
    - On a reload: at +3025 ms, 2 answers mounted, 0 flagged; at +3081 ms the link and a question had flags, the
      answers none.
    - On a switch inside the app, from `7b4e5079` (9 questions, not in a project; its answer flags carried text
      hashes while the questions beside them had uuids) to `65dfa4f2`: answers mounted at 7103 ms with 0 flags, the
      link appeared at 7161 ms and was flagged at 7930 ms. Answer flags stayed at 0, also after scrolling up to rows
      289–293.

    The link sits inside `div.opacity-0` within `div.w-0`.
  - **The `!important` class variant is not the answers either.** `ciMessageNodeWithin` also accepts
    `.\!font-claude-response` (July's user-side class made exactly that move, `font-user-message` →
    `!font-user-message`). On rows 291–293 at load it counted 0 in the rows and 0 in the whole document, and the plain
    class 0 in the rows [measured, Chrome page realm, v12.12].
- **"Only the last ~3" in short chats.** Claude mounts about 5 rows at load even in a 4- or 8-question chat. Outside
  a project, every answer got its flag as it mounted, about 0.5 s later (the scan's debounce): rows 1, 3 and 5
  mounted at 52 ms, flagged at 562 ms, none lost.
- **Labels by position, jumps failing.** An answer got a uuid only if its rendered text equalled its payload text
  [code], and a rendered answer opens with an activity line the payload's text lacks. So its key was a text hash,
  its label the position among the answers mounted when its flag was made, and its jump only a search of what was
  mounted.
- **Why a jump to an answer on screen said "not currently rendered"** [code, v12.12]. For an answer record without
  a uuid, `orbScrollToBookmark` fails at every step:
  - Loop 1 is skipped: an 8-hex hash fails the uuid test.
  - Loop 2 can never match on Claude, because its ordinal is never -1.
  - Loop 3 matches only when the answer is among `getAIMessages()`'s results and its first 200 characters are
    unchanged. In a project chat that list is only the link.

  The index jump needs a uuid.
- **Nothing was overwritten** [code, v12.12]. The owner's hypothesis, "keyed by on-screen position and collide or
  overwrite", was wrong about the key and right about the label.
  - The key was `contentHash(first 200 rendered characters, -1)`, which does not depend on position, so two answers
    had different keys.
  - What collided was the label, `bm.msgIndex`: the answer's position among the mounted answers when its flag was
    made, captured in the click handler and stored. That is why it was identical across reloads and tabs.
  - `saveBookmark` filters by the record's random `bm_` id, so a label collision overwrote nothing.
  - The real loss paths were three: two answers with the same first 200 characters (the twins, below); the Safari
    cross-tab loss (v12.13); and a store that failed to parse being read as empty (v12.13).
- **The console's "all records carry a uuid"** skipped records with a `pendingHash`, which every such answer record
  has [code].
- **Twins.** A flag matched records by older text forms, so one of two answers with the same text lit, and its click
  deleted, the other's bookmark [code].
- **Not the streaming path** [code, v12.12]. The owner asked whether Chrome's SSE path was involved. Only four
  branches depend on the browser or manager:
  - the SSE tap: skipped on Firefox; Chrome patches `unsafeWindow.fetch`; Safari patches the content world's `fetch`;
  - the `unsafeWindow` choice;
  - `GM_info.scriptHandler`, which orders the transports;
  - `acnStoreIsAsync`, which picks the storage mode.

  Claude is `spa: false`, so the history hooks never run, and there is no user-agent check. The SSE handlers touch
  only the thinking and token counters, `acn_ctx_cache`, the usage timer and the context bar. They never touch
  message nodes, a `data-acn-*` attribute or bookmark state. The split between browsers came from the page (the
  race), not from a branch in the code.
- **When it started** [code + git history, read-only]:
  - **The selector half** broke on Claude's side between 2026-07-26 and 2026-10-23. On Jul 26,
    `.font-claude-response` matched 5 answers and `assistant-message` matched 0 (DOM-REFERENCE). The exact date is
    unknown.
  - **The text-identity half** dates from v12.0 (PR #58, `1a7f732`, 2026-07-28):
    - the `-1` key (`8cbb13e`);
    - the strict row route (`40119ff`);
    - the full-length confirmation (`d492df2`);
    - `pendingRow` (`dec355f`);
    - the label by mounted position (`09c6efd`).

    Two same-day rules there disagree: `1200a4b` anchors answer rows on a unique 120-character prefix because
    "rendered tool blocks and citations do not round-trip", and `d492df2` then requires full-length equality before
    the row route returns a uuid.
  - **The labels:** the index-based label for uuid records came in v12.1 (`983f329`, `8ee17c4`). The positional "A#"
    label dates from v10.5 (`f88b5af`).
  - **v12.10–v12.12 changed none of it.** `git log -L` over the 37 functions involved shows no commit after
    2026-07-29 (v12.1), except `ciIsClaudeChat`'s exact-origin check (`74c8811`).
  - **The owner recorded a pass on v12.0:** "Bookmark on an assistant ANSWER ✅ resolves" (Firefox + Tampermonkey,
    `0974cdd`). Which answer, and the label it showed, were not recorded.
  - **Why Safari showed it only from v12.12:** nothing persisted there before v12.12, and the index has loaded there
    only since v12.9.
  - **Why no test caught it:** no test bookmarked an answer, and the mock's answers used `.font-claude-response`
    with text identical to the payload.

Why the owner's correction did not reproduce, recorded because it is a measurement-context lesson: the flag sits at
the answer's top-right corner and shows only on hover. In "Apple account sign-in from unknown location" (11 questions,
no project; Chrome + Tampermonkey, v12.13, window 1214×727), every answer is 600–900 px tall, and hovering an answer
that filled the window showed nothing on screen while its flag was at opacity 1, 167 px above the window.
- At load, rows 17–21 were mounted. The three answers' flags sat at y = −2193, −1203 and −276, all above the window:
  the last answer was 780 px tall with its top at −280. So even at the bottom of the chat, no answer flag was on
  screen.
- With an answer's top on screen (row 13, y = 303), hovering gave opacity 1, and `elementFromPoint` hit the flag. It
  is a faint ⚑: a 30% black square with a 50% white glyph, at the top-right, beside the orange navigator button.
- Questions use the same placement, but they are short, so their corner is nearly always on screen. The first Phase 1 measurement
counted flag elements in the page, which is not what the owner sees; the hover check and the owner's re-test agree
that the flags are there. Logged: ROADMAP 14.

### Solutions considered

The design alternatives are in DEC-051; this is the order the thinking went in.
- **First hypothesis: the project link explains every long chat.** The owner reported their 30- and 20-question chats
  as outside a project, which the decoy could not explain. Measured instead of argued: the API's `project_uuid` put
  every chat with 12+ questions in a project, and the decoy's text was the project's name. The sidebar's "Chats and
  tasks" list, which shows project chats too, explains the impression.
- **Reorder `getAIMessages` (testid first).** It would have flagged answers, but still by a document-wide first match,
  and five other readers depend on that chain without their own measurement. Rejected; logged (ROADMAP 14).
- **Teach `ciMessageNodeWithin` the testid.** The obvious one-line fix, rejected because that function feeds the
  staleness check: every answer with an activity line would mismatch its payload and refetch the index per window.
  The gate's mutant M9 shows exactly that (A6 fails).
- **Strip the activity line and keep matching text.** The line is truncated and often doubled on screen while the
  payload holds the full summary in thinking blocks, so any rule would be inference. Position is measured (53 row
  observations, 0 mismatches), so identity moved to position.
- **Place each row by the stop_reason predicate (`_ciRenderable[row]`).** Simple and right on the owner's chats, but
  one entry the predicate misjudges shifts every later answer by one, persisted. It may only refuse; the gate's R2
  puts a never-rendered completed entry on the path, and mutant M12 (predicate alone) fails A28.
- **A sticky flag for tall answers** (proposed when the owner first reported "no flag on hover"; the measurement
  showed the flag above the window). Dropped when the owner's re-test found every flag; logged as a placement note.
- **What review changed, with a check for each:**
  - the proof's write decided on the page's copy → decided on the stored list at the write (A27, in one tab);
  - the proof pass gated on the mounted rows only → also on their texts and the stored records (A33);
  - an unplaced flag's identity without its row → with its row (A30);
  - a click trusting the identity its flag was drawn with → checked against the node now (A29, A31).
- **What review changed with no check that fails without it** (DEC-051, Gates; code reading, not run as mutants):
  - a neighbouring question past the snapshot as evidence → refused (a repeated prompt matched the OLD entry,
    reproduced in node);
  - a jump accepting any landing → only an answer, and never a target that does not render or is not an answer;
  - a refresh kept after its bookmark was removed → dropped;
  - `ciInvalidate` → clears the refresh request, the memo and the proof gate's copy.

### Fix (v12.14)

- A row-scoped answer finder (`ciAnswerNodeInRow`) and `ciAnswerMap`, which places each mounted answer row on its
  path entry from the rows around it, never from text (DEC-051).
- Answer flags and bookmarks key to that uuid. The label is "Answer to Q#n"; "A#?" for a record not bound.
- Existing answer records bind on proof (`_bmProveAnswers`): their own row mounted and placed, and its text
  reproducing their hash. A record made on the project link never does: "A#?", deletable, with a toast that says it
  cannot be matched.
- A bookmark on an answer the index does not hold yet (fetched mid-stream) asks for one refetch through the scan's
  refetch path; the record binds when it lands.
- The status line counts every record without a uuid. A Claude answer's flag matches only its own message.

### Results & verification

- **Page realm** (Playwright, headless, this Mac; the virtualizing mock with the October markup, the project link and
  the activity line): `probes/check-answer-bookmarks.js`, 36 checks. v12.13 fails 28, the [new] ones: answer uuids,
  labels (panel, Korean, before the index lands, export), an off-screen jump, the project chat, a wrong stop_reason predicate, binding, a second record of one
  answer, the twin, recycled nodes, the status line, the mid-stream answer. The guards
  pass on both builds, among them the refetch count while scrolling across windows (1 fetch, no "out of sync"
  line). Eighteen targeted mutants, each caught by its named check. Final runs: CHANGELOG 12.14.
- **Real browsers** [measured, owner, 2026-10-24] (DEC-031 has the itemized results): on Safari, Chrome and Firefox,
  every answer shows a flag on hover in project and non-project chats, bookmarks read "Answer to Q#n" and jumps from
  far away land. On Safari, the existing answer bookmarks in the 147-question project chat all showed "A#?" (why each one
  did not bind was not measured), and one in a short non-project chat bound by proof to "Answer to Q#4".

---

## FIXED IN v12.15 (MERGED, PR #88), CHECKED LIVE IN CHROME, OWNER ACCEPTANCE PENDING — Claude refetches the whole conversation while you only scroll: the question side (found 2026-10-23)

**Phase:** v12.12 acceptance; fixed in v12.15, part C | **Severity:** Medium — a full re-download (about 3.3 MB on a
long chat, measured in July) for each distinct set of mismatching mounted questions, per page load, and again for a
set whose download the user scrolled away from | **Status:** fixed in code and gated on mocks (Playwright page
realm). Checked live in Chrome + Tampermonkey before the PR (the owner's profile, 2026-10-25, the 147-question chat,
one run, and again on the final build `12ad0a6`): scrolling from the bottom to the top in 202 steps printed no
"index out of sync" line. Merged 2026-10-31 as `6baac2e` on the owner's OK, before their acceptance (a waiver, DEC-031); owner acceptance on all three browsers pending. Fix: "Fix (v12.15,
part C)" below, DEC-054

### Symptom

"[ACN] index out of sync with DOM (new message, edit, or regenerate) — refetching" while only scrolling: 3 times in
Firefox and 2 in Safari on the 147-question chat [measured, owner, v12.12]; once in Chrome on v12.12 and 3 times in
one page load on v12.13 [measured, Chrome page realm, 2026-10-23/24].
- **Chrome, v12.12, visible tab, the 147-question chat:** while only scrolling, there was exactly one refetch, when
  question row 290 mounted. Scrolling back past it caused no second refetch. The owner's 3 (Firefox) and 2 (Safari)
  then mean several such questions in the range scrolled, or scrolling on during a download [inferred].
- **The owner's rule:** "If it's the same cause (rendered answers not matching the payload), fix it in PR #84; if
  not, log it." Verdict: not the same cause. It is rendered questions, not answers, so it was logged for the third PR (now v12.15, part C).
  It is the same family, though (rendered text against payload text), and likely the same Claude markup change.

### Diagnosis

- Not answers: no row holds `.font-claude-response`, so `ciMessageNodeWithin` returns the row and the staleness
  check skips every answer row [code + measured, Chrome]. The `!important` variant `.\!font-claude-response` counts
  0 too (rows 291–293, and the whole document) [measured, Chrome, v12.12]. Safari and Firefox reported the old class
  outside the rows as well (the owner's "inRows 0").
- **The other paths that print the line, ruled out** (v12.12):
  - `ixScan`'s line reads "(new message, edit or branch)", not the owner's "(new message, edit, or regenerate)", and
    it never runs on Claude [code + the owner's quoted text].
  - `_ciNeedsResync` cannot fire here: a provisional entry needs a question row at or past `_ciRenderable.length`,
    which is 294, and `aria-setsize` is 294. This was measured in Chrome only. The one way in is a short first
    `ciTotalRows()` read, which would also print "renderable-entry predicate disagrees" and add duplicate entries to
    Navigate. Neither was reported [inferred].
  - Firefox once showed the predicate off by two, 294 predicted against `aria-setsize` 296, with the anchor fallback
    holding (TROUBLESHOOTING, "Re-confirmed same day on the round-5 head `ce26aa6`", 2026-07-31). If that comes back,
    a tail question that cannot text-anchor would refetch every cooldown with no consumption at all [inferred].
  - Two cheap checks the owner could make: does the line repeat while the page is idle, and did "predicate
    disagrees" appear?
- The edited-question branch ('e') of `_ciAssistantStale` compares each mounted question's full rendered text with
  its payload text [code]. Claude now renders a multi-line question as separate blocks; the page's text loses the list
  numbers (CSS draws them) and the breaks between blocks, while the payload keeps both. Row 290 of the 147-question
  chat (8 `<p>`, 18 `<li>`, 2 `<ol>`) differs from its payload by exactly the 8 numbers and the block whitespace
  [measured, Chrome, v12.12]; single-paragraph questions match exactly.
  - Row 290's numbers: after normalization the payload is 2825 characters and the page 2777. The two are not equal
    after dropping the 8 list numbers alone, and equal once all whitespace is ignored too. The row has a "Show more"
    button, yet the `user-message` node's `textContent` holds the whole question, so collapsing does not truncate
    it. Its flag kept a uuid (the first difference is at character 282).
  - **Which markup mismatches** [code; inferred beyond row 290]:
    - blank-line paragraphs rendered as separate `<p>`s (`_cleanText` puts no separator between blocks);
    - lists (numbered ones lose their CSS numbers);
    - code fences, headings, quotes, tables (`|` is not flattened), `<br>`;
    - backslash escapes, `&amp;`, `<https://…>` autolinks;
    - text the renderer adds inside the node (a code-block label, a non-sr-only button, file-chip names).

    `_mdFlatten` evens out only inline markers, `[label](url)`, fence markers and a leading `-` or whitespace. A
    question that is only an attachment or a paste (`textSource` `'attachment'` or `'files'`) is skipped. Every one
    of these is deterministic, so a refetch brings the same payload and the mismatch is permanent.
  - **Two causes not ruled out** [inferred]:
    - The page could show a different branch from the payload's `current_leaf`. Then every question after the fork
      would mismatch, with the first difference near 0. Row 290's difference at 282, on a block boundary, rules this
      out for that row only.
    - Transient or hover-only nodes inside `user-message` (an edit control, a toggle) could enter the text. They
      would give a signature that is never consumed.
- A signature is consumed only when it survives its own refetch, so each distinct set of mismatching mounted
  questions refetches once per page load, at most one per 15 s [code].
  - **The signature:** it lists only the mounted questions that mismatch (`'e' + row + ':' + length + ':' + hash`);
    matching neighbours add nothing. So one mismatching question gives the same signature in every window. A first
    draft of this analysis said "once per window"; the verifier corrected it to "the same mismatching set".
  - **Timing** [code; v12.12]:
    - The second scan the stability rule needs usually comes from our own icon injection, about 1 s after scrolling
      stops [inferred].
    - A signature whose download the user scrolled away from is never consumed, so coming back to it refetches
      again.
    - The pending signature can be overwritten while a load is in flight.
    - A consumed signature returns early without updating `_ciLastAsstMismatch`. So coming back to an unconsumed
      signature, through windows already consumed, fires on the first scan.
    - `_ciScheduleRescan` fires a refetch when the cooldown ends even with no further change, so one can land while
      the user is reading.
    - A successful first load never stamps `_ciLastRefetchAt` (it starts at 0). So a mismatching question in the
      bottom window costs a second download about 1 s after "conversation index ready".
  - **History:** one refetch per distinct window signature was understood when this was designed. `ed97715`'s commit
    message says "512 comfortably exceeds the number of distinct window signatures a long conversation produces". Only
    re-triggering on a revisited window was treated as a defect then (`bb2d112`, `c92b539`). No earlier report of
    refetches while scrolling exists in the repo.
- Each refetch also [code]:
  - resets row anchors;
  - cancels a Navigate jump in flight, silently (`superseded`, no toast);
  - marks an open Summary out of date, so its jumps say "regenerate it to jump";
  - reruns the bookmark repair pass;
  - clears the text map and bumps the index generation, so open Navigate, Search and Bookmarks lists rebuild;
  - drops the Summary cache;
  - re-baselines `_sseThinkAtIndex`;
  - rewrites the org cache to GM storage, with the same value.

  The parse runs on the main thread, so scrolling may stutter [inferred].
- **The question-identity risk:** a question whose mismatch starts within its first 200 characters would lose its
  uuid and get a positional bookmark [code; inferred, not observed]. Row 290's starts at character 282.
  - **Observed live since** [measured live, Chrome + Tampermonkey page realm, the owner's profile, v12.14, the
    147-question chat `65dfa4f2`, at rest, 2026-10-24]: v12.14's compare (`_cleanText`, `_mdFlatten`,
    `_normalizeFull` ported, our flags excluded) failed for 31 of the 129 questions compared, and 27 of those first
    differ within 200 characters (the earliest at character 9). Ignoring whitespace fixes 20, list numbers 2 more; 9
    still differ by 1–36 characters. The risk is real, not hypothetical. Both records stand: the row-290 measurement
    (v12.12) did not reach it; the chat-wide one did.
- v12.14's answer placement uses the same question match (`ciMatchRowToPath`), so an answer next to such a question
  is placed only by other routes (DEC-051 residuals).
- **Why the suite never saw it:** the only refetch guard in the tests measures an idle page (36 s, no clicks, no
  scrolling: `tests/test-all-platforms.js`). Every mock question is one `<p>` holding exactly its payload text, so the
  `'e'` branch never fires there. A6 passes on v12.13 for the same reason. This is the static-mock blind spot. The
  v12.15 part C needs a multi-block question fixture and a refetch count while scrolling across windows.
- **Comments that disagree with the code** (v12.12; log, not fixed):
  - "resynced exactly once" above `_ciPendingResyncSig`: since `c92b539` it only moves the signature to awaiting.
  - "a permanent mismatch is resynced once and left alone": true per signature, not per question.
  - The regenerate-detection comment in `_ciNeedsResync`'s neighbourhood describes a check that never runs on the
    live DOM (the next entry).

### Options for v12.15, part C (none verified)

- (a) Leave `ciMessageNodeWithin` alone (v12.14 did): no new refetch source, and regenerate detection stays dead.
- (b) Strip the activity-line subtree before reading answer text. This needs a measured selector. It must also live
  in the reader the refetch path uses: `_ciAssistantStale` and `ciMatchRowToPath` read rows through
  `_readMessageText`, while bookmarks and Search use `_readAIText`.
- (c) Consume per-row tokens instead of whole signatures. A permanent mismatch would then cost one refetch per
  mismatching row, up to K for K such questions, not one per session.
- Reviving the answer branches also hits three more [code]:
  - the long-answer token (its 120-character prefix fails on the activity line);
  - the `'g'` suffix probe (the last 80 characters, for every non-tool answer of 150+ characters);
  - the growth disjunct, which has no `toolChars` guard.

  Each would add signatures for answers ending in lists or tables, and for tool output.
- A design aid: put the signature's kind (`e`, `g`, `s`, `o` or provisional) in the "out of sync" line, so a user's
  log says which branch fired.

### Fix (v12.15, part C; DEC-054)

The per-question measurement below was run (2026-10-24, the observation above) and found more than block
whitespace: 9 questions differ beyond whitespace and list numbers. It also found that every row carries its
message's uuid on a descendant `[data-turn-key]` (294 of 294 rows, same context), which DEC-023 had recorded as absent
in July (both findings: DEC-023's addendum). So the comparison was not reworked; identity moved off text:
- question and answer rows are identified by their key, cross-checked against position where it is trusted; rows
  without a usable key keep v12.14's text identity;
- the staleness check treats a row whose id is on the path, on an entry that renders, as known whatever its text, so
  a multi-block question no longer looks edited;
- one `[ACN] turn keys: …` counts line per index load, and the "out of sync" line now ends with the signature kinds.

**Verified on mocks only** [measured, Playwright page realm, headless, GM stubbed, this Mac]:
`probes/check-claude-turnkeys.js` G1, a sweep over early and late multi-block questions plus one whose renderer adds
text: 1 fetch, no "out of sync" line on this build (chromium ×3, firefox ×1, webkit ×1); 3 fetches on v12.14
(chromium ×1). G2: 13 of 13 multi-block flags carry their uuid (v12.14: 8 hashes). Live acceptance: a slow sweep of
the 147-question chat with no "index out of sync … refetching" line (v12.14 printed 2) is in the PR's steps; results
go to DEC-031.

### Owed

The fix belongs with v12.15, part C: one measurement per mounted question (block count, the comparison at its path
position) before choosing how the comparison should read blocks. *Run 2026-10-24; see the fix above.*
- **The method, and its traps** (from the investigation's verifier):
  - Run the comparison in the page realm with the userscript disabled, or port `_cleanText`'s exclusions
    (`[data-acn-bookmark]`, `.sr-only`, `[class*=sr-only]`, `.cdk-visually-hidden`). With the script loaded and no
    exclusions, every flagged question appears to mismatch.
  - Also count `.font-claude-response, .\!font-claude-response` in each answer row.
  - The DOM is read at rest, so hover-only nodes are missed.
  - Each run downloads the conversation again, about 3.3 MB.
  - A snippet that ports `_cleanText`, `_mdFlatten`, `_normalizeFull`, FNV-1a and the `'e'` signature, and prints
    each mounted question's match, lengths, first difference and tags, was written during the investigation. Rebuild
    it from those functions, and drop its 50-character text columns if the chat content is a concern.
- **What confirms the cause:**
  - every "refetching" line coincides with a non-empty window signature;
  - windows with an empty signature never log;
  - the first difference sits at a block boundary, at list numbers or at added text, and the node has 2 or more
    block children;
  - no "predicate disagrees" warning.

  Check the tail rows too: if one mismatches, every window is a candidate.
- **Comparing counts on v12.14** [inferred]: v12.14 adds answer-flag changes to project chats that v12.13 never
  made. That shifts the 500 ms debounce and the two-scan rule. On Safari a proof write can also fire `acnWatch` →
  `_bmResetIconState` → another scan. So refetch counts on v12.14 are not directly comparable with the v12.12 and
  v12.13 baselines: compare project chat with project chat, on the same build.

---

## FIXED IN v12.15 (MERGED, PR #88) ON MOCKS, LIVE ACCEPTANCE PENDING — Claude: a regenerated or late answer no longer triggers a resync (found 2026-10-23)

**Phase:** v12.12 acceptance; fixed in v12.15, part C | **Severity:** Medium — Search, Summary and Export keep the
old answer until the next prompt [inferred] | **Status:** fixed in code and gated on mocks (Playwright page realm);
merged 2026-10-31 as `6baac2e` on the owner's OK, before their acceptance (a waiver, DEC-031); live acceptance pending (the owner's optional regenerate step). Fix: the paragraph at the end of this entry,
DEC-054

The answer branches of `_ciAssistantStale` ('g', 's', 'o') reach answers only through `ciMessageNodeWithin`, which
looks for `.font-claude-response`; no row holds it any more, so it returns the row and every answer row is skipped
[code + measured, Chrome page realm, 2026-10-23]. A regenerated answer, or an answer the index fetched mid-stream,
no longer triggers a refetch. The branches came from v12.0's review rounds: `_ciAssistantStale` in `9539390`,
`'s'` in `0c591c7`, `'g'` in `09c6efd`, the suffix probe in `b90e545` and `'o'` in `82a437d`. Search, Summary and
Export then stay on the old answer until the next prompt [inferred]. v12.14 leaves this alone on purpose (DEC-051): reading `assistant-message` there
compares rendered answers, whose activity line never matches the payload, and refetches every window (the gate's
mutant M9). It covers the one case bookmarks need: a click on an answer the index does not hold yet asks for one
refetch.

**Fix (v12.15, part C; DEC-054).** The answer text is still never compared with the payload. Instead the staleness
check reads each row's `data-turn-key`: an id not on the path (`'k'`: a regenerate, an edit, a branch switch, a
just-sent turn) or on it without a `stop_reason` (`'p'`: the index was fetched mid-stream) signals, deferred while the
row's `data-perf-row-streaming` is "true". **Verified on mocks only** [measured, Playwright page realm, headless, GM
stubbed, chromium ×3, firefox ×1, webkit ×1]: `check-claude-turnkeys` G3, a regenerate (the key changing at the
start, at the end, and with no perf attributes) resyncs exactly once, after the stream (v12.14: never); G4, no fetch
while streaming; G5, a late answer resyncs and its flag carries its uuid. **Unmeasured live:** when a regenerate
changes the row's key (at the start or at the end of the stream; ROADMAP 14, C-O1) and whether
`data-perf-row-streaming` stays "true" through thinking and tool phases. The PR's acceptance suggests a throwaway
chat for this.

---

## FIXED IN v12.13 — Safari: a second tab erased the first tab's bookmarks, in any conversation (found 2026-10-24)

**Phase:** v12.12 acceptance; fixed in v12.13 (the cross-tab PR) | **Severity:** High — data loss on one of the
three equal-priority runtimes (DEC-047), across every conversation | **Status:** fixed in code and gated in the page
realm; C0 passed on all three managers; merged as `b96ec7b` after the owner's acceptance: step 1 (the two-tab
test) passed on all three browsers, steps 2–7 not reported (a waiver, DEC-031)

### Symptom

The owner's two-tab test on Safari + Userscripts, v12.12 [measured, owner, 2026-10-24]: both tabs loaded, on
different conversations; a question bookmarked in tab A, a different question in tab B; tab A reloaded. **Tab A's
bookmark was gone.**

### Diagnosis / root cause [code]

Every bookmark of every conversation is one GM value, `acn-bookmarks-v1`. On Safari, v12.12 reads the six GM keys
once at startup into a copy (DEC-049) and each save wrote that copy, plus its one change, back. Tab B's copy was
taken before tab A's bookmark existed, so B's save wrote a store without it. The same shape held for the other
collections: saved commands, button positions per platform, and the context cache. DEC-049 and ROADMAP 0d had logged
this as "two tabs are last-write-wins per key", a known limit; per key, that is data loss in every conversation.

One more defect on the same path, on every runtime [code]: `getBookmarks` returns `{}` when the stored value does
not parse, so the next save wrote a store holding one bookmark over everything stored (gated by G8 and G9, which
v12.12 fails).

### Solutions considered

- **Refresh the copy before each save, then write the copy.** Rejected: on Safari the refresh is a round trip, so a
  second save in the meantime races it, and the loss comes back inside one tab.
- **Merge this tab's copy with what is stored.** Rejected: without a base version a record missing on one side
  cannot be told apart as deleted here or added there.
- **Apply one change to what is stored: chosen** (DEC-050), with a queue per key on Safari so each write follows the
  read before it. Other alternatives: DEC-050.

### Fix (v12.13)

- `acnUpdateValue(key, def, valid, apply)`: Tampermonkey reads with `GM_getValue` right before `GM_setValue`, as
  every caller already did; Safari applies the change to the page's copy at once, then, one step at a time per key,
  re-reads with `GM.getValue`, applies every change not yet stored and writes, and refreshes the copy from what is
  stored. A failed or unanswered (5 s) step keeps its changes for the next save.
- Bookmarks merge by record id (an update never revives a record another tab deleted; Clear all removes, by id, the
  records the panel drew), commands by id, positions by platform, the context cache by conversation. `acn-settings` and the
  org cache stay last-write-wins (the owner's call).
- A stored value that cannot be read is never saved over: one console line and a toast ("Not saved: the stored data
  could not be read") per key per page, and the bookmark flag does not turn on.

### Results & verification

- **Page realm** (Playwright, headless, this Mac, stubbed storage): `check-gm-storage` G7–G32. v12.12 fails G7 (the
  owner's test: only conversation B is stored afterwards), G8 and G9 (the unreadable value is replaced), G11, G12,
  G14–G18 (G17: B's removal erases A's bookmark; G18: a removed bookmark comes back), G22, G25, G26, G29 and
  G30; v12.13 passes all thirty-two. The guards (G10, G13, G19–G21, G23, G24, G27, G28, G31, G32) pass on both; the builds before each review round fail the
  checks that round added (DEC-050), and a build whose save steps can overlap fails G13. Residual limits: DEC-050.
  Final runs: CHANGELOG 12.13.
- **The measurement the fix depends on:** C0 (`probes/cross-tab-gm-check.user.js`): does a read in one tab return
  what another open tab wrote since it loaded? **PASS on all three** [measured, owner, real browsers, 2026-10-24]:
  Safari + Userscripts 4.8.6 (`GM.getValue`), Chrome + Tampermonkey 5.5.1 and Firefox + Tampermonkey 5.5.0
  (`GM_getValue`, and `GM.getValue` the same). The lines: DEC-050.
- **Real browsers** (DEC-031): step 1, the owner's two-tab test on different conversations, **PASS** on Safari +
  Userscripts, Chrome + Tampermonkey and Firefox + Tampermonkey [measured, owner, v12.13, 2026-10-24]. Steps 2–7: not
  reported (a waiver).

---

## RESOLVED IN v12.12 — Safari + Userscripts: Plan usage unavailable, and nothing kept in GM storage persisted (found 2026-10-22)

**Phase:** v12.9–v12.11 acceptance; fixed in v12.12 (PR #82, merged as `2b7e8d1`) | **Severity:** Medium —
features missing on one of the three equal-priority runtimes (DEC-047); no data lost, since nothing was ever
stored | **Status:** Resolved. The owner's live-test summary after the merge (2026-10-23) says everything built
here works; the itemized results are to come (DEC-031, the only place they are kept). A separate bookmark issue
the owner noticed is not this entry: it comes in the next session's prompt

### Symptom

- **Plan usage:** on Safari the panel always read "Usage data unavailable", while Chrome and Firefox showed real
  numbers [measured: owner, the v12.10 and v12.11 acceptances, DEC-031].
- **GM storage:** bookmarks gone after a reload, saved /commands never kept, button positions reset, and the
  language and platform toggles unable to change, so the panels stayed in English [inferred in v12.9 from
  Userscripts' source and this script's code (ROADMAP 0d); never observed as such by a user].

### Diagnosis / root cause

Both are the quiet face of Layer 3 (CLAUDE.md): the manager withholds something the code relies on, and nothing
crashes.

1. **Usage [code; measured].** `fetchClaudeUsage` sent both of its requests, the org list and the usage request,
   through `GM_xmlhttpRequest` only. Userscripts' `GM_xmlhttpRequest` does not carry the claude.ai session: in
   v12.8 it got 403 from every org (the v12.9 entry below). v12.9 gave the index a second transport and left usage
   off it on purpose: usage carries DEC-044's ordering rules, and v12.9's spec was index-only. The owner's B0
   probe (2026-10-23, Userscripts 4.8.6) measured the missing piece: a content-world
   `fetch('/api/organizations/<org>/usage', {credentials: 'include'})` answers **200, `application/json`**.
2. **Storage [code; measured].** All six GM keys were read and written with the synchronous `GM_getValue` /
   `GM_setValue`. B0: both are `typeof 'undefined'` under Userscripts 4.8.6, despite their `@grant` lines, while
   `GM.getValue` / `GM.setValue` are functions that round-trip a value and persist it across reloads. Every call
   site was try/caught, so each read returned its default and each write vanished, without a word. `acn-settings`
   is re-read on every `i18n()` call, so the language could never change at all.

### Solutions considered

Usage:
- **Keep usage on GM, with the honest "unavailable" state** (v12.8–v12.11). Rejected: Safari carries equal
  priority (DEC-047).
- **Switch usage wholesale to `fetch`.** Rejected for the index's reason (DEC-045): it trades Tampermonkey's proven
  GM path for one never measured in its sandbox.
- **Put it on the existing ladder, `ciLadderGet`: chosen.** The hypothesis: the ladder's rule (a refusal, or a
  transport that cannot run, hands the request to the other transport) is exactly Safari's case, and B0 had
  measured the `fetch` leg. Two constraints: DEC-044's rules had to survive the move, and the ladder could not be
  restructured, since its mutation tooling anchors on its exact code. Its builder still builds every mutant it
  built on main (42 of 42; M08, M09, M21 and M34 have been broken since v12.10).

Storage:
- **Move the GM keys to `localStorage`**, which ROADMAP 0d listed. Not chosen: the owner's spec asked for the async
  GM path, and for the README's wording, the userscript manager's storage and not the site's, to keep holding.
- **Make every read site async.** Rejected: every read is synchronous today (`i18n()` reads settings for each
  string), so it would restructure most features.
- **Preload the six keys into memory at startup, then run: chosen**, as the spec designed it. How startup is
  deferred, what a failed load does and how writes are ordered, with the variants rejected for each: DEC-049.

### Fix

- **B1:** both usage requests go through `ciLadderGet`, with DEC-044's rules kept (DEC-044, v12.12 addendum).
  `maybeRefreshUsage` now requires the exact origin, `https://claude.ai`.
- **B2:** `acnGetValue` / `acnSetValue` for the six keys. Where only the async API exists, `acnMain` loads them
  through `GM.getValue` and then runs again with them in memory (DEC-049). `@grant GM.getValue` / `GM.setValue`
  added. Tampermonkey's path calls `GM_getValue` / `GM_setValue` exactly as before.
- **Found and fixed in review:** a pre-existing no-cookie org-list race (`_usageOrgListSeq`), and two writes of one
  key landing out of order (the newest is rewritten).

### Results & verification

- **Page realm** (Playwright, headless, this Mac; transports and storage stubbed):
  - `check-usage-state` U11 (gmxhr 403, fetch 200: bars), U11b (no cookie, every GM request refused: the org list
    and usage come through fetch) and U12 (a look-alike host: no usage request). They fail on v12.11 (Chromium; U11
    and U12 also on Firefox) and pass on v12.12 on all three engines.
  - `check-gm-storage` G1–G6: v12.11 fails G1, G2, G4 and G5 (Chromium; it was run before G6 existed, so G6 was
    not run on it); v12.12 passes all six on all three engines. Single mutants: no rewrite fails G6 only, and a 1.5 s load bound fails G4 only.
  - The final run and the review: CHANGELOG 12.12.
- **Real Safari: owed** (DEC-031).
- **Remaining, logged in ROADMAP 0d:** the SSE half of the exact-origin gap; no gate for the cross-org stale-response
  drop; the usage requests now share the fetch transport's caps with the index; two tabs are last-write-wins.

---

## RESOLVED — Claude's turn-counter dots freeze at a stale count: 0 or the 1–4 mounted turns (found 2026-10-23)

**Phase:** v12.10 acceptance on Safari + Userscripts | **Severity:** Medium — a wrong indicator, no data loss |
**Status:** Fixed in **v12.11 (PR #81)**, below. Owner acceptance on Safari, Chrome and Firefox: DEC-031, the only
place it is kept. **Not a v12.10 regression.**

Labels: **[code]** read from the source; **[inferred]** reasoned from code or earlier docs, not measured;
**[measured]** observed. Until PR #81 nothing here was reproduced in a browser by an agent; its gate
(`probes/check-turn-counter.js`) is the first reproduction, in Playwright's page realm.

### Symptom (the owner, real Safari + Userscripts, v12.10, 2026-10-23) [measured]

- The Claude index is fine: 144 questions listed; jumps first ↔ last work.
- The turn-counter dots are wrong intermittently, on many conversations (21, 33, 37 and 144 questions):
  - arriving via the sidebar: almost always wrong, 1–4 green dots or none;
  - hard reload: usually right (the full green → yellow → red spread on 144), but one reload showed no dots.
    Once "no dots" persisted through a panel close/reopen and a reload; the next reload plus a reopen was right.
- Chrome + Tampermonkey and Firefox + Tampermonkey: the dots were always right on v12.10.
- v12.9 on Safari: one correct spread observed, too little to call either way.

### What feeds the dots

- The dots are `_turnCounter.turnsSinceCompact`, at most 40 (`_renderTurnDots`). With no compaction data a
  dot's colour is its position out of 40: about 28 green, 6 yellow, 6 red. So 144 questions show the full
  spread and 21 show 21 green [code]. *That is the colouring through v12.15. Since v12.16 (DEC-056, `0139896`,
  the owner's request) a Claude dot takes its colour from the context meter instead: dot i is the meter's share ×
  (i+1) / the dots drawn, with the bar's 70% and 85% thresholds, so none is redder than the meter. Other platforms
  keep the positional colours [code].* *Since v12.18 (DEC-060): Claude's dots follow the context since the last
  summary (gate M11c); ChatGPT's follow its meter when a plan and mode give a window, and stay positional otherwise;
  Gemini's and Perplexity's are coloured by the estimated size up to each question against 1M (70%, 85%). With no
  ready index on ChatGPT or Perplexity, the dots stay positional and the meter says it counts the questions only.*
- **The only input is `_questions.length`.** `updateTurnCounter()` keeps the highest value seen; a lower count
  resets it [code]. Once the index is ready, `_questions` is the whole list (144); before that, the DOM scan's
  mounted turns, about 1–5 on Claude [code].
- **SSE** gives the counter no count. `message_delta` and `message_stop` only redraw [code].
- **`acn_ctx_cache`** feeds only the context bar's thinking tokens and its "(last known)" label [code].
- **Updated** only in `orbOnScanComplete()`, after each scan. **Reset** on Claude by `ciInvalidate()` when a scan
  sees the conversation changed, and by the "count dropped" rule [code]. The history hooks also reset it, but
  they are installed only on `spa: true` platforms, and Claude is `spa: false` (line 278; the block is guarded by
  `if (platform.spa)`, line 5562 in v12.11) [code].
- **Drawn** only by `orbUpdateContextBar()`. In v12.10 it ran at the end of `orbPopulateNavigate()`'s rebuild
  (the early returns skipped it) and on the two SSE events [code]. v12.11 adds the empty-list return and the
  guarded unchanged-list return (Fix, below) [code].

### Diagnosis

- **The dots are drawn one scan late.** `orbOnScanComplete()` calls `orbPopulateNavigate()`, which draws the
  dots, **before** `updateTurnCounter()` [code].
- **And then never redrawn.** `orbPopulateNavigate()` returns early when the list's fingerprint is unchanged and
  the list has rows, and also on an empty list. Both returns skip `orbUpdateContextBar()` [code]. After the scan
  in which the index lands, the fingerprint stops changing, so the dots freeze at the count from before it
  landed: **0** right after a reset, or **1–4** after a DOM scan of the mounted turns [code].
- **A close/reopen does not help.** `orbOpenPanel` → `orbPopulateNavigate` returns early on the same fingerprint
  [code].
- **The mechanism is the same on every browser [code].** On Claude nothing closes the panel on navigation in
  any browser: the history hooks are not installed (`spa: false`), and the only other `orbClosePanel()` callers
  are the drag handler and explicit panel actions. So in every browser the panel can stay open across a sidebar
  switch, the reset happens inside the next scan through `ciInvalidate()`, and the late draw can freeze at 0 or
  1–4. The reload cases need the panel opened before the index lands [inferred].
- **Why it shows on Safari and not on Chrome or Firefox is UNEXPLAINED.** Candidates, none measured: the timing
  of the index's arrival relative to scans and to the panel being opened (Safari's index goes through `fetch`
  first; Userscripts' injection timing differs) [inferred]; Chrome also redraws the dots after every streamed
  reply [code], but Firefox gets no SSE either, so that cannot explain Firefox [inferred]. PR A's gate and the
  owner's acceptance on all three browsers will show whether the fix covers it.
- **Corrected 2026-10-23 (GitHub Codex, PR #79).** The first version of this entry said the `pushState` /
  `popstate` hooks close the panel on Chrome and Firefox and do not reach the page on Safari, which would make
  the bug Safari-only. That was an inference from code read without checking Claude's `spa` flag: on Claude the
  hooks are never installed, so the distinction does not exist.
- **Corrected again 2026-10-23 (PR #81).** PR A's spec still carried that first premise ("the history hooks
  close the panel on Chrome and Firefox"). **No hook closes the panel on Claude or on ChatGPT, in any
  browser:** both are `spa: false`, and nothing else closes it on a sidebar click [code]. So the hooks are not
  why Chrome and Firefox showed the bug less. Among the index platforms only Perplexity is `spa: true`: its
  hooks close the panel on navigation, and whether they reach the page under Safari's Userscripts is unmeasured
  [inferred]. PR #81's gate reproduces the freeze on Chromium, Firefox and WebKit alike, at 3 dots, when the
  panel is open before the index lands [measured, Playwright page realm, mock]. So in that context the mechanism
  does not depend on the engine.
- **What is absent on Safari and does not explain it:** GM storage. Every `GM_getValue` / `GM_setValue` is inside
  a try/catch, so nothing throws on the scan path [code]; `acn_ctx_cache` just never loads [inferred].

### Not a v12.10 regression [code]

Function bodies compared between `2ba7796` (v12.9) and `0866597` (PR #78's head; the merge adds docs only).
Identical: `orbOnScanComplete`, `updateTurnCounter`, `resetTurnCounter`, `_renderTurnDots`, `_removeTurnDots`,
`_renderTurnCompactionInfo`, `_renderCompactionInfo`, `_renderEstimatedBar`, `orbUpdateContextBar`,
`getBarColor`, `ciInvalidate`, `ciIsClaudeChat`, `ciIsReady`, `ciLoadIndex`, `ciTotalChars`,
`ciTotalThinkingChars`, `ciFindScrollContainer`, `_loadCachedSSEData`, `_cacheSSEData`, `_getConvId`,
`setupClaudeSSEInterceptor`, `_estimateClaudeOverhead`, `orbOpenPanel`, `orbClosePanel`, `getUserMessages`, and
the history-hook block. Changed, none of it on Claude's path:
- `orbPopulateNavigate`'s fingerprint gained `'|x' + ixFingerprint()`, a constant on Claude because `_ix` is
  never written there;
- `orbRenderIndexBanner`'s non-chat branch calls `ixRenderBanner`, which returns at once on Claude;
- `scanConversation` gained `if (!ciIsClaudeChat() && ixScan()) return;`, never evaluated on a Claude chat.

### Fix: v12.11 (PR #81), all browsers

- **The counter is updated first.** `orbOnScanComplete()` calls `updateTurnCounter()` before anything draws.
- **The dots are redrawn when the counter differs from what is drawn.** `orbUpdateContextBar()` records the
  counter it drew (`_turnCounterSig()`). `orbPopulateNavigate()`'s unchanged-list return redraws only when the
  counter differs from that record. Its empty-list return always redraws: that is a rebuild, so it runs once
  per change. The list's own early return is unchanged.
- **Why a guard, not "every scan" (owner, 2026-10-23).** The panel sits inside `document.body`, which the
  message observer watches, so every redraw schedules the next scan. An unconditional redraw kept itself going
  on an idle page: 744 mutation records in 6 s (scratch run, Chromium and Firefox), 984 in the gate's A4, against
  0 before and after the fix [measured, Playwright page realm]. No timers, no throttling.
- **Dropped: closing the panel on a scan-detected switch** (owner, 2026-10-23). It was asked for "so Safari
  behaves like Chrome and Firefox", but on Claude and ChatGPT no browser closes it (above), so it would have been
  new behaviour on all three. With the first two points the dots are right with the panel open across a switch
  (A2 below). Panel behaviour is unchanged on every site and browser.
- **Known limit of the guard (logged, not widened, per the owner).** The guard keys on `_turnCounter` alone.
  Two inputs of the drawing sit outside it:
  - `_compactionHistory`, the purple dots. It has no writer today (only its declaration and the reset assign
    it), so it cannot differ now [code]. A future compaction detector that writes it must redraw itself or join
    the guard.
  - The percentage bar's inputs while the index is ready: SSE thinking and the index's text totals. These keep
    their own redraws, the two SSE events and the fingerprint's status and generation fields [code].
  - The bar's inputs while the index is NOT ready (loading, degraded, refused): the scroll container's text,
    the mounted coverage and the `[aria-expanded]` thinking count. **These have no redraw of their own** on an
    unchanged list, and on Firefox no SSE redraws the bar either. So the percentage can lag until the list or
    the index generation changes. This predates v12.11 [code; measured by the PR #81 review: 15% held after
    200,000 characters were appended with the index held back, 40% on a forced redraw; Playwright page realm,
    chromium].
- **Gate:** `probes/check-turn-counter.js`, 8 checks (9 since v12.16: A6 asserts no dot is redder than the meter,
  and A3's expected spread is computed from the meter's percentage; DEC-056). Measured on 2026-10-23, Playwright page realm, headless
  with `visibilityState` visible, this Mac.
  - **A1** (the index delayed 3 s, Navigate opened first), **A2** (switch 8 → 144 questions with Navigate open;
    no hook installed, the switch through `History.prototype.pushState`, 0 popstates) and **A2b** (then a close
    and reopen) end at the full 40-dot spread (28 green, 6 yellow, 6 red: v12.11's positional colours; since
    v12.16 the expected colours come from the meter).
  - **A1f / A2f** read the dots at the first draw that lists the 144 questions: a MutationObserver on the count
    attribute fires right after the drawing task.
  - **A5** leaves for an empty page (`/new`) with Navigate open: the dots must be 0 from the first draw on.
  - **A3** (a normal load) and **A4** (idle with Navigate open: 0 mutation records in 6 s) are regressions.
  - **v12.10 fails A1, A1f, A2, A2f, A2b and A5** at 3 stale dots; A3 and A4 pass. v12.11 passes all 8.
- **Each mechanism has a check that fails without it** (mutants of v12.11, Chromium):
  - Counter update moved back after the draws: A1f and A2f fail. The first draw shows 3; the next scan's
    guarded redraw corrects it about 500 ms later, which is why A1/A2 alone could not see it (Codex CLI, the
    review pipeline's Tier 3, round 1).
  - Empty-list redraw removed: A5 fails. The first draw keeps 40 stale dots.
  - Unconditional redraw on the unchanged-list return: A4 fails, with 984 records.
  - **Not gated:** removing the guarded unchanged-list redraw entirely passes all 8. List draws alone cannot
    reach it: with the counter updated first, the counter equals `_questions.length` at every draw, and the
    fingerprint holds every question [code].
  - **SSE draws do reach it.** The two SSE events (Chrome, Claude) also draw the bar and record the drawn counter,
    without touching the list fingerprint. Found by the PR #81 review (instrumented build, Playwright chromium,
    page realm, the index degraded so the DOM scan is the list), in this sequence:
    1. Navigate is drawn with 3 dots, then closed.
    2. A row mounts, so the counter goes to 4, and an SSE event draws 4.
    3. The row unmounts, so the counter goes back to 3.
    4. On reopen the fingerprint is unchanged, and only the guard corrects the 4 stale dots.
  - The probe has no SSE, so no check covers this. *Corrected the same day: the first version of this bullet
    called the redraw unreachable, a [code] claim that missed the SSE writer.* Its guard is what A4 gates.
- **Logged, not fixed (outside the spec): a stale "Turn N" badge on an empty page, non-Claude sites.** Path C's
  empty branch in `orbUpdateContextBar()` removes the dots and writes "No messages detected". It returns before
  `_renderTurnCompactionInfo()`, the only Path C code that removes the `#acn-ctx-compact` badge. So when
  Navigate is open on ChatGPT or Grok (both `spa: false`) and the user starts a new chat, v12.11's empty-list
  redraw clears the dots, but the badge keeps "Turn 3" until the first question.
  - v12.10 left the dots stale too, so this is not a regression.
  - Claude's Paths A and B are not affected: they remove the badge through `_renderCompactionInfo()`.
  - Measured by the PR #81 review on the Grok mock (Playwright page realm, chromium and firefox).
  - The likely fix is one call, `_renderTurnCompactionInfo()`, before that branch's `return`. That branch is
    unchanged code, so it is the owner's call.
- **Real browsers:** the owner's acceptance (DEC-031).

---

## OPEN — Local mac WebKit: jumps to a long conversation's last questions give up at ~1.46s (found 2026-10-22)

**Phase:** v12.9 verification (PR #75) | **Severity:** Low — real Safari does not reproduce it (owner,
2026-10-23) | **Status:** Open as a Playwright engine-build issue only — fails identically on v12.8, so v12.9
did not cause it. **Not reproduced on 2026-11-11, on either WebKit build** (below): cause still unknown

### Not reproduced, 2026-11-11 (the CI rebuild; before and after this Mac moved to Playwright 1.65.0)

[this Mac, macOS arm64 (Darwin 25.6.0), headless, the userscript v12.19's as merged (`b0fee35`; this branch does not
change it), runs one after another, nothing else running]

| Build | The four entries alone (`--platform " rows"`) | The full WebKit suite (this entry's context) |
|---|---|---|
| Playwright 1.58.2, WebKit 2248 (01:27–01:45Z) | 3 of 3 runs 110/110 | 2 of 2 runs 560/560 |
| Playwright 1.65.0, WebKit 2388 (01:47–02:05Z) | 3 of 3 runs 110/110 | 2 of 2 runs 560/560 |

Entry times matched across builds (294 rows 56.0 s and 55.5 s; 120 rows 25.9 s and 25.8 s). So the upgrade the owner
asked for (2026-11-11) cleared nothing: the failure no longer reproduces on the old build either. What changed since
the last failing run (v12.16, 2026-10-31) is not established: v12.17–v12.19's userscript, the macOS version, or the
machine's state are candidates, none tested. The older rows below stand with their contexts. This Mac and CI now run
the same WebKit build (2388), so a future local failure can be compared with CI directly.

### Symptom

`node tests/test-all-platforms.js --browser webkit` on the owner's Mac (macOS arm64): **556/560**, on v12.9 and
v12.8 alike. The same four acceptance entries fail, each on "every targeted question reaches its exact row":

| Entry | Failed, across four runs | Failures the report printed (it prints five per entry) |
|---|---|---|
| `Claude (294 rows, N=10 unrendered)` | 8–9 of 147 | Q139, Q140, Q143, Q144, Q146, Q147 |
| `Claude (80 rows, Q#1 is a file chip)` | 7–9 of 40 | Q32, Q34, Q35, Q36, Q38, Q39 |
| `Claude (120 rows, hostile)` | 9–11 of 60 | Q51, Q52, Q53, Q56, Q57, Q58, Q59 |
| `Claude (150 rows, N=3 unrendered)` | 2 of 15 | Q66, Q71 |

Every failure line has one shape: `got null busySeen=true idx=null (1452–1701ms, vis=visible, raf10=135–168ms)`.
The four runs: v12.8 and v12.9 side by side under identical load, the final build, and v12.9 alone.

### Diagnosis — what is known, and what is not

- **Not this change.** v12.8 (`git show b471ddc`, via `ACN_SCRIPT`) fails the same four entries with the same
  shape in the side-by-side run. The index transport is not on the jump path.
- **Not machine load.** v12.9 run alone fails like the parallel runs.
- **Not TESTING.md's webkit-on-macos signature** — which the v12.9 CHANGELOG entry, the review record and the
  PR #75 description first claimed (all three since corrected; the PR description on 2026-10-23). That signature is a degraded CI runner:
  jumps pinned at the give-up ceiling (settle cap × iteration cap ≈ 4.3–5.4s), intermittent, cleared by a
  re-run. Here the jump gives up at ~1.46s — well short of the ceiling — on every run, on a local Mac, with
  `raf10` at 135–168ms (TESTING.md reads ~160ms as healthy; no documented runner episode recorded `raf10`).
- **Positional, roughly.** Every printed failure targets one of the last ~10 questions of its conversation.
  The unprinted ones (the report stops at five) were not seen — and `Claude (120 rows, hostile)` failed 11
  of 60, more than its last 10 questions, so at least one failure lies earlier. "Near the end" is the
  pattern, not "the last 10".
- **The WebKit build differs from CI's.** `webkit on macos-latest` passed all 560 on the same commit (PR #75,
  attempt 1) with WebKit 27.2, Playwright build 2370, on `macos-26-arm64`. This machine runs build 2248
  (Playwright 1.58.2). Whether the build is the variable is untested.
- **Unknown:** what ends the jump at ~1.46s, and why only near the bottom. Not investigated inside PR #75, whose spec
  kept jumps unchanged. Real Safari did not reproduce it in the owner's acceptance (2026-10-23), so this is a
  Playwright engine-build question only.

### Measured again — the v12.11 and v12.12 final runs (2026-10-23) and v12.16's (2026-10-31), local, macOS arm64

| Run | Entries failed | `raf10` | Give-up |
|---|---|---|---|
| v12.11 final (`6f90d5a`, PR #81) | 3 of 4; the 150-row entry passed | ~150 ms | ~1.46 s |
| v12.12 final (`e87aa27`, PR #82) | all 4 | 272–327 ms | 1460–1801 ms |
| v12.16 pre-approved final run (`0b2454c`, PR #90; before the Gemini fix) | all 4; the 120-row entry 12 of 60, above the recorded 9–11 | 137–164 ms | 1459–1704 ms |

All three rows show the same shape: `got null busySeen=true idx=null`, on "every targeted question reaches its exact row"
only, for the last questions of each conversation. **Two elements of the v12.12 run differ from the record
above:** its frames were about twice as slow, and one give-up came past the 1452–1701 ms range. Frame rate alone
does not explain the failure, since the record's runs failed at 135–168 ms. The 150-row entry, which fails only 2
of its 15 questions when it fails at all, passed in the faster run and failed in the slower one. CI's `webkit on
macos-latest` passed all 560 on both PRs' heads (`763f0d7`, `5af4d79`). Real Safari did not reproduce it (DEC-031).

**Why WebKit only: inferred, not measured.** A jump to an unmounted question scrolls, waits for the virtualizer to
remount rows, and reads which rows landed, so it depends on scroll, layout and animation-frame timing, where engines
differ. Near the bottom the mock's pinned tail leaves the mounted set non-contiguous, so the jump has to pick the
right cluster. An older WebKit build handling the scroll or the remount differently there fits the pattern. Owed
item 2 below is still the test for it.

### Approaches considered

- **"v12.9 broke it."** The first hypothesis for any new failure on a branch. Tested by the side-by-side run
  against v12.8: identical failures. Rejected.
- **"The machine was loaded."** Up to three suites ran in parallel (the final build on three engines; the
  side-by-side pair was two). Tested by a solo run: same failures. Rejected.
- **"It is the documented runner episode."** Accepted at first and written into the CHANGELOG, the review
  record and the PR #75 description (all three corrected; the PR description on 2026-10-23). It was matched on the symptom's *name* (`got null` on mac WebKit), not its *signature* (timing,
  frequency, host). Re-reading the signature rejected it; corrected 2026-10-22. This is the
  measurement-context rule in CLAUDE.md: a finding carries its context, or it is not a finding.

### Why it matters, and what is owed

Safari is a mac WebKit, and v12.9 is what makes Safari's index — and therefore jumps to unmounted turns —
work there at all. **Real Safari does not reproduce it** (the owner's acceptance, 2026-10-23; DEC-031). So this
is not a product bug on Safari;
what remains is why Playwright's WebKit build 2248 fails where real Safari and CI's build 2370 do not.
Owed, cheapest first:

1. ~~In the owner's Safari acceptance (ROADMAP 0d), jump to each of the last five questions of a long
   conversation.~~ **Done 2026-10-23: not reproduced on real Safari (DEC-031).**
2. Re-run one failing entry on WebKit build 2370, to test the build-drift reading.
3. If that reproduces, trace one failing jump to see what ends it at ~1.46s.

---

## FIXED IN THE CI REBUILD (MERGED, PR #95 as `d3f3d16`; the fix `40ba5d5`) ON MOCKS — `check-usage-state` U10 timed out: a probe precondition race, not the userscript (found 2026-10-22)

**Phase:** v12.9 verification (PR #75); fixed in the CI rebuild (ROADMAP 0e) | **Severity:** Low — a probe flake;
CI runs this probe on chromium only | **Status:** fixed in the probe; the userscript is untouched

### The cause (2026-11-11) [a trace of U10's scenario, Firefox, this Mac, Playwright 1.65.0, headless, page realm, and the code]

A scratch copy of the scenario logged every mock request, `pushState`, Navigate repaint and usage text with the
page's clock (25 runs, 3 failed):
1. **A → B.** The scan sees a switch (`_ciConversationId` = A ≠ B): `ciInvalidate()` sets `_ciConversationId = null`
   and zeroes the usage cooldown; B's index load starts, Navigate repaints, and usage request #1 goes out.
2. **The probe routed back to A as soon as #1 was counted,** before B's index (answered 10 ms later by the mock) had
   landed. B's load then finished superseded (`ciGetConversationUuid() !== cid`), so `_ciConversationId` stayed
   `null`.
3. **The scan on the return** found no conversation held (`_ciConversationId && … !== A` is false): no invalidate, so
   the cooldown kept #1's time. A loaded fresh, Navigate repainted, `maybeRefreshUsage()` was inside its 5-minute
   same-org cooldown, and **no third request was sent**. The probe waited for it (`__acnUsageRequests >= 3`) and
   timed out.

The three failures routed back 6, 7 and 10 ms after B's index request, at or before its 10 ms answer; the 22 passes
13–20 ms after it. In the failing order #1's data still landed and showed (77%), so the user would have seen correct
numbers: the missing request is the userscript's designed same-org cooldown. A multi-org switch is covered by the
org check when A's load validates a different org (`_usageOrgUuid !== org` zeroes the cooldown). So the cause is the
scenario's assumption that B became current before the route back, which nothing ensured. **The agent's judgment
(2026-11-11), told to the owner before the fix was committed:** the cause is the probe's, not the userscript's.

### Fixed (2026-11-11)

The mock's GM stub counts each delivered conversation response per id (`window.__acnIndexAnswered`, after its
`onload` ran), and U10 waits for B's before routing back. The scenario U10 exists for now happens every run: #2 is
sent and hangs, #1 lands superseded and replaces the stale 42%.

Measured [this Mac, Playwright 1.65.0, headless, the full probe, the three engines side by side]:

| | chromium | firefox | webkit |
|---|---|---|---|
| before, 30 runs each (03:24–03:39Z) | 0 timed out | **2 timed out** (line 443, U10's signature) | 0 timed out |
| after, 30 runs each (03:46–04:00Z) | 0 timed out | 0 timed out | 0 timed out |

**U10 stays a gate:** with the fix, U10 FAILS (`pct=42`, the stale data kept, `requests=3`) on `5eee8ac` (before the
generation guard, `5dbce77`) and on a mutant of the current build with only that guard reverted to truthiness, on
all three engines; it PASSES (`pct=77`) on the current build.

### The record before the fix

### Symptom

`node probes/check-usage-state.js --browser firefox` (macOS arm64) passes U1–U9, then dies before U10 is
judged:

```
page.waitForFunction: Timeout 30000ms exceeded.
    at staleOrgScenario (probes/check-usage-state.js:397:20)
```

Line 397 waits for the scenario's third usage request (`window.__acnUsageRequests >= 3`) after it routes back
to its first conversation. **v12.8: 3 of 3 runs. v12.9: 3 of 5** (the round-7 build — the usage path is
untouched by this change). On chromium, CI's engine for this probe, it passed 2 of 2 on each build.

### Diagnosis and approaches

Pre-existing: v12.8 fails it at least as often. Every run had up to five probes running in parallel, so load
is a live suspect, and it was not separated out. What delays or suppresses the third request on Firefox was
not investigated — out of PR #75's scope. Nothing was tried; this entry exists so the flake is not
rediscovered as new.

### Measured again 2026-10-23 (PR #82, v12.12), solo runs, macOS arm64

The same signature, at the same wait (`window.__acnUsageRequests >= 3`): line 424 in v12.12's first runs and
line 443 in its final run (397 in v12.11's probe), moved only by lines added above it. **v12.12 5 of 5 runs** (the
fifth was PR #82's final run on `e87aa27`), **v12.11 1 of 2.** PR A's final run of v12.11 earlier that day, on the probe as it was then, passed it. Every run was solo, so
load alone does not explain it. v12.12 moved
the usage requests onto the transport ladder; no mechanism that would delay this third request was found in that
change [code], and v12.11 fails it too. U11 and U12 now run before U10, so its throw no longer leaves them
unjudged. Still not investigated.

### Measured again 2026-10-24 (PR #86's work, v12.14 builds), macOS arm64, Firefox

**2 of 3 runs passed U10, and 1 failed with the same signature** (`page.waitForFunction: Timeout 30000ms exceeded at
staleOrgScenario`, line 443):
- run 1 (14:31 CDT, a work-in-progress tree on `b96ec7b`): PASS, "pct=77 bars=3 requests=3";
- run 3 (16:16 CDT, work in progress, userscript md5 `26fcc619…`): FAIL. Its log was not read during the session, and
  the scratchpad logs were found by the docs audit afterwards;
- the final run (userscript `dbf1925`, sequential, 16:27–16:50 CDT): PASS, "pct=77 bars=3 requests=3".

Only the final run's pass was reported in the CHANGELOG and HANDOFF. Still intermittent, still not investigated.

### What it does to `npm run test:probes` (2026-10-24)

`check-usage-state` runs on Firefox unless told otherwise, and `test:probes` chains the probes with `&&`. So on this
Mac the U10 timeout ends the chain, and the probes after it do not run: run them directly (PR #85's and the
answer-bookmark PR's final runs did).

### Seen on Chromium in CI too (2026-11-02, PR #92)

`chromium on ubuntu-latest`, run 41456107853 attempt 1, on the docs-only commit `ebab086`: U1–U9, U11 and U12 passed,
then `page.waitForFunction: Timeout 30000ms exceeded` (13:55:19 UTC), U10's signature; the step failed and every probe
after it was skipped. The same code had passed all nine jobs on `7bf5a3d` (run 41455054081) minutes earlier, and
v12.17 does not touch the usage panel. So U10's timeout is not Firefox-only. The failed job was re-run on the
owner's request once the run completed: attempt 2 passed (14:18–14:48 UTC). Still not investigated.

### Owed

Repeated solo Firefox runs of the probe before reading anything into it (a single run is not a measurement), and
now Chromium too.

---

## FIXED IN THE CI REBUILD (MERGED, PR #95 as `d3f3d16`; the fix `c5abeea`) ON MOCKS — `check-ix-jumps` J15 lost a timing race (CI on PR #88 and locally, found 2026-10-31)

**Phase:** v12.15's PR CI; fixed in the CI rebuild (ROADMAP 0e) | **Severity:** Low — a probe fixture's timing, no
userscript code involved | **Status:** fixed in the probe and its mock (`jumpModel.pinEvery`); the userscript is
untouched

### Fixed (2026-11-11, `c5abeea`; the proposed fix below, HANDOFF §G.1)

The fixture's pin now has no clock in it. `tests/mock-pages/perplexity-windowed.html` gained `jumpModel.pinEvery`:
every scroll away from the bottom is pulled back 50 ms later, wheel or not. J15 uses it in place of `pinMs: 1`, which
pulled a scroll back unless the last wheel came within 1 ms, so a scroll in the wheel's own `Date.now()` millisecond
was never pulled back and the jump truly landed.

Measured [this Mac, Playwright 1.65.0, headless, page realm, the userscript inlined, `--only J15`, the three engines
side by side, 2026-11-11]:

| | chromium | firefox | webkit |
|---|---|---|---|
| before (`pinMs: 1`), 30 runs each, 03:08–03:11Z | **3 failed**, each `resolved=10 toast=no` | 0 failed | 0 failed |
| after (`pinEvery`), 30 runs each, 03:12–03:15Z | 0 failed | 0 failed | 0 failed |

- **The race forced lost** (a scratch copy, `pinMs: 100000`, so every scroll is inside the window): the old pin FAILS
  with the flake's exact signature on all three engines; `pinEvery` PASSES on all three. So the flake was the scroll
  falling inside the release window, and the new pin does not depend on it.
- **J15 stays a [new] gate** (the check this entry asked for before adopting the fix): with `pinEvery` it FAILS on
  v12.14 (`79e4953`) and `71eda09` on all three engines (`resolved=10 toast=no`, as those builds count the cap as
  landed).
- **The whole probe** with `pinEvery`: 29/29 on each engine. In CI the rebuilt workflow runs it in
  `probes meter+jumps (<engine>)`.
- The rule below ("re-run once") is history now: a J15 failure after `c5abeea` is a real finding.

The owner's call on rewording "one that repeats on a re-run is a real finding" (below) is still open; with the race
gone it matters less.

### Symptom

Run 40214646346, attempt 1, on `258c5c4` (the PR's head; its userscript is byte-identical to the merged one): 8 of 9
jobs green, and `firefox on ubuntu-latest` **failed** after 16m15s on one check in the index-jump probe:

`FAIL  J15 [new] every write pulled back to the bottom: the cap with the target out of view is a toast, not a landing —
resolved=10 toast=no mounted=true inView=true err=0px scrollTop=9307/11379 window=[7,8,9,10,11] 2321ms`

The job did not stall: it ended well inside its 30-minute limit. `gh run rerun --failed` (attempt 2, 2026-10-31,
21m43s) passed, with J15 reporting what it is meant to: `resolved=null toast=yes inView=false err=2072px
scrollTop=11379/11379`, and the alignment-cap line. J15 had passed locally on all three engines.

### Diagnosis [code; the cause of the lost race is inferred]

J15 models a site that pulls every scroll back to the bottom: `jumpModel.pinMs: 1`, so a wheel releases the pin for
1 ms only (`isReleased()`: `Date.now() - lastWheel <= pinMs`). The jump releases the pin with a wheel before each
write, and the mock's scroll handler pulls the view back only if that scroll arrives **more than 1 ms** after the
wheel. When the scroll event lands in the same `Date.now()` millisecond as the wheel, nothing is pulled back, so
the jump truly lands, and J15, which expects the cap with the target out of view, fails. In attempt 1 the target
landed exactly (`err=0px`, resolved), which is what a pin that never fired looks like. Which runner property made the
two events share a millisecond (timer clamping in Firefox, or a fast frame) was not measured.

### Proposed fix (probe only; not in PR #88)

Make the fixture's pin independent of the clock: a `jumpModel` option under which every scroll away from the bottom
is pulled back whether or not a wheel came first, for J15 only. The userscript's `'cap-out'` path is unchanged, and
J15 still fails on `71eda09` and v12.14 if the new pin reproduces their outcome (check that before adopting it).

### Seen locally too (2026-10-31, v12.16's final run)

The same race on this Mac [Playwright, headless, page realm, `--only J15`, three runs per build and engine]: Firefox
failed 1 of 3 on v12.16 and 1 of 3 on v12.15; WebKit 2 of 3 on v12.16 and 1 of 3 on v12.15; every failure read
`resolved=10 toast=no err=0px`, every pass `resolved=null toast=yes err=2072px`. So it is not CI-only, and it is not
v12.16's (that PR does not touch `ixJump` or `ixLandOn`'s adapter path). The probe-only fix above still stands.

### Seen locally again, now on Chromium (2026-11-05, v12.18)
[Playwright, headless, page realm, this Mac]
- **Chromium, sweep 2 on `21912e9`:** J15 failed in two full runs of `check-ix-jumps` with the same signature
  (`resolved=10 toast=no mounted=true inView=true err=0px scrollTop=9307/11379 window=[7,8,9,10,11] 1987ms`).
- **The same full run on v12.17 passed**, and `--only J15` passed on `aaa0d40` and twice on `08771f6` (the same
  userscript as `21912e9`). Sweep 3 (`e47aba2`) passed it.
- **Firefox, the final run on `1be3bd1`:** failed again (same signature, 1664 ms). It was not re-run alone. Chromium
  and WebKit passed it in that run.
- v12.18 does not touch `ixJump` or the adapter landing. So the race is now seen on all three engines locally; the
  probe-only fix is still unmade.

### Seen locally again, Chromium, during v12.19's build (2026-11-06 and 2026-11-07)
[Playwright, headless, page realm, this Mac, chromium]
- **The milestone on `546ab49`:** two full runs of `check-ix-jumps` failed back to back with the race's signature
  (`resolved=10 toast=no mounted=true inView=true err=0px scrollTop=9307/11379 window=[7,8,9,10,11] 2016ms`); then
  `--only J15` passed (`resolved=null toast=yes inView=false err=2072px`, the alignment-cap line), and so did three
  more full runs. v12.18 (`7a005de`) passed 4 of 4 in the same session, the runs alternating. If the builds behave
  alike, the chance that both of the nine runs' failures fall in v12.19's five is about 28% (10 of 36).
- **Other counts in the same build:** stage 3's jumps verifier saw 3 failures in 12 runs on its HEAD, 3 in 5 on
  `fd42664` and **2 in 10 on v12.18 (`ab7ea21`)**; a separate 5-against-5 run recorded "HEAD 4/5, v12.18 5/5".
  In stage 2 it failed once in a batch on `60516b1` and passed alone 3 of 3 there and on `172cc57`; `3b68873` passed
  5 of 5 alone, its parent `a3ae035` 4 of 5.
- **The milestone on `3841805` passed it.** v12.19 leaves `ixLandOn`, `releaseScroll`, the 350/4/8 settle constants,
  `check-ix-jumps.js` and `perplexity-windowed.html` unchanged, so the race is still the fixture's.
- **Proposed, not applied (the owner's call):** reword the rule below from "one that repeats on a re-run is a real
  finding" to "repeats on several re-runs, or on the base build too", since locally the race clusters (two back-to-back
  failures on `21912e9` and again on `546ab49`). The rule below is unchanged until the owner decides.

### How to respond meanwhile

A J15 failure with `resolved=10 toast=no inView=true err=0px` is this race: re-run the job once
(`gh run rerun <run-id> --failed`), as the owner did for PR #88. A J15 failure with any other shape, or one that
repeats on a re-run, is a real finding about the jump's cap.

---

## OPEN — CI: the Claude 294-row sweep gave up on one question on `firefox on macos-latest` (PR #89, found 2026-10-31; again on PR #91, 2026-11-01)

**Phase:** PR #89's CI (docs only) | **Severity:** Low — one sweep entry on one runner, no userscript change involved;
one re-run cleared it | **Status:** open, logged only (no fix proposed yet)

### Symptom

Run 41220675889, attempt 1, on `338ec89` (PR #89's head; the userscript diff against main was 0 lines): 8 of 9 jobs
green, and `firefox on macos-latest` failed `npm test` 559/560, on one assertion:

`✗ ACCEPTANCE: every targeted question reaches its exact row: 1/147 failed — Q62: expected row 122, got null
busySeen=true idx=null "Q#62Question number 62: how do" (2565ms, vis=visible, raf10=153ms)`

in `Testing Claude (294 rows, N=10 unrendered)... FAIL (1 failed, 60.2s)`. Attempt 2 passed (owner's re-run).

**Again on PR #91** (run 41317983916, attempt 1, on `9f9a6c9`, docs only; the userscript byte-identical to main's
v12.16, so the first occurrence was on v12.15's script and this one on v12.16's): 8 of 9 jobs green, and
`firefox on macos-latest` failed 559/560 on the same assertion, the same question and row, at nearly the same time:
`Q62: expected row 122, got null busySeen=true idx=null … (2566ms, vis=visible, raf10=166ms)`, in `FAIL (1 failed,
58.5s)`. The job ran 6m31s, a normal full run for a macOS job (they run `npm test` only; the 23–24-minute jobs are the
ubuntu ones, which also run the probes), so it was not a stall or a timeout. Attempt 2 passed (6m34s). The other 146
jumps averaged 339 ms.

**What the repeat adds** [the cause is still not known]: the same question failing the same way at 2,565 and 2,566 ms on
two different builds is not random runner noise; it points at something specific to Q62 in this fixture under CI's
Firefox on macOS, and it is intermittent (it passed on PR #90's runs and on `3b183c7`). Per the rule below, the repeat
makes it a real finding. Not run yet (the owner's call, estimated 20–30 minutes): the fixture locally on Firefox with
`localStorage.acnJumpDebug = '1'`, repeated until Q62 fails, to read the settle loop's exit reason; it may not
reproduce on the owner's Mac, whose Firefox build and timing differ from CI's.

### What the signature says [code; the cause is not known]

Compared element by element with the two documented failures it could be mistaken for (conventions.md, the
signature lesson):
- **Not J15** (above): a different suite (`npm test`, not `check-ix-jumps`), a different site (the Claude settle
  loop, not `ixJump`), and a null resolution, not a landing the check did not expect.
- **Not "Local mac WebKit … ~1.46s"** (below): a different engine and host (CI Firefox, not local WebKit), one
  question of 147 rather than the same four every run, and 2,565 ms rather than the harness's 1,400 ms floor.
- `busySeen=true`: the jump started and ended (the harness waits for busy to clear past its 1,400 ms floor and polls
  every 110 ms, so the jump ended around 2.45–2.57 s), well short of the loop's 5 s hard cap. `raf10=153ms` is a
  healthy frame rate, and the tab was visible when sampled (after the jump, not during it).
- `idx=null` carries no information: the harness reads `data-acn-index-status` from the zone, and the userscript
  writes it only on the banner inside Navigate's list (agent_docs/architecture.md, test contract).
- So the settle loop gave up honestly inside `arrive()` (iteration, nudge or no-progress cap, no local match,
  container gone, a hidden tab (`'hidden'`; the harness samples visibility only after the jump, so `vis=visible` does
  not rule it out), or a throw); the harness does not record which. Which runner property made Q62 miss once was not
  measured.

### How to respond meanwhile

Re-run the job once (`gh run rerun <run-id> --failed`). A repeat, or the same question failing on another runner, is a
real finding: then run the sweep locally with `localStorage.acnJumpDebug = '1'` to get the `[ACN jump]` exit reason.

---

## RESOLVED — CI: `firefox on ubuntu-latest` hit the 20-minute cap installing the browser, before any test ran (PR #75)

**Phase:** v12.9 verification (PR #75) | **Severity:** Low — CI infrastructure, no code involved | **Status:** Resolved by a re-run
**Date resolved:** 2026-10-22

### Symptom

Run 39847332312, attempt 1, on `ae3ada1`: 8 of 9 jobs green, and `firefox on ubuntu-latest` shown as **fail**
at 20m17s, with the run's conclusion **cancelled**. Its test step and transport-ladder probe step read **skipped**
(the probe-assertion step runs on chromium only). The log ends with `##[error]The operation was canceled.` and
`Terminate orphan process: pid (…) (npm exec playwright install --with-deps firefox)`.

### Diagnosis

The job never reached a test. `timeout-minutes: 20` caps the whole job, and the whole budget went to
`npx playwright install --with-deps firefox`. `--with-deps` installs Firefox's system libraries through apt:
46 packages, 51.6 MB (`6 upgraded, 40 newly installed`), from `azure.archive.ubuntu.com`. On that runner the
package downloads crawled at roughly 35–55 KB/s: `fonts-wqy-zenhei` (7.5 MB) took 143s, and `libcodec2-1.2`
(9.0 MB) about four minutes. The cap hit during package 40 of 46 (apt's `Get:41`; `Get:1` is the mirror list).

The package indexes had come down at 9 MB/s seconds earlier, so the mirror was reachable, just slow for the
package pool — a runner/mirror episode. The other two ubuntu jobs installed in 28s and 36s. Neither the code
nor the transport-ladder step this PR added was involved: neither ran.

### Approaches considered

- **Re-run only the failed job** (`gh run rerun --failed`, TESTING.md's response to a runner episode). The
  cheapest fix, and it would have cleared this.
- **Re-run all nine.** The owner's call before merging: one complete signal from a single attempt rather than a
  run stitched together from two. **Chosen.**
- **Harden the step:** a per-step timeout with a retry around the install, cached browsers and apt packages, or
  Playwright's container image, which ships the dependencies. Not done here, because CI changes are outside
  PR #75 and the owner plans a CI rebuild (ROADMAP 0e). Recorded as input for it.
- **Raise `timeout-minutes`.** Rejected: the 20-minute cap is deliberate. TESTING.md: it makes a wedged runner
  fail fast instead of holding the check for up to six hours.

### Results & verification

Attempt 2 (same commit, 21:58–22:08 UTC): **all 9 jobs green.** On `firefox on ubuntu-latest` the same 51.6 MB
came down in 6s (9,186 kB/s) and the install step took 24s. The suite passed 560/560 and the transport-ladder
probe printed `all checks passed`. Job times were 6m14s–10m02s, all under the cap. Context: a green CI run is
the mock suite on Playwright's engines, not a real-browser result (ROADMAP 0e).

**Recurred 2026-10-23, on `webkit on ubuntu-latest`.** On the post-merge `main` run 39878964613 (`4c72ca9`),
8 jobs were green. `webkit on ubuntu-latest` spent 00:35:14–00:55:15 UTC in "Install browser engine" and was
cancelled at the cap before any test ran. The response was the same: one `gh run rerun --failed`.
Attempt 2 installed in 27s and went 9/9, with the suite and the transport probe green. Two install stalls on ubuntu runners in two days is an input for the CI rebuild (ROADMAP 0e).

**Recurred twice in a row on PR #76 (2026-10-23), on `firefox on ubuntu-latest`, in a new shape.** On run
39897445708 the install finished, but took 14m12s (attempt 1) and then 15m35s (attempt 2). "Run tests" started
with 4–6 minutes of the cap left and was cancelled mid-run both times. No test failed, and the probe steps never
ran. Matched on the signature (install time against the cap), not the name: the same slow apt download, only
just fast enough to let the suite start. Attempt 3 installed in 20s and went 9/9. **`gh pr merge --admin`
cannot skip it:** `main`'s ruleset requires all nine checks and has no bypass actors, so re-running is the only
path (agent_docs/git-workflow.md). Four install stalls in two days (ROADMAP 0e).

**A stuck job on PR #79 (2026-10-23), not diagnosed.** On run 39998467919 (`f920a81`, docs only), eight jobs
finished green while `chromium on ubuntu-latest` stayed "pending" with no duration. It was not investigated: a
new commit (`cdc1ea3`, a Codex fix) started a fresh run, and the stuck run was cancelled. Whether it was an
install stall like the ones above is unknown; recorded as one more CI-rebuild input (ROADMAP 0e).
The fresh run (40000469236, `cdc1ea3`) then hit the PR #76 shape on the same job: "Install browser engine" took
**11m05s** (18:05:48–18:16:53 UTC), "Run tests" started with about 9 minutes of the cap left, and the job was
cancelled at 20m17s. The other eight were green. Matched on the signature (install time against the cap). One
`gh run rerun --failed`.

---

## v12.9 — Safari (Userscripts): the conversation index always fell back to the DOM scan (found 2026-10-22)

**Status:** FIXED in v12.9, merged 2026-10-23 as `4c72ca9` (PR #75) on the owner's call before the live
acceptance. **Live confirmation status: DEC-031** | **Severity:** High on Safari — Navigate, Search, Summary and Export see only the
1–5 mounted turns of a long conversation | **Layer:** 3, execution — the userscript manager (CLAUDE.md
"Layer 3 has a second face") | **Decision:** DEC-045

### Symptom

Safari + the Userscripts app, any Claude conversation:

```
AI Conversation Navigator.user.js @inject-into value set to 'content' due to @grant values: GM_xmlhttpRequest
[ACN] index failure looks PERMANENT (no org candidate accepted the conversation: HTTP 403 (HTTP 403)) — next retry in 60s
[ACN] conversation index unavailable — falling back to DOM scan. Reason: no org candidate accepted the conversation: HTTP 403 (HTTP 403)
```

The backoff escalated 60s → 240s → 960s and the index never recovered in that tab.

**Read the first line as evidence, not noise.** It is Userscripts reporting which grants it honoured, and it
lists only `GM_xmlhttpRequest` although the script declares five: Userscripts silently drops `GM_addStyle`,
`GM_getValue`, `GM_setValue` and `unsafeWindow` (they are not in its supported list — from its source).

### Measured (owner, Safari, v12.8, same tab and conversation — a 6-message conversation)

| Realm / transport | `GET /api/organizations` | right org `730fcd2a…` | other org `8db273c9…` |
|---|---|---|---|
| page realm, `fetch(…, {credentials:'include'})` | 200 | **200** | 403 `permission_error` (expected) |
| Userscripts content world, same `fetch`, URL from `location.origin` | 200 | **200** | 403 (expected) |
| the script's `GM_xmlhttpRequest` (Userscripts) | not probed | **403** | 403 |

The `GM_xmlhttpRequest` org-list cell was not probed directly, but the log above answers it: that reason
string is produced only when `/api/organizations` itself fails, and its `(HTTP 403)` is that request's status.

### Root cause

The transport. `GM_xmlhttpRequest` is each manager's own implementation; Userscripts sends it from its
extension background page, and the claude.ai session does not go with it. Most likely mechanism (from
Userscripts' source and WebKit bug 260676 — **not measured**): WebKit withholds SameSite cookies from
extension-context requests. A same-origin `fetch` from the content-script world carries them.

Why it looked PERMANENT: the classifier is right that 403 from every org means "refused" — but it was judging
one transport, and the other one would have been accepted.

### Fix (v12.9, DEC-045)

A transport ladder — `gmxhr` and `fetch`, ordered by `GM_info.scriptHandler` (Userscripts → fetch first),
trying the second when every candidate refused the first (401/403/404) or it could not run, caching the
winner for the page session, and never declaring a refusal PERMANENT until both have been tried, with one
exception the owner chose: an unusable org list on the first transport (DEC-045).

### Reading the new log lines — what to collect if it fails again

| Line | Means |
|---|---|
| `[ACN] index order: fetch → gmxhr (scriptHandler: Userscripts)` | detection worked; fetch goes first |
| `[ACN] index order: gmxhr → fetch (scriptHandler: unknown)` on Safari | no `GM_info` (Userscripts before 4.1.0, or an injection-mode change). Still works — costs one refused gmxhr walk per page load |
| `… (this session's last winner first)` | a transport already won in this page session |
| `[ACN] index: transport=gmxhr org=730fcd2a… status=403 error.type=permission_error` | the server refused THIS transport for that org |
| `[ACN] index fallback: gmxhr was refused by every org candidate — trying fetch` | the Safari shape; the next lines should show `transport=fetch … status=200` |
| `status=403` with **no** `error.type` | the body was not claude.ai's JSON error — possibly a Cloudflare challenge page (`cf-mitigated`). Check the request in the inspector |
| `status=0 error=network error (…)` | no answer at all — not a credential problem; retried on the cooldown, no fallback |
| `status=0 error=GM_xmlhttpRequest never called back` | the manager dropped the request (Userscripts' source shows it does this when its background page unloads); the ladder tries fetch |
| `status=0 error=timeout (earlier requests are still unanswered)` | two earlier fetches timed out and are still pending, or six are open at once (conversations opened faster than the path answers); no new request is sent until one ends. One pending fetch never blocks — the path itself is hanging |
| `status=0 error=fetch refused: page origin is not https://claude.ai` | should never appear: the index itself only runs on exactly `https://claude.ai`. If it does, that guard (`ciIsClaudeChat`) was loosened — the fetch refusal is its backstop |
| `index failure looks PERMANENT ([gmxhr] … · [fetch] …)` | both transports refused: logged out, or the conversation is in none of your orgs |
| `index failure looks PERMANENT ([gmxhr] no org candidate accepted the conversation (HTTP 403))` with **no** `index fallback:` line before it | the first transport's cheap candidates were refused and its org list answered 200 with no usable org. That is v12.8's PERMANENT class, kept by the owner (DEC-045's one exception); the other transport was not asked |
| `index failure looks PERMANENT ([gmxhr] HTTP 429)` (one transport only) | rate-limited: kept on v12.8's backoff without asking the other transport, which would only add requests |

To see the gmxhr request itself on Safari: **Develop → Web Extension Background Content → Userscripts →
Network**, and check its Cookie, Origin and Sec-Fetch-Site headers.

### Open

- **Chrome + Tampermonkey's intermittent 403 (at least once, per the owner) — UNEXPLAINED.** A candidate, unverified: Tampermonkey #2782
  (cookies received through GM_xhr stored partitioned, then overwriting the unpartitioned session cookie;
  fixed in a TM beta). Do not theorise further without the `[ACN] index:` lines from an occurrence.
- ~~**Plan usage on Safari** still uses `GM_xmlhttpRequest` only — expect "Usage data unavailable" (inferred).~~
  Fixed in v12.12 (the "RESOLVED IN v12.12" entry above; acceptance: DEC-031).
- ~~**GM storage on Safari**~~ (fixed in v12.12, the same entry; the text below is as found) — Userscripts
  provides no synchronous `GM_getValue`/`GM_setValue` (from its source), so nothing the script keeps in GM storage works there: bookmarks, saved commands, the language and platform
  toggles, the org cache. Every call site is try/caught, so it fails silently. Display mode, scroll direction
  and panel width use `localStorage` and are unaffected. Separate from this fix; ROADMAP 0d.
- ~~**A long conversation on Safari** — the measurement above used 6 messages.~~ Settled by the owner's Safari
  acceptance (DEC-031).
- ~~**Jumps to the last questions on Safari — unmeasured.**~~ Settled by the same acceptance: real Safari did not
  reproduce the local jump failure. Playwright's WebKit on the owner's Mac (build 2248) still gives up on jumps
  near the end of a long mock conversation, on v12.8 and v12.9 alike, so that stays open as an engine-build
  issue only ("OPEN — Local mac WebKit" above).

### Verification

`probes/check-transport-ladder.js`, in CI on ubuntu × {chromium, firefox, webkit}. Its results against v12.8
and the mutation matrix: `reviews/review-2026-10-22-safari-transport.md` (kept in one place).

To reproduce the v12.8 failure: `ACN_SCRIPT=<a v12.8 copy> node probes/check-transport-ladder.js --browser chromium`
(v12.8 was measured on chromium and firefox, not on webkit).
Context: Playwright page realm — it proves the ladder's decisions, not which real manager's transport carries
credentials; that is a live check on the device.

---

## v12.8 — A failed usage fetch said "loading" forever, in both languages (found by audit 2026-08-03, fixed 2026-08-05)

**Status:** FIXED in v12.8 (PR #73) — **live confirmation status: DEC-031** | **Severity:**
Medium — a user-visible panel that instructs the user to keep waiting for something that will
never arrive | **Found by:** the PR #72 dead-key audit, not by a user report |
**Age:** pre-existing, shipped since the Plan usage panel was written

### Symptom

With the Claude usage request failing — expired auth cookie, network error, or an API shape the
parser no longer recognises — the Plan usage panel displays **"Plan usage loading…" indefinitely**.
It never resolves, never errors, and never disappears. In Korean the same thing happens with
플랜 사용량 불러오는 중…, so neither language ever learns the fetch failed.

### Root cause — one null meaning two different things

`renderUsageBars(container, data)` received `null` for two unrelated reasons and could not tell
them apart:

- *no fetch has finished yet* — resolves on its own
- *a fetch finished and produced nothing* — never resolves

Both took the `!data` branch and rendered `planUsageLoading`. Every failure path in
`fetchClaudeUsage` funnels through `callback(null)` — missing `GM_xmlhttpRequest`, transport
error, unparseable body, no org resolved, and `parseUsageFromJSON` finding no recognised tiers —
so all of them landed in the state that claims to still be working.

Meanwhile `usageUnavailable` sat in **both** language tables, with a Korean translation someone
had deliberately written, and had **no call site anywhere in the file**.

### Why it hid — it had been filed as a translation preference

The v12.7a dead-key audit found the key and grouped it with the other unwired i18n keys, which
the owner had reviewed and accepted as intentionally English. That classification is what kept it
out of the bug pile for two releases. The correction generalises:

> **A preference presupposes something RENDERING to have a preference about.** Nothing rendered
> here in either language, so there was no English surface for the owner to prefer. It was a
> missing failure state wearing a translation costume.

`agent_docs/conventions.md` now carries that as a rule: *a dead key is not automatically a
preference — check whether the surface behaves correctly without it before filing it as one.*

### Solutions considered

The repo asserted **both** answers, so this needed an owner decision rather than a pick:

- **Silent** — render nothing on failure. This is what `docs/PLAN-USAGE.md` §"Fetch fails"
  specified ("no usage bars shown… no error messages; usage display is informational, not
  critical"). Defensible, and it would have meant **deleting** `usageUnavailable` from both
  tables, discarding an existing Korean translation. **Rejected by the owner.**
- **Explicit** — render `usageUnavailable`. **Chosen.** `docs/PLAN-USAGE.md` was rewritten to
  match, with its superseded wording preserved rather than deleted.
- **Keep the bars and overlay a warning** — rejected: the quota may be minutes stale, and
  presenting stale numbers as current is the same class of lie as the bug.

### Fix

A single flag, `_usageFetchFailed`, separates the two states; the placeholder carries
`data-acn-usage-state` so the state is assertable from the DOM. Two ordering rules are
load-bearing and neither is incidental:

- **The flag is cleared BEFORE `fetchClaudeUsage` is called.** The missing-`GM_xmlhttpRequest`
  path invokes its callback **synchronously**, so clearing afterwards would erase the failure the
  callback had just recorded.
- **Each request carries a generation token** (`_usageReqSeq`). The stale-response guard inside
  `fetchClaudeUsage` keys on the *org uuid*, which cannot separate two overlapping requests for
  the **same** org — and `ciInvalidate()` zeroes the usage cooldown while a request may still be
  pending, which makes that reachable. Without the token a slow failure landing after a fast
  success erases good data. This also closes the **pre-existing** half of that race, which
  applied to `_usageData` before this change existed.

Also: `maybeRefreshUsage` now repaints at fetch start **when a placeholder is already showing**.
`orbPopulateNavigate` early-returns on an unchanged question-list fingerprint *before* it reaches
`maybeRefreshUsage`, so on a settled page nothing would redraw and a retry would keep showing
"unavailable" while a request was genuinely in flight. It deliberately does **not** repaint when
real bars are up — replacing good numbers with "loading…" on every five-minute poll would be a
worse lie than the one this entry is about.

### Results & verification

New probe `probes/check-usage-state.js` — 10 checks, wired into CI (ubuntu+chromium) and
`npm run test:probes`. It drives the **real UI** by opening the Navigate panel and reading the
DOM; no instrumentation hook. Suite **1120/1120** both engines.

**Mutation-tested, and reported as measured rather than as hoped:**

| Build | Result |
|---|---|
| **Pre-fix** | **6 of 10 fail** |
| **No supersession guard** | **U8** — a late failure erases a newer success |
| **Drop every superseded response** | **U9** — a late success is discarded |
| **`_usageData` truthiness** | **U10** — a stale org's bars block a valid newer response |
| **Minus repaint** | **all pass — NOT gated** |
| **Fixed** | all 10 pass |

Two scope notes, stated because the raw numbers mislead without them:

- **U4 fails on the pre-fix build only because that build has no `data-acn-usage-state` attribute
  at all**, not because it discriminates the states there. Its power is against *future*
  over-eager fixes — a build that reports failure whenever data is absent fails U4's text
  assertion.
- **Nothing gates the repaint**, and two drafts of the review record claimed otherwise. The
  second claim was the worse one: the no-repaint mutant *did* fail U7, but only because U7 was
  itself racy and its race produced the same symptom as the mutant. With the race fixed, the
  mutant passes. The repaint is retained on **reading** the early return, not on a check.

**The probe's own three bugs were all one shape — a fixed sleep sampling a transient state**,
because the panel re-renders on MutationObserver cycles. The last one **escaped twelve
consecutive clean runs** and surfaced only under concurrent load (~1 in 13): it waited a fixed
500 ms after a route change, so the stable-read loop could settle on the *pre-retry* state — a
stable read of the wrong moment. All three now wait on a condition (the request counter) rather
than a duration. Verified with 10 consecutive loaded runs **after reproducing the failure first**.

**Live confirmation status: DEC-031.** No mock reproduces a real 5xx from claude.ai. The failure-state check:
open Claude with the Navigate panel showing Plan usage, break the request (log out in another
tab, or block `claude.ai/api/organizations/*/usage` in devtools), reopen the panel. Expect
**"Usage data unavailable"**, not a permanent "loading…".

---

## v12.7a — Thirteen Korean translations existed and none was ever read (found live 2026-08-02)

**Status:** FIXED in v12.7a (PR #71) | **Severity:** Medium — a translated product rendering
English to the one user it was translated for | **Found by:** owner, live-testing v12.7 |
**Age:** pre-existing; the keys and the panel were written at different times and never joined

### Symptom

With the interface language set to Korean, the **Tools panel was entirely English** — Image
Gallery, Exports, and the three export options. Everything else the owner checked (topics,
bookmarks, search, the orbital labels) was correctly translated, which is what made it look
like a gap in the translation table rather than a wiring fault.

### Root cause — the translations were already there

`grep -c "i18n('<key>'"` over every key in the `en` table:

```
imageGallery  0    exportFull           0    exportSummary      0
noImages      0    exportFullDesc       0    exportSummaryDesc  0
goToMessage   0    exportBookmarks      0    moreToolsSoon      0
downloadImage 0    exportBookmarksDesc  0    imageDownloaded    0
                                                openedInNewTab  0
```

**Thirteen keys, thirteen Korean values, zero call sites.** `buildToolsPanel` and
`renderUsageBars` rendered English string literals unconditionally. Only one string in the whole
change had to be authored (`exports` → 파일 내보내기); the rest was connecting what existed.

**Why nothing caught it.** A dead i18n key is invisible from every angle: the table is correct
in isolation, the render code is correct in isolation, the suite asserts on English fixtures and
so cannot tell a translated panel from an untranslated one, and there is no type system to
notice an unreferenced key. It took a native speaker opening the panel.

### The part that was not a wiring fix

`formatResetTime` built its output by concatenation:

```js
'resets ' + dayName + ' ' + hr12 + ':' + minStr + ' ' + ampm
```

Korean puts the meridiem BEFORE the time (오후 3:05). **Concatenation hard-codes word order**, so
no substitution of translated fragments can fix it — the phrase had to become a template
(`'{day} {ampm} {time} 초기화'`) resolved through `i18n(key, replacements)`. That capability had
existed since the helper was written, with one prior user.

### Verification

- **English byte-identical, measured:** `formatResetTime` extracted from both builds and run over
  **58 cases** — every minute-bucket boundary and every weekday × hour reaching the date branch.
  **0 differences.**
- Tools panel rendered and read in both languages from a real page: 이미지 갤러리 / 파일 내보내기 /
  전체 대화 / 북마크만 / 요약; Plan usage renders `수 오후 3:05 초기화`.
- Suite 1120/1120 both engines; en↔ko key parity 66/66 → **78/78** (the wiring added 13 keys and
  removed one — `session`, which `usageSession` superseded and which this change itself orphaned).

### Fixed alongside

- **Three unreachable fallbacks that disagreed with what renders.** `|| '<English>'` fires only
  when a key is ABSENT; these keys exist, so the branch was dead — and its text differed from the
  table value that actually renders, meaning the code claimed the old English wording was
  preserved when it was not.
- **A typo that had never been displayed:** 더 많은 도구가 **곳** 추가됩니다 — 곳 is "place", should
  be 곧 "soon". It sat in the table unrendered since the string was written.

### Accepted limitation (owner-confirmed)

Switching language **without reloading** leaves Tools mixed: the gallery header re-renders on
panel open and updates immediately; the exports section is built at injection and does not. This
is the existing "refresh to apply" contract — the switch handler updates only dot labels and
panel headers, and the toast says so. The owner: *"that is a limitation i am willing to accept
since we already warn about it anyway."* Rebuilding the panel on switch was rejected as larger
than the contract warrants.

---

## v12.7 — The Summary tokenizer discarded Korean entirely (raised in review 2026-08-01)

**Status:** FIXED in v12.7, awaiting live confirmation | **Severity:** High for the affected user —
every content-derived Summary feature silently empty | **Found by:** GitHub Codex, reviewing PR #68 |
**Age:** pre-existing since the Summary was built; not introduced by v12.5/v12.6

### Symptom

Nothing visibly fails. On a conversation written in Korean, the Summary panel generates, reports
correct message counts, and shows **"No topics detected."** with no key points and a conversation
map that finds no structure. Korean is the product's only translation (`I18N.ko`, added for one
specific user), so that user sees a fully translated interface wrapped around an analysis that has
nothing to say — which reads as "this conversation had no topics", not as a defect.

### Measured before any fix — the function itself, not the pipeline

Context: Playwright Firefox 146 **and** Chromium (identical results), page realm, the REAL shipped
`_sumTokenize` driven through `probes/check-tokenizer.js`. Pure string work with no host-object or
cross-compartment surface, which is why the page realm is adequate here and is not adequate for
`fetch` (DEC-019).

| input | tokens | note |
|---|---|---|
| pure Korean sentence (24 chars) | **0** | the whole claim, on the function it is about |
| Korean same-topic pair | overlap **0.000** | every segmentation level reads this |
| Korean cross-topic pair | overlap 0.000 | indistinguishable from the above |
| ten 2-syllable Korean nouns | **0 of 10 kept** | the second, unnoticed cause |

**And English was damaged more than the roadmap recorded.** `café` → `caf` was known. Measured:

| written | tokenized as | |
|---|---|---|
| `café` | `caf` | truncated |
| `naïve` | — | vanished (all fragments below the length floor) |
| `résumé` | **`sum`** | replaced by an unrelated real English word |
| `était` | `tait` | |
| `déjà vu` | — | vanished |

`résumé` → `sum` is corruption rather than loss: a word nobody wrote enters the topic list.

### Root cause — two English assumptions, one of them not on the roadmap

1. `[^a-z0-9\s]` is an ASCII whitelist. Hangul and diacritic Latin were replaced with spaces.
2. `w.length > 2` encodes "2-letter words are function words", true of English (*of, to, is*) and
   false of Korean, whose commonest **content** words are exactly two syllables — 인증 (auth),
   세션 (session), 토큰 (token), 권한 (permission). Fixing only (1) still discarded them.

### The whole-pipeline measurement, and a conclusion that reversed twice

Five cumulative variants scored against the payload generator's KNOWN topic changes, four payload
shapes × two engines (`probes/build-tokenizer-variants.js` + `probes/run-map-harness.js`,
`PAYLOAD_LANG=ko`). Firefox and Chromium agreed on every cell.

| build | found (of 32) | spurious |
|---|---|---|
| shipped, ASCII-only | 12 — *and only from incidental filenames/turn numbers* | 36 |
| + wider character class | 28 | 12 |
| **+ script-aware length (SHIPPED)** | **28** | **11** |
| + Korean stop-word list | 27 | 11 |
| + particle normalization + stop list | 30 | 10 |
| + particle normalization, no stop list | **31** | 13 |

> **RETRACTION.** An earlier version of this table reported particle normalization as
> *worse*, and the rejection was written on that basis. **That comparison was invalid**: the
> payload generator drew topic-block lengths from the same LCG as the text, and Korean
> sentences consume a different number of draws, so Korean was scored against a **different
> ground truth** than English — 9 boundaries in different places rather than 8 (GitHub Codex,
> PR #70). With the schedule made language-independent and every variant re-run, the ordering
> **reverses**: particle normalization leads on recall (31/32 vs 28/32).
>
> **The rejection is NOT supported by measurement and is no longer claimed to be.** v2 ships
> on grounds independent of the score — it keeps Korean in the segment-count regime English is
> calibrated and live-confirmed in (~278 initial segments vs ~22–85), and it adds no
> hand-maintained particle list that can merge distinct words. This metric has reversed three
> times, once per measurement defect corrected. The live check is the arbiter (DEC-031).

Note the first row: the broken build was **not** scoring zero. A realistic Korean technical
conversation contains some ASCII — filenames, turn numbers, code — so the old tokenizer found 12
boundaries out of that residue. Structure drawn from noise looks exactly like structure.

**These numbers are the CORRECTED sweep, and the correction is worth recording.** The first
sweep patched only `_sumTokenize` in each variant, leaving the pre-v12.7 `< 3` and `> 2` guards
in `_sumExtractTopicsFromText` and `_sumExtractTopics` — so every variant was scored against a
downstream that differed from the shipped build, and those topic lists feed both labelling and
the merge's `_sumTopicOverlap`. Found by GitHub Codex on PR #70. **Then a third defect: the
payload's ground truth was itself language-dependent** — block lengths were drawn from the same
LCG as the text, and Korean sentences consume extra draws, so Korean was scored against 9
boundaries where English had 8, in different places. Fixed by deriving the schedule from a
throwaway English render (`computeSchedule`), which leaves the English payload byte-identical.

**The corrected sweep is the table above, and it REVERSES the earlier ranking.** v2 does not win
on both axes: particle normalization reaches 30/32 with 10 spurious and 31/32 with 13, against
v2's 28/32 with 11. The rejection of particle normalization was written on the invalid
comparison and is **retracted** — see the block above the table.

**What ships, and why it is not the score.** v2, on two grounds that do not depend on the
measurement at all:
- it keeps Korean in the segment-count regime English is calibrated and live-confirmed in
  (~278 initial segments, versus ~22–85 under particle stripping — a regime nothing in this
  project has been validated against); and
- it adds no hand-maintained particle list, which can over-strip and merge genuinely distinct
  words (the ≥2-syllable stem guard bounds that risk but does not remove it).

**The mechanism that made particle stripping *look* wrong is still worth knowing**, because it is
about the segmenter rather than about Korean: segmentation reads the CONTRAST between adjacent
blocks, not absolute cohesion. Collapsing surface forms raises overlap everywhere, including
between unrelated blocks that share ordinary words. That predicts a *precision* cost, and the
corrected numbers do show particle-without-stop-list drawing the most spurious cuts (13). What it
does not support is the recall claim that was made.

**Four corrections to one comparison.** Single config → four shapes; variants → shipped
downstream; per-language ground truth → shared answer key; and finally the cross-language claim
scoped to within-language only (message SHAPES still differ: 5 paragraphs vs 3, 371KB vs 232KB).
Each correction narrowed what the metric was allowed to say. **A number that has been wrong four
times should not decide a design question** — which is why the live check is the gate here
(DEC-031), and why what ships rests on regime and maintainability rather than on the score.

### Fix

Character class → `[^a-z0-9\u00c0-\u024f\uac00-\ud7a3\s]`; minimum token length → 2 when the
token contains Hangul, 3 otherwise. Nothing else in the function changes.

**English is byte-identical**, measured rather than argued: 32/32 map fingerprints against an
explicit pre-change ref, both engines, sizes 2/3/25/147 × vocab 1,4 × para 1,3.

### Cost of the change, and a measurement that reversed itself

The new filter runs one extra regex test (`HANGUL_RE.test(w)`) **per token**, inside a pipeline
that has a documented history of freezing the tab. Measured rather than waved away.

**Invariant first:** tokenize CALL COUNTS and CHARACTERS TOKENIZED are identical to baseline at
every configuration — 902x/2.8M, 1065x/2.6M, 908x/7.6M, 1136x/6.6M (firefox, q=147). The same
work is being done on the same input; only the per-token predicate changed.

**Microbenchmark of the predicate itself** (Node, 1.53MB of English text, medians of 12
interleaved runs after warming BOTH implementations): old 40.9ms, new 43.9ms — **+7.4%** on the
tokenize term. At the largest synthetic config the whole map is ~600ms with ~270ms of
tokenizing, so this is roughly +20ms against a live generate of ~1.2s. Immaterial, and the
owner's standing rule is correctness over optimization regardless.

**The reversal, recorded because it is the project's own rule catching the project:** the FIRST
run of that benchmark reported the new tokenizer **68% FASTER**, which is impossible for strictly
added work. Cause: old was benched first and new second, so V8 had JIT-warmed the shared code
path by the time the second ran. Warming both implementations first and then interleaving
A/B/B/A gave +7.4%. **A microbenchmark that runs A then B measures the order as much as the
code.** Wall-clock map times were NOT used for this conclusion: this machine was running a
full two-engine Playwright suite concurrently, and timing taken under contention is not a
measurement (CLAUDE.md).

### Blast-radius checks that came back clean (recorded so they are not re-derived)

The tokenizer runs on ~1MB+ of **attacker-influenceable** text (an AI conversation can contain
anything) inside one synchronous main-thread block, so the widened class was checked for
regex-denial-of-service and for new cost paths. All clean, measured:

- **No catastrophic backtracking.** The lazy fence pattern ` ```[\s\S]*?``` ` on 60,000
  unterminated backticks: 2.0ms. Inline-code and URL patterns: sub-millisecond. Scaling is
  linear across n = 1k/5k/20k/60k.
- **The widened class is not more expensive** — character classes are linear regardless of how
  many sub-ranges they carry. On 200,000 adversarial characters: old class 96.4ms, new class
  64.5ms.
- **Korean does not create a new O(n²) term.** `_sumDeduplicatePoints` is the historic quadratic
  (fixed in v12.4 by stopping at the cap), and it is fed by `KEY_POINT_PATTERNS`, which are
  ENGLISH regexes — a Korean conversation matches none, so it yields zero candidates and the
  dedup pass does strictly less work than in English, not more.
- **Layer 3 clean:** the change touches no page global, no `unsafeWindow`, no `fetch`/`history`
  patching. Every caller reaching `_sumTokenize` passes a string (`_sumBuildTimeline` guards
  every `text` with `|| ''`), so the unguarded `.toLowerCase()` is unreachable with a non-string
  — and that is pre-existing shape, not something this change introduced.

### Why CI could not have caught this, and what now can

Every fixture in the suite was written in English, so a tokenizer returning `[]` for an entire
language was invisible — the same "structurally cannot fail" shape that let fixed 3-message
chunking survive v12.5's whole review. The new `Claude (Korean conversation + index)` entry is the
suite's first non-English fixture. It asserts topics contain **Hangul** rather than merely existing
(the fixture also holds ASCII turn numbers, and a tokenizer picking up only those would produce a
non-empty list of pure noise), and asserts sub-segment starts at `[0, 27, 55]` — the same positions,
from the same topic rule, as the English fixture. The base message text had to become Korean too:
built on the English base text, the fixture would still have handed the old tokenizer English
tokens in every message and could not have gone red.

### Limits, stated so they are not re-described later

- Fixed for **English and Korean**. NOT "Unicode support". Japanese and Chinese are not
  space-separated, so no character class can segment them; they are excluded on purpose, and
  `probes/check-tokenizer.js` T8 pins that limit as an assertion.
- **Key points are still unavailable in Korean** — `KEY_POINT_PATTERNS` is a set of English
  regexes, a different mechanism no tokenizer change reaches.
- **Korean sub-segment labels carry particles** (세션이 rather than 세션). A display-only
  normalizer would fix the reading without touching any measure; not bundled, and the live check
  is the right instrument for deciding whether it is wanted.

---

## v12.6 — Conversation-map sub-segmentation was not content-driven (found live 2026-08-01)

**Status:** FIXED in v12.6, awaiting live confirmation | **Severity:** Medium — the map's second level was noise, no data loss |
**Found by:** owner, live v12.5 pass on the real ~147-question conversation | **Age:** pre-existing,
unrelated to v12.4/v12.5 (those changed WHEN sub-segments are built, never HOW)

### Symptom

Every sub-segment covers exactly three messages — `msgs 1–3`, `4–6`, `7–9`, … — and their labels
are near-identical variants of one topic ("sweep / edge", "edge", "edge / space", "edge / real").
The owner's words: *"the subsegments only lasting two messages per each… the list is getting a
little too long… those are almost identical messages and concepts, but our sub-segments separate
all of them."* The reported spans were `msgs 8–10`, `20–22`, `181–183`, `80–81` — every row two
or three messages wide. Top-level segments behaved correctly throughout, and the owner confirms
they still do after the fix.

### Reproduced synthetically before any fix

From the committed fingerprints (`probes/run-map-harness.js`, Firefox, q=147, `VOCAB_MULT=4
PARA_BOOST=3`): **92 sub-segments, of which 90 are exactly 3 messages** (histogram
`{3: 90, 4: 2}`); at `PARA_BOOST=1`, `{3: 91, 4: 1, 5: 1}`. Sample labels from one segment:
`Cookieing / Sessioners [0-2] | Providerally / Providering [3-5] | Tokening / Sessioners [6-8] |
Loginally / Grant [9-11]` — the live pattern exactly.

### Root cause

`_sumBuildSubSegments` splits when `_sumWordOverlap(msg.text, last-4-messages-joined) <
SUB_THRESHOLD (0.42)`. `_sumWordOverlap` normalizes by **`max(|A|,|B|)`**, so a single message
(~30 unique content words) compared against a four-message window (~700) has a **ceiling near
0.04**. The threshold is unreachable, so *every* message splits, and 100% of the visible structure
comes from the post-pass that absorbs fragments smaller than three messages — which stops at
exactly three. The result is fixed-size chunking wearing a topical label.

Two things follow, and both matter more than the symptom:

1. **The function's comment claims behaviour the code does not have** ("Detects genuine topic
   shifts… Purely content-driven — no count-based caps"). This is the comment-versus-code class
   CLAUDE.md warns about, and it is why the defect survived: the code reads as if it works.
2. **The top level has the same broken comparison** — 0.15 is also unreachable against a
   four-message window, which is why the live conversation produced ~218 initial segments from
   ~294 messages (DEC-039). The top level only *looks* right because `_sumMergeExcessSegments`
   collapses it to ≤5. The sub level has no equivalent cap, so its degeneracy is visible.
   **The top level is accidentally good, not correct** — worth knowing before anyone "fixes" it.

### Fix (v12.6, DEC-040)

Boundaries now come from a **lexical-cohesion valley** pass, not a similarity threshold. Cohesion
is measured at every gap (4 messages either side, vocabularies unioned from per-message token
sets), each gap is scored by **valley depth** — how far below the nearest local peak on each side
— and cuts are taken deepest-first where depth reaches `max(0.15, half the deepest valley in that
segment)`, keeping runs ≥ 6 messages. The bar is a share of the strongest signal present rather
than a z-score: a mean+sd cutoff is computed from a sample containing the valleys it is looking
for, so it can see neither a lone outlier in a small sample nor many outliers at all (both
measured — see DEC-040).

**A threshold could not be rescued by choosing a better number, and that was measured, not
assumed.** The first attempt fixed the normalization (`min` instead of `max`) and used 0.65; it
scored **7/8 boundaries on one payload and 2/8 on another** that differed only in message length.
How similar two adjacent messages look depends on how long they are and how wide the vocabulary
is, so any constant is right for one conversation and wrong for the next. Depth relative to the
segment's own distribution has no such dependence.

Scored against the payload's known topic changes, summed over four payload shapes:

| build | true topic changes found (of 32) | spurious |
|---|---|---|
| pre-fix (`max`, 0.42) | 31/32 | **346** |
| containment threshold 0.65 + cap | 24/32 | 14 |
| **v12.6 — cohesion valleys** | **31/32** | **9** |

The pre-fix build matched on recall only because a boundary every three messages hits everything
by accident. The property that matters is that **one setting of the relative cutoff works across
all four shapes** where no similarity threshold did — including the short-message/wide-vocabulary
config that a constant could not handle at all (**2/8 → 8/8**). Sub-segments are 9–41 messages
instead of uniformly 3; the test mock's map went from 27 sub-rows to 4.

**The count cap is a safety net, not the mechanism** — verified by disabling it: identical results
on three of four configs, and on the fourth it only removes two 6-message fragments.

### LIVE-CONFIRMED 2026-08-02 (owner, Firefox + Tampermonkey, real ~147-question conversation)

Status moves to **RESOLVED**. The owner's words on the v12.6 map: *"this looks a lot more healthy…
some of them are about 10 messages, some of them are 30 messages, some of them are 60 messages.
This is exactly how we do this — like a group of similar topics."* Two further observations worth
keeping:

- **The row count is now navigable:** *"it should technically fit within one page, or maybe just a
  little bit of scroll"* — against dozens of 2–3 message rows before.
- **Rows correspond to topics, not to arbitrary spans:** *"I probably wouldn't have 147 different
  topics in a 147-question conversation"* — which is the whole point of the change, and the
  clearest statement of what the old behaviour got wrong.
- **The top level is correct and was never the problem:** *"even the big topics also seem to be
  working perfectly."*

DEC-031 satisfied for v12.6. No density retune requested — `SUB_MAX` and `DEPTH_SHARE` stay where
the measurement put them.

**Rejected after measuring:** capping by merging the most similar adjacent PAIR — the top level's
rule. A merged sub's six-term topic union overlaps with everything and runs away: one 221-message
row beside six 3-message rows, recall 8/8 → 2/8. Smallest-first cannot run away.

---

## v12.2 — Every Gemini Question Was Prefixed "You said" (2026-07-30)

**Status:** RESOLVED | **Severity:** Medium — every text surface on Gemini contaminated, no
data loss | **Found by:** owner live observation (Firefox + Tampermonkey), root-caused same day
by live DOM probe (Chromium, page realm, owner's account)

### Symptom

Every row in the Navigate panel on gemini.google.com read *"You said …"* in front of the
question. Counts were right, clicks worked — only the text was wrong. Less visibly, the same
prefix reached Search matching, exports, and Summary input; assistant text carried a matching
*"Gemini said"* prefix (unnoticed live because assistant text has fewer visible surfaces).

### Diagnosis

Gemini added hidden screen-reader sender labels to its turn DOM sometime between the Feb 16
2026 inspection and Jul 30 2026:

- `span.cdk-visually-hidden.screen-reader-user-query-label` → "You said" — **inside
  `div.query-text`**, the primary user selector target, as its first child
- `h2.cdk-visually-hidden.screen-reader-model-response-label` → "Gemini said" — inside
  `.response-content`, which is the AI selector chain's live match

`_cleanText()` structurally strips hidden labels by class — but it only knew `sr-only`
(ChatGPT/Claude's convention). Gemini is Angular; Angular CDK's hidden-content class is
`cdk-visually-hidden`, which sailed through every reader. One predicate
(`_isSrOnlyClassList`) serves both `_cleanText` and the export walker's `isUIChrome`, so a
single gap contaminated every surface at once.

### Fix (v12.2)

`_isSrOnlyClassList` also matches `cdk-visually-hidden` (plain whole-token regex — Angular
never variant-prefixes it), and `_cleanText`'s fast-path selector gained
`.cdk-visually-hidden` so the two paths keep agreeing. The Gemini mock reproduces both labels
at their measured positions, and an opt-in `expectedFirstQuestion` assertion pins the exact
text — red on the unfixed code with precisely the live symptom
(`"You saidHow do neural networks learn?"`), green with the fix, and mutation-verified against
the slow-path regex. The fast-path half is recorded in the fixture as test debt: proving it
independently would require racing icon injection (the DEC-025 assertion shape).

### Bookmark ripple — handled by existing machinery

Gemini bookmarks created while the label leaked have "You said" baked into their content
hash. `_bmLegacyIdSet` already tries a `_textAsLegacy` candidate — raw text minus our icon,
which **is** the label-included read — so those records keep matching after the fix. Records
from before Gemini's DOM change and records created after the fix both hash label-free text
and match via the current form. No migration needed.

### What was NOT fixed here, and why

The probe also found the AI primary selector dead (`div.model-response-text` — the class
moved onto a `structured-content-container` element) with the chain surviving on
`.response-content`, which over-captures the label announcer and the response footer. The
re-chain is deferred: nothing in the suite asserts AI text today, so the change would be
unprovable (DEC-032). It lands with the Summary/Export fixture batch, which gives AI text
its first assertions. Details in `DOM-REFERENCE.md` → Gemini.

### The general lesson

`sr-only` is a convention, not a standard. Every UI framework family has its own hidden-text
idiom (Tailwind `sr-only`, Angular CDK `cdk-visually-hidden`, Bootstrap `visually-hidden`),
and a strip list built from the platforms already handled says nothing about the next
platform — or the next redesign of a handled one. When question text grows an unexplained
prefix, diff the platform's hidden-label classes against `_isSrOnlyClassList` first.

---

## v12.1 — Every Pre-v12.0 Bookmark Was Dead, and the Preview Was Not Quoting the Message (2026-07-29)

**Status:** RESOLVED (16/16 recovered on the owner's live conversation) | **Severity:** High —
distribution blocker | **Found by:** owner live test of the merged v12.0 build

### Symptom

Clicking a bookmark created before v12.0 did nothing, or reported failure. After the first
migration attempt the panel filled with *"This bookmark predates v12.0 and could not be
located — please recreate it."* on nearly every row, while one or two rows worked. Console:

    [ACN bookmarks] legacy migration: 0 upgraded, 0 ambiguous, 16 unmatched, 3 already keyed

New bookmarks were fine. Only old ones failed, and they failed **silently before v12.1** —
the "could not be located" message is itself part of the fix.

### Diagnosis

A pre-v12.0 bookmark stores `contentHash` (FNV of the message text + its DOM enumeration index)
and a `preview`. It has no message uuid. `orbScrollToBookmark` needs a uuid to enter the jump
bridge that pages Claude's virtualizer to an unmounted message; without one it can only match
against **mounted** rows. With 3–7 of 147 turns mounted, a legacy bookmark resolves only in the
rare case that its message happens to be on screen. The records were not corrupt — they were
keyed to an identifier the v12.0 architecture no longer uses.

The migration therefore has to *re-derive* the uuid from the evidence the record does carry.

### The two wrong turns, and what actually fixed it

**Wrong turn 1 — assuming the preview quotes the message.** Rule A (preview is a prefix of the
message text) recovered 0. The previews began with our own `⚑` bookmark glyph: pre-v12.0
previews were captured before `_cleanText` learned to strip it. Stripping the glyph and adding
rule B (the message's first 40 characters appearing anywhere in the preview) recovered **7 of
16** — every one of them a *question*.

**Wrong turn 2 — declaring the remaining 9 unrecoverable.** Those previews read like
*"Analyzing the tradeoffs between two scheduling strategies"* — Claude's collapsed **activity
summary**, not the answer text. The conclusion was that the source text no longer existed. It
did: the summary rides in the payload's thinking blocks, in a field `ciBuildIndex` already
walked (for `thinkingChars`) and threw away.

**What settled it was measuring the payload rather than guessing a third time.** The owner's
real 297-message conversation was fetched through Chromium using the userscript's own URL
parameters:

    ?tree=True&rendering_mode=messages&render_all_tools=true&consistency=strong

**61 thinking blocks, 55 carrying `summaries: [{ summary }]`.** Two things fell out that no
amount of reasoning would have produced:

1. The shape is `summaries[].summary`, so the extractor is three lines.
2. **The DOM header truncates the summary for display.** The captured preview holds a truncated
   — and usually *doubled*, header text repeated — copy while the payload holds the full text.
   Whole-string prefix matching fails **in both directions** on 3 of the 6 live shapes. A
   40-character bidirectional probe binds all 6, each uniquely.

Live result after that commit: **16/16**.

### The evidence ladder (DEC-034)

| Channel | Class | Rule |
|---|---|---|
| A | inference | preview is a prefix of the message text |
| B | inference | the message's first 40 chars appear anywhere in the preview |
| C | inference | preview matches a thinking-block activity summary (40-char bidirectional probe) |
| Harvest | **proof** | the stored `contentHash` reproduces against mounted rendered text |

All four are sender-scoped: a bookmark on a question never binds to an answer. A/B/C are
uniqueness-gated — a second candidate returns `-2` and the record is marked `ambiguous` rather
than bound — and floored, so a short preview refuses instead of matching loosely. The harvest
cannot guess (reproducing a 32-bit hash is proof at ~2⁻³²), so it is exempt from the gate and
is allowed to **correct** an inference binding.

### Two review findings worth knowing about

**Rule C's reverse probe had no floor on the preview.** The needle is `want.substring(0, 40)`,
which is only 40 characters when the preview *has* 40. A 14-character preview degraded it to an
unbounded substring test and bound permanently on incidental overlap. The comment above it
asserted the opposite ("uniqueness is the gate that makes 40 chars safe"). Fixed with an
explicit `want.length < BM_LEGACY_PROBE → continue` and a floor on rule A.

**Inference committed before proof and destroyed it** (DEC-035). `_bmCommitLegacyUpgrade`
overwrote `contentHash` with the uuid — the exact input the proof channel needs — so a wrong
inference became permanent *and* unverifiable. The hash is now preserved as `legacyHash`,
records carry `boundBy: 'proof' | 'inference'`, proof runs first, and it may overwrite an
inference binding (logged as `harvest CORRECTED`).

### Diagnosing this yourself

Open the console on a Claude conversation. The migration prints a status line every index
generation, and one block per unresolved record:

    [ACN bookmarks] legacy UNMATCHED  id=… kind=ai-msg  preview="…"  summaries=61  bestSummaryPrefix="…"

`summaries=0` on a conversation that clearly has thinking blocks means the payload shape moved —
that is the regression signal for rule C, whose shape is measured on n=1 conversation. A row
that reports `ambiguous` is the uniqueness gate refusing, which is working as designed:
recreating that bookmark is correct, a guessed binding is not.

### Also fixed in this cycle — the attachment-headed Q#1

A conversation whose first question is headed by an attachment chip failed to resolve on arrival:
the jump landed, then reported the message was not rendered. The extreme-row guard treated the
head like the tail and rejected the correct row. It was fixed by scoping the guard to the tail
only (`if (exIsTail && !rows[xr].isUser) break;`).

The reproduction is the more useful part of the story: the fixture knob meant to model a chip row
was **vacuous** — `CHIP_ROWS.indexOf(i)` inside `buildRow(index)`, so `isChip` was always false —
and two A/B experiments ran against a fixture that could not fail, appearing to *disconfirm* the
correct hypothesis. See DEC-032. If a knob is supposed to change behaviour, assert the property
it models and mutation-verify it.

---

## v12.0 pre-merge — Two Load-Path Bugs a Fixture Default Hid for a Whole Release (2026-07-28)

**Status:** RESOLVED | **Severity:** High (both) | **Found by:** local Tier 3 blast-radius lens

Both shipped in v12.0, survived a 23-round independent review, and executed on ordinary use.
Neither was subtle in the code. Both were unreachable in CI because of **one constant each**
in the test fixture.

### Symptom 1 — the page throws on every conversation load

Repeated `RangeError: Maximum call stack size exceeded` into the host page on every load and
every conversation switch. Our scan pipeline dead for the duration; the panel showed nothing,
not even the DOM fallback the code comments promised. Self-healing once the fetch landed, so
easy to dismiss as noise.

### Diagnosis 1

`ciLoadIndex` invokes its `done` callback **synchronously** on the in-flight early return:

    if (_ciInFlightCid === cid) { if (done) done(false); return; }

`_ciConversationId` is assigned only on success or degrade, so for the whole fetch window it is
`null` and `scanConversation`'s not-ready guard (`_ciConversationId !== ciGetConversationUuid()`)
is permanently true. The callback calls `scanConversation(true)`. So the second scan to land
inside the window recurses: scan → load → `done(false)` → scan → load → … with nothing in the
cycle mutating the state that would end it. The `RangeError` escapes `scanConversation`
entirely, which is why no frame ever reached the DOM scan.

**Why CI was green:** the GM fixture answered in **5ms**. The recursion needs a second scan to
land inside the fetch window; at 5ms none ever does. The MutationObserver debounce is 500ms and
the real payload takes ~2.1s.

### Symptom 2 — hundreds of MB/hour on an idle tab

With the tab open and untouched, the full conversation payload re-downloaded every ~15.5s,
forever, on any conversation containing an artifact or tool use.

### Diagnosis 2

`_ciAssistantStale()` returns true once a signature repeats across two scans and **never clears
it**, so every later scan returns true immediately. The resync fires, succeeds, observes the
same mismatch — because refetching cannot fix it — and fires again. Rendered tool output
appears in DOM text but deliberately **not** in the API's `content[]` text blocks
(see `ciExtractText`), so an artifact-bearing answer mismatches *by construction*, and the
growth disjunct had no `toolChars` guard unlike the suffix one.

The exponential backoff could never help: it classifies **failure** reasons, and this loop is
driven entirely by **successes**. The comment at `_ciRetryDelayMs`' declaration describes this
exact cost as the thing backoff was added to prevent.

**Why CI was green:** the fixture's API text always equalled the mock's DOM text, so no
mismatch could exist.

### Solutions considered

**Recursion.** (a) Defer the in-flight `done(false)` with `setTimeout` — rejected: converts a
stack overflow into a busy async spin, which is harder to diagnose, not safer. (b) Guard in
`scanConversation` against re-entering when a load is already in flight — chosen: the in-flight
load's own completion callback already rescans, so the re-entry was pure redundancy.

**Refetch loop.** (a) Clear the mismatch signature after a successful rebuild — rejected, and
this is the subtle one: the rebuild is what *completes* each cycle, so clearing there reinstates
the loop exactly. (b) Key consumed signatures by index generation — rejected for the same
reason, since every refetch mints a new generation. (c) One resync per distinct signature —
shipped first, then refined twice more (see below).

### Fix

    // scanConversation
    var ciLoadInFlight = _ciInFlightCid !== null &&
                         _ciInFlightCid === ciGetConversationUuid();
    if (!ciLoadInFlight && (_ciStatus === 'idle' || ... )) { ... }

    // _ciAssistantStale — final form, after two further Codex rounds
    if (_ciResyncedSigs[sig]) return false;
    if (_ciAwaitingResyncSig) {
        var sigSurvived = (sig === _ciAwaitingResyncSig);
        _ciAwaitingResyncSig = '';
        if (sigSurvived) { _ciMarkResyncedSig(sig); return false; }
    }

The signature rule went through four versions before settling on **consume only when the
signature SURVIVES its own refetch** — that is the only discriminator that separates "a
mismatch no refetch can fix" from "genuine staleness that was already resolved". Suppressing at
trigger time pinned Navigate/Search/Summary/Export to the wrong branch when cycling regenerated
alternatives (A → B → A → B).

### Results and verification

Reproduced **before** fixing, per DEC-027, by changing one fixture constant each:

| Reproduction | Old build `6bc7ed2` | Fixed |
|---|---|---|
| latency 5ms → 2100ms | RangeError storm, 2 entries fail | 189/189, zero page errors |
| tool-shaped row, 50s idle | 5 fetches (715, 1238, 16744, 32244, 47746ms), cadence continuing | 2 fetches, then silence |

Both are now permanent ancestor-gated suite entries (`Claude (slow API — load recursion
guard)`, `Claude (tool-shaped row — refetch loop guard)`). The recursion guard needed **no new
assertion** — the pre-existing "No uncaught page errors" catches it once the latency is
representative. That is the whole lesson, recorded as **DEC-028**.

---

## v12.0 — Claude Virtualized Its Message List (2026-07-26)

**The first Layer 4 "state break": the platform kept the data and stopped putting it in the DOM.**

### Symptoms

- Navigate panel shows only 3–6 questions no matter how long the conversation is
- The list *changes as you scroll* — it follows the viewport, not the conversation
- Search finds nothing for text you can clearly remember writing
- Summary segments only the last few turns
- Exported markdown is missing almost everything, but its header states a message count as if complete
- Context bar reads implausibly low (e.g. 19%) while the turn counter is red
- A bookmark jumps to the *wrong message* and highlights it as if correct
- **No errors anywhere.** Console is clean. Everything looks like it is working.

Measured on a real conversation: panel showed **4 questions; the conversation had 147.**

### Diagnosis

Run this in the console on a long claude.ai conversation:

```js
document.querySelectorAll('[data-testid="user-message"]').length
```

If that returns a single-digit number on a conversation you know is long, the message list is virtualized. Confirm it recycles rather than lazy-loads by scrolling the full length and re-running: with lazy loading the count grows and stays grown; with recycling it stays flat.

Live measurements that confirmed it:

| Probe | Result |
|---|---|
| Mounted user turns | **3** of 96 |
| Scroll sweep 0 / 25 / 50 / 75 / 100% | same 3 at every position |
| Cumulative unique turns | **3** — never accumulated |
| `window.scrollY` | `0` throughout |
| Scroll container | `scrollHeight` 124,064 / `clientHeight` 746 |

### Root cause

Claude virtualizes the message list **with recycling**: ~3–5 turns mounted, everything else unmounted and torn down. `document.querySelectorAll()` is no longer a complete record of the conversation.

This is **not** a selector break. The selectors matched correctly — there was nothing else in the DOM to match. Changing selectors cannot fix it.

### Fix

Read Claude's own conversation JSON instead of the DOM. The full conversation is already in the browser — Claude's client downloads it on page load and chooses to render a window of it.

See DEC-021 for the endpoint, the tree-walk algorithm, and why this is *not* the fetch interception that DEC-020 forbids. See DEC-022 for the Layer 4 risk category.

### Gotchas found while implementing

- **The API's top-level `text` field is empty on every message** (0 of 192). Content is in `content[]` blocks. Reading `text` yields a panel of blank rows.
- **~10% of human turns have no text block.** Large pastes become a `txt` attachment with an empty `file_name`; the body is in `attachments[].extracted_content`.
- **Root messages have a sentinel parent** `00000000-0000-4000-8000-000000000000`, not `null`.
- **Reposition only — do NOT dispatch a synthetic `scroll` event.** Measured three times with nothing changed between runs: without the dispatch the drift was exactly −360 px every time; with it, −2784 / −6249 / −6249 px, and the landing cluster moved ~6 rows past the tolerance. Dispatching makes the app run its own scroll handling, triggering an extra height-measurement pass that shifts the coordinate system mid-jump. An earlier version of this entry said the opposite, based on a Chromium result measured in a hidden window — see DEC-024.
- **The apparent "pin/autoscroll fights the jump" is not real.** A probe reported it, but `scrollTop` and cluster identity were static across all 8 samples over 3.2 s, drift was *negative* (away from the bottom), and `SNAPPED_BACK_TO_BOTTOM` was false. It is `scrollHeight` re-normalisation, which also varies per page load (387132 / 388841 / 390502 observed). Do not add a pin-interference abort.
- **A hidden tab makes all of this unmeasurable.** If `document.visibilityState !== 'visible'`, rAF and timers are throttled and the virtualizer does not run at all — programmatic scrolls appear to do nothing and large `fetch` calls hang indefinitely. Every early measurement failure in this investigation traced back to this. Check visibility before concluding anything about virtualizer behaviour, and guard the jump loop against it at runtime.
- **A background tab stalls the fetch entirely.** Chromium freezes background tabs; a 3.3 MB request hung for minutes with `bytes: 0` and even a 40-second `AbortController` timer never fired. Foregrounding the tab completed the same request in 2.1 s. If you are debugging a "hanging" API call, check the tab is focused before assuming a server problem.
- **`compareDocumentPosition` silently scrambles order** across unmounted nodes: detached nodes return `DOCUMENT_POSITION_DISCONNECTED`, matching neither FOLLOWING nor PRECEDING, so the comparator returns 0 and the sort degrades to arbitrary order.

### Why the test suite never caught this

Every mock page is static and mounts all its turns permanently, so `npm test` returned green throughout. **A suite of static mocks structurally cannot fail on a Layer 4 break.** `tests/mock-pages/claude-virtualized.html` was added for exactly this: 40 turns, 3 mounted, the rest genuinely removed from the document.

### Two CI failures the virtualized mock exposed (both in the harness, not the product)

Once `claude-virtualized.html` started doing real scroll work, Windows CI went red while
Linux and macOS stayed green. Neither cause was in the userscript.

**1. A test that passed or failed depending on machine speed.** The jump assertion
resolved the row index durably from `data-acn-jump-resolved`, then looked the row's *text*
up with `querySelector('[data-index="38"]')`. By then row 38 is usually recycled out
again — the re-render `scrollIntoView` triggers is what unmounts it. Linux landed on
window `[34..39]` and found it; Windows landed on `[41..46]` and did not, for the same
correct jump. Symptom to recognise: **`resolved row N` equals `expected row N` and the
text check still fails.** That combination means the implementation was right and the
assertion looked in the wrong place. Read identity from the mock's `MESSAGES` array via
`__mockVirtualization.rowText(i)`. See DEC-025.

**2. `--single-process` turned one renderer fault into thirteen failing platforms.**
Windows Chromium reported 13 of 16 platforms failing with
`page.unrouteAll: Target page, context or browser has been closed`, while Firefox and
WebKit on the same runner reported a single honest failure. The flag had been there since
the suite's first commit for a kernel-4.4.0 sandbox that no longer applies; it removes
crash isolation, so one renderer fault kills the browser and every platform after it.
**Diagnostic tell:** when one engine cascades and the others report one clean failure,
suspect the launcher, not the code under test. See DEC-026.

Both are the same lesson in different clothing — *a green suite on your machine is a
context-scoped finding too.* Add CI runner OS and speed to the list of contexts in
`CLAUDE.md` that can flip a result.

### The jump thrashes for ~12 s and then fails — RESOLVED in v12.0 (resolve-on-arrival)

**Resolution (2026-07-27).** The entry below is kept for the diagnostic method. The final
fix was neither text matching nor the estimator but the design: resolution moved from
before-the-scroll (global) to ON ARRIVAL (window-local) — DEC-027. Proof chain: 0a30d3b
fails 39 acceptance jumps, 1200a4b fails 24, 5f2a8be passes 222/222; live-confirmed.

### Original diagnosis — offset derivation, not the estimator

**Symptom.** On a conversation past roughly 10–20 questions, clicking a question makes
the page blink repeatedly for ~12 s, never arrives, then shows *"not currently rendered"*.
Short conversations work fine. The same click sometimes lands and sometimes does not.
The question list itself is complete and correct.

**Do not read this as an estimator that converges slowly.** Short conversations work
because the whole conversation fits inside the mount window, so the target is already
mounted and the caller's fast path runs — the settle loop never executes at all. The
loop is not converging slowly; on those conversations it is not running.

**Mechanism.** `ciDeriveRowOffset()` aligns `data-index` to the conversation path by
matching **rendered DOM text** against **the API's raw markdown**. Those need not
normalise to the same key: a question containing a code span, bold, a list or a link
differs on the two sides, and ~10% of human turns carry no API text at all (large pastes
become attachments). If no mounted user row matches, the function returns `null` and the
loop enters its blind-probe branch:

```js
var probePx = maxPx * (iterations / (CI_JUMP_MAX_ITERATIONS + 1));   // 1/9, 2/9 … 8/9
```

Eight scrolls to arbitrary document positions, each paying the 800 ms settle cap plus a
250 ms guard — **~1.05 s per iteration, ~8.4 s of forced scrolling, ~12.5 s end to end**,
dragging the viewport across the whole conversation. That is the blinking. It is
non-deterministic because it depends on which rows happen to be mounted when you click.

**Reproduced in CI**, by the `Claude (virtualized, markdown API text)` platform entry:
`EXIT=no-offset-after-probes iterations=8`, mounted set walking `0 → 13 → 20 → 29 → 36 →
45 → 52 → 62`, **18 feed mutations** against ~20 measured live.

**A second defect shares the root cause.** When the text match fails, the live-message
merge concludes the mounted rows are messages the API does not know about and appends
them as provisional questions — so the panel lists 43 where the index holds 40, and the
duplicates change as you scroll. Pinned by an explicit `KNOWN DEFECT` assertion so a
partial fix cannot pass quietly.

**To diagnose on the live site:**

```js
localStorage.setItem('acnJumpDebug', '1')   // then reload, then jump
```

Each iteration prints one line. The one that matters reads
`note=BLIND-PROBE offset=null [...]`, and the bracketed array gives, per mounted user
row, whether it matched and why not — `no-api-match` with a `domKeyHead` sample,
`empty-dom-text`, or `ambiguous-xN`. If instead you see ordinary `est=`/`actual=` lines
walking toward the target, the offset is fine and the estimator is the problem.

### Why a mock with realistic row heights did NOT reproduce it

Worth recording, because it was the leading hypothesis and it was wrong. The mock's row
heights were rebuilt from Probe A's empirical distribution — 25.7x spread, heavy-tailed,
autocorrelated, with a 6-row window whose local mean is 0.15x the global mean. The jump
still converged on the **first** interpolation.

The reason is arithmetic: for a sequence of row heights drawn from a fixed distribution,
the cumulative-height curve's *relative* deviation from a straight line falls off as
`1/sqrt(n)`. More rows makes linear interpolation **more** accurate, not less. So height
variance alone cannot explain a failure that gets worse on longer conversations, and a
mock cannot be made to fail by adding more of it.

### If it happens on another platform

The general shape: DOM-derived counts that track the viewport instead of the conversation, with no errors. Find where the platform still holds the full data (its own API or store) and read from there, keeping the DOM path as a **visibly** degraded fallback. Do not let a fallback stay silent — that is what made this invisible for so long.

---

## v11.6–v11.8 — Firefox Cross-Compartment Crisis on claude.ai (2026-03-14)

This was a three-version incident: v11.6 fixed the initial crash, v11.7 attempted to preserve SSE tracking, and v11.8 resolved the issue completely by disabling fetch interception on Firefox. Documenting the full progression because this was the first time a platform update broke an entire browser, and the debugging journey revealed fundamental limitations of Tampermonkey's sandbox model.

---

### RESOLVED — Firefox Black Screen on claude.ai (v11.6)

**Versions affected:** v10.8 through v11.5
**Partially fixed in:** v11.6 | **Severity:** Critical (entire browser page crash) | **Area:** `setupClaudeSSEInterceptor()`, SPA history patches
**Browser:** Firefox only — Chrome unaffected

**Trigger:** Claude.ai shipped a new vendor bundle on March 13, 2026 (Visualizer feature). The new bundle calls `.bind()` on `fetch` and `history.pushState`/`history.replaceState` during initialization.

**Symptom:** Navigating to claude.ai on Firefox with the userscript enabled produced a completely black screen. No UI rendered. The browser console showed:

```
Uncaught Error: Permission denied to access property "bind"
```

The error originated from Claude's vendor JavaScript, not from our userscript directly. Disabling the userscript immediately resolved the black screen.

**Why this happened:**

Firefox enforces **cross-compartment security boundaries** between a Tampermonkey userscript's sandbox and the page's JavaScript context. These are different security principals. When our userscript replaced `unsafeWindow.fetch` with a function created in the sandbox compartment, that function object lived in a different security context than the page. Firefox blocks `.bind()`, `.call()`, and `.apply()` across security principals.

Previously, Claude's code never called `.bind()` on `fetch`, so this was invisible. The March 13 vendor bundle update added `.bind(window)` calls on `fetch` during app initialization, which hit the cross-compartment boundary and threw a permission error. Since this happened during React initialization, the entire app failed to mount — producing the black screen.

Chrome does not enforce these cross-compartment restrictions on function objects, which is why Chrome users saw no issue.

**v11.6 fix:** Wrapped proxy functions with `exportFunction()` before assigning to page-context globals. This solved the `.bind()` crash — but introduced the next problem.

---

### RESOLVED — Firefox: Chat History Gone, Connectors Failed, Conversations 404 (v11.7 → v11.8)

**Versions affected:** v11.6 and v11.7
**Fixed in:** v11.8 | **Severity:** Critical (Claude unusable) | **Area:** `setupClaudeSSEInterceptor()`
**Browser:** Firefox only — Chrome unaffected

**Symptom after v11.6:** No more black screen (the `.bind()` crash was fixed), but:
- `claude.ai/recents` — "Could not load connectors directory" error banner, chat history empty ("Ready for your first chat?")
- `claude.ai/chat/<uuid>` — "Page not found" for existing conversations
- `claude.ai/new` — Worked fine (no API data needed for the new chat page)

**Console errors:**
```
[REACT_QUERY_CLIENT] QueryClient error:
    Error: Permission denied to access property "length"
    fetchFn    _ts/v1/vendor-BHs30Vqo.js:20

[REACT_QUERY_CLIENT] QueryClient error:
    RegistryFetchError: Registry fetch failed:
    Error: Permission denied to access property "length"

Error: NEXT_NOT_FOUND
```

**Why `exportFunction()` alone wasn't enough:**

`exportFunction()` makes a sandbox function *callable* from the page (fixing `.bind()`), but the function body still *executes in the sandbox compartment*. When the page calls our exported `fetch()` proxy:

1. Page calls exported wrapper → enters sandbox scope
2. Sandbox accesses `arguments` (page-context objects) → creates cross-compartment wrappers
3. Sandbox calls `_nativeFetch.apply(this, arguments)` → passes wrapped arguments to page fetch
4. Page fetch returns `Promise<Response>` → passes through sandbox boundary
5. Page code tries to access `.length`, `.headers`, `.json()` on the response → **Firefox blocks it**: `Permission denied to access property "length"`

The contamination happens at the `arguments` level — even before any `.then()` chaining. The sandbox's mere participation in the call creates cross-compartment wrappers on objects that the page then can't read.

**v11.7 attempt — fire-and-forget pattern:**

Changed the proxy to never return the `.then()` chain — call `result.then()` for the SSE tap as a side effect, always return the original `result` Promise:

```javascript
if (isClaude) {
    result.then(function(response) { /* SSE tap */ }).catch(function(){});
}
return result; // always return original
```

**This still failed.** The sandbox execution context taints the pipeline regardless of what we return. The `arguments` are already wrapped, the `_nativeFetch.apply()` call happens from the sandbox, and the returned Promise is tainted.

**Alternatives investigated and rejected:**

| Approach | Why it was rejected |
|----------|-------------------|
| Inject `<script>` tag into page | Claude's CSP (`script-src 'self'`) blocks inline scripts — confirmed in console errors |
| `GM_xmlhttpRequest` | Makes *new* requests, can't intercept existing ones — would duplicate every API call |
| `@inject-into page` / `@sandbox raw` | Loses `GM_setValue`/`GM_getValue` — bookmarks, settings, and caching all break |
| `cloneInto()` on return values | Contamination happens at `arguments` level, not just returns |
| Fire-and-forget `.then()` (v11.7) | Failed in live testing — sandbox execution context itself taints the pipeline |

**v11.8 fix:** Skip `setupClaudeSSEInterceptor()` entirely on Firefox.

```javascript
function setupClaudeSSEInterceptor() {
    // Firefox: sandbox functions taint the fetch pipeline even with exportFunction().
    if (typeof exportFunction === 'function') return;
    // ... Chrome-only fetch proxy continues below ...
}
```

Detection: `typeof exportFunction === 'function'` — this API only exists on Firefox Tampermonkey/Greasemonkey.

**Why SPA history patches are safe but fetch is not:**

`history.pushState()` returns `undefined`. There's no return value for the sandbox to contaminate. The proxy fires side effects (clearing questions, triggering rescan) and calls the original function — the page never inspects what comes back.

`fetch()` returns a `Promise<Response>` that the page immediately chains `.then()` on, accesses `.headers`, `.json()`, `.text()`, etc. Any sandbox taint on this object crashes the caller.

**What Firefox users lose:** Exact SSE token tracking from `thinking_delta` events (Path A). Context bar shows `~XX% (estimated)` using DOM text measurement instead.

**What Firefox users keep:** Everything else — navigation, search, bookmarks, summary, export, settings, SPA handling, context bar (in estimation mode).

**Permanent fix:** Requires the extension transition (WXP). A `world: "MAIN"` content script runs natively in the page context without sandbox compartments. See DEC-020.

**Key takeaway:** `exportFunction()` solves `.bind()/.call()/.apply()` permission errors but does NOT solve return-value contamination. For functions whose return values the page inspects (like `fetch`), there is no way to safely proxy them from a Tampermonkey sandbox on Firefox.

---

### RESOLVED — Turn Dots Missing on Firefox After v11.8 (Path B rendering gap)

**Versions affected:** v11.8 (initial)
**Fixed in:** v11.8 (follow-up commit) | **Severity:** Minor (cosmetic) | **Area:** Context bar rendering, Path B
**Browser:** Firefox only — Chrome unaffected (Path A takes over before anyone notices)

**Symptom:** After v11.8 resolved the fetch proxy issues, the context bar showed the estimated percentage correctly on Firefox, but the turn counter dots (which appear below the context bar and plan usage section) were completely absent.

**Root cause:** The context bar rendering has three paths:

| Path | Condition | Renders turn dots? |
|------|-----------|-------------------|
| Path A | Claude + SSE data available | Yes — `_renderTurnDots()` called |
| Path B | Claude + no SSE data | **No** — `_renderTurnDots()` was never called |
| Path C | Non-Claude platforms | Yes — `_renderTurnDots()` called |

On Chrome, Path B is a brief transitional state lasting only seconds before SSE data arrives and Path A takes over (which does render turn dots). With Firefox permanently on Path B (SSE interception disabled by DEC-020), the missing `_renderTurnDots()` call became a permanent gap.

**Fix:** Added `_renderTurnDots()` call to Path B between `_renderEstimatedBar()` and `_renderCompactionInfo()`.

**Lesson:** When a code path transitions from "brief/transitional" to "permanent" due to a platform constraint, audit everything that path renders vs. what the normal path renders. Missing calls that were invisible at sub-second durations become visible defects at permanent duration.

---

## v10.16 — Segmentation Cold-Start Bias (2026-03-10)

---

### RESOLVED — Map Always Shows One Big First Block, Then Many Tiny Blocks After

**Versions affected:** v10.11 through v10.15
**Fixed in:** v10.16 | **Severity:** Structural | **Area:** Conversation Map primary segmentation

**Symptom:** The conversation map consistently showed one large block at the start of the conversation, and then many small 1-3 message segments for everything that followed — even when the user spent 20+ messages on a single subsequent topic. Regenerating the summary produced the same pattern every time, regardless of the actual conversation structure.

**Diagnosis / Root Cause:**

The primary segmentation function (`_sumBuildConversationMap`) uses a sliding window of the last 4 messages in the current segment to score overlap against each incoming message. When overlap drops below the threshold (0.15), the segment is committed and a new one begins:

```javascript
segments.push(newSeg);
currentMsgs = [msg]; // ← resets to ONE message
```

After a reset, `currentMsgs.slice(-4)` returns an array of length 1. The next message is compared against just that one message — a single, unrepresentative data point. New-topic vocabulary diverges naturally, so overlap is low, and another split fires immediately. The cascade repeats for every message until the window stabilizes at 4 entries. A 20-message deep-dive on a new topic becomes `[1][1][1][2][15]` instead of `[20]`.

The opening topic was immune because it starts accumulating from message 1 and never experiences a reset — by the time the window logic is relevant, it already has 4 messages. Every subsequent topic suffered the cold start.

`_sumMergeExcessSegments` (which caps output at 5 segments) was unable to correct this because it only merges the most topically similar adjacent pairs — it had no way to know the fragmentation was artificial rather than topically meaningful.

**Solutions Considered:**

1. **Minimum accumulation before first split:** Require the current segment to have N messages before allowing a split. Simple, but forces early messages together even when they genuinely diverge.

2. **Adaptive threshold by window size:** Lower the split sensitivity when the window has fewer than 4 messages. Adds per-message branching logic and a new tunable parameter.

3. **Post-merge pass (chosen):** After the main split loop, absorb any segment with < 3 messages into its most topically similar adjacent neighbor. Same pattern as the existing `_sumBuildSubSegments` post-merge. Surgical — only touches small fragments, doesn't change how large blocks form.

**Fix:** Added a post-merge pass in `_sumBuildConversationMap` between the main loop and `_sumMergeExcessSegments`. Scans for segments with < 3 messages, merges each into the adjacent neighbor with the highest `_sumTopicOverlap` score, recomputes label/topics/children on the merged result, repeats until all segments have 3+ messages. Uses four pre-existing utilities: `_sumTopicOverlap`, `_sumMergeTopics`, `_sumBuildSubSegments`, `_sumGenerateSegmentLabel`.

**Result:**

| Pattern | Before | After |
|---|---|---|
| 20 msgs on one topic | `[1][1][2][15]` | `[20]` |
| Big → tangent → big | `[15][1][1][1][15]` | `[15][3][15]` |
| 10 random questions | `[1]×10` → capped to 5 mixed blocks | `[3][3][4]` |
| Single topic | `[30]` | `[30]` (unchanged) |

---

## v10.15 — Map Alignment and Sub-Segmentation (2026-03-10)

---

### RESOLVED — Sub-Segments Clustered at Top with Empty Space Below

**Versions affected:** v10.11 through v10.13
**Fixed in:** v10.15 | **Severity:** Visual | **Area:** Conversation Map

**Symptom:** In expanded mode (panel ≥ 420px wide), the left sub-segment labels all appeared at the top of their parent block. Large empty space sat below them while the right snapshot bars filled the entire zone height. The sub-segments did not correspond visually to their snapshot positions.

**Root cause:** `updateSnapshot` used `data-acn-sub-offset` attributes (cumulative line offsets stored at render time) and computed `marginTop` for each sub-segment using approximate constants (`SUB_ITEM_H = 35`, `LABEL_H = 34`). These constants were averages; actual heights varied by content, font rendering, and OS. The result was sub-segments that started at approximately the right positions for short blocks but drifted significantly in taller rows. The constants also didn't account for the snapshot zone starting from the row top while sub-segments started below the parent label+meta.

**Fix:** Replaced the marginTop approach with CSS `flex-grow` on both sides. Each sub-segment gets `style.flexGrow = childLineCount` (sum of message line counts in that sub-segment). Each snapshot message bar gets `style.flexGrow = msgLines`. `.acn-map-expanded .acn-seg-d2-children { flex:1 }` (toggled by `updateSnapshot`) makes the sub-segment container fill the available vertical space below the parent label. `updateSnapshot` then uses `getBoundingClientRect` to measure the live offset between the row top and the `childrenWrap` start, and sets matching `padding-top` on the snapshot zone. Both sides now fill proportionally based on real content weight, not estimated pixel constants.

---

### RESOLVED — Map Produced 20+ Sub-Segments for Long Conversational Segments

**Versions affected:** v10.11 through v10.13
**Fixed in:** v10.15 | **Severity:** Visual | **Area:** Conversation Map sub-segmentation

**Symptom:** A 29-message segment produced 20+ sub-segments, turning the conversation map into a long scrolling list that defeated its purpose as a visual overview.

**Root cause:** `_sumBuildSubSegments` used threshold 0.27 and minimum size 8 messages. At 0.27, any brief vocabulary shift (a greeting, a clarification question, a debugging step) triggered a new sub-segment. The threshold was appropriate for top-level segment splitting but too sensitive for within-segment secondary splitting.

**Fix:** Raised threshold to 0.42 (split only on genuine topic divergence) and minimum segment size to 12 messages. Added a post-merge pass: after the initial split, any sub-segment with fewer than 3 messages is absorbed into its neighbor (next preferred, then previous) and the merged label is recomputed from combined vocabulary. This eliminates "orphan" fragments from brief off-topic exchanges while preserving genuine sub-topic boundaries.

---

## v10.8 — Context Tracking Overhaul (2026-02-23)

Five bugs discovered through live production testing and static analysis. All fixed in commit `c45e88c` on branch `fix/v10-live-testing-polish`.

---

### RESOLVED — SSE Interceptor Had Never Worked in Production

**Versions affected:** v10.0 through v10.7.11
**Fixed in:** v10.8 | **Severity:** Critical | **Platforms:** Claude.ai only

**Symptom:** The context bar on Claude.ai always showed `(est.)` with DOM-estimated token counts, even after sending multiple messages in the same session. `_sseTokenData.exact` was never `true`. The feature appeared functional in code review — the function existed, it was called, it patched `window.fetch` — but produced no results.

**Diagnosis / Root Cause:**

The script header declared `@grant GM_addStyle`, `@grant GM_getValue`, `@grant GM_setValue`, `@grant GM_xmlhttpRequest`. When any `@grant` directive other than `none` is present, Tampermonkey isolates the userscript in a **sandboxed JavaScript environment**. In this sandbox, `window` is a Tampermonkey-managed wrapper object, not the actual browser page `window`.

`setupClaudeSSEInterceptor()` called `window.fetch = function acnFetchProxy(...)` — patching the sandbox wrapper's copy of `fetch`. Claude.ai's own JavaScript, which lives in the real page context, uses the **real** `window.fetch` exclusively. The monkey-patch never intersected with any actual network traffic.

The flag `window._acnFetchPatched = true` was set on the sandbox window. When checked in browser DevTools console (`window._acnFetchPatched`), DevTools operates in the real page context and returns `undefined` — confirming the flag was invisible to the page. Manually running `unsafeWindow.fetch = ...` from DevTools immediately intercepted SSE streams containing `input_tokens` data, proving the architecture was otherwise correct.

**Solutions Considered:**

1. **Script-tag injection into the page (alternative):** Inject a `<script>` element into the page DOM containing the fetch-patching code. Since injected script tags run in the real page context (not the sandbox), `window.fetch` inside the injected code would be the real fetch. *Rejected:* requires passing data back across the sandbox boundary (postMessage or a shared DOM attribute), which is fragile and asynchronous. The SSE data arrives rapidly and needs to update in-memory variables directly. A postMessage round-trip for every SSE event would introduce lag and complexity for no benefit.

2. **Remove `@grant` directives to use `none` mode (alternative):** Without any `@grant`, Tampermonkey doesn't sandbox the script, and `window` refers to the real page window. *Rejected:* the script depends on `GM_getValue`/`GM_setValue` for bookmarks persistence and the new GM cache. Removing `@grant` would break these features entirely.

3. **`unsafeWindow` (chosen):** Tampermonkey exposes `unsafeWindow` as a direct reference to the real page `window`. This is the intended mechanism for userscripts that need to interact with page-level globals. By adding `@grant unsafeWindow` and using `var pw = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window`, the patch lands on the correct object.

**Fix:**

```javascript
function setupClaudeSSEInterceptor() {
    var pw = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
    if (typeof pw.fetch !== 'function') return;
    if (pw._acnFetchPatched) return;
    pw._acnFetchPatched = true;
    var _nativeFetch = pw.fetch.bind(pw); // .bind() preserves `this` on the real window
    pw.fetch = function acnFetchProxy(input, init) { ... };
}
```

Header addition: `// @grant unsafeWindow`. All references to `window` inside the function body replaced with `pw`. `_nativeFetch` now uses `.bind(pw)` to ensure the native fetch call has the correct `this` context.

**Results:** After this fix, `_sseTokenData.exact` becomes `true` after the first message sent in any Claude conversation. The context bar shows exact token counts with `(exact)` label. Compaction detection fires when `input_tokens` drops >40% across consecutive `message_start` events. The `(est.)` label now only appears for Claude conversations that have never received a message in any session with the script installed.

---

### RESOLVED — Non-Claude Platforms Showing Misleading Estimated Token Bar

**Versions affected:** v10.0 through v10.7.11
**Fixed in:** v10.8 | **Severity:** Medium | **Platforms:** ChatGPT, Grok, Gemini, Perplexity, app-builders

**Symptom:** On non-Claude platforms, the Navigate panel's context bar showed a filled percentage bar labeled `~12K / 128K tokens (est.)` alongside the turn-count dots. The percentage was not close to accurate — for a nearly full ChatGPT conversation it might read 15% when real usage was much higher.

**Diagnosis / Root Cause:**

`_renderEstimatedBar()` walks the conversation DOM and sums `innerText.length / 4` as a token estimate. This only captures text visible in the DOM. On non-Claude platforms, the invisible overhead is substantial:

- System prompts and injected instructions: never in DOM
- Tool call results (code interpreter output, search results): often in collapsed/hidden elements
- Search grounding data (Gemini): injected into model context, not rendered
- Historical context pre-loaded by the platform: not rendered at all

The 15–20× undercount claim in the original spec is accurate: `innerText / 4` reliably reads user messages and visible AI responses, which can be a tiny fraction of actual token usage in tool-heavy or search-augmented conversations. Showing a number with implied precision ("~12K") actively misleads users into thinking they have far more context headroom than they do.

**Solutions Considered:**

1. **Add a larger correction factor (alternative):** Apply a 2× or 3× multiplier to the estimate, or add fixed overhead by platform. *Rejected:* this makes the number slightly less wrong but still wrong. A 3× estimate of 36K is still far from 90K+. The number still implies false precision. Adding platform-specific fudge factors is unmaintainable (each platform uses different invisible overhead depending on conversation type). The v10.7.9 coverage-ratio approach already applies for virtual scroll platforms; there's no principled way to correct for invisible system prompts without SSE-level data.

2. **Keep the bar but label it more honestly (alternative):** Change `(est.)` to `(unreliable est.)` or show a warning tooltip. *Rejected:* this is a band-aid. The bar fills up and the number changes — both signal false precision. Users will read the number and use it to make decisions. No label changes the fact that the number can be wrong by an order of magnitude.

3. **Remove the percentage bar entirely for non-Claude (chosen):** Path C (non-Claude) clears `pct.textContent`, `fill.style.width = '0%'`, and `meta.textContent = ''`. Only turn dots remain. Turn dots + compaction prediction are honest signals: they tell users where they are in a compaction cycle, which is calibrated from actual observed compaction events, not an inaccurate token estimate.

**Fix:**

```javascript
// Path C — non-Claude: was
_renderEstimatedBar(pct, fill, meta, limit);   // removed
_renderTurnDots();
_renderTurnCompactionInfo();

// Now:
pct.textContent  = '';
fill.style.width = '0%';
if (meta) { meta.textContent = ''; }
_renderTurnDots();
_renderTurnCompactionInfo();
```

Section label changed in `orbBuildPanelNav()`:
```javascript
var ctxLabelText = (platform.id === 'claude') ? 'Context window' : 'Conversation turns';
```

**Results:** On non-Claude platforms, the Navigate panel shows only turn dots and compaction info — no misleading percentage bar. The section header reads "Conversation turns" rather than "Context window" (which falsely implied token tracking was happening).

---

### RESOLVED — Claude Context Bar Showed Estimate on Reload Even for Known Conversations

**Versions affected:** v10.0 through v10.7.11
**Fixed in:** v10.8 | **Severity:** Medium | **Platforms:** Claude.ai

**Symptom:** After reloading a Claude.ai page (or navigating away and back to the same conversation via SPA), the context bar immediately showed an estimated token count with `(est.)` label. Even if the user had sent 20+ messages in that conversation previously, the exact count was gone. The bar would only update to `(exact)` after sending a new message in the current page session.

**Diagnosis / Root Cause:**

`_sseTokenData` is a module-scoped JavaScript object initialized at script load time with `exact: false, inputTokens: 0`. There was no persistence. Every page load started from zero. The SSE interceptor only receives data from `message_start` events, which only fire when a new message is being generated. For an existing conversation that the user reloads to re-read or reference, no new message is sent, so `_sseTokenData` stays at its initialized values forever.

This caused Path B (DOM estimation with Claude-specific overhead correction) to run for all reloads of existing conversations, even ones where the user had seen exact data in a prior session.

**Solutions Considered:**

1. **Fetch from Claude API on load (alternative):** Make a `GM_xmlhttpRequest` to Claude's API to fetch the conversation's current token usage. *Rejected:* requires authentication token handling, dealing with Claude's session cookies and CSRF tokens, and is fragile to API changes. Also creates an extra HTTP request every page load. `@grant GM_xmlhttpRequest` is already declared but reserved for lighter uses.

2. **localStorage per-conversation (alternative):** Store token data in `localStorage` keyed by conversation ID. *Rejected:* `localStorage` is domain-scoped and accessible to the page JavaScript. While not a significant security concern for token counts, `GM_setValue` is scoped to the userscript itself and is a more appropriate isolation boundary. `localStorage` also doesn't survive clearing browser site data, whereas GM storage is tied to the extension.

3. **GM_setValue cache keyed by conversation UUID (chosen):** After each SSE `message_start` where `_sseTokenData.exact` becomes `true`, immediately write `{ inputTokens, outputTokens, timestamp }` to `GM_getValue('acn_ctx_cache', {})` under the conversation's UUID key. On script init (and 600ms after SPA navigation), check the cache for the current conversation ID and populate `_sseTokenData` with cached values if found. Mark with `cached: true` (not `exact: true`) so the UI labels it `(last known)` rather than `(exact)`.

**Fix:** See CHANGELOG 10.8 for full code. Key behavioral details:
- Cache key: `'acn_ctx_cache'` GM storage, JSON object of `{ [convId]: { inputTokens, outputTokens, timestamp } }`
- Conversation ID: last path segment of URL, validated by length > 8 and presence of `-` (UUID format check)
- Pruning: after each write, if cache has >50 keys, sort by timestamp descending, keep 50
- Labels: `(exact)` = live SSE this session, `(last known)` = from GM cache, `(est.)` = Path B DOM fallback
- Live data supersedes cache: when a new `message_start` fires, `cached = false` and `exact = true` are set before `_cacheSSEData()` runs

**Results:** On page reload, Claude conversations that received SSE data in any prior session immediately show their last known token count with `(last known)` label. The transition to `(exact)` happens the next time the user sends a message. Brand-new conversations (never visited with the script installed) still fall through to `(est.)`.

---

### RESOLVED — Arc Mode: Orbital Buttons Collapsed Before Cursor Could Reach Them

**Versions affected:** v10.0 through v10.7.11
**Fixed in:** v10.8 | **Severity:** High | **Platforms:** All orbital platforms (Claude, ChatGPT, Grok, Gemini, Perplexity) when arc mode is active

**Symptom:** In arc mode (not show-all or wheel), hovering over the orbital zone caused the satellite dots to expand into their arc arrangement. Moving the cursor leftward toward the focused satellite (directly left of the Navigate dot) caused all buttons to collapse before the cursor could reach the satellite. The user could see the satellite but not click it — moving toward it collapsed the UI. This did not happen when a panel was open.

**Diagnosis / Root Cause:**

The orbital hover system works via `#acn-hitzone` — a fixed-size invisible `<div>` positioned from the right edge. When `mouseenter` fires on the hitzone, `orbHovering = true` and `orbRender()` shows the dots. When `mouseleave` fires, `orbHovering = false` and `orbRender()` hides them (unless a panel is open, in which case `orbPanel !== null` bypasses the hover check).

`orbUpdateHitzone()` computed the hitzone width as:
```
hitzoneWidth = ORB_CX + 24 + HITZONE_PAD_X = 42 + 24 + 30 = 96px
```

This was designed for the show-all vertical layout, where all dots sit near the center axis (ORB_CX = 42px from right edge). In arc mode, the focused satellite is placed at angle 0° (directly left of center) at distance `radius = 88px`:

```
right offset of focused satellite leftmost pixel:
  ORB_CX = 42px (center axis from right)
  + radius × cos(0°) = 88px (full arc extension leftward)
  + dot half-width = 17px
  = 147px total from right edge
```

The hitzone boundary was at 96px from the right. The cursor crossed the boundary at 96px while still 51px away from the button, triggering `mouseleave` and collapsing the UI.

The panel-open case was unaffected because `if (orbPanel !== null) return;` early-exits the collapse logic in `handleExit()`.

**Solutions Considered:**

1. **Fixed wider hitzone for all modes (alternative):** Set hitzone width to 180px unconditionally. *Rejected:* over-extends the hover zone in show-all and wheel modes, capturing mouse events from unrelated page content. A 180px hitzone from the right edge on a narrowish panel layout would trigger orbital expansion while the user is reading text.

2. **Dynamic hitzone expansion triggered by arc render (alternative):** After `orbRenderArc()` positions each satellite, measure the leftmost dot's `getBoundingClientRect()` and resize the hitzone to match. *Rejected:* requires reading layout after render (forced synchronous layout if done immediately), and `orbRenderArc()` uses CSS `transform` so getBoundingClientRect doesn't work during transitions.

3. **Mode-aware width computation in `orbUpdateHitzone()` (chosen):** Read `orbMode` inside `orbUpdateHitzone()` and select width based on which geometry applies. `orbMode` is a module-scoped variable accessible to the function.

```javascript
var baseWidth = ORB_CX + 24 + HITZONE_PAD_X;       // 96px — show-all & wheel
var arcWidth  = ORB_CX + 88 + 17 + HITZONE_PAD_X;  // 177px — arc focused dot
var hitzoneWidth = (orbMode === 'arc') ? arcWidth : baseWidth;
```

Also added `orbUpdateHitzone()` call at the end of `orbSetMode()`, ensuring geometry updates when the user switches modes in Settings. Previously `orbUpdateHitzone()` only ran on `window.resize` and once during initial injection.

**Results:** In arc mode, the cursor can move smoothly from the center Navigate dot to the focused satellite and click it. Show-all and wheel modes maintain their narrower 96px hitzone.

---

### RESOLVED — Turn Counter and Compaction Dots Stale After SPA Navigation to Shorter Thread

**Versions affected:** v10.0 through v10.7.11
**Fixed in:** v10.8 | **Severity:** High | **Platforms:** All SPA platforms (claude.ai, chatgpt.com, gemini.google.com, etc.)

**Symptom:** After clicking a different conversation in the sidebar (triggering SPA navigation), the turn dots in the Navigate panel continued showing the message count and compaction state from the previous conversation. If the old conversation had 25 messages and the new one had 5, the dots showed 25 messages. The badge numbers never updated. This persisted indefinitely — refreshing the page fixed it, but SPA navigation did not.

**Diagnosis / Root Cause:**

SPA navigation handlers (`pushState`, `replaceState`, `popstate`) were installed at startup:

```javascript
history.pushState = function () {
    _origPushState.apply(this, arguments);
    if (isVirtualScroll) _vsAccumulatedKeys.clear();
    _questions = [];
    if (typeof orbClosePanel === 'function') orbClosePanel();
    setTimeout(scanConversation, 500);
    if (isLeftChat) setTimeout(updateLeftChatPositions, 600);
};
```

`_questions = []` clears the detected question list. After 500ms, `scanConversation()` detects the new conversation's messages and populates `_questions[]` again. So far correct.

However, `_turnCounter` was never reset. After `scanConversation()` completed for the new 5-message conversation, `orbOnScanComplete()` called `updateTurnCounter()`:

```javascript
function updateTurnCounter() {
    var newTotal = _questions.length;              // 5 (new conversation)
    if (newTotal <= _turnCounter.totalTurns) return; // 5 <= 25 → return immediately
    ...
}
```

The guard `newTotal <= _turnCounter.totalTurns` was designed to prevent re-counting on MutationObserver-triggered scans (which fire every 500ms even when no new messages have been added). This guard correctly handles the "same conversation, no new messages" case — but it also incorrectly handles the "new conversation with fewer messages" case. Both look the same from `updateTurnCounter()`'s perspective: `newTotal < totalTurns`.

The compaction history, cycle lengths, and predicted cycle length from the old conversation were also retained, making compaction dots reflect the wrong conversation.

**Solutions Considered:**

1. **Add a "navigation token" that invalidates the counter (alternative):** Increment a generation counter on each SPA navigation; `updateTurnCounter()` resets if the generation has changed since the last call. *Rejected:* adds a global state variable that's easy to forget to update. The shrinkage detection (`newTotal < totalTurns`) approach is self-contained — it detects the symptom (shrinkage) directly without depending on a separate signal being set correctly in multiple places.

2. **Only fix the SPA handlers (not `updateTurnCounter`) (alternative):** Reset `_turnCounter` only in the three SPA handlers, leaving `updateTurnCounter()` unchanged. *Rejected:* misses edge cases where a conversation grows, then shrinks (e.g., if the user deletes messages). More importantly, `updateTurnCounter()` without the shrinkage guard could corrupt state if the SPA handler somehow fires after the first partial scan of the new conversation. Defense in depth is better.

3. **Both SPA handler reset AND shrinkage guard in `updateTurnCounter()` (chosen):** Reset in the SPA handlers for correct timing (immediate reset before the new scan), plus the shrinkage guard in `updateTurnCounter()` as a defensive safety net for any missed reset path.

**Fix:**

```javascript
// resetTurnCounter() zeroes all turn counter + SSE state:
function resetTurnCounter() {
    _turnCounter.totalTurns           = 0;
    _turnCounter.turnsSinceCompact    = 0;
    _turnCounter.compactionCount      = 0;
    _turnCounter.cycleLengths         = [];
    _turnCounter.predictedCycleLength = null;
    _turnCounter.lastCompactTurn      = 0;
    // Reset SSE too — new conversation has different token counts
    _sseTokenData.inputTokens  = 0;
    _sseTokenData.outputTokens = 0;
    _sseTokenData.lastUpdated  = 0;
    _sseTokenData.exact        = false;
    _sseTokenData.cached       = false;
    _prevInputTokens           = 0;
    _compactionCount           = 0;
    _compactionHistory         = [];
}

// Shrinkage guard in updateTurnCounter():
function updateTurnCounter() {
    var newTotal = _questions.length;
    if (newTotal < _turnCounter.totalTurns) {  // shrinkage = new conversation
        resetTurnCounter();
    }
    if (newTotal <= _turnCounter.totalTurns) return;
    ...
}
```

Each SPA handler also fires `_loadCachedSSEData()` 600ms after navigation (for Claude users), restoring cached token data for the destination conversation.

**Results:** After SPA navigation to any conversation, turn dots immediately reflect the new conversation's message count on the next `orbOnScanComplete()` cycle (500ms after navigation). Compaction prediction resets. For Claude users, context bar shows `(last known)` cached data if available.

---

## v10.7.x — Live Testing Polish (2026-02-23)

Eight bugs discovered and resolved during Tampermonkey live testing on claude.ai. All fixed in the `fix/v10-live-testing-polish` branch (v10.7.4 through v10.7.11).

---

### RESOLVED — Search and Bookmarks Panels Flickering on Hover

**Versions affected:** v10.7.0–v10.7.6
**Fixed in:** v10.7.7 | **Severity:** High | **Platforms:** All orbital platforms

**Symptom:** When the Search or Bookmarks panel was open, hovering over items caused them to flicker — list items would disappear and reappear, making it impossible to hover-select or click stably. Navigate panel was unaffected.

**Diagnosis / Root Cause:** `orbOnScanComplete()` fires after every `scanConversation()` call, which is debounced 500ms from `MutationObserver`. Live AI platforms continuously mutate their DOM (streaming tokens, animations, typing indicators), so `orbOnScanComplete()` fires roughly every 500ms. When Search or Bookmarks panel was open, the handler called `orbPopulateSearch()` and `orbRefreshBookmarksPanel()` unconditionally. Both functions began by removing all child nodes from the list container (`while (list.firstChild) list.removeChild(list.firstChild)`), then rebuilding from scratch. This DOM teardown cancelled any active `:hover` and `mouseenter` state on every item, approximately twice per second.

Navigate panel already had a `_navListFingerprint` guard that prevented rebuild if the question list hadn't changed. Search and Bookmarks had no such guard.

**Fix:** Added fingerprint guards:

```javascript
// Search panel — fingerprint: query string + question count + AI response count
var sfp = q + '|' + _questions.length + '|' + (_aiResponses ? _aiResponses.length : 0);
if (sfp === _searchListFingerprint && list.firstChild) return;
_searchListFingerprint = sfp;

// Bookmarks panel — fingerprint: joined bookmark IDs
var bfp = bookmarks.map(function(b) { return b.id; }).join('|');
if (bfp === _bmListFingerprint && panel.children.length > 1) return;
_bmListFingerprint = bfp;
```

If neither the data nor the list content has changed, the rebuild is skipped entirely. Hover state is never interrupted unless the underlying data actually changes.

**Result:** Search and Bookmarks panels are stable on hover. Rebuilds only occur when bookmarks are added/removed or when the search query or message count changes.

---

### RESOLVED — Full Conversation Export Failing Silently

**Versions affected:** v10.7.0–v10.7.6
**Fixed in:** v10.7.7 | **Severity:** High | **Platforms:** Claude.ai

**Symptom:** Clicking "Export Full Conversation" in the Tools panel showed a toast: "Export failed — see console." No file was downloaded. Console showed: `TypeError: (node.className || "").toLowerCase is not a function at isUIChrome`.

**Diagnosis / Root Cause:** `exportFullConversation()` calls `extractMarkdownContent()` which walks every DOM node in user and AI messages. The `isUIChrome()` helper function filtered out UI elements using `node.className.toLowerCase()`. For standard HTML elements, `className` is a plain string. However, Claude.ai's UI uses inline SVG elements extensively (icons in message toolbars, reaction buttons, etc.). On SVG elements, `className` is an `SVGAnimatedString` object — not a string — and has no `.toLowerCase()` method. The call threw a `TypeError`, which was caught by the outer try-catch, showing the generic "Export failed" toast instead of the actual error.

**How it was found:** Console inspection via `mcp__claude-in-chrome__read_console_messages` with pattern `error|TypeError` revealed the exact error message and stack trace pointing to `isUIChrome`.

**Fix:**
```javascript
// Before (crashes on SVG elements):
var cls = node.className.toLowerCase();

// After (handles SVGAnimatedString):
var rawCls = node.className;
var cls = (typeof rawCls === 'string' ? rawCls : (rawCls && rawCls.baseVal) || '').toLowerCase();
```

**Result:** Export now works correctly on Claude.ai, handling SVG icon elements in message containers without crashing.

---

### RESOLVED — Active Bookmark Icon Disappears on Hover

**Versions affected:** v10.7.0–v10.7.6
**Fixed in:** v10.7.7 | **Severity:** Medium | **Platforms:** All platforms

**Symptom:** When a message had been bookmarked (orange flag icon visible), hovering the cursor over the bookmark icon made it lose its orange color and become nearly invisible.

**Diagnosis / Root Cause:** CSS specificity tie between `.acn-bm-icon.acn-bm-active` and `.acn-bm-icon:hover`. Both rules have specificity (0,2,0) — two class selectors each. In CSS, when two rules have identical specificity, the later-declared rule wins. `.acn-bm-icon:hover` appeared after `.acn-bm-icon.acn-bm-active` in the stylesheet, so on hover the `.acn-bm-icon:hover` rule overrode the orange `.acn-bm-active` background with `rgba(255,255,255,0.2)`.

**Fix:** Added a combined selector with higher specificity:
```css
/* Specificity (0,3,0) — beats (0,2,0) — keeps orange on hover */
.acn-bm-icon.acn-bm-active:hover { background:var(--acn-accent); filter:brightness(1.2); }
```

Three-class specificity always beats two-class, regardless of declaration order.

---

### RESOLVED — Non-Active Bookmark Icon Invisible on Direct Hover

**Versions affected:** v10.7.0–v10.7.10
**Fixed in:** v10.7.11 | **Severity:** Medium | **Platforms:** Platforms with light-colored page backgrounds (Claude.ai, ChatGPT)

**Symptom:** When a message had NOT been bookmarked yet, hovering the cursor directly over the flag icon made it visually disappear. The browser tooltip ("Bookmark this message") still showed, confirming the element existed — it was optically invisible, not removed from the DOM.

**Diagnosis / Root Cause:** CSS color camouflage. Default bookmark icon: `background: rgba(0,0,0,0.3)` (dark) with `color: rgba(255,255,255,0.5)` (white flag). On hover, `.acn-bm-icon:hover` changed background to `rgba(255,255,255,0.2)` (light). On Claude.ai's off-white/cream page background, a container with 20% white opacity becomes nearly transparent. The white flag glyph on a near-white background = invisible. The element had `opacity:1` (not transparent) but was optically camouflaged.

**Fix:** Changed hover background to a darker shade that works against any page background:
```css
/* Before — camouflages on light backgrounds */
.acn-bm-icon:hover { opacity:1; background:rgba(255,255,255,0.2); }

/* After — visible on any background */
.acn-bm-icon:hover { opacity:1; background:rgba(0,0,0,0.55); color:#fff; }
```

---

### RESOLVED — Context Window Bar Showing 45% for Maxed-Out Conversation

**Versions affected:** v10.7.0–v10.7.9
**Fixed in:** v10.7.10 | **Severity:** Medium | **Platforms:** Claude.ai (extended thinking)

**Symptom:** A Claude Opus 4.6 Extended Thinking conversation that had physically exhausted the 200K token context limit (Claude was unable to generate further responses) displayed only 45% (~90K/200K tokens) in the Navigate panel's context window bar.

**Investigation path:**

1. **Virtual scroll hypothesis (ruled out):** First suspected that Claude.ai's virtual scroll was hiding older messages from the DOM, causing the `innerText`-based estimate to capture only half the conversation. Investigated by measuring the scrollable container: `scrollHeight=98,393px` vs `clientHeight=652px`. This confirmed all content was in the DOM. DOM element count via `document.body.contains(q.element)` for all 83 questions confirmed all were present.

2. **Extended thinking blocks identified:** Queried `[aria-expanded]` elements within the conversation container. Found **161 thinking block summaries** (e.g., "Examined repository state to assess project progress...") — approximately 1.94 per response. These collapsed summaries represent extended thinking content that Claude generates but claude.ai renders as a short summary phrase only. The full thinking content (~683 tokens per block average) is never placed in the DOM.

3. **System prompt identified:** Claude.ai injects a system prompt of approximately 15,000 tokens into every conversation context. This is also never rendered in the page DOM.

**Token breakdown:**
- Visible DOM text: 90K tokens (360K chars ÷ 4)
- System prompt: +15K (always)
- 161 thinking blocks × 600 tokens: +96.6K
- **Total: ~201.6K → 100%** (correctly shows red/maxed)

**Fix:** See `docs/claude_specific_context_tracking_calculation.md` for full technical details. The estimation function now adds Claude-specific invisible overhead when on claude.ai: system prompt (+15K) and thinking block count × 600.

**Note:** For Path A (Claude with active SSE token data), the exact `input_tokens` from the API is used and is unaffected by this fix. This fix improves Path B estimation for historical/revisited conversations where no new generation has occurred in the current page session.

---

## v10.0 — Panel Hover Fixes (2026-02-22, session 3)

Three related bugs in Navigate panel hover behavior, all discovered through live site testing. All resolved in the same session.

---

### RESOLVED — Q# Badge Color and Hover Highlight Show as White (CSS Variable Scoping)

**Versions affected:** v10.0 (after question list readability improvements)
**Fixed in:** v10.0 session 3 | **Severity:** High | **Platforms:** All 5 orbital platforms

**Symptom:** In the Navigate panel, the `Q#1`/`Q#2`/`Q#3` number badges appeared white instead of the platform accent color. The hover highlight — both the left-border color transition (`border-left-color: var(--acn-accent)`) and the background tint (`background: rgba(var(--acn-rgb), .14)`) — was also invisible. The question list was technically functional (items rendered, click worked) but visually undifferentiated.

**Diagnosis / Root Cause:** Platform accent colors are distributed via CSS custom properties `--acn-accent` and `--acn-rgb`. These were set using `zone.style.setProperty()` on the `#acn-zone` element. CSS custom properties only cascade *down* to descendants. The critical architecture detail: `#acn-zone` and all `.acn-panel` elements are siblings — both are direct children of `document.body`:

```javascript
document.body.appendChild(zone);              // line 2061
document.body.appendChild(orbBuildPanelNav()); // line 2064 — sibling, not child
```

Since the panels are siblings (not descendants) of `#acn-zone`, `var(--acn-accent)` and `var(--acn-rgb)` inside panel CSS resolved to nothing. The browser falls back to the CSS initial value for each property — `background: transparent` and `border-left-color: currentColor` (which was white in the dark panel) — making the styles silently invisible rather than producing an error.

This design was introduced without issue in v10.0 because the orbital dots and zone children (`#acn-hitzone`, `.acn-lbl`, `.acn-dot`) are actual descendants of `#acn-zone` and inherited correctly. Only panel-specific styles (`.acn-qi:hover`, `.acn-qn`) using `var(--acn-*)` were affected, and these were added as a visual polish feature late in the session.

**Solutions Considered:**

*Approach 1: Move panel elements inside `#acn-zone` in the DOM.* Insert all 6 `.acn-panel` elements as children of the zone rather than appending them to `document.body`. Hypothesis: this restores normal CSS inheritance and resolves the scoping problem at the root. Rejected because: the z-index stacking context would change — panels are currently at `z-index:2147483641` which is above the zone's `z-index:2147483640`. Moving panels inside the zone makes them children within the zone's stacking context; achieving `641` above `640` while inside the same stacking context parent requires careful re-validation across all 14 platforms and all positioning code. The risk was higher than the benefit.

*Approach 2: Set CSS variables directly on each panel element after creation.* After `orbBuildPanelNav()` returns, call `panelEl.style.setProperty('--acn-accent', orbTheme.bg)` on each panel. Hypothesis: variables set on the element itself have higher cascade priority than any inherited value, so this would work regardless of panel position in the DOM. Rejected as verbose: 6 panels × 3 variables = 18 `setProperty` calls, plus the same 18 calls must be re-applied if a future session re-injects panels without re-running `orbBuildZone()`.

*Approach 3: Set CSS variables on `document.documentElement` (`:root`).* Variables on `:root` are globally available to every element on the page — no scoping restriction. Keep the zone-level assignments as well (zone children already use them correctly). Add 3 lines to `orbBuildZone()`.

**Fix:** Approach 3 — add `:root`-level assignments in `orbBuildZone()` before the zone-level assignments:
```javascript
document.documentElement.style.setProperty('--acn-accent', orbTheme.bg);
document.documentElement.style.setProperty('--acn-rgb',    orbTheme.rgb);
document.documentElement.style.setProperty('--acn-shadow', orbTheme.shadow);
zone.style.setProperty('--acn-accent', orbTheme.bg);
// ...
```

The zone-level assignments are retained because they provide a more scoped cascade for dot/zone child styling, and their presence makes it clear the zone is the authoritative owner of its theming even if the root-level value is also available.

**Results:** Q# badges display in platform accent color. Hover background tint and left-border color transition correctly. 168/168 tests pass.

---

### RESOLVED — `.acn-qi:hover` Hover Jitter (translateX Bounding Box Loop)

**Versions affected:** v10.0 (after question list readability improvements)
**Fixed in:** v10.0 session 3 | **Severity:** Medium | **Platforms:** All 5 orbital platforms

**Symptom:** When holding the cursor still over a question item in the Navigate panel, the left-border highlight flickered on and off at a rapid, regular rate — approximately every 150ms. The highlight would flash, disappear, then reappear on re-hover. Described as "tweaks like every second" by the user.

**Diagnosis / Root Cause:** The `.acn-qi:hover` rule applied `transform:translateX(2px)`. CSS `transform` repositions the element visually without changing layout flow, but it *does* change the element's rendered bounding box — and the browser uses the rendered bounding box for hover hit-testing. The feedback loop:

1. Cursor enters `.acn-qi` at position X → hover fires → `translateX(2px)` shifts the rendered box 2px right
2. Rendered box is now 2px right of cursor position → cursor is outside the hit area → hover lost
3. Transition reverses (`.15s` transition) → element returns to original position → cursor is inside → hover fires
4. Repeat every ~150ms (the transition duration)

This is a known hover-jitter antipattern. Any `transform` that changes the element's rendered position on hover creates an unstable equilibrium at the boundary of the original hit area.

**Diagnosis path:** The jitter was initially suspected to be caused by orbital dots overlapping the panel during animation (z-index conflict). This was investigated by reading the zone CSS (`right:0; width:160px; z-index:2147483640`) and panel CSS (`right:0; width:310px; z-index:2147483641`). When the panel opens, `acn-hp` adds `right:310px` to the zone — the zone slides left so its right edge is at `window.innerWidth - 310px`, flush with the panel's left edge but not overlapping it. The z-index investigation confirmed the panel (641) is above the zone (640), so dots don't intercept panel pointer events. This ruled out z-index as the cause. The `translateX` feedback loop was then identified as the actual mechanism.

**Solutions Considered:**

*Approach 1: Keep translateX but apply it on a wrapper element.* Wrap each `.acn-qi` in an outer div; apply `translateX` to the outer div while the hover target remains the inner div. The inner div never moves, so its hit area is stable. Rejected as over-engineered: adding a wrapper div to every list item for this single visual effect adds DOM nodes and complicates the item structure.

*Approach 2: Use `translateX` but only apply it after a delay (`:hover:active` or JS-based).* Apply the translate only on `mousedown`, not `mouseover`. Hypothesis: user has clicked by then, so bounding box jitter doesn't matter. Rejected because: the visual intent was to show translate on hover (mouse-over), not click. Changing to click semantics changes the intended interaction model.

*Approach 3: Remove `translateX` entirely.* The background tint and border-left color change on hover already provide clear feedback. The `translateX` was purely decorative — a subtle "lift" animation. Without it, the hover state is still clearly visible and perfectly stable.

**Fix:** Approach 3 — removed `transform:translateX(2px)` from `.acn-qi:hover`:
```css
/* Before */ .acn-qi:hover { background:rgba(var(--acn-rgb),.14); border-left-color:var(--acn-accent); transform:translateX(2px) }
/* After  */ .acn-qi:hover { background:rgba(var(--acn-rgb),.14); border-left-color:var(--acn-accent) }
```

**Results:** Hover highlight is stable. Background tint and border-left-color transition cleanly on enter/leave without any jitter. The `transition:all .15s` on `.acn-qi` still smoothly animates both remaining properties.

---

### RESOLVED — Nav Panel Question List Rebuilds on Every SPA Mutation (Hover Destroyed)

**Versions affected:** v10.0 (all orbital sessions)
**Fixed in:** v10.0 session 3 | **Severity:** Medium | **Platforms:** All 5 orbital platforms (worst on high-animation platforms: Gemini, Claude)

**Symptom:** After fixing the CSS variable scoping and removing `translateX`, the hover highlight still flickered. On closer observation: the highlight would appear correctly on hover entry, hold for approximately 500ms, then disappear — regardless of cursor movement. Moving the cursor back onto the same item would restore the highlight for another ~500ms before it disappeared again. This was not the 150ms jitter from `translateX`; it was a longer, less predictable cycle.

**Diagnosis / Root Cause:** `orbPopulateNavigate()` began with unconditional DOM teardown:
```javascript
while (list.firstChild) list.removeChild(list.firstChild);
```

It was called every time `orbOnScanComplete()` ran. `orbOnScanComplete()` was called at the end of every `scanConversation()` execution when `orbPanel === 'nav'`. `scanConversation()` was called by the MutationObserver callback after a 500ms debounce. The MutationObserver watched `document.body` with `{ childList: true, subtree: true }`.

The chain: **any DOM mutation on the page → 500ms debounce → `scanConversation()` → `orbOnScanComplete()` → `orbPopulateNavigate()` → all `.acn-qi` elements destroyed and re-created**.

Live AI platforms mutate the DOM continuously: Gemini's button hover effects, animated type indicators, streaming responses, sidebar item updates. On a static conversation (no new messages), `scanConversation()` was re-running every 500ms because the platform's UI — unrelated to the conversation content — was generating mutations. Each rebuild destroyed the currently-hovered element, causing the browser to drop its `:hover` state. New elements created by the rebuild had no hover state.

The 500ms debounce explained the user's observed "about 500ms" cycle time. The user would hover → highlight appears → 500ms later Gemini does something → observer fires → list tears down → hover lost → user moves cursor → hover appears again.

**Solutions Considered:**

*Approach 1: Don't call `orbOnScanComplete()` during observer-triggered scans, only during user-action scans.* Pass a flag through the call chain — `scanConversation(triggered_by_user)` — and skip the panel update when triggered by the observer. Rejected because: new messages ARE mutations, and the observer is the only mechanism for detecting them. Skipping the panel update means the list never updates after a new message unless the user manually refreshes.

*Approach 2: DOM diffing — update items in place, only add/remove changed questions.* For each entry in `_questions[]`, find the existing DOM element (by index or key) and update only if changed; add new elements at the end; remove stale elements. Rejected for now: requires a stable key system for matching old elements to new entries. `_questions[]` entries currently have no stable ID — the index changes if a question is prepended. Implementing stable keys correctly is a larger change than the problem warrants, since questions in a conversation rarely change after creation.

*Approach 3: Increase the scan debounce from 500ms to 2000ms.* Reduce rebuild frequency. Rejected because: this makes the list feel stale after the user sends a new message — the panel wouldn't update for 2 seconds.

*Approach 4: Fingerprint-gated rebuild — compare question content before rebuilding.* Compute a lightweight fingerprint of `_questions[]`. If identical to the fingerprint from the last render, skip teardown. The fingerprint changes only when new questions are added, not on platform UI mutations.

**Fix:** Approach 4. Added `_navListFingerprint = ''` module variable. At the start of `orbPopulateNavigate()`:

```javascript
var fp = _questions.map(function (q) { return q.text.substring(0, 100); }).join('|');
if (fp === _navListFingerprint && list.firstChild) return;
_navListFingerprint = fp;
```

The fingerprint uses the first 100 characters of each question's text (sufficient to distinguish questions; trimmed to avoid generating multi-KB strings for long prompts). The `&& list.firstChild` guard forces a rebuild if the list is somehow empty even when the fingerprint matches (e.g., after a DOM flush from a SPA navigation). If questions genuinely change (new message → new `_questions[]` entry), the fingerprint changes and the rebuild proceeds normally.

**Results:** On live Gemini with a 3-question conversation, hovering over any question item shows a stable, persistent highlight. Platform UI mutations (button animations, etc.) no longer cause list rebuilds. New questions added by sending a new message still appear immediately in the list (next scan cycle ≈ 500ms). 168/168 tests pass.

---

## v10.0 — Issues Found and Fixed Through Live Site Testing (2026-02-22)

These issues were discovered by testing v10.0 on live sites after the orbital system shipped. All were resolved in the same session.

---

### RESOLVED — isLeftChat Button Stays Fixed When Panel Opens

**Versions affected:** v10.0 initial
**Fixed in:** v10.0 session 2 | **Severity:** High | **Platforms:** All 7 left-chat platforms (Bolt, Lovable, Replit, V0, Base44, Emergent, Firebase Studio)

**Symptom:** On all app-builder platforms using the `left-chat` layout, clicking the ghost-notch toggle button correctly opened the 320px panel on the left — but the button itself stayed at its original position at the chat/preview boundary. The button ended up visually inside the open panel, stranded rather than flush with the panel's left edge.

**Diagnosis / Root Cause:** The isLeftChat button container position is managed entirely by JS inline styles — `legacyApplyPosition()` computes `right = window.innerWidth - _lastBoundaryX + scrollbarOffset` and sets it as `container.style.right`. This is necessary because the boundary is detected dynamically and differs per platform and viewport width.

The `.open` CSS class existed on the container during the open state, but that class only set `pointer-events: auto`. It never modified `right`. The problem is that CSS rules can't modify an inline `style.right` that was already set by JS with a computed value — a CSS class can override with `!important`, but the target `right` value when open isn't a constant; it's `(innerWidth - boundaryX + 320)` which varies per viewport. There was simply no mechanism for CSS alone to express "add 320px to the current dynamically-computed right."

**Solutions Considered:**

*Approach 1: Use a CSS transform instead of right for the open offset.* Add `transform: translateX(320px)` when open. Hypothesis: CSS `transform` doesn't conflict with `right`, so the class could apply the offset independently. Rejected because: the button is already `transform: translateY(-50%)` for vertical centering. Stacking `translateX(320px)` on top of this would require either a combined `transform` (breaking the centering) or a wrapper element (adding DOM complexity).

*Approach 2: Use a CSS custom property for the boundary position.* Set `--acn-boundary: Npx` on the zone, then express the full formula in CSS. Hypothesis: this would allow CSS classes to perform the calculation. Rejected because: this approach would work for the zone element itself but not for the legacy button container, which is a separate element outside the zone (injected independently by `injectLegacy()`).

*Approach 3: Update inline `style.right` directly in JS at toggle time.* When `legacyNavOpen` becomes true, set `container.style.right = (innerWidth - boundaryX + 320) + 'px'`. When it becomes false, restore the closed-state formula. This is the simplest and most direct approach — JS already manages this element's position, so adding state-conditional logic fits the existing pattern.

**Fix:** Approach 3 was implemented across 4 code sites where the open/closed transition occurs:
1. `handleLegacyToggle()` open branch
2. `handleLegacyToggle()` close branch
3. Close button click handler in `injectLegacy()`
4. DOM guardian (MutationObserver re-injection callback)

All four now call `container.style.right = (window.innerWidth - _lastBoundaryX + 320) + 'px'` on open and restore the closed formula on close.

**Results:** Button correctly tracks with the panel's left edge on open and returns to the chat boundary on close. All 168 tests still pass.

---

### RESOLVED — Bolt.new Button Overshoots 16px Past Panel Left Edge

**Versions affected:** v10.0 initial
**Fixed in:** v10.0 session 2 | **Severity:** Medium | **Platforms:** Bolt.new only

**Symptom:** After the isLeftChat sync fix was applied, testing on Bolt specifically showed the button landing about 16px further left than the panel's left edge. The button appeared to poke out from behind the panel rather than sitting flush.

**Diagnosis / Root Cause:** `legacyApplyPosition()` computes:
```javascript
var offset  = platform.scrollbarOffset || 0; // 16 for bolt
var btnRight = (window.innerWidth - _lastBoundaryX + offset) + 'px';
```

Bolt has `scrollbarOffset: 16`. When the panel-open state check was added to `legacyApplyPosition()`, it used a single formula for both states:
```javascript
// Incorrect — applies offset in open state too
container.style.right = panelOpen
    ? (window.innerWidth - _lastBoundaryX + offset + 320) + 'px'
    : btnRight;
```

The `scrollbarOffset` exists to push the closed button inward from the exact boundary edge so it doesn't sit behind the OS scrollbar (which is drawn on the right side of the chat panel on some OSes). In Bolt's case, the scrollbar is 16px wide, so the offset keeps the button clear of it. But this offset has no meaning in the open state — when open, the button is positioned relative to the panel's left edge, not the chat/scrollbar boundary. The 16px offset was incorrectly applied to the open formula.

**Solutions Considered:** No alternatives were seriously considered — this was a straightforward misunderstanding of when `scrollbarOffset` applies. The only question was whether the fix belonged in `legacyApplyPosition()` alone or also in `handleLegacyToggle()`. Both were checked and both required the same correction.

**Fix:** Open-state formula in both `legacyApplyPosition()` and `handleLegacyToggle()` uses `(window.innerWidth - _lastBoundaryX + 320)` — no `offset`. Closed-state formula retains `+ offset`. The two formulas are now unambiguously different for different purposes.

**Results:** Bolt button lands flush with the panel's left edge on open. Other platforms unaffected (their `scrollbarOffset` is 0 by default, so the formulas were equivalent before).

---

### RESOLVED — V0 Toggle Button Invisible in Light Mode

**Versions affected:** v10.0 initial
**Fixed in:** v10.0 session 2 | **Severity:** High | **Platforms:** V0 (`v0.app`)

**Symptom:** On v0.app in light mode, the toggle button was present (boundary detection succeeded, the button was in the DOM) but completely invisible. Neither the button shape nor the icon inside it was visible.

**Diagnosis / Root Cause:** Two bugs compounded:

Bug 1 — Theme missing `textColor`: V0's theme object was:
```javascript
theme: { accent: '#ffffff', accentHover: '#e0e0e0', accentLight: 'rgba(255, 255, 255, 0.15)' }
```
The button background was `theme.accent = '#ffffff'` (white). The icon color used `theme.textColor || '#fff'`, which resolved to `'#fff'` since `textColor` wasn't set. White icon on white background = invisible.

Bug 2 — `border:none!important` hardcoded in CSS string: Even if Bug 1 were fixed by giving the button a dark icon, the button itself (a thin 14×52px sliver in closed state) would still be invisible on a white background without a border. V0's theme needed `toggleBorder: '1px solid rgba(0,0,0,0.2)'` to make the button visible. But the isLeftChat button CSS string contained:
```javascript
'.ai-nav-floating-btn{...border:none!important;...}'
```
The `!important` meant any `theme.toggleBorder` value would have been overridden silently. The theme property would exist but never be applied.

**Solutions Considered:**

*Approach 1: Use a platform-specific CSS block for V0, similar to how ChatGPT gets a special `data-acn-platform` CSS block.* Hypothesis: would work, but requires adding V0-detection logic and a separate CSS string just to handle border and icon color. Rejected as over-engineered — the theme system already exists to handle per-platform visual customization.

*Approach 2: Change V0's accent color to something other than white.* Hypothesis: a dark accent (like `#1a1a1a` or the app's actual UI color) would make button and icon visible. Rejected because: V0 is a left-chat platform, not an orbital platform. The "accent" color drives the button background. Choosing a dark button that doesn't match V0's actual brand color is arbitrary and inconsistent with the approach used for other platforms.

*Approach 3: Fix the theme system — add `textColor` and `toggleBorder` to V0's theme, AND change the CSS string to use `theme.toggleBorder` instead of hardcoding `none`.* This addresses both bugs at the root: the theme system becomes the single control surface for per-platform visual customization, and the hardcoded override is removed.

**Fix:** Approach 3:
```javascript
theme: {
    accent: '#ffffff', accentHover: '#e0e0e0', accentLight: 'rgba(255, 255, 255, 0.15)',
    textColor: '#000',
    toggleBorder: '1px solid rgba(0,0,0,0.2)',
}
```

And the CSS string changed from `'border:none!important'` to `'border:' + (theme.toggleBorder || 'none') + '!important'`. The `|| 'none'` default ensures all other left-chat platforms that don't set `toggleBorder` continue to have no border.

**Results:** V0 button is now visible in both light and dark mode — dark icon on white button with a subtle grey border. Other left-chat platforms unaffected.

---

### RESOLVED — Context Window Bar Always Shows "—"

**Versions affected:** v10.0 initial
**Fixed in:** v10.0 session 2 | **Severity:** Medium | **Platforms:** All orbital platforms

**Symptom:** The context window usage bar in the Navigate panel always showed "—" for the percentage and a 0% fill bar, regardless of conversation length.

**Diagnosis / Root Cause:** `orbPopulateNavigate()` built the DOM elements for the context bar (`#acn-ctx-pct`, `#acn-ctx-fill`, `#acn-ctx-meta`) but never updated them. The function was a complete stub — the bar elements were injected but never written to.

**Solutions Considered:**

*Approach 1: Read token count from the API response.* Hypothesis: modern Claude/ChatGPT APIs return token usage in response headers or JSON. Intercept `window.fetch` and read the usage field. Rejected because: fetch interception was used in v9.x's context tracking feature and was one of the causes of architectural complexity. The v10.0 rewrite explicitly removed fetch interception. Re-introducing it would reintroduce the same entanglement that prompted the rewrite. Also, the AI assistant sites don't consistently expose token counts in client-accessible responses.

*Approach 2: Count only user message characters and multiply by a factor.* Sum `q.text.length` for all items in `_questions[]` and multiply by 3. Fast and zero-DOM-side-effects. Implemented as initial approach. Problem: wildly inaccurate for conversations with short user questions and very long AI responses. A user who types 5-word questions and gets 2,000-word answers would see a 3× undercount.

*Approach 3: Walk up the DOM from a known message element to the conversation scroll container.* From `_questions[0].element`, walk up through `.parentElement` until finding a node with `overflow-y: auto` or `overflow-y: scroll`. This container holds the full conversation. Read its `innerText.length`. This is more accurate because `innerText` includes both user AND AI message text.

**Fix:** `orbUpdateContextBar()` implements Approach 3 with Approach 2 as fallback:
- Walks from `_questions[0].element` to the scroll container
- Reads `innerText.length` for total character count
- Falls back to `_questions.reduce(...) * 3` if no scroll container found
- Divides by 4 to estimate tokens (standard English heuristic)
- Compares against `CTX_LIMITS[platform.id]` for the percentage
- Color-codes: green <50%, amber 50–74%, red ≥75%

Called at the end of `orbPopulateNavigate()` so it runs every time the Navigate panel is opened or refreshed.

**Results:** Context bar now shows real percentage estimates. On a medium-length conversation, the bar shows reasonable values that track with conversation growth.

---

### RESOLVED — Arc Mode Labels Overlap Adjacent Dots

**Versions affected:** v10.0 initial
**Fixed in:** v10.0 session 2 | **Severity:** Low | **Platforms:** All orbital platforms (arc mode only)

**Symptom:** In arc mode, hovering over an orbital dot caused its label to appear to the left — in the direction of adjacent dots on the arc. Dots near each other on the arc would have their labels overlap each other, creating visual clutter.

**Diagnosis / Root Cause:** The label CSS (`position:absolute; right:calc(100% + 10px)`) positions the label to the left of the dot, which is ideal for show-all mode (where dots are in a vertical column on the right edge and labels appear in the clear space to the left). In arc mode, dots are positioned in a polygon — the space to the "left" of an arc dot is occupied by the adjacent arc position, so labels collide.

**Solutions Considered:**

*Approach 1: Change label position in JS per-mode.* In `orbRender()`, when `orbMode === 'arc'`, explicitly set `dot.querySelector('.acn-lbl').style.right = 'auto'` and set `top`, `left` for each dot. Rejected because: this mixes layout styling into the render loop. Every mode switch and every frame render would be touching label styles alongside position calculations. It also requires DOM queries per-dot per-render.

*Approach 2: Store label position as a property on each dot object in `ORB_FEATURES` and re-apply on mode switch.* Rejected because: label position is a property of the mode, not the feature. The same feature dot should be left-labeled in show-all and below-labeled in arc. Storing it on the feature conflates per-feature and per-mode concerns.

*Approach 3: Use `data-acn-mode` on the zone element to switch label position via CSS selectors.* `orbRender()` calls `zone.setAttribute('data-acn-mode', orbMode)`. CSS uses `#acn-zone[data-acn-mode="arc"] .acn-lbl { ... }` to override label position in arc mode only. No JS per-dot, no DOM queries per-render — one `setAttribute` call per render, CSS handles all 6 dots automatically.

**Fix:** Approach 3. `data-acn-mode` is set at the top of `orbRender()`. CSS positions arc labels below the dot with a centered `translateX(-50%)` transform and a `translateY(-4px)` entrance offset (slides up to `translateY(0)` on hover, matching the horizontal slide used in show-all mode).

**Results:** Arc mode labels appear cleanly below each dot with no overlap. Mode switch (show-all ↔ arc ↔ wheel) immediately repositions labels via CSS without any additional JS work. `data-acn-mode` is also now available for any future CSS targeting of mode-specific styles.

---

## Recently Fixed Issues

The following platform-specific issues have been identified through live site testing, diagnosed via live DOM inspection, and fully resolved.

### Bolt.new — Button Invisible (CodeMirror Geometry Exploit)

**Versions affected:** v9.4 – v9.5
**Fixed in:** v9.6
**Platforms:** Bolt.new (`bolt.new`)

#### What It Looked Like
The AI Nav button was completely invisible on Bolt.new, even though the platform was correctly detected. The script was running, but the button container was positioned far to the right, outside the visible viewport.

#### Root Cause — Off-Screen CodeMirror Editor
Bolt.new uses a "preview" pane on the right side of the screen. When the user opens the editor, CodeMirror instances are created. Some of these instances are rendered **off-screen** or in hidden layout containers with `x` coordinates > 1500px.
The `getChatBoundaryX` function was using a broad query selector that picked up these hidden editors. Because they were technically "right" of the visible chat panel, the script chose the rightmost editor as the boundary.

#### How It Was Fixed
**Visible Boundary Filtering:**
Modified `getChatBoundaryX` to filter out any elements that are hidden (`display: none`) or currently off-screen. It now prioritizes elements within the visible viewport width. 

**CodeMirror Exclusion:**
Added an explicit check to prioritize actual chat containers (matching `_Chat_` selectors) over generic editor wrappers.

---

### Search Panel — Crash on Render (Trusted Types CSP Violation)

**Versions affected:** v9.4 – v9.5
**Fixed in:** v9.6
**Platforms:** Claude, ChatGPT (Strict CSP)

#### What It Looked Like
In v9.4, clicking the Search button and typing a query would do nothing. Opening the DevTools console revealed a fatal JavaScript error: `This document requires 'TrustedHTML' assignment`. The search feature was completely unusable on platforms enforcing strict Content Security Policies.

#### Root Cause — `innerHTML` Usage
The v9.4 search renderer used `resultsContainer.innerHTML = '...'` to clear and populate search snippets. Because browsers like Chrome and Firefox enforce **Trusted Types** on high-security domains like `claude.ai`, the browser blocks any direct string-to-HTML injection to prevent potential XSS vulnerabilities.

#### How It Was Fixed
**Programmatic DOM Construction:**
The entire `executeConversationSearch` function was refactored to use safe DOM APIs:
1. `textContent = ''` for clearing.
2. `createElement('div', { textContent: '...' })` for building the result list.
3. `appendChild()` for mounting the nodes.

By constructing the DOM tree node-by-node instead of passing a string to the HTML parser, the script bypasses the Trusted Types sink entirely.

---

### Firebase Studio — 0 Questions Detected (Cross-Origin Iframe Injection)

**Versions affected:** v7.1 – v7.7
**Fixed in:** v7.8
**Platforms:** Firebase Studio (`studio.firebase.google.com`)

This is the only platform where the bug was NOT a selector/DOM issue — the selectors were correct the entire time. The problem was that the script was injecting into the wrong iframe.

#### What It Looked Like

The navigator showed 0 questions on Firebase Studio. Retry scans at 5s, 10s, 20s all found nothing. But `document.querySelectorAll('[class*="_chatMessage_"]')` manually run in the correct iframe context returned 4 elements. After Bug 1 and Bug 2 were fixed, the script loaded but showed two duplicate buttons (one on the app preview, one on the chat panel).

#### Firebase Studio's Iframe Architecture

Unlike every other supported platform (which renders chat in the top-level document), Firebase Studio uses a multi-layer iframe architecture:

```
Top frame: studio.firebase.google.com (shell — no chat UI)
  ├── iframe: 6000-firebase-studio-{id}.cluster-{hash}.cloudworkstations.dev/capra/...
  │     └── THE WORKSPACE: app preview (left) + chat panel (right) + all _chatMessage_ elements
  │     └── nested iframe: same cloudworkstations.dev domain, path "/"
  │           └── APP PREVIEW: renders the user's generated app
  ├── iframe: firebase-studio-{id}.cluster-{hash}.cloudworkstations.dev/env/msg/...
  │     └── MESSAGING ENDPOINT: blank page for internal communication, no chat
  └── iframe: accounts.google.com/... (Google auth)
```

Key distinctions between iframes:
- **Workspace** (port-prefixed, `/capra/` path): Has the chat UI and all `_chatMessage_` elements
- **App preview** (same domain, `/` path): Renders the user's app, no chat
- **Messaging endpoint** (non-port-prefixed, `/env/msg` path): Internal plumbing, blank page
- **Port-prefixed** means `6000-firebase-studio-...` — the `6000-` maps to the workspace port

#### Root Cause — Three Bugs

**Bug 1: Tampermonkey `@include` pattern too narrow.** The v7.7 rule `@include https://firebase-studio-*.cloudworkstations.dev/*` required the hostname to START with `firebase-studio-`. The workspace hostname starts with `6000-firebase-studio-` — the port prefix `6000-` caused a mismatch. Tampermonkey confirmed: "no script running" on the workspace URL.

**Bug 2: `detectSite()` regex too strict.** Even after fixing injection, `/^firebase-studio-/.test(hostname)` anchored at string start rejected `6000-firebase-studio-...` because it starts with `6000-`.

**Bug 3: Broader `@include` injected into ALL cloudworkstations.dev iframes.** After fixing Bugs 1 and 2 with `@include https://*cloudworkstations.dev/*`, the script ran in the workspace (correct) but ALSO in the app preview iframe and the /env/msg iframe (wrong), creating duplicate buttons.

#### How Each Bug Was Fixed

**Bug 1 fix — Broad `@include` + `@match`:**
```
// @match        https://*.cloudworkstations.dev/*
// @include      https://*cloudworkstations.dev/*
```
Both are needed: `@match` alone wasn't matching in Tampermonkey testing (possibly due to very long subdomain strings), while `@include` glob matching works reliably.

**Bug 2 fix — `includes()` instead of start-anchored regex:**
```javascript
// Before: /^firebase-studio-/.test(hostname)
// After:  hostname.includes('firebase-studio-')
```

**Bug 3 fix — `/capra/` path check to select only the workspace iframe:**
```javascript
if (currentSite === SITE.FIREBASE_STUDIO &&
    window.location.hostname.includes('cloudworkstations.dev') &&
    !window.location.pathname.startsWith('/capra/')) {
    return; // Skip non-workspace iframes
}
```
The workspace always uses `/capra/` in its path. The app preview uses `/`, and the messaging endpoint uses `/env/msg`. This single check handles all unwanted iframes.

#### What Was Tried and Didn't Fully Work

1. **Skipping `/env/` paths only** — Fixed the messaging endpoint duplicate but not the app preview duplicate (app preview is at `/`, not `/env/`).

2. **Checking `window.parent !== window.top`** — Works when accessing via `studio.firebase.google.com` (app preview is a sub-sub-iframe, so `parent !== top`). Fails when navigating directly to the `6000-` URL (workspace becomes top frame, app preview is a direct child, so `parent === top`).

3. **Checking `window._aiNavAlreadyLoaded` in DevTools** — Always returned `undefined` even when the script was running. This is because Tampermonkey's `@grant GM_addStyle` creates a sandbox where the script's `window` is a proxy, not the page's real `window`. Console log messages are the reliable indicator, not `window` property checks.

#### Diagnostic Tips

If Firebase Studio stops working in a future version:

1. **Check iframe structure:** Run from the top frame console:
   ```javascript
   document.querySelectorAll('iframe').forEach((f, i) => console.log(i, f.src || 'no-src'))
   ```
   Identify which iframe has the chat (look for `_chatMessage_` elements in each context).

2. **Check script injection:** Navigate directly to the workspace iframe URL. Check Tampermonkey icon — does it show 1 script running? Check console for "AI Conversation Navigator v8.0 loaded" message.

3. **Check path discrimination:** If the workspace path changes from `/capra/` to something else, the non-workspace skip logic will incorrectly filter out the workspace. Update the `startsWith('/capra/')` check.

4. **Check hostname pattern:** If Firebase Studio changes their subdomain format (e.g., removes port prefix or changes `firebase-studio-` to something else), `detectSite()` won't match. Update the `hostname.includes('firebase-studio-')` check.

5. **Console logs to look for:**
   - `"Firebase Studio top frame (shell), deferring to iframe instance."` — top frame correctly skipped
   - `"Firebase Studio non-workspace iframe (/env/msg), skipping."` — non-workspace iframe correctly skipped
   - `"AI Conversation Navigator v8.0 loaded for Firebase Studio!"` — script running in workspace

---

### Replit — Questions repeating 3 times per single question

**Versions affected:** v7.1 – v7.5
**Fixed in:** v7.6
**Platforms:** Replit (`replit.com`)

#### What It Looked Like
When you ask a single question on Replit, the navigation panel showed that question listed 3 times instead of once. Every question appeared as 3 identical entries. Clicking each duplicate highlighted a different nesting level: the outer event area, the middle surface wrapper, and the inner bubble.

#### Root Cause (Confirmed via Live DOM Inspection)
Replit uses `data-cy` (Cypress test attribute), **NOT `data-testid`**. All four primary selectors (`data-testid`, `data-message-role`, `data-role`, `data-author`) returned 0 results. The dedup logic only ran when primaries returned results, so it was skipped entirely. Then Fallback 1 (`[class*="userMessage"]`) matched 3 nested elements per message:

```
A: div.EventRenderer-module_RTGgnG_userMessage       ← match 1 (outer)
  B: div[data-cy="user-message"]                     ← correct target (no match)
    C: div.UserMessage-module_wrN9Aa_userMessageSurfaceShades  ← match 2 (middle)
      D: span
        E: div.UserMessage-module_wrN9Aa_userMessageSurfaceShades  ← match 3 (inner)
```

#### How It Was Fixed
Changed primary selector to `[data-cy="user-message"]` which targets element B — exactly one per user message. Updated mock test page to match real DOM structure. See CHANGELOG v7.6 for full details.

Also fixed: Ghost notch button not appearing on first page load (boundary detection Strategy 2 had the same wrong `data-testid` selector).

---

### V0 — No questions detected

**Versions affected:** v7.1 – v7.5
**Fixed in:** v7.7
**Platforms:** V0 (`v0.app`)

#### What It Looked Like
The navigation panel showed "0 questions found" on V0, even when multiple questions had been asked. The ghost notch button was also invisible until a page refresh.

#### Root Cause (Confirmed via Live DOM Inspection)
ALL 6 primary selectors were guesses that don't exist in V0's DOM:
- `[data-role="user"]`, `[data-message-role="user"]`, `[data-message-author-role="user"]`, `[data-message-author="user"]`, `[data-sender="user"]` — none of these attributes exist
- `[data-testid*="user-message"]` — actual value is `"message"` (no "user" in it)

ALL 6 fallbacks also failed because V0 uses different alignment classes than expected:
- V0 uses `items-end`, `origin-right` — NOT `justify-end`, `self-end`, `ml-auto`
- V0 uses `bg-v0-gray-200` — NOT `bg-muted`, `bg-secondary`
- V0 uses regular `id` attribute with hash — NOT `[data-message-id]`

The button was invisible because boundary detection Strategy 2 used `[data-role="user"]` (which doesn't exist) → no boundary found → `getChatBoundaryX()` returns null → button stays hidden.

#### How It Was Fixed
Replaced entire V0 selector chain with `[data-testid="message"]` filtered by `origin-right` + `items-end` classes. V0 uses `data-testid="message"` on ALL messages (user + AI), with user messages having `origin-right items-end` and AI messages having `origin-left items-start`. Updated boundary detection selector to `[data-testid="message"]`. Rewrote mock test page. See CHANGELOG v7.7 and DOM-REFERENCE.md for full details.

---

### Emergent — Button invisible + questions changing on scroll + no questions on initial load

**Versions affected:** v7.1 – v7.5
**Fixed in:** v7.7
**Platforms:** Emergent (`app.emergent.sh`)

#### What It Looked Like
Four related issues on Emergent:

1. **Button invisible:** The ghost notch button never appeared (stayed at `opacity: 0` indefinitely)
2. **Questions changing on scroll:** As the user scrolled through the chat, different items appeared in the navigation panel — many were AI agent status messages, not user questions
3. **No questions on initial load:** 0 questions detected until the user manually scrolled all the way up
4. **"No messages found" persisting:** The placeholder text stayed visible above actual questions

#### Root Causes (Confirmed via Live DOM Inspection)

**Button invisible (two root causes):**
1. Boundary detection failure: `_walkUpToChatContainer()` walks up from a message element checking `width < 65% viewport`. Emergent's `div.absolute.inset-0` inherits full viewport width from its flex parent → fails the width check → `getChatBoundaryX()` returns null → `.ai-nav-positioned` never added → opacity stays at 0.
2. Periodic interval reset: The 3-second boundary check was resetting `_lastBoundaryX = null` before each poll, preventing the two-consecutive-stable-polls requirement from ever being met.

**Questions changing on scroll:** Emergent uses **virtuoso virtual scrolling** — only DOM elements currently visible in the viewport exist in the DOM. The periodic re-scan cleared and rebuilt the question list each time. When user messages scrolled out of view, the primary selector returned 0, and broad fallback selectors matched AI agent content instead.

**No questions on initial load:** Emergent loads scrolled to the bottom. Messages at the top of the conversation don't exist in the DOM until the user scrolls up to them.

**"No messages found" persisting:** Empty message element had `id="ai-nav-empty"` but removal code used class selector `.ai-nav-empty`.

#### How It Was Fixed

1. **Emergent-specific boundary detection:** Find `[data-testid="virtuoso-scroller"]` directly and use its `rect.right` as the chat boundary (bypasses `_walkUpToChatContainer` entirely)
2. **Removed periodic `_lastBoundaryX = null` reset** to allow late-rendering platforms to achieve stable polls
3. **Reverted opacity band-aid** (previous session had bumped to 0.75 / 14px width) back to standard 0.35 / 8px since actual root cause is now fixed
4. **Removed broad fallback selectors 3-7** (rounded-br-none, items-end, text-wrap, etc.) that were matching AI agent content
5. **Added accumulative scanning** for virtual scroll platforms — messages collected across scans without clearing, deduplication by text key
6. ~~**Added scroll-through collection on panel open** — programmatically scrolls the virtuoso container from top to bottom in 250ms steps, scanning at each position, then restores original scroll position~~
   **❌ NOT IN THE SHIPPED CODE** (verified 2026-07-29, found via Codex review of PR #60). No such traversal exists: enumerating every scroll mutation in the userscript finds only Claude's jump machinery and click handlers, with no stepped loop, and it is absent from `modules/` with no removal in git history. Whether it was written and reverted before this entry was published, or only ever planned, is unknown — what is certain is that **it has not been running**, so Emergent's coverage is item 5 alone: whatever the user has already scrolled past. Left struck rather than deleted because two separate documents recorded this as shipped for five months, and that is the actual lesson. Tracked as `ROADMAP.md` backlog item 7.
7. **Stale DOM reference handling** — checks `msg.isConnected` before scrolling; re-searches DOM for matching text if the element was recycled by virtuoso
8. **Fixed ID vs class selector** — changed `.ai-nav-empty` to `getElementById('ai-nav-empty')`

Rewrote mock test page and created detailed DOM-REFERENCE.md entry. See CHANGELOG v7.7 for full technical details.

---

## Cross-Platform Issues

### Orphaned panels on SPA re-inject cycles

**Versions affected:** v10.0 (identified during Phase 2 development)
**Fixed in:** v10.0 (defensive guard added during Phase 3)
**Platforms:** All SPA platforms (Claude, ChatGPT, Gemini, and any platform where `injectOrbital()` can be called more than once per page session)

#### What It Looked Like

On single-page applications that trigger a full re-inject (e.g., Gemini's Angular route changes, or Claude's SPA navigation between conversations), if `injectOrbital()` ran a second time after the DOM had been partially cleaned, the orbital zone could appear normally but existing `.acn-panel` elements from the previous injection cycle would still exist in `document.body` — disconnected from the new zone, invisible, but present in the DOM. These orphaned panels could intercept pointer events or cause getElementById lookups to find the wrong element.

A related issue: `orbInjectCSS()` injected a new `<style>` tag on each call. If the DOM Guardian triggered a re-inject while the style element was still present (common on Gemini), the same CSS rules would be injected twice, increasing stylesheet size and risking specificity collisions.

#### Root Cause

`injectOrbital()` was written assuming it would only ever be called once. The defensive mechanisms in the v9.x codebase that prevented duplicate button creation (`getElementById` checks, `_aiNavAlreadyLoaded` guard) were present at the global script level but not inside the orbital injection function itself.

When Gemini's Angular framework triggers a `popstate` or route change, the MutationObserver or SPA hook can call `injectOrbital()` again. The zone is rebuilt fresh, but the old panels (`.acn-panel` elements) were appended directly to `document.body` — not inside the zone — so removing the zone didn't clean them up.

Similarly, `orbInjectCSS()` unconditionally called `GM_addStyle()` and inserted a new `<style id="acn-style">` each time, without checking whether one already existed.

#### What Was Fixed

Two guards added to `injectOrbital()` in v10.0 Phase 3:

```javascript
// 1. Clean up orphaned panels from any previous injection cycle
document.querySelectorAll('.acn-panel').forEach(function (p) { p.remove(); });

// 2. In orbInjectCSS(): skip if style element already exists
if (document.getElementById('acn-style')) return;
```

The panel cleanup runs unconditionally at the start of every `injectOrbital()` call. The CSS guard checks by element ID before inserting. Together, these ensure re-injection is idempotent — calling `injectOrbital()` multiple times leaves exactly one zone, one style block, and zero orphaned panels.

#### Results

No duplicate CSS injections observed in Chromium testing. Panel cleanup prevents stale `.acn-panel` elements from persisting across inject cycles.

---

### Duplicate Navigate button (Linux Firefox)

**Versions affected:** v6.0  
**Fixed in:** v6.1  
**OS:** Linux (tested on NVIDIA DGX Spark, Ubuntu-based)  
**Browser:** Firefox (all AI platforms affected)  
**Not reproducible on:** macOS Firefox with the identical script

#### What It Looked Like
Clicking the Navigate button caused it to expand out as expected, but a second identical button remained in the original position. You now had two Navigate buttons on screen. Both were fully functional — hovering either one expanded it to show "Navigate", clicking either one toggled the sidebar panel. However, the two buttons caused erratic behavior:
- Clicking the stationary (duplicate) button would close the panel normally
- Clicking the correct button (the one that moved with the panel) would sometimes cause all questions to disappear from the panel, or "Question #1" labels would shorten to "Q1"
- The panel could get into a state where it was visually open but the script thought it was closed, or vice versa

#### Why It Was Happening
The v6.0 script had a **race condition** between three systems that all execute during page load:

**Step 1 — Initialization:** The script runs `document.body.appendChild(createToggle())` to add the Navigate button to the page.

**Step 2 — DOM Guardian fires:** The DOM Guardian is a `MutationObserver` watching `document.body` with `{ childList: true, subtree: true }`. It was designed to detect when Gemini's Angular framework removes our injected elements, so it can re-inject them. But it also detects *our own* DOM insertions from Step 1. On Linux Firefox, this observer fires **synchronously** — meaning it interrupts the `appendChild` call itself, running its callback before the browser has finished attaching the element.

**Step 3 — False positive re-injection:** The DOM Guardian's callback calls `ensureElementsExist()`, which checks `if (!document.getElementById('ai-nav-toggle'))`. Because the observer fired during (not after) the `appendChild`, the element isn't queryable yet. The check returns `true` ("element is missing!"), and `ensureElementsExist()` creates and appends a second toggle button.

**Why it only happened on Linux Firefox:** macOS Firefox batches MutationObserver callbacks and fires them asynchronously after the current JavaScript execution completes. So by the time the observer fires on macOS, both elements are fully attached and `getElementById` finds them. Linux Firefox's different event loop timing causes the observer to fire synchronously during the mutation.

**A second entry point for duplication:** Tampermonkey on Linux Firefox occasionally fires the entire userscript twice during page load. This is related to how Firefox on Linux handles the `document-start` vs `document-end` lifecycle events. Each execution creates its own closure with its own variables, but both inject elements into the same `document.body`. Neither execution is aware of the other.

**Why the state corruption happened:** Two independent toggle buttons each had their own click event handler, but they shared the same global `isOpen` state variable and operated on the same panel (found via `document.getElementById`). When Button A flipped `isOpen` to `true` and triggered `scanConversation()`, Button B's handler still thought `isOpen` was at its previous value. Clicking Button B would flip `isOpen` back and re-run `scanConversation()` with the panel in an inconsistent state, causing the question list to be cleared and redrawn mid-transition.

#### What We Did to Fix It and Why
We needed four complementary guards because duplication could enter through multiple independent code paths:

**1. Execution guard (`window._aiNavAlreadyLoaded`)**
```javascript
if (window._aiNavAlreadyLoaded) { return; }
window._aiNavAlreadyLoaded = true;
```
Placed at the very top of the IIFE, before any other code runs. Uses `window` (not a local variable) because each Tampermonkey execution gets its own closure scope, but they share the same `window` object. If the script fires a second time, it sees the flag and exits the entire IIFE immediately. This catches the "Tampermonkey fires twice" scenario.

**2. Duplicate element cleanup in `ensureElementsExist()`**
```javascript
const toggles = document.querySelectorAll('#ai-nav-toggle');
if (toggles.length > 1) {
    for (let i = 1; i < toggles.length; i++) toggles[i].remove();
}
```
Before checking if elements are missing, we first check if *multiple* elements with the same ID exist and remove the extras (keeping the first one). This is a safety net — even if a duplicate gets created through a code path we didn't anticipate, it gets cleaned up the next time `ensureElementsExist()` is called (which happens on every toggle click and every scan).

**3. Debounced DOM Guardian (200ms timeout)**
```javascript
const observer = new MutationObserver(function() {
    if (guardianTimeout) clearTimeout(guardianTimeout);
    guardianTimeout = setTimeout(function() {
        // ... check and re-inject
    }, 200);
});
```
Instead of the MutationObserver callback immediately checking and re-injecting, it sets a 200ms `setTimeout` and clears any previous timeout. Rapid-fire mutations (like our initialization appending multiple elements in sequence) get batched into a single check after everything settles. 200ms is long enough for initialization to complete but short enough that a genuinely removed element (e.g., by Gemini's re-rendering) gets re-injected promptly. This directly breaks the race condition — the observer still fires during our `appendChild`, but instead of immediately creating a duplicate, it just starts a 200ms timer. By the time the timer fires, the original element is fully attached and `getElementById` finds it.

**4. Guarded initialization**
```javascript
if (!document.getElementById('ai-nav-toggle')) {
    document.body.appendChild(createToggle());
}
```
The `appendChild` calls at the bottom of the script are wrapped in `getElementById` checks. This prevents the initialization code from creating duplicates if it runs after the DOM Guardian has already created elements (shouldn't happen with the other guards, but belt and suspenders).

#### How It Resolved Things
After applying all four guards, the duplicate button is completely eliminated on Linux Firefox. The execution guard catches the most common case (double script firing). The debounced observer prevents the race condition. The guarded initialization and duplicate cleanup are safety nets. Together, they ensure exactly one toggle and one panel exist regardless of timing or execution order.

#### What Didn't Work (Red Herrings)
During debugging this issue, we also observed the ChatGPT button being invisible and Claude showing 0 questions. We investigated these as potential script bugs:

- **Attempted: Broader CSS selectors for Claude** — Added fallback selectors like `[data-testid*="human"]` and filtered `[data-testid*="user"]` queries. Did not help because the original selectors were correct; the DOM just wasn't rendering properly under memory pressure.
- **Attempted: Changed ChatGPT icon from ⏣ (U+23E3) to ⬡ (U+2B21)** — Theorized that the benzene ring character wasn't in Linux's default font set. Did not help because the icon was rendering fine; the button's white background was just invisible against a white-ish page due to incomplete rendering.
- **Attempted: Scan retry logic (`scanWithRetry`)** — Created a function that retried scanning up to 5 times at 1.5-second intervals if 0 messages were found. Did not help because the messages were in the DOM; the query just wasn't returning them due to system strain.

All three issues turned out to be caused by **system resource exhaustion** on the DGX Spark. Symptoms included keyboard input freezing, letters not appearing while typing, and pages not rendering correctly. A system reboot resolved everything without code changes. All attempted patches were reverted to keep the codebase clean.

**System diagnostic tip:** If you see weird rendering on DGX Spark or similar Linux systems, check resources first:
- `free -h` in terminal — shows total/used/free RAM in human-readable format
- `htop` in terminal — shows per-process CPU and memory usage (interactive, like Task Manager)

Rule out system-level issues before debugging the script.

---

## Ghost Notch Button (Left-Chat Platforms)

These issues affect the left-chat platforms that use the ghost notch button design: Bolt.new, Lovable, Replit, V0, Base44, and Emergent.

### Button appearing on home/dashboard pages (no chat active)

**Versions affected:** v7.1
**Fixed in:** v7.2 → v7.3
**Platforms:** All left-chat platforms
**Browser:** All browsers

#### What It Looked Like
The ghost notch button appeared on home/dashboard pages where there's no active chat conversation — for example, Bolt.new's homepage, Lovable's project list, or Emergent's home screen at `app.emergent.sh/home`. The button either showed at a fixed position (about 35% from the left edge) or briefly flashed visible in the middle of the screen before disappearing. On some pages, it would show up, fade in, and then suddenly vanish.

#### Why It Was Happening
The v7.1 `getChatBoundaryX()` function had a **35% viewport fallback** at the bottom:

```javascript
// Last resort: assume 35% viewport width
return window.innerWidth * 0.35;
```

This meant the function NEVER returned `null` — it always returned a number. The "no chat detected → hide" branch in `updateLeftChatPositions()` was unreachable dead code. The button always positioned itself at the boundary or at 35%, regardless of whether a chat panel existed.

The fallback was added during initial development as a safety net (better to show the button in a slightly wrong position than not show it at all), but it was exactly the wrong behavior for pages with no chat at all.

#### Why This Was Tricky to Fix

Simply removing the fallback wasn't enough. The deeper problem is that **home pages on these platforms have chat-like textareas**:
- Bolt.new homepage: "Let's build a customer portal where users..."
- Emergent home: "Build me a clone of netflix..."
- Lovable dashboard may have similar input areas

These textareas match the broad Strategy 1 selectors (`textarea[placeholder*="message" i]`, `[contenteditable="true"]`, etc.) in `getChatBoundaryX()`. Without the fallback, these could still cause the function to return a boundary value on home pages.

The defense against this is the `_walkUpToChatContainer()` function, which walks up from the input element and requires the ancestor to satisfy ALL of:
- `rect.left < 80` — starts near the left edge (home page inputs are centered, so `rect.left > 200`)
- `rect.width > 200 && rect.width < 65% viewport` — narrow panel (home page cards are either too narrow or the full-page wrapper is too wide)
- `rect.height > 40% viewport` — tall (home page input cards are short)

On a real chat page, the chat panel starts at `rect.left ≈ 0`, is 30-50% of viewport width, and is full viewport height — matching all three criteria. On a home page, the centered input card fails the `rect.left < 80` check.

#### What We Did to Fix It and Why (Three Iterations)

**v7.2 — Removed the 35% fallback:** `getChatBoundaryX()` now returns `null` when no strategy finds a chat panel. This makes the "no chat detected → hide" branch reachable. Home pages with centered inputs fail the `_walkUpToChatContainer()` checks → null → hidden.

**v7.3 first change — Start with `display: none`:** Even after removing the fallback, elements were created with `display: ''` (visible in DOM at `opacity: 0`). CSS hover rules (`opacity: 1`) meant users could accidentally discover the invisible button by mousing over it in the 500ms before the first poll ran. Fix: all left-chat elements now start with `display: none` and are only made visible after a stable boundary is confirmed.

**v7.3 second change — Don't re-hide after confirmation:** After the button successfully appeared, it would go invisible again within 1-2 seconds. The boundary fluctuated by 4-8px between polls (due to layout reflows, scrollbar toggling, content streaming), and any shift > 3px triggered a full reset: `display: none`, remove `ai-nav-positioned`, set `_boundaryDetected = false`. Fix: restructured `updateLeftChatPositions()` so that once confirmed, boundary shifts just update `style.right` smoothly — only a `null` boundary (navigating to a non-chat page) can hide the button.

**v7.3 third change — Faster opacity fade:** The original `ai-nav-positioned` class used a 3-second opacity transition (designed for v7.1 where position might drift). Combined with the display-none-first approach, this made the button take 3+ seconds to become noticeably visible — users couldn't tell it was there. Changed to 0.5s fade and removed the two-phase `ai-nav-ready` class.

#### How It Resolved Things
After all three fixes, the behavior is:
- **Home pages:** Button never appears. `getChatBoundaryX()` returns null → `display: none` forever. No flash, no hover discovery.
- **Chat pages:** Button appears after ~1 second (two 500ms stability polls), fades to 0.35 opacity over 0.5s. Stays visible permanently regardless of small boundary fluctuations.
- **SPA navigation (chat → home):** Boundary becomes null → button hides immediately.
- **SPA navigation (home → chat):** Boundary detected → stability confirmed → button appears.

#### Diagnostic Tips

If the ghost notch button is not appearing on a chat page where it should:

1. Open DevTools Console and look for `AI Conversation Navigator v8.0 loaded for [platform] (left-chat mode)!` — confirms the script detected the platform
2. Add a temporary `console.log` inside `getChatBoundaryX()` to see which strategy (if any) is finding the boundary:
   ```javascript
   console.log('Strategy 1 input:', input, 'boundary:', boundary);
   ```
3. Check what `_walkUpToChatContainer()` is returning by logging each ancestor's `getBoundingClientRect()`:
   ```javascript
   console.log(el.tagName, el.className, rect.left, rect.width, rect.height);
   ```
4. If the chat panel's `rect.left` is > 80 (e.g., there's a wide sidebar), the threshold may need adjusting for that platform

If the button IS appearing on a home page where it shouldn't:
1. One of the three strategies in `getChatBoundaryX()` is returning a non-null value
2. Most likely: a chat-like input or element is matching Strategy 1 or 2, and its ancestor passes the `_walkUpToChatContainer()` checks
3. Inspect the matching element and its ancestor chain to understand why the left/width/height criteria are being satisfied
4. The fix may need to be a platform-specific exclusion or a tighter constraint in `_walkUpToChatContainer()`

---

### Button invisible until hover (appears on hover as full button)

**Versions affected:** v7.2, early v7.3
**Fixed in:** v7.3
**Platforms:** All left-chat platforms
**Browser:** All browsers

#### What It Looked Like
On a chat page (not home), the button didn't appear as the expected 0.35 opacity thin strip. The area where the button should be looked completely empty. But if you moved your mouse over that area, the full expanded button suddenly appeared at `opacity: 1`. Moving the mouse away made it disappear again. It felt like the button was in the DOM but completely invisible.

#### Why It Was Happening
This was caused by the **boundary fluctuation re-hide loop** (Bug 3 in the v7.3 changelog).

The `updateLeftChatPositions()` function polled every 500ms and compared the current boundary to the last one with a 3px tolerance. The chat panel boundary fluctuates naturally by 4-8px between polls due to layout reflows (new content streaming, scrollbar appearing/disappearing, CSS transitions completing). Each fluctuation triggered:

1. `_boundaryDetected = false` (reset confirmation)
2. `display: none` (hide the button)
3. Remove `ai-nav-positioned` class (reset opacity to 0)

On the next poll, if the boundary stabilized:
4. `_boundaryDetected = true` (re-confirm)
5. `display: ''` (show the button — but at `opacity: 0` because `ai-nav-positioned` was removed)
6. Start 300ms timer to re-add `ai-nav-positioned`

But before the timer fired, the boundary would fluctuate again → steps 1-3 → timer cleared → `ai-nav-positioned` never sticks.

The result: the button alternated between `display: none` and `display: ''` with `opacity: 0` (no `ai-nav-positioned` class). The only way to see it was via the CSS `:hover` rule which sets `opacity: 1` regardless of classes.

#### What We Did to Fix It and Why
Restructured `updateLeftChatPositions()` into three phases where **Phase 2 (already confirmed) never hides the button**. Once `_boundaryDetected` is true, boundary shifts just update `style.right` for smooth repositioning. Only a `null` return from `getChatBoundaryX()` (meaning no chat panel exists at all) can hide the button.

See the v7.3 changelog entry for the complete three-phase architecture.

#### How It Resolved Things
The button now appears once, stays visible at 0.35 opacity, and smoothly tracks boundary shifts. The destructive hide/show/hide cycle is impossible because Phase 2 has no path to `display: none`.

---

## Claude Code

### 0 questions detected on Claude Code (`claude.ai/code`)

**Versions affected:** v6.1 and earlier
**Fixed in:** v6.2
**Browser:** All browsers
**Platform:** All platforms

#### What It Looked Like
Opening the Navigate sidebar on Claude Code (`claude.ai/code`) showed the sidebar correctly — it appeared, themed in orange, with the Claude icon — but the question list was empty, showing "0 questions found". The sidebar worked perfectly on regular Claude Chat (`claude.ai/chat`), even in the same browser session.

#### Why It Was Happening
The extension detects Claude by checking if the hostname includes `claude.ai`, which matches both Claude Chat and Claude Code. However, the two products use **completely different DOM structures**.

Claude Chat uses semantic `data-testid` attributes on its message elements:
- `[data-testid="user-human-turn"]`
- `[data-testid="user-message"]`
- `.font-user-message`

Claude Code uses **none** of these. Its conversation is built with a Tailwind CSS-based layout:
- Each turn is wrapped in a `div.pb-4` container
- User messages are right-aligned via `div.flex.flex-col.items-end.ml-auto`
- The message bubble is a `div.bg-bg-200.rounded-lg`
- Text sits inside nested `<p>` tags
- There are zero `data-testid` attributes anywhere in the DOM

Since the extension tried all three Claude Chat selectors, found nothing, and had no further fallback, it reported 0 questions.

#### What We Did to Fix It and Why
Added a **fallback selector chain** in `getUserMessages()` that only activates when all Claude Chat selectors find nothing:

```javascript
if (messages.length === 0) {
    const bubbles = document.querySelectorAll('div.bg-bg-200.rounded-lg');
    messages = Array.from(bubbles).filter(function(bubble) {
        return bubble.closest('.items-end');
    });
}
```

This approach:
1. **Selects message bubbles** (`bg-bg-200.rounded-lg`) — the visible rounded containers holding message text
2. **Filters for user messages only** by checking if the bubble is inside a right-aligned container (`.items-end`) — assistant messages are left-aligned and won't match
3. **Non-breaking** — only runs as a last fallback, so Claude Chat continues to work unchanged
4. **Good scroll target** — the bubble element works well with `scrollIntoView()` and the highlight animation

#### How It Resolved Things
After the fix, Claude Code conversations show all user messages in the navigation panel, with correct summaries and click-to-scroll functionality. Claude Chat remains unaffected because its selectors match before the fallback is reached.

#### Important Note: Firefox Crash False Positive
During testing on Firefox/Linux, the fix initially appeared not to work — questions still showed 0 after refreshing the page. After Firefox crashed and was restarted, the questions appeared correctly. This was the same pattern observed during v6.1 debugging: when Firefox is about to crash (memory pressure, degraded process state), content scripts fail silently — DOM queries return empty results even though elements exist in the DOM. Refreshing doesn't help because the browser process itself is degraded. After a clean restart, everything works. If you see 0 questions on Claude Code despite having the correct version, check if Firefox is behaving sluggishly and consider restarting it.

---

## Codex Web

### 0 questions detected on Codex web (`chatgpt.com/codex`)

**Versions affected:** v6.3 and earlier
**Fixed in:** v6.4
**Browser:** All browsers
**Platform:** All platforms

#### What It Looked Like
Opening the Navigate sidebar on Codex web (`chatgpt.com/codex`) showed the sidebar correctly — it appeared, themed in white/gray, with the ChatGPT icon — but the question list was empty, showing "0 questions found". The sidebar worked perfectly on regular ChatGPT Chat (`chatgpt.com`), even in the same browser session.

#### Why It Was Happening
The extension detects ChatGPT by checking if the hostname includes `chatgpt.com`, which matches both ChatGPT Chat and Codex web. However, the two products use **completely different DOM structures**.

ChatGPT Chat uses `data-message-author-role` attributes on message elements to identify user vs assistant messages. Codex web uses **none of these**. Its interface is built around a task/thread/item model where each conversation is a thread containing turns, and each turn contains typed items (user message, agent message, tool execution, diffs, etc.). The DOM reflects this item-based structure rather than a traditional chat message layout.

Since the extension tried the ChatGPT Chat selector, found nothing, and had no further fallback, it reported 0 questions.

#### What We Did to Fix It and Why
Added a **fallback selector** in `getUserMessages()` that only activates when the ChatGPT Chat selector finds nothing — the same pattern used for Claude Code support:

```javascript
if (messages.length === 0) {
    messages = document.querySelectorAll('div.self-end.bg-token-bg-tertiary');
}
```

This approach:
1. **Selects user message bubbles** (`self-end.bg-token-bg-tertiary`) — user messages in Codex web are right-aligned (`self-end`) with a tertiary token background, while agent messages are left-aligned and use a different background
2. **Good scroll target** — the bubble element works well with `scrollIntoView()` and the highlight animation
3. **Non-breaking** — only runs when the ChatGPT Chat selector finds nothing

#### How It Resolved Things
After the fix, Codex web conversations have fallback selector support for detecting user messages. Regular ChatGPT Chat remains unaffected because its selector matches before the fallback is reached.

#### Important Note: Selector Stability
Because Codex web is a React-based SPA that may update its DOM structure frequently, the exact selectors that work may change over time. If you see 0 questions on Codex web despite having v6.4+, the DOM structure may have changed. Follow the diagnostic steps in the [General Issues](#messages-not-detected-0-questions-found) section to inspect the current DOM and identify the correct selectors.

---

## Gemini

### "You said" prefix on every question (Firefox + Linux only)

**Versions affected:** v6.2
**Fixed in:** v6.3
**OS:** Linux (tested on NVIDIA DGX Spark, Ubuntu-based)
**Browser:** Firefox
**Not reproducible on:** macOS Firefox with the identical script

#### What It Looked Like
Every question in the navigation panel started with "You said" — for example, "You said what is vertex ai?" instead of "what is vertex ai?". This happened on every single question in the panel, making the summaries harder to read. The issue only appeared on Firefox running on Linux; the identical script on macOS Firefox showed clean question text.

#### Why It Was Happening
Gemini includes a visually-hidden accessibility element (e.g. `<span class="sr-only">You said</span>`) inside each user message container. This span is hidden via CSS (`position: absolute; width: 1px; height: 1px; overflow: hidden` or similar screen-reader-only styling) so sighted users never see it. However, `textContent` — the property our script uses to extract message text — returns **all** text within an element's subtree, including text from visually-hidden children.

On macOS, Gemini may serve slightly different HTML based on user-agent detection, or the CSS selector may land on a child element that doesn't include the accessibility span. On Firefox/Linux, the selected element captures the full container including the hidden prefix.

#### First Fix Attempt — Failed
Added a regex strip after text extraction:

```javascript
let text = msg.textContent || msg.innerText || '';
text = text.replace(/^You said\s*/i, '');
```

**Why it didn't work:** The `^` regex anchor matches only the very start of the string. But `textContent` from a DOM element with nested children includes whitespace and newlines from HTML indentation. The actual extracted string was something like `"\n    You said i already updated..."`. Because of the leading whitespace, "You said" wasn't at position 0, so the regex never matched.

**Tested:** Restarted Firefox, refreshed Gemini — "You said" still appeared on every question.

#### Second Fix Attempt — Success
Added `.trim()` before applying the regex:

```javascript
let text = (msg.textContent || msg.innerText || '').trim();
text = text.replace(/^You said\s*/i, '');
```

**Why this works:** `.trim()` strips all leading and trailing whitespace (spaces, `\n`, `\t`) from the raw `textContent`. After trimming, the string begins directly with "You said", so the `^`-anchored regex matches and removes it. The trim is harmless on all platforms — user message text never has meaningful leading/trailing whitespace.

#### How It Resolved Things
After the second fix, question summaries on Gemini display clean text without the "You said" prefix. Confirmed working on Firefox/Linux after a full browser restart. The fix is a no-op on other platforms and browsers where the prefix doesn't exist.

---

### Navigate button does nothing (Chrome only)

**Versions affected:** v4.0  
**Fixed in:** v5.0  
**Browser:** Chrome only (Firefox and other browsers were not affected)

#### What It Looked Like
The Navigate button appeared on the right side of the screen on Gemini. Clicking it did absolutely nothing — the sidebar panel never slid out. The button sometimes worked immediately after first installing the script, but stopped working after a page refresh. All other platforms (Claude, ChatGPT, Grok) worked fine.

#### Why It Was Happening
Gemini enforces a **Trusted Types Content Security Policy (CSP)** on Chrome. Trusted Types is a browser security feature that blocks all direct `innerHTML` assignments to prevent Cross-Site Scripting (XSS) attacks.

Our v4.0 script used `innerHTML` to build the panel's internal structure — the header bar, site title, refresh button, question list, empty state message, and individual question cards. When the script ran on Gemini in Chrome, every single `innerHTML` assignment was silently blocked by the CSP. The result: the panel `<div>` was created and appended to the DOM, but it was completely empty inside. When the toggle button tried to slide the panel open, it was technically sliding open an empty, zero-height, invisible panel.

DevTools Console showed the error: `TypeError: Failed to set the 'innerHTML' property on 'Element': This document requires 'TrustedHTML' assignment.`

Firefox does not enforce Trusted Types CSP the same way, which is why the script worked fine on Firefox.

A secondary problem was that Gemini is built on Angular and aggressively re-renders its DOM. Even when elements were successfully injected, Angular's change detection cycle could silently remove them. The button and panel would simply vanish without any error message, making the issue intermittent and hard to diagnose.

#### What We Did to Fix It and Why
**For the Trusted Types issue:** We replaced every instance of `innerHTML` with **programmatic DOM creation**:
- `document.createElement()` to create each element
- `.textContent` to set text content safely (not parsed as HTML)
- `.appendChild()` to assemble the DOM tree

This approach is inherently Trusted Types compliant because you never assign raw HTML strings. The browser constructs the DOM tree directly from your JavaScript calls, bypassing the HTML parser entirely. We created a reusable helper function `createElement(tag, attrs, children)` to keep the code readable despite the more verbose syntax.

**For Gemini's DOM re-rendering:** We added three defensive systems:
- **DOM Guardian** — a `MutationObserver` on `document.body` that detects when our elements are removed and re-injects them. This catches Angular's silent element removal.
- **SPA navigation hooks** — intercepts `history.pushState` and `history.replaceState` so our elements survive when the user switches conversations (which Gemini handles as SPA route changes, not full page loads).
- **Periodic health check** — a `setInterval` that runs every 3 seconds on Gemini only, verifying our elements are still in the DOM. This is the last line of defense in case a mutation event is missed.

We also merged two separate `addEventListener('click', ...)` handlers on the toggle button into a single unified handler (`handleToggleClick`), eliminating a potential race condition where both handlers could fire independently.

#### How It Resolved Things
After replacing all `innerHTML` with programmatic DOM creation, the panel builds correctly on Gemini Chrome because no Trusted Types violation occurs. The three defensive systems ensure elements survive Gemini's aggressive re-rendering. The fix is fully backward-compatible — programmatic DOM creation works identically on all browsers, so no platform-specific code branching was needed. The same code now handles Chrome's strict CSP, Firefox's relaxed CSP, and everything in between.

---

## General Issues

### Script not appearing on any site

**Possible causes:**
- Tampermonkey is disabled — check that the extension is enabled in your browser's extension settings
- The script is disabled within Tampermonkey — click the Tampermonkey icon and verify the script shows a green toggle
- Chrome's Developer Mode is off — required for extensions to run. Go to `chrome://extensions/` and enable it
- Page needs a refresh — after installing or updating the script, refresh the page

### Messages not detected (0 questions found)

**Possible causes:**
- The AI platform updated its HTML structure and the CSS selectors no longer match
- The conversation hasn't fully loaded yet — try clicking the ↻ Refresh button in the panel
- System resource exhaustion — if the browser is under memory pressure, DOM queries can return empty results. Check with `free -h` and `htop` on Linux.

**How to investigate:**
1. First, check system resources: run `free -h` and `htop` in terminal to rule out memory issues
2. Open DevTools (F12) → Elements/Inspector tab
3. Right-click on one of your messages → Inspect
4. Look at the element's class names and data attributes
5. Compare with the selectors in the script's `getUserMessages()` function
6. If they don't match, the platform has changed its structure

**Diagnostic console command:**  
Paste this into the DevTools Console to see all `data-testid` attributes on the page:
```javascript
document.querySelectorAll('[data-testid]').forEach(el => console.log(el.getAttribute('data-testid'), '→', el.tagName, '→', el.textContent.substring(0,50)))
```

**Current selectors by platform:**
| Platform | Primary Selector | Fallbacks |
|----------|-----------------|-----------|
| Claude Chat | `[data-testid="user-human-turn"]` | `[data-testid="user-message"]`, `.font-user-message` |
| Claude Code | `div.bg-bg-200.rounded-lg` filtered by `.items-end` parent | (activates only when all Claude Chat selectors fail) |
| ChatGPT | `[data-message-author-role="user"]` | — |
| Codex Web | `div.self-end.bg-token-bg-tertiary` | (activates only when ChatGPT selector fails) |
| Grok | `div.message-bubble` filtered by user/human class | `[data-role="user"]`, `[class*="user-message"]` |
| Gemini | `div.query-text` | `.query-text-line`, `p.query-text-line`, `[data-query-text]`, `.user-query` |
| Bolt.new | `[data-message-id]` filtered by `self-end` | `_MarkdownContent_` inside `self-end`, `backdrop-blur` + `rounded` (bolt.diy), `ml-auto` rounded bubbles |
| Lovable | `div[role="log"] .justify-end` | `bg-neutral-200.rounded-xl`, `ChatMessageContainer .justify-end`, `self-end[class*="bg-neutral"]` |
| Replit | `[data-cy="user-message"]` | `[data-event-type="user-message"]`, `[class*="EventRenderer"][class*="userMessage"]`, class-based with dedup, ARIA roles |
| V0 | `[data-testid="message"]` filtered by `origin-right` + `items-end` | `items-end` only, `bg-v0-gray-200` / `group/message-bubble`, `role="listitem"` + alignment |
| Base44 | `[id^="message-"]` filtered by `.justify-end` | `.bg-slate-200.rounded-xl` |
| Emergent | `[data-testid^="user-message"]` + innermost dedup | `[id^="user-task"]` (broad fallbacks 3-7 removed — see v7.7 changelog) |
| Perplexity | `.group\/query` | `.group\/title .select-text` |
| Firebase Studio | `[class*="_isUser_"]` (in workspace iframe only — see Firebase section) | `[class*="_chatMessage_"]` filtered by `_isUser_` |

---

## v10.9 — SSE Plumbing Deep Dive: Three More Bugs After v10.8 (2026-02-23)

v10.8 fixed the `unsafeWindow` issue and verified that `window._acnFetchPatched` returned `true`. The fetch proxy was on the correct window. But live testing after installing v10.8 showed the context bar still never changed from `(est.)`. Three more bugs were hiding underneath, each invisible until the layer above it was fixed. The following documents the complete 10-step diagnosis that found them.

---

### Key Principle: Layered Diagnosis

**Each layer was invisible until the layer above it was fixed.**

You cannot diagnose TextDecoder issues if fetch isn't intercepting anything. You cannot diagnose line-ending issues if TextDecoder is silently consuming chunks and returning empty strings. You cannot discover that `message_start` has no `usage` field if events are never splitting out of the buffer. This "onion" structure means adding debug logging at step N+1 before confirming step N is fixed will always give misleading results.

| Step | What was checked | Result | What it told us |
|------|-----------------|--------|-----------------|
| 1 | Console manual fetch proxy (bypassing Tampermonkey entirely) | ✅ SSE intercepted | SSE endpoint is accessible, data flows normally |
| 2 | `window._acnFetchPatched` flag after v10.8 | ❌ `undefined` | Patch was being applied to sandbox wrapper window, not real page window |
| 3 | After `unsafeWindow` fix: `_acnFetchPatched` | ✅ `true` | Fetch proxy now on correct real page window |
| 4 | Added `console.log` at entry of `readSSEStream()` | ✅ Magenta log appeared | Stream reader was being created — function was reaching execution |
| 5 | Added `console.log` inside `pump()` loop | ✅ Orange "chunk received" logged | Reader.read() was resolving with data — chunks were flowing |
| 6 | Added `console.log` at entry of `parseSSEEvent()` | ❌ Never appeared | Processing stopped between `pump()` receiving chunks and `parseSSEEvent()` being called |
| 7 | Logged `typeof result.value` and `result.value.length` | `[object Uint8Array]` length > 0 | Chunks contained real bytes — data was present in the typed array |
| 8 | Logged `buffer.length` immediately after `decoder.decode()` | Buffer length stayed 0 | TextDecoder was silently returning empty strings — cross-realm Uint8Array bug |
| 9 | After Uint8Array fix: logged `buffer.length` each iteration | Buffer grew (8006→9170) but never shrank | Events were not splitting — buffer accumulated endlessly without being consumed |
| 10 | After `\r\n` regex fix: `parseSSEEvent()` entry log | ✅ Fired for all event types | Full SSE pipeline working; examined `message_start` payload — no `usage` field |

---

### RESOLVED — Cross-Realm Uint8Array: TextDecoder Silently Returns Empty Strings

**Versions affected:** v10.0 through v10.8
**Fixed in:** v10.9 | **Severity:** Critical | **Platforms:** Claude.ai only

**Symptom:** After fixing `unsafeWindow` in v10.8, `pump()` correctly received SSE chunks (Step 5 confirmed). But `buffer.length` remained 0 after every `decoder.decode()` call (Step 8). No error was thrown. TextDecoder silently consumed the chunk and returned an empty string.

**Root cause:** The cloned response stream (`response.clone().body`) returns typed arrays from the **page JavaScript realm** — the real browser context where Claude.ai's code runs. Tampermonkey runs userscripts in a sandboxed JavaScript environment (a separate VM realm). When you call `new Uint8Array(...)` or `new TextDecoder()` inside a Tampermonkey script, these constructors come from the **sandbox realm**, not the page realm.

`TextDecoder.decode()` in the sandbox realm receives a `Uint8Array` from the page realm. Due to the realm boundary, the sandbox TextDecoder cannot recognize the typed array as one of "its own" — it sees a foreign object. Rather than throwing an error (which would have made this easy to diagnose), it silently returns an empty string. This is a Tampermonkey-specific sandbox isolation behavior, not a standard browser behavior.

**Confirmed at Step 7→Step 8:** Chunk had `typeof result.value === '[object Uint8Array]'` and `result.value.length > 0`. After `decoder.decode(result.value, { stream: true })`, buffer was empty. The data was physically present but inaccessible to the sandbox decoder.

**Fix:** Create a **new** `Uint8Array` inside the sandbox realm, using the page-realm array as the source. `new Uint8Array(foreignArray)` allocates a fresh typed array in the calling realm and copies bytes from the source:

```javascript
// Before (v10.0–v10.8):
buffer += decoder.decode(result.value, { stream: true });

// After (v10.9+):
var copied = new Uint8Array(result.value);  // copy into sandbox realm
buffer += decoder.decode(copied, { stream: true });
```

The one-line copy is the minimal fix. No performance concern — SSE chunks are small (typically 1–4KB each).

---

### RESOLVED — Line Ending Mismatch: Claude SSE Uses `\r\n`, Not `\n`

**Versions affected:** v10.0 through v10.8
**Fixed in:** v10.9 | **Severity:** Critical | **Platforms:** Claude.ai only

**Symptom:** After the Uint8Array fix, `buffer.length` grew correctly — it went from 8006 to 9170 bytes across iterations (Step 9). But it never decreased. `parseSSEEvent()` was never called. The buffer was accumulating text but no events were being extracted.

**Root cause:** The SSE event boundary split used `/\n\n/`:
```javascript
var parts = buffer.split(/\n\n/);
```

Claude's SSE stream uses **`\r\n`** (carriage return + newline) as its line separator, following the HTTP/1.1 convention. An SSE event boundary in Claude's stream looks like `\r\n\r\n`, not `\n\n`. The regex `/\n\n/` never matched, so `parts` always had exactly one element (the entire buffer), and `parts.pop()` assigned the whole buffer back to itself. The loop body never executed.

The same issue affected individual line parsing inside `parseSSEEvent()`:
```javascript
var lines = eventStr.split('\n');
```
With `\r\n` line endings, splitting on `\n` produces lines that end with a stray `\r`. `line.indexOf('event:')` and `line.indexOf('data:')` would still work (the prefix matches), but `line.slice(6).trim()` with `.trim()` would clean up the `\r`. So the inner parsing bug was latent — it would have been fine once events were splitting. Still, the regex was corrected for robustness.

**Fix — two locations:**

Event boundary split in `readSSEStream()`:
```javascript
// Before:
var parts = buffer.split(/\n\n/);
// After:
var parts = buffer.split(/\r?\n\r?\n/);
```

Line separator in `parseSSEEvent()`:
```javascript
// Before:
var lines = eventStr.split('\n');
// After:
var lines = eventStr.split(/\r?\n/);
```

The `\r?` makes both regexes tolerant of both `\n` and `\r\n` line endings — safe against future changes in Claude's stream encoding.

---

### DEAD END CONFIRMED — Claude Web SSE Has No Token Usage Data

**Versions investigated:** All versions through v10.9
**Status:** Not fixable from userscript context | **Platforms:** Claude.ai web UI only

With all plumbing fully fixed after Steps 1–9, `parseSSEEvent()` fired successfully for every event type. The `message_start` payload was logged in full:

```json
{
  "type": "message_start",
  "message": {
    "id": "chatcompl_...",
    "type": "message",
    "role": "assistant",
    "model": "",
    "content": [],
    "stop_reason": null,
    "trace_id": "...",
    "request_id": "..."
  }
}
```

**No `usage` field.** No `input_tokens`. No `output_tokens`. `message_delta` and `message_stop` events were also examined — none contain usage data.

Claude's web UI deliberately strips the `usage` field from the SSE stream before delivering it to the browser. In the direct Claude API (for developers), `message_start` always includes `"usage": { "input_tokens": N, "output_tokens": 0 }`. This field is simply absent in the web UI's streaming responses.

**This is a dead end for exact token tracking via SSE from a userscript.** There is no way to obtain `input_tokens` from a Claude.ai page session without direct API access (which requires an API key, separate from the web UI session).

**Do not re-investigate this path.** The plumbing is now known-good (Steps 1–9 all pass). The data simply isn't there.

**What Claude web SSE DOES provide (usable for context tracking):**
- `content_block_delta` with `type: "text_delta"` — exact output text, character by character
- `content_block_delta` with `type: "thinking_delta"` — exact extended thinking text, character by character
- `message_start` — message lifecycle start (no token counts)
- `message_delta` — message lifecycle delta (no token counts)
- `message_stop` — message lifecycle end

**What it does NOT provide:**
- `input_tokens` — stripped by web UI, only in direct API responses
- `output_tokens` — same

**v10.9 approach:** Use `thinking_delta` chars as the one SSE-only signal that DOM cannot capture (extended thinking is hidden behind a collapsed toggle, invisible to `innerText`). DOM text provides all visible content. Combined with system overhead (15K constant), this gives a hybrid estimate that's more accurate than DOM-only for thinking-heavy conversations.

---

## v10.12/v10.13 — Post-Review Fixes (2026-03-10)

---

### RESOLVED — Summary Map Segments Overlapping Each Other

**Versions affected:** v10.11 only
**Fixed in:** v10.13 | **Severity:** High (visual corruption) | **Platforms:** All

**Symptom:** In the Summary panel, conversation map brackets overlapped adjacent segments. Child brackets and topic pills spilled into the section below. On long conversations the entire map became unreadable.

**Root cause:** The map container had a fixed `height` (`Math.max(300, Math.min(700, totalLines * 2.2))px`) and used `flex-grow` on each segment row to partition that space proportionally. When a segment expanded due to children or topic pills, it overflowed its allocated flex slice into the next segment's zone. Adding `overflow: hidden` to the container only clipped the overflow — it did not give segments room to grow.

**Fix:** Removed `container.style.height`. Replaced `flex-grow`/`flex-basis`/`min-height: 0` on segment rows with `segEl.style.minHeight = Math.max(36, Math.floor((seg._lineCount / totalLines) * 600)) + 'px'`. Segments now declare a proportional minimum height and expand freely to fit their content. The container grows with its children; the panel scrolls.

**Snapshot column sync:** The snapshot column uses `flex-grow` (not `min-height`) on its zones, and `align-items: stretch` on the shared flex parent keeps both columns matched in total height without a fixed coordinate.

---

### RESOLVED — Drag Lag on Orbital Button Zone

**Versions affected:** v10.10–v10.11
**Fixed in:** v10.13 | **Severity:** Medium (UX degradation) | **Platforms:** All orbital platforms

**Symptom:** Dragging the orbital button cluster up or down the right edge of the screen was visibly laggy, especially at fast mouse speeds.

**Root cause:** `_orbDragMove()` called `orbRender()` on every `mousemove` event. `orbRender()` performs DOM reads (viewport dimensions, container measurements), repositions all dot elements, and recalculates hitzone geometry — triggering a synchronous browser layout reflow on every mouse event.

**Fix:** During drag, `_orbDragMove()` now applies only `zone.style.transform = 'translateY(' + offsetPx + 'px)'`. CSS `transform` is GPU-composited and never triggers layout reflow. `orbRender()` fires once in `_orbDragEnd()` after mouseup to finalize positions and remove the transform.

---

### RESOLVED — Pivot Detection Matching Technical Terms

**Versions affected:** v10.11 only
**Fixed in:** v10.13 | **Severity:** Medium (incorrect segmentation) | **Platforms:** All

**Symptom:** In coding or data-analysis conversations, the phrase "pivot table", "pivot column", or "pivot point" caused an unexpected segment break in the Summary conversation map.

**Root cause:** `PIVOT_PHRASES` included the bare word `pivot` as a match, intended to catch "let's pivot". The regex matched any occurrence of the word regardless of context.

**Fix:** Removed bare `pivot`. Added explicit transition forms `let's pivot` and `pivot to` instead — forms that cannot plausibly appear in a technical context. Also tightened `unrelated` → `unrelated question` and `something else` → `something else entirely` to reduce false positives from mid-sentence usage.

---

### RESOLVED — Summary Snapshot Column Creating Excessive DOM Nodes

**Versions affected:** v10.11 only
**Fixed in:** v10.13 | **Severity:** Medium (rendering lag on large conversations) | **Platforms:** All

**Symptom:** Opening the Summary panel in a conversation with large code blocks or pasted logs caused a noticeable delay before the panel rendered. In extreme cases (multi-thousand-line pastes), the browser tab stalled briefly.

**Root cause:** The snapshot column creates one `.acn-snap-line` DOM node per ~80 characters of message text. There was no upper bound per message. A single pasted log entry of 12,000 characters would create 150 line nodes; several such messages could push the total DOM count into the thousands.

**Fix:** Applied `Math.min(15, ...)` cap in two places: (1) the `_lineCount` accumulator (used to set `flex-grow` on bracket segments), preventing any message from dominating vertical proportions; (2) the inner loop that appends `.acn-snap-line` elements, capping each message at 15 line nodes regardless of text length.

---

### RESOLVED — Sub-Segments Dropped When Map Segments Merge

**Versions affected:** v10.11 only
**Fixed in:** v10.13 | **Severity:** Low (missing nested brackets after merge) | **Platforms:** All

**Symptom:** After `_sumMergeExcessSegments` ran on a conversation with more than 10 segments, the merged parent segments lost their nested child brackets. The D2 map showed only flat top-level segments with no sub-segments, even on segments with 8+ messages.

**Root cause:** `_sumMergeExcessSegments` constructed the merged segment object without a `children` field. The original segments had `children` populated by `_sumBuildSubSegments`, but the merge code rebuilt the object from scratch and omitted the field.

**Fix:** Added `children: _sumBuildSubSegments(mergedMsgs)` to the merged segment object, where `mergedMsgs = a.messages.concat(b.messages)`. The sub-segment pass is re-run on the combined message list, which may produce different children than either source segment alone (since the combined context may have stronger or weaker topic shifts).

---

## Reporting New Issues

If you hit a problem not listed here:

1. Note which **platform**, **browser** and **userscript manager** (Tampermonkey, Userscripts, …) are affected
2. Note which **operating system** you're on (macOS, Linux distro, Windows), and the browser and manager versions
3. Check system resources first (`free -h` and `htop` on Linux)
4. Open DevTools Console (F12) and check for error messages
5. Look for `[ACN]` lines in the console — on Claude, copy every `[ACN] index…` line, which names the
   transport that failed (v12.9) — and any `AI Nav:` lines
6. Include the error text when reporting
7. Open an issue on GitHub with these details


---

## Image Gallery

### Image Gallery shows "No images" even though I uploaded images

**On Perplexity:** This is a known limitation. Perplexity displays uploaded images as text file attachments in a dropdown rather than rendering them as inline `<img>` tags in the conversation DOM. The gallery cannot detect images that are not rendered inline. This is intentional — attempting to programmatically open each attachment dropdown to extract the image URLs would be too fragile and invasive.

**On Claude, ChatGPT, Gemini, or Grok:** If the gallery is not detecting images that ARE displayed inline, the platform may have changed its DOM structure since the last verified inspection (March 13, 2026). Please open a GitHub issue with a screenshot of the image in your conversation and the platform name, and the selectors will be updated.

---

### Platform-specific image gallery history

This section documents past breakages, root causes, and fixes for reference. If the gallery breaks again, these notes explain what changed last time and what to look for.

---

#### Claude — March 13, 2026 (fixed in v11.4)

**Symptom:** Gallery showed "No images (0)" on Claude even with clearly visible uploaded screenshots in the conversation.

**Root cause:** Claude.ai introduced a **Files Panel** — a collapsible sidebar (`div.w-0`, `opacity-0 pointer-events-none` when closed) that renders all uploaded file thumbnails in a completely separate DOM subtree from the conversation messages. The gallery previously searched for images *inside* each user message element returned by `getUserMessages()` (which returns `[data-testid="user-message"]` elements). With the files panel, no images exist inside any message element — they all live in the sidebar.

Additionally, the previous broad filter selector `img:not([class*="avatar"]):not([width="16"])...` relied on HTML `width`/`height` attributes that modern Claude images don't have, making it both unreliable and obsolete.

**How to detect if this breaks again:**
Open DevTools Console on a Claude conversation with uploaded images and run:
```javascript
document.querySelectorAll('[data-testid="user-message"]').length        // should be > 0
document.querySelectorAll('img[src*="/api/"][src*="/files/"]').length   // should match your image count
// If the first is > 0 but the second is 0, the file URL pattern changed
// Check: document.querySelectorAll('img').length and inspect srcs manually
```

**Fix applied:**
- `imageSelector` changed to `img[src*="/api/"][src*="/files/"]` — targets Claude's API file endpoint (`claude.ai/api/{conv-id}/files/{file-id}`)
- Added `imageSelectorScope: 'document'` — queries the entire document instead of scoping to individual message elements
- Since images have no DOM association with specific messages, the scroll target falls back to the image element itself (located in the files panel)

**What to check if it breaks again:**
1. Run `document.querySelectorAll('img[src*="/api/"][src*="/files/"]').length` — if 0, the URL pattern changed
2. Find the actual uploaded image srcs: `Array.from(document.querySelectorAll('img')).map(i => i.src).filter(s => s.includes('/api/') || s.includes('claude'))`
3. Check if images are still in a separate panel or back inline in message elements

---

#### ChatGPT — March 13, 2026 (fixed in v11.4)

**Symptom:** Gallery showed "No images (0)" on ChatGPT even with clearly visible uploaded images in the conversation.

**Root cause:** ChatGPT migrated uploaded image hosting from `files.oaiusercontent.com` (OpenAI's external CDN) to `chatgpt.com/backend-api/estuary/content` (an internal backend proxy). The selector `img[src*="files.oaiusercontent.com"]` matched zero elements because the CDN no longer serves user uploads. This was a silent infrastructure change with no public announcement.

The good news: uploaded images are still rendered inline inside `[data-message-author-role="user"]` elements at approximately 7–8 DOM levels deep. Per-message scoping still works; only the URL pattern needed updating.

**How to detect if this breaks again:**
Open DevTools Console on a ChatGPT conversation with uploaded images and run:
```javascript
document.querySelectorAll('[data-message-author-role="user"]').length              // should be > 0
document.querySelectorAll('img[src*="backend-api/estuary/content"]').length        // should match your image count
// If the second is 0, the URL pattern changed again
// Check: Array.from(document.querySelectorAll('img')).map(i => i.src).filter(s => s.length > 20 && !s.endsWith('.svg'))
```

**Fix applied:**
- `imageSelector` changed from `img[src*="files.oaiusercontent.com"]` to `img[src*="backend-api/estuary/content"]`
- Per-message scoping (`[data-message-author-role="user"]`) preserved — no `imageSelectorScope` change needed

**What to check if it breaks again:**
1. Run the detection snippet above — if `backend-api/estuary/content` count is 0, the proxy URL changed
2. Find actual uploaded image srcs and look for the common pattern: `Array.from(document.querySelectorAll('img')).map(i=>i.src).filter(s=>s.includes('chatgpt.com') && !s.includes('.svg'))`
3. Check if images are still inside `[data-message-author-role="user"]` or moved to a separate container (like Claude's files panel)

---

#### Gemini — March 12, 2026 (fixed in v11.3)

**Symptom:** Gallery showed "No images (0)" despite correct `img[data-test-id="uploaded-img"]` selector.

**Root cause:** Gemini's uploaded images live in `user-query-file-carousel`, which is a *sibling* of `div.query-text` (what `getUserMessages()` returns) inside the parent `user-query` custom element. Per-message `querySelectorAll` on `div.query-text` finds nothing because the images are not descendants — they are siblings.

**Fix applied:** `imageSelectorScope: 'document'` — queries document-wide, then associates images to messages by checking if `msgEl.parentElement.contains(img)` (one level up catches the shared `user-query` parent).

---

#### Grok — March 12, 2026 (fixed in v11.3)

**Symptom:** Gallery showed "No images (0)".

**Root cause:** Two issues: (1) The most recent user message with uploads lives in `div#last-reply-container`, a separate DOM branch from `div.message-bubble` elements returned by `getUserMessages()`. (2) The selector `img[src*="assets.grok.com"]` also matched profile picture avatars.

**Fix applied:** `imageSelectorScope: 'document'` + selector refined to `img[src*="assets.grok.com"][class*="object-cover"]` to exclude avatars (which use `aspect-square h-full w-full` class, not `object-cover`).
