import { useEffect } from 'react';
import { useCommandHost } from '@/features/commands';
import {
  onShellCaptureCommand,
  readShellBridge,
  type CaptureWindowMode,
} from '../model/capture-window';

/**
 * The command each of the shell's chords runs when our own window has focus.
 *
 * The two layers see different things. The shell sees the chord anywhere on the
 * machine; the application sees the selection inside its own window, which is
 * the only place `:CAPTURED_FROM:` can come from. So a chord that arrives while
 * an OrgDown window is focused is handed back to the application, and the
 * capture behaves exactly as it does without a shell (`ADR-0012` §7).
 */
const COMMAND_FOR_MODE: Record<CaptureWindowMode, string> = {
  blank: 'journal.capture',
  context: 'journal.captureSelection',
};

/**
 * Runs the shell's capture chords through the application's own commands.
 *
 * Does nothing outside the shell, and nothing for a chord the current page has
 * not registered: a reader on the notes page has no selection to capture, so
 * the shell is asked for the window instead — a capture that silently does
 * nothing is worse than one that opens a box somewhere else.
 */
export const useShellCapture = (): void => {
  const { run } = useCommandHost();

  useEffect(() => {
    const shell = readShellBridge();
    if (shell === null) {
      return;
    }

    return onShellCaptureCommand((mode) => {
      void run(COMMAND_FOR_MODE[mode]).then((handled) => {
        if (!handled) {
          // The page has nothing to capture from, so the shell opens its window.
          shell.requestCaptureWindow(mode);
        }
      });
    });
  }, [run]);
};
