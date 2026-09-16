# ADR-0072: Old Knowledge Is Found by the User's Own Edges

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/old-knowledge/**`,
  `ai/prompts/old-knowledge-prompt.ts`, `pages/NotePage.tsx`),
  `packages/orgdown-fixtures/workspaces/demo`; `F-IA-005` US4, `F-OE-009`;
  `ADR-0002`, `ADR-0008`, `ADR-0036`, `ADR-0068`, `ADR-0070`, `ADR-0071`

## Context

`F-IA-005` US4 is the promise every second brain is sold on: somebody starts
something new — a project, a complaint, a question they have solved before — and
the thing they need is a note they wrote two years ago and have since forgotten.
Its acceptance criteria ask for background retrieval when a new note appears
(AC21), understanding of the new note's intent (AC22), preference for what is
*relevant but long unvisited* (AC23), and — the part most tools stop short of —
a way to **use** the old note from the new one (AC25).

Three of those cannot be honoured as written, for reasons this repository has
already recorded:

* **background retrieval** is an unattended model call (`ADR-0036`, `ADR-0070`
  §4);
* **"long unvisited"** is a question about what the user opened, and there is no
  record of that — the files say what was written (`ADR-0002`);
* **"marked as 经验教训 / 项目总结"** presumes a marking this product does not have.

What it does have is the user's **own edges**: the tags they typed and the
references they pasted. That is already the honest half of
`packages/orgdown-index`'s `findRelated`, which the timeline uses for "related"
entries (`F-IA-005` US1) — scoring a shared tag (3), a shared reference (2) and
a bonus for staleness.

## Decision

### 1. Old means old, and connected means the user connected it

`features/old-knowledge/model/old-knowledge.ts` takes the note being written and
keeps, from everything in the workspace:

* documents that are **two months old or more**, by their own date — an entry's
  day, a note's file time (`ADR-0020`), and nothing at all when a carrier cannot
  say, because "I do not know" is not "long ago";
* documents that share **a tag or a reference** with this note, scored by
  `findRelated` rather than reimplemented;
* never this document, and never one that is **already connected to it** in
  either direction — the rule `ADR-0068` uses for a discovery. Something the note
  already points at is not a thing to be *reminded* of.

Two months against the revisit rules' one (`ADR-0070`): a note from last month is
still part of what the user is doing, while this section is about the work
*before* this one.

### 2. The agent says what connects them; the graph already said why they are here

The candidate list carries the program's reason (`共同标签 #工作 · 久未回顾`), and
the prompt shows it — then forbids handing it back
(「不要复述"有共同标签"」). The only question asked is the one the graph cannot
answer: **which of these does this new piece of work need, and how does it
connect?**

```json
{"useful": [{"id": "<a document that was sent>", "why": "…"}]}
```

Read by the same rule as every other proposal here
(`shared/lib/ai/id-answer.ts`): ids nobody sent are dropped, three at most are
kept, prose proposes nothing, and an agent that finds nothing says so — which is
a real answer, because a shared tag is not a connection.

### 3. The section exists to be used, not read

AC25 is the reason this is not just a fourth list. Every row has **引到正文**,
which writes `[[orgdown://…][title]]` at the end of the note:

* **the end, not the caret**: the caret is wherever the user last typed, and a
  citation is a statement about the whole note;
* **through the ordinary write** (`F-OE-016`), so one `Cmd+Z` takes it back, and
  the link graph sees it the moment it is saved — which is also why the row
  leaves the list: the note now points at it, so there is nothing to remind
  anybody of, and the section says exactly that instead of pretending nothing was
  ever there.

### 4. What is not here

No dismissal (AC26): "don't recommend this in this kind of situation" needs a
store the files cannot rebuild, which `ADR-0070` §3 already refused. No
background run, and no "importance" signal: the app has no record of what was
opened, and inventing one is the fault line this whole feature family sits
behind.

## Consequences

* US4 is answered for what this product can see: old documents the user
  themselves connected, judged by their own agent, and citable with one click.
* The three agent-driven sections of `F-IA-005` now have three distinguishable
  questions, and the note page says which is which: 相关发现 asks *what is about
  the same thing* (no graph, no age), 旧知识 asks *what did I live through that
  this walks into* (the user's edges, old, and citable), and the timeline's
  "related" asks *what is next to what I am reading*.
* The demo workspace gained one June entry (`demo-2026-06-15-a`), because a
  second brain demo with two weeks of history cannot show what a second brain is
  for: nothing in it is old enough for this section, or for 值得重温.
* One more page now reads every document's material (`documentMaterial()` on the
  note page). It is one snapshot read on a page that already reads backlinks,
  references and mentions; a note page with a very large workspace pays for it,
  which is the same price the other two sections pay.

## Alternatives considered

* **Rank by a substring search of the new note's words.** Cheaper, and it is what
  the title of the user story suggests. Rejected: the note that matters is the
  one from the same project, which the user *connected* — by a tag or a link —
  and a word match is exactly the connection they did not make.
* **Push it: analyse a new note in the background (AC21).** Rejected in
  `ADR-0036` and again in `ADR-0070`: a model nobody asked for is a bill and a
  distraction, and "silent" has no reading that means "arrives unasked".
* **Show it only for notes that are themselves new.** AC21's framing, and it
  needs a notion of "new note" the product does not have (a note's file time is
  when it was last *written*, not when it was created). Every note page gets the
  section; the copy says what it is about.
* **Insert the citation at the caret.** Fewer clicks for somebody mid-sentence,
  and unpredictable for everybody else: the caret can be anywhere, including in
  a heading the user did not mean to touch.
* **Let the agent write the citation.** Rejected as in `ADR-0027`: the reference
  is the program's to write, from the document it actually sent.

## Compliance

* `apps/web/src/features/old-knowledge/model/old-knowledge.test.ts` — a shared tag
  and a shared reference both find an old document; a recent one and an unrelated
  one do not; a document the note already cites, or that cites the note, is left
  out; an undated one is left out; the note is never offered to itself; the
  graph's own order is kept and the cap applied.
* `apps/web/src/ai/prompts/old-knowledge-prompt.test.ts` — what is being written
  is shown with the old records and their ages; the envelope and the cap; that
  the graph found the candidates and the agent is judging them; that finding
  nothing is allowed.
* `apps/web/src/pages/NotePage.test.tsx` — the old record that shares a tag is
  shown with the program's reason and its age; a note with no old connections
  says so; the agent's picks are shown with the agent named; 引到正文 writes the
  reference into the note and the section says why the row is gone.
* Run in the running app with a **real local agent** (`pnpm dev` against a local
  `apps/api`): on the demo workspace the note 周回顾 offered the June entry
  「上个项目的收尾复盘 · 92 天前 · 共同标签 #复盘、#方法 · 久未回顾」, the agent picked it
  with 「它收尾时已经定下两条正好能用在周回顾上的做法……」, and 引到正文 wrote the
  reference into the note.
* `pnpm verify` — the whole gate.
