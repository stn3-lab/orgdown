# ADR-0251: A Picture Can Sit on a Workbench

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (`F-OE-008` US-OE-008.5 — a mood board is
  mostly pictures — and one of the four things the canvas row still named as
  not done: 「画布上的绘图与图片」)
* **Scope**: `packages/orgdown-core/src/org/pictures.ts` (new),
  `apps/web/src/pages/ClusterBoardPage.tsx`,
  `apps/web/src/features/clusters/components/ClusterCanvas.tsx`,
  `scripts/board-picture-probe.mjs` (new); follows `ADR-0127`/`ADR-0132`
  (a workbench holds references, not copies) and `ADR-0080` (pasting a file)

## Context

The canvas has held two kinds of material since `ADR-0127`: notes and journal
entries — the documents the board's **text** points at (`ADR-0132`: the canvas
cannot show something the document does not say). A `[[file:…]]` link is not a
document reference, so a picture written into a board was, to the canvas, not
material at all.

That is the shape `F-OE-008` US-OE-008.5 asks for — *「在白板上自由粘贴图片、
色彩样本、文本片段和网页截图，形成一个视觉情绪板」* — and it was listed among
what the canvas still lacked. What made the work small is that everything else
was already in place:

* pasting a file into any note already writes the link and stores the bytes
  (`ADR-0080`), so a picture on a board needs no new way to *put* it there;
* the timeline's own renderer (`AttachmentMedia`) already draws an attachment,
  with a caption track, a PDF viewer and a "not here" state.

## Decision

### 1. A picture is material, and the board's text is where it is written

`picturesInText(text)` (core) reads the `[[file:…]]` links whose target is an
**image** (`mediaKindOf`), with the link's own label — the user's word for the
picture, where the stored name is a UUID (`ADR-0012` §6) — or the file's name
when the link wrote none. A link written twice is one picture, at its first line.

The board page turns each into a material whose key is `file:<path>`, whose body
is the link itself (so a composition pass can cite it and the bytes never travel,
`ADR-0002`), and whose line is the board's own line (so filing it into a section
works exactly like filing a note, `ADR-0139`).

### 2. The card draws it with the renderer the timeline uses

The card says 「图片」, carries the link's name as its title (not a link: a file
has no page to open) and draws `<AttachmentMedia variant="cover">` — the same
component, so a missing file looks the same on a board as it does in an entry.

### 3. Only images

A recording or a PDF written the same way is material too, but a card that draws
one is a different card: a whiteboard whose cards mix pictures, players and
documents is one nobody reads at a glance, and each of those wants its own
decision about what it shows. This record makes none of those.

## Consequences

* **Measured end to end** (`scripts/board-picture-probe.mjs`, real browser,
  `demo` workspace): inserting a 1×1 PNG into the demo board's own note through
  the editor's file picker and then opening `/clusters/技术调研` gives

  ```
  把「白板截图.png」插进工作台的笔记之后，画布上多了一张卡：
    图片 · 白板截图.png · <img src="blob:http://127.0.0.1:4399/…">
  同一张画布上，笔记卡「间隔重复」还在（它仍然是文档卡）。
  ```

  The `blob:` source is the point: the picture is drawn **from the workspace**,
  not from a path the browser fetched.
* **Falsifiable, measured and reverted**: leaving pictures out of the material
  list (one line) makes the probe time out waiting for the card. Restored, it
  passed again.
* Core tests cover the reading (label or file name, one card for two links,
  other media and other links ignored, extension case); the board's own test
  covers the card (`图片`, the label, an `<img>` with that alt). Core is at
  **743 tests**, web at **2321**, probes at **55**.

## Named, not hidden

* **No drawing.** `F-OE-008` US-OE-008.1 also asks for freehand lines; a pen
  tool is a different feature with its own storage question (a canvas of strokes
  is not a text file), and this record deliberately does not answer it.
* **No resizing, no cropping, no colour samples.** A card is the size every card
  is (`ADR-0137`); the picture fills it with `object-cover`. Losing the edges of
  a wide screenshot is the honest cost of "cards are cards", and a board that
  needs the whole picture wants [the file itself].
* **A picture has no `用在「…」` line.** That line is read from an output
  document citing the material, and the reference model that answers it speaks
  about documents (`ADR-0152`-era `:PROPOSED_BY:`-style metadata aside): a
  picture's link is not a document reference, so a citation of one is invisible
  to it — and saying nothing is better than saying something wrong.
* **A `[[file:…]]` inside a code block still counts**, because links are links
  wherever they are in this repository (`referencesInText` has the same rule for
  a note reference). Stated here rather than discovered later.
* **The link is not the workspace's own copy check.** A picture whose file was
  deleted draws the renderer's "not here" (`F-CI-002`), which is what the entry
  card does in the same situation.

## Alternatives considered

* **A third reference kind** (`file:`) in the document graph, so that
  `documentId`/`referencesFrom` knew about pictures. Rejected: the graph is about
  **documents** — notes and entries, the things with text an agent can read and
  an index can hold (`ADR-0002`) — and an image is neither. Teaching it about
  files would put every attachment in every backlink list.
* **Store the picture in the board's view state** (a card that exists because the
  layout says so). Rejected: `ADR-0132` is the whole shape of this feature — the
  document says what is on the board, and the layout only says where.
* **Draw a thumbnail from the file system path** rather than the workspace
  carrier. Rejected: the browser cannot read a path, and the carrier is what the
  rest of the application reads pictures through, including the timeline.
* **Let any attachment be a card** (recordings, PDFs). Rejected above: each
  wants its own decision about what it shows.

## Compliance

* `packages/orgdown-core/src/org/pictures.ts` (+ tests),
  `packages/orgdown-core/src/index.ts` (the export).
* `apps/web/src/pages/ClusterBoardPage.tsx` (the material list, and the two
  places a material is asked whether it is a document),
  `features/clusters/components/ClusterCanvas.tsx` (the card),
  `ClusterBoardPage.test.tsx` (one test).
* `scripts/board-picture-probe.mjs`, `docs/guides/ui-probes.md` (its row),
  `docs/product/zh-cn/features/F-OE-008.md`,
  `docs/architecture/module-map.md`, `docs/product/zh-cn/backlog.md` (`C4`).
* `pnpm verify` stays the gate.
