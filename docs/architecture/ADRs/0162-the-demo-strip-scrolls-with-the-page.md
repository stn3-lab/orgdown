# ADR-0162: The Demo Strip Scrolls With the Page

* **Status**: Accepted; the placement is revised by `ADR-0267`
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `G2`)
* **Scope**: `apps/web` (`app/components/SeedBanner.tsx`), `docs/design-system.md`
  §5, `scripts/layer-probe.mjs`, `docs/guides/ui-probes.md`;
  `ADR-0123` (the shell has two shapes), `ADR-0124` (a task opens the panel beside
  its list), `ADR-0145` (a refused file says so out loud)

## Context

The demo strip (`SeedBanner`) says which dataset is loaded, and its reset button
is the way back to the starting point. It was `sticky top-0 z-40` — a lid on the
content column.

The shell's top rows, though, already belong to things that stick: a page's own
header (`z-30`), and the task panel, which is a **sticking column** at desk widths
(`lg:sticky lg:top-0`, `ADR-0124`) rather than a floating card. Two surfaces
claiming the same rows is not a taste question: whichever is painted higher wins,
and the other one's controls become unreachable where they overlap.

Measured in the running application at 1440×900 with the demo dataset: with a task
panel open and the content column scrolled, the strip's **reset button** sat
exactly over the panel's **close button** — the pointer at the close button's
middle reached the strip instead (`scripts/layer-probe.mjs`). At 390px the
sheet-shaped panel happened to win, but only because it came later in the
document; nothing in the code said which one was supposed to be on top.

## Decision

### 1. The strip is ordinary page content

It is `relative z-30` — no `sticky`, no `top-0`. It is the first thing read on
every arrival, and then it goes away with the page it belongs to.

The alternative — giving the strip's rows to the panel instead — was rejected
because the strip would then cover the panel's own header while *it* was on
screen; the two cannot both hold the same rows, and the panel's close button is a
control the user needs while the strip is a notice the user has already read.

`ADR-0267` later moved the strip out of the content column entirely: it is now a
status row in the rail's foot. The overlap argument above still governs anything
placed in the page's own top rows; it no longer has a demo strip to argue about.

### 2. The shell has three layers, written down

`docs/design-system.md` §5 now carries the ladder: **30** a page's own sticky
header, **40** a floating card, a menu,
a panel showing full-screen on a phone, **50** a dialog (the modal, the compact
drawer, the quick-capture lid). Before this the numbers existed only in the
components, so "which of these two wins" could be answered only by rendering both.

### 3. The rule has a guard

`scripts/layer-probe.mjs` opens the task panel (desk-column shape and phone-sheet
shape), scrolls the content column, and asks the browser two questions: did the
strip go with the page, and is the panel's close button still what the pointer
reaches? It failed on the old class (2 failures) and passes on the new one.

Since `ADR-0267`, the same probe asks the current question instead: is the
dataset row outside `main` and in the rail, and does the pointer still reach the
panel's close button.

## Consequences

* **The overlap is gone, measured**: after scrolling, the strip's box is off the
  viewport and the close button is hit at its own centre — at 1440×900 and at
  390×844.
* **A page's sticky header is no longer covered either**, and this one was
  measured too: with the old class, after scrolling 300px the strip occupied rows
  0–37 while a page header occupied 0–100, and a point 10px inside that header
  reached the strip (`span` inside it), not the header. With the strip in the flow
  it is off the viewport (`-300…-263`) and the header owns its own rows.
* **The demo fact is read on arrival, not forever.** The strip leaves once the
  reader scrolls, which is the trade this record accepts: a notice that fights
  every sticky surface in the application is not worth a permanent row.
* **`G2` is narrowed, not closed.** Its two product questions remain: whether the
  panel may edit a task's own line, and which face a board card opens.
* **Named, not hidden**: the strip is still one row tall at every width and its
  wording does not change; nothing about the datasets themselves moved.

## Alternatives considered

* **Put the panel above the strip (`lg:z-50`).** Rejected: the panel would also
  cover the corner notices, and a refused file saying so out loud is a promise
  (`ADR-0145`) that should not depend on which surface happens to be open.
* **Offset the panel's sticky top by the strip's height.** Rejected: it needs the
  strip's live height in CSS state — machinery for a banner that only exists in a
  development dataset — and every sticking surface would have to repeat it.
* **Keep the strip sticky but below the page headers.** Rejected: the strip would
  then slide *under* the headers it is meant to be read above, which is the
  opposite of why it is there.
* **Remove the strip and say it in the page title instead.** Rejected: the one
  fact that must not be missable (`docs/guides/dev-datasets.md`) is that this is
  not the user's workspace, and a title can neither say it nor offer the way back.

## Compliance

* `scripts/layer-probe.mjs` — two shapes of the surface that sticks beside content;
  measured on the running application, screenshotted (`/tmp/layer-*.png`), and
  falsified against the old class (2 failures).
* `docs/design-system.md` §5 — the ladder, and the reason the strip is not a lid.
* `pnpm verify` — the whole gate.
