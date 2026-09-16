# ADR-0110: A Tab Goes Where It Was Dropped

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/open-documents`, `shared/components/layouts/Layout`,
  `app/AppRouter`); `F-OE-005` (AC-OE-005.1, AC-OE-005.6); `ADR-0089` (a tab is a note),
  `ADR-0109` (a pin is a promise); `docs/design-system.md` §7; `docs/research/references.md` R70

## Context

`AC-OE-005.1` asks for tabs to be reorderable by dragging, and `AC-OE-005.6` asks for the strip to
survive the commands that close tabs in a bunch. `ADR-0109` implemented the pin's promise and named
both of these as the automatic paths it was protecting — "Close Others" and "Close All" did not
exist yet, and the only orders the strip knew were *the order the notes were opened in* and *the
order they were pinned in*.

The reference writes both down in one sentence each. About the automatic paths: pinned tabs "**do
not close when using editor tab commands such as Close Others or Close All**" (R70). About the
gesture: "You can pin and unpin editors by **dragging and dropping their tabs between the two
rows**" (R70).

## Decision

### 1. A drop says where the tab goes; the group it lands in says what that means

Dragging a tab onto the pinned head of the strip **pins** it, and dragging it out of that group
**unpins** it. The divider between the groups is the line a tab crosses, which is what makes the
line worth drawing: without this, the divider would be decoration and one gesture would have two
meanings depending on which half of the strip it happened in.

The model is `moveTab(documents, pinned, from, drop)` returning **both** lists, because a drop can
change both.

### 2. What is open is every tab, in the order they are drawn

`documents.tabs` holds the whole open list in the drawn order, and `pinned` is the head of that
order; `tabOrder` derives the drawing from the two. Writing it as "the open list minus the pinned
ones" was the first version of this change and it was wrong in a way worth recording: a drop into
the pinned group **closed** the favourites, because the strip draws what is open and the pinned
notes had stopped being open. A pinned note is still open; it is drawn first.

Because both lists are recorded in the order they are drawn, and a drag is somebody putting the
notes in an order, the rule "the order the reader leaves the strip in is the order" holds for the
favourites and for the rest.

### 3. The indicator is a line on the half of the tab the pointer is on

While a drag is in flight, the tab under the pointer draws a 2px `brand-primary` line on its left or
right edge, depending on which half the pointer is in; the dragged tab is drawn at half opacity; and
at rest there is no line at all. The gesture therefore says its answer before it is finished, which
is what makes a half-tab-wide target reasonable.

The payload of the drag is the tab's slug, written as `text/plain`; the drop reads it from the
strip's own state, so a drag that started somewhere else (a file, a link, a selection) is not a tab
move and is left alone.

### 4. Everything a pointer can do here, the palette can do too

A `×`, a pin button and a drag are three pointer gestures on a strip that a keyboard-only reader
would otherwise be locked out of, so the same decisions are commands (`F-OE-002`):

* 「固定或取消固定当前笔记」 — what the tab's pin button does;
* 「关闭其他标签」/「关闭全部标签」 — the two automatic paths, with the pin rule (§5);
* 「把这个标签往前移」/「把这个标签往后移」 — one place along the drawn order, which is the same
  `moveTab` a drag uses (`nudgeDrop`), including the crossing of the divider. There is no chord:
  the strip has no free ones, and rearranging a strip is not the thing a hand reaches for mid-
  sentence.

### 5. Closing in a bunch keeps the promise the pin made

* **Close others** keeps the tab in front and every pinned note, and closes the rest — which is what
  "the clutter" means to somebody asking for it (R70).
* **Close all** closes every unpinned tab. The tab in front keeps the address if it survived;
  otherwise the first pinned note takes it, and a strip with nothing pinned empties and lands on the
  notes list, exactly as closing the last tab by hand does.
* A `×` still closes a pinned tab: `ADR-0109` §3 draws the line between the automatic paths and the
  reader's own hand, and this ADR does not move it.

The landing rule itself — "the tab that came forward takes the address; nothing open shows the
documents" — moved into `features/open-documents/hooks/use-tab-landing.ts`, because three acts now
close tabs and a window that landed somewhere different depending on which one was used would be
three windows.

## Consequences

* `AC-OE-005.1`'s last clause (drag-reorder) and `AC-OE-005.6`'s close-others clause hold, and
  `ADR-0109`'s still-open list loses two entries.
* A drag can pin and unpin, so the pin list and the open list are written together; a pin that would
  make nine falls out from the far end, which is the rule pinning from the note page already
  follows.
* Measured on the running application (`docs/guides/ui-probes.md`, the `demo` dataset): dragging
  周回顾 to the head of a three-tab strip reorders it to `周回顾 开始之前 间隔重复`; with 开始之前
  pinned, dragging 间隔重复 onto its right half leaves the strip `开始之前 间隔重复 周回顾` with
  **two** pins (the drop pinned it); 「关闭其他标签」 leaves `开始之前 周回顾` (the pin and the tab
  in front) and does not move the address; 「关闭全部标签」 leaves the pinned 开始之前 and moves the
  address to it; with nothing pinned it lands on `/notes` with the strip gone.
* **Still open, and named**: `AC-OE-005.1`'s other halves — a context menu on a tab, dragging a tab
  *out* of the window or onto a pane's edge (that is `AC-OE-005.2`'s split view, which does not
  exist yet), and the "recently closed documents" row in the switcher.

## Alternatives considered

* **Reorder within the group only.** The divider would then be decoration, and pinning would stay a
  button-only act; the reference's own sentence is about moving tabs *between* the groups (R70), so
  the smaller rule would have been a smaller promise than the one we are keeping.
* **Drag by a grip rather than by the tab.** A grip is a fourth control on a 12rem-wide tab, and the
  convention for a row of tabs is that the whole tab is what moves.
* **Draw an insertion line the full height of the strip.** It read as a divider between groups
  rather than as a caret for one tab, and the group boundary is the only full-height line this strip
  should have.
* **Give the nudges chords.** Every plausible one is taken (`Mod+Alt+←/→` walks the tabs,
  `Mod+1…9` is not implemented, `Mod+Shift+…` is the palette and the shell's chords), and a
  keyboard-user rearranging tabs is a deliberate act that the palette answers.
* **Make "Close All" close the pinned tabs too, and let the pin only protect "Close Others".** The
  reference names both commands in the same sentence (R70), and a pin that a "close everything"
  command ignores is a pin that has to be re-made after every tidy-up.

## Compliance

* `apps/web/src/features/open-documents/model/open-documents.test.ts` — a drop puts the tab on the
  side of the target it was dropped on and keeps the rest in order; the group a tab lands in decides
  whether it is pinned, with every tab **still open**; the pinned list is recorded in the order the
  reader left the strip in; a ninth pin drops the oldest rather than the new one; a drop that means
  nothing returns the same objects; the nudge stops at either end; close-others keeps the front tab
  and the pins; close-all follows a pinned note forward (or empties); nothing pinned → an empty
  strip.
* `apps/web/src/features/open-documents/components/DocumentTabs.test.tsx` — a drag reports
  `{slug, after}` from the half of the tab the pointer is on, and the indicator is drawn on that
  side; nothing is drawn at rest; the `×` reports the tab that came forward.
* `apps/web/src/app/App.test.tsx` — three notes, one pinned: 「关闭其他标签」 from the palette leaves
  the pinned note and the tab in front, and the address does not move.
* `apps/web/src/features/open-documents/store/OpenDocumentsProvider.test.tsx` — the two orders are
  written to the settings file as the state changes.
* Measured on the running application (`docs/guides/ui-probes.md`): the numbers quoted in
  Consequences, the drop indicator screenshotted mid-drag (a 2px `brand-primary` line on the
  target's near edge), and the keyboard path run through the palette.
* `pnpm verify` — the whole gate.
