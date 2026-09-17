# ADR-0252: The Installation Remembers More Than One Folder

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (`F-OE-005` US-OE-005.3 / AC-OE-005.3: the
  list of workspaces and switching between them — the one item the `B8` row had
  left that is not either refused or a decision)
* **Scope**: `apps/desktop/src/workspace/config.ts`, `apps/desktop/src/main.ts`,
  `apps/desktop/preload.cjs`, `apps/web/src/shared/lib/storage/shell-storage.ts`,
  `apps/web/src/features/journal-settings/components/WorkspaceSwitcher.tsx`
  (new), `scripts/workspace-switch-probe.mjs` (new); `ADR-0039` (the choice is
  remembered by the shell), `ADR-0149` (one place where a folder is adopted)

## Context

A person has more than one folder of notes: personal and work, two projects, a
vault they are trying out. The shell has remembered **one** folder since
`ADR-0039` — the last one used — so moving to another meant the folder dialog
every single time, and the folder you came from was forgotten the moment you
left it.

Everything else was already built: `adoptWorkspace` is the one place a folder
becomes the current one (it stops the service, starts it against the new folder,
reloads every window and re-applies the global capture chords — `ADR-0149`), and
the renderer can already ask the shell for a folder (`workspace.choose`) or read
the current one (`workspace.read`). What was missing was the list and a way to
switch to an entry in it.

`F-OE-005` AC-OE-005.3 also asks for naming, colours, icons and deleting a
workspace. Those are about *describing* a folder rather than moving between
them, and this record deliberately answers only the moving half.

## Decision

### 1. The shell remembers the folders it has worked in

`ShellConfig` gains `workspaces`: the folders this installation has opened,
**most recent first**, the current one always first, deduplicated, bounded to
eight. It lives in the same file as the choice because they are the same fact
seen twice — "which one now" and "which ones before".

`rememberedWorkspaces(remembered, current)` is a pure function and is applied
**on both sides** of the file: reading normalises what somebody edited by hand,
and writing normalises what a caller passes, so a file cannot say one thing and
list another. A file written before this list existed reads as a list of one.

### 2. The switcher is in 设置 ▸ 存放位置, and only in the shell

The section already says which folder is open and offers 「选择本地文件夹」; the
list belongs beside it. Each entry shows the folder's **name and its path** (two
folders are often called `Notes`), the current one is marked 「现在这个」, and the
others carry a 切换 button.

In a browser the component renders nothing: a page's folder comes from the File
System Access picker and never becomes a path, so there is nothing to list.

### 3. Switching is the same act as choosing

The renderer asks the shell (`workspace.switchTo(path)`) and the shell runs
`adoptWorkspace` — the one function every way of choosing a folder already goes
through. The window reloads into the other folder because the shell reloads it,
and the service is restarted against it, so captures, plugins and publishing
follow. A folder that is not there any more answers `null` and the section says
so instead of pretending it moved.

### 4. A folder that is gone is filtered, not forgotten

The list the switcher is offered drops folders that are not there — an unmounted
drive should not be an entry that fails — but the shell keeps them in its file,
because a drive that is unmounted today may be back tomorrow.

## Consequences

* **Measured end to end** (`scripts/workspace-switch-probe.mjs`, packaged
  application, two real folders):

  ```
  第一个工作区：…/orgdown-workspace-a-…（notes/甲.org）
  用同一个应用打开第二个：…/orgdown-workspace-b-…（notes/乙.org）——窗口跟着换了。
  设置里列出两个，当前那个标着「现在这个」。
  按下「切换」之后，窗口回到第一个工作区，config.json 里两个都还在。
  ```

  The second folder is opened the way a person opens one — the same application
  on another folder, which a running instance is forwarded (`ADR-0149`) — so the
  probe covers the whole path rather than an internal call.
* **Falsifiable, measured and reverted**: writing the file without the list
  makes the probe fail with 「外壳没有记住两个工作区：{"workspaces":[]}」 after it has
  already switched back correctly — which is the point of checking the file and
  the screen.
* Desktop tests **93** (+4: the list's order, the old file, the bound, and what
  is not a path), web tests **2325** (+4: a browser renders nothing, the current
  folder is marked, the button asks for the right path, a folder that is gone
  says so), probes **56**.

## Named, not hidden

* **One workspace at a time.** "Multi-workspace" here means switching, not
  several folders open at once: the service reads one workspace (`ADR-0011`),
  `ADR-0004` makes a folder the unit of sync, and two folders in one window is a
  different feature with a different answer to "which file did I just change".
* **No names, colours, icons or deleting.** AC-OE-005.3 asks for those too; a
  name and a colour are *descriptions* of a folder that would then need a place
  to live and a way to be edited, and nothing has asked for them yet.
* **Eight entries, and the last one falls off.** A switcher is a shortcut; the
  folder that drops off the list is still one dialog away, and it is remembered
  again the moment it is opened.
* **The list is per installation, not per workspace.** It has to be: it is the
  answer to "which workspace", so it cannot live inside one (`ADR-0039`).
* **A browser has no switcher**, and its folder is still remembered by the page
  (the File System Access handle), which is a different mechanism with the same
  effect for one folder.

## Alternatives considered

* **A native menu of recent workspaces** (the shell's menu bar). Rejected: it
  cannot be measured (a probe cannot press a macOS menu item), it is invisible
  where a person is already looking at the folder's name, and the settings
  section is where "which folder" is answered today.
* **Many folders at once** (tabs or panes per workspace). Rejected for this
  record: it is the "several open at once" reading of US3, and it changes what
  the service and the writers mean by "the workspace".
* **Remembering the list in each workspace.** Rejected: circular — the list is
  what you consult *before* you have a workspace open.
* **Reading the file on every request** instead of keeping the list in memory.
  Rejected: the shell is the only writer of its own configuration, and a menu
  that reads from disk every time it opens is answering a question this process
  already knows.

## Compliance

* `apps/desktop/src/workspace/config.ts` (+ tests),
  `apps/desktop/src/main.ts` (the list, the two IPC handlers),
  `apps/desktop/preload.cjs` (`recent` / `switchTo`).
* `apps/web/src/shared/lib/storage/shell-storage.ts` (the bridge's type),
  `features/journal-settings/components/WorkspaceSwitcher.tsx` (+ tests),
  `JournalSettingsDialog.tsx` (its place).
* `scripts/workspace-switch-probe.mjs`, `docs/guides/ui-probes.md`,
  `docs/product/zh-cn/features/F-OE-005.md`,
  `docs/architecture/module-map.md`, `docs/product/zh-cn/backlog.md` (`B8`).
* `pnpm verify` stays the gate.
