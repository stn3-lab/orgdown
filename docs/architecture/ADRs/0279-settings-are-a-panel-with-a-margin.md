# ADR-0279: Settings Are a Panel With a Margin

* **Status**: Accepted
* **Date**: 2026-10-28
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0266` (settings as a page — the page is unchanged; this
  record gives it a shape)
* **Scope**: `apps/web/src/pages/SettingsPage.tsx`,
  `apps/web/src/pages/SettingsPage.test.tsx`,
  `apps/web/src/features/journal-settings/SettingsSurface.tsx`,
  `apps/web/src/features/journal-settings/model/settings-sections.ts`,
  `docs/design-system.md`

## Context

Settings became a page in `ADR-0266` and stayed one long sheet in it: every
decision in the order it was written, with nothing saying where one subject ended
and the next began. Eight groups of controls, no names for them, and no way to
find one except scrolling until something looked familiar. Each group was also
drawn as its own rounded card holding full-width segmented controls and a
paragraph explaining itself, so the page read as a dashboard rather than as a
workspace's settings.

The prototype gives the page a margin of section names and **one panel beside
it** — the way a printed manual has a table of contents that also turns to the
page.

## Decision

### 1. The page is a panel and a margin

The body is one panel capped at 820px, because a settings control that spans a
1440px window is a line nobody can follow from label to value. The hairline
above it separates the panel from the page title.

The page takes the card's full width rather than a centred measure: the margin's
first name shares a left edge with the page's title, as a printed manual's
contents shares the edge of its own title page. A centred 1152px measure put the
margin 38px inside the title, which reads as a misalignment rather than as a
margin.

The page's head is drawn in two places because the shell's toolbar is one 46px
line (`ADR-0268`): the title and 完成 stay in the sticky toolbar, and the
workspace's name — the head's second line — sits under it in the body, 6px below
the strip. The prototype stacks both lines in a 92px head inside the card; at
the card's content frame the result is the same, with the hairline and the panel
starting 98px below the card's top edge against the prototype's 105px.

When the settings rail is visible, its contextual map is the margin; the page
does not draw a second 200px list beside the panel or reserve an empty grid
column for it (`ADR-0313`). When the rail folds, the page's own margin returns
as a single row of names above the panel: it wraps, keeps each name at its
natural width, and the window itself does not scroll sideways. The panel's own
head still says where the reader is.

### 2. The margin selects one section; it does not list eight

The margin is how the sections are **chosen**, not an index beside all of them.
The page renders exactly one section at a time; the chosen name sits on
`bg-bg-active-pill` with an inset ring and carries `aria-current="true"`.

The choice is the address: `/settings?section=settings-export`. It is written
with `replace` (the same convention as `/tasks?list=`), so choosing six sections
does not leave six entries in the back button. The first section — 工作区 — is
the default and is addressed by bare `/settings`; an unknown or missing id falls
back to it rather than rendering nothing.

One section at a time is what makes the panel readable: every control sits
within a screen of its name, and the reader never scrolls past six subjects to
reach the seventh.

### 3. A section is a head and rows, not a card

`SectionHead` sets the name in `font-content-serif text-section` (25/32) and one
line under it at `text-label` saying what the group decides and, where it
matters, what it does **not** touch (`不会改变文件`, `不会上传`,
`不抢占其他应用的快捷键`). That line is the only prose the page carries, and it is
there because a setting whose consequence is invisible is a setting the reader
has to guess about.

The section name has its own step because the scale had no size between the page
title (30) and the desktop subheading (20). At 30 the chapter repeated the page's
own heading — two equally large lines one above the other — and at 20 it was
smaller than the rows it names. The prototype draws 25. `text-section` is used
here and nowhere else for now, which is what `type-scale-probe` requires of a
declared pair.

The row's name is `text-ui` in `text-soft`, not `text-primary`: full ink belongs
to the section's name, and a page whose every label is at full ink has no
hierarchy left — it reads as a black slab rather than as a list of decisions.

Below the head, each decision is a `SettingRow`: its name at `text-ui font-medium`
with an optional note at `text-caption`, and the control at the right, separated
from the next row by a hairline and 18px of air. Above the `sm` breakpoint the row
is a two-column grid (`minmax(0,1fr) auto`, 28px gap) with the control
right-aligned and no wider than 320px; below it the control sits under the name.

Controls stay small because the row already says what they are: `ChoiceGroup`
draws its options as compact pills (`rounded-[8px]`, `text-caption`, chosen one
on `bg-bg-active-pill` with `aria-pressed`), `SettingSwitch` is the 30×17 switch
the rest of the application uses, and values that are not choices are a `ValueCode`
or an 8px-high button. Nothing is full-width, and nothing is a segmented control
spanning the panel.

`SETTINGS_SECTIONS` is the single list of names and ids; the margin and the panel
both read it. A section without an entry in the list cannot be reached, which is
what the page's test checks.

### 4. The page closes the way it opened

The toolbar is the title at `text-h1-m` and a primary **完成** that goes back;
`本地工作区 · 没有账户` is the body's first line, under the title. There is no
save button and no cancel: a setting is written when it is changed (`ADR-0266`).
The one sentence at the bottom —
`这些设置只影响这台机器上的 OrgDown。文件本身仍然是纯文本。` — says what the
whole page assumes.

## Consequences

* The page reads as one subject with eight chapters, and the reader can see how
  many there are without reading any of them.
* A section can grow without making the others harder to reach, because the
  others are not on the page.
* Every section keeps its state: switching away and back remounts it, and the
  settings themselves live in the workspace (`useWorkspaceSettings`), so nothing
  is lost — but a section's transient UI (an export preview, a plugin run's
  progress) does not survive the switch.
* The scroll spy of the first draft is gone: the margin knows what is current
  because it chose it, not because it measured the scrollport.
* A section added to `SettingsSurface` without an entry in `SETTINGS_SECTIONS` is
  unreachable, and `SettingsPage.test.tsx` fails if a listed id renders nothing.

## Alternatives considered

* **A table of contents beside all eight sections.** The first draft of this
  record. It answers "how much is there" well and "what does this one say" badly:
  the page still scrolls through every subject, and the margin's mark is a
  measurement that can disagree with what the reader believes they are looking at.
* **Real tabs with an underline.** A tab strip says "these are peers of one
  object"; settings are a manual's chapters, and the margin's quiet pill carries
  the same meaning without striping the page.
* **An accordion.** Same hiding as a margin, with more presses, and the closed
  state hides the consequence line along with the controls.
* **Hash routing (`/settings#export`).** It gives every section an address the
  page would then have to keep working on load, from a link, and after a scroll,
  and it makes the margin a link list. The query parameter is already the
  application's convention for which view a page is showing.
* **Putting the margin in the rail.** The rail is the application's navigation;
  the sections of one page are not destinations.

## Compliance

* `SettingsPage.test.tsx` asserts the margin lists exactly `SETTINGS_SECTIONS`,
  that the page opens on 工作区 with one surface, that pressing 外观 swaps the
  panel and moves `aria-current`, that `?section=settings-export` opens
  数据与导出, and that an unknown section falls back to 工作区.
* `SettingsSurface.test.tsx` reads a section by passing it, and asserts the
  section is rows on the page rather than nested cards.
* `content-surface-probe` opens 外观, requires the heading and exactly one
  `[data-settings-surface]`, and measures it as a rule on the page sheet;
  `type-scale-probe`, `shape-probe` and `count-style-probe` cover the page.
