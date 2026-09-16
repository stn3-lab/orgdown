# ADR-0163: A Format the Application Does Not Read Can Be a Plugin's Job

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `E8`; `F-DP-006`, `F-DP-003`)
* **Scope**: `apps/api` (`plugins/manifest.ts`, `plugins/run.ts`,
  `plugins/handler.ts`, `server.ts`), `apps/web`
  (`shared/api/plugin-bridge.ts`, `features/note-import/model/plugin-importers.ts`,
  `features/note-import/model/import-notes.ts`,
  `features/note-import/components/ImportNotesDialog.tsx`), `examples/`;
  `F-DP-006` US1, `F-DP-003` US2; `ADR-0125` §4 (the importers split in two:
  everyday formats stay, other people's formats go through plugins), `ADR-0075`
  (an import is planned before it is written), `ADR-0106` (a package's own files),
  `ADR-0036` (a plugin proposes, the application writes), `ADR-0003` (a plugin is
  the user's own program)

## Context

`ADR-0125` §4 split the importers: **everyday formats stay in the core** —
Markdown, HTML and OPML are read quickly, offline and without a dependency — and
**other people's formats** belong to plugins, which is where a vendor's export
format can be read by somebody who knows it, on the user's own machine.

The second half did not exist. `packages/orgdown-import` reads six formats
(`md`, `html`/`htm`, `opml`, `enex`, `docx`, and a Notion `.zip`), the dialog
offers exactly those, and everything else arrives as plain text — which is the
honest default (`ADR-0075`: a `.txt` was not written in Markdown) and also a dead
end for a format nobody wrote a reader for.

The plugin protocol could run a program, hand it workspace text, hand it the
entry a capture woke it for, and take back proposals (`ADR-0134`, `ADR-0140`).
It had no way to say **"I read this kind of file"**, and no way to hand a program
a file's *bytes* — the two things an importer needs.

## Decision

### 1. Nothing already working is removed; the built-in set is closed

`md`/`markdown`/`mdown`/`mkd`, `html`/`htm`, `opml`, `enex`, `docx` and `zip`
stay where they are. They are offline, dependency-free and tested, and deleting a
working reader to make a point about architecture would take a capability away
from every user in exchange for nothing. What this record adds is the **door**:
a format the application does not read can now be a plugin's job, so the core
never has to grow another importer to keep up with other people's exports.

### 2. A plugin declares what it reads

```json
{
  "manifestVersion": 1,
  "id": "zotero-csv",
  "name": "Zotero 导出（CSV）",
  "imports": [{ "extension": "csv", "name": "Zotero 导出（CSV）" }]
}
```

The shape is closed like the rest of the manifest (`ADR-0003`): an `extension`
of lowercase letters and digits with no dot, and a non-blank `name` for the
dialog to offer. Anything else refuses the manifest rather than being guessed at
— the same discipline `permissions`, `triggers` and `engines` already follow.

### 3. The application decides who reads a file, and built-ins win

The extension is the whole decision, and it is the user's own (`ADR-0075`). When
a file's extension is one this application reads itself, the plugin is not asked
— a plugin cannot take over a format the application already understands, and
enabling one never costs a user the offline reader they had. A declared
extension nobody built in claims becomes an **offered reader** for that
extension, and only from plugins that are **enabled** (`ADR-0065`).

### 4. The bytes go over the bridge, one file at a time

`POST /plugins/import { id, name, bytes }` — `bytes` base64-encoded, capped at
**25 MB** (the same ceiling an attachment has). The plugin is handed
`input.import = { name, extension, bytes }` and `trigger: "import"`, so a plugin
that does several things can tell this occasion apart from the others
(`ADR-0136` §5).

**No permission is required for the input.** The file is one the user chose *for
this plugin* in the import dialog, exactly like the answers in `config.json`
(`ADR-0125` §5.2) — nothing is read out of the workspace behind the user's back.
The result is text the application writes, so `workspace:write` is not involved
either: a plugin that reads a format still does not write.

### 5. What comes back is a document and a report, and the user still sees a plan

```json
{ "text": "* 一篇笔记\n…", "kept": [{ "reason": "image", "text": "![](x.png)" }] }
```

* `text` is the Org document, and it goes into the **existing import plan** — the
  dialog shows which note this file becomes, before anything is written
  (`ADR-0075`). A plugin's import is a proposal like any other (`ADR-0036`).
* `kept` is optional and reuses the **closed vocabulary** the built-in readers
  report in (`html`, `image`, `dropped`, `embedded`, `packed`, `database`), so
  the plan's sentence counts a plugin's losses the same way it counts its own.
  An unknown reason is a refusal: a new kind of loss is a new decision.
* An empty `text` means "there was nothing here", which the plan says beside the
  file's name — the same answer a `.txt` with nothing in it gets.

### 6. What this does not do

* **No bytes back.** A plugin cannot hand over the pictures it unpacked: bytes in
  a JSON pipe is the decision `ADR-0140` already deferred, and an importer that
  needs it must wait for that record.
* **No auto-detection.** The extension is the user's claim about their own file
  (`ADR-0075`), not something sniffed from the first bytes.
* **No folder importers.** A plugin reads one file; a folder of notes is the
  built-in path's job.
* **No marketplace.** Where a plugin comes from is `E3` and needs its own record.

## Consequences

* **A dead end became a door.** A format nobody wrote a reader for now has
  somewhere to go that is not "the core grows another importer", which is what
  `ADR-0125` §4 decided and what this record makes true.
* **The example is a real one**: `examples/zotero-csv` reads a Zotero CSV export
  and turns each item into a heading, and `apps/api/src/plugins/example-import.test.ts`
  runs it as a **real process** through the host's own code path, so the protocol
  is an executable specification (`ADR-0125` §5.4).
* **The plan still holds the user's hand**: a plugin's conversion is shown,
  counted and refusable before a file is written, exactly like a built-in one.
* **Two real defects were found on the way, and both are fixed with the test that
  found them**: importing a Markdown file whose whole content is one `# Heading`
  **hung the browser tab forever** (the loop that skips the blank lines under a
  promoted title asked an empty array for `rest[0]`, got `undefined`, which reads
  as blank, and shifted nothing for as long as the tab stayed open), and a
  plugin's `#+TITLE:` was **ignored** — the note was named after the file and the
  title line was written twice, which the probe caught on the running
  application. The import dialog's two file pickers were also named so that one
  label was a prefix of the other, which `getByLabel` in a probe, and a
  screen-reader user querying by name, both resolve to two controls.
* **Named, not hidden**: no assets back, no auto-detection, no folder importers,
  no marketplace, and a plugin's import cannot run over a folder picker's media
  files (media is copied, never read).

## Alternatives considered

* **Delete `docx` and the Notion `.zip` reader and rebuild them as plugins.**
  Rejected: it removes working offline capability to satisfy a diagram. The
  decision was about where *new* formats go; the ones that already work are the
  users' and the tests'.
* **Require `workspace:read` for the input bytes.** Rejected: nothing is read
  from the workspace. The file came from the user's own file picker, chosen for
  this plugin at this moment, which is the same standing `config` has.
* **Let a plugin declare `md` and take over the format.** Rejected: the
  application's own reader is what a user gets without installing anything, and
  a plugin that could shadow it would make an existing capability depend on a
  switch.
* **Let a plugin return `writes`/`creates` for the import instead of `text`.**
  Rejected: it would put a file's path and contents in the plugin's hands and
  skip the plan the user is supposed to see (`ADR-0075`).
* **Sniff the format instead of asking the extension.** Rejected: `ADR-0075`'s
  rule — a `.txt` is not Markdown however much Markdown it contains — and a
  sniffer is a second guess about a file the user just named.

## Compliance

* `apps/api/src/plugins/manifest.test.ts` — an `imports` entry is read; a bad
  extension, a blank name, a non-array and an entry that is not an object each
  refuse the manifest.
* `apps/api/src/plugins/run.test.ts` — the bytes reach the plugin as
  `input.import` with the trigger `import`; the answer's `text` and `kept` come
  back; an unknown `kept` reason and a `kept` entry that is not an object are
  refusals; a file over the cap is refused before a process starts.
* `apps/api/src/plugins/handler.test.ts` — the route's statuses: a missing id,
  an unknown plugin, and a refusal.
* `apps/api/src/plugins/example-import.test.ts` — `examples/zotero-csv` run for
  real over a small export: quoted cells, a comma inside a title, HTML in an
  abstract reported as `kept`, no invented line for a field the file did not
  have, and a CSV that is not the format it claims failing with its own sentence.
* `apps/web/src/features/note-import/model/plugin-importers.test.ts` — only
  enabled, compatible plugins are offered; a built-in extension is never offered
  to a plugin; a plugin's document names the note through its own `#+TITLE:`;
  an extension nobody claims keeps the plain-text answer; a failure passes the
  plugin's sentence on; and a reason this application cannot name is dropped
  rather than invented.
* `apps/web/src/features/note-import/model/import-notes.test.ts` — a plugin's
  answer becomes an import candidate with its report counted by the
  application's own sentence, a plugin that fails is reported by name rather
  than silently becoming plain text, and a built-in format is never read by a
  plugin.
* `apps/web/src/pages/NotesPage.plugin-import.test.tsx` — the whole path in the
  page: the picker offers `.csv`, the file travels as base64 over the bridge,
  the plan names the note, the report line shows, nothing is on disk until 导入,
  and the written note is exactly the plugin's document with the title line
  written once.
* `packages/orgdown-import/src/markdown.test.ts` — a file that is nothing but a
  heading converts instead of hanging.
* Measured on the running application: a real bridge, `examples/zotero-csv`
  installed and enabled in the probe workspace, a real Zotero-shaped CSV chosen
  in the import dialog — the picker's `accept` ends in `.csv`, the dialog says
  which formats a plugin claimed, the plan reads
  `会新建 1 篇笔记 sample-export · 来自 sample-export.csv · 1 处 HTML 原样保留`,
  the import writes the note, and opening it shows both items with their fields
  and no leftover title line (`/tmp/plugin-import-*.png`).
* `pnpm verify` — the whole gate.
