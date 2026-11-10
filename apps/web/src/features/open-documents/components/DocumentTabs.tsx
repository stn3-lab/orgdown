import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent,
} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  Pin,
  X,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { noteDropTarget } from '@/shared/lib/drag/note-drop-target';
import { useNoteNames } from '@/shared/lib/org/note-names';
import { documentTabClass } from '@/shared/components/ui/interaction';
import { tabOrder, type TabDrop } from '../model/open-documents';
import { useOpenDocuments } from '../store/open-documents-context';

/**
 * The note a path is showing, or `null` when it is showing something else.
 *
 * The query is not part of the answer: `?view=canvas` is the same document read
 * as a board, so its tab is the current one there too.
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
   * Called when a note tab is closed, with the tab that came forward.
   *
   * `null` means no note remains open. The caller decides where the reader
   * lands, because that is a question about the application's places rather
   * than about its tabs.
   */
  readonly onClosed: (next: string | null) => void;
}

interface TabOverflow {
  readonly backward: boolean;
  readonly forward: boolean;
}

const NO_OVERFLOW: TabOverflow = { backward: false, forward: false };

/**
 * Fades tabs into the stage at the edges where scrolling is still possible.
 *
 * The stage is a translucent gradient, so a solid scrim can never match it and
 * leaves a visible rectangle. Masking the scroller itself removes the tab ink
 * while letting the real stage show through.
 *
 * @param overflow - Which directions can still scroll.
 * @returns A CSS mask for the scrollport, or `undefined` when it does not overflow.
 */
const tabEdgeMask = (overflow: TabOverflow): string | undefined => {
  const leadingEdge = 'transparent 0, transparent 0.75rem, black 1.75rem';
  const trailingEdge =
    'black calc(100% - 1.75rem), transparent calc(100% - 0.75rem), transparent 100%';
  if (overflow.backward && overflow.forward) {
    return `linear-gradient(to right, ${leadingEdge}, ${trailingEdge})`;
  }
  if (overflow.backward) {
    return `linear-gradient(to right, ${leadingEdge})`;
  }
  if (overflow.forward) {
    return `linear-gradient(to left, ${leadingEdge})`;
  }
  return undefined;
};

/**
 * The open documents in the window's single chrome row.
 *
 * Destinations stay in the rail. This row contains only notes that are open,
 * so a system page never becomes a tab merely because the sidebar already
 * names it. The row grows with the window, keeps every title on one line, and
 * scrolls inside itself when twenty open notes cannot all be visible.
 *
 * @param props - Component props.
 * @returns The rendered strip, or nothing when no note is open.
 */
const DocumentTabs = ({ onClosed }: DocumentTabsProps) => {
  const documents = useOpenDocuments();
  const notes = useNoteNames();
  const { pathname } = useLocation();
  /** The note the address is showing; no note tab is marked on any other page. */
  const shown = documentAt(pathname);
  /** The tab being dragged, and where it would land. */
  const [dragging, setDragging] = useState<string | null>(null);
  const [drop, setDrop] = useState<TabDrop | null>(null);
  /** The open tab, so a narrow row can bring it into view. */
  const activeRef = useRef<HTMLAnchorElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState<TabOverflow>(NO_OVERFLOW);
  const tabs = documents === null ? [] : tabOrder(documents, documents.pinned);
  const pinnedCount = tabs.filter((tab) => tab.pinned).length;
  const edgeMask = tabEdgeMask(overflow);
  const tabNames = tabs
    .map((tab) => `${tab.slug}\u0001${notes.titleOf(tab.slug)}`)
    .join('\u0000');

  const updateOverflow = useCallback(() => {
    const node = scroller.current;
    if (node === null) {
      return;
    }
    const next = {
      backward: node.scrollLeft > 1,
      forward: node.scrollLeft + node.clientWidth < node.scrollWidth - 1,
    };
    setOverflow((current) =>
      current.backward === next.backward && current.forward === next.forward
        ? current
        : next,
    );
  }, []);

  /**
   * Brings the remembered document into the row without moving the window.
   *
   * `scrollIntoView` can also move an ancestor scroll container and behaves
   * inconsistently across nested overflow rows. Adjusting this row's own
   * `scrollLeft` keeps the movement local to the chrome.
   */
  const revealActiveTab = useCallback(() => {
    const node = scroller.current;
    const tab = activeRef.current;
    if (node === null || tab === null) {
      return;
    }
    const nodeBox = node.getBoundingClientRect();
    const tabBox = tab.getBoundingClientRect();
    const edgePadding = 4;
    if (tabBox.left < nodeBox.left + edgePadding) {
      node.scrollLeft -= nodeBox.left - tabBox.left + edgePadding;
    } else if (tabBox.right > nodeBox.right - edgePadding) {
      node.scrollLeft += tabBox.right - nodeBox.right + edgePadding;
    }
    updateOverflow();
  }, [updateOverflow]);

  useEffect(() => {
    revealActiveTab();
    const node = scroller.current;
    if (node === null) {
      return;
    }
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(revealActiveTab);
    observer?.observe(node);
    window.addEventListener('resize', revealActiveTab);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', revealActiveTab);
    };
  }, [revealActiveTab, tabNames]);

  useEffect(() => {
    revealActiveTab();
  }, [documents?.active, revealActiveTab, tabNames]);

  /** Moves the tab row by roughly one screenful, leaving part of a tab as context. */
  const scrollTabs = (direction: -1 | 1): void => {
    const node = scroller.current;
    if (node === null) {
      return;
    }
    const distance = Math.max(160, node.clientWidth * 0.7);
    if (typeof node.scrollBy === 'function') {
      node.scrollBy({ left: direction * distance, behavior: 'smooth' });
    } else {
      node.scrollLeft += direction * distance;
    }
  };

  /** Where a pointer is on a tab: the half it is in decides the side. */
  const dropAt = (event: DragEvent<HTMLElement>, slug: string): TabDrop => {
    const box = event.currentTarget.getBoundingClientRect();
    return { slug, after: event.clientX > box.left + box.width / 2 };
  };

  return (
    <nav
      aria-label="窗口标签"
      data-document-tabs
      className="relative flex h-full min-w-0 flex-1 items-center gap-1"
    >
      <div
        ref={scroller}
        data-document-tab-scroll
        onScroll={updateOverflow}
        className="min-w-0 flex-1 overflow-x-auto"
        style={{ maskImage: edgeMask, WebkitMaskImage: edgeMask }}
      >
        <ul className="flex min-w-max items-center gap-1">
          {tabs.map(({ slug, pinned }, index) => {
            const isCurrent = slug === shown;
            const isRemembered = slug === documents?.active;
            const landing = drop?.slug === slug ? drop : null;
            const title = notes.titleOf(slug);
            return (
              <li
                key={slug}
                data-document-tab={slug}
                data-interaction-role="document-tab"
                data-interaction-state={isCurrent ? 'selected' : 'rest'}
                className={`group relative max-w-[13rem] ${documentTabClass(
                  isCurrent ? 'selected' : 'rest',
                )} ${dragging === slug ? 'opacity-50' : ''} [&[data-org-note-drop-over='move']]:bg-brand-primary/15 [&[data-org-note-drop-over='copy']]:bg-brand-primary/15 [&[data-org-note-drop-over='copy']]:outline-2 [&[data-org-note-drop-over='copy']]:-outline-offset-2 [&[data-org-note-drop-over='copy']]:outline-dashed [&[data-org-note-drop-over='copy']]:outline-brand-primary`}
                {...noteDropTarget(slug)}
                draggable
                onDragStart={(event) => {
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
                  event.preventDefault();
                  if (event.dataTransfer) {
                    event.dataTransfer.dropEffect = 'move';
                  }
                  setDrop(dropAt(event, slug));
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  const nextDrop = dropAt(event, slug);
                  if (dragging !== null) {
                    documents?.move(dragging, nextDrop);
                  }
                  setDragging(null);
                  setDrop(null);
                }}
              >
                {landing !== null && (
                  <span
                    aria-hidden="true"
                    className={`absolute inset-y-1 w-0.5 rounded-full bg-brand-primary ${
                      landing.after ? '-right-0.5' : '-left-0.5'
                    }`}
                  />
                )}

                {index === pinnedCount && pinnedCount > 0 && (
                  <span aria-hidden="true" className="mr-1 h-4 w-px shrink-0 bg-border-subtle" />
                )}

                <Link
                  ref={isRemembered ? activeRef : undefined}
                  to={`/notes/${encodeURIComponent(slug)}`}
                  aria-current={isCurrent ? 'page' : undefined}
                  title={title}
                  onAuxClick={(event) => {
                    if (event.button !== 1 || documents === null) {
                      return;
                    }
                    event.preventDefault();
                    onClosed(documents.close(slug));
                  }}
                  className={`flex h-full min-w-0 max-w-full items-center gap-1.5 pl-2.5 pr-[54px] ${
                    isCurrent ? 'text-text-primary' : ''
                  }`}
                >
                  <FileText
                    size={13}
                    strokeWidth={1.6}
                    aria-hidden="true"
                    className="shrink-0"
                  />
                  <span className="truncate">{title}</span>
                </Link>

                <span className="absolute right-0 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
                  <button
                    type="button"
                    aria-pressed={pinned}
                    aria-label={pinned ? `取消固定：${title}` : `固定：${title}`}
                    title={pinned ? '取消固定' : '固定'}
                    onClick={() => {
                      documents?.togglePin(slug);
                    }}
                    className={`grid size-6 shrink-0 place-items-center rounded-control transition-colors duration-fast ease-standard ${
                      pinned
                        ? 'text-brand-primary'
                        : `text-text-disabled hover:bg-bg-ui-hover hover:text-text-primary ${
                            isCurrent
                              ? ''
                              : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
                          }`
                    }`}
                  >
                    <Pin size={11} />
                  </button>
                  <button
                    type="button"
                    aria-label={`关闭标签：${title}`}
                    onClick={() => {
                      if (documents !== null) {
                        onClosed(documents.close(slug));
                      }
                    }}
                    data-hover-affordance
                    className={`grid size-6 shrink-0 place-items-center rounded-control text-text-disabled transition-opacity duration-fast ease-standard hover:bg-bg-ui-hover hover:text-text-primary ${
                      isCurrent
                        ? ''
                        : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
                    }`}
                  >
                    <X size={11} />
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      {/*
        Overflow controls float over the scrollport. Mounting a flow child here
        changes the scroller's width, and its ResizeObserver then pulls the
        active tab back into view while somebody is trying to read the left
        edge. An unavailable direction has no control, and no control has a
        layout slot.
      */}
      {overflow.backward && (
        <button
          type="button"
          aria-label="向左滚动文稿标签"
          title="向左滚动文稿标签"
          onClick={() => scrollTabs(-1)}
          className="absolute inset-y-0 left-0 z-10 flex w-7 items-center justify-center text-text-secondary transition-colors duration-fast ease-standard hover:bg-bg-ui-hover hover:text-text-primary"
        >
          <ChevronLeft size={14} strokeWidth={1.6} aria-hidden="true" />
        </button>
      )}

      {overflow.forward && (
        <button
          type="button"
          aria-label="向右滚动文稿标签"
          title="向右滚动文稿标签"
          onClick={() => scrollTabs(1)}
          className="absolute inset-y-0 right-0 z-10 flex w-7 items-center justify-center text-text-secondary transition-colors duration-fast ease-standard hover:bg-bg-ui-hover hover:text-text-primary"
        >
          <ChevronRight size={14} strokeWidth={1.6} aria-hidden="true" />
        </button>
      )}
    </nav>
  );
};

export default DocumentTabs;
