/**
 * Moving a block with the mouse (`F-CI-003` US3, `ADR-0094`).
 *
 * The keyboard can already move a block a line at a time
 * (`Mod-Shift-ArrowUp`/`ArrowDown` over `moveLines`). What a hand wants is the
 * other thing: pick a block up, see where it would land, and put it down — which
 * is three answers the editor has to give:
 *
 * * **what** is being lifted, which is `blockRangeAt`'s answer and belongs to the
 *   document rather than to this module;
 * * **where** it would land, which is `dropIndex`'s answer: the gap above or
 *   below the block the pointer is over, and no move at all when that gap is the
 *   one the block is already in;
 * * **what it looks like on the way**, which is this module: the lifted lines
 *   held back, and a line drawn in the gap it would fall into.
 *
 * Nothing is written until the pointer is released, and then it is written **in
 * one transaction** — the block is lifted out and put down in the same edit, so
 * one `Cmd+Z` puts the note back the way it was (`F-CI-003` US3 AC5). The change
 * itself is the narrowest one that turns the old text into the new text: the
 * editor's folding, its decorations and the caret all live through it, which a
 * whole-document replacement would not survive.
 */

import {
  EditorSelection,
  RangeSet,
  StateEffect,
  StateField,
  type EditorState,
  type Extension,
  type Text,
} from '@codemirror/state';
import {
  Decoration,
  EditorView,
  GutterMarker,
  gutter,
  type DecorationSet,
} from '@codemirror/view';
import {
  blockRangeAround,
  blockRangeAt,
  blockStartLines,
  copyRange,
  documentPreambleEndLine,
  dropIndex,
  dropSlot,
  moveRange,
  readDocumentMetadata,
  type LineRange,
} from '@orgdown/orgdown-core';
import {
  clearNoteUnderPointer,
  markNoteUnderPointer,
} from '@/shared/lib/drag/note-drop-target';
import { scrollStep, scrollerUnder } from '@/shared/lib/drag/auto-scroll';
import { blockGrip } from '../ui/block-grip';
import type { EditorMarginOptions } from './editor-margin';

/**
 * What the block drag asks the page it is drawn in (`ADR-0111`).
 *
 * Narrow on purpose: the drag needs to know which note it is in and who to tell
 * when a block is carried out of it, and nothing else about the page. The
 * editor's own callback bundle satisfies this, so no import runs the other way.
 */
export interface BlockDragCallbacks {
  /** The note this editor is writing, so a block cannot be carried to itself. */
  readonly noteSlug?: string;
  /**
   * Carries a block to another note, when one is dropped on its tab.
   *
   * @param note - The note the block was dropped on.
   * @param range - The lines the hand lifted.
   * @param copy - Whether the hand was holding Option: the source keeps its copy.
   */
  readonly onMoveBlockToNote?: (note: string, range: LineRange, copy: boolean) => void;
}

/** A drag in flight: what is being moved, and the gap it would land in. */
interface BlockDrag {
  /** The lines that were picked up. */
  readonly dragged: LineRange;
  /** The line the block would be inserted before, or `null` for "nowhere". */
  readonly target: number | null;
  /**
   * The note whose tab the pointer is over, or `null` (`ADR-0111`).
   *
   * A block dropped on another note's tab is carried *there* rather than moved
   * inside this document, so the two targets are exclusive: while a note is under
   * the pointer there is no gap in this document to draw.
   */
  readonly note: string | null;
  /**
   * Whether the drop copies instead of moving (`ADR-0112`).
   *
   * Apple's rule, and the reason it is read while the pointer moves as well as at
   * the drop: "hold the Option key while dragging" is a state the reader can
   * change their mind about mid-drag, and "If people stop holding Option before
   * dropping content in the same container, the drag operation results in a move"
   * (R71).
   */
  readonly copy: boolean;
}

/** Puts the drag in the state, or takes it away. */
const setBlockDrag = StateEffect.define<BlockDrag | null>();

/**
 * Whether a drag is happening, kept in the state so that *drawing* it does not
 * have to be wired through the plugin: the decorations below read this field the
 * same way every other decoration in this editor reads the document.
 */
const blockDrag = StateField.define<BlockDrag | null>({
  create: () => null,
  update: (value, transaction) => {
    for (const effect of transaction.effects) {
      if (effect.is(setBlockDrag)) {
        return effect.value;
      }
    }
    /*
     * An edit ends a drag: the lines it named may not be the same lines any
     * more, and a highlight pointing at the wrong block is worse than none.
     */
    return transaction.docChanged ? null : value;
  },
});

/** The lines being dragged, drawn as held back. */
const draggedLine = Decoration.line({ class: 'cm-org-drag-source' });
/** The gap the block would land in, drawn at the top or the foot of a line. */
const dropAbove = Decoration.line({ class: 'cm-org-drop-above' });
const dropBelow = Decoration.line({ class: 'cm-org-drop-below' });
/**
 * The same gap, when the drop would copy (`ADR-0112`).
 *
 * A different line rather than a different colour: a copy keeps the block where
 * it was, and the one thing the reader has to know while deciding is *which of
 * the two this is*. The theme draws it dashed.
 */
const copyAbove = Decoration.line({ class: 'cm-org-drop-above cm-org-drop-copy' });
const copyBelow = Decoration.line({ class: 'cm-org-drop-below cm-org-drop-copy' });

/**
 * The way the drag looks: held-back lines, and the gap it would fall into.
 *
 * @param state - Editor state.
 * @returns The decorations for the drag in flight.
 */
const dragDecorations = (state: EditorState): DecorationSet => {
  const drag = state.field(blockDrag, false);
  if (drag === null || drag === undefined) {
    return Decoration.none;
  }

  const ranges: { readonly from: number; readonly value: Decoration }[] = [];
  for (let line = drag.dragged.from; line <= drag.dragged.to; line += 1) {
    if (line >= 0 && line < state.doc.lines) {
      ranges.push({ from: state.doc.line(line + 1).from, value: draggedLine });
    }
  }

  if (drag.target !== null) {
    const above = drag.copy ? copyAbove : dropAbove;
    const below = drag.copy ? copyBelow : dropBelow;
    if (drag.target >= state.doc.lines) {
      ranges.push({ from: state.doc.line(state.doc.lines).from, value: below });
    } else if (drag.target >= 0) {
      ranges.push({ from: state.doc.line(drag.target + 1).from, value: above });
    }
  }

  ranges.sort((left, right) => left.from - right.from);
  return Decoration.set(
    ranges.map((range) => range.value.range(range.from)),
    true,
  );
};

class BlockGrip extends GutterMarker {
  private readonly line: string;
  private readonly gapBefore: boolean;

  /**
   * @param line - The source line the handle belongs to.
   * @param gapBefore - Whether a heading line received its fallback top gap.
   */
  constructor(line: string, gapBefore: boolean) {
    super();
    this.line = line;
    this.gapBefore = gapBefore;
  }

  /**
   * @param other - Marker to compare with.
   * @returns Whether both handles draw at the same first-row geometry.
   */
  override eq(other: GutterMarker): boolean {
    return (
      other instanceof BlockGrip &&
      other.line === this.line &&
      other.gapBefore === this.gapBefore
    );
  }

  override toDOM(): HTMLElement {
    return blockGrip(this.line, this.gapBefore);
  }
}

/**
 * Where every block starts, remembered per document.
 *
 * `state.doc` is a `Text` — immutable, and the same object until the document
 * changes — so a `WeakMap` is the whole cache. Without it the gutter would walk
 * the document again on every scroll, which is the one thing a long note cannot
 * afford (`F-CI-003` US3 AC6).
 */
const startsCache = new WeakMap<Text, readonly number[]>();
const blockStartsOf = (doc: Text): readonly number[] => {
  const cached = startsCache.get(doc);
  if (cached !== undefined) {
    return cached;
  }
  const text = doc.toString();
  const metadata = readDocumentMetadata(text);
  const preambleEnd = documentPreambleEndLine(text);
  const nonMovable = new Set<number>();
  for (const [line, raw] of text.split('\n').entries()) {
    if (
      line < preambleEnd ||
      /^\s*#\+(?:TITLE|SUBTITLE):/iu.test(raw)
    ) {
      nonMovable.add(line);
    }
  }
  for (const entry of metadata.entries) {
    if (entry.kind === 'comment') {
      nonMovable.add(entry.line);
      continue;
    }
    if (entry.kind === 'drawer') {
      nonMovable.add(entry.startLine);
      continue;
    }
    /*
     * A block opener is the handle for the block as a whole. Every other
     * keyword describes something else and must not become a draggable prose
     * block of its own.
     */
    if (!entry.key.toUpperCase().startsWith('BEGIN_')) {
      nonMovable.add(entry.line);
    }
  }
  const computed = blockStartLines(text).filter((line) => !nonMovable.has(line));
  startsCache.set(doc, computed);
  return computed;
};

/** One inclusive range of zero-based source lines. */
export interface LineRangeBounds {
  readonly from: number;
  readonly to: number;
}

/**
 * Selects the block starts that fall inside visible line ranges.
 *
 * `blockStartsOf` is remembered per document, but filtering all of its entries
 * on every caret transaction still made a long document pay for blocks far
 * outside the viewport. Block starts are sorted, so two binary searches find
 * the visible slice without asking the document to resolve each distant line.
 *
 * @param starts - Sorted zero-based block start lines.
 * @param ranges - Visible line ranges, sorted and non-overlapping.
 * @returns The block starts in those ranges, in source order.
 */
export const blockStartsInLineRanges = (
  starts: readonly number[],
  ranges: readonly LineRangeBounds[],
): readonly number[] => {
  const visible: number[] = [];

  for (const range of ranges) {
    let low = 0;
    let high = starts.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if ((starts[middle] as number) < range.from) {
        low = middle + 1;
      } else {
        high = middle;
      }
    }

    for (let index = low; index < starts.length; index += 1) {
      const line = starts[index] as number;
      if (line > range.to) {
        break;
      }
      visible.push(line);
    }
  }

  return visible;
};

/**
 * The offset a line starts at.
 *
 * @param text - A whole document.
 * @param line - Zero-based line index.
 * @returns The offset of that line's first character.
 */
const offsetOfLine = (text: string, line: number): number => {
  const lines = text.split('\n');
  let offset = 0;
  for (let index = 0; index < line && index < lines.length; index += 1) {
    offset += (lines[index] ?? '').length + 1;
  }
  return offset;
};

/**
 * The one change that turns one text into another, as narrow as it can be.
 *
 * Found by keeping the common head and the common tail: everything between them
 * is what actually changed. A move therefore rewrites the stretch between the
 * block's old place and its new one, and nothing else — the text the user did
 * not touch stays byte for byte, which is `ADR-0002`'s rule applied to a
 * keystroke's worth of document.
 *
 * @param before - The text as it is.
 * @param after - The text as it should be.
 * @returns A change to dispatch.
 */
export const narrowestChange = (
  before: string,
  after: string,
): { readonly from: number; readonly to: number; readonly insert: string } => {
  const shortest = Math.min(before.length, after.length);
  let head = 0;
  while (head < shortest && before[head] === after[head]) {
    head += 1;
  }
  let tail = 0;
  while (
    tail < shortest - head &&
    before[before.length - 1 - tail] === after[after.length - 1 - tail]
  ) {
    tail += 1;
  }
  return {
    from: head,
    to: before.length - tail,
    insert: after.slice(head, after.length - tail),
  };
};

/**
 * The block under a pair of viewport coordinates, and which half of it.
 *
 * @param view - The editor.
 * @param x - Pointer x, in viewport coordinates.
 * @param y - Pointer y, in viewport coordinates.
 * @returns The anchor block and the half, or `null` when the pointer is off the
 *   document.
 */
const anchorAt = (
  view: EditorView,
  x: number,
  y: number,
): { readonly range: LineRange; readonly half: 'top' | 'bottom' } | null => {
  const position = view.posAtCoords({ x, y });
  if (position === null) {
    return null;
  }
  const line = view.state.doc.lineAt(position);
  const range = blockRangeAt(view.state.doc.toString(), line.number - 1);
  if (range === null) {
    return null;
  }

  /*
   * The middle of the *line*, measured rather than assumed: a wrapped line is
   * taller than a short one, and the drop has to follow what the eye sees.
   */
  const top = view.coordsAtPos(line.from);
  const bottom = view.coordsAtPos(line.to);
  if (top === null || bottom === null) {
    return null;
  }
  return { range, half: y > (top.top + bottom.bottom) / 2 ? 'bottom' : 'top' };
};

/**
 * The gesture, as the gutter's own event handlers.
 *
 * It has to live on the **gutter** rather than on the editor's content: the
 * handle is outside the document's DOM, and CodeMirror delivers a plugin's own
 * event handlers to the content, so a pointerdown on a handle would never reach
 * them. The gesture then captures the pointer on the handle, which is what keeps
 * the moves coming while the pointer is over the text it is dragging through.
 */
const dragOf = (view: EditorView): BlockDrag | null =>
  view.state.field(blockDrag, false) ?? null;

/**
 * Whether an event carries the things a pointer gesture needs.
 *
 * Narrowed by shape rather than with `instanceof`: the gutter's handlers are
 * typed for a plain `Event`, and an environment without a `PointerEvent`
 * constructor (jsdom, some embedded web views) would turn the check into a
 * `ReferenceError` instead of a `false`.
 *
 * @param event - The DOM event.
 * @returns `true` when it is a pointer event.
 */
const asPointer = (event: Event): event is PointerEvent =>
  typeof (event as PointerEvent).pointerId === 'number' && 'clientX' in event;

/**
 * Lifts the block whose handle was pressed.
 *
 * @param view - The editor.
 * @param event - The pointer down.
 * @returns Whether the gesture was taken.
 */
const beginDrag = (view: EditorView, event: PointerEvent): boolean => {
  const target = event.target;
  if (!(target instanceof Element) || target.closest('.cm-org-grip') === null) {
    return false;
  }
  const position = view.posAtCoords({ x: event.clientX, y: event.clientY });
  const line = position === null ? null : view.state.doc.lineAt(position).number - 1;
  const text = view.state.doc.toString();
  const pressed = line === null ? null : blockRangeAt(text, line);
  if (pressed === null || line === null) {
    return false;
  }

  /*
   * A handle carries **the blocks the selection touches**, not only its own
   * (`US-OE-001.5`, `ADR-0114`): a text editor's multi-select is the selection,
   * so three picked-out paragraphs move as three. The pressed block has to be
   * part of that selection — a stale selection somewhere else is not what the
   * hand just grabbed.
   */
  const selection = view.state.selection.main;
  /** The block a line is in, by its own number. */
  const blockAt = (at: number): LineRange | null =>
    blockRangeAround(text, at, at);
  /** The whole-line span an offset is inside. */
  const spanOf = (offset: number): LineRange | null => {
    const at = view.state.doc.lineAt(offset).number - 1;
    return blockAt(at);
  };

  let dragged = pressed;
  if (event.shiftKey) {
    /*
     * Shift on a handle extends the pick to this block, the way it does in a
     * list: the anchor is wherever the caret already was, so "shift-click down
     * the margin" is how several blocks are chosen without dragging across text.
     */
    /*
     * The anchor is the caret, exactly as it is for a shift-click in the text:
     * a caret *is* a position, and extending from it is what the editor already
     * does one character at a time.
     */
    const anchorLine = view.state.doc.lineAt(selection.anchor).number - 1;
    dragged = blockRangeAround(text, anchorLine, line) ?? pressed;

    const from = offsetOfLine(text, dragged.from);
    const to = Math.min(offsetOfLine(text, dragged.to + 1) - 1, text.length);
    view.dispatch({ selection: EditorSelection.range(from, Math.max(from, to)) });
  } else if (!selection.empty) {
    const first = spanOf(selection.from);
    const last = spanOf(selection.to);
    const touching =
      first === null || last === null
        ? null
        : { from: Math.min(first.from, last.from), to: Math.max(first.to, last.to) };
    if (touching !== null && touching.from <= line && line <= touching.to) {
      dragged = touching;
    }
  }

  /*
   * The gesture is ours now: without `preventDefault` the browser starts a text
   * selection, and without the capture the moves stop arriving the moment the
   * pointer leaves the margin — which is immediately, since what is being
   * dragged is the text on the other side of it.
   */
  event.preventDefault();
  const handle = target.closest('.cm-org-grip');
  if (handle instanceof Element) {
    /*
     * Wrapped because capture is a promise the platform may refuse: an inactive
     * pointer id throws, and jsdom does not implement it at all. A drag without
     * capture still works while the pointer stays over the margin, which is
     * better than a handle that throws when it is pressed.
     */
    try {
      handle.setPointerCapture(event.pointerId);
    } catch {
      // The gesture continues without capture.
    }
  }
  view.dispatch({ effects: setBlockDrag.of({ dragged, target: null, note: null, copy: false }) });
  return true;
};

/**
 * Follows the pointer, and says which gap it is over.
 *
 * @param view - The editor.
 * @param event - The pointer move.
 * @param callbacks - The page's answers.
 * @returns Whether the move was part of a drag.
 */
/** Where the pointer is, and whether the modifier is down (`ADR-0112`). */
interface DragPoint {
  readonly x: number;
  readonly y: number;
  readonly alt: boolean;
}

/**
 * Says where the dragged block would land, given a pointer position.
 *
 * Separate from the event that carries the position because a drag scrolls: when
 * the content moves under a pointer that did not, the gap it names has to be
 * asked again (see `orgBlockDrag`), and that question has coordinates rather than
 * an event.
 *
 * @param view - The editor.
 * @param point - Where the pointer is.
 * @param callbacks - The page's answers.
 * @returns Whether a drag was in flight.
 */
const updateDrag = (
  view: EditorView,
  point: DragPoint,
  callbacks: () => BlockDragCallbacks,
): boolean => {
  const drag = dragOf(view);
  if (drag === null) {
    return false;
  }

  /*
   * A tab is a place a block can land (`ADR-0111`): the pointer is over another
   * note's tab, so there is nothing to draw *here* and the drop will be carried
   * out of this document.
   *
   * Option decides whether the source keeps its copy (`ADR-0112`), and both the
   * gap and the tab say which of the two is about to happen.
   */
  const copy = point.alt;
  const note = markNoteUnderPointer(
    point.x,
    point.y,
    callbacks().noteSlug ?? null,
    copy ? 'copy' : 'move',
  );
  const anchor = note === null ? anchorAt(view, point.x, point.y) : null;
  const target =
    anchor === null
      ? null
      : copy
        ? // A copy may land exactly where the original is: that is a duplication.
          dropSlot(anchor.range, anchor.half)
        : dropIndex(drag.dragged, anchor.range, anchor.half);
  view.dispatch({ effects: setBlockDrag.of({ dragged: drag.dragged, target, note, copy }) });
  return true;
};

/**
 * The pointer moved while a block was in the air.
 *
 * @param view - The editor.
 * @param event - The pointer move.
 * @param callbacks - The page's answers.
 * @returns Whether the move was part of a drag.
 */
const moveDrag = (
  view: EditorView,
  event: PointerEvent,
  callbacks: () => BlockDragCallbacks,
): boolean => {
  if (dragOf(view) === null) {
    return false;
  }
  event.preventDefault();
  return updateDrag(view, { x: event.clientX, y: event.clientY, alt: event.altKey }, callbacks);
};

/**
 * Puts the block down, in one edit, or lets go of it.
 *
 * @param view - The editor.
 * @param keeps - Whether the block should be written where it was dropped.
 * @param callbacks - The page's answers.
 * @returns Whether the gesture was finished.
 */
const endDrag = (
  view: EditorView,
  keeps: boolean,
  callbacks: () => BlockDragCallbacks,
): boolean => {
  const drag = dragOf(view);
  if (drag === null) {
    return false;
  }
  clearNoteUnderPointer();

  /*
   * Dropped on another note's tab: the block does not move inside this document
   * at all, so the drag ends here and the page carries it across — the same act
   * the "move this block to another note" command performs, with the range the
   * hand lifted rather than the one the caret happens to be in.
   */
  if (drag.note !== null) {
    view.dispatch({ effects: setBlockDrag.of(null) });
    if (keeps) {
      callbacks().onMoveBlockToNote?.(drag.note, drag.dragged, drag.copy);
    }
    return true;
  }

  const before = view.state.doc.toString();
  const moved =
    keeps && drag.target !== null
      ? drag.copy
        ? copyRange(before, drag.dragged, drag.target)
        : moveRange(before, drag.dragged, drag.target)
      : null;

  if (moved === null || moved.text === before) {
    view.dispatch({ effects: setBlockDrag.of(null) });
    return true;
  }

  /*
   * The caret follows the block. A move whose result the user has to scroll to
   * find is a move they will not trust, so the cursor goes where the block
   * landed — in the new document, which is the coordinate a selection is given
   * in.
   */
  view.dispatch({
    changes: narrowestChange(before, moved.text),
    selection: { anchor: offsetOfLine(moved.text, moved.from) },
    effects: setBlockDrag.of(null),
  });
  return true;
};

/**
 * Everything block dragging adds to the editor: the handle, the state, the way
 * it looks, and the gesture.
 *
 * @param callbacks - The page's answers, read at the moment they are needed: the
 *   note being written can change while one editor stays open.
 * @param options - Whether this surface draws its margin. Without one there is
 *   no column for the handle to live in, so the gesture has nowhere to start and
 *   is left out with the gutter (`ADR-0121`).
 * @returns Extensions to install on a view.
 */
export const orgBlockDrag = (
  callbacks: () => BlockDragCallbacks,
  options: EditorMarginOptions = {},
): readonly Extension[] => {
  /*
   * The scroll this editor's drag is doing, if any.
   *
   * Beside the extensions rather than in the editor's state: it is a property of
   * the gesture in flight — one drag at a time, on one editor — and nothing draws
   * it. The frame function re-asks everything each tick, so the only thing kept
   * between ticks is the pointer's own position.
   */
  let frame: number | null = null;
  let point: DragPoint = { x: 0, y: 0, alt: false };

  const stopScrolling = (): void => {
    if (frame !== null) {
      globalThis.cancelAnimationFrame?.(frame);
      frame = null;
    }
  };

  /**
   * One frame of edge scrolling, and the next one.
   *
   * Re-asked rather than accumulated: the scroller under the pointer can change
   * (the drag may move from the document to the rail), and the pointer can leave
   * the margin, which is how the scroll stops without anybody telling it to.
   *
   * @param view - The editor the drag belongs to.
   */
  const scrollFrame = (view: EditorView): void => {
    frame = null;
    const scroller = scrollerUnder(point.x, point.y);
    if (scroller === null) {
      return;
    }
    const box = scroller.getBoundingClientRect();
    const step = scrollStep(point.y, box.top, box.bottom);
    if (step === 0) {
      return;
    }

    scroller.scrollTop += step;
    /*
     * The content moved under a pointer that did not, so the gap it names has to
     * be asked again: without this the line would stay where it was drawn and the
     * block would land somewhere the reader never pointed at.
     */
    updateDrag(view, point, callbacks);
    frame = globalThis.requestAnimationFrame?.(() => {
      scrollFrame(view);
    }) ?? null;
  };

  /** Keeps a frame in flight while the pointer is near an edge. */
  const scrollWithDrag = (view: EditorView, at: DragPoint): void => {
    point = at;
    if (frame === null) {
      frame = globalThis.requestAnimationFrame?.(() => {
        scrollFrame(view);
      }) ?? null;
    }
  };

  /** The handle's column, which is also where the gesture starts. */
  const handleGutter = gutter({
    class: 'cm-org-blockGutter',
    markers: (view) => {
      const doc = view.state.doc;
      const visibleLineRanges = view.visibleRanges.map(
        (range): LineRangeBounds => ({
          from: doc.lineAt(range.from).number - 1,
          to: doc.lineAt(range.to).number - 1,
        }),
      );
      const ranges = blockStartsInLineRanges(blockStartsOf(doc), visibleLineRanges)
        /*
         * A blank line has no handle: it is a block, and dropping something
         * beside it is how a paragraph gets air around it, but there is nothing
         * to pick up.
         */
        .filter((line) => line + 1 <= doc.lines && doc.line(line + 1).text.trim() !== '')
        .map((line) => {
          const source = doc.line(line + 1);
          const gapBefore = source.number > 1 && doc.line(source.number - 1).text.trim() !== '';
          return new BlockGrip(source.text, gapBefore).range(source.from);
        });
      return RangeSet.of(ranges, true);
    },
    domEventHandlers: {
      /*
       * The gutter's handlers are called with the line's own block as the second
       * argument, which this gesture has no use for: what is being dragged was
       * decided when the handle was pressed, and the pointer's position decides
       * the rest.
       */
      pointerdown(view, _line, event) {
        return asPointer(event) && beginDrag(view, event);
      },
      pointermove(view, _line, event) {
        if (!asPointer(event) || !moveDrag(view, event, callbacks)) {
          return false;
        }
        scrollWithDrag(view, { x: event.clientX, y: event.clientY, alt: event.altKey });
        return true;
      },
      pointerup(view, _line, event) {
        stopScrolling();
        return asPointer(event) && endDrag(view, true, callbacks);
      },
      pointercancel(view, _line, event) {
        stopScrolling();
        return asPointer(event) && endDrag(view, false, callbacks);
      },
    },
  });

  return [
    blockDrag,
    ...(options.gutters === false ? [] : [handleGutter]),
    EditorView.decorations.compute([blockDrag, 'doc'], (state) => dragDecorations(state)),
  ];
};
