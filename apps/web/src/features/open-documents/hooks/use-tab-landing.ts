import { useMemoizedFn } from 'ahooks';
import { useNavigate } from 'react-router-dom';
import { useOpenDocuments } from '../store/open-documents-context';

/**
 * Where a window goes when its tabs close (`F-OE-005` US-OE-005.1).
 *
 * Three acts close tabs — the strip's `×`, and the commands that close the
 * others or every one of them — and a window that landed somewhere different
 * depending on which one was used would be three windows. So the rule is written
 * once, here: the tab that came forward takes the address with it, and a window
 * with nothing open shows the documents.
 *
 * A tab closing *behind* the reader moves nothing: `next` is the tab in front in
 * that case, which is the one the address already names.
 *
 * @returns The landing rule, given the tab that came forward.
 */
export const useTabLanding = (): ((next: string | null) => void) => {
  const documents = useOpenDocuments();
  const navigate = useNavigate();

  return useMemoizedFn((next: string | null) => {
    if (next === null) {
      navigate('/notes');
      return;
    }
    if (documents?.active !== next) {
      navigate(`/notes/${encodeURIComponent(next)}`);
    }
  });
};
