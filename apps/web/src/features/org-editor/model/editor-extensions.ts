import {
  Decoration,
  EditorView,
  ViewPlugin,
  keymap,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, redo, undo } from '@codemirror/commands';
import { foldKeymap } from '@codemirror/language';
import {
  Prec,
  RangeSetBuilder,
  StateField,
  type EditorState,
  type Extension,
} from '@codemirror/state';
import {
  alignTable,
  blockPanelOf,
  continueList,
  inducedIncludeLevel,
  indentLines,
  linkAtOffset,
  moveLines,
  namedBlockNames,
  outdentLines,
  readTodoKeywords,
  resolveAnchor,
  tokenizeOrgLine,
  type LineRange,
  type TodoKeywordSet,
} from '@orgdown/orgdown-core';
import { ORG_TOKEN_CLASSES } from '@/shared/components/org-token-classes';
import { classifyLink, type LinkAction } from '@/shared/lib/org/classify-link';
import { slugOfName, type ResolveNoteName } from '@/shared/lib/org/note-names';
import type { EditorMode } from '@/shared/lib/settings/editor-mode';
import { lineRangeOfSelection } from '@/shared/lib/text/selection-line-range';
import { LinkLabelWidget } from '../ui/link-label-widget';
import { BlockLabelWidget } from '../ui/block-label-widget';
import { BulletWidget } from '../ui/bullet-widget';
import { ValueWidget } from '../ui/value-widget';
import { PropertiesWidget } from '../ui/properties-widget';
import { MetadataWidget } from '../ui/metadata-widget';
import { ORG_BLOCK_CLASSES } from '@/shared/components/org-block-classes';
import { ORG_HEADING_EM, ORG_HEADING_LEADING } from '@/shared/components/org-heading';
import { TableWidget } from '../ui/table-widget';
import { MediaWidget } from '../ui/media-widget';
import { OrgCheckboxWidget } from '../ui/checkbox-widget';
import { collectTokenRanges } from './highlight';
import { orgCodeHighlighting } from './code-highlight';
import { orgFolding } from './folding';
import { orgBlockDrag } from './block-drag';
import type { EditorMarginOptions } from './editor-margin';
import { EmbedWidget } from '../ui/embed-widget';
import { IncludeWidget } from '../ui/include-widget';
import {
  headingLevelOf,
  hiddenSpans,
  previewBlocks,
  previewSpans,
  referenceOf,
  type PreviewBlock,
  type PreviewSpan,
} from './live-preview';
import type { WidgetHost } from './widget-host';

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
    transaction.docChanged ? readTodoKeywords(transaction.state.doc.toString()) : value,
});

/** A file-level directive, which is metadata rather than document prose. */
const DOCUMENT_DIRECTIVE = /^\s*#\+[A-Za-z0-9_-]+:/u;

/** A decoration and where it goes, before the sets are built. */
interface PendingDecoration {
  readonly from: number;
  readonly to: number;
  readonly decoration: Decoration;
  /**
   * Ordering weight for decorations that start at the same offset.
   *
   * A line decoration has to be added before anything else on that line, and a
   * replacement has to be added before a mark that starts with it; the builder
   * rejects a set that arrives out of order, so the order is stated here rather
   * than left to the shape of the loop.
   */
  readonly rank: number;
}

/**
 * What stands in the place of one piece of syntax.
 *
 * The switch is exhaustive over {@link PreviewSpan} on purpose: a new kind of
 * span should be a compile error here rather than a line that silently draws
 * nothing.
 *
 * @param span - What live preview decided about one piece of a line.
 * @param at - Where it starts in the document, which a checkbox needs so it can
 *   find its line again after edits above it.
 * @param media - Where to send an attachment for drawing, when the host can
 *   draw one.
 * @returns The decoration that replaces the syntax.
 */
const livePreviewDecoration = (
  span: PreviewSpan,
  at: number,
  drawing: EditorDrawing,
): Decoration => {
  switch (span.kind) {
    case 'embed':
      /*
       * One card, two hosts: the same component the reading surface portals in
       * (`F-OE-006`, `ADR-0095`). A second card drawn here would be a second
       * answer to when a video loads.
       */
      return Decoration.replace({ widget: new EmbedWidget(span.embed, drawing.host) });
    case 'hide':
      return Decoration.replace({});
    case 'label':
      return Decoration.replace({
        widget: new LinkLabelWidget(span.label, span.isExternal, span.reference),
      });
    case 'media':
      /*
       * With no renderer to draw an attachment, a name is what is left: an
       * empty span would be a link the user can no longer see, and hiding it
       * would be the editor losing their attachment.
       */
      return drawing.canDrawAttachments
        ? Decoration.replace({ widget: new MediaWidget(span.path, span.label, drawing.host) })
        : Decoration.replace({ widget: new LinkLabelWidget(span.label ?? span.path, false) });
    case 'checkbox':
      return Decoration.replace({ widget: new OrgCheckboxWidget(at, span.state) });
    case 'bullet':
      // The marker the reading surface already draws as a bullet (`ADR-0053`).
      return Decoration.replace({ widget: new BulletWidget() });
    case 'value':
      /*
       * A value's shape is drawn by the same map the reading surface's chips
       * come from, so a spoken moment cannot be one colour here and another
       * there (`ADR-0257`).
       */
      return Decoration.replace({ widget: new ValueWidget(span.text, span.className) });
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
  /**
   * Whether metadata and drawers are folded to locators for the information
   * margin. Off for editors that are not a full document.
   */
  readonly drawMetadata?: boolean;
}

const buildDecorations = (
  view: EditorView,
  mode: EditorMode,
  drawing: EditorDrawing,
  covered: readonly { readonly from: number; readonly to: number }[],
  activeBlocks: readonly { readonly from: number; readonly to: number }[],
): DecorationSets => {
  const keywords = view.state.field(todoKeywords);
  const selection = view.state.selection.ranges.map((range) => ({
    from: range.from,
    to: range.to,
  }));
  const marks: PendingDecoration[] = [];
  const replaced: PendingDecoration[] = [];
  const lines: PendingDecoration[] = [];

  /*
   * A bare `[[name]]` is a note of that name, unless this document's own
   * `#+NAME:` block claimed it (`ADR-0018`, `ADR-0151`) — and that question is
   * about the whole document, not the line. Read once per pass, and only when a
   * line that is on screen actually holds a link: the answer costs a pass over
   * the document, and most lines have nothing to ask about.
   */
  let documentNames: ReadonlySet<string> | null = null;
  const namesOfDocument = (): ReadonlySet<string> =>
    (documentNames ??= namedBlockNames(view.state.doc.toString()));

  for (const { from, to } of view.visibleRanges) {
    const start = view.state.doc.lineAt(from).from;
    const end = view.state.doc.lineAt(to).to;
    const text = view.state.doc.sliceString(start, end);

    /*
     * What live preview leaves out is decided before anything is drawn: a
     * character that is hidden must not also be marked, because the reader
     * would then be looking at a mark over nothing, and the two decorations
     * would claim the same range.
     */
    const hidden: PendingDecoration[] = [];
    if (mode !== 'source') {
      let lineFrom = start;
      for (const line of text.split('\n')) {
        const lineEnd = lineFrom + line.length;
        if (covered.some((range) => lineEnd >= range.from && lineFrom <= range.to)) {
          lineFrom = lineEnd + 1;
          continue;
        }

        const level = headingLevelOf(line, keywords);
        if (level !== null) {
          lines.push({
            from: lineFrom,
            to: lineFrom,
            decoration: Decoration.line({
              class: `cm-org-heading cm-org-heading-${Math.min(level, 6)}`,
            }),
            rank: 0,
          });
        }
        if (DOCUMENT_DIRECTIVE.test(line)) {
          lines.push({
            from: lineFrom,
            to: lineFrom,
            decoration: Decoration.line({ class: 'cm-org-directive' }),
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
          activeBlocks.some((range) => lineEnd >= range.from && lineFrom <= range.to) ||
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
          line.includes('[[') ? namesOfDocument() : undefined,
          drawing.resolveName ?? slugOfName,
          drawing.drawValues === true,
        );
        for (const span of hiddenSpans(spans, selectionOnLine)) {
          hidden.push({
            from: lineFrom + span.from,
            to: lineFrom + span.to,
            decoration: livePreviewDecoration(span, lineFrom + span.from, drawing),
            rank: 1,
          });
        }

        lineFrom += line.length + 1;
      }
      replaced.push(...hidden);
    }

    for (const range of collectTokenRanges(text, keywords)) {
      const absolute = { from: start + range.from, to: start + range.to };
      if (
        hidden.some((span) => absolute.from < span.to && absolute.to > span.from) ||
        covered.some((span) => absolute.from >= span.from && absolute.to <= span.to)
      ) {
        continue;
      }
      marks.push({
        ...absolute,
        decoration: Decoration.mark({ class: ORG_TOKEN_CLASSES[range.kind] }),
        rank: 2,
      });
    }
  }

  const ordered = [...lines, ...replaced, ...marks].sort(
    (a, b) => a.from - b.from || a.rank - b.rank || a.to - b.to,
  );
  const builder = new RangeSetBuilder<Decoration>();
  for (const entry of ordered) {
    builder.add(entry.from, entry.to, entry.decoration);
  }

  const atomicBuilder = new RangeSetBuilder<Decoration>();
  for (const entry of [...replaced].sort((a, b) => a.from - b.from || a.to - b.to)) {
    atomicBuilder.add(entry.from, entry.to, entry.decoration);
  }

  return { decorations: builder.finish(), atomic: atomicBuilder.finish() };
};

/**
 * Walks into a drawn block when the caret reaches its edge.
 *
 * A block replacement stands for the lines it covers, so CodeMirror's own
 * vertical motion steps over it: arrowing down from the line above a drawn
 * table lands *below* it, and the table stays drawn. That is not what someone
 * pressing Down means. This puts the caret at the block's near edge instead,
 * which reveals it — the same click-to-edit path, reachable from the keyboard
 * (`ADR-0047`).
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
  let target: number | null = null;
  view.state.field(field).decorations.between(0, view.state.doc.length, (from, to) => {
    if (direction === 1 && from < line.to) {
      return undefined;
    }
    if (direction === -1 && to > line.from) {
      return undefined;
    }

    /*
     * A drawn block can have blank lines around it. CodeMirror's vertical
     * motion treats those as part of the widget's height and can land on the
     * blank line on the *other* side, skipping the block entirely. Whitespace
     * is the only gap we may cross: a blank line carries no content to lose,
     * while a prose line must remain a stop.
     */
    const gap =
      direction === 1
        ? view.state.doc.sliceString(line.to, from)
        : view.state.doc.sliceString(to, line.from);
    if (!/^\s*$/u.test(gap)) {
      return undefined;
    }

    target = direction === 1 ? from : to;
    if (direction === 1) {
      return false;
    }
    return undefined;
  });

  if (target === null) {
    return false;
  }
  view.dispatch({ selection: { anchor: target } });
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
 * @returns The replacements, in document order.
 */
interface BlockDrawing {
  /** The block widget or fold drawn in place of source. */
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
}

const blockDecorations = (
  state: EditorState,
  mode: EditorMode,
  drawing: EditorDrawing,
): BlockDrawing => {
  const builder = new RangeSetBuilder<Decoration>();
  const active: { from: number; to: number }[] = [];
  for (const block of previewBlocks(
    state.doc.toString(),
    drawing.drawValues === true,
    drawing.drawMetadata === true,
  )) {
    /*
     * The caret's own block is source, exactly as the caret's own emphasis keeps
     * its markers: one rule, at whatever scale the thing has (`ADR-0047`).
     */
    const revealed = state.selection.ranges.some(
      (range) => range.from <= block.to && range.to >= block.from,
    );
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
        const from = state.doc.line(line + 1).from;
        builder.add(from, from, Decoration.line({ class: 'font-mono' }));
      }
    }

    if (mode === 'source') {
      continue;
    }

    /*
     * An include is drawn **under** its directive, and it is drawn whatever the
     * caret is doing: nothing is hidden when the caret is on that line, so there
     * is nothing to reveal (`F-OE-006` US5). Handled before the reveal rule for
     * that reason.
     */
    if (block.kind === 'include') {
      builder.add(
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
            inducedIncludeLevel(state.doc.toString(), state.doc.lineAt(block.from).number - 1),
            drawing.host,
          ),
        }),
      );
      continue;
    }

    if (revealed) {
      continue;
    }

    if (block.kind === 'information') {
      builder.add(
        block.from,
        block.to,
        Decoration.replace({
          block: true,
          widget: new MetadataWidget(
            block.label,
            block.closed,
            block.startLine,
            block.endLine,
            drawing.host,
          ),
        }),
      );
      continue;
    }

    if (block.kind === 'table') {
      builder.add(
        block.from,
        block.to,
        Decoration.replace({ block: true, widget: new TableWidget(block.table, drawing.host) }),
      );
      continue;
    }

    /*
     * A property drawer is metadata, and the reading surface has drawn it as
     * metadata since `ADR-0057`: the wrapping goes and the pairs stay. Drawn by
     * the same component here (`ADR-0257`), so a note cannot look like one
     * document while being read and another while being written around.
     */
    if (block.kind === 'properties') {
      builder.add(
        block.from,
        block.to,
        Decoration.replace({ block: true, widget: new PropertiesWidget(block.rows, drawing.host) }),
      );
      continue;
    }

    /*
     * A delimited block keeps its contents — they are the code, or the
     * quotation — and folds only its two marker lines away. The opening one
     * becomes a label, because which block this is and what language it holds
     * is worth knowing while reading the code (`ADR-0048`).
     */
    builder.add(
      block.startMarker.from,
      block.startMarker.to,
      Decoration.replace({ block: true, widget: new BlockLabelWidget(block.name, block.argument) }),
    );

    /*
     * The contents carry the panel: a line decoration per line, so the block
     * reads as one thing without any of its characters being hidden — and the
     * closing marker goes last, because the set has to be built in document
     * order.
     */
    const panel = blockPanelOf(block.name) ?? 'code';
    const lastContent = block.endMarker === null ? block.endLine : block.endLine - 1;
    for (let line = block.startLine + 1; line <= lastContent; line += 1) {
      const from = state.doc.line(line + 1).from;
      builder.add(
        from,
        from,
        Decoration.line({ class: `cm-org-block ${ORG_BLOCK_CLASSES[panel]}` }),
      );
    }

    if (block.endMarker !== null) {
      // The closing marker says nothing a reader needs: the block has visibly
      // ended, and the next line is the next line.
      builder.add(block.endMarker.from, block.endMarker.to, Decoration.replace({ block: true }));
    }
  }
  return { decorations: builder.finish(), active };
};

/**
 * Org syntax as it is written, or as it reads.
 *
 * @param mode - How the text is shown.
 * @param drawing - Where a widget that needs React hands its element.
 * @returns The extension to install.
 */
export const orgDecorations = (mode: EditorMode, drawing: EditorDrawing): Extension => {
  const blocks = StateField.define<BlockDrawing>({
    create: (state) => blockDecorations(state, mode, drawing),
    update: (value, transaction) =>
      transaction.docChanged ||
      !transaction.startState.selection.eq(transaction.state.selection)
        ? blockDecorations(transaction.state, mode, drawing)
        : value,
  });

  const plugin = ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      atomic: DecorationSet;

      constructor(view: EditorView) {
        ({ decorations: this.decorations, atomic: this.atomic } = buildDecorations(
          view,
          mode,
          drawing,
          coveredBy(view, blocks),
          view.state.field(blocks).active,
        ));
      }

      update(update: ViewUpdate) {
        /*
         * A selection change matters here for the same reason a document change
         * does: what is hidden depends on where the caret is, so moving the
         * caret into an emphasised word has to bring its markers back.
         */
        if (update.docChanged || update.viewportChanged || update.selectionSet) {
          ({ decorations: this.decorations, atomic: this.atomic } = buildDecorations(
            update.view,
            mode,
            drawing,
            coveredBy(update.view, blocks),
            update.view.state.field(blocks).active,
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
 * @param block - A block from {@link previewBlocks}.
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
 * The per-line pass has to leave them alone: a mark inside a replaced block
 * would be drawn over content nobody is looking at.
 *
 * @param view - Editor view.
 * @param field - The field holding the block decorations.
 * @returns The ranges, in document order.
 */
const coveredBy = (
  view: EditorView,
  field: StateField<BlockDrawing>,
): readonly { readonly from: number; readonly to: number }[] => {
  const ranges: { from: number; to: number }[] = [];
  view.state.field(field).decorations.between(0, view.state.doc.length, (from, to) => {
    ranges.push({ from, to });
  });
  return ranges;
};

/**
 * Structural styling only: colours and faces come from the design tokens, so
 * the editor cannot drift from the rest of the interface.
 *
 * Exported because two of its rules are decisions rather than paint — the text
 * face and the fold gutter (`ADR-0054`, `ADR-0055`) — and a decision that only
 * exists inside a call to `EditorView.theme` is one nobody can check.
 */
export const ORG_EDITOR_THEME: Parameters<typeof EditorView.theme>[0] = {
  '&': { backgroundColor: 'transparent' },
  '&.cm-focused': { outline: 'none' },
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
    caretColor: 'currentColor',
    fontFamily: 'var(--font-content-serif)',
    fontSize: 'var(--text-content)',
    lineHeight: 'var(--text-content--line-height)',
  },
  '.cm-line': { padding: '0' },
  /*
   * A portal draws the same component as the reading surface, including the
   * component's own vertical margins. Without a block formatting context those
   * margins collapse through the widget node, so CodeMirror measures a height
   * that excludes them and every following line's coordinate is wrong.
   */
  '.cm-org-portal-block': { display: 'flow-root' },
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
    color: 'var(--app-text-disabled)',
  },
  '.cm-foldGutter': { width: '0.9rem' },
  /*
   * The handle's gutter, beside the chevrons and drawn the same way: no
   * background, no divider, and a glyph that appears when the pointer is in it
   * (`ADR-0054`'s rule, applied to the second thing that lives in this margin).
   */
  '.cm-org-blockGutter': { width: '0.9rem' },
  '.cm-org-blockGutter .cm-gutterElement': {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '0',
  },
  '.cm-org-grip': {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '0.9rem',
    height: '0.9rem',
    borderRadius: '0.25rem',
    color: 'var(--app-text-disabled)',
    cursor: 'grab',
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
  '.cm-foldGutter .cm-gutterElement': {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '0',
  },
  '.cm-org-fold': {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '0.9rem',
    height: '0.9rem',
    borderRadius: '0.25rem',
    color: 'var(--app-text-disabled)',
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
  '.cm-org-heading': { fontWeight: '600' },
  /*
   * The same six steps the reading surface draws (`ADR-0057`), taken from one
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
    const reference = referenceOf(action, namedBlockNames(view.state.doc.toString()), resolveName);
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
  orgTheme,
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
