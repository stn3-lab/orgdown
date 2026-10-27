# User Pain Evidence for Capture, Re-entry and Resurfacing

> Status: research evidence for capture, re-entry and resurfacing. The final
> launch contract is recorded in `ADR-0264`: restore the active document and
> position, otherwise open **随记**; there is no standalone Today surface.
> Date: 2026-10-25.
> Scope: user-reported failure modes. This note does not treat comments as
> prevalence data and does not change application code.

## 1. Research question

The useful question is not "which product has the best home page?" It is:

> Which recurring human problems make a knowledge tool fail in ordinary use,
> and which surface should own each problem?

The evidence supports five distinct pain clusters:

1. capture costs too much attention;
2. accumulated material becomes difficult to retrieve;
3. maintaining the system becomes a second job;
4. interrupted work is difficult to resume;
5. old material is difficult to meet again and decide whether to keep.

These problems are related, but they do not have one shared solution. Treating
them as one dashboard requirement creates a sixth problem: the home page itself
becomes another queue to manage.

## 2. Method and limits

The primary user evidence in this note is a set of public Hacker News comments
collected on 2026-10-25. Each comment was fetched through the Hacker News
Algolia item API and checked for author, creation time and the canonical
`https://news.ycombinator.com/item?id=<id>` address.

The comments are:

* self-selected;
* often written by unusually engaged tool users;
* retrospective and not measured;
* useful for discovering failure modes and user language;
* not evidence of how common a problem is.

The evidence is therefore used to form hypotheses and design constraints. It
does not establish a universal root need, a market preference or a causal link
between a product's home page and its success.

Official product behavior is reviewed separately in
`docs/research/first-screen-contracts.md`. Product behavior proves that a
contract can ship; it does not prove that the contract is desirable.

## 3. Evidence

| ID | Context | What the person reported | Product implication |
| :--- | :--- | :--- | :--- |
| R117 | About 6000 notes in Apple Notes and Obsidian | The system became "overwhelming and pointless"; most notes did not need to be separate, curated objects and could have been a journal entry. | Do not require every capture to become a durable note. Preserve the dated record and make promotion optional. |
| R118 | A three-month update on PARA | Proactive archiving fell behind, while just-in-time organization remained useful: "I can organize just the notes that I'm about to use." | Organize material when it is about to be used, not as a continuous maintenance obligation. |
| R119 | A two-tier note-taking practice | Use one fast, simple place to jot things down, and a second structured place for material that matters; pull items across deliberately. | Capture and durable structure can be different states in one product. A second application is not required. |
| R120 | Nearly 15000 Evernote notes | Search did not account well for recency or frequency, organization became clunky, and the library became "a pile." | Search quality, recency and a path back to active work matter more than adding another hierarchy. |
| R121 | Years of GTD practice | "It's easy to fall in love with tools"; each layer of system maintenance created another anxiety; a concrete next action reduced activation energy. | Show a small, explainable next action. Do not turn unfinished counts into a guilt score. |
| R122 | Interrupted solo development work | Restoring the exact stopping point avoided "looking for a problem/rabbit hole." | Re-entry needs the exact note, section or task, not merely a list of recent files. |
| R123 | Long-term Evernote use | The person expected to revisit almost none of the notes and relied on keyword search, while also finding search unreliable. | Search is necessary but insufficient. Resurfacing must be a separate mechanism. |
| R124 | A Markdown coding journal | The notes were a "working memory dump"; zero friction to write mattered more than discoverability. | Capture must accept ephemeral, unstructured material without demanding a future use case. |
| R125 | After trying several PKM systems | Rigid systems became tiring; most notes were "write once, read never"; an inbox/archive split plus search was enough. | A low-maintenance archive is a valid end state. Not every capture needs review or promotion. |
| R126 | A discussion of incremental note-taking | Calling notes a "source of truth" creates an update commitment that suppresses capture; recent working notes are often the most useful. | Capture must not imply a durable maintenance promise. Recency is a legitimate re-entry signal. |
| R127 | A request for a personal logging tool | The capture surface should appear immediately, accept the thought and disappear; grouping can be prompted later; tags should be optional. | Separate capture from classification in time as well as in space. |
| R128 | Keeping creative thoughts | Notes written earlier were never revisited until the person established a deliberate daily review habit. | Resurfacing needs an intentional mechanism; capture alone does not create reuse. |
| R129 | A discussion of Roam and Obsidian | Opening a random old note was useful for rediscovering material. | Random or contextual resurfacing is viable, but it should not outrank unfinished work in a re-entry surface. |
| R130 | A request for better PKM resurfacing | Random old notes helped the author rediscover or cull information. | Resurfacing must support both reuse and deletion. Attention is not the only successful outcome. |
| R131 | A paper-notebook practice | The hard part was not recording but resurfacing old information; "processing and triage" required deliberate effort. | Capture, re-entry and triage are three separate jobs with different interfaces. |

## 4. Pain clusters

### 4.1 Capture friction

The person is often trying to protect a thought before it disappears, not to
start a document. Classification, mandatory titles, required destinations and
the possibility of creating an ongoing maintenance obligation all raise the cost
of capture.

Evidence: R117, R119, R124, R126, R127.

Design consequence:

* capture starts with the caret in the writing field;
* the default action records the words and keeps the original;
* structure and hand-off are offered after the record exists;
* "leave it untouched" remains a valid outcome.

### 4.2 Accumulation and retrieval

At small scale, recency is enough. At larger scale, a chronological stream and
keyword search are not enough by themselves. People report both a loss of
relevant results and an inability to distinguish active material from an
undifferentiated pile.

Evidence: R120, R123, R126.

Design consequence:

* recency and frequency must be visible ranking inputs, not hidden guesses;
* search results need enough context to distinguish near-duplicates;
* the product should provide a path from a search result back to its source and
  current work.

### 4.3 Maintenance becomes the work

A system that asks people to archive, tag, link, review and update every item
eventually competes with the work the system was supposed to support. Guilt and
avoidance follow when unfinished material is presented as a queue.

Evidence: R117, R118, R121, R125.

Design consequence:

* counts are evidence, not obligations;
* no surface requires "inbox zero";
* organization can happen just in time;
* AI may suggest a grouping but must not silently create structure.

### 4.4 Interruption and re-entry

After an interruption, the expensive step is reconstructing the previous
context. A recent-file list is weaker than the exact place where work stopped and
the unresolved question that was still open.

Evidence: R122, R126.

Design consequence:

* restore the active document and saved position directly;
* preserve enough context to identify the exact section, task or unresolved
  question;
* do not insert a resume card between launch and the work itself;
* keep recency as a legitimate signal, not a guess hidden from the person.

### 4.5 Resurfacing and triage

People may never revisit most of what they capture. When old material does
return, the useful outcome can be reuse, a decision, or deletion. Randomness and
context can both help, but neither replaces deliberate triage.

Evidence: R123, R128, R129, R130, R131.

Design consequence:

* resurfacing belongs in 回看 · 整理 and 回看 · 发现 as well as contextual
  suggestions;
* every resurfaced item must explain why it appeared;
* dismissal and deletion are valid outcomes;
* the launch surface should not become a random feed or a full review session.

## 5. The four stable jobs

There is no single universal root need. OrgDown serves four stable jobs, with
trust as a cross-cutting condition:

| Job | User question | Primary owner | Not owned by the launch surface |
| :--- | :--- | :--- | :--- |
| Preserve what was noticed | "Can I get this out of my head now?" | 随记 capture | A mandatory classification step |
| Recover material later | "Where is the thing I remember?" | Search, 随记 and 回看 | A full search-results page |
| Turn material into a decision or deliverable | "What am I making from this?" | 文稿 / workbench, 待办 and 日历 | Automatic promotion or completion |
| Keep the tool from becoming the work | "Can I trust this without maintaining it constantly?" | The whole product | Counts, streaks or a queue to clear |

Cross-cutting trust condition:

> The application may recommend, but it must not silently write, move, complete
> or promote a durable object.

This model explains why one page cannot satisfy every job. A screen optimized
for immediate capture should get out of the way. A screen optimized for
re-entry should help someone reconstruct context. A review surface should make
comparison and triage possible. Combining those modes at equal weight makes each
one slower.

## 6. Contract for launch and reflection

The launch contract is:

1. an explicit deep link or query string wins;
2. otherwise, restore the active document and saved position;
3. otherwise, open **随记**;
4. the brand action opens **随记**;
5. quick capture remains one shortcut or one visible dock away.

The record's default state contains:

* the capture dock;
* recent records;
* search and recovery;
* promotion paths into tasks and notes;
* one quiet reflection card only when the workspace has a specific,
  evidence-backed statement to show.

Reflection has one destination and two views:

* **回看 · 整理** processes, promotes, defers or dismisses unused material;
* **回看 · 发现** presents a recurrence, connection or gap with its supporting
  records and dates.

The product does not contain:

* a standalone Today page, navigation row, shortcut or route;
* a second full timeline;
* a second task manager;
* a statistics dashboard;
* a productivity score;
* an AI feed;
* a quote or streak that fills empty space;
* automatic durable writes.

## 7. Falsifiable tests

| Test | Given | Expected |
| :--- | :--- | :--- |
| Exact resume | A document was edited 90 minutes ago and has a saved position | A launch without a deep link opens that document at the saved position |
| Empty launch | There is no active document and no deep link | **随记** opens with the capture dock |
| Time pressure | A meeting starts in 40 minutes and changes what can be finished | It stays in 待办 or 日历; launch does not insert a planning dashboard |
| Capture without structure | One recent capture and no unfinished work | Capture saves before asking what it should become; promotion is reversible and leaves the original |
| Quiet reflection | No meaningful recurring theme, connection or gap exists | The sidebar reflection card is absent; no quote, streak or statistic fills its place |
| Review separation | The person deliberately opens 回看 | 整理 and 发现 are mutually exclusive, URL-addressable views of one surface |
| Dismissal | A recommendation is dismissed | No file is written or moved; the recommendation is recoverable |
| No hidden writes | The person opens the product and does nothing | No note, task, promotion, completion or calendar item is created |
| Navigation | The workspace is ready | The rail contains exactly 随记 / 文稿 / 待办 / 日历 / 回看 and no Today destination |

## 8. Evidence gaps

This note does not include:

* interviews with OrgDown users;
* representative survey data;
* usage telemetry;
* a diary study;
* a controlled comparison of launch variants.

Academic retrieval was attempted but not used. Crossref returned metadata for
Mark et al., *The cost of interrupted work*, without an abstract; the UCI PDF
timed out; the eScholarship PDF returned an empty file; and the PubMed
prospective-memory page required a cookie. These failures are recorded in
`docs/research/references.md`; no behavioral conclusion is drawn from them.

The next useful evidence would come from prototype tasks that measure:

* time to resume the previous object;
* accuracy in returning to the exact section;
* whether an evidence card helps a person decide to enter 回看;
* whether a hidden card feels trustworthy rather than unfinished;
* whether 整理 and 发现 are distinguishable before the person opens either.

## 9. References

The numbered comments are R117-R131 in
`docs/research/references.md`. Official first-screen behavior is in
`docs/research/first-screen-contracts.md`. The historical Today research and
final rejection are in `docs/research/today-product-philosophy.md`. The
authoritative decision is `ADR-0264`.
