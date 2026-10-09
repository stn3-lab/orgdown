# OrgDown Design System

This is the contract for how the interface looks and moves. It is short on
purpose.

The executable half of the design system is
`packages/design-tokens/src/tokens.css`: every colour, type step, radius and
shadow is written there once. The living half is the Storybook stories beside
each component (`pnpm storybook`), which show real components in their real
states. This document states the rules those two have to obey, and why.

**When code and this document disagree, the code is right and this document has
a bug.** That sentence is the whole reason there is one document and not three.

## 1. Where the truth lives

| Layer | Location | Rule |
| :--- | :--- | :--- |
| Values | `packages/design-tokens/src/tokens.css` | The only place a raw colour, size or radius is written. |
| Components | `apps/web/src/shared/components`, `apps/web/src/widgets` | Built from tokens and Tailwind utilities. No literal hex, no `dark:` variants. |
| States | `*.stories.tsx`, beside the component | The reference for what a component looks like in each state. |
| Rules | this file | The reasoning, and the constraints that are not obvious from a value. |

There is deliberately no separate design-system application. A second rendering
of the same components is a second implementation, and two implementations
drift; if something needs to be seen, it gets a story.

An **exported document** is not part of this interface. It has to stand on its
own years later, on a machine that never ran OrgDown, so its palette lives with
the exporter (`packages/orgdown-export/src/layout.ts`) and is deliberately not
imported from the app's tokens: a change to the app's colours must not silently
restyle files a user already sent to someone. Print is the one place the two
agree — both are ink on white paper.

## 2. The language

The reading surface is modelled on Apple's Journal: a calm grouped screen,
content on soft cards, type from the system, and one warm surface where a
thought begins.

| Layer | Rule |
| :--- | :--- |
| Chrome | A rail plus content (`shared/components/layouts/Layout`). The rail carries the summary and the destinations; the page header is a sticky, translucent toolbar carrying the two primary actions — write, search. A destination that has several views — the four task lists — nests them under its row in that same rail, never as a second column beside the content: two rails read as two applications. Below `md` the rail is gone, so a page may carry its own switcher for the views it lost. |
| Stream | The timeline is read as a **stream of cards**, one per entry (`ADR-0122`): a `rounded-card` on `bg-subtle` — the notes list's own card material, 12px apart — with the text at the top and, at the foot, the **moment printed in full on the left** (`2026年9月14日 周一 09:12`) and the commands on hover or focus on the right. `ADR-0034` drew this as a transcript of turns, and its reason is kept here rather than discarded: ten cards in a day is ten boxes, so an entry is *one surface with a fill and no border*, never a stack of outlines with footers. Apple's Journal is the reference for the shape; the one thing we do not copy is its permanent `⋯` on every card. Days are separators. Beside it stands a **pinned** (`fixed`, at the x its column measured) **ruler of days**: evenly spaced graduations, newest at the top, the first of a month drawn longer and the first of a year longer still, a day something was written on drawn in amber and thicker than the one-pixel grey of an empty one, the reader's position solid and a size larger, the graduation under the pointer magnified with a falloff over its neighbours (the dock effect) with a preview of that day's records beside it, and a click that scrolls those records to the middle. Even spacing is the point: a gap in the journal has to look like a gap. Every graduation is drawn inside a **lane of its own** and grows by `transform`, so neither the dock nor the change of position can move the one a pointer is on; the ruler does not move with the text, and the wheel over it is handed to the column explicitly — it is outside the flow, so it is outside the scroll chain. A span longer than the window is re-grained (days sampled, months and years always kept) rather than truncated. |
| Calendar | The calendar copies **Apple Calendar's structure and gestures** (`ADR-0033`): day/week are an hour grid with an all-day row and a red "now" line, month is a six-week grid whose selected day lists below, year is twelve shaded months, and the surface carries a calendar list on the left. Colours are Apple's own system colours from `packages/design-tokens` — indigo for appointments, teal for plans, red for deadlines and for today/now, grey for recorded time, amber for a subscribed calendar — because the calendar is the one place where colour *is* the information. An imported event is the one thing on the grid that is **not a link**: it is somebody else's calendar passing through (`ADR-0037`), so it is drawn as text, cannot be dragged, and is never written down — but the **day list under the month** gives that row one control, 收到我的日历, which copies it into the user's own files under the feed's identity (`ADR-0148`); once kept, the row says 已经在你的日历里 instead of offering to keep it twice. The subscription's own state — which calendar, how many items this period, or exactly what went wrong — is one line under the toolbar rather than a toast, because a broken address is a thing to fix in place. |
| Menus | An overflow menu is drawn in a **portal on `document.body`**, positioned from its trigger's rectangle (`shared/components/OverflowMenu`). Two things in this interface force it: lists clip their rows (`overflow-hidden`, for the card's rounded corners) and a pressed card scales itself (`active:scale-[0.99]`, which makes it the containing block for a fixed descendant) — either one alone breaks a menu rendered beside its trigger. It follows its trigger on scroll and resize, and flips above it when the window has no room below. |
| Outline | A document's sections are drawn as the document's **tree**, not as a list indented by stars (`ADR-0069`): a subsection is a row inside its parent's row, so a step is 13px and the indent guide is the nested list's own hairline. Beside the writing it is a **pane** — a `bg-subtle` card with a **header** (glyph, 「大纲」, the number of sections, and the control that folds it) over a hairline, and a tree that holds its own scroll; inside a note the same tree is drawn on a card's inset fill and has no title, because there the document around it is the answer. Exactly one row is marked as the reader's place. The pane **folds to a rail** (`ADR-0078`): a 48px column that holds a **map of the note** (`ADR-0108`) — the writing as blocks of their own length, one mark per section on top of them, and the section the caret is in inside the pane's own `brand-primary/15` pill; the rail is the same landmark, so folding moves nothing but the width. |
| Scrollport | The window does not scroll; **the content column is the only scrollport** (`h-screen` + `overflow-hidden` on the shell, `overflow-y-auto` on `main`). The rail and the docked chat are therefore columns of the window, not of the document: their feet — settings, the composer — are on screen at every scroll position. Anything that can be taller than the window and is drawn outside that column — a dialog — carries its own scrollport (`shared/components/Modal`). A sticky rail inside a scrolling document was not enough: the document could be scrolled past the end of its content, which dragged the rail off the window. |
| Selection | The current destination is the only loud element: a filled `brand-primary` pill. Everything else is neutral until hovered. |
| Background | `bg-base` is the grouped background (`#F2F2F7` light, `#000000` dark). Only cards sit directly on it. |
| Surfaces | Content lives on `bg-subtle` cards: `rounded-card` with `shadow-card`. In dark mode surfaces separate by colour, not by shadow. |
| Fills | Secondary areas inside a card — suggestions, related entries, a conversation — use `bg-ui`, a translucent fill, never another border. |
| Text | Three levels only: `text-primary`, `text-secondary`, `text-disabled`. A fourth grey is a bug. |
| Tint | `brand-primary` is systemIndigo (`#5856D6` light, `#5E5CE6` dark): links, tags, selection, primary buttons. |
| Warmth | Exactly one warm surface: the writing prompt (`bg-prompt-surface`). Journal marks where writing starts; it does not tint the screen. |
| Appearance | Light, dark or the system, chosen per workspace and applied through `.dark` on `<html>`. Every colour token carries both values, so no component branches on appearance. |

## 3. Colour

* **Text**: the three levels above. Prose and metadata differ by level, never by
  a hand-picked grey.
* **Functional**: `functional-success`, `functional-error`, `functional-warning`
  for outcomes.
* **Status**: `semantic-todo`, `semantic-in-progress`, `semantic-done`,
  `semantic-waiting`, `semantic-canceled`, `semantic-priority-high`,
  `semantic-overdue`. These describe a task's state, not decoration.
* **Accent**: `ai-accent` marks something a machine produced. It is the only
  colour allowed to mean "not the user's own writing".
* **Syntax**: `syntax-keyword`, `syntax-string`, `syntax-comment`,
  `syntax-number`, `syntax-function`, `syntax-type` — the code inside a
  `#+BEGIN_SRC` block, and nothing else (`ADR-0052`). Six roles and no more: a
  code block is scanned, not read, so the palette says what a thing *is* rather
  than colouring everything a grammar can find. The hues are Apple's editor
  palette, one shade darker on a light page, so a snippet sits in the same
  colour family as the rest of the interface. Punctuation, operators and
  metadata are not here on purpose — they are structure, and they use the muted
  text level every other quiet thing uses; an invalid token uses
  `functional-error`.

## 4. Type

The system stack comes first — `-apple-system`, SF Pro Text, PingFang SC, then
Noto Sans SC — so Apple platforms render the faces the reference interface is
built from, and everything else renders the best available face.

| Token | Size / line height | Used for |
| :--- | :--- | :--- |
| `text-h1-d` | 34 / 41 | A screen's large title: the timeline, a note's title. |
| `text-h2-d` | 22 / 28 | Sheet and dialog titles. |
| `text-h3-d` | 20 / 25 | Section headings, note rows, list titles. |
| `text-body` | 17 / 26 | The only size a user reads for long: entries and note bodies. |
| `text-small` | 15 / 22 | Secondary prose, list rows, descriptions. |
| `text-label` | 13 / 18 | Timestamps, counts, metadata. Never prose. |

`tabular-nums` on any number that changes in place, so counts do not jitter.

The scale is measured in both directions by `scripts/type-scale-probe.mjs`
(`node scripts/ui-probe.mjs scripts/type-scale-probe.mjs --seed demo`,
`ADR-0233`): it reads the declared names out of
`packages/design-tokens/src/tokens.css`, checks that each one **computes** to its
declared size in the page (a token nothing uses generates no CSS at all — the
probe names that failure), and then checks that every piece of text the six
screens draw is one of those pairs. Measured: eight tokens effective, 428 texts
inside the scale, none outside.

A **document** — a note, an entry — is drawn at `text-content`, which starts as
`text-body` and moves with the workspace setting 正文字号 (小/默认/大 → 16/17/19).
`text-small` moves with it, so a code block or a table cell stays in proportion to the
prose around it; `text-label` does not, because metadata is not prose. The interface
keeps `text-body`, so making the text bigger does not enlarge every dialog (`ADR-0059`).

**Writing and reading are the same text** (`ADR-0055`). The editor is drawn in
`font-content` at `text-body`, with the line height written as a ratio (1.529 =
26/17) so it matches this scale's rhythm at body size and still scales with a
heading's own size. Until this rule existed, CodeMirror's base theme drew the
editor in `monospace` at 16/22.4 while the reading surface used the content face
at 17/26 — the same sentence changed face when a note was opened for writing.

`font-content-mono` is for **content whose characters line up**, and nothing
else: inline code spans; a `#+BEGIN_SRC` (or `EXAMPLE`/`EXPORT`) block, whose
panel class carries the face for both surfaces; and a **table's source** while it
is on screen — in source mode always, in live preview while the caret is in it,
because a table's columns are counted in characters and the file keeps the
spaces. A drawn table is a grid, and needs no such face.

## 5. Space, shape, elevation

* **Base unit** 4px. Card padding 16px / 12px; gap between cards 12px; between
  sections 24–40px. A document column is `--app-measure` with 24px side padding —
  48rem by default, and 窄/宽 move it to 40/64rem (`ADR-0059`). Surfaces that are not
  documents (a grid of cards, a board) keep the width their layout needs.
* **Radius**: `rounded-card` (16px) for surfaces, `rounded-control` (10px) for
  inputs and buttons, `rounded-full` for pills and chips — and **two more values
  the interface draws**, measured over the six screens by
  `scripts/shape-probe.mjs` (`ADR-0234`): **4px** for an inline token (a tag or a
  code span inside a sentence, where a pill would push the line apart) and for
  the small text buttons like 「相关 N」, and **3px** for the 12×12 swatch in the
  insights heatmap. The closed set is what the probe holds
  (`3×140 · full×101 · 10×86 · 16×35 · 4×21`); a sixth value — `rounded-lg` is
  8px — fails it by name. Whether the small text buttons should be
  `rounded-control` like every other button is open, registered as `G4`.
* **Elevation**: `shadow-card` lifts a card off the grouped background;
  `shadow-overlay` is for menus and dialogs only. In dark mode, elevation is a
  colour change, not a shadow — **for cards**: `--app-shadow-card` is `none` under
  `.dark`, while an overlay keeps its shadow in both modes, because a dialog
  floats *above* the page rather than sitting on it. All three facts are measured
  in both modes (by toggling the `dark` class the way the application does) by
  `scripts/shape-probe.mjs` (`ADR-0234`).
* **Layers** (`ADR-0162`): a page's own sticky header sits at `z-30`, which is
  also where the demo strip lives while it is on screen; a floating card, a menu
  and a panel showing full-screen on a phone sit at `z-40`; a dialog (`Modal`,
  the compact drawer, the quick-capture lid) sits at `z-50`. The demo strip is
  **ordinary page content** — it scrolls away with the page rather than sticking,
  because the top rows already belong to things that stick, and a strip that
  claimed them covered the task panel's close button (`scripts/layer-probe.mjs`).
* **Dividers** are `border-subtle` hairlines — the separators inside a grouped
  list, or the line under the toolbar.

## 6. Icons

Lucide (ISC licence), line style, one global stroke width of **1.75px** applied
in `app/styles/index.css` — the reference glyphs are drawn lighter than Lucide's
2px default, and a single rule keeps every icon consistent. That rule **beats a
component's own `strokeWidth`**, which is the point of it: measured on the six
screens, all 127 Lucide icons draw at 1.75px (`ADR-0232`).

Sizes, measured rather than prescribed (`scripts/icon-style-probe.mjs`,
`ADR-0232`): **16px** for a control's own icon and for the rail's destinations,
**14px** for the rows *inside* a list and for icons beside `text-label`, **13px**
for a mark inside metadata, **18px** for a toolbar button, and **10px** for the
calendar legend's hand-drawn tick (which is not a Lucide icon and is outside the
stroke rule). The probe holds the stroke width and a **closed set of sizes**, so a
one-off `size={17}` fails it by name — which is how two 15px slips were found. An
icon takes the text colour of what it sits in; it is never its own colour except
for status.

## 7. Interaction

| State | Treatment |
| :--- | :--- |
| Hover | A translucent fill (`bg-ui`). Never a colour change of the label. |
| Press | Cards `active:scale-[0.995]`; circular primary buttons `active:scale-95`. |
| Focus | A 2px `brand-primary` ring at 2px offset, from `:focus-visible`, so it appears for keyboards and not for mouse clicks. The ring takes the **shape of the field the user sees**: a field that is one rounded element rings itself, and a bare input on a rounded surface (the composer, a filter row, the row that makes a note) rings the surface — the element carries `data-field`, and the input inside gives up the ring it cannot shape. A rectangle drawn inside a rounded card is the same control drawn two ways. The list of fields this rule is about is `scripts/focus-ring-probe.mjs` (`node scripts/ui-probe.mjs scripts/focus-ring-probe.mjs --seed demo`), so adding one is a row there rather than a thing to remember (`docs/guides/ui-probes.md`). |
| Disabled | 50% opacity, and the control keeps its size. |
| Selected | A filter or segment the user is on is a solid `brand-primary` pill; the rest stay `bg-ui`. One filled shape per row of choices, so the current answer is legible at a glance. |
| Motion | Colour and opacity only, under 300ms, and honour `prefers-reduced-motion`. Nothing moves on its own; every animation is the user's doing. The media query is measured by `scripts/reduced-motion-probe.mjs` (`node scripts/ui-probe.mjs scripts/reduced-motion-probe.mjs --seed demo`, `ADR-0228`): a chip's transition is `0.15s` with the system saying nothing and `0.01ms` when it asks for less, with each half asserting which preference it is measuring. |

**A control that waits for a pointer has to exist for a finger.** Several controls are
revealed on hover — an entry's commands, a day's fold chevron, a tab's close button, a saved
view's remove button — because a stream does not wear a toolbar per row (`ADR-0034`). On a
device that reports `(hover: none)` they are simply always visible; the rule lives in
`index.css` and the controls carry `data-hover-affordance` so there is one place that decides
it (`ADR-0123`). That rule is measured rather than read:
`scripts/touch-affordance-probe.mjs` opens the timeline as a mouse **and** as a touch screen
and compares the command row's opacity (`node scripts/ui-probe.mjs
scripts/touch-affordance-probe.mjs --seed demo`), with the mouse half as the control — a row
that was never hidden would pass the touch half and fail that one.

**A control that goes out says so, and is the only thing that goes out** (`ADR-0217`, after
`ADR-0095`'s video card). Two controls reach another machine when they are pressed — a video's
play button and a link's 「取标题」 — and both are drawn as ordinary always-visible text controls
(a hover-only affordance does not exist for a finger, the rule above) that fetch **nothing**
until they are pressed, because opening a document must not tell every site in it that it was
opened. What comes back is drawn beside the link and never written into the document; what does
not come back is one sentence saying why, with the link and the control left exactly as they
were, so asking again stays the reader's decision.

**A text field keeps the keys a text field has** (`ADR-0220`). The editor adds its own
vocabulary on top of the standard one — `Enter` continues a list, `Tab` indents, `Mod+Enter`
saves — and the standard keys come with it rather than being re-invented: page keys, the ends
of the document, word-at-a-time movement and deletion, select-all. An unbound key is not an
error, it is silence, and the silence is felt exactly where the writing is longest.

**The shell has two shapes** (`ADR-0123`). At `lg` and above: a rail on the left, the
document's column, the tab strip and, when it is open, the chat as a third column. Below
`lg` — where a 256px rail would leave a 768px document two thirds of itself — the rail
becomes a drawer, four destinations stand at the bottom of the window with a fifth control
that opens it, the chat is a full-window sheet, and headers wrap rather than squeeze. It is
one navigation with two shapes, never two lists.

**A header wraps; the title is never what gives way** (`ADR-0142`, measured at 320px). Every
page header is a wrapping row, and its title carries a floor: `shrink-0` for a word of ours
(「笔记」), `min-w-[8rem]` for a name of the user's (a note's title, which may be longer than the
window and so must still break), `min-w-[6.5rem]` plus `truncate` for a period (「2026年9月」,
which is a fact the toolbar states rather than a label it repeats). The controls then take the
rows they need — the note page's thirteen actions become rows of actions, the calendar's toolbar
puts 「‹ 今天 ›」 and the size switcher under the period. Above `sm` nothing moves: the same
headers are the one-row toolbars they were. Two things stay off this rule on purpose: a region
whose whole content is a horizontal list (the tasks switcher, the insights heatmap) scrolls
sideways instead, because there the right-hand items are more of the same thing rather than
controls the page needs in front of you.

**And a header may not take the window** (`ADR-0178`, measured at 320×420 and 320×300). The
other half of that rule, and the half which had never been measured: a header grows with a name
the user wrote, and a `sticky` header taller than the window is a lid — on the note page a
55-character title made it 419px tall in a 420px window, and there was no scroll position at
which the writing could be reached at all. So two more things are true of the same header: a
name longer than it can show is **clipped in the header** (about three lines), with the whole
name one click away in the field that renames it and on the page that lists it; and on a window
too short for it (`max-height: 600px` — a phone with the keyboard up) it stops sticking and
scrolls away with the page. Neither hides anything: the controls are a scroll up, and the
writing has the window — 361px of a 420px window once the header has gone, 241px of a 300px one.

### Smart lists

A view that offers several lists shows them **in the page header**, not in a
second rail. Two rails side by side read as two applications stapled together,
and the lists are not a separate place — they are what the page is about.

**A row opens its own panel.** On the task list the row's own words are the way
in (`ADR-0124`): clicking a task shows, beside the list, the four things a row
cannot say — its dates as editable fields, the intervals recorded against it,
the time so far, and the file it was written in. The list keeps standing, because
the list is what the decision is made against; below `lg` the panel is a sheet
like every other side surface (`ADR-0123`). The row's `⋯` menu stays as the way
that acts *without* opening anything, and both write through the same writers.

So: the list you are on is the `h1`, its description sits in the pill's tooltip,
and the lists themselves are a row of pills under the title, inside the sticky
header. Each pill is an icon, a name and a count; the current one is the filled
`brand-primary` pill and nothing else in the row is coloured. The row scrolls
sideways on a narrow screen rather than wrapping or hiding — the lists are the
navigation, so they may never be out of reach.

Switching a list is switching the page, not filtering a table: the title, the
empty state and the sections all belong to the chosen list. Each list also has
an address (`?list=planned`), so it can be linked to, bookmarked and reloaded
into — a place, not a filter state.

**There are five of them, because a day asks three questions** (`ADR-0146`): 我的一天 (today),
计划 (when), 等待 / 搁置 (what is not moving), and the two cross-cutting ones — 重要, 全部. The
waiting list is the plan's parked corner **on its own**, in the same order, under **no heading**:
the page's own title already says those two words, and a section that repeated them sixty pixels
below would be a label where a rule belongs. Its **empty state teaches the rule** (declare a
keyword after the one that means "in progress", then mark a headline with it), because that is
where somebody who sees no tasks is standing — and it has **no composer**: adding a task writes a
checkbox line, a checkbox can never carry a parked keyword (`ADR-0024`), and a field that cannot
put a row in the list it belongs to is a control that cannot do what it says.

### Settings

**A plugin row says what it asks for *and* when it will run** (`ADR-0134`). The permissions are
chips in the muted tone; the triggers (`捕捉之后自动跑`, `命令面板里一项`) are chips in the
brand tone, because they are the ones that will keep happening after this dialog is closed —
and a plugin that wakes on every capture is a decision about trust in the same way a permission
is. A run nobody asked for says nothing anywhere else, so the section is where it is not silent:
`这次打开期间自动运行过` lists what ran, what it answered, and how many entries the application
wrote on its behalf (`它请求写入时间线 1 条，已经替你写了 1 条`). The heading says *this
sitting* on purpose — the runs are session state, and what a plugin **wrote** is in the
timeline where it stays.

A run the user asked for answers where they asked: the settings row under the button, and a
command's answer in one corner of the window (`PluginRunNotice`, the same corner and shape as
the workspace notice) — because the palette closes the moment a command runs, and an answer with
nowhere to land is an answer nobody reads.

**A plugin's own settings are rows, and the file is named** (`ADR-0135`). Under the run button:
the workspace-relative path (`.orgdown/plugins/<id>/config.json`, in the same `bg-bg-subtle`
code chip the guide uses), then one row per key — a narrow key field, a wide value field, and one
`×` — with 加一项 and 保存配置 below, and a muted sentence that says the two rules a person
cannot guess: blank rows are not written, and a plain number or `true`/`false` is stored as a
number or a boolean rather than as text. The file is what is being edited, so the row says where
it is and stays honest about it being hand-editable. A file the host could not read is shown in
the error tone with its reason **and** the way out (`保存一次就会覆盖成这里的值`) — the control
that can break it is the control that repairs it.

The page never guesses what a key means (that is the plugin's, `ADR-0125` §5.2), which is why
there is no per-plugin form: a schema this page invented would be this application promising
something the plugin never said.

**A scheduled plugin's row says how often, and when it last did** (`ADR-0136`). The trigger chip
becomes the cadence — `每天自动跑` / `每周自动跑` — because the bare fact that a plugin *can* be
woken leaves the reader to look it up, and the line under the chips reads `上次运行：2026-09-16 13:03：在一个新的日子打开应用就会跑一次`.
That second half is the promise spelled out: there is no daemon, so the honest sentence is what
will actually happen, and the date is what makes "每天" checkable at all. Nothing else appears —
no next-run countdown, because the answer depends on when the application is next opened, and a
timer drawn over a schedule nobody keeps is a lie with a progress bar.

**A plugin that will not run is a sentence, not a greyed-out switch** (`ADR-0143`). A plugin
written for another version of OrgDown stays in the list — the user installed it and is owed the
reason it does nothing — with one warning-toned line naming **both** sides
(`这个插件不会被运行：它要求 OrgDown 的版本是 >=9.0.0，现在是 0.1.0。`), its 启用 checkbox
disabled and 运行 disabled. The switch is disabled rather than hidden because the answer is "you
may not promise this", and a control that flips back on its own a second later is worse than one
that says no. **卸载** sits beside 运行 in every row and is one click, not two: nothing is
destroyed — the name leaves the enabled list and the folder stays — so the row's answer is the
half of the act the application deliberately does not do
(`已经把「字数统计」从启用名单里拿掉了；程序还在 .orgdown/plugins/word-count/，你自己删掉它。`).

Settings belong to the workspace rather than to a page, so they live in the
**last row of the rail**, below a `border-subtle` rule and pushed to the foot of
the window: above it is where you can go, and the foot is the one row about the
workspace itself. That row is the same shape as a destination — icon, label,
hover fill — and carries no count, because nothing is behind it.

There is **one** settings dialog, owned above the routes, so the row opens the
same dialog from every page and the dialog survives a change of page. A page
whose rail is gone (below `md`) keeps a trigger of its own in its header, marked
`md:hidden` so the two are never both on screen; a page with a rail does not
repeat it. The command palette reaches it as `设置` (⌘,) everywhere, which is
what a workspace-level dialog is for.

### The dock

The chat is a **third column of the window**, not a page: `md:h-screen` like the
rail, so both ends of the window stay put while the middle scrolls, and 320px
wide — a line of prose and a chip row, no wider.

Its context is a row of chips above the box, and each chip is a promise: the
label says what the material is, the number says how much of it there is, and the
`×` takes it away. Nothing is hidden, and nothing is fetched that the chips do
not name.

Chips come from two places and look the same: the route names where you are, and
the page offers what it is holding — the results of the search you just ran, the
entries you selected, the task list on screen, the paragraph selected in the
editor. A page's chips leave with the page, so what a chip says can always be
checked against what is in front of you.

The composer is the same box the timeline uses — `Enter` sends, `Shift+Enter`
adds a line, and the placeholder names both things it can do. What it does *not*
do is one muted line underneath: 「写下的东西直接进时间线，其余都要你确认」 —
creating is a direct write, changing is not (`ADR-0026`).

### The chat at home

With `chatPlacement: 'home'` the start address stops being the timeline and
becomes **one box in the middle of an empty page** — a 34px-quiet heading
(「有什么想法？丢给我就好。」), a three-line composer with the caret already in
it, and one line under it saying what today holds (「今天 2 条记录 · 1 件待办 ·
打开时间线」).

Nothing else is on it: no cards, no dashboard, no "getting started" panel. The
surface exists to be typed into, and every element beside the box competes with
it. The timeline is one link away, and it is the same timeline.

### Steps

A task with steps shows its progress where the eye already is: left of the
checkbox, as a chevron and `1/3`, in `text-label` and the muted colour, because
the count is information rather than an action. Opening it reveals the steps
indented behind a `border-subtle` rule, each a smaller checkbox and the words —
the parent task keeps its own type size, so the shape of the list does not move
when a task is opened.

**A record can be corrected, and it can be written after the fact** (`ADR-0098`, `ADR-0147`).
The record of one task's clocks is one list, and it appears in the dialog the row's `⋯` opens and
in the task panel — the same component, so the two cannot drift. Each interval's two ends are the
platform's own `datetime-local` control, so a correction is typed the way every other time in the
operating system is; its buttons are **named by their place** (`保存第 2 条`, `删除第 2 条`), because
a dialog holding five intervals would otherwise hold five buttons called 保存. Under them, 补一条
opens a form for the clock nobody started: it is labelled 保存补记的那一条, it opens **on a guess**
— from the last interval's end, or an hour, up to now, or to the start of a clock still running on
this task — and every part of that guess can be typed over. The sentence under the list says what
the control is really doing: `这里改的就是文件里的 CLOCK 行：补一条、改一行、删一行，都可以撤销。`

**The day can offer itself, and it is never the one writing** (`ADR-0152`). When the workspace
records what the machine was showing, the same component grows a panel above that form —
`机器记下的时段（今天）` — one row per stretch that no `CLOCK:` line covers, each row
`10:00–10:45 · Xcode · 0:45` with `用它` and `不用`. It is **material, not a record**: the panel
carries no state of its own, `用它` only fills the form below (the save is what writes), and a
stretch something already accounts for is not listed at all. The label prefers the window title
when the platform gave one, falls back to the application's own name (`com.apple.dt.Xcode` →
`Xcode`), and says `没有认出来的应用` rather than inventing one.

**A missing note is a page that offers to write it** (`ADR-0153`, `F-OE-009` AC-OE-009.1). A link
written as a name may point at a note nobody has written; the page it lands on says so in the
reader's own words (`还没有这篇笔记：Reading notes`), names the file it would write
(`notes/reading-notes.org`), and offers **one** button, `新建这篇笔记`. The card is the same
material as every other sheet — `rounded-card`, a subtle border, page padding — because what it
holds is a fact about the workspace rather than an error, and the button is the only control: no
dialog, no confirm step, and the note it writes has a title and nothing else.

### A board

The board is a second shape for a list that already exists, so the switch sits
where the other shape switches sit — in the page header, as two icon segments —
and the page it opens is the same list, arranged by state.

Columns are `w-72` cards on `bg-ui/40`, and the column a dragged card is over
lights up as one piece: `brand-primary` at 60% on the border with a 5% fill, so
"it will land here" is visible without a ghost of the card. An empty column says
what to do with it ("把卡片拖到这里") rather than collapsing: the empty space is
where the next piece of work goes, which is the one thing a board has that a
list does not.

Every column states what it means in the file, in `text-label` and a muted
colour — "勾选框写 `[-]`；标题任务写文档声明的第二个未完成关键词". A gesture that
writes to a file owes the user the words for what it writes.

A list of what points at a document says *what it says*: each row carries the sentence the
reference is written in, drawn by the reading surface, clamped to two lines (`ADR-0061`).
A row that only named the source would answer "who" and leave the reader to open it to find
out "what".

A card carries the same facts as a row and one extra: where it came from, as a
link back to the entry or note. Dragging is the mouse's way to move it and the
card's overflow menu is everyone else's, so the same change is reachable from a
keyboard, a touch screen and a screen reader. When a move cannot be written —
the document has no keyword for that state — the card stays where it is and the
page says why, quoting the line that would make it possible. Silence and a card
that springs back is the one outcome never allowed.

### A link you can look at

A reference opens the thing it names, and hovering one shows what is on the other end
without leaving the page (`ADR-0056`, Obsidian's Page preview). Reading takes nothing
else; **editing takes `Ctrl`/`Cmd`**, which is Obsidian's own rule and also the only way
an editor can tell a look from a movement of the caret. The card is the reading surface in
miniature — the same renderer, the same materials — capped at twelve lines or 480
characters with 「……后面还有。」 when it was cut, and placed below its link unless the
window has no room there. It carries no control: the link beneath it is the way in, and the
card is a mouse convenience that a screen reader is not told twice about.

### Reading and writing one document

A surface that shows a document offers both ways of looking at it, and the
control says which one you would switch *to*: an open book while you are writing,
a pen while you are reading. Writing is the default — a note is a draft until
its author says otherwise — and the reading view is the same renderer the
timeline cards use, so an attachment looks the same in both places.

**A margin belongs to a document.** The editor keeps a column to the left of the
writing for the fold chevron and the block handle (`ADR-0054`, `ADR-0094`) — that
is where a note is arranged. A surface that is a **field in a stream** rather than
a document you arrange, like an entry on the timeline, is drawn without it: the
entry is a card you click into, and an empty column that pushed the writing
28.8px sideways at the moment of the click is furniture rather than function
(`ADR-0121`). The writing is the same text as the reading (`ADR-0055`), and in a
stream it starts in the same place.

Whole-document actions live in the command palette rather than on a key (`ADR-0062`):
folding every section is the first one, and the palette opens from inside the editor —
which is where the document being folded is.

When the file changes under a draft, the page says so above the document and offers the two
answers (`ADR-0004` §3): take what is on disk, or keep writing. Neither is a mistake, and the
one that leaves something behind is named.

A note with three sections or more shows its own outline (`ADR-0060`): a card above the
body while reading, and a pane beside the editor while writing — the same tree either
way, marking the section the caret is in, on screens wide enough for a second column.
The document column keeps the measure chosen for it (`ADR-0059`); the second column is
never paid for by the text.

It is drawn as the document's tree, and its rows have the three states every list of
places has (`ADR-0069`): quiet at rest, a `bg-ui-hover` fill under the pointer, and — for the
one the caret is in — a `bg-brand-primary/15` fill with `brand-primary` text at
`font-medium`. That last pair is deliberate, and it is what the reference does too: a
navigation item has an *active* background and an *active* weight, not just a colour
(R50). The hairlines that say which section a row is inside belong to the structure
rather than to a row — they are the nested list's own border — and they appear while
the pointer is on the tree, which is the default VS Code ships for tree indent guides
(R49). The pane's list scrolls on its own, and when the caret moves to a section the
pane is not showing, the pane brings that row into sight by arithmetic over its own
scrollport — never with `scrollIntoView`, which would scroll the document as well
(`ADR-0069` §3).

The pane has a **header**, and it can be folded away (`ADR-0078`, `ADR-0092`). The header is one
row on the pane's own surface — glyph, 「大纲」, the number of sections in tabular figures, and
the button that folds the pane — under which a `border-subtle` hairline separates the fixed part
from the part that scrolls. Folding leaves a **rail** in the pane's place: the pane's own column
drawn narrow (48px, the same height, the count at the head of the same header row and the unfold
control at its foot), holding a **map of the note** in two layers (`ADR-0108`). The lower layer is
the writing: a run of consecutive written lines is drawn as a block whose length is the run's own
length and which steps 3px further from the spine for each section it is written inside, in
`text-secondary/25`. The upper layer is the sections: one mark per section, placed by the line that
section is written on, so a heading near the end is drawn near the foot and a stretch with no
headings is visibly empty. A mark's *length* is the section's depth (22px at the top level, 5px less
for each step in, never under 8px) and its *thickness* is the same fact in the other dimension
(4/3/2px); a 1px `border-default` spine runs the band as the scale the blocks grow out of. Two marks
never sit closer than a lane (14px), so a four-pixel mark is still something a hand can aim at; the
pointer magnifies the mark it is on and its neighbours — the same `dockScale` the timeline's ruler
uses (R63, R64) — and a card beside the rail repeats the mark, names the section and counts its
lines (「12 行」), which is the half a mark cannot draw. The section the caret is in is drawn the way
the pane draws its current row: a `brand-primary/15` pill **behind** the mark, inset from the lane's
edges, with the mark itself `brand-primary` — the state is the indicator, so a rail does not read as
a scrollbar (R67). The rail does not indent its *marks*: Apple's own rule for sidebars is never more
than two levels of hierarchy (R62), and the map's 3px step is a texture rather than a tree drawn
sideways. It is the same landmark the tree is, so folding the pane changes the width and nothing
else. Whether it is folded is a workspace setting, like the note list's layout, and it is **off** by
default: a hidden outline nobody hid is navigation that cannot be found (R62).

Inside the writing surface itself the default is **live preview** (`ADR-0044`):
the text is drawn as writing, and the syntax of an element comes back while the
caret is inside that element. Emphasis is drawn with type rather than with
colour, a heading's stars disappear and its level is carried by size — six
steps, 1.5em down to 1em, weight 600 — and a link reads as its label. Tags,
timestamps, properties, checkboxes and planning lines stay visible: they are
values, not delimiters. Nobody is required to like it — `设置 → 编辑模式` offers
source mode, which shows every character, and the file is identical either way.

#### The shape of a value

A value can also be drawn as what it means, and that is a switch of its own
(`设置 → 编辑模式 → 把值画成形状`, off by default; `ADR-0257`,
`docs/design/values-as-shapes.md`). It is a second setting rather than a third
mode because it answers a second question: the mode says *how much of the file*
is on screen, and this says *whether the things in it are drawn as shapes*.

| Value | Written | Drawn as a shape |
| :--- | :--- | :--- |
| keyword | `TODO` | `TODO` in a chip, in the state's colour |
| priority | `[#A]` | `#A` in a chip |
| tags | `:方法:技术:` · `#读书` | `方法` · `技术` · `#读书` as chips |
| moment | `<2026-09-21 Mon 09:12>` | `2026年9月21日 周一 09:12` |
| planning line | `SCHEDULED: <2026-09-21 Mon>` | `计划 9月21日` |
| properties | `:PROPERTIES:` … `:END:` | the pairs as metadata rows |

Four rules hold it in place, and each is a test:

* **The file never changes.** The shapes are decorations over the text, and a
  test reads the document rather than the screen (`ADR-0002` decision 5).
* **The writing comes back when the caret enters the element** — the same
  per-element rule live preview already follows (`ADR-0044` §2).
* **A value is drawn as a shape only when the shape loses nothing.** A moment
  carrying a repeater keeps its characters, and an empty drawer is drawn as
  nothing.
* **What a shape cannot say in words, it says in tone.** `<…>` is a moment the
  agenda will find and `[…]` is a note about one, so a spoken moment keeps the
  distinction: the date tone for one, the quiet tone for the other.

The reading surface draws the same six from the same reader — it had drawn five
of them since `ADR-0057`/`ADR-0058` — so the two surfaces cannot disagree about
what a tag is called or when something happened.

Folding a section has one control, and it is not a strip (`ADR-0054`): the
chevron lives in the margin the card already has — no gutter background, no
divider — and it appears when the pointer is in that margin, in
`text-secondary` over a `bg-ui` square. A folded section keeps its chevron at all
times, in `text-secondary`: it is a state, not an offer, and something is hidden
behind it. What stands in for the hidden text is the same `bg-ui` chip every
other quiet affordance uses, a size smaller than the writing, and clicking it
gives the text back.

A **block** is moved by a handle in a second margin column beside the chevrons
(`ADR-0094`): the same 0.9rem, the same reveal-while-the-pointer-is-in-it rule,
and a six-dot glyph in `currentColor` — a handle is *held*, not pressed, which is
why it is dots rather than another arrow. Blank lines get no handle, because there
is nothing there to pick up. While a block is in the air its lines are held back
at 40% opacity, and the gap it would land in is a 2px `brand-primary` line at the
top or the foot of the block under the pointer — both drawn by the editor's own
theme rather than as a floating overlay, so nothing moves but the line.
**Holding Option makes the drop a copy, and the line says so by turning dashed**
(`ADR-0112`). The vocabulary is one word long — *dashed means the original stays* —
and the line is the only place the difference can be said: the handle holds the
pointer capture for the whole gesture, so the cursor belongs to the handle and not
to whatever the pointer is over. A tab receives the same word: the fill it takes
while a block is over it gains a dashed ring.

A block held near an edge **scrolls the box the pointer is over** (`ADR-0113`),
which is the page's column rather than the editor: the speed ramps over the last
48px at each edge and is capped, and the drop line is recomputed every frame so it
stays under the pointer while the content moves beneath it.

The handle also carries **more than its own block**: what a drag lifts is the run
of blocks the selection touches (`ADR-0114`), snapped outward to block boundaries,
with the blank lines inside it travelling too — so a picked span is drawn exactly
like a single block, held back at 40% opacity, and the hand sees one run rather
than a count. Shift on a handle extends the pick from the caret to that block.

The reading surface draws from the same grouping (`ADR-0046`), and what a block
becomes is a rule, not a preference:

* a **heading** loses its stars and is carried by its size — six steps, 1.5em down
  to 1em, weight 600, the same list the editor draws its own headings from (`ADR-0057`);
* a **keyword**, a **priority** and a **tag** are chips in `bg-ui` — `TODO` in the
  state's colour, `[#A]` drawn as `#A`, `:方法:` drawn as `方法` while a `#读书` keeps
  its hash, because that is how the rest of the interface spells one (`ADR-0058`);
* a **planning line** is when something happens, in the agenda's words — 「截止 9月21日」,
  「重复 +1w」 — from the same `describeDue` the task list uses. The countdown
  (「还有 N 天」) is left to the agenda, which is the surface that knows what today is;
* a **property drawer** loses its `:PROPERTIES:`/`:END:` wrapping and keeps what the
  document says about itself, at `text-label` with the key in the disabled ink — a
  `:LOGBOOK:`, which is a record rather than a list of properties, stays as written;
* a list item loses its dash and gains a bullet — the number stays, ordered —
  with the written indentation kept, so nesting still reads as nesting;
* a table is a table: `border-subtle` hairlines, `text-small`, the row above the
  rule as its header, and the alignment Org wrote in the rule;
* a quote is a paragraph with a `border-subtle` bar on its left and
  `text-secondary`; a source or example block is a `rounded-card bg-bg-ui` panel
  in the mono face;
* a checkbox is a control in both surfaces — one component, so the same task does
  not look like two things depending on where it is read;
* a table is drawn while the caret is outside it and its pipes come back when the
  caret is inside it — the same `OrgTable` in the editor and in the reading
  surface, so a table cannot change shape when it is clicked;
* the corner notice carries **one** thing at a time, and the order is a deadline
  that is due, then a task that has settled, then the week's review — the
  specific thing outranks the habit, and the one that loses waits its turn;
  two cards stacked in a corner is a product talking over itself;
* a source or quote block folds its opening marker into a small label (`SRC ·
  python`, `QUOTE`) and hides its closing one, while its contents carry the
  panel: the two surfaces share those classes (`org-block-classes.ts`) and the
  editor's theme owns only the spacing, because a CodeMirror theme rule beats a
  utility class.

The corner keeps two notices apart on purpose: what is **due** (`ADR-0042`) is a
promise and lives bottom-right; a folder that changed **under the reader**
(`ADR-0004`) is a fact and lives bottom-left, for eight seconds, with one button
that means "I have read it". A deadline and a file that just changed are never
competing for the same glance.

### An answer

An answer is a card, not a chat bubble: what was asked in `text-label` (a `问：…`
question or a `回顾：…` range), the answer in `font-content` as the user's own
reading type, and the sources it was given as a numbered list in `text-label` —
because the answer cites them by number, and a number a reader cannot follow is
decoration. It sits near the top of the page rather than inside the search
panel, since a review is asked for with the panel closed.

Keeping one is a decision, so the card offers it as a plain outlined button
(`存成笔记`) rather than doing it silently: a card that writes a file when it
appears would be an answer the user did not ask to keep.

### A suggestion

Where a machine helped choose something, the two halves are labelled
differently, because they are different kinds of claim. The program's own
sentence — why a document is on the list at all — is `text-label` in
`text-disabled` (「15 天前写的，里面还有 2 件事没做完」). The agent's sentence — why it
matters *now* — is `text-label` in `text-secondary`, attributed where it is
shown (「由 codex 挑出 1 条」, 「由 codex 判断」). Nothing a model produced is ever
drawn in the user's own voice, and nothing it produced is written down without
the user acting (`ADR-0036`, `ADR-0070`).

**A suggestion that outlives the page says when it was made** (`ADR-0166`,
`ADR-0174`). Four of these sections keep the answer beside the workspace and show
it again on the next visit, so the attributed line carries a date as well
(`由 codex 挑出 1 处 · 2026年9月3日 比的`): the same line has to be true whether
the answer came from this visit or the last one, and an undated judgement is the
one line nobody can check. What comes back is the **judgement** — the ids, the
reason, the name, the topic — while the evidence under it is read from today's
workspace, because a restored card showing last month's documents would be
showing a document that may not say that any more.

The other half of the same rule is that the list exists **before** the machine
is asked: `F-IA-005` US5's 值得重温 shows the three documents the rules found,
with the program's own reason, and the button adds judgement on top. A section
that opened empty until an agent was installed would be an interface that only
works for people who have one.

When a suggestion leads to a **write**, the card carries the decision rather than
taking it: `F-IA-005` US2's 还没有名字的主题 shows a name the user can edit, a
checkbox per document, and one button. A checkbox is the whole of "not this one"
— the alternative is a second feature for removing a document from a theme — and
the confirmation says what happened and what it costs to undo it
(「已给 4 条记录打上 #间隔重复（可一次撤销）」), because a batch that edits several
files should never be a thing the user has to guess about afterwards.

A suggestion that can become **part of the document** says so with a verb rather
than a noun: `F-IA-005` US4's 旧知识 rows end in 「引到正文」, and the result is a
reference written at the end of the note through the ordinary undoable edit —
never a new mode, never a hidden edit. It goes at the end rather than at the
caret, because the caret is wherever the user last typed and a citation is a
statement about the whole note; and the row then leaves the list, because the
note now points at it. What the row does *not* do is disappear silently: the
section says why it is gone.

A suggestion can also be **refused**, and a refusal is a fact the interface owes an
explanation for: every row in `F-IA-005`'s five suggestion surfaces carries a quiet
不相关, and the section that lost a row says so and offers 撤销 (`ADR-0074`). The
refusal is what makes the feature bearable over months — without it every section
offers the same thing again tomorrow — and the way back is what keeps a verdict
from being a trap. When *all* of a list's candidates are refused, the section says
that rather than showing the "nothing was found" empty state: "you have dealt with
this" and "there is nothing here" are different sentences.

A bulk write shows its **plan** before it happens: `F-DP-006`'s import dialog
lists what each file will become, what the conversion could not read, and which
files were empty, and writes nothing until the button is pressed. The same rule
as the theme card's checkboxes, in the one place where the write is not a
sentence being edited but a folder of somebody's files changing shape — a
migration the user cannot see before it happens is a migration they cannot
refuse. What the plan reports is what the converter *knows it did not understand*
(`ADR-0075`); a quieter import would be a promise this application cannot keep.

A section that would otherwise have nothing to say draws **nothing at all**:
`F-IA-005` US3's 可能缺的一节 appears only when comparing this note with the
user's own other writing on the subject actually found a section they have and
this one does not. Once the agent has answered, though, its "none of these are
needed" is an answer and is shown — the rule for a section is that it earns its
space, not that it hides what it did.

### The workbench

A workbench is a surface aimed at one output (`ADR-0132`), and it is drawn as what it is: a
**canvas** with the workbench on the left and its materials around it, a hairline from each node
to the ones its own text names. The workbench has **two cards of its own** — the **board** (the
note whose references these are, an ordinary card: `bg-base`, a `border-subtle` hairline,
`shadow-card`) and the **output** (the only tinted card on the surface, `brand-primary/10` with a
`brand-primary/40` border, because it is the thing the work is *for*). Materials are ordinary
cards too, with a small muted line saying what they are (笔记 / 记录 / 找不到这篇了).

**A material card ends with one line per fact** (`ADR-0132` §6 as amended by `ADR-0139`):
`用在「结论」` — a link into the output's own section, when the output cites it — and
`归在「手上的材料」`, which is where the **board** files its line and carries a small menu
(`打开工作台` / `移到「人物」` / `移到文末`, never the section the line is already in). Two facts,
two lines, because a material can be both used and filed. They sit in the metadata tone, pushed to
the foot of the card with `mt-auto` so a long excerpt cannot come between them and the bottom
edge — which is why a card is 288×166 and not 288×148: the last line of a card must never be the
line that got clipped.

**A node unfolds beside the canvas** (`ADR-0133`): every card carries one small control, and
opening it puts a column to the right of the canvas with 它引用的 / 引用它的 — each row a label,
the sentence the link is in (drawn by the reading surface, never printed as `[[…]]`), and
whether it is already on the board. Taking a row, or 全部收到 for a direction, writes the
reference into the board; nothing lands on the canvas that the board does not say.

**A line is a link** (`ADR-0128`, `ADR-0132`): a line written by the **board** or by the
**output** is solid — those two documents *are* this workbench — every line written by a
material is dashed, and the arrow says which document did the citing. Two documents that cite
each other curve apart instead of lying on one another. Nothing is labelled on a line, because a
named relation would be a syntax Org does not have.

**Composition is the same review as any agent pass** (`ADR-0130`): the workbench's "让 agent 编排一遍" is the note page's ask/compare/take/apply panel, told what to ask — so a person who has met the agent review once has met it everywhere, and nothing reaches the document until they take it. What it writes is the **output** — created as a draft when nobody has written it yet (`ADR-0132`), which is why the button only appears once the board names one.

**Gathering is a row of chips, not a dialog** (`ADR-0129`): a name, and what the name finds that is not on the canvas yet. Taking one writes a reference into the **board** and the card appears — the chip is a way to type the link for you, never a way to keep something on a canvas the board does not hold.

**Where a gathered material goes is one select, not a paragraph of chips** (`ADR-0131`):
文末 plus the board's headings, indented by depth, beside the name that found them.
The reason is the one the settings dialog gives for its own selects — an outline has as
many answers as it has headings, and a control that offered the first four would be the
product deciding which parts of somebody's outline matter. Choosing one writes the
reference into the end of that section, and the hint under the row says so in words. It is also
the target an unfolded neighbour is taken into (`ADR-0133`), so one choice answers "where does
gathering put things" for every way of gathering.

The canvas pans with the background and its cards move with the pointer; both are the pointer's
gestures, so positions belong to whoever put them there and are remembered beside the workspace.
A card carries **one control of its own** — the one that unfolds its references (`ADR-0133`) —
and otherwise what it offers is its two links: the thing itself, and the sentence of the
workbench that uses or files it. The workbench adds nothing to a thing it did not write.

**A run that produced something says "created", not "modified"** (`ADR-0140`). The settings row and
the corner notice both report three kinds of asking in the same order the rules have: entries the
application wrote (`已经替你写了 1 条`), files it created (`已经替它新建 1 个文件：…`), and changes it
did **not** make (`它请求修改：…（没有替你改）`). A creation that did not happen says why
(`（没有替你建：已经有一个同名的了）`) rather than going quiet — the same rule the rest of the
interface follows about refusals: name the reason, never leave an absence.

**A workbench names who produces its output** (`ADR-0141`). The row that names the output says who
makes it — `由「字数统计」产出` beside the title — and 谁产它 is the select that changes it:
`agent 编排` plus the installed plugins, because that is one answer out of a list the file already
defines, which is the same reason 收到 is a select (`ADR-0131`). The header offers **one** action and
the file decides which: 「让 agent 编排一遍」 when no producer is named, 「让「字数统计」产一遍」 when one
is. A named producer that is switched off, missing, or a list that could not be read is **said**
(`· 还没启用` / `· 这台机器上没装` / `· 插件清单没读到`) and offers **no** button at all: there is no
quiet fallback to the agent pass, because a button that does something other than what the file says
is a button that lies. What a producer makes is a file of its own (`ADR-0140`), so the output note
stays the person's own text, and a run's answer appears under this row in the same words the corner
notice uses (`已经替它新建 1 个文件：…`).

**A row in the panel is a link like any other** (`ADR-0138`). It carries `data-org-link`, so the
window's one hover preview finds it (`ADR-0056`); it keeps its label, the sentence the link is in,
and 收到/已经在工作台上; and it gains **one** control, 顺着这条看下去, which moves the panel rather
than the workbench. The header says which document is open and offers 回到工作台 whenever it is not
the board — walking away without a way back is a trap. The sub-line changes with the answer:
`它自己的 [[…]] 都在这儿…` for a card, and `这篇还不在工作台上：你可以顺着看，也可以把它收到文末。`
for a document that is not on the board, because reading a document must never look like putting
something on one.

**A canvas carries its zoom in one corner, and a map only when the map helps** (`ADR-0137`). Top
+right: one small translucent control (`bg-bg-base/90`, a hairline, `shadow-card`) holding `−`, the
percentage, `+` and 适应 — the percentage is itself the button that returns to 100%, because that is
what a hand wants after a pinch. Bottom-left: the minimap, and **only when the content is larger than
the window** — a map of a picture that already fits is decoration, which is the rule every section
here follows. It draws the cards in the muted tone and the workbench's own two in the brand tone, and
the window as a **dashed** rectangle so it is never mistaken for a card.

**A surface you can drag is still a surface you can click** (`ADR-0131`). A card cancels
`pointerdown` so that a drag stays a drag, and a cancelled `pointerdown` is a browser that never
fires `click` — so the canvas finishes the gesture: a pointer that travelled less than 4px is a
tap and opens the link under it — or fires the control under it, which is how the expand button
works at all (`ADR-0133`) — ⌘/Ctrl/Shift opens the link in a new tab, and anything further moves
the card as before. Nothing on a canvas card is a control the pointer cannot use; keyboard
activation was never affected.

**The background is where the canvas is moved** (`ADR-0131`). A card stops the gesture and moves
itself, so everything that reaches the surface is a pan — which is how the cards a narrow window
cannot show are reached at all. Both gestures were measured in a browser rather than assumed:
the probe that fixed them is the reason the surface moves today, and neither of them is a claim
the design system makes without a number behind it.

### A card feed

Where a collection is browsed rather than searched, it is shown as cards in a
CSS-column feed: two columns on a phone, three above `sm`. Cards are a fixed
shape so the feed scans evenly — a `3/4` cover, a title clamped to two lines, an
excerpt clamped to two, and a footer with tags and a count. Nothing in a card
grows with its content, because a feed is read at a glance and one long note
must not push the rest of the screen away.

**A feed, a list and a workbench canvas show the same preview** (`ADR-0144`). It is one rule
(`shared/lib/text/preview.ts`): the document's own words with structure and markup taken off, the
title it prints above skipped, cut at a sentence or a space, 140 characters. What differs is the
room — two lines in a list row, two on a canvas card, and the feed's clamp on a card — because
that is a layout decision, while *what* a document says about itself is not. A list row is a
name and its preview, and the **name** is the note's title: `aria-label`, never 140 characters of
somebody's note in a link a keyboard has to walk through.

A card without a picture is not empty: the first character of the title sits on
`bg-ui` where the cover would be. Every layout is a choice the user makes once
and the workspace remembers, so the same folder opens the same way on the next
machine.

### A note kept at hand

The documents a workspace pins are drawn **first in the tab strip**, in the order
they were pinned, with a `border-subtle` hairline where the group ends, and the
pin on a pinned tab is pushed: `bg-brand-primary/15` with a `brand-primary`
glyph. On a tab nobody has pinned the same control is `text-disabled` and stays
invisible until the pointer or the keyboard is on the tab, so a strip of nine
names is still a strip of nine names; the space it occupies is reserved either
way, because a control that appears on hover must not move the row it appears on
(`ADR-0109`).

The same list is a **group** in the notes list, under a 「固定」 heading with the
count: the rows keep the shape ordinary rows have, and the only control the group
adds is the way out of it — 「取消固定」 beside the row in the list layout, over
the cover in the feed layout, which is also the pattern for any group whose
membership is a state rather than an order. A pinned name whose note is not in
the workspace is dropped rather than drawn as a hole.

A tab is also **movable** (`ADR-0110`): the whole tab is what a drag picks up, the
tab being dragged is drawn at half opacity, and the tab under the pointer draws a
2px `brand-primary` line on the edge the pointer's half belongs to. Nothing is
drawn at rest — a line between two tabs that means nothing is worse than no line —
and the half-tab target is what makes one drag able to say *both* "put it here" and
"keep it here": the group a tab is dropped into decides whether it is pinned.

A tab is also a place a **block** can be carried to (`ADR-0111`): while a dragged
block is over it, the tab is filled with the same `brand-primary/15` the pinned
group uses and the pointer becomes a copy cursor. The fill is the whole feedback —
no line, no label — because the block is not being placed *in* the tab, it is being
handed to the note the tab stands for.

### Text that came from another file

**Text that came from another file is drawn in a frame of its own** (`ADR-0168`,
`ADR-0173`). A `#+INCLUDE:` line names a file; where the passage appears, it is
`rounded-card` with `border-border-subtle` on `bg-bg-ui/60`, one `text-label`
line above it saying `来自 <path>` with the path as a link, and then the text —
**read-only by construction**, because a checkbox inside it belongs to the file
the reader is not looking at. On a surface that shows a document (the editor, a
timeline entry card, a hover preview) the passage stands where the directive
was; on the editor the directive line itself stays above it, because it is the
text being edited, while a card shows only the frame — `#+` lines are structure
there, the same rule the previews follow (`ADR-0144`). A line that could not be
expanded keeps its sentence in the warning tone inside the frame rather than
disappearing: a passage that quietly became nothing would be a document lying
about what it is made of.

### Media in an entry

An attachment is content, not decoration: a screenshot renders at its own
aspect ratio inside the card, capped in height (`max-h-80`) and width so it
never pushes the text away, with the same `rounded-card` and
`border-border-default` a card uses. Audio and video are the platform controls,
full width for a recording and height-capped for a clip — a player drawn by hand
would be a worse player with our colours on it. Anything else stays a link the
user can open; nothing is invented for a file type we do not understand.

A **video address** on its own line is drawn as a card that has loaded nothing
(`ADR-0095`): a round `brand-primary/15` play chip, the provider's name, the
address in `text-disabled`, a `brand-primary` 「播放」, and one line under it in
`text-label` — `border-border-subtle` and `rounded-card`, quiet until pressed.
Pressing it replaces the card with the provider's own player in a 16:9 frame, and
the address stays underneath as a link. There is no thumbnail and no title,
because both would be requests: what the card shows is what the file says.

**A file the app will not take is named, with its reason** (`ADR-0145`). Every surface that accepts
a file — the writing box, a drop on the Inbox, a drop, paste or picker on a note — says one
sentence in the warning tone: `没有收下「clip.mov」：太大了（60 MB，上限 25 MB）。`, or
`这种类型不收（只收图片、音频、视频与 PDF）`, or `它是空的`. Several files are counted by reason and
the names stop at three (`没有收下 4 个文件：2 个太大、2 个类型不收（a.mov、b.mov、c.zip 等）。`) — a
list of thirty names is not an explanation, and `这些文件` leaves somebody looking at three of them
and guessing. The sentence sits where the gesture happened, not in a corner
(`ADR-0090`/`ADR-0093`), and **a refusal does not take the rest of the gesture with it**: the files
that are storable still land, and a clipboard that carried text *and* a file still pastes the text.
The rule and its explanation are one function (`refusalFor`), so no surface can refuse a file and
describe it as something else.

## 8. Accessibility

* Focus is always visible, and focus order follows reading order. The indicator
  follows the control's own shape rather than the box it happens to be drawn in
  (§7), because a ring that disagrees with the shape under it reads as a drawing
  mistake rather than as "you are here".
* A checkbox is a real `<input>` with an accessible name — including the ones
  rendered inside an entry. Every control has a name a reader can be told; an
  icon-only button is a picture without one.
* Media inside an entry is a real media element, and it is named: an image
  carries the file name as its alternative text, a recording carries it as its
  accessible name, and a transcribed recording carries its transcript as a
  caption track — the entry's own text, offered to the player rather than a
  second copy of it. A recording that has not been transcribed has no captions,
  and that is stated where the player is built rather than assumed away
  (`F-CI-005`). Both halves are measured on the packaged application by
  `scripts/media-captions-probe.mjs` (`node scripts/media-captions-probe.mjs`):
  it reads the entry's words back **out of the track**, and fails if a recording
  without a transcript carries a track anyway (`ADR-0227`).
* Asynchronous answers announce themselves (`role="log"` for a conversation,
  `role="status"` for a notice).
* Menus: `Escape` closes and returns focus to the trigger, arrow keys move
  between items, `Tab` leaves. The menus this rule is about are opened and
  pressed — with the caret walked into them first — by
  `scripts/menu-keys-probe.mjs` (`node scripts/menu-keys-probe.mjs`; it drives
  the packaged application, so build first), so adding a menu is a row there
  rather than a thing to remember (`ADR-0223`).
* Where you are within a set of things is stated, not only drawn: one row of a
  note's outline carries `aria-current="location"` — the current location in
  this document, which is the value ARIA defines for it (R53, `ADR-0069`) — and
  a destination in the rail carries `page`.
  These four promises — names, focus order, the rail's `page`, the outline's
  `location` — are measured on the six screens by
  `scripts/accessible-controls-probe.mjs`
  (`node scripts/ui-probe.mjs scripts/accessible-controls-probe.mjs --seed demo`,
  `ADR-0226`), so a control that loses its name fails a probe by name.
* A hit target is what the **finger** hits, not what the eye sees (`ADR-0225`).
  The floor this product holds is **24px** — WCAG 2.2 AA's Target Size
  (Minimum) — and **28px** is the aspiration: the probe prints how many controls
  sit between the two (61 of 178 when this was written, registered as `G3` in the
  backlog). A control drawn smaller than the floor carries `data-hit-target` and
  gets an invisible ring around it (`index.css`), never wider than the gap to its
  neighbour — a ring that grows into the next control steals its clicks. Real
  targets are measured, with the caret walked out of each control in four
  directions, by `scripts/hit-target-probe.mjs`
  (`node scripts/ui-probe.mjs scripts/hit-target-probe.mjs --seed demo`). A
  control that cannot hold the floor without a design decision is marked
  `data-hit-target-pending` and named in that probe's output rather than passed
  over. And the controls on a card do not depend on hover to be reachable.

## 9. Words in the interface

* **Dates are written as they are spoken**: `2026年9月7日 周一` in a heading,
  `9月7日 19:59` on a card (`formatJournalDay` / `formatCardDay`). The ISO
  spelling is a file name, not a label — and that is measured:
  `scripts/spoken-dates-probe.mjs`
  (`node scripts/ui-probe.mjs scripts/spoken-dates-probe.mjs --seed demo`,
  `ADR-0229`) walks the six screens for `YYYY-MM-DD` in labels, subtracting the
  editor, rendered Org text, clipped previews and paths (where the spelling
  belongs). It found seventeen rows printing `2026-09-17`; the count is held at
  zero now.
* **Counts** are `text-label` with `tabular-nums`, and never a sentence — a
  number that changes in place must not push its neighbours around. The half a
  machine can decide is measured by `scripts/count-style-probe.mjs`
  (`node scripts/ui-probe.mjs scripts/count-style-probe.mjs --seed demo`,
  `ADR-0230`): every element whose whole text is a count has to carry
  `tabular-nums` (109 of them across the six screens, and it found the two that
  did not).
* **Empty states** say what to do next, in `text-secondary`, in one line. The
  content half is `first-visit-probe.mjs`'s (`ADR-0181`); the level and the line
  are measured on an empty workspace by `scripts/empty-state-probe.mjs`
  (`node scripts/ui-probe.mjs scripts/empty-state-probe.mjs`, no `--seed`,
  `ADR-0231`) — it found the notes page's sentence one level too quiet
  (`text-text-disabled`) while the four other screens agreed with this rule.

## 10. Logo

Logo assets live in `docs/assets/logo/` (app icon 512, splash 256, navbar 48/32,
about 256/128), as SVG. Do not recolour, stretch, rotate or add effects to the
mark; keep clear space around it at least the height of its own counter. When
the application needs one, copy it into `apps/web/public/` rather than linking
into the docs tree.

The mark is not only the web's: **the desktop shell's icons are drawn from it**
(`ADR-0242`). `apps/desktop/scripts/make-tray-icons.mjs` reads this SVG — canvas,
corner radius, colour, letters, font size — and writes `apps/desktop/assets/`,
so redrawing the mark means re-running
`pnpm --filter @orgdown/desktop make-icons`; `scripts/check-desktop-bundle.mjs`
then reads the delivered `.icns` and fails if the icon is not this colour, and
`apps/desktop/src/icons.test.ts` re-runs the script and holds the committed PNGs
against what it draws. The
tray images are the letters alone and monochrome, because macOS tints a
"Template" image itself and a sixteen-pixel square is a blob.

## 11. What is deliberately not here

* **A second showcase application.** See §1.
* **Values restated.** A document that repeats `#5856D6` is a document that will
  one day disagree with the token. Read the token.
* **Prose that a story can show better.** Layouts, states and spacing are
  demonstrated beside the components they belong to.
