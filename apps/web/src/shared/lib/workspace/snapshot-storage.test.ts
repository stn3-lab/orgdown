import { describe, expect, it, vi } from 'vitest';
import { SNAPSHOT_LIMIT } from '@orgdown/orgdown-core';
import { createMemoryStorage } from '@/shared/lib/storage';
import { withSnapshots } from './snapshot-storage';

/** A carrier with a clock the test decides. */
const versioned = (files: Record<string, string> = {}) => {
  let clock = Date.UTC(2026, 8, 14, 1, 15, 0);
  const storage = withSnapshots(createMemoryStorage(files), () => (clock += 1000));
  return { storage, advance: () => clock };
};

describe('withSnapshots', () => {
  it('keeps what a document was, before it becomes something else', async () => {
    const { storage } = versioned({ 'notes/reading.org': '初稿' });

    await storage.writeText('notes/reading.org', '改过的稿子');

    await expect(storage.readText('notes/reading.org')).resolves.toBe('改过的稿子');
    await expect(
      storage.readText('.orgdown/history/notes/reading.org/2026-09-14T011501Z.org'),
    ).resolves.toBe('初稿');
  });

  it('keeps a deleted document too', async () => {
    const { storage } = versioned({ 'notes/reading.org': '删掉之前的样子' });

    await storage.remove('notes/reading.org');

    await expect(storage.readText('notes/reading.org')).resolves.toBeNull();
    // Deleting by mistake is the case the history exists for.
    await expect(
      storage.readText('.orgdown/history/notes/reading.org/2026-09-14T011501Z.org'),
    ).resolves.toBe('删掉之前的样子');
  });

  it('does not version a document that does not exist yet', async () => {
    const { storage } = versioned();

    await storage.writeText('notes/new.org', '第一次写下');

    // There is no earlier version of something that never existed, and an empty
    // snapshot would be a version nobody wrote.
    await expect(storage.list('.orgdown/history')).resolves.toEqual([]);
  });

  it('leaves configuration and conversations alone', async () => {
    const { storage } = versioned({ '.orgdown/config.json': '{"version":1}' });

    await storage.writeText('.orgdown/config.json', '{"version":1,"appearance":"light"}');

    await expect(storage.list('.orgdown/history')).resolves.toEqual([]);
  });

  it('keeps the newest versions and drops the oldest', async () => {
    const { storage } = versioned({ 'notes/reading.org': '第 0 版' });

    for (let index = 1; index <= SNAPSHOT_LIMIT + 2; index += 1) {
      await storage.writeText('notes/reading.org', `第 ${index} 版`);
    }

    const kept = await storage.list('.orgdown/history/notes/reading.org');

    expect(kept).toHaveLength(SNAPSHOT_LIMIT);
    // The oldest are the ones that went, so the first version is no longer here.
    expect(kept[0]).not.toBe('.orgdown/history/notes/reading.org/2026-09-14T011501Z.org');
  });

  it('never lets a failed snapshot stop the edit', async () => {
    const base = createMemoryStorage({ 'notes/reading.org': '初稿' });
    const storage = withSnapshots(
      {
        ...base,
        writeText: async (path, text) => {
          if (path.startsWith('.orgdown/history')) {
            throw new Error('ENOSPC');
          }
          await base.writeText(path, text);
        },
      },
      () => Date.UTC(2026, 8, 14, 1, 15, 0),
    );

    // History is a convenience; an edit that fails because it could not be
    // versioned is a worse outcome than an edit with one version fewer.
    await expect(storage.writeText('notes/reading.org', '改过的稿子')).resolves.toBeUndefined();
    await expect(base.readText('notes/reading.org')).resolves.toBe('改过的稿子');
  });

  it('carries the rest of the carrier through unchanged', async () => {
    const base = createMemoryStorage({ 'notes/reading.org': 'x' });
    const storage = withSnapshots(base);

    expect(storage.kind).toBe(base.kind);
    expect(storage.isSovereign).toBe(base.isSovereign);
    await expect(storage.readText('notes/reading.org')).resolves.toBe('x');
    expect(vi.isMockFunction(storage.list)).toBe(false);
  });

  it('sweeps away a name whose version is gone', async () => {
    /*
     * A version and its name are one thing (`F-OE-012`): a mark left behind by a
     * version somebody removed by hand is a name for nothing, and it would be
     * listed as a version that cannot be read.
     */
    const { storage } = versioned({ 'notes/reading.org': '第 0 版' });
    const directory = '.orgdown/history/notes/reading.org';

    await storage.writeText(`${directory}/2026-09-14T011500Z.version`, '起点\n');
    await storage.writeText('notes/reading.org', '改过的稿子');

    await expect(storage.readText(`${directory}/2026-09-14T011500Z.version`)).resolves.toBeNull();
    // The version it belonged to was never there; nothing else was touched.
    await expect(storage.readText(`${directory}/2026-09-14T011501Z.org`)).resolves.toBe(
      '第 0 版',
    );
  });

  it('keeps a named version while unnamed ones come and go', async () => {
    const { storage } = versioned({ 'notes/reading.org': '第 0 版' });

    // A milestone: the version at 011501Z, named by hand.
    await storage.writeText('.orgdown/history/notes/reading.org/2026-09-14T011501Z.version', '起点\n');
    for (let index = 1; index <= SNAPSHOT_LIMIT + 2; index += 1) {
      await storage.writeText('notes/reading.org', `第 ${index} 版`);
    }

    await expect(
      storage.readText('.orgdown/history/notes/reading.org/2026-09-14T011501Z.org'),
    ).resolves.toBe('第 0 版');
    await expect(
      storage.readText('.orgdown/history/notes/reading.org/2026-09-14T011501Z.version'),
    ).resolves.toBe('起点\n');
  });
});
