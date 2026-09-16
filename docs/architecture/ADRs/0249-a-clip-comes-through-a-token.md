# ADR-0249: A Clip Comes Through a Token, and Only a Token

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the half of `A5` that says
  「浏览器扩展剪藏」 was never started: `F-CI-002` US-CI-002.3)
* **Scope**: `apps/api/src/capture/clip.ts` (new), `apps/api/src/server.ts`
  (the route and the one guard exception), `apps/api/src/lan-boundary.test.ts`,
  `apps/web/vite.config.ts`; `ADR-0023` (who the bridge answers), `ADR-0237`
  (the address decides), `ADR-0012` (capture without a window)

## Context

`F-CI-002` US-CI-002.3 asks for clipping: *「通过浏览器扩展或书签工具，轻松地将网页内容
（如文章、选中部分、整个页面或仅书签）剪藏到我的 OrgDown Inbox 中」*. It had never been
started, and the reason is not the writing side — this product has had a capture
endpoint since `ADR-0012` — but the **door**:

* a bookmarklet or an extension runs **inside somebody else's page**, so its
  request carries that page's origin;
* `ADR-0023` refuses exactly that, and it is not being pedantic: the guard exists
  because a page the user has open must not be able to reach their agent or their
  journal. Measured in the suite: `POST /agents/run` from a page with
  `Origin: https://evil.example` is a 403, and nothing is started;
* the network is refused separately, by the **socket's address** (`ADR-0237`), so
  "open a door for pages" must not become "open a door for the phone".

So a clipper needs a deliberate exception, and the whole design is about making
that exception as small as it can be.

## Decision

### 1. One route, one word: `POST /clip`

The body is `{ token, url, title?, text? }` — the page's address, its title, and
the selection when there is one. Everything a page can reach is this route.

### 2. The token is the door, and it lives in the workspace

`.orgdown/clip-token` beside the workspace: a 32-character secret the
**application** writes when the user asks for a bookmarklet, and which a person
can read, replace or delete. Deleting it closes the door, and nothing in this
route can read it back out — a page may *use* a token it was given, never fetch
one.

### 3. The check comes before the body is looked at

A caller without the token learns **nothing** about this route: not whether a
workspace is configured, not whether clipping is set up, not what the limits
are. A wrong token, a missing token, an unreadable file and no token at all are
one sentence:

> 剪藏令牌不对，或者这个工作区还没有设置剪藏。在 OrgDown 的设置 ▸ 剪藏里生成一个书签再试。

The comparison is a comparison of secrets (`timingSafeEqual`, length first)
rather than a truthiness test on a string.

### 4. The network still gets a 403

The guard's exception requires a **loopback peer**, the same way every other
route does; the LAN boundary test reads `server.ts` and now carries a row for
`/clip`, so a route that answers the network without anybody noticing is not a
mistake this repository can make quietly (`ADR-0239`).

### 5. What a clip becomes

One entry, written through the **capture writer the shell already uses**
(`ADR-0012`) — one format, one writer (`ADR-0002`):

```org
** 10:23 [[https://example.com/page][一个页面]]
   选中的那段话
   :PROPERTIES:
   :SOURCE_URL: https://example.com/page
   :CAPTURED_WINDOW: 一个页面
   :END:
```

The **source is visible in the headline**, as an Org link, because a quotation
whose author is invisible is a quotation nobody can check — and the same facts
also travel as properties, where `prop:SOURCE_URL=` can find them. Brackets in a
label would end the link early, so they are dropped from the title and
percent-encoded in the address.

### 6. The answer is readable by the page

This one route sends `Access-Control-Allow-Origin: *`, so a bookmarklet can say
「已经剪藏好了」 instead of going quiet — the token is what decides whether there
is anything to read. The request is a `text/plain` POST, so no preflight is
needed, and a page that has no token still learns nothing but the sentence above.

## Consequences

* **Tested at both levels, and the order is the tested part.**
  `apps/api/src/capture/clip.test.ts` (seven tests) covers: the happy path (an
  entry with the link, the selection and the source), a caller with no token, a
  wrong token or an empty one — **and a deliberately malformed body with it**,
  so an implementation that validated the URL first would fail; a workspace with
  no token file; `javascript:`/`file:` refused; a clip over 20 000 characters
  refused with its own sentence; and the entry text's rules (title or no title,
  a selection as the body, brackets).
* **Tested through the server**: the same request from a page
  (`Origin: https://some-article.example`) is a 403 with a wrong token and a
  200 with the right one, the answer carries `Access-Control-Allow-Origin: *`,
  and the workspace really holds the entry with `:SOURCE_URL:` in it.
* **Tested against the network**: `/clip` is in the LAN boundary table, so a
  request from another machine is a 403 like everything else (`ADR-0239`).
* `apps/api` is at **392 tests**.
* **Measured by hand**, against a bridge started on a fresh workspace with a
  token in it, using `curl` with a page's `Origin` header:

  ```
  $ curl -X POST -H 'Origin: https://some-article.example' -H 'Content-Type: text/plain' \
      -d '{"token":"nope","url":"https://example.com/a"}' http://127.0.0.1:4399/clip
  {"error":"剪藏令牌不对，或者这个工作区还没有设置剪藏。…"} [403]

  $ curl -X POST -H 'Origin: https://some-article.example' -H 'Content-Type: text/plain' \
      -d "{\"token\":\"$TOKEN\",\"url\":\"https://example.com/one\",\"title\":\"一篇文章\",\"text\":\"选中了这一段\"}" \
      http://127.0.0.1:4399/clip
  {"id":"568a8714-…","bucket":"journal/2026/2026-09-14.org","createdAt":"…"} [200]
  ```

  and the bucket those bytes landed in:

  ```org
  * 2026-09-17
  ** 07:41 [[https://example.com/one][一篇文章]]
    :PROPERTIES:
    :SOURCE_URL: https://example.com/one
    :CAPTURED_WINDOW: 一篇文章
    :END:
    选中了这一段
  ```

## Named, not hidden

* **A token in a bookmarklet is a bearer secret.** Anybody who reads the
  bookmarklet — a screenshot, a synced bookmarks bar, a shared browser profile —
  can write clips into that workspace until the token file changes. That is the
  same trade every published-address feature in this product makes, and deleting
  the file is the way out.
* **A page may send anything.** The token says "this caller was handed the
  secret", not "this text is true": a page can send a title, a URL and a
  selection that do not match each other. The alternative would be to fetch the
  page ourselves and clip what *we* found, which is a different feature (and one
  that would put the network back in the writing path).
* **No browser extension.** The PRD allows either ("浏览器扩展或书签工具"); a
  bookmarklet is the one this repository can ship without a store, an account and
  a review queue. An extension could use this same route later.
* **The setup UI is the next step.** Today the token is written by hand; the
  application-side section that generates it, shows the bookmarklet and copies
  it, and the probe that measures the whole loop, are the other half of this
  feature. The route is honest before that lands: it refuses everybody until a
  token exists.
* **20 000 characters**, the same ceiling a capture has — a clip is a paragraph,
  not a book — and only `http(s)` addresses.

## Alternatives considered

* **Let pages through the guard generally.** Rejected: that is `ADR-0023`
  deleted, and the first thing a page would use it for is not clipping.
* **A CORS-open route with no token.** Rejected: every page the user has open
  could write into their journal, which is the failure this design is shaped
  around.
* **The token in the query string** (`/clip?token=…`). Rejected: a URL ends up in
  logs, in a `Referer` when the page navigates, and in the browser's history —
  a body does not.
* **A queue file the application picks up**, instead of writing the entry here.
  Rejected: the bridge already writes captures for the shell through one writer
  (`ADR-0012`); a queue would be a second path to the same file format, and the
  app would need a new polling loop to consume it.
* **A native-messaging extension.** Rejected as the first step: it needs a
  browser-specific manifest and a store listing, and it would still need the
  token idea to decide *which* profile may write.
* **Fetch the page ourselves and clip the article.** Rejected: it puts the
  network into the writing path, and it is a different feature (a reader) from
  "save this page I am looking at".

## Compliance

* `apps/api/src/capture/clip.ts`, `clip.test.ts`; `server.ts` (the route, the
  guard exception, the CORS header), `server.test.ts` (one test),
  `lan-boundary.test.ts` (one row); `apps/web/vite.config.ts` (the dev proxy).
* `docs/product/zh-cn/features/F-CI-002.md` (the clip half, and what is still
  missing), `docs/architecture/module-map.md`, `docs/product/zh-cn/backlog.md`
  (`A5`).
* `pnpm verify` stays the gate.
