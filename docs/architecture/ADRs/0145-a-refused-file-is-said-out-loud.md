# ADR-0145: A Refused File Is Said Out Loud

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `A5`, the half that was a defect rather than a
  feature)
* **Scope**: `apps/web` (`features/attachment-paste/model/storable-attachment.ts`,
  `features/attachment-paste/hooks/use-attachment-{store,paste}.ts`,
  `features/voice-capture/hooks/use-voice-note.ts`,
  `features/voice-capture/components/VoiceNoteButton.tsx`,
  `widgets/journal-stream/JournalComposer.tsx`, `pages/JournalPage.tsx`, `pages/NotePage.tsx`);
  `F-CI-002`, `F-CI-003`, `F-CI-005`;
  `ADR-0012` §6 (the file is written before the link exists), `ADR-0080` (attachments),
  `ADR-0093` (the one voice control), `ADR-0090` (a drop lands in this note)

## Context

The attachment rule — media and PDFs, up to 25 MB — has been in place since `ADR-0080`, and the
Inbox and a note both *had* a sentence for the case where **nothing** could be stored. Two holes
were left, and both are the failure mode this interface has been careful about everywhere else:

1. **A partial refusal was silent.** Dropping three files where one is a 60 MB video stored two
   and said **nothing** about the third — the guard was `if (storable.length === 0)`. The same
   was true of a paste into a note with one good file beside a bad one.
2. **A paste into the writing box was silent, always.** `useAttachmentPaste` returned `null` and
   the composer returned early: no link, no sentence, no `preventDefault` — the gesture simply
   did nothing. The user's own words for why this matters are in the backlog: *"用户粘一个 60 MB
   的视频时得到一句人话，而不是什么都没有发生"*.

Two smaller consequences of the same hole: the file picker on a note went through a path with no
sentence at all, and a voice recording past the limit was reported as `storage` — whose message
is *"这段录音没能存下来，再试一次？"*, advice that can never work for a recording that is simply
too long.

## Decision

### 1. The rule reports why, and `isStorableAttachment` is that answer with the reason dropped

`refusalFor(file)` returns `{ name, kind, size }` with `kind` one of `empty`, `too-large`,
`unsupported`, or `null` when the file is taken. `isStorableAttachment` becomes
`refusalFor(file) === null`, so the rule and its explanation cannot drift apart — the defect
nobody can see is the one where a surface refuses a file and describes it as something else.

### 2. One sentence, built in the same file, said by every surface

`refusalSentence(refused)`:

* one file → `没有收下「clip.mov」：太大了（60 MB，上限 25 MB）。`
  (`这种类型不收（只收图片、音频、视频与 PDF）` / `它是空的` for the other kinds);
* several → `没有收下 4 个文件：2 个太大、2 个类型不收（a.mov、b.mov、c.zip 等）。` — **counted by
  reason, and it stops naming files after three**, because a list of thirty names is not an
  explanation.

The store is what filters, so it is what reports: `store(files)` now answers
`{ links, refused }`, and `pasteFiles` answers `{ insertion, refused }`. Every surface that takes
files uses the same sentence — the capture box, a drop on the Inbox, a drop or paste or picker
on a note.

### 3. A refusal does not stop the rest of the gesture

The files that *are* storable are still stored and linked: a refusal is a sentence about one file
in a gesture, not a failure of the gesture. The Inbox still writes one entry per stored file and
now says the sentence beside them.

### 4. A refused paste leaves the browser's own behaviour alone

The composer calls `preventDefault()` only when something was inserted. A clipboard that carries
text **and** a file still pastes the text — the sentence explains what did not arrive, and
nothing is taken away to make room for it.

### 5. "That recording is too long" is its own failure

`VoiceNoteFailure` gains `too-long`, and the hook asks the store why instead of assuming a storage
glitch: `这段录音超过了 25 MB 的上限` replaces *"再试一次？"*, which for a long recording is advice
that cannot work.

## Consequences

* **Measured on the running application** (the demo dataset, a synthetic `DataTransfer`):
  * a 26 MB video pasted into 写点什么 → the box shows
    **`没有收下「clip.mov」：太大了（26 MB，上限 25 MB）。`** and the draft is untouched (there was
    nothing to insert);
  * a drop of two files with one 30 MB video → the sentence
    **`没有收下「clip2.mov」：太大了（30 MB，上限 25 MB）。`** appears, **and the screenshot beside
    it lands as its own entry** (`LANDED: {"pictures":1}` — the picture is drawn in the timeline).
* **The two silent paths are gone.** Every surface that takes a file now has one sentence for a
  refusal, and the two that had a *generic* sentence (`这些文件暂时不能收：…`) now name the file and
  the reason — the user no longer has to look at three files and work out which one was refused.
* **Named, not hidden**: no upload progress and no retry button (a local write is a `writeFile`);
  no way to raise the 25 MB limit (a setting would be a decision with its own consequences, and
  nobody has asked); no browser-extension clipper (`A5`'s other half — a separate feature, still
  not started); and the note page's file **paste** still cancels the browser default before the
  outcome is known, so a clipboard carrying text *and* a file loses the text there — a pre-existing
  behaviour this record does not change and does not claim to.

## Alternatives considered

* **A toast per refused file** (`PluginRunNotice`'s corner). Rejected: the refusal is about the
  line the reader was writing on, and a corner notice for a gesture in the middle of the page is
  further from the act than a sentence under it — which is the same reasoning `ADR-0090` used for
  drops and `ADR-0093` for recordings.
* **A dialog** ("this file is too large — choose another?"). Rejected: nothing is at stake except
  the sentence, and a dialog for a refusal that has already happened is a window the user has to
  close.
* **Refusing the whole gesture when any file is refused.** Rejected: it would throw away the
  screenshot because a video was in the same drop, and the user's gesture did most of what they
  meant.
* **Writing the refusal into the entry's text** (`[[file:…]]` for what was refused). Rejected: it
  would put a fact about a failed gesture into the document — and the file is not there, so the
  link would be a lie in the text (`ADR-0002`).
* **Raising the limit instead** ("25 MB is small for a video"). Rejected for this slice: the limit
  exists so a capture never becomes a wait, and moving it without saying what a large attachment
  costs the workspace (a copy in every export, a slow first paint) would be trading a sentence for
  a surprise. It is named here as the decision it would be.

## Compliance

* `apps/web/src/features/attachment-paste/model/storable-attachment.test.ts` — the reason for each
  kind, the missing name, the size formatter, the single-file sentence, and the counted one that
  stops naming.
* `apps/web/src/widgets/journal-stream/JournalComposer.test.tsx` — a pasted video past the limit
  says the sentence and leaves the draft alone.
* `apps/web/src/pages/JournalPage.attachments.test.tsx` — a drop of a screenshot and a 60 MB video
  writes an entry for one and says the sentence about the other.
* `apps/web/src/pages/NotePage.test.tsx` — a dropped file the note will not take is named, with its
  size and the limit.
* Measured on the running application: the observations in Consequences, screenshotted
  (`/tmp/refusal-paste.png`, `/tmp/refusal-drop.png`).
* `pnpm verify` — the whole gate.
