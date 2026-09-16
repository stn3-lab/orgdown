import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Modal from './Modal';

/** A dialog with a field in it, and a parent that re-renders freely. */
const Field = ({ onClose }: { readonly onClose: () => void }) => (
  <Modal open title="视图" onClose={onClose}>
    <input aria-label="视图名称" />
  </Modal>
);

describe('Modal', () => {
  it('closes on Escape, through the callback it was given last', async () => {
    const user = userEvent.setup();
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(<Field onClose={first} />);

    // A new callback arrives without the dialog being reopened.
    rerender(<Field onClose={second} />);
    await user.keyboard('{Escape}');

    expect(second).toHaveBeenCalled();
    expect(first).not.toHaveBeenCalled();
  });

  it('does not take the caret away from its own field', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Field onClose={() => undefined} />);
    const field = screen.getByLabelText('视图名称');

    await user.click(field);
    /*
     * Callers pass an inline arrow function, so this is what a parent
     * re-rendering looks like. A dialog that re-focuses its container here
     * would eat the rest of what the user was typing.
     */
    rerender(<Field onClose={() => undefined} />);
    await user.keyboard('待整理');

    expect(field).toHaveFocus();
    expect(field).toHaveValue('待整理');
  });

  it('scrolls a dialog that is taller than the window', () => {
    render(
      <Modal open title="设置" onClose={() => undefined}>
        <div style={{ height: '3000px' }} />
      </Modal>,
    );

    /*
     * The window does not scroll (`Layout`), so a dialog taller than it has to
     * carry its own scrollport or its lower sections cannot be reached at all.
     * The backdrop stays pinned to the window while the dialog moves over it.
     * jsdom computes no layout, so the contract is asserted on the classes.
     */
    const dialog = screen.getByRole('dialog', { name: '设置' });
    const overlay = dialog.parentElement;

    expect(overlay).toHaveClass('fixed', 'inset-0', 'overflow-y-auto');
    expect(screen.getByRole('button', { name: '关闭对话框' })).toHaveClass('fixed', 'inset-0');
  });
});
