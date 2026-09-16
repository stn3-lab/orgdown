# ADR-0065: Enabling a Plugin Is the User's Answer

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/api` (`src/plugins/handler.ts`, `src/server.ts`), `apps/web`
  (`shared/api/plugin-bridge.ts`, `features/plugins/components/PluginsSection.tsx`,
  `features/journal-settings/JournalSettingsDialog.tsx`, `vite.config.ts`); `F-DP-003`;
  `ADR-0003` (a plugin is the user's own program), `ADR-0023` (the bridge answers only this
  machine), `ADR-0036` (the program writes, not the thing that proposed)

## Context

`ADR-0003` landed the plugin model: a folder with a manifest in `.orgdown/plugins/<id>/`, an
enabled list in `.orgdown/plugins.json`, and two loopback-only routes — `GET /plugins` and
`POST /plugins/run`. What it did not have was a way for a user to *do* anything: the enabled list
was written by no route at all, so the only way to turn a plugin on was to edit a JSON file by
hand, and the only way to run one was `curl`.

That is the state a permission model is easy to ship in and useless to have: the two decisions
`ADR-0003` describes — "may this run at all?" and "run it now" — were both in the user's head and
neither in the application.

## Decision

### 1. Two acts, and the surface says which is which

The settings dialog gained a **插件** section. It lists what is installed and offers exactly the
two things the model has:

* **启用** — a switch. This is the decision about trust, and it is the user's: what a plugin asks
  for is shown *before* the switch is flipped, in the words of somebody deciding (读取工作区文件,
  使用网络…), because the manifest is the whole of what this application promises to read and a
  permission nobody was told about is not one they granted.
* **运行** — a button, and the file it should look at when it declared `workspace:read`. Enabling
  is permission to be *asked*; nothing runs until this is pressed, which is what `ADR-0003` meant
  by "a plugin is not started because it exists".

### 2. A route for the answer, and only this machine can give it

`POST /plugins/enable` writes the list beside the workspace, so the answer travels with the notes
it is about. It refuses:

* an id that is not installed (a list is not a place to keep names of things that are not there —
  a typo would look like a plugin that does nothing);
* a request without both fields (400);
* a request from anywhere but this machine (403, by the same guard as every other route,
  `ADR-0023`) — a decision about what may run is not one a network gets to make.

### 3. What a run produces is shown as what it asked for

The result panel prints the plugin's text, and then its **requests**: which files it asked to
change, and how many entries it asked to append to the timeline. A plugin never writes
(`ADR-0036`); the panel says "它请求修改：…" because that is what happened.

### 4. The bridge being absent is a sentence, not a crash

The application runs with or without the local bridge, and the plugin section says so: a failed
call becomes a line of text naming the bridge, the run button is disabled until a plugin is
enabled, and a workspace with nothing installed says where a plugin would go.

## Consequences

* The plugin model is now reachable: install a folder, open 设置 → 插件, turn it on, run it. Proved
  end to end in a browser against a real bridge and a real child process — the run wrote
  `.orgdown/plugins.json` and a plugin counted a real note (33 个字).
* **A gap the probe found, and it would have shipped broken**: `vite.config.ts` proxied `/agents`,
  `/calendar/` and `/share/` to the bridge but **not `/plugins`**, so in development the section
  would have asked the dev server and always failed. The proxy rule is now beside the others, and
  the reason it was needed is the reason the probe exists.
* `apps/web/src/features/plugins/` is the first web feature whose subject is *somebody else's
  program*. It is deliberately thin: list, switch, run, answer — and nothing that installs,
  schedules or sandboxes anything.
* A workspace with several plugins lists them all; a plugin with no description and no permissions
  shows its name and version and nothing else, which is honest rather than padded.

## Alternatives considered

* **A plugin marketplace or an installer.** A different product: `ADR-0003` says installation is a
  folder the user places, and the application's job is to read it.
* **Auto-running a plugin when its folder appears.** The opposite of the model: presence is not
  consent.
* **Hiding the enabled file behind application storage.** It is beside the workspace because it
  travels with the notes and a user can read it with `cat`; the UI writes the same file.
* **Running a plugin on the current note without asking for a path.** Convenient, and it would make
  "which file did that read" a guess; the path is typed, and it is checked against the workspace on
  the other side.
* **A separate dialog for plugins.** The settings dialog is where decisions about this workspace
  live, and "which programs may run here" is one of them.

## Compliance

* `apps/api/src/plugins/handler.test.ts` — enabling writes the list beside the workspace and
  answers with the list as it stands; turning it off leaves `"enabled": []` rather than an empty
  string; a plugin that is not installed is refused and its name is not remembered; a request
  without both fields is a 400; there is nothing to enable before a workspace is open.
* `apps/api/src/server.test.ts` — the route turns a plugin off and answers 200 with the list, an
  unknown id is 404, and the same route from another machine is 403.
* `apps/web/src/shared/api/plugin-bridge.test.ts` — the envelope is unwrapped, a refusal becomes the
  sentence the bridge sent, a bridge that is not there becomes a sentence rather than an exception,
  and the run body carries a path only when one was given.
* `apps/web/src/features/plugins/components/PluginsSection.test.tsx` — the list shows name, version,
  description and permissions; the switch asks the bridge to enable and shows the answer; a run
  over a typed path shows what came back; a disabled plugin cannot be run; an empty workspace says
  where plugins live.
* Verified by hand in a browser against a running bridge and a real plugin (`docs/guides/ui-probes.md`):
  设置 → 插件 lists 字数统计, flipping 启用 wrote `word-count` into `.orgdown/plugins.json`, and 运行
  over `notes/reading.org` answered 「33 个字」.
* `pnpm verify` — the whole gate.
