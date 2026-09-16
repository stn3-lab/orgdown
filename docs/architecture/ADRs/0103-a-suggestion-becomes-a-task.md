# ADR-0103: A Suggestion Becomes a Task

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/insights/components/RevisitSection.tsx`, `pages/InsightsPage.tsx`);
  `F-IA-005` AC31; `ADR-0074` (a suggestion the user acted on is already in their files),
  `ADR-0002` (the files are the truth), `ADR-0007` (a capture is an entry in today's bucket)

## Context

`F-IA-005` AC31 asks for two actions on a card that suggests going back to something: **标记已阅**
and **加进待办**. Neither existed, and they are not the same kind of thing:

* the revisit section's own rule says *"Nothing here writes. A card opens a document; there is no
  'mark as read', because what was read is not something the files can say (`ADR-0002`)"*;
* but `ADR-0074` says the opposite about acting: *"a suggestion the user acted on is already
  written into their own files. The positive verdict **is** the file."*

A list that can only be opened is a list that comes back tomorrow with the same three documents.
One of AC31's two actions belongs in that gap; the other one does not.

## Decision

### 1. 「加进待办」 writes a task into today's entry, with the reference in it

One press captures `- [ ] 重看 [[orgdown://note/<slug>][标题]]` through the same repository call the
capture box uses (`ADR-0007`), so it lands in today's bucket as an ordinary entry: undoable, visible
in the timeline, readable in Emacs.

The reference is in the line on purpose:

* the file says **what to do and where the thing is** in one place — the task is useful without this
  application;
* it is what makes the suggestion **stop coming back** naturally: the document now has a backlink
  and a fresh entry pointing at it, which is the same evidence the rules already read. Nothing has
  to be remembered anywhere else.

### 2. There is deliberately still no 「标记已阅」

The reasoning in the section's own comment stands, and this ADR is where it becomes a decision
rather than an omission: a glance is not something the files can say. A "seen at" timestamp would
be the first piece of state in this application that the notes do not explain — and unlike a
rejection (`ADR-0074`), it would not change what is *suggested*, only what is *shown*, so the
honest thing it buys is "hide this from me for a while", which the reader can already have by
rejecting it if they mean it.

The feature document now says so, so the AC is unanswered **on purpose** and a reader can find out
why in one step.

## Consequences

* A revisit suggestion has a way out that is worth taking: the reader turns "this is worth going
  back to" into something they will do, and the list gets shorter by itself.
* Acting is a **capture**, so it is one undo (take back the task and the suggestion comes back),
  and it needs no new store, no new file, and no new permission.
* The section says what happened (「已加进今天的待办。」) rather than leaving the reader wondering
  whether the press did anything.
* Still open, and named: choosing *when* the task is for (today by default — a `SCHEDULED` on the
  line would be the next step, and the task views already read one), and AC32's count and
  type settings for the section.
* `pnpm verify` remains the gate.

## Alternatives considered

* **Store a "seen at" beside the rejections.** The mechanism exists and would be small. It was
  declined because it records a glance to change nothing about what the rules say, and it would be
  the first state in the workspace whose meaning is not in the notes.
* **Write a `DONE` entry instead** (a log line saying "looked at it"). Then the entry says nothing
  about what to do next, and the reader has a timeline of glances.
* **Mark the document itself** (a property like `:REVIEWED:`). That edits the note for something
  about the *reader's browsing*, which is exactly the line `ADR-0002` draws.
* **A task without the link** (`- [ ] 重看 换了新的日程表`). Half the sentence: the file no longer
  says which document, and the suggestion has no reason to stop.
* **Open a scheduling dialog first.** More control, one more step before anything happens; today's
  entry is the honest default and the task is editable once it is there.

## Compliance

* `apps/web/src/pages/InsightsPage.test.tsx` — pressing 「加进待办：装修清单」 writes a `- [ ]` into
  today's bucket that contains both 「重看」 and the document's title, and the section says what
  happened.
* Measured in the running application (`docs/guides/ui-probes.md`, the `demo` dataset): the revisit
  card offered 「加进待办：换了新的日程表」, the press answered 「已加进今天的待办。」, and the
  timeline then showed the task with its reference. Screenshot.
* `pnpm verify` — the whole gate.
