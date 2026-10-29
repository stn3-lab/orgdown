# ADR-0286: Every Overlay Opens the Same Way, and Says What It Is

* **Status**: Accepted
* **Date**: 2026-10-29
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0221` (every advertised chord is still pressed; the one that
  opens the capture box now checks for a sheet named 记一条)
* **Scope**: `apps/web/src/shared/components/SheetHeader.tsx`,
  `apps/web/src/shared/lib/text/key-glyphs.ts`,
  `apps/web/src/features/commands/`,
  `apps/web/src/features/quick-capture/components/CaptureForm.tsx`,
  `apps/web/src/features/quick-capture/components/QuickCaptureDialog.tsx`,
  `apps/web/src/features/universal-chat/hooks/use-chat-composer.ts`,
  `apps/web/src/features/universal-chat/components/ChatPanel.tsx`,
  `apps/web/src/features/journal-export/components/ExportPreviewDialog.tsx`,
  `apps/web/src/pages/JournalPage.tsx`, `scripts/shortcut-probe.mjs`

## Context

The prototype treats an overlay as a small page: it has a name, a line saying
what kind of thing it is, a way out in the corner, and content that starts
below both. The product, in contrast, had several dialects:

* **A sheet with only a field had no name.** `Modal` took a `title` and used it
  as `aria-label`; nothing was drawn. A person who arrived by a chord saw a box
  with a text field and had to guess what it was for.
* **The capture box explained itself.** It opened with 「丢给我就好，我帮你记住」
  and a paragraph about keyboard shortcuts — copy on a working surface telling
  a competent person what a text field is.
* **The chat dock kept its three verbs invisible.** 问 / 改 / 写 existed only as
  prefixes (`改：…`, `写：…`) that the user had to know to type, so the
  difference between asking a question and asking for a rewrite was a rule
  nobody was told.
* **Keys were written in the format's spelling.** The palette and any list
  showed `Mod+Shift+P`; the settings screen already showed `⌘⇧P` and the
  workspace had two glyph maps for the same fact.
* **There was no way to ask what the keyboard does here.** The registry knew
  every shortcut; the reader did not.

## Decision

### 1. One sheet head

`SheetHeader` draws the head every overlay shares: an optional quiet eyebrow,
the sheet's name, and one close button. `Modal` keeps its `aria-label` — the
name is now both visible and spoken — and overlays pass the same string to
both. The capture box, the command palette, quick switch, the export preview
and the shortcut sheet all use it.

The palette stays commands-only, quick switch stays a document picker and the
export preview stays one dialog: the prototype's single sheet with 搜索 / 提问 /
`>` modes is three surfaces in the product, each bound to its own key
(`Mod+K`, `Mod+P`, `Mod+Shift+P`), with the chat dock as the fourth
(`Mod+I`). Merging them would duplicate three existing capabilities and take
away the addresses people already press.

### 2. The capture box says what it is and what was just written

The heading is 记一条 and the field's placeholder is
「写一句就好。不用决定它属于哪里。」 — the promise the feature actually makes:
a capture is filed by the box, not by the writer. The paragraph explaining the
keys is gone; the composer's own affordances carry that.

Above the field the sheet lists the last three lines already written, read from
the journal request the page has already made (`RECENT_CAPTURE_LIMIT`). A
capture is often a thought had twice; seeing the last three lines is how it is
noticed before it is written again. The list is supplied by the page rather
than fetched by the dialog, so the box costs no second read.

### 3. The chat dock shows its three verbs

问 / 改 / 写 are tabs above the box. A tab writes the same prefix the send
button already reads (`withChatMode`), and the active tab is read back from the
text (`chatModeOf`), so the tabs and the box cannot disagree: typing `改：…`
selects 改, and switching to 问 removes a prefix rather than leaving a stale
one. The placeholder and the footer line change with the verb — 只读回答 for a
question, 先提案，后写入 for a change, 新的一稿从草稿开始 for a draft — because
what the box will do is the thing a person needs to know before typing.

### 4. Keys are written as a keyboard

`describeKeys` in `shared/lib/text/key-glyphs.ts` is the only place a key
specification becomes glyphs (`Mod+Shift+P` → `⌘⇧P`). The palette, the shortcut
sheet and the capture-chord settings all use it. Commands may override the
glyphs where the key is not what is pressed: the shortcut sheet's own key is
registered as `Shift+?` and written `?` (`shortcutLabel`).

### 5. The shortcut sheet is read from the registry

`?` opens `HelpSheet`. It is registered as `Shift+?` because that is what a
keyboard reports when the key is pressed, and written `?` because that is what
is printed on it. The sheet lists every command that has a shortcut on **this
page**, sorted by name. Nothing is typed out by hand:
a table written by a person drifts the first time a key changes, and this is the
one place a person looks a key up. The sheet says where the capture keys are
changed, because those are registered with the operating system and are not
commands.

### 6. No toast

Confirmations stay on the control that did the thing: copying a citation becomes
已复制 for two seconds, an export opens its own result. A toast would say the
same thing a second time, in a corner away from where the click was, and would
have to be dismissed or timed — the prototype's transient layer is for
confirmations the product does not yet have.

## Consequences

* Every overlay has a visible name and one close control; `Modal`'s
  `aria-label` is now a duplicate rather than the only name.
* The capture box lost two sentences and gained a three-line memory of what was
  just written; the list is bounded and comes from a request the page already
  made.
* The chat dock's verbs are discoverable; a draft typed without a tab still
  works and still selects the matching tab.
* One glyph map instead of two; every surface writes `⌘⇧P`.
* The shortcut sheet can be wrong only in the way the registry is wrong, and a
  command without a key is not listed.
* Three prototype ideas are deliberately not built: the combined search/ask/
  command sheet, a separate export sheet beside the export menu, and a toast
  layer. Each is named here so the difference is a decision and not a gap.

## Alternatives considered

* **Merging search, asking and commands into one sheet.** It would be a fourth
  way to reach three things that already have keys and addresses; the cost is
  paid by everyone who presses `Mod+P` and expects a document.
* **Drawing the title inside `Modal`.** Some dialogs are deliberately headless
  (confirmations, the append-to-note picker); a modal that always draws a head
  would force them to look like sheets.
* **Holding the chat verb in state.** Two sources of truth — the state and the
  prefix — disagree the moment a draft is pasted with `写：` in it. Reading the
  verb from the text makes the disagreement impossible.
* **Fetching recent captures inside the dialog.** The dialog is rendered in
  tests without a workspace provider, and the page has the data already.
* **A toast for copy.** The label already changes under the pointer; a second
  notice elsewhere is noise.
* **Keeping `Mod+K` as written.** It is the parsing format, not a key; the
  settings screen had already settled on glyphs.

## Compliance

* `CommandProvider.test.tsx` presses `Shift+?` and asserts the sheet lists a
  registered command with its glyphs and its own key written `?`.
* `QuickCaptureDialog.test.tsx` asserts the recent lines are listed;
  `JournalPage.capture-context.test.tsx` opens the sheet by its name 记一条.
* `ChatPanel.test.tsx` asserts the 问 / 改 / 写 tabs, the selected tab, the
  prefix a tab writes, and the placeholder that follows it.
* `CaptureForm` has no explanatory paragraph; the heading and placeholder are
  the copy asserted by the capture tests.
* `scripts/shortcut-probe.mjs` checks `⌘⇧I` by the dialog's name 记一条.
* Two probes were repaired rather than silenced, because each was failing for a
  reason older than this record: `capture-context-probe` clicked 记下来 without
  scoping, and the entry behind the sheet also contains that word (a strict-mode
  ambiguity, not a missing button); `capture-attachment-probe` aimed its drop at
  `div.relative.min-h-full.bg-bg-base`, a class list the shared page shell
  replaced, and now aims at the page's own `[data-journal-layout]` hook.
