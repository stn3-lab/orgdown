# Mist — the study that fixed the window

On 2026-10-27 the 随记 screen was rebuilt against the direction chosen that day
(option A in [ui-language-research.md](ui-language-research.md)): one plane, a
transparent chrome, a collapsible rail, one white card.

This note records that study, not a second implementation. The prototype now
carries the result, and the study's standalone HTML, screenshots and probe were
retired when the prototype moved to `docs/design/prototype/`.

Two details in the drawings below are the study's, not the prototype's: the rail
still lists 回看 as a nav row (it later became the weekly review card), and the
reading measure is 740px (the prototype settled at 812px).

## The window, as built

```text
┌──────────────────────────────────────────────────────────────────────┐
│ ●●●  ▤                                    ⌕   记   ◐   ⌃             │  chrome 46px, transparent
│ ┌────────┐  ┌───────────────────────────────────────┬─────────────┐ │
│ │ ▣ OrgDown│  │ 随记                    10 月 27 日  │ 上下文       │ │
│ │ 本地 · 纯文本│ ├───────────────────────────────────────┤ 继续工作     │ │
│ │          │  │ 全部 14  想法 11  摘录 1  待办 1      │             │ │
│ │ 随记      │  ├───────────────────────────────────────┤ 选中的记录   │ │
│ │ 文稿      │  │  09:14 ● 想法 …                       │             │ │
│ │ 待办      │  │  10:42 ● 摘录 …                       │             │ │
│ │ 回看      │  │  …                                    │             │ │
│ │          │  │  13:16 ◯ 新记录 · 写进今天             │             │ │
│ │ org_bkup  │  │         写一条…          ↵ 记下        │             │ │
│ │ 设置      │  └───────────────────────────────────────┴─────────────┘ │
│ └──────────┘      one white card, 18px radius, on the plane            │
└──────────────────────────────────────────────────────────────────────┘
       176px rail         740px reading measure
```

- **One plane.** The rail paints no background of its own and draws no divider.
  The window's glass is the whole backdrop; only the card is a different
  material.
- **A nav strip, not a column.** The rail is 176px against a 740px reading
  measure — about a quarter. At 224px it read as a second pane with its own
  contents.
- **Chrome in the plane.** The top strip is transparent and borderless: traffic
  lights, a rail toggle, then quiet icons. No bordered search field, no bordered
  `记`, no bordered appearance chip.
- **Collapsible.** `▤` collapses the rail (176 → 0, the card takes the width);
  `⌃` collapses the strip to 32px and hides its actions. Both are real state,
  not decoration. Below 860px the rail is a drawer and starts closed.
- **Search is a field in the chrome**, opened by `⌕` or `⌘K`, filtered live,
  closed by `Esc`. Its counts follow the query.
- **The card owns the page head.** The title and the filter row sit in the card
  above the scrollport, because the timeline is newest-at-bottom and a head
  inside the stream would be scrolled away on arrival.
- **The mark is the approved tile.** `docs/design/logo/source/masters/mark-rounded.svg`
  is inlined next to the wordmark and set as the favicon: blue ground, paper
  glyph, sky fold. No letter, no redrawn logo.

## What changed from the previous pass

| Then | Now | Why |
| :--- | :--- | :--- |
| Rail with its own glass and `inset -1px 0 0` divider | Rail with no material, no divider | The divider turned one window into two panes. |
| Rail 224px | Rail 176px, `--gutter` 36px | Against a 740px measure the old rail read as a column of content, not a nav strip. |
| Letter `O` set in type as the brand mark | Inline tile from `docs/design/logo`, also the favicon | The approved identity exists; approximating it in text is worse than using it. |
| Bordered search / `记` / appearance buttons in a bordered topbar | Borderless icons directly on the glass | A control that draws its own box reintroduces the panes the plane just removed. |
| Card covering the whole right column, topbar inside it | Chrome on the plane, card below it | The chrome belongs to the window, not to the document. |
| Rail always present | Rail collapses; chrome collapses | Asked for; also the only way to see whether the plane reads at full width. |
| Flat `rgba(255,255,255,.34)` glass over a saturated stage | `rgba(238,242,248,.86)` over the stage | At .34 the plane took the stage's blue and small text fell to 2.8:1. |
| Dark card darker than the window | Dark plane darker than the card | In dark the card has to read as the lit surface, not as a hole. |
| Search existed only as a caption | Search filters the stream and the counts | A control that cannot act is worse than no control. |
| Selected row: rounded 10px panel with an accent left rule | Selected row: a square band that bleeds into the gutter, plus the time pill and node changing state | A rounded panel with a coloured rule is a different object from the twelve rows around it. |
| Scrollbar: always-visible thin thumb | Thumb appears only while scrolling, fades 700ms after, no track | A permanent thumb plus a track is furniture; the reading column is the product. |
| Composer: a bordered floating field with a filled send key | Composer: a record row — same time column, same track node, same 14.5px type — with a text `↵ 记下` | It is the next record, not a chat box. A filled send key is the chat input's signature. |
| Composer pinned over content at all times | Composer is the last row at the live end; it detaches only when the reader scrolls away | Asked for: at the bottom it reads as an ordinary entry that happens to be editable. |

The earlier findings still hold and are still applied: three depth levels, one
neutral ramp plus one indigo accent, 12px text floor, two filled elements per
view, child radii below parent radii, and one vertical scale.

## The composer, in detail

At the live end it is a row, not a field: the time column carries a dashed time
pill (same as every other row), the track carries a hollow node (an empty slot
waiting to be written into, where a record has a filled one), the kind line reads
`新记录 · 写进今天`, and the input itself has no border, no fill and no
placeholder box. `↵ 记下` is text, and it only exists while there is something to
save or the caret is inside.

Scrolled away from the live end, the row detaches into a 40px bar with a
hairline and a shallow lift. It keeps the hollow node and hides only the time and
kind columns, so it still reads as the same object. There is deliberately no
blur: the stream is masked at its top edge, and a backdrop filter inside a masked
scrollport samples nothing in Chromium — the fill is opaque instead.

The chat field will be the opposite of all of this: a raised surface with a
filled send key and a prompt-like placeholder. That contrast is the point.

## Measured

Run with Playwright at 1440×1000 @2x; contrast sampled from the rendered PNG
with ImageMagick, because the glass has no single computed colour.

| Check | Result |
| :--- | :--- |
| Smallest leaf text | 12px |
| Horizontal overflow at 1440 / 1024 / 390 | 0 / 0 / 0 |
| Rail divider, rail background | none, transparent |
| Rail width vs reading measure | 176px vs 740px |
| Card background | `rgb(252,253,255)` |
| Chrome background / border / button border | transparent / 0 / 0 |
| Rail collapse | 176px → 0, card 1294px, `aria-pressed=true` |
| Chrome collapse | 46px → 32px, 0 visible actions, `aria-expanded=false` |
| Search | opens in chrome, focuses, filters 15 → 3 rows, counts follow, `Esc` restores |
| Brand mark | `#2F6BE0` ground, 2 paths, no letter |
| Selected row | band `rgba(17,24,39,.075)` bleeding −36px, radius 0, no shadow |
| Scrollbar | `thin`, transparent at rest, `rgba(17,24,39,.2)` while scrolling, fades after 700ms, no track |
| Composer at the live end | `data-state=attached`, border 0, shadow none, time column visible |
| Composer scrolled away | `data-state=floating`, hairline + lift, time and kind hidden |
| Selected row and context | agree on the same record |
| Inline capture | appends a row (14 → 15), IME-guarded |
| Light contrast floor | 5.08 (`ink3` on chrome glass); card 6.07, rail 5.08–5.39 |
| Dark contrast floor | 6.54 (`ink3` on card); rail 7.32 |
| Console errors | none |

25 checks, all passing. Screenshots: `evidence-record-mist.png` (default),
`…-selected.png`, `…-composer-floating.png`, `…-dark.png`, `…-rail-closed.png`,
`…-chrome-closed.png`, `…-search.png`.

## Converted into the prototype

The proof has been carried into `app.html`, `styles.css` and `index.html`:

- The window is one plane with a transparent, borderless chrome and a bare
  176px rail; the work area is the only white card.
- The record screen uses band selection, the dashed time pill, the hollow track
  node and the composer-as-record-row.
- `回看` left the navigation. The rail now carries a week card whose numbers
  come from `derive.js` and whose surface opens `回看`. The guide and
  `notes/journeys.md` describe three destinations, not four.
- The document, task, review, settings and welcome screens were re-skinned on
  the same tokens, so there is no second design language inside the app.
- The brand tile comes from `docs/design/logo/source/masters/mark-rounded.svg`; the
  same file is the favicon for both pages.

## Still open

- The card head is fixed above the stream. At 1024 it is 96px of a 640px
  scrollport; the prototype keeps a compact sticky variant rather than a
  separate head.
- The rail at 900px and below is a drawer with a scrim. It closes on
  navigation and on a click behind it, but there is no focus trap yet.
