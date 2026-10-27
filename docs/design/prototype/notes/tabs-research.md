# Document Tabs: Research and Decision

## The problem

The interface deliberately has no file tree. A workspace is treated as a flat
collection of documents, and folders remain a file-system fact. That removes a
folder-shaped navigation burden, but it creates a practical question:

> When a reference, a backlink or a remembered title points to a second note, how
> does the person open it without losing the one they are reading?

Three routes exist: `⌘P` quick switcher, the 文稿 library, and any reference or
backlink. The remaining question is what happens after the second document
opens. A full page replacement loses the first document's place. A permanent
split view is too heavy for reading. Browser-style tabs are the familiar middle.

This note records the research snapshot (October 2026) and the decision used by
the prototype.

## What comparable tools do

### Obsidian

Obsidian uses browser-like tabs rather than a single active note. Its
documentation describes unlimited tabs, tab groups, stacked tabs, pinned tabs
and layout restoration across sessions. Closing a tab is reversible, and a
keyboard shortcut reopens the most recently closed tab. On mobile, tabs are
represented with a count. A tab is a note, not an application page.

The useful lesson is the unit: tabs belong to notes. The caution is scale. Once
tabs are unlimited and groupable, the tab strip becomes a second workspace that
has to be curated.

Source: <https://obsidian.md/help/tabs>

### Notion

The Notion desktop application added tabs for pages. A page can open in a new
tab or a new window; tabs can be grouped, and a group can become a window. A
window is tied to one workspace. Notion's 2026 virtual-tab work lets tabs in one
window share a process, which keeps switching fast, preserves scroll and
selection, and keeps memory roughly flat.

The useful lesson is that retained state is what makes tabs worth having.
Without scroll and selection, a tab is only a history entry. The caution is
feature accumulation: groups, windows and workspace boundaries turn a reading
aid into window management.

Sources:

- <https://www.notion.com/th/help/notion-desktop-beta-new-tabs>
- <https://www.notion.so/fr/help/notion-for-desktop>

### Logseq

Logseq does not use browser-style document tabs. It has a main page and a
right-hand sidebar where pages and blocks stack. `Shift+Click` opens something in
the sidebar, and a default home can be configured. True tabs arrive through
community plugins or additional windows.

The useful lesson is that a right rail can hold context without becoming a tab
strip. The limitation is depth: a stack of pages competes for the same right-hand
space that OrgDown already uses for margin comments and the conversation dock.

Sources:

- <https://github.com/logseq/docs/blob/master/pages/How%20to%20work%20with%20the%20right-hand%20sidebar.md>
- <https://discuss.logseq.com/t/how-to-keep-current-page-open-while-opening-a-new-page-in-logseq/28331/1>

## Decision

**On-demand document tabs, with no tabs for destinations.**

- One open document: no tab strip. The reading surface keeps its full height.
- Two or more open documents: a 32px tab strip appears below the top bar.
- Tabs represent documents only. 随记, 文稿, 待办, 回看 and 设置 never become tabs.
- Opening a document adds it to the open set. Opening an already open document
  activates it rather than duplicating it.
- Closing the active tab activates its left neighbour, or the first remaining
  tab; closing the last tab returns to the library.
- A session keeps the open set, the active document, the last document and a
  bounded stack of recently closed documents.
- `⌘⌥1…9` activates an open document by position. `⌘⇧T` reopens the most
  recently closed one.
- The strip scrolls horizontally rather than wrapping. Tab titles truncate; the
  full title remains available to assistive technology and in the library.
- On narrow screens the strip stays a single scrolling row with shorter titles.

The prototype persists the open set, active document and closed stack in
`localStorage`. It keeps each document's scroll offset and last reading mode for
the session, so returning to a tab restores `正文` or `画布` rather than
resetting to the body. A source opened from a record still opens the body,
because that is the context the person asked for. Per-tab offsets and modes are
in memory and reset on reload; the open set survives.

## Alternatives considered

| Alternative | Why not |
| :--- | :--- |
| Replace the page every time | Cheap, but loses the first document's place during comparison and citation work |
| Logseq-style right sidebar stack | The right rail is already the comment column and the chat dock; a third stacking model would collide |
| Permanent split view | Reading two documents side by side is occasionally useful, but a permanent split shrinks the 42rem measure and adds a pane manager |
| Infinite browser tabs with groups | The tool becomes a workspace to curate; the product is trying to reduce surfaces, not add one |
| A file tree | Contradicts the flat, plain-text collection model and reintroduces folder administration |
| A separate “recent documents” page | Duplicates the library and the quick switcher |

## Interaction details

- The strip is 32px high, uses 12px labels and a 2px indigo underline for the
  active tab. It is a ledger, not a set of pills.
- A close control appears on hover and focus; it is always reachable by keyboard.
- A pinned document shows a pin glyph. Pinning is represented in the data model
  and the strip; the prototype does not yet expose a pin action.
- The `重开` control appears only when the closed stack is non-empty.
- Opening from `⌘P`, the library, a reference, a backlink or a task source uses
  the same path, so the open set stays coherent.
- The prototype restores a document's reading mode and scroll offset within the
  session. It resets those offsets on reload, while preserving the open set.
- Pinning is visible in the tab strip but has no action in this prototype; a
  product version needs an explicit pin/unpin control or the glyph should be
  removed.

## Risks

- **Tab creep.** If every reference opens a tab, the strip becomes noise. The
  intended behaviour is that a reference opens the target in the current context
  when it is a quick check, and adds a tab only when the person chooses to keep
  it. The current prototype always adds; this needs a deliberate rule before
  product work.
- **Lost state.** Tabs without scroll restoration are weaker than the research
  suggests. Treat restoration as part of the feature, not a polish item.
- **Narrow screens.** A tab strip plus a top bar plus a bottom bar leaves little
  vertical space. The prototype keeps the strip to one row and relies on the
  quick switcher for navigation.
- **Two sources of truth.** The open set is a UI fact; the workspace is a file
  fact. Closing a tab must never delete or move a file.

## What would change the decision

- If most second-document openings are quick checks rather than comparisons, a
  preview overlay or a transient peek would be lighter than tabs.
- If people routinely read two documents side by side, a split view may be worth
  the pane manager.
- If the tab strip is never used after the first week, remove it and rely on the
  quick switcher and browser-style back behaviour.

The prototype keeps the tab strip because comparison, citation and “open the
source while writing” are central to the compose journey. It does not add tab
groups, pinned workflows or multiple windows.
