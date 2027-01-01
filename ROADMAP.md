# Roadmap

Future directions and ideas for AI Conversation Navigator.

This document tracks features and platform expansions we're considering but haven't started yet. It's meant to capture research, reasoning, and priorities so we (or contributors) can pick things up when the time is right.

---

## Supported Today

### AI Chatbots
- Claude (`claude.ai`)
- ChatGPT (`chatgpt.com`)
- Grok (`grok.com`)
- Gemini (`gemini.google.com`)
- Perplexity (`perplexity.ai`) — added in v7.1

### Coding Agents (Web)
- Claude Code (`claude.ai/code`)
- Codex (`chatgpt.com/codex`)

### AI App-Builder Platforms (added in v7.0, expanded in v7.1)
- Bolt.new (`bolt.new`) — Sky Blue theme, ⚡ icon, ghost notch
- Lovable (`lovable.dev`) — Violet theme, ♥ icon, ghost notch
- Replit (`replit.com`) — Orange theme, ⠕ icon, ghost notch
- V0 (`v0.app`) — White theme, ▽ icon, ghost notch — added in v7.1
- Base44 (`app.base44.com`) — Indigo theme, ⬢ icon, ghost notch — added in v7.1
- Emergent (`app.emergent.sh`) — Emerald theme, e icon, ghost notch — added in v7.1
- Firebase Studio (`studio.firebase.google.com`) — Dark Tangerine theme, ✦ icon, standard button — added in v7.1

---

## Current Status: v12.25 MERGED (PR #122, `e94b0cf`, 2026-12-31; Gemini's rebuilt page beside the old one, DEC-077); v12.24 MERGED (PR #120, `59ce1a1`, 2026-12-31; Claude: answer bookmarks land in long chats, rows counted as the page draws them, DEC-076); v12.23 MERGED (PR #119, `e74a799`, 2026-12-29; Claude: jumps on the paged history, the meter knows Opus 5.6 and Sonnet 5.6, DEC-074 and DEC-075); v12.22 MERGED (PR #113, 2026-12-02; Claude: Fable 5.2's 1M window in the meter, found by the owner's Safari smoke check of v12.21); v12.21 MERGED (PR #111, `597385d`, 2026-12-01; Grok's questions on its new chat markup, the live test pipeline's second fix end to end); v12.20 MERGED (PR #108, `f03cb12`, 2026-11-29; Perplexity `/session/` bookmarks, its first); the live test pipeline: item E part 1 done (29 new live checks), the loops switched on and the owner starting the daily session (2026-12-12/13; CHANGELOG's December entry, DEC-067 to DEC-073), next the lab's code-fix loop change (its live fix check starting by itself), with item E part 2 waiting for the long chats — the CI rebuild MERGED (PR #95, `d3f3d16`, 2026-11-12; `ci-ok` the one required check, DEC-064); v12.19 MERGED (PR #94, `b0fee35`; Gemini's full question list on open); v12.18 MERGED (PR #93, `ab7ea21`); v12.17 MERGED (PR #92); v12.16 MERGED (PR #90); now: the live test system (DEC-065, item 5) — Experiment 1 complete 2026-11-19 (40/40 page loads accepted, no stop rule), waiting for the owner's plan for the rest of the pipeline; then Grok — owner acceptance: one consolidated pass at about v12.20 (DEC-062); live confirmation status: DEC-031

**v12.19 (PR #94, merged 2026-11-08 as `b0fee35` before acceptance, a waiver by design, DEC-062; DEC-058's addendum
PR, from the owner's spec of 2026-11-05, `docs/specs/v12.19-spec.md`; DEC-063).** Gemini's full question list on open
(item 13, Gemini).
- **The index adapter (the main path).** On `/app/<id>` the navigator reads the whole chat through Gemini's own
  history read, `hNvQHb`. It is POSTed through `fetch` on every manager: Phase 0 found `fetch` the first transport
  to return a payload on Chrome + Tampermonkey (the agent), Firefox + Tampermonkey and Safari + Userscripts (the
  owner), 2026-11-05. No `@connect gemini.google.com`.
  - Navigate, Search, Export, Summary and the size estimate cover every turn with nothing scrolled.
  - A self-check against the page's own turns runs on every scan; a mismatch degrades visibly to v12.18's list.
  - A refresh reads the newest page and merges it by id.
- **Jumps** to a question not loaded yet page the history in with "Loading earlier messages…", then land checked
  (`gmLandFarEl` when far, `gmLandInEl` when near, review round 1); a question mounted already lands as v12.18 does
  (the agent's amendments M1, M2, approved by the owner on 2026-11-07). Since GitHub Codex's babysit cycle the pager's
  wait counts visible time only, an answer whose turn has no question (an image-only prompt) pages in by its own turn
  (`c98b2d5`), and a jump takes the chat's first turn, not its first question's, for the start (`597ebfe`).
- **"Load full history"** is the fallback where the index cannot run or has degraded (Gem and `/u/N/` paths, a failed
  read): it pages to the start and puts the view back.
- **Proof so far** [Playwright page realm, headless, the userscript inlined, no real manager, this Mac, unless marked]:
  - **The milestone on `3841805`** (2026-11-07, 13:33–14:10 EST, three parallel lanes, so the times are under load):
    `npm test` 560/560 (chromium, 345 s); the other 17 `test:probes` probes green on chromium;
    `probes/check-gemini-index.js` 79/79 (69 `[new]`, 10 `[guard]`) on chromium (741.7 s), Firefox (754.2 s) and
    WebKit (749.3 s); `--proof` against v12.18 (`ab7ea21`'s userscript): "proof: 79 as wanted, 0 not", 69 `[new]`
    ran, 831 s. Every probe but check-gemini-index ran on chromium only.
  - **After the milestone, targeted gates only** (chromium): `c98b2d5` added F12 and I12m, both FAIL on `3841805`
    and PASS on `c98b2d5` (`--proof --only F12,I12m,E` against v12.18: "3 as wanted, 0 not");
    `--only F,I12,I4b,I14,I21` 31/31 (432.4 s); `check-ix-jumps` K1–K8 9/9 (E included); `check-ix-bookmarks`
    59/59. On `597ebfe`: I12, I12b–I12m, I4b and E, 15/15 (228.8 s). By code reading the probe now has 81 checks
    (71 `[new]`, 10 `[guard]`; 82 with `--slow`); no full run has counted them.
  - Earlier: 79/79 on `b6f1aa2` (741.1 s, 2026-11-07); 64/64 on the version commit `b13e36e`, with 64 then. Each
    `[new]` gate was shown failing on v12.18 when it was added.
  - The fallback probes, by mode and build: `check-gemini-history` passed in `refuse`, `abort` and `none` on the
    version commit `b13e36e`, and again in all three on `b6f1aa2` (review round 1); `check-feature-gaps` ran in
    `refuse` only (44/44 on `b13e36e`; on `b6f1aa2`, `--only G1`: G1, G10, G0, GP and E, 5/5). The milestone on
    `3841805` ran both in `refuse` only. Claude's L1-shape and L2-shape pass with `check-transport-ladder.js`
    unmodified.
  - CI [GitHub Actions; the mock suite, never real-browser evidence]: 9/9 on `3841805` (run 42400157639) and on
    `597ebfe` (run 42407864961); the ubuntu jobs took 46m00s–47m21s on `597ebfe` against their 60-minute cap (a
    stopgap until the CI rebuild, item 0e). 9/9 on the final head `221c02c` (run 42428034723), and `main`'s first
    run after the merge (`b0fee35`, run 42437401493) was 9/9 green, the ubuntu jobs 46m10s–46m50s.
- **Review.** Tier 3's round 1 (Codex CLI, REVISE, 6 WARNs) and a 47-agent adversarial review (13 WARNs) ran on
  `546ab49`; every one of those 19 WARNs is fixed (18 distinct: two lenses found the same page-cap loop; DEC-063,
  "Review round 1"). Tiers 1–2 ran on most code steps, not on each: `dd808c5`, `a3ae035`, `c98b2d5` and `597ebfe`
  have no per-step record, and `cf91e23` with `fd42664`, `0d8a00b..a85ab2f` and `f0cce04..7bf7bf4` each share one
  (the folded record: `reviews/review-2026-11-07-v12.19.md`). GitHub Codex's babysit cycle (2026-11-07): its two
  open P2 comments were fixed in `c98b2d5`, the start-of-chat edge in `597ebfe`, and Codex was clean twice on
  `597ebfe` (the second time on the confirming `@codex review`). Neither of those two commits went through the local
  review pipeline.
- **The agent's live checks** [Chrome + Tampermonkey 5.5.1, the owner's profile, visible tab, `96b519c1`; agent
  checks, not acceptance; DEC-031; all 2026-11-07]: on `dde0b1a` before the PR (wifi), on `3841805` after the
  known-bug fixes (a mobile hotspot), and an A/B of `597ebfe` against 12.18 (the hotspot): 12.19 listed Q#1–Q#32 on
  open with 10 turns loaded and found an answer-1 word as A#1; 12.18 listed Q#1–Q#10 with the note and found
  nothing. Live `hNvQHb` reads: 9 of the ~50 the spec allowed beyond Phase 1's 30 (the agent's count; Gemini's own
  page loads during jumps not counted).
- **The merge, and what it left:**
  - Merged 2026-11-08 02:10:39Z as `b0fee35` by the agent on the owner's explicit OK, once all nine checks were green
    on the final head `221c02c`. Right after it the agent reminded the owner of the optional 5-minute Safari smoke
    check (DEC-062); no smoke check is reported.
  - Tier 3's rounds 2–5: **not run, the owner's call** (2026-11-07: "no further Tier 3 rounds (GitHub Codex was clean
    twice on the final head)"); 1 of 5 ran.
  - The local three-engine final run: **not run, the owner's call** (2026-11-07: "no local three-engine run (CI ran
    all 81 gates on three engines)"); nothing has run in full locally after `c98b2d5` (CI did, above).
  - The agent's amendments M1, M2, K5 (a spec deviation) and K8, and the ubuntu cap 50 → 60 minutes (`ffdabfb`):
    **decided by the agent during the build, approved by the owner on 2026-11-07.** The cap is a stopgap: the CI
    rebuild with parallel probe jobs is the real fix (item 0e, the next PR).
  - The owner's acceptance in the consolidated pass (`docs/acceptance-checklist.md`, steps 33–37, on all three
    browsers; DEC-062).
- **Logged for later:** item 13, "Logged from v12.19": the spec's out-of-scope items, ChatGPT's own paging status,
  and the residuals.

**v12.18 (PR #93, merged 2026-11-05 as `ab7ea21` before acceptance, a waiver; DEC-058's second, from the owner's spec
of 2026-11-05; DEC-060, DEC-061).** One
combined PR in three parts.
- **Part 1, the context meter (item 12).**
  - Claude counts the context from the last summary (`compaction_summary`), including the summary's question and its
    carrying answer, and shows "Summarized N× · whole chat ~X".
  - Claude names the model and its window ("Opus 4.7 · 500K window"), explains a model change or a new summary in a
    dismissible notice, raises a 95% alert when no summary is recorded, and tags summarized questions in Navigate
    with a divider.
  - ChatGPT gets a plan setting (windows by plan and mode, the mode from the newest answer's model slug).
  - Gemini and Perplexity show a size estimate, with size-coloured dots against 1M and the artboard H caption.
- **Part 2:** ChatGPT answer records on a "fallback" turn are rewritten to the index's key, and every flag of an answer
  follows a click (item 13).
- **Part 3:** the ubuntu CI cap goes 40 → 50, and the ubuntu browser install is bounded and retried (`b48996a`; item
  0e).
- **Proof:**
  - Tier 3 ran at its 5-round cap, alongside a 57-agent adversarial review. GitHub Codex was clean twice on `1be3bd1`,
    twice on the docs push `3ccf84b`, and on the CI change `b48996a`.
  - Final run: `npm test` 560/560 on three engines; probes 17/17, 14/14 and 13/14 (J15).
  - The agent's live meter checks in Chrome + Tampermonkey passed on all four sites before the PR. After Codex, an
    A/B against 12.17 covered Claude, ChatGPT and Gemini (12.18 on all four). The bookmark click and the switch
    notice are owner acceptance (DEC-031).
- **Open:**
  - CI [GitHub Actions; the mock suite, not real-browser evidence]: run 42086675512 failed every job installing
    Playwright, an upstream publish race (TROUBLESHOOTING), and was never re-run. Run 42095450049 on `3ccf84b`
    installed again once `playwright`'s `latest` tag was back on 1.64.1, and all nine jobs passed;
    `firefox on ubuntu-latest` passed on its third attempt, after two apt-mirror install stalls (25m00s and 16m13s;
    item 0e). The bounded install (`b48996a`) then made its first mirror switch on `27af348` (item 0e), and `main`'s
    first run after the merge was 9/9 green.
  - Owner acceptance: the consolidated pass at about v12.20 (DEC-062; `docs/acceptance-checklist.md`, steps 27–31).

**v12.17 (PR #92, merged 2026-11-04 as `8909d92` before acceptance, a waiver; DEC-058's first, from the owner's spec
of 2026-11-01; DEC-059).** Search,
Export, Summary and the image gallery read the whole conversation on Claude, ChatGPT, Perplexity and Gemini (Gemini:
every loaded turn, with the "older messages not loaded" note); the gallery lists every image from the index, a real
thumbnail only when the page has loaded it, and makes no new request; Gemini bookmarks key to the turn's id; ChatGPT's
jump waits for the history pages ChatGPT now loads at the top (found while measuring, fixed in the PR on the owner's
call). **PR #92**: Tier 3 at its 5-round cap, then GitHub Codex's babysit cycle, clean twice on `f5e2f52`; the
agent's live checks in Chrome + Tampermonkey passed on all four sites before the PR, after the local review and on
the final build, as an A/B against 12.16 (DEC-031). Owner acceptance on all three browsers is owed (the steps:
PR #92's first comment).

**v12.16 (PR #90, merged 2026-11-01 as `a9ecb14` before acceptance, a waiver; owner acceptance owed on all three
browsers, DEC-031).**
One combined PR in three parts, from the owner's spec (2026-10-31). A: on Claude, a jump to a far target that is
already mounted (the latest question, from the top) lands instead of gliding past it (DEC-055; TROUBLESHOOTING, the
entry it fixes). B: Claude's context meter uses the window of the conversation's model, from Anthropic's help center,
with a labelled 200K fallback (DEC-056; step 1 of item 12). The turn dots on Claude follow the meter (the owner's request). C: Gemini keeps every turn it loads, so Navigate's list is
complete once the history is, and says so while it is not (DEC-057). The agent's live check in Chrome + Tampermonkey
passed all three (DEC-031). Grok is out of scope (its own PR after the owner's testing).

**Next, in the owner's order (2026-11-01; DEC-058; item 4 added before Grok, 2026-11-07; item 5 added before Grok, 2026-11-11/12).** No release for v12.15,
v12.16 or v12.17: a release only once every platform works on all supported browsers.
1. **The feature gaps, one PR — done: v12.17, above (merged 2026-11-04).** In the owner's words: Search, Export, Summary
   and the image gallery on ChatGPT, Perplexity, Gemini and Claude still read only on-screen messages, and Gemini
   bookmarks are still positional. All of it goes in one PR. Known pieces already logged: Export and Summary drop
   unmounted questions on ChatGPT and Perplexity (item 14), positional Gemini bookmarks (item 13).
2. **The context meter: make model-dependent limits clear to the user** (item 12), its own PR — **done: v12.18,
   PR #93, merged 2026-11-05 as `ab7ea21`, above.** The live measurement found that the stored `model` follows a switch on the next message
   sent, and that claude.ai marks its summaries (`compaction_summary`; 87 found). The owner chose the design from HTML
   mockups (DEC-060).
3. **Gemini's full question list on open — done: v12.19, PR #94, merged 2026-11-08 as `b0fee35`, above (DEC-063)**
   (the owner, 2026-11-05; DEC-058's addendum; item 13, Gemini). Its own PR, on the branch
   `feat/v12.19-gemini-full-history`. The owner chose option C: the index (the investigation below found Gemini's own
   read returns the whole chat) and the button as the fallback.
   - **Baseline today** (v12.16–v12.18, DEC-057): Navigate lists only the loaded turns (Gemini loads the newest 10,
     and 10 more each time the view reaches the top), the "older messages not loaded" note shows, and 2–3 trips to
     the top load the rest (32 questions: 10 → 20 → 30 → 32).
   - **Goal:** the full question list immediately, in any Gemini chat.
   - **Investigation first, read-only:**
     - Can Gemini's own history request (`batchexecute` with `rpcids=hNvQHb`, seen in v12.16; bodies never inspected;
       DOM-REFERENCE, Gemini, "Paging") return the whole conversation, for an index adapter like ChatGPT's and
       Perplexity's (DEC-046)?
     - What page tokens would the navigator need to make that call itself, and how fragile is each one (where it
       comes from, how often it changes, what breaks when it does)?
   - **Fallback, if that is too fragile:** a "Load full history" button the user clicks. It scrolls to the top until
     the start is loaded (DEC-057's completion rule), then restores the view.
4. **The CI rebuild (item 0e), its own PR — done: PR #95, merged 2026-11-12 as `d3f3d16` (DEC-064)** (the owner,
   2026-11-07), on the branch `ci/rebuild-parallel-probes` (cut from `b0fee35`). In this order:
   - **Split the probes into parallel jobs** first. Target: the whole CI run near ~10 minutes again (the ubuntu jobs
     took 46m00s–47m21s on `597ebfe`, and 46m10s–46m50s on `main`'s first run after the merge, under the 60-minute
     cap). The owner adds the new job names to `main`'s required checks (the ruleset has no bypass actors).
   - **Then the flaky tests:** `check-ix-jumps` J15 and `check-usage-state` U10 (TROUBLESHOOTING).
   - **Then refresh the mocks.**
   - The ubuntu jobs' 60-minute cap (`ffdabfb`, v12.19) is the stopgap this replaces ("the CI rebuild with parallel
     probe jobs is the real fix", the owner, 2026-11-07).
   - **Built 2026-11-11 on the branch (DEC-064); its own PR, opened 2026-11-11:**
     - **Step 1 done:** 20 jobs behind one required check, `ci-ok`; the probes in 9 two-lane jobs (layout B, the
       owner's choice for GitHub Free); Playwright 1.65.0 pinned, ubuntu in its image; a docs-only fast path; caps
       30/20; a PR-only concurrency group. Two dispatch runs took 9.23 and 9.98 minutes (46m53s before) with every
       count unchanged [GitHub Actions, mock evidence]. The gate went red on a cancel and on a forced failure.
     - **Step 2 done:** J15 (the pin has no clock, `pinEvery`) and U10 (a probe precondition race, not the
       userscript's); before and after, 30 runs per engine each (TROUBLESHOOTING).
     - **Step 3 scoped, and closed without a refresh** (the owner, 2026-11-11: "No other mock refresh for now: the
       live verification layer (the next spec) is what will catch site drift"). `docs/mock-refresh-scope.md` ranks the
       18 mocks by risk and lists the live reads a refresh would need.
     - **Logged for a later PR** (the owner, 2026-11-11): `claude.html` models Claude's pre-July markup
       (`data-testid="user-human-turn"`, `user_message`; both measured at 0 live on 2026-07-26, DOM-REFERENCE) and
       passes only through the userscript's fallback selectors; retire or replace that suite entry (the "Claude"
       entry of `tests/test-all-platforms.js`). The current markup is covered by `claude-virtualized.html`.
     - **The owner's steps — done 2026-11-12:** `ci-ok` added before the merge; the nine `<browser> on <os>` checks
       removed after `main`'s first green run. The ruleset is now `main-protection` (renamed by the owner) and
       requires `ci-ok` only.
     - **After the merge:** `main`'s first run lost two macOS jobs to GitHub never assigning a runner; `ci-ok` was red
       until `gh run rerun --failed`, then green (TROUBLESHOOTING; 2 of the last 60 runs).
     - **Logged, not built (the owner, 2026-11-12): an automatic re-run for runner-capacity failures only.**
       - A small separate workflow with `actions: write`.
       - It re-runs a run's failed jobs only when every failed job has 0 steps (it never got a runner).
       - Once per run, on the first attempt only; never a job that ran and failed, so no test or probe is ever retried.
       - Not chosen: fewer macOS jobs (e.g. WebKit only on macOS).
     - **Still owed:** the docs-only fast path's first CI proof waits for the first docs-only PR to `main` (the owner
       chose no docs-only PR for the handoff).
     - **Also logged (DEC-064, the handoff's §G.4), unordered:** pin the container image by digest (the tag is
       mutable); add `--slow` and the `abort` / `none` probe modes to CI (never run there); find what cleared the local
       mac WebKit failure (not reproduced on 2026-11-11 on either build; v12.17–v12.19's userscript, the macOS version or
       the machine's state are untested candidates); the owner's call on TROUBLESHOOTING's J15 rewording.
5. **The live test system (DEC-065) — running, in a private lab repository.** What it is today, in a few lines:
   - **A session**, started by the owner, runs this repo's published userscript on the five chat sites (Claude, ChatGPT,
     Gemini, Grok, Perplexity) in eight real browsers inside three VMs on one Mac: macOS (Safari, Chrome, Firefox), Windows
     (Chrome, Edge, Firefox) and Linux (Chromium, Firefox). Each browser opens a short test chat on each site, as a bookmark
     would, and a separate checker userscript reports its checks of Navi's behaviour to a receiver on the Mac. Nothing
     extra ships in Navi itself.
   - **The results** are compared with a baseline. A new failure becomes a job; with the owner's go for a session, a fix
     loop opens a fix PR in this repo, GitHub's Codex reviews it, a live fix check shows it red then green on the real
     sites, and the owner merges. The loops' own CI replays stored copies of the sites' pages.
   - **Where it is described:** the lab's `docs/SYSTEM.md` (private); TESTING.md here says how it relates to this repo's
     Playwright suite.
6. **Grok** on all three browsers (item 13), its own PR — **after the CI rebuild** (the owner, 2026-11-07; before
   that, after the Gemini PR). The owner's next spec takes the next session (2026-11-11), so Grok follows it unless
   the owner says otherwise (the agent's reading of the order, 2026-11-12). That spec became the live test system
   (item 5), still in progress (2026-11-19), so Grok follows it by the same reading. Grok waits until the owner is on the Linux machine to sign in
   (the test account is now signed in to Grok in all eight VM browsers, 2026-11-18/19). The code search must be redone
   signed in (2026-11-04's was signed out and only partly conclusive: the chat client loaded, a signed-in session did
   not), and data steps 2–3 follow it (DOM-REFERENCE, Grok, "Context and summaries").
   **Seen in Experiment 1 (2026-11-18/19, the test account, signed in, in all 8 VM browsers):** Grok's page has been
   rebuilt with generated class names, and v12.19 found its 3 questions only through its last-resort rule; the jump
   landed 144 px above the view in Chrome (macOS, Windows) and Edge (uncalibrated, item 17). DOM-REFERENCE, Grok,
   "November 2026: Experiment 1's structure captures".

**v12.15 (PR #88, merged 2026-10-31 as `6baac2e`, on the owner's OK before their acceptance: a waiver, DEC-031).**
One combined PR in three parts. B: jumps on Perplexity and ChatGPT land in one click, instantly and checked
(DEC-052). A: ChatGPT and Perplexity bookmarks key to the messages' own ids, read "Q#n" / "Answer to Q#n", and keep
one store key per conversation (DEC-053). C: Claude rows are identified by their `data-turn-key`, so scrolling no
longer refetches the conversation (DEC-054). The agent's live check in Chrome + Tampermonkey found one Perplexity bug
before the PR (a question whose bubble renders its markdown), fixed, and GitHub Codex's two findings were fixed in
the PR (CHANGELOG 12.15). Owner acceptance on all three browsers is owed. Logged for later: Claude's jump to the
latest question from the top (TROUBLESHOOTING, OPEN; v12.14 does the same), and the J15 CI flake (below).

**v12.14 (PR #86, merged 2026-10-24 as `79e4953`).** Owner acceptance: steps 1–3 passed on all three browsers; Chrome's and Firefox's steps 4–5 not reported (a partial waiver, DEC-031). Claude answers have flags in project chats again, answer bookmarks
key to the message and read "Answer to Q#n", and existing answer bookmarks bind on proof or show "A#?" (DEC-051;
TROUBLESHOOTING, "Claude answer bookmarks"). Next: v12.15, one combined PR (below).

**v12.13 (PR #85, merged 2026-10-24 as `b96ec7b`).** A second tab no longer erases what another tab saved (DEC-050).
Owner acceptance: step 1 passed on all three browsers, steps 2–7 not reported (a waiver, DEC-031).

**v12.10 (PR #78, merged 2026-10-23 as `166a281`).** ChatGPT and Perplexity list every question again: October
selectors for the DOM fallback, and an index adapter per platform reading each site's own JSON through the v12.9
transport ladder (DEC-046; item 13). The owner accepted it before the merge on Chrome and Firefox, and on Safari
for Claude; Safari's ChatGPT and Perplexity check is owed after the merge (a waiver). Results: DEC-031.

**v12.9 (PR #75, merged as `4c72ca9`)** — the Claude index works on Safari + Userscripts through a second
transport (DEC-045; item 0d).

**Done, in the owner's order (2026-10-23):** two small PRs from the owner's spec, both merged. The v12.10 and
v12.9 paragraphs above are history.
1. **PR A, the turn-counter fix, all browsers: v12.11 (PR #81, merged as `9a0fc7d`).** Claude's dots froze at a
   stale count (TROUBLESHOOTING, "Claude's turn-counter dots", which has the fix, its gate and why closing the panel
   on a switch was dropped). Owner acceptance: DEC-031.
2. **PR B, Safari parity (item 0d): v12.12 (PR #82, merged as `2b7e8d1` before the owner's acceptance, a waiver,
   DEC-031).** The usage request is on the transport ladder with
   DEC-044's rules and the exact-origin guard. A GM storage wrapper serves the six GM keys from an in-memory copy
   loaded through `GM.getValue` at startup, only when the synchronous functions are missing; the Tampermonkey path
   is unchanged. The owner's B0 measurement is in agent_docs/architecture.md's runtime matrix. SSE on Safari stays
   out of scope. Owner acceptance: a summary pass, itemized results to come (DEC-031). Design: DEC-049; the debugging story: TROUBLESHOOTING, "Safari +
   Userscripts: Plan usage unavailable".

**Next (owner, 2026-10-24):** the bookmark issue the owner found in v12.12's acceptance became two PRs: v12.13
(a second tab erased the first tab's bookmarks) and v12.14 (answer bookmarks), both merged after the owner's
acceptance with partial waivers, recorded in DEC-031 with v12.12's itemized results.

**Then v12.15: one combined PR, in a new session** (the owner's plan, 2026-10-24; it replaces the earlier plan of a
third PR holding item 14 alone). *Done: PR #88, above; this paragraph is history.* Three parts, in separate commits:
- **A, ChatGPT and Perplexity bookmarks** (item 13): questions and answers keyed by the ids the adapters fetch;
  "Q#n" / "Answer to Q#n"; jumps to off-screen messages; legacy records bind on proof or show "#?".
- **B, the Perplexity one-click jump** (item 13), and ChatGPT's near-miss if it is the same cause.
- **C, the Claude markup follow-ups** (item 14): the question-side refetch while scrolling, dead regenerate and
  late-answer detection, the question-identity risk.

It gets one read-only Phase 1 for all three parts, one owner decision checkpoint, one combined owner acceptance pass
and one merge. Its process changes: Tier 3 is capped at 5 rounds, and new issues found during acceptance are logged
for a later PR unless they block this one. **The owner gives the full spec** as the first message of that session;
nothing here pre-writes its scope.

Later; the owner decides the order (2026-10-24; the last two added 2026-10-31; the first three PRs are now fixed
by the owner's order above, 2026-11-01; the CI rebuild, then Grok, joined that order on 2026-11-07):
- Grok on all three browsers (item 13): now "Next" item 6, after the CI rebuild (the owner, 2026-11-07) and, by the
  agent's reading, after the owner's next spec ("Next" item 5: the live test system, in progress since 2026-11-16).
- ~~Claude: a jump to the latest question from the top ends at the bottom, past it~~ — v12.16 part A (DEC-055).
- ~~`check-ix-jumps` J15's timing race in CI: make the fixture's pin deterministic~~ — **done in the CI rebuild**
  (`c5abeea`, PR #95; `jumpModel.pinEvery`; chromium 3/30 failed before, 0/90 after; TROUBLESHOOTING). It had
  failed locally since 2026-10-31 (Firefox and WebKit, v12.15/v12.16); since v12.18 also on Chromium (sweep 2,
  twice), and again on Firefox (the final run); in v12.19's build, Chromium again (two back-to-back full runs at
  `546ab49`; it passed the milestone on `3841805`). Now part of the CI rebuild ("Next" item 4, the flaky tests).
- Pin Playwright in CI, or handle it in the rebuild (item 0e): the unpinned `npm install playwright` failed every job
  of PR #93's first run when npm had `playwright@1.65.0` but not yet its `playwright-core` (TROUBLESHOOTING).
- ~~Gemini: does it keep or slide older turns (item 13)?~~ — it keeps them; v12.16 part C (DEC-057).
- Perplexity attachment images. The gallery has marked Perplexity unsupported since v11.x, because its attachments
  render as text labels, not `<img>` tags ("Image Gallery Platform-Specific Selectors", below). There is no backlog
  item of its own yet.
- The CI rebuild (item 0e): now "Next" item 4, the next PR (the owner, 2026-11-07).
- ~~The context-window meter's recalibration to the current limit, after verifying the limit per model (item 12).~~
  The limit per model is v12.16 (DEC-056), and the display is v12.18 (DEC-060). Still open: calibrating the estimate
  itself (item 12, step 2).
- The stale "Turn N" badge on non-Claude sites. It is logged in TROUBLESHOOTING, "RESOLVED — Claude's
  turn-counter dots", under "Logged, not fixed".
- The "reset, keeping a backup copy" action (item 0d).
- The AbortController follow-up for the ladder's caps (item 0d).
- Chrome's intermittent v12.9-era 403 (item 0d): never reproduced since, logged, not active.
- Someday, at low priority: a spot-check of Chrome and Firefox on Windows. It is logged here only.

**Owner acceptance: one consolidated pass at about v12.20** (the owner, 2026-11-05; DEC-062), every feature on every
site and browser, on the build current then, from `docs/acceptance-checklist.md` (seeded from PRs #88, #90, #92 and
#93; each PR appends its steps). Until then the items below are expected, not open problems to raise every session.
After each merge the agent reminds the owner of the optional 5-minute Safari smoke check (the checklist's top).

Owed meanwhile, "not reported" until the owner sends results (DEC-031):
- PR #94's acceptance (v12.19, merged 2026-11-08 as `b0fee35` before acceptance, a waiver by design), steps 33–37 on
  all three browsers (also PR #94's first comment).
  The agent's three live checks in Chrome are agent checks, not these steps;
- PR #93's acceptance (v12.18), every step on all three browsers, including step 4 (the Q45 test bookmark, which
  the agent's safety classifier blocked);
- PR #92's acceptance (v12.17) and PR #90's (v12.16), every step on all three browsers (merged before acceptance,
  waivers);
- PR #88's acceptance (v12.15), every step on all three browsers, plus the optional Claude throwaway-chat step;
- PR #85's steps 2–7;
- PR #86's steps 4–5 on Chrome and Firefox;
- the v12.12 items never reported;
- v12.10's Safari check of ChatGPT and Perplexity: the lists **PASS** (owner, 2026-10-24, on v12.14). It stays open
  for the Perplexity jump (v12.15, part B). ChatGPT's far jump sometimes lands near the target. The Chrome comparison
  has not been checked.

**v12.8 (PR #73, merged)** — a failed usage fetch says so instead of "loading" forever (DEC-044).

**Earlier:**

**v12.7 (PR #70, merged `06a079f`; live-confirmed by the owner the same day)** — `_sumTokenize` stripped `[^a-z0-9\s]`, so a **Korean** conversation
produced zero tokens and every content-derived Summary feature was silently empty for the
product's only translated language. The character class is widened to ASCII + diacritic Latin +
Hangul, and the minimum token length becomes script-aware (2 for Hangul, 3 otherwise) because
Korean's commonest content words are two syllables. Measured 12/32 → **28/32** true topic
boundaries with spurious cuts 36 → **11**; English output is **byte-identical** (32/32 map
fingerprints). Two more elaborate variants — a Korean stop list, and particle normalization —
were built and measured; the rejection of particle normalization is NOT measurement-supported and the live check decides (DEC-041). New CI gate: the suite's first non-English
fixture. See item 0a below.

**Live-confirmed 2026-08-02** — the owner opened a Korean conversation and reported topics,
bookmarks, search and the map all reading correctly. The one thing they could NOT find was the
particle artefact §G.1 asked about (세션이 vs 세션), which settles that question: **no
display-only normalizer is wanted.**

**v12.7a — the Tools and Plan usage panels (PR #71).** The same live check surfaced a second,
unrelated defect: those two panels never called `i18n()` at all. **Thirteen Korean strings
existed in `I18N.ko` and none was ever read** — they rendered English literals regardless of
the language setting. Now wired, plus a new `exports` key (파일 내보내기, the owner's wording)
and the Plan usage panel's reset phrases, which needed `{placeholder}` templating because
Korean puts the meridiem before the time. `/Commands` stays English by owner instruction.

**Earlier: v12.5 (PR #67) + v12.6 (PR #68), both merged and live-confirmed** — Summary generate
went 7.7–8.8s → ~1–2s live, and the conversation map's second level went from fixed 3-message
chunking to real topic detection. See `HANDOFF.md`, DEC-039/DEC-040, and items 0 / 11 below.

### Earlier: v12.1 — MERGED and live-confirmed (2026-07-29)

The extension supports 14 platform variants across 12 websites.

**Pre-merge hardening (2026-07-28) — 47 findings fixed across a 5-lens local Tier 3 gate and a
24-round GitHub Codex cycle.** Two of them were pre-existing v12.0 CRITICALs on paths that run
on every page load: an unbounded synchronous recursion between `scanConversation` and
`ciLoadIndex`, and a success-driven refetch loop re-downloading the whole payload every ~15.5s
on an idle page. Both were invisible to CI because of a single fixture constant each — recorded
as **DEC-028: a fixture's defaults are part of the finding**. The cycle also produced
**DEC-029** (end a review loop on finding *provenance*, not count) and **DEC-030** (provisional
bookmark migration). Suite: 374/374 across 20 entries → **455/455 across 23**, including three
new ancestor-gated load-path guards. Full detail in `HANDOFF.md` and the CHANGELOG.

**v12.1 (2026-07-29) — the bookmark half of the Layer 4 fix, plus its review.** v12.0 gave
Navigate, Search and Export the whole conversation through the index; bookmarks did not follow.
Pre-v12.0 records key to a content hash with no uuid, and only a uuid enters the jump bridge that
pages the virtualizer — so every one of them was **silently dead** in a released version. Recovery
is an evidence ladder (**DEC-034**): three uniqueness-gated, sender-scoped, floored inference rules
plus a **proof** channel that reproduces the stored hash against mounted text. The measurement that
made it work was fetching the owner's real 297-message payload through Chromium: 61 thinking blocks,
55 carrying `summaries[].summary`, and a DOM header that *truncates* the summary for display — so
whole-string matching fails in both directions and a 40-char bidirectional probe is required. Live:
**0/16 → 16/16**. The panel now labels every row with the *message* text derived from the index at
render time while the stored preview stays untouched as matching evidence. Review: 36 raw findings /
21 verified locally (two CRITICAL — rule C's reverse probe had no floor on the preview; inference
committed before proof and destroyed the hash oracle, now **DEC-035**), then seven Codex rounds to a clean
round (8 findings, zero false positives, 4 pre-existing / 4 cycle-introduced — parity is the
DEC-029 stop signal). Suite **515/515 across 25 entries**, both engines. Also fixed: the
attachment-headed Q#1 that shipped in v12.0, whose reproduction was blocked by a **vacuous fixture
knob** (**DEC-032**).

### Next: backlog (v12.10 merged 2026-10-23 — items 0d, 0e and 13 carry the open work)

**First for the next Navi version (the owner, 2026-12-31): item 49**, a flag clicked during a slow chat switch on Gemini saves
into the new chat.

**Priority order re-ranked 2026-08-01 with the owner: item 11 (Summary performance) is CLOSED —
v12.4 killed the freeze, v12.5 took generate to ~1.2s, and the owner declined the remaining
lever. Priority is now item 2 (carried-over fixture batch) and the recorded small items, then 3
onward. Item 7 (Emergent) stays deprioritized ("almost no one uses it").**

**Standing priority, owner 2026-08-01: correctness over further optimization** — "making sure
our core functions and features are useful and functioning is more important to me than making
1.2 secs into 0.5 secs." Read that as a ranking rule for future work, not just a verdict on
item 11: when a performance idea and a coverage/correctness gap compete, the gap wins.

**Version policy as exercised (owner, 2026-07-30, honoured through v12.5): measure first; a small
fix ships as a point release (v12.4, v12.5); a real refactor becomes v13. Do not start a refactor
on a hypothesis.**

Numbering below is stable (items keep their historical numbers):

0. **Conversation-map sub-segmentation is not content-driven — FIXED in v12.6 (DEC-040),
   LIVE-CONFIRMED 2026-08-02.** Boundaries come from **lexical-cohesion valleys** judged against
   each segment's own depth distribution: `max(MIN_DEPTH, 0.5 × the deepest valley in that
   segment)`. That is a share of the strongest signal present rather than a z-score, because a
   mean+sd bar is computed from a sample containing the valleys it is looking for and so can see
   neither a lone outlier in a small sample nor many outliers at all (both measured; DEC-040).
   It is not a similarity threshold either — no threshold can work here regardless of its value,
   because adjacent-message similarity scales with message length and vocabulary breadth
   (measured: one constant scored 7/8 on one payload and 2/8 on another differing only in
   message length). Summed over four payload shapes: **31/32 true topic changes found with 9
   spurious**, versus 31/32 with **346** before (it cut every three messages) and 24/32 with 14
   for the intermediate threshold attempt. Sub-segments are 9–41 messages instead of uniformly 3.
   **Live:** *"a lot more healthy… some of them are about 10 messages, some 30, some 60 — this is
   exactly how we do this, like a group of similar topics"*; fits roughly one page; the top level
   confirmed correct too. No density retune requested.
   **One thing stays open out of this:**
   **the TOP level still merges by most-similar-pair**, the rule measured to run away at
   the sub level (one 221-message row; and in a direct loop simulation, [48, 6, 6]).
   **THEORETICAL at the top level — there is NO live evidence, and an earlier claim that there
   was is RETRACTED (2026-08-02).** That claim came from misreading the owner's report of
   sub-segment message RANGES (`msgs 8–10`, `20–22`, `181–183`, `80–81` — the 2–3 message spans
   v12.6 fixed) as top-level segment SIZES. The owner reports the top level as working
   correctly, before and after v12.6. If it is ever touched the fix is the same smallest-first
   merge, but nothing currently indicates it needs touching.
   *Original diagnosis, kept:* Every sub-segment is exactly 3 messages with
   near-identical labels, because `SUB_THRESHOLD = 0.42` is unreachable — `_sumWordOverlap`
   divides by `max(|A|,|B|)`, so one message against a 4-message window peaks near 0.04. Every
   message splits and the absorb-fragments pass produces fixed 3-message chunks. Reproduced
   synthetically (92 sub-segments, 90 of them size 3). **The same broken comparison sits at the
   top level** (0.15, also unreachable → ~218 initial segments live) and is hidden only by the
   merge-to-5 cap: the top level is accidentally good, not correct. Fix direction and the full
   diagnosis are in the TROUBLESHOOTING OPEN entry. Owner's framing: sub-segments should behave
   like the big ones — stay together until the topic actually changes.
   **Open question for the owner, deliberately not pre-decided:** how many sub-rows a
   180-message segment should have. That is taste, and it gets settled against real output.

0a. ~~**The Summary's tokenizer discards every non-ASCII language**~~ **FIXED in v12.7
   (2026-08-02) for the two languages the product ships — English and Korean.** The character
   class is now ASCII + diacritic Latin + Hangul, and the minimum token length is script-aware
   (2 for Hangul, 3 otherwise), because the length filter turned out to be a second, unnoticed
   English assumption: Korean's commonest content words are exactly two syllables, so fixing
   only the character class still discarded 10 of 10 of them. Measured over four payload shapes
   on both engines: **12/32 → 28/32** true topic changes found, spurious **36 → 11**; English
   output byte-identical at 32/32 map fingerprints. A Korean stop-word list and particle (josa)
   normalization were both built and measured; **v2 ships, but the rejection of particle
   normalization is NOT supported by measurement and is not claimed to be.** An earlier
   comparison that showed it worse was invalid — the payload's topic-block lengths were drawn
   from the same RNG as the text, so Korean was scored against a different ground truth than
   English (GitHub Codex, PR #70). Corrected and re-run, particle normalization leads on
   recall (31/32 vs 28/32). v2 ships because it keeps Korean in the segment-count regime
   English is calibrated in and adds no hand-maintained word list — and because this metric
   has reversed three times. **The live check decides (DEC-031); see DEC-041.** New CI gate: `Claude (Korean conversation + index)`, the suite's first
   non-English fixture, asserting Hangul topics and the same `[0, 27, 55]` block positions the
   English fixture asserts.
   **Still open out of this, and deliberately separate:** key points are unavailable in Korean
   for a different reason — `KEY_POINT_PATTERNS` is a set of English regexes, so no tokenizer
   change can reach it. And sub-segment LABELS in Korean read with particles attached
   (세션이 rather than 세션); a display-only normalizer would fix the reading without touching
   any measure, and the live check is what should decide whether it is wanted.
   **The limit that must not be re-described:** this is fixed for English and Korean, NOT
   "Unicode support". Japanese and Chinese are not space-separated and are excluded on purpose
   (`probes/check-tokenizer.js` T8 pins that as an assertion).

   *Original entry, kept for the diagnosis:*
   **(raised by GitHub Codex on PR #68, 2026-08-01; PRE-EXISTING, not introduced by v12.5/v12.6).**
   `_sumTokenize` strips `[^a-z0-9\s]`, so **Korean text produces ZERO tokens**
   (verified) and accented Latin is mangled (`café` → `caf`, `était` → `tait`). Everything
   content-derived in the Summary is therefore dead or meaningless for those conversations:
   topics, key points, dedup, top-level segmentation, and — since v12.6 — sub-segments, which
   now correctly return nothing rather than inventing fixed-size rows.
   **Scope, clarified by the owner 2026-08-02:** the product ships **English (default) and
   Korean** — Korean was added for one specific user and is the ONLY translation. Russian
   appears in the verification notes purely as a second probe string showing the failure is
   general to non-ASCII scripts; **it is not a supported language and no Russian support is
   implied or planned.** The fix is worth doing for Korean; anything else it incidentally helps
   is a side effect, not a goal.
   *Deliberately NOT folded into PR #68:* the tokenizer feeds every content feature in the
   Summary, and widening it changes output for any text containing accents, smart quotes or
   emoji — that needs its own measurement pass and a live check, not a last-minute edit to a
   PR already through three review rounds. **Fix sketch (ES5, no `\p{...}` — the `u` flag is
   ES2018):** keep the strip but whitelist script ranges —
   `[^a-z0-9\u00c0-\u024f\u0370-\u03ff\u0400-\u04ff\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af\s]`.
   **Known limit of that sketch:** Korean, Cyrillic, Greek and accented Latin are
   space-separated so whitespace tokenization works; Chinese and Japanese are not, and would
   collapse to one token per sentence — they need segmentation, not a character class. Say
   which languages are fixed rather than claiming "Unicode support".

0c. **Three i18n keys are never called — a REVIEW list, not a defect list (owner, 2026-08-02).**
   `questionPrefix`, `noQuestions`, `noBookmarksToExport` have Korean values and **zero call
   sites**, so those three surfaces render English in Korean mode. Found by the v12.7a audit.

   **The owner reviewed Korean mode live and is satisfied with it as-is:** *"some things are
   actually better to stay in english than force translation to korean when they can understand
   some english… i am fine with how the korean mode looks."* So **those three are not defects**
   — they are a preference the owner may revisit, and the decision is **per string**: does
   Korean help that particular label, or does the English read better? Do NOT mass-translate to
   drive the audit count to zero; the audit's value is making the choice visible, not making it
   zero. The audit command is in `agent_docs/conventions.md` → i18n Conventions. The nine
   `/Commands` keys are a settled case of the same principle — deliberately English (DEC-042).

   **An earlier version of this item called each of the three "a one-line wiring fix". Checked
   against the live surfaces, that is true of exactly one of them** (GitHub Codex, PR #72).
   If any is ever picked up, this is what it actually costs:
   - **`noBookmarksToExport`** — one line. The live literal
     (`showToast('No bookmarks in this conversation')`, ~`:11165` in v12.9) is character-identical to the
     English value, so swapping in `i18n(...)` is a true substitution.
   - **`noQuestions`** — **not** a substitution; it needs a content decision first. The live
     empty state is TWO paragraphs — *"No questions detected yet.\n\nStart a conversation —
     questions and prompts will appear here."* (~`:6322` in v12.9) — while neither language's
     `noQuestions` value carries that second, guidance paragraph. Wiring the key as-is would
     silently delete the guidance. Either extend both values or add a second key.
   - **`questionPrefix`** — wiring it is a **visible no-op**: the English and Korean values are
     *both* `'Q#'` (~`:56`, `:136`), so there is no Korean text to reveal. Treat it as a dead
     key to delete or redefine, not as a translation question.
     **If it is ever redefined, do not work from a list in this file.** An earlier draft named
     five call sites; a repo-wide search finds more, including the orphaned-image label and the
     full-conversation export path, and one surface renders `'Question #'` rather than `'Q#'`
     so the key would not match it at all. Enumerate with `grep -n "Q#" ` and
     `grep -n "Question #"` at the time of the change — exported headings and a gallery state
     are easy to miss, and a stale inventory here would produce a partial rename.

   ---

   **TWO further keys were originally filed under 0c and do NOT belong there. The preference
   conclusion above does not reach them** (GitHub Codex, PR #72). Both were missing
   **behaviour**, and a preference presupposes something rendering to have a preference about —
   in both cases nothing rendered in either language. They are recorded here only because the
   audit is what found them; they are not translation work.
   **One is now fixed (`usageUnavailable`, v12.8) and one still needs an owner decision
   (`summaryLanguageNote`).** The pattern worth carrying forward: *a dead key is not
   automatically a preference — check whether the surface behaves correctly without it before
   filing it as one.* Applying that check turned one of these into a shipped bug fix.

   - ~~**`usageUnavailable` — OPEN BUG**~~ **FIXED in v12.8 (DEC-044).** When the Claude usage
     request failed or returned no recognised tiers, `fetchClaudeUsage` handed `null` to
     `renderUsageBars`, which rendered `planUsageLoading` **indefinitely** — the panel read
     "Plan usage loading…" forever and the unavailable message never appeared in EITHER
     language. There was no English surface for the owner to prefer, which is what made it a
     bug rather than a translation preference.
     **The owner chose the EXPLICIT remedy** over the silent one: the panel now renders
     `usageUnavailable`, and `docs/PLAN-USAGE.md` §"Fetch fails" was rewritten to match (it had
     specified rendering nothing, so the repo was asserting both answers at once).
     Gated by `probes/check-usage-state.js`, in CI. It is a code change on a network path, and no mock
     reproduces a real 5xx from claude.ai, so it needed a live confirm: **live confirmation status: DEC-031.**

   - **`summaryLanguageNote` — needs an owner DECISION, not a wiring fix.** Its ENGLISH value
     is the empty string and its Korean value is a disclaimer — *"ℹ️ 요약 분석은 영어 대화에서
     가장 잘 작동합니다"* ("Summary analysis works best with English conversations"). So
     "renders English in Korean mode" is meaningless for it: there is no English text. It is a
     Korean-only notice that **has never rendered**, while `docs/SETTINGS.md` §"Disclaimer for
     non-English users" states that it does.
     **And v12.7 changed whether it is even true.** Topics and the conversation map now read
     Korean; only key points do not, so the disclaimer as written now overstates the
     limitation. Three ways out, none obvious enough to pick without the owner:
     (a) wire it with corrected text naming only key points; (b) drop the key and amend
     SETTINGS.md to record that the notice was removed because v12.7 made it obsolete; or
     (c) leave both as-is and accept that a spec doc describes a notice that does not exist.
     **Do not simply wire the current text** — it would tell a Korean user the Summary works
     poorly for them, which v12.7 made substantially false.

0b. **"290 messages" vs "147 questions" reads as a discrepancy (owner, 2026-08-01 — parked by
   the owner, "I need to think about that").** The map counts timeline ENTRIES (questions and
   answers), which is correct and deliberate — the back-and-forth is what makes a segment
   meaningful — but a panel that says `msgs 262–280` next to a conversation the owner thinks of
   as 147 questions invites a double-take. Options if it is picked up: label the unit
   explicitly (`msgs` → `msgs (Q+A)`), show turn numbers instead of entry indices, or show both.
   No change made; recorded so the question is not re-derived.

0d. **Safari + Userscripts: what v12.9 fixed, and what it deliberately left open (DEC-045).**
   v12.9 gave the conversation index a second transport (`fetch`) because Userscripts'
   `GM_xmlhttpRequest` does not carry the claude.ai session. Left open, each on purpose:
   - **Chrome + Tampermonkey's intermittent 403 — OPEN, UNEXPLAINED, waiting on evidence.** Per
     the owner, Chrome failed the same way as Safari at least once, then recovered with no update.
     Nothing in the repo explains it. One candidate, **unverified**: Tampermonkey issue #2782
     (cookies received through GM_xhr stored partitioned and then sent instead of the session
     cookie; fixed in a Tampermonkey beta). v12.9 makes the next occurrence self-explaining: every
     index request logs `[ACN] index: transport=<gmxhr|fetch> org=<8 chars>… status=<n>`, and
     every reason from the org walk starts with the transport. **If it recurs, collect those lines before
     theorising** — they say which transport was refused and whether the ladder rescued the load.
   - **The Plan usage panel on Safari — DONE in v12.12 (PR #82, `2b7e8d1`); acceptance: DEC-031.** Through
     `GM_xmlhttpRequest` it read "Usage data unavailable" (the owner, v12.10 and v12.11). Its two requests now go
     through `ciLadderGet` with DEC-044's rules kept (one caller, the flag cleared before the call, asymmetric
     supersession, the silent stale-org drop on every answer); the ladder's 45 s timeout is past U4's window. The
     owner's B0 probe measured the content-world `fetch` of the usage endpoint at 200, `application/json`
     (runtime matrix). Gate: `check-usage-state` U11, after its GM stub was given real onload-for-4xx/5xx
     semantics. **Logged, not changed:** the usage requests now share the fetch transport's page-wide caps
     (`CI_FETCH_OPEN_MAX` 6, `CI_FETCH_STALL_MAX` 2) with the index, so on Safari a hanging path reaches the caps
     about twice as fast during rapid conversation switches [code, not measured].
     **Logged, not gated (Codex Tier 3, PR #82):** no check covers the cross-org stale-response drop
     (`_usageOrgUuid !== uuid`). U8–U10 overlap requests for one org by design, so removing that line fails
     nothing. It predates PR #82, which keeps the line as it was. A gate needs a two-org fixture whose second
     org is validated mid-request.
   - **Live confirmation status: DEC-031.** The Chrome + Tampermonkey check ran during the v12.10 acceptance
     (2026-10-23); which transport won was not recorded, so the intermittent 403 above still has no log lines.
     Since then, two loads logged the winner, both with no 403, so neither reproduces it [measured, Chrome +
     Tampermonkey, the owner's profile, chat `65dfa4f2`, visible tab]:
     - v12.12, 2026-10-24 03:46 UTC, a reload during the answer-bookmark investigation: `index order: gmxhr → fetch
       (scriptHandler: Tampermonkey)`, `transport=gmxhr org=730fcd2a… status=200`, "147 questions (301 messages in
       payload) via gmxhr".
     - v12.13, 2026-10-24 17:44 UTC: the same lines. Each of the 3 scroll refetches after it logged "gmxhr → fetch
       (this session's last winner first)", then gmxhr 200.
     Real Safari did NOT reproduce the local mac WebKit jump failure, so that entry
     stays open only as a Playwright engine-build issue (TROUBLESHOOTING, "OPEN — Local mac WebKit").
   - **Nothing kept in GM storage works on Safari + Userscripts — DONE in v12.12 (PR #82, `2b7e8d1`);
     acceptance: DEC-031.** The owner's B0 probe (Userscripts 4.8.6) measured no synchronous functions at all and a working,
     persisting `GM.getValue` / `GM.setValue` (runtime matrix). `acnGetValue` / `acnSetValue` serve the six keys
     from a copy loaded through `GM.getValue` before the script runs; Tampermonkey's path is unchanged. Gate:
     `probes/check-gm-storage.js`. **Known limits, logged:** two tabs are last-write-wins per key (no syncing) *(for the four collections this was data loss, measured by the owner on Safari, 2026-10-24: fixed in v12.13, DEC-050; it still holds for `acn-settings` and the org cache)*. **Later (owner, 2026-10-24): a "reset, keeping a backup copy" action** for a collection whose stored value cannot be read: since v12.13 such a value is never saved over, so every save to that collection is refused until it is repaired by hand (DEC-050); the action would copy the unreadable text to a backup key, start the collection empty, and say so. **Logged, pre-existing (Codex, the cross-tab PR's round 5):** on Tampermonkey, a migration whose `saveBookmark` throws (`GM_setValue` failing) is not retried: the pass stamps its index generation done, and the harvest skips `pendingHash` records, so that record stays unbound until the next generation or a reload. v12.12 behaved the same (its `saveBookmark` swallowed the throw). **Logged, pre-existing (found building G16, the
     cross-tab PR):** a stored `acn-commands` that parses but is not a list stops the /Commands section drawing,
     because `sortCommands(loadCommands())` throws. Saves to it are refused since v12.13, but the section still needs
     a guard. The same happens on v12.12. Separately, a load that fails or takes over 2 s runs on defaults and saves nothing for that page (the owner's call), and
     a late answer is not applied. *The rest of this item is the pre-v12.12 diagnosis, kept as found:*
     Previously OPEN, its own item, bigger than
     the index. Userscripts has never provided the synchronous `GM_getValue` / `GM_setValue` (read
     from its source; corroborated by its own log line, which lists only `GM_xmlhttpRequest` among
     the grants it honoured). Every call site in this script is try/caught, so each one fails
     silently (read from the code; not yet checked on Safari): **bookmarks** and saved
     **/commands** (never stored, not even for the session), the **language and platform
     toggles** (`acn-settings`, re-read from GM on every use, so they cannot be changed at all and
     the panels stay English), **zone positions**, the **SSE context cache**, and the index's
     **org cache** — that last one only costs requests (each load re-walks the candidates: slower,
     not wrong). **Unaffected:** display mode, scroll direction and panel width, which the script
     keeps in `localStorage` (`_acnv10`). The fix is the async `GM.getValue` / `GM.setValue` that
     Userscripts does offer, or moving the GM keys to `localStorage`; either is a design change of
     its own.
   - **What `GM_info.scriptHandler` reports on the owner's install — settled: `Userscripts`** (the Safari
     acceptance, DEC-031). Its source
     says `"Userscripts"` since v4.1.0 (2022); older installs have no `GM_info`. Detection only
     orders the ladder, so a wrong answer costs one refused gmxhr walk per page load, after which
     the cached winner goes first.
   - **A malformed `lastActiveOrg` cookie throws in the usage path — pre-existing.**
     `fetchClaudeUsage` reads the cookie through `ciGetCookie` with no guard, and
     `decodeURIComponent` throws `URIError` on bad percent-encoding, so opening Navigate raises a
     page error. The index survives the same cookie since v12.9 (probe L8, which deliberately does
     not assert page errors because of this one).
   - **What the Safari acceptance did not report stays inferred** in `agent_docs/architecture.md`'s runtime
     matrix: the Safari version and the context bar's label (`(est.)` is expected). The Userscripts version is
     4.8.6 (B0). The usage panel's state and whether a bookmark or a language change survives a reload are PR
     #82's acceptance (DEC-031).
   - **The exact-origin guard: the usage half CLOSED in v12.12 (PR #82); the SSE half OPEN.** `maybeRefreshUsage`
     now requires `https://claude.ai` exactly (gate: `check-usage-state` U12, a look-alike host sends no usage
     request on either transport). The SSE interceptor's install is still gated by `host.includes('claude.ai')`
     alone; out of PR #82's scope. *As found:* covered only the index — found by the close-out audit (2026-10-23),
     pre-existing, inferred from code, not reproduced. The Plan usage panel (`fetchClaudeUsage`) and the SSE
     interceptor's install are gated only by platform detection's `host.includes('claude.ai')`. The header's
     `@include https://*cloudworkstations.dev/*` glob also matches registrable hosts whose name contains
     `claude.ai`. On such a page the usage panel would request the user's plan usage with their session
     (`GM_xmlhttpRequest`, `@connect claude.ai`) and render it into that page, and on Chrome the interceptor
     would patch that page's `fetch`. Fix: apply `ciIsClaudeChat`'s exact-origin check, or an equivalent, at
     both call sites. Security-relevant; take it before new Claude features.
   - **On Safari the SSE interceptor and the SPA history hooks never reach the page — inferred, not
     measured.** Userscripts provides no `unsafeWindow`, so both are installed on the content world's own
     `fetch` / `history`. Expect the context bar to read `(est.)` only. The nine `spa:true` platforms would
     miss route changes that the page makes through `history.pushState`. The 2026-10-23 acceptance did not
     cover this, so it stays inferred. **Claude is `spa: false`: the hooks are never installed there, in any
     browser**, so they explain nothing about Claude on Safari (a wrong inference to the contrary was caught
     on PR #79; TROUBLESHOOTING, "OPEN — Claude's turn-counter dots").
   - **Two spec gaps the owner kept, for a follow-up.** The `unexpected response shape` and `malformed message
     data` reasons carry no `[transport]` tag (spec 2.4). Probe fixture 3 (L3-backoff) asserts only the 60s
     first step, not the 60 → 240 → 960s escalation.
   - **DONE (PR #76): the transport-ladder mutation tooling is in the repo.** `probes/run-ladder-mutants.sh`
     builds the 46 mutants, runs the probe on each against a snapshot, and prints the matrix (TESTING.md has
     the method). Its builder reproduces the session's 46 mutants byte-for-byte. Re-run it when the abort
     follow-up below reworks the LW checks: the builder stops on every mutant whose anchor the rework
     changes, by design.
   - **Abort timed-out fetches instead of capping them — follow-up (owner, 2026-10-22).** v12.9's fetch
     transport passes no `AbortSignal`, so a timed-out request keeps running. The page-wide caps (two
     timed out, six open) and the late-body cancel exist only because of that. The signal was left out on
     an inference that was never measured: that in the Tampermonkey sandbox on Firefox, `fetch` and
     `AbortController` can come from different compartments, so passing a signal could throw. Also, the
     spec defined the transport as exactly the measured call. In Safari's Userscripts content world both
     come from the same realm, so abort is expected to work there (not measured either). Aborting on
     timeout would make the stall cap and the late-body cancel unnecessary. Aborting the previous
     conversation's request when a newer load starts would cover the bursts the open cap guards, so both
     caps could go. Measure first: `fetch(url, {credentials: 'include', signal})` in the Tampermonkey
     sandbox on Firefox and Chrome, and in Userscripts on Safari. Keep the caps as the fallback wherever
     passing a signal throws, and rework the probe's LWb-cap and LWc–LWh around abort.
   - **v12.10 moved four mutant anchors (builder run only; the battery was not run, per the spec).** The index
     adapters needed a per-request origin and headers on both transports (DEC-046), so
     `probes/build-ladder-mutants.js` now stops on **M08** (gm options), **M09** (fetch headers), **M21**
     (fetch's origin guard) and **M34** (fetch drops the query). The other 42 still build. Re-anchor these four
     with the abort follow-up above, which reworks the same code, then re-run the battery and update the matrix.

0e. **Rebuild CI around what it can and cannot show (owner, 2026-10-22).** **Done: PR #95, merged 2026-11-12 as
   `d3f3d16` (DEC-064; Current Status, "Next" item 4): its three steps, and stopgaps 3 and 4 below replaced by the
   container and parallel jobs; `ci-ok` is `main-protection`'s one required check. The automatic re-run for
   runner-capacity failures is logged there, not built.** The owner's read after
   PR #75: the CI checks are outdated. They pass builds that fail in a real browser — v12.8 was green
   in CI while its index failed on Safari — so a green run says nothing about what breaks there. Nothing in the harness has a userscript manager: it inlines the
   script into the page realm with a `GM_xmlhttpRequest` shim (TESTING.md). Not started — scope it as
   its own change. **The next PR, before Grok (the owner, 2026-11-07; Current Status, "Next" item 4):** first split
   the probes into parallel jobs (target: the whole CI run near ~10 minutes; the owner adds the new job names to
   `main`'s required checks), then the flaky tests (`check-ix-jumps` J15, `check-usage-state` U10), then refresh the
   mocks. It replaces the ubuntu jobs' 60-minute cap (stopgap 4, below).
   **Stopgap (v12.17, the owner, 2026-11-01):** the ubuntu jobs' `timeout-minutes` went from 30 to
   40 (they took about 24 minutes on v12.16, and v12.17's probes add about 4–5; measured on PR #92, 29m1s–29m35s
   on run 41388828440); macOS and Windows keep 30. Revisit
   it in the rebuild. Inputs collected on PR #75:
   - **Engine drift.** The workflow installs Playwright at run time (`npm install playwright`). On
     2026-10-22 that meant WebKit build 2370 on CI and 2248 on the owner's Mac, so the "same" suite
     was not measuring the same engine (TROUBLESHOOTING, "OPEN — Local mac WebKit").
   - **Install stalls spend the test budget.** In PR #75's attempt 1, `firefox on ubuntu-latest` spent
     its whole 20-minute `timeout-minutes` inside `npx playwright install --with-deps firefox`. It was
     downloading 51.6 MB of apt packages from the Azure Ubuntu mirror at tens of KB/s, and no test
     ran. The other ubuntu jobs installed in 28–36s (TROUBLESHOOTING has the entry).
   - **The transport-ladder probe adds ~2m20s per ubuntu job** (2m18s chromium, 2m26s webkit). That
     takes those jobs to ~9 min, from ~6.5–7 min on main's last green run (2026-08-06). It is still
     under the cap; the probe is slow because its watchdog scenarios wait out the real 45s fetch and 50s gmxhr timeouts.
     It runs on all three engines on the premise that engines can differ on fetch, promise and
     timer behaviour. Its results have been identical on all three so far, while the workflow's own
     comment still states that variance as fact.
   - **Keeping the "old build fails" proof re-runnable.** Codex raised this in the review pipeline's
     Tier 3 round 5, before PR #75 opened, and it was left as the owner's call. A CI job would run the transport-ladder probe against v12.8
     and expect L1 (the Safari shape) to fail. The cost is that CI gets pinned to a historical
     commit.
   - **Two more flakes, on 2026-10-23.** TESTING.md's Windows Firefox `page.goto … interrupted by another
     navigation` harness flake recurred on PR #75's last commit. The ubuntu install stall recurred on the
     post-merge `main` run, this time on `webkit on ubuntu-latest` (TROUBLESHOOTING). One re-run cleared each.
     They are inputs for the rebuild: the shared `page` object between entries, and installs that count
     against the test budget.
   - **Two more install stalls on PR #76 (2026-10-23), both on `firefox on ubuntu-latest`.** The browser
     installs took 14m12s and 15m35s, so the suite started late and was cut off at the 20-minute cap mid-run,
     with no test failed. The third attempt installed in 20s and went 9/9. That makes four install stalls in
     two days. `main`'s ruleset requires all nine checks and lets nobody bypass them, so a stalled job can
     only be re-run (agent_docs/git-workflow.md).
   - **Stopgap 2 (v12.18, the owner, 2026-11-05): the ubuntu cap went 40 → 50** (`083defa`); macOS and Windows keep
     30. The owner's choice of three ("Raise ubuntu cap to 50"; the others: split the probes into their own jobs,
     which needs the ruleset to require the new job names, or both), after a read-only diagnosis of v12.17's 21–22
     runs (PR #92 and the `8909d92` merge):
     - **No `concurrency` group** in the workflow, so nothing cancels a run for another.
     - **The macOS cancels at 15m01s** in merge run 41871676757 were GitHub never assigning a runner ("not acquired by
       Runner … after multiple attempts"). That is runner capacity, and no YAML setting changes it; re-run the failed
       jobs once the whole run has finished.
     - **webkit/ubuntu hit its 40-minute cap at 40m11s.** "Install browser engine" took 10m54s at 181 kB/s (normally
       4 s): the apt mirror stall again. PR #92's run 41459811313 had the same stall (39.0 min) and passed.
     - **Healthy ubuntu jobs took 27.3–30.3 min** (the suite ~6, the probes ~22). 30.3 + ~11 for a stall leaves ~9
       min of the 50 for growth. v12.18's two new probes took about 4.3–4.6 min per engine in its final local run
       (2 min in the first sweep), so the estimate is about 46 of 50.
     - **The change adds no retries and weakens no check**; either would hide a real failure.
   - **Measured on PR #93 (run 42095450049 on `3ccf84b`, GitHub Actions, 2026-11-05): the 50-minute cap holds an
     install stall of only about 16 minutes.**
     - Healthy ubuntu jobs took 33m18s–33m51s on all three engines; the two new probes account for 4m16s–4m22s.
     - `firefox on ubuntu-latest`'s system packages stalled twice in a row on azure.archive.ubuntu.com: 25m00s at
       32.3 kB/s (the job was cut at 50m19s with every step so far passed), then 16m13s at 43.6 kB/s (that attempt was
       cancelled at minute 40 at the owner's request, projected to end at about the cap). The third attempt installed
       in 18 s and passed in 33m42s.
     - Package lists (7–9 MB/s) and the browser download from Playwright's CDN (3–4 s) were fast every time. A healthy
       install takes 18–40 s.
     - macOS and Windows install no system packages: over the last 25 runs (2026-11-01 to 11-05) their installs took
       0–55 s, except Windows Chromium at a steady 135–262 s, and none stalled. Their jobs take 6–10 of their 30
       minutes, so the owner left them as they are (no step timeout: it would only fail a slow install the cap lets
       pass).
   - **Stopgap 3 (v12.18, the owner, 2026-11-05): the ubuntu install is bounded and retried** (`b48996a`).
     - The owner chose this from four options. The others: Playwright's container image, an apt cache, or log only.
     - `npx playwright install-deps <browser>` gets up to 3 attempts of 4 minutes (GNU `timeout`, which kills the
       process group, apt-get included). After the first, the Azure mirror is dropped from `/etc/apt/apt-mirrors.txt`
       when the runner's mirror list has another (logged).
     - A mirror that stays slow fails that step in about 13 minutes, with an error line, instead of running the job
       into its cap. No test or probe is retried.
     - Simulated on this Mac with stub `npx`/`sudo`, the timeout cut to 2 s, under `bash -eo pipefail` as Actions runs
       it, with GNU `timeout`: two stalls then success (the mirror switched, no orphaned processes), and three stalls
       (exit 1). That found a bug in the first draft: `grep -v … | grep -q` returned 141 under `pipefail`, so the
       switch would have been skipped silently; replaced by one `awk` test. Whether the next mirror is faster from
       GitHub's runners is unmeasured until its first CI run.
     - Still for the rebuild: Playwright's container image (browsers and system packages preinstalled, Playwright
       pinned) removes the apt download and the npm race together, but it changes the whole ubuntu test environment.
     - **Measured: the first measured mirror switch [GitHub Actions, run 42117334465 on `27af348`, `webkit on ubuntu-latest`]:
       attempt 1 on azure.archive.ubuntu.com got about 3 MB of the 114 MB needed in 4 minutes and was cut off; the runner's
       list was azure (priority 1), `https://archive.ubuntu.com` (2), `https://security.ubuntu.com` (3); with azure
       dropped, archive.ubuntu.com served the remaining 111 MB in 36 s (3.1 MB/s). The install took 303 s and the job passed
       in 38.4 min.** So a stall now costs about 5 minutes
       instead of 10–25.
     - **`main`'s first run after the merge** (`ab7ea21`, run 42123189982, 2026-11-05): 9/9 green at 23:14 UTC with no
       stall: ubuntu 32.9 / 34.5 / 34.8 min (installs 16 / 34 / 85 s), macOS 6.2–6.7, Windows 5.9–10.3 (Chromium's
       install 232 s, as always). Every job started 2–3 s after it was created.
   - **Why the ubuntu jobs take ~34 minutes while macOS and Windows take 6–10: the probes, not queueing** [GitHub job
     and step data, read-only, run 42118079878 on `4cdc730`, 2026-11-05; the owner asked]:
     - All nine jobs were created at 22:03:00 and the three ubuntu jobs started 2 s later, with the others (only
       `chromium on macos-latest` waited, 75 s, for a Mac runner).
     - In `chromium on ubuntu-latest` the steps ran back to back: 15 steps from 22:03:03 to 22:23:58, 1,255 s busy,
       0 s between any two steps.
     - Every job runs the same test suite (about 5¾ min). The 16 probe steps run only on ubuntu
       (`if: matrix.os == 'ubuntu-latest'`), one after another, about 27 minutes: `check-feature-gaps` 4m35s, the
       ChatGPT/Perplexity bookmarks 3m53s, `check-context-meter` 3m39s, the index jumps 3m21s, the transport ladder
       2m18s, the Claude turn keys 2m05s, the answer bookmarks 2m01s, and eight smaller ones about 5 min together
       (healthy chromium/ubuntu job on `3ccf84b`).
     - The history: 5m41s–9m47s for every job until July 2026; about 9 min with v12.9's transport-ladder probe; 14,
       then 22 with v12.15's; 23–24 with v12.16's; 27–30 with v12.17's; 33–34 with v12.18's; 46–47 with v12.19's
       (stopgap 4, below).
   - **Recommendation for the rebuild (the owner, 2026-11-05): split the probes into parallel jobs.** Run the probe
     steps as their own jobs (grouped so the longest group is a few minutes) beside the suite jobs, instead of one
     after another inside each ubuntu job. The wall clock then comes near 10 minutes again. The new job names must be
     added to `main`'s required checks in the ruleset (it has no bypass actors), or a PR could merge without them.
     This was option 2 when the owner chose the 50-minute cap; it is logged here for the rebuild, not done. **Since
     2026-11-07 it is the rebuild's first step** (the owner: "target: the whole CI run near ~10 min"; the owner adds
     the new job names to `main`'s required checks).
   - **Stopgap 4 (v12.19, decided by the agent during the build, approved by the owner on 2026-11-07): the ubuntu cap
     went 50 → 60** (`ffdabfb`, Tier 3 round 1; DEC-063, "Review round 1"); macOS and Windows keep 30. 50 was chosen
     in v12.18, before v12.19's own "Run Gemini index probe" step existed; with that step the bounded install's worst
     passing case passed 50. Observed [GitHub Actions; the mock suite, not real-browser evidence]: the ubuntu jobs took
     45m38s–47m08s on `3841805` (run 42400157639) and 46m00s–47m21s on `597ebfe` (run 42407864961), the Gemini index
     step 12m23s–13m04s of it. The owner, 2026-11-07: "The CI cap is a stopgap: the CI rebuild with parallel probe
     jobs is the real fix."
     - **`main`'s first run after the merge** (`b0fee35`, run 42437401493, 2026-11-08, first attempt): 9/9 green
       with no stall: ubuntu 46m10s / 46m45s / 46m50s (installs 19 / 18 / 26 s; the Gemini index step 12m44s–12m58s),
       macOS 6m10s–6m58s, Windows 5m43s–8m31s. The final head `221c02c` before it (run 42428034723): ubuntu
       45m58s–47m08s.
   - **Job durations before v12.18: successful jobs, min / median / max in minutes** [GitHub job and step data,
     read-only, 2026-11-05; v12.17: 21–22 runs, PR #92 and `8909d92`; v12.16: 5 runs]:
     - ubuntu, v12.17: chromium 27.3 / 28.4 / 29.2 (install 0.3, suite 5.7, probes 21.3–22.9); firefox 27.8 / 29.0 /
       30.3; webkit 27.7 / 28.6 / 39.0 (install 0.5 median; 39.0 is the stalled run 41459811313). v12.16: 23.1–24.2.
     - macOS, any engine, no probes: 6.1–7.0 (v12.16: 6.0–7.0).
     - Windows, no probes: chromium 8.4 / 9.6 / 11.4 (install 2.2–4.4); firefox and webkit 5.7–7.0. v12.16: chromium
       9.5–9.8, the others 5.8–6.9.
     - The longest probes are `check-feature-gaps` (about 4.6 min) and the ChatGPT/Perplexity bookmarks (about 4.0).
   - **New input (PR #93, 2026-11-05): the unpinned install failed every job.** Run 42086675512's nine jobs all
     failed in 6–50 s at "Install Playwright" with `ETARGET … No matching version found for playwright-core@1.65.0`:
     npm had published `playwright@1.65.0` (18:28:14Z) before its `playwright-core@1.65.0` (TROUBLESHOOTING). The
     same unpinned `npm install playwright` is behind the engine drift above. Pin the version (and its browsers) in
     the rebuild. **Resolved upstream, not here** (TROUBLESHOOTING): `playwright`'s `latest` tag was back on 1.64.1 by
     19:36Z (run 42095450049 installed 1.64.1's browsers); `playwright-core@1.65.0` was published at 20:17:40Z, and
     `latest` was back on 1.65.0 by 21:09Z. So that run's nine green checks came from two Playwright versions: eight
     jobs on 1.64.1, and `firefox on ubuntu-latest`'s third attempt on 1.65.0 (Firefox 159.0). Pinning removes both
     the race and that drift.

1. ~~**Live-test and fine-tune the provisional bookmark mechanism** (DEC-030).~~ **Done in v12.1**
   — and it went considerably further than fine-tuning: the legacy path is now four channels with a
   proof/inference split, live-verified at 16/16, and fixtured (`Claude (legacy schema-1 bookmarks)`,
   including the uniqueness gate that had zero coverage). Remaining debt in this area: the
   "harvest-bound record renders an ACTIVE flag" assertion is deliberately **not** written — the
   bound row is not reliably mounted when the panel is read, so every available form of it passes
   vacuously. It is recorded in the fixture as test debt, not silently skipped.
2. **Fixture batch, starting with the Summary/Export dead zone.** ~~Mutation testing proved those
   surfaces have **zero test execution**~~ **Dead zone closed in v12.3**: S1–S4/E1–E3 fixtures,
   each of the four mutation targets individually re-verified red against them
   (`ciIndexStamp`, `_sumBuildTimeline`, `_sumScrollToElement`, `_exportFromIndex`).
   Summary-click-after-recycling from the carried-over list is covered by S2. **Still open from
   this item:** the rest of the carried-over batch (localized unmatchable-cluster,
   unmatchable-HEAD, assistant-TAIL, GM-shim backoff classes incl. malformed JSON) — split to a
   follow-up PR for review size; and the recorded debts: `exportBookmarks()` + Tools
   gallery/commands still unexecuted. **The Gemini AI selector re-chain is CLOSED-BY-MEASUREMENT
   for now** (Jul 30, 2026): all 12 live conversations on the test account have text-empty
   response-footers, so the fallback's only over-capture is the "Gemini said" h2 that v12.2
   already strips — no measured data can make an assertion distinguish the selectors (DEC-032:
   unprovable change). Re-opens if a text-bearing footer (e.g. search-grounded sources-list) is
   ever observed; that observation is also what would make it ancestor-gatable.
3. **Retry-After honoring for HTTP 429** — plumb response headers through `ciApiGet` (v12.9
   replaced `ciRequestJSON`). Both transports need it: gmxhr exposes `responseHeaders` as one
   string, fetch exposes `res.headers`.
4. **Reassess, don't build: §4.2 offset cache / §4.3 height learning.** Measure a live repeat
   jump first; if sub-400ms, close as satisfied-by-redesign. One live datapoint already exists
   and it is about **precision, not speed**: a second jump to the same bookmark landed near the
   target rather than exactly on it (`TESTING.md`, "Live observations that no fixture has
   replaced"). Measure landing offset alongside latency.
5. **Peek pane (spec §9)** — show the exchange inline from the index, zero scrolling.
6. **Mock fidelity — generate fixtures from a real payload.** Keep structure (senders,
   `stop_reason`, content-block types, attachment/tool shapes, unrendered entries), replace
   text with same-length placeholders. **Explicit limit:** this captures API structure ONLY.
   It does not model DOM structure — the attachment-chip regression that shipped in v12.0
   lived in the DOM (`[data-testid="user-message"]` absence) and this would not have caught
   it. A DOM-structure capture is a separate, unbuilt piece. Never let "generated from real
   payloads" be read as "models the real site".
7. **Emergent: re-examine it as a Layer 4 platform** (surfaced by Codex review of PR #60,
   2026-07-29). It recycles via Virtuoso and predates the Layer 4 category, so it was never
   audited against what that category now teaches. Open questions, none of them yet measured:
   how much of a *long* Emergent session does passive accumulation actually reach, and **would a
   stepped sweep — which does not exist yet — be affordable there?** (Design question, not a
   validation of existing code; see defect 1 below.) Are Emergent bookmarks keyed to anything
   positional — an accumulated-list index that shifts with collection order would be the same
   identity-vs-position bug v12.1 spent a release recovering from, on a platform nobody has checked.
   Its DOM inspection is also from **Feb 15, 2026**. Investigate before assuming it is fine; it has
   been quietly *unexamined* for months, which is not the same as correct.

   **Two defects are already confirmed by reading the code, no measurement needed** (both found by
   Codex during review of PR #60):

   1. **There is no sweep.** `DOM-REFERENCE.md` claimed a "scroll-through collection ... on panel
      open (250 ms per viewport step)" since v7.7. That code does not exist — every scroll mutation
      in the userscript is Claude's jump machinery or a click handler, there is no stepped loop, it
      is not in `modules/`, and git history shows no removal. **Emergent's coverage is only what the
      user has scrolled past.** Open a long session, click Navigate without scrolling, and you get
      the mounted window: the Claude v12.0 failure mode, unmitigated, on a platform the
      documentation described as handled for five months. This is the "a comment describing
      behaviour is not evidence the behaviour exists" rule, applied to a doc.
   2. **Accumulation dedupes on normalized text.** `_vsAccumulatedKeys` keys on message text, so two
      identical prompts — "continue", "yes", "fix it", routine here — collapse into one Navigate
      entry even where coverage is complete. Virtuoso's `data-index` is read three lines later and
      would key it structurally. Small fix, same identity-by-content family as the bug v12.1 spent
      a release on.

   Neither is measured against a real long Emergent session yet — do that first (DEC-027), because
   the fix depends on whether a sweep is affordable there or Emergent needs something closer to
   Claude's treatment.
8. **Characterize how Claude's virtualizer actually recycles.** The repo asserts both forms and
   neither is a live measurement: `injectBookmarkIcons` guards on recorded identity because "React
   reuses the same DOM node for a different message", while `claude-virtualized.html` models
   destroy-and-rebuild and the suite asserts `isConnected === false`. Both guards should stay
   regardless — the point is that documentation currently states a fact nobody established, and the
   two forms fail differently (wrong-content jump vs silent no-op), so a future diagnosis will be
   misled by whichever half it reads. One live probe settles it: hold a reference to a mounted row,
   scroll far away, and check `isConnected` and `textContent` **before** scrolling back.
9. **Rename the `virtualScroll` platform flag.** It selects the Emergent DOM mitigation, not the
   platform property, so `claude` — the most virtualized platform in the project — is
   `virtualScroll: false`. Anyone grepping it to assess Layer 4 exposure gets the exactly wrong
   answer. Something like `domSweepStrategy` states what it does. Touches 12 platform configs, so
   it needs the full acceptance matrix on both engines despite being a rename.
10. **Debulking.** ~12,700 lines now (v12.9). Known dead code: `ciResolvePathForRow`,
   `ciDataIndexToFullPath`, `ciFullPathToDataIndex`, `_bmLegacyId`; inventory/entity `msgIndex`
   fields with no consumer; `_bmLegacyIdSet`'s two unreachable dedupe guards; two dead test
   config keys making one assertion unreachable. Found by the PR #81 review [code]:
   - the turn counter's compaction state has no writer: `_turnCounter.compactionCount`, `cycleLengths`,
     `predictedCycleLength` and `lastCompactTurn`, plus `_compactionHistory` and `_compactionCount`. Only their
     declarations and `resetTurnCounter()` assign them, so the purple dots and the compaction counts never show;
   - `package.json`'s `"version"` still reads `11.0`. It was last bumped in v11.0, and
     `agent_docs/git-workflow.md`'s bump list does not name it, so either bump it or drop it.
11. ~~**Summary performance on long conversations**~~ — **CLOSED 2026-08-01 by owner decision** (added 2026-07-30; see the CLOSED note in this item's body, and the re-ranking at the top of this file). Do **not** reopen it on the text below, which describes the state as first reported. Live
   finding on the owner's ~147-question conversation (Firefox + Tampermonkey, v12.3): Summary →
   Generate and Tools → Summary export near-freeze the tab (Firefox's "slowing down" banner),
   then complete correctly. Consistent **since v12.0** — which is when the summarizer started
   receiving the whole conversation instead of ~3 mounted turns. Known from code, NOT yet
   measured: `exportSummary` re-runs `generateFullSummary()` from scratch (no memoization — the
   export pays the full analysis price even seconds after the panel generated), and the whole
   pipeline (word-overlap segmentation, topics, key points, entities, inventory) is one
   synchronous main-thread block whose cost scales with total characters. **Measure first**
   (per-phase instrumentation on the live conversation — plan in `TROUBLESHOOTING.md` → the OPEN
   entry), then: small fix (memoize per `ciIndexStamp()` generation, reuse for export, chunk the
   analysis) → **v12.4**; pipeline restructuring → **v13**.
   **Status 2026-07-30: mechanism measured in synthetic contexts** (`probes/`, both engines,
   scaling q=25..200 + a real-payload-scale sensitivity run): the quadratic term is
   `_sumDeduplicatePoints` (O(points²) with per-pair re-tokenization, capped to ≤10 only
   AFTERWARD — 9.1s of an 11.5s Firefox block at ~1MB text), the export double-run is confirmed
   numerically, render is negligible. Full table in the TROUBLESHOOTING OPEN entry.
   **Status 2026-07-31: v12.4 FIX SHIPPED** (owner authorized proceeding on the synthetic
   measurement): dedup stops at the cap (output-identical, verified by byte-identical export
   diff), export reuses the panel's computation keyed by `{ciIndexStamp(),
   provisional-set signature}` (content identity, not count — Tier 3 skeptic). Measured
   before/after (same contexts): boosted generate 11.7s → 2.4s; keyPoints 9.0s → 0.05s;
   export full-re-run → reuse (or one ~2s recompute when a resync re-mints the stamp).
   **Status 2026-07-31 (later): LIVE-CONFIRMED by the owner** (Firefox + Tampermonkey,
   real conversation): banner gone, dedup 1ms/1,135 candidates, export cache HIT at
   11ms. **Residual follow-up lever (v12.5-or-v13 decision for the owner):** generate
   still costs ~7.7–8.5s live — ~93% in the map's segment-merge churn (431
   `subSegments` rebuilds, 3,895 `topicsFromText` extractions over 27.1M chars in ONE
   generate; `mergeExcess` alone 5.2–5.7s). Real vocabulary makes many initial
   segments; every merge re-tokenizes whole segments. Candidate small fix: memoize
   per-message token sets for the map loops (needs the fence-spanning-join edge case
   checked); real restructuring of the merge loops is v13 territory. Live numbers +
   contexts in the TROUBLESHOOTING entry.
   **Status 2026-07-31 (v12.5, SHIPPED — ✅ LIVE-CONFIRMED 2026-08-01, "really fast… roughly
   a second or two"): the residual is
   the churn itself, not the tokenizing.** The rebuild count is an identity
   (`2 × initialSegments − finalSegments`, reproduced exactly at every synthetic
   config), so the live 431 means **≈218 initial segments from ~294 messages**. Nothing
   during construction reads a segment's `children`, yet every commit and every merge
   rebuilt them. v12.5 attaches sub-segments once per SURVIVING segment
   (`_sumAttachSubSegments`, DEC-039) — output-identical, 32/32 fingerprints unchanged.
   Measured at the live-calibrated payload (Firefox, q=147, `VOCAB_MULT=4 PARA_BOOST=3`):
   map **7.6–7.8s → 1.1–1.3s**, rebuilds 521 → 5, `mergeExcess` 3,238ms → ~1ms.
   Neither queued lever was needed: token memoization would have made throwaway work
   cheaper (and carried the fence-spanning-join edge), and merge-loop restructuring
   targets a term that is negligible once the loops stop rebuilding sub-segments.
   **Fidelity note for any future map measurement:** segmentation is driven by DISTINCT
   VOCABULARY (`_sumWordOverlap` divides by `max(|A|,|B|)`), not text volume —
   `PARA_BOOST` is the wrong axis, `VOCAB_MULT` is the right one.
   **CLOSED 2026-08-01 by owner decision — ~1.2s is good enough, and correctness outranks
   the next 700ms.** ("I am fine with 1.2 secs, no need to push further. Making sure our core
   functions and features are useful and functioning is more important to me than making 1.2
   secs into 0.5 secs.") The remaining lever is recorded here so nobody re-derives it:
   of the post-fix 1,144–1,260ms, **827ms is the five surviving `_sumBuildSubSegments`
   calls** — specifically their fragment-absorb loop, which re-extracts topics over
   ever-growing combined text and restarts its scan from index 0 after each absorb; the
   merge loops and the initial scan are ~300ms together. Unlike v12.5, taking that on would
   be a real algorithmic change to a loop whose OUTPUT matters, so it would need the
   fingerprint gate to prove equivalence — which is precisely why it is not worth it at this
   margin. Do not reopen on performance grounds alone; reopen only if a conversation
   materially larger than ~294 messages puts the map back into banner territory.
   **Still expected:** the plain-build live pass (DEC-031) on the v12.5 head — a functional
   check (map renders sub-segments, segment and SUB-segment clicks land, export correct), not
   a measurement. The probe is not needed for it.
12. **The context-window meter: recalibrate the limit, then the estimate — LOW PRIORITY, for later (owner,
   2026-10-23; not in the next-session order).** **Status: step 1 done in v12.16 (DEC-056); the display, "make
   model-dependent limits clear to the user", built in v12.18 (PR #93, merged as `ab7ea21`; DEC-060); step 2 still
   open.** (Before
   v12.16:) The meter still assumes Claude's old ~200–250K window (the
   userscript's `CTX_LIMITS.claude` is `200000`; `docs/CONTEXT-TRACKING.md` → "Context Window Limits
   Reference"), so long conversations read well over 100%.
   - **Step 1: recalibrate to the current limit** — 1M tokens, per the owner. Verify the limit per model and
     plan first rather than hard-coding one number.
   - **Step 2, after that: revisit the token estimation itself**, which has not been very accurate.
   - **Linked: the long-standing "turn counter red while the context bar shows ~19% at ~50 questions"
     mismatch** (CHANGELOG 11.1, which raised the overhead estimate; CHANGELOG 12.0, which traced most of it
     to the virtualized DOM's ~35x undercount that PR #47 only partially addressed). The owner thinks the two
     may share a cause, so check that link during step 2.
   - **v12.16: step 1 done (DEC-056)** — the window comes from the conversation's model (1M / 500K / 200K, from the
     help center), with a labelled 200K fallback. **Logged from v12.16, for step 2:**
     - The turn-counter link was **not** a shared cause [code]: the dots turned red at the 35th question on a fixed
       count of 40 with no token input. **Fixed for Claude in v12.16 at the owner's request** (DEC-056): the dots take
       their colour from the meter. Still open: `predictedCycleLength` and the compaction fields are never written,
       so the "Turn N" badge and the compaction warning never fire; other platforms keep positional colours.
       (v12.18: Gemini's and Perplexity's dots follow their size estimate, and ChatGPT's follow its meter when a plan
       and mode give a window; ChatGPT without a plan, Grok and the other platforms stay positional, DEC-060; the old
       compaction
       fields and the "⚡ N compactions" badge are still unwritten, and `ciCompaction()` is the new source.)
     - On a chat past its window the estimate exceeds it (a `claude-opus-4-7` chat: "~600.1K / 500K", 100%)
       [measured, Chrome, 2026-10-31]: the index counts the whole history, while claude.ai summarizes earlier
       messages near the limit ("automatic context management", the same help article), which the meter cannot see.
       (v12.18 reads each summary: that chat now reads 45%, "~227.3K / 500K", "Summarized 3×".)
     - Path B (Firefox; Safari inferred) never shows "Context nearly full": it calls `_renderCompactionInfo(0)`
       [code].
     - The help center gives no per-model window for the Free plan; the Team plan page still says "200k context
       window" (2026-10-30). The table is the paid-plan one.
   - **Decided 2026-11-01 (owner): keep the per-model table** (it matches the help center: in a chat, 1M for Fable
     5.1, Opus 5.5, Opus 5, Sonnet 5.5, Sonnet 5, Haiku 5.5; 500K for Fable 5, Opus 4.6–4.8, Sonnet 4.6; 200K for any
     other model. Claude Code gives 1M for every listed model, which is where "1M for every chat" came from). Not a
     fix for now.
   - **Planned feature (owner, 2026-11-01): "context meter: make model-dependent limits clear to the user."** Its own
     PR, after the feature-gaps PR (DEC-058). Ideas, design TBD and decided from HTML mockups: a fixed-scale bar with
     limit markers; the model and its limit as text; a notice when the model changes.
     - **First, a measurement, run by the agent live in Chrome:** does the navigator see a mid-chat model change,
       through the conversation's stored `model` or the composer's model picker? Known so far: the stored `model` is
       one per conversation, present on 60 of 60 recent chats, and no message carries one (DEC-056); whether it
       follows a switch is unmeasured. The help center says a change "at any point in a conversation" applies from
       Claude's next response (article 8664678, read 2026-11-01). Switching a model changes the conversation, so the
       run needs the owner's go-ahead for that account action.
     - **Measured 2026-11-04** (a throwaway chat, the owner's OK; Chrome + Tampermonkey, 12.17 `a17413c`'s build; details
       in DOM-REFERENCE → Claude): the stored `model` changes when the next message is sent, not when the picker
       changes; the navigator already follows on that message's refetch (3% → 6%, 1M → 500K, with nothing saying why).
       An unsent switch lives only in the picker (`[data-testid="model-selector-dropdown"]`, "Model: Opus 4.8 High").
       Messages record no model.
   - **Summaries (compaction), researched 2026-11-04, read-only** (DOM-REFERENCE → Claude "Compaction", and each site's
     "Context and summaries"; every claim there with its context):
     - **Claude: detectable from the data the index already has.** `chat_messages[].compaction_summary` marks each
       summary (87 in 39 of 236 chats; 7 of the 8 over-window chats, the eighth one large attachment). No number: the size after a summary is estimable
       (overhead + summary + what follows; e.g. 620K → about 247K by the 2026-11-04 screen, which used a 50K project
       overhead; the meter read ~600.1K, and the count v12.18 builds is ~227K: DOM-REFERENCE, "Compaction"), not
       reported. The page draws a
       persisted "Compacted conversation" pill in that message (DOM, mounted rows only). The stream has a
       `compaction_status` event that `parseSSEEvent` drops (Chrome only; live values unmeasured). This explains the
       "~600.1K / 500K" residual above.
     - **Where Claude summarized:** scattered; by date or by model (the two go together in this data), not by today's
       window (February median 76K; April 200K, May 111K, June 201K;
       two on Opus 5.5 at 323K and 333K). Not a fixed size or a fixed share of today's window, so "distance to the next
       summary" cannot be predicted from these; "context since the last summary" can be shown.
     - **ChatGPT:** no chat summary mechanism in the loaded code (the compaction strings are an agent surface's,
       `localConversation.*`), no marker in 120 conversations. The model is per message (`metadata.model_slug`; 13 of 120
       chats switched). Windows are published per plan and mode (https://chatgpt.com/pricing/, read 2026-11-04: Instant
       27K / 54K / 54K / 128K, Reasoning "Varies" / 256K / 256K / 400K for Free / Go / Plus / Pro); the plan is not in
       the conversation JSON.
     - **Gemini:** nothing found in the loaded code (on-demand modules: partial). **Perplexity:** nothing found; the
       3 threads the Library listed unscrolled (12, 2, 5 entries) are too short to show anything. **Grok:** signed out only; the chat client
       loaded, no summary mechanism, a hard `beyondContextLength` error; redo signed in with the data steps in the Grok
       PR.
     - **Open, would need a real compaction** (a test that writes to the owner's account and uses heavy plan usage;
       not run): when `compaction_summary` first appears on a refetch, whether every summary leaves one, what a failed
       or skipped summary leaves, the stream event's values and order, the live pill's DOM. Not needed for a data-based
       design. The cheapest design, proposed to the owner 2026-11-04 and not given an OK:
       - a new throwaway chat on Opus 3, the smallest window the picker offers (200K, the meter's fallback; its stored
         id unmeasured, and past summaries came at scattered sizes, so the number of turns is a guess);
       - about 400K characters of public-domain text per turn, until "Compacting…" (a code string) shows;
       - a temporary read-only stream logger that a reload removes (Chrome only, where the fetch proxy runs);
       - the conversation JSON refetched after each turn.
       Every turn resends the whole history.
   - **Design decided (owner, 2026-11-04): DEC-060**; options and write-up in `docs/design/context-meter/`.
     - **Baseline for every display:** the change notice (a model switch explained when it happens) and compaction
       awareness (Claude: context counted from the last summary, "summarized N×", a notice on a new summary, Navigate
       "summary" tags and a divider at the last summary point).
     - **Next:** A, the percentage bar with "<model> · <window> window" under it.
     - **Later candidates:** C (window ruler), D (three tiers). **Ideas only:** B, E, F.
     - **Sites without a summary marker (decided 2026-11-05, DEC-060):** ChatGPT, a plan setting (a real percentage
       once set); Gemini and Perplexity, a token estimate with no percentage, dots against a 1M reference, and the
       estimate caption (artboard H). Grok in its own PR.
   - **v12.18 builds this (docs/specs/v12.18-spec.md, Part 1).** Out of its scope, logged here (the spec):
     - The live `compaction_status` stream event (Chrome only; its wire format unmeasured).
     - The pre-send preview from the composer's picker (option E).
     - Displays C (window ruler) and D (three tiers): later candidates.
     - Step 2, recalibrating the token estimate. The Phase 1 replica (DOM-REFERENCE, Claude, "Compaction") is a
       starting point: it reproduces the meter exactly, so a recalibration can be measured against it. One candidate
       for the scatter of summary points, from code only: claude.ai's tool-loading setting changes how often a chat is
       summarized, and tool definitions are part of the 30K/50K overhead the estimate assumes (DOM-REFERENCE,
       "Compaction", Strings).
   - **Choices v12.18 made where the spec was silent, for the owner to confirm in acceptance:** ChatGPT's turn dots
     follow its meter when a percentage shows, and otherwise stay positional as on v12.17 (a 1M scale without the
     caption read all green past every ChatGPT window: the review, 2026-11-05);
     Gemini and Perplexity's meter heading reads "Context size", ChatGPT's "Context window". Path B's 85% "Context
     nearly full" line still never shows (the residual above); the new 95% fallback alert shows on both paths.
   - **v12.18 built (PR #93, merged 2026-11-05 as `ab7ea21`; CHANGELOG 12.18).** Owner acceptance: the consolidated
     pass (DEC-062). **Logged from
     v12.18, not fixed:**
     - **`bf5c0c8` has no gate.** It is Codex round 5's fix: a queued ChatGPT mode notice now explains its own change.
       No check fails without it, because C9 does not exercise the queued Instant → unknown → Thinking sequence.
     - **Codex round 5, WARN 1, judged to be the spec's rule.** A branch switch to a branch with no answer on its
       current node, whose earlier answer was Instant, queues "Thinking → Instant": the window follows the newest
       answer on the path. No gate.
     - **The multi-agent review's F7, judged by 2 of 3 skeptics to be the spec's rule** [code reading, 2026-11-05].
       Going back to a Claude branch that holds more summaries (N 2, then 1, then 2) queues "Claude summarized earlier
       messages at Q#n" for a summary that already existed: `orbCtxTrack()` compares `comp.n > seen.n`, and `seen`
       resets only on a conversation change. The text is true of the branch shown, and the spec's trigger is "When N
       grows on a refetch within the open page". One skeptic called it at most a spec gap, for the owner. No gate; a
       branch switch on a summarized chat is unmeasured live.
     - **Two ChatGPT notice rules with no gate.** The multi-agent review raised F8 and F9 against the first build; its
       skeptics read the tree after Tier 3 round 1's rewrite and found neither there. A plan change that keeps the
       window (Go ↔ Plus) now gives a notice. A plan change and a mode change seen before one draw give one notice
       each, when the mode change moves the window. `check-context-meter.js` sets only Free, Plus and Pro; its plan
       changes (C3, C8: Plus → Pro on Instant) move the window, and no check changes both before a draw.
     - **Codex round 3's items, shown not to be defects of this change** (the review record has the reasoning):
       - Safari's rewrite stamp is set when the write is queued (DEC-050).
       - Two tabs' whole-store read-modify-write can interleave.
       - No notice for an unknown mode while no plan is set: there is no window either side.
     - **Codex round 4, W3 — a static claim that contradicts a measurement; both are recorded.** Codex said a
       live-index mutant could pass F8. On `e47aba2` the measured run of mutant m13 FAILed F8, with the legacy key
       still stored. `cebb015` then made F8 hold the queued read until the switch is logged, so the order is
       deterministic.
     - **Unmeasured:**
       - Whether `compaction_summary` arrives through the `gmxhr` transport exactly as through `fetch`. The Phase 1
         reads used the page's `fetch` and omitted `consistency=strong`, which the navigator's request carries. The
         12.18 live check counted 3 summaries on `ccf551fb` through the
         navigator's own request in Chrome + Tampermonkey, which is consistent with it, but that check did not log
         the transport.
       - Opus 3's stored model id.
       - What claude.ai does when a chat over 500K is switched to a 500K model (not tested, deliberately).
     - **Seen once, not investigated:**
       - A completion `POST` with status 503 in the throwaway chat, which still answered.
       - On `c9270096` with Navigate never opened, `#acn-ctx-pct` had no `data-acn-ctx-*` attributes about 5 s after
         load (12.17; the attributes are probably set only when the meter draws).
     - **Live coverage gaps:**
       - 103 of the owner's 299 ChatGPT conversations returned no `mapping`, and the slug census covers the other 196.
       - Gemini: Phase 1 took `96b519c1…` for a 10-turn chat, but it is v12.17's 32-question chat with its newest 10
         turns loaded (DEC-031, v12.17). Every live check here read it with 10 loaded, so the size dots and the
         estimate on a fully loaded long Gemini chat were not checked live.
       - Perplexity's threads are too short (12, 2, 5) to test size colours.
     - **The live two-node fallback turn** (DEC-061) has not been seen since 2026-11-01. Its gate is on a mock.
     - **A comment that overstates its basis:** the userscript's comment above `GPT_MODE_BY_SLUG` says the other slugs
       had a `thoughts` node "0–5% of the rest", but o3-mini-high (19%) and the answers with no slug (50%) are among
       "the rest". The table is right (o3-mini-high, o1 and o1-preview are Thinking by name); only the comment is
       loose. Not changed, to keep the live-tested build.

**v12.0 Accomplishments (2026-07-26):**
- **API-Backed Conversation Index (DEC-021):** Claude virtualized its message list with recycling — only ~3 of 147 user turns are mounted at any moment (~3% coverage), so `document.querySelectorAll()` stopped being a complete record of the conversation. Navigate, Search, Summary and Export were all operating on a fraction of the data, and Export was silently writing truncated files under an authoritative-looking message count. Fixed by reading Claude's own conversation JSON endpoint via `GM_xmlhttpRequest` and walking the message tree from `current_leaf_message_uuid` to isolate the active branch. This is an ordinary outbound request, not fetch interception — no Firefox cross-compartment exposure (DEC-019/DEC-020).
- **Layer 4: State Breaks (DEC-022):** New platform-risk category. The selectors matched, the script ran, no competing feature shipped — the platform simply withdrew the data from the DOM while still holding it. It is the only failure mode that reports success on a fraction of the data.
- **Claude Selector Refresh:** Live re-inspection found `[data-testid="user-human-turn"]` removed from the turn wrapper, `data-testid="user-message"` relocated onto the inner content node, and `.font-user-message` renamed to `!font-user-message`. Both the user and AI selector chains were surviving on a single link each; the fallback chain had been silently absorbing a Layer 1 break underneath the Layer 4 one.
- **Virtualizing Test Mock:** `tests/mock-pages/claude-virtualized.html` holds 40 turns and mounts 3, genuinely unmounting the rest. Static mocks structurally cannot fail on a Layer 4 break — the suite had been green throughout.
- **Bookmarks Keyed to Message UUIDs (schema 2):** Bookmarks hashed `(text, DOM index)`. Under recycling that index changes as the user scrolls, so bookmarks silently stopped matching their own messages — and the positional fallback resolved to an *unrelated* mounted message and scrolled to it as if correct. The positional fallback is gone; legacy records migrate on sight.
- **Context Tracking Undercount Fixed:** Path A and Path B both measured `innerText` of the scroll container, seeing only the mounted window. The virtual-scroll coverage correction could never help, because `_questions` was rebuilt from live DOM each scan and so `nInDOM / _questions.length` was always exactly 1.0. Now driven from the index, with real thinking-token counts from `content[]` blocks instead of an `[aria-expanded] × 600` heuristic.
- **Org UUID Resolution:** `fetchClaudeUsage()` took `orgs[0]` — a positional guess that returned another organization's usage for multi-org users. Replaced with cookie → `chat`-capability ranking → validate-by-use.

**v11.8 Accomplishments (2026-03-14):**
- **Firefox: Disable Fetch Interception (DEC-020):** `setupClaudeSSEInterceptor()` now returns immediately on Firefox (`typeof exportFunction === 'function'`). The sandbox execution taints `arguments` and return values when proxying `fetch` — even fire-and-forget patterns fail because the sandbox's participation in `_nativeFetch.apply()` creates cross-compartment wrappers that Firefox blocks with `Permission denied to access property "length"`. Context bar falls back to DOM estimation (Path B). SPA history patches remain safe with `exportFunction()` (they return `undefined`). Permanent fix requires the extension transition (WXP) with `world: "MAIN"` content scripts.
- **Turn Dots in Path B:** Added `_renderTurnDots()` call to Path B (Claude without SSE data). Previously missing because Path B was a brief transitional state on Chrome — SSE data arrives quickly and Path A takes over. With Firefox permanently on Path B, the gap was exposed.

**v11.7 (2026-03-14, superseded by v11.8):**
- **Fire-and-Forget Fetch Pattern (failed):** Attempted to preserve SSE interception on Firefox by calling `result.then()` as a side effect and always returning the original `result` Promise. Still failed — sandbox execution taints the pipeline at the `arguments` level regardless of return value handling.

**v11.6 Accomplishments (2026-03-14):**
- **Firefox Black Screen Crash Fix (DEC-019):** Claude's March 13, 2026 Visualizer vendor bundle update called `.bind()` on `fetch` during React initialization. Our sandbox-compartment replacement triggered Firefox's cross-principal security check, crashing the entire page to a black screen. Fix: `exportFunction()` wrapping clones proxy functions into the page's security context. Applied to `fetch` proxy and SPA history patches (`pushState`/`replaceState`). This was the first Layer 3 execution break — platform update crashing the host page, not just degrading our features.

**v11.5 Accomplishments (2026-03-13):**
- **Image Gallery: Graceful Handling for Files-Panel Images (Claude):** Claude's files panel shows all uploads in a flat grid disconnected from conversation turns. Images get `msgIndex: -1` sentinel, gallery label shows "Upload" instead of "Q#1", navigate-to-message button disabled. Prevents scrolling into the hidden files panel.

**v11.4 Accomplishments (2026-03-13):**
- **Image Gallery Fix — Claude + ChatGPT:** Gallery was returning "No images" on both platforms. Two separate root causes found via live DOM inspection:
  - *Claude:* As of March 2026 Claude renders uploaded file thumbnails in a hidden FILES PANEL (`div.w-0`, `opacity-0`) that is completely outside the conversation turn elements. Per-message scoping could never reach them. Fix: `imageSelectorScope:'document'` + new selector `img[src*="/api/"][src*="/files/"]`.
  - *ChatGPT:* Migrated uploaded image hosting from `files.oaiusercontent.com` to `chatgpt.com/backend-api/estuary/content`. The old CDN selector matched nothing. Images remain inside `[data-message-author-role="user"]` elements; only the selector was updated.

**v11.3 Accomplishments (2026-03-12):**
- **Image Gallery Fix — Gemini + Grok:** Gallery returned 0 images despite correct selectors in v11.2. Root cause: per-message `querySelectorAll` scoping missed images that live outside `getUserMessages()` elements. Fix: `imageSelectorScope:'document'` flag added to both platforms; document-wide query with ancestry-based message association. Grok selector also refined to exclude profile picture avatars.

**v11.2 Accomplishments (2026-03-12):**
- **Image Gallery Platform-Specific Selectors:** Added `imageSelector` to Claude, ChatGPT, Grok, Gemini, and Perplexity platform configs. Perplexity marked `null` (explicitly unsupported — attachments are text labels, not `<img>` tags). Firefox/Windows CI timeout fixed (10s → 20s).

**v11.1 Accomplishments (2026-03-12):**
- **Context Bar Accuracy — System Overhead Fix:** `_estimateClaudeOverhead()` returns 30K tokens for standard chats and 50K for Claude Projects. Previously hardcoded at 15K, causing the bar to underreport by 15–35K tokens. Applied to both Path A (exact SSE) and Path B (estimated).

**v11.0 Accomplishments (2026-03-10):**
- **ES5 Compliance Fix:** `const PLATFORMS` → `var PLATFORMS`. The only ES5 violation in the entire ~6,400-line file. Fixed before public release.
- **`useOrbital` Into Registry:** Moved the orbital-vs-legacy decision from a hardcoded 5-item array (`['claude','chatgpt','grok','gemini','perplexity'].indexOf(...)`) into the platform registry as a `useOrbital: true/false` property on each of the 12 platform configs. All platforms now declare their UI tier explicitly; the derivation is `var useOrbital = !!platform.useOrbital`.
- **Dead Code Removed:** Three functions that were defined but never called: `migrateOldSettings()` (old storage key migration, never wired up), `getAllMessagesOrdered()` (superseded by `_sumBuildTimeline()`), `predictNextCycleLength()` (turn counter prediction, never invoked).
- **`window.generateFullSummary` Removed:** Internal function was unnecessarily exposed on the global `window` object. All callers use closure scope within the same IIFE.
- **`data-acn-version` Fixed:** Three zone element attribute sites were hardcoded to `'10.0'` instead of using `ACN_VERSION`. All now reflect the actual version.
- **Startup Log Fixed:** Console banner was hardcoded `v10.7` since the v10.7 release — now uses `ACN_VERSION`.
- **Redundant ternary fixed** in `formatResetTime`: both branches did `new Date(resetsAt)`.
- **Duplicate CSS Removed:** First `.acn-exp-opt` definition in `orbInjectCSS()` was dead (overridden by the second in the same stylesheet).
- **Expanded Test Contract:** Added `data-acn-ui="orbital"|"legacy"` on zone elements and `data-acn-dot="nav|search|bookmarks|summary|tools|settings"` on each orbital dot.
- **Two New Tests (168 → 189 total):** Test 13 verifies each platform gets the correct UI system (orbital vs legacy). Test 14 verifies all 6 orbital dots rendered (orbital platforms only).

**v10.16 Accomplishments (2026-03-10):**
- **Segmentation Cold-Start Fix:** Added a post-merge pass to `_sumBuildConversationMap` that absorbs fragments < 3 messages into their most topically similar neighbor before applying the 5-segment cap. Eliminates the window reset bias where every topic shift caused cascading 1-2 message fragments. A 20-message deep-dive now produces one big block instead of `[1][1][2][15]`. The map reflects actual conversation shape in all patterns: big/small/big, all-random, single-topic.

**v10.15 Accomplishments (2026-03-10):**
- **Proportional Map Alignment:** Replaced marginTop-based spacing with `flex-grow` on both left sub-segments and right snapshot messages, weighted by content line count. `updateSnapshot` uses live `getBoundingClientRect` to align the snapshot zone top with the sub-segment area start. Both sides now fill their rows proportionally — no more clustered sub-segments with empty space below.
- **Hover Highlighting:** Hovering a sub-segment glows its corresponding snapshot messages orange (`acn-snap-highlight`). Hovering a parent block (no sub-segments) highlights all its snapshot messages. Cross-references are built at render time — no DOM queries on hover.
- **Content-Driven Sub-Segmentation:** Raised threshold 0.27 → 0.42. Raised minimum segment size 8 → 12 messages. Added post-merge pass to absorb fragments < 3 messages into their neighbor. Result: topic blocks split only on genuine vocabulary divergence.
- **Segment Merge Cap:** Lowered 10 → 5 top-level segments. Map feels like a summarized overview, not a list.
- **Topic Pills Removed:** Eliminated redundant `.acn-seg-d2-pill` elements from leaf segments — labels alone identify topics without visual noise.
- **Code Quality:** Extracted `_sumMsgLines(text)` helper (line-count formula was inlined 3×) and `_sumAttachHighlight(el, msgEls)` helper (hover loop was duplicated 2×). ResizeObserver cleanup interval tightened from 2000ms → 500ms.

**v10.12 / v10.13 Accomplishments (2026-03-10):**
- **Summary Section Order:** Reordered summary panel sections to Stats → Topics → Conversation Map → Key Points → Code & Files. Map now appears above key points so users see the visual overview first.
- **Map Overflow Fixed:** Removed fixed container height from the D2 bracket map. Segments now use proportional `min-height` (`(seg._lineCount / totalLines) * 600px`) so they expand freely and the panel scrolls to accommodate long conversations. Eliminates segment overlap caused by children/pills overflowing fixed flex slices.
- **Drag Performance:** Orbital zone drag now moves via CSS `transform: translateY()` on every mousemove (GPU-composited, no layout reflow). `orbRender()` fires once on mouseup to finalize dot positions.
- **Userscript Name Permanently Fixed:** Removed version number from `// @name` header. Field is now permanently `AI Conversation Navigator` with no version suffix — prevents Tampermonkey from creating duplicate installs on each update. Version is tracked only in `// @version` and `ACN_VERSION`.
- **Pivot Phrase Narrowed:** Removed bare `pivot` from `PIVOT_PHRASES` regex; added explicit forms `let's pivot` and `pivot to`. Tightened `unrelated` → `unrelated question` and `something else` → `something else entirely` to reduce false positives on technical vocabulary.
- **Snapshot DOM Cap:** Snapshot bars per message capped at 15 lines in both the `_lineCount` accumulator and the snapshot DOM loop, preventing DOM blowups from large code blocks or pasted logs.
- **Sub-Segments Preserved on Merge:** `_sumMergeExcessSegments` now recomputes `children: _sumBuildSubSegments(mergedMsgs)` on the combined message list when two segments are merged, so nested bracket data is never dropped.

**v10.11 Accomplishments (2026-03-10):**
- **Pivot Detection:** User messages containing phrases like "by the way", "switch gears", "new topic", etc. now force a hard segment break in the conversation map, independent of word-overlap score. Bare "pivot" intentionally excluded — only explicit transition forms like "let's pivot" and "pivot to" match, to avoid false positives on technical terms like "pivot table".
- **Sub-Segment Generation:** Added `_sumBuildSubSegments()` — a secondary segmentation pass (threshold 0.27) on segments with 8+ messages that produces nested `children[]` for parent segments. Children are preserved when segments are merged by `_sumMergeExcessSegments` (recomputed on the combined message list).
- **Dynamic Key-Point Cap:** Key points now scale with conversation length: `Math.max(1, Math.min(10, floor(totalMessages/4)))`. Short conversations get 1–3 key points instead of flooding the panel with 10.
- **D2 Nested Bracket Map:** The flat card list is replaced with proportional `[` brackets. Each segment's height scales by total text lines (`flex-grow = ceil(textLength/80)`, capped at 15 lines per message to prevent DOM blowups from large code blocks or pasted logs). Parent brackets show label + meta; child segments indent 10px with thinner 1.5px/0.3-opacity brackets. Topic pills on leaf segments only.
- **Conversation Snapshot Column:** A second column renders each message as tiny text-line bars (accent color for user, gray for AI), capped at 15 lines per message. Appears when panel width ≥ 420px, scales 70–160px wide, live-updated by `ResizeObserver`. Both columns share the same `flex-grow` values for vertical sync.
- **Merge Cap:** `_sumMergeExcessSegments` lowered from 12 → 10 segments max.
- **Drag Performance:** The orbital zone drag now moves the zone via CSS `transform: translateY()` on every mousemove (GPU-composited, no layout reflow) instead of calling `orbRender()` per frame. `orbRender()` fires once on mouse release to finalize dot positions.
- **Userscript Name Fixed:** `// @name` header field (displayed in Tampermonkey's extension list) was stuck at v10.9 through two version bumps. Now aligned with `// @version` and `ACN_VERSION`.

**v10.10 Accomplishments (2026-03-10):**
- **Draggable Orbital Zone:** Click-and-hold anywhere in the orbital toggle zone and drag vertically to reposition the entire button cluster. Uses a 5px movement threshold to distinguish drag from click. Position persists per-platform as a viewport-height ratio via `GM_setValue('acn-zone-positions')` so it adapts across screen sizes. Drag limits calculated from full expanded height in show-all mode. Global drag handlers attached once via `_orbGlobalHandlersAttached` guard — no stacking on SPA reinjection. Stuck drag state cleared on `window blur`. Click-suppression canceller auto-removed after 300ms to prevent swallowing the next real click.
- **Summary Panel Overhaul:** Three sections tightened to reduce noise. (1) Topics: cap reduced from 15 → 8. (2) Key Points: cap reduced from 20 → 10; removed overly broad action patterns (`try`, `run`, `install`, `build`, etc.); removed `actually` from finding patterns; narrowed `because/reason/why` to specific phrasings; minimum sentence length raised from 20 → 40 characters. (3) Conversation Map: replaced fixed 4-message sliding window with content-aware topic-shift segmentation — uses `_sumWordOverlap` (threshold 0.15) against a 4-message context window of the current segment; long deep-dives stay as one block, off-topic tangents split naturally; merge pass caps at 12 segments. Removed `SEGMENT_ICON_MAP` and icon prefixes from segment labels entirely.
- **Documentation Audit:** Fixed stale version numbers, terminology ("sidebar" → "orbital button cluster"), missing features (context window bar, /commands, i18n, plan usage), and privacy section inaccuracies across README, ROADMAP, CLAUDE.md, and agent_docs.

**v10.9 Accomplishments (2026-02-23):**
- **SSE Plumbing Fully Fixed:** v10.8's `unsafeWindow` fix was necessary but not sufficient. Two more bugs found through 10-step live debugging: (1) cross-realm `Uint8Array` — Tampermonkey's sandbox TextDecoder silently returns empty strings for page-realm typed arrays; fixed by copying bytes into sandbox realm with `new Uint8Array(result.value)`. (2) `\r\n` line endings — Claude SSE uses `\r\n`, not `\n`; split regex `/\n\n/` never matched. All plumbing now confirmed working.
- **Dead End Confirmed: No Token Usage in Claude Web SSE.** After fixing all plumbing, `message_start` events parse successfully but contain no `usage` field — no `input_tokens`, no `output_tokens`. Claude's web UI strips this from the SSE stream. It only exists in direct API responses. This is a permanent dead end for exact token tracking from a userscript. Do not re-investigate.
- **Hybrid Context Bar:** Uses `DOM_visible_text/4 + system_overhead(15K) + cumulative_SSE_thinking/4`. Extended thinking text (invisible in DOM, hidden behind collapse toggle) is now captured via `thinking_delta` SSE events and accumulated cumulatively across the entire conversation. Bar never resets — serves as "how close to trouble" indicator. Label shows `(hybrid)` with `~` prefix. Cached across page reloads via GM storage.
- **Claude Gets Turn Dots + Compaction Count:** Claude now shows both the hybrid percentage bar AND the turn dots + compaction count system. Two complementary signals: bar = cumulative usage trend, compaction count = degradation warning. Claude is the only platform with both (non-Claude continues showing turn dots only).
- **Debug Log Cleanup:** All `[ACN-SSE]` diagnostic console.log statements removed.

**v10.8 Accomplishments (2026-02-23):**
- **SSE Interceptor Partially Fixed:** `setupClaudeSSEInterceptor()` now patches `unsafeWindow.fetch` (real page window). This was necessary but not sufficient — two more bugs remained (fixed in v10.9).
- **Claude GM Cache:** Token data persisted per conversation to `GM_setValue('acn_ctx_cache', {...})` keyed by conversation UUID. On reload or SPA navigation to a known conversation, shows `(last known)` label. Cache pruned to 50 most recent conversations by timestamp.
- **Non-Claude: Turn Dots Only:** Removed misleading estimated percentage bar from Path C. DOM estimation can undercount by 15–20× on tool-heavy or search-augmented conversations. Non-Claude platforms now show turn dots with compaction prediction only.
- **Arc Mode Hitzone Geometry Fixed:** `orbUpdateHitzone()` is now mode-aware. Arc mode uses `arcWidth = 177px`. Show-all/wheel use `96px`.
- **Turn Counter SPA Reset:** Added `resetTurnCounter()` helper. Called in SPA navigation handlers. `updateTurnCounter()` also has a shrinkage guard as defensive fallback.

**v10.7.x Accomplishments (2026-02-23):**
- **Bookmarks Panel (fully functional):** Persistent message bookmarking across page reloads and script updates. Stored via `GM_setValue('acn-bookmarks-v1')` — survives script updates, browser restarts, and SPA navigation. Includes bookmark icon injection on all messages, panel list with click-to-scroll, and per-conversation storage.
- **Full Conversation Export:** Walks entire conversation DOM, converts to Markdown with heading structure, downloads as `.md` file. Handles SVG elements in Claude.ai's toolbar (SVGAnimatedString fix).
- **Panel Resize:** Drag panel's left edge to resize between 240–640px. Persists to `localStorage._acnv10.panelWidth`. CSS variable `--acn-panel-w` is the single source of truth for both panel width and zone offset.
- **Chat Input /Command Detection:** Typing `/commandname` in the chat input opens the command palette pre-filtered. Updates live as you type. Closes if text is cleared or no command matches.
- **Image Gallery:** Scans conversation for image attachments, displays in Tools panel with count. Lazy-renders on panel open (no injection-time render).
- **Plan Usage Bar:** Fetches Claude plan utilization (session/weekly/7-day) and displays as progress bars in Navigate panel. Auto-refreshes after generation completes.
- **Summary Auto-Generation:** Summary panel auto-generates content on open if empty.
- **i18n:** Korean language support, with **partial** coverage. **Dot labels and panel headers update live on a language switch; strings that are wired through `i18n()` and built at injection apply after a refresh** — the `languageChanged` toast says so. **Strings that were never wired never change, on any refresh**, and there are a fair number of them (most toasts, several Bookmarks controls); `docs/SETTINGS.md` §"Scope of translation" names them. This line has over-promised twice: it first claimed *all* labels update live (never true — the handler only touches dots and panel headers), then that *everything else* applies after a refresh (also false, for anything unwired). Some surfaces stay English deliberately — `/Commands`, and the preference labels named at the top of ROADMAP 0c, which are distinct from the two missing-behaviour keys recorded below them there.
- **Context Window Estimation — Extended Thinking Correction:** Path B estimation now corrects for Claude's invisible overhead: system prompt (+15K tokens) and extended thinking blocks (count × 600 tokens). Combined with virtual-scroll coverage-ratio correction. See `docs/claude_specific_context_tracking_calculation.md` for full methodology.
- **Hover Stability:** Fingerprint guards on Search (`_searchListFingerprint`) and Bookmarks (`_bmListFingerprint`) panels prevent DOM teardown on MutationObserver cycles. Navigate panel guard was already present.
- **Bookmark Icon Visibility:** Fixed two distinct hover visibility bugs — active icon losing orange on hover (CSS specificity), and non-active icon camouflaging against light backgrounds (wrong hover background color).

**v10.0 Accomplishments (2026-02-22):**
- **Orbital Button System:** Six feature dots (Navigate ✳, Search ⌕, Bookmarks ⚑, Summary Σ, Export ↗, Settings ⚙) in three display modes — show-all, arc, wheel. Scroll wheel rotates arc/wheel focus. Settings persist to localStorage.
- **Dual-System Architecture:** Orbital UI for the 5 primary AI platforms (Claude, ChatGPT, Grok, Gemini, Perplexity). Legacy ghost-notch button for the 7 app-builder platforms.
- **Live Testing Fixes:** isLeftChat button-panel sync across 4 code sites; Bolt.new scrollbarOffset open-state bug; V0 light mode visibility (textColor + toggleBorder); arc mode labels below dot via `data-acn-mode` CSS; panel z-index above orbital dots.
- **Context Window Bar:** DOM walk to scroll container reads full conversation (user + AI) text; CTX_LIMITS per platform; green/amber/red color coding.
- **Font Unification:** `system-ui` stack set on `.acn-zone` root; all children inherit consistently across all 14 platforms.
- **Contract-Based Tests:** `data-acn-role` / `data-acn-*` attributes are the stable test interface — 14 platforms × 12 tests = 168 total at launch (expanded to 189 in v11.0). Tests survive complete UI rewrites as long as the contract attributes are maintained.
- **Full CI Matrix:** GitHub Actions runs Playwright across 3 OSes (ubuntu, macos, windows) × 3 browsers (chromium, firefox, webkit) = 9 checks on every PR.

**v9.4 - v9.6 Accomplishments (historical):**
- **Universal Search (v9.4):** High-performance keyword search across 14 platforms using DOM `TreeWalker`.
- **Trusted Types Security (v9.6):** Refactored UI engine for strict Content Security Policy compliance.
- **Left-Chat Synchronization (v9.6):** Solved panel animation desync for Bolt.new, Lovable, Replit, and V0.

**v8.0 Architecture: Platform Registry**
All platform-specific data is consolidated into a single `PLATFORMS` registry. Adding a new platform requires only one entry in the registry (plus a `@match` URL).

**All platforms working:**
- Claude, ChatGPT, Codex, Grok, Gemini, Perplexity — selectors validated on live sites
- Lovable, Base44 — selectors working correctly on live sites
- Bolt.new — `data-message-id` + `self-end` pattern, excluding subscription warnings
- Replit — `data-cy="user-message"` with homepage guard (skip non-project pages)
- V0 — `data-testid="message"` filtered by `origin-right` + `items-end`
- Emergent — `data-testid^="user-message"` with virtuoso-specific boundary detection and accumulative scanning
- Firebase Studio — cross-origin iframe injection into workspace iframe (`/capra/` path discrimination), `[class*="_isUser_"]` CSS module selectors

**Documentation:**
- `DOM-REFERENCE.md` — real DOM structures of all 14 platforms with selector rationale and debugging history
- `CHANGELOG.md` — detailed technical changelog with root cause analysis for every fix
- `TROUBLESHOOTING.md` — platform-specific diagnostic guides
- `DECISIONS.md` — architectural decision log (DEC-001 through DEC-020)
- `docs/claude_specific_context_tracking_calculation.md` — deep-dive on Claude context window estimation methodology


13. **Per-platform conversation-index adapters — ACTIVE (v12.10, owner 2026-10-23).** Claude virtualized first
    (DEC-021, whose constraints already said to build for per-platform adapters). In October 2026 ChatGPT and
    Perplexity both shipped windowed message lists *and* new markup, so the index is now one seam with an
    adapter per platform (DEC-046; `IX_ADAPTERS` in the userscript).
    - **Done:** Claude (wrapped; the v12.0 index unchanged), ChatGPT and Perplexity (v12.10, PR #78; live
      status: DEC-031).
    - **The owner's Safari results, 2026-10-24** [measured, owner, Safari + Userscripts, v12.14], recorded as
      written:
      - v12.10's owed Safari check, ChatGPT and Perplexity:
        - Question lists: PASS on both (all questions listed).
        - ChatGPT jumps: work, but a far jump sometimes lands near the target (e.g. on answer 14 instead of question
          14); a second click lands exactly.
        - Perplexity jumps: FAIL as a one-click jump. A mid-conversation jump stops partway (from Q12, clicking Q5
          stopped mid-answer 7); it takes 2–3 clicks to arrive. The first question works. Chrome comparison: not
          checked yet (checked later the same day, next item).
        - So DEC-031's v12.10 Safari item: lists PASS; it stays open for the Perplexity jump.
      - **Perplexity jumps, Chrome + Tampermonkey, v12.14** [measured, owner, 2026-10-24], recorded as written: Q1
        always lands in one click. Other jumps almost never do: from the top, clicking Q2 goes to around Q3–Q6, and it
        takes several clicks to arrive. Even a one-click landing often stops slightly above or below the question. So
        part B is not Safari-specific.
      - Bookmarks on ChatGPT and Perplexity (Safari; confirms the logged item below in a real browser):
        - Answers: no flags at all on either site.
        - Questions: labels are on-screen positions (two different questions both read "Q4"; a 16-question thread
          shows only Q1–Q4); a jump to an off-screen question shows "not currently rendered".
    - **Done in v12.15** (PR #88, merged 2026-10-31 as `6baac2e`): part B, jumps that land instantly and verify,
      Perplexity and ChatGPT (DEC-052); part A, ChatGPT and Perplexity bookmarks by the messages' own ids, one store
      key per conversation (DEC-053). Gated on mocks [measured, Playwright page realm, headless] and checked live in
      Chrome + Tampermonkey by the agent (CHANGELOG 12.15); owner acceptance on all three browsers owed (a waiver,
      DEC-031).
    - **Pending:** Grok, untested on all three browsers: its own PR after the CI rebuild, in the owner's order of
      2026-11-07 (ROADMAP, "Current Status"; HANDOFF.md). Gemini: measured in v12.16; it keeps every turn (DEC-057).
      Its bookmarks key to the turn's id since v12.17 (DEC-059), and since v12.19 it has an index adapter of its own,
      reading Gemini's history request (`hNvQHb`), with "Load full history" as the fallback (DEC-063, superseding
      DEC-057's "no adapter").
    - **How to add the next one:** "Porting the Layer 4 response to another platform" below, then one
      `IX_ADAPTERS` entry and a mock that genuinely unmounts (`probes/check-index-adapters.js` has two).
    - **Logged from v12.10, outside its scope:**
      - Bookmarks on ChatGPT and Perplexity are still positional (schema 1, `contentHash(text, idx)` over the
        mounted NodeList), which windowing already breaks (Porting step 4). The ids a migration would key to
        are now in the index: `data-turn-key` (ChatGPT) and `backend_uuid` (Perplexity).
      - Export on these two: the header counts every indexed question, the body only the mounted ones
        (`buildTimeline` keeps element-backed entries), and the DEGRADED stamp is Claude-only (Porting step 6).
      - The Summary map orders mounted messages by the DOM and appends the unmounted questions after them
        (`_sumBuildTimeline`'s non-Claude branch).
      - Search's chronological merge reads `pathIndex`, which adapter questions do not carry (they have
        `ixPosition`), so question hits and answer hits are not interleaved by position (Tier 3, PR #78).
      - Perplexity's edit detection compares the API's raw `query_str` with the rendered bubble through
        `_normalizeCompareFull`, so it is a MATCH, not an identity: an edit that changes only markdown
        punctuation (`array[x]` → `arrayx`) is not seen as an edit. Exact comparison was tried and rejects
        every formatted prompt instead. Accepted limit (Tier 3 post-fix round 3, PR #78); an id in the DOM
        would remove it, and none was found there.
      - ChatGPT's assistant selectors (`getAIMessages`) are the February 2026 ones and were not re-measured; if
        they match nothing on the new shell, Summary, Export and Search see no answers there.
      - The Perplexity jump releases the scroller's stick-to-bottom pin with a synthetic wheel event. Measured
        in Chrome's page realm only; in Firefox's Tampermonkey sandbox the event crosses realms (owner
        acceptance). Since 2026-10-24 the Perplexity jump is known to stop partway on Safari (above). Whether this
        is related is not known [unmeasured].
      - **Answer bookmarks on ChatGPT and Perplexity** (logged 2026-10-24, from the Claude answer-bookmark PR;
        confirmed in Safari the same day, above; v12.15 part A):
        the same class of problem as Claude's, and worse. Questions and answers alike key to a position, with
        no uuid route and no index jump [code]. ChatGPT's answers may get no flags at all, since its answer
        selectors were not re-measured since February [inferred]. Both payloads carry ids a fix could key to: the
        ChatGPT adapter fetches the assistant node ids and drops them; Perplexity's entries carry `backend_uuid`,
        which covers a question and its answer [code]. Perplexity's `getAIMessages` uses `[class*="prose"]`, which may
        match nested nodes and so double or misplace answer flags [inferred, unmeasured]. *Measured 2026-10-24 and
        built in v12.15, part A (above).*
    - **Logged from v12.15, outside its scope** (parts B and A; the reviews' and implementers' residuals):
      - Short Perplexity threads (≤1.5 screens, no scroll container): Q1 gets the "no-container" toast, and the pin
        reverts a mounted target's glide [measured, Playwright page realm, chromium, v12.14, 1 run; v12.15 keeps
        v12.14's path when there is no container, code].
      - `getAIMessages`' other readers (Search, Summary, Export) are still document-wide on these sites: on ChatGPT
        its selectors match 0 nodes, on Perplexity 22, 19 nested [measured live, Chrome + Tampermonkey page realm,
        v12.14, 2026-10-24]; only bookmarks were moved off it.
      - `ixJump` has no hidden-tab guard and no wall-clock cap; Claude's jump has both [code].
      - Claude's jump callbacks and the legacy nav handler still end with an unchecked smooth glide [code]. *Measured
        2026-10-25:* Claude does resize during it, and a jump to the latest question from the top (mounted at every
        scroll position, so the fast path's glide) ends at the bottom, past it, on 12.15 and on v12.14 alike [measured
        live, Chrome + Tampermonkey]: TROUBLESHOOTING, the Claude latest-question entry (FIXED IN v12.16). *Fixed in v12.16 part A
        (DEC-055, `365d825`).* The settle loop's callbacks, Summary's mounted path and the gallery still glide
        unchecked (item 14, logged from v12.16).
      - `orbScrollToMessage` has no `releaseScroll` [code].
      - B6: with fewer entries mounted than the live 5–8 (2–3) and an empty question slot, jumps fail on v12.14, on
        the part B build and on its bounded-wait prototype alike [measured, Playwright page realm, chromium, 1 run];
        outside the live mount count, so unlikely live [inferred].
      - A-N1: a Perplexity flag that can never get a key (no `backend_uuid`, or text never matching `query_str`)
        asks for a full refetch on every click, under the 15 s cooldown, and its toast says "not in the index yet"
        [code; not measured].
      - A-N2: a multimodal ChatGPT answer (an image) is not in `answerOf` (text answers only), so its bookmark reads
        "Answer to Q#?", then "A#?" for good, and jumps only while mounted [code; inferred: the DOM ids of image
        answers are unknown].
      - A-N3: `ixGptAnswerIn`'s preference for the answer unit the index names is unguarded by any check; more than
        one `:assistant` unit per turn is unmeasured live [measured, mutant R12 survives, chromium].
      - With no `[data-workflow-entry]` mounted, Perplexity draws no flags [measured, Playwright page realm, chromium,
        1 run]; whether the latest entry's question slot is always mounted live is unmeasured.
      - Gate gaps in `check-ix-jumps`: the near filter's one-viewport margin (mutant R3) and the px choice of the
        fallback entry (F2) survive every check; the lost → re-arrive path is pinned by J9 alone [measured,
        chromium, 1 run each].
      - **From the live check before the PR** (Chrome + Tampermonkey, the owner's profile, 2026-10-25):
        - A Perplexity answer's bookmark preview begins with "Finished": the status label Perplexity puts inside
          `[data-workflow-final-text]` [measured live].
        - On `2ef0d80`, four "index out of sync … refetching" lines and nine thread loads in about one second,
          despite the 15 s cooldown; unexplained, not reproduced on the mock or on the fixed build (TROUBLESHOOTING,
          the ChatGPT and Perplexity entry).
        - The Perplexity text key fixes the adapter's four compares only. `ixJump`'s text fallback and
          `_bmIxProveLegacy` still compare with `_normalizeCompareFull` / `_normalizeCompare`, so on a question
          whose bubble renders its markdown they find no match (the fallback is moot once `locate` matches; a legacy
          record there reads "Q#?") [code].
        - A rendering the text key does not model reads as stale, as before v12.15: math typeset by KaTeX, say, a
          table written without leading pipes (the key handles rows that start with `|`, the shape measured live), or
          intraword italics such as `a*b*c` (single-marker emphasis is dropped only where it opens after a start,
          space or punctuation, so that "2*3*4" keeps its stars) [inferred; not measured].
    - **Logged from v12.19** (not fixed; out of its spec or below its bar; DEC-063):
      - **Out of scope, by the owner's spec** (2026-11-05):
        - Grok (its own PR, after the CI rebuild: the owner's order of 2026-11-07, Current Status, "Next").
        - Gem and `/u/N/` adapters: those paths get no index and show the fallback; they are logged once as
          "unmeasured" (no such link was in the owner's account in Phase 1: 29 of 29 links on the page were
          `/app/<id>`, counted document-wide with `a[href*="/app/"]`, not in the sidebar alone).
        - How long `at` stays valid: measure opportunistically, never build on it. Phase 1 (Chrome page realm): a
          second tab's token was accepted in the first, and the first's still after the second was issued.
        - Streaming-turn edge cases beyond "the refresh merges by id".
        - Shrinking the payload: no flag shrank it in Phase 1 (five variants; the heavy slot stayed 515K on the newest
          turn).
      - **ChatGPT's own paging status** (the v12.17 UX item): Gemini's jumps show "Loading earlier messages…" since
        v12.19; ChatGPT's history-page jumps (`pagesAtTop`, v12.17) still wait without one.
      - **Residuals** [code reading unless marked]:
        - The gallery's labels while the index is ready count the loaded turns, while Navigate shows the chat's
          number.
        - A bookmark record saved from a flag drawn by the other path (the `_bmGm*` path vs the adapter's) stores that
          path's Navigate index as `msgIndex`. No code reads it for keyed records.
        - The banner flips degraded → loading → degraded on each retry after a failure, as on ChatGPT, and Navigate's
          list is rebuilt twice per retry, which v12.18 never did. The bookmark labels and the note do not flip.
        - A just-sent question bookmarked while the index is ready reads "Q#?" until the newest-page refresh lands,
          as on ChatGPT since v12.15. The spec's "never Q#?" is about the degraded and absent states.
        - The live refresh count per sent message is unmeasured. Since `cf91e23` the bound is its id's refresh, one
          more when its answer settles, and one per `IX_SETTLE_MS` pause mid-stream; since review round 1 also one
          more when a refresh caught the answer mid-write (A5) and a full read with a strike when a refresh left the
          sent turn out past the 30 s grace (A4); at most one per ~16 s (K8, corrected). In the mock it is 2 reads for
          an answer written over 35 s (I11d), 2 for one caught mid-write (I11g).
        - Refreshes that SUCCEED have no count bound in a chat visit: the cooldown bounds their rate (one per ~16 s at
          most) and the once-per-signature rule stops one signature from repeating, but a latest answer whose
          rendered length keeps changing settles again after each pause, so it is refreshed once per pause for as long
          as that lasts (read from the code; unmeasured live; no mock knob makes an answer oscillate). At `a85ab2f` the
          100-request per-visit backstop capped it; since review round 1 a good load resets that count (A2).
        - M2's far half is gated by outcome only (I21b): a build that sent a mounted far target through ixJump would
          pass it too. Only I21 (the near glide) can catch M2 skipped. A path discriminator is the owner's call.
        - Network errors are strikes since review round 1 (A8): five failed loads in a chat visit (about 65 s offline,
          one per ~16 s; I26, in the mock) stop its loads until a reload or a reopen, even once the network is back.
          The DOM list, the note and "Load full history" stay.
        - A signed-out `/app/<id>` page shows the degraded banner "no page token in the page (signed out?)" where
          v12.18 showed none (a failure shown, never a silent one). The v12.18 list, labels and note are unchanged
          underneath.
        - The calls backstop's cap itself (100 requests since the visit's last load that succeeded) and `ciFetchGet`'s
          open/stall-cap refusal (transient, strike-free) are gated by code reading only; I25 gates that a good load
          resets the count. The strikes are gated on every run by I22 (timeouts), I26 (network errors), I27 (a refresh
          with the strikes spent sends nothing and drops the index) and I28 (a superseded load's failure is none); the
          mismatch strike cap runs only with `--slow` (I6s, 330 s). That a superseded 400 neither re-reads nor
          clears the token is gated by code reading only: in the mock a build without it sends the same requests.
        - The button stays hidden during the index's first load (the "Loading full conversation history" banner
          shows then).
        - `check-ix-jumps` J15's known timing race (TROUBLESHOOTING, OPEN then) can still turn a run red. (Fixed since,
          in the CI rebuild, `c5abeea`.)
        - Logged from review round 1 (not fixed; the review's reading of the code unless marked):
          - An edited question that keeps its turn id reads as a self-check mismatch each time: a strike and a full
            read. Five edits in one chat visit stop the index for the visit (the DOM list, the note and the button
            stay). How live Gemini edits a question (in place, or as a new turn) is unmeasured.
          - With the index ready, an old position-based Gemini bookmark (from before v12.17) is proved by comparing
            the page's question text with the read's, so a multi-line question never matches and the record stays
            unbound.
          - `ciFetchGet`'s cap refusal (transient, nothing sent) resets the permanent backoff earlier timeouts built
            up, so the next permanent failure backs off from 60 s again.
          - The mock answers every size-100 read in 400 ms, Phase 1's small-chat figure; the one size-100
            measurement is 6.2 s for 32 turns (Chrome page realm), so the gates' real-time windows run against reads
            about 15x faster than that chat's.
        - Logged after review round 1 (2026-11-07; not fixed, bounded):
          - **NOTE N1** (the milestone's Tiers 1–2 on `3841805`, in `reviews/review-2026-11-07-v12.19.md`; unmeasured
            live): since A4 a turn newer than the index is a mismatch after the 30 s grace. If live Gemini gives a
            sent turn its 16-hex id on the page before the newest page lists it, and the answer streams for more than
            about 30 s, the self-check strikes mid-stream: a transient degraded banner and a full read, up to 5 per
            chat visit. Suggested as a live check for the acceptance pass (a long answer right after a send); adding
            the step is the owner's call.
          - **NOTE N2** (same record): A5 compares the answer's shown and held lengths, so if live rendering always
            differs in length from the markdown (code-block labels, chips), every refresh costs one more newest-page
            read per signature. Bounded by `actedSig`.
          - **The timeout risk** [inferred from one live reading]: after the A/B, the 32-turn read of `96b519c1` took
            29.4 s for 3.11 MB on the wire (about 0.1 MB/s) on a mobile hotspot [Chrome + Tampermonkey 5.5.1, the
            agent's check, Resource Timing, 2026-11-07], below the 0.25 MB/s at which the timeout comment estimates a
            100-turn read crosses 45 s. On such a link a chat with much more rich content than `96b519c1` would
            likely pass 45 s: a permanent failure, a strike, the degraded banner and the button. Bounded by the 5
            strikes. Why that read was slow is unmeasured (TROUBLESHOOTING, the v12.19 hotspot entry).
          - **An image-only prompt's DOM is unmeasured.** The mock's `noQuestion` knob (`c98b2d5`, gate I12m) is a
            model of it: an empty question in the read and an empty question line on the page.
          - **ChatGPT and Perplexity:** whether an answer whose turn has no textual question is unreachable there too
            (toasted, never paged in, as Gemini's was until `c98b2d5`) is unknown. `c98b2d5` is Gemini-only; v12.15's
            A-N2 (an image answer is not in ChatGPT's `answerOf`) is the nearest logged case.
      - **Unmeasured live**, owed to the live check or acceptance:
        - the parse time and heap on `96b519c1` beyond two readings [Chrome + Tampermonkey 5.5.1, visible tab, the
          agent's checks]: `dde0b1a` before the hotspot (`netMs=6047 parseMs=153`, heapMB 189.7>254.2>254.2) and
          `3841805` on it (`netMs=10059 parseMs=133`, heapMB 76.8>183.2>183.2), plus one Resource Timing reading after
          the A/B (29,395 ms for 3,114,652 B). The third `measure` reading was never taken, and the heap is Chrome's
          coarse `performance.memory`;
        - whether `gmIxOwn`'s copy is needed against V8 sliced strings: still undecided, since nobody analysed the
          heap figures;
        - the live paging trigger (what makes Gemini load a page);
        - Firefox's and Safari's paging timings;
        - chats over 100 turns and the server's largest page above 32;
        - whether live Gemini inserts a page in a hidden tab;
        - the self-check on questions with markdown, code, attachments, an edit or a collapsed long text. Any of
          these would degrade visibly, at a cost of up to 5 full reads per chat visit.
      - A pre-existing hazard found while building, not this PR's: on ChatGPT and Perplexity, `ixAfterLoad(false)`'s
        retry rescan can be dropped by `_ciScheduleRescan`'s single timer when a sooner rescan is pending, so the
        retry waits for a mutation (Gemini's self-check path replaces the pending timer).
    - **Logged from v12.16** (not fixed; out of its spec):
      - **Gemini bookmarks by the turn's id** — **done in v12.17 (DEC-059).** Each turn has a stable 16-hex id (`div.conversation-container#…`, the
        same across two reloads; DOM-REFERENCE, Gemini), but bookmarks there are still `contentHash(text, position
        among loaded turns)`, and the position shifts by 10 whenever an older page loads above [code + measured
        paging]. Keying them to the id needs a migration of existing records, so it is not small.
      - **Gemini: an automatic "load the full history" action** (scrolls the page for the user until the start is
        loaded): proposed to the owner, not built. **Now the next PR (the owner, 2026-11-05):** "Gemini's full
        question list on open", with this as the fallback (a "Load full history" button) if reading Gemini's own
        history request is too fragile (Current Status, "Next"). **Built in v12.19** as the fallback beside the
        index (DEC-063).
      - **Gemini: Navigate catches up with a history load about 5 s late** [measured, Chrome, 2026-10-31]: the scan
        waits for Gemini's DOM to go quiet (the 500 ms debounce restarts on each mutation).
      - **Export and Summary drop unmounted questions on ChatGPT and Perplexity** — **done in v12.17 (DEC-059)** [code]: `buildTimeline` keeps only
        `q.element` entries, and the adapters leave every unmounted one null, while the "Exporting N messages" toast
        counts them. Found reading the code at 82d3a3c; live effect unmeasured.

14. **Claude markup follow-ups — part C of v12.15 (owner, 2026-10-24).** First planned as a third PR of its own after
    the answer-bookmark PR (v12.14); now one of v12.15's three parts (Current Status). **Done in v12.15** (PR #88,
    merged 2026-10-31 as `6baac2e`): rows identified by their `data-turn-key` (DEC-054), which addresses the
    question-side refetch, the dead regenerate and late-answer detection and the question-identity risk below. Gated
    on mocks; the refetch checked live in Chrome by the agent; owner acceptance owed (a waiver, DEC-031).
    Claude's October 2026 markup broke two assumptions the staleness check rests on (TROUBLESHOOTING has both):
    - **The question-side refetch:** a multi-block question's rendered text never equals its payload, so each
      distinct set of mismatching mounted questions re-downloads the conversation once per page load (and again if
      the user scrolled away during its download). With it: the question-identity risk (a mismatch inside a
      question's first 200 characters costs it its uuid). The options considered so far, the measurement method and
      its traps: TROUBLESHOOTING, the question-side entry (fixed in v12.15 on mocks).
    - **Dead regenerate and late-answer detection:** the answer branches never see an answer any more.
    - **Logged from v12.14, outside its scope.** The owner approved the list as it stood before the code
      (2026-10-24, "The logged-not-fixed list is approved as is"): the project-link mix-up in Search, the gallery and
      Export; Search's own `A#`; Export's ⚑; a host stripping a flag; a regenerate before the resync; and the third
      PR's items. The items marked "(added later)" came afterwards, from review and measurement, and are logged under
      the same rule (log, don't fix out of scope).
      - The project-link mix-up in `getAIMessages`' other readers: Search, the Summary's DOM path, the image
        gallery, Export's DOM path and `ciFindScrollContainer`'s fallback still see the hidden link in a project
        chat [code]. (The Summary's DOM path and `ciFindScrollContainer` were added later.)
      - Search numbers answers with its own `A#` count, not "Answer to Q#n" [code].
      - Export's DOM path keeps the ⚑ glyph (`isUIChrome` does not skip `[data-acn-bookmark]`) [code].
      - The flag guard checks our attribute, not the flag: if the page removes the flag but keeps the element, the
        flag never comes back [code].
      - (added later) A question flag's click acts for the identity it was drawn with; if Claude recycles the node
        to another question before the next scan, a click in that half second acts on the old one [code]. v12.14
        checks this for answers only (DEC-051).
      - A regenerate before the resync gives the new answer the old answer's uuid; it then reads "A#?" (DEC-051).
      - On an answer taller than the window, the flag shows only while the answer's top edge is on screen: hovering
        an answer that filled the window showed nothing, its flag 167 px above it [measured, Chrome page realm,
        2026-10-24]. Not a defect the owner reported (their re-test found every flag on hover); recorded for a
        placement decision. (added later)
        - **The proposal so far:** a zero-height sticky holder at the start of the answer, so the layout does not
          change. The flag stays out of every text read, and questions are unchanged.
        - **Checked first** [measured, Chrome + Tampermonkey, v12.13, visible tab]: no ancestor within 8 levels of
          the flag has non-visible overflow, a `clip-path` or `contain`; the answer node is `position: relative`; the
          flag has `z-index` 10. The placement in code is `position: absolute; top: 4px; right: 4px`, shown only on
          hover.
        - **Still to check:** whether Claude's header covers a sticky flag.
      - (added later) **Nested or duplicate flag nodes never heal** [code]:
        - `inject` removes only the first descendant `[data-acn-bookmark]`, writes the new id into
          `data-acn-bookmarked`, then calls `createBookmarkIcon`.
        - `createBookmarkIcon` returns early when any descendant icon exists.
        - So with nested elements, or a leftover icon, the stale outer icon keeps its old click handler (old id,
          `msgIndex`, legacy ids). The guard then reports the element as up to date, and the inner element's icon
          stays gone.
      - (added later) **Off Claude answers, questions and answers share one hash namespace** [code]. `_bmFlagMatches`
        checks `entityType` only for a Claude answer on a row. Question flags, and every flag off Claude, match any
        record with the same `contentHash` or legacy hash, whatever its type.
      - (added later) **`injectBookmarkIcons` runs without a try/catch** from the scan paths (the index branch, the
        DOM fallback and `ixScan`) [code]. A throw in its answer loop would skip the remaining answers and
        `orbOnScanComplete` on every scan. Question flags, made first, would survive. Not observed.
      - (added later) **A legacy hash match in the jump** calls `_bmCommitLegacyUpgrade(bookmark, lUuid, true)`. That
        sets `boundBy: 'proof'`, also on v12.x records that carry a `pendingHash`, and does not clear their `pending*`
        fields [code; pre-existing].
      - (added later) **A just-sent prompt repeating an older question** anchors to the OLD entry and resets the
        other anchors, until the next refetch (pre-existing; reproduced in node; DEC-051 residuals). v12.14 keeps
        route B from using it. Its effect on route A and question jumps was not analysed.
      - (added later) **Mounted jumps ignore reduced motion:** the index-bridge jump honours it, but
        `orbScrollToMessage` always scrolls with `behavior: 'smooth'` [code].
      - (added later) **Comments that disagree with the code** in the bookmark path (from the read-only path map at
        v12.12; check each against the current code before acting):
        - route 3b's comment says it accepts only an unmatchable or markdown-skewed target; the code has no such
          condition;
        - `contentHash(text, msgIndex)` in the schema-1 comment: on Claude the ordinal is -1;
        - "the text map is deliberately first-wins": duplicates are poisoned;
        - the legacy migrator "exits immediately when no un-uuid'd records remain": it is memoized, and stays
          active for records bound by inference;
        - "migrated on sight": that needs `ciUuidForText`, which never resolves off Claude;
        - "non-indexed fallback": ChatGPT and Perplexity are indexed yet still positional;
        - "Printed once per PAGE LOAD": the flag resets on every conversation switch;
        - `probes/check-answer-bookmarks.js` says "a gate run runs all five"; there are six runs.
      - (added later) **Bookmark test gaps** (the read-only path map, v12.12):
        - no bookmark assertions on ChatGPT's and Perplexity's windowed mocks, or the other 11 platforms;
        - nothing tests toggle-off, Clear all, export or the jump outside Claude;
        - nothing tests a conversation switch, a message still streaming, an edited or regenerated message, an
          attachment-only turn, the legacy-mode platforms, or identical question and answer text.

        v12.14's probe covers Claude answers only.
      - (added later) **v12.14's own test debt:** the fixes with no check that fails without them, and the gaps in
        its label and refresh checks (DEC-051, Gates).
    - **Found by v12.15's live check, pre-existing:** a jump to the latest question from the top (Navigate or its
      bookmark) ends at the bottom, past it, on 12.15 and on v12.14 [measured live, Chrome + Tampermonkey,
      2026-10-25]. TROUBLESHOOTING has the entry; a likely fix is `ixLandOn`-style instant writes for a far mounted
      target. *Fixed in v12.16 part A (DEC-055, `365d825`).* The settle loop's callbacks, Summary's mounted path and
      the gallery still glide unchecked (logged below).
    - **Logged from v12.15, part C, outside its scope** (DEC-054's residuals):
      - C-O1: if a regenerate changes the row's key only when the stream ends (live fact L3, unmeasured), a bookmark
        made mid-stream keeps the superseded uuid and reads "A#?" after the resync; v12.14 does the same [measured,
        Playwright page realm, chromium, 1 run]. `data-perf-row-streaming="true"` could withhold a persisted identity.
      - C-O2: unbound Claude question records read "Q#1", because their `msgIndex` 0 is the mounted-window ordinal;
        v12.14 too [measured, Playwright page realm, chromium]. Part A's "Q#?" rule could apply.
      - New with the kept-key edit fix (C-R1): a renderer that changes a question's text after it first mounts (a late
        code label or Copy button, a collapse) looks like an edit: one consumed refetch, and no id identity for that
        row for the rest of the conversation [inferred; the mock renders synchronously, live timing unmeasured].
      - `ciDeriveRowOffset` is dead code [code] (item 10).
      - The first refetch after a load has no cooldown: `_ciLastRefetchAt` starts at 0 [code].
      - Gate gaps in `check-claude-turnkeys`: the sender check in `ciRowIdPath` (MB), the id signature's scheduled
        1.5 s rescan (MD) and `_ciQuestionPathNow`'s id-keyed memo (MF) survive every check [measured, chromium,
        1 run each].
    - **Logged from v12.15's integrated review** (`reviews/review-2026-10-25-v12.15.md`, Tier 3; all [code] unless
      noted):
      - `ixJump`'s text fallback has no index-generation check (unchanged v12.14 code).
      - A Perplexity attachment-only answer (q = −1) jumps only while mounted, with an honest toast otherwise.
      - `_bmIxWaiting` keeps answered keys; its growth is bounded by the clicks made.
      - `check-claude-turnkeys` asserts page errors in S1 only.
      - `_ciKeyTextEdited` takes its baseline from the row's first observation, so an edit made before the row's
        first scan becomes the baseline. It depends on live fact L4 (does an edit keep the row's key), unmeasured;
        the owner's optional edit step at acceptance would measure it.
      - No check covers a keyless request kept through a refresh already in flight (`wantKeyless` with
        `keep = true`), and none times a user scroll inside the answer jump's 350 ms retry.
      - The round-5 fixes had no Tier 3 round after them (the cap); they go to the PR's GitHub Codex review.
    - **Logged from v12.18** (not fixed; out of its spec):
      - **Literal non-ASCII in 31 code lines, all older than v12.18.** A Python sweep of the userscript's non-comment
        lines (trailing `//` comments stripped) found 50 on the working tree at 2026-11-05 06:04 UTC: 19 were new, and
        v12.18 escaped them. Re-run at HEAD (the userscript unchanged since `64b54a8`) it found 31, each byte-identical
        to a line of `8909d92` (v12.17). They break conventions.md's `\uXXXX` rule:
        - toasts: "That message is not currently rendered — scroll toward it and try again" ×8, "Summary is out of
          date — regenerate it to jump" ×2 and "Export failed — see console" ×2;
        - the "Q#…" and answer-label loading placeholders;
        - Navigate's empty-state text;
        - three export lines, a "—" placeholder, and console messages.
    - **Logged from v12.17** (not fixed unless marked done; out of its spec):
      - **A ChatGPT answer bookmark on a "fallback" turn is labelled "A#?"** — **done in v12.17** (the owner pulled it
        into the PR; `_bmIxCanon`, gate C7) [measured, Chrome, 2026-11-01]: a turn with
        two shown text nodes can render the first as a turn of its own with no question (`data-turn-key=
        "fallback-turn-0"`, Q45 of a 49-question chat). That unit names the first node's id, while the index keys the
        answer by the turn's last; a flag drawn there saves under an id the index does not list as an answer. Search
        maps such a unit to its answer (`_ix.answerIdOf`); bookmarks do not (v12.15's path). **Re-measured 2026-11-05**
        [Chrome + Tampermonkey 12.17, the owner's profile, the same chat]: Q45's turn now has one shown text node, so
        the fallback unit names the index's key and the case did not reproduce (DOM-REFERENCE keeps both). v12.18's
        gate for it is on a mock (DEC-061).
      - **Claude's bookmark jumps still end in an unchecked glide** after the settle loop (`_bmJumpToAnswer`, and
        `orbScrollToBookmark`'s uuid path) — **done in v12.17** (pulled in by the owner; `ciLandSettled`, gate L6).
      - **The last answer's bookmark on Claude, from the top, measures 218 px short on v12.16 and v12.17 alike** [Playwright,
        page realm, `check-feature-gaps`'s former L4]: it is mounted from the top and lands through v12.16's
        `ciLandFar` (unchanged here), and the probe's row measure and the landing's target disagree by the row's
        top part. Not measured live; either the measure or the landed element is wrong.
      - **A ChatGPT answer can be bookmarked twice under its two keys** (Tier 3 round 2): a tab whose index has not
        loaded saves a "fallback" unit's raw node id, an indexed tab the answer's key. Both records persist and show
        as one answer; removing one removes both (`_bmIxCanon` matches both). Not a wrong jump; logged. **Done in
        v12.18** (Part 2, DEC-061): such a record is rewritten to the answer's key once the index lists its node, and
        of two records for one answer the one already under the key stays (gates F3, F4).
      - **Tier 3 round 5 (the last local round), logged for GitHub Codex and later work:**
        - An answer regenerated during the 15 s resync cooldown: the old answer still marks its question answered and
          its old key is no longer mounted for the growth check, so an export in that window can call the old
          snapshot complete [code].
        - Gemini after a `replaceState` switch: if the old chat's turns linger while the path names the new chat, a
          flag drawn on them saves the old turn's id into the new chat's bookmarks [code; v12.16's positional flags
          had the same exposure].
        - `check-ix-jumps` K5–K8 model every growth as a page and run only in a visible tab: neither growth of another
          kind during a page wait nor a hidden tab's timeout is gated (both are handled in code).
      - **No probe switches ChatGPT conversations and back** (A → B → A): `_ixStartLoaded` is cleared on the switch
        (Tier 3, v12.17), but the mock would need a rebuild to show only the newest pages again on return.
      - **Summary and the gallery look up each answer's mounted node one by one** (`_bmIxFind` per answer, each a
        fresh `bookmarkables()` walk) [code]: fine at 49 answers; unmeasured on a 2,000-entry Perplexity thread.
      - **CI headroom:** `check-feature-gaps` adds about 2.5 min (Chromium, this Mac) per ubuntu job, plus about 1 min
        for `check-ix-jumps` K5–K8, on jobs that took 24 of their 30 minutes [estimate from local runs]. Handled in
        v12.17: the ubuntu jobs' cap is 40 minutes, a stopgap until the CI rebuild (item 0e). Since v12.18 it is 50
        (item 0e, stopgap 2).
      - Navigate on ChatGPT showed the DOM's 4 questions about 7 s after a load before the index's 49 arrived [one
        observation, Chrome, 2026-11-01]; not measured further.
      - **No gate for `c88ed1c`** (a re-anchored view counts as an arrived ChatGPT page): the ChatGPT mock mounts each
        page's turns, so the live case (the view moves off the top, the new turns stay unmounted) is verified only live
        [Chrome, 2026-11-02]. A mock option that leaves a page's turns unmounted would gate it.
      - **No three-engine run after `8a4b5a5`**: the 17 code and probe commits after it (`d0bda17`, the GitHub Codex
        fixes, `c88ed1c`) were checked on Chromium only (their gates, the related probes, and `npm test` on
        `a17413c`). Firefox and WebKit are owed a run before the release. (2026-11-05: covered only by a descendant,
        v12.18's final run on `1be3bd1`, which holds every v12.17 commit; DEC-031.)
      - **Far ChatGPT jumps from a fresh load are slow** [Chrome, 2026-11-02]: Q15 of 49 took 15.1–15.9 s and Q1 17.6 s;
        the jump waits for every page (734–1,089 ms each) plus its settles. Correct, but slow enough to read as a hang.
      - **Summary's counts on the 49-question ChatGPT chat moved during the GitHub rounds** [Chrome, live]: 67 code
        blocks on `5a27631b`, 65 on `4f33990` and `a17413c` (the whole-block matching of mounted copies); files 1 on
        `4f33990`, 42 on `a17413c` (file names in the prose now count, `a17413c`). Neither total was checked item by
        item against the chat; a name in prose (e.g. an example `config.json`) is listed as a file, as the DOM branch
        always did.
    - **Logged from v12.16** (not fixed; out of its spec; all [code] unless noted):
      - Claude's other unchecked glides: the settle loop's success callbacks (Navigate, Search, both bookmark kinds,
        Summary), Summary's mounted path and the gallery. Short after a real arrival, none measured failing; the
        gallery has no identity to re-locate by. `ciLandFar` drops into the first ones with one line each (DEC-055).
      - An index refetch committing during a far landing supersedes it silently (the commit bumps `_ciJumpToken`).
      - Search's jump to the LAST answer from the top does not land through `ciLandFar` — **landed in v12.17** through
        `ciLandSettled` (DEC-059; `check-feature-gaps` L2): no anchor lies below that
        row and its activity line keeps its text from matching, so Search cannot place it from the top and sends it
        through the settle loop and its final glide [measured, `check-claude-far-jump`, page realm].
      - `probes/run-answer-mutants.js`: M14's and M16's anchors no longer match main exactly once (v12.15 changed
        those lines), so the battery cannot build them; the CHANGELOG's "18 of 18 caught" cannot be reproduced on
        main.
      - The i18n audit (agent_docs/conventions.md) lists `questionUnresolvedToast` as dead: a false positive, the key
        is called inside a ternary the audit's regex cannot see. The documented baseline is unchanged.
      - DEC-031's addendum says the owner waived the rule "six times" and lists seven merges.
      - CLAUDE.md's figures. Its "~12,700 lines" became "~15,800" in `5bf2c22` (2026-11-01), and both of its figures
        are stale again. At v12.18 (`1be3bd1`) the userscript has 17,674 lines (`wc -l`), and `tests/mock-pages/`
        holds 18 `.html` files against "17 files" (18 since `gemini-history.html`, `147e063`, v12.16). A CLAUDE.md
        change needs the owner's approval. **Fixed 2026-11-05 on the owner's approval** ("~17,700 lines", "18
        files").
      - `agent_docs/architecture.md`'s jump section still describes `ciDeriveRowOffset` (no caller) and
        `ciVerifyLandedRow` (deleted with resolve-on-arrival).
      - (the code walkthrough, 2026-10-31) **No jump-busy flag outside the settle loop:** only Claude's settle loop
        calls `orbSetJumpBusyFor` (set and release); `ixJump`, `ixLandOn` (ChatGPT, Perplexity), `ciLandFar` and
        `gmLandFar` never set `data-acn-jumping`, so the CSS rule that blocks panel clicks does not apply during them.
      - **A shrinking question list wipes the meter's token state:** `updateTurnCounter`'s shrink guard (meant for an
        SPA navigation) calls `resetTurnCounter()` whenever `_questions.length` drops, which also zeroes the SSE
        thinking total and counts and the compaction history; for example when the index degrades to the 1–5 mounted
        turns. Live effect unmeasured.
      - **Landing writes follow the page's CSS `scroll-behavior`:** `ciMoveTo` uses `scrollTo` with `behavior: 'auto'`,
        and `ixLandOn` (so `ciLandFar` and `gmLandFar`) assigns `scrollTop`; both follow the page's CSS
        `scroll-behavior`. The existing "unmeasured live" caveat (DEC-052; TROUBLESHOOTING, the ChatGPT and Perplexity
        entry) names ChatGPT and Perplexity only; Claude and Gemini are unmeasured too.
      - The adapter contract in `agent_docs/architecture.md` is incomplete: only `extent` and `releaseScroll` are
        guarded; `bookmarkUrl`, `pathId` and `origins` are called unguarded (corrected there).
      - The i18n convention's rationale (`agent_docs/conventions.md`) was wrong: `i18n()` returns the key name for an
        absent key, so an `|| 'English'` fallback never fires (corrected there; whether to keep the convention is below).
      - **Owner decisions, answered 2026-11-01:**
        - Every Claude chat as 1M: **no**; keep the per-model table, and plan the meter feature (item 12, DEC-058).
        - The `i18n('key') || 'English'` convention: **leave it** (agent_docs/conventions.md).
        - CI's 30-minute job cap (the ubuntu jobs took 23.5–24 minutes on v12.16, run 41257520872): **OK for now**;
          it is part of the CI rebuild (item 0e).
        - CLAUDE.md: the exit-127 lesson, "a mock takes its numbers from live measurements" and the line count,
          **approved**; committed on its own in PR #91.
      - **A stale code comment** (found by PR #91's docs check): the comment above `gmLandFar` in the userscript still
        says the glide "left the target 4,240 px below the view, 2 of 4 times"; the first miss was 6,139 px and the
        4,240 px one was a later run (DEC-057). Fix it in the next code PR (a docs-only PR does not touch the script).

15. **Light/dark detection when a site or the system is set to "auto" — for later (the owner, 2026-11-19).** The
    owner's observation (not yet measured by the agent): setting up the test VMs, the owner chose "auto" appearance
    (follow the system) where asked. Navi seemed not to pick that up well: especially on ChatGPT, the page background
    was white and Navi's button was white too, hard to see. Until now the owner's sites were explicitly light or dark.
    What is wanted: detect the colour actually drawn behind the button (in "auto" a page is light by day and dark by
    night) rather than a light/dark setting, and keep the button and its glyph in contrast both ways (a dark button with
    a light glyph on a light page, the reverse on a dark page). The owner did not recall whether Navi already flips the
    button both ways; check before changing anything. Not investigated; no Navi change now (the owner's 2026-11-18
    decision: build the live test pipeline first). Context: Navi v12.19, the VM browsers, during the sign-ins; the owner
    had also noticed it "a couple of sessions ago" without mentioning it.

16. **Perplexity bookmarks on `/session/` chats — a probable real bug, reserved (the owner, 2026-11-18).** In
    Experiment 1 the test chat lives at `/session/<id>`; in all 8 browsers Navi's bookmark flag on the first question had
    no message key after 10 s, so no bookmark could be made (Load, Navigate and the jump passed: with 3 questions the
    page scan is enough). v12.19's Perplexity index adapter recognises `/search/<id>` only, and every mock, test and
    probe uses `/search/`. **Not to be fixed now:** the owner reserved it as the first end-to-end test of the finished
    pipeline (a live failure, the fix loop's diagnosis and fix PR, the CI, then a re-test in the failing live cells).
    **Fixed in v12.20** (PR #108, merged 2026-11-28): the fix loop's PR, red then green in all 8 browsers in the live fix
    check, then green in all 8 in the first regular session after the merge.
17. **Experiment 1's jump findings — "found by an uncalibrated checker, not confirmed" (the owner, 2026-11-18).**
    ChatGPT: Navi refused ("That message is not currently rendered") in 5 of 8 browsers within 0.29-3.7 s (the
    question was in view in 3 of those 5; Navi Mac Safari's report found no question element, Navi Mac Firefox's had
    it 9 px above the top), landed 9 px above the view in Navi Mac's Chrome, and passed in Windows Firefox and Linux
    Chromium (Linux Firefox passed in a stopped run and failed in the counted one). Grok: exactly 144 px above the view in
    Chrome on macOS and Windows and in Edge; Safari, Firefox and Linux Chromium landed it. Safari / Claude: skipped, the
    window reported covered for 33 s. The owner's hand checks disagree: in the owner's own Safari, ChatGPT's and
    Claude's jumps work; in Chrome, Grok's works (the first click after a load needed a moment, later clicks landed:
    possibly Navi's behaviour, to look at). The checker is uncalibrated: 3-question chats fit one screen, it clicks
    once right after load, and it counts a question in view only when its top edge is visible. Look again after the
    calibration (item 5).
18. **The CI's mock pages are stale on all five sites (Experiment 1's 40 structure captures, 2026-11-18/19).** Navi's
    main selectors still match live, but a green `npm test` exercises paths the live sites no longer take: Claude's
    static mock uses dead question markers and its virtualized mock draws answers in a dead style; ChatGPT's mock draws
    answers the February way; Gemini's mock has no chat scroller and never starts the turn code; Grok's mock predates the
    rebuild; Perplexity's mocks use `/search/` and its main mock has no answer markers. Several sites now hang on one
    working selector. The redesign's decision 8 replaces hand-made mocks with **copies built from live captures** (text
    replaced by filler), proven with planted bugs, refreshed whenever a session sees the structure change; the
    redesign file names it as the next experiment once Experiment 1 passed. DOM-REFERENCE's "November 2026:
    Experiment 1's structure captures" subsections; the private lab's `docs/exp1-structure-drift.md`.
19. **Rename the product to "Navi" — a planned, separate change (the owner, 2026-11-12, the live test spec's
    decision 10).** Every new name in the live test work already uses "Navi" (Discord, Keychain entries, the admin
    build's name). **Never change the public userscript's `@name` or `@namespace`:** managers identify a script by
    them, so changing either breaks updates for existing users. The `data-acn-*` markers and the repo names stay.
20. **Later, from the redesign (the owner, 2026-11-17, decision 10):** health checks inside Navi during real use; a
    remote data file for selectors and the model table; an unknown model shows "context window not known yet", never a
    guessed number.
21. **Found while building the live-test pipeline (not fixed; Navi stays at v12.19 until Phase 6; logged
    2026-11-19).** Noticed in Navi's own code and tooling during Phase 1 of the owner's build plan (DEC-065) and
    deliberately left alone (the plan's decision 2: no Navi fixes until Phase 6). Each was read from the source, not run
    in a browser:
    - **A regex lookbehind, which is not ES5.** `ai-conversation-navigator.user.js:14855`, in Summary's
      `_sumExtractKeyPoints`: `text.split(/(?<=[.!?])\s+|(?<=\n)\s*/)`. Lookbehind is ES2018 syntax, against CLAUDE.md
      rule 1; it is the only one in the file. Because of it, the private lab's selector-inventory generator can parse
      v12.19 with acorn only at ecmaVersion 2018 or later (found 2026-11-19). What it does in a browser was not checked.
    - **`GM_addStyle` is granted and never used.** `@grant GM_addStyle` at line 22 is the only occurrence of the name
      in the file.
    - **Six planted bugs in `probes/` no longer apply to v12.19.** Four of the 46 transport-ladder mutants in
      `probes/build-ladder-mutants.js` (M21 at lines 49-51, M34 at 141-143, M08 at 164-166, M09 at 167-169) and two of
      the 18 answer-bookmark mutants in `probes/run-answer-mutants.js` (M14 at lines 75-78, M16 at 84-88) anchor on
      text that v12.19 no longer contains: the request headers and `fetch` options became variables (line 1676;
      `fetch(origin + path, init)` at 1810), the origin check compares with `expected` (1765), and the two bookmark
      conditions changed (13374, 13073). Each mutant needs exactly one match, so building them stops; re-anchor or
      retire them before the batteries are next relied on. (The lab's fact sheet counted 6 of 64 by applying the
      anchors in memory, 2026-11-19; re-read here with a text search. `probes/build-tokenizer-variants.js` needing a
      pre-v12.7 source is already stated in its own header.)
    - The Perplexity `/session/` bookmark finding is item 16, reserved for Phase 6 by the owner's decision 2.
22. **Grok's Dec 2026 chat markup — fixed in v12.21 (PR #111, merged 2026-12-01).** Grok replaced `div.message-bubble`
    with `user-message` / `assistant-message` articles; Navigate listed 0 questions in all 8 browsers of the live test
    pipeline (TROUBLESHOOTING's v12.21 entry). The pipeline's code fix loop wrote the fix; red then green in the 6
    failing browsers in the live fix check, then green in all 8 in the first regular session after the merge.
    **Found with it, not fixed (for the lab's item E, Phase 5):**
    - **Grok's Jump fails on v12.21 in 6 of 8 browsers** (both Linux browsers pass), with Navigate passing in all 8
      (the session of 2026-12-01). Hidden before because Navigate failed first; the Jump check is uncalibrated (item
      17 has Experiment 1's Grok jump findings: 144 px above the view in Chrome and Edge).
    - **Grok's image gallery probably finds no images on the new markup:** its `imageSelector` needs a class containing
      `object-cover`, and none in the Dec 2026 captures does; the gallery's "message or its parent" test needs
      reworking first (v12.21's comment at the selector).
    - **The DOM-scan export writes Navi's bookmark flag glyph (U+2691)** into every exported message on every platform
      that exports from the DOM (`extractMarkdownContent` does not skip `[data-acn-bookmark]`); found by v12.21's mock
      check 10c.
23. **An option to put Navi's button and its panels on the left side (the owner, 2026-12-12).** Claude now uses the
    right side of the page for a panel of its own (item 24). Today everything Navi draws sits on the right: the button
    cluster's zone (`.acn-zone`, fixed at `right:0`, dragged only up and down), the side panels (`.acn-panel`, fixed at
    `right:0`) and the labels and hints placed from that edge. What is wanted: a setting that moves the button and every
    panel to the left edge. Not designed yet. Open questions before building: one setting for every site or one per
    site; and whether anything Navi places by measuring from the right edge (the labels beside the orbit, the drag
    bounds, the per-site placement rules) needs its own left-side rule. The lab's rule (the owner, 2026-12-12): a new
    Navi feature ships with its check in the same PR.
24. **Check Navi against Claude's new right-side panel (the owner, 2026-12-12).** During a chat Claude can now open a
    task list in a panel on the right side of the page. Not measured yet. To check, on a live Claude chat with that
    panel open and closed, in each supported runtime: whether the panel and Navi's button or panels overlap or cover
    each other; whether Navi's button keeps its place (or moves when the page narrows for the panel); and whether
    anything else breaks (a click that lands on the wrong layer, Navigate's jump scrolling the wrong container, the
    page's own controls hidden behind Navi). What it finds decides how urgent item 23 is.
25. **Navi's "active branch inferred" note shows on Claude, and the owner does not know why (the owner, 2026-12-12).**
    Not investigated yet. What the code says (v12.22): the conversation index reads Claude's conversation JSON and
    follows `current_leaf_message_uuid` back to the root to get the active branch (`ciResolveActivePath`). When that
    field is missing, or names a message that is not among the fetched `chat_messages`, Navi falls back to the newest
    leaf by `created_at` (`ciInferLeafUuid`), logs "[ACN] conversation index: current_leaf_message_uuid missing or
    unresolvable", and the panel shows the note. To find out: whether Claude changed its data (the field renamed,
    dropped, or pointing at a message the request no longer returns), measured on a live chat where the note shows,
    with the JSON's field and the message ids it holds recorded with their context. If Claude changed it, the index
    should follow the new form; if it did not, find what else sets the fallback.

26. **A plan setting for Gemini's context window, like ChatGPT's (the owner, 2026-12-13).** ChatGPT's meter takes its window
    from the user's plan (Navi's `chatgptPlan` setting: free, go, plus or pro) and the answer's mode. Gemini's meter shows an
    estimate only ("~X tokens (est.) · window not published"). What is wanted: a plan setting for Gemini, so the meter can show
    the window of the user's plan. Not designed; each plan's window must come from Google's own published figures, never a
    guess.
27. **An auto-update line in the userscript header, and what it means for Safari's Userscripts (the owner, 2026-12-13).** The
    header has no `@updateURL` or `@downloadURL` today, so a userscript manager does not fetch new versions by itself. To
    find out before adding one: what Tampermonkey does with it (in Chrome, Edge and Firefox), and what Safari's Userscripts
    app does with it (whether it checks for updates at all, and when). Not investigated.
28. **For a later version 13: keep Navi's model and window table current by checking which models each site offers (the
    owner, 2026-12-13).** The context meter's table of models and their windows is kept by hand and fell behind once already
    (Claude's Fable 5.2, found by the owner's smoke check, fixed in v12.22). What is wanted: a way to see which models each site
    offers, so a model the table lacks is noticed. Not designed.
29. **Claude: Navi's jump to question 1 ends above the view — found by the live checks, not yet confirmed as a Navi bug (the
    owner, 2026-12-15).** The lab's frozen jump check (`jump.q1-from-bottom`, uncalibrated) found question 1's top at −264 px
    in both Linux browsers and at −285 px in Windows Edge (sessions of 2026-12-04, v12.22). The same Linux cells passed on
    2026-12-01 at +93 px. The checker as it was before its settled wait gives the same −264 px, so the cause is Claude's page
    or Navi, not the checker's wait. In the same Linux cells, Navi's row click did not bring question 2 on screen. Held for
    the lab's item E part 2 (jump calibration) by the owner; TROUBLESHOOTING's December block has the detail.
    **What v12.23 learned (2026-12-29, the owner's Chrome, chat `3d7b6dc1`):** Claude now pages its history (the newest
    32 messages at load, rows renumbered as older pages arrive), and Claude's scroller has a 45 px header over its top
    (`scroll-padding-top: 45px`). Both broke Navi's jumps on a long chat, and v12.23 fixes both (DEC-075). Neither
    explains −264 px on a three-question chat: six messages fit the first page, so nothing pages, and the header is 45
    px, not 264. Not measured on such a chat, and not on Linux or Edge. The lab's long chats (item E part 2, 40 questions,
    80 messages) will page, which this release is built for; the frozen check's reading of them is unmeasured.
30. **Claude: the full export counts one entry too many after an interrupted answer — found by the live checks, not yet
    confirmed as a Navi bug (the owner, 2026-12-15).** Found while building the lab's export check (`exp.full-toast`), on its
    Claude mock, v12.22; not yet seen on a live chat. `_exportFromIndex` counts every entry of the conversation's path
    (`path.length`), including an assistant entry with no `stop_reason` that Claude does not render (only the last entry is
    tested for one, as mid-generation). The mock opens with such an entry, so the count reads 7 for 3 questions and 3
    answers; a live chat with an interrupted answer would read 2N + 1.
31. **Grok: "no scroller found" — found by the live checks, not yet confirmed as a Navi bug (the owner, 2026-12-15).** On the
    lab's short test chats, Grok's jump checks found no scrollable container in six of the eight browsers, so Grok's jumps
    cannot be judged there; the other four sites found theirs on the same chats. It may be Grok's markup, Navi's scroller
    lookup or the checker's own. Grok's frozen jump also still fails (−144 px in three browsers; item 17).
32. **Claude: a pasted text now shows differently on Claude's page; Navi's handling of it is not checked (the owner,
    2026-12-15).** On 2026-12-15 the owner saw that Claude's page shows a pasted text differently: its own icon, and the label
    "pasted text". Navigate still shows the paste's first line for a message sent after the change. Not checked on such a
    message: the jump to it, its bookmark flag, Search inside it, and the context meter's count. No test chat holds a
    pasted-text message, so the live checks cannot see this. The owner's plan: each long chat ends with one more message,
    question 41, sent as pasted text only, and the live checks judge it like any other question (the lab's item E part 2).
    Not confirmed as a Navi bug.
33. **Claude: a jump on a partial page pages the whole history in, even when its target is loaded (v12.23, Tier 2's
    W3).** Measured 3.5–4.9 s for 280 messages live; about 12 s extrapolated for 1,500 (not measured). Paging only to
    the target would run the settle loop on renumbered rows, the state that failed; not designed.
34. **Claude: under December's markup the staleness check skips answers (v12.23, Tier 3 round 1).** An index fetched
    while the last answer streams can keep that answer unplaced until another refetch; not seen live.
35. **Claude: a background refresh during paging ends the jump silently (v12.23, Tier 3 round 1).** The index rebuild
    supersedes the jump, as it did the settle loop before; the pager's window is seconds long, so it is likelier now.
36. **The paged probe's gaps (v12.23, Tier 3 rounds 1-5):** no fixture for the pager's 'start' and 'budget' ends; PJ9
    does not tell a spinner taken for the end from a stall; PJ14 does not run an append plus a reload to the same count,
    nor click its card; PJ2 and PJ6 do not compare the resolved row on a partial page; PJ7 does not isolate the
    predicate lift (it overlaps the shift boundary). The mock's `pagedHistory` with `first` below `tailRows`, and its
    no-marker load button, are unmodelled edges.
37. **Claude: place answers by their new key (v12.23).** An answer row's `data-turn-key` is its question's uuid plus
    `-hub-reply` (measured on four chats since); parsing it would place an answer with no adjacent question mounted.
    **Tried in v12.24 and removed (DEC-076):** three review rounds found ways around every guard on a key that names
    another answer; the row model now places those answers without it. Revisit only with a second identity to check
    the key against (item 41).
38. **Claude: Sonnet's window for accounts that are not combined (v12.23, DEC-074).** Both Sonnets read 500K; an account
    that is not combined has 1M. Nothing Navi reads says which; revisit if a field appears.
39. **Claude: a jump to the merged SECOND answer entry (v12.24, DEC-076).** It renders no row of its own (live it is
    empty, so a Search hit on it is unlikely); its jump fails visibly. Landing on the row it is drawn in would resolve it.
40. **Claude: an answer jump accepts a landing on an unplaced row (v12.23's design, seen in v12.24's review).**
    `_bmJumpToAnswer`'s post-landing check refuses only a row placed on another entry.
41. **Claude: `data-of` as an answer's own id (v12.24, DOM-REFERENCE).** An element in the answer row carries the
    answer's uuid (one row measured); unused. It would let the question key of item 37 be checked.
42. **Claude: the merge rule covers empty second entries only (v12.24, DEC-076).** A second entry with content, or a
    chain of three, keeps a row of its own as v12.23 counted; neither shape was seen live.
43. **Claude: Search's rows past the snapshot at the new row boundary (v12.24, Tier 3 round 4).** **Done in v12.24**
    (GitHub Codex on PR #120 raised the first case): Search reads the snapshot's rows from `_ciSnapshotRows` plus an
    answer still being written, ties that answer's row to it for its fresh text, and skips attachment-only questions
    (PJ31 and PJ32 gate the first; the second is reasoned).
44. **Claude: a lit flag after the history marker disappears mid-session (v12.24, Tier 3 round 5).** Its stamped record
    is no longer read, but the flag stays lit until the next redraw, and a click then adds a second record. Needs the
    marker to vanish while the chat is open; not seen live.
45. **Claude: a record from before v12.23 left unplaced on the paged page stays "A#?" (v12.24, DEC-076).** Its row
    cannot be read safely there; flagging the answer again makes a stamped record (delete the old card).
46. **`check-gm-storage` G6 fails under load (seen 2026-12-30, v12.24's final run).** With four probe lanes in parallel it
    failed on Chromium and Firefox (two writes of one key landing out of order, the stub finishing the first last); alone
    it passed 2 of 2 on each, and on v12.23. A timing check; its stub's delays could be made independent of load.
47. **CI does not run `check-gemini-new-page` (v12.25).** Its four runs (`--part 1`, `--part 2`, `--history`, `--gaps`, about 19
    minutes one after another on this Mac) are in `npm run test:probes` only; `.github/scripts/probe-lanes.sh` needs them in a lane.
48. **Gemini's rebuilt page: the chat input is not found (v12.25).** It is a new editor that `findChatInput` does not know:
    inserting text falls back to the clipboard and the "/" menu does not open.
49. **FIRST FOR THE NEXT VERSION (the owner, 2026-12-31). Gemini: a flag drawn during a slow chat switch saves into the new chat (v12.17's risk, wider in v12.25, Tier 3 round
    5).** Also for an answer that gets its id after the switch, while the old turns linger. Needs a live timing first.
50. **Gemini's rebuilt page: questions with no answer, the rest (v12.25, Tier 3 rounds 4 and 5; whether Gemini ever leaves one
    out of its history is unmeasured).** A leading id-less question can take the jump of an older identical one that is not
    loaded; a mixed run with twins counts too many as missing; `held()` ignores their order; an image-only one can take the
    next question's place; with Q1 missing from the history, Q2 reads as the start; two reasons to refresh can take turns
    behind the 15 s cooldown; two unanswered turns read as a malformed payload; an edit past 200 characters gets no new read;
    an answer that fills in right after the first load is not read again; the Summary's export lacks the note. Weak checks:
    N3 (swapped keys), N10-N13 (an empty id), N14 (a guessed twin), G10 on the rebuilt markup (the 8 s timer, covered by the
    history probe).
51. **Gemini's gallery numbers a picture among the loaded questions, not the chat's (seen in v12.25, older).** With turns 23-32
    loaded, turn 25's picture reads "Q#3". The jump is right.

---

## Platform Risk Model — Four Layers of Breakage

This project lives inside other companies' web applications. We don't control the host environment. Through 200+ commits of cross-platform work, we've identified four distinct categories of breakage, each requiring different detection and mitigation strategies. Understanding these layers is critical for planning defensive infrastructure and the eventual extension transition.

### Layer 1: DOM Breaks — "Selectors stop matching"

**What happens:** A platform updates its HTML structure — class names change, `data-testid` attributes are renamed, elements move to different containers. Our `getUserMessages()`, `getAIMessages()`, and `imageSelector` queries return empty results. Features degrade (0 questions detected, empty image gallery) but the host page continues working normally.

**Examples:** Claude moved uploaded images from conversation turns to a hidden files panel (v11.4). ChatGPT migrated image hosting from `files.oaiusercontent.com` to `backend-api/estuary/content` (v11.4). Gemini, Grok, and Perplexity all broke image gallery detection due to DOM restructuring (v11.2–v11.3).

**Detection:** Automated DOM validation framework (planned) — crawl live sites, compare selectors against known structures, flag mismatches.

**Mitigation:** Fallback selector chains in the PLATFORMS registry. Per-platform `imageSelector` and `imageSelectorScope` configs. Mock page updates to match real DOM. This is the most common break type and the one we're best equipped to handle.

### Layer 2: Feature Breaks — "Platforms ship what we built"

**What happens:** A platform adds native functionality that overlaps with ours — built-in bookmarks, conversation search, export buttons, navigation shortcuts. Our tool becomes redundant for that specific feature on that specific platform, or worse, conflicts with it visually or functionally.

**Examples:** Claude's March 2026 Visualizer update adds inline charts/diagrams that could eventually overlap with our Summary panel's conversation map. ChatGPT experimented with plugins and canvas features. Gemini has native conversation organization.

**Detection:** Manual monitoring of platform changelogs and feature announcements. No automated detection possible — these are product decisions, not DOM changes.

**Mitigation:** Design features that complement rather than duplicate. Focus on cross-platform consistency (our value is working the same way across 14 platforms — no single platform will match that). Be prepared to gracefully disable specific features per-platform if they conflict.

### Layer 3: Execution Breaks — "Our code prevents the page from loading" ⚠️ NEW

**What happens:** A platform changes its JavaScript bundle, Content Security Policy, or security headers in ways that cause our injected code to crash the host page entirely. The platform doesn't just ignore us — it *dies* because of us. This is qualitatively different from Layers 1 and 2: those degrade our features, this kills the user's ability to use the platform at all.

**First occurrence:** v11.6 (2026-03-14). Claude shipped a new vendor bundle (Visualizer feature) that called `.bind()` on `fetch` during React initialization. Our `unsafeWindow.fetch` replacement was a Tampermonkey sandbox-compartment function. Firefox blocks cross-compartment `.bind()` — Claude's entire frontend crashed to a black screen. Chrome was unaffected due to its more permissive cross-compartment model. See TROUBLESHOOTING.md and DEC-019 for full technical details.

**Second occurrence, and a second face:** v12.9 (2026-10-22). Nothing crashed, and nothing is known to have changed: the index had simply never been measured under Safari's Userscripts app, where it could not work. There `GM_xmlhttpRequest` does not carry the claude.ai session, so the conversation index got 403 from every org and fell back to the mounted 1–5 turns; a plain `fetch` from the same content-script world got 200. The userscript manager is part of the execution context: the same `GM_*` call carries different credentials depending on which manager runs it and in which browser. Fixed with a transport ladder rather than a transport swap, so Firefox's proven path is untouched (DEC-045, CLAUDE.md "Layer 3 has a second face").

**Why this will happen again:** Anthropic disclosed in February 2026 that Chinese AI labs (DeepSeek, Moonshot, MiniMax) ran industrial-scale distillation attacks against Claude using 24,000 fraudulent accounts and 16 million exchanges via proxy services. Anthropic is now actively hardening security — tightening CSP headers, updating vendor bundles, adding integrity checks. From a security perspective, our userscript's injection pattern (replacing `window.fetch`, patching `history.pushState`) looks identical to what proxy services do. Other platforms will likely follow similar security hardening trends as the AI industry matures.

**Detection:** Cannot be caught by DOM validation — the DOM never renders. Requires actual browser testing with the script loaded against live sites. Playwright tests against mock pages won't catch this because mocks don't have real vendor bundles or CSP headers.

**Mitigation (userscript era):**
- `exportFunction()` wrapping for all replaced page globals (DEC-019 convention)
- Minimize page-global monkey-patching — every replaced function is a potential future crash point
- Investigate alternatives to `unsafeWindow.fetch` interception (e.g., `GM_xmlhttpRequest` for independent SSE monitoring)

**Mitigation (extension era — reduces but does not fully eliminate this vulnerability class):**
- Content scripts run in an **isolated world** with explicit browser support — not through a Tampermonkey sandbox workaround. The isolated world shares the page's DOM but has a separate JavaScript context. Functions injected from the isolated world into the page (via `world: "MAIN"` content scripts) don't suffer from the cross-compartment `.bind()` problem that caused v11.6's crash.
- **SSE interception still requires fetch patching.** `webRequest` / `declarativeNetRequest` APIs only provide request/response metadata (headers, URLs, status codes) and rule-based blocking — they do NOT expose response body content. Since our context tracking depends on parsing SSE response body chunks (`thinking_delta` events), an extension would still need to intercept `fetch` from a `world: "MAIN"` content script. The difference: this runs through the browser's official content script injection, not Tampermonkey's sandbox hack.
- **SPA navigation is fully solved:** `webNavigation.onHistoryStateUpdated` API fires on pushState/replaceState changes — no need to monkey-patch `history.*` at all.
- Extension APIs like `chrome.scripting` handle injection in a way the browser is designed to support
- CSP changes that would break extensions would also break password managers, accessibility tools, and ad blockers — platforms generally won't go that far

### Layer 4: State Breaks — "The DOM stops being the record" ⚠️ NEW

**What happens:** A platform keeps rendering correctly and keeps holding the complete conversation — but stops putting all of it in the document. Message-list virtualization with recycling mounts a small window of turns and unmounts the rest. Our selectors still match. Every match is still correct. There are simply far fewer of them, and nothing anywhere reports an error.

**First occurrence:** v12.0 (2026-07-26). Claude virtualized its message list. Measured live on a 96-turn conversation: **3 turns mounted, ~3% coverage.** A scroll sweep across the full conversation kept the same 3 mounted the entire way — the set never accumulated, confirming recycling rather than lazy loading. Navigate showed ~3% of questions; Search could only match mounted text; Summary segmented a fraction; and Export silently wrote a truncated file under an authoritative `**Messages:** 8` header. See DEC-021 and DEC-022.

**Why this is its own category:** it is the only layer that **reports success on a fraction of the data.**

- Layer 1 announces itself: zero results
- Layer 2 announces itself: a visible competing feature
- Layer 3 announces itself violently: a dead page — or, in its quiet face (v12.9), a feature
  that fails in one userscript manager/browser and works in the others, with the page fine
  (it still announces itself: a degraded banner and an error status, just not a dead page)
- Layer 4 returns a plausible, non-empty, entirely wrong answer

A 4-question panel on a 147-question conversation is indistinguishable from a short conversation. That is precisely why it survived undetected.

**Why this will happen again:** virtualization is the standard fix for long-list rendering performance, and AI conversations only get longer. Any platform whose conversations routinely exceed a few hundred turns has a performance incentive to virtualize. ChatGPT has shipped list virtualization before. This is a normal front-end optimization, not a hostile act — which is exactly why there will be no warning.

**Detection:** *Neither* of the tools built for the other layers works here.

- DOM validation targets Layer 1 and would **pass** — the selectors are fine
- Playwright mock tests **passed the entire time**, because every mock page is static and mounts all its turns permanently

**A test suite of static mocks structurally cannot fail on a Layer 4 break.** The only reliable signal is comparing a DOM-derived count against an independent source of truth. `tests/mock-pages/claude-virtualized.html` exists for exactly this reason: it holds 40 turns and mounts 3, genuinely removing the rest from the document.

**Mitigation:**
- Find where the platform still holds the data — its own API or store — and read from there (DEC-021)
- Keep the DOM path as a fallback, and make degraded operation **visible in the UI**, never console-only
- For every virtualizing platform, ship a mock that genuinely unmounts nodes; `display:none` does not reproduce the failure
- Record for each platform whether its message list is virtualized
- Treat any "scan the page = see the conversation" assumption as a standing liability

### Layer severity comparison

| Layer | What breaks | Severity | Frequency | Detectable automatically? |
|-------|------------|----------|-----------|--------------------------|
| DOM breaks | Our features degrade | Medium | High (monthly) | Yes — planned DOM validation framework |
| Feature breaks | Our features become redundant | Low | Low (quarterly) | No — requires human monitoring |
| Execution breaks | Host page crashes entirely — or (quiet face, v12.9) one runtime withholds what our code needs, e.g. the session on a `GM_xmlhttpRequest` | **Critical** | Low but increasing | No — requires live browser testing with real vendor bundles, in **each** supported userscript manager |
| State breaks | Our features silently operate on a fraction of the data | **Critical** | Unknown — first seen v12.0 | Only by cross-checking DOM counts against an independent source; static mocks cannot catch it |

The key insight: **DOM validation is necessary but not sufficient.** A project that only watches for selector changes will be blindsided by execution breaks *and* by state breaks. Live-site smoke testing catches Layer 3. Layer 4 needs something different again — a source of truth outside the DOM to compare against, because the failure mode is not "no data" but "confidently incomplete data."

Layer 4 is also the clearest ceiling yet on DOM augmentation as a strategy. Layers 1–3 are hazards to engineer around; Layer 4 says the DOM may stop being a complete record whenever a platform decides rendering performance matters more than document completeness. It is the strongest argument so far for the API-first direction of the extension transition.

---

## Porting the Layer 4 response to another platform

**Assume this is a when, not an if.** Virtualization is the standard answer to "our chat page gets
slow on long conversations", and Claude's flip between February and July 2026 came with no
announcement, no error, and a green test suite. As of the last inspection — **February 2026, before
anyone knew to look for this** — ChatGPT and Grok rendered long threads the same naive way Claude
used to; that is the last observation, not a current fact. Gemini's formerly-contested status was
**measured on Jul 30, 2026: no recycling at n≤10** (all turns mounted at every scroll position,
held references stay connected), resolved at that scale and open beyond it — its scroller is an
`<infinite-scroller>`, so lazy loading on genuinely long threads remains possible (see the status
table for the full context). Detection procedure and per-platform status live in
`DOM-REFERENCE.md` → "Virtualization status"; the full narrative of why the Claude response took
the shape it did is in `TROUBLESHOOTING.md` → "Why v12.0 and v12.1 Exist". This section is the
**order of operations** for the next one.

### Step 0 — Two questions, not one

**(a) Recycling or lazy loading?** Lazy loading accumulates nodes, so a scroll sweep before scanning
fixes it and the DOM stays a valid source. Recycling serves a fixed-size window, so every cached
element reference in the codebase becomes a latent wrong-answer bug. **Full procedure — four steps,
including selector validation and the two forms of recycling — is in `DOM-REFERENCE.md` →
"Virtualization status". It is the canonical copy; this section deliberately does not restate it.**

**(b) If recycling — is a full sweep viable?** This is the question that actually decides the size of
the work, and **the answer is not always no** — on a platform with short sessions a sweep may be the
entire fix. Claude is the clear negative case, but note *which* evidence settles it: a coarse sweep
(five positions) never accumulated past 3 unique turns, and at 372,642 px of scroll height a
viewport-step sweep would take minutes on every panel open. **The cost is what rules it out** — the
fine-grained coverage question was never measured there. There is
no positive case in this repo yet (see below).

Estimate before choosing: `scrollHeight / clientHeight` steps at ~250 ms. Seconds means a sweep is
affordable and may be the whole fix. Minutes — or a sweep that does not accumulate — means Steps 1–6.

**There is no in-repo sweep to copy.** Emergent recycles and has only *passive accumulation* —
`scanConversation` keeps what the user already scrolled past. `DOM-REFERENCE.md` described a
panel-open sweep for five months; that code never existed (backlog item 7). So a sweep would be new
work here, and it inherits two requirements the accumulator gets wrong: key the accumulator on
something **structural** (Virtuoso exposes `data-index`), never on message text, and prove the
traversal actually reaches the ends rather than assuming it.

**Do not use the `virtualScroll` platform flag to answer this.** It selects the Emergent DOM
mitigation, not the platform property, so Claude is `virtualScroll: false`. The
`DOM-REFERENCE.md` table is the record.

### Step 1 — Find out whether an independent source exists, and do not assume the answer

The entire v12.0 approach rests on one fact about Claude: **the client already downloads the whole
conversation and chooses to render a window of it**, so a plain authenticated GET returns
everything. Whether the same is true of any other platform is **unverified** — do not plan around
it until it is measured. What to establish, in this order:

1. Does an endpoint return the full conversation for the open thread? (DevTools → Network on a
   page load, then look for the conversation payload.)
2. What authenticates it — a cookie, a bearer token in memory, a CSRF header? A token that only
   exists inside the page's JS is a much harder problem than a cookie, and may rule the approach
   out entirely under the constraint in Step 2.
3. Does the payload contain the message *text*, or only metadata? Claude's top-level `text` field
   is empty on every message and the content lives in `content[]` blocks — a shape that would have
   rendered 147 blank rows if it had not been checked.
4. Does it expose branch structure (edits, regenerations)? If so, the walk must follow the active
   branch, or edited-away questions reappear as if current.

**If no such source exists, the honest outcome is reduced functionality on that platform, clearly
labelled in the UI.** That is a legitimate result. Silent partial data is not.

### Step 2 — Respect the Layer 3 constraint, and declare the host

Read it through the index's transport ladder (`ciApiGet`: `GM_xmlhttpRequest`, with a plain `fetch` as the
second transport — DEC-045). `GM_xmlhttpRequest` alone was the v12.8 Safari break: Userscripts' implementation
does not carry the session. **Do not intercept `fetch` and do not patch page globals**
(DEC-019/DEC-020). v11.6 crashed claude.ai to a black screen on Firefox because a vendor bundle
called `.bind()` on our replaced `fetch`. A Layer 4 fix that reintroduces a Layer 3 hazard has made
the product worse: Layer 4 degrades our features, Layer 3 kills the host page.

**Then add the endpoint host to `@connect` in the userscript metadata.** The header currently
declares `@connect claude.ai` and nothing else, so an otherwise finished ChatGPT/Grok/Gemini port
will be blocked or will prompt for an undeclared permission, depending on the userscript manager —
a failure that appears at the very end and looks like a broken request rather than a missing
declaration. Two consequences that are easy to miss:

- **Adding a `@connect` host changes what the script is permitted to talk to**, so it is a
  user-visible permission change. Tampermonkey re-prompts on update. Update the README's
  permissions section in the same commit — it enumerates the grants deliberately.
- The privacy statement in README lists exactly which hosts are read. A new host makes that list
  wrong until it is updated.

### Step 3 — Extract and parameterize the patterns; almost nothing is callable as-is

Most of v12.0/v12.1 is not Claude-specific, and the port should not re-derive it:

**None of it is callable cross-platform today — budget for extraction.** Every one of these
mechanisms is currently gated to Claude: `ciLoadIndex` early-returns unless `ciIsClaudeChat()`, the
jump bridge is behind the same guard at its call sites, and the bookmark identity and migration
paths carry it too (37 occurrences of that guard in the file). These are **proven patterns to
extract and parameterize**, not machinery to wire up. Treating them as ready-made is the single
easiest way to underestimate this work by an order of magnitude.

| Pattern to extract (design is settled) | Must be built per platform |
|---|---|
| Index-backed enumeration with a DOM fallback and a **visible** degraded state | the fetch, the auth, the payload walk |
| Resolve-on-arrival jumping — aim, land, re-identify, refuse rather than guess (DEC-027) | the scroll container and row-identity attributes |
| Bookmarks keyed to message identity, never position | the platform's message id field |
| The legacy-record evidence ladder and its proof/inference split (DEC-034/035) | whatever the old records happen to carry |
| Staleness/refetch detection and its backoff | the "conversation changed" signal |

The value carried over is the **design** — which failure modes to refuse rather than guess at, and
in what order to resolve evidence. That is most of the thinking and none of the plumbing.

The single most transferable idea is the one that is easiest to skip: **a held element reference is
not an identity.** Any code that stores a node and uses it later is wrong on a recycling platform —
and it will not throw. Audit for **both** failure modes, because checking for one hides the other:

- **Same-node repurposing** — the node is reused for another message, so the code scrolls
  confidently to the **wrong content** and reports success.
- **Detach-and-remount** — the node is destroyed, so the reference is disconnected and the action is
  a silent **no-op**: nothing moves, nothing errors.

Which form Claude uses has **never been measured live** — this repo asserts both (backlog item 8), so
audit for both rather than picking one.

A search for "does this stored element still show the right text?" only finds the first.

### Step 4 — Do not forget the data users already saved

This is what turned one release into two. Bookmarks, and anything else persisted, may be keyed to
something that only behaved like an identity because the DOM was static — a position, an index, a
hash containing one. Those records keep working right up until the platform virtualizes, and then
they fail silently for existing users only, which is a class of bug that no amount of reviewing the
current diff will surface. Check for it **in the same release**, and recover by *earning* the new
identity from evidence the old record carries, refusing when the evidence is insufficient
(DEC-034/DEC-035).

### Step 5 — Ship a mock that genuinely unmounts

A static mock **cannot** fail on a Layer 4 break; the suite will be green through the entire
incident. `tests/mock-pages/claude-virtualized.html` is the reference: 40 turns, 3 mounted, the
rest removed from the document. Hiding rows with `display: none` does not reproduce the failure.
Until such a mock exists for the new platform, its fix is unverified regardless of the test count.

### Step 6 — Anything derived from a DOM count is now suspect on that platform

Sweep for it rather than waiting for reports. On Claude these were all separately broken and none
of them announced it: context-tracking percentages measured from container `innerText`; export
headers stating a message count; any `nInDOM / total` coverage ratio (which was always exactly 1.0
because both sides came from the same truncated scan); and message ordering via
`compareDocumentPosition`, which returns 0 for unmounted nodes and silently degrades a sort to
arbitrary order.

---

## Extension Transition (WXP) — Strategic Context

The current userscript architecture has a fundamental limitation: it operates as a guest in the page's security context, patching globals through `unsafeWindow` and relying on Tampermonkey's sandbox model. This worked when platforms had relaxed security postures. As platforms harden their frontends (see Layer 3 above), this approach becomes increasingly fragile.

### Why native extensions solve Layer 3

Native browser extensions (Chrome Web Store, Firefox Add-ons, Safari App Store) operate through official browser APIs that are designed for third-party code to observe and modify web pages:

- **Network observation (partial):** `webRequest` API monitors HTTP traffic metadata (headers, URLs, status codes) from the background script, but does **not** expose response body content. For SSE body parsing (which our context tracking requires — `thinking_delta` events, token data), the extension would still need to intercept `fetch` via a `world: "MAIN"` content script. The key improvement: this injection runs through the browser's official content script mechanism, not Tampermonkey's sandbox compartment, so the cross-compartment `.bind()` crash (v11.6) cannot occur.
- **Content script isolation:** Chrome's "isolated world" and Firefox's content script model provide clean separation without the cross-compartment `.bind()` problem that caused v11.6's crash.
- **CSP immunity:** Content scripts injected by extensions are exempt from the page's Content Security Policy. Even if a platform adds `script-src 'nonce-xxx'` that blocks all inline scripts, extension content scripts still run.
- **Proper storage:** `chrome.storage` / `browser.storage` replace `GM_setValue` with sync-capable, quota-aware storage.

### When to transition

The userscript remains the right choice for rapid iteration — one file, instant deployment, no review process. The extension transition makes sense when:

1. **Feature set stabilizes** — no major new panels or features planned
2. **Layer 3 breaks become frequent** — if multiple platforms start breaking monthly due to security changes, the maintenance cost of `exportFunction` workarounds exceeds the cost of extension packaging
3. **User base grows beyond tech-savvy early adopters** — "install Tampermonkey, enable Developer Mode" is a barrier for non-technical users
4. **Automated DOM validation framework is built** — the extension should ship with built-in DOM health checks, not bolt them on later

### What transfers and what doesn't

| Component | Transfers to extension? | Notes |
|-----------|------------------------|-------|
| PLATFORMS registry | ✅ Directly | manifest.json `content_scripts.matches` replaces `@match` headers |
| `getUserMessages()` / `getAIMessages()` | ✅ Directly | Same DOM queries, same fallback chains |
| Orbital UI system | ✅ Directly | Same CSS, same render engine |
| All 6 panel features | ✅ Directly | Navigate, Search, Bookmarks, Summary, Tools, Settings |
| SSE fetch interception | ⚠️ Simplified | Still requires fetch patching via `world: "MAIN"` content script (webRequest cannot read response bodies), but runs through official browser injection — no `unsafeWindow` or `exportFunction` needed |
| SPA history patches | ❌ Replaced | `webNavigation.onHistoryStateUpdated` API — no `history.pushState` patching |
| `GM_setValue` / `GM_getValue` | ❌ Replaced | `chrome.storage.local` / `browser.storage.local` |
| `exportFunction` workarounds | ❌ Eliminated | Not needed — content scripts use proper isolation |

The core product logic (~90% of the codebase) transfers directly. The ~10% that doesn't is precisely the fragile layer that causes execution breaks.

---

## Future: General Feature Ideas

- [ ] Keyboard shortcuts for navigation
- [x] Export conversation outline (stub panel exists in v10.0)
- [x] Bookmarks panel (stub panel exists in v10.0)
- [x] Conversation summary panel (stub panel exists in v10.0)
- [x] ~~Per-platform accent colors for app-builder platforms~~ (each app-builder platform has its own accent color in the PLATFORMS registry — Bolt sky blue, Lovable violet, Replit red-orange, V0 white, Base44 indigo, Emergent emerald, Firebase Studio dark tangerine)
- [ ] Convert to a standalone browser extension (beyond userscript)
- [x] Korean translated language mode for mom
- [ ] More translated language support in settings (?)
- [ ] Project overview, or chat links view (?) when we are outside of conversation view

---

*Last updated: 2026-03-16 (v11.8)*

