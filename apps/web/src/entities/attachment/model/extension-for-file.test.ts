import { describe, expect, it } from 'vitest';
import { extensionForFile } from './extension-for-file';

describe('extensionForFile', () => {
  it('uses the name the user saw when it has a usable extension', () => {
    expect(extensionForFile({ name: 'Screenshot 2026-09-14.png', type: 'image/png' })).toBe('png');
    expect(extensionForFile({ name: 'clip.MOV', type: 'video/quicktime' })).toBe('mov');
  });

  it('falls back to the media type when the name says nothing', () => {
    // A pasted screenshot often arrives called `blob`.
    expect(extensionForFile({ name: 'blob', type: 'image/png' })).toBe('png');
    expect(extensionForFile({ type: 'audio/mp4' })).toBe('m4a');
    expect(extensionForFile({ name: 'image', type: 'video/webm' })).toBe('webm');
  });

  it('ignores a media type parameter, and admits when it knows nothing', () => {
    expect(extensionForFile({ type: 'image/jpeg;charset=binary' })).toBe('jpg');
    expect(extensionForFile({ name: 'notes', type: '' })).toBe('bin');
  });

  it('refuses to take an extension from a name that is not one', () => {
    expect(extensionForFile({ name: 'archive.', type: 'image/png' })).toBe('png');
    expect(extensionForFile({ name: 'a.verylongextension', type: 'image/gif' })).toBe('gif');
  });
});
