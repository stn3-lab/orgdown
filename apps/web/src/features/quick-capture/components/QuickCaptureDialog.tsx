import Modal from '@/shared/components/Modal';
import type { CaptureOrigin, CaptureSeed } from '../model/capture-seed';
import CaptureForm from './CaptureForm';

interface QuickCaptureDialogProps {
  /** Whether the dialog is visible. */
  readonly open: boolean;
  /** Whether a capture is in flight. */
  readonly isSaving: boolean;
  /**
   * What the dialog opens with: selected text, and where it came from.
   *
   * `null` while the dialog is closed, and for a capture that starts from
   * nothing — the same box serves both (`F-CI-001`, `F-CI-004.7`).
   */
  readonly seed: CaptureSeed | null;
  /** Dismisses the dialog. */
  readonly onClose: () => void;
  /**
   * Stores the captured content.
   * @param content - Text typed by the user.
   * @param origin - Where the text came from, or `null` when it came from
   *   nowhere in particular or the user dropped the association.
   */
  readonly onSubmit: (content: string, origin: CaptureOrigin | null) => void;
}

/**
 * The quick capture box as a dialog (`F-CI-001`).
 *
 * A wrapper around {@link CaptureForm}: the in-application half of capture is
 * the same box the capture window shows (`ADR-0012` §4), and the modal is what
 * differs — a dialog over the journal rather than a window of its own.
 *
 * @param props - Component props.
 * @returns The rendered dialog.
 */
const QuickCaptureDialog = ({
  open,
  isSaving,
  seed,
  onClose,
  onSubmit,
}: QuickCaptureDialogProps) => (
  <Modal open={open} title="快速捕捉" onClose={onClose}>
    <CaptureForm
      seed={seed}
      isSaving={isSaving}
      /*
       * No shell context here: the in-application chords (`Mod+Shift+I` and
       * `Mod+Shift+S`) are handled by the page, which knows the workspace but
       * not what is in front of the machine. The shell's chords go the other
       * way — through the capture window, or forwarded to these commands when a
       * window of ours already has focus.
       */
      shellContext={null}
      onSubmit={(content, origin) => onSubmit(content, origin)}
      onCancel={onClose}
    />
  </Modal>
);

export default QuickCaptureDialog;
