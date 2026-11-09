import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { WorkspaceSettings } from '@/shared/lib/settings/workspace-settings';
import { WELCOME_SEEN_KEY } from '@/shared/lib/settings/welcome';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import { ChatPanelProvider } from '@/features/universal-chat/store/ChatPanelProvider';
import {
  OpenDocumentsContext,
  type OpenDocumentsHost,
} from '@/features/open-documents';
import { APP_HOME_STATE } from '@/shared/lib/navigation/app-home';
import JournalPage from './JournalPage';
import HomePage from './HomePage';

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

const locationRef = { path: '' };

const LocationProbe = () => {
  const location = useLocation();
  locationRef.path = `${location.pathname}${location.search}`;
  return null;
};

/** Points the start address at a workspace with one entry and one setting. */
const useWorkspaceWith = (
  chatPlacement: 'dock' | 'home' | 'off',
  settings: Partial<WorkspaceSettings> = {},
): void => {
  workspaceRef.current = {
    storage: createMemoryStorage({
      'journal/2026/2026-09-07.org': [
        '#+TITLE: 2026-09-07',
        '',
        '* 2026-09-07 周一',
        '** 09:15 复盘要跟日程表一起做',
        '   :PROPERTIES:',
        '   :ID: entry-1',
        '   :CREATED: 2026-09-07T01:15:00.000Z',
        '   :UPDATED: 2026-09-07T01:15:00.000Z',
        '   :END:',
        '',
      ].join('\n'),
    }),
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly', chatPlacement, ...settings },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
};

/**
 * The start address, inside a window that has something open.
 *
 * @param path - The address the window was loaded with.
 * @param host - What the window holds; nothing by default.
 * @param state - The router state carried by the initial address.
 * @returns The host the page was given.
 */
const renderStart = (
  path = '/',
  host: Partial<OpenDocumentsHost> = {},
  state: unknown = null,
): OpenDocumentsHost => {
  const url = new URL(path, 'http://localhost');
  const value: OpenDocumentsHost = {
    tabs: [],
    active: null,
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
    ...host,
  };
  render(
    <CommandProvider>
        <ChatPanelProvider>
          <OpenDocumentsContext.Provider value={value}>
            <MemoryRouter
              initialEntries={[
                {
                  pathname: url.pathname,
                  search: url.search,
                  hash: url.hash,
                  state,
                },
              ]}
            >
              <LocationProbe />
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/timeline" element={<JournalPage />} />
                <Route path="/notes/:slug" element={<p>一篇文稿</p>} />
                <Route path="/welcome" element={<p>第一次见面</p>} />
              </Routes>
            </MemoryRouter>
          </OpenDocumentsContext.Provider>
        </ChatPanelProvider>
    </CommandProvider>,
  );
  return value;
};

describe('HomePage', () => {
  /*
   * The welcome screen is the first visit only (`ADR-0280`); every other test
   * here is about the morning after, so the device has seen it. The test
   * environment has no `localStorage`, so this one is the device's memory.
   */
  const seen = new Map<string, string>();
  beforeEach(() => {
    seen.clear();
    seen.set(WELCOME_SEEN_KEY, '1');
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => seen.get(key) ?? null,
        setItem: (key: string, value: string) => {
          seen.set(key, value);
        },
        removeItem: (key: string) => {
          seen.delete(key);
        },
      },
    });
  });

  it('opens on the welcome screen the first time this device starts', async () => {
    globalThis.localStorage.removeItem(WELCOME_SEEN_KEY);
    useWorkspaceWith('dock');
    renderStart('/', { tabs: ['周回顾'], active: '周回顾' });

    expect(await screen.findByText('第一次见面')).toBeInTheDocument();
    // It replaces the start address: the back key does not return to it.
    expect(locationRef.path).toBe('/welcome');
  });

  it('opens on the timeline by default, at the timeline’s own address', async () => {
    useWorkspaceWith('dock');
    renderStart();

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('随记');
    // The hand-over keeps one address meaning one thing (`ADR-0026`).
    await waitFor(() => expect(locationRef.path).toBe('/timeline'));
  });

  it('opens on the chat when the workspace asks for it', async () => {
    useWorkspaceWith('home');
    renderStart();

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      '有什么想法？丢给我就好。',
    );
    expect(screen.getByLabelText('对工作区说话')).toHaveFocus();
    expect(screen.getByRole('link', { name: '打开随记' })).toHaveAttribute('href', '/timeline');
    expect(locationRef.path).toBe('/');
  });

  it('lets the application mark bypass resume and follow the home settings', async () => {
    useWorkspaceWith('home');
    renderStart('/', { tabs: ['周回顾'], active: '周回顾' }, APP_HOME_STATE);

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      '有什么想法？丢给我就好。',
    );
    expect(locationRef.path).toBe('/');
  });

  it('lets the application mark open the timeline instead of the last document', async () => {
    useWorkspaceWith('dock');
    renderStart('/', { tabs: ['周回顾'], active: '周回顾' }, APP_HOME_STATE);

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('随记');
    await waitFor(() => expect(locationRef.path).toBe('/timeline'));
  });

  it('hands a specific request to the timeline even when the chat is home', async () => {
    // An old `/?entry=…` bookmark names something; the chat is not that
    // something, so the query is not swallowed by it.
    useWorkspaceWith('home');
    renderStart('/?entry=entry-1');

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('随记');
    await waitFor(() => expect(locationRef.path).toBe('/timeline?entry=entry-1'));
  });

  it('says nothing about the timeline when the chat is switched off', async () => {
    useWorkspaceWith('off');
    renderStart();

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('随记');
    await waitFor(() => expect(locationRef.path).toBe('/timeline'));
  });

  it('hands back the note that was in front when the workspace resumes', async () => {
    /*
     * `AC-OE-005.4`: opening OrgDown should give back the document somebody was
     * writing. The start address is the one address that means "wherever I was",
     * so the answer replaces the timeline hand-over rather than racing it.
     */
    useWorkspaceWith('dock');
    renderStart('/', { tabs: ['间隔重复', '周回顾'], active: '周回顾' });

    expect(await screen.findByText('一篇文稿')).toBeInTheDocument();
    await waitFor(() => expect(locationRef.path).toBe('/notes/%E5%91%A8%E5%9B%9E%E9%A1%BE'));
  });

  it('opens on the timeline when the workspace chose the journal', async () => {
    /*
     * `ADR-0280`: 进入随记 says the first act of the day is writing, so it wins
     * over both the resume and a chat standing at home.
     */
    useWorkspaceWith('home', { startup: 'journal' });
    renderStart('/', { tabs: ['周回顾'], active: '周回顾' });

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('随记');
    await waitFor(() => expect(locationRef.path).toBe('/timeline'));
  });

  it('still hands a named request to the timeline when notes were open', async () => {
    // `?entry=…` names something specific, which is the opposite of "wherever I
    // was": a resume must not swallow it.
    useWorkspaceWith('dock');
    renderStart('/?entry=entry-1', { tabs: ['周回顾'], active: '周回顾' });

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('随记');
    await waitFor(() => expect(locationRef.path).toBe('/timeline?entry=entry-1'));
  });
});
