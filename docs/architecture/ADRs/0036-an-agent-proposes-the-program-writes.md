# ADR-0036: An Agent Proposes, the Program Writes

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`ai/prompts/propose-groups-prompt.ts`, `features/review`, `pages/ReviewPage`), `features/ai-assist`, `ADR-0008`, `ADR-0027`, `F-IA-001`, `F-CI-001` US4

## Context

The product model's sixth decision is that promotion is offered **twice**: the
user can always do it by hand, and an agent may *propose* it — "these seven look
like one thing, shall I make a note?" — with the user deciding. `ADR-0035` built
the surface such a proposal needs (the review, and the records nothing has come
of). This record is the proposal itself.

Two rules already existed and both bear on it:

* `ADR-0008`: intelligence runs through the **user's own local agent**, not a
  model we call;
* `ADR-0027`: the **sources of an output are written by the program**, never by
  the model — a note cannot cite an id it invented.

What was missing is the shape of an answer that is an *offer* rather than a
document: something the interface can check, show, and let the user accept or
throw away.

## Decision

### 1. The answer is JSON the program checks, not prose it trusts

`proposeGroupsPrompt` sends the unused records with their ids and asks for
exactly one thing:

```json
{"groups": [{"ids": ["…"], "title": "…", "reason": "…"}]}
```

`parseProposedGroups` then treats that as data (`features/review/model/proposed-groups.ts`):

* an id that was **not sent** is dropped — a suggestion the user cannot act on is
  worse than none, and a row pointing at nothing is a broken link;
* a group of **one** is dropped: there is nothing to bring together, and the row
  itself already offers promotion;
* at most five groups, and a title or reason longer than a line is cut;
* an answer that is prose, or JSON of the wrong shape, proposes **nothing** — the
  page says "it did not see anything", which is an honest answer and a common
  one.

### 2. Nothing the agent says becomes a file by itself

The suggestion is shown as a card: the title it proposed, its reason, and the
records it would bring together. Acting on it opens the **same consolidation
dialog** the timeline's selection bar uses (`F-IA-007`), which asks the agent for
the document, shows it, and writes only when the user keeps it — with sources
composed by the program from the records that were actually sent (`ADR-0027`).

So the agent never writes: it proposes a grouping, and later it drafts a
document, and a person is between those two steps and the file.

### 3. The cost of being wrong is one click

"不是一件事" throws a suggestion away without a trace, and the review is
unharmed: nothing was written, no state was kept, and asking again is a button.
That is what makes it safe to let an agent look at somebody's notebook at all.

## Consequences

* The loop the product model describes is closed: captures land in the timeline,
nothing has to be emptied, and the review both says what nothing has come of and
offers a way to act on it — by hand, or on a suggestion.
* An agent that is not installed, not running, or plain wrong costs the user
nothing: `ai.error` says what to do about the first two, and a bad suggestion
shows as a card that can be dismissed.
* The prompt is capped (`MAX_PROPOSED_RECORDS`, 40) because reviewing somebody's
whole journal is not a suggestion, it is a summary of a life.
* A suggestion that a user accepts **makes its records used**, since the note
cites them (`ADR-0035` defines "used" by being pointed at or carrying work), so
the list shrinks for the honest reason.

## Alternatives considered

* **Let the agent write the note directly.** Rejected twice over: it breaks
  `ADR-0008`'s boundary (the agent answers, the application writes) and `ADR-0027`
  (the sources are the program's to write, so a document the model composed
  cannot be trusted to cite what it read).
* **Let the agent return prose and parse the titles out of it.** Rejected: a
  reader that guesses at structure turns a model's formatting accident into a
  broken reference.
* **Propose silently and show a badge.** Rejected: unattended intelligence has to
  be asked for (`F-IA-002`'s rule about suggesting tags), and a review is a place
  a person chooses to stand in.
* **Auto-accept groups above some confidence.** Rejected: there is no confidence
  worth acting on without a person, and the cost of asking is one click.

## Compliance

* `apps/web/src/ai/prompts/propose-groups-prompt.ts` — the prompt, its caps and
  its header comment.
* `apps/web/src/features/review/model/proposed-groups.ts` — `parseProposedGroups`.
* `apps/web/src/pages/ReviewPage.tsx` — 「让它提一提」, the suggestion cards, and
  the consolidation dialog they lead to.
* `docs/product/zh-cn/product-model.md` — decision 6, now implemented for
  promotion.
