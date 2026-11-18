import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { EditorView } from '@codemirror/view';
import {
  appendJournalEntry,
  createJournalEntry,
  resolveJournalBucket,
} from '@orgdown/orgdown-core';
import {
  formatJournalDayLabel,
  toLocalDay,
} from '@/shared/lib/date/format-captured-at';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import JournalPage from './JournalPage';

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
 * Builds a bucket file from timestamped records.
 * @param day - Local day, `YYYY-MM-DD`.
 * @param entries - Time and content pairs.
 * @returns The file contents.
 */
const bucketOf = (
  day: string,
  entries: readonly { readonly time: string; readonly content: string }[],
): string => {
  const [year, month, date] = day.split('-').map(Number);
  const bucket = resolveJournalBucket(new Date(year, month - 1, date), 'weekly');
  let text = '';
  for (const item of entries) {
    const [hour, minute] = item.time.split(':').map(Number);
    const draft = createJournalEntry(item.content, {
      id: `${day}-${item.time}`,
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
 * Points the page at a workspace seeded with one day.
 * @param text - Journal file contents.
 */
const useWorkspaceWith = (
  text: string,
  settings: Workspace['settings'] = { journalGranularity: 'weekly' },
): void => {
  workspaceRef.current = {
    storage: createMemoryStorage({
      'journal/2026/2026-01-05.org': text,
    }),
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings,
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
};

/**
 * Points the page at a workspace seeded with several journal buckets.
 * @param files - Workspace-relative file contents.
 */
const useWorkspaceWithFiles = (
  files: Readonly<Record<string, string>>,
  settings: Workspace['settings'] = { journalGranularity: 'weekly' },
): void => {
  workspaceRef.current = {
    storage: createMemoryStorage(files),
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings,
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
};

const renderPage = () =>
  render(
    <CommandProvider>
      <MemoryRouter>
        <main>
          <JournalPage />
        </main>
      </MemoryRouter>
    </CommandProvider>,
  );

/** The one CodeMirror view that owns the normal journal stream. */
const streamEditor = (): EditorView => {
  const editor = screen.getByLabelText('随记');
  const view = EditorView.findFromDOM(editor as HTMLElement);
  if (view === null) {
    throw new Error('The journal stream editor did not mount.');
  }
  return view;
};

/** Reads the one virtual document the page currently renders. */
const streamText = (): string => streamEditor().state.doc.toString();

/** Waits for the native ruler and reads the clock labels it currently draws. */
const rulerTimes = async (): Promise<readonly string[]> => {
  await waitFor(() => {
    expect(document.querySelector('.cm-journalRuler')).not.toBeNull();
  });
  return [...document.querySelectorAll('.cm-journal-ruler-time')].map(
    (node) => node.textContent ?? '',
  );
};

describe('JournalPage day rhythm', () => {
  it('draws the day and every capture time in the native editor gutter', async () => {
    useWorkspaceWith(
      bucketOf('2026-01-05', [
        { time: '09:15', content: '想法 #写作' },
        { time: '09:18', content: '- [ ] 寄出合同 #工作' },
        { time: '10:30', content: '读到这里' },
      ]),
    );
    renderPage();

    await screen.findByText('想法');
    expect(document.querySelectorAll('.cm-editor')).toHaveLength(1);
    await waitFor(() => {
      expect(document.querySelector('.cm-journal-ruler-day')).not.toBeNull();
    });
    expect(document.querySelector('.cm-journal-ruler-day')).toHaveTextContent(
      formatJournalDayLabel('2026-01-05', toLocalDay(new Date())),
    );
    expect(await rulerTimes()).toEqual(['09:15', '09:18', '10:30']);
    expect(document.querySelector('[data-journal-day-header]')).toBeNull();
  });

  it('does not add a second time row or a gap label to the source', async () => {
    useWorkspaceWith(
      bucketOf('2026-01-05', [
        { time: '09:15', content: '第一条' },
        { time: '09:18', content: '第二条' },
        { time: '10:30', content: '第三条' },
      ]),
    );
    renderPage();

    await screen.findByText('第一条');
    expect(document.querySelectorAll('[data-entry-time]')).toHaveLength(0);
    expect(document.querySelectorAll('[data-journal-time-gap]')).toHaveLength(0);
    expect(screen.queryByText('1时12分')).not.toBeInTheDocument();
    expect(await rulerTimes()).toEqual(['09:15', '09:18', '10:30']);
  });

  it('keeps the reading position and export on the toolbar', async () => {
    useWorkspaceWith(
      bucketOf('2026-01-05', [
        { time: '09:15', content: '第一条' },
        { time: '10:30', content: '第三条' },
      ]),
    );
    renderPage();

    await screen.findByText('第一条');
    const toolbar = document.querySelector<HTMLElement>('[data-page-toolbar]');
    expect(toolbar).not.toBeNull();
    expect(
      toolbar!.querySelector('[data-journal-focus-time]'),
    ).toHaveTextContent(/09:15|10:30/);
    expect(
      within(toolbar!).queryByRole('button', { name: '选择记录' }),
    ).not.toBeInTheDocument();
    expect(within(toolbar!).queryByText('全部')).not.toBeInTheDocument();
    expect(within(toolbar!).queryByText('下一步')).not.toBeInTheDocument();
    expect(within(toolbar!).queryByText('读到这里')).not.toBeInTheDocument();

    const actions = toolbar!.querySelector<HTMLElement>('[data-topbar-actions]');
    expect(actions).not.toBeNull();
    expect(within(actions!).getAllByRole('button').map((button) => button.getAttribute('aria-label') ?? button.textContent)).toEqual([
      '导出',
    ]);
  });

  it('keeps every clock in the native editor gutter and a reading position on the toolbar', async () => {
    useWorkspaceWith(
      bucketOf('2026-01-05', [
        { time: '09:15', content: '第一条' },
        { time: '10:30', content: '第三条' },
      ]),
    );
    renderPage();

    await screen.findByText('第一条');
    expect(document.querySelector('[data-journal-focus-time]')).not.toBeNull();
    expect(await rulerTimes()).toEqual(['09:15', '10:30']);
  });

  it('keeps nearby captures separate when the moment window is configured', async () => {
    useWorkspaceWith(
      bucketOf('2026-01-05', [
        { time: '09:00', content: '第一条' },
        { time: '09:05', content: '第二条' },
        { time: '09:15', content: '第三条' },
      ]),
      { journalGranularity: 'weekly', journalMomentWindowMinutes: 5 },
    );
    renderPage();

    await screen.findByText('第一条');
    expect(streamEditor().state.doc.toString()).toContain('第一条');
    expect(streamEditor().state.doc.toString()).toContain('第二条');
    expect(streamEditor().state.doc.toString()).toContain('第三条');
    expect(await rulerTimes()).toEqual(['09:00', '09:05', '09:15']);
  });

  it('keeps loading older buckets without another gesture at the top edge', async () => {
    const days = [
      '2026-01-05',
      '2026-01-12',
      '2026-01-19',
      '2026-01-26',
      '2026-02-02',
      '2026-02-09',
      '2026-02-16',
      '2026-02-23',
      '2026-03-02',
      '2026-03-09',
      '2026-03-16',
      '2026-03-23',
    ];
    const labels = [
      '第一周',
      '第二周',
      '第三周',
      '第四周',
      '第五周',
      '第六周',
      '第七周',
      '第八周',
      '第九周',
      '第十周',
      '第十一周',
      '第十二周',
    ];
    useWorkspaceWithFiles(
      Object.fromEntries(
        days.map((day, index) => [
          `journal/${day.slice(0, 4)}/${day}.org`,
          bucketOf(day, [{ time: '09:00', content: labels[index] ?? '' }]),
        ]),
      ),
    );
    renderPage();

    await screen.findByText('第十二周');
    const scroller = streamEditor().scrollDOM;
    await waitFor(() => expect(scroller).not.toBeNull());

    scroller.scrollTop = 0;
    act(() => {
      scroller.dispatchEvent(new Event('scroll'));
    });
    await waitFor(() => expect(streamText()).toContain('第一周'));
  });

  it('keeps filling history after preserveViewport moves the old top offset away', async () => {
    /*
     * Prepending history maps the viewport forward instead of leaving
     * `scrollTop` at zero. That preserved offset is not a reader decision, so
     * the upward fill must continue to the actual beginning of history.
     */
    const days = Array.from({ length: 24 }, (_, index) => {
      const start = new Date(2026, 0, 5 + index * 7);
      return toLocalDay(start);
    });
    const labels = days.map((_, index) => `第${index + 1}周`);
    useWorkspaceWithFiles(
      Object.fromEntries(
        days.map((day, index) => [
          `journal/${day.slice(0, 4)}/${day}.org`,
          bucketOf(day, [{ time: '09:00', content: labels[index] ?? '' }]),
        ]),
      ),
    );
    renderPage();

    await screen.findByText('第24周');
    const scroller = streamEditor().scrollDOM;
    scroller.scrollTop = 0;
    act(() => {
      scroller.dispatchEvent(new Event('scroll'));
      // CodeMirror's scroll snapshot moves the offset after the prepend. The
      // request was still made from the top edge.
      scroller.scrollTop = 320;
    });

    await waitFor(() => expect(streamText()).toContain('第1周'));
  });

  it('places both records in one continuous CodeMirror document', async () => {
    useWorkspaceWith(
      bucketOf('2026-01-05', [
        { time: '09:15', content: '第一条' },
        { time: '10:30', content: '第二条' },
      ]),
    );
    renderPage();

    await screen.findByText('第一条');
    expect(document.querySelectorAll('.cm-editor')).toHaveLength(1);
    const text = streamEditor().state.doc.toString();
    expect(text.indexOf('第一条')).toBeGreaterThanOrEqual(0);
    expect(text.indexOf('第一条')).toBeLessThan(text.indexOf('第二条'));
    await waitFor(() => {
      expect(
        document.querySelectorAll('.cm-line[data-journal-entry-id]'),
      ).toHaveLength(2);
    });
  });

  it('marks the live end with the current clock', async () => {
    useWorkspaceWith(
      bucketOf('2026-01-05', [{ time: '09:15', content: '旧记录' }]),
    );
    renderPage();

    await screen.findByText('旧记录');
    expect(document.querySelector('[data-composer-now]')).toHaveTextContent(
      /今天\d{2}:\d{2}/u,
    );
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});
