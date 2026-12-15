# Session Handoff — 2026-12-02 to 12-13 (the live test system: 29 new live checks, the loops switched on, the owner's daily session; no userscript change)

**Scope:** item E part 1 of the owner's plan for the live test system (DEC-065), and what followed it, all in the
private lab repo (lab PRs #77 to #97). The checker gained 29 checks of Navi's features beside the frozen four. The fix
loops were switched on: the owner now starts the daily session, and a failure goes on by itself to "ready to merge".
Each session now removes its export files from the VMs. The lab's `docs/SYSTEM.md` records the system as built. **Navi
did not change: the userscript is v12.22 throughout.** This repo got two docs PRs (#115, #116) and this handoff's docs.

**Prior handoff:** `docs/handoffs/SESSION_HANDOFF_2026-12-01_live-test-pipeline-v12.20-v12.21.md` (the pipeline built
and running; v12.20 and v12.21 found, fixed and confirmed by it).

**Next session's priority:** in the lab, the code-fix loop's new order (the live fix check starts by itself after
GitHub's Codex is clean twice, and a loop can finish overnight). The plan is in the owner's words in the lab's
`docs/HANDOFF.md`, section "Next session". It is read-first, and nothing is built for it yet.

**Status at close (2026-12-15):**
- **`main` is `2c134e1`:** the userscript v12.22, sha256 `63624b7ef5eae54c…`. No public or lab PR is open.
- **This handoff's docs are PR #117 (`docs/live-test-december-handoff`), held for Claude in chat's read before merge**
  (the owner, 2026-12-15: about 900 lines of public text about the private pipeline, read once for account details;
  GitHub's Codex twice first). It holds:
  - the CHANGELOG's December entry;
  - TROUBLESHOOTING's "live test system, December 2026" block (14 entries);
  - DEC-067 to DEC-073, and a pointer at the top of DEC-065's "Where this stands";
  - this file, with its predecessor archived unchanged;
  - ROADMAP items 29 to 32 (below) and the live-check rule in `agent_docs/conventions.md`.
- **Owner acceptance is unchanged:** one consolidated pass (DEC-062), now on v12.22. `docs/acceptance-checklist.md` has
  steps 38 to 45 for v12.20 to v12.22. The Safari smoke check is owed for v12.22. DEC-031 is unchanged: there was no
  release and no acceptance report.
- **The lab:** main `4665ca6`, `docs/status` `26acb3c`; every installed file equals main. Nothing is running: no VM,
  session, receiver, lane or test.

**Where the pipeline's state lives:** the private repo `ai-conversation-navigator-private-lab`.
- **Start with `docs/SYSTEM.md` on main**, the system as built: the flow, each piece, the 33 checks, the VMs and their
  settings, the owner's commands, the rules the code enforces, where state lives, the known gaps.
- **Then `docs/HANDOFF.md` and `docs/STATUS.md` on `docs/status`.**
- **The reports are in `docs/reports/`.**

Nothing about the test accounts goes in this repo.

## What this session did (the reasons and the evidence are in the CHANGELOG entry, TROUBLESHOOTING and DEC-067 to 073)

1. **29 new live checks (item E part 1; lab #77, #78, #80, #81):**
   - **What they cover:** Navigate's order and numbers, the meter, the jumps, bookmarks, Search and the full export.
   - **Why:** the four frozen checks proved only that Navi loads, counts, jumps once and bookmarks once.
   - **How they are judged:** a check the chat cannot show says "not judged" rather than passing for nothing. Every new
     check starts uncalibrated and counts only after the owner's OK (DEC-067).
   - **The bookmark checks:** they remove only a card they can prove is their own, by the target's lit flag, never by
     text (DEC-068). Linux ChatGPT showed why: Navi's index text holds one more character there.
   - **Evidence:** `session-2026-12-04T1155`, 40 of 40 cells accepted, the export saved in all 40.
2. **The seven checks the owner called calibrated** went the whole way before they moved (#85, #90, #92): job, loop, live
   fix check, then 240 pass rows. Moving them first would have turned the loops' CI red.
3. **The privacy boundary (#89):** a chat's address stays in the receiver's memory. Every stored record keeps only the
   path's shape, because Perplexity builds its slugs from the question's words (DEC-069). Hashing in the page was
   rejected: it needed a reinstall in seven browsers and an unmeasured SubtleCrypto.
4. **The loops are on (2026-12-12; lab #94; DEC-071):** the owner starts the daily session with one command
   (`session.js --dispatch`, lab runbook 10.33). From a failure to "ready to merge" nothing waits for the owner. The
   owner's merge is the only stop, and auto-merge stays off.
   - **The first such session**, `session-2026-12-12T1846`: 40 of 40, no job.
   - **The owner's own first**, `session-2026-12-13T0500`: 40 of 40, 30 with every check passing, no job.
5. **VM pop-ups (DEC-070):** each one seen is prevented by a VM setting, and the rest are cleared by hand by the owner's
   protocol (lab runbook 10.34, 16 rows). They are never clicked automatically from the Mac: a click there lands at
   global screen coordinates.
6. **The export files are removed at each stage's end (#95; DEC-072),** narrowly and outright, by their own helpers. The
   names were measured first: Safari numbers its copies with a hyphen.
7. **A short chat's long-chat checks count as not applicable (#96):** a clean session read "0 with every check passing".
8. **`docs/SYSTEM.md` (#97; DEC-073):** written from the code and checked statement by statement by a fresh agent (15
   statements corrected, 6 marked). Public #116 says in ROADMAP item 5 and TESTING.md what the system is today; public
   #115 and #116 add ROADMAP items 23 to 28.

## What changed in this repo since the last handoff

- **#113:** v12.22, Fable 5.2's 1M window (already noted in the last handoff's update line).
- **#114:** `ci-ok` and `ci-rerun` list a run's jobs 30 per page.
- **#115:** ROADMAP items 23 to 25: a left-side option, Claude's right-side panel, the "active branch inferred" note.
- **#116:** ROADMAP item 5 and TESTING.md on the live test system today; ROADMAP items 26 to 28.
- **#117 (this handoff's PR, open):** the CHANGELOG entry, ROADMAP items 29 to 32, the live-check rule in
  `agent_docs/conventions.md`, the TROUBLESHOOTING block, DEC-067 to DEC-073, this file, and two
  corrections made after the transcript was re-read:
  - DEC-070 now records the owner's ask (2026-12-03) that VM alerts be clickable, and the owner's hold (2026-12-04);
  - a read-back suite count was corrected to the PR's own 68/68.

## Open for Navi (not yet confirmed as Navi bugs; ROADMAP 29 to 32; held for item E part 2)

- **Navi's jump to question 1 on Claude ends above the view** in Windows Edge (−285 px) and both Linux browsers (−264 px).
  - It started after 2026-12-01: those Linux cells had passed then at +93 px.
  - The checker as it was before the settled wait (`8c0b0c7`) gives the same −264 px, so the cause is Claude's page or
    Navi, not the checker.
  - In the same Linux cells Navi's row click did not bring question 2 on screen.
- **Grok:** the first-row jump fails (−144 px) in three browsers, as before (ROADMAP 17). "No scroller found" appears in
  six browsers on a page that fits the view. The image gallery is probably broken on the new markup (the last handoff).
- **Claude's full export counts an entry Claude never renders** (measured on the mocks, v12.22):
  - `_exportFromIndex` counts every entry of the conversation's path, including an assistant entry with no
    `stop_reason`;
  - on a live chat with an interrupted answer the toast would read 2N + 1;
  - recorded in the lab's `docs/feature-checks-built.md`.
- **The last handoff's items stand:**
  - the DOM-scan export writes the bookmark flag glyph;
  - no test opens a Perplexity `/session/` address;
  - ROADMAP item 21's findings.
- **Claude's pasted text** (seen by the owner, 2026-12-15; ROADMAP 32): Claude's page now shows a paste with its own icon
  and the label "pasted text". Navigate still shows its first line. The jump, the bookmark flag, Search and the meter are not
  checked on such a message, and no test chat holds one.
- **ROADMAP 26:** the userscript header has no update line. What Safari's Userscripts does without one is not confirmed.

## What comes next

1. **In the lab, the next session:** the code-fix loop's new order and the overnight finish, from the lab HANDOFF's "Next
   session" (the owner's words, word for word). It is read-first: Claude in chat reads it before any merge. The plan
   must say what keeps the Mac awake and unlocked overnight, and what happens if it locks anyway. The owner's added line
   (2026-12-15): the broker gap below, where a restart with an unreadable Keychain can answer with simulated successes, is
   fixed before any loop runs unattended overnight.
2. **The daily session:** the owner starts it. A loop it starts runs to "ready to merge"; at "needs your go … for a live
   fix check" the orchestrator, when at work, starts `session.js --fix-check <job id>` at once.
3. **The long chats are a side track** (the owner, 2026-12-12). When the owner sends a chat's address:
   - the join (`make-long-chat.js --join <site>`, the address on stdin only);
   - `fill-private-ids.js`, with one line to the owner before it runs (a macOS Keychain prompt is the owner's);
   - the read-back, then one full session without `--dispatch`;
   - a flaw in the question list is reported at once, before the other four chats are made.
4. **Item E part 2 needs the long chats:**
   - each long chat ending with question 41, sent as pasted text only (the owner's plan; ROADMAP 32);
   - calibrating the jump checks, with Claude's and Grok's jumps;
   - the 23 uncalibrated checks;
   - then item G's last part (removing unneeded code).
5. **Here:**
   - the owner's consolidated acceptance pass, on v12.22;
   - ROADMAP's items, among them 23 to 28;
   - the rename to "Navi" (item 19) stays its own change.

## Rules (where they live)

- **This repo's rules are in `CLAUDE.md`:**
  - ES5;
  - the four breakage layers;
  - measurement context is part of the finding;
  - the noreply commit address;
  - never push to `main`;
  - archived handoffs are never edited.

  Live confirmation lives in DEC-031 only. The owner's chats are named by id prefix, never quoted.
- **The pipeline's rules are in the lab HANDOFF's "Standing rules" and SYSTEM.md section 6.** The ones a session here
  can trip on:
  - **No account or chat content anywhere:** no test account, address, secret or chat word in either repo, a report, a
    record, a log or Discord.
  - **Runs on the real sites:** none without the owner's go in words. The daily session the owner starts covers the
    loops it starts and their live fix checks (the owner, 2026-12-12).
  - **Before a session:** every VM off, nothing else running on the Mac, and one line to the owner on what not to touch.
  - **Read-first:** `.github/`, every file under `pipeline/broker/` or `pipeline/loop/` (installed or not), the loop
    prompts and settings, `start-loop`, the broker's allow list and the lockfiles. Claude in chat reads them before a
    merge.
  - **Feature checks:** a new Navi feature ships with a live check, and the check goes in the private lab in the same
    piece of work; no test code comes into this repo (`agent_docs/conventions.md`, the owner, 2026-12-15).
  - **The review rule** (the owner, 2026-12-04):
    - local Codex rounds, at least two and three normally;
    - from round 2 on, stop at the first round with no critical finding; rounds 4 and 5 only while one remains;
    - fix the critical findings and those that would change a result on a real site; the rest get one backlog line;
    - GitHub's Codex clean twice on the head decides the merge.
  - **No new pipeline work** beyond the owner's blocks; anything else found is one backlog line.

## Risks and limits that are not obvious

- **Six VM settings are not read by any code:**
  - Safari's downloads;
  - Linux Firefox's downloads panel;
  - Tampermonkey's update notification in seven browsers;
  - the Windows default-browser policies.

  A lost one shows only when it trips a session. The last two are still a guess until a session shows them directly.
- **The broker accepts "needs your go" on one clean Codex answer.** Only "ready to merge" requires two. The new order
  above asks for two clean answers before any check on the real sites, so the broker's go rule changes with it.
- **The broker, after a restart with the Keychain unreadable, can process requests with simulated successes** (a high item
  in the lab's backlog; SYSTEM.md section 8). The owner: fixed before any loop runs unattended overnight.
- **Nothing sees a tab or dialog opened in front of the armed page during a load;** it shows only in the results. That is
  how Tampermonkey's changelog tab cost one load on 2026-12-12.
- **Edge on Claude once gave no report for 19 minutes** (`session-2026-12-03T1820`). The cause is not established (memory
  pressure on the Mac is suspected), and it has not recurred.
- **Navi Linux Firefox's profile still holds Navi 12.19.** The loader serves the build, so results are not affected.
- **The lab's tmp worktrees are being emptied by macOS:** the `docs/status` worktree under `/private/tmp` has lost its
  `.git` link. Recreate a worktree from its pushed branch before using it.
