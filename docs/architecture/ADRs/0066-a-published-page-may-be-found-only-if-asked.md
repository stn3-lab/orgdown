# ADR-0066: A Published Page May Be Found Only If Asked

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/api` (`share/shares.ts`, `share/page.ts`, `server.ts`), `apps/web`
  (`shared/api/share-bridge.ts`, `features/note-sharing/components/ShareNoteDialog.tsx`);
  `F-OI-004` (`AC11`); `ADR-0005` (the security baseline), `ADR-0050` (one switch for what the
  network may read)

## Context

`ADR-0005` stated the rule for a published page: the address **is** the secret, so the page is
served with `X-Robots-Tag: noindex, nofollow`. `F-OI-004` AC11 asks for the *choice*, and the ADR
said where the choice would have to live: "off is the answer until there is a screen to ask on".

This is that screen. It matters because the two questions behind it are different and easy to
conflate:

* **reachability** — who can open the address (`ADR-0050`: this machine, or the local network);
* **indexability** — whether a crawler that finds the address may put it in a search result.

A page can be reachable on the LAN and still not indexed, and a page somebody wants the world to
find is still private to whoever does not have the address. One switch cannot answer both.

## Decision

### 1. Off, per page, unless the publisher says otherwise

`Share` gains `indexable`, defaulting to `false` when a note is published and when a share file
(or an entry in one) predates the field. A file somebody edited by hand cannot turn it on by
accident, which is the same discipline every other settings file follows.

The value is the *publisher's*, per page: one note offered to a search engine says nothing about the
next one, and "I published this" is not "I published this for everybody".

### 2. The header carries the answer, and only the page's own files follow it

`renderSharedNote` and `readSharedAsset` serve `X-Robots-Tag: index, follow` when the share asked
for it, and `noindex, nofollow` otherwise. Nothing else changes: `Cache-Control: no-store` stays,
because it is not about crawlers — a cached page that outlived a revocation would be a page that
will not go away.

An attachment follows the share it belongs to. A page allowed to be found whose picture is not is a
page that half exists in a search result.

### 3. The switch says what turning it off cannot do

The dialog's text is the honest part of the feature: 「默认不允许：地址本身就是秘密，被收录等于它
已经被花掉了。关掉只会请对方删除，已经抓走的那一份能不能忘掉，不由我们决定。」

We can ask a crawler to drop a page. We cannot make a third party forget it, and a product that
implied otherwise would be lying at exactly the moment the user is deciding what to trust us with.

## Consequences

* AC11 is met: a publisher can choose, and the default is the one that keeps the promise the rest
  of the sharing feature makes.
* Revoking a share now has a second, softer edge: the page stops being served, but a copy that a
  search engine already took may keep answering for a while. The dialog says so.
* The state the application reads (`/share/links`) reports `indexable`, so the switch shows what is
  true rather than what was last clicked.
* `ADR-0005` §4's note ("off is the answer until there is a screen to ask on") is now history; the
  ADR is updated to point here.

## Alternatives considered

* **A workspace-wide switch.** Cheaper to build, and it makes one public page turn every future
  publication public — the wrong unit for a decision about a secret.
* **On by default, with a warning.** Turns the exception into the rule; the address is a secret, and
  a secret that search engines know is not one.
* **Nothing, and a documented `X-Robots-Tag` edit by hand.** That is where AC11 has been: a feature
  request nobody could act on without editing a JSON file the application owns.
* **A `robots.txt` on the service.** The page is reached by a per-note token under a path the
  service does not enumerate, and a file listing tokens would be a file listing secrets; the header
  is per page and says the same thing without publishing anything.

## Compliance

* `apps/api/src/share/page.test.ts` — a page published without the option is served `noindex,
  nofollow`; after `updateNoteShare({ indexable: true })` it is `index, follow`; `Cache-Control`
  is unchanged; an attachment of an indexable page is indexable too.
* `apps/api/src/share/shares.test.ts` — publishing leaves it `false`, updating it round-trips, and a
  share file written before the field existed reads as `false`.
* `apps/api/src/server.test.ts` — `POST /share/publish` answers with the link's `indexable`, so the
  application can show the truth.
* `apps/web/src/features/note-sharing/components/ShareNoteDialog.test.tsx` — the switch starts
  unchecked, asks the service for `{ indexable: true }`, and adopts the state that comes back.
* `pnpm verify` — the whole gate.
