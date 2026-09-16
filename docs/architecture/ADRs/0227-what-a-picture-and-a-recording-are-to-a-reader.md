# ADR-0227: What a Picture and a Recording Are to a Reader

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the last unmeasured bullet of the design
  system's §8, named as "the next row" when `ADR-0226` measured the others)
* **Scope**: `scripts/media-captions-probe.mjs`, `docs/guides/ui-probes.md`,
  `docs/design-system.md` §8; `F-CI-002` (attachments), `F-CI-005` (voice and
  transcripts), `ADR-0012` §6 (the transcript belongs to the player)

## Context

§8 states it as a fact about the interface:

> Media inside an entry is a real media element, and it is named: an image
> carries the file name as its alternative text, a recording carries it as its
> accessible name, and a transcribed recording carries its transcript as a
> caption track — the entry's own text, offered to the player rather than a
> second copy of it.

The last clause is the one worth measuring, because the failure is invisible in
two directions at once: a hearing reader sees the same player whether or not the
track is there, and the caption track is not a file in the workspace but an
**in-memory WebVTT document** built from the entry's own line of text. Nobody
looks at it, so nobody would notice if the wiring broke.

## Decision

### 1. One entry, four questions

`scripts/media-captions-probe.mjs` writes a workspace with a picture, a recording
with a transcript under it, and a recording **without** one, opens the packaged
application on it, and asks:

1. is the picture an `<img>` whose `alt` is the file name?
2. is the recording a real `<audio>` whose accessible name is the file name?
3. does the transcribed one carry `track[kind="captions"]` — and does the VTT
   behind that track actually contain the entry's words? (The probe fetches the
   blob the track points at and reads it.)
4. does the untranscribed one have **no** track at all? An empty track would
   claim a transcript that does not exist, which is the named exception in
   `AttachmentMedia` rather than a rule switched off.

### 2. The transcript stays one copy

The probe reads the words back out of the **track**, not out of the entry: what
it checks is that the entry's own line reached the player. Nothing is written
into the workspace to make captions work, and the probe would fail if the
transcript had been copied into a second file instead — `ADR-0002`'s rule that
the text is the truth holds inside the player too.

### 3. It is falsifiable by mistaking a subtitle for a caption

**Measured**: changing the track's `kind` from `captions` to `subtitles` — a
mistake anybody could make, and one a player renders identically — makes the
probe fail with
「有转写的录音没有 track[kind="captions"]：读屏读不到那段话，而条目里明明写着它。」
The kind was restored and the four checks pass again.

## Consequences

* A recording's transcript is now held to reaching the player, not just to being
  written in the entry — the two halves of `F-CI-005` are wired together by a
  measurement rather than by hope.
* An attachment that loses its name fails the same probe: the picture is checked
  through its alternative text and the recording through its accessible name.
* The "no track when there is no transcript" half is held too, so a future change
  cannot paper over an empty transcript with an empty track.

## Named, not hidden

* **Not playback.** The probe's audio bytes are a stub: what is under test is the
  element the application draws and what it says, not whether this machine can
  decode an m4a. Playing a real recording is a person's business.
* **Not a screen-reader run.** As in `ADR-0226`: the data a reader consumes is
  checked; whether VoiceOver reads a caption well is not something this probe can
  say.
* **Not the cover.** `F-OE-006`'s PDF viewer and the book cover have their own
  probes (`book-pictures`, `book-cover`).

## Alternatives considered

* **A unit test over `buildCaptionsVtt`.** Already exists, and it is not enough:
  it proves the VTT is right, not that a player was given it.
* **Checking the DOM only.** Rejected: `track` with an empty or broken `src`
  would pass. The probe reads the **content** the track points at, which is the
  only way to know the entry's words got there.
* **Skipping the untranscribed case.** Rejected: it is the half that keeps the
  first half honest — an application that always drew a track would pass "the
  transcript reached the player" and lie about every other recording.

## Compliance

* `scripts/media-captions-probe.mjs` — four checks, all green on the packaged
  application: `img alt="picture.png"`, `audio aria-label="voice.m4a"`,
  `track[kind="captions"]` whose VTT contains `这是一段转写的文字。`, and no track
  on `silent.m4a`.
* The mutation in §3 was measured and reverted.
* `pnpm verify` stays the gate; the probe is listed in `docs/guides/ui-probes.md`.
