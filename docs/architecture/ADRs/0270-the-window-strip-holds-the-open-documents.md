# ADR-0270: The Window's Strip Holds the Open Documents

* **Status**: Accepted, amended by
  [ADR-0292](0292-a-tab-is-a-document-history-is-the-windows.md) (the chrome's
  left side carries the window's back and forward controls, and the marked tab
  is the document the address is showing)
* **Date**: 2026-10-28
* **Deciders**: OrgDown product owner and maintainers (third pass of the Mist
  comparison against the prototype)
* **Revises**: `ADR-0089` (the strip stood at the top of the window's content,
  inside the scrolling column), `ADR-0268` (the rail kept the brand; the
  chrome's left side was an empty drag handle)
* **Scope**: `apps/web/src/shared/components/layouts/Layout.tsx`,
  `apps/web/src/shared/components/layouts/AppChrome.tsx`,
  `apps/web/src/features/open-documents/components/DocumentTabs.tsx`,
  `apps/web/src/widgets/app-sidebar/AppSidebar.tsx`,
  `apps/web/src/app/styles/index.css`, `scripts/*-probe.mjs`,
  `docs/design-system.md`

## Context

`ADR-0089` put the open documents at the top of the window's content, above
whatever page was showing. That was the right *owner* — a document belongs to the
window, not to a page — but the wrong *place*. The strip stood at the top of
`[data-main-scroll]`, so it:

* scrolled away with the page, which is the one thing a tab must never do;
* changed width and inset with whatever the page happened to draw — the card's
  measure, a page toolbar, a narrow screen's compact bar;
* competed with the page's own head for the same row of the same surface.

Moving it into the window's 46px chrome fixed the first two and broke a third
thing that only became visible on screen: a tab is not a window action. Drawn on
the plane, beside 命令面板 and 外观, the strip read as a second toolbar rather
than as the top of the document, and the page below it began as a separate
object. The reader asked for the two to be one surface.

## Decision

### 1. The strip stands on the work card's own top edge

`Layout` draws `DocumentTabs` as the first child of `main`, above
`ContentCardViewport`. It is inside the card and outside the scrollport:

* outside the scrollport, so it never moves with the content and never changes
  shape with the page (`ADR-0089`'s ownership rule, kept);
* inside the card, so it is painted on the same paper as the page it opens.

`AppChrome` goes back to holding only window actions, and its left side is the
window's drag handle again — with the two history controls at its start since
[ADR-0292](0292-a-tab-is-a-document-history-is-the-windows.md). The strip draws
**nothing while nothing is open**,
exactly as `ADR-0089` requires; a window with no documents has no strip, and the
card begins with its page.

The address is still the source of truth: `NotePage` remembers the slug it is
showing, so a note opened from a link, a search result or another program arrives
as a tab the same way a note opened from the switcher does.

### 2. One sheet: the open tab covers the hairline

The strip is 40px tall and ends in a hairline that spans the card. The open tab
is painted in the card's own colour (`bg-bg-content`) and carries a 2px
`brand-primary` rule along its bottom edge, so it covers the hairline beneath it
and the paper continues upward into the tab. Every other tab is transparent: the
line runs under it, and only its name changes ink.

| Property | Value |
| :--- | :--- |
| strip | 40px, hairline below, the card's surface, no scrollbar |
| row height | 32px, bottom-aligned to the hairline |
| name | `text-caption` (12px), truncated at 10rem / 12rem from `sm` |
| open document | `font-medium`, `text-text-primary`, `bg-bg-content`, a 2px `brand-primary` rule |
| other documents | `text-text-secondary`, no rule; hover raises the ink only |
| pin / close | 24px targets, 12px icons; shown on the open tab, on hover or focus otherwise |
| drag feedback | the existing 2px drop line, drawn in `brand-primary` |

The hairline is a sibling of the scrolling nav, not a child: an absolutely
positioned child of a scroll container travels with the tabs when the strip
scrolls sideways.

### 3. The strip scrolls inside itself, and brings the open document into view

A narrow window has less room than a wide one, and the strip is `flex-1` with
`overflow-x: auto`. Its scrollbar is hidden (a scrollbar inside a 40px strip that
already ends in a hairline is a second, competing line), and an effect scrolls
the open tab to `inline: 'nearest'` whenever the open document **or the set of
tabs** changes — a restored workspace draws its first tab before the rest arrive,
and the strip is still narrow enough at that moment to hold it. The window itself
never gains a horizontal scrollbar.

### 4. The rail loses its brand block

`AppSidebar` no longer draws the logo, the name or the line under it. The rail
opens with the three destinations. The mark stays where a mark belongs: the
favicon, the dock icon and the packaged application. In the window, the title bar
already says what the window is, and the rail's job is to say where the reader can
go.

## Consequences

* A tab no longer moves when the page scrolls or when the page changes shape, and
  it is no longer drawn on the plane. A probe that asserted the strip in the
  chrome must assert it inside `main` and outside `[data-main-scroll]` instead.
* The chrome is a pure window row again: it drags, it holds four actions, and it
  holds nothing that belongs to a document. No control in it needs
  `data-no-window-drag`, so that rule and the attribute are gone.
* The strip occupies the first 40px of every page that has a document open,
  including pages that are not notes. That is the cost of a window-level strip
  drawn on the page's own paper, and it is the same 40px the old card-top strip
  took.
* The rail's first row is a destination rather than a logo. `AppSidebar.test.tsx`
  and `theme-toggle-probe` both had to stop looking for the brand.
* The brand block was the only consumer of `text-h1-d` (26/30), so that step left
  the type scale with it. The scale's rule is that every declared pair has a
  consumer, and `type-scale-probe` is what enforces it.
* `DocumentTabs` still knows slugs and nothing else. Moving the strip did not move
  any state: the same provider, the same landing rule after a close, the same
  reorder.
