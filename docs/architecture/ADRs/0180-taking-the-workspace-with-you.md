# ADR-0180: Taking the Workspace With You

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `C7`; `F-OI-001`)
* **Scope**: `packages/orgdown-export/src/workspace-archive.ts` (new),
  `apps/web/src/features/workspace-export/model/workspace-files.ts` (new),
  `apps/web/src/features/journal-export/use-journal-export.ts`,
  `apps/web/src/features/journal-settings/{JournalSettingsDialog.tsx,store/SettingsDialogProvider.tsx}`,
  `apps/web/src/shared/lib/storage/{file-bytes,blob-bytes}.ts` (new),
  `scripts/workspace-archive-probe.mjs` (new); `ADR-0002` (the text is the truth),
  `ADR-0007` (the buckets), `ADR-0012` (nothing runs without a permission)

## Context

This product has three exits, and all three are **renderings**: notes as Markdown
or HTML, a journal as a book or a PDF, a note printed for paper. That is what
those exports are for — a document to read or send — and none of them gives a
user their files back.

The one button that looked like the exception did not cover it either: the
settings dialog's 「导出全部」 downloaded the journal's buckets **concatenated into
a single `.org` file**. It was called "everything" and was one of the two
directories; the paths were lost in the concatenation, the notes were absent
entirely, and so were the attachments. For a workspace on a folder that costs
nothing (copy the folder) — but a workspace in a browser carrier has no folder to
copy, and that is exactly where a second brain has to be able to leave: a product
that keeps the user's writing in a database with no way out has a lock-in
problem, whatever its architecture says (`ADR-0002`).

The backlog had it recorded as a remainder: *"压缩包里也放日记条目"*.

## Decision

### 1. The archive is the files, at their paths, byte for byte

`buildWorkspaceArchive(files)` writes each file at **the path it has in the
workspace**, with **the bytes it was read as**. No rendering, no re-encoding, no
normalisation:

* unpacking it over an empty folder has to give a working workspace — the
  journal's buckets (`ADR-0007`), the notes directory, the attachments a note
  points at;
* a note that went through an encoder is no longer the user's file, and an image
  or a recording has no text to round-trip at all.

Entries are sorted by path, so the same workspace produces the same archive
however the carrier happened to enumerate it (`zip.ts` already fixes the
timestamps for the same reason).

### 2. Which files are the user's

`notes/` and `journal/` (attachments included), and **not `.orgdown/`**.

`.orgdown/` holds settings, plugin configuration, caches and the memory files a
feature keeps beside the workspace: facts *about* the writing rather than the
writing, and the one place in a workspace that can hold a token. The rule is a
list rather than a filter, so a file nobody thought of is left out by default —
an export that guesses is an export that leaks.

### 3. The button that promised everything now delivers it

The settings dialog's 「导出全部」 downloads `orgdown-workspace.zip`, and says what
happened: how many files went in, and — if any — which files it could not read.
A file that is listed but unreadable is the one failure an export must not hide,
because the user would find out when the archive mattered. The same act is on the
command palette as 「导出整个工作区（压缩包）」.

### 4. Two platform facts found on the way, written down once

* **`readBytes` answers `null` for a file that was written as text.** The port is
  honest about a carrier's two shapes (text and anything else), but it means
  "give me this file's bytes" has no single call, and the first version of this
  export read `readBytes` for everything and produced an archive of attachments
  only. `shared/lib/storage/file-bytes.ts` now answers the question once: bytes
  if the carrier has them, otherwise the UTF-8 bytes of the text — which is what
  the text was decoded from, so the round trip is exact.
* **`blob.arrayBuffer()` is not in every environment** this bundle is tested in.
  `shell-storage.ts` had known that for a while and kept a `FileReader` helper to
  itself; four callers were spelling the same fact three ways. It is now
  `shared/lib/storage/blob-bytes.ts`, and the two callers that used
  `arrayBuffer()` use it too.

## Consequences

* **Measured on the running application** (`scripts/workspace-archive-probe.mjs`,
  the demo workspace, the settings dialog, the real download): a **5114-byte**
  archive of **9 files** — four journal buckets and five notes — with
  `.orgdown/` absent, and two files compared byte for byte against the fixture
  they came from (`notes/间隔重复.org`, `journal/2026/2026-09-14.org`). The probe
  reads the archive itself rather than through the system's `unzip`: on macOS
  that one prints UTF-8 names in the terminal's encoding, so 「间隔重复」 comes
  back as replacement characters and the probe would be measuring the tool.
* **Falsified twice**: putting `.orgdown/` into the rule makes the probe fail with
  `压缩包带上了应用自己的状态：.orgdown/seed.json, .orgdown/suggestions.json`, and
  removing the sort makes the determinism test compare two different archives.
* **The port's asymmetry is recorded, not hidden**: no `readFileBytes` method was
  added to `StoragePort` (that would be four adapters implementing a rule that is
  really "a text file's bytes are the UTF-8 encoding of its text"); the helper
  above is the single answer until a carrier appears that cannot honour it.
* **Named, not hidden**: the archive carries no manifest or version file (a zip
  of Org files does not need one to be readable); attachments are included
  whatever their size, so a workspace full of recordings makes a large archive;
  and `.orgdown/` is still the user's to copy by hand if they want their settings.

## Alternatives considered

* **Keep the concatenated `.org`, and add the notes after it.** Rejected: the
  paths are the point — a concatenation is one document, not a workspace — and
  the old shape is still available where it belongs, as the timeline's rendered
  exports.
* **Zip the journal's buckets only** (the literal reading of the backlog line).
  Rejected: the notes are the other half of the same writing, and a browser
  carrier keeps them in files no other export can reach.
* **Render everything into Markdown inside the zip.** Rejected: that is the
  archive the notes page already offers, and it answers the other question
  ("give me something to read"). This one answers "give me my files".
* **Include `.orgdown/` for completeness.** Rejected: it is configuration rather
  than writing, and it can hold a token; "complete" is not worth shipping the
  user's credentials in an archive they might email.
* **Add a `readFileBytes` method to `StoragePort`.** Rejected for now, for the
  reason in Consequences; if a fifth carrier appears that cannot answer for a
  text file, this is the record that says where to put it.

## Compliance

* `packages/orgdown-export/src/workspace-archive.test.ts` — paths preserved, bytes
  verbatim (including a binary file), deterministic order, the folder option, and
  an empty workspace producing an empty archive. Two of these fail without the
  sort.
* `apps/web/src/features/workspace-export/model/workspace-files.test.ts` — the
  rule (`notes/`, `journal/`, attachments; not `.orgdown/`), byte-for-byte
  reading through both carrier shapes, and an unreadable file reported rather
  than dropped. Two of these fail when the rule or the reader is wrong.
* `apps/web/src/features/journal-settings/JournalSettingsDialog.test.tsx` — the
  button says how many files went in, and names the ones it could not read.
* `node scripts/ui-probe.mjs scripts/workspace-archive-probe.mjs --seed demo` —
  the measurement in Consequences.
* `pnpm verify` — the whole gate.
