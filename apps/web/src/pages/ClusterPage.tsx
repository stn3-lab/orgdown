import { useRequest } from 'ahooks';
import { Link, useSearchParams } from 'react-router-dom';
import { Layers, Search } from 'lucide-react';
import { useWorkspace } from '@/app/providers/workspace-context';
import {
  useJournalRepository,
  useNoteRepository,
  useWorkspaceRevision,
} from '@/app/providers/use-workspace-repositories';
import {
  clusterHref,
  clusterQueries,
  clusterViews,
  clusterNoteName,
  membershipLabel,
  mergeMembers,
  parseClusterKey,
} from '@/features/clusters/model/cluster';
import { formatEntryStamp } from '@/shared/lib/date/format-captured-at';
import { savedQueryHref } from '@/features/journal-search/model/saved-queries';

/** How many documents one section shows before it says there are more. */
const SECTION_LIMIT = 50;

/**
 * One cluster: everything the workspace says belongs to a name (`F-OE-013`).
 *
 * The page is a **place**, and everything in it is derived — there is no cluster
 * record, no membership list and no conversion act (`ADR-0126`). What it shows
 * is the two ways a file can say it belongs: carrying the tag (or one written
 * under it), and pointing at the note with that name. A document that does both
 * is one row that says so.
 *
 * That is why the empty states matter here more than usual: an empty cluster is
 * almost always a *typo* (a name nobody wrote) rather than an empty project, and
 * the page says which reading it is by showing what it looked for.
 *
 * @returns The rendered page.
 */
const ClusterPage = () => {
  const [params] = useSearchParams();
  const name = parseClusterKey(params.get('key'));
  const { settings } = useWorkspace();
  const repository = useJournalRepository();
  const noteRepository = useNoteRepository();
  const revision = useWorkspaceRevision();

  const { data } = useRequest(
    async () => {
      if (name === null) {
        return null;
      }
      const queries = clusterQueries(name);
      const [byTag, byLink, own] = await Promise.all([
        repository.queryWorkspace(queries.byTag, SECTION_LIMIT),
        repository.queryWorkspace(queries.byLink, SECTION_LIMIT),
        noteRepository.read(clusterNoteName(name)),
      ]);

      return {
        notes: mergeMembers(
          byTag.notes,
          byLink.notes,
          (note) => note.id,
        ),
        entries: mergeMembers(
          byTag.entries,
          byLink.entries,
          (ref) => ref.entry.id,
        ),
        own,
      };
    },
    { refreshDeps: [repository, noteRepository, name, revision] },
  );

  if (name === null) {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-10">
        <h1 className="text-h1-d font-semibold tracking-tight">簇</h1>
        <p className="mt-2 text-small text-text-secondary">
          簇是一个名字：带这个名字的标签（含写在它下面的），或者指向同名笔记的引用，都算它的一员。
          从一个带命名空间的标签进来，例如 <code className="text-text-primary">#工作/项目A</code>。
        </p>
      </div>
    );
  }

  const queries = clusterQueries(name);
  const views = clusterViews(settings.savedQueries ?? [], name);
  const notes = data?.notes ?? [];
  const entries = data?.entries ?? [];

  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-10">
      <header className="border-b border-border-subtle pb-4">
        <p className="flex items-center gap-1.5 text-label text-text-secondary">
          <Layers size={13} strokeWidth={1.75} aria-hidden="true" />
          簇
        </p>
        <h1 className="mt-1 text-h1-d font-semibold tracking-tight">{name}</h1>
        <p className="mt-1 text-small text-text-disabled">
          {notes.length + entries.length} 条记录 · 用
          <code className="mx-1 text-text-secondary">{queries.byTag}</code>与
          <code className="mx-1 text-text-secondary">{queries.byLink}</code>找到的
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {data?.own != null && (
            <Link
              to={`/notes/${encodeURIComponent(clusterNoteName(name))}`}
              className="rounded-full border border-border-default px-3 py-1.5 text-small text-text-primary transition-colors hover:bg-bg-ui"
            >
              打开同名笔记
            </Link>
          )}
          <Link
            to={savedQueryHref(queries.byTag)}
            className="flex items-center gap-1.5 rounded-full border border-border-default px-3 py-1.5 text-small text-text-secondary transition-colors hover:bg-bg-ui"
          >
            <Search size={13} strokeWidth={1.75} aria-hidden="true" />
            在时间线上看
          </Link>
        </div>
      </header>

      {notes.length + entries.length === 0 && (
        <p className="mt-6 text-small text-text-secondary">
          这个名字还没有任何记录。给一篇笔记写上{" "}
          <code className="text-text-primary">#{name}</code>，或者在别处引用{" "}
          <code className="text-text-primary">[[{name}]]</code>，它就会出现在这里。
        </p>
      )}

      {notes.length > 0 && (
        <section aria-label="笔记" className="mt-6">
          <h2 className="text-label font-medium text-text-secondary">
            笔记 <span className="tabular-nums text-text-disabled">{notes.length}</span>
          </h2>
          <ul className="mt-2 space-y-2">
            {notes.map(({ member, via }) => (
              <li key={member.id}>
                <Link
                  to={`/notes/${encodeURIComponent(member.id)}`}
                  className="block rounded-card bg-bg-subtle px-4 py-3 shadow-card transition-shadow hover:shadow-overlay"
                >
                  <span className="text-body font-medium text-text-primary">{member.title}</span>
                  {member.snippet !== '' && (
                    <span className="mt-1 block line-clamp-2 text-small text-text-secondary">
                      {member.snippet}
                    </span>
                  )}
                  <span className="mt-1 block text-label text-text-disabled">
                    {membershipLabel(via)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {entries.length > 0 && (
        <section aria-label="记录" className="mt-6">
          <h2 className="text-label font-medium text-text-secondary">
            记录 <span className="tabular-nums text-text-disabled">{entries.length}</span>
          </h2>
          <ul className="mt-2 space-y-2">
            {entries.map(({ member, via }) => {
              /* The block the entry is drawn as (`JournalBlock`) is on the
                 timeline; the page points at it by id. */
              const anchor = `/?entry=${encodeURIComponent(member.entry.id)}`;
              const first = member.entry.content.split('\n').find((line) => line.trim() !== '');
              return (
                <li key={member.entry.id}>
                  <Link
                    to={anchor}
                    className="block rounded-card bg-bg-subtle px-4 py-3 shadow-card transition-shadow hover:shadow-overlay"
                  >
                    <span className="text-label text-text-disabled">
                      {formatEntryStamp(member.entry.createdAt)}
                    </span>
                    <span className="mt-1 block text-body text-text-primary">
                      {first ?? member.entry.content}
                    </span>
                    <span className="mt-1 block text-label text-text-disabled">
                      {membershipLabel(via)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {views.length > 0 && (
        <section aria-label="这个簇的视图" className="mt-6">
          <h2 className="text-label font-medium text-text-secondary">
            这个簇的视图{" "}
            <span className="tabular-nums text-text-disabled">{views.length}</span>
          </h2>
          <p className="mt-1 text-label text-text-disabled">
            查询里提到这个名字的视图（`F-OE-014`）：把它们存在这里，簇就记得自己该怎么被读。
          </p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {views.map((view) => (
              <li key={view.name}>
                <Link
                  to={savedQueryHref(view.query)}
                  className="rounded-full bg-bg-ui px-3 py-1 text-small text-text-secondary transition-colors hover:text-text-primary"
                >
                  {view.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="mt-8 text-label text-text-disabled">
        这个页面没有任何自己的存储：成员是每次读文件读出来的（`ADR-0002`）。
        改名或改标签，这里就跟着变。
      </p>
      <p className="mt-1 text-label text-text-disabled">
        直接地址：<code className="text-text-secondary">{clusterHref(name)}</code>
      </p>
    </div>
  );
};

export default ClusterPage;
