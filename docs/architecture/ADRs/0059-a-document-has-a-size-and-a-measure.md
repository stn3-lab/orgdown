# ADR-0059: A Document Has a Size and a Measure

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/design-tokens/src/tokens.css` (`--text-content`),
  `apps/web/src/app/styles/index.css`, `apps/web/src/shared/lib/settings/{reading-width,text-size}.ts`,
  `shared/lib/settings/workspace-settings.ts`, `app/providers/workspace-provider.tsx`,
  `features/journal-settings/JournalSettingsDialog.tsx`, `shared/components/OrgText.tsx`,
  `features/org-editor/model/editor-extensions.ts`, `pages/{NotePage,JournalPage}.tsx`;
  `F-OE-003`, `F-OE-004`; `ADR-0055` (one text face), `ADR-0057`/`ADR-0058` (what a document draws),
  `docs/design-system.md` §4–§5; R47 (Obsidian: `--font-text-size` is "Editor font size. Defined by
  the user under Appearance settings")

## Context

The application had exactly one measure and one size for a document, and neither was a decision
anybody had made:

* the column was `max-w-3xl` — 48rem — copied into six page containers, so "how wide is a note"
  was a Tailwind class somebody typed once;
* the text was `text-body` (17/26) on the reading surface and `var(--text-body)` in the editor
  (`ADR-0055` had just made those agree), with no way to make either of them bigger.

Obsidian treats both as reader settings, and its developer documentation says so plainly: the
variable "`--font-text-size` … Editor font size. **Defined by the user under Appearance
settings**" (R47), with the interface on a separate, fixed scale (`--font-ui-*`). Its Appearance
settings offer a font size and a "Readable line length" toggle for the same reason: how large the
text is and how long a line may be are properties of the reader, not of the window.

## Decision

### 1. One lever for the document's size, and it is not the interface's

`--text-content` joins the token file as the size of **a document** — starting equal to
`--text-body` — and the two surfaces that show one read it: the reading surface (`OrgText`'s root,
which gained `text-content`) and the editor (`.cm-content`'s `font-size`). The workspace setting
has three steps (小 / 默认 / 大 → 16/24, 17/26, 19/29) applied as `data-text-size` on the document
element.

The interface keeps `text-body`, so "make the text bigger" does not enlarge every dialog, list row
and button with it. `--text-small` — code blocks, table cells, secondary prose — moves with the
document, because a code block that stayed 15px under 19px prose would be a different document
than the one being written. `--text-label` — timestamps, counts, property keys — does not move: it
is metadata, not prose.

### 2. One lever for the measure, and only documents read it

`--app-measure` (48rem by default, the width `docs/design-system.md` §5 already stated) is set as
`data-reading-width` in three steps: 窄 40rem / 默认 48rem / 宽 64rem. The note page and the
timeline column take their width from it.

A page that is not a document keeps its own width on purpose: the notes page in grid layout is a
wall of cards and the tasks page in board layout is a board — neither is prose, and capping them
at a reading measure would be a different feature (`F-OE-005`, `F-TPM-003`).

### 3. The setting is applied where the appearance is applied

`applyTextSize` and `applyReadingWidth` set attributes on the document element from the workspace
provider, beside `applyAppearance`. The setting travels with the workspace, because it is a
reading habit and habits travel with the notes; the attributes are the only interface between the
settings and the styles, and no surface subscribes to anything in order to be the right size.

## Consequences

* A reader can make a note larger and narrower without touching the interface they navigate with —
  and a writer gets the same size in the editor, because both read one variable.
* The measure stopped being a class repeated in six places. A surface that shows a document now
  says so (`max-w-[var(--app-measure)]`), and the two that do not were left alone deliberately.
* Two settings expectations and the editor's theme test changed, which is the signature of a
  behaviour change: the parsed settings object has two more fields, and the editor's font size is
  the document's.
* The heading scale (`ADR-0057`) is relative (`em`), so headings grow with the text. That is one
  reason the token work of the previous slices pays for itself here instead of needing a second
  pass through every size in the interface.
* A device-specific size — Obsidian's zoom, or "this screen is far away" — is not this setting: it
  travels with the workspace on purpose. If that turns out to be wrong, it is a second decision
  about device-versus-workspace state rather than a change to this one.

## Alternatives considered

* **Scale `--text-body` itself.** One variable, and it would enlarge every dialog input, list row
  and the chat box along with the notes. Obsidian separates `--font-text-*` from `--font-ui-*` for
  exactly this reason (R47).
* **A pixel value the user types.** Precise and unbounded; three named steps are what a person can
  choose without thinking about pixels, and what a dialog can draw as one row.
* **A boolean "readable line length"** (Obsidian's own toggle). Faithful to the reference, and it
  answers "do you want a cap" when the real question is "how wide" — comfortable and wide are both
  capped, and people disagree about which one they want.
* **Per-page overrides.** The timeline is read differently from a note, and two places to set one
  measure is how a document ends up in two widths.
* **Scale the root font size, so everything grows.** Simple, and it breaks every spacing decision
  made in `rem`, which is most of them.

## Compliance

* `apps/web/src/shared/lib/settings/{text-size,reading-width}.test.ts` — three steps each, the
  defaults (default / comfortable), what is and is not a valid stored value, and the attribute the
  styles read.
* `apps/web/src/shared/lib/settings/workspace-settings.test.ts` — both fields round-trip through
  the settings file and fall back to their defaults.
* `apps/web/src/features/journal-settings/JournalSettingsDialog.test.tsx` — choosing 宽 and 大 in
  the real dialog sets `data-reading-width` and `data-text-size` on the document element.
* Measured in the running app with a probe (`docs/guides/ui-probes.md`), driving the real dialog:
  default is 17px in a 768px column; 宽 + 大 is 19px in 1024px in **both** the writing and the
  reading surface; 窄 + 小 is 16px in 640px.
* `pnpm verify` — the whole gate.
