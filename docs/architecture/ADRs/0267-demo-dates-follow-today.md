# ADR-0267: Demo Dates Follow Today, and the Dataset Reports from the Rail

* **Status**: Accepted
* **Date**: 2026-10-28
* **Deciders**: OrgDown product owner and maintainers (first pass of the Mist
  comparison against the prototype)
* **Revises**: `ADR-0162` (the demo strip used to be ordinary page content)
* **Scope**: `apps/web/src/dev/workspace-seed/`,
  `apps/web/src/app/components/SeedBanner.tsx`,
  `apps/web/src/app/AppRouter.tsx`,
  `apps/web/src/shared/components/layouts/`,
  `apps/web/src/widgets/app-sidebar/`, `packages/orgdown-fixtures/workspaces/demo/`,
  `scripts/layer-probe.mjs`, `docs/guides/dev-datasets.md`,
  `docs/guides/ui-probes.md`, `docs/design-system.md` §5

## Context

The Mist prototype shows a working day: nine records, a week card with a count
and seven bars, a review that has something to read. The real application,
opened against the demo dataset, showed **今天 · 0 条**, a week card at **0**, and
a stream whose newest entry was weeks old. The design language matched the
prototype token for token, yet the first screen read as an empty shell.

Two separate causes:

1. **The demo's dates were fixed in the fixture files.** The newest journal day
   was `2026-09-14`; every day after it was empty by construction. A demo is
   meant to show a week somebody actually had (`docs/guides/dev-datasets.md`);
   a week that ended weeks ago is not that.
2. **The dataset's own strip sat at the head of the page**, above the toolbar
   (`ADR-0162`). It is a fact about the session, but it occupied the first
   screen of every page, pushed the stream down 36px, and made the demo read as
   a debug build next to the prototype.

## Decision

### 1. The demo's dates are moved when it is seeded

`relativizeDemoDates(dataset, today)` (`apps/web/src/dev/workspace-seed/relative-dates.ts`)
finds the newest journal day in the dataset and moves every structural date by
the whole-day offset to today:

* the day in a journal path, including its year folder;
* `#+TITLE:` when it is a date;
* a day headline, and the weekday it spells;
* `:CREATED:` and `:UPDATED:`, keeping their clock;
* every Org stamp (`<…>`, `[…]`), including planning lines, with its weekday.

It does **not** move `:ID:`, links, prose or code. An identifier is not a date,
and rewriting one would break the references that point at the entry.

The shift is applied by `datasetFor()` at seed time, not to the files on disk:
the same folder is opened by hand and by the VS Code extension, and those
readers should see what the repository contains. Resetting re-anchors the copy
to the day the reset happened. The corpus dataset is left alone — it is a
parser's casebook, not a week somebody had.

The demo's own day was also brought up to the density the prototype shows: the
newest journal file now carries seven entries across the day rather than two.

### 2. The dataset line lives in the rail's foot

`SeedBanner` draws a 28px status row beside 设置, above the rail's bottom edge:
a flask, `演示 · <name>`, and a reset glyph. The full sentence — which dataset,
and that changes only touch this copy — is the row's accessible name and title.
The reset command stays in the palette.

On a phone the rail is a drawer, so the row is closed with it; the reset is
still reachable by name from the command palette. The content column no longer
pays for the demonstration at all.

## Consequences

* A demo or probe run always opens on a day with records. The week card, the
  review panels and the "今天 · N 条随记" marker have something to report on any
  date the repository is checked out.
* The seeded copy's dates are not the fixture files' dates. That is the point,
  and it is why the transformation is named and tested rather than done with a
  find-and-replace at authoring time.
* `layer-probe` now checks the new rule: the dataset row is outside `main`, in
  the rail, and the task panel's close button is what the pointer reaches. The
  old "the strip scrolled away" assertion is gone with the strip.
* The demo remains ordinary Org on disk. Opening
  `packages/orgdown-fixtures/workspaces/demo/` in Emacs still shows September;
  the running demo shows today, and both are the same workspace.

## Alternatives considered

* **Re-date the fixtures by hand every so often.** It goes stale again, and it
  breaks the shared fixture's claim to be a workspace somebody wrote on a
  particular day.
* **Tell the application that "today" is 2026-09-14 in demo mode.** It would
  move the clock, the agenda, the week card and every relative label; a demo
  that disagrees with the host's calendar is worse than one that looks quiet.
* **Keep the strip and make it smaller.** Any strip in the content column still
  costs the first screen and still competes with the page's own header. The rail
  already holds the session's identity, its clock and its settings.

## Compliance

* `apps/web/src/dev/workspace-seed/relative-dates.test.ts` — path, title,
  headline, instant, stamp, identifier and link behaviour.
* `apps/web/src/app/App.seed.test.tsx` — the seeded application opens the demo's
  words, the status row names the dataset, and reset puts the copy back.
* `node scripts/ui-probe.mjs scripts/layer-probe.mjs --seed demo`
* `docs/guides/dev-datasets.md` and `docs/design-system.md` §5 describe the
  current placement.
