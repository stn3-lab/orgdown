# ADR-0344: A Note Is Written When the Page Leaves, and a Failed Write Says So

* **Status**: Accepted
* **Date**: 2026-11-11
* **Deciders**: OrgDown product owner and maintainers
* **Scope**: `apps/web/src/pages/NotePage.tsx`,
  `apps/web/src/pages/NotePage.test.tsx`; `F-OE-005`, `F-DP-005`,
  `ADR-0004` §3, `ADR-0022`, `ADR-0291`

## Context

A note was written when the editor blurred or when the writer pressed
`Mod+Enter`. That is enough for the ordinary case — clicking another note,
following a link, moving the caret away — but it leaves one gap: a writer who
types and immediately closes the tab, closes the window, quits the application
or triggers a development reload never blurs the editor. The last words are on
screen and not in the file.

The journal entries had already answered this (`ADR-0291`): they write on
`pagehide`, when the page becomes hidden, when they leave the editing surface
and when they unmount. Notes had none of those last-chance writes.

A second gap was quieter. `saveSource` can fail because a browser permission
was revoked, a disk is full, or the file was removed outside the application.
The page then returned to `idle`, which is indistinguishable from "nothing to
save". The text remained on screen, but the interface did not say that it had
not reached the file.

## Decision

### 1. The page asks for one last write before it goes

`NotePage` listens for `pagehide` and for `visibilitychange` becoming
`hidden`. It reads the editor's current document — not the page's last rendered
draft — and writes it when it differs from the file. Reading the editor matters:
the keystroke that has not rendered yet is the one this guard exists to keep.

This is a last chance, not a guarantee. A browser may terminate a page before an
asynchronous file write completes, and no handler can promise otherwise. It
closes the ordinary close/reload/hide case; it does not replace the writer's own
backup or version control (`ADR-0004`, `ADR-0022`).

### 2. A write that fails is visible, and the text stays

`save` resolves to `false` instead of rejecting, and records a `failed` state.
The document toolbar says 「没存上。」 and offers 「重试」. The editor keeps the
draft, so retrying writes the words that are still on screen rather than
discarding them.

Callers that do more than one thing — applying an agent rewrite, moving a
block, citing a source, adding a suggested section, restoring a version, naming
a milestone — stop when the write is `false`. A second action based on a file
that did not receive the first write is how a failed save becomes a wrong edit.

## Consequences

### Positive

* Closing a tab or hiding the window no longer silently loses the last
  keystrokes in a note.
* A failed write has an answer on the working surface instead of looking like a
  successful one.
* Multi-step actions no longer continue after their first write failed.

### Negative

* Hidden and closing pages now attempt a write; a note changed only by an
  external program is not saved because the editor text still matches the file
  the page read.
* `pagehide` is best effort. The guaranteed protection against a crash or a
  forced quit remains the file history (`.orgdown/history/`) and the user's own
  backups.
* The page still has no idle autosave. A writer who never blurs and whose
  browser never fires a lifecycle event remains exposed to the limits of the
  carrier.

## Alternatives considered

* **Save on every keystroke.** The file would always be current, but every
  keystroke would become a write and a history snapshot, making the twenty-version
  window useless in a sentence.
* **Wait for blur only.** The behaviour this ADR replaces; closing the window
  is not a blur.
* **Rethrow from `save` and let each caller handle it.** Most callers use
  `void save(...)`; a rejection would be unhandled and invisible. Returning a
  result makes the failure part of the page's state.
* **Show a notification outside the toolbar.** A save belongs to the document
  it concerns; the toolbar already shows 「保存中…」 and 「已保存」.

## Compliance

* `apps/web/src/pages/NotePage.test.tsx` — a `pagehide`, a hidden
  `visibilitychange`, and a rejected write that keeps the text and succeeds on
  「重试」.
* `apps/web/src/pages/NotePage.tsx` — every multi-step action checks the
  `false` result before proceeding.
* `pnpm --filter @orgdown/web test`, `pnpm --filter @orgdown/web type-check`,
  and `pnpm lint`.
