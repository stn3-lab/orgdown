import { useEffect, useMemo, useRef } from 'react';
import { outlineTree, type OutlineEntry, type OutlineNode } from '../model/outline';

interface NoteOutlineProps {
  /** Sections to list, in document order. */
  readonly entries: readonly OutlineEntry[];
  /** Section to mark as the one being read, by anchor. */
  readonly current: string | null;
  /** Follows an entry, the same way a link to that section is followed. */
  readonly onOpen: (anchor: string) => void;
  /** Uses the rail's typography when the outline shares the app navigation. */
  readonly variant?: 'default' | 'rail';
}

/** What one list of the tree needs, wherever it is drawn. */
interface OutlineListProps {
  /** The sections to draw at this depth. */
  readonly nodes: readonly OutlineNode[];
  /** Section to mark as the one being read, by anchor. */
  readonly current: string | null;
  /** Follows an entry, the same way a link to that section is followed. */
  readonly onOpen: (anchor: string) => void;
  /** Whether this list is nested inside a section. */
  readonly nested: boolean;
  /** Zero-based depth in the rendered tree. */
  readonly depth: number;
  readonly variant: 'default' | 'rail';
}

/**
 * One level of the tree, and the levels written inside it.
 *
 * Nesting is the drawing. A list inside a section is drawn as a list inside the
 * row of that section, so the browser draws the indent guide — a hairline on the
 * nested list's own edge — and it spans exactly the sections it belongs to.
 * This is why the rows carry no indentation of their own: the outline used to
 * indent every row by its number of stars, which staircased eight levels off the
 * side of a 208px pane and left no line to say where each step came from.
 *
 * The step is deliberately small and follows the reference: VS Code's tree
 * indent defaults to 8px (R49), so a tree's indentation is a few pixels, not a
 * column. The rail is narrower than the default pane, so it uses an even
 * tighter step there and keeps a deep document readable without sacrificing
 * most of its width to guides.
 *
 * The rail has one spine for the complete tree rather than a guide per level.
 * At a four-pixel step, parallel rules at 9px, 13px, 17px and beyond read as a
 * fence rather than as hierarchy. The step carries the depth and the single
 * spine shares the static navigation's icon left edge. The spine stays at very
 * low contrast at rest and strengthens while the pointer is on the tree, so the
 * words remain the visual centre without making the structure disappear
 * entirely.
 *
 * The current row's node sits on the shared spine. That line shares the icon
 * left edge used by the static navigation, so the outline reads as the same
 * rail rather than as a second marker beside its words. A small node lights the
 * spine instead of drawing a parallel rail or a caret-like bar beside it.
 *
 * Rail rows all own the same full-width interaction shape. Depth moves their
 * text padding, not their list boxes, so a nested row's hover and current fill
 * keep the same left and right edges as a top-level row.
 */
const OutlineList = ({ nodes, current, onOpen, nested, depth, variant }: OutlineListProps) => (
  <ol
    className={
      nested
        ? variant === 'rail'
          ? 'relative'
          : 'ml-2 border-l border-transparent pl-1 group-hover/tree:border-border-subtle'
        : 'group/tree relative before:pointer-events-none before:absolute before:inset-y-0 before:left-[9px] before:w-px before:bg-border-subtle before:opacity-60 before:transition-opacity group-hover/tree:before:opacity-100'
    }
  >
    {nodes.map((node) => {
      const isCurrent = node.entry.anchor === current;
      return (
        <li key={node.entry.anchor}>
          <button
            type="button"
            onClick={() => onOpen(node.entry.anchor)}
            /*
             * `location` rather than `true`: what a row says is that the reader
             * is *here* in this document, which is the value ARIA defines for
             * "the current location within an environment or context" — and the
             * spec asks for exactly one element in a set to carry it (R53).
             */
            aria-current={isCurrent ? 'location' : undefined}
            /* The whole heading, for a row too narrow to draw all of it. */
            title={node.entry.title}
            data-outline-row
            className={`flex w-full items-center text-left transition-colors ${
              variant === 'rail'
                ? `relative rounded-control py-1 pr-2 text-caption leading-4 ${
                    isCurrent
                      ? 'bg-bg-nav-selected font-medium text-text-primary shadow-[inset_0_0_0_1px_var(--app-border-subtle)]'
                      : 'font-normal text-text-secondary hover:bg-bg-ui-hover hover:text-text-primary'
                  }`
                : `border-l-2 py-1 pl-2 text-small ${
              isCurrent
                ? 'border-brand-primary font-medium text-brand-primary'
                : 'border-transparent text-text-secondary hover:border-border-default hover:text-text-primary'
                  }`
            }`}
            style={variant === 'rail' ? { paddingLeft: `${String(32 + depth * 4)}px` } : undefined}
          >
            <span className="truncate">{node.entry.title}</span>
            {isCurrent && variant === 'rail' && (
              <span
                aria-hidden="true"
                data-outline-current-node
                className="pointer-events-none absolute top-1/2 size-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-primary"
                style={{ left: '9.5px' }}
              />
            )}
          </button>
          {node.children.length > 0 && (
            <OutlineList
              nodes={node.children}
              current={current}
              onOpen={onOpen}
              nested
              depth={depth + 1}
              variant={variant}
            />
          )}
        </li>
      );
    })}
  </ol>
);

/**
 * The note's table of contents (`F-OE-004`).
 *
 * The headings are already the structure of the document; this draws them where
 * a reader can see the shape of a long note before reading it, and gives a way
 * to jump. It is the same address a reference uses, so "jump to that section"
 * has one implementation rather than two.
 *
 * It draws *rows and nesting only*: the surface around it belongs to the place
 * it is drawn in. On a document page that place is either a transparent gutter
 * rail or a temporary navigation layer, never a card (`ADR-0306`).
 *
 * @param props - Component props.
 * @returns The rendered outline.
 */
const NoteOutline = ({ entries, current, onOpen, variant = 'default' }: NoteOutlineProps) => {
  const tree = useMemo(() => outlineTree(entries), [entries]);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (variant !== 'rail' || current === null) {
      return;
    }
    const nav = navRef.current;
    const item = nav?.querySelector<HTMLElement>('[aria-current="location"]');
    const scroller = nav?.closest<HTMLElement>('[data-sidebar-body]');
    if (nav === null || nav === undefined || item === null || item === undefined || scroller === null || scroller === undefined) {
      return;
    }

    const itemBox = item.getBoundingClientRect();
    const scrollBox = scroller.getBoundingClientRect();
    if (itemBox.height === 0 || scrollBox.height === 0) {
      return;
    }

    const edge = 12;
    if (itemBox.top < scrollBox.top + edge) {
      scroller.scrollTop -= scrollBox.top + edge - itemBox.top;
    } else if (itemBox.bottom > scrollBox.bottom - edge) {
      scroller.scrollTop += itemBox.bottom - (scrollBox.bottom - edge);
    }
  }, [current, variant]);

  return (
    <nav ref={navRef} aria-label="目录">
      <OutlineList
        nodes={tree}
        current={current}
        onOpen={onOpen}
        nested={false}
        depth={0}
        variant={variant}
      />
    </nav>
  );
};

export default NoteOutline;
