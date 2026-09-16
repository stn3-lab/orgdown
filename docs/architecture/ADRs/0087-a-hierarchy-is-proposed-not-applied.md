# ADR-0087: A Hierarchy Is Proposed, Not Applied

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/tag-groups/**`, `ai/prompts/tag-groups-prompt.ts`,
  `shared/lib/ai/id-answer.ts`, `entities/journal-entry/api/journal-repository.ts`,
  `pages/InsightsPage.tsx`); `F-IA-002` US5, `F-OE-010`; `ADR-0008` (silent intelligence
  drives the user's own agents), `ADR-0036` (an agent proposes, the program writes),
  `ADR-0071` (a theme is counted, then named — the same split), `ADR-0082` (the vocabulary
  is a tree), `ADR-0016` (one action, one step), `ADR-0022`

## Context

`F-OE-010` made tags hierarchical and `ADR-0082` made the vocabulary a tree — but only for
the namespaces the *user* had already written. `F-IA-002` US5 asks for the other half: the
agent should be able to say "these flat tags are all one thing" and the user should be able to
act on it. The feature doc has held the gap open under one line since it was written:

> 尚未实现：…层级标签、以及按规则/按项目自动归类。

Three questions had to be answered, and the second one is the whole record.

1. **What does the program know?** Which tags carry no `/`, how many entries each is behind,
   and which namespaces the workspace already uses.
2. **Who writes?** A tag is not stored: renaming one means rewriting every file that carries
   it (`ADR-0016`). That is a write to somebody's notes, and it is the user's hand that does it
   (`ADR-0036`) — the agent's answer is a card, and a card is an offer.
3. **How many actions is accepting one group?** "这些标签是一类" is one decision, so it has to
   be one `Cmd+Z`.

## Decision

### 1. The program states the rule, the agent reads it, the user writes

`flatTags` and `usedNamespaces` (in `features/tag-groups/model/tag-groups.ts`) build the
evidence: the tags with no namespace, most used first, capped at
`MAX_GROUPING_TAGS = 40`, plus the namespaces the user already invented. The prompt says what
to answer, and one line of it carries the product's intent: **reuse a namespace the user
already has rather than inventing a synonym for it**.

The agent answers `{"groups":[{"name":"读书","ids":["技术","方法"],"why":"…"}]}` — nothing else.
Nothing it says is written; the section renders one card per group, and a card is accepted by
pressing a button.

### 2. Reading the answer is the shared reading, with the group shape

`readGroupAnswer` joins `readIdAnswer` in `shared/lib/ai/id-answer.ts`. The rules are the ones
every proposal in this product follows (`ADR-0008`, `ADR-0036`):

* an id that was not sent is dropped, so a card never points at nothing;
* one id is kept once, in the agent's order;
* a group left with fewer than two ids is not a proposal the user can act on;
* prose, an empty answer or the wrong shape proposes **nothing**, which is an honest answer and
  a common one.

The group shape is its own function rather than a wider field of `readIdAnswer`, because what
has to be filtered and counted is the *list inside each entry* — one id per entry is the other
shape, and the two readings should not be tangled into one that does both badly.

The name is normalised where the write is normalised (`tagNameFrom`, the same function the
rename uses), so what a card shows is what would land in the files, and a name that is not one
level (`读书/技术`) is refused: a group *is* one namespace.

### 3. Accepting a group is one action

`renameTags(pairs)` is new on the journal repository, and it is `renameTag` widened: every file
is read and rewritten **once** with all the pairs applied in order, and the whole batch is
recorded as one history step (`history.recordAll`, `ADR-0016`).

That is the difference between "accept the suggestion" and "run three renames one after
another": the user made one decision, so one `Cmd+Z` takes it back. A pair that renames a tag to
itself, or names an empty tag, is skipped rather than failing the batch.

### 4. The section is quiet until it is asked

It sits under the vocabulary it is about, and it says what it will do before it does anything
(「什么都没有写入，直到你点「就这样」」). The button needs two flat tags to exist at all — with
one tag there is no hierarchy to propose — and an answer that names nothing is reported as
such («这一眼没看出哪几个是一类——那就先这样，标签是你自己的说法») rather than as an empty
panel.

## Consequences

* `F-OE-010`'s tree-browsing half had `ADR-0082`; this is the other half it named.
  `F-IA-002` US5's 层级标签 is met for the *proposal*, while US5's "no confirmation needed"
  (automatic application) is deliberately **not** taken: a tag is the user's own word for their
  own material, and `F-IA-002`'s own text keeps the choice between 自动优先 and 建议优先 open.
* The vocabulary tree and the proposals are two views of one question: what the user has already
  grouped, and what they have not.
* `readGroupAnswer` is the third shape the proposal envelope takes (a pick, a group, a count),
  and the first two now share one file rather than one function — a later caller with a fourth
  shape has a place to put it.
* Every write stays in the files: the proposal is not stored, so a rejected one is simply not
  acted on, and the vocabulary after the rename is the tree the page already draws
  (`ADR-0002`).

## Alternatives considered

* **Apply the hierarchy automatically** (`F-IA-002`'s 自动优先). It is a rewrite of the user's
  own words across their files for a judgement they have not seen. `ADR-0036` exists for this,
  and the feature's own text says the choice is still open.
* **Rename the tags one at a time when the group is accepted.** Three decisions for one, and
  three `Cmd+Z`s to take back.
* **Store the proposals** so they survive a reload. Nothing else in this product keeps a
  suggestion's state on disk (`ADR-0074`'s negative verdict is the exception, and it is a fact
  about the *user*), and a proposal is cheap to ask for again.
* **Let the agent name the namespace from a list of its own.** The namespaces the user already
  uses are the ones worth reusing; inventing synonyms is exactly what `F-IA-002` asks the
  suggestion to avoid.
* **A separate page for the vocabulary.** The vocabulary is on the insights page, and the
  question about it belongs where the answer is read.
* **`readIdAnswer` widened to accept arrays.** One reader doing two jobs would have to guess
  which shape it was given, and the group rules (a minimum of two ids, one name per group) have
  nowhere to live in it.

## Compliance

* `apps/web/src/shared/lib/ai/id-answer.test.ts` — both readings: ids that were not sent are
  dropped, the order is the agent's, a group too small disappears, a group needs a label, the
  caps hold, and a fenced answer is read like a bare one.
* `apps/web/src/features/tag-groups/model/tag-groups.test.ts` — the evidence (flat tags only,
  most used first, the namespaces already in use), the reading (unknown tags dropped, a group of
  one dropped, a name that is not one level refused, a name normalised the way the write would
  normalise it, an empty answer proposing nothing), and the write (one pair per tag, nothing to
  do for a tag already under that name).
* `apps/web/src/entities/journal-entry/api/journal-repository.test.ts` — accepting a group
  rewrites both files and is **one** history step whose undo restores both; a pair that changes
  nothing writes nothing and adds no step.
* `apps/web/src/features/tag-groups/components/TagGroupsSection.test.tsx` — the section offers
  the question without answering it, stays out of the way with nothing to group, shows a group
  as a card (name, tags, reason, which agent), writes nothing until accepted, and says so when
  the answer named nothing or the ask failed.
* `apps/web/src/pages/InsightsPage.test.tsx` — end to end with a stubbed bridge: two entries with
  flat tags, the card appears, **the files are untouched** until 就这样 is pressed, and then both
  tags are rewritten under the namespace and the page reports it.
* Measured in the running application with a probe (`docs/guides/ui-probes.md`, the `demo`
  dataset, the bridge answered for by the probe because a probe cannot assume an agent is
  installed): the section offers 「提一提层级」; the card reads 「#读书 ← #技术、#方法」 with the
  reason and 「2 个标签会被改名（一次 Cmd+Z 退回）」; accepting it reports 「已把 2 个标签归到
  #读书，共改写 6 个文件（可一次撤销）。」; and the timeline then shows `#读书/技术` and
  `#读书/方法` on the entries that were written.
* `pnpm verify` — the whole gate.
