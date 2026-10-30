import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { BookText, ListTodo, Menu, NotebookPen, Plus, X } from 'lucide-react';
import AppSidebar from '@/widgets/app-sidebar/AppSidebar';

/**
 * The three places a narrow window is used for, in the rail's own order.
 *
 * Deliberately a short list rather than the rail's: a bar that holds every
 * destination is a rail lying on its side, and **更多** opens the rail itself,
 * where 光阴 and the settings already live. The rail stays the one list of
 * everything — that is what keeps the two shapes from becoming two
 * navigations (`ADR-0123`, `ADR-0266`, `ADR-0282`).
 */
const PRIMARY = [
  { to: '/timeline', label: '随记', icon: BookText },
  { to: '/notes', label: '文稿', icon: NotebookPen },
  { to: '/tasks', label: '待办', icon: ListTodo },
] as const;

/**
 * The compact shell's navigation (`ADR-0123`).
 *
 * Below `lg` a window has no room for a rail beside a document, and until now
 * the rail simply was not drawn — which left every destination except the one
 * on screen unreachable on a phone or a narrow window. This is the rail's
 * answer to that: the four places a phone is used for are one tap away at the
 * bottom of the window, and **更多** opens the rail itself as a drawer, so the
 * 光阴 card, the chat and the settings stay one tap away as well.
 *
 * @returns The bar, and the drawer it opens.
 */
const CompactBar = () => {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  /*
   * Escape closes it, the way it closes everything else in the interface.
   */
  useEffect(() => {
    if (!isDrawerOpen) {
      return;
    }
    const close = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setIsDrawerOpen(false);
      }
    };
    globalThis.addEventListener?.('keydown', close);
    return () => globalThis.removeEventListener?.('keydown', close);
  }, [isDrawerOpen]);

  const itemClass = (isActive: boolean): string =>
    `flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-control px-1 py-1.5 text-label transition-colors ${
      isActive ? 'font-medium text-brand-text' : 'text-text-secondary'
    }`;

  return (
    <>
      <nav
        aria-label="主要去处"
        className="app-material fixed inset-x-0 bottom-0 z-30 flex items-stretch gap-0.5 border-t border-border-content/60 px-2 pb-[max(0.25rem,env(safe-area-inset-bottom))] pt-1 backdrop-blur-xl lg:hidden"
      >
        {PRIMARY.slice(0, 2).map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/timeline'}
            className={({ isActive }) => itemClass(isActive)}
          >
            <Icon size={18} strokeWidth={1.6} aria-hidden="true" />
            <span className="w-full truncate text-center">{label}</span>
          </NavLink>
        ))}

        {/*
          The one solid mark in the bar (`ADR-0282`): writing is what the
          application is for, so capture is the raised thing in the middle
          rather than a fourth place beside the other three. It is a link, not
          a sheet, because the record composer already is one — the address it
          lands on is the composer's own (`?compose=1`), and the timeline
          removes the request once the caret is in the box.
        */}
        <Link
          to="/timeline?compose=1"
          aria-label="记一条"
          title="记一条"
          className="mx-1 -mt-3 grid size-11 shrink-0 place-items-center self-center rounded-[12px] bg-text-primary text-bg-content shadow-[0_8px_20px_rgba(24,38,62,0.24)] transition-transform active:scale-95"
        >
          <Plus size={20} strokeWidth={1.8} aria-hidden="true" />
        </Link>

        {PRIMARY.slice(2).map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) => itemClass(isActive)}>
            <Icon size={18} strokeWidth={1.6} aria-hidden="true" />
            <span className="w-full truncate text-center">{label}</span>
          </NavLink>
        ))}
        <button
          type="button"
          aria-expanded={isDrawerOpen}
          onClick={() => setIsDrawerOpen(true)}
          className="flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-control px-1 py-1.5 text-label text-text-secondary transition-colors"
        >
          <Menu size={18} strokeWidth={1.6} aria-hidden="true" />
          <span className="w-full text-center">更多</span>
        </button>
      </nav>

      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          {/*
            The backdrop is the way out that a phone expects; the drawer keeps
            its own close button for the keyboard and the screen reader.
          */}
          <button
            type="button"
            aria-label="关上目录"
            onClick={() => setIsDrawerOpen(false)}
            className="absolute inset-0 bg-bg-base/70 backdrop-blur-sm"
          />
          <div
            role="dialog"
            aria-label="工作区"
            aria-modal="true"
            className="relative flex h-full shadow-overlay"
          >
            {/*
              The rail closes the drawer itself when a row is chosen
              (`onNavigate`): a drawer that stayed open would cover the page it
              just opened.
            */}
            <AppSidebar variant="sheet" onNavigate={() => setIsDrawerOpen(false)} />
            <button
              type="button"
              aria-label="关上目录"
              onClick={() => setIsDrawerOpen(false)}
              className="absolute right-2 top-2 rounded-full p-2 text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
            >
              <X size={16} strokeWidth={1.6} />
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export default CompactBar;
