import { describe, expect, it } from 'vitest';
import {
  headingClassFor,
  ORG_HEADING_CLASSES,
  ORG_HEADING_EM,
  ORG_HEADING_LEADING,
} from './org-heading';

describe('the heading scale', () => {
  it('steps down from the first level toward the body text', () => {
    expect(ORG_HEADING_EM[0]).toBe('1.9em');
    expect(ORG_HEADING_EM.at(-1)).toBe('1em');
    // Six levels Org draws differently; deeper headings read as the sixth.
    expect(ORG_HEADING_EM).toHaveLength(6);
    expect(ORG_HEADING_CLASSES).toHaveLength(ORG_HEADING_EM.length);
  });

  it('gives every level a size and a weight', () => {
    for (const classes of ORG_HEADING_CLASSES) {
      expect(classes).toContain('font-semibold');
      // A ratio, so a heading scales its own leading with its own size —
      // and the editor draws the same one (`ADR-0289`).
      expect(classes).toContain(`leading-[${ORG_HEADING_LEADING}]`);
    }
  });

  it('clamps a level to the scale instead of returning nothing', () => {
    // A seventh-level heading (Org has no such thing, a file might) still has to
    // be drawn as a heading rather than as an unstyled line.
    expect(headingClassFor(1)).toBe(ORG_HEADING_CLASSES[0]);
    expect(headingClassFor(6)).toBe(ORG_HEADING_CLASSES[5]);
    expect(headingClassFor(7)).toBe(ORG_HEADING_CLASSES[5]);
    expect(headingClassFor(0)).toBe(ORG_HEADING_CLASSES[0]);
  });
});
