# ADR-0328: Notes and Adopted Org Files Share One Catalog

* **Status**: Accepted
* **Date**: 2026-11-07
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0293`
* **Scope**: `packages/orgdown-core/src/notes/adoption.ts`,
  `apps/web/src/shared/lib/workspace/adopted-notes.ts`,
  `apps/web/src/entities/note/api/note-repository.ts`,
  `apps/web/src/features/journal-settings/model/workspace-inventory.ts`
* **Note (Wave 1B)**: `features/workspace-export/model/workspace-files.ts` was
  removed with the export pipeline; the catalog rule it shared still applies to
  the notes surfaces.

## Context

`ADR-0293` adopted a folder's Org files only while `notes/` held no note. That
kept the original application layout untouched, but it made two valid layouts
mutually exclusive. A workspace that already contained a `notes/` document hid
every Org file elsewhere in the folder. In a mixed workspace — an application
note plus an older tree such as `articles/` — the user saw only the first half.

The folder is still the source of truth. A note in `notes/` and an older Org
file in `articles/` are both writing the user expects the document list,
search, export and settings count to see.

## Decision

1. Build one notes catalog from both sources: every parseable note under
   `notes/`, followed by every adoptable `.org` file elsewhere in the workspace.
2. Keep path resolution unchanged above the storage carrier. Adopted files are
   still addressed as logical `notes/<slug>.org` paths and mapped back to their
   real locations by `withAdoptedNotes`.
3. A native note keeps its plain slug when an adopted file wants the same name.
   The adopted file receives the existing deterministic folder-qualified or
   numeric suffix.
4. New notes created by the application continue to use the stable
   `notes/<day>/<id>/<id>.org` bundle layout. The catalog's root only controls
   the fallback for an uncatalogued flat notes path; it does not move existing
   adopted files.
5. Unreadable files in `notes/` remain listed so the existing unreadable-file
   reporting does not regress.
6. The export and inventory count use the same catalog, so both halves are
   visible to every surface that asks what notes exist.
7. A stable bundle id may also name a legacy flat file. Reads try the canonical
   bundle path first, then the flat `notes/<id>.org` compatibility path. Writes
   follow the path that was actually read, so opening an older file never
   creates a second copy in the new layout.

## Consequences

* A mixed workspace no longer loses older Org files when the first native note
  exists.
* No file is moved or rewritten. The application still reads adoption as a
  view of the workspace.
* Slug collisions are deterministic: the native note wins, and the older file
  remains readable under its qualified or suffixed address.
* Links and `#+INCLUDE:` paths continue to use the logical notes address.
* The catalog can be larger than either layout alone; callers that count or
  export notes must use `noteCatalog` rather than assuming `notes/` is complete.

## Alternatives considered

* **Keep choosing one layout.** Rejected: it hides valid user files and produced
  the reported empty catalog.
* **Move older files into `notes/`.** Rejected: adoption must not migrate or
  modify a folder merely because it was opened.
* **List the same physical file under both its real and logical paths.**
  Rejected: the list would show one note twice and make saves ambiguous.

## Compliance

* `packages/orgdown-core/src/notes/adoption.test.ts` covers mixed catalogs,
  native-name precedence, qualified names and logical listing.
* `apps/web/src/shared/lib/workspace/adopted-notes.test.ts` covers reading a
  mixed catalog through the carrier.
* `apps/web/src/entities/note/api/note-repository.test.ts` covers listing a
  native bundle and an adopted Org file in one repository result.
* The workspace export and inventory continue to derive their note set from
  `noteCatalog`.
* `apps/web/src/entities/note/api/note-repository.test.ts` covers a flat file
  whose name has the stable-id shape, including reading, saving and the absence
  of a second bundle copy.
