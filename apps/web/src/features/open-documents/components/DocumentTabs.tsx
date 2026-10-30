import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Pin, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { noteDropTarget } from '@/shared/lib/drag/note-drop-target';
import { tabOrder, type TabDrop } from '../model/open-documents';
import { useOpenDocuments } from '../store/open-documents-context';

/**
 * The note a path is showing, or `null` when it is showing something else.
 *
 * The query is not part of the answer: `?view=canvas` is the same document read
 * as a board, so its tab is the current one there too (`ADR-0292`).
 *
 * @param pathname - The route's path, without its query or hash.
 * @returns The note's slug, or `null` for any other page.
 */
const documentAt = (pathname: string): string | null => {
  const encoded = /^\/notes\/([^/]+)\/?$/u.exec(pathname)?.[1];
  if (encoded === undefined) {
    return null;
  }
  try {
    return decodeURIComponent(encoded);
  } catch {
    // A malformed address is not a note; the route will say so itself.
    return null;
  }
};

interface DocumentTabsProps {
  /**
   * Called when a tab is closed, with the tab that came forward.
   *
   * `null` means the strip is empty now. The caller decides where the reader
   * lands, because that is a question about the application's places rather
   * than about its tabs.
   */
  readonly onClosed: (next: string | null) => void;
}

/**
 * The window's open notes, as a strip of tabs (`F-OE-005` US-OE-005.1,
 * US-OE-005.8).
 *
 * A strip rather than a second rail: the rail says where you can go, and this
 * says what you have open — two answers, so two shapes (`ADR-0089`). It stands
 * on the work card's own top edge, above the scrolling column (`ADR-0270`): a
 * document is a property of the window rather than of whatever the page is
 * drawing, so the strip never scrolls away and never changes shape with the
 * page — but a tab is also part of the paper it opens, so it is drawn on the
 * card's surface instead of on the plane above it.
 *
 * It is drawn as a ledger rather than as a row of pills: 32px rows, a 12px
 * name, and a 2px `brand-primary` rule under the open one. The open tab paints
 * the card's own colour, which covers the hairline under the strip, so the
 * paper continues into the tab and the line stops at the tab's edges.
 *
 * The marked tab is the document the window is **showing**, not the last one
 * the strip remembers (`ADR-0292`). Standing on the timeline, the tasks or the
 * settings leaves every tab unmarked: the strip says what is open, and only the
 * address says where the reader is. A tab remembers which note came forward, so
 * it can be brought into view and restored, but that is a fact about the strip.
 *
 * Nothing is rendered while nothing is open: an empty strip would be a piece of
 * chrome that exists only to be ignored, and the notes list is the state a
 * window with no documents is in.
 *
 * The workspace's **pinned** notes are drawn first, in the order they were
 * pinned, with a divider between them and the rest (AC-OE-005.6). The control
 * that pins one is on the tab itself — the note is the thing being pinned, and
 * the strip is where "what I keep at hand" is visible — and it is pushed in
 * `brand-primary` while the tab is a favourite, which is also the special mark
 * the tab carries. On a tab nobody has pinned it stays invisible until the
 * pointer or the keyboard is on it, so a strip of nine notes is still a strip of
 * nine names.
 *
 * A tab can also be **dragged to another place** (AC-OE-005.1), and where it is
 * let go decides what it is: dropped among the pinned notes it becomes one, and
 * dropped among the rest it stops being one. The line that appears between two
 * tabs is where it will land, drawn on the side of the tab the pointer is on, so
 * the gesture says the answer before it is finished.
 *
 * A tab is also a place a **block** can be carried to (`F-CI-003`
 * US-CI-003.4, `ADR-0111`): the tab says which note it stands for, and the
 * editor's own drag — which cannot be a browser drop target while the pointer is
 * captured — asks the document what is under it. The note under a drag wears the
 * group's fill, which is the one thing this component does not draw: the
 * attribute decides the style.
 *
 * The fill also says **what** the drop will do (`ADR-0112`): a move, or a copy
 * while Option is held, which is drawn as a dashed ring around the same fill. The
 * pointer itself cannot carry that answer — the handle holds the pointer capture
 * for the whole gesture, so the cursor belongs to the handle and not to the tab
 * under it.
 *
 * @param props - Component props.
 * @returns The rendered strip.
 */
const DocumentTabs = ({ onClosed }: DocumentTabsProps) => {
  const documents = useOpenDocuments();
  const { pathname } = useLocation();
  /** The note the address is showing; no tab is marked on any other page. */
  const shown = documentAt(pathname);
  /** The tab being dragged, and where it would land. */
  const [dragging, setDragging] = useState<string | null>(null);
  const [drop, setDrop] = useState<TabDrop | null>(null);
  /** The open tab, so a narrow window can bring it into view. */
  const activeRef = useRef<HTMLAnchorElement>(null);

  /*
   * The strip scrolls sideways once there are more documents than the chrome
   * has room for, so the open one has to be reachable without hunting: opening
   * a note from a link must show the note's own tab.
   *
   * The set of tabs is a dependency as well as the open one. A restored
   * workspace renders its first tab before the rest arrive, and the strip is
   * still narrow enough at that moment to hold it — so scrolling only when the
   * open document changes would leave a later tab off screen.
   */
  const tabNames = documents?.tabs.join('\u0000') ?? '';
  useEffect(() => {
    activeRef.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [documents?.active, tabNames]);

  if (documents === null || documents.tabs.length === 0) {
    return null;
  }

  const tabs = tabOrder(documents, documents.pinned);
  const pinnedCount = tabs.filter((tab) => tab.pinned).length;

  /** Where a pointer is on a tab: the half it is in decides the side. */
  const dropAt = (event: DragEvent<HTMLElement>, slug: string): TabDrop => {
    const box = event.currentTarget.getBoundingClientRect();
    return { slug, after: event.clientX > box.left + box.width / 2 };
  };

  return (
    /*
     * The strip is the card's own top edge (`ADR-0270`): the hairline under it
     * belongs to the card, and the open tab paints over that hairline so the
     * paper continues into the tab. The line stands outside the scrolling
     * column — an absolutely positioned child of a scroll container would
     * travel with the tabs — and the nav is raised above it so a tab's own
     * surface can cover it.
     */
    <div className="relative shrink-0">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-border-subtle"
      />
      <nav
        aria-label="打开的文稿"
        data-document-tabs
        className="relative flex h-10 min-w-0 items-end overflow-x-auto px-2 text-caption"
      >
        <ul className="flex h-8 min-w-max items-end">
          {tabs.map(({ slug, pinned }, index) => {
            const isCurrent = slug === shown;
            const isRemembered = slug === documents.active;
            const landing = drop?.slug === slug ? drop : null;
            return (
              <li
                key={slug}
                className={`group relative flex h-8 items-center border-b-2 ${
                  isCurrent ? 'border-brand-primary bg-bg-content' : 'border-transparent'
                } ${dragging === slug ? 'opacity-50' : ''} [&[data-org-note-drop-over='move']]:bg-brand-primary/15 [&[data-org-note-drop-over='copy']]:bg-brand-primary/15 [&[data-org-note-drop-over='copy']]:outline-2 [&[data-org-note-drop-over='copy']]:-outline-offset-2 [&[data-org-note-drop-over='copy']]:outline-dashed [&[data-org-note-drop-over='copy']]:outline-brand-primary`}
                {...noteDropTarget(slug)}
                draggable
                onDragStart={(event) => {
                  /*
                   * A drag needs a payload to be a drag at all, and this one is
                   * read from state on drop: the browser's copy is only what makes
                   * the gesture legal.
                   */
                  event.dataTransfer?.setData('text/plain', slug);
                  if (event.dataTransfer) {
                    event.dataTransfer.effectAllowed = 'move';
                  }
                  setDragging(slug);
                }}
                onDragEnd={() => {
                  setDragging(null);
                  setDrop(null);
                }}
                onDragOver={(event) => {
                  if (dragging === null || dragging === slug) {
                    return;
                  }
                  // Without this the drop event never fires at all.
                  event.preventDefault();
                  if (event.dataTransfer) {
                    event.dataTransfer.dropEffect = 'move';
                  }
                  setDrop(dropAt(event, slug));
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  const landing = dropAt(event, slug);
                  if (dragging !== null) {
                    documents.move(dragging, landing);
                  }
                  setDragging(null);
                  setDrop(null);
                }}
              >
                {/*
                  Where the dragged tab will land: on the side of the tab the
                  pointer is on, so half a tab of travel moves the line.
                */}
                {landing !== null && (
                  <span
                    aria-hidden="true"
                    className={`absolute inset-y-1 w-0.5 rounded-full bg-brand-primary ${
                      landing.after ? '-right-0.5' : '-left-0.5'
                    }`}
                  />
                )}
                {/*
                  Where the favourites stop and the rest begin: two answers in one
                  row, and without a line the strip would say they are one list.
                */}
                {index === pinnedCount && pinnedCount > 0 && (
                  <span aria-hidden="true" className="mr-1 h-4 w-px bg-border-subtle" />
                )}
                {/*
                  The tab is a link, not a button: a note has an address, and a
                  middle-click or a copy of the address is something a reader
                  expects to work (`F-OE-005`, `ADR-0049`).
                */}
                <Link
                  ref={isRemembered ? activeRef : undefined}
                  to={`/notes/${encodeURIComponent(slug)}`}
                  aria-current={isCurrent ? 'page' : undefined}
                  title={slug}
                  className={`flex h-full max-w-[10rem] items-center pl-2.5 pr-[54px] text-caption transition-colors sm:max-w-[12rem] ${
                    isCurrent
                      ? 'font-medium text-text-primary'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  <span className="truncate">{slug}</span>
                </Link>
                {/*
                  The two controls sit on the tab's own right edge, always in the
                  layout and only painted for the open tab or under the pointer:
                  a strip of nine names is still a strip of nine names.
                */}
                <span className="absolute right-0 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
                  <button
                    type="button"
                    aria-pressed={pinned}
                    aria-label={pinned ? `取消固定：${slug}` : `固定：${slug}`}
                    title={pinned ? '取消固定' : '固定'}
                    onClick={() => {
                      documents.togglePin(slug);
                    }}
                    className={`grid size-6 shrink-0 place-items-center rounded-[3px] transition-colors ${
                      pinned
                        ? 'bg-brand-primary/15 text-brand-primary'
                        : `text-text-disabled hover:bg-bg-ui hover:text-text-primary ${
                            isCurrent ? '' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
                          }`
                    }`}
                  >
                    <Pin size={12} />
                  </button>
                  <button
                    type="button"
                    aria-label={`关闭标签：${slug}`}
                    onClick={() => {
                      onClosed(documents.close(slug));
                    }}
                    data-hover-affordance
                    className={`grid size-6 shrink-0 place-items-center rounded-[3px] text-text-disabled transition-opacity hover:bg-bg-ui hover:text-text-primary ${
                      isCurrent ? '' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
                    }`}
                  >
                    <X size={12} />
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
};

export default DocumentTabs;
