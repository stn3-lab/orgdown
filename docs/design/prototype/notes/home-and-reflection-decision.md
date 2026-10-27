# Decision: A Door, Not a Home; a Ritual, Not a Dashboard

## Context

Two questions kept returning in the prototype review:

1. Where does a person land when they open OrgDown?
2. What makes 回看 worth opening more than once?

The previous prototype answered the first with a workbench and the second with a
calendar plus an AI feed. Both answers added a surface to maintain. The
workbench competed with 随记 and 文稿 for the same attention; the feed produced
more material than the person could use. Neither answered the actual need at the
moment of arrival or reflection.

This note records the decision used by the current prototype. It supersedes the
“five destinations plus workbench” reading of ADR-0264 for the prototype only.
If the four-destination model enters the product, a new ADR should replace that
part of ADR-0264 rather than layering another option on top.

## Decision 1: The first launch is a door, not a dashboard

### What the person needs

On first launch, the person does not need a tour, a sample dashboard or a
personalised recommendation. They need to know:

- where the files will live;
- what the application may read and write now;
- what it may ask for later;
- how to capture something without finding a menu.

### The welcome page

`#/welcome` is a standalone page, not an overlay and not a card inside 随记. It
contains, in order:

1. The brand and one sentence: `你的文件留在这个文件夹。`
2. A workspace choice: `选择文件夹` and `打开演示工作区`.
3. A permission block: current read and write state, then `以后可申请：日历、
   通知、本地 agent`. There are no fake switches.
4. One line of fact: `纯文本 Org · 不创建账户 · 随时可迁移`.
5. Capture teaching: `随时按 ⌘⇧I 记一条；选中文字按 ⌘⇧S 连出处一起记。`
6. `开始使用`.

Choosing a folder shows the permission step before anything is considered ready.
Because the prototype cannot open a native directory picker, it says so and
offers the demo workspace through the same step. The path is rendered in 12px
mono. There is no marketing hero and no account.

### Returning

After the first run, the welcome page is not a home. Launch behaviour is a
setting with two options:

- `恢复上次的页面` (default): if a document was active, open it at its saved
  section. Deep links always win.
- `进入随记`: always land in 随记. If a previous document exists, the record's
  context rail shows one dismissible `继续工作` card naming the document, the
  section and the recency.

With no previous document, both options land in 随记. There is no third landing
surface.

### Why not a home screen

- A home screen must decide what is important before the person has said
  anything. That decision is either generic or fabricated.
- The most common launch intent is “continue” or “record”; both are one action
  from the door.
- A dashboard would duplicate counts already visible in 文稿, 待办 and 回看,
  and would create one more place to keep coherent.
- A recommendation card in the margin is enough to recover continuity without
  claiming to know the day's priority.

### Consequences

- The welcome page must carry the capture teaching, because the rail has no
  prominent capture button.
- The `继续工作` card depends on a real last-document position. If that position
  is missing, the card is absent rather than guessed.
- Startup preference is a real setting, not a modal on every launch.
- The model is harder to explain in a screenshot than a dashboard, but cheaper
  to trust and to maintain.

## Decision 2: 回看 is a five-minute ritual

### What the person needs

At the end of a week, the person does not need a feed. They need to see:

- what actually happened, including where the time went;
- what commitments were kept or missed;
- whether any material is ready to become something;
- at most one observation they did not already have.

The success condition is deliberately small: leave with 0–3 new objects, or one
sentence supported by evidence. Leaving with nothing is valid.

### Structure

`回看` opens on `时间`, followed by `整理` and `发现`.

**时间** answers “what happened” before asking for a decision. Four compact
statistics (records, deep work, promises kept, available windows) sit above a
month grid and a day panel. Plans, calendar events, deadlines, records and
subscriptions are distinguished by line style and a text label. The recommended
window shows the arithmetic that produced it. The calendar is not a separate
destination; it is the spatial reading of time inside 回看.

**整理** offers two or three proposals. Each names the records it considered,
shows the evidence, and opens a target document for review before anything is
written. `这次先不看` is reversible. There is no long “unprocessed” queue; the
full unused list is folded away.

**发现** offers at most one observation. It requires at least three records
across at least two days. Otherwise the view says
`这周还没有足够证据形成发现。` and offers `去整理`. There is no word cloud, no
heat map and no statistic that is not tied to a claim.

### Why the calendar moved here

- A calendar is not a fifth job. It is a way of reading the week's time.
- Keeping it as a destination forced a second navigation choice between “what I
  plan” and “what I did”, when the useful act is seeing both together.
- 待办 already links to `看这一周的时间 →`, so the time view is reachable from
  the moment a person asks where the week went.
- `⌘K` can still find “时间”, and the route is deep-linkable.

The risk is discoverability. The mitigation is that 回看 defaults to 时间 and
the task surface links into it. If daily use proves that people need a calendar
in the main navigation, that is evidence for a fifth destination later, not a
reason to pre-build one now.

### Why no backlog and no feed

A backlog turns reflection into administration: the person leaves with more
obligations than they arrived with. A feed turns reflection into consumption:
the person reads machine output and does nothing. Both feel productive while
moving the work elsewhere.

The ritual instead ends in a small, inspectable action:

- open a draft that already has evidence;
- accept one proposal;
- carry one observation into a document or a question;
- or close the view.

### Evidence rules

- A proposal must name the records it used.
- A discovery must meet the support threshold and show its dated evidence.
- A statistic must be derived from the dataset; if the derivation is absent, the
  statistic is removed.
- The prototype labels machine output `机器建议 · 不会写入` and never writes
  without an explicit acceptance.
- The demo does not claim that reflection has been “completed”, scored or
  synced.

### Consequences

- 回看 will sometimes be empty. That is a designed state, not a failure.
- The view is less impressive in a demo than an AI feed. It is also less costly
  to trust.
- The quality of 整理 and 发现 depends on the quality of capture. The product
  must not hide that dependency behind confident copy.
- Time statistics are only as good as the time entries. The demo says when a
  number is demo data.

## Related decisions

- Three destinations: 随记 / 文稿 / 待办. 回看 is a week card in the rail, not a
  fourth nav row; its surface still holds 时间 / 整理 / 发现.
- No file tree in the interface. Documents are a flat collection; `⌘P`, the
  library, and a material or backlink open a second document. Tabs appear only
  when two or more documents are open.
- Settings is a page. Chat is a persistent right dock. Capture is inline on
  随记 and an overlay elsewhere.
- `⌘N` is not used. Capture is `⌘⇧I` (blank) and `⌘⇧S` (selection).

See `notes/journeys.md` for the full journeys and `notes/design-system.md` for the
visual system.
