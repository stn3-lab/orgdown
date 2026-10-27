# Action-Led Redesign

## Intent

The interface should make the next useful action more obvious than the
workspace's output metrics. The visual language stays intentionally close to
the existing Apple-like grouped surface: this is an interaction and hierarchy
redesign, not a new theme.

## Decisions

### Rail

The rail starts with a compact `下一步` block. It shows the number of items in
`我的一天`, then offers two literal actions:

* `记一条` opens the timeline with the composer ready to type.
* `看今天` opens the task list.

The insights destination follows as a compact `洞察` row. Its numbers remain
available and live, but they no longer occupy the first visual block.

### Timeline

The primary command is `记一条`, not an unnamed circle. The inline composer
remains the fastest path and the command focuses it. Search, selection and
export remain available because they are part of the same capture/organise
loop. `?compose=1` is consumed and removed from the address after focus, so a
refresh does not unexpectedly steal focus.

After a capture is written, one session-only hand-off says `已记进时间线` and
offers `成笔记`, `成待办`, `加进今天`, and `这次先留着`. It never copies the
record's text, because the stream below is already showing it. Choosing a
destination calls the existing additive promotion writer; leaving it open is
always valid.

### Notes and tools

The note creation field remains directly below the header. The header owns one
`视图与文件` menu containing list/grid layout, title/recent order, import and
all existing export formats. Current layout and order are `menuitemradio`
choices with `aria-checked`; ordinary commands remain `menuitem`. Creation and
filtering stay above the fold and outside the menu.

### Review queue

Every unused record exposes four decisions without opening another chooser:
`成笔记`, `成待办`, `今天`, and `这次先放着`. The first three call the same
promotion writer as the timeline. Deferral is session view state: it writes
nothing to Org, is explicitly reversible, and returns after reload.

AI grouping remains a proposal. It can suggest records that belong together,
but the existing consolidation dialog must show the document and receive the
user's `存成笔记` confirmation before any note is created.

### Responsive behaviour

At narrow widths the bottom bar remains the primary destination switcher. The
timeline keeps the composer visible before the stream, and the secondary
controls wrap rather than squeezing the title or the action row. The rail's
`下一步` block is a desktop affordance; on a phone the same choice is made by
the page's `记一条` composer and the bottom bar's `待办` destination.

## Non-goals

* no new palette, radius or type scale;
* no change to the plain-text/Org data model;
* no hidden capture shortcut replacing the visible composer;
* no automatic AI write; suggestions remain user-confirmed;
* no persisted “ignored” or “processed” state outside the documents themselves;
* no removal of the existing task, calendar, review or export capabilities.

## Acceptance checks

1. The first rail block is an action block and the statistics block is below
   it.
2. `记一条` is a named control and focuses the timeline composer.
3. `/timeline?compose=1` focuses once and cleans its query string.
4. A capture offers note/task/today hand-offs and can be left in the timeline.
5. The notes toolbar exposes view and file commands through one menu, with
   checked radio semantics for current choices.
6. Review rows make decisions directly; deferral is reversible and writes no
   state.
7. AI-generated consolidation still requires explicit user confirmation.
8. The desktop and mobile screenshots retain the existing single-scrollport
   shell and do not introduce text/control overlap.
9. Existing workspace, task and export tests continue to pass.

