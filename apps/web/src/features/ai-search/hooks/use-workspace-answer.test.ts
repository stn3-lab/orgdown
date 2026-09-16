import { describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useWorkspaceAnswer } from './use-workspace-answer';
import type { WorkspaceAnswerSource } from '@/ai/prompts/workspace-answer-prompt';

const SOURCE: WorkspaceAnswerSource = {
  reference: 'orgdown://note/reading',
  label: 'Reading notes',
  day: '',
  text: 'interval repetition works',
};

/** A runner that answers with the given text, and records the prompts. */
const runnerFor = (texts: readonly string[]) => {
  const prompts: string[] = [];
  let call = 0;
  const run = vi.fn(async (prompt: string) => {
    prompts.push(prompt);
    const text = texts[call] ?? texts.at(-1) ?? '';
    call += 1;
    return { text, agent: 'codex' };
  });
  return { run, prompts };
};

describe('useWorkspaceAnswer', () => {
  it('answers a question from the material it was given', async () => {
    const { run } = runnerFor(['间隔重复是有效的 [1]。']);
    const { result } = renderHook(() => useWorkspaceAnswer(run));

    await act(async () => {
      await result.current.ask('这周读了什么？', [SOURCE]);
    });

    expect(result.current.turns).toHaveLength(1);
    expect(result.current.answer?.text).toBe('间隔重复是有效的 [1]。');
    expect(result.current.answer?.sources).toEqual([SOURCE]);
  });

  it('carries the exchange so far into a follow-up, on the same material', async () => {
    const { run, prompts } = runnerFor(['第一点是这样的 [1]。', '第二点是那样的 [1]。']);
    const { result } = renderHook(() => useWorkspaceAnswer(run));

    await act(async () => {
      await result.current.ask('这周读了什么？', [SOURCE]);
    });
    await act(async () => {
      await result.current.followUp('那第二点呢？');
    });

    /*
     * A follow-up like "那第二点呢" has nothing to search with, so the material
     * stays and the earlier turns travel with the question.
     */
    await waitFor(() => expect(result.current.turns).toHaveLength(2));
    expect(prompts[1]).toContain('此前的对话：');
    expect(prompts[1]).toContain('用户：这周读了什么？');
    expect(prompts[1]).toContain('你：第一点是这样的 [1]。');
    expect(prompts[1]).toContain('问题：那第二点呢？');
    expect(prompts[1]).toContain('Reading notes');
  });

  describe('a follow-up that names something', () => {
    /** A second document, found by the follow-up's own search. */
    const FOUND: WorkspaceAnswerSource = {
      reference: 'orgdown://note/装修清单',
      label: '装修清单',
      day: '',
      text: '订窗帘，量尺寸',
    };

    it('searches for it, and leads the material with what it finds', async () => {
      /*
       * `B5`/`ADR-0177`: a conversation moves on, and 「那装修清单呢？」 is a
       * question the first retrieval never answered. Its own finds come first
       * because the question being answered *now* is the follow-up's — appending
       * them would drop the search whenever the first question filled the budget.
       */
      const { run, prompts } = runnerFor(['第一点是这样的 [1]。', '窗帘那条在 [1]。']);
      const retrieve = vi.fn(async () => [FOUND]);
      const { result } = renderHook(() => useWorkspaceAnswer(run, { retrieve }));

      await act(async () => {
        await result.current.ask('这周读了什么？', [SOURCE], { material: 'found' });
      });
      await act(async () => {
        await result.current.followUp('那装修清单呢？');
      });

      expect(retrieve).toHaveBeenCalledWith('那装修清单呢？');
      await waitFor(() => expect(result.current.turns).toHaveLength(2));
      expect(result.current.answer?.sources).toEqual([FOUND, SOURCE]);
      // What was numbered in the prompt is what the card lists.
      expect(prompts[1]).toContain('[1] 装修清单');
      expect(prompts[1]).toContain('[2] Reading notes');
    });

    it('leaves the material alone when the follow-up only asks', async () => {
      const { run } = runnerFor(['第一点 [1]。', '第二点 [1]。']);
      const retrieve = vi.fn(async () => [FOUND]);
      const { result } = renderHook(() => useWorkspaceAnswer(run, { retrieve }));

      await act(async () => {
        await result.current.ask('这周读了什么？', [SOURCE], { material: 'found' });
      });
      await act(async () => {
        await result.current.followUp('为什么？');
      });

      // 「为什么？」 names nothing at all: searching for it would ask for a phrase
      // nobody wrote (`searchTermsOf` is empty).
      expect(retrieve).not.toHaveBeenCalled();
      await waitFor(() => expect(result.current.turns).toHaveLength(2));
      expect(result.current.answer?.sources).toEqual([SOURCE]);
    });

    it('keeps the conversation when a follow-up that half-remembers searches', async () => {
      /*
       * 「那第二点呢」 reduces to 「第二」「二点」, so the search *does* run — and
       * what it finds leads without taking the material the answer was about with
       * it (`ADR-0177`).
       */
      const { run } = runnerFor(['第一点 [1]。', '第二点 [1]。']);
      const retrieve = vi.fn(async () => [FOUND]);
      const { result } = renderHook(() => useWorkspaceAnswer(run, { retrieve }));

      await act(async () => {
        await result.current.ask('这周读了什么？', [SOURCE], { material: 'found' });
      });
      await act(async () => {
        await result.current.followUp('那第二点呢？');
      });

      expect(retrieve).toHaveBeenCalled();
      await waitFor(() => expect(result.current.turns).toHaveLength(2));
      // What it found leads; what the answer was about is still there.
      expect(result.current.answer?.sources).toEqual([FOUND, SOURCE]);
    });

    it('does not search over material the user handed over', async () => {
      /*
       * Material attached by hand is what the conversation is about: a word that
       * happens to appear somewhere else must not push it out of the prompt.
       */
      const { run } = runnerFor(['回答 [1]。', '追问 [1]。']);
      const retrieve = vi.fn(async () => [FOUND]);
      const { result } = renderHook(() => useWorkspaceAnswer(run, { retrieve }));

      await act(async () => {
        await result.current.ask('这两个文档里说了什么？', [SOURCE], { material: 'given' });
      });
      await act(async () => {
        await result.current.followUp('那装修清单呢？');
      });

      expect(retrieve).not.toHaveBeenCalled();
      await waitFor(() => expect(result.current.turns).toHaveLength(2));
      expect(result.current.answer?.sources).toEqual([SOURCE]);
    });

    it('does not search when there is no retriever to search with', async () => {
      // What the search box wants: an answer there belongs to the query that
      // found it, and a second question about something else is a second search.
      const { run } = runnerFor(['回答 [1]。', '追问 [1]。']);
      const { result } = renderHook(() => useWorkspaceAnswer(run));

      await act(async () => {
        await result.current.ask('这周读了什么？', [SOURCE], { material: 'found' });
      });
      await act(async () => {
        await result.current.followUp('那装修清单呢？');
      });

      await waitFor(() => expect(result.current.turns).toHaveLength(2));
      expect(result.current.answer?.sources).toEqual([SOURCE]);
    });

    it('numbers no more documents than the prompt has room for', async () => {
      const many = Array.from({ length: 10 }, (_, index) => ({
        reference: `orgdown://note/n${index}`,
        label: `文档 ${index}`,
        day: '',
        text: '正文',
      }));
      const { run, prompts } = runnerFor(['回答', '追问']);
      const retrieve = vi.fn(async () => many);
      const { result } = renderHook(() => useWorkspaceAnswer(run, { retrieve }));

      await act(async () => {
        await result.current.ask('问题', [SOURCE], { material: 'found' });
      });
      await act(async () => {
        await result.current.followUp('那别的呢？');
      });

      await waitFor(() => expect(result.current.turns).toHaveLength(2));
      // Four of the eight slots are the search's, and the conversation keeps the
      // rest: it is still the conversation that is being answered.
      expect(result.current.answer?.sources).toHaveLength(5);
      expect(prompts[1]).toContain('[5] Reading notes');
      expect(prompts[1]).not.toContain('[6]');
    });
  });

  it('ignores a follow-up when there is nothing to follow', async () => {
    const { run } = runnerFor(['不该出现']);
    const { result } = renderHook(() => useWorkspaceAnswer(run));

    await act(async () => {
      await result.current.followUp('那第二点呢？');
    });

    expect(result.current.turns).toEqual([]);
    expect(run).not.toHaveBeenCalled();
  });

  it('starts a new exchange when a new question is asked', async () => {
    const { run, prompts } = runnerFor(['第一个回答', '第二个回答']);
    const { result } = renderHook(() => useWorkspaceAnswer(run));

    await act(async () => {
      await result.current.ask('第一个问题', [SOURCE]);
    });
    await act(async () => {
      await result.current.ask('第二个问题', [SOURCE]);
    });

    expect(result.current.turns).toHaveLength(1);
    expect(prompts[1]).not.toContain('此前的对话：');
  });

  it('forgets the exchange when the card is dismissed', async () => {
    const { run } = runnerFor(['回答']);
    const { result } = renderHook(() => useWorkspaceAnswer(run));

    await act(async () => {
      await result.current.ask('问题', [SOURCE]);
    });
    act(() => result.current.clear());

    // Nothing is stored: what lives on screen lives while it is on screen.
    expect(result.current.turns).toEqual([]);
    expect(result.current.answer).toBeNull();
  });
});
