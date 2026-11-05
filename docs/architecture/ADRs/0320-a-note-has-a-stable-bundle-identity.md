# ADR-0320: A Note Has a Stable Bundle Identity and a Display Title

* **Status**: Accepted, revised by ADR-0322
* **Date**: 2026-11-02
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0049`
* **Scope**: `packages/orgdown-core/src/notes/paths.ts`,
  `packages/orgdown-core/src/notes/file.ts`,
  `packages/orgdown-core/src/notes/adoption.ts`,
  `apps/web/src/entities/note/api/note-repository.ts`,
  `apps/web/src/entities/attachment/api/attachment-repository.ts`,
  `apps/web/src/shared/lib/workspace/adopted-notes.ts`,
  `apps/web/src/pages/NotePage.tsx`,
  `docs/product/zh-cn/features/F-OE-005.md`,
  `docs/product/zh-cn/product-model.md`

## Context

The first note layout made the display title the file name. That coupled three
different things: identity, presentation, and the path used by links and open
tabs. Editing a title moved the file and made existing references dangle.
Adopting an existing Org workspace also needed a precise boundary: opening a
folder must not move its files or mix unrelated root-level Org files into a
workspace that already keeps notes under `notes/`.

Notes also need material that belongs to them. Attachments, saved external
references and future generated snapshots should travel with the document
instead of accumulating in one workspace-wide directory.

## Decision

### 1. New notes use a stable, dated bundle id

A newly created note is written as:

```text
notes/YYYY-MM-DD/YYYYMMDD-HHmmss-N/YYYYMMDD-HHmmss-N.org
```

The directory and file stem are the note id. The date in the path is derived
from the id, so the bundle can be found without a database. `N` is a
one-based sequence that keeps two notes created in the same second distinct.

The id is the note's identity in routes, open tabs, pins, link references and
the repository API. It is not a display string.

### 2. The title and subtitle are frontmatter content

The visible document identity comes from:

```org
#+TITLE: The display title
#+SUBTITLE: An optional subtitle
```

The document list, tab labels, quick switcher and document page use these
values. A file without a title remains readable; the parser falls back to the
note id rather than inventing metadata in the file.

### 3. Editing a title never moves the file

The document page edits `#+TITLE:` and `#+SUBTITLE:` in place. It does not
derive a new slug, rename the bundle or rewrite inbound references. This keeps
the identity stable and makes title editing a content operation.

The legacy `rename` repository method remains for callers that only need to
replace the display title, but it uses the same in-place metadata write.

### 4. Attachments and references live beside the note

For a stable bundle, the workspace-relative logical paths are:

```text
notes/<id>/assets/...
notes/<id>/references/...
```

The workspace carrier resolves those paths beside the real document at
`notes/<day>/<id>/`, so a copied or backed-up note bundle carries its material.
The logical path is intentionally independent of the date so existing callers
do not need to reconstruct the bundle path.

### 5. Legacy and adopted notes remain readable

Existing flat `notes/<slug>.org` files remain valid and are never migrated
implicitly. A workspace with at least one note under `notes/` is not adopted
from the workspace root, so unrelated root-level Org files cannot appear to
move into or out of the note catalog.

A workspace with no notes of its own may still adopt existing Org files in
place. Adoption is a way of reading the folder, not a migration. New notes in
an adopted workspace use the stable bundle layout unless the caller is writing
to a legacy note that already exists at the root.

## Consequences

* Title changes do not break links, tabs, pins or open-document history.
* Two notes created at the same second have distinct paths.
* A note bundle can own attachments and references without a second database.
* Existing plain Org files remain usable, and opening an existing workspace
  does not move the user's files.
* The list may contain both legacy flat paths and stable bundle paths during the
  transition; both are addressed through the same note id.
* Any new storage backend must implement the same logical path mapping.

## Alternatives considered

* **Use the title as the identity.** Rejected: it makes a display edit a
  filesystem migration and breaks references.
* **Store identity in a database.** Rejected: the workspace must remain useful
  as plain files and without the application.
* **Migrate every existing note on first open.** Rejected: opening a folder is
  not permission to rewrite its layout.
* **Put all attachments in one global folder.** Rejected: it separates a note
  from the material it needs to remain intelligible.

## Compliance

* `paths.ts` builds stable bundle paths and validates them.
* `file.ts` reads and writes `#+TITLE:` and `#+SUBTITLE:` without changing
  identity.
* `note-repository.ts` creates new bundles, writes metadata in place and keeps
  legacy paths readable.
* `adopted-notes.ts` maps logical bundle paths to real workspace paths,
  including `assets/` and `references/`.
* `noteCatalog` refuses to mix root-level files into a workspace that already
  has notes under `notes/`.
* Repository, document-page, adoption and attachment tests cover stable paths,
  title changes, bundle side directories and the no-migration rule.
