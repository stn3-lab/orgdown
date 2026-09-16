/**
 * Where a link inside the application goes (`ADR-0240`).
 *
 * The page draws external links as `target="_blank"`, which a browser answers
 * with a new **tab** — but this is not a browser, it is a window with Electron
 * menus and no address bar around it. Left to Electron's default, clicking
 * `[[https://example.com][a site]]` in a note opens a second **OrgDown window**
 * showing somebody else's page (measured; see the record). Nothing was hijacked
 * — the window still had the application in it — but a website now lives inside
 * this application's chrome, where its address is invisible and where a reader
 * cannot tell it apart from the app.
 *
 * So the decision is made here, as a pure function of the address and the
 * application's own origin, and both windows use it:
 *
 * * **the application itself** (`http(s)` on its own origin) may be navigated to;
 * * **a page or an address on the web** (`http`, `https`, `mailto`) is handed to
 *   the system's own handler with `shell.openExternal` — the same three schemes
 *   the application's link classifier will act on at all
 *   (`shared/lib/org/classify-link.ts`), so the two cannot drift;
 * * **anything else** (`file:`, `javascript:`, a custom scheme, a string that is
 *   not a URL) is refused and nothing happens.
 *
 * A window is never opened by the page: the only windows this shell makes are the
 * ones it makes itself (`ADR-0149` §6), and a page that could open one could draw
 * a window that looks like the application.
 */

/** What to do with an address something in the window asked to open. */
export type NavigationDecision =
  /** Stay in the application: this is its own page. */
  | { readonly action: 'allow' }
  /** Hand it to the system: a page or a mail address, opened outside. */
  | { readonly action: 'external'; readonly url: string }
  /** Refuse: nothing happens, and no window is made. */
  | { readonly action: 'deny' };

/** The schemes this application will hand to the system. */
const OPENABLE = new Set(['http:', 'https:', 'mailto:']);

/**
 * Decides what to do with one address.
 *
 * @param target - The address as written (a link's `href`, or what a page asked
 *   to open).
 * @param appOrigin - Origin of the application's own page, e.g.
 *   `http://127.0.0.1:4317`.
 * @returns What the shell should do.
 */
export const decideNavigation = (target: string, appOrigin: string): NavigationDecision => {
  let url: URL;
  try {
    url = new URL(target);
  } catch {
    // A relative address, a fragment, a string that is not an address at all:
    // there is nothing to open and nowhere to go.
    return { action: 'deny' };
  }

  if (url.origin === appOrigin && (url.protocol === 'http:' || url.protocol === 'https:')) {
    return { action: 'allow' };
  }
  if (OPENABLE.has(url.protocol)) {
    return { action: 'external', url: url.href };
  }
  return { action: 'deny' };
};
