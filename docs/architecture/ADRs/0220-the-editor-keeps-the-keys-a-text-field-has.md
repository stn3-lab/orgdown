# ADR-0220: The Editor Keeps the Keys a Text Field Has

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (found by driving the packaged application's
  editor with the keys a writer actually uses: `PageDown`, `Ctrl+End`,
  `Alt+ArrowRight`, `Alt+Backspace` — none of them did what they say)
* **Scope**: `apps/web/src/features/org-editor/model/editor-extensions.ts`,
  its test, `scripts/editor-keys-probe.mjs`; `ADR-0057` (live preview is this
  editor's own view), `ADR-0219` (the measurements that led to opening a long
  note at all)

## Context

The note editor is CodeMirror, assembled out of its own pieces: the view, this
application's theme and decorations, folding, block drag, and a keymap of
**this application's** vocabulary — `Enter` continues a list, `Tab` indents,
`Mod-Enter` saves, `Mod-z` is undo. What was never installed is CodeMirror's
**default keymap**, the one a text field has: the page keys, the ends of the
document, word-at-a-time movement and deletion, select-all.

Nothing failed, because a key bound to nothing is not an error — it simply does
nothing. Measured in the packaged application, with the caret put on a known
line first (`Home`, which works):

| Key | What it did | What a text field does |
| :--- | :--- | :--- |
| `PageDown` / `PageUp` | nothing at all | move the caret a screen |
| `Ctrl+End` / `Ctrl+Home` | nothing at all | the ends of the document |
| `Alt+ArrowRight` | jumped to the start of the next line | move one word |
| `Alt+Backspace` | deleted one character | delete the word before the caret |
| `Cmd+ArrowUp` | stopped short of the first line | the start of the document |

The cost lands on exactly the notes this product is for: once a note is longer
than a screen, the only ways through it were the arrow keys and the mouse wheel.
It also went unnoticed through two rounds of editor measurement (`ADR-0219`),
because measuring *how fast* a key is answered is not the same as noticing it is
not answered at all.

## Decision

### 1. The standard keymaps are installed, after the application's own

`orgEditorExtensions` adds `defaultKeymap` and `historyKeymap` from
`@codemirror/commands` **after** the bindings this application declares.
CodeMirror tries the earlier keymap first and a binding that claims a key keeps
it, so the application's semantics still win where they overlap: `Enter` still
continues a list, `Tab` still indents, `Mod-Enter` still saves, `Mod-z` is still
the editor's own undo. What is left over is what a writer already knows.

### 2. The keys are pinned where they can be seen

`editor-extensions.test.ts` dispatches the real keys at a real view: `Ctrl+End`
and `Ctrl+Home` move the caret to the document's ends, `Ctrl+Backspace` deletes
the word before it, `Ctrl+A` selects the whole note, and the page keys are
**bound**. (jsdom has no layout, so a page key cannot be *observed* there — the
binding is what the test can hold, and behaviour is measured in the packaged
application.)

### 3. The packaged application is where a keymap is judged

`scripts/editor-keys-probe.mjs` types each key in the real window, from a caret
placed deterministically, and marks where the caret ended up with a `|` that it
then saves and reads back from the file. Five cases: `PageDown`, both ends of the
document, word-right, word-delete. Saving is `Mod-Enter`, so every case also
proves the standard keymap did not take the application's own save away.

## Consequences

* A long note can be navigated from the keyboard again — the thing `ADR-0219`
  measured the cost of, on notes this size and larger.
* Windows and Linux get the same keys through CodeMirror's platform table
  (`Mod` is `Ctrl` there, so `Ctrl+End` is the document's end). This machine is a
  Mac, so that half is **inherited, not measured here** (`E11`).
* `Mod-A`, `Mod-Home`/`Mod-End`, word motion and page motion now work in every
  editor this application draws, because they are installed with the extension
  list rather than per surface.

## Named, not hidden

* **Not a full keymap audit.** CodeMirror's search keymap and its Emacs bindings
  are **not** installed: this application has its own search (`Mod+P`, the
  timeline's box) and emacs-style movement is a preference nobody has asked for.
  A later round that wants them adds them deliberately.
* **Not customisable keybindings.** Nothing here lets a user rebind a key; that
  is a feature with its own storage question (`ADR-0002`: where a preference
  lives).
* **Not the mobile keyword row.** What soft keyboards send is a different
  question; nothing in this record changes it.

## Alternatives considered

* **Bind the missing keys one at a time.** Rejected: the list came from
  CodeMirror's own platform table in the first place, and re-deriving it by hand
  is how the gap appeared. The library keeps that table current.
* **Replace the application's keymap with `defaultKeymap`.** Rejected: list
  continuation, `Tab` indentation and `Mod-Enter` saving are this product's
  behaviour, and a standard keymap that took them away would be a regression
  wearing the word "standard".
* **Leave it; the arrow keys work.** Rejected after measuring the notes: a
  5,000-line file is 40 screens, and paging through it one arrow key at a time is
  not a way to work.

## Compliance

* `orgEditorExtensions` — two spread lines, `defaultKeymap` and `historyKeymap`,
  with the reason written above them.
* Five tests in `editor-extensions.test.ts`. **Falsifiable, measured**: removing
  those two lines fails all five (`5 failed | 8 passed`), and putting them back
  passes all thirteen.
* `scripts/editor-keys-probe.mjs` on the packaged application, after the fix:
  `PageDown` → the last line; `Cmd+ArrowDown` → the end; `Cmd+ArrowUp` → the
  first line; `Alt+ArrowRight` → `alpha| beta gamma`; `Alt+Backspace` →
  `alpha beta |`. Each case saves with `Mod+Enter` and reads the file back.
* `pnpm verify` stays the gate.
