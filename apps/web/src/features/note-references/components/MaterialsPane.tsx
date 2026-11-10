import { Link } from 'react-router-dom';
import { Link2 } from 'lucide-react';
import type { BacklinkSource } from '@/entities/journal-entry/api/journal-repository';
import { documentHref } from '@/shared/lib/org/document-href';
import { formatJournalDay } from '@/shared/lib/date/format-captured-at';
import { sectionAt, type OutlineEntry } from '@/features/note-outline/model/outline';

interface MaterialsPaneProps {
  /** What this note points at, as the reference index reports it. */
  readonly references: readonly BacklinkSource[];
  /** The note's headings, so a material can say which section it is in. */
  readonly sections: readonly OutlineEntry[];
}

/** One group of materials: a section of the note, or the text above every heading. */
interface Bucket {
  /** Stable key: the section's anchor, or the fallback it belongs to. */
  readonly key: string;
  /** What the group is called. */
  readonly title: string;
  readonly items: readonly BacklinkSource[];
}

/** The group a material belongs to, by the line it is written on. */
const bucketOf = (
  item: BacklinkSource,
  sections: readonly OutlineEntry[],
): { readonly key: string; readonly title: string } => {
  if (item.line === null) {
    return { key: 'unknown', title: '位置未知' };
  }
  const section = sectionAt(sections, item.line);
  return section === null
    ? { key: 'opening', title: '开头' }
    : { key: section.anchor, title: section.title };
};

/**
 * The material beside a document, by the section it is written in
 * (`ADR-0285`).
 *
 * A document is read with what it quotes in sight: the note has always kept
 * those links, and until now they were listed at its end — after the reader had
 * finished, in one list whose order was the order of the index rather than the
 * order of the text.
 *
 * Every material here is anchored, because that is what a reference in this
 * workspace *is*: the link is written in the text (`ADR-0061`). There is no
 * "not yet placed" group to invent (`ADR-0285`).
 *
 * @param props - Component props.
 * @returns The rendered pane, or nothing when the note points at nothing.
 */
const MaterialsPane = ({ references, sections }: MaterialsPaneProps) => {
  if (references.length === 0) {
    return null;
  }
  const buckets = new Map<string, { readonly title: string; readonly items: BacklinkSource[] }>();
  for (const item of references) {
    const { key, title } = bucketOf(item, sections);
    const bucket = buckets.get(key) ?? { title, items: [] };
    bucket.items.push(item);
    buckets.set(key, bucket);
  }
  /* Reading order: the text above the first heading, its sections, then the unknown. */
  const ordered: Bucket[] = [
    ...['opening', ...sections.map((section) => section.anchor)]
      .map((key): Bucket | null => {
        const bucket = buckets.get(key);
        return bucket === undefined ? null : { key, title: bucket.title, items: bucket.items };
      })
      .filter((bucket): bucket is Bucket => bucket !== null),
    ...(buckets.get('unknown') === undefined
      ? []
      : [
          {
            key: 'unknown',
            title: buckets.get('unknown')?.title ?? '',
            items: buckets.get('unknown')?.items ?? [],
          },
        ]),
  ];

  return (
    <aside
      aria-label="段落旁"
      className="sticky top-6 hidden w-[var(--app-context-width)] shrink-0 xl:block"
    >
      <div className="border-b border-border-toolbar pb-2">
        <p className="flex items-center gap-1.5 text-label font-medium text-text-secondary">
          <Link2 size={12} strokeWidth={1.6} aria-hidden="true" />
          段落旁
        </p>
        <p className="mt-0.5 text-caption text-text-disabled">
          这篇文稿引用 {references.length} 份材料
        </p>
      </div>
      <div className="flex flex-col gap-5 pt-3">
        {ordered.map((bucket) => (
          <section key={bucket.key}>
            <h2 className="text-caption font-medium text-text-secondary">{bucket.title}</h2>
            <ul className="mt-1.5 flex flex-col">
              {bucket.items.map((item) => (
                <li key={`${item.kind}:${item.id}`}>
                  <Link
                    to={documentHref(item.kind, item.id)}
                    className="block truncate rounded-control px-1 py-1 text-small text-text-primary transition-colors hover:bg-bg-ui-hover"
                  >
                    {item.label}
                  </Link>
                  <p className="truncate px-1 text-caption text-text-disabled">
                    {item.kind === 'journal'
                      ? item.day === ''
                        ? '随记'
                        : formatJournalDay(item.day)
                      : '文稿'}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </aside>
  );
};

export default MaterialsPane;
