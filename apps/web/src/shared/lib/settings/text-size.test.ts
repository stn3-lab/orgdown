import { describe, expect, it } from 'vitest';
import {
  applyTextSize,
  DEFAULT_TEXT_SIZE,
  isTextSize,
  TEXT_SIZE_VALUES,
} from './text-size';

describe('text size', () => {
  it('offers three steps and starts in the middle', () => {
    expect(TEXT_SIZE_VALUES).toEqual(['small', 'default', 'large']);
    expect(DEFAULT_TEXT_SIZE).toBe('default');
  });

  it('knows the sizes it understands', () => {
    expect(isTextSize('large')).toBe(true);
    expect(isTextSize('huge')).toBe(false);
    expect(isTextSize(19)).toBe(false);
    expect(isTextSize(null)).toBe(false);
  });

  it('applies the size where the styles can read it', () => {
    /*
     * An attribute on the document element, not a prop: the reading surface, the
     * editor and the capture box all take their size from one place (`ADR-0059`),
     * and none of them has to subscribe to settings to be right.
     */
    const root = document.createElement('html');

    applyTextSize(root, 'large');
    expect(root.dataset.textSize).toBe('large');

    applyTextSize(root, 'small');
    expect(root.dataset.textSize).toBe('small');
  });
});
