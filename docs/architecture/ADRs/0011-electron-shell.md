# ADR-0011: An Electron Shell, Not a Second Application

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/desktop`, `apps/api` (static serving), `apps/web` (unchanged)
* **Related**: ADR-0002 (plain text is the source of truth), ADR-0008 (the local
  agent bridge)

## Context

A browser cannot do three things this product needs:

1. **Start a process.** The agent bridge of ADR-0008 exists precisely because
   the renderer cannot spawn Codex or Claude Code itself.
2. **Hold a folder.** The File System Access API is a permission, not a
   property: the user re-grants it, and it is unavailable in some contexts.
   Without it the workspace falls back to browser storage, which the product
   already describes as a cache (ADR-0002 decision 4).
3. **Be part of the machine.** A global capture shortcut, a menu bar, opening a
   `.org` file by double-clicking it, notifications — all of them need an
   application, not a tab.

ADR-0008 anticipated this: *"The desktop shell will replace or embed it later,
behind the same HTTP surface, so no feature has to change when it does."* This
record is that shell.

The risk of adding one is the same risk the project has already refused twice:
a second implementation. A desktop client that re-renders the interface, or
that grows its own storage and AI paths, would drift from the web app within a
release or two.

## Decision

**OrgDown gets a shell that loads the existing renderer unchanged.**

### 1. One renderer

`apps/web` is the application. `apps/desktop` contains no UI code, and the
window loads the built web app. If a feature needs desktop behaviour, it belongs
in the shell or in the local service, never in a second copy of a component.

### 2. The app is served from a loopback origin, not from `file://`

The shell starts the local service with `ORGDOWN_WEB_ROOT` pointing at
`apps/web/dist`, and opens `http://127.0.0.1:<port>/`. Two reasons:

* The File System Access API requires a secure context, and a loopback origin is
  one; `file://` is not a supported origin for it, and relative asset paths
  behave differently there.
* The renderer calls `/agents` **on its own origin**, exactly as it does behind
  the Vite proxy in development. No application code needs to know whether it is
  running in a browser or in the shell, and no CORS is opened on a service that
  spawns processes.

### 3. The service is still one process, holding no credentials

Serving static files is a new job for `apps/api`, not a new service: the same
process answers `/health`, `/agents` and the app itself. ADR-0008 is unchanged —
there are no credentials to leak, and an agent run is still bounded and
cancellable.

### 4. Renderer privileges stay narrow

`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, and a
permission handler that allows the folder access the app actually uses and
refuses everything else. When a native capability arrives it comes through a
preload script with named channels, not by handing the renderer Node.

What "the app actually uses" means was revisited in `ADR-0093`, when a feature
arrived with a permission attached (recording) and the list had not: the grants
are now a table with a reason per row — the folder picker, a one-off clipboard
read for a context capture, and **audio-only** `media` for voice notes — allowed
only to the shell's own origin, and answered by **both** of Electron's handlers,
because the platform documents that most web APIs do a permission check and then
make a request.

### 5. The web app stays first-class

Every feature must keep working in a browser, and `pnpm verify` must keep
passing without Electron installed. The desktop is additive: losing it would
cost OS integration, not the product.

## Consequences

### Positive

* One interface to maintain, one data model, one storage contract.
* Folders become real: the workspace is a directory the user chose, which is the
  sovereignty promise of ADR-0002 taken literally.
* The shell is the natural home for the rest of the PRD's platform work:
  clipboard and drag-in capture (`F-CI-003`, `F-CI-004`), a CLI (`F-DP-007`), and
  the sync client (`F-DP-001`).

### Negative

* Electron is a large dependency, and packaging, signing and auto-update are
  ongoing work rather than a one-off.
* Two runtimes have to stay in step: the web build the shell serves, and the
  shell itself. The shell therefore has to stay thin enough to be boring.
* The `apps/api` process now has a second job, and a file server has a security
  surface a JSON API did not. It is written as one function that resolves a URL
  to a path inside a root, with the traversal cases covered by tests.

## Alternatives considered

* **Tauri.** Smaller binaries, but a different webview per platform and a Rust
  toolchain to build; the File System Access API behaves differently in WebKit,
  which is exactly the API the workspace depends on.
* **A PWA.** No process spawning and no OS integration, which is the entire
  reason for a shell.
* **Bundle a Node server and tell the user to open a browser.** That is what the
  project has today, and it is why the folder permission is fragile and there is
  no shortcut to capture from anywhere.
* **A separate desktop UI (Swift, SwiftUI, .NET).** Three implementations of one
  interface, and the PRD's Local Solo mode is one user on one machine.

## Compliance

* No UI component may exist in `apps/desktop`.
* The renderer must not gain Node access; new native capabilities go through
  named preload channels.
* Static serving must refuse any path outside the configured web root.
* `pnpm verify` must pass with Electron absent.
