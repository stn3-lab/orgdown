# ADR-0193: A Folder That Cannot Be Read Is Named

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the last item `ADR-0192` left: `E4`'s
  settings-side half)
* **Scope**: `apps/api/src/plugins/registry.ts` (`listUnreadablePlugins`),
  `plugins/handler.ts` (every route that answers with a list),
  `apps/web/src/shared/api/plugin-bridge.ts` (`PluginListing`),
  `features/plugins/store/plugin-store.ts`, `features/plugins/components/PluginsSection.tsx`;
  `ADR-0003` (a plugin is the user's own program), `ADR-0065` (the settings list
  is where trust is decided), `ADR-0192` (the contract and the command-line tool)

## Context

`ADR-0192` gave plugin authors a tool that reads a manifest and **says why** it
cannot be read, and left one gap it named out loud: the *application* still said
nothing. `listPlugins` skips a folder whose manifest it cannot read — correctly,
since a half-understood manifest is not something to enable — and skipping
silently is the part that is wrong:

> Somebody copies `my-plugin/` into `.orgdown/plugins/`, opens 设置 ▸ 插件, and
> finds a list without it. There is no error, no row, no sentence. The one place
> they were told to look answers "还没有安装插件。"

The same is true of a folder with no `plugin.json` at all, which is the most
common shape of a half-finished plugin.

## Decision

### 1. The host reads the folders it cannot use, and why

`listUnreadablePlugins(workspace)` walks `.orgdown/plugins/`, reads each
`plugin.json`, and answers `{folder, error}` for the ones that are not plugins —
with the same sentences `readPluginManifest` produces (`ADR-0192`), and
`这个文件夹里没有 plugin.json。` for a folder that has no manifest. The folder's
**name** is what is reported, because that is what the user can go and look at.

### 2. Every route that answers with a list answers with both halves

`GET /plugins`, `/plugins/enable`, `/plugins/config` and `/plugins/uninstall` all
answer `{plugins, unreadable}`. One shape for one question: a page that replaced
the list after enabling a plugin would otherwise drop the second half and the
row would vanish while the folder is still there.

### 3. The settings show them, with the reason

Under the plugins, a short list of the folders that are not plugins:

> **half-written**
> 这个文件夹没有读成插件：声明了 capture 就要同时声明 workspace:read。
> 修好之后回到这里，它就会出现在上面。

No switch and no 运行 button: there is nothing to run. The sentence is the
host's, so the settings and `pnpm plugin:check` (`ADR-0192`) say the same thing —
the author sees it in the terminal, the user sees it where they were looking.

## Consequences

* **A folder that is not a plugin is now a row, not an absence**: measured in
  `apps/api/src/plugins/handler.test.ts` (a half-written manifest and a folder
  with no manifest, beside one readable plugin) and in
  `PluginsSection.test.tsx` (the row, the reason, and the readable plugin still
  listed).
* **Falsified the other way**: with the row removed, the settings test fails
  (`Unable to find an element with the text: half-written`); with
  `listUnreadablePlugins` removed from the route, the handler test fails.
* **`E4` is closed**: the register's item and the two gaps it left — the
  settings-side sentence here, and the tool in `ADR-0192` — are done. What
  remains is outside this repository: publishing the package, and step-through
  debugging.
* **Named, not hidden**: the row does not **fix** anything (there is no
  「重试」 button — the file has to change and the settings reopened, which the
  sentence says); a folder that is not a plugin and never will be is still a row
  for as long as it sits in `.orgdown/plugins/`; and the web's listing field is
  optional on the wire, because a page that demanded it would turn an older
  bridge into a crash instead of a shorter list.

## Alternatives considered

* **A banner at the top of the section** ("2 folders could not be read").
  Rejected: the sentence that matters is the host's, per folder, and a count
  without it is a puzzle.
* **Log it to the console.** Rejected: the user is not in the console; the whole
  point is the surface where they went looking.
* **Make `listPlugins` return them as plugins with an error field.** Rejected:
  `InstalledPlugin` promises a name, permissions and a version, and a folder that
  could not be read has none of those. A separate list is the honest shape.
* **Delete or quarantine the folder.** Rejected: it is the user's file, and this
  application does not tidy up other people's directories (`ADR-0125` §5.5).
* **Run the plugin anyway and report what breaks.** Rejected: the manifest is
  what decides permissions, and running a program whose permissions could not be
  read is the one mistake `ADR-0003` exists to prevent.

## Compliance

* `apps/api/src/plugins/handler.test.ts` — a half-written manifest and a missing
  one are named, with the reader's own sentences, beside a readable plugin.
* `apps/web/src/features/plugins/store/plugin-store.test.ts` — the reason
  survives the trip into the store.
* `apps/web/src/features/plugins/components/PluginsSection.test.tsx` — the row,
  the sentence, and the readable plugin still listed (**fails with the row
  removed**).
* `pnpm plugin:check` — the same sentence, from the command line (`ADR-0192`).
* `pnpm verify` — the whole gate, which packages and checks the application
  (`ADR-0187`).
