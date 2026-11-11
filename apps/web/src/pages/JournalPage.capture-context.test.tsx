import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { resolveJournalBucket } from '@orgdown/orgdown-core';
import type { StoragePort } from '@/shared/lib/storage';
import { WorkspaceProvider } from '@/app/providers/workspace-provider';
import { useWorkspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import JournalPage from './JournalPage';
import SettingsPage from './SettingsPage';

/**
 * Holds the carrier the page is actually writing to.
 *
 * jsdom has no IndexedDB and no directory picker, so the workspace resolves to
 * the in-memory carrier — the same one the page writes through, which is what
 * makes the file itself assertable.
 */
const carrier: { storage: StoragePort | null } = { storage: null };

const StorageProbe = () => {
  carrier.storage = useWorkspace().storage;
  return null;
};

/** Stands in for the window's back control, which is above this harness. */
const BackControl = () => {
  const navigate = useNavigate();
  return (
    <>
      <button type="button" onClick={() => navigate('/settings')}>
        窗口设置
      </button>
      <button type="button" onClick={() => navigate(-1)}>
        历史后退
      </button>
    </>
  );
};

const renderPage = () =>
  render(
    <WorkspaceProvider>
      <CommandProvider>
          <MemoryRouter>
            <StorageProbe />
            <Routes>
              <Route path="*" element={<JournalPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Routes>
            <BackControl />
          </MemoryRouter>
      </CommandProvider>
    </WorkspaceProvider>,
  );

/** Selects everything inside a node, the way a triple click would. */
const selectContents = (node: Node): void => {
  const range = document.createRange();
  range.selectNodeContents(node);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
};

/** The bucket a capture made now lands in, given the default granularity. */
const bucketPath = (): string => resolveJournalBucket(new Date(), 'weekly').path;

/** Puts a clipboard on `navigator`, the way a browser would. */
const stubClipboard = (text: string) => {
  const readText = vi.fn(async () => text);
  // `navigator.clipboard` is a getter in jsdom, so it takes a definition.
  Object.defineProperty(navigator, 'clipboard', { value: { readText }, configurable: true });
  return readText;
};

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, 'clipboard');
});

describe('JournalPage context capture', () => {
  it('remembers the entry a selection came from, and gives a way back to it', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByLabelText('写点什么'));
    await user.keyboard('间隔重复比死记硬背省时间{Enter}');

    const entryButton = await screen.findByRole('button', {
      name: '间隔重复比死记硬背省时间',
    });
    selectContents(entryButton);
    await user.keyboard('{Control>}{Shift>}s{/Shift}{/Control}');

    // The box opens with what was selected, and says where it came from.
    const box = await screen.findByLabelText('捕捉内容');
    expect(box).toHaveValue('间隔重复比死记硬背省时间');
    const dialog = within(screen.getByRole('dialog', { name: '记一条' }));
    expect(dialog.getByText('记下它来自')).toBeInTheDocument();
    // The whole moment, the way the entry's card prints it (`ADR-0122`).
    expect(
      dialog.getByText(/^\d{4}年\d+月\d+日 周[日一二三四五六] \d{2}:\d{2}$/),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '记下来' }));

    const storage = carrier.storage;
    expect(storage).not.toBeNull();
    const path = bucketPath();

    await waitFor(async () => {
      const text = await storage?.readText(path);
      expect(text).toMatch(/:CAPTURED_FROM: orgdown:\/\/journal\/[0-9a-f-]+/);
    });

    // The new entry points back at the one it was taken from, and following it
    // lands on the source entry.
    const chip = await screen.findByRole('button', { name: /^捕捉自 / });
    const sourceBlock = entryButton.closest('[data-entry-id]');
    expect(sourceBlock).not.toBeNull();

    await user.click(chip);

    await waitFor(() => {
      expect(sourceBlock).toHaveAttribute('data-highlighted', 'true');
    });
  });

  it('opens an empty box when nothing is selected', async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findByLabelText('写点什么');
    await user.keyboard('{Control>}{Shift>}s{/Shift}{/Control}');

    expect(await screen.findByLabelText('捕捉内容')).toHaveValue('');
    expect(screen.queryByText('记下它来自')).not.toBeInTheDocument();
  });

  it('does not look at the clipboard until the workspace asks for it', async () => {
    const user = userEvent.setup();
    const readText = stubClipboard('刚复制的一句话');
    renderPage();

    await screen.findByLabelText('写点什么');
    await user.keyboard('{Control>}{Shift>}s{/Shift}{/Control}');

    expect(await screen.findByLabelText('捕捉内容')).toHaveValue('');
    expect(readText).not.toHaveBeenCalled();
  });

  it('prefills from the clipboard once it is switched on, and records no source', async () => {
    const user = userEvent.setup();
    const readText = stubClipboard('刚复制的一句话');
    renderPage();

    // Turning it on is the user's explicit act (`F-CI-004.5` AC1).
    await user.click(await screen.findByRole('button', { name: '窗口设置' }));
    // The clipboard switch lives in the capture section (`ADR-0279`).
    await user.click(screen.getByRole('button', { name: '采集' }));
    await user.click(await screen.findByLabelText('允许上下文捕捉读取剪贴板'));
    await user.click(screen.getByRole('button', { name: '历史后退' }));

    await user.keyboard('{Control>}{Shift>}s{/Shift}{/Control}');

    // The box says where the text came from, so reading the clipboard is never
    // a surprise the user discovers afterwards.
    expect(await screen.findByLabelText('捕捉内容')).toHaveValue('刚复制的一句话');
    expect(screen.getByText('内容来自剪贴板')).toBeInTheDocument();
    expect(readText).toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: '记下来' }));

    const storage = carrier.storage;
    await waitFor(async () => {
      const text = await storage?.readText(bucketPath());
      expect(text).toContain('刚复制的一句话');
      // Where the text was picked up is not a fact about the notes.
      expect(text).not.toContain('CAPTURED_FROM');
    });
  });
});
