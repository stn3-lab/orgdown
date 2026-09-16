# ADR-0246: What a Plugin Produced Is Visible Where You Run It

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the remaining half of `C1`: "产物的列表与
  '再产一次'")
* **Scope**: `apps/web/src/features/plugins/components/PluginsSection.tsx`,
  `scripts/plugin-produced-probe.mjs` (new), `docs/guides/ui-probes.md`;
  `ADR-0140` (a plugin may create a file), `ADR-0150` (the application remembers
  which paths it made), `ADR-0141` (a board may name its producer)

## Context

Three records had built a small machine and left its display off:

* `ADR-0140` let a plugin **create** a file (`creates`), written by the
  application and refused when the path already exists;
* `ADR-0150` gave the application a **memory** of which paths it created on that
  plugin's behalf (`.orgdown/plugins/<id>/produced.json`), which is what turns a
  second `creates` for the same path into a **refresh** instead of a refusal;
* `ADR-0141` let a board name the plugin that produces it, with a button that
  runs it again.

What was missing was the answer to a question a person asks the next day:
**where did that file go?** The only surface that ever named a produced path was
the sentence after a run (「已经替它新建 1 个文件：…」), and it lives in a run
record that the next run replaces, in a list the settings keep for the session.
Reopen the section, or restart the application, and the workspace still
remembered — and nothing showed it. Measured in the settings before this record:
no row mentioned produced files at all.

## Decision

**The settings row lists what the plugin produced, read from the same memory the
refresh rule uses.**

* The list is `readProducedFiles(storage, id)` — the one reader `ADR-0150`
  already has — so "what the row says" and "what the application will refresh"
  cannot disagree.
* It is read **again after a run**, so the list somebody is looking at includes
  what the run just wrote; it is also read when the section opens, for a
  workspace that produced files in earlier sessions.
* A path this workspace can open as a **note** is a link to that note
  (`parseNotePath`, the same rule every other surface uses); anything else is
  shown as its path, because a file the product has no page for must not be a
  link to nothing (the guide recommends `journal/attachments/`, which has no
  page).
* The row says, in the interface's language, what happens next: running it again
  refreshes those files, and a change to anything else is still a request.

**There is deliberately no per-file 「再产一次」 button.** Running a plugin again
*is* producing again — that is what `ADR-0140`'s create and `ADR-0150`'s refresh
amount to — and the row already has 运行. A second button that did the same thing
would be a dead affordance, and a button promising *the same file again* would be
worse than that: the run record does not keep the **input** the first run had, so
nothing here could honestly promise the same output. A board that names its
producer is the case where "produce it again" has an input worth repeating, and
`ADR-0141` already puts the button there.

## Consequences

* **Measured end to end** (`scripts/plugin-produced-probe.mjs`, packaged
  application, `examples/word-count` with the `save` configuration that makes it
  produce):

```
按下运行之后，journal/attachments/字数.md 出现在工作区里，也被记在 produced.json 里。
同一屏、没有刷新，那一行写着：它产出过的文件（1）
  journal/attachments/字数.md
```

  and **before** the run the row says nothing about produced files.
* **Falsifiable, measured and reverted**: removing the one line that reads the
  memory again after a run makes the probe time out waiting for
  「它产出过的文件（1）」 — the list would only appear after reopening the section.
  The line was restored and the probe passed again.
* Web tests **2311** (+2): a row with two produced files shows both, links the
  one that is a note and prints the one that is not; a plugin that produced
  nothing shows no such line at all.
* `check:probes` is at **53 probes**, each with its row in
  `docs/guides/ui-probes.md`.

## Named, not hidden

* **The list is a memory, not an inventory.** `ADR-0150`'s memory is a union that
  never forgets: a file the user deleted by hand stays listed. The heading says
  「它产出过的文件」 — past tense, a record of what was written — and the next run
  may create that path again (`ADR-0140` refuses only paths that exist).
* **Renames are not followed.** A produced note that was renamed later leaves the
  old path in the list, and its link leads to a note that is not there. Tracking
  a rename is a decision about how long ownership lasts, and nothing has asked
  for it.
* **No content preview.** The application shows the path; it does not open
  arbitrary produced files, because a `.md` in `journal/attachments/` is not
  something this product has decided to be a viewer for.
* **Only the settings.** The board that names its producer (`ADR-0141`) already
  shows that run's answer; this record does not add a second list there.

## Alternatives considered

* **A per-file 「再产一次」 button.** Rejected above: it duplicates 运行, and it
  cannot honestly reproduce a run whose input the run record does not keep.
* **Show produced files on the file browser or the timeline.** Rejected: the
  question "what did this plugin make" is about the plugin, and the plugin's
  other facts — permissions, triggers, runs — are all in that row.
* **Write the file's contents inline.** Rejected: the product has no viewer for
  arbitrary workspace files, and adding one here would be inventing one in a
  settings dialog.
* **Let the user "forget" a produced path.** Rejected for now: forgetting is what
  would make the application refuse to refresh a file it owns, and nothing has
  asked for that power over somebody's files.

## Compliance

* `apps/web/src/features/plugins/components/PluginsSection.tsx` (the list, the
  re-read after a run, the note link), `PluginsSection.test.tsx` (two tests).
* `scripts/plugin-produced-probe.mjs`, `docs/guides/ui-probes.md`.
* `docs/product/zh-cn/backlog.md` (`C1`), `docs/architecture/module-map.md`
  (the plugin row), `docs/product/zh-cn/features/F-DP-003.md`.
* `pnpm verify` stays the gate.
