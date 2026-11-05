# ADR-0301: A Document Has No Command Bar

* **Status**: Accepted
* **Date**: 2026-11-01
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0298`, `ADR-0300`
* **Scope**: `apps/web/src/shared/components/layouts/DocumentSurface.tsx`,
  `apps/web/src/pages/NotePage.tsx`, `apps/web/src/pages/ClusterBoardPage.tsx`,
  `scripts/page-alignment-probe.mjs`, `scripts/short-window-probe.mjs`,
  `docs/design-system.md`

## Context

`ADR-0298` removed the repeated destination name from page chrome, and
`ADR-0300` placed the document title back on the page rail. The document still
opened with a sticky command strip above its title. The strip contained only a
view switch and two actions, so most of its width was empty. On a phone it read
as a band belonging to the card rather than as part of the document, and the
title appeared below a row with no visible subject.

Reducing the strip's inset would only move the same empty band. The strip had no
identity, state or navigation function that required a row of its own.

## Decision

### 1. A document begins with its own identity

`DocumentSurface` renders no command strip. A document's title is the first
visible object in its body, followed by its metadata and controls.

### 2. Commands share the document's fact row

The view switch and document actions sit at the end of the metadata row. They
remain subject to the document and share its content rail and wrapping rules;
they are not promoted to window chrome.

The controls scroll with the document. They are occasional document actions,
not persistent navigation, and a separate sticky band costs every reader height
so that a few controls can remain visible while writing.

### 3. No surface may recreate the band

A future document surface must not add a local page-title bar, a full-width
command strip or a spacer whose only purpose is to move controls away from the
document. If a control cannot explain itself beside the document it acts on, it
belongs in a menu or the command palette.

## Consequences

* A document's title starts directly on the page rail instead of below a
  content-free band.
* The metadata and commands form one readable cluster rather than two competing
  horizontal origins.
* On a phone the document gains vertical space and the title is the first thing
  under the card edge.
* Document actions are no longer available while scrolled deep into a long
  document; they are reached by returning to the document head or through the
  command palette.

## Alternatives considered

* **Keep the strip and reduce its height.** Rejected: a shorter empty band is
  still an empty band.
* **Place the title inside the strip.** Rejected: it makes the document's
  identity sticky chrome and separates it from the text it introduces.
* **Float the controls as an overlay.** Rejected: it preserves permanent chrome
  over the writing and makes a few occasional actions compete with the text.
* **Put every action in one menu immediately.** Rejected: the view switch is a
  direct reading choice and should remain legible beside the document facts.

## Compliance

* `DocumentSurface.tsx` has no `<header>`, no sticky command strip and no
  `--app-toolbar-height` reserve.
* `NotePage.tsx` and `ClusterBoardPage.tsx` consume `views` and `actions`
  through `DocumentSurface`; they do not recreate a local bar.
* `scripts/page-alignment-probe.mjs` asserts that a document has no page toolbar
  and that its title and first editor line share the page rail.
* `scripts/short-window-probe.mjs` verifies that a long document title never
  becomes a sticky lid over the editor.
