import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { BookText, History, ListTodo, Menu, NotebookPen, X } from 'lucide-react';
import AppSidebar from '@/widgets/app-sidebar/AppSidebar';

/**
 * The four places a narrow window is used for, in the rail's own order.
 *
 * The same three destinations as the rail plus 回看. Deliberately a short list
 * rather than the rail's: a bar that holds every destination is a rail lying
 * on its side, and **更多** opens the rail itself. The rail stays the one list
 * of everything — that is what keeps the two shapes from becoming two
 * navigations (`ADR-0123`, `ADR-0266`).
 */
const PRIMARY = [
  { to: '/timeline', label: '随记', icon: BookText },
  { to: '/notes', label: '文稿', icon: NotebookPen },
  { to: '/tasks', label: '待办', icon: ListTodo },
  { to: '/review/time', label: '回看', icon: History },
] as const;

/**
 * The compact shell's navigation (`ADR-0123`).
 *
 * Below `lg` a window has no room for a rail beside a document, and until now
 * the rail simply was not drawn — which left every destination except the one
 * on screen unreachable on a phone or a narrow window. This is the rail's
 * answer to that: the four places a phone is used for are one tap away at the
 * bottom of the window, and **更多** opens the rail itself as a drawer, so the
 * week card, the chat and the settings stay one tap away as well.
 *
 * @returns The bar, and the drawer it opens.
 */
const CompactBar = () => {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const { pathname } = useLocation();
  /** 回看 is one destination with three readings, so any of them lights the tab. */
  const isOnReview = pathname.startsWith('/review');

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
        {PRIMARY.map(({ to, label, icon: Icon }) => {
          const isReview = to === '/review/time';
          return (
            <NavLink
              key={to}
              to={to}
              end={to === '/timeline'}
              className={({ isActive }) => itemClass(isActive || (isReview && isOnReview))}
            >
              <Icon size={18} strokeWidth={1.6} aria-hidden="true" />
              <span className="w-full truncate text-center">{label}</span>
            </NavLink>
          );
        })}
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
