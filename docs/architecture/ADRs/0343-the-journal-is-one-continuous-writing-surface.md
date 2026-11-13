# ADR-0343: The Journal Is One Continuous Writing Surface

* **Status**: Accepted, revised by ADR-0345
* **Date**: 2026-11-11
* **Deciders**: OrgDown product owner and maintainers
* **Supersedes**: The journal review and reminder parts of `ADR-0035` and
  `ADR-0051`
* **Scope**: `apps/web/src/pages/JournalPage.tsx`,
  `apps/web/src/widgets/journal-stream/JournalBlock.tsx`,
  `apps/web/src/widgets/journal-stream/EntrySurface.tsx`,
  `apps/web/src/widgets/journal-stream/JournalDayHeader.tsx`,
  `apps/web/src/features/journal-outline/model/group-entries-by-day.ts`,
  `apps/web/src/shared/lib/settings/journal-moment-window.ts`,
  `apps/web/src/features/journal-settings/SettingsSurface.tsx`,
  `packages/orgdown-core/src/org/tags.ts`,
  `docs/design-system.md`

## Context

The journal had accumulated controls that described the interface rather than
the writing: a row of reading filters, two period counts, an AI review entry and
its settings, a separate page-settings entry, and a time-gap row between
records. Records written minutes apart were drawn as unrelated events, and every
row carried enough hover and command furniture to make a continuous thought
feel like a stack of list items.

At the same time, records were separate editor instances. Arrow keys stopped at
the end of one record even though the stream reads as one passage. That made the
visual claim of continuity false at the exact moment a writer tried to continue
a thought.

## Decision

### 1. The stream is the content, not a collection page

The journal has no reading filter strip, no weekly/today counters and no
in-page settings or review controls. Its toolbar contains only the reading
position, **选择记录** and **导出**. A record has no hover fill; selection and a
followed link may tint a row, because those are states of the record rather than
a decorative pointer effect.

The toolbar time is a reading position. It follows the record nearest a fixed
line in the scrollport and is recalculated at most once per animation frame.
It is metadata, so it uses the quiet mono caption treatment instead of becoming
the page title.

### 2. Nearby records form one moment

`journalMomentWindowMinutes` is a workspace setting with a 10-minute default and
5/10/15/20/30-minute choices. Adjacent records whose timestamps are within the
window form one moment. The first record draws the clock; later members draw
only their node and text. There is no gap row between moments and no second copy
of a moment's time.

The merge is based on adjacent records in display order, not on the first
record's timestamp. A burst therefore stays together when its first and last
records span more than one window, and a manual reorder remains authoritative.

The day header, record text and time rail share one alignment grid. The day
title and record body start on the same content axis, the dashed rail sits to
their left, and the clock ends just before the rail instead of floating in a
wide separate column. Below the app's `sm` breakpoint the rail becomes compact:
the first record of each moment shows a 10px clock caption above its text, while
later records show no repeated time.

### 3. One caret crosses record boundaries

Every mounted `EntrySurface` reports whether its caret is at the document start
or end. `ArrowUp` at the start asks the page for the preceding record;
`ArrowDown` at the end asks for the following record. The page resolves the
neighbour from the visible group order, mounts its editor when necessary, and
places the caret at the matching boundary.

The boundary hand-off is synchronous with the key event and uses the same
CodeMirror transaction path as any other caret move. It does not synthesize a
merged document or copy text between files.

### 4. Tags keep Org source and normalize only presentation

The file format remains Org:

* inline prose uses `#tag`;
* a headline uses its trailing native list, `:tag:`;
* a journal entry's first line is an Org headline fragment, so both forms are
  read in that context.

The application writes tags with `appendHeadlineTag`, which adds to the trailing
native list rather than mixing a second spelling into the headline. The reading
surface presents both spellings as the same small `#tag` token. The token is a
subtle inline chip, not a saturated badge, so tags remain metadata while still
being distinguishable from prose.

The bucket heading's level is derived when the entry is read and carried with
it as `headlineLevel`. `EntrySurface` restores that heading in memory, turning
the stored fragment into the same complete Org document a note opens with. Both
the reading and editing paths then use the ordinary document renderer and
editor unchanged; there is no journal-only fragment grammar, decoration or live
preview branch. Before writing, the restored heading is removed again, so the
file keeps its bucket structure and the entry still owns only the text after
its stars.

### 5. Review and reminders leave the product

The journal's AI review action, review page integration, reminder scheduling and
their settings are removed. Historical ADRs remain as records of the earlier
design, but current code and current product documentation do not expose those
surfaces. A future review product would be a new destination with its own
model, not a hidden control on the stream.

## Consequences

* A day reads as a continuous writing surface rather than a list of cards.
* Records written together no longer repeat a timestamp or a gap row.
* The toolbar answers "where am I reading?" without becoming a page identity.
* Arrow-key writing can continue across records without a mode change.
* Tags remain round-trippable Org source and have one presentation across the
  reader and editor.
* A managed entry is read, decorated and edited by the note surface itself: its
  container heading is restored in memory and removed again on save, rather
  than growing a second rendering grammar for journal fragments.
* Removing review and reminder code narrows the journal's API and settings
  surface; historical decisions stay traceable in their original ADRs.
* The page still keeps one mounted editor per visible row. The boundary
  hand-off opens the target surface on demand, avoiding a single giant editor
  over many files.

## Alternatives considered

* **Keep the filter strip and add moment grouping below it.** Rejected: the
  filters were a second navigation system over a page whose primary navigation
  already lives in the rail.
* **Merge every record within ten minutes of the moment's first record.**
  Rejected: a long run would silently pull unrelated later records into one
  moment; adjacent-gap merging is predictable and preserves manual order.
* **Use one CodeMirror document for the whole stream.** Rejected: records live
  in different files, have independent save queues and can be folded or loaded
  separately. A single document would make file ownership and partial loading
  ambiguous.
* **Keep hover fills to make rows targets.** Rejected: the text and caret are
  the targets. New rows already say where they are with a node, track and time.
* **Store AI tags as a separate metadata vocabulary.** Rejected: it would
  create two tag systems and break round-tripping through Emacs/Org.
* **Keep the review button but hide it behind a menu.** Rejected: the feature
  and its network/storage path were being removed, so hiding the entry would
  leave dead code and a misleading future contract.

## Compliance

* `journalMomentWindow.ts` owns the accepted windows and the default.
* `group-entries-by-day.ts` owns adjacent-moment construction and preserves
  display order.
* `JournalPage.tsx` owns the reading-position calculation and neighbour order.
* `EntrySurface.tsx` owns boundary detection and target caret placement.
* `widgets/journal-stream/model/entry-document.ts` owns restoring the bucket
  heading for the shared document surface and removing it before a write.
* `appendHeadlineTag` and `extractTagTokens` own tag writing and reading.
* `ORG_TOKEN_CLASSES.tag` owns the shared tag appearance.
* `JournalPage.day-rhythm.test.tsx` covers toolbar contents, scroll focus,
  moment windows and cross-entry arrow movement.
* `EntrySurface.test.tsx` covers both caret boundaries.
* `SettingsSurface.test.tsx` covers the moment-window setting and the absence
  of review-reminder controls.
