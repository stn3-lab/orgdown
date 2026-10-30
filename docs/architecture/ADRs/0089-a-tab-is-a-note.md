# ADR-0089: A Tab Is a Note

* **Status**: Accepted, amended by
  [ADR-0292](0292-a-tab-is-a-document-history-is-the-windows.md) (the marked tab
  follows the address, so no tab is marked away from a note; the window owns
  back and forward)
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/open-documents/**`, `app/{App,AppRouter}.tsx`,
  `shared/components/layouts/Layout.tsx`, `pages/NotePage.tsx`,
  `shared/lib/settings/workspace-settings.ts`); `F-OE-005` US-OE-005.1, `F-OE-005.6`;
  `ADR-0026` (where the chat lives — the start address), `ADR-0049` (a document's path is
  where its file is), `ADR-0083` (a note is reached by its name — the switcher), `ADR-0088`
  (`F-OE-006` — a paper read where it is quoted); AC-OE-005.4 (a session comes back)

## Context

An application that holds a second brain has always had one document on screen at a time:
opening a note replaced the note before it. Every other editor the reader uses keeps several
open, and the PRD asks for it in US-OE-005.1 — a tab per document, at least twenty, switched,
closed, restored next time.

Two questions had to be settled before a strip could be drawn.

**What is a tab?** The window already has two kinds of thing in it: **places** — the timeline,
the tasks, the calendar, the statistics, the review — which the rail lists, and **documents**,
which are files. A tab strip that held both would be a second navigation rail with a different
ordering rule, which is the shape `docs/design-system.md` §2 already rejects for the task lists
("two rails read as two applications").

**Which chord switches tabs?** Every desktop editor uses `Ctrl+Tab`, and **a browser keeps that
key for itself**: a page never receives it. OrgDown is both a web application and a desktop one,
and a feature that only works in one of its shapes is a feature that works in neither.

## Decision

### 1. A tab is a note, and the strip is the window's

`features/open-documents` knows slugs and nothing else: the model is arithmetic over a list of
names, and the strip renders one link per name.

It stands at the top of the window's content (`Layout`), above whatever page is showing, and
draws **nothing while nothing is open** — an empty strip is chrome that exists only to be
ignored. The rail keeps saying where a reader can go; the strip says what they have open.

### 2. Arriving at a note opens it

The note page is the one place every arrival passes through — a tab, a link in another note, the
quick switcher, an address typed by hand — so it is the one place that says "this note is open".
Opening a note that is already open **activates** it rather than adding a second tab: two tabs
onto one file would be two places to write in it.

A full strip (twenty tabs) drops the oldest rather than refusing the new one: the document just
opened is the one being worked on.

### 3. Closing hands the reader to the neighbour

Closing a tab brings the one to its right forward, and the last tab when the closed one was at
the end — what every tabbed editor does, and it keeps the reader where they were looking.
Closing the tab behind the reader moves nothing.

Closing the **last** tab leaves the strip empty, and an empty strip means the notes list: a
window with no document open should be showing the documents (AC-OE-005.1's "welcome page").

### 4. The chord is `Mod+Alt+←/→`

Next and previous, the two directions in both shapes of OrgDown. `Ctrl+Tab` is what a desktop
application would use and what a browser keeps for itself; a chord that is swallowed in the web
build is worse than a chord that is unfamiliar in both. The commands are `inEditor`
(`ADR-0081`), because stepping from the paper being quoted to the note quoting it is something a
writer does *while writing*, and they walk the strip as a ring.

### 5. What is open is the workspace's

`openTabs` and `activeTab` are settings, written as the strip changes. That is what makes
AC-OE-005.4 true: closing the laptop and opening the folder hands back the note that was in
front. It is the same argument the layouts make (`notesLayout`, `tasksLayout`) — a session is a
way of working, and it travels with the notes rather than with the machine.

The resume happens **only when the address is the application's own start** (`/`). Clicking
时间线 in the rail means the timeline; a workspace that has never opened a note still starts
where it always has (`ADR-0026`).

### 6. A tab whose note is gone closes when the reader gets there

A restored tab can name a note that was deleted here or in another program, or renamed while the
application was closed. The obvious repair — check every restored tab at startup — costs a read
per tab on every launch, for a case that is rare. So the check happens where the answer matters:
the note page finds no file, closes the tab, and says the note is not there.

## Consequences

* `F-OE-005` US-OE-005.1's core is met: several documents open at once, a strip that says which
  is in front, closing (with the neighbour coming forward), keyboard switching, and the session
  restored on the next launch.
* **Not done, and named**: splitting the window (`US-OE-005.2`), dragging a tab to reorder,
  pinning a document (`US-OE-005.8`), more than one workspace (`US-OE-005.3`), and the quick
  switcher's "recently closed" bullet (`ADR-0083`).
* The strip and the switcher now answer two halves of one question: the switcher is how a note is
  *found*, the strip is what is *open*.
* The address keeps meaning what it meant: a tab is a link, so a note's URL can be copied,
  bookmarked and opened in a second window — where it becomes that window's first tab, because
  what is open is written per workspace and the last write wins.

## Alternatives considered

* **Tabs for pages as well as notes.** The rail already lists the places, and a strip of them
  would be a second rail with a different order (`ADR-0025`, `ADR-0026`).
* **`Ctrl+Tab` / `Ctrl+Shift+Tab`.** What the PRD's example suggests, and what a browser does not
  hand to the page: the chord would work in the desktop shell and silently do the browser's own
  thing on the web.
* **Session-only state.** Simpler, and then closing the laptop loses the session — the one thing
  AC-OE-005.4 asks for.
* **A second rail for open documents.** Same objection as the first alternative, from the other
  side: the interface has one rail, and it says where to go.
* **An "X" that closes the window's last tab and shows nothing.** A window with no document is
  not broken; it is at the documents.
* **Reconciling every restored tab at startup.** A read per tab on every launch, to catch a case
  the reader will discover anyway.
* **Keeping the closed note in the strip as a "recently closed" row.** That is a list of
  *places* again, and the switcher is where finding a note belongs.

## Compliance

* `apps/web/src/features/open-documents/model/open-documents.test.ts` — opening adds a tab in
  front; opening an open note activates it; a blank name is ignored; a full strip drops the
  oldest; closing brings the neighbour forward, falls back to the last tab, leaves the front
  alone when another tab closes, ends with nothing open, and ignores a note that is not open;
  stepping wraps both ways; the resume rule fires only at the application's start.
* `apps/web/src/features/open-documents/components/DocumentTabs.test.tsx` — a tab per note with
  the front one marked, tabs as links to the note's address, nothing drawn when nothing is open,
  and closing reporting which tab it was and what came forward.
* `apps/web/src/shared/lib/settings/workspace-settings.test.ts` — the tabs are read in order with
  blanks and repeats dropped, a front tab that is not open reads as nothing, a non-array is no
  tabs, and the round trip through the carrier carries both fields.
* `apps/web/src/app/App.seed.test.tsx` — with the demo workspace: two notes opened by name make
  two tabs with the second in front, and closing the front one leaves the reader in the other,
  marked as the page they are on.
* Measured in the running application with a probe (`docs/guides/ui-probes.md`, the `demo`
  dataset): the strip shows `周回顾` and `间隔重复` with the second marked `aria-current="page"`;
  closing it lands on `/notes/周回顾` with one tab left; and a **reload** comes back to
  `/notes/周回顾` with the strip intact, which is AC-OE-005.4 in the running app rather than in a
  test double.
* `pnpm verify` — the whole gate.
