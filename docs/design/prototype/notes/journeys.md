# User Journeys

## The person

The prototype is designed for one person: a knowledge worker who reads, meets,
thinks and collects throughout the day, and who returns to work in short,
interrupted windows. They have more material than attention. They do not want to
classify a thought before it has proved useful, and they need the final artefact
to remain inspectable, portable and theirs.

The stable job is not “manage notes”. It is:

> Keep what I notice, recover it at the right moment, and turn it into a
> decision or a deliverable without making the tool the work.

## Needs, not features

| Layer | Need | Surface | Success | Anti-goal |
| :--- | :--- | :--- | :--- | :--- |
| P0 daily | **Keep** a thought before it disappears | 随记 | One sentence is saved; no destination is required | Forcing a folder, tag or status first |
| P0 daily | **Find** an object or an answer with sources | `⌘K` | Open the object, or read an answer whose every claim has a source | A generated answer with no provenance |
| P0 daily | **Compose** material into a document | 文稿 | Writing and the material board share one object; materials hang off paragraphs as comments; AI edits wait for approval | A second workbench or an AI that writes silently |
| P0 daily | **Deliver** the result | 文稿 → 导出 | Preview format, paper, range and manifest; know what would be written | Pretending to publish or overwrite |
| P1 daily | **Advance** one commitment | 待办 | Start a task in one action; return to its source | Inbox zero, streaks, a second task database |
| P1 weekly | **Reflect** on what happened | 回看 | Leave with 0–3 useful objects or one evidence-backed observation | An AI feed or a long backlog |
| F1 | **Return** to the work | 欢迎页 / 启动 | Continue writing or see the record in one action | A third home or a fabricated recommendation |
| F2 | **Own** the files and the machine | 欢迎页 / 设置 | Say where the files are and what the agent can see | An account, cloud sync or hidden path |

The mapping is deliberate:

- 随记 = keep, find, decide later;
- 文稿 = compose, deliver;
- 待办 = advance;
- 回看 = see the week, not a second workspace;
- 欢迎页 and 设置 = return and own.

## The loop

```text
             notice
                |
                v
          [ 随记 ] -------- search / ask --------+
             |     |                              |
      promote |     | leave untouched              |
             v     +------------------+           |
      [ 待办 ]              [ 文稿 ]              |
             |                         |           |
             +-------- deliver --------+           |
                         |                         |
                         v                         |
                 [ 回看 · 时间 / 整理 / 发现 ]     |
                         |                         |
                         +---- next useful act ----+
```

The loop is not a funnel. Nothing has to be cleared. A record left untouched is
a valid state, and doing nothing is the default.

## The three destinations and the review card

| Destination | Job | Does not do |
| :--- | :--- | :--- |
| **随记** | Capture, recover, decide in place | Diary, inbox zero, dashboard |
| **文稿** | Library, two readings, delivery, conversation | Status declarations, a second workbench, an annotation database |
| **待办** | Compress attention to a small set; start a timer | Clear a backlog, own a second task store |

`回看` is not a nav row. The rail carries a week card in its place, the way
Apple Journal summarises the week on its first screen: a record count, seven
daily bars, deep time, and one line that names the next step. The whole card is
the link; on any review route it takes the active state. Its job is still Time,
organise and discover, and it still refuses an AI feed, a reminder queue and a
long backlog.

The calendar is not a destination either. It is `回看 · 时间`, because a calendar
is a way of reading time, not another place to maintain.

## Journey 1: Return and resume

**Trigger:** A launch after an interruption, with or without an active document.

**Intent:** “Continue where I was, or show me where to begin.”

**Path:**

1. An explicit deep link wins.
2. With `恢复上次的页面`, an active document opens at its saved position.
3. With `进入随记`, the record opens and a quiet `继续工作` card in the margin
   names the last document and section.
4. Without a previous document, both modes land in 随记.

**Success:** The person either continues writing or sees the record in one
action.

**Guardrail:** No dashboard, Today page or fabricated recommendation sits
between the launch and the work. The continue card is dismissible and writes
nothing.

**Screens:** `#/welcome`, `#/record`, `#/doc/:slug`.

## Journey 2: Keep a thought

**Trigger:** A sentence, quote or obligation appears while the person is doing
something else.

**Intent:** “Keep this before it disappears.”

**Path:**

1. On 随记, the inline composer is part of the timeline. On other screens, the
   global capture overlay opens from `⌘⇧I`, the quiet `记` button or the mobile
   `＋`.
2. The caret is already in the writing field. There is no destination choice.
3. `Enter` saves and creates the next line; `Shift+Enter` adds a line break;
   `⌘Enter` is the explicit submit in the overlay.
4. The new record appears in the timeline and is selected. Its source, tags and
   later relationships are shown in the margin.
5. A toast offers undo. The text is never moved out of 随记.

**Success:** Capture takes one sentence and one action.

**Guardrail:** The inline composer and the overlay share one save path. A failed
write keeps the draft in place and shows an error inside the composer.

**Screens:** `#/record`, capture overlay.

## Journey 3: Find or ask

**Trigger:** The person remembers that something exists but not where it is, or
needs an answer from their own material.

**Intent:** “Answer me and show me what you read.”

**Path:**

1. `⌘K` opens one field. Typing searches records, documents and tasks.
2. A question ends in an answer with numbered sources, not a mixed list of
   generated text and objects.
3. `>` switches to commands.
4. A source opens the object; removing a source removes it from the next answer.
5. If the local agent is unavailable, search still works and the answer area says
   `本地 agent 未连接 · 仅搜索`.

**Success:** The person opens the right object or gets an answer they can inspect.

**Guardrail:** No answer is presented without provenance. The agent is demo-only
in this prototype.

**Screens:** command overlay.

## Journey 4: Write and keep the trail

**Trigger:** Enough material exists to make a document.

**Intent:** “Use this, without losing where it came from.”

**Path:**

1. A record can be promoted with `成文稿`. The document receives the record as
   its first paragraph and keeps the source link.
2. A candidate in 文稿 can be opened as a draft before anything is written.
3. The document has two readings of the same object: `正文` and `画布`.
4. In `正文`, materials hang off the text as margin cards: each card sits beside
   the paragraph it supports, joined by a thin indigo connector. The card
   contains the material itself — an external excerpt or one of my records —
   not an annotation about the text.
5. In `画布`, the same materials are laid out spatially, one lane per document
   section plus an inbox for unanchored material. Selecting a card opens an
   inspector; `定位` returns to the paragraph in `正文`.
6. Material that is not anchored to a paragraph stays in `还没放到正文`; the
   product never guesses where it belongs.
7. The document header never declares a status. It shows the title, word count,
   last edit and the export action.

**Success:** The person can write, see which material supports which paragraph,
and move between text and material without losing the object.

**Guardrail:** There is no second workbench and no manual folder tree. Promotion
is additive; the original record survives. Below 1240px the margin column
becomes an inline `<details>` under each paragraph, so the connection survives on
narrow screens.

**Screens:** `#/docs`, `#/doc/:slug?view=body|canvas`.

## Journey 5: Open a second note without a file tree

**Trigger:** A reference, backlink or remembered title points to another note.

**Intent:** “Open that too, without leaving this one.”

**Path:**

1. `⌘P` opens the quick switcher.
2. The 文稿 library is a flat ledger ordered by last edit.
3. A reference or backlink opens the target document.
4. With two or more documents open, a 32px tab strip appears. One document shows
   no tabs.
5. Tabs keep each document's scroll position and reading mode. Closing and
   reopening is reversible for the session.

**Success:** A second document is reachable from the work itself.

**Guardrail:** The product never mirrors the disk's folder structure. The
workspace is a flat collection of documents; directories remain a file-system
fact, not a UI concept.

**Screens:** `#/docs`, `#/doc/:slug`, quick switcher.

## Journey 6: Advance one thing

**Trigger:** The person needs to decide what to do now.

**Intent:** “Give me one thing and let me start.”

**Path:**

1. 待办 opens on `我的今天`, with one focus block and a short ledger.
2. `开始 35 分钟` starts a timer computed from the real clock. Stopping adds a
   demo time entry and says so.
3. Every task can return to the record that created it.
4. Completing a task removes it from the list but does not clear or scold.
5. The margin shows the week's focus and where time went, with a route into
   `回看 · 时间`.

**Success:** The person starts one task without browsing a backlog.

**Guardrail:** No streaks, scores or all-clear state.

**Screens:** `#/tasks?list=today|planned|waiting|all`.

## Journey 7: Promote without duplicating a TODO

**Trigger:** A record already contains a TODO line, or the person decides it
should become one.

**Intent:** “Make this actionable without creating the same thing twice.”

**Path:**

1. A record with a TODO shows its checkbox, a `待办` label and a darker node on
   the timeline track. Its action reads `已有待办 · 打开`.
2. A record without a TODO creates one task and links it back. The original text
   is unchanged.
3. `加入今天` moves an existing task into the day rather than creating another.
4. After promotion, the timeline highlights the TODO record; the action now says
   `已有待办 · 打开`.

**Success:** One record, one task, one visible source.

**Guardrail:** Promotion never duplicates text, never rewrites the record in
place and never creates a second task for the same record.

**Screens:** `#/record`, `#/tasks`.

## Journey 8: Reflect for five minutes

**Trigger:** The end of a week, or a wish to understand where the time went.

**Intent:** “Show me what actually happened, and give me at most a few next
moves.”

**Path:**

1. `回看 · 时间` is the default. Four compact statistics answer what was
   recorded, how much deep work happened, how many commitments were kept and
   which complete window is still available.
2. The month grid and day panel share one source filter. Plans, schedules,
   deadlines, records and subscriptions are distinguished by line style and
   text, not colour alone.
3. `整理` offers two or three evidence-backed proposals. Accepting opens the
   target document first; `这次先不看` is reversible.
4. `发现` offers at most one observation supported by at least three records
   across two days. Without that evidence, the view stays empty.

**Success:** The person leaves with 0–3 new objects, or one sentence they did not
have before.

**Guardrail:** No long “unprocessed” queue, no AI feed, no word cloud and no
fabricated statistic. Doing nothing is a valid outcome.

**Screens:** `#/review/time`, `#/review/organise`, `#/review/discover`.

## Journey 9: Edit by hand, instruct the machine

**Trigger:** The person wants to change a paragraph, or asks the agent to change
it.

**Intent:** “Distinguish my edit from a suggestion.”

**Path:**

1. Double-click a timeline record to edit it in place. `Esc` cancels; `⌘Enter`
   saves; the timestamp does not change.
2. In a document, the conversation dock is a persistent right-hand column.
   `问` is read-only. `改` and `写` create proposals.
3. A proposal appears both beside the conversation and in the document, with
   `接受` and `拒绝`. The body is not changed until acceptance, and acceptance
   offers undo.
4. If the person edits the body while a proposal is open, the proposal is marked
   stale instead of being applied.
5. Human edits write directly. Machine edits always wait.

**Success:** The person can tell, at a glance, which change came from whom.

**Guardrail:** The conversation never writes into the body without an explicit
acceptance.

**Screens:** `#/record`, `#/doc/:slug` with `⌘I`.

## Journey 10: Start for the first time

**Trigger:** First launch, no workspace.

**Intent:** “Know where my files will live before I trust this with anything.”

**Path:**

1. A standalone welcome page explains the local workspace and the two capture
   shortcuts.
2. `选择文件夹` shows a permission step: read, write, and the permissions that
   may be requested later (calendar, notifications, local agent).
3. The prototype does not open a native picker and says so. `打开演示工作区`
   reaches the same permission step with demo data.
4. `开始使用` marks the workspace ready and lands in 随记.

**Success:** The person can say where the files are and what the application may
read.

**Guardrail:** No account, no cloud, no hidden path and no fake permission
toggle.

**Screens:** `#/welcome`.

## Cross-journey states

| State | Behaviour |
| :--- | :--- |
| Resume | A missing file shows `找不到这个文件` with `重新定位` and `打开工作区文件夹`; it never silently falls back |
| Empty | Each screen gives one executable sentence and one or two real actions; no illustration and no metric wall |
| Error | The error stays inside the object with a 2px error rule and a named action; a toast is only an acknowledgement |
| Agent unavailable | Search still works; answers show `未连接 · 仅搜索` and a route to settings |
| Capture in progress | Text survives closing, navigation and appearance changes; a failed write keeps the draft |
| IME | Enter during composition never submits; `⌘Enter` is an explicit submit |
| Offline | Record, search, tasks, time and export preview remain usable; one quiet banner says local files still work |
| Unknown route | Falls back to the nearest valid screen; an unknown document view falls back to `正文` |
| Reduced motion | Motion becomes effectively zero; no transform is required to read the screen |
| 200% zoom | The first viewport still exposes prose, a task or a canvas node, not only a toolbar |

## Timeline direction

Two settings, one timeline:

- **最新在下** (default): the composer is the last editable row. Scrolling up for
  earlier records turns it into a translucent floating bar; returning to the
  bottom attaches it again.
- **最新在上**: the composer is the first row and scrolls out of view as the
  person reads downward.

The setting only affects 随记. A new record still appears in the configured
direction and is selected.

## Copy and honesty rules

- The brand is **OrgDown**; the subtitle is `本地 · 纯文本`.
- No `%`, no ungrounded `436 条`, no `已同步`, no `已发布`.
- Machine text is labelled `机器建议 · 不会写入` or `提案 · 不会直接写入`.
- The prototype says `演示` or `不会写入文件` wherever a real application would
  perform I/O.
- Sources are named; a claim without a source is not shown as a finding.
