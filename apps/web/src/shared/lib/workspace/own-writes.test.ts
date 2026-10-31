import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '@/shared/lib/storage';
import { ownWritesOf, withOwnWrites } from './own-writes';

describe('withOwnWrites', () => {
  it('starts at nothing, and counts each write made through it', async () => {
    const storage = withOwnWrites(createMemoryStorage());

    expect(ownWritesOf(storage)).toBe(0);

    await storage.writeText('notes/a.org', '#+TITLE: A\n');
    expect(ownWritesOf(storage)).toBe(1);

    await storage.writeBytes('journal/attachments/a.png', new Blob([new Uint8Array([1])]));
    await storage.remove('notes/a.org');
    expect(ownWritesOf(storage)).toBe(3);
  });

  it('does not count reading, and keeps the carrier it wraps', async () => {
    const inner = createMemoryStorage({ 'notes/a.org': '#+TITLE: A\n' });
    const storage = withOwnWrites(inner);

    expect(await storage.readText('notes/a.org')).toBe('#+TITLE: A\n');
    expect(await storage.list('notes')).toEqual(['notes/a.org']);
    expect(ownWritesOf(storage)).toBe(0);
    // The write landed where it would have: the wrapper is a counter, not a
    // second workspace.
    await storage.writeText('notes/b.org', '#+TITLE: B\n');
    expect(await inner.readText('notes/b.org')).toBe('#+TITLE: B\n');
  });

  it('counts each carrier on its own', async () => {
    const first = withOwnWrites(createMemoryStorage());
    const second = withOwnWrites(createMemoryStorage());

    await first.writeText('notes/a.org', 'a');
    await first.writeText('notes/b.org', 'b');

    expect(ownWritesOf(first)).toBe(2);
    expect(ownWritesOf(second)).toBe(0);
  });

  it('passes the optional half of the port through', async () => {
    const inner = Object.assign(createMemoryStorage(), {
      fingerprint: async () => 'stamps',
    });
    const storage = withOwnWrites(inner);

    expect(await storage.fingerprint?.()).toBe('stamps');
  });
});
