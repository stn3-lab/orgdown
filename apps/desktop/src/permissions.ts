/**
 * The shell's permission rule: what an OrgDown page may ask the machine for
 * (`ADR-0093`).
 *
 * A desktop shell that renders a web app has a whole browser's worth of
 * permissions behind it, and the ones that matter are the ones a *feature*
 * uses. This module is the whole answer, written as a pure function so it can be
 * read and tested without a window: a request is granted when it comes from the
 * origin this shell serves **and** names something the application does.
 *
 * Two things are deliberately not rules here:
 *
 * * **The renderer is not trusted to be honest.** The origin check is what
 *   stops a page that is not ours from asking; inside our own origin, the app
 *   can already read and write the user's whole workspace, so a microphone adds
 *   nothing to what it holds.
 * * **`isMainFrame` is not a gate.** Electron documents that Chromium reports
 *   `false` for `fileSystem` requests whatever the frame is, so a rule that
 *   required the main frame would silently break the folder picker while
 *   looking stricter. The origin is the honest boundary.
 */

/** What the shell needs to know before it answers. */
export interface PermissionFacts {
  /** The permission, as Electron names it. */
  readonly permission: string;
  /** The page that asked, or its origin when Electron gives it that way. */
  readonly requestingUrl: string;
  /** The origin every window of this shell loads. */
  readonly origin: string;
  /** What a `media` check wanted: `audio`, `video`, or `unknown`. */
  readonly mediaType?: string | undefined;
  /** What a `media` request wanted, when Electron lists it. */
  readonly mediaTypes?: readonly string[] | undefined;
}

/**
 * The permissions a feature actually uses.
 *
 * `fileSystem`/`fileSystemWrite` are the folder picker behind "connect a local
 * folder" (`ADR-0039`); `clipboard-read` is the context capture, which reads the
 * clipboard **once**, when the user asks for a capture with context, and never in
 * the background (`ADR-0012` §5). Nothing else is on the list, so nothing else
 * is granted: notifications, geolocation, the camera, and anything Electron
 * gains later are refused until a feature needs them and is written down here.
 */
const GRANTED = new Set(['fileSystem', 'fileSystemWrite', 'clipboard-read']);

/** The one permission that is granted conditionally. */
const MEDIA = 'media';

/**
 * Whether a request came from a page of this application.
 *
 * Compares origins rather than strings: `http://127.0.0.1:4317/` and
 * `http://127.0.0.1:4317/capture` are the same application, and a `blob:` URL
 * made by our page carries our origin. A URL that will not parse is not ours.
 *
 * @param requestingUrl - The page that asked.
 * @param origin - The shell's own origin.
 * @returns `true` when the two are the same origin.
 */
const isOurOrigin = (requestingUrl: string, origin: string): boolean => {
  try {
    return new URL(requestingUrl).origin === new URL(origin).origin;
  } catch {
    return false;
  }
};

/**
 * Whether the shell grants a permission.
 *
 * `media` is granted for **audio**: recording a voice note is the feature
 * (`F-CI-005`), and the camera is not one — a request that names video, in
 * either the check's `mediaType` or the request's `mediaTypes`, is refused. When
 * Electron does not say which kind was wanted, audio is assumed, because the
 * only pages that get this far are ours and there is no camera code in the
 * renderer to ask with.
 *
 * @param facts - What is being asked, by whom, and for what.
 * @returns `true` when the request may proceed.
 */
export const isPermissionGranted = (facts: PermissionFacts): boolean => {
  if (!isOurOrigin(facts.requestingUrl, facts.origin)) {
    return false;
  }

  if (facts.permission === MEDIA) {
    const wanted = facts.mediaTypes ?? [facts.mediaType ?? 'audio'];
    return !wanted.includes('video');
  }

  return GRANTED.has(facts.permission);
};
