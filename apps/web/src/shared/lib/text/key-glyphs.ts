/**
 * Writing keys the way a keyboard reads them (`ADR-0286`).
 *
 * The application names keys in two spellings: the command registry's `Mod+K`,
 * and Electron's accelerator `CommandOrControl+Shift+I` for capture. Both are
 * what a file should hold. A person looking up a key wants the glyphs that are
 * printed on the keyboard, so both spellings are written here and nowhere else.
 */

/** How each modifier reads on screen. */
const KEY_GLYPHS: Readonly<Record<string, string>> = {
  CommandOrControl: '⌘',
  CmdOrCtrl: '⌘',
  Command: '⌘',
  Cmd: '⌘',
  Mod: '⌘',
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
 * Writes a key specification as glyphs: `Mod+Shift+K` becomes `⌘⇧K`.
 *
 * @param spec - A `+`-joined specification, in either spelling.
 * @returns A short readable form.
 */
export const describeKeys = (spec: string): string =>
  spec
    .split('+')
    .map((part) => KEY_GLYPHS[part] ?? part)
    .join('');
