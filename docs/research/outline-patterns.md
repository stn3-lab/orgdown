# How Other Editors Present an Outline

> Research date: 2026-11-01.
>
> Purpose: decide how a document outline should coexist with OrgDown's title,
> body and material margin. This note separates source facts from project
> inference and does not treat the existence of one community request as proof
> of prevalence.

## 1. Question and method

The question is not "which outline UI is prettiest". It is:

> When a writer needs navigation, how can the product expose it without making
> the document look as if it has a second beginning?

The review uses official product documentation first and community reports
second. A community plugin establishes that a need or failure mode exists; it
does not establish how many people experience it. The source IDs refer to
`docs/research/references.md`.

## 2. Typora

**Source fact.** Typora documents an outline panel that can be opened and closed
from the menu. It lists document headers, marks the current active section while
the reader scrolls or edits, supports filtering, and offers flat or collapsed
tree display options (R144).

**Inference.** The outline is a tool opened beside the writing, not part of the
document's prose geometry. Its useful state is the current section; its useful
actions are find, collapse and jump.

## 3. Obsidian

**Source fact.** Obsidian's core Outline plugin "lists the headings in the
active note"; selecting a heading navigates to it, and dragging a heading can
rearrange sections in the note (R145).

**Source fact.** The author of Dynamic Outline describes a floating table of
contents as "a more dynamic and less intrusive approach" and calls the fixed
right sidebar limiting in space and convenience, especially for long notes
(R147).

**Source fact.** SlickOutline is described as a compact floating panel for long
notes "without keeping the Outline sidebar open", with quick expand/collapse
(R148).

**Inference.** The core product supports a persistent side panel, while
third-party demand exists for a lighter, on-demand form. This is evidence that
persistent sidebars have a real cost; it is not evidence that most users prefer
a floating panel.

## 4. Visual Studio Code

**Source fact.** VS Code exposes the outline as its own tree view and documents
that the view can be filtered. Its minimap is a separate high-level overview
placed at the side of the editor, useful for quick navigation and understanding
(R146).

**Inference.** Structure navigation and spatial overview are different jobs.
A tree speaks section names and hierarchy; a narrow map speaks position and
shape. Combining both into one permanent document column asks one object to do
two jobs at once.

## 5. Adjacent evidence: floating catalogs

**Source fact.** An Anytype community project describes repeated requests since
2022 for a floating table of contents and implements one with custom CSS. It
explicitly presents the project as a community workaround, not an official
feature (R149).

**Inference.** A floating directory is an established pattern, but this source
is an existence proof, not a frequency claim. It supports testing a temporary
layer; it does not prove that every document should have one.

## 6. What the patterns have in common

Across the reviewed products, four jobs recur:

1. **Find a section.** The directory is searchable or at least scannable.
2. **Know where you are.** The current section is marked.
3. **Jump without changing the document.** Selection moves the reader, not the
   file or the surrounding prose.
4. **Put the directory away.** It is a panel, rail, popover or temporary layer,
   not a permanent third column between the title and body.

The reviewed products choose different surfaces:

| Product | Resting form | Open form | Main trade-off |
| :--- | :--- | :--- | :--- |
| Typora | hidden or panel | side panel | can feel detached unless toggled deliberately |
| Obsidian core | side pane | side pane | consumes workspace width while open |
| Dynamic Outline / SlickOutline | compact mark or hidden | floating panel | temporary occlusion, less persistent clutter |
| VS Code | tree view + minimap | side view | two coordinated navigation objects |

## 7. Decision for OrgDown

OrgDown keeps the useful parts of these patterns but does not copy a permanent
sidebar:

* title and first writing line share one x-axis;
* a transparent rail in the page gutter is the resting state;
* the rail carries a map and current-section mark, not a card or label;
* opening draws a temporary 288px directory layer from the page's left edge;
* the layer does not reflow the document and closes after selection, Escape or
  an outside pointer;
* the phone uses the same tree in a sheet;
* material remains the only right-hand column;
* the outline entrance appears only for a long note or a note with enough
  headings.

This is recorded in `ADR-0306`, which revises the layout portion of
`ADR-0304`.

## 8. Rendering acceptance

The design is accepted from pixels, not from source intent:

* at 1440px, the title and first editor line both begin at **235px**;
* the resting rail is **28px** wide and ends before the reading axis;
* opening the directory does not move the title, first editor line or reading
  width by more than **2px**;
* the open layer is opaque, unrounded, has only one edge rule, and is visually
  separated from the paper;
* at 1180px and below, material is available as a sheet and does not squeeze the
  text;
* at 390px, the directory and material sheets retain their titles, close
  controls and content.

The executable checks live in `scripts/document-margins-probe.mjs` and
`scripts/page-alignment-probe.mjs`.

## 9. Limits

* The sources establish documented product behavior, not comparative usage.
* Community plugin posts are treated as existence proofs and design signals.
* The review does not claim that one outline interaction is universally best.
* A passing probe proves geometry and state behavior; it does not prove that the
  product has a distinctive visual idea.
