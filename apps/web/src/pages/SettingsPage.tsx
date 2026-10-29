import { useNavigate, useSearchParams } from 'react-router-dom';
import { DEFAULT_EXPORT_LAYOUT } from '@orgdown/orgdown-export';
import { useWorkspace } from '@/app/providers/workspace-context';
import { useJournalExport } from '@/features/journal-export/use-journal-export';
import SettingsSurface from '@/features/journal-settings/SettingsSurface';
import { SETTINGS_SECTIONS } from '@/features/journal-settings/model/settings-sections';
import { PageBody, PageShell, PageToolbar } from '@/shared/components/layouts/PageFrame';
import Button from '@/shared/components/ui/Button';

/** The section a bare `/settings` opens on. */
const DEFAULT_SECTION = SETTINGS_SECTIONS[0].id;

/**
 * Workspace settings as a page (`ADR-0266`).
 *
 * Settings used to be a sheet owned above the router, opened from three
 * different triggers. A sheet says the settings belong to whatever is behind
 * it, and that is the wrong sentence: they belong to the workspace, which is a
 * place with an address. As a page they can be linked to, walked back from and
 * named by the rail like every other destination.
 *
 * The page shows **one section at a time** (`ADR-0279`), chosen from the margin
 * and carried in the address (`?section=workspace`): a settings page is a short
 * list of subjects, and reading one should not mean scrolling past seven others.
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
  const [searchParams, setSearchParams] = useSearchParams();

  const requested = searchParams.get('section');
  const section =
    SETTINGS_SECTIONS.find((candidate) => candidate.id === requested)?.id ?? DEFAULT_SECTION;

  /*
   * `replace` rather than push, like the task lists: browsing sections should
   * not fill the back stack with stops the reader never meant to return to.
   */
  const chooseSection = (id: string): void => {
    const params = new URLSearchParams(searchParams);
    if (id === DEFAULT_SECTION) {
      params.delete('section');
    } else {
      params.set('section', id);
    }
    setSearchParams(params, { replace: true });
  };

  /*
   * The workspace's own files, at their own paths, without anything
   * regenerating them (`ADR-0007`, `ADR-0180`).
   */
  const exporter = useJournalExport(storage, settings.exportLayout ?? DEFAULT_EXPORT_LAYOUT);

  return (
    <PageShell>
      <PageToolbar>
        <h1 className="truncate text-h1-m font-semibold tracking-[-0.032em] text-text-primary">
          设置
        </h1>
        <div className="ml-auto">
          <Button
            variant="primary"
            onClick={() => {
              // Settings are one page with one address; leaving it is a step back.
              navigate(-1);
            }}
          >
            完成
          </Button>
        </div>
      </PageToolbar>
      {/* The page ends 70px below its last line, as the prototype's does. */}
      <PageBody width="full" className="pb-[70px] pt-0">
        {/*
          The head's second line, under the sticky title (`ADR-0279`): the
          prototype stacks the workspace's name under the page's, and the air
          between them is what keeps the title from reading as a toolbar label.
          The gutter is the page's own, so the line begins where the margin and
          the panel begin.
        */}
        <p className="pt-1.5 text-label text-text-secondary">本地工作区 · 没有账户</p>
        <div className="mt-3 border-t border-border-toolbar pt-3 xl:grid xl:grid-cols-[180px_minmax(0,1fr)] xl:gap-11">
          {/*
            A margin of subjects, not a table of contents (`ADR-0279`): one is
            open at a time, and the chosen name says which.
          */}
          <nav
            aria-label="设置分节"
            className="mb-5 flex items-center gap-1 overflow-x-auto border-b border-border-toolbar pb-2 xl:sticky xl:top-[calc(var(--app-toolbar-height)+12px)] xl:mb-0 xl:flex-col xl:items-stretch xl:gap-px xl:self-start xl:overflow-visible xl:border-b-0 xl:pb-0"
          >
            {SETTINGS_SECTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-current={section === option.id ? 'true' : undefined}
                onClick={() => chooseSection(option.id)}
                className={`h-8 shrink-0 whitespace-nowrap rounded-[8px] px-2.5 text-left text-label transition-colors ${
                  section === option.id
                    ? 'bg-bg-active-pill font-medium text-text-primary shadow-[0_1px_2px_rgba(16,24,40,0.05),inset_0_0_0_1px_var(--app-border-active-ring)]'
                    : 'text-text-secondary hover:bg-bg-ui hover:text-text-primary'
                }`}
              >
                {option.label}
              </button>
            ))}
          </nav>

          <div className="min-w-0 xl:max-w-[820px]">
            <SettingsSurface section={section} onExport={exporter.exportWorkspace} />
            {/* The one sentence a page of settings still owes: what the files are. */}
            <p className="mt-8 border-t border-border-toolbar pt-3.5 text-caption text-text-disabled">
              这些设置只影响这台机器上的 OrgDown。文件本身仍然是纯文本。
            </p>
          </div>
        </div>
      </PageBody>
    </PageShell>
  );
};

export default SettingsPage;
