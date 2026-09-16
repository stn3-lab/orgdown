# ADR-0130: A Workbench Composes Through the Same Review

* **Status**: Accepted — the gap this record named under "Named, not hidden" (**nothing attaches a
  material to a specific section**) is closed by
  [ADR-0131](0131-a-material-is-used-where-the-sentence-is.md), and what the pass writes is
  re-aimed by [ADR-0132](0132-the-workbench-holds-the-references.md): the **output**, not the
  board
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`ai/prompts/compose-from-materials-prompt.ts`,
  `features/ai-assist/use-document-edit.ts`, `features/ai-assist/components/DocumentEditPanel.tsx`,
  `pages/ClusterBoardPage.tsx`, `features/clusters/components/ClusterCanvas.tsx`);
  `F-OE-013` (the output half), `F-IA-007` (the pass this reuses), `F-IA-006`;
  `ADR-0036` (an agent proposes, the program writes), `ADR-0008` (the user's own agent),
  `ADR-0127` (materials are citations), `ADR-0129` (gathering writes the reference)

## Context

The workbench had a deliverable, its materials, and the links between them; what it could not do
is the thing the product describes as the point of the whole surface: *"很多资料被我们吸收的观点的
集合被合理地编排起来形成文章"*. The material is on the canvas and the article has to be written.

The application already owns the interaction that suits this. The note page's Agent mode
(`F-IA-007`) is a **pass**: one instruction, a comparison of what would change, the changes the
user takes, and a write through the ordinary save — nothing written until the user says so, and
one `Cmd+Z` back (`ADR-0036`, `F-OE-016`). What it lacked was a way for a caller other than the
note page to say *what to ask*.

Two facts from a real run shaped the details, and both are in the consequences below: the first
version handed the agent only each card's one-line excerpt, and the agent answered that it had
"只给了标题和开头的小标题，正文内容没有出现" and could write nothing but a `TODO`; and the first
composition that cited its one material three times turned one material into four cards.

## Decision

### 1. Composition is the document-edit pass, with the caller's question

`useDocumentEdit` gains two options and no new behaviour: `prompt`, which builds the text sent to
the agent (defaulting to `editDocumentPrompt`, so every existing caller is unchanged), and
`allowEmptyDocument`, because a workbench may start from a brand-new note — the case its
materials are for — while the note page edits what is there.

`DocumentEditPanel` gains `title` and `hint` for the same reason: the interaction is one
implementation, the words are the caller's ("让 agent 编排一遍" with its own sentence about what
to ask for).

### 2. The prompt hands over the deliverable, the materials, and nothing else

`composeFromMaterialsPrompt` carries: the deliverable's title and current body, the user's
instruction, and **each material's reference, label and text**. Its rules, in the order they
matter:

1. output the **whole body** in a fenced block, prose outside it (the existing extraction reads
   it);
2. **cite a material by its exact reference** when it is used — `[[orgdown://note/…][标签]]`;
3. **do not cite a material that was not used**: the citation is the only connection between the
   deliverable and its canvas, so an invented one would put a card on a canvas with nothing
   behind it;
4. do not assert what the materials do not say; write `TODO 核实：…` instead;
5. keep Org structure, keep the parts of the document the user did not ask to change verbatim,
   keep the user's language.

### 3. The materials' text travels, bounded

The card on the canvas shows one line, and that is right for a card. A composition is written
*from* the material, so the prompt gets the **body**, bounded at 1,200 characters per material
with a marker saying how much was left out (a workbench of thirty materials must not send
megabytes to the agent). The prompt tells the agent that a cut body means exactly that.

### 4. Applying is the ordinary note save

Nothing is written while the agent is asked, and the accepted result is saved through the note
repository — the same path a typed edit takes, so it is one `Cmd+Z`, and the document that leaves
the application is the one the canvas is drawn from.

### 5. One material is one card, however often it is cited

The canvas is a set of materials, not a list of mentions. References are deduped by document
before cards are made (the edges were already deduped, `ADR-0128`), so a composition that cites
its one source in three sentences still shows one card and reads `1 件物料`.

## Consequences

* Measured with a **real agent** (`codex`, through the local bridge, on the `demo` dataset): the
  workbench of 周回顾 asked for "写成一段 150 字左右的小结，用上画布上的物料"; the review came back
  with the deliverable's new section and the citation `[[orgdown://note/间隔重复][间隔重复]]`, and the
  agent's own note read *"四个句子全部只用了台上那条「间隔重复」物料，其余部分逐字保留"*. After
  applying, the header reads `1 件物料` and the canvas shows the material once.
* The rules above are load-bearing rather than decorative: the first run, given only card
  excerpts, refused to invent and wrote a `TODO` — which is requirement 4 working, and also the
  evidence that this record's requirement 3 (bodies travel) was needed.
* The conversation about a deliverable is not stored (`ADR-0009` keeps AI conversations beside
  the workspace); what the user accepts is text, and text is what is kept.
* **Named, not hidden**: composition writes prose with citations and does not rearrange the
  canvas, does not attach a material to a *specific* section (gathering still appends to the end,
  `ADR-0129`), and does not know about output types other than a note — a deck, a script or a
  video is a plugin-tier reader of the same deliverable (`ADR-0125`).

## Alternatives considered

* **A separate "generate a draft" flow** (a dialog, a preview, its own apply button). Rejected:
  it is the same pass with a second implementation of the review, and the review is the part
  that must not drift (`F-IA-007`).
* **Sending each material's card excerpt.** Rejected by the real run: the excerpt is what a card
  needs, and a composition needs the material.
* **Sending every material in full, uncapped.** Rejected: the prompt would grow with the
  workspace, and a workbench is exactly the surface where a user may put thirty sources.
* **Letting the agent write the note directly**, or streaming its text into the editor.
  Rejected: it is the rule this application does not break (`ADR-0036`), and the review is what
  makes the agent's extra work visible.
* **A per-output-type prompt now** (a "compose a deck" prompt). Rejected for this slice: the
  first output type is the note, and the others are plugin-tier readers of it (`ADR-0125`).

## Compliance

* `apps/web/src/ai/prompts/compose-from-materials-prompt.test.ts` — the reference the deliverable
  must cite is in the prompt, the "do not cite what you did not use" rule is present, the user's
  instruction and the title survive, and an empty deliverable, empty workbench and missing
  instruction each say what they are.
* `apps/web/src/pages/ClusterBoardPage.test.tsx` — asking writes nothing, the review shows the
  proposal, applying writes the composed body through the ordinary save, and a material cited
  twice is one card.
* Measured on the running application with a real agent (above), with the review and the applied
  workbench screenshotted.
* `pnpm verify` — the whole gate.
