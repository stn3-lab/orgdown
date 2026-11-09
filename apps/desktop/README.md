# @orgdown/desktop

The Electron shell. It opens the web app in a window and starts the local
service that serves it, so a folder on disk, the agent bridge and the interface
are one application instead of three. See
[ADR-0011](../../docs/architecture/ADRs/0011-electron-shell.md).

There is no UI code here on purpose: the window loads the same renderer the
browser loads.

## Running it

```bash
pnpm install                              # links electron (and downloads its binary); one time
pnpm --filter @orgdown/web build          # the shell serves this build
pnpm --filter @orgdown/desktop dev        # builds the shell, then opens the window
```

`dev` builds two bundles first (`scripts/build-shell.mjs`,
`scripts/build-service.mjs`): the shell and the local service, into `out/`. The
service is bundled because a *shipped* application cannot assume a Node that runs
TypeScript (`ADR-0076`), and running the same thing in development is what keeps
the two from being different programs.

| Variable | Meaning |
| :--- | :--- |
| `ORGDOWN_BRIDGE_PORT` | Port the local service listens on. Defaults to `4317`, so it does not collide with a development bridge on `3000`. |
| `ORGDOWN_NODE` | Node executable used to start the service. Defaults to `node` on `PATH`. |
| `ORGDOWN_WORKSPACE` | Overrides the chosen folder, for a checkout. Normally unset: the folder comes from the tray's **选择工作区…** and is remembered in the shell's own config (`ADR-0039`). |
| `ORGDOWN_USER_DATA` | Where the shell keeps its **own** files (the remembered folder, the tray's state, Chromium's caches). Normally unset: the platform's user-data directory. A probe or a second checkout sets it so it never writes into the configuration the application somebody uses (`ADR-0149`). |
| `ORGDOWN_VERSION` | What a plugin's `engines` is judged against (`ADR-0143`). The shell passes its own `app.getVersion()`; a bridge started on its own falls back to the version in `apps/api/src/version.ts`. |

## What works today, and what does not

* **The window, the build and the bridge**: the shell serves `apps/web/dist` from
  `http://127.0.0.1:4317` and the renderer talks to `/agents` on the same origin,
  exactly as it does behind the Vite proxy in development.
* **Folders** (`ADR-0039`): the shell owns the choice — the tray's
  **选择工作区…**, or the window's connect button, which the shell answers. The
  folder is remembered beside the shell's own data, handed to the service as
  `ORGDOWN_WORKSPACE`, and read by the window over IPC, so the page, the capture
  chords, transcription and the published calendar all read **one** folder. A
  folder that was moved reads as "nothing chosen" and the window opens with the
  menu item that fixes it.
* **A folder the application was opened with is the workspace** (`ADR-0149`):
  dragging a folder onto the icon, **Open With ▸ OrgDown**,
  `open -a OrgDown ~/Notes`, or `OrgDown ~/Notes` on the command line. The path
  goes through the same body the tray's dialog uses — adopted, remembered, the
  service restarted against it, the windows reloaded, the chords re-registered —
  and an argument that is a file, a switch or a path that is not there is not
  adopted (`describeWorkspace` owns that rule). A **shipped** application is one
  application: a second launch hands its folder to the running one and exits,
  which is what makes "open it with OrgDown" work while OrgDown is open. A
  checkout is deliberately exempt, so two `pnpm dev` shells are two experiments.
* **Global capture** (`ADR-0012` stage C2). `Cmd/Ctrl+Shift+I` opens the capture
  box from anywhere on the machine; `Cmd/Ctrl+Shift+S` does the same *and* records
  which application and window were in front. Details:
  * The chords come from the workspace: `captureShortcuts.blank` and
    `captureShortcuts.context` in `.orgdown/config.json`. With no folder chosen
    the defaults are used. Editing the file re-registers
    them within a couple of seconds, and a chord the system already owns is
    **reported**, not silently dropped.
  * The capture window is built hidden at startup and reused, so pressing the
    chord is showing a loaded window rather than loading one. It loads the same
    application at `/?capture=blank` and writes through the same repository the
    main window uses — the shell never writes a file itself.
  * Context is enriched *after* the box is up: if `lsappinfo` (macOS) or `xprop`
    (X11) does not answer within 100 ms, the capture proceeds without it. Context
    is a proposal the user can drop before submitting.
  * Password managers and private-browsing windows are excluded **before**
    anything is read; a capture triggered there is a plain blank box, and the
    window is told the look was *refused* rather than merely empty, so it reads
    nothing either — the clipboard included.
  * `contextCapture: false` in the workspace configuration releases the global
    context chord entirely: after that no key on the machine can record which
    application was in front.
  * Closing the last window no longer quits: the chords only exist while a
    process listens, so the shell stays in the menu bar / tray, which is also the
    way back to the window and the explicit way to quit.
* **A shipped application has a shape** (`ADR-0076`): the shell resolves its
  paths for a checkout *or* a packaged application (`src/app-paths.ts`), runs the
  bundled service with the **Node inside Electron** (`ELECTRON_RUN_AS_NODE`)
  rather than a `node` that may not exist on the user's machine, and the packager
  configuration (`electron-builder.cjs`) ships the renderer and the service as
  resources beside it. `pnpm --filter @orgdown/desktop dist` rebuilds the web
  renderer from source before packaging an unsigned application:
  `dist/mac-arm64/OrgDown.app` and a zip beside it. Built and started here — the
  app spawned its service from inside its own bundle, the window and the hidden
  capture window came up, and `/health` answered on 4317.
* **Not yet**: context on **Windows** (its identity needs a native call; a
  PowerShell round trip costs more than the budget, so the fields are simply
  absent there), window titles on macOS (they need the Accessibility permission,
  and asking for one mid-capture is exactly what the ADR refuses),
  **signing and notarisation** (a certificate is the
  maintainer's rather than the repository's, so `pnpm dist` builds an unsigned
  application), and Windows/Linux **package layouts** (the check reads them, but
  only macOS has been measured).

## The installer

`pnpm dist` leaves a `dist/mac-arm64/OrgDown.app` and a zip beside it, which is
what `pnpm verify` packages and checks on every run — it needs no window server,
so it works anywhere. Packaging rebuilds `apps/web/dist` first, so a running
`pnpm dev` session cannot leave the application on an older renderer. The `.dmg`
people normally install from is one command away (`ADR-0243`):

```bash
pnpm --filter @orgdown/desktop dist:dmg
# → dist/OrgDown-0.1.0-arm64.dmg  (measured: 105 MB, mounts, holds the same app)
```

It is deliberately **not** part of `pnpm verify`: electron-builder downloads a
helper the first time it builds an image, and `hdiutil` needs a session with a
window server, so a gate that ran it would fail on a machine that is merely
headless. What goes into the image is the application `check:desktop` already
reads.

## If it does not start

1. `The web app has not been built yet` — run the `pnpm --filter @orgdown/web build` step above.
2. `The service has not been built yet` — run `pnpm --filter @orgdown/desktop build`.
3. `The OrgDown service did not answer` — the child process prints its own error
   just above. A packaged application runs it with Electron's own Node, so an
   old interpreter is no longer one of the causes.
4. The folder picker does nothing — open the window's developer tools and check
   the console; the permission name this shell allows is `fileSystem`.
5. `Electron failed to install correctly, please delete node_modules/electron and
   try again` — the binary. This repository allows Electron's install script
   (`pnpm.onlyBuiltDependencies` in the root `package.json`), so a plain
   `pnpm install` fetches it; a network that cannot reach GitHub releases leaves
   it missing. `pnpm rebuild electron` is the retry, and a mirror helps where the
   release download is slow:
   `ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ pnpm rebuild electron`.

## Verified / unverified

`pnpm verify` runs this package's **decisions** — `src/capture/` and
`src/workspace/` (which folder is remembered, what a path may not do, what a
write has to survive, which files are stamped for the outside-change watcher) — through
`vitest` and `tsc -p tsconfig.check.json`: which applications may be read at all,
how the platform probes parse, which chord goes where, and what is reported when
a chord is taken. Those are the parts where being wrong is silent, so they are
covered everywhere, including environments without Electron (the fixture shapes
come from the real tools' output).

What the gate does **not** reach is `src/main.ts` and `preload.cjs`: they import
`electron`, which is a large dependency that is not installed in every
environment, and no test can press a real global shortcut. Checking them is a
manual step:

```bash
pnpm --filter @orgdown/web build
pnpm --filter @orgdown/desktop dev     # opens the window; press the two chords
```

The workspace's `pnpm verify` also covers the part of the service the shell
relies on: static serving, content types, the single-page fallback and the
refusal to serve anything outside the build directory
(`apps/api/src/web/static.test.ts`).

**The gate builds the application and looks inside it** (`ADR-0187`).
`pnpm verify` now ends with `package:desktop` and `check:desktop`: the bundle on
disk is always the one this run made, and the renderer inside it is compared
asset-name by asset-name (Vite's content hash is in the name) with
`apps/web/dist`. A stale or half-copied renderer, an archive that lost
`out/main.js`, a service left inside the archive, or a version that disagrees
with the workspace all fail the gate, by name. So after `pnpm verify` the probes
below can be run directly: the application they launch is a verified build.
Packaging needs no window server, which is why it can be in the gate while the
probes — which do open a window — are not.

`src/app-paths.ts` is in that covered half: which paths a checkout and a
packaged application resolve to, and which interpreter runs the service
(`src/app-paths.test.ts`). The rest was exercised by hand, in three steps: the
built service started alone in a directory holding only `web/` and `service/`;
`ELECTRON_RUN_AS_NODE` ran that same bundle; and the application built by
`pnpm dist` was started — it spawned its service from inside its own bundle with
its own binary, opened two renderers, and answered `/health` on 4317. What no
`pnpm verify` and no local build can check is signing, which needs a certificate.

**The packaged application is now walked through a day** (`ADR-0149` §6), with
`playwright._electron` driving the real bundle:

```bash
pnpm --filter @orgdown/desktop dist
# then launch dist/mac-arm64/OrgDown.app/Contents/MacOS/OrgDown <folder>
# with ORGDOWN_USER_DATA pointing at a temporary directory
```

What that walk measured, on the shipped build: a folder given on the command line
**is** the workspace (the window lists its notes, and the shell remembers it); a
second launch of the same application hands its folder to the running window and
exits; writing an entry puts it on the timeline **and** in
`journal/2026/2026-09-14.org` with a property drawer; creating a note writes
`notes/<title>.org`; the settings name the folder; and a file edited **outside**
the application — an Emacs edit, simulated by writing the file directly — is
noticed within a second of the window being focused again (the timer alone takes
up to fifteen), re-read, and announced. That walk is how the missing preload in
the application window was found: in a checkout the demo seed filled the carrier
the window fell back to, so only the installed build showed an empty workspace.

## The icons

`assets/icon.png` (1024), `assets/tray.png` (32),
`assets/trayTemplate.png` (16) and `assets/trayTemplate@2x.png` (32) are
generated, not drawn by hand, and they are all the **product's mark**
(`docs/design-system.md` §10, `ADR-0265`):

```bash
pnpm --filter @orgdown/desktop make-icons                 # writes assets/
pnpm --filter @orgdown/desktop make-icons -- --preview   # also writes a 256px copy
```

The script reads `docs/design/logo/source/masters/mark-rounded.svg` for the rounded
colour tile and `mono-1024.svg` for the Template cut. It parses the filled
paths, arcs, opacity and the paper's counter directly, so the icons cannot drift
from the masters and redrawing the mark is a re-run rather than a second
drawing. Two shapes come out of it:

* the **application icon** and the Windows/Linux **tray** image use the
  pre-masked colour tile, so their corners stay rounded outside Apple's
  AppIcon pipeline;
* the macOS **template** images are the glyph in black with alpha, fitted to
  the menu-bar box, because macOS tints a `Template` image itself.

`scripts/check-desktop-bundle.mjs` reads the delivered `.icns` and the two tray
templates in the gate, and `src/icons.test.ts` re-runs the script into a
temporary directory and compares its bytes with what is committed.
