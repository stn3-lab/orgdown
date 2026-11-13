import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { EditorView } from '@codemirror/view';
import {
  appendJournalEntry,
  createJournalEntry,
  resolveJournalBucket,
} from '@orgdown/orgdown-core';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import JournalPage from './JournalPage';

/*
 * The journal is one virtual document rendered by the same editor as a note.
 * Day headings and their fold controls belonged to the retired card stream;
 * the time axis now lives in the CodeMirror gutter.
 */
const workspaceRef = vi.hoisted(() => ({ current: null as Workspace | null }));

vi.mock('@/app/providers/workspace-context', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/app/providers/workspace-context')>();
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

/**
 * Builds a bucket file holding entries captured on one day.
 * @param day - Local day, `YYYY-MM-DD`.
 * @param times - Local `HH:mm` values, oldest first.
 * @returns The file contents.
 */
const bucketTextFor = (day: string, times: readonly string[]): string => {
  const [year, month, date] = day.split('-').map(Number);
  const bucket = resolveJournalBucket(new Date(year, month - 1, date), 'weekly');
  let text = '';
  for (const time of times) {
    const [hour, minute] = time.split(':').map(Number);
    const draft = createJournalEntry(`note at ${time}`, {
      id: `${day}-${time}`,
      now: new Date(year, month - 1, date, hour, minute).toISOString(),
    });
    if (draft === null) {
      throw new Error('Fixture entry must not be empty.');
    }
    text = appendJournalEntry(text, draft, bucket);
  }
  return text;
};

/**
 * Points the page at a workspace seeded with the given files.
 * @param files - Workspace files by path.
 * @param settings - Workspace settings to override.
 */
const useWorkspaceWith = (
  files: Record<string, string>,
  settings: Partial<Workspace['settings']> = {},
): void => {
  workspaceRef.current = {
    storage: createMemoryStorage(files),
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly', ...settings },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
};

const renderPage = () =>
  render(
    <CommandProvider>
      <MemoryRouter>
        <JournalPage />
      </MemoryRouter>
    </CommandProvider>,
  );

describe('JournalPage stream', () => {
  it('renders past records in one editor and leaves time to the gutter', async () => {
    useWorkspaceWith({
      'journal/2026/2026-01-05.org': bucketTextFor('2026-01-05', ['09:15', '21:40']),
    });
    renderPage();

    const editor = await screen.findByLabelText('随记');
    await waitFor(() => {
      expect(editor).toHaveTextContent('note at 09:15');
      expect(editor).toHaveTextContent('note at 21:40');
    });
    expect(document.querySelectorAll('.cm-editor')).toHaveLength(1);
    expect(document.querySelectorAll('.cm-scroller')).toHaveLength(1);
    expect(document.querySelector('[data-journal-day-header]')).toBeNull();
    await waitFor(() => {
      expect(document.querySelector('.cm-journalRuler')).not.toBeNull();
      expect(document.querySelector('[data-journal-entry-ruler]')).not.toBeNull();
    });
  });

  it('does not keep the retired day-fold commands in the palette', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'journal/2026/2026-01-05.org': bucketTextFor('2026-01-05', ['09:15']),
    });
    renderPage();

    await screen.findByLabelText('随记');
    await user.keyboard('{Control>}{Shift>}p{/Shift}{/Control}');
    await user.type(await screen.findByLabelText('搜索命令'), '折叠所有过往日期');

    expect(await screen.findByText('没有匹配的命令。')).toBeInTheDocument();
  });

  it('keeps the one stream chronological regardless of the legacy grouping setting', async () => {
    useWorkspaceWith(
      {
        'journal/2026/2026-01-05.org': bucketTextFor('2026-01-05', ['09:15']),
        'journal/2026/2026-01-12.org': bucketTextFor('2026-01-12', ['10:00']),
      },
      { groupEntriesBy: 'month' },
    );
    renderPage();

    const editor = await screen.findByLabelText('随记');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    if (view === null) {
      throw new Error('The journal editor did not mount.');
    }
    await waitFor(() => {
      const text = view.state.doc.toString();
      expect(text.indexOf('note at 09:15')).toBeGreaterThanOrEqual(0);
      expect(text.indexOf('note at 10:00')).toBeGreaterThanOrEqual(0);
      expect(text.indexOf('note at 09:15')).toBeLessThan(
        text.indexOf('note at 10:00'),
      );
    });
    expect(document.querySelector('[data-journal-day-header]')).toBeNull();
  });
});
