import { WidgetType } from '@codemirror/view';

/** The deepest level the visual scale distinguishes. */
const MAX_HEADING_LEVEL = 6;
/** The source editor's tab width, kept in step with its mono face. */
const HEADING_PREFIX_TAB_SIZE = 4;

/**
 * Keeps a heading's hidden stars occupying the same visual slot as its source.
 *
 * The slot stays inside the content box and contributes the same width in
 * preview and source faces, even though one has visible stars and the other has
 * a blank replacement.
 *
 * @param level - Org heading depth from one.
 * @returns The class list shared by the blank widget and the source mark.
 */
export const headingPrefixClass = (level: number): string =>
  `cm-org-heading-prefix cm-org-heading-prefix-${Math.min(
    Math.max(Math.trunc(level), 1),
    MAX_HEADING_LEVEL,
  )}`;

/**
 * Counts the monospace cells occupied by an Org heading prefix.
 *
 * The prefix is punctuation drawn in the margin, but it must still have the
 * exact width of the source it replaces. Counting spaces and tabs as cells lets
 * the visible prefix and the blank widget use one width calculation. The root
 * sets one body-sized cell; tabs and repeated spaces are counted before the
 * measured cell value reaches every prefix.
 *
 * @param source - Exact source between the line start and the heading title.
 * @returns The number of monospace cells.
 */
export const headingPrefixCells = (source: string): number => {
  let cells = 0;
  for (const character of source) {
    if (character === '\t') {
      cells += HEADING_PREFIX_TAB_SIZE - (cells % HEADING_PREFIX_TAB_SIZE);
    } else {
      cells += 1;
    }
  }
  return Math.max(cells, 1);
};

/**
 * A width-preserving blank for an Org heading prefix.
 *
 * The widget contains no glyphs. Its width comes from the same class the visible
 * prefix uses, so the two faces share one geometry.
 */
export class HeadingPrefixWidget extends WidgetType {
  private readonly level: number;
  private readonly cells: number;

  /**
   * @param level - Org heading depth from one.
   * @param cells - Monospace cells occupied by the hidden source.
   */
  constructor(level: number, cells: number) {
    super();
    this.level = Math.min(Math.max(Math.trunc(level), 1), MAX_HEADING_LEVEL);
    this.cells = Math.max(Math.trunc(cells), 1);
  }

  /**
   * @param other - The prefix to compare with.
   * @returns `true` when both stand for the same heading depth.
   */
  override eq(other: HeadingPrefixWidget): boolean {
    return other.level === this.level && other.cells === this.cells;
  }

  /**
   * @returns The blank slot that keeps the title in place.
   */
  override toDOM(): HTMLElement {
    const slot = document.createElement('span');
    slot.className = headingPrefixClass(this.level);
    slot.dataset.orgHeadingPrefix = String(this.level);
    slot.dataset.orgHeadingPrefixFace = 'blank';
    slot.dataset.orgHeadingPrefixCells = String(this.cells);
    slot.style.setProperty('--org-heading-prefix-cells', String(this.cells));
    slot.setAttribute('aria-hidden', 'true');
    return slot;
  }

  /**
   * @returns `false`, so clicking the blank slot enters the heading line.
   */
  override ignoreEvent(): boolean {
    return false;
  }
}
