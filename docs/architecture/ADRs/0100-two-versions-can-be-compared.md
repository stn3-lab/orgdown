# ADR-0100: Two Versions Can Be Compared

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/note-history/components/NoteHistoryDialog.tsx`); `F-OE-012`
  (the comparison half); `ADR-0022` (versions are kept before a write), `ADR-0002` (the file is
  the truth)

## Context

The history dialog could answer one question: **what changed since the version I picked**. It
compared the selected version with the note as it stands, which is the usual question and the one
the dialog shipped with.

`F-OE-012` names the other one, and it is a different question: **what changed between these two
moments**. It is how somebody retraces a decision they made twice — "I had it one way, then I had
it another, what exactly did I do in between" — and the two versions involved may both be old, with
the current text having moved on since.

## Decision

### 1. Every row can be either side of the comparison

The row itself stays the **left** side (and the version 「恢复这一版」 restores, as before). A
second, small control on the row — 「比它」 — names the **right** side. Clicking it again goes back
to comparing with the note as it is now, which stays the default: a dialog that opened on two old
versions would be answering a question the reader did not ask.

The row that is already the left side has its 「比它」 disabled, with the reason in its title: a
version cannot be compared with itself, and a button that looks pressable and does nothing is
worse than one that says it cannot.

### 2. The panel says what it is comparing

One line above the diff: 和「现在」比, or 和「初稿」比 when the right side is a kept version. A diff
without both sides named is a diff the reader has to reconstruct.

Nothing else changes: the same `diffSegments`, the same rows, the same 「恢复这一版」.

## Consequences

* `F-OE-012`'s named gap is closed: the dialog can compare a version with the current note **and**
  two kept versions with each other.
* The comparison is a **view**, not a new record: no snapshot is created by comparing, nothing is
  written, and the versions it uses are the ones the auto-snapshot rule already keeps (`ADR-0022`).
* Still open, and named: taking **part** of an old version (a line, a section) rather than
  restoring the whole body (`F-OE-012` US5), and the diff's own granularity — it is line-based, so
  a re-wrapped paragraph reads as a whole-paragraph change.
* `pnpm verify` remains the gate.

## Alternatives considered

* **A separate "compare" mode with two dropdowns.** More explicit, and it turns a list of versions
  into a form: the rows *are* the interface, and one of them is already selected.
* **Always compare the two newest versions when none is chosen.** A dialog that ignores what the
  user picked is a dialog that answers a different question than the one on screen.
* **Swap the sides when the second click names the first.** Clever, and it moves a row the reader
  did not touch: the left side is what 「恢复这一版」 acts on, and it should only move when the
  reader moves it.
* **Show both diffs (A→current and B→current).** Two diffs to reconstruct one answer from.

## Compliance

* `apps/web/src/features/note-history/components/NoteHistoryDialog.test.tsx` — the dialog opens
  comparing with 现在; choosing another version as the right side changes the header to that
  version's name and the diff to the two versions' texts (the current note's text is not in it);
  and the control is out of reach on the row that is already the left side.
* Measured in the running application (`docs/guides/ui-probes.md`, the `demo` dataset): two writes
  to a note produced two kept versions, the dialog listed both with a 「比它」 control each, the
  header read 和「现在」比, and choosing the second version changed it to 和「今天 22:06」比 with
  the first version's line shown as removed. Screenshot of the dialog.
* `pnpm verify` — the whole gate.
