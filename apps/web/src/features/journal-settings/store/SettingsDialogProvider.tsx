import { useMemo, useState, type ReactNode } from 'react';
import { DEFAULT_EXPORT_LAYOUT } from '@orgdown/orgdown-export';
import { useWorkspace } from '@/app/providers/workspace-context';
import { useJournalExport } from '@/features/journal-export/use-journal-export';
import JournalSettingsDialog from '../JournalSettingsDialog';
import { SettingsDialogContext, type SettingsDialogState } from './settings-dialog-context';

/**
 * Owns the workspace settings dialog.
 *
 * One dialog with more than one way in: the rail carries a row for it wherever
 * the rail exists, and a page whose rail is gone keeps its own trigger. Two
 * dialogs — one per trigger — would be two answers to "where do I change the
 * journal's granularity", and the second one would be the one the user did not
 * expect.
 *
 * It sits above the router because settings are about the workspace rather than
 * about the page that happens to be open, so a trigger on any page opens the
 * same dialog.
 *
 * Everything the dialog edits — the journal's granularity, the appearance, the
 * export layout, the capture switches and the preferred agent — is stored with
 * the workspace, which is the other reason the surface belongs here rather than
 * to the page that happens to offer it.
 *
 * @param props - The subtree every trigger may live in.
 * @returns The provider element.
 */
export const SettingsDialogProvider = ({ children }: { readonly children: ReactNode }) => {
  const { storage, settings } = useWorkspace();
  const [isOpen, setIsOpen] = useState(false);

  /*
   * The dialog's escape hatch for browser-only storage: the workspace's own
   * files, at their own paths, without anything regenerating them (`ADR-0007`,
   * `ADR-0180`).
   */
  const exporter = useJournalExport(storage, settings.exportLayout ?? DEFAULT_EXPORT_LAYOUT);

  const value = useMemo<SettingsDialogState>(
    () => ({
      isOpen,
      open: () => setIsOpen(true),
      close: () => setIsOpen(false),
    }),
    [isOpen],
  );

  return (
    <SettingsDialogContext.Provider value={value}>
      {children}
      <JournalSettingsDialog
        open={isOpen}
        onClose={value.close}
        onExport={exporter.exportWorkspace}
      />
    </SettingsDialogContext.Provider>
  );
};
