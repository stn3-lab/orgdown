import { useCallback, useRef, useState, type DragEvent } from 'react';
import { filesFromDataTransfer, isFileDrag, type DataTransferLike } from '../model/dropped-files';

/** What a drop target needs to render itself and to react. */
export interface FileDropTarget {
  /** Whether a file is currently over the target. */
  readonly isDragging: boolean;
  /** Handlers to spread on the element that accepts the drop. */
  readonly handlers: {
    readonly onDragEnter: (event: DragEvent<HTMLElement>) => void;
    readonly onDragOver: (event: DragEvent<HTMLElement>) => void;
    readonly onDragLeave: (event: DragEvent<HTMLElement>) => void;
    readonly onDrop: (event: DragEvent<HTMLElement>) => void;
  };
}

/**
 * Accepts files dropped on an element (`F-CI-003`).
 *
 * Drag events fire for every descendant, so `dragenter`/`dragleave` arrive in
 * pairs as the pointer crosses a child: counting them is what keeps the
 * highlight from flickering, and it is the only reason this is a hook rather
 * than three inline handlers.
 *
 * A drag that carries no files is left alone — text dragged into the editor,
 * or a link dragged from another tab, must keep behaving as it did.
 *
 * @param onFiles - Called with the dropped files.
 * @returns The state and handlers for the target.
 */
export const useFileDrop = (onFiles: (files: readonly File[]) => void): FileDropTarget => {
  const [isDragging, setIsDragging] = useState(false);
  const depth = useRef(0);

  const leave = useCallback(() => {
    depth.current = 0;
    setIsDragging(false);
  }, []);

  const onDragEnter = useCallback((event: DragEvent<HTMLElement>) => {
    if (!isFileDrag(event.dataTransfer as unknown as DataTransferLike)) {
      return;
    }
    // The browser's default is to open the file in the tab, which would throw
    // away everything unsaved.
    event.preventDefault();
    depth.current += 1;
    setIsDragging(true);
  }, []);

  const onDragOver = useCallback((event: DragEvent<HTMLElement>) => {
    if (!isFileDrag(event.dataTransfer as unknown as DataTransferLike)) {
      return;
    }
    // Without this the drop event never fires at all.
    event.preventDefault();
  }, []);

  const onDragLeave = useCallback(() => {
    depth.current -= 1;
    if (depth.current <= 0) {
      leave();
    }
  }, [leave]);

  const onDrop = useCallback(
    (event: DragEvent<HTMLElement>) => {
      const files = filesFromDataTransfer(event.dataTransfer as unknown as DataTransferLike);
      if (files.length === 0) {
        leave();
        return;
      }
      event.preventDefault();
      leave();
      onFiles(files);
    },
    [leave, onFiles],
  );

  return { isDragging, handlers: { onDragEnter, onDragOver, onDragLeave, onDrop } };
};
