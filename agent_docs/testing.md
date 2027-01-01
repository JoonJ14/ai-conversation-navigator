# Testing

## Prerequisites

- Node.js 22+ (Playwright 1.65 needs 20+; CI uses 22)
- npm

## Setup

```bash
npm ci                               # the lockfile's exact Playwright, 1.65.0 (pinned since the CI rebuild, DEC-064)
npx playwright install --with-deps   # that version's browsers
```

Never `npm install playwright`: it installs the latest release and rewrites the pin. To move the pin, change the
version in `package.json`, run `npm install`, and change the container image tag in
`.github/workflows/cross-platform-tests.yml` to match (`mcr.microsoft.com/playwright:v<version>-noble`).

## Running Tests

```bash
# Run the whole suite: 26 platform entries, 560 tests (v12.9 onward; 560/560 in CI on v12.19, 2026-11-11)
npm test

# Run on specific browsers
node tests/test-all-platforms.js --browser firefox
node tests/test-all-platforms.js --browser chromium,firefox,webkit

# Generate screenshots for visual verification
npm run test:screenshots

# Shell wrapper
./tests/run-tests.sh

# Every entry once: no retry of a failed entry (local debugging)
node tests/test-all-platforms.js --no-retry
```

A failed entry is run once more in a fresh browser context, seeded with the storage the first run started from:
FLAKY (exit 0, a warning annotation and `tests/output/flaky.json`) if that passes with every first-run failure
re-asserted, GENUINE (exit 1) if not. The probe lanes do the same per probe, and
`ci-rerun.yml` re-runs a failed CI run once and logs flakes in the "CI flake log" issue (TESTING.md, "Retries and
flakes"; DEC-066).

## When to run the whole suite (CLAUDE.md rule 7, since 2026-11-07)

**The rule.** Each build step verifies with its **own** gates (`--only`) and the probes related to what it touched
(a Gemini change: `check-gemini-index`, and the same on the rebuilt page with `check-gemini-new-page` (`--history`,
`--gaps`; not in CI, ROADMAP 47), plus `check-gemini-history` and `check-feature-gaps` for the fallback),
plus `--proof` against the previous release for any new gate. The full suite, `npm test` and every probe (`npm run
test:probes`), runs **once per stage**: at a build stage's end, before the live test, and in the final run; never
after every step. No verifier agent per step: the review gates are Tiers 1–3, then GitHub Codex (git-workflow.md,
"Pull Requests"). The owner, 2026-11-07, during v12.19's review round 1: "run full suite only at milestones, drop
per-step verifiers. i thought i had it at every milestone already". Rule 7 said "after any change" until then; the
owner approved the new wording, committed as `434a886`. The same day the owner had the rule spelled out here and in
git-workflow.md, where the process lives: "each build step verifies with its OWN gates and related probes; the full
suite and every probe run once per stage, not after every step".

**Why it changed.** The agent had read "after any change" literally, and added a verifier agent per step that ran
the suite again. On v12.19 each build step then took 60–90 minutes (`npm test` about 6, `check-gemini-index` about
10, `check-feature-gaps` about 5, the proof about 10: a full pass about 45), and the build took about 15 hours over
14 commits [the agent's accounting, 2026-11-07]. During the build the verifiers did catch two majors (a timed-out
read re-read every 45 s, and a jump that toasted in a hidden tab); the review tiers (1–3, then GitHub Codex) are the
gates now.

**`--only` does not match the same way in every probe** [code; runs on 2026-11-06 and 2026-11-07]:
`check-gemini-index` matches by prefix (`--only I1` runs I10–I19 too), `check-ix-jumps` exact ids only, so
`--only K` ran nothing but the E guard and still "passed". Count the checks a run reports. `check-gemini-index
--part 1|2` (since the CI rebuild) runs one half by its PARTS table, as CI's two lanes do; with `--part`, a check in
neither half, in both, or a table entry no fixture registers is INVALID, so a new check cannot drop out unseen.
`check-gemini-index --proof` with no `[new]` check run is INVALID (since `e7aa36f`). Until the CI rebuild, `npm run test:probes` stopped
at `check-usage-state`'s Firefox U10 timeout on this Mac (bare, that probe runs Firefox); U10 is fixed since `40ba5d5`
(0 of 30 on Firefox after, 2 of 30 before; TROUBLESHOOTING). If a probe fails, the `&&` chain still stops: run the probes one by one
with `--browser`.

**What a milestone costs** [Playwright, headless, page realm, this Mac]. The one on `3841805` (2026-11-07, 13:33–14:10
EST, 37 minutes) ran three lanes in parallel: `npm test` then nine Chromium probes; the other eight Chromium probes
then `check-gemini-index --proof` against v12.18; `check-gemini-index` on Chromium, Firefox and WebKit. All green:
`npm test` 560/560 on Chromium (345 s), the 17 other probes on Chromium, `check-gemini-index` 79/79 on each engine
(741.7 s, 754.2 s and 749.3 s, under the other lanes' load), and the proof "79 as wanted, 0 not", 69 `[new]` run
(831 s). Nothing else ran on Firefox or WebKit, and `check-gemini-history` and `check-feature-gaps` ran in `refuse`
mode only. The full three-engine final run
(about 1h45m, pre-approved by the v12.19 spec) did not run for v12.19, the owner's call (2026-11-07: "no local
three-engine run (CI ran all 81 gates on three engines)"), and nothing has run in full locally after
`c98b2d5` (GitHub Codex's fixes, gated by their own checks); CI ran its suite on `597ebfe` (run 42407864961, 9/9;
below) [CI].

## Test Architecture

Tests use Playwright with route interception:
1. Load mock HTML from `tests/mock-pages/{platform}.html`
2. Inject the userscript (stripping the header lines 1-27)
3. Navigate to `https://{platform-hostname}/`
4. Assert against `data-acn-*` contract attributes

## Test Contract Attributes

The test suite queries only stable `data-acn-*` attributes — never internal CSS classes or IDs. Current contract:

| Attribute | Element | Purpose |
|-----------|---------|---------|
| `data-acn-role="zone"` | Main container | Injection verified |
| `data-acn-role="styles"` | `<style>` element | CSS injection verified |
| `data-acn-role="nav-trigger"` | Nav dot/button | Click target |
| `data-acn-role="nav-panel"` | Nav panel | Panel open/close |
| `data-acn-role="nav-stat"` | Stats bar | Question count via `data-acn-count` |
| `data-acn-role="nav-list"` | List container | Question item container |
| `data-acn-role="nav-item"` | Question row | Individual question |
| `data-acn-role="nav-item-text"` | Text inside row | Display text |
| `data-acn-role="panel-close"` | Close button | Dismisses panel |
| `data-acn-accent="#hex"` | On zone | Platform accent color |
| `data-acn-ui="orbital"|"legacy"` | On zone | UI system type |
| `data-acn-dot="nav|search|…"` | On each orbital dot | Feature ID (orbital only) |
| `data-acn-open="true"` | On nav-panel | Panel open state |
| `data-acn-count="N"` | On nav-stat | Question count |
| `data-acn-index-status="degraded\|loading\|ready-with-notes"` | **On the index BANNER inside the nav panel** — NOT the zone (this row said "On zone" for a release; a readiness probe built on that claim was a 0ms no-op, Tier 3 v12.3). Only refreshed while the Navigate panel is the open one, so it is NOT a readiness signal when other panels are open — use the GM shim's `__convFetches` counter in tests instead | Conversation-index banner state (Claude, v12.0+) |
| `data-acn-jumping="true"` | On panel | A jump is in flight |
| `data-acn-jump-resolved="N"` | On zone | The `data-index` a completed jump actually resolved — durable, because the resolved element is detached by the re-render `scrollIntoView` triggers. Stamped by BOTH jump routes (`orbMarkJumpTarget`), so it identifies the resolution, not the route |
| `data-acn-role="sum-generate"` | Summary generate button | Click target (v12.3) |
| `data-acn-role="sum-results"` | Summary results container | Render target (v12.3) |
| `data-acn-role="sum-stats"` + `data-acn-sum-total/user/ai` | Stats section | Machine-readable whole-conversation counts (v12.3) |
| `data-acn-role="sum-segment"` + `data-acn-sum-start/end` | Conversation-map segment | Addressable by timeline span, so a fixture can click the segment covering a known-unmounted entry (v12.3) |
| `data-acn-role="sum-subsegment"` + `data-acn-sub-start/end` | Sub-segment inside a segment | The only surface showing that sub-segments were attached at all — they are built once per surviving segment (v12.5, DEC-039) |
| `data-acn-role="tool-export"` + `data-acn-export="full\|bookmarks\|summary"` | Tools export options | Click targets (v12.3) |
| `data-acn-role="toast"` | `#acn-toast` | Transient message text, e.g. the stale-summary refusal (v12.3) |

**Two rules for virtualized assertions** (both learned the hard way — see DEC-025):
assert on what the implementation *resolved* via `data-acn-jump-resolved`, never on
ambient DOM state; and look the resolved row's text up with
`__mockVirtualization.rowText(i)`, never with `querySelector('[data-index="N"]')`, because
that row is routinely recycled away before the assertion runs. Reading the DOM there made
the check pass on Linux and fail on Windows for the same correct jump.

## Modification Checklist

When modifying the userscript, ensure:
- All `data-acn-*` attributes remain intact
- Mock pages match the real platform DOM structure
- The step's own gates pass after each step, and in each stage's full run ("When to run the whole suite", above) the
  tests pass across all 26 platform entries as of v12.9 (the 14 real platforms plus the Claude
  fixture entries — among them the virtualized degraded, index-backed, and index-backed-with-markdown
  entries whose DOM/API text deliberately does NOT match)

## CI/CD

GitHub Actions runs on push/PR to `main`, and on `workflow_dispatch` (any branch).

**The layout since the CI rebuild** (ROADMAP 0e; DEC-064; the owner's decisions of 2026-11-11) — 20 jobs:
- **`changes`** — the docs-only fast path (`.github/scripts/docs-only.sh`, run from the BASE branch's copy). Only a
  `pull_request` whose changed files (base...head, renames as delete + add) are all `*.md` or under `docs/` skips the
  suite and the probes; pushes to `main` and manual runs always run everything.
- **The suite, 9 jobs, the same names as before:** `<browser> on <os>`, each running `tests/test-all-platforms.js` on
  its engine. The three ubuntu jobs run in `mcr.microsoft.com/playwright:v1.65.0-noble` (browsers and system packages
  preinstalled, no apt); macOS and Windows install the browser on the host. Caps: 30 minutes each.
- **The probes, 9 ubuntu jobs** in the same image: `probes <group> (<engine>)`, groups `gemini-index`,
  `features+bookmarks`, `meter+jumps`, each running two lanes side by side (`.github/scripts/probe-lanes.sh` names
  every probe and its CI time). Every probe in a lane runs even after one fails; nothing is retried. Engine placement
  is unchanged: the string probes on chromium only, the rest on all three engines. Caps: 20 minutes.
  `check-gemini-index` runs as its two `--part`s, one per lane.
- **`ci-ok`** — the ONE required check (the owner, 2026-11-11). It needs every job, always runs, and fails unless each
  succeeded or was skipped as docs-only; it also reads the run's jobs through the API and requires all 19 by name
  (newest attempt each), because a matrix's aggregate result has been reported "success" with a leg cancelled before
  it got a runner (DEC-064). A job added to the workflow must be added to its `needs:` and its expected list.
- **Pinned:** Playwright 1.65.0 (`package.json`, `package-lock.json`, `npm ci` in every job; the image tag matches).
  This Mac runs the same builds since 2026-11-11 (Chromium 1254, Firefox 1572, WebKit 2388).
- **Timing** [GitHub Actions, mock evidence; dispatch runs 42946394211 and 42948220969 on `3e43e53`]: the whole run
  9.23 and 9.98 minutes, against 46m53s before (run 42437401493); the longest job `chromium on windows-latest`
  (9.05, 9.78); probe jobs 7.05–7.82; every probe x engine's PASS count equal to the old run's.
- **A concurrency group** cancels a PR's superseded run (never `main`'s or a manual run).
- **The PASS-line baseline** for checking that a layout change dropped no check [GitHub Actions; the PASS lines in
  each probe job's log, prefixed `[A|B check-…]`; PR #95's run 43069811015 on `116d10b`, equal per probe x engine
  to the old layout's run 42437401493 except `check-gemini-index`, whose two halves report R1 and E twice: 83 = 81
  + 2]. A probe that gains or loses checks moves its row on purpose; any other change to a row is a finding.
  (v12.22: `check-ctx-limit` 11 → 12, its new check L11, Fable 5.2's 1M window. v12.23: `check-ctx-limit` 12 → 15,
  L12-L14; `check-claude-far-jump` 8 → 25, the paged-history probe's 17 lines run inside it, DEC-075. v12.24:
  `check-claude-far-jump` 25 → 42, the paged probe's 34 lines, DEC-076.)

  | probe | job, lane | chromium | firefox | webkit |
  |---|---|---|---|---|
  | `check-gemini-index` | `probes gemini-index`, lanes A (`--part 1`) and B (`--part 2`) | 83 | 83 | 83 |
  | `check-feature-gaps` | `probes features+bookmarks`, lane A | 44 | 44 | 44 |
  | `check-transport-ladder` | `probes features+bookmarks`, lane A | 63 | 63 | 63 |
  | `check-ix-bookmarks` | `probes features+bookmarks`, lane B | 59 | 59 | 59 |
  | `check-answer-bookmarks` | `probes features+bookmarks`, lane B | 36 | 36 | 36 |
  | `check-gemini-history` | `probes features+bookmarks`, lane B | 14 | 14 | 14 |
  | `check-context-meter` | `probes meter+jumps`, lane A | 43 | 43 | 43 |
  | `check-claude-turnkeys` | `probes meter+jumps`, lane A | 30 | 30 | 30 |
  | `check-index-adapters` | `probes meter+jumps`, lane A | 26 | 26 | 26 |
  | `check-ix-jumps` | `probes meter+jumps`, lane B | 29 | 29 | 29 |
  | `check-gm-storage` | `probes meter+jumps`, lane B | 32 | 32 | 32 |
  | `check-gpt-fallback` | `probes meter+jumps`, lane B | 9 | 9 | 9 |
  | `check-turn-counter` | `probes meter+jumps`, lane B | 9 | 9 | 9 |
  | `check-ctx-limit` | `probes meter+jumps`, lane B | 15 | 15 | 15 |
  | `check-claude-far-jump` | `probes meter+jumps`, lane B | 42 | 42 | 42 |
  | `check-tokenizer` | `probes meter+jumps`, lane B | 12 | — | — |
  | `check-subsegments` | `probes meter+jumps`, lane B | 7 | — | — |
  | `check-usage-state` | `probes meter+jumps`, lane B | 13 | — | — |

- **Since 2026-11-12 `ci-ok` is `main-protection`'s only required check** (the owner removed the nine after `main`'s
  first green run). On that run GitHub never gave two macOS jobs a runner: `ci-ok` went red (the aggregate read
  `abandoned`), and `gh run rerun --failed` made it green. It happened in 2 of the last 60 runs (TROUBLESHOOTING); an
  automatic re-run for that case only is logged in ROADMAP, not built.

**History — where each probe ran until the rebuild, and what it gates** (the probes' placement by engine is
unchanged; only the jobs are):
- **cross-platform-tests.yml (until the CI rebuild):** 3 OS (Ubuntu, macOS, Windows) x 3 browsers (Chromium, Firefox, WebKit) = 9 test matrix jobs
  - Every job runs `tests/test-all-platforms.js` on its engine.
  - `ubuntu + chromium` also runs `check-tokenizer` and `check-subsegments` (string behaviour) and
    `check-usage-state` (the usage panel's network states; it has an open Firefox flake, TROUBLESHOOTING).
  - Every `ubuntu` job also runs `check-transport-ladder` on its own engine (v12.9, DEC-045). It adds about
    2m20s per job.
  - Every `ubuntu` job also runs `check-index-adapters` on its own engine (v12.10, DEC-046): the ChatGPT and
    Perplexity adapters against two mocks that genuinely unmount (`chatgpt-windowed.html`,
    `perplexity-windowed.html`). Run it with `ACN_SCRIPT=<old build>` to see the new fixtures fail there.
  - Every `ubuntu` job also runs `check-turn-counter` on its own engine (v12.11): Claude's turn-counter dots
    when the index lands after Navigate opens, across a switch, and on an empty page; since v12.16 the expected
    colours come from the meter's percentage, and A6 asserts no dot is redder than the meter (DEC-056).
  - Every `ubuntu` job also runs `check-gm-storage` on its own engine (v12.12): bookmarks and settings surviving a
    reload with only the async `GM.getValue` / `GM.setValue` (Safari's Userscripts), the sync path left untouched,
    and a load that never answers; since v12.13, two tabs saving the same collection, a stored value that cannot be
    read, and the save queue (DEC-050).
  - Every `ubuntu` job also runs `check-answer-bookmarks` on its own engine (v12.14, DEC-051): Claude answer flags
    in a project chat and outside one, "Answer to Q#n" labels, jumps, existing answer bookmarks binding on proof,
    and no refetch while scrolling. `node probes/run-answer-mutants.js` (not in CI) runs 18 targeted mutants.
    22 of the 36 checks fail under some mutant. Seven more are shown to fail only by v12.13, and the guards by
    nothing (DEC-051, Gates).
  - Every `ubuntu` job also runs three v12.15 probes on its own engine: `check-ix-jumps` (one-click jumps on the
    windowed ChatGPT and Perplexity mocks, and the Perplexity question compare, DEC-052), `check-ix-bookmarks`
    (ChatGPT and Perplexity bookmarks by message id, DEC-053) and `check-claude-turnkeys` (Claude rows by
    `data-turn-key`, DEC-054). They took the ubuntu jobs to about 22 minutes, so the job cap is 30 since v12.15.
    `check-ix-jumps` J15 had a known timing race in CI (TROUBLESHOOTING; **fixed in the CI rebuild, `c5abeea`**): a failure reading
    `resolved=10 toast=no inView=true err=0px` clears on one re-run. It has also failed locally, on all three
    engines by now (Chromium and Firefox in v12.18's runs).
  - Every `ubuntu` job also runs three v12.16 probes on its own engine: `check-claude-far-jump` (Claude's latest
    question from the top lands in one click, on the virtualizing mock with `tailAtEnd`, DEC-055), `check-ctx-limit`
    (the context window by the conversation's model, DEC-056) and `check-gemini-history` (Gemini's history note on
    `gemini-history.html`, DEC-057, about 45 s per engine with one real 8 s wait). They took the ubuntu jobs to
    about 24 minutes (23m28s–24m6s on PR #90's run 41257520872), against the 30-minute cap.
  - Every `ubuntu` job also runs `check-feature-gaps` on its own engine (v12.17, DEC-059): Search, Export, Summary
    and the gallery reading the whole conversation on the windowed Claude, ChatGPT and Perplexity mocks and on
    `gemini-history.html`, Gemini bookmarks by turn id, and the landings (42 checks; guards G7, G8, L3, L5, E). Its
    mutants (21) ran from a scratch runner and are listed in the commit messages, not in the repo. With it the
    ubuntu jobs took about 29–30 minutes (29m1s–29m35s on PR #92's run 41388828440), so their cap was **40 since
    v12.17** (the owner's stopgap until the CI rebuild, ROADMAP 0e); macOS and Windows keep 30.
  - Every `ubuntu` job also runs two v12.18 probes on its own engine (DEC-060, DEC-061): `check-context-meter`
    (M1–M16 Claude, C1–C10 ChatGPT, S1–S7 Gemini and Perplexity: summary awareness, the model label, notices, the
    95% alert, the plan setting, the size estimate and its dots) and `check-gpt-fallback` (F1–F8: ChatGPT answer
    records rewritten to the index's key, flags in sync, Safari's queued replay). They took about 4.3–4.6 min per
    engine in the final local run, and 4m16s–4m22s in CI (run 42095450049 on `3ccf84b`, where healthy ubuntu jobs
    took 33m18s–33m51s). Since `b48996a` the ubuntu jobs' browser install is bounded: the system packages get up to 3
    attempts of 4 minutes (the apt mirror stalled for 10–25 minutes three times; ROADMAP 0e). Its first measured
    switch: azure got about 3 MB in 4 minutes, then archive.ubuntu.com served 111 MB in 36 s (run 42117334465). The ubuntu cap was **50 since v12.18** (the owner's
    second stopgap: an apt-mirror stall took `webkit on ubuntu-latest` past 40 on the `8909d92` merge run; ROADMAP 0e),
    and is **60 since v12.19** (`ffdabfb`, review round 1's fix for Tier 3's finding: this PR's own "Run Gemini index
    probe" step did not fit under 50 with the bounded install's worst passing case; the agent's change, approved by the
    owner on 2026-11-07 as a stopgap until the CI rebuild, ROADMAP 0e).
  - Every `ubuntu` job also runs `check-gemini-index` on its own engine (v12.19, DEC-063): Gemini's full question
    list from its own history read (`hNvQHb`) on `gemini-history.html` with the mock's opt-in `rpc` server, answered
    through a route bridge in Phase 1's framing: the request's shape, the failure classes, the self-check, the
    refresh, jumps that page the DOM in, and the "Load full history" fallback. 81 checks by code reading at `597ebfe`
    (71 `[new]`, 10 `[guard]`): GitHub Codex's F12 and I12m (`c98b2d5`) on top of the 79 (69/10) that the last full
    local run counted, at `3841805`; CI's run on `597ebfe` counted the 81 and passed them on each engine. `--slow`
    adds I6s (the 5-strike cap, 330 s), not run in CI. `--proof` with
    `ACN_SCRIPT` at v12.18 (`git show ab7ea21:ai-conversation-navigator.user.js`) exits 0 iff every `[new]` fails
    there, every `[guard]` passes and nothing is INVALID. Locally [Playwright, headless, this Mac, 2026-11-07] the 79
    took 741.1 s on Chromium alone (`b6f1aa2`), and 741.7 s, 754.2 s and 749.3 s on Chromium, Firefox and WebKit at
    the `3841805` milestone, the engines in parallel lanes (about 567 s for the 64 of the finished build). In CI [GitHub
    Actions; never browser evidence] the "Run Gemini index probe" step took 12m23s–12m46s per engine on `3841805` (run
    42400157639) and 12m43s–13m04s on `597ebfe` (run 42407864961), and the ubuntu jobs 45m38s–47m08s and
    46m00s–47m21s with browser installs of 18–39 s: the ~46 minutes the cap's comment predicted from the v12.18
    figures (33m18s–33m51s + ~12.4). The bounded install's worst passing case (~12.5–13 minutes more, ~59 of the
    60-minute cap) is that comment's estimate; no run has shown it.
    `check-gemini-history` and `check-feature-gaps` gate the FALLBACK since v12.19: `--gm-endpoint refuse|abort|none`
    (default `refuse`, the one CI runs) plants the page's token in the mock so the index really sends its read, then
    answers it with a 403 (`refuse`), a network failure (`abort`), or leaves the page as v12.18's (`none`, no token).
    Their checks are unchanged in every mode, plus H0/G0 [guard] (no retry loop, by failure class; in `refuse` and
    `abort` a run that sent no read is INVALID, so a build before v12.19 runs with `none`) and HP/GP [guard] (no
    paging status). Run `abort` and `none` once each in the final three-engine run; for v12.19 they did not run (the
    owner skipped the local three-engine run, 2026-11-07), and the milestone on `3841805` used `refuse` only.
  - **Why only the ubuntu jobs take ~34 minutes** (v12.18's figures; with `check-gemini-index`, v12.19's took
    45m38s–47m21s, above): the probe steps run on ubuntu only, one after another (about 27
    minutes), after the same ~5¾-minute suite every job runs; macOS and Windows run the suite alone (6–10 minutes).
    Measured on run 42118079878: every job started 2–3 s after it was created, and the ubuntu steps ran with 0 s
    between them, so the time is work, not queueing. Splitting the probes into parallel jobs is the rebuild's option
    (ROADMAP 0e).

**Windows is the runner that catches timing assumptions.** It is materially slower than
the Ubuntu and macOS runners, so an assertion that races the virtualizer passes on two OSes
and fails on the third. Treat a Windows-only failure as a real finding about the assertion,
not as runner flakiness. The one documented exception is the harness's `page.goto … interrupted by another
navigation` cascade on `firefox on windows-latest`: usually three Claude entries in a row (16, through Codex Web,
on 2026-11-02), no userscript assertion among them, seen 2026-08-02, 2026-10-23 and 2026-11-02 (TESTING.md). A
single re-run clears it; GitHub allows `gh run rerun --failed` only once the whole run has completed. Do not add `--single-process` to the Chromium launcher — it removes
crash isolation and reports one renderer fault as every-platform-after-it failing (DEC-026).

**webkit-on-macos is the one exception with a known environment signature.** A job running
40+ minutes (healthy: 6–10) with `got null` acceptance jumps pinned at ~4.3–5.4s each while
sibling entries stay exact at ~300ms is a degraded macOS runner episode, not code — verified
2026-07-30 on identical commits green minutes apart. Check `vis=`/`raf10=` on the failure
lines (~160ms rAF sample = healthy; seconds = throttled; -1 = stopped) and the per-entry
wall clocks, then re-run the job once. Full signature and procedure:
`TESTING.md` → "CI: reading a webkit-on-macos failure or hang". The job `timeout-minutes` (30 since v12.15;
40 on ubuntu since v12.17, 50 since v12.18, 60 since v12.19; since the CI rebuild 30 on every suite job and 20 on the
probe jobs) exists for this; do not raise assertion budgets to make a
sick runner green.

**A local mac WebKit failure is NOT that signature** (found 2026-10-22). On the owner's Mac, four acceptance
entries fail on every run, on v12.8 and v12.9 alike. They give up at ~1.46s with healthy `raf10`, on jumps
near the end of a conversation; CI's mac WebKit, a newer build, passes them. It was misfiled as the runner signature once. Match on timing,
frequency and host, not on `got null`: TROUBLESHOOTING, "OPEN — Local mac WebKit".
- **claude.yml:** Claude Code integration for automated issue/PR responses
- **claude-code-review.yml:** Automated code review. **Disabled on GitHub** (`disabled_manually`; last run 2026-02-23),
  so it runs nothing and takes no concurrency slot (checked 2026-11-12)

## Live sessions (the live test system, DEC-065)

Besides the mock suite and the agent's live check in the owner's Chrome, there are **attended live sessions** on free
test accounts in three UTM VMs (macOS, Windows, Linux; 8 browsers). The owner starts each one and stays; a checker
userscript reports outcomes to a receiver on the Mac; one page load per site per browser; stop rules per site. The
tooling is in the private lab repo (`README.md`, `docs/runbook.md`); the design, rules and results are in DEC-065 and
TESTING.md, "Live sessions in the test VMs". Experiment 1 (2026-11-18/19): 40/40 accepted; its checker is not yet
calibrated, so its jump failures are unconfirmed. **Never start a live session or visit an AI site from a VM without
the owner's go for that session.**

## Related Documentation

For deeper testing and debugging context, see these root-level files:

- **`TESTING.md`** — Comprehensive testing guide with additional detail beyond this summary
- **`TROUBLESHOOTING.md`** — Platform-specific diagnostics, known issues, and debugging steps
- **`DOM-REFERENCE.md`** — Real DOM structures for all 14 platforms; essential when fixing broken selectors or updating mock pages
