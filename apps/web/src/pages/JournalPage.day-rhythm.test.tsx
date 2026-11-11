import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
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

describe('JournalPage day rhythm', () => {
  it('draws a day chapter with a compact activity summary', async () => {
    useWorkspaceWith(
      bucketOf('2026-01-05', [
        { time: '09:15', content: '想法 #写作' },
        { time: '09:18', content: '- [ ] 寄出合同 #工作' },
        { time: '10:30', content: '读到这里' },
      ]),
    );
    renderPage();

    const chapter = await screen.findByText('2026年1月5日 周一');
    const header = chapter.closest('[data-journal-day-header]');
    expect(header).toHaveTextContent('3 条 · 09:15–10:30');
    expect(header).toHaveTextContent('1 个待办');
    expect(header).toHaveTextContent('2 个标签');
    expect(header?.querySelector('button')).toHaveClass(
      'sm:grid-cols-[36px_minmax(0,1fr)]',
      'sm:gap-x-8',
    );

    const entry = document.querySelector('[data-journal-entry]');
    expect(entry).toHaveClass('sm:grid-cols-[36px_minmax(0,1fr)]', 'sm:gap-x-0');
    expect(entry?.querySelector('[data-entry-track]')).toHaveClass(
      'pl-7',
      'sm:pl-8',
    );
  });

  it('shows one clock per moment and no gap row', async () => {
    useWorkspaceWith(
      bucketOf('2026-01-05', [
        { time: '09:15', content: '第一条' },
        { time: '09:18', content: '第二条' },
        { time: '10:30', content: '第三条' },
      ]),
    );
    renderPage();

    await screen.findByText('第一条');
    const clocks = [...document.querySelectorAll('[data-entry-time]')]
      .map((node) => node.textContent?.trim() ?? '')
      .filter((text) => text !== '');

    expect(clocks).toHaveLength(2);
    expect(
      [...document.querySelectorAll('[data-entry-time-caption]')].map(
        (node) => node.textContent?.trim(),
      ),
    ).toEqual(['09:15', '10:30']);

    const rows = [...document.querySelectorAll('[data-journal-entry]')];
    expect(rows[1]?.querySelector('[data-entry-time-caption]')).toBeNull();
    expect(screen.queryByText('2 条')).not.toBeInTheDocument();
    expect(document.querySelectorAll('[data-journal-time-gap]')).toHaveLength(0);
    expect(screen.queryByText('1时12分')).not.toBeInTheDocument();
  });

  it('keeps the reading controls on the toolbar and leaves only export on the right', async () => {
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
    expect(within(toolbar!).getByRole('button', { name: '选择记录' })).toBeInTheDocument();
    expect(within(toolbar!).queryByText('全部')).not.toBeInTheDocument();
    expect(within(toolbar!).queryByText('下一步')).not.toBeInTheDocument();
    expect(within(toolbar!).queryByText('读到这里')).not.toBeInTheDocument();

    const actions = toolbar!.querySelector<HTMLElement>('[data-topbar-actions]');
    expect(actions).not.toBeNull();
    expect(within(actions!).getAllByRole('button').map((button) => button.getAttribute('aria-label') ?? button.textContent)).toEqual([
      '导出',
    ]);
  });

  it('names the record nearest the reading focus and follows scrolling', async () => {
    const resizeObservers: Array<{
      readonly callback: ResizeObserverCallback;
      readonly observer: ResizeObserver;
    }> = [];
    class ResizeObserverStub implements ResizeObserver {
      constructor(callback: ResizeObserverCallback) {
        resizeObservers.push({ callback, observer: this });
      }

      observe(): void {}

      unobserve(): void {}

      disconnect(): void {}
    }
    vi.stubGlobal('ResizeObserver', ResizeObserverStub);
    useWorkspaceWith(
      bucketOf('2026-01-05', [
        { time: '09:15', content: '第一条' },
        { time: '10:30', content: '第三条' },
      ]),
    );
    renderPage();

    await screen.findByText('第一条');
    const main = document.querySelector('main');
    expect(main).not.toBeNull();
    Object.defineProperty(main!, 'clientHeight', { configurable: true, value: 600 });
    main!.getBoundingClientRect = () =>
      ({ top: 0, left: 0, right: 900, bottom: 600, width: 900, height: 600, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;

    const rows = [...document.querySelectorAll<HTMLElement>('[data-journal-entry]')];
    expect(rows).toHaveLength(2);
    rows[0]!.getBoundingClientRect = () =>
      ({ top: 300, bottom: 380, left: 0, right: 800, width: 800, height: 80, x: 0, y: 300, toJSON: () => ({}) }) as DOMRect;
    rows[1]!.getBoundingClientRect = () =>
      ({ top: 100, bottom: 180, left: 0, right: 800, width: 800, height: 80, x: 0, y: 100, toJSON: () => ({}) }) as DOMRect;
    act(() => {
      main!.dispatchEvent(new Event('scroll'));
    });

    await waitFor(() => {
      expect(document.querySelector('[data-journal-focus-time]')).toHaveTextContent('09:15');
    });

    rows[0]!.getBoundingClientRect = () =>
      ({ top: -20, bottom: 60, left: 0, right: 800, width: 800, height: 80, x: 0, y: -20, toJSON: () => ({}) }) as DOMRect;
    rows[1]!.getBoundingClientRect = () =>
      ({ top: 160, bottom: 240, left: 0, right: 800, width: 800, height: 80, x: 0, y: 160, toJSON: () => ({}) }) as DOMRect;
    /*
     * Entering selection and swapping a row between reading and editing can
     * move the stream without emitting a scroll event. A resize tick must be
     * enough for the toolbar clock to follow that layout change.
     */
    act(() => {
      for (const { callback, observer } of resizeObservers) {
        callback([], observer);
      }
    });

    await waitFor(() => {
      expect(document.querySelector('[data-journal-focus-time]')).toHaveTextContent('10:30');
    });
  });

  it('uses the configured moment window when merging nearby records', async () => {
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
    const clocks = [...document.querySelectorAll('[data-entry-time]')]
      .map((node) => node.textContent?.trim() ?? '')
      .filter((text) => text !== '');
    expect(clocks).toEqual(['09:00', '09:15']);
  });

  it('carries the caret from one entry into the next', async () => {
    const user = userEvent.setup();
    useWorkspaceWith(
      bucketOf('2026-01-05', [
        { time: '09:15', content: '第一条' },
        { time: '10:30', content: '第二条' },
      ]),
    );
    renderPage();

    const firstReading = (await screen.findByText('第一条')).closest(
      '[role="button"]',
    );
    const secondReading = screen.getByText('第二条').closest('[role="button"]');
    if (
      !(firstReading instanceof HTMLElement) ||
      !(secondReading instanceof HTMLElement)
    ) {
      throw new Error('The entry readings did not mount.');
    }

    await user.click(firstReading);
    await user.click(secondReading);
    const editors = await screen.findAllByLabelText('编辑条目');
    const first = EditorView.findFromDOM(editors[0] as HTMLElement);
    const second = EditorView.findFromDOM(editors[1] as HTMLElement);
    if (first === null || second === null) {
      throw new Error('Both entry editors did not mount.');
    }

    act(() => {
      first.dispatch({ selection: { anchor: first.state.doc.length } });
      first.focus();
    });
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    });
    await user.keyboard('{ArrowDown}');
    await waitFor(() => expect(second.state.selection.main.head).toBe(0));
    expect(editors[1]).toContain(document.activeElement);

    act(() => {
      second.dispatch({ selection: { anchor: 0 } });
      second.focus();
    });
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    });
    await user.keyboard('{ArrowUp}');
    await waitFor(() =>
      expect(first.state.selection.main.head).toBe(first.state.doc.length),
    );
    expect(editors[0]).toContain(document.activeElement);
  });

  it('marks the live end with the current clock', async () => {
    useWorkspaceWith(
      bucketOf('2026-01-05', [{ time: '09:15', content: '旧记录' }]),
    );
    renderPage();

    await screen.findByText('旧记录');
    expect(document.querySelector('[data-composer-now]')).toHaveTextContent(
      /现在\d{2}:\d{2}/u,
    );
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});
