# ADR-0159: A Plugin Is Reachable Where the Writing Happens

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `E6`; `plugin-architecture-review.md` §2)
* **Scope**: `apps/web` (`features/slash-commands/model/slash-menu.ts`,
  `widgets/journal-stream/JournalComposer.tsx`); `F-OE-015`, `F-DP-003`;
  `ADR-0134` (a plugin can ask to be woken as a command), `ADR-0036` (an agent
  proposes, the program writes), `ADR-0065` (being enabled is permission to be
  asked), `ADR-0116` (the capture box takes a pasted screenshot and a chosen one)

## Context

`ADR-0134` made a plugin's `command` trigger real by registering it in **the
application's own command registry**: one row in the palette, titled
`插件：字数统计`, run the same way the settings' 运行 button runs it. That was the
right first home — the palette is where "everything the application can do" is
listed — and it left the gap the plugin-architecture review wrote down:
*"斜杠命令里的插件项、快捷键由插件指定：尚无"*.

The gap matters because the palette is a place you *go to*. The slash menu
(`F-OE-015`) is where you already are: someone writing an entry types `/` and sees
the elements they can put in it — a to-do, a table, a code block, a picture. A
plugin that counts words, turns a note into a task, or drafts an outline belongs
in that list, and until now it was the one thing in the product that could be
reached from a menu but not from the line being written.

## Decision

### 1. An enabled plugin that asked for `command` gets a row in the slash menu

A new section, `插件`, drawn after the document commands — the application's own
words first, because they are what the menu is for, and the plugin's second,
because it is something the user added. The row is built by the menu's own model
(`pluginSlashCommand`), so it filters, groups and applies like every other row:

* what is **typed** is the plugin's id (`/word-count`), because an id is unique
  and typeable;
* what is **read** is the plugin's name (`字数统计`);
* and both, plus 插件, find it — the menu's filter already searches name, label
  and keywords, so `/字数` works without any new machinery.

Only plugins the workspace has **enabled** appear: being on is permission to be
asked (`ADR-0065`), and a command row is a way of being asked.

### 2. The menu now has three kinds of row, and the model says so

Text (an insertion), the file picker (`action: 'attach'`), and a plugin
(`plugin: <id>`). The row carries the id and nothing else: what a plugin *is* —
its manifest, its permissions, whether the bridge is up — belongs to the store
that owns it, and the menu is a list of words.

Choosing one removes the fragment and runs the plugin through **the same**
`runPluginNow` the palette uses, with the same input (the note in front, when the
plugin declared `workspace:read`), so a plugin cannot behave differently
depending on which menu ran it. Its answer is said in the corner notice, and
**nothing is written into the entry**: the words the user typed to ask for it are
gone, and the line is what it was (`ADR-0036`).

### 3. No plugin-declared shortcuts

A plugin may **not** claim a keyboard chord. A chord is the one part of the
interface that collides silently and globally: two plugins wanting `Mod+W`, or a
plugin taking a chord the application's own documentation promises, is a conflict
this application has no way to explain to a user — there is no settings row where
they would resolve it, and the command registry's own chords are not rebindable
today either. Reachability is not the problem a chord solves: a plugin is
reachable from the palette, from the slash menu where the writing happens, and
from its own row in settings.

The **global** capture chords stay what they are: the user's own setting in the
workspace's configuration (`ADR-0012` §7), chosen by a person, not by a program
somebody installed.

## Consequences

* **Measured on the running application** (real browser, `demo` dataset, the real
  bridge on a workspace with `examples/word-count` installed and enabled, a real
  child process):
  * typing `/字数` in the capture box opens the menu with one row,
    `/word-count 字数统计`, under the new 插件 section;
  * choosing it runs the plugin: the corner notice reads
    `字数统计 — 没有拿到文字：把这篇笔记打开，或者给它一个文件。` and
    `已经替它新建 1 个文件：journal/attachments/字数.md。`
    (the first sentence is the plugin's own, because the composer passed no file —
    the timeline has no note in front — and it is the same input the palette
    gives);
  * the box is **empty afterwards**: the command's own words are gone and the
    entry was never touched.
* **A plugin is now reachable from the line the user is writing**, which is what
  the "触发与命令注册" slice of the plugin review was missing on the command side.
* **Named, not hidden**:
  * **A plugin that did not ask for `command` is not offered here.** One that only
    watches captures or runs on a schedule is not a command, and a row that ran it
    would be the menu inventing a trigger the manifest did not declare.
  * **No per-plugin aliases**: the id and the name are the two words, and a
    plugin that wants another one is asking for a manifest field that no user has
    needed yet.
  * **No file input from the box**: the composer passes the note in front (or
    nothing), exactly as the palette does. Passing the *draft* is a decision about
    what a half-written entry means, and nobody has made it.

## Alternatives considered

* **Leave plugins to the palette.** Rejected: it is the one place the user is not
  when they are writing, and the slash menu already exists to answer "what can I
  put here".
* **A second, plugin-specific menu** (a different key, a different list).
  Rejected: two menus for "things I can insert" is two things to learn, and the
  promise `ADR-0134` made — a plugin's row is as visible as anything built in —
  would end at the palette's edge.
* **Let the manifest declare a shortcut** (§3). Rejected on collisions that the
  interface cannot explain, and because reachability is already answered three
  ways.
* **Offer the plugin only when the draft is non-empty** (as a kind of context
  menu). Rejected: the menu is about what can be *put here*, and a word count or a
  "turn this into a task" is exactly as useful on an empty line.

## Compliance

* `apps/web/src/features/slash-commands/model/slash-menu.test.ts` — a plugin row
  carries the id to run and the name to read; it is found by its name, its id and
  the word 插件; it is grouped in a section of its own after the document
  commands; and applying it takes the fragment away, leaving the caret where the
  slash was.
* `apps/web/src/widgets/journal-stream/JournalComposer.test.tsx` — typing `/字数`
  offers the plugin by name and choosing it runs it through the bridge, with the
  box left empty.
* Measured on the running application: the observations in Consequences,
  screenshotted (`/tmp/slash-plugin-menu.png`, `/tmp/slash-plugin-answer.png`).
* `pnpm verify` — the whole gate.
