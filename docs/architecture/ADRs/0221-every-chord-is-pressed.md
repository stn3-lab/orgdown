# ADR-0221: Every Chord the Application Advertises Is Pressed

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the sweep `ADR-0220` argued for: that
  record found an editor full of keys that did nothing, and the application
  registers its own chords the same way — a `shortcut` on a command, which
  nothing had ever pressed)
* **Scope**: `scripts/shortcut-probe.mjs`, `docs/guides/ui-probes.md`;
  `ADR-0220` (the class of failure), `F-OE-002` (commands and where they act),
  `ADR-0012` §7 (the shell owns the capture chords when the window is not
  focused)

## Context

Commands are registered with an id, a title, keywords and a `shortcut`, and the
registry shows all of that in the command palette. The `shortcut` is a **promise
the interface makes**: it is printed beside the command's name, so a reader who
sees `⌘K` beside 搜索工作区 will press it. Whether pressing it arrives anywhere
was, until this round, checked only by the parts of the application that happen
to be exercised by other tests.

`ADR-0220` is what the silence looks like when it goes unnoticed: an editor
where `PageDown`, `Ctrl+End`, word motion and word deletion did nothing at all,
through two rounds of measuring the editor. The application's own vocabulary is
registered the same way, so the same question has to be asked of it: does every
chord the registry advertises actually arrive?

## Decision

### 1. The advertised chords are pressed, in the packaged application

`scripts/shortcut-probe.mjs` builds a small workspace (one note, one journal
entry), opens the **packaged** application on it, and presses each chord from a
known page, checking the thing its own title promises:

| Chord | What it promises | What the probe checks |
| :--- | :--- | :--- |
| `⌘⇧P` | 命令面板 | the palette is up (`搜索命令`) |
| `⌘1` … `⌘6` | the six places | the address is that place |
| `⌘,` | 设置 | a dialog named 设置 |
| `⌘I` | 对话 | the chat panel |
| `⌘P` | 跳到笔记… | the switcher (`跳转到笔记`) |
| `⌘K` | 搜索工作区 | the search field has focus |
| `⌘⇧I` | 快速捕捉 | a dialog named 快速捕捉 |

Every case starts from a known page with nothing open, and closes what it opened:
these chords are about where a reader is, and a dialog left over from the
previous case would answer for them.

### 2. Two advertised chords are named as out of scope

`⌘⇧T` reopens a note closed **in this session**, which means the probe would have
to close one first — and closing is the tab strip's own act, with its own
behaviour (`AC-OE-005.5`). The undo chords (`⌘Z`, `⌘⇧Z`) are exercised by the
editor's tests, where the text they act on is. Both are written down here rather
than quietly left out of the table.

### 3. The probe is falsifiable by removing one registration

**Measured**: deleting `shortcut: 'Mod+K'` from the journal search command and
rebuilding the application makes the probe fail with
「⌘K 搜索工作区：按下去之后没有到达该到的地方」; putting the line back passes
twelve chords. A chord is a promise, and this is what a broken one looks like.

## Consequences

* A chord that stops being reachable — a command moved to a page that no longer
  registers it, a handler that swallows the key — fails a probe by name instead
  of meeting somebody who presses it.
* The probe is also the record of **which** chords exist: the table above is the
  set a reader can see in the palette, kept beside the thing that presses them.
* The shell's own capture chords (`ADR-0012` §7) are a different path — the
  window has to be unfocused for them to fire there — and stay measured by
  `scripts/capture-chord`-style probes rather than this one.

## Named, not hidden

* **Not a test of what a command does.** The probe checks that the chord arrives;
  what the command then does is the command's own tests
  (`AppRouter.test.tsx` and the pages' suites).
* **Not the palette's list.** That every command is *listed*, searchable and
  labelled is a separate surface, already covered by the palette's tests.
* **Not the Windows/Linux key names.** `Meta+…` is the macOS spelling; the
  registry's `Mod` maps to `Ctrl` elsewhere, which this machine cannot measure
  (`E11`).

## Alternatives considered

* **Trust the registry.** Rejected: a registration is a declaration, and the
  editor's silence showed how little that proves on its own.
* **A unit test over the registry.** Rejected: it can see that a command has a
  `shortcut`, not that the key reaches the command through the window's handler,
  the palette and the route.
* **A jsdom test that dispatches the chords.** Partly possible, and less
  convincing: the chords are about where the window *is*, and jsdom has no
  routes to arrive at.

## Compliance

* `scripts/shortcut-probe.mjs` — twelve chords, all green on the packaged
  application; each line prints what it checked.
* The mutation described in §3 was measured and reverted.
* `pnpm verify` stays the gate; the probe is listed in
  `docs/guides/ui-probes.md` beside the others that drive the packaged
  application.
