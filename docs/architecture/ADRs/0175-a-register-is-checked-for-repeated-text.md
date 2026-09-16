# ADR-0175: A Register Is Checked for Repeated Text

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (found while updating `module-map`'s `F-IA-005` row)
* **Scope**: `scripts/check-duplicated-blocks.mjs` (new), `package.json`
  (`check:docs`, and `verify`'s chain), `README.md`, `docs/guides/ui-probes.md`
  (the stub-agent recipe, added in the same round);
  `docs/product/zh-cn/backlog.md` §维护 (the rule written down)

## Context

The registers under `docs/` grow by **appending**: a feature lands, and a
paragraph goes into the row (`module-map.md`), the section (`backlog.md`) and the
feature document that describes it. That is the intended shape — the register is
how the next person learns what is true without reading the code.

Twice in one session, an append left its paragraph in a row more than once. The
second time was measured: `module-map.md` had **seven** rows with a repeated
block — `ADR-0166`'s paragraph five times in the `F-IA-005` row, and
`ADR-0163`/`0164`/`0165`/`0168`/`0169` twice each. The longest row had grown to
16,272 characters, a third of it copies.

The damage is not cosmetic. `module-map`'s rows carry **state**: the copy count
decided how many times a row said "未做：新兴主题、内容缺口仍是每次一问" *after*
those features had shipped, so a reader checking the row was told five times that
done work was not done, and the row's real "what is left" was buried inside its
own duplicates. A register that lies is worse than no register, and nothing in
the gate was looking: `check:secrets` reads for credentials, `lint` reads code,
`test` reads behaviour, and no test reads the prose.

## Decision

**One more step in the gate, and a narrow rule inside it.**

`scripts/check-duplicated-blocks.mjs` scans every `.md` file in the repository
(skipping `node_modules`, `dist`, `out`, `.git`, `coverage`) and fails when a line
contains a block of **at least 120 characters immediately followed by an
identical copy of itself**:

```
docs/architecture/module-map.md:110 — 200 characters repeated
```

It is wired into `verify` as `check:docs`, before `lint`: it takes 0.1s and it
catches exactly the shape that left those rows. The rule is deliberately narrow:

* **adjacent**, so two clauses of one list that share a long prefix are writing,
  not a copy — the first version of the check failed on the `F-IA-005` row for
  precisely that reason, and the rule was tightened rather than the row mangled;
* **120 characters**, so a phrase repeated for emphasis inside a sentence is not
  a finding;
* **per line**, because these registers are one paragraph per row, and a document
  legitimately repeating a heading in two sections is not a defect.

The seven rows were repaired by keeping the first copy of each repeated block and
dropping the rest — verified by the new check, by the row's table shape (still
five separators), and by reading the tails of all seven.

## Consequences

* **The gate grew a step, and that is the point of writing this down**: `verify`
  was 密钥扫描 / lint / 类型 / 测试 / 构建; it is now those five plus a check on the
  documents' own integrity. Anyone reading `README.md` or §维护 of the backlog
  sees the new step named.
* **The registers shrank where they had been lying**: `module-map.md` lost 24,725
  characters of duplicated text across seven rows. No information was removed —
  every deleted block was byte-identical to the copy kept.
* **A near-miss is recorded, not hidden**: the check's first version flagged a
  200-character shared prefix between two different "未做" clauses in the
  `F-IA-005` row. That is a false positive of the *rule*, so the rule was
  tightened to adjacency; deleting that text would have deleted a distinct list
  of remaining work.
* **What this does not catch**: a paragraph appended into a *different* row, or
  the same sentence reworded — both are matters of reading, and the answer to
  them is the review, not a script.

## Alternatives considered

* **Fix the rows and stop there.** Rejected: it had already happened twice in one
  session, and both times the damage was invisible until somebody read the row
  closely.
* **A test instead of a gate step.** Rejected: no package owns `docs/`, so the
  test would have lived somewhere it does not belong and still be part of `test`
  — a gate step by another name, with a worse home.
* **Scan for repeated text anywhere in a file, not per line.** Rejected: real
  documents repeat headings, table headers and code samples between sections;
  the observed defect is always within one paragraph-shaped line.
* **Have the appending tool own the whole cell (regenerate it from a template).**
  Rejected for now: the registers are written prose, and a generator would have
  to invent the sentences this project deliberately writes by hand.

## Compliance

* `node scripts/check-duplicated-blocks.mjs` — green on the repaired tree, and it
  fails with a file and line number when a ≥120-character block is pasted twice
  (checked by putting one into `docs/` and taking it out again).
* `pnpm run verify` — the whole gate, with `check:docs` in it.
* The seven repaired rows — the table shape, and the tails of all seven, were
  read after the rewrite.
