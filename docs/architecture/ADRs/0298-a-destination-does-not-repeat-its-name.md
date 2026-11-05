# ADR-0298: A Destination Does Not Repeat Its Name

* **Status**: Accepted, revised by ADR-0300, ADR-0301, ADR-0303 and ADR-0316
* **Date**: 2026-11-01
* **Deciders**: OrgDown product owner and maintainers
* **Scope**: `apps/web/src/shared/components/layouts/PageFrame.tsx`,
  `apps/web/src/shared/components/layouts/DocumentSurface.tsx`,
  `apps/web/src/features/open-documents/components/DocumentTabs.tsx`,
  `apps/web/src/pages/`, `packages/design-tokens/src/tokens.css`,
  `scripts/page-alignment-probe.mjs`, `docs/design-system.md`

## Context

The application named the current destination twice: once in the rail or phone
bar, and again in a sticky page-title row. To make those titles agree with
timeline tracks, task checkboxes and editor gutters, `ADR-0297` added a global
`--app-page-leading` reserve. The reserve grew to 86px on a Mac. Removing the
title row then exposed the real problem: every page still paid for a rail whose
only purpose had been to place the repeated title.

The repeated row also made page content start below a label the reader had
already read. On a document, a visible identity title above the content competed
with the document's own title. On a working page, the row spent height without
answering a new question.

## Decision

### 1. Navigation names the destination

The rail, the phone bar and the document tabs say where the reader is. Working
pages do not draw that name again in a sticky toolbar or page-title row.
Settings follow the same rule inside the page: the margin's current section
already names the open group, so `SectionHead` keeps that name for assistive
technology but does not paint it again.

Each route keeps exactly one `h1` for document structure and assistive
technology. On a working page that heading is `PageIdentity`, rendered
`sr-only`.

### 2. A document title belongs to the document

A document's title is content, not window chrome. `DocumentSurface` draws it in
the document body, where it scrolls with the writing. The command strip carries
only views, actions and live state.

### 3. The page frame has one structural origin

`PageContentColumn` begins after one `--app-page-gutter`. Toolbars, bodies and,
when present, the open-document strip share that structural origin. Width modes
change the right edge only.

There is no global title-leading token and no runtime title measurement.
Leading affordances own only their local width:

* a document's title and first editor line share
  `--app-document-text-leading`;
* a task ledger owns the space before its row text with
  `--app-task-ledger-leading`;
* the journal's time track and node own the space before a record.

These values do not move the page origin or any other route.

### 4. Chrome does not follow content measurements

When present, the open-document strip is document chrome. It starts on the page
gutter and does not measure an `h1` to decide its inset. A document's fold
gutter or reading margin must not slide the strip sideways.

### 5. Layout is structural; acceptance is visual

The structural test compares the page column and body origin. The visual test
compares rendered text edges with `Range`:

* every route has one accessible `h1`;
* no `h1` stands inside sticky page chrome;
* working-page identities are not painted;
* settings section headings are accessible but not repeated beside the current
  section control;
* a document title and its first editor line are within 2px;
* all page bodies share one gutter within 2px at phone, compact, Mac and desktop
  widths.

## Consequences

* The top of a working page is content instead of a repeated label.
* Settings start with their controls or facts, not with the selected tab's name
  printed a second time.
* The 86px Mac title reserve disappears from every route.
* A document title aligns with the text it introduces, not with the window's
  chrome.
* The open-document strip no longer changes position based on the current
  document's composition.
* A page that needs a visible title must prove the destination is not already
  named by navigation; a document title is the ordinary exception because it is
  the object being read.

## Alternatives considered

* **Keep the title row and reduce its inset.** Rejected: it preserves duplicate
  chrome and forces every route to reserve space for the largest leading
  affordance.
* **Move the title into the open-document strip.** Rejected: the strip says what
  is open, not where the reader is, and documents other than notes do not have a
  tab.
* **Measure the first text edge and set the title inset at runtime.** Rejected:
  runtime measurement makes one layout depend on another and preserves two
  competing origins.
* **Let every document choose a title offset.** Rejected: title position is not
  a local styling choice; it belongs to the document surface's shared local
  gutter.

## Compliance

* `PageFrame.tsx` provides `PageIdentity` and reserves no global title rail.
* `DocumentSurface.tsx` renders the document title in content. `ADR-0300`
  removes the local title offset so the title also begins on the page rail.
* `DocumentTabs.tsx` has no title measurement or inline inset.
* `editor-extensions.ts` lets the fold gutter occupy its local width without
  compensating against a page-level title rail.
* `scripts/page-alignment-probe.mjs` asserts the structural and visual rules at
  390, 1024, 1180 and 1440px.
* `docs/design-system.md` describes hidden destination identity, content-owned
  document titles and local affordance widths.
