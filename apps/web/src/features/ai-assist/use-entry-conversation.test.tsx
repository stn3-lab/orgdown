import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { resolveJournalBucket } from '@orgdown/orgdown-core';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';
import { readConversation, writeConversation } from './model/conversation-store';
import { useEntryConversation } from './use-entry-conversation';

/**
 * Builds an entry reference.
 * @param content - Entry text.
 * @param id - Entry identifier.
 * @returns The reference.
 */
const entryRef = (content: string, id = 'entry-1'): JournalEntryRef => {
  const day = new Date(2026, 8, 13, 9, 0);
  return {
    bucket: resolveJournalBucket(day, 'weekly'),
    entry: {
      id,
      content,
      createdAt: day.toISOString(),
      updatedAt: day.toISOString(),
      sourceUrl: null,
      capturedFrom: null,
      capturedApp: null,
      capturedWindow: null,
      proposedBy: null,
      calendarUid: null,
      properties: new Map(),
      planning: null,
      day: '2026-09-13',
      headlineLevel: 1,
    },
  };
};

/** A runner that answers with a rewrite in a fenced block. */
const runnerAnswering = (text: string, agent = 'codex') =>
  vi.fn<(prompt: string) => Promise<{ text: string; agent: string }>>(async () => ({ text, agent }));

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useEntryConversation', () => {
  it('reads the stored conversation when an entry is opened', async () => {
    const storage = createMemoryStorage();
    await writeConversation(storage, 'entry-1', [{ role: 'user', text: '上次说到哪了' }]);

    const { result } = renderHook(() =>
      useEntryConversation({
        entry: entryRef('今天写得很平淡'),
        storage,
        run: runnerAnswering('ok'),
        onApply: async () => undefined,
        onClose: () => undefined,
      }),
    );

    await waitFor(() => expect(result.current.isHistoryLoaded).toBe(true));
    expect(result.current.turns).toEqual([{ role: 'user', text: '上次说到哪了' }]);
  });

  it('sends the entry and the earlier turns, then keeps the answer', async () => {
    const storage = createMemoryStorage();
    const run = runnerAnswering('```\n更生动的一版\n```');
    const { result } = renderHook(() =>
      useEntryConversation({
        entry: entryRef('今天写得很平淡'),
        storage,
        run,
        onApply: async () => undefined,
        onClose: () => undefined,
      }),
    );

    await waitFor(() => expect(result.current.isHistoryLoaded).toBe(true));
    await act(async () => {
      result.current.send('写得生动一点');
    });

    await waitFor(() => expect(result.current.turns).toHaveLength(2));
    expect(run).toHaveBeenCalledTimes(1);
    const prompt = run.mock.calls[0][0];
    expect(prompt).toContain('今天写得很平淡');
    expect(prompt).toContain('用户：写得生动一点');

    expect(result.current.turns[1]).toEqual({
      role: 'agent',
      text: '```\n更生动的一版\n```',
      agent: 'codex',
    });
    // ADR-0009: the transcript survives a reload by living beside the workspace.
    await expect(readConversation(storage, 'entry-1')).resolves.toHaveLength(2);
  });

  it('keeps the question when the agent could not answer', async () => {
    const storage = createMemoryStorage();
    const { result } = renderHook(() =>
      useEntryConversation({
        entry: entryRef('今天写得很平淡'),
        storage,
        run: vi.fn(async () => null),
        onApply: async () => undefined,
        onClose: () => undefined,
      }),
    );

    await waitFor(() => expect(result.current.isHistoryLoaded).toBe(true));
    await act(async () => {
      result.current.send('改一下');
    });

    await waitFor(() => expect(result.current.isSending).toBe(false));
    // The failure itself is explained by the page's notice; nothing is invented
    // to fill the silence.
    expect(result.current.turns).toEqual([{ role: 'user', text: '改一下' }]);
  });

  it('ignores an empty instruction', async () => {
    const run = runnerAnswering('ok');
    const storage = createMemoryStorage();
    const { result } = renderHook(() =>
      useEntryConversation({
        entry: entryRef('x'),
        storage,
        run,
        onApply: async () => undefined,
        onClose: () => undefined,
      }),
    );

    await waitFor(() => expect(result.current.isHistoryLoaded).toBe(true));
    // An empty instruction is not a turn: nothing is sent, nothing is stored.
    result.current.send('   ');
    expect(run).not.toHaveBeenCalled();
    expect(result.current.turns).toEqual([]);
  });

  it('applies a chosen version through the entry writer', async () => {
    const onApply = vi.fn(async () => undefined);
    const storage = createMemoryStorage();
    const { result } = renderHook(() =>
      useEntryConversation({
        entry: entryRef('今天写得很平淡'),
        storage,
        run: runnerAnswering('ok'),
        onApply,
        onClose: () => undefined,
      }),
    );

    await waitFor(() => expect(result.current.isHistoryLoaded).toBe(true));
    result.current.apply('更生动的一版');

    await waitFor(() => expect(onApply).toHaveBeenCalledWith(expect.anything(), '更生动的一版'));
  });

  it('closes when asked', async () => {
    const onClose = vi.fn();
    const storage = createMemoryStorage();
    const { result } = renderHook(() =>
      useEntryConversation({
        entry: entryRef('x'),
        storage,
        run: runnerAnswering('ok'),
        onApply: async () => undefined,
        onClose,
      }),
    );

    await waitFor(() => expect(result.current.isHistoryLoaded).toBe(true));
    act(() => {
      result.current.close();
    });

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
