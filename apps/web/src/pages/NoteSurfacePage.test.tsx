import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import NoteSurfacePage from './NoteSurfacePage';

vi.mock('./NotePage', () => ({
  default: () => <p>正文读法</p>,
}));

vi.mock('./ClusterBoardPage', () => ({
  default: () => <p>资料读法</p>,
}));

/** Renders one note address through the surface that chooses its reading. */
const renderSurface = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/notes/:slug" element={<NoteSurfacePage />} />
      </Routes>
    </MemoryRouter>,
  );

describe('NoteSurfacePage', () => {
  it('opens the body when no reading is named', () => {
    renderSurface('/notes/技术调研');

    expect(screen.getByText('正文读法')).toBeInTheDocument();
    expect(screen.queryByText('资料读法')).not.toBeInTheDocument();
  });

  it.each(['annotations', 'canvas'])('opens the material reading for %s', (view) => {
    renderSurface(`/notes/技术调研?view=${view}`);

    expect(screen.getByText('资料读法')).toBeInTheDocument();
    expect(screen.queryByText('正文读法')).not.toBeInTheDocument();
  });

  it('falls back to the body for an unknown reading', () => {
    renderSurface('/notes/技术调研?view=unknown');

    expect(screen.getByText('正文读法')).toBeInTheDocument();
    expect(screen.queryByText('资料读法')).not.toBeInTheDocument();
  });
});
