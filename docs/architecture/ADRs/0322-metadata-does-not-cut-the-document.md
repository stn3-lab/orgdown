# ADR-0322: Metadata Does Not Cut the Document

* **Status**: Accepted
* **Date**: 2026-11-03
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0320`
* **Scope**: `packages/orgdown-core/src/notes/file.ts`,
  `docs/product/zh-cn/features/F-OE-005.md`

## Context

A note's display metadata is read from Org file keywords such as `#+TITLE:` and
`#+SUBTITLE:`. The document body is a different question. It is the text the
editor and reader own, and it must remain complete even when a keyword is not
the first line of the file.

Treating the title line as a pair of scissors made the two concerns depend on
each other: every line before `#+TITLE:` disappeared from the rendered body.
That loses ordinary prose, setup comments, property drawers and extension
keywords written before the title.

## Decision

Metadata lookup and body extraction are separate operations.

1. A note's title is the first `#+TITLE:` keyword in the preamble, before the
   first headline. Its position does not determine which earlier lines belong
   to the user.
2. The title header is the title line and the metadata keywords and blank lines
   immediately after it. This header is omitted from the body.
3. Every other source line belongs to the body, in its original order. This
   includes lines before the title and keywords this module does not own.
4. Body-relative line indices are mapped back to their exact source lines, so
   checkbox and task edits still address the intended line when the title sits
   below other content.
5. Saving a body preserves the title header in place. A file without a title
   does not acquire one as a side effect of a body edit.

## Consequences

* A title below ordinary text no longer discards that text.
* Frontmatter readers may find metadata without confusing metadata with the
  document's reading surface.
* The editor can show the complete body without moving or duplicating metadata.
* Body line editing is slightly more complex because body order may skip the
  title header; the shared source-line map keeps this behavior testable.

## Alternatives considered

* **Require `#+TITLE:` on the first line.** Rejected: existing Org files are
  valid and may place setup comments or other keywords before the title.
* **Treat every line before the title as metadata.** Rejected: keyword position
  does not prove that surrounding prose or a property drawer is metadata, and
  deleting it makes the rendered document incomplete.
* **Render the raw file and hide the title visually.** Rejected: the metadata
  would still enter the document outline, task parsing and reading surface.

## Compliance

* `scanNote()` records the title header without treating it as a body boundary.
* `readNoteBody()` returns body text and a source-line map.
* `parseNoteFile()` uses the body reader rather than slicing at the title.
* `replaceNoteBody()` preserves a mid-file title header in place.
* Note task and checkbox edits resolve body-relative indices through the map.
* Core regression tests cover prose, setup comments, property drawers and a
  title below other content.
