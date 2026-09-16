# ADR-0202: A Smaller Number Is a Smaller Request

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the boundary `ADR-0201` recorded in its own
  "Named, not hidden": "a reduced number still asks the agent for its own
  maximum")
* **Scope**: `apps/web/src/ai/prompts/{revisit,old-knowledge,content-gaps,emerging-themes}-prompt.ts`,
  `apps/web/src/ai/prompts/pick-limit.ts`,
  `apps/web/src/features/{insights,old-knowledge,content-gaps,emerging-themes}`,
  `scripts/insight-limit-probe.mjs`; `ADR-0201` (the number), `ADR-0036` (the
  user pays for the call), `ADR-0074` (the verdicts)

## Context

`ADR-0201` gave the reader a number per kind of suggestion, and applied it where
the list is built. The four prompts that ask the user's own agent were left
alone, so asking for **one** revisit pick still sent a request whose own
instructions said "at most five" — the panel got smaller and the question did
not. The question is the part with a price on it (`ADR-0036`), so a setting that
only shrinks the answer is a setting that charges the user for the part they
tried to turn down.

There is also a consistency problem underneath it: the sentence the agent reads
("at most N") and the number of rows the application keeps from the answer were
two different constants in two files. They agreed by habit.

## Decision

### 1. The prompt is told the number

Each of the four picking prompts takes `limit` as an optional input and writes it
into its own instructions, so the request says what the reader asked for:

```ts
revisitPrompt.build({ today, candidates, limit: 1 });
// → "…3. 最多 1 条，按「现在最值得看」从高到低。"
```

No `limit` means the ceiling that prompt always had, which is what a caller
outside the settings (a test, a fixture) still gets.

### 2. The same number reads the answer

`parseRevisitPicks`, `parseThemeProposals` and the two `readIdAnswer` call sites
now take that same number. One number, two uses — the sentence the agent reads
and the rows the interface keeps — because a request that says one and a list
that shows five is a difference nobody notices until they read the bill.

### 3. One clamp, in one place

`clampPickLimit` keeps a number inside 1…12: a hand-edited settings file cannot
ask for zero (a kind at zero does not ask at all, `ADR-0201`) or for a hundred.
It lives in `ai/prompts/pick-limit.ts` rather than in each prompt, for the reason
`ADR-0179` and `ADR-0118` both record: two copies of one rule drift, and this is
a rule four prompts share.

The **candidate** budgets are untouched: how many documents are sent is what the
program decides it can afford to describe, and it is not the same question as how
many the reader wants back.

## Consequences

* A reader who turns a kind down to one pays for a question about one. A kind set
  to zero still asks nothing at all (`ADR-0201`); this closes the gap between the
  two.
* The number in the prompt and the number of rows on screen come from one value,
  so they cannot disagree.
* The two prompts that were never part of the insight budget (search by meaning,
  the workspace answer) are unchanged: they are not suggestion lists with a
  count the user sets.

### Named, not hidden

* **The candidate list is still sent at its own size.** A request that asks for
  one pick still describes up to twelve candidates, because the rules cannot know
  which one matters without the agent reading them. Shrinking that is a different
  decision — it is about how much context the question needs, not about how many
  answers the reader wants.
* **A bigger number is a bigger request.** Setting 值得重温 to 12 asks for up to
  twelve picks; the ceiling that the prompt used to enforce by itself is now the
  reader's, up to the twelve the settings allow (`ADR-0201`).
* **The other two suggestion surfaces are unchanged.** 相关发现 and the old
  knowledge list have the same shape and the same fix; what they call their
  fields differs (`useful`, `gaps`), and that is all.

## Alternatives considered

* **Slice the answer without telling the prompt.** Rejected: that is exactly the
  behaviour this record fixes — the user pays for five so the interface can show
  one.
* **Pass the number through a settings read inside the prompt module.**
  Rejected: prompts are pure functions of their inputs (`AGENTS.md` §6.5), and a
  prompt that read a workspace file could not be tested without one.
* **Clamp inside each prompt.** Rejected: four copies of one rule, and the clamp
  exists because a file can hold anything.
* **Let zero reach the prompt.** Rejected: a request that says "at most zero" is
  a request whose only correct answer is empty; a kind set to zero does not ask
  (`ADR-0201`), and the clamp says so in one place.

## Compliance

* `apps/web/src/ai/prompts/revisit-prompt.test.ts` — the prompt says the number
  the caller set, and a hand-edited 0 or 99 comes out as 1 or 12
  (**with `limit` ignored, two of these fail**). The same one test exists in
  `old-knowledge-prompt.test.ts`, `content-gaps-prompt.test.ts` and
  `emerging-themes-prompt.test.ts`.
* `apps/web/src/features/insights/model/revisit-picks.test.ts` and
  `features/emerging-themes/model/theme-proposals.test.ts` — the answer is read
  with the same number, so two picks and a limit of one leave one row.
* `node scripts/insight-limit-probe.mjs` — the **packaged** application with a
  stand-in `codex`: the setting is turned to 1 in 设置 ▸ 洞察, 「让 agent 挑一挑」
  is pressed, and the stand-in writes down which number the prompt asked for. The
  log reads `1`, and reads `5` again after the setting is put back — so what
  changed is the question, not the answer. **Against a bundle built before this
  record the same probe fails** with "请求里写的是「最多 5 条」", which is how it
  was found (twice, while the change was not yet in the packaged renderer).
* `pnpm verify` — the whole gate, which packages and checks the application.
