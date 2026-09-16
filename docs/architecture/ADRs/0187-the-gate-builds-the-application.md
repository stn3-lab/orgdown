# ADR-0187: The Gate Builds the Application It Ships

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `E11`; the project's own goal
  names a packaged desktop client and `pnpm verify` as the gate)
* **Scope**: `package.json` (`package:desktop`, `check:desktop`, the `verify`
  chain), `scripts/check-desktop-bundle.mjs` (new), `apps/desktop/README.md`,
  `README.md`; `ADR-0076` (what a shipped application contains), `ADR-0011` (the
  shell is not a second application), `ADR-0143` (a plugin is judged against the
  version the *application* reports)

## Context

The desktop client is named in this project's goal: a local-first second brain
that ships as a packaged Electron application. It exists and it works —
`pnpm --filter @orgdown/desktop dist` produces `OrgDown.app` plus a zip, and a
set of probes drive the packaged bundle through real work (`ADR-0149`, and every
packaged probe since).

What it did not have is a place in the gate. `pnpm verify` builds, tests and
lints; `pnpm build` compiles the shell's source into `out/`; and then
**packaging was a step somebody remembered to run**. A step that is only
remembered is a step that gets skipped, and this one fails silently in the worst
way: the packager copies `apps/web/dist` into the bundle, so a bundle built from
a stale renderer still starts, still serves, and still answers — it is simply
last week's interface, and no probe run against it would be measuring the
program anybody ships.

The other half is the version. A plugin's `engines` is judged against the version
the application reports (`ADR-0143`), which in a packaged build is the version
inside the bundle. Nothing checked that the number in `OrgDown.app` was the
number in this workspace.

## Decision

### 1. `pnpm verify` packages the application, then looks inside it

The chain gains two steps, in this order:

```
… && pnpm run build && pnpm run package:desktop && pnpm run check:desktop
```

`build` produces the renderer and the shell; `package:desktop`
(`pnpm --filter @orgdown/desktop dist`) turns them into this platform's
application; `check:desktop` reads the result. The point of the ordering is that
the thing being checked was made by *this* run.

Packaging needs no window server on purpose: the macOS targets are `dir` and
`zip`, not `dmg` (`ADR-0076`), so this is a step a machine without a desktop can
run.

### 2. The check reads the bundle rather than trusting a manifest

`scripts/check-desktop-bundle.mjs` asks four questions, and every one of them is
a way this has gone wrong or would go wrong unseen:

1. **The bundle is there and executable** — the platform's own shape
   (`dist/mac*/OrgDown.app/Contents/MacOS/OrgDown`, `win-unpacked/OrgDown.exe`,
   `linux-unpacked/orgdown`).
2. **The renderer inside is this run's build.** Every asset `apps/web/dist/index.html`
   names — and Vite's content hash is in the name, so a name *is* a version — is
   named by the packaged `web/index.html` and present in the packaged
   `web/assets/`. A stale or partial copy fails by name.
3. **The shell is inside the archive and the service is beside it.** `out/main.js`
   and `preload.cjs` in `app.asar`; `service/server.js` as a real file in
   `Resources` (`ADR-0076`: a shipped application runs the service with
   Electron's own Node, which cannot open a file that only exists inside an
   archive).
4. **The version it will report is this workspace's version** — `Info.plist` on
   macOS, the archive's own `package.json` everywhere else.

Reading the archive directly (twenty lines: a header size, a JSON length, then
the contents) is deliberate. A hand-written manifest of "what should be in the
bundle" would be a second description of the bundle, and the two would drift —
the check has to look at the thing, not at a note about the thing.

### 3. Running it stays a probe

The gate does **not** launch the application. Launching needs a display, the
shell keeps one instance of itself (`ADR-0149`), and the probes that drive it
(`scripts/transcribe-plugin-probe.mjs`, `scripts/day-named-journal-file-probe.mjs`,
`scripts/follow-up-probe.mjs`, `scripts/agent-view-probe.mjs`) take minutes
apiece. What the gate guarantees is the premise those probes depend on: the
bundle on disk is the build this run made.

## Consequences

* **Measured**: `pnpm run package:desktop` takes about 14 seconds on a warm
  checkout, so `pnpm verify` goes from roughly 45 to roughly 60 seconds. That is
  the price of the deliverable being true at every step.
* **Measured, in the failing direction**: pointing `apps/web/dist/index.html` at
  a name the bundle does not have makes the check fail with
  `打包版里的渲染层不是这一次构建的（缺 /assets/index-stale000.js）` and
  `打包版里少了这些文件`, and moving `Resources/service` aside makes it fail with
  the sentence about `ADR-0076`. Both were put back and re-measured green.
* **Anyone can now start from a verified bundle**: after `pnpm verify`, the
  probes no longer need their own packaging step — the application they are told
  to launch has just been built. The probe guide says so.
* **Named, not hidden**: signing and notarisation are still not checked, because
  a certificate is the maintainer's and not the repository's (`ADR-0076`); the
  Windows and Linux layouts are read by the same script but have **not** been
  measured here, so what this record proves is the macOS bundle; and a `dmg`
  stays out of the gate for the reason it is out of the packager.

## Alternatives considered

* **Leave packaging manual and describe it in the README.** Rejected: it is
  already described, and the failure mode is a bundle that starts and shows the
  wrong interface. Documentation does not catch that; a comparison of hashes
  does.
* **Check only that `dist` exits 0.** Rejected: it would pass for a bundle whose
  renderer was never copied, or whose archive lost the shell — both are packaging
  failures that leave a directory behind.
* **Keep a checked-in list of expected bundle contents.** Rejected for the reason
  in §2: a list is a second truth about the bundle.
* **Launch the application in the gate and read `/health`.** Rejected for now: it
  needs a display and a free port, and the four packaged probes already do this
  against a bundle the gate has just produced.

## Compliance

* `pnpm run check:desktop` — green on the bundle produced by this run, and the
  two failing directions in Consequences were measured by hand.
* `pnpm verify` — the whole chain, now including `package:desktop` and
  `check:desktop`.
* `README.md` — the script list and the `verify` description name the new steps.
* `apps/desktop/README.md` — the "Verified / unverified" section says what the
  gate now covers, and what stays manual.
