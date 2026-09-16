import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import type { TagNode } from '@orgdown/orgdown-index';
import OverflowMenu from '@/shared/components/OverflowMenu';
import { clusterHref } from '@/features/clusters/model/cluster';

interface TagVocabularyProps {
  /** Top-level tags, with the tags written under them. */
  readonly nodes: readonly TagNode[];
  /** Starts a rename for a tag path. */
  readonly onRename: (name: string) => void;
  /** Starts a merge for a tag path. */
  readonly onMerge: (name: string) => void;
}

/** One level of the vocabulary, and the levels written under it. */
interface TagRowsProps extends TagVocabularyProps {
  /** Paths the reader has closed. */
  readonly closed: ReadonlySet<string>;
  /** Closes or opens a path. */
  readonly onToggle: (name: string) => void;
  /** Whether this list is nested inside a tag. */
  readonly nested: boolean;
}

/**
 * The vocabulary as a tree (`F-OE-010`).
 *
 * A tag is a path — `读书/技术` — and a flat list of paths makes a reader decode
 * the same prefix on every row. Nesting is the drawing, the same way it is for a
 * document's outline (`ADR-0069`): a child is a row inside its parent's row, so
 * the indentation is a few pixels rather than a column, and the structure is
 * legible without the count having to repeat it.
 *
 * The number on a row is what **following the row finds**: `tag:读书` matches
 * `读书` and everything written under it, so a parent's count is a roll-up rather
 * than a sum the reader has to do (`F-OE-014`).
 *
 * Rows start **open**. A vocabulary is a map of words the user chose, and a map
 * that hides half of itself until clicked is a map that has to be discovered
 * twice.
 *
 * @param props - Component props.
 * @returns The rendered rows.
 */
const TagRows = ({ nodes, onRename, onMerge, closed, onToggle, nested }: TagRowsProps) => {
  const navigate = useNavigate();

  return (
  <ul
    className={`divide-y divide-border-subtle ${
      nested ? 'ml-4 border-l border-border-subtle' : ''
    }`}
  >
    {nodes.map((node) => {
      const isClosed = closed.has(node.name);
      const hasChildren = node.children.length > 0;
      return (
        <li key={node.name}>
          <div className="flex items-center gap-1 pr-3">
            {hasChildren ? (
              <button
                type="button"
                aria-expanded={!isClosed}
                aria-label={`${isClosed ? '展开' : '收起'}：#${node.name}`}
                onClick={() => {
                  onToggle(node.name);
                }}
                /*
                 * Drawn at 24px rather than ringed: this control sits at the
                 * edge of a card that clips its contents (`overflow-hidden`), so
                 * a ring around it would be cut off on the side the card ends
                 * (`ADR-0225`). The icon inside stays the size it was.
                 */
                className="flex h-6 w-6 items-center justify-center rounded-control text-text-disabled transition-colors hover:bg-bg-ui hover:text-text-primary"
              >
                {isClosed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
              </button>
            ) : (
              /* The mark's column stays: rows of one list line up on their words. */
              <span aria-hidden="true" className="w-[22px]" />
            )}
            {/* A tag that cannot be followed is a label, not a tag. */}
            <Link
              to={`/?q=${encodeURIComponent(`tag:${node.name}`)}`}
              title={node.name}
              className="flex min-w-0 flex-1 items-center justify-between px-3 py-2.5 text-small text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
            >
              <span className="truncate">#{node.segment}</span>
              <span className="shrink-0 text-label tabular-nums text-text-disabled">
                {node.total} 处
              </span>
            </Link>
            {/*
              Renaming and merging write to every file that carries the tag, so
              they live where the vocabulary is looked at rather than on a chip
              somebody is about to click away from.
            */}
            <OverflowMenu
              label={`标签操作：${node.name}`}
              items={[
                /*
                 * A cluster is a name the workspace already uses (`ADR-0126`),
                 * and this page is where the names are looked at — so the way
                 * into one belongs beside the two acts that change the name.
                 */
                {
                  id: 'cluster',
                  label: '打开这个簇',
                  onSelect: () => navigate(clusterHref(node.name)),
                },
                {
                  id: 'rename',
                  label: '重命名…',
                  onSelect: () => {
                    onRename(node.name);
                  },
                },
                {
                  id: 'merge',
                  label: '合并到…',
                  onSelect: () => {
                    onMerge(node.name);
                  },
                },
              ]}
            />
          </div>
          {hasChildren && !isClosed && (
            <TagRows
              nodes={node.children}
              onRename={onRename}
              onMerge={onMerge}
              closed={closed}
              onToggle={onToggle}
              nested
            />
          )}
        </li>
      );
    })}
  </ul>
  );
};

/**
 * The vocabulary, open by default.
 *
 * @param props - Component props.
 * @returns The rendered vocabulary.
 */
const TagVocabulary = ({ nodes, onRename, onMerge }: TagVocabularyProps) => {
  const [closed, setClosed] = useState<ReadonlySet<string>>(() => new Set<string>());

  return (
    <TagRows
      nodes={nodes}
      onRename={onRename}
      onMerge={onMerge}
      closed={closed}
      onToggle={(name) => {
        setClosed((current) => {
          const next = new Set(current);
          if (next.has(name)) {
            next.delete(name);
          } else {
            next.add(name);
          }
          return next;
        });
      }}
      nested={false}
    />
  );
};

export default TagVocabulary;
