# ADR-0068: A Discovery Is What the Graph Cannot Say

* **Status**: Superseded by ADR-0347
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`pages/NotePage.tsx`, `features/ai-search/hooks/use-meaning-search.ts`,
  `ai/prompts/search-by-meaning-prompt.ts`, `entities/journal-entry/api/journal-repository.ts`);
  `F-IA-005` (US1); `ADR-0026`/`F-OE-009` (the graph), `ADR-0036` (finding is not writing),
  `ADR-0067` (search by meaning)

## Context

`F-IA-005` asks for knowledge discovery: "提示我知识库中其他虽然没有直接双向链接、但内容上高度相关的
笔记". A note page already has three lists — 本文引用, 被引用, 未链接的提及 — and all three are
answers to questions the *text* can answer: what points here, what points back, what names this
title without a link.

The note that matters most is in none of them: the one written before the idea had a name.
`ADR-0067` built the machinery for that question in the search overlay (a workspace index handed to
the user's own agent), and this is the same question asked where a note is read.

## Decision

### 1. A fourth section, and the one thing it must exclude

The note page gains **相关发现**, below the three graph lists. Its rule comes from `F-IA-005` AC4 —
what is already linked is not a discovery — and it is the rule that keeps the section from being a
second copy of the lists above it:

* this note itself is not a discovery;
* every document the graph already connects (references and backlinks, both directions) is filtered
  out before anything is sent;
* what is left is the index of everything else.

### 2. On demand, with a button

AC1 asks for analysis "在后台/超过一定时长之后". This button is the honest first version, for the
reason the same choice was made in the search overlay: a model call that fires while somebody is
reading is the intrusive kind of intelligence, and this project's rule is that unattended work has
to be asked for (`ADR-0008`, `F-IA-002`). The section says what the button does before it is
pressed.

### 3. The question is the note's title and its opening

`MEANING_QUERY_LENGTH` caps what is asked about: the title, then 600 characters of the body, flattened.
A whole long note would be a prompt *about a document* rather than a question about its subject, and
the opening is where a subject is stated.

### 4. The answer is shown where it was asked for, and nothing is written

The rows carry the agent's one-line reason and the document's opening, and each opens the document
(a note is a route, an entry is a place in the timeline). Nothing is written, no link is created,
and no note is moved: adoption stays the user's act through the application's own writers
(`ADR-0036`).

## Consequences

* The page now answers four questions instead of three, and they are different questions: what
  points here, what points back, what names this, and **what is about the same thing**.
* The cost is visible and capped: one button, one model call, at most 200 documents read, and the
  line says how many.
* AC5's "高亮显示关联点" is not implemented: the row shows the document's opening and the agent's
  reason. Highlighting a matched phrase inside a snippet would be a claim about *which words*
  matched, and the whole point here is that the matching was by meaning.
* AC7's feedback ("有帮助 / 不相关") and AC8's ranking inputs (newness, importance) are not
  implemented. They need somewhere to record a judgement, which is a decision about a derived store
  rather than about this section; named here so the feature is not mistaken for finished.

## Alternatives considered

* **Running it automatically when a note is opened.** Cheaper to use, and it spends a model call per
  note opened, which is exactly the bill-by-accident this project avoids.
* **Showing everything the agent saw, ranked.** That is the index, not a discovery; the four or five
  it kept are the answer.
* **Including linked notes with a lower score.** AC4 says no, and the reason is that the lists above
  already hold them — a note that appears twice on one page makes "where is it" a question with two
  answers.
* **Building this on an embedding index.** `ADR-0067` answers the same question the same way; an
  embedding store would be a second thing to keep in step with the files (`ADR-0002`) and is worth
  revisiting only on evidence.
* **Putting it in the sidebar.** The question belongs to the note being read, and the note page is
  where the three other lists already are.

## Compliance

* `apps/web/src/pages/NotePage.test.tsx` — pressing the button sends the workspace index to the
  agent: a document that means the same thing is in the prompt, a document that is already linked
  to **is not** (AC4), and the section shows the reason and the agent's name afterwards.
* `apps/web/src/features/ai-search/hooks/use-meaning-search.ts` and
  `apps/web/src/ai/prompts/search-by-meaning-prompt.ts` carry their own tests, and this section is
  their second caller — the search overlay was the first, which is what made this slice small.
* `pnpm verify` — the whole gate.
