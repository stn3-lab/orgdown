import {
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
  type RefObject,
} from 'react';
import { useMemoizedFn } from 'ahooks';
import { EditorView } from '@codemirror/view';
import type { Extension } from '@codemirror/state';
import type { EditorMode } from '@/shared/lib/settings/editor-mode';
import type { ResolveNoteName } from '@/shared/lib/org/note-names';
import type { LinkAction } from '@/shared/lib/org/classify-link';
import {
  OrgEditor,
  type OrgCaretContext,
  type OrgDocumentChange,
  type OrgEditorHandle,
} from '@/features/org-editor';
import LinkMenu from '@/features/link-completion/components/LinkMenu';
import { useLinkCompletion } from '@/features/link-completion';
import AttachmentMedia from '@/entities/attachment/ui/AttachmentMedia';
import {
  journalStreamDecorations,
  setJournalHighlight,
  setJournalTodayDay,
} from './model/journal-stream-decorations';
import type { JournalVirtualDocument } from './model/journal-virtual-document';

/**
 * The virtual document is the writing surface; its navigation stays beside it.
 *
 * `.cm-content` carries the measure, not the surrounding card. That keeps the
 * journal on the same reading width as a note while CodeMirror remains the only
 * owner of the stream's scrollport.
 */
const JOURNAL_SURFACE_THEME = EditorView.theme({
  '&': {
    height: '100%',
    minHeight: '0',
    backgroundColor: 'transparent',
  },
  '.cm-scroller': {
    height: '100%',
    minHeight: '0',
    overflow: 'auto',
    overscrollBehavior: 'contain',
    scrollbarGutter: 'stable',
  },
  '.cm-content': {
    boxSizing: 'border-box',
  },
});

interface JournalEditorSurfaceProps {
  /** Structural snapshot the timeline and line decorations use. */
  readonly document: JournalVirtualDocument;
  /** Text the editor starts with. Later text is owned by CodeMirror. */
  readonly initialText: string;
  /** The editor handle owned by the mapping layer. */
  readonly editorRef: RefObject<OrgEditorHandle | null>;
  /** Maps one CodeMirror transaction back to the files. */
  readonly onDocumentChange: (change: OrgDocumentChange) => void;
  /** Record whose line is temporarily highlighted. */
  readonly highlightedEntryId?: string | null | undefined;
  /** Local day used by relative gutter labels such as `今天`. */
  readonly todayDay: string;
  /** Whether the editor's source gutter is visible. */
  readonly showGutter?: boolean | undefined;
  /** Whether folding chevrons stay visible in the source gutter. */
  readonly alwaysShowFoldGutter?: boolean | undefined;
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
  /** Opens a link written inside the stream. */
  readonly onOpenLink?: ((action: LinkAction) => void) | undefined;
}

/**
 * Draws and edits one virtual document without knowing where its files live.
 *
 * @param props - Document snapshot, editor handle and presentation callbacks.
 * @returns The note-like journal editing surface.
 */
const JournalEditorSurface = ({
  document,
  initialText,
  editorRef,
  onDocumentChange,
  highlightedEntryId,
  todayDay,
  showGutter,
  alwaysShowFoldGutter,
  editorMode,
  renderValues,
  resolveName,
  renderAttachment,
  onCaretContext,
  onOpenLink,
}: JournalEditorSurfaceProps) => {
  const link = useLinkCompletion({
    onWrite: ({ from, to }, insertion) => {
      editorRef.current?.replaceRange(from, to, insertion);
    },
  });
  const handleCaretContext = useMemoizedFn((context: OrgCaretContext): void => {
    link.onCaretContext(context);
    onCaretContext?.(context);
  });

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      editorRef.current?.scrollToEnd();
    });
    return () => cancelAnimationFrame(frame);
  }, [editorRef]);

  const initialSegments = useRef(document.segments).current;
  const initialHighlight = useRef(highlightedEntryId ?? null).current;
  const initialTodayDay = useRef(todayDay).current;
  const editorExtensions = useMemo<readonly Extension[]>(
    () => [
      ...journalStreamDecorations(
        initialSegments,
        initialHighlight,
        initialTodayDay,
      ),
      JOURNAL_SURFACE_THEME,
    ],
    [initialHighlight, initialSegments, initialTodayDay],
  );

  useEffect(() => {
    editorRef.current?.applyEffects([
      setJournalHighlight.of(highlightedEntryId ?? null),
    ]);
  }, [editorRef, highlightedEntryId]);

  useEffect(() => {
    editorRef.current?.applyEffects([setJournalTodayDay.of(todayDay)]);
  }, [editorRef, todayDay]);

  return (
    <div
      data-journal-editor-surface
      className="relative h-full min-h-0 w-full"
    >
      {/*
       * A flex item does not grow past its intrinsic width. Keeping this as a
       * block lets OrgEditor fill the work card, so the measured text column is
       * centered and its clock gutter can occupy the left margin.
       */}
      <div className="h-full min-h-0 w-full overflow-hidden">
        <OrgEditor
          ref={editorRef}
          value={initialText}
          focusOnMount={false}
          onChange={() => undefined}
          onDocumentChange={onDocumentChange}
          onSave={() => undefined}
          onCancel={() => undefined}
          onOpenLink={onOpenLink}
          onCaretContext={handleCaretContext}
          onMenuKey={link.onMenuKey}
          ariaLabel="随记"
          mode={editorMode}
          renderValues={renderValues}
          resolveName={resolveName}
          renderAttachment={
            renderAttachment ??
            ((path, label) => <AttachmentMedia path={path} label={label} />)
          }
          showGutter={showGutter}
          alwaysShowFoldGutter={alwaysShowFoldGutter}
          minimumHeight="100%"
          height="100%"
          editorExtensions={editorExtensions}
        />
      </div>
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
  );
};

export default JournalEditorSurface;
