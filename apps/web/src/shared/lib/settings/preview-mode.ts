/**
 * How an embedded video is drawn before anybody asks for it (`F-OE-006` AC9).
 *
 * `card` is the shape this build shipped (`ADR-0095`): a summary with a play
 * control, and **nothing is fetched until it is pressed** — no frame, no
 * thumbnail, no title. `inline` draws the player itself, which means the page
 * asks the provider for it as soon as the document is on screen.
 *
 * The choice is the reader's and it lives with the workspace, because what it
 * trades is theirs: a note full of videos that keep their players ready is
 * convenient and it is also a page that contacts several sites the moment it
 * opens.
 */
export type PreviewMode = 'card' | 'inline';

/** The modes, in the order the settings offer them. */
export const PREVIEW_MODES: readonly PreviewMode[] = ['card', 'inline'];

/**
 * The card, because it is what a local-first workspace should do by default:
 * nothing leaves the machine until the reader says so (`ADR-0002`, `ADR-0036`).
 */
export const DEFAULT_PREVIEW_MODE: PreviewMode = 'card';

/**
 * Whether a value from a settings file is a mode we understand.
 * @param value - Raw value.
 * @returns `true` when it is a mode.
 */
export const isPreviewMode = (value: unknown): value is PreviewMode =>
  typeof value === 'string' && (PREVIEW_MODES as readonly string[]).includes(value);
