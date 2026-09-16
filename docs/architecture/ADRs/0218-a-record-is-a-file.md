# ADR-0218: A Record Is a File, and Every Mention of One Is a File

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (found by counting the register against its
  own citations: `docs/` mentioned `ADR-0001` in three places, and no such record
  has ever existed)
* **Scope**: `scripts/check-adr-references.mjs` and the `check:adrs` step of
  `pnpm verify`; `docs/architecture/ADRs/README.md`,
  `docs/architecture/system-overview.md`, `docs/product/zh-cn/backlog.md`,
  `packages/orgdown-core/src/org/include.ts`; `ADR-0175` (the other guard the
  registers grew)

## Context

This directory holds the decisions, and everything else points at them: prose in
`docs/`, comments in `packages/` and `apps/`, tests that say which rule they
pin. There are more than two hundred records, and the only thing keeping the
pointers honest was that whoever wrote one was careful.

Careful is not a mechanism. Three ways a citation goes wrong, and all three are
silent:

* **a name that was never a record.** `docs/architecture/system-overview.md`
  carried a "recommended records" list from before this directory existed. It
  named seven decisions and numbered them from `0001`; six became records
  (`0002`–`0007`), and the first — an orchestrator runtime on "Node + BullMQ" —
  was never written, because the product turned out not to need one. When that
  list was corrected (`F1` in the backlog) the sentence became "`ADR-0001`–`0007`
  are all accepted or superseded", which reads as a record that had gone stale
  rather than a name that was never written, and two other documents repeated it.
  A reader who follows the citation finds nothing;
* **a record nobody can find.** A decision that is not a row in
  `ADRs/README.md` cannot be looked up, which is the whole reason the index
  exists;
* **a gap in the numbering.** An empty number is a name that was used and then
  lost — exactly how the `0001` case began.

The count, taken before this record was written: 216 records, all 216 listed in
the index, 217 distinct numbers cited across 1330 files scanned, and exactly one
of them with nothing behind it.

## Decision

### 1. A citation names a file

Every `ADR-NNNN` in a document, a source file or a test names a file in
`docs/architecture/ADRs/`. A citation is a promise that the decision can be read;
a promise nobody can check is worse than no citation at all, because the sentence
around it looks checked.

### 2. Every record is findable

Every record file is a row in `ADRs/README.md`, and the row's link names that
record's own file. A decision nobody can find is a decision nobody can appeal to.

### 3. The numbers are contiguous

The series runs from `0002` with no gaps. A number that is skipped is a name
somebody used and lost.

### 4. The gate checks it

`scripts/check-adr-references.mjs` implements those three rules — plus the index
links, which are the same promise as a citation — and runs as `check:adrs` inside
`pnpm verify`. It names the file, the line and the number, so a failure is a
place to go rather than a complaint.

### 5. One absent number may still be named

`ADR-0001` may be cited, because the documents that explain its absence have to be
able to name it. The allowance is a single entry in the check with its reason
written beside it — never a range, never a pattern — and the numbering rule is
unaffected, since the series starts where the records do.

## Consequences

* Adding a record means adding its index row in the same change; the gate says so
  instead of a reviewer having to notice.
* A decision nobody has made yet is spoken about in prose ("what this round
  decides"), not by a number that does not exist.
* Drift between what a document *claims* and what the register *says* stays a
  reader's judgement. This record is only about the pointers, which is the part a
  machine can hold.

## Named, not hidden

* **Not a retroactive record.** Writing `ADR-0001` today would invent a decision
  nobody made, put it out of order, and hand the next reader a record whose
  subject the product rejected.
* **Not a check on what a citation means.** It does not check that a mention
  points at the *right* record, nor that a record's `Status` line is true. Both
  are judgement, and the second is what an ADR is for.
* **Not a title check.** An index row's title is prose; the number and the link
  are the contract.

## Alternatives considered

* **Re-phrase every mention of the lost number so the token never appears** —
  rejected: the explanation becomes hardest to read exactly where it matters, and
  the next person writes `ADR-0001` again anyway.
* **An allow-list of "planned" numbers** — rejected: an exemption list is where
  drift hides. One historical case with its reason beside it is not a policy.
* **Check it by hand when a session ends** — rejected: it had been missed four
  times, and the audits that did look could not verify the sentences around the
  broken pointer.

## Compliance

* `scripts/check-adr-references.mjs` — the four rules, with the one allowance
  from §5 written out where it is used. `package.json` gains `check:adrs`, and
  `verify` runs it right after `check:docs`.
* The three passages that called `ADR-0001` a record now say it was never written
  up (the register's own note, `system-overview.md`, the backlog's `F1` entry),
  and `packages/orgdown-core/src/org/include.ts` cites `ADR-0002` §3 for the rule
  that packages reach storage through a port rather than calling it.
* The index's ordering was corrected in the same change: the `0002` row sat after
  `0005`.
* Measured both ways, by hand and then reverted: on this tree the check is green;
  deleting a record's index row, pointing an index row at the wrong file, and
  adding a mention of a number with no file behind it each make it fail by name.
