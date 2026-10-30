import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import type { Workspace } from '@/app/providers/workspace-context';
import AppChrome from './AppChrome';

const workspaceRef = vi.hoisted(() => ({ current: null as Workspace | null }));
const commandRef = vi.hoisted(() => ({ openPalette: vi.fn() }));
const chatRef = vi.hoisted(() => ({ isAvailable: true, isOpen: false, toggle: vi.fn() }));

vi.mock('@/app/providers/workspace-context', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/providers/workspace-context')>();
  return {
    ...actual,
    useWorkspace: () => workspaceRef.current,
  };
});

vi.mock('@/features/commands', () => ({
  useCommandHost: () => ({ openPalette: commandRef.openPalette }),
}));

vi.mock('@/features/universal-chat/store/chat-panel-context', () => ({
  useChatPanel: () => chatRef,
}));

/** Where the router stands, so a navigation can be read. */
const LocationProbe = () => {
  const location = useLocation();
  return <p data-testid="location">{`${location.pathname}${location.search}`}</p>;
};

const renderChrome = () =>
  render(
    <MemoryRouter initialEntries={['/notes']}>
      <AppChrome />
      <LocationProbe />
    </MemoryRouter>,
  );

const seedWorkspace = (appearance: 'dark' | 'light', updateSettings = vi.fn(async () => undefined)) => {
  workspaceRef.current = {
    settings: { journalGranularity: 'weekly', appearance },
    updateSettings,
  } as unknown as Workspace;
  return updateSettings;
};

describe('AppChrome', () => {
  it('is the window strip: one 46px drag row above the rail and the card', () => {
    seedWorkspace('dark');
    renderChrome();

    const chrome = screen.getByRole('banner');
    expect(chrome).toHaveAttribute('data-app-chrome');
    expect(chrome).toHaveAttribute('data-window-drag');
  });

  it('walks the window history from the chrome, on every screen', async () => {
    const user = userEvent.setup();
    seedWorkspace('dark');
    render(
      <MemoryRouter initialEntries={['/notes', '/timeline']} initialIndex={1}>
        <AppChrome />
        <LocationProbe />
      </MemoryRouter>,
    );

    /*
     * History belongs to the window (`ADR-0292`): the journal used to be the
     * only screen with these two, so walking back from the settings meant
     * finding a control that page happened to draw.
     */
    await user.click(screen.getByRole('button', { name: '后退' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/notes');

    await user.click(screen.getByRole('button', { name: '前进' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/timeline');
  });

  it('opens the command palette from the window, not from a page', async () => {
    const user = userEvent.setup();
    seedWorkspace('dark');
    renderChrome();

    await user.click(screen.getByRole('button', { name: '命令面板' }));

    expect(commandRef.openPalette).toHaveBeenCalledTimes(1);
  });

  it('captures from any page by walking to the journal composer', async () => {
    const user = userEvent.setup();
    seedWorkspace('dark');
    renderChrome();

    await user.click(screen.getByRole('button', { name: '记' }));

    expect(screen.getByTestId('location')).toHaveTextContent('/timeline?compose=1');
  });

  it('offers the chat when the bridge is there, and says whether it is open', async () => {
    const user = userEvent.setup();
    seedWorkspace('dark');
    renderChrome();

    const chat = screen.getByRole('button', { name: '对话' });
    expect(chat).toHaveAttribute('aria-pressed', 'false');

    await user.click(chat);

    expect(chatRef.toggle).toHaveBeenCalledTimes(1);
  });

  it('switches appearance from the chrome, and holds no second control in the rail', async () => {
    const user = userEvent.setup();
    const updateSettings = seedWorkspace('dark');
    renderChrome();

    const toggle = screen.getByRole('button', { name: '当前为深色，切换到浅色' });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');

    await user.click(toggle);

    expect(updateSettings).toHaveBeenCalledWith({ appearance: 'light' });
  });

  it('holds no document strip: the tabs stand on the card, not on the plane', () => {
    seedWorkspace('dark');
    renderChrome();

    // `ADR-0270`: a tab belongs to the paper it opens, so the chrome keeps its
    // left side as the window's drag handle and the strip is drawn by `Layout`.
    expect(screen.queryByRole('navigation', { name: '打开的文稿' })).not.toBeInTheDocument();
  });
});
