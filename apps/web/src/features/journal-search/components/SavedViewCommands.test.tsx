import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { CommandProvider } from '@/features/commands';
import { useWorkspace } from '@/app/providers/workspace-context';
import SavedViewCommands from './SavedViewCommands';

vi.mock('@/app/providers/workspace-context', () => ({
  useWorkspace: vi.fn(),
}));

/** Writes the address into the DOM so the test can read where a command went. */
const Address = () => {
  const location = useLocation();
  return <p data-testid="address">{`${location.pathname}${location.search}`}</p>;
};

/**
 * The rail is three destinations and a week, so saved views are palette
 * entries (`ADR-0266`): saving one must still leave a way back to it.
 */
describe('SavedViewCommands', () => {
  it('lists a saved view and opens the query it stands for', async () => {
    vi.mocked(useWorkspace).mockReturnValue({
      settings: {
        savedQueries: [{ name: '待整理', query: 'tag:读书 -tag:archive' }],
      },
    } as unknown as ReturnType<typeof useWorkspace>);

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/timeline']}>
        <CommandProvider>
          <SavedViewCommands />
          <Address />
        </CommandProvider>
      </MemoryRouter>,
    );

    await user.keyboard('{Meta>}{Shift>}p{/Shift}{/Meta}');
    await user.type(screen.getByRole('textbox'), '待整理');
    await user.click(await screen.findByRole('button', { name: /视图：待整理/ }));

    expect(screen.getByTestId('address')).toHaveTextContent(
      '/?q=tag%3A%E8%AF%BB%E4%B9%A6%20-tag%3Aarchive',
    );
  });
});
