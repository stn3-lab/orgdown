# ADR-0347: The Journal Projects Source and Updates Structure by Effect

* **Status**: Accepted
* **Date**: 2026-11-14
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0345` §2, §3, §4, §7 and `ADR-0346` §2, §4
* **Supersedes**: `ADR-0067`, `ADR-0068` and `ADR-0102` for the journal surface
* **Scope**: `apps/web/src/pages/JournalPage.tsx`,
  `apps/web/src/widgets/journal-stream/JournalStreamEditor.tsx`,
  `apps/web/src/widgets/journal-stream/JournalEditorSurface.tsx`,
  `apps/web/src/widgets/journal-stream/model/journal-virtual-document.ts`,
  `apps/web/src/widgets/journal-stream/model/use-journal-document-mapping.ts`,
  `apps/web/src/widgets/journal-stream/model/journal-stream-decorations.ts`,
  `apps/web/src/features/org-editor/ui/OrgEditor.tsx`

## Context

The one-editor journal still had two hidden forms of rewriting:

1. Composition inserted display headings into the virtual document. The
   resulting stars looked like authored Org source but were not present in the
   journal file. Moving the caret, entering source mode or saving made the
   difference visible.
2. Structural decorations were published by reconfiguring the editor
   extension. Entry loading and highlight changes therefore recreated state that
   CodeMirror was using for line-height and viewport measurement. Upward wheel
   movement near a loaded boundary could be corrected by a fresh measurement,
   which appeared as a jump.

The journal also carried a search box, saved views, tag-result pages and
meaning-search paths that no longer matched the product's one continuous
writing surface.

## Decision

### 1. The virtual document is a source projection

`composeJournalVirtualDocument()` detects entries, orders them by `:CREATED:`
and splices `ref.entry.content` verbatim. It inserts only the ordinary blank
line between entries.

It does not inject:

* stars or headings invented for display;
* capture times or day labels;
* metadata or properties;
* rewritten entry content.

If a journal file contains `* 11:12 MDP Info`, that star is real source and is
edited exactly as in a note. If it does not, the journal does not create one.
Display-only facts belong to CodeMirror decorations and gutters, never to the
text used for mapping or saving.

### 2. The mapping layer owns only identity, ranges and writes

`JournalVirtualSegment` holds the source range (`from`, `to`) and the entry it
belongs to. A transaction is mapped back to that range and the affected entry's
new source text. The mapping layer does not manufacture a second representation
of the entry for presentation.

`syncEntries()` must not publish a normalized file value over an unchanged
local editor value. It preserves local trailing blank lines and the caret while
the writer is still in the stream. An external rewrite wins only for clean
ranges.

### 3. Structural presentation updates through effects

The journal decoration extension is installed once per editor mount. It owns two
stable state channels:

* `setJournalSegments` replaces structural segment/day markers;
* `setJournalHighlight` changes the temporary entry highlight.

Entry insertion, older-history loading, external synchronization and highlight
changes dispatch these effects. They do not recreate the decoration
`StateField` or reconfigure the complete editor extension list. CodeMirror's
height map and scroll snapshot therefore survive ordinary journal updates.

### 4. Search and saved views leave the journal surface

The journal page no longer contains workspace search, search suggestions, saved
queries, saved-view commands, tag-result filtering or the meaning/query/ranking
paths that existed only to support that page. Chat remains a separate surface
with its own retrieval and answer flow.

The query engine may remain available to features that still use it, such as
tag rules. Removing the journal UI does not remove the shared parser.

## Consequences

### Positive

* Source mode and decorated mode describe the same document.
* Caret movement and saving cannot expose a star that was never in the file.
* Loading or highlighting an entry no longer resets CodeMirror measurement.
* The journal page is smaller and has one navigation model: time and content,
  not search filters and saved views.
* An empty trailing line can remain in the active writing session instead of
  being replaced immediately by a trimmed file refresh.

### Negative

* A journal entry's displayed time must come from a gutter or decoration; it
  cannot be obtained by parsing the first line of every entry.
* Presentation code must map structural positions through text changes rather
  than rebuild the editor extension around them.
* An entirely blank trailing line may still be normalized away when the file
  itself is written; the active editor no longer visibly loses it first.

## Alternatives considered

* **Keep injected headings and hide them in source mode.** Rejected: the
  document still contains text the user did not write, and every mapping has to
  distinguish display source from real source.
* **Reconfigure the whole decoration extension on each structural update.**
  Rejected: it recreates CodeMirror state and makes scroll measurement part of
  data loading.
* **Keep journal search as a second way to browse entries.** Rejected for this
  product shape: the journal is a writing surface, while retrieval belongs to
  chat, the switcher and workspace-level surfaces.

## Compliance

* `journal-virtual-document.test.ts` verifies that composed text preserves the
  exact entry source and that authored stars remain source.
* `JournalStreamEditor.test.tsx` verifies that a trailing blank line survives a
  normalised file refresh.
* `JournalPage.test.tsx` verifies that deliberate upward scrolling is not pulled
  back to the live end.
* `journal-stream-decorations.ts` exposes stable segment and highlight effects;
  `JournalEditorSurface.tsx` installs their extension once.
* `rg` must find no references to `journal-search`, `EntrySurface`,
  `JournalBlock`, saved-query settings or the retired search prompts in
  `apps/web/src`.
