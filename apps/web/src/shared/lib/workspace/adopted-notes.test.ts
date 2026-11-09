import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '@/shared/lib/storage';
import { withAdoptedNotes } from './adopted-notes';

/** A carrier holding an Org folder somebody has been keeping in another program. */
const emacsFolder = () => {
  const raw = createMemoryStorage({
    'linux.org': '#+TITLE: Linux\n',
    'books/thinking.org': '#+TITLE: Thinking\n',
    'journal/2026/2026-10-31.org': '#+TITLE: 2026-10-31\n',
    '.git/config.org': 'not a note',
    'photo.png': 'not text',
  });
  return { raw, storage: withAdoptedNotes(raw) };
};

describe('withAdoptedNotes', () => {
  it('lists an adopted folder as the notes the rest of the product expects', async () => {
    const { storage } = emacsFolder();

    expect(await storage.list('notes')).toEqual([
      'notes/linux.org',
      'notes/thinking.org',
    ]);
  });

  it('reads and writes the file where it really is', async () => {
    const { raw, storage } = emacsFolder();

    expect(await storage.readText('notes/thinking.org')).toBe('#+TITLE: Thinking\n');
    await storage.writeText('notes/thinking.org', '#+TITLE: Thinking\n\nmore\n');

    expect(await raw.readText('books/thinking.org')).toBe('#+TITLE: Thinking\n\nmore\n');
    // The note was written where it lives, not into a directory that did not exist.
    expect(await raw.list('notes')).toEqual([]);
  });

  it('creates a note at the root of an adopted folder', async () => {
    const { raw, storage } = emacsFolder();

    await storage.writeText('notes/new.org', '#+TITLE: New\n');

    expect(await raw.readText('new.org')).toBe('#+TITLE: New\n');
    // And it is a note the folder reads back, still without a `notes/`.
    expect(await raw.list('notes')).toEqual([]);
    expect(await storage.list('notes')).toContain('notes/new.org');
  });

  it('removes the note that is there, not a path under notes/', async () => {
    const { raw, storage } = emacsFolder();

    await storage.remove('notes/linux.org');

    expect(await raw.readText('linux.org')).toBeNull();
  });

  it('answers the modification time of the file that exists', async () => {
    const { raw, storage } = emacsFolder();
    await raw.writeText('books/thinking.org', '#+TITLE: Thinking\n');

    expect(await storage.modifiedAt?.('notes/thinking.org')).toBe(await raw.modifiedAt?.('books/thinking.org'));
  });

  it('resolves an attachment link against the note file that really exists', async () => {
    const { storage } = emacsFolder();

    expect(await storage.resolvePath?.('diagram.png', 'notes/thinking.org')).toBe(
      'books/diagram.png',
    );
  });

  it('leaves every other directory alone', async () => {
    const { storage } = emacsFolder();

    expect(await storage.list('journal')).toEqual(['journal/2026/2026-10-31.org']);
    expect(await storage.readText('.git/config.org')).toBe('not a note');
    expect(await storage.readText('photo.png')).toBe('not text');
  });

  it('keeps a workspace’s own notes and also carries its other Org files', async () => {
    const raw = createMemoryStorage({
      'notes/reading.org': '#+TITLE: Reading\n',
      'notes/dropped.md': 'text',
      'stray.org': '#+TITLE: Stray\n',
    });
    const storage = withAdoptedNotes(raw);

    expect(await storage.list('notes')).toEqual([
      'notes/dropped.md',
      'notes/reading.org',
      'notes/stray.org',
    ]);
    expect(await storage.readText('notes/reading.org')).toBe('#+TITLE: Reading\n');
    expect(await storage.readText('notes/stray.org')).toBe('#+TITLE: Stray\n');

    // A note created here goes into `notes/`, the layout this application writes.
    await storage.writeText('notes/fresh.org', '#+TITLE: Fresh\n');
    expect(await raw.readText('notes/fresh.org')).toBe('#+TITLE: Fresh\n');
  });
});
