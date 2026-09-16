import { useEffect } from 'react';
import { useMemoizedFn } from 'ahooks';

/**
 * Closes a menu when the pointer goes down somewhere else.
 *
 * A menu that stays open while the reader has moved on to another part of the
 * page is a menu covering what they moved on to. What counts as "inside" is the
 * caller's answer rather than this hook's: a portal, a textarea and an editor are
 * three different shapes, and only the surface knows which one it drew.
 *
 * @param open - Whether the thing is on screen at all.
 * @param isInside - Whether a pointer target belongs to it.
 * @param onDismiss - What to do about a pointer outside.
 */
export const useDismissOnOutsidePointer = (
  open: boolean,
  isInside: (target: Node) => boolean,
  onDismiss: () => void,
): void => {
  const belongs = useMemoizedFn(isInside);
  const dismiss = useMemoizedFn(onDismiss);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handle = (event: PointerEvent): void => {
      const target = event.target;
      if (target instanceof Node && !belongs(target)) {
        dismiss();
      }
    };
    document.addEventListener('pointerdown', handle);
    return () => {
      document.removeEventListener('pointerdown', handle);
    };
  }, [belongs, dismiss, open]);
};
