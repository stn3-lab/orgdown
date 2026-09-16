# ADR-0126: A Cluster Is a Name the Workspace Already Uses

* **Status**: Accepted, **superseded in part**: §1's framing ("a cluster is a name") is
  superseded by [ADR-0127](0127-a-cluster-is-a-workbench-for-one-output.md) — a cluster is a
  workbench for one output, and a name **finds** its candidates rather than defining it. The
  gathering rule (§1's table), the `cluster:` field and the name page stand.
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/clusters/**`, `pages/ClusterPage.tsx`, `app/AppRouter.tsx`,
  `features/insights/components/TagVocabulary.tsx`); `packages/orgdown-index` (`src/query.ts`,
  the `link:` filter); `F-OE-013` (US-OE-013.1–.6), `F-OE-010` (tags), `F-OE-014` (queries),
  `F-OE-009` (the link graph); `ADR-0002` (the text is the truth), `ADR-0004` (the folder is the
  unit of sync), `ADR-0049` (a document's path), `ADR-0083` (a note is reached by its name)

## Context

`F-OE-013` is cited by 26 other features — the second-highest in-degree in the module map, whose
own note calls it "the outermost container; almost everything is scoped by it" — and nothing of
it exists. The module map's row also named a `features/workspaces/` directory that was never
created; the honest state was *one workspace = the folder you opened*, and nothing else.

Asking why produced four answers, and they are the reason no work was ever scheduled:

1. **It is not one feature.** Its nine stories describe four different mechanisms: several
   clusters owning one note (tags or links), a file *becoming* a container (metadata plus its own
   views), a scope for permissions and sharing (which is `F-DP-008`/`F-CS-003`), and per-cluster
   context metadata on the shared note (a relation with properties).
2. **Nobody had decided what a cluster is in the text.** `ADR-0002` requires the text to carry
   it, and `ADR-0004` already spends the folder on sync.
3. **The product model never mentioned it** — `docs/product/zh-cn/product-model.md` and
   `docs/design/` contain the word zero times while the PRD and a dozen feature documents cite
   it. It lived in cross-references, not in a decision.
4. **Nothing was ever blocked by it**, because every feature that depends on it is unbuilt too.

Two measurements settle the question of a carrier, and both are in our own code:

* `noteSlug` turns `/` into `-` and `parseNotePath` **refuses a path with a directory in it**
  (`packages/orgdown-core/src/notes/paths.ts`). **A note cannot be in a folder.** So "the folder
  this note is in" is not a cluster carrier for notes, and never can be without reversing the
  rule that a note's name is its identity (`ADR-0083`);
* the two mechanisms that already name a group of documents are the **tag namespace** (`#项目A`,
  `#工作/项目A`, `F-OE-010`) and the **link graph** (a note others point at, `F-OE-009`).

## Decision

### 1. A cluster is a name, and its members are derived

A cluster has a name — `项目A`, `工作/项目A` — and **no record of its own**: no file, no
directory, no entry in the configuration. Its members are the documents that name it, asked for
every time the page is drawn (`ADR-0002`):

| Membership | The question | Where it comes from |
| :--- | :--- | :--- |
| 带这个标签 | `tag:<name>` | `F-OE-010`. `tag:` matches the namespace **and** everything written under it |
| 指到这篇笔记 | `link:<name>` | `F-OE-009`. What points at the note with that name |
| both | both queries | One row that says so, never two rows |

### 2. A file becomes a cluster by being named, not by being converted

`US-OE-013.3` and `.5` ask for an imperceptible upgrade: no "convert to cluster" act. This model
has none — a note becomes a cluster the moment something else carries its tag or points at it,
which is an act the user was already performing for its own sake. The note itself is the
cluster's own document, looked up by the **last segment** of the name (`工作/项目A` → the note
named `项目A`), because a note's name cannot contain a slash.

### 3. The cluster's page is a place, and it is where the views collect

`/clusters?key=<name>` shows the name, the two questions that found its members, its notes, its
entries and — for `US-OE-013.6` — the **saved views whose query mentions the name** (`F-OE-014`).
A view is a query with a name, so "this cluster remembers how it is read" needs no new record:
the views exist, and the page collects them.

### 4. The way in is the vocabulary, because that is where names live

The insights page's tag vocabulary gains 「打开这个簇」 on each row. The rows already list every
name the workspace uses, with counts; a second list of clusters elsewhere would be a second
answer to the same question.

### 5. What this record does not decide

* **Per-cluster context metadata** (`US-OE-013.9`: the same note with a different state in two
  clusters) is a property *on a relation* — a link with a drawer — and it is its own decision.
* **Sharing and permissions** (`US-OE-013.7`) belong to `F-DP-008`/`F-CS-003`, which do not exist.
* **Cluster templates** (`US-OE-013.8`) are `F-OE-011`'s templates applied to a name, and they
  want the same answer first.
* **Folders as clusters** are out while notes are flat (see Context); a *journal* bucket is a
  layout, not a cluster.

## Consequences

* The name is enough. A workspace that never thinks about clusters already has them: every
  namespaced tag and every note others link to is one, and the page is reachable by URL
  (`/clusters?key=工作/项目A`), from the vocabulary, and by any link the user writes.
* **Multi-membership is free and needs no feature** (`US-OE-013.2`): a note carrying two tags is
  in two clusters, and the two pages both show it — the thing that made this hard in other
  products (a container that owns its members) does not exist here by construction.
* The first surface to ask the query engine `link:` about a name with a capital in it found a
  **real defect**: `link:` was the only filter comparing case-sensitively, so `link:项目A`
  matched nothing while `tag:项目A` — the same name — matched. Fixed in
  `packages/orgdown-index/src/query.ts`, with a test.
* A cluster page with no members is almost always a typo, so it says which reading it is: it
  prints the two questions it asked and how a document joins.
* The dependent features get their prerequisite without a store: `F-IA-002`'s per-project rules
  and `F-TPM-007`'s per-project report have a *name* to be about, and `F-OE-014` can grow a
  `cluster:` filter later without changing the model.

## Alternatives considered

* **A container record** (a `clusters/` directory of manifests, a table, a config list).
  Rejected: it would be a second source of truth for something the text already says, and it
  would need a migration act for every cluster a user already has by accident.
* **The folder as the carrier.** Rejected on evidence: a note cannot be in one (`parseNotePath`),
  and `ADR-0004` already spends folders on sync. A cluster that only journal buckets could have
  would be a cluster of nothing.
* **A new `#+CLUSTER:` keyword** to declare membership. Rejected for now: it makes belonging an
  act the user has to learn, which is the conversion step `US-OE-013.3` asks us not to require.
  If a declared cluster is ever needed (for permissions, say), it is a keyword on the cluster's
  own note, not on every member.
* **A `cluster:` query field first**, before the page. Rejected: `tag:` and `link:` already ask
  the question; what was missing was a place to look at the answer. A filter nobody needs yet is
  vocabulary before use.
* **Guessing clusters from every namespace with two members**, and listing them in the rail.
  Rejected for now: which namespaces are clusters is the user's judgement, and a rail that
  guesses labels a facet as a project. The vocabulary lists the names with their counts, and the
  page is one click from any of them.

## Compliance

* `apps/web/src/features/clusters/model/cluster.test.ts` — a name is read the way a note spells
  it (`#工作/项目A`), what is not a name is refused, the two queries are the tag and the link, a
  document that belongs both ways is one row, the order does not depend on which query answered
  first, and the views that mention the name are the cluster's.
* `apps/web/src/pages/ClusterPage.test.tsx` — a seeded workspace where one name is carried by a
  tag, by a reference and by the note itself: the page shows the name, both queries, the tagged
  note, the note that only points at it (marked 指到这篇笔记) and the entry; a name nobody used
  says so; a page with no name says how names are written.
* `packages/orgdown-index/src/query.test.ts` — `link:项目A` finds what points at `note:项目A`
  whatever case it was written in, and a name nobody points at still matches nobody.
* `pnpm verify` — the whole gate.
