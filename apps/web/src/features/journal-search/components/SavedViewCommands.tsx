import { useNavigate } from 'react-router-dom';
import { useWorkspace } from '@/app/providers/workspace-context';
import { useCommands } from '@/features/commands';
import { savedQueryHref } from '../model/saved-queries';

/**
 * Puts the workspace's saved views in the command palette (`F-OE-014`).
 *
 * The rail used to list them under the journal row; the Mist rail is three
 * destinations and a week (`ADR-0266`), so the views live where every other
 * named action lives. A view is a query with a name, so opening one navigates to
 * the same address the query box would have produced.
 *
 * @returns Nothing; the component only registers commands.
 */
const SavedViewCommands = () => {
  const { settings } = useWorkspace();
  const navigate = useNavigate();
  const savedQueries = settings.savedQueries ?? [];

  useCommands(
    savedQueries.map((saved) => ({
      id: `view.${saved.name}`,
      title: `视图：${saved.name}`,
      keywords: ['view', 'saved', '视图', '保存的视图', saved.query],
      run: () => navigate(savedQueryHref(saved.query)),
    })),
  );

  return null;
};

export default SavedViewCommands;
