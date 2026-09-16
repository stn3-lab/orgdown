# MVP: The Capture Loop

> Status: shipped · Last reviewed: 2026-09-13

## What this MVP is

The smallest OrgDown that performs the product's core job end to end: capture
what you notice, keep it findable, and get a document back out. It is one loop
rather than one feature, because a second brain that cannot close the loop is
just a folder.

| Stage | What works today | Requirement |
| :--- | :--- | :--- |
| **Capture** | Opening the app puts the caret in a composer. Enter files the entry, Shift+Enter adds a line, `Cmd/Ctrl+Shift+I` captures from anywhere. | `F-CI-001` |
| **Organise** | Tags (`#tag` and Org's `:tag:`) are clickable and become a search, and the vocabulary counts notes as well as entries. `Cmd/Ctrl+K` searches the whole workspace — journal entries and notes — and shows the matching line. Task checkboxes toggle in place. One link graph spans journal and notes — promoting an entry to a note really does give the entry a backlink — and a `[[…]]` reference in the text opens whatever it points at. | `F-OE-009`, `F-OE-010`, `F-IA-003`, `F-TPM-001` |
| **Edit** | A capture can be rewritten in a CodeMirror 6 block: Org syntax stays visible but highlighted, Enter continues a list or checkbox item, Tab indents, Cmd/Ctrl+Shift+↑↓ moves a block, and undo/redo works inside the editor as well as over the file. `/` opens slash commands and `Cmd/Ctrl+Shift+P` the command palette. | `F-OE-002`, `F-OE-003`, `F-OE-015`, `F-OE-016` |
| **Assist** | On one entry: polish, tag suggestions the user accepts chip by chip, and a conversation that can replace the entry with a version the user picks. All of it through the user's own local agent, never a model endpoint. What arrives can also be tagged by rules the user wrote themselves — a query plus the tags to add, run on a capture and reported on the entry, with no agent involved. | `F-IA-001`, `F-IA-002`, `F-IA-006`, `F-IA-007` |
| **Output** | The current view — the journal, or the results you just narrowed down, notes included — exports from one menu as Markdown, a standalone HTML file, or a PDF via the browser's print dialog. | `F-OI-001`, `F-OI-002` |

## How it is stored

The journal is a directory of plain-text files, one per period (`weekly` by
default), with entries as Org headings carrying an `:ID:` and absolute
timestamps. See [ADR-0007](../architecture/ADRs/0007-journal-file-layout.md).

The text is the source of truth and everything else is derived
([ADR-0002](../architecture/ADRs/0002-data-source-of-truth-and-storage-layering.md)),
so all of the following are true:

* Files open in Emacs and any other Org Mode tool.
* Captures, edits and deletions touch only the lines they own; hand-written
  content in the same file is preserved byte for byte.
* Browser storage is a fallback that may be evicted, and the product says so
  rather than pretending otherwise. A granted local folder is the only carrier
  that satisfies the sovereignty promise.
* Conversations with the assistant live beside the workspace in `.orgdown/ai/`,
  never inside the notes; deleting that directory loses no knowledge
  ([ADR-0009](../architecture/ADRs/0009-ai-conversation-storage.md)).

## Deliberately out of scope

* **The editor highlights by line, not by structure.** CodeMirror 6 runs a
  tokenizer over each line ([ADR-0006](../architecture/ADRs/0006-editor-parsing-stack.md));
  a Lezer grammar that understands Org nesting is the next step.
* **Search is a linear scan.** Correct, dependency-free, and slow on a large
  journal; a rebuildable index replaces it with `F-IA-003`.
* **Blocks have names, but only the ones somebody gave them.** A `#+NAME:`
  paragraph is addressable as `((name))` or `[[name]]` inside its note
  (`ADR-0018`), and the query language answers filters, `or`, groups and
  properties — but an unnamed paragraph still has no address, transclusion is
  deliberately absent, and a query that ranks by relevance is still ahead
  (`F-OE-001`, `F-OE-009`, `F-OE-014`).
* **No unattended intelligence.** A suggestion or a conversation is asked for
  one entry at a time, and nothing changes until the user applies it. The
  Agent-mode batch editor and multi-block context are still to come (`F-IA-007`).
* **No sync and no plugins.** Those are later stages of the roadmap.

## How to verify

```bash
pnpm verify   # secret scan, lint, type checks, unit tests, production builds
```

Manual run-through of the loop:

1. `pnpm dev`, open the app. The caret is already in the composer.
2. Type `- [ ] write weekly report #work` and press Enter.
3. Click the checkbox; it stays checked after a reload.
4. Click `#work`; the journal switches to search showing that entry.
5. Press the export button and choose Markdown; a file named `orgdown-export.md` downloads.
