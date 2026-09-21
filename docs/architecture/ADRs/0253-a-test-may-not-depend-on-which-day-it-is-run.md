# ADR-0253: A Test May Not Depend on Which Day It Is Run

* **Status**: Accepted
* **Date**: 2026-09-21
* **Deciders**: OrgDown maintainers (found by running `pnpm verify` on a Monday:
  a test that had been green since it was written went red without a line of
  code changing)
* **Scope**: `apps/web/src/pages/InsightsPage.test.tsx`,
  `packages/orgdown-core/src/journal/paths.test.ts`; `ADR-0007` (a week is a
  file), `ADR-0194` (the same family: a suite that passed only east of UTC)

## Context

The gate was run for a status report on **2026-09-21, a Monday**, and one test
failed:

```
FAIL src/pages/InsightsPage.test.tsx > what is worth going back to >
  lets the agent propose a hierarchy, and writes it only when accepted
AssertionError: expected '#+TITLE: 2026-09-21\n\n* 2026-09-21\n…' to contain '#读书/方法'
```

Nothing had changed since the last green run four days earlier. What had changed
was the **weekday**:

* the test writes two entries — `dayOffset(0)` and `dayOffset(-1)` — and accepts a
  proposal that renames a tag on each;
* it then reads **one** file, the bucket of *today*, and expects both renamed
  tags in it;
* a week is a file (`ADR-0007`), so those two days share it on six days of the
  week and are two files every **Monday** — the day the week starts.

The application was right the whole time: each rename landed in the file that
holds the entry it is about. The test's assumption was wrong, and it was wrong
only on one day in seven.

The neighbouring test (`merges one tag into another, across the files that carry
it`) had the same confusion from the other side: it read `buckets[0]` — the
first file in `journal/`, sorted — and happened to pass on a Monday by asserting
against yesterday's file instead. It would have kept passing while measuring the
wrong thing.

## Decision

### 1. An assertion about an entry reads the file that holds **that entry's day**

The test file gains one helper:

```ts
const bucketOf = (day: string): string => {
  const [year, month, date] = day.split('-').map(Number);
  return resolveJournalBucket(new Date(year, month - 1, date, 9, 0), 'weekly').path;
};
```

and the two tests use it: the hierarchy test asserts each rename in its own
day's file (and checks the *other* file was untouched before the button was
pressed), and the merge test asserts the renamed entry in today's file plus the
fact that the file holding the merge's **target** is unchanged.

### 2. The rule that bit the test is pinned with fixed dates

`packages/orgdown-core/src/journal/paths.test.ts` gains a case on hard-coded
dates: **Sunday 2026-09-20 and Monday 2026-09-21 are different weekly files**,
and the six days inside one week are one file. A rule about which day it is must
not depend on which day the suite runs — that is what the whole record is about,
and it is now executable in the one place the rule itself lives.

### 3. Date-dependent *inputs* stay; date-dependent *assertions* do not

`dayOffset(0)`/`dayOffset(-1)` are how these tests say "today and yesterday"
without freezing the clock, and they are fine: the days are computed from the
same clock the application reads. What may not be derived from that clock is
**which file** a day lands in — that is a fact about the day, and every
assertion now asks it.

## Consequences

* The failing test passes on the Monday it was found on, and the two tests are
  date-independent rather than "green six days out of seven".
* Core is at **744 tests** (+1, the fixed-date case), web at **2325**.
* The gate caught this record before it existed: the first `pnpm verify` after
  the fix stopped at `check:adrs` with
  「`apps/web/src/pages/InsightsPage.test.tsx:70` 引用了 ADR-0253，但没有这条记录」 —
  citing a record that is not written is the failure `ADR-0218` added that check
  for, and the checks do interlock.

## Named, not hidden

* **Other tests read `buckets[0]` too**, and they are left as they are: each of
  those asserts `expect(buckets).toHaveLength(1)` in the same breath, so a second
  file makes them fail loudly rather than read the wrong one. The two fixed here
  were the ones without that guard.
* **Not every date-dependence is a defect.** A test that fails on the day it is
  run is one; a test that *asks the application* what day it is, and asserts
  about that same day, is the only way to test "today" at all.
* **Nothing here changes the application.** The failure was in a test's
  assumption about where entries land, and the week-boundary behaviour it
  assumed away is `ADR-0007` working as written.
* **It was found by accident.** Nobody ran the suite on a Monday until a report
  was asked for; the honest reading is that a green suite says "green on the day
  it was run".

## Alternatives considered

* **Pin the test's clock to a fixed date.** Rejected: these tests are *about*
  the current day ("today's streak", "today's file"), and freezing the clock
  would stop them from being about that. The rule they got wrong is pinned by
  fixed dates where it belongs — in the core test.
* **Make the two entries share a day.** Rejected: the test is about two
  *different* tags on two different days, and collapsing them would delete the
  case it exists for.
* **Change the fixture to daily buckets.** Rejected: weekly is the product's
  default and the layout `ADR-0007` describes; a test that only works on daily
  files would be testing a configuration nobody has.
* **Let it fail on Mondays and re-run on Tuesdays.** Rejected: a gate that is red
  one day in seven teaches people to ignore it, which costs more than the fix.

## Compliance

* `apps/web/src/pages/InsightsPage.test.tsx` (`bucketOf`, and the two tests),
  `packages/orgdown-core/src/journal/paths.test.ts` (the fixed-date case).
* `docs/product/zh-cn/backlog.md` (this round), `docs/architecture/ADRs/README.md`.
* `pnpm verify` stays the gate — and it was run on the day that found this.
