import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import NoteViewSwitch from './NoteViewSwitch';

/** Says what the last navigation was, so "a place" can be told from "a setting". */
const Probe = () => {
  const location = useLocation();
  const type = useNavigationType();
  return <p data-testid="probe">{`${type} ${location.pathname}${location.search}`}</p>;
};

const renderSwitch = () =>
  render(
    <MemoryRouter initialEntries={['/notes/%E5%86%99%E4%BD%9C']}>
      <Routes>
        <Route
          path="/notes/:slug"
          element={
            <NoteViewSwitch
              view="document"
              hrefFor={(view) =>
                view === 'canvas' ? '/notes/%E5%86%99%E4%BD%9C?view=canvas' : '/notes/%E5%86%99%E4%BD%9C'
              }
            />
          }
        />
      </Routes>
      <Probe />
    </MemoryRouter>,
  );

describe('the switch between a note’s two readings', () => {
  it('opens the other reading as a new step in history', async () => {
    const user = userEvent.setup();
    renderSwitch();

    expect(screen.getByRole('link', { name: '正文' })).toHaveAttribute('aria-current', 'page');

    await user.click(screen.getByRole('link', { name: '画布' }));

    /*
     * A reading is a place, not a setting (`ADR-0292`): switching to the board
     * and walking back has to return to the body, so this pushes. The scale of a
     * calendar or the section of the settings page are settings, and those
     * replace instead.
     */
    const probe = screen.getByTestId('probe');
    expect(probe).toHaveTextContent('PUSH');
    expect(probe).toHaveTextContent('?view=canvas');
  });
});
