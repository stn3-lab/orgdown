import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BrowserRouter, Link, useLocation } from 'react-router-dom';
import type { Workspace } from '@/app/providers/workspace-context';
import {
  OpenDocumentsContext,
  type OpenDocumentsHost,
} from '@/features/open-documents';
import AppChrome from './AppChrome';

const workspaceRef = vi.hoisted(() => ({ current: null as Workspace | null }));
const chatRef = vi.hoisted(() => ({ isAvailable: true, isOpen: false, toggle: vi.fn() }));

vi.mock('@/app/providers/workspace-context', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/providers/workspace-context')>();
  return {
    ...actual,
    useWorkspace: () => workspaceRef.current,
  };
});

vi.mock('@/features/commands', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/commands')>();
  return {
    ...actual,
    useCommand: vi.fn(),
  };
});

vi.mock('@/features/universal-chat/store/chat-panel-context', () => ({
  useChatPanel: () => chatRef,
}));

/** Where the router stands, so a navigation can be read. */
const LocationProbe = () => {
  const location = useLocation();
  return (
    <>
      <p data-testid="location">{`${location.pathname}${location.search}${location.hash}`}</p>
      <Link to="/notes">打开文稿列表</Link>
      <Link to="/notes/%E7%A4%BA%E4%BE%8B">打开文稿</Link>
      <Link to="/tasks">打开待办</Link>
    </>
  );
};

const documents = (
  tabs: readonly string[] = ['窗格'],
  active: string | null = '窗格',
): OpenDocumentsHost => ({
  tabs,
  active,
  pinned: [],
  recentlyClosed: [],
  remember: vi.fn(),
  close: vi.fn(() => null),
  togglePin: vi.fn(),
  move: vi.fn(),
  closeOthers: vi.fn(() => null),
  closeAll: vi.fn(() => null),
  reopenClosed: vi.fn(() => null),
  rename: vi.fn(),
  forget: vi.fn(),
});

const renderChrome = (openDocuments = documents()) =>
  render(
    <BrowserRouter>
      <OpenDocumentsContext.Provider value={openDocuments}>
        <AppChrome />
        <LocationProbe />
      </OpenDocumentsContext.Provider>
    </BrowserRouter>,
  );

const seedWorkspace = (appearance: 'dark' | 'light', updateSettings = vi.fn(async () => undefined)) => {
  workspaceRef.current = {
    settings: { journalGranularity: 'weekly', appearance },
    updateSettings,
  } as unknown as Workspace;
  return updateSettings;
};

describe('AppChrome', () => {
  beforeEach(() => {
    seedWorkspace('dark');
    window.history.replaceState({ idx: 0 }, '', '/notes');
    window.sessionStorage.clear();
  });

  afterEach(() => {
    window.history.replaceState({ idx: 0 }, '', '/');
    window.sessionStorage.clear();
  });

  it('is one 46px drag row holding navigation, open documents and window tools', () => {
    renderChrome();

    const chrome = screen.getByRole('banner');
    expect(chrome).toHaveAttribute('data-app-chrome');
    expect(chrome).toHaveAttribute('data-window-drag');
    expect(screen.queryByRole('button', { name: '首页' })).not.toBeInTheDocument();
    expect(chrome).toContainElement(screen.getByRole('navigation', { name: '窗口标签' }));

    const leftControls = chrome.querySelector('[data-chrome-left-controls]');
    expect(leftControls).toHaveClass(
      'lg:w-[var(--app-chrome-controls-width)]',
      'lg:justify-end',
    );
  });

  it('enables back and forward only while the window history can move', async () => {
    const user = userEvent.setup();
    window.history.replaceState({ idx: 0 }, '', '/notes');
    window.history.pushState({ idx: 1 }, '', '/timeline');
    renderChrome();

    const back = screen.getByRole('button', { name: '后退' });
    const forward = screen.getByRole('button', { name: '前进' });
    expect(back).toBeEnabled();
    expect(forward).toBeDisabled();

    await user.click(back);
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/notes'));
    expect(back).toBeDisabled();
    expect(forward).toBeEnabled();

    await user.click(forward);
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/timeline'));
    expect(back).toBeEnabled();
    expect(forward).toBeDisabled();
  });

  it('clears the forward direction when a new page branches the history', async () => {
    const user = userEvent.setup();
    window.history.replaceState({ idx: 0 }, '', '/notes');
    window.history.pushState({ idx: 1 }, '', '/timeline');
    renderChrome();

    await user.click(screen.getByRole('button', { name: '后退' }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/notes'));
    expect(screen.getByRole('button', { name: '前进' })).toBeEnabled();

    await user.click(screen.getByRole('link', { name: '打开待办' }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/tasks'));
    expect(screen.getByRole('button', { name: '前进' })).toBeDisabled();
  });

  it('returns Home to the most recently used first-level destination', async () => {
    const user = userEvent.setup();
    window.history.replaceState({ idx: 0 }, '', '/timeline?compose=1#draft');
    renderChrome();

    expect(screen.getByRole('link', { name: '随记' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await user.click(screen.getByRole('link', { name: '打开文稿' }));
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent('/notes/%E7%A4%BA%E4%BE%8B'),
    );

    const home = await screen.findByRole('link', { name: '主页' });
    expect(home).not.toHaveAttribute('aria-current');
    expect(home.textContent).toBe('');
    await user.click(home);
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/notes'));
    expect(screen.getByRole('link', { name: '文稿' })).toHaveAttribute('aria-current', 'page');
  });

  it('opens workspace search from the chrome and names its shortcut', async () => {
    const user = userEvent.setup();
    renderChrome();

    const search = screen.getByRole('button', { name: '搜索' });
    expect(search).toHaveTextContent('⌘K');
    await user.click(search);

    expect(screen.getByTestId('location')).toHaveTextContent('/timeline?search=1');
  });

  it('offers the chat when the bridge is there, and says whether it is open', async () => {
    const user = userEvent.setup();
    renderChrome();

    const chat = screen.getByRole('button', { name: '对话' });
    expect(chat).toHaveAttribute('aria-pressed', 'false');

    await user.click(chat);

    expect(chatRef.toggle).toHaveBeenCalledTimes(1);
  });

  it('uses one fixed Home tab instead of repeating every system destination', async () => {
    renderChrome();

    const strip = screen.getByRole('navigation', { name: '窗口标签' });
    expect(await within(strip).findByRole('link', { name: '文稿' })).toBeInTheDocument();
    expect(within(strip).getByRole('link', { name: '窗格' })).toBeInTheDocument();
    expect(strip.querySelectorAll('[data-document-tab]')).toHaveLength(1);
  });
});
