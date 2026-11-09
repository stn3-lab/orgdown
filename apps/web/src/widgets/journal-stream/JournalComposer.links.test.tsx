import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import JournalComposer from './JournalComposer';

/*
 * The workspace is mocked so the notes exist before the menu is asked for them:
 * a link picker with nothing to pick from tests nothing.
 */
const workspaceRef = vi.hoisted(() => ({ current: null as Workspace | null }));

vi.mock('@/app/providers/workspace-context', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/providers/workspace-context')>();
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

/** Seeds two notes, one of them the obvious match for "Reading n". */
const seed = (): void => {
  workspaceRef.current = {
    storage: createMemoryStorage({
      'notes/reading-notes.org': '#+TITLE: Reading notes\n\nabout interval repetition\n',
      'notes/reading-list.org': '#+TITLE: Reading list\n\nbooks to get\n',
      'notes/chores.org': '#+TITLE: 家务\n\n浇花\n',
    }),
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly' },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
};

/** Renders the composer with a spy for what would be posted. */
const renderComposer = () => {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  render(<JournalComposer onSubmit={onSubmit} isSaving={false} />);
  return { onSubmit, composer: screen.getByLabelText('写点什么') };
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('linking to a note while writing', () => {
  it('offers the workspace notes as soon as a link is started', async () => {
    seed();
    const user = userEvent.setup();
    const { composer } = renderComposer();

    await user.click(composer);
    await user.keyboard('昨天又读了 [[[[');

    const menu = await screen.findByRole('list', { name: '链接到文稿' });
    expect(
      await within(menu).findByRole('button', { name: /Reading notes/ }),
    ).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /家务/ })).toBeInTheDocument();
  });

  it('narrows the list to what was typed', async () => {
    seed();
    const user = userEvent.setup();
    const { composer } = renderComposer();

    await user.click(composer);
    await user.keyboard('see [[[[Reading n');

    const menu = await screen.findByRole('list', { name: '链接到文稿' });
    await within(menu).findByRole('button', { name: /Reading notes/ });
    expect(within(menu).getAllByRole('button')).toHaveLength(1);
  });

  it('writes the reference for the chosen note, and does not post the entry', async () => {
    seed();
    const user = userEvent.setup();
    const { onSubmit, composer } = renderComposer();

    await user.click(composer);
    await user.keyboard('see [[[[Reading n');
    const menu = await screen.findByRole('list', { name: '链接到文稿' });
    await within(menu).findByRole('button', { name: /Reading notes/ });
    await user.keyboard('{Enter}');

    /*
     * The markup is written for the user and the title is what they read, so the
     * sentence stays a sentence. Enter chose a note; it did not post the entry —
     * a half-typed link must never end up in the journal.
     */
    expect(composer).toHaveValue('see [[orgdown://note/reading-notes][Reading notes]]');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('still says what it looked for when nothing matches', async () => {
    seed();
    const user = userEvent.setup();
    const { onSubmit, composer } = renderComposer();

    await user.click(composer);
    await user.keyboard('see [[[[zzz');

    const menu = await screen.findByRole('list', { name: '链接到文稿' });
    expect(within(menu).getByText(/没有匹配/)).toBeInTheDocument();

    // Enter belongs to the menu while it is open, even when it is empty.
    await user.keyboard('{Enter}');
    expect(onSubmit).not.toHaveBeenCalled();
    expect(composer).toHaveValue('see [[zzz');
  });

  it('closes on Escape and leaves the draft alone', async () => {
    seed();
    const user = userEvent.setup();
    const { composer } = renderComposer();

    await user.click(composer);
    await user.keyboard('see [[[[Reading');
    await screen.findByRole('list', { name: '链接到文稿' });

    await user.keyboard('{Escape}');

    // Escape puts the menu away, not the thought: the text stays as it was.
    await waitFor(() => {
      expect(screen.queryByRole('list', { name: '链接到文稿' })).not.toBeInTheDocument();
    });
    expect(composer).toHaveValue('see [[Reading');
  });
});
