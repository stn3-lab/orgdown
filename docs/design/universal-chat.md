# Universal Chat — Surface Design

> Status: Proposed · Date: 2026-09-14 · Feature: `F-IA-009`
> Decisions: `ADR-0008` (the user's own local agents), `ADR-0009` (transcripts live beside the workspace), `ADR-0026` (the chat has two homes)
> Product model: `docs/product/zh-cn/product-model.md`
> Research: `docs/research/references.md` — R2 (ima), R6/R7 (human-AI guidelines), R8 (progressive disclosure), R14 (Khoj), R17 (Cursor/Notion AI)

## 1. What this surface is

One box that can do four things with the user's own material:

1. **ask** — a question answered from the workspace, with its sources;
2. **capture** — 「记住：…」 writes a timeline entry, immediately;
3. **draft** — 「写一份…」 starts an output (a note) from what the workspace holds;
4. **revise** — 「把这段改成…」 proposes an edit to what is on screen.

It is not a third place where content lives. Every result lands in the timeline
or in an output, and the transcript itself lives in `.orgdown/ai/` (`ADR-0009`).
It is not a separate application either: it uses the same workspace, the same
writers and the same undo history as everything else.

## 2. The two homes

One conversation model, two placements, chosen per workspace
(`chatPlacement`: `off` | `dock` | `home`).

### 2.1 Dock — available by default

```text
┌──────────┬─────────────────────────────────────┬──────────────────────┐
│ 侧栏      │ 这一页在做的事                        │ 对话                  │
│ 洞察卡片  │ （时间线 / 产出物 / 待办 / 看板）      │ ┌──────────────────┐ │
│ 时间线    │                                     │ │ 它看见了什么（可移除）│ │
│ 笔记      │                                     │ └──────────────────┘ │
│ 待办      │                                     │ 对话内容…             │
│ …        │                                     │ ┌──────────────────┐ │
│ 设置      │                                     │ │ 说点什么…     ⏎   │ │
│          │                                     │ └──────────────────┘ │
└──────────┴─────────────────────────────────────┴──────────────────────┘
```

* `⌘I` / `Ctrl+I` toggles it; the choice is remembered for the session, and the
  workspace decides whether it starts open.
* It is a **panel**, not a modal: the page keeps working, selections keep
  changing, and the context strip follows what the user is doing.
* Below `md` it becomes a sheet over the content (the rail is gone there too),
  because two columns of content do not fit on a phone-sized window.

### 2.2 Home — opt-in

```text
┌──────────────────────────────────────────────────────────────────────┐
│                              OrgDown                                 │
│                                                                      │
│                  ┌────────────────────────────────┐                  │
│                  │  问点什么，或丢下一句话…    ⏎   │                  │
│                  └────────────────────────────────┘                  │
│                      有什么想法？丢给我就好。                          │
│                                                                      │
│   今天 · 3 条记录 · 2 件待办 · 「上周的复盘」还没写完                   │
└──────────────────────────────────────────────────────────────────────┘
```

* With `chatPlacement: home`, the root route opens this instead of the timeline.
* The caret is already in the box — the promise the timeline composer makes
  today, made one step earlier.
* The line under the box is "today": what was captured, what is due, what is
  unfinished. A starting point, not a dashboard.
* It is **not** the whole application: the rail stays, and one click (or `Esc`)
  goes to the timeline.

## 3. The context contract

What the chat can see is stated, removable, and recorded.

| Source | When it is attached | What it becomes in the prompt |
| :--- | :--- | :--- |
| The page the user is on | Always, in dock mode | The current document or list, as text |
| The selection | Whenever there is one | The selected lines, with the entry or note id |
| The last search results | While a search is open | The same numbered sources `F-IA-003` already uses |
| The open task list | On `/tasks` | The visible list, capped the way the board caps a column |
| Clipboard / frontmost app | Only through the global capture chord (`ADR-0012`), never implicitly | Never auto-attached |

Three rules:

1. The strip above the composer lists every attachment as a chip (「这篇产出物」
   /「选中的 3 行」/「检索结果 5 条」), each with an `×` that removes it.
2. Sending a turn records what was attached in the transcript, so a later reader
   can tell what an answer was based on.
3. Nothing is attached that the user cannot see. There is no hidden prefetch of
   the workspace.
4. Each chip carries its own size (lines, entries, results), and the panel shows
   the total, so "it can see a lot" is a visible quantity rather than an
   implication. Cursor's per-chat context meter (R20) is the same instinct:
   context is a budget the user should be able to watch.

## 4. The action model

| What the user says | What happens | How it is undone |
| :--- | :--- | :--- |
| A question | An answer with numbered sources, each linking into the timeline or the output | Nothing was written |
| 「记住：…」 | Direct: a new timeline entry, through the ordinary capture path | `Cmd+Z`, or deleting the entry |
| 「写一份…」 | Direct: a **new** output, opened as a draft (`ADR-0027`) | Deleting the note, `Cmd+Z` |
| 「把这段改成…」 | A **proposal**: a line-by-line diff, accepted per line (`F-IA-007`) | `Cmd+Z` over the applied acceptances |
| 「这条挪到周三」 | A **proposal** to change a planning timestamp, applied on confirm | `Cmd+Z` |

Two rules hold across all five:

* **Creating is direct; changing what exists is a proposal.** A new line or a
  new file is additive — ignoring it costs nothing, and the user asked for it.
  An edit overwrites something someone wrote or committed to, so it is offered
  and applied only on acceptance.
* **The model never invents provenance.** Sources are written by the
  application from what it actually sent (`ADR-0021`, `ADR-0027`).

## 5. States

| State | Treatment |
| :--- | :--- |
| Idle | The composer and the context chips. Nothing animates. |
| Thinking | A muted line (「正在让 agent 想一想…」) that becomes the answer in place; the page is never blocked |
| No agent installed | The box says what is missing and how to fix it, quoting the bridge's own message (`ADR-0008`) |
| Long answer | The answer scrolls inside the panel; the composer stays pinned |
| Failure | One line with the reason the bridge gave, and the text the user typed is kept |
| After a capture | The entry appears in the timeline immediately; the chat says 「已记进时间线」 and stays open |

## 6. Keyboard and accessibility

* `⌘I` toggles the dock; `Esc` closes it when it is the innermost thing (a sheet
  on a narrow screen, or a dialogue inside it).
* `Enter` sends and `Shift+Enter` adds a line — the same contract as the timeline
  composer, so the two never disagree.
* The panel is a landmark with a name (「对话」), the transcript is a log with
  `aria-live="polite"` on the newest answer, and each context chip is a button
  whose label says what it attaches.
* Focus returns to the composer after a capture or an answer, so a keyboard user
  never has to hunt for where they were.
* Motion follows `docs/design-system.md`: colour and opacity only, under 300 ms.

## 7. Where it lives

| Piece | Module |
| :--- | :--- |
| The surface and its two placements | `features/universal-chat/components` (`ChatPanel`, `ChatHome`) |
| Context assembly (page, selection, search, tasks) | `features/universal-chat/model/context.ts` — pure functions over what the page already has |
| Answering | reuse of `features/ai-assist`: the bridge client, the prompts, `.orgdown/ai/` storage |
| Capture / draft / revise | reuse of the ordinary writers: `repository.capture`, `noteRepository`, and `F-IA-007`'s acceptance model |
| Placement preference | `shared/lib/settings/workspace-settings.ts` (`chatPlacement`) |

New prompts belong in `src/ai/prompts/` with the header comment the project
requires (`AGENTS.md` §6.5): at least one for "answer with sources" (an extension
of `workspace-answer-prompt.ts`) and one for "draft an output from these
sources".

## 8. Deliberately not in v1

* **Voice in the chat.** The capture window and the entry composer already do
  audio (`F-CI-005`); the chat can wait.
* **A conversation list.** One conversation per panel per session; named,
  resumable threads are later and are a different product question (history
  versus workspace).
* **Multi-agent routing inside one turn.** The workspace picks the agent
  (`F-IA-001`); the chat does not choose per message.
* **Vector search.** The chat is only as good as the retrieval behind it; today
  that is the keyword + graph + neighbourhood engine (`F-IA-003`), and a real
  index is its own piece of work.
* **Autonomy.** No unattended runs, no background rewriting, no scheduled
  prompts (`ADR-0008`).

## 9. Acceptance criteria

* AC1: `⌘I` opens and closes the dock from any page, and the state survives
  navigation within the session.
* AC2: The context strip names what will be sent, and every chip can be removed
  before sending.
* AC3: A question answers with at least one source that links back to the
  timeline entry or output it used.
* AC4: 「记住：…」 writes a timeline entry through the ordinary capture path and
  says so; `Cmd+Z` removes it.
* AC5: A revision of the open document is a per-line, acceptance-based edit —
  never an automatic rewrite.
* AC6: With no agent installed, the chat explains the bridge's own message
  rather than failing silently.
* AC7: With `chatPlacement: home`, the root route opens the chat with the caret
  in the box, and the timeline stays one click away.
* AC8: Nothing the chat does writes outside the timeline, the outputs and
  `.orgdown/ai/`.
