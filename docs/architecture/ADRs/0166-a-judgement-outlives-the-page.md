# ADR-0166: A Judgement Outlives the Page

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `D3`/`B6`; `F-IA-005` US5)
* **Scope**: `apps/web` (`features/insights/model/revisit-store.ts`,
  `features/insights/hooks/use-revisits.ts`,
  `features/insights/components/RevisitSection.tsx`, `pages/InsightsPage.tsx`);
  `F-IA-005` US5; `ADR-0070` (a revisit is a rule and a judgement), `ADR-0002`
  (a judgement is not knowledge), `ADR-0158` (the precedent: an answer parked
  beside the workspace), `ADR-0036` (the agent proposes)

## Context

The 值得重温 section is built the way this product builds every use of a model: the
**program** finds candidates with three rules over facts the workspace already
has, and the **agent** only chooses among them and says why
(`ADR-0070`) — so the section is useful with no agent installed, and the button
adds judgement rather than being the price of admission.

That judgement lived in a `useState`. Two things followed, and both are the
user's problem rather than the rule's:

* **leaving the page threw it away.** Walk to a note to check what the agent
  meant, come back, and it is gone — the button asks again, and the user pays for
  the same answer twice.
* **the answer was undated.** "Worth a look" is said about a workspace that keeps
  being written in; a sentence from three weeks ago and the same sentence from
  this morning read identically on screen.

`D3`'s remaining half is exactly this: the pattern-discovery answers (relevant
material, worth revisiting, emerging themes, content gaps) are **asked for on
every visit and never kept**. Tag suggestions stopped being that in `ADR-0158`,
with a file beside the workspace and a record of what was already asked.

## Decision

### 1. The judgement is written beside the workspace

`.orgdown/revisits.json`:

```json
{
  "version": 1,
  "at": "2026-09-16T10:48:42.895Z",
  "agent": "stub",
  "picks": [{ "id": "journal:list", "why": "那条一直没打勾的「订窗帘」…" }]
}
```

Beside the workspace rather than in it, like every file of this kind: **a
judgement about the material is not the material**, and deleting this file loses
no word the user wrote (`ADR-0002`) — the worst it costs is one more question.

It holds the whole answer, not just "it was asked": the ids, the sentence about
each, which agent said it, and **when**.

### 2. The next visit owes nothing

The section reads the file and shows the judgement immediately, dated
(`由 stub 挑出 1 条 · 2026年9月16日 周三 挑的`), and the button offers a second
opinion (`再挑一次`) instead of charging for the first one again.

### 3. A judgement is only shown for what the rules still find

The stored ids are looked up in **the candidates the rules are presenting right
now**, the same list the agent was shown. A document that has since been linked,
tagged, finished or judged irrelevant drops out, and if nothing survives the
section falls back to the rules' own list and its button stops claiming an answer
it is not showing.

That is the honest reading of a dated memory: the *reasons* a document was on the
list are about its own age and its own links, so a card whose reason no longer
holds would be a sentence about a workspace that has changed. It also means the
"不相关" verdict (`ADR-0074`) is honoured for free: a rejected document is not in
the candidates, so it cannot come back through the file.

### 4. What this does not do

**The application does not ask by itself.** Refreshing the judgement unattended
is the same question as `A1`'s "when does background AI run", which the user is
still deciding; the carrier built here — a dated answer beside the workspace —
is what such a decision would use. And nothing new is recorded about the
**user**: what they looked at is still not something this application keeps
(`ADR-0002`).

## Consequences

* **Measured on the packaged `OrgDown.app`** with a real workspace folder, a
  stand-in agent on `PATH` that logs every time it is run, and two documents the
  rules find: before asking, the rules' own two cards; pressing
  「让 agent 挑一挑」 runs the agent **once**, the pick appears with its date, and
  `.orgdown/revisits.json` holds it; a **second window** over the same workspace
  shows the same pick **immediately**, and the agent is still asked exactly once
  (`/tmp/revisit-*.png`, `/tmp/insights-probe-agent.log`).
* **The section's promise changes with the code**: the feature document used to
  say this column writes nothing at all. It still writes nothing into the notes,
  and what it now keeps is the answer the user paid for, not a record of what
  they read.
* **`D3` is one quarter done, and the other three are named**: relevant material
  for an entry, emerging themes, and content gaps still compute per visit and are
  forgotten — the same shape is available to them, and each still needs its own
  answer to "what exactly is being remembered, and what makes it stale".
* **`B6`'s "make relatedness long-term memory"** has its first member: a
  judgement that survives navigation, a reload, and a restart.

## Alternatives considered

* **Remember only that the question was asked** (a timestamp, no answer).
  Rejected: it saves the file and loses the thing that cost money. The sentence
  about *why* is most of what the section shows.
* **Store the whole card** (title, day, the rule's reason) so a pick survives even
  when the rules no longer find it. Rejected: the card would show a reason that
  is no longer true, which is worse than showing the rules' current list.
* **Expire the judgement when the workspace changes** (a revision counter).
  Rejected as machinery for the same outcome: looking the ids up in the current
  candidates already answers "is this still a thing worth saying".
* **Ask the agent again on every visit, and just show the old answer while it
  runs.** Rejected: it spends the user's tokens without being asked, which is the
  behaviour `ADR-0036` exists to prevent.
* **Write the judgement into the note or the entry it is about.** Rejected: it is
  not the user's writing, and it would put a sentence they never wrote into their
  own file (`ADR-0002`).

## Compliance

* `apps/web/src/features/insights/model/revisit-store.test.ts` — round-trip with
  the moment and the agent, the retention window, and every unreadable file read
  as "nothing remembered" (a pick that cannot be read costs that pick, not the
  judgement).
* `apps/web/src/pages/InsightsPage.test.tsx` — the judgement is written beside the
  workspace, a **second visit shows it without asking the agent again**, and a
  remembered pick the rules no longer find is not shown.
* Measured on the running application: the observations in Consequences, with the
  agent's own invocation log and `.orgdown/revisits.json` read from disk.
* `pnpm verify` — the whole gate.
