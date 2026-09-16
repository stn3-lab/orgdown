# ADR-0235: The Probes and Their Register Agree

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (after a run of rounds that added a probe per
  promise: the corpus passed fifty files, and nothing was keeping the register
  and the directory in step)
* **Scope**: `scripts/check-probes.mjs`, `package.json` (`check:probes` in the
  gate), `docs/guides/ui-probes.md`; `ADR-0218` (the same guard for the decision
  register), `ADR-0175` (the first guard this repository added for its own
  registers)

## Context

`docs/guides/ui-probes.md` is how a reader finds out that a question about the
interface has already been measured, and how to measure it again. Its table is a
promise in **both directions**:

* every probe in `scripts/` is a row somebody can run;
* every row names a file that exists.

Reading either side alone cannot show a break. A probe with no row is a
measurement nobody will run again — it is not part of the habit, so it rots
quietly; a row whose file has been deleted sends the next person to a command
that does not exist. This corpus grew from a handful to **fifty** files in the
rounds where "measure the promise" became the habit (`ADR-0220`–`ADR-0234`), and
nothing was watching.

`scripts/ui-probe.mjs` is not a probe: it is the runner every browser probe goes
through, and the prose above the table documents it. The check says so rather
than pretending a runner is one of its own questions.

## Decision

### 1. Both directions are checked, in the gate

`scripts/check-probes.mjs` reads the probe files and the register's rows and
fails, by name, when either side is missing an entry. It runs as `check:probes`
inside `pnpm verify`, right after `check:adrs` — the two registers that have a
mechanical twin.

### 2. It is falsifiable in both directions

**Measured**:

* a stray `scripts/.tmp-stray-probe.mjs` fails with
  「.tmp-stray-probe.mjs 没有进 docs/guides/ui-probes.md 的表格：没人会再跑它」;
* a row naming a file that does not exist fails with
  「docs/guides/ui-probes.md 列了 nonexistent-probe.mjs，但 scripts/ 里没有这个文件」.

Both were reverted, and the check is green on the corpus as it stands:
**50 probes, each in the register, each row with a file**.

## Consequences

* Adding a probe now means adding its row in the same change, or the gate says so.
  That is the same discipline `ADR-0218` gave the decisions, applied to the
  measurements.
* The register cannot quietly become a museum: a probe whose file is gone is a
  failure rather than a broken command in a document.
* The habit this project has built — a promise, a probe, a measurement — has its
  own guard, so the *next* promise is one edit away from being held rather than
  one explanation away from being forgotten.

## Named, not hidden

* **Not a check that a probe still passes.** That is what running it is for, and
  the whole corpus is run by hand after changes that touch the interface (the
  sweep that produced this record is the pattern: `PASS`/`FAIL` per probe, with
  the count at the end). A gate that ran all fifty in CI would be a different
  decision about time.
* **Not a check of what a row *says*.** The one-line description is prose, and a
  stale sentence in a row is a reader's judgement — the same boundary `ADR-0218`
  draws for a decision's title.
* **Not the runner.** `ui-probe.mjs` is documented in prose; the check names it
  so the exclusion is deliberate rather than an oversight.

## Alternatives considered

* **Adding `check:probes` to `check:docs`.** Rejected: `check:docs` is the
  duplicated-text guard, a different kind of question; the gate can afford one
  more named step, and a failure should say which register it is about.
* **A test in the web suite.** Rejected: the question is about files in two
  directories, and a `vitest` file would have to read the repository anyway —
  which is what a check script is for.
* **Leaving it to review.** Rejected: this repository has already learned, twice
  (`ADR-0175`, `ADR-0218`), that a register nobody checks drifts.

## Compliance

* `scripts/check-probes.mjs` — green on the corpus: 50 probes, both directions
  covered.
* Both mutations above were measured and reverted.
* `pnpm verify` runs it as `check:probes`, and **the whole corpus was run by hand
  afterwards as the round's validation: 50/50 passed**, each probe printing what
  it measured — from `accessible-controls-probe.mjs` (14s) to
  `workspace-archive-probe.mjs` (4s), including the packaged-application ones
  (`editor-keys` 34s, `shortcut` 36s, `note-review` 41s). That is the strongest
  evidence this repository has that the promises measured in `ADR-0220`–`ADR-0234`
  still hold together rather than one at a time.
