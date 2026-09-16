# ADR-0142: A Header at 320px Keeps Room for Its Title

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `G1` — 响应式的收尾)
* **Scope**: `apps/web` (`pages/NotesPage.tsx`, `pages/NotePage.tsx`,
  `features/calendar/components/CalendarToolbar.tsx`); `F-OE-005`, `F-OI-006`;
  `ADR-0123` (the shell has two shapes, and headers wrap rather than squeeze), `ADR-0059`
  (the measure)

## Context

`ADR-0123` gave the shell a second shape below `lg` and fixed the timeline's header. It also
wrote down what it had *not* looked at: **320px, landscape phones, and the pages whose headers
were only ever seen at 390**. The user's ask that started this line of work was the same one
("让应用在各个尺寸的显示设备上都可以高效的操作"), so the gap was measured rather than assumed:
the demo workspace, nine routes, four window sizes (320×640, 360×720, 390×844, 640×320), every
element whose box left the window, and whether the thing that stuck out could be reached by
scrolling.

Three defects were real, and all three had the same shape — a header **squeezes instead of
wrapping** when the controls beside its title do not fit:

| Route at 320px | What was measured |
| :--- | :--- |
| `/notes` | the heading 「笔记」 was **33px wide and 82px tall** — one character per line — because the seven controls beside it took the rest of the row |
| `/notes/技术调研` | the note's name was **0px wide and 164px tall** (vertical text), and its action row's right edge sat at **396px in a 320px window** — 导出, 删除 and 回到笔记列表 could not be pressed at all |
| `/calendar` | the period was **0px wide**, and the size switcher's right edge sat at **399px** — 月 and 年 were unreachable |

Everything else measured clean: the timeline (fixed by `ADR-0123`), the review, the tasks page's
list switcher and the insights heatmap (both sideways-scrollable regions — measured as
`scrollWidth > clientWidth`, so their right-hand items are reachable by swiping), the workbench
canvas (panning is its own gesture, `ADR-0127`/`ADR-0131`), and **no horizontal document
overflow anywhere** (`scrollWidth - clientWidth = 0` on all 36 route/size pairs).

## Decision

### 1. The rule `ADR-0123` §4 set for the timeline applies to every header

**A header wraps; it never squeezes its title.** The mechanism is the same one: `flex-wrap` on
the header, and a title that keeps a floor under its width instead of being allowed to collapse
to nothing.

### 2. A title that is a fixed word keeps its own width; a title that is a document's name keeps a floor

* `/notes`: the heading is the literal 「笔记」, so the block holding it is `shrink-0` — it
  cannot be squeezed, and the controls wrap under it.
* `/notes/:slug`: the title is somebody's text, which may be longer than the window, so
  `shrink-0` would be wrong (an unshrinkable, unbreakable block is how a header starts
  overflowing). It gets `min-w-[8rem] flex-1`: at least room for a few characters, and the rest
  of the window when the actions have wrapped off its line.

### 3. An action group wraps, and does not refuse to shrink

The note page's thirteen actions were `shrink-0`, which keeps a group's full width — the exact
reason it ran off the window. It is now `flex-wrap justify-end gap-1`: on a wide window it is the
same row it was, and at 320px it becomes rows of actions, all of them reachable. The same
sentence is why the notes list's control group wraps.

### 4. The calendar's toolbar keeps its period, and lets its controls flow

The period is what a calendar toolbar is *about*, so it is `min-w-[6.5rem] flex-1 truncate` — a
floor and an ellipsis, never a collapse. The controls then wrap: at 320px the toolbar is
「新建 / 订阅 / 2026年9月」, then「‹ 今天 ›」, then the 日/周/月/年 switcher; at 640px and above
it is the single row it has always been (measured: 640×320 unchanged, one row, nothing off
screen).

## Consequences

* Measured after the change, the same probe, the same four sizes and nine routes:

| Route at 320px | Before | After |
| :--- | :--- | :--- |
| `/notes` | heading 33×82 (vertical) | **66×41**, controls on a second row |
| `/notes/技术调研` | title 0×164; 3 actions off-window (right edge 396) | **272×41**; no action off-window |
| `/calendar` | period 0px wide; 月/年 off-window (right edge 399) | period **204px**; every control on screen |

* No route at any of the four sizes has horizontal overflow, and every element that leaves the
  window is either a sideways-scrollable region or the workbench canvas — both of which are
  reachable by an existing gesture.
* The `lg` shape is untouched: the same probe at 640×320 and the existing tests at desktop sizes
  show one-row headers and one-row toolbars, so the phone shape costs nothing above `sm`.
* The rule is now one sentence for the next page someone adds: **a header wraps, and a title is
  never the thing that gives way** — with the two floors (`shrink-0` for a word of ours,
  `min-w-[…]` for a name of the user's) as the only choice to make.
* **Named, not hidden**: landscape *phones* are covered here only at 640×320; a 320px-tall
  window with a keyboard open (which shrinks the viewport below that) has not been measured, and
  neither has a long note title at 320px (a name longer than the window wraps, and how many
  lines it should be allowed to take is a decision nobody has needed yet). The chat sheet and
  the dialogs were not re-measured at 320px either.

## Alternatives considered

* **Collapse the extra actions into one 更多 menu on narrow windows** (the note page keeps ten
  icon buttons). Rejected for this slice: it hides what is there behind a tap, which is the
  property this interface has been careful about (the same reason the list's order buttons are
  two visible buttons rather than a menu), and the wrapped rows already put every action one tap
  away. If the action row grows again, the menu is the next decision — and it would be its own
  record, not a side effect of a layout fix.
* **Make the calendar toolbar scroll sideways** like the tasks page's list switcher. Rejected:
  the tasks switcher is a list of lists that a person scans, while a toolbar's rightmost control
  is the size switcher — hiding half of it off-screen makes the *current scale* invisible, and
  the scale is a fact the toolbar has to state.
* **Put the period on its own line at every width below `lg`.** Rejected: at 640×320 the one-row
  toolbar fits and is what landscape wants (vertical space is the scarce axis there); a full-width
  title line would spend 40px to say nothing new.
* **Hide the period entirely at 320px** (the switcher already says which scale). Rejected: the
  period is how you know *which* month you are looking at; a calendar without it is a grid of
  numbers.
* **A single global rule in `index.css`** (e.g. `header { flex-wrap: wrap }`). Rejected: headers
  differ in what they may give way — a word of ours, a name of the user's, a period — and a
  global rule would silently change the pages that were measured and are fine.

## Compliance

* `apps/web/src/pages/NotesPage.test.tsx` — the header wraps, the heading keeps its own width,
  and the control group wraps (jsdom lays nothing out, so the test holds the rule the probe
  measured).
* `apps/web/src/pages/NotesPage.test.tsx` (`NotePage`) — the note header wraps, the title block
  carries its floor, and the action group wraps and no longer refuses to shrink.
* `apps/web/src/pages/CalendarPage.test.tsx` — the toolbar wraps, and the period carries its floor.
* Measured on the running application: the table in Consequences — four sizes, nine routes,
  every element that leaves the window classified as reachable or not; screenshots at
  `/tmp/narrow-320-notes.png`, `/tmp/narrow-320-note.png`, `/tmp/narrow-320-calendar.png`.
* `pnpm verify` — the whole gate.
