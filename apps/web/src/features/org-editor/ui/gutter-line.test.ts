import { describe, expect, it } from 'vitest';
import { gutterLineClass } from './gutter-line';

describe('gutter line geometry', () => {
  it('uses the heading level for the first-row height', () => {
    expect(gutterLineClass('** Summary')).toContain('cm-org-gutter-line-heading-2');
    expect(gutterLineClass('* Introduction')).toContain(
      'cm-org-gutter-line-heading-1',
    );
  });

  it('uses body height for prose and source ranges', () => {
    expect(gutterLineClass('A wrapped paragraph')).toContain(
      'cm-org-gutter-line-body',
    );
    expect(gutterLineClass('#+BEGIN_SRC ts')).toContain('cm-org-gutter-line-body');
  });

  it('adds the authored fallback gap only to headings', () => {
    expect(gutterLineClass('** Summary', true)).toContain(
      'cm-org-gutter-gap-before',
    );
    expect(gutterLineClass('A paragraph', true)).not.toContain(
      'cm-org-gutter-gap-before',
    );
  });
});
