# ADR-0341: Interaction States Are Shared Recipes, Not Local Choices

* **Status**: Accepted
* **Date**: 2026-11-10
* **Deciders**: OrgDown product owner and maintainers
* **Scope**: interaction recipes, semantic motion and elevation tokens,
  ESLint, Storybook, the development state matrix and the browser probe

## Context

Interaction states had drifted independently across the application. Two
neighbouring rows could remember the pointer with different fills, a selected
row could keep secondary ink because its resting utility won the cascade, and
a pickable note card could acquire the work card's ambient shadow. None of
those failures is obvious in a single component: they become visible only when
the states are placed beside one another.

The interface needs one answer to five questions:

1. What does hover look like on chrome, navigation, outline rows, tabs and
   bounded choices?
2. What does selection look like without pretending to be focus?
3. Which elevations belong to pickable cards, the work card and overlays?
4. Which durations and easing belong to feedback, state settling and layout?
5. How does a future component prove that it follows the same answers?

## Decision

### 1. Shared recipes own standard interaction states

`apps/web/src/shared/components/ui/interaction.ts` owns the complete Tailwind
literals for chrome buttons, navigation rows, outline rows, document tabs,
bounded choices, pickable cards and layout motion. Each state is a complete,
mutually exclusive variant: the resting variant never contributes secondary ink
that a selected variant must override.

The literals stay complete in this module because Tailwind scans source
strings. A class assembled at a call site would render locally while remaining
invisible to the scanner. Repeated controls use the small semantic guards
`ChromeButton` and `ChoiceButton`; routing-sensitive roles use
`navRowClass()`, `documentTabClass()` and `outlineRowClass()`.

### 2. There is one generic hover fill

Every standard interaction role uses `bg-bg-ui-hover` under the pointer. Hover
ink may move from `text-secondary` to `text-primary`; it never moves to
`brand-primary`. Brand colour communicates action or status, not pointer
presence.

### 3. Selection is neutral and belongs to the object

Selected navigation rows, tabs and outline rows use the shared raised pill:
neutral fill, primary ink and `shadow-selected`. Bounded choices use the
neutral choice fill returned by `quietChoiceClass(true, true)` and
`shadow-choice-selected`; bordered objects use `ACTIVE_FILL_CLASS`.

No selected state adds an outer border or glow. Focus remains a separate,
keyboard-only signal. A selected recipe owns its primary ink as part of the
complete variant. `text-text-primary!` is a migration defect, not part of the
interaction grammar: needing it means a resting recipe and a selected recipe
were composed instead of selected between.

### 4. Elevation has dedicated owners

`PICKABLE_CARD_CLASS` and `RAIL_CARD_CLASS` use `shadow-card-hover` without
changing position. Card hover is colour and elevation only; no card translates
or scales under the pointer. `shadow-content` belongs to the work card and is
never a hover state. `shadow-floating` and `shadow-overlay` belong to controls
and surfaces that have left the page flow.

### 5. Motion has three semantic roles

Fast feedback uses `duration-fast` (`120ms`), card and other state settling use
`duration-standard` (`170ms`), and rail or dock layout uses `duration-layout`
(`200ms`). All three use `ease-standard`. Reduced motion compresses every one
of them to `0.01ms`.

### 6. The contract is executable

Four checks keep the recipes from becoming suggestions again:

* `eslint-rules/no-raw-interaction-style.mjs` rejects second hover surfaces,
  raw or locally applied selected shadows, `!important` ink overrides, local
  lifts, brand hover ink and arbitrary duration or easing;
* `InteractionStates.stories.tsx` shows the states together in Storybook;
* `StateProbe.tsx` mounts an off-screen matrix only in development when the
  address carries `?state-probe=1`, using the production recipes;
* `scripts/state-contract-probe.mjs` reads computed styles under a real pointer
  in light, dark and reduced-motion modes, comparing the matrix with CSS token
  reference elements.

The probe checks computed output rather than source strings. This is what
caught the selected-ink cascade defect that a visual comparison of class names
would have missed.

## Consequences

* Chrome, navigation, outlines, tabs and bounded choices now answer the
  pointer and selection with one state grammar.
* Complete variants remove cascade ambiguity: a selected control cannot inherit
  resting ink or require `!important`.
* A state change has one intended edit point: the recipe or one of the named
  `shadow-selected` / `shadow-choice-selected` elevation roles.
* Storybook shows the matrix, while the browser probe verifies that the matrix
  and the production recipes still compile to the same computed result.
* The probe adds a development-only DOM surface. It is absent from production
  builds and visually out of the viewport when enabled.
* Technical exceptions still exist where a platform or component boundary
  requires one; those exceptions must name the reason rather than silently
  inventing a second state.

## Alternatives considered

* **Keep component-local hover and selection utilities.** Rejected: nearby
  components drift, and the difference is hard to see until they share a row.
* **Enforce only through source-string linting.** Rejected: lint can catch a
  banned utility, but cannot prove that the cascade produces the intended
  computed fill, ink or shadow.
* **Use screenshot diffs as the contract.** Rejected: they are useful for
  composition, but they depend on rendering, fixture data and image tolerances,
  and do not state which semantic role failed.
* **Use one card elevation everywhere.** Rejected: it removes the distinction
  between a pickable object and the single work surface.
* **Keep the 150ms default and add local overrides.** Rejected: an unqualified
  default is how arbitrary durations return. The semantic token is the default.

## Compliance

* `apps/web/src/shared/components/ui/interaction.ts` owns the shared recipes.
* `packages/design-tokens/src/tokens.css` owns the semantic motion and
  elevation values.
* `eslint-rules/no-raw-interaction-style.mjs` and `eslint.config.js` enforce
  the recipe boundary.
* `apps/web/src/shared/components/ui/InteractionStates.stories.tsx` shows the
  states as one matrix.
* `apps/web/src/shared/components/ui/StateProbe.tsx` is the development-only
  computed-style matrix.
* `scripts/state-contract-probe.mjs` measures light, dark and reduced motion
  through real pointer input.
* `docs/design-system.md` §§5 and 7 describe the elevation, selection and motion
  rules in the same terms as the code.
