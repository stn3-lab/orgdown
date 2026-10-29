# ADR-0280: The First Visit Is a Page, and the Start Is a Choice

* **Status**: Accepted
* **Date**: 2026-10-29
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0026` (the start address — the chat's two homes and the
  resume are unchanged; this record puts a welcome in front of them and adds a
  second answer about where the window opens)
* **Scope**: `apps/web/src/pages/WelcomePage.tsx`,
  `apps/web/src/pages/WelcomePage.test.tsx`,
  `apps/web/src/pages/HomePage.tsx`,
  `apps/web/src/pages/HomePage.test.tsx`,
  `apps/web/src/app/AppRouter.tsx`,
  `apps/web/src/shared/lib/settings/welcome.ts`,
  `apps/web/src/shared/lib/settings/workspace-settings.ts`,
  `apps/web/src/features/journal-settings/SettingsSurface.tsx`,
  `apps/web/src/features/journal-settings/model/settings-sections.ts`

## Context

A new installation opened on the timeline of an empty workspace. That answers a
question nobody has asked yet — there is nothing to read, and the one thing the
reader needs to decide first, *where the writing will live*, was only findable in
a settings section two clicks away. The prototype opens on a welcome screen
instead: one card that says what the application is, what it may touch, and one
action.

The same prototype separates two questions the product had run together:

* **the first visit** — a device that has never seen the application;
* **the start address** — where every later launch goes.

`ADR-0026` answered the second with "wherever I was" (the resume,
`AC-OE-005.4`) or the chat. A reader whose first act of the day is writing asked
for a third answer: the journal, every time.

## Decision

### 1. The welcome is a route outside the shell

`/welcome` is a route of its own, and it is registered **outside** `AppLayout`.
There is no rail, no work card and no compact bar, because on a first visit
there is no workspace to navigate: three sets of doors into an empty room. What
is drawn instead is one card on the same plane (`app-canvas`), which is the
window the reader is about to work in — the same material, the same type scale,
not a second design language.

The page keeps a 46px drag strip at the top. Every other route gets its drag
region from `AppChrome`; a route outside the shell that drew none would be a
window a desktop user cannot move.

### 2. The device remembers the first visit, not the workspace

The flag is `localStorage['orgdown.welcomed']` (`shared/lib/settings/welcome.ts`),
deliberately **not** a workspace setting: the welcome exists before a workspace
has been chosen, so a workspace setting would only exist after the decision the
screen is asking for — and the browser carrier without a directory has nowhere
to keep one. The flag is written when the reader leaves the screen.

A device that cannot store the flag (private mode) reads as "already welcomed".
Repeating the welcome on every load is worse than never showing it, and the
reader can always type `/welcome`.

`HomePage` asks the flag **before** anything else, and only when the address has
no query string: `/?entry=…` names something, so it is handed on exactly as
before. The redirect uses `replace`, so the back key does not return to a
welcome the reader has just dismissed.

### 3. The start address has two answers, and 恢复 is the default

`WorkspaceSettings.startup: 'resume' | 'journal'`, default `'resume'`.

* `resume` — the note that was in front, else the timeline (`AC-OE-005.4`);
* `journal` — the timeline, every time. It wins over the resume **and** over
  `chatPlacement: 'home'`, because it names a place rather than a memory.

The choice is the workspace's, like the other decisions about where things live,
and it travels with the notes. It is read in `HomePage` during the render, not
in an effect, for the same reason the resume is: the answer replaces the
redirect instead of racing it.

It is a section of its own in settings — 启动 — because "what opens" is a
subject, not a row under 外观. The row's two options are the two sentences the
start address understands.

### 4. The screen says what it knows, and nothing it does not

The start card has three states, all drawn from `useWorkspace`:

* **no folder yet, and this browser can grant one** — 选择文件夹 (the File System
  Access picker) and 先不连接，直接开始;
* **a folder is connected** (directory in the browser, or the desktop shell's
  workspace) — the folder's label and 进入随记;
* **no folder, and this browser cannot grant one** — 开始使用, plus one sentence
  that the content lives in browser storage and goes with the site's data.

The permission list states what is true now rather than what will be asked:
reading and writing the folder (已允许 / 连接后允许 / 仅浏览器存储), 日历与通知
(需要时再申请), and the local agent (由你按需连接). The last two say what the
application **will ask for**, not what a particular machine has: the welcome
does not call the agent bridge, and a row claiming 已连接 from the chat's own
availability would have been a claim about a different thing.

The global capture chords are shown **only in the desktop shell**, because only
the shell registers them (`ADR-0012` §7). A browser reader told to press `⌘⇧I`
anywhere would find that it does nothing.

The footnote about the clipboard is drawn only while `clipboardCapture` is off,
which is the default: a returning reader who turned it on is not told something
untrue.

## Consequences

* A first launch explains the workspace before asking for one, and a returning
  one goes exactly where it used to.
* `/welcome` stays reachable, and after a folder is connected it doubles as the
  place that reports what OrgDown may touch — the same facts the 工作区 section
  reports, in the shape of a welcome.
* The welcome is per device, so two installations of the same workspace each
  show it once. That is the intended reading: it introduces the window, not the
  notes.
* Clearing site data shows the welcome again. Nothing is lost by it.
* A development dataset is not a first visit: a seeded workspace is somebody's
  workspace with writing in it, and the browser probes open it as one. The start
  address asks `seed == null` before the flag.
* `HomePage` now depends on a browser API it did not before. The flag module
  treats "no storage" as "already seen", so the start address never loops.
* There is still no place to *disconnect* a folder; 工作区 explains the current
  one and 选择本地文件夹 replaces it (`ADR-0149`).

## Alternatives considered

* **A modal over the timeline.** A first-run dialog says the application is
  already running and this is an interruption. The window it opens into does not
  exist yet, so the welcome is the window.
* **A workspace setting (`welcomed: true`).** Cleaner to read, but it can only
  be written once a workspace exists, which is the choice the screen asks for —
  and the browser's memory carrier keeps settings only for the session.
* **Showing the welcome whenever the workspace is empty.** A reader who has
  connected a folder and deleted everything has an empty workspace, not a first
  visit; the screen would come back with every cleanup.
* **Remembering the chosen folder path in `localStorage` for the pending state.**
  The prototype fakes a pending path while it asks for permission. The File
  System Access picker already returns a handle in one step, so a pending state
  would be a screen between two screens that does not exist.
* **A third startup answer, "the chat".** `chatPlacement: 'home'` already says
  that; two settings saying where the window opens would be one too many.

## Compliance

* `WelcomePage.test.tsx` covers the three carrier states, the picker not leaving
  the screen, the flag being written on the way out, and the browser-storage
  sentence where no picker exists.
* `HomePage.test.tsx` asserts the first visit lands on `/welcome` with `replace`,
  that a named request still goes to the timeline, and that `startup: 'journal'`
  wins over both the resume and the chat at home.
* `SettingsSurface.test.tsx` asserts 启动 writes `startup: "journal"` into
  `${SETTINGS_FILE}`.
* `workspace-settings.test.ts` pins the parse: an unknown word falls back to
  `resume`.
* `first-visit-probe` runs the whole application against an empty workspace and
  fails when a route has nothing to read or nothing to press; the welcome is
  what `/` now shows there.
* A probe that launches the **packaged** application meets the welcome before
  the workspace it prepared, because the device it launches on has never been
  welcomed. `passWelcome` (`scripts/lib/welcome.mjs`) clicks 进入随记 — the path a
  person takes, which also records the visit — and is a no-op where the welcome
  is not showing; the clip, insight and plugin probes call it.
