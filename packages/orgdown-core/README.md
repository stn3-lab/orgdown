# @orgdown/orgdown-core

Framework-free Org Mode parsing and serialisation. No DOM, no React, no I/O:
everything here is a pure function over strings, which is what makes it testable
and reusable by the web app, the future API and the CLI alike.

This package is the executable form of
[ADR-0002](../../docs/architecture/ADRs/0002-data-source-of-truth-and-storage-layering.md):
the plain text is the source of truth, so **round-tripping is a correctness
requirement, not a nicety**.

## Modules

* `org/` — the Org grammar: `inline` (single-line analysis: heading structure,
  TODO keywords, priority cookies, checkboxes, tags, links, timestamps, code
  spans), `document` (headline structure and property drawers), `edit`
  (range-based text edits), `tasks`, `tags`, `links`.
* `journal/` — read and edit the bucket files: `paths` maps an instant to a file
  (`ADR-0007`), `file` appends, edits, moves and removes entries while leaving
  every other byte alone.
* `notes/` — standalone note paths, titles and bodies.
* `edit/undo-stack` — the undo history both writers share.
* `workspace/settings` — the two facts about `.orgdown/config.json` that more
  than one writer needs (`ADR-0012`).

## Loaded by Node, not only by a bundler

The web application imports this package through Vite, and the agent bridge
imports it directly with Node — which has no bundler to resolve an extensionless
relative import. Relative imports here therefore carry the `.ts` extension, and
the package is **type-checked rather than compiled** (`pnpm verify` runs `tsc`
with `noEmit`). That is what lets one definition of the file format serve the
interface, the bridge and, later, the command line.

## Round-trip contract

For any document `d`:

```text
readJournalEntries(appendJournalEntry(text, draft, bucket)) ⊇ { draft }
```

and for any bucket `b`:

```text
appendJournalEntry(b, draft, bucket) preserves every line of b byte for byte
```

The second property holds because editing is **range-based**: the writer splices
the lines it owns and leaves everything else alone, including structure it does
not understand. Editing a bucket by hand — or with Emacs' `org-journal` — is
therefore safe: OrgDown will not silently drop what it did not write.

## Deliberate Stage 1 limitations

These are known and tracked, not oversights:

* **Timestamps are ISO 8601 UTC** in the property drawer
  (`:CREATED: 2026-09-13T11:20:00.000Z`) rather than an Org inactive timestamp
  such as `[2026-09-13 Sat 19:20]`. Rationale: exactness and timezone safety.
  Org's own format loses seconds and timezone, which is unacceptable for a
  multi-device audit log. Rendering Org-native timestamps belongs to the export
  pipeline.
* **`org/inline` is not a complete Org parser.** Unrecognised syntax degrades to
  plain text rather than being misinterpreted.
* **Bold and italic emphasis is not tokenised.** The delimiters are far too easy
  to confuse with ordinary punctuation in prose and URLs; the editing engine
  will implement emphasis properly using the real parser.
