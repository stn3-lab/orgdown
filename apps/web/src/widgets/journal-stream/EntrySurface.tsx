import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { useMemoizedFn } from 'ahooks';
import { toggleCheckboxOnLine } from '@orgdown/orgdown-core';
import DocumentText from '@/shared/components/DocumentText';
import type { EditorMode } from '@/shared/lib/settings/editor-mode';
import type { LinkAction } from '@/shared/lib/org/classify-link';
import type { ResolveNoteName } from '@/shared/lib/org/note-names';
import {
  OrgEditor,
  type OrgCaretContext,
  type OrgEditorHandle,
} from '@/features/org-editor';
import LinkMenu from '@/features/link-completion/components/LinkMenu';
import { useLinkCompletion } from '@/features/link-completion';
import { contentFromEntryDocument, entryAsDocument } from './model/entry-document';
import { registerEntryFlush } from './model/entry-flush';

/** How long typing rests before the entry writes itself. */
const SAVE_DELAY = 500;

/**
 * How far outside the window an entry still keeps its editor.
 *
 * Mounting happens at the closer edge and releasing at the farther one, so a
 * row that hovers around the boundary is not built and destroyed on every
 * scroll tick. The numbers are distances from the viewport, not screen rows:
 * the plan's budget is "one viewport plus two rows" of editors in the document
 * (`ADR-0291`).
 */
const NEAR_MARGIN = '800px 0px';
const FAR_MARGIN = '1600px 0px';

/** What a card can ask of the surface that holds its text. */
export interface EntrySurfaceHandle {
  /** Writes whatever is waiting, and resolves when the queue is idle. */
  readonly flush: () => Promise<void>;
  /** Whether the text on screen is ahead of the file. */
  readonly isDirty: () => boolean;
  /** Puts the caret at one edge of this entry. */
  readonly focusBoundary: (where: 'start' | 'end') => void;
}

interface EntrySurfaceProps {
  /** The text as the file has it. */
  readonly content: string;
  /** Org heading depth the entry's first line carries in its bucket. */
  readonly headlineLevel: number;
  /**
   * Writes one entry's text.
   *
   * Rejects when the file could not be written; the surface then says so and
   * keeps the text, rather than pretending the write happened.
   */
  readonly onSave: (text: string) => Promise<void>;
  /** Reports a successful write, so the page's own copy can follow. */
  readonly onSaved?: ((text: string) => void) | undefined;
  /** Reports typing, for a surface that reads the current text. */
  readonly onTextChange?: ((text: string) => void) | undefined;
  /** Reports the caret and selection inside the entry. */
  readonly onCaretContext?: ((context: OrgCaretContext) => void) | undefined;
  /**
   * Moves to the adjacent entry when an arrow key leaves this one.
   *
   * @param direction - The entry before or after this one.
   */
  readonly onNavigateBoundary?:
    | ((direction: 'before' | 'after') => void)
    | undefined;
  /** Opens a link the writer asked for. */
  readonly onOpenLink?: ((action: LinkAction) => void) | undefined;
  /** Turns a clicked tag into whatever the page does with tags. */
  readonly onTagClick?: ((tagToken: string) => void) | undefined;
  /** Offers to remove an entry the writer emptied. */
  readonly onDeleteRequest?: (() => void) | undefined;
  /**
   * Makes the whole card a choice instead of a writing surface.
   *
   * Present means the journal is picking entries: the text stops being editable
   * and a click anywhere on it chooses the entry.
   */
  readonly onChoose?: (() => void) | undefined;
  /** How Org's syntax is drawn. */
  readonly editorMode?: EditorMode | undefined;
  /** Whether Org's values are drawn as shapes. */
  readonly renderValues?: boolean | undefined;
  /** Which note a written name points at. */
  readonly resolveName?: ResolveNoteName | undefined;
  /** Draws an attachment the entry links to. */
  readonly renderAttachment?:
    | ((path: string, label: string | null) => ReactNode)
    | undefined;
  /**
   * Reports a change between the reading and the editor before React commits it.
   *
   * The page uses this to hold the record under the reader still when another
   * entry changes height. A surface cannot protect the rest of the stream on
   * its own.
   */
  readonly onBeforeSwap?: ((surface: HTMLElement) => void) | undefined;
  /**
   * Restores the page's reading anchor after React commits the swap and after
   * later size changes while CodeMirror finishes measuring itself.
   */
  readonly onAfterSwap?: (() => void) | undefined;
  /** Reports that the embedded editor finished measuring its geometry. */
  readonly onEditorGeometryChange?: (() => void) | undefined;
}

/**
 * One entry's text: an editor when the entry is near, a reading when it is not.
 *
 * There is no reading mode and no editing mode (`ADR-0291`). An entry in view
 * is the editor; an entry far down the stream is the same text drawn by the
 * reading renderer, so a hundred records do not become a hundred CodeMirror
 * views. Clicking the far reading opens the editor under the pointer.
 *
 * The text is saved by the surface, not by a dialog: typing rests for half a
 * second and writes, leaving the entry or the page writes immediately, and the
 * writes leave one at a time so two saves cannot race over one file.
 *
 * @param props - Component props.
 * @param ref - Handle a card uses to finish writing before it acts on the entry.
 * @returns The rendered surface.
 */
const EntrySurface = forwardRef<EntrySurfaceHandle, EntrySurfaceProps>(
  (
    {
      content,
      headlineLevel,
      onSave,
      onSaved,
      onTextChange,
      onCaretContext,
      onNavigateBoundary,
      onOpenLink,
      onTagClick,
      onDeleteRequest,
      onChoose,
      editorMode,
      renderValues,
      resolveName,
      renderAttachment,
      onBeforeSwap,
      onAfterSwap,
      onEditorGeometryChange,
    },
    ref,
  ) => {
    const rootRef = useRef<HTMLDivElement>(null);
    const editorRef = useRef<OrgEditorHandle>(null);
    /** The entry as the same Org document the note surfaces read and edit. */
    const entryDocument = entryAsDocument(content, headlineLevel);
    /** Whether the entry is close enough to the window to keep an editor. */
    const [isNear, setIsNear] = useState(false);
    /** Whether a click asked for the editor while the entry was far away. */
    const [isOpened, setIsOpened] = useState(false);
    /**
     * The height the surface had before its last reading/editor swap.
     *
     * CodeMirror has a short first frame before it measures a long document.
     * Replacing a tall reading with that frame collapses every row below it
     * for one paint, then grows again when CodeMirror measures. Keeping the
     * old height as a floor makes the swap height-preserving from the first
     * frame; the stream's scroll anchor then handles only the real few-pixel
     * difference between the two renderings.
     */
    const [surfaceFloor, setSurfaceFloor] = useState<number | null>(null);
    /** The text as the writer has it, which may be ahead of the file. */
    const [draft, setDraft] = useState(entryDocument);
    /** An emptied entry says so instead of writing a blank line. */
    const [isEmpty, setIsEmpty] = useState(false);
    /** A failed write stays visible until it succeeds or the text changes. */
    const [saveFailed, setSaveFailed] = useState(false);
    const draftRef = useRef(entryDocument);
    const savedRef = useRef(entryDocument);
    /** The content the file holds, without the display heading. */
    const savedContentRef = useRef(content);
    /** The newest content the writer asked to keep. */
    const desiredContentRef = useRef(content);
    /** The content of the write at the tail of the queue, if one is waiting. */
    const pendingContentRef = useRef<string | null>(null);
    const dirtyRef = useRef(false);
    const focusedRef = useRef(false);
    /** Where the caret is now, for deciding when an arrow leaves the entry. */
    const caretContextRef = useRef<OrgCaretContext | null>(null);
    /** A boundary requested before this entry's editor had mounted. */
    const pendingBoundaryRef = useRef<'start' | 'end' | null>(null);
    const choosingRef = useRef(onChoose !== undefined);
    const isNearRef = useRef(false);
    const isOpenedRef = useRef(false);
    const editingRef = useRef(false);
    /** The place the pointer landed, so the caret can arrive there. */
    const pendingPoint = useRef<{ readonly x: number; readonly y: number } | null>(null);
    /** The last queued write; each new one waits for it. */
    const queue = useRef<Promise<void>>(Promise.resolve());
    const timer = useRef<number | undefined>(undefined);
    const onChange = useMemoizedFn((text: string) => onTextChange?.(text));
    const onSavedNow = useMemoizedFn((text: string) => onSaved?.(text));
    const saveNow = useMemoizedFn((text: string) => onSave(text));
    const holdSurfaceHeight = useMemoizedFn((surface: HTMLElement) => {
      const height = surface.getBoundingClientRect().height;
      if (height > 0) {
        setSurfaceFloor(height);
      }
    });

    const choosing = onChoose !== undefined;

    /*
     * The editor follows the window. One observer mounts and a farther one
     * releases, so a row that sits on the boundary is not rebuilt on every
     * scroll tick. An entry being written in, or holding unsaved text, is never
     * released: the surface waits until the writer is done with it.
     */
    useEffect(() => {
      const node = rootRef.current;
      if (node === null || typeof IntersectionObserver === 'undefined') {
        return;
      }
      const near = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            if (isNearRef.current) {
              return;
            }
            isNearRef.current = true;
            holdSurfaceHeight(node);
            onBeforeSwap?.(node);
            setIsNear(true);
          }
        },
        { rootMargin: NEAR_MARGIN },
      );
      const far = new IntersectionObserver(
        (entries) => {
          const stillNear = entries.some((entry) => entry.isIntersecting);
          if (stillNear || dirtyRef.current || focusedRef.current || choosingRef.current) {
            return;
          }
          if (!isNearRef.current && !isOpenedRef.current) {
            return;
          }
          isNearRef.current = false;
          isOpenedRef.current = false;
          /*
           * Reading is rendered synchronously. Keeping the editor's height as
           * a floor here only postpones any real difference for a few frames
           * and then releases it while the reader is moving, which reads as a
           * second, delayed jump. Only the reading-to-editor direction needs a
           * floor while CodeMirror measures its first frame.
           */
          setSurfaceFloor(null);
          onBeforeSwap?.(node);
          setIsOpened(false);
          setIsNear(false);
        },
        { rootMargin: FAR_MARGIN },
      );
      near.observe(node);
      far.observe(node);
      return () => {
        near.disconnect();
        far.disconnect();
      };
    }, [holdSurfaceHeight, onBeforeSwap]);

    const flush = useMemoizedFn(async (): Promise<void> => {
      window.clearTimeout(timer.current);
      timer.current = undefined;
      /*
       * Read the authoritative editor text when it is mounted. React may hold
       * the previous settled snapshot for a few milliseconds, while a flush
       * can be requested synchronously by paste, blur or a card action.
       */
      const text = editorRef.current?.text() ?? draftRef.current;
      if (text !== draftRef.current) {
        draftRef.current = text;
        setDraft(text);
      }
      if (text === savedRef.current) {
        desiredContentRef.current = contentFromEntryDocument(text);
        dirtyRef.current = false;
        return;
      }
      const nextContent = contentFromEntryDocument(text);
      desiredContentRef.current = nextContent;
      if (nextContent.trim() === '') {
        /*
         * An empty record is not an edit to write: it is a record nobody meant
         * to keep. The card says so and offers the delete, rather than leaving
         * a blank line in the journal (`ADR-0291`).
         */
        setIsEmpty(true);
        return;
      }
      setIsEmpty(false);
      dirtyRef.current = true;
      /*
       * Blur and a retry button can ask for the same write in the same click.
       * The queue already owns that content: wait for it instead of appending
       * a second write of the same words (`ADR-0291`).
       */
      if (pendingContentRef.current === nextContent) {
        await queue.current.catch(() => undefined);
        return;
      }
      /*
       * Reverting to what the file already holds cancels the queued write.
       * The queued run sees a newer desire when it reaches the front and skips
       * itself, so the old sentence cannot land after the revert.
       */
      if (nextContent === savedContentRef.current) {
        dirtyRef.current = false;
        return;
      }
      pendingContentRef.current = nextContent;
      const writing = text;
      const run = queue.current
        .catch(() => undefined)
        .then(async () => {
          if (desiredContentRef.current !== nextContent) {
            if (pendingContentRef.current === nextContent) {
              pendingContentRef.current = null;
            }
            return;
          }
          /*
           * A write that was queued before an earlier one landed has nothing
           * left to do: the file already holds this text, and writing it twice
           * would make one undo step look like two (`ADR-0291`).
           */
          if (nextContent === savedContentRef.current) {
            if (pendingContentRef.current === nextContent) {
              pendingContentRef.current = null;
            }
            dirtyRef.current = draftRef.current !== savedRef.current;
            return;
          }
          let failed = false;
          try {
            await saveNow(nextContent);
            savedContentRef.current = nextContent;
            const normalised = entryAsDocument(nextContent, headlineLevel);
            savedRef.current = normalised;
            if (draftRef.current === writing) {
              draftRef.current = normalised;
              setDraft(normalised);
            }
            setSaveFailed(false);
            onSavedNow(nextContent);
          } catch {
            failed = true;
            setSaveFailed(true);
          } finally {
            if (pendingContentRef.current === nextContent) {
              pendingContentRef.current = null;
            }
            dirtyRef.current = draftRef.current !== savedRef.current;
            /*
             * Text typed while the write was in flight still needs its turn;
             * a failed write does not retry itself — the card says so and the
             * writer decides (`ADR-0291`).
             */
            if (!failed && dirtyRef.current && timer.current === undefined) {
              timer.current = window.setTimeout(() => {
                timer.current = undefined;
                if (dirtyRef.current) {
                  void flush();
                }
              }, SAVE_DELAY);
            }
          }
        });
      queue.current = run;
      await run;
    });

    const handleChange = useMemoizedFn((text: string) => {
      draftRef.current = text;
      desiredContentRef.current = contentFromEntryDocument(text);
      dirtyRef.current = text !== savedRef.current;
      setDraft(text);
      setIsEmpty(false);
      onChange(contentFromEntryDocument(text));
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        timer.current = undefined;
        void flush();
      }, SAVE_DELAY);
    });

    /*
     * A replacement from outside — an undo in the workspace's history, another
     * surface writing the same file — is adopted when nobody is typing. While
     * the writer is in the entry, their text wins: a save that would arrive
     * over it is the page being one keystroke behind, not a correction.
     */
    useEffect(() => {
      const next = entryAsDocument(content, headlineLevel);
      if (next === savedRef.current || next === draftRef.current) {
        return;
      }
      /*
       * Text the writer has not saved yet wins over anything that arrives; the
       * write is either in flight or about to be, and adopting a snapshot that
       * predates it would put the file's old words under their hands.
       */
      if (dirtyRef.current) {
        return;
      }
      savedRef.current = next;
      savedContentRef.current = content;
      desiredContentRef.current = content;
      draftRef.current = next;
      setDraft(next);
    }, [content, headlineLevel]);

    /*
     * Typing is not the only way text changes: a checkbox in the reading is
     * still a task, and the click writes through the same queue.
     */
    const toggleCheckbox = (lineIndex: number) => {
      const next = toggleCheckboxOnLine(draftRef.current, lineIndex);
      draftRef.current = next;
      dirtyRef.current = next !== savedRef.current;
      setDraft(next);
      void flush();
    };

    /*
     * The page's own writes — a capture, a move, a promotion — must not read
     * the files while an entry is mid-save, so they ask every mounted entry to
     * finish first (`entry-flush.ts`).
     */
    useEffect(() => registerEntryFlush(() => flush()), [flush]);

    /*
     * A page that is being left, hidden or taken away writes before it goes:
     * the debounce must never be the difference between a thought and a file.
     */
    useEffect(() => {
      const write = (): void => {
        if (dirtyRef.current) {
          void flush();
        }
      };
      const onHide = (): void => {
        if (document.visibilityState === 'hidden') {
          write();
        }
      };
      window.addEventListener('pagehide', write);
      document.addEventListener('visibilitychange', onHide);
      return () => {
        window.removeEventListener('pagehide', write);
        document.removeEventListener('visibilitychange', onHide);
        write();
        window.clearTimeout(timer.current);
      };
    }, [flush]);

    /*
     * Choosing entries is not editing them: whatever was typed is written, and
     * the reading becomes the whole click target (`ADR-0291`).
     */
    useEffect(() => {
      choosingRef.current = choosing;
      if (choosing) {
        void flush();
      }
    }, [choosing, flush]);

    const editing = !choosing && (isNear || isOpened);

    useLayoutEffect(() => {
      if (editingRef.current !== editing) {
        editingRef.current = editing;
        onAfterSwap?.();
      }
      const point = pendingPoint.current;
      pendingPoint.current = null;
      if (!editing || point === null) {
        return;
      }
      /*
       * A frame of waiting: the view is built after this effect, and a caret
       * asked for too early lands at offset zero instead of under the pointer.
       */
      const frame = requestAnimationFrame(() => {
        editorRef.current?.focusAtPoint(point.x, point.y);
      });
      return () => {
        cancelAnimationFrame(frame);
      };
    }, [editing, onAfterSwap]);

    useLayoutEffect(() => {
      if (!editing) {
        return;
      }
      const boundary = pendingBoundaryRef.current;
      if (boundary === null) {
        return;
      }
      pendingBoundaryRef.current = null;
      const frame = requestAnimationFrame(() => {
        editorRef.current?.focusBoundary(boundary);
      });
      return () => {
        cancelAnimationFrame(frame);
      };
    }, [editing]);

    useImperativeHandle(
      ref,
      () => ({
        flush: () => flush(),
        isDirty: () => dirtyRef.current,
        focusBoundary: (where) => {
          const editor = editorRef.current;
          if (editor !== null) {
            editor.focusBoundary(where);
            return;
          }
          pendingBoundaryRef.current = where;
          isOpenedRef.current = true;
          setIsOpened(true);
        },
      }),
      [flush],
    );

    const handleBoundaryKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
      if (
        event.nativeEvent.isComposing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      ) {
        return;
      }
      const context = caretContextRef.current;
      if (context === null || context.selection !== null) {
        return;
      }
      if (event.key === 'ArrowUp' && context.atStart) {
        event.preventDefault();
        event.stopPropagation();
        onNavigateBoundary?.('before');
      } else if (event.key === 'ArrowDown' && context.atEnd) {
        event.preventDefault();
        event.stopPropagation();
        onNavigateBoundary?.('after');
      }
    };

    /**
     * Opens the editor where the pointer asked.
     * @param event - The click or key that activated the reading.
     */
    const open = (event: MouseEvent | KeyboardEvent): void => {
      if (choosing) {
        onChoose?.();
        return;
      }
      /*
       * A checkbox, a link or a tag inside the reading has its own meaning;
       * those clicks are not a request to put the caret in the sentence.
       */
      const inside = event.target as HTMLElement;
      if (inside.closest('input, a, button') !== null) {
        return;
      }
      if (rootRef.current !== null) {
        holdSurfaceHeight(rootRef.current);
        onBeforeSwap?.(rootRef.current);
      }
      if ('clientX' in event) {
        pendingPoint.current = { x: event.clientX, y: event.clientY };
      }
      isOpenedRef.current = true;
      setIsOpened(true);
    };

    const link = useLinkCompletion({
      onWrite: ({ from, to }, insertion) => {
        editorRef.current?.replaceRange(from, to, insertion);
      },
    });

    return (
      <div
        ref={rootRef}
        style={surfaceFloor === null ? undefined : { minHeight: surfaceFloor }}
        onKeyDownCapture={handleBoundaryKeyDown}
        onFocus={() => {
          focusedRef.current = true;
        }}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            focusedRef.current = false;
            if (dirtyRef.current) {
              void flush();
            }
          }
        }}
      >
        {editing ? (
          <div className="relative min-w-0">
            <OrgEditor
              ref={editorRef}
              mode={editorMode}
              renderValues={renderValues}
              /*
               * An entry is a field in a stream, not a document anybody
               * arranges: without this the editor's margin (fold chevrons,
               * block handles) pushed the writing 28.8px right of the reading
               * it replaced (`ADR-0121`).
               */
              gutters={false}
              // Keep a heading-only entry exactly as tall as its reading.
              minimumHeight={0}
              // Let the stream anchor the sentence under the reader when
              // CodeMirror refines a long entry's height estimates.
              anchorSourceLines
              focusOnMount={false}
              renderAttachment={renderAttachment}
              value={draft}
              onChange={handleChange}
              onSave={() => {
                void flush();
              }}
              onCancel={() => {
                // There is nothing to close: the entry is always the editor.
              }}
              onTagClick={onTagClick}
              onOpenLink={onOpenLink}
              resolveName={resolveName}
              onCaretContext={(context) => {
                caretContextRef.current = context;
                link.onCaretContext(context);
                onCaretContext?.(context);
              }}
              onGeometryChange={onEditorGeometryChange}
              onMenuKey={link.onMenuKey}
              ariaLabel="编辑条目"
            />
            {link.menu !== null && (
              <div
                className="absolute z-20 w-full max-w-sm"
                style={{
                  top: link.menu.top ?? undefined,
                  left: link.menu.left ?? undefined,
                }}
              >
                <LinkMenu
                  scope={link.scope}
                  rows={link.rows}
                  query={link.menu.fragment.query}
                  activeIndex={link.activeIndex}
                  onSelect={link.select}
                  onHover={link.setActiveIndex}
                />
              </div>
            )}
          </div>
        ) : (
          <div
            role="button"
            tabIndex={0}
            data-org-reading="true"
            onClick={open}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                open(event);
              }
            }}
            className="cursor-text"
          >
            {/*
              The same text, drawn by the same renderer the rest of the
              application reads with: an entry away from the window is still a
              reading, and it becomes the editor when the reader reaches it.
            */}
            <DocumentText
              content={draft}
              compactSourceBlocks
              renderValues={renderValues}
              face="document"
              /* Choosing an entry is not a moment for following a tag. */
              onTagClick={choosing ? undefined : onTagClick}
              onOpenReference={(reference, name) =>
                onOpenLink?.(
                  name === undefined
                    ? { kind: 'internal', reference }
                    : { kind: 'name', name },
                )
              }
              renderAttachment={renderAttachment}
              onToggleCheckbox={choosing ? undefined : toggleCheckbox}
            />
          </div>
        )}

        {isEmpty && (
          <p className="mt-1 flex items-center gap-2 text-label text-functional-error" role="status">
            这条是空的。
            {onDeleteRequest !== undefined && (
              <button
                type="button"
                onClick={onDeleteRequest}
                className="underline hover:text-text-primary"
              >
                删除这条
              </button>
            )}
          </p>
        )}

        {saveFailed && (
          <p className="mt-1 flex items-center gap-2 text-label text-functional-error" role="alert">
            没存上。
            <button
              type="button"
              onClick={() => {
                void flush();
              }}
              className="underline hover:text-text-primary"
            >
              重试
            </button>
          </p>
        )}
      </div>
    );
  },
);

EntrySurface.displayName = 'EntrySurface';

export default EntrySurface;
