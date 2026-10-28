# Development Datasets

A dataset is a **workspace you can start the development server with**: real
Org files, committed to the repository, loaded into a carrier of their own so a
session can be poked at without touching the workspace in your browser or the
folder you granted.

## Starting with one

```bash
pnpm dev:demo
```

That is the same thing as `VITE_WORKSPACE_SEED=demo pnpm dev`; the variable is
what carries the dataset's name, so any other dataset is
`VITE_WORKSPACE_SEED=<name> pnpm dev` rather than another script.

The app then:

1. ignores the granted folder and the real browser database;
2. opens `orgdown-workspace-demo` (a browser database of its own) — or memory when
   there is no IndexedDB;
3. writes the dataset into it **once**, and remembers that it did;
4. shows the dataset's name in the rail's foot, beside 设置, with a **重置**
   button.

That row is **the session's, not the page's** (`ADR-0267`). It used to be a strip
at the head of the content column (`ADR-0162`), where it pushed every page's first
record down and made the demo read as a debug build. It now sits with the other
window-level facts — the clock, the chat, appearance and settings — and never
covers a control. On a phone the rail is a drawer, so the row is closed with it;
`重置演示数据` stays in the command palette.

The demo's dates are moved when it is seeded, so its newest journal day is
today: a demo of "a week somebody actually had" is not one that ended weeks ago.
The committed files keep their own dates, because the same folder is opened by
hand and by the VS Code extension (`ADR-0267`). Tasks fall due on that moved day
— the day's three-item entry, the repeating review task and an open checkbox or
two — so a session that opens the demo shows the agenda reminder and has items in
我的一天; without them the day's list reads as empty on the day the demo is
supposed to be about.

Leaving the variable unset is the normal mode: the app resolves your workspace
exactly as it always did (`ADR-0002`).

A dataset is also what a **browser probe** runs against
(`node scripts/ui-probe.mjs <probe.mjs> --seed demo`), which is how a screen is
checked for the things a test cannot see: `docs/guides/ui-probes.md`.

## What a dataset is

The shipped dataset lives at `packages/orgdown-fixtures/workspaces/demo/` — in the
shared fixture package, because the same workspace is what the VS Code extension
opens (`ADR-0031`) — and is nothing but a workspace:

```
journal/2026/2026-05-04.org … 2026-09-14.org   twenty weekly buckets, May to September
notes/周回顾.org                  the weekly review, its checklist and its links
notes/间隔重复.org                a method note with a table, code and a repeating task
notes/技术调研.org               a note that holds references and names its output
notes/技术调研报告.org            the output that note is for, with a section citing a reference
notes/缓存迁移.org …              a project note, its output, and the on-call log
notes/每日启动.org …              the routines, the inbox, sleep, reading, ideas
notes/关于我.org                  a hub note that points at most of the others
```

The workspace is written as **one person's week, twenty times over**: a backend
developer with ADHD who is migrating a cache layer, carrying an on-call week,
keeping a reading list, and using files as the external part of their working
memory. That is a deliberate choice rather than decoration — the screens that
were hardest to judge from a unit test are the ones that need a history:

* **the timeline** needs days that are actually different, not seven copies of a
  review entry;
* **Review → Discover** needs twenty weeks of journal days for the heatmap, a
  streak ending today, and clocks inside the last seven days;
* **Review → Organise** needs old entries that nothing came of, and one note that
  asked to be looked at again (`#+REVIEW:`);
* **Tasks** needs a task due today, an overdue one, a `[#A]`, a `WAIT`, nested
  steps, and recorded time;
* **the canvas** needs a note with references and an output note that links back.

Two pairs form note canvases (`ADR-0132`, `ADR-0262`): 技术调研 owns the
references shown on its canvas and `#+OUTPUT: 技术调研报告` names the note it is for;
缓存迁移 does the same for 缓存迁移方案. Opening
`/notes/技术调研?view=canvas` in the seeded workspace is how a screen that used to
need a hand-built fixture is now one the dataset ships.

The newest committed day is still **2026-09-14**, and the date shift is anchored
to it (`relative-dates.ts`). Add history *before* it — another weekly bucket, more
entries in an existing week — and the whole workspace moves together. Adding a
bucket *after* it re-anchors every date in the dataset, including the task that is
supposed to fall due on the seeded day.

Because it is a workspace, it is also a test fixture you can open in Emacs, and
the loader reads it as text rather than as a fixture object — a dataset written
as an object would drift away from the thing the app actually parses.

## Rules that keep it honest

* **A dataset is a starting point, not a template.** The seeding runs once per
  carrier (a marker file in `.orgdown/seed.json` records it), so editing during a
  session sticks. Only 重置 — an explicit act — puts it back, and that is the
  only path that discards anything.
* **Never the user's workspace.** The dataset path is checked before the folder
  and before the real database. In a production build that path is unreachable —
  the dataset is behind a dynamic import that only the seeded branch reaches, and
  the branch itself folds away because `import.meta.env.DEV` is `false` — so a
  shipped bundle cannot open somebody's workspace as a demo. The dataset is still
  emitted as a separate chunk (~2 KB gzipped) because a build cannot always prove
  a branch is dead; a production run never requests it.
* **The dataset must parse.** `dataset.test.ts` reads every file with the same
  parsers the app uses, and asserts that every `orgdown://` reference in the
  dataset points at a document the dataset contains. A fixture that parses to
  nothing looks like a broken feature rather than a broken fixture, and a typo
  in a demo link would show up as a dangling reference on the page.

## Adding a dataset

1. Put the files under `packages/orgdown-fixtures/workspaces/<name>/`, as ordinary
   workspace files
   (`journal/…`, `notes/…`).
2. Start with `VITE_WORKSPACE_SEED=<name> pnpm dev`.

More than one dataset is the reason the name is in the variable rather than a
boolean: a second workspace (a minimal `empty` one for testing the first-run
experience, say) is then a folder and a variable, not a branch in the code.

## The second dataset: the corpus, as notes

The corpus and the demo are deliberately different things (`ADR-0031`): the demo
has to look like a week somebody actually had, and a week somebody actually had
does not contain a headline with no space after the stars. But the corpus is also
the only place where the awkward syntax of Org is written down, and a test can
only say that the highlighter *survived* a fragment — not whether it read well.

So the corpus gets a dataset too, generated rather than authored, from the same
single source:

```bash
pnpm dev:corpus        # the same as VITE_WORKSPACE_SEED=corpus pnpm dev
```

Every case in `packages/orgdown-fixtures/corpus/` becomes a note. The file names
are flattened (`F01-headlines/01-headlines.org` →
`notes/F01-headlines-01-headlines.org`) because a note is a file in `notes/` and
not a tree, and the dataset carries one journal entry saying what the workspace
is and which three cases to open first.

It is *generated* because the corpus is: `scripts/port-fixtures.mjs` is the only
thing that writes into `corpus/`, and a hand-written file added there would be
thrown away by the next port. The dataset reads the directory through Vite's own
`import.meta.glob`, so there is one copy of every fixture and nothing to keep in
step.

Two things this is for:

* **looking at syntax**: `F14-inline-markup`, `F17-inline-latex`,
  `F18-tables` and `IT02-malformed-syntax` are the ones worth opening when
  touching the editor's highlighting or folding;
* **a probe that needs strange text**: `node scripts/ui-probe.mjs <probe> --seed
  corpus` opens 349 notes of it without touching any workspace of yours.

Its own test (`corpus-dataset.test.ts`) holds it to the same rule as the demo —
every file has to read as a note, every name unique, every link pointing at
something the dataset contains — rather than the demo's rule about realism.

## The third dataset: nothing at all

The demo and the corpus are both workspaces somebody has written in, and so is
every probe's `/tmp` workspace. The state a **new user** meets — no files at all —
had therefore never been looked at, and it was reached by deleting the carrier by
hand (`F5`). It is a dataset now:

```bash
pnpm dev:empty         # the same as VITE_WORKSPACE_SEED=empty pnpm dev
```

Two ways to see it, and they are not the same thing:

* **`--seed empty`** writes the seed marker and nothing else, so the strip says
  which workspace is on screen and the reset button has something to reset;
* **no seed at all** is the true first visit — the app's own carrier, empty —
  which is what `scripts/first-visit-probe.mjs` runs against. Every probe that
  seeds a dataset is measuring a workspace with writing in it; this one is
  measuring the one without.

Looking at it found two sentences that were only true of a filled workspace (the
review page told a brand-new user that every one of their zero records had a
home), which is why the probe is in the repository rather than a habit
(`ADR-0181`).

## Why this earns its place

Building the first dataset found two real defects in an afternoon: references to
notes whose titles are not in Latin letters were not recognised at all, and the
waterfall, notes list, task view and statistics did not follow the workspace's
change counter — so an edit made in another program reached the sidebar's counts
and nothing else. Neither is visible in a unit test; both are obvious the moment
you write a workspace that looks like somebody's.
