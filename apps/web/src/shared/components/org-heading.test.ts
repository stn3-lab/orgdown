import { describe, expect, it } from 'vitest';
import {
  headingClassFor,
  ORG_HEADING_CLASSES,
  ORG_HEADING_EM,
  ORG_HEADING_LEADING,
  ORG_HEADING_WEIGHT,
} from './org-heading';

describe('the heading scale', () => {
  it('keeps a quiet visual step from the first level toward the body text', () => {
    expect(ORG_HEADING_EM).toEqual(['1.42em', '1.18em', '1.04em']);
    expect(ORG_HEADING_CLASSES).toHaveLength(ORG_HEADING_EM.length);
  });

  it('gives every level a size and a weight', () => {
    for (const classes of ORG_HEADING_CLASSES) {
      expect(classes).toContain('font-bold');
      expect(classes).toContain('text-text-primary');
      // A ratio, so a heading scales its own leading with its own size —
      // and the editor draws the same one (`ADR-0289`).
      expect(classes).toContain(`leading-[${ORG_HEADING_LEADING}]`);
    }
    expect(ORG_HEADING_WEIGHT).toBe(700);
  });

  it('clamps a level to the scale instead of returning nothing', () => {
    // Deeper Org levels keep their structure but share the third visual step.
    expect(headingClassFor(1)).toBe(ORG_HEADING_CLASSES[0]);
    expect(headingClassFor(3)).toBe(ORG_HEADING_CLASSES[2]);
    expect(headingClassFor(6)).toBe(ORG_HEADING_CLASSES[2]);
    expect(headingClassFor(7)).toBe(ORG_HEADING_CLASSES[2]);
    expect(headingClassFor(0)).toBe(ORG_HEADING_CLASSES[0]);
  });
});
