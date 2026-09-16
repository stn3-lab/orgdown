# ADR-0173: A Reading Surface Resolves an Include

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `B9`; `F-OE-006` US5)
* **Scope**: `packages/orgdown-core` (`org/include.ts` — `splitDocument`, and the
  header rule `includeBodyOf` reads), `apps/web`
  (`shared/components/{DocumentText,OrgText}.tsx`,
  `features/link-preview/hooks/use-resolved-text.ts`,
  `features/link-preview/components/LinkPreviewCard.tsx`,
  `widgets/journal-stream/JournalBlock.tsx`); `ADR-0168` (the feature),
  `ADR-0169` (the outputs), `ADR-0002` (the text is the truth), `ADR-0144` (a
  preview shows the writing, not the file)

## Context

`ADR-0168` gave the product `#+INCLUDE:` — one note reading another's text,
resolved when the document is read, so nothing is copied and one edit changes
every place that quotes it. It gave the editor a widget that keeps the directive
line and draws the passage under it, and `ADR-0169` took the same resolution to
every output.

What it left, and said out loud (§4 "Named, not hidden"), is the surfaces that
are **not** the editor: the timeline's entry card, the hover preview, and the
workbench's material card. On those an entry that said
`#+INCLUDE: "notes/间隔重复.org"` read out the directive, and the passage it
names — the actual writing — was simply not there. Of the three, the entry card
is the one a reader passes by most often.

Two things made this worth more than a renderer swap.

The first is that the timeline card is not read-only: an entry's own lines carry
checkboxes, and a toggle is reported as a **line of the entry**. Once a document
is drawn in pieces, "line 0 of this piece" and "line 0 of the entry" stop being
the same sentence — and an offset that nobody computes ticks the wrong line, in
entries that quote something, silently.

The second is that a note's body already has an owner. `includeBodyOf` had its
own answer to "where does a note's header end" — drop every leading `#+` line —
which is *wider* than the answer the notes module uses for the editor, the index
and the preview (`#+TITLE:` plus the preamble keywords, and nothing else). A note
whose first body line is `#+INCLUDE:` (a note that *is* a quotation) or
`#+NAME:` (a named block at the top of a file, `ADR-0018`) therefore lost that
line the moment somebody quoted the note: the passage was silently one line
shorter than the note it came from.

## Decision

### 1. Where a document is cut is one function, in core

`splitDocument` returns the slices of a document as written — a run of its own
lines, or one directive with the line that carried it — and `resolveEach` (the
resolver's own loop) is now written in terms of it. The rule "which line is a
directive" is `readInclude`'s, in one place, and a surface that draws the cuts
without reading anything cannot drift from the surface that reads.

The runs keep their lines joined, so position is preserved by construction: a
caller that needs "which line of the document is this" counts the slices before
it.

### 2. The timeline card draws the passage, and keeps its own lines its own

`shared/components/DocumentText.tsx` draws a document the way the editor does —
each run with `OrgText`, each directive as a framed, read-only passage — and it
**adds the run's starting line to every toggle it reports**. The card passes its
handlers through unchanged, so checkboxes before and after a quotation still
belong to the entry, and a checkbox inside the quotation is drawn as characters:
it belongs to the other file.

### 3. The hover preview expands before it cuts

A preview answers "is this the thing I want?" from a document's first lines, so
the passage has to be in place before the excerpt is taken —
`useResolvedText` does that, and a document with no directive costs nothing (the
text is scanned, the answer is the text itself, there is no state to wait for).
While the read is in flight the card has nothing to measure and stays hidden
rather than showing the file.

The card's **title** remains the document's first line as written, because that
is a synchronous fact about one document and resolving it would mean reading
other files for every label in the workspace.

### 4. On a read-only surface the directive is structure

A card does not draw `#+INCLUDE: "notes/x.org"`: the frame says `来自 notes/x.org`,
which is where the text came from, and the directive line is a line of the file.
That is the rule the product already has for text it did not write (`ADR-0144`:
a preview drops `#+` lines, heading stars and drawer syntax), and it is why the
workbench's material card needed no change at all — its preview was already
built by that rule.

The editor and the export are deliberately **not** changed: in the editor the
line is the text being edited, and in an export a directive that could not be
expanded has to stay in the file, or the document cannot be fixed
(`ADR-0168` §3, `ADR-0169`).

### 5. A note's body is the notes module's answer

`includeBodyOf` now asks `parseNoteFile` for a note's body instead of running a
second, wider header scan. A note whose body begins with a directive keeps it; a
leading `#+STATUS:` is still the file's, not the quotation's. Files that are not
notes — a journal bucket, say — keep the older rule, because "a note's body" is
not a question they can be asked.

## Consequences

* **Measured on the running application** (real browser, `demo` workspace, a real
  entry written through the composer): the card draws the passage
  (`…忘记不是失败，是间隔本身在起作用。…`) and names `notes/间隔重复.org` with a link
  to that note; the entry's own checkbox ticks **its** line and, after a reload,
  is still ticked — the write went to the file, on the line after the directive;
  and hovering a link to that entry previews the passage, not the directive.
* **Measured again on the packaged application**: the same walk through a real
  folder in the built `OrgDown.app` (Playwright's Electron support,
  `ORGDOWN_USER_DATA` isolated), and then the bucket file was read from disk —
  the directive is there as written and the tick is `- [X] 之后的事`, which is the
  line after it rather than the line the directive is on.
* **The gap `ADR-0168` named is closed**: entry card, hover preview and workbench
  material card are all accounted for — the third because it was already right,
  and it is now on record *why* rather than looking like an oversight.
* **A defect found while doing it**: quoting a note whose body begins with
  `#+INCLUDE:` or `#+NAME:` dropped that line. The regression test fails without
  the fix (`expected '还有我的一句话' to be '#+INCLUDE: "notes/间隔重复.org"\n还有我的一句话'`).
* **One more defect, in the documents**: the `F-OE-006` row of
  `module-map.md` had the `ADR-0168` paragraph copied into it five times; the row
  is rebuilt with one copy. Registers that grow by appending need to be looked
  at, not only added to.
* **Named, not hidden**: `:minlevel`/`:maxlevel`/`:start`/`:end`, including a
  binary, including a section of the current document (`#+NAME:` links do that,
  `ADR-0018`), and an entry whose first line is a directive being *titled* by
  that directive in the preview card. The last one is stated rather than fixed:
  the label is "the first line as written" for every surface that shows an entry
  by name, and making it depend on other files would make it a read.

## Alternatives considered

* **A branch inside `OrgText`.** Rejected: `OrgText` draws one stretch of text
  and stays ignorant of carriers, `IncludedText` renders through it (so the two
  would import each other), and the offset arithmetic in §2 is the host's
  question, not the renderer's.
* **Resolve in the repository snapshot, so every surface gets it for free.**
  Rejected: the snapshot is built per document without IO (`ADR-0002`'s readers
  are reads), and the surfaces that show a *whole* document already have the
  workspace in hand when they draw.
* **Reuse `resolveIncludes`' parts in the card.** Rejected: a part carries the
  file and the text but not the pointer or the written line, so the frame here
  would quietly lose what the editor's frame shows. The card resolves per
  directive, through the same `resolveInclude` the editor's widget uses.
* **Draw the directive line on the card as well.** Rejected: it is file syntax,
  the frame already names the source, and the product's read-only surfaces drop
  structure for the reason `ADR-0144` gives.
* **Fix the preview's title by resolving it too.** Rejected for now, for the
  reason in §3's last paragraph; recorded instead of pretended.

## Compliance

* `packages/orgdown-core/src/org/include.test.ts` — `splitDocument` keeps the runs
  and the written lines, is one run when there is nothing to expand, and does not
  treat a word in a sentence as a directive; `includeBodyOf` keeps a body that
  begins with `#+INCLUDE:`/`#+NAME:` (**this test fails without the fix**).
* `apps/web/src/shared/components/DocumentText.test.tsx` — the passage is drawn
  with its source named and linked, a failure is said in place, a checkbox after a
  quotation is reported with the document's line number (**fails without the
  offset**), and a checkbox inside the quotation is not a control.
* `apps/web/src/features/link-preview/components/LinkPreviewLayer.test.tsx` — a
  note whose body is a quotation previews the passage, not the directive.
* `node scripts/ui-probe.mjs scripts/include-surface-probe.mjs --seed demo` — the
  three observations in Consequences, on a real entry written through the
  composer, including the reload. It lives in `scripts/` rather than in `/tmp`
  because its *list* is the point (`F6`'s lesson): the surfaces `ADR-0168` §4
  named are what the next person would otherwise have to remember.
* `/tmp/probe-include-desktop.mjs` — the same walk against
  `pnpm --filter @orgdown/desktop dist`'s `OrgDown.app` with a real folder, plus
  the bucket file read from disk.
* `pnpm verify` — the whole gate.
