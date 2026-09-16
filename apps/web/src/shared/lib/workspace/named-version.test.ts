import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '@/shared/lib/storage';
import { saveNamedVersion } from './named-version';
import { withSnapshots } from './snapshot-storage';

const at = Date.UTC(2026, 8, 14, 1, 15, 0);
const HISTORY = '.orgdown/history/notes/reading.org';

describe('saveNamedVersion', () => {
  it('keeps what is on disk now, with the name beside it', async () => {
    const storage = withSnapshots(createMemoryStorage({ 'notes/reading.org': '初稿完成的样子' }));

    const saved = await saveNamedVersion(
      storage,
      'notes/reading.org',
      { name: '初稿完成', description: '三节都写完了。' },
      () => at,
    );

    expect(saved).toBe(true);
    await expect(storage.readText(`${HISTORY}/2026-09-14T011500Z.org`)).resolves.toBe(
      '初稿完成的样子',
    );
    await expect(storage.readText(`${HISTORY}/2026-09-14T011500Z.version`)).resolves.toBe(
      '初稿完成\n\n三节都写完了。\n',
    );
  });

  it('does not version the version it just kept', async () => {
    /*
     * The snapshot directory is not a snapshot subject (`ADR-0022`), which is
     * what keeps naming a version from multiplying versions of the history.
     */
    const storage = withSnapshots(createMemoryStorage({ 'notes/reading.org': '正文' }));

    await saveNamedVersion(storage, 'notes/reading.org', { name: '一稿', description: '' }, () => at);

    await expect(storage.list('.orgdown/history/notes/reading.org')).resolves.toEqual([
      `${HISTORY}/2026-09-14T011500Z.org`,
      `${HISTORY}/2026-09-14T011500Z.version`,
    ]);
  });

  it('refuses a version with no name', async () => {
    const storage = withSnapshots(createMemoryStorage({ 'notes/reading.org': '正文' }));

    // An unnamed version is an automatic one; the time already says when.
    await expect(
      saveNamedVersion(storage, 'notes/reading.org', { name: '   ', description: '' }, () => at),
    ).resolves.toBe(false);
    await expect(storage.list('.orgdown/history')).resolves.toEqual([]);
  });

  it('refuses to name a note that is not there', async () => {
    const storage = withSnapshots(createMemoryStorage());

    await expect(
      saveNamedVersion(storage, 'notes/gone.org', { name: '里程碑', description: '' }, () => at),
    ).resolves.toBe(false);
  });

  it('says it failed rather than throwing when the carrier cannot write', async () => {
    const base = createMemoryStorage({ 'notes/reading.org': '正文' });
    const broken = {
      ...base,
      writeText: async (path: string, text: string) => {
        if (path.includes('.orgdown/history')) {
          throw new Error('磁盘满了');
        }
        await base.writeText(path, text);
      },
    };

    // History is a convenience; failing to keep it must not take the note with
    // it (`ADR-0022`).
    await expect(
      saveNamedVersion(broken, 'notes/reading.org', { name: '里程碑', description: '' }, () => at),
    ).resolves.toBe(false);
  });
});
