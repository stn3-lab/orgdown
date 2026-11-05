import { useMemo } from 'react';
import { outlineTree, type OutlineEntry, type OutlineNode } from '../model/outline';

interface NoteOutlineProps {
  /** Sections to list, in document order. */
  readonly entries: readonly OutlineEntry[];
  /** Section to mark as the one being read, by anchor. */
  readonly current: string | null;
  /** Follows an entry, the same way a link to that section is followed. */
  readonly onOpen: (anchor: string) => void;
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
 * The step is deliberately small (8px of margin, a 1px rule, 4px of padding —
 * 13px a level) and follows the reference: VS Code's tree indent defaults to
 * 8px (R49), so a tree's indentation is a few pixels, not a column.
 *
 * The rules are drawn only while the pointer is on the tree, which is also
 * VS Code's default (`workbench.tree.renderIndentGuides: onHover`): they are
 * the answer to "which section is this one inside", and that question is asked
 * with the pointer, not read continuously. Always-on rules turn a deliberately
 * deep document — `packages/orgdown-fixtures/corpus` goes eight levels down —
 * into a fan of lines beside the words the pane exists to show. The border is
 * transparent rather than absent at rest, so revealing it moves nothing.
 *
 * The row is unbacked: the directory's left rule and ink carry the state, so
 * the tree never becomes a stack of pills beside the writing.
 */
const OutlineList = ({ nodes, current, onOpen, nested }: OutlineListProps) => (
  <ol
    className={
      nested
        ? 'ml-2 border-l border-transparent pl-1 group-hover/tree:border-border-subtle'
        : 'group/tree'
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
            className={`flex w-full items-center border-l-2 py-1 pl-2 text-left text-small transition-colors ${
              isCurrent
                ? 'border-brand-primary font-medium text-brand-primary'
                : 'border-transparent text-text-secondary hover:border-border-default hover:text-text-primary'
            }`}
          >
            <span className="truncate">{node.entry.title}</span>
          </button>
          {node.children.length > 0 && (
            <OutlineList nodes={node.children} current={current} onOpen={onOpen} nested />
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
const NoteOutline = ({ entries, current, onOpen }: NoteOutlineProps) => {
  const tree = useMemo(() => outlineTree(entries), [entries]);

  return (
    <nav aria-label="目录">
      <OutlineList nodes={tree} current={current} onOpen={onOpen} nested={false} />
    </nav>
  );
};

export default NoteOutline;
