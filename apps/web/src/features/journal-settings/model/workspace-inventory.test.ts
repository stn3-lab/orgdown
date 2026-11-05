import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '@/shared/lib/storage';
import { readWorkspaceInventory } from './workspace-inventory';

describe('workspace inventory', () => {
  it('counts journal files, notes and attachments without counting an attachment as a journal file', async () => {
    const storage = createMemoryStorage({
      'journal/2026/2026-09-14.org': '* 09:00\n',
      'journal/2026/2026-09-21.org': '* 09:00\n',
      'journal/attachments/a.png': '',
      'notes/reading.org': '# reading\n',
      '.orgdown/config.json': '{}',
    });

    await expect(readWorkspaceInventory(storage)).resolves.toEqual({
      journalFiles: 2,
      notes: 1,
      attachments: 1,
    });
  });
});
