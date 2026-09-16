import { describe, expect, it } from 'vitest';
import { DEFAULT_CAPTURE_SHORTCUTS, type CaptureMode } from '@orgdown/orgdown-core';
import {
  captureChords,
  captureRoute,
  describeConflict,
  registerCaptureShortcuts,
  type ShortcutRegistrar,
} from './shortcuts.js';

/** A registrar that answers whether a chord was accepted. */
const registrar = (accepted: readonly string[]): ShortcutRegistrar & {
  readonly calls: string[];
  readonly released: () => number;
} => {
  const calls: string[] = [];
  let releases = 0;
  return {
    calls,
    released: () => releases,
    register: (accelerator) => {
      calls.push(accelerator);
      return accepted.includes(accelerator);
    },
    unregisterAll: () => {
      releases += 1;
    },
  };
};

describe('captureChords', () => {
  it('lists the blank chord before the context one', () => {
    expect(captureChords(DEFAULT_CAPTURE_SHORTCUTS).map((chord) => chord.mode)).toEqual([
      'blank',
      'context',
    ]);
  });

  it('drops the context chord when the workspace turned context capture off', () => {
    // Releasing the chord is the point: there is then no key that could record
    // what the user had in front.
    expect(
      captureChords(DEFAULT_CAPTURE_SHORTCUTS, { includeContext: false }).map((chord) => chord.mode),
    ).toEqual(['blank']);
  });
});

describe('registerCaptureShortcuts', () => {
  it('registers both chords, and reports them as live', () => {
    const platform = registrar(['CommandOrControl+Shift+I', 'CommandOrControl+Shift+S']);

    const results = registerCaptureShortcuts(
      platform,
      captureChords(DEFAULT_CAPTURE_SHORTCUTS),
      () => undefined,
    );

    expect(platform.calls).toEqual(['CommandOrControl+Shift+I', 'CommandOrControl+Shift+S']);
    expect(results.every((result) => result.registered)).toBe(true);
    expect(describeConflict(results)).toBeNull();
  });

  it('reports a chord the system already owns, and keeps the other', () => {
    const platform = registrar(['CommandOrControl+Shift+S']);

    const results = registerCaptureShortcuts(
      platform,
      captureChords({ blank: 'Ctrl+Alt+P', context: 'CommandOrControl+Shift+S' }),
      () => undefined,
    );

    // Silently doing nothing is worse than saying which key is taken.
    expect(describeConflict(results)).toContain('Ctrl+Alt+P');
    expect(describeConflict(results)).toContain('托盘');
  });

  it('runs the capture with the mode of the chord that was pressed', () => {
    const handlers: (() => void)[] = [];
    const platform: ShortcutRegistrar = {
      register: (_accelerator, handler) => {
        handlers.push(handler);
        return true;
      },
      unregisterAll: () => undefined,
    };
    const captured: CaptureMode[] = [];

    registerCaptureShortcuts(platform, captureChords(DEFAULT_CAPTURE_SHORTCUTS), (mode) =>
      captured.push(mode),
    );
    handlers.forEach((handler) => handler());

    expect(captured).toEqual(['blank', 'context']);
  });

  it('releases the old chords before registering the new ones', () => {
    const platform = registrar(['Alt+C', 'Alt+V']);

    registerCaptureShortcuts(
      platform,
      captureChords({ blank: 'Alt+C', context: 'Alt+V' }),
      () => undefined,
    );
    registerCaptureShortcuts(
      platform,
      captureChords({ blank: 'Alt+J', context: 'Alt+K' }),
      () => undefined,
    );

    // A key the user has moved on from must not still capture.
    expect(platform.released()).toBe(2);
    expect(platform.calls).toEqual(['Alt+C', 'Alt+V', 'Alt+J', 'Alt+K']);
  });
});

describe('captureRoute', () => {
  it('hands the chord back to the application when its window has focus', () => {
    // Only the application can see the selection, and the selection is what an
    // origin is made of.
    expect(captureRoute('main')).toBe('in-app');
  });

  it('opens the capture window when nobody of ours has focus', () => {
    expect(captureRoute('none')).toBe('window');
    // A chord pressed on the capture window itself means "start again".
    expect(captureRoute('capture')).toBe('window');
  });
});

describe('describeConflict', () => {
  it('says nothing when nothing was taken', () => {
    expect(
      describeConflict([
        { mode: 'blank', accelerator: 'Alt+C', registered: true },
        { mode: 'context', accelerator: 'Alt+V', registered: true },
      ]),
    ).toBeNull();
  });

  it('names every chord that could not be registered', () => {
    const message = describeConflict([
      { mode: 'blank', accelerator: 'Alt+C', registered: false },
      { mode: 'context', accelerator: 'Alt+V', registered: false },
    ]);

    expect(message).toContain('Alt+C');
    expect(message).toContain('Alt+V');
  });
});
