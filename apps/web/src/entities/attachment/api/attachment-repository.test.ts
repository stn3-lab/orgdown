import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '@/shared/lib/storage';
import { withAdoptedNotes } from '@/shared/lib/workspace/adopted-notes';
import { createAttachmentRepository } from './attachment-repository';

const image = (value: string): Blob => new Blob([value], { type: 'image/png' });

describe('createAttachmentRepository', () => {
  it('reads a link relative to the note that wrote it', async () => {
    const storage = createMemoryStorage({
      'notes/2026/entry.org': '#+TITLE: Entry',
      'notes/2026/screenshot.png': image('relative'),
    });
    const repository = createAttachmentRepository(storage);

    await expect(
      repository.read('screenshot.png', { relativeTo: 'notes/2026/entry.org' }),
    ).resolves.toMatchObject({ type: 'image/png' });
  });

  it('falls back to a workspace-rooted attachment path', async () => {
    const storage = createMemoryStorage({
      'notes/entry.org': '#+TITLE: Entry',
      'journal/attachments/screenshot.png': image('rooted'),
    });
    const repository = createAttachmentRepository(storage);

    await expect(
      repository.read('journal/attachments/screenshot.png', {
        relativeTo: 'notes/entry.org',
      }),
    ).resolves.toMatchObject({ type: 'image/png' });
  });

  it('does not read a traversal target outside the workspace', async () => {
    const storage = createMemoryStorage({
      'notes/entry.org': '#+TITLE: Entry',
      'secret.png': image('secret'),
    });
    const repository = createAttachmentRepository(storage);

    await expect(
      repository.read('../../secret.png', { relativeTo: 'notes/entry.org' }),
    ).resolves.toBeNull();
  });

  it('uses an adopted note path before reading beside it', async () => {
    const storage = withAdoptedNotes(
      createMemoryStorage({
        'money/2026/entry.org': '#+TITLE: Entry',
        'money/2026/screenshot.png': image('adopted'),
      }),
    );
    const repository = createAttachmentRepository(storage);

    await expect(
      repository.read('screenshot.png', { relativeTo: 'notes/entry.org' }),
    ).resolves.toMatchObject({ type: 'image/png' });
  });
});
