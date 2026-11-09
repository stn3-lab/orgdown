import { describe, expect, it } from 'vitest';
import { createMemoryStorage, type StoragePort } from '@/shared/lib/storage';
import { withAdoptedNotes } from '@/shared/lib/workspace/adopted-notes';
import { isOwnFile, readWorkspaceFiles } from './workspace-files';

/** A workspace with one of everything an export has an opinion about. */
const seed = (): StoragePort =>
  createMemoryStorage({
    'notes/间隔重复.org': '#+TITLE: 间隔重复\n',
    'notes/图片.org': '#+TITLE: 图片\n\n[[file:journal/attachments/a.png]]\n',
    'journal/2026/2026-09-14.org': '#+TITLE: 2026-09-14\n',
    'journal/attachments/a.png': new Blob([Uint8Array.from([1, 2, 3])]),
    '.orgdown/config.json': '{"granularity":"weekly"}',
    '.orgdown/plugins/word-count/config.json': '{"token":"secret"}',
  });

describe('which files are the user’s own writing', () => {
  it('is the notes directory and the journal, attachments included', () => {
    expect(isOwnFile('notes/间隔重复.org')).toBe(true);
    expect(isOwnFile('journal/2026/2026-09-14.org')).toBe(true);
    expect(isOwnFile('journal/attachments/a.png')).toBe(true);
  });

  it('is not the application’s own state', () => {
    /*
     * `ADR-0180`: `.orgdown/` is settings, plugin configuration and caches — and
     * the one place in a workspace that can hold a token. An export that
     * guessed would be an export that leaks.
     */
    expect(isOwnFile('.orgdown/config.json')).toBe(false);
    expect(isOwnFile('.orgdown/plugins/word-count/config.json')).toBe(false);
    // And nothing else in the workspace is writing either.
    expect(isOwnFile('README.md')).toBe(false);
  });

  it('reads every own file, byte for byte', async () => {
    const { files, unreadable } = await readWorkspaceFiles(seed());

    expect(files.map((file) => file.path)).toEqual([
      'journal/2026/2026-09-14.org',
      'journal/attachments/a.png',
      'notes/图片.org',
      'notes/间隔重复.org',
    ]);
    expect(unreadable).toEqual([]);
    const image = files.find((file) => file.path === 'journal/attachments/a.png');
    // The image is not text and is not decoded into any: it is the same three
    // bytes that went in.
    expect([...(image?.bytes ?? [])]).toEqual([1, 2, 3]);
    const note = files.find((file) => file.path === 'notes/间隔重复.org');
    expect(new TextDecoder().decode(note?.bytes)).toBe('#+TITLE: 间隔重复\n');
  });

  it('says which files it could not read instead of dropping them quietly', async () => {
    /*
     * A file that is listed but unreadable is the one failure an export must not
     * hide: the user would find out when the archive mattered.
     */
    const storage = seed();
    const broken: StoragePort = {
      ...storage,
      list: async () => [...(await storage.list()), 'notes/走后门.org'],
      readBytes: async (path) =>
        path === 'notes/走后门.org' ? null : storage.readBytes(path),
    };

    const { files, unreadable } = await readWorkspaceFiles(broken);

    expect(unreadable).toEqual(['notes/走后门.org']);
    expect(files.map((file) => file.path)).not.toContain('notes/走后门.org');
  });
});

describe('an adopted Org folder', () => {
  it('exports the notes where they were written, not an empty notes directory', async () => {
    /*
     * `ADR-0293`: a folder kept in another program holds its `.org` files where
     * they already are. An export that only knew the two directories this
     * application writes would hand the user an archive without their notes in
     * it — the one thing an export must never do.
     */
    const storage = withAdoptedNotes(
      createMemoryStorage({
        'linux.org': '#+TITLE: Linux\n',
        'books/thinking.org': '#+TITLE: Thinking\n',
        'journal/2026/2026-10-31.org': '#+TITLE: 2026-10-31\n',
        'journal/attachments/a.png': new Blob([Uint8Array.from([1, 2, 3])]),
        '.orgdown/config.json': '{}',
        'photo.png': 'not text',
      }),
    );

    const { files, unreadable } = await readWorkspaceFiles(storage);

    expect(files.map((file) => file.path)).toEqual([
      'books/thinking.org',
      'journal/2026/2026-10-31.org',
      'journal/attachments/a.png',
      'linux.org',
    ]);
    expect(unreadable).toEqual([]);
    const note = files.find((file) => file.path === 'linux.org');
    expect(new TextDecoder().decode(note?.bytes)).toBe('#+TITLE: Linux\n');
  });

  it('exports native notes and adopted files together', async () => {
    const storage = withAdoptedNotes(
      createMemoryStorage({
        'notes/reading.org': '#+TITLE: Reading\n',
        'articles/history.org': '#+TITLE: History\n',
        'journal/2026/2026-10-31.org': '#+TITLE: 2026-10-31\n',
      }),
    );

    const { files } = await readWorkspaceFiles(storage);

    expect(files.map((file) => file.path)).toEqual([
      'articles/history.org',
      'journal/2026/2026-10-31.org',
      'notes/reading.org',
    ]);
  });
});
