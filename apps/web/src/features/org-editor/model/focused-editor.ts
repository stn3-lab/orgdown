import type { EditorView } from '@codemirror/view';

/**
 * The editor the user was last working in (`ADR-0062`).
 *
 * A window-level command — "fold every section" — has to act on *an* editor,
 * and the fact it needs is not "which editor is focused right now" but "which
 * one was I just in": opening the command palette moves the focus, and a command
 * that cannot find the document it is supposed to fold is a command that does
 * nothing.
 *
 * A module-level value rather than a React context, because the readers are not
 * components: the palette runs commands, and the commands are plain functions.
 * One editor is being written at a time, so one slot is the whole model.
 */
let lastFocused: EditorView | null = null;

/**
 * Records the editor the user is working in.
 * @param view - The editor, or `null` to forget it.
 */
export const rememberFocusedEditor = (view: EditorView | null): void => {
  lastFocused = view;
};

/**
 * Forgets an editor, unless it is not the remembered one.
 *
 * Called when a view is destroyed: a component that unmounts must not leave the
 * next command pointing at a destroyed editor.
 *
 * @param view - The editor being destroyed.
 */
export const forgetFocusedEditor = (view: EditorView): void => {
  if (lastFocused === view) {
    lastFocused = null;
  }
};

/**
 * The editor a window-level command should act on.
 * @returns The view, or `null` when nobody has written anything yet.
 */
export const focusedEditor = (): EditorView | null => lastFocused;
