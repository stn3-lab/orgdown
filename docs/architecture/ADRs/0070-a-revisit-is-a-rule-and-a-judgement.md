# ADR-0070: A Revisit Is a Rule and a Judgement

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/insights/model/revisit.ts`,
  `features/insights/hooks/use-revisits.ts`,
  `features/insights/components/RevisitSection.tsx`, `ai/prompts/revisit-prompt.ts`,
  `pages/InsightsPage.tsx`, `entities/journal-entry/api/journal-repository.ts`,
  `shared/lib/ai/id-answer.ts`); `F-IA-005` US5, `F-DP-004`;
  `ADR-0002`, `ADR-0020`, `ADR-0008`, `ADR-0036`, `ADR-0038`;
  R56 (spaced repetition is a schedule over a record of reviews),
  R57 (Random note: resurfacing with no state at all)

## Context

`F-IA-005` US5 asks for a daily or weekly "insight": a few things worth going
back to, presented unhurriedly, with a reason for each. Its acceptance criteria
name the obvious mechanisms — a dashboard module (AC27), a schedule or an
on-demand trigger (AC28), criteria such as *recently visited but never
organised*, *spaced repetition*, *interesting patterns*, and *important notes
long unread* (AC29) — and the PRD's §1.2 calls the whole layer 静默智能,
intelligence the user does not have to drive.

Two of those criteria cannot be honoured here, and the reason is the product's
oldest rule. "Recently visited", "long unread" and "spaced repetition" are all
questions about **what the user did**, and this application keeps no record of
that: the files say what was written, never what was read (`ADR-0002`). The
mature implementations of this idea are built on exactly the record we do not
have — spaced repetition works because every review is scored and kept (R56) —
and the other end of the field is Obsidian's Random note, which keeps no state
and simply reopens something at random "to add new insights" (R57).

`ADR-0036` had already settled two more things that bear on this: unattended
intelligence has to be asked for rather than arriving on its own, and a model's
answer is data the program checks, never prose it trusts.

## Decision

### 1. The program states the rule; the agent adds the judgement

Three rules, each one a fact about a file, decide which documents are *worth
considering* (`features/insights/model/revisit.ts`):

* **很久没动过** — nothing points at it, it points at nothing, it carries no
  tags, and its own date is a month old;
* **还有人指着它** — something still references it, and its own date is a month
  old;
* **还有没做完的事** — it still carries open checkboxes, and its own date is a
  fortnight old (a task written last week may still be on its way; "nothing
  points at it" needs longer to be sure).

One reason per document, strongest first, so a card never lists three sentences
about one document. Those candidates are shown **before anything is asked**: the
section has to be worth opening on a machine with no agent installed, or the
"second brain" only speaks to people who have one. Pressing the button sends at
most twelve of them to the user's own agent, which answers only
`{"picks":[{"id":"…","why":"…"}]}` — which ids, and one sentence about why *now*.
An id that was not sent is dropped (`shared/lib/ai/id-answer.ts`, the same
reading every other proposal in this product uses).

The split is the same one as in `ADR-0038` and `ADR-0036`, stated as a sentence:
**the rule is ours to state, the judgement is the agent's to make**. A rule can
see structure — tags, references, checkboxes, dates — and cannot see whether
there is anything worth reading inside. The prompt says so, and forbids the agent
from handing the rule back as its reason: 「不要复述它为什么在名单上」.

### 2. "Forgotten" means the file's own date, and the interface says that

There is no record of what was opened, so the age of a candidate is the age of
the document: an entry's own day, or — for a note, which carries no day in the
file — the file's modification time, asked of the carrier (`ADR-0020`). A
carrier that cannot answer leaves the day empty, and such a document is left out
rather than treated as ancient: "I do not know" has to survive to the rule.

The interface therefore says 「15 天前写的，里面还有 2 件事没做完」, never 「你很久没看了」.
The second sentence is a claim about the user's behaviour, and we would be
inventing it.

This is also why there is no spaced repetition here, and the record says so
plainly: a review schedule is state (R56), the files hold none, and a schedule
that lived only in the browser would be the first piece of this application's
memory that the notes cannot explain.

### 3. Nothing is written, and a card is only a door

The section reads and links; it does not tag, does not mark anything read, and
does not record that it was shown. There is no 「已阅」 button, because what was
read is not something the files can say, and a button that quietly edited a file
to record a glance would be the second store `ADR-0002` forbids.

That is also what makes it safe: asking costs one click, a wrong answer costs
nothing, and the cost of being wrong is the same as in `ADR-0036` — a list the
user ignores.

### 4. It is asked for, on a page the user chose to open

No notification, no badge, no background pass: the rules are computed when the
page is opened, and the agent is asked only when the button is pressed
(`ADR-0036`'s rule about unattended intelligence). The section leads the 洞察
page because that is where the rail's card already goes; the statistics follow
it.

## Consequences

* US5 is answered for the part of it this product can honestly see: a small,
  explained, on-demand list of documents worth another look, which works with no
  agent and gets better with one.
* The page is named 洞察 rather than 统计 (its route and the card that leads to
  it already said 洞察): it now says something before it counts something.
* The repository gained `documentMaterial()` — every document with the facts a
  rule may read — and a note's day is now its file's own time, asked of the
  carrier.
* One duplication was removed on the way: the derivation of "the ids a document
  points at" was written four times in `journal-repository.ts`, and there is now
  one `targetsOf` (`ADR-0002`: one format, one implementation). The reading of an
  id-and-reason answer moved to `shared/lib/ai/id-answer.ts` for the same reason,
  and the chat's related-material parser is the first caller of it.
* What US5 still does not do: no spaced repetition (see §2), no customisation of
  how many insights or which kinds (AC32), no 已阅/待办 actions on a card (AC31),
  and no "theme" or "pattern" insight — those are US2's and US3's questions, not
  this one's.

## Alternatives considered

* **Spaced repetition, or anything that tracks what was opened.** The strongest
  version of this feature, and it needs a record of reviews the files cannot
  rebuild — a second store, which `ADR-0002` forbids and which would silently
  diverge from what a user's own Emacs sessions do (R56).
* **Random note** (R57): reopen something at random and let serendipity work.
  Cheapest possible, and it throws away the reason: a recommendation a user
  cannot account for is noise, and the product's own principle is that a
  discovery says why it was made (`ADR-0068`).
* **Let the agent choose from the whole workspace.** Rejected as in `ADR-0038`:
  it would mean shipping somebody's notebook to a model to answer a question the
  index can answer more cheaply and more checkably.
* **A notification, a badge, or a background pass** (「每天推一条」). Rejected in
  `ADR-0036` and again here: an application that calls a model nobody asked for
  turns 静默智能 into a bill and a distraction, and there is no reading of
  "silent" that means "arrives without being asked".
* **Mark cards as read, or keep a list of dismissed ones.** Rejected: state the
  files cannot explain. A dismissal that is not remembered is a flaw — the same
  card may come back — and it is the honest one: the rule still holds.
* **Put the section in the rail, beside the card.** Rejected: 320px is not a
  place for a title, a rule, a why and a link, and the rail is other pages'
  navigation (`docs/design-system.md` §7 「Smart lists」).

## Compliance

* `apps/web/src/features/insights/model/revisit.test.ts` — each rule fires on its
  own facts; a recent document is left alone; a tagged or linked one is not
  called forgotten; one document gets one reason; an undated one is dropped; and
  the order puts what can be acted on first, oldest first within a reason.
* `apps/web/src/features/insights/model/revisit-picks.test.ts` — ids that were
  not sent are dropped, one of each is kept, prose proposes nothing, and a
  missing reason keeps the pick.
* `apps/web/src/ai/prompts/revisit-prompt.test.ts` — the envelope, the cap, the
  "you are judging, not repeating the rule" instruction, the permission to pick
  nothing, and that no more than twelve candidates are sent.
* `apps/web/src/pages/InsightsPage.test.tsx` — the section answers before any
  agent is asked (both rules, with their own sentences); pressing the button
  shows the agent's picks and names the agent; a pick naming something that was
  never sent disappears; and a workspace with nothing old enough says so.
* `apps/web/src/entities/journal-entry/api/journal-repository.test.ts` — the
  material carries an entry's own day, a note's file time, what points at a
  document and how much work it still has; a note whose carrier can say no time
  is undated rather than "today".
* `apps/web/src/features/universal-chat/model/related-suggestions.test.ts` — the
  shared reading of an id-and-reason answer did not change what the chat
  accepts.
* Measured in the running app with a probe (`docs/guides/ui-probes.md`): with the
  `demo` dataset the section shows 「换了新的日程表 · 15 天前写的，里面还有 2 件事没做完」
  before anything is asked; with `corpus` (349 documents, all written in the last
  two days) it says 现在没有, and the section is on screen about 1.4s after the page
  starts, which is the price of one file time per note.
* The whole chain was run once with a **real local agent** (`pnpm dev` against a
  local `apps/api`, the agent this machine has installed): pressing the button
  sent the one candidate, and the card came back as
  「由 codex 挑出 1 条」 with the agent's own sentence about why that entry is worth
  reading today — kept beside, not instead of, the rule's sentence. A prompt can
  be wrong in a way tests cannot see, and this is the check that it is answerable.
* `pnpm verify` — the whole gate.
