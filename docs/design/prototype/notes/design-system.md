# Design System: Mist

> **Converted (2026-10-27).** `styles.css`, `app.html` and `index.html` now
> implement the window first measured in the Mist study
> ([window-shape-study.md](window-shape-study.md)). This document describes the
> prototype as it stands. The earlier Smoked Mist Instrument
> palette, the frosted rail, the record card, the bronze accent and the
> four-item navigation are gone.

## Direction

OrgDown is one window on a bright stage. The window is a single soft plane; the
rail sits directly on it with no material of its own and no divider, and the work
area is the only white object. The palette is a neutral ramp with one indigo
accent, and state is expressed by changing a mark, not by adding a surface.

The rules that produce the character:

1. **Three depths, one card.** Stage, window, card. The window is the only large
   blurred surface; the work card is the only large shadow inside it. There is no
   glass inside the card, and the rail is not a second pane.
2. **One accent, neutral state.** Indigo marks selection, provenance, links and
   the one filled action in a view. Hover and selection are neutral washes:
   `--hover` and `--selection` differ by 3% ink, and the row's own marks (time
   pill, node) change state instead of gaining a border or a second material.
3. **Bands before boxes.** Lists — records, tasks, documents, settings — are rows
   on a band that bleeds the stream's gutter. A material is a card because it is
   picked up, compared and moved; the canvas makes that literal.
4. **One filled element per view.** A view has at most one filled button. Every
   other action is a text action, a quiet action or an outlined secondary.
5. **No ornamental data.** No navigation counters, progress rings, percentage
   scores, streak badges or “synced” claims. Every number must be derivable.
6. **Motion explains arrival.** Motion is opacity and at most 8px of translate.
   Nothing springs, scales, shimmers or loops.

## Colour

Values live in `docs/design/prototype/styles.css` as custom properties on `:root` and
`html[data-appearance="dark"]`.

| Token | Light | Dark | Role |
| :--- | :--- | :--- | :--- |
| `--stage-a` | `#E6EBF2` | `#0A0D12` | Stage, base |
| `--stage-b` | `#D8E2EF` | `#080A0E` | Stage, deep end |
| `--shell-tint` | `rgba(238,242,248,.86)` | `rgba(9,12,17,.60)` | Window plane |
| `--shell-line` | `rgba(255,255,255,.80)` | `rgba(255,255,255,.08)` | Window edge |
| `--rail-glass` | `transparent` | `transparent` | The rail paints nothing |
| `--paper` | `#FCFDFF` | `#191D25` | Work card |
| `--paper-solid` | `#FCFDFF` | `#191D25` | Sticky rows, opaque fills |
| `--panel` | `rgba(17,24,39,.045)` | `rgba(255,255,255,.05)` | Quiet wells |
| `--panel-solid` | `#F6F8FC` | `#1F242D` | Opaque panel, canvas cards |
| `--sunk` | `#EFF2F8` | `#12161C` | Inputs, canvas ground |
| `--hover` | `rgba(17,24,39,.045)` | `rgba(255,255,255,.05)` | Row hover band |
| `--selection` | `rgba(17,24,39,.075)` | `rgba(255,255,255,.07)` | Selected row band |
| `--active-pill` | `rgba(255,255,255,.94)` | `rgba(255,255,255,.08)` | Active nav row, review card |
| `--active-ring` | `rgba(255,255,255,.70)` | `rgba(255,255,255,.12)` | Active pill edge |
| `--scroll-thumb` | `rgba(17,24,39,.20)` | `rgba(255,255,255,.20)` | Scroll thumb while moving |
| `--ink` | `#161A21` | `#F2F4F8` | Primary text |
| `--ink-soft` | `#3B4453` | `#C3CBD8` | Secondary text |
| `--muted` | `#515B6B` | `#A8B1BF` | Metadata |
| `--faint` | `#59626F` | `#98A2B1` | Quiet labels, still readable |
| `--hairline` | `rgba(17,24,39,.08)` | `rgba(255,255,255,.08)` | Dividers |
| `--hairline-strong` | `rgba(17,24,39,.14)` | `rgba(255,255,255,.14)` | Control and draft-pill edges |
| `--accent` | `#4F5BD5` | `#8B93FF` | Selection mark, focus, primary fill |
| `--accent-text` | `#3F49B8` | `#A2A9FF` | Links and accent text |
| `--accent-wash` | `rgba(79,91,213,.07)` | `rgba(139,147,255,.10)` | Selected paragraph, flash |
| `--machine` | `#2F6F63` | `#8FBDB2` | Machine voice |
| `--machine-wash` | `rgba(47,111,99,.08)` | `rgba(143,189,178,.10)` | Machine block, offline banner |
| `--warning` | `#8A5A12` | `#D8A05A` | Caution |
| `--error` | `#B3261E` | `#F0A08F` | Error text and rule |
| `--error-wash` | `rgba(179,38,30,.08)` | `rgba(240,160,143,.10)` | Error block |
| `--success` | `#2F6F63` | `#8FBDB2` | Completed |
| `--shadow-window` | `0 54px 110px -32px rgba(24,38,62,.50)` | `0 50px 120px -30px rgba(0,0,0,.90)` | The window only |
| `--shadow-card` | `0 20px 46px -30px rgba(24,38,62,.42)` | `0 20px 46px -30px rgba(0,0,0,.80)` | The work card only |
| `--shadow-panel` | `0 1px 2px rgba(16,24,40,.05)` | `0 1px 2px rgba(0,0,0,.30)` | Pills, menus |
| `--shadow-overlay` | `0 24px 64px rgba(24,38,62,.18)` | `0 30px 90px rgba(0,0,0,.56)` | Overlay only |

### Contrast

Measured against the composited paper and, for the rail, the composited window
plane (`--shell-tint` over `--stage-a`):

| Pair | Light | Dark |
| :--- | ---: | ---: |
| ink / paper | 17.14 | 15.33 |
| ink-soft / paper | 9.65 | 10.33 |
| muted / paper | 6.75 | 7.80 |
| faint / paper | 6.07 | 6.54 |
| accent-text / paper | 7.22 | 7.76 |
| machine / paper | 5.77 | 8.11 |
| error / paper | 6.42 | 8.14 |
| warning / paper | 5.81 | 7.31 |
| faint / window plane | 5.45 | 7.57 |

All text pairs clear 4.5:1. `--faint` is the floor: it is for labels such as
`演示 · 不会写入文件`, never for long reading. The reading body always uses
`--ink`.

### Colour discipline

- Hover is `--hover`; selection is `--selection`, a neutral band one small step
  stronger. Neither uses the accent. A selected row changes its time pill from
  dashed to solid and its node from grey to indigo.
- Indigo is used for: the selected node, a paragraph or material under comment
  focus, links, focus rings, and the one filled button in a view.
- A machine suggestion uses a 2px celadon rule and celadon text. It is not green
  “success”.
- An error uses a 2px error rule on the object, not a red toast alone.
- Calendar sources and material kinds are distinguished by line style and a text
  label. Colour is never the only difference.
- Dark mode is a separate set of values, not an inverted filter. Its plane is
  darker than the card, so the card reads as the lit surface.
- The brand mark keeps its own blue (`#2F6BE0`, paper `#F4EEE3`, folded corner
  `#8CB7F5`) from `docs/design/logo`. It is an identity object, not a state colour: the
  rail's one saturated thing, deliberately not re-tinted to the indigo accent.

## Type

| Family | Stack | Use |
| :--- | :--- | :--- |
| UI | `"Alibaba PuHuiTi 3.0", "Alibaba PuHuiTi", "SF Pro Text", -apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", sans-serif` | Navigation, records, controls, page titles, metadata |
| Reading | `"New York", "Songti SC", "Source Han Serif SC", "Noto Serif SC", Georgia, serif` | Document title and prose, quotations |
| Mono | `"SFMono-Regular", "Cascadia Code", "Roboto Mono", Menlo, monospace` | Times, counts, paths, sources, keys |

Alibaba PuHuiTi 3.0 leads the UI stack, so an installed copy wins for Latin and
Chinese alike; the rest of the stack is the fallback for machines without it.
The prototype ships no webfont (it must open offline), so this is a preference,
not a download. Times, counts and paths stay in mono.

| Role | Size / line height | Notes |
| :--- | :--- | :--- |
| Document prose | 17 / 1.8 | Serif, 42rem measure inside a 752px column |
| Record text | 14.5 / 1.62 | Sans; the timeline is a log, not a reading surface |
| Body | 16 / 1.65 | Forms, long UI copy |
| Small body | 15 / 1.6 | Default interface text |
| UI | 14 / 1.45 | Labels, actions, navigation |
| Metadata | 13 / 1.5 | Secondary facts |
| Caption | 12 / 1.4 | Absolute floor; short labels only |
| Page title | 26 / 1.15 desktop, 30 / 1.2 mobile | Sans; one per destination |
| Document title | 34–40 / 1.1 | Serif; shrinks to 28–32 on canvas |
| Material title | 13 / 1.4 | Sans, 540 weight |

Rules:

- No text below 12px. The probes fail any leaf text smaller than that.
- No webfonts. The interface must remain readable offline and must not depend on
  font metrics for layout.
- Times, counts, paths and keys use mono with tabular figures.
- Body copy is never justified. Paragraph spacing is 1em; there is no first-line
  indent.
- Titles are not duplicated between the chrome and the page. A top-level screen
  has only its H1; the chrome carries a path only for nested views such as
  `文稿 / 有限精力` or `回看 / 时间`.

## Space and shape

| Item | Value |
| :--- | :--- |
| Base unit | 4px |
| Spacing scale | 4 / 8 / 12 / 16 / 24 / 32 / 40 / 56 / 72 |
| Stage padding | 24px |
| Window height | `100vh - 48px` |
| Window radius | 26px |
| Chrome | 46px open, 32px closed |
| Rail | 176px |
| Shell gutter | 12px padding, 10px between rail and card |
| Work card | `--radius-card` 18px; the only white object |
| Desktop gutter | 36px (20px at or below 760px) |
| Record stream | `min(100%, 812px)`, centred |
| Record row | 54px time column, 16px track, body (phone: 12px track, stamp in the kind row) |
| Reading measure | 42rem; document column 752px |
| Context / margin column | 288px |
| Chat dock | 360px |
| Control radius | 8px |
| Overlay radius | 12px |
| Mobile bottom bar | 56px |
| Mobile capture button | 44px |

- The stage has 24px of padding around a 26px-radius window. The window is the
  only object with `--shadow-window`; the work card adds `--shadow-card`. The
  rail adds neither.
- The window is `--shell-tint`, 1px `--shell-line` and
  `blur(40px) saturate(165%)`, with a 1px inner top shine.
- The rail has no background, no blur and no right rule. Its rows are 32px with
  9px padding; hover is `--hover`, the active row is `--active-pill`.
- Content is opaque paper. Sticky rows use `--paper` so text never ghosts over
  scrolling records.
- Overlays are `min(560px, calc(100vw - 32px))` for capture and export and
  640px for search. The scrim is flat `rgba(9,12,17,.42)`, with no blur.
- The first-run welcome page keeps the same stage and card: the card is
  `min(1080px, 100%)` and `min(760px, 100vh - 96px)`, centred on the plane.
- Traffic lights are 10px circles with a 0.5px inner outline; they are
  decorative, `aria-hidden`, and never the only way to do anything.

## Material and motion

| Level | Rule |
| :--- | :--- |
| Stage | Four soft radial fields over a 150° gradient, with a 3.5% grain at overlay blend so the fields do not band. The stage is the only atmospheric surface. |
| Window | `--shell-tint`, 1px `--shell-line`, 26px radius, `--shadow-window`, `blur(40px) saturate(165%)`, inner top shine. |
| Rail | None. It is the window plane. Navigation uses 32px rows; the active row is a white pill. |
| Work card | `--paper`, 18px radius, `--shadow-card` with a 1px inner hairline. It fills the shell row. |
| Record band | `--hover` or `--selection`, full width of the record stream, square. The band is painted behind the row, never on a card. |
| Material card | `--panel-solid` or `--paper`, 1px hairline, 13px radius, no shadow. |
| Overlay | `--paper-solid`, 1px `--hairline-strong`, 12px radius, `--shadow-overlay`. |
| Selection | Neutral band; the row's node and time pill change state. |
| Focus | `:focus-visible` 2px `--accent` outline, 2px offset. |

Scrollbars are a hint, not furniture. The scrollports listed in `styles.css`
have `scrollbar-width: thin`, a transparent track and a transparent thumb at
rest. While the surface is moving it carries `data-scrolling="true"`, which
paints the thumb `--scroll-thumb`; 700ms after the last scroll the attribute is
removed and the thumb fades out. Hover is deliberately not the trigger. The
capture-phase listener covers scrollports the renderer replaces on each route.

Motion tokens are `--fast: 120ms`, `--medium: 160ms`, `--slow: 200ms`, with
`cubic-bezier(.2,.7,.2,1)`. Permitted animations are opacity and an 8px
translate. The composer may fade between inline and detached states. There are
no springs, no hover lift, no scale, no shimmer, no looping ambient motion. Under
`prefers-reduced-motion: reduce`, durations collapse and no transform is needed
to read or operate anything.

## Components

### Window, rail and navigation

- The window is one plane: a transparent, borderless chrome row, then the rail
  and the work card side by side. The rail has no background, no blur and no
  divider; it is painted on the window's glass.
- Three destinations: `随记 / 文稿 / 待办`, 32px rows, 16px icons, 13px labels.
- Selected: a white pill (`--active-pill`) with a 1px `--active-ring` inset edge
  and 560 weight. Hover is a neutral wash. There is no accent track.
- `回看` is not a nav row. Below the destinations sits a week card — a summary
  and a link in one surface: `本周`, a record count, seven daily bars, then
  deep time or `回看这一周`. The card is `rgba(255,255,255,.42)` with a hairline;
  on any review route it takes the active-pill state. Its numbers come from
  `derive.js`, like every other count.
- Bottom: the real workspace path in 12px mono and `设置`.
- No capture row. Global capture is taught on the welcome page and reachable
  from the chrome `记` and the mobile `＋`.
- No avatar, user label, sync badge or theme switch in the rail.
- Both the rail and the chrome collapse from chrome actions; `data-rail="closed"`
  and `data-chrome="closed"` on the shell drive the transitions.

### Chrome

- One search trigger: `搜索或提问 ⌘K`, then a quiet `记`, a chat toggle, an
  appearance control and a collapse control.
- The chrome has no material and no bottom rule. On a top-level screen the
  centre is empty; nested screens show a short path such as `文稿 / 有限精力`.
- The bar never repeats the page H1.
- On a phone it becomes a 48px bar with a menu button, the search icon and `记`.

### Records and the timeline

- The record screen is the work card itself. Main column and a 288px context
  column share it; the context column is separated by one hairline and has no
  panel of its own.
- A sticky filter row carries the filters and the date stamp. It spans the full
  column so scrolled rows cannot show through its gutters. When the H1 scrolls
  away, a 13px `随记` label takes its place at the left of the row; the H1 and
  the label are never visible at the same time. On a phone the label is hidden.
- Rows are `54px time / 16px track / content`; the whole row is a band, not a
  card. Hover paints `--hover`, selection paints `--selection`, both across the
  stream's gutter. The band has no radius and no shadow. At or below 760px the
  time column is dropped: the axis moves to the left edge and a mono stamp joins
  the kind row (`13:05 待办`), giving the reading column the width back.
- The time is a 12px mono pill with a dashed `--hairline-strong` edge; selection
  makes the edge solid and the text `--ink`. On a phone there is no pill: the
  stamp is plain mono and selection moves it to `--ink`. The track is a dashed
  1px line with a 6px node; a selected row's node is indigo and a TODO row's node
  is `--ink-soft`.
- Record text is 14.5/1.62 sans. Kind is a word; there is no colour dot.
- Hover and focus reveal actions on desktop; touch shows them persistently.
- Double-click edits in place. `Esc` cancels, `⌘Enter` saves, the timestamp does
  not move.
- The composer is a record row, not a field: same time column (the `现在` stamp
  joins the label row on a phone), same hollow track node, same type, a bare
  `写一条…` placeholder, `演示 · 不会写入文件` as the hint, and `↵ 记下` as a
  text action that appears only when the row has content.
  In bottom mode, scrolling up detaches it into an opaque `--paper` bar with a
  hairline and shadow, so the row underneath stays readable; returning to the
  bottom attaches it again.

### Documents

- The library is a flat ledger sorted by last edit. No folders, no status filter,
  no status pills.
- Header facts: word count, last edit, source count. No declared maturity.
- Two readings of one object: `正文` and `画布`. They share selection and a
  URL-refreshable state.
- `正文` keeps the article at 42rem with a 288px margin column. Materials appear
  there as cards anchored to the paragraph they support: each card sits at the
  paragraph's vertical position, a 1px indigo Bézier connector joins the
  paragraph's edge to the card, and all cards resolve overlap downward without
  covering one another.
- A comment card is not an annotation. It contains a material: an external
  excerpt (`外部资料`) or one of my records (`我的随记`), with a title, a
  three-line quotation and a mono source line. Selecting it paints a neutral
  band on the paragraph and the card.
- Materials with no paragraph anchor are listed under `还没放到正文`, never
  guessed into the text.
- `画布` is a dotted board with one lane per document section plus a right-hand
  inbox. Lanes share a horizontal spine; cards are 13px paper cards. The root
  card states the material count. Selecting a card opens a 292px inspector with
  its quotation, kind, anchor and `定位`, which returns to the paragraph in
  `正文`.
- Below 1240px the margin column is replaced by an inline `<details>` after each
  paragraph, summarised as `段落旁 · N 份材料`. Comments never disappear; they
  change from margin to inline.
- Tabs appear only when two or more documents are open; one document has no tab
  strip. Tabs belong to documents, not to destinations, and restore each
  document's reading mode and scroll.

### Chat dock

- 360px persistent right dock, opened with `⌘I`, retained across pages.
- On a document it replaces the comment column rather than creating a third
  column. Comment cards and their connectors hide while chat is open.
- `问` is read-only. `改` and `写` produce proposals. Human edits write directly.
- A proposal is visible both in the conversation and beside the affected text,
  with `接受` and `拒绝`. Accepting offers undo; editing the body marks the
  proposal stale.

### Controls

- Primary action: ink fill, paper text, 8px radius, 36px height.
- Secondary: transparent, 1px hairline.
- Text action: accent text, no underline until hover.
- Destructive action: error text, never a red fill.
- Disabled: 50% opacity and no pointer; the reason is stated in text nearby.
- Every icon-only button has an accessible label. Every visible action either
  works in the prototype or says it is a demo.

### Overlays

- Capture, search, export and the move picker are overlays. Settings is a page.
- Dialogs are centred, solid paper, with a flat scrim. The focus trap cycles;
  closing returns focus to the trigger.
- `Esc` closes, except when a capture draft exists: it saves and offers undo.
- The prototype marks any action that would write, sync or export with `演示` or
  `不会写入文件`.

### Settings

- A standalone route with section navigation on the left and rows on the right.
- Sections: `工作区 / 启动 / 外观 / 时间线 / 采集 / 智能 / 数据`.
- Startup is a choice between `恢复上次的页面` and `进入随记`, each with a
  sentence describing what will happen.
- Timeline direction is a real preference with a description of composer
  behaviour.
- The workspace path is shown as a fact; the prototype states that it does not
  read or write it.
- The native, sparse feel comes from rows and hairlines, not from a settings
  modal.

### Empty, error and missing states

- Each screen gives one executable sentence and at most two real actions.
- No illustrations, no metric walls, no “all clear” celebration.
- An error stays inside the object with a 2px error rule and a named next step.
- A missing file shows `找不到这个文件` with `重新定位` and `打开工作区文件夹`.
- A failed write keeps the draft and places the error inside the composer.
- With no agent, search still works and the answer area says
  `本地 agent 未连接 · 仅搜索`.

## Copy

- Brand: **OrgDown**. Subtitle: `本地 · 纯文本`.
- Prefer verbs over nouns: `成文稿`, `成待办`, `开始 35 分钟`, `这次先不看`.
- Do not scold. `今天没有承诺。加一件，或从随记提升一条。` is the empty task
  voice.
- Do not promise. `预览已生成` describes what happened; `已发布` is never shown.
- Machine text is always attributed: `机器建议 · 不会写入`,
  `提案 · 不会直接写入`.
- Never claim file I/O the prototype does not perform. Say `演示`,
  `不会写入文件`, `原型不会打开 Finder`.
- Never show an unsupported total, percentage or trend. If a number has no
  derivation, it is removed.

## Deleted language

The redesign removed, and must not reintroduce:

- navigation counts, dots and attention badges;
- `工作台 / 批注 / 资料画布 / 产出物 / OUTPUT / 达芬奇`;
- document status (`草稿 / 成形中 / 已定稿`) and status filters;
- `先留着`, `已同步`, `已发布`, `100%`, `436 条`, `下午更顺`, `周三产出最多`;
- avatar, `本地用户`, local-first badges;
- stacked gradients, white inner borders, glows, noise, decorative quotation
  marks, word clouds and stacked time bars;
- the separate `引用` reading and its reference ledger, replaced by anchored
  comment cards and the canvas material board;
- a separate settings overlay;
- compatibility routes and route aliases;
- a fourth nav row for 回看 (the week card replaces it);
- the frosted rail, the per-screen record card and the bronze accent.

## Accessibility and verification

- All interactive targets are at least 28px in the dense desktop chrome and 44px
  on touch.
- Text contrast is measured on the composited surface, including the window
  plane the rail sits on.
- Landmarks: one `main`, labelled `nav`, labelled dialogs with `aria-modal`,
  `role="tablist"` for document readings, `aria-current` for destinations and
  for the review card while a review route is open.
- Status changes use `role="status"`; errors use `role="alert"`.
- Keyboard: `⌘K` search, `⌘⇧I` capture, `⌘⇧S` capture selection, `⌘I` chat,
  `⌘P` switcher, `⌘1/2` readings. `⌘N` is not used.
- IME composition never submits on `Enter`.
- The layout holds at 200% zoom with prose, a task or a material card visible in
  the first viewport.
- The evidence gates live in `scripts/render.mjs` and `scripts/size-probe.mjs`:
  no console errors, no horizontal overflow, no leaf text below 12px, all
  rendered classes defined, all literal actions handled, dataset validation
  passing, and contrast at or above 4.5:1.
- Comment layout is checked after render and again on resize: every card is
  `laid`, cards do not overlap, and the connector SVG matches the layer size.

## Implementation notes

- Tokens are CSS custom properties. A component must use them, not a raw colour,
  unless it is a computed composite used in evidence.
- The stage gradient, window, rail and paper are defined once in `styles.css`.
  Screens compose layout; they do not redefine material.
- The rail uses the same ink tokens as the window plane; it no longer overrides
  them, because it no longer paints a composite of its own.
- Comment placement is JavaScript (`layoutDocComments`) because it depends on
  rendered paragraph positions; the visual rules stay in CSS.
- The prototype is plain HTML, CSS and JavaScript, with no build and no
  dependency. `docs/` is descriptive, not generated.
- This language has entered the product (`ADR-0266`): `apps/web` renders Mist,
  and `packages/design-tokens/src/tokens.css` is the shared source. Product
  rules now live in `docs/design-system.md`; this note describes the prototype
  as it stands and is not the authority when the two disagree.
