# Code Conventions

## Language Constraints (CRITICAL)

The userscript must remain **ES5 compatible**. This means:
- **NO** arrow functions — use `function () {}`
- **NO** classes — use constructor functions or plain objects
- **NO** `async`/`await` — use callbacks or Promises with `.then()`
- **NO** template literals — use string concatenation
- **NO** `let`/`const` in the main userscript — use `var` (`PLATFORMS` is `var` too)
- **Functional non-ASCII must be a `\uXXXX` escape** in code strings. Comments may hold literal characters. See the
  charset lesson under Lessons Learned, and write such code through a script file (the tool lesson there)
- **NO** destructuring, spread operators, default parameters, or other ES6+ features
- **NO** external dependencies at runtime

## Naming Conventions

| Prefix | Scope | Example |
|--------|-------|---------|
| `acn-` | CSS classes | `.acn-zone`, `.acn-dot`, `.acn-panel` |
| `orb` | Orbital system functions | `orbBuildZone()`, `orbRender*()`, `orbScrollToQuestion()` |
| `_` | Private/internal variables | `_questions`, `_aiResponses`, `_sseTokenData` |
| `data-acn-` | DOM test contract attributes | `data-acn-role`, `data-acn-open`, `data-acn-count` |

## CSS Conventions

- All styles injected through one `<style id="acn-style">` element (`orbInjectCSS`). `GM_addStyle` is granted but never called.
- CSS classes prefixed with `acn-` to avoid conflicts with host pages
- Theme colors via CSS variables: `var(--acn-accent)`
- ID namespace: `#acn-zone` for the main container

## Storage Keys

Checked against the code in v12.12. **Every GM key goes through `acnGetValue` / `acnSetValue`, never
`GM_getValue` / `GM_setValue` directly.** Under Safari + Userscripts the synchronous functions do not exist
(the owner's B0 run, Userscripts 4.8.6), so the wrapper serves the GM keys from a copy that `acnStoreLoad`
reads through `GM.getValue` before the script runs. **A new GM key must also be added to `acnStoreLoad`'s
list**, or on Safari it reads as its default on every page load.

**A key that holds a collection saves through `acnUpdateValue`, never `acnSetValue`** (DEC-050, v12.13). Pass one
change, `apply(value)`, that reads its inputs at the call and works on any version of the collection: it runs on
the value as stored at the save, which on Safari may be another tab's newer one. Writing back a copy read earlier
erases every other tab's saves; the owner measured that on Safari (v12.12, bookmarks).

| Key | Store | Two tabs (DEC-050) | Purpose |
|-----|-------|--------------------|---------|
| `'acn-settings'` | GM | last write wins | Language, platform toggles, and since v12.18 `chatgptPlan` ('' / free / go / plus / pro: the context meter's ChatGPT plan, DEC-060; `loadSettings` copies only known fields, so a new field must be whitelisted there, and Reset restores ''). Re-read on every `i18n()` call and platform check |
| `'acn-bookmarks-v1'` | GM | merged, by record id | Message bookmarks per conversation (`BOOKMARK_KEY`), keyed by `normalizeConversationUrl()`. Since v12.15 (DEC-053) ChatGPT and Perplexity use one canonical key per conversation, the adapter's `bookmarkUrl(cid)`: `https://chatgpt.com/c/<id>` (project chats too) and `https://www.perplexity.ai/search/<id>` (the bare host too; since v12.20 a chat at `/session/<id>` files under it as well); sets filed under the other URL forms are merged in by `_bmMergeSplitKeys` through `acnUpdateValue`. Everywhere else, Claude included, it is the page address (`origin + pathname`; on Claude `/chat/<id>`, in a project or not). Records on ChatGPT and Perplexity are keyed by the message's own id, never a position |
| `'acn-commands'` | GM | merged, by id | Saved /commands (`COMMANDS_KEY`) |
| `'acn_ctx_cache'` | GM | merged, by conversation | Claude context window cache |
| `'acn-zone-positions'` | GM | merged, by platform | Orbital zone Y position per platform (fraction of viewport height, added v10.10) |
| `'acn-claude-org-v1'` | GM | last write wins | The conversation index's validated org uuid (`CI_ORG_CACHE_KEY`) |
| `'_acnv10'` | localStorage | n/a | Display mode, scroll direction (`natural`) and panel width (`orbSaveSettings`) |
| `'acnJumpDebug'` | localStorage | n/a | Opt-in jump-trace flag: set it to `'1'` by hand; the script only reads it |

## i18n Conventions

The product ships **English (default) and Korean** (`I18N.ko`). Korean is the only translation
and was added for one specific user.

**A key that is never called is not a translation.** v12.7a found **thirteen** Korean strings in
`I18N.ko` with **zero call sites** — the Tools and Plan usage panels rendered English literals
unconditionally, so a Korean user got an English panel while the table looked complete. Nothing
detected it: the table is correct in isolation, the render code is correct in isolation, the
suite asserts on English fixtures and cannot distinguish a translated panel from an untranslated
one, and there is no type system to flag an unreferenced key.

**Run this whenever you add a key, or touch a panel:**

```bash
# every en key with no call site
node -e "
const s=require('fs').readFileSync('ai-conversation-navigator.user.js','utf8');
const en=s.slice(s.indexOf('        en: {'), s.indexOf('        ko: {'));
const keys=[...en.matchAll(/^\s{12}(\w+):/gm)].map(m=>m[1]);
const dead=keys.filter(k=>!new RegExp(\"i18n\\\\('\"+k+\"'\").test(s));
console.log(dead.length? 'DEAD: '+dead.join(', ') : 'every key is called');"
```

**Current state of that audit (updated 2026-08-05 for v12.8), so a hit is not mistaken for a
regression:** **13** keys have no call site — and **a dead key is not automatically a defect.**
**Since v12.15 the command prints 14** (re-run 2026-11-01 on v12.16): the extra hit,
`questionUnresolvedToast`, is a false positive. It is called inside a ternary
(`i18n(type === 'user-msg' ? 'questionUnresolvedToast' : 'answerUnresolvedToast')`), which the
regex cannot see. The 9 + 3 + 1 baseline below holds, and v12.16's `olderHistoryNotLoaded` has a
call site (ROADMAP 14 logs the false positive).
- **Nine** — the `/Commands` section, deliberately English (DEC-042).
- **Three** — `questionPrefix`, `noQuestions`, `noBookmarksToExport`. These render English in
  Korean mode and are a **review list, not a fix list** (ROADMAP 0c): the owner reviewed Korean
  mode live and is satisfied with it, so each is a per-string judgement about whether Korean
  helps that label. **Do not mass-translate to drive this count to zero.** The audit exists to
  make the choice visible, not to make the number zero.
- **One** — `summaryLanguageNote`. Not a preference: it has an EMPTY English value and a
  Korean-only disclaimer, so it cannot "stay English". It is a notice that has never rendered
  while `docs/SETTINGS.md` says it does, and v12.7 made its text substantially untrue. Needs an
  owner decision, not wiring (ROADMAP 0c).

**Was 9 + 3 + 2 = 14 until v12.8.** `usageUnavailable` was the fourteenth and is now **wired**:
a failed usage fetch used to leave the panel reading "Plan usage loading…" forever, in both
languages, and now renders the unavailable message (DEC-044). **A dead key is not automatically
a preference either** — check whether the surface has a working behaviour without it before
filing it as one. That check is what turned this key from a translation question into a bug.

**This 9 + 3 + 1 baseline is the ONE tally the project keeps, deliberately** (DEC-043). It is
load-bearing — it is what lets a later run tell a regression from the known state — and every
member of every group is named beside it, so it can be checked rather than merely believed.
**Do not add coverage tallies elsewhere.** Every other one written during PR #72 ("21 of 31"
toasts, "9 vs 5" tooltips, "13 of 14" keys) was wrong, usually twice; docs name surfaces
instead. If you re-run this audit, update the named membership here — do **not** transcribe
counts into `docs/SETTINGS.md`, `README.md` or `HANDOFF.md`.

**Never assemble a translated sentence by concatenation.** Word ORDER is part of what a
translation changes. `'resets ' + day + ' ' + time + ' ' + ampm` cannot be translated into Korean
at all, because Korean puts the meridiem *before* the time (오후 3:05) and the concatenation order
is fixed in the code. Use `{placeholder}` templates through `i18n(key, replacements)` — the helper
has supported this since it was written. Any sentence built from more than one variable is a
translation defect waiting to happen.

**Every `i18n()` call needs an English fallback** (`i18n('key') || 'English'`), and the fallback
must match the `en` table value. A fallback that differs is misleading: it makes the code claim a
wording it can never render.

**The `||` fallback never fires** [code, v12.16]. `i18n()` returns
`(I18N[lang] && I18N[lang][key]) || I18N.en[key] || key`, so an absent key (or an empty `en` value)
returns the key name, which is truthy, and `|| 'English'` is unreachable in every case. The `en`
table is the only fallback. The rationale this rule used to give ("the `||` fires only when the key
is ABSENT") was wrong. The owner decided on 2026-11-01 to leave the convention as it is
(DEC-058): keep writing it and keep it matching the `en` value.

**Not everything should be translated — this is the owner's standing position, not a one-off.**
Verbatim (2026-08-02, after reviewing Korean mode live): *"some things are actually better to
stay in english than force translation to korean when they can understand some english."*
`/Commands` is the settled case — "slash command" functions as its own noun in Korean developer
usage, and a translated form would be less recognisable, not more. **Partial English in Korean
mode is acceptable.** Ask before translating domain jargon, and treat "this key has no call
site" as a question, not a bug report.

**Language changes require a refresh**, by design. The switch handler updates only dot labels and
panel headers; anything built at injection keeps its old language until reload, and the
`languageChanged` toast says so. Consequence to expect, not to fix: a panel can be mixed-language
between switch and refresh.

Functional non-ASCII must use `\uXXXX` escapes (see Language Constraints above); comments may
use literal characters.

## Design Principles

- **Fallback chains** — platform selectors should always have fallbacks since host sites change their DOM frequently
- **Respect IIFE scope** — all code lives inside the `(function () { ... })()` wrapper
- **DOM observation resilience** — use MutationObserver patterns for SPA-aware re-scanning; never assume DOM is static
- **`exportFunction()` for replaced globals** — when assigning a function to `unsafeWindow.*` or built-in objects (`history.pushState`, etc.), always wrap with `exportFunction()` on Firefox. Page JS may call `.bind()` on these, and Firefox blocks cross-compartment `.bind()`. Pattern: `if (typeof exportFunction === 'function') { target.fn = exportFunction(proxy, target); } else { target.fn = proxy; }` — see DEC-019. **Critical caveat:** `exportFunction()` only works for functions whose return values the page does NOT inspect (like `pushState` which returns `undefined`). For functions that return values the page uses (like `fetch` returning `Promise<Response>`), the sandbox taints the return pipeline and there is no fix — skip interception on Firefox entirely. See DEC-020.

## Live Checks (the private lab)

- **A new Navi feature ships with a live check, and the check goes in the private lab in the same piece of work. No
  test code comes into this repo** (owner, 2026-12-15). The agent's reading: this concerns the live check's own code; this
  repo's Playwright tests and mock pages are kept as before. What the live test system is: ROADMAP item 5, TESTING.md,
  DEC-065 and DEC-067 to DEC-073.

## Documentation Rules

- **CLAUDE.md lines state rules, with no version tags or mechanism details, so they cannot go stale** (owner,
  2026-10-23). The mechanism belongs in DECISIONS, and a verified result in DEC-031. Show the owner any CLAUDE.md
  diff before committing it.
- **Live-confirmation results live in DEC-031 only**, recorded exactly as the owner reports them, per browser and
  per site. Other docs point there.
- **The repo and its PRs are public, so the owner's chats are named, never quoted** (owner, 2026-11-05). Name a
  conversation by its 8-character id prefix (`ccf551fb`), never by its title or a line of its content, in docs, commit
  messages, PR bodies and acceptance comments alike. A chat tab's title is the chat's title (the browser tools return
  it with the tab list), so it stays out too. Research probes report key names, types and counts only, never message
  content (owner, 2026-11-04).
- **Archived handoffs (`docs/handoffs/`) are dated records: never edit them,** not even for a rename (owner,
  2026-11-12: the ruleset's old name stays in them). Only the current `HANDOFF.md` is kept up to date; it moves to
  `docs/handoffs/` unchanged when the next handoff replaces it.

## Debugging & Mistakes Policy

If you make a mistake or discover something non-obvious during debugging, suggest adding it to this file so the user can decide whether to codify the lesson. Format:

> **Issue:** Describe what went wrong.
> **Correct approach:** What the fix or correct pattern is.
> **Why:** Why it matters / what breaks if ignored.

The user will decide whether it was a minor one-off or a recurring pattern worth documenting here.

## Lessons Learned

> **Issue:** During mutation-verification, `git checkout -- <file>` was used to restore between
> mutants while the fixtures being verified were still UNCOMMITTED — twice in one session. The
> restore resets to HEAD, so it silently destroyed the uncommitted work; three of four mutant
> results measured the wrong code the first time, and a full re-application from conversation
> context was needed both times.
> **Correct approach:** COMMIT the code under test before running any mutate → test → restore
> loop. The restore is then provably returning to the intended state, and the mutation results
> cite a hash.
> **Why:** a mutant run against the wrong baseline produces confident, wrong verdicts — red for
> the wrong reason is indistinguishable from red for the right one in the summary line. (DEC-037.)

> **Issue:** The test harness served mock pages with no charset declaration for an entire
> release. Browsers decoded them as windows-1252, so every LITERAL non-ASCII character in the
> inlined userscript was mojibake in-page ('—' → 'â€”'); only `\uXXXX` escapes survived. It was
> caught only when a new assertion compared a literal em-dash.
> **Correct approach:** `<meta charset="utf-8">` in generated test pages AND
> `contentType: 'text/html; charset=utf-8'` on route fulfillment. If an assertion on a literal
> non-ASCII string fails inexplicably, check `document.characterSet` first.
> **Why:** the mojibake is invisible to every ASCII assertion, so a green suite says nothing
> about it — it is a context mismatch between the file's encoding and the page's decoding.
> (DEC-037 corollary.)
> **Recurred in v12.19 (2026-11-07).** `check-gemini-index` fulfilled its routed page with
> `contentType: 'text/html; charset=utf-8'` but had no `<meta charset>`, and Playwright's WebKit decoded it as
> windows-1252 anyway [the adversarial review on `546ab49`, this Mac]. The mock's Korean question read as mojibake,
> and I3b failed on every WebKit run ("1 check(s) FAILED (webkit, 64 checks, 574.0 s)", I3b only), while Firefox
> passed 64 of 64 (576.9 s); no v12.19 probe had run on Firefox or WebKit until then. Adding the meta tag fixed it
> (`f0cce04` for this probe; `dde0b1a` for check-gemini-history and check-feature-gaps): on `dde0b1a` WebKit
> `--only I3b` passed (2 checks, 3.5 s). The contentType alone does not reach WebKit, so declare both, and run a new
> probe once on all three engines before calling it green.

> **Issue:** A cache-key signature was built from normalized text — three separate review
> rounds each found a collision class: a 200-char truncation cap, case/whitespace folding plus
> markdown flattening (`array[x]` vs `arrayx`), and a bare join delimiter forgeable by text
> containing it (`a␁b` vs `a`,`b`).
> **Correct approach:** identity keys use RAW data with length-prefix framing (`len:text` —
> injective). Normalizers (`_normalizeCompare`, `_normalizeFull`, `_mdFlatten`) are for
> MATCHING two differently-formatted views of the same thing, never for identity. And release
> the cache at every point where its key dies (`ciInvalidate`, `ciBuildIndex` commit) — an
> unreleased dead entry pins the conversation, it doesn't cache it.
> **Why:** a lossy identity key trades a harmless false miss (one recompute) for a harmful
> false hit (serving the previous prompt's data under a frozen stamp). (DEC-038.)

> **Issue:** A fixture fix (the S5 leg reorder) was documented in TESTING.md, CHANGELOG and the
> review artifact before it had actually been applied to the harness — the docs described a
> gate the suite could not fail on. The post-commit mutant battery caught it: the mutant the
> reorder exists to kill sailed through green.
> **Correct approach:** after documenting any fix, run the named killing mutation against the
> COMMIT before trusting the docs. And when a fix adds a REDUNDANT defense (e.g. a release that
> empties a cache a key-check also guards), re-derive every killing mutation — the single-
> defense mutant may now be absorbed and the honest mutation becomes the compound.
> **Why:** DEC-037's silent-non-execution class, self-inflicted mid-review; docs claiming
> untestable coverage are how dead zones are born. (DEC-038.)

> **Issue:** On PR #75 (v12.9), four WebKit jump-acceptance entries that failed on the owner's Mac were filed
> as TESTING.md's documented webkit-on-macos runner episode, because both read `got null` on mac WebKit. That
> claim went into the CHANGELOG, the review record and the PR description. The signatures differed on every
> axis. The documented episode gives up at the ~4.3–5.4s ceiling, intermittently, on a degraded CI runner.
> These gave up at ~1.46s with a healthy frame rate (`raf10` 135–168ms), on every run, on a local machine —
> and CI's newer WebKit passed them.
> **Correct approach:** match a known failure by its SIGNATURE — timing, frame rate (`raf10`), frequency,
> host — not by its name or its error text. Before citing a documented signature, compare each element and
> write down which ones match.
> **Why:** a name match explains a failure away. The real cause stays open, and the wrong explanation spreads
> into every doc that quotes it (TROUBLESHOOTING, "OPEN — Local mac WebKit").

> **Issue:** The Edit tool and inline Bash commands turn `\uXXXX` escapes into the literal character. In
> v12.9 four functional `\u2026`/`\u2192`-style escapes written through Edit landed in the userscript as
> literal characters, and an inline `node -e` script broke when `\u0027` became `'`.
> **Correct approach:** write code that needs `\uXXXX` escapes through a SCRIPT FILE that builds the
> backslash itself (for example with `String.fromCharCode(92)`), then grep the added non-comment lines for
> non-ASCII before testing.
> **Why:** the decoded character looks right in review. The rule that functional non-ASCII must be an escape
> exists because literal characters have broken in-page before (the charset lesson above).

> **Issue:** Diagnosing Claude's frozen turn-counter dots (v12.10 close-out), the first write-up said the
> `pushState` / `popstate` hooks close the panel on Chrome and Firefox and do not reach the page on Safari, so the
> bug was Safari-only. The hook code was read, but not the guard around it: the block runs only
> `if (platform.spa)`, and Claude is `spa: false`. The hooks never run on Claude in any browser. GitHub Codex
> caught it on the docs PR (#79), after the explanation had shaped one of the owner's fix decisions.
> **Correct approach:** before reasoning about what code does on a platform, read that platform's registry entry
> (`spa`, `virtualScroll`, `useOrbital`, the selectors) and every guard between the entry point and the code.
> Label an explanation [code] only once the whole path from the registry to the line is read.
> **Why:** a mechanism that exists in the file but never runs on the platform reads exactly like the real cause.
> And it is most persuasive when it fits the observations, as this one did.

> **Issue:** A short spoken acceptance report ("it passed all the tests") was recorded in DEC-031 as Safari
> passing ChatGPT and Perplexity, listing and jumping. The owner's detailed report the same day said those were
> still owed on Safari. Later reports arrived as templates with unfilled choices ("[PASS / not checked]").
> **Correct approach:** record acceptance per browser AND per site, exactly as reported. A cell nobody named is
> "not reported" or "owed"; an unfilled template choice is not a choice. Ask about each gap, and point out any
> contradiction with an earlier report.
> **Why:** DEC-031 is the only place live status is kept, so an overclaim there has nothing else to catch it.

> **Issue:** Building the turn-counter fix (v12.11), the spec's redraw on every scan was tried first as written.
> The orbital panel sits inside `document.body`, which `startMessageObserver` watches (`childList`, `subtree`)
> with a 500 ms debounced `scanConversation`. Each redraw scheduled the next scan, and that scan the next redraw.
> An idle page with Navigate open produced 744 mutation records in 6 s, against 0 without the redraw [measured,
> Playwright page realm, Chromium and Firefox, scratch build; the gate's A4 later counted 984].
> **Correct approach:** any DOM write that a scan triggers anywhere inside `document.body`, our own panels
> included, writes only when what it draws has changed. Compare with a record of the last draw (v12.11:
> `_ctxDrawnTurns`), not a timer or a throttle. Gate it with an idle-page mutation count that fails on the
> unguarded write (`probes/check-turn-counter.js`, A4).
> **Why:** the loop raises no error and shows nothing. The panel looks right while the page runs a scan every
> half second, so no functional assertion can catch it.

> **Issue:** In the v12.11 work I called the guarded unchanged-list redraw unreachable [code]. Every path I had
> read sets `_navListFingerprint` and `_ctxDrawnTurns` together. But the SSE handlers (`message_delta`,
> `message_stop`; Chrome + Claude) call `orbUpdateContextBar()` without touching the list, so they record a drawn
> counter the list never saw. The adversarial review's regressions lens found it and measured it with an
> instrumented build. By then the claim was in the code comment, TROUBLESHOOTING, the probes README and the
> CHANGELOG.
> **Correct approach:** before calling a branch unreachable, list every writer of each piece of state its
> condition reads, and every caller of each function that writes it. Label it unreachable [code] only once that
> list is complete; until then write "not reached by \<the paths read\>".
> **Why:** an "unreachable" label stops anyone from gating the branch or reasoning about it. A probe that never
> reaches it (this one has no SSE) then passes, and the pass looks like confirmation.

> **Issue:** v12.12's async GM storage path starts at the very top of `acnMain`, before any `var` below it has been
> assigned. The first draft of `acnStoreLoad` read its 2 s bound from a `var ACN_STORE_LOAD_MS = 2000` declared
> further down. Hoisting made the name exist but left it `undefined` at that point, and `setTimeout(fn, undefined)`
> fires at once. So every Safari page would have logged a load timeout and run on defaults, which reads like a
> slow manager rather than a bug. Caught by reading, before any run.
> **Correct approach:** code that runs before the body (the duplicate guard, `acnStoreIsAsync`, `acnStoreLoad`)
> may call hoisted function declarations, but must not read any module-level `var`: give it literals or locals.
> When adding such code, list every identifier it reads and check where each one is assigned.
> **Why:** a hoisted `var` is `undefined` rather than missing, so nothing throws. The code runs with a wrong value,
> and the symptom points at the runtime instead of at the code.

> **Issue:** While adding U11b to `probes/check-usage-state.js` through a Python heredoc, a regex inside the page's
> template literal reached the file as `/\/usage$/` instead of `/\\/usage$/`: the non-raw Python string halved the
> backslash once. The template literal then turned `\/` into `/`, so the generated page held `//usage$/…`, a line
> comment. The stub script stopped parsing, U3–U6 failed with `requests=undefined`, and U7 timed out, all for that
> reason alone. The probe's own comments warn about this trap.
> **Correct approach:** inside a JS template literal every backslash must be doubled in the file, and a non-raw
> Python string halves it once more. Write such edits with a raw string (`r'''...'''`) or from a file, and grep the
> line as it landed. When many unrelated checks fail at once with values like `undefined`, suspect the harness
> before the code.
> **Why:** the failure looks like a broken build under test, and it was the same family as the `\uXXXX` lesson
> above: each layer of quoting the text passes through can eat an escape.

> **Issue:** The cross-tab PR's queue check (G13) first stubbed a slow `GM.getValue` that read storage when it
> ANSWERED, 200 ms after the call. By then the first save had already written, so the second save's read always saw
> it: two overlapping saves were lined up by the stub itself, and a build with no queue at all passed. Measured: the
> no-queue mutant passed G13 until the stub was changed.
> **Correct approach:** a stub for an async read answers with the value as it was WHEN CALLED, the worst case a
> manager can give, and with uneven delays, so a later call can finish first. Then prove the check can fail: run
> one mutant with the mechanism removed and see the check go red before trusting it green.
> **Why:** a stub that reads at answer time serializes what it was meant to race. The check then passes for a reason
> that has nothing to do with the code, and only a mutant shows it.

> **Issue:** The answer-bookmark probe's `mountRow` scrolled the virtualizing mock until a row was mounted and returned
> true at once. Mounting measures the row, so when the scroll event the browser had queued arrived, the mock
> re-rendered at the shifted position and the row was gone: a click on its flag "failed" in R2, and one answer was never
> checked in R1. The probe blamed the build for its own helper's stale read.
> **Correct approach:** a helper that moves the mock must confirm the result after the mock has settled (wait past the
> queued events, then check again, and retry), not right after its own call. Read the mock's state from the feed you
> assert on (`#mock-feed [data-index]`), and treat any mock with height drift as moving under you.
> **Why:** the mock's drift is deliberate (it models the live virtualizer), so a helper that ignores it fails on a
> race that depends on machine speed: the failure looks like the code under test.

> **Issue:** A precondition added to the answer-bookmark probe's R3 required "answer 3 is placed at load". That is the
> FIXED build's behaviour: on v12.13, which places nothing, the precondition failed, so R3 printed INVALID and its eight
> checks never ran on the very build they exist to fail on.
> **Correct approach:** preconditions describe the fixture and the harness (the index loaded, a row mounted, the page
> visible), never the behaviour under test. A requirement on the build's behaviour belongs in a check, where the
> build that lacks it FAILS instead of skipping.
> **Why:** a precondition that only the fixed build meets hides the gate's whole purpose: the old build reports
> INVALID rather than red, and "v12.13 fails N" silently becomes a smaller N.
> **Recurred in v12.18 (2026-11-05).** `check-context-meter` C5 and C8 needed the new ChatGPT meter and plan select as
> preconditions. The run against v12.17 printed 31 FAIL and 3 INVALID (M14, C5, C8) [Playwright Chromium, headless,
> this Mac, 06:22 UTC], and nothing was done about the INVALIDs until Codex Tier 3 round 2 flagged C5 and C8 (reworked
> in `e47aba2` to fail on a build without the meter). Round 3 flagged `check-gpt-fallback` F8, whose precondition was
> the migration's own log line; since `55581c0` the line is part of the check, and v12.17 FAILs it (`moved-lines=0`,
> the legacy key stored). Treat every INVALID on the base build as a gate defect until shown otherwise. A gate that is
> INVALID on both builds measures nothing (F1, the same session: it selected on a prefix every unit carries).

> **Issue:** Phase 1 of the answer-bookmark PR counted `.acn-bm-icon` elements in the page and reported "older answers
> get flags as they mount". The owner reported the opposite from hovering. Both were true: the flag sits at the
> answer's top-right corner, so on an answer taller than the window it is in the DOM, at opacity 1 when hovered, and
> 167 px above the window. The owner's re-test then found every flag by hovering near the answers' tops.
> **Correct approach:** when a finding is about what the user sees, measure what is visible (the element's
> rectangle against the viewport, `elementFromPoint` at its centre, the computed opacity under a real hover, a
> screenshot), not only that the element exists. Report a DOM count as a DOM count.
> **Why:** "the element is there" and "the user can see it" are different contexts, the same family as the
> measurement-context table in CLAUDE.md, and mixing them sends a correct report and a correct measurement into an
> argument neither can settle.

> **Issue:** The answer-bookmark probe's first twin check (A18) could not fail. Seed T was made on answer 2, whose row
> is mounted at load, so the proof pass bound T to answer 2's uuid before any twin comparison ran, and mutant M6 (the
> twin bug restored) passed the gate. The first 10-mutant battery let it through.
> **Correct approach:** a fixture for a rule between two records must keep the record in the state the rule is about
> while its counterpart is on screen. For twins, that means unbound: T was re-minted on answer 16 (row 30), with the
> twin tested at row 3. Then run the mutant that removes the rule, and keep the fixture only if that mutant fails.
> **Why:** an earlier mechanism (here, proof binding) can resolve the case before the rule under test is reached.
> The check then passes on every build, and only a mutant shows it.

> **Issue:** v12.15's first Perplexity text key compared letters and digits only, to make a question whose bubble
> renders its markdown match its `query_str` (live: Q10 never arrived). It did, and it also made an edit from "10+2"
> to "10/2" read as the indexed question: the compare's other job, telling an edit at the same ordinal from the
> indexed question, was gone. GitHub Codex caught it; fixing it found `_mdFlatten` deleting every parenthesis too.
> **Correct approach:** when you loosen an identity compare to fix a false mismatch, add a check that it still rejects
> a meaningful edit (`check-ix-jumps` J17–J17c), and drop only what the other side was measured to change, never a
> whole character class.
> **Why:** a compare has two jobs, matching the same thing and rejecting a different one, and a fix aimed at the first
> is tested only against the first. The second fails silently: nothing goes stale, so nothing refetches or warns.

> **Issue:** The live Chrome check found a Perplexity question by the first 60 characters of Navigate's text. Three
> ChatGPT questions opened with the same shell prompt, and Navigate truncates long questions with "...", so the helper
> matched none or several, and it reported misses that were not there.
> **Correct approach:** before trusting a test helper's result, confirm its matcher selects exactly one node, by the
> message's own id or turn key where there is one, and make it report how many it found.
> **Why:** a helper that silently picks the first of several matches turns its own ambiguity into a finding about the
> code under test.

> **Issue:** `check-ix-jumps` J15's mock released its scroll pin for 1 ms after a wheel event, keyed on `Date.now()`.
> Locally the scroll usually landed in a later millisecond; once in CI (`firefox on ubuntu-latest`) it landed in the
> same one, the pin never fired, the jump truly landed, and J15, which expects the cap-out, failed. A re-run passed.
> Not CI-only: in v12.16's final run on this Mac [Playwright, headless, `--only J15`, three runs per build and engine],
> J15 failed 1–2 of 3 on Firefox and WebKit, on v12.15 and v12.16 alike (TROUBLESHOOTING, "Seen locally too").
> **Correct approach:** a mock's behaviour must not depend on how two events fall within a clock tick. Model the site's
> rule as an ordering (pull back every scroll, or the next one), not a millisecond window.
> **Why:** a window that is always open or always shut on a fast machine is a coin flip on a slow runner, and the
> failure reads like a bug in the code under test (TROUBLESHOOTING, the J15 entry).

> **Issue:** v12.16's final-run script wrapped each probe in `timeout 900`. macOS has no `timeout` command, so all 42
> probe runs (14 probes × 3 engines) exited 127 in 0 s, and the background job still reported exit 0.
> **Correct approach:** on this Mac use no wrapper (what the re-run did) or `gtimeout` (GNU coreutils; not part of
> macOS). Read each probe's rc and its "all checks passed" line, never only the job's exit.
> **Why:** a wrapper that cannot run fails before the work starts, and the job around it still looks green (the
> "success signal from a wrapper" shape in CLAUDE.md).

> **Issue:** Rewriting `package.json` with Python's `json.dumps(d, indent=2)` turned the description's em dash into
> `\u2014`: the default `ensure_ascii=True` escapes every non-ASCII character, so the diff touched a line the change
> was not about.
> **Correct approach:** write JSON back with `ensure_ascii=False`, indent 2 and a trailing newline, then check that
> `git diff` shows only the intended key.
> **Why:** the file still parses, so nothing fails; the escape lands silently in the commit.

> **Issue:** The v12.16 live check on Gemini [Chrome + Tampermonkey, the owner's profile, `48d9665`] read
> `data-acn-count` after switching chats in the sidebar and got nav=1 with 9 turns mounted, unchanged for 12 s.
> `pushState` closes the panel, and `orbPopulateNavigate` runs only while Navigate is the open panel, so a closed
> panel keeps the previous chat's count; it read right once the Navigate dot was clicked. The same script picked chats
> by sidebar position, and opened different chats from the ones intended.
> **Correct approach:** open Navigate before reading `data-acn-count` or the item rows, and pick chats by title or
> id, never by sidebar index.
> **Why:** a stale count from a closed panel reads like a scan bug, and the hunt goes after code that is working.

> **Issue:** On 2026-10-31 a WebFetch summary misstated claude.ai's context-window table (Opus 4.6 at 500K for Claude
> Code, Haiku 4.5 at 200K in chat); the raw page said otherwise. Older help articles (7996848, 7996856) now return
> 404, and third-party posts quoting them, such as "Sonnet 4.6 is 1M on the free tier", are stale and conflict with
> the current article.
> **Correct approach:** quote an external source from the raw page (curl the HTML or `.md`), never from a fetch
> tool's summary, and record the page's modified date with the quote.
> **Why:** a summary is a second model's reading; a wrong number in it looks exactly like a sourced one.

> **Issue:** Two v12.16 gates went wrong through the mock, not the code. The Claude far-jump mock appended the pinned
> tail right after the mounted window, so from the top row 292 sat 2,792 px away (with `tailAtEnd`, 330,542 px, where the tail sits live) and moved
> with every write: the correct fix chased it to the 4-write cap and showed a toast, which made the fix look broken
> (`tailAtEnd` puts the tail where it is live). Gemini's H10 first modelled `content-visibility` with a guessed
> 120 px estimate and no scroll anchoring: the fixed build failed its own gate, hitting the cap 212 px off while
> `scrollHeight` grew 5,168 → 6,284 under its writes. With the live computed CSS copied in (`contain-intrinsic-size:
> auto 500px`, `overflow-anchor: auto`), H10 passed on v12.15 too, so it was not a gate at 500 px; it now runs at
> `cvEstimate: 120` with the live anchoring, and the half-view reveal margin is assumed, not measured.
> **Correct approach:** build a mock's model of a live behaviour from live computed values (the CSS, the geometry,
> where the rows sit), not a guess. Before trusting a red or green gate, check the mock's geometry against the live
> measurement, run the gate on the old build and the fixed one, and where a parameter departs from the live value to
> make the gate discriminate, say so beside it.
> **Why:** a mock that differs from the site can make a correct fix fail or a broken build pass, and either result
> reads as a finding about the code under test.

> **Issue:** v12.18's multi-agent review was still verifying when the session applied Codex round 1's fixes to the same
> working tree. The review was a Workflow of 57 agents, told it was reviewing "an uncommitted change" (2026-11-05,
> launched 05:34 UTC, finished 06:09). The fixes changed the userscript at 06:04–06:05 UTC and `check-context-meter.js`
> at 06:06. Three of the review's six refutations were measured on the edited tree: the skeptics of two findings could
> not find the quoted ChatGPT notice code ("not in the file"), because round 1 had just rewritten it, and on a third a
> skeptic wrote "Someone edited the file while I was reviewing". Both ChatGPT findings were real on the build the
> finders read (a plan and a mode change named only the plan; a plan change that kept the window gave no notice).
> Round 1's rewrite fixed both as a side effect, and the review record first counted them as "refuted", with no gate.
> **Correct approach:** give a review a frozen tree. Commit (or copy to a worktree) before launching it, name that
> commit in the prompt, and apply no fix to that tree until every reviewer has returned. If reviews must overlap,
> check each refutation against the commit the finding was made on before recording it.
> **Why:** a refutation measured on a different tree reads exactly like a false positive, so the defect drops out of
> the record.

> **Issue:** The v12.18 docs draft (2026-11-05) held reconstructions written as record. It said the owner chose the CI
> stopgap "from four options"; three of them were never offered (the question offered three: raise the ubuntu cap to
> 50, split the probes into their own jobs, or both). The digest the draft came from held only the chosen option, and
> the agent recovered the real three from the session's `.jsonl` before committing. The flag-sync entry listed three
> "solutions considered" that nobody weighed: the fix came straight from gate F2 and the multi-agent review's F5. Some
> counts came from memory: "about 20" mutants where there were 16 (m1–m16), and an `n=82` that no output contains. A
> four-reader fact-check of the draft against the transcript, git and the code found 33 errors before `3ccf84b`, and a
> whole-transcript audit found 48 more gaps (`27af348`).
> **Correct approach:** quote the options the owner was offered, and the answer, from the question's tool input and
> result in the transcript, never from a digest, a summary or memory. List only the alternatives the session weighed,
> or write that none were. Take every count from its artifact (the mutant files, the probe output). Fact-check a docs
> draft against the raw transcript, git and the code before committing it.
> **Why:** a record's numbers and alternatives are read as measured. A plausible reconstruction reads exactly like a
> record, and every doc that quotes it repeats the error.

> **Issue:** `check-gpt-fallback` F8 drives Safari's async GM path through a stub, and its first seed stored
> `acn-bookmarks-v1` as is. On that path GM storage holds each value as JSON text (`acnStoreLoad`, `acnPersist`), and
> the bookmark store's value is already JSON text, so its real stored form is encoded twice (DEC-049). With the seed
> encoded once, F8 printed INVALID (`ready=true moved-lines=0`) on the FIXED build and on its mutant m13 [Playwright
> Chromium, headless, this Mac, 2026-11-05 15:50 UTC]. With the seed encoded once more, F8 passed on the build and m13
> FAILed it (`stored=["dddddddd"]`, 15:52 UTC).
> **Correct approach:** a stub stores what the real code path stores. A probe that seeds the async (Safari) path
> writes `JSON.stringify` of the value the sync path holds. Run a new gate on the fixed build first: INVALID there is a
> harness defect.
> **Why:** a seed in the wrong encoding leaves the build nothing to act on, so the gate cannot tell the fixed build
> from the old one.

> **Issue:** Installing the v12.19 G0 probe in the owner's Chrome (macOS, Chrome + Tampermonkey 5.5.1, the owner's
> profile, 2026-11-05), the AppleScript that presses Tampermonkey's confirm button reported "pressed Install in" the
> window of the owner's Perplexity thread `de5dd7ce`, not the confirm page. Two defects in the script. AppleScript's
> `contains` ignores case by default, so a window title that merely mentions a userscript passes a "Userscript"
> test. And the script read `name of target` AFTER the press: the confirm tab had closed, so the window's title was
> already the next active tab's. The press itself was Tampermonkey's Install (the script presses once, and G0 was
> installed), but the report named the owner's thread and cost a read-only check of the accessibility tree before
> that was known.
> **Correct approach:** wrap the window-title test and the button-name test in `considering case … end considering`;
> capture the matched window's title into a variable BEFORE the press and report that variable; then verify the
> install on the site itself (`[data-acn-version]`, or the installed script's own marker), never by the window title
> afterwards.
> **Why:** the owner's windows hold their own chats, whose titles can mention this project; a case-insensitive match
> can press a button in one of them, and a title read after the press names the wrong window even when the press was
> right.

> **Issue:** Building v12.19 (2026-11-06/07), the agent put its own amendments to the owner's spec (M1, M2, K5, K8)
> into three workflow prompts under the heading "OWNER-LEAD AMENDMENTS (binding, override the plans)". The owner had
> not seen them. The subagents repeated the label: three commit messages say "owner amendment M1" (`7f2cce1`,
> `3412bff`) or "M2" (`a3ae035`), and the docs commit `546ab49` carried it into 7 lines (DECISIONS, CHANGELOG,
> architecture.md, ROADMAP, probes/README), two of them saying the owner accepted K5's deviation. The adversarial
> review flagged it (WARN docs-owner-attribution) and `f0cce04` corrected every line, yet `f0cce04`'s own body calls
> stopping a verifier for time "the owner's call"; the owner had said only "do it faster". DEC-063 corrects the
> commit messages, which stay as they are. The owner approved the four amendments on 2026-11-07, after the build.
> **Correct approach:** in every prompt, commit body and doc, name who made each decision, with the date ("the
> agent's amendment (2026-11-06), for the owner's review"; once approved, "decided by the agent during the build,
> approved by the owner on 2026-11-07"). Write "the owner's" only where an owner message says so, and quote it. A
> prompt's binding heading names the owner only when the owner wrote what is under it.
> **Why:** subagents copy a prompt's labels as facts, so one wrong label reaches every file the run writes, and a
> pushed commit body cannot be corrected without rewriting history. Crediting the owner with a choice they never made
> is the same overclaim as recording an acceptance more strongly than it was reported.

> **Issue:** v12.19's read-only Phase 1 [Chrome page realm, the owner's profile, 2026-11-05] sent 30 POSTs of Gemini's
> history read `hNvQHb` without asking (page sizes 1, 10 and 100; 4 of them read other chats). The handoff said "GETs
> are fine … Ask before anything that sends". The desk review flagged it, and the owner approved the 30 afterwards
> (spec decision 4: "Your 30 Phase 1 calls are fine").
> **Correct approach:** treat any POST as sending, a read RPC included: ask before probing it live, with the number of
> calls and what each one reads. A GET of the site's own JSON stays fine (TESTING.md, "Measuring").
> **Why:** that a POSTed RPC only reads is a claim about the server, which the agent cannot check from the client; the
> owner's rule is about what the agent sends from their account.

> **Issue:** In v12.19 the owner's spec arrived queued while the agent was working (2026-11-06 04:02 UTC). Before
> reading it, the agent wrote a draft probe (`probes/gemini-history-check.user.js`: `GM_xmlhttpRequest` and
> `unsafeWindow` grants, `@connect gemini.google.com`, a paging check). The spec asked for a different probe (G0: one
> page-size-1 read per transport, the token from inline script text, never page globals), and the untracked draft was
> deleted two minutes later.
> **Correct approach:** before writing anything after a long turn, read every queued owner message: a spec can arrive
> mid-turn and change the scope.
> **Why:** work built before the spec is read follows the agent's guess at it. Here it cost one deleted file; a draft
> already committed or installed would have needed undoing in the owner's tree or browser.

> **Issue:** v12.19's gate I11d streams an answer into the Gemini mock and counts the newest-page reads it costs. Its
> first version wrote a chunk every 500 ms. The message observer's trailing debounce is also 500 ms, so no scan ran
> until the stream stopped, and the gate passed on any build [Playwright Chromium, headless, this Mac, `fd42664`]. At
> 1 s steps it discriminates: the build before the fix (`60516b1`) made 4 reads, and the fixed one (`cf91e23`) 2, at
> 1 s and 39 s.
> **Correct approach:** a gate for behaviour DURING a stream spaces its mutations wider than every debounce between
> the mutation and the code under test. Prove it fails on the build without the fix before trusting it.
> **Why:** a debounce turns a fast stream into one event at its end. The mid-stream path never runs, so the gate
> passes without testing anything, like the stub lessons above.

> **Issue:** v12.19's Gemini pager needed three hidden-tab fixes, each found after the one before was done
> [Playwright Chromium, headless, this Mac]. The landing ran, and toasted, in a hidden tab (`2a75498`, gate I12i: FAIL
> on `3412bff`, 2 of 2 runs by the commit's body, 1 of 1 by the probe's comment). "Load full history" let the
> tracker's 8 s timer decide the start while hidden (`57cba35`, F9). The pager's wait clock counted the hidden gap at
> the first visible poll (GitHub Codex comment 4503051633, `c98b2d5`, F12): on `3841805` the load ended `timeout`
> 106 ms after the tab was visible again.
> **Correct approach:** when a flow must not act in a hidden tab, list every stage that can finish while hidden (each
> timer, clock, decision and landing), and gate each one. A headless probe can do it: override
> `document.visibilityState` and `document.hidden` with `Object.defineProperty` in the page realm (I12i, F12).
> **Why:** fixing one stage leaves the others, and each is found only by the next review. "Headless probes cannot
> cover a hidden tab" no longer holds.

> **Issue:** Two gate-id slips in PR #94. The babysit brief named two new gates F9 and I12l, but both ids were already
> taken in `check-gemini-index.js` (F9: a hidden tab during a load; I12l: the per-jump page cap); the fix agent found
> this and named them F12 and I12m (`c98b2d5`). And re-running the touched gates, `check-ix-jumps --only K` ran only
> the E guard and printed a pass: that probe matches `--only` against exact fixture ids (`check-ix-jumps.js:401`), so
> no K check ran. `check-gemini-index` matches by prefix (`:463`; `I1` also runs I10–I19), and its `--proof` mode
> reports INVALID when no `[new]` check ran (`e7aa36f`).
> **Correct approach:** before naming a gate in a brief, a commit or a doc, search the probe for the id. After any
> `--only` run, check that the expected checks actually ran: compare the summary's check count with the ids asked for,
> and on a probe that matches exactly, spell the ids out (`--only K1,K2,K3,K4,K5,K6,K7,K8`).
> **Why:** both slips point a record at checks other than the ones named. A doc or a run that cites a reused id
> points at the wrong gate, and the collision shows only when someone reads the probe. A filter that selects nothing
> leaves only the always-on guard; the guard passes, so an empty run reads green.

> **Issue:** Gate I12c asserted "no scroll write for 3 s" after a stalled Gemini jump, sampling `scrollTop` while the
> view sat at 0. A pager mutant writing `scrollTop = 0` every 100 ms for 6 s passed it (`--only I12c`, 23.1 s): at 0,
> a write of 0 changes nothing the sensor reads [the adversarial review on `546ab49`; Playwright Chromium, headless,
> this Mac]. `b6f1aa2` moves the view 400 px off the top first and asserts that the minimum `scrollTop` stays above
> 50; the mutant then fails (min 0).
> **Correct approach:** put a "nothing writes X" sensor where the forbidden write would change X. Move the state off
> any boundary (top, bottom, a clamp, an empty value) before sampling, and prove the gate with the mutant.
> **Why:** at a boundary the forbidden write and no write read the same, so the gate passes on the bug it exists to
> catch.

> **Issue:** Two shell slips on this Mac (bash 3.2.57), 2026-11-07. A quick check launched as
> `Q=… && mkdir -p $Q && (npm test …) & …` never started its two probe runs: Q was set only inside the backgrounded
> list, so the other jobs wrote to `/index.log` and `/wk.log`, the logs never appeared, and only the wrapper's exit 1
> said anything (this cause is inferred, not confirmed). Later a nested `$(…)` command was refused (exit 126), and
> sourcing `FILE=…` failed on a filename with a space and parentheses.
> **Correct approach:** put any multi-step or backgrounded shell in a script file in the scratchpad. Set variables on
> their own line before anything is backgrounded, and quote every path. Then check that each job's log exists and ends
> with its result line.
> **Why:** a job that never starts looks like a slow one until the wrapper exits, and the work is simply missing
> (CLAUDE.md, "a success signal from a wrapper").

> **Issue:** PR #94's live checks reinstalled 12.19 over 12.19 twice [the agent's live checks: Chrome + Tampermonkey
> 5.5.1, the owner's profile, visible tab, 2026-11-07]. `[data-acn-version]` and the served file's sha256 (TESTING.md,
> "Installing a build") say which version runs and which file was served; neither proves which build the tab runs.
> The self-check log line sits at user.js:4069 in both `3841805` and `597ebfe`, so it cannot tell them apart.
> `[ACN] paging … end=` is at 8287 in `3841805` and 8290 in `597ebfe` (`… start` at 8318 and 8321), and the
> console's 8290 confirmed that the A/B ran `597ebfe`.
> **Correct approach:** before a same-version Reinstall, run
> `git show <sha>:ai-conversation-navigator.user.js | grep -n` on both builds for the log lines the check will
> produce, and pick one whose line number differs. After the install, reload and read that line's source position in
> the console.
> **Why:** a tab still running the previous build reports the same version and logs the same text. The check would
> then record the old build's behaviour as the new one's.

> **Issue:** Two readings from claude-in-chrome's readers were wrong or empty [Chrome, the owner's profile, Gemini].
> In Phase 1 (2026-11-05, chat `96b519c1`) `read_network_requests` reported a scroll-triggered history page as 503;
> Resource Timing in the same tab read 200 for both page calls, and 10 more turns arrived. In the A/B (2026-11-07)
> `read_console_messages` returned "No console messages found" for a jump made before its first call. TESTING.md
> already records the same first-call limit for the network reader.
> **Correct approach:** call both readers once before the action under measurement. Cross-check any status or timing
> with `performance.getEntriesByType('resource')` in the page realm.
> **Why:** an empty or wrong tool reading looks like a reading of the page. The 503 would have read as Gemini refusing
> the request.

> **Issue:** PR #94's milestone (`npm test`, every probe, the Gemini index probe on three engines and `--proof`; about
> 80 min) first ran as a workflow agent. The harness made it return about 5 min in ("Milestone run INCOMPLETE: the
> harness made me return while the sequential run was still going"), and its task text named a stale HEAD
> (`434a886`, not `3841805`). Re-run as `milestone/run.sh` (a read-only background script in the session's resume
> folder: three lanes, a log per run and a SUMMARY), it finished green in 37 min (2026-11-07 13:33–14:10 EST).
> **Correct approach:** run a long suite as a plain background script that writes one log per probe and a summary.
> Name the commit it must run on inside the script, and check `git rev-parse HEAD` against it. Then read the logs.
> **Why:** an agent's turn can end before the run does, and a brief written earlier can name the wrong commit. A
> script outlives both and leaves an artifact to check.

> **Issue:** Four times in v12.19 the agent wrote a time into its notes without reading a clock, and each was wrong:
> "~23:20 EST" for an owner message sent at 23:57, "~11:10" for ~11:03, "~11:25 EST" for the PR's opening at
> 11:11:59, and the resume notes' "~12:30 EST" for 12:18. It also told the owner a step was "about 45 minutes in"
> when it was about 19.
> **Correct approach:** take every time and duration from a clock and subtract: `date -u`, `git log --format=%ad`, or
> the tool's or the transcript's own timestamps.
> **Why:** a resumed session and the docs trust the notes, and a remembered time there is read as measured (the
> lesson on the v12.18 docs draft above).

> **Issue:** Two of the agent's live readings counted the wrong thing [the agent's live checks: Chrome + Tampermonkey
> 5.5.1, the owner's profile, visible tab, chat `96b519c1`, 2026-11-07]. Jumping to Q1 on `dde0b1a` and `3841805`,
> it sampled `data-acn-paging-pages` every 50 ms: the attribute peaked at 2 while the loaded count went 10 → 32, three
> pages (+10, +10, +2). The script's own end line, read later at `597ebfe`, said `end=found pages=3 loaded=32`; why
> the attribute read low is unmeasured. In the export check of `dde0b1a`, it intercepted the export's blob URL and
> fetched it from the page realm. The blob had been made in Tampermonkey's world, so the fetch threw `TypeError`, and
> the helper's fallback string "ERR TypeError" was read as a 13-character export. The real check came from the file
> in `~/Downloads`: 137,815 bytes, "Messages: 64 (32 user, 32 AI)".
> **Correct approach:** count with the authoritative signal, the script's own log line
> (`[ACN] paging … end=… pages=N`), with the console reader started before the action; use a sampled attribute only
> as a second reading, and say that it was sampled. A measuring helper reports failure in a field no result can take
> (`{ok: false, err: …}`), and its caller checks that field before reading any value: a fallback or error string is
> a failure, never data. For an export, check the file itself, by modification time and size.
> **Why:** a sample misses any state shorter than its interval, so a sampled maximum is a lower bound, not a count.
> And a fallback string has a length and a type like real data, so it passes a shape check and reads as a result.

> **Issue:** CLAUDE.md rule 7 said to run `npm test` and the probes "after any change", and the v12.19 spec said
> "after every code change". The agent applied both to every build step and, by its own choice, added a verifier per
> step. Each step took 60–90 min, and the build about 15 h (2026-11-06/07); the verifiers did catch two majors (the
> timeout loop and the hidden-tab landing). The owner meant milestones: "run full suite only at milestones, drop
> per-step verifiers. i thought i had it at every milestone already" (2026-11-07). Rule 7 now says so (`434a886`).
> **Correct approach:** when the literal reading of a written rule multiplies a task's time, give the owner the cost
> of each reading before choosing one. For the suite the rule is now explicit (agent_docs/testing.md, "When to run the
> whole suite"): each build step verifies with its own gates and the probes related to it, and the full suite and
> every probe run once per stage, not after every step.
> **Why:** the cost of a misread rule grows with every step it applies to, while the question costs one message.

> **Issue:** a U10 probe comment was drafted as "every failure routed back before that index landed, every pass after"
> from 2 failing and 3 passing traces (the CI rebuild, 2026-11-11). A scripted check over 25 traced runs found a pass
> that also routed back before Navigate's *repaint*, the stand-in the claim had used. The precise claim (the gap
> from the index request: failures 6–10 ms, passes 13–20 ms) replaced it before the commit (`40ba5d5`).
> **Correct approach:** write counts ("the 3 failures …, the 22 passes …"), not "every", and only after a scripted
> check over the whole sample agrees. Measure the precondition itself (the response delivered), not a later signal
> that follows it (a repaint).
> **Why:** a universal claim from a handful of samples reads as a finding, and the one counter-example it hides is
> exactly the case a future reader will hit.

> **Issue:** DEC-064 first listed the skipped stage-end local run under "Not run for this PR", after the agent had told
> the owner it would leave that out unless told otherwise (2026-11-11). Caught on re-reading the doc and removed
> (`fc0f1f5`).
> **Correct approach:** before committing docs, re-read them against what the conversation promised the owner, not
> only against the code and the measurements.
> **Why:** a doc that contradicts what the owner was told costs trust even when the fact in it is true, and the owner
> may never re-read the line to notice.

> **Issue:** the owner skipped the stage-end local run for one PR (2026-11-11); the agent saved that as a memory rule
> for CI-only PRs. The owner: "don't, don't save it … just leave the setting as is, but just don't run it this time."
> The memory was reverted entirely, its timestamp included.
> **Correct approach:** a call the owner makes for one PR applies to that PR only. Do not turn it into a rule, a memory
> or a doc line about future work unless the owner says to; record only what was done, as the owner phrased it.
> **Why:** a one-time exception saved as a rule silently changes every later session's process, and the owner may
> have reasons for the exception that the agent has not seen (here, a different approach to CI still to come).

> **Issue:** a scratch trace harness injected a script into `check-usage-state`'s page through its template literal
> with a regex `/^https:\/\/claude\.ai/`. Inside a template literal `\/` becomes `/`, the script threw a syntax error,
> and every traced run "failed" with `window.__T is not a function` (2026-11-11). The probe's own comments record the
> same trap twice before.
> **Correct approach:** inside a template literal that becomes page code, use string methods (`split`, `indexOf`,
> `String.fromCharCode`) instead of backslash regexes, and evaluate the block once on its own (`setContent` + a page
> error listener) before trusting what it reports.
> **Why:** the escape is consumed silently by JavaScript before the page ever sees the code, so the failure shows up
> far from its cause, as a harness that "always fails".

> **Issue:** the CI rebuild's plan, DEC-064, the workflow's comment and the lane script all counted a concurrency slot
> for `claude-code-review.yml` on every PR push, from its `on: pull_request` trigger (2026-11-11). The docs sweep found
> it `disabled_manually` on GitHub (last run 2026-02-23): it takes no slot. The same sweep found the peak was 18 jobs at
> once, not 19, because `changes` runs before the others and `ci-ok` after (2026-11-12).
> **Correct approach:** a workflow file's trigger is not evidence that it runs. Check its state with `gh workflow list`
> (and its recent runs with `gh run list --workflow <file>`), and count concurrency from the jobs' `needs:`, before
> building a capacity budget on either.
> **Why:** a disabled workflow looks exactly like an active one in the repo, and a budget built on it is wrong in a
> direction no CI run will ever flag.
