# ADR-0102: A Sentence Becomes a Query

* **Status**: Superseded by ADR-0347
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`ai/prompts/query-from-sentence-prompt.ts`,
  `features/ai-search/model/parse-query-suggestion.ts`,
  `features/ai-search/hooks/use-query-from-sentence.ts`, `pages/JournalPage.tsx`); `F-IA-003` AC2;
  `ADR-0008` (agents are the user's own), `ADR-0036` (the index is read, never written),
  `ADR-0067` (by meaning, when no word matched), `ADR-0074` (a suggestion is a proposal)

## Context

This application has a query language — `tag:`, `todo:`, `due:`, `after:`, `before:`, `in:`,
`has:`, `title:`, `path:`, `link:`, `prop:`, `or` (`F-OE-014`), and a reader who has never seen
it. `F-IA-003` AC2 asks for the obvious bridge: **say it in words, get the filters**.

The shape of the answer was not in doubt — the application already has a parser, and it already
has an agent bridge (`ADR-0008`). What needed deciding is how much of the result to trust.

## Decision

### 1. The agent writes the application's own syntax, not a new one

`queryFromSentencePrompt` gives the agent the field list, the closed value sets
(`todo:open|done|none`, `due:overdue|today|week|none`, …), today's date, and the rule that a
relative expression ("上周", "昨天") must be turned into concrete dates itself. The answer is one
line of **that** syntax — not JSON, not a new mini-language — because the reader is going to see
it, and what they see has to be the thing that runs.

The prompt also gives it a way out: 无法 when the sentence is not about finding notes.

### 2. The answer is validated with the real parser

`querySuggestionFrom` turns the answer down unless it parses into **at least one filter** and every
filter is one the application accepts: closed value sets are checked against `FIELD_VALUES`, and a
date filter must be `YYYY-MM-DD`. Two failures are the reason:

* `parseQuery` never fails — a typo comes back as a plain phrase, which is *nothing more than what
  the reader already had*;
* `todo:whatever` would run and match nothing, and "no results" is a lie compared to "we did not
  understand you".

### 3. It is shown, not run

The filters appear as text beside the sentence, with 「按这个找」 and 「不用了」. The reader sees
what their sentence became, can edit it in the box (it is the same text the box holds), and can
keep it as a view. Nothing is searched by the answer alone — the same rule the tag groups and the
revisit suggestions follow (`ADR-0074`, `ADR-0087`).

### 4. When it is turned down, the surface says what the agent wrote

「agent 写的是「…」，不是这个应用认识的筛选，没有采用。」 — "we did not understand the model" is
a dead end; the raw answer is something a person can act on, and it is what makes the message
useful when the prompt eventually needs tightening.

## Consequences

* A reader can ask in their own words and get filters they can read, edit, save as a view, or
  throw away. The language stays the application's, so nothing new has to be learned to *correct*
  it.
* Measured live, with the machine's own **codex** through the local bridge
  (`docs/guides/ui-probes.md`, the `demo` dataset): 「最近关于读书的记录」 became
  `after:2026-09-08 读书`, and pressing 「按这个找」 found **2 条**; 「上个月我记了哪些关于读书的
  东西」 became `after:2026-08-01 before:2026-09-01 读书` (and honestly found 0 in a demo with no
  August entries). A third sentence came back with something the parser does not accept, the run
  was refused, and the surface showed what the agent had written.
* The prompt and the grammar can drift: the field list is written out in `query-from-sentence-prompt.ts`
  and enforced by `parseQuery`. The validator is what makes that safe — a field the prompt forgot is
  refused rather than silently searched as a word — and the header comment says the two must move
  together.
* Still open, and named: **spelling tolerance** (AC5's first half — nobody has asked for it yet),
  parsing a sentence that mixes several intentions ("上周读书的**待办**" works, "把上周读书的待办
  和这周的复盘一起看" does not), and remembering a translation the reader corrected.
* **The bridge has to be running**: with only the web dev server up, the agent routes answer 500 and
  the surface says so. `pnpm --filter @orgdown/api dev` (or `start`) is the other half of the app.
* `pnpm verify` remains the gate.

## Alternatives considered

* **A JSON answer the application renders.** Two grammars for one idea, and the reader would then be
  reading a *summary* of the query rather than the query.
* **Run it without showing it.** The reader loses the ability to correct a mistranslation, and a
  search they did not write is a search they cannot trust.
* **Accept an answer with no filters** (a plain phrase). That is exactly what the box already holds;
  accepting it would look like the feature did something.
* **Repair the answer here** (drop a bad filter, fix a date). Silently changing what the model said
  is how a reader learns the wrong grammar; refusing and showing it is how they learn the right one.
* **A provider API with structured outputs.** Not this application's posture: the agent is the
  reader's own (`ADR-0008`), and the bridge already exists.

## Compliance

* `apps/web/src/features/ai-search/model/parse-query-suggestion.test.ts` — a translation with
  filters is kept; wrapping fences, bullets and extra lines are stripped; 无法, an empty answer and
  a phrase with no filters are refused; a closed-set value the field does not accept is refused; a
  date filter that is not a date is refused; a query mixing filters with the reader's own words is
  kept.
* Measured in the running application with a live agent: the three sentences above, with the middle
  one applied and finding 2 records. Screenshot of the suggestion line.
* `pnpm verify` — the whole gate.
