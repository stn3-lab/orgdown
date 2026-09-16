# ADR-0176: An Agent Sees the Notes First

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `B5`; `F-IA-003`)
* **Scope**: `packages/orgdown-index/src/agent-view.ts` (new),
  `apps/web/src/entities/journal-entry/api/journal-repository.ts`
  (`indexDocuments`, `documentsByKeys`), `apps/web/src/pages/{JournalPage,NotePage}.tsx`,
  `apps/web/src/shared/lib/text/search-terms.ts` (moved out of the chat feature);
  `ADR-0008` (the user's own agent does the reading), `ADR-0036` (the program
  proposes), `ADR-0002` (derived on every read), `ADR-0170` (a remembered answer
  is re-resolved), `ADR-0171` (folded comparison)

## Context

"Which of my notes is *about* this, even though it never uses the word" cannot be
answered by a substring, so the workspace index is **shown** to the user's own
agent and the agent picks (`ADR-0008`, `ADR-0036`). The index has a budget — a
workspace does not fit in a prompt — and the budget was applied to the front of
the index, which was assembled as **the entries first and the notes after them**.

So the choice of what the agent sees was accidental, and in the middle of the
range it was wrong:

* a workspace with a handful of documents sent everything, and nothing was
  missing;
* a workspace with more than two hundred **entries** sent two hundred entries and
  **no note at all** — the curated layer, the one somebody deliberately wrote
  down and titled, disappeared from the question exactly when the workspace got
  big enough for the curated layer to matter;
* measured in the packaged application: 210 entries and one note, and the prompt
  the agent received did not contain the note (`no-note 12344`; with the same
  workspace after this decision, `note-sent 12330`).

Nothing in the tests noticed, because a test workspace has five notes; nothing in
a workspace nobody has used for a day noticed either. It was broken in the shape
every real user reaches.

The same cap had a second, quieter cost: a **remembered** answer (`.orgdown/discoveries.json`,
`ADR-0170`) resolved its ids through `indexDocuments()`. An answer that named a
document at the edge of a big workspace lost that row — not because the document
was gone, but because a budget for prompts had been applied to a lookup.

## Decision

### 1. The choice is written down: `agentView`

`packages/orgdown-index/src/agent-view.ts` orders the workspace for a question,
and it is two rules:

* **the notes come first.** They are where "what am I about" lives, they are few
  by construction (a file per title, made on purpose) and the entries are the
  firehose. A budget spent entirely on the last fortnight is a budget spent on
  the least considered writing in the workspace.
* **what the question mentions comes first inside each layer** — the terms the
  caller reduced the question to, matched over folded text (`ADR-0171`), more
  terms first, a term in the title ahead of a term in the body. Everything else
  keeps its own order, so the same workspace and the same question produce the
  same prompt.

It is a **candidate ordering, not a relevance claim** (`ADR-0036`): it decides
what a model may read; the model decides what matters. It is derived on every
read from the documents themselves and keeps nothing (`ADR-0002`), and it cannot
make a document appear or vanish from the workspace — only from one question's
prompt.

### 2. The question travels with the request

`indexDocuments` takes `{ limit, about }` instead of a bare number, and the
callers pass what they are asking about: the search page passes the query, the
note page passes the note's title and opening. `about` is reduced the same way a
question is reduced everywhere else — `searchTermsOf`, which moved from
`features/universal-chat/model/` to `shared/lib/text/` because this is not a chat
rule and two implementations of "what is a question about" would eventually
disagree.

### 3. A lookup is not an offer: `documentsByKeys`

The other half of the cap is a separate question, so it is a separate method:
`documentsByKeys(keys)` fetches the documents a stored answer named, in the order
asked for, with no budget. The note page's remembered 相关发现 resolves through
it, so a row can only be dropped because the document is gone — never because it
was old.

### 4. Not vectors, not yet

The backlog named two shapes for this (`B5`): a vector index, or a **wider
candidate set**. This is the second, deliberately:

* embeddings need a model, and every model in this product is the user's own
  agent (`ADR-0008`) — the bridge has no embedding port, and adding one is a new
  dependency story (which model, where it runs, what happens offline) rather than
  a retrieval tweak;
* the index must stay rebuildable and offline (`ADR-0002`), and a ranked
  candidate set rebuilt from the text on every question satisfies both.

Semantic matching in the *vector* sense is therefore still open, and now has a
place to plug in: `agentView` is where "which documents" is decided.

## Consequences

* **Measured in the packaged application**, and falsified the same way: with the
  old slicing the probe fails — `agent 收到的提示里没有那篇笔记：no-note 12344` —
  and with `agentView` it says `note-sent 12330` and the page shows
  `按意思找到 1 条`. The probe lives in the repository
  (`scripts/agent-view-probe.mjs`): a large workspace is what this is about, and
  one that only lived in `/tmp` would be run by nobody.
* **Two tests fail without the fix**: the index keeps the notes when the entries
  alone fill the budget, and it leads with what the question mentions.
* **A second defect is closed with the same decision**: a remembered answer can no
  longer lose a row to a prompt budget.
* **The chat lost a module and gained nothing**: `searchTermsOf` is in `shared/`
  now, used by the chat's retrieval and by the index's ordering.
* **Named, not hidden**: no vector search; no cross-language matching (a question
  in English does not find a note written in Chinese); **follow-up questions do
  not re-retrieve** (`B5`'s remaining half — the chat reduces the *first*
  question); and the quick switcher and the small pickers still compare literally
  (`ADR-0171`'s named boundary).

## Alternatives considered

* **Raise the cap.** Rejected: it moves the breakage further out and keeps the
  order accidental, which is how the defect was created — and a bigger prompt
  costs the user's own agent real money.
* **Rank by the question's terms only.** Rejected on its own: for a question
  whose words appear nowhere (the whole reason this surface exists), it has
  nothing to rank by and would fall back to `slice` again. The structural half —
  the notes are never pushed out — is what fixes the measured case.
* **Weight by tags and references.** Rejected here: those are edges, and `B5`
  asks for retrieval that does not depend on them.
* **Ask the agent which documents to read, then send those.** Rejected for now:
  it is a second call, and to make it the agent would have to be shown a list —
  the thing being chosen.
* **Give every entry the same snippet budget so more fit.** Rejected: it makes
  the prompt cheaper by making each document less readable, and the agent's
  judgement rests on reading them.

## Compliance

* `packages/orgdown-index/src/agent-view.test.ts` — the notes survive a budget
  that the entries alone fill, the question's terms lead, more terms beat fewer,
  a title beats a body, folded spellings match, the newest leads when nothing was
  asked, and the order is stable.
* `apps/web/src/entities/journal-entry/api/journal-repository.test.ts` — the
  index keeps `note:reading` in a workspace of 210 entries (**fails with the old
  slicing**), leads with the entry that names the question (**fails without the
  terms**), and `documentsByKeys` fetches a named document past the budget.
* `apps/web/src/shared/lib/text/search-terms.test.ts` — moved with the module,
  unchanged.
* `node scripts/agent-view-probe.mjs` — the packaged walk above, including the
  falsification recorded in Consequences.
* `pnpm verify` — the whole gate.
