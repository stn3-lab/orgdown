# ADR-0148: A Subscribed Event Can Be Kept, and It Keeps Its Identity

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `B2`, the `:CALENDAR_UID:` half)
* **Scope**: `packages/orgdown-core` (`journal/file.ts`: `:CALENDAR_UID:`);
  `apps/web` (`entities/journal-entry/api/journal-repository.ts`,
  `features/calendar/model/calendar.ts`,
  `features/calendar/components/CalendarMonthGrid.tsx`, `pages/CalendarPage.tsx`);
  `apps/api` (`calendar/write-ics.ts`, `calendar/publish.ts`); `F-OI-006`;
  `ADR-0037` §2–§3 (a subscription is read-only; publishing is keyed by `UID`), `ADR-0028`
  (imported events keep their identity in `:CALENDAR_UID:`), `ADR-0012` (a capture's properties)

## Context

`ADR-0037` settled both directions of the calendar connector: **inbound** is a read-only
subscription that is stored nowhere — *"an imported event becomes a record only when the user
promotes or copies it"* — and **outbound** is a feed whose every event's `UID` is built from the id
the file already carries, so a subscriber updates the event it saw last time instead of adding a
second one.

Two halves of that were missing, and they meet in the middle:

1. **Nothing could be promoted or copied.** A subscribed event had no `href`, no `stamp`, no row
   menu and no control: it was drawn (correctly) as text and there the trail ended. Somebody who
   wanted to *have* an appointment from a shared calendar had to retype it.
2. **`:CALENDAR_UID:` was written by nobody.** `ADR-0028` named it as how an imported event keeps
   its identity, and `ADR-0037` §3 said the publisher's `UID` comes from the `:ID:` **or** the
   `:CALENDAR_UID:` — but the property appeared only in the documentation. So even a hand-copied
   event published a fresh `UID`, and a subscriber that already knew the original ended up with
   **two** appointments.

Together those are the register's done-condition: *"一份别人发来的 `.ics` 改期再发回去不会变成两条
事件"*.

## Decision

### 1. A subscribed event can be kept, from the day list

The day list under the month grid — the one surface that lists a day rather than drawing it — gives
an imported row one control: **收到我的日历**. It writes an entry through the ordinary capture path
(`repository.capture`), in the day the event is *about*, with the moment written the way Org writes
ones (`<2026-09-14 Mon 09:00-10:00>`), and with what the invitation said — its location and
description — as the entry's body. Nothing about the *subscription* changes: the feed's own event is
still drawn from the feed, is still not draggable, and is still not in any file.

### 2. The copy keeps the feed's identity in `:CALENDAR_UID:`

`CaptureContext.calendarUid` → `CreateJournalEntryOptions.calendarUid` → a drawer property beside
`:SOURCE_URL:` and the capture fields. It is one value, flattened to a single line like a window
title, and absent when there is nothing to say — the file's own drawer rule (`ADR-0012` §1).

It is also exposed as `JournalEntry.calendarUid` and on `WorkspaceStampRecord.calendarUid`, because
the calendar is where it matters: the day list can then say **已经在你的日历里** instead of offering
to keep the same event twice.

### 3. Publishing hands that identity back verbatim

`IcsEvent.globalUid` is written as `UID:<value>` with **no** domain appended, while everything else
keeps `UID:<id>@<uidDomain>` — OrgDown's own ids are local to one workspace, and a `UID` that arrived
from somebody else's feed was global before this workspace ever saw it. The publisher takes the value
from the document's own drawer for the feed source that publishes appointments, so the round trip is:
subscribe → keep → reschedule → publish → **the subscriber updates the event it already has**.

### 4. There is no conflict UI, because there can be no conflict

The register listed a conflict screen with this item. Under `ADR-0037` §2's inbound rule there is
nothing to conflict with: the subscription writes nothing, so a change on the other side never
touches the user's copy, and the copy is never written back into the feed. A conflict would need
inbound *writes*, which is a different feature (and a different record). Named here rather than left
as an open question in the register.

## Consequences

* **Measured on the running application** (the demo dataset, a real bridge, and a feed served by the
  probe process itself):
  * before: the day list reads
    `9月14日 周一 2 项 · 09:00 – 10:00 和 Sam 对一下排期 收到我的日历 · 09:00 – 09:30 每周复盘`;
  * after pressing 收到我的日历: `3 项 · 09:00 – 10:00 和 Sam 对一下排期 · 09:00 – 10:00 和 Sam 对一下排期
    已经在你的日历里 · 09:00 – 09:30 每周复盘` — the user's own record (a link, drawn as 日程) and the
    feed's row (drawn as 订阅, now saying it is kept), and the timeline holds the entry;
  * the file it wrote carries `:CALENDAR_UID: meeting-42@example.com` (the probe's feed), the moment
    `<2026-09-14 Mon 09:00-10:00>`, and the invitation's location and description.
* **The outbound half is proven at the wire**: `publish.test.ts` keeps an event whose drawer says
  `:CALENDAR_UID: meeting-1@example.com`, and the generated calendar contains
  `UID:meeting-1@example.com` — not `meeting-1@example.com@orgdown`.
* **`ADR-0037` now has an implementation for the sentence it wrote**: an imported event becomes a
  record when the user copies it, and what makes the round trip work is the identity, not the copy.
* **Named, not hidden**: keeping an event is a **copy**, not a move (the subscription's row stays
  until the source is switched off — that is what a subscriber's calendar does everywhere else); no
  control on the day/week grids' bars (they are for drawing time, and the action lives in the one
  surface that lists a day); no conflict screen (§4); and no *automatic* keeping (a feed that
  silently wrote into somebody's workspace would be the opposite of a read-only subscription).

## Alternatives considered

* **Let the imported event be edited in place** (drag it, or change its time). Rejected by
  `ADR-0037` §2 and unchanged here: those events are not in any file, so a drag would be editing
  somebody else's calendar by accident.
* **Keep the entry's `:ID:` and publish from that**, since `ADR-0037` §3 already accepts `:ID:`.
  Rejected: the derived `UID` would be `<feed-uid>@orgdown`'s cousin, not the original, so the
  subscriber would see a second event — the exact failure this record exists to prevent. The copy's
  own `:ID:` stays local, which is what it is for.
* **Write the feed's identity into the record's `:ID:`** (so one identity serves both). Rejected:
  `:ID:` is this workspace's name for a record — it is what `orgdown://journal/<id>` points at and
  what every reference uses — and borrowing somebody else's identifier for it would make two
  different things share one namespace.
* **The identity as a keyword on the entry's own line** (`#+CALENDAR_UID:` above the drawer).
  Rejected: an entry is a headline inside a bucket, not a file with a preamble; its properties are
  the drawer (`ADR-0007`), which is where its other identifiers already live.
* **Keep every event of a subscription automatically** (a local mirror). Rejected: it would make a
  read-only subscription write into the user's workspace, duplicate what the feed still draws, and
  turn "somebody else's calendar" into "my files" without being asked.

## Compliance

* `packages/orgdown-core/src/journal/file.test.ts` — the property is written, read back, exposed on
  the typed entry, kept through an edit, and refused when blank or wrapped across lines.
* `apps/web/src/pages/CalendarPage.test.tsx` — keeping a subscribed event writes an entry with the
  moment, the feed's identity and the invitation's details, and the row then says
  `已经在你的日历里` with no button.
* `apps/api/src/calendar/publish.test.ts` — a kept event publishes under the identity it arrived
  with, verbatim, and the rest of the feed is unchanged.
* Measured on the running application: the observations in Consequences, screenshotted
  (`/tmp/keep-event-before.png`, `/tmp/keep-event-after.png`).
* `pnpm verify` — the whole gate.
