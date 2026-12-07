# Looking at a Screen

Some questions about a user interface cannot be answered by a test: whether a
menu is clipped, whether a drag lands where the pointer is, whether a week reads
as a week. Those are answered by **opening it in a browser and measuring**, and
doing that needs three things that each normally cost a permission — start a
server, launch a browser, stop the server.

`scripts/ui-probe.mjs` does all three in one process, so one approval covers a
whole session of looking:

```bash
node scripts/ui-probe.mjs /tmp/probe.mjs --seed demo
```

## Writing a probe

A probe is an ordinary ES module that runs on import and prints what it found:

```js
import { openPage } from './lib/browser.mjs';

const { browser, page } = await openPage({ viewport: { width: 1280, height: 880 } });
await page.goto(`${process.env.ORG_BASE}/timeline`, { waitUntil: 'networkidle' });

console.log(await page.getByRole('navigation', { name: '时间标尺' }).innerText());
await page.screenshot({ path: '/tmp/timeline.png' });
await browser.close();
```

`scripts/lib/browser.mjs` exists because Playwright and its browser are not
declared dependencies of this repository: it finds the module in pnpm's store and
the Chromium in Playwright's cache, so a probe in `scripts/` does not carry a
hard-coded path. A one-off probe under `/tmp` can still import Playwright
directly.

* `ORG_BASE` is set by the runner, so the same probe works against a server you
  started yourself.
* A page paints its toolbar before its files arrive, so a probe that clicks or
  reads on the first frame measures a workspace that is not open yet — a setting
  that lands nowhere, a list that looks empty. `waitForWorkspace(page)` from
  `scripts/lib/browser.mjs` waits for the shell's own `data-workspace-status` to
  leave `resolving`; prefer it to a sleep that happens to be long enough.
* The journal reads **forward** (`ADR-0272`), so the entry a probe has just
  written is the **last** `[data-entry-id]`, not the first: find it by its own
  text rather than by position.
* A hover that scrolls its target into view in the same gesture leaves the
  pointer on whatever slid under it, and a preview that needs a moment of
  stillness never appears. Scroll the target into view first, let the page
  settle, then move the mouse.
* A probe that launches the **packaged** application starts on a device that has
  never been welcomed, so the window opens on 欢迎 before the workspace the probe
  prepared (`ADR-0280`). Take the path a person takes — 进入随记 — and treat it as
  a no-op when the welcome is not showing. Browser probes do not meet it:
  `--seed` marks a workspace somebody has already written in.
* Find a surface by the hook the page gives it (`[data-journal-layout]`,
  `[data-entry-id]`, `data-workspace-status`), not by a class list: the classes
  are the design's, and a probe built from them fails the first time a page is
  restyled for a reason that has nothing to do with what it measured.
* Scope a click to the sheet or the row it belongs to. A sheet sits **over** the
  page, not instead of it, so a locator that names only the label can also match
  the document behind it — which is a strict-mode ambiguity, not a missing
  control.
* Print what you measured, and take a screenshot when the *look* is the thing in
  question — a probe that only says "it did not throw" answers nothing.

## The probes that live in this repository

The table and the directory are kept in step by `scripts/check-probes.mjs`, which
runs in the gate as `check:probes` (`ADR-0235`): every probe in `scripts/` has to
be a row here, and every row has to name a file that exists. Adding a probe means
adding its row in the same change.

The register keeps ten core regression probes. A one-off measurement retires
with the decision it answered; its script is preserved in git history rather
than kept as a row nobody reruns.

| Probe | What it asks |
| :--- | :--- |
| `scripts/first-visit-probe.mjs` | What a brand-new user meets (`F5`, `ADR-0181`): it walks five routes against the app's **own empty carrier** (no `--seed` at all, which is the true first visit) and holds three rules per route — something to read, something to press, and nothing that is only true of a filled workspace. The third rule is what found 「每一条记录都有了去处」 on a workspace with zero records. |
| `scripts/journal-direction-probe.mjs` | How the journal reads (`ADR-0269`, `ADR-0272`): with the demo workspace it requires the page to open at the live end with today's group last, the composer after it, and 更早的记录 above the first record; sixty pixels from the live end — stuck, not yet detached — the slot must paint the card's own colour and the pointer inside it must reach the slot rather than a record travelling under it, and once detached, at a scroll position where checkbox rows really do pass behind the panel, none of them may be reachable at its own centre — the stream is an isolated layer under the composer (`ADR-0276`); types a draft and scrolls to the top, where the same node must detach (`data-composer-floating="true"`) with the time column gone, the draft intact, and one word on the panel — 「现在」, not 「新记录 · 写进今天」 (`ADR-0271`); it then requires 「回到最新」 to appear only while detached, as a **pill with a word** at least a finger tall (`ADR-0273`), and to bring the reader back to the live end without losing the draft; requires that the prompt draws **no focus ring** and that its axis is solid while it holds the caret (`ADR-0273`); requires that no control offers a second reading direction; then runs `in:journal` and requires the results to keep their own order with no composer. Needs `--seed demo`. |
| `scripts/composer-capture-probe.mjs` | The composer, from the keystroke to the stored Org text (`F-CI-001`, `ADR-0259`): it types a line, presses Enter, and then reads the **carrier** (IndexedDB, `ADR-0020`) rather than the screen — the entry has its heading, clock, `:ID:` and `:CREATED:`; `Shift+Enter` adds a line to the same entry instead of filing a second one; both survive a reload. Needs `--seed demo`. It loads `/timeline` **directly**, which is how it found that a composer drawn disabled while the workspace is read takes no typing until something forces a repaint. |
| `scripts/editor-keys-probe.mjs` | Whether the note editor keeps the keys a text field has (`ADR-0220`): it puts the caret on a known line (`Home`), presses one key, types a `|`, saves with `Cmd+Enter` and reads the file back to see where the caret ended up. Five cases, all of which did **nothing at all** or the wrong thing before the fix: `PageDown` (the caret never moved), both ends of the document (`Cmd+ArrowDown` / `Cmd+ArrowUp`), word-right (`Alt+ArrowRight` jumped a line), word-delete (`Alt+Backspace` deleted one character). One application per case, because the previous case's saved note would otherwise be written back over the fresh file. Build first: `pnpm verify` leaves a checked bundle in `apps/desktop/dist`. |
| `scripts/document-margins-probe.mjs` | Whether a note has one reading axis, an outline in the application rail, and references beside the writing (`ADR-0324`, `ADR-0325`, `ADR-0326`, `ADR-0327`, `ADR-0330`, `ADR-0337`): at 1440×900 it requires the rail outline, no document-sidebar tabs, one reference stream with no information cards, no drawn connectors, shared hover identity, and a preamble disclosure that reveals the exact source on demand. Drawers start folded as their original opener chip and delimited blocks start expanded with that opener plus a close chevron; the gutter uses the same disclosure state and remains available after folding. Expanded ranges use one rounded frame with the opener and closer embedded in its upper-left and lower-left edges; frontmatter has no synthetic begin/end markers and centres its handle on the top edge. Title and first editor line share one axis, evidence begins on the writing's top edge, and the reading column stays under its maximum measure. At 1180×820 the rail outline stays, but the content width is already too small for evidence, so the material sheet takes over even though the viewport is still wide; at 1024×768 and 390×844 those rules hold too. At 1800×1000 the capped document column is centred rather than growing without bound. Needs `--seed demo`. |
| `scripts/insight-page-probe.mjs` | 光阴 is one page (`ADR-0288`): one `h1` (光阴), **no view tabs**, none of the proposal or unused-record blocks the merged-away 整理 and 发现 readings carried, and the sections in the order the page argues — this week's three numbers (随记 / 计时 / 到期), the cumulative four, the time report, the heatmap, the tags, and the calendar **under** them rather than on a tab of its own. It repeats the overflow check at 1024. Needs `--seed demo`. |
| `scripts/content-surface-probe.mjs` | Whether the content grammar survives beyond 随记: tasks (list and board), 光阴's statistics and calendar, and the 文稿 ledger must paint no card material; the `/settings` page must show **one** section at a time (`ADR-0279`, it opens 外观) as rules rather than nested cards; calendar events and dialogs are measured only as named exceptions. It checks dark, light and 390×844 renders, detects horizontal overflow, and writes `content-*.png` under `.tmp/redesign/mist/screens/`. Needs `--seed demo`. |
| `scripts/visual-rhythm-probe.mjs` | Measures the rhythm a component test cannot see. It walks welcome, timeline, notes, a note, tasks, insight and settings at phone (390×844), compact (1024×768), Mac (1180×820) and desktop (1440×900), requiring that no route scrolls sideways. It also requires note previews to speak timestamps and show table cells rather than source pipes, file directives to stay below heading size, and the week's three cells to share one phone row. At phone width it additionally requires the welcome action to be in the first viewport, the first notes row to begin by 340px, the body to share the toolbar's left edge, a task title to keep at least 120px without overflowing its row, and no more than five timeline toolbar actions. While notifications are suspended (`ADR-0305`), every route must also mount no `提醒` notice. It writes `visual-*-phone.png` and `visual-*-mac.png` under `.tmp/redesign/mist/screens`. Needs `--seed demo`. |
| `scripts/shortcut-probe.mjs` | Whether every chord the command registry advertises actually arrives (`ADR-0221`): it builds a small workspace, opens the **packaged** application, and presses each chord from a known page — `⌘⇧P` (命令面板), `⌘1`…`⌘4` (the four places, checked by address), `⌘,` (设置), `⌘I` (对话), `⌘P` (跳到文稿…), `⌘K` (搜索工作区, checked by focus) and `⌘⇧I` (快速捕捉) — closing what it opened between cases. **Falsifiable**: deleting `shortcut: 'Mod+K'` from the journal search command and rebuilding makes it fail with 「⌘K 搜索工作区：按下去之后没有到达该到的地方」, measured and reverted. `⌘⇧T` (needs a closed note) and the undo chords (the editor's tests) are named in the ADR rather than left out quietly. Build first: `pnpm verify` leaves a checked bundle in `apps/desktop/dist`. |
| `scripts/local-only-probe.mjs` | Whether anything leaves the machine while the application is being read (`ADR-0002`, `ADR-0036`, `ADR-0236`). The entry file states the promise — *"No web fonts: the interface uses the system stack … keeps the app local-first — no third-party request on load"* — and a font import, an analytics snippet or a CDN icon set would each work perfectly while telling somebody else's server that a private workspace was opened. The probe watches **every request** the page makes while it walks the five routes, opens a note, hovers an entry card and opens the switcher and the chat panel, and requires every one to be same-origin (`blob:`/`data:` are the page's own bytes). Measured: **8,057 requests, all from this machine**. **Falsifiable**: an `<img src="https://example.com/tracker.png">` anywhere in the interface fails it with 「✗ https://example.com …」, measured and reverted. The line it draws is the product's own: an address the **reader** acts on (a video they press play on, a link they ask the title of) may leave; opening a document may not. Run through `ui-probe.mjs` with `--seed demo`. |

A probe worth keeping is one whose *list* is the point: `ADR-0120` decided the
focus rule, and the fields it was decided about had been written down nowhere, so
the next screen would have had nobody asking.

**The probes that drive the packaged application run one at a time.** The shell
keeps a single instance of itself (`ADR-0149`), so two of them started together
fight over the window — the second one's window never appears and its probe fails
for a reason that has nothing to do with what it was measuring. The browser
probes are independent (they each start their own server on `--port`).

They do not need their own packaging step any more: `pnpm verify` ends with
`package:desktop` and `check:desktop` (`ADR-0187`), so a verified bundle is on
disk afterwards. `pnpm --filter @orgdown/desktop dist` is still the way to build
one on its own.

## Probing something that needs an agent

Several features only do anything once the user's own agent has answered
(`ADR-0008`), and no machine running a probe has one. The bridge finds an agent by
**looking for its command on `PATH`** (`apps/api/src/agents/detect.ts`), so a
stand-in is a file named after one of them — `codex` — that reads the prompt on
standard input, prints the JSON the prompt asked for, and logs one line per call
so the probe can ask how often the agent was really woken:

```bash
mkdir -p /tmp/agent-stub
cat > /tmp/agent-stub/codex <<'EOF'
#!/usr/bin/env node
const { appendFileSync, readFileSync } = require('node:fs');
const prompt = readFileSync(0, 'utf8');
appendFileSync('/tmp/agent-stub/calls.log', 'called\n');
process.stdout.write(JSON.stringify({ picks: [] }));
EOF
chmod +x /tmp/agent-stub/codex
PATH=/tmp/agent-stub:$PATH pnpm --filter @orgdown/web dev
```

It has to be a file the shell can execute (no extension, hence CommonJS), and
whatever the prompt asks for is what it must print — a probe whose stand-in
answers the wrong shape is testing the reader's tolerance, not the feature. The
desktop shell passes its own environment to the service, so the same `PATH` works
for the packaged application, which is how `ADR-0166` and `ADR-0174` were
measured.

## Options

| Option | What it does |
| :--- | :--- |
| `--seed <name>` | Starts the server against a dataset (`VITE_WORKSPACE_SEED`), which is what screenshots of a realistic workspace need (`docs/guides/dev-datasets.md`) |
| `--attach <url>` | Probes a server **somebody else is already running** (yours, from `pnpm dev`) and starts nothing |
| `--port <number>` | Port to serve on; 4399 by default, so it never collides with the 5173 a developer keeps open |
| `--keep` | Leaves the server running and prints its address, for a probe driven by hand |

## Why a probe and not a test

The suite (`pnpm verify`) answers "does the code do what we said". A probe
answers "does the screen do what we meant", and the two disagree often enough to
be worth separating: this is how a menu that no test could reach — because jsdom
computes no layout — turned out to be clipped by the list it was opened in, and
how a drag that every unit test passed turned out to miss by two hours in a real
browser.
