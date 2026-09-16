import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ConversationTurn } from '@/ai/types/conversationTypes';
import ConversationThread from './ConversationThread';

/** Renders the thread with spies on its actions. */
const renderThread = (turns: readonly ConversationTurn[] = []) => {
  const handlers = { send: vi.fn(), apply: vi.fn(), close: vi.fn() };
  render(
    <ConversationThread
      turns={turns}
      isSending={false}
      isHistoryLoaded
      send={handlers.send}
      apply={handlers.apply}
      close={handlers.close}
    />,
  );
  return handlers;
};

describe('ConversationThread', () => {
  it('says who said what, including which agent answered', () => {
    renderThread([
      { role: 'user', text: '写得更生动一点' },
      { role: 'agent', text: '好的，这样如何？', agent: 'codex' },
    ]);

    expect(screen.getByText('你')).toBeInTheDocument();
    expect(screen.getByText('codex')).toBeInTheDocument();
    expect(screen.getByText('写得更生动一点')).toBeInTheDocument();
    expect(screen.getByText('好的，这样如何？')).toBeInTheDocument();
  });

  it('sends on Enter and keeps Shift+Enter as a newline', async () => {
    const user = userEvent.setup();
    const { send } = renderThread();
    const input = screen.getByLabelText('对 AI 说点什么');

    await user.type(input, '写得更生动一点');
    await user.keyboard('{Enter}');

    expect(send).toHaveBeenCalledWith('写得更生动一点');
    // The composer clears, so the next thought starts from an empty box.
    expect(input).toHaveValue('');

    await user.type(input, '第一行{Shift>}{Enter}{/Shift}第二行');
    expect(send).toHaveBeenCalledTimes(1);
    expect(input).toHaveValue('第一行\n第二行');
  });

  it('offers to apply only when the answer contains a version', () => {
    const { apply } = renderThread([
      { role: 'agent', text: '```\n更生动的一版\n```' },
    ]);

    const applyButton = screen.getByRole('button', { name: '用这段替换条目' });
    expect(applyButton).toBeInTheDocument();
    applyButton.click();
    expect(apply).toHaveBeenCalledWith('更生动的一版');
  });

  it('offers nothing to apply when the answer is an opinion', () => {
    renderThread([{ role: 'agent', text: '中间少了一步推导。' }]);

    expect(screen.queryByRole('button', { name: '用这段替换条目' })).not.toBeInTheDocument();
  });

  it('cannot send nothing', () => {
    renderThread();

    expect(screen.getByRole('button', { name: '发送' })).toBeDisabled();
  });

  it('closes on Escape, so the keyboard never traps the user', async () => {
    const user = userEvent.setup();
    const { close } = renderThread();

    await user.click(screen.getByLabelText('对 AI 说点什么'));
    await user.keyboard('{Escape}');

    expect(close).toHaveBeenCalledTimes(1);
  });
});
