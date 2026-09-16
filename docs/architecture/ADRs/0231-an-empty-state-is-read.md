# ADR-0231: An Empty State Is Read

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the third and last rule of §9, measured the
  same way as the other two: one sentence was drawn a level too quiet)
* **Scope**: `apps/web/src/pages/NotesPage.tsx`,
  `scripts/empty-state-probe.mjs`, `docs/guides/ui-probes.md`,
  `docs/design-system.md` §9; `ADR-0181` (the first visit is a state),
  `scripts/first-visit-probe.mjs` (the half about content)

## Context

§9's third rule:

> **Empty states** say what to do next, in `text-secondary`, in one line.

The first half is already held: `first-visit-probe.mjs` opens the application on
an empty workspace and fails when a page has nothing to read or nothing to press
(`ADR-0181`). What had never been measured is the **level**. The interface has
three levels of text, and "one level quieter than the others" is a mistake that
looks like taste rather than a bug:

* `/` used `text-secondary`;
* `/tasks`, `/review`, `/insights` used `text-secondary`;
* `/notes` used **`text-text-disabled`** — the level §9 reserves for what is not
  meant to be read, a sentence the whole page exists to say on the day the
  workspace is new.

Five screens write such a sentence; four of them agree with the rule.

## Decision

### 1. The notes page's empty state is read

`还没有笔记。写个标题回车就能开始…` is `text-small text-text-secondary`, like its
four siblings. Nothing about the sentence changed.

### 2. The probe runs where an empty state exists at all

`scripts/empty-state-probe.mjs` runs through `ui-probe.mjs` **without `--seed`**,
because an empty workspace is the only place an empty state exists. It finds the
sentences the way a reader does — they begin 「还没有」 — and requires of each:

* the colour is the `text-secondary` token: the probe creates a sample element
  with that class and compares computed colours, so the expected value comes from
  the theme rather than from a colour written into the probe;
* it is **one line** at a desk width (`getBoundingClientRect().height` against
  the element's own line height).

Every screen prints what it measured, including the one that has no such
sentence, so a screen that quietly stops writing one is visible rather than
passing.

### 3. Falsifiable by one level of quiet

**Measured**: putting the notes page's sentence back to `text-text-disabled` makes
the probe fail with
「/notes：空状态「还没有笔记。…」用的是 rgba(235, 235, 245, 0.3)，而 §9 说用
text-secondary（rgba(235, 235, 245, 0.6)）。」 Restoring it is green again — five
sentences, one line each.

## Consequences

* §9's three rules about words are now all measured: dates by
  `spoken-dates-probe.mjs` (`ADR-0229`), counts by `count-style-probe.mjs`
  (`ADR-0230`), and empty states here.
* The next screen that writes 「还没有…」 gets its level checked by name.
* The colour comparison is read from the theme, so the probe keeps working when
  the tokens change (which is the point of tokens).

## Named, not hidden

* **Not the content of an empty state.** "Says what to do next" is
  `first-visit-probe.mjs`'s half (`ADR-0181`): it fails when a page has nothing
  to press. This probe would pass a page whose sentence was unhelpful as long as
  it was legible.
* **Not the narrow case.** "One line" is measured at 1280×900. Whether the same
  sentence wraps at 320px is the responsive shell's business
  (`G1`/`ADR-0142`/`ADR-0178`), and the same sentence is allowed to take two
  lines in a phone-sized window.
* **Not every quiet sentence.** The probe follows the interface's own phrasing
  (「还没有」); a screen that writes its empty state some other way is not
  measured, which is stated here rather than implied to be covered.

## Alternatives considered

* **Leave it: 0.3 alpha is still legible.** Rejected: §9 states a level, four of
  the five screens follow it, and "slightly quieter" is exactly the kind of
  difference no reviewer can argue about — which is why the rule exists.
* **Assert against a hard-coded colour.** Rejected: the theme is the source of
  the value (design-system §1), and a probe that spells a colour would break on
  the next theme edit while the interface stayed correct.
* **Skip the "one line" half.** Rejected: it costs one comparison and it is half
  the rule.

## Compliance

* `NotesPage`'s empty state uses `text-secondary`.
* `scripts/empty-state-probe.mjs` — five sentences across the six screens, each
  one line and in `text-secondary`; `/calendar` reported as having none.
* The mutation in §3 was measured and reverted.
* `pnpm verify` stays the gate; the probe is listed in `docs/guides/ui-probes.md`.
