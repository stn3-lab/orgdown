# ADR-0050: One Switch for What the Network May Read

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/api` (`token.ts`, `network.ts`, `share/`, `server.ts`,
  `calendar/publish-file.ts`), `apps/web` (`shared/api/share-bridge.ts`,
  `features/note-sharing`), `packages/orgdown-export` (`assetBase`); `F-OI-004` AC5–AC10;
  `ADR-0002`, `ADR-0023`, `ADR-0037`

## Context

`F-OI-004` asks for shareable links. This product has no cloud and no account, so
"publish" can only mean one thing here: **the local service serves a page** — the
same posture as the calendar feed (`ADR-0037`), which already solved the hard
parts: an unguessable token, a workspace file that says whether the door is open,
and a rule that only the read-only routes may answer a request from off the
machine.

Two questions had not been answered yet:

1. Is the "may the network reach it" switch one fact about the workspace, or one
   per published thing? The calendar had already put one in
   `.orgdown/calendar.json`.
2. What exactly may a published page show? A note's prose is easy; its
   attachments are files in the workspace, and the exporter has always refused
   `file:` targets — deliberately, because a standalone export has nothing on the
   other side to serve them.

## Decision

### 1. One switch, in `.orgdown/network.json`

`ADR-0037` §4's switch becomes the workspace's, not the calendar's: `readNetworkLan`
/ `writeNetworkLan` own it, `resolveCalendarLan` reads it and falls back to the
calendar file's own flag so a workspace that had already decided does not have to
decide again, and writing through the calendar dialog writes both (the old field
stays in step for a service older than this record).

The reason is not tidiness. When two switches answer the same question, the one
that matters is the one nobody remembers turning on, and "may the machine beside
me read what this workspace publishes" is a single fact about the workspace.

### 2. A share is per note, and its token is the address

`.orgdown/shares.json` (`0600`) records `{slug, token, createdAt}` per published
note. Publishing the same note again keeps its token — a link somebody has
already sent must not stop working because it was sent again — and revoking takes
that one page away and leaves the others (`AC7`, `AC8`).

An address that is not the right one answers **exactly what a missing note
answers** (`ADR-0037`'s rule): a page that exists saying "gone" is a page that
exists.

### 3. The page is the export, with one addition

`renderSharedNote` reads the note, renders it with the same exporter the
application uses (`orgToHtml` + `buildHtmlDocument`), and answers with
`X-Robots-Tag: noindex, nofollow` and `Cache-Control: no-store`. Not indexed
because the address is a secret and indexing is what defeats a secret; not cached
because a cache that outlived a revocation would be a page that will not go away.

Attachments are the one addition: `orgToHtml` gained an optional `assetBase`, and
with it a `file:` link becomes a URL under `/share/<token>/asset/<path>` — an
`<img>`, an `<audio controls>`, a `<video controls>`, or a download link.
Without it the old behaviour stands, which is what a standalone export needs.

The asset route serves only a valid token, and only a path that stays inside the
workspace: an absolute path, a backslash or a `..` segment is refused. A page
that handed out `../` would be handing out the machine.

### 4. The network exception is a pattern, not a flag

`ADR-0023`'s guard turns away anything that did not come from this machine. The
exception that `ADR-0037` §4 opened for a calendar feed now also matches
`GET /share/<token>/…`: it is still a **pattern**, still `GET`-only, still
requires the switch, and it still cannot reach a capture, an agent or a write.
Every other route remains loopback-only whether the switch is on or off.

### 5. A deadline, not a deletion

`expiresAt` is stored per share (`AC4`). Nothing has to run for it to take effect:
the check happens when the page is read, and an expired share answers exactly what
a missing note answers — one place decides it (`shareSlugForToken`), so a page and
its pictures cannot disagree. The record stays in the file, so the dialog can say
what happened instead of the link having silently vanished from the list.

Days are arithmetic: `expiresInDays: 7` is a week from now, `0` is now, a negative
number is a deadline that has already passed, and `null` is 永久.

### 6. A password, hashed, with a ticket that is not stored

`passwordHash` holds scrypt output as `salt:digest` — the file says how to *check*
a password, never what it is. A locked page shows a self-contained form (no
stylesheet to fetch, no script to run: it is served to whatever browser was sent
the address, and all it has to do is take a password), and the note's own words
are not in that answer.

Unlocking is stateless: the browser is given an HMAC of the share's token keyed
**by the password hash**. Nobody who merely has the address can mint one — that
would make the password decorative — nothing is stored, and restarting the
service does not log anybody out. A locked share's attachments are as private as
its words: without the ticket they answer what a file that is not there answers.

The unlock is a `POST`, and it is the one write-shaped request the network
exception admits — because a form posts one. It writes nothing to the workspace
and answers with a cookie.

### 7. What this deliberately is not

No custom slug (`AC13`), no visit counts (`AC5`'s second half), no author metadata
(`AC12`) and no indexability switch (`AC11`) — the last one because "do not index"
is the safe answer until there is a screen to ask on. Nothing here is a promise of
a *public* address: a link that leaves the network needs a host somewhere, and
that is a decision about running a service for other people, which this record
does not make.

## Consequences

* A note can leave the app as a page: readable in another browser on this machine
  immediately, and on a phone on the same Wi-Fi when the switch is on.
* The export, the published page and the reading surface are one rendering, so a
  shared note cannot look like a different document.
* The switch now governs two surfaces. Its wording in the calendar dialog was
  updated to say what it covers, because a switch whose label named only one of
  the things it controls is the kind of setting people are surprised by.
* `apps/api` gained `share/` (shares file, page, assets) and `token.ts`, which the
  calendar's token generator now also uses: one answer to "how much entropy".

## Alternatives considered

* **A second switch for sharing.** Rejected: two answers to one question.
* **One token for the whole workspace** (any valid token reaches every published
  note). Rejected: revoking one link would take back all of them (`AC8`).
* **A per-note token plus per-note LAN.** Rejected: "which network" is not a
  property of a note.
* **Copy attachments into the served page as data URLs.** Rejected: a
  photograph becomes a megabyte of base64 in the HTML, and the page stops being
  something a browser can cache between visits.
* **Publish by writing HTML into the workspace.** Rejected: derived output does
  not belong in the user's notes (`ADR-0002`).

## Compliance

* `apps/api/src/share/shares.test.ts` — a note keeps its address when published
  again; the file is `0600`; a token reaches its own note only; revoking leaves
  the others; a broken file reads as nothing published.
* `apps/api/src/share/page.test.ts` — the page is rendered by the exporter, with
  `noindex` and no caching; a wrong token says what a missing note says; a deleted
  note is gone; an attachment is served only to a valid token and never outside
  the workspace.
* `apps/api/src/server.test.ts` — publish, serve, revoke over the route; the
  network reaches a published page only when the switch is on, and never
  `/agents/run`; the attachment route answers with the file's type.
* `packages/orgdown-export/src/html.test.ts` — an attachment becomes an element
  when the caller names a base, a path that leaves the workspace never does, and
  a standalone export is unchanged.
* `apps/api/src/share/password.test.ts` — a password is checked and never stored;
  the ticket is derived from the password rather than from the address; a cookie
  is read out of the header it arrived in.
* `apps/web/src/features/note-sharing/components/ShareNoteDialog.test.tsx` — the
  dialog publishes, offers the network switch, hands out the LAN address when it
  is on, closes the link on a date, puts a password on it, takes it back, and
  repeats what the service said when it cannot answer.
