# ADR-0071: A Theme Is Counted, Then Named

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/emerging-themes/**`, `shared/lib/text/words.ts`,
  `ai/prompts/emerging-themes-prompt.ts`, `pages/InsightsPage.tsx`,
  `entities/journal-entry/api/journal-repository.ts`), `packages/orgdown-core`
  (`org/tags.ts`); `F-IA-005` US2, `F-OE-010`;
  `ADR-0002`, `ADR-0008`, `ADR-0036`, `ADR-0070`

## Context

`F-IA-005` US2 asks for the best thing in that feature's neighbourhood: somebody
keeps writing about the same thing for weeks **without ever giving it a name**,
and wants the application to notice — "即使我自己还未明确给它们打上统一标签". Its
acceptance criteria ask for clustering (AC10), suggested names (AC11),
representative documents (AC12) and, above all, **actions**: accept the name and
tag the documents, ignore it, merge, or drop one document from the theme (AC13).

What an application must not do here is guess. A theme a model invented, written
into somebody's files as a tag, is a label the user never chose on notes they
never marked — and a tag is not a display state: it is text in the file, and
`F-OE-010` gives it a rename-and-merge UI precisely because tags are vocabulary
the user owns.

Two records already bound this. `ADR-0036` and `ADR-0070`: the program states
what it can check, an agent answers only about what it was sent, and nothing is
written without the user's hand on it.

## Decision

### 1. Count first, and say what counting is

The rules (`features/emerging-themes/model/emerging.ts`) are arithmetic:

* look at the documents written in the last **30 days**;
* take the words of each, with the **markup removed first** — a link's target, a
  property drawer's keys, a keyword line, a planning line and a timestamp's
  weekday are things nobody wrote, and a word count that reads them would put
  `:PROPERTIES:` in every entry and make every note a link points at look like a
  theme (`shared/lib/text/words.ts` `proseOf`);
* keep a word only if **several different documents** use it — three, so that one
  afternoon of repetition is not a theme;
* leave out any word that is **already a tag** in the workspace: those have a
  name, which is the one thing this feature is looking for.

The interface shows this half before anything is asked, and says what it is:
「你反复写到「间隔」，4 篇记录里都有它」, with the documents underneath as the
evidence. A count is not a claim about meaning, and the card is written so a
reader can tell the difference.

### 2. Then ask a reader, and only a reader

What is left is a word and the entries that keep returning to it. Whether there
is a *subject* behind the word is exactly what counting cannot answer, so it is
the user's own agent that answers (`ADR-0008`):

```json
{"themes": [{"id": "<the counted word>", "name": "…", "why": "…"}]}
```

The id is the word — the program counted it, so the program can check it — and
the answer is read by the same rule as every other proposal here
(`shared/lib/ai/id-answer.ts`): a word nobody counted is dropped, one is kept
once, at most three are kept, and prose proposes nothing. The prompt says what a
name will become (a tag, written into files), how long it may be, and that the
user's own words are preferred over new synonyms.

### 3. The name is a suggestion until a hand is on it

A named card shows an **editable** name, a checkbox per document, and one button.
The write (`JournalRepository.addTagTo`) is:

* **what the user kept**: the name goes through `tagNameFrom`
  (`packages/orgdown-core`) both when the card is drawn and when the file is
  written, so the input shows exactly what would land;
* **only the documents still ticked**, which is how AC13's "remove a document
  from the theme" is answered without a second feature;
* **one undoable step for the batch**, like a tag rename (`ADR-0016`), because
  accepting a suggestion is one decision;
* **appended where a reader would put it**: an entry's tag goes at the end of its
  first line — the same edit the timeline already makes when one suggested tag is
  accepted — and a note's goes at the end of its body, because a note's first
  line is usually a heading and a tag there would read as a claim about the
  structure.

### 4. What is not here

No merging of themes, and no dismissal list. Merging two themes is renaming and
merging two tags, which the page's tag tools already do (`F-OE-010`); a
"don't show me this again" needs a store the files cannot rebuild, which
`ADR-0070` §3 already refused for cards. There is also no periodic run: the
counting happens when the page is opened, and the model is asked only when the
button is pressed.

## Consequences

* US2 is answered for the half this product can honestly see: a count a reader
  can check, a name the user's own agent suggests, and a batch tag the user
  accepts — with the acceptance being a checkbox list and one undo step.
* One tokenizer now serves questions and documents
  (`shared/lib/text/words.ts`): `search-terms.ts` became a three-line caller of
  it, so a word the chat recognises is a word the theme rules count.
* A tag name has one definition (`orgdown-core`'s `tagNameFrom`), used by both
  the write and the card.
* `documentMaterial()` (the repository method `ADR-0070` added) gained the
  document's own text and now serves both features, so the page reads the
  workspace once for both sections.
* The counting is crude by design and the record should not pretend otherwise: a
  language without spaces is cut into two-character pieces, there is no
  stemming, and a word appearing in three documents can still be a coincidence.
  That is what the second half is for, and what a user is told to expect.
* Naming a theme is what removes it from the list: the word is now a tag, and a
  tag is the one thing these rules leave out. The card the user just acted on
  stays where it is, with its confirmation, because something vanishing under a
  pointer is a different feeling from something being done — but asking again
  will not offer it.

## Alternatives considered

* **Let the agent read the whole workspace and name the themes.** Rejected as in
  `ADR-0038`: expensive, unrepeatable, and it asks a model to do the part that
  arithmetic does more cheaply and more checkably.
* **Cluster by co-occurrence (terms that appear *together*) rather than by
  document frequency.** Closer to AC10's wording, and a bigger change than the
  question needs: the agent is already the thing that decides whether a word is
  a subject, and it sees the documents.
* **A segmenter (or a bundled dictionary) for Chinese.** The honest version of
  "where the words are"; it is a dependency, a size, and a maintenance question,
  and what it would buy is a better *candidate* list, not a different decision
  (`ADR-0002`: add dependencies where the file format needs them, not where a
  heuristic is good enough and is documented as one).
* **Write the tag as soon as the agent names it.** Rejected: `ADR-0036`'s rule
  and the product's whole idea of a vocabulary the user owns.
* **Remember dismissed themes.** Rejected for the reason in §4 — a store the
  files cannot explain.
* **Rename a heading's Org tag list (`:tag:`) instead of appending `#tag`.**
  Org's native spelling, and a structural edit to a headline we did not write;
  the application's own spelling is `#tag` and it reads both, so the file stays
  legible to Emacs either way.

## Compliance

* `apps/web/src/shared/lib/text/words.test.ts` — whole words apart from fillers,
  the run and its two-character pieces, markup as separators, nothing out of
  punctuation, and `proseOf` dropping a link's target, a drawer's keys, a
  keyword line, a planning line, a timestamp and a bare URL.
* `apps/web/src/features/emerging-themes/model/emerging.test.ts` — the word and
  its documents; a named word left out; several documents required; the window
  respected; an undated document left out; strongest first.
* `apps/web/src/features/emerging-themes/model/theme-proposals.test.ts` — ids that
  were not counted are dropped, names are normalised the way the write does
  them, a name that is nothing is dropped, prose proposes nothing, one of each
  word and no more than the cap.
* `apps/web/src/ai/prompts/emerging-themes-prompt.test.ts` — the word, the count
  and the evidence; the envelope and the cap; that a name becomes a tag and what
  a tag may look like; that counting is not understanding.
* `apps/web/src/pages/InsightsPage.test.tsx` — the count is shown before anyone is
  asked; a word already used as a tag is not offered; keeping the agent's name
  writes the tag into the files and says so; and a month that says nothing says
  nothing.
* `apps/web/src/entities/journal-entry/api/journal-repository.test.ts` —
  `addTagTo` writes an entry's tag on its first line and a note's at the end of
  its body, one file per bucket, one undo step for the batch, and refuses a name
  made of punctuation.
* `packages/orgdown-core/src/org/tags.test.ts` — `tagNameFrom`: the spelling comes
  off, a space becomes a dash, punctuation is refused, and a name too long to be
  a tag is cut.
* Run in the running app with a **real local agent** (`pnpm dev` against a local
  `apps/api`): on the `demo` workspace the rules offered 「间隔」/「每周」/「模板」
  (three and four documents each), the agent named them 间隔重复 / 每周复盘 /
  写进模板 with a sentence each, and pressing 打上标签 on the first wrote
  `#间隔重复` onto four records — the card reporting 「已给 4 条记录打上 #间隔重复
  （可一次撤销）」. A prompt can be wrong in a way tests cannot see, and the same
  run is what caught the first version counting `orgdown://note/…` targets and
  `:PROPERTIES:` keys as words.
* `pnpm verify` — the whole gate.
