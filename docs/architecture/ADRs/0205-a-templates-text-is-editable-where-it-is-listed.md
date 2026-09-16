# ADR-0205: A Template's Text Is Editable Where It Is Listed

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the boundary `ADR-0204` recorded in its own
  "Named, not hidden": "a template's contents are still edited where they are
  used … an editor for a file that is not a note is a different surface with its
  own decisions")
* **Scope**: `apps/web/src/features/templates/components/TemplatesSection.tsx`,
  `apps/web/src/features/templates/components/TemplatesSection.test.tsx` (the
  editing case), `scripts/templates-manage-probe.mjs`; `ADR-0019` (a template is
  a workspace file), `ADR-0044` (the editor's own modes), `ADR-0204` (the list)

## Context

`ADR-0204` gave templates a management list: their names and their existence. It
left the third thing a person does with a file undone, and said so: **changing
what a template says** meant writing a passage somewhere else and choosing
「存为模板」 over the same name. That works, and it is the long way around for a
five-line template — and it is impossible if what you want to change is a
placeholder in a template you can see in the list.

The question this record answers is the one `ADR-0204` deferred: **which
editor?** Writing a second, smaller text box inside the settings list would be a
second place where Org is edited, with its own opinions about live preview, folds
and keys — and the first one to fall behind.

## Decision

### 1. The application's own editor, in the row

编辑 opens the same `OrgEditor` the note page and the timeline use, with the
workspace's editor mode (`ADR-0044`), the live preview, the folds and the keymap
that come with it. It is rendered **inside the template's row**, not in a dialog
on top of the settings dialog: this screen is already a modal, and a second one
would have to decide what `Escape` means while both are listening.

The editor takes `onSave`/`onCancel`. 保存模板 writes through `saveTemplate` — the
same function 「存为模板」 uses — so a template's file has one shape however it was
written, and the workspace's change counter moves the same way (`ADR-0204`'s list
and the composer's menu both follow it).

### 2. The row says what the text is for

Under the editor a single line names the two things a template's text can hold
that a note's cannot: `%^{问题}` asks when the template is used, and `%<%Y-%m-%d>`
becomes a date then (`ADR-0019`, `ADR-0195`). A template is edited away from the
page it will be used on, so the reminder belongs where the editing happens.

## Consequences

* The three things a person does with a template — name it, change it, remove it
  — now all happen in the application, and all three in the one place that lists
  them.
* There is still exactly one Org editor in the product. A change to the editor's
  behaviour reaches this screen without anybody remembering it exists.
* Nothing about the format changes: the editor writes Org text through the same
  save path, and a template stays an ordinary file another program can edit.

### Named, not hidden

* **A template is edited in a dialog, not as a document.** It has no route, no
  history and no file menu; the note page's affordances (outline, versions,
  export, sharing) are about documents, and a template is not one. Making it one
  is a change to what a template *is*.
* **Two people cannot edit one template at once** — there is no collaboration,
  and a workspace is one person's folder (`ADR-0004`).
* **Nothing previews the result.** The editor is the preview: it draws the Org
  text as writing, which is what the line under it is describing.
* **`%^{选项|甲|乙}` is still left as written** (`ADR-0195`): the completion list
  would need a control this application does not have, and guessing the first
  option is choosing for the user.

## Alternatives considered

* **A plain `<textarea>` in the row.** Rejected: a second editor, without the
  live preview, folds or keys the rest of the application edits Org with — and
  the first thing to fall out of step when the real editor changes.
* **Send the template to the note editor** (a temporary note, edited and saved
  back). Rejected: it would write a file the user did not ask for, in a folder
  that is not the template's, and copy text twice to change it once.
* **A full document route for a template** (`/templates/<name>`). Rejected for
  now: it would drag in a page's worth of decisions (history, outline, export)
  for a file that exists to be inserted somewhere else.
* **A dialog on top of the settings dialog.** Rejected: nested modals have to
  agree about `Escape`, focus trapping and the page behind them, and this screen
  has room in the row.
* **Keep 「存为模板」 as the only way to change one.** Rejected: it cannot reach a
  placeholder you can see in the list, and it makes every edit a detour through
  another surface.

## Compliance

* `apps/web/src/features/templates/components/TemplatesSection.test.tsx` — the
  row opens the application's own editor (found by the label naming the
  template), and 取消 puts it away.
* `node scripts/ui-probe.mjs scripts/templates-manage-probe.mjs --seed demo` — a
  real browser: keeps a passage as a template, edits its text in 设置 ▸ 模板
  (`Meta+A`, type, 保存模板), then **uses it from the composer** and checks the
  inserted text is the new one and not the old one — the template's own file is
  what answered. **With the save removed the probe fails** ("用模板之后插入的不是
  改过的那段").
* `pnpm verify` — the whole gate, which packages and checks the application.
