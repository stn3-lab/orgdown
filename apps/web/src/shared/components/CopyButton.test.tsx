import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CopyButton from './CopyButton';

/** Puts a clipboard on `navigator`, the way a browser has one. */
const withClipboard = (writeText: (text: string) => Promise<void>): void => {
  Object.defineProperty(globalThis.navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  });
};

/*
 * The one button every shape shares (`ADR-0214`): a snippet, a table, a
 * quotation. What matters is that it copies the text it was handed, says what
 * happened, and does not claim success when the clipboard refuses.
 */
describe('the copy button', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(globalThis.navigator, 'clipboard');
  });

  it('copies exactly what the block holds, and says so', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    withClipboard(writeText);

    render(<CopyButton text={'const a = 1;\nconst b = 2;'} noun="这段代码" />);
    await user.click(screen.getByRole('button', { name: '复制这段代码' }));

    // The characters, not the markup: colouring must not travel with the text.
    expect(writeText).toHaveBeenCalledWith('const a = 1;\nconst b = 2;');
    expect(await screen.findByRole('button', { name: '已复制这段代码' })).toBeInTheDocument();
    expect(screen.getByText('已复制')).toBeInTheDocument();
  });

  it('does not claim success when there is no clipboard to write to', async () => {
    const user = userEvent.setup();
    Reflect.deleteProperty(globalThis.navigator, 'clipboard');

    render(<CopyButton text="const a = 1;" noun="这段代码" />);
    await user.click(screen.getByRole('button', { name: '复制这段代码' }));

    expect(screen.getByRole('button', { name: '复制这段代码' })).toBeInTheDocument();
    expect(screen.queryByText('已复制')).not.toBeInTheDocument();
  });
});
