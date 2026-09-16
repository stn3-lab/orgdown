# ADR-0172: The Second Column Lives in the Address

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `B8`; `F-OE-005` US2)
* **Scope**: `apps/web` (`pages/NotePage.tsx`); `F-OE-005` US2; `ADR-0104` (the
  pane is a reading surface, and why it is not a second editor), `ADR-0089` (the
  address carries the request — `?q=`, `?review=`, `?section=`)

## Context

`ADR-0104` gave the note page a **second column**: another note opened beside the
one being written, read-only on purpose. Opening it went through the command
palette (`在右栏打开别的笔记…`), and **which note it was lived in component
state**.

Two consequences, and the feature document had already named both:

* **a reload closed it.** The browser is reloaded constantly — a rebuild, a dev
  server, a stray `Cmd+R` — and a column that disappears when the page does is a
  column nobody trusts;
* **it could not be linked to.** Every other "what is on screen" fact in this
  application is in the address (`?q=`, `?review=`, `?section=`, `?entry=`), which
  is what makes a view shareable and what makes the back button mean something.

Measuring the second one turned up a third: the two places that wrote `section`
did `setSearchParams({ section: … })`, which **replaces the whole query string**.
So going to a section would have closed the pane the moment the pane's slug lived
there — a bug that did not exist yet only because the pane's state was hidden
from the address.

## Decision

### 1. `?side=<slug>` is the pane

The pane is drawn when the address names a note, and every writer goes through one
helper that **changes only the parameter it is about**:

```ts
withParams({ side: slug })   // opened from the palette, or closed with null
withParams({ section: anchor })  // a link to a section keeps the pane
```

The column's width, and whether the outline stands in its place, follow the
**address** rather than the lookup: a pane a link asked for claims its column
whether or not the note was found.

### 2. A slug that is not there says so

`?side=没有这一篇` draws the pane with a sentence naming what was asked for and a
way to close it. The alternative — the pane silently failing to appear — would
make a shared link look like it did nothing.

### 3. What this does not do

The pane is **still one note, still read-only**, and still the only second column
(`ADR-0104`: two editable documents on one page would be two autosaves and two
undo histories competing for one keyboard). The rest of `F-OE-005` US2 —
more than two columns, dragging a tab to the side, making the pane editable — is
not decided here; **US3 (multi-workspace)** is a different feature and touches
`ADR-0004` (a folder is the unit of sync).

## Consequences

* **Measured in the running application** (real browser, `demo` workspace):
  `/notes/技术调研?side=间隔重复` opens the two notes side by side; adding
  `&section=结论` keeps the pane **and the address holds both parameters**; a
  **reload** shows the pane exactly as it was; and `?side=没有这一篇` says
  「右栏里打开的是 没有这一篇，工作区里没有这一篇。」
  (`/tmp/side-pane.png`, `/tmp/side-pane-missing.png`).
* **A view is now shareable**: "look at these two together" is a link, which is
  the same promise the search and the review already keep.
* **The parameter writers do not fight**: the section links that used to replace
  the whole query string now preserve it, which is a fix that outlives this
  feature — `?name=` (the "write this note" flow) would have been dropped the same
  way.
* **`B8` is narrowed**: of US2's remaining list (persistence, more columns,
  editable panes) the first is done and the others stay named.

## Alternatives considered

* **Remember the pane in the workspace settings** (like `openTabs`,
  `pinnedNotes`): rejected because it is a *view*, not a fact about the notes —
  `ADR-0089` already decided tabs belong to the window, and a pane is the same
  kind of thing. A workspace setting would also make one window's pane appear in
  another's.
* **Keep the state in memory and restore it on load** (a `sessionStorage`). 
  Rejected: it survives a reload but not a link, and the address is where this
  application already keeps "what is on screen".
* **Make the pane editable while we are here.** Rejected: `ADR-0104` decided
  against two editors on one page, and reopening that is its own record.
* **Hide a pane whose note is missing** (the old behaviour, now visible). 
  Rejected: a link that does nothing is worse than a sentence saying why.

## Compliance

* `apps/web/src/pages/NotePage.test.tsx` — opening the pane from the palette
  writes `side=second` into the address; rendering the page at
  `?side=没有这一篇` draws the pane, says the note is not there and offers the
  close button; and the existing pane test still passes (read-only, closable).
* Measured on the running application: the observations in Consequences, screens
  included.
* `pnpm verify` — the whole gate.
