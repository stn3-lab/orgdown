import { describe, expect, it } from 'vitest';
import {
  applyHeadingIndent,
  DEFAULT_HEADING_INDENT,
  HEADING_INDENTS,
  isHeadingIndent,
} from './heading-indent';

describe('heading indentation', () => {
  it('offers the two layouts and starts with one cell per level', () => {
    expect(HEADING_INDENTS).toEqual(['by-level', 'flat']);
    expect(DEFAULT_HEADING_INDENT).toBe('by-level');
  });

  it('refuses a value it cannot draw', () => {
    expect(isHeadingIndent('by-level')).toBe(true);
    expect(isHeadingIndent('flat')).toBe(true);
    expect(isHeadingIndent('compact')).toBe(false);
    expect(isHeadingIndent(undefined)).toBe(false);
  });

  it('applies one stable content cell at the document root', () => {
    const root = document.createElement('html');

    applyHeadingIndent(root, 'by-level');
    expect(root.dataset.headingIndent).toBe('by-level');
    expect(root.style.getPropertyValue('--org-section-indent-step')).toBe(
      'var(--org-heading-prefix-cell)',
    );

    applyHeadingIndent(root, 'flat');
    expect(root.dataset.headingIndent).toBe('flat');
    expect(root.style.getPropertyValue('--org-section-indent-step')).toBe('0px');
  });
});
