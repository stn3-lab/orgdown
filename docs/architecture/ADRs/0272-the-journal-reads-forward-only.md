# ADR-0272: The Journal Reads Forward Only

* **Status**: Accepted
* **Date**: 2026-10-28
* **Deciders**: OrgDown product owner and maintainers (third pass of the Mist
  comparison against the prototype)
* **Revises**: `ADR-0269` (the journal could be read from either end, and the
  choice was a workspace setting with a matching toolbar toggle)
* **Scope**: `apps/web/src/pages/JournalPage.tsx`,
  `apps/web/src/shared/lib/settings/workspace-settings.ts`,
  `apps/web/src/features/journal-settings/SettingsSurface.tsx`,
  `scripts/*-probe.mjs`, `docs/design-system.md`

## Context

`ADR-0269` let a reader choose which end of the journal is the live end: **最新在下**
(the diary's own direction) or **最新在上** (a feed). The choice lived in the
workspace settings and had a toggle in the journal's toolbar, and the page
carried the consequences: two orders for the stream, a `order`-based composer
and sentinel, a flipped direction for moving a record, and a placement effect
that had to know which end it had already arranged.

Read on the real page, the second reading had no readers. A journal is written
forward: the newest line is the last line, and the thing a person wants at the
bottom of the page is where they write. The feed-shaped reading also made the
page carry two answers to every question it asked about itself — where the live
end is, where the older end is, which way "up" moves a record — and each answer
had to be kept in step with a setting.

The product owner asked for it to go.

## Decision

### 1. The journal reads forward, and the setting is removed

`WorkspaceSettings.journalDirection` and the `JournalDirection` type are gone.
The parser drops the key from a file written by an older version and keeps
everything else; nothing fails to parse, and nothing migrates.

The settings page loses the 随记方向 row, and the journal toolbar loses the
direction toggle. What is left in the toolbar is what a person opens a journal
to do: write, search, export.

### 2. The page keeps one order

* The repository's newest-first entries are reversed once, for the stream.
* The composer is the last row, sticky to the bottom of the column, and detaches
  into its panel once the reader is more than 120px from the live end.
* The “更早的记录” control stands above the first record, which is the older end.
* `up` on screen is still earlier in the file's text, which the file stores
  downward — so a move still flips the requested direction before it reaches the
  repository (`ADR-0269` §4 is unchanged in substance).
* A search is a ranked answer and keeps its own order, as before.

The placement effect no longer needs to know *which* end it arranged, only that
it has arranged one; the key it compares against is a constant.

## Consequences

* An older workspace file that chose **最新在上** now reads forward. The choice
  is dropped silently, which is the honest outcome: there is no longer anything
  to choose.
* `journal-direction-probe` keeps its name — the journal's reading is still what
  it measures — but it now asserts that no control offers the second direction
  instead of switching to it.
* `JournalPage` is smaller: one order, one live end, one placement rule. The
  tests that drove the toggle now assert its absence.
* The page still places the reader at the live end on open, and still follows a
  capture only when the reader was already there.
