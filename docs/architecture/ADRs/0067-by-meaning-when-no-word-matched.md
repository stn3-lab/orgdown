# ADR-0067: By Meaning, When No Word Matched

* **Status**: Superseded by ADR-0347
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`ai/prompts/search-by-meaning-prompt.ts`,
  `features/ai-search/hooks/use-meaning-search.ts`, `pages/JournalPage.tsx`,
  `entities/journal-entry/api/journal-repository.ts`); `F-IA-003`; `ADR-0002` (the index is
  rebuildable, never authoritative), `ADR-0008` (intelligence runs on the user's own agent),
  `ADR-0036` (finding is not writing)

## Context

`F-IA-003` landed in two halves: a substring scan over one rebuildable snapshot, and — when the
user asks — a ranking of those hits by the local agent, including documents one hop away through
tags and links. Its implementation note names what is still missing, and says why it is hard:

> 尚未实现：**不依赖边**的语义检索（压根没有共同标签/链接、只是意思相近的文档——那需要向量或让 agent …

That is the case the product exists for. "Where did I write about spacing things out?" finds
nothing when the note says 「间隔重复」, and there are no tags or links to walk, because the note was
written before the idea had a name.

Retrieval by meaning needs something that can *read*, and this project has a reader the user already
owns: their local agent (`ADR-0008`). What it does not have, and should not build, is an embedding
index — a second derived store that has to be kept in step with the files (`ADR-0002`).

## Decision

### 1. The button appears where the scan has already failed

The search overlay says 「没有找到匹配的记录。」 as it always did, and under it offers one action:
**让 agent 按意思找找看**. Not automatic, and never instead of the scan: a substring scan is free,
instant and offline, and a model call that runs before anyone asked is exactly the "quiet
intelligence" that turns into a bill.

### 2. What is sent is an index, not a set of hits

`JournalRepository.indexDocuments(limit)` returns every document as `{kind, id, title, snippet}` —
what it is called, where it is, and how it opens (whitespace collapsed, 200 characters). The
workspace index is built from the same snapshot the scan uses, so there is nothing new to keep in
step.

The limit is 200 documents, and the page **says how many it read** (「读过工作区里的 N 篇」). A
workspace larger than that is answered from the part that fits, which is honest; a silent partial
answer is not.

### 3. The answer is the ranking's shape, read by the ranking's parser

The prompt asks the same question in a different setting — "which of these is about it" — and
prints the same `n. reason` rows, so `parseRanking` reads both and a model that answers in
prose is ignored rather than obeyed.

One thing differs, and it is the reason this is not the ranking hook with another prompt: **a
document the agent did not mention is not shown.** In the ranking, "not mentioned" means "not
prominent" and the rest follow in scan order; here the candidates are the whole workspace, so
appending them would list everything.

### 4. Nothing is written

The rows are a view: each opens the document it names (by the same key the graph uses, so a note is
a route and an entry is a place in the waterfall). Adoption, rewriting and filing remain the
user's acts through the application's own writers (`ADR-0036`).

## Consequences

* The gap named in `F-IA-003` is closed for the case it described: no shared word, no shared tag,
  no shared link, and the note still turns up — with the agent's one-line reason as the thing that
  makes an unexpected hit make sense.
* The cost model is visible: one button, one model call, and the number of documents that were
  read. A workspace of 2,000 notes does not silently become a 2,000-document prompt.
* An embedding index remains unbuilt, and the answer to "should we?" is now narrower: only if this
  button turns out to be too slow or too coarse, and only as a rebuildable view (`ADR-0002`), never
  as a place the notes live.
* The index is a new thing an agent can be shown. It is deliberately the *least* a reader needs —
  a title and an opening — rather than the whole workspace text.

## Alternatives considered

* **Embeddings and a vector store.** Better recall at scale, and it needs a second derived database
  plus a model to produce vectors; the files would stop being the only thing to keep in step. Worth
  revisiting on evidence, not before.
* **Sending the whole workspace, always.** Expensive, and it puts every note in front of a model
  on every miss; the index and the limit are what keep the act deliberate.
* **Running it automatically after every empty scan.** Turns a missed query into a model call, and
  trains the user to expect an answer that costs money for typing.
* **A keyword expansion step** ("also try these words"). Cheaper, one model call, and it still
  cannot find a note that says the same thing in a way nobody would guess — which is the case this
  is for.
* **Reusing the ranking hook with a different prompt.** Its post-processing appends the candidates
  the agent did not mention, which is right for hits and wrong for an index.

## Compliance

* `apps/web/src/ai/prompts/search-by-meaning-prompt.test.ts` — the query and the whole numbered
  index are sent; the instruction is about meaning (and names synonyms as the point); the answer
  format is the ranking's, "最多 5 条" and "没有" allowed.
* `apps/web/src/pages/JournalPage.ai.test.tsx` — a query that matches nothing still says so and
  offers the button; pressing it sends the index (the prompt contains a document that shares no word
  with the query); the row shows the reason, the agent's name and how many documents were read; the
  entry the agent pointed at is untouched.
* `apps/web/src/entities/journal-entry/api/journal-repository.test.ts` — the index describes what a
  document is called and how it opens (a note's body, not its title line), collapses whitespace,
  cuts a long opening, and honours its limit.
* `pnpm verify` — the whole gate.
