# ADR-0296: Controls Explain Themselves; Copy Reports State

* **Status**: Accepted
* **Date**: 2026-11-01
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0279` (settings keep their panel and margin; the generic
  note under a section or row is removed)
* **Scope**: `apps/web/src/shared/components/layouts/PageFrame.tsx`,
  `apps/web/src/shared/components/settings/`,
  `apps/web/src/features/journal-settings/`,
  `apps/web/src/pages/{SettingsPage,JournalPage,NotePage,ClusterBoardPage}.tsx`,
  `apps/web/src/features/{universal-chat,quick-capture,plugins,clusters}/`,
  `docs/design-system.md`

## Context

The interface accumulated small explanatory paragraphs under page titles,
section headings and setting rows. Each sentence was individually reasonable,
but together they taught the reader how the interface worked, repeated what a
label already said, and made every sparse screen denser than its decisions.
Low-contrast helper text became the place where unclear controls were excused:
if a switch needed a paragraph, the switch had not finished its job.

The rule is not "remove every sentence". An empty workspace must say what can
come next, a failed operation must say what failed, and a consequence such as
browser-only storage must be visible before it costs somebody data.

## Decision

### 1. Generic explanation slots do not exist

Shared layout and settings components do not accept descriptive prose:

* `PageHeading` has a title and metadata, not a `description`.
* `SectionHead` and `SubSectionHead` name a group, not its tutorial.
* `SettingRow` has a `status`, not a `note`. A status is live feedback,
  validation failure, an error, or a consequence that has just occurred.

Removing the prop is stronger than asking authors to leave it empty. A component
without a prose slot cannot slowly regrow explanatory copy one call site at a
time.

### 2. A visible sentence must answer a state

Interface copy is allowed when it reports one of these:

* an empty state and the next available action;
* an error, refusal, permission problem or validation failure;
* the result of an action that has just completed;
* a consequence the reader must know before making an irreversible choice.

It is not allowed when it merely explains how a control works, repeats its
label, lists what a section contains, or teaches a file format. Those belong in
help, documentation or the control's own affordance.

### 3. Labels, values and controls carry meaning

Prefer a precise label, a stateful button, a formatted value, a placeholder or a
visible selection over a sentence underneath. A row says the decision; the
control shows the current answer and the available answers. If neither can make
the choice understandable, the interaction needs redesign rather than quieter
small print.

### 4. The rule applies at both densities

Phone and macOS/desktop share the same copy grammar. A narrow window may drop
metadata or move secondary actions into a menu, but it must not replace a clear
control with an explanatory paragraph. Conversely, desktop space is not a
reason to restore manual-style prose beside every setting.

## Consequences

* Settings become shorter and scan by label and value rather than by paragraph.
* The application has fewer "helpful" sentences, so unclear labels become more
  visible and must be fixed at the interaction level.
* Screens keep enough copy for accessibility and recovery: errors, empty states,
  operation results and consequential warnings remain.
* Existing tests that asserted an instructional sentence are rewritten to
  assert the state it reported, rather than preserving the old prose.

## Alternatives considered

* **Keep notes but shorten them.** Rejected: the slot still makes prose the
  default answer to every unclear control.
* **Move every explanation into tooltips.** Rejected: tooltips are unavailable
  to touch users and turn a visible decision into a discovery problem.
* **Remove all supporting text.** Rejected: errors, empty states and irreversible
  consequences need language.

## Compliance

* `PageHeading`, `SectionHead`, `SubSectionHead`, `SettingRow`, `ChoiceGroup`,
  `CheckboxField`, `StatGrid` and `StatCell` have no generic description, note,
  detail or hint slot.
* `rg -n "readonly (description|note|detail|hint|helper|subtitle)" apps/web/src
  --glob '*.tsx' --glob '*.ts'` finds domain data and live state, not copy slots
  on shared layout or settings primitives.
* `SettingsSurface.test.tsx` checks that agent failures report an error without
  rendering a setup tutorial.
* Search syntax is offered as selectable suggestions in the field, not printed
  as a filter manual below it. Chat verbs are tabs, not instructions encoded in
  a placeholder. Empty, error, result and consequence states still speak.
* `rg -n "试试 tag:|过滤：tag:|这些地方写到了|修好之后回到这里|来源是工作区里的原始文件" apps/web/src --glob '*.tsx'` finds no instructional page copy.
* `docs/design-system.md` §9 states the copy rule beside the rules for dates,
  counts and empty states.
