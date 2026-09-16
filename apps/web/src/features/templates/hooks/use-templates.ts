import { useRequest } from 'ahooks';
import { useWorkspace } from '@/app/providers/workspace-context';
import { useWorkspaceRevision } from '@/app/providers/use-workspace-repositories';
import { listTemplates, type TemplateSummary } from '../model/templates';

/** What a component needs from the workspace's templates. */
export interface Templates {
  /** The templates, in name order; `undefined` until they are read. */
  readonly templates: readonly TemplateSummary[] | undefined;
  /** Re-reads them, after a template was written or deleted. */
  readonly refresh: () => void;
}

/**
 * Reads the workspace's templates (`F-OE-011`).
 *
 * Follows the workspace revision like every other derived view, so a template
 * written by another program — or by the "save as template" action two
 * components away — appears without anyone wiring a callback through.
 *
 * @returns The templates and a way to re-read them.
 */
export const useTemplates = (): Templates => {
  const { storage, status } = useWorkspace();
  const revision = useWorkspaceRevision();
  const { data, refresh } = useRequest(
    async () => (status === 'resolving' ? undefined : listTemplates(storage)),
    { refreshDeps: [storage, status, revision] },
  );

  return { templates: data, refresh };
};
