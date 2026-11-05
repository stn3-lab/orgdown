# Typography Rules

> Status: Normative for the application and the prototype (`ADR-0266`).
>
> Companion to `docs/design-system.md`. The application's runtime values remain
> in `packages/design-tokens/src/tokens.css`; this document explains how to use
> them and what must remain true when the interface changes.

## 1. Purpose

OrgDown is a writing and reading tool before it is a dashboard. Typography must
make sustained work comfortable without turning every screen into a poster.

The interface follows four rules:

1. Body text has a readable floor; it does not shrink to make a layout fit.
2. A larger window adds space, not proportionally larger text.
3. Hierarchy comes from scale, weight, spacing and colour before opacity.
4. Text must survive the user's own font-size preference and browser zoom.

## 2. Type scale

The root font size stays at the browser default (`100%`). Interface sizes are
expressed in `rem`, so changing the root size remains effective.

| Token | Size / line height | Use |
| :--- | :--- | :--- |
| `text-page-title` | `26 / 30` | A display title from `sm` upward; working pages name the destination in the rail or compact bar. |
| `text-doc-title` | `34 / 37` | An open document's title from `sm` upward. |
| `text-h3-d` | `16 / 22` | A document's compact identity row. |
| `text-content` | `17 / 30.6` | Long-form editor and reading prose, in the reading face. |
| `text-record` | `14.5 / 24` | A record in the stream; interface face. |
| `text-body` | `16 / 26.4` | Interface prose, task and calendar copy. |
| `text-small` | `15 / 24` | Secondary prose and explanatory copy. |
| `text-ui` | `14 / 20.3` | Navigation, buttons, forms and primary controls. |
| `text-label` | `13 / 19.5` | Sources, timestamps, counts and secondary metadata. |
| `text-caption` | `12 / 16.8` | The smallest meaningful annotation. |

Chrome, documents and records all prefer **Alibaba PuHuiTi 3.0**, then the
installed system sans stack (SF Pro Text / PingFang SC / Noto Sans SC), so a
record and a document share one voice. Code uses a dedicated monospace face. The
three families are independent settings behind `--app-font-ui`,
`--app-font-document` and `--app-font-mono`; the older `font-sans`,
`font-content-serif` and `font-content-mono` utilities remain compatible aliases.
No webfont is loaded.

`12px` is the minimum for meaningful interface text. This is OrgDown's project
rule, not a universal minimum prescribed by WCAG. Text at `8–11px` is not an
acceptable solution to density. If a surface no longer fits, change its
geometry, reduce the information shown, or move detail into an existing
disclosure surface. Do not make the words unreadable.

### Display scale

Large titles use bounded `rem` and `clamp()` values:

| Role | Range | Rule |
| :--- | :--- | :--- |
| Screen statement | `40–44px` | One editorial statement per screen. |
| Compact screen title | `24–28px` | Narrow windows and short viewports; at most two lines. |
| Mobile document title | `28px` | `DOCUMENT_IDENTITY_CLASS`; steps to `text-doc-title` at `sm`, then stops growing. |
| Welcome display | `48–64px` | Onboarding only; never functional-page prose. |

Display type may use a controlled viewport contribution, for example
`clamp(2.5rem, 2.15rem + 1.25vw, 2.75rem)`. It must reach a hard upper bound.
The compact range is an explicit override, not the result of shrinking a desktop
value until it happens to fit. Body copy, labels and controls never use `vw` for
font sizing.

Chinese display headings must wrap from the available measure. Do not insert a
hard line break to make a desktop composition look balanced; that same break
becomes a four-line poster in a narrow window.

## 3. Reading measure

Use relative measures rather than a fixed pixel column.

| Context | Measure |
| :--- | :--- |
| Default page column | `max-width: 50.75rem` (812px) |
| Long-form document | `max-width: 42rem` (窄 36rem / 宽 52rem) |
| Latin text target | `45–75` characters per line; about `66` is comfortable |
| CJK working target | about `30–40` Han characters per line |

The measure must remain able to average 80 characters or fewer at `200%` text
size. A wider monitor creates margins or room for a margin/inspector; it does not
stretch prose indefinitely.

## 4. Contrast

Normal text must reach at least `4.5:1` against its effective surface. Large
text may use `3:1`, but that exception must not be used for metadata, controls or
anything a user needs to read carefully.

The prototype's declared token pairs are checked against:

* light work card `#fcfdff` and the neutral wash a panel adds over it;
* dark work card `#191d25` and the same wash over it.

`--muted` and `--faint` are semantic text colours, not decorative disabled
states. If their contrast fails, change the token rather than compensating with
font weight or a larger size.

## 5. Responsive and zoom behaviour

* At `1440`, `1920` and `2560` CSS-pixel widths, body and metadata text compute
  to the same size. Only layout width and available whitespace grow.
* At `200%` browser zoom, content may reflow and the mobile composition may
  appear. No horizontal overflow, clipped action or unreachable content is
  acceptable.
* A zoomed or short viewport must expose the primary working object in its first
  screen: document prose, a task, or at least one canvas node. Chrome and
  metadata may collapse; the work itself may not be pushed below a stack of
  titles, view switchers and toolbars. Remove duplicate context before reducing
  type.
* A working page's visible destination is named by the rail, or by the compact
  bar below `lg`; `PageIdentity` remains an `sr-only` `h1` (`ADR-0319`). An open
  document keeps a visible `DOCUMENT_IDENTITY_CLASS` title because the document,
  not the destination, is the thing being named. Both types keep the shared page
  rail.
* At `1180px` or less, a note's right sidebar gives way to its outline and
  material sheets before type shrinks. At `1024px`, the workbench should still
  keep a readable measure; the chat dock gives back 40px there
  (`--app-chat-width: 320px`). If those working widths cannot be preserved, let
  the user collapse the rail from its panel-toggle button before reducing the
  `17px` reading size.
* Below `1024px`, the 176px rail becomes a drawer and the compact bar appears. The content stays single-column and the reading size does not change
  merely because the navigation model changed.
* `text-wrap: balance` may be used on headings; it must not be used to hide an
  overlong heading that needs a real size or content change.
* The user's text-size setting may enlarge document prose independently of the
  interface scale. Metadata may remain stable, but it may not become smaller.

## 6. Component rules

### Navigation and controls

* Navigation, command rows, button labels and form text use `text-ui`.
* Keyboard shortcuts use `text-label` or `text-caption`, never a tiny decorative
  face.
* Control height grows with the type scale. A `14px` label does not belong in a
  `24px` pointer target.

### Timeline and annotations

* Timeline prose uses `text-body`.
* Supporting source copy uses `text-small`; source identifiers may use
  `text-label`.
* Annotation quotes use at least `text-ui`; an annotation is reading material,
  not a tooltip.

### Workbench and document

* Reading and editing prose use `text-content` in the reading face.
* A document title uses `DOCUMENT_IDENTITY_CLASS` and stops growing at the
  desktop step. Working-page headings are accessibility-only.
* Source lists and the document sidebar use `text-label`; no sidebar copy may be
  smaller than `text-caption`.

### Dense surfaces

Calendar cells, settings rows and canvas nodes still obey the floor. Prefer
shorter labels, more row height, or progressive disclosure over microtype.

## 7. Implementation checklist

Before merging an interface change:

1. All visible text computes to at least `12px` at the default root size.
2. Body, timeline and document prose meet their assigned token.
3. Text columns use the documented relative measure.
4. `--muted` and `--faint` meet `4.5:1` on every declared surface.
5. Layout and typography pass at `1440`, `1920`, `2560` and at a `200%` zoom
   proxy.
6. At the `200%` proxy, the first viewport exposes the primary working object;
   a screen containing only chrome fails.
7. The browser can enlarge text without horizontal page overflow or hidden
   actions.

For the standalone prototype, `node docs/design/prototype/scripts/render.mjs`
performs these checks and writes the measurements to
`docs/design/prototype/.generated/reports/layout-report.json` (not committed).

## 8. Sources

* [WCAG 1.4.4: Resize Text](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html)
* [WCAG 1.4.3: Contrast Minimum](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
* [WCAG C20: Allow text to be resized without loss of content or functionality](https://www.w3.org/WAI/WCAG22/Techniques/css/C20)
* [web.dev: Typography](https://web.dev/learn/design/typography)
* [Material 3: Applying type](https://m3.material.io/styles/typography/applying-type)
* [Microsoft Windows: Typography](https://learn.microsoft.com/en-us/windows/apps/design/style/typography)
* [Ant Design: Font](https://ant.design/docs/spec/font)
