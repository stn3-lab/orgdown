import {
  startTransition,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FocusEvent,
  type ReactNode,
} from 'react';
import { useMemoizedFn, useRequest } from 'ahooks';
import {
  ArrowUpRight,
  CornerDownRight,
  Download,
  Link2,
  Sparkles,
  Unlink,
} from 'lucide-react';
import { PanelRightClose } from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { DEFAULT_EXPORT_LAYOUT } from '@orgdown/orgdown-export';
import {
  useAttachmentRepository,
  useEditHistory,
  useJournalRepository,
  useNoteRepository,
  useWorkspaceRevision,
} from '@/app/providers/use-workspace-repositories';
import { useWorkspace } from '@/app/providers/workspace-context';
import { DEFAULT_EDITOR_MODE } from '@/shared/lib/settings/editor-mode';
import { useInsightLimit } from '@/shared/hooks/use-insight-limit';
import { blobBytes } from '@/shared/lib/storage/blob-bytes';
import {
  externalChangeState,
  subscribeToExternalChanges,
} from '@/shared/lib/workspace/external-change';
import type {
  BacklinkSource,
  DocumentMaterial,
} from '@/entities/journal-entry/api/journal-repository';
import type { Mention } from '@/entities/journal-entry/model/mentions';
import {
  documentId,
  footnoteReferencesIn,
  journalReference,
  NOTE_STATUSES,
  notePath,
  noteReference,
  parseNoteFile,
  replaceNoteBody,
  resolveAnchor,
  setNoteMetadata,
  type LineRange,
  type NoteStatus,
} from '@orgdown/orgdown-core';
import { useCommand } from '@/features/commands';
import { QuickSwitcher, type QuickTarget } from '@/features/quick-switcher';
import { focusedEditor } from '@/features/org-editor/model/focused-editor';
import { blockRangeAround, cutRange } from '@orgdown/orgdown-core';
import { useAiAssist } from '@/features/ai-assist/use-ai-assist';
import { useDocumentEdit } from '@/features/ai-assist/use-document-edit';
import DocumentEditPanel from '@/features/ai-assist/components/DocumentEditPanel';
import { useAttachmentStore } from '@/features/attachment-paste/hooks/use-attachment-store';
import { refusalSentence } from '@/features/attachment-paste/model/storable-attachment';
import { useVoiceNote } from '@/features/voice-capture/hooks/use-voice-note';
import { spacedSnippet } from '@/shared/lib/text/insert-at-caret';
import NoteHistoryDialog from '@/features/note-history/components/NoteHistoryDialog';
import { useNoteSnapshots } from '@/features/note-history/hooks/use-note-snapshots';
import { useMeaningSearch } from '@/features/ai-search/hooks/use-meaning-search';
import type { MeaningRow } from '@/features/ai-search/hooks/use-meaning-search';
import {
  forgetDiscovery,
  readStoredDiscovery,
  rememberDiscovery,
} from '@/features/ai-search/model/discovery-store';
import ExportPreviewDialog from '@/features/journal-export/components/ExportPreviewDialog';
import ExportSectionDialog from '@/features/journal-export/components/ExportSectionDialog';
import LinkMenu from '@/features/link-completion/components/LinkMenu';
import { useLinkCompletion } from '@/features/link-completion';
import {
  DOCUMENT_SLASH_COMMANDS,
  detectSlashFragment,
  filterSlashCommands,
  slashInsertion,
  type SlashFragment,
} from '@/features/slash-commands';
import SlashMenu from '@/features/slash-commands/components/SlashMenu';
import {
  exportDocumentFile,
  noteDocument,
  resolveExportBody,
  sectionDocument,
  selectionDocument,
  type DocumentFormat,
  type ExportDocument,
} from '@/features/journal-export/model/export-document';
import { downloadBytes } from '@/shared/lib/dom/download-bytes';
import { formatJournalDay, toLocalDay } from '@/shared/lib/date/format-captured-at';
import { downloadText } from '@/shared/lib/dom/download-text';
import { useOpenLink } from '@/shared/lib/org/use-open-link';
import { useNoteNames } from '@/shared/lib/org/note-names';
import { contributedThemesOf } from '@/features/journal-export/model/contributed-themes';
import { usePluginStore } from '@/features/plugins/store/plugin-store';
import { classifyLink } from '@/shared/lib/org/classify-link';
import { sourcesInBody } from '@/shared/lib/org/note-sources';
import { useDismissOnOutsidePointer } from '@/shared/hooks/use-dismiss-on-outside-pointer';
import { saveNamedVersion } from '@/shared/lib/workspace/named-version';
import { statusLabelOf } from '@/entities/note/model/note-status';
import { useDeclareChatContext } from '@/features/universal-chat/model/declared-context';
import { useOpenDocuments } from '@/features/open-documents';
import { useFileDrop } from '@/features/drag-and-drop/hooks/use-file-drop';
import type { ChatContextItem } from '@/features/universal-chat/model/context';
import { useNoteOutlinePublisher } from '@/features/note-outline/model/note-outline-context';
import ReferenceRail, {
  type EvidenceAnchorPoint,
} from '@/features/note-references/components/ReferenceRail';
import MaterialSheet from '@/features/note-references/components/MaterialSheet';
import {
  footnoteMaterialsOf,
  noteMaterials,
  type NoteMaterial,
} from '@/features/note-references/model/note-material';
import { oldKnowledgeFor } from '@/features/old-knowledge/model/old-knowledge';
import { useOldKnowledge } from '@/features/old-knowledge/hooks/use-old-knowledge';
import OldKnowledgeSection from '@/features/old-knowledge/components/OldKnowledgeSection';
import { withoutRejected } from '@/features/suggestion-feedback/model/feedback';
import { useSuggestionFeedback } from '@/features/suggestion-feedback/hooks/use-suggestion-feedback';
import RejectSuggestionButton from '@/features/suggestion-feedback/components/RejectSuggestionButton';
import RejectedNotice from '@/features/suggestion-feedback/components/RejectedNotice';
import { contentGapsFor } from '@/features/content-gaps/model/content-gaps';
import { useContentGaps } from '@/features/content-gaps/hooks/use-content-gaps';
import ContentGapsSection from '@/features/content-gaps/components/ContentGapsSection';
import {
  lineOfCaret,
  outlineOf,
  sectionAt,
  sectionAtViewport,
} from '@/features/note-outline/model/outline';
import {
  OrgEditor,
  type DocumentInformationSource,
  type OrgEditorHandle,
  type OrgEditorSnapshot,
} from '@/features/org-editor';
import {
  caretActionOnLine,
  type CaretAction,
} from '@/features/org-editor/model/caret-action';
import OrgText from '@/shared/components/OrgText';
import OverflowMenu from '@/shared/components/OverflowMenu';
import AttachmentMedia from '@/entities/attachment/ui/AttachmentMedia';
import ShareNoteDialog from '@/features/note-sharing/components/ShareNoteDialog';
import {
  DOCUMENT_IDENTITY_CLASS,
  PAGE_ACTION_CLASS,
  PAGE_ICON_ACTION_CLASS,
  PAGE_LEDGER_CLASS,
  PAGE_LEDGER_ROW_CLASS,
  PAGE_SECTION_CLASS,
} from '@/shared/components/layouts/PageFrame';
import DocumentSurface from '@/shared/components/layouts/DocumentSurface';
import DocumentOpeningSkeleton, {
  DOCUMENT_OPENING_SKELETON_DELAY_MS,
  DOCUMENT_OPENING_STATUS_DELAY_MS,
} from '@/shared/components/layouts/DocumentOpeningSkeleton';
import { useDelayedFlag } from '@/shared/hooks/use-delayed-flag';
import { isImeComposing } from '@/shared/lib/dom/ime';
import DocumentMarginPanel from '@/widgets/document-margin-panel/DocumentMarginPanel';
import InlineDocumentSource from '@/features/document-metadata/components/InlineDocumentSource';

type SaveState = 'idle' | 'saving' | 'saved';

/**
 * Places that mention this note without linking to it (`F-OE-009`).
 *
 * A different list from the backlinks above, and the more useful one while the
 * workspace is young: "间隔重复" written in three entries and linked from none of
 * them is a connection the user has not made yet. Each row can be opened, or
 * turned into a link where it stands.
 *
 * @param props - Component props.
 * @returns The rendered section, or nothing when there is nothing to say.
 */
const MentionList = ({
  items,
  onOpen,
  onLink,
}: {
  readonly items: readonly Mention[];
  readonly onOpen: (mention: Mention) => void;
  readonly onLink: (mention: Mention) => void;
}) => {
  if (items.length === 0) {
    return null;
  }

  return (
    <section className="mt-10 border-t border-border-subtle pt-6" aria-label="未链接的提及">
      <h2 className="flex items-center gap-1.5 text-label font-semibold text-text-secondary">
        <Unlink size={14} />
        未链接的提及 {items.length} 处
      </h2>
      <ul className="mt-3 space-y-1">
        {items.map((mention) => (
          <li
            key={`${mention.kind}:${mention.id}`}
            className="flex items-baseline gap-2 rounded-[8px] px-2 py-1 transition-colors hover:bg-bg-ui-hover"
          >
            <button
              type="button"
              aria-label={`打开提及：${mention.label}`}
              onClick={() => onOpen(mention)}
              className="min-w-0 flex-1 text-left text-small text-text-secondary transition-colors hover:text-text-primary"
            >
              <span className="mr-2 text-label text-text-disabled">
                {mention.kind === 'note' ? '文稿' : '条目'}
              </span>
              <span className="truncate">{mention.line.trim()}</span>
            </button>
            <button
              type="button"
              aria-label={`链接它：${mention.label}`}
              onClick={() => onLink(mention)}
              className="shrink-0 rounded-full px-2 py-0.5 text-label text-text-disabled transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
            >
              链接它
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};

/**
 * A list of documents a note points at, or is pointed at by.
 *
 * Both directions render the same way on purpose: a reference is a reference,
 * and where it happens to be written is not something the reader should have to
 * hold in mind.
 *
 * @param props - Component props.
 * @returns The rendered section.
 */
const ReferenceList = ({
  title,
  items,
}: {
  readonly title: string;
  readonly items: readonly BacklinkSource[];
}) => (
  <section className="mt-10 border-t border-border-subtle pt-6" aria-label={title}>
    <h2 className="flex items-center gap-1.5 text-label font-semibold text-text-secondary">
      <Link2 size={14} />
      {title} {items.length} 处
    </h2>
    <ul className="mt-3 space-y-1">
      {items.map((item) => (
        <li key={`${item.kind}:${item.id}`}>
          {item.kind === 'note' ? (
            <Link
              to={`/notes/${item.id}`}
              className="block rounded-[8px] px-2 py-1 transition-colors hover:bg-bg-ui-hover"
            >
              <span className="flex flex-wrap items-baseline gap-x-2 text-small text-text-secondary">
                <span className="text-label text-text-disabled">文稿</span>
                <span className="truncate">{item.label}</span>
              </span>
              {/*
                Where it says so (`ADR-0061`) — Obsidian's "Show more context".
                The sentence is the reason to follow the link, and it is what a
                reader would otherwise have to open the note to find.
              */}
              {item.context !== '' && (
                /*
                 * Drawn by the reading surface, not printed as written: the
                 * sentence contains a link, and a link is written `[[target]
                 * [label]]` (`ADR-0061`). With no handler it is drawn as its
                 * label, which is what a reader wants — and the row itself is
                 * still the one link.
                 */
                <span className="mt-0.5 block max-h-8 overflow-hidden text-label text-text-disabled">
                  <OrgText content={item.context} scale="small" />
                </span>
              )}
            </Link>
          ) : (
            <Link
              /* By id, not by text: this is one specific entry, and two entries
                 can start with the same words. */
              to={`/timeline?entry=${encodeURIComponent(item.id)}`}
              className="block rounded-[8px] px-2 py-1 transition-colors hover:bg-bg-ui-hover"
            >
              <span className="flex flex-wrap items-baseline gap-x-2 text-small text-text-secondary">
                <span className="text-label text-text-disabled">
                  {item.day === '' ? '找不到' : formatJournalDay(item.day)}
                </span>
                <span className="truncate">{item.label}</span>
              </span>
              {item.context !== '' && (
                <span className="mt-0.5 block max-h-8 overflow-hidden text-label text-text-disabled">
                  <OrgText content={item.context} scale="small" />
                </span>
              )}
            </Link>
          )}
        </li>
      ))}
    </ul>
  </section>
);

/**
 * A single note (`F-OE-005`).
 *
 * This is the surface the editing engine was built for: a real Org document
 * rather than one entry inside a journal file, edited with syntax highlighting
 * and saved as text.
 *
 * @returns The rendered page.
 */
/**
 * How much of a note is asked about, when asking about the note.
 *
 * A whole long note would be a prompt about a document rather than a question
 * about its subject, and the opening is where the subject is stated. The title
 * leads because it is what the author decided the note is about (`F-IA-005`).
 */
const MEANING_QUERY_LENGTH = 600;

/**
 * The question a note asks about itself.
 *
 * @param title - The note's title.
 * @param body - Its text.
 * @returns The title, then its opening, flattened for a prompt.
 */
const meaningQueryOf = (title: string, body: string): string => {
  const opening = body.replace(/\s+/gu, ' ').trim().slice(0, MEANING_QUERY_LENGTH);
  return opening === '' ? title : `${title}\n${opening}`;
};

const NotePage = () => {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const { status, settings, storage } = useWorkspace();
  /** Same rule as everywhere else: nothing is accepted while the carrier is provisional. */
  const isReady = status !== 'resolving';
  const [searchParams, setSearchParams] = useSearchParams();
  /**
   * The themes the workspace's plugins contribute (`ADR-0160`).
   *
   * Read where the export happens rather than stored: a theme is the plugin's
   * data, and a copy in the settings would be a second answer to "what themes
   * does this workspace have".
   */
  const { plugins } = usePluginStore();
  const repository = useNoteRepository();
  const journalRepository = useJournalRepository();
  const openLink = useOpenLink();
  /** Which note a name written in a link points at (`ADR-0153`). */
  const notes = useNoteNames();
  /**
   * The draft, and the note it is a draft **of**.
   *
   * A draft without its document is a draft that can land in the wrong one: the
   * editor saves what it holds when it loses focus, and following a link or a
   * chord to another note blurs it on the way out. Held per slug, the text of
   * the note being left cannot shadow the note being opened — and the note being
   * opened cannot be written over with it.
   */
  const [draft, setDraftState] = useState<{
    readonly slug: string;
    readonly source: string;
    readonly snapshot: OrgEditorSnapshot | null;
  } | null>(null);
  const setSource = useMemoizedFn((next: string | null, snapshot?: OrgEditorSnapshot) => {
    setDraftState(
      next === null ? null : { slug, source: next, snapshot: snapshot ?? null },
    );
  });
  /*
   * A draft and a file that disagree (`ADR-0004` §3, `F-DP-005` US3).
   *
   * The workspace is plain text, so another program can write this note while it
   * is open here. The draft is never thrown away by the application — the editor
   * is handed `body`, and the file's new content does not reach it — so what was
   * missing is not safety but *saying so*, and giving the two answers a person
   * actually has: take the file, or keep writing.
   */
  const [hasExternalConflict, setHasExternalConflict] = useState(false);
  /** The announcement already dealt with, so a keystroke cannot reopen the banner. */
  const [seenExternal, setSeenExternal] = useState(0);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  /** Whether the section picker is open (`F-OI-001` US-OI-001.6). */
  const [isPickingSection, setIsPickingSection] = useState(false);
  /** Whether the export is being looked at before it is written (`ADR-0156`). */
  const [isPreviewingExport, setIsPreviewingExport] = useState(false);
  /**
   * The editor's selection, when there is one (`F-OI-001` US-OI-001.6).
   *
   * Kept here rather than asked for on demand: the editor owns its text, and a
   * menu that lights up as soon as something is selected is the whole
   * affordance — a row that could only be enabled by asking would always look
   * disabled until it was too late.
   */
  const [selection, setSelection] = useState<{ readonly from: number; readonly to: number } | null>(
    null,
  );
  /**
   * The `/…` menu, when one is open (`F-OE-015`).
   *
   * The anchor is the caret's coordinates inside the editor's container — the
   * same report the link picker uses — so the menu appears where the text is
   * being written instead of at a fixed spot.
   */
  const [slashMenu, setSlashMenu] = useState<{
    readonly fragment: SlashFragment;
    readonly top: number | null;
    readonly left: number | null;
  } | null>(null);
  const [slashIndex, setSlashIndex] = useState(0);
  const editorRef = useRef<OrgEditorHandle>(null);
  const [titleDraft, setTitleDraft] = useState('');
  const [subtitleDraft, setSubtitleDraft] = useState('');
  /** Whether the optional subtitle field is present in the inline title editor. */
  const [isSubtitleOpen, setIsSubtitleOpen] = useState(false);
  /** What the last attachment gesture could not take, said where it happened. */
  const [notice, setNotice] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const subtitleInputRef = useRef<HTMLInputElement>(null);
  /** Serializes editor saves so two snapshots cannot land out of order. */
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const pendingSaves = useRef(0);
  /** The metadata commit already under way, so Enter and blur share one write. */
  const committingRename = useRef<Promise<void> | null>(null);

  // Renaming is always the user's doing, so the field takes the caret as soon as
  // it appears. Done here rather than with `autoFocus`, which fires on mount and
  // cannot tell this case from an accidental one.
  useEffect(() => {
    if (isRenaming) {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    }
  }, [isRenaming]);

  /*
   * Follows the workspace, not just this page's own writes: an edit made in
   * another program is a change to the file this page is showing (`F-DP-005`).
   * An unsaved draft is unaffected — it lives in `body`, not in this request.
   */
  const revision = useWorkspaceRevision();
  /**
   * The carrier whose answer is on screen.
   *
   * The provider starts on an empty provisional carrier and replaces it once
   * the real workspace is readable. A `null` from that first carrier is not
   * "this note does not exist"; it is "this workspace has not arrived yet".
   */
  const [readFor, setReadFor] = useState<typeof repository | null>(null);
  const { data, error, refresh } = useRequest(() => repository.read(slug), {
    refreshDeps: [repository, slug, revision],
    onSuccess: () => {
      setReadFor(repository);
    },
  });
  /**
   * Whether the note's file is still on its way in.
   *
   * The skeleton is deferred rather than the read: a small note finishes before
   * the timer fires and reaches the editor exactly as quickly as it did before.
   */
  const isOpening =
    error === undefined && (status === 'resolving' || readFor !== repository);
  const showsOpeningSkeleton = useDelayedFlag(
    isOpening,
    DOCUMENT_OPENING_SKELETON_DELAY_MS,
  );
  const showsOpeningStatus = useDelayedFlag(isOpening, DOCUMENT_OPENING_STATUS_DELAY_MS);
  /**
   * The words a link was written with, when it arrived here as a name
   * (`ADR-0153`).
   *
   * Only a name link carries it, and only so that the note nobody has written can
   * be created under the title the user actually typed rather than under the
   * address that name became (`F-OE-009` AC-OE-009.1).
   */
  const missingName = searchParams.get('name');
  /** Whether the creation write is in flight. */
  const [isCreatingNote, setIsCreatingNote] = useState(false);
  /**
   * Writes the note this address names, and opens it.
   *
   * The title is what the link said, or the address read as words when somebody
   * typed the address themselves; the body starts empty, because a note created
   * from a link is a name looking for a paragraph, not a paragraph invented here.
   */
  const createThisNote = useMemoizedFn(async () => {
    const title = (missingName ?? slug.replace(/-+/gu, ' ')).trim();
    if (title === '' || isCreatingNote) {
      return;
    }
    setIsCreatingNote(true);
    try {
      const created = await repository.create({ title, body: '' });
      /*
       * The address the link promised may differ from the file that was written
       * (a name already taken adds a suffix), so the reader is sent to the note
       * that now exists rather than left on the address that does not.
       */
      navigate(`/notes/${created.slug}`, { replace: true });
    } finally {
      setIsCreatingNote(false);
    }
  });
  const history = useEditHistory();

  /*
   * A note being shown is a note that is open (`F-OE-005` US1, `ADR-0089`).
   * Every way of arriving here — a tab, a link, the switcher, an address —
   * goes through this page, so this is the one place that has to say so.
   */
  const documents = useOpenDocuments();
  const rememberDocument = documents?.remember;
  const closeDocument = documents?.close;
  /** Whether this note is one of the workspace's favourites (`US-OE-005.8`). */
  const isPinned = documents?.pinned.includes(slug) ?? false;
  useEffect(() => {
    if (slug === '') {
      return;
    }
    /*
     * A tab whose note is not there would be a name that opens nothing: the
     * note was deleted here or in another program, or renamed while the
     * application was closed (`F-OE-005`). Saying so once, where the reader
     * finds out, is cheaper than checking every restored tab at startup.
     */
    if (!isOpening && data === null) {
      closeDocument?.(slug);
      return;
    }
    if (!isOpening && data !== undefined) {
      rememberDocument?.(slug);
    }
  }, [slug, data, isOpening, rememberDocument, closeDocument]);

  /*
   * Backlinks are the reason a note is part of a second brain rather than a file
   * in a folder: this answers "what in my workspace points here?" (F-OE-009).
   */
  const { data: backlinks } = useRequest(() => journalRepository.backlinksFor('note', slug), {
    refreshDeps: [journalRepository, slug],
  });

  /*
   * What this document was built from (`ADR-0027`). Read from the body the
   * application wrote, not from the link graph: the graph answers "what does
   * this point at", and a source is a claim about what it was assembled from.
   */
  const sources = useMemo(() => sourcesInBody(data?.body ?? ''), [data?.body]);

  /**
   * Writes how far along the document is, or clears it.
   * @param status - Status to write, or `null` to say nothing.
   */
  const chooseStatus = useMemoizedFn(async (status: NoteStatus | null) => {
    if (await repository.setStatus(slug, status)) {
      refresh();
    }
  });

  /*
   * And the other direction: what this note points at. Without it, the reference
   * the note holds is only visible by reading the raw text — and a note is
   * edited, not read as markup.
   */
  const { data: references } = useRequest(() => journalRepository.referencesFrom('note', slug), {
    refreshDeps: [journalRepository, slug, data?.body],
  });

  /*
   * Mentions are read on demand rather than kept: the answer is a scan of the
   * workspace, and it only matters on the page that shows it.
   */
  const mentions = useRequest(
    async () =>
      data === undefined || data === null ? [] : journalRepository.mentionSourcesFor(slug, data.title),
    { refreshDeps: [journalRepository, slug, data?.title, revision] },
  );

  const save = useMemoizedFn((text: string): Promise<boolean> => {
    pendingSaves.current += 1;
    setSaveState('saving');
    const write = saveQueue.current.then(() => repository.saveSource(slug, text));
    saveQueue.current = write.then(
      () => undefined,
      () => undefined,
    );
    return write.then(
      (written) => {
        pendingSaves.current -= 1;
        if (pendingSaves.current === 0) {
          setSaveState(written ? 'saved' : 'idle');
        }
        return written;
      },
      (error: unknown) => {
        pendingSaves.current -= 1;
        if (pendingSaves.current === 0) {
          setSaveState('idle');
        }
        throw error;
      },
    );
  });

  /*
   * The editor now owns the complete file, not only the body projection. The
   * projection is still the unit every other feature means by "the document":
   * export, agents, outline anchors and history all speak body lines. Deriving
   * it from one source keeps the preamble editable without giving the rest of
   * the page a second document model to reconcile.
   */
  const currentSource = useMemo(
    () =>
      draft !== null && draft.slug === slug ? draft.source : (data?.source ?? ''),
    [data?.source, draft, slug],
  );
  const currentSnapshot =
    draft !== null && draft.slug === slug ? draft.snapshot : null;
  const currentNote = useMemo(
    () =>
      currentSnapshot?.note ??
      (data !== null && data !== undefined && currentSource === data.source
        ? data
        : parseNoteFile(notePath(slug), currentSource)),
    [currentSnapshot, currentSource, data, slug],
  );
  const current = currentNote?.body ?? data?.body ?? '';
  const currentTitle = currentNote?.title ?? data?.title ?? slug;
  const currentSubtitle = currentNote?.subtitle ?? null;
  const currentStatus = data === undefined ? null : (currentNote?.status ?? null);
  /** Applies a body edit by replacing only the body inside the complete source. */
  const sourceWithBody = useMemoizedFn(
    (nextBody: string): string =>
      replaceNoteBody(currentSource, notePath(slug), nextBody) ?? currentSource,
  );
  /**
   * Projects a complete-source line range back onto the note body.
   *
   * The editor now owns the whole file, while block-moving APIs still speak
   * body lines. Refuse a range that crosses the title header: moving metadata
   * as prose would silently remove the document's identity.
   */
  const bodyRangeForSourceRange = useMemoizedFn(
    (range: LineRange): LineRange | null => {
      const bodySourceLines = currentNote?.bodySourceLines ?? [];
      const selected = bodySourceLines
        .map((line, index) => ({ line, index }))
        .filter(({ line }) => line >= range.from && line <= range.to);
      if (selected.length !== range.to - range.from + 1) {
        return null;
      }
      return {
        from: selected[0]?.index ?? 0,
        to: selected[selected.length - 1]?.index ?? 0,
      };
    },
  );

  /*
   * A save confirmation is feedback about an event, not a permanent property
   * of the document. Keep it long enough to be read, then let the writing stand
   * on its own.
   */
  useEffect(() => {
    if (saveState !== 'saved') {
      return;
    }
    const timeout = window.setTimeout(() => setSaveState('idle'), 1800);
    return () => window.clearTimeout(timeout);
  }, [saveState]);

  /** Whether Agent mode is showing (`F-IA-007` US-IA-007-006). */
  const [isEditingWithAgent, setIsEditingWithAgent] = useState(false);
  /** Whether the share dialog is on screen (`F-OI-004`). */
  const [isSharing, setIsSharing] = useState(false);
  /** Whether the version list is showing (`F-OE-012`). */
  const [isShowingHistory, setIsShowingHistory] = useState(false);
  const versions = useNoteSnapshots(slug, isShowingHistory);
  const ai = useAiAssist();
  /*
   * One pass over the whole document: ask, compare, take the parts worth
   * taking. The write goes through `save`, which is the same path a manual edit
   * takes, so one Cmd+Z puts the note back (`F-OE-016`).
   */
  const agentEdit = useDocumentEdit({
    title: currentTitle,
    read: () => current,
    run: ai.run,
    onApply: async (text) => {
      await save(sourceWithBody(text));
      setSource(null);
      refresh();
      // The panel closes on its own: the change is on the page, which is the
      // feedback, and leaving the comparison up would invite applying it twice.
      setIsEditingWithAgent(false);
    },
  });

  /**
   * Deletes the note and returns to the list (`F-OE-005`).
   *
   * References to it stay where they are and become dangling, which the graph
   * already reports as "找不到" — a link the user wrote is theirs to remove, and
   * silently rewriting other files is a bigger surprise than a dead link.
   */
  const remove = useMemoizedFn(async () => {
    /*
     * The tab and the pin go with the file: a favourite pointing at a note that
     * is not there is a row that opens nothing (`US-OE-005.8`).
     */
    documents?.forget(slug);
    await repository.remove(slug);
    navigate('/notes');
  });

  /**
   * Updates the document's display metadata.
   *
   * Identity is the stable file id, so title and subtitle changes never move a
   * file or break a reference. The page rereads the same path after the write.
   */
  const commitRename = useMemoizedFn((): Promise<void> => {
    const running = committingRename.current;
    if (running !== null) {
      return running;
    }

    const title = titleDraft.trim();
    if (title === '') {
      setIsRenaming(false);
      return Promise.resolve();
    }

    /*
     * Commit against the editor's complete source, not a second read of the
     * file. The editor may already hold an unsaved body or keyword edit, and a
     * metadata read/rewrite would race that blur save and can restore the old
     * title after the page has shown the new one.
     */
    const source = editorRef.current?.text() ?? currentSource;
    const next = setNoteMetadata(source, notePath(slug), {
      title,
      subtitle: subtitleDraft.trim() || null,
    });
    if (next === null) {
      setIsRenaming(false);
      return Promise.resolve();
    }

    const write = (async () => {
      try {
        if (!(await save(next))) {
          return;
        }
        /*
         * Adopt the exact string that was written before the workspace reread
         * arrives. The title block, tab metadata and inline frontmatter then
         * change from one source instead of briefly disagreeing.
         */
        setSource(next);
        setIsRenaming(false);
        refresh();
      } catch {
        setIsRenaming(false);
      } finally {
        committingRename.current = null;
      }
    })();
    committingRename.current = write;
    return write;
  });

  const commitRenameOnBlur = useMemoizedFn((event: FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget;
    if (next instanceof Node && event.currentTarget.contains(next)) {
      return;
    }
    void commitRename();
  });

  /**
   * Undo over what was *saved*.
   *
   * The editor has its own undo for what is being typed; this is the other half,
   * and it is the same history the journal uses — so Cmd+Z outside the editor
   * steps back through note writes and journal writes alike. Clearing the local
   * body lets the editor adopt whatever the re-read brings back.
   */
  const undo = useMemoizedFn(async () => {
    if (await history.undo()) {
      setSource(null);
      refresh();
    }
  });

  const redo = useMemoizedFn(async () => {
    if (await history.redo()) {
      setSource(null);
      refresh();
    }
  });

  /*
   * Moving a block into another note (`F-CI-003` US3.4): the manual half of
   * "connect these two thoughts", and the reason the two-file write exists in
   * the repository — the block leaves this file and lands in that one, as one
   * undoable step.
   */
  const [moveTargets, setMoveTargets] = useState<readonly QuickTarget[]>([]);
  /**
   * Which question the note picker is asking (`F-CI-003` US3.4, `F-OE-005` US2).
   *
   * One picker, two verbs: "take this block there" and "put that note beside
   * me". Two lists would be two sets of ranking rules over the same notes.
   */
  const [picker, setPicker] = useState<'move' | 'side' | null>(null);
  /** The directory and material margin in their small-screen sheet forms. */
  const [isMaterialOpen, setIsMaterialOpen] = useState(false);
  /** Whether the evidence margin fits beside the reading measure. */
  const [isMarginVisible, setIsMarginVisible] = useState(true);
  useEffect(() => {
    setIsMaterialOpen(false);
  }, [slug]);
  /**
   * The note shown beside the writing, by slug (`F-OE-005` US2).
   *
   * Read-only and one pane deep, on purpose: the second column is for *looking
   * at* something while writing — a reference, an earlier draft, the note this
   * one is answering — and two editable documents on one page would be two
   * autosaves, two carets and two undo histories competing for the keyboard.
   */
  /*
   * The note beside this one (`F-OE-005` US2) lives in the **address**, like the
   * question a search carries and the period a review covers (`ADR-0172`): a
   * second column that disappears on reload is a column nobody trusts, and one
   * that is written down can be linked to — `?side=间隔重复` opens the two notes
   * side by side.
   *
   * Every writer goes through `withParams` so the parameters do not fight each
   * other: opening a link's section while the pane is open used to replace the
   * whole query string, which would have closed it.
   */
  const sideSlug = searchParams.get('side');
  const withParams = useMemoizedFn(
    (changes: Readonly<Record<string, string | null>>): void => {
      const next = new URLSearchParams(searchParams);
      for (const [name, value] of Object.entries(changes)) {
        if (value === null || value === '') {
          next.delete(name);
        } else {
          next.set(name, value);
        }
      }
      setSearchParams(next, { replace: true });
    },
  );
  const setSideSlug = useMemoizedFn((slug: string | null) => {
    withParams({ side: slug });
  });
  const { data: sideNote } = useRequest(
    async () => (sideSlug === null ? null : repository.read(sideSlug)),
    { refreshDeps: [sideSlug, repository, revision] },
  );
  /**
   * Carries a block to another note (`F-CI-003` US-CI-003.4, `ADR-0099`,
   * `ADR-0111`).
   *
   * Two forms of one act: the command palette asks which note (and reads the
   * block from the caret), and a drag says which note by where the hand let go
   * (and knows exactly which lines it lifted). Both end in
   * `noteRepository.moveBlock`, so both are one undo step over two files.
   *
   * @param target - The note to move the block to.
   * @param lifted - The lines the hand lifted, or `null` to read the caret.
   */
  const moveBlockTo = useMemoizedFn(
    async (target: string, lifted: LineRange | null, copy = false) => {
    setPicker(null);
    if (slug === undefined) {
      return;
    }
    /*
     * The block the caret is in, read from the editor the user was writing in
     * rather than from the page's last report: the command is run from the
     * palette, which takes the focus, and a report is a render behind by then.
     * `focusedEditor` is the same slot "fold everything" uses (`ADR-0062`).
     *
     * What a block is comes from `blockRangeAt` (`ADR-0094`): the innermost
     * thing the caret is in — a paragraph, an item with its children, a table, a
     * code block, or a whole section when the caret is on a heading. What a
     * **selection** is comes from `blockRangeAround` (`ADR-0114`): the blocks it
     * touches, so picking out three paragraphs and running this moves three —
     * the same answer the handle gives when it is dragged.
     */
    const view = focusedEditor();
    const text = view?.state.doc.toString() ?? currentSource;
    const chosen = view?.state.selection.main;
    const range =
      lifted ??
      blockRangeAround(
        text,
        lineOfCaret(text, chosen?.from ?? 0),
        lineOfCaret(text, chosen?.to ?? 0),
      );
    if (range === null) {
      return;
    }
    const bodyRange = bodyRangeForSourceRange(range);
    if (bodyRange === null) {
      setNotice('文件信息不能随正文移动。');
      return;
    }

    await save(text);
    /*
     * A copy writes **one** file: the target gains a block and the source keeps
     * its own, which is what Option-drag means (`ADR-0112`). The append goes
     * through the note repository rather than through a cut, so the source is
     * untouched and the history has the one write to undo.
     */
    const cut = cutRange(current, bodyRange);
    const moved = copy
      ? await repository.append(target, cut.block)
      : await repository.moveBlock(slug, bodyRange, target);
    if (!moved) {
      setNotice(copy ? '没能复制过去：先看看那篇文稿还在不在。' : '没能移过去：先看看那篇文稿还在不在。');
      return;
    }

    if (!copy) {
      /* The editor adopts the text the file now holds, the way any external write arrives. */
      setSource(
        replaceNoteBody(text, notePath(slug), cut.text) ?? text,
      );
    }
    /*
     * The name in the notice is the one this page knows: the picker's own row
     * when it was opened, and otherwise the slug a tab was dropped on — a note
     * is addressed by its name everywhere else, so a slug is never a surprise.
     */
    const named = moveTargets.find((candidate) => candidate.slug === target)?.title ?? target;
    setNotice(
      copy
        ? `已复制到《${named}》，原来那段也还在。`
        : `已移到《${named}》。想收回就从命令面板里撤销。`,
    );
    refresh();
    },
  );

  useCommand({
    id: 'note.moveBlock',
    title: '把这一段移到别的文稿…',
    keywords: ['move', 'block', 'note', '移动', '移到', '文稿', '这一段'],
    inEditor: true,
    run: () => {
      setPicker('move');
      void repository.list().then((notes) => {
        setMoveTargets(
          notes
            .filter((candidate) => candidate.slug !== slug)
            .map((candidate) => ({
              slug: candidate.slug,
              title: candidate.title,
              detail: candidate.body.slice(0, 60),
              modified: null,
            })),
        );
      });
    },
  });

  /**
   * Opens another note beside this one (`F-OE-005` US2).
   *
   * A reading surface, not a second editor: what a writer wants beside the
   * document is something to *look at*, and the pane says which note it is and
   * how to close it.
   */
  useCommand({
    id: 'note.openBeside',
    title: '在右栏打开别的文稿…',
    keywords: ['side', 'split', 'beside', 'reference', '右栏', '并排', '参照'],
    inEditor: true,
    run: () => {
      setPicker('side');
      void repository.list().then((notes) => {
        setMoveTargets(
          notes
            .filter((candidate) => candidate.slug !== slug)
            .map((candidate) => ({
              slug: candidate.slug,
              title: candidate.title,
              detail: candidate.body.slice(0, 60),
              modified: null,
            })),
        );
      });
    },
  });

  useCommand({
    id: 'note.undo',
    title: '撤销',
    keywords: ['undo', '撤销'],
    shortcut: 'Mod+Z',
    run: () => undo(),
  });

  useCommand({
    id: 'note.redo',
    title: '重做',
    keywords: ['redo', '重做'],
    shortcut: 'Mod+Shift+Z',
    run: () => redo(),
  });

  /**
   * Steps between reading and writing.
   *
   * Going to the reading surface saves first: a checkbox in it edits the file
   * by line, and a line index taken from unsaved text would move the wrong
   * character.
   */
  /*
   * Editor coordinates are source coordinates. References, outline entries and
   * citation points must all use the same complete file, or a heading below the
   * preamble lands several lines above the card that points at it.
   */
  const footnotes = useMemo(
    () => footnoteMaterialsOf(footnoteReferencesIn(currentSource)),
    [currentSource],
  );
  const materials = useMemo(
    () => noteMaterials(references ?? [], footnotes),
    [footnotes, references],
  );
  /*
   * How many lines the document has on screen. The rail beside it places a
   * reference only on a line that exists now (`ADR-0290`), so a reference left
   * over from a shorter version is counted as unplaced instead of guessed onto
   * the last line.
   */
  const lineCount = useMemo(
    () => currentSnapshot?.lineCount ?? currentSource.split('\n').length,
    [currentSnapshot, currentSource],
  );
  /*
   * The export dialog receives this object on every page render. Keeping its
   * identity stable prevents a closed preview from treating unrelated state as
   * a new document and re-rendering the whole export in the background.
   */
  const exportDoc = useMemo(
    () => noteDocument({ title: currentTitle, body: current }),
    [current, currentTitle],
  );
  /*
   * Whether the text on screen is ahead of the file the reference index read.
   * Its line numbers describe the saved version until the next save lands.
   */
  const isDirty = draft !== null && draft.slug === slug && currentSource !== (data?.source ?? '');
  /** Local day, for the rules that ask how long ago something was written. */
  const today = toLocalDay(new Date());

  const external = useSyncExternalStore(subscribeToExternalChanges, externalChangeState);
  useEffect(() => {
    if (external.revision === 0 || external.revision === seenExternal) {
      return;
    }
    setSeenExternal(external.revision);
    /*
     * A draft open when somebody else wrote the file is a conflict whether or
     * not the two texts happen to match: whatever gets saved will replace what
     * is on disk, and the person is the one who decides which of the two that is.
     */
    setHasExternalConflict(draft !== null && draft.slug === slug);
  }, [external.revision, seenExternal, draft, slug]);

  /*
   * What the chat may read while this page is open (`F-IA-009`, `ADR-0026`):
   * the text the user has selected. It comes from the same report the export
   * menu uses — the editor is the only thing that knows where a selection starts
   * and ends — and it is offered as a chip rather than assumed.
   */
  const chatContext = useMemo<readonly ChatContextItem[]>(() => {
    const text =
      selection === null ? '' : currentSource.slice(selection.from, selection.to).trim();
    if (text === '') {
      return [];
    }

    return [
      {
        id: `selection:${selection?.from}:${selection?.to}`,
        label: `选中的 ${text.split('\n').length} 行`,
        size: text.replace(/\s/gu, '').length,
        sources: [
          {
            reference: noteReference(slug),
            label: `${currentTitle} · 选中的一段`,
            day: '',
            text,
          },
        ],
      },
    ];
  }, [currentSource, selection, currentTitle, slug]);

  useDeclareChatContext(chatContext);

  /*
   * A reference can name a section, or a block someone wrote a `#+NAME:` for
   * (`F-OE-009`, `F-OE-001`). Arriving with one means "show me that thing":
   * the line is revealed in the editor and marked (`ADR-0289`), rather than a
   * reading surface being chosen for it. The two share one namespace — an
   * anchor is "where in this document" — and `ADR-0018` explains why splitting
   * that in two would mean a syntax that has to say which kind it meant.
   */
  const sectionAnchor = searchParams.get('section');
  const landing = useMemo(
    () =>
      sectionAnchor === null || data === undefined || data === null
        ? null
        : resolveAnchor(currentSource, sectionAnchor),
    [sectionAnchor, currentSource, data],
  );
  const section = useMemo(
    () =>
      landing === null || sectionAnchor === null
        ? null
        : { anchor: sectionAnchor, line: landing.line, title: landing.title },
    [landing, sectionAnchor],
  );
  /** The note's own table of contents, published to the window rail. */
  const outline = useMemo(
    () => currentSnapshot?.outline ?? outlineOf(currentSource),
    [currentSnapshot, currentSource],
  );

  /**
   * Opens one document a discovery named.
   *
   * @param key - `note:<slug>` or `journal:<id>`, the graph's own namespacing.
   */
  const openRelated = useMemoizedFn((key: string) => {
    const [kind, ...rest] = key.split(':');
    const id = rest.join(':');
    if (kind === 'note') {
      navigate(`/notes/${id}`);
      return;
    }
    if (kind === 'journal') {
      navigate(`/timeline?entry=${encodeURIComponent(id)}`);
    }
  });

  /*
   * What the user has said "not relevant" to (`F-IA-005` AC7, `ADR-0074`). One
   * list per page, read from `.orgdown/ai/feedback.json`, and every suggestion
   * on this page filters its candidates through it before anything is shown or
   * asked.
   */
  const feedback = useSuggestionFeedback(storage);

  /*
   * What the workspace knows about every document, so the "you have done this
   * before" rules can ask about ages, tags and references (`F-IA-005` US4). Read
   * on the note page only, and from the same snapshot everything else uses.
   */
  const { data: material } = useRequest(() => journalRepository.documentMaterial(), {
    refreshDeps: [journalRepository, revision],
  });

  const oldKnowledge = useMemo(() => {
    const target = material?.find((document) => document.key === `note:${slug}`);
    const found =
      target === undefined ? [] : oldKnowledgeFor(target, material ?? [], today);
    /*
     * Filtered before the agent is asked, not after: a suggestion the user has
     * already said no to should not spend an answer being offered again.
     */
    return withoutRejected(
      found,
      (candidate) => ({
        surface: 'old-knowledge',
        target: slug,
        subject: candidate.document.key,
      }),
      feedback.rejected,
    );
    // `current` is not a dependency on purpose: the candidates come from the
    // file's own tags and references, which is what the workspace has, not from
    // an unsaved draft.
  }, [material, slug, today, feedback.rejected]);

  const old = useOldKnowledge(
    oldKnowledge,
    { title: currentTitle, excerpt: current.slice(0, 300) },
    today,
  );

  /** Old documents whose reference has been put into this note, this sitting. */
  const [citedOld, setCitedOld] = useState<ReadonlySet<string>>(new Set());

  /**
   * Puts a reference to an old document at the end of the note.
   *
   * The end rather than the caret: the caret is wherever the user last typed,
   * and a citation is a statement about the whole note. It is an ordinary write
   * through the same path every edit takes, so one `Cmd+Z` takes it back
   * (`F-OE-016`).
   *
   * @param document - The old document to cite.
   */
  const citeOldKnowledge = useMemoizedFn(async (document: DocumentMaterial): Promise<void> => {
    const reference =
      document.kind === 'note' ? noteReference(document.id) : journalReference(document.id);
    const line = `[[${reference}][${document.title}]]`;
    await save(sourceWithBody(`${current.trimEnd()}\n\n${line}\n`));
    setCitedOld((cited) => new Set(cited).add(document.key));
  });

  /*
   * What this note is missing, compared with the user's own other writing on the
   * same subject (`F-IA-005` US3): a heading two siblings share and this note
   * does not. Read from the same material the section above uses.
   */
  const gaps = useMemo(() => {
    const target = material?.find((document) => document.key === `note:${slug}`);
    const found = target === undefined ? [] : contentGapsFor(target, material ?? []);
    return withoutRejected(
      found,
      (gap) => ({ surface: 'content-gaps', target: slug, subject: gap.title }),
      feedback.rejected,
    );
  }, [material, slug, feedback.rejected]);

  const contentGaps = useContentGaps(
    gaps,
    {
      slug,
      title: currentTitle,
      headings: outline.map((entry) => entry.title),
      excerpt: current.slice(0, 300),
    },
    storage,
  );

  /** Gaps whose section or task has been added to this note, this sitting. */
  const [writtenGaps, setWrittenGaps] = useState<ReadonlySet<string>>(new Set());

  /**
   * Appends a section for a gap the user chose to fill.
   *
   * A heading with nothing under it, which is what "I will write this" looks
   * like in a file — and one `Cmd+Z` takes it back. The topic the agent wrote
   * becomes the heading's text, so what was suggested is what is written.
   *
   * @param topic - The section's title, from the agent.
   */
  const addGapSection = useMemoizedFn(async (topic: string): Promise<void> => {
    await save(sourceWithBody(`${current.trimEnd()}\n\n* ${topic}\n`));
    setWrittenGaps((written) => new Set(written).add(topic));
  });

  /**
   * Adds a gap to the note as a task instead of a section.
   *
   * The same topic, written as a checkbox: the user has said "this is a thing to
   * do" rather than "this is a thing to write about", and the task list already
   * reads a note's open checkboxes.
   *
   * @param topic - What to do, from the agent.
   */
  const addGapTask = useMemoizedFn(async (topic: string): Promise<void> => {
    await save(sourceWithBody(`${current.trimEnd()}\n\n- [ ] ${topic}\n`));
    setWrittenGaps((written) => new Set(written).add(topic));
  });

  /**
   * Documents that are about the same thing without pointing at this one
   * (`F-IA-005` US1, `ADR-0068`).
   *
   * The graph above answers "what points here" and "what names this note"; this
   * is the question neither can answer — the note somebody wrote before the
   * idea had a name. It is asked of the user's own agent, on demand, and nothing
   * it finds is written back.
   */
  /*
   * What an agent found for *this* note outlives the page (`ADR-0170`): the
   * answer is written beside the workspace and read back on the next visit, so
   * opening a note again does not spend the user's agent on the same question.
   * The rows are resolved against the workspace **as it is now** — a document
   * that has since been deleted or renamed drops out, and one that changed shows
   * what it says today rather than a copy from the day it was suggested.
   */
  const discoveryMemory = useMemo(
    () => ({
      read: async () => {
        const stored = await readStoredDiscovery(storage, documentId('note', slug), {
          now: new Date(),
        });
        if (stored === null) {
          return null;
        }
        /*
         * By the keys the answer named, not by the part of the index that fits
         * in a prompt: an answer keeps its judgement, and resolving it through a
         * cap would drop a row for a reason that has nothing to do with the
         * question (`ADR-0170`, `ADR-0176`).
         */
        const index = await journalRepository.documentsByKeys(stored.rows.map((row) => row.key));
        const known = new Map(
          index.map((entry) => [documentId(entry.kind, entry.id), entry] as const),
        );
        const rows = stored.rows.flatMap((row): MeaningRow[] => {
          const found = known.get(row.key);
          return found === undefined
            ? []
            : [{ key: row.key, title: found.title, snippet: found.snippet, reason: row.why }];
        });
        // Nothing of it is still there: the answer has nothing to say.
        return rows.length === 0
          ? null
          : { at: stored.at, agent: stored.agent, readCount: stored.readCount, rows };
      },
      write: async (answer: {
        readonly at: string;
        readonly agent: string;
        readonly readCount: number;
        readonly rows: readonly MeaningRow[];
      }) => {
        await rememberDiscovery(
          storage,
          documentId('note', slug),
          {
            at: answer.at,
            agent: answer.agent,
            readCount: answer.readCount,
            rows: answer.rows.map((row) => ({ key: row.key, why: row.reason })),
          },
          { now: new Date() },
        );
      },
      forget: () => forgetDiscovery(storage, documentId('note', slug), { now: new Date() }),
    }),
    [storage, slug, journalRepository],
  );
  const meaning = useMeaningSearch({ run: ai.run, memory: discoveryMemory });
  /**
   * The discoveries still worth showing: a row the user has said no to goes,
   * even if the answer that named it is still in memory (`ADR-0074`).
   */
  /*
   * How many discoveries this workspace wants (`F-IA-005` AC32): zero means the
   * section below is not drawn at all, and the ask behind it is never made.
   */
  const discoveryLimit = useInsightLimit('discoveries');
  const discoveries = useMemo(
    () =>
      withoutRejected(
        meaning.rows,
        (row) => ({ surface: 'discovery', target: slug, subject: row.key }),
        feedback.rejected,
      ).slice(0, discoveryLimit),
    [meaning.rows, slug, feedback.rejected, discoveryLimit],
  );
  const findRelated = useMemoizedFn(async () => {
    /*
     * What this note is about travels with the request (`ADR-0176`): in a big
     * workspace the candidates that matter are the ones that mention it, and the
     * notes layer is never pushed out of the prompt.
     */
    const index = await journalRepository.indexDocuments({
      about: meaningQueryOf(currentTitle, current),
    });
    /*
     * AC4: what the graph already connects is not a discovery. This note itself
     * is not either — a page that recommends itself is a bug wearing a hat.
     */
    const known = new Set<string>([
      documentId('note', slug),
      ...(references ?? []).map((item) => documentId(item.kind, item.id)),
      ...(backlinks ?? []).map((item) => documentId(item.kind, item.id)),
    ]);
    const candidates = index
      .filter((entry) => !known.has(documentId(entry.kind, entry.id)))
      .map((entry) => ({
        key: documentId(entry.kind, entry.id),
        title: entry.title,
        snippet: entry.snippet,
      }));
    // What the user has already said no to is not asked about again
    // (`ADR-0074`); the verdict is per note, so saying no here does not silence
    // that document everywhere.
    meaning.find(
      meaningQueryOf(currentTitle, current),
      withoutRejected(
        candidates,
        (candidate) => ({ surface: 'discovery', target: slug, subject: candidate.key }),
        feedback.rejected,
      ),
    );
  });
  /**
   * The line the caret is on, and the section that makes it part of.
   *
   * The outline beside the editor follows the caret (`ADR-0060`): a writer who
   * scrolled away from the current section should still be able to see where
   * they are, and the same report the link picker uses already carries the
   * caret.
   */
  const [caretLine, setCaretLine] = useState(0);
  const caretSection = useMemo(() => sectionAt(outline, caretLine), [outline, caretLine]);
  const [activeOutlineAnchor, setActiveOutlineAnchor] = useState<string | null>(null);

  /*
   * Caret movement wins while writing. Scrolling updates the same anchor below,
   * so the outline can also describe what the reader is looking at when the
   * caret stays parked in another section.
   */
  useEffect(() => {
    setActiveOutlineAnchor(caretSection?.anchor ?? null);
  }, [caretLine, caretSection?.anchor, outline]);

  /**
   * The link or block reference under the caret, and where to draw its action.
   *
   * A document being written is not a document being read: a click puts the
   * caret, so the two things that were ordinary buttons on the reading
   * surface — a link and a `((name))` reference — offer the move from a chip
   * beside the caret instead (`ADR-0289`). It goes away while there is a
   * selection, because a chip over text someone just picked out sits on top of
   * what they picked.
   */
  const [caretAction, setCaretAction] = useState<{
    readonly action: CaretAction;
    readonly top: number | null;
    readonly left: number | null;
  } | null>(null);

  /**
   * Moves the caret to a section, without touching the text.
   *
   * An empty replacement at the section's first character: the editor puts the
   * caret there and brings it into view, and the document is unchanged, which is
   * what "go to this heading" means while writing.
   */
  const jumpToSection = useMemoizedFn((anchor: string): void => {
    const entry = outline.find((candidate) => candidate.anchor === anchor);
    if (entry === undefined) {
      return;
    }
    /*
     * The caret goes to the heading and the heading is marked: the outline is
     * a map of the document, and a map that moved the view without saying
     * where it went would leave the reader looking for the place.
     */
    editorRef.current?.revealLine(entry.line, { focus: true, highlight: true });
  });

  /*
   * Where the caret was, from the editor's own report (`F-OE-009`).
   *
   * An attachment is written where the user is writing, and by the time the file
   * is stored the caret may have moved or the editor may have lost focus to the
   * button that started the recording. The last report is the position the user
   * meant, and the document cannot change under it while the file is being
   * stored — every write goes through this page.
   */
  const caretRef = useRef<{ readonly from: number; readonly to: number }>({
    from: 0,
    to: 0,
  });

  /**
   * Follows what the caret action chip names.
   *
   * A link goes through the same `openLink` the reading surface used, so a
   * link is followed one way in both places. A block reference is a place in
   * **this** document (`ADR-0061`), so it is revealed here and written into the
   * address under the same `section` name a heading uses (`ADR-0018`) — the
   * block and the heading share one namespace rather than two. The reveal
   * reads `caretRef`, which is the text on screen: the address is resolved
   * against the saved file, and a block somebody named a moment ago is not in
   * it yet.
   */
  const followCaretAction = useMemoizedFn(() => {
    const standing = caretAction;
    if (standing === null) {
      return;
    }
    setCaretAction(null);
    if (standing.action.kind === 'link') {
      openLink(standing.action.action);
      return;
    }
    const name = standing.action.name;
    const target = resolveAnchor(editorRef.current?.text() ?? currentSource, name);
    if (target !== null) {
      editorRef.current?.revealLine(target.line, { focus: true, highlight: true });
    }
    withParams({ section: name });
  });
  const { store } = useAttachmentStore({ noteId: slug });
  /** For the export that embeds a picture rather than linking it (`F-DP-006`). */
  const attachments = useAttachmentRepository();

  /**
   * Recording into the note (`F-CI-005`, `ADR-0080`, `ADR-0093`).
   *
   * The same act as recording into the capture box, and the same rule: the
   * recording is stored first and linked second, so the document never points at
   * an attachment that is not there. What differs is only where the link lands —
   * through the editor's own `replaceRange`, so it is one undo step and the caret
   * stays where the writer left it — which is why the hook hands over a link
   * rather than a rewritten document.
   */
  const voice = useVoiceNote(
    useMemoizedFn((link: string) => {
      const { from, to } = caretRef.current;
      const text = editorRef.current?.text() ?? currentSource;
      const snippet = spacedSnippet(text.slice(0, from), text.slice(to), link);
      editorRef.current?.replaceRange(from, to, snippet);
    }),
    { noteId: slug },
  );
  /** The picker `/图片` opens; the command cannot carry a file it has not got. */
  const attachmentInputRef = useRef<HTMLInputElement>(null);
  /** The region the slash menu belongs to: a press outside it puts the menu away. */
  const editorShellRef = useRef<HTMLDivElement>(null);

  /**
   * Where a line is on screen, for the rail that stands beside it.
   *
   * The editor owns the layout, so it answers (`lineTop`); the host only adds
   * where the editor's own text begins on the page. `null` is a line the
   * document does not have, or a page with no layout to speak of.
   * (`ADR-0290`)
   */
  const lineScreenTop = useMemoizedFn((line: number): number | null => {
    const top = editorRef.current?.lineTop(line) ?? null;
    const host = editorShellRef.current?.querySelector<HTMLElement>('[data-org-editor]') ?? null;
    if (top === null || host === null) {
      return null;
    }
    return host.getBoundingClientRect().top + top;
  });

  /*
   * The outline follows the viewport centre as well as the caret. The centre is
   * the section a reader is looking at, while the caret can stay in a paragraph
   * that is no longer on screen.
   */
  useEffect(() => {
    const scroller = editorShellRef.current?.closest<HTMLElement>('[data-main-scroll]');
    if (scroller === null || scroller === undefined) {
      return;
    }
    let timer: number | null = null;
    const update = (): void => {
      timer = null;
      const box = scroller.getBoundingClientRect();
      if (box.height <= 0) {
        return;
      }
      /*
       * Ask the editor for the line under the viewport centre once. Walking
       * every heading and asking for its layout is linear in the outline and
       * made scrolling a 23k-line document spend its frame on the rail rather
       * than on the text.
       */
      const centreLine = editorRef.current?.lineAtScreenY(box.top + box.height / 2) ?? null;
      const viewportSection =
        centreLine === null
          ? sectionAtViewport(outline, lineScreenTop, box.top, box.height)
          : sectionAt(outline, centreLine);
      setActiveOutlineAnchor(viewportSection?.anchor ?? null);
    };
    const schedule = (): void => {
      if (timer !== null) {
        return;
      }
      timer = window.setTimeout(update, 16);
    };
    schedule();
    scroller.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    observer?.observe(scroller);
    return () => {
      if (timer !== null) {
        window.clearTimeout(timer);
      }
      scroller.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      observer?.disconnect();
    };
  }, [lineScreenTop, outline]);

  const { publish: publishOutline, clear: clearOutline } = useNoteOutlinePublisher();
  useEffect(() => {
    publishOutline({
      slug,
      entries: outline,
      current: activeOutlineAnchor,
      onOpen: jumpToSection,
    });
  }, [activeOutlineAnchor, outline, publishOutline, jumpToSection, slug]);
  useEffect(() => () => clearOutline(slug), [clearOutline, slug]);

  /**
   * Finds the visible mark a material's connector starts from.
   *
   * Footnote points carry their line and occurrence. Internal links expose
   * both their Org reference and their editor line, so a repeated link to the
   * same target resolves to the mark on the line that owns this material.
   *
   * @param reference - Material whose citation mark is wanted.
   * @param occurrence - Index among repeated footnote points on the same line.
   * @returns Viewport-space centre of the mark, or `null` when it is not drawn.
   */
  const referenceAnchorPoint = useMemoizedFn(
    (reference: NoteMaterial, occurrence: number): EvidenceAnchorPoint | null => {
      const host = editorShellRef.current;
      if (host === null) {
        return null;
      }
      let point: Element | null = null;
      if (reference.kind === 'footnote') {
        if (reference.line === null) {
          return null;
        }
        const points = host.querySelectorAll(
          `[data-reference-point-line="${String(reference.line)}"]`,
        );
        point = points.item(occurrence) ?? points.item(points.length - 1);
      } else {
        const target =
          reference.kind === 'note'
            ? noteReference(reference.id)
            : journalReference(reference.id);
        const labels = [...host.querySelectorAll<HTMLElement>('[data-org-link]')].filter(
          (candidate) =>
            candidate.dataset.orgLink === target &&
            (reference.line === null ||
              candidate.dataset.orgLinkLine === String(reference.line)),
        );
        const label = labels[occurrence];
        point = label?.parentElement?.querySelector('.cm-org-reference-point') ?? null;
      }
      if (point === null) {
        return null;
      }
      const box = point.getBoundingClientRect();
      return box.width === 0 && box.height === 0
        ? null
        : { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    },
  );

  /**
   * Brings a line quoted in the rail to the middle of the page.
   *
   * The page scrolls, and it scrolls smoothly: the card and the sentence it
   * points at are two halves of one act, and an instant jump leaves the reader
   * finding the line again. `prefers-reduced-motion` gets the jump. The editor
   * is told to mark the line without choosing a scroll of its own, or two
   * scrolls would race for the same view (`ADR-0290`).
   *
   * @param line - Zero-based line the card points at.
   */
  const revealReference = useMemoizedFn((line: number) => {
    const editor = editorRef.current;
    if (editor === null) {
      return;
    }
    const reduceMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const top = reduceMotion ? null : lineScreenTop(line);
    const scroller = editorShellRef.current?.closest<HTMLElement>('[data-main-scroll]') ?? null;
    if (top === null || scroller === null) {
      editor.revealLine(line, { focus: true, highlight: true });
      return;
    }
    editor.revealLine(line, { focus: true, highlight: true, scroll: false });
    const box = scroller.getBoundingClientRect();
    scroller.scrollTo({
      top: scroller.scrollTop + (top - box.top) - box.height / 2,
      behavior: 'smooth',
    });
  });

  /**
   * Stores files and writes their links where the caret is.
   *
   * The file is written **before** the link exists, so the document never points
   * at something that is not there (`ADR-0012` §6). The text goes through the
   * editor's own `replaceRange` rather than through a new document value: the
   * editor holds the only copy, the caret, and the undo history.
   *
   * @param files - What the clipboard, the microphone or a drop handed over.
   */
  const insertAttachments = useMemoizedFn(async (files: readonly File[]) => {
    const { links, refused } = await store(files);
    if (links.length === 0) {
      return refused;
    }
    const { from, to } = caretRef.current;
    const text = editorRef.current?.text() ?? currentSource;
    const snippet = spacedSnippet(text.slice(0, from), text.slice(to), links.join(' '));
    editorRef.current?.replaceRange(from, to, snippet);
    return refused;
  });

  /**
   * Stores what can be stored, and says what it could not.
   *
   * The capture box already tells the reader which files it will take
   * (`F-CI-003`); a note that silently ignored a dropped file would leave them
   * wondering whether the gesture had worked at all — and since `ADR-0145` the
   * sentence names the file and the reason instead of restating the rule, because
   * "these files" leaves somebody looking at three of them and guessing.
   *
   * @param files - What a paste, a drop or the microphone handed over.
   */
  const attachFiles = useMemoizedFn(async (files: readonly File[]) => {
    setNotice(refusalSentence(await insertAttachments(files)));
  });

  /*
   * A recording that did not happen says so where every other attachment
   * refusal is said (`ADR-0093`): a glyph button has no room for a sentence,
   * and a line the page already has is the right place for one.
   */
  useEffect(() => {
    if (voice.failure === 'microphone') {
      setNotice('没能打开麦克风');
    } else if (voice.failure === 'storage') {
      setNotice('这段录音没能存下来，再试一次？');
    } else if (voice.failure === 'too-long') {
      // Retrying cannot help (`ADR-0145`): the recording was past the size limit
      // the whole attachment rule follows.
      setNotice('这段录音超过了 25 MB 的上限，没有存下来。');
    }
  }, [voice.failure]);

  /*
   * A file dropped on the page lands in **this note** (`F-CI-003`, `ADR-0090`),
   * the same way a pasted or recorded one does: the same store, the same link,
   * the same undo step. The browser's own answer to a dropped file is to open it
   * in the tab, which would throw away everything unsaved — so the target is the
   * whole page rather than the editor alone.
   */
  const drop = useFileDrop((files) => {
    void attachFiles(files);
  });

  /*
   * Arriving at a section means going to it, not just marking it: without this
   * a link into the middle of a long note lands on the top of the note. The
   * editor is the surface that knows where a line is, so the page asks it —
   * the same call a reference beside the text makes (`ADR-0289`).
   */
  const revealedAnchor = useRef<string | null>(null);
  useEffect(() => {
    if (section === null) {
      // Leaving the address is what lets the same anchor land again later.
      revealedAnchor.current = null;
      return;
    }
    const key = `${section.anchor}:${section.line}`;
    if (revealedAnchor.current === key) {
      return;
    }
    /*
     * The editor may still be adopting the document this anchor was resolved
     * in, so the effect waits for the file that carries it: `data.body` is the
     * note's own text, while the line came from the file on arrival.
     */
    if (data?.body === undefined) {
      return;
    }
    /*
     * Revealing is deferred one frame, and the guard is set only when the frame
     * runs. In development React mounts, cleans up and mounts again (StrictMode):
     * the first pass would otherwise mark the anchor as revealed against an
     * editor that is about to be torn down, and the one that survives would
     * never be told where to go. A cancelled frame leaves the anchor unrevealed,
     * so the second mount can do it.
     */
    const frame = requestAnimationFrame(() => {
      revealedAnchor.current = key;
      editorRef.current?.revealLine(section.line, { highlight: true });
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [section, data?.body]);

  /**
   * Writes one document out of the app (`F-OI-001`).
   *
   * What leaves is what is on screen, including edits the editor has not saved
   * yet: an export is the user saying "this, as it stands". Nothing is written
   * back to the workspace, so exporting cannot change the note.
   */
  const exportDocument = useMemoizedFn((doc: ExportDocument, format: DocumentFormat) => {
    void (async () => {
      /*
       * `#+INCLUDE:` lines are expanded before the document leaves (`F-OE-006`
       * US5): what is on screen is what is exported, and the passage another
       * file holds is part of what is on screen. An include that cannot be
       * expanded stays in the file **as written** — an export that silently
       * dropped it would be a document that lies about what it is made of.
       */
      const resolved = await resolveExportBody(doc, (path) =>
        storage.readText(path).then(
          (text) => text ?? null,
          () => null,
        ),
      );
      const file = await exportDocumentFile(
        resolved,
        format,
        settings.exportLayout ?? DEFAULT_EXPORT_LAYOUT,
        {
          /*
           * Word carries a picture rather than its link (`F-DP-006`
           * US-DP-006.3), and the bytes are the workspace's business: the export
           * model renders text, and the repository is what can read a file.
           */
          loadAsset: async (path) => {
            const blob = await attachments.read(path);
            if (blob === null) {
              return null;
            }
            return {
              bytes: await blobBytes(blob),
              contentType: blob.type === '' ? 'application/octet-stream' : blob.type,
            };
          },
          // A theme a plugin contributed, when the layout is one of its own
          // (`ADR-0160`).
          themes: contributedThemesOf(plugins),
        },
      );

      if (file.kind === 'text') {
        downloadText(file.fileName, file.text, file.mimeType);
      } else {
        downloadBytes(file.fileName, file.bytes, file.mimeType);
      }
    })();
  });

  /**
   * Turns one mention into a link (`F-OE-009`).
   *
   * The write goes to whichever document said it, so nothing is written here:
   * this is the user pointing at a sentence in another file and saying "this
   * one was about that".
   */
  const linkMention = useMemoizedFn(async (mention: Mention) => {
    const changed = await journalRepository.linkMention(mention, noteReference(slug));
    if (changed) {
      // It is a link now, so it belongs to the list above rather than this one.
      mentions.refresh();
    }
  });

  /** Opens the document a mention was found in. */
  const openMention = useMemoizedFn((mention: Mention) => {
    navigate(
      mention.kind === 'note'
        ? `/notes/${encodeURIComponent(mention.id)}`
        : `/timeline?entry=${encodeURIComponent(mention.id)}`,
    );
  });

  /*
   * The picker for `[[` (`F-OE-009`): the hook owns the fragment, the rows and
   * which keys belong to the menu; this page only says how to write into the
   * editor it owns.
   */
  const link = useLinkCompletion({
    onWrite: ({ from, to }, insertion) => {
      editorRef.current?.replaceRange(from, to, insertion);
    },
    excludeSlug: slug,
  });

  /*
   * Slash commands in a document (`F-OE-015`). The capture box has had them for
   * a while; a note is where headings are real structure, so here the menu also
   * offers them.
   */
  const slashCommands =
    slashMenu === null
      ? []
      : filterSlashCommands(slashMenu.fragment.query, DOCUMENT_SLASH_COMMANDS);
  /*
   * Two questions (`ADR-0116`): the menu is on screen whenever a fragment is,
   * while the *keys* belong to it only when it has rows — Enter with a fragment
   * that matches nothing keeps doing what it did before, and the menu says so
   * instead of vanishing.
   */
  const showsSlashMenu = slashMenu !== null;

  /**
   * Offers keys to the slash menu before the editor acts on them.
   *
   * Enter inserts the highlighted element instead of continuing the list, and
   * Escape puts the menu away without touching the document — the same rule the
   * capture box follows, so `/` means one thing in both writing surfaces.
   */
  const handleSlashKey = useMemoizedFn((key: string): boolean => {
    if (slashMenu === null) {
      return false;
    }
    /*
     * Escape closes the menu whether or not it found anything: pressing it after
     * `/xyz` should put the menu away, not leave the reader with no answer at all.
     */
    if (key === 'Escape') {
      setSlashMenu(null);
      return true;
    }
    if (slashCommands.length === 0) {
      return false;
    }

    if (key === 'ArrowDown') {
      setSlashIndex((index) => (index + 1) % slashCommands.length);
      return true;
    }
    if (key === 'ArrowUp') {
      setSlashIndex((index) => (index - 1 + slashCommands.length) % slashCommands.length);
      return true;
    }
    /*
     * Enter inserts and Tab accepts, the rule the capture box already follows.
     * Shift+Enter never reaches here: the editor binds plain Enter, so a key
     * with Shift on it falls through to the editor and splits the line.
     */
    if (key === 'Enter' || key === 'Tab') {
      const command = slashCommands[slashIndex];
      if (command !== undefined) {
        applySlashCommand(command);
      }
      return true;
    }
    return false;
  });

  /*
   * A press anywhere else puts the slash menu away (`ADR-0116`): a menu that
   * stays while the reader works in the rail is a menu covering their page.
   */
  useDismissOnOutsidePointer(
    showsSlashMenu,
    (target) => editorShellRef.current?.contains(target) === true,
    () => {
      setSlashMenu(null);
    },
  );

  const applySlashCommand = useMemoizedFn((command: (typeof slashCommands)[number]) => {
    if (slashMenu === null) {
      return;
    }
    const insertion = slashInsertion(command);
    editorRef.current?.replaceRange(
      slashMenu.fragment.start,
      slashMenu.fragment.end,
      insertion.text,
      insertion.caret,
    );
    setSlashMenu(null);
    setSlashIndex(0);
    /*
     * A command that asks for a file (`/图片`) has removed its own fragment by
     * now, so the caret is exactly where the slash was — and the file's link
     * will land there (`ADR-0081`).
     */
    if (command.action === 'attach') {
      attachmentInputRef.current?.click();
    }
  });

  /*
   * The note another link opened, standing beside this one (`ADR-0059`,
   * `ADR-0172`). The column is what gives way, never the document.
   */
  const sidePane = (
          <aside
            aria-label="右栏"
            /*
             * The pane takes the place of the outline rather than standing
             * beside it: a page has one second column, and the document keeps
             * its own measure either way (`ADR-0059`, `ADR-0060`) — the text is
             * never the thing that gives way.
             */
            className="flex h-full min-h-0 w-full flex-col"
          >
            <div className="flex shrink-0 items-center gap-2 border-b border-border-subtle pb-2">
              <p className="min-w-0 flex-1 truncate text-label font-medium text-text-secondary">
                {sideNote == null ? sideSlug : sideNote.title}
              </p>
              <button
                type="button"
                aria-label="关掉右栏"
                title="关掉右栏"
                onClick={() => setSideSlug(null)}
                className="rounded-control p-1 text-text-disabled transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
              >
                <PanelRightClose size={14} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto py-3">
              {sideNote == null ? (
                <p className="text-small text-text-secondary">
                  右栏里打开的是 <code>{sideSlug}</code>，工作区里没有这一篇。
                </p>
              ) : (
                <OrgText
                  content={sideNote.body}
                  renderValues={settings.renderValues === true}
                  onOpenReference={(reference, name) =>
                      openLink(name === undefined ? classifyLink(reference) : { kind: 'name', name })
                    }
                  renderAttachment={(path, label) => (
                    <AttachmentMedia
                      path={path}
                      relativeTo={sideSlug === null ? undefined : notePath(sideSlug)}
                      label={label}
                    />
                  )}
                />
              )}
            </div>
          </aside>
  );

  /**
   * Draws one document-information source where the editor folded it.
   *
   * The header belongs to a drawer or delimited block; its body remains the
   * editor's own source. Single-line keywords never arrive here because the
   * editor draws their exact text as a native chip.
   */
  const renderDocumentInformation = useMemoizedFn(
    (information: DocumentInformationSource): ReactNode => (
      <InlineDocumentSource
        label={information.label}
        source={information.source}
        shape={information.shape}
        expanded={information.expanded}
        inline={information.inline ?? false}
        selected={information.selected}
        closed={information.closed}
        onToggle={information.onToggle}
        onNavigateOut={information.onNavigateOut}
      />
    ),
  );

  const hasReferences = materials.length > 0;
  const evidenceMargin = hasReferences ? (
    <ReferenceRail
      references={materials}
      text={currentSource}
      lineCount={lineCount}
      lineScreenTop={lineScreenTop}
      contentRef={editorShellRef}
      revision={`${String(lineCount)}:${String(currentSource.length)}`}
      activeLine={caretLine}
      onReveal={revealReference}
      stale={isDirty}
      referenceAnchorPoint={referenceAnchorPoint}
      className="min-h-0"
    />
  ) : null;

  /*
   * A note opened from a link takes the right margin instead of the evidence
   * stream. Closing it returns to the same evidence surface the note had before
   * the link was followed. With no evidence to show, the document keeps the
   * whole card rather than reserving an empty margin.
   */
  const noteMargin =
    sideSlug !== null ? (
      sidePane
    ) : hasReferences ? (
      <DocumentMarginPanel key={slug} evidence={evidenceMargin} />
    ) : undefined;

  return (
    <DocumentSurface
      className={`pb-32 ${
        drop.isDragging ? 'ring-2 ring-inset ring-brand-primary' : ''
      }`}
      {...drop.handlers}
      banner={
        drop.isDragging && (
          /*
           * Said while the file is in the air, the way the timeline says it
           * (`F-CI-003`): a drop that lands somewhere other than where the
           * reader expected is a drop they have to undo.
           */
          <p
            role="status"
            className="pointer-events-none sticky top-2 z-40 mx-auto w-fit inline-flex h-8 items-center justify-center rounded-control bg-brand-primary px-4 text-ui font-medium text-on-accent"
          >
            松手，就把它们放进这篇文稿
          </p>
        )
      }
      title={
        isRenaming ? (
          <div className="flex flex-col gap-1.5" onBlur={commitRenameOnBlur}>
            <div className="flex items-center gap-2">
              <input
                ref={titleInputRef}
                value={titleDraft}
                onChange={(event) => setTitleDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (isImeComposing(event)) {
                    return;
                  }
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    void commitRename();
                  }
                  if (event.key === 'Escape') {
                    setIsRenaming(false);
                  }
                }}
                aria-label="文稿标题"
                data-field
                className={`min-w-0 flex-1 rounded-control bg-transparent outline-none ${DOCUMENT_IDENTITY_CLASS}`}
              />
              {!isSubtitleOpen ? (
                <button
                  type="button"
                  aria-label="添加副标题"
                  onClick={() => {
                    setIsSubtitleOpen(true);
                    window.requestAnimationFrame(() => subtitleInputRef.current?.focus());
                  }}
                  className="shrink-0 text-label text-text-disabled transition-colors hover:text-text-secondary"
                >
                  ＋ 副标题
                </button>
              ) : null}
            </div>
            {isSubtitleOpen ? (
              <input
                ref={subtitleInputRef}
                value={subtitleDraft}
                onChange={(event) => setSubtitleDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (isImeComposing(event)) {
                    return;
                  }
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    void commitRename();
                  }
                  if (event.key === 'Escape') {
                    setIsRenaming(false);
                  }
                }}
                aria-label="文稿副标题"
                placeholder="副标题"
                data-field
                className="w-full rounded-control bg-transparent font-content-serif text-h3-d text-text-secondary outline-none placeholder:text-text-disabled"
              />
            ) : null}
          </div>
        ) : (
          /*
           * The name is the document's content, not window chrome: it scrolls
           * with the writing, so a long name wraps instead of becoming a lid
           * over the text below it (`ADR-0298`).
           */
          <div className="flex flex-col gap-1.5">
            <h1 className={DOCUMENT_IDENTITY_CLASS}>
              <button
                type="button"
                onClick={() => {
                  setTitleDraft(currentTitle);
                  setSubtitleDraft(currentSubtitle ?? '');
                  setIsSubtitleOpen(currentSubtitle !== null);
                  setIsRenaming(true);
                }}
                title={`编辑文稿信息：${currentTitle}`}
                className="text-left"
              >
                {isOpening ? (
                  showsOpeningSkeleton ? (
                    <span
                      aria-hidden="true"
                      className="my-[0.18em] block h-[0.72em] w-[min(22rem,64%)] rounded-[4px] bg-bg-ui motion-safe:animate-pulse"
                    />
                  ) : (
                    '…'
                  )
                ) : (
                  currentTitle
                )}
              </button>
            </h1>
            {currentSubtitle !== null && (
              <button
                type="button"
                onClick={() => {
                  setTitleDraft(currentTitle);
                  setSubtitleDraft(currentSubtitle);
                  setIsSubtitleOpen(true);
                  setIsRenaming(true);
                }}
                className="text-left font-content-serif text-h3-d leading-snug text-text-secondary"
              >
                {currentSubtitle}
              </button>
            )}
          </div>
        )
      }
      meta={
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-label text-text-disabled">
          <OverflowMenu
            label="文档状态"
            icon={
              <span className="flex items-center gap-1 px-0.5 text-label">
                {currentStatus === null
                  ? '＋ 状态'
                  : statusLabelOf(currentStatus)}
              </span>
            }
            items={[
              ...NOTE_STATUSES.map((value) => ({
                id: `status-${value}`,
                label: statusLabelOf(value),
                disabled: currentStatus === value,
                onSelect: () => {
                  void chooseStatus(value);
                },
              })),
              {
                id: 'status-unstated',
                label: '不声明',
                disabled: currentStatus === null,
                onSelect: () => {
                  void chooseStatus(null);
                },
              },
            ]}
          />

          {!isRenaming && saveState !== 'idle' && (
            <span role="status">{saveState === 'saving' ? '保存中…' : '已保存'}</span>
          )}
        </div>
      }
      actions={
        <>
          {/*
            One action, one menu, and the way back (`ADR-0285`): reading is what
            this page is for, export is what leaves it, and the rest are one
            deliberate step away. Thirteen equally weighted glyphs made the
            header a row nobody read.
          */}
            {isConfirmingDelete ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    void remove();
                  }}
                  className="rounded-full px-3 py-1.5 text-small font-medium text-functional-error transition-colors hover:bg-bg-ui-hover"
                >
                  确认删除
                </button>
                <button
                  type="button"
                  onClick={() => setIsConfirmingDelete(false)}
                  className="inline-flex h-8 items-center rounded-control px-3 text-ui text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
                >
                  取消
                </button>
              </>
            ) : (
              <>
                {/*
                  No reading toggle (`ADR-0289`): a document is written and read
                  in the same surface, so the way to read it is to look at it.
                  What is left in the bar is what leaves the page — the export
                  menu — and the deliberate step away from it.
                */}
                {hasReferences && !isMarginVisible && (
                  <button
                    type="button"
                    aria-expanded={isMaterialOpen}
                    onClick={() => setIsMaterialOpen(true)}
                    className={PAGE_ACTION_CLASS}
                  >
                    <Link2 size={14} strokeWidth={1.6} aria-hidden="true" />
                    材料
                  </button>
                )}
                <OverflowMenu
                  label="导出文稿"
                  triggerClassName={PAGE_ICON_ACTION_CLASS}
                  icon={<Download size={16} />}
                  items={[
                    {
                      id: 'note-markdown',
                      label: '整篇（Markdown）',
                      onSelect: () => {
                        exportDocument(exportDoc, 'markdown');
                      },
                    },
                    {
                      id: 'note-html',
                      label: '整篇（HTML）',
                      onSelect: () => {
                        exportDocument(exportDoc, 'html');
                      },
                    },
                    {
                      /*
                       * The format people ask for when the note has to become a
                       * document somebody else edits (`US-DP-006.3`): headings,
                       * lists and tables arrive as Word's own, and a picture in
                       * the note arrives as the picture.
                       */
                      id: 'note-docx',
                      label: '整篇（Word）',
                      onSelect: () => {
                        exportDocument(exportDoc, 'docx');
                      },
                    },
                    {
                      /*
                       * A book, for reading somewhere that is not a desk
                       * (`F-DP-006` US2): the same document, packaged with its
                       * pictures, a stylesheet and a navigation document.
                       */
                      id: 'note-epub',
                      label: '整篇（EPUB）',
                      onSelect: () => {
                        exportDocument(exportDoc, 'epub');
                      },
                    },
                    {
                      /*
                       * The question the menu could not answer before: "what will
                       * this look like when it leaves?" Choosing between Markdown
                       * and HTML, or between themes, used to mean writing a file
                       * to find out (`ADR-0156`).
                       */
                      id: 'note-preview',
                      label: '预览…',
                      onSelect: () => setIsPreviewingExport(true),
                    },
                    {
                      id: 'note-section',
                      label: '只导出某一节…',
                      onSelect: () => setIsPickingSection(true),
                    },
                    {
                      /*
                       * Always visible, inert until something is selected: a row
                       * that appears out of nowhere teaches nobody that
                       * selecting text is a way to choose a scope.
                       */
                      id: 'selection-markdown',
                      label: '选中的内容（Markdown）',
                      disabled: selection === null,
                      onSelect: () => {
                        if (selection === null) {
                          return;
                        }
                        exportDocument(
                          selectionDocument(
                            current.slice(selection.from, selection.to),
                            currentTitle,
                          ),
                          'markdown',
                        );
                      },
                    },
                    {
                      id: 'selection-html',
                      label: '选中的内容（HTML）',
                      disabled: selection === null,
                      onSelect: () => {
                        if (selection === null) {
                          return;
                        }
                        exportDocument(
                          selectionDocument(
                            current.slice(selection.from, selection.to),
                            currentTitle,
                          ),
                          'html',
                        );
                      },
                    },
                  ]}
                />
                {/*
                  Everything else the document can do, one step away: pinning,
                  recording, versions, the agent, sharing, deleting, and the way
                  back to the list. Each row is the same capability it was as a
                  glyph — nothing is lost but the row of icons (`ADR-0285`).
                */}
                <OverflowMenu
                  label="更多文稿操作"
                  triggerClassName={PAGE_ICON_ACTION_CLASS}
                  items={[
                    {
                      id: 'pin',
                      label: isPinned ? '取消固定' : '固定',
                      checked: isPinned,
                      onSelect: () => {
                        documents?.togglePin(slug);
                      },
                    },
                    ...(voice.isSupported
                      ? [
                          {
                            id: 'record',
                            label: voice.isRecording ? '结束录音' : '录音',
                            onSelect: () => {
                              void voice.toggle();
                            },
                          },
                        ]
                      : []),
                    {
                      id: 'history',
                      label: '历史版本',
                      onSelect: () => setIsShowingHistory((showing) => !showing),
                    },
                    {
                      id: 'agent-edit',
                      label: '让 agent 改一遍',
                      onSelect: () => {
                        if (isEditingWithAgent) {
                          setIsEditingWithAgent(false);
                          return;
                        }
                        agentEdit.reset();
                        setIsEditingWithAgent(true);
                      },
                    },
                    {
                      id: 'share',
                      label: '分享这篇文稿',
                      onSelect: () => setIsSharing(true),
                    },
                    {
                      id: 'back',
                      label: '回到文稿列表',
                      onSelect: () => navigate('/notes'),
                    },
                    {
                      id: 'delete',
                      label: '删除文稿',
                      tone: 'danger',
                      onSelect: () => setIsConfirmingDelete(true),
                    },
                  ]}
                />
              </>
            )}
        </>
      }
      margin={noteMargin}
      onMarginVisibilityChange={setIsMarginVisible}
    >

        {isConfirmingDelete && (
          <p role="status" className="mb-4 text-small text-functional-error">
            删除会把 <code>notes/{slug}.org</code> 从工作区移除；引用它的地方会变成失效链接。
          </p>
        )}

        {error !== undefined && (
          <p role="alert" className="text-small text-functional-error">
            读取失败：{error.message}
          </p>
        )}

        {data === null && error === undefined && !isOpening && (
          /*
           * The other half of `F-OE-009` AC-OE-009.1 (`ADR-0153`): a link to a
           * note nobody has written is a link to a page that does not exist yet,
           * and the page is where that can become a note. The title comes from the
           * word the link was written with when the address carried one, and from
           * the address itself when somebody typed it by hand.
           */
          <div data-missing-note className="border-y border-border-toolbar py-4">
            <p className="text-small text-text-secondary">
              还没有这篇文稿{missingName === null ? '。' : `：${missingName}`}
            </p>
            <button
              type="button"
              disabled={isCreatingNote}
              onClick={() => void createThisNote()}
              className="mt-2 inline-flex h-8 items-center justify-center rounded-[8px] bg-brand-primary px-4 text-ui font-medium text-on-accent disabled:opacity-50"
            >
              新建这篇文稿
            </button>
          </div>
        )}

        {isOpening && showsOpeningSkeleton && (
          <DocumentOpeningSkeleton showStatus={showsOpeningStatus} />
        )}

        {data !== null && data !== undefined && (
          <>
            {/*
              Where the document came from (`ADR-0027`), if the application
              assembled it from other material. Named as sources rather than
              left to the reference list at the foot, because "this was built
              from those" is the first thing a reader wants to check — and the
              entries it names are still exactly where the user wrote them.
            */}
            {sources.length > 0 && (
              <section
                aria-label="来源"
                className={`${PAGE_SECTION_CLASS} mb-5`}
              >
                <h2 className="text-label font-medium text-text-secondary">来源</h2>
                <ul className="mt-1.5 flex flex-col gap-1">
                  {sources.map((source, index) => (
                    <li
                      key={`${source.reference ?? source.label}:${index}`}
                      className="truncate text-small text-text-secondary"
                    >
                      {source.reference === null ? (
                        source.label
                      ) : (
                        <button
                          type="button"
                          onClick={() => openLink(classifyLink(source.reference as string))}
                          className="truncate text-left underline decoration-dotted underline-offset-2 transition-colors hover:text-text-primary"
                        >
                          {source.label}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* The sheet the note is written on: a card, like every other surface. */}
            {/*
              The conflict, said where the draft is (`ADR-0004` §3). Two answers,
              and neither is a mistake: take what is on disk, or keep writing.
              Keeping the draft is safe on purpose — the file's version is
              snapshotted before a save replaces it, so nothing is lost either
              way, and the banner says which one is the one that leaves.
            */}
            {hasExternalConflict && (
              <section
                aria-label="外部改动"
                className="mb-4 border-l-2 border-border-toolbar pl-3"
              >
                <p className="text-small text-text-primary">
                  磁盘上的这篇文稿在别处被改过，你的草稿没有被覆盖。
                </p>
                <p className="mt-1 text-label text-text-secondary">
                  保留草稿再保存，磁盘上的那一版会先进入版本历史（文稿右上角的时钟）。
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    /*
                     * The click must not blur the editor: blurring saves the
                     * draft, and saving the draft is the one thing this answer
                     * throws away — the file it is asking to take would be
                     * overwritten on the way to taking it (`ADR-0083`).
                     */
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      setSource(null);
                      setHasExternalConflict(false);
                    }}
                    className="rounded-control bg-panel-surface px-3 py-1 text-label text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
                  >
                    改用磁盘上的版本
                  </button>
                  <button
                    type="button"
                    onClick={() => setHasExternalConflict(false)}
                    className="rounded-control px-3 py-1 text-label text-text-disabled transition-colors hover:text-text-primary"
                  >
                    保留我的草稿
                  </button>
                </div>
              </section>
            )}

            <div data-note-sheet className="border-y border-border-toolbar py-4">
                {/*
                 * The picker sits inside a `relative` wrapper so the editor can
                 * report caret coordinates without knowing where it is on the
                 * page (`F-OE-009`).
                 */}
                <div
                  ref={editorShellRef}
                  data-note-editor-shell
                  className={`relative max-[760px]:ml-0 ${
                    settings.showEditorGutter !== false
                      ? '-ml-[var(--app-editor-gutter-width)]'
                      : ''
                  }`}
                  /*
                   * A picture pasted into a note is the same act as one pasted
                   * into an entry (`F-CI-002` AC4, `ADR-0080`). The handler is on
                   * the wrapper rather than inside CodeMirror because storing a
                   * file is the application's business: the editor owns the text,
                   * and the workspace owns where attachments live.
                   *
                   * It runs in the **capture** phase, which is what makes the
                   * browser's paste ours rather than the editor's: CodeMirror
                   * pastes whatever text the clipboard carries for the same
                   * event, and several platforms put a *file name* there. Handled
                   * first, that would leave the name and the link both in the
                   * document. A paste with no files in it is left alone, so
                   * ordinary text pasting stays the browser's own job.
                   */
                  onPasteCapture={(event) => {
                    const files = [...(event.clipboardData?.files ?? [])];
                    if (files.length === 0) {
                      return;
                    }
                    event.preventDefault();
                    void attachFiles(files);
                  }}
                >
                  <OrgEditor
                    ref={editorRef}
                    notePath={notePath(slug)}
                    mode={settings.editorMode ?? DEFAULT_EDITOR_MODE}
                    showGutter={settings.showEditorGutter !== false}
                    alwaysShowFoldGutter={settings.alwaysShowFoldGutter === true}
                    renderValues={settings.renderValues === true}
                    renderDocumentInformation={renderDocumentInformation}
                    renderAttachment={(path, label) => (
                      <AttachmentMedia path={path} relativeTo={notePath(slug)} label={label} />
                    )}
                    value={currentSource}
                    onChange={setSource}
                    onSave={(text) => {
                      if (text === data?.source) {
                        setSource(null);
                        return;
                      }
                      setSource(text);
                      void save(text);
                    }}
                    onCancel={() => undefined}
                    onOpenLink={openLink}
                    /*
                     * A name written in a link is looked up the same way here as
                     * on the reading surface (`ADR-0153`): the editor draws the
                     * label and follows it on Cmd/Ctrl-click, and a document the
                     * user called something else must not be a dead link just
                     * because it is being written around.
                     */
                    resolveName={notes.slugOf}
                    onCaretContext={(context) => {
                      // The picker wants the caret; the export menu wants what
                      // is selected; the outline wants the section. All three
                      // come from the same report.
                      link.onCaretContext(context);
                      caretRef.current = {
                        from: context.selection?.from ?? context.caret,
                        to: context.selection?.to ?? context.caret,
                      };
                      /*
                       * Outline and reference highlighting follow the caret,
                       * but they are not the edit. Marking those updates as
                       * transitions keeps a held arrow key responsive while
                       * the two ancillary columns catch up.
                       */
                      startTransition(() => {
                        setCaretLine(context.line);
                      });
                      setSelection(context.selection);
                      /*
                       * Somewhere to go, rather than text to write: a link and
                       * a `((name))` reference offer their move from a chip
                       * beside the caret (`ADR-0289`). A selection owns the
                       * place under the caret instead, and a chip over it would
                       * cover what was just picked out.
                       */
                      const standing =
                        context.selection === null
                          ? caretActionOnLine(
                              context.lineText,
                              context.caret - context.lineFrom,
                              (name) => context.namedBlocks.has(name),
                            )
                          : null;
                      setCaretAction(
                        standing === null
                          ? null
                          : { action: standing, top: context.bottom, left: context.left },
                      );
                      const localFragment = detectSlashFragment(
                        context.lineText,
                        context.caret - context.lineFrom,
                      );
                      const fragment =
                        localFragment === null
                          ? null
                          : {
                              query: localFragment.query,
                              start: context.lineFrom + localFragment.start,
                              end: context.caret,
                            };
                      setSlashMenu(
                        fragment === null
                          ? null
                          : { fragment, top: context.bottom, left: context.left },
                      );
                    }}
                    onMenuKey={(key) => link.onMenuKey(key) || handleSlashKey(key)}
                    /*
                     * Dragging a block onto another note's tab carries it there
                     * (`F-CI-003` US-CI-003.4, `ADR-0111`): the same act the
                     * palette's 「把这一段移到别的文稿…」 performs, said with the
                     * hand instead of with a picker.
                     */
                    noteSlug={slug}
                    onMoveBlockToNote={(note, range, copy) => {
                      void moveBlockTo(note, range, copy);
                    }}
                    ariaLabel="文稿正文"
                  />
                  {/*
                    The picker behind `/图片` (`F-OE-015`, `ADR-0081`). It is not
                    a toolbar button: the command is the door, and this is the
                    file dialog it opens. Emptying the input afterwards is what
                    makes choosing the same picture twice work.
                  */}
                  <input
                    ref={attachmentInputRef}
                    type="file"
                    multiple
                    accept="image/*,audio/*,video/*,application/pdf"
                    aria-label="选择要插入的附件"
                    className="hidden"
                    onChange={(event) => {
                      const files = [...(event.target.files ?? [])];
                      event.target.value = '';
                      // Through the same sentence as a paste or a drop: a file
                      // the picker offered and the rule refused is still a
                      // refusal somebody has to hear (`ADR-0145`).
                      void attachFiles(files);
                    }}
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
                  {/*
                    The two menus cannot be open at once: `[[` and `/[^\s/]*$`
                    never match the same caret. They share the anchor report so
                    both appear under the text that asked for them.
                  */}
                  {showsSlashMenu && (
                    <div
                      className="absolute z-20 w-full max-w-sm"
                      style={{
                        top: slashMenu?.top ?? undefined,
                        left: slashMenu?.left ?? undefined,
                      }}
                    >
                      <SlashMenu
                        commands={slashCommands}
                        activeIndex={slashIndex}
                        onSelect={applySlashCommand}
                        onHover={setSlashIndex}
                      />
                    </div>
                  )}
                  {/*
                    Where the caret stands on something that leads elsewhere
                    (`ADR-0289`). `onMouseDown` is prevented so pressing the
                    chip does not take the caret away from the thing it is
                    about; the two menus and this chip cannot be open together,
                    because a slash fragment or a `[[` picker is a fragment of
                    text the user is still writing.
                  */}
                  {caretAction !== null && !showsSlashMenu && link.menu === null && (
                    <div
                      className="absolute z-20"
                      style={{
                        top: caretAction.top === null ? undefined : caretAction.top + 4,
                        left: caretAction.left ?? undefined,
                      }}
                    >
                      <button
                        type="button"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={followCaretAction}
                        className="inline-flex h-7 items-center gap-1 rounded-control border border-border-subtle bg-bg-subtle px-2.5 text-label font-medium text-text-secondary shadow-overlay transition-colors hover:text-text-primary"
                      >
                        {caretAction.action.kind === 'link' ? (
                          <>
                            <ArrowUpRight size={12} aria-hidden="true" />
                            打开
                          </>
                        ) : (
                          <>
                            <CornerDownRight size={12} aria-hidden="true" />
                            跳到这里
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
            </div>
            {/*
              Said where the gesture happened, rather than as a banner: a file
              the note will not take is about the line the reader just dropped it
              on (`F-CI-002` AC4, the same sentence the inbox uses).
            */}
            {notice !== null && (
              <p role="status" className="mt-1 text-label text-functional-error">
                {notice}
              </p>
            )}
          </>
        )}

        {isEditingWithAgent && (
          <DocumentEditPanel
            edit={agentEdit}
            disabled={!isReady}
            onClose={() => {
              agentEdit.reset();
              setIsEditingWithAgent(false);
            }}
          />
        )}

        {/*
          What points here stays at the foot of the document: an inbound link
          belongs to the whole note, while what the note *quotes* now stands
          beside the line that quotes it (`ADR-0290`).
        */}
        {backlinks !== undefined && backlinks.length > 0 && (
          <ReferenceList title="被引用" items={backlinks} />
        )}

        <MentionList
          items={mentions.data ?? []}
          onOpen={openMention}
          onLink={(mention) => {
            void linkMention(mention);
          }}
        />

        {/*
          What the graph cannot say (`F-IA-005` US1, `ADR-0068`). The sections
          above answer "what points here" and "what names this note"; a note
          written before the idea had a name is in neither, and only a reader can
          find it. Asked of the user's own agent, on demand, and nothing it finds
          is written back.
        */}
        {discoveryLimit > 0 && (
        <section aria-label="相关发现" className="mt-10 border-t border-border-subtle pt-6">
          <h2 className="flex items-center gap-1.5 text-label font-semibold text-text-secondary">
            <Sparkles size={14} />
            相关发现
          </h2>
          {discoveries.length === 0 ? (
            <>
              <button
                type="button"
                disabled={meaning.isSearching || current.trim() === ''}
                onClick={() => {
                  void findRelated();
                }}
                className="mt-2 ml-2 rounded-control bg-bg-ui px-3 py-1.5 text-small text-text-secondary transition-colors hover:text-text-primary disabled:opacity-60"
              >
                {meaning.isSearching ? '正在找…' : '让 agent 找一找'}
              </button>
            </>
          ) : (
            <>
              <p className="mt-1 px-2 text-label text-text-disabled">
                按意思找到 {discoveries.length} 条
                {meaning.agent === null || meaning.agent === ''
                  ? ''
                  : ` · 由 ${meaning.agent} 判断`}
                {meaning.readCount > 0 && ` · 读过工作区里的 ${meaning.readCount} 篇`}
                {/*
                  A remembered answer is dated (`ADR-0170`): the list outlives
                  the page now, so "these are about the same thing" said a month
                  ago is a different claim from the same sentence said today.
                */}
                {meaning.at === null
                  ? ''
                  : ` · ${formatJournalDay(toLocalDay(new Date(meaning.at)))} 记下的`}
              </p>
              {/*
                A list that is already there must not be a list you cannot
                refresh: the answer is kept, so the way to disagree with it is
                another question.
              */}
              <button
                type="button"
                disabled={meaning.isSearching || current.trim() === ''}
                onClick={() => {
                  void findRelated();
                }}
                className="mt-1 ml-2 rounded-control bg-bg-ui px-3 py-1 text-label text-text-secondary transition-colors hover:text-text-primary disabled:opacity-60"
              >
                {meaning.isSearching ? '正在找…' : '再找一次'}
              </button>
              <ul className={`mt-4 ${PAGE_LEDGER_CLASS}`}>
                {discoveries.map((row) => (
                  <li key={row.key} className={`${PAGE_LEDGER_ROW_CLASS} py-3`}>
                    {row.reason !== '' && (
                      <p className="mb-1 px-2 text-label text-text-secondary">{row.reason}</p>
                    )}
                    <div className="flex items-start gap-1">
                      <button
                        type="button"
                        onClick={() => openRelated(row.key)}
                        className="block min-w-0 flex-1 rounded-control px-1 py-1 text-left transition-colors hover:bg-bg-ui-hover"
                      >
                        <span className="block truncate text-small text-text-primary">
                          {row.title}
                        </span>
                        {row.snippet !== '' && (
                          <span className="mt-0.5 block truncate text-label text-text-disabled">
                            {row.snippet}
                          </span>
                        )}
                      </button>
                      <RejectSuggestionButton
                        surface="discovery"
                        target={slug}
                        subject={row.key}
                        label={row.title}
                        feedback={feedback}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
          <RejectedNotice surface="discovery" feedback={feedback} />
        </section>
        )}

        {/*
          What this author has done before (`F-IA-005` US4). The section above
          answers "what is about the same thing"; this one answers "what did I
          already live through that this new piece of work is walking into",
          and it is the only one of the three that can put the reference into the
          note — which is why it is drawn while *writing*: starting something is
          the moment the old note matters, and the citation it writes goes into
          the document the user has open.
        */}
        <OldKnowledgeSection
          old={old}
          onCite={citeOldKnowledge}
          cited={citedOld}
          feedback={feedback}
          target={slug}
        />

        {/*
          What the note is missing, judged against the user's own other writing
          on the same subject (`F-IA-005` US3). It draws itself only when the
          comparison found something, so most notes never see it.
        */}
        <ContentGapsSection
          gaps={contentGaps}
          onAddSection={addGapSection}
          onAddTask={addGapTask}
          written={writtenGaps}
          feedback={feedback}
          target={slug}
        />

      {hasReferences && (
        <MaterialSheet
          open={isMaterialOpen}
          onClose={() => setIsMaterialOpen(false)}
          references={materials}
          text={currentSource}
          lineCount={lineCount}
          activeLine={caretLine}
          stale={isDirty}
          onReveal={revealReference}
        />
      )}

      {/*
        The same picker the quick switcher uses, asked a different question: two
        pickers would be two sets of ranking rules (`F-CI-003` US3.4).
      */}
      <QuickSwitcher
        open={picker !== null}
        title={picker === 'side' ? '右栏打开哪篇文稿' : '移到哪篇文稿'}
        targets={moveTargets}
        loading={false}
        onOpen={(target) => {
          if (picker === 'side') {
            setPicker(null);
            setSideSlug(target.slug);
            return;
          }
          void moveBlockTo(target.slug, null);
        }}
        onClose={() => setPicker(null)}
      />

      <NoteHistoryDialog
        open={isShowingHistory}
        snapshots={versions.snapshots}
        current={current}
        onRestore={(text) => {
          /*
           * Through the ordinary write: a version put back by mistake is one
           * Cmd+Z away, exactly like a version put back by typing (`F-OE-016`).
           */
          setSource(null);
          void save(sourceWithBody(text)).then(() => {
            refresh();
            setIsShowingHistory(false);
          });
        }}
        /*
         * A milestone is a version of what is on disk **now** (`US-OE-012.1`),
         * so a draft still being typed is written first: naming a version and
         * then watching it differ from the screen would be a puzzle, not a
         * record.
         */
        onCreate={async (mark) => {
          if (draft !== null && draft.slug === slug) {
            await save(currentSource);
          }
          const saved = await saveNamedVersion(storage, notePath(slug), mark);
          versions.refresh();
          return saved;
        }}
        onClose={() => setIsShowingHistory(false)}
      />

      <ExportPreviewDialog
        open={isPreviewingExport}
        doc={exportDoc}
        layout={settings.exportLayout ?? DEFAULT_EXPORT_LAYOUT}
        themes={contributedThemesOf(plugins)}
        onClose={() => setIsPreviewingExport(false)}
      />

      <ExportSectionDialog
        open={isPickingSection}
        onClose={() => setIsPickingSection(false)}
        body={current}
        onExport={(subtree, format) => {
          exportDocument(sectionDocument(subtree), format);
        }}
      />

      {/*
        Sharing is not a mode of the page: it is one act, so it is a dialog that
        says what the address means and can take it back (`F-OI-004`).
      */}
      <ShareNoteDialog
        open={isSharing}
        slug={slug}
        title={currentTitle}
        onClose={() => setIsSharing(false)}
      />
    </DocumentSurface>
  );
};

export default NotePage;
