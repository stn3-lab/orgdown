# ADR-0128: An Edge Between Materials Is a Link in the Text

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/clusters/model/cluster-edges.ts`,
  `features/clusters/components/ClusterCanvas.tsx`, `pages/ClusterBoardPage.tsx`);
  `F-OE-013` (the "以及它们之间的关联关系" half), `F-OE-009` (the link graph);
  `ADR-0127` §3 (which left this open), `ADR-0002` (the text is the truth)

## Context

`ADR-0127` drew the workbench with one kind of line: the deliverable citing a material, read
from the deliverable's own text. It named the gap in its own words — *"an edge between two
sources is a claim the text has to make, and the shape of that claim is its own decision"* — and
the product asks for it directly: on the canvas one should be able to see "它们之间的关联关系"
between materials, not only their relation to the output.

The two candidates were a **new syntax** in the deliverable (a `#+BEGIN_CLUSTER` block listing
`A -> B : 支持` lines, or typed edges with a closed vocabulary) and the **texts themselves**.

Three facts about this application decide between them, and the third is the one that settles it:

* Org has **no reified link**: there is no place on a link to hang a label. A typed edge is
  therefore not "a small addition to Org" but a block we would invent, carry in every renderer,
  export to every format, and explain to Emacs users.
* The link graph already answers "who cites whom" in both directions (`F-OE-009`), and a
  workbench's materials are already documents the reader can open.
* The relations people actually have while writing are **already sentences in the material**:
  the demo workspace's own pair says "周回顾 → 间隔重复" in one file and "间隔重复 → 周回顾" in
  the other. Nobody had to be taught a syntax to write them.

## Decision

### 1. An edge is a link, read from whichever document wrote it

Two nodes are connected when one of them links to the other with the ordinary reference
(`[[orgdown://note/<slug>][标签]]`, `F-OE-009`). The canvas draws **every link between two nodes
that are on it** — the deliverable citing a material, a material citing the deliverable (a
backlink, which is just as much a relation), or one material citing another.

Direction is the link's direction: the arrow leaves the document that did the citing. The
deliverable's own links are drawn solid, every other link dashed, so "I use this" and "this
points at something else here" read differently at a glance without asking the documents again.

### 2. Nothing is stored, and nothing is invented

No notation, no manifest, no edge list beside the workspace: the edges are recomputed from the
texts every time the canvas is drawn (`ADR-0002`). A link to something that is **not on this
canvas** is not a line — it is not this workbench's business — and a repeated citation of the
same document is one edge. A document citing itself is not an edge.

### 3. A relation with a *name* stays prose

"This supports that", "this contradicts that" are the sentences the author writes around the
link. A typed edge (a closed vocabulary of relations, drawn as labels on the line) would need
the syntax Org does not have; it is named as future work in the same family as `ADR-0126` §5's
per-cluster context metadata, and it is not needed to see the shape of a piece of work.

### 4. Two documents that cite each other draw two arrows

They curve apart rather than lying on top of one another, because two arrows is what the text
says. The demo workspace does exactly this, which is why it is also the compliance evidence.

## Consequences

* The workbench now shows the whole picture the product asked for: the output, its materials,
  and the relations among them — all of it derived from sentences that already existed.
* The fiction case needs no mechanism of its own: a chapter citing the previous chapter is an
  edge, and the previous chapter's own workbench shows the same link from the other side.
* "Why is this line here?" is answered by opening either end: the line is a sentence, with a
  label and a position in a document (`ADR-0061`).
* The canvas reads one reference list per material when it opens. A workbench holds dozens of
  cards, not thousands; a canvas with hundreds will want that read to be incremental, which is
  named here rather than discovered later.
* **Named, not hidden**: typed edges (with a vocabulary and a syntax), edges to documents that
  are not on the canvas (a "show neighbours" mode), and any AI reading of the graph
  (`F-OE-007`'s workflow instructions) are not in this slice.

## Alternatives considered

* **A `#+BEGIN_CLUSTER` block in the deliverable listing the edges.** Rejected for now: it
  invents a syntax that every renderer, exporter and Emacs user would then have to know, and it
  puts a relation in the *deliverable* even when the thought belongs to the material ("this
  paper contradicts that one" is a fact about the papers).
* **Edges in the layout file beside the workspace.** Rejected on `ADR-0002`'s test: a relation is
  knowledge, and deleting the file would lose it. The layout file holds positions only.
* **Only the deliverable's links.** Rejected: it is what `ADR-0127` shipped, and the product asks
  for the relations between materials.
* **Typed edges with a closed vocabulary** (`supports`, `contradicts`, `example-of`…). Rejected
  for this slice — see decision 3 — and this is the record a future one would replace.
* **Drawing edges between cards the user has not both placed on the canvas** (walking the graph
  outward). Rejected: a canvas is curated, and a workbench that pulled in everything two hops
  away would be a graph view, which is `F-OE-009`'s surface, not this one.

## Compliance

* `apps/web/src/features/clusters/model/cluster-edges.test.ts` — the deliverable citing a
  material; a material citing the deliverable back (the demo's own pair, two arrows); a link
  between two materials; links to documents that are not on the canvas left out; a repeated
  citation counted once and a self-link never.
* `apps/web/src/pages/ClusterBoardPage.test.tsx` — a workbench whose 甲 cites 乙 and whose
  deliverable cites both draws `output->note:甲`, `output->note:乙` and `note:甲->note:乙`.
* Measured on the running application (`docs/guides/ui-probes.md`, the `demo` dataset): the
  workbench of 周回顾 draws two edges — `output->note:间隔重复` solid and
  `note:间隔重复->output` dashed — because the two notes cite each other; dragging a card still
  writes its position.
* `pnpm verify` — the whole gate.
