# ADR-0277: The Ledger Says What a Document Is

* **Status**: Accepted
* **Date**: 2026-10-28
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0121` (the note list's card grid as the default shape),
  `ADR-0142` (the note page's header)
* **Scope**: `apps/web/src/pages/NotesPage.tsx`,
  `apps/web/src/pages/NotesPage.test.tsx`,
  `apps/web/src/shared/lib/date/format-relative-time.ts`,
  `docs/design-system.md`

## Context

The notes page listed documents the way a file manager lists files: a title, a
line of excerpt, and a row of pills whose colour was the only thing that made one
document different from another. Nothing on the row answered the question a
writer actually asks of an old draft — *when did I last touch it, how long is it,
what is it about, how far along is it.* That information existed in the file
(`length`, `tags`, `status`) and in the workspace (`modifiedTimes()`), and the
page used one of the four.

The prototype answers those four questions on the row and puts the workspace's
own facts in a margin beside the list. This record takes that arrangement and
maps it onto what the application can honestly answer.

## Decision

### 1. A row is a line in a ledger, not a card

`NoteLedgerRow` draws one document as a full-width row divided from the next by
`border-border-toolbar`, with no card, no shadow and no radius:

* the title is `text-h2-d` in `font-content-serif` — a document's name is set in
  the face its own text is set in;
* the excerpt is `text-label`, two lines at most;
* the meta line is `text-caption`: the length in characters, the last write, the
  first tag in `text-brand-primary`, and the status in words.

The row's hit target is the whole line, and the chevron at its right edge says
the line opens something. A pinned document keeps its pin as a separate control
beside the link rather than inside it, so unpinning is never a navigation.

### 2. The last write is said in words, and only when it is known

`formatRelativeTime` is a pure function (`刚刚`, `N 分钟前`, `今天 HH:MM`,
`昨天`, `M月D日`, `Y年M月D日`) with its own tests, because it is the first
thing in this application to print a relative stamp and the rules are easy to get
subtly wrong.

`repository.modifiedTimes()` answers only for files written through the carrier
in memory storage, so the stamp is rendered when the map has the slug and left
out when it does not. An invented date is worse than no date: the file is the
truth (`ADR-0007`), and a file the workspace has never written has no write time
it can claim.

### 3. Creating a document is the ledger's first line

The composer is drawn as the first row of the ledger — a `Plus`, a serif field at
`text-content`, the `↵` key — divided from the rows by the same hairline they use.
It is not a box above the list, because a document is not something the page
holds; it is the next line of the same list. The template chooser stays directly
under it, where the choice belongs to the act of creating (`ADR-0195`).

### 4. The margin holds what the list is a view of

Above `xl` a 288px column stands beside the ledger (`minmax(0,1fr) 288px`), with
the rail's own border on its left, and it repeats the page's facts:

* **文件就是真相** — how many documents, that they are plain files in `notes/`,
  and a quiet link to where the workspace lives;
* **主题** — the tag counts, in the order the workspace has them, with one line
  saying they come from the files;
* **进度** — the status counts;
* **可以补的一步** — the one document that is a title with nothing under it
  yet, when there is one, with a link to it. Derived from the text on every
  pass, so a document somebody finishes stops being offered as soon as it is
  saved.

Below `xl` the column is not drawn at all. It is context, not content: a narrow
window has the ledger, and the ledger is what the reader came for. The filter
chips above the list already answer "show me fewer".

可以补的一步 is the prototype's card in the one form this product can back. The
prototype counts *sources a document has collected but not quoted*; OrgDown keeps
no source list beside a document — a reference is a link in the text — so the
count would be a number about a list that does not exist. The title without text
is a real gap, read from the file.

The prototype's other margin widgets — 文稿候选人, 本周的重心, 时间去了哪里 —
are **not** built. Each needs a model the application does not have (a candidate
list, a chosen weekly focus, a per-note time report), and a widget drawn from an
invented model is a claim the files cannot back. They stay in the prototype
until there is something to read behind them.

### 5. The header says the page, not the controls

The toolbar is `文稿` at `text-h1-m` with the count beside it and the sort order
said in words (`最近编辑`, `按标题`) at `text-caption`. The order is stated rather
than hidden inside the menu that changes it, because a list sorted by title and a
list sorted by recency look identical until somebody reads the dates.

## Consequences

* The list is readable as a list at every width, and the four facts that
  distinguish two drafts are on the row.
* `modifiedTimes()` is asked for on every page visit even when no row will show a
  stamp; the request is cheap and conditional rendering would cost a second
  render after the map arrives.
* The chips wrap into rows. Their rows are `gap-y-1.5` (6px), not the 2px a
  compact wall would use: each chip carries a 3px invisible hit ring
  (`ADR-0225`), and at 2px the row below lay over the chip above, which measured
  the target at 22px and failed `hit-target-probe`.
* Only the first tag is on the row. The margin's 主题 section is where the rest of
  the vocabulary lives; a row of five tags would make the title the smallest thing
  on the line.
* The empty-ish workspace (no tags, no statuses) draws the ledger and no margin
  sections, which is what a new workspace looks like.
* 可以补的一步 speaks only while it has something to say. A list where every
  document has text draws no fourth section at all, which is the common case.

## Alternatives considered

* **Keep the card grid as the default and add a ledger view.** Two shapes for one
  list is a choice the reader has to make before reading; the grid's cards were
  not carrying the facts the ledger does.
* **A per-row hover for the metadata.** The four facts are why the row exists.
  Hiding them behind a pointer makes the list a list of titles again, and a touch
  screen has no hover.
* **A `datetime` element with the epoch value.** It would be correct markup for a
  stamp the page owns; this stamp is relative to *now* and changes as the reader
  keeps the page open, which a `datetime` would then misstate.
* **Build 文稿候选人 from the AI provider.** A candidate needs a proposal the user
  can accept or reject, and nothing in the workspace stores one yet. Drawing it
  would mean inventing the proposal on each visit.
* **Put the margin inside the scrollport's own `measure` width.** At 1440px that
  leaves the ledger narrower than a paragraph, and the margin is the one part of
  the page that is allowed to be read second.

## Compliance

* `NotesPage.test.tsx` holds the ledger's contract: rows divided by
  `border-border-toolbar`, the composer rendered as a `[data-field]` row with a
  bottom hairline, and the margin written from a storage that answers
  `modifiedTimes()`.
* `format-relative-time.test.ts` covers every branch, including the two
  cross-year cases.
* `type-scale-probe`, `shape-probe`, `icon-style-probe`, `count-style-probe`,
  `hit-target-probe` and `content-surface-probe` all cover `/notes`.
