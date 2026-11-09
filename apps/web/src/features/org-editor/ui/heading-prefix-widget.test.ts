import { describe, expect, it } from 'vitest';
import {
  headingPrefixCells,
  HeadingPrefixWidget,
} from './heading-prefix-widget';

describe('heading prefix geometry', () => {
  it('counts the stars and every authored space as monospace cells', () => {
    expect(headingPrefixCells('** ')).toBe(3);
    expect(headingPrefixCells('***   ')).toBe(6);
  });

  it('counts a tab by the editor tab stop', () => {
    expect(headingPrefixCells('*\t')).toBe(4);
    expect(headingPrefixCells('**\t')).toBe(4);
  });

  it('carries the count into the blank source face', () => {
    const slot = new HeadingPrefixWidget(2, 5).toDOM();

    expect(slot).toHaveAttribute('data-org-heading-prefix-face', 'blank');
    expect(slot).toHaveAttribute('data-org-heading-prefix-cells', '5');
    expect(slot.style.getPropertyValue('--org-heading-prefix-cells')).toBe('5');
  });
});
