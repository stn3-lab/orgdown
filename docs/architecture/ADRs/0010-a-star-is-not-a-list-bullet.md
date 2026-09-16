# ADR-0010: A Star Is Not a List Bullet

* **Status**: Accepted
* **Date**: 2026-09-13
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-core` (task extraction, list continuation, the
  line tokenizer), `apps/web` (checkbox rendering)
* **Source**: the `orgdown-vscode` extension's ADR-006 and its
  `F02-lists/16-not-a-list-star-bullet.org` fixture

## Context

Org Mode accepts `*`, `-` and `+` as the bullet of an unordered list item. It
also uses `*` — one or more, at column zero — as a headline marker. The two
readings collide on exactly the line a reader has to disambiguate:

```org
* [ ] buy milk
```

is a level-1 headline whose title begins with `[ ]`, not a task.

OrgDown's reader is line-based and its derived views are greedy: a checkbox line
becomes a task in `/tasks`, a `[ ]` token becomes an interactive box in the
reading surface, and Enter continues a list item. Left as-is, every one of those
treats a headline as a task — and the click that "toggles" it edits a heading.

This was already decided once, in the sibling `orgdown-vscode` project, as
ADR-006: *"The Orgdown VS Code extension will NOT support `*` as a bullet for
list items."* That project also keeps a fixture for it, and four more negative
list fixtures beside it.

## Decision

**`*` is not a bullet. `-`, `+` and ordered markers are.**

1. **Task recognition and toggling** accept `-`, `+`, `1.` and `1)` only
   (`CHECKBOX_LINE_PATTERN`).
2. **List continuation** repeats the same three marker forms and nothing else; a
   headline never continues into another headline.
3. **A checkbox is only a checkbox inside a list item.** `[ ]` in the middle of
   a sentence stays text, because the alternative is a control that rewrites
   somebody's prose when they click it.
4. The corpus ported from `orgdown-vscode` is part of the test suite, including
   its five negative fixtures, so the decision is enforced by data rather than
   by memory.

## Consequences

### Positive

* `* [ ] something` is a headline everywhere, so no view has to guess.
* A line that merely looks like a list — `-not a list`, `－ not a list`, `---`,
  `-[]` — is left alone, which the corpus now proves.
* The rule is written down once, with a fixture beside it, so the next reader
  does not have to rediscover why the pattern is narrower than the Org manual.

### Negative

* A file that uses `*` as a bullet — rare, and unusual even in Emacs — reads as
  a series of headlines here. The text is untouched; only the reading differs.
* One more place where OrgDown implements a deliberate subset, which is a thing
  to know rather than to be surprised by.

## Alternatives considered

* **Support `*` as a bullet, using column position to tell the two apart.**
  Rejected: column zero is exactly where both appear, so the rule would still be
  a guess, just a more expensive one.
* **Support it in task extraction only.** Rejected: the views would then
  disagree about what the same line is, which is the failure mode this ADR
  exists to remove.

## Compliance

* No pattern in `orgdown-core` may treat `*` as a list marker.
* The corpus tests must keep failing if that changes: every negative fixture in
  `F02-lists` is asserted to produce no task.
