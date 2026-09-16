import { describe, expect, it, vi } from 'vitest';
import {
  parseActiveWindowId,
  parseBundleId,
  parseFrontAsn,
  parseWindowClass,
  parseWindowName,
  readFrontmost,
  UNKNOWN_FRONT,
  type CommandRunner,
} from './frontmost.js';

/**
 * A runner that answers from a script of command outputs.
 * @param answers - Output per `command args` key; a missing key means the tool failed.
 */
const runner = (answers: Record<string, string>): CommandRunner => {
  const calls: string[] = [];
  const run: CommandRunner = async (command, args) => {
    const key = [command, ...args].join(' ');
    calls.push(key);
    return answers[key] ?? null;
  };
  return Object.assign(run, { calls });
};

describe('parsers', () => {
  it('reads the front application from lsappinfo', () => {
    expect(parseFrontAsn('ASN:0x0-0x1a01a:\n')).toBe('ASN:0x0-0x1a01a:');
    expect(parseFrontAsn('')).toBeNull();
    expect(parseFrontAsn(null)).toBeNull();
  });

  it('reads the bundle identifier from lsappinfo info', () => {
    expect(parseBundleId('"CFBundleIdentifier"="com.apple.Safari"\n')).toBe('com.apple.Safari');
    /*
     * The shape a current macOS answers with, measured: the older spelling was
     * the only one handled, so on this machine every look said "nothing learned"
     * while the tool had answered perfectly well.
     */
    expect(
      parseBundleId(
        '[ NULL ]  ASN:0x0-0x1001: (in front) \n    bundleID="com.apple.loginwindow"\n',
      ),
    ).toBe('com.apple.loginwindow');
    expect(parseBundleId('no such key')).toBeNull();
  });

  it('reads the active window out of xprop', () => {
    expect(
      parseActiveWindowId('_NET_ACTIVE_WINDOW(WINDOW): window id # 0x3600007, 0x0\n'),
    ).toBe('0x3600007');
    expect(parseActiveWindowId('_NET_ACTIVE_WINDOW:  not found.\n')).toBeNull();
  });

  it('reads the class and the title of an X11 window', () => {
    // The second half of the pair is the name people recognise.
    expect(parseWindowClass('WM_CLASS = "Navigator", "firefox"\n')).toBe('firefox');
    expect(parseWindowName('_NET_WM_NAME = "间隔重复 - 维基百科"\n')).toBe('间隔重复 - 维基百科');
    expect(parseWindowName('WM_NAME = "a "quoted" title"\n')).toBe('a "quoted" title');
  });
});

describe('readFrontmost on macOS', () => {
  it('answers the bundle identifier of the application in front', async () => {
    const run = runner({
      'lsappinfo front': 'ASN:0x0-0x1a01a:\n',
      'lsappinfo info -only bundleid ASN:0x0-0x1a01a:':
        '"CFBundleIdentifier"="com.apple.Safari"\n',
    });

    await expect(readFrontmost({ platform: 'darwin', run })).resolves.toEqual({
      facts: {
        app: 'com.apple.Safari',
        // Reading a title here would mean an Accessibility permission prompt.
        windowTitle: null,
      },
      withheld: false,
    });
  });

  it('answers nothing when the application is a password manager', async () => {
    const run = runner({
      'lsappinfo front': 'ASN:0x0-0x1a01a:\n',
      'lsappinfo info -only bundleid ASN:0x0-0x1a01a:':
        '"CFBundleIdentifier"="com.1password.1password"\n',
    });

    // Refused rather than merely unknown: nothing about this capture may be read.
    await expect(readFrontmost({ platform: 'darwin', run })).resolves.toEqual({
      facts: UNKNOWN_FRONT,
      withheld: true,
    });
  });

  it('answers nothing when the tool is missing', async () => {
    await expect(readFrontmost({ platform: 'darwin', run: runner({}) })).resolves.toEqual({
      facts: UNKNOWN_FRONT,
      withheld: false,
    });
  });
});

describe('readFrontmost on X11', () => {
  const answers = {
    'xprop -root -notype _NET_ACTIVE_WINDOW': '_NET_ACTIVE_WINDOW(WINDOW): window id # 0x3600007\n',
    'xprop -id 0x3600007 -notype WM_CLASS': 'WM_CLASS = "Navigator", "firefox"\n',
    'xprop -id 0x3600007 -notype _NET_WM_NAME': '_NET_WM_NAME = "间隔重复 - 维基百科"\n',
  };

  it('answers the application and the window title', async () => {
    await expect(readFrontmost({ platform: 'linux', run: runner(answers) })).resolves.toEqual({
      facts: { app: 'firefox', windowTitle: '间隔重复 - 维基百科' },
      withheld: false,
    });
  });

  it('does not read the title of an application it will not record', async () => {
    const run = runner({
      ...answers,
      'xprop -id 0x3600007 -notype WM_CLASS': 'WM_CLASS = "1password", "1password"\n',
    });

    await expect(readFrontmost({ platform: 'linux', run })).resolves.toEqual({
      facts: UNKNOWN_FRONT,
      withheld: true,
    });
    // The rule is about what may be read, not only about what may be stored.
    expect((run as unknown as { calls: string[] }).calls).not.toContain(
      'xprop -id 0x3600007 -notype _NET_WM_NAME',
    );
  });

  it('discards a private window even though its application is allowed', async () => {
    const run = runner({
      ...answers,
      'xprop -id 0x3600007 -notype _NET_WM_NAME': '_NET_WM_NAME = "无痕模式"\n',
    });

    await expect(readFrontmost({ platform: 'linux', run })).resolves.toEqual({
      facts: UNKNOWN_FRONT,
      withheld: true,
    });
  });
});

describe('readFrontmost elsewhere', () => {
  it('answers nothing on a platform it cannot ask', async () => {
    // Windows needs a native call; a PowerShell round trip costs more than the
    // whole budget, and a late field is worth less than an absent one.
    const run = vi.fn();
    await expect(readFrontmost({ platform: 'win32', run })).resolves.toEqual({
      facts: UNKNOWN_FRONT,
      withheld: false,
    });
    expect(run).not.toHaveBeenCalled();
  });

  it('gives up when the tool hangs', async () => {
    const hanging: CommandRunner = () => new Promise(() => undefined);

    await expect(readFrontmost({ platform: 'darwin', run: hanging, timeoutMs: 20 })).resolves.toEqual(
      { facts: UNKNOWN_FRONT, withheld: false },
    );
  });
});
