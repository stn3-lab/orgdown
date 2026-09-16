import { describe, expect, it, vi } from 'vitest';
import { readClipboardText } from './read-clipboard-text';

describe('readClipboardText', () => {
  it('returns what the clipboard holds', async () => {
    const clipboard = { readText: vi.fn(async () => '刚复制的一句话') };

    await expect(readClipboardText(clipboard)).resolves.toBe('刚复制的一句话');
  });

  it('reports nothing for a clipboard holding only whitespace', async () => {
    await expect(readClipboardText({ readText: async () => '  \n ' })).resolves.toBeNull();
  });

  it('reports nothing when the browser will not let us look', async () => {
    const denied = {
      readText: vi.fn(async () => {
        throw new Error('NotAllowedError');
      }),
    };

    // A capture must never fail because the clipboard was unavailable.
    await expect(readClipboardText(denied)).resolves.toBeNull();
  });

  it('reports nothing when there is no clipboard at all', async () => {
    await expect(readClipboardText(undefined)).resolves.toBeNull();
  });
});
