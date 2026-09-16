# ADR-0177: A Follow-up Searches for Itself

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `B5`; `F-IA-003`)
* **Scope**: `apps/web/src/features/ai-search/hooks/use-workspace-answer.ts`,
  `apps/web/src/features/ai-search/model/follow-up-material.ts` (new),
  `apps/web/src/features/ai-search/components/WorkspaceAnswerCard.tsx`,
  `apps/web/src/features/universal-chat/hooks/use-chat-ask.ts`;
  `ADR-0067` (the answer is built from what the search found), `ADR-0008` (the
  user's own agent), `ADR-0036` (the program proposes), `ADR-0027` (what was sent
  is what is listed)

## Context

The answer card is a conversation: ask a question, then 「继续问」. The follow-up
was answered from **the material the first question retrieved**, and the comment
said why: *"a follow-up like 那第二点呢 has nothing to search with anyway."*

That is true of the example and false of the surface. A conversation about a
workspace moves on — 「那装修清单呢？」, 「那技术调研报告呢？」, 「上周说的那件事呢？」
— and every one of those is a question the first retrieval never answered. The
backlog called it: `B5`'s "追问时重新检索（材料固定为首次检索结果）".

Measuring the assumption also corrected it. 「那第二点呢」 does **not** have
nothing to search with: `searchTermsOf` reduces it to 「第二」「二点」, which are
ordinary words that could match anything. So "a follow-up that names something,
versus one that does not" cannot be decided by whether a search returns terms —
which is why the rule below bounds the search instead of trying to detect intent.

Measured in the packaged application, on a copy of the demo workspace: the first
question 「读书」 is answered from three documents (`间隔重复`, `顺手记一句`,
`读完了那一章`); the follow-up 「那技术调研报告呢？」 was answered from those same
three, and the note it names was never sent.

## Decision

### 1. A follow-up searches when the material was *found*, not handed over

`useWorkspaceAnswer` takes an optional `retrieve`, and `ask` records where its
material came from:

* **`found`** — the program retrieved it for that question (the dock does this
  when nothing is attached). A follow-up may search.
* **`given`** — the caller brought it: the results of the query on screen, or
  material the user **attached**. A follow-up does not search.

The second half is the point of the split. Attached material is what the user
asked about; a follow-up that went looking for its own documents could drop them
out of the prompt over a word that happens to appear somewhere else, which would
make the deliberate flow ("ask about these two documents") unusable.

The journal's search box passes no retriever at all, and neither does a
conversation restored from disk: an answer there belongs to the query that found
it, and a stored turn does not say whether the program found its material
(`ADR-0040`). Both keep what they have, which is what they did before.

### 2. What it finds leads, and may not take more than half the budget

`followUpMaterial(found, previous, limit)`:

1. the follow-up's own finds come **first**, because the question being answered
   now is the follow-up's;
2. **at most half** of the prompt's budget may be theirs; the material the
   conversation already had follows, in its own order;
3. one row per document (identity is the reference, or the day plus the label for
   material that has none), and the whole list is capped at
   `MAX_ANSWER_SOURCES`.

Rule 2 is what makes rule 1 safe. Without it, 「那第二点呢」's search for 「第二」
would let a document that merely shares a word push the answer's own material out
of the prompt. Half is the largest share that leaves the conversation
recognisable in its own turn.

Rule 3 is not tidiness: the prompt numbers the list, and the card lists the
numbering. A turn that listed twelve while the prompt numbered eight would make
every citation past the eighth point at nothing (`ADR-0027`).

### 3. The card says that the material changed

The sources are listed under the newest answer, and when a question brought in
documents the previous turn did not have, one line says so:
`这一问又找了 2 篇，材料共 5 篇。`

It is **derived**, not stored: `sourcesNewToTurn(previous.sources, latest.sources)`
compares two lists that are already on screen. An answer that cited a document
the reader never agreed to send, with no sign that the material moved, would be
the interface hiding its own work.

## Consequences

* **Measured in the packaged application**: the first question's material is
  `[1] 间隔重复 / [2] 顺手记一句 / [3] 读完了那一章`; after the follow-up the agent's
  prompt contains the named note's **body** and the card says
  `这一问又找了 2 篇，材料共 5 篇。` The probe is in the repository
  (`scripts/follow-up-probe.mjs`). Run against the old behaviour it fails —
  `no-note-body | no-note-body` — which is the shape of the defect.
* **A probe bug worth recording**: the first version of that probe checked for the
  note's *title* in the prompt, and the follow-up's question contains that title,
  so it passed against the unfixed build. It checks a line of the note's body now.
  A probe whose judgement is implied by the input is not a probe.
* **Four hook tests and three model tests** pin the rule, and the ones that matter
  fail without it: the search never running (`expected "spy" to be called with
  [ '那技术调研报告呢？' ]`), and the cap being removed (`expected […4 rows…] to have
  a length of 5 but got 8`).
* **Named, not hidden**: a follow-up does not search when the material was
  attached; a conversation restored from disk does not search either (the flag is
  not persisted, and the conservative reading costs one question); the search box
  still keeps the query's material by design; and a follow-up that finds nothing
  changes nothing — the merge keeps the conversation.

## Alternatives considered

* **Always re-retrieve on a follow-up.** Rejected: it rewrites a conversation the
  user built by attaching documents, and it can push the material the answer was
  about out of a budget that is usually full.
* **Append what is new to the material.** Rejected: the first question's retrieval
  fills the budget, so an append is a search whose results are always dropped —
  the same freeze, with extra work.
* **Search only when the follow-up has no terms** (the reading the old comment
  implied). Rejected on measurement: 「那第二点呢」 has terms, and 「装修清单」 — the
  case worth supporting — also has them. The two are not distinguishable this way.
* **Require a term of some minimum length or a rare word.** Rejected: it is a
  guessing game in the tokenizer's vocabulary, and the failure it prevents is
  already bounded by the half-budget rule.
* **Let the agent ask for more material** (a second round trip: "I need
  documents about X"). Rejected for now: two model calls for a follow-up, and the
  user is waiting on both.
* **Search the follow-up together with the original question.** Rejected: the
  original question's terms would lead the list and drown the subject the
  follow-up actually names.

## Compliance

* `apps/web/src/features/ai-search/hooks/use-workspace-answer.test.ts` — the
  follow-up searches and leads with what it found, keeps the conversation when it
  half-remembers, does not search over handed-over material, does not search with
  no retriever, does not search when the follow-up only asks, and numbers no more
  documents than the prompt has room for.
* `apps/web/src/features/ai-search/model/follow-up-material.test.ts` — the merge:
  finds lead, one row per document, the cap holds, the search may not take more
  than half, and the "new to this turn" comparison.
* `apps/web/src/features/ai-search/components/WorkspaceAnswerCard.test.tsx` — the
  line appears when the material grew, and not otherwise.
* `node scripts/follow-up-probe.mjs` — the packaged walk in Consequences,
  including the falsification.
* `pnpm verify` — the whole gate.
