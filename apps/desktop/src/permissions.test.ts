import { describe, expect, it } from 'vitest';
import { isPermissionGranted, type PermissionFacts } from './permissions.js';

/** The shell's own origin, as a window of ours would name it. */
const ORIGIN = 'http://127.0.0.1:4317';

/** One request, with every field the rule reads. */
const ask = (overrides: Partial<PermissionFacts> = {}): boolean =>
  isPermissionGranted({
    permission: 'media',
    requestingUrl: `${ORIGIN}/?capture=blank`,
    origin: ORIGIN,
    ...overrides,
  });

describe('the shell permission rule', () => {
  it('grants the folder picker behind "connect a local folder"', () => {
    expect(ask({ permission: 'fileSystem' })).toBe(true);
    expect(ask({ permission: 'fileSystemWrite' })).toBe(true);
  });

  it('grants the clipboard, because a context capture reads it once', () => {
    expect(ask({ permission: 'clipboard-read' })).toBe(true);
  });

  it('grants the microphone, which is what a voice note needs', () => {
    expect(ask({ mediaTypes: ['audio'] })).toBe(true);
    expect(ask({ mediaType: 'audio' })).toBe(true);
  });

  it('refuses the camera, which no feature uses', () => {
    expect(ask({ mediaTypes: ['video'] })).toBe(false);
    expect(ask({ mediaTypes: ['audio', 'video'] })).toBe(false);
    expect(ask({ mediaType: 'video' })).toBe(false);
  });

  it('reads an unnamed media request as audio, since the renderer has no camera code', () => {
    expect(ask({ mediaType: 'unknown' })).toBe(true);
    expect(ask()).toBe(true);
  });

  it('refuses a page that is not ours', () => {
    expect(ask({ requestingUrl: 'https://example.com/' })).toBe(false);
    // A different port on the same machine is a different origin.
    expect(ask({ requestingUrl: 'http://127.0.0.1:5173/' })).toBe(false);
    // So is a URL that cannot be parsed at all.
    expect(ask({ requestingUrl: 'not a url' })).toBe(false);
  });

  it('treats the whole of our own origin as ours', () => {
    expect(ask({ requestingUrl: `${ORIGIN}/notes/alpha` })).toBe(true);
    expect(ask({ requestingUrl: `${ORIGIN}/` })).toBe(true);
  });

  it('refuses everything no feature asked for', () => {
    for (const permission of ['geolocation', 'notifications', 'fullscreen', 'openExternal']) {
      expect(ask({ permission })).toBe(false);
    }
  });
});
