# ADR-0219: Hostile Text and a Big Workspace Are Ordinary Input

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (found by sweeping the pure pipeline with
  text nobody would write on purpose, and the index with a workspace nobody has
  yet — both were clean, and neither was being kept that way by anything)
* **Scope**: `packages/orgdown-core/src/org/hostile-text.test.ts`,
  `packages/orgdown-export/src/hostile-document.test.ts`,
  `packages/orgdown-index/src/scale.test.ts`; `ADR-0002` (the text is the truth,
  so text that arrives broken is still text), `ADR-0163` (the last defect of this
  family: a one-line Markdown file that froze the tab), `ADR-0168` (the include
  guards these tests pin)

## Context

Two sweeps were run against the pure pipeline this round, neither of them a test
suite yet: hostile documents through the scanner, the expander and the five
renderers, and a large workspace through every index builder the application
calls on a page.

Both came back clean. The hostile sweep found no throw and no slow path across
25 shapes × 9 pipelines — byte-order marks, CRLF, a directive with no argument,
unclosed blocks, a table with no rule, a link with no end, a 300,000-character
line, NUL bytes, half a surrogate pair, 500 nested headings, 500 columns, 5,000
list items, a file that includes itself, and seven keywords whose values are
nonsense. The scale sweep found the index builders flat: 5,000 documents cost
**0–2 ms each** (search stops at its limit; the rest are one pass), and
`foldForMatch` on a megabyte took 3 ms.

Clean is not the same as held. The failure this family of shapes produces is
exactly the one nothing in the gate watches for: `ADR-0163`'s one-line Markdown
file did not fail a test, it **froze the tab**, and it was found by a person
pasting something at the application. A reader who loses a window loses trust in
the whole workspace (`ADR-0002` is a promise that their writing survives), so the
least this deserves is being written down where a change has to face it.

## Decision

### 1. The kernel keeps the hostile list

`packages/orgdown-core/src/org/hostile-text.test.ts` holds the documents nobody
writes on purpose and asks two things of each: **it must finish**, and **it must
not throw**. The scanner is also held to its own promise — the text slices put
back together are the document minus the directive lines and nothing else, which
is checked by line count so that a `#+INCLUDE:` with no argument (not a directive
this application acts on) can stay text rather than vanish.

### 2. The expander's guards are measured, not assumed

The same file pins the two rules `ADR-0168` wrote down: a loop stops where it
repeats and **the repeated directive stays as text** — the answer to "a file
includes itself" is one extra passage, not a stack overflow and not silence —
and the depth limit stops at four levels, naming the one it did not open.

### 3. The renderers keep their own list

`packages/orgdown-export/src/hostile-document.test.ts` holds the shapes a renderer
meets that a scanner does not, and pins the property that matters to whoever the
file is sent to: **the author's markup arrives as characters.** `<script>` in a
note is `&lt;script&gt;` in the page, `&` is `&amp;`, and `[[javascript:…]]`
stays text rather than becoming a live link. Word and EPUB are asked to produce
bytes for every shape, because those two are the paths where a throw means a
download that never arrives.

### 4. The index carries a size, and the size has a loose bound

`packages/orgdown-index/src/scale.test.ts` builds 5,000 documents and runs the
seven builders a page calls. Each must finish inside **five seconds**, and each
must still say the true thing at that size (the first fifty matches, one backlink
where a note points at its neighbour, two tags counted once per document, one
open task per document, related material and neighbours found).

The bound is not a performance target: the measured cost is two milliseconds, so
five seconds is the line between "one pass" and "a loop inside a loop". A tighter
number would fail on a loaded machine and teach the next person to raise it, which
is how a guard stops guarding.

### 5. The screens keep their own measurement, because they are not the functions

Those builders are pure functions. Whether a **page** arrives is a different
question with different failure modes — a list that reads every file through the
carrier before it can draw, a stream that reparses a bucket per entry, a search
that answers from a scan — and it can only be answered where it happens.
`scripts/large-workspace-probe.mjs` builds a workspace of **1,000 notes and 1,000
journal entries** (2,000 documents, one bucket file), opens the **packaged**
application on it, and measures each screen from the reader's action to the
moment the screen says the true thing: the timeline until one entry's own text is
on it, the notes list until it states its own count, and search until a phrase
exactly one note carries comes back through the toolbar's own control.

Its bound is a minute, because what it exists to catch is a screen that does not
arrive at all; the numbers it prints are the record, and a change that makes a
screen quadratic has to move them.

## Consequences

* A change that makes the scanner quadratic, or that drops the depth or loop
  guard, or that starts obeying markup in an export, fails a test by name instead
  of meeting a user who pasted the wrong thing.
* The three lists are **evidence-shaped**: every case came from a real shape
  (a document that includes itself, a pasted HTML fragment, a tag with no name),
  not from a generator, so a reader can tell why each line is there.
* Nothing in the application code changed this round. The measured behaviour was
  already right; what was missing was anybody being able to tell if it stopped
  being right.

## Named, not hidden

* **Not a fuzzer.** There is no generator and no shrinking. These are the cases
  somebody could name; a property-based sweep would cover more and explain less,
  and this project's failures have all been traceable to a shape someone had seen.
* **Not a UI performance budget.** The scale test measures the index builders,
  which are pure functions; the screens are measured by the probe §5 describes.
  Neither is a frame-rate target: both bounds are there to catch a blow-up, so
  "slow but linear" passes and is recorded as a number.
* **Not a promise about Windows.** The paths that read files are not in these
  tests; the shapes that break there (line endings, encodings) are in the list,
  the file system is not.

## Alternatives considered

* **Leave the sweeps as one-off scripts** — rejected: they were deleted after the
  run, and the next change that made the scanner quadratic would meet nobody.
* **Share one hostile list between core and export** — rejected: the two lists
  answer different questions (what the scanner does with directives, what a
  renderer does with markup), and one list serving both would be either too
  directive-shaped for a renderer or too markup-shaped for a scanner.
* **A tight time bound in the scale test** — rejected for the reason §4 gives:
  the failure being caught is asymptotics, and a microsecond budget on a shared
  machine is a flake with a green face.

## Compliance

* Three test files, twelve tests: `hostile-text.test.ts` (4),
  `hostile-document.test.ts` (5), `scale.test.ts` (3). Measured costs on the
  machine this was written on: the hostile files 221 ms and 1107 ms, the scale
  file 303 ms.
* The screens, measured on the packaged application (`large-workspace-probe.mjs`,
  2,000 documents): **timeline 969 ms · notes list 361 ms · search 549 ms** from
  the reader's action to the true thing on screen. Before this round nothing had
  ever opened a workspace this large in the real window.
* The **writing** side, measured the same way (`editor-under-load-probe.mjs`, one
  5,000-line note): opening it **341 ms**, typing a sentence at the end of it
  **229 ms**, `Cmd+Enter` saving it to disk **69 ms**. That probe is also what
  found `ADR-0220`: the editor could not be navigated with `PageDown` or the
  document-end key at all, and a measurement of how fast a key is answered
  cannot see a key that is answered by nobody.
* The behaviour the tests pin was read off the running code first, not assumed:
  the loop answer is `#+INCLUDE: "notes/a.org"\n乙\n甲\n看`, the depth limit
  leaves the fifth directive standing, the HTML escapes `<script>` and `&`, and
  `[[javascript:…]]` never becomes an `href`.
* Falsifiable where it matters, measured by hand and then reverted: raising
  `INCLUDE_DEPTH_LIMIT` from four to eight fails the depth test (the fifth level
  then arrives, so the answer reads `第7层\n第6层\n…`), and setting the scale
  bound to `0` fails all three scale tests with
  `searchDocuments 用了 0ms（上限 0ms）` — which is what "the bound is really
  asserted, not decoration" looks like.
* `pnpm verify` stays the gate, and the whole suite grew by twelve tests.
