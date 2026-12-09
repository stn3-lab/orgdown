import {
  Decoration,
  EditorView,
  ViewPlugin,
  keymap,
  type DecorationSet,
  type ViewUpdate,
  type WidgetType,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, redo, undo } from '@codemirror/commands';
import { foldKeymap } from '@codemirror/language';
import {
  EditorSelection,
  Prec,
  Range,
  RangeSetBuilder,
  StateField,
  type EditorState,
  type Extension,
  type Text,
  type Transaction,
} from '@codemirror/state';
import {
  alignTable,
  blockPanelOf,
  continueList,
  inducedIncludeLevel,
  indentLines,
  linkAtOffset,
  moveLines,
  outdentLines,
  readTodoKeywords,
  resolveAnchor,
  tokenizeOrgLine,
  type LineRange,
  type OrgToken,
  type TodoKeywordSet,
} from '@orgdown/orgdown-core';
import { ORG_TOKEN_CLASSES } from '@/shared/components/org-token-classes';
import { classifyLink, type LinkAction } from '@/shared/lib/org/classify-link';
import { slugOfName, type ResolveNoteName } from '@/shared/lib/org/note-names';
import { linkEvidenceKey } from '@/shared/lib/dom/evidence-hover';
import type { EditorMode } from '@/shared/lib/settings/preferences';
import { lineRangeOfSelection } from '@/shared/lib/text/selection-line-range';
import { LinkLabelWidget } from '../ui/link-label-widget';
import { BulletWidget } from '../ui/bullet-widget';
import { ValueWidget } from '../ui/value-widget';
import { PropertiesWidget } from '../ui/properties-widget';
import { InformationWidget, SourceToggleWidget } from '../ui/information-widget';
import { ReferencePointWidget } from '../ui/reference-point-widget';
import {
  headingPrefixClass,
  headingPrefixCells,
  HeadingPrefixWidget,
} from '../ui/heading-prefix-widget';
import {
  ORG_HEADING_EM,
  ORG_HEADING_GAP_AFTER_EM,
  ORG_HEADING_GAP_BEFORE_EM,
  ORG_HEADING_LEADING,
  ORG_HEADING_LEVELS,
  ORG_HEADING_WEIGHT,
} from '@/shared/components/org-heading';
import { TableWidget } from '../ui/table-widget';
import { MediaWidget } from '../ui/media-widget';
import { OrgCheckboxWidget } from '../ui/checkbox-widget';
import { orgCodeHighlighting } from './code-highlight';
import { orgFolding } from './folding';
import { orgBlockDrag } from './block-drag';
import type { EditorMarginOptions } from './editor-margin';
import { EmbedWidget } from '../ui/embed-widget';
import { IncludeWidget } from '../ui/include-widget';
import { changeTouchesRanges, mapSourceRange } from './change-ranges';
import { adjacentCoveredRange } from './block-navigation';
import {
  orgStructure,
  previewBlocksFromStructure,
  structureOf,
} from './org-structure';
import {
  headingLevelOf,
  hiddenSpans,
  previewSpans,
  referenceOf,
  type PreviewBlock,
  type PreviewSpan,
} from './live-preview';
import type { WidgetHost } from './widget-host';
import { BODY_LINE_PADDING_EM, stableLineHeight } from './stable-line-height';
import { inlineSourceExpansion } from './inline-source-expansion';

export {
  dispatchInlineSourceExpansion,
  inlineSourceExpansion,
  type InlineSourceExpansion,
} from './inline-source-expansion';

/** Callbacks the editor needs, read through a ref so they never go stale. */
export interface OrgEditorCallbacks {
  readonly onSave: () => void;
  readonly onCancel: () => void;
  /**
   * Opens a link the user asked for with a modifier-click.
   *
   * Optional: the editor then does nothing special and the click just moves the
   * caret, which is the right behaviour when nobody is listening.
   */
  readonly onOpenLink?: (action: LinkAction) => void;
  /**
   * Offers a key to the caller before the editor acts on it.
   *
   * A menu drawn over the editor needs Enter and the arrow keys while it is
   * open, and it has to get them *before* Enter splits the line. Returning
   * `true` means the caller handled the key.
   */
  readonly onMenuKey?: (key: string) => boolean;
  /**
   * The note this editor is writing (`F-CI-003` US-CI-003.4, `ADR-0111`).
   *
   * The block drag asks for it so that dropping a block on *this* note's own tab
   * is not a move: the note picker offers every note but the one being written,
   * and the gesture says the same thing.
   */
  readonly noteSlug?: string;
  /**
   * Which note a name written in a link points at (`ADR-0153`).
   *
   * Read at the moment a click is handled rather than captured: the notes arrive
   * after the view is built, and `[[读书笔记]]` has to follow the same rule the
   * reading surface follows whenever it is clicked.
   */
  readonly resolveName?: ResolveNoteName;
  /**
   * Carries a block to another note, when one is dropped on its tab.
   *
   * The range is the one the hand lifted rather than the one the caret is in, so
   * this cannot move the wrong paragraph when the focus has moved on.
   */
  readonly onMoveBlockToNote?: (note: string, range: LineRange) => void;
}

/** The one directive that changes the task vocabulary for the whole file. */
const TODO_DECLARATION = /^\s*#\+TODO:/iu;

/**
 * Whether a transaction edited text that can change the TODO vocabulary.
 *
 * A declaration affects every line, but its source is one line. Comparing a
 * one-line context around each change both state sides catches an edited value,
 * an inserted declaration and two lines joined into one. Ordinary prose then
 * keeps the existing set instead of rescanning the file.
 *
 * @param transaction - Document transaction.
 * @returns `true` when the declaration may have changed.
 */
const mayChangeTodoKeywords = (transaction: Transaction): boolean => {
  const around = (state: EditorState, from: number, to: number): boolean => {
    const length = state.doc.length;
    const first = Math.max(
      1,
      state.doc.lineAt(Math.max(0, Math.min(length, from))).number - 1,
    );
    const last = Math.min(
      state.doc.lines,
      state.doc.lineAt(Math.max(0, Math.min(length, to))).number + 1,
    );
    for (let line = first; line <= last; line += 1) {
      if (TODO_DECLARATION.test(state.doc.line(line).text)) {
        return true;
      }
    }
    return false;
  };

  let changed = false;
  transaction.changes.iterChanges((fromA, toA, fromB, toB) => {
    if (changed) {
      return;
    }
    changed =
      around(transaction.startState, fromA, toA) ||
      around(transaction.state, fromB, toB);
  });
  return changed;
};

/**
 * The document's own `#+TODO:` declaration, kept for the whole document.
 *
 * A file that declares its keywords means them everywhere in that file. Reading
 * them from the visible slice alone would paint a custom keyword as prose as
 * soon as the declaration scrolled out of view (`ADR-0024`), and reading them
 * on every keystroke would cost a pass over the file each time; a state field
 * pays for the read once per change and remembers it in between.
 */
const todoKeywords = StateField.define<TodoKeywordSet>({
  create: (state) => readTodoKeywords(state.doc.toString()),
  update: (value, transaction) =>
    transaction.docChanged && mayChangeTodoKeywords(transaction)
      ? readTodoKeywords(transaction.state.doc.toString())
      : value,
});

/** A file-level directive, which is metadata rather than document prose. */
const DOCUMENT_DIRECTIVE = /^\s*#\+[A-Za-z0-9_-]+:/u;

/** A decoration and where it goes, before the sets are built. */
interface PositionedDecoration {
  readonly from: number;
  readonly to: number;
  readonly decoration: Decoration;
}

/** A positioned decoration with a tie-break for decorations on one element. */
interface PendingDecoration extends PositionedDecoration {
  /**
   * Ordering weight for decorations that start at the same offset.
   *
   * Position and start side come first because the builder requires them.
   * Rank then keeps replacements and points tied to the syntax they belong to
   * without changing that required order.
   */
  readonly rank: number;
}

/** One half-open interval in document coordinates. */
interface SourceRange {
  readonly from: number;
  readonly to: number;
}

/**
 * Merges overlapping ranges while preserving source order.
 *
 * Folded blocks can nest in unusual Org, but every query below only needs to
 * know whether a visible line belongs to any covered region. Keeping the
 * returned ranges disjoint makes that a binary-search question instead of a
 * scan over every folded block in the complete document.
 *
 * @param ranges - Source ranges.
 * @returns Disjoint ranges sorted by their start.
 */
const mergeSourceRanges = (ranges: readonly SourceRange[]): readonly SourceRange[] => {
  if (ranges.length < 2) {
    return ranges;
  }
  const sorted = [...ranges].sort((left, right) => left.from - right.from || left.to - right.to);
  const merged: SourceRange[] = [];
  for (const range of sorted) {
    const previous = merged.at(-1);
    if (previous !== undefined && range.from <= previous.to) {
      if (range.to > previous.to) {
        merged[merged.length - 1] = { from: previous.from, to: range.to };
      }
      continue;
    }
    merged.push(range);
  }
  return merged;
};

/**
 * Whether one interval overlaps any member of a disjoint sorted range set.
 *
 * @param ranges - Disjoint ranges sorted by both start and end.
 * @param from - Start of the question.
 * @param to - End of the question.
 * @returns `true` when at least one range overlaps.
 */
const rangeOverlapsAny = (
  ranges: readonly SourceRange[],
  from: number,
  to: number,
): boolean => {
  let low = 0;
  let high = ranges.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if ((ranges[middle] as SourceRange).from <= to) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  const candidate = ranges[low - 1];
  return candidate !== undefined && candidate.to >= from;
};

/**
 * The order `RangeSetBuilder` requires.
 *
 * Position comes first, then the decoration's start side. The end and rank
 * break ties without violating that contract.
 *
 * @param left - First decoration.
 * @param right - Second decoration.
 * @returns A comparator result.
 */
const byDecorationPosition = (
  left: PositionedDecoration,
  right: PositionedDecoration,
): number =>
  left.from - right.from ||
  left.decoration.startSide - right.decoration.startSide ||
  left.to - right.to;

/**
 * The single replacement that draws one piece of syntax.
 *
 * A range is either source or drawing, never both. CodeMirror swaps the
 * replacement when the caret enters or leaves the element, using its own
 * selection and coordinate model.
 *
 * @param span - What live preview decided about one piece of a line.
 * @param at - Where it starts in the document, which a checkbox needs so it can
 *   find its line again after edits above it.
 * @param line - Zero-based editor line holding the span.
 * @param drawing - The host and drawing settings.
 * @param evidenceKey - Identity shared with the evidence card, for a link.
 * @returns The replacement for a hidden span, or `null` when the source stays.
 */
const livePreviewReplacement = (
  span: PreviewSpan,
  at: number,
  line: number,
  drawing: EditorDrawing,
  evidenceKey: string | null = null,
  source: string = '',
): Decoration | null => {
  const replace = (widget?: WidgetType): Decoration =>
    Decoration.replace(widget === undefined ? {} : { widget });

  switch (span.kind) {
    case 'embed':
      /*
       * One card, two hosts: the same component the reading surface portals in
       * (`F-OE-006`, `ADR-0095`). A second card drawn here would be a second
       * answer to when a video loads.
       */
      return replace(new EmbedWidget(span.embed, drawing.host));
    case 'hide':
      if (span.headingLevel !== undefined) {
        return replace(
          new HeadingPrefixWidget(
            span.headingLevel,
            headingPrefixCells(source),
          ),
        );
      }
      return replace();
    case 'label':
      return replace(
        new LinkLabelWidget(
          span.label,
          span.isExternal,
          span.reference,
          line,
          evidenceKey,
        ),
      );
    case 'media':
      /*
       * With no renderer to draw an attachment, a name is what is left: an
       * empty span would be a link the user can no longer see, and hiding it
       * would be the editor losing their attachment.
       */
      return replace(
        drawing.canDrawAttachments
          ? new MediaWidget(span.path, span.label, drawing.host)
          : new LinkLabelWidget(
              span.label ?? span.path,
              false,
              null,
              line,
            ),
      );
    case 'checkbox':
      return replace(new OrgCheckboxWidget(at, span.state));
    case 'bullet':
      // The marker the reading surface already draws as a bullet (`ADR-0053`).
      return replace(new BulletWidget());
    case 'value':
      /*
       * A value's shape is drawn by the same map the reading surface's chips
       * come from, so a spoken moment cannot be one colour here and another
       * there (`ADR-0257`).
       */
      return replace(new ValueWidget(span.text, span.className));
    case 'reference-point':
      /*
       * Footnote points are collected separately by the view pass. This branch
       * keeps the span union exhaustive for future callers.
       */
      return null;
  }
};

/** What one pass over the visible lines produces. */
interface DecorationSets {
  /** Everything drawn. */
  readonly decorations: DecorationSet;
  /**
   * The ranges the caret should skip over.
   *
   * Only the hidden ones: a caret that could sit inside a hidden marker would
   * let someone type into characters they cannot see.
   */
  readonly atomic: DecorationSet;
}

/**
 * Turns the document into decorations.
 *
 * Only the visible ranges are parsed, expanded to whole lines so a token is
 * never half-read at a viewport edge. The PRD targets ten-thousand-block
 * documents, and re-tokenising the whole file on every keystroke would not get
 * there.
 *
 * @param view - Editor view.
 * @param mode - How the text is shown.
 * @returns The decorations and the ranges to skip.
 */
/** What the drawing mode needs from its host (`ADR-0045`, `ADR-0047`). */
export interface EditorDrawing {
  /**
   * Where a widget hands the element it cannot fill in itself.
   *
   * The editor draws the React content: a widget is a bare DOM node outside
   * React's tree, and the components that draw a table or an attachment need
   * the providers they were written against.
   */
  readonly host: WidgetHost;
  /**
   * Whether the host can draw an attachment, or only say its name.
   *
   * A table is ours either way; a screenshot belongs to the layer that can read
   * the workspace, so a host without one still shows something readable.
   */
  readonly canDrawAttachments: boolean;
  /**
   * Which note a name written in a link points at (`ADR-0153`).
   *
   * A function read through the caller's own ref, not a map captured here: the
   * notes arrive after the view is built, and the resolution has to be the one in
   * force when a label is drawn. Omitted means the name's own slug, which is what
   * this application writes for a document it knows.
   */
  readonly resolveName?: ResolveNoteName;
  /**
   * Whether the values a line carries are drawn as shapes (`ADR-0257`).
   *
   * A workspace setting, and off by default: `TODO`, `[#A]`, `:tag:` and a stamp
   * are information rather than punctuation, so the mode that redraws them is
   * the mode the writer asked for. When it is on, the source still comes back
   * the moment the caret enters the element.
   */
  readonly drawValues?: boolean;
  /** Whether metadata and source ranges use inline source disclosures. */
  readonly drawMetadata?: boolean;
  /**
   * Labels rendered lines with their zero-based source line.
   *
   * Journal entries use this to preserve the sentence under the reader while
   * CodeMirror revises the height estimates of a long entry.
   */
  readonly anchorSourceLines?: boolean;
  /**
   * Opens or closes one inline source range in the document.
   *
   * The source itself stays in CodeMirror. The callback only records the
   * disclosure state and moves the native selection into the range.
   */
  readonly setInformationExpanded?: (
    from: number,
    expanded: boolean,
  ) => void;
  /**
   * Moves the native selection just outside an inline source range.
   */
  readonly leaveInformation?: (from: number, to: number, direction: -1 | 1) => void;
}

/** How many recently drawn lines keep their tokenization between caret moves. */
const LINE_TOKEN_CACHE_LIMIT = 1024;

/** The offsets of one line in an immutable document snapshot. */
interface CachedLineBounds {
  readonly from: number;
  readonly to: number;
}

/**
 * Line offsets keyed by document and zero-based line number.
 *
 * Block decoration rebuilds ask for the same block and source lines many times
 * while the document is unchanged. `Text.line()` is logarithmic, but the
 * repeated calls were still visible in the profile on a structured 23k-line
 * note. The cache follows the immutable `Text` snapshot, so an edit naturally
 * starts a new one.
 */
const lineBoundsCache = new WeakMap<Text, Array<CachedLineBounds | undefined>>();

/**
 * Source strings for block projections that are reused across caret moves.
 *
 * The preview projection is stable while the document is, so a block widget's
 * source text is stable too. Slicing every metadata block again on each
 * selection transaction was visible in the profile as `sliceString`.
 */
const blockSourceCache = new WeakMap<PreviewBlock, string>();

/**
 * Whole-document source reused by include widgets in one immutable snapshot.
 *
 * An include asks the inducing level helper for the complete source. With many
 * includes that would otherwise copy the same large document over and over
 * while the block decorations are being built.
 */
const documentSourceCache = new WeakMap<Text, string>();

/**
 * Reads a line's source bounds from the per-document cache.
 *
 * @param doc - Immutable document whose line is being asked about.
 * @param line - Zero-based line number.
 * @returns The line's start and end offsets.
 */
const lineBoundsOf = (doc: Text, line: number): CachedLineBounds => {
  let lines = lineBoundsCache.get(doc);
  if (lines === undefined) {
    lines = [];
    lineBoundsCache.set(doc, lines);
  }
  const cached = lines[line];
  if (cached !== undefined) {
    return cached;
  }
  const value = doc.line(line + 1);
  const bounds = { from: value.from, to: value.to };
  lines[line] = bounds;
  return bounds;
};

/**
 * Reads a preview block's source, reusing the slice while its projection lives.
 *
 * @param state - State whose document owns the block.
 * @param block - Preview block from the structural projection.
 * @returns The exact source inside the block.
 */
const sourceOfBlock = (state: EditorState, block: PreviewBlock): string => {
  const cached = blockSourceCache.get(block);
  if (cached !== undefined) {
    return cached;
  }
  const source = state.doc.sliceString(block.from, block.to);
  blockSourceCache.set(block, source);
  return source;
};

/**
 * Reads a document's source once per immutable text snapshot.
 *
 * @param doc - Document whose text is needed.
 * @returns The complete source.
 */
const sourceOfDocument = (doc: Text): string => {
  const cached = documentSourceCache.get(doc);
  if (cached !== undefined) {
    return cached;
  }
  const source = doc.toString();
  documentSourceCache.set(doc, source);
  return source;
};

/**
 * Reads a line's tokens from a small least-recently-used cache.
 *
 * A caret move changes which spans are revealed, not what syntax each visible
 * line contains. Re-tokenizing every visible line once for preview and once for
 * syntax marks made a held arrow key spend most of its JavaScript time in the
 * same regular expressions. The cache is cleared by the owning plugin whenever
 * the document changes, because keywords and link names can change with it.
 *
 * @param cache - Cache owned by one editor view.
 * @param line - Source line without its terminator.
 * @param keywords - The document's TODO vocabulary.
 * @returns Tokens in source order.
 */
const cachedLineTokens = (
  cache: Map<string, readonly OrgToken[]>,
  line: string,
  keywords: TodoKeywordSet,
): readonly OrgToken[] => {
  const cached = cache.get(line);
  if (cached !== undefined) {
    // Refresh insertion order so scrolling around one area does not evict it.
    cache.delete(line);
    cache.set(line, cached);
    return cached;
  }

  const tokens = tokenizeOrgLine(line, keywords);
  cache.set(line, tokens);
  if (cache.size > LINE_TOKEN_CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) {
      cache.delete(oldest);
    }
  }
  return tokens;
};

/**
 * Finds the heading whose section owns one zero-based line.
 *
 * The nearest heading at or above the line is the active section: Org's next
 * heading of any depth closes the previous one. Binary search keeps this cheap
 * when a viewport passes over a long document.
 *
 * @param headings - Structural headings in source order.
 * @param line - Zero-based source line.
 * @returns The active heading level, or `0` before the first heading.
 */
const sectionLevelAtLine = (
  headings: readonly { readonly line: number; readonly level: number }[],
  line: number,
): number => {
  let low = 0;
  let high = headings.length - 1;
  let found = -1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const heading = headings[middle];
    if (heading === undefined) {
      break;
    }
    if (heading.line <= line) {
      found = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return found === -1 ? 0 : (headings[found]?.level ?? 0);
};

/**
 * The line class that carries one section's horizontal step.
 *
 * The step itself is a document-root CSS variable, so changing the setting
 * updates every mounted editor without rebuilding its decorations.
 *
 * @param level - Active Org section level.
 * @returns A class name, or an empty string before the first heading.
 */
const sectionIndentClass = (level: number): string =>
  level <= 0 ? '' : `cm-org-section-level-${Math.min(level, 6)}`;

const buildDecorations = (
  view: EditorView,
  mode: EditorMode,
  drawing: EditorDrawing,
  covered: readonly { readonly from: number; readonly to: number }[],
  activeBlocks: readonly { readonly from: number; readonly to: number }[],
  skippedBlocks: readonly { readonly from: number; readonly to: number }[],
  tokenCache: Map<string, readonly OrgToken[]>,
): DecorationSets => {
  const keywords = view.state.field(todoKeywords);
  /*
   * A CodeMirror selection survives blur. A stream can mount many editors
   * without asking for the keyboard, so an inactive view's initial caret must
   * not reveal the syntax under it. Only a view that owns the keyboard has an
   * editing selection.
   */
  const selection = view.hasFocus
    ? view.state.selection.ranges.map((range) => ({
        from: range.from,
        to: range.to,
      }))
    : [];
  const marks: PendingDecoration[] = [];
  const replacements: PendingDecoration[] = [];
  const atomicReplacements: PendingDecoration[] = [];
  const lines: PendingDecoration[] = [];
  const points: PendingDecoration[] = [];
  /*
   * A bare `[[name]]` is a note of that name, unless this document's own
   * `#+NAME:` block claimed it (`ADR-0018`, `ADR-0151`). The names are part of
   * the one structural reading, so a caret move never rescans the document to
   * answer a question the editor already knows.
   */
  const structure = structureOf(view.state);
  const namesOfDocument = structure.namedBlocks;

  for (const { from, to } of view.visibleRanges) {
    const start = view.state.doc.lineAt(from).from;
    const end = view.state.doc.lineAt(to).to;
    const text = view.state.doc.sliceString(start, end);

    let lineFrom = start;
    let lineNumber = view.state.doc.lineAt(start).number - 1;
    let activeSectionLevel = sectionLevelAtLine(structure.headings, lineNumber);
    for (const line of text.split('\n')) {
      const lineEnd = lineFrom + line.length;
      /*
       * Covered ranges are block-aligned, so a covered line contributes no
       * syntax marks and no preview spans at all. Asking once per line also
       * prevents a folded block elsewhere in the document from turning every
       * token in the viewport into a linear range scan.
       */
      if (rangeOverlapsAny(covered, lineFrom, lineEnd)) {
        lineFrom = lineEnd + 1;
        lineNumber += 1;
        continue;
      }
      const tokens = cachedLineTokens(tokenCache, line, keywords);
      if (drawing.anchorSourceLines === true) {
        lines.push({
          from: lineFrom,
          to: lineFrom,
          decoration: Decoration.line({
            attributes: {
              'data-org-source-line': String(lineNumber),
            },
          }),
          rank: 0,
        });
      }
      for (const token of tokens) {
        const absolute = { from: lineFrom + token.start, to: lineFrom + token.end };
        marks.push({
          ...absolute,
          decoration: Decoration.mark({ class: ORG_TOKEN_CLASSES[token.kind] }),
          rank: 2,
        });
      }

      const level = headingLevelOf(line, keywords);
      if (level !== null) {
        activeSectionLevel = level;
      }
      /*
       * A heading's title is already moved by its authored prefix slot.
       * Adding section padding to the heading would count the same hierarchy
       * twice. Body lines have no prefix of their own, so they carry the
       * section class and begin where that heading's title begins.
       */
      const indentClass =
        level === null ? sectionIndentClass(activeSectionLevel) : '';
      if (mode !== 'source') {
        if (level !== null) {
          /*
           * Org authors already express section rhythm with blank lines. The
           * editor supplies a small fallback gap only where the source does
           * not have one, so an authored blank line is not doubled by CSS
           * (`ADR-0334`).
           */
          const document = view.state.doc;
          const blankBefore =
            lineNumber > 0 && document.line(lineNumber).text.trim() === '';
          const nextLine =
            lineNumber + 1 < document.lines
              ? document.line(lineNumber + 2).text.trim()
              : '';
          const blankAfter = nextLine === '';
          /*
           * A drawer immediately below a heading belongs to that heading. It
           * is not the body gap the fallback heading rhythm is meant to make.
           */
          const drawerAfterHeading = /^:([A-Za-z0-9_-]+):$/u.test(nextLine);
          const rhythm = [
            blankBefore || lineNumber === 0 ? '' : 'cm-org-heading-gap-before',
            blankAfter || drawerAfterHeading || lineNumber + 1 >= document.lines
              ? ''
              : 'cm-org-heading-gap-after',
          ]
            .filter(Boolean)
            .join(' ');
          lines.push({
            from: lineFrom,
            to: lineFrom,
            decoration: Decoration.line({
              class: [
                'cm-org-heading',
                `cm-org-heading-${Math.min(level, ORG_HEADING_LEVELS)}`,
                rhythm,
              ]
                .filter(Boolean)
                .join(' '),
            }),
            rank: 0,
          });
        }
        if (DOCUMENT_DIRECTIVE.test(line)) {
          lines.push({
            from: lineFrom,
            to: lineFrom,
            decoration: Decoration.line({
              class: ['cm-org-directive', indentClass].filter(Boolean).join(' '),
            }),
            rank: 0,
          });
        }

        /*
         * Live preview gives each element its own reveal boundary. Line preview
         * makes the caret's line one element instead, which is the Typora-like
         * trade recorded in `ADR-0295`: the whole line is source while the caret
         * is on it, and every line beside it stays drawn.
         *
         * The comparison has to happen in one coordinate space. Spans are
         * measured from the start of their line and the selection is measured
         * from the start of the document, so the selection is moved onto the
         * line before the two are compared — a range that ends before the line
         * goes negative, which is exactly what "not in this line" means.
         */
        const lineIsActive =
          rangeOverlapsAny(activeBlocks, lineFrom, lineEnd) ||
          selection.some((range) => range.from <= lineEnd && range.to >= lineFrom);
        const selectionOnLine =
          mode === 'line' && lineIsActive
            ? [{ from: 0, to: line.length }]
            : selection.map((range) => ({
                from: range.from - lineFrom,
                to: range.to - lineFrom,
              }));
        const spans = previewSpans(
          line,
          keywords,
          line.includes('[[') ? namesOfDocument : undefined,
          drawing.resolveName ?? slugOfName,
          drawing.drawValues === true,
          undefined,
          tokens,
        );
        let referencePointIndex = 0;
        const linkOccurrences = new Map<string, number>();
        const labelEvidenceKeys = new Map<number, string>();
        for (const span of spans) {
          if (span.kind === 'label' && span.reference !== null) {
            const occurrence = linkOccurrences.get(span.reference) ?? 0;
            labelEvidenceKeys.set(
              span.from,
              linkEvidenceKey(lineNumber, span.reference, occurrence),
            );
            linkOccurrences.set(span.reference, occurrence + 1);
          }
          if (span.kind !== 'reference-point') {
            continue;
          }
          points.push({
            from: lineFrom + span.from,
            to: lineFrom + span.to,
            decoration: Decoration.widget({
              side: 1,
              widget: new ReferencePointWidget(lineNumber, referencePointIndex),
            }),
            /*
             * A point is zero-width and belongs after any replacement ending at
             * the same offset. The final ordering below uses this rank together
             * with `to`, so it cannot overtake a decoration that owns the
             * citation characters themselves.
             */
            rank: 3,
          });
          referencePointIndex += 1;
        }
        const hidden = new Set(
          hiddenSpans(
            spans.filter((span) => span.kind !== 'reference-point'),
            selectionOnLine,
          ),
        );
        const headingPrefix = spans.find(
          (span) => span.kind === 'hide' && span.headingLevel !== undefined,
        );
        if (
          headingPrefix !== undefined &&
          headingPrefix.kind === 'hide' &&
          headingPrefix.headingLevel !== undefined &&
          !hidden.has(headingPrefix)
        ) {
          const prefixCells = headingPrefixCells(
            line.slice(headingPrefix.from, headingPrefix.to),
          );
          marks.push({
            from: lineFrom + headingPrefix.from,
            to: lineFrom + headingPrefix.to,
            decoration: Decoration.mark({
              class: headingPrefixClass(headingPrefix.headingLevel),
              attributes: {
                'data-org-heading-prefix': String(headingPrefix.headingLevel),
                'data-org-heading-prefix-face': 'source',
                'data-org-heading-prefix-cells': String(prefixCells),
                style: `--org-heading-prefix-cells: ${String(prefixCells)}`,
              },
            }),
            rank: 2,
          });
        }
        for (const span of spans) {
          if (span.kind === 'reference-point') {
            continue;
          }
          if (!hidden.has(span)) {
            continue;
          }
          const replacement = livePreviewReplacement(
            span,
            lineFrom + span.from,
            lineNumber,
            drawing,
            labelEvidenceKeys.get(span.from) ?? null,
            line.slice(span.from, span.to),
          );
          if (replacement !== null) {
            const hiddenRange: PendingDecoration = {
              from: lineFrom + span.from,
              to: lineFrom + span.to,
              decoration: replacement,
              rank: 1,
            };
            replacements.push(hiddenRange);
            atomicReplacements.push(hiddenRange);
          }
        }

      }
      if (mode === 'source' && level === null && indentClass !== '') {
        lines.push({
          from: lineFrom,
          to: lineFrom,
          decoration: Decoration.line({ class: indentClass }),
          rank: 0,
        });
      } else if (
        mode !== 'source' &&
        level === null &&
        !DOCUMENT_DIRECTIVE.test(line) &&
        indentClass !== ''
      ) {
        lines.push({
          from: lineFrom,
          to: lineFrom,
          decoration: Decoration.line({ class: indentClass }),
          rank: 0,
        });
      }
      lineFrom = lineEnd + 1;
      lineNumber += 1;
    }
  }

  /*
   * CodeMirror's RangeSetBuilder requires ranges in ascending `from` and
   * `startSide` order. A widget point is zero-width, so the comparator falls
   * through to its end and rank when the required positions tie; that keeps the
   * point attached to the syntax it belongs to without violating the contract.
   */
  const ordered = [...lines, ...replacements, ...marks, ...points].sort(
    (left, right) => byDecorationPosition(left, right) || left.rank - right.rank,
  );
  const builder = new RangeSetBuilder<Decoration>();
  for (const entry of ordered) {
    builder.add(entry.from, entry.to, entry.decoration);
  }

  const atomicBuilder = new RangeSetBuilder<Decoration>();
  const skipped = skippedBlocks.map((range): PendingDecoration => ({
    ...range,
    decoration: Decoration.mark({}),
    rank: 1,
  }));
  for (const entry of [...atomicReplacements, ...skipped].sort(byDecorationPosition)) {
    atomicBuilder.add(entry.from, entry.to, entry.decoration);
  }

  return { decorations: builder.finish(), atomic: atomicBuilder.finish() };
};

/**
 * Walks into a drawn block when the caret reaches its edge.
 *
 * A drawn block's source is folded behind its preview, so CodeMirror's ordinary
 * vertical motion can step over it. That is not what someone pressing Down
 * means. This puts the caret at the block's near edge instead, which reveals
 * the same source nodes — the same click-to-edit path, reachable from the
 * keyboard (`ADR-0047`).
 *
 * @param view - Editor view.
 * @param field - The field holding the block decorations.
 * @param direction - `1` to move down, `-1` to move up.
 * @returns `true` when the caret was moved into a block.
 */
const enterBlock = (
  view: EditorView,
  field: StateField<BlockDrawing>,
  direction: 1 | -1,
): boolean => {
  const selection = view.state.selection.main;
  if (!selection.empty) {
    return false;
  }

  const line = view.state.doc.lineAt(selection.head);
  const covered = view.state.field(field).covered;
  /*
   * A drawn block can have blank lines around it. CodeMirror's vertical motion
   * treats those as part of the widget's height and can land on the blank line
   * on the *other* side, skipping the block entirely. Whitespace is the only gap
   * we may cross: a blank line carries no content to lose, while a prose line
   * must remain a stop.
   */
  const adjacent = adjacentCoveredRange(view.state.doc, line, covered, direction);
  const target = adjacent === null ? null : direction === 1 ? adjacent.from : adjacent.to;

  if (target === null) {
    return false;
  }
  view.dispatch({
    selection: EditorSelection.create([
      EditorSelection.cursor(
        target,
        target < selection.head ? 1 : -1,
        undefined,
        goalColumnOf(view, selection),
      ),
    ]),
  });
  return true;
};

/**
 * Org syntax as it is written, or as it reads.
 *
 * @param mode - How the text is shown.
 * @returns The extension to install.
 */
/**
 * The blocks a document draws as one thing, as a decoration set.
 *
 * A block stands for a run of lines and changes the height of the document, so
 * CodeMirror requires block decorations to come from the state rather than from
 * a view plugin. That is why this is not part of the plugin below: the two are
 * separate by rule, not by taste.
 *
 * @param state - The editor state to read.
 * @param mode - How the text is shown.
 * @param drawing - Where a widget's element gets drawn.
 * @returns The previews and source folds, in document order.
 */
interface BlockDrawing {
  /** Preview widgets and folded source lines, kept together in one set. */
  readonly decorations: DecorationSet;
  /**
   * Blocks whose source is on screen because the caret is inside them.
   *
   * Line preview reveals a whole block, not only the line holding the caret:
   * showing one row of a table as source beside rendered rows would be neither
   * reading nor editing. The inline pass reads these ranges so syntax inside
   * the other rows comes back too.
   */
  readonly active: readonly { readonly from: number; readonly to: number }[];
  /**
   * Ranges whose source face is folded behind a preview.
   *
   * The per-line pass leaves these alone while the preview is visible. They
   * are also the ranges arrow keys use to step into a drawn block.
   */
  readonly covered: readonly { readonly from: number; readonly to: number }[];
  /**
   * Folded ranges the caret should skip during ordinary cursor motion.
   */
  readonly skipped: readonly { readonly from: number; readonly to: number }[];
  /**
   * Blocks whose drawing depends on the selection.
   *
   * Most caret moves stay within prose and do not intersect any of these. The
   * field therefore compares which blocks the old and new selections touch
   * before rebuilding the whole document's block decoration set.
   */
  readonly selectionTargets: readonly {
    readonly from: number;
    readonly to: number;
  }[];
  /** Preview blocks parallel to {@link parts}, or `null` after a text edit. */
  readonly blocks: readonly PreviewBlock[] | null;
  /** Reusable decorations for each preview block, in projection order. */
  readonly parts: readonly BlockPart[] | null;
  /** The face key used for each corresponding part. */
  readonly variants: readonly string[] | null;
  /** Selection-target indexes currently touched, for incremental updates. */
  readonly selectionTouched: readonly number[];
  /** The selection targets currently touched, represented by their indexes. */
  readonly selectionStamp: string;
}

/**
 * Finds the selection-sensitive blocks a selection currently touches.
 *
 * Targets are disjoint and sorted. Since that also sorts their ends, the first
 * target that can overlap starts at the first end not before this selection.
 * Only the few touched targets are then visited.
 *
 * @param selection - Current editor selection.
 * @param targets - Block ranges whose decoration depends on the selection.
 * @returns Sorted indexes of the touched targets.
 */
const selectionTargetIndexesOf = (
  selection: EditorState['selection'],
  targets: BlockDrawing['selectionTargets'],
): readonly number[] => {
  if (targets.length === 0) {
    return [];
  }

  const touched = new Set<number>();
  for (const range of selection.ranges) {
    let low = 0;
    let high = targets.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if ((targets[middle] as SourceRange).to < range.from) {
        low = middle + 1;
      } else {
        high = middle;
      }
    }
    for (let index = low; index < targets.length; index += 1) {
      const target = targets[index] as SourceRange;
      if (target.from > range.to) {
        break;
      }
      if (target.to >= range.from) {
        touched.add(index);
      }
    }
  }

  return [...touched].sort((left, right) => left - right);
};

/**
 * Names the selection-sensitive blocks a selection currently touches.
 *
 * The stamp is compared by value. A move across ordinary prose keeps the same
 * empty stamp, while entering or leaving a table, drawer, or delimited block
 * changes it and asks for a real rebuild.
 *
 * @param selection - Current editor selection.
 * @param targets - Block ranges whose decoration depends on the selection.
 * @returns A stable representation of every touched target.
 */
const selectionStampOf = (
  selection: EditorState['selection'],
  targets: BlockDrawing['selectionTargets'],
): string =>
  selectionTargetIndexesOf(selection, targets)
    .map((index) => `${String(index)},`)
    .join('');

/**
 * Carries a block drawing across a change that did not edit a drawn block.
 *
 * The decoration set and every range fact use one coordinate system, so they
 * move together. This is the common typing path: prose above or below tables,
 * metadata and source blocks keeps the existing widgets and only shifts them.
 *
 * @param drawing - Block drawing before the transaction.
 * @param transaction - Document transaction.
 * @returns The same drawing in the new document coordinates.
 */
const mapBlockDrawing = (
  drawing: BlockDrawing,
  transaction: Transaction,
): BlockDrawing => {
  const active = drawing.active.map((range) => mapSourceRange(range, transaction));
  const covered = drawing.covered.map((range) => mapSourceRange(range, transaction));
  const skipped = drawing.skipped.map((range) => mapSourceRange(range, transaction));
  const selectionTargets = drawing.selectionTargets.map((range) =>
    mapSourceRange(range, transaction),
  );
  return {
    decorations: drawing.decorations.map(transaction.changes),
    active,
    covered,
    skipped,
    selectionTargets,
    blocks: null,
    parts: null,
    variants: null,
    selectionTouched: selectionTargetIndexesOf(
      transaction.state.selection,
      selectionTargets,
    ),
    selectionStamp: selectionStampOf(transaction.state.selection, selectionTargets),
  };
};

/**
 * Reads the horizontal column vertical motion should keep.
 *
 * CodeMirror stores the column once it has moved vertically. The first move
 * has no stored value, so it is measured from the caret. A block replacement
 * can then carry that same goal through its folded rows instead of resetting
 * the caret to the block's left or right edge.
 *
 * @param view - Editor containing the caret.
 * @param range - Current selection range.
 * @returns The document-relative x position, or `undefined` when unavailable.
 */
const goalColumnOf = (
  view: EditorView,
  range: {
    readonly head: number;
    readonly goalColumn: number | undefined;
  },
): number | undefined => {
  if (range.goalColumn !== undefined) {
    return range.goalColumn;
  }
  const coordinates = view.coordsAtPos(range.head);
  if (coordinates === null) {
    return undefined;
  }
  return coordinates.left - view.contentDOM.getBoundingClientRect().left;
};

/**
 * Moves the native caret out of a folded inline source header.
 *
 * @param view - Editor that owns the source.
 * @param from - Start of the source range.
 * @param to - End of the source range.
 * @param direction - `-1` for the line above, `1` for the line below.
 */
export const dispatchInlineSourceLeave = (
  view: EditorView,
  from: number,
  to: number,
  direction: -1 | 1,
): void => {
  const line =
    direction < 0
      ? view.state.doc.lineAt(Math.max(0, from - 1))
      : view.state.doc.lineAt(Math.min(view.state.doc.length, to + 1));
  const goalColumn = goalColumnOf(view, view.state.selection.main);
  const lineCoordinates = view.coordsAtPos(line.from);
  const contentLeft = view.contentDOM.getBoundingClientRect().left;
  const atGoal =
    goalColumn === undefined || lineCoordinates === null
      ? null
      : view.posAtCoords({
          x: contentLeft + goalColumn,
          y:
            direction < 0
              ? lineCoordinates.top + 1
              : lineCoordinates.bottom - 1,
        });
  const target = atGoal ?? (direction < 0 ? line.from : line.to);
  view.dispatch({
    selection: EditorSelection.create([
      EditorSelection.cursor(
        target,
        direction < 0 ? 1 : -1,
        undefined,
        goalColumn,
      ),
    ]),
    effects: EditorView.scrollIntoView(target, { y: 'nearest' }),
  });
  view.focus();
};

/** The decorations and range facts contributed by one preview block. */
interface BlockPart {
  /** Widgets, marks and line classes belonging to the block. */
  readonly decorations: readonly PositionedDecoration[];
  /** The block is shown as source in line-preview mode. */
  readonly active: readonly SourceRange[];
  /** Source ranges hidden behind the block's preview. */
  readonly covered: readonly SourceRange[];
  /** Ranges the caret should skip while the preview is visible. */
  readonly skipped: readonly SourceRange[];
  /** The block's selection target, when its drawing depends on the caret. */
  readonly target: SourceRange | null;
  /** Collapsed source lines that still need a hidden line decoration. */
  readonly foldedLines: readonly number[];
}

/**
 * Reusable block projections for one editor configuration.
 *
 * A selection transaction changes one block's face, not the thousands of
 * widgets around it. Rebuilding the whole document allocated every table,
 * information and delimited-block widget and then let CodeMirror discard all
 * but the touched one. This cache keeps those stable pieces alive across
 * selection passes.
 */
type BlockPartCache = WeakMap<PreviewBlock, Map<string, BlockPart>>;

/** The selection-dependent face one preview block currently has. */
interface BlockFace {
  /** Key separating reusable decoration fragments. */
  readonly variant: string;
  /** Whether the source face is visible. */
  readonly revealed: boolean;
  /** Whether a folded information header owns the caret. */
  readonly selected: boolean;
}

/**
 * Reads the selection-dependent face of one preview block.
 *
 * @param state - State owning the selection.
 * @param block - Structural preview block.
 * @param mode - Whether source is shown or drawn.
 * @returns The block's current reusable variant.
 */
const blockFaceOf = (
  state: EditorState,
  block: PreviewBlock,
  mode: EditorMode,
): BlockFace => {
  const disclosureExpanded =
    (block.kind === 'information' && block.shape !== 'keyword') ||
    block.kind === 'delimited'
      ? (state.field(inlineSourceExpansion).overrides.get(block.from) ??
        (block.kind === 'information' ? block.defaultExpanded : true))
      : null;
  const selected =
    disclosureExpanded === false &&
    state.selection.ranges.some(
      (range) => range.from <= block.from && range.to >= block.from,
    );
  /*
   * The caret's own block is source, exactly as the caret's own emphasis keeps
   * its markers: one rule, at whatever scale the thing is (`ADR-0047`).
   */
  const revealed =
    disclosureExpanded ??
    state.selection.ranges.some(
      (range) => range.from <= block.to && range.to >= block.from,
    );
  let variant: string;
  if (block.kind === 'information' && block.shape === 'keyword') {
    variant = 'information-keyword';
  } else if (mode === 'source') {
    variant = 'source';
  } else if (block.kind === 'include') {
    variant = 'include';
  } else if (block.kind === 'information') {
    variant = `information:${revealed ? 'open' : 'closed'}:${
      selected ? 'selected' : 'unselected'
    }`;
  } else if (block.kind === 'delimited') {
    variant = `source-block:${revealed ? 'open' : 'closed'}:${
      selected ? 'selected' : 'unselected'
    }`;
  } else {
    variant = `block:${revealed ? 'revealed' : 'preview'}`;
  }
  return { variant, revealed, selected };
};

/**
 * Builds the drawing of one preview block at one stable face.
 *
 * @param state - State owning the source.
 * @param block - Structural preview block.
 * @param mode - Whether source is shown or drawn.
 * @param drawing - Host and drawing settings.
 * @param revealed - Whether the block's source face is visible.
 * @param selected - Whether the caret rests on a folded information header.
 * @returns The block's decoration and range contribution.
 */
const buildBlockPart = (
  state: EditorState,
  block: PreviewBlock,
  mode: EditorMode,
  drawing: EditorDrawing,
  revealed: boolean,
  selected: boolean,
): BlockPart => {
  const decorations: PositionedDecoration[] = [];
  const active: SourceRange[] = [];
  const covered: SourceRange[] = [];
  const skipped: SourceRange[] = [];
  const foldedLines: number[] = [];
  const add = (from: number, to: number, decoration: Decoration): void => {
    decorations.push({ from, to, decoration });
  };
  const cover = (from: number, to: number): void => {
    covered.push({ from, to });
    skipped.push({ from, to });
  };
  const result = (): BlockPart => ({
    decorations,
    active,
    covered,
    skipped,
    target:
      mode !== 'source' && block.kind !== 'include'
        ? { from: block.from, to: block.to }
        : null,
    foldedLines,
  });
  const headings = structureOf(state).headings;
  const sourceIndentClass = (line: number): string =>
    sectionIndentClass(sectionLevelAtLine(headings, line));
  const addSourceRegion = (
    startLine: number,
    endLine: number,
    shape: 'preamble' | 'drawer' | 'block',
    closed: boolean,
  ): void => {
    for (let line = startLine; line <= endLine; line += 1) {
      const bounds = lineBoundsOf(state.doc, line);
      const first = line === startLine;
      const last = line === endLine;
      const openingMarker = shape !== 'preamble' && first;
      const closingMarker = shape !== 'preamble' && last && closed;
      add(
        bounds.from,
        bounds.from,
        Decoration.line({
          class: [
            'cm-org-source-region',
            'cm-org-inline-source-body',
            `cm-org-inline-source-${shape}`,
            first ? 'cm-org-inline-source-first' : '',
            last ? 'cm-org-inline-source-last' : '',
            sourceIndentClass(line),
          ]
            .filter(Boolean)
            .join(' '),
        }),
      );
      if (openingMarker) {
        add(
          bounds.from,
          bounds.to,
          Decoration.mark({
            class: 'cm-org-source-region-marker cm-org-source-chip',
          }),
        );
      }
      if (closingMarker) {
        add(
          bounds.from,
          bounds.to,
          Decoration.mark({
            class: 'cm-org-source-region-end-marker cm-org-source-chip',
          }),
        );
      }
    }
  };
  /**
   * Draws a folded source range without removing its opener line.
   *
   * Replacing the complete range with one block widget also removes the line
   * that owns the gutter marker. Keeping the opener as a real line, hiding its
   * native text behind the disclosure chip, and replacing only the following
   * source body gives the gutter, the chip, and the keyboard one shared line.
   */
  const addCollapsedSourceHeader = (
    source: string,
    label: string,
    shape: 'drawer' | 'block',
    defaultExpanded: boolean,
    closed: boolean,
  ): void => {
    const opener = lineBoundsOf(state.doc, block.startLine);
    /*
     * Use the expanded opener's font and top padding on the real line. The
     * inline widget then sits in the same line box before and after disclosure,
     * instead of being centred in the prose line's taller inherited strut.
     */
    add(
      opener.from,
      opener.from,
      Decoration.line({
        class: [
          'cm-org-collapsed-source-line',
          `cm-org-inline-source-${shape}`,
          'cm-org-inline-source-first',
          sourceIndentClass(block.startLine),
        ]
          .filter(Boolean)
          .join(' '),
      }),
    );
    add(opener.from, opener.to, Decoration.replace({}));
    add(
      opener.from,
      opener.from,
      Decoration.widget({
        side: -1,
        widget: new InformationWidget({
          host: drawing.host,
          source,
          label,
          shape,
          defaultExpanded,
          expanded: false,
          inline: false,
          selected,
          closed,
          from: block.from,
          to: block.to,
          onToggle: (nextExpanded) =>
            drawing.setInformationExpanded?.(block.from, nextExpanded),
          onNavigateOut: (direction) =>
            drawing.leaveInformation?.(block.from, block.to, direction),
        }),
      }),
    );
    if (opener.to < block.to) {
      add(opener.to, block.to, Decoration.replace({ block: true }));
    }
    cover(block.from, block.to);
  };

  /*
   * A one-line property is not a second editor. Keeping the exact source and
   * drawing it as a compact chip leaves selection, IME, undo and pointer
   * geometry owned by CodeMirror, while still making the line recede from the
   * prose around it.
   */
  if (block.kind === 'information' && block.shape === 'keyword') {
    add(
      block.from,
      block.to,
      Decoration.mark({
        class: 'cm-org-information-keyword cm-org-source-chip',
      }),
    );
    return result();
  }

  /*
   * The caret's own block is source, exactly as the caret's own emphasis keeps
   * its markers: one rule, at whatever scale the thing is (`ADR-0047`).
   */
  if (mode === 'line' && revealed && block.kind !== 'include') {
    active.push({ from: block.from, to: block.to });
  }

  /*
   * Where the source is on screen, what lines up is drawn in the face where it
   * does (`ADR-0055`). A table's columns are counted in characters — `Tab`
   * aligns them by display width and the file keeps the spaces — and code is
   * code. In live preview a drawn block already carries its panel, which
   * brings the mono face with it; this is the half that covers the source
   * being *shown*, and all of source mode.
   */
  if (mode === 'source' || revealed) {
    for (const line of monoLinesOf(block)) {
      const from = lineBoundsOf(state.doc, line).from;
      add(from, from, Decoration.line({ class: 'font-mono' }));
    }
  }

  if (mode === 'source') {
    return result();
  }

  /*
   * An include is drawn **under** its directive, and it is drawn whatever the
   * caret is doing: nothing is hidden when the caret is on that line, so there
   * is nothing to reveal (`F-OE-006` US5). Handled before the reveal rule for
   * that reason.
   */
  if (block.kind === 'include') {
    add(
      block.to,
      block.to,
      Decoration.widget({
        block: true,
        side: 1,
        widget: new IncludeWidget(
          block.directive,
          block.written,
          /*
           * The passage comes in at the level the directive sits at, from the
           * same rule the reading surfaces use (`ADR-0190`) — a preview that
           * brought it in at the top would disagree with the export.
           */
          inducedIncludeLevel(sourceOfDocument(state.doc), block.startLine),
          drawing.host,
        ),
      }),
    );
    return result();
  }

  if (block.kind === 'information') {
    const expanded = revealed;
    const sourceRegion = block.shape === 'drawer' || block.shape === 'block';
    const source = sourceOfBlock(state, block);
    if (expanded && sourceRegion) {
      addSourceRegion(block.startLine, block.endLine, block.shape, block.closed);
      if (drawing.setInformationExpanded !== undefined) {
        const openerEnd = lineBoundsOf(state.doc, block.startLine).to;
        const sourceName = source.split('\n', 1)[0]?.trim() ?? block.label;
        add(
          openerEnd,
          openerEnd,
          Decoration.widget({
            side: 1,
            widget: new SourceToggleWidget({
              host: drawing.host,
              sourceName,
              onToggle: () => drawing.setInformationExpanded?.(block.from, false),
              onNavigateOut: (direction) =>
                drawing.leaveInformation?.(block.from, block.to, direction),
            }),
          }),
        );
      }
      return result();
    }
    if (sourceRegion) {
      addCollapsedSourceHeader(
        source,
        block.label,
        block.shape,
        block.defaultExpanded,
        block.closed,
      );
      return result();
    }
    const metadataWidget = new InformationWidget({
      host: drawing.host,
      source,
      label: block.label,
      shape: block.shape,
      defaultExpanded: block.defaultExpanded,
      expanded,
      inline: expanded && block.shape === 'preamble',
      selected,
      closed: block.closed,
      from: block.from,
      to: block.to,
      onToggle:
        block.shape === 'keyword'
          ? undefined
          : (nextExpanded) => drawing.setInformationExpanded?.(block.from, nextExpanded),
      onNavigateOut:
        block.shape === 'keyword'
          ? undefined
          : (direction) =>
              drawing.leaveInformation?.(block.from, block.to, direction),
    });
    /*
     * Document information is a block in the reading flow, not a pointer into
     * a separate margin. It sits where its source sits; the source lines
     * remain mounted underneath so moving the caret into them brings the exact
     * text back.
     */
    if (expanded && block.shape === 'preamble') {
      /*
       * Frontmatter is a segment, not a pair of delimiters. Its handle sits on
       * the rounded frame's top edge without taking a separate source row.
       */
      add(
        block.from,
        block.from,
        Decoration.widget({
          side: -1,
          widget: metadataWidget,
        }),
      );
    } else {
      add(
        block.from,
        expanded ? block.from : block.to,
        expanded
          ? Decoration.widget({
              block: true,
              side: -1,
              widget: metadataWidget,
            })
          : Decoration.replace({
              block: true,
              widget: metadataWidget,
            }),
      );
    }
    if (block.shape !== 'keyword' && expanded) {
      addSourceRegion(
        block.startLine,
        block.endLine,
        block.shape,
        block.closed,
      );
    }
    if (!expanded) {
      cover(block.from, block.to);
    }
    return result();
  }

  if (block.kind === 'table') {
    if (!revealed) {
      const indent = sourceIndentClass(block.startLine);
      if (indent !== '') {
        add(
          block.from,
          block.from,
          Decoration.line({ class: indent }),
        );
      }
      add(
        block.from,
        block.to,
        Decoration.replace({
          block: true,
          widget: new TableWidget(block.table, drawing.host, block.startLine),
        }),
      );
      cover(block.from, block.to);
    }
    return result();
  }

  /*
   * A property drawer is metadata, and the reading surface has drawn it as
   * metadata since `ADR-0057`: the wrapping goes and the pairs stay. Drawn by
   * the same component here (`ADR-0257`), so a note cannot look like one
   * document while being read and another while being written around.
   */
  if (block.kind === 'properties') {
    if (!revealed) {
      const opener = lineBoundsOf(state.doc, block.startLine).from;
      const indent = sourceIndentClass(block.startLine);
      if (indent !== '') {
        add(
          opener,
          opener,
          Decoration.line({ class: indent }),
        );
      }
      add(
        block.from,
        block.to,
        Decoration.replace({
          block: true,
          widget: new PropertiesWidget(block.rows, drawing.host),
        }),
      );
      cover(block.from, block.to);
    }
    return result();
  }

  /*
   * Drawers and delimited blocks have one disclosure model. Expanded, every
   * source line stays native to CodeMirror, the opener remains a source chip
   * with a close control, and the body gets a quiet guide and end rule. Folded,
   * the complete range becomes one source chip carrying the original opener.
   */
  const source = sourceOfBlock(state, block);
  const closed = block.endMarker !== null;
  if (revealed) {
    addSourceRegion(block.startLine, block.endLine, 'block', closed);
    if (drawing.setInformationExpanded !== undefined) {
      const openerEnd = lineBoundsOf(state.doc, block.startLine).to;
      const sourceName = source.split('\n', 1)[0]?.trim() ?? '';
      add(
        openerEnd,
        openerEnd,
        Decoration.widget({
          side: 1,
          widget: new SourceToggleWidget({
            host: drawing.host,
            sourceName,
            onToggle: () => drawing.setInformationExpanded?.(block.from, false),
            onNavigateOut: (direction) =>
              drawing.leaveInformation?.(block.from, block.to, direction),
          }),
        }),
      );
    }
    return result();
  }

  addCollapsedSourceHeader(
    source,
    block.argument === ''
      ? `#+BEGIN_${block.name.toUpperCase()}`
      : `#+BEGIN_${block.name.toUpperCase()} ${block.argument}`,
    'block',
    true,
    closed,
  );
  return result();
};

/**
 * Reads or builds one block's projection for the current face.
 *
 * @param cache - Cache scoped to one editor configuration.
 * @param state - State owning the source.
 * @param block - Structural preview block.
 * @param mode - Whether source is shown or drawn.
 * @param drawing - Host and drawing settings.
 * @param variant - Stable key describing the block's current face.
 * @param revealed - Whether the block's source face is visible.
 * @param selected - Whether the caret rests on a folded information header.
 * @returns The block's reusable contribution.
 */
const blockPartOf = (
  cache: BlockPartCache,
  state: EditorState,
  block: PreviewBlock,
  mode: EditorMode,
  drawing: EditorDrawing,
  variant: string,
  revealed: boolean,
  selected: boolean,
): BlockPart => {
  let variants = cache.get(block);
  if (variants === undefined) {
    variants = new Map();
    cache.set(block, variants);
  }
  const cached = variants.get(variant);
  if (cached !== undefined) {
    return cached;
  }
  const part = buildBlockPart(state, block, mode, drawing, revealed, selected);
  variants.set(variant, part);
  return part;
};

const blockDecorations = (
  state: EditorState,
  mode: EditorMode,
  drawing: EditorDrawing,
  partCache: BlockPartCache,
): BlockDrawing => {
  /*
   * Block ranges and metadata ranges can overlap when a file ends inside an
   * unfinished block. Their visible anchors also do not have to follow the
   * order in which the blocks are read: an information point is attached to
   * the line before its source, which can sit behind a line already emitted by
   * the enclosing block.
   *
   * Collect first and sort by the position and side CodeMirror requires. Adding
   * while walking is safe only when the parsed ranges happen to be monotonic;
   * a valid but unusual Org file must not blank the whole editor.
   */
  const decorations: PositionedDecoration[] = [];
  const active: SourceRange[] = [];
  const covered: SourceRange[] = [];
  const skipped: SourceRange[] = [];
  const selectionTargets: SourceRange[] = [];
  const foldedLines = new Set<number>();
  const parts: BlockPart[] = [];
  const variants: string[] = [];
  const previewBlocks = previewBlocksFromStructure(
    state,
    structureOf(state),
    drawing.drawValues === true,
    drawing.drawMetadata === true,
  );
  for (const block of previewBlocks) {
    const face = blockFaceOf(state, block, mode);
    const part = blockPartOf(
      partCache,
      state,
      block,
      mode,
      drawing,
      face.variant,
      face.revealed,
      face.selected,
    );
    parts.push(part);
    variants.push(face.variant);
    decorations.push(...part.decorations);
    active.push(...part.active);
    covered.push(...part.covered);
    skipped.push(...part.skipped);
    if (part.target !== null) {
      selectionTargets.push(part.target);
    }
    for (const line of part.foldedLines) {
      if (foldedLines.has(line)) {
        continue;
      }
      foldedLines.add(line);
      const from = lineBoundsOf(state.doc, line).from;
      decorations.push({
        from,
        to: from,
        decoration: Decoration.line({ class: 'cm-org-collapsed-source' }),
      });
    }
  }

  const builder = new RangeSetBuilder<Decoration>();
  for (const entry of decorations.sort(byDecorationPosition)) {
    builder.add(entry.from, entry.to, entry.decoration);
  }
  const orderedSelectionTargets = [...selectionTargets].sort(
    (left, right) => left.from - right.from || left.to - right.to,
  );
  const selectionTouched = selectionTargetIndexesOf(
    state.selection,
    orderedSelectionTargets,
  );
  return {
    decorations: builder.finish(),
    active: mergeSourceRanges(active),
    /*
     * Vertical motion and the visible-line pass both binary-search these lists,
     * so they are sorted and disjoint.
     */
    covered: mergeSourceRanges(covered),
    skipped,
    selectionTargets: orderedSelectionTargets,
    blocks: previewBlocks,
    parts,
    variants,
    selectionTouched,
    selectionStamp: selectionTouched.map((index) => `${String(index)},`).join(''),
  };
};

/**
 * Updates only the preview blocks whose caret face actually changed.
 *
 * A selection-only transaction can remove a table preview or select a folded
 * information header, but it leaves every other widget identical. Filtering and
 * adding those few ranges through CodeMirror's persistent `RangeSet` avoids
 * sorting and rebuilding the whole document's block decoration set on every
 * arrow key.
 *
 * @param field - Current block drawing.
 * @param state - State after the selection transaction.
 * @param mode - Whether source is shown or drawn.
 * @param drawing - Host and drawing settings.
 * @param partCache - Cache scoped to this editor configuration.
 * @returns An incrementally updated drawing.
 */
const updateBlockDecorationsForSelection = (
  field: BlockDrawing,
  state: EditorState,
  mode: EditorMode,
  drawing: EditorDrawing,
  partCache: BlockPartCache,
): BlockDrawing => {
  if (field.blocks === null || field.parts === null || field.variants === null) {
    return blockDecorations(state, mode, drawing, partCache);
  }

  const nextTouched = selectionTargetIndexesOf(
    state.selection,
    field.selectionTargets,
  );
  const candidates = new Set([...field.selectionTouched, ...nextTouched]);
  const affected: number[] = [];
  for (const index of candidates) {
    const block = field.blocks[index];
    if (block === undefined) {
      continue;
    }
    if (blockFaceOf(state, block, mode).variant !== field.variants[index]) {
      affected.push(index);
    }
  }
  if (affected.length === 0) {
    if (
      nextTouched.length === field.selectionTouched.length &&
      nextTouched.every((index, position) => index === field.selectionTouched[position])
    ) {
      return field;
    }
    return {
      ...field,
      selectionTouched: nextTouched,
      selectionStamp: nextTouched.map((index) => `${String(index)},`).join(''),
    };
  }

  const parts = [...field.parts];
  const variants = [...field.variants];
  const removed = new Set<Decoration>();
  const added: PositionedDecoration[] = [];
  let filterFrom = Number.POSITIVE_INFINITY;
  let filterTo = Number.NEGATIVE_INFINITY;
  const includeExtent = (entry: PositionedDecoration): void => {
    filterFrom = Math.min(filterFrom, entry.from);
    filterTo = Math.max(filterTo, entry.to);
  };

  for (const index of affected) {
    const block = field.blocks[index];
    const previous = field.parts[index];
    if (block === undefined || previous === undefined) {
      continue;
    }
    const face = blockFaceOf(state, block, mode);
    const next = blockPartOf(
      partCache,
      state,
      block,
      mode,
      drawing,
      face.variant,
      face.revealed,
      face.selected,
    );
    for (const entry of previous.decorations) {
      removed.add(entry.decoration);
      includeExtent(entry);
    }
    for (const entry of next.decorations) {
      added.push(entry);
      includeExtent(entry);
    }
    parts[index] = next;
    variants[index] = face.variant;
  }

  /*
   * `RangeSet.update` expects `Range` instances, whose constructor is private
   * in the public package declaration. These objects have exactly the fields
   * its runtime cursor reads and are never exposed outside this call.
   */
  const addedRanges = added.map(
    ({ from, to, decoration }) =>
      ({ from, to, value: decoration }) as unknown as Range<Decoration>,
  );
  const decorations =
    Number.isFinite(filterFrom) && Number.isFinite(filterTo)
      ? field.decorations.update({
          add: addedRanges,
          sort: true,
          filter: (_from, _to, value) => !removed.has(value),
          filterFrom,
          filterTo,
        })
      : field.decorations;

  const active: SourceRange[] = [];
  const covered: SourceRange[] = [];
  const skipped: SourceRange[] = [];
  for (const part of parts) {
    active.push(...part.active);
    covered.push(...part.covered);
    skipped.push(...part.skipped);
  }
  return {
    decorations,
    active: mergeSourceRanges(active),
    covered: mergeSourceRanges(covered),
    skipped,
    selectionTargets: field.selectionTargets,
    blocks: field.blocks,
    parts,
    variants,
    selectionTouched: nextTouched,
    selectionStamp: nextTouched.map((index) => `${String(index)},`).join(''),
  };
};

/**
 * Org syntax as it is written, or as it reads.
 *
 * @param mode - How the text is shown.
 * @param drawing - Where a widget that needs React hands its element.
 * @returns The extension to install.
 */
export const orgDecorations = (mode: EditorMode, drawing: EditorDrawing): Extension => {
  /*
   * Scoped to this configuration: a new host, callback set or drawing mode
   * must not reuse widgets built against the old one.
   */
  const partCache: BlockPartCache = new WeakMap();
  const blocks = StateField.define<BlockDrawing>({
    create: (state) => blockDecorations(state, mode, drawing, partCache),
    update: (value, transaction) => {
      const expansionChanged =
        transaction.startState.field(inlineSourceExpansion) !==
        transaction.state.field(inlineSourceExpansion);
      if (expansionChanged) {
        return blockDecorations(transaction.state, mode, drawing, partCache);
      }
      if (transaction.docChanged) {
        const structureRebuilt =
          transaction.startState.field(orgStructure).blocks !==
          transaction.state.field(orgStructure).blocks;
        if (structureRebuilt || changeTouchesRanges(transaction, value.covered)) {
          return blockDecorations(transaction.state, mode, drawing, partCache);
        }
        const mapped = mapBlockDrawing(value, transaction);
        return mapped.selectionStamp === value.selectionStamp ? mapped : blockDecorations(
          transaction.state,
          mode,
          drawing,
          partCache,
        );
      }
      if (!transaction.startState.selection.eq(transaction.state.selection)) {
        return updateBlockDecorationsForSelection(
          value,
          transaction.state,
          mode,
          drawing,
          partCache,
        );
      }
      return value;
    },
  });

  const plugin = ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      atomic: DecorationSet;
      tokenCache = new Map<string, readonly OrgToken[]>();

      constructor(view: EditorView) {
        ({ decorations: this.decorations, atomic: this.atomic } = buildDecorations(
          view,
          mode,
          drawing,
          coveredBy(view, blocks),
          view.state.field(blocks).active,
          view.state.field(blocks).skipped,
          this.tokenCache,
        ));
      }

      update(update: ViewUpdate) {
        /*
         * A selection change matters here for the same reason a document change
         * does: what is hidden depends on where the caret is, so moving the
         * caret into an emphasised word has to bring its markers back.
         */
        if (
          update.docChanged ||
          update.viewportChanged ||
          update.selectionSet ||
          update.focusChanged
        ) {
          if (update.docChanged) {
            this.tokenCache.clear();
          }
          ({ decorations: this.decorations, atomic: this.atomic } = buildDecorations(
            update.view,
            mode,
            drawing,
            coveredBy(update.view, blocks),
            update.view.state.field(blocks).active,
            update.view.state.field(blocks).skipped,
            this.tokenCache,
          ));
        }
      }
    },
    {
      decorations: (plugin_) => plugin_.decorations,
      provide: (plugin_) =>
        EditorView.atomicRanges.of(
          (view) => view.plugin(plugin_)?.atomic ?? Decoration.none,
        ),
    },
  );

  return [
    inlineSourceExpansion,
    blocks,
    EditorView.decorations.from(blocks, (value) => value.decorations),
    plugin,
    /*
     * Declared here rather than with the editor's other keys because it needs
     * the block field, and a keymap that reached for it from somewhere else
     * would be a second place that knows what a drawn block is.
     */
    keymap.of([
      { key: 'ArrowDown', run: (view) => enterBlock(view, blocks, 1) },
      { key: 'ArrowUp', run: (view) => enterBlock(view, blocks, -1) },
    ]),
  ];
};

/**
 * The lines of a block that must be drawn in the mono face when they are on
 * screen as source (`ADR-0055`).
 *
 * Zero-based, in document order, so the caller can turn them into line
 * decorations without wondering which coordinate space it is in.
 *
 * @param block - A block from {@link previewBlocksForDocument}.
 * @returns The lines, or an empty list for a block whose characters line up by
 *   themselves.
 */
const monoLinesOf = (block: PreviewBlock): readonly number[] => {
  const lines = (first: number, last: number): readonly number[] =>
    last < first ? [] : Array.from({ length: last - first + 1 }, (_, offset) => first + offset);

  if (block.kind === 'table') {
    return lines(block.startLine, block.endLine);
  }
  if (block.kind === 'delimited' && blockPanelOf(block.name) === 'code') {
    // The contents, not the markers: `#+BEGIN_SRC` is Org's spelling, not code.
    const last = block.endMarker === null ? block.endLine : block.endLine - 1;
    return lines(block.startLine + 1, last);
  }
  if (block.kind === 'information') {
    return lines(block.startLine, block.endLine);
  }
  return [];
};

/**
 * The line ranges a block already stands for.
 *
 * The per-line pass has to leave them alone: a mark inside a folded block
 * would be drawn over a source face nobody is looking at.
 *
 * @param view - Editor view.
 * @param field - The field holding the block decorations.
 * @returns The ranges, in document order.
 */
const coveredBy = (
  view: EditorView,
  field: StateField<BlockDrawing>,
): readonly { readonly from: number; readonly to: number }[] => {
  return view.state.field(field).covered;
};

/**
 * Structural styling only: colours and faces come from the design tokens, so
 * the editor cannot drift from the rest of the interface.
 *
 * Exported because two of its rules are decisions rather than paint — the text
 * face and the fold gutter (`ADR-0054`, `ADR-0055`) — and a decision that only
 * exists inside a call to `EditorView.theme` is one nobody can check.
 */
/** How far an expanded source frame hangs beyond the prose on each side. */
const SOURCE_FRAME_OVERHANG = '0.75rem';

/**
 * Builds the additive terms shared by indentation and guide anchors.
 *
 * @param level - One-based Org heading level.
 * @returns A `calc()`-ready sum from the body base through this level.
 */
const sectionIndentTerms = (level: number): string => {
  const stepCount = Math.max(0, level - 1);
  const steps = Array.from(
    { length: stepCount },
    () => 'var(--org-section-indent-step, 0px)',
  );
  return ['var(--org-section-body-base, 0px)', ...steps].join(' + ');
};

/**
 * Builds the horizontal offset of a section whose heading level is one-based.
 *
 * @param level - Org heading level, clamped by the caller to the drawn range.
 * @returns A CSS length, including the fixed body-sized level-one base.
 */
const sectionIndentExpression = (level: number): string => {
  const terms = sectionIndentTerms(level);
  return level === 1 ? terms : `calc(${terms})`;
};

/**
 * Gives a body line one indent step for its section.
 *
 * @param level - One-based active section level.
 * @returns Theme properties for the matching body-line class.
 */
const sectionStructureStyle = (level: number): Record<string, string> => {
  const indent = sectionIndentExpression(level);
  return {
    '--org-section-indent': indent,
    paddingLeft: indent,
  };
};

export const ORG_EDITOR_THEME: Parameters<typeof EditorView.theme>[0] = {
  '&': { backgroundColor: 'transparent' },
  '&.cm-focused': { outline: 'none' },
  /*
   * A source frame hangs equally beyond the prose on both sides. The scroller
   * earns the right-hand room, while the content's matching margin gives that
   * room back so the text measure and every wrap point remain unchanged.
   */
  '.cm-scroller': { marginRight: `-${SOURCE_FRAME_OVERHANG}` },
  /*
   * The writing is the same text as the reading (`ADR-0055`).
   *
   * CodeMirror's base theme draws `.cm-content` in `monospace`, which nobody
   * chose: measured in the running app, the editor was 16px/22.4 in a mono face
   * while the reading surface was 17px/26 in the system one, so the same
   * sentence changed face and rhythm when the note was opened for writing. What
   * the app's own rule already said — text has a text face, and the mono face is
   * for code — is now what the editor does.
   *
   * The line height is written as a ratio rather than as the token's 26px so it
   * keeps scaling with the heading sizes the rules below set; at the body size
   * it is 26px, which is the reading surface's rhythm.
   */
  '.cm-content': {
    padding: '0',
    marginRight: SOURCE_FRAME_OVERHANG,
    caretColor: 'currentColor',
    fontFamily: 'var(--font-content-serif)',
    fontSize: 'var(--text-content)',
    lineHeight: 'var(--text-content--line-height)',
  },
  /*
   * A little air between wrapped lines, but section spacing remains authored:
   * a blank line in the Org source is the primary gap. Heading-specific
   * fallback padding is applied only when that blank line is absent.
   */
  '.cm-line': { padding: `${BODY_LINE_PADDING_EM}em 0` },
  /*
   * A portal draws the same component as the reading surface, including the
   * component's own vertical margins. Without a block formatting context those
   * margins collapse through the widget node, so CodeMirror measures a height
   * that excludes them and every following line's coordinate is wrong.
   */
  '.cm-org-portal-block': { display: 'flow-root' },
  /*
   * Expanded inline source is still real CodeMirror text. These line classes
   * only add the quiet body around that text, so the caret never leaves the
   * editor and every line keeps one coordinate system.
   */
  '.cm-org-inline-source-body': {
    backgroundColor: 'transparent',
    /*
     * The frame may extend beyond the words, but the words may not move in
     * order to make room for it. Keeping horizontal padding at zero leaves the
     * first glyph of every source line on the same vertical axis as prose.
     */
    paddingLeft: '0',
    paddingRight: '0',
  },
  '.cm-org-inline-source-first': {
    paddingTop: '0.12rem',
  },
  '.cm-org-inline-source-last': {
    paddingBottom: '0.36rem',
  },
  /*
   * Every expanded source range is one rounded frame. The frame is assembled
   * from line pseudo-elements so it remains part of CodeMirror's measured line
   * geometry instead of moving the text into a second layout.
   */
  '.cm-org-source-region': {
    position: 'relative',
  },
  '.cm-org-source-region::before': {
    content: '""',
    position: 'absolute',
    top: '0',
    bottom: '0',
    right: `-${SOURCE_FRAME_OVERHANG}`,
    /*
     * The frame is anchored to the section axis, not to the editor's outer
     * edge. Otherwise a nested drawer or block keeps its text indented while
     * its dashed boundary starts several levels to the left.
     */
    left: 'calc(var(--org-section-indent, 0px) - 0.75rem)',
    borderRight: '1px var(--app-source-frame-border-style) var(--app-border-default)',
    borderLeft: '1px var(--app-source-frame-border-style) var(--app-border-default)',
    pointerEvents: 'none',
  },
  '.cm-org-source-region.cm-org-inline-source-first::before': {
    borderTop: '1px var(--app-source-frame-border-style) var(--app-border-default)',
    borderTopLeftRadius: 'calc(var(--app-source-chip-radius) + 2px)',
    borderTopRightRadius: 'calc(var(--app-source-chip-radius) + 2px)',
  },
  '.cm-org-source-region.cm-org-inline-source-last::before': {
    borderBottom: '1px var(--app-source-frame-border-style) var(--app-border-default)',
    borderBottomLeftRadius: 'calc(var(--app-source-chip-radius) + 2px)',
    borderBottomRightRadius: 'calc(var(--app-source-chip-radius) + 2px)',
  },
  /*
   * A delimited block embeds its opener and closing line in the frame. The
   * source chip masks the rule behind its own fill, so the words sit on the
   * edge rather than below it.
   */
  '.cm-org-source-region.cm-org-inline-source-drawer.cm-org-inline-source-first::before': {
    top: '50%',
  },
  '.cm-org-source-region.cm-org-inline-source-block.cm-org-inline-source-first::before': {
    top: '50%',
  },
  /*
   * The preamble handle is centred on the frame's top rule. Leave half a chip
   * plus a little air above that rule so the transformed handle remains inside
   * the scroller at the top of the document, and use the same offset when the
   * preamble is folded.
   */
  '.cm-org-inline-source-preamble.cm-org-inline-source-first': {
    paddingTop: '0.75rem',
  },
  '.cm-org-source-region.cm-org-inline-source-preamble.cm-org-inline-source-first::before': {
    top: '0.75rem',
  },
  '.cm-org-source-region.cm-org-inline-source-drawer.cm-org-inline-source-last::before': {
    bottom: '50%',
  },
  '.cm-org-source-region.cm-org-inline-source-block.cm-org-inline-source-last::before': {
    bottom: '50%',
  },
  /*
   * The frontmatter handle is centered on the top edge. It is an inline widget
   * with no layout width, so the frame does not gain a second header row.
   */
  '.cm-org-inline-information-preamble-handle': {
    position: 'absolute',
    top: '0.75rem',
    left: '50%',
    zIndex: '2',
    display: 'block',
    width: 'max-content',
    maxWidth: '80%',
    transform: 'translate(-50%, -50%)',
  },
  '.cm-org-inline-information-preamble-handle [data-source-range-header]': {
    minHeight: '0',
  },
  /*
   * The frame rule runs through the middle of the preamble summary. Give the
   * summary an opaque base so the rule cannot show through its translucent
   * surface, then spread that base beyond the chip to leave visible clearance
   * on both sides of the gap.
   */
  '.cm-org-inline-information-preamble-handle [data-source-range-summary]': {
    backgroundColor: 'var(--app-bg-content)',
    backgroundImage:
      'linear-gradient(color-mix(in srgb, var(--app-panel-surface) 55%, transparent), color-mix(in srgb, var(--app-panel-surface) 55%, transparent))',
    boxShadow: '0 0 0 0.5rem var(--app-bg-content)',
  },
  /*
   * A folded preamble replaces all of its source, so it has no frame to sit on.
   * Keep the replacement row in flow, then centre the same handle on that row's
   * top edge. The summary therefore occupies the exact position it had while
   * the source was expanded instead of dropping into the replacement's centre.
   */
  '.cm-org-inline-information-preamble-collapsed': {
    position: 'relative',
    display: 'block',
    height: 'calc(var(--app-source-chip-height) + 0.75rem)',
    minHeight: 'calc(var(--app-source-chip-height) + 0.75rem)',
    paddingTop: '0.75rem',
  },
  '.cm-org-inline-information-preamble-collapsed [data-source-range-header]': {
    position: 'absolute',
    top: '0.75rem',
    left: '50%',
    width: 'max-content',
    minHeight: '0',
    transform: 'translate(-50%, -50%)',
  },
  /*
   * A folded source header uses the same line box and horizontal origin as the
   * expanded opener. Without the line-height reset, the inline-block wrapper
   * gains a taller inherited line box and the chip jumps when disclosure flips.
   */
  '.cm-org-collapsed-source-header': {
    marginLeft: '-0.4rem',
    lineHeight: '0',
    verticalAlign: 'middle',
  },
  '.cm-org-source-chip': {
    boxSizing: 'border-box',
    display: 'inline-flex',
    height: 'var(--app-source-chip-height)',
    minHeight: 'var(--app-source-chip-height)',
    alignItems: 'center',
    padding: '0 0.4rem',
    borderRadius: 'var(--app-source-chip-radius)',
    fontFamily: 'var(--font-mono)',
    fontSize: 'var(--text-caption)',
    lineHeight: 'var(--text-caption--line-height)',
    verticalAlign: 'middle',
  },
  '.cm-org-source-region-marker': {
    display: 'inline-flex',
    position: 'relative',
    zIndex: '1',
    /*
     * The negative edge lets the chip extend outward while the first glyph
     * stays on the prose axis. Padding is part of CodeMirror's own line box, so
     * pointer placement and vertical motion remain exact.
     */
    marginLeft: '-0.4rem',
    padding: '0 0.4rem',
    border: '1px solid var(--app-border-subtle)',
    /*
     * The opener sits in the frame's top rule. Fill its whole box with the
     * writing surface so the rule stops at the chip edges and resumes on the
     * other side: the source words occupy a real gap in the border.
     */
    backgroundColor: 'var(--app-bg-content)',
    backgroundImage: 'none',
    boxShadow: '2rem 0 0 var(--app-bg-content)',
    color: 'var(--app-text-secondary)',
  },
  '.cm-org-source-region-end-marker': {
    display: 'inline-flex',
    position: 'relative',
    zIndex: '1',
    marginLeft: '-0.4rem',
    padding: '0 0.4rem',
    border: '1px solid var(--app-border-subtle)',
    backgroundColor: 'var(--app-bg-content)',
    backgroundImage: 'none',
    boxShadow: '2rem 0 0 var(--app-bg-content)',
    color: 'var(--app-text-secondary)',
  },
  '.cm-org-source-toggle-anchor': {
    display: 'inline-flex',
    position: 'relative',
    zIndex: '2',
    width: '1rem',
    height: '1rem',
    marginLeft: '0.125rem',
    alignItems: 'center',
    justifyContent: 'center',
    verticalAlign: 'middle',
  },
  /*
   * File information and property drawers are metadata, not prose. Once opened
   * they keep the compact scale of their disclosure label, which also makes a
   * long preamble easier to scan. A delimited block is content, so its source
   * stays close to the document size and only drops one step.
   */
  '.cm-org-inline-source-preamble': {
    fontSize: 'var(--text-caption)',
    lineHeight: '1.65',
  },
  '.cm-org-inline-source-drawer': {
    fontSize: 'var(--text-caption)',
    lineHeight: '1.65',
  },
  '.cm-org-inline-source-block': {
    fontSize: 'var(--text-small)',
    lineHeight: '1.65',
  },
  /*
   * A collapsed drawer that shares a heading's marker has no visible source
   * lines. This is the only remaining class-based fold; ordinary markers use a
   * CodeMirror replacement so the hidden text never occupies layout.
   */
  '.cm-org-collapsed-source': { display: 'none' },
  /* Point evidence is a quiet dot; hover carries the relation to its card. */
  '.cm-org-reference-point': {
    position: 'relative',
    display: 'inline-block',
    width: '5px',
    height: '5px',
    marginLeft: '2px',
    marginRight: '8px',
    borderRadius: '999px',
    background: 'var(--app-margin-reference)',
    boxShadow: '0 0 0 2px var(--app-bg-content)',
    verticalAlign: 'middle',
  },
  /*
   * `#+TODO:` and its siblings are settings, not paragraphs. Drawn at the
   * document size they outrank the headings they configure; the metadata role
   * keeps them editable while putting them back in the margin of attention.
   */
  '.cm-org-directive': {
    color: 'var(--app-text-secondary)',
    fontFamily: 'var(--font-sans)',
    fontSize: 'var(--text-label)',
    lineHeight: 'var(--text-label--line-height)',
  },
  /*
   * Single-line document information stays real source. The chip gives it the
   * same quiet metadata voice as a folded preamble without introducing an
   * input, a second selection model, or a view/edit state.
   */
  '.cm-org-information-keyword': {
    color: 'var(--app-text-secondary)',
    backgroundColor: 'color-mix(in srgb, var(--app-bg-ui) 72%, transparent)',
    border: '1px solid var(--app-border-subtle)',
    marginLeft: '-0.4rem',
    padding: '0 0.4rem',
  },
  '.cm-cursor': { borderLeftColor: 'currentColor' },
  /*
   * The fold gutter is not a strip (`ADR-0054`).
   *
   * CodeMirror's default draws one: a `#f5f5f5` bar with a 1px divider, which on
   * a black page is a lit seam down the side of the card, and on a white one is
   * a grey band where the writing should start. It becomes what it is — the
   * margin the chevrons live in — by having no background and no border at all.
   */
  '.cm-gutters': {
    backgroundColor: 'transparent',
    border: 'none',
    color: 'var(--app-text-secondary)',
  },
  /*
   * The gutter is a live view preference. Its CodeMirror extensions stay
   * mounted so folding and drag behavior remain available when it is hidden.
   * Host-owned gutters, such as the journal clock, are not editor chrome and
   * must remain visible.
   */
  '&[data-org-gutters="false"] .cm-foldGutter, &[data-org-gutters="false"] .cm-org-blockGutter':
    { display: 'none' },
  '.cm-foldGutter': { width: '1rem' },
  /*
   * The handle's gutter, beside the chevrons and drawn the same way: no
   * background, no divider, and a glyph that appears when the pointer is in it
   * (`ADR-0054`'s rule, applied to the second thing that lives in this margin).
   */
  '.cm-org-blockGutter': { width: '1.2rem' },
  /*
   * Both margins align their contents to the first visual row. CodeMirror's
   * gutter element spans the complete line, including every wrapped row, so
   * centering a marker there drifts down through long paragraphs.
   */
  '.cm-foldGutter .cm-gutterElement, .cm-org-blockGutter .cm-gutterElement': {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'center',
    padding: '0',
  },
  '.cm-org-blockGutter .cm-gutterElement': {
    justifyContent: 'center',
  },
  '.cm-org-grip': {
    display: 'inline-flex',
    flexShrink: '0',
    alignItems: 'center',
    justifyContent: 'center',
    width: '1.2rem',
    height: '1.2rem',
    marginTop:
      'calc(var(--org-gutter-padding-top, 0.08em) + (var(--org-gutter-line-height, var(--text-content--line-height)) - 1.2rem) * 0.5)',
    borderRadius: '0.3rem',
    color: 'var(--app-text-disabled)',
    cursor: 'grab',
    /*
     * This is a control, not a reading guide. It stays absent until the pointer
     * enters its margin, so six-dot handles never become a permanent column
     * beside the prose.
     */
    opacity: '0',
    transition: 'opacity 120ms ease, color 120ms ease, background-color 120ms ease',
  },
  '.cm-org-blockGutter:hover .cm-org-grip': {
    opacity: '1',
    color: 'var(--app-text-secondary)',
  },
  // The hand says what the pointer is doing, which the glyph alone cannot.
  '.cm-org-grip:active': { cursor: 'grabbing' },
  /*
   * While a block is in the air, the lines it came from are held back and the
   * gap it would land in is drawn — a line at the top or the foot of the block
   * under the pointer, so "above this" and "below this" cannot be confused.
   */
  '.cm-org-drag-source': { opacity: '0.4' },
  '.cm-org-drop-above': { boxShadow: 'inset 0 2px 0 0 var(--app-brand-primary)' },
  '.cm-org-drop-below': { boxShadow: 'inset 0 -2px 0 0 var(--app-brand-primary)' },
  /*
   * A copy draws the same line, dashed: the reader is deciding whether the block
   * stays where it is, and that is the only thing this line has left to say
   * (`ADR-0112`).
   */
  '.cm-org-drop-copy.cm-org-drop-above': {
    boxShadow: 'none',
    backgroundImage:
      'repeating-linear-gradient(to right, var(--app-brand-primary) 0 6px, transparent 6px 12px)',
    backgroundSize: '100% 2px',
    backgroundRepeat: 'no-repeat',
    backgroundPosition: 'top left',
  },
  '.cm-org-drop-copy.cm-org-drop-below': {
    boxShadow: 'none',
    backgroundImage:
      'repeating-linear-gradient(to right, var(--app-brand-primary) 0 6px, transparent 6px 12px)',
    backgroundSize: '100% 2px',
    backgroundRepeat: 'no-repeat',
    backgroundPosition: 'bottom left',
  },
  '.cm-org-fold': {
    display: 'inline-flex',
    flexShrink: '0',
    alignItems: 'center',
    justifyContent: 'center',
    width: '1rem',
    height: '1rem',
    marginTop:
      'calc(var(--org-gutter-padding-top, 0.08em) + (var(--org-gutter-line-height, var(--text-content--line-height)) - 1rem) * 0.5)',
    borderRadius: '0.25rem',
    color: 'var(--app-text-secondary)',
    /*
     * Quiet until wanted. A chevron beside every heading at all times is a
     * column of little arrows competing with the text; the gutter is where a
     * click would land, so the gutter is what reveals them (R44, R45).
     */
    opacity: '0',
    transition: 'opacity 120ms ease, color 120ms ease, background-color 120ms ease',
  },
  '.cm-foldGutter:hover .cm-org-fold': {
    opacity: '1',
    // The offer is legible the moment the pointer is in the gutter, not merely
    // present: the disabled ink is for things nobody is pointing at.
    color: 'var(--app-text-secondary)',
  },
  /*
   * The heading fold gutter can stay visible as a preference (`ADR-0336`,
   * revised by `ADR-0337`). It remains quiet ink but no longer waits for
   * pointer proximity. Source blocks use their opener instead.
   */
  '&[data-org-fold-gutter-always="true"] .cm-org-fold': {
    opacity: '1',
    color: 'var(--app-text-disabled)',
  },
  '&[data-org-fold-gutter-always="true"] .cm-foldGutter:hover .cm-org-fold': {
    color: 'var(--app-text-secondary)',
  },
  '.cm-org-fold:hover': {
    color: 'var(--app-text-secondary)',
    backgroundColor: 'var(--app-bg-ui)',
  },
  /*
   * A folded section keeps its chevron, in the secondary ink rather than the
   * disabled one: it is not an offer, it is a state, and something is hidden.
   */
  '.cm-org-fold-closed': {
    opacity: '1',
    color: 'var(--app-text-secondary)',
  },
  // One chevron for both states, rotated: two icons could drift apart.
  '.cm-org-fold-open svg': { transform: 'rotate(90deg)' },
  /*
   * A heading reads as a heading once its stars are hidden, which is why live
   * preview draws the level as type. The sizes step down toward the body text
   * so six levels are distinguishable without any of them shouting.
   */
  /*
   * Padding for a block's contents. It cannot come from the shared classes: the
   * line rule above sets `padding: 0`, and a CodeMirror theme rule beats a
   * utility class. The colour, the background and the bar are still shared with
   * the reading surface (`org-block-classes.ts`).
   */
  '.cm-org-block': { paddingLeft: '0.75rem', paddingRight: '0.75rem' },
  '.cm-org-heading': {
    /*
     * CodeMirror measures a line's border box, not its vertical margins. A
     * margin therefore moves the painted line without moving the height map
     * used by pointer placement, scrolling and virtualization; the error grows
     * with every heading above the caret. Padding gives the same breathing room
     * while remaining part of the geometry CodeMirror measures.
     */
    paddingTop: '0',
    /*
     * The source owns the section gap. A blank line before or after a heading
     * is already a full measured line; adding another heading-sized gap here
     * made ordinary Org files read as double-spaced (`ADR-0334`).
     */
    paddingBottom: '0',
    color: 'var(--app-text-primary)',
    fontWeight: String(ORG_HEADING_WEIGHT),
  },
  /*
   * A heading's source prefix lives in a slot of its own. The slot stays inside
   * the content box, so revealing the stars never paints over the editor
   * margin. When the caret enters the heading the stars fill the slot; when it
   * leaves they are replaced by an equally wide blank.
   */
  '.cm-org-heading-prefix': {
    display: 'inline-block',
    boxSizing: 'border-box',
    whiteSpace: 'pre',
    fontFamily: 'var(--font-content-mono)',
    fontSize: 'var(--text-content)',
    lineHeight: 'inherit',
    fontVariantLigatures: 'none',
    fontKerning: 'none',
    tabSize: '4',
    verticalAlign: 'baseline',
    /*
     * A prefix cell belongs to body text, not to the heading level's font
     * size. Otherwise `*`, `**` and `***` occupy different widths and every
     * source/preview switch moves the title. The root defines one content-sized
     * cell; section indentation uses the same unit.
     */
    width:
      'calc(var(--org-heading-prefix-cells) * var(--org-heading-prefix-cell))',
  },
  /*
   * Sections share one horizontal step. The root sets it to zero for the flat
   * preference, so the same line decorations serve both choices and switching
   * never rebuilds the editor.
   */
  ...Object.fromEntries(
    Array.from({ length: 6 }, (_, index) => index + 1).flatMap((level) => [
      [`.cm-org-section-level-${level}`, sectionStructureStyle(level)],
    ]),
  ),
  '.cm-org-gutter-line': {
    /*
     * Gutter markers inherit the small label face, not the document face. Keep
     * this measurement in content pixels so a marker's own 13px font does not
     * make the padding smaller than the line it belongs to.
     */
    '--org-gutter-padding-top': 'calc(var(--text-content) * 0.08)',
    '--org-gutter-line-height': 'var(--text-content--line-height)',
  },
  ...Object.fromEntries(
    ORG_HEADING_EM.map((size, index) => {
      const scale = Number.parseFloat(size);
      return [
        `.cm-org-gutter-line-heading-${index + 1}`,
        {
          /*
           * `em` here would be the gutter marker's 13px font, not the
           * heading's scaled document font. The scale is numeric so the
           * custom property remains a valid length when the marker evaluates
           * it; anchor it to `--text-content` so the chevron and drag handle
           * center on the heading's first row.
           */
          '--org-gutter-line-height': `calc(var(--text-content) * ${scale} * ${ORG_HEADING_LEADING})`,
          '--org-gutter-heading-size': `calc(var(--text-content) * ${scale})`,
          // A heading owns no fallback top padding unless it receives one below.
          '--org-gutter-padding-top': '0px',
        },
      ];
    }),
  ),
  '.cm-org-gutter-gap-before': {
    '--org-gutter-padding-top':
      'calc(var(--org-gutter-heading-size, var(--text-content)) * 0.62)',
  },
  /* A source without blank lines still gets a quiet, bounded fallback. */
  '.cm-org-heading-gap-before': { paddingTop: `${ORG_HEADING_GAP_BEFORE_EM}em` },
  '.cm-org-heading-gap-after': { paddingBottom: `${ORG_HEADING_GAP_AFTER_EM}em` },
  /*
   * The same visual steps the reading surface draws (`ADR-0057`), taken from one
   * list: a heading that is 1.32em while written and 1.18em while read would be
   * two answers to what level it is.
   */
  ...Object.fromEntries(
    ORG_HEADING_EM.map((size, index) => [
      `.cm-org-heading-${index + 1}`,
      // The reading surface's own ratio (`org-heading.ts`), not the body's
      // 30.6px: a heading keeps one height whichever surface draws it
      // (`ADR-0289`).
      { fontSize: size, lineHeight: ORG_HEADING_LEADING },
    ]),
  ),
};

const orgTheme = EditorView.theme(ORG_EDITOR_THEME);

/**
 * Replaces the document and restores a selection.
 *
 * Structural edits are applied to the whole text because the pure helpers in
 * `@orgdown/orgdown-core` work on text, not on editor transactions. Entries are
 * small, and keeping one implementation of indent and move is worth more than
 * avoiding a string copy.
 *
 * @param view - Editor view.
 * @param text - New document text.
 * @param anchor - Selection anchor.
 * @param head - Selection head.
 */
const replaceDocument = (view: EditorView, text: string, anchor: number, head: number): void => {
  view.dispatch({
    changes: { from: 0, to: view.state.doc.length, insert: text },
    selection: { anchor, head },
  });
};

/**
 * Indents or outdents the selected lines.
 * @param view - Editor view.
 * @param direction - `1` to indent, `-1` to outdent.
 * @returns Always `true`, so Tab never moves focus out of the editor.
 */
const shiftIndent = (view: EditorView, direction: 1 | -1): boolean => {
  const text = view.state.doc.toString();
  const { from, to } = view.state.selection.main;
  const { fromLine, toLine } = lineRangeOfSelection(text, from, to);
  const next = direction === 1 ? indentLines(text, fromLine, toLine) : outdentLines(text, fromLine, toLine);

  if (next !== text) {
    // The caret follows the leading whitespace change on its own line.
    const before = text.split('\n')[fromLine] ?? '';
    const after = next.split('\n')[fromLine] ?? '';
    const shift = after.length - before.length;
    replaceDocument(view, next, from + shift, to + shift);
  }
  return true;
};

/**
 * Aligns the table the caret is in, and moves to the next cell.
 *
 * Org's Tab: inside a table the key tidies the columns and walks forward, so a
 * table can be filled in without ever touching the mouse. Outside one it
 * indents, which is what this editor has always done — the difference is
 * decided by the line under the caret, not by a mode.
 *
 * @param view - Editor view.
 * @param direction - `1` for the next cell, `-1` for the previous one.
 * @returns `true` when the caret was in a table, so the key did something.
 */
const alignTableAtCaret = (view: EditorView, direction: 1 | -1): boolean => {
  const text = view.state.doc.toString();
  const position = view.state.selection.main.head;
  const line = view.state.doc.lineAt(position);
  const aligned = alignTable(text, {
    line: line.number - 1,
    column: position - line.from,
  }, direction);
  if (aligned === null) {
    return false;
  }

  const anchor = offsetOfPosition(text, aligned.caret);
  replaceDocument(view, aligned.text, anchor, anchor);
  return true;
};

/**
 * Turns a line and column into an offset.
 * @param text - Document text.
 * @param position - Line and column.
 * @returns Character offset.
 */
const offsetOfPosition = (text: string, position: { line: number; column: number }): number => {
  const lines = text.split('\n');
  let offset = 0;
  for (let index = 0; index < position.line; index += 1) {
    offset += (lines[index]?.length ?? 0) + 1;
  }
  return offset + position.column;
};

/**
 * Moves the selected lines one position up or down.
 * @param view - Editor view.
 * @param direction - Direction to move.
 * @returns Always `true`.
 */
const shiftBlock = (view: EditorView, direction: 'up' | 'down'): boolean => {
  const text = view.state.doc.toString();
  const { from, to } = view.state.selection.main;
  const { fromLine, toLine } = lineRangeOfSelection(text, from, to);
  const next = moveLines(text, fromLine, toLine, direction);

  if (next !== text) {
    const lines = text.split('\n');
    const shift =
      direction === 'up'
        ? (lines[fromLine - 1]?.length ?? 0) + 1
        : -((lines[toLine + 1]?.length ?? 0) + 1);
    replaceDocument(view, next, from + shift, to + shift);
  }
  return true;
};

/**
 * Continues a list item when Enter is pressed inside one.
 *
 * Returns `false` for anything else, which leaves Enter to the browser: taking
 * over the key unconditionally would be the editor deciding how typing works,
 * and an input method needs Enter more than a list does.
 *
 * @param view - Editor view.
 * @returns `true` when the continuation was applied.
 */
const continueItemOnEnter = (view: EditorView): boolean => {
  const selection = view.state.selection.main;
  if (!selection.empty) {
    return false;
  }

  const next = continueList(view.state.doc.toString(), selection.from);
  if (next === null) {
    return false;
  }

  replaceDocument(view, next.text, next.caret, next.caret);
  return true;
};

/**
 * Opens the link under a modifier-click.
 *
 * The convention every editor shares: a plain click places the caret, and
 * Cmd/Ctrl-click follows the link. A target the application will not act on — an
 * unsafe scheme, a relative path — is left alone, so a click there is just a
 * click.
 *
 * @param event - The mouse event.
 * @param view - Editor view.
 * @param onOpenLink - Callback, when the caller provided one.
 * @returns `true` when the click was consumed.
 */
const openLinkUnderPointer = (
  event: MouseEvent,
  view: EditorView,
  onOpenLink: ((action: LinkAction) => void) | undefined,
  resolveName: ResolveNoteName,
): boolean => {
  if (onOpenLink === undefined || event.button !== 0 || !(event.metaKey || event.ctrlKey)) {
    return false;
  }

  const position = view.posAtCoords({ x: event.clientX, y: event.clientY });
  if (position === null) {
    return false;
  }

  const line = view.state.doc.lineAt(position);
  const link = linkAtOffset(line.text, position - line.from);
  const action = link === null ? null : classifyLink(link.target);
  if (action === null) {
    return false;
  }

  /*
   * A bare name is a note of that name (`ADR-0151`), and the caller is handed
   * the same reference every other surface hands it — one spelling of "that
   * note", wherever the link was written. A name this document's own `#+NAME:`
   * block claimed (`ADR-0018`) is not a note and not a jump either: the block is
   * already on screen, so a modifier-click there is just a click.
   */
  let target = action;
  if (action.kind === 'name') {
    const reference = referenceOf(
      action,
      structureOf(view.state).namedBlocks,
      resolveName,
    );
    if (reference === null) {
      return false;
    }
    target = { kind: 'internal', reference };
  }

  // No caret move, no text selection: the click was aimed at the link.
  event.preventDefault();
  onOpenLink(target);
  return true;
};

/**
 * Goes to the block a `((name))` reference names, in this document.
 *
 * The reading surface has always made a block reference a way to get to the
 * block it names (`ADR-0061`). With one editing surface, the same act has to
 * work while writing: the caret is where the reference is, so a modifier-click
 * keeps the plain click for placing the caret and follows the reference.
 *
 * @param event - The mouse event.
 * @param view - Editor view.
 * @returns `true` when the click was consumed.
 */
const revealBlockReferenceUnderPointer = (event: MouseEvent, view: EditorView): boolean => {
  if (event.button !== 0 || !(event.metaKey || event.ctrlKey)) {
    return false;
  }
  const position = view.posAtCoords({ x: event.clientX, y: event.clientY });
  if (position === null) {
    return false;
  }
  const text = view.state.doc.toString();
  const line = view.state.doc.lineAt(position);
  const offset = position - line.from;
  const token = tokenizeOrgLine(line.text, readTodoKeywords(text)).find(
    (candidate) =>
      candidate.kind === 'block-reference' && candidate.start <= offset && offset <= candidate.end,
  );
  if (token === undefined) {
    return false;
  }
  /*
   * The name is the same namespace a section link uses (`ADR-0018`): one
   * resolver, so a `((name))` and a `?section=name` land on the same line.
   */
  const landing = resolveAnchor(text, line.text.slice(token.start + 2, token.end - 2));
  if (landing === null) {
    return false;
  }
  event.preventDefault();
  const target = view.state.doc.line(landing.line + 1);
  view.dispatch({
    selection: { anchor: target.from },
    effects: EditorView.scrollIntoView(target.from, { y: 'center' }),
  });
  view.focus();
  return true;
};

/**
 * Builds the editor's extensions.
 *
 * @param callbacks - Returns the current save and cancel handlers.
 * @param decorations - How the text is drawn, which the caller owns because the
 *   mode can change while the editor is open (see {@link orgDecorations}).
 * @returns Extensions to install on a view.
 */
export const orgEditorExtensions = (
  callbacks: () => OrgEditorCallbacks,
  decorations: Extension,
  margin: EditorMarginOptions = {},
): readonly Extension[] => [
  orgStructure,
  orgTheme,
  stableLineHeight,
  /*
   * The document's keyword declaration, read once per change and shared by the
   * decorations below (`ADR-0024`), and its blocks (`ADR-0047`).
   */
  todoKeywords,
  decorations,
  /*
   * Code inside a `#+BEGIN_SRC` block is drawn as the language the block named
   * (`ADR-0052`), by the same module the reading surface uses.
   */
  orgCodeHighlighting(),
  // Folding by heading, and the gutter marker that says a heading can fold.
  ...orgFolding(margin),
  /*
   * Moving a block by hand: the handle, the drag, and the gap it would land in —
   * or the other note's tab it is dropped on (`ADR-0111`), which is why the
   * gesture is built with the callbacks rather than beside them.
   */
  ...orgBlockDrag(callbacks, margin),
  EditorView.lineWrapping,
  /*
   * The editor owns its own history, because the command registry hands it every
   * key inside `[data-org-editor]`. Without this, Cmd+Z in a block did nothing
   * at all: neither the journal's undo (deliberately skipped) nor the editor's.
   */
  history(),
  /*
   * A panel drawn over the editor — the note picker behind `[[` (`F-OE-009`) —
   * gets the keys first, and only while it is open: the callbacks answer
   * `false` when there is no menu, and then every key behaves as it always did.
   */
  Prec.highest(
    keymap.of(
      ['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].map((key) => ({
        key,
        run: () => callbacks().onMenuKey?.(key) ?? false,
      })),
    ),
  ),
  /*
   * The plain editing keys a text field has, and this editor did not.
   *
   * Everything above is this application's own vocabulary — a heading continues
   * a list, Tab indents, `Mod-Enter` saves — and none of it is what somebody
   * reaches for when the caret is in the middle of a paragraph: `PageUp` /
   * `PageDown`, `Home` / `End` with a modifier for the ends of the document,
   * `Ctrl`/`Option` with an arrow to move a word, `Ctrl`/`Option`+`Backspace` to
   * delete one, `Mod-A` to select the whole note. CodeMirror keeps those in its
   * own keymaps, and the editor was built without them, so a note that had grown
   * past a screen could only be navigated with the arrow keys and a mouse wheel,
   * and a `Ctrl+End` typed into it did nothing at all.
   *
   * They go **after** this application's bindings on purpose: CodeMirror tries
   * the earlier keymap first, and a binding that claims a key keeps it, so
   * `Enter` still continues a list and `Mod-Enter` still saves. What is left
   * over is the standard behaviour a writer already knows.
   */
  keymap.of([
    { key: 'Mod-z', preventDefault: true, run: undo },
    { key: 'Mod-Shift-z', preventDefault: true, run: redo },
    // The Windows habit for redo, which costs nothing to accept.
    { key: 'Mod-y', preventDefault: true, run: redo },
    { key: 'Enter', run: continueItemOnEnter },
    {
      key: 'Mod-Enter',
      preventDefault: true,
      run: () => {
        callbacks().onSave();
        return true;
      },
    },
    {
      key: 'Escape',
      run: () => {
        callbacks().onCancel();
        return true;
      },
    },
    // Tab indents instead of leaving the field, matching every outliner.
    // In a table it aligns the columns and moves to the next cell instead,
    // which is what Org does and why a table can be typed without a mouse.
    { key: 'Tab', run: (view) => alignTableAtCaret(view, 1) || shiftIndent(view, 1) },
    { key: 'Shift-Tab', run: (view) => alignTableAtCaret(view, -1) || shiftIndent(view, -1) },
    { key: 'Mod-Shift-ArrowUp', run: (view) => shiftBlock(view, 'up') },
    { key: 'Mod-Shift-ArrowDown', run: (view) => shiftBlock(view, 'down') },
    // CodeMirror's own folding keys, declared beside everything else this
    // editor binds rather than in a second place.
    ...foldKeymap,
    ...defaultKeymap,
    ...historyKeymap,
  ]),
  // Clicking away saves, which is what the text field used to do.
  EditorView.domEventHandlers({
    mousedown: (event, view) => {
      // A block reference names a place in this document, so it is followed
      // here rather than through the page's routing (`ADR-0061`).
      if (revealBlockReferenceUnderPointer(event, view)) {
        return true;
      }
      return openLinkUnderPointer(
        event,
        view,
        callbacks().onOpenLink,
        callbacks().resolveName ?? slugOfName,
      );
    },
    blur: (event) => {
      /*
       * A blur from a surface that is no longer on the page is not the user
       * leaving the field: it is the editor being taken away, which is what a
       * development-mode double mount does. Saving on it would close an editor
       * that had only just opened — clicking an entry flashed it open and shut.
       */
      if (event.target instanceof Node && !event.target.isConnected) {
        return false;
      }
      callbacks().onSave();
      return false;
    },
  }),
];
