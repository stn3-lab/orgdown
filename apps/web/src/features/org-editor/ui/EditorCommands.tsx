import { foldAll, unfoldAll } from '@codemirror/language';
import { useCommand } from '@/features/commands';
import { focusedEditor } from '../model/focused-editor';

/**
 * The editing commands that belong to the window rather than to a key
 * (`ADR-0062`).
 *
 * Obsidian's folding commands are palette commands — "To collapse all sections,
 * open the Command palette, and then select **Fold all headings and lists**"
 * (R44) — and they are the first thing a long document needs and the last thing
 * anybody finds a key for. Ours live here, registered once for the whole
 * window, and act on the editor the user was last in.
 *
 * Renders nothing: a command is a registration, not a surface.
 *
 * @returns `null`.
 */
const EditorCommands = () => {
  useCommand({
    id: 'editor.foldAll',
    title: '全部折叠',
    keywords: ['fold', 'collapse', 'fold all', '折叠', '收起', '大纲'],
    run: () => {
      const view = focusedEditor();
      if (view !== null) {
        // CodeMirror's own: it walks the document asking our `foldService` what
        // folds, so "everything" means every foldable heading (`ADR-0337`).
        foldAll(view);
      }
    },
  });

  useCommand({
    id: 'editor.unfoldAll',
    title: '全部展开',
    keywords: ['unfold', 'expand', 'unfold all', '展开', '打开'],
    run: () => {
      const view = focusedEditor();
      if (view !== null) {
        unfoldAll(view);
      }
    },
  });

  return null;
};

export default EditorCommands;
