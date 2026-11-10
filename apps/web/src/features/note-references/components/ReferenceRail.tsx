import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { useMemoizedFn } from 'ahooks';
import { Link } from 'react-router-dom';
import { documentHref } from '@/shared/lib/org/document-href';
import {
  groupMaterialsByParagraph,
  type MaterialGroup as MaterialGroupModel,
} from '../model/material-groups';
import {
  layoutMaterialGroups,
  RAIL_CARD_GAP,
  RAIL_MAX_DRIFT,
  type RailLayout,
} from '../model/reference-rail';
import {
  MATERIAL_GROUP_SPINE_ANCHOR_Y,
  materialGroupHeight,
} from '../model/material-card';
import {
  isFootnoteMaterial,
  materialEvidenceKey,
  type NoteMaterial,
} from '../model/note-material';
import { announceEvidenceHover } from '@/shared/lib/dom/evidence-hover';
import MaterialGroup from './MaterialGroup';

/** A reference with the stable key the rail draws it by. */
type RailReference = NoteMaterial & { readonly key: string };

/** One paragraph card in the evidence margin. */
type MaterialsRailGroup = MaterialGroupModel<RailReference> & {
  readonly kind: 'materials';
};

/** One measured point in the document, in viewport coordinates. */
export interface EvidenceAnchorPoint {
  /** Horizontal centre of the visible source mark. */
  readonly x: number;
  /** Vertical centre of the visible source mark. */
  readonly y: number;
}

interface ReferenceRailProps {
  /** What this note points at, as the reference index reports it. */
  readonly references: readonly NoteMaterial[];
  /** The note's current text, so materials can be grouped by paragraph. */
  readonly text: string;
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
  /** Zero-based line holding the caret, so its paragraph owns the active mark. */
  readonly activeLine: number;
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
  /**
   * Finds the exact citation mark for one material.
   *
   * `occurrence` distinguishes repeated footnote markers on the same line.
   * Returning `null` falls back to the right edge of the reading column.
   */
  readonly referenceAnchorPoint?:
    | ((reference: NoteMaterial, occurrence: number) => EvidenceAnchorPoint | null)
    | undefined;
  readonly className?: string;
}

/**
 * The material beside a document, grouped by the paragraph that cites it.
 *
 * A citation is written in a sentence. The margin therefore draws one group per
 * paragraph, on that paragraph's line, and stacks the cited materials inside
 * it. The group's short rule reaches back toward the reading column, so the
 * material reads as an annotation of the paragraph rather than a generic
 * sidebar (`ADR-0290`, `ADR-0303`).
 *
 * The rail is a window, not a second scrollbar: cards too far from the viewport
 * are counted, and a group that would have to drift away from its paragraph is
 * named instead of guessed onto a different sentence.
 *
 * @param props - Component props.
 * @returns The material margin, or nothing when the note points at nothing.
 */
const ReferenceRail = ({
  references,
  text,
  lineCount,
  lineScreenTop,
  contentRef,
  revision,
  activeLine,
  onReveal,
  stale = false,
  referenceAnchorPoint,
  className = '',
}: ReferenceRailProps) => {
  const shellRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<RailLayout<MaterialsRailGroup> | null>(null);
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
  const grouped = useMemo(
    () => groupMaterialsByParagraph(keyed, text, lineCount),
    [keyed, lineCount, text],
  );
  const evidenceGroups = useMemo<MaterialsRailGroup[]>(
    () => grouped.groups.map((group) => ({ ...group, kind: 'materials' })),
    [grouped.groups],
  );
  const referenceOccurrences = useMemo(() => {
    const counts = new Map<string, number>();
    const occurrences = new Map<string, number>();
    for (const group of grouped.groups) {
      for (const item of group.items) {
        /*
         * Footnotes are numbered among every footnote on their line. A link is
         * numbered among repeated links to the same target on its line, so an
         * unrelated link between two citations cannot shift the second one onto
         * the wrong mark.
         */
        const anchorKey = isFootnoteMaterial(item)
          ? `footnote:${String(item.line)}`
          : `link:${item.kind}:${item.id}:${String(item.line)}`;
        const occurrence = counts.get(anchorKey) ?? 0;
        occurrences.set(item.key, occurrence);
        counts.set(anchorKey, occurrence + 1);
      }
    }
    return occurrences;
  }, [grouped.groups]);
  const activeParagraph = useMemo(
    () => grouped.paragraphs.at(activeLine)?.number ?? null,
    [activeLine, grouped.paragraphs],
  );
  const evidenceKeyOf = useCallback(
    (item: RailReference): string =>
      materialEvidenceKey(item, referenceOccurrences.get(item.key) ?? 0),
    [referenceOccurrences],
  );

  const measure = useMemoizedFn(() => {
    const shell = shellRef.current;
    if (shell === null) {
      return;
    }
    const rect = shell.getBoundingClientRect();
    if (rect.height === 0 || rect.width === 0) {
      setLayout(null);
      return;
    }
    const marginGap =
      Number.parseFloat(
        getComputedStyle(shell).getPropertyValue('--app-document-margin-gap'),
      ) || 32;
    const fallbackForLine = (line: number): EvidenceAnchorPoint | null => {
      const lineTop = lineScreenTop(line);
      return lineTop === null
        ? null
        : {
            x: rect.left - marginGap,
            y: lineTop + MATERIAL_GROUP_SPINE_ANCHOR_Y,
          };
    };
    const materialAnchor = (item: RailReference): EvidenceAnchorPoint | null =>
      referenceAnchorPoint?.(item, referenceOccurrences.get(item.key) ?? 0) ??
      fallbackForLine(item.line ?? groupLineOf(item));
    const groupLineOf = (item: RailReference): number =>
      grouped.groups.find((group) => group.items.includes(item))?.line ?? 0;

    const positions = evidenceGroups.flatMap((group) => {
      const lineTop = lineScreenTop(group.line);
      const exact =
        group.items[0] === undefined ? null : materialAnchor(group.items[0]);
      const anchorTop =
        exact?.y ??
        (lineTop === null ? null : lineTop + MATERIAL_GROUP_SPINE_ANCHOR_Y);
      return anchorTop === null
        ? []
        : [
            {
              item: group,
              top: anchorTop - rect.top - MATERIAL_GROUP_SPINE_ANCHOR_Y,
              height: materialGroupHeight(group.items, false),
            },
          ];
    });
    setLayout(
      layoutMaterialGroups(positions, {
        height: rect.height,
        gap: RAIL_CARD_GAP,
        overscan: rect.height,
        maxDrift: RAIL_MAX_DRIFT,
      }),
    );
  });

  useEffect(() => {
    const anchorOf = (target: EventTarget | null): HTMLElement | null =>
      target instanceof Element
        ? target.closest<HTMLElement>('[data-evidence-key]')
        : null;
    const onPointerOver = (event: PointerEvent): void => {
      const anchor = anchorOf(event.target);
      if (anchor === null) {
        return;
      }
      if (
        event.relatedTarget instanceof Node &&
        anchor.contains(event.relatedTarget)
      ) {
        return;
      }
      announceEvidenceHover(anchor.dataset.evidenceKey ?? null);
    };
    const onPointerOut = (event: PointerEvent): void => {
      const anchor = anchorOf(event.target);
      if (anchor === null) {
        return;
      }
      if (
        event.relatedTarget instanceof Node &&
        anchor.contains(event.relatedTarget)
      ) {
        return;
      }
      announceEvidenceHover(null);
    };
    document.addEventListener('pointerover', onPointerOver, true);
    document.addEventListener('pointerout', onPointerOut, true);
    return () => {
      document.removeEventListener('pointerover', onPointerOver, true);
      document.removeEventListener('pointerout', onPointerOut, true);
      announceEvidenceHover(null);
    };
  }, []);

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
    /*
     * The rail lives inside the document's paper. The rendered document still
     * owns the scroll event, so find the scrollport through the content it
     * measures, with the shell as a fallback.
     */
    const scroller =
      contentRef.current?.closest('[data-main-scroll]') ??
      shell.closest('[data-main-scroll]');
    const onScroll = (): void => {
      if (scrollTimer.current !== null) {
        clearTimeout(scrollTimer.current);
      }
      /*
       * Measure on the next frame rather than synchronously in the scroll
       * event. A synchronous React render plus hundreds of layout reads made a
       * fast scroll of a large document a long task; coalescing to one frame
       * keeps the text moving while cards catch their line on the same paint.
       */
      setScrolling(true);
      schedule();
      scrollTimer.current = setTimeout(() => {
        setScrolling(false);
      }, 140);
    };
    scroller?.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', schedule);
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    observer?.observe(shell);
    if (contentRef.current !== null) {
      observer?.observe(contentRef.current);
    }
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

  useLayoutEffect(() => {
    measure();
  }, [evidenceGroups, lineCount, measure, revision]);

  if (references.length === 0) {
    return null;
  }

  const cards = layout?.cards ?? [];
  /*
   * The mark belongs to the line being written, not to the middle of the
   * window. When the caret is in a paragraph with no material, no card is
   * marked: a fallback would claim a relation the text does not have.
   */
  const active =
    activeParagraph === null
      ? null
      : layout?.cards.find(({ item: group }) => group.paragraph === activeParagraph)?.item ??
        null;
  const above = layout?.above ?? 0;
  const below = layout?.below ?? 0;
  const crowded = layout?.crowded ?? [];
  const unplaced = grouped.unanchored;
  const cardMotion = scrolling
    ? ''
    : 'transition-[top] duration-standard ease-standard motion-reduce:transition-none';
  const materialGroups = evidenceGroups.filter(
    (group): group is MaterialsRailGroup => group.kind === 'materials',
  );
  const firstOrdinalOf = (key: string): number =>
    materialGroups
      .slice(0, grouped.groups.findIndex((candidate) => candidate.key === key))
      .reduce((sum, candidate) => sum + candidate.items.length, 0) + 1;

  const reveal = (line: number | null): void => {
    if (line !== null) {
      onReveal(line);
    }
  };
  return (
    <aside
      aria-label="段落旁"
      data-material-margin
      className={`flex h-full min-h-0 flex-col ${className}`}
    >
      <div className="relative min-h-0 flex-1">
        <div ref={shellRef} data-reference-window className="absolute inset-0 overflow-hidden">
          {layout === null ? (
            <ul data-reference-unmeasured className="h-full overflow-y-auto">
              {[...grouped.groups.flatMap((group) => group.items), ...unplaced].map((item) => (
                <li key={item.key}>
                  {isFootnoteMaterial(item) ? (
                    <button
                      type="button"
                      onClick={() => reveal(item.line)}
                      className="block w-full truncate py-1 text-left text-small text-text-secondary transition-colors hover:text-text-primary"
                    >
                      {item.label}
                    </button>
                  ) : (
                    <Link
                      to={documentHref(item.kind, item.id)}
                      className="block truncate py-1 text-small text-text-secondary transition-colors hover:text-text-primary"
                    >
                      {item.label}
                    </Link>
                  )}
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
                  上方 {above} 段
                </button>
              )}

              {cards.map(({ item: group, top }) => {
                return (
                  <MaterialGroup
                    key={group.key}
                    paragraph={group.paragraph}
                    line={group.line}
                    items={group.items}
                    evidenceKeys={group.items.map(evidenceKeyOf)}
                    firstOrdinal={firstOrdinalOf(group.key)}
                    stale={stale}
                    active={active?.key === group.key}
                    showParagraphLabel={false}
                    onReveal={reveal}
                    className={`absolute inset-x-0 ${cardMotion}`}
                    style={{
                      top,
                      height: materialGroupHeight(group.items, false),
                    }}
                  />
                );
              })}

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
                  下方 {below} 段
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
                  更多 {crowded.length} 段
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
                      {unplaced.map((item) => (
                        <li key={item.key}>
                          {isFootnoteMaterial(item) ? (
                            <button
                              type="button"
                              onClick={() => reveal(item.line)}
                              className="block w-full truncate rounded-control px-2 py-1 text-left text-small text-text-primary transition-colors hover:bg-bg-ui-hover"
                            >
                              {item.label}
                            </button>
                          ) : (
                            <Link
                              to={documentHref(item.kind, item.id)}
                              className="block truncate rounded-control px-2 py-1 text-small text-text-primary transition-colors hover:bg-bg-ui-hover"
                            >
                              {item.label}
                            </Link>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </aside>
  );
};

export default ReferenceRail;
