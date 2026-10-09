import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useSyncExternalStore,
  type ReactNode,
  type Ref,
} from 'react';
import { createPortal } from 'react-dom';
import { Compartment } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import type { LineRange } from '@orgdown/orgdown-core';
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
}

interface OrgEditorProps {
  /** Text the editor starts with. Later changes are owned by the editor. */
  readonly value: string;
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
   * How Org's syntax is shown while editing (`ADR-0044`).
   *
   * `live` draws the text as writing and brings an element's syntax back while
   * the caret is inside it; `source` shows every character all the time. It is a
   * prop rather than a constant because the setting can change while the editor
   * is open, and losing the caret to reload the component would be a worse
   * answer than reconfiguring the view.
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
  onChange,
  onSave,
  onCancel,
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
  /** Whether a host can actually draw an attachment. */
  const canDrawMedia = renderAttachment !== undefined;
  const callbacks = useRef({
    onChange,
    onSave,
    onCancel,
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
            }),
          ),
          { gutters },
        ),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            if (!adopting.current) {
              callbacks.current.onChange(update.state.doc.toString());
            }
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
    rememberFocusedEditor(view);
    builtWith.current = {
      mode: initialMode.current,
      canDrawMedia: renderAttachment !== undefined,
      renderValues: initialDrawValues.current,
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
    const focusFrame = requestAnimationFrame(() => {
      view.focus();
    });
    reportCaret(view);

    return () => {
      cancelAnimationFrame(focusFrame);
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
   */
  useEffect(() => {
    const view = viewRef.current;
    if (view === null) {
      return;
    }
    const current = view.state.doc.toString();
    if (current === value) {
      return;
    }
    adopting.current = true;
    try {
      view.dispatch({ changes: { from: 0, to: current.length, insert: value } });
    } finally {
      adopting.current = false;
    }
  }, [value]);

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
      builtWith.current.renderValues === renderValues
    ) {
      return;
    }
    builtWith.current = { mode, canDrawMedia, renderValues };
    viewRef.current?.dispatch({
      effects: modeCompartment.reconfigure(
        orgDecorations(mode, {
          host: mediaHost,
          canDrawAttachments: canDrawMedia,
          drawValues: renderValues,
          resolveName: (name) => (callbacks.current.resolveName ?? slugOfName)(name),
        }),
      ),
    });
  }, [mode, canDrawMedia, renderValues, mediaHost, modeCompartment]);

  const subscribeMedia = useCallback(
    (listener: () => void) => mediaHost.subscribe(listener),
    [mediaHost],
  );
  const media = useSyncExternalStore(subscribeMedia, () => mediaHost.snapshot());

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
        className="font-content min-h-[3rem] text-body text-text-primary"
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
