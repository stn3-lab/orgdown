import { describe, expect, it } from 'vitest';
import { DEFAULT_PREVIEW_MODE, isPreviewMode, PREVIEW_MODES } from './preview-mode';

/*
 * How a video is drawn before anybody asks for it (`F-OE-006` AC9). The default
 * is the card, because the mode that plays straight away is also the mode that
 * contacts the provider as soon as a note is opened; a value the file cannot
 * mean is the default too.
 */
describe('the preview mode', () => {
  it('knows the two modes and what a settings file that says neither means', () => {
    expect(PREVIEW_MODES).toEqual(['card', 'inline']);
    expect(DEFAULT_PREVIEW_MODE).toBe('card');
    expect(isPreviewMode('card')).toBe(true);
    expect(isPreviewMode('inline')).toBe(true);
    expect(isPreviewMode('auto')).toBe(false);
    expect(isPreviewMode(3)).toBe(false);
  });
});
