/**
 * Where the nodes of one workbench sit (`F-OE-013`, `ADR-0127`).
 *
 * A canvas position — and the zoom the canvas was left at (`ADR-0137`) — is
 * **view state, not knowledge**: deleting this file loses nothing the text says,
 * and every node comes back arranged by the automatic layout at a readable
 * scale. That is why it lives beside the workspace in `.orgdown/` rather than in
 * a note — the test `ADR-0002` sets for a second store ("does deleting it lose
 * information?") answers no here, and the answer is what decides the carrier.
 */

/** Where the layouts live, beside the notes and never inside them. */
export const CLUSTER_DIRECTORY = '.orgdown/clusters';

/** A point on the canvas, in canvas coordinates. */
export interface CanvasPoint {
  readonly x: number;
  readonly y: number;
}

/** What one workbench's layout file holds. */
export interface ClusterLayout {
  /** Where each node sits, by node key. */
  readonly positions: ReadonlyMap<string, CanvasPoint>;
  /**
   * How far the canvas was zoomed in, `1` for "one canvas pixel per screen
   * pixel".
   *
   * Remembered for the same reason a position is: a person who zoomed a
   * thirty-material workbench out to see its shape should not have to do it
   * again the next time they open it. Deleting it loses exactly that.
   */
  readonly zoom: number;
}

/** The zoom a canvas opens at, and the value a broken one falls back to. */
export const DEFAULT_ZOOM = 1;

/** Size of one card, and the gaps the automatic layout leaves. */
const CARD_WIDTH = 288;
/**
 * Tall enough for the five lines a material card carries — what it is, its name,
 * a two-line excerpt, where the output uses it (`ADR-0131`) and where the board
 * files it (`ADR-0139`) — so a footer is never the line that got clipped.
 */
const CARD_HEIGHT = 166;
const COLUMN_GAP = 96;
const ROW_GAP = 28;
const MARGIN = 48;
const ROWS_PER_COLUMN = 5;

/**
 * The file holding one workbench's layout.
 *
 * A note's slug cannot contain a slash (`noteSlug` turns one into a dash), so
 * the slug is safe as a file name and the anchor and the file agree by
 * construction.
 *
 * @param slug - The deliverable note's slug.
 * @returns Workspace-relative path of the layout.
 */
export const clusterLayoutPath = (slug: string): string => `${CLUSTER_DIRECTORY}/${slug}.json`;

/**
 * Reads a layout.
 *
 * Tolerant like every other file we did not write by hand: a position that is
 * not a pair of finite numbers is dropped, and the node is laid out
 * automatically instead. A canvas that refused to open because one coordinate
 * was nonsense would be a canvas that lost the work behind it.
 *
 * @param text - File contents, or `null` when there is no file yet.
 * @returns The positions and the zoom, both defaulted when the file says nothing.
 */
export const parseClusterLayout = (text: string | null): ClusterLayout => {
  const positions = new Map<string, CanvasPoint>();
  if (text === null) {
    return { positions, zoom: DEFAULT_ZOOM };
  }

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { positions, zoom: DEFAULT_ZOOM };
  }
  if (typeof raw !== 'object' || raw === null) {
    return { positions, zoom: DEFAULT_ZOOM };
  }

  const { nodes, zoom } = raw as { readonly nodes?: unknown; readonly zoom?: unknown };
  if (typeof nodes === 'object' && nodes !== null) {
    for (const [key, value] of Object.entries(nodes as Record<string, unknown>)) {
      if (typeof value !== 'object' || value === null) {
        continue;
      }
      const { x, y } = value as { readonly x?: unknown; readonly y?: unknown };
      if (typeof x === 'number' && Number.isFinite(x) && typeof y === 'number' && Number.isFinite(y)) {
        positions.set(key, { x, y });
      }
    }
  }

  return {
    positions,
    zoom: typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0 ? zoom : DEFAULT_ZOOM,
  };
};

/**
 * Writes a layout.
 *
 * Rounded to whole pixels and sorted by key, so moving one card does not
 * rewrite the file into a diff nobody can read — the same reason the export
 * layout and the zip writer are deterministic.
 *
 * @param layout - Positions by node key, and the zoom.
 * @returns File contents.
 */
export const serializeClusterLayout = (layout: ClusterLayout): string => {
  const nodes: Record<string, { readonly x: number; readonly y: number }> = {};
  for (const key of [...layout.positions.keys()].sort()) {
    const point = layout.positions.get(key);
    if (point !== undefined) {
      nodes[key] = { x: Math.round(point.x), y: Math.round(point.y) };
    }
  }
  const zoom = Math.round(layout.zoom * 1000) / 1000;
  return `${JSON.stringify({ version: 1, zoom, nodes }, null, 2)}\n`;
};

/**
 * Puts every node somewhere.
 *
 * A node the user has placed keeps its place, including after the deliverable
 * gains a material: the canvas is arranged by a person, and an automatic pass
 * that moved their cards would be the canvas arguing with them. Nodes nobody has
 * placed are laid out in columns, in the order the note mentions them — so the
 * first material is the topmost, and two canvases built from the same note look
 * the same.
 *
 * @param saved - Positions already chosen.
 * @param ownKeys - Keys of the nodes the workbench itself is: the board, and the
 *   output it names when it names one. They are stacked in the first column —
 *   the work on the left, what it holds on the right (`ADR-0132`).
 * @param materialKeys - Keys of the materials, in mention order.
 * @returns A position for every key.
 */
export const placeNodes = (
  saved: ReadonlyMap<string, CanvasPoint>,
  ownKeys: readonly string[],
  materialKeys: readonly string[],
): ReadonlyMap<string, CanvasPoint> => {
  const places = new Map<string, CanvasPoint>();

  ownKeys.forEach((key, index) => {
    places.set(key, saved.get(key) ?? { x: MARGIN, y: MARGIN + index * (CARD_HEIGHT + ROW_GAP) });
  });

  materialKeys.forEach((key, index) => {
    const column = Math.floor(index / ROWS_PER_COLUMN);
    const row = index % ROWS_PER_COLUMN;
    places.set(
      key,
      saved.get(key) ?? {
        x: MARGIN + (column + 1) * (CARD_WIDTH + COLUMN_GAP),
        y: MARGIN + row * (CARD_HEIGHT + ROW_GAP),
      },
    );
  });

  return places;
};

/** Where the nth lane starts, for the label above it. */
export const laneColumnX = (column: number): number =>
  MARGIN + (column + 1) * (CARD_WIDTH + COLUMN_GAP);

/**
 * Lays the cards out in one column per lane (`ADR-0285`).
 *
 * The document's own sections, in the order it writes them, with whatever has
 * not been filed into a section standing in the last column. Reading a
 * workbench by section is the question "what does each part of the text lean
 * on", which a grid of cards in index order cannot answer.
 *
 * The board and its output keep the first column, because the reading starts
 * there.
 *
 * @param ownKeys - The board and, when it has one, the output.
 * @param lanes - Material keys, one list per lane, in reading order.
 * @returns Where each card sits in this arrangement.
 */
export const placeLanes = (
  ownKeys: readonly string[],
  lanes: readonly (readonly string[])[],
): ReadonlyMap<string, CanvasPoint> => {
  const places = new Map<string, CanvasPoint>();
  ownKeys.forEach((key, index) => {
    places.set(key, { x: MARGIN, y: MARGIN + index * (CARD_HEIGHT + ROW_GAP) });
  });
  lanes.forEach((keys, column) => {
    keys.forEach((key, row) => {
      places.set(key, { x: laneColumnX(column), y: MARGIN + row * (CARD_HEIGHT + ROW_GAP) });
    });
  });
  return places;
};

/** The card's size on the canvas, for the edges and the layout alike. */
export const CLUSTER_CARD_SIZE = { width: CARD_WIDTH, height: CARD_HEIGHT } as const;
