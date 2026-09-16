# ADR-0037: ICS Is the Calendar Boundary, in Both Directions

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/api/src/calendar/` (reader, publisher, routes), `apps/web`
  (`calendar-bridge`, the connector UI on `/calendar`), the Electron client;
  `F-OI-006`, `ADR-0012`, `ADR-0028`, `ADR-0033`

## Context

`F-OI-006` asks for two-way sync with Google, Outlook and Apple calendars, and
`ADR-0028` already settled what a calendar *is* here: a view over timestamps the
files already carry, plus events imported from outside, with imported events
keeping their identity in `:CALENDAR_UID:`. What was left open is the wire.

There are two ways to meet another calendar. We can **call it** — its API, its
OAuth app, its quotas, its review process — or **it can call us**, by subscribing
to a URL. The second has been the agreed shape for twenty years and it is one
format in both directions: an iCalendar file, `BEGIN:VCALENDAR`, RFC 5545 (R24).

The fact that decides this record is *who does the fetching*, and it differs by
client. Calendar on the Mac fetches the address itself — File ▸ New Calendar
Subscription, an auto-refresh the user chooses, and, in Apple's own words, "you
can't edit calendars you are subscribed to" (R23). Google Calendar and Outlook
fetch from **their** servers, so for them only a publicly reachable address can
ever work and a loopback URL never will. That asymmetry points one way: reading a
subscription is something the user hands us, and publishing is something we keep
on this machine unless the user deliberately moves it.

Apple's page documents the *client-side* flow, not the address: that Calendar on
the Mac accepts a `127.0.0.1` URL is our reading of it, and it is the one thing
this record must confirm on the real application before the outbound half is
considered done (see §3 and Compliance).

The workspace already holds what a feed is made of — planning stamps, clock
lines, and ids — so neither direction needs new storage.

## Decision

### 1. ICS is the boundary; we implement no provider

No Google or Microsoft OAuth applications, no refresh tokens, no per-provider
SDKs, no CalDAV. One format, read twice: we **read** a URL the user gives us, and
we **publish** a URL others can read. `apps/api/src/calendar/ics.ts` is that
format, and both directions go through it.

### 2. Inbound: a subscription is read-only and is not stored

A subscribed feed is fetched through the API (the page cannot read a foreign
origin, and a renderer should not be the thing holding network permissions) and
shown as a source of its own: **impossible to drag, edit or write back**, because
those events are not in the file — dragging one would be editing somebody else's
calendar by accident. The reader is deliberately partial and says so: `http(s)`
only, a window of at most 400 days, 4 MB, `BEGIN:VCALENDAR` required, recurrence
limited to the rules it understands (anything else degrades to a single
occurrence rather than inventing a series), and a `truncated` flag the page shows
instead of hiding. Subscribing writes nothing; an imported event becomes a
record only when the user promotes or copies it, like every other import.

### 3. Outbound: the app is a publisher, and the feed is a projection

`GET /calendar/<token>/<source>.ics` on the local API — one address per source —
generated from the files on every request and never stored, and
`GET /calendar/feeds` names the four of them so the dialog can hand them out
without the page ever holding the token. If OrgDown is not running, the
subscriber shows its own last copy, which is exactly how subscription calendars
behave and why this is cheap.

* **One feed per source** — 日程 / 计划 / 截止 / 时间记录 — so "only my meetings
  are visible" is a checkbox in the UI, not a branch in the code.
* **Identity is stable**: `UID: <id>@orgdown`, from the `:ID:` (or
  `:CALENDAR_UID:`) the file already has, `LAST-MODIFIED` from the file's mtime,
  `DTSTAMP` the newest of those times — a fact about the files, never the clock
  the request arrived on (§3's correction, below) — and `SEQUENCE` left at zero.
  A subscriber updates an event by UID and a record deleted from the files
  disappears on the next pull. This is why publishing may need one write: a
  record without an `:ID:` gets one in the publish preview — shown before it
  happens, never silently.
* **Times are written in the zone they were written in**: local wall-clock
  `09:30` leaves with a `TZID` and a `VTIMEZONE`, not converted to UTC behind the
  user's back.
* **A bounded window** (a year back, two years forward) and the dialog names it.
  A feed is a calendar, not a backup of a life.
* **`VEVENT` only.** Subscriber applications ignore `VTODO` and mostly ignore
  `VALARM`, so the feed promises no reminders rather than promising them badly.
* **A planning date is not a meeting.** `planned` and `deadline` publish the
  date a task carries; the appointment feed steps over `SCHEDULED:`, `DEADLINE:`
  and `CLOCK:` lines, so the same fact cannot land on the calendar twice, and
  `readStamps` alone would have put every one of them in the diary.
* **`304` when nothing changed.** A subscriber polls on its own schedule —
  Calendar on the Mac offers five minutes — so every answer carries an `ETag`,
  a `Last-Modified` built from the same instant, honours `If-None-Match` and
  `If-Modified-Since`, and says `no-cache`: the refresh costs a header
  comparison, and a five-minute poll does not read the whole workspace again.

  **Correction (2026-09-15).** The first version of this section said both of
  these things at once, and they contradict each other: it put **the generation
  time** in `DTSTAMP`, so two polls of unchanged files were never the same
  document, and the `304` promised two lines above could not happen outside the
  tests — which passed a fixed clock in and therefore never saw it. The bug was
  found by looking for the other half of an unrelated flake (a server test that
  failed only when its two requests straddled a second boundary), not by the
  tests this record's Compliance section lists. Three things changed:

  * `DTSTAMP` is now **the newest `LAST-MODIFIED` the feed carries**, and the
    `VTIMEZONE` offset is resolved at that same instant. The feed is a pure
    function of `(files, today)`, which is what "generated from the files on
    every request, never stored" always implied; the window still moves with the
    calendar day, because a feed covers "a year back, two years on" **from
    today**;

    RFC 5545 §3.8.7.2 reads `DTSTAMP` two ways — for an object that carries a
    `METHOD`, "the date and time that the instance of the iCalendar object was
    created"; otherwise, "the date and time that the information associated with
    the calendar component was **last revised in the calendar store**" (R54).
    Our feed does send `METHOD:PUBLISH`, so the first reading is the literal
    one; we take the second, because the object *is* the files and their
    revision time is a fact while the request's arrival is not. The two only
    diverge in what an `ETag` can be built from, which is an HTTP question
    (R55), and a subscriber is the party that pays for getting it wrong.

  * every event carries `LAST-MODIFIED` from its own file, not only the clocked
    ones — the old code wrote a clocked record's *end* time there, which is when
    the work happened, not when the line was written;
  * the route sends `Last-Modified` and honours `If-Modified-Since` for the
    subscriber that kept a date instead of a validator (RFC 9110 has
    `If-None-Match` win when both arrive, which is what the code does). RFC 9110
    §8.8.2 also asks for two things that cost nothing here: the date should be
    "the most recent time that any of those parts were changed" — which is
    exactly what `newestOf` returns — and it must never be later than the answer
    itself, so a file dated ahead of this machine's clock (a backup restored from
    a machine set a day forward) is announced as now, while the document keeps
    the file's own claim.

  A feed with nothing in it has no date to give and sends none: an invented
  `Last-Modified` would be the same mistake in a header instead of a body.
* **The first acceptance test is a real one**: Calendar on macOS subscribes to
  the loopback address, an edit in a file appears after the chosen refresh, and a
  deleted record disappears. If Calendar refuses a loopback address, the fallback
  is the same feed on the machine's LAN address with the loopback switch off —
  which is a documented two-line answer, not a redesign.

### 4. Publishing is off until a person turns it on, and it is local by default

The listener stays on loopback unless the workspace says otherwise, and the token
in the path is the only secret — the dialog says that in those words. Exposing the
feed to the LAN — the address an iPhone needs — is **a separate switch, off by
default**, and it is worth saying what it opens: the service binds every
interface, but only a `GET` of `/calendar/<token>/<source>.ics` answers a request
that arrived over the network. Everything else — the agent bridge, capture,
transcription, the addresses list, even `/health` — keeps the loopback-only rule
of `ADR-0023`, so a phone on the same Wi-Fi can read a calendar and cannot start
a process on this machine. The address it pastes comes from `os.networkInterfaces`
(a private range is preferred), and the dialog shows the consequence next to the
switch rather than in a document. The endpoint is `GET`-only, validates `Host` (a page in a
browser can reach `127.0.0.1`), answers `ETag`/`Last-Modified` and honours
`If-None-Match` so a five-minute refresh costs nothing, and is never publicly
cacheable. What leaves is a title, a time and where it came from by default; the
body of the entry only if the user opts in. A capability URL is not a privacy
boundary, and the preview shows exactly what would leave before the feed exists.

**The switch is turned on from the application**, not from a shell: the dialog
has one button, and `POST /calendar/publish` mints the token, writes it to
`.orgdown/calendar.json` beside the workspace (mode `0600`), and answers with the
addresses. That file is the service's own — not a key in `.orgdown/config.json`,
because the application writes *that* file whole and would drop a key it does not
know about at the next theme change. `ORGDOWN_CALENDAR_TOKEN` still wins over the
file, for a terminal or a script that means to override the workspace, and the
answer says which of the two is in force (`source: 'env' | 'workspace' | 'off'`)
so the dialog can say when it is not the thing in control.

### 5. Two-way stays out of scope, and the app says so

A subscription never writes back. An editable shared calendar is CalDAV:
WebDAV, XML, sync tokens and conflict resolution — a different project. Until
then the honest answer to "can I edit it in Google too?" is one line in the
connector dialog: write it in OrgDown, and the calendar apps read it.

### 6. Publishing is off, and the address is the secret

None of the four addresses exists until `ORGDOWN_CALENDAR_TOKEN` is set, and the
token is part of every one of them: rotating it is how a leaked address is
revoked. A wrong token is answered exactly like a missing feed (`404`, "没有这个
地址。"), because confirming that a right address exists is the one thing worth
guessing for. The feeds are served on loopback until the switch in §4 is turned on, and even
then the request guard (`ADR-0023`) lets the network reach exactly one route: a
read-only feed under the right token. An iPhone subscribing to the address the
dialog offers works; anything else reaching the machine by its network address
gets the same `403` a stranger would.

## Consequences

* The desktop client gains a real integration with **zero credentials**: on
  macOS, "subscribe to OrgDown" is the address of the local feed, refreshed on
  the schedule Apple already offers (R23).
* Google and Outlook are supported only when the user hosts the feed somewhere
  reachable. The UI must say that plainly instead of letting someone paste
  `127.0.0.1` into Google and wonder for a day why nothing appears.
* Both halves are testable without a network — feed text in, feed text out — so
  the connector's tests are ordinary unit tests, not mocks of somebody's cloud.
* Regenerating per request costs a file read and a string build; the caps and the
  window are what keep a workspace with a decade of clock lines from becoming a
  4 MB response.
* Nothing is stored, so there is nothing to reconcile: the file always wins and a
  stale calendar is merely stale. Conflict resolution is not deferred, it does
  not exist — which is the point of a projection (`ADR-0028` §1).
* Publishing is a new listening surface, so it arrives with the rules in §4
  already in place rather than as a follow-up hardening pass.
* The switch now lives where a person can reach it (a button, and a file beside
  the workspace), which is what a packaged application needs. What is left is the
  other variable in the same sentence: the service still has to be told *where*
  the workspace is (`ORGDOWN_WORKSPACE`). The desktop shell starts the bridge
  itself (`apps/desktop/src/main.ts`) and passes its environment through, so a
  desktop session launched with that variable publishes correctly; what does not
  exist yet is how a *packaged* application learns the path without one — a
  picker of its own, remembered somewhere the shell can read at startup.

## Alternatives considered

* **OAuth to each provider.** Rejected: it makes us hold credentials for
  somebody's mail account, in exchange for the ability to write into a calendar
  that a subscription already reads out of. The product's value is the file, not
  a second editor.
* **A CalDAV server, so calendars sync both ways.** Rejected for now: it is a
  sync engine with conflict resolution and a much larger failure surface, and it
  answers a question the user has not asked yet ("I want to *edit* in Google").
* **Publish through a service of ours.** Rejected as the default: it turns the
  workspace into a tenant and the feed into a public URL. It stays documented as
  the path a user can run themselves if they want Google or Outlook.
* **Export a `.ics` file to import.** Rejected: a file is a snapshot, so every
  change becomes a re-import. A URL is the thing that makes it a calendar.
* **Inbound only — read other calendars, never publish.** Rejected as the plan:
  publishing is the cheaper half of the same work, and it is what makes OrgDown
  the source of truth for time rather than one more reader of somebody else's.
  The *order* still stands: reading touches no listening socket, so it lands
  first.
* **Keep the generation time in `DTSTAMP`, and leave it out of the validator.**
  This is what the first version did by accident and could have been done on
  purpose: a weak `ETag` may name a version that is only *semantically* the
  same, so a hash over the body with the stamp removed is legal. Rejected
  because it makes the answer to "has anything changed?" depend on a rule
  somebody has to remember, while the body keeps changing on every poll — the
  one thing a subscriber, a `curl`, and a log line all have in common is the
  bytes they were given, and those should be the same for the same files.
  See §3's correction.

## Compliance

* `apps/api/src/calendar/ics.ts` — the format: `unfoldIcs`, `parseIcsDateTime`,
  `parseIcs` — one reader for one format.
* `apps/api/src/calendar/feed.ts`, `apps/api/src/server.ts` — `POST
  /calendar/feed`, the inbound route, with the URL rules and the caps.
* `apps/api/src/calendar/write-ics.ts` — the writer: escaping, folding at 75
  octets, `VALUE=DATE` for a day, a named `VTIMEZONE`, and a `UID` anchored to the
  id the file already carries.
* `apps/api/src/calendar/publish.ts` — `eventsFor` (what each source publishes),
  `feedWindow`, `stampOf` / `newestOf` (the instant the feed claims, and the
  date it sends back), and `handleCalendarPublish`: the token, the refusals, the
  `ETag`, the two conditional requests.
* `apps/api/src/calendar/publish.test.ts` — `the same files a second later are
  the same document` (two different clocks, one document, which is the case the
  fixed-clock tests could not see), `a service that was not told the time is
  still a function of the files` (the production path, twice), `says when the
  file each record came from was written`, `answers a subscriber that kept only
  the date`, and `lets a validator that did not match win over a date that did`.
* `apps/api/src/workspace/read-workspace.ts` — `WorkspaceDocument.modifiedAt`,
  read with `stat` beside the text: a document read from outside the application
  now has a time of its own for `LAST-MODIFIED` and `DTSTAMP` to be made of.
* `apps/api/src/server.ts` — `GET /calendar/<token>/<source>.ics` and
  `GET /calendar/feeds`, `sendCalendar` (the validator, the date, `no-cache`);
  `apps/api/src/config.ts` — `ORGDOWN_CALENDAR_TOKEN`.
* `apps/web/src/shared/api/calendar-bridge.ts`, `features/calendar`,
  `pages/CalendarPage.tsx` — the connector dialog: the URL we read, the addresses
  we publish, and the preview.
* `docs/guides/calendar-feeds.md` — how to subscribe from Calendar on macOS, how
  to turn publishing on, what a loopback address can and cannot reach, and what a
  capability URL means.
