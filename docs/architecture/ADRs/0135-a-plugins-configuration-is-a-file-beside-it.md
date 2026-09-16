# ADR-0135: A Plugin's Configuration Is a File Beside It

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the second item of the plugin review's route: `docs/architecture/plugin-architecture-review.md` §5.2, `F-DP-003` US3.4)
* **Scope**: `apps/api` (`plugins/config.ts` (new), `plugins/registry.ts`, `plugins/run.ts`, `plugins/handler.ts`, `server.ts`); `apps/web` (`shared/api/plugin-bridge.ts`, `features/plugins/store/plugin-store.ts`, `features/plugins/components/PluginsSection.tsx`); `examples/word-count/`; `F-DP-003` US3.4, `F-CI-007`/`F-CI-006`/`F-OI-003` (the connectors that need it); `ADR-0125` §5.2, `ADR-0003` (a plugin is the user's own program), `ADR-0134` (triggers), `ADR-0002`

## Context

The plugin review's second recommendation was per-plugin configuration, and the reason it comes right after triggers is concrete: **a plugin that needs an API key cannot ask for one.** The host has no carrier for "the user's answer to this plugin's own question", so a connector, an OCR engine or a transcription engine can only be configured by editing files by hand — which is exactly the work this product removes.

The review named the shape (`US3.4`): `.orgdown/plugins/<id>/config.json`, beside the plugin, travelling with the workspace, with the **interface doing key/value editing and the plugin interpreting the keys**. It is also the prerequisite the review listed for two other items: finer-grained authorisation for connectors (`§5.2` before `§5.1`'s network language) and the version check (`§5.3`) that a configured plugin needs before it is silently started.

## Decision

### 1. The carrier is a file beside the plugin, not a settings database

`.orgdown/plugins/<id>/config.json`. Three rules this repository already follows decide it:

* **it travels with the workspace** — the same reason the enabled list is `.orgdown/plugins.json` (`ADR-0065`): it is a decision about *these notes*;
* it is **text a person can read and hand-edit**, which is the promise the manifest makes (`ADR-0003`);
* deleting it **loses no knowledge the workspace has**, which is `ADR-0002`'s test — the file holds the user's answer to a plugin's question, and the plugin is the only thing that interprets it.

### 2. The host stores the shape, and not the meaning

What the host knows about is one flat object of strings, numbers and booleans — the shape a key/value editor can show **and** the shape that survives a hand-edit. A nested object is refused at the door (a structure the editor cannot display), `null` is refused (an absent key spelled two ways), and lists are refused (not a key/value pair at all). What any key *means* belongs to the plugin: `ADR-0125` §5.2, and a schema here would be this application inventing an interface on somebody else's behalf.

### 3. No file is `{}`; a broken file is a refusal

A plugin nobody configured gets `{}` and behaves the way it does in a fresh workspace. A file that **is there but unreadable** is different, and the run is refused with a sentence naming the file:

> 插件「字数统计」的配置读不出来：`.orgdown/plugins/word-count/config.json` 不是合法的 JSON。

A plugin told "nothing is configured" when the user *did* configure something behaves in a way nobody asked for — and a typo in a settings file is exactly the kind of thing that has to be said out loud rather than worked around.

### 4. It is handed over on every run, and needs no permission

`input.config` travels with every invocation: the settings row, a command in the palette, and a capture trigger alike. It needs no permission of its own, because it is not workspace text — **the user typed it for this plugin**, and the plugin is the only reader it has. (The permissions gate *the user's notes*; a plugin cannot read somebody else's configuration, because the host hands over only its own.)

### 5. The row edits key/value pairs, and the file is where it lives

The settings row shows the path, the rows as stored, an 「加一项」 button, a 保存, and a 删 for each row. Two decisions worth writing down:

* **a blank key is not a setting**: a row somebody added and has not filled in, or one they emptied to delete, is left out rather than stored under an empty name;
* **what the editor writes is what a hand-edit means**: `true`/`false` are booleans and a plain number is a number, so a plugin that asks for `120` is not handed `"120"` just because the answer arrived through a text field. Anything else is text.

A file the host cannot read is shown in the row (with the reason), and **saving replaces it** — the way out of a typo is the same control that caused it.

### 6. The example plugin reads it, so the contract is executable

`examples/word-count` reads `config.unit` (what to call the thing being counted, default `个字`), and the CI test drives it twice: once with nothing configured, once with `{"unit":"words"}` written into the file. The guide documents the field, and the plugin's own README says which keys it knows.

## Consequences

* **Measured on the running application** (a real bridge over a scratch workspace, the `demo` dataset in the window, `examples/word-count` installed and enabled):
  * `BEFORE (file): {}` — the settings row shows the path `.orgdown/plugins/word-count/config.json`, its rows, 加一项 / 保存配置, and the note that blank rows are not written;
  * typing `unit` = `words` and pressing 保存 sends `POST /plugins/config {"id":"word-count","config":{"unit":"words"}}` and leaves the file as `{ "unit": "words" }`;
  * running the plugin from the palette over 间隔重复 answers **`594 words`** — it answered `594 个字` before the file existed. **That difference is the whole feature**: the host stored a key it does not understand, and the plugin turned it into behaviour.
* A connector, an OCR engine or a transcription engine can now ask for an API key, a folder or a language without anybody opening a hidden directory.
* **Named, not hidden**: there is no per-plugin *schema*, so the panel cannot say which keys a plugin expects (the plugin's README does); there is no secret handling (a token written here is plain text in the workspace, which is the same promise and the same limit as `.orgdown/calendar.json`); a nested or list-shaped configuration is refused rather than supported; and a configured plugin still has no version check (`ADR-0125` §5.3, still open).

## Alternatives considered

* **A settings database** (`.orgdown/settings.json` with a section per plugin, or a key-value store in the browser). Rejected: it would not travel with the notes, would not be hand-editable, and would put a plugin's private answer where a person cannot see it — the same reasoning that put the enabled list in a file (`ADR-0065`).
* **A schema declared in the manifest** (`"config": [{ "key": "unit", "type": "string" }]`). Rejected for this slice: it is a declarative template language, and `ADR-0125` §5.2 put the schema with the plugin. It is the obvious next step if key/value editing turns out to be too little — and the file shape does not change if it lands.
* **Typed fields in the interface** (a checkbox for booleans, a number input). Rejected for now: the type would have to come from somewhere, and the only something that could say is a schema the host does not have. The editor parses what a hand-edit would mean instead, which keeps one interpretation.
* **Passing the configuration only to plugins that declare `workspace:read`.** Rejected: the configuration is the user's answer to *this plugin's* question, not workspace text, and gating it would make a configuration-only plugin impossible.
* **Treating an unreadable file as `{}`.** Rejected: it silently changes what the plugin does, in a way nobody can see, which is the failure mode this record exists to avoid.

## Compliance

* `apps/api/src/plugins/config.test.ts` — the shape (strings, numbers and booleans; a nested object, `null`, a list, an empty key and a non-object each refused); no file and no workspace are `{}`; a written file is sorted and ends with one newline; a file that is there but unreadable reports the file.
* `apps/api/src/plugins/run.test.ts` — the configuration travels with every run and needs no permission; an unreadable one stops the run **before a process exists**.
* `apps/api/src/plugins/handler.test.ts`, `apps/api/src/server.test.ts` — the route writes where it should, answers with the list as it stands, refuses a nested shape with 400, and refuses a plugin nobody installed with 404.
* `apps/api/src/plugins/example.test.ts` — `examples/word-count` answers `15 words` when the file says `{"unit":"words"}`, and `15 个字` when it does not.
* `apps/web/src/features/plugins/components/PluginsSection.test.tsx` — the rows show what the file says; saving writes what was typed (a plain number as a number); a broken file is shown with the reason and saving replaces it; a blank row is not stored; removing a row removes the setting.
* Measured on the running application: the numbers in Consequences, with the settings row and the plugin's answer screenshotted.
* `pnpm verify` — the whole gate.
