# ADR-0215: A `mailto:` Typed as Itself Is a Link Too

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the boundary `ADR-0211` recorded in its own
  "Named, not hidden": "only `http://` and `https://` … this application's own
  link handling already understands `mailto:` — reading it as a bare link is a
  smaller step, and it is not taken here")
* **Scope**: `packages/orgdown-core/src/org/inline.ts` (`bare-link` pattern,
  `parseBareLink`), `inline.test.ts`, `OrgText.test.tsx`,
  `scripts/bare-link-probe.mjs`; `ADR-0211` (a typed URL is a link)

## Context

`ADR-0211` made a URL typed into a sentence pressable, and named what it left
out: Org's plain links also include `mailto:`, `ftp:`, `news:`, `shell:` and two
Emacs-specific schemes, and this application's own link handling already
understands one of them — `mailto:`. What it did not do was **recognise one
typed as itself**: `mailto:me@example.com` in a sentence stayed words, while
`[[mailto:me@example.com]]` was a link.

## Decision

### 1. The scheme list is the application's, not Org's

`parseBareLink` and the `bare-link` pattern now accept `mailto:` as well as
`http://` and `https://`. Those three are exactly the schemes this application
can act on (`classifyLink`'s list, the same one the renderers allow), so a typed
address becomes a link precisely when pressing it does something.

The rest of Org's list stays text: `ftp:`, `news:`, `shell:`, `help:` and
`elisp:` are not schemes this application opens, and a link nobody can follow is
worse than the words (`ADR-0211`'s own rule about `file:` targets Word cannot
open).

### 2. Nothing else changes

The trimming rule, the "the token ends where the address ends" rule, the reading
surface's `<a>` and the exporters are the ones `ADR-0211` built; one alternative
in the pattern is the whole change. A `mailto:` is an external link, so the
reading surface gives it `target="_blank"` like any other — the mail program is
the browser's or the desktop's business, not this application's.

## Consequences

* An address somebody types the way they think of it works, in the reading
  surface and in every export that can carry a link.
* The set of schemes is now written in one comparison instead of two, which is
  what makes the next one cheap to add if a caller ever needs it.

### Named, not hidden

* **A bare address without a scheme stays words.** `me@example.com` is not
  linkified, and neither is Org's: its plain-link pattern requires a scheme, and
  guessing that an `@` in prose means mail would turn nicknames and prices into
  links.
* **`mailto:` is not a URL for a page.** A published page or an EPUB gets the
  same treatment as any other `mailto:` link — which it already had when written
  as `[[mailto:…]]`.
* **No new permission.** Nothing is fetched; a `mailto:` is handed to whatever
  the reader's machine uses for mail when they press it, exactly as a written one
  is.

## Alternatives considered

* **Follow Org's whole list** (`ftp:`, `news:`, `shell:`, `help:`, `elisp:`).
  Rejected: this application can act on three schemes, and linking the rest
  produces links that do nothing — the defect `ADR-0208` and `ADR-0211` both
  refused in other shapes.
* **Linkify a bare address** (`me@example.com`). Rejected: Org does not, and the
  pattern that would guess it also catches prose.
* **Leave `mailto:` to the written form only.** Rejected: it is the same
  inconsistency `ADR-0211` fixed for `https://`, one scheme smaller, and the fix
  is one word in a regular expression.

## Compliance

* `packages/orgdown-core/src/org/inline.test.ts` — `mailto:` parses as a bare
  link and tokenises as one; `ftp://…` is still refused (**taking `mailto:` out
  of the pattern fails this**).
* `apps/web/src/shared/components/OrgText.test.tsx` — the reading surface renders
  it as a link with that `href`, and the sentence around it keeps its comma and
  its words.
* `node scripts/ui-probe.mjs scripts/bare-link-probe.mjs --seed demo` — the real
  application, in the same entry that already checks an `https://` in a sentence:
  the `mailto:` is a link with that `href`, checked by reading it rather than by
  pressing it, because pressing one hands the address to a mail program a probe
  cannot watch.
* `pnpm verify` — the whole gate, which packages and checks the application.
