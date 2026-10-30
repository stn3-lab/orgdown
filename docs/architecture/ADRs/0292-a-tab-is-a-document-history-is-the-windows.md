# ADR-0292: A Tab Is a Document, History Is the Window's

* **Status**: Accepted
* **Date**: 2026-10-31
* **Deciders**: OrgDown product owner and maintainers (raised in use: a tab was
  underlined on pages that were not that document, and going back existed on
  one screen only)
* **Revises**: `ADR-0089` (the marked tab follows the address rather than the
  remembered active document; §2 is narrowed), `ADR-0270` (the chrome's left
  side now carries the window's two history controls)
* **Scope**: `apps/web/src/features/open-documents/components/DocumentTabs.tsx`,
  `apps/web/src/shared/components/layouts/AppChrome.tsx`,
  `apps/web/src/app/AppRouter.tsx`,
  `apps/web/src/features/commands/CommandProvider.tsx`,
  `apps/web/src/pages/JournalPage.tsx`, `apps/web/src/pages/SettingsPage.tsx`,
  `apps/web/src/features/clusters/components/NoteViewSwitch.tsx`,
  `scripts/document-tabs-probe.mjs`, `docs/design-system.md`

## Context

Three questions about "where am I" were being answered by different parts of the
window, and none of them agreed.

**A tab was marked by memory, not by address.** The strip underlined
`documents.active` — the last note that came forward, written to the workspace
so the session could resume. Standing on the timeline, the tasks or the
settings, one tab stayed underlined: the strip said "you are here" about a place
the reader was not. A mark that survives leaving is not a mark, it is a
highlight.

**Going back was a page's own feature.** The journal drew a back/forward pair in
its toolbar. The settings page drew a `完成` button that called `navigate(-1)`.
Every other page drew nothing, so whether the reader could go back was a fact
about which page they happened to be on. Two shapes for one idea, and the next
page would have invented a third.

**Two kinds of navigation shared one history.** Some of what changes the address
is a **place** — the note being read, the reading of it. Some of it is a
**setting** — the section of this page, the scale of the calendar, the filter of
the task list. Pushed alike, the settings page filled the back stack with
sections nobody meant to return to, so "back" stopped meaning "the place I came
from".

The chords had one more constraint. `Mod+[` is the familiar "back" and it is
CodeMirror's `indentLess` while a document is open; a chord cannot mean two
things.

## Decision

### 1. Only the address marks a tab

A tab is current when the path is its note — `/notes/<slug>`, whatever the
query. `?view=canvas` is the same document read as a board, so the tab is
current there too: the query says *how*, the path says *where*.

Every other page marks no tab. The strip says what is open; the rail and the
page's own head say where the reader is. `activeTab` stays what it always was —
the note the strip restores and brings into view — but it is remembered, not
shown.

### 2. The history controls belong to the window

Back and forward stand at the start of the window chrome, on every screen. The
journal's pair and the settings' `完成` are gone: a page does not draw the
window's history, and a page that does it differently is a page that will do it
wrong.

The chrome's left side was the drag handle (`ADR-0270`). It still is — the two
controls are 28px targets and the rest of the row drags the window.

### 3. The chords are `Alt+←/→`, and a handled chord is not run twice

The commands are `app.back` and `app.forward`. `Alt+←/→` is what a browser gives
a page; `Mod+[`/`Mod+]` is the other familiar pair and belongs to the editor's
indent commands.

`CommandProvider` now ignores a key event whose default was already prevented.
CodeMirror binds `Alt+←/→` to movement by syntax, so inside a document those
chords move the caret and the window's history stays put — the buttons remain,
and the chord works from every other page and between documents.

### 4. Places push, settings replace

| Change | History |
| :--- | :--- |
| Opening or switching a document | push |
| The two readings of a note (`?view=`) | push |
| The section of the settings page | replace |
| The scale and anchor of the calendar | replace |
| The filter of the task list | replace |
| Opening a record in the journal's context rail (`?entry=`) | push |

The rule is the sentence itself: if walking back should return the reader there,
it is a place; if it is a way of looking at the place they are already in, it is
a setting. `NoteViewSwitch` is a pair of links, so a reading is a step; the
settings margin calls `setSearchParams(..., { replace: true })`, so back leaves
the settings rather than touring its sections.

## Consequences

* No tab is underlined on a page that is not a note. The reader's "where am I"
  is answered once, by the rail and the page head, and the strip stops
  competing.
* Going back is one affordance in one place, and it exists on every screen —
  including the ones added later, because it is not a page's feature.
* `Alt+←/→` does two things depending on where the caret is: moves by syntax in
  a document, walks history elsewhere. That is the price of not taking `Mod+[`
  from the editor; the two window buttons mean the same thing everywhere.
* Chords an editor has claimed no longer run the application's command for the
  same press. A future command bound to a chord CodeMirror also binds will be
  unreachable from inside a document, which is the right answer but worth
  knowing.
* `activeTab` still exists and still restores the session. It is no longer a
  visual state, so a page that wanted to mark "the last document" would have to
  ask the address instead.
* The settings page has no `完成`. Leaving it is the back control, the rail, or
  any of the place chords — the same exits every page has.

## Alternatives considered

* **Mark the remembered document more quietly while away.** A dimmed underline
  is still an underline: it says the reader is somewhere they are not, and the
  two states would have to be learned rather than read.
* **Keep the journal's arrows and add a pair to each page.** Every page would
  draw it a little differently, and a page that forgot would be a page with no
  way back. The window owns the address, so the window owns its history.
* **`Mod+[` / `Mod+]`.** The pair a Mac editor uses, and CodeMirror's indent
  commands. The editor wins while the caret is in a document, which would leave
  the window chord dead exactly where a writer spends their day.
* **Push every address change.** Then back from the settings walks its sections
  before leaving the page, and back from a week of the journal walks every week
  that was looked at. A history is a list of places.
* **Replace every address change.** Then back skips the documents just read and
  jumps to wherever the reader was before all of them.
* **Run the command first and let the editor react.** The window's listener
  would have to know which chords CodeMirror binds, and keep knowing as the
  editor changes. Reading `defaultPrevented` asks the editor instead of
  predicting it.

## Compliance

* `DocumentTabs.test.tsx` — a tab per note with the shown one marked, no tab
  marked on `/timeline`, the board reading counted as the same document, tabs as
  links to the note's address, nothing drawn when nothing is open.
* `AppChrome.test.tsx` — the two history controls walk the router's history from
  any screen.
* `CommandProvider.test.tsx` — a chord whose default was already prevented does
  not run its command.
* `NoteViewSwitch.test.tsx` — switching to the board is a push.
* `SettingsPage.test.tsx` — choosing a section replaces the address.
* `document-tabs-probe.mjs` — the strip on the card, 32px rows and the 2px rule,
  and no tab marked once the window is showing the timeline.
