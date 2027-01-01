# Changelog

All notable changes to this project will be documented in this file. Each entry documents not just what changed, but *why* — the problem, the technical root cause, the approach we chose, and how it resolved the issue.

---

## [12.25 — Gemini: Navi Works on the Rebuilt Page and on the Old One] — 2026-12-31

**PR:** #122 | **Change:** one block of helpers finds a Gemini turn, its question, answer, id and scroller on either page
(`gmTurnEls`, `gmTurnId`, `gmTurnById`, `gmTurnOf`, `gmQuestionIn`, `gmAnswerIn`, `gmScrollerEl`); turns with no id are
placed beside the index by one alignment (`gmIxAlign`); `@version` and `ACN_VERSION` 12.25. Decision: DEC-077.
Problem and debugging: TROUBLESHOOTING, "Gemini's rebuilt page". Perplexity: no change (below).

### Problem
- **The live session of 2026-12-31** (Navi Mac Safari, Chrome, Firefox; Navi Windows Chrome; v12.24): on Gemini the jump
  to question 1 and the bookmark flags failed and the index check no longer read "ok", while Navigate's list, Search and
  the export worked. On Perplexity Navigate fell back to the page and bookmarks had no key.

### Root cause
- **Gemini serves a rebuilt page beside the old one** (Layer 1). Measured [Navi Mac Chrome, test account, v12.24]:
  `div.conversation-container`, `infinite-scroller.chat-history`, `div.query-text` and `model-response` are gone; the
  history read is unchanged, which is why the list survived. The turn's 16-hex id is still there, on the answer only
  (`data-model-response-turn-id="r_<id>"`), and equals the history's id 3 of 3. The owner's account got the old page the
  same day, so both are live.
- **Perplexity answers the thread read with 403** for the test account, through both transports; the owner's own account
  gets 200. Why is not known. It is a refusal, so nothing was built around it (the owner's rule).

### Approach
- **One place that knows a turn**, for both pages, instead of new selectors in each function. Bookmarks keep their keys.
- **A question with no answer has no id there.** `gmIxAlign` places it by its neighbours and its text, and the self-check,
  jumps, export, history tracker and pager all go by that. One it cannot place: the export names it at once; Navigate,
  Search and Summary say how many are not listed; the newest page is read for it at 20 s, 60 s and 180 s, then no more.
- **The start of a chat** is not inferred from a page of fewer than 10 turns there (its page size is unmeasured): a ready
  index decides, or 8 s at the top once no index is on its way. A jump's page cap there is the chat's turns + 2.
- **Old positional bookmarks (made before v12.17) are never bound automatically on the rebuilt page.** They read "Q#?" and
  can be deleted. Built first with proof rules; four review rounds each found a way a failed question's bookmark could be
  bound to its retry (DEC-077). The old page keeps its rule.

### Results
- **Live, rebuilt page** [Navi Mac Chrome, test account, three questions, the final build by hash]: every check that could
  be judged passes: load, Navigate, order, numbers, the jump to Q1, flags, both standing bookmarks, adding, numbering,
  keeping and deleting. v12.24 on the same page fails the jump, the flags and the index check.
- **Live, old page** [the owner's Chrome, `96b519c1`, 32 questions, the final build]: first, middle and last jumps land; a
  question and an answer bookmark land after a reload; index check "ok". Search and the export were checked on the first
  v12.25 commit (`e017118`). Perplexity `de5dd7ce`: 12 listed, three jumps land.
- **Suite and probes** (Chromium): 562 of 562, every probe green. New: `probes/check-gemini-new-page.js` runs the Gemini
  index, history and bookmark probes on the rebuilt markup, with its own checks N1-N14; v12.24 fails it.

### Known limits
- **Not checked live:** loading older turns, far jumps and the gallery on the rebuilt page (the test chat has three turns);
  they are covered by the mock only.
- **CI does not run the new probe:** the lanes are listed in `.github/scripts/probe-lanes.sh` (ROADMAP 47).
- The rebuilt page's chat input is not found: inserting text falls back to the clipboard (ROADMAP 48).

## [12.24 — Claude: Answer Bookmarks Land in Long Chats; Rows Counted as the Page Draws Them] — 2026-12-30

**PR:** #120 | **Change:** the render predicate gives an empty answer entry right after an answer no row of its own
(`inPrevRow`), and the sole-answer rule and the pairs' exactness follow it; an attachment-only question's row is
identified by its own key (for a question without text) and counts as a neighbour; stored rows' stamps count drawn
rows, a v12.23 stamp is read only on a chat without merged entries, a record with no stamp never once Claude's paged
page has been seen, and a stamped record never without the history marker; `@version` and `ACN_VERSION` 12.24.
Decision: DEC-076. Problem and debugging: TROUBLESHOOTING, "answer bookmarks far up a long chat".

### Problem
- **The owner's report on v12.23** (2026-12-30, Safari + Userscripts, a 61-question chat): jumps to Q1, Q2 and Q3
  worked, but the bookmark on the answer to Q19 moved a little and failed with "That message is not currently
  rendered" (v12.22: it did not move).

### Root cause
- **Claude draws an empty second answer entry in the first answer's row** (Layer 4 again). Measured live [Chrome +
  Tampermonkey, the owner's profile, visible tab, 2026-12-30]: `146d65d2` has 124 rows for 126 path entries,
  `6e1441cf` 496 for 515; 21 of 21 such entries are completed with no content blocks. Navi counted each as a row, so
  every row past it was one off: the pairs in view disagreed and answer jumps ended `EXIT=nudge-cap` (`146d65d2` A19 on
  v12.23; `6e1441cf` A100 on an early v12.24 build), and answers with a second entry were never a sole answer, so their
  flags made "A#?".
- **An attachment-only question gave no pair**: its row has no user-message node, so its own key (measured: 23 of 23
  such rows carry it) was never read, and a landing beside it had nothing to re-locate the answer by.
- **Stored-row holes** the review found: a v12.23 stamp counted the merged entries and could match again elsewhere; a
  record with no stamp was read at its row after a page of older history had renumbered the rows (v12.23 had this for
  ordinary answers too), and an index rebuild reset the count that guarded it; without the history marker, no stamp
  was checked at all.

### Approach
- **Rows as the page draws them** (DEC-076): `ciBuildRenderable` marks the merged entry `inPrevRow`, `ciEntryRenders`
  gives it no row, `_ciSoleAnswerAfter`/`Before` skip it, and `ciResolveFromPairs` treats a gap of such entries as
  adjacent. Only the measured shape merges.
- **Attachment-only questions by their key** (`_ciRowIsBare`), when the key names a question without text; they are
  pairs, anchors and neighbours for the placement and the shift.
- **Search** (GitHub Codex on PR #120): its rows past the snapshot are counted from `_ciSnapshotRows` plus an answer
  still being written, so that answer is listed once, with its fresh text read from its own row; an attachment-only
  question is never gathered as an answer.
- **Stamps:** `pendingShiftRows` on new records; the read rules above. A record from before v12.23 left unplaced on the
  paged page now keeps "A#?" until the answer is flagged again (every rule that read its row there had a hole).
- **Not kept:** trusting an answer row's own key (its question's uuid plus `-hub-reply`). Built first; three review
  rounds found 8 CRITICALs in ways around its guards, and the live A100 failure showed the row count was still wrong.
- **Gates:** `check-claude-paged-jump` PJ16, PJ17, PJ21, PJ24, PJ25 (v12.23 fails all five), PJ27-PJ29 (the round-3
  build fails all three), PJ30 (the round-4 build fails it), PJ31 and PJ32 (`c66dc3e` fails both) and the guards PJ18-PJ20, PJ22, PJ23, PJ26; `run-answer-mutants` M12's pattern follows v12.24,
  and M14 and M16, which had not matched since v12.15, are repointed (all 18 caught).

### Verification
- [live, the agent's check, not acceptance: Chrome + Tampermonkey, the owner's profile, a visible tab, 2026-12-30]
  **v12.23:** the A19 card on `146d65d2` from the bottom: `EXIT=nudge-cap`, the toast. **The final build:** each from the
  bottom, no toast, the target in view below the header and still there 2 s later: `146d65d2` A19 (a fresh load,
  `3b-local` in 2 iterations), A20 (between two attachment-only questions), A31 (a merged row); `6e1441cf` A100 (a fresh
  load: 15 pages, 32 → 496 of 496 rows, `3b-local` in 1 iteration), A240 (a merged row), Q1; `38aa0886` Q1 (a fresh
  load), A70; "all 496 rows loaded; the rows line up with the index again". Its flags on A19, A20, A31, A70, A100 and
  A240 were placed by uuid ("Answer to Q#N"). That is the round-4 build (`d00573c`); `c66dc3e` landed A19 (a fresh
  load) and A20 (placed by uuid) on `146d65d2`, and A100 (a fresh load) and Q1 on `6e1441cf`, the same way. The PR's
  final head (`402fd07`, after GitHub Codex's Search fixes): A19 from a fresh load landed (`3b-local`, no toast);
  Search for a common word listed 120 results, 62 answers, no label twice; its A#10 result landed on A10's row. Earlier v12.24 builds also landed A5, A35, A100 and Q53 on `38aa0886` and A5, A125, A189, A200 and Q124 on
  `6e1441cf`.
- **Not checked live:** Safari + Userscripts and Firefox + Tampermonkey (owner acceptance, DEC-031, steps 51-53).
- [probe, Playwright, headless, this Mac] `check-claude-paged-jump` 32 of 32 on this build; v12.23 fails PJ16, PJ17,
  PJ21, PJ24, PJ25. Every new mechanism has a mutant its check fails on (the commit messages), except the five DEC-076
  lists as reasoned. `run-answer-mutants`: 18 of 18 caught.
- [local, Playwright, headless, this Mac, 2026-12-30 21:40–22:25Z, head `c66dc3e`] `npm test` 562 of 562 on Chromium,
  Firefox and WebKit (no retries); every probe on Chromium and the 15 three-engine probes on Firefox and WebKit: 49 of 51
  runs exit 0. The two others: `check-gm-storage` G6 on Chromium and Firefox (two writes of one key landing out of order,
  a timing check), which then passed alone 2 of 2 on each engine, and on v12.23; v12.24 changes no storage code
  (ROADMAP 46). `check-claude-far-jump` 40 PASS lines per engine (its own 8 and the paged probe's 32). The Search fix
  after it (GitHub Codex, `check-claude-paged-jump` 34 of 34, PJ31 and PJ32 added): `npm test` and the Claude probes
  on Chromium locally; all three engines in CI.
- [review] Tier 1 Fable and Tier 2 Opus on the first design (1 CRITICAL each, the same); Tier 3 the Codex CLI on
  `gpt-6.3-astra` at xhigh, five rounds, the cap: 1 CRITICAL / 3 WARN, 2 / 1, 5 / 0 (then the redesign), 2 / 5, 6 / 3;
  round 5's fixes were reviewed by no local round (GitHub's Codex next) (`reviews/review-2026-12-30-c66dc3e.md`).

---

## [12.23 — Claude: Jumps on the Paged History, and the Meter Knows Opus 5.6 and Sonnet 5.6] — 2026-12-29

**PR:** #119 | **Change:** a Claude jump pages Claude's held-back history in before it runs (`ciJumpToFullPathIndex`
→ `ciPageHistoryIn`, then the settle loop `ciJumpLoop`); the loop's row model, its geometry and the answer bookmarks
follow Claude's new markup; the context meter gives `claude-opus-5-6` 1M and both Sonnets 5.6 and 5.5 500K (DEC-074);
`@version` and `ACN_VERSION` 12.23. Decisions: DEC-074, DEC-075. Problem and debugging: TROUBLESHOOTING, "Claude's
paged history".

### Problem
- **The owner's own use:** in a Claude chat that had grown by 5 to 10 messages, jumps stopped landing: "That message is
  not currently rendered", some jumps did not move the page, and after scrolling up by hand a jump went past the message
  or stopped short.
- **The meter:** an Opus 5.6 chat read 200K under its raw id, and Sonnet 5.6 had no entry.

### Root cause
- **Claude now pages its history (Layer 4, a new shape).** Measured live on v12.22 [Chrome + Tampermonkey, the owner's
  profile, visible tab, chat `3d7b6dc1`, 140 questions, 2026-12-29]: a load holds the newest 32 messages; each time the
  view comes within 400 px of the top the page fetches about 30 older ones (`ReadConversationHistory`) and prepends
  them, numbering every row from 0 again. Navi's settle loop equated a row number with a place in the conversation.
  Measured on v12.22, three clicks each: Navigate and a question bookmark to Q1 from the bottom landed on the oldest
  LOADED message (path 247, then 218, then 189: one page further up per click) with no toast; Navigate and both
  bookmarks to Q70, and the answer bookmark to A1, toasted and put the view back (it looked unmoved); Q140 and A140 from
  the top landed once the history had been loaded.
- **Two loop defects the paging exposed.** With the whole history loaded by hand, Q70 still toasted 3 of 3: the answers'
  `data-turn-key` is now their question's uuid plus `-hub-reply`, so a 3-row cluster in view held one usable pair
  against the pinned tail's two, the geometry anchored on a tail row, and each move halved toward the top. And an answer
  loaded after the first page stayed unplaced ("A#?"): the snapshot boundary stayed at the load-time 32.
- **A tall target landed under Claude's 45 px header** (the scroller's `scroll-padding-top`), its first lines hidden.
- **The meter:** the model table stopped at 5.5. The help center (article 8606394, updated 2026-12-21, read raw
  2026-12-29) lists Opus 5.6 and Sonnet 5.6 at 1M, and 500K for Sonnet 5.6 and 5.5 where chat and Cowork are combined.

### Approach
- **Page in, then the unchanged loop** (DEC-075): only on the page that holds history back (the feed's `data-older`
  marker), so the mocks and older markup are untouched. The pager writes `scrollTop = 0` only, owns its token, busy
  flag and user-scroll abort, ends on the whole history, the marker's "nothing left", 4 s without a page or 30 s, logs
  one `[ACN] history: paged in …` line, and a failure puts the view back by its distance from the bottom.
- **Identity over counts:** the head rule (row 0 = Q1) and the text match refuse a row whose own key names another
  message (an answer's December key read as its question's uuid plus a suffix).
- **The snapshot boundary in the page's numbering** (`_ciSnapshotRows`, from the newest keyed question's row and
  place); the load-time warning lifts once all is in.
- **The loop's geometry:** the anchor and the bisect's tail exclusion come from the cluster in view; a 'start' landing
  on Claude leads by the scroller's `scroll-padding-top`.
- **Stored bookmark rows read only in their own numbering:** a record made on the paged page stores how many messages
  lay before row 0 (`pendingShift`); its row is read only while that holds. Every record from before reads as in
  v12.22.
- **The meter:** the three entries; both Sonnets 500K because nothing Navi reads says whether an account is combined
  (the org list, the usage read and the conversation JSON, checked by key name) and a meter that warns early is safer
  (DEC-074). `claude-opus-5-6` measured (3 of 180 chats), `claude-sonnet-5-6` expected.
- **Gates:** `probes/check-claude-paged-jump.js` (PJ1-PJ14), run by `check-claude-far-jump.js` so CI's lanes are
  unchanged, on the mock's new `pagedHistory`, `windowSize`, `rowHeights`, `estimatedHeight`, `stickyHeader` and
  `measureAll()` (all off by default), with the live chat's own row heights; `check-ctx-limit` L12-L14.

### Verification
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

## [The Live Test System, December: 29 New Live Checks, the Loops Switched On, the Owner's Daily Session, the Export Files Cleared, and `docs/SYSTEM.md` (no userscript change)] — 2026-12-02 to 2026-12-13

**Private repo:** `ai-conversation-navigator-private-lab`, lab PRs #77 to #97 (main `a298ea7` … `4665ca6`) | **Public:**
PRs #115 (`6a35fc8`, ROADMAP 23-25) and #116 (`2c134e1`, ROADMAP item 5, TESTING.md, ROADMAP 26-28), docs only | **The
userscript is unchanged** (v12.22, `63624b7e…`). Decisions: DEC-067 to DEC-073. Problems and their debugging:
TROUBLESHOOTING's "live test system, December 2026" block. The system as built: the lab's `docs/SYSTEM.md`.

### Problem
- **The four frozen live checks proved little.** They showed that Navi loads, Navigate counts, one jump lands and one bookmark
  is made, and nothing about Navigate's order and numbers, the meter, the jumps, bookmarks, Search or the export (the owner's
  item E).
- **The fix loops only ran when the orchestrator started a session with `--dispatch`.** The owner did not yet start the daily
  session.
- **Export files piled up** in the VMs' Downloads folders.
- **No single document said what the system is today.** The runbook and DEC-065 had grown into chronological records.

### What was built (lab PRs)
- **Item E part 1: 29 new checks in four groups** (DEC-067):
  - **Group 1, #77:** the groundwork, with the results `not-judged` and `cannot-see`, per-chat positions and words, and a
    settled wait (60 s cap, 90 s on Gemini). Plus `nav.order-all`, `nav.numbers`, `nav.status-honest`, `ctx.model-window`
    (Claude) and `ctx.present`.
  - **Group 4, #78:** Search (`search.marker`, the answer, question and shared words, `search.jump`) and `exp.full-toast`,
    with an objection hook and a page watcher during action windows.
  - **Group 2, #80:** a one-jump engine (`jumpOnce`, `landedPlace`, `jumpVerdictOf`) and the jump group (`jump.rule-first`,
    last, early, seventh, middle, verdict, no-fail-toast).
  - **Group 3, #81:** flags, standing bookmarks in a private ledger, add and number checks, cards and card jumps, and a
    clean delete. The checker never removes a card it cannot prove is its own (DEC-068).
  - **Rules for every group:** each check's test was red first; the frozen four stayed byte for byte; every new check
    started uncalibrated.
- **#79:** the export file is read from the VM before each close (information only). It fixed Safari's "download in
  progress" quit (DEC-070).
- **Follow-ups:**
  - **#83:** a baseline history line for the frozen four.
  - **#84:** a stored copy carries its chat's config, so GitHub's CI judges without the private chat list.
  - **#85:** the loops' CI reads cannot-see and not-judged.
  - **#86:** the long chats' 40 questions and their paste page.
  - **#87:** the answer-card tie: Navi's index text holds one more character on Linux ChatGPT.
  - **#88:** the short-chat rotation, once long chats join (11 loads per site per session), and fix checks only from one
    chat-list snapshot.
  - **#89:** the long chat's read-back, numbers only. A chat's address lives only in the receiver's memory (DEC-069).
- **#91:** the unit suite green on main (103 failures from pins and anchors of older versions).
- **#90 and #92:** a calibrated new check goes job → loop → live fix check, with a per-site `fullRun` count. Then the seven
  calibrated checks left the uncalibrated list, with 240 pass rows from `session-2026-12-04T1155` (the baseline holds 400
  rows; 10 of the 33 checks are calibrated).
- **#93:** one integration test's stand-in answers every armed check.
- **#94:** the owner's daily command (runbook 10.33), the pop-up protocol (10.34), and the rule "a new Navi feature ships with
  its check in the same PR".
- **#95:** the export files are removed at each stage's end, narrowly, by their own helpers (DEC-072):
  - Unix: `O_NOFOLLOW` through the folder's descriptor, with the link count checked after each unlink;
  - Windows: a handle checked by file id and final path, then marked for deletion;
  - Safari's hyphenated copies were measured before any removal.
- **#96:** on a short chat, the checks that need a long chat count as not applicable in the Discord count and the grid
  (`pipeline/lib/applicable.js`). A run-time skip counts against a cell; a not-judged row shows "NJ".
- **#97:** `docs/SYSTEM.md`, the system as built, checked statement by statement against the code. Runbook 10.34 became a
  table of every pop-up seen in a VM (DEC-073).
- **VM settings** (no code reads them; a guess until a session shows them):
  - Safari: downloads allowed on every site;
  - Navi Linux Firefox: `browser.download.alwaysOpenPanel` false;
  - Tampermonkey, all seven browsers: "Show update notification: Disabled";
  - Navi Windows Chrome and Edge: `DefaultBrowserSettingEnabled = 0` (machine policy).

### Results
- **`session-2026-12-04T1155`** (all four groups): 40 of 40 accepted, 5 recorder loads, the export saved in all 40, 86 min.
  Loads took 69 to 119 s, and the settled wait 2.9 to 9.0 s (median 4.2 s).
- **`session-2026-12-12T1846`**, the first with `--dispatch` (the owner's go): 8 of 8 pre-checks, 40 of 40 accepted, no new
  failure, no job, 92 min. Four trips, each handled by hand and then by a setting: Tampermonkey's changelog tab in three
  Firefoxes, and Windows Chrome's default-browser dialog.
- **`session-2026-12-13T0500`, the owner's first own daily session:** 8 of 8, 40 of 40 accepted (30 with every check
  passing), no new failure, no job. The export files were cleared in all three VMs (18, 15 and 12, none left).
- **Unit suite:** 2,484 passed, 0 failed (lab #95's head). Every lab PR had its local Codex rounds and GitHub's Codex clean
  twice; the read-first ones (#85, #90) were merged only after Claude in chat's read.

### Known limitations and follow-ups
- **23 of the 33 checks are uncalibrated.** Those that need a long chat are not judged anywhere until the long chats join
  (item E part 2).
- **Grok:** "no scroller found" in six browsers, and its first-row jump fails. **Claude:** the frozen jump ends above the view
  in Edge and both Linux browsers, the same with the old checker (open, part 2).
- **The live fix check still waits for a go typed by hand.** The owner's plan for the next session (the lab's HANDOFF, in the
  owner's words; nothing built): it starts by itself after GitHub's Codex is clean twice, under a session's start checks, and
  a loop can finish overnight.
- **Six VM settings are not read by any code.** Nothing sees a tab opened in front of the armed page during a load.

---

## [12.22 — Claude: Fable 5.2's 1M Context Window in the Meter] — 2026-12-02

**Change:** `CLAUDE_CTX_BY_MODEL` gives `claude-fable-5-2` 1M tokens and `CLAUDE_MODEL_NAMES` names it "Fable 5.2";
`@version` and `ACN_VERSION` 12.22.

### Problem
- On a Claude Fable 5.2 chat, the context meter estimated against 200K instead of 1M, so it read five times too full
  (the owner's Safari smoke check of v12.21, Safari + Userscripts, 2026-12-02).

### Root cause
- Not a break: the per-model table (v12.16, DEC-056) predates Fable 5.2. An id the table does not list reads 200K, the
  help center's rule for every unlisted model, and the meter's label showed the raw id
  (`claude-fable-5-2 · 200K window`).
- The help center's "Chatting with Claude" table (https://support.claude.com/en/articles/8606394, re-read 2026-12-02;
  the page says "Updated over 3 weeks ago") lists Claude Fable 5.2 at 1M tokens.
- claude.ai stores the model as exactly `claude-fable-5-2`: in the conversation JSON the index reads (v12.19's own
  meter stamped `data-acn-ctx-model="claude-fable-5-2"`, below), and in 4 of the owner's 40 most recent conversations
  in the conversation list (page realm; both the owner's Chrome profile, 2026-12-02).

### Approach
- One entry in each table, in the existing dateless-id form (a dated id still resolves, as before). The 2026-11-01
  decision to keep the per-model table (ROADMAP) stands; this only brings it up to the help center.
- `probes/check-ctx-limit.js` gets a sixth conversation, F (`claude-fable-5-2`), and check L11: 1M from the model, the
  meta "/ 1M tokens (est.)" and the label "Fable 5.2 · 1M window"; the read's stability test now includes the label.
  Its PASS-line baseline (`agent_docs/testing.md`) moves 11 → 12.

### Verification
- [probe, Chromium, this Mac] L11 fails on v12.21 (`limit=200000`, label `claude-fable-5-2 · 200K window`) and passes
  on v12.22 (`limit=1000000`, label `Fable 5.2 · 1M window`).
- [live, the owner's Chrome profile, Chrome + Tampermonkey, a visible tab, 2026-12-02] One of the owner's Fable 5.2
  chats, A/B in the same tab: v12.19 (the installed build) read `limit=200000`, "100%", "~290.4K / 200K tokens
  (est.)", label `claude-fable-5-2 · 200K window`; this branch's build (installed through Tampermonkey, the page
  reporting 12.22) read `limit=1000000`, "29%", "~290.4K / 1M tokens (est.)", label `Fable 5.2 · 1M window`.
  Safari + Userscripts and Firefox + Tampermonkey: owner acceptance (DEC-031).
- [local, this Mac, Playwright, headless] `check-ctx-limit` passes all 12 checks in Chromium, Firefox and WebKit;
  `npm test` 562 of 562 and `npm run test:probes` (every probe, 527 PASS lines, none FAIL or INVALID) in Chromium.
- [review] The owner's review pipeline: Tier 1 Fable, Tier 2 Opus, Tier 3 Codex (`gpt-6.2-astra`, xhigh) and its
  post-fix round: no CRITICAL; one WARN (the probe's PASS-line baseline) and the NOTEs fixed
  (`reviews/review-2026-12-02-aa59292.md`).

---

## [12.21 — Grok: Questions Listed Again on the New Chat Markup] — 2026-12-01

**PR:** #111 (merged as `597385d`; head `6b0c6d9`, written by the lab's code fix loop and reviewed before the merge) |
**Change:** Grok's `getUserMessages` and `getAIMessages` read the new markup first, with a `textExtractor` and a
`textExclude` for it; `@version` and `ACN_VERSION` 12.21.

### Problem
- On grok.com, Navigate listed no questions on a 3-question chat, in all 6 browsers of the live test pipeline's session
  of 2026-12-01. Navi's own scan on the live page counted 0 questions and 0 answers.

### Root cause
- Layer 1 (DOM). Grok replaced its chat markup: `div.message-bubble` no longer exists. Each question is now a
  `[data-testid="user-message"]` article with its text in a `[data-bubble-text]` span beside an icon toolbar, and each
  answer a `[data-testid="assistant-message"]` article. Every selector Navi had for Grok matched nothing (measured in
  the pipeline's structure capture of the page, Chrome on macOS, 2026-11-30).

### Approach
- Questions: each `[data-testid="user-message"]` article, the bubble, so the flag, the jump and its flash land on the
  bubble as before; its text is read from its `[data-bubble-text]` span (`textExtractor`), so the toolbar never reaches
  it. Answers: each `[data-testid="assistant-message"]` article itself, the same node while it streams, so a flag is
  never left behind on a node Navi stopped visiting. `textExclude: '[data-no-copy], [role="toolbar"]'` keeps the
  hidden "You" / "Grok" label (its class is generated, so the sr-only test cannot see it) and the icon toolbars out
  wherever a whole article is read: answers, the export, a question with no text span. The Feb 2026
  `div.message-bubble` path stays as the fallback, unchanged.
- The Grok mock page now has the new markup, with the hidden labels and glyph toolbars. Its test entry checks the first
  question's exact text (10b) and, in a new opt-in check (10c, `exportClean`), every question and answer of the
  DOM-scan export exactly, with no toolbar glyph anywhere.

### Verification
- [mock] The Grok mock lists its 3 questions in Chromium, Firefox and WebKit, with clean text.
- [CI on copies, the lab's code fix loop on GitHub's machines, 2026-12-01] On the stored copy of Grok's second page
  layout, Navigate failed with v12.20 and passed with the fix. That copy was built after the lab's copy builder fix
  (lab PR #72): a copy captured while v12.20 found no question had held no question markers, so no build could pass on
  it.
- [live, the lab's fix check, 2026-12-01 10:14-11:02Z] Navigate failed with v12.20 and passed with v12.21 in the 6
  failing browsers (Mac Chrome and Firefox, Windows Edge and Firefox, Linux Chromium and Firefox), each load proven by
  its build's hash; the full run on v12.21 judged 40 of 40 cells with no new failure.
- [live, the first regular session after the merge, 2026-12-01 15:50Z] Grok's Navigate green in all 8 browsers; 39 of
  40 cells accepted (Windows Firefox / Perplexity: its sign-in state unclear); no new failure. Grok's Jump failed in 6
  of 8 (uncalibrated, not judged; ROADMAP item 22).
- [CI] `ci-ok` and all 20 checks green on `6b0c6d9`.
- [review] The loop's review tiers (Tier 1 Fable, Tiers 2 and 3 Opus) and two clean GitHub Codex answers on
  `6b0c6d9`. Owner acceptance: owed, in the consolidated pass (DEC-062; DEC-031).
- Not covered by any fixture since this change: the Feb 2026 `div.message-bubble` fallback (the mock has the new markup
  only).
- Not changed here, recorded at the selector: Grok's image selector needs a class containing `object-cover`, and no
  class in the Dec 2026 captures does (they are generated), so the image gallery likely finds no Grok images. Re-pointing
  it needs the gallery's "message or its parent" test reworked first: the answers are now articles directly under the
  transcript, whose parent contains every message.
- Found by the new check, not changed here: the DOM-scan export writes Navi's own bookmark flag glyph (U+2691) into
  every exported message, on every platform that exports from the DOM, because `extractMarkdownContent` does not skip
  `[data-acn-bookmark]` (the text readers do, `_isExcludedFromText`). Check 10c removes the glyph before comparing.

---

## [12.20 — Perplexity: Bookmarks and the Index on `/session/` Chats] — 2026-11-28

**PR:** #108 (merged as `f03cb12`; head `20ac9d3`, written by the lab's code fix loop and reviewed before the merge) |
**Change:** `ixPplxPathId` accepts `/session/<id>` as well as `/search/<id>`; `@version` and `ACN_VERSION` 12.20.

### Problem
- On a Perplexity chat at `perplexity.ai/session/<id>`, Navi's bookmark flag never got a message key, so no bookmark could
  be made. Found live in all 8 browsers in Experiment 1 (2026-11-18/19) and again in the live test pipeline's first
  automatic run (2026-11-28).

### Root cause
- v12.19's Perplexity index adapter (DEC-046) took the chat id only from `/search/<id>` (`ixPplxPathId`). On
  `/session/<id>` it never started, Navi fell back to its DOM scan, and the DOM gives no stable message key for a
  bookmark. Every mock, test and probe used `/search/`, so the CI could not see it.

### Approach
- One regex, `/^\/(?:search|session)\/([^\/?#]+)\/?$/`. `/search/X` and `/session/X` now share one index id and one
  bookmark key, the canonical `https://www.perplexity.ai/search/<id>` (a store key, never an address Navi opens). Sets
  filed under an older `/session/` key are merged into it by `_bmMergeSplitKeys`, in one `acnUpdateValue` write.

### Verification
- [live, the lab's fix check, 2026-11-29 02:57Z] The bookmark check failed with v12.19 and passed with v12.20 in all 8
  browsers (Safari + Userscripts; Chrome, Firefox, Edge and Chromium + Tampermonkey), each load proven by its build's hash.
- [live, the first regular session after the merge, 2026-11-29] 40 of 40 cells judged; the Perplexity bookmark check
  green in all 8 browsers; no new failure.
- [CI] `npm test` 560/560 on three engines and the 18 probes on `20ac9d3`; `ci-ok` green on the head.
- [review] The owner's review pipeline on `20ac9d3` (Tier 1 Fable, Tier 2 Opus, Tier 3 Codex at xhigh: one WARN, the test
  gap below, no defect) and two clean GitHub Codex answers.

### Known, not fixed here
- No test, mock or probe opens a `/session/` path, so a revert of the fix would stay green (the lab's backlog).
- A thread saved at `/search/<slug>` and now served at `/session/<another id>` keeps its earlier bookmarks under the old
  key: what Navi does with them is the owner's decision (the lab's backlog).

---

## [The Live Test System, Phase A: the Owner's Spec, Stage 0, the Redesign, and Experiment 1 — 40 of 40 Live Page Loads Accepted (no userscript change)] — 2026-11-12 to 2026-11-19

**Branch:** `ci/live-verification-layer` (public docs only: `6911977` … `c1b1062`, plus this docs pass; merged into `main`
through PR #96, docs only, on the owner's request of 2026-11-19) |
**Private repo:** `ai-conversation-navigator-private-lab`, branch `phase-a/stage-0` (`ffa7bad` … `2eb2d8a`; all
tooling) | **The userscript is unchanged** (v12.19, `b0fee35`). Design, every decision and every measurement: DEC-065
(its "Where this stands" block first). Problems and their debugging: TROUBLESHOOTING's "live test system" entries.

### Problem
- The CI runs the userscript against hand-made mock pages in Playwright. It proves nothing about the live sites in
  real browsers under the real managers (the owner: it "approves builds that fail in real browsers"), and the mocks
  drift silently: a green suite said nothing about Layers 1, 3 or 4 on the live pages.
- The 2026-11-12 handoff expected a "built-in self-test" inside the script; the owner rejected it (test-only changes
  must never push updates to users; an admin mode inside a public script "isn't really admin").

### Approach, in four steps (the owner's decisions credited in DEC-065)
1. **The owner's spec (2026-11-16, `docs/specs/live-test-system-spec.md`):** three pieces (the public navigator; a
   checker of outcomes; an admin build generated from the public source), a private lab repo, the whole matrix (5 sites
   × macOS Safari/Chrome/Firefox, Windows Chrome/Edge/Firefox, Linux Chromium/Firefox = 40 runs), Phase A on the Mac
   alone with UTM VMs for Windows and Linux, a 04:00 schedule, canaries and a live-send check.
2. **Stage 0 and Phase 1 (2026-11-16/17):** the VMs made unattended (automatic sign-in proven from a cold start,
   in-guest shutdown, key-only SSH, clipboard sharing off, Central time); the macOS test user Navi Test with a job
   runner and a security boundary; Safari/Chrome/Firefox automation paths measured; the read-only check inventory
   (159 checks) and canary list (116 questions). **claude.ai showed Cloudflare's challenge on every measured
   automated Chrome path and on Firefox under WebDriver** (Firefox's attached path was never measured: its one try
   failed to connect), and a terms review found all five sites restrict automated access (DEC-065's table).
3. **The owner's redesign (2026-11-17, `docs/specs/live-test-system-redesign.md`): attended live checks, no robots.**
   The owner starts every session and is present; the runner opens each test chat in a normal browser the way a
   bookmark would; a checker userscript, installed once per browser, checks outcomes on the page and reports to a
   receiver on the Mac; no WebDriver, no remote debugging, nothing hidden from the sites; read-only (the owner makes the
   test chats by hand); stop rules per site. Next step: one experiment.
4. **Experiment 1 (2026-11-17 to 11-19):** one page load per site per browser, in three stages on the owner's "go":
   A (the Mac), B (the Windows VM), C (the Linux VM). Stage A moved from Navi Test to a new macOS VM, **Navi Mac**,
   after Safari proved unable to render in a background fast-user-switching session.

### What was built (private repo unless noted)
- **`exp1/receiver.js`** (Node 24.22.2 at `/Users/Shared/navi-lab/node`): HTTP on port 8790 at `127.0.0.1` and
  `192.168.64.1` (UTM's host address; it re-tries `EADDRNOTAVAIL` every 10 s until the VM network exists). Endpoints:
  `GET /exp1/config?host=&path=` (the checker asks whether it is armed; **one-shot claim**: exactly one config request
  per arm gets `armed`, so a reload, a second tab or a second installed copy stays silent), `POST /exp1/report` (fixed
  format, validated, stored as data under `local/exp1/results/<runId>/`, never executed), `/exp1/arm|disarm|status`
  (the runner's control, guarded by `local/exp1/control.key`), `GET /exp1/precheck` (the local pre-check page),
  `GET /exp1/render` + `POST /exp1/render-result` (the render test page: frames per second, visibility before/after,
  and since `9a76dd5` viewport, pixel ratio and screen size). It accepts only the five sites' chat paths (Perplexity
  `/search/` and `/session/`) and `example.com/`, and logs any checker request it did not ask for (the time, the
  requesting address, and the host when it is a known site; `00e09be`). Started with `nohup`; stop with `pkill -f exp1/receiver.js`.
- **`exp1/navi-checker.user.js` 0.3.2** (`@grant GM_xmlhttpRequest` / `GM.xmlHttpRequest`, `@connect 127.0.0.1` and
  `192.168.64.1`, `@run-at document-idle`, `@noframes`; `@match` the five sites, the pre-check page with and without
  the port, and `https://example.com/*`). Checks: **load** (`[data-acn-version]`, platform; cap 60 s), **navigate**
  (opens Navigate only through `[data-acn-dot="nav"]`, reads `data-acn-count` and the items against the expected
  count and first/last question; cap 50 s, 1 s of stability), **jump** (one click on the first item; observers on
  `data-acn-jump-resolved`, the landing flash and Navi's toasts; pass = the landed element holds the first marker with
  its top edge in view; cap 20 s; a hidden tab gives `skip`), **bookmark** (snapshot of Navi's bookmark cards, one flag
  click on Q1 only when its key is not `nokey:` and the flag is unlit, read back, delete exactly that card, compare the
  snapshot; never "clear all"). Signals as booleans: signed in (a visible "Log in"/"Sign in" control), challenge
  (title, captcha iframes, Cloudflare elements), warning banners. The page **structure** is captured with every text
  node replaced by filler and ids and attribute values removed (2 MB cap). Whole-run deadline 300 s. Clicks only on
  Navi's own UI; no typing, navigation or reload; its only network traffic is to the receiver. Versions: **0.2.0**
  (`8b99ceb`: the adversarial review's 2 blockers fixed — a bookmark could be left behind if a run failed, and
  message ids could leak into the structure capture — and its 6 should-fix items; then 17 mock runs per engine in
  Chromium, Firefox and WebKit, all passing; an earlier 36-run, 12-case table predates those fixes), **0.3.0** (`83b007b`: the pre-check mode, the manager's name and version and every receiver address
  tried in each report), **0.3.1** (`e5d4e70`: port-free pre-check `@match` lines, because Userscripts ignores a
  port), **0.3.2** (`f2928b0`: the example.com probe, the owner's addition).
- **`exp1/run-stage.js`:** stages `A` (Navi Test; frozen), `A-navimac`, `B` (Navi Windows: chrome, edge, firefox) and
  `C` (Navi Linux: chromium, firefox); options `--dry-run`, `--precheck-only`, `--keep-vm`, `--cells a,b`,
  `--browsers a,b`, `--mechanics`, `--precheck-host`. A stage: start the VM (unless running) and wait for the
  signed-in desktop → per browser, **the required pre-check** (the local page, then `https://example.com/`; each must
  report through the real manager within 90 s, visible, >= 20 fps, or none of that browser's sites is visited) → per
  site: quit the browser, arm the receiver, open the chat normally, wait up to **420 s** for the report, close the
  browser **normally**, sample the Mac's memory and swap and the VM process's footprint, apply the stop rules → the
  results table, one Discord message (webhook from the Keychain), VM shutdown from inside and its window closed.
  Closing per OS: Navi Mac the quit Apple Event; Windows `stage-open.ps1`/`stage-close.ps1` through the
  `NaviOpen`/`NaviClose` tasks in navi's session (`taskkill` without `/f`); Linux `stage-open.sh`/`stage-close.sh`
  (SIGTERM to the main process, 20 s, else `NOT-QUIT`, which stops that browser's cells). Chrome in Navi Test got
  `--disable-backgrounding-occluded-windows --disable-renderer-backgrounding --disable-background-timer-throttling`.
- **VM and machine tooling:** `machine/mac/vm-lib.sh` (`vm_start_and_wait`: SSH plus a guest boot time later than the
  start; `vm_wait_desktop`; `vm_shutdown_and_close`; loud failures, no retries, never polling `utmctl`),
  `navijob.sh`/`jobrunner.sh` (jobs into Navi Test's session; outputs read as data), `navi-session-check.sh` ("Mac:
  Navi Test not signed in, Mac cells skipped"), `exp1/windows-vm/*` (policies installing Tampermonkey, the open/close
  tasks, `no-autostart.ps1`), `exp1/linux-vm/*` (`root-policies.sh`, open/close, `verify.sh`: installs, Allow User
  Scripts, sign-in cookie counts and store prefixes, idle settings), `exp1/mac-vm/*` (browser installs, the
  password-free shutdown rule), `stage0/**` (Stage 0's probes, kept as history; `stage0/mac/27-safari-hidden-repro.sh`
  reproduces Safari's hidden result in Navi Test).
- **Per-VM settings** (DEC-065, "Standing harness rules"): idle lock/blank/sleep off everywhere; Firefox
  `toolkit.startup.max_resumed_crashes` -1 in all three VMs; Windows Firefox autostart removed; Navi Mac's reopen list
  removed; Chromium `--password-store=basic` in Linux, also in its menu entry.
- **Public docs:** the two specs, DEC-065, ROADMAP items 5 and 15-20, TROUBLESHOOTING entries, DOM-REFERENCE's live
  structure subsections.

### Results
- **[live, Experiment 1, 2026-11-18/19; free test accounts; Navi v12.19; checker 0.3.2; the VMs' browsers]** 40 of 40
  page loads accepted, all signed in, **no stop rule anywhere** (no challenge, warning or notice; Claude unchallenged in
  all 8 browsers, 12 Claude loads); every pre-check and example.com probe before a counted cell passed (in run
  `exp1-C-2026-11-19T0147` Linux Firefox's probe was blocked by Firefox's Troubleshoot prompt, so its five cells were
  not visited there; they ran in `exp1-C-2026-11-19T0205` after the fix). Load 40/40,
  Navigate 40/40; jump: Gemini 8/8, Perplexity 8/8, Claude 7/8 (Safari skipped: window covered), Grok 5/8 (Google Chrome on
  macOS and Windows and Edge landed 144 px above the view), ChatGPT 2/8 (Navi refused in 5, 9 px above in 1); bookmark: Perplexity 0/8 (no key
  on `/session/`), the rest 8/8. **22 cells with every check passing.** The jump findings are the owner's
  "uncalibrated, not confirmed"; Perplexity's is a probable bug, reserved (ROADMAP items 16-17).
- **Durations** (the runner's start to the VM's shutdown, pre-checks included; the VM was already running at
  each counted run's start, so no boot time is in them): Navi Mac 9 min 54 s, Windows 11 min 29 s, Linux 3 min
  58 s + 2 min 18 s; **27 min 39 s** in total; cells 14-48 s each. Not counted: Stage A in Navi Test (stopped by the
  owner after 6 cells) and Stage C's first run (stopped after a display change).
- **Structure drift:** the 40 captures agree with each other across OSes and browsers (only Windows Chrome and Edge
  get Gemini's narrow layout); Navi's main selectors match live on all five sites; the `npm test` mocks are stale on
  all five (ROADMAP item 18).
- **Harness faults found and fixed along the way** (TROUBLESHOOTING): the runner's 180 s cap; launchers that sent the
  owner's installs to the wrong profiles; Userscripts' port blindness and index reload; a killed Safari reloading its
  tab; the Navi Mac VM's idle lock; the memory sampler matching the agent's shell; Firefox's Troubleshoot prompt;
  browsers starting at sign-in; Discord wording.
- **Memory:** the 16 GB Mac compresses an idle 6 GB VM out of RAM (1 GB touch 1.82 s cold vs 0.07 s warm), which the
  owner felt as lag by hand; the stages were not slowed (cold pre-check 12-17 s, 58-61 fps).

### Follow-ups
- The owner's plan for the rest of the pipeline (Windows, Linux, the full session, the fix loop, the CI against
  copies), then the calibration, then a first full run (ROADMAP item 5).
- Proposed, not built: a boot-time "no browser running" check; the VM's viewport in the pre-check; the checker's
  update URL on the receiver and a version gate in the pre-check; a Windows Update policy in Navi Windows (none
  is set, so an update restart during a session is possible).
- Open with the owner: Codex review on the private repo; the Tampermonkey update settings in the seven VM
  Tampermonkeys (advised: every 6 hours, Externals "always"); a re-check of Navi Mac's reopen list after its next stage.
- HANDOFF.md is still the 2026-11-12 handoff; a new one is owed (DEC-065, "Where this stands").

## [The CI Rebuild — 20 Parallel Jobs Behind One Required Check, `ci-ok`; J15 and U10 Fixed (no userscript release)] — 2026-11-11

**Branch:** `ci/rebuild-parallel-probes` | **PR:** #95 | **Merged** 2026-11-12 17:12:20Z as `d3f3d16` (head `116d10b`)
on the owner's explicit OK, after the owner added `ci-ok` to the ruleset. **The userscript is unchanged** (no version,
no acceptance steps, no DEC-031 waiver). Design and every decision: DEC-064. Review: `reviews/review-2026-11-11-ci-rebuild.md`.

### Problem [CI, run 42437401493 on `b0fee35`]
- Every ubuntu job ran the suite, then 17 probe steps one after another: 46m10s–46m50s each, the whole run 46m53s,
  under a 60-minute stopgap cap. macOS and Windows ran the suite alone, in 6–9 minutes.
- `check-gemini-index` alone took ~13 minutes per engine, longer than the ~10-minute target the owner set.
- Playwright was installed unpinned at run time (one release raced its own core package on 2026-11-05), and the
  ubuntu apt mirror stalled for 10–25 minutes several times.
- Two probe checks were flaky: `check-ix-jumps` J15 and `check-usage-state` U10.

### Approach (the owner's decisions of 2026-11-11; the build's details are the agent's, DEC-064)
- **20 jobs:**
  - `changes`, the docs-only fast path;
  - the 9 suite jobs, names unchanged;
  - 9 probe jobs `probes <group> (<engine>)`, each running two lanes side by side (layout B, for GitHub Free's 20
    concurrent jobs);
  - `ci-ok`, the one required check.
- **`ci-ok`** fails unless every job succeeded, or was skipped as docs-only. It checks both the matrices' aggregate
  results and each of the 19 jobs by name through the jobs API (`filter=all`, newest attempt each), because a matrix
  leg cancelled before it got a runner has been reported to leave the aggregate at "success".
- **Playwright 1.65.0 pinned** (`package.json`, the lockfile, `npm ci` everywhere). Every ubuntu job runs in
  `mcr.microsoft.com/playwright:v1.65.0-noble`, which replaces the bounded apt install. This Mac moved to the same
  builds.
- **Caps** 30 (suite) and 20 (probes); a concurrency group cancels a PR's superseded run; checkout and setup-node v7;
  `permissions: contents: read` (`ci-ok`: `actions: read`).
- **The docs-only fast path:** only a `pull_request` whose base...head files are all `*.md` or under `docs/` skips the
  suite and the probes. Renames count as a delete plus an add, and the detector runs from the base branch.
- **`check-gemini-index --part 1|2`:** halves split by CI time (375.5 s / 388.4 s), with a PARTS table guard.
- **J15:** the mock's pin has no clock in it (`jumpModel.pinEvery`); a scroll in the wheel's own millisecond had gone
  unpinned.
- **U10:** the scenario now waits for the other conversation's index to land before routing back. It had routed back
  first, so request #2 was never sent. The agent judged this the probe's precondition race, not the userscript's.

### Results
- **[CI] Speed:** dispatch runs 42946394211 and 42948220969 took 9.23 and 9.98 minutes, against 46m53s before. Every
  probe × engine's PASS count was unchanged (`check-gemini-index` 83 = 81 + R1 + E in both halves), and the suite
  560/560 in all 9 jobs. The PR's run 43069811015 took 11.77 minutes, 5m03s of it a Mac runner wait.
- **[CI] The gate:** a cancelled run and a forced failure each turned `ci-ok` red.
- **[mock] J15:** chromium failed 3/30 before, 0/90 after.
- **[mock] U10:** firefox failed 2/30 before, 0/90 after.
- **Each fix stays a gate:** J15 fails on v12.14 and `71eda09`; U10 fails on `5eee8ac` and on a mutant.
- **Review:**
  - Tier 3 (Codex), 4 of 5 rounds: 3 CRITICAL and 3 WARN raised, 4 fixed, 1 out of reach (a PR can edit its own
    workflow), 1 by design (`always()`). Tiers 1–2 (in session) found and fixed 2 more.
  - GitHub Codex: 0 findings on opening and on the confirming review.

### After the merge [CI, `main`'s first run 43266934908 on `d3f3d16`]
- **Attempt 1:** GitHub never assigned a runner to `firefox` and `webkit on macos-latest` (15 minutes queued, 0 steps,
  "not acquired by Runner"). `ci-ok` failed on both of its checks; the aggregate read `abandoned`, an undocumented
  value.
- **Attempt 2** (`gh run rerun --failed`): 20/20, `ci-ok` green.
- The owner then removed the nine old checks, so `ci-ok` is `main-protection`'s only required check (the ruleset
  renamed from `mian-protection` by the owner the same day).
- In the last 60 runs, 2 lost a macOS job this way. An automatic re-run for runner-capacity failures only is logged in
  ROADMAP, not built.

### Not changed, logged
- **No mock refresh** (the owner: the live verification layer, the next spec, will catch site drift).
  `docs/mock-refresh-scope.md` ranks the 18 mocks.
- **`claude.html`'s suite entry** models Claude's pre-July markup and passes only through fallback selectors; to be
  retired or replaced in a later PR.

---

## [12.19 — Gemini Lists the Whole Chat on Open; Jumps Page Its Older History In; "Load Full History" Where That Cannot Run] — 2026-11-07

**Branch:** `feat/v12.19-gemini-full-history` | **Userscript head:** `597ebfe`: `b13e36e` (the version bump), then
review round 1's code fixes (`0d8a00b`, `b9d413d`, `f0cce04`, `57cba35`) and the GitHub Codex babysit's (`c98b2d5`,
`597ebfe`); after it, comment text only (`221c02c`) | **PR:** #94 | **Merged** 2026-11-08 02:10:39Z as `b0fee35`
(head `221c02c`, all nine checks green) on the owner's explicit OK, **before** their acceptance on Safari +
Userscripts, Chrome + Tampermonkey and Firefox + Tampermonkey (a waiver by design: the acceptance is the consolidated
pass at about v12.20, DEC-062; `docs/acceptance-checklist.md`, steps 33–37; DEC-031). `main`'s first run after the
merge (run 42437401493) was 9/9 green.

DEC-058's addendum PR (Gemini before Grok), from the owner's spec (`docs/specs/v12.19-spec.md`, `de77b26`, 2026-11-05)
with its four decisions of 2026-11-05 (1: option C, the index as the main path and "Load full history" as the
fallback; 2: POSTing exactly `hNvQHb`, a read, is allowed, README's "all GET" line says so, and the `at` token may be
read from the page's inline script text for this purpose only; 3: `@connect gemini.google.com` only if
`GM_xmlhttpRequest` is the transport that works on some manager; 4: Phase 1's 30 live reads are fine, and up to about
50 more are allowed for the rest of the PR), and the agent's amendments of 2026-11-06/07 (M1, M2, K5, K8), decided
by the agent during the build (under the owner's 2026-11-06 instruction to decide and move on without asking) and
approved by the owner on 2026-11-07; the owner wrote none of them. One decision record, DEC-063, which supersedes
DEC-057's "no adapter". Platforms touched: Gemini only; Claude's, ChatGPT's and Perplexity's requests and jumps are
unchanged.

### Problem [measured live, Chrome + Tampermonkey 12.16, the owner's profile, visible tab, 2026-10-31 (DEC-057)]
- Gemini loads a chat's newest 10 turns, then 10 more each time the view reaches the top, and keeps them all. On
  `96b519c1` (32 questions) Navigate listed 10 on open, with "↑ Older messages are not loaded yet", and 2–3 trips to
  the top (10 → 20 → 30 → 32) were needed before Navigate, Search, Export, Summary and the size estimate covered the
  chat. The owner asked for the whole list at once (DEC-058's addendum, 2026-11-05).

### Root cause [code; measured]
- **Gemini was read from the DOM only** (DEC-057: "no index", because Gemini keeps its turns), and the DOM holds what
  Gemini has loaded so far.
- **Gemini's own history request returns the whole chat** [Phase 1: Chrome page realm, the owner's profile, visible
  tab, 2026-11-05, 30 read-only calls]: `hNvQHb` through `batchexecute` gave all 32 turns of `96b519c1` in one call at
  page size 100 (6.2 s, 13.5M characters, cursor null). The turn ids equalled the DOM's container ids (32/32, in
  order), and the questions equalled the page's text after whitespace normalization (32/32). It needs one page token
  (`at`, from the page's inline script text) and the session cookies (DOM-REFERENCE, Gemini, "The history read").
- **The transport could not send it** [code, v12.18]: both transports were GET + JSON only (`ciGmxhrGet` hard-coded
  `GET`; `ciReadResponse` JSON-parsed every 200, so batchexecute's `)]}'` framing would read as "malformed JSON").
- **An adapter alone would have rerouted v12.18's Gemini code** [code]: bookmarks dispatched on whether an adapter
  existed (a failed index would read "Q#?"), `gmHistObserve` stopped under the adapter path, the gallery would empty,
  and `orbConvSizes` named only ChatGPT and Perplexity.

### Fix (DEC-063)
**Phase 0, the transport per manager** — `8679c18` (G0, `probes/gemini-transport-check.user.js`; page size 1, chat
`96b519c1`, visible tab, 2026-11-05):
- Chrome + Tampermonkey 5.5.1 (the agent): `fetch` 200 + payload 532 ms; `GM_xmlhttpRequest` 200 + payload 900 ms;
  `GM.xmlHttpRequest` 200 + payload 687 ms.
- Firefox + Tampermonkey 5.5.0 (the owner): `fetch` 200 + payload 538 ms; `GM_xmlhttpRequest` 200 + payload 968 ms;
  `GM.xmlHttpRequest` 200 + payload 585 ms.
- Safari + Userscripts 4.8.6 (the owner): `fetch` 200 + payload 616 ms; `GM_xmlhttpRequest` HTTP 403, no `wrb.fr`,
  208 ms; `GM.xmlHttpRequest` HTTP 403, no `wrb.fr`, 107 ms.
- The rule (the first transport in G0's order that returned a payload) gives `fetch` everywhere. So there is **no
  `@connect gemini.google.com`**: the owner's decision 3 allows it only where `GM_xmlhttpRequest` is the transport
  that works. The owner's runs were reported on 2026-11-06, with the owner's conclusion: "Use fetch everywhere, and do
  NOT add @connect gemini.google.com (decision 3)". `3851902` records the install lesson from G0 (match the confirm
  window case-sensitively, report the title before the press).

**The transport** — `c36ec4d` (T1–T4):
- `ciReadResponse(status, text, raw)` hands a raw 200 over as text.
- `ciFetchGet` sends `method` and `body` for a POST.
- `ciGmxhrGet` refuses a POST as `threw` before arming its watchdog.
- `ciLadderGet` and every existing request are unchanged (no caller passes `method` or `raw`).

**Gating ahead of the adapter** — `dd808c5` (no-ops until the adapter existed):
- `gmIxReady`, `gmIxState`, `gmListPartial` and `gmListNote`.
- `_bmIxAdapter` at the five bookmark dispatch sites: the `_bmIx*` path only while Gemini's index is READY, v12.18's
  `_bmGm*` path otherwise.
- `gmHistObserve` keeps running on the adapter path, and Gemini's degraded banner reads "loaded messages only".
- `orbConvSizes` reads the index; the meter line, Navigate, Search and Summary hide the note while ready.
- The gallery stays on its DOM path, and the export skips the generic DEGRADED block on Gemini.

**The adapter** — `3b68873`, `0662d27`:
- On `/app/<16 hex>`: `hNvQHb` POSTed through `fetch`, page size 100, following the cursor to null. A 10-page cap
  degrades and never truncates.
- The parse: `)]}'`, line frames (length lines ignored), the `wrb.fr` payload, reversed into conversation order. Id
  `turn[0][1]`, question `turn[2][0][0]`, answer `turn[3][0][0][1][0]` (measured by shape only). Each turn's slot is
  nulled once its strings are copied.
- Classes:
  - a 400 gets one token re-read and one retry, then is permanent;
  - null payloads: `[7]` and `[3]` permanent, `[5]` transient, others permanent;
  - shape and threw are permanent;
  - a sent read that times out is permanent and a strike (`0662d27`: at `3b68873` a 47 s server got a re-read every
    ~45 s);
  - per chat visit: 5 strikes, and 100 requests since the visit's last load that succeeded (a backstop; review round 1,
    A2).
- One `[ACN] index: platform=gemini transport=fetch endpoint=hNvQHb page=N size=S[ retry=…] status=C` line per
  request, and one `measure` line per load whose payload built an index (net time, the parse's split, heap where the
  browser reports it); a load that fails before that prints none.
- `bookmarkUrl` is v12.17's store key, so no bookmark moves.

**The self-check** — `172cc57`, on every scan of a ready index:
- Every 16-hex turn on the page must be in the index, in order, with none missing between two shown ones, and its
  question (`p.query-text-line`, whitespace removed) must equal the read's.
- A mismatch drops the index at once: the banner reads "self-check: …" over v12.18's list and its note.
- `data-acn-index-check` (`ok` | `pending` | `mismatch`) on `#acn-zone`.

**The refresh** — `60516b1`, then `cf91e23`:
- A ready index's refresh reads the newest page (size 10) and merges it by id.
- A page that does not meet the snapshot (a merge miss) costs a strike and a full read. **K5:** the spec allowed a
  full refetch only on a conversation change or a self-check mismatch; a deviation decided by the agent during the
  build (2026-11-06), approved by the owner on 2026-11-07.
- `cf91e23` folds the stage-2 findings:
  - the growth rule is skipped for the latest answer while it streams, so a sent message costs its id's refresh plus
    one when its answer settles, and one per `IX_SETTLE_MS` pause mid-stream (**K8, corrected** from "up to three";
    since review round 1 also one more when a refresh caught the answer mid-write, A5, and a full read with a strike
    when a refresh left the sent turn out past the 30 s grace, A4; at most one per ~16 s; failures are bounded by
    the 5 strikes and the calls backstop, refreshes that succeed only by that rate);
  - an empty newest page is a miss, never an empty list;
  - `ciFetchGet`'s cap refusal stays transient;
  - the timeout comment's link estimate comes from Phase 1's transfer: a 100-turn read crosses 45 s below about
    0.25 MB/s (an estimate, unmeasured);
  - `mismatch` is re-marked on the DOM path;
  - ixInvalidate resets the self-check's grace.
- `fd42664` adds ten gates for the stage-2 findings (merge miss, superseded refresh, streaming cost, the page cap, the
  self-check's other rules).

**Jumps to a question not loaded yet** — `3412bff`, `2a75498`; the babysit's `c98b2d5`, `597ebfe`:
- ixJump hands an adapter with `pageUntil` to `gmIxJump` as its first statement (**M1**). ChatGPT and Perplexity never
  take that branch.
- `gmPageUntil` takes the view to the top and waits for a page, until the target's turn id mounts. A page is counted
  by turns arriving above the old first turn, never by `scrollHeight`. The cap is `ceil(turns / 10) + 2` pages.
- Meanwhile "Loading earlier messages…" shows (`#acn-paging-status`, en and ko). Then the jump lands with
  `gmLandFarEl` when far and v12.18's glide when near (since review round 1, A6: a near target a page brought in lands
  checked, through `gmLandInEl`; only a target mounted already glides).
- `2a75498`: a pager that ends in a hidden tab lands only once the tab is visible.
- `c98b2d5` (GitHub Codex, comment 4503051633): the pager's wait counts only the time from one visible poll to the
  next. Its clock used to restart on each hidden poll, so the first visible poll after a background tab's throttled
  or suspended timers counted the whole hidden gap as waiting: a jump's pager ended `no-page`, and "Load full history"
  ended `timeout` and restored the view (F12).
- `c98b2d5` (comment 4503114443): an answer whose turn has no question (an image-only prompt, so no Navigate row)
  pages in by its own turn id. `_bmIxJump` hands ixJump, and so `gmIxJump`, a turn-only target (`_bmIxTurnTarget`,
  `gmTurnOnly`, found by `gmTurnById`), then lands the answer and marks no question resolved. Search, Summary and
  answer bookmarks used to toast "not currently rendered" and page nothing (I12m). ChatGPT and Perplexity keep their
  path.
- `597ebfe`: `gmIxJump`'s "the start is loaded" test reads the chat's first turn (`_ix.answers[0].at`, else
  `_ix.entries[0].id`), not the first question's turn: with an image-only turn 1 now reachable, paging could take turn
  2 for the start and end "not found". Gemini only; no gate of its own.
- **M2:** a mounted Gemini target keeps v12.18's path.

**"Load full history"** — `a9e6b81`:
- Navigate's button where older history is not loaded and the index state is `none` or `degraded`.
- A click pages to the start with the same pager ("Loading… N of ?"), then puts the view back on the turn the user
  was on, by its id.
- A user scroll, a jump or another chat ends it with no restore; a second click ends it and restores.
- Page wait 9 s, of visible time only since `c98b2d5`; 50 pages a click.
- `data-acn-role="history-load"` and the zone's `data-acn-history-load-end` / `-anchor` / `-restore`; i18n in en and
  ko.

**Gates first** — `7f2cce1`, `a3ae035`:
- The mock's opt-in `rpc` server answers `hNvQHb` in Phase 1's framing, with synthetic content and live-measured
  numbers (a 145-character cursor, the null-payload code at `wrb.fr[5]`, a 42-character token in an inline script
  plus a decoy global).
- `probes/check-gemini-index.js` holds every index-on gate.
- `check-gemini-history.js` and `check-feature-gaps.js` gain `--gm-endpoint refuse|abort|none` and gate the fallback.

Docs: `546ab49` (CHANGELOG, DEC-063 and DEC-057's pointer, README's POST line and request list, ROADMAP,
DOM-REFERENCE, agent_docs, the acceptance steps, probes/README, TESTING). Version 12.19 is `b13e36e`.

### Review round 1 (2026-11-07, on `546ab49`)
Tier 3 round 1 (Codex) found 6 WARNs, and an adversarial review 13 more; the fix plan's items are named below, each
with its gate. Measured in the Playwright page realm (headless chromium, 1280x720, this Mac, the userscript inlined,
no real manager) unless named; each new `[new]` gate failed on v12.18 (`--proof`), and the mutant runs (a build
without the fix, failing its gate) are in each commit's message. One fix part has no gate of its own: the pager's
hidden-tab start test (A7); F9 passes without it and gates the tracker's part.
- **Tier 3 round 1's six:**
  - a far landing that does not land after the pager ends the jump through `outerDone`, with one toast (`0d8a00b`;
    I12j [guard]);
  - `--proof` with no `[new]` check run is INVALID, and so is a selected check that never reports (`e7aa36f`);
  - turns with two response candidates (the mock's `rpc.drafts`, unmeasured live): Search and Export read the one
    `R[3]` names (`2ee3a2c`; I4c);
  - I2b and I9b assert the "Load full history" fallback where the fetch throws or the page has no token (`c951c18`);
  - I23 gates the 403's 60 s backoff on a page held open 75 s (`100cd0c`; H0's comment, `a85ab2f`);
  - the ubuntu CI cap goes 50 → 60 minutes (`ffdabfb`): the owner chose 50 in v12.18, before this PR's own "Run
    Gemini index probe" step existed, and with it the bounded install's worst passing case no longer fit. Decided by
    the agent during the build, approved by the owner on 2026-11-07, as a stopgap: the CI rebuild with parallel probe
    jobs is the real fix (ROADMAP 0e).
- **The failure loops are bounded** (`b9d413d`, `f0cce04`):
  - A1: the page cap is final for the chat visit; later full loads send nothing (I3c, held past the first backoff;
    before, every backoff read the same 10 pages);
  - A2: the 100-request backstop counts since the visit's last good load, so normal use never reaches it (I25);
  - A3: a PERMANENT refresh failure drops the index to v12.18's list, banner, note and button (I24);
  - A8: every sent request that fails is a strike, a refresh too, and five stop the visit's loads; a superseded load
    is none (I26: a network error, 5 reads; I27; I28).
- **A sent message is read again when its refresh missed it** (`57cba35`):
  - A4: a turn newer than the index is `pending` for the 30 s grace, then a mismatch and the chat read whole (I11f);
  - A5: an answer a refresh caught mid-write gets one more newest-page read once it settles; the export says
    partial until then (I11g).
- **Jumps and the button** (`57cba35`):
  - A6: a near target a page brought in lands checked (`gmLandInEl`); the mock's `cv` model left it 4,514 px below
    the view with the glide, 3 of 3 runs (I12k);
  - A7: a hidden tab decides no start, so the button's load no longer ends `start` with 30 of 32 in (F9);
  - A9: the fast-path and poll-order comments match the code, and a restore stopped by a click writes nothing after
    the stop (F11, below).
- **Gates** (`b6f1aa2`): I12c samples the view after moving it off the top (sampled at the top, a mutant writing 0
  for 6 s after the end passed); I22 counts the strikes; H0 and G0 are INVALID in `refuse` and `abort` mode when no
  read was sent (a build before v12.19 runs with `--gm-endpoint none`); I12l, the per-jump cap (6 pages for 32 turns,
  on the mock's new `endlessDom`); F10, the button's load ending `index` when the index becomes ready meanwhile; F11,
  a second click while the view is being restored. The probe pages declare `<meta charset="utf-8">` (`f0cce04`, B1:
  WebKit decoded I3b's Korean question as windows-1252 without it).
- **G0's measurement script** prints only the error's name when it cannot parse an answer (`fa67846`, B4: a V8
  `JSON.parse` message quotes the text it could not read).
- **Docs:** M1, M2, K5 and K8 attributed to the agent (`f0cce04`, C1; the owner approved them on 2026-11-07);
  README's privacy FAQ says Gemini's read fetches the whole chat, older turns included (`dde0b1a`, C2); DEC-057's
  pointer, the stale architecture lines and the acceptance step 24 note (`3841805`, C3–C5); the residuals (C6, ROADMAP
  item 13).

### Babysit (GitHub Codex on PR #94, 2026-11-07, 19:16–19:53Z, from `3841805` to `597ebfe`)
The owner had asked for the known bugs first ("let's try to fix some known bugs first, dont mind the codex comment
yet", 16:52Z) and named `/babysit-pr-cycle` at 19:14Z, once the milestone (below) was green; the agent's live retest
of `3841805` (below) ran first. Codex had reviewed three earlier heads: 3 COMMENTED reviews (5813822240 on `434a886`,
5814057222 on `57cba35`, 5814134368 on `fa67846`) with 5 inline comments, all P2. On `3841805` itself its summary
was clean (the agent's first poll).
- **Three were already fixed:** 4502861270, 4502861273 and 4502861278 (on `434a886`) are review round 1's A4, A5 and
  A7, fixed in `57cba35` before the babysit started.
- **Two were real, both fixed in `c98b2d5`** (Fix, "Jumps to a question not loaded yet"):
  - 4503051633 (on `57cba35`), "Track visibility transitions in the pager's wait clock": gate F12 (the tab hidden,
    then visible with the page's `Date.now` 20 s ahead, history stalled).
  - 4503114443 (on `fa67846`), "Allow paging to answers without a textual question": gate I12m, on the mock's new
    `noQuestion` knob (a turn's question empty in the read and on the page). The knob is a model: the real DOM of an
    image-only prompt is unmeasured.
  - The fix brief named the gates F9 and I12l; both ids were taken, so they became F12 and I12m.
- **`597ebfe`:** the start-of-chat edge the turn-only target opened (same section).
- **Gates** [Playwright page realm, headless chromium, this Mac]:
  - On `3841805`: F12 and I12m FAIL. F12 ended `timeout` 106 ms after the tab was visible again, with the view
    restored; I12m showed the "not currently rendered" toast and paged nothing.
  - On `c98b2d5`: both PASS. `--proof` against v12.18 with `--only F12,I12m,E`: "3 as wanted, 0 not".
    `check-gemini-index --only F,I12,I4b,I14,I21`: 31/31 (432.4 s). `check-ix-jumps` K1–K8: 9/9 (E included).
    `check-ix-bookmarks`: 59/59.
  - On `597ebfe`: I12, I12b–I12m, I4b and E, 15/15 (228.8 s).
- **Review path:** neither commit went through the local review pipeline; the agent set its skip flag because GitHub
  Codex reviews every push. `@codex review` (issuecomment-6712180739, 19:46:57Z) came back clean on `597ebfe` at
  19:50:15Z (Codex's "Didn't find any major issues"), and the confirming `@codex review` (issuecomment-6712217306,
  19:50:26Z) clean at 19:52:53Z (GitHub's comment times; the agent's polls read them at 19:50:20Z and 19:53:01Z).
- **In all:** 1 fix round (comments 4503051633 and 4503114443) plus the start-of-chat edge, in 2 commits.

### Verification
- **Gates** [Playwright page realm, headless chromium, 1280x720, the userscript inlined, no real manager, this Mac]:
  - `probes/check-gemini-index.js` (new): 79 checks after review round 1's last gates (`b6f1aa2`), 69 `[new]` and 10
    `[guard]`; 80 with `--slow` (I6s, the 5-strike cap, 330 s). That is the last count a local full run printed. The
    babysit's F12 and I12m (`c98b2d5`) make 81 (71 `[new]`, 10 `[guard]`; 82 with `--slow`, by code reading): no
    local run has counted them; CI's run on `597ebfe` printed 81 on each engine (below). On the version commit's
    bytes (`b13e36e`, sha256 `6cc10827…`, 2026-11-07), with 64 then (55 `[new]`, 9 `[guard]`): **64/64**, 566.9 s.
    Review round 1: 72/72 on `dde0b1a` (589.6 s), **79/79** on `b6f1aa2` (741.1 s; 2026-11-07), and 79/79 on all three
    engines in the milestone on `3841805` (below).
  - **Proof against v12.18** (`git show ab7ea21:ai-conversation-navigator.user.js`, `--proof`): each `[new]` gate was
    shown failing there when it was added, and every `[guard]` passing:
    - `a3ae035`: 53 checks, 44 `[new]` FAIL, 9 `[guard]` PASS, 0 INVALID, 502 s;
    - `0662d27`: I22 (no read sent) and the reworked I12d FAIL;
    - `fd42664`, with `--slow`: the ten new gates, I11 and E as wanted ("12 as wanted, 0 not");
    - `2a75498`: I12i FAIL;
    - review round 1: `b9d413d`, the whole probe then ("70 as wanted, 0 not", 60 `[new]` ran: Tier 3's I4c, I23, I2b
      and I9b among them, and I3c, I24, I25, I26); I27 and I28 (`f0cce04`; proved on `b6f1aa2`: "3 as wanted, 0
      not"); `57cba35`: I11f, I11g, I12k, F9 ("5 as wanted"); `b6f1aa2`: I12c, I12l, I22, F10, F11 ("6 as wanted, 0
      not"); the whole probe again on `3841805`, in the milestone ("79 as wanted, 0 not", 69 `[new]` ran, 831 s);
    - the babysit: `c98b2d5`, F12, I12m and E ("3 as wanted, 0 not").
  - **The guards** cannot fail on v12.18 by construction; the spec asked that every gate fail there, and DEC-063 says
    why each cannot: I13, I13b, I15, I16, I21, I21b, I12j (Tier 3 round 1), R1, R2, E, and Claude's L1-shape and
    L2-shape. M2's far half is gated by outcome only (I21b).
  - **Per stage, from the commit bodies:** `check-gemini-index` went 44 FAIL / 7 guards before the adapter (`7f2cce1`,
    `dd808c5`), 24 PASS / 29 FAIL with it (`3b68873`), 28/54 with the self-check (`172cc57`), 29 PASS / 25 FAIL with
    the refresh (`60516b1`). The 25 were the jumps', the button's and M2's, all passing since `a9e6b81`.
  - **The fallback probes:** `check-gemini-history` 14/14 in each of `--gm-endpoint refuse`, `abort` and `none`;
    `check-feature-gaps` 44/44 (`refuse` only). On `b6f1aa2`: `check-gemini-history` in all three modes, and
    `check-feature-gaps --only G1` (G1, G10, G0, GP, E) in `refuse`; v12.18 in `refuse` mode now reads H0 and G0
    INVALID (no read sent), and passes `check-gemini-history` with `none`.
- **The milestone on `3841805`** [same context; three parallel lanes, 2026-11-07 13:33–14:10 EST, so the times were
  taken under load], the full suite at a milestone as the owner set it on 2026-11-07 ("run full suite only at
  milestones, drop per-step verifiers"; CLAUDE.md rule 7, the owner's approved diff, `434a886`). Every step passed and
  nothing needed fixing:
  - `npm test` 560/560 across 26 platforms (chromium, 345 s).
  - The other 17 `test:probes` probes, all on chromium: tokenizer 12, subsegments 7, usage-state 13,
    transport-ladder 63 (L1-shape and L2-shape; the probe unmodified), index-adapters 26, turn-counter 9, gm-storage
    32, answer-bookmarks 36, ix-jumps 29 (J15 passed), ix-bookmarks 59, claude-turnkeys 30, claude-far-jump 8,
    ctx-limit 11, gemini-history 14, feature-gaps 44, context-meter 43, gpt-fallback 9.
  - `check-gemini-index` 79/79 on chromium (741.7 s), firefox (754.2 s) and webkit (749.3 s).
  - `--proof` against v12.18 (`ab7ea21`'s userscript, sha256 `b8934332…`): "proof: 79 as wanted, 0 not", 69 `[new]`
    ran, 831 s.
  - Not run: any probe other than `check-gemini-index` on Firefox or WebKit; `gemini-history` and `feature-gaps` in
    the `abort` and `none` modes (`refuse` only); the pre-approved three-engine run (not run: the owner's call,
    2026-11-07, "no local three-engine run (CI ran all 81 gates on three engines)"). After `c98b2d5` and `597ebfe`
    only their targeted gates ran (Babysit, above), and CI (below).
  - Before review round 1, on `b13e36e`'s bytes: `npm test` 560/560 and the same counts for every probe above except
    `gemini-history` and `feature-gaps` (theirs are in the fallback probes' bullet), chromium only.
  - The transport's mutant census (`c36ec4d`): 42 of 46 mutants build before and after, and the same four fail
    (M08, M09, M21, M34; ROADMAP 0d).
  - No real userscript manager runs in any of these.
- **Review** (`reviews/review-2026-11-07-v12.19.md`, folded from the per-step records
  `review-2026-11-0{6,7}-<sha>.md`, which were never tracked and are no longer in `reviews/`):
  - Tiers 1–2 of the review pipeline ran in the session whenever the expensive-test gate asked. They are not
    independent of the code. Most code steps have a record, the version bump's included. `dd808c5` (the gating) and
    `a3ae035` (the gate hardening) have none. Tier 3 round 1's fixes (`0d8a00b` to `a85ab2f`) share one record, and so
    do `f0cce04` to `7bf7bf4` (the milestone's hook-forced Tiers 1–2 on `3841805`: PASS, 0 WARN, 4 NOTEs). `c98b2d5`
    and `597ebfe` have none; GitHub Codex reviewed them.
  - The stage verifiers' rounds found the timeout loop (`0662d27`), the growth-rule cost (K8, `cf91e23`), the empty
    newest page and the hidden-tab landing (`2a75498`), among others.
  - Tier 3's round 1 (Codex CLI) ran with an adversarial review; their fixes are under "Review round 1" above. Rounds
    2–5 were not run (1 of 5): the owner's call, 2026-11-07, "no further Tier 3 rounds (GitHub Codex was clean twice
    on the final head)".
  - GitHub Codex on PR #94: "Babysit" above. Clean twice on `597ebfe`.
- **The agent's live checks** [Chrome + Tampermonkey 5.5.1, the owner's profile, visible tab, `96b519c1`, 2026-11-07;
  the agent's checks, not acceptance; DEC-031 has each in full]. Before them, on 2026-11-05: Phase 1 (30 reads, page
  realm) and G0 (3 reads).
  - **`dde0b1a`, before the PR** [15:57–16:01Z, on wifi; served sha256 `93a31614…`, installed through Tampermonkey's
    Update]: one size-100 read listed 32 turns and 32 questions. Its `measure` line read 13,526,824 characters,
    136,005 kept, net 6,047 ms, parse 153 ms, heap 189.7>254.2>254.2 MB (Chrome's coarse `performance.memory`).
    Navigate listed Q#1–Q#32 with no note and no button. A jump to Q1 from the bottom showed "Loading earlier
    messages…", went 10 → 32 loaded and landed (Q1 at −28 px): 20,065 ms by the agent's loop, which includes a fixed
    1,200 ms wait and up to 500 ms of polling, so about 18.4–18.9 s. Search for an answer-1 word gave A#1 alone.
    Export held 64 messages (32/32), "complete conversation history (API)", 137,815 bytes.
  - **`3841805`, after review round 1's fixes** [19:14–19:16Z, on the mobile hotspot; `511034ee…`, Reinstall, the
    build told by its moved console line numbers]: the same list, Search and Export. `measure`: net 10,059 ms, parse
    133 ms, heap 76.8>183.2>183.2 MB. The jump to Q1 went 10 → 32 and landed (72 px), 16,642 ms by the agent's loop.
  - **The A/B, after Codex was clean twice** [19:53–19:58Z, hotspot]: 12.19 at `597ebfe` (`3931d44e…`, Reinstall, the
    build told by its `paging end=` line at user.js:8290, 8287 in `3841805`) listed 32 with 10 loaded and found A#1.
    Its jump to Q1 landed (72 px), and the script's own end line read `end=found pages=3 loaded=32 ms=17650`; a second
    jump after a reload read `pages=3`, `ms=15981`. 12.18 (`b8934332…`, Downgrade) listed 10 (Q#1–Q#10) with the
    older-messages note, the same Search found nothing, and it sent no read of its own (the one `hNvQHb` Resource
    Timing entry was, by the agent's reading, Gemini's own first page). With 12.19 restored (Update), Resource
    Timing, read from the page realm, gave the navigator's read 29,395 ms for 3,114,652 B (200) and Gemini's own
    first page 2,114 ms for 1,672,241 B. One reading; the slow read's cause is unmeasured. Chrome was left on 12.19
    (`597ebfe`).
  - The `measure` line was read twice (`dde0b1a`, `3841805`); the third reading once planned was never taken. "Load
    full history" was never exercised live; it is gated on the mock only (F1–F12).
  - Live `hNvQHb` reads in this PR: 9 of the ~50 the owner's decision 4 allows (G0 3, `dde0b1a` 2, `3841805` 1, the
    A/B 3; the agent's count, which leaves out Gemini's own page loads during the jumps), on top of Phase 1's 30.
  - Not driven by the agent: Safari + Userscripts or Firefox (the owner ran G0 on both).
- **CI** [GitHub Actions; the mock suite, not real-browser evidence]: 9/9 on `3841805` (run 42400157639) and on
  `597ebfe` (run 42407864961): `npm test` 560/560 in every job, and every probe in the ubuntu jobs, where
  `check-gemini-index` printed 79 checks on each engine on `3841805` and 81 (71 `[new]`, 10 `[guard]`) on `597ebfe`,
  F12 and I12m among them. The ubuntu jobs, under the 60-minute cap (`ffdabfb`), chromium, webkit and firefox:
  45m38s, 46m19s and 47m08s on `3841805`; 46m00s, 46m39s and 47m21s on `597ebfe`. Their "Run Gemini index probe"
  step: 12m23s, 12m32s and 12m46s, then 12m43s, 12m52s and 13m04s. Installs 18–39 s. macOS and Windows
  5m45s–9m35s. The cap's comment (`7bf7bf4`) predicted a healthy ubuntu job at ~46.2 minutes, which matches; its worst
  passing case (~59.2 of 60, the bounded install's third attempt) was not observed.
  After the docs commits, 9/9 on the final head `221c02c` (run 42428034723; ubuntu chromium, webkit and firefox
  45m58s, 47m08s and 47m00s). `main`'s first run after the merge (`b0fee35`, run 42437401493, 2026-11-08, first
  attempt) was 9/9 green with no install stall: ubuntu 46m10s, 46m50s and 46m45s (installs 19, 26 and 18 s; the
  Gemini index step 12m44s, 12m56s and 12m58s), macOS 6m10s–6m58s, Windows 5m43s–8m31s.

### Owed and known
- **Merged** 2026-11-08 as `b0fee35` on the owner's explicit OK ("Once CI on that head is green (all 9 jobs), merge
  PR #94"), once all nine checks were green on `221c02c`. Right after the merge the agent reminded the owner of the
  optional 5-minute Safari smoke check (DEC-062); no smoke check is reported (DEC-031).
- **Decided by the owner, 2026-11-07:** "no local three-engine run (CI ran all 81 gates on three engines)" and "no
  further Tier 3 rounds (GitHub Codex was clean twice on the final head)": neither ran before the merge.
- **Approved by the owner, 2026-11-07:** M1, M2, K5 (a spec deviation) and K8, and the ubuntu CI cap 50 → 60
  (`ffdabfb`), each decided by the agent during the build. The cap is a stopgap: the CI rebuild with parallel probe
  jobs is the real fix (ROADMAP 0e, the next PR).
- **Owner acceptance** on all three runtimes: steps 33–37, in the consolidated pass.
- **CLAUDE.md and the lessons** (the owner's choices of 2026-11-07, applied in `221c02c`): a Data Source Awareness
  line for Gemini's `/app/<id>` index, and the line count dropped from the overview (a third proposal, two
  Measurement Context rows, was not taken); the session's lessons in `agent_docs/conventions.md` (Lessons Learned),
  and one in DOM-REFERENCE (Gemini's `fetch` takes a `Request` object).
- The residuals, the spec's out-of-scope items and ChatGPT's own paging status: ROADMAP item 13, "Logged from v12.19".
  Among them since review round 1 (DEC-063):
  - the `3841805` record's N1, unmeasured live: if live Gemini puts a sent turn's id on the page before the newest
    page lists it, and the answer streams for more than about 30 s, the self-check strikes mid-stream (a transient
    degraded banner and a full read, up to 5 a visit);
  - its N2: if the live rendering always differs in length from the markdown, every refresh costs one more
    newest-page read per signature;
  - the 45 s read timeout on a slow link, inferred: the restored 12.19's 3.1 MB read took 29.4 s on the hotspot,
    about 0.1 MB/s, below the ~0.25 MB/s at which the timeout comment expects a 100-turn read to cross 45 s;
  - the image-only prompt's real DOM, which the mock's `noQuestion` only models.

---

## [12.18 — The Context Meter Makes Model-Dependent Limits Clear; ChatGPT Fallback Bookmarks; a CI Stopgap] — 2026-11-05

**Branch:** `feat/v12.18-context-meter` | **Userscript head:** `64b54a8` (the version bump; last fix `bf5c0c8`; review
record `1be3bd1`, the PR's head before these docs) |
**PR:** #93 | **Merged** 2026-11-05 as `ab7ea21` (head `4cdc730`) on the owner's explicit OK, **before** their
acceptance on Safari + Userscripts, Chrome + Tampermonkey and Firefox + Tampermonkey (a waiver; since DEC-062 the
acceptance is one consolidated pass at about v12.20, from `docs/acceptance-checklist.md`; DEC-031). Diff at `1be3bd1` against `8909d92`: the userscript +719 / −26; the branch
20 files, +3,919 / −316. The branch total includes the v12.17 handoff commit `2b4d931`, which the owner folded into
this PR.

One combined PR in three parts, with a commit for each. It follows the owner's spec (`docs/specs/v12.18-spec.md`,
2026-11-05) and design (DEC-060, `docs/design/context-meter/`); it is DEC-058's second PR. Platforms in scope:
Claude, ChatGPT, Gemini and Perplexity. Grok gets its own PR.

### Problem [measured live, Chrome + Tampermonkey 12.17 (`a17413c`'s build), the owner's profile, visible tab, page realm, GET reads only except the model-switch row (two messages sent in a throwaway chat, with the owner's OK), 2026-11-04/05]

| | What 12.17 showed | Why it was wrong |
|---|---|---|
| Claude, a model switch (throwaway chat `73c209d8`, the owner's OK) | 3% "~30.0K / 1M" → 6% "~30.0K / 500K" | the percentage doubled with no new tokens, and nothing said why |
| Claude, a summarized chat (`ccf551fb`, 90 questions, opus-4-7) | 100%, "~600.1K / 500K tokens (est.)", 40 dots 27 green / 6 yellow / 7 red | claude.ai had summarized it three times; counted from the last summary it is ~227K (45%) |
| ChatGPT (`69a0c6f8`, 49 questions) | "Conversation turns", no estimate, dots 28 / 6 / 6 by position out of 40 | the colours said nothing about size or window |
| Gemini (`96b519c1…`, 10 turns loaded) and Perplexity (`de5dd7ce`, 12) | "Conversation turns", all dots green by position | same |
| ChatGPT bookmarks [mock; also present on 12.17] | one answer shown in two units: a click lit or cleared only the clicked flag | the other flag stayed dark, and a click on it would *remove* the bookmark |

### Root cause [code; measured]
- **Claude's model.** The stored `model` changes only when the next message is sent (a picker change alone sends a
  `PUT`, but the stored model stays put for ≥30 s, and a reload reverts the picker). The navigator already followed
  that change on its refetch, but silently. No message records its model (0 of 885 messages in 21 chats, the throwaway one included), so a
  switch can only be noticed live, in the same page session.
- **Claude's summaries.** claude.ai marks its summaries on the assistant message where each happened (87 found;
  that every summary leaves one is not proven, DOM-REFERENCE):
  `compaction_summary`, a one-element array holding one text block (2,185–21,835 characters, no token count). It
  is on 87 messages in 39 of the owner's 236 chats, including 7 of the 8 over-window chats (the eighth, `bfef43ad`,
  is one large attachment) (DOM-REFERENCE, Claude, "Compaction"). `ciTotalChars` / `ciTotalThinkingChars` summed the whole active path and nothing read the key.
- **Other sites.** `CTX_LIMITS` had entries for all five chat sites (Claude, ChatGPT, Grok, Gemini, Perplexity), but only
  Claude's path drew a percentage. ChatGPT
  publishes windows per **plan and mode** (chatgpt.com/pricing, read 2026-11-04), not per model, and its JSON does
  not hold the user's plan. Gemini and Perplexity publish none. No summary marker was found on any of the three:
  ChatGPT's data has none (120 conversations read, the longest 130 questions); Gemini was searched in code only, its
  data not read; Perplexity's threads are too short to tell.
- **The flags.** `toggleBookmark` updated only the clicked flag. ChatGPT can mount one answer twice: a "fallback"
  turn holding its first shown node, and the turn holding its last. Since v12.17 both flags carry the index's key
  (`_bmIxCanon`).

### Fix
**Part 1, the context meter (DEC-060)** — `aaa0d40`, then `e47aba2`, `cebb015`, `bf5c0c8`
- **Claude, summary awareness.** `ciBuildIndex` records `summaryChars` per path entry (`ciSummaryChars`, −1 when
  absent). `ciCompaction()` returns `{ n, at, from, chars, q }`: `at` is the last carrier's path index, and `from`
  is the human message before it (the question that triggered the summary). `ciCharsFrom(start)` and
  `ciThinkingCharsFrom(start)` count from a path index. The percentage, the bar and the dots use the context from
  `from`: the summary, its question, the carrying answer and everything after (the owner's call, 2026-11-05; on
  `ccf551fb` that is 227K, not the 191K counted from after the carrier). The whole history moves to a second line,
  "Summarized N× · whole chat ~X". Both paths do this: Path A (stream data, Chrome) and Path B (the estimate,
  `_renderEstimatedBar` → `{ comp, eff, whole }`).
- **Claude, display A.** "<model> · <window> window" under the bar (`CLAUDE_MODEL_NAMES`, `orbClaudeModelName`).
  "limit assumed" now means only that no model was identified ("Model not identified · 200K window assumed"). An
  identified model the table does not list reads a plain 200K, as the help center says. Opus 3 and Haiku 4.5 change
  from 200K "assumed" to 200K "model".
- **Claude, notices.** "Model changed: Opus 5 → Opus 4.8. Window 1M → 500K, so 35% → 71%." When the chat no longer
  fits, it adds "Claude will summarize earlier messages to make room." A new summary gives "Claude summarized earlier
  messages at Q#n. Context is now ~X. Q#1–(n−1) are kept as a summary." Notices are for the open page and its
  conversation only: a reload, or a switch to another chat, starts with none. Each has a ✕.
  `orbCtxTrack()` compares against the last-seen model and summary count on **every scan with a ready index** and on
  every draw. It queues each change in `_ctxSeen.pending`, and the next draw writes the text with that draw's
  figures. The state is keyed to the URL's conversation, ready or not (`orbCtxSeenFor`).
- **Claude, the fallback alert.** No marker on the path and the context ≥ 95% of the window: "This chat has likely
  passed its context window…" It shows on both paths.
- **Navigate.** Questions before the last summary carry a "summary" tag (`data-acn-summarized`), with the divider
  "Summarized above · word for word below" before Q#q (`data-acn-role="summary-divider"`). Both are drawn only when
  a summarized question is listed above.
- **ChatGPT, a plan setting.** `chatgptPlan` is stored in `acn-settings` ('' / free / go / plus / pro; whitelisted by
  `loadSettings`, reset by Reset). It sits in a new "Context meter" group (`#acn-gptplan-sel`), and a control on the
  meter opens it ("Set your plan" / "<Plan> · change"; click, Enter or Space). `GPT_CTX` comes from the pricing page:
  Free 27K Instant / Thinking "Varies" (no percentage); Go and Plus 54K / 256K; Pro 128K / 400K. The mode comes from
  the newest answer's `metadata.model_slug` (the adapter now keeps `slug` per answer) through the owner's table,
  `GPT_MODE_BY_SLUG`:
  - Thinking: gpt-5-thinking, gpt-5-1-thinking, gpt-5-2-thinking, gpt-5-4-thinking, o1, o1-preview, o3 and
    o3-mini-high (exact slugs: another `-thinking` slug is an unknown mode).
  - Instant: gpt-4, gpt-4o, gpt-5, gpt-5-1, gpt-5-2, gpt-5-3 and gpt-6.
  - Anything else is an unknown mode, with no percentage.

  With a window the meter shows the percentage, "Thinking · 256K window (Plus)", the 95% alert, and dots that follow
  the meter. Without one it shows "~X tokens (est.) · window depends on your plan" and positional dots. A plan change
  gives a notice once the index is ready, even when the window stays the same (Go → Plus, whose windows are equal), as
  the spec asks ("or when the plan setting changes"). A mode change gives one only when it moves the window, so with
  no plan set it gives none. With a plan set, a change to or from an unknown mode counts. A chat's first answer is not
  a mode change, and neither is a branch with no answer. (No gate uses Go.)
- **Gemini and Perplexity.** "~X tokens (est.) · window not published", with no percentage. The dots are coloured by
  the estimated size up to each question against a 1M reference (`CTX_SIZE_REF`): green below 700K, yellow below
  850K, red above. Under them is the artboard H caption, naming the site from the registry (`orbSizeCaption`).
  Gemini also shows the partial-history line while older turns are not loaded. A size signature in the redraw gate
  (`orbCtxSizeSig`) makes the meter follow an answer that grows.
- **ChatGPT and Perplexity without a ready index** count the questions only, say so (`CTX_PARTIAL_NOTE`), and keep
  positional dots.
- **Plumbing.** Lines are written in a fixed order (`CTX_LINE_ORDER`), and `orbCtxSetLine` writes only when the
  text changed: every DOM mutation schedules a scan, so an unconditional write would loop. The heading reads
  "Context window" on Claude and ChatGPT, "Context size" on Gemini and Perplexity. Every new functional non-ASCII
  character is a `\uXXXX` escape (Codex round 1 flagged literal characters in new
  strings; a sweep found 19 new code lines holding them, all escaped; conventions.md).

**Part 2, ChatGPT answer bookmarks on a "fallback" turn** — `08771f6`, then `e47aba2`, `55581c0`, `cebb015` (DEC-061)
- `_bmIxCanonicalize()` rewrites a record saved under an answer's other shown node to the index's key. It runs once
  per index build (stamp `ixIndexStamp()` = `pid|cid|x<indexGen>`) and writes through `_bmUpdateStore` /
  `acnUpdateValue`. When a legacy record and a canonical one exist for the same answer, the canonical one stays.
- The index's mapping is captured before the write, because Safari's queued replay may run after a conversation
  switch. The stamp is set only after the write went through or was refused, and a throw is retried on the next scan.
- Every `data-acn-bookmarked` mark is cleared afterwards, so the inject redraws every flag (without that, a flag
  drawn dark before the index landed would delete the bookmark when clicked).
- `_bmSyncFlags(key, on)`: a click lights or clears every mounted flag with the same key (the keyed flags:
  ChatGPT and Perplexity message keys, and Gemini's turn ids; not Claude, whose text hash can be shared by twins).
- Re-measured live on 2026-11-05: on `69a0c6f8`, Q45's fallback wrapper (mounted twice in `main`) holds ONE unit,
  and the turn has one shown text node, so the unit already names the index's key. The 2026-11-01 mismatch did not
  reproduce. DOM-REFERENCE keeps both results, and the gate models the live wrapper around a two-node turn.

**Part 3, the CI stopgap** — `083defa`, then `b48996a`
- Ubuntu `timeout-minutes` 40 → 50 (macOS and Windows stay at 30). `check-context-meter` and `check-gpt-fallback`
  join CI's ubuntu jobs and `npm run test:probes`. No retries, and no check weakened.
- The diagnosis came from the run logs of v12.17's 21–22 runs (PR #92 and the `8909d92` merge):
  - The workflow has no `concurrency` group.
  - The two macOS cancels at 15m01s in merge run 41871676757 were GitHub never assigning a runner ("not acquired by
    Runner … after multiple attempts"), which no setting changes.
  - webkit/ubuntu hit its 40-minute cap because a slow apt mirror stretched "Install browser engine" to 10m54s
    (181 kB/s; normally 4 s). PR #92's run 41459811313 had the same stall (39.0 min) and passed.
  - Healthy ubuntu jobs took 27.3–30.3 min (suite ~6, probes ~22), so 30.3 + ~11 + the new probes (~4.6 min per
    engine in the final run) still fits 50.
- **Measured afterwards on PR #93's run 42095450049 (`3ccf84b`):** healthy ubuntu jobs took 33m18s–33m51s, so 50
  holds an install stall of only about 16 minutes. `firefox on ubuntu-latest`'s install stalled for 25m00s (cut at
  50m19s), then 16m13s (cancelled at minute 40 at the owner's request), and passed on its third attempt
  (TROUBLESHOOTING, the stopgap entry).
- **`b48996a`: the ubuntu install is bounded and retried** (the owner's choice, 2026-11-05, of four: bound and retry;
  Playwright's container image; an apt cache; log only). All three stalls were the system packages from
  azure.archive.ubuntu.com (32–181 kB/s), while the package lists (7–9 MB/s) and the browser from Playwright's CDN
  (3–4 s) were fast. `npx playwright install-deps <browser>` gets up to 3 attempts of 4 minutes; after the first, the
  Azure mirror is dropped when the runner's mirror list has another. A mirror that stays slow fails the step in about
  13 minutes with an error line. macOS and Windows are unchanged: they install no system packages, and their installs
  took 0–55 s (Windows Chromium 135–262 s) over 25 runs, never stalling; the owner declined a step timeout there.
  Simulated on this Mac with stubs and GNU `timeout`. Then the first measured mirror switch [GitHub Actions, run 42117334465 on `27af348`, `webkit on ubuntu-latest`]:
  attempt 1 on azure.archive.ubuntu.com got about 3 MB of the 114 MB needed in 4 minutes and was cut off; the runner's
  list was azure (priority 1), `https://archive.ubuntu.com` (2), `https://security.ubuntu.com` (3); with azure
  dropped, archive.ubuntu.com served the remaining 111 MB in 36 s (3.1 MB/s). The install took 303 s and the job passed
  in 38.4 min.
  `main`'s first run after the merge (`ab7ea21`, run 42123189982) was 9/9 green with no stall: ubuntu 32.9–34.8 min
  (installs 16–85 s), macOS 6.2–6.7, Windows 5.9–10.3.
- Rationale and the CI rebuild: ROADMAP 0e.

Docs commits: `2b4d931` (the v12.17 handoff and owed lines), `f2bf6d0` (the model-switch and compaction findings,
DEC-060), `6e09fbb` (the owner's updated design files), `54048cf` (DEC-060's per-site decisions), `633d936` (the
spec), `21912e9` (the Phase 1 measurements). Version 12.18 is `64b54a8`.

### Verification
- **Gates** [Playwright, page realm, headless, this Mac]:
  - `probes/check-context-meter.js` (new) runs M1–M16, C1–C10 and S1–S7. Against v12.17
    (`git show 8909d92:ai-conversation-navigator.user.js`; last run at 06:22 UTC, on the probe as it stood before Tier
    3 round 2) the probe printed 31 FAIL, 3 INVALID. Every `[new]` check of that version failed or was INVALID: 31
    FAIL, and C5 and C8 INVALID because their preconditions need the feature. M3, M10, M11b, M14, S2 and E are guards:
    five passed, and M14 printed INVALID (its precondition, a notice shown before the switch, needs the feature). The
    checks added in Tier 3 rounds 2 and 4 (C6b, C9, C10, and C5 and C8 as reworked) were shown failing on targeted
    mutants, not re-run on v12.17.
  - `probes/check-gpt-fallback.js` (new) runs F1–F8. F2, F3, F4, F7 and F8 are `[new]`; F8 has FAILed on v12.17
    since `55581c0` (`moved-lines=0`, the legacy key stored).
  - `check-ctx-limit` L4 now expects claude-haiku-4-5 to read 200000 / `model`.
  - 16 targeted mutants (m1–m16), each caught by its intended check: `from` at the carrier, a notice on load,
    a switch read as a change, a 2M reference, a hard-coded caption site, no scan-time tracking, the alert at 100%,
    the alert without the marker condition, Path A on the whole history, no size signature, no pre-save plan
    baseline, no keyboard handler, known modes only, the live index on Safari's replay, and no adapter-scan tracking.
  - One mutant, no scan-time tracking on Claude, first survived because draw-time tracking masked it. M12 was
    reworded so Navigate opens only after the refetch, and it now fails the mutant.
- **`bf5c0c8` has no gate.** No check fails without it, because C9 does not exercise the queued
  Instant → unknown → Thinking sequence. Logged in ROADMAP 12.
- **Sweeps on Chromium.**
  - Sweep 1 (the pre-fix tree): all 17 probes and `npm test` passed.
  - Sweep 2 (`21912e9`): every probe passed except `check-ix-jumps` J15, which failed twice in full runs and passed
    with `--only J15` on `aaa0d40` and twice on `08771f6`. That is the documented OPEN fixture race
    (TROUBLESHOOTING), now seen on Chromium.
  - Sweep 3 (`e47aba2`): 17/17 and 560/560.
- **Review** (`reviews/review-2026-11-05-v12.18.md`):
  - Tiers 1–2 were run in the session, together with an adversarial multi-agent review (57 agents: 28 raw findings,
    16 distinct, 10 upheld and fixed).
  - Tier 3 `cli:codex` ran at the owner's 5-round cap: 27 raw, 22 verified and fixed, 5 shown not to be defects.
- **The pre-approved final run on `1be3bd1`** [Playwright, headless, this Mac, 16:59–18:41 UTC, 1h42m; about
  84 min was expected]:
  - `npm test` 560/560 on Chromium (346 s), Firefox (350 s) and WebKit (361 s).
  - Probes: Chromium 17/17, WebKit 14/14, Firefox 13/14. The Firefox failure is J15, with the same signature
    (`resolved=10 toast=no … err=0px`, 1664 ms). Tokenizer, subsegments and usage-state are Chromium-only, as in CI.
  - The two new probes took 220–239 s and 38–40 s per engine.
- **GitHub Codex on PR #93:**
  - Round 1 on `1be3bd1` was clean (18:44:10Z, no findings).
  - The confirming `@codex review` was clean too ("Didn't find any major issues", 18:46:42Z).
  - On the docs push `3ccf84b`: the automatic review completed with no findings (19:38:01Z), and a confirming
    `@codex review` (19:38:25Z) answered "Didn't find any major issues" at 19:40:31Z.
  - Four clean reviews, no fixes.
- **The agent's live check** [Chrome + Tampermonkey, the owner's profile, visible tab, served build `b8934332…` =
  `1be3bd1`, `data-acn-version` 12.18, 2026-11-05 16:53–16:59 UTC; not acceptance; DEC-031]:
  - `ccf551fb` 45% (227.3K of 500K), "Opus 4.7 · 500K window", "Summarized 3× · whole chat ~600K", tags Q1–Q70 and
    the divider before Q71.
  - `0ca88a77` 30%, 1 summary, the divider before Q97. `c9270096` 8%, with no summary.
  - ChatGPT with the plan unset, then Plus (24%, "Thinking · 256K window (Plus)", a notice), then restored to "Not
    set".
  - Gemini and Perplexity: the estimate and the caption.
  - The Q45 test bookmark was **blocked by the agent's safety classifier**, so that step is in acceptance.
- **The A/B after Codex** [same setup, 18:48–18:50 UTC]:
  - 12.17 (installed by Downgrade): Claude `ccf551fb` 100% "~600.1K / 500K" with no label, no summary line and no
    tags; ChatGPT and Gemini showed "Conversation turns".
  - 12.18 (installed by Update, `b8934332…`): the same readings on `ccf551fb` (45%, "~227.3K / 500K", the label,
    "Summarized 3×", 70 tags, the divider at Q71, 40 green dots), on ChatGPT `69a0c6f8` with the plan unset (Enter on
    the plan control opens Settings), and on Gemini and Perplexity. Not repeated on B: `0ca88a77`, `c9270096`, the
    Plus set and restore, and the fallback flag (DEC-031).
- **CI** [GitHub Actions; the mock suite, not real-browser evidence]:
  - Run 42086675512 on `1be3bd1` failed all nine jobs at "Install Playwright": `playwright@1.65.0` was published
    before its `playwright-core@1.65.0` (TROUBLESHOOTING). Not this PR's code. It was never re-run.
  - Run 42095450049 on `3ccf84b` installed `playwright` 1.64.1, because upstream had moved the `latest` tag back. All
    nine jobs passed. `firefox on ubuntu-latest` passed on its third attempt, after two apt-mirror install stalls;
    that attempt ran on Playwright 1.65.0 (Firefox 159.0, published at 20:17:40Z), the other eight on 1.64.1.
    Durations: TROUBLESHOOTING, the stopgap entry's Results.
- **The fact-check of these docs** (a workflow of four readers comparing the draft with the transcript, git and the
  code; 19:25–19:33 UTC) found 33 errors in the agent's draft, all fixed in `3ccf84b`; a second, whole-transcript
  audit (ten readers, a merge and skeptic verifiers; 2026-11-05) found 48 more gaps, fixed in the commit after
  `b48996a` (review record, "After the pipeline").

### Owed and known
- Owner acceptance on all three runtimes: now part of the consolidated pass at about v12.20 (DEC-062; the steps are
  in `docs/acceptance-checklist.md`, steps 27–31).
- A gate for `bf5c0c8`.
- The residuals and unmeasured points in ROADMAP 12.
- `check-ix-jumps` J15 (TROUBLESHOOTING) is still open.

---

## [12.17 — Every Feature Reads the Whole Conversation; Gemini Bookmarks by Turn; ChatGPT's Jump Through History Pages] — 2026-11-01

**Branch:** `feat/v12.17-feature-gaps` | **Code head:** `f5e2f52` | **PR:** #92 | **Merged** 2026-11-04 as `8909d92`
(head `2deca12`) on the owner's explicit OK, before their acceptance on Safari + Userscripts, Chrome + Tampermonkey
and Firefox + Tampermonkey (a waiver: every step is still owed on the merged build, DEC-047, DEC-031). Diff at `a17413c`
against `76fec11`: 16 files, +2,838 / −95.

One combined PR, separate commits per feature, from the owner's spec (2026-11-01; DEC-058's first PR). Platforms in
scope: Claude, ChatGPT, Perplexity, Gemini. Design and limits: DEC-059.

### Problem [measured live, Chrome + Tampermonkey, 12.16 installed, the owner's profile, visible tab, 2026-11-01]

| | Claude (147 q.) | ChatGPT (49 q.) | Perplexity (12) | Gemini (32, after loading) |
|---|---|---|---|---|
| Search | whole index | no answer at all | 2 of 12 answers, as fragments up to "A#18" | all loaded; with 10 of 32 loaded "No matches", no note |
| Export (full) | 294 of 294 | "4 (49 user, 0 AI)" over 4 questions | "24 (12 user, 22 AI)" over 2 q. + 22 fragments | all loaded, no note when partial |
| Summary | 294 | "49 user, 0 AI" | "12 user, 22 AI" | 64 |
| Gallery | 7 of 7 as "Upload", no link | 0 of 3 | marked unsupported | uploads of loaded turns |
| Bookmarks | by id | by id | by id | **positional** |

And, found while measuring: **ChatGPT's jump to Q15 of 49 toasted "not currently rendered" 2 of 2** from a fresh load
(TROUBLESHOOTING, the v12.17 ChatGPT entry).

### Root cause [code; measured]
- Only Navigate, bookmarks and jumps had moved onto the index. The rest read `getAIMessages()`: on ChatGPT its
  February selectors matched 0 nodes; on Perplexity `[class*="prose"]` matched 22 nested nodes for 2 answers. The
  ChatGPT and Perplexity indexes kept no answer text. Gemini's readers use `textContent`, which off-screen
  `content-visibility` turns keep (their `innerText` read 0 characters), so Gemini was complete once loaded.
- ChatGPT now loads a chat's newest ~10 turns and 5 older ones per visit to the top, 734–1,089 ms per page; `ixJump`
  counted each settle spent waiting for a page as a move and ran out of its 12 after ~5 pages.

### Fix (DEC-059)
- **F1 Search** (`6f187cd`, `a10857f`): answers from the index's text; one position scale, so Q and A interleave; an
  answer click jumps by its key; Gemini's note; Claude's settle-loop results land (`ciLandSettled`).
- **F2 Export** (`fbb9da2`): ChatGPT and Perplexity from the index, header = body; DEGRADED on every DOM fallback;
  Gemini says when older history is not loaded.
- **F3 Summary** (`de0cae9`): ChatGPT and Perplexity from the index, in order; every click lands (`jumpRef`,
  `sumIndexStamp`); Claude's far items land.
- **F4 Gallery** (`7dcd066`, `d89916f`): every image from the index, labelled with its message; a real thumbnail only
  when the page has loaded it, otherwise a named placeholder; no new requests or hosts (the owner's decision).
- **F5 Gemini bookmarks** (`e7529ff`): keyed `<turn id>` / `<turn id>:answer`; "Q#…" while history is partial;
  positional records bind only on proof.
- **F6** (`1ab3aed`): Perplexity's "Finished" label out of all text; the `gmLandFar` comment's 6,139 px.
- **ChatGPT's jump** (`5437bc7`, then `2d67d99`, `9cd8b8c`, `c88ed1c`): waits for history pages without spending
  moves; lands after the top page. A wait counts as a page only when older turns mount **or the view re-anchors off
  the top** (`c88ed1c`, found by the final A/B: ChatGPT keeps the view on what it showed, and with ~5 turns mounted
  the new ones above may stay unmounted); at most `IX_PAGE_IDLE_MAX` 3 waits that bring nothing; the "start is
  loaded" memo (`_ixStartLoaded`) is keyed `cid|x<indexGen>` and set only with Q1 mounted in a visible tab.
- **Pulled in by the owner** (`3cfce67`): ChatGPT answer bookmarks on a "fallback" turn key and resolve through
  `_ix.answerIdOf` (`_bmIxCanon`, gate C7; 12.16 read "A#?"); Claude's bookmark jumps land through `ciLandSettled`
  (gate L6; 12.16 ended 218 px short on Q100's answer).
- **Index freshness** (`3ed8ccc`, `ede3223`, `a85e501`): a mounted answer the index lacks, or one more than
  `IX_ANSWER_GROWTH` 2,000 characters longer on screen than in the snapshot, marks the index stale (one refetch per
  2,000-character step, behind the 15 s cooldown); the latest answer is watched from the first scan (`_ix.watchLast`)
  and refetched once when its length has changed and then held still for `IX_SETTLE_MS` 3 s; a mounted ChatGPT turn
  showing more `blob:` images than the index lists for it asks for one refetch per new count.
- **Export notes** (`2d67d99`, `3cfce67`, `8a4b5a5`): the file names answers with no text, questions with no answer,
  and answers longer on screen than the snapshot. The last uses the same 2,000-character margin: round 2's 20-character
  margin flagged a settled chat (live retest; `8a4b5a5`).
- **Summary's inventory from the indexed text** (GitHub Codex, `cc19e40`…`a17413c`): code blocks are read from each
  answer's full markdown (fences on their own lines, any label, backtick or `~~~`, a closing fence as long or longer,
  inside a blockquote too: `7bf5a3d`);
  files from markdown links and from file names anywhere in the text (`FILE_EXTENSION_RE`, as the DOM branch reads
  `textContent`); plus the `<pre>` and links of the answer's mounted units (`domEls`) that the markdown read missed
  (indented code), matched per answer by the whole block's text (`codeKey`), so a mounted copy is never listed twice
  and two blocks with the same opening are both listed. Every item carries its answer's `jumpRef`.
- **Search on a split ChatGPT answer** (`1f561e3`): every mounted unit of the answer is read, so text only on screen
  (still streaming) is found. **Image-only answers** (`4f33990`) land on the answer, not its question.
- **Gemini** (`3cfce67`, `3e96f32`, `3ed8ccc`, `9cd8b8c`): bookmark proof and final labels need a positively complete
  history (`_bmGmFinal`; gate G9); the 8 s completion redraws flags and the bookmarks panel (G10); Summary shows the
  note; Summary items and gallery cards are bound to their chat's path; an open gallery redraws on completion and on a
  chat switch.
- **CI** (`e398b49`): the ubuntu jobs' `timeout-minutes` 30 → 40, a stopgap until the CI rebuild (the owner's call;
  ROADMAP 0e, TESTING). macOS and Windows keep 30.
- Version 12.17 (`faeb031`); the pre-approved CLAUDE.md heading (`45188fb`: "Three more shapes of the same mistake").

### Verification
- **Gates** [Playwright, page realm, headless, Chromium, this Mac]: `probes/check-feature-gaps.js` has 42 checks —
  C1–C13, C5b–C5g, P1–P7, G1–G10, L1–L3, L5, L6 and E. G7, G8, L3, L5 and E are guards (pass on v12.16 too). The
  checks written before the PR opened fail on v12.16 and pass here; each one added during the GitHub rounds (C5b–C5g,
  C9–C12, and C5's `c++`, `~~~` and literal-fence assertions) was shown failing on the commit before its fix.
  `check-ix-jumps` K5, K6, K8 [new] (K7 guard). 21 mutants (0–20), each turned its fixtures red. Probe defects found
  and fixed before trusting a result: ChatGPT measurements read the page's hidden copy of the first turns (scoped to
  `#mock-scroller`); the mock's `loadAll()` (22 turns in one step) proves nothing about Gemini's start (pages now load
  paced); the gallery helper toggled the Tools panel shut; C5 ran with a mounted plain-text DOM (now generated from
  the bottom); WebKit's router aborted the page's `blob:` URLs (`d0bda17`).
- **`c88ed1c` has no gate.** The ChatGPT mock mounts the new page's turns; the re-anchor case (view moved off the top,
  new turns unmounted) was found and verified only live (ROADMAP 13).
- **Found by the suite:** `ciLandSettled` broke "Claude (80 rows, Q#1 is a file chip)" (a file-chip question cannot be
  re-located by path index); fixed in `a10857f`, 3 of 3 runs.
- **The agent's live check** (Chrome + Tampermonkey, build `77fc122b…`): DEC-031. It found ChatGPT Search listing an
  A#50 on 49 questions (a turn's first text node rendered as its own turn), fixed in `a10857f`.
- **Review:** Tiers 1–2 (session) PASS; Tier 3 `cli:codex` five rounds: 48 raw, 47 verified, 39 fixed, 1 false
  positive, 5 logged (ROADMAP 13); `reviews/review-2026-11-01-v12.17.md`. **The cap:** the owner raised it to 10 for
  this PR during round 4, then withdrew that the same minute: GitHub Codex is more accurate (it can call the code), it
  saves tokens, and its findings live on GitHub instead of in the agent's context. So 5 rounds, then GitHub Codex.
- **GitHub Codex on PR #92 (the babysit cycle):** 15 reviews with findings, 17 P2s in all (no P1), every one real and
  fixed in 15 `fix: address Codex review —` commits (`cc19e40` … `f5e2f52`), each with a gate. Codex reported clean on
  `813659c`, `7f42a20`, `a85e501` and `16a610e`, and each time the confirming `@codex review` (the owner's rule) found
  one more P2: the confirming reviews caught 4 findings. `4f33990` was clean twice; the live A/B after it found
  `c88ed1c`'s flake. Seven replies were "Something went wrong"; each was re-triggered. Final: clean twice on
  `a17413c` (after a re-trigger, then the confirming review). The docs push (`63d7f88`) drew an automatic review that
  found one more: a fenced block inside a blockquote vanished from Summary's inventory (`7bf5a3d`, gate C5; Chromium
  `check-feature-gaps` and `npm test` 560/560 on it), clean twice. The next docs push (`ebab086`) drew one more: an open
  gallery did not redraw when the index loaded or refreshed, so Tools opened early kept "No images" (`f5e2f52`, gate
  C13; Chromium `check-feature-gaps`, `check-gemini-history`, `check-index-adapters` and `npm test` 560/560 on it).
  Final: clean twice on `f5e2f52`. **Docs pushes draw automatic reviews too**, and both of these found real code
  defects.
- **The pre-approved final run** on `8a4b5a5` [Playwright, headless, page realm, this Mac, 20:23–21:47]: `npm test`
  560/560 on Chromium, Firefox and WebKit (WebKit's four known local jump entries did not fail this time). Probes:
  Chromium all 15 green; Firefox all but J15 (`check-ix-jumps`, the known race, TROUBLESHOOTING) and U10
  (`check-usage-state`, the known Firefox `TimeoutError` on this Mac); WebKit all but C8, a defect of the probe's
  own (its router aborted the page's `blob:` URLs, which Playwright's WebKit routes there), fixed in the next commit and
  rerun green on WebKit (`check-feature-gaps`, 189.6 s). The run took about 84 minutes, not the 30–40 estimated.
  **No three-engine run covers the 17 code and probe commits after `8a4b5a5`** (`d0bda17`, the babysit fixes, `c88ed1c`): each was
  checked with its gate and the related probes on Chromium. On `a17413c` [Playwright, headless, page realm, this Mac,
  2026-11-02]: `npm test` on Chromium 560/560 (26 platform entries); every probe on Chromium: all 15 passed (`check-feature-gaps` 270.1 s). On `7bf5a3d`: `check-feature-gaps` all
  passed and `npm test` 560/560, both Chromium. On `f5e2f52`: `check-feature-gaps`, `check-gemini-history`, `check-index-adapters` and `npm test` 560/560, Chromium.
  **Neither `7bf5a3d` nor `f5e2f52` was reinstalled live**; the final A/B below ran on `a17413c`. They change only
  Summary's parsing of fences inside blockquotes and when an open gallery redraws.
- **Final A/B, live** [Chrome + Tampermonkey, the owner's profile, visible tab, 2026-11-02 UTC; the agent's check,
  not acceptance; DEC-031]: 12.16 installed by Tampermonkey's Downgrade, then the Codex-reviewed build. On 12.16:
  ChatGPT Search for A1's word found nothing and Q15 from a fresh load toasted; Perplexity Search for A1's word found
  nothing, the last answer read A#18, the gallery 0; Claude's 7 gallery cards read "Upload". On `4f33990` the A/B found
  one more failure, Q15 toasting 1 of 2, fixed in `c88ed1c` (above). On the final `a17413c` (Reinstall, served build
  `eb2a0b7c…`): ChatGPT Q15 from a fresh load landed (row 14, 15.1 s), "winners" → A#1, Summary 98 (49/49) with 65
  code blocks and 42 files, the export 98 (49/49) "complete" with no notes; Perplexity "manifest" → A#1 and it landed,
  "streams" → A#12, no "Finished", Summary 24 (12/12), 6 named placeholders and 0 S3 images; Claude's gallery Q#106 …
  Q#139 with page thumbnails, A#147 from the top at row 293, 0 px; Gemini the note while partial, a test bookmark
  "Q#…" then "Q#32" after loading and 8 s at the top. Test bookmarks and exports deleted.

---

## [12.16 — Claude's Latest-Question Jump Lands, Claude's Context Meter by Model, Gemini's History Note] — 2026-10-31

**Branch:** `fix/v12.16-claude-jump-meter-gemini` | **PR:** #90 | **Merged** 2026-11-01 as `a9ecb14` on the owner's
explicit OK, before their acceptance on Safari + Userscripts, Chrome + Tampermonkey and Firefox + Tampermonkey (a
waiver: every step is still owed on the merged build, DEC-047, DEC-031)

One combined PR in three parts, from the owner's spec (2026-10-31). Grok is out of scope (its own PR).

### Problem

- **Claude, the latest question** (TROUBLESHOOTING, the entry this fixes): from the top, Navigate → the latest
  question or its bookmark usually missed it. Re-measured 2026-10-31 [Chrome + Tampermonkey, the owner's profile,
  visible tab, chat `3d7b6dc1`, 140 questions on its active path]: v12.15 missed Q140 3 of 3, ending 285,576 px,
  98,987 px and 875 px from the view.
- **Claude's context meter** assumed 200K for every chat: the long chat read 100%, "~353.6K / 200K tokens (est.)".
- **Gemini** shows a chat's latest turns and loads older ones as the view reaches the top. Navigate listed only what
  was loaded and said nothing; the behaviour past 10 turns had never been measured (July: n≤10 only).

### Root cause [measured live, Chrome + Tampermonkey page realm, the owner's profile, 2026-10-31; code]

- **Jump (part A).** Claude keeps its latest rows mounted at every scroll position, so the latest question took the
  mounted fast path: one smooth `scrollIntoView` across ~200,000 px that nothing checked, while estimated row heights
  were replaced by measured ones under it.
- **Meter (part B).** `CTX_LIMITS.claude` was a fixed 200000. The conversation JSON the index already downloads names
  the chat's model (top-level `model`: 60 of 60 conversations), and claude.ai's windows differ by model: 1M, 500K or
  200K (Anthropic's help center, article 8606394, updated 2026-10-30, paid plans).
- **Gemini (part C).** Gemini pages history in 10 turns at a time and keeps every turn (32-question chat: 10 → 20 →
  30 → 32, all still mounted at the bottom; no virtualizer; `scrollTop` re-anchored on each load). Nothing in the DOM
  marks that older history exists.

### Fix

- **A (DEC-055):** `ciLandFar` lands a far mounted Claude target through `ixLandOn` (instant writes, re-located by the
  route's own resolver, within 8 px or 4 writes), from Navigate, both bookmark kinds and Search's mounted answer; near
  targets glide as before; every call on Claude supersedes an older landing, and so does a direct glide (Summary, the
  gallery, a plain message scroll).
- **B (DEC-056):** the turn dots on Claude take their colour from the meter (the owner's request: no red dots under a
  meter at a third); `_ciModel` from the conversation JSON → `CLAUDE_CTX_BY_MODEL` (sourced in the code); an unknown
  model reads 200K and the meter says "limit assumed"; the limit prints as "1M" / "500K"; `#acn-ctx-pct` carries
  `data-acn-ctx-limit`, `-limit-source`, `-model`; one console line per change.
- **C (DEC-057):** a tracker infers when a Gemini chat's start is loaded (a first page under 10, a load above the
  first turn under 10, or 8 s at the top with nothing loading); until then Navigate shows "↑ Older messages are not
  loaded yet — scroll to the top of the chat to load them" (`data-acn-history="partial"`, en + ko). Jumps unchanged
  at first; the final live check found the glide failing on turns not yet rendered (Q32 from the top missed 2 of 4 on
  `e252bd4`: 6,139 px below the view on the first jump after paging in, then 4,240 px below on one of three
  consecutive runs), so a far loaded question now lands through `ixLandOn` too (`gmLandFar`, the core shared with
  part A).

### Verification

- **Gates** [Playwright page realm, headless, this Mac; each [new] check fails on v12.15]:
  - `check-claude-far-jump` (part A, the Claude mock's new `tailAtEnd` knob): v12.15 failed F1, F2, F4 and F7 3 of 3 (it ends at the bottom with Q147 3,018 px above the view, the live shape; the glide animates in headless chromium, 68–86 frames, while `scrollHeight` shrinks); the build passed 3 of 3 on chromium and once each on firefox and webkit, and HEAD `f25e3e4`; mutants M1–M4 caught (no landing, one write, a kept element, the bookmark route alone reverted).
  - `check-ctx-limit` (part B): v12.15 9 checks failed; the build passes on chromium (twice), firefox and webkit, and
    on HEAD `f25e3e4`; mutants M1, M3, M4 caught, M2 (the `ciInvalidate` clear) not catchable by design.
  - `check-turn-counter` A3/A6 (the dots follow the meter, the owner's request): fail on v12.15 and on the mutant.
  - `check-gemini-history` H10 (the Gemini landing; the mock's `cv` model of content-visibility): fails on v12.15 and
    on the mutant, passes on chromium, firefox and webkit.
  - `check-gemini-history` (part C, new mock `gemini-history.html`): v12.15 5 checks failed (H2, H3, H4, H6, H6b);
    the build passes on chromium (twice), firefox and webkit, and on HEAD `f25e3e4`; mutants M1–M5 and M3b caught.
- **Review** (`reviews/review-2026-10-31-v12.16.md`): Tiers 1–2 in session (2 WARN fixed); Tier 3 `cli:codex`, 5
  rounds (the owner's cap), 9 verified findings fixed, 1 false positive, 1 accepted limitation; the round-5 fixes go
  to GitHub Codex.
- **The agent's live check before the PR** (Chrome + Tampermonkey, the owner's profile, visible tab, 2026-10-31;
  not owner acceptance): Navigate → Q140 from the top 3 of 3 and the Q#140 test bookmark 3 of 3 landed (deleted
  afterwards); the mid jumps (the settle loop, unchanged) still land, though not all fully, on `365d825` [1 run each]:
  Q70 from the top with the question's top 34 px above the view (2.5 s), Q100 from the bottom 7 px above (3.6 s), Q5
  from the bottom fully in view at 271 px (3.0 s), no toast on any; the meter 35%, "~353.6K / 1M", model
  `claude-opus-5`; a `claude-opus-4-7` chat 500K; the Gemini note at 10/20/30 loaded, gone at 32, right on 10-, 9- and 1-question chats.
- **The pre-approved final run** on `0b2454c` [Playwright, headless, page realm, this Mac, 2026-10-31]: `npm test`
  chromium 560/560, firefox 560/560, webkit 556/560 (the four known local mac WebKit entries, same questions and
  shape, `got null busySeen=true` at 1,459–1,704 ms with `raf10` 137–164 ms; the 120-row entry failed 12 of 60
  against a recorded 9–11). Every probe passed on all three engines, the three new ones included, except
  `check-ix-jumps` J15 on firefox and webkit: its known timing race (`resolved=10 toast=no err=0px`), which v12.15 also
  fails intermittently here (TROUBLESHOOTING, the J15 entry). `check-usage-state` U10 did not time out this time.
- **After the Gemini landing fix** (`095a66c`, same Mac): `npm test` chromium 560/560; every probe on chromium passed,
  J15 included this time; the three new gates passed on firefox and webkit too.
- **GitHub Codex** (PR #90): clean on the PR's opening head and on `e252bd4`; then, after the Gemini landing, two P2
  findings, both fixed (`61365d8`: a direct glide on Gemini supersedes a far landing; `5bcd18d`: a chat switch ends
  one), and clean twice on `5bcd18d`. `npm test` chromium 560/560 and the Gemini and far-jump gates after each fix.
- **The final live test** on `5bcd18d` (the agent's Chrome + Tampermonkey; not owner acceptance): DEC-031.

### Logged, not fixed (ROADMAP 12, 13, 14)

The estimate above the window on chats claude.ai has summarized; Gemini
bookmarks by the turn's id; an automatic "load full history" action (proposed); Export and Summary dropping unmounted
questions on ChatGPT and Perplexity; `run-answer-mutants` M14/M16 anchors; the i18n audit's ternary false positive;
DEC-031's waiver count; CLAUDE.md's line count; the jump section of `agent_docs/architecture.md`. And the PR #89 CI
flake (TROUBLESHOOTING, OPEN, beside J15).

### Docs follow-up (PR #91, 2026-11-01)

Docs only, no code change; from an audit of the session's transcript against the repo at `3b183c7`. Owner acceptance
is still owed on all three browsers.

- **TROUBLESHOOTING:** an entry for the Gemini far glide (found in the final A/B, fixed in `095a66c`, `61365d8`,
  `5bcd18d`).
- **The Q32 miss** corrected here, in DEC-031, DEC-057 and DOM-REFERENCE: the first miss was 6,139 px, not 4,240.
- **The mid jumps on `365d825`** recorded with their numbers (above), not as "unchanged".
- **DECISIONS:** DEC-055, DEC-056 and DEC-057 completed from the session (among them DEC-056's "four" 500K models,
  which are three: `claude-opus-4-8`, `claude-opus-4-7`, `claude-fable-5`).
- **Stale docs:** the turn dots (now coloured by the meter on Claude), the adapter contract, the i18n fallback's
  rationale (`|| 'English'` is unreachable), and the registry's entry count (12, not 14).
- **New lessons** in `agent_docs/conventions.md` and TESTING.md, the probes README's two gate rows and the review
  record's GitHub Codex count (6 reviews, not 5).
- **HANDOFF** rewritten for v12.16; v12.15's moved to `docs/handoffs/`.
- **The owner's decisions (2026-11-01), DEC-058:** the per-model context table stays; a meter feature that makes the
  model-dependent limit clear is planned after a live model-switch measurement; the next PRs are the feature gaps
  (priority), then that meter feature, then Grok; no release for v12.15 or v12.16 until every platform works on all
  supported browsers. The i18n fallback convention stays; CI's 30-minute cap is fine for now.
- **The Q62 CI flake** on `firefox on macos-latest` happened again on this PR's first run (TROUBLESHOOTING).
- **CLAUDE.md** (its own commit, approved by the owner): the line count, the exit-127 lesson and the mock-fidelity rule.

---

## [12.15 — One-Click Jumps on Perplexity and ChatGPT, Bookmarks by Message Id There, Claude Rows by Their data-turn-key] — 2026-10-25

**Branch:** `fix/v12.15-bookmarks-jumps-claude` | **PR:** #88 | **Merged** 2026-10-31 as `6baac2e` on the owner's
explicit OK, before their acceptance on Safari + Userscripts, Chrome + Tampermonkey and Firefox + Tampermonkey (a
waiver: every step is still owed on the merged build, DEC-047, DEC-031)

### Problem

- **Perplexity jumps** [measured, owner, v12.14, 2026-10-24]: on Safari + Userscripts a mid-conversation jump stops
  partway (from Q12, clicking Q5 stopped mid-answer 7) and takes 2–3 clicks; on Chrome + Tampermonkey, from the top,
  clicking Q2 goes to around Q3–Q6, and even a one-click landing often stops slightly above or below. Q1 always lands.
- **ChatGPT jumps** [measured, owner, Safari + Userscripts, v12.14]: a far jump sometimes lands near the target (on
  answer 14 instead of question 14); a second click lands.
- **ChatGPT and Perplexity bookmarks** [measured, owner, Safari + Userscripts, v12.14]: no answer flags on either site;
  question labels are on-screen positions (two different questions both read "Q4"; a 16-question thread shows only
  Q1–Q4); a jump to an off-screen question says "not currently rendered".
- **Claude** (TROUBLESHOOTING's two part C entries): "[ACN] index out of sync … refetching" while only scrolling
  [measured, owner, v12.12: 3 times on Firefox, 2 on Safari; Chrome page realm, v12.13: 3 times in one page load]; a
  regenerated or late answer no longer triggers a resync [code + measured, Chrome page realm, 2026-10-23]; and the
  question-identity risk, then inferred.

### Root cause [measured live, Chrome + Tampermonkey page realm, the owner's profile, v12.14, 2026-10-24; code]

- **Jumps (part B).** `ixJump` took "mounted" for "arrived" and ended with one smooth `scrollIntoView` that nothing
  checked. On Perplexity that glide was cut short 8 of 8 times (Q8 from the top ended 842 px above the window), where
  an instant scroll landed within 16 px 8 of 8. On ChatGPT it ended 8514 px off when older turns were prepended
  mid-glide (Q7 from the bottom: resolved correctly, then Q9 at the top).
- **Bookmarks off Claude (part A).** A bookmark was keyed by `contentHash(text, its place among the MOUNTED
  messages)`, labelled by that place, and jumped to only while mounted. `getAIMessages`' ChatGPT selectors matched 0
  nodes, so answers had no flag; Perplexity's `[class*="prose"]` matched 22 nodes, 19 of them nested, and drew 5 flags
  into one answer. Records were filed under origin + pathname, so ChatGPT's `/g/<project>/c/<id>` and `/c/<id>`, and
  `www.perplexity.ai` and `perplexity.ai`, split one conversation's bookmarks [code].
- **Claude identity (part C).** v12.14 matched rows to the conversation by text. In the 147-question chat that compare
  failed for 31 of 129 questions, 27 of them within the first 200 characters (blocks joined without whitespace, CSS
  list numbers). Meanwhile every `[data-index]` row carries its message's uuid on a descendant `[data-turn-key]`
  (294 of 294 rows, both senders) and its sender on `data-perf-row` (294 of 294), which DEC-023 recorded as absent in
  July (DEC-054 has both findings with their contexts).

### Fix

**Part B — jumps land instantly and verify (DEC-052; `2d29022`, `2e22c53`):**
- `ixLandOn` (new): release the pin, write `scrollTop` instantly, settle 350 ms, re-locate the target by identity,
  repeat until within 8 px of the intended position (clamped at the scroll ends) or 4 writes; at the cap, one console
  line, `[ACN] jump: alignment cap reached (4 writes), target N px from its intended position`. `block: 'center'`, or
  `'start'` for an element taller than 0.8 × the container.
- `ixJump` lands through it before calling back; a move that reverses direction halves the step from then on; "near"
  counts only entries within one viewport of the view (Perplexity keeps its latest entry mounted everywhere), and when
  nothing is near it waits at most two settles, then steps from the mounted entry nearest the view in px.
- The Perplexity adapter's `extent()`: an entry's box includes its answer slot.
- `orbScrollToQuestion`: an index-backed mounted target goes through `ixJump` when a scroll container exists; short
  threads keep v12.14's fast path. The callback no longer glides.

- **Found by the live check before the PR:** a Perplexity question whose bubble renders its markdown never matched
  its `query_str` (live, Chrome + Tampermonkey, 2026-10-25: Q10 of 12, a pasted README; the bubble shows an image as
  its alt text, where `_mdFlatten` leaves `!alt`, and a "Read more" button). Its jump stopped 862 px short 4 of 4
  times, its flags had no key, and a scan logged "index out of sync". `ixPplxTextKey` compares the full text on both
  sides without the markdown the bubble renders and without whitespace, on the bubble's text without its buttons;
  `locate`, `mounted`, `keyOf` and `ixPplxStillIndexed` use it (`989fe0a`). Measured on that thread, the bubble shows
  images and links as their alt text or label, and renders headings, tables and lists without their markers; the key
  drops those, plus fence and blockquote markers, emphasis (pairs, and single `*x*` / `_x_` where they open after a
  space or punctuation) and backticks. Every other character counts: the
  first version (`989fe0a`) compared letters and digits only, which read an edit from "10+2" to "10/2" as the indexed
  question (GitHub Codex on this PR), and `_mdFlatten` would delete every parenthesis ("(10+2)*3" as "10+2*3"); both
  fixed in review round 1 (`1a6de53`). Round 2: rendered single-marker italics (`*gravity*`) left an unchanged
  question stale (GitHub Codex); fixed in the round-2 commit.

**Part A — ChatGPT and Perplexity bookmarks by the messages' own ids (DEC-053; `59d4422`, `8b5b097`):**
- Keys: a ChatGPT question by its `data-turn-key`, an answer by the first id in its
  `data-chatgpt-search-message-ids`; a Perplexity question by its entry's `backend_uuid`, an answer by
  `backend_uuid + ':answer'`. One flag per message, matched exactly (type and key); a click acts only while the node
  still shows its key.
- Labels: "Q#n" is Navigate's number; answers read "Answer to Q#n" (v12.14's strings, Korean included). Jumps go
  through the index jump and land with `ixLandOn`.
- A ChatGPT message the index does not hold yet is saved by its page id and asks for one index refresh; a Perplexity
  one has no id yet, so nothing is saved and a toast says "This message is not in the index yet — try again in a
  moment" (English and Korean).
- Old positional records bind to a question only on proof (P1 ∧ P2 ∧ U); otherwise "Q#?" / "A#?", visible and
  deletable.
- One store key per conversation: `https://chatgpt.com/c/<id>` and `https://www.perplexity.ai/search/<id>`. Sets filed
  under the other URL forms merge in through `acnUpdateValue`. Claude's key is unchanged.

**Part C — Claude rows identified by their `data-turn-key` (DEC-054; `3bdaf87`, `6ba8e71`):**
- Question and answer rows take their identity from the row's one uuid key, cross-checked against the row's position
  where the position is trusted. Rows without a usable key keep v12.14's text and DEC-051 routes.
- Staleness reads the ids: `'k'` (the row's id is not on the path) and `'p'` (on it with no `stop_reason`, a late
  answer), both deferred while the row's `data-perf-row-streaming` is "true" (120 s cap); and `'x'` (a question row
  whose text changed under a key it kept, an edit in place; such a row gets no identity). The "index out of sync …
  refetching" line keeps its prefix and now ends with the signature kinds, e.g. `[k]`.
- Console: one `[ACN] turn keys: U of N mounted rows carry a usable data-turn-key, P of them on the fetched path` per
  index load; one line for the first row in a conversation that falls back to text, with the reason.
- Owner scope addition: `_bmProveQuestions` binds a hash-keyed Claude question record to its uuid on proof (its row's
  checked id, and its stored hash reproduced from that row).

### Verification

Every result below is from mocks, except the "Live, Chrome + Tampermonkey" item at the end: Playwright page realm, headless, this Mac (macOS), viewport 1280×720 for parts A and B, the userscript
inlined into the page with GM storage stubbed there (part A: a synchronous shim, the Tampermonkey shape), no real
userscript manager. None of the mock results is real-browser evidence. Each part was measured on its own build, in its own worktree, before integration. A check
labelled [new] fails on v12.14 (`64ee6fa`); a [guard] passes on both.
- **Part B, `probes/check-ix-jumps.js`** (new; 18 fixtures plus E, no page errors; each fixture makes one Navigate click
  and asserts where the target is once the view is still for 800 ms, with no "alignment cap reached" line):
  - this build: 19/19 on Chromium ×3, Firefox ×1, WebKit ×1;
  - v12.14, Chromium ×1: 14 fail, exactly the 14 [new] fixtures; J5, J14, K3, K4 and E pass;
  - the build before the review fix: J13 fails (a "not currently rendered" toast where v12.14 resolved the entry);
  - mutants, Chromium ×1 each: the review round's eight, six caught (the unbounded wait by J13, a lost target giving up
    and a single landing write by J9, tolerance −1 by 17 checks, an unclamped landing by J5 and K3, always centring
    by J14); two survive (the near filter's one-viewport margin; the fallback entry chosen by number instead of px).
  - `check-index-adapters` P13 now asserts the landing and is relabelled [guard] (it passes on v12.14).
- **Part A, `probes/check-ix-bookmarks.js`** (new; 56 checks, 55 [new], 1 [guard]):
  - this build: 56/56 on Chromium ×3, Firefox ×1, WebKit ×1;
  - v12.14, Chromium ×1: 55 fail, G2 [guard] passes;
  - mutants, Chromium ×1 each: 7 by the implementer, 6 by the reviewer and 7 in the fix round, each caught by a named
    check; among them a Perplexity key read from the raw entry position (P-K5), the legacy proof without U (P-K11a),
    the slot-place fallback without either guard (P-K14a, P-K14b), a refresh request never marked acted on (N1c), and
    both review fixes undone (G-K2c, N1d). Five of the reviewer's mutants that first survived now fail a check added
    in the fix round; one still survives, logged (ChatGPT's preference for the answer unit the index names, A-N3).
- **Part C, `probes/check-claude-turnkeys.js`** (new; 30 checks over 17 scenarios):
  - this build: 30/30 on Chromium ×3, Firefox ×1, WebKit ×1 (two probe processes at once, `-j 3`);
  - v12.14, Chromium ×1: 19 fail, all [new]; 11 pass, all [guard];
  - the build before the review fix: G17, G17b and G18 fail;
  - mutants, Chromium ×1 each: 9 by the implementer and 7 in the fix round, caught; three survive the full probe and
    are logged (the sender check in `ciRowIdPath`, the scheduled 1.5 s rescan, the id-keyed memo in
    `_ciQuestionPathNow`).
  - Key results: a sweep over multi-block questions makes 1 fetch and prints no "out of sync" line (v12.14: 3
    fetches); 13 of 13 multi-block flags carry their uuid (v12.14: 8 hashes); a regenerate resyncs exactly once, after
    the stream (v12.14: never); jumps to Q13 and Q28 resolve (v12.14: "not currently rendered").
- **Regression, each part's build, Chromium ×1:** `npm test` 560/560; `check-index-adapters`, `check-answer-bookmarks`
  (36/36) pass; `run-answer-mutants` 18 of 18 caught (part C). Part A also ran `check-ix-jumps` on its build.

- **The review pipeline on the integrated diff** (`reviews/review-2026-10-25-v12.15.md`): Tiers 1–3, Tier 3 (Codex
  CLI) at the owner's 5-round cap. Fixed (`500ced6`, `f5a036e`, `92dd6c8`), each with a check that fails without it
  except the last:
  - a ChatGPT save during the first index load now asks for a refresh, which is dropped only once a load holds every
    waiting key (N1e, N1g); a keyless Perplexity click then asks too;
  - `ixLandOn`'s cap with the target outside the scroller's content box reports `'cap-out'` and toasts, instead of
    success (J15);
  - a flag clicked after the URL moved to another chat saves nothing and draws no fresh flag (N1f, two clicks);
  - G17 and G17b allow at most 2 resyncs;
  - the answer jump's 350 ms retry stops on a user scroll (ungated: a trusted wheel in that window cannot be timed
    from the probe).
- CI: the job timeout is 30 minutes (the Ubuntu jobs took 13m42s–13m59s in run 40148788240, before the three new
  probes).
- **Integrated build, final run** (`2ef0d80`, macOS arm64, local, 2026-10-25, Playwright page realm, headless, one run
  per engine):
  - `npm test`: Chromium 560/560, Firefox 560/560, WebKit 556/560. WebKit's 4 are the known local jump entries
    (TROUBLESHOOTING, "OPEN — Local mac WebKit").
  - `check-ix-jumps` 20/20, `check-ix-bookmarks` 59/59, `check-claude-turnkeys` 30/30, `check-answer-bookmarks`
    36/36 and `check-index-adapters` 26/26 on all three engines.
  - The other probes pass on all three engines, except `check-usage-state` U10 on Firefox, the known timeout.

- **J16, J16b, J17, J17b and J17c** (`check-ix-jumps`, the text fix). J16 is a question whose bubble renders images,
  a link, a heading, a table with bold text, a list, italics (`*x*` and `_x_`) and a "Read more" button; J16b checks
  that it reads as indexed; J17, J17b and J17c are in-place edits where only an operator, only the parentheses or only
  the multiplication stars changed, which must read as stale.
  All pass on Chromium, Firefox and WebKit. J16 and J16b fail on `2ef0d80` and on v12.14; J17 passes on `2ef0d80`
  and J17b fails there (its `_mdFlatten` compare already deleted parentheses); both fail on v12.14 (no ids there);
  `989fe0a` (letters and digits) fails all four. Mutants (chromium, 1 run each), each failing a check: reverting any one of the four
  call sites, keeping the button's text, dropping any one markdown rule, or running the key through `_mdFlatten`.
  Live, the final key was also computed in the page realm for all 12 questions of the thread: 12 of 12 match their
  `query_str`.
  After the review fix, Chromium ×1: `npm test` 560/560, every probe passes (`check-ix-jumps` 24/24, 25/25 after round 2); J16 to J17c
  pass on Firefox and WebKit.
- **Live, Chrome + Tampermonkey** (the owner's real profile, visible tab, 2026-10-25; installed through Tampermonkey
  from a local build; test bookmarks created for the check and deleted afterwards; the owner's own bookmarks only
  read). One run of each:
  - **ChatGPT, the 24-question project chat** (on `2ef0d80`; the text fix touches only the Perplexity adapter):
    1. Question labels Q#2, Q#9, Q#16, Q#23: the real numbers, distinct.
    2. Answer flags on all 24 turns over a top-to-bottom scroll (109 steps), one per answer and one per question;
       "Answer to Q#5", "Q#12", "Q#20", "Q#24", correct and distinct; their jumps land.
    3. 13 one-click Navigate jumps and 8 bookmark jumps from the opposite end: all with the target in view; no
       alignment-cap line. The same 8 bookmarks were listed after a reload through `/c/<id>`.
  - **Perplexity, the 12-question thread:** on `2ef0d80`, Q10 failed as above (11 of 12 landed). On the fixed build (`989fe0a`):
    1. Q#2, Q#6, Q#10, Q#12: correct and distinct.
    2. All 12 answers and 12 questions flagged with a key, never two flags on one node; "Answer to Q#1", "Q#5", "Q#9",
       "Q#11", correct and distinct; their jumps land.
    3. 12 of 12 Navigate jumps and 8 of 8 bookmark jumps from the opposite end landed in one click (Q10 4 of 4); no
       alignment-cap or out-of-sync line. The same 8 were listed at the bare `perplexity.ai` address.
  - **Claude, the 147-question chat** (`989fe0a`):
    4. The existing bookmarks read Q#147 and "Answer to Q#147". Scrolling from the bottom to the top in 202 steps of
       1.5 views (rows 293 → 0, 120 s) printed no `[ACN]` line at all (the console channel checked live); the load
       printed `turn keys: 3 of 3 mounted rows carry a usable data-turn-key, 3 of them on the fetched path`. Test
       bookmarks on Q20 and on Q60's answer jumped onto their rows from the opposite ends; Navigate to Q100 and Q140
       from the top and Q5 from the bottom landed.
    - **Pre-existing, logged:** from the top, a jump to Q147 itself (Navigate or the bookmark Q#147) usually ends at
      the bottom, 1,136 px past the question, on 12.15 and on v12.14 alike (TROUBLESHOOTING, OPEN).
  - **Retest on the final build `12ad0a6`** (after the Codex cycle; reinstalled through Tampermonkey; same context):
    - ChatGPT: 8 of 8 Navigate jumps from the opposite end; all 24 turns flagged once each (85 steps); bookmarks
      Q#5, Q#19, "Answer to Q#10", "Q#22", all 4 jumps landed from the opposite end.
    - Perplexity: 12 of 12 Navigate jumps from the opposite end (Q10 included); all 12 questions and 12 answers
      flagged with a key; bookmarks Q#10, Q#3, "Answer to Q#6", "Q#12", all 4 jumps landed; no out-of-sync line.
    - Claude: the existing Q#147 and "Answer to Q#147" read right; a 202-step bottom-to-top sweep printed no
      "index out of sync" line; Navigate Q30 from the bottom and "Answer to Q#147" from the top landed.
    - Test bookmarks deleted afterwards.

### Owner acceptance

Owed, on all three browsers: the PR merged before any step was reported (a waiver, recorded in DEC-031). Results go
in DEC-031 as reported. The steps are on the PR:
https://github.com/JoonJ14/ai-conversation-navigator/pull/88#issuecomment-6399417237.

### Merge and CI

- **GitHub Codex:** three rounds, then the confirming one. Round 1 found the letters-and-digits Perplexity compare
  (fixed in `1a6de53`); round 2, rendered single-marker italics (fixed in `12ad0a6`); rounds 3 and 4 were clean on
  `12ad0a6`.
- **CI** (run 40214646346, on `258c5c4`; its userscript is the merged one): attempt 1 went 8 of 9. `firefox on
  ubuntu-latest` failed one check after 16m15s, `check-ix-jumps` J15 (`resolved=10 toast=no inView=true err=0px`):
  the fixture's 1 ms pin lost a timing race, so the jump truly landed (TROUBLESHOOTING, OPEN). At the owner's request the
  failed job was re-run; attempt 2 passed in 21m43s, 9 of 9. CI is not real-browser evidence.
- **Merged** 2026-10-31 as `6baac2e`, a merge commit, on the owner's explicit OK; no check was overridden.

### Also in this PR (docs and repo)

- The three new probes are in `npm run test:probes` and in CI's Ubuntu matrix, after `check-answer-bookmarks`.
- DEC-023 gains the October `data-turn-key` finding beside its July one, both with their contexts (DEC-054);
  DOM-REFERENCE's July "no message uuid in the DOM" line is corrected the same way.
- TROUBLESHOOTING: the two Claude part C entries are marked fixed on mocks, live acceptance pending, and the
  question-identity risk is recorded as observed live; a new entry covers the ChatGPT and Perplexity jumps and
  bookmarks.
- ROADMAP 13 and 14 log what this PR left out of scope.

---

## [12.14 — Claude Answer Bookmarks: Flags in Project Chats, "Answer to Q#n", Jumps That Land] — 2026-10-24

**Branch:** `fix/claude-answer-bookmarks` | **PR:** #86 | **Merged** on the owner's call after their real-browser
acceptance: steps 1–3 PASS on Safari, Chrome and Firefox; Chrome's and Firefox's steps 4–5 not reported (a partial
waiver, DEC-031)

### Problem

The owner, v12.12 and v12.13, Safari + Userscripts, Chrome + Tampermonkey and Firefox + Tampermonkey [measured,
owner, 2026-10-23/24]: no answer flags at all in long chats; elsewhere answer bookmarks labelled by their position on
screen ("answer 1, 1, 1"); a jump to an answer off screen failed. Question bookmarks were right.

### Root cause [measured, Chrome page realm, the owner's profile, 2026-10-23/24; code]

- `getAIMessages` stops at the first selector that matches anything in the document, and `.font-claude-response`
  now matches only the project's name link in a hidden side panel. In a project chat, every one of the owner's chats
  with 12+ questions, no real answer (`[data-testid="assistant-message"]`) was found.
- An answer got a uuid only if its rendered text equalled its payload text, and rendered answers open with an
  activity line the payload lacks. So answers were keyed by a text hash, labelled by mounted position, and never
  reached the index jump.
- The console's "all records carry a uuid" skipped exactly these records; one of two identical answers' flags lit,
  and its click deleted, the other's bookmark.

### Fix (DEC-051)

- Answers are found inside the feed's rows only (`ciAnswerNodeInRow`) and placed on their path entry from the rows
  around them, never from text (`ciAnswerMap`). `getAIMessages`, `ciMessageNodeWithin` and the staleness check are
  unchanged, so answer refetching does not come back.
- An answer bookmark keys to the message uuid and reads **"Answer to Q#n"**, the question it follows (Korean
  "Q#n에 대한 답변"); "A#?" when it cannot be bound; "Answer (no question)" when the nearest question above it is
  not one Navigate lists. The export uses the same labels.
- Answer bookmarks made by v12.12/v12.13 bind on proof only (their row, and their text reproducing their hash);
  otherwise "A#?", deletable. Clicking it gives a toast that it cannot be matched, or "not currently rendered" while
  the row it was made on is off screen, since it may still bind there. A record made on the project link never
  binds.
- A bookmark on an answer the index fetched mid-stream asks for one refetch through the scan's own refetch path,
  under its cooldown, and binds when it lands.
- The status line counts every record without a uuid; a Claude answer's flag matches only its own message, and a
  click acts only if the flag's node still shows the answer it was drawn for (Claude recycles message nodes).

### Verification

Measured in Playwright's page realm, headless, this Mac, on the virtualizing mock with October's markup (the
`assistant-message` node, an activity line, the hidden project link), storage and the conversation request stubbed.
- **`probes/check-answer-bookmarks.js` A1–A36** (new). v12.13 fails A2–A5, A9–A21, A24 and A27–A36; A1, A6–A8,
  A22, A23 and A26 are guards; A25 is a control (the July markup's answers refetch, on both builds). The seeds are records v12.13
  itself made (`--mint-seeds`).
- **Eighteen targeted mutants** (`probes/run-answer-mutants.js`), each caught by its named check once the unmutated
  build passes every check, among them a finder that
  takes the first match in the document (A9, A10), a label that counts answers (A4), proof without the row or the
  hash (A16), the twin rule reverted (A18), no refresh for a mid-stream answer (A24), a second record bound instead
  of removed (A27), rows placed by the stop_reason predicate alone (A28), a click acting for a recycled node's old
  answer (A29, A31), and `ciMessageNodeWithin` reading answers (A6: a refetch while scrolling).
- **The final build** (the userscript at `dbf1925`), one local run, macOS arm64, about 23 minutes:
  - `npm test` on Chromium: 560/560.
  - Every probe passes on its default engine (`check-gm-storage` 32/32; `check-usage-state` on Firefox passed U10
    this time).
  - `check-answer-bookmarks` 36/36 on Chromium, Firefox and WebKit.
    - WebKit's first run failed A36 only, with "headings null": the probe read the export by intercepting the
      download link's click and fetching its blob URL, and got no file. Which step failed (the click interception,
      the blob fetch or the 3 s timeout) was not found, because the old capture recorded no reason. A36 had not run
      on WebKit before: the earlier WebKit pass predates A34–A36.
    - The probe now reads the Blob the export builds (`ecdfb45`). After that fix, WebKit reran the full probe
      (36/36), and Chromium and Firefox reran R1, the run that holds A36.
    - v12.13 still fails A36, with headings `["A#2","A#3","A#3","Q#5"]`.
  - The 18 mutants are each caught after the unmutated build passes every check. That battery ran on the probe from
    before `ecdfb45`; the fix touches only A36's capture, which no mutant names.

### Owner acceptance [measured, owner, real browsers, 2026-10-24]

Safari + Userscripts, Chrome + Tampermonkey and Firefox + Tampermonkey, project and non-project chats: every answer
shows a flag on hover, bookmarks read "Answer to Q#n" ("Answer to Q#79", "Answer to Q#76" on Safari's 147-question
chat), and a jump from far away lands. On Safari the old answer bookmarks in the 147-question project chat all showed
"A#?" (the owner deleted and re-made them), and one in a 4-question non-project chat bound by proof to "Answer to Q#4".
Chrome's and Firefox's steps 4–5 were not reported; the optional console and newest-answer steps were not run. Itemized:
DEC-031.

### Review

All three tiers plus an adversarial workflow (`reviews/review-2026-10-24-answer-bookmarks.md`): the adversarial pass
(8 agents) confirmed 16 of 18 findings; Codex CLI ran 8 rounds and 2 post-fix validations, 39 findings, 38 real,
approved in rounds 7 and 8.

What review found and the gate now covers:
- a click acting for a recycled node's old answer (A29–A32);
- a duplicate decided on a stale copy (A27, in one tab);
- the proof pass blind to another tab's record (A33).

Fixed, but with no check that fails without them (DEC-051, Gates):
- a repeated prompt matching an OLD question (a row past the snapshot is never evidence);
- a jump landing on a question;
- the refresh kept after its bookmark is removed;
- `ciInvalidate`'s resets.

GitHub Codex afterwards: 2 rounds, 0 findings.

### Also in this PR (docs and repo)

- DOM-REFERENCE records October 2026's answer, row and project-link markup, and corrects the "294/295 conflict": the
  July record is conversation `b3c603a4`, whose only non-rendering entry sits at path 199 (not a leading one), while the
  October 147-question chat (`65dfa4f2`) is a different conversation with 294 entries.
- Bookmarks are keyed by the page address, and Claude serves every chat at `/chat/<id>`, in a project or not
  [measured, Chrome, 2026-10-24], so moving a chat keeps its bookmarks (docs/BOOKMARKS.md).
- Three lessons in agent_docs/conventions.md (a mock helper must confirm after the mock settles; preconditions describe
  the fixture; a DOM count is not what the user sees).
- The eleven merged remote branches of PRs #75–#85 were deleted at the owner's request (HANDOFF §E).
- ROADMAP 14 holds the planned third PR (the question-side refetch, dead regenerate detection, the question-identity
  risk) and the logged-not-fixed list; ROADMAP 13 gains ChatGPT and Perplexity answer bookmarks.

---

## [12.13 — Cross-Tab Saves: A Second Tab No Longer Erases What Another Tab Saved] — 2026-10-24

**Branch:** `fix/cross-tab-storage` | **PR:** #85 | **Merged:** 2026-10-24 as `b96ec7b`, on the owner's call, with
step 1 of the real-browser acceptance passed on all three browsers and steps 2–7 not reported (a waiver, DEC-031). C0
passed on all three managers. **CLAUDE.md** (`ce7af86`, owner-approved): the storage line names `acnUpdateValue` and
says a key holding a collection saves through it, never `acnSetValue`

### Problem

The owner's two-tab test on Safari + Userscripts, v12.12 [measured, owner, 2026-10-24]: both tabs loaded, on
different conversations; a question bookmarked in tab A, a different one in tab B; tab A reloaded: **tab A's bookmark
was gone.** v12.12 had logged two tabs as "last-write-wins per key", a known limit.

### Root cause [code]

Every bookmark of every conversation is one GM value. On Safari the six GM keys are read once at startup (DEC-049),
and each save wrote that startup copy, plus its one change, back: a tab erased whatever any other tab had saved since
it loaded, in any conversation. Saved commands, button positions and the context cache had the same shape. On every
runtime, a stored bookmark value that did not parse was read as empty, and the next save wrote one bookmark over it.

### Fix

- **`acnUpdateValue`** (DEC-050): a save of a collection applies one change to the value as it is stored at the save.
  Bookmarks merge by record id (an update never revives a record another tab deleted; Clear all removes the records
  the panel drew), commands by id (two tabs creating one name keep both: `name-2`), button positions by platform,
  the context cache by conversation. `acn-settings` and the org cache stay last-write-wins (the owner's call).
- **Tampermonkey:** the save path itself is unchanged. Each save already read with `GM_getValue` right before its
  `GM_setValue`, with no copy in between [code], and `GM_getValue` sees another open tab's write (C0, below). Four
  things change on it, as on Safari:
  - the refusal of an unreadable value (below);
  - Clear all removes the records the panel drew, by id. v12.12 cleared every stored record of the conversation,
    including one another tab had added;
  - a save that throws logs once;
  - command ids carry a random part.
- **Safari:** the change shows on the page at once; then, one step at a time per key, the script re-reads with
  `GM.getValue`, applies every change not yet stored and writes. A failed step's changes go out with the next save; a
  step with no answer in 5 s is abandoned the same way and logged once. When a write brings in another tab's changes,
  the bookmark flags, the open Bookmarks panel and the /Commands list redraw (`acnWatch`).
- **An unreadable stored value is never saved over,** on every runtime: one console line and a toast ("Not saved:
  the stored data could not be read") per key per page; the bookmark flag does not turn on, and the command form
  shows the error.
- **C0** (`probes/cross-tab-gm-check.user.js`): an owner-run measurement, scratch keys only. The fix holds on a
  manager only if a read in one tab returns what another open tab wrote since it loaded. **PASS on all three**
  [measured, owner, 2026-10-24]: Safari + Userscripts 4.8.6, Chrome + Tampermonkey 5.5.1, Firefox + Tampermonkey
  5.5.0 (DEC-050 has the lines).
- **Residual limits, recorded in DEC-050:** no atomic compare-and-swap across tabs (the window shrinks to one
  read-then-write round trip, from the tab's whole life; accepted by the owner); a migration's whole-record update; an abandoned write
  landing late; a save less than one round trip before a reload; no in-UI recovery from an unreadable value (accepted
  by the owner; a "reset, keeping a backup copy" action is logged, ROADMAP 0d); on Safari a refusal found only at
  write time, after the page showed the change; a command's use counted twice after its page's marker was trimmed
  (`usageCount` is never read; accepted by the owner); a stored `null` on Safari read as missing (kept on purpose); a
  command edited after another tab deleted it reports success.

### Verification

Measured in Playwright's page realm, headless, this Mac, with both storage APIs stubbed. Not any manager's storage.
- **`probes/check-gm-storage.js` G7–G32** (new; G1–G6 unchanged). v12.12 fails G7, G8, G9, G11, G12, G14–G18, G22,
  G25, G26, G29 and G30; G10, G13, G19–G21, G23, G24, G27, G28, G31 and G32 are guards. The first build of this PR (`698e27f`) fails
  G15, G16, G19–G22 and G28, the round-1 fix (`633a14c`) fails G23 and G25, the round-2 fix (`eff22e7`) fails G26 and G27, and the
  round-4 build (`a9bf93a`) fails G29, the round-6 build (`b524cdb`) fails G30, the PR's first head (`c4d1ec4`) fails
  G31 and G32 (GitHub Codex), and a 20-id window (`e69d5da`) fails G32, all found in review; a build whose save steps can overlap fails G13.
- **Review:** three tiers (Tier 1 and 2 in session, Tier 3 Codex CLI) plus an adversarial workflow:
  `reviews/review-2026-10-24-cross-tab.md`.
- **The three-engine run** (`c4d1ec4`, before the two command-count fixes `e69d5da` and `23805a8`), one local run,
  macOS arm64, about 36 minutes:
  - `npm test`: Chromium 560/560, Firefox 560/560, WebKit 556/560. WebKit's 4 are the known local jump entries
    (TROUBLESHOOTING, "OPEN — Local mac WebKit"), each giving up at about 1.46 s as recorded there.
  - All seven probes pass on all three engines, except `check-usage-state` U10 on Firefox, the known timeout
    (TROUBLESHOOTING); U11, U11b and U12 passed before it. `check-gm-storage`: 30 of 30 on each engine.
- **The final build** (`23805a8`; the commits after it are docs only), one local run: `npm test` on Chromium
  560/560; the probes pass, `check-gm-storage` 32 of 32 on Chromium, except the known Firefox U10 timeout. CI's nine
  jobs pass. The owner skipped a second local three-engine run (2026-10-24): CI covered the last change, and real
  browsers are the gate.
- **Owner acceptance** [measured, owner, 2026-10-24]: step 1, the two-tab test, PASS on Safari, Chrome and Firefox;
  steps 2–7 not reported (DEC-031).

---

## [12.12 — Safari Parity: Plan Usage and Everything Kept in GM Storage] — 2026-10-23

**Branch:** `fix/safari-parity` | **PR:** #82 | **Merged:** `2b7e8d1`, before the owner's real-browser
acceptance, on the owner's call (a waiver, DEC-031)

### Problem

On Safari + Userscripts, two things never worked:
- **The Plan usage panel read "Usage data unavailable"** (owner, v12.10 and v12.11). It asked only through
  `GM_xmlhttpRequest`, which Userscripts sends without the claude.ai session (v12.9).
- **Nothing kept in GM storage was stored.** Bookmarks and saved commands vanished on reload, button positions
  reset, and the language and platform toggles could not change, so the panels stayed in English.

### Root cause

- **Usage [code]:** `fetchClaudeUsage` was left off v12.9's transport ladder on purpose: it carries v12.8's
  ordering rules (DEC-044), and v12.9's spec was index-only.
- **Storage:** Userscripts provides no synchronous `GM_getValue` / `GM_setValue` at all, and every call site was
  try/caught, so each failed silently. Measured by the owner's B0 probe (Safari, Userscripts 4.8.6): `typeof` both
  `'undefined'`, while the async `GM.getValue` / `GM.setValue` work and persist across reloads. The same probe
  measured the content-world `fetch` of the usage endpoint at 200, `application/json`.

### Fix

- **Usage:** both requests go through `ciLadderGet`, so a refused or missing transport hands them to the other
  one. DEC-044's rules are kept: one caller, the flag cleared before the call, asymmetric supersession, the silent
  stale-org drop on every answer, and no timeout shorter than U4's window (the ladder's is 45 s). The ladder
  itself is unchanged. **One change on every browser [code]:** the GM request had no timeout, so a request that
  never answered left the panel at "loading" forever. Now it ends as "Usage data unavailable" after 45 s, and a
  manager that never calls back at all hands the request to `fetch` after 50 s (the ladder's watchdog).
- **The exact-origin guard for usage:** `maybeRefreshUsage` runs only on `https://claude.ai` exactly, as the
  index does. The SSE half of that gap stays open (ROADMAP 0d).
- **Storage:** `acnGetValue` / `acnSetValue` for the six GM keys. With the synchronous functions present
  (Tampermonkey) they are called exactly as before. Without them, the script first loads the six keys through
  `GM.getValue`, then runs with them in memory; writes update memory at once and persist with `GM.setValue`.
  `@grant GM.getValue` and `GM.setValue` added. No migration: nothing was ever stored on Safari.
- **A failed or slow load** (over 2 s) runs on defaults, logs once, and saves nothing for that page, because each
  key holds a whole collection and a save would replace what is stored (owner's decision).
- **Known limit:** two tabs are last-write-wins per key, as with `GM_setValue` (ROADMAP 0d). Within one page, a
  write that finishes after a newer write of the same key rewrites the newest, so a write landing out of order
  cannot leave an older value stored.
- **A pre-existing race, in code this release rewrote:** with no `lastActiveOrg` cookie, a late org-list answer
  could start a request for its org and push a later request's answer out. A later request now supersedes a
  pending org list.

### Verification

Measured in Playwright's page realm, headless, this Mac. Not any manager's real storage or transport.
- **`check-usage-state` U11** (gmxhr refused, fetch answers: bars), **U11b** (the same with no `lastActiveOrg`
  cookie, so the org list comes through fetch too) and **U12** (a look-alike host: no usage request on either
  transport). All three fail on v12.11 (U11b run on Chromium; U11 and U12 on Chromium and Firefox) and pass on
  v12.12 on all three engines. The probe's GM stub now
  reports every HTTP status through `onload`, as a real manager does.
- **`probes/check-gm-storage.js`** (new; in `npm run test:probes` and CI's ubuntu jobs on all three engines):
  - G1: a bookmark survives a reload with only the async API;
  - G2: a language change does too;
  - G3: with both APIs present, both survive through the sync functions and `GM.*` is never called;
  - G4: a `GM.getValue` that never answers still brings the UI up at the 2 s bound, logs once, and writes nothing;
  - G5: a rejecting `GM.setValue` is logged once, with no page error;
  - G6: two writes of one key landing out of order leave the newer value stored.
  v12.11 fails G1, G2, G4 and G5 (G1–G5 run on Chromium, before G6 existed; G6 was not run on v12.11); v12.12
  passes all six on all three engines. G3 passes on both,
  as the unchanged path should. Single mutants of v12.12: no rewrite fails G6 only, and a 1.5 s bound fails G4
  only.
- **The final build** (`e87aa27`; the commits after it are docs only), one local run, macOS arm64:
  - `npm test`: Chromium 560/560, Firefox 560/560, WebKit 556/560. WebKit's 4 are the known local jump entries
    (TROUBLESHOOTING, "OPEN — Local mac WebKit"), in a run whose frames were about twice as slow as that record's.
  - All seven probes pass on all three engines, except `check-usage-state` U10 on Firefox, the known timeout
    (TROUBLESHOOTING). U11, U11b and U12 passed before it.
  - CI: all 9 jobs green on `5af4d79`. Not real-browser evidence.
- **Review** (`reviews/review-2026-10-23-safari-parity.md`): Tiers 1 and 2 in session found 2 issues, both fixed.
  The Codex CLI's Tier 3 raised 10 findings over two rounds and a post-fix pass: 8 fixed, 1 logged and 1 recorded
  as ungated. GitHub Codex then reviewed `5af4d79` twice, on opening and on a manual `@codex review`, with no
  findings: 0 rounds.

**Owner acceptance on Safari + Userscripts, Chrome + Tampermonkey and Firefox + Tampermonkey** (PR checklist):
results in DEC-031.

---

## [12.11 — The Turn-Counter Dots Show the Real Count] — 2026-10-23

**Branch:** `fix/turn-counter-dots` | **PR:** #81 | **Merged:** `9a0fc7d`, after the owner's acceptance on all
three browsers (DEC-031)

### Problem

On real Safari + Userscripts, Claude's turn-counter dots froze at a stale count: none, or 1–4 (the mounted
window) instead of the conversation's real count, on conversations of 21 to 144 questions. It happened almost
always when arriving via the sidebar, and sometimes on a hard reload (owner, v12.10). Not a v12.10 regression.

### Root cause [code]

- `orbOnScanComplete()` drew the panel, dots included, **before** it called `updateTurnCounter()`, so the dots
  always showed the previous scan's count.
- `orbPopulateNavigate()` returned early on an unchanged list, and on an empty one, without redrawing the dots.
  So after the scan in which the index landed they were never redrawn, and a close/reopen took the same return.

The full diagnosis, with its corrections, is in TROUBLESHOOTING ("Claude's turn-counter dots"). ChatGPT and
Perplexity reach the same functions (`ixScan` → `orbOnScanComplete`) [code], so the fix should cover them too.
That is inferred, not measured: the probe runs only Claude's mock.

### Fix

- The counter is updated before anything draws.
- The empty-list return now redraws the dots and bar. The unchanged-list return redraws them when the counter
  differs from what is drawn (an SSE event can draw the bar without the list). **Not on every scan:** the panel sits inside `document.body`, which the message observer watches, so an
  unconditional redraw re-triggered scans on an idle page indefinitely (984 mutation records in 6 s in the
  probe's A4, against 0).
- **Not built:** closing the panel on a scan-detected switch. Its premise was wrong: no browser closes it on
  Claude or ChatGPT today. Owner's decision; panel behaviour is unchanged everywhere.

### Verification

`probes/check-turn-counter.js` (new, 8 checks; in `npm run test:probes` and CI's ubuntu jobs on all three engines),
measured in Playwright's page realm:
- **A1:** index delayed, panel open first.
- **A2:** a switch with the panel open, which no history hook can see.
- **A2b:** a reopen after the switch.
- **A1f, A2f:** the same two scenarios, with the dots read at the first draw that lists the questions.
- **A5:** leaving for an empty page with the panel open.

v12.10 fails all six at 3 stale dots; v12.11 passes all eight. A3 (a normal load) and A4 (no mutations while
idle) pass on both. Mutants show each mechanism is gated except the guarded unchanged-list redraw, which only an
SSE draw reaches (TROUBLESHOOTING).

**The final build** (`6f90d5a`; the commits after it are comments and docs only), one local run, macOS arm64:
`npm test` Chromium 560/560, Firefox 560/560, WebKit 557/560 (3 of the 4 known local jump entries; the 150-row
one passed). All six probes passed on all three engines, and the known U10 Firefox timeout did not occur. GitHub
Codex was clean on its first review of `39e35c5`: 0 rounds (`reviews/review-2026-10-23-turn-counter.md`).

**Owner acceptance on Safari + Userscripts, Chrome + Tampermonkey and Firefox + Tampermonkey** (PR checklist):
results in DEC-031.

---

## [12.10 — ChatGPT and Perplexity List Every Question Again: Index Adapters and October Selectors] — 2026-10-23

**Branch:** `feat/chatgpt-perplexity-index-adapters` | **Commits:** `1316e65` (code, tests, CI), `5ba0feb` (docs), review fixes `363a538`–`878520e`, `c9621cb`, `fd89e19` and `0866597` | **PR:** #78

### Problem

On ChatGPT and on Perplexity, Navigate listed **zero** questions in Firefox, Chrome and Safari. The script
loaded (`v12.8 loaded for ChatGPT [orbital]`) and the button cluster appeared, so detection and injection
were fine.

### Root cause — two breaks per site

- **Layer 1.** ChatGPT moved to a new app shell and Perplexity changed its markup; the user-turn selectors
  matched nothing (0 of 10 and 0 of 12 live).
- **Layer 4.** Both sites now window their message lists: ChatGPT a sliding 4–7 user turns, Perplexity the
  entries in view plus the latest. Correct selectors alone would still list a fraction of a long
  conversation.

Measured live in Chrome, page realm, on the owner's account (DOM-REFERENCE.md, DEC-046).

### Fix (DEC-046)

- **The index is a seam with one adapter per platform** (`IX_ADAPTERS`). Claude's v12.0 index is wrapped
  unchanged; ChatGPT reads `/backend-api/conversation/<id>` (bearer token from `/api/auth/session`, active
  branch only), Perplexity reads `/rest/thread/<id>` (paged from the first entry by cursor, capped at 40
  pages).
- **Every request goes through the v12.9 transport ladder** (`ciLadderGet`), from the exact origin only.
  Claude's requests are unchanged.
- **The DOM fallback** uses the October selectors and shows the degraded banner.
- **The jump** pages each site's window by message id (ChatGPT) or entry index (Perplexity), releasing
  Perplexity's stick-to-bottom scroll pin first — for a question already on screen too.
- **Header:** `@connect chatgpt.com` and `@connect perplexity.ai`. **Tampermonkey asks you to accept the two
  new hosts when it updates the script** — expected; they are the two sites' own APIs (README, Privacy).

### Verification

Playwright, page realm, against mocks that genuinely unmount (`probes/check-index-adapters.js`): 26 checks pass (an earlier count of 25 before P13 and C8 was one too high; recounted from the probe's output at the session close); v12.9 fails every new one. Final run on the final build `c9621cb` (macOS arm64, local, 2026-10-23): the full suite **1676/1680** on Chromium, Firefox and WebKit — the 4 failures are the known local WebKit entries (TROUBLESHOOTING, "OPEN — Local mac WebKit"; v12.9 fails them identically). Probes 14/15 runs pass; the one failure is the known `check-usage-state` U10 Firefox timeout. Review: three tiers, seven Tier 3 rounds, `reviews/review-2026-10-23-index-adapters.md`. After it, two GitHub Codex findings were fixed — the pin on an on-screen target (probe P13), and the jump's text fallback accepting a repeated question's twin (probe C8, which also gave the ChatGPT mock a `frozen` option); each probe fails before its fix and passes after it on all three engines; `npm test` 560/560 and the probes on Chromium only.

**Owner acceptance on Safari + Userscripts, Chrome + Tampermonkey and Firefox + Tampermonkey** (PR checklist):
results and what is still owed are in DEC-031.

---


### Close-out (PR #79, merged as `ca5cdf6`, and the session-close docs PR: docs only; no behaviour change)

- **`5d29f10`, `1c8193c`:** DEC-031 records the v12.10 acceptance per browser and per site, as the owner reported
  it. The first version on `main` (`e390efe`) overclaimed Safari and was corrected. DEC-047's v12.10 sentence was
  corrected to match. ROADMAP's Current Status and the handoff carry the owner's next order: PR A (the
  turn-counter fix), then PR B (Safari parity).
- **A read-only investigation of Claude's turn-counter dots on Safari** (TROUBLESHOOTING, "OPEN — Claude's
  turn-counter dots"). The dots are drawn before `updateTurnCounter()` runs, and `orbPopulateNavigate()`'s early
  returns never redraw them, so they freeze at 0 or the mounted 1–4 [code]. Every function on that path is
  byte-identical to v12.9, so it is not a v12.10 regression [code]. Why only Safari shows it is unexplained.
- **`cdc1ea3`** (GitHub Codex, P2): the first diagnosis blamed the history hooks, but Claude is `spa: false`, so
  they never run there. Corrected, with the wrong version kept as a correction. The PR A point that rested on it
  (close the panel "so Safari behaves like Chrome and Firefox") is marked for the owner to reconfirm.
- **`f920a81`** (CLAUDE.md, owner-approved): the measurement-context rule names all three runtimes, equal
  priority (DEC-047), instead of "on Firefox".
- **The session-close docs PR** (branch `docs/session-close-v12.10`): the runtime matrix records the usage panel as measured on all three; ROADMAP 0d notes that Claude has
  no history hooks; `agent_docs/conventions.md` gains two lessons (read the platform's registry flags before
  reasoning about a code path; record acceptance exactly); TESTING.md logs the Windows `page.goto` cascade's
  third occurrence; TROUBLESHOOTING logs PR #79's stuck and slow-install CI jobs.

## [12.9 — The Claude Index Works on Safari: a Second Transport, Ordered by the Userscript Manager] — 2026-10-22

**Branch:** `fix/safari-transport-fallback` | **Commits:** `74c8811` (code), `ae3ada1` (docs), `9ee5222` (the owner's
revert of #5, plus docs), `9ed5182` (CLAUDE.md) | **PR:** #75, merged 2026-10-23 as `4c72ca9`

### Problem

On Safari with the Userscripts app, the Claude conversation index **always** failed. Every org candidate
answered 403, the failure was classified PERMANENT, the retry backed off 60s → 240s → 960s, and Navigate,
Search, Summary and Export showed only the 1–5 turns Claude keeps mounted:

```
[ACN] index failure looks PERMANENT (no org candidate accepted the conversation: HTTP 403 (HTTP 403)) — next retry in 60s
[ACN] conversation index unavailable — falling back to DOM scan. Reason: no org candidate accepted the conversation: HTTP 403 (HTTP 403)
```

Firefox + Tampermonkey worked. Chrome + Tampermonkey failed the same way at least once, then recovered.

### Root cause — the transport, not the site

The owner's probe on Safari (v12.8, same tab, same conversation) separated the two: a plain
`fetch(…, {credentials: 'include'})` from the extension content-script world got **200** for the right
org, while the script's `GM_xmlhttpRequest` got **403** from every org. Endpoint, org discovery and the tree
walk were all fine. **`GM_xmlhttpRequest` is each userscript manager's own implementation**, and
Userscripts' does not carry the claude.ai session — it sends from the extension background page, where
WebKit withholds SameSite cookies (read from its source and WebKit bug 260676, not measured). A Layer 3
break that varies by *manager*, not by site.

### Fix (DEC-045)

- **Two transports** behind `ciApiGet`: `gmxhr` (v12.8's request, byte-for-byte) and `fetch` (exactly the
  measured call: `fetch(location.origin + path, {credentials: 'include'})` — no headers, no AbortSignal —
  and only from the page origin `https://claude.ai`). No page global is replaced; Rule 9 does not apply.
- **Ordered by `GM_info.scriptHandler`** — Userscripts → fetch first, everything else → gmxhr first. The
  rule for trying the second transport is the same in either order.
- **The second transport is tried when the first was refused** (401, 403 or 404 from every candidate it
  asked) **or could not run** (threw, does not exist, never called back). Not on network errors, timeouts,
  429s, 5xx or malformed bodies (an org list that parses but holds no usable org included) — those keep
  v12.8's classification on one transport.
- **The winner is cached** for the page session — the transport that delivered a usable index, not merely
  a 200 (Codex Tier 3).
- **A refusal is never PERMANENT until both transports have been tried** (one owner-chosen exception: an
  unusable org list on the first transport — DEC-045), and a second transport that met
  only refusals or silence (no server error) upholds the first's refusal — so a logged-out tab still backs
  off as it did in v12.8.
- **One diagnostic line per request**, naming the transport — `[ACN] index: transport=fetch org=730fcd2a… status=200`
  (8-char org prefix, a vetted `error.type`, never any content) — and every reason from the org walk starts
  with `[gmxhr]` / `[fetch]` (two post-fetch validation reasons do not yet; review record, "Scope").

### Also fixed on the way — each one gated by the probe

- A `GM_xmlhttpRequest` that throws synchronously, a manager that never calls back, a fetch that never
  answers, a malformed `lastActiveOrg` cookie, and an org list whose `capabilities` is not an array each
  used to leave the index stuck at "loading" for the rest of the session. Each now ends as a visible,
  retried degradation. The probe reproduces four of the five on v12.8 (L4a, LWa, L8, LR); the fifth, the
  never-answering fetch, did not exist there.
- A fetch is never cancelled, so two page-wide bounds keep requests from piling up: two timed out and still
  pending, or six open at all. At either, a new attempt reports a timeout without sending another; each
  request frees its slots when it ends (a late answer nobody reads has its body cancelled), and one
  lingering request blocks nothing (Codex Tier 3; DEC-045 has why these numbers, and why page-wide).
- Greasemonkey 4 ships no `GM_xmlhttpRequest`, so v12.8's index could never load there; a missing API now
  counts as a transport that cannot run, and fetch takes over (from GM4's documented API; not measured).
- The index now runs only on the exact origin `https://claude.ai`. Platform detection is
  `host.includes('claude.ai')` and `@match` patterns ignore ports, so on a look-alike host — or claude.ai on
  another port — the gmxhr path could fetch the user's real conversation and render it into that page
  (pre-existing; found in review and Codex Tier 3).
- Three comments claimed only a 404 advances to the next org candidate; a 403 does too.

### Verification

New probe `probes/check-transport-ladder.js`, in CI on ubuntu × {chromium, firefox, webkit}. Its results
against v12.8 and the mutation matrix are kept in one place: `reviews/review-2026-10-22-safari-transport.md`.
The full suite passed 560/560 on chromium and on firefox (macOS arm64, on `74c8811`'s userscript, before the
owner's #5 revert; after the revert only the probe was re-run locally, and CI ran the full suite on every
later commit). On webkit it is 556/560 here **for both
v12.9 and v12.8** — the same four jump-acceptance entries, `got null` with healthy `raf10`, in an A/B under
identical load and again solo — so this change did not cause it. **Corrected after the PR opened:** this entry
first called it TESTING.md's webkit-on-macos signature and named CI's webkit jobs the reference. Neither holds.
That signature is a degraded CI runner whose jumps pin at the 4.3–5.4s give-up ceiling; these give up at
~1.46s with `raf10` 135–168ms on every run, and every failure the report prints targets one of the last ~10
questions of its conversation. CI's mac WebKit (27.2, Playwright build 2370) passed all 560 on the same
commit; this machine's is build 2248 (Playwright 1.58.2). Neither result is a Safari measurement — both are
Playwright's WebKit against mock pages (the four entries use the virtualizing Claude mock). Cause unknown: TROUBLESHOOTING, "OPEN — Local mac WebKit".

### Not changed, on purpose

`@grant` lines, the endpoint and query string, candidate order, the tree walk, jumps — and the **Plan usage
panel**, which still uses `GM_xmlhttpRequest` only (on Safari it should still read "Usage data unavailable";
ROADMAP 0d).

### Live acceptance, and what is still owed

**After the merge (owner, 2026-10-23): Safari + Userscripts PASS.** The owner's log lines: `index order fetch → gmxhr (scriptHandler: Userscripts)`, `transport=fetch org=730fcd2a… status=200`,
`conversation index ready: 144 questions (295 messages in payload) via fetch`.
Jumps to Q1 through Q144, the last five included, all landed. **Firefox + Tampermonkey (Linux): PASS.**
Chrome + Tampermonkey was not yet checked when this was written; **current status: DEC-031.** Chrome's 403
stays OPEN until its log lines exist. **Found, not fixed:** nothing kept in GM storage works on Safari + Userscripts (no
synchronous `GM_getValue`/`GM_setValue`): bookmarks, saved commands, the language and platform toggles.
Display mode, scroll direction and panel width use `localStorage` and are unaffected. ROADMAP 0d.

### After the PR opened (2026-10-22 and 23)

- **GitHub Codex reviewed `ae3ada1` twice and found nothing both times:** once automatically when the PR opened,
  and once on a manual `@codex review` ("Didn't find any major issues").
- **CI, run 39847332312.** In attempt 1, 8 of 9 jobs were green. `firefox on ubuntu-latest` spent its whole
  20-minute cap downloading apt packages at ~35–55 KB/s and never ran a test (TROUBLESHOOTING). In attempt 2,
  all nine re-ran on the same commit and went **9 of 9 green**, with the transport-ladder probe passing on all
  three ubuntu jobs. This is the mock suite on Playwright's engines, not a real-browser result (ROADMAP 0e).
- **The probe's CI cost:** it adds 2m18s (chromium) and 2m26s (webkit) to each ubuntu job. That takes them to
  ~9 minutes, from ~6.5–7 on main's last green run (2026-08-06), under the 20-minute cap.
- **Corrected:** the webkit paragraph under Verification above. The four local webkit failures are not the
  documented runner signature (TROUBLESHOOTING, "OPEN — Local mac WebKit"), and that entry adds a jump to the
  last five questions to the Safari acceptance (ROADMAP 0d).
- **Scope audit against the spec:** the change also carries pre-existing fixes, unrequested additions and
  departures from the spec's wording, listed by name in the review record's "Scope against the spec". The
  owner kept them all except one: the unusable-org-list reason (Codex Tier 3 round 8), which had turned v12.8's
  PERMANENT backoff into a ~16s retry on every browser. **Reverted** (2026-10-22): an org list that answers 200
  with no usable org after cheap-candidate 403s keeps v12.8's "(HTTP 403)" reason and PERMANENT backoff
  again, and probe LM8c now holds that class. On the first transport this case ends PERMANENT without the
  other transport being asked (DEC-045).
- **Validation record in one place:** the probe's results against v12.8 and the mutation matrix now live only
  in the review record. DEC-045, this entry, TROUBLESHOOTING and the probe header link to it.
- **`9ee5222`** (the owner's decisions, above): CI run 39875539777 went 9/9, and Codex reviewed it and found
  nothing.
- **`9ed5182`** (CLAUDE.md, owner-approved): the Layer 3 changes as they were, plus the runtime line, the size,
  and the per-manager measurement rule with the owner's sentence: a setup the agent cannot drive (Safari +
  Userscripts today) is listed as owner acceptance in the PR, never reported as verified. Codex found
  nothing. CI run 39877202022 lost `firefox on windows-latest` to TESTING.md's `page.goto … interrupted by
  another navigation` harness flake (its second occurrence); one re-run of that job went 9/9.
- **Merged 2026-10-23 as `4c72ca9`, on the owner's call, before the real-Safari acceptance.** That is a waiver
  of DEC-031, recorded there; the acceptance stays owed (ROADMAP 0d). The post-merge `main` run 39878964613
  lost `webkit on ubuntu-latest` to a second ubuntu install stall (TROUBLESHOOTING). One re-run of that job went 9/9: the install took 27s, and the suite and the transport
  probe passed.

### Close-out (PR #76: docs, probe tooling and userscript comments; no behaviour change)

- **`5e69c60`, `abd57c8`:** `agent_docs/architecture.md` gains a "Runtime matrix" (what differs between
  Firefox + Tampermonkey, Chrome + Tampermonkey and Safari + Userscripts), and its line map moves to v12.9.
  The userscript edits are comments only (a comments-stripped diff is empty; no version bump). The other docs
  record the merged state, the post-merge CI and Codex runs, and the open items the close-out audit found
  (ROADMAP 0d).
- **`460a9fb`** (CLAUDE.md, owner-approved): Safari's missing GM storage, Rule 4 naming the userscript-manager
  (`GM_*`) and standard browser APIs, Rule 7 adding `npm run test:probes`, the guarantee's one exception in
  the Layer 3 method, and the suite's size (15 mock files for 14 platforms).
- **`b666ccd`:** the mutation tooling behind the review record's matrix, committed so it outlives the
  session: `probes/build-ladder-mutants.js`, `probes/run-ladder-mutants.sh` and
  `probes/ladder-mutation-matrix.js` (TESTING.md has the method).
- **The battery's first full run from the committed scripts** (2026-10-23, macOS arm64, Playwright page realm,
  `-j 4`, 33 minutes, on the close-out build): the build passes all 63 checks on chromium, firefox and webkit,
  v12.8 fails 52 of 63 on chromium and firefox, and all 46 mutants fail exactly the checks the review record
  lists (43 gated; M18, M19 and M21 not).
- **Merged as `5201937`** after `firefox on ubuntu-latest` stalled in its browser install twice (14–15 minutes
  each, so the tests were cut off at the cap). The third attempt installed in 20s and went 9/9, and Codex
  found nothing on the head commit (TROUBLESHOOTING).

---

## [12.8 — A Failed Usage Fetch Now Says So] — 2026-08-05

**Branch:** `docs/session-record-pr72` | **PR:** #73

### Problem

With the Claude usage request failing — expired auth cookie, network error, or an API shape we
no longer recognise — the Plan usage panel displayed **"Plan usage loading…" indefinitely**, in
both languages. It told the user to keep waiting for something that was never coming. Meanwhile
`usageUnavailable` sat in both string tables, with a Korean translation someone had deliberately
written, and **no call site at all**.

### Root cause — one null meaning two different things

`renderUsageBars` received `null` for two unrelated reasons and could not tell them apart:

- *no fetch has finished yet* — resolves on its own
- *a fetch finished and produced nothing* — never resolves

Both rendered `planUsageLoading`. The fix is a single flag, `_usageFetchFailed`, that separates
them; the placeholder now also carries `data-acn-usage-state` so the state is assertable.

**This key had been filed as a translation preference and that was wrong.** A preference
presupposes something rendering to have a preference about — nothing rendered here in either
language, so there was no English surface for the owner to prefer. *A dead key is not
automatically a preference: check whether the surface behaves correctly without it first.*

### The remedy was an owner decision, because the repo asserted both answers

`docs/PLAN-USAGE.md` specified rendering **nothing** on failure; the existence of
`usageUnavailable` implied a **message** was intended. Mutually exclusive. The owner chose
**explicit**, and the spec was rewritten to match with the superseded wording preserved. See
**DEC-044**.

### Two further defects, found by Tier 3 review of the fix

- **Overlapping same-org requests could complete out of order.** The stale-response guard keys
  on the org uuid, which cannot separate two requests for the *same* org, and `ciInvalidate()`
  zeroes the usage cooldown while one may still be pending. A slow failure landing after a fast
  success erased good data. Fixed with a per-request generation token — which also fixes the
  **pre-existing** half of that race, affecting `_usageData` before this change existed.
- **Setting the flag is not repainting.** `orbPopulateNavigate` early-returns on an unchanged
  question-list fingerprint *before* reaching `maybeRefreshUsage`, so a retry could keep showing
  "unavailable" while a request was genuinely in flight. Now repaints at fetch start — but only
  when a placeholder is already up, since replacing real bars with "loading…" every five minutes
  would be a worse lie than the one being fixed.

### Verification

New probe `probes/check-usage-state.js` — 10 checks, in CI (ubuntu+chromium). It drives the real
UI by opening the Navigate panel and reading the DOM, with no instrumentation hook.

**Mutation-tested**, because a check that cannot fail is not a gate. The supersession guard went
through three wrong forms under review and **each one now fails a distinct check**:

| Build | Result |
|---|---|
| **Pre-fix** | **6 of 10 fail** |
| **No supersession guard** | **U8** — a late failure erases a newer success |
| **Drop every superseded response** | **U9** — a late success is discarded |
| **`_usageData` truthiness** | **U10** — a stale org's bars block a valid newer response |
| **Minus repaint** | **all pass — NOT gated** |
| **Fixed** | all 10 pass |

**Removing only the repaint fails nothing** — that fix rests on reading the early return at
`:5800`, not on a check, and it is recorded that way rather than claimed as covered. Suite
**1120/1120** both engines.

**Live confirm (owner, 2026-10-23, Firefox + Tampermonkey): the panel shows real plan usage, matching Claude
Code's figures exactly.** No mock reproduces a real 5xx from claude.ai. On Safari the panel is expected to fail
(`GM_xmlhttpRequest`), which the Safari parity follow-up covers (ROADMAP 0d). Status: DEC-031.

### Known, tracked

The dead-key audit baseline moves **14 → 13** (9 `/Commands` + 3 preference + 1
`summaryLanguageNote`, which still needs an owner decision). `agent_docs/conventions.md` holds
the named membership.

---

## [12.7a — The Tools and Plan Usage Panels Were Never Wired to i18n] — 2026-08-02

**Branch:** `fix/tools-i18n` | **PR:** #71

### Problem

Found by the owner live-testing v12.7. With the interface language set to Korean, the **Tools
panel was entirely English** — Image Gallery, Exports, and the three export options. Everything
else they checked was correctly translated, which made it look like a gap in the translation
table.

### Root cause — the translations were already there

**Thirteen keys in `I18N.ko` had Korean values and ZERO call sites.** `buildToolsPanel` and
`renderUsageBars` rendered English string literals unconditionally, regardless of the language
setting. Someone wrote the translations and never connected them.

A dead i18n key is invisible from every angle simultaneously: the table is correct in isolation,
the render code is correct in isolation, the suite asserts on English fixtures so it cannot tell
a translated panel from an untranslated one, and there is no type system to flag an unreferenced
key. Only one word in this whole change had to be authored — `exports` → **파일 내보내기**.

### The part that was not a wiring fix

`formatResetTime` built its output by concatenation:

```js
'resets ' + dayName + ' ' + hr12 + ':' + minStr + ' ' + ampm
```

Korean puts the meridiem **before** the time — 오후 3:05. **Concatenation hard-codes word order**,
so no substitution of translated fragments can produce correct Korean. These became
`{placeholder}` templates resolved through `i18n(key, replacements)` — a capability the helper has
had since it was written, with exactly one prior user.

### Verification

- **English byte-identical, measured:** `formatResetTime` extracted from the pre- and post-change
  builds and run over **58 cases** — every minute-bucket boundary and every weekday × hour
  combination reaching the date branch — **0 differences**.
- Tools panel rendered and read in both languages from a real page.
- Suite **1120/1120** both engines; key parity **78/78**.

### Also fixed

Three `|| 'fallback'` branches that were **unreachable and disagreed** with the table value that
renders, so the code claimed a wording it could never produce. And a typo that had never been
displayed: 더 많은 도구가 **곳** 추가됩니다 — 곳 is "place"; it should be 곧, "soon".

### Decisions (DEC-042)

`/Commands` stays **English** — "slash command" reads better untranslated. And the mixed-language
state between a language switch and a refresh is **accepted**: the switch handler updates only
dot labels and panel headers, and the toast already says "refresh to apply".

### Known, tracked

Five keys remain unwired — `questionPrefix`, `noQuestions`, `summaryLanguageNote`,
`noBookmarksToExport`, `usageUnavailable` (ROADMAP 0c).

**Amended after the owner reviewed Korean mode live (2026-08-02).** This entry originally read
"distinct from the nine `/Commands` keys, which are dead on purpose" — implying the five were
*not* on purpose, i.e. defects awaiting a fix. The owner's position makes them the same kind of
thing: *"some things are actually better to stay in english than force translation to korean when
they can understand some english… i am fine with how the korean mode looks."* Original wording
preserved in this note rather than silently replaced.

**The unwired keys fall into three groups** (named rather than tallied — an earlier version of
this note said "thirteen of the fourteen" and double-counted, applying the owner's "fine with
it" to all of them and then excluding two without lowering the total; GitHub Codex, PR #72):

- **The `/Commands` keys** — deliberately English, already decided (DEC-042)
- **`questionPrefix`, `noQuestions`, `noBookmarksToExport`** — English in Korean mode by owner
  preference, a per-string judgement if ever revisited (ROADMAP 0c). `questionPrefix` is a
  degenerate member: its English and Korean values are *both* `'Q#'`, so wiring it changes
  nothing on screen
- **`summaryLanguageNote` and `usageUnavailable`** — **missing behaviour, not translation
  preferences.** An empty English value with a Korean-only disclaimer that has never rendered,
  and a failed usage fetch that leaves "Plan usage loading…" on screen forever in both
  languages

Run the audit in `agent_docs/conventions.md` for the current membership of each group rather
than trusting a count recorded here.

**Follow-up (PR #72 → `fac7d50`, docs only, 2026-08-03).** Reframing these keys as owner
preference exposed that two of them are not preferences at all but missing behaviour — a
preference presupposes something rendering to have a preference about. `usageUnavailable` was a
user-visible bug, fixed two days later in **v12.8** (DEC-044); `summaryLanguageNote` still needs
an owner decision. The same PR removed the hand-maintained coverage tallies from
this file and four others after every one of them proved wrong under review; docs now name
surfaces instead of counting them. **DEC-043**, and
`reviews/review-2026-08-03-i18n-docs.md`.

---

## [12.7 — The Summary Tokenizer Can Read Korean] — 2026-08-02

**Branch:** `fix/tokenizer-korean-v12.7`

### Problem

Raised by GitHub Codex during PR #68 review, pre-existing since the Summary was built:
`_sumTokenize` stripped `[^a-z0-9\s]`, so a conversation written in **Korean produced ZERO
tokens**. Korean is the product's only translation (`I18N.ko`, added for one specific user) —
that user got a fully translated interface wrapped around a Summary in which *every*
content-derived feature was silently empty: topics, key points, deduplication, and both
levels of the conversation map. Nothing errored; the panel simply had nothing in it.

The same strip also damaged **English**, which was documented as `café` → `caf` but measured
worse than that:

| written | tokenized as | |
|---|---|---|
| `café` | `caf` | truncated |
| `naïve` | — | **vanished** (both fragments below the length floor) |
| `résumé` | `sum` | **became a different, real English word** |
| `déjà vu` | — | vanished |

`résumé` → `sum` is the one that matters most: it is not data loss but data *corruption* — a
word that was never written enters the topic list and competes for a slot.

### Root cause

Two separate English assumptions, only the first of which was on the roadmap.

1. **The character class.** `[^a-z0-9\s]` is a whitelist of ASCII. Hangul, and every Latin
   letter carrying a diacritic, was replaced with a space.
2. **The length filter.** `w.length > 2` encodes "2-letter words are function words", which
   is true of English (*of, to, is*) and false of Korean, where the most common **content**
   words are exactly two syllables — 인증 (auth), 세션 (session), 토큰 (token), 권한
   (permission). Fixing only the character class left the core vocabulary of the language
   being discarded: **0 of 10** such nouns survived.

### Approach

Widen the class to `[^a-z0-9À-ɏ가-힣\s]` (ASCII + diacritic Latin +
Hangul), and make the minimum token length a claim about morphology rather than characters:
2 for tokens containing Hangul, unchanged at 3 for everything else.

The same English length rule turned out to be written **three** times: `_sumExtractTopicsFromText`
and `_sumExtractTopics` each re-tested it on words `_sumTokenize` had already filtered. For
English those were exact no-ops; for Korean they discarded the 2-syllable words the tokenizer
had just correctly kept, so no such noun could be a topic *at any frequency* — measured, a term
occurring 8 times, more often than any bigram in the same text, was still absent, and ranks
first once the re-check is gone. Both removed. Its scope, stated because it is narrower than it
sounds: bigrams are weighted 2× and cover their own words, so they outrank unigrams in both
languages; this makes a frequent short word *eligible*, it does not change the ranking.

Five candidate tokenizers were built and scored against the payload generator's **known**
topic changes, over four payload shapes on both engines (`probes/build-tokenizer-variants.js`
+ `probes/run-map-harness.js`). Layers were added cumulatively so each had to earn its place
separately:

| variant | true topic changes found (of 32) | spurious |
|---|---|---|
| shipped (ASCII only) | **12** — and only from incidental filenames/digits | **36** |
| + wider character class | 28 | 12 |
| **+ script-aware length (shipped)** | **28** | **11** |
| + Korean stop-word list | 27 | 11 |
| + particle normalization, with stop list | 30 | 10 |
| + particle normalization, no stop list | **31** | 13 |

> **RETRACTION, and it is the most important line here.** An earlier version of this table
> reported particle normalization as *worse*, and the decision to reject it was written on
> that basis. **That comparison was invalid**: the payload generator drew topic-block lengths
> from the same LCG as the text, and Korean sentences consume a different number of draws, so
> Korean was scored against a **different ground truth** than English — 9 boundaries in
> different places rather than 8 (GitHub Codex, PR #70). With the schedule made
> language-independent and every variant re-run, the ordering **reverses**: particle
> normalization leads on recall (31/32 vs 28/32).
>
> **The rejection is therefore NOT supported by measurement and is no longer claimed to be.**
> v2 ships on two grounds independent of the score: it keeps Korean in the same segment-count
> regime English is calibrated and live-confirmed in (~278 initial segments, versus ~22–85
> under particle stripping — a regime nothing here has been validated against), and it adds no
> hand-maintained particle list that can over-strip and merge distinct words. **This metric has
> reversed three times, once per measurement defect corrected**, so it is not what should settle
> the question. The live check on a real Korean conversation is, and it is already the merge
> gate (DEC-031).

See DEC-041 for the full record, including why particle stripping tripled same-topic
overlap, what that does and does not tell us, and both rejected alternatives.

### Verification

- **Pure-ASCII English is provably unchanged**: 32/32 map fingerprints byte-identical
  against an explicit pre-change ref, both engines, sizes 2/3/25/147 × vocab 1,4 × para 1,3.
  The widened class can only *preserve* characters the old one dropped, and non-Hangul tokens
  keep the old length rule exactly (`>= 3` is the same set as `> 2`), so a pure-ASCII token
  stream is identical by construction — the fingerprints are the empirical confirmation.
  **English containing accents deliberately DOES change**: that is the `résumé` → `sum`
  corruption being fixed, not a regression. The map fingerprint covers segmentation, labels
  and topics; global topics and key-point dedup sit outside it but read the same token stream,
  so they are unchanged by the same construction.
- **Korean is fixed**: 12/32 → 28/32 boundaries found, 36 → 11 spurious. Same-topic overlap
  0.000 → 0.227 while cross-topic stays 0.000; 2-syllable nouns 0/10 → 10/10.
- **New CI gate**: a `Claude (Korean conversation + index)` fixture, the suite's only
  non-English entry. It asserts that topics are *Hangul* (not the incidental ASCII digits
  the fixture also contains) and that the map recovers the fixture's three topic blocks at
  the **same** entries the English fixture asserts — `[0, 27, 55]`. Measured red against the
  pre-v12.7 tokenizer.
- **New probe surfaces**: `probes/check-tokenizer.js` (8 checks incl. an explicit
  limit-pinning one) and a `PAYLOAD_LANG` knob on the payload generator; the English payload
  is byte-identical with the knob absent.

### Found in review, before merge

**Normalization form (GitHub Codex, PR #70).** Neither the DOM nor the API guarantees a
normalization form, and **macOS produces NFD for Korean input** — the platform the one
Korean-speaking user may well be typing on. In NFD the whitelist is defeated exactly as the
ASCII-only class was: decomposed Korean is U+1100-series Jamo, not the syllable block, so it
tokenizes to **nothing**; decomposed Latin is *corrupted* rather than dropped — `résumé` → `sume`,
`naïve` → `nai`. Fixed with `.normalize('NFC')` as the tokenizer's first step (an ES2015 built-in,
like the `Set` this file already uses — the ES5 rule is about syntax). Gated by T10/T11, which
assert **equality with the NFC result** rather than non-emptiness, because the Latin failure mode
was corruption and a non-empty check would have passed it.

**The variant sweep was re-run (GitHub Codex, PR #70).** The builder patched only `_sumTokenize`,
leaving the pre-v12.7 downstream guards in place, so the variants were scored against a
downstream that differed from the shipped build. Corrected and re-measured: two rows moved
(particle normalization improved), four were identical. **That looked like the ranking holding;
it did not hold** — a third defect in the same comparison, found the next round, reversed it. See
the retraction above.

`À-ɏ` is very nearly "Latin letters with diacritics" — but `×` (×) and `÷` (÷) sit inside it
and are the only two non-letters there. Written as a single span they were kept, and since the
old class replaced them with a space, keeping them **glued tokens that used to split**:
`1920×1080` tokenized as one token instead of two. The shipped class uses three sub-ranges
(`À-ÖØ-öø-ɏ`) and `probes/check-tokenizer.js` T9 gates it.

### Also in this release — the Tools and Plan usage panels were never translated

Found during the owner's live check. **Thirteen Korean strings existed in `I18N.ko` and none
was ever read**: the Tools panel rendered English literals regardless of the language setting,
so Image Gallery, Exports and the three export options stayed English for a Korean user whose
interface was otherwise fully translated. All are now wired through `i18n()`, plus a new
`exports` key — **파일 내보내기**, the owner's wording.

The **Plan usage** panel had the same defect and is done too. Its reset phrase was built by
concatenation (`'resets ' + day + ' ' + time + ' ' + ampm`), which cannot produce correct
Korean because the meridiem goes BEFORE the time (오후 3:05). It now uses `{placeholder}`
templates through `i18n(key, replacements)` — a capability the helper always had.

English is unchanged: `formatResetTime` was run over **58 cases** — every minute-bucket
boundary and every weekday × hour combination reaching the date branch — against the
pre-change build, with **0 differences**.

Left English **by owner instruction**: the `/Commands` section. "Slash command" reads as its
own noun and translating it would confuse rather than help.

Also fixed: an existing Korean string said *더 많은 도구가 **곳** 추가됩니다* — 곳 is "place";
it should be 곧, "soon".

### Known limit, stated on purpose

Fixed for **English and Korean**. Japanese and Chinese are *not* space-separated, so no
character class can segment them — they would collapse to roughly one pseudo-token per
sentence, and the map would draw structure out of noise instead of correctly finding none.
Greek, Cyrillic, kana and Han are therefore deliberately excluded. This is not "Unicode
support" and must not be described as such (DEC-041).

Key points remain unavailable in Korean for a *different* reason this release does not touch:
`KEY_POINT_PATTERNS` is a set of English regexes. Recorded in ROADMAP, not fixed here.

---

## [12.6 — The Map's Second Level Actually Reads the Conversation] — 2026-08-01

**Branch:** `fix/map-subsegments-v12.6`

### Problem

Found by the owner during the v12.5 live pass: every sub-segment covered exactly three
messages — `msgs 1–3`, `4–6`, `7–9` — with near-identical labels ("sweep / edge", "edge",
"edge / space"). Their words: *"the list is getting a little too long… those are almost
identical concepts, but our sub-segments separate all of them."* Top-level segments behaved
correctly by comparison, staying together until the topic actually moved.

### Root cause

`_sumBuildSubSegments` split when `_sumWordOverlap(message, recent-window) < 0.42`.
`_sumWordOverlap` divides by **`max(|A|,|B|)`**, so one message (~30 unique content words)
against a four-message window (~700) has a **ceiling near 0.04**. The threshold was
unreachable: every message split, and 100% of the visible structure came from the pass that
absorbs fragments smaller than three messages — which stops at exactly three. The map's
second level was fixed-size chunking wearing a topical label, and the function's comment
claimed the opposite ("Detects genuine topic shifts… Purely content-driven — no count-based
caps"), which is why it survived this long.

### Approach

The first attempt swapped the normalization (`min` instead of `max`) and picked a reachable
threshold. **Measurement said that was not enough, and the owner said the same thing
independently:** how similar two adjacent messages *look* depends on how long they are and how
wide the vocabulary is, so the same 0.65 scored **7/8 boundaries on one payload and 2/8 on
another** that differed only in message length. A constant is right for one conversation and
wrong for the next.

So the question changed from *"is this pair below X?"* to *"is this one of the weakest joints in
**this** segment?"*:

1. Tokenize each message **once**; a block's vocabulary is the union of its messages'.
2. Measure **cohesion at every gap** — vocabulary shared between the **4** messages before it
   and the 4 after. (At 3 a single off-topic message contaminates every gap it touches and
   becomes a boundary on its own; measured both ways.)
3. Score each gap by **valley depth** — how far it sits below the nearest local peak on either
   side. Depth is what separates a topic change from gradual drift, and it is why a brief aside
   no longer cuts a run: an aside dips and recovers, so its depth is small.
4. Cut **deepest-first**, where depth reaches `max(0.15, half the deepest valley in this same
   segment)`, keeping runs at least 6 messages long.

The bar is a share of the strongest signal present rather than a z-score, because a mean+sd
cutoff is computed over a sample containing the very valleys it is meant to find — it cannot see
a single outlier in a small sample (7 gaps cap the achievable distance at `sqrt(6) ≈ 2.449`, below
a 2.5·sd bar) and it cannot see many outliers at all (nine equal valleys inflate sd until the bar
sits above them). Both were measured. The entry condition is likewise *derived* —
`2 × max(BLOCK, MIN_RUN)`, because the computable-gap and selectable-gap constraints overlap
rather than add — instead of a hardcoded 12, so it cannot promise a split the arithmetic forbids.

No absolute similarity constant survives into the decision. `_sumWordOverlap` is untouched —
key-point dedup and top-level segmentation are calibrated to it.

### Result

Scored against the probe payload's known topic changes, summed over four payload shapes:

| build | true topic changes found (of 32) | spurious |
|---|---|---|
| before | 31/32 | **346** |
| containment threshold 0.65 | 24/32 | 14 |
| **v12.6 — cohesion valleys** | **31/32** | **9** |

The old build matched on recall only because cutting every three messages hits everything by
accident — it drew 346 boundaries that were not topic changes. The new rule draws 10. And the
property that matters is that **one setting works across all four shapes**, where no similarity
threshold did: on the config a constant could not handle at all (short messages, wide
vocabulary) this goes **2/8 → 8/8**.

Sub-segments are now 9–41 messages instead of uniformly 3, and the test mock's own map went from
27 sub-rows to 4. The count cap was verified **not** to be doing the work: disabling it changes
nothing on three of four configs, and on the fourth it only removes two 6-message fragments.

Cost is unchanged in the shape that matters — tokenization is now once per message rather than
once per comparison, so measuring every gap is cheaper than the loop it replaced. v12.5's hot
loop is untouched.

Rejected after measuring: capping by merging the most similar adjacent *pair*, which is what the
top level does. A merged sub's six-term topic union overlaps with everything and runs away —
one **221-message row** beside six 3-message rows, recall 8/8 → 2/8. The kept cap merges the
**smallest** sub instead. The top level still uses the pair rule, so the same dynamic is possible
there in principle; recorded in ROADMAP as THEORETICAL and not scheduled. An earlier claim of live
evidence for it was retracted on 2026-08-02 — the cited numbers were sub-segment message RANGES
(`msgs 8–10`, `20–22`, …), not segment sizes, and the owner reports the top level as correct.

### The fixture could not have caught this, and now can

The suite's virtualized fixture repeated one sentence 40 times (`Answer number N: validate the
input first…`). A conversation with no topic changes cannot distinguish a segmenter that finds
none from one that invents dozens — which is precisely how a sub-segmenter emitting fixed
3-message chunks stayed green through v12.5's entire review, six Codex rounds included.

The indexed entry's fixture now carries **three topic blocks** (turns 1–13 / 14–27 / 28–40),
applied identically to the mock DOM and the API payload so row-to-path matching stays exact.
The map recovers them precisely: sub-segments start at `[0, 27, 55]` against true changes at
27 and 55. **S1b asserts those positions**, so it now gates segmentation quality rather than
mere attachment — and the defect that shipped is measured red against it (`[0, 69, 72, 75]`).
The knob is off for every other entry; the legacy-bookmark fixtures depend on the old strings
byte-for-byte.

See DEC-040.

---

## [12.5 — The Map's Segment-Merge Churn: 431 Sub-Segment Rebuilds per Generate → 5] — 2026-07-31

**Branch:** `perf/summary-map-v12.5`

### Problem

v12.4 removed the Summary freeze (the banner is gone, key-point dedup is 1ms, the export
reuses the panel's computation), but the owner's live measurement left an honest residual:
**generate still cost 7.7–8.8s**, and ~93% of it was `phase.map`. Inside it,
`_sumBuildSubSegments` ran **431 times** per generate (6.2–6.9s) and
`_sumExtractTopicsFromText` **3,895 times over 27.1M characters** — for a map that ends up
showing five segments.

### Root cause (read out of the live counts, then confirmed synthetically)

Sub-segments were computed as part of building a segment — at every commit AND again at
every merge — while nothing during construction ever reads them. Every merge threw away
both sides' `children` and rebuilt from the concatenation. That makes the rebuild count an
identity, `2 × initialSegments − finalSegments`, which the harness reproduced exactly at
every configuration; the live 431 therefore means **≈218 initial segments from ~294
messages**. Near-total fragmentation, each merge re-deriving sub-segments for a segment
about to be merged again.

The seeded probe payload had hidden this because `_sumWordOverlap` divides by
`max(|A|,|B|)`: segmentation is driven by DISTINCT VOCABULARY, not text volume. With a
~115-word pool a long answer covered nearly every word a question could use, overlap stayed
above the 0.15 split threshold, and q=147 produced 8 segments instead of ~218.

### Approach

`children` is a pure function of a segment's `messages`, and `messages` arrays are never
mutated once built (every merge allocates a fresh `concat`). So the segments carry
`children: null` through construction and `_sumAttachSubSegments` builds them once per
SURVIVING segment, at both return points of `_sumBuildConversationMap`. Same function, same
inputs, one build later — output-identical by construction, and verified as such.

Rejected: per-message token memoization (the lever queued in the v12.4 handoff — it would
have made throwaway work cheaper rather than removing it, and carried a real edge case:
`tokenize(join(a,b)) ≠ union` when an unterminated code fence spans a join), and merge-loop
restructuring (v13-shaped, aimed at a term that turns out to be negligible once the loops
stop rebuilding sub-segments).

### Result

Measured Firefox 146, page realm, q=147 at the live-calibrated payload
(`VOCAB_MULT=4 PARA_BOOST=3` → 263 segments / 521 rebuilds / 36.4M chars, bracketing live's
218 / 431 / 27.1M):

| | rebuilds | topic extractions | chars tokenized | map |
|---|---|---|---|---|
| v12.4 | 521 | 4,998 / 36.4M chars | 63.9M | 7,803 / 7,585 ms |
| v12.5 | 5 | 727 / 4.8M chars | 10.3M | **1,260 / 1,144 ms** |

`_sumMergeExcessSegments` fell from 3,238ms to ~1ms. Equivalence: the map's structural
fingerprint — segment labels, spans, topics, entity counts and message membership, plus each
child's own membership — is **identical across all 32
config/engine combinations** measured — chromium + firefox, q ∈ {2,3,25,147} ×
PARA_BOOST ∈ {1,3} × VOCAB_MULT ∈ {1,4}.

### Also in this release

- **New test contract `data-acn-role="sum-subsegment"`** (+ `data-acn-sub-start` /
  `data-acn-sub-end`). Nothing in the rendered panel previously revealed whether children
  had been attached, so dropping the attach would have been an invisible regression; S1 now
  gates on sub-segments rendered INSIDE a surviving segment (27 on the mock, 0 under the
  mutation).
- **`probes/` gains the map path:** `map-instrument.js` (drives the real
  `_sumBuildConversationMap` over supplied messages and fingerprints its output),
  `run-map-harness.js` (sweeps configs, checks which construction model the rebuild count
  matches, `--baseline` gates equivalence), and `perf-payload.js`'s `VOCAB_MULT` knob
  (default 1 reproduces every earlier measurement byte-for-byte).

See DEC-039 for the invariants, the alternatives, and the mutation battery — including the
one that survived at a configuration where `mergeExcess` had nothing to merge.

---

## [12.4 — Summary Performance: the Freeze Measured, then Removed] — 2026-07-31

**Branch:** `fix/summary-perf-v12.4` (measurement: `probe/summary-perf-measurement`, PR #65)

### Problem

On the owner's ~147-question conversation (Firefox + Tampermonkey), Summary → Generate and
Tools → Summary export near-froze the tab — Firefox's "This page is slowing down Firefox"
banner — then completed correctly. Consistent since v12.0, which is when the summarizer
started receiving the whole conversation instead of ~3 mounted turns.

### Root cause (measured first — PR #65, synthetic contexts, both engines)

Two mechanisms, confirmed by per-phase instrumentation (`probes/`):

1. **`_sumDeduplicatePoints` was O(points²) ahead of a cap of 10.** Key-point candidates
   grow linearly with conversation length (the patterns match ordinary assistant prose);
   the dedup compared every kept pair via `_sumWordOverlap`, each comparison re-tokenized
   BOTH texts, and only then did `.slice(0, cap≤10)` apply. At ~1MB of conversation text:
   3,504 candidates → 838k pairwise overlaps → 1.68M tokenizations over 202M chars —
   **9.1s of an 11.5s synchronous Firefox block**, to keep ten points.
2. **The export re-ran the entire analysis.** `exportSummary → getSummaryForExport →
   generateFullSummary()` fresh every time — panel-generate then export paid the full
   price twice (confirmed numerically at every size: the export run ≈ the generate run).

### Approach

The smallest change that kills each mechanism, chosen over a pipeline refactor per the
owner's version policy (small fix → v12.4; refactor → v13):

- `_sumDeduplicatePoints(points, cap)` stops scanning once `cap` unique points are kept.
  Output-identical to dedup-then-slice: kept is append-only and each keep/drop decision
  reads only already-kept points, so the first `cap` appends cannot be changed by any
  later candidate. Cost drops from O(points²) to O(points × cap).
- `generateFullSummary` caches its result keyed by `{ciIndexStamp(), provisional-set
  signature}`; `getSummaryForExport` reuses it only when both still match and the stamp
  is non-null (degraded/non-indexed sessions never reuse — nothing validates the cache
  there; those computations are not cached at all, and the cache is released at BOTH
  points where it becomes permanently unreadable: `ciInvalidate` on a conversation
  switch, and `ciBuildIndex`'s commit on a same-conversation rebuild — a gen bump means
  the stamp can never match again, so an unreleased entry is a pinned dead copy of the
  conversation, not a cache). The signature is by provisional CONTENT, not count —
  Tier 3's skeptic proved a count can return to a previous value with different
  membership while a retained-degrade backoff freezes the stamp for up to 30 minutes.
  The panel's generate path never reads the cache — regenerate must rebind mounted
  elements. Accepted, documented bound: the key cannot see the mounted-row set, so a
  cache-hit export carries the generate-time entities/inventory snapshot — the same
  numbers the open panel shows (same object), where a v12.3 recompute could silently
  disagree with the panel.

### Verification

- New contract attribute `data-acn-sum-computes` (zone) counts completed computations;
  three delta-based gates (E3: a post-switch export must recompute exactly once; S5: an
  export after a panel regenerate must not move the counter, and the regenerate itself
  must move it by exactly one), each with its killing mutation named in-line and
  verified red against the committed state. The E3 gate guards two REDUNDANT defenses
  (the cache-key comparison and `ciInvalidate`'s release), so its killing mutation is
  their joint failure — the bare-key mutant alone is absorbed by the release. S5 runs
  its regenerate leg FIRST so the reused cache is the PANEL's computation — the leg
  order is load-bearing and was mutation-proven twice: once by Tier 3 (with the legs
  reversed, a build whose panel computations left nothing reusable stayed green), and
  once in-loop when the reorder had been documented before it was applied and the same
  mutant sailed through — the battery caught the pipeline's own unapplied fix.
- Suite green both engines; the fixture-shim texts carry no key-point matches, so the
  early-stop is additionally covered by an empirical output diff on the key-point-rich
  probes payload (recorded in TESTING.md with the rest of the S5 semantics).
- Before/after on the same machine/payload (Firefox, q=147): recorded in the
  TROUBLESHOOTING entry alongside the numbers that motivated the fix.
- Live confirmation on the real conversation: **PASSED 2026-07-31 — twice** (owner,
  Firefox + Tampermonkey, GM-sandbox realm, probe builds over the exact heads): first
  pass — banner gone, dedup 1ms over 1,135 candidates, export cache HIT at 11ms with no
  second computation; second pass (after the round-5 release) — HIT at 3ms, and after a
  live send the index rebuilt g2→g4 with the export's cache line reading `cached=null`,
  the release observed directly, followed by exactly one recompute. Residual live cost —
  ~7.7–8.8s generate, ~93% in the map's segment-merge churn (431 sub-segment rebuilds /
  3,895 topic extractions per generate) — recorded in ROADMAP item 11 as the follow-up
  lever, with numbers and contexts in TROUBLESHOOTING.
- Review arc, full tally: Tiers 1–2 inline (1 WARN fixed), Tier 3 opus (5 lenses + 2
  skeptics: 19 findings, 0 false positives, 1 CRITICAL — the S5 panel-provenance hole),
  then **five GitHub Codex rounds: 5 findings, 0 false positives, all in arc-written
  code, zero in the v12.4 core** (the identity-key ladder ×3, a probe mis-attribution,
  the same-conversation release point). DEC-038 distills the standing rules. Artifact:
  `reviews/review-2026-07-31-v12.4-perf.md`.

## [12.3 — Summary/Export Fixtures: the Dead Zone Gets Executed] — 2026-07-30

**Branch:** `feat/summary-export-fixtures`

### Problem

Mutation testing had proven — and DEC-029 recorded — that the Summary, Export and Tools
surfaces had **zero test execution**: replacing `_sumBuildTimeline`, `_sumScrollToElement`,
`_exportFromIndex` or `ciIndexStamp` with an unconditional `throw` left the suite green.
Re-measured on this release's parent commit: **516/516 green with all four throwing at once**
(Chromium, 2026-07-30). Roughly 1,000 lines of v12.0's release — written during a review loop
whose only verification was the next round reading it — carried an entirely unearned suite
number.

### Fix

- **Test-contract attributes (additive, live code):** `sum-generate`, `sum-results`,
  `sum-stats` (+ machine-readable `data-acn-sum-total/user/ai`), `sum-segment`
  (+ `data-acn-sum-start/end` timeline span), `tool-export` (+ `data-acn-export` id),
  `toast`.
- **Harness download capture:** patches `URL.createObjectURL` + anchor `click` in-page to
  capture `{filename, blob}` from `downloadFile()` — engine-agnostic, no Playwright
  download machinery.
- **Eight assertions across seven fixtures**, all **mutant-gated** (no live bug was being
  fixed): S1 summary stats cover the whole conversation (81/40/41 from 3 mounted turns,
  furthest segment end pinned to the last timeline entry) plus the regenerate gate (the
  panel auto-generates on open, so only a node-replacing second click proves the
  `sum-generate` attribute is on the live button); S2 a segment click reaches an UNMOUNTED
  target through the jump bridge (the carried-over summary-click-after-recycling case);
  S3 a mounted target resolves without refusing; S4 the stale-stamp guard refuses against
  a REAL, **uuid-observed** conversation switch (claude is `spa:false` — the switch has to
  be scroll-nudged into existence; the shim records the requested conversation uuid because
  the bare fetch counter is uuid-blind, and the switch-back is asserted separately);
  E1 the full export is index-complete AND self-consistent; E2 the degraded export says
  so with a header total EXACTLY equal to the derived window size (`2·userWindowSize+1` —
  round 2 proved every looser bound vacuous on this deterministic mock); E3 the summary
  export carries index-complete stats. A **FIXTURE PRESENCE** check makes any of these
  silently not running a hard failure.

### Verification — including a Tier 3 round that mattered

The local pipeline's five-lens opus round (skeptic-verified) found **2 CRITICALs in the
first version of this batch**: E2 was nested where its only entry could never reach it —
unreachable, green, and claimed as coverage — and the harness served pages without a
charset, so every literal non-ASCII character in the inlined userscript was windows-1252
mojibake (E2 would have been the first assertion ever to compare one). Also fixed from
that round: a readiness probe polling an attribute on the wrong element (0ms no-op), the
unreal S4 switch above, a vacuous self-consistency check, hardcoded bounds, panel-toggle
races, and an `orbPanel` freeze that quietly stopped the nav list re-rendering for the
pre-existing tests downstream. Full detail: `reviews/review-2026-07-30-0a63780.md`.

Each of the four dead-zone functions was then mutated **individually against the committed
state**: `ciIndexStamp` and `_sumBuildTimeline` kill generation (S1 + cascade),
`_sumScrollToElement` kills exactly the three click fixtures, `_exportFromIndex` kills
exactly E1. The regenerate gate and presence check were mutation-verified separately.
`busySeen` is reported but never asserted — it raced the poll cadence between two
identical local runs (the DEC-025 shape).

### Deliberately not done, with reasons on the record

- **Gemini AI selector re-chain — deferred by measurement.** All 12 live conversations on
  the test account have text-empty response-footers, so the only over-capture vs
  `.model-response-text` is the "Gemini said" h2 that v12.2 already strips. No assertion
  grounded in measured data can distinguish the selectors (DEC-032: unprovable), and
  inventing footer text for the mock would manufacture evidence. Re-opens the day a
  text-bearing footer is observed.
- **Known-remaining debt, recorded in the fixture comment:** `exportBookmarks()` and the
  Tools gallery/commands sections are still unexecuted.
- **Carried-over jump/backoff fixture batch** (unmatchable-cluster/HEAD, assistant-TAIL,
  GM-shim backoff classes) — split to a follow-up to keep this PR reviewable.

### Post-merge (2026-07-30)

Merged as PR #63 after the owner's live confirmation at `6e24eea` — all seven checklist items,
including the one the harness structurally cannot test (a real export download through the
Tampermonkey sandbox on Firefox). GitHub Codex needed **zero fix rounds** (auto 👍 + explicit
"no major issues"; v12.0 took 24 rounds, v12.1 took 7) — the first data point for the Tier 3
backend experiment, recorded in `reviews/review-2026-07-30-0a63780.md`. The same live test
surfaced an OPEN finding: Summary generate/export near-freezes Firefox on long conversations,
consistent since v12.0 — see `TROUBLESHOOTING.md` (OPEN entry) and ROADMAP item 11.

---

## [12.2 — Gemini: Strip Angular's Hidden Sender Labels] — 2026-07-30

**Branch:** `fix/gemini-hidden-labels`

### Problem

Every question in the Navigate panel on gemini.google.com was prefixed *"You said"*, reported
by the owner and reproduced the same day. Root cause: Gemini added hidden screen-reader sender
labels between Feb and Jul 2026 — `span.cdk-visually-hidden.screen-reader-user-query-label`
("You said") as the **first child of `div.query-text`**, our primary selector target, and an
`h2` "Gemini said" equivalent inside `.response-content`. `_cleanText()` strips hidden labels
by class but only knew `sr-only`; Angular CDK's `cdk-visually-hidden` passed through every
reader — Navigate, Search, Export, Summary, and bookmark hash inputs.

### Fix

`_isSrOnlyClassList` now also matches `cdk-visually-hidden` (whole-token regex; the same
predicate serves `_cleanText` and the export walker, so one change covers every surface), and
`_cleanText`'s fast-path selector gained `.cdk-visually-hidden` to keep the two paths agreeing.
Firebase Studio — the other Angular platform — gets the same protection.

### Verification

- Mock rebuilt from the Jul 30 live measurement (labels at their real positions, AI turn
  restructure, whitespace-free label/text adjacency). New opt-in `expectedFirstQuestion`
  assertion: **red on the unfixed code with exactly the live symptom**
  (`"You saidHow do neural networks learn?"`), green with the fix, mutation-verified against
  the slow-path regex. Fast-path half recorded in the fixture as test debt (proving it means
  racing icon injection — the DEC-025 shape).
- Bookmark ripple covered by existing machinery: `_bmLegacyIdSet`'s `_textAsLegacy` candidate
  reproduces the label-included read, so leak-era Gemini bookmarks keep matching. No migration.

### Also measured, documented, deliberately not fixed here

The AI primary selector `div.model-response-text` is dead on live Gemini (class moved to a
`structured-content-container` element); the chain survives on `.response-content`, which
over-captures the label announcer (now stripped) and the response footer (visible, not
stripped — unmeasured). Re-chain deferred to the Summary/Export fixture batch where AI text
gains its first assertions (DEC-032: an unassertable fix is unprovable). Also: **no Gemini
virtualization at n≤10** — measured live at every scroll position with held references; the
"CONTESTED" entry in `DOM-REFERENCE.md`'s status table is resolved at that scale and remains
open beyond it (the scroller is an `<infinite-scroller>`).

---

## [12.1 — Legacy Bookmark Recovery] — 2026-07-29

**Branch:** `feat/v12.1` | **Last code commit:** `3c63c86` | **PR:** #59

### Problem

v12.0 gave Navigate, Search and Export the whole conversation through the API index. Bookmarks
did not follow. A pre-v12.0 record keys to a content hash with no uuid, and only a uuid lets
`orbScrollToBookmark` enter the jump bridge that pages the virtualizer to an unmounted message —
so those bookmarks resolved **only while their message happened to be on screen**. With ~3–7 of
147 turns mounted, that is never. Silently dead, in a released version, and the first bug report
after any Greasy Fork or Reddit push.

### Fix — an evidence ladder (DEC-034)

Four channels, all sender-scoped:

| Channel | Class | Rule |
|---|---|---|
| A | inference | preview is a prefix of the message text |
| B | inference | the message's first 40 chars appear anywhere in the preview |
| C | inference | preview matches a thinking-block **activity summary** (40-char bidirectional probe) |
| Harvest | **proof** | the stored `contentHash` reproduces against mounted rendered text |

A/B/C are uniqueness-gated and floored; the harvest cannot guess, so it is exempt. Refusing is
recoverable, a wrong binding is not — every gate resolves that way.

### The measurement that made it work

The first attempt recovered **7 of 16** — the ones whose preview began with our own `⚑` glyph
(pre-v12.0 previews predate the `_cleanText` strip). The other 9 were Claude's collapsed
**activity summary**, which describes the message rather than quoting it. Those were called
unrecoverable. That was wrong: the preview is a faithful capture of a *different field*, and
that field rides in the payload's thinking blocks — which `ciBuildIndex` already walked for
`thinkingChars` and discarded.

Rather than guess a third time, the real 297-message conversation was fetched through Chromium
with the userscript's own URL parameters. **61 thinking blocks, 55 carrying
`summaries:[{summary}]`** — hypothesis confirmed. And the DOM header **truncates** the summary
for display, so the captured preview holds a truncated (usually doubled) copy while the payload
holds the full text: whole-string prefix matching fails in both directions on 3 of the 6 live
shapes. A 40-char bidirectional probe binds all 6, each uniquely. Live result: **16/16**.

### Label vs key

Owner feedback after recovery: a summary-labelled row identifies the record to the code but not
to the human. The stored preview now stays as matching evidence and is never rewritten, while
the panel and the bookmarks export derive their label — and the Q#/A# badge — from the index by
uuid at render time. A migrated record had been rendering **"A#91" in an 8-message
conversation**; human ordinals now count `_questions` so the badge agrees with the Navigate list.

### Review — 36 raw findings, 21 verified, then 7 Codex rounds to a clean round

Two CRITICALs. **Rule C's reverse probe had no floor on the preview** — the needle is
`want.substring(0, 40)`, which is only 40 chars when the preview *has* 40, so a short preview
degraded it to an unbounded substring test and bound permanently on incidental overlap; the
comment asserted "uniqueness is the gate that makes 40 chars safe" while the code was not using
40 chars. And **inference committed before proof and destroyed it** (DEC-035):
`_bmCommitLegacyUpgrade` overwrote the `contentHash` the proof channel needs, so a wrong guess
became permanent and unverifiable. The hash is now preserved as `legacyHash`, records carry
`boundBy: proof|inference`, and the harvest may correct an inference binding.

Also fixed: a harvest-bound record rendered an *inactive* flag, so clicking it deleted the record
just recovered; the panel fingerprint omitted every index-derived input, freezing labels for a
session; the export sorted by the stale ordinal while labelling with the derived one;
`ciInvalidate` dropped the normalization memo's stamp but not its payload; a string-valued
`summaries` would have iterated per character; a bare catch hid a permanent failure; a throw in
migration aborted the rest of the scan and was never retried.

The Codex cycle then caught migration running before `_questions = indexed` (human ordinals read
the previous conversation), a correction leaving the wrong row's flag active (clicking it would
add a *second* bookmark for the wrong message), the diagnostic mislabelling ambiguous records,
and `ACN_VERSION` still reading `12.0`. It also aimed **DEC-032 at this release's own chip
fixture** — the bounds tolerated a range, so the knob could go vacuous again. It now asserts the
modelled property and is mutation-verified.

Two later rounds, both triggered on **documentation** pushes, found defects in the *fixes*: an
exact-hash match on the bookmark click path was recorded as `inference` rather than `proof`, so
`_bmPendingLegacy` never cleared and every new mount window re-read the whole store to re-prove an
already-proven record; and the recycling assertion's `chipSlack` floor was written as a bare `>=`,
so it also accepted mounted counts *above* the window — a mock that stopped unmounting would have
passed the check that exists to prove it unmounts. Final ledger: **8 findings across 7 rounds, zero
false positives, 4 pre-existing / 4 cycle-introduced.** Parity is the DEC-029 stop signal; round 7
came back clean, so it converged rather than being cut off.

### Results

**Live-confirmed by the owner on Firefox + Tampermonkey at `3c63c86`**: every bookmark row shows
message text, and clicking a row lands on that message. Suite:
**515/515 across 25 platform entries**, Chromium and Firefox (from 455/455 across 23). New
fixture knobs: `chipRows`, `shortAnswerRows`, `summaryRows`, `seedBookmarks`,
`identicalAnswerRows`, `failFetchAfter`, `apiLatencyMs`. The uniqueness gate — the only defence
against a permanent silent mis-binding — went from zero coverage to asserted.

### Known limitations

Summary, Tools and Export still have **zero test execution** (mutation-proven). "A harvest-bound
record renders an ACTIVE flag" is deliberately unasserted and recorded as such in the fixture:
the bound row is not reliably mounted when the panel is read, so every available assertion passes
by finding no icons. Rule C's payload shape is measured on n=1 conversation; the diagnostic's
`summaries=` count is the regression signal.

---

## [12.0 — API-Backed Conversation Index: Claude Virtualized Its Message List] — 2026-07-26

**Branch:** `feat/v12.0-conversation-index`

Message enumeration on Claude now comes from Claude's own conversation JSON, not from the DOM. Adds a fourth platform-risk category (Layer 4: State Breaks), refreshes the Claude selectors, migrates bookmarks to message UUIDs, fixes a ~35x context-tracking undercount, and adds the first virtualizing test mock.

---

### Problem

The navigator's question list showed only 3–6 questions on claude.ai regardless of how long the conversation actually was, and the set changed as the user scrolled — it tracked the viewport, not the conversation. Measured on a real conversation: **the panel displayed 4 questions; the conversation contained 147.** About 3% coverage.

The reported bug was Navigate, but every feature resting on a full-page scan was affected:

- **Export** silently produced truncated files, with a header reading `**Messages:** 8` that looked authoritative. Ranked highest severity: a short nav list is visible to the user, a truncated export file is not.
- **Search** could only match text currently mounted, so most searches returned nothing.
- **Summary** segmented a fraction of the conversation, making the D2 nested bracket map wrong.
- **Context tracking** undercounted by roughly 35x, which is the real cause of the long-standing "turn counter red but context shows 19%" mismatch that PR #47 only partially addressed.
- **Bookmarks** silently stopped matching their own messages, and worse, the positional fallback scrolled to an *unrelated* message and highlighted it as if correct.

---

### Root cause

Claude's web app virtualizes the message list **with recycling**. Only a window of roughly 3–5 user turns is mounted at any moment; everything outside it is unmounted and torn down.

Live measurements on a 96-turn conversation:

| Probe | Result |
|---|---|
| `[data-testid="user-message"]` mounted | **3** of 96 |
| Scroll sweep at 0 / 25 / 50 / 75 / 100% | same 3 mounted at every position |
| Cumulative unique turns seen | **3** — never accumulated |
| `window.scrollY` | `0` throughout (inner container scrolls) |
| Scroll container | `scrollHeight` 124,064 / `clientHeight` 746 (166x) |

The non-accumulation is what distinguishes this from lazy loading, which accumulates and retains. This recycles.

**The DOM is no longer a complete record of the conversation.** No selector change could fix that — the data is not in the document at any selector.

---

### Why this needed a new risk category

The existing model in ROADMAP.md documented three layers: DOM breaks (selectors stop matching), Feature breaks (platform ships a competing feature), Execution breaks (our code kills the host page). This fits none of them. The selectors matched. The script ran. No competing feature shipped. **The rendering layer withdrew the data itself.**

Added as **Layer 4: State Breaks** — the platform continues to hold the full data but stops exposing it to the DOM. Its defining property is that it *reports success on a fraction of the data*: Layers 1–3 all announce themselves with empty results, a visible conflict, or a dead page, while Layer 4 returns a plausible, non-empty, entirely wrong answer. See DEC-022.

---

### Fix — API-backed conversation index

Claude's own client downloads the entire conversation as JSON on page load and then chooses to render a small window of it. The complete data was in the browser the whole time; this was never a data-availability problem, only a rendering-layer decision.

```
GET /api/organizations/{org}/chat_conversations/{cid}
    ?tree=True&rendering_mode=messages&render_all_tools=true&consistency=strong
```

Verified: HTTP 200, 3,289,821 bytes, ~2.1 s, 297 messages. No `anthropic-client-*` headers required — which matters, since `anthropic-client-sha` looks like a build hash that would rotate every deploy.

**This is not fetch interception.** It is an ordinary outbound `GM_xmlhttpRequest`: it replaces no page global, the page never touches our Promise, and nothing crosses back into the page compartment. The Firefox cross-compartment failure that forced DEC-019 and DEC-020 does not apply. (DEC-020 rejected `GM_xmlhttpRequest` as a way to *intercept* existing traffic; that rejection stands and is unrelated.)

#### The conversation is a tree, not a list

`parent_message_uuid` is on every message. Editing or regenerating creates a branch, so `chat_messages` contains abandoned branches alongside the live conversation. Naively listing every `sender === 'human'` message would surface questions the user edited away — presenting discarded content as current, which is arguably worse than showing too few.

`current_leaf_message_uuid` is the authoritative tip. The walk goes leaf → root via `parent_message_uuid`, then reverses. The newest-leaf heuristic exists only as a logged fallback.

Verified against a 2-leaf fixture — all six expected values matched exactly:

| Metric | Expected | Got |
|---|---|---|
| Total messages | 297 | 297 |
| Total human turns | 148 | 148 |
| Leaf nodes | 2 | 2 |
| Active path length | 295 | 295 |
| **Active human turns** | **147** | **147** |
| Abandoned branch | 2 | 2 |

#### Three findings that changed the design

1. **The top-level `text` field is empty on every message** — 0 of 192 non-empty. Content lives in `content[]` blocks (`text`, `thinking`, `tool_use`, `tool_result`). Building the index from `text` as originally specified would have rendered 147 blank rows.
2. **~10% of human turns have no text block at all.** Large pastes become a `txt` attachment with an empty `file_name` and the body in `attachments[].extracted_content` — 14 of 147 turns on the fixture. `ciExtractText()` falls back through attachments, then file names.
3. **Root messages carry a sentinel parent**, `00000000-0000-4000-8000-000000000000`, not `null`. The walk tests for it explicitly via `CI_ROOT_PARENT_UUID` rather than relying on the uuid merely being absent from the map.

---

### Also fixed: a Layer 1 break hiding underneath

Live re-inspection found the Claude selectors had *also* drifted, and the fallback chain had been silently absorbing it:

| Selector | Chain position | Live count |
|---|---|---|
| `[data-testid="user-human-turn"]` | primary | **0** |
| `[data-testid="user-message"]` | fallback 1 | **3** ✅ |
| `.font-user-message` | fallback 2 | **0** |
| `[data-testid="user_message"]` | fallback 3 | **0** |
| `.font-claude-response` | AI primary | **5** ✅ |
| `[data-testid$="-turn"]` | AI last resort | **0** |

Both chains were surviving on a single link each. `data-testid="user-message"` has also **moved** — it used to sit on the turn wrapper and is now on the inner content node. `.font-user-message` stopped matching because the class is now `!font-user-message` (Tailwind important prefix), which requires escaping in a selector.

---

### Also fixed

- **Bookmarks migrated to message UUIDs (schema 2).** Bookmarks hashed `(text, DOM index)`, where the index is a position in the live NodeList. Under recycling that changes as the user scrolls, so records stopped matching their own messages. The `els[bookmark.msgIndex]` positional fallback was worse than useless — with ~3 of 147 turns mounted it resolved to an unrelated message and scrolled to it as if correct. That fallback is now gone; failing visibly beats a confident wrong answer. Legacy records migrate to a uuid the first time they are positively identified, and the pre-v12.0 hash input is still recognised so existing Emergent/ChatGPT bookmarks survive.
- **Context tracking undercount.** Path A and Path B both read `innerText` off the scroll container, seeing only the mounted window. The existing virtual-scroll coverage correction could never help: `_questions` is rebuilt from live DOM on every scan, so `nInDOM / _questions.length` was always exactly 1.0 and the correction was a no-op. Now driven from the index. Thinking tokens now come from real `content[]` thinking blocks instead of an `[aria-expanded] × 600` heuristic that could only see mounted blocks. This matters most on Firefox, where Path B is the *only* path (DEC-020).
- **Timeline ordering.** `buildTimeline()` and `_sumBuildTimeline()` sorted with `compareDocumentPosition`, which returns `DOCUMENT_POSITION_DISCONNECTED` for detached nodes — matching neither FOLLOWING nor PRECEDING, so the comparator returned 0 and the sort silently degraded to arbitrary order. Export and Summary could emit messages *out of sequence*, not merely incomplete.
- **Org UUID resolution.** `fetchClaudeUsage()` took `orgs[0]` — a positional guess that returned another organization's usage numbers for anyone in more than one org. Now: `lastActiveOrg` cookie → `/api/organizations` ranked by the `chat` capability → validated by use, since a wrong org 404s on the conversation fetch. Cached per account.
- **`You said:` strip.** The old pattern `/^You said\s*/i` could not match a colon, leaving a stray `": "` on every ChatGPT question. Corrected to `/^\s*You said:?\s*/i`. (The garbled text originally reported for Claude did not reproduce — the current selector chain resolves to a clean inner node with no sr-only descendants.)
- **`ACN_VERSION` was stale at `11.5`** while the header read 11.8; the version-sync commit had only touched documentation.

---

### Degraded mode is visible, by design

Silent degradation is what let this bug hide. When the index is unavailable the panel renders a `data-acn-index-status` banner reading *"Showing only on-screen messages — full history unavailable"* with the reason, and the export header is stamped `**Source:** on-screen messages only — DEGRADED` with an explicit warning block. The `truncated` flag and any use of the leaf-inference fallback are surfaced the same way.

---

### Jump-to-message under virtualization

Listing 147 questions is only half the feature. `scrollIntoView` cannot work on a node that is not mounted, and ~97% of a long conversation is unmounted, so clicking a question returned *"not currently rendered"* for almost every entry. A navigator that lists 147 destinations and can reach 5 of them is not a navigator.

**The virtualizer hands us the answer.** Live inspection found Claude's virtualizer ("rocksteady") tags every rendered row with `data-index` — contiguous, 0-based, covering both senders — plus `aria-posinset` / `aria-setsize` on a `role="article"` wrapper, `role="feed"` on the list, and `data-autoscroll-container="true"` on the scroller. Mapping a DOM node to a conversation position therefore needs **no text matching at all**, which removes the entire contamination class that produced a CRITICAL earlier in this release.

The jump is a settle loop: estimate an offset, scroll, read which rows actually mounted, interpolate again from that real anchor. Measured constraints that shaped it:

| Measurement | Consequence for the design |
|---|---|
| `scrollHeight` drifts **12,050 px / 3.2%**, monotonically decreasing as rows are measured | ~9–10 messages of error. Re-normalise every iteration; never cache an absolute pixel offset |
| The mounted set is **non-contiguous** — the last ~3 rows stay mounted at every scroll position | Landing detection uses the cluster nearest the scroll position and excludes the pinned tail. Plain set membership would report a false hit for tail indices from anywhere |
| Settle: median 309 ms, max 668 ms | 800 ms cap with early exit |
| Mount window 3–10 rows | ±5 row tolerance |
| A hidden tab throttles rAF entirely; the virtualizer stops running | Runtime `visibilityState` guard — the loop cannot converge while hidden |
| The dispatch causes a reproducible ~6-row overshoot (3 repeated runs) | **Reposition only.** No synthetic scroll event — see DEC-024 |
| The landed position is a constant −360 px off the requested one | Read actual `scrollTop` after every move; never trust the requested value |

The offset between `data-index` and the conversation path is **never hardcoded**. It is re-derived on every jump from *every* mounted user row, and all of them must agree; ambiguous duplicate text is skipped rather than allowed to vote, and disagreement refuses the conversion rather than jumping somewhere wrong.

**Two dead ends, both documented rather than quietly dropped.** The synthetic scroll
event was carried for most of Phase 3 on the strength of a single Chromium measurement —
taken, it turned out, in a hidden window where the virtualizer does not run at all. Three
repeated runs of the same probe then showed the dispatch causes a real, reproducible
~6-row overshoot, visible in landing *cluster identity* rather than in pixel drift. And a
probe verdict of "pin/autoscroll is fighting the jump" was wrong: scroll position and
cluster identity were static across 3.2 s, and the drift ran *away* from the bottom while
a pin pulls toward it. The cause of both was `scrollHeight` re-normalisation. DEC-024
records the data so neither is re-derived.

Investigated and rejected: an imperative `scrollToIndex`. The container's React ref exposes `getScrollContainer` / `scrollToBottom` / `setPinToBottom` / `isPinned`, but no index API — and the component is minified to `Oj`, which renames every deploy. Coupling to it would be the Layer 3 hazard DEC-019 punished.

Bookmarks now route through the same path, resolving by message uuid. The positional `els[bookmark.msgIndex]` fallback is **deleted**.

### Post-freeze live-test fixes (2026-07-27)

The owner's six-target live confirmation passed except Q#1 — the attachment-chip message
at the path head, where its own text is API-only and no lower neighbours exist to bracket
with. Fixed by **by-construction extreme resolution**: the first renderable human entry IS
row 0 and the last IS the final row, no text or pairs required (the gate is the target's
sender, not the global predicate-warned flag — a mid-conversation anomaly must not disable
head resolution; caught by a pair-free mutant). **Q#1 re-tested live: PASSED.**

Proactively hardened the symmetric risk (mid-conversation chip flanked by unmatchable
rows): the session anchor store now participates in arrival resolution, exactness-gated on
the strict anchors-only inverse. Post-closure Codex comments addressed without re-opening
the review loop: conversation-map segment clicks (element binding + jump bridge) and
cross-conversation leaks of SSE thinking totals and the staleness signature.

### Summary and Export: three post-closure Codex findings (2026-07-27, second batch)

Three P2 comments, all on surfaces that consume the index rather than build it. The first
is a correctness defect of the class this release exists to eliminate.

**1. Summary clicks trusted a stale element (the one that mattered).** Summary items bind
their DOM element when the summary is *generated*; the panel outlives that snapshot and the
virtualizer recycles rows behind the user. By click time the captured node could be detached
— `scrollIntoView` silently doing nothing — or, worse, still connected while displaying a
*different* message, scrolling to and highlighting the wrong turn. That is precisely the
"never a wrong jump" invariant DEC-027 is built around, arrived at from the opposite
direction: not a jump that resolves incorrectly, but a jump that never re-resolves at all.

Fixed by discarding the cached element on indexed chats and re-resolving from the path index
at every click. To keep the release's ONE MATCHER property, the 3a/3b resolution body was
extracted out of `_relocateQuestionElement` into `ciResolveMountedByPathIndex(pathIdx)` and
both callers now share it, rather than growing a second matcher that could drift. Items that
predate the index (summary generated before the fetch resolved, so no path index exists to
re-resolve against) now refuse with a toast instead of gambling on the cached node.

**2. Off-screen code-inventory clicks were silent no-ops.** Fenced blocks recovered from
unmounted responses carry `element: null`, and the renderer called the scroll helper without
an index, so every recovered off-screen block was inert — while the index could jump straight
to its message. The trap here is that the inventory's existing `msgIndex` is an
*assistant-only ordinal*, not a path position; passing it through would have produced a
confident jump to an unrelated message. A separately-named `pathIdx` is threaded from the
index-backed build instead, and the two are never interchangeable by construction.

**3. Index-backed exports omitted provisional turns while claiming completeness.** A prompt
sent after the current API snapshot is merged into `_questions` only, so the exporter —
which serializes `_ciFullPath` — dropped it from a file headed "complete conversation history
(API)". Same severity logic as the original v12.0 export bug: an omission from an
authoritative-looking file is invisible to its reader. Pending turns are now emitted, counted,
and labelled, with a warning that an in-flight reply is not included.

**Verification and its limits.** 374/374 on Chromium and Firefox. Mutation-verifying the
refactor produced a finding worth recording: forcing `ciResolveMountedByPathIndex` to always
return `null` **still passes all 222 acceptance jumps**, because resolve-on-arrival catches
the miss and lands correctly anyway. The fast path is a latency optimization, not a
correctness dependency — defence in depth working as designed, and also the reason the suite
cannot fixture it. These three fixes are suite-green and logic-verified but **unfixtured**,
the same category as rounds 14–23 (see HANDOFF §J).

### Local Tier 3 review before merge — two CRITICALs that a 23-round review missed

Run at the owner's direction before merging. Five independent lenses, opus backend, scope
preamble enforced; every finding re-verified against source before any fix. It found more
than the batch above, and the two most serious findings were **pre-existing v12.0 bugs on
the ordinary load path**, not regressions from the batch.

**1. Unbounded synchronous recursion on every index load.** `ciLoadIndex` invokes its
callback *synchronously* on the in-flight early return, and `_ciConversationId` is assigned
only on success or degrade — so it stays null for the whole fetch window and
`scanConversation`'s not-ready guard stays true. A second scan landing in that window
recurses: `scanConversation → ciLoadIndex → done(false) → scanConversation → …` until
`RangeError: Maximum call stack size exceeded`, which escapes `scanConversation` so not
even the DOM fallback runs. The fetch is ~2.1s against a 500ms mutation debounce, so this
fired on essentially every page load and every conversation switch.

**2. Success-driven refetch loop.** `_ciAssistantStale()` returns true once a signature
repeats and never clears it, so the resync fires, succeeds, observes the same mismatch, and
fires again — the full payload re-downloaded every ~15.5s, indefinitely, on a completely
idle page. Rendered tool output appears in DOM text but deliberately not in the API's text
blocks, so any artifact/tool-bearing answer mismatches *by construction*; the growth
disjunct had no `toolChars` guard, unlike the suffix one. The exponential backoff could
never engage: it classifies *failures*, and this loop is driven entirely by successes. The
comment at its own declaration describes this exact cost ("hundreds of MB per hour on an
open tab") as the thing backoff was added to prevent.

Both are fixed, and both were **reproduced before being fixed** (DEC-027): the recursion by
raising the fixture's API latency from 5ms to the measured ~2.1s, the loop by giving one
assistant answer tool shape. Old build → RangeError storm and 5 fetches in 50s idle at a
steady 15.5s cadence. Fixed build → clean, and 2 fetches then silence.

**Why a 23-round review missed both: the fixture's own defaults made them unreachable.**
Nothing about the userscript changed between the failing and passing runs above — only a
constant in the harness. That is recorded as **DEC-028: a fixture's defaults are part of
the finding**, the measurement-context rule applied to the test suite itself. Both
reproductions are now permanent entries (*slow API — load recursion guard*, *tool-shaped
row — refetch loop guard*), taking the suite to **427 tests across 22 platform entries**.

The review also found that the batch above had, in closing one wrong-jump, opened another:
discarding the cached element meant a *stale index* drove a real jump, so after a
conversation switch — which on Claude tears nothing down (`spa: false`) — every summary item
became a confident jump into the new conversation at the old one's ordinal. Fixed with
`ciIndexStamp()` (conversation uuid + `_ciIndexGen`, the pair Navigate and Search already
fingerprint on), captured at generation and compared on every click. A follow-on hole found
during the contract sweep: `getSummaryForExport()` also calls `generateFullSummary()`, so
stamping inside the generator let an *export* re-validate a stale panel — the stamp now
travels on the returned data and is committed only by the render.

Smaller findings fixed in the same pass: non-rendering entries (interrupted generations,
no `stop_reason`) could be jump targets even though they have no virtualizer row, so
resolution landed on a neighbour and reported success — Search already excluded them for
exactly this reason; the hand-rolled outline had no re-entrancy guard and could latch
permanently onto a recycled row (now `orbFlashElement`); the Summary panel was a jump
initiator outside `orbSetJumpBusy`; and `_ciLastRefetchAt`/`_ciRetryDelayMs` survived
`ciInvalidate`, letting one conversation inherit another's cooldown and backoff.

**Honest limit on all of it:** the test-integrity lens proved by mutation that replacing
`_sumBuildTimeline`, `_sumScrollToElement`, `_exportFromIndex` and `ciIndexStamp` with
unconditional `throw` still passes 374/374 — no test opens the summary or tools panel at
all. The two new guard entries cover the load path; the summary/export surface remains
unfixtured and is v12.1's first task.

### Second GitHub Codex cycle — 24 rounds, 40 findings, zero false positives

Run after the local Tier 3 gate, on a renewed token budget. **Every finding in all 24
rounds was verified real against source; not one was a false positive.** Suite grew from
374/374 across 20 entries to **455/455 across 23**.

The findings fall into four groups.

**Shipped defects the earlier 23-round cycle missed** (rounds 1, 6, 13, 16, 21, 24):
leaving a conversation never released its index, so multi-megabyte state was retained on
Claude's home/projects routes (`ciIsClaudeChat()` requires the `/chat/<uuid>` path, so the
invalidation nested inside it never ran); the edited-prompt staleness signature carried no
content fingerprint; a mid-generation snapshot was labelled "complete conversation history
(API)" while omitting the reply on screen; **the staleness check compared only the first
200 characters** — `_normalizeCompare` caps there, so the R17 suffix probe had been
examining the end of a *prefix* since the day it was written; exports silently dropped
`tool_use`/`tool_result` payloads while claiming completeness; and the context bar's
`max()` of indexed-vs-SSE thinking discarded the newest response's thinking whenever the
indexed history was larger — the normal case after opening an old conversation.

**A privacy regression this release introduced** (round 12, P1): a provisional bookmark
stored the *entire* prompt text in `GM_setValue`, contradicting README's guarantee. Replaced
with a hash — migration only ever compared the text, so a hash suffices. Checking that
claim revealed the README was already wrong about the 120-character `preview` bookmarks have
always stored; corrected explicitly rather than quietly rewritten.

**Wrong-jump paths in surfaces that trust cached DOM nodes** (rounds 5, 7, 10, 14, 15, 18,
20, 22): a still-*connected* node is not evidence of identity under recycling. Fixed in the
summary (degraded sessions), Search (both indexed and non-indexed), and bookmark identity —
including three cases where a *prefix* comparison accepted a recycled node, and two where
row identity was trusted without checking the row's content.

**Fixes that broke or under-delivered and had to be re-fixed** (rounds 3, 4, 9, 10, 12, 19,
22, 23) — the most useful group, because it shows what review catches that reasoning does
not:

- Round 8's snapshot-retention guard was **inert**: `ciSetDegraded()` sets
  `_ciStatus = 'degraded'` on its first line, and the guard tested `_ciStatus === 'ready'`
  further down. The commit message described behaviour the code did not have. Round 9 fixed
  it *and shipped a fixture*, because that was the second inert attempt in the same place.
- The consumed-signature idea took four iterations (rounds 2 → 8 → 12 → 23) before landing
  on a principled rule: **a signature is consumed only when it survives its own refetch.**
  Clearing on rebuild or keying by index generation both reinstate the infinite refetch
  loop; suppressing on trigger pins consumers to the wrong branch when cycling regenerated
  alternatives. Survival is the only discriminator that separates "unfixable by
  construction" from "genuine staleness, already resolved".
- Round 18 gave the live tail response an element so it would be searchable, which let a
  connected-but-recycled node bypass both guards — fixed in round 22 by making indexed
  targets *always* re-resolve.

**Where the loop was stopped, and why.** After 24 rounds the arithmetic mattered more than
the count: roughly **19 findings were pre-existing v12.0 defects, and roughly 23 were defects
in fixes made during this cycle.** Nineteen genuine defects in a 4,567-line release that had
already had 23 Codex rounds plus a Tier 3 pass is about one per 240 lines — unremarkable for
a release this intricate. But the cycle had added **1,018 lines** (22% of the release) into a
surface the test suite provably does not execute, so each fix's only verification was the next
round reading it. Several mechanisms took four or five iterations to stabilise. At that point
the loop was manufacturing risk rather than reducing it, and the correct exit was to stop
changing code and get a real signal: live verification, then fixtures for the untested
surface as v12.1's first task.

One deliberate hardening was applied on the way out, not from a finding: provisional bookmark
migration now binds **only when the message text is unique in the path.** It was the single
path in the cycle that writes persistent data with no test, and a wrong binding is wrong
forever — a duplicate-text prompt now stays provisional and resolves while mounted instead.

Three new suite entries came out of it, all **ancestor-gated** (they fail on a real commit,
not a mutant): the slow-API recursion guard, the tool-shaped refetch-loop guard, and the
refresh-failure retention guard. One test metric was also corrected: the runaway-loop
assertion counted *all* fetches, which broke once failed refreshes correctly began retrying
— the property is about *successful* refetches re-triggering themselves.

### Resolve-on-arrival (the final jump design)

**Problem.** Second live test: jumps failed on targets whose neighbourhoods don't
uniquely text-match globally (6–9s of byte-identical iterations, `ambiguous-mapping`),
while both sides of the mapping step resolved fine. **Root cause was structural:** the
design demanded a GLOBAL answer ("the exact dataIndex") before moving, where the
ambiguity (U = pathLength − aria-setsize unrendered entries) is smaller than the mount
window itself.

**Method.** Aim with the predicate seed, land, resolve ON ARRIVAL against the ~7 mounted
rows: the target's own text first (which cannot select a different message — matching is
the verification), window-local offset pairs second, a bounded shift third. One matcher
serves the settle loop and the fast path; one arrival path serves extremes and everything
else. **Density-dependence was the disease:** every estimator that measured real local
heights failed (span-mean overshot 10x through a 15,000px row; median understepped 4x),
because the virtualizer positions unmeasured rows at its ESTIMATE — its own density
(`scrollHeight/totalRows`) is the only correct one, and bisection between straddling
landings needs no density assumption at all.

**Proof.** Mock-first gate: fixtures with N=0/1/3/10 unrendered entries, duplicate short
questions, attachment-chip rows, a predicate-blind entry and a giant row. `0a30d3b`
fails 39 acceptance jumps, `1200a4b` fails 24, `5f2a8be` passes **222/222** (avg ~330ms,
max 925ms). Live-confirmed 2026-07-27 on the 147-question conversation, Firefox.

### Screen-reader label contamination

Claude emits `"Claude responded:"` and a `"Load earlier messages"` button as `.sr-only` nodes; ChatGPT emits `"You said:"`. All of it landed in `textContent`. Only ChatGPT's was handled, by a regex in a single caller — so Claude's assistant prefix still reached Search, Export and Summary, and `extractMarkdownContent` wrote it into exported markdown.

Fixed structurally in the shared extractor: `.sr-only` and our own injected bookmark icon are removed from every text read. The `"You said:"` regex is **deleted** — no regex can distinguish the platform's label from a user message that legitimately begins with those words.

### Testing

`tests/mock-pages/claude-virtualized.html` is a new mock that holds 80 messages (40 turns) and mounts a 6-message window, genuinely removing the rest from the document. Required, not optional: **every other mock is static and mounts all its turns permanently, so the suite structurally could not fail on this bug** — it returned green throughout.

It reproduces the real virtualizer: `data-index` / `data-rs-index`, `aria-posinset` / `aria-setsize`, `role="feed"`, `data-autoscroll-container`, scroll-driven unmounting, a pinned tail producing a genuinely non-contiguous mounted set, and sr-only sender labels so the extractor is exercised against real noise.

A second entry, **`Claude (virtualized + index)`**, adds a `GM_xmlhttpRequest` fixture shim so the conversation index actually builds. This closes a gap flagged twice in review: the harness previously had no GM APIs, so org resolution, `ciBuildIndex`, branch filtering, index-backed Navigate/Search/Export and the entire jump loop were unverified by CI. The fixture deliberately carries one leading unrendered message, making the `data-index → path` offset **+1** rather than 0 — so an implementation that quietly assumes zero alignment fails in CI instead of in production.

Assertions now include:

- **Panel lists 40 turns while the DOM holds 3** — the bug and the fix in one assertion
- **Jump reaches question #1 from the bottom** — target unmounted at click, mounted after, ~200 ms
- **Mounted set is non-contiguous** — guards the pinned-tail handling
- **sr-only labels stripped** from question text
- **Mock recycles** — set changes across a scroll sweep *and* a previously-mounted node is proven `isConnected === false`

**The tests were then proven to be worthless, and rewritten.** An independent review lens
mutation-tested them: replacing the entire jump implementation with `done(false, null)`
still passed 25/25; hardcoding the index offset to 0 passed while landing at the *top* of
the conversation when asked for the *last* question; disabling all text stripping passed;
replacing the whole tree walk with `msgs.slice()` — zero branch filtering — passed 25/25;
making the busy flag a no-op passed 47/47. They described the fix instead of failing
without it.

Every assertion now checks an outcome that a broken implementation cannot produce: the
landed row must *be the right message*, the busy state must be *observed* rather than
merely absent, the mounted set must be non-contiguous *at every scroll position*, and an
abandoned branch planted in the fixture must not appear. The mock gained varied row
heights and progressive height measurement, taking `scrollHeight` drift from 0.1% to
6.28% — without it the first interpolation always landed and the entire convergence
machinery was dead code under test.

Result: **294/294 passing across 17 platform entries** (was 182 across 14).

**Live verification then failed, and CI could not have caught it.** On the real site the
jump works only on conversations short enough that the whole thing fits in the mount
window — where the target is already mounted and the settle loop never runs. Past roughly
10–20 questions it engages and thrashes for ~12 s before failing honestly.

The cause is not the estimator. `ciDeriveRowOffset()` aligns `data-index` to the
conversation path by matching **rendered DOM text** against the API's **raw markdown**;
those need not agree, and ~10% of human turns carry no API text at all. When no mounted
row matches it returns `null`, and the loop falls into a blind-probe branch that scrolls
to 1/9, 2/9 … 8/9 of the document — 8 moves at ~1.05 s each, the viewport dragged across
the whole conversation. Reproduced end to end in CI by a third virtualized entry whose
fixture text is deliberately markdown: `EXIT=no-offset-after-probes iterations=8`, 18 feed
mutations against ~20 measured live.

The same root cause produces a second defect: unmatched DOM rows are appended as
provisional questions, so the panel lists 43 where the index holds 40 and the duplicates
change as you scroll. Pinned by an explicit `KNOWN DEFECT` assertion.

Also landed: per-iteration jump instrumentation behind `localStorage.acnJumpDebug`
(`ACN_JUMP_TRACE=1` in CI), and exact handling of the extremes — target row 0 is
`scrollTop = 0` and the last row is `scrollTop = max`, never estimated.

**A rejected hypothesis, recorded because it was the leading one.** The mock's row heights
were rebuilt from Probe A's empirical distribution (25.7x spread, heavy-tailed,
autocorrelated, worst 6-row window at 0.15x the global mean) on the theory that flat
heights were letting the estimator cheat. The jump still converged on the first
interpolation — because for heights drawn from a fixed distribution the cumulative curve's
relative deviation from linear falls off as `1/sqrt(n)`, so *more* rows makes linear
interpolation *more* accurate. Height variance cannot explain a failure that worsens with
conversation length. The harder distribution was kept; the hypothesis was not.

**Then Windows CI went red, and both causes were in the harness.** The Ubuntu and macOS
jobs passed; all three Windows engines failed. Neither cause was in the userscript, and
both are worth recording because they are the same mistake at two levels.

The jump assertion resolved the row *index* durably — from `data-acn-jump-resolved`, added
precisely because the resolved element does not survive — and then read that row's *text*
straight back out of the live DOM, where it has usually been recycled away again. Whether
it was still mounted came down to machine speed: Linux landed on window `[34..39]` and
found row 38; Windows landed on `[41..46]` and did not, for an identical, correct jump.
The durable read and the fragile read were adjacent lines in the same return statement.
Identity now comes from the mock's `MESSAGES` array, and the assertion was re-checked
against the mutation it exists to catch — still fails, now deterministically (DEC-025).

Separately, `--single-process` — carried in the Chromium launch args since the suite's
first commit, for a kernel-4.4.0 sandbox this project no longer runs in — removes crash
isolation, so a single renderer fault took the whole browser down and reported **13 of 16
platforms failing**. Firefox and WebKit on the same runner reported one honest failure.
The flag did not cause the fault; it amplified one fault into fifteen and destroyed the
evidence. Removed (DEC-026).

Both belong to the measurement-context rule this release also introduced: **a green suite
on your own machine is a context-scoped finding too.** Runner OS and speed are now listed
in `CLAUDE.md` alongside page-realm-vs-sandbox and visible-vs-hidden-tab.

---

## [11.8 — Firefox: Disable Fetch Interception, Keep DOM Estimation] — 2026-03-14

**Branch:** `fix/firefox-bind-crash`

Disable SSE fetch interception entirely on Firefox. Context bar falls back to DOM estimation (Path B).

---

### Problem

v11.6's `exportFunction()` fix solved the `.bind()` crash (no more black screen), but the fetch proxy still broke Claude's internal API calls on Firefox. Symptoms: chat history empty ("Ready for your first chat?"), "Could not load connectors directory" error banner, existing conversations showing "Page not found", and `REACT_QUERY_CLIENT` errors in console.

---

### Root cause — deeper than `.bind()`

`exportFunction()` makes a sandbox function *callable* from the page context, but the function body still *executes* in the sandbox compartment. When our proxy calls `_nativeFetch.apply(this, arguments)` from within the sandbox:

1. The `arguments` passed by the page are accessed through cross-compartment wrappers
2. The return value (a `Promise<Response>`) passes back through the sandbox boundary
3. Claude's code then tries to access properties like `.length` on the Response — and Firefox blocks it with `Permission denied to access property "length"`

This isn't just about the Promise chain. Even the fire-and-forget pattern (v11.7 — calling `result.then()` as a side effect and always returning the original `result`) still failed, because the mere act of the sandbox function touching the `arguments` and calling `_nativeFetch.apply()` taints the entire pipeline.

Console errors confirmed this:
- `[REACT_QUERY_CLIENT] QueryClient error: Permission denied to access property "length"` — inside `fetchFn` in Claude's vendor bundle
- `RegistryFetchError: Registry fetch failed` — connectors API call failed
- `Error: NEXT_NOT_FOUND` — conversation data fetch failed, Next.js showed 404

---

### Alternatives investigated and rejected

1. **Inject `<script>` tag into page** — would run fetch proxy natively in page context. Rejected: Claude's CSP (`script-src 'self'`) blocks inline scripts.
2. **`GM_xmlhttpRequest`** — Tampermonkey's own HTTP API, no cross-compartment. Rejected: makes *new* requests, can't intercept existing ones. Would duplicate every API call.
3. **`@inject-into page` / `@sandbox raw`** — run entire script in page context. Rejected: loses `GM_setValue`/`GM_getValue` which bookmarks, settings, and caching depend on.
4. **`cloneInto()` on return values** — Firefox companion API. Rejected: the contamination happens at the `arguments` level, not just return values.
5. **Fire-and-forget pattern (v11.7)** — only call `.then()` as side effect, always return original Promise. Rejected: still failed in live testing. The sandbox execution context itself taints the pipeline.

---

### Fix

Skip `setupClaudeSSEInterceptor()` entirely on Firefox. Detection: `typeof exportFunction === 'function'` (only exists on Firefox Tampermonkey/Greasemonkey).

```javascript
function setupClaudeSSEInterceptor() {
    // Firefox: sandbox functions taint the fetch pipeline even with exportFunction().
    // Skip entirely — fall back to DOM estimation for context bar.
    if (typeof exportFunction === 'function') return;
    // ... Chrome-only fetch proxy below ...
}
```

**What Firefox users lose:** Exact SSE token tracking from `thinking_delta` events (Path A). The context bar shows `~XX% (estimated)` using DOM text measurement instead.

**What Firefox users keep:** Everything else — navigation, search, bookmarks, summary, export, settings, SPA handling, context bar (in estimation mode). The SPA history patches (`pushState`/`replaceState`) still use `exportFunction()` safely because they return `undefined` — no return value to taint.

---

### Why SPA patches are safe but fetch is not

The critical distinction: `history.pushState()` returns `undefined`. There's no return value for the sandbox to contaminate. The proxy fires side effects (clearing questions, triggering rescan) and calls the original — the page never inspects what comes back.

`fetch()` returns a `Promise<Response>` that the page's code immediately inspects, chains `.then()` on, accesses `.headers`, `.json()`, `.text()`, etc. Any sandbox taint on this object crashes the caller.

---

### v11.6 and v11.7 — what they got right and wrong

| Version | What it fixed | What still broke |
|---------|--------------|------------------|
| v11.6 | `.bind()` crash → `exportFunction()` wrapping | Fetch proxy tainted API responses |
| v11.7 | Fire-and-forget pattern (don't return `.then()` chain) | Sandbox execution still tainted `arguments` and pipeline |
| v11.8 | Skip fetch interception on Firefox entirely | Turn dots missing (Path B never called `_renderTurnDots`) |

---

### Follow-up fix: Turn dots missing on Firefox (Path B)

After v11.8 shipped, live testing on Firefox revealed that the turn counter dots (below the context bar) were not rendering. The context bar itself worked (DOM estimation), but the turn dots and compaction indicators were absent.

**Root cause:** The context bar rendering function has three paths:

- **Path A** — Claude with SSE data: renders bar + turn dots + compaction info
- **Path B** — Claude without SSE data: renders estimated bar + compaction info — but **never called `_renderTurnDots()`**
- **Path C** — Non-Claude platforms: renders turn dots only (no bar)

On Chrome, Path B was always a brief transitional state — SSE data arrives within seconds and Path A takes over, rendering turn dots. Nobody noticed Path B was missing the call because it was never the permanent state.

With Firefox permanently on Path B (SSE interception disabled by DEC-020), the gap was exposed: turn dots never appeared.

**Fix:** Added `_renderTurnDots()` call to Path B, between `_renderEstimatedBar()` and `_renderCompactionInfo()`.

---

## [11.6 — Firefox Cross-Compartment Crash Fix (claude.ai)] — 2026-03-14

**Branch:** `fix/firefox-bind-crash`

Fix Firefox crashing with a black screen on claude.ai after Claude's March 13, 2026 Visualizer vendor bundle update.

---

### Problem

After Claude shipped a new vendor bundle on March 13, 2026 (Visualizer feature update), Firefox users visiting claude.ai saw a **complete black screen** — the entire Claude frontend crashed. Chrome users were unaffected. The browser console showed:

```
Uncaught Error: Permission denied to access property "bind"
```

This was the first time a platform update caused an entire browser to fail — not just our userscript breaking, but the host page itself crashing because of our presence.

---

### Root cause

Our userscript replaces `unsafeWindow.fetch` and `history.pushState`/`history.replaceState` with proxy functions to intercept SSE streams and SPA navigations. These replacement functions are created inside the **Tampermonkey sandbox compartment** — a different security principal than the page's own JavaScript context.

Previously, Claude's code never called `.bind()` on `fetch` or the history methods, so the cross-compartment boundary was invisible. The new vendor bundle introduced `.bind()` calls on these functions, and Firefox's security model (unlike Chrome's) **blocks `.bind()`, `.call()`, and `.apply()` across security principals**. The result: Claude's own initialization code threw a permission error and the entire React app failed to mount.

Key distinction: Chrome does not enforce cross-compartment restrictions on function objects, which is why this was Firefox-only.

---

### Fix

Used Firefox/Tampermonkey's `exportFunction()` API to clone our proxy functions into the page's security context before assigning them. `exportFunction()` is designed exactly for this: it takes a function from the userscript sandbox and creates a callable copy in the target context that the page's JS can freely `.bind()`, `.call()`, and `.apply()`.

On Chrome (where `exportFunction` doesn't exist and isn't needed), we fall back to direct assignment — the existing behavior.

**Two surgical patches:**

1. **`setupClaudeSSEInterceptor()`** — the fetch proxy function is now stored in a `proxyFn` variable and wrapped with `exportFunction(proxyFn, pw)` before assigning to `pw.fetch`

2. **SPA history patches (`if (platform.spa)`)** — `pushProxy` and `replaceProxy` variables wrapped with `exportFunction(pushProxy, history)` / `exportFunction(replaceProxy, history)` before assigning to `history.pushState`/`history.replaceState`

Both patches follow the same pattern:
```javascript
if (typeof exportFunction === 'function') {
    target.method = exportFunction(proxyFn, target);
} else {
    target.method = proxyFn;
}
```

---

### How we diagnosed this

1. User reported black screen on Firefox + claude.ai — no UI rendered at all
2. Console showed `Permission denied to access property "bind"` originating from Claude's vendor bundle, not our code
3. Disabling the userscript fixed the black screen — confirmed our script was the trigger
4. Traced the error: Claude's new bundle calls `fetch.bind(window)` during initialization. Our replaced `fetch` was a sandbox-compartment function, and Firefox blocked the cross-principal `.bind()`
5. Identified the same risk for `history.pushState`/`history.replaceState` which we also replace
6. `exportFunction()` is the standard Greasemonkey/Tampermonkey API for exactly this scenario — cloning functions across compartments

### Lessons learned

- **Platform vendor updates can break userscripts indirectly.** Claude's code change was unrelated to us, but it exposed a latent incompatibility in how we patched globals. The new code simply called `.bind()` on something we had replaced.
- **Chrome's permissiveness masks real bugs.** This worked on Chrome for months because Chrome doesn't enforce cross-compartment function restrictions. Firefox's stricter model revealed the actual security violation.
- **Always use `exportFunction()` when replacing page-context globals in Firefox.** Any function assigned to `unsafeWindow.*` or `history.*` should be wrapped. This is now a project convention.

---

## [11.5 — Image Gallery: Graceful Handling for Files-Panel Images (Claude)] — 2026-03-13

**Branch:** `fix/image-gallery-claude-chatgpt`

Fix Claude image gallery showing all images labeled "Q#1" with broken "Go to message" scroll targets.

---

### Problem

After v11.4, Claude images were correctly detected (29 found via document-scope query), but the gallery rendered all of them as **Q#1** and clicking the navigate-to-message button scrolled to the hidden files panel (`opacity-0 pointer-events-none`), not to any conversation turn.

---

### Root cause

The document-scope path in `getConversationImages()` initialised `dMsgIdx = 0` as the default when no message contained the image. Since Claude's files panel is a flat grid disconnected from all `[data-testid="user-message"]` elements (0 of 29 images were contained by any message), every image fell through with `dMsgIdx = 0` — producing Q#1 × 29 and `scrollTarget = dImg` (the hidden thumbnail element).

The gallery rendering then blindly formatted the label as `Q#` + (0 + 1) = "Q#1" for all of them.

---

### Fix

**1. Sentinel value `msgIndex: -1`**

Changed the default from `dMsgIdx = 0` to `dMsgIdx = -1` in the document-scope path. A value of `-1` means "image found but no message association available".

**2. Gallery label**

When `msgIndex === -1`, the label now renders as **"Upload"** instead of "Q#1".

**3. Nav button and thumb click**

When `msgIndex === -1`, the `↗` navigate-to-message button is visually dimmed (`opacity: 0.3`, cursor default, tooltip "No message link available") and disabled. Clicking the thumbnail also does nothing (no scroll attempted). This avoids scrolling into the hidden files panel.

---

### Why no message association is possible on Claude

Claude's files panel is a flat list of ALL uploaded files in the conversation — there is no per-message grouping in the DOM. A conversation with 70 user messages and 29 uploaded files has:

- `distinctGroups: 1` — all 29 images in a single `div.grid` container
- 0 images inside any `[data-testid="user-message"]` element
- No `data-message-index`, `data-turn`, or similar attribute linking each thumbnail to its originating message

A heuristic could associate all images with the last user message, but that would be incorrect for conversations where files were uploaded at different points. Showing "Upload" honestly reflects that the association is unknown.

---

## [11.4 — Image Gallery: Fix Claude + ChatGPT Detection] — 2026-03-13

**Branch:** `fix/image-gallery-claude-chatgpt`

Fix image gallery showing "No images (0)" on Claude and ChatGPT across all browsers (Chrome, Safari, Firefox). Both platforms appear to have shipped silent infrastructure changes on or around March 12–13, 2026 — the gallery was confirmed working on March 12 and broken on March 13.

---

### Problem

After v11.3 fixed Gemini and Grok, the gallery still failed on Claude and ChatGPT. Both failures were diagnosed via live DOM inspection using Playwright MCP on the author's actual conversations.

---

### Root cause — Claude

**Claude introduced a Files Panel.** Uploaded file thumbnails are now rendered exclusively in a collapsible sidebar (`div.w-0` when collapsed, `opacity-0 pointer-events-none`) that lives in a completely separate DOM subtree from the conversation turn elements. This is a new UI feature — a right-side panel listing all files uploaded in a conversation.

The gallery's per-message approach searches `contextEl.querySelectorAll(imgSel)` where `contextEl` is derived from `getUserMessages()` (returns `[data-testid="user-message"]` elements). None of the 70 user message elements in the test conversation contained a single image — all 29 uploaded file thumbnails were in the files panel, unreachable by message-scoped queries.

Additionally, the old selector `img:not([class*="avatar"]):not([width="16"])...` used HTML `width`/`height` attribute filters. Modern Claude images set dimensions via CSS, not HTML attributes, so these `:not()` filters were already ineffective.

**New DOM structure (verified March 13, 2026):**
```
div.overflow-x-hidden.overflow-y-auto   ← conversation scroll container
  div.flex.flex-col.relative
    div.flex.flex-1.h-full
      div#main-content                  ← main content area
        ...conversation turns...
        div.w-0                         ← FILES PANEL (collapsed = width 0)
          div.flex.flex-col.gap-5       ← opacity-0 when closed
            div.grid.grid-cols-[...]    ← thumbnail grid
              div.relative.group/thumbnail
                button.relative.bg-bg-000
                  img.w-full.h-full.object-cover   ← uploaded image
                  src: "https://claude.ai/api/{conv-id}/files/{file-id}"
```

Key point: `[data-testid="user-message"]` elements have 0 images inside them. All images are siblings (or cousins) of the conversation turn container, not descendants.

---

### Root cause — ChatGPT

**ChatGPT silently migrated their file upload CDN.** Uploaded images no longer served from `files.oaiusercontent.com` (OpenAI's external CDN). They are now proxied through ChatGPT's own backend at `chatgpt.com/backend-api/estuary/content`. No public announcement was made.

Unlike Claude, the DOM structure did *not* change — uploaded images are still rendered inline as thumbnails inside `[data-message-author-role="user"]` elements. The per-message scoping approach still works. Only the URL pattern used to identify uploaded images changed.

**Old URL pattern:**
`https://files.oaiusercontent.com/file-{id}?...`

**New URL pattern (verified March 13, 2026):**
`https://chatgpt.com/backend-api/estuary/content?id=file_{id}&ts={timestamp}&p=...`

**Verified DOM position:** All 5 uploaded images in the test conversation were confirmed inside `[data-message-author-role="user"]` elements (containedInUserMsg: 5/5).

---

### Fix

**Claude:**
- `imageSelector` changed to `img[src*="/api/"][src*="/files/"]` — matches Claude's internal API file endpoint regardless of conversation ID
- Added `imageSelectorScope: 'document'` — queries the entire document, bypassing the per-message scope that can no longer reach the files panel
- Scroll-to-message: since images have no DOM association with specific messages, `scrollTarget` falls back to the image element itself (which is in the files panel)

**ChatGPT:**
- `imageSelector` changed from `img[src*="files.oaiusercontent.com"]` to `img[src*="backend-api/estuary/content"]`
- Per-message scoping preserved — no `imageSelectorScope` change needed
- `getMessageContext` unchanged

---

### Verification (live DOM inspection via Playwright MCP, March 13, 2026)

| Platform | Selector | Count | Inside message elements? |
|----------|----------|-------|--------------------------|
| Claude | `img[src*="/api/"][src*="/files/"]` | 29 | 0 / 29 (all in files panel) |
| ChatGPT | `img[src*="backend-api/estuary/content"]` | 5 | 5 / 5 (all inline in user messages) |

---

### How to re-diagnose if this breaks again

**Claude** — paste in DevTools console on a conversation with uploaded images:
```javascript
// Should return > 0 if selector still matches
document.querySelectorAll('img[src*="/api/"][src*="/files/"]').length
// If 0, find actual upload URLs:
Array.from(document.querySelectorAll('img')).map(i=>i.src).filter(s=>s.includes('claude.ai') && s.length > 40)
```

**ChatGPT** — paste in DevTools console:
```javascript
// Should return > 0 if selector still matches
document.querySelectorAll('img[src*="backend-api/estuary/content"]').length
// If 0, find actual upload URLs:
Array.from(document.querySelectorAll('img')).map(i=>i.src).filter(s=>s.includes('chatgpt.com') && !s.includes('.svg') && s.length > 40)
```

See also `TROUBLESHOOTING.md § Image Gallery` for the full per-platform breakage history.

---

## [11.3 — Image Gallery: Fix Gemini + Grok Detection (Document-Scope Query)] — 2026-03-12

**Branch:** `fix/image-gallery-selectors`

Fix image gallery showing "No images (0)" on Gemini and Grok despite uploaded images being visible in the conversation.

---

### Problem

The gallery returned 0 images on Gemini and Grok even though correct platform selectors were defined in v11.2. The gallery opened, the right platform was detected, but the count stayed at zero.

---

### Root cause

`getConversationImages()` called `contextEl.querySelectorAll(imgSel)` where `contextEl` was the element returned by `getUserMessages()` for that turn. The uploaded images on both platforms are **not descendants** of those message elements:

- **Gemini:** `getUserMessages()` returns `div.query-text`, but uploaded images live in `user-query-file-carousel` — a sibling of `div.query-text` inside the parent `user-query` custom element. `div.query-text.querySelectorAll(imgSel)` found nothing.
- **Grok:** `getUserMessages()` returns `div.message-bubble`, but the most recent message with uploaded images lives in `div#response-* → div#last-reply-container` — an entirely separate DOM branch not connected to any `div.message-bubble`. `div.message-bubble.querySelectorAll(imgSel)` found nothing.

Additionally, `img[src*="assets.grok.com"]` matched profile picture avatars in addition to uploaded images. The profile picture uses `class="aspect-square h-full w-full"` while uploaded images use `class="h-full mx-auto object-cover"`.

---

### Fix

**1. `imageSelectorScope: 'document'` config flag (Gemini + Grok)**

Added a new platform registry property `imageSelectorScope`. When set to `'document'`, `getConversationImages()` queries the entire document with the platform's `imageSelector` rather than scoping to each message element. Found images are then associated to their nearest message by checking `msgEl.contains(img)` and `msgEl.parentElement.contains(img)` (handles the Gemini sibling-container case). If no message claims the image (Grok's `last-reply-container` case), the image element itself is used as the scroll target.

The per-message scoping path is preserved for Claude and ChatGPT where images ARE descendants of message elements and the selector is broad enough that document-wide querying would produce false positives.

**2. Grok selector refined**

Updated from `img[src*="assets.grok.com"]` to `img[src*="assets.grok.com"][class*="object-cover"]`. Verified live DOM March 12, 2026: profile pictures have class `aspect-square h-full w-full`, uploaded image previews have class `h-full mx-auto object-cover`.

---

### Verification

Live DOM inspection via Playwright MCP on the author's Gemini and Grok conversations (March 12, 2026):
- Gemini: `document.querySelectorAll('img[data-test-id="uploaded-img"]').length` → 5 ✓
- Grok: `document.querySelectorAll('img[src*="assets.grok.com"][class*="object-cover"]').length` → 5 ✓ (vs 6 for unfiltered, which included 1 profile picture)

---

## [11.2 — Image Gallery: Platform-Specific Selectors + Perplexity Limitation] — 2026-03-12

**Branch:** `fix/image-gallery-dom`

Fix image gallery detection on Claude, Gemini, Grok, and Perplexity. Document the Perplexity limitation in README and TROUBLESHOOTING.md.

---

### Problem

The Image Gallery feature in the Tools panel detects uploaded images by querying all `<img>` tags in conversation message elements and filtering out UI chrome via `isContentImage()`. Platform DOM changes had broken or degraded detection:

- **Gemini:** `isContentImage()` could not reliably distinguish uploaded images from UI decorations because Gemini's Angular-generated images don't have simple src-pattern identifiers.
- **Grok:** Uploaded image URLs (`assets.grok.com`) were being caught by generic src-string exclusion checks in some cases.
- **Perplexity:** Never actually supported — Perplexity shows uploaded files as text filename labels in a Radix UI dropdown, not as inline `<img>` tags. The gallery silently returned empty with no user-facing explanation.
- **Claude:** Generic filter worked but was fragile against false positives from avatar/icon elements within the wide `.group` context used by `getMessageContext`.

---

### Root cause

The generic `isContentImage()` filter uses size thresholds and src-keyword exclusions that are not precise enough for platforms where uploaded images share DOM space with many other `<img>` elements. Platform-specific selectors that target exactly the user-uploaded images are more robust.

---

### Fix: `imageSelector` property in platform registry

Added `imageSelector` to each relevant platform config. `getConversationImages()` now uses `platform.imageSelector` when defined, falling back to the existing `isContentImage` generic filter for platforms without a declared selector.

**Three behaviors based on `imageSelector` value:**
- `null` — platform explicitly unsupported; return empty immediately (Perplexity)
- `string` — `querySelectorAll(imageSelector)` within each message context; skips `isContentImage`
- `undefined` — fall through to generic `querySelectorAll('img')` + `isContentImage` (all other platforms)

**Selectors added (verified live DOM, March 12, 2026):**

| Platform | `imageSelector` | Rationale |
|----------|----------------|-----------|
| Claude | `div[data-test-render-count] img:not([class*="avatar"]):not([width="16"]):not([width="20"]):not([height="16"]):not([height="20"])` | Scopes to turn containers; `:not()` filters exclude known icon sizes |
| ChatGPT | `img[src*="files.oaiusercontent.com"]` | Uploaded files hosted on OpenAI's CDN |
| Grok | `img[src*="assets.grok.com"]` | Uploaded images hosted on Grok's asset CDN |
| Gemini | `img[data-test-id="uploaded-img"]` | Stable Angular test attribute on upload preview images |
| Perplexity | `null` | Attachments are text labels, not inline `<img>` tags |

**Perplexity limitation rationale:** Perplexity's S3 attachment URLs are only accessible inside a modal triggered by programmatic clicks on each attachment dropdown item. The URLs have expiration parameters. Simulating those clicks would be invasive and fragile. The gallery correctly shows "No images in this conversation" on Perplexity.

---

### Documentation

- **README.md:** Updated Tools Panel feature bullet to mention Image Gallery and the Perplexity limitation (visible to new users).
- **TROUBLESHOOTING.md:** Added Image Gallery section documenting the Perplexity limitation and guidance for reporting broken selectors on other platforms.

---

## [11.1 — Context Bar Accuracy: Fix Underestimated System Overhead] — 2026-03-12

**Branch:** `fix/context-tracking-audit`

Full audit of the context tracking data flow, then targeted fix of the root cause of the persistent undercount.

---

### Investigation (Phase 1 & 2)

A full end-to-end audit was performed before writing any code.

**Symptom:** At ~50 questions into a conversation, the turn counter shows red while the context percentage shows only ~19%. These two indicators appear to contradict each other.

**What the audit found:**

The DOM estimation path (Path A) walks from `_questions[0].element` up the DOM tree to find the scroll container, then reads `scrollNode.innerText` to capture all visible conversation text in one shot. A coverage correction (`nInDOM / _questions.length`) scales up the estimate if virtual scrolling has removed old message elements. The SSE interceptor accumulates `cumulativeThinkingChars` (extended thinking text, invisible in the DOM). The formula is: `totalTok = domTokens + thinkingTokens + systemOverhead`.

**The two indicators measure different things (by design):**
- **Turn counter color** — measures position in the predicted compaction cycle (default 40 turns). At 50 questions with no compaction, the turn counter is at 125% of the predicted cycle → red. This is correct — it warns you're overdue for a compaction.
- **Context percentage** — measures estimated token usage vs the 200K limit.

The apparent contradiction is not a bug in either indicator. The actual undercount is in the `systemOverhead` constant.

**Root cause — Category C (Calculation error): `systemOverhead = 15000` is too low**

The `systemOverhead` was set to 15K in v10.9 as a rough initial estimate ("~15K for Claude with tools"). The real breakdown:
- Claude's system prompt: ~20–50K tokens
- Tool definitions (web search, code execution, analysis): ~5–20K tokens
- Memory content: ~5–15K tokens
- Project instructions (if in a Claude Project): ~5–100K tokens

Realistic floor for a standard Claude chat: ~28K tokens. With a Claude Project: ~40–80K+. The 15K constant was missing the bulk of the invisible context.

**What was already confirmed correct and not touched:**
- `[data-is-streaming]` — not used anywhere in live code (comment at line 2561 explains it was considered and rejected)
- GM cache load condition — uses `entry.sseMessageCount` check, not the falsy-zero `cumulativeThinkingChars` check; already correct
- SSE plumbing — `unsafeWindow`, Uint8Array cross-realm fix, `\r\n` split — all correct since v10.9
- Coverage correction for virtual scroll — correct, uses user question DOM presence as proxy

---

### Fix: Dynamic System Overhead Estimate

Replaced the hardcoded `var systemOverhead = 15000` with a call to a new helper `_estimateClaudeOverhead()`.

**Standard chat → 30K:** Covers system prompt (~20K) + tool definitions (~8K) with a realistic buffer. Doubles the previous constant, eliminating roughly half the chronic undercount.

**Claude Projects → 50K:** Detected via URL — Claude Project conversations have `/project/` in the pathname (`https://claude.ai/project/{uuid}/chat/{uuid}` vs `https://claude.ai/chat/{uuid}`). Projects inject system prompt + project instructions + memory, making 50K a conservative but realistic floor.

No DOM selector guessing required — the URL pattern is stable and deterministic.

**Impact at 50 questions (standard chat, no extended thinking):**
- Before: `(~23K DOM + 0 thinking + 15K overhead) / 200K = ~19%`
- After: `(~23K DOM + 0 thinking + 30K overhead) / 200K = ~26%`

The improvement is meaningful but still an estimate — system prompts vary. The `~` prefix on the label honestly reflects this.

---

## [11.0 — Pre-Release Code Quality & Registry Cleanup] — 2026-03-10

**Branch:** `fix/segmentation-cold-start-bias` (continued from v10.16)

A structural cleanup pass before public release. No new user-facing features. All changes are internal: ES5 compliance fix, registry-driven `useOrbital` flag, dead code removal, and expanded test contract attributes.

**Files modified:** `ai-conversation-navigator.user.js`, `tests/test-all-platforms.js`, `CHANGELOG.md`, `ROADMAP.md`, `README.md`, `agent_docs/architecture.md`, `agent_docs/testing.md`, `TESTING.md`, `package.json`.

### 1. ES5 Compliance Fix: `const` → `var` (Critical)

**Problem:** The `PLATFORMS` registry was declared with `const` (line 251), the only ES5 violation in the entire file. This could silently fail in strict-mode ES5-only environments.

**Fix:** Changed `const PLATFORMS = {` to `var PLATFORMS = {`. No behavior change — `PLATFORMS` was never reassigned.

### 2. `useOrbital` Moved into Platform Registry

**Problem:** The code that decided whether a platform gets the orbital cluster vs the legacy ghost-notch button was a hardcoded array lookup outside the registry:

```javascript
var useOrbital = ['claude', 'chatgpt', 'grok', 'gemini', 'perplexity'].indexOf(platform.id) >= 0;
```

This was the only platform-type distinction that wasn't driven by a registry property. Adding a new platform required remembering to update this list separately from the `PLATFORMS` object.

**Fix:** Added `useOrbital: true` or `useOrbital: false` to each of the 12 platform configs in the `PLATFORMS` registry. Changed the derivation to:

```javascript
var useOrbital = !!platform.useOrbital;
```

The boolean result is identical for every platform. All 6 downstream references to the `useOrbital` variable are unchanged.

**Platforms with `useOrbital: true`:** claude, chatgpt, grok, gemini, perplexity (5 platforms — orbital cluster)
**Platforms with `useOrbital: false`:** bolt, lovable, replit, v0, base44, emergent, firebase_studio (7 platforms — legacy ghost-notch)

### 3. Dead Code Removed (3 Functions)

**`migrateOldSettings()`** (lines 236–246): A one-time migration function from an old storage key (`acn-orb-settings`) to the current key (`acn-settings`). It was defined but never called — the migration it was intended to perform was never wired into the initialization sequence. Removed entirely.

**`getAllMessagesOrdered()`** (lines 1075–1090): An early utility that sorted user and AI messages by DOM position. It was superseded by `_sumBuildTimeline()` (the summary module's version, which also adds `globalIdx` and handles structured objects). `getAllMessagesOrdered` was never called. Removed entirely.

**`predictNextCycleLength()`** (lines 1714–1731): A weighted-average prediction function for the turn counter's cycle length. It used a 3-tier exponential weighting scheme (0.5/0.3/0.2 split). No code in the file ever called it — `_renderTurnDots()` reads `_turnCounter.predictedCycleLength` directly but nothing ever set it via this function. Removed entirely.

### 4. `window.generateFullSummary` Global Leak Removed

**Problem:** `generateFullSummary` (the internal summary generation function) was exposed on the global `window` object with a comment "for Group E2 cross-module access." In practice, all callers (`getSummaryForExport` at line 4570, the export handler at line 4547) access it via closure scope within the same IIFE. The window assignment was unnecessary and leaked an internal function name onto the host page.

**Fix:** Removed the two-line assignment and its comment. No callers were affected.

### 5. Redundant Ternary Fixed in `formatResetTime`

**Problem:** Line 1882 had a ternary where both branches executed `new Date(resetsAt)`:
```javascript
target = (typeof resetsAt === 'number') ? new Date(resetsAt) : new Date(resetsAt);
```

**Fix:** Simplified to `target = new Date(resetsAt);`. `new Date()` already handles both numeric timestamps and ISO date strings correctly.

### 6. `data-acn-version` Now Uses `ACN_VERSION`

**Problem:** Three places set `data-acn-version` to the hardcoded string `'10.0'` — a stale value from the v10.0 launch that was never updated as the version number advanced.

**Fix:** All three locations (`orbBuildZone()`, and the two legacy zone injection sites) now use `ACN_VERSION`, the single source of truth for the version number.

### 7. Duplicate CSS Block Removed

**Problem:** The `.acn-exp-opt` CSS rule (export option row styling) was defined twice in `orbInjectCSS()` — once at line 2026 (`padding:14px`) and again at line 2148 (`padding:12px 14px`). Both were in the same `<style>` element. The second definition overrode the first. The first was dead CSS.

**Fix:** Removed the first definition. No visual change — the second definition is the active one.

### 8. Stale Version in Startup Console Log Fixed

**Problem:** The startup banner logged `AI Conversation Navigator v10.7 loaded for ...` — stale since v10.7, never updated through v10.8–v10.16.

**Fix:** Changed to `'AI Conversation Navigator v' + ACN_VERSION + ' loaded for ...'` so it always reflects the real version.

### 9. Expanded Test Contract: `data-acn-ui` and `data-acn-dot`

Added two new stable test-contract attributes:

**`data-acn-ui="orbital"|"legacy"`** on the zone element: Distinguishes which UI system was injected. Note: `data-acn-mode` was already in use by the CSS and render system to track display modes (arc/wheel/show-all), so a separate attribute was added for the UI system type.

**`data-acn-dot="nav"|"search"|"bookmarks"|"summary"|"tools"|"settings"`** on each orbital dot: Identifies every dot by feature ID, enabling tests to verify the complete orbital cluster rendered.

### 10. Two New Tests Added (168 → 189 total)

**Test 13 — Correct injection mode:** Verifies that each platform gets the expected UI system. Chat AI platforms must report `data-acn-ui="orbital"`; app-builder platforms must report `data-acn-ui="legacy"`. This directly validates the registry-driven `useOrbital` change.

**Test 14 — All orbital dots present (orbital platforms only):** Verifies that all 6 feature dots (nav, search, bookmarks, summary, tools, settings) rendered in the orbital cluster. Legacy platforms skip this test. The count difference: orbital platforms run 14 tests, legacy platforms run 13 tests, for a total of **189 tests** (up from 168).

---

## [10.16 — Conversation Map Segmentation: Cold-Start Bias Fix] — 2026-03-10

**Branch:** `fix/segmentation-cold-start-bias`

A single structural fix to the primary segmentation algorithm that fundamentally changes how the conversation map groups messages. The map now accurately reflects the actual shape of a conversation — big blocks for deep dives, small blocks for tangents, not an ever-fragmenting list.

**Files modified:** `ai-conversation-navigator.user.js`, `CHANGELOG.md`, `ROADMAP.md`, `README.md`, `TROUBLESHOOTING.md`.

### The Structural Bug: Cold-Start Window Bias

**Problem:** The conversation map consistently produced one large first block and then many small 1-3 message segments for everything that followed — even when the user spent 20+ messages on a single subsequent topic. The map reflected a structural bias in the algorithm, not the actual conversation shape.

**Root cause — sliding window reset after a split:**

The primary segmentation algorithm (`_sumBuildConversationMap`) works by comparing each new message against a sliding context window of the last 4 messages in the current segment. If word overlap drops below the threshold (0.15), the current segment is committed and a new one begins with just the splitting message:

```javascript
currentMsgs = [msg]; // ← resets to ONE message
```

The next iteration's window is now `currentMsgs.slice(-4)` on a 1-element array — a single, unrepresentative message. New-topic messages naturally introduce new vocabulary with low mutual overlap. Because each of the first few messages of any new topic compares against only the previous message (not a stable 4-message context), they each trigger another split. A 20-message deep-dive becomes `[1][1][1][2][15]` instead of `[20]`. The cascade continues for every message until the window stabilizes at 4 entries — by which point significant fragmentation has already occurred.

**Why the first block was immune:** The very first segment starts accumulating from message 1. By message 5, the window is already full. There's no cold start for the opening topic. Every subsequent topic suffers a cold start because `currentMsgs` always resets to `[msg]`.

**Why the existing cap didn't fix it:** `_sumMergeExcessSegments` caps the output at 5 segments by repeatedly merging the two most topically similar adjacent pairs. It doesn't know that the fragmentation is artificial — it just merges whatever is most similar. The result was often "one big block + a few medium blocks" rather than "the actual conversation shape."

**Why `_sumBuildSubSegments` didn't help:** The secondary sub-segmentation pass (which *does* have a post-merge step) only activates on segments that already have 12+ messages. If those 12 messages were fragmented at the primary level into `[1][1][1][2][...]`, they never reach `_sumBuildSubSegments` as one block.

### The Fix: Post-Merge Pass in `_sumBuildConversationMap`

Added a post-merge pass between the main split loop and `_sumMergeExcessSegments`. Same proven pattern as `_sumBuildSubSegments`'s post-merge, applied at the primary level:

1. Scan all segments for any with fewer than 3 messages
2. Merge it into whichever adjacent neighbor shares the highest topic overlap (`_sumTopicOverlap` — Jaccard similarity on extracted topic arrays)
3. Recompute topics, entities, sub-segments, and label on the merged result
4. Repeat until every segment has 3+ messages, or only one segment remains
5. Then run `_sumMergeExcessSegments` as before to apply the 5-segment cap

**Why topic-overlap neighbor selection:** Unlike `_sumBuildSubSegments` which blindly prefers the next neighbor, the primary pass uses `_sumTopicOverlap` to find the most semantically appropriate merge target. A short tangent question between two big blocks merges into whichever topic it's closer to — or merges with other short fragments to form a small "transition" block.

**Why `MIN_SEGMENT_SIZE = 3`:** Absorbs 1-2 message cold-start fragments while preserving genuine 3-message exchanges as their own blocks. A 3-message exchange on a distinct topic is substantial enough to stand alone; a 1-2 message fragment is almost always either a cold-start artifact or a very brief tangent that belongs with its neighbor.

### Before and After

| Conversation shape | Before fix | After fix |
|---|---|---|
| 20 msgs deep-dive on React | `[1][1][2][15]` or worse | `[20]` |
| Big topic → tangent → big topic | `[15][1][1][1][15]` | `[15][3][15]` |
| All random questions (10 msgs) | `[1][1][1][1][1][1][1][1][1][1]` → capped to 5 | `[3][3][4]` |
| Single topic start to finish | `[30]` (unchanged) | `[30]` |
| Big start, scattered end | `[15][1][1][1][1][1]` | `[15][6]` or `[15][3][3]` |

### Implementation Details

Inserted at line ~4094 in `_sumBuildConversationMap`, after the final segment push, before `return _sumMergeExcessSegments(segments)`. Reuses four existing functions: `_sumTopicOverlap` (line 3705), `_sumMergeTopics` (line 3715), `_sumBuildSubSegments` (line 3955), `_sumGenerateSegmentLabel` (line 3907). No new functions introduced. 38 lines added, 0 removed.

---

## [10.15 — Proportional Map Alignment, Hover Highlighting, and Sub-Segmentation Refinement] — 2026-03-10

**Branch:** `feature/map-alignment-hover-v10.15`

Six improvements to the conversation map: better visual alignment between the left bracket column and right snapshot column, hover-based highlighting, content-driven sub-segmentation tuning, removal of redundant topic pills, and two code-quality refactors.

**Files modified:** `ai-conversation-navigator.user.js`, `CHANGELOG.md`, `ROADMAP.md`, `README.md`, `TROUBLESHOOTING.md`.

### Fix 1 — Proportional Map Alignment (Flex-grow, Not marginTop)

**Problem:** Left sub-segments clustered at the top of their parent block with large empty space below, while the right snapshot bars filled their zone independently. The marginTop-based spacing hack used approximate constants (`SUB_ITEM_H=35`, `LABEL_H=34`) that drifted with real layout.

**Root cause:** `updateSnapshot` used `data-acn-sub-offset` (cumulative line offsets) to compute `marginTop` per sub-segment, positioning them against a derived target position. Because the computation was based on estimated heights rather than live layout, the sub-segments never aligned precisely with their corresponding snapshot messages.

**Fix:** Replaced marginTop-based spacing with CSS `flex-grow` on both sides:
- Each `.acn-seg-d2-sub` gets `style.flexGrow = childLineCount` set at render time (computed from the messages in that child sub-segment).
- Each `.acn-snap-msg` gets `style.flexGrow = msgLines` set at render time.
- `.acn-map-expanded .acn-seg-d2-children { flex:1 }` (added CSS class, toggled by `updateSnapshot`) makes the sub-segment container fill the available vertical space below the parent label and meta.
- `updateSnapshot` uses `getBoundingClientRect` to measure the exact offset from the row top to the `childrenWrap` start, then sets matching `padding-top` on the snapshot zone so both columns start at the same visual point.
- Removed: `data-acn-seg-lines`, `data-acn-sub-offset`, `SUB_ITEM_H`, `LABEL_H`, `childLineOffsets` — all replaced by the flex-grow approach.

### Fix 2 — Hover Highlighting

**Problem:** No visual connection between a sub-segment label on the left and its corresponding messages on the right snapshot. Users had to infer the relationship by proximity.

**Fix:** Added `mouseenter`/`mouseleave` handlers linking bracket items to their snapshot messages:
- **Sub-segment hover:** Adds `acn-snap-highlight` (subtle orange glow via `rgba(255,165,0,0.18)`) to the snapshot message bars that belong to that sub-segment's message range.
- **Parent segment hover (no sub-segments):** Highlights all snapshot messages in that segment's zone.
- Cross-references are built at render time (snapshot zone is now built before sub-segments so the `snapMsgEls[]` array is available when children are constructed). No DOM queries are needed on hover — all lookups use pre-stored arrays.
- New helper `_sumAttachHighlight(el, msgEls)` encapsulates the add/remove listener pair, eliminating the duplicated loop pattern.

### Fix 3 — Content-Driven Sub-Segmentation

**Problem:** The sub-segmentation algorithm with threshold 0.27 and a minimum of 8 messages produced 20+ sub-segments for long conversational segments, turning the map into a list. The user's intent was a visual overview, not an item-by-item breakdown.

**Fix:** Raised overlap threshold from 0.27 → 0.42 (only split when vocabulary diverges meaningfully). Raised minimum segment size from 8 → 12 messages. Added a post-merge pass that absorbs any fragment smaller than 3 messages into its neighbor (prefers next, falls back to prev), re-computes the merged label from combined vocabulary. This eliminates "orphan" fragments that form when a single off-topic exchange slips through the threshold.

### Fix 4 — Segment Merge Cap Lowered

**Problem:** `_sumMergeExcessSegments` capped at 10 segments, producing map that felt like a list rather than a summarized overview.

**Fix:** Lowered the merge cap from 10 → 5. The conversation map now produces 3–5 top-level blocks maximum, making it a true visual summary of topic transitions.

### Fix 5 — Topic Pills Removed

**Problem:** Topic pills on leaf segments duplicated the segment label text. They added visual noise without new information.

**Fix:** Removed `.acn-seg-d2-pills` and `.acn-seg-d2-pill` CSS classes and their render code. Labels alone are sufficient to identify segment topics.

### Fix 6 — Code Quality Refactors

**_sumMsgLines helper:** The line-count formula `Math.min(15, Math.max(1, Math.ceil((text||'').length / 80)))` appeared three times in `_sumRenderConversationMap`. Extracted to `_sumMsgLines(text)` defined alongside the other `_sum*` utilities.

**ResizeObserver cleanup interval:** The polling interval for detecting panel removal was 2000ms, leaving a zombie ResizeObserver for up to 2 seconds after the panel is destroyed. Reduced to 500ms for faster cleanup.

---

## [10.13 — Post-Review Polish: Map Overflow, Section Order, Drag Performance] — 2026-03-10

**Branch:** `release/v10.12`

Six targeted fixes applied after code review of the v10.11 feature branch. No new features — all changes tighten correctness, performance, and naming hygiene.

**Files modified:** `ai-conversation-navigator.user.js`, `CHANGELOG.md`.

### Fix 1 — Map Segment Overflow / Overlap

**Problem:** The D2 bracket map rendered correctly in short conversations but broke visually in longer ones — segments overlapped each other, and child brackets / topic pills spilled into adjacent segments.

**Root cause:** `_sumRenderConversationMap` set a fixed `height` on the map container (`Math.max(300, Math.min(700, totalLines * 2.2)) + 'px'`) and then used CSS `flex-grow` on each segment row to divide that fixed space proportionally. When a segment contained children or many topic pills, the content exceeded its allocated flex slice and overflowed into the next segment's space. `overflow: hidden` on the container only masked the symptom — content was clipped at the container edge rather than pushing the container taller.

**Fix:** Removed the fixed `container.style.height` assignment entirely. Removed `flexGrow`, `flexBasis`, and `minHeight: 0` from segment rows. Replaced with `segEl.style.minHeight = Math.max(36, Math.floor((seg._lineCount / totalLines) * 600)) + 'px'` — each segment declares a proportional *minimum* height but can grow freely to accommodate children. The map container stretches to the natural height of all segments combined; the panel scrolls. Also removed `overflow: hidden` from `.acn-map-container` CSS.

**Snapshot sync:** With no fixed container height, the snapshot column automatically stretches to match the bracket column via `align-items: stretch` on the flex parent. Snapshot zones use `flex-grow` (not `min-height`) to divide the matched height proportionally — horizontal alignment is preserved without a fixed coordinate system.

### Fix 2 — Summary Section Order

**Problem:** The conversation map appeared after key points in the rendered panel. Users saw a wall of bullet-point key points before reaching the visual map, burying the highest-value section.

**Root cause:** `renderSummaryResults()` appended sections in original insertion order: Stats → Topics → Key Points → Conversation Map → Code & Files.

**Fix:** Reordered to Stats → Topics → Conversation Map → Key Points → Code & Files. The visual map now appears immediately after topics, giving users the conversation shape before the detail list.

### Fix 3 — Drag Performance

**Problem:** Dragging the orbital button zone vertically was noticeably laggy at fast mouse speeds.

**Root cause:** `_orbDragMove()` called `orbRender()` on every `mousemove` event. `orbRender()` reads multiple DOM measurements, updates all dot positions, and recalculates hitzone geometry — forcing a synchronous layout reflow on every frame.

**Fix:** During drag, `_orbDragMove()` now applies `zone.style.transform = 'translateY(' + offsetPx + 'px)'` only — a GPU-composited property that moves the element without triggering layout. `orbRender()` fires once in `_orbDragEnd()` after mouseup to finalize positions and clear the transform.

### Fix 4 — Userscript Name Permanently Cleaned Up

**Problem:** `// @name` contained `AI Conversation Navigator v10.9` (frozen since v10.9 despite two version bumps). v10.11 aligned it with the version, but the version number in the name causes a new problem: Tampermonkey matches installed scripts by name. A name change on each update registers it as a new script, leaving the old one installed in parallel.

**Fix:** `// @name` permanently set to `AI Conversation Navigator` with no version suffix. Version is tracked only via `// @version` and `ACN_VERSION`. Tampermonkey uses `// @version` for update detection and display — the name field is purely for user identification.

### Fix 5 — Pivot Phrase Over-Triggering

**Problem:** The bare word `pivot` in `PIVOT_PHRASES` caused false segment breaks in technical conversations containing "pivot table", "pivot point", "pivot column", etc.

**Fix:** Removed bare `pivot`. Added explicit transition forms `let's pivot` and `pivot to` instead. Also tightened `unrelated` → `unrelated question` and `something else` → `something else entirely` to avoid matching mid-sentence uses of these words.

### Fix 6 — Snapshot DOM Blowup Prevention

**Problem:** In conversations with large code blocks or pasted logs, individual messages could have thousands of characters. The snapshot column rendered one `.acn-snap-line` node per ~80 characters with no upper bound, creating hundreds of DOM nodes per message and causing visible rendering lag.

**Fix:** Added `Math.min(15, ...)` cap in two locations: (1) the `_lineCount` accumulator used for `flex-grow` sizing, preventing any single message from dominating vertical space; (2) the snapshot DOM loop that creates `.acn-snap-line` elements, capping each message at 15 line nodes.

---

## [10.11 — Summary Segmentation Engine + D2 Bracket Map] — 2026-03-10

**Branch:** `feature/summary-segmentation-map-v10.11`

Two tightly coupled improvements to the Summary panel.

**Files modified:** `ai-conversation-navigator.user.js`, `CHANGELOG.md`.

### Task 1 — Segmentation Engine Rewrite

**Problem:** v10.10's content-aware segmentation was missing explicit pivot detection, sub-segment data for nested brackets, a scaled key-point cap, and the merge limit was 12 instead of the intended 10.

**Pivot detection:** Added `PIVOT_PHRASES` regex and `_sumIsPivotMessage()`. User messages containing phrases like "by the way", "switch gears", "new topic", etc. force a segment break regardless of word-overlap score, since these are semantic pivots no overlap metric will catch.

**Sub-segment generation:** Added `_sumBuildSubSegments(messages)`. For segments with 8+ messages, runs a secondary segmentation pass with a higher threshold (0.27 vs. 0.15) and 4-message context window. Produces an array of `children` attached to each parent segment. Only returned if 2+ sub-segments are found (a single result is not a meaningful split). These children are the data source for the nested brackets in Task 2.

**Dynamic key-point cap:** Changed `.slice(0, 10)` to `Math.max(1, Math.min(10, Math.floor(totalMessages / 4)))`. A 12-message conversation gets at most 3 key points; a 40-message conversation gets up to 10. Prevents the panel from feeling overcrowded on short conversations.

**Merge cap:** `_sumMergeExcessSegments` lowered from 12 → 10.

### Task 2 — Conversation Map Visual Redesign

**Problem:** The flat card list with left-border segments did not convey conversation proportions and had no visual summary of the conversation shape.

**D2 Nested Bracket Map:** Replaced `_sumRenderConversationMap` entirely. Each segment is now a flex row containing: a `[` bracket (2px vertical line + 6px caps via `::before`/`::after`/bottom-cap element) and an inner column with label + meta (`msgs 1–12 · 12 msgs`). Topic pills shown on leaf segments only (segments with children get sub-labels instead). Children render indented 10px with thinner brackets (1.5px, 0.3 opacity vs 2px, 0.5). Click on any segment or child scrolls to its first message.

**Proportional flex-grow:** Both bracket rows and snapshot zones use `flex-grow` set to each segment's total text lines (`sum of ceil(textLength/80)`). A long deep-dive gets a tall bracket; a 2-message tangent gets a tiny one. The container height is `Math.max(300, Math.min(700, totalLines * 2.2))` so short conversations are compact and long ones are readable.

**Conversation Snapshot:** A second column (`acn-map-snapshot`) renders each message as a tiny block with proportional text-line bars (1.2px height). User messages have the platform accent color and right inset (15%); AI messages are gray. Each zone in the snapshot uses the same `flex-grow` as its corresponding bracket — horizontal alignment is automatic. Snapshot appears only when panel width ≥ 420px, scales from 70px (at 420px) to 160px (at ~640px) via `Math.max(70, Math.min(160, (panelW - 420) * 0.45 + 70))`. A `ResizeObserver` on the panel element toggles and resizes the snapshot live as the user drags the panel edge. Observer disconnects when the map container leaves the DOM to prevent leaks.

**CSS added:** `acn-map-container`, `acn-map-brackets`, `acn-seg-d2`, `acn-seg-d2-bracket/cap/inner/label/meta/pills/pill/children`, `acn-seg-d2-sub` and sub variants, `acn-map-snapshot`, `acn-snap-inner/zone/msg/user/ai/lines/line`. Old `acn-map-segment/label/range/entity` CSS removed.

---

## [10.10 — Draggable Orbital Zone + Summary Panel Overhaul] — 2026-03-09

**Branch:** `release/v10.10`

Two code features and a documentation audit.

**Files modified:** `ai-conversation-navigator.user.js`, `CHANGELOG.md`, `README.md`, `ROADMAP.md`, `CLAUDE.md`.

### Draggable Orbital Zone

**Problem:** The orbital button zone was fixed at the vertical center of the right edge with no way to move it, causing it to overlap platform UI elements (Claude's project panel, sidebar toggles, etc.).

**Root cause:** `cy = window.innerHeight / 2` was hardcoded in `orbRender()` and `orbUpdateHitzone()` with no user-adjustable offset.

**Fix:** Introduced `_orbYRatio` (0.0–1.0, default 0.5) stored as a fraction of viewport height. `_orbGetCy()` replaces the hardcoded division. Drag handlers on the hitzone and dots use a 5px movement threshold to distinguish drag from click; after a drag, a one-time capture-phase click listener suppresses the post-mouseup click. Any open panel closes when dragging starts. Limits keep all dots in viewport (top: `cy >= 132px`, bottom: `cy <= viewportHeight - 180px`), recalculated on resize. Visual feedback: `cursor: ns-resize` on hitzone, `opacity: 0.7` while dragging. Position persisted per-platform in GM storage key `'acn-zone-positions'`. Orbital platforms only (Claude, ChatGPT, Grok, Gemini, Perplexity + sub-variants).

### Summary Panel Overhaul

**Problem:** Topics (capped at 15), Key Points (capped at 20 with over-broad patterns), and Conversation Map (fixed 4-message window with category prefix labels) all generated too much content.

**Conversation Map — content-aware segmentation:** Replaced fixed sliding window with topic-shift detection using `_sumWordOverlap`. Each message compared against the last 4 messages of the current segment; overlap < 0.15 starts a new segment. Short conversations (≤ 6 messages) stay as one segment. Removed `SEGMENT_ICON_MAP` and `_sumGetSegmentIcon()` — BUG/CODE/MSG prefixes were noisy; segment labels from `_sumGenerateSegmentLabel()` are rendered directly.

**Topics:** Cap reduced 15 → 8.

**Key Points:** Removed over-broad action pattern (`try|run|install|build|...`). Removed standalone "actually" from finding patterns. Narrowed `because|why` to `this (means|is why|causes)|the reason (is|being|for)`. Minimum sentence length raised 20 → 40 chars. Cap reduced 20 → 10.

---

## [10.9 — Hybrid SSE Context Tracking + Turn Dots for Claude] — 2026-02-23

**Branch:** `fix/v10-live-testing-polish`

Four changes: SSE plumbing fixes discovered after v10.8 through systematic live debugging, hybrid context bar using SSE thinking data + DOM text, turn dots + compaction indicators added for Claude, and debug log cleanup.

**Files modified:** `ai-conversation-navigator.user.js` only.

---

### Background: v10.8 Shipped But SSE Still Didn't Work

v10.8 fixed `unsafeWindow` and verified that `window._acnFetchPatched` was `true` — the fetch proxy was correctly installed on the real page window. But after committing v10.8 and installing it in Tampermonkey, live testing revealed the context bar still never showed `(exact)`. Three more layers of bugs were hiding underneath, each invisible until the one above it was fixed.

---

### 10-Step Systematic Diagnosis

Each step addressed one layer. The principle: you cannot see layer N+1 until layer N is fixed.

| Step | What was checked | Result | What it told us |
|------|-----------------|--------|-----------------|
| 1 | Console manual fetch proxy (bypassing TM) | ✅ SSE intercepted | SSE endpoint exists, data flows |
| 2 | `window._acnFetchPatched` after v10.8 | ❌ `undefined` | Patch was on wrong window |
| 3 | After `unsafeWindow` fix: `_acnFetchPatched` | ✅ `true` | Fetch proxy on real window |
| 4 | `console.log` added inside `readSSEStream()` | ✅ Magenta log appeared | Stream was being tapped |
| 5 | `console.log` added inside `pump()` | ✅ Orange "chunk received" | Chunks were flowing |
| 6 | `console.log` added inside `parseSSEEvent()` | ❌ Never appeared | Break between pump and parse |
| 7 | Logged chunk type | `[object Uint8Array]` length > 0 | Real data in chunks |
| 8 | Logged buffer length after `decoder.decode()` | Buffer stayed 0 | TextDecoder returning empty strings |
| 9 | After Uint8Array fix: buffer length | Grew (8006→9170) but never shrank | Events not splitting at boundaries |
| 10 | After `\r\n` fix: `parseSSEEvent()` fires | ✅ All event types firing | `message_start` has no `usage` → dead end |

Steps 2–3 were v10.8. Steps 4–10 were v10.9 live debugging.

---

### Change 1 — SSE Plumbing: Two More Bugs Found After v10.8

#### Bug A: Cross-Realm Uint8Array

**Root cause:** The cloned response stream returns typed arrays from the **page realm** (the real browser JS context). Tampermonkey's sandbox runs in a separate realm. `TextDecoder.decode()` inside the sandbox **silently returns empty strings** when given a cross-realm `Uint8Array` — no error, no warning, just empty output. This is a subtle cross-realm typed-array incompatibility in Tampermonkey's sandboxed VM.

Confirmed at Step 8: after `pump()` received a chunk with length > 0 (logged at Step 7), the buffer remained at 0 bytes. The decode call was consuming the chunk and producing nothing.

**Fix:** Copy bytes into the sandbox realm before decoding:

```javascript
// Before:
buffer += decoder.decode(result.value, { stream: true });

// After:
// Cross-realm fix: page-realm Uint8Array must be copied into sandbox realm
var copied = new Uint8Array(result.value);
buffer += decoder.decode(copied, { stream: true });
```

`new Uint8Array(result.value)` creates a new typed array **in the sandbox realm** with the same bytes. The sandbox's TextDecoder can then decode it correctly.

#### Bug B: Line Ending Mismatch (`\r\n` vs `\n`)

**Root cause:** After the Uint8Array fix, `buffer` accumulated text correctly (8006→9170 bytes, confirmed at Step 9) but never shrank — events were never being split out of the buffer. Claude's SSE uses **`\r\n` line endings**, not `\n`. The split regex `/\n\n/` never matched the `\r\n\r\n` event boundaries in Claude's stream. The buffer just kept growing.

**Two fixes required:**

Event boundary split in `readSSEStream()`:
```javascript
// Before:
var parts = buffer.split(/\n\n/);
// After:
var parts = buffer.split(/\r?\n\r?\n/);
```

Line parsing in `parseSSEEvent()`:
```javascript
// Before:
var lines = eventStr.split('\n');
// After:
var lines = eventStr.split(/\r?\n/);
```

---

### Dead End: Claude Web SSE Has No Token Usage Data

With all plumbing fixed, `parseSSEEvent()` began firing for all event types (Step 10). `message_start` events parsed successfully but contained **no `usage` field**:

```json
{
  "type": "message_start",
  "message": {
    "id": "chatcompl_...", "type": "message", "role": "assistant",
    "model": "", "content": [], "stop_reason": null,
    "trace_id": "...", "request_id": "..."
  }
}
```

No `input_tokens`. No `output_tokens`. `message_delta` and `message_stop` also lack usage data. Claude's web UI strips the `usage` field from the SSE stream — it only exists in direct API responses.

**What Claude web SSE DOES provide:**
- `content_block_delta` with `type: "text_delta"` — exact output text characters
- `content_block_delta` with `type: "thinking_delta"` — exact extended thinking characters
- `message_start` / `message_delta` / `message_stop` — message lifecycle boundaries

**What it does NOT provide:**
- `input_tokens` — stripped by Claude's web UI, only in API responses
- `output_tokens` — same
- Any form of token count

---

### Change 2 — Hybrid Context Bar

The SSE stream provides `thinking_delta` events with exact extended thinking text — the **one thing DOM cannot see** (thinking blocks are collapsed behind a toggle, invisible to `innerText`). This is exactly where DOM estimation falls furthest short in research and coding conversations.

**Formula:**
```
total = DOM_visible_text/4 + system_overhead(15K) + cumulative_SSE_thinking/4
```

**Why cumulative and never-resetting:** The bar answers "how close am I to trouble?" not "what's currently in the model's context window." A conversation that has compacted 3 times and has 80 messages IS in trouble, even if the model's internal context window just reset to 20%. The bar should reflect the total conversation load that has accumulated, not just what's in the current context epoch. An epoch-based reset (dropping bar to 20% after compaction) gives false confidence that lots of room remains when the conversation is actually degrading. (See DEC-016.)

**Why only thinking from SSE, not output too:** AI response output text IS visible in the DOM via `innerText`. If we added SSE output on top of DOM text, we'd double-count every AI response. Only thinking text is invisible in the DOM — so only thinking needs to come from SSE.

**Three display states:**
1. `~XX,XXX / 200K tokens (hybrid)` — live SSE thinking data available this session
2. `~XX,XXX / 200K tokens (last known)` — cached from previous session (GM storage)
3. `~XX,XXX / 200K tokens (est.)` — Path B DOM fallback; SSE never activated

The `~` prefix signals "approximately" — honest about the estimated components. The bar can still be off by ±20% (system prompts vary, tool results vary) but is dramatically more accurate than DOM-only for extended thinking conversations.

**New state tracked:**
- `_sseTokenData.cumulativeThinkingChars` — total thinking chars across all messages, never resets within a conversation
- `_sseTokenData.sseMessageCount` — assistant messages observed via SSE
- `_currentMsgThinkingChars` — per-message accumulator, reset on each `message_start`

**Typical improvement:** In a research conversation with extended thinking enabled, DOM-only might estimate 45K tokens. With cumulative thinking added: 45K + 25K thinking = 70K. Reality is probably 80K+ (system prompts, tool calls). The hybrid gets much closer.

**GM cache updated** to persist `cumulativeThinkingChars` and `sseMessageCount` instead of the old `inputTokens`/`outputTokens` fields. On page reload or SPA navigation, cached thinking chars are restored and the bar shows `(last known)`.

---

### Change 3 — Claude Now Shows Both Bar AND Turn/Compaction Indicators

Prior to v10.9, Claude's Navigate panel showed only the context percentage bar. Non-Claude platforms (v10.8) showed only turn dots + compaction count (no bar). Claude now shows **both**, making it the only platform with the full picture.

**Why both for Claude:** Claude is the only platform where SSE data makes the percentage bar genuinely useful. The two signals are complementary:
- **Percentage bar** (hybrid) — cumulative "how much has happened." Climbs steadily. Warns you're approaching trouble.
- **Turn dots + compaction count** — "trouble is happening." Shows message count, compaction events, predicted turns to next compaction.

Pre-compaction, the bar is the primary signal. Post-compaction, the compaction count becomes the primary signal. Neither alone tells the full story. (See DEC-017.)

Implementation: Path A in `orbUpdateContextBar()` now calls both `_renderTurnDots()` and `_renderCompactionInfo(pctNum)` after rendering the bar. These functions were already built for non-Claude in v10.8 and work for Claude without modification since `_turnCounter` is updated on all platforms.

---

### Change 4 — Debug Console Log Cleanup

Removed all `[ACN-SSE]` diagnostic `console.log` statements added during the v10.8→v10.9 debugging session. Zero debug logging in the released version.

---

## [10.8 — Context Tracking Overhaul, Arc Hitzone, Turn Counter Reset] — 2026-02-23

**Branch:** `fix/v10-live-testing-polish` | **Commit:** `c45e88c`

Five fixes across the context tracking system: the SSE interceptor had never worked in production due to Tampermonkey sandbox isolation, non-Claude platforms were showing a misleading estimated percentage bar, Claude lacked persistence on page reload, arc mode's hitzone geometry was too narrow to reach the focused satellite, and the turn counter went stale after SPA navigation.

**Files modified:** `ai-conversation-navigator.user.js` only.

---

### Change 1 — SSE Interceptor: `unsafeWindow` Fixes Tampermonkey Sandbox Isolation

**The problem:** The context bar on Claude.ai always showed `(est.)` regardless of how many messages were sent. `_sseTokenData.exact` was never `true`. The script contained `setupClaudeSSEInterceptor()` which appeared correct — it patched `window.fetch` and filtered for Claude URLs — but it had never intercepted a single SSE stream in production.

**Root cause — Tampermonkey's sandboxed window:** When any `@grant` directive other than `none` is declared in the userscript header (`@grant GM_addStyle`, `@grant GM_getValue`, etc.), Tampermonkey runs the script in a sandboxed JavaScript context. In this context, `window` is a Tampermonkey-managed wrapper object — not the real page `window`. The script was patching the wrapper's `.fetch`, leaving the real `window.fetch` untouched. Claude.ai's own JavaScript exclusively uses the real page window for all network calls, so the SSE streams passed through completely unseen.

Confirmed in production: `window._acnFetchPatched` typed in the browser DevTools console returned `undefined` — the flag was set on the sandbox wrapper, not on the page's actual window. Manually patching the real window's fetch from the console (`unsafeWindow.fetch = ...`) immediately began intercepting SSE streams with `input_tokens` data.

**Implementation:**

```javascript
// Before — patches sandbox wrapper, not the real page window:
function setupClaudeSSEInterceptor() {
    if (typeof window.fetch !== 'function') return;
    if (window._acnFetchPatched) return;
    window._acnFetchPatched = true;
    var _nativeFetch = window.fetch;
    window.fetch = function acnFetchProxy(...) { ... };
}

// After — uses unsafeWindow to reach the real page window:
function setupClaudeSSEInterceptor() {
    var pw = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
    if (typeof pw.fetch !== 'function') return;
    if (pw._acnFetchPatched) return;
    pw._acnFetchPatched = true;
    var _nativeFetch = pw.fetch.bind(pw);  // .bind() preserves `this` context
    pw.fetch = function acnFetchProxy(...) { ... };
}
```

Added `// @grant unsafeWindow` to the script header. `readSSEStream()` and `parseSSEEvent()` are unchanged — they don't touch `window.fetch` and operated correctly whenever they received a stream. The fix is entirely isolated to `setupClaudeSSEInterceptor()`.

**Impact:** For the first time in production, `_sseTokenData.exact` becomes `true` after the first message sent in a Claude conversation. The context bar shows `(exact)` with real API token counts. Compaction detection now fires correctly when `input_tokens` drops >40% from the previous `message_start` event.

---

### Change 2 — Non-Claude: Eliminated Misleading Estimated Percentage Bar

**The problem:** On ChatGPT, Grok, Gemini, and other non-Claude platforms, the Navigate panel showed both a filled percentage bar with a `(est.)` label AND turn-count dots below it. The percentage bar was produced by `_renderEstimatedBar()` which counts visible DOM text via `innerText` and divides by 4 chars/token. This estimate can be off by 15–20× because: system prompts (never in DOM), tool call results (often collapsed), search grounding context (injected invisibly), and streaming prefill aren't captured. A conversation that reads "~12K / 128K (est.)" might actually be at 90K+ tokens.

**Decision:** The original design called for turn dots as the primary indicator on non-Claude platforms. DOM estimation is fundamentally inadequate for a percentage bar with a number that implies precision. The compaction-aware turn dots (weighted-average cycle prediction) are a more honest signal — they tell you where you are in the compaction cycle, not a false token percentage.

**Implementation — Path C in `orbUpdateContextBar()`:**

```javascript
// Before:
_renderEstimatedBar(pct, fill, meta, limit);   // showed misleading "~12K / 128K (est.)"
_renderTurnDots();
_renderTurnCompactionInfo();

// After:
pct.textContent  = '';    // clear number
fill.style.width = '0%'; // clear bar fill
if (meta) { meta.textContent = ''; }
_renderTurnDots();
_renderTurnCompactionInfo();
```

The section label in `orbBuildPanelNav()` changed from `'Context window'` (implies token tracking) to a platform-conditional string:

```javascript
var ctxLabelText = (platform.id === 'claude') ? 'Context window' : 'Conversation turns';
```

`_renderEstimatedBar()` is not removed from the codebase — it still runs for Path B (Claude with no SSE data for a conversation that has never been visited with the script installed). It is only removed from Path C (non-Claude).

---

### Change 3 — Claude: GM Storage Caching for Reload and Cross-Conversation Persistence

**The problem:** Every page reload or SPA navigation to an existing Claude conversation reset `_sseTokenData` to zeros and `exact: false`. Until the user sent a new message and triggered an SSE `message_start` event, the context bar fell back to Path B (DOM estimation), showing an imprecise estimate for a conversation where exact data had already been collected.

**Implementation — three new helpers:**

```javascript
function _getConvId() {
    // Extracts UUID from /chat/6873dd1a-f895-4fef-a564-6f0e03b7e8ed
    var parts = window.location.pathname.split('/');
    var id = parts[parts.length - 1];
    return (id && id.length > 8 && id.indexOf('-') !== -1) ? id : null;
}

function _cacheSSEData() {
    // Called on every message_start event (after _sseTokenData.exact = true)
    var convId = _getConvId();
    if (!convId || !_sseTokenData.exact) return;
    var cache = GM_getValue('acn_ctx_cache', {});
    cache[convId] = {
        inputTokens:  _sseTokenData.inputTokens,
        outputTokens: _sseTokenData.outputTokens,
        timestamp:    Date.now()
    };
    // Prune to 50 most recent by timestamp
    var keys = Object.keys(cache);
    if (keys.length > 50) {
        keys.sort((a, b) => (cache[b].timestamp || 0) - (cache[a].timestamp || 0));
        var pruned = {};
        for (var i = 0; i < 50; i++) pruned[keys[i]] = cache[keys[i]];
        cache = pruned;
    }
    GM_setValue('acn_ctx_cache', cache);
}

function _loadCachedSSEData() {
    // Called on init and 600ms after each SPA navigation (URL has settled)
    var convId = _getConvId();
    if (!convId) return;
    var cache = GM_getValue('acn_ctx_cache', {});
    var entry = cache[convId];
    if (entry && entry.inputTokens) {
        _sseTokenData.inputTokens  = entry.inputTokens;
        _sseTokenData.outputTokens = entry.outputTokens;
        _sseTokenData.lastUpdated  = entry.timestamp;
        _sseTokenData.exact        = false;  // not live data
        _sseTokenData.cached       = true;   // new flag — triggers Path A with "(last known)" label
    }
}
```

Added `cached: false` field to `_sseTokenData` initialization. Path A in `orbUpdateContextBar()` now triggers on `exact || cached`:

```javascript
// Before:
if (platform && platform.id === 'claude' && _sseTokenData.exact) {
    meta.textContent = tokFmt + ' / ' + limFmt + ' tokens (exact)';
    meta.style.color = '#888';
}

// After:
if (platform && platform.id === 'claude' && (_sseTokenData.exact || _sseTokenData.cached)) {
    var label = _sseTokenData.exact ? '(exact)' : '(last known)';
    meta.textContent = tokFmt + ' / ' + limFmt + ' tokens ' + label;
    meta.style.color = _sseTokenData.exact ? '#888' : '#666'; // slightly dimmer for cached
}
```

**Three display states for Claude:**
1. `(exact)` — live SSE `message_start` data received this page session
2. `(last known)` — loaded from GM cache; real data from a previous session
3. `(est.)` — Path B DOM estimation; never visited with the script installed

**Cache key:** GM key `'acn_ctx_cache'` stores a JSON object keyed by conversation UUID. UUID is extracted from the URL pathname (last segment). Basic validation: length > 8 and contains `-`. Cache capped at 50 entries, pruned by timestamp descending.

**When cached data is superseded:** On the next `message_start` SSE event, `_sseTokenData.cached = false` and `exact = true` are set before `_cacheSSEData()` runs. The UI updates from `(last known)` to `(exact)` and the cache entry for that conversation ID is overwritten.

---

### Change 4 — Arc Mode: Mode-Aware Hitzone Geometry

**The problem:** In arc mode, moving the cursor from the center Navigate button leftward toward the focused satellite collapsed all orbital buttons before the cursor could reach the satellite. Only happened when no panel was open — the panel-open state keeps buttons visible regardless of hover state.

**Geometry of the failure:**
```
ORB_CX        = 42px  (center axis from right edge)
HITZONE_PAD_X = 30px
radius        = 88px  (arc mode focused satellite distance from center)

Old hitzone width = ORB_CX + 24 + HITZONE_PAD_X = 42 + 24 + 30 = 96px

Arc focused satellite leftmost pixel:
  right offset of center = ORB_CX = 42px
  + radius × cos(0°)     = 88px  (directly left of center)
  + dot half-width        = 17px  (dot diameter = 34px)
  = 147px from right edge

Gap: 147px - 96px = 51px of uncovered space
```

When the cursor crossed 96px from the right edge, `mouseleave` fired on `#acn-hitzone`, which set `orbHovering = false` and called `orbRender()`, collapsing all dots.

**Implementation:**

```javascript
// Before — one fixed width for all modes:
var hitzoneWidth = ORB_CX + 24 + HITZONE_PAD_X;  // 96px

// After — mode-aware:
var baseWidth = ORB_CX + 24 + HITZONE_PAD_X;       // 96px — show-all & wheel
var arcWidth  = ORB_CX + 88 + 17 + HITZONE_PAD_X;  // 177px — arc mode

var hitzoneWidth = (orbMode === 'arc') ? arcWidth : baseWidth;
```

`orbUpdateHitzone()` is also now called at the end of `orbSetMode()`, so the hitzone geometry updates immediately when the user switches modes in Settings. Previously it only ran on `window.resize` and after initial injection.

---

### Change 5 — Turn Counter: Reset on SPA Navigation and Shrinkage Detection

**The problem:** After using SPA navigation (clicking a different conversation in the sidebar) to move from a 30-message conversation to a 5-message conversation, the turn counter dots and compaction badge still showed the 30-message state. The new conversation's `_questions.length` (5) was less than `_turnCounter.totalTurns` (30), so `updateTurnCounter()` returned early at its first guard: `if (newTotal <= _turnCounter.totalTurns) return`. This guard ran on every `orbOnScanComplete()` cycle, which fires every 500ms, so the stale state persisted indefinitely.

**Root cause — incomplete reset in SPA handlers:** The `pushState`, `replaceState`, and `popstate` handlers (installed at startup when `platform.spa === true`) reset `_questions = []` but never touched `_turnCounter`. After `_questions` was cleared and `scanConversation()` ran and rebuilt it from the new conversation's DOM, `updateTurnCounter()` received a `newTotal` of 5 against a `_turnCounter.totalTurns` of 30 — and did nothing.

**Implementation — `resetTurnCounter()` helper:**

```javascript
function resetTurnCounter() {
    _turnCounter.totalTurns           = 0;
    _turnCounter.turnsSinceCompact    = 0;
    _turnCounter.compactionCount      = 0;
    _turnCounter.cycleLengths         = [];
    _turnCounter.predictedCycleLength = null;
    _turnCounter.lastCompactTurn      = 0;

    // Also reset Claude SSE state — the new conversation has different token counts
    _sseTokenData.inputTokens  = 0;
    _sseTokenData.outputTokens = 0;
    _sseTokenData.lastUpdated  = 0;
    _sseTokenData.exact        = false;
    _sseTokenData.cached       = false;
    _prevInputTokens           = 0;
    _compactionCount           = 0;
    _compactionHistory         = [];
}
```

`resetTurnCounter()` is called in three places:
1. `history.pushState` handler — after `_questions = []`
2. `history.replaceState` handler — after `_questions = []`
3. `window.addEventListener('popstate')` handler — after `_questions = []`

A **shrinkage guard** was also added to `updateTurnCounter()` as a defensive fallback:

```javascript
function updateTurnCounter() {
    var newTotal = _questions.length;

    // Shrinkage = we navigated to a shorter conversation
    if (newTotal < _turnCounter.totalTurns) {
        resetTurnCounter();
    }

    if (newTotal <= _turnCounter.totalTurns) return;
    // ... rest of function unchanged
}
```

**SPA navigation + Claude GM cache integration:** After `resetTurnCounter()` in each SPA handler, a 600ms deferred call loads cached SSE data for the new conversation:

```javascript
if (platform.id === 'claude') setTimeout(_loadCachedSSEData, 600);
```

The 600ms delay ensures the URL has fully settled before `_getConvId()` reads the pathname. This means Claude users who switch between conversations immediately see `(last known)` token data if that conversation was previously visited, rather than waiting for a new message.

---

## [10.7.11 — Bookmark Icon Invisible on Hover (Non-Active State)] — 2026-02-23

**Branch:** `fix/v10-live-testing-polish`

A CSS color-camouflage bug made bookmark icons invisible when hovering them before they had been clicked.

---

### Bookmark Icon Invisible on Hover — Wrong Background Color

**The problem:** When hovering a bookmark icon that had NOT yet been clicked (no bookmark created), moving the cursor directly onto the icon made it visually disappear. The browser tooltip ("Bookmark this message") still showed, confirming the element existed and received pointer events — it was simply invisible.

**Root cause — CSS color camouflage:** The `.acn-bm-icon` default style used a dark background (`rgba(0,0,0,0.3)`) with a white-ish flag glyph (`color: rgba(255,255,255,0.5)`). The hover rule changed the background to `rgba(255,255,255,0.2)`:

```css
.acn-bm-icon:hover { opacity:1; background:rgba(255,255,255,0.2); }
```

Claude.ai's message background is off-white/cream. A container with `rgba(255,255,255,0.2)` (20% white) over that background becomes nearly transparent. The flag glyph at `rgba(255,255,255,0.5)` (white text) on a near-white background becomes invisible — white on white. The element was technically visible (`opacity:1`) but optically camouflaged. The active-state fix from v10.7.7 (`rgba(255,255,255,0.2)` → orange) didn't cover the non-active case.

**Fix:** Changed hover background to `rgba(0,0,0,0.55)` — a darker, more opaque background that remains visible on any page background color — and set color to `#fff` to ensure the flag glyph is always crisp:

```css
/* Before */
.acn-bm-icon:hover { opacity:1; background:rgba(255,255,255,0.2); }

/* After */
.acn-bm-icon:hover { opacity:1; background:rgba(0,0,0,0.55); color:#fff; }
```

---

## [10.7.10 — Context Window Estimation: Extended Thinking + System Prompt Overhead] — 2026-02-23

**Branch:** `fix/v10-live-testing-polish`

Significantly improved context window estimation accuracy for Claude conversations using extended thinking, which was showing ~45% for a conversation that had physically exhausted the 200K context limit.

---

### Context Bar at 45% for a Maxed-Out 200K Extended Thinking Conversation

**The problem:** A Claude Opus 4.6 Extended Thinking conversation with 83 questions that had physically exhausted the context limit (Claude was unable to generate further responses) showed only 45% (~90K / 200K tokens) in the context window bar. The user expected it to show near 100%.

**Investigation — virtual scroll hypothesis (ruled out):** The first hypothesis was that Claude.ai uses virtual scroll to remove older messages from the DOM, so the `innerText`-based estimate only captured half the conversation. This was investigated by querying the scrollable container:

```javascript
var scrollDiv = document.querySelector('.overflow-y-scroll');
// scrollHeight: 98,393px — full conversation height in DOM
// clientHeight: 652px — visible viewport
// innerText.length: 360,720 chars
```

The `scrollHeight >> clientHeight` confirmed the full conversation was in the DOM. All 83 questions were present in the live DOM (confirmed via `document.body.contains(q.element)`). Virtual scroll was not the cause for this conversation size.

**Root cause — extended thinking tokens invisible to DOM:** Claude Opus Extended Thinking generates "thinking blocks" — reasoning chains that the model works through before producing a response. Claude.ai renders these as collapsed expandable summaries ("Examined repository state to assess...", "Prepared to examine..."). The FULL thinking content is never placed in the DOM — only a short summary phrase is rendered. These thinking tokens count toward the context limit but are completely invisible to `innerText` scraping.

Investigation confirmed 161 collapsed thinking block elements (`[aria-expanded]`) in the 83-question conversation — approximately 1.94 thinking passes per response. At roughly 683 tokens per block, this accounts for ~110K hidden tokens (the gap between the 90K estimate and the 200K reality).

Additionally, claude.ai injects a system prompt of approximately 15,000 tokens that is never rendered anywhere in the conversation DOM.

**Fix — two-part invisible overhead correction:**

```javascript
// In _renderEstimatedBar(), after base estimate:
if (platform && platform.id === 'claude' && found && node) {
    // (1) System prompt: always ~15K tokens on claude.ai, never in DOM
    estTokens += 15000;

    // (2) Extended thinking blocks: count collapsed summaries, ~600 tokens each
    var uiKw = ['hide','show','expand','collapse','menu','chat','chats','project','artifact','recent','starred'];
    var thinkingCount = 0;
    node.querySelectorAll('[aria-expanded]').forEach(function(el) {
        var txt = (el.textContent || '').trim().toLowerCase();
        var isUI = txt.length < 5 || uiKw.some(function(w) { return txt.indexOf(w) !== -1; });
        if (!isUI) thinkingCount++;
    });
    estTokens += thinkingCount * 600;
}
```

**Results for the 83Q maxed conversation:**
- Before: 90K visible + 0 overhead = 90K → 45%
- After: 90K + 15K system prompt + (161 × 600 thinking) = 201.6K → **100% (capped, correctly shows red)**

Non-extended-thinking conversations: `thinkingCount = 0`, so only the +15K system prompt applies. Small conversations receive a modest ~7-8% increase from the system prompt overhead, which reflects reality (system prompt always exists).

See `docs/claude_specific_context_tracking_calculation.md` for the full investigation methodology and architecture.

---

## [10.7.9 — Context Window: Virtual Scroll Coverage Ratio] — 2026-02-23

**Branch:** `fix/v10-live-testing-polish`

Replaced the blunt ×2 multiplier from v10.7.8 with a self-correcting ratio based on how many detected messages are currently in the live DOM versus the total accumulated count.

---

### Self-Correcting Virtual Scroll Compensation

**Problem with v10.7.8 (blunt ×2):** Doubling the estimate worked for long conversations where virtual scroll hid half the messages, but over-estimated by 2× for short conversations where all messages were in the DOM.

**Key insight:** The `_questions` array uses VS accumulation — it records all messages ever seen during the session, including those later removed from DOM by virtual scroll. By comparing `_questions.length` (total ever detected) vs how many elements are currently in the live DOM, we can compute exactly how much is hidden and correct proportionally:

```javascript
var nInDOM   = _questions.filter(function(q) {
    return q.element && document.body.contains(q.element);
}).length;
var coverage = nInDOM / Math.max(1, _questions.length);
// coverage=1.0 → all in DOM → no correction
// coverage=0.5 → half in DOM → ×2 correction
var estTokens = Math.round((totalChars / 4) / Math.max(0.25, coverage));
```

- Short conversation (30Q, all in DOM): coverage=1.0 → estimate unchanged
- Long conversation (83Q, 40 in DOM): coverage=0.48 → estimate ×2.1
- `Math.max(0.25, coverage)` caps the multiplier at 4× to prevent extreme over-estimation if VS is very aggressive

---

## [10.7.8 — Context Window: Initial Estimate Doubling] — 2026-02-23

**Branch:** `fix/v10-live-testing-polish`

*Note: This approach was superseded by v10.7.9's ratio-based correction within the same session.*

Initial fix for the underestimation problem — changed the chars-to-tokens divisor from `4` to `2`, effectively doubling all estimates. While this helped for the specific long conversation case, it over-estimated all short conversations by 2×. Replaced by v10.7.9's self-correcting approach.

---

## [10.7.7 — Hover Flicker (Search+Bookmarks), Export, /Cmd Detection, Panel Resize] — 2026-02-23

**Branch:** `fix/v10-live-testing-polish`

Four new features and two bug fixes discovered during continued live testing. Hotfixes for bookmark icon active-state disappearance and export SVG crash were applied to this same version number (per user preference).

---

### Version Number in Script @name

Per user request, the `@name` header now includes the version: `AI Conversation Navigator v10.7.7`. Updated on every version bump going forward.

---

### Hover Flicker in Search and Bookmarks Panels — Missing Fingerprint Guards

**The problem:** Opening the Search or Bookmarks panel and hovering over items caused the list to rebuild under the cursor — items would disappear and reappear, making the hover state unstable. Navigate panel was fine (it had a fingerprint guard since v10.0).

**Root cause:** `orbOnScanComplete()` fires after every `scanConversation()` call (debounced 500ms from MutationObserver). Live AI platforms continuously mutate their DOM (streaming tokens, typing indicators), so this fires frequently. When the Search or Bookmarks panel was open, `orbPopulateSearch()` and `orbRefreshBookmarksPanel()` were called unconditionally — they tore down and rebuilt the entire DOM list every 500ms. Any `mouseenter` event was cancelled when the element was removed, and the new element had no hover state.

**Fix:** Added fingerprint guards matching the Navigate panel pattern:

```javascript
// Search: fingerprint = query + question count + ai response count
var sfp = q + '|' + _questions.length + '|' + (_aiResponses ? _aiResponses.length : 0);
if (sfp === _searchListFingerprint && list.firstChild) return;
_searchListFingerprint = sfp;

// Bookmarks: fingerprint = joined bookmark IDs
var bfp = bookmarks.map(function(b) { return b.id; }).join('|');
if (bfp === _bmListFingerprint && panel.children.length > 1) return;
_bmListFingerprint = bfp;
```

---

### Full Conversation Export Failing — SVG Element `className` Not a String

**The problem:** Clicking "Export Full Conversation" in the Tools panel showed a toast "Export failed — see console."

**Root cause:** The `exportFullConversation()` function calls `extractMarkdownContent()` which walks the DOM tree. Inside the walk, `isUIChrome()` called `node.className.toLowerCase()`. For regular HTML elements, `className` is a string. But for SVG elements (e.g., inline SVG icons common in Claude.ai's UI), `className` is an `SVGAnimatedString` object — a JavaScript object with `.baseVal` and `.animVal` properties, not a string. Calling `.toLowerCase()` on an object threw `TypeError: (node.className || "").toLowerCase is not a function`.

The error was caught by the outer try-catch, which showed the "Export failed" toast instead of surfacing the actual exception.

**Fix:**
```javascript
var rawCls = node.className;
var cls = (typeof rawCls === 'string' ? rawCls : (rawCls && rawCls.baseVal) || '').toLowerCase();
```

---

### /Command Palette Triggered by Chat Input Typing

**New feature:** When the user types `/commandname` in the chat input (e.g., `/handoff` on Claude.ai), the command palette opens automatically pre-filtered to commands starting with that name. As the user continues typing, the palette filter updates live. If the user clears the slash text or types something that doesn't match any command, the palette closes.

`setupChatInputSlashDetection()` attaches an `input` listener to the chat textarea (found via `findChatInput()`). It distinguishes palette-triggered-by-input vs palette-triggered-by-Ctrl+/ using a `_paletteInputTriggered` flag, so the input-triggered palette doesn't steal keyboard focus from the chat input.

---

### Panel Resize by Dragging

**New feature:** Each panel has a 6px drag handle on its left edge. Dragging adjusts panel width between 240px and 640px. Width is saved to `localStorage._acnv10.panelWidth` and restored on next load. CSS variable `--acn-panel-w` is the single source of truth for both `panel width` and `.acn-zone.acn-hp { right }`, so dragging atomically updates both.

---

### Hotfix: Active Bookmark Icon Disappears on Hover

**The problem:** An already-bookmarked message (orange flag icon) would visually lose its orange color when hovered.

**Root cause:** CSS specificity tie. `.acn-bm-icon:hover` (specificity 0,2,0) came after `.acn-bm-icon.acn-bm-active` (also 0,2,0) in the stylesheet. Later rule wins. The hover rule's `rgba(255,255,255,0.2)` overrode the active rule's `var(--acn-accent)` orange.

**Fix:** Added `.acn-bm-icon.acn-bm-active:hover` with specificity 0,3,0 — three class selectors always beats two:
```css
.acn-bm-icon.acn-bm-active:hover { background:var(--acn-accent); filter:brightness(1.2); }
```

---

## [10.7.6 — Panel Header i18n, Gallery Duplicates, @name Stripped] — 2026-02-23

**Branch:** `fix/v10-live-testing-polish`

Three bugs from continued live testing.

---

### Navigate/Search/Tools Panel Headers Not Translating

**Problem:** After switching language to Korean in Settings, the panel `h3` headers for Navigate, Search, and Tools remained in English.

**Root cause:** `orbBuildPanelNav()`, `orbBuildPanelSearch()`, and `orbBuildPanelTools()` used hardcoded English strings for the `h3` header text. `orbBuildPanelHeader()` was called with literals like `'✳ Navigate'` rather than `'✳ ' + i18n('navigate')`.

**Fix:** All panel headers now use `i18n()` calls. The language change handler in Settings was also extended to update all open panel `h3` headers live when language is switched.

---

### Image Gallery Showing Duplicate (0) and (N) Sections on Reopen

**Problem:** Opening the Tools panel showed two image count sections — `(0)` from injection time and `(N)` from the actual scan.

**Root cause:** `orbBuildPanelTools()` called `renderImageGallery()` at injection time (before any scan completed), creating a `(0)` section. When the panel was opened via `orbOpenPanel()`, it called `renderImageGallery()` again, appending a second `(N)` section on top.

**Fix:** Removed the injection-time `renderImageGallery()` call from `orbBuildPanelTools()`. Gallery now only renders when the panel is opened. Added a `while (container.firstChild) container.removeChild(container.firstChild)` clear at the start of `renderImageGallery()` to prevent any future double-render accumulation.

---

### @name Contained Version Number That Wasn't Updated

**Problem:** The `@name` header read "AI Conversation Navigator v10.1" while the actual version was v10.7.x.

**Fix:** Stripped version from `@name`, then re-added it correctly in v10.7.7 (per user request, version is now always included and always matches `@version`).

---

## [10.7.5 — Gallery Re-render Clear, i18n Live Label Updates] — 2026-02-23

**Branch:** `fix/v10-live-testing-polish`

Two polish fixes from v10.7.4 that were staged separately.

- `renderImageGallery()` now clears its container before building to prevent accumulation on reopen.
- Language change handler live-updates `.acn-lbl` dot label text so labels switch language without requiring a page reload.

---

## [10.7.4 — Plan Usage, Summary Auto-Gen, Gallery Count, Q# Thumbnails, i18n] — 2026-02-23

**Branch:** `fix/v10-live-testing-polish`

Six bugs discovered during first live Tampermonkey installation and testing session.

- **Plan Usage "loading…" never loads:** `fetchClaudeUsage()` was not being called on panel open. Added call to `maybeRefreshUsage()` in `orbOpenPanel()` for the Navigate panel.
- **Summary panel blank:** Summary was not auto-generating on panel open. Added `generateSummary()` call in `orbOpenPanel()` when summary panel has no content.
- **Image gallery showing (0):** `renderImageGallery()` was called before `scanConversation()` had run. Gallery now renders lazily when panel is opened post-scan.
- **Navigate Q# items missing image thumbnails:** Image detection logic in `_questions` population was not extracting `img` elements from question containers. Fixed to check for `img` descendants.
- **Slash command placeholder name error:** `/commands` conflicted with Claude.ai's native `/` menu. Command palette renamed and detection logic updated.
- **Korean i18n not applying to all labels:** Several strings used hardcoded English rather than `i18n()` calls. Added `i18nKey` property to `ORB_FEATURES` entries and converted all affected labels.

---

## [10.0 — Panel Hover Fixes: CSS Variable Scoping, Jitter, List Rebuild] — 2026-02-22
**Branch:** `fix/v10-live-testing-polish` | **Commit:** pending

This session resolves three related bugs in the Navigate panel question list — all visible as hover interaction failures. Together they form a complete treatment of the panel hover UX: colors now show correctly, the highlight is stable, and the list doesn't rebuild under your cursor.

---

### Q# Badge Color and Hover Highlight Invisible — CSS Variable Scoping Bug

**The problem:** In the Navigate panel, the `Q#1`, `Q#2`, `Q#3` number badges were white instead of the platform accent color. The hover highlight (left-border color transition and background tint) was also invisible on hover.

**Root cause — CSS inheritance boundary:** Platform accent colors are exposed via CSS custom properties `--acn-accent` and `--acn-rgb`. These were set via `zone.style.setProperty()` on the `#acn-zone` element. CSS custom properties only cascade *down* to descendants. The problem is that `.acn-panel` elements are appended to `document.body` as siblings of `#acn-zone`, not as descendants:

```javascript
// injectOrbital() lines 2061-2069
document.body.appendChild(zone);            // zone is at body level
document.body.appendChild(orbBuildPanelNav());   // panel is also at body level
document.body.appendChild(orbBuildPanelSearch()); // sibling, not child
```

Since the panels are siblings of the zone, `var(--acn-accent)` inside any `.acn-panel` rule resolved to nothing (empty string), which the browser treated as `transparent`/`initial`. The `Q#` badge background and the hover border-left-color were both silent no-ops.

The prior CHANGELOG entry for "Question List Readability Improvements" introduced these `var(--acn-*)` references in `.acn-qn` and `.acn-qi:hover`, but there was no test that detected their computed-value at runtime — the Playwright tests verified that elements existed and that `data-acn-accent` was set on the zone, not that the CSS variable resolved correctly inside panels.

**Fix:** Set the same CSS variables on `document.documentElement` (`:root`) in addition to the zone element. Variables on `:root` are globally available to all elements on the page — panels included. Zone-level assignment is kept because zone children also use these variables (dot glow, etc.) and the zone assignment provides a more scoped fallback.

```javascript
// orbBuildZone() — set on :root for global inheritance, then on zone for scoped use
document.documentElement.style.setProperty('--acn-accent', orbTheme.bg);
document.documentElement.style.setProperty('--acn-rgb',    orbTheme.rgb);
document.documentElement.style.setProperty('--acn-shadow', orbTheme.shadow);
zone.style.setProperty('--acn-accent', orbTheme.bg);
zone.style.setProperty('--acn-rgb',    orbTheme.rgb);
zone.style.setProperty('--acn-shadow', orbTheme.shadow);
```

**Results:** Q# badges now appear in platform accent color. Hover highlight background and left-border transition correctly show the platform color. 168/168 tests pass.

---

### `translateX(2px)` Hover Jitter — Bounding Box Shift Loop

**The problem:** When hovering steadily over a question item, the left-border highlight flickered on and off rapidly (approximately every 150ms) rather than staying lit.

**Root cause:** The `.acn-qi:hover` CSS rule included `transform:translateX(2px)`. CSS `transform` changes an element's rendered position without affecting layout flow — but it *does* change the element's visual bounding box, which is what the browser uses for hit-testing (determining whether the cursor is "inside" the element). The jitter loop was:

1. Cursor enters `.acn-qi` bounds → hover fires → `translateX(2px)` shifts element 2px right
2. Rendered bounding box is now 2px to the right of cursor → cursor is outside → hover lost
3. `translateX(0)` → element returns to original position → cursor is inside again → hover fires
4. Repeat at the CSS transition rate (~150ms for `.15s` transition)

This is a well-known CSS hover-jitter pattern. `translateX` (and `translateY`) change where the element renders, and hover hit-testing uses the rendered position, creating an unstable equilibrium. The symptom is exactly the "every ~150ms" rate the user observed — one cycle per transition duration.

**First attempted fix (earlier in session):** The jitter was initially attributed to an incorrect hypothesis about orbital dots overlapping the panel area. Investigation confirmed that dots and panels don't overlap at runtime (dots move to `right:310px` when panel opens, panel is at `right:0; width:310px` — they're flush, not overlapping). This investigation was not wasted: it confirmed the panel z-index hierarchy is correct.

**Fix:** Removed `transform:translateX(2px)` from `.acn-qi:hover` entirely. The hover state still transitions `background` and `border-left-color`, giving clear visual feedback without any position shift.

```css
/* Before */
.acn-qi:hover { background:rgba(var(--acn-rgb),.14); border-left-color:var(--acn-accent); transform:translateX(2px) }

/* After */
.acn-qi:hover { background:rgba(var(--acn-rgb),.14); border-left-color:var(--acn-accent) }
```

**Results:** Hover highlight is stable. Left border transitions to accent color and background tints on enter; both transition back on leave. No flickering. 168/168 tests pass.

---

### Nav List Rebuild on Every SPA Mutation — Hover Flicker from DOM Teardown

**The problem:** Even after removing `translateX`, the hover highlight continued to flicker, though less predictably. The border highlight would flash on briefly, then disappear, then reappear on the next hover entry.

**Root cause — MutationObserver → list teardown chain:** The MutationObserver in `startMessageObserver()` watches `document.body` with `{ childList: true, subtree: true }`. Live AI platforms (Gemini, Claude, ChatGPT, etc.) continuously mutate their DOM — typing indicators pulse, streaming tokens arrive, animations fire, sidebar items update. Each mutation triggers the observer. The observer debounces by 500ms, then calls `scanConversation()`. `scanConversation()` always calls `orbOnScanComplete()`. `orbOnScanComplete()` calls `orbPopulateNavigate()` when the nav panel is open.

`orbPopulateNavigate()` began with unconditional list teardown:
```javascript
while (list.firstChild) list.removeChild(list.firstChild);
```

This destroyed every `.acn-qi` element in the list, including the one the user was currently hovering. When the element is removed from the DOM, the browser drops the `:hover` state on it. New elements are created and appended, but they have no hover state. The next cycle (500ms later) removes them again. Result: the hover highlight appears for up to 500ms, then disappears when the list is rebuilt, then reappears on the next hover entry — exactly the "turns on and off" behavior the user reported.

The mechanism was: any Gemini UI animation (button pulse, response caret, etc.) → MutationObserver fires → 500ms later → question list cleared → hovered item destroyed → hover lost. The cycle repeated as long as the nav panel was open and the site had any DOM activity.

**Solutions Considered:**

*Approach 1: DOM diffing — update individual items in place, add new ones, remove stale ones.* This would preserve elements currently in the DOM, so hover state on an unchanged item would survive. Hypothesis: correct semantics, good UX. Rejected for now because: proper diffing requires a key-based comparison (matching old elements to new `_questions[]` entries by stable key), stable keys would need to be added to `_questions[]`, and the complexity was disproportionate to the problem. The questions list for any given conversation is typically static — questions don't change unless the user sends a new message, which is rare while reading the navigate panel.

*Approach 2: Debounce `orbPopulateNavigate()` calls separately from the scan debounce.* Add a 1s debounce specifically on the populate call, so rapid MutationObserver fires don't each trigger a rebuild. Rejected because: this delays the list update after a new message is sent — there's already a 500ms scan debounce, adding another 1s delay makes the panel feel stale. Also doesn't address the root cause: the scan could still fire once per debounce window and still tear down the list.

*Approach 3: Don't call `orbPopulateNavigate()` during MutationObserver-triggered scans.* Skip `orbOnScanComplete()` if the scan was triggered by a mutation (not a user action). Rejected because: the distinction is hard to communicate cleanly through the call chain, and user messages ARE mutations — we need the list to update after new messages.

*Approach 4: Fingerprint-gated rebuild.* Before clearing the list, compute a fingerprint of the current `_questions[]` array. If it matches the fingerprint from the last build, skip the teardown entirely. The list is only rebuilt when questions actually change (new messages added). This is `O(n)` in question count (typically 1–20 items), adds one string variable, and requires no structural changes.

**Fix:** Added `_navListFingerprint` module variable (empty string). At the start of `orbPopulateNavigate()`:

```javascript
var fp = _questions.map(function (q) { return q.text.substring(0, 100); }).join('|');
if (fp === _navListFingerprint && list.firstChild) return;
_navListFingerprint = fp;
```

The fingerprint is the first 100 chars of each question's text joined by `|`. 100 chars is enough to distinguish questions reliably while keeping the fingerprint short. The `&& list.firstChild` guard ensures the list is rebuilt if it's empty (e.g., first open, or after panel close+reopen cleared the DOM).

**Results:** On a live Gemini conversation with 3 questions, hovering over any question item shows a stable, persistent highlight. Repeated MutationObserver fires from Gemini's animations do not cause list rebuilds. The list still rebuilds immediately when new questions are added (new message sent), because the fingerprint changes. 168/168 tests pass.

---

## [10.0 — Live Testing Fixes, UI Polish, Context Bar] — 2026-02-22
**Branch:** `docs/v9.6-documentation-sync` | **Commit:** pending

This session covers fixes discovered through live site testing of v10.0 across all 14 supported platforms, plus three categories of UI polish work (size, font, readability), and the first real implementation of the context window usage bar.

---

### isLeftChat Button-Panel Synchronization

**The problem:** On all 7 app-builder platforms using the `left-chat` layout (Bolt, Lovable, Replit, V0, Base44, Emergent, Firebase Studio), the ghost-notch toggle button stayed fixed at the chat/preview boundary when the panel opened. The 320px panel slid out to the left, but the button stayed at its original `right` position, ending up visually stranded inside the panel rather than flush with its left edge.

**Root cause:** The `.open` class in the legacy button CSS only set `pointer-events:auto`. It never modified `right`. The button's `right` position is set by `legacyApplyPosition()` as a JS inline style based on `_lastBoundaryX`. There was no mechanism to update that inline style when the panel opened — the CSS `.open` class can't add a fixed pixel offset to a dynamically-computed inline `right` value.

**Fix — four code sites updated:**

1. `handleLegacyToggle()` open branch: When `legacyNavOpen` becomes true, after adding `.open` to the container, immediately set `container.style.right = (window.innerWidth - _lastBoundaryX + 320) + 'px'`. The `320` equals the panel width, placing the button flush with the panel's left edge.

2. `handleLegacyToggle()` close branch: When `legacyNavOpen` becomes false, restore `container.style.right = (window.innerWidth - _lastBoundaryX + off) + 'px'` where `off = platform.scrollbarOffset || 0`. This brings the button back to its resting position at the chat boundary.

3. Close button `click` handler (inside `injectLegacy()`): Same position restoration as the close branch above — without this, clicking X in the panel left the button floating in space.

4. DOM guardian (the `MutationObserver` callback that re-attaches the container if an SPA rips it out): Added the panel-open check so a re-attached container during an open panel is placed at the correct offset immediately rather than the boundary position.

**Key formula:** `open → right = (innerWidth - boundaryX + 320)px`; `closed → right = (innerWidth - boundaryX + scrollbarOffset)px`. The `+320` is intentionally NOT also applied to the closed state because `scrollbarOffset` already handles any gap needed at the closed position, and the panel width is independent of the scrollbar situation.

---

### Bolt.new Button Overshooting 16px on Panel Open

**The problem:** After the isLeftChat sync fix was applied, Bolt's toggle button was landing ~16px further left than the panel's left edge. The button appeared to overshoot the panel.

**Root cause:** `legacyApplyPosition()` computes `btnRight = window.innerWidth - _lastBoundaryX + offset` where `offset = platform.scrollbarOffset || 0`. Bolt has `scrollbarOffset: 16`. When the panel-open state check was added to `legacyApplyPosition()`, the open-state formula mistakenly included `offset`, making it `right = (innerWidth - boundaryX + 16 + 320)px`. But `scrollbarOffset` exists only to push the closed button inward from the boundary so it clears the OS scrollbar — it has no meaning in the open state where the button is positioned relative to the panel's left edge, not the chat boundary.

**Fix:** In `legacyApplyPosition()`, the open-state calculation uses the boundary alone: `(window.innerWidth - _lastBoundaryX + 320) + 'px'`. The `scrollbarOffset` is only added to `btnRight` (the closed state). Both `handleLegacyToggle()` and `legacyApplyPosition()` were corrected consistently.

---

### V0 Button Invisible in Light Mode

**The problem:** On v0.app in light mode, the toggle button was present (boundary detection worked) but completely invisible — neither the button outline nor the icon was visible against the white page background.

**Root cause — two compounding issues:**

Issue 1: V0's theme had `accent: '#ffffff'` but no `textColor`. The button background was white, and the icon was rendered in the default `theme.textColor || '#fff'` — also white. White icon on white button = invisible.

Issue 2: The legacy left-chat button CSS hardcoded `border:none!important`. V0's theme did have an `accentHover` entry, but no `toggleBorder`. Even if `toggleBorder` had been set on the theme, the hardcoded `!important` on the CSS rule would have overridden it.

**Fix — two changes:**

1. V0 theme definition updated to include `textColor: '#000'` and `toggleBorder: '1px solid rgba(0,0,0,0.2)'`.

2. The isLeftChat `.ai-nav-floating-btn` CSS rule changed from `border:none!important` to `border:' + (theme.toggleBorder || 'none') + '!important'` — making the border use the theme value when provided, or none otherwise. This correctly applies the border for V0 while leaving other left-chat platforms (which don't have a `toggleBorder`) unchanged.

---

### UI Scale Increase (~14%)

**Reason:** Live browser testing showed the orbital dots and their labels appeared small at typical monitor densities. On a 27" monitor at native resolution, the 42px main dot looked like a minor UI element rather than the primary control it is.

**Changes — all size constants increased proportionally:**

| Element | Before | After |
|---------|--------|-------|
| Main dot (show-all, arc center, wheel center) | 42px / fs17 | 48px / fs20 |
| Satellite dots (show-all) | 28px / fs12 | 32px / fs14 |
| Arc slot 0 (focus) | 30px / fs13 | 34px / fs15 |
| Arc slot ±1 (adjacent) | 26px / fs11 | 30px / fs13 |
| Arc slot ±2 (far) | 22px / fs10 | 25px / fs11 |
| Arc slot ±3+ (distant) | 20px / fs9 | 22px / fs10 |
| Arc radius | 76px | 88px |
| Show-all satellite spacing | 42px | 48px |
| Wheel slot ±1 | 28px / fs12 | 32px / fs14 |
| Wheel slot ±2 | 20px / fs9 | 22px / fs10 |
| Wheel HIDDEN size | 14px / fs7 | 16px / fs8 |
| Wheel spacing | 48px | 54px |
| Main dot border-radius | 13px | 14px |

The arc radius increased from 76 to 88 to maintain the arc's visual openness after the dots themselves grew — without this, the larger satellite dots would appear cramped on the arc.

---

### Arc Mode Labels Below Dot (CSS-Only, No JS per Dot)

**The problem:** In arc mode, dot labels appeared to the left of each dot (the default for show-all mode). Because arc dots are positioned in a polygon centered on the right edge, the "left" of adjacent arc dots overlapped with each other's label text, making the system feel cluttered.

**Why not just change label position in JS:** The label element's CSS is set once during `injectOrbital()`. Changing label position per-mode in JS would require either re-rendering labels on mode switch (invalidating a lot of cached DOM references) or setting inline styles per-dot on every `orbRender()` call (mixing style concerns into the layout loop).

**Solution — `data-acn-mode` attribute + CSS attribute selectors:** `orbRender()` now calls `zone.setAttribute('data-acn-mode', orbMode)` at the start of each render. This means the zone element carries `data-acn-mode="arc"` in arc mode, `"show-all"`, or `"wheel"`. CSS attribute selectors target these:

```css
/* Default (show-all, wheel): label appears to the left */
.acn-lbl { right: calc(100% + 10px); ... }

/* Arc: label appears below the dot */
#acn-zone[data-acn-mode="arc"] .acn-lbl {
    right: auto;
    left: 50%;
    top: calc(100% + 5px);
    transform: translateX(-50%) translateY(-4px);
    text-align: center;
}
#acn-zone[data-acn-mode="arc"] .acn-dot:hover .acn-lbl,
#acn-zone[data-acn-mode="arc"] .acn-dot.acn-act .acn-lbl {
    opacity: 1;
    transform: translateX(-50%) translateY(0);
}
```

The `translateY(-4px)` in the hidden state and `translateY(0)` in the visible state creates a subtle upward-slide entrance animation, consistent with the left-slide animation used in show-all mode. No JS changes required — mode change is a single `setAttribute` call, and CSS handles the rest.

---

### Panel Z-Index Fix: Arc Dots Behind Panel

**The problem:** In arc mode, when a panel is open, the right-side arc dots were visually layered ON TOP of the panel, appearing as floating buttons over the panel content.

**Root cause:** The orbital zone sits at `z-index: 2147483640`. The panel was at `z-index: 2147483639` — one below the zone, meaning it was also below the dots (which are children of the zone). Any dot rendered inside the zone's stacking context would appear above the panel.

**Fix:** Panel z-index raised from `2147483639` to `2147483641`. Now the panel is above the zone (and therefore above its dot children), so arc dots render behind an open panel. The panel slides in from the right and sits cleanly over the dot layer.

---

### Font Unification Across All Platforms

**The problem:** `.acn-dot` and `.acn-lbl` elements had no explicit `font-family` set. They inherited from their parent elements, which was `document.body` or whatever the platform's root element happened to be. Claude used a serif variable font; ChatGPT used its own sans-serif; Replit used a monospace font. The orbital system's emoji icons and labels appeared in radically different typefaces across platforms.

**Why this happened:** The zone element (`#acn-zone`) is injected into `document.body` as a fixed-position overlay. Unlike a shadow DOM, it doesn't inherit a reset stylesheet — it inherits the host site's cascade. The dots themselves are divs with no font set, so they cascade from body.

**Decision:** `system-ui` as primary — it resolves to the OS's native UI font (San Francisco on macOS, Segoe UI on Windows, Ubuntu/Roboto on Linux), giving the script a platform-native appearance without loading a remote font. `Inter` as secondary fallback — provides a high-quality geometric sans-serif for browsers that don't support `system-ui` (older Firefox, some Android WebViews). `sans-serif` as final fallback.

Full stack: `system-ui, -apple-system, "Segoe UI", Roboto, Inter, sans-serif`

Applied to: `.acn-zone` (orbital system root), `.acn-panel` (orbital panels), `#ai-nav-panel` in both legacy panel variants (isLeftChat and standard). By setting it on `.acn-zone`, all child elements (dots, labels, panel contents) inherit it automatically without needing per-element rules.

Font size increases were also applied throughout to improve legibility at the new scale:

| Element | Before | After |
|---------|--------|-------|
| Hover labels | 10px | 12px |
| Panel header h3 | 13px | 15px |
| Question text `.acn-qt` | 11px | 13px |
| Question number `.acn-qn` | 9px | 11px |
| Question summary `.acn-qw` | 9px | 11px |
| Stats bar `.acn-pstat` | 10px | 12px |
| Close button `.acn-xb` | 10px | 12px |
| Context label | 9px | 10px |
| Context percentage | 10px | 12px |
| Search hint | 10px | 12px |
| Search input | 12px | 14px |
| Wheel hint | 9px | 11px |
| Settings platform names | 11px | 13px |
| Reset button | 11px | 13px |
| Empty state | 11px | 13px |

---

### Question List Readability Improvements

**The problem:** Side-by-side comparison of old (v9.x floating panel) vs new (v10.0 orbital panel) showed the question items were harder to navigate in the new design. Three specific issues:

1. Question text (`.acn-qt`) was `color: #999` — medium grey, easy to miss when quickly scanning a list
2. Each question item had `border-left: 2px solid transparent` — the border existed structurally but was invisible at rest, so the list had no visual rhythm; items blended into each other
3. The accent-colored question numbers (`.acn-qn`) and summary text (`.acn-qw`) were too small to read at a glance

**Fixes:**
- `.acn-qt` color changed from `#999` to `#ddd` — near-white, high contrast against the `#1a1a1a` panel background
- `.acn-qi` border-left changed from `transparent` to `rgba(var(--acn-rgb), .25)` — always-visible left border in the platform accent color at 25% opacity. On hover, it transitions to `var(--acn-accent)` at full opacity. This creates a visual cadence through the list without being distracting at rest.
- `.acn-qw` color changed from `#444` to `#666` — visible but subdued; sufficient contrast for secondary metadata text

---

### Context Window Bar Implementation

**The problem:** The context bar in the Navigate panel (showing "—" and an empty fill bar) was a static stub. `orbPopulateNavigate()` built the DOM elements but never called any function to update them. The bar showed "—" for percentage and 0% fill regardless of conversation length.

**Initial approach — user chars × 3:** Estimate total conversation characters by summing `q.text.length` for all items in `_questions[]` (user messages only) and multiplying by 3 to account for AI responses. This was simple but imprecise — AI responses are often much longer than user questions, and the multiplier would be wildly wrong for conversations where the user asks short questions and gets long answers.

**Improved approach — DOM walk to scroll container:** Walk up the DOM from `_questions[0].element` (a known user message node) through its ancestors until finding the first element with `overflow-y: auto` or `overflow-y: scroll`. This is the conversation scroll container — it holds both user and AI messages. Reading `node.innerText.length` from this element gives the total character count for the entire visible conversation (user + AI), not just user messages.

```javascript
var anchor = _questions[0].element;
var node = anchor ? anchor.parentElement : null;
while (node && node !== document.body) {
    var st = window.getComputedStyle(node);
    if (st.overflowY === 'auto' || st.overflowY === 'scroll' ||
        st.overflow  === 'auto' || st.overflow  === 'scroll') {
        totalChars = (node.innerText || '').length;
        found = true;
        break;
    }
    node = node.parentElement;
}
if (!found || totalChars === 0) {
    totalChars = _questions.reduce(function (s, q) { return s + q.text.length; }, 0) * 3;
}
```

The fallback (`_questions` × 3) is kept in case no scroll container is found (e.g., the page uses a non-scrolling layout).

**Token estimation:** `estTokens = Math.round(totalChars / 4)`. The 1 token ≈ 4 characters heuristic is standard for English text.

**Per-platform context limits (`CTX_LIMITS`):**
```javascript
var CTX_LIMITS = {
    claude:     200000,
    chatgpt:    128000,
    grok:       131072,
    gemini:     1000000,
    perplexity: 127072,
};
```
For platforms not in this map (legacy app-builders), falls back to 128,000. The bar shows `estTokens / limit * 100`, clamped to 100%.

**Color coding:** Green (`#22c55e`) below 50%, amber (`#f59e0b`) at 50–74%, red (`#ef4444`) at 75%+. Applied to both the percentage text and the fill bar background.

**Metadata line:** Shows `~3.2K / 200K tokens (estimated)` — the `(estimated)` qualifier is intentional because character-division is an approximation, not exact tokenization.

---

### `orbClosePanel()` Guard in SPA Navigation Handlers

**The problem:** The `history.pushState` override and `popstate` event handler both called `orbClosePanel()` unconditionally. `orbClosePanel` is declared in the outer IIFE scope and has its own `if (!orbPanel) return` guard, so for legacy platforms this was technically a no-op rather than a crash. However, the unconditional call pattern was inconsistent with line 810, which uses `if (typeof orbOnScanComplete === 'function') orbOnScanComplete()`.

**Fix:** Both SPA handlers now use the same guard pattern:
```javascript
if (typeof orbClosePanel === 'function') orbClosePanel();
```
This makes the defensive intent explicit — if a future refactor moved `orbClosePanel` inside `injectOrbital()` (making it undefined in the outer scope), the guard would prevent a real ReferenceError.

---

## [10.0] - 2026-02-22

### Complete Architecture Rewrite — Orbital Button System

**Files modified:** `ai-conversation-navigator.user.js` (2,369 → 1,968 lines), `tests/test-all-platforms.js` (complete rewrite)

This release is a three-phase complete architectural rewrite. The v9.x codebase had accumulated compounding complexity across multiple AI assistant development sessions — the context/token tracking additions in v9.0–9.3 had entangled button injection with message detection, introduced inconsistent rendering patterns, and left behind debugging artifacts throughout the file. Rather than patching on top, the decision was to strip the codebase to its healthy core engine and rebuild the UI layer cleanly.

---

#### Phase 0 — Audit Findings

Read the full 2,369-line v9.x codebase before touching any code. Key findings:

**Entangled button/detection code:** MutationObserver callbacks were wired to trigger both message scanning and button rendering in the same callback path. There was no clean separation between the detection engine (which should run silently) and the UI layer (which should render independently).

**Dead code in Lovable selector chain:** The Lovable `getUserMessages()` function had `div[role="log"] .justify-end` as its primary selector — a pattern that never exists in Lovable's actual DOM. All three real user messages were being found three levels deep in the fallback chain on every call. The dead primary was silently skipped without error, so the detection appeared to work but was always running on backup selectors.

**Version string inconsistency:** The `@version` header read `9.6` but internal version constants in the codebase read `9.3`, `9.4`, or `9.6` depending on which component you were looking at — an artifact of the compressed multi-session sprint development.

**Context tracking architecture:** The v9.0–9.3 context/token tracking button had its own injection path, its own `#ai-context-panel`, and a passive `window.fetch` interceptor that ran on every network request. Removing it cleanly required identifying all three injection paths and their interdependencies.

**Debugging artifacts:** Commented-out selector experiments, temporary `console.log` calls, and redundant guards added during prior debugging sessions.

---

#### Phase 1 — Clean Foundation

**Removed (~1,410 lines):**
- All existing button/sidebar UI: `createToggle()`, `createPanel()`, `buildPanel()`, `buildContextPanel()`, `updateButtonPositions()`, and ~30 related helpers
- The context/token tracking system: fetch interception, DOM-based token estimation, rendering, the `#ai-context-panel` element
- All CSS string constants (`AI_NAV_STYLES`, `CONTEXT_STYLES`, etc.)
- Search panel UI and injection logic (the search algorithm was preserved internally)
- Per-platform button injection quirks added during v9.x debugging
- Dead code, commented experiments, debugging console.log calls

**Kept (the core engine):**
- `PLATFORMS` registry with 14 platform definitions and all `getUserMessages()` selector chains
- `generateSummary()` — text truncation for question display
- `detectPlatform()` — URL-based platform matching
- `scanConversation()` — question detection loop; populates `_questions[]` array as `[{ element, text, summary, vsIndex? }]`
- `MutationObserver` setup for SPA-aware re-scanning
- `history.pushState` / `history.replaceState` SPA hooks
- `window._aiNavAlreadyLoaded` duplicate execution guard
- Virtual scroll accumulation logic for Emergent's virtuoso layout

**Bugs fixed during Phase 1:**
- **Lovable dead selector:** promoted `bg-neutral-200 rounded-xl` to primary position (it was the first selector that actually matched real Lovable DOM). Removed the never-matching `div[role="log"] .justify-end` primary entirely.
- **Version string:** unified to `10.0` throughout header and internals.

**Result:** 2,369 → 959 lines. The script detected platforms and found questions but rendered no UI at all.

---

#### Phase 2 — Orbital Button System

Built the new UI as a clean fixed-position overlay on top of the Phase 1 engine. The orbital zone (`div#acn-zone`) is injected into `document.body` and is architecturally independent of each platform's DOM structure.

**Color system (`ORB_COLORS`):** Five verified platform accent colors. App-builder platforms (bolt, lovable, replit, v0, base44, emergent, firebase) fall back to Claude orange since their brand colors were not verified at time of writing.
```javascript
var ORB_COLORS = {
    claude:     { bg: '#d97706', rgb: '217,119,6',   shadow: 'rgba(217,119,6,.25)'   },
    chatgpt:    { bg: '#ffffff', rgb: '255,255,255', shadow: 'rgba(255,255,255,.25)' },
    grok:       { bg: '#e53e3e', rgb: '229,62,62',   shadow: 'rgba(229,62,62,.25)'   },
    gemini:     { bg: '#4285f4', rgb: '66,133,244',  shadow: 'rgba(66,133,244,.25)'  },
    perplexity: { bg: '#20b2aa', rgb: '32,178,170',  shadow: 'rgba(32,178,170,.25)'  },
};
var orbTheme = ORB_COLORS[platform.id] || ORB_COLORS.claude;
```

**Feature registry (`ORB_FEATURES`):** Single source-of-truth array drives slot positions, panel IDs, icons, and labels. Adding a 7th feature requires one array entry and one panel builder function — no other code changes.
```javascript
var ORB_FEATURES = [
    { id: 'nav',       icon: '✳', label: 'Navigate',  panelId: 'acn-panel-nav'       },
    { id: 'search',    icon: '⌕', label: 'Search',    panelId: 'acn-panel-search'    },
    { id: 'bookmarks', icon: '⚑', label: 'Bookmarks', panelId: 'acn-panel-bookmarks' },
    { id: 'summary',   icon: 'Σ', label: 'Summary',   panelId: 'acn-panel-summary'   },
    { id: 'export',    icon: '↗', label: 'Export',    panelId: 'acn-panel-export'    },
    { id: 'settings',  icon: '⚙', label: 'Settings',  panelId: 'acn-panel-settings'  },
];
```

**Three display modes (`orbMode`):**
- `show-all` — all 6 dots at equal opacity on hover; vertical stack; default mode
- `arc` — slot-rule lookup table drives position along a polygon arc; scroll wheel rotates focus; brightness follows slot position
- `wheel` — conveyor belt wrapping; Navigate dot (index 0) gets a persistent brightness boost; symmetric boundary behavior on wrap

**CSS transition split — critical for feel:** Two separate CSS transitions per dot:
- `opacity 80ms ease` — snaps immediately, so brightness feels locked to the dot's current position
- `transform/position 300ms cubic-bezier(0.34, 1.56, 0.64, 1)` — springy motion for position changes

Without this split, opacity would animate across the full 300ms of the position animation, making brightness "chase" the moving dot rather than snap to it. The 80ms opacity transition was the single most important tuning decision for making the system feel responsive rather than floaty.

**Left-chat platform positioning:** For the 6 app-builder platforms with a split chat/preview layout (bolt, lovable, replit, v0, base44, emergent), `getChatBoundaryX()` locates the right edge of the chat panel. `orbPositionForLeftChat()` computes `zone.style.right = viewport.width - boundary.right + 'px'`, placing the orbital cluster exactly at the chat/preview divider rather than at the viewport edge.

**Settings persistence:** `localStorage._acnv10` stores `{ mode, natural }`. Survives page refreshes and SPA navigation.

**Defensive injection guards:**
- `orbInjectCSS()` checks `document.getElementById('acn-style')` and returns early if already present — prevents CSS duplication on SPA re-inject cycles where `injectOrbital()` is called again on route change
- `injectOrbital()` runs `document.querySelectorAll('.acn-panel').forEach(p => p.remove())` before building new panels — cleans up orphaned panels from a previous injection cycle that may have been disconnected from the zone but not garbage collected

**Panel implementation status at v10.0:**
- Navigate: Fully functional — lists detected questions, click scrolls to message
- Search: Functional — text input filters `_questions[]` by content
- Settings: Functional — mode selector (show-all / arc / wheel), scroll direction toggle
- Bookmarks, Summary, Export: Placeholder UI only (non-functional, for future sprints)

---

#### Phase 3 — Contract-Based Test Suite

**Problem with old tests:** The existing `tests/test-all-platforms.js` was written against v9.x internal element IDs (`#ai-nav-button-container`, `#ai-nav-panel`, `.ai-nav-item`). These selectors broke immediately on the v10.0 rewrite. The first v10.0 rewrite of the tests still used internal IDs (`#acn-zone`, `#acn-dot-nav`, `.acn-qi`) — these would break again on v11.0. The root problem was tests coupling to implementation details rather than a stable interface.

**Solution — DOM contract via `data-acn-*` attributes:** The script publishes 9 stable role attributes on key elements. Tests query ONLY these attributes. The UI can be completely rebuilt in any future version — as long as the script assigns the 9 role attributes to the corresponding elements, the test suite passes without modification.

| Attribute | Set on | Behavior |
|-----------|--------|----------|
| `data-acn-role="zone"` | `#acn-zone` container | Presence confirms injection |
| `data-acn-role="styles"` | `<style>` element | CSS injection confirmed |
| `data-acn-role="nav-trigger"` | Navigate dot | Click target for tests |
| `data-acn-role="nav-panel"` | Navigate panel | Panel presence confirmed |
| `data-acn-role="nav-stat"` | Stats element | Also carries `data-acn-count="N"` |
| `data-acn-role="nav-list"` | Question list container | List structure confirmed |
| `data-acn-role="nav-item"` | Each question row | Count compared to mock page messages |
| `data-acn-role="nav-item-text"` | Question display text | Non-empty confirmed |
| `data-acn-role="panel-close"` | All close buttons | Close behavior tested |
| `data-acn-version="10.0"` | Zone | Version identification |
| `data-acn-accent="#hexcolor"` | Zone | Platform theme color confirmed |
| `data-acn-open="true"` | Open panels | State attribute, removed on close |

**Test structure:** 14 platforms × 12 tests = 168 total. Platform config contains only contract-facing fields: `{ name, mockFile, hostname, pathname, expectedMessages, expectedAccent }`. No internal CSS class names, no `isLeftChat` flag, no implementation-specific fields.

**12 tests per platform:**
1. Zone exists
2. Styles element exists
3. Navigate trigger exists
4. Navigate panel exists
5. Accent color matches platform spec
6. No duplicate zone (count === 1)
7. Clicking trigger sets `data-acn-open="true"` on panel
8. `data-acn-count` equals mock page's expected message count
9. `[data-acn-role="nav-item"]` count equals expected messages
10. All item texts are non-empty
11. Clicking an item doesn't throw
12. Close button removes `data-acn-open`

**Result:** 168/168 tests passing (Chromium).

---

## [9.6] - 2026-02-22

### Security — Trusted Types Compliance Refactor
**Problem:** The v9.4 search renderer used `innerHTML` to update results. In strict Content Security Policy (CSP) environments that enforce Trusted Types (like modern Claude or ChatGPT), this caused the script to crash immediately upon execution.

**Resolution:** Refactored the `executeConversationSearch` function to use programmatic DOM APIs (`createElement`, `textContent`) for all rendering. The script now assembles result items as a safe DOM tree instead of injecting raw HTML strings, making it fully compatible with secure-by-default browser policies.

### Fixed — Bolt.new Visibility Architecture & Left-Chat Sync
**Problem:** 
1. The AI Nav button was invisible on Bolt.new because it incorrectly detected a hidden CodeMirror editor as the chat boundary, placing the button off-screen.
2. App-Builder buttons (Bolt, Lovable, Replit) "snapped" instantly instead of animating when the panel opened.
3. Scrolling the chat window while the Search Panel was open would cause the buttons to violently snap shut.

**Method:**
- **Inward-Pointing Geometry:** Redesigned the `left-chat` button container to anchor to the boundary's `right` edge (viewport-relative) instead of `left`, ensuring it expands outward into the preview pane.
- **CodeMirror Filtering:** Updated `getChatBoundaryX` to filter out non-visible or off-screen elements during boundary detection.
- **Scrollbar Compensation:** Added a `scrollbarOffset: 16` to the Bolt platform profile to prevent native OS scrollbars from occluding the UI.
- **Animation Sync:** Added `transition: right` to the button container CSS to match the panel's expansion timing.

---

## [9.4] - 2026-02-22

### Added — Universal Conversation Search

**Problem:** Users wanted to quickly locate specific keywords or topics discussed previously in a very long conversation, without aimlessly scrolling.

**Method:** 
Instead of writing and maintaining 14 different platform-specific web scrapers to target and differentiate AI responses from user responses, the v9.4 engine uses a universal DOM `TreeWalker`.
1. It traverses all `NodeFilter.SHOW_TEXT` nodes in the `<main>` HTML body.
2. It excludes nodes inside `<script>`, `<style>`, and any of our injected `#ai-nav-panel` trees.
3. If the active text matches the case-insensitive search query, it resolves that node's parent block.
4. **Dynamic Role Mapping:** To figure out who said the word without platform-specific rules, the tool dynamically iterates over the elements returned by `platform.getUserMessages()`. If the match's parent aligns inside any of those elements, the block is tagged uniquely as "Question". If it falls anywhere else in the document, it is deduced as an "Answer" from the AI agent.

**Resolution:** 
A 3rd button "🔍 Search" was added to the floating UI stack. Clicking opens a new `#ai-search-panel` containing a 300ms debounced input field. Entering queries builds a formatted, scrollable list of 80-character snippet windows centered around the actively yellow-highlighted word. Clicking smoothly scrolls the viewport to that exact conversation block and flashes the background momentarily.

---

## [9.3] - 2026-02-22

### Refactored — Context Tracker Dedicated Panel & Button UI Redesign

**Problem:** The addition of the Context feature in v9.0 crammed too much interface into the question navigation panel. The single floating button required users to blindly click to understand its purpose.

**Method:**
Refactored the singular floating toggle into a modular stacked `#ai-nav-button-container`. 
- **Isolated Panels:** The Context Tracker was separated entirely from the Navigation panel into its own `#ai-context-panel`, triggered exclusively by a dedicated "bar chart" button.
- **Uniform Styling:** All button styles were converged into a `.ai-nav-floating-btn` class. Fixed pixel-widths were enforced (48px collapsed, 127px expanded) overriding variable emoji font metrics to ensure perfectly flush stack bounds.
- **Hover Bridges & Synchronization:** The distance between the stacked buttons was reduced to `2px`. More importantly, an invisible `::after` pseudo-element was injected expanding outward from the buttons. 
- When an active panel (like Navigation) is open, hovering the button stack expands ALL feature buttons continuously. The `::after` hover bridges allow the user's cursor to physically traverse the 2px gap between the buttons without triggering a `mouseleave` collapse loop.

**Resolution:** Users now experience a premium, synchronized 3-button stack capable of seamless cross-toggling, completely protected against sudden dropping when crossing the button gap boundaries.

---

## [9.0] - 2026-02-22

### Added — Context & Token Tracking (Claude, ChatGPT, Grok, Gemini)

**Problem:** Users had no visibility into how much of a chat's context window was consumed, so degradation or truncation could happen without warning.

**Root cause:** Platform frontends do not provide a stable, user-visible context telemetry surface in the DOM by default.

**Method:** Implemented a two-tier approach in the sidebar:
- Tier 1 (default): DOM-based estimation by counting all visible user + assistant text, converting chars to tokens (`0.25` tokens/char), and adding a `10K` system/formatting buffer.
- Tier 2 (experimental, Claude-only): passive `window.fetch` interception of streaming SSE events to capture real `input_tokens`/`output_tokens` when available.

**Resolution:** Added a context indicator UI for Claude (`200K`), ChatGPT (`128K`), Grok (`128K`), and Gemini (`1M`) showing:
- 10-segment usage bar with threshold coloring (green/yellow/orange/red)
- token usage text (`~` prefix for estimates, no prefix for intercepted real data)
- high-usage warnings at `80%+`
- tooltip explaining estimation limits

Other supported platforms remain unchanged and do not show the context bar.

---

## [8.0] - 2026-02-18

### Refactored — Platform Registry Architecture

Major internal refactor: consolidated all scattered platform-specific logic into a single `PLATFORMS` registry object. **No user-facing behavior changes.** All 140 tests pass (14 platforms × 10 tests) — zero regressions.

#### What Changed

**Before (v7.8):** Platform data was scattered across 10+ separate locations:
- `SITE` enum object
- `detectSite()` function (hostname → constant mapping)
- `THEME` object (colors per platform)
- `ICONS` object (Unicode symbols per platform)
- `siteTitles` object (display names per platform)
- `LEFT_CHAT_SITES` array
- `VIRTUAL_SCROLL_SITES` array
- `SPA_SITES` array
- `getUserMessages()` — a 400-line `if/else if` chain with 13 branches
- Inline conditionals for scrollbar offsets, path guards, retry delays, boundary selectors, text extractors, and boundary strategies

Adding a new platform required touching 10+ locations and keeping them all in sync.

**After (v8.0):** One `PLATFORMS` registry at the top of the file holds everything per-platform:

```javascript
const PLATFORMS = {
    claude: {
        id: 'claude',
        title: 'Claude',
        match: function (host) { return host.includes('claude.ai'); },
        theme: { accent: '#d97706', accentHover: '#b45309', ... },
        icon: '\u2733',
        layout: 'standard',
        virtualScroll: false,
        spa: false,
        scrollbarOffset: 0,
        boundarySelectors: null,
        boundaryStrategy: null,
        pathGuard: null,
        initGuards: [],
        retryDelays: [],
        textCleanup: [{ regex: /^You said\s*/i, replace: '' }],
        textExtractor: null,
        getUserMessages: function () { ... },
    },
    // ... 12 more platforms
};
```

**Adding a new platform now requires adding ONE entry** to the `PLATFORMS` object — nothing else to touch (plus the `@match` URL in the userscript header).

#### Migration Details

| Old Location | New Location | Notes |
|---|---|---|
| `SITE` enum | Removed — `platform.id` replaces `SITE.X` constants | Dead code, no remaining references |
| `detectSite()` | `detectPlatform()` | Iterates `PLATFORMS` and calls each platform's `match()` function |
| `THEME[site]` | `platform.theme` | Bridge variable `theme = platform.theme` kept for readability |
| `ICONS[site]` | `platform.icon` | Bridge variable `siteIcon = platform.icon` kept |
| `siteTitles[site]` | `platform.title` | Bridge variable `siteTitle = platform.title` kept |
| `LEFT_CHAT_SITES.includes(site)` | `platform.layout === 'left-chat'` | Bridge variable `isLeftChat` kept |
| `VIRTUAL_SCROLL_SITES.includes(site)` | `platform.virtualScroll` | Bridge variable `isVirtualScroll` kept |
| `SPA_SITES.includes(site)` | `platform.spa` | Used directly |
| `getUserMessages()` if/else chain | `platform.getUserMessages()` | 400 lines → 1-line dispatcher |
| Inline scrollbar offset | `platform.scrollbarOffset` | |
| Inline path guard | `platform.pathGuard` | |
| Inline retry delays | `platform.retryDelays` | |
| Inline boundary selectors | `platform.boundarySelectors` | |
| Inline boundary strategy | `platform.boundaryStrategy` | |
| Inline text extractor | `platform.textExtractor` | |
| CSS ternaries for toggleBorder/numberColor | `theme.toggleBorder`, `theme.numberColor` | |

#### Bridge Variables Retained

Five bridge variables remain as readable aliases — they are used 50+ times downstream and removing them would hurt readability without functional benefit:

```javascript
const theme = platform.theme;
const siteIcon = platform.icon;
const siteTitle = platform.title;
const isLeftChat = platform.layout === 'left-chat';
const isVirtualScroll = platform.virtualScroll;
```

#### Dead Code Removed

- `SITE` enum object (12 string constants)
- `currentSite` variable
- The entire 400-line `getUserMessages()` if/else if chain (replaced by per-platform methods)

#### Testing

All 140 tests pass on Chromium (14 platforms × 10 tests per platform). No selector changes — all DOM selectors are identical to v7.8.

#### Net Line Count

The file grew slightly due to the registry structure overhead, but the `getUserMessages()` function shrank from ~400 lines to 3 lines. The net effect is better locality — all platform data is in one place rather than scattered across 10+ locations.

---

## [7.8] - 2026-02-16

### Fixed — Firebase Studio: Script Injecting into Wrong Iframe (0 Questions Detected)

Firebase Studio was the only platform where the navigator detected 0 questions despite chat messages being present in the DOM. This turned out to be a unique cross-origin iframe injection problem — fundamentally different from all other platform bugs we've encountered, which were selector/DOM structure issues. Firebase Studio's bug was that the script never reached the DOM with chat messages at all.

#### What It Looked Like

On `studio.firebase.google.com`, the navigator showed 0 questions. The toggle button appeared (in one iframe instance), but clicking it showed "No messages found." Console logs showed the script loaded and ran retry scans at 5s, 10s, and 20s — all finding 0 messages. Meanwhile, manually running `document.querySelectorAll('[class*="_chatMessage_"]')` in the correct iframe context returned 4 elements. The selectors were correct; the script was running in the wrong place.

#### Firebase Studio's Iframe Architecture

Firebase Studio is unlike any other supported platform. While most AI chat sites render everything in a single top-level document, Firebase Studio uses a multi-layer iframe architecture:

```
Top frame: studio.firebase.google.com (shell — ~157 DOM elements, no chat UI)
  ├── iframe #0: about:blank
  ├── iframe #1: 6000-firebase-studio-{id}.cluster-{hash}.cloudworkstations.dev/capra/...
  │     (THE WORKSPACE — contains app preview + chat panel + all chat DOM elements)
  │     └── nested iframe: 6000-firebase-studio-{id}.cluster-{hash}.cloudworkstations.dev/
  │           (APP PREVIEW — renders the user's app, e.g. FridgeChef)
  ├── iframe #2: firebase-studio-{id}.cluster-{hash}.cloudworkstations.dev/env/msg/...
  │     (MESSAGING ENDPOINT — blank page, no chat UI, used for internal communication)
  └── iframe #3: accounts.google.com/... (Google auth)
```

Key observations:
- The top frame (`studio.firebase.google.com`) is just a shell — it contains the Firebase Studio chrome (sidebar, tabs) but zero chat elements
- The actual chat UI with `_chatMessage_` and `_isUser_` CSS module classes lives in iframe #1
- iframe #1 uses a **port-prefixed** hostname: `6000-firebase-studio-...cloudworkstations.dev` (port 6000 mapped to the workspace)
- iframe #2 uses a **non-port-prefixed** hostname: `firebase-studio-...cloudworkstations.dev` (the `/env/msg` messaging endpoint)
- iframe #1 also contains a **nested iframe** for the app preview, on the same `cloudworkstations.dev` domain

This architecture created three distinct bugs that all needed fixing.

#### Bug 1: Tampermonkey `@match` Not Matching Port-Prefixed Hostnames

**Root cause:** The v7.7 script had `@include https://firebase-studio-*.cloudworkstations.dev/*` which uses Tampermonkey's glob matching. The `*` in glob mode matches any characters, but the pattern required the hostname to START with `firebase-studio-`. The actual workspace iframe has hostname `6000-firebase-studio-...cloudworkstations.dev` — it starts with `6000-`, not `firebase-studio-`.

**How we confirmed this:** Navigated directly to the `6000-firebase-studio-...` URL in the browser, checked the Tampermonkey icon — it showed "no script running." This confirmed the `@include` pattern wasn't matching.

**Fix:** Replaced the narrow `@include` with two broader rules:
```
// @match        https://*.cloudworkstations.dev/*
// @include      https://*cloudworkstations.dev/*
```
Both `@match` (Chrome match pattern) and `@include` (glob pattern) are needed because `@match` alone was not matching the port-prefixed hostname in testing (possibly a Tampermonkey implementation detail with very long subdomain strings). The `@include` glob `*cloudworkstations.dev` matches any hostname ending in `cloudworkstations.dev`, regardless of prefix.

**What we initially tried that didn't work:**
- `@match https://*.cloudworkstations.dev/*` alone — Tampermonkey showed no script running on the 6000- URL despite this pattern theoretically matching. We kept it as defense-in-depth but added `@include` as the reliable fallback.

#### Bug 2: `detectSite()` Regex Rejecting Port-Prefixed Hostnames

**Root cause:** Even after fixing the injection, `detectSite()` used `/^firebase-studio-/.test(hostname)` which requires the hostname to START with `firebase-studio-`. The workspace hostname `6000-firebase-studio-...cloudworkstations.dev` starts with `6000-`, so the regex returned false, and `detectSite()` returned `null` — causing the script to exit with "Unknown site."

**Fix:** Changed from a start-anchored regex to an includes check:
```javascript
// Before (v7.7):
if (hostname.includes('cloudworkstations.dev') && /^firebase-studio-/.test(hostname)) return SITE.FIREBASE_STUDIO;

// After (v7.8):
if (hostname.includes('cloudworkstations.dev') && hostname.includes('firebase-studio-')) return SITE.FIREBASE_STUDIO;
```

The trailing `-` in `firebase-studio-` is intentional — it distinguishes the hostname component from any other use of the string "firebase-studio" (e.g., in CSS module class names).

#### Bug 3: Script Running in Multiple Wrong Iframes (Duplicate Buttons)

After fixing Bugs 1 and 2, the script successfully ran in the workspace iframe — but it also ran in every OTHER `cloudworkstations.dev` iframe, creating duplicate buttons:

**Duplicate source 1: The `/env/msg` messaging endpoint** (iframe #2). This iframe has `firebase-studio-` in its hostname and is on `cloudworkstations.dev`, so it matched both `@include` and `detectSite()`. But it's a blank messaging endpoint with 0 chat elements. The script created a toggle button here that floated over the main page.

**Duplicate source 2: The app preview** (nested inside iframe #1). The workspace iframe embeds the user's app in a sub-iframe. This sub-iframe is also on `6000-firebase-studio-...cloudworkstations.dev` (same domain as the workspace), so it matched everything. The script created a second toggle button inside the app preview area.

**How we confirmed the duplicates:** Ran `document.querySelectorAll('iframe').forEach((f, i) => console.log(i, f.src))` from the workspace iframe context. Found one nested iframe on the same `cloudworkstations.dev` domain. Console also showed "AI Conversation Navigator v7.8 loaded for Firebase Studio!" appearing twice.

**What we tried first that partially worked:**
1. **Skip `/env/` paths:** Added `if (pathname.startsWith('/env/')) return;` — this fixed the /env/msg duplicate but not the app preview duplicate.
2. **Check `window.parent !== window.top`:** The app preview is a sub-sub-iframe (nested inside the workspace, which is nested inside the top frame). So `window.parent !== window.top` is true for the app preview when accessed via `studio.firebase.google.com`. But when the user navigates directly to the `6000-` URL (making the workspace the top frame), the app preview becomes a direct child of the top frame, and `window.parent === window.top` — so this check failed in that scenario.

**Final fix:** The workspace iframe always has `/capra/` in its URL path. The app preview has `/` and the messaging endpoint has `/env/msg`. This is the reliable discriminator regardless of iframe nesting depth:

```javascript
// Firebase Studio: multiple iframes on cloudworkstations.dev match our @include rule
// (workspace, app preview, /env/msg endpoint). Only the workspace has the chat UI,
// and its path always starts with /capra/. Skip all other cloudworkstations.dev iframes.
if (currentSite === SITE.FIREBASE_STUDIO &&
    window.location.hostname.includes('cloudworkstations.dev') &&
    !window.location.pathname.startsWith('/capra/')) {
    console.log('AI Conversation Navigator: Firebase Studio non-workspace iframe, skipping.');
    return;
}
```

This single check replaces the previous nested if/try-catch approach and works in all scenarios:
- **Normal access** (via `studio.firebase.google.com`): Top frame skipped by existing check. Workspace iframe (`/capra/`) runs. App preview (`/`) skipped. `/env/msg` iframe skipped.
- **Direct access** (navigating to `6000-` URL): Workspace becomes top frame and runs. App preview (`/`) skipped.

#### Red Herring: `window._aiNavAlreadyLoaded` Returning `undefined`

During debugging, we checked `window._aiNavAlreadyLoaded` in the iframe console to see if the script had run. It returned `undefined` in ALL contexts — even the one where the script was clearly running (console logs visible). This led us to initially think the script wasn't running anywhere.

**Why this happened:** Tampermonkey's `@grant GM_addStyle` puts the script in a sandboxed execution environment. The script's `window` is a Tampermonkey sandbox proxy, not the page's real `window` object. So `window._aiNavAlreadyLoaded = true` sets the flag on the sandbox window, while `window._aiNavAlreadyLoaded` typed in the DevTools console reads from the page's real window — they're different objects.

**Lesson learned:** On Tampermonkey scripts with `@grant` directives, console log messages are the reliable indicator of script execution, not `window` property checks from DevTools.

#### Why This Problem Is Unique to Firebase Studio

Every other supported platform renders its chat UI in the top-level document. Even platforms with complex layouts (Bolt's split pane, Replit's IDE panels, Emergent's virtual scroller) keep the chat DOM in the same document that the script naturally injects into. Firebase Studio is the only platform that:
1. Puts the chat in a cross-origin iframe (requiring `@include`/`@match` for a different domain)
2. Has multiple iframes on the same domain with different purposes (workspace vs messaging vs app preview)
3. Uses port-prefixed subdomains that break standard URL pattern matching
4. Nests iframes inside iframes on the same domain

This combination means the typical Tampermonkey pattern of "match a URL, detect the site, inject the UI" isn't sufficient. Firebase Studio requires explicit iframe discrimination logic that no other platform needs.

#### Summary of All Firebase Studio Skip Logic (v7.8)

The script has three Firebase Studio-specific guards, executed in order:

| Guard | Condition | What it catches |
|-------|-----------|----------------|
| **Top frame skip** | `window === window.top` AND hostname is `studio.firebase.google.com` | The top frame shell (no chat content) |
| **Non-workspace skip** | hostname includes `cloudworkstations.dev` AND path doesn't start with `/capra/` | App preview (`/`), messaging endpoint (`/env/msg`), any other cloudworkstations.dev iframe |
| **(implicit)** | `detectSite()` returns null | Any cloudworkstations.dev iframe without `firebase-studio-` in hostname (e.g., other Google Cloud Workstations) |

#### Test Updates

Updated `tests/test-all-platforms.js` Firebase Studio test config:
- Changed `hostname` from `firebase-studio-12345.cluster-abc123.cloudworkstations.dev` to `6000-firebase-studio-12345.cluster-abc123.cloudworkstations.dev` (port-prefixed, matching real workspace)
- Changed `pathname` from `/` to `/capra/` (matching real workspace path)

All 140 tests pass (14 platforms × 10 tests).

---

## [7.6] - 2026-02-15

### Fixed — Replit: 3x Duplicate Questions + Ghost Notch Button Not Appearing on First Load

Two bugs fixed by replacing incorrect selectors with ones derived from live DOM inspection.

#### Bug 1: Each Question Appeared 3 Times in the Navigation Panel

**Root cause:** All four primary selectors failed because Replit uses `data-cy` (Cypress test attribute), NOT `data-testid`:
- `[data-testid*="user-message"]` → 0 matches (wrong attribute name)
- `[data-message-role="user"]` → 0 matches (doesn't exist)
- `[data-role="user"]` → 0 matches (doesn't exist)
- `[data-author="user"]` → 0 matches (doesn't exist)

Since all primaries returned 0, the dedup logic was skipped entirely (it only runs when `messages.length > 0`). Then Fallback 1 fired: `[class*="userMessage"], [class*="UserMessage"]`, which matched **3 nested elements per user message**:

```
A: div.EventRenderer-module_RTGgnG_userMessage       ← matches [class*="userMessage"] (outermost)
  B: div[data-cy="user-message"]                     ← THE CORRECT TARGET (no userMessage in class)
    C: div.UserMessage-module_wrN9Aa_userMessageSurfaceShades  ← matches (middle)
      D: span
        E: div.UserMessage-module_wrN9Aa_userMessageSurfaceShades  ← matches (innermost)
          F: div.rendered-markdown
            G: div.Markdown-module_KWqogW_markdownTheme
              H: <p>actual text</p>
```

Elements A, C, and E all contain "userMessage" in their CSS module class names. No dedup ran on these fallback results, so all 3 were shown per question.

**Fix:** Changed primary selector to `[data-cy="user-message"]`, which targets element B — exactly one per user message. Added `[data-event-type="user-message"]` as secondary (same element, alternate attribute). Restructured fallback chain with proper dedup as safety net.

#### Bug 2: Ghost Notch Button Not Appearing on First Page Load

**Root cause:** In `getChatBoundaryX()` Strategy 2, the Replit message selector was `[data-testid*="user-message"]` — same wrong attribute. Strategy 2 found no messages → couldn't walk up to the chat container → returned null → button stayed hidden. After a page refresh, the SPA rendered faster from cache and Strategy 1 (textarea walkup) or Strategy 3 (iframe detection) succeeded.

**Fix:** Updated Strategy 2's Replit selector to `[data-cy="user-message"], [data-event-type="user-message"]`.

#### Mock Test Page Updated

Rewrote `tests/mock-pages/replit.html` to match the real Replit DOM structure:
- Full A→H nesting hierarchy with CSS module classes
- `data-cy="user-message"` and `data-event-type="user-message"` attributes
- Double `UserMessage-module` elements (C and E) that caused the 3x bug
- `EventRenderer-module` with `userMessage` in class name
- `AutoScroller-module` container wrapper
- All 140 tests pass (14 platforms × 10 tests)

V0 and Emergent were fixed in v7.7 (see below). `DOM-REFERENCE.md` created with real DOM structures of all platforms.

---

## [7.7] - 2026-02-15

### Fixed — V0: 0 Questions Detected + Button Invisible Until Refresh

**Root cause (message detection):** ALL 6 primary selectors were guesses that don't exist in V0's DOM:
- `[data-role="user"]` — doesn't exist
- `[data-message-role="user"]` — doesn't exist
- `[data-message-author-role="user"]` — doesn't exist
- `[data-message-author="user"]` — doesn't exist
- `[data-testid*="user-message"]` — actual value is `"message"` (no "user" in it)
- `[data-sender="user"]` — doesn't exist

ALL 6 fallbacks also failed because V0 doesn't use the alignment classes our fallbacks relied on:
- No `justify-end`, `self-end`, `ml-auto` — V0 uses `items-end`, `origin-right` instead
- No `bg-muted`, `bg-secondary` — V0 uses `bg-v0-gray-200`
- No `[data-message-id]` — V0 uses regular `id` attribute with hash

**Root cause (button invisible):** Boundary detection Strategy 2 used `[data-role="user"]` which also doesn't exist. No boundary found → `getChatBoundaryX()` returns null → `.ai-nav-positioned` class never added → opacity stays at 0. Button only appeared after page refresh when Strategy 1 (textarea walkup) succeeded on faster SPA re-render.

**Fix (message detection):** Replaced entire V0 selector chain with approach based on live DOM inspection:
```javascript
// Primary: data-testid="message" filtered by origin-right (user = right-aligned)
var v0MsgAll = document.querySelectorAll('[data-testid="message"]');
messages = Array.from(v0MsgAll).filter(function(el) {
    var cls = el.className || '';
    return cls.includes('origin-right') && cls.includes('items-end');
});
```
V0 uses `data-testid="message"` on ALL messages (user + AI). User messages have `origin-right items-end` classes; AI messages have `origin-left items-start`. Filtering by both classes reliably distinguishes user messages.

Fallback chain:
1. `items-end` only (in case `origin-right` changes)
2. Bubble class `bg-v0-gray-200` / `group/message-bubble`
3. `role="listitem"` with alignment check

**Fix (button invisible):** Updated boundary detection selector to `[data-testid="message"]`.

**Mock page rewritten:** `tests/mock-pages/v0.html` now matches real V0 DOM — includes `data-testid="message"` with `origin-right items-end` for user messages and `origin-left items-start` for AI messages, full A→I nesting with `@container/message`, `group/message-bubble`, `bg-v0-gray-200`, and copy buttons that should NOT be detected.

### Fixed — Emergent: Ghost Notch Button Invisible (Two Root Causes)

The Emergent ghost notch button stayed at `opacity: 0` indefinitely, never transitioning to the resting `opacity: 0.35`. This had two independent root causes that both needed fixing.

**Root cause 1 — Boundary detection failure:** The standard `_walkUpToChatContainer()` walks up from a message element looking for a container with `width < 65% viewport`. Emergent uses `div.absolute.inset-0` as a layout container, which inherits full viewport width from its flex parent. Walking up past this element hits full-width ancestors that fail the width check → `getChatBoundaryX()` returns null → `.ai-nav-positioned` never added → opacity stays at 0.

**Root cause 2 — Periodic interval killing stability:** The 3-second periodic boundary check was resetting `_lastBoundaryX = null` before each call to `updateLeftChatPositions()`. The two-consecutive-stable-polls requirement could never be met via the interval because the first poll always compared against null (treated as unstable). Even if boundary detection eventually succeeded after the page fully rendered, the reset killed it.

**Fix 1 — Emergent-specific boundary detection:** Added a new branch at the top of `getChatBoundaryX()` that bypasses `_walkUpToChatContainer` entirely for Emergent:
```javascript
if (currentSite === SITE.EMERGENT) {
    var virtuosoScroller = document.querySelector(
        '[data-testid="virtuoso-scroller"], [data-virtuoso-scroller="true"]'
    );
    if (virtuosoScroller) {
        var vsRect = virtuosoScroller.getBoundingClientRect();
        if (vsRect.width > 200 && vsRect.width < window.innerWidth * 0.75
            && vsRect.height > window.innerHeight * 0.3) {
            return vsRect.right;
        }
    }
}
```
The virtuoso scroller `div` has a reliable `data-testid` attribute and its bounding rect directly represents the chat panel's dimensions.

**Fix 2 — Removed periodic `_lastBoundaryX` reset:** The `_lastBoundaryX = null` line was removed from the periodic interval. This allows late-rendering platforms to eventually achieve two consecutive stable polls, even if the boundary detection only starts working after initial page load completes.

### Fixed — Emergent: Reverted Opacity Band-Aid

A previous agent session increased Emergent's resting opacity from 0.35 to 0.75 and width from 8px to 14px as a workaround for the invisible button. Now that the actual root cause is fixed (boundary detection), the band-aid was reverted:
- Removed conditional `opacity: ${currentSite === SITE.EMERGENT ? '0.75' : '0.35'}` → now uses `0.35` for all platforms
- Removed conditional `width: 14px !important` override → now uses default `8px` for all platforms

### Fixed — Emergent: Question List Changing on Scroll (Virtual Scroll Architecture)

**What it looked like:** As the user scrolled through the chat, the navigation panel showed different questions appearing and disappearing. Many of the shown items were NOT user questions at all — they were AI agent status messages like "Backend is running", "Good progress!".

**Root cause:** Emergent uses **virtuoso virtual scrolling** — only DOM elements currently visible in the viewport exist in the DOM. Elements are recycled as the user scrolls. This caused two problems:

1. The 10-second periodic re-scan cleared and rebuilt the question list each time. When user messages scrolled out of view, the primary selector (`[data-testid^="user-message"]`) returned 0 results.
2. With 0 primary results, broad fallback selectors (3-7: `rounded-br-none`, `items-end`, `text-wrap`, `select-text`, chat container scan) fired and matched AI agent content that was currently visible.

**Why this only affects Emergent:** All other supported platforms keep all messages in the DOM regardless of scroll position. Emergent is the only platform using virtuoso virtual scrolling.

**Fix — Three-part approach:**

1. **Removed broad Emergent fallbacks 3-7:** Only the primary selector (`[data-testid^="user-message"]`) and ID-based fallback (`[id^="user-task"]`) remain. This prevents AI content from ever being matched.

2. **Added accumulative scanning for virtual scroll platforms:**
   ```javascript
   const VIRTUAL_SCROLL_SITES = [SITE.EMERGENT];
   const isVirtualScroll = VIRTUAL_SCROLL_SITES.includes(currentSite);
   var _vsAccumulatedKeys = new Set();
   ```
   In accumulation mode, `scanConversation()` adds newly discovered messages to the existing list without clearing it. Deduplication uses a text key (first 200 chars, normalized). The Refresh button does a full reset via `scanConversation(true)`. SPA navigation also clears the accumulated set.

3. **Stale DOM reference handling:** When the user clicks a nav item, the originally captured DOM element may have been recycled by virtuoso. The click handler checks `msg.isConnected` and, if stale, re-searches the current DOM for a matching element by text content. If the target message isn't currently in the DOM (scrolled far away), the click is silently ignored.

### Fixed — Emergent: No Questions on Initial Load

**What it looked like:** When Emergent first loaded, the navigation panel showed 0 questions. The user had to manually scroll all the way up through the chat for questions to appear in the panel.

**Root cause:** Emergent loads with the chat scrolled to the bottom. Virtuoso only renders messages currently in the viewport. Messages at the top of the conversation don't exist in the DOM until the user scrolls up to them. Since our scanner runs on page load (when only the bottom is rendered), it finds 0 user messages.

**Fix — Scroll-through collection on panel open:** When the panel opens on a virtual scroll platform, the script programmatically scrolls through the entire virtuoso container to force-render every message:
1. Saves the current `scrollTop` position
2. Forces a full reset (`scanConversation(true)`)
3. Builds an array of scroll positions: `[0, 80%_viewport, 160%_viewport, ...]` up to `scrollHeight`
4. Steps through each position with 250ms delays (for virtuoso to render)
5. At each position, runs `scanConversation()` in accumulation mode
6. After reaching the end, restores the original scroll position

This collects all user messages across the entire conversation regardless of initial scroll position.

### Fixed — Emergent: "No Messages Found" Text Persisting Above Questions

**What it looked like:** After questions loaded via accumulation, the "No messages found yet" placeholder text remained visible above the actual question list.

**Root cause:** The empty message element was created with `id="ai-nav-empty"` but the accumulation code used `.ai-nav-empty` (class selector) to find and remove it. The selector never matched.

**Fix:** Changed `list.querySelector('.ai-nav-empty')` to `document.getElementById('ai-nav-empty')`.

### Mock Page and Documentation Updates

- **`tests/mock-pages/emergent.html`:** Rewritten to match real Emergent DOM — includes virtuoso scroller (`data-testid="virtuoso-scroller"`), full A→M nesting hierarchy with `data-testid="user-message-user-task"`, icon sidebar, chat panel constrained by flex (`max-width:40%`), and preview panel.
- **`DOM-REFERENCE.md`:** Created comprehensive reference covering all 14 platform variants. Detailed DOM structures and debugging history for Replit, V0, Bolt.new, and Emergent (from live site inspection). Selector info and notes for all other platforms. Includes general patterns and common pitfalls section.
- All 140 tests pass (14 platforms × 10 tests).

---

## [7.5] - 2026-02-15

### Problem — Platform Selectors Not Matching Live DOM

After deploying v7.4 (which added mock test pages for 5 new platforms), live site testing on Bolt.new, Replit, V0, and Emergent revealed four distinct issues:

1. **Bolt.new** showed "You've used all your tokens" (a subscription warning) instead of actual user questions
2. **Replit** showed every question 3 times instead of once
3. **V0** showed 0 questions found
4. **Emergent** button was invisible until mouse hover, and the panel had spacing issues

### Technical Root Causes and Fixes

#### Bolt.new — Token Warning Picked Up as a Question

**Root cause:** The v7.4 primary selector `[class*="backdrop-blur"][class*="rounded"]` was based on the bolt.diy open-source fork, but bolt.new's actual production DOM uses a different structure:
- User messages: `<div data-message-id="..." class="self-end bg-bolt-elements-messages-background ...">` with text inside `<div class="_MarkdownContent_...">` children
- The "You've used all your tokens" warning: a `<span>` inside a `<div class="bg-bolt-elements-prompt-subscribeButton-background">` at the bottom of the page

The bolt.diy selectors found 0 user messages (no `backdrop-blur` in production), so fallbacks fired and matched the token warning text (which sat inside elements with `ml-auto` or `rounded-*` classes).

**Fix:** Reworked the entire Bolt selector chain:
1. **New primary:** `[data-message-id]` filtered by `self-end` class or `bg-bolt-elements-messages` — directly targets the production DOM structure
2. **Fallback 1:** `.self-end[class*="bg-bolt-elements"]` — alternate attribute-based match
3. **Fallback 2:** `[class*="_MarkdownContent_"]` inside `.self-end` parents — targets the text content divs
4. **Fallback 3:** Original `backdrop-blur` + `rounded` pattern (kept for bolt.diy fork compatibility)
5. **Fallback 4-5:** `ml-auto` rounded bubbles and grid children (kept from v7.4)
6. **All selectors:** Added `subscribeButton` and `prompt-subscribe` exclusion filters to prevent token/subscription warnings from ever being matched

Updated `tests/mock-pages/bolt.html` to use the production DOM structure (`data-message-id`, `self-end`, `bg-bolt-elements-messages-background`, `_MarkdownContent_`) and include a token warning element that should NOT be detected.

#### Replit — 3x Question Duplication

**Root cause:** The existing nesting deduplication (keep only innermost elements) handles the case where `data-testid*="user-message"` matches at multiple nesting levels (parent contains child). But on live Replit, 3 elements per message are matching the selector and they are NOT nested — they're siblings or cousins at the same DOM level. Each has identical `textContent`, but `el.contains(other)` returns `false` for all pairs, so nesting dedup keeps all 3.

**Fix:** Added a second deduplication step after the existing nesting dedup:
```javascript
// Text-content dedup: keep only the first element for each unique text
var replitSeen = {};
var replitTextDeduped = [];
for (var ri = 0; ri < replitMsgArr.length; ri++) {
    var replitTxt = replitMsgArr[ri].textContent.trim();
    if (replitTxt && !replitSeen[replitTxt]) {
        replitSeen[replitTxt] = true;
        replitTextDeduped.push(replitMsgArr[ri]);
    }
}
```

**Limitation:** This is a mitigation, not a root-cause fix. If a user genuinely asks the exact same question twice, the second instance would be filtered out. The proper fix requires live DOM inspection to understand why 3 elements match per question and to target only the correct one. See TROUBLESHOOTING.md for full diagnosis notes.

#### V0 — No Questions Detected

**Root cause:** All primary selectors (`[data-role="user"]`, `[data-message-role="user"]`, `[data-message-author-role="user"]`) and all 5 structural fallbacks return 0 results on the live V0 site. V0's Geist design system likely uses completely different data attributes and DOM patterns than what we assumed from research.

**Fix:** Added more selector variants to increase coverage:
- `[data-message-author="user"]`
- `[data-testid*="user-message"]`
- `[data-sender="user"]`
- New fallback: `[data-message-id]` containers filtered by alignment classes (`justify-end`, `self-end`, `ml-auto`, or containing `bg-muted` children)

**Limitation:** These additional selectors are educated guesses. Without live DOM inspection, we can't know V0's actual attribute patterns. See TROUBLESHOOTING.md for what's needed.

#### Emergent — Button Invisible Until Hover

**Root cause:** The ghost notch button at rest has `opacity: 0.35` and `width: 8px`. Against Emergent's dark interface, this combination makes the button virtually invisible — a 8px-wide strip at 35% opacity on a dark background doesn't register visually.

**Fix:** Added Emergent-specific CSS overrides:
```css
#ai-nav-toggle.ai-nav-positioned {
    opacity: 0.75 !important;  /* Was 0.35 for all platforms */
    width: 14px !important;    /* Was 8px */
}
```

This uses a conditional template literal in the CSS generation:
```javascript
opacity: ${currentSite === SITE.EMERGENT ? '0.75' : '0.35'} !important;
${currentSite === SITE.EMERGENT ? 'width: 14px !important;' : ''}
```

**Limitation:** Still under investigation — the 0.75 opacity + 14px width may still be insufficient on some Emergent page backgrounds. The panel spacing issue (gap when panel expands) is also unresolved. See TROUBLESHOOTING.md.

### Known Issues Remaining

All four fixes improve the situation but three platforms (Replit, V0, Emergent) need further live DOM inspection for complete resolution. See TROUBLESHOOTING.md → "Known Issues Under Investigation" and ROADMAP.md → "Next Priority: Platform Selector Deep-Dive" for the full plan.

---

## [7.4] - 2026-02-15

### Added — Mock Test Pages for 5 New Platforms + Selector Improvements

Extended the automated test suite from 9 platform variants to 14 by adding mock HTML pages for V0, Base44, Emergent, Perplexity, and Firebase Studio. Also refined selectors and visibility for 6 platforms based on initial testing.

#### New Mock Test Pages
- `tests/mock-pages/v0.html` — V0 with `data-role="user"` + copy button filtering (later rewritten in v7.7 to use `data-testid="message"` + `origin-right`/`items-end`)
- `tests/mock-pages/base44.html` — Base44 with `id="message-{uuid}"` + justify-end filter
- `tests/mock-pages/emergent.html` — Emergent with `data-testid="user-message-*"` + prose containers
- `tests/mock-pages/perplexity.html` — Perplexity with `.group/query` Tailwind variant
- `tests/mock-pages/firebase.html` — Firebase Studio with CSS Modules `_isUser_` pattern

#### Selector Refinements
- **Replit:** Added nesting deduplication — keeps only innermost elements when `data-testid*="user-message"` matches at multiple DOM levels
- **Emergent:** Added deduplication (same pattern as Replit) + scrollbar offset (14px left shift to avoid thick scrollbar overlap)
- **V0:** Added copy button/icon exclusion across all fallbacks

#### Icon Change
- **Firebase Studio:** Changed icon from ☄ (comet) to ✦ (four-pointed star) — same as Gemini since Firebase Studio runs Gemini under the hood, differentiated by the dark tangerine color theme

### Test Suite Results
All 140 tests pass (10 tests × 14 platform variants) on Chromium. The test infrastructure now covers every supported platform.

---

## [7.3] - 2026-02-15

### Problem — Ghost Notch Button Appearing on Home/Dashboard Pages

After deploying v7.1, the ghost notch button was appearing on pages where it shouldn't — specifically on **home/dashboard pages** of left-chat platforms (Bolt.new homepage, Lovable's project list, Emergent's home screen). These pages have no active chat session, so there's nothing to navigate. The button either showed at a fixed 35% position (wrong) or briefly flashed visible before disappearing (confusing).

### Technical Root Cause (Three Bugs, Fixed Across v7.2 → v7.3)

The v7.1 ghost notch had a fundamental design flaw: it used a **35% viewport fallback** when boundary detection couldn't find the chat panel edge. This meant the button ALWAYS appeared somewhere — even on pages with no chat panel at all. The fallback was added as a safety net during initial development, but it turned out to be exactly the wrong behavior for home pages.

Removing the fallback revealed two deeper bugs in the boundary detection and visibility lifecycle:

#### Bug 1: The 35% Viewport Fallback (v7.1 → fixed in v7.2)

**Root cause:** `getChatBoundaryX()` had a last-resort fallback at the bottom:
```javascript
// Last resort: assume 35% viewport
return window.innerWidth * 0.35;
```

This meant `getChatBoundaryX()` NEVER returned `null` — it always returned a number. So the "no chat detected → hide" branch in `updateLeftChatPositions` was unreachable dead code. The button always positioned itself somewhere.

**Why the fallback existed:** During v7.1 development, the boundary detection strategies (input walkup, message walkup, iframe detection) hadn't been validated on live sites yet. The 35% fallback was a conservative safety net — "if we can't figure out where the chat panel ends, at least put the button somewhere reasonable." In hindsight, "somewhere reasonable" on a home page is "nowhere."

**Fix (v7.2):** Removed the 35% fallback entirely. `getChatBoundaryX()` now returns `null` when no chat panel is detected, which causes `updateLeftChatPositions()` to hide the button with `display: none`.

**New concern this raised:** Without the fallback, the button's visibility now depends entirely on `getChatBoundaryX()` correctly distinguishing chat pages from home pages. This is harder than it sounds because **home pages on these platforms often have chat-like textareas** (Bolt: "Let's build a customer portal...", Emergent: "Build me a clone of netflix..."). These textareas could match Strategy 1's broad input selectors and trick the boundary detection into returning a value.

**Why it still works on home pages:** The `_walkUpToChatContainer()` function requires the input's ancestor to satisfy ALL of: `rect.left < 80` (starts near left edge), `width > 200 && width < 65% viewport` (narrow panel, not full-width), `height > 40% viewport` (tall). On home pages, these centered input cards have `rect.left > 80` (they're centered, not left-aligned), so walkup fails → returns null → button stays hidden. On real chat pages, the chat panel starts at the left edge (`rect.left ≈ 0`), is 30-50% of viewport width, and is full height — matching all criteria.

#### Bug 2: Elements Starting Visible at Opacity 0 (v7.2 → fixed in v7.3)

**Root cause:** Even after fixing Bug 1, on some pages the button would **briefly flash visible** before being hidden. This happened because elements were created with `display: ''` (visible) and `opacity: 0` (transparent). The CSS had hover rules that set `opacity: 1`, so if the user's mouse happened to be in the right area, they could discover the invisible button before `updateLeftChatPositions()` had a chance to set `display: none`.

The timeline was:
1. Script loads → toggle created with `display: ''`, `opacity: 0` (in DOM, hoverable)
2. 500ms later → first `updateLeftChatPositions()` poll runs → `getChatBoundaryX()` returns null → sets `display: none`
3. In that 500ms window, the element existed and was hoverable

**Fix:** Changed the initialization to create elements with `display: none` from the start on left-chat sites. Elements are ONLY made visible (`display: ''`) after `getChatBoundaryX()` returns a stable boundary. The `ensureElementsExist()` re-injection function also starts re-created elements as `display: none` when boundary hasn't been confirmed yet.

#### Bug 3: Boundary Fluctuation Causing Re-Hide Loop (v7.3)

**Root cause:** This was the most subtle bug. After the button successfully appeared at `0.35` opacity on a chat page, it would **go invisible again** and only be discoverable by hovering. The user described: "the buttons are not visible at all until I toggle a mouse over."

The problem was in `updateLeftChatPositions()`. The function polled every 500ms and compared the current boundary to `_lastBoundaryX` with a 3px tolerance. If the boundary shifted by more than 3px between polls, the code treated this as "boundary changed" and executed a full reset: `display: none`, remove `ai-nav-positioned` class, set `_boundaryDetected = false`.

On real sites, the chat panel boundary **fluctuates by small amounts** (4-8px) between polls due to:
- Layout reflows when new content streams in
- Scrollbar appearing/disappearing as message content changes height
- CSS transitions completing between polls
- The preview iframe adjusting its dimensions

This created a destructive cycle:
```
Poll 1: boundary = 500px → _lastBoundaryX = 500, position invisibly
Poll 2: boundary = 500px → stable! → show button, start fade-in
Poll 3: boundary = 504px → shift > 3px! → HIDE button, reset everything
Poll 4: boundary = 500px → shift from 504! → update _lastBoundaryX, stay hidden
Poll 5: boundary = 504px → shift from 500! → stays hidden
... cycles forever, or eventually stabilizes and re-shows, only to be hidden again on the next fluctuation
```

The button would appear for about 1 second (polls 2-3), then vanish and enter this hide/show/hide cycle. Because the cycle often settled back to hidden, the user only saw the button when explicitly hovering over its position.

**Additional sub-bug:** The original fade-in used a **3-second opacity transition** (`transition: opacity 3s ease` in the `ai-nav-positioned` class). This was designed for v7.1 where the position might shift, giving the button time to "settle." But combined with the display-none-first approach, it meant the button took 3+ seconds to reach even 0.2 opacity — making it appear invisible even when it WAS technically fading in. Users couldn't distinguish a button at 0.1 opacity from no button at all.

**Fix (v7.3 final):** Restructured `updateLeftChatPositions()` into three clearly separated phases:

```javascript
// Phase 1: No boundary → hide + full reset
if (!boundaryX) { hide; reset; return; }

// Phase 2: Already confirmed → just reposition smoothly, NEVER hide
if (_boundaryDetected) { update position; return; }

// Phase 3: Not yet confirmed → require 2 stable polls before showing
if (stable) { show; fade in; return; }
else { position invisibly; wait; }
```

The critical change: **once `_boundaryDetected` is true, the button is NEVER hidden again for position shifts** — only a `null` boundary (navigating away from the chat page entirely) will hide it. Position shifts during Phase 2 are handled by smoothly updating `style.right`, not by hiding and re-showing.

Also changed the opacity transition from 3s to 0.5s and removed the two-phase `ai-nav-ready` system (which existed solely to switch from 3s fade to fast hover transitions after the fade completed — unnecessary now that the fade itself is fast).

### Architecture: Final `updateLeftChatPositions()` Design

The function now has a clean three-phase structure with clear invariants:

| Phase | Condition | What happens | Can hide the button? |
|-------|-----------|-------------|---------------------|
| **1. No chat** | `boundaryX` is `null` | Full reset: `display: none`, clear timers, remove classes, reset `_boundaryDetected` | Yes — this is the ONLY path that hides |
| **2. Confirmed** | `_boundaryDetected === true` | Update `style.right` if boundary shifted ≥3px. No visibility changes. | No — never |
| **3. Detecting** | `_boundaryDetected === false` | If boundary matches `_lastBoundaryX` within 3px on two consecutive polls → confirm. Otherwise, store boundary and position invisibly. | No — stays hidden until confirmed |

**State transitions:**
```
[Page load] → Phase 3 (detecting)
Phase 3 + stable boundary → Phase 2 (confirmed, visible)
Phase 2 + null boundary → Phase 1 (hidden, reset) → Phase 3 on next non-null
Phase 2 + shifted boundary → Phase 2 (reposition, stay visible)
Phase 3 + shifting boundary → Phase 3 (keep waiting)
Phase 3 + null boundary → Phase 1 (hidden, reset)
```

### CSS Changes

```css
/* Before (v7.1): Two-phase fade system */
#ai-nav-toggle.ai-nav-positioned {
    opacity: 0.35 !important;
    transition: ... opacity 3s ease ... !important;  /* Slow 3-second fade */
}
#ai-nav-toggle.ai-nav-ready {
    transition: ... opacity 0.3s ease ... !important;  /* Fast for hover */
}

/* After (v7.3): Single-phase, fast fade */
#ai-nav-toggle.ai-nav-positioned {
    opacity: 0.35 !important;
    transition: ... opacity 0.5s ease ... !important;  /* Quick 0.5s appearance */
}
/* ai-nav-ready class removed entirely */
```

### Changes to Element Initialization

```javascript
// Before (v7.1): Elements created visible
document.body.appendChild(createToggle());  // display: '' by default

// After (v7.3): Left-chat elements start hidden
var initToggle = createToggle();
if (isLeftChat) initToggle.style.display = 'none';  // Hidden until confirmed
document.body.appendChild(initToggle);

// Same in ensureElementsExist() re-injection:
if (isLeftChat && !_boundaryDetected) toggle.style.display = 'none';
```

### What's Working Now

- **Home pages** (Bolt.new `/`, Lovable dashboard, Emergent `/home`): Button never appears — `getChatBoundaryX()` returns null because centered input cards fail the `rect.left < 80` check
- **Chat pages**: Button appears after ~1 second (2 polls × 500ms), fades to 0.35 opacity over 0.5s, stays visible permanently regardless of boundary micro-fluctuations
- **Chat → Home navigation** (SPA): Boundary becomes null → button hides → full state reset → ready for next chat
- **Home → Chat navigation** (SPA): Boundary detected → 2 stable polls → button appears

### Known Limitations / Things to Watch

1. **The `rect.left < 80` heuristic** in `_walkUpToChatContainer` is what prevents false positives on home pages. If any platform redesigns its home page to have a left-aligned input panel (not centered), this could trigger a false positive. The 80px threshold accounts for icon sidebars (common on app builders) but assumes home page inputs are centered.

2. **The 3px jitter tolerance** means the boundary must stabilize within 3px across two consecutive 500ms polls before the button appears. If a platform has a chat panel that animates for more than 1 second on page load, the button appearance will be delayed until the animation completes.

3. **Home pages with left-aligned chat-like panels** could theoretically trick the detection. The current defense is the `_walkUpToChatContainer` height/width/position requirements. A panel that starts at the left edge, is 200-65% of viewport width, and is 40%+ of viewport height would be treated as a chat panel regardless of whether it actually is one.

4. **`getChatBoundaryX()` Strategy 3 (iframe detection)** looks for preview iframes in the right portion of the viewport. If a home page has a large promotional iframe or embedded demo, it could return a false boundary. This hasn't been observed in practice.

---

## [7.1] - 2026-02-15

### Added — 5 New Platforms + Ghost Notch Button for Left-Chat Sites

Expanded from 7 platforms to 12, adding V0, Base44, Emergent, Perplexity, and Firebase Studio. Also introduced a new "ghost notch" toggle button design for left-chat platforms where the chat panel sits on the left and a workspace/preview occupies the right.

#### V0 (`v0.app`)
- **Theme:** White (`#ffffff`) with dark text — matches Vercel's monochrome design language
- **Icon:** ▽ (U+25BD, white down-pointing triangle — evokes Vercel's triangle/delta logo)
- **Selectors:** Multi-strategy chain:
  1. `[data-role="user"]` — data attribute selector (most reliable if present)
  2. `[data-message-role="user"]` — alternate data attribute pattern
  3. Structural fallback: `.justify-end`, `.self-end`, `.ml-auto` elements filtered by text content, excluding nav/header elements, and checking for leaf nodes (no nested right-aligned children)
- **Layout:** Left-chat (chat on left, generated app preview on right) → uses ghost notch button
- **SPA hooks:** Yes — Next.js-based routing requires pushState/replaceState interception

#### Base44 (`app.base44.com`)
- **Theme:** Indigo (`#6366f1`) — matches Base44's purple-indigo UI accents
- **Icon:** ⬢ (U+2B22, black hexagon — evokes a modular building block, fitting Base44's "build anything" premise)
- **Selectors:** Multi-strategy chain:
  1. `[id^="message-"]` elements filtered by presence of `.justify-end` child (user messages are right-aligned within their message container, each message has `id="message-{uuid}"`)
  2. Fallback: `.bg-slate-200.rounded-xl` elements (user message bubble styling)
- **Layout:** Left-chat → uses ghost notch button
- **SPA hooks:** Yes — React SPA with dynamic routing

#### Emergent (`app.emergent.sh`)
- **Theme:** Emerald green (`#10b981`) — matches Emergent's green accent color
- **Icon:** e (lowercase letter — Emergent brand initial)
- **Selectors:** Highly reliable data-testid approach:
  1. `[data-testid^="user-message"]` — Emergent uses descriptive data-testid attributes, making this the most reliable selector of any platform
  2. Fallback: `[id^="user-"]` — alternate ID-based pattern
- **Layout:** Left-chat → uses ghost notch button
- **SPA hooks:** Yes

#### Perplexity (`perplexity.ai`)
- **Theme:** Teal/cyan (`#20b8cd`) — matches Perplexity's signature teal brand color
- **Icon:** ✳ (U+2733, eight-spoked asterisk — same as Claude, differentiated by teal color. Originally was ⦾ U+29BE but changed to ✳ for reliable rendering on Linux/Firefox)
- **Selectors:** Tailwind group variant approach:
  1. `.group\/query` — Perplexity uses Tailwind's group variant `.group/query` on each user query block. The `\/` is the CSS escape for the `/` character. This is a very stable selector since it's a semantic class name rather than a styling utility.
  2. Fallback: `.group\/title .select-text` — alternate query text extraction pattern
- **Layout:** Standard center-chat → uses right-edge hover-expand button
- **SPA hooks:** Yes — Next.js SPA with aggressive client-side routing
- **@match note:** Both `www.perplexity.ai` and `perplexity.ai` are matched since Perplexity serves from both hostnames

#### Firebase Studio (`studio.firebase.google.com`)
- **Theme:** Dark Tangerine (`#FFA611`) — matches Firebase's primary brand color
- **Icon:** ☄ (U+2604, comet — evokes Firebase's fiery branding)
- **Selectors:** CSS module class pattern:
  1. `[class*="_isUser_"]` — Firebase Studio uses CSS Modules which generate class names like `_isUser_abc123`. The hash suffix changes per build, but the `_isUser_` semantic prefix remains stable across deployments. This `*=` attribute selector matches any class containing that substring.
  2. Fallback: `[class*="_chatMessage_"]` elements filtered by checking if className string includes `_isUser_` — broader net catching all chat messages first, then filtering to user messages only
- **Layout:** Standard center-chat (Gemini-based interface) → uses right-edge hover-expand button
- **SPA hooks:** Yes — Angular-based (inherits Gemini's SPA behavior)
- **Key technical note:** Firebase Studio is essentially Google's Gemini integrated into the Firebase console with a code workspace. It shares Gemini's Angular foundation and Trusted Types CSP enforcement, so the same programmatic DOM creation approach (no innerHTML) from v5.0 applies here.

### Added — Ghost Notch V1 Toggle Button (Left-Chat Platforms)

Introduced a new toggle button design for platforms where the chat panel occupies the left side of the screen (Bolt, Lovable, Replit, V0, Base44, Emergent). The standard right-edge button doesn't work well on these platforms because the right side is occupied by the app preview/workspace — clicking a button at the screen's right edge feels disconnected from the chat content.

#### Design: Ghost Notch V1
- **At rest:** An 8px-wide vertical bar at 35% opacity, positioned flush against the right edge of the chat panel. Nearly invisible — a subtle "notch" in the boundary between chat and workspace.
- **On hover:** Expands to 32px wide, revealing the platform icon which scales in from 60% to 100%. Height shrinks from 52px to 40px for a more compact feel. Opacity rises to 100%. Uses `cubic-bezier(0.4, 0, 0.2, 1)` easing for a natural material-design feel.
- **When open:** Button stays at 32px/full opacity. Panel slides from the left edge, covering the chat area. Button repositions to the right edge of the open panel (320px from left).
- **Auto-close on navigate:** When user clicks a question in the nav panel, the panel closes first (350ms animation), then scrolls to and highlights the message. This is necessary because the panel overlays the chat — the user needs to see the destination.

#### Boundary Detection (`getChatBoundaryX()`)
The ghost notch button needs to know where the chat panel ends and the workspace begins. This boundary varies across platforms and can change when the user resizes panes.

**Detection strategy (3 strategies, no fallback — returns `null` if none match):**

1. **Strategy 1 — Chat input walkup:** Find the chat input element via a broad selector (`textarea[placeholder*="message" i]`, `textarea[placeholder*="Send" i]`, `textarea[placeholder*="Type" i]`, `[contenteditable="true"][role="textbox"]`, `textarea[class*="chat"]`, `textarea[class*="prompt"]`). Walk up the DOM tree from the input, measuring each ancestor's bounding rect. The chat panel is identified as the first ancestor that: starts near the left edge (`rect.left < 80` to allow for icon sidebars), is between 200px and 65% of viewport width, and is at least 40% of viewport height. Return `rect.right`.

2. **Strategy 2 — Platform-specific message walkup:** Use platform-specific selectors (e.g., `[data-testid^="user-message"]` for Emergent, `[id^="message-"]` for Base44) to find a known message element, then walk up to the chat container using the same `_walkUpToChatContainer()` function.

3. **Strategy 3 — Preview iframe detection:** Find `<iframe>` elements positioned in the right portion of the viewport (left edge between 25-75% of viewport, tall, reasonably wide). The iframe's `rect.left` is the boundary.

4. **No fallback:** If all three strategies fail, return `null`. This is critical — it tells `updateLeftChatPositions()` to hide the button entirely. This prevents the button from appearing on home/dashboard pages. See v7.3 changelog for the full story of why the original 35% fallback was removed.

**Positioning updates:**
- `updateLeftChatPositions()` polls every 500ms via `setInterval`
- Button starts with `display: none` and only becomes visible after two consecutive polls return a stable boundary (within 3px)
- Once visible, position shifts are handled smoothly without hiding
- Only a `null` boundary (leaving the chat page) will hide the button again
- Window resize listener also triggers repositioning
- SPA navigation hooks trigger repositioning after route changes

#### Panel Behavior (Left-Chat Mode)
- Panel slides from the **left** edge (`left: -320px` → `left: 0`) instead of the right
- Uses `border-right` instead of `border-left` for the panel edge
- Toggle button animates its `left` position smoothly when panel opens/closes (via CSS `transition: left 0.3s ease`)

### Changed — SPA Hooks Expanded
The `history.pushState`/`replaceState` interception and periodic health check now applies to all SPA platforms: Gemini, Bolt, Lovable, Replit, V0, Base44, Emergent, Firebase Studio, and Perplexity. Left-chat platforms also trigger `updateLeftChatPositions()` on navigation events.

### Architecture Notes

- **`isLeftChat` flag:** A single boolean computed at initialization that drives all left-chat vs standard behavioral differences. Controlled by the `LEFT_CHAT_SITES` array: `[SITE.BOLT, SITE.LOVABLE, SITE.REPLIT, SITE.V0, SITE.BASE44, SITE.EMERGENT]`.
- **CSS is conditionally assembled:** `toggleStyles` and `panelStyles` are computed separately based on `isLeftChat`, then concatenated with the shared styles (header, stats, list items, scrollbar) into the final `styles` string. This avoids CSS specificity conflicts between the two button designs.
- **No breaking changes:** All existing platforms (Claude, ChatGPT, Grok, Gemini, Claude Code, Codex, Bolt, Lovable, Replit) retain their exact previous behavior. The ghost notch is additive for left-chat sites; standard sites are untouched.
- **`_lastBoundaryX` jitter guard:** Button position only updates when the boundary moves more than 3px, preventing visual jitter from sub-pixel layout recalculations.
- **Three-phase `updateLeftChatPositions()`:** See v7.3 changelog for the full architecture. Phase 1 (no boundary → hide), Phase 2 (confirmed → reposition smoothly), Phase 3 (detecting → wait for stability). Once confirmed, the button is NEVER hidden for position shifts — only for null boundaries.

---

## [7.0] - 2026-02-14

### Added — AI App-Builder Platform Support

Added support for three AI app-builder platforms, expanding the navigator from 4 platforms to 7 (plus their sub-platform variants). These are the first non-chatbot platforms supported — all three are code-generation IDEs where users build apps through iterative conversation, and all three suffer from the same long-conversation navigation problem.

#### Bolt.new (`bolt.new`)
- **Theme:** Sky Blue (`#38BDF8`) — matches Bolt's sky-400 brand color
- **Icon:** ⚡ (U+26A1, lightning bolt with text presentation selector to prevent emoji rendering)
- **Selectors:** Multi-strategy fallback chain based on bolt.diy open-source fork analysis:
  1. `backdrop-blur` + `rounded` elements that are not `w-full` (user messages have accent-tinted blur background)
  2. `ml-auto` rounded bubbles (right-aligned user messages)
  3. Structural filtering on `.grid.w-full > div` children — assistant messages have `overflow-hidden w-full`, user messages do not
  4. Computed `backgroundColor` check as last resort (user messages have non-transparent accent tint)
- **SPA hooks:** Yes — Remix-based routing requires `pushState`/`replaceState` interception + periodic health check
- **Site detection:** Uses exact hostname match (`hostname === 'bolt.new'`) instead of `.includes()` to avoid matching deployed project subdomains (`yourapp.bolt.new`)
- **Key technical note:** Bolt uses UnoCSS (not Tailwind), which has similar syntax but may generate different production class names. The computed-style fallback provides resilience against UnoCSS class name changes.

#### Lovable (`lovable.dev`)
- **Theme:** Violet (`#9b87f5`) — inspired by Lovable's heart gradient logo (warm-to-cool purple spectrum)
- **Icon:** ♥ (U+2665, black heart suit — directly evokes the "Lovable" brand heart logo)
- **Selectors:** Multi-strategy fallback chain based on Adorable open-source clone + Lovable.dev Add-ons extension analysis:
  1. `div[role="log"] .justify-end` — ARIA log container + right-aligned user message wrappers
  2. `bg-neutral-200.rounded-xl` / `bg-neutral-700.rounded-xl` bubbles inside `.justify-end` ancestors
  3. `div.ChatMessageContainer .justify-end` — class name observed in extension DOM utils
  4. `div.self-end[class*="bg-neutral"]` — alternate alignment pattern
  5. Broad scan of `main` element filtering by alignment heuristics
- **Page guard:** Only scans when URL contains `/projects/` (homepage, pricing, docs pages have no chat interface)
- **SPA hooks:** Yes — React Router SPA requires `pushState`/`replaceState` interception + periodic health check
- **Layout note:** Split-panel interface (chat left, preview right). Our fixed-position right sidebar overlays the preview panel when open, which is acceptable since users explicitly toggle navigation.

#### Replit (`replit.com`)
- **Theme:** Red-orange (`#F26522`) — Replit's official brand orange. Visually distinct from Claude's amber (`#d97706`) — Replit's is more red-leaning (hue 19°) vs Claude's warm amber (hue 40°).
- **Icon:** ⠕ (U+2815, Braille Pattern Dots-135 — the Unicode character the Replit community adopted to simulate Replit's three-dot prompt logo)
- **Selectors:** Defensive multi-strategy chain designed for Emotion CSS-in-JS (hash classes change per deployment):
  1. `data-testid`, `data-message-role`, `data-role` attribute selectors (if Replit uses them)
  2. ARIA `role="log"` container + computed style analysis (checking `marginLeft: auto`, `alignSelf: flex-end`, non-transparent `backgroundColor`)
  3. Chat panel discovery via `textarea[placeholder*="message"]`, then structural scan of sibling elements with right-alignment and leaf-node heuristics
- **SPA hooks:** Yes — Next.js SPA with Jotai state management and Crosis WebSocket streaming. Chat panel can be opened/closed/repositioned within the IDE's pane system.
- **Key technical note:** This is the hardest platform to support due to Emotion's unstable hash classes. Selectors are necessarily speculative and will require live DOM validation. The fallback chain prioritizes stable attributes (`data-*`, ARIA roles, computed styles) over class names.

### Architecture Notes

- **SPA hooks consolidated:** The `history.pushState`/`replaceState` interception and periodic health check (previously Gemini-only) now applies to all four SPA platforms: Gemini, Bolt, Lovable, and Replit. This is a single shared code block rather than duplicated per-platform.
- **No breaking changes:** All existing platform support (Claude, ChatGPT, Grok, Gemini, Claude Code, Codex) remains unchanged. New platforms are additive — new entries in lookup tables + new `else if` branches in `getUserMessages()`.
- **Research methodology:** Each platform was researched by a dedicated agent in parallel — one expert per platform — analyzing open-source forks (bolt.diy), production extensions (Lovable.dev Add-ons), engineering blog posts (Replit RUI/Emotion), and community resources.

---

## [6.4] - 2026-02-14

### Problem
Opening the Navigate sidebar on **Codex web** (`chatgpt.com/codex`) showed the sidebar correctly (since the hostname is still `chatgpt.com`) but detected **0 questions** — no user messages appeared in the navigation list. The sidebar worked perfectly on regular ChatGPT Chat (`chatgpt.com`).

### Technical Root Cause
Codex web uses a completely different DOM structure from ChatGPT Chat. The existing ChatGPT selector relied on `data-message-author-role` attributes on message elements — **which do not exist in Codex web's DOM**.

Codex web uses a task/thread-based interface where:
- Each conversation is a **thread** containing multiple **turns**
- Each turn contains **items** (user message, agent message, tool execution, diffs, etc.)
- The DOM structure reflects this item-based model rather than ChatGPT's chat message model
- There are no `data-message-author-role` attributes anywhere in the Codex web DOM

Since the extension tried the ChatGPT Chat selector, found nothing, and had no further fallback, it reported 0 questions.

### Method Chosen and Why
Added a **fallback selector** in `getUserMessages()` that activates only when the existing ChatGPT Chat selector finds nothing — the same pattern used for Claude Code support in v6.2:

```javascript
if (messages.length === 0) {
    messages = document.querySelectorAll('div.self-end.bg-token-bg-tertiary');
}
```

This approach:
1. **Selects user message bubbles** (`self-end.bg-token-bg-tertiary`) — Codex web user messages are right-aligned (`self-end` in Tailwind) with a tertiary token background (`bg-token-bg-tertiary`), while agent messages are left-aligned and use a different background
2. **Good scroll target** — the bubble element works well with both `scrollIntoView()` and the background color highlight animation since it's the visually prominent container
3. **Non-breaking** — only activates as a fallback after the ChatGPT Chat selector fails, so regular ChatGPT continues to work unchanged
4. **No `@match` changes needed** — `chatgpt.com/*` already covers `chatgpt.com/codex`

### Result
Codex web conversations now show all user messages in the navigation panel, with correct summaries and click-to-scroll functionality. Regular ChatGPT Chat remains unaffected because its selector matches before the fallback is reached.

---

## [6.3] - 2026-02-12

### Problem
On **Firefox + Linux only**, the Gemini site displayed **"You said"** prepended to every question summary in the navigation panel (e.g. "You said what is vertex ai?" instead of "what is vertex ai?"). This did not reproduce on macOS Firefox with the identical script and identical Gemini conversations.

### Technical Root Cause
Gemini includes a visually-hidden accessibility element (e.g. `<span class="sr-only">You said</span>`) inside each user message container for screen readers. When extracting text via `textContent`, this hidden text is included in the string — `textContent` returns **all** text within an element, including text from elements hidden via CSS.

On Mac, Gemini may serve slightly different HTML based on user-agent detection, or the selector may land on a child element that excludes the accessibility span. On Firefox/Linux, the selected element captures the full container including the hidden prefix.

### First Attempt — Failed
Added a `text.replace(/^You said\s*/i, '')` regex strip in `scanConversation()` right after extracting `textContent`:

```javascript
let text = msg.textContent || msg.innerText || '';
text = text.replace(/^You said\s*/i, '');
```

**Why it failed:** The `^` anchor in the regex matches only the very start of the string. But `textContent` on a DOM element with nested children returns the raw text of the entire subtree, **including whitespace and newlines from HTML indentation**. The actual string looked something like `"\n    You said i already updated..."` — the leading whitespace meant "You said" wasn't at position 0, so `^You said` never matched. The regex was correct in logic but wrong in assumption about the input format.

**Tested:** Restarted Firefox, refreshed Gemini — "You said" still appeared on every question. Confirmed the fix did not work.

### Second Attempt — Success
Added `.trim()` to the text extraction **before** applying the regex:

```javascript
let text = (msg.textContent || msg.innerText || '').trim();
text = text.replace(/^You said\s*/i, '');
```

**Why this works:** `.trim()` strips all leading and trailing whitespace (including `\n`, `\t`, spaces) from the raw `textContent` output. After trimming, the string starts directly with "You said", and the `^`-anchored regex now matches correctly. The trim is harmless for all other platforms — user message text never has meaningful leading/trailing whitespace.

### Result
After the second fix, question summaries on Gemini display clean text without the "You said" accessibility prefix. Confirmed working on Firefox/Linux after a full browser restart. The fix is a no-op on other platforms where the prefix doesn't exist.

---

## [6.2] - 2026-02-12

### Problem
Opening the Navigate sidebar on **Claude Code** (`claude.ai/code`) showed the sidebar correctly (since the hostname is still `claude.ai`) but detected **0 questions** — no user messages appeared in the navigation list.

### Technical Root Cause
Claude Code uses a completely different DOM structure from Claude Chat. The existing selectors for Claude relied on `data-testid` attributes (`user-human-turn`, `user-message`) and the `.font-user-message` class — **none of which exist in Claude Code's DOM**.

In Claude Code, the conversation uses a Tailwind CSS-based layout where:
- Each turn is wrapped in a `div.pb-4` container
- **User messages** are right-aligned via `div.flex.flex-col.items-end.ml-auto`
- The message bubble uses `div.bg-bg-200.rounded-lg`
- Text content sits inside nested `<p>` tags
- There are no `data-testid` attributes anywhere in the DOM

### Method Chosen and Why
Added a **fallback selector chain** in `getUserMessages()` that activates only when the existing Claude Chat selectors find nothing:

```javascript
const bubbles = document.querySelectorAll('div.bg-bg-200.rounded-lg');
messages = Array.from(bubbles).filter(function(bubble) {
    return bubble.closest('.items-end');
});
```

This approach:
1. **Selects message bubbles** (`bg-bg-200.rounded-lg`) — the visible rounded containers that hold message text
2. **Filters for user messages only** by checking if the bubble is inside a right-aligned container (`.items-end`) — assistant messages are left-aligned and won't match
3. **Works well with existing scroll/highlight logic** — the bubble element is ideal for both `scrollIntoView()` and the background color highlight animation since it's the visually prominent container
4. **Non-breaking** — only activates as a last fallback after all Claude Chat selectors fail, so Claude Chat continues to work unchanged

---

## [6.1] - 2026-02-09

### Problem
On Linux (NVIDIA DGX Spark, Ubuntu-based), clicking the Navigate button in Firefox caused a second identical button to appear. Both buttons were fully functional — hovering expanded either one, clicking either one toggled the panel — but having two buttons caused state corruption. Clicking the "stationary" duplicate would close the panel normally, but clicking the "correct" button that moved with the panel would sometimes cause all questions to disappear or their labels to shorten from "Question #1" to "Q1". This happened across all four AI platforms (Claude, ChatGPT, Grok, Gemini) but only on Linux Firefox — the exact same script worked perfectly on macOS Firefox.

### Technical Root Cause
The v6.0 code had a **race condition** between three systems that fire during page load:

1. **Initialization code** at the bottom of the script runs `document.body.appendChild(createToggle())`, which adds the toggle button to the DOM.
2. **DOM Guardian** — a `MutationObserver` watching `document.body` with `{ childList: true, subtree: true }` — immediately detects this DOM mutation and fires its callback.
3. **`ensureElementsExist()`** — called by the DOM Guardian's callback — checks `if (!document.getElementById('ai-nav-toggle'))`. If this check runs *during* the `appendChild` call (before the browser has finished attaching the element), it evaluates to `true` and creates a second toggle.

The key difference between operating systems: **macOS Firefox batches MutationObserver callbacks asynchronously**, so by the time the observer fires, both `createToggle()` and `createPanel()` have already been appended and their IDs are queryable. **Linux Firefox fires the observer synchronously during the DOM mutation itself**, so `getElementById` can't find the element that's in the middle of being attached.

A secondary cause: Tampermonkey on Linux Firefox occasionally fires the entire userscript twice during the document lifecycle (related to how Firefox on Linux handles `document-start` vs `document-end` timing), which would create two complete, independent sets of elements with no awareness of each other.

The state corruption (disappearing questions, "Question #1" labels shortening to "Q1") happened because two independent toggle buttons maintained their own click handlers but shared the same `isOpen` state variable and the same panel. Clicking one button would flip `isOpen` and trigger `scanConversation()`, but the other button's state was now out of sync, leading to the panel being "open" according to one button and "closed" according to the other.

### Method Chosen and Why
We needed to prevent duplication at every possible entry point, since the duplication could come from multiple sources (script double-firing, MutationObserver racing, or both). A single fix wouldn't be sufficient because the script fires twice through *different* code paths. We chose four complementary guards:

1. **Execution guard (`window._aiNavAlreadyLoaded`)** — A flag on the global `window` object, checked at the very top of the IIFE before any code runs. If `true`, the entire script exits immediately. We chose `window` (not a local variable) because each Tampermonkey execution gets its own closure, but they share the same `window`. This catches the "Tampermonkey fires twice" scenario.

2. **Duplicate element cleanup in `ensureElementsExist()`** — Before checking if elements are missing, we first check if *multiple* elements with the same ID exist and remove the extras. This is a safety net — even if a duplicate somehow gets created through a path we didn't anticipate, it gets cleaned up the next time any code path calls `ensureElementsExist()`.

3. **Debounced DOM Guardian (200ms)** — Instead of the MutationObserver callback immediately calling `ensureElementsExist()`, it now sets a 200ms `setTimeout` and clears any previous timeout. This means rapid-fire mutations (like our own initialization appending multiple elements) get batched into a single check after everything settles. 200ms was chosen because it's long enough for initialization to complete but short enough that a genuinely removed element gets re-injected quickly. This directly addresses the race condition — the observer still fires during our `appendChild`, but it just sets a timer instead of immediately checking/injecting.

4. **Guarded initialization** — The `document.body.appendChild(createToggle())` calls at the bottom are now wrapped in `if (!document.getElementById('ai-nav-toggle'))`. This prevents the initialization code itself from creating duplicates if it somehow runs after the DOM Guardian has already created elements. Belt and suspenders.

### How It Fixed Things
After applying all four guards, the duplicate button is completely eliminated on Linux Firefox. The execution guard catches the most common case (double script firing). The debounced observer prevents the race condition. The guarded initialization and duplicate cleanup serve as safety nets. Together, they ensure exactly one toggle and one panel exist regardless of how many times or in what order the code paths execute.

### What Didn't Work (Red Herrings)
During debugging, we also observed the ChatGPT button being invisible and Claude showing 0 questions. We spent time investigating these as potential script bugs:
- **Attempted fix: Broader CSS selectors for Claude** — Added fallback selectors like `[data-testid*="human"]` and filtered `[data-testid*="user"]` queries. Did not help because the original selectors were correct.
- **Attempted fix: Changed ChatGPT icon from ⏣ to ⬡** — Theorized that the benzene ring character (U+23E3) wasn't rendering on Linux's default fonts. Changed to white hexagon (U+2B21). Did not help because the icon was rendering fine.
- **Attempted fix: Added scan retry logic** — Created `scanWithRetry()` that would retry up to 5 times at 1.5-second intervals if 0 messages were found on a conversation page. Did not help.

All three issues turned out to be caused by **system resource exhaustion** on the DGX Spark — too many Firefox tabs open, system under memory pressure. Symptoms included keyboard input freezing and pages not rendering correctly. A system reboot resolved all rendering issues without any code changes. We reverted all unnecessary patches to keep the codebase clean.

**Lesson learned:** On resource-constrained systems with many browser tabs open, rule out system-level issues (`free -h`, `htop`) before debugging the script.

---

## [6.0] - 2026-02-07

### Changed
- **New hover-expand button design** — Button now shows only the platform icon by default, and smoothly expands to reveal "Navigate" text on hover. Cleaner look with a smaller screen footprint.
- **Platform-specific icons** — Each platform now has a unique symbol on the toggle button instead of a generic 📍 pin emoji:
  - Claude: ✳ (eight-spoked asterisk — evokes Anthropic's starburst logo)
  - ChatGPT: ⏣ (benzene ring — evokes OpenAI's hexagonal logo)
  - Grok: X (xAI / X branding)
  - Gemini: ✦ (four-pointed star — evokes Gemini's sparkle)
- Icons use common Unicode symbols to avoid any trademark, copyright, or proprietary issues with company logos

### Design Notes
The hover-expand design was chosen to balance minimalism with discoverability. The icon-only resting state keeps the button unobtrusive, while the hover expansion ensures users can always confirm what the button does. This design also scales well for potential future feature buttons (Search, Settings, etc.) that could stack alongside Navigate.

---

## [5.0] - 2026-02-07

### Problem
On Gemini in Chrome, the Navigate button appeared on screen but clicking it did nothing — the sidebar panel never slid out. The button worked fine on Firefox. It sometimes worked immediately after first installing the script, but broke after a page refresh.

### Technical Root Cause
Gemini enforces a **Trusted Types Content Security Policy (CSP)** on Chrome. This is a browser security feature that blocks all direct `innerHTML` assignments to prevent Cross-Site Scripting (XSS) attacks.

Our script (v4.0) was using `innerHTML` to build the panel contents — the header, refresh button, question list, and empty state message. When the script ran on Gemini in Chrome, every single `innerHTML` assignment was silently blocked by the CSP. The result: the panel `<div>` was created and appended to the DOM, but it was completely empty inside. The toggle button would technically slide open an empty, zero-height, invisible panel — making it look like the button was completely broken.

DevTools Console showed: `TypeError: Failed to set the 'innerHTML' property on 'Element': This document requires 'TrustedHTML' assignment.`

This only affected Chrome because Firefox does not enforce Trusted Types CSP the same way.

A secondary problem was that Gemini is built on Angular and aggressively re-renders its DOM. Even when elements were successfully injected, Angular's change detection cycle could silently remove them. The button and panel would simply vanish without any error message, making the issue intermittent and hard to diagnose.

### Method Chosen and Why
**For the Trusted Types issue:** We replaced every instance of `innerHTML` with **programmatic DOM creation** using `document.createElement()`, `.textContent`, and `.appendChild()`. This approach is inherently Trusted Types compliant because you never assign raw HTML strings — you're building the DOM tree element by element. We created a reusable helper function `createElement(tag, attrs, children)` to keep the code readable despite the more verbose syntax.

**For Gemini's DOM re-rendering:** We added three defensive systems:
- **DOM Guardian** (MutationObserver) — continuously watches `document.body` and re-injects elements if Gemini removes them. This catches Angular's silent element removal.
- **SPA navigation hooks** — intercepts `history.pushState` and `history.replaceState` so elements survive when switching conversations (which Gemini handles as SPA route changes, not full page loads).
- **Periodic health check** — a `setInterval` running every 3 seconds on Gemini only, verifying elements are still in the DOM as a last line of defense.

We also merged two separate `addEventListener('click', ...)` handlers on the toggle button into a single unified handler (`handleToggleClick`), eliminating a potential race condition where both handlers could fire independently.

### How It Fixed Things
After replacing all `innerHTML` with programmatic DOM creation, the panel builds correctly on Gemini Chrome because no Trusted Types violation occurs. The three defensive systems ensure elements survive Gemini's aggressive re-rendering. The fix is backward-compatible — programmatic DOM creation works identically on all browsers, so no platform-specific code branching was needed.

---

## [4.0] - 2026-02-05

### Added
- Gemini (gemini.google.com) support with blue theme
- Platform-specific color themes for all four AI assistants

### Supported Platforms
- Claude (Orange)
- ChatGPT (White/Gray)
- Grok (Red)
- Gemini (Blue)

---

## [3.0] - 2026-02-05

### Added
- Grok (grok.com) support with red theme
- Updated color scheme: ChatGPT changed from green to white/grayscale

---

## [2.0] - 2026-02-05

### Added
- ChatGPT (chatgpt.com, chat.openai.com) support
- Site detection to apply different selectors per platform
- Platform-specific accent colors (Orange for Claude, Green for ChatGPT)

---

## [1.0] - 2026-02-05

### Added
- Initial release
- Claude.ai support
- Navigation sidebar with question bookmarks
- Smart summary generation (extracts questions or first sentences)
- Click-to-scroll with highlight animation
- Auto-refresh every 10 seconds while panel is open
- Dark theme UI
