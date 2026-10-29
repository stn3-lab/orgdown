import Modal from '@/shared/components/Modal';
import SheetHeader from '@/shared/components/SheetHeader';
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
  /**
   * The newest things already written today, one line each.
   *
   * A capture is often a thought somebody has had twice, and the box is the
   * place to notice that before it is written again (`ADR-0286`). The page
   * supplies them; the box does not read the journal for itself.
   */
  readonly recent?: readonly string[] | undefined;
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
  recent = [],
  onClose,
  onSubmit,
}: QuickCaptureDialogProps) => (
  <Modal open={open} title="记一条" onClose={onClose}>
    <SheetHeader eyebrow="全局采集" title="记一条" onClose={onClose} />
    {recent.length > 0 && (
      <section aria-label="刚刚记下的" className="mb-4">
        <p className="text-label text-text-disabled">刚刚记下的</p>
        <ul className="mt-1 flex flex-col gap-0.5">
          {recent.map((line) => (
            <li key={line} className="truncate text-caption text-text-secondary">
              {line}
            </li>
          ))}
        </ul>
      </section>
    )}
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
