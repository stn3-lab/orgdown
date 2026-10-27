import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PanelRightOpen } from 'lucide-react';
import { tickMagnification } from '@/shared/lib/ruler/dock-scale';
import { PAGE_PANEL_CLASS } from '@/shared/components/layouts/PageFrame';
import type { OutlineEntry } from '../model/outline';
import {
  BLOCK_WIDTH,
  MARK_LANE,
  markLength,
  markThickness,
  previewShift,
  railBlocks,
  railLines,
  railMarks,
} from '../model/rail';

interface OutlineRailProps {
  /** Sections to mark, in document order. */
  readonly entries: readonly OutlineEntry[];
  /** The note's own text, for the map the rail draws behind the marks. */
  readonly text: string;
  /** Section the caret is in, by anchor. */
  readonly current: string | null;
  /** Follows a section, the same way the pane's rows do. */
  readonly onOpen: (anchor: string) => void;
  /** Brings the pane back. */
  readonly onUnfold: () => void;
}

/**
 * How much of a lane stays above the first mark and below the last.
 *
 * A lane is a box the pointer has to land in, so half of it sticks out of the
 * mark it belongs to; without this, the lanes at either end would hang over the
 * header and the foot of the rail.
 */
const END_INSET = MARK_LANE / 2;

/**
 * How tall the ruler is assumed to be before the browser has measured it.
 *
 * A rail is a column of the window, so its height is a fact about the window and
 * is read from it (`TimelineRuler` reads its own the same way). The floor is for
 * the moment before that measurement — and for tests, which have no layout —
 * where drawing the marks is better than drawing none of them.
 */
const ASSUMED_BAND = 320;

/**
 * How far the rail's spine is drawn from its own left edge.
 *
 * The spine is the scale's line (`ADR-0092`) and the marks grow out of it, so it
 * is the one x on the rail that is not decoration: a mark's left end, a block's
 * corner and the axis itself all read from here.
 */
const SPINE_X = 6;

/**
 * How tall the preview card is assumed to be, before the browser measures it.
 *
 * The card is content-sized, and the number is only used to keep it beside the
 * rail (`previewShift`). A card that is taller than this slides a little less
 * than it could; a card that is shorter slides a little more. Neither is a
 * clipped card, which is the failure being avoided.
 */
const PREVIEW_HEIGHT = 62;

/**
 * The folded outline: a place to click, not a panel (`ADR-0078`, `ADR-0092`,
 * `ADR-0108`).
 *
 * Apple's guidance for a sidebar is to let people hide it and to give them a
 * button for it, and to keep it from being hidden by default (R62); VS Code
 * keeps the same promise by leaving the Activity Bar on screen when the side bar
 * is hidden (R61), and Obsidian's ribbon "remains visible even when the left
 * Sidebar is closed" (R65). What stays here is the pane's own column, drawn
 * narrow: the same surface, the same height, a hairline in the same place, and
 * the control that brings the pane back at the head of it — so folding the pane
 * reads as the pane closing rather than as a second widget arriving.
 *
 * What fills it is a **map of the document** in two layers (R63). One layer is
 * the writing: a run of consecutive written lines is drawn as a block whose
 * length is how long the run is, which is what makes the rail a picture of the
 * note rather than a picture of its table of contents. The other is the
 * sections: one mark per section, placed by the line that section is written on,
 * its length its depth and its thickness its level, with the section the caret
 * is in drawn the way the pane draws its current row — a pill behind the mark
 * (R67), because colouring the mark itself is how a rail comes to look like a
 * scrollbar. Pointing at a mark magnifies it and its neighbours the way the
 * timeline's ruler does (the same `dockScale`), and says what a mark cannot: the
 * section's name, and how many lines it runs for.
 *
 * @param props - Component props.
 * @returns The rendered rail.
 */
const OutlineRail = ({ entries, text, current, onOpen, onUnfold }: OutlineRailProps) => {
  const rulerRef = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState(0);
  const [hovered, setHovered] = useState<number | null>(null);

  /*
   * The rail's height is the window's, so it is measured rather than guessed: a
   * taller window is a longer ruler with the sections further apart, which is
   * what keeps a mark's place a fraction of the document rather than a number of
   * pixels that a resize would turn into a lie.
   */
  useLayoutEffect(() => {
    const ruler = rulerRef.current;
    if (ruler === null) {
      return;
    }
    const measure = (): void => setMeasured(ruler.clientHeight);
    measure();
    // jsdom has no `ResizeObserver`, and a rail drawn once is enough for it.
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(ruler);
    return () => observer.disconnect();
  }, []);

  const band = Math.max(0, (measured === 0 ? ASSUMED_BAND : measured) - END_INSET * 2);
  /*
   * Both layers are laid out from the same band, so a block and the mark above
   * it are placed by the same arithmetic: the map cannot drift from the marks
   * that label it. Reading the note's text is a pass over its lines, and it is
   * derived rather than stored, so it is kept for as long as the two inputs are.
   */
  const { marks, blocks } = useMemo(
    () => ({
      marks: railMarks(entries, railLines(text), band),
      blocks: railBlocks(text, entries, band),
    }),
    [entries, text, band],
  );

  return (
    /*
     * The rail keeps the pane's material and its place: a folded outline is the
     * same object drawn narrower, so it is a surface in the same corner rather
     * than a second kind of thing.
     */
    <div className={`${PAGE_PANEL_CLASS} flex h-[calc(100vh-3rem)] w-12 flex-col`}>
      {/*
        The pane's own header row, drawn for a column this narrow: the same
        height, the same hairline in the same place, and the same two ends — the
        count at the head of the row and the control at its foot, which is where
        the pane's fold control is. The row is the pane's height because it is
        the pane's row: the control the pointer just pressed is the control it
        lands on again, at the same height.
      */}
      <div className="flex shrink-0 items-center justify-between border-b border-border-toolbar bg-toolbar-surface py-2 pl-3 pr-2">
        <span className="text-label tabular-nums text-text-disabled">{entries.length}</span>
        <button
          type="button"
          onClick={onUnfold}
          aria-expanded={false}
          aria-label="展开大纲"
          className="rounded-control p-0.5 text-text-disabled transition-colors hover:bg-panel-strong hover:text-text-primary"
        >
          <PanelRightOpen size={14} />
        </button>
      </div>
      {/*
        The marks are a list because they are a list: one per section, in the
        order the document writes them, and a screen reader hears the same
        sections the pane would have shown. It is a `nav` in both states, so
        folding the pane does not move the reader to a different landmark.
      */}
      <nav
        ref={rulerRef}
        aria-label="目录"
        onMouseLeave={() => setHovered(null)}
        className="relative min-h-0 flex-1"
      >
        {/*
          The scale's own line, from the first line of the note to the last: the
          marks grow out of it, and the stretches with no headings in them are
          drawn as the empty scale they are rather than as nothing at all.
        */}
        <span
          aria-hidden="true"
          style={{ left: SPINE_X, top: END_INSET, bottom: END_INSET, width: 1 }}
          className="absolute bg-border-default"
        />
        {/*
          The writing, under the marks: one block per run of written lines, as
          long as the run is and stepped in for each section it is inside. It is
          decoration and says so — a screen reader hears the sections, which is
          the same list the pane would have read out.
        */}
        <div aria-hidden="true" data-rail-map="true" className="pointer-events-none">
          {blocks.map((block) => (
            <span
              key={block.line}
              style={{
                top: END_INSET + block.at,
                left: SPINE_X + block.offset,
                width: BLOCK_WIDTH,
                height: block.height,
              }}
              className="absolute rounded-full bg-text-secondary/25"
            />
          ))}
        </div>
        <ol>
          {marks.map((mark, index) => {
            const isCurrent = mark.entry.anchor === current;
            return (
              <li
                key={mark.entry.anchor}
                /*
                 * The lane: one height for every mark, so the target is a lane
                 * rather than the three pixels the mark is drawn at.
                 */
                className="absolute inset-x-0"
                style={{ top: END_INSET + mark.at - MARK_LANE / 2, height: MARK_LANE }}
              >
                <button
                  type="button"
                  onClick={() => {
                    onOpen(mark.entry.anchor);
                  }}
                  onMouseEnter={() => setHovered(index)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(index)}
                  onBlur={() => setHovered(null)}
                  aria-current={isCurrent ? 'location' : undefined}
                  aria-label={`${mark.entry.title}，${mark.lines} 行`}
                  className={`relative flex h-full w-full items-center rounded-full transition-colors ${
                    isCurrent ? '' : 'hover:bg-bg-ui'
                  }`}
                >
                  {/*
                    The pill behind the current mark, which is the indicator the
                    pane draws behind its current row (R67): the state is what is
                    behind the mark, and the mark itself stays a mark. Inset from
                    the lane's own edges so it reads as a row inside the rail
                    rather than as a fill of the rail.
                  */}
                  {isCurrent && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-0 left-1 right-1 rounded-full bg-brand-primary/15"
                    />
                  )}
                  <span
                    aria-hidden="true"
                    /*
                     * The mark: as long as the section's depth earns, grown by a
                     * transform so the lane never changes size, and as thick as
                     * its level allows. The origin is the left edge, where the
                     * spine is, so a mark grows out of the line it is drawn
                     * against — the way a dock icon grows out of the screen edge.
                     */
                    style={{
                      width: markLength(mark.depth),
                      height: markThickness(mark.depth),
                      transform: `scale(${tickMagnification(index, hovered, isCurrent)})`,
                      transformOrigin: 'left center',
                      marginLeft: SPINE_X,
                    }}
                    className={`block rounded-full transition-[background-color,transform] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
                      isCurrent ? 'bg-brand-primary' : 'bg-text-secondary'
                    }`}
                  />
                </button>
                {/*
                  What a mark cannot say: the section's name, and whether it is a
                  paragraph or a chapter. The lane carries the pointer, so the
                  card may sit outside the rail.
                */}
                {hovered === index && (
                  <div
                    role="tooltip"
                    style={{
                      transform: `translateY(calc(-50% + ${String(
                        previewShift(mark.at, band, PREVIEW_HEIGHT),
                      )}px))`,
                    }}
                    className="pointer-events-none absolute right-full top-1/2 z-40 mr-3 flex w-56 items-center gap-2.5 rounded-[var(--app-panel-radius)] border border-border-panel bg-panel-strong px-3 py-2 shadow-overlay backdrop-blur-xl"
                  >
                    {/*
                      The card repeats the rail's own vocabulary: the same mark,
                      drawn at the same length and thickness, so the card and the
                      tick it belongs to are recognisably one thing.
                    */}
                    <span
                      aria-hidden="true"
                      style={{
                        width: markLength(mark.depth),
                        height: markThickness(mark.depth),
                      }}
                      className={`block shrink-0 rounded-full ${
                        isCurrent ? 'bg-brand-primary' : 'bg-text-disabled'
                      }`}
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-small font-medium text-text-primary">
                        {mark.entry.title}
                      </span>
                      <span className="mt-0.5 block text-label tabular-nums text-text-disabled">
                        {mark.lines} 行
                      </span>
                    </span>
                    {/* The card points at the rail it belongs to. */}
                    <span
                      aria-hidden="true"
                      className="absolute -right-1 top-1/2 h-2 w-2 -translate-y-1/2 rotate-45 border-r border-t border-border-panel bg-panel-strong"
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
    </div>
  );
};

export default OutlineRail;
