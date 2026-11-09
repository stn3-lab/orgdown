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
      <p data-testid="location-state">{JSON.stringify(location.state)}</p>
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

    const sidebarZone = chrome.querySelector<HTMLElement>('[data-chrome-sidebar-zone]');
    const leftControls = chrome.querySelector<HTMLElement>('[data-chrome-left-controls]');
    if (sidebarZone === null || leftControls === null) {
      throw new Error('Expected the chrome zones.');
    }
    expect(sidebarZone).toHaveClass(
      'lg:w-[calc(var(--app-rail-width)-var(--app-chrome-traffic-reserve))]',
    );
    expect(sidebarZone).toContainElement(leftControls);
    expect(leftControls).not.toHaveClass('lg:w-[var(--app-chrome-controls-width)]');
    expect(chrome.querySelector('[data-app-home]')).toBeNull();

    const fold = screen.getByRole('button', { name: '收起侧栏' });
    const back = screen.getByRole('button', { name: '后退' });
    expect(
      fold.compareDocumentPosition(back) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    const tabs = chrome.querySelector<HTMLElement>('[data-chrome-document-tabs]');
    expect(tabs).toHaveClass('lg:ml-2.5');
  });

  it('keeps fold and history together when the rail is folded', () => {
    render(
      <BrowserRouter>
        <OpenDocumentsContext.Provider value={documents()}>
          <AppChrome isSidebarCollapsed />
        </OpenDocumentsContext.Provider>
      </BrowserRouter>,
    );

    const chrome = screen.getByRole('banner');
    const sidebarZone = chrome.querySelector<HTMLElement>('[data-chrome-sidebar-zone]');
    if (sidebarZone === null) {
      throw new Error('Expected the chrome zones.');
    }
    expect(sidebarZone).toHaveClass('ml-1');
    expect(sidebarZone).not.toHaveClass(
      'lg:w-[calc(var(--app-rail-width)-var(--app-chrome-traffic-reserve))]',
    );
    expect(screen.getByRole('button', { name: '展开侧栏' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: '回到应用主页' })).not.toBeInTheDocument();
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

  it('uses open documents as the only tabs', () => {
    renderChrome();

    const strip = screen.getByRole('navigation', { name: '窗口标签' });
    expect(within(strip).getByRole('link', { name: '窗格' })).toBeInTheDocument();
    expect(strip.querySelectorAll('[data-document-tab]')).toHaveLength(1);
    expect(strip.querySelectorAll('[data-home-tab]')).toHaveLength(0);
    expect(screen.queryByRole('link', { name: '回到应用主页' })).not.toBeInTheDocument();
  });
});
