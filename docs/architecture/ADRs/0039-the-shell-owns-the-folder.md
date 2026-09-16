# ADR-0039: The Shell Owns the Folder, and Both Halves Read It

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/desktop` (`src/workspace/`, `main.ts`, `preload.cjs`),
  `apps/web` (`shared/lib/storage/shell-storage.ts`, the workspace provider),
  `apps/api`; `ADR-0002`, `ADR-0011`, `ADR-0012`, `ADR-0037`

## Context

The desktop shell (`ADR-0011`) is a shell, not a second application: the window
loads the same web app, the local service serves it, and the renderer keeps
reaching its files through the browser's own directory API. That was enough while
the page was the only thing that needed the workspace.

It is not enough any more. Three things outside the page now read the same
folder:

* the **capture chords** read `.orgdown/config.json` for their key bindings and
  the clipboard rule (`ADR-0012`);
* **transcription** runs a program on a file under `journal/attachments/`
  (`F-CI-005`);
* **publishing** generates a calendar feed from the journal and the notes
  (`ADR-0037`).

All three are the service's, and the service learns the workspace from
`ORGDOWN_WORKSPACE`. In a repository checkout that is an environment variable a
developer types. **In a packaged application there is nobody to type it** — and
the browser directory handle, which is what the window actually has, deliberately
has no path to tell anybody. So a packaged OrgDown would read its capture chords
from nowhere, transcribe into nothing, and publish an empty calendar, while the
window showed the user's real notes.

## Decision

### 1. The shell asks, and remembers

The folder is chosen through the shell's own dialog (the tray's 「选择工作区…」, or
the window's connect button, which the shell answers), and remembered in the
shell's configuration beside its own user data — not inside the workspace,
because it is the answer to *which* workspace and therefore cannot live in one.
A workspace that has since been moved or deleted reads as "nothing chosen",
which opens the window on its empty state instead of failing at startup.

### 2. The service is handed the path, and restarted when it changes

`ORGDOWN_WORKSPACE` is set on the child process the shell starts, so the chords,
transcription and publishing read the folder the user chose. Changing the folder
restarts the service rather than asking it to move: the workspace is part of its
startup configuration, and a service reading one folder while the window shows
another is precisely the confusion this record exists to remove.

`ORGDOWN_WORKSPACE` still works as an override, for a developer running the
shell against a checkout.

### 3. The window asks the shell for files, not for a path

The renderer keeps the storage port it always had; the desktop shape simply gives
it a different implementation
(`apps/web/src/shared/lib/storage/shell-storage.ts`): `list`, `readText`,
`writeText`, `readBytes`, `writeBytes`, `remove`, `modifiedAt` and a fingerprint,
each answered by the shell over IPC.

The port reports itself as a **directory** and stays sovereign: the promise
(`ADR-0002` decision 4) is about the *location* — a folder the user owns, that
Emacs can open — not about which API reached it. The path checks the browser
adapters enforce are enforced again in the shell, because the shell is the
process that would actually do the damage, and text writes go through a
temporary file and a rename so a crash cannot leave half a document.

### 4. One button, two shapes

"Connect a folder" is the same button in both shapes and does the honest thing in
each: in the shell it asks the shell (which can hand the same path to the
service), in a browser it opens the File System Access picker (whose handle never
leaves the page).

## Consequences

* A packaged OrgDown can be used by somebody who has never seen a terminal: the
  tray offers the folder, the window opens it, and capture, transcription and the
  calendar follow.
* The two halves cannot disagree about the workspace, which retires a class of
  bug rather than a bug: "the chord wrote into the wrong folder" or "the calendar
  published an empty workspace" were both possible before this record.
* The desktop shape no longer depends on the File System Access API at all, and
  the browser shape does not learn about the shell — the web build carries one
  module that reads a global and returns `null` in a browser.
* An attachment crosses the IPC boundary as bytes, so the shell has to convert
  from a `Blob`; that conversion goes through `FileReader` rather than
  `Blob.arrayBuffer()` because the environments this bundle is tested in do not
  all have the latter.
* What is **not** claimed here: the shell still starts from a checkout
  (`apps/api/src/server.ts` and `apps/web/dist` are paths inside the repository),
  so packaging — bundling the service and the built web app, and signing the
  result — is a separate piece of work with its own record.

## Alternatives considered

* **Let the window pick, and tell the shell the path.** Rejected: the File System
  Access API deliberately does not expose one, and the alternatives (Electron's
  `webUtils`, a native module) either do not cover directory handles or add a
  dependency to learn something the shell can simply own.
* **Keep two workspaces — the window's and the service's.** Rejected: it is the
  bug this record is about. A capture that lands in a folder the user is not
  looking at is worse than no capture.
* **Put the choice inside the workspace** (`.orgdown/config.json`). Rejected: the
  file lives *in* the workspace it would be naming, so the first question — which
  workspace — could not be answered from it.
* **Keep `ORGDOWN_WORKSPACE` as the only way.** Rejected: it works in a terminal
  and nowhere else, which makes the desktop application a developer tool.

## Compliance

* `apps/desktop/src/workspace/config.ts` — reading, writing and describing the
  choice.
* `apps/desktop/src/workspace/files.ts` — the file surface: path checks, atomic
  writes, attachments, modification times and the fingerprint.
* `apps/desktop/src/main.ts` — the dialog, the menu and tray entry, the IPC
  handlers, and `ORGDOWN_WORKSPACE` on the service it starts.
* `apps/desktop/preload.cjs` — the bridge the window sees.
* `apps/web/src/shared/lib/storage/shell-storage.ts` — the same storage port,
  answered by the shell.
* `apps/web/src/app/providers/workspace-provider.tsx` — the shell comes first
  when it is there, and a shell with nothing chosen falls through to the browser
  carriers.
