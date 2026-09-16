# ADR-0212: A Code Block Can Be Copied

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (`F-OE-006` AC4, which the backlog carried as
  "代码块一键复制")
* **Scope**: `apps/web/src/shared/components/CodeBlock.tsx`,
  `OrgText.tsx`, `CodeBlock.test.tsx`, `scripts/code-copy-probe.mjs`;
  `ADR-0052`/`ADR-0064` (code is drawn as the language it names),
  `ADR-0095` (a video address alone on a line is a card)

## Context

The reading surface draws a source block as the language it says it is, with
colour (`ADR-0064`) — and gives the reader no way to take it. Getting a snippet
out meant selecting it by hand, which is where a drag misses the first character,
where the trailing newline comes along, and where the copy of a *drawn* block
picks up whatever the drawing added.

The criterion was in the feature document the whole time (`F-OE-006` AC4:
代码块一键复制) and in the backlog as one of the small things still not done.

## Decision

### 1. One block component, with the button in its corner

`CodeBlock` renders the `<pre>` and the coloured `<OrgCode>` — the shape
`OrgText` used to spell out itself — and one button, always visible rather than
on hover: a control that exists only for a mouse is a control the rest of the
readers never find, and a control that appears on hover moves the page.

Because it is the component the reading surface draws, the editor's own block
widget gets the same affordance wherever it shares the path, and there is one
place to change how a block looks.

### 2. What is copied is the file, not the drawing

`navigator.clipboard.writeText(code)` with the block's own text — the string the
file holds, before any span of colour was computed. The exactness is the point,
and the probe compares the clipboard to the file's characters rather than
looking for a toast: a copy that carried syntax spans or a stray newline would
look right in a screenshot.

### 3. The button says what happened, and does not lie

It becomes 已复制 for two seconds (announced by the accessible name, not only by
the icon). If there is no clipboard to write to — a page the browser does not
consider secure, an older engine — it stays as it was rather than claiming a
success the reader would discover on paste.

## Consequences

* A snippet can leave the application the way it came in: as text.
* The reading surface and the editor's block widget draw code blocks through one
  component, so the button (and any later change to a block's chrome) is not a
  second implementation.
* A block that is *not* code (`#+BEGIN_QUOTE`, a verse, an example) is untouched:
  the button belongs to the blocks this application draws as code
  (`blockPanelOf`), which is the same rule that decides what the editor colours.

### Named, not hidden

* **The button copies the whole block, not a selection.** Copying part of a
  snippet is a selection, and the browser already does that.
* **There is no "copy" for a table or a quotation.** A table copies into a
  spreadsheet badly from a page (every cell a line), and those are the shapes
  that would need their own decision about what the clipboard should hold.
* **The clipboard is the browser's.** In the desktop shell it is the shell's
  webview clipboard, which is the system clipboard; nothing here writes a file.
* **No keyboard shortcut is claimed.** A global chord for "copy the nearest
  block" would have to answer which block, and the button is where the answer is
  visible.

## Alternatives considered

* **Hover-revealed button.** Rejected: invisible on touch and to keyboard
  readers until they reach it, and it makes the block's chrome move.
* **An "insert into my note" action instead.** Rejected: the reader's target is
  usually not this application — a REPL, a terminal, a chat — and the clipboard
  is what all of those take.
* **Copy the rendered HTML.** Rejected: a snippet pasted with spans into a
  terminal is noise; the file's text is the thing people mean.
* **Put the button in the export only.** Rejected: exports are the other end of
  the application; the reading surface is where a snippet is read *and* used.

## Compliance

* `apps/web/src/shared/components/CodeBlock.test.tsx` — the button writes the
  block's own characters and says 已复制; with no clipboard available it neither
  writes nor claims to have (**making the copy a no-op fails the first test**).
* `node scripts/ui-probe.mjs scripts/code-copy-probe.mjs --seed demo` — the real
  application: an entry with a `#+BEGIN_SRC js` block in it, the card's button
  pressed, and the clipboard read back — it must hold exactly the two lines the
  file holds. **With the write removed the probe fails** (the button never
  becomes 已复制).
* `pnpm verify` — the whole gate, which packages and checks the application.
