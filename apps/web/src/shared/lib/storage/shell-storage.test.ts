import { describe, expect, it, vi } from 'vitest';
import { StorageError } from './types';
import {
  createShellStorage,
  isShellStorageAvailable,
  shellWorkspace,
  type ShellWorkspaceBridge,
} from './shell-storage';

/** A shell bridge over a folder that lives in a Map. */
const bridgeOver = (files: Record<string, string> = {}): ShellWorkspaceBridge & {
  readonly written: Record<string, string>;
} => {
  const written: Record<string, string> = {};
  return {
    written,
    read: async () => ({ path: '/Users/san/Notes', name: 'Notes' }),
    choose: async () => ({ path: '/Users/san/Notes', name: 'Notes' }),
    recent: async () => ({
      current: { path: '/Users/san/Notes', name: 'Notes' },
      folders: [{ path: '/Users/san/Notes', name: 'Notes' }],
    }),
    switchTo: async (path) => ({ path, name: path.split('/').pop() ?? path }),
    list: async (directory) =>
      Object.keys({ ...files, ...written })
        .filter((path) => (directory === undefined ? true : path.startsWith(`${directory}/`)))
        .sort(),
    readText: async (path) => files[path] ?? written[path] ?? null,
    writeText: async (path, text) => {
      written[path] = text;
    },
    readBytes: async () => new Uint8Array([1, 2, 3]),
    writeBytes: async () => undefined,
    remove: async (path) => {
      delete written[path];
    },
    modifiedAt: async () => 1_760_000_000_000,
    fingerprint: async () => 'stamps',
  };
};

describe('finding the shell', () => {
  it('is nothing at all in a browser', () => {
    expect(shellWorkspace({})).toBeNull();
    expect(isShellStorageAvailable({})).toBe(false);
  });

  it('is the bridge the shell put on the window', () => {
    const bridge = bridgeOver();
    const global = { orgdownShell: { workspace: bridge } };

    expect(shellWorkspace(global)).toBe(bridge);
    expect(isShellStorageAvailable(global)).toBe(true);
  });
});

describe('the shell as a storage port', () => {
  it('is a folder the user owns, whatever API reached it', async () => {
    const storage = createShellStorage(bridgeOver({ 'notes/a.org': '* a\n' }), {
      path: '/Users/san/Notes',
      name: 'Notes',
    });

    // The sovereignty promise is about the location, not about the browser API
    // that happened to reach it (`ADR-0002` decision 4).
    expect(storage.kind).toBe('directory');
    expect(storage.isSovereign).toBe(true);
    expect(storage.label).toBe('Notes');
  });

  it('reads, writes and lists through the shell', async () => {
    const bridge = bridgeOver({ 'notes/a.org': '* a\n' });
    const storage = createShellStorage(bridge, { path: '/w', name: 'Notes' });

    expect(await storage.readText('notes/a.org')).toBe('* a\n');
    expect(await storage.readText('notes/none.org')).toBeNull();

    await storage.writeText('notes/b.org', '* b\n');
    expect(bridge.written['notes/b.org']).toBe('* b\n');
    expect(await storage.list('notes')).toEqual(['notes/a.org', 'notes/b.org']);
  });

  it('carries attachments as blobs, which is what the rest of the app expects', async () => {
    const storage = createShellStorage(bridgeOver(), { path: '/w', name: 'Notes' });

    const blob = await storage.readBytes('journal/attachments/a.png');
    expect(blob).not.toBeNull();
    expect((blob as Blob).size).toBe(3);

    // Writing goes the other way, as bytes: the shell writes files, not blobs.
    const bytes = vi.fn(async () => undefined);
    const bridge = { ...bridgeOver(), writeBytes: bytes };
    await createShellStorage(bridge, { path: '/w', name: 'Notes' }).writeBytes(
      'journal/attachments/b.png',
      new Blob([new Uint8Array([9])]),
    );
    const [, written] = bytes.mock.calls[0] as unknown as [string, Uint8Array];
    expect(Array.from(written)).toEqual([9]);
  });

  it('reports a shell failure as a storage failure, with the path in it', async () => {
    const broken = {
      ...bridgeOver(),
      readText: async () => {
        throw new Error('EACCES');
      },
    };
    const storage = createShellStorage(broken, { path: '/w', name: 'Notes' });

    await expect(storage.readText('notes/a.org')).rejects.toBeInstanceOf(StorageError);
    await expect(storage.readText('notes/a.org')).rejects.toThrow(/notes\/a\.org/);
  });

  it('passes the carrier-level questions straight through', async () => {
    const storage = createShellStorage(bridgeOver(), { path: '/w', name: 'Notes' });

    // Both are optional on the port; the shell answers both, so the calls land.
    expect(await storage.modifiedAt?.('notes/a.org')).toBe(1_760_000_000_000);
    expect(await storage.fingerprint?.()).toBe('stamps');
  });
});
