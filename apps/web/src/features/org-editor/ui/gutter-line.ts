import { analyzeHeading } from '@orgdown/orgdown-core';
import { ORG_HEADING_LEVELS } from '@/shared/components/org-heading';

/** The deepest heading level whose type scale the editor draws. */
const MAX_HEADING_LEVEL = ORG_HEADING_LEVELS;

/**
 * Builds the class list that aligns a gutter marker with its first line.
 *
 * A wrapped paragraph is one CodeMirror line with the height of every visual
 * row. Centering a gutter marker in that box therefore moves it into the
 * paragraph, away from the text it describes. These classes give the marker the
 * first row's own height, while the gutter element remains top-aligned.
 *
 * @param line - The source line the marker belongs to.
 * @param gapBefore - Whether the heading line received its fallback top gap.
 * @returns Classes shared by fold markers and block handles.
 */
export const gutterLineClass = (line: string, gapBefore = false): string => {
  const heading = analyzeHeading(line);
  return [
    'cm-org-gutter-line',
    heading.isHeading
      ? `cm-org-gutter-line-heading-${Math.min(heading.level, MAX_HEADING_LEVEL)}`
      : 'cm-org-gutter-line-body',
    gapBefore && heading.isHeading ? 'cm-org-gutter-gap-before' : '',
  ]
    .filter(Boolean)
    .join(' ');
};
