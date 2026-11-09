import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';
import NoteSurfacePage from './NoteSurfacePage';

const notePage = vi.hoisted(() => ({ mounts: 0 }));

vi.mock('./NotePage', async () => {
  const React = await import('react');
  const MockNotePage = () => {
    React.useEffect(() => {
      notePage.mounts += 1;
    }, []);
    return React.createElement('p', null, '正文读法');
  };
  return {
    default: MockNotePage,
  };
});

/** What the address says now, after any redirect the surface made. */
const Address = () => {
  const { search, hash } = useLocation();
  return (
    <p>
      at:{search}
      {hash}
    </p>
  );
};

/** Moves to a second note, the way a tab or a link would. */
const GoToSecond = () => {
  const navigate = useNavigate();
  const { slug } = useParams();
  if (slug !== '第一篇') {
    return null;
  }
  return (
    <button type="button" onClick={() => navigate('/notes/第二篇')}>
      下一篇
    </button>
  );
};

/** Renders one note address through the surface that chooses its reading. */
const renderSurface = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/notes/:slug"
          element={
            <>
              <NoteSurfacePage />
              <Address />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );

describe('NoteSurfacePage', () => {
  it('opens the body when no reading is named', () => {
    renderSurface('/notes/技术调研');

    expect(screen.getByText('正文读法')).toBeInTheDocument();
  });

  it('sends a withdrawn canvas address to the body', () => {
    renderSurface('/notes/技术调研?view=canvas&section=summary#detail');

    expect(screen.getByText('正文读法')).toBeInTheDocument();
    expect(screen.getByText('at:?section=summary#detail')).toBeInTheDocument();
  });

  /*
   * References were a reading of their own until they moved beside the text
   * (`ADR-0290`), so an old address lands on the body — and whatever else the
   * address said, such as the section a link meant, still says it.
   */
  it('sends the old references reading to the body', () => {
    renderSurface('/notes/技术调研?view=annotations&section=summary');

    expect(screen.getByText('正文读法')).toBeInTheDocument();
    expect(screen.getByText('at:?section=summary')).toBeInTheDocument();
  });

  it('falls back to the body for an unknown reading', () => {
    renderSurface('/notes/技术调研?view=unknown');

    expect(screen.getByText('正文读法')).toBeInTheDocument();
  });

  it('starts a new page when the address names another note', async () => {
    notePage.mounts = 0;
    render(
      <MemoryRouter initialEntries={['/notes/第一篇']}>
        <Routes>
          <Route
            path="/notes/:slug"
            element={
              <>
                <NoteSurfacePage />
                <GoToSecond />
              </>
            }
          />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() => {
      expect(notePage.mounts).toBe(1);
    });

    fireEvent.click(screen.getByRole('button', { name: '下一篇' }));

    /*
     * Reusing the page instance would let the previous note's read state sit
     * under the new address until the next file arrived (`ADR-0333`).
     */
    await waitFor(() => {
      expect(notePage.mounts).toBe(2);
    });
  });
});
