# ADR-0019: Templates Are Workspace Files, Expanded When They Are Used

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `F-OE-011`; `packages/orgdown-core`, `apps/web`

## Context

`F-OE-011` asks for templates: a shape to start from, so the tenth weekly review
looks like the first one. The document around it also asks for a marketplace, for
plugins that contribute templates, and for a management screen — all of which are
later stages, and none of which decide the question that matters now:

1. **Where does a template live?** In a store of our own, or in the workspace?
2. **When does a placeholder become a value?** When the template is written, or
   when it is used?
3. **What may a template do to the file it lands in?**

`ADR-0002` answers the first and third for everything else in the product, and a
template is not exempt: it is either knowledge the user can read in any editor,
or it is a table only we understand.

## Decision

### 1. A template is an Org file under `.orgdown/templates/`

```text
.orgdown/templates/每周复盘.org
```

Beside the notes rather than among them: a template is a shape to write into,
not something that was written, so it does not belong in the waterfall or in the
note list. Being a file is the point — it can be opened, edited, copied and
diffed in Emacs, it travels with the workspace, and losing it costs nothing but
the shape (`ADR-0002`).

The name of the file is the name of the template, and only files directly in
that directory are templates: a file in a subdirectory is something the user
put there on purpose, and the picker leaves it alone.

### 2. Placeholders are Org's `%<…>`, expanded when the template is used

```org
* 每周复盘 %<%Y-%m-%d>
- [ ] 三件事
- [ ] 上周没做完的，为什么
```

| Code | Meaning |
| :--- | :--- |
| `%Y` `%m` `%d` | Year, month, day |
| `%H` `%M` `%S` | Hour, minute, second |
| `%a` `%A` `%b` `%B` | Weekday and month names |
| `%j` `%u` `%V` | Day of year, ISO weekday, ISO week |
| `%%` | A literal percent |

Three rules keep this from being clever:

* **Only inside `%<…>`.** A template is prose as well as markup, and prose
  contains percent signs; a bare `%Y` in a sentence stays the sentence.
* **Unknown codes stay as written.** A placeholder we cannot read — `%<名字>`,
  `%<x>` — is text, not an error, and not something to delete.
* **The date is the moment of use**, never the moment the template was written.
  A template that said "2026-01-05" because that is when it was created is worse
  than no template.

The code set is deliberately small and fixed. `strftime` in full would make a
template a program, and a program in a text file that people are expected to
hand-edit is a program that will be run by accident.

### 3. Inserting a template inserts text, and nothing else

The user picks a template, it is expanded, and the text lands where their caret
is — in the composer, in the editor, in whatever they were writing. Then it is
ordinary text: it can be edited, partly deleted, submitted or abandoned, and
nothing about it remembers where it came from.

So a template never:

* applies itself on capture (a capture is a thought, not a form),
* writes a file on its own (a period with no entry is an empty day, and an empty
  day is a fact),
* expands inside the file it is stored in (the template on disk keeps its
  placeholders, which is what makes it reusable).

### 4. What this does not decide

* **Parameters with prompts** (`{{客户名称}}`, US-OE-011.6). A prompt is a form,
  and a form is a different interaction from "start me off"; the date codes cover
  what a journal asks for. Nothing here prevents it later — a placeholder is
  recognisable text — but nothing here pretends it exists.
* **A marketplace, and plugin-contributed templates** (US-OE-011.4, US-OE-011.5).
  They are a distribution question for the plugin stage (`F-DP-003`), and the
  answer will be "a plugin writes files into that directory", not a second store.
* **Templates for things that are not documents.** A workspace template, a board
  layout, a canvas: those entities do not exist yet (`F-OE-008`, `F-OE-013`), and
  inventing a template format for them now would be guessing.

## Consequences

### Positive

* A template is a note the user can write with the tools they already use, and
  the tenth review really does look like the first.
* Nothing new to back up, sync or encrypt: templates are files in the workspace
  the user already owns.
* "Save this as a template" is a file write, not a schema change.

### Negative

* Placeholders are limited to dates, so a template cannot ask a question. Where
  people need that today they write the question into the template
  (`客户：`), which is also what a paper form does.
* A template that is deleted leaves whatever was made from it alone — which is
  the behaviour we want, but it does mean "update the template" never updates
  yesterday's entry.
* The fixed code set will meet a `strftime` code it does not know, and that code
  will appear verbatim in the text. That is the intended failure: visible, and
  fixable by hand.

## Alternatives considered

* **Templates in the browser's storage or in the configuration file.** Not
  readable or editable outside the application, and not something a user can
  copy to another workspace by copying a folder.
* **A template as a note with a marker.** It would appear in the note list, be
  searchable as knowledge, and be counted by statistics — a shape masquerading
  as content.
* **Emacs' `org-capture` template syntax in full** (`%^{prompt}`, `%^{property}`
  and friends). It is a template language for a form, and half of it would be
  unimplemented while looking implemented.
* **Handlebars-style `{{name}}` with a prompt.** The prompting is the feature,
  and shipping the syntax without the prompt would be a placeholder that never
  becomes a value.

## Compliance

* A template is an ordinary Org file, in the workspace, editable by anything.
* Nothing is written into the user's journal by choosing a template; the text
  goes where their caret is and they decide what happens to it.
* The template file keeps its placeholders; expansion happens on the copy.
* Unknown placeholders survive verbatim, so using a template never deletes text.
* No template data leaves the machine.
