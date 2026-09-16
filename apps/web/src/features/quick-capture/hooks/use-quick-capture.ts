import { useCallback, useState } from 'react';
import type { CaptureOrigin, CaptureSeed } from '../model/capture-seed';

/** Controller returned by {@link useQuickCapture}. */
export interface QuickCaptureController {
  /** Whether the capture box is visible. */
  readonly isOpen: boolean;
  /** Whether a capture is currently being written. */
  readonly isSaving: boolean;
  /** What the box was opened with, or `null` while it is closed. */
  readonly seed: CaptureSeed | null;
  /** Opens the capture box with nothing in it. */
  readonly open: () => void;
  /** Opens the box with what the user had in front of them (`F-CI-004.7`). */
  readonly openWith: (seed: CaptureSeed) => void;
  /** Dismisses the capture box without writing. */
  readonly close: () => void;
  /**
   * Stores captured content.
   * @param content - Text typed by the user.
   * @param origin - Where the text came from, or `null` when it came from nowhere
   *   in particular; the page decides what that means for the file.
   */
  readonly submit: (content: string, origin: CaptureOrigin | null) => Promise<void>;
}

/**
 * Owns the capture box state.
 *
 * The `Cmd/Ctrl+Shift+I` shortcut (`F-CI-001` AC1) is declared on the
 * `journal.capture` command rather than here, so the key map lives in one place
 * (`F-OE-002`). Submission is fire-and-forget: the box closes as soon as the
 * content is persisted, so capturing feels like a keystroke rather than a form.
 *
 * @param onCaptured - Called after content is persisted.
 * @param save - Persists content; must reject to signal a failure.
 * @returns The capture controller.
 */
export const useQuickCapture = (
  onCaptured: () => void,
  save: (content: string, origin: CaptureOrigin | null) => Promise<void>,
): QuickCaptureController => {
  const [seed, setSeed] = useState<CaptureSeed | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const open = useCallback(() => setSeed({ text: '', origin: null }), []);
  const openWith = useCallback((next: CaptureSeed) => setSeed(next), []);
  const close = useCallback(() => setSeed(null), []);

  const submit = useCallback(
    async (content: string, origin: CaptureOrigin | null) => {
      if (content.trim() === '') {
        return;
      }
      setIsSaving(true);
      try {
        await save(content, origin);
        setSeed(null);
        onCaptured();
      } finally {
        setIsSaving(false);
      }
    },
    [onCaptured, save],
  );

  return { isOpen: seed !== null, isSaving, seed, open, openWith, close, submit };
};
