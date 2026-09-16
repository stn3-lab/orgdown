import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '@/shared/lib/storage';
import {
  THEMES_FILE,
  THEME_MEMORY_DAYS,
  forgetThemes,
  readStoredThemes,
  rememberThemes,
} from './theme-store';

const now = new Date(2026, 8, 16, 10, 0);

describe('the names the workspace has been given', () => {
  it('round-trips a naming, with who made it and when', async () => {
    const storage = createMemoryStorage({});

    await rememberThemes(
      storage,
      {
        at: now.toISOString(),
        agent: 'codex',
        readCount: 4,
        rows: [{ id: '重复', name: '间隔重复', why: '你一直在琢磨复习的节奏' }],
      },
      { now },
    );

    await expect(readStoredThemes(storage, { now })).resolves.toEqual({
      at: now.toISOString(),
      agent: 'codex',
      readCount: 4,
      rows: [{ id: '重复', name: '间隔重复', why: '你一直在琢磨复习的节奏' }],
    });
  });

  it('drops a row that names nothing', async () => {
    /*
     * The name is what the card's button writes into the files. A row without
     * one could only be drawn as the rules' own answer again, which needs no
     * remembering — so it is not a suggestion, and the answer it leaves empty
     * reads as nothing remembered.
     */
    const storage = createMemoryStorage({
      [THEMES_FILE]: `${JSON.stringify({
        version: 1,
        entries: {
          workspace: {
            at: now.toISOString(),
            agent: 'codex',
            readCount: 2,
            rows: [{ id: '重复', name: '  ', why: '说了原因但没起名' }],
          },
        },
      })}\n`,
    });

    await expect(readStoredThemes(storage, { now })).resolves.toBeNull();
  });

  it('forgets the naming, and reads an old one as gone', async () => {
    const storage = createMemoryStorage({});
    await rememberThemes(
      storage,
      { at: now.toISOString(), agent: 'codex', readCount: 1, rows: [{ id: '词', name: '主题', why: '' }] },
      { now },
    );
    await forgetThemes(storage, { now });
    await expect(readStoredThemes(storage, { now })).resolves.toBeNull();

    // The window is the file's rule, and the caller brings the clock.
    const old = new Date(now.getTime() - (THEME_MEMORY_DAYS + 1) * 24 * 60 * 60 * 1000);
    await rememberThemes(
      storage,
      { at: old.toISOString(), agent: 'codex', readCount: 1, rows: [{ id: '词', name: '主题', why: '' }] },
      { now: old },
    );
    await expect(readStoredThemes(storage, { now })).resolves.toBeNull();
  });
});
