# ADR-0082: The Vocabulary Is a Tree

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-index` (`src/tags.ts`, `src/index.ts`);
  `apps/web` (`features/insights/{model/insights.ts, components/TagVocabulary.tsx}`,
  `pages/InsightsPage.tsx`); `F-OE-010`, `F-OE-014`; `ADR-0069` (an outline is a tree in a
  pane — the same drawing rule), `ADR-0017` (merging a tag is a rename with a target),
  `ADR-0016` (renaming rewrites every file as one action); `docs/design-system.md` §2/§7;
  R49 (VS Code's tree indentation and indent guides), R50 (Obsidian's navigation-item and
  indentation-guide variables)

## Context

Tags have been hierarchical since `F-OE-010`: `#读书/技术` and `#读书/方法` are namespaces, the
filter understands a prefix (`tag:读书` matches both, `读书笔记` no), renaming and merging work on
paths, and the vocabulary has been *counted* correctly for as long as it has existed.

What the vocabulary was **not** is navigable. The insights page listed tags flat — `#读书/技术`,
`#读书/方法`, `#读书/笔记` — each row repeating the namespace it belonged to, sorted by its own
count. `F-OE-010` named the gap: 层级词的**树形浏览/折叠**（现在词表按完整路径平铺）.

A flat list of paths fails in the same two ways the outline did before `ADR-0069`:

* **the prefix is repetition, not information.** Three rows that begin `读书/` make a reader
  decode the same word three times to learn one fact;
* **the number on a namespace row was wrong.** A tag that was only ever used as a namespace has
  no count of its own, and a tag that was used both ways had one that ignored everything written
  under it — while the *filter* a user gets by clicking it finds all of it.

## Decision

### 1. The vocabulary is built as a tree in the index

`buildTagTree(summaries)` in `packages/orgdown-index` turns the counted vocabulary into nodes:

```ts
interface TagNode {
  readonly name: string;    // 读书/技术 — the whole path, which is the address
  readonly segment: string; // 技术 — what a row shows, because the parent already said the rest
  readonly own: number;     // entries carrying exactly this tag
  readonly total: number;   // entries carrying this tag, or anything written under it
  readonly children: readonly TagNode[];
}
```

**Every segment becomes a row**, including ones nobody wrote: a namespace is how the user grouped
their tags, and hiding it would put `读书/技术` at the top level as though it were a word of its
own. Such a row has `own: 0` and says so in the one number it shows, which is why both numbers
exist rather than one.

Ordering is by `total` and then by name — the rule the flat ranking already uses — so a rebuild of
equal counts does not reshuffle the list. The tree is derived from the same counts the page
already had; nothing new is stored and no file is read twice (`ADR-0002`).

### 2. A row's number is what following it finds

`total` is what a row shows, because `tag:<name>` matches the tag *and* everything under it
(`F-OE-014`). A number that disagreed with the filter would make the page's own links look wrong
the moment they were used — the one thing a count must not do.

`own` is therefore not shown as a number. It exists because the *test* of a tree is that it says
nothing untrue: `读书` with three children and nothing of its own is a different fact from
`读书` written five times, and the model keeps both.

### 3. Rows nest, and start open

The component draws a child as a row inside its parent's row — the drawing rule `ADR-0069`
established for a document's outline, so the two trees in the interface look like the same idea:
a few pixels of indentation, a hairline on the nested list, and a disclosure chevron on every row
that has children.

Rows start **open**. A vocabulary is a map of words the user chose, and a map that hides half of
itself until it is clicked has to be discovered twice. Closing one is remembered for the visit —
it is a gesture within a page, not a workspace setting, and the page is where the vocabulary is
read.

The page still shows `TOP_TAG_LIMIT` top-level tags; that limit now means "eight namespaces",
and everything written under one travels with it. The flat `topTags` ranking stays in the model,
because "what do I use most" is a different question from "how did I group it" and the emerging
themes section asks the first one (`ADR-0071`).

## Consequences

* `#读书/技术` and `#读书/方法` read as two words under one, and the parent's number is the
  number of entries the parent's own link finds.
* Renaming and merging still work from any row — they are the actions the vocabulary page
  already had (`ADR-0016`, `ADR-0017`) — and a namespace row can be renamed or merged like any
  other tag, which is what a user who mis-typed a whole namespace wants.
* `F-OE-010`'s tree-browsing half is done; the other half it named — an agent suggesting a
  hierarchy — is still open.
* A vocabulary with no `/` in it renders exactly as before: one level, one row per tag.
* The insights page no longer imports `OverflowMenu`; the row and its menu moved into one
  component that owns the tree's shape.

## Alternatives considered

* **Keep the flat list and sort by path.** The prefix repeats less often, and it still makes the
  reader count indent-by-eye to find a namespace's size.
* **Show a namespace's own count, not the roll-up.** Honest about the tag and wrong about the
  link beside it.
* **Hide namespace-only tags (own = 0).** The tree would then have no parents at all for the
  commonest shape a hierarchy takes.
* **Collapse everything by default.** A vocabulary exists to be read; hidden rows turn one
  question ("what do I call things?") into two.
* **Persist the closed set in the workspace settings.** A view preference can travel
  (`outlineFolded`), and this one is about one page's list rather than about how documents are
  read: it is remembered for the visit and no further.
* **Build the tree in the page instead of the index.** The vocabulary's shape is a question
  about tags, and the package that counts them is where the rule belongs — with the tests that
  keep the roll-up arithmetic honest.

## Compliance

* `packages/orgdown-index/src/tags.test.ts` — a namespaced tag nests under its namespace; a
  parent's `total` is its own plus its children's while `own` stays what was written; a
  namespace nobody wrote is kept with `own: 0`; names nest as deep as they go; order is by
  `total` then name at every level; a tag without a namespace is a leaf; names that are nothing
  but slashes are ignored.
* `apps/web/src/features/insights/model/insights.test.ts` — the ranking stays flat while the tree
  is carried beside it.
* `apps/web/src/pages/InsightsPage.test.tsx` — a namespace renders as a parent with the number
  its own link finds and a child below it linking to `tag:读书/技术`; closing the namespace keeps
  the parent row and takes the child away, and opening it brings the child back; the flat list's
  original test still passes, which is what shows a vocabulary without namespaces is unchanged.
* Measured in the running application with a probe (`docs/guides/ui-probes.md`, the `demo`
  dataset): an entry written with `#读书/技术` and `#读书/方法` turns the page's list into
  `#方法 6 处`, `#复盘 5 处`, `#读书 5 处` with `#技术 2 处` and `#方法 1 处` nested under it in a
  list 16px in from the parent's edge, each child linking to `?q=tag:读书/技术`; the parent row
  carries the disclosure `收起：#读书`. The parent's 5 is the roll-up the link finds — three
  entries that say `#读书` plus the two namespaced ones.
* `pnpm verify` — the whole gate.
