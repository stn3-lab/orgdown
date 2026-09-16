/**
 * Keyboard shortcut parsing and matching (`F-OE-002`, `F-OE-015`).
 *
 * Shortcuts are described as strings on the command they belong to, so a
 * command's identity, its label and its key are declared once instead of being
 * wired up separately in a key handler that nobody can find later.
 *
 * Specification format: modifiers first, then the key — `Mod+Shift+P`,
 * `Mod+K`, `Enter`. `Mod` is Command on macOS and Control elsewhere, which is
 * what users of both expect.
 */

/** A parsed shortcut. */
export interface Shortcut {
  /** Key name, lower-cased for comparison. */
  readonly key: string;
  /** Whether a platform modifier is required. */
  readonly mod: boolean;
  readonly shift: boolean;
  readonly alt: boolean;
}

/** The parts of a keyboard event matching needs. Keeps this testable off-DOM. */
export interface KeyStroke {
  readonly key: string;
  readonly metaKey: boolean;
  readonly ctrlKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
}

const MODIFIERS = ['mod', 'shift', 'alt'] as const;

/**
 * Parses a shortcut specification.
 * @param spec - Specification such as `Mod+Shift+P`.
 * @returns The parsed shortcut, or `null` when the specification is unusable.
 */
export const parseShortcut = (spec: string): Shortcut | null => {
  const parts = spec
    .split('+')
    .map((part) => part.trim())
    .filter((part) => part !== '');

  if (parts.length === 0) {
    return null;
  }

  const key = parts[parts.length - 1].toLowerCase();
  const modifiers = parts.slice(0, -1).map((part) => part.toLowerCase());

  // An unknown modifier means the specification is a typo, not a shortcut.
  if (modifiers.some((modifier) => !(MODIFIERS as readonly string[]).includes(modifier))) {
    return null;
  }

  return {
    key,
    mod: modifiers.includes('mod'),
    shift: modifiers.includes('shift'),
    alt: modifiers.includes('alt'),
  };
};

/**
 * Reports whether a keystroke satisfies a shortcut.
 * @param stroke - The key event's relevant parts.
 * @param shortcut - Parsed shortcut.
 * @returns `true` when every required modifier is held and no other is.
 */
export const matchesShortcut = (stroke: KeyStroke, shortcut: Shortcut): boolean => {
  if (stroke.key.toLowerCase() !== shortcut.key) {
    return false;
  }

  // "No other modifier" matters: `Mod+Shift+P` must not fire on `Mod+P`, and
  // a bare `Enter` must not fire while Shift is held.
  if ((stroke.metaKey || stroke.ctrlKey) !== shortcut.mod) {
    return false;
  }
  if (stroke.shiftKey !== shortcut.shift) {
    return false;
  }
  return stroke.altKey === shortcut.alt;
};
