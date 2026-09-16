# ADR-0127: A Cluster Is a Workbench for One Output

* **Status**: Accepted, **superseded in part**: §1–§2 (the material list is the deliverable's
  own citations, and the deliverable is the note the workbench is opened on) are superseded by
  [ADR-0132](0132-the-workbench-holds-the-references.md) — the workbench is a **board** that
  holds the references, and the output is a note it names. §3 (edges are links), §4 (positions
  are view state) and §5 (the surface is the pointer's) stand — and §5's gesture list is
  complete as of [ADR-0137](0137-a-canvas-is-zoomed-and-fitted.md), which added the zoom and the
  minimap it named as not done.
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (product call: the cluster is a canvas aimed at a deliverable)
* **Scope**: `apps/web` (`features/clusters/**`, `pages/{ClusterPage,ClusterBoardPage}.tsx`,
  `app/AppRouter.tsx`, `pages/NotePage.tsx`);
  **supersedes `ADR-0126` §1's framing** (a cluster is a name); keeps `ADR-0126`'s gathering
  rule and its `cluster:` field; `F-OE-013`, `F-OE-008` (canvas), `F-OE-007` (creative
  projects), `F-OE-009` (links), `F-OI-001` (export), `F-IA-008`/`F-OI-008` (derivatives,
  plugin tier); `ADR-0002`, `ADR-0036`

## Context

`ADR-0126` answered "how are a cluster's members found": a cluster is a *name* the workspace
already uses, and its members are what carries the tag or points at the note. That is a true
rule and it shipped — the name page, the `cluster:` field — but it describes a **reading**
(what belongs to a name), not a **place of work**, and the product means the second thing.

The product's own description of a cluster:

> 一个以某个明确的产出物为目标的工作台，形式是一个无限画布；画布上可以加入时间线的 entry（某些想法）、
> 参考资料卡片、一些 notes，以及它们之间的关联关系，最终输出一个产出物。第一步的输出是新的 note，
> 未来可能被插件扩展成视频之类。
>
> 技术调研：查很多资料 → 从资料里得到观点 → 观点被合理地编排成文章，文章就是产出物。
> 长篇小说：世界观、人物设定、建筑、地图、梗概、大纲、前后章节都是**下一章的物料**，当前章就是产出物，
> 而它又成为下一章的物料。

Two properties of that description decide most of this record. **The work is aimed at one
output**, and **the material is what the output will be made of**. Everything else — the
canvas, the cards, the lines — is how that is seen.

Three facts about the application made the shape cheap:

* The link graph already exists, in one direction and the other (`F-OE-009`): the repository
  answers "what does this note point at, in mention order" (`referencesFrom`),
* a note **is** a deliverable the product can already finish: it is editable, it has an outline,
  it exports (Markdown, HTML, PDF, Word, EPUB, a zip of notes) — `F-OI-001`,
* the second half of the fiction example is not a new mechanism: a chapter that becomes the next
  chapter's material is a note that cites a note, which is the same edge one step on.

## Decision

### 1. The deliverable is a note, and the note is the output

`/clusters/<slug>` is the workbench of the note `slug`. The note's own text is the output: what
the user writes there is the article, the chapter, the report. The first output type is
deliberately the one the product already produces end to end — a note that can leave the
application in six formats — and a **derivative** output (a deck, a script, a video) is a
plugin-tier feature that reads this note (`F-IA-008`, `F-OI-008`, `ADR-0125`).

### 2. The materials are the note's own citations

Everything the deliverable's text references is on the canvas, one card each, in the order the
note mentions it. A reference to something the workspace no longer has keeps its card and says
so, because the user wrote that line.

**There is no membership list beside the text, and that is the point**: what this record
refuses is a *store*, not a control — `ADR-0129` later added a gathering row that **writes the
reference into the note** for you, which leaves this rule intact. Stated as it was written: a material is added the way every
other link in this application is added — by writing `[[` in the note (`F-OE-009`). The
workbench therefore cannot disagree with the document it is for: the article uses a source
because the article says so. `ADR-0126`'s name-based gathering stays as the way to *find*
candidates (the `cluster:` field, the name page); it is an index over the workspace, not the
membership list.

### 3. The relations are those links, drawn

An edge on the canvas means "the output cites this". It is not a second store of relationships:
it is the sentence in the text, drawn. Material-to-material edges were not in this slice — an
edge between two sources is a claim the text has to make, and the shape of that claim is its own
decision. **That decision is `ADR-0128`**: an edge is a link in one of the two texts, so the
canvas now draws every link among its nodes.

### 4. The canvas is a view, and its layout is view state

Positions live in `.orgdown/clusters/<slug>.json`, beside the workspace and never in a note.
`ADR-0002` decides this by its own test — deleting that file loses nothing the text says — and
the automatic layout brings every card back, which is why the file is allowed to be lost.
A card the user has placed keeps its place across visits, and a card added since the last visit
is laid out automatically rather than dropped on top of somebody's arrangement.

### 5. The surface is the pointer's: drag a card, drag the background

One canvas, no zoom in this slice, no panels: cards move, the surface pans, and the output is
the card with the tint. On a narrow window the surface is 24rem tall and the page scrolls around
it — a workbench on a phone is a workbench you look at, not one you arrange (`ADR-0123`'s
shapes apply to it like every other surface).

## Consequences

* Measured on the running application (`docs/guides/ui-probes.md`, the `demo` dataset): the
  workbench of 周回顾 draws the 产出物 card, the material card 间隔重复 and **one** edge (one
  reference, one line); dragging that card by (140, 200) leaves it at `572, 248` and writes
  `.orgdown/clusters/周回顾.json`.
* The two halves of a cluster now have one story: **the name finds things** (`cluster:` and the
  name page), **the note says what is used** (the canvas). Both are derived; neither is a store.
* Fiction's "this chapter is the next chapter's material" needs no feature: a chapter citing a
  chapter is an edge, and the next workbench is opened on the next chapter.
* **Named, not hidden**: material-to-material edges, drawing or images on the canvas
  (`F-OE-008`'s whiteboard half), non-note outputs (plugin tier), and any AI assistance on the
  canvas (`F-OE-007`'s workflow instructions) are not in this slice. The canvas also has no zoom
  and no minimap, and a workspace with hundreds of materials will want both.

## Alternatives considered

* **A cluster record of its own** (a `clusters/<name>.org` manifest listing members and
  positions). Rejected: the output's text already lists what it uses, and a second list would
  drift from the document — the failure mode is an article that cites something the canvas does
  not show.
* **The name as the membership list** (`ADR-0126` alone: everything tagged `#项目A` is on the
  canvas). Rejected as the definition: a canvas is *curated*. Every note that happens to carry a
  tag is not material for this article, and a workbench that grows by itself is a workbench
  nobody arranged. It stays as the gathering aid.
* **Positions inside the note** (a `#+BEGIN_CLUSTER` block with x/y per reference). Rejected: the
  position of a card is not knowledge about the material, and writing it into the document makes
  every drag a text edit with an undo step. `ADR-0002`'s test settles it.
* **A canvas library** (React Flow, tldraw). Rejected for this slice: two gestures and a few
  lines are a hundred lines here, and the dependency would bring its own interaction model,
  its own styling and its own upgrade path for a surface that is still being designed.
* **Materials as free cards** (a card that is not a reference — a pasted quote, an image, a note
  that has not been written yet). Rejected for now: every material has to exist somewhere in the
  text before it can be cited, and "a card that is only a card" is a second kind of content
  (`F-OE-001`'s unnamed addressable blocks are the honest prerequisite).

## Compliance

* `apps/web/src/features/clusters/model/cluster-layout.test.ts` — one layout file per
  deliverable; positions are read back; a nonsense coordinate is dropped rather than refusing
  the file; writing is stable and rounded; the automatic layout puts the output first and the
  materials beside it in mention order, wraps to a second column, and **never moves a card the
  user placed**.
* `apps/web/src/pages/ClusterBoardPage.test.tsx` — a deliverable citing a note, a timeline entry
  and something that is gone: the canvas draws the 产出物 card, both resolvable materials with
  their excerpts, the missing one as "找不到这篇了", and says how materials arrive when there are
  none.
* Measured on the running application: the numbers in Consequences, with the workbench
  screenshotted before and after a drag.
* `pnpm verify` — the whole gate.
