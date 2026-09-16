# ADR-0170: A Discovery Outlives the Page

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `D3`/`B6`; `F-IA-005` US1)
* **Scope**: `apps/web` (`features/ai-search/model/discovery-store.ts`,
  `features/ai-search/hooks/use-meaning-search.ts`, `pages/NotePage.tsx`);
  `F-IA-005` US1; `ADR-0166` (the same shape, for the revisit pick), `ADR-0002`
  (a judgement is not knowledge), `ADR-0158` (the first answer parked beside the
  workspace), `ADR-0074` (a verdict the user gave is honoured)

## Context

The note page's 相关发现 answers the one question neither links nor titles can
(`ADR-0068`): what else is *about this*, in other words. It is asked of the user's
own agent on demand (`ADR-0038`'s split — the program finds the candidates, the
agent chooses among them) and the answer lived in page state.

So walking away from a note threw it out. Coming back asked the same question
again, and the sentence about *why* each document belongs — the part that took a
model to produce — was paid for twice. `ADR-0166` fixed exactly this shape for the
insights page's revisit pick; the discovery list is the same kind of thing on a
different surface, and `D3`'s remaining half names it: the pattern-discovery
answers are asked for on every visit and never kept.

## Decision

### 1. The answer is written beside the workspace, keyed by the note

`.orgdown/discoveries.json`:

```json
{
  "version": 1,
  "entries": {
    "note:间隔重复": {
      "at": "2026-09-16T02:00:00.000Z",
      "agent": "codex",
      "readCount": 10,
      "rows": [{ "key": "note:复盘（第二周）", "why": "讲的是同一件事，放在一起看。" }]
    }
  }
}
```

Keyed by **subject** (`note:<slug>`), because the question is about one document:
two notes asked on the same afternoon are two answers. A record older than thirty
days is forgotten, like a tag suggestion and a revisit pick, for the same reason:
what belongs next to a note changes as the note does.

It keeps the ids, the agent's sentence, who answered, when, and **how many
documents were shown to it** — that last one because the line says "read N of
them", and an answer that counted its own rows would claim the agent read one
document.

### 2. The rows are resolved against the workspace as it is now

A stored id is looked up in the current index: a document that has since been
deleted or renamed drops out, and one that changed shows **what it says today**
rather than a copy from the day it was suggested. If nothing survives, the
section is back to its own empty state and asks again.

That also keeps `ADR-0074`'s verdicts: a document the user marked 不相关 is not
offered by the index, so it cannot come back through the file.

### 3. It is dated, and it can be refreshed

The section says `由 codex 判断 · 读过工作区里的 10 篇 · 2026年9月16日 周三 记下的`,
because a claim about two documents means something different a month later. A
kept answer adds a 「再找一次」 button — a list that is already there must not be a
list you cannot disagree with — and **clearing it forgets it**, which is what a
user means by clearing: the next visit asks rather than restores.

### 4. What this does not do

**The application does not ask by itself.** Refreshing this unattended is the same
question as `A1`'s "when does background AI run", which the user is still
deciding; what this record builds is what such a decision would use. And the
search page's version of the same hook keeps **no memory at all**: a query is not
a subject worth remembering, so a search that was typed once is asked once
(the hook takes the memory as an argument, and that caller does not pass one).

## Consequences

* **Measured in the running application** (real browser, `demo` workspace, a
  stand-in agent on `PATH` that logs every call): the first press of
  「让 agent 找一找」 asks **once** and the list appears with its date; reloading
  the note shows the same list — `读过工作区里的 10 篇` included — and the agent is
  **still only asked once** (`/tmp/discovery-asked.png`,
  `/tmp/discovery-remembered.png`, `/tmp/discovery-probe-agent.log`).
* **`D3`/`B6` have a second member**: two of the four pattern-discovery answers
  (worth revisiting, and now discoveries for a note) are kept; relevant-material
  suggestions, emerging themes and content gaps are still asked per visit.
* **A prepared answer is cheaper than a fresh one**: the row is on screen before
  the agent is woken, which is also what makes the section usable on a machine
  with no agent installed — it opens with what was found last time.
* **Named, not hidden**: no unattended refresh (an `A1` decision), no memory for
  the search page's query-shaped use, no per-row "why this is stale" (a row whose
  document changed shows the current title and snippet, and the date is on the
  line), and the empty answer is deliberately not stored — "the agent looked and
  found nothing" is said on the day it is asked rather than remembered forever.

## Alternatives considered

* **Store the title and snippet too.** Rejected: what a document *is* has one
  source, the workspace (`ADR-0002`), and a stored copy would be a second answer
  that goes stale the moment somebody edits the note.
* **Keep the answer for one session** (the shapes `ADR-0166` replaced).
  Rejected: the walk to another note and back is exactly the case that made this
  a complaint.
* **One file per note** (`.orgdown/discoveries/<slug>.json`). Rejected: the
  number of files would grow with the number of notes ever opened, and the
  retention window is one rule rather than a janitor.
* **A single global list with the most recent answer.** Rejected: the question is
  per document, and restoring note A's answer on note B would be a suggestion
  about the wrong thing.
* **Refresh it quietly while the application is open.** Rejected here for the
  same reason as in `ADR-0166`: unattended AI is `A1`'s pending decision, and
  this record builds the carrier rather than making that call.

## Compliance

* `apps/web/src/features/ai-search/model/discovery-store.test.ts` — the answer
  round-trips with its agent, date and read count; subjects are kept apart; a
  cleared subject is forgotten; an empty answer is not stored; the window
  expires; and every unreadable file reads as nothing remembered.
* `apps/web/src/pages/NotePage.test.tsx` — after asking once, a second visit to
  the same note shows the remembered row, dated, with 「再找一次」, **without
  asking the agent again**.
* Measured on the running application: the observations in Consequences, with the
  stand-in agent's invocation log read from disk.
* `pnpm verify` — the whole gate.
