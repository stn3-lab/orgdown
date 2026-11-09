/**
 * Folding by heading (`F-OE-003`).
 *
 * Org's outline is the reason people fold: a heading hides its subtree, and the
 * document stays readable at a glance. CodeMirror does the folding, but *what*
 * folds is a question about Org, so the answer comes from this project's own
 * parsers rather than from a second grammar — the structural parser already
 * knows where every subtree ends (`parseOrgDocument`).
 *
 * The same gutter also exposes source-range folding. A heading marker hides its
 * subtree; a drawer or delimited block marker performs exactly the disclosure
 * action as the arrow beside its opener. The marker sits on the opener line so
 * the editor has one left edge for every foldable thing.
 */

import {
  codeFolding,
  foldEffect,
  foldedRanges,
  foldService,
  foldState,
  unfoldEffect,
} from '@codemirror/language';
import {
  RangeSet,
  RangeSetBuilder,
  type EditorState,
  type Extension,
} from '@codemirror/state';
import {
  GutterMarker,
  ViewPlugin,
  gutter,
  type EditorView,
  type ViewUpdate,
} from '@codemirror/view';
import { foldChip } from '../ui/fold-chip';
import { foldMarker } from '../ui/fold-marker';
import type { EditorMarginOptions } from './editor-margin';
import {
  dispatchInlineSourceExpansion,
  inlineSourceExpansion,
} from './inline-source-expansion';
import { structureOf } from './org-structure';

/**
 * Finds the first item whose line is at or after a target.
 *
 * The gutter asks this question once per visible line. A linear search over
 * every heading made cursor motion in a structured long note cost time
 * proportional to the complete document, once per row.
 *
 * @param items - Items sorted by {@link lineOf}.
 * @param target - Zero-based source line.
 * @param lineOf - Reads the line from an item.
 * @returns The first index whose line is not less than `target`.
 */
const lowerBoundByLine = <T>(
  items: readonly T[],
  target: number,
  lineOf: (item: T) => number,
): number => {
  let low = 0;
  let high = items.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (lineOf(items[middle] as T) < target) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
};

/**
 * Finds the subtree a heading folds.
 *
 * A heading with nothing under it folds nothing: there is no hidden text, and a
 * fold marker that does nothing is worse than none.
 *
 * @param state - Editor state.
 * @param lineStart - Start offset of the line being asked about.
 * @param lineEnd - End offset of that line.
 * @returns The range to hide, or `null` when the line is not a foldable
 *   heading.
 */
const foldOrg = (
  state: EditorState,
  lineStart: number,
  lineEnd: number,
): { readonly from: number; readonly to: number } | null => {
  const line = state.doc.lineAt(lineStart);
  const sourceLine = line.number - 1;
  const structure = structureOf(state);
  const headingIndex = lowerBoundByLine(
    structure.headings,
    sourceLine,
    (heading) => heading.line,
  );
  const heading = structure.headings[headingIndex];

  if (heading !== undefined && heading.line === sourceLine && heading.subtreeEnd > line.number) {
    const lastLine = state.doc.line(Math.min(heading.subtreeEnd, state.doc.lines));
    return lastLine.from > lineEnd ? { from: lineEnd, to: lastLine.to } : null;
  }

  return null;
};

/** One source range whose disclosure belongs in the left gutter. */
interface SourceFoldTarget {
  /** Start of the complete source range. */
  readonly from: number;
  /** End of the complete source range. */
  readonly to: number;
  /** Whether the source body is currently visible. */
  readonly expanded: boolean;
  /** The opener as written, used in the gutter's accessible label. */
  readonly sourceName: string;
}

/**
 * Reads the drawer or delimited block beginning on one source line.
 *
 * @param state - Editor state.
 * @param lineStart - Start offset of the line being asked about.
 * @returns The source range and its disclosure state, or `null`.
 */
const sourceFoldAt = (
  state: EditorState,
  lineStart: number,
): SourceFoldTarget | null => {
  const line = state.doc.lineAt(lineStart);
  const sourceLine = line.number - 1;
  const structure = structureOf(state);
  const index = lowerBoundByLine(
    structure.blocks,
    sourceLine,
    (block) => block.start,
  );
  const block = structure.blocks[index];
  if (
    block === undefined ||
    block.start !== sourceLine ||
    (block.kind !== 'block' && block.kind !== 'drawer')
  ) {
    return null;
  }
  const from = state.doc.line(block.start + 1).from;
  const to = state.doc.line(block.end + 1).to;
  const defaultExpanded = block.kind === 'block';
  return {
    from,
    to,
    expanded:
      state.field(inlineSourceExpansion).overrides.get(from) ?? defaultExpanded,
    sourceName: state.doc.line(block.start + 1).text.trim(),
  };
};

/**
 * Finds the CodeMirror fold that begins on one line.
 *
 * @param state - Editor state.
 * @param lineStart - Start offset of the line.
 * @param lineEnd - End offset of the line.
 * @returns The folded range, or `null`.
 */
const foldedRangeAt = (
  state: EditorState,
  lineStart: number,
  lineEnd: number,
): { readonly from: number; readonly to: number } | null => {
  let found: { readonly from: number; readonly to: number } | null = null;
  foldedRanges(state).between(lineStart, lineEnd, (from, to) => {
    found = { from, to };
    return false;
  });
  return found;
};

/** The gutter marker shared by heading and source-range folds. */
class OrgFoldMarker extends GutterMarker {
  private readonly open: boolean;
  private readonly kind: 'heading' | 'block';
  private readonly sourceName: string | undefined;
  private readonly line: string;
  private readonly gapBefore: boolean;

  /**
   * @param open - Whether the target can be folded.
   * @param kind - The kind of range the marker controls.
   * @param sourceName - The opener of a source range.
   * @param line - The source line the marker belongs to.
   * @param gapBefore - Whether the heading line received its fallback top gap.
   */
  constructor(
    open: boolean,
    kind: 'heading' | 'block',
    sourceName?: string,
    line = '',
    gapBefore = false,
  ) {
    super();
    this.open = open;
    this.kind = kind;
    this.sourceName = sourceName;
    this.line = line;
    this.gapBefore = gapBefore;
  }

  /**
   * @param other - Marker to compare with.
   * @returns Whether both markers draw the same control.
   */
  override eq(other: GutterMarker): boolean {
    return (
      other instanceof OrgFoldMarker &&
      other.open === this.open &&
      other.kind === this.kind &&
      other.sourceName === this.sourceName &&
      other.line === this.line &&
      other.gapBefore === this.gapBefore
    );
  }

  /**
   * @returns The visible chevron.
   */
  override toDOM(): HTMLElement {
    return foldMarker(this.open, this.kind, this.sourceName, this.line, this.gapBefore);
  }
}

const HEADING_CLOSED = new OrgFoldMarker(false, 'heading');

/**
 * Builds the gutter marks for the lines CodeMirror currently has on screen.
 *
 * @param view - Editor view.
 * @returns The marker set.
 */
const buildFoldMarkers = (view: EditorView) => {
  const builder = new RangeSetBuilder<GutterMarker>();
  const seen = new Set<number>();
  for (const line of view.viewportLineBlocks) {
    if (seen.has(line.from)) {
      continue;
    }
    seen.add(line.from);
    const sourceLine = view.state.doc.lineAt(line.from);
    const lineText = sourceLine.text;
    const gapBefore =
      sourceLine.number > 1 &&
      view.state.doc.line(sourceLine.number - 1).text.trim() !== '';
    const source = sourceFoldAt(view.state, line.from);
    if (source !== null) {
      builder.add(
        line.from,
        line.from,
        new OrgFoldMarker(
          source.expanded,
          'block',
          source.sourceName,
          lineText,
          gapBefore,
        ),
      );
      continue;
    }
    if (foldedRangeAt(view.state, line.from, line.to) !== null) {
      builder.add(
        line.from,
        line.from,
        new OrgFoldMarker(false, 'heading', undefined, lineText, gapBefore),
      );
    } else if (foldOrg(view.state, line.from, line.to) !== null) {
      builder.add(
        line.from,
        line.from,
        new OrgFoldMarker(true, 'heading', undefined, lineText, gapBefore),
      );
    }
  }
  return builder.finish();
};

/**
 * The editor's one fold gutter.
 *
 * It uses the same left edge for outline folding and source disclosure while
 * keeping their state models separate: headings use CodeMirror's fold state,
 * source ranges use {@link inlineSourceExpansion}.
 */
const orgFoldGutter = (): readonly Extension[] => {
  const markers = ViewPlugin.fromClass(
    class {
      markers: RangeSet<GutterMarker>;

      /**
       * @param view - Editor view being initialized.
       */
      constructor(view: EditorView) {
        this.markers = buildFoldMarkers(view);
      }

      /**
       * @param update - Transaction and viewport changes.
       */
      update(update: ViewUpdate) {
        if (
          update.docChanged ||
          update.viewportChanged ||
          update.startState.field(foldState, false) !==
            update.state.field(foldState, false) ||
          update.startState.field(inlineSourceExpansion) !==
            update.state.field(inlineSourceExpansion)
        ) {
          this.markers = buildFoldMarkers(update.view);
        }
      }
    },
  );

  return [
    markers,
    gutter({
      class: 'cm-foldGutter',
      markers: (view) => view.plugin(markers)?.markers ?? RangeSet.empty,
      initialSpacer: () => HEADING_CLOSED,
      domEventHandlers: {
        click: (view, line) => {
          const source = sourceFoldAt(view.state, line.from);
          if (source !== null) {
            dispatchInlineSourceExpansion(view, source.from, !source.expanded);
            return true;
          }
          const folded = foldedRangeAt(view.state, line.from, line.to);
          if (folded !== null) {
            view.dispatch({ effects: unfoldEffect.of(folded) });
            return true;
          }
          const range = foldOrg(view.state, line.from, line.to);
          if (range !== null) {
            view.dispatch({ effects: foldEffect.of(range) });
            return true;
          }
          return false;
        },
      },
    }),
  ];
};

/**
 * Folding as the editor uses it: what folds, and the marker that says so.
 *
 * The keys (`Cmd-Alt-[` and friends) come from CodeMirror's own fold keymap and
 * are added with the rest of the editor's keybindings, so all of them are
 * declared in one place.
 *
 * The marker is ours rather than CodeMirror's default (`ADR-0054`): the shape
 * everybody uses, quiet until the pointer is over the gutter, and kept visible
 * while a section is folded — a folded section is hiding text, and that is worth
 * saying.
 *
 * The marker lives in the editor's margin, and a surface without one asks for
 * no gutter (`ADR-0121`): folding still works from the keys, but the column that
 * would push the writing sideways is not drawn.
 *
 * @param options - Whether this surface draws its margin.
 * @returns The extensions.
 */
export const orgFolding = (options: EditorMarginOptions = {}): readonly Extension[] => [
  foldService.of(foldOrg),
  ...(options.gutters === false ? [] : orgFoldGutter()),
  codeFolding({ placeholderDOM: foldChip }),
];
