# ADR-0314: Workspace Tabs Name Destinations and Hold Open Notes

* **Status**: Superseded by `ADR-0319`
* **Date**: 2026-11-02
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0270`, `ADR-0299`, `ADR-0310`, `ADR-0313`
* **Scope**: `apps/web/src/features/open-documents/components/DocumentTabs.tsx`,
  `apps/web/src/shared/components/layouts/Layout.tsx`,
  `scripts/document-tabs-probe.mjs`, `docs/design-system.md`,
  `docs/research/craft-ui-study.md`

> **Superseded**: `ADR-0319` keeps this record's open-document behaviour but
> removes the permanent workspace tabs and the separate 40px strip. Destinations
> now belong only to the rail; the open-document tabs share the 46px window
> chrome and the work card begins directly below it.

## Context

The open-document strip had two incompatible jobs. It was conditional when only
one note was open, yet working pages still needed a visible place to stand. On a
note, the paper could therefore show two names for the same destination, while
the workspace's three primary functions had no visible tab at all.

Craft's model separates the place strip from the paper: the functions and open
items share one row, and the paper below is only the current work. OrgDown wants
that information model but not Craft's material or window geometry.

## Decision

### 1. The strip is permanent

`DocumentTabs` always draws three non-closable workspace tabs, in this order:

1. 随记;
2. 文稿;
3. 待办.

Open notes follow them after one quiet divider. Opening the first note therefore
adds a tab; it does not bring the strip into existence.

### 2. The strip stands above the paper

The strip lives in `[data-work-area]`, before `main`. It is outside the work
card, outside `[data-main-scroll]`, and outside the window chrome. The paper
therefore starts below the tabs, and the tabs do not move when the document
scrolls.

### 3. One row grammar names every place

Workspace tabs and note tabs share one 32px raised-pill grammar. The active
workspace tab is current only on its own route; settings and insight remain
places reached from the rail or commands rather than additional permanent tabs.
The active note tab is current only while its document address is shown.

### 4. Note behaviour survives the move

Open notes keep their pin, close, drag, reorder and drop behaviour. Pinned notes
remain first among the note tabs. Closing a note lands on the note that came
forward; closing the last note leaves the workspace tabs in place.

### 5. The strip scrolls inside itself

At narrow widths the row scrolls horizontally and brings the current note into
view. It must not create a horizontal scrollbar for the window and must not
cause the work card to overflow.

## Consequences

* A visible destination exists on every page, including the first launch.
* A single open note no longer loses its only tab.
* The strip now states both where the application can go and what it holds.
* The paper does not repeat a working page's destination through a tab-shaped
  title row.
* `ADR-0299`'s conditional strip no longer applies.

## Alternatives considered

* **Keep the note-only conditional strip.** Rejected: a workspace with one note
  has no visible strip, and a working page has no visible destination in the
  same row.
* **Put the three functions back in the page content.** Rejected: that repeats
  navigation inside every paper and makes each page invent its own title row.
* **Use icon-only tabs to save space.** Rejected: the product's existing row
  grammar is icon plus word, and the words are the destinations.
* **Keep the tabs on the card's top edge.** Rejected: it makes the tabs look like
  part of the document and leaves the functions without a stable place above
  the paper.

## Compliance

* `DocumentTabs.tsx` always renders 随记 / 文稿 / 待办 before optional note tabs.
* `Layout.tsx` places `DocumentTabs` inside `[data-work-area]` and outside
  `main`.
* `DocumentTabs.test.tsx` covers the permanent tabs, note ordering, current
  state, pinning, closing and a narrow scrolling row.
* `App.test.tsx` and `App.seed.test.tsx` assert that the strip remains after
  closing down to one note.
* `scripts/document-tabs-probe.mjs` measures the row in the work area, outside
  the card and scrollport, in desktop and phone widths.
