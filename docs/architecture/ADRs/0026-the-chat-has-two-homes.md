# ADR-0026: The Chat Has Two Homes

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/universal-chat`, `features/ai-assist`, `app/providers`, `shared/lib/settings`), `docs/design/universal-chat.md`; `F-IA-001`, `F-IA-003`, `F-IA-007`, `F-IA-009`

## Context

`F-IA-001` asks for "a unified, context-aware assistant, reachable by natural
language chat". What exists is a family of separate surfaces: polish an entry,
suggest tags, converse about one entry, ask the workspace a question, review a
period, run the agent over a whole document, consolidate several entries into a
note. Each one works, and each one is its own button in its own place, so the
user has to know *which* AI to call and *where* it lives.

The request is for one box that can be reached at any moment: at home, as the
first thing on screen (the shape 腾讯 ima and its peers use), and during work, as
a panel beside whatever is being done, always aware of it.

Two references shaped the details. ima's own product team describes lifting RAG
into a user-facing idea ("知识库") and *not* telling users it is an agent,
because "put your material in, ask it questions" is a thing anyone can do (R2);
and Khoj's Obsidian client shows the docked, context-aware panel is established
practice rather than an invention (R14). What the chat may do on its own is
governed by the human-AI interaction guidelines: be clear about capability,
support efficient invocation, dismissal and correction, and explain why (R6,
R7). The citation rule is `ADR-0027` (R16).

Two things make this a decision rather than a screen: where the box lives, and
what it is allowed to do without asking.

## Decision

1. **One chat surface, two placements, and a way to switch it off.** The
   workspace chooses (`chatPlacement`):
   * **dock** (default) — a right-hand panel, toggled with `⌘I`/`Ctrl+I` on
     every page;
   * **home** — opt-in; the *start address* is the chat, with the caret already
     in the box and today's material underneath it. The dock stays available on
     the other pages, because that is the pair the request describes: a big box
     when you open the application, a panel beside you while you work;
   * **off** — no chat anywhere.

   The timeline keeps an address of its own (`/timeline`). The start address
   hands over to it — query string and all, so `/?entry=…` still means that
   entry — unless the workspace opened on the chat and nothing specific was
   asked for. One address, one meaning, under every placement.
   Below `md` the dock becomes a sheet, because two columns do not fit.
2. **Context is stated, removable and recorded.** The panel shows what it can
   see (the open document, the selection, the last search results, the open task
   list) as chips, each removable; a turn records what was attached. Nothing is
   attached that the user cannot see, and clipboard or frontmost-app context
   only ever arrives through the global capture chord (`ADR-0012`).

   The route supplies what it can (the place, and the note it names), and the
   **page supplies the rest**: a page declares the material only it knows about —
   the results a search found, the entries the user selected, the list on screen
   — and the declaration lives exactly as long as that page is mounted, so
   walking to another page cannot leave yesterday's material attached.
3. **Creating is a direct write; changing what already exists is a proposal.**
   * Direct: writing a new timeline entry, including a task line ("记住：周三前
     交报告"), and creating a new output ("把这几条写成一篇") — it is a new file
     the user just asked for, it opens as a draft (`ADR-0027`), and deleting it
     is one action. A new line costs nothing to ignore; that is why the composer
     and the capture window behave the same way today.
   * A proposal, applied only when accepted: editing text the user already
     wrote (per line, `F-IA-007`), changing an existing task's state or dates,
     and deleting anything. These *overwrite* what someone wrote or committed
     to, and only the user can tell whether the change is the right one.
   * Every write, either way, goes through the ordinary undoable path
     (`F-OE-016`).
4. **It is not a second store.** Results land in the timeline or in outputs;
   transcripts live in `.orgdown/ai/` (`ADR-0009`), and deleting that directory
   loses no knowledge.
5. **Every action the chat can take is also reachable without it.** The buttons
   that exist today stay (they are the discoverable form of the same actions);
   the chat is the general case, not the only door.
6. **No autonomy.** No unattended runs, no background rewriting, no scheduled
   prompts (`ADR-0008`).

## Consequences

* The task-entry surfaces (polish, tags, conversation, agent mode) become
  *presets* of the chat over time; they are not removed in the first step, so a
  user who learned them keeps them.
* A settings key, an app-level provider and a keyboard chord join the ones the
  app already has (`Mod+K` search, `Mod+Shift+P` palette, `Mod+,` settings).
* The retrieval behind the chat is today's keyword + graph + neighbourhood
  engine (`F-IA-003`). That sets the quality ceiling honestly: a better index is
  a separate piece of work, not a promise this record makes.
* "Always present" is opt-in per workspace. Home mode changes what the app opens
  with, which is a strong statement about what the product is, so it is not the
  default (`ADR-0025`: the timeline is the identity).

## Alternatives considered

* **Dock only.** Cheaper, and it covers the working case; it does not answer
  "open the app and just ask", which is half of what was asked for.
* **Home only.** Makes the product read as a chat application with a notes
  feature, and hides the timeline — the opposite of `ADR-0025`.
* **A chat page at `/chat`.** A route is a place the user has to go, which is
  exactly the friction the surface is meant to remove; it also cannot follow a
  selection.
* **Route every AI feature through the chat immediately.** A large refactor of
  working surfaces for no user-visible gain in the first step; convergence can
  happen one preset at a time.
* **Let the chat write directly anywhere (no confirmations).** Rejected on the
  same grounds as `ADR-0024`: an unattended write into a user's document is not
  recoverable by explanation, only by undo, and the user was not asked.

## Compliance

* `docs/design/universal-chat.md` — the surface specification.
* `docs/product/zh-cn/features/F-IA-009.md` — the feature document.
* `apps/web/src/shared/lib/settings/workspace-settings.ts` — `chatPlacement`.
* `apps/web/src/features/universal-chat/` — the dock: `model/context.ts` (the
  chips and the material they carry), `hooks/use-chat-context.ts`,
  `hooks/use-chat-ask.ts` (attached material, or a search when there is none),
  `hooks/use-chat-composer.ts` and `hooks/use-home-summary.ts` (the box and
  today's line, shared by both placements), `components/ChatPanel.tsx`,
  `components/ChatHome.tsx`, `store/ChatPanelProvider.tsx`.
* `apps/web/src/features/universal-chat/model/declared-context.ts` — the
  per-page declaration, retracted when the page unmounts;
  `pages/JournalPage.tsx` declares the search results and the selection,
  `pages/TasksPage.tsx` the list on screen, and `pages/NotePage.tsx` the text
  selected in the editor (from the same report the export menu uses).
* `apps/web/src/features/universal-chat/hooks/use-save-answer.ts` — an exchange
  written as a new output or as a section of an existing one, with the sources
  it was given (`F-IA-003`).
* `apps/web/src/features/universal-chat/hooks/use-chat-draft.ts` and
  `ai/prompts/draft-note-prompt.ts` — the fourth verb: a new output drafted
  from the user's own material, written only when there is something to
  write.
* `apps/web/src/features/universal-chat/hooks/use-chat-revise.ts` and
  `features/ai-assist/components/DocumentEditReview.tsx` — the third verb: a
  change to the document on screen, reviewed change by change (`F-IA-007`).
* `apps/web/src/pages/HomePage.tsx` — the start address: the chat when asked
  for, otherwise the hand-over to `/timeline`.
* `apps/web/src/shared/components/layouts/Layout.tsx` — the third column;
  `apps/web/src/app/AppRouter.tsx` — the `⌘I` command.
* `apps/web/src/features/ai-assist/` — the bridge client, prompts and
  `.orgdown/ai/` storage the chat reuses.
