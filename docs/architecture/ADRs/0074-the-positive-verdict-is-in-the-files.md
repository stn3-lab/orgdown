# ADR-0074: The Positive Verdict Is in the Files; the Negative One Needs a Store

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/suggestion-feedback/**`,
  `features/{insights,old-knowledge,content-gaps,emerging-themes}`, `pages/NotePage.tsx`,
  `pages/InsightsPage.tsx`); `F-IA-005` AC7/AC8/AC26;
  `ADR-0002`, `ADR-0004`, `ADR-0009`, `ADR-0068`, `ADR-0070`, `ADR-0071`,
  `ADR-0072`, `ADR-0073`

## Context

`F-IA-005` AC7 asks for feedback on a suggestion — "有帮助" or "不相关" — and AC8
asks the system to *use* it. `ADR-0068`, `ADR-0070`, `ADR-0071`, `ADR-0072` and
`ADR-0073` together put five suggestion surfaces in front of the user: a note
page's 相关发现, 旧知识 and 可能缺的一节, and the 洞察 page's 值得重温 and
还没有名字的主题. Every one of them could be asked the same question, and not one
of them had an answer to "I already told you this was not useful".

The two verdicts are not symmetrical, and that asymmetry is the whole decision.

**"Helpful" is already written down.** The user acts on a suggestion by citing
the old note, by adding the section, by applying the tag — and each of those
leaves something in their own files: a reference, a heading, a tag. The positive
verdict *is* the file, the graph already reads it (`F-OE-009`), and asking for a
button press on top of it would be bookkeeping for a fact the workspace has
(`ADR-0002`).

**"Not relevant" leaves no trace anywhere.** Nothing in the files can express
"do not offer me this again", so without a store every section offers the same
thing tomorrow, and the honest answer to "why is this here" is "because nobody
can remember that you said no".

## Decision

### 1. One file, in the directory that already exists for aids

`.orgdown/ai/feedback.json`, beside the conversations (`ADR-0009`):

```json
{
  "version": 1,
  "rejected": [
    { "surface": "old-knowledge", "target": "reading", "subject": "note:old", "day": "2026-09-15" }
  ]
}
```

That directory's own test is what makes the placement safe, and this file passes
it: **deleting `.orgdown/ai` leaves a working workspace.** The only thing lost is
that the suggestions come back — which is also the honest way out of the whole
feature for somebody who wants it.

One file for all of them, unlike the one-file-per-conversation rule beside it: a
transcript belongs to one document and is read one at a time, while a verdict is
three short fields and every section reads *all* of them to build its list.

### 2. A verdict is one suggestion, in one place

The key is the **surface** that made the suggestion, the **document** it was made
about (empty for the two workspace-wide lists), and the **subject** — a document
key, a word, or a heading title. Three consequences, each deliberate:

* the same document can be noise in one note and the right answer in another, so
  saying no in one place does not silence it everywhere;
* the two 洞察 lists have no document: "do not offer me this word again" is a
  workspace-wide judgement, and it is recorded as one;
* **AC26's "do not recommend this in this kind of situation" is answered without
  inventing a taxonomy of situations**: the situation is the surface plus the
  place, which is what the user was looking at when they said no.

### 3. It is filtered before anything is asked, and it can be taken back

Every surface filters its **candidates** through the verdicts *before* it shows
them or sends them to the agent (`withoutRejected`), because a suggestion the
user rejected must not spend an answer being offered again.

What happened is said out loud where the row was (「「X」不会再出现在这里」), with
**撤销** beside it: a row that disappears without a word cannot be told from a
bug, and a verdict nobody can take back is a trap. The undo is of the *last*
verdict, and it is a session memory — the file holds the verdicts, not a history
of who changed their mind.

### 4. What this record does not do

No "有帮助" button. It would record a judgement the files already hold, and the
two would eventually disagree — the button says helpful, the citation was
deleted. Nothing here ranks suggestions by past verdicts either (AC8's "optimise
later suggestions"): a rejection removes a suggestion, which is the one
improvement that can be checked against what the user said, and a *weight* would
be a number nobody can see or argue with.

## Consequences

* The five suggestion surfaces stop repeating themselves across restarts, and the
  user's answer is a file they can read, edit or delete like every other aid.
* A section that loses all its candidates to verdicts says so instead of showing
  an empty state that reads like "there is nothing here" — the difference
  between "nothing was found" and "you have already dealt with all of it" is the
  difference between a feature that works and one that looks broken.
* AC7 is answered for both directions, in the only way that keeps the two in
  step: the positive one by what the user writes, the negative one by what they
  tell the application.
* The verdicts are a second thing in `.orgdown/ai/` now, and `ADR-0009`'s rule
  applies to both: nothing may depend on either file existing.
* Two windows writing at once end with the last writer's list, like every other
  file two programs can open (`ADR-0004`). The stakes are one suggestion coming
  back.

## Alternatives considered

* **A "有帮助" button as well.** Symmetrical to look at, and it stores a claim
  the workspace can already check — the note that cites the suggestion is the
  record. Two records of one fact is how they drift.
* **Write the verdicts into the journal** (a `#not-relevant` tag, a drawer).
  Rejected: it mutates what the user wrote, appears in every export, and makes a
  private aside into content (`ADR-0002`).
* **A global "do not show me this document again" with no place.** Simpler, and
  it silences a document in contexts where it is the answer — the same mistake
  as a global mute in a chat application.
* **Remember dismissals of *kinds* of suggestion** ("stop telling me about
  themes"). A setting, not a verdict: the sections already carry their own
  buttons, and a per-kind mute is a preference the settings dialog should own if
  anybody asks for it.
* **Rank by verdicts** (a score that counts past rejections). Rejected for now:
  it makes a suggestion's absence unexplainable, and the sections are small
  enough that a hard filter is the whole improvement.

## Compliance

* `apps/web/src/features/suggestion-feedback/model/feedback.test.ts` — a key names
  one suggestion in one place; rejected candidates disappear while the rest stay;
  a verdict does not travel to another note; a hand-edited file loses only the
  rows it cannot explain; the file round-trips through the workspace carrier and
  lives at `.orgdown/ai/feedback.json`; an absent file means nothing was said.
* `apps/web/src/pages/NotePage.test.tsx` — a rejected discovery goes even though
  the answer that named it is still in memory, and the file says `discovery`; a
  rejected 旧知识 row goes and 撤销 brings it back; a rejected gap stops being
  compared.
* `apps/web/src/pages/InsightsPage.test.tsx` — a rejected word goes and 撤销 brings
  it back.
* `pnpm verify` — the whole gate.
