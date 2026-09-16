import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { EditorView } from '@codemirror/view';
import {
  appendJournalEntry,
  createJournalEntry,
  resolveJournalBucket,
} from '@orgdown/orgdown-core';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import { SettingsDialogProvider } from '@/features/journal-settings/store/SettingsDialogProvider';
import JournalPage from './JournalPage';
import NotePage from './NotePage';
import NotesPage from './NotesPage';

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

/** Answers the agent bridge with one canned response. */
const stubBridge = (body: unknown): void => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(body),
    })),
  );
};

/** Seeds two entries written on the same day. */
const seed = (): void => {
  const at = new Date(2026, 0, 5, 9, 15);
  const bucket = resolveJournalBucket(at, 'weekly');
  const first = createJournalEntry('间隔重复比临时抱佛脚省时间', {
    id: 'entry-1',
    now: at.toISOString(),
  });
  const second = createJournalEntry('试了一周，确实省力', {
    id: 'entry-2',
    now: new Date(2026, 0, 5, 21, 40).toISOString(),
  });
  if (first === null || second === null) {
    throw new Error('Fixture entries must not be empty.');
  }

  workspaceRef.current = {
    storage: createMemoryStorage({
      [bucket.path]: appendJournalEntry(appendJournalEntry('', first, bucket), second, bucket),
    }),
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly' },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
};

const renderApp = () =>
  render(
    <CommandProvider>
      <SettingsDialogProvider>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/" element={<JournalPage />} />
            <Route path="/timeline" element={<JournalPage />} />
            <Route path="/notes" element={<NotesPage />} />
            <Route path="/notes/:slug" element={<NotePage />} />
          </Routes>
        </MemoryRouter>
      </SettingsDialogProvider>
    </CommandProvider>,
  );

/** Chooses both seeded entries. */
const chooseBoth = async (user: ReturnType<typeof userEvent.setup>): Promise<void> => {
  await screen.findByText('间隔重复比临时抱佛脚省时间');
  await user.click(screen.getByRole('button', { name: '选择记录' }));
  const boxes = await screen.findAllByRole('checkbox', { name: /选择这条记录/ });
  for (const box of boxes) {
    await user.click(box);
  }
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('consolidating entries into a note', () => {
  it('keeps the note the agent wrote, and cites the entries it was given', async () => {
    seed();
    stubBridge({
      text: [
        '把两条合在一起了。',
        '```org',
        '#+TITLE: 间隔重复',
        '* 为什么有效',
        '  每次"想起来"都在加固那条路径。试了一周，确实省力。',
        '```',
      ].join('\n'),
      agent: 'codex',
    });
    const user = userEvent.setup();
    renderApp();

    await chooseBoth(user);
    expect(screen.getByText('已选 2 条')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '整理成笔记' }));

    // The dialog asks first; the document is read before it becomes a file.
    await user.click(await screen.findByRole('button', { name: '让 agent 整理' }));
    expect(await screen.findByText('间隔重复')).toBeInTheDocument();
    expect(screen.getByText('把两条合在一起了。')).toBeInTheDocument();
    expect(screen.getByText(/会记下 2 条来源/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '存成笔记' }));

    // The new note opens, and it carries the entries as its sources.
    const note = await screen.findByLabelText('笔记正文');
    await waitFor(() => {
      expect(note).toHaveTextContent('来源：');
    });
    /*
     * Live preview draws a link as its label — the date the source entry was
     * written — while the file keeps the reference itself (`ADR-0044`). Both
     * halves matter here, so the test reads the screen and the document.
     */
    const view = EditorView.findFromDOM(note as HTMLElement);
    const document = view?.state.doc.toString() ?? '';
    expect(document).toContain('orgdown://journal/entry-1');
    expect(document).toContain('orgdown://journal/entry-2');
    expect(note).toHaveTextContent('1月5日');
  });

  it('leaves the entries where they were', async () => {
    seed();
    stubBridge({
      text: '```org\n#+TITLE: 间隔重复\n\n* 正文\n```',
      agent: 'codex',
    });
    const user = userEvent.setup();
    renderApp();

    await chooseBoth(user);
    await user.click(screen.getByRole('button', { name: '整理成笔记' }));
    await user.click(await screen.findByRole('button', { name: '让 agent 整理' }));
    await screen.findByText('间隔重复');
    await user.click(screen.getByRole('button', { name: '存成笔记' }));

    // Consolidating adds; the raw material stays where the user wrote it.
    await user.click(await screen.findByRole('link', { name: '回到笔记列表' }));
    await user.click(await screen.findByRole('link', { name: '回到时间线' }));
    expect(await screen.findByText('间隔重复比临时抱佛脚省时间')).toBeInTheDocument();
    expect(screen.getByText('试了一周，确实省力')).toBeInTheDocument();
  });

  it('says so when the agent explained instead of writing', async () => {
    seed();
    stubBridge({ text: '这两条讲的不是一回事，建议分开整理。', agent: 'codex' });
    const user = userEvent.setup();
    renderApp();

    await chooseBoth(user);
    await user.click(screen.getByRole('button', { name: '整理成笔记' }));
    await user.click(await screen.findByRole('button', { name: '让 agent 整理' }));

    expect(await screen.findByText('这两条讲的不是一回事，建议分开整理。')).toBeInTheDocument();
    // Nothing to keep, so nothing offers to keep it.
    expect(screen.queryByRole('button', { name: '存成笔记' })).not.toBeInTheDocument();
    expect(within(screen.getByRole('dialog')).queryByText('会记下')).not.toBeInTheDocument();
  });
});
