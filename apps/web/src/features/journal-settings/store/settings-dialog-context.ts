import { createContext, useContext } from 'react';

/**
 * The workspace settings dialog, as anything that can open it sees it.
 *
 * Settings belong to the workspace rather than to one page, so the dialog is
 * owned once, above the pages. What a trigger needs is only this: whether it is
 * open, and the two ways to change that.
 */
export interface SettingsDialogState {
  /** Whether the dialog is on screen. */
  readonly isOpen: boolean;
  /** Opens it. */
  readonly open: () => void;
  /** Closes it. */
  readonly close: () => void;
}

export const SettingsDialogContext = createContext<SettingsDialogState | null>(null);

/**
 * Reaches the settings dialog.
 * @returns The dialog's state and the two ways to change it.
 * @throws {Error} When used outside a `SettingsDialogProvider`.
 */
export const useSettingsDialog = (): SettingsDialogState => {
  const state = useContext(SettingsDialogContext);
  if (state === null) {
    throw new Error('useSettingsDialog must be used inside a SettingsDialogProvider.');
  }
  return state;
};
