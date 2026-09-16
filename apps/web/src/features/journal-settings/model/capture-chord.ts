import { isCaptureShortcut } from '@orgdown/orgdown-core';

/**
 * Recording a capture chord from the keyboard (`F-CI-004`, `ADR-0012`).
 *
 * The chords are registered with the operating system by the desktop shell, and
 * until now the only way to change them was to edit `.orgdown/config.json` by
 * hand — which is fine for the person who wrote the format and nobody else.
 *
 * What a recorder has to get right is the *vocabulary*: the shell hands the
 * string to Electron, so a chord invented here would fail at the moment the user
 * pressed it, where nobody is looking. The rules live in core
 * (`isCaptureShortcut`), the defaults live in core, and this module only turns a
 * key press into that spelling.
 */

/**
 * Keys whose name in an accelerator is not what `event.key` says.
 *
 * Only the ones a person would actually choose: a capture chord is something
 * pressed without looking, and the long tail of keyboard names is a place to be
 * wrong quietly.
 */
const KEY_NAMES: Readonly<Record<string, string>> = {
  ' ': 'Space',
  Spacebar: 'Space',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Escape: 'Esc',
  Enter: 'Return',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Tab: 'Tab',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  Insert: 'Insert',
};

/** Whether a key press is only a modifier, which is not a chord yet. */
const isModifierOnly = (key: string): boolean =>
  ['Meta', 'Control', 'Alt', 'Shift', 'CapsLock', 'AltGraph'].includes(key);

/**
 * The accelerator a key press names, or `null` when it is not a usable chord.
 *
 * `CommandOrControl` rather than `Command` or `Control`: the shell registers one
 * string on whichever platform it is running on, and a chord recorded on a Mac
 * that only worked on a Mac would make the setting a trap when the workspace
 * travels.
 *
 * @param event - A key press, as the browser reports it.
 * @returns The accelerator, or `null` when the press is not one.
 */
export const chordFromKeyEvent = (event: {
  readonly key: string;
  readonly metaKey: boolean;
  readonly ctrlKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
}): string | null => {
  const { key } = event;
  if (key === '' || isModifierOnly(key)) {
    return null;
  }

  const modifiers: string[] = [];
  if (event.metaKey || event.ctrlKey) {
    modifiers.push('CommandOrControl');
  }
  if (event.altKey) {
    modifiers.push('Alt');
  }
  if (event.shiftKey) {
    modifiers.push('Shift');
  }

  const named = KEY_NAMES[key];
  const letter = key.length === 1 ? key.toUpperCase() : null;
  const functionKey = /^F(?:[1-9]|1\d|2[0-4])$/.test(key) ? key : null;
  const main = named ?? letter ?? functionKey;
  if (main === null) {
    return null;
  }

  /*
   * Checked before it is offered: a bare letter is not a chord, and a recorder
   * that produced one would let a settings field hand the shell something the
   * platform refuses — at the moment the user presses it.
   */
  const chord = [...modifiers, main].join('+');
  return isCaptureShortcut(chord) ? chord : null;
};

/** How each modifier reads on screen. */
const MODIFIER_GLYPHS: Readonly<Record<string, string>> = {
  CommandOrControl: '⌘',
  CmdOrCtrl: '⌘',
  Command: '⌘',
  Cmd: '⌘',
  Control: '⌃',
  Ctrl: '⌃',
  Alt: '⌥',
  Option: '⌥',
  AltGr: '⌥',
  Shift: '⇧',
  Super: '❖',
  Meta: '❖',
};

/**
 * Writes a chord the way a keyboard is read: `⌘⇧I`.
 *
 * The stored spelling is Electron's (`CommandOrControl+Shift+I`), which is what
 * a settings file should hold and not what a person wants to read.
 *
 * @param chord - Accelerator as stored.
 * @returns A short readable form.
 */
export const describeChord = (chord: string): string =>
  chord
    .split('+')
    .map((part) => MODIFIER_GLYPHS[part] ?? part)
    .join('');
