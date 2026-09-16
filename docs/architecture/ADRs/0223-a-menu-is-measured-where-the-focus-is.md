# ADR-0223: A Menu Is Measured Where the Focus Is

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the sweep `ADR-0221` implies for the rule
  `docs/design-system.md` §8 already states: *"Menus: `Escape` closes and returns
  focus to the trigger, arrow keys move between items, `Tab` leaves."*)
* **Scope**: `scripts/menu-keys-probe.mjs`, `docs/guides/ui-probes.md`,
  `docs/design-system.md` §8; `ADR-0034` (a card's controls), `ADR-0220`/
  `ADR-0222` (the same family: a keyboard promise is only real where it is
  pressed)

## Context

The design system states the rule for menus, and `OverflowMenu` implements it:
Escape closes and refocuses the trigger, `Tab` closes, `ArrowDown`/`ArrowUp` walk
the items. What had never happened is somebody **doing it in a window**. A rule
about focus cannot be judged from the component: the menu is drawn in a portal,
the focus ring moves through real elements, and "where the caret is afterwards"
is a fact about the document.

## Decision

### 1. The menus this application draws are opened and driven

`scripts/menu-keys-probe.mjs` builds a small workspace, opens the **packaged**
application, and asks three questions of each of three menus — the note page's
导出笔记, an entry card's 更多操作, and a task row's 更多：…:

1. `Escape` closes it, **and the trigger has the focus afterwards**;
2. `ArrowDown` moves focus **into** the menu;
3. `Tab` closes it rather than leaving it open behind the reader.

The menu's items are not the subject: what each command does is its own tests'.
This is about where the keyboard is.

### 2. The check has to be as strong as the rule

The first version of the probe pressed `Escape` straight from the trigger, where
the click had left focus — so "the trigger has focus afterwards" was true by
accident. **Measured**: with `triggerRef.current?.focus()` deleted from the
Escape handler, that version still passed; the sharpened version — walk **into**
the menu with `ArrowDown`, then press `Escape`, then look at the focus — failed by
name (`焦点没有回到触发它的那个按钮（落在「OrgDown本地优先的第二大脑洞察2条」上）`).
The rule is about the reader who has already walked into the list, so that is the
reader the probe follows.

## Consequences

* A menu that closes but drops focus on the body fails a probe by name, instead
  of costing a keyboard reader their place silently.
* The design system's menu rule now points at the probe that presses it, the way
  §7's focus-ring rule points at `focus-ring-probe.mjs`: the rule and the thing
  that checks it live beside each other.
* The lesson generalises (and is written down): a keyboard check that starts
  where the state already is checks nothing.

## Named, not hidden

* **Not the menu's contents.** Whether each row does what it says is the row's
  own command's business.
* **Not every menu.** The ones measured are the three a reader meets on the
  timeline, a note and the task list; the workbench's canvas menus open on a
  different gesture (a right-click on a card) and are not in this table. Adding
  one is a row here.
* **Not the arrow order.** That focus *enters* the menu is checked; where it
  wraps is not, and a wrap bug would be an off-by-one nobody has reported.

## Alternatives considered

* **Trust the component's code.** Rejected for the reason this whole family of
  rounds exists: the code says what it means to do, and only the window says what
  it did.
* **A jsdom test.** Rejected: jsdom has the elements but not the focus order, no
  portal layout, and no real `document.activeElement` after a click that the
  browser also moved — which is exactly the trap the first probe version fell
  into.
* **Only the Escape case.** Rejected: `Tab` leaving and `ArrowDown` entering are
  the other two halves of the same written rule, and they cost one press each.

## Compliance

* `scripts/menu-keys-probe.mjs` — nine measurements (three menus × three
  questions), all green on the packaged application.
* The mutation in §2 was measured twice: the weak check passed, the sharpened one
  failed by name; the code was restored and the probe is green again.
* `pnpm verify` stays the gate; the probe is listed in
  `docs/guides/ui-probes.md`.
