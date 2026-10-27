import { useState, type DragEvent } from 'react';
import { Pin, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { noteDropTarget } from '@/shared/lib/drag/note-drop-target';
import { tabOrder, type TabDrop } from '../model/open-documents';
import { useOpenDocuments } from '../store/open-documents-context';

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
 * at the top of the window's content, above the page, because that is where the
 * documents it names are drawn.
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
  /** The tab being dragged, and where it would land. */
  const [dragging, setDragging] = useState<string | null>(null);
  const [drop, setDrop] = useState<TabDrop | null>(null);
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
    <nav
      aria-label="打开的文稿"
      className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-border-toolbar bg-toolbar-surface px-2 py-1 backdrop-blur-[var(--app-shell-blur)] backdrop-saturate-[var(--app-shell-saturation)]"
    >
      <ul className="flex items-center gap-1">
        {tabs.map(({ slug, pinned }, index) => {
          const isActive = slug === documents.active;
          const landing = drop?.slug === slug ? drop : null;
          return (
            <li
              key={slug}
              className={`group relative flex items-center ${
                dragging === slug ? 'opacity-50' : ''
              } [&[data-org-note-drop-over='move']]:rounded-control [&[data-org-note-drop-over='move']]:bg-brand-primary/15 [&[data-org-note-drop-over='copy']]:rounded-control [&[data-org-note-drop-over='copy']]:bg-brand-primary/15 [&[data-org-note-drop-over='copy']]:outline-2 [&[data-org-note-drop-over='copy']]:-outline-offset-2 [&[data-org-note-drop-over='copy']]:outline-dashed [&[data-org-note-drop-over='copy']]:outline-brand-primary`}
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
                to={`/notes/${encodeURIComponent(slug)}`}
                aria-current={isActive ? 'page' : undefined}
                title={slug}
                className={`flex max-w-[12rem] items-center rounded-control py-1 pl-2.5 pr-10 text-small transition-colors ${
                  isActive
                    ? 'bg-panel-strong text-text-primary'
                    : 'text-text-secondary hover:bg-panel-surface hover:text-text-primary'
                }`}
              >
                <span className="truncate">{slug}</span>
              </Link>
              {/*
                The two controls sit inside the pill: the strip is a row of
                documents, not a row of buttons with documents on them.
              */}
              <span className="-ml-10 flex items-center gap-0.5">
                <button
                  type="button"
                  aria-pressed={pinned}
                  aria-label={pinned ? `取消固定：${slug}` : `固定：${slug}`}
                  title={pinned ? '取消固定' : '固定'}
                  onClick={() => {
                    documents.togglePin(slug);
                  }}
                  className={`shrink-0 rounded-control p-0.5 transition-colors ${
                    pinned
                      ? 'bg-brand-primary/15 text-brand-primary'
                      : 'text-text-disabled opacity-0 hover:bg-bg-ui hover:text-text-primary group-hover:opacity-100 focus-visible:opacity-100'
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
                  className="shrink-0 rounded-control p-0.5 text-text-disabled opacity-0 transition-opacity hover:bg-bg-ui hover:text-text-primary group-hover:opacity-100 focus-visible:opacity-100"
                >
                  <X size={12} />
                </button>
              </span>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};

export default DocumentTabs;
