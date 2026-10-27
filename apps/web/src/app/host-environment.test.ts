import { describe, expect, it } from 'vitest';
import { applyHostEnvironment } from './host-environment';

describe('host environment', () => {
  it('treats a browser as the owner of the viewport', () => {
    const root = document.createElement('html');
    root.dataset.platform = 'stale';

    applyHostEnvironment(root);

    expect(root.dataset.host).toBe('web');
    expect(root.dataset.platform).toBeUndefined();
  });

  it('records the Electron platform only when the preload answers', () => {
    const root = document.createElement('html');

    applyHostEnvironment(root, { kind: 'electron', platform: 'darwin' });

    expect(root.dataset.host).toBe('electron');
    expect(root.dataset.platform).toBe('darwin');
  });

  it('does not trust an incomplete or spoofed Electron signal', () => {
    const root = document.createElement('html');

    applyHostEnvironment(root, { kind: 'electron', platform: 42 });
    expect(root.dataset.host).toBe('electron');
    expect(root.dataset.platform).toBeUndefined();

    applyHostEnvironment(root, { kind: 'browser', platform: 'darwin' });
    expect(root.dataset.host).toBe('web');
    expect(root.dataset.platform).toBeUndefined();
  });
});
