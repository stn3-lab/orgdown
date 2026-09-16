# ADR-0143: A Plugin Says Which Versions It Was Written For

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `E1` and `E2`)
* **Scope**: `apps/api` (`plugins/manifest.ts` (`engines`), `plugins/engines.ts`,
  `plugins/registry.ts`, `plugins/run.ts`, `plugins/handler.ts`, `server.ts`
  (`/plugins/uninstall`), `version.ts`, `version.test.ts`); `apps/web`
  (`shared/api/plugin-bridge.ts`, `features/plugins/store/plugin-store.ts`,
  `features/plugins/components/PluginsSection.tsx`); `apps/desktop` (`src/main.ts`);
  `F-DP-003`, `F-DP-003` §US3.2/§US3.3; `ADR-0003` (the manifest and the refusal of
  anything it cannot read), `ADR-0125` §5.3/§5.5, `ADR-0065` (enabling is the user's
  decision), `ADR-0123` §5.3 of the review (`plugin-architecture-review.md`)

## Context

The manifest example in `ADR-0003` has carried `"engines": { "orgdown": ">=0.1" }`
since the plugin design was written. Nothing read it. The plugin review
(`plugin-architecture-review.md` §2) named the consequence: *"应用升级后插件是否还兼容，无人回答"* —
a plugin written against a protocol that has since changed would be loaded, run, and fail
in ways neither the user nor its author could explain.

The same review listed the other missing half of the plugin lifecycle: **uninstall**
(`ADR-0125` §5.5 — one route that removes the name from the enabled list, with the files left
to their owner). A list a user can add to but never subtract from is not a list they can
manage: a plugin folder dropped into `.orgdown/plugins/` was removable only by editing
`.orgdown/plugins.json` in a text editor.

## Decision

### 1. `engines.orgdown` is read, and it is npm's range language

```json
{ "engines": { "orgdown": ">=0.2" } }
```

The value is handed to **`semver`** (`validRange` + `satisfies`), not to a range parser written
here. Version-range semantics have a long tail — caret on `0.x`, tilde, partial versions,
conjunctive terms, prereleases — and a second dialect that merely looks like npm's would be a
compatibility claim nobody could check against anything. `semver` is added as a dependency of
`apps/api`, which is the process that decides.

### 2. Three verdicts, and a manifest that says nothing is not a mismatch

* **satisfied** — the plugin runs as it always did.
* **unsatisfied** — installed, readable, and **not run**.
* **unreadable** — the range is not something `semver` can read. This is its own verdict rather
  than a quiet "yes": the application does not guess at a compatibility claim it cannot check,
  and it does not blame the plugin for a range it simply cannot judge. It is kept out, and the
  reason says which of the two it is.

**No `engines` is no requirement.** Every plugin written before this field existed declares
nothing, and reading that as "incompatible" would break the installs that already work. The
manifest refuses `engines` only when it is present and *not* a map with a non-empty string under
`orgdown` — the same refusal an unknown permission gets (`ADR-0003`), because a requirement we
half-understand is exactly the claim nobody can check.

### 3. An incompatible plugin is listed, off, with the reason

The registry reports `compatible: false` and `incompatibleReason` (both sides named: what the
plugin asked for, and what this application is), and reports the plugin as **not enabled**
whatever the enabled list says. That is one seam instead of five: the capture loop, the schedule
loop, the command palette and the settings all ask the same `enabled` flag, and none of them can
forget to check compatibility.

**The user's decision stays in the file.** Enabling is written beside the workspace
(`ADR-0065`); an application upgrade that makes the plugin compatible again brings it back
without anybody clicking twice. Uninstalling is not a reason to lose it either, and neither is
the order in which a user upgrades and installs.

### 4. The refusals are 409, and they are not "not found"

Running one (`POST /plugins/run`) and turning one on (`POST /plugins/enable`) both answer **409**
with the sentence the settings row shows. Neither is 404 (the plugin *is* installed) and neither
is 502 (the plugin did nothing wrong). Turning one **off** still works: a stale name has to be
removable.

### 5. `POST /plugins/uninstall` forgets the name and names the folder

```json
{ "plugins": [ … ], "folder": ".orgdown/plugins/word-count" }
```

What goes is the **enabled list**, not the directory: the program is the user's file, in a folder
they granted this application, and an application that deletes folders out of it is not one to
point at your notes. The answer says where the program still is, the settings row repeats it
(`已经把「字数统计」从启用名单里拿掉了；程序还在 .orgdown/plugins/word-count/，你自己删掉它。`), and
deleting it is the user's act.

The one case only this route can fix is a name whose folder was already deleted by hand: it is
removed even though nothing is installed, because "the list has a name nothing answers to" is
exactly what it is for. An id that is neither installed nor on the list is a 404 — answering
"done" to a request about something that does not exist is how a settings dialog starts lying.

### 6. Which version is "this version"

`apps/api/src/version.ts` answers with, in order: `ORGDOWN_VERSION` — which the desktop shell sets
to its own `app.getVersion()`, the version the user actually installed — and a constant that
`version.test.ts` checks against every `package.json` in the workspace. The constant exists
because the service is bundled into one file for the desktop app and has no `package.json` to
read, and a drift test is cheaper than a runtime read that answers "unknown" in the one case that
matters.

## Consequences

* **Measured on the running application** (a real bridge over `/tmp/plugin-probe`, the demo
  dataset in the window, one extra plugin `future-plugin` with `"engines": { "orgdown": ">=9.0.0" }`
  and **listed as enabled** in `.orgdown/plugins.json`):
  * the bridge answers `[{"id":"word-count","enabled":true,"compatible":true,"reason":null},
    {"id":"future-plugin","enabled":false,"compatible":false,
    "reason":"它要求 OrgDown 的版本是 >=9.0.0，现在是 0.1.0。"}, …]` — installed, listed,
    **and not enabled**, though the file says it is;
  * the settings row reads
    `⚠ 这个插件不会被运行：它要求 OrgDown 的版本是 >=9.0.0，现在是 0.1.0。`, its 启用 checkbox is
    disabled, and 运行 is disabled;
  * `POST /plugins/enable {"id":"future-plugin","enabled":true}` → **409**
    `这个插件与现在的 OrgDown 不兼容，不能启用：它要求 OrgDown 的版本是 >=9.0.0，现在是 0.1.0。`;
  * `POST /plugins/run {"id":"future-plugin"}` → **409**
    `插件「将来才有的插件」与这个版本的 OrgDown 不兼容：…` with `"incompatible": true`;
  * `POST /plugins/uninstall {"id":"word-count"}` → 200, the row says
    `已经把「字数统计」从启用名单里拿掉了；程序还在 .orgdown/plugins/word-count/，你自己删掉它。`,
    and `.orgdown/plugins.json` becomes `{ "enabled": ["turn-into-task", "future-plugin"] }` —
    word-count gone from the list, its folder untouched.
* **A plugin can no longer be silently wrong about versions.** The settings, the palette, the
  capture loop and the schedule loop all ask the same question, so a plugin that stops matching
  stops being asked everywhere at once — and it says so in the one place the user looks.
* **The plugin lifecycle is complete for the ways a person actually manages one**: put a folder
  in, read what it asks for, turn it on, configure it, run it or let it run itself, and take it
  off the list. What remains from `ADR-0125` §5 is update (deliberately not offered) and the
  market (its own decision), both named below.
* **Named, not hidden**: no automatic *update* of a plugin (a program is the user's file, and
  "update" needs a source — the market decision); no uninstalling by deleting files (see §5); no
  compatibility check on anything but `orgdown` (a plugin may declare other engines for other
  hosts; this application reads the one key that is about it); no prerelease or build-metadata
  handling beyond what `semver` does by default (`0.1.0-beta.1` is compared as a prerelease, and
  a plugin that wants a prerelease range has to write it the way npm spells it).

## Alternatives considered

* **A range parser written here** (a comparison subset: `>=`, `^`, `~`). Rejected: the tails are
  where the bugs are — caret on `0.x`, partial versions, conjunction — and a dialect that looks
  like npm's but is not is worse than a dependency that *is* npm's rules. `semver` is one small
  package, and `apps/api` is the process that runs plugin programs anyway.
* **Refusing to load a plugin with an unreadable range as "not a manifest".** Rejected: the
  manifest *is* readable — we know its name, its permissions and what wakes it — and the honest
  report is "it asked for something we cannot judge", which is visible in the settings. Dropping
  it would leave the user with a folder that silently does nothing (`ADR-0125` §5.3).
* **Treating a missing `engines` as incompatible** (so every plugin must declare one). Rejected:
  it would break every plugin that already works, and "no requirement" is a true statement about
  a plugin that does not care.
* **Reporting `enabled` from the file and checking compatibility in each caller.** Rejected: the
  capture loop, the schedule loop, the palette, the settings and the run route would each have to
  remember, and the one that forgot would run a plugin nothing else would.
* **Uninstall that deletes the folder.** Rejected in `ADR-0125` §5.5 and again here: it is the
  user's file inside a folder they granted this application, and a bug in the wrong line would
  delete a program rather than a setting.
* **A 403 for the refusals** (the status a missing permission gets). Rejected: 403 says *you may
  not*, and what is true here is *this plugin cannot*: the request is well-formed and the
  permission story is fine, so 409 is the honest one.

## Compliance

* `apps/api/src/plugins/engines.test.ts` — the range matrix (including `ADR-0003`'s own `>=0.1`),
  the unreadable verdict, and the sentence naming both sides.
* `apps/api/src/plugins/manifest.test.ts` — `engines` is read, absent means nothing, and a shape
  that is not a map with a string under `orgdown` is refused.
* `apps/api/src/plugins/registry.test.ts` — an incompatible plugin is listed, `compatible: false`,
  reported as not enabled while the file still says enabled; a satisfied range stays enabled; an
  unreadable range keeps it out and says why.
* `apps/api/src/plugins/run.test.ts` — an incompatible plugin is refused with `incompatible: true`
  and **no process is started**.
* `apps/api/src/plugins/handler.test.ts` — enabling an incompatible plugin is 409 and writes
  nothing; uninstall removes the name and answers the folder; it also cleans up a name whose
  folder is gone; an unknown name is 404.
* `apps/api/src/server.test.ts` — the `/plugins/uninstall` route, its folder in the answer, and
  the loopback-only rule that every plugin route follows (`ADR-0023`).
* `apps/api/src/version.test.ts` — the constant equals every `package.json` in the workspace, and
  `ORGDOWN_VERSION` wins over it.
* `apps/web/src/features/plugins/components/PluginsSection.test.tsx` — the row shows the reason
  and offers neither switch nor run; uninstall asks for the id and repeats where the program is.
* `apps/web/src/features/plugins/store/plugin-store.test.ts` — uninstall replaces the list.
* Measured on the running application: the observations in Consequences, screenshotted
  (`/tmp/plugin-compat-row.png`).
* `apps/desktop/src/main.ts` hands `app.getVersion()` to the service as `ORGDOWN_VERSION` (the
  Electron main process has no unit-test host here; the reader of that variable is
  `version.test.ts`'s subject and the wire is documented in `apps/desktop/README.md`).
* `pnpm verify` — the whole gate.
