# ADR-0294: A Change Is News Only When Somebody Else Made It

* **Status**: Accepted
* **Date**: 2026-10-31
* **Deciders**: OrgDown product owner and maintainers (raised in use: after
  opening a note the window said the workspace had been changed elsewhere, and
  the reader asked whether an agent was rewriting their files)
* **Amends**: `ADR-0004` (external changes are noticed and said aloud — now with
  a rule for whose changes count)
* **Related**: `ADR-0293` (a folder of Org files is a workspace already), which
  put real folders in front of the watch more often
* **Scope**: `packages/orgdown-core/src/workspace/fingerprint.ts`,
  `apps/desktop/src/workspace/files.ts`,
  `apps/web/src/shared/lib/storage/directory-storage.ts`,
  `apps/web/src/shared/lib/workspace/own-writes.ts`,
  `apps/web/src/app/providers/workspace-provider.tsx`,
  `apps/web/src/app/providers/use-external-change-watch.ts`

## Context

`ADR-0004` gave the workspace a watch: every fifteen seconds, and whenever the
window is focused or comes back into view, it compares a fingerprint of the
folder and, when it differs, moves the change counter and says one line —
「工作区在别处被改过，已经重新读取」. The promise is that plain text is written
by other programs, and a view that quietly updates under a reader is its own
kind of lie.

The fingerprint was every `.org` file **plus `.orgdown/config.json`**, and it
recorded version snapshots too, because those are `.org` files under
`.orgdown/history/`. None of that distinguishes who wrote. Every write this
application makes moves the same stamps an evening in Emacs would:

* opening a note remembers the open tab in `.orgdown/config.json`;
* saving a note or an entry writes the file (the expected, asked-for write) and
  takes a snapshot into `.orgdown/history/` first;
* changing a setting writes `.orgdown/config.json`.

So the watch reported the reader's own work back to them. Reproduced in the
packaged application on a folder of the shape an Emacs user has: nothing at all
produced no notice; **opening one note** produced the notice fifteen seconds
later, while the note's bytes were unchanged — what had changed was
`.orgdown/config.json` gaining `openTabs: ["linux"]`. A reader who opened,
switched and saved would see the line again and again, and reasonably concluded
that something was editing their files.

The notice is a claim about authorship. It had no evidence for one.

## Decision

### 1. The fingerprint is the user's text, and nothing else

`isFingerprintSubject(path)` says which files a change stamp may include: `.org`
files anywhere in the folder — an adopted Org workspace keeps its notes at the
root (`ADR-0293`) — and never anything under `.orgdown/`. Both carriers, the
shell's (`workspaceFingerprintDigest`) and the browser's
(`createDirectoryStorage`), use the one rule in core, so the two cannot drift.

`.orgdown/` is this application's own state: settings, version snapshots,
caches, plugin files. A settings file that only this application writes is not
the user's reading going stale, and the version of a document it is about to
replace is not an edit somebody made.

### 2. A difference that follows this window's own write is not announced

Excluding `.orgdown/` removes the settings and snapshot half. It does not
remove the ordinary half: saving a note changes the note, exactly as an edit in
another program would, and the fingerprint can never say who.

So the carrier counts the writes made through it (`withOwnWrites`, applied
around the whole stack in `workspace-provider`), and the watch reads that count
with each fingerprint. A difference seen after the count moved is taken as the
new baseline **in silence**: it is that write, or indistinguishable from it.
A difference seen with no write from here in between is somebody else's, which
is the only thing the notice is for.

The view still refreshes after the reader's own save — that is the change
counter's job, and the write already moved it. Nothing about correctness rests
on the announcement.

## Consequences

* Opening notes, saving notes and entries, ticking a box, changing a setting:
  none of them is reported as a change made elsewhere.
* A real outside edit is still announced, and still makes every view re-read.
  That is now a claim the application can stand behind, because it only speaks
  when nothing here wrote.
* An outside edit that lands in the same interval as one of the reader's own
  saves is not announced. It is not lost either: the reader's save already made
  the views re-read, so the content shown is the folder's current content, and
  the next outside edit to that file announces as usual. The alternative —
  trying to attribute every path in a digest to a writer — is a much larger
  machine, and this is the trade the notice's own purpose allows.
* The browser's directory adapter and the shell's fingerprint now stamp the
  same set, which they claimed before but no longer only by imitation.
* A second window writing settings is no longer a notice. Settings are the
  application's memory of the workspace, not the workspace.

## Alternatives considered

* **Stamp only `notes/` and `journal/`.** The layout this application writes is
  not the only one it reads any more (`ADR-0293`); a list of two directories
  would silently ignore an adopted folder's notes at the root.
* **Keep `.orgdown/config.json` in the fingerprint but skip it when the write
  counter moved.** This is the same rule as decision 2 with an extra special
  case, and it would still call an outside edit of settings a workspace change
  — a thing the reader has no use for.
* **Compare per-file stamps and mark the paths this window wrote.** The honest
  version of decision 2, and the one that would not miss a coincident outside
  edit. It needs the fingerprint to travel as a path→stamp map over the shell
  bridge and in both browser adapters, and the notification's value does not
  pay for it. Revisit if the notice is ever made to name files.
* **Drop the notice and keep the silent re-read.** The reader then learns of an
  outside edit only by noticing the text under their eyes change. `ADR-0004`
  decided the opposite, and this record does not overturn it.

## Compliance

* `packages/orgdown-core/src/workspace/fingerprint.test.ts` holds the rule:
  text at any depth is stamped; `.orgdown/` and non-text paths are not.
* `apps/desktop/src/workspace/files.test.ts` and
  `apps/web/src/shared/lib/storage/directory-storage.test.ts` hold the two
  carriers to it: writing settings or a snapshot leaves the digest unchanged,
  while editing a note changes it.
* `apps/web/src/shared/lib/workspace/own-writes.test.ts` holds the counter:
  writes and removes count, reads do not, and each carrier counts alone.
* `apps/web/src/app/providers/use-external-change-watch.test.ts` holds the
  rule: a difference after this window's own write is silent, while the next
  difference nobody here caused is announced.
* `scripts/external-change-probe.mjs` holds it in the packaged application,
  where the fingerprint comes from the real folder through the shell: no notice
  while idle, none for opening a note, none for a note saved from the editor,
  and one for a note rewritten from outside.
