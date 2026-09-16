# ADR-0238: A Published Address Cannot Walk Out of the Workspace

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the second audit of the trust boundary,
  after `ADR-0237` found the first hole in it: what else can a caller write into
  an address the workspace published?)
* **Scope**: `apps/api/src/server.test.ts` (a route-level traversal test);
  `apps/api/src/share/page.ts` (the guard it holds), `apps/api/src/server.ts`
  (the route pattern it runs through); `ADR-0050` (published pages), `ADR-0066`
  (indexable pages)

## Context

A published note is reached by an address the workspace hands out:
`/share/<token>/<slug>`, with pictures under `/share/<token>/asset/<path>`. The
route pattern for the second one is `asset/.+`, so **the routing layer accepts
anything** — what refuses a path that leaves the workspace is the handler
(`isWorkspacePath`: no leading slash, no backslash, no NUL, no empty, `.` or
`..` segment).

That check had unit tests (`share/page.test.ts` covers `../notes/reading.org`,
`/etc/passwd`, `journal/../../secret` and the empty path) and **nothing at the
route level**, where the raw URL is matched by a regular expression before the
handler sees it. Measured end to end, against the real service with
`--path-as-is` so the client does not tidy the path first:

| Request | Answer |
| :--- | :--- |
| the published note | 200 |
| another note of the same workspace, by slug | 404 |
| `/asset/../notes/公开.org` (a file that exists) | 404 |
| `/asset/../notes/秘密.org` (a file the workspace has, the note does not publish) | 404 |
| `/asset/%2e%2e/notes/秘密.org` | 404 |
| `/asset//etc/hosts` | 404 |
| `/asset/notes/公开.org` (the control) | **200** |

So the boundary holds — and the control is why the table means something: a
route that refused *every* asset would pass the other five rows.

## Decision

### 1. The route level is held by a test

`server.test.ts` gains a case that publishes a note, asks for its picture
(200 — the control), and then asks for five paths that try to leave:
`../outside.org`, `%2e%2e/outside.org`, `../../etc/hosts`, `//etc/hosts` and
`journal/../../outside.org`. Each must be 404.

### 2. The file next door has to exist

The first version of that test wrote the traversal target **inside** the
workspace and expected `../secret.org` to be refused. It passed — for the wrong
reason: `join(workspace, '../secret.org')` is a file beside the workspace that
did not exist, so the answer was 404 whether the guard was there or not.
**Measured**: with the guard's `..` clause removed, that version still passed
(375/375); with the target written next to the workspace, the same mutation
fails by name —

```
✖ a published address cannot walk out of the workspace
  AssertionError: /share/<token>/asset/../outside.org
  200 !== 404
```

That is `ADR-0223`'s lesson again, and it is written down here rather than in a
commit message: **a check is only as strong as the state it starts from.**

## Consequences

* A routing change that loosened the asset pattern can no longer pass the suite
  while the handler's guard is the only thing refusing a path: the test now asks
  through the same door a caller does.
* The API suite is **375 tests, 0 failures**, and the mutation above is the
  evidence that the new one is doing work.

## Named, not hidden

* **Not a claim that the address is unguessable.** The token is the secret
  (`ADR-0050`) and it is 128 bits of hex; this record is about what a *valid*
  address can reach, which is the workspace's own files and no further.
* **Not symlinks.** A path inside the workspace that points outside it through a
  symbolic link is the file system's answer to "where is this file", and a
  workspace is a directory the user owns; `isWorkspacePath` is about the text of
  the address, which is what a caller controls.
* **Not the note route.** A slug is a name, not a path, and the published list is
  what answers for it (`shareForToken`); the traversal question only exists for
  the asset route.

## Alternatives considered

* **Deny the pattern at the router.** Rejected as the primary guard: the router
  matching `asset/.+` and the handler refusing the path is one decision in one
  place, and a second denial in a regular expression is a second place for it to
  be wrong.
* **Decode the path before checking it.** Rejected: the check runs on what
  arrives, and a `%2e%2e` that reaches the file system as a literal directory
  name resolves to nothing (measured: 404) — decoding first would *create* the
  traversal rather than prevent it.
* **Trust the unit tests.** Rejected: they call the handler directly, which is
  exactly the layer the route adds the raw URL in front of.

## Compliance

* `apps/api/src/server.test.ts` — the new case, with the control and five refused
  shapes.
* **Falsifiable, measured and reverted**: removing the `..` clause from
  `isWorkspacePath` makes the sharper test fail with the URL and `200 !== 404` in
  the message; restoring it is 375/375.
* `pnpm verify` stays the gate.
