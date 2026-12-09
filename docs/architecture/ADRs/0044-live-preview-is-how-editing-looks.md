# ADR-0044: Live Preview Is How Editing Looks

* **Status**: Accepted, revised by `ADR-0331`
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/org-editor`, `shared/lib/settings/preferences.ts`,
  `workspace-settings.ts`, `features/journal-settings`, `widgets/journal-stream`,
  `pages/NotePage`); `ADR-0002`, `ADR-0006`, `ADR-0013`, `ADR-0043`;
  proposal: `docs/design/obsidian-alignment.md`

## Context

The reading surface taught the product one half of the lesson in `ADR-0043`: emphasis is markup,
and what it means is what a reader should see. The editing surface still drew the file — every
character, all the time — which is *Source mode* in Obsidian's vocabulary, and not the mode it
ships by default.

Obsidian documents the difference itself (R36): **Live Preview** "shows formatted text inline
while hiding most Markdown syntax. When your cursor enters formatted content, the underlying
syntax becomes visible for editing." **Source mode** "displays all Markdown syntax exactly as
written". And the mechanism is one we already run on — Obsidian's editor *is* CodeMirror (R27),
and CodeMirror's decorations are the sanctioned way to "style content, replace content, or add
additional elements", with `EditorView.atomicRanges` making replaced ranges skip during cursor
motion (R26).

So there was no missing dependency and no missing architecture. There was a surface we had only
used for colour, and a user who asked us to close the gap.

## Decision

### 1. Two editing modes, and the calm one is the default

`editorMode` is a workspace setting with two values, named as the user will meet them in the
settings dialog:

* **`live`** (default) — the text draws as writing; the syntax of an element returns while the
  caret is inside that element;
* **`source`** — every character, all the time.

It lives with the workspace rather than the machine, like the journal's grouping: it is a reading
habit, and habits should travel with the notes.

### 2. The reveal rule is per element, not per line

The unit that decides is the *element*: an emphasis, a link, a heading's line. The caret inside an
emphasised word brings that emphasis's markers back — both of them — while the emphasis beside it
stays drawn. Per-line reveal was rejected because half an emphasis on screen is a syntax error
being shown to the user as if it were meaning.

For a heading the element is the line, because a heading *is* the line. For an item's bullet and
a task's checkbox the element is the marker itself (`ADR-0289`): they say what the line *is*, so a
line being written keeps the shape it reads with, and the marker comes back where the marker is.

### 3. Only syntax that can be left out without losing text is hidden

Hidden today: emphasis markers, the stars of a heading (with the space Org requires after them),
the brackets and target of a link that has a label, and the delimiters of a code or verbatim span
— which the exporter already left out, so the surfaces now agree. Still drawn: tags, timestamps,
properties, planning lines, checkboxes, block references, and everything that is a value rather
than a delimiter.

The first three are punctuation; the rest are information. A mode that hid the sentence "this is
due Friday" to look tidy would be a mode that lies.

### 4. Hidden ranges are atomic

Every range live preview removes is handed to `EditorView.atomicRanges`, so cursor motion skips it
and the caret cannot be placed inside characters nobody can see. The widget that stands in for a
link lets clicks through, because a click is how the source comes back.

### 5. Nothing is written by drawing

The document is unchanged by the mode, and the editor holds the only copy (`ADR-0002` decision 5).
That is the invariant the tests assert: a link drawn as its label still leaves
`[[https://example.com][docs]]` in `state.doc`.

### 6. The move is a reconfiguration, not a remount

The mode lives in a CodeMirror compartment, so switching it keeps the caret, the selection and
the undo history. Recreating the editor would have been simpler and would also have thrown away
the user's place.

## Consequences

* A note reads as writing in the surface where people spend their time, which is what the
  Obsidian-shaped ask was about.
* The editor and the reading surface now share one token vocabulary and one class map
  (`org-token-classes.ts`); a new token kind fails the type check until both have a treatment.
* `textContent` is no longer the document in live mode. Tests that care about the text read
  `state.doc`, and tests that care about the screen read the DOM — a link's label is the first
  case, and it will not be the last.
* Drawing rules stay out of the tokeniser: `previewSpans` decides *what may be left out*, and the
  editor decides what to put there instead.
* Widgets are now the natural next layer (checkboxes, media, tables, blocks), which is `L2` in
  `docs/design/obsidian-alignment.md`. Each one owes a test that the file did not change.

## Alternatives considered

* **Keep source mode only and polish it.** Rejected: it is the gap the user reported, and it is
  the mode Obsidian explicitly does not default to.
* **Reveal per line** (the simpler approximation). Rejected for the reason in §2.
* **Fold the reading surface into the editor and let it be the only surface.** Rejected: reading
  is not editing. The journal card and the note's reading view have no caret, no IME and no
  accidental keystrokes, which is why they are better at being read.
* **A rich-text model with the file as an export.** Rejected by `ADR-0002`, and
  `docs/design/org-markup-rendering.md` §3.2 is the long version of why.

## Compliance

* `apps/web/src/features/org-editor/model/live-preview.test.ts` — which spans a line offers, per
  element; the element the caret is in keeps its syntax; a selection keeps everything.
* `apps/web/src/features/org-editor/ui/OrgEditor.test.tsx` — live preview hides the markers of an
  emphasis the caret is not in and brings them back when it enters; source mode shows every
  character; a link drawn as its label leaves the document untouched.
* `apps/web/src/shared/lib/settings/workspace-settings.test.ts` — the setting round-trips and
  falls back to live preview.
* `packages/orgdown-core/src/org/inline.test.ts` — `codeSpanContents` drops the delimiters of a
  code or verbatim span, so the reading surface, the editor and the exporter cannot disagree.
* `apps/web/src/features/org-editor/ui/OrgEditor.test.tsx` — the case that caught a real bug:
  spans are measured from the start of their line and the caret from the start of the document,
  and comparing the two directly revealed every element on every line after the first.
