# ADR-0040: A Conversation Is a File, and a Question Joins It

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/universal-chat/model/chat-transcript.ts`,
  `hooks/use-chat-conversations.ts`, `components/ConversationMenu.tsx`),
  `features/ai-search` (`use-workspace-answer`), the settings file; `F-IA-009`,
  `ADR-0009`, `ADR-0026`

## Context

`F-IA-009` promised the chat a memory and got one: the dock keeps its conversation
beside the workspace, in `.orgdown/ai/chat.json` (`ADR-0009`). One file, one
conversation, and the shape made a claim nobody had decided on — "start a new
one" could only mean "throw the old one away". The feature document says so in
the same words: *多个具名会话（现在保存的是一段对话，新建第二段等于覆盖它）*.

A second thing came into focus while fixing it: the composer **replaced** the
exchange on every new question (`ask` with `extend: false`), which is right for
the search box — a new question is a new answer there — and wrong for a
conversation, where a question is another turn. In one file the two behaviours
were indistinguishable, because "a second exchange" and "a second conversation"
had nowhere different to go.

## Decision

### 1. One conversation, one file

`.orgdown/ai/chats/<id>.json`, each holding `{ version, id, name, updatedAt,
turns }`. The list is a **listing** of that directory rather than an index
somebody has to keep in step: a conversation deleted with `rm` disappears from the
list, and one copied in appears. The id is the file name and never changes; a
name is a field, so renaming is a write and not a move.

### 2. A conversation names itself after the first question

`nameForConversation` takes the first question, one line, forty characters. A list
of 「新对话 / 新对话 / 新对话」 is a list nobody can choose from, and the first
question is what the user would have called it. A name the user typed wins and is
never overwritten.

### 3. A question joins the conversation; 「新对话」 starts another

The dock and the home surface ask *with* the exchange so far
(`ask(..., { extend: true })`), so asking again adds a turn rather than replacing
one. Starting a fresh thread is what 「新对话」 is for — which is now a real
action rather than an implied loss. The search box on the timeline is unchanged:
there, a new question replaces the answer, because an answer belongs to the query
that found it.

### 4. Which conversation is open is a habit, not content

It is `currentChatId` in the workspace settings, beside `chatPlacement` and the
saved queries: the conversations themselves are files, and this is only which one
to show. A setting that names a conversation that no longer exists falls back to
the most recently written one.

### 5. The old file is read, then left alone

When `chats/` holds nothing, `.orgdown/ai/chat.json` is read once and adopted as a
conversation whose id is `chat`; the next exchange writes `chats/chat.json`. The
old file is never written again and never deleted: it is the user's words, and an
upgrade that tidies away somebody's conversation to make its own migration
tidier is not a trade this product makes.

## Consequences

* "Start a new conversation" stops being a destructive act, which is the whole
  point of this record.
* The conversation list costs one directory listing and one small read per
  conversation. A workspace with hundreds of them would want an index; a
  workspace with hundreds of *conversations* is a different problem, and the
  listing is the honest thing to optimise later rather than to guess at now.
* Turns accumulate in a file, so a very long conversation is one long file. That
  is the same trade `ADR-0009` already made for the single file, and rotating by
  hand is a `mv` rather than a setting.
* An empty conversation is never written: the dock creates one in memory and the
  file appears with the first exchange, so the list holds conversations rather
  than intentions.
* The name lives in the file, so a conversation renamed outside the application
  shows the name the file carries — the file stays the truth about itself, as
  everything else in this product does.

## Alternatives considered

* **Keep one file and store a list of conversations inside it.** Rejected: one
  file holding everything is one file to lose, it rewrites every conversation on
  every exchange, and a hand-edit that breaks the JSON takes all of them down
  instead of one.
* **A manifest file listing the conversations.** Rejected: a second place that
  can disagree with the directory, for information the directory already has.
* **Rename the file when the user renames the conversation.** Rejected: the file
  name is the identity the settings and the links point at, and moving a file to
  change a label is how references rot.
* **Delete the old `chat.json` after adopting it.** Rejected: an upgrade is not a
  reason to delete somebody's words, and leaving it costs a few kilobytes.
* **Keep `ask` replacing the exchange in the dock.** Rejected: with real
  conversations, replacing on every question makes the file a snapshot of the
  last question rather than a conversation — the same loss this record is about,
  one step smaller.

## Compliance

* `apps/web/src/features/universal-chat/model/chat-transcript.ts` —
  `chatFilePath`, `chatIdOfPath`, `nameForConversation`, `parseChatConversation`,
  `serializeChatConversation`, and the legacy path it reads once.
* `apps/web/src/features/universal-chat/hooks/use-chat-conversations.ts` — the
  listing, the open one, and the three writes (save, rename, create).
* `apps/web/src/features/universal-chat/hooks/use-chat-ask.ts` — restoring the
  conversation that was opened, saving only the one that was read, and appending
  each question to it.
* `apps/web/src/features/universal-chat/components/ConversationMenu.tsx` — the one
  control both surfaces use.
* `apps/web/src/shared/lib/settings/workspace-settings.ts` — `currentChatId`.
