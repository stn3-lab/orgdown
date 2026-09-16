# ADR-0197: A Name Is Findable Wherever a Note Is Offered

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the line `ADR-0196` left open: the alias
  resolved, but the lists still offered titles)
* **Scope**: `apps/web/src/shared/lib/text/title-match.ts` (`matchOf`),
  `features/quick-switcher/{model,components}`,
  `features/link-completion/{model,hooks}`, `app/AppRouter.tsx`,
  `scripts/note-alias-probe.mjs`; `ADR-0196` (aliases), `ADR-0179` (one folding
  rule), `ADR-0153` (a name has one answer)

## Context

`ADR-0196` taught notes to answer to more than their title: `#+ALIASES: SR` means
`[[SR]]` resolves — if the link is already written.

The two surfaces where a name is **typed** still knew nothing about it. The quick
switcher (`Mod+P`) and the `[[` picker rank by **title and slug** only, so a note
somebody had just taught the abbreviation `SR` to could be linked but not
searched: typing `SR` offered nothing, and the note that answers to that name was
invisible on exactly the surface whose job is finding it.

## Decision

### 1. The one ranking rule gains aliases

Both surfaces share `shared/lib/text/title-match` (`ADR-0179`: one rule, or the
picker and the switcher disagree about what the user typed). It gains two ranks:

| Rank | What matched |
| :--- | :--- |
| `TITLE_STARTS` 0 | the title begins with what was typed |
| **`ALIAS_STARTS` 1** | **an alias begins with it** |
| `SLUG_STARTS` 2 | the file name begins with it |
| `TITLE_CONTAINS` 3 | anywhere in the title |
| **`ALIAS_CONTAINS` 4** | **anywhere in an alias** |
| `SLUG_CONTAINS` 5 | anywhere in the file name |

An alias outranks a slug because of what the two are: a slug is the file name
this application derives, and an alias is a **word somebody chose**. When `SR` is
what was typed, the note they taught that abbreviation to is the one they mean,
before a file that merely happens to begin with those letters. A **title** still
outranks everything — the title is what the note says it is called.

### 2. The match says which name answered

`matchOf` returns `{rank, via, name}` rather than a number, and the surfaces use
the answer:

* the **switcher** shows the alias on the row beside the title;
* the **picker** shows it as the row's detail line **instead of the slug** — that
  is where the address normally goes, and on a row offered for a word its title
  does not contain, the matched name is what the reader needs to see.

A row that appeared for a reason nobody can see is a row that reads like a
mistake.

### 3. The lists themselves are unchanged

An alias is not offered as a second row: one note, one row. The list answers
"which note", and a note that answers to three names is still one note.

## Consequences

* **Measured in a real browser** (`scripts/note-alias-probe.mjs`, now covering
  all three surfaces at once): with `SR` set on 间隔重复, the quick switcher shows
  `间隔重复 SR`, the `[[` picker offers `间隔重复` with `SR` as its detail, and a
  written `[[SR]]` still lands on the note.
* **Falsified the other way**: with the alias ranks removed, four model tests
  fail and the probe's switcher step fails — the note is invisible again on the
  surface where its name is typed, while the link written earlier keeps working.
* **Named, not hidden**: the **notes list** still shows titles only (an alias is
  a way in, not a thing to read); the picker's detail line loses the slug on a
  row that matched an alias (the slug is still what the written link carries);
  the tag-merge and append-to-note dialogs keep matching their own labels, which
  are not note names; and Ranking is per-query — nothing about a match is stored.

## Alternatives considered

* **A second row per alias.** Rejected: the list is "which note", and the same
  note three times is a worse answer than once.
* **Rank aliases below slugs.** Rejected: it would put a file name the user never
  typed above the name they did.
* **Say nothing about why a row matched.** Rejected: the reader has to be able to
  connect `SR` to a note called 间隔重复, or the row looks like a bug.
* **Keep the slug in the detail and add a second line for the alias.** Rejected:
  the row is one line in a list that is read quickly, and the slug is recoverable
  from the note itself.

## Compliance

* `apps/web/src/shared/lib/text/title-match.test.ts` — the alias ranks, which
  name answered, and an alias outranking a slug (**fails with the alias ranks
  removed**).
* `apps/web/src/features/quick-switcher/model/quick-switcher.test.ts` — a note
  found by its other name, with the match carried to the row.
* `apps/web/src/features/link-completion/model/link-completion.test.ts` — the
  same for the picker.
* `node scripts/ui-probe.mjs scripts/note-alias-probe.mjs --seed demo` — all
  three surfaces, measured.
* `pnpm verify` — the whole gate, which packages and checks the application
  (`ADR-0187`).
