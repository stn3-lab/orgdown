import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { WELCOME_SEEN_KEY } from '@/shared/lib/settings/welcome';
import WelcomePage from './WelcomePage';

const workspaceRef = vi.hoisted(() => ({ current: null as Workspace | null }));
const connectDirectory = vi.hoisted(() => vi.fn(async () => true));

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

/** Points the screen at a workspace in one of the three carriers it can meet. */
const useWorkspaceIn = (carrier: 'browser-with-picker' | 'browser-only' | 'folder'): void => {
  const sovereign = carrier === 'folder';
  workspaceRef.current = {
    storage: createMemoryStorage({}),
    status: sovereign ? 'directory' : 'indexeddb',
    isSovereign: sovereign,
    canConnectDirectory: carrier === 'browser-with-picker',
    settings: { journalGranularity: 'weekly' },
    connectDirectory,
    updateSettings: async () => undefined,
  };
};

/** The screen, inside the two addresses it can end on. */
const renderWelcome = () =>
  render(
    <MemoryRouter initialEntries={['/welcome']}>
      <LocationProbe />
      <Routes>
        <Route path="/welcome" element={<WelcomePage />} />
        <Route path="/timeline" element={<p>随记</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe('WelcomePage', () => {
  /*
   * The screen remembers that it was seen in `localStorage` (`ADR-0280`), and
   * the test environment has none, so this one is the device's memory.
   */
  const seen = new Map<string, string>();
  beforeEach(() => {
    seen.clear();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => seen.get(key) ?? null,
        setItem: (key: string, value: string) => {
          seen.set(key, value);
        },
      },
    });
    connectDirectory.mockClear();
  });

  it('explains what the application is and offers the folder first', () => {
    useWorkspaceIn('browser-with-picker');
    renderWelcome();

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      '先记下来。以后再想清楚。',
    );
    /* One entrance, one set of controls: the folder report does not repeat it. */
    const firstAction = document.querySelector<HTMLElement>('[data-welcome-first-action]');
    expect(firstAction).not.toBeNull();
    expect(within(firstAction as HTMLElement).getByRole('button', { name: '选择文件夹' })).toBeInTheDocument();
    expect(
      within(firstAction as HTMLElement).getByRole('button', { name: '先不连接，直接开始' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: '选择文件夹' })).toHaveLength(1);
  });

  it('asks the picker without leaving the screen, so the card can report the folder', async () => {
    useWorkspaceIn('browser-with-picker');
    renderWelcome();

    await userEvent.click(screen.getByRole('button', { name: '选择文件夹' }));

    expect(connectDirectory).toHaveBeenCalledTimes(1);
    expect(locationRef.path).toBe('/welcome');
  });

  it('enters the journal and remembers that the welcome was seen', async () => {
    useWorkspaceIn('browser-with-picker');
    renderWelcome();

    await userEvent.click(
      screen.getByRole('button', { name: '先不连接，直接开始' }),
    );

    await waitFor(() => expect(locationRef.path).toBe('/timeline'));
    expect(seen.get(WELCOME_SEEN_KEY)).toBe('1');
  });

  it('reports the folder and its permissions once a workspace is connected', () => {
    useWorkspaceIn('folder');
    renderWelcome();

    expect(screen.getByText('工作区已就绪')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: '进入随记' })).toHaveLength(1);
    // A connected folder has no picker to offer.
    expect(screen.queryByRole('button', { name: '选择文件夹' })).not.toBeInTheDocument();
  });

  it('says what a browser without the folder picker can keep', () => {
    useWorkspaceIn('browser-only');
    renderWelcome();

    expect(screen.getAllByRole('button', { name: '开始使用' })).toHaveLength(1);
    expect(screen.getByText(/清理站点数据时会一并删除/)).toBeInTheDocument();
  });
});
