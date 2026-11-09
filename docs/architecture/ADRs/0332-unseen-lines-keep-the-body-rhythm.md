# ADR-0332: Unseen Lines Keep the Body Rhythm

* **Status**: Accepted
* **Date**: 2026-11-08
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0331`
* **Scope**: `apps/web/src/features/org-editor/`,
  `scripts/large-document-scroll-probe.mjs`

## Context

CodeMirror does not lay out every line in a large document. It measures the
visible lines and uses a document-wide fallback for the rest. When its
`HeightOracle` refreshes, `measureTextSize()` samples a visible short ASCII line
and reports that line's height as the fallback for every unmeasured line.

OrgDown deliberately gives headings, source blocks, drawers and tables their own
fonts, line heights and padding. If the sampled line is one of those, the
fallback changes from an ordinary body line to the special line. CodeMirror then
rebuilds the height map and corrects the outer scroll position to preserve the
anchor. On a 23,000-line Org file, one sample changed the estimated document
height by about 67,000 pixels and moved the reader about 8,000 pixels away from
their wheel gesture. The same mechanism produced repeated forward and backward
jumps as different regions became visible.

Making every line the same height would hide the symptom, but it would flatten
the document's typography. Measuring the complete document before scrolling
would move the cost to opening the file and would not remain valid while the
document is edited.

## Decision

### 1. The document-wide fallback is ordinary body text

The editor pins CodeMirror's fallback line height to the computed height of a
normal body line. `stable-line-height.ts` derives that value from the content
element's computed `line-height` and `font-size`, plus the same vertical padding
used by ordinary `.cm-line` elements. The theme and the height calculation share
`BODY_LINE_PADDING_EM`, so changing the body rhythm cannot silently leave the
measurement behind.

### 2. Special lines keep their own measured heights

Headings, code lines, tables and expanded source ranges still use their real
rendered heights. Only the estimate for lines CodeMirror has not measured is
held to the body rhythm. A visible heading therefore affects its own line box,
not the estimated height of the unseen remainder of the document.

### 3. The intervention is narrow and fails inert

CodeMirror does not expose its height oracle as public API. The editor wraps only
the oracle's `refresh` method, preserving every other measurement path. If a
future CodeMirror version changes that internal shape, the plugin does nothing
rather than intercepting unrelated layout. The focused tests and the real-wheel
probe exist to detect that loss of coverage.

### 4. A wheel gesture owns the scroll position

During a wheel gesture, estimating unseen lines may settle by a measured line's
height, but it must not reinterpret the whole remainder of the document. A
single step may receive a small correction of a few dozen pixels; it must not
jump by another viewport or change the document's estimated height by thousands
of pixels.

## Consequences

* A heading or code line entering the viewport no longer changes the fallback
  height of every unseen line.
* Large documents scroll continuously under a real wheel gesture.
* Measured lines can still correct the estimate by roughly one line height, which
  is bounded and visually continuous rather than a document-wide jump.
* The integration depends on CodeMirror's internal `viewState.heightOracle`
  shape. That dependency is isolated to one small plugin and is covered by a
  test that would become inert if the property disappeared.
* Body font size changes are picked up from computed styles, so a configured
  content size does not require a second hard-coded height.

## Alternatives considered

* **Give every `.cm-line` the same height.** Rejected: headings, code and
  metadata need different type and spacing.
* **Increase CodeMirror's viewport margin.** Rejected: it reduces how often the
  sample changes, but does not stop a special line from redefining the fallback.
* **Remove the outer scrollport and let CodeMirror scroll itself.** Rejected: it
  changes the window composition, nested rail behaviour and document-opening
  logic for a height-estimation bug.
* **Measure the complete document up front.** Rejected: it delays opening and
  must be invalidated by every structural edit.
* **Patch CodeMirror's whole `measure()` method.** Rejected: much broader than
  needed and more likely to interfere with selection and viewport updates.
* **Add a second scroll-synchronisation layer.** Rejected: it duplicates
  CodeMirror's geometry and would make caret and pointer placement less reliable.

## Compliance

* `stable-line-height.ts` owns the fallback override and restores `refresh` on
  teardown.
* `BODY_LINE_PADDING_EM` is shared by the height calculation and the
  `ORG_EDITOR_THEME` line rule.
* `stable-line-height.test.ts` covers body-line arithmetic, non-numeric computed
  styles, a heading sample not changing the fallback, and a configured font-size
  change being accepted.
* `editor-extensions.test.ts` keeps ordinary line spacing on padding rather than
  margins.
* `scripts/large-document-scroll-probe.mjs` builds a 23,000-line Org document,
  opens the packaged application, and sends 240 real wheel steps of 600 pixels.
  It fails on a step above 760 pixels, an unexpected upward step, or a
  document-height change above 5,000 pixels in one step.
* The measured run after this decision had a largest step of 600 pixels and a
  final position of 144,000 pixels, with no anomalous steps.
