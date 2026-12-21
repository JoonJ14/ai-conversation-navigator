# AI Conversation Navigator

A browser userscript that adds an orbital navigation system to long AI chat conversations. Quickly jump to any of your previous questions with a single click.

Demo Video: https://www.youtube.com/watch?v=4Viu418UKwc

If you are like me, I just go on and on with chat ai, learning one thing and it spurs another questions. Which is good in a sense I am constantly learning, but it turns out to be one very long conversation script. I know that the models have to compress and save it to memory and I should start another chat to save token consumption, but I just continually ask in chat and it kinda shows the flow of thought and learning. I just like it this way, what can I say. So it becomes troublesome trying to go back to chat ai's previous answers, I have to play the guessing game of "I think you said something about this here somewhere...". I thought soon OpenAI or Anthropic would add simple feature on the scroll bar to show my previous questions and I can "jump" to that part of conversation, but it hasn't came out yet, so I decided to make my own, for now. 

I still think they should make a feature like this for each of their company, which will show their different design philosophies and many other features that could come with this concept. For example, while testing I just found out that Grok does have feature similar to this, with modern line design and summary of the question popping up. Exactly what I'm talking about, like I still wonder why other companies are not implementing it. I think its necessary design, especially for people who have prolonged conversation with those ai models and interact with it daily. I'll still be building my product to be used all across different web browsers and ai models, but I do think in near future that each company should and will come out with their own feature for this, and like I wouldn't be mad getting replaced. I'd be excited to see how each company has different philosophies and approach to thinking how us humans can maximize utility and efficiency with those ai models.

But until then, I'll just keep making, building, and improving this project. Stay tuned.


![Version](https://img.shields.io/badge/version-12.22-blue)
![License](https://img.shields.io/badge/license-MIT-green)

## Supported Platforms

### AI Chatbots

<img src="assets/orbital-demo.gif" alt="AI Conversation Navigator demo" width="600">

| Platform | Icon | Color | Status |
|----------|------|-------|--------|
| [Claude](https://claude.ai) | ✳ | 🟠 Orange | ✅ Supported |
| [ChatGPT](https://chatgpt.com) | ⏣ | ⚪ White | ✅ Supported |
| [Grok](https://grok.com) | X | 🔴 Red | ✅ Supported |
| [Gemini](https://gemini.google.com) | ✦ | 🔵 Blue | ✅ Supported |
| [Perplexity](https://perplexity.ai) | ✳ | 🩵 Teal | ✅ Supported |

### Coding Agents (Web)

| Platform | Icon | Color | Status |
|----------|------|-------|--------|
| [Claude Code](https://claude.ai/code) | ✳ | 🟠 Orange | ✅ Supported |
| [Codex](https://chatgpt.com/codex) | ⏣ | ⚪ White | ✅ Supported |

I use those coding agents mostly in terminal CLI, and I find them incredibly effective there too. Or inside the terminal of VS fork IDEs, like Cursor or Antigravity. Claude code on web is only a research preview, and codex even has a separate app for mac OS. However, I do think web version also has its merits and I do use them too, so I thought I'd add support on anyway.

### AI App-Builder Platforms

<img src="assets/replit-demo.gif" alt="AI Conversation Navigator demo on Replit" width="600">

| Platform | Icon | Color | Button Style | Status |
|----------|------|-------|-------------|--------|
| [Bolt.new](https://bolt.new) | ⚡ | 🩵 Sky Blue | Ghost Notch (left-chat) | ✅ Beta |
| [Lovable](https://lovable.dev) | ♥ | 🟣 Violet | Ghost Notch (left-chat) | ✅ Beta |
| [Replit](https://replit.com) | ⠕ | 🟠 Red-Orange | Ghost Notch (left-chat) | ✅ Beta |
| [V0](https://v0.app) | ▽ | ⚪ White | Ghost Notch (left-chat) | ✅ Beta |
| [Base44](https://app.base44.com) | ⬢ | 🟣 Indigo | Ghost Notch (left-chat) | ✅ Beta |
| [Emergent](https://app.emergent.sh) | e | 🟢 Emerald | Ghost Notch (left-chat) | ✅ Beta |
| [Firebase Studio](https://studio.firebase.google.com) | ✦ | 🟠 Dark Tangerine | Standard (right-edge) | ✅ Beta |
| [ReMynd](https://remyndai.com) | Desktop app that gives your computer local photographic memory for you and your AI agents; works with Claude Code, Codex, or any MCP agent. | - | - | - |

> **Beta Notice:** The initial support for these app-builder platforms was developed using **mock DOM testing** — we built replica HTML pages based on open-source forks and research, then validated our selectors against those replicas with automated Playwright tests (see [TESTING.md](TESTING.md)). Later, we created free accounts on each platform to test against the live sites and refine the selectors they use for the questions we ask. This means the selectors are informed by real DOM inspection, but these platforms update frequently and may change their HTML structure at any time. **If you try it and run into problems, please [open an issue](https://github.com/JoonJ14/ai-conversation-navigator/issues) describing what you see.** Your real-world feedback is exactly what will help us fix selectors and make this work well. We genuinely welcome it.

> **Note on icons:** Each platform's button uses a common Unicode symbol that *evokes* the platform's branding rather than the actual company logo. This avoids any trademark or copyright concerns. See [Icon Choices](#icon-choices) for details.

## Supported Web Browsers

Chrome, Firefox, Safari, Edge


## Installation : Trust me, it's really not much.

### Step 1: Install a Userscript Manager

Install one of these extensions for your browser:

- **Chrome/Edge**: [Tampermonkey](https://www.tampermonkey.net/) Download the first one you see for Chrome 120+
- **Firefox**: [Tampermonkey](https://www.tampermonkey.net/) (recommended) or [Greasemonkey](https://www.greasespot.net/) (may work but untested)
- **Safari**: [Userscripts](https://apps.apple.com/us/app/userscripts/id1463298887) (You can use tampermonkey with Safari too, but unlike Chrome and Firefox, you have to buy tampermonkey in app store for $2.99. Userscript is free and the script runs on it, with some limits listed under Step 2 → Safari, so you don't have to pay, unless you already bought it.)

### Step 2: Browser-Specific Setup

Some browsers need extra configuration before userscripts will work. **Find your browser below**, follow those steps, then move on to [Step 3](#step-3-install-the-script).

> **Firefox users:** No extra setup needed — skip straight to [Step 3](#step-3-install-the-script).

<details>
<summary><strong>Chrome</strong></summary>

Chrome requires **Developer Mode** enabled for Tampermonkey to run userscripts:
1. Make sure you downloaded tampermonkey on Step 1
2. Go to `chrome://extensions/` or press the puzzle button right next to the URL bar, and click "manage extensions"
3. Toggle **"Developer mode"** ON (top-right corner)
4. Find **Tampermonkey** → click **Details**
5. Scroll down and toggle **"Allow User Scripts"** ON
6. Click **"Relaunch"** if Chrome prompts you or refresh 
7. Go to Step 3

</details>

<details>
<summary><strong>Edge</strong></summary>

Edge is built on the same engine as Chrome, so the setup is very similar.
1. Make sure you downloaded tampermonkey on Step 1
2. Go to `edge://extensions/` or press the puzzle button right next to the URL bar, and click "manage extensions"
3. Toggle **"Developer mode"** ON (mid-left side of the screen)
4. Find **Tampermonkey** → click **Details**
5. Scroll down and toggle **"Allow User Scripts"** ON
6. Click **"Relaunch"**  if Edge prompts you or refresh 
7. Go to Step 3

</details>

<details>
<summary><strong>Safari</strong></summary>

After installing [Userscripts](https://apps.apple.com/us/app/userscripts/id1463298887), Safari will ask which websites the extension can access.

**Recommended: Per-Site Permissions (default)**

Grant access only to the AI chat sites you use:

1. Open Safari → Settings → Extensions → Userscripts
2. Under "Permissions", set to **"Ask for Each Website"** (this is the default)
3. Visit each AI site you use ([claude.ai](https://claude.ai), [chatgpt.com](https://chatgpt.com), [grok.com](https://grok.com), [gemini.google.com](https://gemini.google.com), [perplexity.ai](https://perplexity.ai), [bolt.new](https://bolt.new), [lovable.dev](https://lovable.dev), [replit.com](https://replit.com), [v0.app](https://v0.app), and others from the [Supported Platforms](#supported-platforms) list)
4. When Safari asks, click **"Always Allow on This Website"**
5. You can set **"Deny"** for all the other sites after you have added all the AI sites you use in 3. If not, userscript will keep asking for any other new website you visit, which can be annoying

This way the extension only has access to the specific sites you approve.

**Alternative: Allow on All Websites**

If you prefer not to approve each site individually, you can set the extension to **"Allow on All Websites"** — and it is still safe. Here's why:

1. **`@match` rules are enforced by the extension** — The script's metadata declares exactly which URLs it should run on (`claude.ai`, `chatgpt.com`, `grok.com`, `gemini.google.com`). Userscripts.app reads these `@match` patterns and *only injects the script on those matching pages*, regardless of the Safari permission level.
2. **The script itself only activates on recognized sites** — Even if somehow injected elsewhere, the code detects which platform it's on and does nothing if the site isn't one of the supported platforms.
3. **No data leaves your browser** — On Claude, the script reads your own conversation from claude.ai with the same `GET` requests Claude's web app makes (see the privacy FAQ below). It never sends anything to any other server, never uploads, and collects nothing.
4. **Fully open source** — You can read every line of the script to verify all of the above.

So "Allow on All Websites" effectively behaves the same as per-site permissions for this script. But per-site is still the recommended default because it's good security hygiene for *any* extension.

**What works differently on Safari (Userscripts):**

- **Claude's full conversation list.** Userscripts' `GM_xmlhttpRequest` does not carry your claude.ai login, so since v12.9 the script reads the conversation with an ordinary `fetch` instead (see the privacy FAQ below). Before v12.9, Navigate on Safari showed only the few messages Claude keeps on screen. (Live confirmation status: DEC-031.)
- **Bookmarks, saved commands, the language and platform toggles and button positions are kept with `GM.getValue`/`GM.setValue`** (since v12.12). Userscripts does not provide the synchronous `GM_getValue`/`GM_setValue` the script uses elsewhere, so before v12.12 none of these were stored on Safari, and the panels stayed in English. The script reads them once as the page loads; if that fails or takes longer than 2 seconds, it runs with the defaults and does not save changes made on that page, so nothing stored is overwritten. With two tabs open, a save in one tab no longer erases what another tab saved (since v12.13): bookmarks, saved commands and button positions are merged into what is stored. For the language and platform toggles, the last change saved wins. Display mode, scroll direction and panel width live in the page's `localStorage`, as before. (Live confirmation status: DEC-031.)
- **The Plan usage panel** reads your usage with the same `fetch` as the conversation list (since v12.12). Before v12.12 it read "Usage data unavailable" on Safari. (Live confirmation status: DEC-031.)

**Important quirk:** Unlike Tampermonkey, Userscripts.app does not auto-detect external file changes. If you manually edit or update the `.user.js` file outside of Safari, you must **open the Userscripts extension popup once** for the changes to take effect.

</details>

### Step 3: Install the Script

#### Option 1: Direct Install
Click here to install: [ai-conversation-navigator.user.js](../../raw/main/ai-conversation-navigator.user.js)

#### Option 2: Manual Install
1. Open your userscript manager's dashboard
2. Create a new script
3. Copy and paste the contents of `ai-conversation-navigator.user.js`
4. Save the script


## Features

- **🪐 Orbital Button Cluster** — Six feature dots arranged in a compact orbital cluster at the edge of the screen. Hover to reveal; each dot opens its own panel. For app-builder platforms, the cluster anchors to the chat/workspace divider.
- **3 Display Modes** — Switch between **Show All** (all six dots at equal brightness), **Arc** (polygon arc with scroll-driven focus), and **Wheel** (conveyor belt with Navigate always highlighted). Mode preference is saved across sessions.
- **🎯 Navigate Panel** — Lists all your questions in the conversation with smart summaries. Click any entry to scroll directly to it and briefly highlight it. On Gemini, which loads a chat's older turns only as you scroll to the top, the panel lists the whole chat at once from Gemini's own history read (since v12.19); where that read cannot run (a Gem, a `/u/N/` address, a failed read), it says when older messages are not loaded yet (since v12.16) and offers a **Load full history** button that loads them and puts you back where you were (since v12.19). Live confirmation status: DEC-031.
- **🔍 Search Panel** — Type a keyword to filter your questions instantly. Narrows the question list in real time.
- **🔖 Bookmarks Panel** — Bookmark specific messages for quick return. Bookmarks persist across page reloads and script updates via GM storage (on Safari's Userscripts app since v12.12 — see the Safari setup notes).
- **Σ Summary Panel** — Auto-generates a summary of the conversation on panel open.
- **↗ Tools Panel** — Image Gallery of uploaded images, full Markdown export, and `/commands` palette. The Image Gallery detects uploaded images inline in the conversation.

> **⚠ Perplexity — Image Gallery Limitation:** Unlike every other supported platform, Perplexity does not render uploaded images as inline `<img>` elements in the conversation. Instead, files appear as text labels in a collapsible attachment dropdown, and the actual image only loads inside a modal when clicked. Because the gallery works by scanning the conversation DOM for `<img>` tags, it currently shows "No images in this conversation" on Perplexity even when files have been uploaded. This is unique to how Perplexity handles attachments — no other platform we support does this. We're actively exploring alternative approaches to work around it and plan to add support in a future version.
- **⚙ Settings Panel** — Choose your display mode (Show All / Arc / Wheel) and scroll direction, which persist via localStorage. Language, platform toggles and, since v12.18, the **ChatGPT plan** (the "Context meter" group: Not set / Free / Go / Plus / Pro) are kept in GM storage.
- **📝 Smart Summaries** — Automatically extracts the key part of each question for the navigation list
- **🎨 Platform-Specific Themes** — Accent colors match each platform's branding (Claude orange, ChatGPT white, Grok red, Gemini blue, Perplexity teal)
- **✨ Visual Feedback** — Briefly highlights the message when you navigate to it
- **🛡️ SPA-Resilient** — DOM Guardian, SPA navigation hooks, and periodic health checks keep the UI alive through aggressive re-rendering (Gemini, Bolt, Lovable, Replit, V0, Base44, Emergent, Firebase Studio, Perplexity)
- **📊 Context Window Bar** — Since v12.18 it makes model-dependent limits clear (DEC-060).
  - **Claude:** the window is the conversation's model's (1M, 500K or 200K, per Anthropic's help center), named under the bar ("Opus 4.8 · 500K window"; "assumed" only when no model is identified). When claude.ai has summarized earlier messages, the bar counts the context from the last summary, and a second line reads "Summarized N× · whole chat ~X". Navigate tags the summarized questions and draws a divider at the summary point. A model switch or a new summary is explained in a dismissible notice, and an alert shows at 95% when no summary is recorded. On Chrome, SSE interception adds the thinking streamed in this session to the estimate (labelled `(hybrid)`, or `(last known)` from cache).
  - **ChatGPT:** set your plan in Settings (or from the meter) to get a percentage of the window for your plan and the newest answer's mode (Instant or Thinking, from chatgpt.com/pricing). Without a plan it shows a token estimate.
  - **Gemini and Perplexity:** they publish no window, so the bar shows a token estimate, with turn dots coloured by size against a 1M reference and a caption on when to start a new chat.
  - The turn dots follow the bar where it shows a percentage (Claude; ChatGPT with a plan and a known mode), follow the size estimate on Gemini and Perplexity, and otherwise stay positional. Live confirmation status: DEC-031.
- **💬 /Commands** — Typing `/commandname` in the chat input opens the command palette pre-filtered; updates live as you type
- **🌐 i18n** — Korean language support. **Translation coverage is partial, and this line has twice promised more than the code delivers.** What actually happens on a language switch: dot labels and panel headers update live; **translated** strings built at injection apply after a page refresh, which the in-app toast tells you. **Untranslated strings never change, on any refresh** — most toasts are English literals, as are several Bookmarks controls. (An older version promised that *all* labels update live — they do not, and never did; a second version said "everything else applies after a page refresh", which is still false for any string that was never wired to the translation table in the first place. `docs/SETTINGS.md` §"Scope of translation" carries the measured, dated breakdown.) Some strings stay English on purpose — `/Commands` reads better untranslated, and three smaller surfaces are English by owner preference rather than oversight. Since **v12.7** the Summary's **topics and conversation map** read Korean too — before that its tokenizer kept only `a-z0-9`, so a Korean conversation produced zero tokens and every content-derived Summary section was silently empty. **Key Points is the exception and is still unavailable in Korean**: it matches a set of English phrase patterns, which no tokenizer change reaches. **v12.7a** additionally translated the **Tools** panel (Image Gallery, 파일 내보내기 and its three export options) and the **Plan usage** panel — thirteen Korean strings existed in the code but were never actually read, so those panels had rendered English regardless of the language setting. `/Commands` stays English on purpose: "slash command" reads better untranslated. (The tokenizer fix covers English and Korean specifically; Japanese and Chinese are not space-separated and would need word segmentation, not a wider character class.)
- **📈 Plan Usage** — Fetches Claude plan utilization (session/weekly) and displays as progress bars in the Navigate panel


## Usage

1. Go to any supported AI chat platform
2. Look for the orbital cluster of dots:
   - **AI chatbots & Firebase Studio:** Cluster appears at the **bottom-right** of the screen
   - **App builders (Bolt, Lovable, Replit, V0, Base44, Emergent):** Cluster anchors to the **chat/workspace boundary**
3. Hover over the cluster to reveal the six feature dots
4. Click any dot to open its panel — the **Navigate** dot (✳) opens the question list
5. Click any question to jump to that part of the conversation
6. Use the **Settings** dot (⚙) to switch between display modes (Show All / Arc / Wheel)

## How It Works

The script injects an orbital button cluster into AI chat pages. It scans the page for your messages using platform-specific CSS selectors defined in the `PLATFORMS` registry:

| Platform | Selector |
|----------|----------|
| Claude | `[data-testid="user-message"]` + fallback chain — **plus** the conversation API, see below |
| Claude Code | `div.bg-bg-300`/`bg-bg-200` bubbles + fallback chain |
| ChatGPT | `[data-user-message-bubble="true"]` (Oct 2026 app shell; the full list comes from ChatGPT's API, v12.10) |
| Codex Web | `div.self-end.bg-token-bg-tertiary` |
| Grok | `div.message-bubble` |
| Gemini | `div.query-text` |
| Perplexity | `[data-message-bubble="right"]` (Oct 2026; the full list comes from Perplexity's API, v12.10) |
| Bolt.new | `[data-message-id]` + `self-end` filter + fallback chain |
| Lovable | `div[role="log"] .justify-end` + fallback chain |
| Replit | `[data-cy="user-message"]` (Cypress attribute, one per message) |
| V0 | `[data-testid="message"]` + `origin-right`/`items-end` filter |
| Base44 | `[id^="message-"]` + `.justify-end` filter |
| Emergent | `[data-testid^="user-message"]` |
| Firebase Studio | `[class*="_isUser_"]` (CSS Modules partial match) |

### Claude is different (v12.0+)

Claude now renders only about 3–5 messages into the page at a time and unloads the rest as you scroll — a common performance technique called list virtualization. Scanning the page therefore sees roughly **3% of a long conversation**, and no selector can fix that, because the rest simply is not in the page.

So on Claude the script reads the conversation from Claude's own API instead — the same data Claude already downloaded into your browser on page load. It also follows the message tree from the conversation's current tip, so questions you edited or regenerated away do **not** show up as if they were still part of the conversation.

If that read fails for any reason, the script falls back to scanning the page and **says so in the panel** rather than quietly showing you a partial list. Exports produced in that state are labelled incomplete. The selectors above remain the fallback path.

A refresh that fails *after* a successful read keeps the last good snapshot rather than
collapsing back to the visible messages — the panel notes that it is showing the last good
snapshot, and an export taken in that state says so in its header.

**Jumping is either right or it refuses.** Because only a handful of messages are in the page
at once, the script cannot rely on a remembered element still being the message it was: the
browser reuses those slots for other messages as you scroll. So every jump re-identifies its
target on arrival and, when it cannot, tells you the message is not currently rendered instead
of scrolling somewhere plausible. The same rule governs Search results, bookmarks and the
Summary panel's clickable map — if the panel was built against an older version of the
conversation, clicking it asks you to regenerate rather than guessing.

**Bookmark labels always show the message itself.** On answers where Claude worked with
tools or extended thinking, the text captured at bookmark time can be the collapsed activity
header rather than the answer — useful for matching, useless for recognising. So the panel
derives every label from the conversation itself whenever it can, and keeps the captured text
only as the matching key behind the scenes.

**Bookmarks made before v12.0** are upgraded automatically the first time you open a
conversation: the script matches each old bookmark's stored preview against the conversation
and, on a unique match, re-keys it to the message's identifier so it works again from anywhere.
Old bookmarks stopped working when Claude started unloading messages — they could only find a
message that happened to be on screen. If one cannot be matched (the message was edited away,
or its opening text now matches more than one message), the bookmark is kept and clicking it
says so and asks you to recreate it, rather than telling you to scroll toward something that
cannot be found.

**Bookmarks on Claude** key to the message's own identifier rather than its position, so they
survive scrolling, editing and reloading. One case needs a moment to settle: a message
bookmarked in the second or two before the script has re-read the conversation has no
identifier yet, so it is bound as soon as one becomes available. If the message's text appears
more than once in the conversation, the script deliberately declines to guess which one you
meant — that bookmark keeps working while the message is on screen, and re-bookmarking it later
gives a permanent one.

**Answer bookmarks on Claude** (since v12.14) work in every chat, including chats inside a project, where answers
had no flags at all before. An answer is identified by its place in the conversation, not by its text, so its
bookmark is labelled **"Answer to Q#n"** after the question it answers, and jumps to it from anywhere. An answer
bookmark made before v12.14 is re-keyed the first time its answer is on screen, if the answer still reads as it did
when you bookmarked it; one that cannot be matched shows **"A#?"** and can be deleted with its ✕. Clicked, it
says it cannot be matched, or that the message is not rendered yet while the place it was made is off screen. (Live confirmation status: DEC-031.)

**Bookmarks on ChatGPT and Perplexity** (since v12.15) key to the message's own identifier, questions and answers
alike: they read **"Q#n"** and **"Answer to Q#n"** with Navigate's numbers and jump from anywhere, and one
conversation keeps one set of bookmarks whichever of its addresses you open it under. A bookmark made there by an
earlier version, which saved only a position on screen, is re-keyed only when the script can prove which question
it was; otherwise it shows **"Q#?"** or **"A#?"** and can be deleted. (Live confirmation status: DEC-031.)

## Icon Choices

Each platform's toggle button uses a Unicode symbol chosen to suggest the platform's visual identity without using actual trademarked logos:

| Platform | Icon | Why |
|----------|------|-----|
| Claude | ✳ (eight-spoked asterisk) | Evokes Anthropic's starburst logo shape |
| ChatGPT | ⏣ (benzene ring) | Evokes OpenAI's hexagonal knot logo |
| Grok | X | Represents xAI / X branding |
| Gemini | ✦ (four-pointed star) | Evokes Gemini's sparkle motif |
| Perplexity | ✳ (eight-spoked asterisk) | Same as Claude with text-presentation selector (`\uFE0E`) to prevent emoji rendering on Chrome/Mac |
| Bolt.new | ⚡ (high voltage) | Evokes "Bolt" lightning branding |
| Lovable | ♥ (heart suit) | Evokes Lovable's heart logo |
| Replit | ⠕ (Braille dots-135) | Community-adopted symbol for Replit's three-dot prompt logo |
| V0 | ▽ (inverted triangle) | Evokes Vercel's triangle/delta logo |
| Base44 | ⬢ (black hexagon) | Evokes a modular building block |
| Emergent | e (lowercase letter) | Emergent brand initial |
| Firebase Studio | ✦ (four-pointed star) | Same as Gemini — Firebase Studio runs Gemini under the hood, with dark tangerine color theme |

These are standard Unicode characters, not proprietary artwork, so there are no trademark, copyright, or licensing concerns.

## Troubleshooting

See [TROUBLESHOOTING.md](TROUBLESHOOTING.md) for platform-specific issues and solutions.

### Script not appearing?
- Make sure the userscript manager is enabled
- **Chrome users:** Enable **Developer Mode** in `chrome://extensions/`, then find Tampermonkey → Details → enable **"Allow User Scripts"**, then **relaunch Chrome**
- **Edge users:** Same as Chrome, but go to `edge://extensions/` instead. Enable **Developer Mode**, then find Tampermonkey → Details → enable **"Allow User Scripts"**, then **relaunch Edge**
- **Safari users:** Make sure you've granted Userscripts permission for the site (see [Step 2: Browser-Specific Setup](#step-2-browser-specific-setup) → Safari). If you edited the script file externally, open the Userscripts extension popup once to reload changes.
- Try hard-refreshing the page (Ctrl+Shift+R / Cmd+Shift+R)

### Quick Fixes
- **Messages not detected?** — The platform may have updated its HTML. Try clicking ↻ Refresh in the panel, or open an issue.
- **Gemini button broken on Chrome?** — Make sure you're on v5.0+. Earlier versions used `innerHTML` which is blocked by Gemini's Trusted Types CSP.

## Contributing

Found a bug or want to add a feature? Contributions are welcome!

1. Fork this repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### Adding Support for New Platforms

To add a new AI platform:

**In the userscript (`ai-conversation-navigator.user.js`):**

1. Add the site URL to `@match` in the userscript header
2. Add ONE entry to the `PLATFORMS` registry at the top of the file — this single object defines detection, theme, icon, layout, selectors, and `getUserMessages()` logic all in one place

```javascript
newsite: {
    id: 'newsite',
    title: 'NewSite',
    match: function (host) { return host.includes('newsite.com'); },
    theme: { accent: '#color', accentHover: '#darker', accentLight: 'rgba(...)', textColor: 'white', toggleBorder: 'none', numberColor: null },
    icon: '★',
    layout: 'standard',        // or 'left-chat' for split-panel sites
    virtualScroll: false,
    spa: true,                 // if it aggressively re-renders the DOM
    scrollbarOffset: 0,
    boundarySelectors: null,   // for left-chat: CSS selectors for chat boundary detection
    boundaryStrategy: null,    // 'walk-up' or 'virtuoso'
    pathGuard: null,           // optional function(path) to restrict to certain URLs
    initGuards: [],
    retryDelays: [],
    textCleanup: [{ regex: /^You said\s*/i, replace: '' }],
    textExtractor: null,
    getUserMessages: function () {
        // Return NodeList or Array of user message DOM elements
        return document.querySelectorAll('[data-role="user"]');
    },
},
```

That's it — nothing else to touch in the userscript.

**In the test suite and docs:**

3. Create a mock HTML test page in `tests/mock-pages/` matching the real DOM structure
4. Add platform config to `PLATFORMS` array in `tests/test-all-platforms.js`
5. Add the real DOM structure to `DOM-REFERENCE.md`
6. Update the platform tables in `README.md` and `ROADMAP.md`

See [TESTING.md](TESTING.md) § "Step-by-Step: Adding a New Platform" for detailed instructions on mock pages and test configuration.

## Privacy & Safety

**Does this script collect any of my data or send it to external servers?**

No — nothing is sent anywhere, and there is no telemetry, tracking, or phoning home.

The script does make a small number of network requests, but **only to the site you are already on**, and only to *read*. On Claude they are:

| Request | Why |
|---|---|
| `GET claude.ai/api/organizations` | Resolve your organization ID |
| `GET claude.ai/api/organizations/{org}/usage` | Plan usage bars |
| `GET claude.ai/api/organizations/{org}/chat_conversations/{id}` | Read the conversation you have open (v12.0+) |

On ChatGPT and Perplexity (v12.10+) they are:

| Request | Why |
|---|---|
| `GET chatgpt.com/api/auth/session` | Get the access token ChatGPT's own app uses for the next request. Kept in memory for the tab only; never logged or stored |
| `GET chatgpt.com/backend-api/conversation/{id}` | Read the conversation you have open |
| `GET www.perplexity.ai/rest/thread/{id}` | Read the thread you have open, page by page for a long one |

On Gemini (v12.19+) it is one request:

| Request | Why |
|---|---|
| `POST gemini.google.com/_/BardChatUi/data/batchexecute?rpcids=hNvQHb&rt=c` | Read the chat you have open (`gemini.google.com/app/<id>` only), page by page for a long one: Gemini's own history read, the request its page sends when you scroll up a chat. The form body holds the chat id, the page size, the page cursor and the page token described below |

These are the same endpoints each site's own web app calls, using your existing session. They go out one of two ways, both confined to the site you are on: through `GM_xmlhttpRequest`, which the `@connect` headers restrict to `claude.ai`, `chatgpt.com` and `perplexity.ai`, or — since v12.9 (the usage bars since v12.12), and first on Safari's Userscripts app, whose `GM_xmlhttpRequest` does not carry your session — as an ordinary `fetch`. Gemini's read always goes as an ordinary `fetch`, so there is no `@connect` for `gemini.google.com` (v12.19: `fetch` was the first transport that worked in all three userscript managers measured). Either way a request is only sent when the page you are on is exactly that site (`https://claude.ai`, `https://chatgpt.com`, `https://www.perplexity.ai` / `https://perplexity.ai`, or `https://gemini.google.com`), never from a look-alike address. They are all `GET` requests but one: on Gemini (since v12.19) the script POSTs `hNvQHb`, Gemini's own history read — the same request Gemini's page sends when you scroll up a chat — to `gemini.google.com` only; it reads the chat and changes nothing. The script POSTs nothing else, never uploads, and never contacts any third party. On every other platform the only request the script ever makes is one you trigger yourself: downloading an image from the Tools gallery re-fetches that image from the address the page already loaded it from (the same download exists on the four sites above).

**Why does it need to read my conversation now (v12.0+)?** Claude changed its web app to keep only about 3–5 messages in the page at a time and unload the rest (ChatGPT and Perplexity did the same in 2026: v12.10). Reading the page can no longer see your whole conversation, so navigation, search, and export were all silently showing a small fraction of it. Gemini keeps what it loads, but loads a long chat's older messages only as you scroll to the top, so since v12.19 it is read the same way. The script now reads the conversation from the site's own API, so the list is complete. On Claude, ChatGPT and Perplexity that is the same data the site already downloaded into your browser. On Gemini it is not: the script reads the whole chat when you open it, including older messages the page has not loaded yet, and after each message mostly just the newest part again (sometimes once more when an answer that was still being written finishes, and the whole chat again when the newest part does not fit what it already holds), all from gemini.google.com itself. On a long chat with rich answers that is a lot of data (one 32-question chat measured 13.5 million characters, Chrome, 2026-11-05; about 3.1 MB over the network, Chrome, 2026-11-07). It is held in memory for the open tab and is never written to disk or transmitted.

You can verify all of this: the `@grant` declarations are `GM_addStyle` (declared, though the CSS is actually added through a `<style>` element), `GM_getValue`/`GM_setValue` (bookmarks, settings, cached counts), `GM.getValue`/`GM.setValue` (the same, on managers that offer only these, such as Safari's Userscripts app; v12.12), `GM_xmlhttpRequest` (the Claude, ChatGPT and Perplexity reads above; Gemini's read does not use it), `unsafeWindow` (SSE token counting on Claude, Chrome only), and `@connect claude.ai`, `@connect chatgpt.com` and `@connect perplexity.ai` (v12.10: the two new hosts are the ChatGPT and Perplexity reads above; Tampermonkey shows them when you update, which is expected). The `fetch` path needs no grant, so it does not appear in that list: search the source for `ciApiGet` to see every request the conversation index (Gemini's read included) and the usage bars make. The script also reads `GM_info` — which managers provide without a grant — only to learn which userscript manager it is running in.

**Can this script see my other browser tabs or passwords?**

No. The script only runs on the specific AI chat sites listed in [Supported Platforms](#supported-platforms) and has no access to your other browser tabs, browsing history, or saved passwords. On the matched pages where it does run, the script reads these things beyond visible page text, each used solely to talk to that site's own API on your behalf:

- **`lastActiveOrg` cookie** (Claude) — your organization ID, needed to build the conversation API URL. Falls back to `ajs_user_id` purely as a cache key so a resolved organization isn't re-fetched on every page load.
- **Your conversation JSON**, via the requests listed above (Claude; ChatGPT and Perplexity since v12.10; Gemini since v12.19, through its one `POST` read).
- **ChatGPT's access token**, from `GET chatgpt.com/api/auth/session`, the same call ChatGPT's own app makes. It is kept in memory for the open tab, sent only to chatgpt.com, and never logged or stored.
- **Gemini's page token (`at`)** (v12.19), read from the page's own inline script text, for Gemini's history read only. It is kept in memory for the open tab, sent only to gemini.google.com in that request's body, and never logged or stored.

None of these leaves your browser for anywhere but the site it came from. The script uses `localStorage` only for your display mode, scroll direction and panel width (`_acnv10`) and an opt-in debug flag (`acnJumpDebug`), and `GM_setValue` (on Safari's Userscripts app, `GM.setValue`) for bookmarks, the language and platform toggles, saved commands, button positions, the context bar's cached counts and the resolved organization ID. That is the userscript manager's storage, not the site's. Search the source for `ciGetCookie` to see every cookie read; there are two, both named above.

**One exception, stated precisely:** a bookmark record stores a **120-character preview** of the message you bookmarked, because the Bookmarks panel has to label the entry with something recognisable. That preview is the only message content written to disk, it exists only for messages you explicitly bookmark, and it goes away when you delete the bookmark. Everything else a bookmark stores is identity, not content: a message UUID, or a hash. (An earlier draft of this section claimed no conversation content was ever stored; that was wrong about the preview, and is corrected here.)

**Is my conversation data kept private when using this?**

Yes. The script reads the visible text of your messages on the page (the same text you're already looking at) to build the navigation list. That text is held in memory only while the tab is open and is never transmitted anywhere. When you close or refresh the tab, it's gone — with the single exception of the 120-character preview stored for each bookmark you create, described in the answer above.

**Why should I trust this script?**

The entire source code is a single JavaScript file ([`ai-conversation-navigator.user.js`](ai-conversation-navigator.user.js)) — open source and fully readable. There's no build step, no minification, and no external dependencies at runtime. What you see in the repo is exactly what runs in your browser.

## Future Ideas

- [x] ~~**Support AI app-builder platforms** — Lovable, Bolt.new, and Replit~~ (added in v7.0, expanded with V0, Base44, Emergent, Firebase Studio in v7.1)
- [x] ~~**Support Perplexity**~~ (added in v7.1)
- [x] ~~**Search/filter questions**~~ (added in v9.4)
- [x] ~~**Settings panel**~~ (added in v10.0 — mode selector, scroll direction)
- [x] ~~**Export conversation**~~ (full Markdown export added in v10.7)
- [x] ~~**Bookmarks panel**~~ (persistent bookmarks added in v10.7)
- [x] ~~**Summary panel**~~ (auto-generation added in v10.7)
- [x] ~~**Korean translated language mode for mom**~~ (added in v10.7)
- [ ] Keyboard shortcuts
- [ ] More translated language support in settings (?)
- [ ] Project overview, or chat links view (?) when we are outside of conversation view
- [ ] Convert to standalone browser extension

## License

MIT License — see [LICENSE](LICENSE) for details.

## Acknowledgments

Built with the help of Claude (Anthropic) as a learning project to explore browser userscripts, DOM manipulation, and frontend JavaScript development.
