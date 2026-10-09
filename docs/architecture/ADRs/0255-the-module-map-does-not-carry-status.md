# ADR-0255: The Module Map Does Not Carry Status

* **Status**: Accepted
* **Date**: 2026-10-09
* **Deciders**: OrgDown maintainers (found by auditing the ledger's rows against
  the code, one row at a time)
* **Scope**: `docs/architecture/module-map.md`; the ledger's `B2`, `B3`, `B6`,
  `B7`, `E4`, `A7`; the same family as `ADR-0175` (text that repeats itself),
  `ADR-0218` (a citation that cannot be followed) and `ADR-0245` (a register that
  calls a finished thing pending)

## Context

The audit ran the other way round from usual: 55 ledger rows were read against
the code, and **no row claimed something the code did not have**. What it found
instead sat one level down, in the document the ledger's rows cite as their 出处.

`module-map.md`'s rows each ended in a 「未做」 list. Measured:

* the `F-TPM-007` row listed **five** things as pending — 按标签/项目分摊, 把一条
  计时挪到别的任务, 把一条拆成两条, `CLOCKSUM`, 日历视图 — and all five had
  shipped (`ADR-0184`, `ADR-0182`, `ADR-0183`, `ADR-0189`, and the calendar's own
  `clockRecords` source that `B3` recorded as an expired registration). One item
  remained: a per-project rollup, which needs "项目" defined first;
* the calendar row still listed 提醒 and 月视图内拖动 as pending **inside the same
  clause that said 「月视图内拖动早已可用」** — a cell disagreeing with itself;
* the `F-IA-005` cell (**8,231 characters**, one table row) carried the same
  pending note **three times**, appended by three rounds in a row, two of them
  word for word.

The mechanism is the file's shape: a cell is *appended to*, never rewritten, so
when a later round finishes part of a list it says so beside it (「已做、见上」)
rather than removing the item. That is honest in intent and unreadable in
effect, and the list keeps growing while the truth moves.

## Decision

### 1. A row says where a thing lives; the ledger says what is left

When a module-map row needs to say what is still missing, it **cites the
ledger's id** — `B7` for the `((块ID))` family, `B3` for the time-record
rollups, `B2` for the calendar row, `B6` for `F-IA-005`, `E4` and `A7` for the
plugin work — and does not enumerate the items itself. The ledger is the
register with guards (`check:docs`, `check-pending-claims`, `check:adrs`); the
map is a dossier, and a dossier that also claims status is a second source of
truth that nothing checks.

### 2. The rows that enumerated were rewritten in this round

Six rows and one repeated cell: the five shipped items come out of `F-TPM-007`
(the per-project rollup stays, pointing at `B3`), the calendar row's clause
becomes a sentence that points at `B2` and keeps only the decision that is
stable (the conflict screen is refused, with its reason), and the three copies
in `F-IA-005` collapse into one pointer at `B6`.

### 3. The rule is written in the file's own header

So that the next writer does not re-add a list, the rule and the reason (with
the `CLOCKSUM` example) sit under the title, before any row.

## Consequences

* The module map can no longer disagree with the ledger about what is pending —
  not because it is checked, but because it no longer says.
* The ledger's own guards are unchanged and still the only status checks in the
  tree; this record adds none.
* Eight `已可用`/`已做` markers that sat inside pending lists are gone with the
  lists they were patching.

## Named, not hidden

* **No new check, and this is the measured reason.** The two shapes were tried
  on the real file: a guard on 「a 未做 clause may not contain 已可用/已做」 has no
  mechanical boundary — the sentence *after* the list says 「**悬停预览已可用**」 in
  the very row that prompted this, so the guard would fire on prose that is not a
  pending claim — and an id rule (`a pending clause must cite a ledger id`) has
  nothing to bind to, because most items in these lists have no ledger row (the
  ledger's rows are aggregates; `CLOSED:` 时间戳's remainder is 界面里编辑关键词集,
  which no row tracks).
* **The file still carries historical status prose** — 「提醒已可用」,
  「已做、见上」, the ADR citations beside shipped work. Those are the record of
  what happened, not claims about what is pending, and they stay. This record
  removes the restatement that misleads, not the history.
* **The `F-IA-005` cell still holds three copies of the `ADR-0202` paragraph**
  that followed each of the three pending notes. Collapsing those is an
  editorial job of its own; `check-duplicated-blocks` (`ADR-0175`) only sees
  **adjacent** repeats, and these are 1,600 and 2,266 characters apart.
  Registered here rather than half-done in the same round.
* **The ledger's 出处 sentences now describe what a row *used* to list.** Six
  rows say things like 「`module-map` 的计时行"未做"：按标签/项目分摊、…」, and
  that text is gone. Read as provenance — where this item came from — the
  sentences are still true; they are no longer a place a reader can go to check
  a status, which is the point of this record.
* **Nothing here makes the map correct.** It makes the map unable to lie about
  status.

## Alternatives considered

* **Add a check instead of changing the writing.** Rejected on the two
  measurements above: a shape guard would false-positive on the file's own
  correction style (four cells today), and the id rule has nothing to bind to.
  A check that cannot fail on the real defect is worse than none, because it
  reads like coverage (`ADR-0245`'s own words about building a plan on a hole).
* **Generate the pending lists from the ledger.** Rejected in `ADR-0245` and
  still rejected: the ledger's rows are not one per module-map cell, and a
  generated column would make the ungenerated prose beside it look generated.
* **Delete the `未做` clauses entirely, leaving no pointer.** Rejected: the
  ledger's rows cite them as 出处, so a reader following a citation would arrive
  at a cell that says nothing about it. A pointer keeps the citation walkable.
* **Rewrite every status mention in all 31 rows.** Rejected as scope: the
  claims that *lie* are the pending lists, and there were six (plus the repeated
  cell). The rest is history, and this record says why it stays.

## Compliance

* `docs/architecture/module-map.md` (the header rule, five rows, the `F-IA-005`
  cell).
* `docs/architecture/ADRs/README.md`.
* `pnpm verify` stays the gate; no check was added or changed.
