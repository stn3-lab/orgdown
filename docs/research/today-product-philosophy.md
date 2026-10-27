# Why OrgDown Rejected a Separate Today Layer

> Status: historical product research. `ADR-0263` accepted Today as the home on
> 2026-10-25; `ADR-0264` superseded it on 2026-10-26. The current contract is to
> restore the active document and position, otherwise open **随记**.
> Date: 2026-10-25, revised 2026-10-26.
> Scope: why the Today hypothesis was considered, what the evidence supported,
> and why it did not justify a third start surface.
> No application code is changed by this note.

## 1. The historical question

The original question was:

> What should OrgDown show when a person opens it without a deep link?

Several answers looked plausible:

* open the dated record and let the person write;
* restore the work that was interrupted;
* open a small Today surface that recommends what to continue;
* open a dashboard containing captures, notes and tasks;
* open a daily planning ritual;
* open a library or workspace selector.

The research deliberately separated two questions that are easy to conflate:

1. Which surface receives the person on launch?
2. Which destination receives a new object when no location is chosen?

Products can make different choices for those questions. Trilium, for example,
can send a new note to an Inbox without proving that the Inbox should own the
launch screen.

## 2. What the product evidence established

The useful evidence came from products with observable, documented behavior.
These observations remain valid even though OrgDown no longer adopts Today as a
surface:

| Product pattern | What it demonstrates | What it does not prove |
| :--- | :--- | :--- |
| Things: Today is a finite commitment | Committed work should be selective; future work can hibernate | A knowledge tool needs a second task list on its home |
| Sunsama: daily planning is a ritual | Planning benefits from a deliberate beginning and end | A passive home page should contain a full planning ritual |
| Logseq: Journals is the default entry | A dated record can be a complete home | OrgDown should duplicate its record as an extra daily page |
| Apple Journal: suggestions remain optional | Recommendations can lower choice cost while preserving agency | The home should become an AI feed |
| OneNote: restore the last notebook and page | Exact restoration is a mature and valuable contract | A resume card is better than reopening the work directly |

The expanded first-screen review added journals, notebooks, libraries, recent
content hubs, mixed shelves, capture-first tools, collaborative workspaces and
canvases. Their behavior is compared in
`docs/research/first-screen-contracts.md`.

The conclusion was not that one of these products had found the universal home.
It was that all of these contracts can ship because they answer different jobs.
OrgDown had to choose the smallest contract that served its own jobs.

## 3. The first hypothesis

`ADR-0263` proposed a narrow Today surface:

> After an interruption, return the person to one valuable unfinished object
> and explain why it is worth continuing now.

This was an improvement over a general dashboard. It rejected several tempting
but harmful combinations:

* a second timeline;
* a second task manager;
* a statistics page;
* a streak or productivity score;
* an AI feed;
* a queue that had to be cleared;
* a page that created durable structure without an explicit action.

The hypothesis also separated resume from resurfacing. Restoring an interrupted
document is not the same job as finding a pattern in six months of material.
That distinction remains important.

## 4. Why the Today layer was rejected

### 4.1 Exact restoration already owns re-entry

The strongest re-entry evidence points to the exact stopping point, not merely a
recent-file list. The current source already has the information needed to
restore the active document and saved position.

Inserting Today between launch and that document adds one decision without
adding a new source of truth, action or job:

```text
launch -> Today -> resume card -> same document
launch -> same document
```

The second path is shorter, more honest and equally explainable.

### 4.2 The record already owns the empty and orienting state

When there is no work to restore, **随记** is a real object rather than a
dashboard. It already provides:

* immediate capture;
* recent records;
* search and recovery;
* promotion into tasks and notes;
* a place for evidence-backed resurfacing.

A separate Today empty state would either duplicate the record or invent filler.
Neither outcome creates a durable product job.

### 4.3 Reflection is not a launch surface

Organising material and discovering patterns are deliberate activities:

* **回看 · 整理** asks what to do with unused material now;
* **回看 · 发现** asks what the accumulated evidence shows across time.

Both need comparison, evidence and room to inspect sources. They do not need to
interrupt every normal launch. Keeping them as one explicit destination also
removes the earlier choice between separate 回顾 and 洞察 navigation names.

### 4.4 A quiet card is not a miniature home

The record may show one sidebar reflection card, but only when the workspace
contains a meaningful statement supported by evidence. For example:

```text
过去 7 天
23 条随记 · 5 篇文稿
“注意力预算”在 12 条随记里反复出现。
```

The card opens 回看 · 发现. It is not a badge, streak, completion score, queue or
generic encouragement. If no meaningful signal exists, it is absent.

## 5. The accepted contract

`ADR-0264` records the current decision:

1. an explicit deep link or query string wins;
2. otherwise, restore the active document and saved position;
3. otherwise, open **随记**;
4. the brand action opens **随记**;
5. `⌘N` / `Ctrl+N` opens quick capture from any surface.

The primary navigation is:

**随记 · 文稿 · 待办 · 日历 · 回看**

There is no Today page, navigation row, shortcut or `/today` route. The word
**今天** remains valid calendar language for a date, due date, planned day or the
tasks list **我的今天**.

The five ordinary starts are now covered without a third home:

| Moment | First useful surface |
| :--- | :--- |
| I was writing something and stopped | The same document at the same position |
| I have a new thought | Quick capture, which writes into 随记 |
| I do not know what to do | 随记, including its evidence-backed reflection card when available |
| I want to see what changed over time | 回看 · 发现 |
| I need to decide what to do with loose material | 回看 · 整理 |

## 6. What remains useful from the Today research

Rejecting a standalone Today surface does not discard the findings:

* **Finite commitments:** Things' discipline belongs in 待办, not in a second
  list on the home.
* **Planning rituals:** Sunsama's sequence can inform a deliberate planning
  mode; it should not run passively on every launch.
* **Daily pages:** a dated page remains a valid reading of the record, but it
  does not need to become a separate product layer.
* **Optional suggestions:** Apple Journal's evidence supports explainable,
  dismissible recommendations. It does not support a feed.
* **Interruption:** exact restoration remains the highest-quality re-entry
  mechanism and is now applied directly.
* **Resurfacing:** reuse, decisions and deletion remain legitimate outcomes of
  回看, not obligations to clear a queue.

These are constraints on future tasks, planning and reflection features. They
are not arguments for restoring Today.

## 7. Verification of the decision

The prototype and future implementation are consistent with the decision when:

* a fresh launch with no active document shows 随记;
* a launch with an active document restores that document and position;
* the brand action shows 随记;
* the rail contains exactly 随记 / 文稿 / 待办 / 日历 / 回看;
* no current page, shortcut or route exposes Today;
* 回看 exposes URL-addressable 整理 and 发现 views;
* the reflection card shows real evidence or is absent;
* doing nothing on any recommendation writes no data.

The application still needs implementation work to merge Review and Insights and
to finish aligning the rail. The prototype is the design direction; it does not
claim that the application already implements every item above.

## 8. References

The numbered evidence is in `docs/research/references.md`. First-screen
comparisons are in `docs/research/first-screen-contracts.md`; user pain evidence
is in `docs/research/user-pain-evidence.md`. The authoritative product decision
is `ADR-0264`.
