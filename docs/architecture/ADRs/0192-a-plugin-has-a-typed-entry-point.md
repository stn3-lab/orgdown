# ADR-0192: The Contract Is a Package, and a Plugin Can Be Tried Before It Is Installed

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `E4`, "类型化 SDK 与调试工具";
  `docs/architecture/plugin-architecture-review.md` §5.4)
* **Scope**: `packages/orgdown-plugin-sdk/` (new),
  `apps/api/src/plugins/{manifest.ts,run.ts,cli.ts,cli.test.ts}`,
  `apps/web/src/shared/api/plugin-bridge.ts`,
  `apps/web/src/features/plugins/components/PluginsSection.tsx`,
  `docs/guides/writing-a-plugin.md`; `ADR-0003` (a plugin is the user's own
  program), `ADR-0134`/`ADR-0163`/`ADR-0185` (the triggers), `ADR-0143` (engines)

## Context

The plugin model has been finished for a while — manifests, permissions, five
triggers, configuration, files, imports, themes, version compatibility — and it
had **no contract to program against**. Three separate descriptions of the same
wire format existed:

* the host's own types (`apps/api/src/plugins/manifest.ts`, `run.ts`),
* the web application's copies in `plugin-bridge.ts`,
* the guide's prose.

They had already drifted. The web's `PluginTrigger` type — its own union, typed
out by hand — read `'capture' | 'command' | 'schedule'`. When `ADR-0185` added
**`transcribe`**, the host learned the word and the settings row did not: a
transcriber plugin got a chip with no label, from a vocabulary that had never
heard of it. Nothing failed, because nothing was checking.

And writing a plugin had one loop: copy the folder into a workspace, enable it
in the settings, press a button. When the *manifest* is what is wrong, that loop
tells the author nothing at all — `listPlugins` skips a manifest it cannot read,
so the plugin simply does not appear.

## Decision

### 1. The contract is a package, and the application imports it

`packages/orgdown-plugin-sdk` holds what a plugin declares
(`PluginManifestFile`, `PluginPermission`, `PluginTrigger`, `PluginSchedule`,
`PluginImport`) and what crosses the pipe (`PluginRequest`, `PluginAnswer`,
`PLUGIN_PROTOCOL_VERSION`). The **host imports it** (`manifest.ts`, `run.ts`) and
so does the **web application** (`plugin-bridge.ts`), which is what makes the
drift above impossible rather than unlikely.

It is a **types** package on purpose. A plugin is the user's own program,
started by the host with whatever its manifest names; shipping a runtime helper
that reads stdin would tie authors to a build step this application does not
control, and the examples in this repository are dependency-free for the same
reason. What the package buys is that an author's editor and the application
agree about the shape of the JSON — and that the moment one of them gains a
word, the other stops compiling.

### 2. The host keeps the *reading*, and now says why

`readPluginManifest(raw)` returns the manifest **or the sentence explaining what
is wrong** — `声明了 capture 就要同时声明 workspace:read：…`,
`permissions 里有这个版本不认识的名字：…`, and so on. `parsePluginManifest`
stays as the narrow reading for callers whose only question is "can this be
used" (the registry), so nothing had to change for them.

### 3. A tool that runs the application's own path

`pnpm plugin:check <folder>` prints what the host read — id, name, command,
permissions, triggers, cadence, engine range, formats — or the reason it could
not.

`pnpm plugin:run <folder> […]` installs the folder into a **temporary
workspace**, enables it there, and calls the host's own `runPlugin`, with
`--trigger`, `--path`, `--text`, `--import` and `--audio` choosing what it is
given. What it prints is what the author cannot otherwise see: the request that
was sent, the answer, and the application's reading of it — what it would write
into the journal, which files it would create or change, what an import could
not read, and which permission was missing when that is the failure.

Nothing about it is a second implementation: a tool that spawned the process
itself would be a second answer to "what does the application do with a plugin",
which is exactly the difference an author is trying to find.

## Consequences

* **A real drift, caught by the type checker**: importing the vocabulary into
  `plugin-bridge.ts` failed the build on `PluginsSection.tsx`, whose trigger
  labels had no entry for `transcribe`. The label — 「录音上按「转文字」时跑」 —
  exists now, and a test keeps the sentence there. (`ADR-0185` shipped a
  trigger whose chip could not be read by the settings dialog.)
* **Measured**: `pnpm plugin:check examples/word-count` prints the manifest;
  `pnpm plugin:run examples/word-count --trigger command --text "你好，世界"`
  prints `它说：5 个字`; the import example answers with an Org document;
  the transcriber example, unconfigured, fails with **its own** sentence
  (`这个插件还没有配置转写程序：…`), which is the host wrapping the plugin's first
  line of `stderr`. Five process-level tests in `cli.test.ts` hold all of it.
* **Falsified the other way**: adding a word to the closed list fails the guide
  test (the guide is the contract's other half); removing the label fails the
  settings test; `readPluginManifest`'s sentence is what the CLI prints, so a
  manifest refused for any of the eight reasons is now nameable.
* **`E4` is done as far as this repository can go**: the register's two halves —
  a typed SDK and debugging tools — exist and are exercised. What is left is
  outside a monorepo's reach: publishing the package to npm so an author can
  `pnpm add @orgdown/plugin-sdk`, and step-through debugging (**named, not
  hidden**).
* **Named, not hidden**: the settings dialog still says nothing about a folder
  whose manifest cannot be read (the tool says it; the interface does not — the
  command to fix that is in the guide, and this is the next step if authors ask);
  `--text` writes a file into the temporary workspace, because the host hands a
  plugin **files**, not strings; and the tool does not touch the workspace you
  are standing in — everything happens in a `mkdtemp` that is removed again.

## Alternatives considered

* **A runtime SDK** (`runPlugin(handler)` for authors). Rejected: a plugin is
  started by the host with the command its manifest names, in **its own folder**
  — the example folder copied into somebody's workspace cannot resolve this
  repository's packages. A helper would only work after publishing, and until
  then it would be a promise the examples could not keep.
* **Keep the types in the host and copy them into the web app** (today's
  arrangement). Rejected: that is the drift this record is about, and the copy
  was already one word behind.
* **A manifest schema (JSON Schema) instead of TypeScript types.** Rejected for
  now: the host's reader *is* the schema, and a second one would be a second
  answer to "what is a valid manifest" — the exact failure mode the parity test
  for `#+INCLUDE:` exists to prevent (`ADR-0190`).
* **Make the tool spawn the plugin itself.** Rejected: the permissions, the
  workspace guard, the timeout, the reading of `writes`/`creates`/`kept` are the
  host's, and a tool that skipped them would answer a question nobody asked.
* **Install the folder into the user's workspace temporarily.** Rejected: the
  tool is for trying things out, and a debug loop that writes into the notes you
  are working in is a debug loop that can lose them.

## Compliance

* `packages/orgdown-plugin-sdk/src/manifest.test.ts` — the guide names every word
  in the closed lists (**fails when a word is added and not documented**).
* `apps/api/src/plugins/cli.test.ts` — check, a manifest that cannot be read,
  a run over a snippet, an import handed over, and bad arguments.
* `apps/web/src/features/plugins/components/PluginsSection.test.tsx` — a
  transcriber plugin's chip says what it is for.
* `apps/api/src/plugins/manifest.test.ts` — unchanged, and still asserting the
  exact closed lists (now the package's).
* `pnpm verify` — the whole gate, which packages and checks the application
  (`ADR-0187`).
