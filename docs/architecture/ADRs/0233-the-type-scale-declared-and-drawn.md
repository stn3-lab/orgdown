# ADR-0233: The Type Scale, Declared and Drawn

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the last unmeasured table in the design
  system: §4's sizes, and the tokens file they come from)
* **Scope**: `scripts/type-scale-probe.mjs`,
  `packages/design-tokens/src/tokens.css` (two dead tokens removed),
  `docs/design-system.md` §4, `docs/guides/ui-probes.md`

## Context

§4 states the scale as a table, and the values live in
`packages/design-tokens/src/tokens.css`. Two things can go wrong between the file
and the screen, and **both are silent**:

1. **a declared token that reaches nothing.** Tailwind v4 emits a utility — and
   the CSS variable behind it — only when the class is *used in the source*. A
   token nobody uses therefore generates no CSS at all, and a component that
   reaches for it gets the inherited body size instead. **Measured**: the sample
   element for `text-h2-m` computed to `16/24` (the browser's default) while the
   file said `20/25`. Two tokens were in that state — `--text-h2-m` and
   `--text-h3-m`, referenced nowhere in the repository and emitted nowhere — and
   are now **gone**. A value no build contains is a trap for whoever reaches for
   it next; the mobile heading scale is an idea the interface has not built, and
   it can come back with the usage that makes it real.
2. **a size that is not in the scale.** `text-[16px]`, or a Tailwind default
   (`text-sm` is 14/20), renders text at a pair the design system never named and
   looks fine while doing it.

## Decision

### 1. Two dead tokens are removed

`--text-h2-m` / `--text-h3-m` (with their line heights). The eight remaining
tokens are all used, emitted, and effective:

| Token | Pair |
| :--- | :--- |
| `text-h1-m` | 28/34 |
| `text-h1-d` | 34/41 |
| `text-h2-d` | 22/28 |
| `text-h3-d` | 20/25 |
| `text-body` | 17/26 |
| `text-content` | 17/26 (an alias of `text-body`, and the one a workspace may scale) |
| `text-small` | 15/22 |
| `text-label` | 13/18 |

### 2. The probe goes from the file to the pixels

`scripts/type-scale-probe.mjs`:

1. reads the **declared** names out of `packages/design-tokens/src/tokens.css`
   (following a `var(…)` alias one level, which is how `text-content` is written);
2. asks the page what each one computes to — a sample element per token — and
   requires the two to agree. A token the build never emitted lands on the body
   default and fails by name, with the reason in the message;
3. walks the six screens and requires every **leaf** text element to render at one
   of the effective pairs, printing the distribution.

The effective pairs come from the page rather than the file, so a workspace that
scales its reading text (`ADR-0059`) keeps passing.

### 3. Both halves are falsifiable

**Measured**:

* putting `--text-h2-m: 20px` back fails the first check with
  「✗ text-h2-m 声明 20/25，实际 16/24 （16/24 是浏览器默认：这个 token 没有被任何
  地方用到，Tailwind 因此根本没生成它）」;
* giving one element `text-[16px]` fails the second with
  「✗ /review 16/24 「09:40」 …」.

## Consequences

* The scale is now held in both directions: what the file declares exists on
  screen, and what is on screen is in the file.
* Measured across the six screens: **13/18×228 · 15/22×126 · 17/26×52 · 28/34×10 ·
  20/25×7 · 34/41×5** — 428 pieces of text, none outside the scale.
* The next person who adds a size token without using it is told why nothing
  happened, instead of discovering it in a screenshot months later.

## Named, not hidden

* **Not a claim about the `-m`/`-d` idea.** The app draws one scale at every width;
  the mobile/desktop split that the two removed tokens implied is not built. If a
  narrow shell ever wants its own heading sizes, that is a design decision that
  comes with the usage.
* **Not every element.** The probe measures **leaves** — the elements whose own
  text is drawn. A container that inherits the body size while its children carry
  tokens is not text a reader sees at that size, and the first version of this
  measurement was fooled by exactly that.
* **Not colour or weight.** Only size and line height are in §4's table.

## Alternatives considered

* **Keep the two tokens and make them real** (for example with a `@source inline`
  directive). Rejected for now: nothing needs them, and a scale is easier to trust
  when every entry has something drawing it. `ADR-0233` is where the reasoning
  lives, so re-adding them is a decision rather than a guess.
* **Compare against the file's table for the leaf check too.** Rejected: the
  reading size in `text-content` is a workspace setting, so the page is the only
  honest source for "what is drawn".
* **A jsdom test.** It has no computed cascade from Tailwind's generated CSS,
  which is precisely where the trap lives.

## Compliance

* `scripts/type-scale-probe.mjs` — eight declared tokens effective, and 428 pieces
  of text on the six screens all inside the scale.
* Both mutations above were measured and reverted.
* `pnpm verify` stays the gate; the probe is listed in `docs/guides/ui-probes.md`.
