import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import NoteSurfacePage from './NoteSurfacePage';

vi.mock('./NotePage', () => ({
  default: () => <p>正文读法</p>,
}));

vi.mock('./ClusterBoardPage', () => ({
  default: () => <p>资料读法</p>,
}));

/** What the address says now, after any redirect the surface made. */
const Address = () => {
  const { search } = useLocation();
  return <p>at:{search}</p>;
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
    expect(screen.queryByText('资料读法')).not.toBeInTheDocument();
  });

  it('opens the material canvas when it is named', () => {
    renderSurface('/notes/技术调研?view=canvas');

    expect(screen.getByText('资料读法')).toBeInTheDocument();
    expect(screen.queryByText('正文读法')).not.toBeInTheDocument();
  });

  /*
   * References were a reading of their own until they moved beside the text
   * (`ADR-0290`), so an old address lands on the body — and whatever else the
   * address said, such as the section a link meant, still says it.
   */
  it('sends the old references reading to the body', () => {
    renderSurface('/notes/技术调研?view=annotations&section=summary');

    expect(screen.getByText('正文读法')).toBeInTheDocument();
    expect(screen.queryByText('资料读法')).not.toBeInTheDocument();
    expect(screen.getByText('at:?section=summary')).toBeInTheDocument();
  });

  it('falls back to the body for an unknown reading', () => {
    renderSurface('/notes/技术调研?view=unknown');

    expect(screen.getByText('正文读法')).toBeInTheDocument();
    expect(screen.queryByText('资料读法')).not.toBeInTheDocument();
  });
});
