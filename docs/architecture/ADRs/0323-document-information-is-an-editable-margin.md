# ADR-0323: Document Information Is an Editable Margin

* **Status**: Accepted
* **Date**: 2026-11-04
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0322`
* **Scope**: `packages/orgdown-core/src/org/document-metadata.ts`,
  `apps/web/src/features/document-metadata`,
  `apps/web/src/widgets/document-margin-panel`,
  `apps/web/src/pages/NotePage.tsx`,
  `docs/design-system.md`

## Context

Org metadata can appear as `#+KEY: value` lines at document or heading scope,
inside known drawers such as `:PROPERTIES:`, and inside drawers this application
does not interpret. It may contain repeated keys, interleaved source, or no
closing `:END:` at all.

Showing all of it in the prose made the document read like source. Hiding it
made it hard to inspect or edit. Moving only `PROPERTIES` into a separate
surface still left unknown keywords, unknown drawers, `:LOGBOOK:` and malformed
drawers with no honest home.

The writing surface already has one margin that switches between the outline
and the material the document cites. Document information is the third reading
of the same subject and should use that margin rather than introduce another
column or a second editor.

## Decision

1. The document margin has three readings: **大纲 / 引用 / 信息**. Opening a
   document starts on the outline; information is never the default page state.
2. The information reader preserves source order, document and heading scope,
   every occurrence of a repeated key, drawer names, source line numbers and
   whether a drawer closed. Repeated keys remain repeated key/value rows; they
   are not folded into an extra disclosure layer. `#+TITLE:` and `#+SUBTITLE:`
   remain document identity rather than ordinary information rows.
3. Known keywords and drawer properties are editable fields. An edit targets
   one exact source line and replaces only that line's value. It does not
   reserialize the document, reorder entries, rename keys, normalize casing or
   rewrite duplicated metadata.
4. Unknown drawers, `LOGBOOK` and unclosed drawers are shown as their exact
   source. The application does not guess a schema for them.
5. `设置 → 外观 → 文档信息` chooses whether the margin opens as structured fields
   or source. The default is **结构化**. Unknown material remains available as
   source in either reading.
6. In the writing surface metadata becomes a quiet locator rather than prose.
   Activating the locator opens the information reading and brings that entry
   into view.
7. An information edit writes the complete current source. When the editor has
   an unsaved body draft, the metadata change and the draft land as one write
   and one undo step.
8. A contiguous document preamble is one reading unit. It consists of the
   leading blank lines, comments, keywords and drawers before the first prose,
   headline, block, include or affiliated keyword. If the file starts with this
   material, the entire run is removed from the editor's body projection and
   represented once at the top of the note as `文档信息 · N 项 · M 行` (or
   `文档信息 · M 行` when it contains comments but no metadata entries).
9. The preamble boundary is computed once by core and shared by the metadata
   reader and `parseNoteFile()`. Source lines remain the edit authority; the body
   projection only translates its own indexes back to those lines. Metadata and
   TODO keyword declarations are still read from the complete source, because
   they may live in the part deliberately absent from the writing surface.
10. Structured information is one flat key/value list inside each document or
    heading scope. Its labels use the exact source tokens (`#+KEY:` and
    `:KEY:`), every row keeps its source line visible, and there are no
    additional semantic categories. A local 字段 / 源码 switch exposes the exact
    source without changing the workspace default.
11. The information margin can add a field without asking the user to learn
    where Org puts it. A document field is inserted as `#+KEY: value` at the end
    of the file header. A heading field is inserted in that heading's existing
    `:PROPERTIES:` drawer, or in a new drawer after the headline and its
    planning line. Malformed or unclosed drawers are refused rather than
    guessed around.
12. Adjacent metadata entries in the writing surface fold into one information
    locator. A single drawer still needs one locator, but a run of keywords,
    property drawers and other metadata no longer occupies one block per entry.

## Consequences

* Metadata has one visible home in a note, without taking space away from the
  writing or creating another permanent column.
* The file remains authoritative. Lines the application does not own survive
  inspection and editing byte for byte.
* A user can change common fields without learning the exact source syntax, but
  can still inspect the source when the shape is unknown or unusual.
* Editing a field requires a full-source write path in the note repository;
  body-only saves cannot change keywords in the title header.
* The editor must distinguish body-relative lines from source lines when a
  locator opens the margin or a field is brought back to the writing surface.
* A long Org header no longer pushes the document's first real paragraph down
  the page. Its comments, disabled directives, duplicate keys and unknown
  drawers remain available without being rendered as prose.
* Task extraction reads the declared TODO vocabulary from the full source while
  using body-relative line numbers for writes. Removing the header from the
  editor must not change how a task is classified.
* Key/value rows answer both “what is this value” and “where is it written”
  without a separate category or provenance badge on every row.
* Adding a field has one visible destination per scope. The reader does not
  have to infer whether the new information becomes a keyword or a property.

## Alternatives considered

* **Show metadata above the prose.** Rejected: it makes document information
  compete with the title and turns a reading page into a form.
* **Collapse metadata with no visible route to edit it.** Rejected: hidden
  information that cannot be found is still effectively missing.
* **Edit every drawer as an inferred key/value form.** Rejected: an unknown
  drawer does not promise that its lines are properties, and inventing that
  shape would lose comments, malformed lines and ordering.
* **Keep semantic categories above the key/value rows.** Rejected: the extra
  hierarchy made the inspector slower to scan and obscured the distinction that
  matters for editing, which is the document or heading that owns a line.
* **Add every new field to the file header.** Rejected: a property written under
  a headline belongs to that headline. Moving it to the header would change
  Org's meaning while appearing to be a harmless convenience.
* **Serialize the whole document after a metadata change.** Rejected: a change
  to one value must not reformat unrelated lines or change stable file names.
* **Make information the default for every open document.** Rejected: opening a
  document first asks where one is in it; the outline remains the default.

## Compliance

* `readDocumentMetadata()` returns scopes, entries, duplicate properties and
  source locations, and identifies the preamble's start, exclusive end, item
  count and comment count.
* `documentPreambleEndLine()` is the shared boundary used by document metadata
  and the note body projection.
* `parseNoteFile()` excludes the contiguous preamble from `note.body` and
  `replaceNoteBody()` preserves it verbatim when the body is saved.
* `setDocumentMetadataValue()` refuses prose and drawer delimiters and patches
  only a recognized keyword or property line.
* `insertDocumentMetadata()` owns the destination rule for new document keywords
  and heading properties. It inserts lines without rewriting surrounding bytes
  and refuses unclosed drawers.
* `DocumentMetadataPanel` groups entries only by scope, edits known fields as
  flat source-shaped key/value rows and keeps unknown drawers in source form.
  Repeated keys remain separate rows and every original source line stays
  addressable.
* `DocumentMarginPanel` resets to the outline for each document and switches all
  three readings without replacing its instance or changing width.
* `NotePage` renders the single preamble locator from complete source, rebuilds
  complete current source from a body draft, opens the information reading from
  the locator, and commits metadata edits through
  `NoteRepository.saveSource()`.
* Core, panel, repository, settings and page tests cover source order,
  duplicates, unknown and unclosed drawers, structured/source display, direct
  edits, locator navigation and the shared preamble boundary.
