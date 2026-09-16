import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '@/shared/lib/storage';
import { producedFilesPath, readProducedFiles, rememberProducedFiles } from './produced-files';

describe('the files a plugin produced', () => {
  it('remembers what it wrote, and reads it back', async () => {
    const storage = createMemoryStorage();

    await rememberProducedFiles(storage, 'word-count', ['journal/attachments/字数.md']);

    expect(await readProducedFiles(storage, 'word-count')).toEqual([
      'journal/attachments/字数.md',
    ]);
    // It lives beside the workspace, in the plugin's own folder (`ADR-0150`).
    expect(producedFilesPath('word-count')).toBe('.orgdown/plugins/word-count/produced.json');
    expect(await storage.readText('.orgdown/plugins/word-count/produced.json')).toContain(
      'journal/attachments/字数.md',
    );
  });

  it('adds to the list rather than replacing it', async () => {
    // A plugin that produces one file this time and another next time owns both.
    const storage = createMemoryStorage();
    await rememberProducedFiles(storage, 'p', ['a.md']);
    await rememberProducedFiles(storage, 'p', ['b.md', 'a.md']);

    expect(await readProducedFiles(storage, 'p')).toEqual(['a.md', 'b.md']);
  });

  it('writes nothing when there is nothing new', async () => {
    const storage = createMemoryStorage();
    await rememberProducedFiles(storage, 'p', ['a.md']);
    const before = await storage.readText(producedFilesPath('p'));

    await rememberProducedFiles(storage, 'p', ['a.md']);

    expect(await storage.readText(producedFilesPath('p'))).toBe(before);
  });

  it('reads anything unreadable as “nothing known”', async () => {
    /*
     * The consequence of an unreadable list is a plugin that cannot refresh what
     * it made — the state every plugin was in before `ADR-0150` — and not a
     * reason to refuse to run it.
     */
    const storage = createMemoryStorage({
      '.orgdown/plugins/p/produced.json': '{ not json',
      '.orgdown/plugins/q/produced.json': '{"not":"a list"}',
      '.orgdown/plugins/r/produced.json': '["a.md", 7, "  ", "b.md"]',
    });

    expect(await readProducedFiles(storage, 'p')).toEqual([]);
    expect(await readProducedFiles(storage, 'q')).toEqual([]);
    // Entries that are not paths are dropped; the paths that are there survive.
    expect(await readProducedFiles(storage, 'r')).toEqual(['a.md', 'b.md']);
    expect(await readProducedFiles(storage, 'never-written')).toEqual([]);
  });
});
