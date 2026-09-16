# ADR-0179: A Lookup Folds What Was Typed

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `B5`; `ADR-0171`'s named boundary)
* **Scope**: `apps/web/src/shared/lib/text/title-match.ts` (shared by the quick
  switcher and the `[[` link picker),
  `apps/web/src/features/insights/components/MergeTagDialog.tsx`,
  `apps/web/src/features/ai-search/components/AppendToNoteDialog.tsx`,
  `scripts/folded-lookup-probe.mjs` (new); `ADR-0171` (folded comparison),
  `ADR-0083` (the switcher), `ADR-0017` (tag merge)

## Context

`ADR-0171` made the workspace search, the journal entries' own matching and the
notes-list filter compare **folded** text — NFKC, lower case, whitespace removed —
because a keyboard invents the differences: a Chinese input method leaves spaces
inside words, and full-width and half-width characters are different characters.
Before that change, 「间隔 重复」 found nothing in a workspace that says 间隔重复.

It recorded what it had not done: *"快速切换器与小选择器（`MergeTagDialog`/
`AppendToNoteDialog`）里仍按字面比较的那几处"*. Those are exactly the surfaces
where finding nothing is worst, because the whole surface is "find the one I mean":

* the **quick switcher** (`Mod+P`) and the `[[` link picker, which share
  `titleRank` (`shared/lib/text/title-match.ts`);
* the **tag merge** picker, which filters tag names;
* the **append to note** picker, which filters note titles.

Measured before this decision, on the demo workspace: typing 「间隔 重复」 into the
quick switcher — which is what an input method produces for 间隔重复 — offered an
**empty list**.

## Decision

### 1. The shared ranking folds both sides

`titleRank` folds the target's title, the target's slug and the query with the
same `foldForMatch` the search uses (`packages/orgdown-index/src/fold.ts`). The
ranking itself is unchanged — the beginning of a title, then of the slug, then
anywhere in the title, then anywhere in the slug — and it is still substring
matching, not fuzzy subsequence (`ADR-0171`'s boundary: a list of every note whose
characters appear in order is a list nobody reads).

One rule, in one place, for the two surfaces that ask it — the picker and the
switcher already shared it, and their comment says why: *a note the picker offers
for 间隔 and the switcher refuses would be two ideas about what the user typed.*

### 2. The two pickers fold the same way

The tag merge picker and the append-to-note picker fold the query and the
candidate name. Both are "pick one from a list by typing part of its name", which
is the same question `titleRank` answers.

### 3. What is still literal, and why

**Filter values** stay literal. `tag:读书` names a tag, and `path:`/`title:` name
a file: folding the *value* would let a query match a tag by a spelling that does
not exist in the workspace, and then filter by the spelling the user typed — a
filter that answers «nothing matches» for a reason nobody can see. Folding is for
**finding a name a person half-remembers**; a query filter is asking about the
workspace's own record. The switcher's **field names** (`tag:` as syntax inside
the switcher) stay literal for the same reason.

## Consequences

* **Measured in the browser**: `scripts/folded-lookup-probe.mjs` opens the
  switcher on the demo workspace and asks for 「间隔 重复」 and 「间隔重复」; before
  the change the first returns `[]`, after it both return `["间隔重复"]`. The
  probe fails with `「间隔 重复」没有找到 间隔重复：[]` when the fold is removed.
* **Five tests pin the rule**, three of which fail without it:
  `title-match.test.ts` (an input-method space, a full-width colon),
  `quick-switcher.test.ts` (the same query through the real ranking), and one case
  in each picker's test file.
* **The same fold everywhere now**: the workspace search, the journal entries, the
  notes list, the switcher, the `[[` picker, the tag picker and the note picker
  compare names the same way. That is `ADR-0171`'s "one reader per fact" applied
  to the one fact this product is full of: what a name is.
* **Named, not hidden**: no typo tolerance (an edit distance would match
  「间隔重量」 for 「间隔重复」, and a wrong result is worse than none); no folding
  of query filter *values* or the switcher's field names (§3); and **the link
  picker's ordering did not change** — a folded match ranks exactly where the
  literal one did, so a note cannot climb the list by being spelled with a space.

## Alternatives considered

* **Fold in each caller.** Rejected: three places deciding what a name is, which
  is how the picker and the switcher came to disagree in the first place (their
  shared comment exists because of it).
* **A fuzzy subsequence match in the switcher.** Rejected in `ADR-0171` and again
  here: for Chinese titles it mostly matches the user's fingers.
* **Fold the slug's separators too** (`about-spacing` matching `about spacing`).
  Rejected: it is a second folding rule, and the fold the product has is one
  rule; a note's slug is the file's own name and is typed exactly as often as it
  is half-remembered.
* **Fold filter values as well.** Rejected for the reason in §3: a filter has to
  answer about the workspace's own record, not about a spelling the user invented.

## Compliance

* `apps/web/src/shared/lib/text/title-match.test.ts` — an input-method space and a
  full-width colon (**both fail without the fold**), plus the existing ranks and
  the "not a subsequence" boundary.
* `apps/web/src/features/quick-switcher/model/quick-switcher.test.ts` — the spaced
  query through the real ranking (**fails without the fold**), including a name
  that itself carries the space.
* `apps/web/src/features/insights/components/MergeTagDialog.test.tsx`,
  `apps/web/src/features/ai-search/components/AppendToNoteDialog.test.tsx` — one
  case each, in the same shape.
* `node scripts/ui-probe.mjs scripts/folded-lookup-probe.mjs --seed demo` — the
  browser measurement in Consequences.
* `pnpm verify` — the whole gate.
