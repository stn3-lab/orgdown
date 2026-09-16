import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CAPTURE_SHORTCUTS,
  isCaptureShortcut,
  readActivityCapture,
  readCaptureShortcuts,
  readJournalGranularity,
  readTranscriberChoice,
  SETTINGS_FILE,
  transcriberArgs,
} from './settings.ts';

describe('readActivityCapture', () => {
  it('records nothing unless the workspace asked for it', () => {
    /*
     * `ADR-0152`: the one setting where a wrong guess records somebody's whole
     * day, so every failure — no file, a file somebody broke by hand, a value
     * that is not a boolean — is answered with "no".
     */
    expect(readActivityCapture(null)).toBe(false);
    expect(readActivityCapture('{ not json')).toBe(false);
    expect(readActivityCapture('{}')).toBe(false);
    expect(readActivityCapture('{"activityCapture":"yes"}')).toBe(false);
    expect(readActivityCapture('{"activityCapture":true}')).toBe(true);
    expect(readActivityCapture('{"activityCapture":false}')).toBe(false);
  });
});

describe('readJournalGranularity', () => {
  it('reads the granularity the workspace chose', () => {
    expect(readJournalGranularity('{"journalGranularity":"monthly"}')).toBe('monthly');
  });

  it('falls back to the default when there is no configuration', () => {
    expect(readJournalGranularity(null)).toBe('weekly');
  });

  it('falls back when the file is not JSON', () => {
    // A capture must land somewhere even if the user broke their settings by
    // hand; the file is recoverable, the thought is not.
    expect(readJournalGranularity('{ not json')).toBe('weekly');
  });

  it('falls back when the value is not a granularity', () => {
    expect(readJournalGranularity('{"journalGranularity":"hourly"}')).toBe('weekly');
    expect(readJournalGranularity('{"journalGranularity":7}')).toBe('weekly');
    expect(readJournalGranularity('[]')).toBe('weekly');
  });

  it('names the file the application also writes', () => {
    expect(SETTINGS_FILE).toBe('.orgdown/config.json');
  });
});

describe('isCaptureShortcut', () => {
  it('accepts a modifier and a key', () => {
    expect(isCaptureShortcut('CommandOrControl+Shift+I')).toBe(true);
    expect(isCaptureShortcut('Alt+Space')).toBe(true);
    expect(isCaptureShortcut('Cmd+Shift+S')).toBe(true);
  });

  it('accepts a function key on its own', () => {
    expect(isCaptureShortcut('F13')).toBe(true);
  });

  it('refuses a bare character', () => {
    /*
     * Registering `I` globally would take that key away from every application
     * on the machine, which no one typing a chord into a settings field meant.
     */
    expect(isCaptureShortcut('I')).toBe(false);
    expect(isCaptureShortcut('Enter')).toBe(false);
  });

  it('refuses nonsense', () => {
    expect(isCaptureShortcut('')).toBe(false);
    expect(isCaptureShortcut('Shift+')).toBe(false);
    expect(isCaptureShortcut('+I')).toBe(false);
    expect(isCaptureShortcut('Shift+Shift+I')).toBe(false);
    expect(isCaptureShortcut('Whatever+I')).toBe(false);
    expect(isCaptureShortcut(7)).toBe(false);
  });
});

describe('readCaptureShortcuts', () => {
  it('reads the chords the workspace chose', () => {
    expect(
      readCaptureShortcuts(
        '{"captureShortcuts":{"blank":"Alt+Shift+C","context":"Alt+Shift+V"}}',
      ),
    ).toEqual({ blank: 'Alt+Shift+C', context: 'Alt+Shift+V' });
  });

  it('falls back per chord, so a typo in one keeps the other', () => {
    // A capture that cannot be triggered at all is worse than one on defaults.
    expect(readCaptureShortcuts('{"captureShortcuts":{"blank":"I"}}')).toEqual({
      blank: DEFAULT_CAPTURE_SHORTCUTS.blank,
      context: DEFAULT_CAPTURE_SHORTCUTS.context,
    });
    expect(readCaptureShortcuts('{"captureShortcuts":{"blank":"Alt+C"}}')).toEqual({
      blank: 'Alt+C',
      context: DEFAULT_CAPTURE_SHORTCUTS.context,
    });
  });

  it('uses the defaults when there is nothing to read', () => {
    expect(readCaptureShortcuts(null)).toEqual(DEFAULT_CAPTURE_SHORTCUTS);
    expect(readCaptureShortcuts('{ not json')).toEqual(DEFAULT_CAPTURE_SHORTCUTS);
    expect(readCaptureShortcuts('{"journalGranularity":"monthly"}')).toEqual(
      DEFAULT_CAPTURE_SHORTCUTS,
    );
  });
});

describe('the transcriber the workspace names', () => {
  it('reads the program and its arguments, trimmed', () => {
    /*
     * `ADR-0164`: the program moved from an environment variable (which nobody
     * who installed the application can set) into the workspace file, and it is
     * read **here** because two sides need the same answer — the dialog that
     * offers it and the bridge that runs it.
     */
    expect(
      readTranscriberChoice(
        '{"transcriber":{"command":"  whisper-cli ","args":" -f {file} "}}',
      ),
    ).toEqual({ command: 'whisper-cli', args: '-f {file}' });
    // No arguments is a real answer: the recording's path is passed alone.
    expect(readTranscriberChoice('{"transcriber":{"command":"mlx_whisper"}}')).toEqual({
      command: 'mlx_whisper',
      args: '',
    });
  });

  it('treats everything it cannot read as nothing configured', () => {
    // A missing command is not a program: guessing one fails where nobody is
    // looking (`ADR-0012` §6).
    for (const text of [
      null,
      '{ not json',
      '{"transcriber":null}',
      '{"transcriber":"whisper-cli"}',
      '{"transcriber":[]}',
      '{"transcriber":{"args":"{file}"}}',
      '{"transcriber":{"command":"   "}}',
      '{"transcriber":{"command":42}}',
      '{"journalGranularity":"monthly"}',
    ]) {
      expect(readTranscriberChoice(text), JSON.stringify(text)).toBeNull();
    }
  });

  it('splits an argument line the same way for both carriers', () => {
    expect(transcriberArgs('-f {file} --output-txt -l zh')).toEqual([
      '-f',
      '{file}',
      '--output-txt',
      '-l',
      'zh',
    ]);
    // Empty is no arguments, not one empty argument.
    expect(transcriberArgs('')).toEqual([]);
    expect(transcriberArgs('   ')).toEqual([]);
  });
});
