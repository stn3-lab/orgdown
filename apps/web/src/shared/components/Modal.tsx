import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { isImeComposing } from '@/shared/lib/dom/ime';

interface ModalProps {
  /** Whether the dialog is visible. */
  readonly open: boolean;
  /** Accessible dialog title. */
  readonly title: string;
  /** Called when the user dismisses the dialog. */
  readonly onClose: () => void;
  /** Dialog contents. */
  readonly children: ReactNode;
}

/**
 * A minimal accessible modal dialog.
 *
 * Deliberately dependency-free: Stage 1 needs a focus-trapped container, Escape
 * handling and a click-away backdrop, nothing more.
 *
 * @param props - Component props.
 * @returns The rendered dialog, or `null` when closed.
 */
const Modal = ({ open, title, onClose, children }: ModalProps) => {
  const containerRef = useRef<HTMLDivElement>(null);

  /*
   * The dismiss callback is kept in a ref so the effect below does not depend
   * on it. Callers pass an inline arrow function, which is a new identity on
   * every render — and depending on it would re-run the effect, and with it the
   * `focus()` call, in the middle of whatever the user is typing. A dialog that
   * takes the caret away from its own field is a dialog that eats input.
   */
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    if (!open) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      /*
       * Escape cancels an input method's candidate window before it means
       * "close" (`ADR-0287`): closing here would throw away the sentence
       * somebody was in the middle of composing.
       */
      if (isImeComposing(event)) {
        return;
      }
      if (event.key === 'Escape') {
        event.stopPropagation();
        closeRef.current();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    // Focused once, when it opens: this is what makes the dialog reachable by
    // keyboard, not a thing to redo on every render. Without `preventScroll`
    // the browser scrolls the overlay to bring the dialog into view, which eats
    // the space above it and leaves a tall dialog starting at the very edge.
    containerRef.current?.focus({ preventScroll: true });

    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  if (!open) {
    return null;
  }

  return createPortal(
    /*
     * The overlay is the dialog's scrollport. The window itself does not scroll
     * (`Layout`), and settings — the tallest dialog there is — can be taller
     * than the window; without a scrollport of its own the sections below the
     * fold would have no way of being reached. The backdrop stays pinned to the
     * window while the dialog moves over it.
     */
    <div className="fixed inset-0 z-50 overflow-y-auto p-4 pt-[12vh]">
      {/*
        The backdrop is a real button rather than a click handler on a static
        element: that keeps the dismiss action reachable by keyboard and
        screen readers, and satisfies jsx-a11y/no-static-element-interactions.
      */}
      <button
        type="button"
        aria-label="关闭对话框"
        onClick={onClose}
        className="fixed inset-0 cursor-default bg-backdrop"
      />
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="relative mx-auto w-full max-w-xl rounded-[var(--app-overlay-radius)] border border-border-subtle bg-bg-subtle p-6 shadow-overlay outline-none"
      >
        {children}
      </div>
    </div>,
    document.body,
  );
};

export default Modal;
