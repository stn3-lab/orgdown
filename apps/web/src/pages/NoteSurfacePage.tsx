import { Navigate, useLocation, useSearchParams } from 'react-router-dom';
import ClusterBoardPage from './ClusterBoardPage';
import NotePage from './NotePage';

/**
 * One note, read as its body or as its material canvas.
 *
 * The address carries the reading, so these views do not create a second
 * destination or a second note identity. Unknown values fall back to the body.
 * `?view=annotations` was a reading of its own until references moved beside
 * the text (`ADR-0290`); an old address now lands on the body, with the rest of
 * the query kept.
 */
const NoteSurfacePage = () => {
  const [searchParams] = useSearchParams();
  const { pathname } = useLocation();
  const view = searchParams.get('view');

  if (view === 'annotations') {
    const next = new URLSearchParams(searchParams);
    next.delete('view');
    const query = next.toString();
    return <Navigate replace to={`${pathname}${query === '' ? '' : `?${query}`}`} />;
  }

  return view === 'canvas' ? <ClusterBoardPage /> : <NotePage />;
};

export default NoteSurfacePage;
