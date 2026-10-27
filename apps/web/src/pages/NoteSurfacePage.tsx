import { useSearchParams } from 'react-router-dom';
import ClusterBoardPage from './ClusterBoardPage';
import NotePage from './NotePage';

/**
 * One note, read as its body, references or material canvas.
 *
 * The address carries the reading, so these views do not create a second
 * destination or a second note identity. Unknown values fall back to the body.
 */
const NoteSurfacePage = () => {
  const [searchParams] = useSearchParams();
  const view = searchParams.get('view');

  return view === 'annotations' || view === 'canvas' ? (
    <ClusterBoardPage />
  ) : (
    <NotePage />
  );
};

export default NoteSurfacePage;
