import { describe, expect, it } from 'vitest';
import { isFingerprintSubject } from './fingerprint.ts';

describe('isFingerprintSubject', () => {
  it('stamps the text, wherever in the folder it stands', () => {
    // An adopted Org folder keeps its notes at the root (`ADR-0293`).
    expect(isFingerprintSubject('linux.org')).toBe(true);
    expect(isFingerprintSubject('books/thinking.org')).toBe(true);
    expect(isFingerprintSubject('journal/2026/2026-10-31.org')).toBe(true);
  });

  it('leaves the application’s own directory out', () => {
    /*
     * Settings and version snapshots are written by this application itself;
     * stamping them reported every save as a change made elsewhere
     * (`ADR-0294`).
     */
    expect(isFingerprintSubject('.orgdown/config.json')).toBe(false);
    expect(isFingerprintSubject('.orgdown/history/notes/a.org/2026-10-31T000000Z.org')).toBe(false);
  });

  it('is not interested in files that are not text', () => {
    expect(isFingerprintSubject('photo.png')).toBe(false);
    expect(isFingerprintSubject('journal/attachments/a.png')).toBe(false);
  });
});
