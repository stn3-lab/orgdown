import { describe, expect, it } from 'vitest';
import {
  applyHeadingIndent,
  applyReadingWidth,
  applySourceFrameStyle,
  applyTextSize,
  DEFAULT_HEADING_INDENT,
  DEFAULT_READING_WIDTH,
  DEFAULT_SOURCE_FRAME_STYLE,
  DEFAULT_TEXT_SIZE,
  HEADING_INDENTS,
  isHeadingIndent,
  isReadingWidth,
  isSourceFrameStyle,
  isTextSize,
  READING_WIDTH_VALUES,
  SOURCE_FRAME_STYLES,
  TEXT_SIZE_VALUES,
} from './presentation';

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

describe('source frame style', () => {
  it('offers the two frame treatments and starts dashed', () => {
    expect(SOURCE_FRAME_STYLES).toEqual(['dashed', 'solid']);
    expect(DEFAULT_SOURCE_FRAME_STYLE).toBe('dashed');
  });

  it('refuses values it cannot draw', () => {
    expect(isSourceFrameStyle('dashed')).toBe(true);
    expect(isSourceFrameStyle('solid')).toBe(true);
    expect(isSourceFrameStyle('dotted')).toBe(false);
    expect(isSourceFrameStyle(undefined)).toBe(false);
  });

  it('applies the chosen style where the editor theme reads it', () => {
    const root = document.createElement('html');

    applySourceFrameStyle(root, 'solid');
    expect(root.dataset.sourceFrameStyle).toBe('solid');

    applySourceFrameStyle(root, 'dashed');
    expect(root.dataset.sourceFrameStyle).toBe('dashed');
  });
});
