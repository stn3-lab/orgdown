import { useRequest } from 'ahooks';
import { resolveJournalBucket } from '@orgdown/orgdown-core';
import { toLocalDay } from '@/shared/lib/date/format-captured-at';
import {
  useJournalRepository,
  useWorkspaceRevision,
} from '@/app/providers/use-workspace-repositories';
import { useWorkspace } from '@/app/providers/workspace-context';

/** What today looks like, in one line (`F-IA-009`). */
export interface HomeSummary {
  /** Entries captured today. */
  readonly today: number;
  /** Open tasks in the whole workspace. */
  readonly open: number;
  /** Whether the numbers have been read yet. */
  readonly isReady: boolean;
}

/**
 * Says what today holds, under the home composer (`F-IA-009`).
 *
 * Two numbers and nothing else: what was put down today, and what is still
 * open. It is a starting point rather than a dashboard — the surface exists to
 * be talked to, and a strip of statistics would compete with the box.
 *
 * @returns Today's entries and the open task count.
 */
export const useHomeSummary = (): HomeSummary => {
  const { status, settings } = useWorkspace();
  const repository = useJournalRepository();
  const revision = useWorkspaceRevision();
  const isReady = status !== 'resolving';

  const { data } = useRequest(
    async () => {
      if (!isReady) {
        return undefined;
      }
      const today = toLocalDay(new Date());
      const bucket = resolveJournalBucket(new Date(), settings.journalGranularity);
      const [entries, tasks] = await Promise.all([
        repository.readEntries([bucket]),
        repository.tasks(),
      ]);
      return {
        today: entries.filter((ref) => ref.entry.day === today).length,
        open: tasks.open.length,
      };
    },
    { refreshDeps: [repository, isReady, revision] },
  );

  return { today: data?.today ?? 0, open: data?.open ?? 0, isReady: data !== undefined };
};
