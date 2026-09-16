# ADR-0204: A Template Can Be Renamed Where It Is Listed

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the boundary `F-OE-011` and the backlog
  recorded as open: "模板管理界面（今天就是「打开那个文件夹」）")
* **Scope**: `apps/web/src/features/templates/model/templates.ts`
  (`renameTemplate`, `deleteTemplate`),
  `apps/web/src/features/templates/components/TemplatesSection.tsx`, the settings
  dialog, `scripts/templates-manage-probe.mjs`; `ADR-0019` (a template is a
  workspace file), `ADR-0002` (the file is the truth)

## Context

Templates are Org files under `.orgdown/templates/`, read when a picker opens and
expanded when they are used (`ADR-0019`). The application could **create** one
(「存为模板」 beside the text) and use one (the composer's 模板 menu, the notes
page's 「从模板」), and for anything else the answer was "open that folder".

That answer is true and it is not a product. The files are the user's, but the
**list** — the thing the menus offer — is this application's, and a person using
it from a browser or a phone has no folder to open. Two of the three things a
person does with a file (give it a name, get rid of it) happened in another
program.

## Decision

### 1. Renaming is a file operation, in the safe order

A template's name **is** its file name, so renaming is "write the text at the new
path, remove the old one". Two steps, and the order matters: a crash between them
leaves the template **twice** rather than nowhere, and a duplicate is something a
person fixes in a second. The name goes through the same `templatePath` the save
path uses, so what can be typed and what can be filed cannot disagree.

Nothing is overwritten: a name already taken is refused with a reason. That is
deliberately the opposite of `saveTemplate`, which *does* replace — there the
user is saving over the template they just used, and here they are moving
somebody else's file into a name.

### 2. Deleting says what it will do, then does it

The row's 「删除」 opens a sentence naming the file and what happens to documents
already made from it (`nothing — a template is expanded when it is used`), and a
「确认删除」. The same shape the note page uses for removing a note, for the same
reason: the file is the user's, and a click that silently removes one is not a
feature.

### 3. It lives in 设置 ▸ 模板, and it is the picker's own list

The section lists the templates the workspace holds, name and first line, beside
the settings that decide what the application may put in front of the user. Every
change re-reads through the workspace's change counter, which is what makes the
composer's own menu show the new name — that agreement is the point, and the
probe measures exactly it.

### 4. Writing a template still happens beside the text

There is no "new template" form here. In this product a template begins as
something you wrote and kept, and the only place the text is is where the text
is; a blank-file creator in a settings dialog would be a second way to make an
empty thing. The section says so in one sentence and points at 「存为模板」.

## Consequences

* The three things a person does with a template — make it, rename it, delete it
  — happen in the application, and two of them now happen where the list is.
* Renaming and deleting go through the workspace carrier, so they work the same
  in a browser, in a granted folder and inside the desktop shell.
* Nothing about the format changes: a renamed template is the same bytes at a new
  path, and it remains an ordinary Org file another program can edit.

### Named, not hidden

* **A template's contents are still edited where they are used.** The way to
  change what a template says is to write the passage and 「存为模板」 over the
  same name (`saveTemplate` says whether it replaced something). This section
  manages names and existence, not text — an editor for a file that is not a note
  is a different surface with its own decisions (which editor, what preview, what
  happens to a template that is open while it is renamed).
* **No "duplicate" action.** Copying a template is a rename plus a save, and
  neither of those needs a third button to be possible in another program.
* **A rename is not atomic across carriers.** Write-then-remove is the safe order
  and not a transaction; the worst case is two templates, which the same screen
  can fix.
* **Template marketplaces and plugin templates** remain `F-DP-003`'s stage, and
  nothing here changes that boundary.

## Alternatives considered

* **Rename by rewriting in place** (write the new path first and remove the old
  only after a re-read). Rejected as more machinery for the same guarantee: the
  order already fails towards a duplicate.
* **Refuse to rename onto an existing name, silently.** Rejected: a button that
  does nothing is worse than one that says why.
* **Allow the overwrite, like `saveTemplate`.** Rejected: `saveTemplate` replaces
  the template being used, by the person using it; a rename that ate a different
  template would be a deletion nobody asked for.
* **Put the list on the notes page**, next to 「从模板」. Rejected: a management
  list on a working surface competes with the work; the settings dialog is where
  this application keeps lists of things it manages.
* **A separate templates page.** Rejected for now: a route for a list of files
  is a place to keep up for a feature that fits in a section.

## Compliance

* `apps/web/src/features/templates/model/templates.test.ts` — the file moves with
  its text byte for byte, a taken name is refused and the other template is left
  alone, the name is cleaned the way saving cleans it, a missing template is
  reported, and deleting refuses anything that is not a template (**.orgdown/**,
  expressed as: a note stays where it is).
* `apps/web/src/features/templates/components/TemplatesSection.test.tsx` — a
  workspace with no templates says where they come from.
* `node scripts/ui-probe.mjs scripts/templates-manage-probe.mjs --seed demo` — a
  real browser: keeps a passage as a template, renames it in 设置 ▸ 模板, and
  checks **the composer's own menu offers the new name and not the old one** after
  a full page load, then deletes it (through the confirmation) and checks the menu
  no longer offers it. **With the rename's write removed the probe fails**
  ("改名之后菜单里没有「每周复盘」").
* `pnpm verify` — the whole gate, which packages and checks the application.
