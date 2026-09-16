# ADR-0076: A Shipped App Runs What It Ships

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/desktop` (`scripts/build-shell.mjs`, `scripts/build-service.mjs`,
  `src/app-paths.ts`, `electron-builder.cjs`, `vitest.config.ts`, `tsconfig.json`),
  `apps/api/src/server.ts`, the root `package.json`; `F-DP-005`;
  `ADR-0011`, `ADR-0039`, `ADR-0002`

## Context

`ADR-0011` built the shell, and `ADR-0039` gave it the one thing a shipped
application needs before anything else can be decided: **which folder it works
in**. The shell's own README has said since then that "packaging and signing" is
what remains, and it said why: the shell starts the service and the built web app
**from paths inside a checkout**.

Looking at what that sentence hides, three things are wrong with it, and each one
would have shown up as a shipped application that opens nothing:

* **It runs TypeScript.** `SERVICE_ENTRY` was `apps/api/src/server.ts`, run by
  `node` from `PATH`. A user who installs an application has no reason to have a
  Node that strips types — and Electron's own Node is a version behind the one
  this repository develops on.
* **Its paths are a checkout's.** `REPO_ROOT = app.getAppPath()/../..`,
  `WEB_ROOT = apps/web/dist`: correct for `pnpm dev`, meaningless in
  `/Applications/OrgDown.app/Contents/Resources`.
* **It cannot start at all after a fresh `pnpm install`.** pnpm 10 does not run
  dependency install scripts unless they are allowed, and Electron's binary is
  fetched by exactly such a script — so `pnpm --filter @orgdown/desktop dev`
  failed with "Electron failed to install correctly" and nobody had noticed.

## Decision

### 1. The shell and the service are built into bundles

`scripts/build-shell.mjs` and `scripts/build-service.mjs` (esbuild) produce
`out/main.js` and `out/service/server.js`. The shell bundles because it imports
the workspace's source-only packages (`@orgdown/orgdown-core` for the capture
chords); the service bundles for the same reason and one more — a shipped
application has no `node_modules` to resolve them from. `node:` builtins stay
external; `electron` is the shell's only external import, because the host is not
a library.

`tsconfig.json` therefore stops emitting and becomes what it always was in
practice — a type-check — and the two bundles are the build.

### 2. A packaged application runs the Node it ships

`src/app-paths.ts` decides the four paths for the layout the shell is running in
(`app.isPackaged`, `process.resourcesPath`), and `serviceRuntime` decides what
starts the service: **`process.execPath` with `ELECTRON_RUN_AS_NODE=1`** when
packaged — the Electron binary acting as plain Node, the one interpreter the
application can be sure it ships — and the `node` on `PATH` from a checkout. The
existing `ORGDOWN_NODE` override still wins, because debugging a packaged build
with a different interpreter has to be possible.

### 3. Serving the app must not depend on the entry file's name

`apps/api/src/server.ts` ended with "only listen when run directly", written as
`/server\.ts$/.test(process.argv[1])`. The bundled service is `server.js`, so a
packaged application would have started a service that **exited immediately and
printed nothing** — the first thing this work found, and the reason the fix is
recorded here rather than in a commit message. It now compares
`import.meta.url` with the file the interpreter was pointed at, which is what
"run directly" means and is true of a bundle.

### 4. The packager is configured, and signing is not

`electron-builder.cjs` ships `out/` (shell and service), `preload.cjs` and
`assets/`, and puts the renderer and the service in `Resources/` where the shell
resolves them. `electronDist` points at the Electron the workspace installed, so
the packaged version is the one `pnpm dev` runs and no second copy is fetched.
Signing and notarisation are **off**, because a certificate belongs to a person
rather than to a repository; `pnpm dist` builds an unsigned application, which
runs on the machine that built it.

### 5. `pnpm install` is allowed to fetch the binary, and the gate does not need it

The root `package.json` allows Electron's and esbuild's install scripts
(`pnpm.onlyBuiltDependencies`), so a fresh clone can start the desktop app. The
shell's *build output* is now ignored by git and excluded from Vitest: a stale
compiled `out/*.test.js` was being run as a test, which is how the suite reported
94 tests where 47 exist.

`pnpm verify` still runs without the Electron binary (`ADR-0011` §5): the shell's
decisions are type-checked through `tsconfig.check.json`, the new path and
runtime decisions are unit tests, and the *packaging* step is the one thing the
gate cannot reach.

## Consequences

* The three things that would have made a shipped application open nothing are
  fixed, and two of them were live bugs in the checkout: the service could not
  start from a bundle, and the desktop app could not start from a fresh install.
* What is verified here, in order of how much it proves: the bundles build; the
  **service bundle, alone in a directory with only `web/` and `service/`, answers
  `/health` and serves the renderer**; **`ELECTRON_RUN_AS_NODE` runs that bundle**
  (Electron 37's Node, v22.21.1); **`pnpm --filter @orgdown/desktop dist` builds
  `OrgDown.app` and a zip**; and **the packaged application starts and works** —
  it spawned its service *from inside the bundle* (`…/OrgDown.app/Contents/Resources/service/server.js`,
  running as `…/OrgDown.app/Contents/MacOS/OrgDown`), the service served
  `Resources/web`, two renderer processes existed (the window and the hidden
  capture window), `/health` answered, and killing the application stopped the
  service. Not verified: signing and notarisation, which need a certificate this
  repository does not have.
* The shell's own start is now `pnpm --filter @orgdown/desktop dev`, which builds
  before it opens. A shell that runs a stale bundle is a shell whose behaviour
  depends on when somebody last built.
* The bundle is one file per program (1.3 MB for the service), which is the price
  of not shipping a `node_modules` tree beside the application.

## Alternatives considered

* **Keep running the TypeScript sources, and require Node ≥22.6 on the user's
  machine.** Cheapest, and it makes "install OrgDown" mean "install Node first" —
  for an application whose whole claim is being a local program.
* **Compile every workspace package to JavaScript** (`tsc --build` across the
  monorepo) instead of bundling. Honest, and it changes what every source-only
  package is for (`ADR-0002`'s "one implementation" story is about source, not
  artefacts); bundling leaves the packages as they are and puts the packaging
  question in the package that packages.
* **Ship the service inside the asar archive.** The Electron-as-Node trick needs a
  real path the interpreter can be pointed at, and the renderer's `dist` is
  served as a directory by the service. Both live in `Resources/` for that
  reason.
* **Run the service inside the shell's main process.** Fewer moving parts, and it
  contradicts `ADR-0011` §3 and the boundary `ADR-0008`/`ADR-0023` drew: the
  service is its own process, and the shell starts it rather than becoming it.
* **Turn signing on with a self-signed certificate.** It would make the build
  look finished and would still be refused by Gatekeeper on any machine but the
  one that built it.
* **A `dmg` as the macOS target.** The usual thing to hand somebody, and it hangs
  in a build session without a window server: `hdiutil` waits for one, so the
  build looks broken rather than desktop-less. The target is `dir` and `zip`;
  `dmg` is one word away for anybody shipping from a machine with a session.
* **Leave packaging to whoever ships first.** The three bugs above are exactly the
  kind that surface at that moment, on somebody's release day.

## Compliance

* `apps/desktop/src/app-paths.test.ts` — a checkout and a packaged application
  resolve web, service, preload and assets differently; the packaged runtime is
  the Electron binary with `ELECTRON_RUN_AS_NODE`; the environment override wins
  in both layouts.
* `apps/desktop/vitest.config.ts` — only `src/**/*.test.ts` is a test, so build
  output cannot be counted as one.
* Built and run by hand: `node scripts/build-service.mjs` then
  `node out/service/server.js` with `PORT` and `ORGDOWN_WORKSPACE` set — the
  service answered `/health` with `{"status":"ok"}`. Before the entry-guard fix
  the same command exited silently.
* Packaged and started by hand: `pnpm --filter @orgdown/desktop dist`, then
  `dist/mac-arm64/OrgDown.app/Contents/MacOS/OrgDown`. The process list showed
  the main process, **two renderer helpers** (the window and the hidden capture
  window) and one child running `Resources/service/server.js` **with the
  application's own binary** — `ELECTRON_RUN_AS_NODE`, exactly as
  `serviceRuntime` decided. `curl http://127.0.0.1:4317/health` answered
  `{"status":"ok"}`, `/` served the renderer out of `Resources/web`, and killing
  the application left nothing listening.
* `pnpm verify` — the gate, which now builds both bundles (`apps/desktop build`)
  and still passes without the Electron binary installed.
