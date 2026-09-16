import { describe, expect, it } from 'vitest';
import { isCaptureShortcut } from '@orgdown/orgdown-core';
import { chordFromKeyEvent, describeChord } from './capture-chord';

/** A key press, with everything unset unless the case says otherwise. */
const press = (
  key: string,
  modifiers: Partial<{ meta: boolean; ctrl: boolean; alt: boolean; shift: boolean }> = {},
) => ({
  key,
  metaKey: modifiers.meta ?? false,
  ctrlKey: modifiers.ctrl ?? false,
  altKey: modifiers.alt ?? false,
  shiftKey: modifiers.shift ?? false,
});

describe('recording a chord', () => {
  it('writes the modifiers the shell can register on either platform', () => {
    // One string, registered by the shell wherever it runs: a chord that only
    // worked on the machine that recorded it would make the setting a trap.
    expect(chordFromKeyEvent(press('i', { meta: true, shift: true }))).toBe(
      'CommandOrControl+Shift+I',
    );
    expect(chordFromKeyEvent(press('i', { ctrl: true, shift: true }))).toBe(
      'CommandOrControl+Shift+I',
    );
    expect(chordFromKeyEvent(press('k', { meta: true }))).toBe('CommandOrControl+K');
    expect(chordFromKeyEvent(press('j', { meta: true, alt: true }))).toBe(
      'CommandOrControl+Alt+J',
    );
  });

  it('keeps the names of the keys a person would actually choose', () => {
    expect(chordFromKeyEvent(press(' ', { meta: true, shift: true }))).toBe(
      'CommandOrControl+Shift+Space',
    );
    expect(chordFromKeyEvent(press('ArrowUp', { meta: true }))).toBe('CommandOrControl+Up');
    expect(chordFromKeyEvent(press('Enter', { meta: true }))).toBe('CommandOrControl+Return');
  });

  it('lets a function key stand alone, and refuses a bare letter', () => {
    // Registering `I` globally would take that key from every application on the
    // machine, and no user who typed it into a settings field meant that.
    expect(chordFromKeyEvent(press('F5'))).toBe('F5');
    expect(chordFromKeyEvent(press('i'))).toBeNull();
    expect(chordFromKeyEvent(press('i', { shift: true }))).toBe('Shift+I');
  });

  it('says nothing while the user is still holding a modifier', () => {
    for (const key of ['Meta', 'Control', 'Alt', 'Shift']) {
      expect(chordFromKeyEvent(press(key, { meta: true })), key).toBeNull();
    }
  });

  it('produces only chords the shell would accept', () => {
    // The recorder and the file agree by construction: what this makes is handed
    // to Electron by the shell, and a chord it cannot register fails when the
    // user presses it, where nobody is looking.
    for (const press_ of [
      press('i', { meta: true, shift: true }),
      press('F5'),
      press('5', { ctrl: true, alt: true }),
      press('ArrowDown', { ctrl: true, shift: true }),
    ]) {
      expect(isCaptureShortcut(chordFromKeyEvent(press_)), JSON.stringify(press_)).toBe(true);
    }
  });
});

describe('reading a chord', () => {
  it('shows the keys rather than the spelling', () => {
    expect(describeChord('CommandOrControl+Shift+I')).toBe('⌘⇧I');
    expect(describeChord('CommandOrControl+Alt+J')).toBe('⌘⌥J');
    expect(describeChord('F5')).toBe('F5');
  });
});
