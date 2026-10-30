# ADR-0262: A Note Holds Its References and Canvas

* **Status**: Accepted, **superseded in part**: §1's 引用 reading is superseded
  by [ADR-0290](0290-a-reference-stands-beside-its-line.md) — references stand
  beside the line that quotes them in 正文, so a note has two readings, 正文 and
  画布. One note identity, one reference source and one selection still hold.
* **Date**: 2026-10-25
* **Deciders**: OrgDown maintainers (the Da Vinci interface pass)
* **Scope**: `apps/web/src/app/AppRouter.tsx`,
  `apps/web/src/pages/NoteSurfacePage.tsx`,
  `apps/web/src/features/clusters/components/NoteViewSwitch.tsx`,
  `apps/web/src/widgets/app-sidebar/AppSidebar.tsx`,
  `scripts/cluster-workbench-probe.mjs`, `scripts/content-surface-probe.mjs`,
  `docs/design-system.md`, `docs/design/prototype/notes/design-system.md`,
  `docs/product/zh-cn/features/F-OE-013.md`

## Context

`ADR-0261` established that one document can be read as a continuous body and as
a spatial arrangement of its references. The implementation still exposed those
readings through a separate **工作台** destination in the sidebar. That made the
reading look like a different object with its own identity, even though every
fact it showed came from the same note.

The navigation also grouped destinations into **收集 / 整理 / 产出**. That
sequence described an ideal workflow rather than the user's actual movement.
Capture, writing, reference gathering and production are not three applications;
people move among them while working on one thing. The grouping consumed
vertical space and implied that a note had to graduate from one phase to another.

## Decision

### 1. References and the canvas belong to a note

There is no separate workbench destination. A note has three readings:

* **正文** — writing and reading the note itself.
* **引用** — the same body with its referenced material beside it.
* **画布** — the same referenced material arranged spatially.

All three readings share one note identity, one reference source and one
selection while the note is open. The reference rail and canvas are not notes,
projects or second stores.

### 2. One route carries every reading

The canonical addresses are:

* `/notes/:slug` for the body.
* `/notes/:slug?view=annotations` for references.
* `/notes/:slug?view=canvas` for the canvas.

An unknown `view` falls back to the body. `/clusters` redirects to `/notes`, and
`/clusters/:slug` redirects to `/notes/:slug` while preserving the query string
and hash. These redirects are compatibility paths for links written before this
decision; they are not a second route model.

### 3. The sidebar is a flat map of destinations

The rail lists **随记**, **文稿**, tasks, calendar, review and insights without
collect / arrange / produce headings. A heading that forces a lifecycle onto
every destination is removed; grouping remains available where a destination
actually has subordinate views, such as task lists.

### 4. Product vocabulary is 随记 and 文稿

**随记** replaces the product-facing name **时间线**. It covers short thoughts,
long passages, links and excerpts without implying a chronological obligation or
a diary habit.

**文稿** replaces **笔记** as the name of a durable authored document. It covers
research, planning, drafting and production without narrowing the object to
academic notes. Product-facing copy uses the new pair consistently; internal
identifiers and example content may keep their original words where changing
them would change storage or a user's own title.

The existing `/timeline`, `/notes`, `orgdown://note/…`, file paths and package
names remain unchanged. They are stable storage and address identifiers, not
product labels.

### 5. The Org text remains the only source of references

The 引用 and 画布 readings continue to derive their material from `[[…]]` lines
in the note. Selecting a material, switching readings, card position and zoom are
view state. No new material list, annotation database or cluster metadata is
introduced. `.orgdown/clusters/<slug>.json` remains only the canvas layout file.

## Consequences

* A reader can move from writing to sources to spatial arrangement without
  leaving the note or losing its identity.
* The sidebar becomes shorter and no longer teaches a mandatory workflow.
* Old workbench links continue to work through a single compatibility redirect.
* Product copy uses 随记 and 文稿; internal identifiers such as `timeline`,
  `note`, `cluster` and `clusters` remain for compatibility.
* The standalone cluster index page and its independent workbench entry are
  removed.

## Alternatives considered

* **Keep 工作台 as a top-level destination.** Rejected: it duplicates a note's
  identity and makes one document look like two products.
* **Use tabs only for the canvas.** Rejected: references and the canvas answer
  the same question about the same material; exposing only one as a note view
  would leave the model inconsistent.
* **Keep the collect / arrange / produce headings.** Rejected: the sequence is
  an explanation of the product thesis, not navigation.
* **Rename routes and storage with the product labels.** Rejected: that would
  break existing links and files without changing what users can do.
