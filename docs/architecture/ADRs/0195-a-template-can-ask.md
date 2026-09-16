# ADR-0195: A Template Can Ask

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the backlog's `F-OE-011`; it revisits one
  point of `ADR-0019`)
* **Scope**: `packages/orgdown-core/src/workspace/templates.ts`
  (`readTemplateBlanks`, `expandTemplate`), `features/templates/components/TemplateBlanksDialog.tsx`
  (new), `widgets/journal-stream/JournalComposer.tsx`, `pages/NotesPage.tsx`,
  `scripts/template-blanks-probe.mjs` (new); `ADR-0002` (text is the truth),
  `ADR-0019` (templates are workspace files), `ADR-0013`/`ADR-0012` (what a
  template is allowed to do to a document)

## Context

A template is an Org file under `.orgdown/templates/`, expanded where it is used
(`ADR-0019`). It knows Org's date codes (`%<%Y-%m-%d>`), and it knows nothing
else: a template that needs a subject — a meeting's topic, a book's title, who is
writing — leaves a line for the author to fill in, and the person using the
template fills it by hand.

`ADR-0019` refused two ways of fixing that:

* *"Emacs' `org-capture` template syntax in full (`%^{prompt}`, `%^{property}`
  and friends). It is a template language for a form, and half of it would be
  unimplemented while looking implemented."*
* *"Handlebars-style `{{name}}` with a prompt. **The prompting is the feature**,
  and shipping the syntax without the prompt would be a placeholder that never
  becomes a value."*

Both refusals are still right about what they were about. The first is about
taking the whole capture language — the property prompts, the counters, the
`%^t` date prompts — and the second says outright what the feature is: **the
prompting**. Nothing since has changed except that the prompting is now
implementable as a small, measured slice, and the register lists it (`F-OE-011`).

Emacs is on this machine, so what Org does with `%^{…}` was measured rather than
recalled (`org-capture-fill-template`, reader stubbed, Org 9.8.7):

| Written | What Org did |
| :--- | :--- |
| `%^{名字}` | Asked `名字: `, substituted the answer |
| `%^{名字|默认值}` | Asked with `(default 默认值)` — the reader returns the default when the answer is empty |
| `%^{名字} … %^{名字}` | **Asked twice**; the two answers may differ |
| `%^{选项|甲|乙}` | The first value is the default, the rest are a **completion list** |

## Decision

### 1. Two shapes are read, and the boundary is the same one the date codes draw

`%^{question}` asks; `%^{question|default}` asks with a default. Anything else
between the braces — a completion list (three or more parts), an empty question —
is **left exactly as written**, which is what `ADR-0019` already does with a
date code it does not understand: visible, and fixable by hand.

### 2. An answer is taken literally; the date codes expand first

A name that contains `%<%Y>` is the name somebody typed, not a second thing to
expand. What an **unanswered** blank becomes is the rule worth stating: an answer
(even the empty string) is used, and an empty answer means the template's own
default when it wrote one; with **no answer at all** — a caller that did not ask
— the default is used when there is one, and otherwise the blank stays visible. A
shape nobody filled in should look like one.

### 3. The questions are asked in one form, before anything is written

`TemplateBlanksDialog` lists them in the template's own order, each field
starting at its default (which is what taking the default means), and hands back
one answer per blank. Cancelling inserts nothing and creates nothing: a template
is part of the act, which is Org's own behaviour (aborting a capture prompt
aborts the capture).

### 4. A note can start from a template

The notes list's new-note field gains a chooser (「空白」 plus the templates), and
the blanks are asked **before** the note exists. This is the register's other
half — until now the only way in was the composer's picker or the editor's.

## Consequences

* **Measured in a real browser** (`scripts/template-blanks-probe.mjs`, the demo
  workspace): an entry containing `* %^{主题}` and `记录人：%^{记录人|我}` is saved
  as a template through its own menu; using it from the composer asks both
  questions, shows `不填就用「我」。`, and leaves `* 排期` / `记录人：我` in the
  draft with **no `%^{` left**; the same template starts a note whose body is the
  same filled shape.
* **Falsified the other way**: with the answers ignored (the rule before this
  record), two core tests and the notes-page test fail — the text keeps every
  placeholder.
* **`ADR-0019` is extended, not overturned**: templates are still workspace
  files, expanded where they are used and never stored expanded; the date codes
  are unchanged; and the language is still deliberately **small** — the property
  prompts and the counters of Org's capture templates are not read, and now that
  the boundary is written down, the next one can be added the same way.
* **Named, not hidden**: nothing validates an answer (a blank with no default and
  an empty answer writes nothing, deliberately); a template can ask for the same
  thing twice and will be asked twice, which is what Org does and what makes the
  two places fillable differently; the file the template came from is never
  touched; `%^{property}`-style placeholders (which write metadata rather than
  text) are a different feature and are left as written.

## Alternatives considered

* **`{{name}}` instead of `%^{name}`.** Rejected: it is the same idea in a second
  spelling, in files that are already full of Org's `%<…>` codes — and a
  template's author is exactly the person who knows Org's spelling.
* **Implement the completion list too** (`%^{选项|甲|乙}`). Rejected for now: a
  choice list is a form control, and the honest version needs a decision about
  what happens when the user types something outside it. Left as written, so the
  author sees it.
  **Superseded by `ADR-0247`**: the measurement was taken again on Emacs 31.1 /
  Org 9.8.7 — the reader is handed `def` = the first value and `collection` = the
  rest, with `require-match` nil, so an answer outside the list is allowed. That
  settles the question this alternative left open, and the form now reads the
  shape. (The table above was right; a comment in `templates.ts` that called it
  "not a default at all" was wrong, and `ADR-0247` corrects it there.)
* **Ask once per distinct question.** Rejected: Org asks per occurrence and the
  answers may differ — a template that says a name twice can mean two names. The
  form shows them together, so "twice" is a field, not an interruption.
* **Prefill nothing and let the default appear only when the field is left
  empty.** Rejected as a distinction without a difference: Org's reader hands the
  default back for an empty answer, so a field that starts at the default is the
  same rule with fewer steps.
* **Ask after creating the note.** Rejected: cancelling would then leave an empty
  note behind, which is what the template was supposed to prevent.

## Compliance

* `packages/orgdown-core/src/workspace/templates.test.ts` — which shapes are read,
  per-occurrence asking, the completion list left alone, an answer taken
  literally, an empty answer meaning the default, and a blank nobody answered
  staying visible (**two of these fail with the answers ignored**).
* `apps/web/src/pages/NotesPage.test.tsx` — a note created from a template whose
  blanks are asked, and cancelling creating nothing
  (**fails with the answers ignored**).
* `node scripts/ui-probe.mjs scripts/template-blanks-probe.mjs --seed demo` — the
  measurement in Consequences.
* `pnpm verify` — the whole gate, which packages and checks the application
  (`ADR-0187`).
