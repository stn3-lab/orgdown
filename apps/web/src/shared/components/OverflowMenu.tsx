import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal } from 'lucide-react';

/** One row of an overflow menu. */
export interface OverflowMenuItem {
  /** Stable key, also used as the element id. */
  readonly id: string;
  /** Label shown to the user. */
  readonly label: string;
  /** Runs when the row is chosen. */
  readonly onSelect: () => void;
  /**
   * Glyph before the label, for a row whose state is a position rather than a
   * word — the conversation that is open, for instance.
   */
  readonly icon?: ReactNode;
  /** Unavailable rows stay visible but inert, so the menu does not change shape. */
  readonly disabled?: boolean;
  /** Destructive rows are tinted, never hidden. */
  readonly tone?: 'default' | 'danger';
  /** Whether this row is the current choice in a small set of mutually exclusive options. */
  readonly checked?: boolean;
}

interface OverflowMenuProps {
  /** Accessible name of both the trigger and the menu it opens. */
  readonly label: string;
  readonly items: readonly OverflowMenuItem[];
  /** Glyph for the trigger; defaults to an ellipsis. */
  readonly icon?: ReactNode;
  /** Surface classes for the trigger, so it can sit in a page toolbar. */
  readonly triggerClassName?: string | undefined;
}

/**
 * A trigger that opens a short list of actions.
 *
 * The pattern every desktop interface shares, and the one an overflow of text
 * buttons should have been: a card shows its content, and its commands live one
 * deliberate step away. Behaviour is owned here — click-away, Escape, Tab,
 * arrow keys and focus returning to the trigger — so no two menus in the app
 * can disagree about how a menu works.
 *
 * @param props - Component props.
 * @returns The rendered trigger and, when open, its menu.
 */
const OverflowMenu = ({ label, items, icon, triggerClassName }: OverflowMenuProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  /**
   * Where the menu sits, in the window's coordinates.
   *
   * The menu is `fixed` rather than `absolute`: every list in this application
   * clips its rows (`overflow-hidden`, so the first and last row keep the card's
   * rounded corners), and a popup inside one is cut off at the row below — the
   * last row's menu was reachable by nothing but a keyboard. Fixed positioning
   * escapes the clipping without giving every list a different corner treatment.
   */
  const [position, setPosition] = useState<{ readonly top: number; readonly left: number } | null>(
    null,
  );

  /** Width of the menu, matching `w-52` (13rem at the root font size). */
  const MENU_WIDTH = 208;

  /** Puts the menu under its trigger, and above it when there is no room below. */
  const place = () => {
    const trigger = triggerRef.current;
    const menu = menuRef.current;
    if (trigger === null) {
      return;
    }

    const rect = trigger.getBoundingClientRect();
    const height = menu?.offsetHeight ?? 0;
    const below = rect.bottom + 4;
    const flip = height > 0 && below + height > window.innerHeight && rect.top - height - 4 >= 0;

    setPosition({
      top: flip ? rect.top - height - 4 : below,
      // Kept inside the window on the right, where these menus live.
      left: Math.max(8, Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 8)),
    });
  };

  useEffect(() => {
    if (!isOpen) {
      setPosition(null);
      return;
    }

    place();
    /*
     * The anchor is read from the trigger, so the menu has to follow it: the
     * page scrolls under it, and the window resizing moves it.
     */
    const follow = () => place();
    window.addEventListener('resize', follow);
    window.addEventListener('scroll', follow, true);
    return () => {
      window.removeEventListener('resize', follow);
      window.removeEventListener('scroll', follow, true);
    };
  }, [isOpen]);

  /** Moves focus through the rows, wrapping at both ends. */
  const moveFocus = (step: 1 | -1) => {
    const rows = [...(menuRef.current?.querySelectorAll('button[role^="menuitem"]') ?? [])];
    if (rows.length === 0) {
      return;
    }
    const current = rows.indexOf(document.activeElement as Element);
    const next =
      current < 0
        ? step === 1
          ? 0
          : rows.length - 1
        : (current + step + rows.length) % rows.length;
    (rows[next] as HTMLElement).focus();
  };

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      /*
       * The menu is drawn in a portal, so a click on one of its own rows is not
       * inside the trigger's container — both have to count as "inside", or the
       * menu would close on the very click that chose something from it.
       */
      const inside =
        target instanceof Node &&
        (containerRef.current?.contains(target) === true ||
          menuRef.current?.contains(target) === true);
      if (!inside) {
        setIsOpen(false);
      }
    };

    /*
     * Escape has to work from the trigger too — the click that opened the menu
     * leaves focus there — and Tab means the user has moved on, so the menu
     * closes rather than staying open behind them.
     */
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (event.key === 'Tab') {
        setIsOpen(false);
        return;
      }
      if (
        (event.key === 'ArrowDown' || event.key === 'ArrowUp') &&
        menuRef.current?.contains(document.activeElement) !== true
      ) {
        event.preventDefault();
        moveFocus(event.key === 'ArrowDown' ? 1 : -1);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
      return;
    }
    event.preventDefault();
    moveFocus(event.key === 'ArrowDown' ? 1 : -1);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
        className={
          triggerClassName ??
          'rounded-full p-1.5 text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary'
        }
      >
        {icon ?? <MoreHorizontal size={16} />}
      </button>

      {/*
        Drawn in a portal on `document.body` rather than beside the trigger.
        Two things in this application make that necessary, and both come from
        the row it is opened in: the lists clip their rows (`overflow-hidden`,
        for the card's rounded corners), and a pressed card scales itself
        (`active:scale-[0.995]`, which turns it into the containing block for a
        fixed descendant and makes the menu jump out from under the pointer).
        A portal has neither problem, because it is not inside the card.
      */}
      {isOpen &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={label}
            tabIndex={-1}
            onKeyDown={handleMenuKeyDown}
            style={position === null ? undefined : { top: position.top, left: position.left }}
            /* Wide enough for a label that names two things ("所有文稿（压缩包 · md）"),
                 because a menu that truncates its own items is a menu that cannot be read. */
            className="fixed z-40 w-52 overflow-hidden rounded-card border border-border-default bg-bg-subtle py-1 shadow-overlay"
          >
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
                aria-checked={item.checked}
                disabled={item.disabled ?? false}
                onClick={() => {
                  setIsOpen(false);
                  item.onSelect();
                }}
                className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-small transition-colors hover:bg-bg-ui-hover disabled:opacity-50 ${
                  item.tone === 'danger' ? 'text-functional-error' : 'text-text-primary'
                }`}
              >
                {item.icon !== undefined && <span className="shrink-0">{item.icon}</span>}
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
              </button>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
};

export default OverflowMenu;
