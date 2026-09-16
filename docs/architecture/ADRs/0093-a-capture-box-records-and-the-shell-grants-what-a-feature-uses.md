# ADR-0093: A Capture Box Records, and the Shell Grants Only What a Feature Uses

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/voice-capture/hooks/use-voice-note.ts`,
  `features/voice-capture/components/VoiceNoteButton.tsx`,
  `features/quick-capture/components/CaptureForm.tsx`,
  `widgets/journal-stream/JournalComposer.tsx`);
  `apps/desktop` (`src/permissions.ts`, `src/main.ts`); `F-CI-005`, `F-CI-004`; `ADR-0012`
  (§4 the capture window, §5 what may be read, §6 where a recording is stored);
  `docs/research/references.md` R66

## Context

`F-CI-005` named one gap and had been naming it for a while: *"录音按钮在**快速捕捉窗口**里的副本"*. The
journal's composer could record and the note editor could record, and the capture box — the surface a
global chord opens when the user is somewhere else, which is exactly when a thought is likely to be
spoken rather than typed — could only take typed text. Its own acceptance criteria say "Inbox、快速
捕捉界面或笔记编辑器" (`US-CI-005.1`).

Reading the shell while wiring that up turned up two more things, and they are why this is one
decision rather than three edits.

**The shell denied the microphone outright.** `apps/desktop/src/main.ts` granted
`fileSystem`/`fileSystemWrite` and refused everything else, with the comment "Everything else —
microphone, notifications, geolocation — is refused until a feature actually uses it". A feature
was using it: recording had shipped in the composer, and in the packaged application it could not
have worked. The rule was doing its job ("refuse until a feature needs it") and the feature had
arrived without the rule being revisited.

**The shell answered half the question.** Electron gives a session *two* handlers, and its own
documentation says why: "Please note that you must also implement `setPermissionRequestHandler` to
get complete permission handling. Most web APIs do a permission check and then make a permission
request if the check is denied" (R66). The shell set only the request handler, so whether a given
permission worked depended on which of the two questions Chromium asked and on Electron's default
for the other — an accident, not a rule.

## Decision

### 1. One rule for recording, on all three surfaces

Recording is one act — press once to open the microphone, press again to close it, and what it
produced becomes an attachment beside the journal with a link where the user was writing — so it is
one hook and one control:

* `useVoiceNote(onLink)` owns the microphone, the store and the failure, and hands the host the
  **link**, because the hosts do not agree on what "the text" is (a capture box holds a string; the
  editor holds a document that belongs to CodeMirror and to its undo history, `ADR-0080`);
* `VoiceNoteButton` is the one control, drawn in the two shapes its two homes need — `chip` (a named
  action, in the composer's and the capture box's action rows) and `icon` (a glyph, in the writing
  surface's row of toolbar glyphs) — with one state between them: the same labels, the same error
  tint while the microphone is open, and nothing at all where the environment cannot record;
* the composer's and the note page's inline copies of that logic were **deleted** rather than copied
  a third and fourth time.

The order stays what it was: the file is written **before** the link exists (`ADR-0012` §6), so
nothing ever points at an attachment that is not there.

### 2. A recording that did not happen is said out loud

`VoiceNote.failure` names *which* failure, because the two want different words: `microphone` — the
microphone would not open, which is a permission and is the user's to refuse — and `storage` — the
recording would not be stored (past the size limit, most likely), which is ours. The chip says it
beside itself; the glyph leaves it to the surface, whose notice line already exists for exactly this
("one message per page" is what keeps a toolbar from growing a paragraph). A button that appears to
do nothing, or a recording that is silently dropped, is the failure the whole capture path exists to
avoid.

### 3. The shell grants what a feature uses, from a page of ours

`apps/desktop/src/permissions.ts` is the whole rule, as a pure function:

| Permission | Answer | What uses it |
| :--- | :--- | :--- |
| `fileSystem`, `fileSystemWrite` | granted | the folder picker behind "connect a local folder" (`ADR-0039`) |
| `clipboard-read` | granted | the context capture, which reads the clipboard **once**, when the user asks, and never in the background (`ADR-0012` §5) |
| `media` | granted for **audio**; refused when it names video | recording a voice note (`F-CI-005`) |
| anything else | refused | nothing — and it stays refused until a feature needs it and is written down here |

The boundary is the **origin**: a request is only considered at all when it comes from the origin
this shell serves, which Electron's own documentation recommends for exactly this reason ("if the
request comes from a subframe you should use `requestingUrl` to check the request origin", R66).
Inside that origin the application can already read and write the user's whole workspace, so a
microphone is not an escalation of what it holds; outside it, it is not our page.

### 4. Both handlers, one rule

The session sets `setPermissionCheckHandler` **and** `setPermissionRequestHandler`, and both answer
with the same function. A shell that implements one has implemented half of the mechanism the
platform documents.

### 5. `isMainFrame` is not a gate

The check handler is offered the frame, and using it looks stricter than it is: Electron documents
that "`isMainFrame` will always be `false` for a `fileSystem` request as a result of Chromium
limitations" (R66), so a rule requiring the main frame would quietly break the folder picker while
appearing to tighten security. The honest gate is the origin, and the renderer's own pages are the
only pages it can reach.

## Consequences

* The global capture box can now hold a thought that was spoken, and the recording lands in
  `journal/attachments/` with a link in the box — the same place a typed capture goes, so the
  Inbox needs no special case for voice (`ADR-0012` §6).
* Recording works in the packaged application, not only in a browser: the microphone is on the list
  of things a feature uses.
* The clipboard capture in the shell is answered by a written rule now. Before this, `clipboard-read`
  was not on the grant list at all, and whether a capture could read the clipboard depended on which
  of Electron's two questions was asked and on Electron's defaults; the feature's own guide
  (`F-CI-004` AC4) says the clipboard is read when the user asks, which is what the rule now says.
* The camera stays refused, and so does everything else Electron may add: a new permission is a
  change to a table with a reason per row, which is the point of keeping it in one readable
  function.
* A recording releases the microphone on stop (every track of the stream, in `useVoiceRecording`),
  which is now true of the capture window as well: an OS recording indicator that will not go away
  is alarming, and the window is the surface that is closed right after.
* Still open, and named: **voice keywords** (`US-CI-005.5`) and the transcription of a recording made
  in the capture window — the capture writes the audio and the link, and transcription is the
  bridge's job (`ADR-0008`), reached from the entry after it is in the journal.

## Alternatives considered

* **Copy the composer's recording logic into the capture form.** Three surfaces, three copies of
  "record, store, link", which is how the naming rule, the size limit or the order of writing drifts
  apart — the thing `useAttachmentStore` was extracted to prevent.
* **Grant `media` unconditionally.** One line shorter, and it grants the camera: the app has no
  camera code, so the only requests a video grant would ever answer are ones that are not the
  application asking.
* **Grant only in the capture window.** Permissions are per session and origin, not per window: both
  windows load the same origin, so there is nothing to distinguish them by. The rule is about the
  application.
* **Keep the request handler alone** (what the shell had). The platform documents that this answers
  half of the mechanism; the half that was missing is the one that decides without telling anybody.
* **Require `isMainFrame`.** See §5: it breaks the folder picker for reasons inside Chromium, and a
  security rule that quietly breaks a feature is worse than one with a smaller surface.
* **Refuse `media` when Electron does not name the kind.** Then recording would work or not depending
  on the Electron version's willingness to fill in a field, which is exactly the kind of failure this
  ADR exists to remove. The pages that reach the rule are ours; there is no camera code to ask with.

## Compliance

* `apps/desktop/src/permissions.test.ts` — the folder picker and the clipboard are granted, the
  microphone is granted for audio, the camera is refused (by list and by check), an unnamed media
  request is read as audio, a page that is not ours is refused (another origin, another port on the
  same machine, a URL that will not parse), and geolocation/notifications/fullscreen/external-open
  are refused.
* `apps/web/src/features/quick-capture/components/QuickCaptureDialog.test.tsx` — the box records:
  stopping a recording stores it as an attachment, the link lands in the box, the microphone is
  released, and the capture handed over is that text; and a microphone that refuses is answered with
  「没能打开麦克风」 rather than with nothing.
* `apps/web/src/widgets/journal-stream/JournalComposer.test.tsx` and
  `apps/web/src/pages/NotePage.test.tsx` — unchanged and still passing after both recording paths
  were replaced by the shared one, which is what says the refactor did not change what a recording
  is (the composer writes into a draft, the note page writes through the editor's own
  `replaceRange`, and both still end up with `[[file:journal/attachments/….webm][voice.webm]]` at
  the caret).
* Measured in a real browser (`docs/guides/ui-probes.md`), with Chromium's fake microphone
  (`--use-fake-device-for-media-stream`, `--use-fake-ui-for-media-stream`) and the `demo` dataset:
  the capture window showed 「录音」; pressing it turned the control into 「结束录音」; stopping it put
  `[[file:journal/attachments/<id>.webm][voice.webm]]` in the box; 「记下来」 answered 「已记进 Inbox。」
  and the journal then held **one audio player** — the recording, in the timeline, playable.
* `pnpm verify` — the whole gate.
