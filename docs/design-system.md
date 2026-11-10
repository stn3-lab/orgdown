# OrgDown Design System

This is the contract for how the interface looks and moves. It is short on
purpose.

The visual baseline is the Mist prototype in `docs/design/prototype/`. Craft is
an interaction reference only: OrgDown borrows the idea that the rail changes
its subject with the current function, not Craft's material, geometry, type or
window composition.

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

OrgDown is **one translucent plane with one work card on it, under the window's
own chrome** (`ADR-0266`, `ADR-0268`, `ADR-0317`). The host window is the only
window; the application fills it with a soft neutral stage, the rail paints
nothing, and all work happens on a single card resting above that plane.
Structure comes from bands, rules and whitespace, not from a card around every
section. There is one indigo accent, one neutral ramp, and no warm surface.

| Layer | Rule |
| :--- | :--- |
| Chrome | The host owns the window; the renderer owns only its viewport. The plane is the translucent `--app-surface` described under Background; the rail is a **160–320px resizable transparent column (default 176px) with no divider or material**, and the work card is the only large paper object, at an 18px radius with one restrained ambient shadow (`ADR-0266`, `ADR-0268`, `ADR-0317`). The rail opens with a **logo and `OrgDown` wordmark**, then 随记 / 文稿 / 待办 as **14px marks beside 13px words**, a compact 回看 row when the workspace has activity, and 设置 at its foot. The mark is the configured-home control and omits the old tagline (`ADR-0340`). The active function adds one quieter map beneath the destinations (`ADR-0313`): task lists under 待办, all documents and pinned documents under 文稿, and settings sections under 设置. On an open document, the document's outline replaces the 文稿 shortcuts (`ADR-0325`). It keeps the same 32px global-navigation rows, 14px marks, 13px words and controlled surfaces; it is never a second panel or card. Every primary destination keeps the same raised selected pill whenever its subtree owns the address. Its contextual child separately names the current location, so 随记, 文稿 and 待办 cannot teach three different hierarchy rules (`ADR-0342`). The address's `list` or `section` query remains the source of truth. The page-local task switcher and settings margin are the fallback below `lg`; while the rail is visible they are hidden so the same choices never compete in two columns. The desktop rail can be folded and restored from the first leading control in the window chrome (`ADR-0317`); folding animates width and opacity, removes the rail from the accessibility tree with `inert`, and leaves the page-local maps available. Its inner edge is a keyboard-accessible separator: drag changes the width between 160px and 320px, arrow keys step it by 8px, and double-click returns to 176px; the work card absorbs the remaining width rather than the reading measure growing without a limit. The open chat dock is the same kind of resizable plane column, **280–560px wide with a 360px default**; its handle sits on the work card's right edge and the rail's handle on the card's left edge, so both read as the card boundary rather than as gaps in the stage. Above both rail and card stands the window's **46px chrome row** (`data-app-chrome`, `ADR-0317`, `ADR-0319`). It is one drag strip: sidebar fold, 后退 and 前进, open-document tabs, 搜索 and 对话. Chrome and rail copy uses caption-size secondary ink and regular weight so the document remains the visual centre. The leading controls keep their order when the rail folds; 后退 and 前进 are disabled when that direction has no entry. The first open-document tab begins on the work card's leading edge, matching the shell's `10px` gap after the rail at every rail width. There is no fixed Home tab. Only open documents add tabs: 随记 / 文稿 / 待办 and every future system surface stay in the rail or compact bar. Document tabs use the shared 32px raised-pill grammar, truncate each title to one line, cap a tab at `13rem`, and close with either their close control or a middle-button click. The row scrolls inside the chrome without creating a window scrollbar; overflow controls appear only when hidden tabs exist in that direction, and the remembered document is kept in view by adjusting the row's own `scrollLeft`. A page's own actions stay in its 46px sticky page toolbar (`data-app-topbar`). macOS Electron uses a transparent `hiddenInset` window with native vibrancy; the chrome reserves room for the native traffic lights and the renderer never draws window buttons, a desktop wallpaper, an outer window edge or a second window shadow. Below `lg` the rail becomes the drawer opened by the compact bar (`ADR-0282`). |
| Stream | 随记 is one **continuous stream**, not a stack of cards. Each entry is a two-column moment: a dashed time capsule in a narrow rail (`09:12`), then a dashed vertical track with a node and the entry text. The text is `text-record` (14.5 / 24) in the document's serif face — a record is a document, so it is read and written in one face (`ADR-0289`) — with no default card fill, radius, shadow or outline; the rhythm is **0 above the text, 4px below it** — one day reads as one passage rather than as a list of separate events — 20px between days and 12px between a day's heading and its first record (`ADR-0271`, `ADR-0273`). Selection or a followed link may tint the row, but it never restores a card edge. The commands appear on hover or focus. The desktop rail carries the clock; a phone hides that rail and prints the full stamp (`2026年9月14日 周一 09:12`) above the text. `ADR-0034`'s reason survives the change: a permanent toolbar on every row would turn reading into scanning controls. Days are separators, and today has one like every other day (`今天 · N 条随记`); its disclosure chevron is centred on the date rather than baselined, and holds a 16px box of its own, so folding a day never moves the heading (`ADR-0273`). The stream reads **forward only** (`ADR-0269`, `ADR-0272`): a diary, newest at the bottom, with no second reading to choose. The composer is a record row at the live end — `现在`, a dashed track, a hollow node and **two rows of writing** — and sticks to the bottom of the column; once the reader is 120px away it detaches into a **panel of its own**: a 12px radius, `prompt-surface`, one hairline, the overlay shadow and a single word (`现在`). The slot it stands in is the card's own paper — `bg-bg-content`, with its 8px of spacing inside the painted area rather than above it — because the row is sticky while it is still inline: at sixty pixels from the live end it has not detached yet, and a slot that painted nothing let the record it was scrolling over — a checkbox, usually — show through the box being written in (`ADR-0276`). Detached, the panel paints `prompt-surface` over that paper; there is no gradient in the slot, because a fade only lets the row underneath show through. The stream itself is an isolated stacking layer, so the slot's `z-[4]` is above every record: a record's 24px hit target carries `z-10`, and without that isolation it was painted over the panel (`ADR-0276`). The prompt **wears no focus ring**: it holds the caret whenever it is on screen, so a ring around it would be permanent frame. It states focus with the caret and with its axis — the dashed rule under the words, and the dashed capsule around `现在`, go solid while it writes (`ADR-0273`). While it is detached the page offers **`回到最新`** — a 32px pill, one 16px arrow and one word, standing 10px over the composer — which returns the reader to the live end and disappears on arrival (`ADR-0271`, `ADR-0273`): it is the one control that moves the reader somewhere they cannot see, so it says where it goes. A row names itself only when it is **more than a capture**: `读到这里` for an entry captured from another document, `下一步` for a checkbox; a plain record carries no label. Above the stream the page's name is drawn with its counts (`N 条本周 · N 条今天`), and a sticky row of three tags — 全部, 下一步, 读到这里 — narrows what is read (`ADR-0283`): the two marked tags are readings of the marks the rows already carry, each with its count, and nothing about a record is stored to make them possible. A page carries no introductory prose: it arranges, it does not explain. Beside it stands a **pinned** (`fixed`, at the x its column measured) **ruler of days**: evenly spaced graduations, newest at the top, the first of a month drawn longer and the first of a year longer still, a day something was written on drawn in amber and thicker than the one-pixel grey of an empty one, the reader's position solid and a size larger, the graduation under the pointer magnified with a falloff over its neighbours (the dock effect) with a preview of that day's records beside it, and a click that scrolls those records to the middle. Even spacing is the point: a gap in the journal has to look like a gap. Every graduation is drawn inside a **lane of its own** and grows by `transform`, so neither the dock nor the change of position can move the one a pointer is on; the ruler does not move with the text, and the wheel over it is handed to the column explicitly — it is outside the flow, so it is outside the scroll chain. A span longer than the window is re-grained (days sampled, months and years always kept) rather than truncated. **A record is always the editor while it is in reach** (`ADR-0291`): the row mounts its editor within 800px of the window and releases it beyond 1600px, a farther row draws the same text with the reading renderer, and clicking that reading opens the editor under the pointer. Typing rests for half a second and writes, leaving the row writes at once, and an emptying edit is refused — the card says the record is empty and offers the delete rather than writing a blank line. Choosing records writes first and turns the reading into the choice, with no overlay. A reader at the live end is not moved by the rows mounting around them: only a gesture — a wheel, a finger, the scrollbar, a page key — counts as leaving, because the mount swap and the browser's own corrections move the column too, and scroll anchoring is off in the content column for the same reason.
| Journal margin | The journal's second column (`--app-context-width`) holds 继续工作 — the note the window has open, by title — 选中的记录 when exactly one record is chosen, with that record's own destinations 成待办 / 成文稿 / 加入今天, and 机器建议: the first related entry with the reason it is related. It is drawn only when it has something to say, so a visit with no open note and no selection reads in one column (`ADR-0283`). |
| 光阴 | One page for the week (`/insight`), reached from the rail's 回看 card (`ADR-0288`). It opens with **the week the header names, counted** — 随记 / 计时 / 到期, three numbers in one rule-bounded band (`StatGrid`, `ADR-0284`) — because the reader's first question about a week is what it held; the cumulative statistics follow, and the calendar that answers the second question, which day, stands under them. Each number is read from a file, the journal read is limited to the buckets that can hold those days, and there is no 深度: nothing says which minutes were deep work. Around that band the calendar keeps **Apple Calendar's structure and gestures** (`ADR-0033`): day/week are an hour grid with an all-day row and a red "now" line, month is a six-week grid whose selected day lists below, year is twelve shaded months, and the surface carries a calendar list on the left. Colours are Apple's own system colours from `packages/design-tokens` — indigo for appointments, teal for plans, red for deadlines and for today/now, grey for recorded time, amber for a subscribed calendar — because the calendar is the one place where colour *is* the information. An imported event is the one thing on the grid that is **not a link**: it is somebody else's calendar passing through (`ADR-0037`), so it is drawn as text, cannot be dragged, and is never written down — but the **day list under the month** gives that row one control, 收到我的日历, which copies it into the user's own files under the feed's identity (`ADR-0148`); once kept, the row says 已经在你的日历里 instead of offering to keep it twice. The subscription's own state — which calendar, how many items this period, or exactly what went wrong — is one line under the toolbar rather than a toast, because a broken address is a thing to fix in place. The 整理 and 发现 readings, and the agent proposals they carried, are gone (`ADR-0288`); what they counted — the totals, the time report, the heatmap and the tag vocabulary — stands above this calendar on the same page. |
| Review · readings | 整理 opens with a **numbered ledger** of the agent's proposals (`01`, `02`), each row carrying its title, its reason, the records it was given, where accepting would put the result (会新建一篇文稿) and its two actions — 整理成文稿 and 不是一件事 — with the count and the button that asks the agent in its heading; 该重看的文稿 and 还没用过 follow it as reference rather than as the reason to scroll (`ADR-0284`). A proposal is refused with 不是一件事, not deferred: the product has no deferral for one. 发现 opens with **one lead** — the first revisit drawn at reading size in the content serif, the rest staying rows under it — because the list is already ranked and a reader who stops after one row should have stopped at the strongest. Both views keep every number they already had, under the lead. |
| Menus | An overflow menu is drawn in a **portal on `document.body`**, positioned from its trigger's rectangle (`shared/components/OverflowMenu`). Two things in this interface force it: lists clip their rows (`overflow-hidden`, for the card's rounded corners) and a pressed card scales itself (`active:scale-[0.99]`, which makes it the containing block for a fixed descendant) — either one alone breaks a menu rendered beside its trigger. It follows its trigger on scroll and resize, and flips above it when the window has no room below. |
| Hand-offs | A capture is stored before it asks anything else. One session row may offer `成文稿`, `成待办`, `加进今天`, and `这次先留着`; it never repeats the record's text, because the stream below already shows it. A review row carries the same destinations directly. `这次先放着` is reversible view state and writes nothing. Machine suggestions remain proposals until a dialog shows the output and the user accepts it. |
| Outline | A document's sections are drawn as the document's **tree**, not as a list indented by stars (`ADR-0069`, revised by `ADR-0339`): a subsection is a row inside its parent's row. The default pane uses a 13px step; the narrower window rail uses a **4px step and 24px rows**, keeping outline items visually inside one compact group and preserving horizontal room for the headings themselves. The rail draws **one shared spine** for the complete tree, never a parallel guide for each level: at a 4px step, rules at 9px, 13px, 17px and beyond become a fence rather than a readable hierarchy. The 4px step moves a row's text padding only; every row keeps the same full-width hover/current shape, so the fill's left and right edges do not stair-step with depth. The spine shares the static navigation icon's left edge, and the “大纲” label starts on that same axis. Exactly one row is marked as the reader's place. An open document publishes that tree to the window rail (`ADR-0325`): the rail replaces the 文稿 quick links with 大纲, and the compact drawer carries the same tree. The note page does not add a second outline entrance or reserve a right-hand column for it. The right margin is the **evidence margin**: reference cards occupy it without tabs, and future comments join the same card language. Reference cards are either points (a citation, footnote, image or table attached to a phrase) or segments (a whole-line range); the marker colour distinguishes reference and comment. Document information does not enter this margin: it remains inline as editable Org source (`ADR-0330`). Hover uses one shared evidence key to animate the source mark and card border; no connector line is drawn across the columns (`ADR-0327`). The note's material canvas has been permanently removed (`ADR-0326`), and an old `?view=canvas` address redirects to the body. |
| Scrollport | The window does not scroll. The rounded work card is the card surface and clipping boundary; inside it, **the `[data-main-scroll]` content viewport is the only page scrollport** (`h-screen` + `overflow-hidden` on the `app-canvas`, `overflow-hidden` on `main`, `overflow-y-auto` on the inner viewport). The journal composer is a row of that document, not an overlay parked above it (`ADR-0269`): it stays on screen by `position: sticky` at the live end. The **open-document tabs are not in this viewport**: they share the 46px window chrome (`ADR-0319`), so they stay where they are when the column scrolls and do not change shape with the page. The transparent rail and the chat dock are columns of the shared plane, not of the document: the rail's feet, such as settings, remain on screen at every scroll position. The chat column draws no divider against the work card (`ADR-0317`). Anything that can be taller than the window and is drawn outside that column — a dialog — carries its own scrollport (`shared/components/Modal`). A sticky rail inside a scrolling document was not enough: the document could be scrolled past the end of its content, which dragged the rail off the window. |
| Selection | The current destination is a **neutral raised pill with an inset hairline** (`bg-active-pill`, `text-primary`) on the bare rail and in open-document tabs. In light appearance it reads as white; in dark appearance it is lifted graphite; rail rows may add medium weight. A navigation row uses that same pill fill on hover, so moving toward a destination does not introduce a second, weaker surface language; the inset hairline and ink change the final selected state. A bounded choice drawn on the work card's own paper uses `quietChoiceClass(true, true)` instead: a neutral `bg-nav-selected` fill, `border-default` edge and inset hairline, because a white pill on white paper has no visible boundary. A primary destination keeps that selected pill even while a contextual child is current; the child uses the same neutral family with `aria-current="location"` to name the current place (`ADR-0342`). Open-document tabs keep one UI-font weight across rest and selection, so a selected title does not change width; the pill, not synthetic boldness or monospace substitution, carries the state. The rail's 回看 card marks itself current on `/insight` the same way. Everything else stays neutral until hovered; selection is never a saturated fill. |
| Background | `app-canvas` fills the host viewport with the translucent `--app-surface` plane over two quiet environmental radials and a shallow neutral gradient (`ADR-0317`). The radials are part of the workspace stage, not a simulated desktop: no wallpaper, image, grain or outer window edge is drawn. The chrome row and transparent rail belong to this plane. Pages draw no background of their own; they inherit `bg-content` from the work card. In dark appearance the stage and card use graphite and warm-grey paper (`#242526` and `#2f3031`) rather than blue slate or near-black. The dark ramp stays almost neutral so the native vibrancy, content edge and raised controls remain distinguishable without tinting the whole workspace blue. |
| Surfaces | Content follows three material roles, in this order. **Continuous sheet:** ordinary page content uses `PAGE_SECTION_CLASS`, `PAGE_LEDGER_CLASS` and `PAGE_LEDGER_ROW_CLASS` — rules and whitespace on `bg-content`, never a rounded card around every section, row or suggestion. The default journal, note list, task list and board, review views and settings groups all use this layer. Settings add `PAGE_SETTINGS_SECTION_CLASS`, `PAGE_SETTINGS_GROUP_CLASS` and `PAGE_SETTINGS_ROW_CLASS`; only true overlays are independent objects. **Control group:** `PAGE_QUIET_PANEL_CLASS` belongs to compact tools such as a segmented view switcher or filter cluster; it groups controls without turning them into content. **Independent object:** `PAGE_PANEL_CLASS` is reserved for a form, inspector, floating panel, dialog, evidence card or calendar event — something that can be opened, moved or acted on as a unit. `PAGE_PANEL_CLASS` is not a default for page sections or list rows. The work card uses `bg-content`, `border-content`, the 18px content radius and `shadow-content`; the chat dock shares the surrounding plane, paints no card of its own and has no separating rule. In dark mode inner surfaces separate by colour, and the work card keeps an inset hairline rather than a shadow. |
| Page frame | A system page starts with `SystemPageFrame`, chooses a named archetype (`stream`, `collection`, `tasks`, `overview` or `settings`), then composes `SystemPageToolbar` and `SystemPageBody` (`ADR-0342`). The archetype owns toolbar material, maximum width and centred overflow; a page cannot supply a raw surface or width. `PageShell`, `PageToolbar` and `PageBody` remain the low-level frame for non-system surfaces. `PageActionButton`, `SegmentedControl` and `PageField` own page-action, mutually-exclusive-choice and input-frame interaction states. Working pages render `PageIdentity` as a single `sr-only` `h1`: the rail or compact bar already names the destination, so the paper does not repeat it (`ADR-0316`, `ADR-0319`). A document still owns a visible content title, because the tab names the open document while the title is part of the document. `PageWithMargin` composes a reading column with a second column of `--app-context-width`: the reading column keeps its measure, the margin claims width only on windows with room for it, and the page is centred the same way whether the margin is drawn or not (`ADR-0283`). `PageContentColumn` sets the maximum reading width and centres the remainder when the window grows; content never grows without a measure. The vertical page gutter is deliberately larger than the horizontal gutter, so the document has more breathing room above and below than at its sides. |
| Fills | Secondary areas inside a card — suggestions, related entries, a conversation — use `quiet-surface`, a translucent fill, never another border or shadow. |
| Text | Four levels only: `text-primary`, `text-soft`, `text-secondary`, `text-disabled`. A fifth grey is a bug. |
| Tint | `brand-primary` is an indigo (`#4F5BD5` light, `#ACA4D7` dark): actions, links, tags, focus and the one filled action in a view. The dark accent is desaturated toward lilac so it belongs to the graphite ramp instead of turning the surface blue. Navigation selection uses the neutral `bg-nav-selected` / `bg-active-pill` tokens rather than a saturated fill. |
| Warmth | There is no warm surface. The writing prompt (`bg-prompt-surface`) is a quiet neutral panel; the journal marks where writing starts by its place on the page, not by hue. |
| Appearance | Light, dark or the system, chosen per workspace in Settings and applied through `.dark` on `<html>`. There is no quick light/dark control in the window chrome; appearance belongs with the other workspace preferences. Every material and colour token carries both values, so no component branches on appearance. |

### Interface theme and appearance are independent

An **interface theme** is the visual language: its material system, geometry,
density and typographic proportions. Light/dark is a separate axis. Choosing
dark must not change the interface theme, and choosing another interface theme
must not change whether the workspace is light or dark.

The contract has one source of truth per layer:

| Layer | Contract |
| :--- | :--- |
| Registry | `shared/theme/interface-theme.ts` names the themes this build can render. `mist` is the only entry and the default (`ADR-0266`). |
| Selection | `data-ui-theme` on `<html>` names the interface theme. `.dark` still names the appearance. |
| Workspace | `interfaceTheme` is persisted with the workspace; it is not the export layout's `theme`. |
| Values | `packages/design-tokens/src/tokens.css` maps semantic colour, material and geometry tokens under the theme selector. |
| Components | Components use semantic utilities such as `bg-panel-surface` and `border-border-panel`; they never ask which theme is active. |

Adding a theme means adding its identifier to the registry and a
`[data-ui-theme='<id>']` token block that provides both appearances. It does not
mean copying page markup or adding theme branches to components. The pre-paint
script reads `orgdown.interfaceTheme` so the last choice is applied before React
paints; the workspace file remains the source of truth. Its whitelist accepts
only `mist`, so a workspace that stored `da-vinci` renders Mist immediately
rather than flashing between themes and then falling back.

## 3. Colour

* **Text**: the four levels above. Prose and metadata differ by level, never by
  a hand-picked grey. `text-soft` carries a record's prose and a heading's
  description — the step between ink and muted that the earlier three-level
  scale had to force into one or the other.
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

Every text surface prefers an installed **Alibaba PuHuiTi 3.0**, then the system
stack — SF Pro Text, PingFang SC, Noto Sans SC. A document's body and title, a
record in the stream, the chrome and every list row therefore share one voice;
code keeps a dedicated monospace face. **No webfont is loaded**: the application
must open offline and make no third-party request.

The settings contract is three independent root variables: `--app-font-ui`,
`--app-font-document` and `--app-font-mono`. The existing `font-sans`,
`font-content-serif`, `font-content` and `font-mono` utilities are compatibility
aliases, so a future 设置 → 外观 font picker can override one axis without
touching component classes.

| Token | Size / line height | Used for |
| :--- | :--- | :--- |
| `text-h1-m` | 30 / 36 | A welcome or display title on a narrow screen. |
| `text-page-title` | 26 / 30 | A welcome or display title from `sm` upward. |
| `text-doc-title` | 34 / 37 | A document's title from `sm` upward; it is 28px on a phone. |
| `text-section` | 25 / 32 | A settings section's name (`ADR-0279`). |
| `text-h2-d` | 20 / 25 | A note row, a section heading. |
| `text-h3-d` | 16 / 22 | A subsection inside a card. |
| `text-body` | 16 / 26.4 | Interface prose. |
| `text-content` | 17 / 30.6 | A document's prose; moves with 正文字号. |
| `text-record` | 14.5 / 24 | A record in the stream. |
| `text-small` | 15 / 24 | Secondary prose, list rows, descriptions. |
| `text-ui` | 14 / 20.3 | Navigation, buttons, forms and primary controls. |
| `text-label` | 13 / 19.5 | Timestamps, counts, metadata. Never prose. |
| `text-caption` | 12 / 16.8 | The smallest meaningful annotation. |

`text-record`'s line height is **24px** rather than a fractional rhythm: a
record's checkbox is a 24px label inside the line, and 23.5px made two adjacent
labels overlap by half a pixel — measured by `scripts/hit-target-probe.mjs`.

`tabular-nums` on any number that changes in place, so counts do not jitter.
Segmented choices carry it too, since `3 / 7 / 14 / 30 天` are numbers in a row
that changes.

The scale is measured in both directions by `scripts/type-scale-probe.mjs`
(`node scripts/ui-probe.mjs scripts/type-scale-probe.mjs --seed demo`,
`ADR-0233`): it reads the declared names out of
`packages/design-tokens/src/tokens.css`, checks that each one **computes** to its
declared size in the page (a token nothing uses generates no CSS at all — the
probe names that failure), and then checks that every piece of text the seven
routes draw is one of those pairs. Measured: **twelve pairs effective** and
**892 texts inside the scale, none outside**.

The prototype and future interface work also follow
[`docs/design/typography.md`](design/typography.md): readable sizes, a `12px`
floor for meaningful text, relative reading measures, checked contrast, bounded
display type and no viewport-proportional body copy.

`text-content` starts at 17px and moves with the workspace setting 正文字号
(小/默认/大 → 16/17/19). `text-small` moves with it, so a code block or a table
cell stays in proportion to the prose around it; `text-label` does not, because
metadata is not prose. The interface keeps `text-body`, so making the text
bigger does not enlarge every dialog (`ADR-0059`).

**Writing and reading are the same text** (`ADR-0055`). The editor is drawn in
`font-content-serif` at `text-content` with `--text-content--line-height`, so
the same sentence keeps its face and its rhythm when a note is opened for
writing. Until that rule existed, CodeMirror's base theme drew the editor in
`monospace` at 16/22.4 while the reading surface used the content face at
17/26 — the same sentence changed face when a note was opened for writing.
Headings may add a slightly larger gap before the next paragraph than ordinary
paragraph-to-paragraph rhythm, but only enough to make the section boundary
readable; the body remains the visual centre. The Org source owns that gap:
blank lines around a heading are already a full line, so the editor does not
add a second heading-sized space when one is present. It adds only a small
fallback on a side where the author did not write a blank line (`ADR-0334`).

In the CodeMirror surface that gap is **padding**, never a vertical margin on a
line. CodeMirror measures each line's border box for pointer placement,
virtualization and scrolling; a margin paints space that its height map does not
count, and the error accumulates down a long document. The same rule applies to
any future line-decoration class: add height inside the measured line box.

`font-content-mono` is for **content whose characters line up**, and nothing
else: inline code spans; a `#+BEGIN_SRC` (or `EXAMPLE`/`EXPORT`) block, whose
panel class carries the face for both surfaces; and a **table's source** while it
is on screen — in source mode always, in live preview while the caret is in it,
because a table's columns are counted in characters and the file keeps the
spaces. A drawn table is a grid, and needs no such face.

## 5. Space, shape, elevation

* **Base unit** 4px. Card padding is 16px / 12px, list rows use 16px vertical
  padding, and stream entries reserve 32px below the text; a card feed keeps
  12px between cards, and sections are 24–40px apart. A document column is
  `--app-measure` with 24px side padding — 42rem by default, and 窄/宽 move it to
  36/52rem (`ADR-0059`). A page's working column is `--app-page-measure`
  (50.75rem / 812px) with `--app-page-gutter` (36px, 32px at ≤1180, 20px at
  ≤760). Surfaces that are not documents (a grid of cards, a board) keep the
  width their layout needs.
* **Radius**: seven values and a pill. The work card is 18px; a material card or
  panel is 13px; an overlay, a menu or the rail's 回看 card is 12px; inputs,
  buttons and rows use the control radius, 8px; an inline token (a tag or a code
  span inside a sentence, where a pill would push the line apart) is 3px, as is
  the 12×12 swatch in a heatmap; the shell and the drawer are 26px; pills and
  chips are `rounded-full`. New page content gets these through `PageFrame` and
  the semantic panel classes rather than choosing a local card radius. The set is closed and measured over the seven routes by
  `scripts/shape-probe.mjs` (`ADR-0234`, revised by `ADR-0266`); an eighth value
  fails it by name.
* **Elevation**: `shadow-card` lifts a `PAGE_PANEL_CLASS` object off the grouped
  surface; `shadow-card-hover` is the one elevation a pickable card may acquire
  under the pointer; a quiet panel never adds elevation; `shadow-content` is the
  work card's one ambient shadow; `shadow-floating` belongs to a control that
  has left the page flow; `shadow-overlay` is for menus and dialogs only. In
  dark mode, elevation is a colour change, not a shadow — **for cards**: the
  card keeps an inset hairline instead of a drop shadow, while an overlay keeps
  its shadow in both modes, because a dialog floats *above* the page rather than
  sitting on it. The material facts are measured in both modes by
  `scripts/shape-probe.mjs`; the pickable-card rule is measured under a real
  pointer by `scripts/state-contract-probe.mjs` (`ADR-0234`, `ADR-0341`).
* **Layers** (`ADR-0162`, `ADR-0267`, `ADR-0268`, `ADR-0276`): the window chrome
  sits at `z-20`, above the rail and the work card; a page's own sticky header
  sits at `z-30`; inside a journal, the stream is an **isolated stacking
  context** and the composer slot sits above it at `z-[4]`, so a record's own
  `z-10` never paints over the writing surface;
  a floating card, a menu and a panel showing full-screen on a phone sit at
  `z-40`; a dialog (`Modal`, the compact drawer, the quick-capture lid) sits at
  `z-50`. The demo dataset is **not page content**: it is a 28px status row in
  the rail's foot, beside 设置, with its reset beside it. The page's top rows are
  therefore only the page's, and `scripts/layer-probe.mjs` checks that the row is
  outside `main` and that a task panel's close button is still what the pointer
  reaches. On a phone the rail is a drawer, so the row is closed with it.
* **Dividers** are `border-subtle` hairlines — the separators inside a grouped
  list, or the line under the toolbar.
* **The backdrop is a token**: `--app-backdrop` (exposed as `bg-backdrop`), one
  value per appearance, so a dialog, the phone drawer and the compact sheet dim
  the window the same amount instead of each carrying a literal.
* **Selection has three materials, each written once**:
  `navRowClass('selected')` and `documentTabClass('selected')` are complete
  raised-pill variants with primary ink and `shadow-selected` on the bare rail
  and tabs. `quietChoiceClass(true, true)` is the bounded neutral fill used when
  the choice already sits on the work card's paper, such as a settings option or
  a preview choice; its hairline is `shadow-choice-selected`. `ACTIVE_FILL_CLASS`
  is the same neutral selection where the object already owns its border, such
  as a calendar day. `quietChoiceClass(false)` is the unbounded rest variant; on
  `hover` it moves to `bg-bg-ui-hover`, never the nearly invisible resting
  `bg-ui` wash. A selected variant owns its primary ink, so no call site needs
  `!important` to repair a cascade.
* **Scrollbars** belong to the act of scrolling. The track is transparent; the
  thumb is an eight-pixel rounded capsule with a 12px hit area, using the
  semantic `scrollbar-thumb` colours rather than the platform's high-contrast
  grey. It is invisible until a surface is actually scrolling, shows while it
  moves, and fades 1200ms after it stops; hover is not a trigger, because the
  pointer rests over the column most of the time. The thumb is painted at
  **40% ink in light and 34% in dark**, not 20%: after its 2px transparent inset
  it is four pixels wide, and at 20% inside a 700ms window it measured as absent
  — which is the same as having no scrollbar in a stream that may be twenty
  weeks long (`ADR-0271`).
  The same rule covers the work card, the rail, dialogs, menus and inner lists.
  The one exception is the **open-document tab row**: it scrolls sideways inside
  the window chrome and draws no bar at all, because a bar would add a second
  line to the 46px row that already holds the window controls (`ADR-0319`).

## 6. Icons

Lucide (ISC licence), line style, one global stroke width of **1.6px** applied
in `app/styles/index.css` — the reference glyphs are drawn lighter than Lucide's
2px default, and a single rule keeps every icon consistent. That rule **beats a
component's own `strokeWidth`**, which is the point of it: measured on the seven
routes, all 127 Lucide icons draw at 1.6px (`ADR-0232`, revised by `ADR-0266`).

Sizes, measured rather than prescribed (`scripts/icon-style-probe.mjs`,
`ADR-0232`): **16px** for a control's own icon, **14px** for the rows *inside* a
list, for icons beside `text-label` and for **every destination in the rail**
(whose word is that size, `ADR-0273`), **13px**
for a mark inside metadata, **12px** for the smallest inline marks (the demo
strip's flask, a chip's leading glyph), **18px** for a toolbar button, and
**10px** for the calendar legend's hand-drawn tick (which is not a Lucide icon
and is outside the stroke rule). The probe holds the stroke width and a **closed
set of sizes**, so a one-off `size={17}` fails it by name. An icon takes the text
colour of what it sits in; it is never its own colour except for status.

## 7. Interaction

| State | Treatment |
| :--- | :--- |
| Hover | One translucent fill, `bg-bg-ui-hover`, on chrome buttons, navigation rows, outline rows, tabs and bounded choices. Ink may move from `text-secondary` to `text-primary`. `brand-primary` is never a generic hover fill or hover ink. |
| Press | Cards `active:scale-[0.995]`; circular primary buttons `active:scale-95`. |
| Pointer | Enabled buttons, button roles and disclosures use the hand cursor. Disabled controls keep the platform cursor; component cursor utilities are free to override this. |
| Focus | Buttons and links use a 2px `brand-primary` ring at 2px offset from `:focus-visible`. Text fields do **not** draw an outer ring: the focused input, or its `data-field` surface when one exists, receives a quiet 7% `brand-primary` surface wash and a tinted caret. This keeps a rounded field rounded instead of drawing a second box around it. The journal prompt keeps its stronger `data-field-focus="caret"` state: a solid axis plus the caret, with no wash. Forced-colors mode restores a system outline because background tints are discarded there. `scripts/focus-ring-probe.mjs` measures that every field changed its own surface and that no field drew an outer ring (`docs/guides/ui-probes.md`). |
| Disabled | Chrome buttons, navigation rows and tabs use `DISABLED_CONTROL_CLASS`: 35% opacity, the platform cursor, and no hover fill or hover ink. A filled action keeps its component's own disabled opacity, but always preserves size. |
| Selected | A neutral filled shape with a named inset-hairline shadow, never a saturated fill and never an outer border or glow. Rail and tab selection use the complete `navRowClass('selected')` / `documentTabClass('selected')` variants; bounded paper choices use `quietChoiceClass(true, true)`; a bordered object uses `ACTIVE_FILL_CLASS`. One selected shape per row of choices. |
| Motion | Standard interaction is colour and opacity only. Hover uses `120ms`; card elevation and other state settling use `170ms`; rail/dock layout uses `200ms`; all three use `cubic-bezier(0.2, 0.7, 0.2, 1)`. Nothing moves on its own; every animation is the user's doing. `prefers-reduced-motion: reduce` compresses every transition and animation to `0.01ms`. Both normal and reduced motion are measured by `scripts/reduced-motion-probe.mjs` and `scripts/state-contract-probe.mjs` (`ADR-0228`, `ADR-0341`). |

| Role family | Rest and hover | Selected | Elevation and motion |
| :--- | :--- | :--- | :--- |
| Chrome, navigation, outline, tab | Transparent at rest with secondary ink; the shared hover fill and primary ink under the pointer. | The shared raised pill with an inset hairline. | Fast motion (`120ms`); no elevation of its own. |
| Bounded choice | Transparent or bordered; one shared hover fill. | `quietChoiceClass(true, true)` on paper, or `ACTIVE_FILL_CLASS` where a border already exists. | Fast motion (`120ms`); `shadow-choice-selected`, no outer glow. |
| Note or material card | The card's material and `shadow-card`; hover may lift by one pixel. | The selected variant uses the same neutral fill vocabulary as a choice. | Standard motion (`170ms`); hover uses `shadow-card-hover`, never `shadow-content`. |
| Work card | The one large paper object. | It is a surface, not a button, and has no selected state. | Owns `shadow-content`; no local lift. |
| Overlay | Menus, dialogs and floating controls. | Selection follows the role inside it. | `shadow-overlay` or `shadow-floating`; never used as a card's state. |

These are executable contracts, not suggestions. `interaction.ts` owns complete,
mutually exclusive variants and `ChromeButton` / `ChoiceButton` keep repeated
call sites on those variants. `shadow-selected` and `shadow-choice-selected` are
named elevation roles, not repeated arbitrary shadows. The resting and selected
variants never both contribute an ink colour, so `!important` is not part of the
normal state grammar. `eslint-rules/no-raw-interaction-style.mjs` rejects a
second hover fill, raw or locally applied selected shadow, `!important` ink
override, local lift, arbitrary duration/easing, or generic brand hover text;
`InteractionStates.stories.tsx` shows the shared states together; and
`scripts/state-contract-probe.mjs` reads the computed styles under a real
pointer in light, dark and reduced-motion modes (`ADR-0341`).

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

**A key the input method is using is not the page's** (`ADR-0287`). Writing Chinese
means pressing `Enter` to commit the candidate window, and the browser hands that press
to the field as an ordinary `Enter`. So every handler that reads a key as an action — send,
submit, accept a suggestion, run the highlighted row, close a sheet — returns early while
`isImeComposing` says the press belongs to the input method, read from
`@/shared/lib/dom/ime` rather than rewritten in place; `Escape` included, because it cancels
the candidate window before it means anything to the page. Without the check a composer
sends the pinyin first and the sentence second, and the journal files the pinyin as a
record. The editor is the one place that needs nothing: CodeMirror ignores key events
during composition already, so a keymap must not add the check. It is measured by
`scripts/ime-probe.mjs` (`node scripts/ui-probe.mjs scripts/ime-probe.mjs --seed demo`),
which dispatches both shapes of composing `Enter` — the flag and the legacy `keyCode: 229`
— and then an ordinary one.

**The shell has two shapes** (`ADR-0123`). At `lg` and above: a 176px default rail
on the left (resizable from 160px to 320px), the work card and, when it is open, the chat as a dock on the
right of the same plane. Below `lg` — where a rail would leave a 768px document
two thirds of itself — the rail becomes a drawer, 随记 / 文稿 / 待办 stand at the
bottom of the window on either side of a raised 记 control, 更多 opens the rail
itself, the chat is a full-window sheet, and headers wrap rather than squeeze. The
bar holds three places rather than the rail's list because a bar with every
destination in it is a rail lying on its side; capture is the one solid mark
because writing is what the application is for (`ADR-0282`). It is one navigation
with two shapes, never two lists (`ADR-0266`).

**A header wraps; the title is never what gives way** (`ADR-0142`, measured at 320px). Every
page header is a wrapping row, and its title carries a floor: `shrink-0` for a word of ours
(「文稿」), `min-w-[8rem]` for a name of the user's (a note's title, which may be longer than the
window and so must still break), `min-w-[6.5rem]` plus `truncate` for a period (「2026年9月」,
which is a fact the toolbar states rather than a label it repeats). The controls then take the
rows they need — the note page keeps one action and one menu, the calendar's toolbar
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

A view that offers several lists gives them **one owner at each width**
(`ADR-0342`). Above `lg`, the rail carries the map beneath the destination;
below `lg`, the page carries the same choices in its header. Two visible maps
side by side read as two applications stapled together, and the lists are not a
separate place — they are what the page is about.

**A row opens its own panel.** On the task list the row's own words are the way
in (`ADR-0124`): clicking a task shows, beside the list, the four things a row
cannot say — its dates as editable fields, the intervals recorded against it,
the time so far, and the file it was written in. The list keeps standing, because
the list is what the decision is made against; below `lg` the panel is a sheet
like every other side surface (`ADR-0123`). The row's `⋯` menu stays as the way
that acts *without* opening anything, and both write through the same writers.

So: the list you are on is the `h1`, the day it is read against stands beside it
as `meta` (`10月28日 ·`, `text-label`, `tabular-nums`), and the lists themselves
are a tab row at the top of the body — under the sticky toolbar, not inside it,
so they belong to the list rather than to the window. Each tab is 26px tall,
`rounded-[8px]`, an icon, a name and a `tabular-nums` count; the current one sits
on `bg-bg-active-pill` with an inset ring, and nothing else in the row is
coloured. The row **wraps** on a narrow screen rather than scrolling sideways: a
strip whose end is off screen hides the list a reader might want most
(`ADR-0278`). The page-owned row is hidden from `lg` upward, where the rail
owns the same map; this is one navigation with two responsive hosts, not two
lists (`ADR-0342`).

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

**The work in hand is the clock, not a suggestion** (`ADR-0278`). While a clock is running, the
list is followed by a 「现在做」 block bounded by the page's hairlines: the task's total, its title
in the serif at `text-h1-m`, its due state, a primary **停止** and a quiet **打开这一件**. The
block is absent whenever no clock runs, in the board layout and in 等待 / 搁置 — it reports work
that is happening, and picking a task the reader has not started would be the page deciding what
to do next. It draws no card: a recommendation that looks like an object is a recommendation the
page is making.

### Settings

**A plugin row says what it asks for *and* when it will run** (`ADR-0134`). The permissions are
chips in the muted tone; the triggers (`捕捉之后自动跑`, `命令面板里一项`) are chips in the
brand tone, because they are the ones that will keep happening after this dialog is closed —
and a plugin that wakes on every capture is a decision about trust in the same way a permission
is. A run nobody asked for says nothing anywhere else, so the section is where it is not silent:
`这次打开期间自动运行过` lists what ran, what it answered, and how many entries the application
wrote on its behalf (`它请求写入随记 1 条，已经替你写了 1 条`). The heading says *this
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
**last row of the rail** and are pushed to the foot of the shared stage: above it
is where you can go, and the foot is the one row about the workspace itself.
Appearance is a workspace preference inside Settings, not a quick control in the
rail or chrome. That final row is the same shape as a destination — icon, label,
hover fill — and carries no count, because nothing is behind it. No rule is
needed above the foot: the bare rail already separates the foot from the
destinations.

Settings are **a page at `/settings`**, not a dialog (`ADR-0266`). The rail's
foot row, the journal toolbar's own trigger (on a page whose rail is gone) and
the command palette's `设置` (⌘,) all navigate to the same address, so the
content has one rendering, can be linked, and survives reload and back/forward.
The page's body is one `[data-settings-surface]` panel at a time.

**The page is a panel with a margin** (`ADR-0279`). The body takes the card's
full width, so the margin's first name and the page title share a left edge; the
title and 完成 stay in the 46px toolbar and `本地工作区 · 没有账户` is the body's
first line under it, because the shell's toolbar is one line and the prototype's
head is two. The panel is capped at 820px: a control spanning a 1440px window is
a line nobody can follow from label to value. While the rail is visible its
contextual map is the margin, so the page does not draw a second list or reserve
an empty grid column beside the panel (`ADR-0313`). When the rail folds, the
page's own margin returns as one wrapped row above the panel. The margin **chooses** a section rather than
listing all of them — the page renders exactly one at a time, the chosen name on
the shared selected-choice variant with `aria-current="true"`. The choice is
the address, `/settings?section=settings-export`, written with `replace` so the
back button does not collect sections; bare `/settings` is 工作区, and an unknown
id falls back to it. The fallback row and the window do not scroll sideways.

A margin is read by the name of the subject, not of the setting: the journal's
granularity is filed under **时间线**, the word somebody looking for it uses, and
记录周期 survives as the wording of a value inside the section. The names are
工作区 / 外观 / 编辑 / 启动 / 时间线 / 采集 / 智能 / 数据与导出 / 转写 / 插件 — the
prototype's, plus the two subjects this product has that it does not.
The editor's own grammar — editing mode, persistent fold gutter, source-frame
border and value shapes — has its own **编辑** section rather than sharing
**外观** with the window and reading page.

Each section opens with its name in `font-content-serif text-section` and one
line at `text-label` saying what the group decides and, where it matters, what it
does not touch (`不会改变文件`, `不会上传`, `不抢占其他应用的快捷键`). Below it, each
decision is a row — its name at `text-ui` in `text-soft` ink, an optional note at
`text-caption` in `text-secondary`, its control on the right, hairline-separated
with 18px of air. Above `sm` the row is `minmax(0,1fr) auto` with a 28px gap, the
control right-aligned and no wider than 320px; below it the control sits under
the name. Choices are compact pills (`text-caption`, chosen with
`quietChoiceClass(true, true)` and `aria-pressed`), switches are the 30×17 switch used
elsewhere, and nothing spans the panel. A preview choice keeps the same neutral
selected fill and adds a check beside its name, so the distinction does not
depend on the narrow strip of fill around the preview. The list of names and ids is
`SETTINGS_SECTIONS`, and it is the only list: the margin and the panel both read
it.

### The dock

The chat is a **dock on the right of the same plane**, not a page and not a
second card: 360px wide and separated from the work card by spacing alone, never
by a hairline (`ADR-0317`). The rail, writing surface and conversation read as
three columns of one window. Both ends of the window stay put while the middle
scrolls. Below `lg` it remains a full-window sheet with its own content surface.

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
adds a line. It carries no permanent explanatory sentence underneath: creating
is a direct write, changing is not, and the mode labels already say which
action is selected (`ADR-0026`, `ADR-0296`).

**The three verbs are visible** (`ADR-0286`). 问 / 改 / 写 sit above the box as
tabs; the chosen one writes the prefix the send button already reads (`改：`,
`写：`), and the selection is read back from the text, so a pasted draft selects
its own tab. The placeholder and the quiet line under the box follow the verb:
问一个问题… / 只读回答, 描述要改哪里… / 先提案，后写入, 描述要写什么… / 新的一稿
从草稿开始. A verb is not a mode the user has to remember; it is what the next
`Enter` will do, said before it is typed.

### An overlay

Every sheet opens the same way (`ADR-0286`): a quiet eyebrow saying what kind of
thing it is, its name, and one close control in the corner — `SheetHeader`,
shared by capture, the command palette, quick switch, the export preview and the
shortcut sheet. `Modal` keeps its `aria-label`, which now repeats a name that is
also drawn rather than being the only one. The head is drawn inside the sheet
rather than by `Modal`, because confirmations and pickers are deliberately
headless.

**Keys are written as a keyboard prints them.** `describeKeys`
(`shared/lib/text/key-glyphs.ts`) is the only place a specification becomes
glyphs — `Mod+Shift+P` is `⌘⇧P`, Electron's `CommandOrControl+Shift+I` is `⌘⇧I`.
A command may override the glyphs when the key is not the key pressed: the
shortcut sheet's own is registered `Shift+?` and written `?`.

**`?` answers what the keyboard can do here.** The sheet lists the commands
registered on the page in front of you, read from the registry rather than typed
out — a hand-written table drifts the first time a key changes — with one line
saying where the capture keys are changed, since those are registered with the
operating system.

**The capture sheet is called 记一条.** It opens with the field's promise
(「写一句就好。不用决定它属于哪里。」) and no explanation, and lists the last
three lines already written above the field: a capture is often a thought had
twice, and three lines are enough to notice. The list comes from the journal
request the page has already made.

**There is no toast.** A confirmation stays on the control that did the thing —
复制引文 becomes 已复制 for two seconds. A transient corner notice would repeat
what the click already said, away from where the click was.

### The chat as an explicit personal override

A person may explicitly opt into `chatPlacement: 'home'`; it is never the
default. The override may present **one box in the middle of an empty page** —
a 34px-quiet heading (「有什么想法？丢给我就好。」), a three-line composer with
the caret already in it, and one line under it saying what the workspace holds
(「今天 2 条记录 · 1 件待办 · 打开随记」).

Nothing else is on it: no cards, no dashboard, no "getting started" panel. The
surface exists to be typed into, and every element beside the box competes with
it. **随记** is one link away, and it is the same record.

The override does not create a navigation destination and does not change
`ADR-0264`'s normal contract: restore the active document and saved position,
otherwise open **随记**. A deep link still wins.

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
reader's own words (`还没有这篇文稿：Reading notes`), names the file it would write
(`notes/reading-notes.org`), and offers **one** button, `新建这篇文稿`. The card is the same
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

The heading fold margin is quiet by default, but its chevrons can stay visible as
a workspace preference (`ADR-0336`, revised by `ADR-0337` and `ADR-0338`). Its
chevrons use the same line geometry as the block grip; both are centred in their
margin cells, and the grip is one step larger so it remains easy to acquire.
Neither a drag grip nor a non-persistent chevron rests visibly on the page.
Heading subtrees and source ranges share this margin without sharing labels or
semantics. A source-range chevron performs the same action as the arrow beside
its opener.

Whole-document actions live in the command palette rather than on a key (`ADR-0062`):
folding every section is the first one, and the palette opens from inside the editor —
which is where the document being folded is.

When the file changes under a draft, the page says so above the document and offers the two
answers (`ADR-0004` §3): take what is on disk, or keep writing. Neither is a mistake, and the
one that leaves something behind is named.

**A slow document arrives in its own shape.** The window, rail and tabs stay
usable while the file is read. The content card keeps its empty first frame,
then shows a title bar and a few body rows only if the read is still pending
after 120 ms; the rows use the same computed line height as the editor, so the
real document replaces them without changing the leading. After 800 ms the
placeholder says `正在打开文稿…`. It never shows a spinner, a percentage or a
progress bar, because none of those would be an honest measure of the work
(`ADR-0333`). A note that is ready sooner never shows the placeholder at all.

An open document publishes its outline to the window rail (`ADR-0060`, revised
by `ADR-0325`). The rail replaces the 文稿 shortcuts with the document's tree
while that document is open; the compact drawer reads the same published tree
and uses the same caret-moving operation. The document body keeps the measure
chosen for it (`ADR-0059`), and no outline is drawn beside the writing or in the
right margin.

It is drawn as the document's tree, and its rows share one quiet state grammar
(`ADR-0069`, revised by `ADR-0339`): quiet at rest, the same faint neutral wash
under the pointer, and — for the one the caret is in — that neutral wash,
`text-primary` at `font-medium`, and one small `brand-primary` node on the
shared spine. The node is centred on the spine for every level. The spine shares
the left edge of the icon lane used by the static navigation, and “大纲” starts
on the same axis, so the outline reads as the same rail rather than as a marker
beside the words. A single faint spine runs through the complete list; nested
levels add no parallel rule, because at a 4px step that becomes a dense fence.
The spine remains at very low contrast at rest and gains contrast while the
pointer is on the tree. The current row's node remains visible inside its quiet
wash. The pane's list scrolls on its own, and when the caret moves to a section
the pane is not showing, the pane brings that row into sight by arithmetic over
its own scrollport — never with `scrollIntoView`, which would scroll the
document as well (`ADR-0069` §3).

The right margin is the evidence margin: the second column of the body row, not
a sibling of the document title. Its top edge begins on the same line as the
writing area after the title and metadata. It has one fixed width
(`--app-context-width`) and no tabs. It carries references, and future comments
join the same column rather than adding a mode switch. When a document has no
references, the margin is not reserved.

References keep their paragraph placement (`ADR-0290`, revised by `ADR-0327`):
a card sits on the line that quotes it. Its source mark and card share one
`data-evidence-key`; pointing at either one breathes the mark and runs a colour
sweep around the card border. No line is drawn between the columns, so scroll
rounding cannot make a connector point at the wrong sentence. Cards sharing a
paragraph keep independent identities. The existing staleness and nearest-line
behaviour is unchanged.

Document information stays in the writing surface as its exact Org source
(`ADR-0330`, revised by `ADR-0335` and `ADR-0337`). There is no key/value
inspector, information card or local structured/source switch. A single-line
keyword is a compact bubble around its native source, so it remains editable in
place and has no disclosure control. Drawers and delimited blocks share one
disclosure model: folded, the original opening line remains on its native
CodeMirror row as a compact source chip (`:PROPERTIES:` or
`#+BEGIN_SRC emacs-lisp`), and the body below it is hidden. A drawer starts
folded; a delimited block starts expanded. Keeping the opener row is what lets
the gutter marker remain available for reopening the range.

Expanded source is one rounded rectangular frame. The opening chip sits on its
upper-left edge and the closing chip on its lower-left edge, with each chip
masking the rule behind a gradient fill, so the border dissolves into the
source label instead of stopping against it. The right rule stays inside the
reading column's clipped right edge. Every source line remains native
CodeMirror text, and the frame extends outside the text axis rather than moving
the first glyph away from prose. Folded and expanded openers use the same line
box and horizontal origin, so disclosure does not move the chip. Drawer and
preamble source use the caption scale; delimited-block source is one step below
prose. All source chips use the same fixed height and corner radius. A property
drawer stays attached to its heading, and `:END:` is the final source row: no
fallback gap or extra blank row follows it.

Affiliated image and table keywords stay on their own line above the component
they describe, and a block's arguments remain part of the block opener. A
contiguous file preamble is one inline segment with a compact, centred
`文档信息 · N 项 · M 行` disclosure. It is not a delimited block, so it gets no
synthetic `#+BEGIN_*` or `#+END_*` marker. A property drawer belongs to the
heading above it, so no heading-sized gap is inserted between them; the
section's gap begins after the drawer.

References and future comments share the compact annotation shell (`ADR-0324`).
A type changes only a 6px dot, its label ink and one 2px leading edge; it never
tints the whole card. Cards use the same 8px radius, hairline border and panel
surface. The type colours exist to distinguish evidence at a glance, not to
turn the margin into a palette.
There is no connector across the gutter (`ADR-0327`). Pointing at either the
source mark or its card makes both breathe in the same rhythm; the card's border
also carries a short moving highlight in its kind colour.

The permanent evidence margin is drawn only while the document's actual
`[data-main-scroll]` width can hold the reading measure, the evidence width,
their gap and the page gutters together. It does not follow a viewport
breakpoint: opening a wide rail or chat column can therefore move a visually
wide window into the compact state. When the margin does not fit, the page
toolbar exposes the material sheet and the same rail is drawn as a drawer. The
open document's outline remains in the application rail.

Inside the writing surface itself the default is **live preview** (`ADR-0044`):
the text is drawn as writing, and the syntax of an element comes back while the
caret is inside that element. Emphasis is drawn with type rather than with
colour, a heading's stars disappear and its level is carried by size — six
steps, 1.9em down to 1em, weight 600 — plus the width of the Org prefix the
author wrote. The title begins after a reserved slot with exactly that width,
which stays inside the content box, so the source and preview faces do not move
when the stars return. The slot and the section step are measured in one
**body-content** cell (`0.5 ×` body size), never in the heading's larger type:
`*`, `**` and `***` therefore share a stable rhythm.
`设置 → 编辑 → 标题与正文缩进` chooses
**按层级** (a level-one body starts after the `* ` prefix, then takes one fixed
cell per deeper level; the default) or **不缩进**. Headings are positioned by
their own prefix slots and never receive the section padding a second time. The
section class follows prose, drawers, tables and blocks in live preview and
source mode, keeping each body line aligned with its heading title
(`ADR-0338`). A link reads as its label. Tags,
timestamps, properties, checkboxes and planning lines stay visible: they are
values, not delimiters. Nobody is required to like it — `设置 → 编辑 → 编辑模式` offers
source mode, which shows every character, and the file is identical either way.
The editor controls live under `设置 → 编辑`: **编辑模式**, **显示折叠与拖拽边栏**,
**标题与正文缩进**, **常驻显示折叠条**, **展开块边框**,
**把值画成形状** and **视频预览**.

`显示折叠与拖拽边栏` defaults to on. It mounts the fold chevrons and drag grip
beside a document; the grip appears only on hover, and `常驻显示折叠条` can keep
heading chevrons visible. Turning the master switch off hides the complete
control margin and removes the document shell's compensating gutter offset. The
editor itself is not rebuilt, so the caret, selection, scroll position and undo
history survive. Keyboard folding remains available. This workspace preference
applies at every window width; a narrow layout must not override an explicitly
enabled margin.

#### The shape of a value

A value can also be drawn as what it means, and that is a switch of its own
(`设置 → 编辑 → 把值画成形状`, off by default; `ADR-0257`,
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

An expanded frontmatter segment, drawer or delimited block has one rounded
source frame. `设置 → 编辑 → 展开块边框` chooses **虚线** or **实线**, with a
miniature of the same disclosure drawn beside each choice; dashed is the
default. The option is drawn only outside source mode, because source mode does
not draw a frame to change. A static source frame is dashed at rest; during a
drag, the transient drop line turns from solid to dashed to mean that the
original stays. The source frame never takes part in that gesture, so the two
uses do not compete.

The reading surface draws from the same grouping (`ADR-0046`), and what a block
becomes is a rule, not a preference:

* a **heading** loses its stars and is carried by its size — six steps, 1.9em down
  to 1em, weight 600, the same list and the same leading the editor draws its own
  headings from (`ADR-0057`, `ADR-0289`, revised by `ADR-0338`);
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
* a checkbox is a control in both surfaces — one component, sharing its geometry
  with the editor's widget (`checkbox-geometry.ts`), so the same task neither looks
  nor moves like two things depending on where it is read (`ADR-0289`);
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
(`存成文稿`) rather than doing it silently: a card that writes a file when it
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

### A note's navigation and evidence

A document is **one surface** (`ADR-0285`, revised by `ADR-0316`): its title,
meta line and actions share one content head on the reading rail. There is no
separate document title bar below the window chrome. The head keeps the export
menu and 更多文稿操作; every capability that used to be an icon in a row — pin,
recording, versions, the agent pass, sharing, the list, deleting — is a named row
in that menu, so the visible name belongs to the document and the menu holds the
rest.

The read-only title and its inline field use the same explicit line box. A note
without a subtitle enters title editing without adding an empty second line;
「＋ 副标题」 reveals that optional field only when the user asks for it, while a
note that already has one keeps it in the same position and spacing.

The material canvas has been permanently removed (`ADR-0326`). `?view=canvas`
and `?view=annotations` redirect to the body and preserve the remaining query,
so an old section link still lands in the same place. No canvas page, feature
model, layout store or probe remains in the repository.

**References stand beside the line that quotes them** (`ADR-0290`). The note's
evidence margin is 288px (`--app-context-width`) and also holds document
information, without a tab switch. A reference is a link written on one line
(`ADR-0061`), so its card is drawn on that line and moves with the page. Cards
are 68px with a quoted sentence and 50px when the label is the whole quotation,
placed by
`layoutReferences` from the editor's own line positions: a card sits on its line;
when two would overlap, the lower one is pushed by 8px, and a card pushed more
than 28px off its line is counted under 更多 instead of pointing at the wrong
sentence. References outside the window are counted at 上方 / 下方, with the
nearest one as a button; a reference whose line is gone is listed under 位置未知
and never guessed onto a nearby sentence. The card nearest the middle of the
window is marked as being read. Each paragraph's cards sit 4px apart inside the
shared compact annotation shell; the hover mark and border sweep use the
reference marker colour rather than the primary brand colour. Cards follow a page scroll
without a transition and animate only when the list of references changes.
Clicking a card brings its line to the middle of the page with a smooth scroll
and marks it; the arrow opens the document the reference names. While the note
has unsaved text the cards say 按上次保存 and do not lead anywhere, because the
index describes the saved file.
The column is hidden as soon as its actual content width can no longer hold the
measure and the margin together, even if the window itself is wide. The
material sheet carries the same cards at that width.

#### Evidence anchors

The evidence margin is one continuous stream (`ADR-0324`, `ADR-0325`). A
reference and a future comment use the same compact card shell; only the 5px
marker, the label ink and the hover colour change. Reference evidence uses
`--app-margin-reference`; comments reserve their own token. Document information
does not enter this stream (`ADR-0330`), so there is no information card, tab
switch or section heading between reference cards.

An evidence anchor has one of two shapes. A **point** belongs to a phrase: a
link, footnote citation, image or table reference gets a small dot at the end
of that phrase or on the component. A **segment** belongs to a range. Both
shapes show their relationship to a reference card through pointer hover rather
than through a drawn connector.

The document preamble is one inline source segment, not evidence in the margin.
Its `#+KEY:` lines, comments and drawers are represented once at the top of the
note as one quiet disclosure caption. It never renders as literal `>---<`
notation. Activating that caption opens the exact source text in place, where
it is directly editable. Its handle is centred on the frame's top edge; because
frontmatter has no begin/end pair, it never gets synthetic source markers.
Drawers and delimited blocks use the same source-preserving material. Folded,
the opener remains a compact source chip on its own row; expanded, the opener
and closer sit on the upper-left and lower-left frame edges (`ADR-0337`).
### A card feed

Where a collection is browsed rather than searched, it is shown as cards in a
CSS-column feed: two columns on a phone, three above `sm`. Cards are a fixed
shape so the feed scans evenly — a `3/4` cover, a title clamped to two lines, an
excerpt clamped to two, and a footer with tags and a count. Nothing in a card
grows with its content, because a feed is read at a glance and one long note
must not push the rest of the screen away.

**A feed, a list and a note card show the same preview** (`ADR-0144`). It is one rule
(`shared/lib/text/preview.ts`): the document's own words with structure and markup taken off, the
title it prints above skipped, cut at a sentence or a space, 140 characters. What differs is the
room — two lines in a list row, two on a note card, and the feed's clamp on a card — because
that is a layout decision, while *what* a document says about itself is not. A list row is a
name and its preview, and the **name** is the note's title: `aria-label`, never 140 characters of
somebody's note in a link a keyboard has to walk through.

A card without a picture is not empty: the first character of the title sits on
`bg-ui` where the cover would be. Every layout is a choice the user makes once
and the workspace remembers, so the same folder opens the same way on the next
machine.

### A note kept at hand

The rail begins with the logo and `OrgDown` wordmark. It is the one Home control,
and it links to the configured application home without repeating the old
tagline (`ADR-0340`). Only open documents follow the leading controls as tabs, with
the first tab beginning on the work card's leading edge. 随记 / 文稿 / 待办 remain
in the rail and never become tabs. The documents
a workspace pins are drawn **first among the open documents**, in the order they
were pinned, with a `border-subtle` hairline where the group ends, and the pin on
a pinned tab is raised: `bg-brand-primary/15` with a `brand-primary` glyph. On a
tab nobody has pinned the same control is `text-disabled` and stays invisible
until the pointer or the keyboard is on the tab, so a strip of nine names is
still a strip of nine names; the space it occupies is reserved either way,
because a control that appears on hover must not move the row it appears on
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
  These four promises — names, focus order, the rail's destinations and the
  回看 card's current state, the outline's `location` — are measured on the
  seven routes by
  `scripts/accessible-controls-probe.mjs`
  (`node scripts/ui-probe.mjs scripts/accessible-controls-probe.mjs --seed demo`,
  `ADR-0226`), so a control that loses its name fails a probe by name.
* A hit target is what the **finger** hits, not what the eye sees (`ADR-0225`).
  The floor this product holds is **24px** — WCAG 2.2 AA's Target Size
  (Minimum) — and **28px** is the aspiration: the probe prints how many controls
  sit between the two (60 of 227 on the current demo, registered as `G3` in the
  backlog). A control drawn smaller than the floor carries `data-hit-target` and
  gets an invisible ring around it (`index.css`), never wider than the gap to its
  neighbour — a ring that grows into the next control steals its clicks. A
  checkbox cannot carry a ring (a replaced element does not hit-test its own
  pseudo-elements), so it is wrapped in a 24px label instead
  (`shared/components/CheckboxField`). Real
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
  `ADR-0229`) walks the seven routes for `YYYY-MM-DD` in labels, subtracting the
  editor, rendered Org text, clipped previews and paths (where the spelling
  belongs). It found seventeen rows printing `2026-09-17`; the count is held at
  zero now.
* **Counts** are `text-label` with `tabular-nums`, and never a sentence — a
  number that changes in place must not push its neighbours around. The half a
  machine can decide is measured by `scripts/count-style-probe.mjs`
  (`node scripts/ui-probe.mjs scripts/count-style-probe.mjs --seed demo`,
  `ADR-0230`): every element whose whole text is a count has to carry
  `tabular-nums` (84 of them across the seven routes when Mist landed; the
  probe originally found two that did not, and the settings page's segmented
  values were the next two).
* **Empty states** say what to do next, in `text-secondary`, in one line. The
  content half is `first-visit-probe.mjs`'s (`ADR-0181`); the level and the line
  are measured on an empty workspace by `scripts/empty-state-probe.mjs`
  (`node scripts/ui-probe.mjs scripts/empty-state-probe.mjs`, no `--seed`,
  `ADR-0231`) — it found the notes page's sentence one level too quiet
  (`text-text-disabled`) while the four other screens agreed with this rule.
  With settings as a page, its three empty states (themes, templates, the
  bookmarklet) are measured too.
* **Chinese copy follows spoken Mandarin.** Name the action or fact before the
  abstraction, avoid repeated `不是 A，而是 B` constructions, and do not stack
  abstract nouns into a slogan. Titles are short labels rather than manifestos,
  and Chinese headings never use a hard `<br>` to force a desktop composition.
  The full rules and examples live in
  [`design/prototype/notes/design-system.md`](design/prototype/notes/design-system.md#chinese-copy).

## 10. Logo

The approved identity is **01G D Fold / Centred**, with 32-unit outward radii
on the paper's two left corners. Its production brand kit lives in
`docs/design/logo/`; start with `docs/design/logo/README.md`.

Canonical logo sources live in `docs/design/logo/source/masters/`, with the AppIcon
packages under `docs/design/logo/app-icon/`. Do not recolour, stretch, rotate or add
effects to the mark; keep clear space around it at least the height of its own
counter. When the application needs one, copy it into `apps/web/public/` rather
than linking into the docs tree.

The web favicon and sidebar use the pre-masked
`docs/design/logo/source/masters/mark-rounded.svg`; its `224`-unit tile radius keeps
the mark from looking square in a browser tab or application chrome. Apple's
AppIcon source stays full bleed because the operating system applies its own
mask.

The desktop shell reads the rounded tile for `icon.png` and `tray.png`, and the
monochrome master for the two macOS Template images. Redrawing the mark means
running `pnpm --filter @orgdown/desktop make-icons`.
`scripts/check-desktop-bundle.mjs` then reads the delivered `.icns` and fails if
the icon is not the brand blue, while `apps/desktop/src/icons.test.ts` re-runs
the generator and holds the committed PNGs against what it draws.

## 11. What is deliberately not here

* **A second showcase application.** See §1.
* **Values restated.** A document that repeats a brand colour's hex value is a
  document that will one day disagree with the token. Read the token.
* **Prose that a story can show better.** Layouts, states and spacing are
  demonstrated beside the components they belong to.

## 12. Where the product deliberately differs from the prototype

The prototype in `docs/design/prototype/` is a rehearsal; this document is the
rule. Where they disagree, the agreement is recorded here and in the ADR beside
it, so a difference is a decision rather than a gap somebody forgot.

| Prototype draws | The product does, and why |
| :--- | :--- |
| A year report with three figures on the rail's 光阴 card | The prototype's smaller 回看 card: one week count and seven activity bars. The rail reports enough to invite a visit; 光阴 owns the full report. |
| Four task lists | Five, including 重要 (`ADR-0146`). The fifth is the priority the files already carry. |
| A journal whose direction can be switched | It reads forward only (`ADR-0272`). A record is appended; reading it backwards is a second order to maintain. |
| 光阴 with a 可用时间窗 | Not drawn: there is no model of free time in the files, and a box that guessed one would be inventing a fact about somebody's week. |
| 文稿 candidates and 本周的重心 | Not drawn (`ADR-0277`). Both need data the workspace does not hold; the ledger shows what it can read — a title with no text, a missing source. |
| A permanent 现在做 | It appears when a task has a time (`ADR-0278`). Without a clock it would be a heading over nothing. |
| A 「还没放进正文」 group of materials | Not drawn (`ADR-0285`). A reference in this workspace is written in the text (`ADR-0061`), so every material has a section or an unknown line. |
| One sheet with 搜索 / 提问 / `>` commands | Three surfaces with their own keys — quick switch (`⌘P`), the chat dock (`⌘I`), the palette (`⌘⇧P`) — plus `?` for the page's keys (`ADR-0286`). |
| A toast for confirmations | None (`ADR-0286`). The control that did the thing says so: 复制引文 becomes 已复制. |
| An export sheet of format, paper, range and list | The export menu plus one preview dialog, which already chooses format and shows the file itself (`ADR-0156`). |
| A first run with a native folder picker | The same page, with the picker the desktop host really grants (`ADR-0280`); the browser build says which folder it is writing into. |
| A phone bar of four places | Three destinations, a centred 记 and 更多 (`ADR-0282`): writing is the reason the bar exists, and the rail behind 更多 is still the one list of everything. |
