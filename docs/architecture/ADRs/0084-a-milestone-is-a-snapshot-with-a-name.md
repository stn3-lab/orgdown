# ADR-0084: A Milestone Is a Snapshot With a Name

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-core` (`src/history/snapshots.ts`); `apps/web`
  (`shared/lib/workspace/{snapshot-storage,named-version}.ts`,
  `features/note-history/{hooks/use-note-snapshots.ts, components/NoteHistoryDialog.tsx}`,
  `pages/NotePage.tsx`); `F-OE-012` US-OE-012.1; `ADR-0022` (history lives beside the
  workspace, and is taken at the storage port), `ADR-0002` (the files are the truth),
  `ADR-0004` §3 (a draft and a file that disagree), `ADR-0016` (a rename is one action);
  R59/R52 (a list of places is a place)

## Context

History has worked since `ADR-0022`, and it works one way: **before** a document changes,
what it was is written to `.orgdown/history/<path>/<stamp>.org`, twenty versions deep, taken
at the storage port so that no write path can forget. What a version is *called* is a time,
because that is all the program knows about it.

`F-OE-012` US-OE-012.1 asks for the other half: an author who has finished a draft should be
able to say **"this one"**, give it a name, and mean it later. The gap was named in the feature
doc as 手动命名版本, and the workaround it suggested — "write a sentence about it in the note" —
is the shape of the problem: a milestone is a fact about the *writing*, and a timestamp is a
fact about the *clock*.

Three questions had to be answered.

1. **Where does a name live?** A snapshot is the document as it stood; it is read by `cat` and
   by nothing else. Writing a name into it would make it something the user did not write.
2. **What does "save a version" version?** The automatic path versions the text *before* a
   change, which is what makes going back possible. A milestone is the opposite gesture.
3. **Does the twenty-version limit apply to it?** The limit exists because an unbounded log is
   a disk that fills up (`ADR-0022`). A milestone is not a by-product of saving.

## Decision

### 1. The name is a sidecar, not a line in the snapshot

A named version is a snapshot **plus** a file beside it:

```text
.orgdown/history/notes/reading.org/2026-09-14T011500Z.org      ← the document as it stood
.orgdown/history/notes/reading.org/2026-09-14T011500Z.version  ← 「初稿完成」, and why
```

The sidecar is plain text like everything else here: the **name on the first line**, the
optional description after it (`formatVersionMark` / `parseVersionMark`). It can be written by
hand, which means a version can be named from outside the application — the same door the rest
of the workspace leaves open.

Nothing is added to the snapshot. A file that claimed to be the note's own text with a heading
on top would be a lie about somebody's material (`ADR-0002`), and the history's whole promise is
that a version *is* what the file was.

### 2. Naming takes a version of what is on disk now

`saveNamedVersion` reads the document and writes a snapshot of it under the current stamp, then
writes the mark. The page flushes a draft first (`ADR-0004` §3): naming a version and then
watching it differ from the screen would be a puzzle rather than a record.

Two gestures, one directory: automatic versions look **backward** (what the file was before it
changed), a milestone looks at **now** (what the author decided to keep). Neither is a second
kind of history, so both are listed by the same reader, diffed by the same comparison and
restored by the same ordinary write.

### 3. The count never deletes a version somebody named

`snapshotsToPrune` gains a `keep` list, and the storage decorator passes the snapshots that have
a mark. The twenty-version limit prunes **automatic** versions; a named one stays until the
history itself is deleted. "You saved twenty more times, so your milestone is gone" is not a
decision a program should make for an author who said *this one*.

The flip side is housekeeping: a mark whose snapshot is gone (somebody removed the file by hand)
is a name for nothing, and the next snapshot written in that directory sweeps it away. Deleting
`.orgdown/history/` still loses only the way back, and now that includes the names
(`ADR-0022`).

### 4. A version nobody named is still a version

`parseVersionMark` answers `null` for a missing file, an empty first line, or a name that is only
whitespace, and the dialog then shows the time — the same row it always showed. There is no
"unnamed milestone": an automatic version is not a named one, and inventing a name for it would
be the program talking about somebody's writing.

### 5. A version is compared and put back as the writing, not as the file

Building the dialog exposed what the history had been doing since `ADR-0022`. A snapshot is the
**file**, which is what makes it a version of the document rather than a rendering of one — but
a note's *text*, the part an editor owns and the part `save` writes, is what is **below its
header**. The page was comparing the file against the body and handing the file to a body write,
so:

* every diff began with a `#+TITLE:` line the user had not touched, and
* **restoring a version wrote the header into the body** — a real bug, with a note that gained a
  second copy of its own title the moment somebody went back a version.

The dialog now compares bodies and restores bodies (`useNoteSnapshots` parses each snapshot once).
The title, the status and the audience keep their own controls and their own history; a version
is about the writing. `ADR-0022`'s promise — "restoring is an ordinary write, so one `Cmd+Z`
takes it back" — is unchanged, and is now true of the text rather than of the whole file.

## Consequences

* `F-OE-012` US-OE-012.1 is met: the author types a name and an optional description, the version
  is listed with it (the name, the time, and the description under it), and restoring it goes
  through the ordinary write, so one `Cmd+Z` takes it back (`ADR-0016`, `F-OE-016`).
* The AC also names a **creator** ("如果是协作环境"): there is no collaborator identity in a
  single-user workspace, and this record does not invent one. It stays open with the
  collaboration phase.
* Still open in that feature, and named rather than implied: comparing any two versions
  (US-OE-012.4 — today a version is compared with the note as it is now), copying part of a
  version into the current text (US-OE-012.5), and entry-level history (a bucket file holds
  many entries, where a whole-file snapshot means little).
* A named version does not protect the *automatic* versions around it, and it does not make the
  history a backup: the directory is still deletable, and that is the point (`ADR-0002`).

## Alternatives considered

* **Put the name inside the snapshot** (`#+VERSION: 初稿完成`). One file instead of two, and the
  version stops being the document as it stood — the one promise the history makes.
* **One `index.json` per document** mapping stamps to names. A read-modify-write on every name,
  a file that can disagree with the snapshots beside it, and no way to name a version with a
  text editor.
* **Encode the name in the file name** (`2026-09-14T011500Z-初稿完成.org`). It breaks the sort
  order the reader depends on, and a name with a slash or a colon in it is a path problem.
* **Let the count prune named versions too.** Simple, and it deletes what the user deliberately
  kept.
* **Rename the *current* version instead of taking one.** "This is a milestone" is about a
  moment; the text may change a second later, and the milestone is what it was.
* **A separate `.orgdown/milestones/` directory.** A second history to list, to diff, to restore
  and to explain, for something that is a version with a name.

## Compliance

* `packages/orgdown-core/src/history/snapshots.test.ts` — a mark lives beside its version and
  maps back to it; format/parse round-trips a name with and without a description; a hand-written
  mark reads; a missing file, a blank first line and whitespace answer `null`; pruning never
  deletes a version named in `keep`.
* `apps/web/src/shared/lib/workspace/named-version.test.ts` — naming writes the snapshot of what
  is on disk and the sidecar beside it; naming does not version the version; a blank name and a
  missing note are refused; a carrier that cannot write answers `false` instead of throwing.
* `apps/web/src/shared/lib/workspace/snapshot-storage.test.ts` — a named version survives
  eighteen further saves while unnamed ones are pruned; a mark whose snapshot is gone is swept
  away.
* `apps/web/src/features/note-history/components/NoteHistoryDialog.test.tsx` — a named row shows
  its name and description while an automatic row shows its time; the button is out of reach
  until a name is typed; saving reports itself; a failure says so and claims nothing.
* `apps/web/src/pages/NotePage.test.tsx` — from the note page: 历史版本 → type a name → 保存为版本
  writes exactly two files (a snapshot and its mark) and the list shows the name.
* `apps/web/src/pages/NotePage.test.tsx` — going back a version leaves the file with **one**
  `#+TITLE:` line: the regression the body-and-file mix-up caused. Reverting the dialog to hand the
  whole snapshot to the write makes this test fail (checked), which is what the record claims.
* Measured in the running application with a probe (`docs/guides/ui-probes.md`, the `demo`
  dataset): 历史版本 → type 初稿完成 and a description → 保存为版本 reports 「已保存版本：初稿完成」
  and the list shows one row reading 「初稿完成 · 今天 17:18」 with the description under it; closing
  the dialog and opening it again shows the same row, which is the name coming back from the
  sidecar rather than from the page's memory. The two files it writes are asserted in
  `NotePage.test.tsx` (one `.org`, one `.version`, nothing else).
* `pnpm verify` — the whole gate.
