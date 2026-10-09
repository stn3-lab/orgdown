# ADR-0256: One Workspace File Name Has One Home

* **Status**: Accepted
* **Date**: 2026-10-09
* **Deciders**: OrgDown maintainers (found by reading the clip door's two halves
  side by side during the audit)
* **Scope**: `apps/api/src/capture/clip.ts`,
  `apps/web/src/features/quick-capture/model/clip-bookmarklet.ts`,
  `packages/orgdown-core` (`workspace/clip.ts`); `ADR-0249`/`ADR-0250` (the
  feature), `ADR-0002` (a fact belongs in a file)

## Context

The clip door (`ADR-0249`, `ADR-0250`) has two halves that have to agree about
**one file**:

* the application writes the token into it through the storage port, when
  somebody presses 「生成剪藏书签」;
* the bridge reads it off disk to decide whether a request coming from somebody
  else's page may come in.

Each half named the path for itself:

```
apps/api/src/capture/clip.ts:29           export const CLIP_TOKEN_FILE = '.orgdown/clip-token';
apps/web/.../model/clip-bookmarklet.ts:17 export const CLIP_TOKEN_FILE = '.orgdown/clip-token';
```

Two literals, two packages, one promise. Renaming the file in one of them would
leave a door that is written by one half and locked against the other — and the
failure would look like "the bookmarklet stopped working", not like a rename.

The name has an obvious home already: `@orgdown/orgdown-core` owns the other
workspace-adjacent names (`SETTINGS_FILE`, `ACTIVITY_DIRECTORY`,
`TEMPLATE_DIRECTORY`, `SNAPSHOT_DIRECTORY`), and **both** packages depend on it.

## Decision

The name moves to `packages/orgdown-core/src/workspace/clip.ts` and is exported
from the package. Both halves import it and re-export it, so their own callers
(`ClipSection.tsx`, its test) are unchanged.

Nothing else moves: the token's entropy and generation stay where they are, the
route's behaviour is untouched, and no other `.orgdown/…` literal is touched by
this record.

## Consequences

* Renaming the file now changes both halves or neither. The api's clip tests and
  the web's `ClipSection` tests read the same constant, so they follow a rename
  instead of contradicting it.
* One small module, two lines of import, no behaviour: the diff is the whole
  change.

## Named, not hidden

* **Nothing enforces this in general.** A new `.orgdown/…` path typed into two
  packages is still possible; what this record fixes is the one place the audit
  found, and the precedent (a shared constant in the package both sides already
  depend on) is what the next one should follow. The only closed vocabularies
  this repository *does* enforce are the plugin contract's (`ADR-0192`).
* **The string still lives in one place, not zero.** A reader looking for
  `clip-token` in the bridge finds an import; the literal is in core.
* **This is one of the audit's two small finds.** The other — `E12`'s heading
  said `⛔ / 🔵` while its body said sharing had shipped — needed no record: a
  register row that disagrees with itself is fixed where it stands (`F4`'s rule
  is exactly "change this row and the document it points at").
* **It does not audit the other `.orgdown/` names.** Whether any other path is
  spelled out in two places was not measured.

## Alternatives considered

* **Leave the two literals and add a lint rule for repeated string literals
  across packages.** Rejected: this repository has no such rule, and a rule that
  flags every repeated string would need an allow-list longer than the problem —
  one shared constant is the cheaper answer, and it is the one the codebase
  already uses for the neighbouring names.
* **Put it in `@orgdown/plugin-sdk`.** Rejected: the token is not part of what a
  plugin sees; that package is the contract with plugins, and putting an
  internal path in it would promise it.
* **Put it in core's `workspace/settings.ts`.** Rejected: that module owns
  `config.json`'s shape, not every file beside the workspace; the neighbours in
  `workspace/` are one file each for exactly this reason.

## Compliance

* `packages/orgdown-core/src/workspace/clip.ts`, `packages/orgdown-core/src/index.ts`,
  `apps/api/src/capture/clip.ts`,
  `apps/web/src/features/quick-capture/model/clip-bookmarklet.ts`.
* `docs/architecture/ADRs/README.md`.
* `pnpm verify` stays the gate (api tests, web tests, type-check).
