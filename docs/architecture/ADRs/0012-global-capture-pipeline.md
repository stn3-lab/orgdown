# ADR-0012: The Global Capture Pipeline

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `F-CI-001`, `F-CI-004`, `F-CI-005`; `apps/desktop`, `apps/api`, `packages/orgdown-core`

## Context

`F-CI-004` asks for capture from anywhere: a global shortcut, a floating box,
the application in front, the page being read, the clipboard — the thought that
arrives while you are doing something else, plus whatever was around it.

The requirement is clear; three questions under it are not, and no amount of
interface work answers them:

1. **What does context become once it is captured?** A property, a link, a tag,
   or generated text in the entry?
2. **Who writes the file when no window is open?** The browser holds directory
   handles that only work while the page is alive.
3. **What may be captured at all?** A clipboard holds passwords, and the window
   in front is sometimes the bank.

## Decision

### 1. Context is recorded as properties, in the entry's own drawer

| Property | Holds | Written by |
| :--- | :--- | :--- |
| `:SOURCE_URL:` | A URL the capture is about | Today, inferred from the captured text |
| `:CAPTURED_FROM:` | The workspace document the capture was taken from, as a reference (`orgdown://journal/<id>`, `orgdown://note/<slug>`) | Today, the in-application context capture |
| `:CAPTURED_APP:` | Identity of the application that was in front | The desktop shell (stage C2) |
| `:CAPTURED_WINDOW:` | Title of the window that was in front | The desktop shell, best effort (stage C2) |

#### Value formats

The drawer is read by people and diffed by version control, so the forms are
fixed rather than "whatever the platform returned":

| | Rule |
| :--- | :--- |
| `:CAPTURED_APP:` | A stable platform identifier, not a display name: the bundle identifier on macOS (`com.apple.Safari`), the executable name on Windows and Linux (`firefox`). No version, no path, no window title. |
| `:CAPTURED_WINDOW:` | The title as the user would recognise it, normalised to **one line** (newlines and tabs become a single space) and capped at 120 characters with a trailing `…`. A title is a reminder, not a document. |
| `:CAPTURED_FROM:` | A reference URI, resolved through `parseReference`. |
| `:SOURCE_URL:` | An absolute `http(s)`/`mailto` URL, as today. |
| Order | `PROPERTIES`, `ID`, `CREATED`, `UPDATED`, `SOURCE_URL`, `CAPTURED_FROM`, `CAPTURED_APP`, `CAPTURED_WINDOW`, `END`. Fixed, so a diff shows the change and not a reshuffle. |
| Absence | An empty value is **never** written: no `:CAPTURED_APP: `, no `:CAPTURED_WINDOW: ` with nothing after it. A missing property means the fact was not available, which is different from it being empty. |

ADR-0002 makes the file the truth, and a property drawer is where Org keeps
metadata that is written by a machine and read by a person who may never look at
it. It survives a hand edit, it does not appear in the reading surface, and it
is not text the user has to scroll past.

The value of a reference is the canonical reference URI rather than a bare
identifier, so `parseReference` and `useOpenLink` already know how to walk it,
and journal entries and notes share one vocabulary.

A property is written **only when there is something to record**. A thought
captured from nowhere in particular produces a byte-clean entry, which is what
keeps "think of something and write it down" the cheapest path.

### 2. Context is a proposal the user can drop

The capture box opens with the selection in it and a line saying
*记下它来自 9月13日 09:15*, with a way to cancel the association. Nothing about
the user's surroundings reaches the file unless they submit with it attached.

An application that silently records what you were doing is not a second brain;
it is a log. Silent capture is therefore not a feature OrgDown ships.

### 3. Two shortcuts, because there are two intentions

* `Mod+Shift+I` — capture from scratch (`F-CI-001` AC1). Nothing is inferred.
* `Mod+Shift+S` — capture what is selected, and where it came from
  (`F-CI-004` US-CI-004.7, US-CI-004.8).

`US-CI-004.7` AC8 asks for the distinction, and it earns it: the second
shortcut writes a reference the first does not. One clever key that sometimes
records an origin would make the file differ in a way the user cannot see.

### 4. One writer at a time, and the capture window is the writer

The renderer owns the directory handle, so the renderer writes. A global
capture therefore opens a **capture window** — the same interface, at
`/?capture=blank` or `/?capture=context`, which shows the box and hides itself
after the write. The application's main window is not needed, which is what
`F-CI-004.1` AC7 actually asks for; a *window* is needed, and a small one is
cheaper than a second implementation.

Two conditions make that fast enough to feel like a keystroke, and both are
requirements rather than optimisations:

* The shell creates the capture window **hidden at startup and reuses it**.
  Showing a loaded window is milliseconds; loading one is not, and a capture
  that takes a second is a capture the user will not make.
* Context is **enriched after the box is open**, never before it. The box is on
  screen with the caret in it first; if the frontmost application is not known
  within 100 ms, the capture proceeds without it. Waiting for context would
  trade the user's thought for a metadata field.

There is still a path with no window at all: `POST /capture` on the local
bridge, which appends through the same core function. It exists for automation
and for the command line (`F-CI-004.3`), where there is no renderer to hold a
handle. It is **append-only**, and the application re-reads when it next has
focus through the workspace change signal that already exists, so the worst a
race between the two can do is order two captures differently. The shell
prefers the window, because one writer is simpler than two. Appends inside the
bridge are serialised per workspace, so even that ordering is settled.

The command line is that path with a face on it: `orgdown capture "…"`,
`printf … | orgdown capture -`, `--from` / `--url` / `--app` / `--window`, and
`--json` for scripts. It runs from the local companion package rather than
needing the bridge to be up, because a script that only works while a GUI is
running is not a script. Exit codes are part of the contract: `0` stored, `1`
write failed, `2` unusable invocation.

Making this real required one change outside the bridge: `@orgdown/orgdown-core`
is now loadable by Node, not only by a bundler (its relative imports carry the
`.ts` extension, and it is type-checked rather than compiled). The alternative —
a second implementation of the bucket format inside the bridge — would have been
two definitions of the file, which is the thing `ADR-0002` exists to prevent.

### 5. Privacy is a rule about what is *read*, not only about what is stored

* **Clipboard**: off by default and opted into per workspace (`F-CI-004.5`
  AC1). It is read at the moment of capture — the context shortcut, when nothing
  is selected — never monitored in the background, and never kept as history.
  The box says the text came from the clipboard and can clear it in one action,
  so reading it is something the user sees rather than something they discover.
  The clipboard contributes **no property**: it is where the text was picked up,
  not a fact about the notes. A dedicated chord is deferred until chords are
  user-configurable, because every obvious key for it (`Mod+Shift+V`,
  `Mod+Shift+C`) already means something inside a text field or a browser.
* **Frontmost application**: only its identity — application name and window
  title. Window contents are never captured, because "what you were doing" is
  context and "everything you saw" is surveillance.
* **Deny list**: password managers, banking sites and private-browsing windows
  are excluded *before* anything is read. A capture triggered there is a plain
  blank box, which is a graceful outcome rather than an error.
* **No transmission**: context lands in the user's own file. Nothing counts
  captures, and no agent is asked about them (`ADR-0008` keeps that true).

#### Asking the operating system who is in front, and what it costs

Detecting the frontmost application is platform work with a price, and the
price buys the right to skip it:

| Platform | Application identity | Window title | Cost, and what it needs |
| :--- | :--- | :--- | :--- |
| macOS | `lsappinfo front` (bundle identifier) | Accessibility API | Identity is a cheap process call; the title needs the Accessibility permission, so the title is optional by construction |
| Windows | Foreground window handle, then the owning process's executable name | Win32 `GetWindowText` on the same handle | The direct route is a native call; going through a shell is slow enough to miss the 100 ms budget, so identity may be the only field |
| Linux (X11) | `_NET_ACTIVE_WINDOW` from the window manager | The same property's title | Works where a window manager exposes it; `xdotool`/`xprop` may not be installed |
| Linux (Wayland) | Not portable | Not portable | Context is simply unavailable; the capture proceeds without it |

The rules that keep this from turning into a permission dialog in the middle of
a thought:

1. **Never ask for a permission as a side effect of capturing.** A dialog steals
   focus at exactly the wrong moment, and the thought being captured is
   interrupted by a prompt about capturing it. Permission is asked for in the
   shell's own settings flow, if at all.
2. **Missing context is not an error.** The shell answers `null` for what it
   could not learn, the properties are omitted, and the capture looks exactly
   like one made without the shell.
3. **Identity is guaranteed, the title is a bonus.** `:CAPTURED_APP:` is what a
   later search can rely on; `:CAPTURED_WINDOW:` may be absent on any platform
   and must never be assumed.
4. **The content is never read.** Not the page text, not the document behind the
   window, not the window's pixels. Only who is in front and what the window
   calls itself.

### 6. Voice sits beside the file, not inside it

An attachment becomes a file under `journal/attachments/<attachment-id>.<ext>`,
and the entry carries a `file:` link to it. The name comes from the attachment
rather than the entry it was pasted into, because a paste happens *before* the
entry exists and one file may be mentioned by several entries; a UUID is what
makes both true at once.

The link is ordinary Org (`[[file:journal/attachments/…]]`) rather than a
property or a private syntax: it is what Emacs writes, what any other reader of
the file understands, and what survives OrgDown being uninstalled. Whether the
interface draws it — an image, a player, nothing — is a rendering decision it
makes per extension, not something baked into the file.

Storing bytes needs more than the text port had, so `StoragePort` gained
`writeBytes`/`readBytes`. That is also what made a latent bug visible: the
directory carrier handed the whole path to `getFileHandle`, which the File
System Access API accepts only a *name* for — so a real user folder could not
have held a journal bucket at all. Parent directories are resolved (and
created) one segment at a time now, with the rules covered by tests.

Transcription is that same seam: `POST /transcribe` on the bridge runs a program
the user names (`ORGDOWN_TRANSCRIBER_COMMAND`, with `{file}` in its arguments)
and returns what it printed. No model ships with OrgDown and no name is guessed,
because a wrong guess fails where the user cannot see it; the endpoint only
accepts paths under `journal/attachments/`, because the program is theirs and
handing it their notes would be a surprise. The audio never leaves the machine,
which is what makes this consistent with `ADR-0008` (`F-CI-005`).

The transcript is written into the entry as plain text under its recording, so
it is searchable, quotable and editable like anything else the user wrote, and
the player offers those same words as a caption track — built in memory from the
entry's text rather than written beside the audio, so there is exactly one copy
of what was said. The track has a single cue covering the recording: the
transcript carries no timings, and inventing them would be fiction. A recording
that has not been transcribed has no captions, and the player says so in one
named lint exception rather than pretending otherwise.

### 7. The shell registers the global chords; the key map has two owners and no third

Two layers can see a keystroke, and each owns the one it can see:

| Layer | Registers | Covers |
| :--- | :--- | :--- |
| Web application (`F-OE-002` command registry) | In-application chords (`Mod+Shift+I`, `Mod+Shift+S`, `Mod+K`, …) | The application has focus |
| Desktop shell (`globalShortcut`) | The same two capture chords, at the OS level | Any application has focus |

Nothing else registers either chord: one listener per layer, so pressing the
keys can never run a capture twice, and a feature does not need to know which
layer happens to be awake.

* **Defaults**: `CommandOrControl+Shift+I` (blank) and
  `CommandOrControl+Shift+S` (from what is in front).
* **Where the user changes them**: the workspace's own configuration
  (`.orgdown/config.json`), so the choice travels with the notes rather than
  with the machine. The shell remembers the last workspace it opened in its own
  data directory; until a workspace is known it uses the defaults.
* **Conflicts are reported, not worked around.** `globalShortcut.register`
  answers whether it succeeded. A chord the system or another application
  already owns is surfaced to the user, the other chord keeps working, and the
  tray item remains as the way to capture (`F-CI-004.1` AC8). A shortcut that
  silently does nothing is worse than one that is known to be taken.
* **Lifetime**: chords are re-registered when the configuration changes, and
  released on quit. Because a shortcut only exists while a process listens, the
  shell keeps running after its last window closes — a menu-bar item on macOS, a
  tray icon on Windows and Linux, with quitting as an explicit action. The
  interface says the shortcut is live only while the application is running,
  rather than implying an OS service that does not exist.
* **Undo**: turning context capture off in settings removes the OS registration
  for the context chord, and the plain chord keeps working.

## Stages

| Stage | Content | State |
| :--- | :--- | :--- |
| C1 | In-application context capture: the selection, its entry, `:CAPTURED_FROM:`, and a way back to the source | Done |
| C2 | Shell capture: `globalShortcut` registration with conflict reporting, the hidden capture window, `:CAPTURED_APP:` / `:CAPTURED_WINDOW:`, and the tray item that keeps the shortcut alive | Done, with one gap the table in §5 already predicted: **Windows** reports no context, because its identity needs a native call and a PowerShell round trip costs more than the whole budget. macOS answers identity only (the title needs the Accessibility permission); X11 answers both. Chords come from `captureShortcuts` in `.orgdown/config.json` and are re-registered when the file changes |
| C3 | Capture with no window at all: `POST /capture` on the bridge, and the command line that uses it (`F-CI-004.3`) | Done |
| C4 | Voice: audio attachment and local transcription | Planned |

## Consequences

### Positive

* The origin of a thought is in the only place that survives every tool: the
  text, in a property Org already understands.
* Capturing with context works today in a browser, and the desktop stage fills
  in the same vocabulary rather than inventing a second one.
* Context is inspectable and removable by the user, in the file and in the
  interface, without hidden state anywhere.

### Negative

* A second writer exists for one file — the renderer, and later the bridge for
  runs with no window — and keeping them from disagreeing is real work: the
  append-only rule, the change signal, and the re-read on focus are what
  currently pay for it.
* Global shortcuts are platform work rather than a flag: permission models,
  chords the system has already taken, and a process that has to keep running
  are all things the user meets, and each one has to be explained rather than
  hidden.
* Context is best effort by design, so the file will contain captures with an
  application and no window title, and captures with neither. A reader has to
  treat the properties as facts that may be missing, not as a schema.
* The reserved properties are a promise the desktop stage has to keep; until
  then, a reader of the ADR will find `:CAPTURED_APP:` documented and never
  written.
* An origin is a reference, so an entry that came from a deleted one has a
  dangling target. OrgDown already treats a dangling reference as a fact to
  display rather than a failure (`F-OE-009`), and this follows it.

## Alternatives considered

* **Renderer-only capture.** What exists today; it cannot fire when the window
  is closed, which is half of what `F-CI-004` asks for.
* **The shell writes files directly.** It would duplicate the bucket format
  outside the core package, and create the second writer without the change
  signal that makes one safe.
* **Clipboard history, or a background clipboard watcher.** Convenient, and
  unacceptable without a decision by the user about each item; rejected.
* **Context as generated text in the body** (`来自：…` line). Visible noise in
  the user's own notes, and text they will eventually delete.
* **Context as a tag.** Tags are the user's vocabulary for their material;
  where an entry came from is a machine fact, not a judgement about the content.
* **A background daemon separate from the shell.** A second long-running
  process to hold one shortcut is a service to install, update and explain; the
  shell is already there, and the shortcut costs it nothing else.
* **Registering the chords in the renderer.** A web page only receives keys
  while it has focus, which is exactly the case a global shortcut exists to
  cover.

## Compliance

* Nothing is captured without the user submitting the box.
* The clipboard is never read unless the workspace opted in.
* The deny list is evaluated before any read of the clipboard or the window.
* No permission is requested as a side effect of a capture; missing context
  degrades the capture instead of interrupting it.
* Only application identity and window title are read — never window contents.
* A chord that could not be registered is reported, and the tray item still
  captures.
* A capture appends; it never rewrites an existing entry, and appends inside the
  bridge are serialised so two cannot lose each other.
* A bucket is always written through `@orgdown/orgdown-core`; no second
  implementation of the format may exist.
* No capture context leaves the machine, and no credential is involved.
