# ADR-0161: An Entry Remembers Which Plugin Proposed It

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `E5`; `F-DP-003` US3)
* **Scope**: `packages/orgdown-core` (`journal/file.ts`), `apps/web`
  (`entities/journal-entry/api/journal-repository.ts`,
  `features/plugins/model/plugin-outcomes.ts`,
  `app/providers/use-workspace-repositories.ts`,
  `widgets/journal-stream/JournalBlock.tsx`, `pages/JournalPage.tsx`);
  `F-DP-003` US3, `F-CI-002`; `ADR-0036` §5 (a plugin proposes, the application
  writes), `ADR-0002` (the text is the truth), `ADR-0012` §1 (an absent fact is
  not an empty one), `ADR-0134` (a plugin can be woken by a capture)

## Context

`ADR-0134` let a plugin be woken by a capture and answer with an entry of its
own. The application writes it (`ADR-0036`), so what lands is an ordinary entry
in an ordinary bucket — and **nothing in the file says it came from a plugin**.
The timeline shows it exactly like something the user typed, because as far as
the text is concerned it is.

`ADR-0136` §5 had already written down why that matters: a suggestion the user
never saw arrive is still a suggestion, and a person reading their own journal
six months later cannot tell which lines were theirs. The plugin name lived only
in the settings' run list, which is a log of *runs*, not of *entries* — it is
pruned to five and says nothing about a particular line.

The obvious property was there and is not this one: `:CAPTURED_FROM:` says which
workspace document a capture was taken from. "I selected that sentence and saved
it" and "a program offered me this sentence" are different facts, and collapsing
them would make both unreadable.

## Decision

### 1. The drawer says whose idea it was: `:PROPOSED_BY: <plugin id>`

A plugin-proposed entry carries one more property, written next to the others and
in the same fixed order (`ADR-0012` §1):

```org
** 17:39 - [ ] 把昨天那篇也读一遍
  :PROPERTIES:
  :ID: 080a4f42-…
  :CREATED: 2026-09-16T09:39:34.002Z
  :UPDATED: 2026-09-16T09:39:34.002Z
  :PROPOSED_BY: turn-into-task
  :END:
```

* **The id, not the name.** A name is what a list shows; an id is what survives a
  rename, and the id is what a run record, a permission grant and a plugin folder
  are already keyed by. A file written today has to still be readable after the
  plugin is renamed.
* **It is written by the application, on the application's own write path**
  (`ADR-0036`): the plugin never touches a file, and one `Cmd+Z` still takes the
  entry away.
* **Only when a plugin proposed it.** An ordinary capture — typed, pasted,
  clipped, dictated — has no such property. A blank or multi-line value is
  normalised to absent exactly like `:CAPTURED_APP:`, so the drawer keeps its
  shape.
* **The user's edit does not erase it.** Editing the entry's words is what the
  entry is for; the fact that somebody's program suggested the line stays a fact
  about the file.

### 2. One writer, told whose proposal it is

`PluginOutcomeTarget.write(text, proposedBy)` now takes the id, and
`applyPluginResult` is the only caller — which is what makes the two ways a
plugin can land an entry (`run-plugin.ts` when the user asked, `apply-outcomes.ts`
when a capture woke it) behave identically without a second rule to keep in step.
Both decorated writers (`usePluginWriter` and the capture loop's writer) pass it
into `repository.capture(text, { proposedBy })`.

### 3. The card says it in a person's words

The entry's foot names the plugin where the entry already says when it happened
and where it came from (`ADR-0122`): `由「字数统计」提的`. The file stores the id
and the card shows the **name** while the plugin is installed, falling back to the
id once it is not — a name somebody uninstalled is a name this application cannot
know, and saying the id is better than saying nothing. A plain span rather than a
button: there is nowhere to go from "a plugin proposed this".

### 4. What this does not do

* **No per-run record on the entry.** Which *run* produced it, when it ran, and
  what the plugin answered are in the settings' run list and nowhere near the
  text. One property is a fact about a sentence; a run log is a fact about a
  program.
* **No confidence or score.** `:PROPOSED_BY:` says who, and nothing in this
  application can say how sure a suggestion was — a number nobody can check is
  worse than no number.
* **Nothing sets it but the plugin outcome path.** The widget, import and
  suggestion writers (`ADR-0157`, `ADR-0158`, `ADR-0159`) write through other
  rivers and land entries with no proposer; a rule that tidied a line is not a
  plugin proposing it, and saying so would be a false attribution.

## Consequences

* **Measured on the running application** (the packaged `OrgDown.app`, a real
  workspace folder, a real plugin child process — a fixture declaring
  `triggers: ["capture"]` that answers every capture with one entry of its own):
  one line typed into the timeline produced two entries; the plugin's card reads
  `由「记下就是待办」提的` and the user's has no such line; and the bucket file on
  disk holds
  `** 17:39 - [ ] 把昨天那篇也读一遍` with `:PROPOSED_BY: turn-into-task` in its
  drawer, while the entry the user typed has no property at all. The same probe
  run in a real browser against the real bridge (the workspace's
  `examples/word-count` fixtures enabled) read the same label from the timeline.
* **`ADR-0002`'s test is answered the way it was asked**: delete
  `.orgdown/`, and "which of these lines did a plugin suggest" is still in the
  text.
* **`ADR-0134`'s "Named, not hidden" is closed.** Its remaining items — the
  plugin-declared interface theme (`ADR-0125` §6) and a plugin market
  (`ADR-0143`) — are separate decisions, and the market is still deferred.
* **Named, not hidden**: no run identity on an entry, no confidence, no
  "which plugin *last* touched this" (a file a plugin refreshed has its own
  answer, `ADR-0150`), and no proposer on the entries written by rules,
  suggestions or widgets.

## Alternatives considered

* **Write the plugin's name instead of its id.** Rejected: a name is a label the
  user reads and the plugin may change; the fact in the file has to survive that,
  and the name is recoverable from the id whenever the plugin is installed.
* **Reuse `:CAPTURED_FROM:`.** Rejected: it already means "the workspace document
  this was taken from", and one property with two meanings cannot be queried for
  either.
* **A separate log file (`.orgdown/plugins/<id>/proposals`, one line per entry).**
  Rejected: it would put a fact about *this* entry somewhere that has to be kept
  in step with the entry, and deleting it would lose the fact — which is exactly
  what `ADR-0002` forbids.
* **Show it only in the run list, and leave the text alone.** Rejected: the run
  list is pruned to five and describes runs, so the answer for a particular line
  would expire. The user's question is about the line.
* **Mark the entry as "not yours" (a boolean).** Rejected: a boolean says a
  machine wrote it, which is the wrong thing to say — the user's text, with a
  program's suggestion in it, is what happened.

## Compliance

* `packages/orgdown-core/src/journal/file.test.ts` — the property is written and
  round-trips; blank and multi-line values are absent rather than empty; the
  fixed property order includes it; and an edit keeps it.
* `apps/web/src/entities/journal-entry/api/journal-repository.test.ts` —
  `capture(text, { proposedBy })` writes the property, and a plain capture writes
  none.
* `apps/web/src/features/plugins/model/plugin-outcomes.test.ts` — the id reaches
  the writer, and the real journal repository turns it into
  `:PROPOSED_BY: word-count` in the bucket's text.
* `apps/web/src/pages/JournalPage.proposed-by.test.tsx` — the card reads
  `由「字数统计」提的` while the plugin is installed, and `由「word-count」提的`
  once it is gone.
* Measured on the running application: the observations in Consequences, with
  the screenshot (`/tmp/proposed-by-desktop.png`) and the bucket file read from
  disk.
* `pnpm verify` — the whole gate.
