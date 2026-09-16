# ADR-0038: An Agent May Point at Material, the Program Fetches It

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`ai/prompts/suggest-related-prompt.ts`,
  `features/universal-chat`), `F-IA-005`, `ADR-0008`, `ADR-0026`, `ADR-0027`,
  `ADR-0036`

## Context

The product model's Stage B ends with a sentence about writing: an output should
be able to say where it came from, and the agent should be able to **bring
material up while the user is writing**. The first half was nearly true — the chat
had grown a verb that turns material into a note (`写：…`) — and the second half
did not exist at all.

What was there:

* the chat's context chips: the material a page offers, which the user can read
  and remove, and which is exactly what gets sent (`ADR-0026`);
* a search engine and a term reducer, so a question can find documents
  (`F-IA-003`);
* `ADR-0036`'s pattern for taking a suggestion from a model: the program sends a
  list with ids, the model answers with ids, and the program keeps only the ones
  it recognises.

What was missing is the middle: **search is literal, and "related" is not.** A
note written six weeks ago about the same idea does not always repeat a word.

## Decision

### 1. The search makes the shortlist; the agent chooses from it

`suggestRelatedPrompt` is given the material on screen and up to twelve documents
the workspace search already found, each with its id, its label and an excerpt.
It answers with one thing only:

```json
{"related": [{"id": "…", "why": "…"}]}
```

The agent never sees the workspace: it sees a shortlist, and it can only name
something on it. An id the program did not send is dropped, and the documents
themselves are taken from what the program sent — never from the answer
(`ADR-0027`, `ADR-0036`). So a model cannot invent a document, and cannot make
the application read one it was not given.

### 2. The answer is offered, not attached

Suggestions appear under the chips with a reason and two actions: **open it**, or
**加进上下文**. Only the second one makes it material, and then it is a chip like
any other — visible, removable, and the thing the next question or draft is sent.
A suggestion the user ignored was never read by anything, which is what keeps
"bring material up" from meaning "quietly widen what the agent can see".

It is also **asked for**: a button, never a background job. Unattended
intelligence is the thing this product keeps refusing (`F-IA-002`'s rule about
tags, `ADR-0036`'s about groups), and here the cost of not asking would be the
user's own agent budget spent on material nobody wanted.

### 3. Brought material belongs to the page it was brought for

Walking to another page drops it, exactly as a page's declaration drops
(`ADR-0026`). The chips are the contract, and a chip that outlived its page would
be a chip describing something no longer on screen.

### 4. One writer for the trail

While implementing this, the audit that the rule deserves turned up a breach:
three paths write a document out of material — the note built from a selection
(`F-IA-007`), the answer kept as a note (`F-IA-003`), and the chat's draft — and
the third wrote none. A note drafted from material said nothing about where it
came from, which is the one claim Stage B makes about every note.

`withSources` in `shared/lib/org/note-sources.ts` is now the only place the
section is written, all three call it, and a body that already carries a section
keeps it rather than gaining a second one.

## Consequences

* "Related" now costs one search and one agent call, both bounded: twelve
  candidates in, five suggestions out, excerpts capped. It is cheap enough to be
  a button and not cheap enough to be automatic.
* The material an agent suggests is always material the user can open, because a
  reference that cannot be resolved is not a candidate in the first place.
* The three write paths share one implementation of the trail, so the next path
  that keeps a document has one function to call and one test to satisfy.
* The agent's `why` is shown as it wrote it and is not parsed for meaning: it is a
  caption for a decision the user makes, not an input to one.
* What this does **not** do is rank: if the search's shortlist is wrong, the
  answer can only be wrong within it. Widening that is a search problem
  (`F-IA-003`), and it is deliberately not solved by sending the workspace.

## Alternatives considered

* **Send the workspace's index and let the agent find things itself.** Rejected:
  it makes the prompt unbounded, makes the answer unverifiable, and turns "bring
  up material" into "read my whole second brain" — the opposite of the chips'
  promise.
* **Attach the suggestions automatically, showing them as chips afterwards.**
  Rejected: chips that appear on their own make the chip row a record of what the
  agent did rather than of what the user chose, and the next question would be
  sent material nobody agreed to.
* **Ask the agent for search terms and search again.** Considered and dropped for
  now: it is a second round trip for a slightly better shortlist, and the term
  reducer already handles the case it was built for (a question is a sentence,
  the search matches phrases). Worth revisiting if the shortlist turns out to be
  the bottleneck in use.
* **Run it in the background while the user types.** Rejected: the user's agent
  budget is theirs, and a panel that changes under a cursor while somebody is
  writing is the opposite of quiet.

## Compliance

* `apps/web/src/ai/prompts/suggest-related-prompt.ts` — the prompt, its caps and
  its header comment.
* `apps/web/src/features/universal-chat/model/related-suggestions.ts` —
  `parseRelatedSuggestions`, which drops anything that was not sent.
* `apps/web/src/features/universal-chat/hooks/use-related-material.ts` — the
  shortlist, the call, and the material resolved from what was sent.
* `apps/web/src/features/universal-chat/components/ChatPanel.tsx` — 「找相关材料」,
  the suggestions, and the chip that only exists once the user keeps one.
* `apps/web/src/shared/lib/org/note-sources.ts` — `withSources`, the single
  writer of a document's trail.
