# ADR-0043: Emphasis Is Markup

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-core` (`org/inline.ts`), `apps/web`
  (`shared/components/OrgText.tsx`, `shared/components/org-token-classes.ts`,
  `features/org-editor/model/editor-extensions.ts`); `F-OE-003`; `ADR-0002`,
  `ADR-0006`, `ADR-0013`; research: `docs/design/org-markup-rendering.md`

## Context

The survey in `docs/design/org-markup-rendering.md` asked why Org files read as
plainly in OrgDown as they do in Logseq, and answered with the shape of our own
code: `OrgText` colours tokens and keeps every character, and `OrgTokenKind` had
no emphasis at all, so `*bold*` was drawn as asterisks around coloured text. The
same document renderer that knows lists, tables and quotes
(`packages/orgdown-export`) is not the one people read.

Org's own rule for text markup is one line of spec — `PRE MARKER CONTENTS MARKER
POST` (`org-syntax` §5.17) — with `PRE` restricted to whitespace, `-`, `(`, `{`,
`'`, `"` or the start of the line, `CONTENTS` not beginning or ending with
whitespace, and `POST` restricted to whitespace, `-`, `.`, `,`, `;`, `:`, `!`,
`?`, `'`, `)`, `}`, `[`, `"`, `\` or the end of the line. The manual also
records that Org itself can hide the markers (`org-hide-emphasis-markers`), and
Obsidian's Live Preview does the same thing with CodeMirror decorations.

Those boundary characters are what keep `5 * 3` and `+ buy milk` from being
markup. They are also the reason this decision could not be made by taste alone,
so every case below was checked against the reference implementation:
`org-element-parse-buffer` in Emacs, run in batch over the same lines that now
appear in `packages/orgdown-core/src/org/inline.test.ts`.

## Decision

### 1. The tokenizer follows `org-syntax` §5.17, verbatim

Four kinds join `OrgTokenKind`: `emphasis-bold` (`*`), `emphasis-italic` (`/`),
`emphasis-underline` (`_`), `emphasis-strike` (`+`). The delimiter set, the
`PRE`/`POST` character classes and the "contents may not begin or end with
whitespace" rule are the spec's, not ours. A marker that fails any of them stays
prose, and prose is never styled.

`=` and `~` are text markup too, but their contents are a plain string rather
than a series of objects, and they already have a kind (`code`).

### 2. A span becomes a marker token and a contents token

`*加粗*` tokenises as `emphasis-marker | emphasis-bold | emphasis-marker`, not
as one span covering all of it. The two surfaces want different things from the
same syntax, and a token that includes the markers cannot tell them apart:

* the **editor** keeps the markers on screen and draws them quietly, because the
  user is editing the file and the file is what it says (WYTIWYG);
* the **reading surface** drops them and draws the meaning, which is the same
  treatment `[[target][label]]` already receives there.

Where the markers are is a fact about the syntax, so it is decided once, in the
tokenizer; the surfaces decide only what to do with that fact.

### 3. Org's `POST` set is ASCII, and we do not extend it

`*粗体*。接着` is **not** emphasis, in Emacs or here: `。` is not one of Org's
`POST` characters, so the emphasis has to be followed by a space or by the end
of the line. This costs a language written without spaces, and it is deliberate:
`ADR-0002` says the file is the truth and Emacs is the reference implementation,
so styling text Emacs reads as plain text would be OrgDown disagreeing with the
file it claims to be showing. If this becomes a real impediment, the escape
hatch is Org's own — `org-emphasis-regexp-components` is user-configurable — and
it would have to be a setting on both sides, not a silent difference on ours.

### 4. Nesting is the document renderer's problem, not the token list's

Org's contents are "a series of objects", so Emacs finds both a bold and a
verbatim in `*a =b= c*`. Tokens here are flat and non-overlapping, so the outer
object wins and the inner one is not separately marked. Expressing nesting is
what the document renderer is for (`S2` in `docs/design/org-markup-rendering.md`);
inventing an overlap rule in the tokenizer is not.

## Consequences

* `*bold*`, `/italic/`, `_underline_` and `+strike+` now read as type in the
  timeline and in notes, and as quietly punctuated emphasis while editing.
* Text copied out of the reading surface loses the markers, as it already loses
  link targets. The editor remains the surface where the file is visible.
* `**bold**` is styled by Emacs (as a bold inside a bold) and is left alone
  here; it is the one known divergence, and it is not worth an overlap rule.
* The class map lives in one file, so the editor and the reading surface cannot
  drift; a new kind fails the type check until it has a class in both.
* Anything that later claims to render Org must express nesting in the document
  tree rather than by adding a second token vocabulary.

## Alternatives considered

* **Keep the span whole and slice the markers in the renderer.** Rejected: the
  renderer would have to know that `emphasis-bold` means `*`, which is syntax
  knowledge leaking into two places.
* **Do nothing until the document renderer lands (`S2`).** Rejected: the token
  vocabulary is needed by that work anyway, and the reading surface is where the
  gap was reported.
* **Extend `PRE`/`POST` with CJK punctuation.** Rejected for the reason in §3.
* **Hide the markers in the editor too** (a full live-preview look, `S3`).
  Deferred: it is a mode, with its own cost of surprising people mid-edit.

## Compliance

* `packages/orgdown-core/src/org/inline.test.ts` asserts the four kinds, the
  `PRE`/`POST` boundary cases, the lines that stay prose, the CJK result, the
  nesting result, and that a link or code span keeps its own contents.
* `apps/web/src/shared/components/OrgText.test.tsx` asserts that the reading
  surface drops the markers and styles the contents, and leaves `5 * 3` alone.
* `apps/web/src/features/org-editor/ui/OrgEditor.test.tsx` asserts that the
  editor keeps them.
