import { describe, expect, it, vi } from 'vitest';
import {
  parseCaptureRequest,
  readShellBridge,
  type CaptureWindowRequest,
  type OrgDownShellBridge,
} from './capture-window';

/** A bridge with every verb, which is what the shell injects. */
const bridge = (): OrgDownShellBridge => ({
  readCaptureRequest: vi.fn(async () => ({
    mode: 'blank' as const,
    context: { app: null, windowTitle: null },
    withheld: false,
  })),
  completeCapture: vi.fn(),
  dismissCapture: vi.fn(),
  requestCaptureWindow: vi.fn(),
  onCaptureCommand: vi.fn(),
  onCaptureOpen: vi.fn(),
});

/** Parses a search string the test knows carries a capture request. */
const requestFor = (search: string): CaptureWindowRequest => {
  const request = parseCaptureRequest(search);
  if (request === null) {
    throw new Error(`Fixture search must be a capture request: ${search}`);
  }
  return request;
};

describe('parseCaptureRequest', () => {
  it('recognises the blank capture the shell opens', () => {
    expect(parseCaptureRequest('?capture=blank')).toEqual({
      mode: 'blank',
      context: { app: null, windowTitle: null },
      withheld: false,
    });
  });

  it('reads the context a window was opened with', () => {
    expect(
      parseCaptureRequest('?capture=context&app=com.apple.Safari&window=间隔重复 - 维基百科'),
    ).toEqual({
      mode: 'context',
      context: { app: 'com.apple.Safari', windowTitle: '间隔重复 - 维基百科' },
      withheld: false,
    });
  });

  it('flattens a title to one line', () => {
    // A newline in a property value would end the drawer's line.
    expect(
      requestFor('?capture=context&window=%E7%AC%AC%E4%B8%80%E8%A1%8C%0A%E7%AC%AC%E4%BA%8C%E8%A1%8C').context
        .windowTitle,
    ).toBe('第一行 第二行');
  });

  it('infers nothing for a blank capture', () => {
    // The two chords differ exactly in whether the surroundings are recorded.
    expect(requestFor('?capture=blank&app=com.apple.Safari').context).toEqual({
      app: null,
      windowTitle: null,
    });
  });

  it('is an ordinary page load when the parameter is absent or unknown', () => {
    expect(parseCaptureRequest('')).toBeNull();
    expect(parseCaptureRequest('?capture=')).toBeNull();
    expect(parseCaptureRequest('?capture=nonsense')).toBeNull();
    expect(parseCaptureRequest('?q=notes')).toBeNull();
  });
});

describe('readShellBridge', () => {
  it('finds a complete bridge', () => {
    const injected = bridge();
    expect(readShellBridge({ orgdownShell: injected })).toBe(injected);
  });

  it('treats an absent bridge as no shell', () => {
    // What a browser sees: the same page, with nobody to talk to.
    expect(readShellBridge({})).toBeNull();
    expect(readShellBridge({ orgdownShell: null })).toBeNull();
    expect(readShellBridge({ orgdownShell: 'yes' })).toBeNull();
  });

  it('refuses a bridge that is missing a verb', () => {
    const partial = { ...bridge(), completeCapture: undefined };

    // Calling a missing method would turn a capture into a crash.
    expect(readShellBridge({ orgdownShell: partial })).toBeNull();
  });
});
