/**
 * What is never captured (`ADR-0012` §5).
 *
 * The rule is about **reading**, not about storing: a password manager in front,
 * or a private-browsing window, means the shell asks nothing at all and the
 * capture arrives as a plain blank box. That is a graceful outcome rather than
 * an error — the box is what the user wanted, and the surroundings were never
 * theirs to hand over by accident.
 *
 * Matching is by whole identifier segment rather than by substring, so a
 * password manager is recognised on every platform without a bookmark keeper
 * called `bookkeeper` being caught by the word `keeper`.
 */

import type { FrontmostFacts } from './frontmost.js';

/**
 * Application identifiers that are never asked about.
 *
 * Segments of a bundle identifier or an executable name, lowercased. The list
 * covers the password managers people actually run; banking and other
 * credential-bearing sites are windows rather than applications, so they are
 * covered by {@link PRIVATE_WINDOW_MARKERS} where the platform exposes a title
 * and not at all where it does not.
 */
const DENIED_APP_SEGMENTS: readonly string[] = [
  '1password',
  'onepassword7',
  'bitwarden',
  'keepass',
  'keepassxc',
  'dashlane',
  'lastpass',
  'enpass',
  'nordpass',
  'protonpass',
  'keeper',
  // macOS' own password manager, which is where a login is most likely open.
  'passwords',
];

/**
 * Window titles that mean "not mine to look at".
 *
 * Best effort by construction: Chrome and Firefox announce a private window in
 * its title, Safari does not, and a browser on a Wayland desktop may report no
 * title at all. Absence is handled everywhere else in the pipeline — a capture
 * with no context looks exactly like one made without the shell.
 */
const PRIVATE_WINDOW_MARKERS: readonly string[] = [
  'incognito',
  'inprivate',
  'private browsing',
  '无痕',
  '私密浏览',
  '隐私浏览',
  '匿名窗口',
];

/**
 * Splits an application identifier into the words it is built from.
 * @param app - Bundle identifier or executable name.
 * @returns Lowercased segments, e.g. `com.1password.1password` → its three parts.
 */
export const appSegments = (app: string): readonly string[] =>
  app
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((segment) => segment !== '');

/**
 * Reports whether the surroundings may be read at all.
 *
 * Called twice on platforms that can read a title: once with the identity
 * alone, before the title is asked for, and once with both — so a denied
 * application costs the window manager nothing, and a private window is
 * discarded even though its application is allowed.
 *
 * @param facts - What is known so far.
 * @returns `true` when nothing about the surroundings may be recorded.
 */
export const isContextWithheld = (facts: FrontmostFacts): boolean => {
  const app = facts.app ?? '';
  if (app !== '') {
    const segments = appSegments(app);
    if (DENIED_APP_SEGMENTS.some((denied) => segments.includes(denied))) {
      return true;
    }
  }

  const title = (facts.windowTitle ?? '').toLowerCase();
  return title !== '' && PRIVATE_WINDOW_MARKERS.some((marker) => title.includes(marker));
};
