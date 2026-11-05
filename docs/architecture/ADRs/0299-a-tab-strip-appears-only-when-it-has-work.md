# ADR-0299: A Tab Strip Appears Only When It Has Work to Do

* **Status**: Superseded by ADR-0314
* **Date**: 2026-11-01
* **Deciders**: OrgDown product owner and maintainers
* **Amends**: [ADR-0270](0270-the-window-strip-holds-the-open-documents.md)
* **Scope**: `apps/web/src/features/open-documents/components/DocumentTabs.tsx`,
  `apps/web/src/pages/SettingsPage.tsx`,
  `scripts/document-tabs-probe.mjs`, `docs/design-system.md`

## Context

The open-document strip was drawn whenever at least one document was open. On a
note that meant two visible copies of the same name: the tab above the content
and the document title inside it. On the timeline, tasks and settings it meant a
row of unmarked document names that took height from the page but did not say
where the reader was.

The problem was not the strip's left inset. Moving the strip closer to or
further from the document title would only make redundant chrome line up more
carefully. The row itself had no job in those states.

## Decision

### 1. The strip is conditional

`DocumentTabs` renders only when both facts are true:

* the address is a note route (`/notes/:slug`, including its canvas reading);
* at least two documents are open.

It draws nothing for no open documents, one open document, or any working page
such as the timeline, tasks, insight, notes list or settings.

### 2. One document needs a title, not a tab

A note's title is already visible content and is the document's identity. With
one open note the browser history, the note list and the command palette still
provide away out; a tab labelled with the same name as the title provides none.

When a second note is opened, the strip appears and becomes a real choice.
Closing down to one note removes it again.

### 3. Open documents remain window state

Hiding the strip does not close or forget documents. `OpenDocumentsProvider`
continues to own the open list, pins, recently closed documents, commands and
restoration. Only the visual row is conditional.

### 4. Working pages start with their work

A page that is not a document does not inherit document chrome. Its first row is
its own toolbar, live state or content. There is no empty toolbar and no tab
row whose only message is "somewhere else is open".

## Consequences

* A single note loses 40px of redundant chrome on phone and Mac.
* The document title is the only visible repetition of its name.
* Switching between two or more notes remains available in the document context.
* A reader who leaves the document context loses the quick visual switcher, but
  the open list and its commands remain intact; the notes list and quick
  switcher are the routes back.
* The close control for the last remaining tab is no longer drawn. Removing the
  document itself remains the destructive action; "closed" is merely session
  state and must not be confused with deletion.
* Alignment probes must allow the strip to be absent. They should assert its
  gutter when it is present, not require it on every route.

## Alternatives considered

* **Keep one tab and align it with the content title.** Rejected: alignment
  does not give a one-item tab a job.
* **Keep the strip on working pages but stop marking a tab.** Rejected: an
  unmarked row still takes space without saying where the reader is.
* **Always hide the strip and rely only on the quick switcher.** Rejected: with
  several notes open, seeing the alternatives is the useful part of tabs.
* **Move the document title into the strip.** Rejected: the title belongs to
  the document and should scroll with its writing (`ADR-0298`).

## Compliance

* `DocumentTabs.tsx` returns nothing unless the current route is a note and at
  least two documents are open.
* `DocumentTabs.test.tsx` covers zero, one, several and non-document states.
* `App.test.tsx` and `App.seed.test.tsx` assert that one remaining note has no
  strip and that a second note brings it back.
* `scripts/document-tabs-probe.mjs` measures the strip only in the multi-note
  document state and asserts its absence elsewhere.
* `docs/design-system.md` describes the open-document strip as conditional
  document chrome.
