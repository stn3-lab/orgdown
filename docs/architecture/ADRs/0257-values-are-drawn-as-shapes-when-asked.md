# ADR-0257: Values Are Drawn as Shapes When the Workspace Asks

* **Status**: Accepted
* **Date**: 2026-10-10
* **Deciders**: OrgDown maintainers (the capture slice's display half)
* **Scope**: `packages/orgdown-core/src/org/values.ts`,
  `apps/web/src/shared/lib/settings/render-values.ts`,
  `apps/web/src/shared/components/OrgText.tsx`,
  `apps/web/src/shared/components/PropertyList.tsx`,
  `apps/web/src/features/org-editor/model/live-preview.ts`,
  `apps/web/src/features/org-editor/ui/{value,properties}-widget.ts`;
  `ADR-0043`/`ADR-0044` (live preview), `ADR-0057` (the reading surface),
  `ADR-0058` (a value reads as a chip), `docs/design/values-as-shapes.md`

## Context

`ADR-0044` gave the writing surface two modes — `live` and `source` — and drew a
line under what may be hidden: **only punctuation that can be left out without
losing text**. Emphasis markers, heading stars, a link's brackets and target,
code delimiters. Everything else stayed as written, and §3 of that record named
the reason: a `TODO`, a `[#A]`, a `:tag:` list and a `<2026-09-21 Mon>` are
**values**, and a surface that quietly redraws a value is a surface that decides
the reader may not see the file's own spelling of it.

Meanwhile the reading surface had been drawing four of them as shapes since
`ADR-0057`/`ADR-0058`: a keyword and a priority as chips, a tag list as chips,
a planning line as a sentence, a property drawer as metadata. So the same
document looked like one thing while being read and another while being written
around, and the gap was named in `docs/design/org-markup-rendering.md` as the
"S2/S4 convergence".

What the file gains by *not* being redrawn is honesty. What it loses is the
reader's view in the place people spend their time. Two audiences, one document,
and the settings surface already had the vocabulary for exactly this kind of
trade (`editorMode`, `previewMode`).

## Decision

### 1. One more answer, and it is the writer's to give

`renderValues` is a workspace setting with two values, `false` (default) and
`true`. It lives beside `editorMode` in `.orgdown/config.json`, and the settings
dialog draws it as 「把值画成形状」 under 「编辑模式」. Off by default, on the same
line `ADR-0044` §3 drew: a value is information, and the file's spelling of it
is something a writer may want in front of them.

### 2. Six values, and one reader for all of them

`packages/orgdown-core/src/org/values.ts` answers, for one line: which spans are
values, what each one says when it is said without its spelling, and **which
characters are punctuation**. It answers with:

* `kind` — `todo`, `priority`, `tag`, `timestamp`;
* `text` — `#A` for `[#A]`, `方法` for `:方法`, `#读书` for `#读书`, `TODO`;
* `hidden` — the brackets, the colons including the one that closes a
  `:a:b:` run (`drawnEndOf` is what a caller advances by);
* `stamp` — the moment, for a timestamp, **and only when the spelling says
  nothing else**. A repeater (`+1w`) or a warning period has nowhere to go in a
  spoken form, so such a stamp keeps its characters: a value is drawn as a shape
  only when the shape loses nothing.

The planning line and the property drawer are the other two of the six, and they
were already shared readers: `planningValueOf` (one sentence, from
`describeDue`) and `PropertyList` (one list, two hosts).

### 3. Both surfaces, so they cannot drift

The reading surface reads the same spans instead of re-deriving them (its own
`[#A]` bracket-stripping and its own "does this colon close the list" logic are
gone), and live preview draws them from the same answers:

* the brackets and colons are hidden ranges, so the chip stays and the syntax
  comes back when the caret enters the element;
* a moment is replaced by a widget carrying the spoken form, so
  `<2026-09-21 Mon 09:12>` reads as `2026年9月21日 周一 09:12`;
* a planning line is the whole line, replaced by the sentence the reading
  surface has drawn since `ADR-0058` — 「截止 9月21日」 rather than a keyword and
  two stamps;
* a property drawer is replaced by a block widget that portals in the very same
  `PropertyList` the reading surface draws.

### 4. Three invariants, and a test for each

1. **The file never changes.** Every widget's test reads `state.doc`, not the
   DOM (`ADR-0002` decision 5).
2. **The source comes back per element.** What is drawn belongs to an element,
   and the caret inside that element shows its spelling (`ADR-0044` §2).
3. **What is replaced is atomic.** A caret cannot be placed inside characters
   nobody can see.

### 5. What is *not* drawn

The bracket style of a stamp (`<…>` versus `[…]`) is drawn as tone rather than as
characters: an active stamp keeps the date tone and one nothing will act on is
drawn quietly. It is the one thing a spoken form cannot say in words, and
dropping it silently would be the surface deciding a fact is not worth saying.
The bracket *characters* come back with the caret, as everything else does.

## Consequences

* A note reads the same while being written and while being read, when the
  workspace asks for it — the convergence `org-markup-rendering.md` S2 wanted,
  without a second parser.
* The reading surface gained one shape it did not have (a spoken moment) and
  lost three private rules (brackets, tag colons, the planning sentence).
* `source` mode and `live` without the setting are byte-for-byte what they were:
  the whole existing suite passes untouched, which is the evidence that this
  added an answer rather than changing one.
* A drawer with no pairs is not drawn as anything (there is nothing to say), and
  a drawer that is not `:PROPERTIES:` is left alone: `:LOGBOOK:` is a log of what
  happened, not metadata.

## Alternatives considered

* **Draw values whenever live preview is on.** Rejected: it removes the writer's
  choice, and `ADR-0044` §3's line exists precisely because a `TODO` is a fact
  rather than a delimiter.
* **A third `editorMode` value (`live+values`).** Rejected: the mode answers
  *how much of the file* is on screen, and this answers *whether the things in
  it are drawn as what they mean*. One setting with two questions folded into it
  is a setting whose values nobody can name.
* **Widgets for the keywords too** (`TODO` drawn as a checkbox glyph). Rejected
  for now: the chip already says "this is a state" (`ADR-0058`), and a glyph
  would be a second vocabulary for the same fact.
* **Speaking every stamp, repeater and all.** Rejected: it would drop a fact the
  author wrote. `readValueSpans` declines to offer a shape it cannot draw
  losslessly.

## Compliance

* `packages/orgdown-core/src/org/values.test.ts` — the six values, the custom
  keyword set, both tag spellings, the closing colon, a spokeable stamp, a
  repeater the reader refuses to speak, a range, and prose that only looks like
  syntax.
* `apps/web/src/shared/lib/date/spoken-stamp.test.ts` — the spoken form of a
  day, a clock, a range, and a year that is always kept.
* `apps/web/src/features/org-editor/model/live-preview.test.ts` — with values
  off nothing changes; with them on the brackets and colons go, a moment becomes
  a `value` span with its tone, a repeater survives untouched, a planning line
  becomes its sentence, and a property drawer becomes rows.
* `apps/web/src/features/org-editor/ui/OrgEditor.test.tsx` — the shapes are on
  screen, `state.doc` is unchanged, the caret inside a stamp brings its
  spelling back, and switching the setting keeps the caret.
* `apps/web/src/shared/components/OrgText.test.tsx` — the reading surface says
  the moment in words only when asked, keeps a repeater's spelling, and draws a
  document's properties as metadata.
* `apps/web/src/shared/lib/settings/workspace-settings.test.ts` — the setting
  round-trips, and a hand-written `"yes"` falls back to off.
* `scripts/values-shape-probe.mjs` — the same four things in the **packaged**
  application, which no component test can answer: the values read as what they
  mean when the switch is on, the file's own spelling comes back when it is off,
  and the note is byte-identical afterwards.
