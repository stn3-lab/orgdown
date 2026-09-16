import { useRef } from 'react';
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useDismissOnOutsidePointer } from './use-dismiss-on-outside-pointer';

/** A surface that dismisses itself when the pointer goes down outside it. */
const Surface = ({
  open,
  onDismiss,
}: {
  readonly open: boolean;
  readonly onDismiss: () => void;
}) => {
  const container = useRef<HTMLDivElement>(null);
  useDismissOnOutsidePointer(
    open,
    (target) => container.current?.contains(target) === true,
    onDismiss,
  );
  return (
    <div ref={container}>
      <p>menu</p>
    </div>
  );
};

/** A pointer down on an element, the way a browser reports it. */
const pressAt = (element: Element): void => {
  element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
};

describe('useDismissOnOutsidePointer', () => {
  it('dismisses when the pointer goes down on something that is not it', () => {
    const onDismiss = vi.fn();
    render(
      <>
        <Surface open onDismiss={onDismiss} />
        <button type="button">elsewhere</button>
      </>,
    );

    pressAt(document.querySelector('button') as Element);

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('leaves a press that belongs to it alone', () => {
    const onDismiss = vi.fn();
    render(<Surface open onDismiss={onDismiss} />);

    pressAt(document.querySelector('p') as Element);

    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('listens only while it is open', () => {
    const onDismiss = vi.fn();
    render(
      <>
        <Surface open={false} onDismiss={onDismiss} />
        <button type="button">elsewhere</button>
      </>,
    );

    pressAt(document.querySelector('button') as Element);

    expect(onDismiss).not.toHaveBeenCalled();
  });
});
