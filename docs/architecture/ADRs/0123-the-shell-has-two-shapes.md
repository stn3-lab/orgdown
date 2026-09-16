# ADR-0123: The Shell Has Two Shapes

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`shared/components/layouts/{Layout,CompactBar}.tsx`,
  `widgets/app-sidebar/AppSidebar.tsx`, `features/universal-chat/components/ChatPanel.tsx`,
  `pages/JournalPage.tsx`, `features/open-documents/components/DocumentTabs.tsx`,
  `features/agenda-reminders/components/ReminderNotice.tsx`,
  `features/external-change/components/ExternalChangeNotice.tsx`,
  `app/styles/index.css`); `F-OE-005`, `F-CI-001`, `F-IA-009`;
  `ADR-0034` (the stream's controls), `ADR-0089` (the tab strip), `ADR-0059` (the measure)

## Context

The shell was built for a desktop window and never asked what happens below one. Measured on
the running application, one page at a time, with the pointer a mouse:

| Window | Rail | Compact bar | Timeline heading | Timeline date | Horizontal overflow |
| :--- | :--: | :--: | :--- | :--- | :--: |
| 390×844 (phone) | **not drawn** | — | 3 lines tall (vertical text) | 3 lines | none (a 394px header in a 390px window) |
| 768×1024 (tablet) | drawn, 256px − content 512px | — | one line | one line | none |
| 1024×768 | drawn | — | one line | one line | none |
| 1280 / 1440 / 1920 | drawn | — | one line | one line | none |

Three of those numbers are defects rather than preferences:

1. **Below `md` the rail was simply not drawn**, and nothing replaced it. On a phone every
   destination but the page in front of you was unreachable: the journal, the notes, the tasks,
   the calendar, the review, the statistics, the views and the settings. Two pages carry their
   own `md:hidden` buttons (a tasks link, a search toggle), which is a patch on two pages
   rather than a shell.
2. **The chat panel** was `hidden md:flex` as well: its command could be pressed on a narrow
   window, the state would flip, and nothing would appear.
3. **The timeline's header** put a 40px title and six controls on one line; the title was
   squeezed into vertical text and the date into three lines, and the header's negative margin
   (`-mx-6`, written for a 24px padding) hung it 4px outside the window.

Two more things were true of the whole interface and only show at a touch screen:
**four families of controls are revealed on hover** — an entry's commands, a day's fold
chevron, a tab's close button, a saved view's remove button — and a finger has no hover to
give. And a 256px rail beside a 768px document needs 1024px before the document even fits
the measure `ADR-0059` asks for.

## Decision

### 1. The shell's shape changes at `lg` (1024px), not `md`

The rail is 256px and the document column asks for 768px. Below 1024 the two cannot both be
true, so the rail is not a column there — it is the drawer of the compact shell. Above 1024
nothing changes: rail, document, tab strip (`ADR-0089`), and the ruler, which already appeared
at `lg`.

### 2. The compact shell is a bar at the bottom and the rail as a drawer

`CompactBar` (`shared/components/layouts`) draws:

* four destinations — 时间线, 笔记, 待办, 日历 — one tap away, in the rail's own order, with the
  current one in `brand-primary`;
* **更多**, which opens the rail itself as a drawer over a blurred backdrop.

The bar is deliberately **not** the rail's list. A bar holding every destination is a rail
lying on its side, and the rail's own rows (the four task lists, the views, the counts) do not
survive being five columns wide. What makes this safe is that the drawer is literally
`<AppSidebar variant="sheet" />`: one component, two shapes, so the two navigations cannot
drift apart. Choosing anything in the drawer closes it — the drawer is a way to arrive, not a
place to stay.

The window's column pays for the bar (`pb-14 lg:pb-0`), so the last line of a page is never
behind it, and the two bottom-corner notices move above it (`bottom-16 lg:bottom-4`).

### 3. The chat is a sheet when there is no room for a column

`ChatPanel` is the third column at `lg` and a full-window sheet below it, with its own close
button as the way back. It used to vanish below `md` while its state stayed on, which is the
one shape a panel must never have.

### 4. A header wraps instead of squeezing

The timeline's toolbar is `flex-wrap`: title and date keep a line of their own and the controls
drop to the next one when the window is narrow. Its negative margin now matches the padding the
column actually has (`-mx-4 px-4 lg:-mx-6 lg:px-6`), which is what the 4px overhang was.

### 5. A control that waits for a pointer exists for a finger

`index.css` gains one rule — `@media (hover: none) { [data-hover-affordance] { opacity: 1 } }` —
and the four families of hover-revealed controls carry `data-hover-affordance`. The rule the
pointer gets is unchanged (`ADR-0034`: a stream does not wear a toolbar per entry); a touch
screen simply sees them, because there they are the only way to fold a day, close a tab, edit
an entry or remove a view.

## Consequences

* Measured after the change, same probe, same sizes:

| Window | Rail | Bar | Timeline heading | Date | Overflow |
| :--- | :--: | :--: | :--- | :--- | :--: |
| 390 | no | **yes** | 141px, one line | one line | none |
| 768 | no | **yes** | one line | one line | none |
| 1024 | yes | no | one line | one line | none |
| 1280 / 1440 / 1920 | yes | no | one line | one line | none |

* The drawer puts the whole rail — summary, both destinations with counts, the four task lists,
  the calendar, the review, the views, the chat and the settings — one control away on a phone,
  measured: the drawer's rows are the rail's rows.
* Touch: with `hasTouch` emulation, `(hover: none)` and `(pointer: coarse)` both match and the
  four affordance families report `opacity: 1`; with a mouse they report `0` until the pointer
  arrives.
* The compact shell is a **second shape** for a phone or a narrow window, not a mobile
  application: the ruler is still absent below `lg` (it needs 64px beside a column), the task
  page still carries its own list switcher, and nothing here makes the app work on a 320px
  window — that has not been measured.
* **Named, not hidden**: the desktop breakpoint is a measured decision, not a design-system
  token; 320px, landscape phones, and the pages whose headers were only checked at 390
  (notes, tasks, calendar, review, insights have no wrapping header today) are the next
  measurements if this grows further.

## Alternatives considered

* **Keep the drawer only** (a menu button in each page header, no bar). One more tap for the
  four places a phone is used for, and one more control in headers that are already crowded —
  measured at 390, the timeline's header has room for a title and a row of six controls and no
  more.
* **A bottom bar with every destination.** Rejected: five 78px columns cannot hold "我的一天",
  "本月视图" or a count, and the rail would then be a list nobody sees. The bar names the
  places; the drawer holds the list.
* **An icon-only rail between `md` and `lg`.** Considered, and it is what most editors do. It
  was rejected for what the rail *holds*: the four task lists and the saved views are names, not
  icons, and an icon rail would either lose them or grow a hover menu — which a touch tablet
  cannot use. The drawer shows the same list, with its names.
* **Switching the shell in JavaScript** (a media query in React). Rejected: the application has
  no JS breakpoints today, and a shell that is drawn by CSS cannot be wrong on first paint.
  The cost is that both shapes exist in the DOM; tests that mean the rail's own row now say so.
* **Rotating the title vertically** on a phone instead of wrapping the header. Rejected: the
  title is a place name to read, not a spine label, and the date beside it would still have
  wrapped.

## Compliance

* `apps/web/src/app/App.test.tsx` — the compact bar carries 时间线 / 笔记 / 待办 / 日历 and 更多;
  更多 opens the work-space drawer; choosing a row in it navigates and closes it; the rail's
  own rows are still reachable from the rail (the two tests that click 笔记 now say which one
  they mean); the shell's column classes are `lg:`, not `md:`.
* `apps/web/src/widgets/app-sidebar/AppSidebar.test.tsx` — the rail is still the window column
  with its foot on screen at `lg`.
* Measured on the running application (`docs/guides/ui-probes.md`, the `demo` dataset): the two
  tables above, the drawer screenshot at 390, and the touch-emulation opacity check.
* `pnpm verify` — the whole gate.
