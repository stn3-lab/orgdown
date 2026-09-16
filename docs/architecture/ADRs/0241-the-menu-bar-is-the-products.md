# ADR-0241: The Menu Bar Is the Product's, Not Electron's

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (found by reading the packaged
  application's menu bar: it is the first thing a Mac shows about an app, and
  nobody had looked at it)
* **Scope**: `apps/desktop/src/menu.ts` (new), `apps/desktop/src/main.ts`,
  `apps/desktop/package.json` (`productName`); `ADR-0012` §7 (the tray, which
  was already in the product's language), `docs/design-system.md` §9

## Context

Electron installs a default menu when an application does not set one, and this
one had never set one. **Measured on the packaged build**:

| What the menu bar said | |
| :--- | :--- |
| The menus | `File / Edit / View / Window / Help` — English, in an application whose every other word is Chinese |
| The application menu | **`关于 @orgdown/desktop`**, **`隐藏 @orgdown/desktop`**, **`退出 @orgdown/desktop`** — the package name, not the product's |
| `Help` | an empty submenu: it opens nothing at all |

Three rules this repository already holds elsewhere were broken at once:

* **the words are the interface's** (§9) — and the tray menu sitting beside this
  one has been in the product's language since `ADR-0012` §7;
* **a control that does nothing is a dead affordance** — the complaint behind the
  hover, hit-target, menu-keys and empty-menu work of the last rounds;
* **the product's name is OrgDown**, and the shell shows it everywhere else
  (`app.getName()` was `@orgdown/desktop`, because `package.json` had no
  `productName` and electron-builder's own setting names the bundle, not the
  application Electron thinks it is).

## Decision

### 1. The application sets its own menu

`apps/desktop/src/menu.ts` returns the template, and `main.ts` installs it with
`Menu.setApplicationMenu` before anything else on ready. Every leaf is a
**standard role** (`undo`, `copy`, `togglefullscreen`, `quit`, …) rather than a
handler of ours: these are the keys the platform's text fields already answer to,
and a menu bar that disagreed with them would be a second answer to "what does ⌘C
do". The words are Chinese, the menus are the five this application actually has
(`OrgDown / 文件 / 编辑 / 显示 / 窗口`), and **there is no Help menu** — there is
no help content to open, and an empty one is exactly the dead affordance the
default menu shipped.

### 2. The name is the product's

`app.setName('OrgDown')` runs before the menu is built, so the About, Hide and Quit
items name the application; `apps/desktop/package.json` gains
`"productName": "OrgDown"` so the same answer comes from the manifest as well.

### 3. The template is data, so it can be tested without Electron

`menu.test.ts` walks it:

* **no dead leaf** — every item is a role or a handler (this is the one Electron's
  `Help` failed);
* **no empty submenu**;
* **the words are ours** — every label is Chinese, with the product's own name the
  one Latin word allowed;
* **the product's name, not the package's**.

## Consequences

* **Measured after** the change, on the packaged build: `app.getName()` is
  `OrgDown`, the menu bar reads `OrgDown / 文件 / 编辑 / 显示 / 窗口`, every item
  has a role, and there is no empty menu anywhere.
* Three menu-related mistakes are now caught by the suite rather than by a reader
  who happens to look up: **falsifiable, measured and reverted** — adding an empty
  `帮助` submenu fails with 「帮助 是空菜单」, and a leaf without a role or handler
  fails with its label in the message.
* The desktop suite is **81 tests, 0 failures**.

## Named, not hidden

* **Not a Windows or Linux measurement.** The template is platform-agnostic; what
  a Windows menu bar does with an application menu is not measured here (`E11`).
* **Devtools stay.** `开发者工具` is in `显示` — Electron's default had it too, and
  a local-first application that can be inspected by the person who owns it is
  the same argument `ADR-0023` makes about the bridge. Removing it would be a
  decision, not a cleanup.
* **Not the tray.** The tray menu was already Chinese and already had handlers;
  it is unchanged.

## Alternatives considered

* **Localise Electron's default by hand.** Rejected: the default is a template we
  do not control, and the empty Help menu cannot be fixed from outside it.
* **Only fix the name.** Rejected: it would leave English menus in a Chinese
  application and an empty `Help` in the bar.
* **Drop the menu bar entirely** (`Menu.setApplicationMenu(null)`). Rejected: the
  standard editing roles and the window menu are what makes a Mac application feel
  like one, and the shortcuts people already have in their fingers live there.

## Compliance

* `apps/desktop/src/menu.ts`, `apps/desktop/src/menu.test.ts` (four tests),
  `main.ts` (`setName` + `setApplicationMenu`), `package.json` (`productName`).
* The before/after measurements above were read out of the packaged application
  through its own `Menu.getApplicationMenu()`.
* `pnpm verify` stays the gate.
