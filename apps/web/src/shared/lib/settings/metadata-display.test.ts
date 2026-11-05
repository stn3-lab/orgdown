import { describe, expect, it } from 'vitest';
import {
  DEFAULT_METADATA_DISPLAY,
  isMetadataDisplay,
} from './metadata-display';

describe('metadata display setting', () => {
  it('opens on structured information and accepts both readings', () => {
    expect(DEFAULT_METADATA_DISPLAY).toBe('structured');
    expect(isMetadataDisplay('structured')).toBe(true);
    expect(isMetadataDisplay('source')).toBe(true);
    expect(isMetadataDisplay('raw')).toBe(false);
    expect(isMetadataDisplay(null)).toBe(false);
  });
});
