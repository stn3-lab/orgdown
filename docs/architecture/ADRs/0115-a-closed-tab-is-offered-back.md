# ADR-0115: A Closed Tab Is Offered Back

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/open-documents`, `features/quick-switcher`, `app/AppRouter`,
  `shared/lib/settings/workspace-settings`); `F-OE-005` (AC-OE-005.5); `ADR-0089` (a tab is a note),
  `ADR-0109` (the workspace keeps a session), `ADR-0110` (closing in a bunch);
  `docs/research/references.md` R72

## Context

`AC-OE-005.5` asks the switcher to search and jump to "the documents that are open, the documents
that were closed recently, and the workspaces". `F-OE-005` has carried the middle one as *not done*
since the tab strip landed, with the note that it had to wait for tabs to exist — and they do now
(`ADR-0089`), so the reason is gone.

Two things make this more than a list. The first is that a **closed note is already searchable**: it
is a note like any other, so the switcher finds it by name whether or not anybody remembers closing
it. What is missing is not access, it is *the way back*: the reader who shut the wrong tab wants it
again the way every application gives it back, and they want the list to know which one that is.

The second is that the chord already exists outside our product. VS Code's own macOS shortcut
reference lists **`⇧⌘T` — "Reopen closed editor"** (R72), and every browser gives a closed tab back
the same way. A reader who has closed the wrong note by accident has already reached for that chord.

## Decision

### 1. The workspace remembers a short list of what was closed

`recentlyClosed` is a list of slugs in the workspace's configuration file, most recent first, at most
ten. It is the same kind of fact as `openTabs` and `pinnedNotes` — a session the workspace remembers
rather than content (`ADR-0002`) — so it is written the same way, seeded the same way, and read by the
same slug-list reader.

The list holds **notes that are not open**, and that invariant is kept at every door:

* closing a tab (by hand, by "close others", by "close all") puts the note at the front;
* reopening it, or arriving at it from anywhere else — a link, the switcher, the notes list — takes
  it off, because it is open again and the list is "what is *not* on screen";
* deleting a note forgets it, since a note that is gone cannot be reopened.

Closing a note twice moves it to the front rather than listing it twice: the list is "what I did
last", and the last thing anybody did is close it once.

### 2. The switcher offers them first, and says why each row is there

When nothing has been typed, the list is ordered **pinned, then just closed, then by the file's own
time** — three answers to "which of these did I mean", tiered rather than blended, because a pin is a
statement somebody made and a closed tab is a thing that just happened. With a query, a closed note
only breaks ties, for the reason `ADR-0112` gives about pins: a query is a question about names.

The row carries the mark (a small history glyph beside the pin), because a row is where the reader is
about to click and "why this is here" belongs on it — the same place the pin's own mark sits.

### 3. One chord gives the most recent one back

`Mod+Shift+T` reopens the head of the list, and the note **comes forward**: reopening is "give me
that note", which is the answer VS Code's chord gives too. The tab returns beside the ones that are
open, and the address follows it — the same rule as opening a note anywhere else, which is why the
command is two lines: `reopenClosed()`, then the address.

The chord is free in this application (`Mod+Shift+T` was unclaimed; the tab walkers use
`Mod+Alt+←/→`), and it is the one chord a reader already knows for this act.

## Consequences

* `AC-OE-005.5`'s middle clause holds: the switcher offers what is open, what was closed, and the
  command gives the last one back. Of the three things that clause names, only "workspaces" is still
  waiting — on multiple workspaces (`US-OE-005.3`), which does not exist.
* Measured on the running application (`docs/guides/ui-probes.md`, the `demo` dataset): with two
  notes open, closing the one behind the reader leaves the address where it was and writes
  `recentlyClosed: ["开始之前"]`; the switcher's empty list then reads `开始之前, 周回顾, 间隔重复`
  with one history mark; `⌘⇧T` restores the tab (`间隔重复, 开始之前`), moves the address to it, and
  empties the list.
* The list is capped at ten, so a session's worth of tidying cannot become a second notes list.
* **Still open, and named**: the switcher does not yet group its rows by these answers (a heading per
  tier), and a note closed *in another window* is not offered here — one window's list is what the
  workspace file holds, which is the same limitation `ADR-0109` records for tabs.

## Alternatives considered

* **A session-only list** (in memory, gone on reload). Simpler, and it loses the case that matters
  most: a note closed yesterday evening, wanted back in the morning. It is also the opposite of what
  the same file already does for the tabs themselves.
* **No list at all — the chord reopens the last closed tab from a one-slot memory.** That is what
  most browsers do for `⌘⇧T` (each press walks further back), and the *switcher* needs the list
  anyway, so one structure answers both.
* **Mark them in the list rather than in the switcher** (the notes list's rows). The notes list is
  where notes live, not where sessions do; a mark there would be a fact about this window's history
  in a page about the workspace's contents.
* **Order them before the pinned notes.** A pin is a decision somebody made about a note they work on
  every day; the note closed thirty seconds ago is a slip of the hand. The slip is answered by one
  chord, and the tier below the pins still puts it above everything else.
* **A persisted history with timestamps** ("closed 3 minutes ago"). It buys a second line of text on a
  row that exists to be clicked, and the list is short enough that its order is the timestamp.

## Compliance

* `apps/web/src/features/open-documents/model/open-documents.test.ts` — the note just closed goes to
  the front, closing one twice moves it rather than repeating it, the list is capped, and a note that
  is gone is forgotten (with the same list returned when there is nothing to forget).
* `apps/web/src/features/quick-switcher/model/quick-switcher.test.ts` — with nothing typed, pinned
  then just-closed then by file time; with a query, a closed note only breaks ties.
* `apps/web/src/features/quick-switcher/components/QuickSwitcher.test.tsx` — the rows carry the marks
  for pinned and just-closed, and an ordinary note carries none.
* `apps/web/src/features/open-documents/store/OpenDocumentsProvider.test.tsx` — closing records the
  note and writes it; reopening puts it back and clears the list; opening a note from anywhere else
  takes it off.
* `apps/web/src/app/App.test.tsx` — `⌘⇧T` gives back the note that was just closed, beside the one
  that stayed open, and the address follows it.
* `apps/web/src/shared/lib/settings/workspace-settings.test.ts` — the field round-trips through the
  configuration file and refuses anything that is not a list of names.
* Measured on the running application (`docs/guides/ui-probes.md`): the numbers in Consequences, and
  the switcher screenshotted with the mark on its first row.
* `pnpm verify` — the whole gate.
