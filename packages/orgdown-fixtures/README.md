# `@orgdown/orgdown-fixtures`

The Org files both shapes of OrgDown are measured against: the application and
the VS Code extension are two ways into the same plain-text workspace, so they
read the same material. The decision is `ADR-0031`; this is what is in the box
and how to use it.

## Two layers

| Directory | What it is | Read by |
| :--- | :--- | :--- |
| `corpus/` | **Inputs to parse.** One file per case: a fragment of Org that pins down one piece of syntax, awkward cases included on purpose. | the parser, highlighting and export tests |
| `workspaces/` | **A place to open.** A whole workspace — buckets, notes, settings — laid out the way `ADR-0007` describes. | `pnpm dev:demo`, and anyone who wants to look at either shape inside a realistic workspace |

They are not interchangeable, which is why there is no "one set": a fragment is
valuable for being strange, and a workspace is valuable for being consistent.

## Using it

```ts
import { readCorpusCases, workspacePath } from '@orgdown/orgdown-fixtures';

const cases = await readCorpusCases();        // { path, suite, text }[]
const demo = workspacePath('demo');           // absolute path to a workspace
```

The module reads from disk, so it is for tests, scripts and the development
server. The browser bundle never imports it: the demo dataset is inlined by
Vite's own `import.meta.glob` from the same files.

## The corpus is generated

`corpus/` is written by one command, and nothing else writes it:

```bash
node scripts/port-fixtures.mjs [path-to-orgdown-vscode-checkout]
```

The port unescapes the fixture text (inside the source suites a leading comma
protects a line that would end the block) and splits it into one file per case.
`corpus/INDEX.md` records the source repository, the commit the port came from
and every case it produced; the GNU Org manual and guide are deliberately **not**
ported, because they are third-party text under the GFDL and this corpus is
redistributed under this repository's license.

## Why not a fixtures repository of its own

The extension owns the raw suites today; this package owns the ported corpus and
the workspace, and the port is the sharing mechanism. A third repository was
considered and refused: a submodule hands over a repository rather than a
directory, and what both shapes need is one authoritative *consumed* copy, which
the port already produces with the commit it read written down. It becomes worth
its cost when a third consumer appears or the corpus has to reach people who have
neither checkout — the reasoning and the trigger are in `ADR-0031` §4.
