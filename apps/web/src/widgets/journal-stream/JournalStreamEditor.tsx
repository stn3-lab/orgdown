import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  type ReactNode,
} from 'react';
import { useMemoizedFn } from 'ahooks';
import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';
import type { EditorMode } from '@/shared/lib/settings/editor-mode';
import type { ResolveNoteName } from '@/shared/lib/org/note-names';
import type { LinkAction } from '@/shared/lib/org/classify-link';
import type { OrgCaretContext } from '@/features/org-editor';
import JournalEditorSurface from './JournalEditorSurface';
import { useJournalDocumentMapping } from './model/use-journal-document-mapping';

/** Text selected while the caret stays inside one record. */
export interface JournalEntryTextSelection {
  readonly ref: JournalEntryRef;
  readonly text: string;
  readonly from: number;
  readonly to: number;
}

/** What a page can ask of the one journal editor. */
export interface JournalStreamEditorHandle {
  /** Writes every dirty entry and resolves when their queues are idle. */
  readonly flush: () => Promise<void>;
  /** Whether any entry still differs from its file value. */
  readonly isDirty: () => boolean;
  /** Inserts older buckets above the current viewport. */
  readonly insertOlder: (entries: readonly JournalEntryRef[]) => void;
  /** Inserts newly captured entries below the current document. */
  readonly appendEntries: (entries: readonly JournalEntryRef[]) => void;
  /** Reconciles order, removals and externally changed file contents. */
  readonly syncEntries: (entries: readonly JournalEntryRef[]) => void;
  /** Reads one entry's current text before a page action acts on it. */
  readonly contentOf: (ref: JournalEntryRef) => string | null;
}

interface JournalStreamEditorProps {
  /** Entries loaded for the first paint, in carrier order. */
  readonly entries: readonly JournalEntryRef[];
  /** Writes one entry back to its bucket. */
  readonly onSave: (ref: JournalEntryRef, content: string) => Promise<void>;
  /** Reports a failed write without discarding the editor's text. */
  readonly onSaveError?: ((error: unknown) => void) | undefined;
  /** How Org syntax is drawn. */
  readonly editorMode?: EditorMode | undefined;
  /** Whether Org values are drawn as shapes. */
  readonly renderValues?: boolean | undefined;
  /** Resolves a name written in a link. */
  readonly resolveName?: ResolveNoteName | undefined;
  /** Draws an attachment linked from any entry. */
  readonly renderAttachment?:
    | ((path: string, label: string | null) => ReactNode)
    | undefined;
  /** Reports the caret for page-level completion surfaces. */
  readonly onCaretContext?: ((context: OrgCaretContext) => void) | undefined;
  /** Whether the editor's source gutter is visible. */
  readonly showGutter?: boolean | undefined;
  /** Whether folding chevrons stay visible in the source gutter. */
  readonly alwaysShowFoldGutter?: boolean | undefined;
  /** Opens a link written inside the stream. */
  readonly onOpenLink?: ((action: LinkAction) => void) | undefined;
  /** Turns a clicked tag into the page's tag action. */
  readonly onTagClick?: ((tagToken: string) => void) | undefined;
  /** Record to reveal and mark after a reference opens it. */
  readonly highlightedEntryId?: string | null | undefined;
  /** Reports a selection that belongs to exactly one record. */
  readonly onEntrySelection?:
    | ((selection: JournalEntryTextSelection | null) => void)
    | undefined;
}

/**
 * Composes many journal files into one virtual document and displays it.
 *
 * This component is intentionally the only place where the mapping layer and
 * the presentation layer meet. `useJournalDocumentMapping` owns file ranges and
 * writes; `JournalEditorSurface` owns only the editor, navigation and viewport.
 *
 * @param props - Entries, persistence callbacks and editor presentation.
 * @param ref - Handle for flushing and structural document updates.
 * @returns The journal's one editing surface.
 */
const JournalStreamEditor = forwardRef<
  JournalStreamEditorHandle,
  JournalStreamEditorProps
>(
  (
    {
      entries,
      onSave,
      onSaveError,
      editorMode,
      renderValues,
      resolveName,
      renderAttachment,
      onCaretContext,
      showGutter,
      alwaysShowFoldGutter,
      onOpenLink,
      onTagClick,
      highlightedEntryId,
      onEntrySelection,
    },
    ref,
  ) => {
    const mapping = useJournalDocumentMapping({
      entries,
      onSave,
      onSaveError,
    });

    useImperativeHandle(
      ref,
      () => ({
        flush: mapping.flush,
        isDirty: mapping.isDirty,
        insertOlder: mapping.insertOlder,
        appendEntries: mapping.appendEntries,
        syncEntries: mapping.syncEntries,
        contentOf: mapping.contentOf,
      }),
      [
        mapping.appendEntries,
        mapping.contentOf,
        mapping.flush,
        mapping.insertOlder,
        mapping.isDirty,
        mapping.syncEntries,
      ],
    );

    /**
     * Ataches one selection to the record that owns both of its endpoints.
     *
     * A selection crossing entries has no single source file, so attributing
     * it to either side would write a misleading reference.
     */
    const handleCaretContext = useMemoizedFn(
      (context: OrgCaretContext): void => {
        onCaretContext?.(context);
        const selection = context.selection;
        if (selection === null) {
          onEntrySelection?.(null);
          return;
        }
        const start = mapping.segmentAt(selection.from);
        const end = mapping.segmentAt(selection.to);
        if (
          start === null ||
          end === null ||
          start.ref.entry.id !== end.ref.entry.id
        ) {
          onEntrySelection?.(null);
          return;
        }
        onEntrySelection?.({
          ref: start.ref,
          text: mapping.textIn(selection.from, selection.to),
          from: selection.from,
          to: selection.to,
        });
      },
    );

    const mappedDocument = mapping.document;
    const revealEntry = mapping.revealEntry;
    useEffect(() => {
      if (highlightedEntryId !== null && highlightedEntryId !== undefined) {
        revealEntry(highlightedEntryId);
      }
    }, [highlightedEntryId, mappedDocument, revealEntry]);

    return (
      <div
        data-journal-single-editor
        className="relative h-full min-h-0 w-full"
      >
        <JournalEditorSurface
          document={mapping.document}
          initialText={mapping.initialText}
          editorRef={mapping.editorRef}
          onDocumentChange={mapping.handleDocumentChange}
          highlightedEntryId={highlightedEntryId}
          showGutter={showGutter}
          alwaysShowFoldGutter={alwaysShowFoldGutter}
          editorMode={editorMode}
          renderValues={renderValues}
          resolveName={resolveName}
          renderAttachment={renderAttachment}
          onCaretContext={handleCaretContext}
          onOpenLink={onOpenLink}
          onTagClick={onTagClick}
        />
        {mapping.saveError !== null && (
          <p
            role="status"
            className="sticky bottom-2 ml-auto mr-4 w-fit rounded-control bg-bg-ui px-3 py-1.5 text-label text-functional-error shadow-overlay"
          >
            {mapping.saveError}
          </p>
        )}
      </div>
    );
  },
);

JournalStreamEditor.displayName = 'JournalStreamEditor';

export default JournalStreamEditor;
