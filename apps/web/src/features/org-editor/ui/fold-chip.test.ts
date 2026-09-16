import { describe, expect, it, vi } from 'vitest';
import type { EditorView } from '@codemirror/view';
import { foldChip } from './fold-chip';

describe('foldChip', () => {
  it('stands for the hidden text in the interface’s own materials', () => {
    const chip = foldChip({} as EditorView, vi.fn());

    expect(chip.textContent).toBe('…');
    expect(chip.className).toContain('cm-org-fold-chip');
    // The fill and the ink come from the same tokens as every other quiet chip,
    // rather than from CodeMirror's light-mode default.
    expect(chip.className).toContain('bg-bg-ui');
    expect(chip.className).toContain('text-text-secondary');
    expect(chip.className).toContain('hover:bg-bg-ui-hover');
  });

  it('unfolds through the action CodeMirror gave it', () => {
    const onclick = vi.fn();
    const chip = foldChip({} as EditorView, onclick);

    chip.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(onclick).toHaveBeenCalledTimes(1);
  });

  it('says what it is to a screen reader', () => {
    const chip = foldChip({} as EditorView, vi.fn());

    expect(chip.getAttribute('aria-label')).toBe('已折叠');
    expect(chip.title).toBe('展开');
  });
});
