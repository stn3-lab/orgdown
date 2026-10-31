import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useRequest } from 'ahooks';
import { createJournalEntry, appendJournalEntry, resolveJournalBucket } from '@orgdown/orgdown-core';
import { createMemoryStorage, type StoragePort } from '@/shared/lib/storage';
import { withOwnWrites } from '@/shared/lib/workspace/own-writes';
import type { Workspace } from './workspace-context';
import { useExternalChangeWatch } from './use-external-change-watch';
import { useJournalRepository, useWorkspaceRevision } from './use-workspace-repositories';

/*
 * The revision is read through the same context the application uses, so the
 * test observes exactly what a view observes.
 */
const workspaceRef = vi.hoisted(() => ({ current: null as Workspace | null }));

vi.mock('./workspace-context', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./workspace-context')>();
  return {
    ...actual,
    useWorkspace: () => {
      if (workspaceRef.current === null) {
        throw new Error('Test must set a workspace before rendering.');
      }
      return workspaceRef.current;
    },
  };
});

/** A carrier that can be changed from outside, as a granted folder can. */
const watchable = () => {
  let stamp = 'one';
  const storage = Object.assign(createMemoryStorage(), {
    fingerprint: async () => stamp,
  }) as StoragePort;

  return { storage, change: (next: string) => (stamp = next) };
};

const pointAtWorkspace = (storage: StoragePort) => {
  workspaceRef.current = {
    storage,
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly' },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
};

/** Renders the watcher and the counter it is supposed to move. */
const setUp = (storage: StoragePort, intervalMs = 1_000) => {
  pointAtWorkspace(storage);
  return renderHook(() => {
    useExternalChangeWatch(storage, intervalMs);
    return useWorkspaceRevision();
  });
};

afterEach(() => {
  vi.useRealTimers();
  workspaceRef.current = null;
});

describe('useExternalChangeWatch', () => {
  it('says nothing about a carrier nothing else can write', () => {
    const { result } = setUp(createMemoryStorage());

    // Memory has no fingerprint: there is nothing to compare and no timer.
    expect(result.current).toBe(0);
  });

  it('bumps the workspace revision when the files change elsewhere', async () => {
    vi.useFakeTimers();
    const { storage, change } = watchable();
    const { result } = setUp(storage);

    // The first reading is the baseline, not a change.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(result.current).toBe(0);

    change('two');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });

    expect(result.current).toBe(1);
  });

  it('says nothing about a change this window made itself', async () => {
    vi.useFakeTimers();
    const { storage: inner, change } = watchable();
    const storage = withOwnWrites(inner);
    const { result } = setUp(storage);

    // The baseline, before anything is written.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });

    /*
     * Saving a note moves the folder's stamp exactly as an edit in Emacs would
     * (`ADR-0294`). The carrier knows the write came from here, so the reader is
     * not told their own sentence changed elsewhere.
     */
    await storage.writeText('notes/reading.org', '#+TITLE: Reading\n');
    change('two');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(result.current).toBe(0);

    // A change nobody here made is still news.
    change('three');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(result.current).toBe(1);
  });

  it('stays quiet while the fingerprint is the same', async () => {
    vi.useFakeTimers();
    const { storage } = watchable();
    const { result } = setUp(storage);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });

    // Polling is not changing: nothing moved, so nothing is rebuilt and no view
    // flickers under the user.
    expect(result.current).toBe(0);
  });

  it('checks when the window is focused, rather than waiting for the timer', async () => {
    vi.useFakeTimers();
    const { storage, change } = watchable();
    const { result } = setUp(storage, 60_000);

    // The baseline reading has to land first, or focus has nothing to compare.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    change('two');
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      await vi.advanceTimersByTimeAsync(0);
    });

    // Coming back to the window is the moment a stale view is most obvious.
    expect(result.current).toBe(1);
  });

  it('survives a folder it cannot read this second', async () => {
    vi.useFakeTimers();
    const storage = Object.assign(createMemoryStorage(), {
      fingerprint: async () => {
        throw new Error('permission lost for a moment');
      },
    }) as StoragePort;
    const { result } = setUp(storage);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });

    // The views keep what they have; the next check tries again.
    expect(result.current).toBe(0);
  });

  it('makes a view read the workspace again, the way a write does', async () => {
    vi.useFakeTimers();
    const { storage, change } = watchable();
    pointAtWorkspace(storage);

    /*
     * A view that follows the revision, wired the way the sidebar wires it —
     * and then a file written by somebody else.
     */
    const { result } = renderHook(() => {
      useExternalChangeWatch(storage, 1_000);
      const revision = useWorkspaceRevision();
      const repository = useJournalRepository();
      return useRequest(async () => repository.stats(), { refreshDeps: [revision] });
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(result.current.data?.entries).toBe(0);

    const at = new Date(2026, 8, 14, 9, 15);
    const bucket = resolveJournalBucket(at, 'weekly');
    const entry = createJournalEntry('written in Emacs', { id: 'external-1', now: at.toISOString() });
    if (entry === null) {
      throw new Error('Fixture entry must not be empty.');
    }
    await storage.writeText(bucket.path, appendJournalEntry('', entry, bucket));
    change('two');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });

    // The entry made outside the application is in the summary, without a
    // reload and without anything having been written from here.
    expect(result.current.data?.entries).toBe(1);
  });
});
