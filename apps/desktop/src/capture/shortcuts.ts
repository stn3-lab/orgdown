/**
 * The chords the shell registers with the operating system (`ADR-0012` §7).
 *
 * Two layers can see a keystroke and each owns the one it can see: the
 * application owns the chords while it has focus, the shell owns them
 * everywhere else. Nothing else registers either one, so a press can never run
 * a capture twice.
 *
 * The decisions live here, without Electron, because they are the part that can
 * be wrong in interesting ways: which chords exist, what happens when the system
 * already owns one, and where a chord that did arrive should go.
 */

import type { CaptureMode, CaptureShortcuts } from '@orgdown/orgdown-core';

/** One chord, as it will be registered. */
export interface CaptureChord {
  readonly mode: CaptureMode;
  readonly accelerator: string;
}

/**
 * The chords to register, in a stable order.
 *
 * The blank chord first: when two chords collide with each other, the one the
 * user is more likely to want is the one that keeps working.
 *
 * @param shortcuts - Chords from the workspace configuration.
 * @param options - Whether the context chord exists at all.
 * @returns The chords to hand to the operating system.
 */
export const captureChords = (
  shortcuts: CaptureShortcuts,
  options: { readonly includeContext?: boolean } = {},
): readonly CaptureChord[] =>
  options.includeContext === false
    ? // Turning context capture off releases the chord rather than ignoring it:
        // there is then no key that could record what the user had in front.
      [{ mode: 'blank', accelerator: shortcuts.blank }]
    : [
        { mode: 'blank', accelerator: shortcuts.blank },
        { mode: 'context', accelerator: shortcuts.context },
      ];

/** The part of Electron's `globalShortcut` this module needs. */
export interface ShortcutRegistrar {
  /**
   * Registers a chord.
   * @param accelerator - Chord to register.
   * @param handler - Called when the user presses it.
   * @returns `true` when the operating system accepted the chord.
   */
  register(accelerator: string, handler: () => void): boolean;
  /** Releases every chord this process registered. */
  unregisterAll(): void;
}

/** What happened to one chord. */
export interface ChordRegistration {
  readonly mode: CaptureMode;
  readonly accelerator: string;
  /** `false` when the system or another application already owns it. */
  readonly registered: boolean;
}

/**
 * Registers the chords, replacing whatever was registered before.
 *
 * Replacing rather than adding is what makes a configuration change safe:
 * registering the new chord without releasing the old one would leave a key
 * that still captures with settings the user has already moved on from.
 *
 * @param registrar - Platform registration.
 * @param chords - Chords to register, as {@link captureChords} decided.
 * @param onCapture - Called with the mode of the chord that was pressed.
 * @returns What happened to each chord, so a conflict can be reported.
 */
export const registerCaptureShortcuts = (
  registrar: ShortcutRegistrar,
  chords: readonly CaptureChord[],
  onCapture: (mode: CaptureMode) => void,
): readonly ChordRegistration[] => {
  registrar.unregisterAll();
  return chords.map(({ mode, accelerator }) => ({
    mode,
    accelerator,
    registered: registrar.register(accelerator, () => onCapture(mode)),
  }));
};

/**
 * Where a chord that arrived should go.
 *
 * The shell sees the chord anywhere on the machine, but it cannot see what the
 * user selected inside our own window — and a selection is what
 * `:CAPTURED_FROM:` is made of. So a chord pressed while the main window has
 * focus is handed back to the application, and the capture behaves exactly as
 * it does without a shell.
 *
 * @param focused - Which of our windows had focus, if any.
 * @returns `in-app` to forward it, `window` to open the capture window.
 */
export const captureRoute = (focused: 'main' | 'capture' | 'none'): 'in-app' | 'window' =>
  focused === 'main' ? 'in-app' : 'window';

/**
 * The sentence to show when a chord could not be registered.
 *
 * Conflicts are reported rather than worked around: a shortcut that silently
 * does nothing is worse than one the user knows is taken, and the tray item
 * remains as the way to capture (`ADR-0012` §7).
 *
 * @param results - What the registrar answered.
 * @returns A message naming the taken chords, or `null` when both are live.
 */
export const describeConflict = (results: readonly ChordRegistration[]): string | null => {
  const taken = results.filter((result) => !result.registered);
  if (taken.length === 0) {
    return null;
  }

  return `${taken.map((result) => result.accelerator).join('、')} 已被系统或其他程序占用；托盘菜单里的「捕捉」仍然可用。`;
};
