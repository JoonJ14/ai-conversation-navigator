# Session Handoff — 2026-12-31 (v12.25: Gemini's rebuilt page; Perplexity's 403)

**Scope:** the two breaks the live session of 2026-12-31 found, fixed or named in one PR (#122), with two lab PRs beside it.

**Prior handoff:** `docs/handoffs/SESSION_HANDOFF_2026-12-13_live-test-system-december.md` (the live test system as it was
switched on; its rules and risks still hold). Between the two: v12.23 (PR #119) and v12.24 (PR #120), both in the CHANGELOG.

**Next session's priority:** the code-fix loop's new order in the lab, held back for this one. The plan is in the owner's
words in the lab's `docs/HANDOFF.md`, "Next session"; the broker's Keychain gap comes first. Nothing is built for it.

## What this session did
1. **Gemini (v12.25, DEC-077).** Gemini serves a rebuilt page to some accounts and the old one to others; Navi now works on
   both through one block of helpers. The turn's id moved to its answer, so bookmarks keep their keys, and a question with no
   answer has no id: `gmIxAlign` places it. TROUBLESHOOTING v12.25 has the diagnosis.
2. **Old positional bookmarks are never bound on the rebuilt page.** Four review rounds found four ways to bind one to the
   wrong question. Do not put the binding back with another exception (DEC-077).
3. **Perplexity: no change.** Its thread read answers 403 to the test account and 200 to the owner's. TROUBLESHOOTING has it
   as OPEN. The owner decides what to do; do not work around it.
4. **The lab, two PRs of its own, both merged:** the checker, recorder and CI copy know the rebuilt page and record why an
   index is degraded (lab #101, with the re-pin); a session waits for a download before it closes a browser and gets past a
   small browser message by itself (lab #102, merged 2027-01-01 after Claude in chat's read). Their state is in the lab's
   `docs/STATUS.md`.

## Not verified
- **On the rebuilt page, live:** loading older turns, far jumps, the gallery, an uploaded picture's markup, a stopped answer's
  markup. The test chat has three turns. Mock only.
- **v12.25 in Safari and Firefox:** not checked by the session. Acceptance steps 54-57; the Safari smoke check is owed.
- **CI does not run `check-gemini-new-page`** (ROADMAP 47): a Gemini change needs it run by hand until it does.

## Open for Navi
ROADMAP 47 to 51 (this session), 29 to 32 and 33 to 46 (before it).

## Worth knowing
- **Gemini's page in your browser may be either one.** `document.querySelector('[data-chat-scrollport]')` tells them apart.
- **The lab's selector inventory reads selectors from literals** in `getUserMessages` / `getAIMessages`: keep them there.
- **Rules:** this repo's are in `CLAUDE.md`; the pipeline's are in the lab's `docs/HANDOFF.md` and `docs/SYSTEM.md` section 6.
