import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FileText,
  FolderInput,
  Image as ImageIcon,
  Maximize2,
  Minus,
  Network,
  NotebookPen,
  PenLine,
  Plus,
  TriangleAlert,
} from 'lucide-react';
import OverflowMenu from '@/shared/components/OverflowMenu';
import AttachmentMedia from '@/entities/attachment/ui/AttachmentMedia';
import { CLUSTER_CARD_SIZE, type CanvasPoint } from '../model/cluster-layout';
import { clampZoom, contentBounds, fitToView, zoomAt, zoomBy } from '../model/cluster-view';
import type { ClusterEdge } from '../model/cluster-edges';
import type { MaterialSection } from '../model/cluster-sections';

/** Key of the board's own node: the note whose references this canvas draws. */
export const BOARD_KEY = 'board';

/** Key of the output's node, when the board names one. */
export const OUTPUT_KEY = 'output';

/** One of the two nodes the workbench itself is (`ADR-0132`). */
export interface CanvasOwnNode {
  readonly slug: string;
  readonly title: string;
  /** Live state shown under the title, or nothing when the title is enough. */
  readonly note: string | null;
}

/** One piece of material on the canvas, as the page resolved it. */
export interface CanvasMaterial {
  /**
   * Stable key: the document's namespaced id (`note:reading`, `journal:<id>`).
   *
   * It is what a position is remembered by, so it has to survive a renaming of
   * the card in front of it.
   */
  readonly key: string;
  /**
   * What the material is.
   *
   * `picture` is a file the board points at with `[[file:…]]` (`ADR-0251`): it
   * has no page to open and no text of its own, which is why the card draws the
   * image and nothing tries to read it as a document.
   */
  readonly kind: 'note' | 'journal' | 'picture';
  /** Note slug, or entry id. */
  readonly id: string;
  /** How the main document names this material at its own reference line. */
  readonly citedAs: string;
  readonly title: string;
  /** One line for the card. */
  readonly excerpt: string;
  /** The material's text for a composition pass, bounded by the caller. */
  readonly body: string;
  /** The day a journal entry was written, or `''` for a note. */
  readonly day: string;
  /**
   * Where the material is used, or where the board files it (`ADR-0132` §6).
   *
   * Prepared by the page — the label says which of the two it is, and it is
   * always a true sentence: the output cites the material (用在「结论」, read
   * from the output's own text) or it does not (归在「参考资料」, read from the
   * board's).
   */
  readonly usage: MaterialUsage | null;
  /** Where the material is filed on the board (`ADR-0131`, `ADR-0132`). */
  readonly section: MaterialSection | null;
  /**
   * The board's own line for this reference, or `null` when the index cannot
   * say (the note was edited elsewhere, `ADR-0061`).
   *
   * It is what a re-filing moves: the line, not the card (`ADR-0139`).
   */
  readonly line: number | null;
  /** Whether the reference points at something the workspace no longer has. */
  readonly missing: boolean;
}

/** The one line a card says about where its material is used. */
export interface MaterialUsage {
  /** The address the line opens: the section of the document that says it. */
  readonly to: string;
  /** The words: `用在「结论」` or `归在「参考资料」`. */
  readonly label: string;
}

interface ClusterCanvasProps {
  /** The board: the note the workbench holds its references in. */
  readonly board: CanvasOwnNode;
  /** The output the board names, or `null` when it names none (`ADR-0132`). */
  readonly output: (CanvasOwnNode & { readonly missing: boolean }) | null;
  /** What the board's text links to, in mention order. */
  readonly materials: readonly CanvasMaterial[];
  /** Every link among the nodes on this canvas (`ADR-0128`). */
  readonly edges: readonly ClusterEdge[];
  /** Where each node sits. */
  readonly positions: ReadonlyMap<string, CanvasPoint>;
  /** Reports a card's new place; the page owns writing it down. */
  readonly onMove: (key: string, point: CanvasPoint) => void;
  /** How far the canvas is zoomed in (`ADR-0137`). */
  readonly zoom: number;
  /** Reports a new scale; the page owns writing it down. */
  readonly onZoom: (zoom: number) => void;
  /** The board's own sections, which are the places a material can be filed. */
  readonly sections: readonly MaterialSection[];
  /**
   * Moves one material's reference line into a section of the board, or to the
   * end of it when the anchor is `''` (`ADR-0139`).
   */
  readonly onFile: (key: string, anchor: string) => void;
  /** The card whose neighbourhood is open (`ADR-0133`), or `null`. */
  readonly expanded: string | null;
  /** Opens or closes one card's neighbourhood. */
  readonly onToggleExpand: (key: string) => void;
  /** The object described by the persistent inspector. */
  readonly selected: string | null;
  /** Selects an object without opening or moving it. */
  readonly onSelect: (key: string) => void;
  /**
   * Lane titles above the columns when the canvas is arranged by section
   * (`ADR-0285`), or `undefined` when the cards are where the hand put them.
   */
  readonly lanes?: readonly CanvasLane[] | undefined;
}

/** One lane's label, in canvas coordinates. */
export interface CanvasLane {
  /** What the lane holds: a section of the document, or the unfiled material. */
  readonly title: string;
  /** Left edge of the column it names. */
  readonly x: number;
}

/** Where a drag started, and what it is moving. */
interface Drag {
  readonly subject: string | null;
  readonly fromX: number;
  readonly fromY: number;
  readonly origin: CanvasPoint;
  /** Where the link under the pointer leads, when the gesture began on one. */
  readonly href: string | null;
  /**
   * The button under the pointer, when the gesture began on one.
   *
   * A card cancels `pointerdown` so that dragging works, and a cancelled
   * `pointerdown` is a browser that never fires `click` — for a control as much
   * as for a link (`ADR-0131` §6). So a tap has to finish the click itself, or
   * the expand control on a card would be as dead as the links were.
   */
  readonly action: HTMLElement | null;
}

/**
 * How far the pointer may travel and still count as a tap rather than a drag.
 *
 * Four pixels: enough that a hand resting on a mouse for a moment does not move
 * a card, and small enough that nobody has to aim.
 */
const TAP_SLOP = 4;

/** The minimap's own size, in screen pixels. */
const MINIMAP_WIDTH = 132;
const MINIMAP_HEIGHT = 96;

/** One node as the minimap draws it, in the minimap's coordinates. */
interface MinimapNode {
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Whether this node is the workbench itself, drawn in the brand tone. */
  readonly own: boolean;
}

/** What the minimap needs to draw, or `null` when there is nothing to say. */
interface Minimap {
  readonly nodes: readonly MinimapNode[];
  readonly viewport: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
  /** Moves the view to the point the user clicked. */
  readonly onJump: (event: ReactMouseEvent<HTMLButtonElement>) => void;
}

/**
 * The control that opens a card's neighbourhood (`ADR-0133`).
 *
 * It is a button on a card the canvas drags, which is only possible because a
 * tap is finished by the canvas rather than by the browser (`ADR-0131` §6): the
 * card cancels `pointerdown`, so no `click` ever arrives on its own.
 *
 * @param props - Which card, whether it is open, and what to do.
 * @returns The button.
 */
const ExpandControl = ({
  cardKey,
  title,
  expanded,
  onToggleExpand,
  className,
}: {
  readonly cardKey: string;
  readonly title: string;
  readonly expanded: boolean;
  readonly onToggleExpand: (key: string) => void;
  readonly className: string;
}) => (
  <button
    type="button"
    aria-label={`展开「${title}」的引用`}
    aria-expanded={expanded}
    data-card-action="expand"
    onClick={() => onToggleExpand(cardKey)}
    className={`${className} rounded-control p-1 transition-colors ${
      expanded
        ? 'bg-brand-primary/15 text-brand-primary'
        : 'text-text-disabled hover:text-text-primary'
    }`}
  >
    <Network size={13} strokeWidth={1.6} aria-hidden="true" />
  </button>
);

/**
 * One of the workbench's own two cards: the board, or its output (`ADR-0132`).
 *
 * The output is the tinted one — it is the thing the work is *for* — and the
 * board is an ordinary card, because it is a document like any other. Both can
 * be dragged, both open, and both can be expanded into their own references.
 *
 * @param props - The node, its label, where it sits, and the gestures.
 * @returns The card.
 */
const OwnCard = ({
  nodeKey,
  node,
  label,
  glyph,
  point,
  expanded,
  onToggleExpand,
  selected,
  begin,
}: {
  readonly nodeKey: string;
  readonly node: CanvasOwnNode & { readonly missing?: boolean };
  readonly label: string;
  readonly glyph: ReactNode;
  readonly point: CanvasPoint;
  readonly expanded: string | null;
  readonly onToggleExpand: (key: string) => void;
  readonly selected: boolean;
  readonly begin: (event: ReactPointerEvent<HTMLDivElement>, subject: string | null) => void;
}) => {
  const { width, height } = CLUSTER_CARD_SIZE;
  const tinted = label === '产出物';

  return (
    <div
      onPointerDown={(event) => {
        /*
         * `preventDefault` is what keeps the browser from starting its own
         * link-drag: without it an `<a>` inside the card swallows the gesture
         * and the card never moves (found by dragging one in a real browser).
         * The tap is finished in `end` (`ADR-0131` §6).
         */
        event.preventDefault();
        event.stopPropagation();
        begin(event, nodeKey);
      }}
      style={{ left: point.x, top: point.y, width, height, touchAction: 'none' }}
      data-selected={selected ? 'true' : undefined}
      className={`absolute cursor-grab select-none rounded-[var(--app-panel-radius)] px-4 py-3 backdrop-blur-xl ${
        tinted
          ? `border border-brand-primary/35 bg-brand-primary/10 shadow-card ${
              selected ? 'ring-1 ring-inset ring-brand-primary/30' : ''
            }`
          : `border border-border-panel bg-panel-strong shadow-card ${
              selected ? 'ring-1 ring-inset ring-brand-primary/25' : ''
            }`
      }`}
    >
      <p
        className={`flex items-center gap-1.5 text-label ${
          tinted ? 'text-brand-primary' : 'text-text-secondary'
        }`}
      >
        {glyph}
        {label}
      </p>
      <Link
        to={`/notes/${encodeURIComponent(node.slug)}`}
        draggable={false}
        className="mt-1 block truncate text-body font-semibold text-text-primary hover:underline"
      >
        {node.title}
      </Link>
      {node.note !== null && (
        <p className="mt-1 line-clamp-2 text-label text-text-secondary">{node.note}</p>
      )}
      <ExpandControl
        cardKey={nodeKey}
        title={node.title}
        expanded={expanded === nodeKey}
        onToggleExpand={onToggleExpand}
        className="absolute right-2 top-2"
      />
    </div>
  );
};

/**
 * The workbench surface (`F-OE-013`, `ADR-0127`).
 *
 * A cluster is aimed at one output, so the canvas draws the output in the middle
 * of the work and everything the output's own text cites around it — the
 * materials, one card each, with a line from the output to each. **The edges are
 * the links**: the deliverable says what it uses because its text says so, and
 * the canvas is that sentence drawn (`ADR-0002`).
 *
 * Two gestures, both of them the pointer's: drag a card to move it, drag the
 * background to pan. Positions belong to the person who put them there, so they
 * are written beside the workspace and read back the next time — and a card
 * added since the last visit is laid out automatically, never on top of one
 * somebody placed.
 *
 * @param props - Component props.
 * @returns The rendered canvas.
 */
const ClusterCanvas = ({
  board,
  output,
  materials,
  edges,
  positions,
  onMove,
  zoom,
  onZoom,
  sections,
  onFile,
  expanded,
  onToggleExpand,
  selected,
  onSelect,
  lanes,
}: ClusterCanvasProps) => {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const [pan, setPan] = useState<CanvasPoint>({ x: 0, y: 0 });
  /**
   * How big the canvas actually is.
   *
   * Needed for the two gestures that are about the *window* rather than about a
   * card: fitting every card on screen, and the minimap. Zero until the browser
   * has measured it — which is also what a test environment reports, where
   * fitting into a 0×0 box would produce a scale nobody could use.
   */
  const [size, setSize] = useState({ width: 0, height: 0 });
  /*
   * Read once, at the top: the minimap needs the card's size and is computed
   * before the cards are drawn, and a `const` destructured further down is in its
   * temporal dead zone — the probe found the crash the first time the map had
   * something to draw (`ADR-0137`).
   */
  const { width: cardWidth, height: cardHeight } = CLUSTER_CARD_SIZE;
  const [drag, setDrag] = useState<Drag | null>(null);
  /**
   * Where the card being dragged is *right now*.
   *
   * The screen follows the pointer; the file waits for the hand to let go. A
   * canvas that wrote its layout on every pointermove would write a hundred
   * versions of one gesture into a file the user owns.
   */
  const [preview, setPreview] = useState<{ readonly key: string; readonly point: CanvasPoint } | null>(
    null,
  );

  const pointOf = (key: string): CanvasPoint =>
    preview !== null && preview.key === key
      ? preview.point
      : positions.get(key) ?? { x: 0, y: 0 };

  useEffect(() => {
    const node = surfaceRef.current;
    if (node === null) {
      return;
    }
    const measure = (): void => {
      setSize({ width: node.clientWidth, height: node.clientHeight });
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      // A window that resizes without an observer is a stale fit, which is the
      // same thing a browser that cannot observe reports.
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, []);

  /**
   * The wheel, which is two gestures in one event.
   *
   * A plain wheel scrolls the page, the way it does over every other surface
   * here. `⌘`/`Ctrl` + wheel is the browser's own zoom gesture — which is also
   * exactly what a trackpad pinch sends — so the canvas takes it, and
   * `preventDefault` is what keeps the whole application from zooming instead.
   * That is why this listener is attached by hand: React's `onWheel` is passive,
   * and a passive listener cannot prevent anything.
   */
  useEffect(() => {
    const node = surfaceRef.current;
    if (node === null) {
      return;
    }
    const onWheel = (event: WheelEvent): void => {
      if (!event.ctrlKey && !event.metaKey) {
        return;
      }
      event.preventDefault();
      const rect = node.getBoundingClientRect();
      const next = zoomAt(
        { zoom, pan },
        { x: event.clientX - rect.left, y: event.clientY - rect.top },
        clampZoom(zoom * Math.exp(-event.deltaY * 0.002)),
      );
      setPan(next.pan);
      onZoom(next.zoom);
    };
    node.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      node.removeEventListener('wheel', onWheel);
    };
  }, [zoom, pan, onZoom]);

  /** Where the middle of what the user is looking at is, in screen pixels. */
  const centre = { x: size.width / 2, y: size.height / 2 };

  const stepZoom = (direction: 1 | -1): void => {
    const next = zoomAt({ zoom, pan }, centre, zoomBy(zoom, direction));
    setPan(next.pan);
    onZoom(next.zoom);
  };

  const fit = (): void => {
    const next = fitToView(positions, size);
    if (next === null) {
      return;
    }
    setPan(next.pan);
    onZoom(next.zoom);
  };

  const resetZoom = (): void => {
    const next = zoomAt({ zoom, pan }, centre, 1);
    setPan(next.pan);
    onZoom(1);
  };

  /**
   * The map of the whole workbench, when the whole workbench is not on screen.
   *
   * A fit that already showed everything would leave a map with nothing to add,
   * so it is not drawn — and neither is it drawn before the canvas has been
   * measured. What it shows is where every card is, where the window is looking,
   * and a way to look somewhere else by pointing at it.
   */
  const minimap = ((): Minimap | null => {
    const bounds = contentBounds(positions);
    if (bounds === null || size.width <= 0 || size.height <= 0) {
      return null;
    }
    const contentWidth = bounds.maxX - bounds.minX;
    const contentHeight = bounds.maxY - bounds.minY;
    if (contentWidth * zoom <= size.width && contentHeight * zoom <= size.height) {
      return null;
    }

    const scale = Math.min(MINIMAP_WIDTH / contentWidth, MINIMAP_HEIGHT / contentHeight);
    /* Centred in its box, so a wide board and a tall one both look right. */
    const slack = {
      x: (MINIMAP_WIDTH - contentWidth * scale) / 2,
      y: (MINIMAP_HEIGHT - contentHeight * scale) / 2,
    };
    const at = (point: CanvasPoint): CanvasPoint => ({
      x: slack.x + (point.x - bounds.minX) * scale,
      y: slack.y + (point.y - bounds.minY) * scale,
    });

    const nodes: MinimapNode[] = [...positions.entries()].map(([key, point]) => {
      const topLeft = at(point);
      return {
        key,
        x: topLeft.x,
        y: topLeft.y,
        width: Math.max(2, cardWidth * scale),
        height: Math.max(2, cardHeight * scale),
        own: key === BOARD_KEY || key === OUTPUT_KEY,
      };
    });

    /* The window, in canvas coordinates: the inverse of `screen = canvas * zoom + pan`. */
    const topLeft = at({ x: (0 - pan.x) / zoom, y: (0 - pan.y) / zoom });
    const bottomRight = at({
      x: (size.width - pan.x) / zoom,
      y: (size.height - pan.y) / zoom,
    });

    return {
      nodes,
      viewport: {
        x: topLeft.x,
        y: topLeft.y,
        width: bottomRight.x - topLeft.x,
        height: bottomRight.y - topLeft.y,
      },
      onJump: (event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        /* Padding, then the same scale the map was drawn with. */
        const target = {
          x: bounds.minX + (event.clientX - rect.left - 4 - slack.x) / scale,
          y: bounds.minY + (event.clientY - rect.top - 4 - slack.y) / scale,
        };
        setPan({ x: size.width / 2 - target.x * zoom, y: size.height / 2 - target.y * zoom });
      },
    };
  })();

  const begin = (event: ReactPointerEvent<HTMLDivElement>, subject: string | null): void => {
    const node = surfaceRef.current;
    if (node === null) {
      return;
    }
    node.setPointerCapture(event.pointerId);
    setDrag({
      subject,
      fromX: event.clientX,
      fromY: event.clientY,
      origin: subject === null ? pan : pointOf(subject),
      href: (event.target as Element).closest('a')?.getAttribute('href') ?? null,
      action: (event.target as Element).closest('button'),
    });
  };

  const move = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (drag === null) {
      return;
    }
    if (drag.subject === null) {
      // The background moves with the hand: the offset is in screen pixels,
      // which is what the hand is measuring (`ADR-0137`).
      setPan({
        x: drag.origin.x + (event.clientX - drag.fromX),
        y: drag.origin.y + (event.clientY - drag.fromY),
      });
      return;
    }
    /*
     * A card moves in *canvas* pixels, so the same gesture at 50% has to travel
     * twice as far in the file for the card to stay under the pointer.
     */
    const next = {
      x: drag.origin.x + (event.clientX - drag.fromX) / zoom,
      y: drag.origin.y + (event.clientY - drag.fromY) / zoom,
    };
    // Applied to the screen as it moves; written down when the hand lets go.
    setPreview({ key: drag.subject, point: next });
  };

  const end = (event: ReactPointerEvent<HTMLDivElement>): void => {
    surfaceRef.current?.releasePointerCapture(event.pointerId);
    if (drag !== null) {
      const travelled = Math.hypot(event.clientX - drag.fromX, event.clientY - drag.fromY);
      if (travelled < TAP_SLOP) {
        /*
         * A tap, finished here rather than by the browser.
         *
         * A card cancels `pointerdown` — that is what keeps a drag from turning
         * into the browser's own link-drag (`ADR-0127`) — and a cancelled
         * `pointerdown` is a browser that never fires the `click` a link
         * navigates on. So **every link on a card was dead to the pointer**
         * while a programmatic `.click()` worked, which is exactly the kind of
         * thing only a real browser says (`ADR-0131`, found by the probe with a
         * pointer moving two pixels).
         *
         * Keyboard activation is untouched: `Enter` on a focused link is a
         * `click` the browser does fire, and the router handles it as always.
         *
         * Only a `pointerup` opens anything: a `pointercancel` is the system
         * taking the gesture away, and following the link then would be the
         * canvas acting on a gesture somebody else interrupted.
         */
        if (event.type === 'pointerup' && event.button === 0 && drag.href !== null) {
          const elsewhere = event.metaKey || event.ctrlKey || event.shiftKey;
          if (elsewhere) {
            window.open(drag.href, '_blank', 'noopener,noreferrer');
          } else {
            void navigate(drag.href);
          }
        } else if (event.type === 'pointerup' && event.button === 0 && drag.action !== null) {
          // The control's own handler, fired by the tap the browser did not
          // deliver (`ADR-0132` §7).
          drag.action.click();
        } else if (
          event.type === 'pointerup' &&
          event.button === 0 &&
          drag.subject !== null
        ) {
          onSelect(drag.subject);
        }
      } else if (drag.subject !== null && preview !== null) {
        onMove(preview.key, preview.point);
      }
    }
    setPreview(null);
    setDrag(null);
  };

  return (
    <div
      ref={surfaceRef}
      role="application"
      aria-label="画布"
      data-cluster-canvas
      onPointerDown={(event) => {
        /*
         * Only the background reaches this handler: a card stops the event and
         * moves itself. So everything that arrives is a pan.
         *
         * The first version asked whether the target *was* the surface or the
         * `svg`, and neither is ever true — the `svg` is `pointer-events-none`,
         * and everything else sits inside a wrapper that covers the surface — so
         * **the canvas could not be panned at all**, and a canvas laid out wider
         * than the window (a phone, a workbench of thirty materials) hid the
         * cards that were not in the top-left corner. Found by the probe
         * (`ADR-0131`, the gesture whose link fix is right above).
         */
        begin(event, null);
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      /* A canvas pans with the finger rather than the page (`ADR-0127`). */
      style={{ touchAction: 'none' }}
      className="relative h-[clamp(30rem,calc(100vh-18rem),52rem)] min-h-[30rem] overflow-hidden bg-[radial-gradient(circle,var(--app-border-subtle)_0.65px,transparent_0.75px)] bg-[length:17px_17px]"
    >
      <div
        className="absolute left-0 top-0 h-full w-full origin-top-left"
        /*
         * Scale first, then translate, so a point lands where the two gestures
         * say it does: `screen = canvas * zoom + pan` (`ADR-0137`).
         */
        style={{
          transform: `translate(${String(pan.x)}px, ${String(pan.y)}px) scale(${String(zoom)})`,
        }}
      >
        <svg aria-hidden="true" className="pointer-events-none absolute left-0 top-0 h-[4000px] w-[6000px]">
          <defs>
            {/* The arrow is the direction of the sentence: who cites whom. */}
            <marker
              id="cluster-edge-arrow"
              viewBox="0 0 8 8"
              refX="7"
              refY="4"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 8 4 L 0 8 z" fill="currentColor" className="text-text-disabled" />
            </marker>
          </defs>
          {edges.map((edge) => {
            const from = pointOf(edge.from);
            const to = pointOf(edge.to);
            /*
             * Drawn from the middle of one card to the middle of the other — the
             * SVG sits behind the cards, so the line appears to leave the card
             * it belongs to. Two documents that cite each other curve apart
             * rather than lying on top of one another, which is what the demo's
             * own pair does.
             */
            const start = { x: from.x + cardWidth / 2, y: from.y + cardHeight / 2 };
            const end = { x: to.x + cardWidth / 2, y: to.y + cardHeight / 2 };
            const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
            const dx = end.x - start.x;
            const dy = end.y - start.y;
            const length = Math.max(1, Math.hypot(dx, dy));
            const bend = 10 * (edge.from < edge.to ? 1 : -1);
            const control = {
              x: mid.x + (-dy / length) * bend,
              y: mid.y + (dx / length) * bend,
            };

            return (
              <path
                key={`${edge.from}->${edge.to}`}
                data-edge={`${edge.from}->${edge.to}`}
                d={`M ${String(start.x)} ${String(start.y)} Q ${String(control.x)} ${String(control.y)} ${String(end.x)} ${String(end.y)}`}
                fill="none"
                stroke="currentColor"
                strokeWidth={1.5}
                /* A hairline stays a hairline at 40% and at 250%. */
                vectorEffect="non-scaling-stroke"
                markerEnd="url(#cluster-edge-arrow)"
                strokeDasharray={edge.fromWorkbench ? undefined : '5 4'}
                className={edge.fromWorkbench ? 'text-border-default' : 'text-text-disabled'}
              />
            );
          })}
        </svg>

        {/*
          The names of the lanes, above the cards they hold (`ADR-0285`). They
          scroll and zoom with the canvas because they are part of it: a label
          that stayed on screen while its column moved would name the wrong
          cards.
        */}
        {lanes?.map((lane) => (
          <p
            key={`${lane.title}:${String(lane.x)}`}
            style={{ left: lane.x, top: 12, width: cardWidth }}
            className="absolute truncate text-caption font-medium text-text-secondary"
          >
            {lane.title}
          </p>
        ))}

        {/*
          The workbench itself: the board you curate, and the output it names.
          Two cards rather than one, because `ADR-0132` turned the direction
          around — the board holds the references, and the output is what they
          are for.
        */}
        <OwnCard
          nodeKey={BOARD_KEY}
          node={board}
          label="文稿"
          glyph={<PenLine size={13} strokeWidth={1.6} aria-hidden="true" />}
          point={pointOf(BOARD_KEY)}
          expanded={expanded}
          onToggleExpand={onToggleExpand}
          selected={selected === BOARD_KEY}
          begin={begin}
        />
        {output !== null && (
          <OwnCard
            nodeKey={OUTPUT_KEY}
            node={output}
            label="产出物"
            glyph={<FileText size={13} strokeWidth={1.6} aria-hidden="true" />}
            point={pointOf(OUTPUT_KEY)}
            expanded={expanded}
            onToggleExpand={onToggleExpand}
            selected={selected === OUTPUT_KEY}
            begin={begin}
          />
        )}

        {materials.map((material) => {
          const point = pointOf(material.key);
          return (
            <div
              key={material.key}
              onPointerDown={(event) => {
                event.preventDefault();
                event.stopPropagation();
                begin(event, material.key);
              }}
              style={{
                left: point.x,
                top: point.y,
                width: cardWidth,
                height: cardHeight,
                touchAction: 'none',
              }}
              data-selected={selected === material.key ? 'true' : undefined}
              className={`absolute flex cursor-grab select-none flex-col overflow-hidden rounded-[var(--app-panel-radius)] border bg-panel-strong px-4 py-3 shadow-card backdrop-blur-xl transition-colors hover:bg-panel-surface ${
                selected === material.key
                  ? 'border-brand-primary/40 bg-brand-primary/5'
                  : 'border-border-panel'
              }`}
            >
              <p className="flex items-center gap-1.5 text-label text-text-disabled">
                {material.missing ? (
                  <TriangleAlert size={13} strokeWidth={1.6} aria-hidden="true" />
                ) : material.kind === 'note' ? (
                  <NotebookPen size={13} strokeWidth={1.6} aria-hidden="true" />
                ) : material.kind === 'picture' ? (
                  <ImageIcon size={13} strokeWidth={1.6} aria-hidden="true" />
                ) : (
                  <FileText size={13} strokeWidth={1.6} aria-hidden="true" />
                )}
                {material.missing
                  ? '找不到这篇了'
                  : material.kind === 'note'
                    ? '文稿'
                    : material.kind === 'picture'
                      ? '图片'
                      : '记录'}
                {material.day !== '' && <span className="text-text-disabled">{material.day}</span>}
              </p>
              {material.missing ? (
                <span className="mt-1 truncate text-small text-text-secondary">{material.id}</span>
              ) : material.kind === 'picture' ? (
                /* Nothing to open: a picture is a file, and the card is where it shows. */
                <span className="mt-1 truncate text-small font-medium text-text-primary">
                  {material.title}
                </span>
              ) : (
                <Link
                  to={
                    material.kind === 'note'
                      ? `/notes/${encodeURIComponent(material.id)}`
                      : `/?entry=${encodeURIComponent(material.id)}`
                  }
                  draggable={false}
                  className="mt-1 truncate text-small font-medium text-text-primary hover:underline"
                >
                  {material.title}
                </Link>
              )}
              {material.kind === 'picture' ? (
                /*
                 * The same renderer the timeline and the note cards use
                 * (`F-CI-002`): one way to draw a picture, so a board and a
                 * journal entry cannot disagree about what a file looks like —
                 * including when it is gone.
                 */
                <span className="mt-1 block min-h-0 flex-1 overflow-hidden rounded-control">
                  <AttachmentMedia path={material.id} label={material.title} variant="cover" />
                </span>
              ) : (
                <span className="mt-1 line-clamp-2 text-label text-text-secondary">
                  {material.excerpt}
                </span>
              )}
              <span className="mt-auto flex flex-col gap-0.5">
                {/*
                  What the material is *for* (`ADR-0132` §6): `用在「结论」` when
                  the output cites it. One line, always a true sentence, and the
                  way in — it opens the section of the output that says it.
                */}
                {material.usage !== null && (
                  <Link
                    to={material.usage.to}
                    draggable={false}
                    title={`打开${material.usage.label}`}
                    className="truncate text-label text-text-disabled transition-colors hover:text-text-primary"
                  >
                    {material.usage.label}
                  </Link>
                )}
                {/*
                  Where the board files it, and the way to change that
                  (`ADR-0139`). The line a card says it is under is the line the
                  menu moves — no dragging onto a region, because a card's
                  position is a free arrangement and the document's sections are
                  its outline (`ADR-0127`, `ADR-0137`).
                */}
                {material.line !== null && sections.length > 0 && (
                  <span className="truncate text-label text-text-disabled">
                    <OverflowMenu
                      label={`把「${material.title}」归到哪一节`}
                      icon={
                        <span className="flex items-center gap-1 truncate">
                          <FolderInput size={12} strokeWidth={1.6} aria-hidden="true" />
                          {material.section === null
                            ? '归在文末'
                            : `归在「${material.section.title}」`}
                        </span>
                      }
                      items={[
                        {
                          id: 'open-board',
                          label: '打开正文',
                          onSelect: () => {
                            void navigate(`/notes/${encodeURIComponent(board.slug)}`);
                          },
                        },
                        ...sections
                          .filter((section) => section.anchor !== material.section?.anchor)
                          .map((section) => ({
                            id: `move-${section.anchor}`,
                            label: `移到「${section.title}」`,
                            onSelect: () => onFile(material.key, section.anchor),
                          })),
                        ...(material.section === null
                          ? []
                          : [
                              {
                                id: 'move-end',
                                label: '移到文末',
                                onSelect: () => onFile(material.key, ''),
                              },
                            ]),
                      ]}
                    />
                  </span>
                )}
              </span>

              <ExpandControl
                cardKey={material.key}
                title={material.title}
                expanded={expanded === material.key}
                onToggleExpand={onToggleExpand}
                className="absolute right-2 top-2"
              />
            </div>
          );
        })}
      </div>

      {/*
        The zoom controls (`ADR-0137`). Buttons rather than only a gesture,
        because a canvas that can be zoomed *only* by a trackpad pinch is a canvas
        a mouse cannot zoom — and these are the keyboard's way in too, which is
        the rule every control in this application follows.
      */}
      <div className="absolute right-3 top-3 flex items-center gap-0.5 rounded-control border border-border-panel bg-panel-strong/90 px-1 py-0.5 text-label text-text-secondary shadow-overlay backdrop-blur-xl">
        <button
          type="button"
          aria-label="缩小"
          onClick={() => {
            stepZoom(-1);
          }}
          className="rounded-control p-1 transition-colors hover:text-text-primary"
        >
          <Minus size={13} strokeWidth={1.6} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="回到 100%"
          title="回到 100%"
          onClick={resetZoom}
          className="min-w-[3rem] rounded-control px-1 py-0.5 text-center tabular-nums transition-colors hover:text-text-primary"
        >
          {`${String(Math.round(zoom * 100))}%`}
        </button>
        <button
          type="button"
          aria-label="放大"
          onClick={() => {
            stepZoom(1);
          }}
          className="rounded-control p-1 transition-colors hover:text-text-primary"
        >
          <Plus size={13} strokeWidth={1.6} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="适应全部"
          title="把每一张卡都放进这一屏"
          onClick={fit}
          className="flex items-center gap-1 rounded-control px-1.5 py-0.5 transition-colors hover:text-text-primary"
        >
          <Maximize2 size={13} strokeWidth={1.6} aria-hidden="true" />
          适应
        </button>
      </div>

      {/*
        The minimap, and only when it has something to say (`ADR-0137`): a map of
        a picture that already fits is decoration, which is the rule the whole
        design system follows about sections that earn their space.
      */}
      {minimap !== null && (
        <button
          type="button"
          aria-label="小地图：点一下就把视野移过去"
          onClick={minimap.onJump}
          className="absolute bottom-3 left-3 rounded-control border border-border-panel bg-panel-strong/90 p-1 shadow-overlay backdrop-blur-xl"
          style={{ width: MINIMAP_WIDTH + 8, height: MINIMAP_HEIGHT + 8 }}
        >
          <svg
            aria-hidden="true"
            width={MINIMAP_WIDTH}
            height={MINIMAP_HEIGHT}
            viewBox={`0 0 ${String(MINIMAP_WIDTH)} ${String(MINIMAP_HEIGHT)}`}
          >
            {minimap.nodes.map((node) => (
              <rect
                key={node.key}
                x={node.x}
                y={node.y}
                width={node.width}
                height={node.height}
                rx={1}
                className={node.own ? 'fill-brand-primary/50' : 'fill-text-disabled/50'}
              />
            ))}
            <rect
              x={minimap.viewport.x}
              y={minimap.viewport.y}
              width={minimap.viewport.width}
              height={minimap.viewport.height}
              rx={1}
              /* Dashed, so the window is not mistaken for one of the cards. */
              strokeDasharray="3 2"
              className="fill-brand-primary/10 stroke-brand-primary"
              strokeWidth={1.5}
            />
          </svg>
        </button>
      )}
    </div>
  );
};

export default ClusterCanvas;
