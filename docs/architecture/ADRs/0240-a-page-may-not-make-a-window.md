# ADR-0240: A Page May Not Make a Window

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (found by asking what the shell does with a
  link that leaves the application — the one navigation question nobody had
  asked: `setWindowOpenHandler` and `will-navigate` were both absent)
* **Scope**: `apps/desktop/src/navigation.ts` (new), `apps/desktop/src/main.ts`
  (both windows), `apps/desktop/src/navigation.test.ts`; `ADR-0149` §6 (the
  shell's windows), `ADR-0023` (what the bridge answers)

## Context

The page draws external links as `target="_blank"`, which a browser answers with
a new **tab**. This is not a browser: it is an Electron window with this
application's menus, no address bar, and a reader who believes they are still
inside OrgDown.

**Measured**, in the packaged application, by clicking `[[https://example.com/][这个站点]]`
in an entry:

| | Windows after the click |
| :--- | :--- |
| Before | **3** — the capture window, the main window, and a second application window showing `https://example.com/` |
| After | **2** — both of them the application's own pages |

Nothing was hijacked: the main window stayed on `/timeline`. But a website was
living inside this application's chrome, and the half that **was** a real risk had
to be ruled out by measurement too, so it was: the window Electron made does **not**
inherit the preload bridge (checked in the page: `window.orgdownShell` is
`undefined`), so the local service was never reachable from it. The defect is the
window itself — a page that looks like the application, made by the application.

## Decision

### 1. One decision, in one pure function

`apps/desktop/src/navigation.ts` answers "where does this address go":

* **the application's own pages** (`http(s)` on its own origin) → `allow`;
* **`http`, `https`, `mailto`** → `external`, and the shell hands it to the
  system with `shell.openExternal` — exactly the three schemes the page's own
  link classifier acts on (`shared/lib/org/classify-link.ts`), so the two cannot
  drift;
* **everything else** (`file:`, `javascript:`, `data:`, a custom scheme, a
  relative address, a string that is not a URL) → `deny`, and nothing happens.

### 2. Both windows use it, for both ways a window can move

`guardNavigation(window)` is called for the main window and for the capture
window, and installs:

* `setWindowOpenHandler` — **every** window a page asks for is denied; an
  external address is handed to the system instead;
* `will-navigate` — a link without `target`, a `location.href` in a page, a
  redirect: none of them may replace the workspace with a website.

### 3. The shell still makes its own windows

Nothing about `ADR-0149` §6 changes: the shell creates the window a reader opens
and the capture window. What is refused is a **page** making one — the rule the
record's title states.

## Consequences

* Clicking a link to the web opens the reader's own browser; the application
  window stays where it was. Measured, before and after, with the same script.
* A page loaded inside this application can no longer be mistaken for the
  application itself.
* Four tests hold the decision (`navigation.test.ts`), including the two that
  matter most: a lookalike address on another port is **not** ours, and
  `javascript:`/`data:`/`file:` are refused rather than handed out.

## Named, not hidden

* **The system browser opening is not asserted.** `shell.openExternal` hands the
  address to macOS, and a probe that checked it would open a real browser window
  on whoever ran it — so that half is a one-line call plus the unit test of the
  decision behind it. The half that was broken (an application window around
  somebody else's page) is measured in both directions.
* **Not a claim about `window.open` from the app itself.** The application opens
  no windows that way; the capture window is made by the shell.
* **Not a browser sandbox.** A page opened in the system browser is the system's
  browser, with its own address bar, its own profile and its own rules — which is
  the point of handing it out.

## Alternatives considered

* **Let Electron open the window, and hide its menu.** Rejected: a window with no
  address bar showing an arbitrary site is a phishing shape, and the reader has no
  way to check where they are.
* **Navigate the current window.** Rejected outright: the workspace would be gone
  and the reader would be on somebody's page, with the application's own address in
  the history.
* **A probe instead of a test.** Rejected for the reason above: the honest probe
  has an unavoidable side effect on the machine it runs on, and the parts that
  *can* be measured in a window (no second window; the main window stays) are in
  this record's table.

## Compliance

* `apps/desktop/src/navigation.ts` + `guardNavigation` in `main.ts`, called for
  both windows.
* `apps/desktop/src/navigation.test.ts` — four tests; the desktop suite is **77
  tests, 0 failures**.
* The before/after measurement above was run with one script, on the packaged
  application, with the handler absent and then present.
* `pnpm verify` stays the gate.
