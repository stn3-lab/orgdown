import { useNavigate } from 'react-router-dom';
import { DEFAULT_EXPORT_LAYOUT } from '@orgdown/orgdown-export';
import { useWorkspace } from '@/app/providers/workspace-context';
import { useJournalExport } from '@/features/journal-export/use-journal-export';
import SettingsSurface from '@/features/journal-settings/SettingsSurface';
import { PageBody, PageShell, PageToolbar } from '@/shared/components/layouts/PageFrame';
import Button from '@/shared/components/ui/Button';

/**
 * Workspace settings as a page (`ADR-0266`).
 *
 * Settings used to be a sheet owned above the router, opened from three
 * different triggers. A sheet says the settings belong to whatever is behind
 * it, and that is the wrong sentence: they belong to the workspace, which is a
 * place with an address. As a page they can be linked to, walked back from and
 * named by the rail like every other destination.
 *
 * The export escape hatch (`ADR-0180`) lives here because this is where the
 * export layout is chosen; there is no reason for the workspace provider to
 * build it on every page.
 *
 * @returns The rendered settings page.
 */
const SettingsPage = () => {
  const { storage, settings } = useWorkspace();
  const navigate = useNavigate();

  /*
   * The workspace's own files, at their own paths, without anything
   * regenerating them (`ADR-0007`, `ADR-0180`).
   */
  const exporter = useJournalExport(storage, settings.exportLayout ?? DEFAULT_EXPORT_LAYOUT);

  return (
    <PageShell>
      <PageToolbar>
        <h1 className="text-h2-d font-semibold tracking-[-0.025em] text-text-primary">设置</h1>
        <p className="min-w-0 truncate text-label text-text-secondary">这个工作区的偏好</p>
        <div className="ml-auto">
          <Button
            variant="primary"
            onClick={() => {
              navigate(-1);
            }}
          >
            完成
          </Button>
        </div>
      </PageToolbar>
      <PageBody className="pb-20 pt-6">
        <SettingsSurface onExport={exporter.exportWorkspace} />
      </PageBody>
    </PageShell>
  );
};

export default SettingsPage;
