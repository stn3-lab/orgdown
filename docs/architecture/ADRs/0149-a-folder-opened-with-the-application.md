# ADR-0149: A Folder Opened With the Application Is the Workspace

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `E10`, the "opening a folder from Finder" half)
* **Scope**: `apps/desktop` (`src/workspace/opened-folder.ts`, `src/app-paths.ts`, `src/main.ts`,
  `README.md`); `ADR-0011` (an Electron shell, not a second application), `ADR-0039` (the shell
  owns the folder), `ADR-0076` (a shipped application has a shape)

## Context

The desktop shell's README listed *"opening a folder from Finder"* under **Not yet**, and that is
the first thing a person does with a document application: drag a folder onto the icon, choose
**Open With ▸ OrgDown**, or run `open -a OrgDown ~/Notes`. The shell ignored all of it — it came up
with whatever it remembered (or with nothing chosen) and offered the tray's dialog, which reads as
*"the application did not open that"*. An application whose entire model is *"the folder is the
workspace"* (`ADR-0039`) has to accept the folder it was opened with.

Preparing to probe that in a real window turned up two more defects on the same path:

* **the shell could not be started with its script.** `app.getAppPath()` is the *file's* directory
  when Electron is handed `out/main.js` — which is how tooling launches Electron, and how
  `playwright._electron` does — so the checkout branch's `../..` resolved the renderer to
  `apps/apps/web/dist` and the application quit at startup announcing that the web app had not been
  built. The same mistake moved `preload.cjs` and the service bundle to `out/out/…`;
* **a probe would have written into the developer's own shell configuration.** `userData` is
  `~/Library/Application Support/<app name>`, and there was no way to point it elsewhere — so
  testing "the app opens with this folder" would have changed the folder the next `pnpm dev` opens.
* **and the shipped application's main window saw an empty workspace.** `openWindow` created its
  `BrowserWindow` **without `preload`** while the capture window passed it, so the page never found
  the bridge and fell back to a carrier of its own — an empty IndexedDB. Nobody had noticed because
  `pnpm dev` seeds that carrier with the demo workspace: the defect existed only in the one build a
  user would install.

## Decision

### 1. A folder the application was opened with becomes the workspace

macOS's `open-file` (drag onto the icon, Open With, `open -a`) and the command line on every
platform (`OrgDown ~/Notes`, or a launcher that passes a path). The path goes through the **same**
body the tray's dialog uses: `adoptWorkspace(choice)` sets the folder, remembers it, restarts the
service against it, reloads the windows and re-registers the capture chords. One body, because
"which folder am I working in" has one answer and the paths that change it must not each decide
what else to restart.

`open-file` arrives **before** the application is ready at launch time, so the path is held and
adopted during startup; afterwards it is adopted immediately and the window is brought forward.

### 2. A shipped application is one application

`app.requestSingleInstanceLock()` in a packaged build: a second launch hands its arguments to the
running instance over `second-instance` (which adopts the folder it named and focuses the window)
and exits. This is what makes "open a folder with OrgDown" work while OrgDown is already open — and
it removes the old behaviour where a second copy fought the first for the service port.

**A checkout is exempt**, on purpose: developing against one folder while another is open is the
normal case, and two `pnpm dev` shells are two experiments rather than one application. The module
says so where the lock is taken.

### 3. The folder is what it is because `describeWorkspace` says so

One rule for what a workspace may be — a path that really is a directory — already existed for the
tray's dialog and the remembered folder. An argument that is a file, a switch or a path that is not
there is not adopted, and switches are dropped **before** positions are counted:
`[electron, --inspect=0, --remote-debugging-port=0, out/main.js, folder]` is a real launch, and
counting by position would have read the script path — or, with `electron --inspect .`, the current
directory — as the folder to open.

### 4. A checkout is found by its marker, not by counting directories

`resolveAppPaths` walks up from `app.getAppPath()` to the directory that has
`pnpm-workspace.yaml`, and hangs the renderer, the service bundle, the preload script and the icons
off **that** rather than off `appPath`. A checkout is the directory with the marker; a package's
location is `apps/desktop` inside it. The old `../..` was a guess that happened to be true only when
the shell was started as `electron .` from the package directory.

### 5. The shell's own folder can be pointed elsewhere

`ORGDOWN_USER_DATA`, beside `ORGDOWN_WORKSPACE`: the same idea for the shell's memory (the
remembered folder, the tray's state, Chromium's caches). A probe, a second checkout or a
maintainer's test must not write into the configuration of the application somebody actually uses.

### 6. Every window is given the same bridge

`windowPreferences(preload)` — the preload script, context isolation on, node integration off,
sandbox on — is one object, used by the application window and the capture window alike. The two
lists had drifted exactly once, and that one difference made the shipped application open on an
empty workspace (§Context). A window cannot be born without the bridge now, the next preference a
window needs is added in one place rather than in whichever constructor somebody remembers, and
`window-preferences.test.ts` fails if the preload is ever dropped from that object again.

## Consequences

* **Measured on the running application** — the *shipped* bundle, not a checkout
  (`pnpm --filter @orgdown/desktop dist`, then `dist/mac-arm64/OrgDown.app/Contents/MacOS/OrgDown`
  launched by `playwright._electron` with `ORGDOWN_USER_DATA` in a temp directory):
  * launched with `/tmp/orgdown-open-probe-workspace`: the window comes up and **lists that
    folder's note** (`["用图标打开的文件夹"]`), and the shell writes
    `config.json → { "version": 1, "workspace": "/tmp/orgdown-open-probe-workspace" }`;
  * the same launch, read from the **main** window rather than the capture window (they are two
    windows, and the main one is not the first one built): the rail, the counts and the note
    「用图标打开的文件夹」 with its preview — before `WINDOW_PREFERENCES` it read
    `0 条目 / 0 篇 / 还没有笔记`, because that window had no preload and therefore no workspace;
  * a **second launch** with `/tmp/orgdown-open-probe-b`: it exits
    (`electron.launch: Target page, context or browser has been closed`) while the **running window
    moves to that folder** (`["第二个文件夹"]`), and the configuration follows it — one application,
    two folders, in order.
  * **and the day after that**, in the same shipped build: writing an entry puts it on the timeline
    **and** in `journal/2026/2026-09-14.org` with a property drawer; creating a note writes
    `notes/打包版笔记.org`; the settings read `已连接到 workspace，文件位于 journal/`; and a file
    edited **outside** the application — an Emacs edit, simulated by writing the file directly — is
    noticed **1 014 ms** after the window is focused again (the timer alone would take up to
    fifteen seconds), re-read, and announced as `工作区在别处被改过`.
* **The first two defects the probe found are fixed with tests**: `app-paths.test.ts` covers
  `appPath = out/` (found by the marker), and `opened-folder.test.ts` covers the real launch shape
  with switches before the script path. The third (`WINDOW_PREFERENCES`) is a one-line-per-window
  structural change, and its evidence is the packaged window above: an empty rail became the
  folder's contents. Its rule now lives in `window-preferences.ts`, with a test that fails if the
  preload is dropped from it again.
* **`E10` loses its only functional item.** What remains in that row is the maintainer's business
  rather than the repository's: a signing certificate and a `dmg` (which needs a window server).
* **Named, not hidden**: no file-association registration (that is the installer's or the platform's
  business, and a checkout has none); no opening a **file** (a note is not a workspace — it is
  reached from inside one, and `describeWorkspace` refuses it rather than inventing a folder around
  it); no Windows context-menu integration (unchanged); and no lock in a checkout (§2).

## Alternatives considered

* **A prompt on launch** ("open this folder?"). Rejected: the user already said it by dropping the
  folder on the icon, and every document application adopts it silently. Nothing destructive happens
  by adopting a folder — the previous one is untouched, and the tray still switches back.
* **Remembering the opened folder only for the session.** Rejected: the folder *is* the workspace,
  and the shell already remembers the tray's choice; a folder that vanished again on the next launch
  would be a second, invisible rule.
* **No single-instance lock** (let the platform deliver `open-file` and start a second process
  elsewhere). Rejected: on Windows and Linux a second process would fight the first for the service
  port, which is the failure the lock removes.
* **Taking the lock in a checkout too.** Rejected: `pnpm dev` would silently quit whenever another
  shell is running, which is a worse development experience than two services on two ports (the
  second shell can set `ORGDOWN_BRIDGE_PORT`).
* **Reading the folder from `argv` by fixed positions** (`argv[1]` packaged, `argv[2]` not).
  Rejected: the probe showed the real shape has switches before the script path, and fixed positions
  then adopt the wrong thing. Switches are dropped, then the app path is skipped.

## Compliance

* `apps/desktop/src/workspace/opened-folder.test.ts` — packaged and checkout launches, switches
  before the script path, a file and a missing path refused, nothing to open answered with `null`.
* `apps/desktop/src/app-paths.test.ts` — the checkout found by its marker when `appPath` is `out/`,
  with every path hanging off the repository.
* **A shipped application now opens the folder it was given, in the window a person looks at.**
  That sentence was false in two different ways before this record: the folder was ignored, and the
  main window had no way to read one.
* Measured on the running application: the observations in Consequences, screenshotted
  (`/tmp/desktop-packaged-main.png`, `/tmp/desktop-journey.png`). The walk through a day is
  described with its commands in `apps/desktop/README.md`, under "Verified / unverified".
* `apps/desktop/README.md` — the variable table and what the shell does with a folder it was opened
  with; "opening a folder from Finder" is no longer listed as missing.
* `pnpm verify` — the whole gate.
