import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { WorkspaceContext, type Workspace } from '@/app/providers/workspace-context';
import { createMemoryStorage } from '@/shared/lib/storage';
import { useAiAssist } from './use-ai-assist';

/** A workspace whose only interesting property is the agent it prefers. */
const workspaceWith = (preferredAgent: string | null): Workspace => ({
  storage: createMemoryStorage(),
  status: 'memory',
  isSovereign: false,
  canConnectDirectory: false,
  settings: { journalGranularity: 'weekly', preferredAgent },
  connectDirectory: async () => false,
  updateSettings: async () => undefined,
});

/** Supplies the workspace the hook reads its preference from. */
const wrapperFor =
  (workspace: Workspace) =>
  ({ children }: { readonly children: ReactNode }) => (
    <WorkspaceContext.Provider value={workspace}>{children}</WorkspaceContext.Provider>
  );

/** Answers the bridge's run endpoint. */
const stubRun = () => {
  const fetchMock = vi.fn(async () => ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify({ text: '改好了', agent: 'codex' }),
  }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

/** The JSON body of the first request the hook made. */
const sentBody = (fetchMock: ReturnType<typeof stubRun>): unknown => {
  const call = fetchMock.mock.calls[0] as unknown as [string, { readonly body: string }];
  return JSON.parse(call[1].body);
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('useAiAssist', () => {
  it('lets the bridge choose when the workspace has no preference', async () => {
    const fetchMock = stubRun();
    const { result } = renderHook(() => useAiAssist(), {
      wrapper: wrapperFor(workspaceWith(null)),
    });

    await act(async () => {
      await result.current.run('润色这段');
    });

    expect(sentBody(fetchMock)).toEqual({ prompt: '润色这段' });
  });

  it("runs the workspace's preferred agent", async () => {
    const fetchMock = stubRun();
    const { result } = renderHook(() => useAiAssist(), {
      wrapper: wrapperFor(workspaceWith('claude')),
    });

    await act(async () => {
      await result.current.run('润色这段');
    });

    expect(sentBody(fetchMock)).toEqual({ prompt: '润色这段', agent: 'claude' });
  });

  it('reports a failure when the user asked for the work', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('offline');
      }),
    );
    const { result } = renderHook(() => useAiAssist(), {
      wrapper: wrapperFor(workspaceWith(null)),
    });

    await act(async () => {
      await result.current.run('润色这段');
    });

    expect(result.current.error).toContain('桥接没有响应');
  });

  it('stays silent when the work was nobody’s request', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('offline');
      }),
    );
    const { result } = renderHook(() => useAiAssist(), {
      wrapper: wrapperFor(workspaceWith(null)),
    });

    await act(async () => {
      await result.current.runQuietly('给这条建议标签');
    });

    // A background suggestion that failed is not news: no banner, and the
    // journal is not marked as busy either.
    expect(result.current.error).toBeNull();
    expect(result.current.isRunning).toBe(false);
  });
});
