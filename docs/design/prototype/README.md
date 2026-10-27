# OrgDown Prototype

This directory is a design rehearsal, not application code. It is a static,
clickable direction for how OrgDown should feel and behave, and it does not
change the storage model, components, routes or tests under `apps/` or
`packages/`. Its outputs — screenshots and reports — go to `.generated/` and are
not committed.

The question it answers:

> How should OrgDown keep a thought, recover it at the right moment, and turn
> accumulated material into something the person can deliver, without turning
> the tool into the work?

## Product judgment

OrgDown is organised around six kinds of work and two bases:

| Work | Surface | Success |
| :--- | :--- | :--- |
| Keep | 随记 | One sentence is saved; no destination is required |
| Find | `⌘K` | The object opens, or the answer names every source |
| Compose | 文稿 | Body and canvas are one object; materials hang off the text as comments; AI edits are proposals |
| Deliver | 文稿 → 导出 | Format, paper, range and manifest are inspectable |
| Advance | 待办 | One task can start in one action and return to its source |
| Reflect | 回看 | Five minutes yields 0–3 useful objects, or one evidenced observation |
| Return | Welcome / launch | Continue writing or see the record in one action |
| Own | Welcome / settings | The person can say where the files are and what may read them |

There are three primary destinations:

**随记 · 文稿 · 待办**

`回看` is not a fourth row in the rail. Like Apple Journal's summary card, the
rail carries a small statistics card for the week — record count, seven daily
bars, deep time — and the whole card opens `回看`. The calendar is not a
destination either: it is `回看 · 时间`, because a calendar is a way of reading
time, not another place to maintain. Settings is a page. The conversation is a
persistent right dock. Capture is inline on 随记 and an overlay elsewhere.

Visually, OrgDown is one window with one card on it. The rail paints no material
and draws no divider — navigation, the review card and the workspace line simply
sit on the window plane. The work area is the only white object; a single indigo
accent marks selection and the one filled action per view. Records are bands,
not cards: hover and selection paint the line full width, and the timestamp pill
and node change state instead of adding a second material. The document has two
readings, margin material in `正文` and a spatial board in `画布`.

Nothing has to be cleared. Leaving a record untouched is a valid state.

## First launch and return

The first launch is a standalone welcome page, not a dashboard:

1. Choose a folder, or open the demo workspace.
2. Confirm the workspace and the current read/write permissions; see what may be
   requested later (calendar, notifications, local agent).
3. Learn capture: `⌘⇧I` for a blank record, `⌘⇧S` to include the selection.
4. Enter 随记.

The prototype cannot open a native folder picker and says so. It never claims to
read or write the demo workspace.

After that, launch behaviour is a setting: `恢复上次的页面` (default) or
`进入随记`. A deep link always wins. With `进入随记`, a dismissible `继续工作`
card in the record margin names the last document and section.

## Screen map

All routes are hash routes. There are no compatibility aliases.

| Screen | Route | Job |
| :--- | :--- | :--- |
| Welcome | `#/welcome` | Establish the workspace, permissions and capture keys |
| 随记 | `#/record` | Capture, recover and decide in place |
| 文稿 library | `#/docs` | A flat ledger of documents and evidence-backed candidates |
| Document | `#/doc/:slug?view=body\|canvas` | One object, two readings: margin comments or a material board |
| 待办 | `#/tasks?list=today\|planned\|waiting\|all` | Compress attention and start a timer |
| 回看 · 时间 | `#/review/time?month=YYYY-MM&day=YYYY-MM-DD` | What happened, including where time went |
| 回看 · 整理 | `#/review/organise` | Two or three evidenced proposals |
| 回看 · 发现 | `#/review/discover` | At most one evidenced observation |
| 设置 | `#/settings?section=workspace\|startup\|appearance\|timeline\|capture\|intelligence\|data` | Workspace, startup, appearance, timeline, capture, agent, data |
| 导出 | `#/export?doc=:slug` | Inspect a preview and manifest; demo only |

`回看` has no rail row of its own; the review card at `#/record`, `#/docs` and
`#/tasks` opens `#/review/time` and takes the active state on any review route.

Overlays keep the underlying route: capture, search/ask, export, quick switcher,
help and the mobile action sheet.

`index.html` is the experience guide: the same direction, screen map and visual
grammar in a reviewable page. `app.html` is the working prototype.

## Run

Open `index.html` or `app.html` directly, or serve the directory:

```bash
python3 -m http.server 4173 -d docs/design/prototype
```

Then open <http://127.0.0.1:4173/>. There is no build step, no package install and
no network dependency. UI text prefers an installed Alibaba PuHuiTi and falls
back to platform fonts; icons are inline SVG.

For the full first-run experience, open `app.html` with a cleared site storage.
The welcome page appears. The demo workspace is one click away.

## Interactions

### Global

| Key | Action |
| :--- | :--- |
| `⌘K` | Search, ask or run a command |
| `⌘⇧I` | Capture a blank record |
| `⌘⇧S` | Capture with the current selection (demo context) |
| `⌘P` | Quick-switch documents |
| `⌘I` | Toggle the conversation dock |
| `?` | Keyboard help |
| `Esc` | Close an overlay, cancel an edit, or close the composer |

`⌘N` is deliberately not used: it conflicts with the browser and the host
application.

### 随记

- The composer is the last or first row according to the timeline setting.
- `Enter` saves and starts the next line; `Shift+Enter` adds a line break.
- In bottom mode, scrolling up detaches the composer into an opaque bar so the
  row underneath stays readable. Returning to the bottom attaches it again.
- Double-click a record to edit in place. `Esc` cancels; `⌘Enter` saves; the
  timestamp does not move.
- Select a record to see its source, relations and machine suggestion in the
  margin.
- `成待办` creates one task and links it. If the record already contains a TODO,
  the action becomes `已有待办 · 打开` and creates nothing.

### 文稿

- `⌘1` and `⌘2` switch between the two readings: `正文` and `画布`.
- `⌘E` opens export.
- A second open document adds a 32px tab strip. `⌘⌥1…9` switches tabs;
  `⌘⇧T` reopens the most recently closed document.
- `⌘I` opens the conversation dock. `问` is read-only. `改` and `写` create
  proposals; accepting is explicit and can be undone.
- `正文` places each material in the margin beside the paragraph it supports,
  the way a word-processor comment hangs off text; the card itself is a
  reference (external excerpt or one of my records), not an annotation.
- `画布` lays the same materials out on a dotted board grouped by document
  section, with an unanchored inbox lane on the right. Selecting a card opens an
  inspector; `定位` returns to the paragraph in `正文`.
- Below 1240px the margin gives way to an inline `<details>` under the paragraph,
  so comments never disappear.

### 待办 and 回看

- `开始 35 分钟` starts a timer from the real clock. Stopping records a demo
  time entry and says so.
- A task returns to its source record or document.
- The week card in the rail opens `回看`; it is not a navigation row. Its count,
  seven daily bars and deep time come from the same derived data as the screen.
- `回看` opens on 时间. `整理` offers two or three proposals; `这次先不看` is
  reversible. `发现` stays empty when the evidence threshold is not met.
- The rail and the chrome each collapse from a chrome action; on a phone the
  rail becomes a drawer with a close control and a flat scrim.
- Time sources are distinguished by line style and a text label, not colour
  alone.

### Mobile

The bottom bar carries the three destinations, with a centred ink `＋` capture
button. `回看` is reached from the week card in the drawer, which keeps the bar
to three items. Selecting a record opens an action sheet.

## Prototype honesty

This prototype has no file I/O, no agent connection and no export pipeline.
Wherever a real application would write, sync or publish, the interface says
`演示`, `不会写入文件` or `原型不会打开 Finder`. A task timer adds a demo time
entry. A capture failure keeps the draft and shows an inline error. Search still
works when the agent is marked unavailable; the answer area says
`本地 agent 未连接 · 仅搜索`.

The demo data is derived from the author's Org journal with credentials, private
URLs, customer names and sensitive material removed, then supplemented with
recent dates. It is sample content, not a user account.

## Evidence

```bash
node docs/design/prototype/scripts/render.mjs
node docs/design/prototype/scripts/size-probe.mjs
node --check docs/design/prototype/app.js
```

Latest run:

```text
Rendered 62 screenshots.
PASS layout, interaction, action and console checks
PASS 24 measurements
```

Everything the commands write lands in `.generated/` and is not committed:
screens under `.generated/screens/`, machine reports under `.generated/reports/`.
Delete the directory at any time and run the commands again.

- [Layout report](.generated/reports/layout-report.json): contrast, journey
  checks, missing classes, missing actions and console status.
- [Size probe](.generated/reports/size-probe.json): rail, context rail, prose
  measure, mobile navigation and overflow at eight widths.
- [Desktop screens](.generated/screens/desktop/): 42 states including welcome,
  record directions, documents, review, settings, overlays, empty, error and
  offline.
- [Wide screens](.generated/screens/wide/)
- [Compact screens](.generated/screens/compact/)
- [Mobile screens](.generated/screens/mobile/)

The renderer drives the prototype in Playwright and checks:

- no console or page errors, and no horizontal overflow;
- no leaf text below 12px;
- every rendered class is defined in the stylesheet;
- every literal `data-action` has a handler;
- `validateDataset()` passes and counts come from `derive.js`;
- contrast of ink, soft ink, muted, faint, accent, machine, error and warning on
  the composited paper, plus faint on the rail, at or above 4.5:1 in both
  appearances;
- journeys: first-run onboarding, resume, inline capture, IME safety, record
  editing without timestamp drift, TODO promotion without duplication, both
  timeline directions, document tabs restoring a reading mode, proposal
  acceptance, agent-off fallback, export honesty and top/bottom composer
  behaviour.

The size probe measures `1440 / 1280 / 1160 / 1100 / 1024 / 900 / 760 / 600` for
随记, a document and 回看. It requires the rail to be a drawer at or below 900px
and pinned above it, the mobile navigation to appear at or below 760px, the
context rail to leave the main column at or below 1100px, and document prose to
stay within 720px.

## Documentation

- [Journeys](notes/journeys.md): needs, the three destinations and the review
  card, ten journeys, cross-journey states, timeline direction and honesty rules.
- [Design system](notes/design-system.md): the one-plane window, bare rail, white
  work card and band selection, the palette, type, space, material, comment and
  canvas components, copy and verification gates. This is the prototype's
  snapshot; the product rules live in `docs/design-system.md`.
- [Home and reflection](notes/home-and-reflection-decision.md): why the welcome
  page is a door, not a home, and why 回看 is a five-minute ritual.
- [Document tabs](notes/tabs-research.md): Obsidian, Notion and Logseq research,
  the on-demand tab decision and its open risks.
- [Window-shape study](notes/window-shape-study.md): the Mist study that fixed
  the one-plane window, the 176px rail and the band selection.
- [ADR-0264](../../architecture/ADRs/0264-the-record-is-the-home-and-review-is-one-surface.md):
  the earlier record-as-home decision. This model departs from its
  five-destination reading and from a nav row for 回看; if adopted, a new ADR
  should replace that part.

## Scope boundary

This is a visual-direction and interaction prototype. Its sample records,
proposals, discoveries and completion states demonstrate intended behaviour
only. Nothing here is evidence that the corresponding feature exists in `apps/`
or `packages/`.

This round deliberately does not:

- wire the prototype into `apps/web`;
- introduce sample data into the real workspace;
- define a persistence layer;
- add compatibility routes or aliases;
- claim real file I/O, agent access or export;
- replace the design system's production source of truth.

The smallest useful implementation slice is still:

```text
resume or record -> capture -> one promotion
```

That slice should prove the path against the existing Org/plain-text contracts:
restore the active document, capture one fragment, keep it in the record,
promote it once without duplicating its source, and return from the promoted
object to that source.
