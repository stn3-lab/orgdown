import { describe, expect, it } from 'vitest';
import { foldMarker } from './fold-marker';

describe('foldMarker', () => {
  it('offers to fold a section that can be folded', () => {
    const marker = foldMarker(true);

    expect(marker.className).toContain('cm-org-fold-open');
    expect(marker.className).toContain('cm-org-gutter-line-body');
    expect(marker.getAttribute('aria-label')).toBe('折叠');
    expect(marker.title).toBe('折叠');
    // The chevron is a drawing, not a character: one shape, rotated by the theme
    // for the other state, so the two can never disagree about direction.
    expect(marker.querySelector('svg')).not.toBeNull();
    expect(marker.textContent).toBe('');
  });

  it('says a folded section is folded, and can be opened again', () => {
    const marker = foldMarker(false);

    expect(marker.className).toContain('cm-org-fold-closed');
    expect(marker.getAttribute('aria-label')).toBe('展开');
  });

  it('is a button the pointer can use, and not a tab stop', () => {
    // CodeMirror's gutter is not reachable by keyboard; the keyboard path is the
    // fold keymap. Claiming a tab stop here would be a second, worse one.
    const marker = foldMarker(true);

    expect(marker.getAttribute('role')).toBe('button');
    expect(marker.tabIndex).toBe(-1);
  });

  it('carries the first-row geometry of its heading', () => {
    const marker = foldMarker(true, 'heading', undefined, '*** Details', true);

    expect(marker.className).toContain('cm-org-gutter-line-heading-3');
    expect(marker.className).toContain('cm-org-gutter-gap-before');
  });
});
