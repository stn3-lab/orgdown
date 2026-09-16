# ADR-0109: A Pin Is a Promise the Workspace Keeps

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/open-documents`, `features/quick-switcher`, `pages/HomePage`,
  `pages/NotesPage`, `pages/NotePage`, `app/AppRouter`, `app/providers/workspace-provider`,
  `shared/lib/settings/workspace-settings`); `F-OE-005` (US-OE-005.8, AC-OE-005.4/6); `ADR-0089`
  (a tab is a note), `ADR-0002` (the file is the truth), `ADR-0020` (a file's time comes from the
  carrier); `docs/design-system.md` §7; `docs/research/references.md` R70

## Context

`F-OE-005`'s US-OE-005.8 asks for a workspace to keep a few documents **pinned**: drawn at the head
of the tab strip with a mark of their own, kept open when other tabs are closed, and listed
somewhere the reader can see and manage — with `AC-OE-005.6` writing out the five halves of that
promise. What the strip has today is `ADR-0089`: a tab is a note, opening one is arriving at it,
twenty are kept and the oldest is evicted when a twenty-first arrives.

VS Code writes the same feature down in four sentences, and they are the shape of this ADR: pinned
tabs "**always appear first before non-pinned tabs**", "**do not scroll out of view**", "**do not
close when using editor tab commands such as Close Others or Close All**", and "**do not close even
when you exceed a set limit of opened editors**" (R70). Its pin control is the pin icon on the tab
itself, and the same icon unpins it.

Reaching for that promise turned up a **defect that was already shipped**: the resume `ADR-0089`
had promised — "closing the laptop and opening it again resumes what was open" (`AC-OE-005.4`) —
had never worked in the running application. Measured (`docs/guides/ui-probes.md`, the `demo`
dataset): open two notes, load the start address, and the window lands on the timeline with nothing
open. The cause is ordering, not logic:

* the workspace carrier is chosen asynchronously and its configuration is read **one tick after
  that** (`ADR-0002`), but `status` said `indexeddb` as soon as the carrier was picked;
* `OpenDocumentsProvider` seeded its state **on mount**, from settings that were still the defaults;
* the writer then recorded that empty list as the window's state, over the file's own.

So the file was being told to forget. The same defect silently swallowed `pinnedNotes` the moment it
was added, which is how it was found: pinning a note and reloading lost the pin.

## Decision

### 1. A pin belongs to the note in this workspace, not to a tab

`pinnedNotes` is a list of slugs in the workspace's configuration file, in the order they were
pinned. The strip draws those notes **first**, in that order, then the rest in the order they were
opened, with a hairline between the two groups; the note that is pinned is drawn with its pin
pushed in `brand-primary`, and the control that pins one is the pin icon on the tab itself — the
same icon names the two acts (「固定」/「取消固定」) and carries `aria-pressed`.

Pinning a note, closing it and opening it again therefore puts it back at the head of the strip
rather than at the end, and the pin is not lost when the tab is: the list is a fact about the
workspace, which is what makes it a favourite rather than a tab flag. The name is the note's name
everywhere else in the application (`ADR-0049`), so the list is slugs.

Two orders rather than one sort: "which of my favourites is where" is something the reader chose and
can re-make, and "which of the rest did I open last" is a fact about the session.

### 2. A pinned tab is not the one that is evicted

The twenty-tab limit keeps the strip a strip (`ADR-0089`); eviction now looks for the oldest tab
that is **neither the new one nor a pin**. The note just opened is never the one that goes — it is
the one being worked on — and a pin is a promise that the note stays where the reader put it (R70:
they "do not close even when you exceed a set limit of opened editors").

With **every** tab pinned there is nothing left to give, so the oldest one goes: a strip that grows
without a limit is a scrollbar, and a promise the application cannot keep is worse than a rule it
states. Eight notes may be pinned (`MAX_PINNED_NOTES`), and the ninth falls off the far end rather
than being refused, because the note just pinned is the one being worked on.

### 3. An explicit close still closes, and a rename or a delete takes the pin with it

The strip's `×` closes a pinned tab exactly as it closes any other. What §2 protects is the
*automatic* paths — the limit, and any future "close others"/"close all" — not the reader's own
hand: a tab that cannot be closed is a trap for somebody driving the keyboard, and VS Code's
sentence is about commands such as Close Others rather than about the reader (R70).

The two acts that change a note's name change both lists, in one place each: deleting a note closes
its tab and drops its pin (`forget`), renaming one moves the tab and the pin to the new name
(`rename`). A favourite that opens nothing is the one thing a favourite list must not hold, and a
tab left pointing at an old slug is a tab that opens a note which is not there.

### 4. The list is visible in three places, and managed where notes are

* the **tab strip**, for the notes that are open (above);
* the **notes list**, grouped under 「固定」 above the ordinary rows, in pin order — this is the
  workspace's favourite list, which is what `AC-OE-005.6` asks to be able to see and manage. Each
  row in the group carries the way out of it (「取消固定」), in the list layout as a button beside
  the row and in the feed layout as a control over the card's cover; a pinned name whose note is not
  in the workspace is dropped rather than drawn as a hole;
* the **quick switcher**, where pinned notes lead the list when nothing has been typed and break a
  tie otherwise. A pin never outranks a better *match*: a query is a question about names, and
  answering it with a favourite that barely matches answers a different question.

### 5. The workspace is readable only when its configuration is

`status` stays `resolving` until the configuration has been read as well as the carrier chosen, so
"the workspace is readable" is one fact rather than two moments. On top of that:

* `OpenDocumentsProvider` adopts the file's list **during the render that first sees a resolved
  workspace**, not in an effect, because an effect runs after the writer has already recorded the
  empty state — the defect above. Anything opened while the carrier was still being read is **joined
  to** the file's list rather than replacing it, and stays in front;
* the writer compares the state against **the file** rather than against "what I last wrote", so a
  window that was handed a note while it was still reading records that note without a rule about
  first runs;
* the start address hands the note back: `HomePage` — the one address that means "wherever I was" —
  decides **during its render** whether to give back the note that was in front, instead of an
  effect racing the timeline hand-over. An address with a query string (`/?entry=…`) names
  something, so it is handed on as before.

## Consequences

* `AC-OE-005.4` now holds in the running application for the first time: open two notes, load the
  start address, and the window returns to the note that was in front, with both tabs on screen.
* A pinned note survives a reload, a restart, and a twenty-first document; the notes list shows it
  under 「固定」, and the switcher offers it first.
* The `resolving` state lasts one read longer. Every surface that waits for it (`HomePage`'s "正在
  读取…", the notes list's "nothing is read while the carrier is provisional") simply waits a tick
  more, and no page can now draw the defaults and act on them.
* **Still open, and named**: `AC-OE-005.6`'s "close others"/"close all" commands do not exist yet, so
  the rule §2 protects is exercised by the limit and by the two commands' absence is recorded in
  `F-OE-005`. So is pinning from a context menu: the pin icon on the tab and the note's own header
  are the two ways in, and both are visible without a right-click.
* Also still open: tab drag-reordering (`AC-OE-005.1`), which is the other half of "the order is
  mine".

## Alternatives considered

* **Keep pinning as a tab flag** (`pinnedTabs` beside `openTabs`). Simpler by one list, and wrong
  in the way that matters: closing a pinned tab would forget it, so the "favourites" the AC asks to
  be able to come back to would not exist. Two lists that can disagree about one note is the cost of
  not doing it, and the pin alone decides both.
* **Draw pinned tabs on a separate row** (VS Code ships this as an option, R70). A second row of
  chrome above the strip for at most eight names is more furniture than the promise needs, and the
  strip is a row of names rather than of icons.
* **Shrink a pinned tab to an icon or its first letter** (VS Code's `pinnedTabSizing`, R70). The
  first letter of a note called 读书笔记 is not a name: the note's own title is what a reader
  recognises, and a tab strip that has to be hovered to be read is a row of riddles.
* **Make a pinned tab unclosable.** Rejected in §3: with a keyboard only, a tab that cannot be shut
  is a trap, and the promise the reference writes down is about the automatic paths.
* **Seed the state from the settings on every change** (`useEffect` on `settings`). It would fix the
  resume defect as well, and it makes the file and the screen fight: a write from the strip would
  come back as a settings change and re-seed the state the strip is drawing from.
* **Wait for the workspace in `App` and mount the provider afterwards.** The window would lose
  anything opened in the millisecond before the carrier resolved, and the provider would have two
  lifetimes instead of one.

## Compliance

* `apps/web/src/features/open-documents/model/open-documents.test.ts` — pinning keeps the order
  pins were made in and is idempotent; the ninth pin falls off the end rather than being refused;
  unpinning a note that is not pinned returns the same list; a rename moves a pin; the strip draws
  pinned notes first and a pinned note that is not open is not drawn; a full strip evicts an
  unpinned tab before a pinned one and gives up the oldest when every tab is pinned; a renamed tab
  keeps its place and its front.
* `apps/web/src/features/open-documents/store/OpenDocumentsProvider.test.tsx` — the file's list is
  adopted when the workspace becomes readable and **is not written back**; a note opened while the
  carrier was still being read is joined to it, stays in front, and *is* written; opening and
  pinning each write their own field.
* `apps/web/src/features/open-documents/components/DocumentTabs.test.tsx` — the strip draws
  `丙 甲 乙` for tabs `甲 乙 丙` with `丙 甲` pinned and says where the group ends; a tab's pin is
  `aria-pressed` and toggles.
* `apps/web/src/pages/HomePage.test.tsx` — the start address gives back the note that was in front,
  and a named request (`?entry=…`) still goes to the timeline.
* `apps/web/src/pages/NotesPage.test.tsx` — the 「固定」 group holds a pinned note above the rest
  with a way out of the group in both layouts, a note that is not pinned wears no such control, and
  a pin whose note is gone leaves no empty group.
* `apps/web/src/pages/NotePage.test.tsx` — the header pins and unpins, and renaming or deleting the
  note carries the tab and the pin with it.
* Measured on the running application (`docs/guides/ui-probes.md`, the `demo` dataset): pinning
  间隔重复 and reloading keeps the pin; the strip reads `[📌 间隔重复 ×] | [周回顾 ×]` with exactly
  one pressed pin; `/notes` shows 「固定 1」 with 间隔重复 above 周回顾 and 开始之前; loading the start
  address returns to `/notes/间隔重复` with both tabs, where it used to land on `/timeline` with
  nothing open. `workspace-settings.test.ts` covers the field's round trip through the file.
* `pnpm verify` — the whole gate.
