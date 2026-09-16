# ADR-0119: A Rule Is a Query With an Act

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`shared/lib/settings/workspace-settings.ts` —
  `TagRule`/`parseTagRules`/`normaliseRuleTags`; `features/tag-rules/**`;
  `entities/journal-entry/api/journal-repository.ts` — `addTagsTo`, `matchesQuery`;
  `features/journal-settings/JournalSettingsDialog.tsx`); `F-IA-002` (US-IA-002.4,
  US-IA-002.6, AC18–AC23, AC27, AC33); `ADR-0036` (an agent proposes, the program writes),
  `ADR-0016` (renaming a tag is one action), `ADR-0087` (a hierarchy is proposed, not
  applied), `ADR-0002` (plain text is the source of truth), `ADR-0117` (a view remembers how
  its answers are read)

## Context

`F-IA-002` is the feature the PRD calls **silent intelligence**: organising what arrives
without making a task of it. What shipped is the half that waits — a capture is quietly
offered tags, and the user clicks the ones they want. The feature's own implementation note
names what is missing, in its own words: *无需用户确认的自动分类*, and *按规则/按项目自动归类*.

Those two are not the same problem, and only one of them needs a decision about trust.

* **Auto-applying a model's guess** asks the user to accept a judgement they did not make.
  The repository has already answered this once, for the same reason: an agent proposes and
  the program writes (`ADR-0036`), because a tag is the user's own judgement about their own
  material. Nothing here changes that.
* **A rule** has no such question in it. The user wrote the condition and chose the tags;
  the program is carrying out a sentence they already committed to. What is uncertain is not
  *whether* to act but *how far* the act reaches — over what arrives, or over everything
  written so far.

Everything a rule needs already existed. The condition can be a query, because the query
language is complete and the search box is where a user verifies one (`F-OE-014`). The act
can be a tag, because the write path is one undoable action already (`ADR-0016`, `ADR-0087`).
The place to store it is the workspace configuration, which has its own carrier and travels
with the notes (`ADR-0002`). What did not exist was the rule itself — its shape, the moment it
runs, and the honesty of saying so.

## Decision

### 1. A rule is a query plus the tags to add

```json
{ "name": "会议跟进", "query": "tag:会议", "add": ["待跟进"], "enabled": false }
```

Stored beside the views in `.orgdown/config.json` (`tagRules`). The condition is **the search
box's own syntax**, evaluated by the search box's own engine, so a rule can be written the
shortest way there is: search for the thing, see that the results are the ones you mean, and
keep the sentence. The dialog's "这个条件现在能找到 N 条记录" is `countMatches` — the same
number the rail shows beside a view, from the same snapshot — which is also how the user
learns the boundary in decision 3.

There is deliberately no second syntax, no rule builder, and no expression the query language
cannot say: a rule that can match something a search cannot is a rule nobody can check.

### 2. A rule adds tags, and does nothing else

It cannot remove a tag, rewrite text, or reach the network. A rule that can erase a judgement
is a different decision from one that adds a word the user chose, and the PRD's own rule for
this feature — *透明可控与信任构建* — is easier to keep when the act is additive. Tag names are
normalised through `tagNameFrom`, the same function the write path uses, so what the file says
and what lands in the note are one tag rather than two spellings of it.

### 3. A rule acts on what arrives, never on what is already written

The moment is a capture: the composer, the context chord, a dropped file. There is no timer,
no background pass, and no "apply on save". Two reasons, and the second is the one that
decides it:

* the cost of a rule is bounded — one write per entry that just landed, not a rewrite of the
  workspace whenever a condition is typed;
* a rule that reaches backwards **rewrites a past the user was not looking at**, and the
  number of files it touches is not something a dialog can be honest about in one line.

The batch half (`AC27`: run the rules over what is already here) is therefore a step of its
own, with the plan-then-write shape the importer uses (`ADR-0075`), and is named as still open
below rather than approximated by a silent sweep.

### 4. The entry is written first, and a rule can never break a capture

Rules run **after** the entry is on disk, inside a guard: a failed query, a slow carrier or a
missing file leaves the capture exactly as it would have been. This is the same promise the
quiet tag suggestion makes (`F-IA-002` AC29) and the same order the capture pipeline already
uses — what the user typed is never held hostage by an extra.

### 5. Every tag from every matching rule is one action

`addTagsTo(targets, tags)` is the new sibling of `addTagTo`, sharing one implementation:
several tags are applied to one entry's line (or a note's last line) and recorded as **one**
history entry, so a rule that adds two tags is still one `Cmd+Z` (`ADR-0016`'s rule, applied
to the act instead of to the rename). A tag the document already carries is not added again, a
tag two rules both ask for is added once, and the order is the user's: rules in list order,
tags in the order they typed them.

### 6. The entry says which rule did it

The block draws one quiet line under the text: **规则「日记归档」加了 #日记、#复盘**. The tag
itself is already visible where the file says it is; this line says *why it is there*, which is
what `AC23`'s "非打扰的通知" is for. It is session state rather than a property written into the
file: it explains a moment, and the alternative — a fact about a rule inside the note — would
outlive the rule and mean nothing to another Org tool.

### 7. A switched-off rule keeps everything but its effect

`enabled: false` is written, and "on" is the **absence** of the field, so a file that has never
heard of this setting and one that says `true` mean the same thing. Editing a rule preserves
its switch: describing a condition again is not the same act as letting it run, and a save that
silently resumed a paused rule would be activity nobody asked for — the defect class `ADR-0117`
recorded for views, applied to rules.

### 8. Unusable rules are dropped, not repaired

Read through `parseTagRules`, with the settings' usual tolerance: a rule with no name, no
condition or no tags is dropped, because a rule with no condition is not a wildcard — it is a
rule nobody finished, and it would match everything. Unknown fields are not carried. This is
the same courtesy the saved queries get, for the same reason: the file is hand-editable, and a
row the user cannot explain is worse than no row.

## Consequences

* The gap `F-IA-002`'s implementation note names is half closed. Nothing is asked per capture,
  and the judgement stays the user's, because the user is the one who wrote it down.
* **Silence with a receipt**: a tag appears, one line names the rule that added it, and `Cmd+Z`
  is the way back. Measured in a real browser (`docs/guides/ui-probes.md`, the `demo` dataset):
  a rule `in:journal → #日记 #复盘` reported "这个条件现在能找到 **7** 条记录 —— 规则只作用在之后
  记下的", and the next capture came back as
  `和客户对了一遍需求 #会议 #日记 #复盘` with `规则「日记归档」加了 #日记、#复盘` under it.
* A rule is debuggable with the tools already on screen: its condition is a search, its count
  is the view count, and its result is a tag the user can click.
* Rules are workspace state, so they travel with the folder, not with the machine.
* **Deliberate, and named**: no tag removal, no text rewriting, no conditions beyond what the
  query language can express (per-project or per-cluster context, `F-OE-013`), no rule priority
  or ordering beyond "all of them run, in list order", and no history beyond one line in the
  session.
* **Still open, and named**: running the rules over what is **already written**, with a plan
  shown before anything is touched (`AC27`, `AC28`); rules that fire on modification, on a new
  link or on joining a project (`AC22`, `US-IA-002.7`); a per-rule log (`AC23`'s other half);
  and any unattended classification by a model, with confidence thresholds and the "完全自动 /
  推荐优先 / 平衡" modes `AC4`/`AC5` describe — which remains the separate decision this ADR
  declined to make.

## Alternatives considered

* **Apply the model's tag suggestions automatically** (the PRD's "自动优先" reading of AC5).
  Rejected for now: it makes the application the author of a judgement about the user's own
  material, and the repository has already decided the other way once (`ADR-0036`). A rule
  sidesteps the question instead of answering it: the sentence is the user's, so the program
  writing it is not authorship.
* **A rule builder with dropdowns, or a declarative rule file.** Rejected: a second language
  the search box cannot run, and a rule nobody can test before trusting it. The query language
  already answers "which documents are these", and it is already documented in one place.
* **A general automation engine (triggers × conditions × actions, plugins included).**
  Rejected for this step: the PRD asks `F-IA-002` for tagging, and an engine whose acts are
  arbitrary is a platform decision (`F-DP-003`) with its own record and its own permission
  model.
* **Run the rules on every write, including edits.** Rejected: an edit is not a new thing, and
  "the program changed the sentence I just typed" is the failure that makes people distrust
  this whole class of feature.
* **Apply the rules to the whole workspace when a rule is saved.** Rejected: saving a condition
  is not consent to rewrite ten thousand files, and doing it invisibly would put the change
  where nobody is looking — the exact opposite of `AC23`.
* **Write the reason into the note** (a property, a tag-suffix, a drawer). Rejected: it is a
  fact about the application's own act rather than about the thought, it would outlive the rule
  that wrote it, and it would be the one thing in the file that another Org Mode tool cannot
  account for.
* **Store rules per view, so a saved query and its act are one object.** Rejected: a view is a
  way of reading and a rule is a way of writing, and tying them would make removing a row from
  the rail quietly stop an automation — one act hiding another.

## Compliance

* `apps/web/src/shared/lib/settings/workspace-settings.test.ts` — a rule is read with its tags
  normalised (`#待跟进` and `待跟进` are one tag), a rule with no condition, no tags or no name is
  dropped, `enabled: false` is kept and nothing else is, and rules round-trip through the
  workspace carrier.
* `apps/web/src/features/tag-rules/model/tag-rules.test.ts` — the list operations (replace by
  name, remove, switch off, and "on" written by leaving the field out); an edit keeps a paused
  rule paused; `tagsFromRules` adds a tag two rules both want exactly once, skips one the entry
  already carries, ignores a switched-off rule, and keeps the user's order; the tag field's
  separators (`#`, spaces, `,`, `，`, `、`) all mean the same thing.
* `apps/web/src/features/tag-rules/components/TagRuleDialog.test.tsx` — three parts or nothing is
  saved, the count line reads the condition and says the rule looks forward only, and an
  existing rule opens with its fields in place.
* `apps/web/src/features/tag-rules/components/TagRulesSection.test.tsx` — the list shows each
  rule's condition, tags and switch state; switching off writes the whole list; deleting drops
  one rule; adding goes through the dialog and asks the **real** repository how many documents
  the condition finds.
* `apps/web/src/pages/JournalPage.rules.test.tsx` — end to end on a capture: the matching entry
  is tagged on its own line and the block says which rule did it; a capture the rule does not
  match leaves the file byte for byte as typed; an entry that already carries the tag gets no
  line; a switched-off rule does nothing; two matching rules write once each, in list order,
  with the shared tag added once.
* `apps/web/src/entities/journal-entry/api/journal-repository.test.ts` — `addTagsTo` writes
  several tags on one line as **one** history step and skips blanks and missing documents;
  `matchesQuery` answers with the search box's engine (plain words, filters, negation), says no
  for a missing document and for an empty condition.
* Measured on the running application (`docs/guides/ui-probes.md`, `--seed demo`): the numbers
  and the block line quoted in Consequences, with the rule dialog and the tagged entry
  screenshotted.
* `pnpm verify` — the whole gate.
