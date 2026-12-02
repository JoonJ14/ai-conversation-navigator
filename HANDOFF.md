# Session Handoff — 2026-11-19 to 12-01 (the live test pipeline built and running: v12.20 and v12.21 found, fixed and confirmed by it)

**Scope:** since the previous handoff (Experiment 1), the owner's plan for the rest of the live test pipeline (DEC-065)
was built and run in the private lab repo. The pipeline now does the whole path: it finds a live break, its code fix loop
writes a fix PR, the CI shows red then green, the owner's go starts a live fix check in the failing browsers, and the
loop reports "ready to merge". The owner merges. Two releases came that way:
- **v12.20** (PR #108): Perplexity bookmarks on `/session/` chats.
- **v12.21** (PR #111): Grok's questions on its new chat markup.

The pipeline's own handoff, status and reports are in the private lab, not here.

**Prior handoff:** `docs/handoffs/SESSION_HANDOFF_2026-11-19_live-test-experiment-1.md` (Experiment 1, 40 of 40 page
loads accepted).

**Update, later on 2026-12-02:** v12.22 (PR #113) merged after this handoff: Claude Fable 5.2's 1M context window in the
meter (the owner's Safari smoke check of v12.21 found it read 200K). See CHANGELOG 12.22, DEC-031 and acceptance step 45.
The list below is as of the handoff.

**Status at close (2026-12-02):**
- **`main` is `597385d`:** the userscript v12.21, sha256 `48197f02a449cceb…`. No public PR is open.
- **v12.21** (PR #111) was merged on 2026-12-01 by the agent, on the owner's word, before owner acceptance (a waiver by
  design, DEC-062; DEC-031). The pipeline's results are recorded under DEC-031 as the pipeline's, **not as
  acceptance**:
  - the lab's live fix check: Navigate failed with v12.20 and passed with v12.21 in the 6 failing browsers;
  - the full run: 40 of 40 cells judged, no new failure;
  - the first regular session after the merge: Grok's Navigate green in all 8 browsers, 39 of 40 cells accepted.
- **v12.20** (PR #108) was merged on 2026-11-29 by the owner, the same way. Its docs PR is #109.
- **Owner acceptance is still one consolidated pass** (DEC-062), now on v12.21. `docs/acceptance-checklist.md` has
  sections for v12.20 (steps 38–39) and v12.21 (steps 40–44). The optional Safari smoke check is owed for both merges.

**Where the pipeline's state lives:** the private repo `ai-conversation-navigator-private-lab`, branch `docs/status`:
`docs/HANDOFF.md`, `docs/STATUS.md` and `docs/reports/`. The owner's plan is items A to G. A to D and F are done; next is
item E (Phase 5: the final check list, the long chats, a hand-checked sample, calibrating the Jump check), then G
(cleanup). Nothing about the test accounts goes in this repo.

## What changed in this repo since the last handoff

- **Docs, the live test system (DEC-065):** #96, #100, #102.
- **CI:** #97 (no Claude code review on the fix loop's own `loop-fix/*` branches); #98 (a failed test retried once,
  DEC-066).
- **v12.20:** #108 (the fix, written by the code fix loop) and #109 (its CHANGELOG and stale doc lines). #110:
  `CLAUDE.md` line 69 names Perplexity's `/session/` chats (the owner's diff).
- **v12.21:** #111 (the fix, written by the code fix loop; CHANGELOG, DOM-REFERENCE, the Grok mock and its tests).
  This handoff's docs PR adds the rest:
  - v12.21's live lines in the CHANGELOG;
  - DEC-031's waivers and status for v12.20 and v12.21;
  - a TROUBLESHOOTING entry for Grok's markup;
  - ROADMAP's status line and item 22;
  - the acceptance checklist's sections;
  - the README's version badge.
- **What the loop's PRs do not write:** acceptance steps, a DEC-031 line, a TROUBLESHOOTING entry or this handoff. A
  docs PR after the merge does.

## Open for Navi (found, not fixed; ROADMAP items 17, 21 and 22)

- **Grok's Jump fails on v12.21 in 6 of 8 browsers** (the pipeline's session of 2026-12-01; both Linux browsers pass),
  with Navigate passing in all 8. Before v12.21 Navigate failed first, which hid it. The Jump check is uncalibrated until
  the lab's Phase 5, so nothing routed it (ROADMAP 17 has Experiment 1's Grok jump findings).
- **Grok's image gallery probably finds no images on the new markup** (v12.21's own comment at Grok's `imageSelector`;
  CHANGELOG 12.21). Re-pointing it needs the gallery's "message or its parent" test reworked first.
- **The DOM-scan export writes Navi's bookmark flag glyph (U+2691)** into every exported message on every platform that
  exports from the DOM. Found by v12.21's new mock check 10c (CHANGELOG 12.21).
- **No test, mock or probe opens a Perplexity `/session/` address**, so a revert of v12.20 would stay green.
- **ROADMAP item 21's findings stand:** a regex lookbehind (not ES5), an unused `GM_addStyle` grant, and six probe
  mutants that no longer apply.

## What comes next

1. The lab's item E (Phase 5), on the owner's word. Grok's Jump and gallery are queued for it.
2. The owner's consolidated acceptance pass (DEC-062) on v12.21, from `docs/acceptance-checklist.md`. Results go in
   DEC-031 only, exactly as reported.
3. ROADMAP's other items (the rename to "Navi" is a separate planned change, item 19).

## Rules (unchanged; where they live)

- `CLAUDE.md` holds the rules for this repo:
  - ES5;
  - the four breakage layers;
  - measurement context is part of the finding;
  - the noreply commit address;
  - never push to `main`.
- Live confirmation status lives in DEC-031 only.
- The pipeline's own rules (the owner's go for every real-site run, reads before a change to a loop prompt, merges after
  two clean Codex answers) are in the lab's handoff.
