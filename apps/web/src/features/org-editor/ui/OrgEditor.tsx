import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
  type Ref,
} from 'react';
import { createPortal } from 'react-dom';
import {
  Compartment,
  EditorState,
  StateEffect,
  StateField,
  type Extension,
  type Text,
} from '@codemirror/state';
import {
  Decoration,
  EditorView,
  type DecorationSet,
} from '@codemirror/view';
import { tokenizeOrgLine, type LineRange } from '@orgdown/orgdown-core';
import type { LinkAction } from '@/shared/lib/org/classify-link';
import { slugOfName, type ResolveNoteName } from '@/shared/lib/org/note-names';
import type { EditorMode } from '@/shared/lib/settings/editor-mode';
import OrgTable from '@/shared/components/OrgTable';
import OrgText from '@/shared/components/OrgText';
import IncludedText from '@/shared/components/IncludedText';
import PropertyList from '@/shared/components/PropertyList';
import VideoEmbed from '@/shared/components/VideoEmbed';
import InlineDocumentSource, {
  SourceRangeToggle,
} from '@/features/document-metadata/components/InlineDocumentSource';
import { WidgetHost, type DocumentInformationSource } from '../model/widget-host';
import { forgetFocusedEditor, rememberFocusedEditor } from '../model/focused-editor';
import { snapshotOf, type OrgEditorSnapshot } from '../model/org-snapshot';
import { orgStructure } from '../model/org-structure';
import {
  dispatchInlineSourceExpansion,
  dispatchInlineSourceLeave,
  orgDecorations,
  orgEditorExtensions,
  type OrgEditorCallbacks,
} from '../model/editor-extensions';
import { checkboxToggle } from './checkbox-widget';

/**
 * Marks one line, or none.
 *
 * The mark is a line decoration rather than a class the caller adds to the
 * DOM, because CodeMirror redraws the line whenever it is edited and anything
 * written into its elements would be lost (`ADR-0289`). The attribute is the
 * same one the reading surface puts on the line it was asked about, so the two
 * surfaces answer the same question.
 */
const setHighlightedLine = StateEffect.define<number | null>();

const highlightedLineMark = Decoration.line({ attributes: { 'data-highlighted': 'true' } });

const highlightedLine = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update: (marks, transaction) => {
    let next = marks.map(transaction.changes);
    for (const effect of transaction.effects) {
      if (!effect.is(setHighlightedLine)) {
        continue;
      }
      const { doc } = transaction.state;
      next =
        effect.value === null || effect.value < 0 || effect.value >= doc.lines
          ? Decoration.none
          : Decoration.set([highlightedLineMark.range(doc.line(effect.value + 1).from)]);
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

/**
 * What makes the text writable, or only readable.
 *
 * Both halves are needed and they say different things: `editable` is about the
 * browser — whether the content is a field somebody can type into — while
 * `readOnly` is about the document, and keeps a command the editor already
 * knows from changing text a surface has decided to show (`ADR-0289`).
 *
 * @param editable - Whether the text may change.
 * @returns The extensions to configure in the editing compartment.
 */
const editabilityOf = (editable: boolean) => [
  EditorView.editable.of(editable),
  EditorState.readOnly.of(!editable),
];

/** Where the caret is, in coordinates relative to the editor's container. */
export interface OrgCaretContext {
  /** The line containing the caret, without its line ending. */
  readonly lineText: string;
  /** Absolute document offset where {@link lineText} begins. */
  readonly lineFrom: number;
  /** Caret offset. */
  readonly caret: number;
  /** Zero-based source line containing the caret. */
  readonly line: number;
  /**
   * Names this document's own blocks claim.
   *
   * Names are part of the editor's one structural reading. Reporting the set
   * with the caret lets a page answer "is this a block or another note?"
   * without rescanning the complete document on every cursor move.
   */
  readonly namedBlocks: ReadonlySet<string>;
  /** Bottom edge of the caret, or `null` when the page has no layout. */
  readonly bottom: number | null;
  /** Left edge of the caret, or `null` when the page has no layout. */
  readonly left: number | null;
  /**
   * The selected range, when there is one (`F-OI-001` US-OI-001.6).
   *
   * A selection is what "export this bit" means, and only the editor knows
   * where it starts and ends.
   */
  readonly selection: { readonly from: number; readonly to: number } | null;
  /** Whether the caret is at the beginning of this editor's text. */
  readonly atStart: boolean;
  /** Whether the caret is at the end of this editor's text. */
  readonly atEnd: boolean;
}

/** One changed range in CodeMirror's before/after coordinates. */
export interface OrgDocumentChangeRange {
  /** Start in the document before the transaction. */
  readonly fromA: number;
  /** End in the document before the transaction. */
  readonly toA: number;
  /** Start in the document after the transaction. */
  readonly fromB: number;
  /** End in the document after the transaction. */
  readonly toB: number;
}

/**
 * A document-changing transaction, reported before the settled change callback.
 *
 * A host that owns several logical documents inside one editor needs the
 * transaction ranges, not only the final text: it must know which segment was
 * edited in order to write the corresponding file. The ranges use CodeMirror's
 * normal before/after coordinate contract (`ADR-0345`).
 */
export interface OrgDocumentChange {
  /** Document text after the transaction, read by range when needed. */
  readonly doc: Text;
  /** Ranges changed by the transaction. */
  readonly ranges: readonly OrgDocumentChangeRange[];
}

/** What a caller can ask the editor to do (`F-OE-009`). */
export interface OrgEditorHandle {
  /**
   * Reads the complete source only when a caller actually needs it.
   *
   * Caret reports stay line-sized, so moving through a long document does not
   * copy it once per arrow key. Actions that really need the file ask here at
   * the moment they run.
   *
   * @returns The editor's current complete source.
   */
  readonly text: () => string;
  /**
   * Reads the editor's current settled facts.
   *
   * This is the same value `onChange` receives. A caller that needs title,
   * outline and metadata together asks once instead of parsing the source
   * again.
   *
   * @returns The current snapshot.
   */
  readonly snapshot: () => OrgEditorSnapshot;
  /**
   * Brings a line into view, optionally marking it and putting the caret there.
   *
   * A reference, an outline entry or a `?section=` address all mean one line of
   * the document, and each of them has to be able to say so without knowing
   * where CodeMirror keeps its layout (`ADR-0289`). The mark is the same
   * `data-highlighted` attribute the reading surface uses, so a probe or a test
   * asks the same question of either surface.
   *
   * @param line - Zero-based line, as the document reports it.
   * @param options - `highlight` marks the line; `focus` puts the caret at its
   *   start and gives the editor the keyboard; `scroll: false` leaves the
   *   scroll position alone, for a host that is animating the page towards the
   *   line itself (`ADR-0290`).
   */
  readonly revealLine: (
    line: number,
    options?: { readonly highlight?: boolean; readonly focus?: boolean; readonly scroll?: boolean },
  ) => void;
  /**
   * Reveals an absolute document position.
   *
   * A host that owns a wider virtual document knows positions, not the line
   * numbers of the CodeMirror document that happens to display them. This keeps
   * the translation inside the editor, where the authoritative line map lives.
   *
   * @param position - Absolute position in the current document.
   * @param options - Whether to focus and where to place the position.
   */
  readonly revealPosition: (
    position: number,
    options?: {
      readonly focus?: boolean;
      readonly y?: 'start' | 'center' | 'end' | 'nearest';
    },
  ) => void;
  /**
   * Puts the end of the document at the bottom of the scrollport.
   *
   * A host that builds one composed document from many records uses this after
   * an append: the newest record and the writing surface after it should be the
   * first thing the reader sees, without scrolling to a line's middle.
   */
  readonly scrollToEnd: () => void;
  /**
   * Where a line's top edge sits, in coordinates relative to this container.
   *
   * A rail that draws something beside a line needs the line's position, and
   * only the editor's layout knows it. `null` answers for a line the document
   * does not have, and for a page with no layout at all.
   *
   * @param line - Zero-based line.
   * @returns The top edge in pixels, or `null`.
   */
  readonly lineTop: (line: number) => number | null;
  /**
   * Finds the document line under a viewport-space vertical coordinate.
   *
   * The outline uses this to answer "which section is in the middle of the
   * window" without asking for every heading's layout in turn.
   *
   * @param clientY - Viewport-space y coordinate.
   * @returns The zero-based line, or `null` when the point is outside the text.
   */
  readonly lineAtScreenY: (clientY: number) => number | null;
  /**
   * Replaces a range and puts the caret after what was written.
   *
   * The editor holds the only copy of the text, so a caller that wants to write
   * into it — a chosen note, a corrected link — asks rather than passing a new
   * value down, which would throw away the caret and the undo history.
   *
   * @param from - Start of the range to replace.
   * @param to - End of the range.
   * @param insert - Text to write.
   * @param caret - Where the caret goes inside the written text; the end by
   *   default. An insertion with a marker (`/quote`) needs to be able to put the
   *   caret inside the block it just wrote.
   */
  readonly replaceRange: (
    from: number,
    to: number,
    insert: string,
    caret?: number,
    options?: {
      /** Keep the current selection and leave focus with the caller. */
      readonly preserveSelection?: boolean;
    },
  ) => void;
  /**
   * Applies one or more source changes without rebuilding the editor.
   *
   * A host that inserts older journal history above the viewport uses this to
   * keep CodeMirror's own height map, selection and undo history. With
   * `preserveViewport`, the editor captures and maps a scroll snapshot in the
   * same transaction (`ADR-0345`).
   *
   * @param changes - Ranges to replace in the current document.
   * @param options - Whether to preserve the viewport and effects to dispatch
   *   in the same transaction.
   */
  readonly applyChanges: (
    changes: readonly {
      readonly from: number;
      readonly to: number;
      readonly insert: string;
    }[],
    options?: {
      readonly preserveViewport?: boolean;
      readonly effects?: readonly StateEffect<unknown>[];
    },
  ) => void;
  /**
   * Dispatches host-owned state effects without changing the document.
   *
   * @param effects - Effects understood by the host extensions.
   */
  readonly applyEffects: (effects: readonly StateEffect<unknown>[]) => void;
  /**
   * Puts the caret where the pointer landed.
   *
   * An entry that was being read mounts its editor under the hand that clicked
   * it. Without this the caret would go to the start of the text and the first
   * keystroke would arrive in the wrong sentence; the click said *where*
   * (`ADR-0288`).
   *
   * @param clientX - Viewport x of the click.
   * @param clientY - Viewport y of the click.
   */
  readonly focusAtPoint: (clientX: number, clientY: number) => void;
  /**
   * Puts the caret at one boundary of the text.
   *
   * The stream uses this to keep arrow keys moving through one entry after
   * another as if the records were one document.
   *
   * @param where - Start or end of the editor's text.
   */
  readonly focusBoundary: (where: 'start' | 'end') => void;
}

interface OrgEditorProps {
  /** Text the editor starts with. Later changes are owned by the editor. */
  readonly value: string;
  /**
   * Whether the editor takes the keyboard when it mounts (`ADR-0289`).
   *
   * A note being opened is waiting for its writer, so this is `true` by
   * default. An editor mounted as one entry of a stream is not: it appears
   * because the stream scrolled past it, and stealing the caret from the line
   * the user is typing in would be the surface taking an action nobody asked
   * for.
   */
  readonly focusOnMount?: boolean | undefined;
  /**
   * Whether the text may be changed here.
   *
   * Selecting several entries, or showing a saved entry while a stream moves
   * under it, needs the same surface without the writing; a caller that would
   * otherwise swap in a different component can turn the writing off instead,
   * so what is on screen keeps its shape and its scroll position.
   */
  readonly editable?: boolean | undefined;
  /**
   * A counter the parent raises when it replaced the text from outside.
   *
   * Typing belongs to the editor, so a `value` that changes while the writer is
   * working there is usually the page echoing something back, and adopting it
   * would fight the caret. An undo from the workspace's own history is the
   * exception: it is a deliberate replacement, and the editor has to show it at
   * once even when it has the keyboard (`ADR-0289`).
   */
  readonly externalRevision?: number | undefined;
  /**
   * Called when edits settle.
   *
   * The source is the first argument for callers that only need text. The
   * second is the one structural reading title, outline and metadata consumers
   * should share.
   */
  readonly onChange: (value: string, snapshot: OrgEditorSnapshot) => void;
  /**
   * Reports the transaction ranges immediately.
   *
   * This sits beside `onChange` rather than replacing it: ordinary consumers
   * want the settled structural snapshot, while a multi-file host also needs to
   * route the changed range to its owner before the idle snapshot arrives.
   */
  readonly onDocumentChange?: ((change: OrgDocumentChange) => void) | undefined;
  /**
   * Called when the user asks to keep the text.
   *
   * Receives the document from the editor rather than letting the caller read
   * its own copy: the editor holds the authoritative text, and a React state
   * update from the last keystroke may not have landed yet.
   *
   * @param value - The document as it stands now.
   */
  readonly onSave: (value: string) => void;
  /** Called when the user asks to discard the edit. */
  readonly onCancel: () => void;
  /**
   * Called when a tag is activated with an ordinary click.
   *
   * The reading surface draws a tag as a button that searches for it. A stream
   * whose entries are always the editor keeps that promise from here: the
   * editor knows which token sits under the pointer, and hands over the
   * spelling the file contains (`ADR-0288`).
   */
  readonly onTagClick?: ((tagToken: string) => void) | undefined;
  /**
   * Opens a link the user asked for with Cmd/Ctrl-click.
   *
   * Where a link leads is a routing question, so the editor asks rather than
   * decides.
   */
  readonly onOpenLink?: ((action: LinkAction) => void) | undefined;
  /** Accessible name for the editing surface. */
  readonly ariaLabel: string;
  /**
   * Reports the caret after every change, so a caller can offer completions.
   *
   * The editor reports rather than decides: what a `[[` means is a question
   * about links, which belongs to whoever put the link picker on the page.
   */
  readonly onCaretContext?: ((context: OrgCaretContext) => void) | undefined;
  /**
   * Reports a completed geometry measurement.
   *
   * An editor embedded in a page may be measured after the page's own resize
   * observer has run. The host can use this point to restore its reading
   * anchor after CodeMirror has applied any scroll correction.
   */
  readonly onGeometryChange?: (() => void) | undefined;
  /** Offers a key to the caller first; see {@link OrgEditorCallbacks}. */
  readonly onMenuKey?: (key: string) => boolean;
  /**
   * The note being written (`F-CI-003` US-CI-003.4, `ADR-0111`).
   *
   * The block drag needs it to know that a tab standing for *this* note is not a
   * place a block can be carried to.
   */
  readonly noteSlug?: string | undefined;
  /**
   * Workspace path when this editor is a note.
   *
   * The snapshot projects note identity once for the whole React tree, instead
   * of every consumer parsing the same source for title and body ranges.
   */
  readonly notePath?: string | undefined;
  /**
   * Which note a name written in a link points at (`ADR-0153`).
   *
   * The editor draws links and follows one on Cmd/Ctrl-click, and both want the
   * answer the reading surface uses — so it is handed in rather than guessed from
   * the name's own slug. Omitted means the slug, which is what this application
   * writes for a document it knows.
   */
  readonly resolveName?: ResolveNoteName | undefined;
  /**
   * Carries a block to another note, when the hand drops it on that note's tab.
   *
   * A drag is the pointer's form of a move, and the note picker is its keyboard
   * form; both end in the same place, so the page handles them with one method.
   *
   * @param note - The note the block was dropped on.
   * @param range - The lines the hand lifted.
   * @param copy - Whether Option was held: the source keeps a copy.
   */
  readonly onMoveBlockToNote?:
    | ((note: string, range: LineRange, copy: boolean) => void)
    | undefined;
  /** Handle for writing into the document from outside. */
  readonly ref?: Ref<OrgEditorHandle>;
  /**
   * How Org's syntax is shown while editing (`ADR-0044`, `ADR-0295`).
   *
   * `live` draws the text as writing and brings an element's syntax back while
   * the caret is inside it; `line` brings the caret's whole line back; `source`
   * shows every character all the time. It is a prop rather than a constant
   * because the setting can change while the editor is open, and losing the
   * caret to reload the component would be a worse answer than reconfiguring
   * the view.
   */
  readonly mode?: EditorMode | undefined;
  /**
   * Whether Org's values are drawn as shapes (`ADR-0257`).
   *
   * `mode` decides how much of the *file* is on screen; this decides whether the
   * things a line carries — a state, a priority, a tag list, a moment, a
   * planning line, a property drawer — are drawn as what they mean. Off by
   * default, and a prop rather than a constant for the same reason `mode` is:
   * the setting can change while the editor is open, and losing the caret to
   * reload the component would be a worse answer than reconfiguring the view.
   */
  readonly renderValues?: boolean | undefined;
  /**
   * Draws one document-information group in the document's own flow.
   *
   * Its presence asks live preview to fold metadata and drawers into inline
   * information blocks. A journal entry or another embedded editor leaves it
   * out and keeps the previous rendering.
   */
  readonly renderDocumentInformation?:
    | ((information: DocumentInformationSource) => ReactNode)
    | undefined;
  /**
   * Labels rendered lines with their source-line number.
   *
   * A journal entry changes between a complete reading and a viewport-managed
   * editor. The label lets the stream hold the sentence under the reader still
   * when CodeMirror later refines its height estimates.
   */
  readonly anchorSourceLines?: boolean | undefined;
  /**
   * Draws an attachment (`F-CI-002`).
   *
   * Passed in rather than imported, for the same reason the reading surface
   * takes it: what a screenshot looks like belongs to the layer that can read
   * the workspace. Without it, a media link is drawn as its name instead — a
   * host that cannot draw should not leave a hole in the text.
   */
  readonly renderAttachment?:
    | ((path: string, label: string | null) => ReactNode)
    | undefined;
  /**
   * Whether the editor draws the margin beside the writing (`ADR-0121`).
   *
   * The margin holds the fold chevrons and the block handles, and it costs
   * 28.8px of left indent. A surface that arranges a document — a note — keeps
   * it; a surface that is a field in a stream — an entry on the timeline — asks
   * for `false`, so the writing starts where the reading started (`ADR-0055`).
   * Folding stays available from the keyboard either way.
   */
  readonly gutters?: boolean | undefined;
  /**
   * Whether the editor's existing margin is visible.
   *
   * Unlike {@link gutters}, this can be changed after mount: the gutter keeps
   * its extensions and simply stops painting, so keyboard folding and source
   * disclosure controls continue to work without rebuilding the editor.
   */
  readonly showGutter?: boolean | undefined;
  /**
   * Keeps fold chevrons visible instead of revealing them only on gutter hover.
   *
   * This is a view preference, not a folding capability: the keyboard commands
   * and the gutter itself work either way. It lives in a compartment so changing
   * the setting keeps the caret and undo history.
   */
  readonly alwaysShowFoldGutter?: boolean | undefined;
  /**
   * The empty editing surface's minimum height.
   *
   * A document opens as a page and keeps a comfortable first target for the
   * caret. An entry embedded in the journal must instead measure exactly like
   * the reading it replaces, including an entry whose whole body is one heading.
   */
  readonly minimumHeight?: CSSProperties['minHeight'] | undefined;
  /**
   * The editing surface's height.
   *
   * A page editor follows its document and lets the surrounding page scroll.
   * A host that makes the editor the scrollport sets this to `100%`, so its
   * intermediate DOM nodes cannot grow past the available frame.
   */
  readonly height?: CSSProperties['height'] | undefined;
  /**
   * Host extensions installed in their own compartment.
   *
   * The journal uses this for its day and entry decorations. Keeping it
   * reconfigurable preserves the document, selection and scroll when the
   * journal adds older history.
   */
  readonly editorExtensions?: Extension | readonly Extension[] | undefined;
}

/**
 * The Org editing surface.
 *
 * Wraps CodeMirror 6, and is deliberately uncontrolled: the editor owns the
 * document while it is open, and React only hears about changes. Driving the
 * text back through props on every keystroke would fight the editor's own
 * transaction model — and the document is the source of truth here anyway
 * (ADR-0002 decision 5).
 *
 * @param props - Component props.
 * @returns The rendered editor.
 */
const OrgEditor = ({
  value,
  focusOnMount = true,
  editable = true,
  externalRevision,
  onChange,
  onDocumentChange,
  onSave,
  onCancel,
  onTagClick,
  onOpenLink,
  ariaLabel,
  onCaretContext,
  onGeometryChange,
  onMenuKey,
  noteSlug,
  notePath,
  resolveName,
  onMoveBlockToNote,
  ref,
  mode = 'live',
  renderValues = false,
  renderDocumentInformation,
  anchorSourceLines = false,
  renderAttachment,
  gutters,
  showGutter = true,
  alwaysShowFoldGutter = false,
  minimumHeight = '3rem',
  height,
  editorExtensions,
}: OrgEditorProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  /*
   * The drawing mode lives in a compartment rather than in a fixed extension:
   * changing the setting reconfigures the view in place, so the caret, the
   * selection and the undo history all survive it.
   */
  const modeCompartment = useRef(new Compartment()).current;
  const gutterCompartment = useRef(new Compartment()).current;
  /*
   * Whether the text may change, in its own compartment for the same reason:
   * a stream that enters selection mode turns the writing off without losing
   * the reader's place or the undo history underneath.
   */
  const editCompartment = useRef(new Compartment()).current;
  /** Host-owned decorations and views, reconfigured without remounting. */
  const extensionsCompartment = useRef(new Compartment()).current;
  /** What the view was last configured to allow, so a redundant rebuild is skipped. */
  const builtEditable = useRef(editable);
  /*
   * Whether this mount waits for the pointer rather than taking the keyboard.
   * Read from a ref: mounting is what it decides, and a later change of prop
   * must not reach back and focus an editor that has long been on screen.
   */
  const initialFocusOnMount = useRef(focusOnMount);
  const initialMode = useRef(mode);
  /** Mount-time attachment renderer; later changes reconfigure instead of remounting. */
  const initialRenderAttachment = useRef(renderAttachment);
  /** Mount-time gutter choice; whether gutters exist is not a live setting. */
  const initialGutters = useRef(gutters);
  const initialAlwaysShowFoldGutter = useRef(alwaysShowFoldGutter);
  const initialShowGutter = useRef(showGutter);
  /** Host extensions used to build the view; later values reconfigure it. */
  const initialEditorExtensions = useRef(editorExtensions);
  const builtEditorExtensions = useRef(editorExtensions);
  /**
   * The value setting as the view was *built* with.
   *
   * Read from a ref rather than the prop at build time for the same reason the
   * mode is: the effect that follows a change reads `builtWith` to decide
   * whether there is anything to do, and a build that picked up a newer prop
   * than it recorded would reconfigure itself for nothing.
   */
  const initialDrawValues = useRef(renderValues);
  const initialDrawMetadata = useRef(renderDocumentInformation !== undefined);
  const initialAnchorSourceLines = useRef(anchorSourceLines);
  /**
   * What the live view was built with, so a redundant rebuild is skipped.
   *
   * Both halves matter: the mode decides what is hidden, and whether the host
   * can draw an attachment decides whether a media link becomes the file or its
   * name.
   */
  const builtWith = useRef({
    mode,
    canDrawMedia: renderAttachment !== undefined,
    renderValues,
    drawMetadata: renderDocumentInformation !== undefined,
    anchorSourceLines,
  });
  /*
   * Where live preview's widgets ask for the application's own media component
   * (`widget-host.ts`): the widget is a bare DOM node outside React, and the
   * component needs the providers it was written against.
   */
  const mediaHost = useRef(new WidgetHost()).current;
  const informationDrawing = useRef({
    setInformationExpanded: (from: number, expanded: boolean) => {
      const view = viewRef.current;
      if (view !== null) {
        dispatchInlineSourceExpansion(view, from, expanded);
      }
    },
    leaveInformation: (from: number, to: number, direction: -1 | 1) => {
      const view = viewRef.current;
      if (view !== null) {
        dispatchInlineSourceLeave(view, from, to, direction);
      }
    },
  }).current;
  /**
   * Whether the editor is in the middle of taking a value from its parent.
   *
   * Adopting a replacement **is** a document change, and reporting it as an edit
   * would be the editor telling the page that the user typed something the page
   * had just written. That is how the text of the note being left ended up
   * shadowing the note being opened (`ADR-0083`): the page stored the adopted
   * text as a draft for the new note, and the new note never arrived on screen.
   * The dispatch below is synchronous, so the flag only has to live across it.
   */
  const adopting = useRef(false);
  /**
   * The text a focused editor was asked to show and has not shown yet.
   *
   * A `value` that arrives while the writer is working is usually the page
   * echoing an edit back; replacing the document then would take the caret
   * away mid-word. It waits here until the editor is left, which is the first
   * moment the replacement cannot surprise anybody (`ADR-0289`).
   */
  const deferredValue = useRef<string | null>(null);
  /** The external revision seen by the last adoption, so a rehearsal is skipped. */
  const adoptedRevision = useRef(externalRevision);
  /**
   * The last text the parent handed down.
   *
   * A document that has moved on from it holds keystrokes the parent has not
   * written back yet, and replacing it would throw them away.
   */
  const parentValue = useRef(value);
  /** Whether a host can actually draw an attachment. */
  const canDrawMedia = renderAttachment !== undefined;
  const callbacks = useRef({
    onChange,
    onDocumentChange,
    onSave,
    onCancel,
    onTagClick,
    onOpenLink,
    onCaretContext,
    onGeometryChange,
    onMenuKey,
    noteSlug,
    notePath,
    resolveName,
    onMoveBlockToNote,
  });
  const initialValue = useRef(value);

  useEffect(() => {
    callbacks.current = {
      onChange,
      onDocumentChange,
      onSave,
      onCancel,
      onTagClick,
      onOpenLink,
      onCaretContext,
      onGeometryChange,
      onMenuKey,
      noteSlug,
      notePath,
      resolveName,
      onMoveBlockToNote,
    };
  });

  useImperativeHandle(
    ref,
    () => ({
      text: () => viewRef.current?.state.doc.toString() ?? initialValue.current,
      snapshot: () =>
        viewRef.current === null
          ? snapshotOf(
              EditorState.create({
                doc: initialValue.current,
                extensions: [orgStructure],
              }),
              callbacks.current.notePath,
            )
          : snapshotOf(viewRef.current.state, callbacks.current.notePath),
      revealLine: (line, options) => {
        const view = viewRef.current;
        if (view === null) {
          return;
        }
        const { doc } = view.state;
        if (!Number.isInteger(line) || line < 0 || line >= doc.lines) {
          return;
        }
        const target = doc.line(line + 1);
        const highlight = options?.highlight === true;
        /*
         * A host that is animating the page towards the line says so: two
         * scrolls fighting over one view lands nobody where they asked to go
         * (`ADR-0290`). The mark is still drawn here.
         */
        const effects =
          options?.scroll === false
            ? [setHighlightedLine.of(highlight ? line : null)]
            : [
                // The line lands in the middle of the view: a heading at the very
                // top of a scrollport sits under the toolbar, and a section is
                // read from what comes before it as much as from itself.
                EditorView.scrollIntoView(target.from, { y: 'center' }),
                setHighlightedLine.of(highlight ? line : null),
              ];
        view.dispatch({
          // A line is where the writer is now, so the caret goes to its start;
          // a surface that only wants to show the line leaves the caret alone.
          ...(options?.focus === true ? { selection: { anchor: target.from } } : {}),
          effects,
        });
        if (options?.focus === true) {
          view.focus();
        }
      },
      revealPosition: (position, options) => {
        const view = viewRef.current;
        if (view === null) {
          return;
        }
        const target = Math.max(0, Math.min(position, view.state.doc.length));
        view.dispatch({
          ...(options?.focus === true
            ? { selection: { anchor: target } }
            : {}),
          effects: EditorView.scrollIntoView(target, {
            y: options?.y ?? 'center',
          }),
        });
        if (options?.focus === true) {
          view.focus();
        }
      },
      scrollToEnd: () => {
        const view = viewRef.current;
        if (view === null) {
          return;
        }
        view.dispatch({
          effects: EditorView.scrollIntoView(view.state.doc.length, { y: 'end' }),
        });
      },
      applyChanges: (changes, options) => {
        const view = viewRef.current;
        if (view === null || changes.length === 0) {
          return;
        }
        const changeSet = view.state.changes(
          changes.map((change) => ({
            from: change.from,
            to: change.to,
            insert: change.insert,
          })),
        );
        const snapshotEffect =
          options?.preserveViewport === true
            ? view.scrollSnapshot().map(changeSet)
            : undefined;
        const effects: StateEffect<unknown>[] = [
          ...(snapshotEffect === undefined ? [] : [snapshotEffect]),
          ...(options?.effects ?? []),
        ];
        view.dispatch({ changes: changeSet, effects });
      },
      applyEffects: (effects) => {
        const view = viewRef.current;
        if (view === null || effects.length === 0) {
          return;
        }
        view.dispatch({ effects });
      },
      lineTop: (line) => {
        const view = viewRef.current;
        const container = containerRef.current;
        if (view === null || container === null) {
          return null;
        }
        const { doc } = view.state;
        if (!Number.isInteger(line) || line < 0 || line >= doc.lines) {
          return null;
        }
        /*
         * `lineBlockAt` speaks in document coordinates and `documentTop` says
         * where the document's top is in the viewport, so their sum is where
         * the line is on screen; the container's own top turns that into an
         * offset the host can reason about.
         */
        const block = view.lineBlockAt(doc.line(line + 1).from);
        return view.documentTop + block.top - container.getBoundingClientRect().top;
      },
      lineAtScreenY: (clientY) => {
        const view = viewRef.current;
        if (view === null) {
          return null;
        }
        /*
         * A vertical line lookup does not need a point inside the text column.
         * Read the blocks CodeMirror has already placed in the viewport. The
         * public `lineBlockAtHeight` accessor first calls `readMeasured()`,
         * which can run a full measurement and correct the page's scrollTop
         * while a wheel gesture is still in flight. That correction is what a
         * reader experiences as the document jumping to another place.
         */
        const content = view.contentDOM.getBoundingClientRect();
        if (
          content.width <= 0 ||
          content.height <= 0 ||
          clientY < content.top ||
          clientY > content.bottom
        ) {
          return null;
        }
        const fromDocumentTop = Math.max(0, clientY - view.documentTop);
        const blocks = view.viewportLineBlocks;
        if (blocks.length === 0) {
          return null;
        }
        let nearest = blocks[0];
        let nearestDistance = Number.POSITIVE_INFINITY;
        for (const block of blocks) {
          if (block.top <= fromDocumentTop && block.bottom >= fromDocumentTop) {
            return view.state.doc.lineAt(block.from).number - 1;
          }
          const distance =
            fromDocumentTop < block.top
              ? block.top - fromDocumentTop
              : fromDocumentTop - block.bottom;
          if (distance < nearestDistance) {
            nearest = block;
            nearestDistance = distance;
          }
        }
        return nearest === undefined
          ? null
          : view.state.doc.lineAt(nearest.from).number - 1;
      },
      replaceRange: (from, to, insert, caret, options) => {
        const view = viewRef.current;
        if (view === null) {
          return;
        }
        if (options?.preserveSelection === true) {
          view.dispatch({ changes: { from, to, insert } });
          return;
        }
        view.dispatch({
          changes: { from, to, insert },
          selection: { anchor: from + (caret ?? insert.length) },
          /*
           * A caller that writes somewhere else — the outline of the document
           * being written, an inserted link — means "there, now" (`ADR-0060`).
           * An insertion at the caret is unaffected: the caret was already on
           * screen, and scrolling to where it already is does nothing.
           */
          effects: EditorView.scrollIntoView(from + (caret ?? insert.length), { y: 'center' }),
        });
        view.focus();
      },
      focusAtPoint: (clientX, clientY) => {
        const view = viewRef.current;
        if (view === null) {
          return;
        }
        /*
         * A page with no layout cannot answer, and neither can a click that
         * landed outside the text: the caret then goes where a freshly focused
         * editor puts it rather than to a guessed offset.
         */
        const pos = view.posAtCoords({ x: clientX, y: clientY });
        if (pos === null) {
          view.focus();
          return;
        }
        view.dispatch({ selection: { anchor: pos } });
        view.focus();
      },
      focusBoundary: (where) => {
        const view = viewRef.current;
        if (view === null) {
          return;
        }
        const anchor = where === 'start' ? 0 : view.state.doc.length;
        view.dispatch({
          selection: { anchor },
          effects: EditorView.scrollIntoView(anchor, { y: 'nearest' }),
        });
        view.focus();
      },
    }),
    [],
  );

  /**
   * Tells the caller where the caret is, and what is around it.
   *
   * Coordinates are relative to this container so a caller can put a panel
   * inside a `relative` wrapper without knowing where the editor sits on the
   * page. A page with no layout — a test environment — reports `null` instead of
   * inventing a position.
   */
  const reportCaret = (view: EditorView) => {
    const report = callbacks.current.onCaretContext;
    if (report === undefined) {
      return;
    }

    const caret = view.state.selection.main.head;
    const line = view.state.doc.lineAt(caret);
    /*
     * Arrow-key motion through ordinary prose needs no menu coordinates.
     * `coordsAtPos` flushes layout, so asking on every key made typing compete
     * with the browser's own measurement pass. Only the three line shapes that
     * can open an anchored control pay for it.
     */
    const needsCoordinates =
      line.text.includes('[[') ||
      line.text.includes('((') ||
      /^\s*\//u.test(line.text);
    const coords = needsCoordinates ? view.coordsAtPos(caret) : null;
    const container =
      coords === null ? undefined : containerRef.current?.getBoundingClientRect();

    report({
      lineText: line.text,
      lineFrom: line.from,
      caret,
      line: line.number - 1,
      namedBlocks: view.state.field(orgStructure).namedBlocks,
      bottom: coords === null || container === undefined ? null : coords.bottom - container.top,
      left: coords === null || container === undefined ? null : coords.left - container.left,
      selection: view.state.selection.main.empty
        ? null
        : {
            from: view.state.selection.main.from,
            to: view.state.selection.main.to,
          },
      atStart: caret === 0,
      atEnd: caret === view.state.doc.length,
    });
  };

  useEffect(() => {
    const parent = containerRef.current;
    if (parent === null) {
      return;
    }
    /*
     * Caret reporting feeds menus, the outline, and coordinate overlays. None
     * of them needs an answer more than once per painted frame, and running all
     * of them synchronously inside CodeMirror's update listener makes every
     * arrow key compete with React rendering. Coalesce a burst of update
     * notifications into one report after the editor has settled.
     */
    let caretFrame: number | null = null;
    const scheduleCaretReport = (target: EditorView): void => {
      if (callbacks.current.onCaretContext === undefined || caretFrame !== null) {
        return;
      }
      caretFrame = requestAnimationFrame(() => {
        caretFrame = null;
        if (viewRef.current === target) {
          reportCaret(target);
        }
      });
    };
    /*
     * React receives a settled snapshot rather than a copy of the complete
     * document for every keystroke. The delay is short enough for title and
     * outline consumers to feel live, while typing stays inside CodeMirror's
     * transaction loop. Saving never waits for this timer.
     */
    let snapshotTimer: ReturnType<typeof setTimeout> | null = null;
    let snapshotPending = false;
    let lastSnapshotRevision = -1;
    const emitSnapshot = (target: EditorView): void => {
      snapshotPending = false;
      const revision = target.state.field(orgStructure).revision;
      if (revision === lastSnapshotRevision) {
        return;
      }
      lastSnapshotRevision = revision;
      const snapshot = snapshotOf(target.state, callbacks.current.notePath);
      callbacks.current.onChange(snapshot.source, snapshot);
    };
    const flushSnapshot = (): void => {
      if (snapshotTimer !== null) {
        clearTimeout(snapshotTimer);
        snapshotTimer = null;
      }
      const view = viewRef.current;
      if (view !== null && snapshotPending) {
        emitSnapshot(view);
      }
    };
    const scheduleSnapshot = (target: EditorView): void => {
      snapshotPending = true;
      /*
       * Publish the leading edit now, then coalesce the rest of the burst.
       * A flush triggered synchronously after a paste must not read the
       * paragraph that was on screen before it.
       */
      if (
        snapshotTimer === null &&
        target.state.field(orgStructure).revision !== lastSnapshotRevision
      ) {
        emitSnapshot(target);
        return;
      }
      if (snapshotTimer !== null) {
        clearTimeout(snapshotTimer);
      }
      snapshotTimer = setTimeout(flushSnapshot, 100);
    };

    const view = new EditorView({
      doc: initialValue.current,
      parent,
      extensions: [
        ...orgEditorExtensions(
          () =>
            ({
              onSave: () =>
                callbacks.current.onSave(
                  viewRef.current?.state.doc.toString() ?? initialValue.current,
                ),
              onCancel: () => callbacks.current.onCancel(),
              onOpenLink: (action) => callbacks.current.onOpenLink?.(action),
              onMenuKey: (key) => callbacks.current.onMenuKey?.(key) ?? false,
              noteSlug: callbacks.current.noteSlug,
              onMoveBlockToNote: (note: string, range: LineRange, copy: boolean) =>
                callbacks.current.onMoveBlockToNote?.(note, range, copy),
            }) as OrgEditorCallbacks,
          modeCompartment.of(
            orgDecorations(initialMode.current, {
              host: mediaHost,
              canDrawAttachments: initialRenderAttachment.current !== undefined,
              /*
               * Read through the ref at draw time, not captured here: the notes
               * arrive after the view is built, and a resolution frozen at that
               * moment would leave every title-only link stale for as long as the
               * editor stayed open (`ADR-0153`).
               */
              resolveName: (name) => (callbacks.current.resolveName ?? slugOfName)(name),
              drawValues: initialDrawValues.current,
              drawMetadata: initialDrawMetadata.current,
              anchorSourceLines: initialAnchorSourceLines.current,
              ...informationDrawing,
            }),
          ),
          { gutters: initialGutters.current },
        ),
        extensionsCompartment.of(initialEditorExtensions.current ?? []),
        gutterCompartment.of(
          EditorView.editorAttributes.of({
            'data-org-gutters':
              initialGutters.current === false || initialShowGutter.current === false
                ? 'false'
                : 'true',
            'data-org-fold-gutter-always': initialAlwaysShowFoldGutter.current
              ? 'true'
              : 'false',
          }),
        ),
        highlightedLine,
        editCompartment.of(editabilityOf(builtEditable.current)),
        EditorView.updateListener.of((update) => {
          /*
           * An editor that did not ask for the keyboard when it mounted still
           * becomes "the one I am writing in" the moment somebody puts the
           * caret there.
           */
          if (update.focusChanged && update.view.hasFocus) {
            rememberFocusedEditor(update.view);
          }
          if (update.geometryChanged) {
            const debugWindow = globalThis.window as
              | (Window & {
                  __orgdownJournalAnchorDebug?: boolean;
                  __orgdownJournalAnchorRecords?: unknown[];
                })
              | undefined;
            if (debugWindow?.__orgdownJournalAnchorDebug === true) {
              debugWindow.__orgdownJournalAnchorRecords ??= [];
              debugWindow.__orgdownJournalAnchorRecords.push({
                event: 'editor-geometry',
                time: performance.now(),
                viewportHeight: update.view.scrollDOM.clientHeight,
                contentHeight: update.view.contentDOM.getBoundingClientRect().height,
                scrollHeight: update.view.scrollDOM.scrollHeight,
                scrollTop: update.view.scrollDOM.scrollTop,
              });
            }
            callbacks.current.onGeometryChange?.();
          }
          if (update.docChanged) {
            if (!adopting.current) {
              const ranges: OrgDocumentChangeRange[] = [];
              update.changes.iterChanges((fromA, toA, fromB, toB) => {
                ranges.push({ fromA, toA, fromB, toB });
              });
              callbacks.current.onDocumentChange?.({
                doc: update.state.doc,
                ranges,
              });
              scheduleSnapshot(update.view);
            }
          }
          /*
           * A tick is a finished edit (`checkbox-widget.ts`): the pointer may
           * never have entered the editor, so waiting for a blur would leave
           * the file behind what is on screen.
           */
          if (update.transactions.some((transaction) => transaction.annotation(checkboxToggle) === true)) {
            callbacks.current.onSave(update.state.doc.toString());
          }
          if (update.docChanged || update.selectionSet) {
            /*
             * "The editor I am writing in" is a fact about typing and about
             * where the caret is, not about which element the browser says has
             * focus — the palette takes the focus away the moment it opens
             * (`ADR-0062`).
             */
            rememberFocusedEditor(update.view);
            scheduleCaretReport(update.view);
          }
        }),
        /*
         * `data-org-surface` is the contract with the hover preview
         * (`ADR-0056`): a link drawn *while editing* needs the modifier before
         * it previews, and the layer has to be able to tell which surface it is
         * looking at.
         */
        EditorView.contentAttributes.of({ 'aria-label': ariaLabel, 'data-org-surface': 'editor' }),
      ],
    });

    viewRef.current = view;
    /*
     * Only a surface that asked for the keyboard claims to be the editor being
     * written in. A stream mounts dozens of views as it scrolls, and any of
     * them registering here would leave a window command acting on whichever
     * one happened to mount last (`ADR-0062`).
     */
    if (initialFocusOnMount.current) {
      rememberFocusedEditor(view);
    }
    builtWith.current = {
      mode: initialMode.current,
      canDrawMedia: initialRenderAttachment.current !== undefined,
      renderValues: initialDrawValues.current,
      drawMetadata: initialDrawMetadata.current,
      anchorSourceLines: initialAnchorSourceLines.current,
    };
    /*
     * Focus on the next frame rather than synchronously.
     *
     * When a focused element is removed from the page the browser moves focus
     * to the body, and it does that *after* the removal — so a view that focuses
     * itself synchronously can have that focus taken away moments later by a
     * surface that has just been destroyed. In development React mounts effects
     * twice, and the result was an editor that opened on a click and closed
     * itself before anyone could type: the second mount focused, the first
     * mount's teardown blurred, and the blur handler reads a blur as "the user
     * left, so save and close".
     *
     * A frame of waiting puts the focus after the browser's own fixup. The
     * pending frame is cancelled when the view goes away, so a destroyed view
     * never reaches for focus it should not have.
     */
    const focusFrame = initialFocusOnMount.current
      ? requestAnimationFrame(() => {
          view.focus();
        })
      : null;
    scheduleCaretReport(view);

    /*
     * Pointer coordinates are translated through CodeMirror's measured layout.
     * A web font can settle after the first frame and change every line's width,
     * which leaves that map stale until something asks for a new measurement.
     * Resize alone is not enough: the host size may be unchanged while the text
     * metrics inside it are not.
     */
    const measureFrame = requestAnimationFrame(() => {
      view.requestMeasure();
    });
    const measureObserver =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            view.requestMeasure();
          });
    measureObserver?.observe(view.contentDOM, { box: 'border-box' });
    const measureAfterFonts = (): void => {
      if (viewRef.current === view) {
        view.requestMeasure();
      }
    };
    void document.fonts?.ready.then(measureAfterFonts);

    /*
     * Leaving the editor is the moment a replacement that waited can land: the
     * caret is gone, so nothing about it can be taken away (`ADR-0289`).
     */
    const leave = (): void => {
      flushSnapshot();
      const waiting = deferredValue.current;
      if (waiting === null) {
        return;
      }
      deferredValue.current = null;
      if (waiting === view.state.doc.toString()) {
        return;
      }
      adopting.current = true;
      try {
        view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: waiting } });
      } finally {
        adopting.current = false;
      }
    };
    view.contentDOM.addEventListener('blur', leave);

    /*
     * An always-editable entry keeps the reading surface's tag click
     * (`ADR-0288`): the editor knows which token sits under the pointer, and
     * hands the caller the spelling the file contains — `#work`, or `:work:`
     * for a headline's list — because that is what a search query matches.
     */
    const activateTag = (event: MouseEvent): void => {
      const report = callbacks.current.onTagClick;
      if (report === undefined || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
      if (pos === null) {
        return;
      }
      const line = view.state.doc.lineAt(pos);
      const offset = pos - line.from;
      const token = tokenizeOrgLine(line.text).find(
        (candidate) =>
          candidate.kind === 'tag' && offset >= candidate.start && offset <= candidate.end,
      );
      if (token === undefined) {
        return;
      }
      const written = line.text.slice(token.start, token.end);
      event.preventDefault();
      report(written.startsWith('#') ? written : `:${written.slice(1)}:`);
    };
    view.contentDOM.addEventListener('click', activateTag);

    return () => {
      if (focusFrame !== null) {
        cancelAnimationFrame(focusFrame);
      }
      if (caretFrame !== null) {
        cancelAnimationFrame(caretFrame);
      }
      if (snapshotTimer !== null) {
        clearTimeout(snapshotTimer);
      }
      cancelAnimationFrame(measureFrame);
      measureObserver?.disconnect();
      view.contentDOM.removeEventListener('blur', leave);
      view.contentDOM.removeEventListener('click', activateTag);
      forgetFocusedEditor(view);
      view.destroy();
      viewRef.current = null;
    };
  }, [
    ariaLabel,
    editCompartment,
    extensionsCompartment,
    gutterCompartment,
    informationDrawing,
    mediaHost,
    modeCompartment,
  ]);

  /*
   * Adopt a replacement the parent made, such as reverting a cancelled edit —
   * without claiming the user typed it. The reader is not moved either: the
   * caret goes to the end of what arrived, which is where the text of a note
   * the writer just asked for begins to be theirs.
   *
   * A replacement that arrives while the writer has the keyboard waits for
   * them to leave it (`ADR-0289`): taking the caret away mid-word is a worse
   * answer than a page that is one keystroke behind. An undo from the
   * workspace's history is the exception — `externalRevision` says the caller
   * meant *this* replacement now, not an echo of the last edit.
   */
  useEffect(() => {
    const view = viewRef.current;
    if (view === null) {
      return;
    }
    /*
     * The counter is only compared when the caller has one: a surface that
     * stops passing it is not thereby asking for a replacement.
     */
    const forced =
      externalRevision !== undefined && adoptedRevision.current !== externalRevision;
    adoptedRevision.current = externalRevision;
    const current = view.state.doc.toString();
    const handedDown = parentValue.current;
    parentValue.current = value;
    if (current === value) {
      deferredValue.current = null;
      return;
    }
    // Edits the parent has not written back yet are the writer's; an incoming
    // value must not take them away while they are still at the keyboard.
    const unsaved = current !== handedDown;
    if (!forced && view.hasFocus && unsaved) {
      deferredValue.current = value;
      return;
    }
    deferredValue.current = null;
    adopting.current = true;
    try {
      view.dispatch({ changes: { from: 0, to: current.length, insert: value } });
    } finally {
      adopting.current = false;
    }
  }, [value, externalRevision]);

  /*
   * Follow the editable setting while the editor stays open, for the same
   * reason the drawing mode is a compartment: a stream that enters selection
   * mode must not lose the reader's place to show that the text cannot change.
   */
  useEffect(() => {
    if (builtEditable.current === editable) {
      return;
    }
    builtEditable.current = editable;
    viewRef.current?.dispatch({ effects: editCompartment.reconfigure(editabilityOf(editable)) });
  }, [editable, editCompartment]);

  /*
   * Host extensions carry the journal's logical segmentation. Reconfigure them
   * rather than remounting when older entries arrive, so the one editor keeps
   * its document, selection and native scroll snapshot.
   */
  useEffect(() => {
    if (builtEditorExtensions.current === editorExtensions) {
      return;
    }
    builtEditorExtensions.current = editorExtensions;
    viewRef.current?.dispatch({
      effects: extensionsCompartment.reconfigure(editorExtensions ?? []),
    });
  }, [editorExtensions, extensionsCompartment]);

  /*
   * Follow the mode setting while the editor stays open. Reconfiguring rather
   * than remounting is what keeps this a change of view instead of a loss of
   * place.
   */
  useEffect(() => {
    /*
     * Nothing to do when the view already draws this way: the editor is created
     * with it, and reconfiguring on mount would rebuild every decoration for no
     * reason — and the first moments after a mount are the ones where a stray
     * rebuild can cost the caret its focus.
     */
    if (
      builtWith.current.mode === mode &&
      builtWith.current.canDrawMedia === canDrawMedia &&
      builtWith.current.renderValues === renderValues &&
      builtWith.current.drawMetadata === (renderDocumentInformation !== undefined) &&
      builtWith.current.anchorSourceLines === anchorSourceLines
    ) {
      return;
    }
    builtWith.current = {
      mode,
      canDrawMedia,
      renderValues,
      drawMetadata: renderDocumentInformation !== undefined,
      anchorSourceLines,
    };
    viewRef.current?.dispatch({
      effects: modeCompartment.reconfigure(
        orgDecorations(mode, {
          host: mediaHost,
          canDrawAttachments: canDrawMedia,
          drawValues: renderValues,
          drawMetadata: renderDocumentInformation !== undefined,
          anchorSourceLines,
          resolveName: (name) => (callbacks.current.resolveName ?? slugOfName)(name),
          ...informationDrawing,
        }),
      ),
    });
  }, [
    mode,
    canDrawMedia,
    renderValues,
    renderDocumentInformation,
    anchorSourceLines,
    mediaHost,
    informationDrawing,
    modeCompartment,
  ]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: gutterCompartment.reconfigure(
        EditorView.editorAttributes.of({
          'data-org-gutters':
            initialGutters.current === false || !showGutter ? 'false' : 'true',
          'data-org-fold-gutter-always': alwaysShowFoldGutter ? 'true' : 'false',
        }),
      ),
    });
  }, [alwaysShowFoldGutter, showGutter, gutterCompartment]);

  const subscribeMedia = useCallback(
    (listener: () => void) => mediaHost.subscribe(listener),
    [mediaHost],
  );
  const media = useSyncExternalStore(subscribeMedia, () => mediaHost.snapshot());

  /*
   * A block widget leaves an empty node for React to fill after CodeMirror has
   * measured it. Tables, property lists and media then change that node's
   * height through a portal, and CodeMirror's coordinate map stays at the
   * empty node's size unless it is asked to measure again. The stale map sends
   * a click below a table to the following line, so the visual line and the
   * caret line disagree. Measure after the portals have committed, not when
   * the widget first appears.
   */
  useLayoutEffect(() => {
    const view = viewRef.current;
    if (view === null) {
      return;
    }
    /*
     * Portals can also grow after their first commit: an include reads another
     * file, and a picture arrives from disk. Those heights are not part of the
     * next React render this effect sees, so measure whenever the widget node
     * itself changes size.
     */
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            view.requestMeasure();
          });
    for (const request of media) {
      observer?.observe(request.node, { box: 'border-box' });
    }
    /*
     * Re-measure before this layout pass reaches paint. Waiting for the next
     * animation frame lets a measured table or image become visible first and
     * moves every following line afterwards, which is exactly the late jump
     * the stream anchor has to undo.
     */
    view.requestMeasure();
    const frame = requestAnimationFrame(() => {
      view.requestMeasure();
    });
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [media]);

  return (
    <>
      <div
        ref={containerRef}
        /*
         * Marks this surface as owning its own keys: the command registry skips
         * anything inside, so Cmd+Z stays the editor's undo rather than the
         * journal's.
         */
        data-org-editor="true"
        className="font-content-serif text-text-primary dark:text-text-soft"
        style={{ minHeight: minimumHeight, height }}
      />
      {/*
        Attachments, drawn by the host into the elements the widgets left for
        them. Rendering them here rather than inside the widget is what keeps
        the component inside the application's providers — and keeps the file
        the only thing the editor owns (`ADR-0002`).
      */}
      {media.map((request) =>
        request.kind === 'embed'
          ? createPortal(<VideoEmbed embed={request.embed} />, request.node, request.id)
          : request.kind === 'media'
          ? createPortal(
              renderAttachment?.(request.path, request.label) ?? request.label ?? request.path,
              request.node,
              request.id,
            )
          : request.kind === 'include'
          ? createPortal(
              <IncludedText
                directive={request.directive}
                written={request.written}
                inducedLevel={request.inducedLevel}
              />,
              request.node,
              request.id,
            )
          : request.kind === 'properties'
          ? createPortal(<PropertyList rows={request.rows} />, request.node, request.id)
          : request.kind === 'source-toggle'
          ? createPortal(
              <SourceRangeToggle
                sourceName={request.sourceName}
                onToggle={request.onToggle}
                onNavigateOut={request.onNavigateOut}
              />,
              request.node,
              request.id,
            )
          : request.kind === 'information'
          ? createPortal(
              renderDocumentInformation?.(request) ?? <InlineDocumentSource {...request} />,
              request.node,
              request.id,
            )
          : createPortal(
              <OrgTable
                rows={request.rows}
                headCount={request.headCount}
                alignments={request.alignments}
                sourceLineStart={request.sourceLineStart}
                /*
                 * A cell is Org text, so it is drawn by the same reader that
                 * draws a line of prose — a link in a cell is a link here too.
                 */
                renderCell={(cell) => <OrgText content={cell} />}
              />,
              request.node,
              request.id,
            ),
      )}
    </>
  );
};

export default OrgEditor;
