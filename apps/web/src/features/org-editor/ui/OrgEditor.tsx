import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  type ReactNode,
  type Ref,
} from 'react';
import { createPortal } from 'react-dom';
import { Info } from 'lucide-react';
import { Compartment, EditorState, StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';
import { tokenizeOrgLine, type LineRange } from '@orgdown/orgdown-core';
import type { LinkAction } from '@/shared/lib/org/classify-link';
import { slugOfName, type ResolveNoteName } from '@/shared/lib/org/note-names';
import type { EditorMode } from '@/shared/lib/settings/editor-mode';
import OrgTable from '@/shared/components/OrgTable';
import OrgText from '@/shared/components/OrgText';
import IncludedText from '@/shared/components/IncludedText';
import PropertyList from '@/shared/components/PropertyList';
import VideoEmbed from '@/shared/components/VideoEmbed';
import { WidgetHost } from '../model/widget-host';
import { forgetFocusedEditor, rememberFocusedEditor } from '../model/focused-editor';
import { orgDecorations, orgEditorExtensions, type OrgEditorCallbacks } from '../model/editor-extensions';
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
  /** The whole document, so a caller can look at what surrounds the caret. */
  readonly text: string;
  /** Caret offset. */
  readonly caret: number;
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
}

/** What a caller can ask the editor to do (`F-OE-009`). */
export interface OrgEditorHandle {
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
  readonly replaceRange: (from: number, to: number, insert: string, caret?: number) => void;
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
  /** Called on every edit. */
  readonly onChange: (value: string) => void;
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
  readonly onCaretContext?: (context: OrgCaretContext) => void;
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
   * Opens the document information margin for a metadata block.
   *
   * Its presence also asks live preview to fold metadata and drawers into
   * locators. A journal entry or another embedded editor leaves it out and
   * keeps the previous rendering.
   */
  readonly onOpenMetadata?: ((line: number) => void) | undefined;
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
  onSave,
  onCancel,
  onTagClick,
  onOpenLink,
  ariaLabel,
  onCaretContext,
  onMenuKey,
  noteSlug,
  resolveName,
  onMoveBlockToNote,
  ref,
  mode = 'live',
  renderValues = false,
  onOpenMetadata,
  renderAttachment,
  gutters,
}: OrgEditorProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  /*
   * The drawing mode lives in a compartment rather than in a fixed extension:
   * changing the setting reconfigures the view in place, so the caret, the
   * selection and the undo history all survive it.
   */
  const modeCompartment = useRef(new Compartment()).current;
  /*
   * Whether the text may change, in its own compartment for the same reason:
   * a stream that enters selection mode turns the writing off without losing
   * the reader's place or the undo history underneath.
   */
  const editCompartment = useRef(new Compartment()).current;
  /** What the view was last configured to allow, so a redundant rebuild is skipped. */
  const builtEditable = useRef(editable);
  /*
   * Whether this mount waits for the pointer rather than taking the keyboard.
   * Read from a ref: mounting is what it decides, and a later change of prop
   * must not reach back and focus an editor that has long been on screen.
   */
  const initialFocusOnMount = useRef(focusOnMount);
  const initialMode = useRef(mode);
  /**
   * The value setting as the view was *built* with.
   *
   * Read from a ref rather than the prop at build time for the same reason the
   * mode is: the effect that follows a change reads `builtWith` to decide
   * whether there is anything to do, and a build that picked up a newer prop
   * than it recorded would reconfigure itself for nothing.
   */
  const initialDrawValues = useRef(renderValues);
  const initialDrawMetadata = useRef(onOpenMetadata !== undefined);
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
    drawMetadata: onOpenMetadata !== undefined,
  });
  /*
   * Where live preview's widgets ask for the application's own media component
   * (`widget-host.ts`): the widget is a bare DOM node outside React, and the
   * component needs the providers it was written against.
   */
  const mediaHost = useRef(new WidgetHost()).current;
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
    onSave,
    onCancel,
    onTagClick,
    onOpenLink,
    onCaretContext,
    onMenuKey,
    noteSlug,
    resolveName,
    onMoveBlockToNote,
  });
  const initialValue = useRef(value);

  useEffect(() => {
    callbacks.current = {
      onChange,
      onSave,
      onCancel,
      onTagClick,
      onOpenLink,
      onCaretContext,
      onMenuKey,
      noteSlug,
      resolveName,
      onMoveBlockToNote,
    };
  });

  useImperativeHandle(
    ref,
    () => ({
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
      replaceRange: (from, to, insert, caret) => {
        const view = viewRef.current;
        if (view === null) {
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
    const coords = view.coordsAtPos(caret);
    const container = containerRef.current?.getBoundingClientRect();

    report({
      text: view.state.doc.toString(),
      caret,
      bottom: coords === null || container === undefined ? null : coords.bottom - container.top,
      left: coords === null || container === undefined ? null : coords.left - container.left,
      selection: view.state.selection.main.empty
        ? null
        : {
            from: view.state.selection.main.from,
            to: view.state.selection.main.to,
          },
    });
  };

  useEffect(() => {
    const parent = containerRef.current;
    if (parent === null) {
      return;
    }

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
              canDrawAttachments: renderAttachment !== undefined,
              /*
               * Read through the ref at draw time, not captured here: the notes
               * arrive after the view is built, and a resolution frozen at that
               * moment would leave every title-only link stale for as long as the
               * editor stayed open (`ADR-0153`).
               */
              resolveName: (name) => (callbacks.current.resolveName ?? slugOfName)(name),
              drawValues: initialDrawValues.current,
              drawMetadata: initialDrawMetadata.current,
            }),
          ),
          { gutters },
        ),
        EditorView.editorAttributes.of({
          'data-org-gutters': gutters === false ? 'false' : 'true',
        }),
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
          if (update.docChanged) {
            if (!adopting.current) {
              callbacks.current.onChange(update.state.doc.toString());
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
            reportCaret(update.view);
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
      canDrawMedia: renderAttachment !== undefined,
      renderValues: initialDrawValues.current,
      drawMetadata: initialDrawMetadata.current,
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
    reportCaret(view);

    /*
     * Leaving the editor is the moment a replacement that waited can land: the
     * caret is gone, so nothing about it can be taken away (`ADR-0289`).
     */
    const leave = (): void => {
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
      view.contentDOM.removeEventListener('blur', leave);
      view.contentDOM.removeEventListener('click', activateTag);
      forgetFocusedEditor(view);
      view.destroy();
      viewRef.current = null;
    };
  }, [ariaLabel]);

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
      builtWith.current.drawMetadata === (onOpenMetadata !== undefined)
    ) {
      return;
    }
    builtWith.current = {
      mode,
      canDrawMedia,
      renderValues,
      drawMetadata: onOpenMetadata !== undefined,
    };
    viewRef.current?.dispatch({
      effects: modeCompartment.reconfigure(
        orgDecorations(mode, {
          host: mediaHost,
          canDrawAttachments: canDrawMedia,
          drawValues: renderValues,
          drawMetadata: onOpenMetadata !== undefined,
          resolveName: (name) => (callbacks.current.resolveName ?? slugOfName)(name),
        }),
      ),
    });
  }, [mode, canDrawMedia, renderValues, onOpenMetadata, mediaHost, modeCompartment]);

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
        className="font-content-serif min-h-[3rem] text-text-primary"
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
          : request.kind === 'metadata'
          ? createPortal(
              <button
                type="button"
                onClick={() => onOpenMetadata?.(request.startLine)}
                className={`cm-org-metadata-anchor inline-flex h-6 max-w-full items-center gap-1 rounded-[6px] px-2 text-label transition-colors hover:bg-bg-ui ${
                  request.closed ? 'text-text-disabled' : 'text-functional-error'
                }`}
              >
                <Info size={11} strokeWidth={1.6} aria-hidden="true" />
                <span className="truncate">{request.label}</span>
                {!request.closed && <span>未闭合</span>}
              </button>,
              request.node,
              request.id,
            )
          : createPortal(
              <OrgTable
                rows={request.rows}
                headCount={request.headCount}
                alignments={request.alignments}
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
