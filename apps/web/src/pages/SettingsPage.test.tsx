import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useNavigationType } from 'react-router-dom';
import { WorkspaceProvider } from '@/app/providers/workspace-provider';
import { SETTINGS_SECTIONS } from '@/features/journal-settings/model/settings-sections';
import SettingsPage from './SettingsPage';

/** Answers the agent bridge's `/agents` request with nothing installed. */
const stubCatalogue = (): void => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ agents: [], defaultAgent: '' }),
    })),
  );
};

/** Says what the last navigation was, so "a setting" can be told from "a place". */
const NavigationTypeProbe = () => (
  <p data-testid="navigation-type">{useNavigationType()}</p>
);

const renderPage = (entry = '/settings') =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <WorkspaceProvider>
        <Routes>
          <Route path="/settings" element={<SettingsPage />} />
        </Routes>
        <NavigationTypeProbe />
      </WorkspaceProvider>
    </MemoryRouter>,
  );

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('SettingsPage', () => {
  it('reads as a panel with a margin of its sections', async () => {
    stubCatalogue();
    renderPage();

    expect(await screen.findByRole('heading', { level: 1, name: '设置' })).toBeInTheDocument();

    /*
     * The margin lists every subject, and one of them is open (`ADR-0279`):
     * the others are one press away rather than seven sections below.
     */
    const nav = await screen.findByRole('navigation', { name: '设置分节' });
    const names = SETTINGS_SECTIONS.map((section) => section.label);
    expect(nav.querySelectorAll('button')).toHaveLength(names.length);
    expect(nav).toHaveClass('lg:hidden');
    expect(nav).toHaveAttribute('data-context-navigation-owner', 'page');

    for (const section of SETTINGS_SECTIONS) {
      expect(nav).toHaveTextContent(section.label);
    }

    // The first section is the one at the top, and it is the only one drawn.
    expect(nav.querySelector('[aria-current="true"]')).toHaveTextContent('工作区');
    expect(document.querySelectorAll('[data-settings-surface]')).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 2, name: '工作区' })).toHaveClass('sr-only');
    expect(screen.queryByRole('heading', { level: 2, name: '外观' })).not.toBeInTheDocument();
  });

  it('opens a section from the margin and keeps it in the address', async () => {
    stubCatalogue();
    const user = userEvent.setup();
    renderPage();

    const nav = await screen.findByRole('navigation', { name: '设置分节' });
    await user.click(within(nav).getByRole('button', { name: '外观' }));

    // The panel changed; the other sections did not come along.
    expect(await screen.findByRole('heading', { level: 2, name: '外观' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: '工作区' })).not.toBeInTheDocument();
    expect(nav.querySelector('[aria-current="true"]')).toHaveTextContent('外观');

    // The address carries the choice, so a reload lands on the same section.
    expect(screen.getByRole('group', { name: '明暗' })).toBeInTheDocument();

    /*
     * Choosing a subject is a setting, not a place (`ADR-0292`): walking back
     * from the settings page must leave it, not tour its sections. Page after
     * page of "back" is how a history stops being a history.
     */
    expect(screen.getByTestId('navigation-type')).toHaveTextContent('REPLACE');
  });

  it('opens the section named by the address', async () => {
    stubCatalogue();
    renderPage('/settings?section=settings-export');

    expect(await screen.findByRole('heading', { level: 2, name: '数据与导出' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: '设置分节' });
    expect(nav.querySelector('[aria-current="true"]')).toHaveTextContent('数据与导出');
  });

  it('falls back to the first section when the address names nothing it has', async () => {
    stubCatalogue();
    renderPage('/settings?section=settings-nope');

    expect(await screen.findByRole('heading', { level: 2, name: '工作区' })).toBeInTheDocument();
  });
});
