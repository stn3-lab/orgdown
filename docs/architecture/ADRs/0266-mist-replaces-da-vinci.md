# ADR-0266: Mist Replaces Da Vinci

* **Status**: Accepted, partly superseded by `ADR-0309`; revised by `ADR-0317`
* **Date**: 2026-10-28
* **Deciders**: OrgDown product owner and maintainers (the approved Mist
  direction in `docs/design/prototype/`)
* **Revises**: `ADR-0265`'s sentence that `da-vinci` is not renamed; `ADR-0260`
  (the theme registry now holds one language); `ADR-0264` (five destinations
  become three plus review, and review is addressed by path); `ADR-0234` (the
  radius set); `ADR-0233` (the type table); `ADR-0055` (documents are read in a
  serif face)
* **Scope**: `packages/design-tokens/src/tokens.css`,
  `apps/web/src/app/styles/index.css`, `apps/web/src/shared/theme/`,
  `apps/web/src/shared/components/layouts/`, `apps/web/src/widgets/app-sidebar/`,
  `apps/web/src/pages/`, `apps/web/src/features/review/`, `apps/web/index.html`,
  `scripts/*-probe.mjs`, `docs/design-system.md`, `docs/design/typography.md`,
  `docs/guides/ui-probes.md`

## Context

The prototype in `docs/design/prototype/` had moved to **Mist**: one neutral
stage, one white work card, a rail that paints nothing, a single indigo accent,
bands rather than boxes, and scroll chrome that appears only while a surface is
scrolling. The application was still built from the Da Vinci language the
prototype had left behind — a frosted continuous surface, a 24px card, a
nine-colour palette of warm and mineral tints, six type steps, a visible
scrollbar and five navigation destinations.

Keeping the two apart had started to cost more than it protected. The prototype
was the thing being approved, and the product was the thing people used; every
review compared a screenshot of one against a running copy of the other. The
product owner asked for the language to be applied to the real application,
in one pass, on a branch of its own.

Three choices were made before the work began and are not revisited here:

1. the whole application moves, including the canvas, the review panels,
   settings and the capture window;
2. the rail becomes the prototype's **3 + 1** shape;
3. **Mist replaces Da Vinci** rather than sitting beside it.

## Decision

### 1. `mist` is the only interface theme, and the default

`shared/theme/interface-theme.ts` registers one theme:

| Id | Name | Description |
| :--- | :--- | :--- |
| `mist` | 薄雾 | 中性纸面、靛蓝强调与克制的层次。 |

`data-ui-theme="mist"` is written on `<html>`; the pre-paint whitelist in
`apps/web/index.html` accepts only that value and falls back to it if a cached
setting says something else. A workspace that stored `da-vinci` keeps working:
the registry no longer contains it, so the normal fallback applies and the next
write stores `mist`.

The attribute contract from `ADR-0260` is unchanged. Addition is still a
registry entry plus a `[data-ui-theme='<id>']` token block, never a page
rewrite. What changes is that there is now one language, not two.

### 2. One plane, one work card, a rail that paints nothing

| Layer | Mist |
| :--- | :--- |
| Stage | A soft neutral plane with four large radial fields, topped by a 3.5% grain. The host window remains the only window: no fake desktop, traffic lights or outer edge. |
| Rail | 288px, full-height translucent material with one hairline and no independent radius. It owns the native traffic-light row while open. Rows are 32px tall with a 14px icon and 13px text; the current row is a white pill with an inset hairline. |
| Paper | `#FCFDFF`, inset in the tinted work plane, 12px radius and one restrained ambient shadow. It is the only large white object; there is no blur inside it. |
| Window chrome | 44px, outside the page and above the work plane; it contains history, open documents and window tools. |
| Context column | 288px, material cards at 13px. |
| Chat dock | A column of the same plane: 360px, a hairline on its left, no card, no shadow; 320px between 1024 and 1279px. |
| Overlay | 12px radius, paper, hairline, the overlay shadow. |
| Drawer (below `lg`) | `--app-shell-radius` (26px), the one place that keeps the shell's round edge. |

### 3. One accent, one neutral ramp, four text levels

The palette is a single neutral ramp with indigo `#4F5BD5` (`#8B93FF` in dark)
for actions, links, tags, focus and the one filled action in a view. Navigation
selection is the neutral `bg-nav-selected` wash. Machine output keeps the
`ai-accent` teal as the only colour allowed to mean "not the user's own writing".

Text has **four** levels — `text-primary`, `text-soft`, `text-secondary`,
`text-disabled` — and no fifth. `text-soft` exists because a record's prose and
a heading's description need a step between ink and muted that the previous
three-level scale forced into one or the other.

The writing prompt is no longer a warm surface. Mist has one ramp; the place a
thought begins is marked by its position on the page, not by hue.

### 4. Documents are read in a serif face; everything else keeps the UI face

`--font-sans` prefers an installed Alibaba PuHuiTi and falls back to the system
stack; **no webfont is loaded**, so the application still opens offline and
makes no third-party request.

`--font-content-serif` — New York, Songti SC, Source Han Serif SC, Noto Serif
SC, Georgia — is the face of a **document**: note body, note title, and the
record editor. Records in the stream, tasks, calendar, review, chat and chrome
stay in the interface face. This revises `ADR-0055`: writing and reading are
still the same text, but that text is now serif at `text-content` (17 / 30.6)
and the editor uses the same face as the reading surface.

### 5. The type scale is the measured table, not a list of intentions

Twelve pairs are declared in `tokens.css`, and `type-scale-probe` fails on a
pair that nothing uses, because an unused token generates no CSS at all:

| Token | Size / line height | Used for |
| :--- | :--- | :--- |
| `text-h1-m` | 30 / 36 | A phone document title and the week's large figure on a narrow screen |
| `text-h1-d` | 26 / 30 | A page title |
| `text-doc-title` | 34 / 37 | A document title at `sm` and above |
| `text-h2-d` | 20 / 25 | A note row, a section heading |
| `text-h3-d` | 16 / 22 | A subsection inside a card |
| `text-body` | 16 / 26.4 | Interface prose |
| `text-content` | 17 / 30.6 | A document's prose; moves with 正文字号 |
| `text-record` | 14.5 / 24 | A record in the stream |
| `text-small` | 15 / 24 | Secondary prose |
| `text-ui` | 14 / 20.3 | Navigation, controls |
| `text-label` | 13 / 19.5 | Metadata, counts |
| `text-caption` | 12 / 16.8 | The smallest meaningful annotation |

The record line height is **24px**, not 23.5: a record's checkbox is a 24px
label inside the line, and a 23.5px rhythm made two adjacent labels overlap by
half a pixel (`scripts/hit-target-probe.mjs` measured it).

### 6. The radius set is closed and measured

Every rounded corner is one of seven values, and `shape-probe` fails on an
eighth:

| Radius | Use |
| :--- | :--- |
| 1px | A bar in the rail's week card |
| 3px | A heatmap swatch or an inline tag |
| 8px | `rounded-control` — inputs, buttons, rows |
| 12px | An overlay, menu or the week card |
| 13px | `rounded-card` — a material card or panel |
| 18px | The work card |
| 26px | The shell and the drawer |
| full | Pills and chips |

In dark mode the work card keeps a **hairline inset** rather than a shadow;
elevation is a colour change for cards and a shadow only for overlays.

### 7. Navigation is three destinations and one week

The rail carries **随记 `/timeline` · 文稿 `/notes` · 待办 `/tasks`**, then one
**光阴** week card. It carries no counts, no task sublists and no saved views:

* 日历 and 洞察 fold into one page, **光阴** (`/insight`);
* the separate 回顾 row is gone; the week is one destination, not three views
  (`ADR-0288`, which supersedes `ADR-0281`'s three readings);
* saved views move to the command palette as `视图：名称`, because a saved query
  is a way back to the record and the record is where the rail already is.

The week's page is addressed by **path**, not query: `/insight`. `/review`,
`/review/*`, `/calendar` and `/insights` redirect to it, keeping their query
and hash. This revises `ADR-0264`'s `/review?view=…` addresses and its
five-destination list; the rest of that decision — one reflection surface, two
working modes, no feed — stands.

The week card is the rail's one piece of evidence: this week's record count,
seven day bars from `repository.activity()`, and focused time from
`repository.clockRecords()`. It links to `/insight`, marks itself current there (`ADR-0288`), and is
absent when the workspace is empty.

### 8. Settings are a page with an address

Settings moved from a dialog owned above the routes to a page at `/settings`,
carried by `PageShell / PageToolbar / PageBody`. The twelve
`[data-settings-surface]` groups are unchanged; the surface that used to be the
dialog is now the page's body. The rail's foot row, the journal toolbar and the
`⌘,` command all navigate. A settings dialog is a second way to render the same
content and one more thing that can drift.

### 9. Scroll chrome belongs to the act of scrolling

The visual thumb is 8px in a 12px hit area, transparent until the surface is
scrolling and fading 700ms after it stops. Hover is deliberately not the
trigger: the pointer rests over the column most of the time, and a
hover-revealed thumb would never be hidden. The `[data-scrolling='true']` flag
is written by `use-auto-hide-scrollbar`; Firefox gets the same language through
`scrollbar-color`.

### 10. The probes are the compliance mechanism

Every claim above is measured on the running application at 1440×1024,
1024×768 and 390×844, in both appearances:

| Probe | Holds |
| :--- | :--- |
| `theme-toggle` | `mist`, 288px full-height rail, 12px paper, 44px chrome, auto-hiding scrollbar, chat dock, the 3 + 1 destinations |
| `shape` | The seven radii, the light card shadow, the dark card hairline |
| `type-scale` | Twelve declared pairs, each computing to its declaration, every visible text inside the table |
| `icon-style` | 1.6px stroke, a closed size set including 12px |
| `content-surface` | Rules rather than cards beyond 随记; settings' twelve groups on the page |
| `continuous-stream` | A record is a band, not a card; 812px stream; 36px gutter; 14.5px text |
| `accessible-controls` | The rail's three destinations and the week card's current state |
| `hit-target` / `focus-ring` | 24px targets and rings that take the shape of the field |
| `shell-boundary` / `layer` | 44px `data-app-topbar`; native vibrancy compensation; the dock static; settings a page |

## Consequences

* A person using the application and a reviewer reading the prototype now see
  the same interface, so a design conversation is about behaviour rather than
  about which screenshot is current.
* The theme registry holds one entry. The `data-ui-theme` attribute, the cache
  key and the workspace setting all remain, so a second language is still an
  addition rather than a rewrite.
* The rail has three destinations and a week card. Calendar and insights are
  reached through 光阴, one page (`ADR-0288`); saved views through the palette. A destination that is
  not in the rail is still addressable and still in the palette.
* Documents are serif; records and chrome are not. A workspace that prefers a
  single face must change the tokens, not the pages.
* Settings has an address, so it survives reload, back/forward and a shared
  link, at the cost of one more page in the shell.
* Historical records that describe the Da Vinci surface remain readable as
  history. They do not describe the application any more.

## Alternatives considered

* **Keep both languages and let the workspace choose.** Rejected: the
  prototype was the thing being approved, and two languages make every rule in
  `docs/design-system.md` conditional.
* **Keep `da-vinci` as the identifier and change only its values.** Rejected:
  the identifier would then name a language it no longer describes, and every
  comment, test and document would have to say "Da Vinci means Mist now".
* **Keep five destinations and add the week card.** Rejected: the card answers
  the question the 日历 and 洞察 rows were being clicked for, and five rows plus
  a card is a rail that is mostly navigation.
* **Keep settings as a dialog.** Rejected: the content is a workspace's
  configuration, not a temporary answer to a page; a page can be linked and
  reloaded into.
* **Keep the visible scrollbar.** Rejected: a permanent thumb and track is a
  control surface living in the reading column.

## Compliance

The decision is satisfied when:

* `interface-theme.ts` registers only `mist`, and a stored `da-vinci` renders as
  `mist` without an error;
* the rail is 288px with a translucent material and one hairline, carries the
  `OrgDown` identity, direct creation, a compact 光阴 row, and 随记 / 文稿 / 待办,
  and carries no sublists or saved views;
* `/insight` renders the week's numbers and its calendar, and `/review`,
  `/review/*`, `/calendar` and `/insights` redirect to it (`ADR-0288`);
* `/settings` is a page and all three entry points navigate to it;
* a document is serif at `text-content`; a record is `text-record`; chrome is
  `text-ui` / `text-label`;
* every colour, radius, shadow and type step used by the application is
  declared in `tokens.css`;
* the probes above pass in both appearances and at all three widths.

## Current shell amendment

`ADR-0309` supersedes the first Mist shell's transparent 176px rail, 46px
sticky toolbar, 18px floating work card, and serif document face. The current
application uses a 288px full-height material rail, a 44px window chrome, a
12px paper inset in a tinted work plane, and one sans reading face. The Mist
principles above remain the reason for that structure; the amended values are
the current contract.

## Supersession note

This decision supersedes the sentence in `ADR-0265` that `da-vinci` is not
renamed; the identifier is now `mist`. It revises the parts of `ADR-0260`
(theme list), `ADR-0264` (destination count and review addresses), `ADR-0234`
(radius set), `ADR-0233` (type table) and `ADR-0055` (reading face) named above.
The records themselves remain readable as the reasoning that led here.
