# Architecture Decision Records

This is the active register. Each record below is a decision the current
architecture still rests on; the file beside it is the authority for its
reasoning, consequences and supersessions.

## Data, local-first and boundaries

| Record | Decision | Status |
| :--- | :--- | :--- |
| [0002](0002-data-source-of-truth-and-storage-layering.md) | Data source of truth and storage layering | Accepted |
| [0004](0004-the-folder-is-the-unit-of-sync.md) | The folder is the unit of sync | Accepted, amended by `ADR-0294` |
| [0005](0005-the-machines-boundary-is-the-boundary.md) | The machine's boundary is the boundary | Accepted |
| [0007](0007-journal-file-layout.md) | Journal file layout for the inbox | Accepted |
| [0020](0020-modification-time-comes-from-the-carrier.md) | A file's time comes from the carrier, and may be missing | Accepted |
| [0023](0023-the-bridge-answers-only-this-machine.md) | The local bridge answers only this machine's own windows | Accepted |
| [0039](0039-the-shell-owns-the-folder.md) | The shell owns the folder, and both halves read it | Accepted |
| [0149](0149-a-folder-opened-with-the-application.md) | A folder opened with the application is the workspace | Accepted |
| [0236](0236-nothing-leaves-unless-it-was-asked.md) | Nothing leaves the machine unless somebody asked | Accepted |
| [0320](0320-a-note-has-a-stable-bundle-identity.md) | A note has a stable bundle identity and a display title | Accepted, revised by `ADR-0322` |
| [0328](0328-notes-and-adopted-org-files-share-one-catalog.md) | Notes and adopted Org files share one catalog | Accepted |

## Org, parser and editor

| Record | Decision | Status |
| :--- | :--- | :--- |
| [0006](0006-editor-parsing-stack.md) | Editor parsing stack: Lezer first, tree-sitter deferred | Accepted |
| [0013](0013-structural-editing-reads-our-own-parser.md) | Structural editing reads our own parser | Accepted |
| [0044](0044-live-preview-is-how-editing-looks.md) | Live preview is how editing looks | Accepted, revised by `ADR-0331` |
| [0055](0055-the-writing-is-the-same-text-as-the-reading.md) | The writing is the same text as the reading | Accepted |
| [0082](0082-the-vocabulary-is-a-tree.md) | The vocabulary is a tree | Accepted |
| [0331](0331-the-editor-has-one-projection-over-an-incremental-structure.md) | The editor has one projection over an incremental structure | Accepted, revised by `ADR-0334` and `ADR-0337` |
| [0349](0349-the-free-editor-reads-and-writes-org-only.md) | The free editor reads and writes Org only | Accepted |

## AI

| Record | Decision | Status |
| :--- | :--- | :--- |
| [0008](0008-local-agents-for-intelligence.md) | Silent intelligence drives the user's local agents | Accepted |
| [0009](0009-ai-conversation-storage.md) | AI conversation history lives beside the workspace, not in it | Accepted |
| [0036](0036-an-agent-proposes-the-program-writes.md) | An agent proposes, the program writes | Accepted |

## Capture, plugins and desktop

| Record | Decision | Status |
| :--- | :--- | :--- |
| [0003](0003-a-plugin-is-the-users-own-program.md) | A plugin is the user's own program | Accepted |
| [0011](0011-electron-shell.md) | An Electron shell, not a second application | Accepted |
| [0012](0012-global-capture-pipeline.md) | The global capture pipeline | Accepted |
| [0125](0125-the-plugin-boundary-is-drawn-by-ownership.md) | The plugin boundary is drawn by ownership | Accepted |

## Design and journal

| Record | Decision | Status |
| :--- | :--- | :--- |
| [0260](0260-interface-themes-are-orthogonal-to-appearance.md) | Interface themes are orthogonal to appearance | Accepted |
| [0341](0341-interaction-states-are-shared-recipes-not-local-choices.md) | Interaction states are shared recipes, not local choices | Accepted |
| [0342](0342-system-destinations-and-page-archetypes-own-navigation-and-layout.md) | System destinations and page archetypes own navigation and layout | Accepted |
| [0343](0343-the-journal-is-one-continuous-writing-surface.md) | The journal is one continuous writing surface | Accepted, revised by `ADR-0345` |
| [0345](0345-the-journal-stream-is-one-codemirror-document.md) | The journal stream is one CodeMirror document over many files | Accepted, revised by `ADR-0346` and `ADR-0347` |

## Consolidation

This register keeps **30 core records**. The **318 historical and incremental
records numbered `0002`–`0349`** were consolidated and pruned from the working
tree on 2026-12-07; they remain in git history. Their numbers are not reused.

The pruning is deliberate: the pre-consolidation register grew by appending one
record per small change, and a reader looking for the decision that still governs
the code could no longer find it among the history. What remains is the set of
decisions the current architecture rests on.

Two rules follow from that:

* **Citations to pruned numbers are historical.** A code comment or document may
  still say `ADR-0218`; the number is preserved so `git log` can find the record,
  but there is no file to open in the working tree. The range `0002`–`0349`
  (except the never-written `0001`) is therefore allowed as a citation without
  an active file. A number outside that range must resolve to a file here.
* **New records continue sequentially from `0350`.** They are numbered in order,
  listed in this table, and checked for contiguity from `0350` onward; the pruned
  range does not create a gap in that sequence.

`pnpm run check:adrs` enforces the register: every active file is listed here
with a link that names it, every record numbered `0350` or later is contiguous,
and a citation to anything else must be a real active record.
