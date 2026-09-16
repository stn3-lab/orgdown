# ADR-0174: An Answer Beside the Workspace

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `D3`/`B6` and `F-IA-005` US2/US3)
* **Scope**: `apps/web/src/shared/lib/workspace/answer-memory.ts` (new),
  `features/ai-search/model/discovery-store.ts` (now on top of it),
  `features/emerging-themes/{model/theme-store.ts,hooks/use-emerging-themes.ts,components/EmergingThemesSection.tsx}`,
  `features/content-gaps/{model/gap-store.ts,hooks/use-content-gaps.ts,components/ContentGapsSection.tsx}`,
  `pages/{InsightsPage,NotePage}.tsx`; `ADR-0166` (the revisit judgement),
  `ADR-0170` (the per-note discovery), `ADR-0002` (a judgement is not the material)

## Context

Four questions in this product are answered by the user's own agent out of a
shortlist the program built, and all four cost a model call that is worth more
than the click that asked for it:

| Question | Member | Where it used to live |
| :--- | :--- | :--- |
| What is worth going back to? | `ADR-0166` | `.orgdown/revisits.json` |
| What else is about this note? | `ADR-0170` | `.orgdown/discoveries.json` |
| What am I writing about lately? | this record (`F-IA-005` US2) | a `useState` |
| What may this note be missing? | this record (`F-IA-005` US3) | a `useState` |

The first two already outlived the page. The second two did not: leaving 洞察 or
a note threw the answer away, and coming back bought the same reading again —
including the expensive half, which for both of them is **written language**: a
name that becomes a tag, a topic that becomes a section in the file.

Reading the two that were done showed the other half of the problem: each had
written its own tolerant reader (229 lines for the discoveries, 131 for the
revisits), and both were about to be copied twice more. The envelope is not
feature-specific — that repeated a *rule*, not a preference, which is the thing
this codebase treats as a defect.

## Decision

### 1. One envelope, told what a row is

`shared/lib/workspace/answer-memory.ts` owns everything that is the same for
every such question:

```json
{ "version": 1,
  "entries": {
    "<subject>": { "at": "…", "agent": "…", "readCount": 4,
                   "rows": [ … whatever this question keeps … ] } } }
```

* **an answer is dated** — it is about a workspace that keeps being written in;
* **it names the agent** — the line above the list says who said it;
* **it remembers how many candidates were shown** — a restored sentence that
  counted its own rows would claim the agent read one document (`ADR-0170`);
* **it is keyed by subject** — one note, another note, or the workspace itself;
* **the window is thirty days** wherever a feature has not argued otherwise: a
  suggestion older than the thing it was about is advice about a different
  workspace;
* **an answer that kept nothing is not stored** — a stored emptiness would
  suppress the next question forever;
* **a file it cannot use reads as nothing remembered** — which costs at most one
  more question (`ADR-0002`: deleting the file loses no word the user wrote).

What a row *is* stays with the feature that asked the question, and is passed in
as a reader. A row the reader refuses is dropped rather than repaired.

### 2. The two new members

* **`.orgdown/themes.json`**, subject `workspace`: the names the writings have
  been given. One subject, because there is one answer to "what am I writing
  about lately", and the window it describes is the rules' own last month — so
  it lasts the same thirty days. A row is `{id: <the counted word>, name, why}`.
* **`.orgdown/gaps.json`**, subject `note:<slug>`: what one note was told it is
  missing. A row is `{id: <the missing section>, topic, why}`.

In both, the row carries **the payload the button writes** (a name, a topic). A
row without it is not a suggestion — it could only be the rules' answer again,
which needs no remembering — so it is dropped, and an answer left empty reads as
no answer.

### 3. The judgement is kept, the facts are today's

A remembered answer is re-resolved against the candidates the rules find **now**,
which is `ADR-0170`'s rule applied to two more questions: a word that has fallen
out of the window, or a section nobody's notes share any more, is dropped; if
every row drops, the panel is its own list again and its button stops claiming an
answer it is not showing.

### 4. Every one of them says when

The line above the list already dated the revisit judgement. It now dates all
four: `由 codex 挑出 1 处 · 2026年9月3日 比的`. The same line has to be true
whether the answer came from this visit or a previous one, and a judgement
without a date would be the one line that cannot be checked.

### 5. The two that were done move onto it, unchanged on disk

`.orgdown/discoveries.json` keeps its file name, its `entries` map and its
`{key, why}` rows — the refactor is invisible in the workspace, and its six
tests (round-trip, two subjects, clearing, empty answers, the window, every
unusable file) are what proves it. The file's own reader is now forty lines of
domain code instead of two hundred and twenty-nine of envelope.

### 6. What is deliberately *not* on it

**相关材料 in the chat** stays per-request. Its subject is not a document but
"what is on screen in this conversation", and its answer is consumed by
attaching a document to the question — that answer belongs to the conversation,
which has its own carrier (`ADR-0009`/`ADR-0040`), not to the workspace. Recorded
here so the next audit finds a reason rather than an omission.

## Consequences

* **Measured on the shipped application** (`pnpm --filter @orgdown/desktop dist`,
  the built `OrgDown.app`, a real folder, a real agent process — a stub named
  `codex` on `PATH` that logs every call — and Playwright's Electron support):
  pressing 「让 agent 起个名字」 writes `.orgdown/themes.json` and shows the name;
  reloading the page finds the name again, the button says 「再想一次」, and the
  agent has been woken **once**; the same walk on a note writes
  `.orgdown/gaps.json` under `note:reading` and the agent is woken once; and a
  remembered row whose word nobody counts any more is dropped while the one that
  still holds stays — without waking anybody.
* **The mainline stage moves**: `D3`/`B6` are the two remaining members of "an
  answer that outlives the page" for the page-level panels. The rest of `D3`
  (the application asking on its own) is still `A1`'s decision, which is the
  user's.
* **One rule instead of four**: the envelope is written once. The revisits file
  is the one holdout — a single record rather than a keyed map — and the reason
  is in its own comment: there is exactly one such judgement per workspace.
* **Teams of two changed tests**: the two panels' existing assertions named the
  line without a date (`由 codex 挑出 1 处`) and now pin the date as well, which
  is the part that became possible when the answer started outliving the page.
* **Named, not hidden**: no button to clear a remembered answer yet (asking again
  overwrites it, and the window ends it); the readCount of a restored answer is
  not shown for themes and gaps; a note's gap answer is not re-resolved when the
  *sibling* notes change but this note's candidate list is unchanged.

## Alternatives considered

* **A store per feature, as the first two had.** Rejected: the envelope is one
  rule — dates, the window, the tolerance, the empty-answer rule — and four
  copies of it is four places for the next change to be missed.
* **One file for every answer.** Rejected: the questions have different lifespans
  and different subjects (the workspace vs. one note), a broken file would take
  all four answers down with it, and a user who wants to be rid of one judgement
  should not have to delete the others.
* **Store the whole answer, evidence included.** Rejected: the member documents,
  their snippets and the counts are facts about today's workspace; a restored
  card showing last month's evidence would be showing a document that may not say
  that any more (`ADR-0170`).
* **Treat "it found nothing" as a remembered answer.** Rejected: it would
  suppress the next question forever, and "nothing" is what the rules already
  say for free.
* **Shorten the themes window to the counting window (30 days) exactly.**
  Rejected: it *is* the same thirty days, and for a reason worth writing down —
  a naming describes the last month of writing, so a shorter memory would re-ask
  while it is still describing the same month.

## Compliance

* `apps/web/src/shared/lib/workspace/answer-memory.test.ts` — the envelope on its
  own: round-trip, two subjects at once, an empty answer not stored, the window
  with the caller's clock, refused rows dropped, every unusable file, forgetting
  one subject.
* `apps/web/src/features/ai-search/model/discovery-store.test.ts` — unchanged, and
  green: the refactor moved the code without moving the file format.
* `apps/web/src/features/emerging-themes/model/theme-store.test.ts`,
  `apps/web/src/features/content-gaps/model/gap-store.test.ts` — the two new
  files, including the "a row without a payload is not a suggestion" rule.
* `apps/web/src/pages/InsightsPage.test.tsx`,
  `apps/web/src/pages/NotePage.test.tsx` — a previous visit's answer is shown
  without asking (the stub bridge is asserted **not** to have been called),
  the stale half of a remembered answer is dropped while the rest stays, and the
  date is on the line. Both restore tests fail when the read path is removed.
* `/tmp/probe-insight-memory.mjs` — the packaged walk in Consequences; the
  stub-agent recipe is written down in `docs/guides/ui-probes.md` so the next
  probe can rebuild it.
* `pnpm verify` — the whole gate.
