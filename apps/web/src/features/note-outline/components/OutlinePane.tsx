import { useEffect, useRef } from 'react';
import { ListTree, PanelRightClose, PanelRightOpen } from 'lucide-react';
import { PAGE_PANEL_CLASS } from '@/shared/components/layouts/PageFrame';
import { revealOffset } from '../model/reveal';
import type { OutlineEntry } from '../model/outline';
import NoteOutline from './NoteOutline';
import OutlineRail from './OutlineRail';

interface OutlinePaneProps {
  /** Sections to list, in document order. */
  readonly entries: readonly OutlineEntry[];
  /** The note's own text, for the folded rail's map of it (`ADR-0108`). */
  readonly text: string;
  /** Section the caret is in, by anchor. */
  readonly current: string | null;
  /** Moves the caret to a section. */
  readonly onOpen: (anchor: string) => void;
  /** Whether the pane is folded to its rail (`F-OE-004`). */
  readonly folded: boolean;
  /** Records the new state. */
  readonly onFold: (folded: boolean) => void;
  /**
   * How the pane sits in the column.
   *
   * `column` is the pane's own place at the window's edge, ending where the
   * window does. `section` is the upper half of a stacked column, above the
   * references that stand beside the lines they belong to (`ADR-0290`): it
   * takes the height its host gives it, and folded it is no more than its
   * header, because the references below still need the room.
   */
  readonly variant?: 'column' | 'section';
  /** Extra classes for the host's own height or place. */
  readonly className?: string;
}

/**
 * The outline as a pane beside the writing (`F-OE-004`, `ADR-0069`, `ADR-0078`).
 *
 * A pane is not a card that happens to sit next to the document: it is a place,
 * and it looks like the other pane in the interface — a titled surface, flush to
 * its own edges, with the list inside holding its own scroll (Obsidian's Outline
 * is a pane in the right sidebar with a header, R43; the reading surface's
 * table of contents is the same tree, drawn as part of the document).
 *
 * Without the title the list was a floating box of words with no way to tell
 * what it was; with it, the pane answers for itself, and the reading surface
 * keeps the unlabelled version because there the surrounding document is the
 * answer.
 *
 * What it says is a **header**, not a first line of text (`ADR-0078`): the name,
 * how many sections there are, and the control that folds the pane away are one
 * row on the pane's own surface with a hairline under it — the shape a sidebar
 * section has in the reference applications (R59, R60), and the shape this
 * interface already uses for the separator under a toolbar.
 *
 * The pane can be **folded to a rail** and unfolded again (`ADR-0078`). Apple's
 * guidance is to let people hide a sidebar and to give them a button for it,
 * while keeping it visible by default (R62); the rail is what stays when the
 * pane goes, so the outline is still one click away and still says where the
 * writer is.
 *
 * @param props - Component props.
 * @returns The rendered pane.
 */
const OutlinePane = ({
  entries,
  current,
  text,
  onOpen,
  folded,
  onFold,
  variant = 'column',
  className = '',
}: OutlinePaneProps) => {
  const listRef = useRef<HTMLDivElement>(null);

  /*
   * Following the caret is only useful if the row it marks can be seen: in a
   * document with fifty headings the pane is showing one screen of them, and
   * the section being written may be well below. The correction moves the pane
   * and nothing else (`revealOffset`), and it is instant — the design system
   * allows motion only under 300ms and only for what the user did.
   */
  useEffect(() => {
    const list = listRef.current;
    const row = list?.querySelector<HTMLElement>('[aria-current="location"]');
    if (list === null || list === undefined || row === null || row === undefined) {
      return;
    }

    /* Measured against the scrollport, because `offsetTop` is not its offset. */
    const listBox = list.getBoundingClientRect();
    const rowBox = row.getBoundingClientRect();
    const next = revealOffset(
      { height: list.clientHeight, scrollTop: list.scrollTop },
      { top: rowBox.top - listBox.top + list.scrollTop, height: rowBox.height },
    );
    if (next !== null) {
      list.scrollTop = next;
    }
  }, [current]);

  if (folded && variant === 'column') {
    return (
      <OutlineRail
        entries={entries}
        text={text}
        current={current}
        onOpen={onOpen}
        onUnfold={() => {
          onFold(false);
        }}
      />
    );
  }

  /*
   * Folded, the stacked pane keeps its header and gives the rest of the column
   * back: the references below are the reason the two share it, and a folded
   * outline that still held half the height would be a header with an empty
   * room under it.
   */
  if (folded) {
    return (
      <div
        className={`${PAGE_PANEL_CLASS} flex w-full shrink-0 items-center gap-1.5 py-2 pl-3 pr-2 ${className}`}
      >
        <ListTree size={14} className="shrink-0 text-text-disabled" />
        <p className="text-label font-medium text-text-secondary">大纲</p>
        <span className="ml-auto text-label tabular-nums text-text-disabled">
          {entries.length}
        </span>
        <button
          type="button"
          onClick={() => {
            onFold(false);
          }}
          aria-expanded={false}
          aria-label="展开大纲"
          title="展开"
          className="rounded-control p-0.5 text-text-disabled transition-colors hover:bg-panel-strong hover:text-text-primary"
        >
          <PanelRightOpen size={14} />
        </button>
      </div>
    );
  }

  return (
    /*
     * A surface, not a landmark: the page draws the pane's place with an
     * `<aside aria-label="大纲">` around this, and the tree inside is the
     * navigation. Two nested landmarks for one list would only be two names for
     * one thing.
     *
     * The pane is a column of the window: it begins with the document column and
     * ends where the window does, so it reads as a place beside the writing
     * rather than as a card that happens to be tall. The header is the pane's own
     * first row — it does not scroll with the tree, which is what keeps the name
     * and the way out on screen in a note with fifty headings.
     */
    <div
      className={`${PAGE_PANEL_CLASS} flex w-full flex-col ${
        variant === 'section' ? 'min-h-0' : 'h-[calc(100vh-3rem)]'
      } ${className}`}
    >
      <div className="flex shrink-0 items-center gap-1.5 border-b border-border-toolbar py-2 pl-3 pr-2">
        <ListTree size={14} className="shrink-0 text-text-disabled" />
        <p className="text-label font-medium text-text-secondary">大纲</p>
        {/*
          How much outline there is. A count is what a list says about itself
          when it cannot show everything at once, and it is the one number that
          tells a reader whether folding the pane is a loss.
        */}
        <span className="ml-auto text-label tabular-nums text-text-disabled">
          {entries.length}
        </span>
        <button
          type="button"
          onClick={() => {
            onFold(true);
          }}
          aria-expanded
          aria-label="折叠大纲"
          title="折叠"
          className="rounded-control p-0.5 text-text-disabled transition-colors hover:bg-panel-strong hover:text-text-primary"
        >
          <PanelRightClose size={14} />
        </button>
      </div>
      {/*
        A long document has a long outline. It scrolls here, inside the pane,
        rather than growing past the window — the pane is a column of the page,
        so its own overflow is the one thing that may move.
      */}
      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        <NoteOutline entries={entries} current={current} onOpen={onOpen} />
      </div>
    </div>
  );
};

export default OutlinePane;
