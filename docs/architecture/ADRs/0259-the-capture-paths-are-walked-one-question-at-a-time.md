# ADR-0259: The Capture Paths Are Walked, One Question at a Time

* **Status**: Accepted
* **Date**: 2026-10-10
* **Deciders**: OrgDown maintainers (the capture slice's capture half)
* **Scope**: `scripts/capture-cli-probe.mjs`,
  `scripts/composer-capture-probe.mjs`, `scripts/lib/recent-day.mjs`,
  `apps/api/src/capture/handler.ts`, `apps/api/src/transcribe/handler.ts`,
  `apps/web/src/widgets/journal-stream/JournalComposer.tsx`;
  `ADR-0002` (the file is the truth), `ADR-0007` (the journal's shape),
  `ADR-0012` (the capture pipeline), `ADR-0020` (the browser carrier)

## Context

Six doors lead into the same writer — the composer, the shell's two chords, the
windowless pair (CLI and `POST /capture`), the bookmarklet, a paste or a drop,
and a recording that is transcribed. Between them they were measured unevenly:
the bookmarklet had a probe that walks its whole loop, the chords had one that
presses every advertised key, and the rest had unit tests and nothing else.

Unit tests prove a function; they cannot answer "what is on disk after a person
types this line", which is the only question a capture has to answer. Two of the
paths had never been walked end to end at all (`orgdown capture`, `POST
/capture`), and the composer's own path had never been walked against the
**carrier** rather than against a component's props.

Walking them found things:

1. **The composer swallowed typing.** On a direct load at `/timeline` (a
   bookmark, a reload) the field was drawn `disabled` while the workspace is
   read, and the browser keeps refusing text into a node it created disabled.
   Measured: `disabled` false, `readOnly` false, `document.activeElement` the
   field, no `keydown`/`keypress` cancelled, no `beforeinput`, no insertion — for
   every keystroke, until something forced a repaint (`setViewportSize`), after
   which the same field accepted text. A client-side arrival at the same page
   (the application's own start address, `/`) was never affected, because the
   field was never created disabled.
2. **Two refusals, two languages.** `POST /capture` answering "no workspace is
   configured" spoke English while the identical refusal in the calendar routes
   (and the command line) speaks Chinese.
3. **A probe's own fixture had rotted.** `time-report-csv-probe` wrote a sitting
   dated `2026-09-16` and read it back through a card that reports 「最近 7 天」,
   so it had been reporting an empty CSV as if the export were broken
   (`ADR-0254`'s family).

## Decision

### 1. Every path answers the same five questions

A path is walked by asking, in this order: **what do I press** → **which bytes
are on disk afterwards** → **what does the surface show** → **which properties
were written beside the entry** → **what does it say when it refuses**. The
answers are checked against the file, never against the screen alone: a screen
that agrees with itself proves nothing (`ADR-0002`).

### 2. The walk is a probe, and the probe is the walk

`scripts/capture-cli-probe.mjs` walks the windowless pair against a real
workspace (24 checks: the command line, standard input, all four context flags,
`--json`, both refusals with their exit codes, `POST /capture`, a rejected body,
and a bridge with no workspace). `scripts/composer-capture-probe.mjs` walks the
composer against the **carrier** (IndexedDB in a browser run, `ADR-0020`): the
line lands with its heading, clock, `:ID:` and `:CREATED:`, `Shift+Enter` adds a
line to the same entry rather than filing a second one, and both survive a
reload. `scripts/capture-attachment-probe.mjs` walks both **file doors**. The paste is a
real one: a PNG is put on the clipboard with `navigator.clipboard.write` and a
trusted `⌘V` is pressed, so the event the application handles is the event a
person's paste sends — the link arrives in the box and the bytes in
`journal/attachments/` with it. The drop is a real `DataTransfer` carrying a
one-pixel PNG: the entry holds `[[file:…][drop-probe.png]]`, the card draws an
image, and a `.zip` is stored nowhere and says so (`ADR-0145`).

A first version of this probe declared the paste door unwalkable, and that was
wrong in a way worth keeping: what does not work is a *synthetic* event, because
Playwright's `dispatchEvent('paste', …)` builds a plain `Event` rather than a
`ClipboardEvent`, so the handler's `event.clipboardData` is `undefined`
(`TypeError`, which the probe printed). The clipboard is the honest way in.

`scripts/capture-voice-probe.mjs` walks the **recording**: Chromium is launched
with a fake microphone, 「录音」 becomes 「结束录音」, and the carrier is read after
the bytes land — the link arrives at the caret in the box and filing the line
keeps both. `scripts/capture-context-probe.mjs` walks the **chord with a memory**
in the **packaged** application: a sentence selected inside a card, `⌘⇧S`, the box
opened with the selection and the entry it came from named, and
`:CAPTURED_FROM: orgdown://journal/<id>` in the file afterwards.
`scripts/values-shape-probe.mjs` walks the display half in the same packaged
application: the switch on and off, the six values on screen, and the note
byte-identical afterwards.

Two halves are left unmeasured because they cannot be measured, not because they
were skipped, and each is written down where it is met: the **shell's global
chord** (pressing it means another process owning the keyboard, so
`:CAPTURED_APP:` is not walked — `shortcut-probe` covers the chord the shell does
register) and the **transcription** that follows a recording (it needs a
transcriber — the bridge and a program — which `transcribe-plugin-probe.mjs`
builds).

### 3. The gate is on the act, not on the field

The composer's `<textarea>` is **never disabled**. `disabled` keeps its two other
jobs — the box is not focused until the workspace is ready, and `submit()`
refuses until it is — and both are about *acts* rather than about the field's own
editability. The words somebody types while the workspace is still being read
stay in the box until they can be filed, and the test says so: the box takes
「先写着」 and Enter files nothing.

What it replaced was a field drawn `disabled` and enabled a moment later, which
in a browser is a field that never accepts text at all until something forces a
repaint (measured above). The state the browser kept was not visible in any
attribute: the node had to be *replaced* for it to clear.

### 4. One refusal, one way of saying it

`apps/api/src/capture/handler.ts` and `apps/api/src/transcribe/handler.ts` say
「这个服务还不知道你的工作区在哪…」 the way the neighbouring routes already
did, and both tests assert the sentence mentions the workspace **in the
interface's language**.

### 5. A probe's dates come from the machine

`scripts/lib/recent-day.mjs` gives a probe "a day a reader would call recent",
so a fixture that has to fall inside 「最近 7 天」 cannot slide out of it. The
CSV probe asks for yesterday.

## Consequences

* Two of the six paths have a probe where they had none, and the three defects
  above are fixed with guards: the composer probe fails when the field is drawn
  disabled and its text is dropped (it loads `/timeline` directly for exactly
  that reason), the CLI probe fails without the Chinese refusal, and the CSV
  probe fails if it goes back to a literal date.
* `JournalComposer`'s own test changed from "the field is disabled" to "the box
  takes the words and Enter files nothing", which is the promise rather than the
  attribute.
* Two halves remain named rather than implied: the **shell's** global chord
  (pressing it needs another process to own the keyboard, so `:CAPTURED_APP:` is
  not walked) and the **transcription** of a recording (it needs a transcriber —
  the bridge and a program — which `transcribe-plugin-probe.mjs` builds). Both
  are in `docs/product/zh-cn/backlog.md`.
* The probes' register (`docs/guides/ui-probes.md`) gained their rows in the same
  change, because `check:probes` refuses a probe nobody listed.

## Alternatives considered

* **Walk the paths by hand and write the findings down.** Rejected as the only
  answer: a hand walk is a measurement nobody can repeat, and this repository's
  habit is that a question about the interface gets a probe.
* **A single probe for all six paths.** Rejected: they need different
  environments (a browser carrier, a spawned bridge, nothing at all), and one
  file that has to set up all three is a file nobody runs after a small change.
* **Replace the field's node when it becomes usable** (`key={disabled ? … : …}`).
  Rejected: it works in a browser and breaks the surface's own contract with its
  callers — a field that is swapped under a reference is a field the application's
  own tests (and any future imperative caller) can lose — and the version that
  never creates the bad state in the first place is smaller.
