# ADR-0287: The Input Method Owns the Keys It Is Using

* **Status**: Accepted
* **Date**: 2026-10-30
* **Deciders**: OrgDown product owner and maintainers
* **Scope**: `apps/web/src/shared/lib/dom/ime.ts` and its test, every surface
  that reads a key as "do the thing" (listed under Decision), `Modal`,
  `CaptureWindow`, `CommandProvider`, `docs/design-system.md`,
  `scripts/ime-probe.mjs`

## Context

Writing Chinese means typing Latin letters and then pressing **Enter** to commit
what the candidate window is showing. The browser reports that press as an
ordinary `Enter` on the field, so every box that sends on Enter sent twice: the
pinyin that was still being composed, and then the sentence. In the journal the
result was worse than a stray message — the first record of every capture typed
in Chinese was a line of Latin letters, because the capture box files what it is
given.

Nothing in the handlers looked wrong, which is the reason this needed a decision
rather than a patch. The key really is `Enter`; the difference is **who the
press is for**. The same mistake sat in every other surface of the same shape:

* the chat dock, the quick-capture sheet and the append-to-note field;
* every dialog whose field submits on Enter — template name, tag rule, saved
  search, calendar subscription, a consolidate's title, a transcript's name,
  the note's rename and alias fields, the board's product field;
* the command palette and quick switch, where Enter runs the highlighted row;
* the journal's search box, where Enter accepts a suggestion;
* and the global chord dispatcher, where a composing `?` is not help and a
  composing `Escape` is not a request to close anything.

`Escape` is the second half. An input method cancels the candidate window with
`Escape` before the page ever sees it as "close"; a sheet that closes on a
composing `Escape` throws away the half-typed word **and** the box in one press.

## Decision

### 1. One predicate, read from the native event

`isImeComposing` in `shared/lib/dom/ime.ts` answers whether a key press belongs
to the input method. It reads the standard `isComposing` flag, and treats
`keyCode === 229` as composing too: Safari and some Chromium input-method paths
report the committing Enter with `isComposing: false`, and 229 is the code they
use to say "this key went to the input method". A React synthetic event is read
through its `nativeEvent`, which is where both flags live.

The predicate is the only place the rule is written. A component that can act on
a key starts its handler with a return when it is true.

### 2. Every handler that reads a key as an action returns early

The guard was added to the surfaces above, and it is added at the **top** of the
handler, before any state is read: what the input method is about to commit is
not in the field yet, so there is nothing correct to submit, select or close.
This includes the actions that are not sending — selecting a palette row,
accepting a search suggestion, closing a sheet on `Escape` — because all of them
would act on a key that belongs to the candidate window.

### 3. The editor is already right, and stays untouched

CodeMirror 6's `handleEvent` ignores key events while `view.composing` is true,
so the editor's keymaps — `Enter` continuing a list, `Tab` indenting, the link
and slash menus — never see a composing press. That was verified rather than
assumed, and leaving it alone is a decision: an `isImeComposing` check in a
CodeMirror keymap would be dead code that suggests the opposite.

Handlers that are not text fields are also left alone — `role="button"` and
`role="gridcell"` rows in the journal, the calendar grids, the overflow menus —
because there is no composition to interrupt there, and a guard would be noise
on every keypress they do see.

### 4. It is measured, not remembered

The rule is asserted at three layers: the predicate's own unit test, component
tests that fire the press a committing input method actually dispatches
(`keyCode: 229`), and `scripts/ime-probe.mjs`, which dispatches both shapes of
composing `Enter` into the real composer and then an ordinary one.

## Consequences

* Enter now means "the thing this box does" only when no candidate window is
  open. A capture typed in Chinese arrives as one record, the sentence, with the
  pinyin never written down.
* `Escape` reaches the input method first. A sheet closes on the next press, one
  per intent, which is the same reading the editor has always had.
* The guard is small enough to copy and wrong enough to forget, so the predicate
  and its test are the load-bearing part; a new field that submits on Enter is
  expected to use it, and the design system says so.
* `keyCode` is deprecated but still the only signal some input-method paths
  give. Reading it is intentional and bounded to this one predicate.

## Alternatives considered

* **Checking `event.isComposing` inline in each handler.** It is one word, so it
  reads as harmless, and the first handler that forgets the 229 fallback sends a
  pinyin line in Safari. One predicate keeps the fallback from being optional.
* **Debouncing sends instead of checking the flag.** A delay makes the pinyin
  and the sentence arrive later, not less wrong, and it taxes every ordinary
  press.
* **Handling `compositionstart` / `compositionend` in each component.** Two more
  listeners and a boolean per field, and the state can be left true by a lost
  event; the browser's own flag cannot.
* **Adding the guard to CodeMirror keymaps too.** Dead code, per §3, and it
  would imply the editor needed it.

## Compliance

* `ime.test.ts` covers the flag, the 229 fallback, an ordinary press and React's
  synthetic wrapping.
* `JournalComposer.test.tsx`, `ChatPanel.test.tsx` and
  `QuickCaptureDialog.test.tsx` fire a composing `Enter` and assert that nothing
  was sent, then an ordinary one and assert that the sentence was.
* `scripts/ime-probe.mjs` does the same against the running application and
  reads the journal file to prove the pinyin was never written; it is listed in
  `docs/guides/ui-probes.md`, which `check:probes` enforces. **Falsifiable**:
  with the guard removed from `JournalComposer` it fails five checks, the first
  being 「正在拼写时按 Enter，拼音还留在输入框里」; measured and restored.
* `docs/design-system.md` §7 states the rule beside the text-field paragraph, so
  a new field is written against it rather than remembered.
