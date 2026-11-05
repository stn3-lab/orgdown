import { useEffect, useRef, useState } from 'react';
import { PanelLeftClose } from 'lucide-react';
import { useDismissOnOutsidePointer } from '@/shared/hooks/use-dismiss-on-outside-pointer';
import { revealOffset } from '../model/reveal';
import type { OutlineEntry } from '../model/outline';
import NoteOutline from './NoteOutline';
import OutlineRail from './OutlineRail';

interface OutlinePaneProps {
  /** Sections to list, in document order. */
  readonly entries: readonly OutlineEntry[];
  /** The note's own text, for the rail's map of it (`ADR-0108`). */
  readonly text: string;
  /** Section the caret is in, by anchor. */
  readonly current: string | null;
  /** Moves the caret to a section. */
  readonly onOpen: (anchor: string) => void;
}

/**
 * A document's directory as an on-demand navigation layer (`F-OE-004`).
 *
 * At rest it is a map in the page gutter: it says where the sections and the
 * writing are without taking a column from either. Opening it draws the same
 * tree over the paper. Neither state changes the title or writing geometry.
 *
 * The directory closes when a section is chosen, when Escape is pressed and
 * when the pointer moves into the page. Navigation is a temporary act; leaving
 * it over the text would make the text the thing that has to get out of the way.
 *
 * @param props - Component props.
 * @returns The rendered navigation layer.
 */
const OutlinePane = ({ entries, current, text, onOpen }: OutlinePaneProps) => {
  const [open, setOpen] = useState(false);
  const paneRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useDismissOnOutsidePointer(
    open,
    (target) => paneRef.current?.contains(target) ?? false,
    () => {
      setOpen(false);
    },
  );

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  /*
   * Following the caret is only useful if the marked row can be seen. The
   * correction moves this scrollport and nothing else, so opening a section
   * cannot drag the document under the reader.
   */
  useEffect(() => {
    if (!open) {
      return;
    }
    const list = listRef.current;
    const row = list?.querySelector<HTMLElement>('[aria-current="location"]');
    if (list === null || list === undefined || row === null || row === undefined) {
      return;
    }

    const listBox = list.getBoundingClientRect();
    const rowBox = row.getBoundingClientRect();
    const next = revealOffset(
      { height: list.clientHeight, scrollTop: list.scrollTop },
      { top: rowBox.top - listBox.top + list.scrollTop, height: rowBox.height },
    );
    if (next !== null) {
      list.scrollTop = next;
    }
  }, [current, open]);

  const goTo = (anchor: string): void => {
    onOpen(anchor);
    setOpen(false);
  };

  if (!open) {
    return (
      <OutlineRail
        entries={entries}
        text={text}
        current={current}
        onOpen={onOpen}
        onExpand={() => {
          setOpen(true);
        }}
      />
    );
  }

  return (
    <div
      ref={paneRef}
      data-outline-expanded
      /*
       * A navigation layer, not a card: no radius, border around all four
       * sides or header. The stage tint separates it from the paper beneath,
       * while one edge rule, a restrained shadow and a short fade make the
       * temporary overlay read as a layer rather than a strip cut out of the
       * writing. Opening it never changes document geometry.
       */
      className="relative flex h-[min(38rem,calc(100vh-9rem))] min-h-48 w-72 flex-col border-r border-border-toolbar bg-bg-base shadow-[14px_0_32px_-26px_rgba(24,38,62,0.35)] after:pointer-events-none after:absolute after:bottom-0 after:left-full after:top-0 after:w-7 after:bg-gradient-to-r after:from-bg-base after:to-transparent"
    >
      <button
        type="button"
        onClick={() => {
          setOpen(false);
        }}
        aria-expanded
        aria-label="收起大纲"
        title="收起"
        className="absolute right-2 top-2 z-10 grid size-7 place-items-center rounded-control text-text-disabled transition-colors hover:bg-bg-ui hover:text-text-primary"
      >
        <PanelLeftClose size={14} aria-hidden="true" />
      </button>
      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto py-3 pl-7 pr-11">
        <NoteOutline entries={entries} current={current} onOpen={goTo} />
      </div>
    </div>
  );
};

export default OutlinePane;
