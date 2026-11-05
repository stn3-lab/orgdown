import { useSearchParams } from 'react-router-dom';
import { DEFAULT_EXPORT_LAYOUT } from '@orgdown/orgdown-export';
import { useWorkspace } from '@/app/providers/workspace-context';
import { useJournalExport } from '@/features/journal-export/use-journal-export';
import SettingsSurface from '@/features/journal-settings/SettingsSurface';
import { SETTINGS_SECTIONS } from '@/features/journal-settings/model/settings-sections';
import { PageBody, PageIdentity, PageShell } from '@/shared/components/layouts/PageFrame';
import { ACTIVE_PILL_CLASS, QUIET_CHOICE_CLASS } from '@/shared/components/ui/surface';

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
      <PageIdentity title="设置" width="full" />
      {/* The page ends 70px below its last line, as the prototype's does. */}
      <PageBody width="full" className="pb-[70px]">
        <div
          data-settings-layout
          className="border-t border-border-toolbar pt-3"
        >
          {/*
            A margin of subjects, not a table of contents (`ADR-0279`): one is
            open at a time, and the chosen name says which.
          */}
          <nav
            aria-label="设置分节"
            data-page-context-nav
            className="mb-5 flex flex-wrap items-center gap-1 border-b border-border-toolbar pb-2"
          >
            {SETTINGS_SECTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-current={section === option.id ? 'true' : undefined}
                onClick={() => chooseSection(option.id)}
                className={`h-8 shrink-0 whitespace-nowrap rounded-control px-2.5 text-left text-label transition-colors ${
                  section === option.id ? ACTIVE_PILL_CLASS : QUIET_CHOICE_CLASS
                }`}
              >
                {option.label}
              </button>
            ))}
          </nav>

          <div data-settings-panel className="min-w-0 max-w-[820px]">
            <SettingsSurface section={section} onExport={exporter.exportWorkspace} />
          </div>
        </div>
      </PageBody>
    </PageShell>
  );
};

export default SettingsPage;
