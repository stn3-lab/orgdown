import { describe, expect, it } from 'vitest';
import { windowPreferences } from './window-preferences.js';

describe('what every window is given', () => {
  it('carries the bridge, and the isolation around it', () => {
    /*
     * The application window was once created without this, and the packaged
     * build opened on an empty workspace because the page had no bridge
     * (`ADR-0149` §6). The preload is the one field that cannot be omitted
     * silently — a window without it looks like an application with no notes.
     */
    const preferences = windowPreferences('/app/preload.cjs');

    expect(preferences.preload).toBe('/app/preload.cjs');
    expect(preferences.contextIsolation).toBe(true);
    expect(preferences.nodeIntegration).toBe(false);
    expect(preferences.sandbox).toBe(true);
  });
});
