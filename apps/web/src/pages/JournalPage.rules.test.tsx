import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { resolveJournalBucket } from '@orgdown/orgdown-core';
import { createMemoryStorage, type StoragePort } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import type { TagRule } from '@/shared/lib/settings/workspace-settings';
import { CommandProvider } from '@/features/commands';
import JournalPage from './JournalPage';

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

/**
 * The bucket every capture in this suite lands in.
 *
 * A capture belongs to the day it was made, and the page's repository reads the
 * real clock, so the path is the one today resolves to rather than a fixture's.
 */
const bucketPath = (): string => resolveJournalBucket(new Date(), 'weekly').path;

/**
 * Seeds an empty workspace that carries the given rules.
 *
 * Empty on purpose: these tests are about what happens to an entry **as it
 * arrives**, which is the only moment a rule acts.
 *
 * @param rules - The workspace's rules.
 * @returns The carrier, so a test can read what was written.
 */
const seed = (rules: readonly TagRule[]): StoragePort => {
  const storage = createMemoryStorage({}, () => new Date(2026, 0, 5, 9, 15).getTime());
  workspaceRef.current = {
    storage,
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly', tagRules: rules },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };

  // Nothing in this suite asks an agent anything; the stub keeps the AI paths
  // from reaching for a network that jsdom does not have.
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: false,
      status: 503,
      text: async () => JSON.stringify({ error: 'no agent in this test' }),
    })),
  );

  return storage;
};

const renderPage = () =>
  render(
    <CommandProvider>
        <MemoryRouter>
          <JournalPage />
        </MemoryRouter>
    </CommandProvider>,
  );

/**
 * Captures one entry the way a person does.
 * @param user - User event handle.
 * @param text - What to type.
 */
const capture = async (user: ReturnType<typeof userEvent.setup>, text: string): Promise<void> => {
  const composer = await screen.findByLabelText('写点什么');
  await user.click(composer);
  await user.type(composer, text);
  await user.keyboard('{Enter}');
};

/** Opens the compact stream signal shelf. */
const openSignals = async (
  user: ReturnType<typeof userEvent.setup>,
): Promise<HTMLElement> => {
  await user.click(await screen.findByRole('button', { name: /随记提示 \d+/ }));
  return screen.findByRole('dialog', { name: '随记提示' });
};

afterEach(() => {
  workspaceRef.current = null;
  vi.unstubAllGlobals();
});

describe('tagging rules on a capture', () => {
  it('writes the tags a rule asks for, and says which rule did it', async () => {
    const user = userEvent.setup();
    const storage = seed([{ name: '会议跟进', query: 'tag:会议', add: ['待跟进'] }]);
    renderPage();

    await capture(user, '和客户对了一遍需求 #会议');

    /*
     * The tag lands on the entry's own line, which is where the capture path
     * puts a tag (`addTagTo`'s rule, reused), and the block says where the tag
     * came from — a word that appeared without being typed has to be able to
     * explain itself (`F-IA-002` AC23).
     */
    const signals = await openSignals(user);
    await waitFor(() =>
      expect(within(signals).getByText(/规则「会议跟进」加了/)).toBeInTheDocument(),
    );
    expect(within(signals).getByText(/#待跟进/)).toBeInTheDocument();

    const bucket = (await storage.readText(bucketPath())) ?? '';
    expect(bucket).toContain('和客户对了一遍需求 #会议 :待跟进:');
  });

  it('leaves a capture the rule does not match exactly as it was', async () => {
    const user = userEvent.setup();
    const storage = seed([{ name: '会议跟进', query: 'tag:会议', add: ['待跟进'] }]);
    renderPage();

    await capture(user, '买燕麦奶 #购物');

    // The tag stays in the one editor, drawn by the same live preview as a note.
    await waitFor(() => expect(screen.getByText('#购物')).toBeInTheDocument());
    expect(screen.queryByText(/规则「/)).not.toBeInTheDocument();
    // The file is byte for byte what was typed.
    await expect(storage.readText(bucketPath())).resolves.toContain('买燕麦奶 #购物\n');
    expect(await storage.readText(bucketPath())).not.toContain('待跟进');
  });

  it('adds nothing when the entry already carries the tag', async () => {
    const user = userEvent.setup();
    seed([{ name: '会议跟进', query: 'tag:会议', add: ['待跟进'] }]);
    renderPage();

    await capture(user, '开会 #会议 #待跟进');

    await waitFor(() => expect(screen.getByText(/开会/)).toBeInTheDocument());
    // A rule is a way of not typing a tag; it does not rewrite a line that
    // already says it.
    expect(screen.queryByText(/规则「/)).not.toBeInTheDocument();
  });

  it('keeps a switched-off rule out of the way', async () => {
    const user = userEvent.setup();
    const storage = seed([
      { name: '会议跟进', query: 'tag:会议', add: ['待跟进'], enabled: false },
    ]);
    renderPage();

    await capture(user, '和客户对了一遍需求 #会议');

    await waitFor(() => expect(screen.getByText(/和客户对了一遍需求/)).toBeInTheDocument());
    expect(screen.queryByText(/规则「/)).not.toBeInTheDocument();
    expect(await storage.readText(bucketPath())).not.toContain('待跟进');
  });

  it('runs every rule that matches, once each', async () => {
    const user = userEvent.setup();
    const storage = seed([
      { name: '会议跟进', query: 'tag:会议', add: ['待跟进'] },
      { name: '客户', query: '客户', add: ['客户/接触', '待跟进'] },
    ]);
    renderPage();

    await capture(user, '和客户对了一遍需求 #会议');

    const signals = await openSignals(user);
    await waitFor(() =>
      expect(
        within(signals).getByText('规则「会议跟进」「客户」加了 #待跟进、#客户/接触'),
      ).toBeInTheDocument(),
    );
    // The tag both rules asked for is written once, and the words are in the
    // order the rules were written.
    const written = (await storage.readText(bucketPath())) ?? '';
    expect(written).toContain(
      '和客户对了一遍需求 #会议 :待跟进:客户/接触:',
    );
  });
});
