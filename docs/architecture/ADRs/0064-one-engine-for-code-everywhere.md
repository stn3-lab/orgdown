# ADR-0064: One Engine for Code, Wherever It Is Drawn

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: new package `packages/orgdown-code` (`@orgdown/orgdown-code`);
  `packages/orgdown-export/src/{html,document-body,layout}.ts`; `apps/api/src/share/page.ts`;
  `apps/web` (`shared/lib/org/use-code-highlights.ts`, `features/org-editor/model/code-highlight.ts`,
  `features/journal-export/model/export-document.ts`, `package.json`); `F-OE-003`, `F-OI-001`;
  `ADR-0052` (code is drawn as the language it names), `ADR-0063` (the export reads the same
  grouping)

## Context

`ADR-0052` gave the application one engine for the code inside a `#+BEGIN_SRC` block: a registry of
grammars, `@lezer` spans, and one tag-to-class map, shared by the editor's decorations and the
reading surface's elements. It lived in `apps/web`.

`ADR-0063` then made the *export* read the same grouping — and stopped there, because the exporter
had no highlighter: a shared page or a downloaded file drew code as a `<pre>` of grey characters,
while the note it came from drew it in colour. The alignment program named this as L6's second step:
*"then the code highlighter reaches it so an exported note shows code the way the note does."*

The obstacle was placement, not difficulty: the engine was in the web application, and the bridge
and the command line render documents without a browser.

## Decision

### 1. The engine becomes a package

`packages/orgdown-code` (`@orgdown/orgdown-code`) owns everything about drawing code that is not a
*host's* business: the `LanguageDescription` registry, the loading and caching of grammars, the
`@lezer` `tagHighlighter` that produces the spans, the six role names, and two entry points:

* `codeHighlights(argument, code)` — the synchronous answer, computing spans when the grammar is
  already loaded (`LanguageDescription.support` is what makes that possible);
* `prepareCodeLanguages(content)` — load what a document uses, before a caller that walks a document
  once has to draw any of it.

`codeHtml(argument, code)` renders spans for a static page. What each host owns is the **styling**:
Tailwind utilities on screen, a stylesheet in a published file — with the same class names, so the
two cannot disagree about which word is a keyword.

The web application imports the package and keeps its own two pieces: the React hook that loads a
block's grammar when a card scrolls into view, and the CodeMirror extension that turns spans into
decorations. Its `@lezer` and grammar dependencies moved to the package with the code that uses
them.

### 2. The exporter takes a highlighter, it does not import one

`orgToHtml` gained an optional `highlight: (argument, code) => string`, and `documentToHtml` passes
it through. This is the same shape as `renderAttachment` and `assetBase`: the export package renders
documents for hosts that have no editor, and a host that knows how to colour code says so.

A caller that passes nothing still gets a correct document — the characters, escaped — which is what
that code was before anything coloured it. A caller that has prepared its languages and passes
`codeHtml` gets the same colours as the screen.

### 3. The colours travel inside the page

`layout.ts` gained the six roles as CSS variables per theme (plus `--syntax-invalid`), and one
`CODE_STYLES` block that maps the class names to them. A published page cannot read our stylesheet —
that is the same reason `BASE_STYLES` exists — so the values are written out, with a comment naming
`packages/design-tokens/src/tokens.css` as where to check them.

### 4. The published page prepares its languages

`apps/api`'s share page awaits `prepareCodeLanguages(text)` before rendering, and passes `codeHtml`.
The application's own downloads pass `codeHtml` directly: the note being exported is usually the
note on screen, whose grammars the reading surface has already loaded, and `codeHighlights` degrades
to plain text for anything that has not been.

## Consequences

* A shared page now shows `const x = 1;` the way the author saw it, and a downloaded file does too
  when the grammar was already in memory.
* The dependency graph improved while nobody was looking: the web application no longer installs
  nine grammar packages for a feature that is not the web's; the package that needs them has them,
  and the bridge gets them because it renders documents that contain code.
* `escapeHtml` is now written twice — once here, once in the export package — because the two
  packages must not depend on each other (the export takes the highlighter as a parameter). The
  duplication is five lines with a comment saying why, and the property that matters is asserted
  end to end: the corpus test checks that `<` inside a code block leaves as `&lt;`.
* A host that forgets to prepare gets uncoloured code rather than a failure. That is the honest
  default — the text is right either way — and it is why `codeHtml` never throws.

## Alternatives considered

* **Import the web application's module from the export package.** It would drag a React-era module
  graph and a browser build into a package the command line and the bridge use.
* **Put the engine in the export package.** Then the editor would depend on the exporter, which is
  the wrong direction: an editor does not need to know how to publish a page.
* **Highlight in the API by hand** (a small regex colouriser for a few languages). That is the
  second engine this project has spent five ADRs refusing.
* **Ship the colours as a separate CSS file next to the page.** A published page has to work as one
  file somebody emails or opens years later (`document.ts` says so), so the stylesheet is inline.
* **Colour the code in Markdown exports too.** Fenced blocks carry a language tag there, which is
  what a Markdown reader does with colour; highlighting it ourselves would be inventing text the
  format does not have.

## Compliance

* `packages/orgdown-code/src/html.test.ts` — a block is drawn as the language it names, the markup
  it produces contains exactly the characters of the code, code is escaped whatever the grammar did
  with it, an unknown language and a grammar that was never loaded both degrade to plain text, and
  `prepareCodeLanguages` loads what the document uses (and only the code blocks of it).
  One case there is a regression worth keeping: a language whose *name* has a space in it
  (`emacs-lisp` → "Emacs Lisp"). The first version passed the canonical name back into a function
  that reads a block argument, which takes the first word — so it asked for a language called
  `Emacs` and quietly returned plain text, and every one-word language in the suite hid it.
* `packages/orgdown-code/src/highlight.test.ts` — the moved engine's own tests, unchanged: what a
  block's argument names, what a span is, the size limit, the cache.
* `apps/api/src/share/page.test.ts` — a published note contains
  `<span class="text-syntax-keyword">const</span>` **and** the rule that colours it, so the page
  works on its own.
* The web and export suites pass unchanged: the class names are the ones the screen already used,
  which is what makes the two hosts comparable at all.
* `pnpm verify` — the whole gate, including the new package's build and tests.
