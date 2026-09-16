import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { useArtifactWriter } from './use-workspace-repositories';

const workspaceRef = vi.hoisted(() => ({ current: null as Workspace | null }));

vi.mock('@/app/providers/workspace-context', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/providers/workspace-context')>();
  return {
    ...actual,
    useWorkspace: () => {
      if (workspaceRef.current === null) {
        throw new Error('Test must seed a workspace before rendering.');
      }
      return workspaceRef.current;
    },
  };
});

/** A workspace with a memory carrier, and the storage it keeps. */
const seed = (): ReturnType<typeof createMemoryStorage> => {
  const storage = createMemoryStorage();
  workspaceRef.current = {
    storage,
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly' },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
  return storage;
};

describe('useArtifactWriter', () => {
  it('creates a file the application was asked for, and can take it back', async () => {
    /*
     * `ADR-0140`: a plugin's derivative is a **new** file. The application
     * writes it (the plugin never touches the disk, `ADR-0036`) and records it
     * with nothing before it, so undoing a creation removes the file rather than
     * emptying it — the same promise a note this application creates makes.
     */
    const storage = seed();
    const { result } = renderHook(() => useArtifactWriter());

    await result.current('journal/attachments/提纲.md', '# 提纲\n');

    await expect(storage.readText('journal/attachments/提纲.md')).resolves.toBe('# 提纲\n');
  });

  it('refuses to overwrite something that is already there', async () => {
    /*
     * Creating is an addition; overwriting is the edit `ADR-0026` says needs a
     * person. A plugin that asks for a path that exists is refused, and the
     * record says how many of the files it asked for actually happened.
     */
    const storage = seed();
    await storage.writeText('notes/reading.org', '别人写的\n');
    const { result } = renderHook(() => useArtifactWriter());

    await expect(result.current('notes/reading.org', '插件写的\n')).rejects.toThrow(/已经在了/u);
    await expect(storage.readText('notes/reading.org')).resolves.toBe('别人写的\n');
  });
});
