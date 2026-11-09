import { Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom';
import NotePage from './NotePage';

/**
 * One note, always opened as its document.
 *
 * The material canvas was permanently removed (`ADR-0326`). Old `?view=canvas`
 * and `?view=annotations` addresses are redirected to the body with the rest of
 * the query kept, so an existing section link still lands in the same place.
 */
const NoteSurfacePage = () => {
  const [searchParams] = useSearchParams();
  const { pathname, hash } = useLocation();
  const { slug } = useParams();
  const view = searchParams.get('view');

  if (view === 'annotations' || view === 'canvas') {
    const next = new URLSearchParams(searchParams);
    next.delete('view');
    const query = next.toString();
    return <Navigate replace to={`${pathname}${query === '' ? '' : `?${query}`}${hash}`} />;
  }

  /*
   * A document address gets its own page instance. Without the key, moving
   * between open notes reuses the previous read state: the old note stays under
   * the new address until the next file arrives, and opening a large document
   * looks like nothing happened (`ADR-0333`).
   */
  return <NotePage key={slug} />;
};

export default NoteSurfacePage;
