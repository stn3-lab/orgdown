import { describe, expect, it } from 'vitest';
import {
  applyReadingWidth,
  DEFAULT_READING_WIDTH,
  isReadingWidth,
  READING_WIDTH_VALUES,
} from './reading-width';

describe('reading width', () => {
  it('offers three measures and starts at the design system\'s column', () => {
    expect(READING_WIDTH_VALUES).toEqual(['compact', 'comfortable', 'wide']);
    // 48rem: the measure `docs/design-system.md` §5 already states for a
    // document column.
    expect(DEFAULT_READING_WIDTH).toBe('comfortable');
  });

  it('knows the measures it understands', () => {
    expect(isReadingWidth('wide')).toBe(true);
    expect(isReadingWidth('enormous')).toBe(false);
    expect(isReadingWidth(1024)).toBe(false);
    expect(isReadingWidth(undefined)).toBe(false);
  });

  it('applies the measure where the styles can read it', () => {
    const root = document.createElement('html');

    applyReadingWidth(root, 'wide');
    expect(root.dataset.readingWidth).toBe('wide');

    applyReadingWidth(root, 'compact');
    expect(root.dataset.readingWidth).toBe('compact');
  });
});
