# ADR-0196: A Note Answers to More Than Its Title

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the backlog's `B7`/`F-OE-009` US4,
  `AC-OE-009.5`)
* **Scope**: `packages/orgdown-core/src/notes/file.ts` (`readNoteAliases`,
  `setNoteAliases`), `org/links.ts` (`resolveNoteSlug`), `text/fold.ts` (new —
  the folding rule, moved out of the index package),
  `entities/note/api/note-repository.ts`, `pages/NotePage.tsx`,
  `packages/orgdown-index/src/fold.ts` (re-export),
  `scripts/note-alias-probe.mjs` (new); `ADR-0018` (a `#+NAME:` block is
  addressed inside its document), `ADR-0153` (one answer for a written name),
  `ADR-0171`/`ADR-0179` (a lookup folds what was typed)

## Context

Since `ADR-0151`/`ADR-0153` a name written in a link finds a note: the address
the name would get, then a note whose `#+TITLE:` says that name — and a name no
note answers to stays a link, so it can be written into existence later. The PRD
asks for one more answer (`US-OE-009.4`, `AC-OE-009.5`): a note may be **called
several things** — the abbreviation somebody actually types, the English name of
a Chinese note — without renaming a file or a title.

**Org has no such feature.** Measured against Emacs 31.1 (Org 9.8.7): nothing in
`lisp/org/` mentions `ALIASES` in this sense, and `org-link-search` finds neither
`#+ALIASES:` values nor `#+TITLE:` — it searches headlines and `#+NAME:` inside
the buffer it is in. Name-to-note resolution is this application's own rule
(`ADR-0151`), so its aliases have to be too. The keyword is Org's **extension
point**, the same one `#+STATUS:`, `#+AUDIENCE:` and `#+OUTPUT_BY:` already
use: a file carrying it is still an ordinary Org file, and Emacs ignores the
line.

## Decision

### 1. `#+ALIASES: 甲, 乙` — one line in the note's own preamble

Read and written by the notes module, next to the keywords it already owns (so
it counts as header, never as body). Both commas are accepted — a Chinese
keyboard produces `，`, and a list of names is not the place to be strict about
which one somebody typed — names are trimmed, deduplicated case-insensitively,
capped at 12 names of 60 characters, and an empty list **removes** the keyword
rather than leaving one with nothing after it.

### 2. Titles and aliases are **one pool**

`resolveNoteSlug` resolves a written name against the names a note claims: its
title and its aliases, with no preference between them. A name exactly one note
claims resolves to it; a name **two** notes claim resolves to nobody, whether the
second claim is a title or an alias — preferring titles would be inventing a
decision the text did not make (`ADR-0153`'s rule, unchanged).

### 3. The lookup folds, and the folding rule moved into core

Comparing a written name with a title or alias happens on the folded form
(`ADR-0171`: NFKC, lower-cased, whitespace removed) — the same comparison the
switcher, the `[[` selector, the tag dialogs and the search have used since
`ADR-0179`. A name typed with the space an input method inserted (`间隔 重复`) or
with a full-width colon now finds the note it names.

That made the rule's **home** wrong: `foldForMatch` lived in
`@orgdown/orgdown-index`, and the resolver is in core, which the index depends
on. It moved to `packages/orgdown-core/src/text/fold.ts` and the index
re-exports it, so the search and the resolver cannot disagree about what "the
same name" means.

### 4. The row beside the title sets them

The note page's metadata row gains 「＋ 别名」 next to status, audience and the
task keywords: the same gesture, one line of comma-separated names, written into
the file. Reading them back is the same rule, so what the row shows is what a
link will find.

## Consequences

* **Measured in a real browser** (`scripts/note-alias-probe.mjs`, the demo
  workspace): `间隔重复` gains the alias `SR` from its own page; an entry on the
  timeline saying `看 [[SR]] 里说的` renders a link whose address is
  `orgdown://note/间隔重复`, and following it lands on that note rather than on
  「还没有这篇笔记」.
* **Falsified the other way**: with the alias pool removed from
  `resolveNoteSlug`, two core tests fail and the probe fails on its own sentence
  — the link points at `orgdown://note/SR` and the page says nobody has written
  anything called that.
* **A behaviour change beyond aliases**: a name that differs from a title only by
  spacing, width or case now resolves. That is `ADR-0179`'s rule reaching the one
  lookup it had missed, and it is why the folding rule moved rather than being
  copied.
* **Named, not hidden**: the **switcher and the `[[` selector still list notes by
  title** — the resolution knows an alias, the *list* does not offer it yet; there
  is no alias column in the notes list; a name two notes claim is still nobody's,
  which now includes "one note's title is another's alias"; and nothing checks
  whether an alias looks like a slug (`SR` is fine, `notes/other` is not a name
  this application will ever match by address — it would be read as a path).

## Alternatives considered

* **Front-matter `aliases: a, b`** (Notion's and Obsidian's spelling). Rejected:
  this file is Org, and a key that is not `#+KEYWORD:` is not part of it.
* **`#+NAME:` for the whole note.** Rejected: `#+NAME:` is the block namespace
  (`ADR-0018`), and `ADR-0151` already decided that a block's name wins over a
  note's — using it for a note would make the two claims collide by construction.
* **Separate pools, titles first.** Rejected: it would resolve a name one note
  claims by title and another by alias by preferring an accident of which
  document somebody edited first.
* **A link label as the alias** (`[[file:notes/x.org][SR]]`). Rejected: the label
  is written *in the linking document*, so it would help exactly the documents
  that already have the link — the problem is the ones that do not.
* **Not folding the resolver.** Rejected: `ADR-0179` folded every other way of
  finding a note by name, and a link typed with an input method's space failing
  to resolve is the same defect one layer down.

## Compliance

* `packages/orgdown-core/src/notes/file.test.ts` — reading and writing the
  keyword: both commas, deduplication, the cap, removal, and that an alias stays
  out of the body.
* `packages/orgdown-core/src/org/links.test.ts` — resolution by alias, folding
  (space and full-width colon), and the one-pool collision rule
  (**two of these fail without the alias pool**).
* `apps/web/src/entities/journal-entry/api/journal-repository.test.ts` — the
  snapshot hands the resolver each note's aliases.
* `apps/web/src/pages/NotePage.test.tsx` — setting an alias writes the line.
* `node scripts/ui-probe.mjs scripts/note-alias-probe.mjs --seed demo` — the
  measurement in Consequences.
* `pnpm verify` — the whole gate, which packages and checks the application
  (`ADR-0187`).
