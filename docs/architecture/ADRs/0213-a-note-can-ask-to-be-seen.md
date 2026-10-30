# ADR-0213: A Note Can Ask to Be Seen

* **Status**: Superseded by `ADR-0288` (the list it fed was removed with 回看's
  整理; the parsing and the reminder remain)
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (`F-LR-003` US3.1, which `D4`'s record
  carried as "给单篇笔记排回顾")
* **Scope**: `packages/orgdown-core/src/notes/file.ts` (`readNoteReview`, the
  `Note` field), `apps/web/src/features/review/model/due-notes.ts`, `ReviewPage`,
  `scripts/note-review-probe.mjs`; `ADR-0002` (the file is the truth),
  `ADR-0165` (a reminder remembers what it said), `ADR-0196`/`ADR-0199` (a
  note-level keyword is this application's extension point)

## Context

The review page answers "what did I write that nothing has come of" (`ADR-0032`),
and the review habit asks "is it time for the weekly pass" (`ADR-0165`). Neither
answers the third question a person asks about their own notes: **this one, on
this day** — the long piece to reread before a meeting, the decision to revisit
when its consequences show up, the note written for a future self.

The obvious implementation is the one this application has refused everywhere
else: watch what gets opened and space the reviews out. `ADR-0070` already said
why not — what was opened is not a fact the files can state, and a workspace that
tracked it would hold a second kind of truth (`ADR-0002`). So the day comes from
the author instead.

## Decision

### 1. The day is a line in the note

```org
#+REVIEW: 2026-10-01
```

A note-level keyword, in the shape this application already uses for note
metadata (`#+STATUS:`, `#+AUDIENCE:`, `#+ALIASES:`) — Org has no review date, so
this is an extension point and a file with the line is an ordinary Org file
everywhere else (`ADR-0196`, `ADR-0199`).

**A day, not a timestamp and not a repeater.** Org's repeaters live on planning
lines and mean "when to do this", which is a task's question; a review date is
about a document, and a value that has to be computed would change meaning as
time passes without anybody editing the file. Junk is refused rather than
guessed: a value this application cannot read is one it will not put in front of
somebody, and the line stays where the author wrote it.

### 2. The list is on the review page, and it is derived

`notesDueForReview(notes, today)` takes the notes whose day has come, oldest
first, and the review page draws them above 还没用过. A day that has passed is
**due, not expired** — the author asked to see it, and late is how most of us
read — so the row says `约的是 2026-09-01 · 16 天前` rather than hiding it.

Nothing is stored. The line is the whole state, which is why the list cannot
disagree with the file: move the day and the next render follows, delete the line
and the note is simply not on the list.

### 3. Nothing tracks whether it was read

There is no "done", no "已阅" and no automatic next date. Reading something is
not a fact the files can state (`ADR-0002`, `ADR-0070`), and a review list that
guessed it would either nag or quietly forget. The author moves the day or
removes the line — which is also the answer to "remind me again later".

## Consequences

* A note can be scheduled to come back without the application watching anybody.
* The empty state teaches the rule in one sentence, because a feature nobody can
  discover is a feature that is not there (`ADR-0146`'s habit).
* Nothing else on the review page changes: the section is additive, and a
  workspace with no such line sees the sentence and no list.

### Named, not hidden

* **There is no picker.** The line is written in the note, exactly as the cover
  image is (`ADR-0199`): a date field on the note page is a surface with its own
  decisions (where it stands, what it does about a date in the past), and the text
  is where a note's own facts have always been written.
* **The section does not remind you while the window is closed.** A due note
  appears when the review page is opened; the corner notice is for things that are
  about *now* (a deadline today, an appointment starting), and a document's review
  day is not one of those. Registering it for the notice is a separate decision
  about what may interrupt somebody.
* **One day per note.** A list of days would be a schedule, and a schedule for a
  document is the spaced-repetition feature this record's Context refuses.
* **Tags and folders are not filters here.** "Review everything under #方法" is a
  rule about a set, which is a different feature (`D4` US3.6).

## Alternatives considered

* **A property in the drawer** (`:REVIEW:` under a headline). Rejected: a note's
  metadata lives in its front matter here (`#+STATUS:`, `#+ALIASES:`), and a
  drawer is a headline's home; a note with no headline could not carry one.
* **Track opens and space the reviews out.** Rejected: the application would have
  to remember what somebody looked at, which is exactly the second store
  `ADR-0002` and `ADR-0070` refuse.
* **An interval instead of a day** (`#+REVIEW: 30d`). Rejected: it would have to
  be computed *from something*, and the something would be a fact nobody wrote.
* **Put it in the corner notice instead of the review page.** Rejected for now,
  and named above: the notice is about the present moment, and this is a list.
* **A separate "scheduled reviews" page.** Rejected: the review page is already
  the place people go to come back to things, and a second place for one question
  is how a product grows two answers.

## Compliance

* `packages/orgdown-core/src/notes/file.test.ts` — the line is read, a timestamp,
  a relative word and a mistyped day are refused, and a parsed note carries the
  day.
* `apps/web/src/features/review/model/due-notes.test.ts` — due today or earlier,
  oldest first, a note with no line is not listed, lateness reads as 今天 / 昨天 /
  N 天前, and the day arrives through `parseNoteFile`.
* `node scripts/ui-probe.mjs scripts/note-review-probe.mjs --seed demo` — the real
  application: two notes, one asking for today and one for a day that has not
  come; the review page lists the first with its day and not the second, and the
  row opens that note. **Listing every note that has a date fails the probe**
  ("还没到日子的一篇也出现了").
* `pnpm verify` — the whole gate, which packages and checks the application.
