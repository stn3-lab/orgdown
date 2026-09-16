# ADR-0132: The Workbench Holds the References

* **Status**: Accepted — its §6 (one card line that says either 用在 or 归在) is amended by
  [ADR-0139](0139-filing-is-where-the-line-is.md): the two facts get one line each, because a
  material can be both used and filed
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (product call: **由工作台来引用 note 和 entry，而不是反过来** —
  the workbench references the notes and entries, the way a canvas does)
* **Scope**: `apps/web` (`features/clusters/model/cluster.ts`, `model/cluster-output.ts` (new),
  `model/cluster-edges.ts`, `components/ClusterCanvas.tsx`, `pages/ClusterBoardPage.tsx`,
  `entities/note`); `packages/orgdown-core/src/notes/file.ts` (`#+OUTPUT:`);
  `packages/orgdown-fixtures/workspaces/demo/`;
  `F-OE-013` (the workbench), `F-OE-005` (a note's preamble facts), `F-OE-009` (references);
  **supersedes `ADR-0127` §1–§2** (the material list was the deliverable's own citations),
  **re-aims `ADR-0129`** (gathering writes the reference — now into the board),
  **re-aims `ADR-0130`** (composition writes the output, not the board),
  **keeps `ADR-0131`** (a material is used where the sentence is — read from the document that
  says so), `ADR-0027` (facts about a document live in its preamble), `ADR-0002`

## Context

`ADR-0127` made a cluster a workbench for one output, and made the **material list a reading of
the deliverable's own text**: the article cites a source, so the source is a card on the canvas.
There is no "add to cluster" button, because being on the canvas *means* being cited — gathering
wrote that citation into the article (`ADR-0129`), and later into a section of it (`ADR-0131`).
The rule was chosen for one good reason: a canvas that cannot disagree with the document cannot
lie about what the work uses.

But the product's own description of the workbench is the other direction, and the user said so in
as many words: **the workbench references the notes and entries — the way Obsidian's canvas does —
rather than the other way round.** Three consequences of the old direction are what make it
wrong:

1. **Gathering edits the deliverable.** Putting a source on the canvas writes a citation into the
   article — a line the article's *reader* never asked for, in a section the *gatherer* was
   choosing at the time. The article is the thing that leaves the application; a gesture on a
   workbench has no business rewriting it.
2. **The canvas cannot hold anything the deliverable does not say.** The source you are still
   deciding about, the chapter you might use, the half-formed idea — none of them has a place,
   because being on the canvas means being cited *by the output*. A workbench is for thinking
   before writing, and the old rule only let it hold conclusions.
3. **A workbench of thirty sources writes thirty citation lines into a draft that has not been
   written yet** — the pile the workbench existed to make unnecessary, moved into the article.

## Decision

### 1. A workbench is a **board**, and a board is a note

A board is an ordinary note (`notes/<slug>.org`): a title and a body. Opening it as a workbench
(`/clusters/<slug>`) draws its **own references** as cards. Nothing is converted and nothing is
registered — a note becomes a board by being read as one, which is the "imperceptible upgrade" of
`F-OE-013` US3 with no conversion step at all.

Being a note is not a compromise, it is the point: the board's text is a curated list of
references, and its prose — `* 参考资料`, `* 别人的做法`, `一句说明为什么这条留着` — is what a
board *is* for. It stays readable in Emacs, searchable, and part of the link graph, so the note it
points at lists the board among its backlinks (`ADR-0061`).

### 2. Materials are the board's references, and positions stay view state

The cards are the references **the board writes** (`referencesFrom`), one card per document, in
mention order. The mechanism is `ADR-0127`'s unchanged; only the direction is turned around, and
turning it around is what makes the canvas honest in both directions at once: the canvas shows
what the board says is on it, and nothing that the board does not say.

Where each card sits stays in `.orgdown/clusters/<slug>.json`. `ADR-0002`'s test still answers
correctly: deleting that file loses no fact the text states, and the automatic layout puts every
card back.

### 3. The board names its output with `#+OUTPUT:`

```
#+TITLE: 第三章 · 工作台
#+OUTPUT: 第三章

* 人物
  - [[orgdown://note/林岚][林岚]]
* 背景
  - [[orgdown://note/港口设定][港口设定]]
* 上一章
  - [[orgdown://note/第二章][第二章]]
```

The output is a **note** — the first output type, and the one every later type would be produced
*from* (a deck, a script, a video is a plugin-tier reader of the same board, `ADR-0125`). It is
named in the board's preamble, exactly where `ADR-0027` put a document's status and audience, so
it is one more line a person can read and write in Emacs and query with `prop:OUTPUT=…`. The name
is the output's *title*: the workspace already turns a title into a file (`noteSlug`), so the
output resolves without a second registry.

An output that does not exist yet is a normal state, not an error: the board says what it is for,
and the file appears when there is something to put in it.

### 4. Gathering writes into the board

Unchanged in mechanism (`ADR-0129`), changed in target: taking a candidate writes its reference
line into **the board's** body, and the card appears because the board's text says so. The board's
own outline files it — the section picker of `ADR-0131` picks a section of the *board* (参考资料,
人物, …), and "into that section" still means the end of its subtree.

The deliverable is never touched by a gather. That is the whole of what this record changes.

### 5. Composition writes the **output**

`ADR-0130`'s pass stays exactly as it is — one instruction, a line-by-line review, the parts the
user takes, a write through the ordinary save, one `Cmd+Z` — and it is aimed at the output note
instead of the board. Applying it **creates the output note when it is not there yet**
(`status: draft`, `ADR-0027`) and writes into it afterwards, so a board with no article produces
one and a board with an article revises it.

The prompt still requires the output to cite the materials it used, by their exact references.
That is not membership — it is the deliverable's own traceability (`ADR-0027`'s 来源 panel, the
link graph, and the next board's materials, since **a chapter is the next chapter's material**
because a note can be cited by another).

### 6. A card says where it is used, and where it is filed

`ADR-0131`'s derived section is kept, and read from whichever document says it:

* the output cites the material → `用在「结论」`, linking to the output's section — *this material
  made it into the writing, here*;
* the output does not (or does not exist) → `归在「参考资料」`, linking to the board's section —
  *this is where the board keeps it*.

Exactly one line, and always a true one, which is what makes the board able to show the gap
between what it holds and what the writing has used.

### 7. Two nodes carry the work, and the lines are still links

The canvas draws the **board** (the thing you curate) and its **output** (the thing the work is
for, the tinted card) as nodes, and every material around them. Edges are the links in the texts
(`ADR-0128`, unchanged): a line written by the board **or by the output** is solid — they are this
workbench's own documents — and a line written by a material is dashed. Only links with both ends
on the canvas are drawn.

## Consequences

* **The article stops being a side effect of gathering.** A workbench of ten sources leaves the
  ten documents it was built from byte for byte as they were, and the draft is written once, by
  the composition pass, from what the board holds.
* **A board can hold what it is still thinking about.** An un-cited source, an idea with no home
  yet, a chapter you might use — they are references in the board's text whether or not the
  output ever cites them; what the output used is visible per card instead.
* **The novel's shape works without new machinery**: 第三章 is the output of one board and a
  reference on the next one, because being a material is being cited by a board.
* Measured on the running application (`docs/guides/ui-probes.md`, the `demo` dataset — which now
  ships a board, 技术调研, and its output, 技术调研报告):
  * the header reads `3 件物料 · 1 件已经写进产出物 · 物料是这张工作台自己引用到的，别的笔记不用改一个字`;
  * the canvas draws 工作台 (技术调研) and 产出物 (技术调研报告) as the workbench's own two
    cards, and 间隔重复 / 周回顾 / 顺手记一句 around them;
  * the footers say both sentences: 间隔重复 reads `用在「结论」` and opens
    `/notes/技术调研报告?section=结论` — the paragraph of the **output** that used it — while
    周回顾 and 顺手记一句 read `归在「手上的材料」` and open the **board's** own section;
  * the edges are `board→间隔重复`, `board→周回顾`, `board→journal:demo-2026-09-14-b` and
    `output→间隔重复` solid (written by the workbench's own documents) and
    `间隔重复→周回顾`, `周回顾→间隔重复` dashed (written by a material);
  * taking 复盘（第二周） through a card's expanded references writes the line into the board's
    file, and 技术调研报告 is byte for byte what it was — the assertion is also a unit test.

## Alternatives considered

* **Obsidian's own carrier: a `<name>.canvas` JSON file** with nodes, edges and text cards.
  Rejected for this slice on `ADR-0002`: the app's truth is Org text, and a second, parallel
  document format would be a second truth — not rebuildable, not in the link graph, not searchable
  by the query language, and invisible to Emacs and the VS Code extension. Positions *are* JSON
  and stay JSON, because `ADR-0002`'s test says a position is not knowledge.
* **A new document kind (`boards/<slug>.org`)** so a board is visibly not a note. Rejected for now:
  storage, the index, the notes list, search, the CLI and the extension all read `notes/` and
  `journal/`, and a board is structurally a note — a title and a body of references. What the
  proposal buys is naming, and the cost is a second life for every one of those readers.
* **Keeping the old direction and hiding the gathered citations** (write them into a section the
  reader of the article never sees). Rejected: it is still editing the deliverable, and Org has no
  "hidden line".
* **Membership in the layout file** (the canvas lists its own members beside the workspace).
  Rejected on `ADR-0002`'s test — deleting that file would lose which documents the work is
  holding — which is why the membership is text and only the positions are JSON.
* **A `#+OUTPUT:` that points at a document id** (`orgdown://note/<slug>`) rather than a title.
  Rejected: a person writing the line in Emacs writes a name, and the workspace already resolves a
  name to a file. The id form stays available in the body, where references live.

## Named, not hidden

* A **text card** (a thought that lives inside the canvas, as Obsidian allows) is not in this
  slice: everything on the board is a reference to a document, and a note the board owns is
  written as a material like any other.
* The board's **own prose** is not drawn on the canvas yet (the headings are used for filing, not
  rendered as cards).
* A `.orgdown/clusters/<slug>.json` written under `ADR-0127`'s meaning keeps its material
  positions, and its `output` key now means the output node rather than the board. Positions are
  view state, so the worst case is a card where another card used to be.
* The output is still a note. Another type (deck, script, video) is a plugin-tier reader of the
  same board (`ADR-0125`), and nothing in this record decides its shape.

## Compliance

* `packages/orgdown-core/src/notes/file.test.ts` — `#+OUTPUT:` is read from a file written by hand,
  written after the title and after `#+STATUS:`/`#+AUDIENCE:`, replaced, removed, and refused when
  the path is not a note.
* `apps/web/src/features/clusters/model/cluster-output.test.ts` — a title resolves to the output's
  slug; a board that names nothing has no output; an output that does not exist is a state rather
  than an error.
* `apps/web/src/pages/ClusterBoardPage.test.tsx` — cards come from the **board's** references; the
  output note's own text is not what puts a card on the canvas; gathering writes into the board and
  leaves the output byte for byte; composition creates the output when it is missing and saves into
  it when it is there; the footer says 用在 when the output cites the material and 归在 when only
  the board does.
* Measured on the running application: the numbers in Consequences, with the board screenshotted.
* `pnpm verify` — the whole gate.
