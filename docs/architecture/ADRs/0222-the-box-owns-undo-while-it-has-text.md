# ADR-0222: The Box Owns Undo While It Has Text in It

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (found by pressing `⌘Z` in the capture box
  with half a sentence typed: the **committed** entry came out of the file, the
  half-typed sentence stayed in the box, and the box's own undo could not be
  reached at all)
* **Scope**: `apps/web/src/features/commands/CommandProvider.tsx` and its test,
  `scripts/undo-probe.mjs`, `docs/product/zh-cn/features/F-OE-016.md`;
  `F-OE-016` (what undo means here), `ADR-0002` (the file is the truth, so what
  was taken out is what the file says)

## Context

`F-OE-016` states this application's division of labour: the workspace keeps
**one** undo stack — a journal write and a note write are the same kind of step —
and the block editor is the exception, because it has its own input history.
`CommandProvider` implements it by exempting `[data-org-editor]`, and by letting
any chord **with a modifier** through while the caret is in a text field (a bare
key in a field is typing, so `Enter` is left alone).

The capture box is a plain textarea. It is a text field in every sense except
that it is not the block editor — and the exemption was written for the block
editor. Measured in the packaged application, with the caret in the composer:

| What the writer did | What happened |
| :--- | :--- |
| wrote an entry, pressed `Enter` → the file had it | ✅ |
| typed a sentence, **not** submitted | the box held it |
| pressed `⌘Z` | the **committed entry left the file**, the typed sentence stayed, and the box's own undo was unreachable |

The reflexive chord in a half-written sentence therefore reached past the box
and took a line out of the workspace — the opposite of what the writer meant, and
the kind of surprise that makes somebody distrust a text file they cannot see.

## Decision

### 1. A field with text in it owns undo and redo

While the caret is in a text field (`input`, `textarea` or `contenteditable`) and
the field **has text in it**, `⌘Z` / `⌘⇧Z` / `⌘Y` belong to the field: its own
typing history, which the browser is the only one that knows. Measured after the
rule: with `打到一半的文字` in the composer, one `⌘Z` leaves `打到一半的文` in the box
and the committed entry **untouched** in the file.

### 2. An empty field leaves the chord to the workspace

An empty box has nothing of the writer's to take back, so the chord is the
promise `F-OE-016` makes: **`⌘Z` undoes what you just did**. Right after the
composer submits a line the box is empty, and that write is what comes back —
measured, with the caret still in the composer (the probe's first two steps).

### 3. The block editor keeps its blanket exemption

`[data-org-editor]` still owns *every* key but the palette (`ADR-0062`), because
it is the one surface with a document-wide history of its own. This record is
about the fields that have no such stack.

### 4. Everything else keeps working while typing

`⌘K`, `⌘⇧I` and the rest are deliberate actions rather than text; the rule above
is two keys, not "no chords in a field".

## Consequences

* `⌘Z` now means one of two things, and the thing it means is decided by whether
  the box holds the writer's characters — which is also how the writer is
  thinking at that moment.
* The workspace undo is still reachable at the moment it is most wanted (just
  after submitting), which a blunt "any focused field owns undo" would have
  broken.
* A text field this application adds later inherits both halves of the rule by
  being a text field, rather than by being added to a list.

## Named, not hidden

* **Not "no chords in a text field".** Search, capture and the palette still work
  while typing.
* **Not a change to what the workspace undo covers.** One stack for every write,
  as `F-OE-016` says; this record only decides who gets the chord.
* **Not measured on Windows or Linux.** The rule treats `⌘Y` as redo there too
  (it is the same `Mod`), but this machine is a Mac (`E11`).

## Alternatives considered

* **Any focused field owns undo.** Rejected: it would make "write a line, press
  `⌘Z`" do nothing at all, and that flow is the reason the workspace stack exists.
  `scripts/undo-probe.mjs` holds it as a case.
* **Leave it as it was.** Rejected: `⌘Z` in a half-written sentence deleting a
  committed entry is the worse of the two surprises, and it is invisible.
* **Exempt the command by name** (`journal.undo`). Rejected: the same chord is
  registered on several pages, and the question ("who does this key belong to?")
  is about the keyboard, not about one command's id.

## Compliance

* `CommandProvider.tsx` — the field's text is read from the event target, and the
  two chords are skipped while it is not empty; the reason is written above it.
* `CommandProvider.test.tsx` — eight tests, two of them this rule:
  `⌘Z` in a field **with** text does not run the global undo, and `⌘Z` in an
  **empty** field does. **Falsifiable, measured**: removing the two lines fails
  「leaves undo to a text field that has text in it」.
* `scripts/undo-probe.mjs` — six steps on the packaged application, all green:
  write → `⌘Z` → file without it; `⌘⇧Z` → back; tick → `[X]`; `⌘Z` → `[ ]`; and
  the new one: `打到一半的文字` → `⌘Z` → `打到一半的文`, with the committed entry
  still in the file.
* `F-OE-016`'s implementation note gained the rule, so the feature document and
  the keyboard agree.
* `pnpm verify` stays the gate.
