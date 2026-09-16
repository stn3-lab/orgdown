# ADR-0245: A Stage Table Cannot Call a Finished Thing Pending

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (found by reading `product-model.md` §6 while
  planning the next round: its `D` row named four backlog items as pending, and
  all four had shipped)
* **Scope**: `scripts/check-pending-claims.mjs` (new), `package.json`
  (`check:docs`), `docs/product/zh-cn/product-model.md` §6,
  `docs/product/zh-cn/backlog.md` (`B2`); the same family as `ADR-0175`
  (repeated text) and `ADR-0218` (dangling citations)

## Context

`docs/product/zh-cn/product-model.md` §6 stages the product, and an unfinished
stage lists what is left by naming the ledger's ids —
*『**待做**（登记在 `backlog.md`）：等待/挂起状态与"今天/接下来/本周"议程视图（`B1`）、
日历的 `:CALENDAR_UID:`/提醒/月视图拖动（`B2`）、计时的分摊与拆分（`B3`）、自动记录（`B4`，等插件宿主与定时）』*.

Measured before this record:

| Cited as pending | What the ledger said |
| :--- | :--- |
| `B1` | ✅ 已可用（`ADR-0146`） |
| `B2` | ✅ 往返已可用（`ADR-0148`）… and its own heading still said 「提醒仍未做」 although its body said the reminder had been verified working in round 59 |
| `B3` | 🟠 （"补一条"已可用… 其余仍未做） — one real item left |
| `B4` | ✅ 已可用（`ADR-0152`） |

So the stage table told a reader that four things were missing when three of them
had been finished for dozens of rounds, and the ledger's own headline for `B2`
contradicted its own body. This is the third member of a family this repository
has already ruled on twice:

* a register that repeats its own history is worse than no register
  (`ADR-0175`, `check:docs`);
* a citation that cannot be followed is a sentence that cannot be checked
  (`ADR-0218`, `check:adrs`);
* **a status claim that disagrees with the ledger is a plan built on a hole that
  is not there.**

## Decision

`scripts/check-pending-claims.mjs` reads every 「待做（登记在 `backlog.md`）」
list in the product model, collects the ids it cites, and fails when either:

1. an id has **no heading** in the ledger — a citation to nothing; or
2. that heading is marked **✅ or ⛔** — the two documents cannot both be true.

It is wired into `check:docs`, so `pnpm verify` runs it beside the repeated-text
check. Both files were brought up to date in the same round: `B2`'s heading now
says what its body says (three of the three available; the conflict screen is
refused with its reason), and the `D` row's ✅ half now names the records that
landed it (`ADR-0146`, `ADR-0148`, `ADR-0182`/`0183`/`0184`/`0189`, `ADR-0152`,
`ADR-0244`) with one item genuinely left (`B3`'s per-project rollup, which needs
"项目" defined first).

## Consequences

* **Falsifiable, measured and reverted**: putting `B4` back into the `D` row's
  pending list makes the check fail with
  「阶段表把「B4」列在待做里，账本里的 B4 已经写着：自动记录（activity）— ✅ 已可用（`ADR-0152`）」
  and the sentence that says why both cannot be true. It passes again when the
  row is restored.
* It found the real state on its first run — `B1`, `B2` and `B4` — which is how
  the two documents were found to disagree rather than suspected of it.
* A citation to an id nobody wrote fails too, for the reason `ADR-0218` gives
  about `ADR-0001`: a reference that cannot be followed is not evidence.
* `pnpm verify` stays the gate; this adds one cheap read of two files to
  `check:docs`.

## Named, not hidden

* **It checks the machine-readable half only.** Whether the *prose* of a stage
  row is true (「✅ 大部分已实现：…」) is a reader's judgement; what is mechanical is
  the list of ids and the ✅/⛔ marks beside them.
* **Only the `待做（登记在 backlog.md）` lists are read.** A stage row that
  describes missing work in prose, without citing an id, is not covered — and
  today only the `D` row uses the shape at all.
* **It does not check the ledger against the code.** Whether `B3`'s remaining
  item is really unfinished is answered by the ledger's own evidence and by the
  rounds that measured it, not by this script.

## Alternatives considered

* **Fix the two documents and stop there.** Rejected: the drift took dozens of
  rounds to appear and nothing would have caught the next one — which is the
  same argument `ADR-0175` and `ADR-0218` were both decided on.
* **Generate the stage table's pending list from the ledger.** Rejected: the
  table is prose a person reads, and generating one column of it would make the
  rest look generated too — the ledger already has a machine-readable shape
  (headings and marks) for anything that needs one.
* **Extend `check:adrs` instead of a new script.** Rejected: that check is about
  citations between records and the index; this one is about two product
  documents agreeing on status, and a check that does two unrelated things is
  harder to explain than two checks that each do one.

## Compliance

* `scripts/check-pending-claims.mjs`, `package.json` (`check:docs`).
* `docs/product/zh-cn/product-model.md` §6 (the `D` row),
  `docs/product/zh-cn/backlog.md` (`B2`'s heading).
* `docs/product/zh-cn/backlog.md` §维护 records the rule and this record.
* `pnpm verify` stays the gate.
