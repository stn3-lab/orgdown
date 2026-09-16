# ADR-0025: The Inbox Is a Timeline, and a Diary Is a Way of Reading It

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`widgets/app-sidebar`, `pages/JournalPage`, `widgets/journal-stream`), `docs/product/zh-cn/product-model.md`; `F-CI-001`, `F-DP-004`

## Context

The product's first surface is a place to put anything: a thought, a link, a
screenshot, a recording, a task, a paragraph about the day. `F-CI-001` says so in
its own words — a log stream, ordered by time, where an entry stays until the
user deletes it, and where entries are the *starting point* for notes and tasks
rather than something to be consumed.

The interface says something narrower. The rail's first row is 「日记」, the page
is titled with today's date, and the shared vocabulary (`journal`, "日记页",
"journal entries") quietly frames the whole thing as a diary. The effect is real
and visible in what we build: streaks and a heatmap get treated as the product's
health, and "capture anything" loses to "write today's diary entry".

Research agrees on the shape and disagrees about one thing. A chronological
first screen is the least-explained mapping there is — Apple's Journal opens on
exactly that (R13) — and "capture first, organise later" is the settled practice
in PKM (R9, R12). But the same literature is emphatic that unprocessed captures
rot and that saving something feels like knowing it (R10, R11). Keeping the
timeline is therefore not the same as leaving it alone: promotion is the exit,
and §2.1 of the product model is where that lives. See
`docs/research/references.md`.

## Decision

1. **The surface is called the timeline in the interface** — 「时间线」, `Timeline`
   in English. It holds everything that was captured, in time order.
2. **`Inbox` keeps its meaning as the act of capturing.** The shortcut, the
   capture window and `orgdown capture` are the Inbox; the surface they write
   into is the timeline.
3. **A diary is a reading of it**, not a container: the day/week/month grouping,
   the streak, the review. Nothing about a diary needs its own file or its own
   store, and a user who never writes a diary still has a timeline.
4. **The storage contract does not change.** Bucket files under `journal/`
   (`ADR-0007`), entries as Org headings with `:ID:` and absolute timestamps, and
   `orgdown://journal/<id>` as the reference. Code identifiers may keep the word
   `journal`; it is a directory name and a protocol, not a promise about content.
5. **An entry is one shape whatever it holds.** A task, a link, an attachment and
   a diary paragraph are all the same block; what an entry *is* stays derived
   (a checkbox line is a task, a `file:` link is media) rather than becoming a
   folder, a tag the user must remember, or a second file type.
6. **The timeline is never a queue to empty.** No inbox-zero affordances, no
   unread counts, no "unprocessed" badge (`docs/product/inbox.md`).

## Consequences

* Copy changes in the rail, the page header, empty states and the guides; the
  page stops introducing itself with a date and starts introducing itself as
  "everything, newest first", with today as its first section.
* The statistics page is about the timeline, not about a diary habit
  (`F-DP-004`); its wording changes accordingly, its numbers do not.
* "Diary" becomes a *view* we can later offer as a saved query or a preset
  ("just the writing"), which is cheaper than it sounds because the timeline
  already carries the dates.
* Newcomers are asked to learn one word instead of three.
* Nothing is migrated: no file moves, no identifier changes, no second store.

## Alternatives considered

* **Rename the codebase as well** (`JournalEntry` → `TimelineEntry`, `journal/` →
  `timeline/`). Rejected: the directory and the `orgdown://` scheme are already
  written into users' files, and a rename would be a migration with no user
  benefit.
* **Call the surface `Inbox`.** Rejected: every other product's inbox is a queue
  that should reach zero, and this one is explicitly not that.
* **Keep 「日记」 and rely on documentation to broaden it.** Rejected: the label
  is what sets the expectation; the PRD already says the broader thing and it is
  not what the interface communicates.
* **Give diaries their own file type or a `:DIARY:` tag.** Rejected: a diary
  paragraph is just a paragraph in the timeline, and a tag would make the user
  classify what they were writing to themselves.

## Compliance

* `docs/product/zh-cn/product-model.md` — the model this record belongs to.
* `apps/web/src/widgets/app-sidebar/AppSidebar.tsx` — the rail row.
* `apps/web/src/pages/JournalPage.tsx` — the header and empty states.
* `docs/product/zh-cn/features/F-CI-001.md` — the feature document, whose
  wording already matches this decision.
