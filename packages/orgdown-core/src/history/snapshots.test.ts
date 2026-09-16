import { describe, expect, it } from 'vitest';
import {
  formatVersionMark,
  isSnapshotSubject,
  parseVersionMark,
  SNAPSHOT_DIRECTORY,
  SNAPSHOT_LIMIT,
  snapshotPath,
  snapshotsToPrune,
  snapshotStamp,
  snapshotTimes,
  versionMarkOf,
  versionMarkPath,
  snapshotOfMark,
} from './snapshots.ts';

describe('snapshot locations', () => {
  it('keeps one document’s versions together, under the workspace', () => {
    const at = Date.UTC(2026, 8, 14, 1, 15, 0);

    expect(snapshotStamp(at)).toBe('2026-09-14T011500Z');
    expect(snapshotPath('notes/reading.org', at)).toBe(
      '.orgdown/history/notes/reading.org/2026-09-14T011500Z.org',
    );
    expect(SNAPSHOT_DIRECTORY).toBe('.orgdown/history');
  });

  it('sorts by name, so the newest version is also the last one', () => {
    // No metadata is needed to find the newest snapshot: the name says it.
    const older = snapshotStamp(Date.UTC(2026, 8, 14, 1, 15, 0));
    const newer = snapshotStamp(Date.UTC(2026, 8, 14, 2, 0, 0));

    expect([older, newer].sort()).toEqual([older, newer]);
  });

  it('snapshots documents, and nothing the user did not write', () => {
    expect(isSnapshotSubject('notes/reading.org')).toBe(true);
    expect(isSnapshotSubject('journal/2026/2026-09-14.org')).toBe(true);
    // Configuration, conversations and the snapshots themselves have no past
    // worth showing anybody.
    expect(isSnapshotSubject('.orgdown/config.json')).toBe(false);
    expect(isSnapshotSubject('.orgdown/ai/entry.json')).toBe(false);
    expect(isSnapshotSubject('.orgdown/history/notes/reading.org/x.org')).toBe(false);
    expect(isSnapshotSubject('journal/attachments/a.png')).toBe(false);
  });
});

describe('snapshotTimes', () => {
  const path = 'notes/reading.org';

  it('reads the times back, oldest first', () => {
    const paths = [
      snapshotPath(path, Date.UTC(2026, 8, 14, 2, 0, 0)),
      snapshotPath(path, Date.UTC(2026, 8, 14, 1, 15, 0)),
    ];

    expect(snapshotTimes(paths, path)).toEqual([
      Date.UTC(2026, 8, 14, 1, 15, 0),
      Date.UTC(2026, 8, 14, 2, 0, 0),
    ]);
  });

  it('ignores anything that is not a snapshot of this document', () => {
    const paths = [
      snapshotPath(path, Date.UTC(2026, 8, 14, 1, 15, 0)),
      '.orgdown/history/notes/reading.org/notes.org',
      '.orgdown/history/notes/other.org/2026-09-14T011500Z.org',
      '.orgdown/history/notes/reading.org/手写的.txt',
    ];

    expect(snapshotTimes(paths, path)).toHaveLength(1);
  });
});

describe('snapshotsToPrune', () => {
  const path = 'notes/reading.org';
  const times = Array.from({ length: SNAPSHOT_LIMIT + 3 }, (_, index) =>
    snapshotPath(path, Date.UTC(2026, 8, 14, 1, 0, 0) + index * 60_000),
  );

  it('drops the oldest, keeping the newest few', () => {
    const pruned = snapshotsToPrune(times, path);

    expect(pruned).toHaveLength(3);
    expect(pruned[0]).toBe(times[0]);
  });

  it('keeps everything while there is room', () => {
    expect(snapshotsToPrune(times.slice(0, 3), path)).toEqual([]);
  });

  it('never touches another document’s versions', () => {
    const mixed = [...times, snapshotPath('notes/other.org', Date.UTC(2026, 8, 14, 1, 0, 0))];

    expect(snapshotsToPrune(mixed, path)).toHaveLength(3);
  });

  it('never deletes a version somebody named', () => {
    /*
     * A milestone is a decision, not a by-product of saving: the count keeps the
     * newest few *automatic* versions, and the named one stays whatever the
     * count says (`F-OE-012` US-OE-012.1).
     */
    const oldest = times[0] as string;

    expect(snapshotsToPrune(times, path, SNAPSHOT_LIMIT, [oldest])).toEqual(
      expect.not.arrayContaining([oldest]),
    );
    // The other two oldest still go: only the named one is protected.
    expect(snapshotsToPrune(times, path, SNAPSHOT_LIMIT, [oldest])).toHaveLength(2);
  });
});

describe('the name of a version', () => {
  const at = Date.UTC(2026, 8, 14, 1, 15, 0);
  const path = 'notes/reading.org';

  it('lives beside the version it names, not inside it', () => {
    /*
     * A snapshot is the document as it stood (`ADR-0002`): a file that claimed to
     * be the note's own text with a title line added would be a lie about
     * somebody's material.
     */
    expect(versionMarkPath(path, at)).toBe(
      '.orgdown/history/notes/reading.org/2026-09-14T011500Z.version',
    );
    expect(versionMarkOf(snapshotPath(path, at))).toBe(versionMarkPath(path, at));
    // And back again, which is how a name whose version is gone is found.
    expect(snapshotOfMark(versionMarkPath(path, at))).toBe(snapshotPath(path, at));
  });

  it('round-trips a name and a description', () => {
    const mark = { name: '初稿完成', description: '三节都写完了，还差例子。' };

    expect(parseVersionMark(formatVersionMark(mark))).toEqual(mark);
  });

  it('keeps a name with no description', () => {
    expect(parseVersionMark(formatVersionMark({ name: ' 初稿 ', description: '  ' }))).toEqual({
      name: '初稿',
      description: '',
    });
  });

  it('answers nothing for a version nobody named', () => {
    // An automatic version is not a named one, and inventing a name for it is
    // worse than showing the time it was taken.
    expect(parseVersionMark(null)).toBeNull();
    expect(parseVersionMark('')).toBeNull();
    expect(parseVersionMark('   \n\n别的什么')).toBeNull();
  });

  it('reads a file written by hand, description and all', () => {
    expect(parseVersionMark('里程碑\n\n第一版给别人看过的稿子\n第二行也算描述\n')).toEqual({
      name: '里程碑',
      description: '第一版给别人看过的稿子\n第二行也算描述',
    });
  });
});
