import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '@/shared/lib/storage';
import {
  conversationFileName,
  conversationPath,
  parseConversation,
  readConversation,
  removeConversation,
  writeConversation,
} from './conversation-store';

describe('conversationFileName', () => {
  it('keeps an identifier readable', () => {
    expect(conversationFileName('6f1c7a2e-0000-4000-8000-abcdefabcdef')).toBe(
      '6f1c7a2e-0000-4000-8000-abcdefabcdef',
    );
  });

  it('cannot escape its directory', () => {
    // ADR-0009: a path built from user data is where traversal bugs live.
    expect(conversationFileName('../../etc/passwd')).toBe('etc-passwd');
    expect(conversationPath('../../etc/passwd')).toBe('.orgdown/ai/etc-passwd.json');
    expect(conversationFileName('..')).toBe('entry');
    expect(conversationFileName('')).toBe('entry');
  });
});

describe('parseConversation', () => {
  it('reads back the turns it wrote', () => {
    const turns = parseConversation(
      JSON.stringify({
        version: 1,
        entryId: 'a',
        turns: [
          { role: 'user', text: '写得生动点' },
          { role: 'agent', text: '好了', agent: 'codex' },
        ],
      }),
    );

    expect(turns).toEqual([
      { role: 'user', text: '写得生动点' },
      { role: 'agent', text: '好了', agent: 'codex' },
    ]);
  });

  it('loses the transcript rather than the workspace when the file is corrupt', () => {
    expect(parseConversation('not json')).toEqual([]);
    expect(parseConversation('{"turns":"nope"}')).toEqual([]);
    expect(parseConversation(null)).toEqual([]);
  });

  it('drops turns that are not usable and keeps the rest', () => {
    const turns = parseConversation(
      JSON.stringify({
        turns: [
          { role: 'system', text: 'ignored' },
          { role: 'user', text: 42 },
          { role: 'user', text: 'kept' },
        ],
      }),
    );

    expect(turns).toEqual([{ role: 'user', text: 'kept' }]);
  });
});

describe('read/write/removeConversation', () => {
  it('round-trips through the workspace carrier', async () => {
    const storage = createMemoryStorage();
    const turns = [{ role: 'user' as const, text: '第一轮' }];

    await writeConversation(storage, 'entry-1', turns);

    await expect(readConversation(storage, 'entry-1')).resolves.toEqual(turns);
    await expect(storage.readText(conversationPath('entry-1'))).resolves.toContain('"version": 1');
  });

  it('answers with an empty transcript when nothing was stored', async () => {
    await expect(readConversation(createMemoryStorage(), 'entry-1')).resolves.toEqual([]);
  });

  it('removes the transcript without touching anything else', async () => {
    const storage = createMemoryStorage();
    await writeConversation(storage, 'entry-1', [{ role: 'user', text: 'x' }]);

    await removeConversation(storage, 'entry-1');

    await expect(readConversation(storage, 'entry-1')).resolves.toEqual([]);
  });
});
