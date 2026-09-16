# ADR-0073: A Gap Is a Shape Your Other Notes Have

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/content-gaps/**`,
  `ai/prompts/content-gaps-prompt.ts`, `pages/NotePage.tsx`),
  `packages/orgdown-fixtures/workspaces/demo`; `F-IA-005` US3;
  `ADR-0002`, `ADR-0008`, `ADR-0036`, `ADR-0071`, `ADR-0072`

## Context

`F-IA-005` US3 is the one user story in that feature which is not about finding
something that exists: a person is building a series, a framework, an outline,
and wants to be told **what is not there yet** (AC17). Its acceptance criteria
ask the application to compare the current structure with *"the general knowledge
graph's related domain structure **or the user's own existing mature
structures**"* (AC16), and to answer with specific, actionable suggestions
(AC18, AC20).

The first half of that sentence is not available here and will not be: there is
no general knowledge graph in this product, no cloud to ask, and no bundled
domain model — a workspace is the whole world (`ADR-0002`). What *is* available
is the second half, and it is the better half anyway: the structures the user
themselves has already built, on the same subject, in their own words.

## Decision

### 1. The comparison is with the user's own other writing

`features/content-gaps/model/content-gaps.ts`:

* this note's **siblings** are the documents that share a **tag** with it. That
  is the only definition of "the same subject" the workspace has, it is the one
  the user made, and it is the same grouping the other two halves of this feature
  lean on;
* a **gap** is a **heading** that at least **two** siblings have and this note
  does not. Two, not three: one document having a section is one person's way of
  writing, two is a shape the subject seems to have;
* each gap carries its evidence — **which** siblings have the section, and what
  they wrote under it (the first few lines, read out of that section with
  `subtreeAt`). The heading alone cannot say what the section is *for*, and the
  program is not allowed to guess.

The section draws itself **only when the rule found something**: a note with no
siblings, or one whose siblings agree with it, gets no invitation and no empty
box. When the agent has answered and found nothing, the answer is shown
(「它比了一遍，觉得这些小节你这篇不需要。」) — a section that vanished after a
question was asked would read as a bug.

### 2. The program says what is missing; the agent says whether it matters

A comparison of structures cannot tell a gap from a decision: leaving out a
section is often the point. So the agent is asked exactly that, and to phrase the
section as something **usable**:

```json
{"gaps": [{"id": "<a heading that was sent>", "topic": "…", "why": "…"}]}
```

`topic` is not a description of the gap, it is **the text that will be written**:
it becomes the new heading, or the task line. The prompt says so, and asks for
something specific and doable (「每一步的验收方式」, not 「补充市场分析」), which is
AC20 moved from a wish into the shape of the answer. Ids nobody sent are dropped,
three at most are kept, and a topic that normalises to nothing (or a gap with no
topic) is not a suggestion at all.

### 3. Two ways to act, because a gap can be work or writing

Each row has **加一节** and **记成待办**, both of which append one line to the
note through the ordinary undoable edit (`F-OE-016`):

* `* <topic>` — "I will write this", which is what a heading with nothing under
  it means in a file;
* `- [ ] <topic>` — "this is a thing to do", which the task list already reads,
  because a note's open checkboxes are part of the whole workspace's tasks.

AC19 also mentions "quickly create a new note to fill the gap". That is not here:
a new document is a decision about a title and a place, and the application
already has an ordinary way to make one. Adding a section to the note in hand is
the smaller, more reversible version of the same intent.

## Consequences

* US3 is answered for what this product can see: the shape the user's own writing
  on this subject has, and the sections this note does not. `F-IA-005`'s five
  user stories now each have a working half.
* The note page has four agent-driven sections now. Three of them
  (相关发现, 旧知识, 可能缺的一节) are on the writing surface; the gap section is
  the only one that is **absent unless it has something to say**, which is the
  shape to reach for if a fifth appears.
* The demo workspace gained a third note (`开始之前`) and two headings were
  renamed so that it has a subject with a shape: a workspace whose notes share
  nothing cannot show a comparison, which is the same reason `demo-2026-06-15-a`
  exists for the revisit rules.
* The rule is silent on "logical discontinuities" (AC17's second half): a missing
  heading is a structure the user can check, while "this argument does not
  follow" is a reading of the prose. That half is left to the agent's `why`, and
  the record says so rather than pretending the rule covers it.

## Alternatives considered

* **A general domain knowledge graph.** The first half of AC16 in the letter and
  a cloud dependency in practice (`ADR-0002`). It also answers a worse question:
  "what do people usually write about this" instead of "what do *you* usually
  write about this".
* **Compare headings regardless of tags.** Cheaper, and it produces gaps from
  documents about other subjects — a diet note telling a code review what it
  lacks.
* **One sibling is enough.** Then one document's idiosyncratic section becomes a
  claim about the subject, and the section fills with noise.
* **The agent reads both documents and lists anything it thinks is missing.**
  Seeing both documents is the valuable part, and the reason the evidence is
  attached; what it must not do is invent the gap, because a suggestion about a
  section none of the user's other notes has is a claim the program cannot check.
* **Insert the section at a chosen position** (after the heading it belongs
  under). Better placement, and it needs a picker; appending is what "add this to
  the end and I will move it" means, and moving it is ordinary editing.
* **Dismiss a gap permanently (AC19's "ignore").** Rejected as everywhere else in
  this feature family: state the files cannot rebuild (`ADR-0070` §3).

## Compliance

* `apps/web/src/features/content-gaps/model/content-gaps.test.ts` — a section two
  siblings share is found with what they wrote under it; one sibling is not
  enough; a section this note has is not a gap; only documents grouped together
  by a tag are compared; a note with no tag has nothing to compare with; the
  best-supported gap comes first and the cap holds.
* `apps/web/src/ai/prompts/content-gaps-prompt.test.ts` — the note, its own
  headings and the evidence per gap; the envelope, the cap and the topic's length;
  that the topic becomes a heading or a task and is written to be usable; that
  the program only compared structure and the agent must not repeat it; that
  filling nothing is allowed; that a note with no headings says so.
* `apps/web/src/pages/NotePage.test.tsx` — the shared section is named with its
  evidence and cannot be written before the agent has spoken; a note with no
  siblings draws nothing at all; the agent's own phrasing appears and 加一节 puts
  `* <topic>` in the file; 记成待办 puts `- [ ] <topic>`; a topic the agent never
  named disappears.
* Run in the running app with a **real local agent** (`pnpm dev` against a local
  `apps/api`) on the demo workspace: the note 间隔重复 was shown 「你别的 2 篇里有
  「检查清单」」 with both siblings' sections quoted, the agent phrased it
  「每次复习具体做哪几步」 with the reason 「这篇只交代了间隔怎么定、下次日期让 Org 算，
  却没写复习那一天坐下来先做什么」, and 加一节 wrote it. In an earlier run of the same
  probe the agent judged the same kind of candidate unnecessary and the section
  said so — both answers are real, which is the point of asking.
* `pnpm verify` — the whole gate.
