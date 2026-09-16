# ADR-0250: The Bookmarklet Is Made Here

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the second half of `A5`'s clipper:
  `ADR-0249` opened the door; this is the key and the sign on it)
* **Scope**: `apps/web/src/features/quick-capture/model/clip-bookmarklet.ts`
  (new), `components/ClipSection.tsx` (new),
  `features/journal-settings/JournalSettingsDialog.tsx`,
  `scripts/clip-probe.mjs` (new); follows `ADR-0249`

## Context

`ADR-0249` gave the bridge one route a **page** may knock on (`POST /clip`), and
made it safe with a token the workspace owns (`.orgdown/clip-token`). What it
left out is the part a person touches: the token has to *come from somewhere*, and
the thing that carries it — a bookmarklet — has to be written out somewhere. As
that record says in its own words, *"a feature whose setup is 'write a
32-character secret by hand' is a feature nobody uses"*.

## Decision

### 1. The application makes the token, in 设置 ▸ 剪藏

A section in the settings dialog (beside the capture settings, before the plugin
section — both are about something outside the window reaching in):

* with no token it says so and offers **生成剪藏书签** — one press writes
  `.orgdown/clip-token` with sixteen random bytes as hex, the same shape and
  amount of entropy the bridge's own tokens have;
* with a token it shows the **bookmarklet** in a read-only field with a copy
  button, and says where to put it: drag it to the bookmarks bar, or make a
  bookmark whose address is that line.

### 2. The bookmarklet is built from this application's own origin

`clipBookmarklet(origin, token)` — a pure function, so what it contains can be
asserted without a browser. It posts `location.href`, `document.title` and the
selection to `POST /clip` with `Content-Type: text/plain` (a simple request: no
preflight) and `mode: 'cors'` (so it can read the answer this one route makes
readable), and then says **one sentence**: 「已经剪藏到 OrgDown」,
「没有剪下来：…」 or 「够不到 OrgDown：应用开着吗？」 — a bookmark that does
nothing visible teaches nobody anything.

The origin is the running application's, which is why the packaged build (where
the page *is* the service's origin) and the dev server (where `/clip` is
proxied) both work without a setting.

### 3. The token can be replaced, and that is the way out

「换一个」 writes a new token. A bookmarklet that was shared by accident — a
screenshot, a synced bookmarks bar — stops working the moment the token changes,
and the old address is then just a bookmark that says the token is wrong.
Deleting `.orgdown/clip-token` closes the door entirely.

### 4. The bookmarklet is never a link inside the application

It is shown as text in a read-only field. A `javascript:` address that somebody
*clicks inside this application* would run against this application's own page,
which is not what it is for.

## Consequences

* **Measured end to end** (`scripts/clip-probe.mjs`, packaged application, a
  workspace of its own):

  ```
  设置里生成了一个书签，它带着工作区里的令牌（…）并指向 http://127.0.0.1:4317/clip。
  另一个页面（Origin: https://some-article.example）用错令牌 → 403，什么都没写。
  用对令牌 → 200，工作区里写着：
    ** 07:45 [[https://some-article.example/one][剪藏的那一篇文章]]
    :SOURCE_URL: https://some-article.example/one
    这一段是被选中剪下来的。
  时间线上看得到它：剪藏的那一篇文章
  ```

  The request is fired with **another page's `Origin`**, because that is the
  caller the guard exists to refuse — the probe measures the door, not a call
  from inside the application.
* **Falsifiable, measured and reverted**: writing the token somewhere other than
  `.orgdown/clip-token` fails the section's own tests (the file is not there) and
  fails the probe (it reads the workspace's token and compares it with the one
  in the bookmarklet). Restored, everything passed again.
* Web tests **2320** (+7: four for the bookmarklet string, three for the
  section); the probe count is **54**.

## Named, not hidden

* **The bookmarklet is a bearer secret in a field.** Anybody who can read the
  settings screen or the bookmark can clip into that workspace until the token
  changes; that is `ADR-0249`'s trade, and 「换一个」 is the visible half of it.
* **The sentence is English-free but the toast is unstyled.** The bookmarklet
  draws its own little notice on the *other* page, in that page's stacking
  context: it is deliberately plain, because a clipping tool that restyles
  somebody else's page is a different thing to trust.
* **No icon, no favicon, no per-page buttons.** This is a bookmarklet, not an
  extension: it runs only when pressed.
* **The section is the only place it is shown.** The command palette and the
  capture chords do not know about clipping, because "clip the page I am looking
  at in another window" is not an action this application can see.

## Alternatives considered

* **A token the user types.** Rejected: it would be a weak secret (a word, a
  pattern) or a copying exercise, and the application can generate a good one in
  one press.
* **Show the token on its own, and let the user paste it into the bookmarklet.**
  Rejected: two steps and one chance to break the quoting, for no benefit — the
  bookmarklet is one string.
* **Ship the bookmarklet as a link the user drags from the page.** Rejected: a
  `javascript:` link inside the application runs in the application's own page
  when clicked, and a link whose only correct use is "drag, never click" is a
  trap.
* **Put the bookmarklet in a guide instead of the settings.** Rejected: the
  token is per workspace, so the bookmarklet is too; a document cannot hold it.

## Compliance

* `apps/web/src/features/quick-capture/model/clip-bookmarklet.ts` (+ tests),
  `components/ClipSection.tsx` (+ tests),
  `features/journal-settings/JournalSettingsDialog.tsx` (the section's place).
* `scripts/clip-probe.mjs`, `docs/guides/ui-probes.md` (its row),
  `docs/product/zh-cn/features/F-CI-002.md`,
  `docs/architecture/module-map.md`, `docs/product/zh-cn/backlog.md` (`A5`).
* `pnpm verify` stays the gate.
