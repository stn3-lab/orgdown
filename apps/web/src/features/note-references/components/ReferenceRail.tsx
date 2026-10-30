import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useMemoizedFn } from 'ahooks';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Link2 } from 'lucide-react';
import type { BacklinkSource } from '@/entities/journal-entry/api/journal-repository';
import { documentHref } from '@/shared/lib/org/document-href';
import { formatJournalDay } from '@/shared/lib/date/format-captured-at';
import { annotationAnchors } from '@/features/clusters/model/annotation-anchors';
import {
  layoutReferences,
  RAIL_CARD_GAP,
  RAIL_CARD_HEIGHT,
  RAIL_MAX_DRIFT,
  type RailLayout,
} from '../model/reference-rail';

/** A reference with the stable key the rail draws it by. */
interface RailReference extends BacklinkSource {
  readonly key: string;
}

interface ReferenceRailProps {
  /** What this note points at, as the reference index reports it. */
  readonly references: readonly BacklinkSource[];
  /** How many lines the document has on screen, so a stale line is not placed. */
  readonly lineCount: number;
  /**
   * Where a line is on screen, measured by the editor.
   *
   * The rail does not read the document; the surface that holds the text is the
   * only thing that knows where a line is (`ADR-0289`).
   */
  readonly lineScreenTop: (line: number) => number | null;
  /** The element whose resizing moves lines: typing, folding, a picture loading. */
  readonly contentRef: RefObject<HTMLElement | null>;
  /** A change to the document, so the rail measures again after it settles. */
  readonly revision: string;
  /** Shows a line in the document. */
  readonly onReveal: (line: number) => void;
  /**
   * Whether the document has unsaved text.
   *
   * The reference index is built from the file, so its line numbers describe
   * what was last saved. While a draft is being typed they can be off by a
   * line, and a card that led to the wrong sentence would be worse than one
   * that says which version it knows. `ADR-0290`.
   */
  readonly stale?: boolean;
  readonly className?: string;
}

/** The kind and day of a reference, one line. */
const metaOf = (reference: BacklinkSource): string =>
  reference.kind === 'journal'
    ? reference.day === ''
      ? '随记'
      : formatJournalDay(reference.day)
    : '文稿';

/**
 * What a document quotes, beside the line that quotes it (`ADR-0290`).
 *
 * The note used to list its references at the end, or in a reading of its own;
 * either way a reader had to match a citation to a sentence by memory. A link
 * is written on one line, so its card is drawn on that line — the rail moves
 * with the page, and a reference too far from the window is counted rather than
 * drawn far from the sentence it belongs to.
 *
 * The rail draws a window of the document, not a second scrollbar: its cards are
 * measured from the editor's own line positions on every page scroll, resize,
 * document change and font load, in one animation frame. Cards animate to their
 * new places when the references change, but not while the page is scrolling —
 * following a scroll with a transition is how a rail ends up a frame behind the
 * text it is supposed to sit beside.
 *
 * @param props - Component props.
 * @returns The rail, or nothing when the note points at nothing.
 */
const ReferenceRail = ({
  references,
  lineCount,
  lineScreenTop,
  contentRef,
  revision,
  onReveal,
  stale = false,
  className = '',
}: ReferenceRailProps) => {
  const shellRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<RailLayout<RailReference> | null>(null);
  const [scrolling, setScrolling] = useState(false);
  const [unknownOpen, setUnknownOpen] = useState(false);
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const keyed = useMemo<RailReference[]>(
    () =>
      references.map((reference, index) => ({
        ...reference,
        key: `${reference.kind}:${reference.id}:${String(index)}`,
      })),
    [references],
  );
  const anchors = useMemo(() => annotationAnchors(keyed, lineCount), [keyed, lineCount]);

  const measure = useMemoizedFn(() => {
    const shell = shellRef.current;
    if (shell === null) {
      return;
    }
    const rect = shell.getBoundingClientRect();
    /*
     * A rail narrower than `xl` is not on the page and has no height to speak
     * of. Measuring it anyway would draw cards in a box nobody can see, and
     * report them as placed.
     */
    if (rect.height === 0 || rect.width === 0) {
      setLayout(null);
      return;
    }
    const positions = anchors.anchored.flatMap((placement) => {
      if (placement.line === null) {
        return [];
      }
      const screen = lineScreenTop(placement.line);
      return screen === null ? [] : [{ item: placement.material, top: screen - rect.top }];
    });
    setLayout(
      layoutReferences(positions, {
        height: rect.height,
        cardHeight: RAIL_CARD_HEIGHT,
        gap: RAIL_CARD_GAP,
        overscan: rect.height,
        maxDrift: RAIL_MAX_DRIFT,
      }),
    );
  });

  useEffect(() => {
    const shell = shellRef.current;
    if (shell === null) {
      return;
    }
    let frame = 0;
    const schedule = (): void => {
      if (frame !== 0) {
        return;
      }
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };
    const scroller = shell.closest('[data-main-scroll]');
    const onScroll = (): void => {
      setScrolling(true);
      if (scrollTimer.current !== null) {
        clearTimeout(scrollTimer.current);
      }
      scrollTimer.current = setTimeout(() => {
        setScrolling(false);
      }, 140);
      schedule();
    };
    scroller?.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', schedule);
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    observer?.observe(shell);
    if (contentRef.current !== null) {
      observer?.observe(contentRef.current);
    }
    // A font that arrives after the first paint moves every line under it.
    void document.fonts?.ready.then(schedule);
    schedule();
    return () => {
      scroller?.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', schedule);
      observer?.disconnect();
      if (frame !== 0) {
        cancelAnimationFrame(frame);
      }
      if (scrollTimer.current !== null) {
        clearTimeout(scrollTimer.current);
      }
    };
  }, [contentRef, measure]);

  /*
   * Measured before paint: a rail that painted as a plain list and then jumped
   * into place would be the layout moving under the reader's eyes, which is
   * exactly what this column exists to avoid.
   */
  useLayoutEffect(() => {
    measure();
  }, [anchors, lineCount, measure, revision]);

  if (references.length === 0) {
    return null;
  }

  const cards = layout?.cards ?? [];
  const active = layout?.active ?? null;
  const above = layout?.above ?? 0;
  const below = layout?.below ?? 0;
  const crowded = layout?.crowded ?? [];
  const unplaced = anchors.unanchored;
  const cardMotion = scrolling ? '' : 'transition-[top] duration-150 ease-out motion-reduce:transition-none';

  const reveal = (line: number | null): void => {
    if (line !== null) {
      onReveal(line);
    }
  };

  return (
    <aside
      aria-label="引用"
      className={`flex flex-col rounded-[var(--app-panel-radius)] border border-border-panel bg-panel-surface shadow-card ${className}`}
    >
      <div className="flex shrink-0 items-center gap-1.5 border-b border-border-toolbar py-2 pl-3 pr-2">
        <Link2 size={14} className="shrink-0 text-text-disabled" aria-hidden="true" />
        <p className="text-label font-medium text-text-secondary">引用</p>
        <span className="ml-auto text-label tabular-nums text-text-disabled">
          {anchors.anchored.length}
        </span>
      </div>
      <div ref={shellRef} data-reference-window className="relative min-h-0 flex-1 overflow-hidden">
        {layout === null ? (
          /*
           * The window has not been measured yet — the first layout pass, or a
           * surface with no layout at all. The references are still named here
           * rather than hidden until the first animation frame: a column that
           * is empty for a frame reads as a note that points at nothing.
           */
          <ul data-reference-unmeasured className="h-full space-y-0.5 overflow-y-auto p-1">
            {[...anchors.anchored, ...anchors.unanchored].map(({ material }) => (
              <li key={material.key}>
                <Link
                  to={documentHref(material.kind, material.id)}
                  className="flex h-8 items-center truncate rounded-control px-2 text-small text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
                >
                  {material.label}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <>
        {above > 0 && (
          <button
            type="button"
            onClick={() => {
              reveal(layout?.aboveItem?.line ?? null);
            }}
            className="absolute inset-x-0 top-0 z-10 mx-auto w-fit rounded-full border border-border-subtle bg-bg-subtle px-2.5 py-0.5 text-caption text-text-secondary shadow-card transition-colors hover:text-text-primary"
          >
            上方 {above} 条
          </button>
        )}
        {cards.map(({ item, top }) => (
          <article
            key={item.key}
            data-reference-line={item.line ?? undefined}
            data-active={active?.key === item.key ? 'true' : undefined}
            style={{ top }}
            className={`absolute inset-x-0 ${cardMotion}`}
          >
            <div
              className={`flex h-[52px] items-center gap-1 rounded-[10px] border bg-panel-surface pl-2.5 pr-1 ${
                active?.key === item.key
                  ? 'border-brand-primary/35 shadow-card'
                  : 'border-border-subtle'
              }`}
            >
              <button
                type="button"
                aria-disabled={stale}
                onClick={() => {
                  if (!stale) {
                    reveal(item.line);
                  }
                }}
                className="flex min-w-0 flex-1 flex-col items-start py-1 text-left aria-disabled:cursor-default"
              >
                <span className="w-full truncate text-small font-medium text-text-primary">
                  {item.label}
                </span>
                <span className="w-full truncate text-caption text-text-disabled">
                  {metaOf(item)}
                  {stale
                    ? ' · 按上次保存'
                    : item.line === null
                      ? ''
                      : ` · 第 ${String(item.line + 1)} 行`}
                </span>
              </button>
              <Link
                to={documentHref(item.kind, item.id)}
                aria-label={`打开来源：${item.label}`}
                className="grid size-7 shrink-0 place-items-center rounded-control text-text-disabled transition-colors hover:bg-bg-ui hover:text-text-primary"
              >
                <ArrowUpRight size={13} strokeWidth={1.7} aria-hidden="true" />
              </Link>
            </div>
          </article>
        ))}
        {below > 0 && (
          <button
            type="button"
            onClick={() => {
              reveal(layout?.belowItem?.line ?? null);
            }}
            className={`absolute inset-x-0 z-10 mx-auto w-fit rounded-full border border-border-subtle bg-bg-subtle px-2.5 py-0.5 text-caption text-text-secondary shadow-card transition-colors hover:text-text-primary ${
              crowded.length > 0 || unplaced.length > 0 ? 'bottom-7' : 'bottom-1'
            }`}
          >
            下方 {below} 条
          </button>
        )}
        {crowded.length > 0 && (
          <button
            type="button"
            onClick={() => {
              reveal(crowded[0]?.line ?? null);
            }}
            className={`absolute inset-x-0 z-10 mx-auto w-fit rounded-full border border-border-subtle bg-bg-subtle px-2.5 py-0.5 text-caption text-text-secondary shadow-card transition-colors hover:text-text-primary ${
              unplaced.length > 0 ? 'bottom-7' : 'bottom-1'
            }`}
          >
            更多 {crowded.length} 条
          </button>
        )}
        {unplaced.length > 0 && (
          <div className="absolute inset-x-0 bottom-1 z-10">
            <button
              type="button"
              aria-expanded={unknownOpen}
              onClick={() => {
                setUnknownOpen((current) => !current);
              }}
              className="mx-auto block w-fit rounded-full border border-border-subtle bg-bg-subtle px-2.5 py-0.5 text-caption text-text-secondary shadow-card transition-colors hover:text-text-primary"
            >
              位置未知 {unplaced.length} 条
            </button>
            {unknownOpen && (
              <ul className="mx-1 mt-1 max-h-40 overflow-y-auto rounded-control border border-border-subtle bg-panel-surface p-1 shadow-card">
                {unplaced.map((placement) => (
                  <li key={placement.material.key}>
                    <Link
                      to={documentHref(placement.material.kind, placement.material.id)}
                      className="block truncate rounded-control px-2 py-1 text-small text-text-primary transition-colors hover:bg-bg-ui"
                    >
                      {placement.material.label}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
          </>
        )}
      </div>
    </aside>
  );
};

export default ReferenceRail;
