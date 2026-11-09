import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useDebounceFn, useInterval, useMemoizedFn, useRequest } from 'ahooks';
import {
  ArrowDown,
  ChevronDown,
  ChevronRight,
  ListChecks,
  ListTodo,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { DEFAULT_EXPORT_LAYOUT } from '@orgdown/orgdown-export';
import { contributedThemesOf } from '@/features/journal-export/model/contributed-themes';
import { usePluginStore } from '@/features/plugins/store/plugin-store';
import { useWorkspace } from '@/app/providers/workspace-context';
import { DEFAULT_EDITOR_MODE } from '@/shared/lib/settings/editor-mode';
import {
  useJournalRepository,
  useNoteRepository,
  useWorkspaceRevision,
} from '@/app/providers/use-workspace-repositories';
import type {
  CaptureContext,
  JournalEntryRef,
} from '@/entities/journal-entry/api/journal-repository';
import type { DocumentMatch } from '@orgdown/orgdown-index';
import { useJournalExport } from '@/features/journal-export/use-journal-export';
import ExportMenu from '@/features/journal-export/components/ExportMenu';
import type {
  ExportBundle,
  ExportedNote,
} from '@/features/journal-export/model/export-bundle';
import { useAiAssist } from '@/features/ai-assist/use-ai-assist';
import { useEntryConversation } from '@/features/ai-assist/use-entry-conversation';
import { removeConversation } from '@/features/ai-assist/model/conversation-store';
import { polishEntryPrompt } from '@/ai/prompts/polish-entry-prompt';
import { suggestTagsPrompt } from '@/ai/prompts/suggest-tags-prompt';
import {
  readStoredSuggestions,
  writeStoredSuggestions,
  type StoredSuggestion,
} from '@/features/ai-assist/model/suggestion-store';
import { parseSuggestedTags } from '@/features/ai-assist/model/parse-suggested-tags';
import { useJournalSearch } from '@/features/journal-search/use-journal-search';
import TagSuggestions from '@/features/journal-search/components/TagSuggestions';
import SearchSuggestions from '@/features/journal-search/components/SearchSuggestions';
import { useQuerySuggestions } from '@/features/journal-search/hooks/use-query-suggestions';
import {
  groupEntries,
  summariseDay,
} from '@/features/journal-outline/model/group-entries-by-day';
import { onThisDay } from '@/features/review/model/on-this-day';
import { taskCandidates } from '@/features/review/model/review-tasks';
import ReviewTasksDialog from '@/features/review/components/ReviewTasksDialog';
import { useCommand } from '@/features/commands';
import { useDeclareChatContext } from '@/features/universal-chat/model/declared-context';
import type { ChatContextItem } from '@/features/universal-chat/model/context';
import { useOptionalChatPanel } from '@/features/universal-chat/store/chat-panel-context';
import { MAX_ANSWER_SOURCES } from '@/ai/prompts/workspace-answer-prompt';
import OverflowMenu from '@/shared/components/OverflowMenu';
import UnreadableFilesNotice from '@/shared/components/UnreadableFilesNotice';
import { useWorkspaceAnswer } from '@/features/ai-search/hooks/use-workspace-answer';
import { useResultRanking } from '@/features/ai-search/hooks/use-result-ranking';
import { useQueryFromSentence } from '@/features/ai-search/hooks/use-query-from-sentence';
import { useMeaningSearch } from '@/features/ai-search/hooks/use-meaning-search';
import { useEntryConsolidation } from '@/features/ai-assist/use-entry-consolidation';
import ConsolidateDialog from '@/features/ai-assist/components/ConsolidateDialog';
import WorkspaceAnswerCard from '@/features/ai-search/components/WorkspaceAnswerCard';
import AppendToNoteDialog from '@/features/ai-search/components/AppendToNoteDialog';
import { answerNoteOf, answerSectionOf } from '@/features/ai-search/model/answer-note';
import SaveQueryDialog from '@/features/journal-search/components/SaveQueryDialog';
import {
  findSavedQuery,
  upsertSavedQuery,
} from '@/features/journal-search/model/saved-queries';
import type {
  SavedQueryGroup,
  SavedQuerySort,
} from '@/shared/lib/settings/workspace-settings';
import QuickCaptureDialog from '@/features/quick-capture/components/QuickCaptureDialog';
import SaveTemplateDialog from '@/features/templates/components/SaveTemplateDialog';
import { saveTemplate } from '@/features/templates/model/templates';
import { useQuickCapture } from '@/features/quick-capture/hooks/use-quick-capture';
import { useCaptureRules } from '@/features/tag-rules/hooks/use-capture-rules';
import type { AppliedRules } from '@/features/tag-rules/model/tag-rules';
import {
  clipboardSeed,
  captureFromSelection,
  type CaptureOrigin,
} from '@/features/quick-capture/model/capture-seed';
import { readClipboardText } from '@/shared/lib/clipboard/read-clipboard-text';
import { useAttachmentRepository } from '@/app/providers/use-workspace-repositories';
import { useFileDrop } from '@/features/drag-and-drop/hooks/use-file-drop';
import {
  refusalFor,
  refusalSentence,
  type AttachmentRefusal,
} from '@/features/attachment-paste/model/storable-attachment';
import { extensionForFile } from '@/entities/attachment/model/extension-for-file';
import {
  formatEntryStamp,
  formatJournalDay,
  formatJournalMonth,
  toLocalDay,
} from '@/shared/lib/date/format-captured-at';
import {
  attachmentLink,
  documentId,
  extractTagTokens,
  journalReference,
  noteReference,
  parseReference,
  resolveJournalBucket,
} from '@orgdown/orgdown-core';
import { findFirstUrl } from '@/shared/lib/text/find-first-url';
import { useOpenLink } from '@/shared/lib/org/use-open-link';
import {
  sortEntryResults,
  sortNoteResults,
} from '@/features/journal-search/model/view-order';
import JournalBlock from '@/widgets/journal-stream/JournalBlock';
import { flushJournalEntries } from '@/widgets/journal-stream/model/entry-flush';
import PromoteDialog, {
  type PromotionTarget,
} from '@/features/promotion/components/PromoteDialog';
import CaptureNextStep from '@/features/promotion/components/CaptureNextStep';
import { promotionTitle } from '@/features/promotion/model/promotion';
import { promote } from '@/features/promotion/model/promotion-writes';
import { useMyDay } from '@/features/task-views/store/my-day-context';
import JournalComposer from '@/widgets/journal-stream/JournalComposer';
import { scrollportOf } from '@/shared/lib/dom/scrollport';
import {
  PAGE_ACTION_CLASS as TOPBAR_ACTION_CLASS,
  PAGE_ICON_ACTION_CLASS as TOPBAR_ICON_ACTION_CLASS,
  PAGE_LEDGER_CLASS,
  PAGE_LEDGER_ROW_CLASS,
  PAGE_NOTICE_CLASS,
  PAGE_PANEL_CLASS,
  PageIdentity,
  PageShell,
  PageToolbar,
  PageWithMargin,
} from '@/shared/components/layouts/PageFrame';
import { ACTIVE_PILL_CLASS } from '@/shared/components/ui/surface';
import { startOfWeek } from '@/shared/lib/date/day-arithmetic';
import { useOpenDocuments } from '@/features/open-documents';
import { ENTRY_ID_ATTRIBUTE } from '@/features/quick-capture/model/capture-seed';
import JournalContextRail from '@/widgets/journal-stream/JournalContextRail';
import {
  countRecordFilters,
  matchesRecordFilter,
  RECORD_FILTERS,
  type RecordFilter,
} from '@/widgets/journal-stream/record-filter';
import { isImeComposing } from '@/shared/lib/dom/ime';

/**
 * The local day a record belongs to.
 *
 * Read the way the stream groups it: an entry that wrote no day of its own
 * belongs to the bucket that holds it, so a count and a day heading cannot
 * disagree about where a record is.
 *
 * @param ref - Entry and the bucket it lives in.
 * @returns `YYYY-MM-DD`, or the bucket's own id.
 */
const entryDay = (ref: JournalEntryRef): string =>
  ref.entry.day === '' ? ref.bucket.id : ref.entry.day;

/** Buckets read for the first paint. */
const INITIAL_BUCKETS = 4;

/** Buckets appended when the user scrolls past the end of what is loaded. */
const BUCKET_BATCH = 4;

/** How many recently written lines the capture box shows (`ADR-0286`). */
const RECENT_CAPTURE_LIMIT = 3;

/**
 * The one end the journal reads to (`ADR-0272`).
 *
 * The stream used to open at either end, and this key told the placement
 * effect which one it had already arranged. The choice is gone; the key stays
 * so that "already placed" is still a fact the effect can check.
 */
const LIVE_END = 'bottom';

/** How close to the composer still counts as standing at the live end. */
const LIVE_END_DISTANCE = 120;

/** The direction the reader last asked the stream to move. */
type ReaderDirection = 'away-from-live-end' | 'toward-live-end';

/**
 * The keys that scroll a page rather than type into it.
 *
 * They are how the reader says they are moving, for a keyboard with no wheel;
 * a key pressed inside a field is that field's and is not counted.
 */
const SCROLLING_KEYS: ReadonlySet<string> = new Set([
  'PageUp',
  'PageDown',
  'Home',
  'End',
  ' ',
  'Spacebar',
]);

/**
 * A one-line explanation of something the user can act on.
 *
 * Both notices on this page — the agent failing and a print window being
 * blocked — are the same shape, so they are rendered by the same code.
 *
 * @param props - Component props.
 * @returns The rendered notice.
 */
const PageNotice = ({
  message,
  onDismiss,
}: {
  readonly message: string;
  readonly onDismiss: () => void;
}) => (
  <div
    role="status"
    className={`${PAGE_NOTICE_CLASS} mb-6 flex items-start justify-between gap-3`}
  >
    <span>{message}</span>
    <button
      type="button"
      onClick={onDismiss}
      className="shrink-0 text-text-secondary hover:text-text-primary"
    >
      知道了
    </button>
  </div>
);

/**
 * What an agent is shown of one entry when ranking search results.
 *
 * Longer than a search snippet, shorter than a document: enough to tell whether
 * the entry is *about* the query rather than merely mentioning it.
 *
 * @param content - Entry text.
 * @returns One line, capped.
 */
const snippetOf = (content: string): string => {
  const text = content.replace(/\s+/g, ' ').trim();
  return text.length <= 400 ? text : `${text.slice(0, 400)}…`;
};

/**
 * The journal page.
 *
 * This file is composition only. Each responsibility lives in its own slice:
 * capture in `features/quick-capture` and `widgets/journal-stream`, search in
 * `features/journal-search`, output in `features/journal-export`, configuration
 * in `features/journal-settings`, and storage in the workspace provider. See
 * `docs/architecture/module-map.md` for how the rest of the product is laid out.
 *
 * @returns The rendered page.
 */
const JournalPage = () => {
  const { storage, status, settings, updateSettings } = useWorkspace();
  const navigate = useNavigate();
  /** Today's list, so a promotion can put something on it (`F-TPM-001`). */
  const myDay = useMyDay();

  /*
   * The workspace starts on an in-memory carrier while it probes for a real
   * one, so reads before it settles return nothing and writes would land
   * somewhere that is about to be discarded. Nothing is shown or accepted until
   * the carrier is final.
   */
  const isReady = status !== 'resolving';

  const repository = useJournalRepository();
  const noteRepository = useNoteRepository();
  const attachments = useAttachmentRepository();
  /**
   * The workspace's tagging rules (`F-IA-002` US-IA-002.4), which run on what is
   * captured and never over what is already written.
   */
  const captureRules = useCaptureRules();
  /**
   * What a rule did to an entry, by id.
   *
   * Session state on purpose: it is an explanation of a moment ("this appeared
   * while you were typing"), not a fact about the file, and the file says what
   * it says either way. Reloading the window does not lose the tag — only the
   * sentence about where it came from.
   */
  const [ruleNotes, setRuleNotes] = useState<ReadonlyMap<string, AppliedRules>>(new Map());

  const [visibleBuckets, setVisibleBuckets] = useState(INITIAL_BUCKETS);
  /** Whether the "keep this query" dialog is open (`F-OE-014` US14.9). */
  const [isSavingView, setIsSavingView] = useState(false);
  /**
   * Whether the journal is picking entries rather than being read
   * (`F-IA-007`): several of them become one note.
   */
  const [isSelecting, setIsSelecting] = useState(false);
  /** Entries the user has chosen, by id. */
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set());
  /** Whether the consolidation dialog is open. */
  const [isConsolidating, setIsConsolidating] = useState(false);
  /**
   * Documents the last relevance pass reached through the user's own edges
   * (`F-IA-003`), or `null` when it did not look beyond the hits.
   */
  const [nearby, setNearby] = useState<{
    readonly entries: readonly JournalEntryRef[];
    readonly notes: readonly DocumentMatch[];
  } | null>(null);
  /**
   * The entry whose text is being kept as a template, or `null`.
   *
   * The content travels with the request rather than being looked up again when
   * the dialog is submitted: the user chose *this* text, and re-reading the file
   * could keep something else if it changed in between.
   */
  const [templateDraft, setTemplateDraft] = useState<string | null>(null);
  /** Whether the "add this answer to a note" picker is open (`F-IA-003`). */
  const [isAppending, setIsAppending] = useState(false);
  /**
   * Something the user should know and can act on: a blocked print window, a
   * link whose target is gone.
   */
  const [notice, setNotice] = useState<string | null>(null);
  /** Entry opened from a link, highlighted until the user looks away. */
  const [highlightedEntryId, setHighlightedEntryId] = useState<string | null>(null);
  /** Bumped when the toolbar asks for the caret, so the composer reacts. */
  const [composerFocusSignal, setComposerFocusSignal] = useState(0);
  /**
   * Days the user has folded shut. Ephemeral on purpose: like the undo history,
   * it is a way of looking at the journal, not something about it (ADR-0002).
   */
  const [foldedDays, setFoldedDays] = useState<ReadonlySet<string>>(new Set());

  /*
   * The revision is what makes an edit made elsewhere visible (`F-DP-005`): a
   * write from this page refreshes it by hand, but a file changed by another
   * program has no such call to make — only the counter moves.
   */
  const revision = useWorkspaceRevision();

  const journal = useRequest(
    async () => {
      if (!isReady) {
        return undefined;
      }
      const buckets = await repository.listBuckets();
      const entries = await repository.readEntries(buckets.slice(0, visibleBuckets));
      // A file in `journal/` this view cannot read is named rather than ignored
      // (`ADR-0188`).
      const unreadable = await repository.unreadableFiles();
      // One snapshot backs all of these, so the journal is read once per change.
      const backlinks = await repository.backlinkCounts();
      const tags = await repository.tags();
      const related = await repository.related();
      return { buckets, entries, backlinks, tags, related, unreadable };
    },
    { refreshDeps: [repository, visibleBuckets, isReady, revision] },
  );

  /*
   * The document the window still has in front (`ADR-0283`). It is what the
   * margin offers to return to, and it costs one note read — only when the
   * window has a note open at all.
   */
  const documents = useOpenDocuments();
  const continueSlug = documents?.active ?? null;
  /** The one continue card the reader has put away in this visit. */
  const [dismissedContinue, setDismissedContinue] = useState<string | null>(null);
  const { data: continuedNote } = useRequest(
    async () => (continueSlug === null ? null : noteRepository.read(continueSlug)),
    { refreshDeps: [continueSlug, noteRepository, revision] },
  );
  const continued =
    continuedNote == null || dismissedContinue === continueSlug
      ? null
      : { slug: continuedNote.slug, title: continuedNote.title };

  /** The themes the workspace's plugins contribute (`ADR-0160`). */
  const { plugins } = usePluginStore();
  const search = useJournalSearch(repository, isReady);
  const exporter = useJournalExport(
    storage,
    settings.exportLayout ?? DEFAULT_EXPORT_LAYOUT,
    {
      // A book carries the pictures its entries link to (`ADR-0086`).
      attachments,
      // And an HTML export renders in a theme a plugin contributed (`ADR-0160`).
      themes: contributedThemesOf(plugins),
    },
  );
  const ai = useAiAssist();
  /** Answers a question from the search results, through the local agent. */
  const answer = useWorkspaceAnswer(ai.run);

  /**
   * What a review left to do (`F-LR-003` US3.3).
   *
   * Read from the answer, not decided by it: only the two sections about work
   * qualify, and the lines are offered rather than written, because the agent's
   * wording is a suggestion the user finishes.
   */
  const reviewTasks = useMemo(
    () => taskCandidates(answer.answer?.text ?? ''),
    [answer.answer],
  );
  const [isMakingTasks, setIsMakingTasks] = useState(false);

  /**
   * Writes the chosen lines into today's record as tasks.
   *
   * One entry each, so each is a task of its own rather than a step of another;
   * `- [ ]` is what makes the task list see them (`ADR-0002`: the files are the
   * only place a task lives, so there is nothing else to keep in step).
   *
   * @param lines - What the user chose to act on.
   */
  const createReviewTasks = useMemoizedFn(async (lines: readonly string[]) => {
    for (const line of lines) {
      await repository.capture(`- [ ] ${line}`);
    }
    setIsMakingTasks(false);
    reload();
    setNotice(`已把 ${lines.length} 件写进今天的记录。`);
  });
  /** The relevance order of the current search, or none (`F-IA-003`). */
  const ranking = useResultRanking({ run: ai.run });

  /**
   * What no word matched, answered by meaning (`F-IA-003`).
   *
   * The scan finds documents that spell what was asked; this is for the query
   * that spelled nothing — a note about the same thing in other words is exactly
   * what a second brain is for, and exactly what a substring cannot find.
   */
  const meaning = useMeaningSearch({ run: ai.run });

  /**
   * A sentence turned into this application's own filters (`F-IA-003` AC2).
   *
   * The reader does not know the filter grammar and should not have to: the
   * agent writes it, the surface shows what it wrote, and the reader presses a
   * button. Nothing runs from the answer alone.
   */
  const translate = useQueryFromSentence({ run: ai.run });

  /**
   * Hands the workspace index to the agent and asks what is about the query.
   *
   * Read, never written: this finds documents, and the user is the one who
   * writes (`ADR-0036`).
   */
  /**
   * Whether asking is worth offering at all.
   *
   * A query that is one character long, or a workspace nobody has written in,
   * would spend a model call to answer "nothing" — and the honest place for this
   * button is *after* the scan has failed, never instead of it.
   */
  const canAskForMeaning = search.query.trim().length >= 2;

  /**
   * Opens a document a search found, by the key the graph uses.
   *
   * The same two destinations the rest of the search uses: a note is a route,
   * and an entry is a place in the waterfall which only this page can find.
   *
   * @param key - `note:<slug>` or `journal:<id>`.
   */
  const openSearchResult = useMemoizedFn((key: string) => {
    const [kind, ...rest] = key.split(':');
    const id = rest.join(':');
    if (kind === 'note') {
      navigate(`/notes/${id}`);
      return;
    }
    if (kind === 'journal') {
      search.setQuery(id);
    }
  });

  const findMeaning = useMemoizedFn(async () => {
    /*
     * The question travels with the request (`ADR-0176`): what matters in a big
     * workspace is the part that mentions it, not the last two hundred things
     * somebody wrote.
     */
    const index = await repository.indexDocuments({ about: search.query });
    meaning.find(search.query, index.map((entry) => ({
      key: documentId(entry.kind, entry.id),
      title: entry.title,
      snippet: entry.snippet,
    })));
  });

  /**
   * Orders the hits by relevance, looking one hop beyond them.
   *
   * The hits are what spells the query; the neighbourhood is what the user's own
   * tags and links connect to them. Both go to the agent, because "which of
   * these is about it" is a question a substring cannot answer — and a note that
   * says the same thing in different words is exactly what a second brain is
   * for.
   *
   * @param query - What was searched for.
   */
  const rankResults = useMemoizedFn(async (query: string) => {
    const seeds = [
      ...search.noteResults.map((note) => ({ kind: 'note' as const, id: note.id })),
      ...search.results.map((ref) => ({ kind: 'journal' as const, id: ref.entry.id })),
    ];
    const reached = await repository.neighbourhood(seeds);
    setNearby(reached);

    ranking.rank(query, [
      ...search.noteResults.map((note) => ({
        key: documentId('note', note.id),
        title: note.title,
        snippet: note.snippet,
      })),
      ...search.results.map((ref) => ({
        key: documentId('journal', ref.entry.id),
        title: ref.entry.content.split('\n')[0] ?? '',
        // The whole entry, capped: judging relevance needs more than the line
        // that happened to match, and a long entry must not flood the prompt.
        snippet: snippetOf(ref.entry.content),
      })),
      ...reached.notes.map((note) => ({
        key: documentId('note', note.id),
        title: note.title,
        snippet: note.snippet,
      })),
      ...reached.entries.map((ref) => ({
        key: documentId('journal', ref.entry.id),
        title: ref.entry.content.split('\n')[0] ?? '',
        snippet: snippetOf(ref.entry.content),
      })),
    ]);
  });
  /*
   * A ranking belongs to the query it was made for. Keeping it while the query
   * changes would show an order for a question nobody is asking, with rows whose
   * documents are no longer in the results.
   */
  const clearRanking = ranking.clear;
  const clearMeaning = meaning.clear;
  useEffect(() => {
    clearRanking();
    clearMeaning();
    setNearby(null);
  }, [search.query, search.isOpen, clearRanking, clearMeaning]);
  const canAsk =
    search.query.trim() !== '' &&
    (search.results.length > 0 || search.noteResults.length > 0) &&
    !answer.isAsking;

  /**
   * Opens the search from a link elsewhere in the workspace, e.g. the backlinks
   * listed on a note. The query is consumed rather than kept in the address, so
   * closing the search does not bring it back on the next render.
   */
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedQuery = searchParams.get('q') ?? '';
  const requestedSearch = searchParams.get('search') === '1';
  const requestedEntry = searchParams.get('entry') ?? '';
  /**
   * A review asked for by the address (`F-LR-003`).
   *
   * The nudge can appear on any page — it is drawn by the shell — so it leads
   * here with `?review=week` rather than reaching across pages to open a dialog.
   * The address says what is being looked at, which is this page's own rule.
   */
  const requestedReview = searchParams.get('review') ?? '';
  /** A rail action that arrives ready to write rather than merely on the page. */
  const requestedCompose = searchParams.get('compose') ?? '';

  const openSearchWith = useMemoizedFn((next: string) => {
    search.open();
    search.setQuery(next);
  });

  /*
   * An answer belongs to the question that produced it, so a new query clears
   * it. The dependency is the stable `clear`, not the state object: that object
   * is new on every render, and depending on it would wipe the answer the
   * moment it arrived.
   */
  const clearAnswer = answer.clear;
  useEffect(() => {
    clearAnswer();
  }, [search.query, clearAnswer]);

  /**
   * Answers a question from what the search found (`F-IA-003`).
   *
   * The material is read here rather than fetched again inside the hook,
   * because the page is the only place that knows which results are on screen —
   * and what was sent is what the answer card lists as its sources.
   */
  const askWorkspace = useMemoizedFn(async () => {
    const question = search.query.trim();
    if (question === '') {
      return;
    }

    const notes = await Promise.all(
      search.noteResults.map(async (note) => {
        const full = await noteRepository.read(note.id);
        return {
          reference: noteReference(note.id),
          label: note.title,
          day: '',
          text: full?.body ?? note.snippet,
        };
      }),
    );
    const entries = search.results.map((ref) => ({
      reference: journalReference(ref.entry.id),
      label: ref.entry.content.split('\n')[0] ?? '',
      day: ref.entry.day,
      text: ref.entry.content,
    }));

    await answer.ask(question, [...notes, ...entries]);
  });

  /**
   * Reviews a period (`F-IA-003`).
   *
   * Every bucket is read rather than the ones on screen: a review is about the
   * period, and the stream may not have loaded all of it. The day filter is the
   * period's own start — today is one day, and a week starts on the Monday the
   * journal itself uses.
   */
  /**
   * Every entry the workspace has, in the shape a review reads.
   *
   * Read from the files rather than from the loaded stream: a review is about a
   * period, and the stream may not have loaded all of it — and "on this day"
   * reaches back years, which no loaded page holds.
   */
  const readAllEntries = useMemoizedFn(async () => {
    const buckets = await repository.listBuckets();
    const refs = await repository.readEntries(buckets);
    return refs.map((ref) => ({
      reference: journalReference(ref.entry.id),
      day: ref.entry.day === '' ? ref.bucket.id : ref.entry.day,
      text: ref.entry.content,
    }));
  });

  /**
   * What sits next to this material without being part of it (`F-LR-003` US3.5).
   *
   * The neighbours come from the user's own tags and links (`repository.
   * neighbourhood`, the same call the search's ranking uses), and anything
   * already in the period is dropped: a document offered as "not in this
   * stretch of time" has to really not be in it.
   *
   * @param entries - The period's entries, which are what the search starts from.
   * @returns Documents to offer, in the repository's order.
   */
  const neighboursOf = useMemoizedFn(async (entries: readonly { readonly reference: string; readonly day: string }[]) => {
    const seeds = entries.flatMap((entry) => {
      const parsed = parseReference(entry.reference);
      return parsed === null ? [] : [{ kind: parsed.kind, id: parsed.id }];
    });
    if (seeds.length === 0) {
      return [];
    }

    const reached = await repository.neighbourhood(seeds);
    const shown = new Set(entries.map((entry) => entry.reference));
    const toEntry = (reference: string, day: string, text: string) => ({ reference, day, text });

    return [
      ...reached.entries.map((ref) =>
        toEntry(
          journalReference(ref.entry.id),
          ref.entry.day === '' ? ref.bucket.id : ref.entry.day,
          ref.entry.content,
        ),
      ),
      /*
       * A note has no day of its own: it is offered as what it is, and the
       * prompt says so rather than inventing a date for it.
       */
      ...reached.notes.map((note) => toEntry(noteReference(note.id), '', note.snippet)),
    ].filter((entry) => !shown.has(entry.reference));
  });

  /**
   * Reviews what one finished task left behind (`F-LR-003` US3.2).
   *
   * The material is the document the task lives in — the entry that holds the
   * checkbox, or the note that holds the headline — and whatever is connected to
   * it comes along as related material (`US3.5`). That is the honest reading of
   * "the notes, discussions and outcomes associated with it": they are the
   * documents the user's own tags and links put next to this one.
   *
   * @param kind - Where the task lives.
   * @param id - Entry identifier, or note slug.
   */
  const reviewTask = useMemoizedFn(async (kind: 'journal' | 'note', id: string) => {
    if (kind === 'note') {
      const note = await noteRepository.read(id);
      if (note === null) {
        setNotice('这篇文稿不见了。');
        return;
      }
      const material = [{ reference: noteReference(id), day: '', text: note.body }];
      await answer.review('这件事', material, await neighboursOf(material));
      return;
    }

    const found = (await readAllEntries()).find(
      (entry) => parseReference(entry.reference)?.id === id,
    );
    if (found === undefined) {
      setNotice('这条记录不见了。');
      return;
    }
    await answer.review('这件事', [found], await neighboursOf([found]));
  });

  const reviewPeriod = useMemoizedFn(async (period: string, sinceDay: string) => {
    const entries = (await readAllEntries()).filter((entry) => entry.day >= sinceDay);
    await answer.review(period, entries, await neighboursOf(entries));
  });

  /**
   * Reviews this date in earlier years (`F-LR-003` US3.4).
   *
   * The date is the only thing these entries share, and that is what makes the
   * comparison worth asking for: nobody thinks to look up what they were doing
   * on this day last year, and every entry already knows its day.
   */
  const reviewOnThisDay = useMemoizedFn(async () => {
    const found = onThisDay(await readAllEntries(), todayDay);
    if (found.length === 0) {
      // Nothing to send, so nothing is sent: an agent asked about an empty list
      // would answer about nothing at the cost of a request.
      setNotice('往年的今天还没有记录。');
      return;
    }
    await answer.review('往年的今天', found);
  });

  /**
   * Writes an answer into the workspace as a note (`F-IA-003`).
   *
   * The note keeps the answer and links to the documents it was based on, so
   * what was found today is still connected tomorrow. The user asked for it —
   * an answer never lands in the notes on its own.
   */
  const saveAnswer = useMemoizedFn(async () => {
    const current = answer.turns;
    if (current.length === 0) {
      return;
    }

    const note = await noteRepository.create(answerNoteOf(current));
    answer.clear();
    navigate(`/notes/${note.slug}`);
  });

  /**
   * Adds the answer to a note the user picked (`F-IA-003`).
   *
   * The same exchange as "存成文稿" writes, as a section instead of a file: the
   * note is where the subject lives, and the answer belongs to it.
   */
  const appendAnswer = useMemoizedFn(async (slug: string, title: string) => {
    const section = answerSectionOf(answer.turns);
    setIsAppending(false);
    if (section === '' || !(await noteRepository.append(slug, section))) {
      return;
    }

    setNotice(`已把这${answer.turns.length > 1 ? '段对话' : '条回答'}追加到《${title}》。`);
  });

  useEffect(() => {
    if (requestedQuery === '') {
      return;
    }
    openSearchWith(requestedQuery);
    setSearchParams({}, { replace: true });
  }, [requestedQuery, openSearchWith, setSearchParams]);

  useEffect(() => {
    if (!requestedSearch) {
      return;
    }
    openSearchWith('');
    const next = new URLSearchParams(searchParams);
    next.delete('search');
    setSearchParams(next, { replace: true });
  }, [openSearchWith, requestedSearch, searchParams, setSearchParams]);

  /*
   * `?compose=1` is a one-shot request, not part of the page's state. The
   * composer is already visible, so the action focuses it and then removes the
   * marker: a refresh should show the timeline, not steal focus again.
   */
  useEffect(() => {
    if (requestedCompose !== '1') {
      return;
    }
    setComposerFocusSignal((token) => token + 1);
    const next = new URLSearchParams(searchParams);
    next.delete('compose');
    setSearchParams(next, { replace: true });
  }, [requestedCompose, searchParams, setSearchParams]);

  /**
   * Opens one entry by its identifier (`F-OE-009`).
   *
   * A reference addresses an entry by id, which says nothing about where it is
   * in the waterfall — so every bucket is read to find it, and the page then
   * grows to include the one it lives in. The highlight is what turns "the
   * entry is somewhere on this page" into "here it is".
   */
  useEffect(() => {
    if (requestedEntry === '') {
      return;
    }

    let cancelled = false;
    void (async () => {
      const buckets = await repository.listBuckets();
      const refs = await repository.readEntries(buckets);
      if (cancelled) {
        return;
      }

      setSearchParams({}, { replace: true });
      const found = refs.find((ref) => ref.entry.id === requestedEntry);
      if (found === undefined) {
        setNotice('这条记录已经不在了。');
        return;
      }

      setVisibleBuckets(buckets.length);
      setHighlightedEntryId(requestedEntry);
    })();

    return () => {
      cancelled = true;
    };
  }, [requestedEntry, repository, setSearchParams]);

  /* The highlight is a pointer, not a state worth keeping. */
  useEffect(() => {
    if (highlightedEntryId === null) {
      return;
    }
    const timer = window.setTimeout(() => setHighlightedEntryId(null), 2600);
    return () => window.clearTimeout(timer);
  }, [highlightedEntryId]);

  /*
   * `useMemoizedFn` keeps these handlers stable while still calling the latest
   * closure, which matters because the request objects change identity on every
   * render and would otherwise churn through every child's props.
   */
  const reload = useMemoizedFn(() => {
    void journal.refresh();
    search.refresh();
  });

  /** Reads back the entry a capture just wrote, so the hand-off can act on it. */
  const readEntryRef = useMemoizedFn(
    async (id: string, path: string): Promise<JournalEntryRef | null> => {
      const buckets = await repository.listBuckets();
      const bucket = buckets.find((candidate) => candidate.path === path);
      if (bucket === undefined) {
        return null;
      }
      const refs = await repository.readEntries([bucket]);
      return refs.find((ref) => ref.entry.id === id) ?? null;
    },
  );

  const captureContent = useMemoizedFn(
    async (content: string, context: CaptureContext = {}) => {
      /*
       * The capture reads the journal again to show what landed. An entry that
       * is still being written must reach the file first, or the snapshot it
       * reads is one keystroke behind what the writer sees (`ADR-0291`).
       */
      await flushJournalEntries();
      // The URL is inferred from the text; everything else is what the caller
      // knew about the moment the capture was made.
      const written = await repository.capture(content, {
        sourceUrl: findFirstUrl(content),
        ...context,
      });
      if (written === null) {
        return;
      }

      /*
       * The workspace's rules run on what just landed (`F-IA-002` US-IA-002.4).
       * The entry is written first and stays written whatever happens here: a
       * rule is extra, and a capture must never look broken because a query
       * could not be asked.
       */
      try {
        const applied = await captureRules.applyTo({ kind: 'journal', id: written.id }, content);
        if (applied !== null) {
          setRuleNotes((current) => new Map(current).set(written.id, applied));
        }
      } catch {
        // Nothing to say: the entry exists, and the next capture can try again.
      }
      const ref = await readEntryRef(written.id, written.bucket);
      if (ref !== null) {
        setLastCapture(ref);
      }
      return written;
    },
  );

  /**
   * Files dropped on the Inbox become entries (`F-CI-003` AC2).
   *
   * One entry per file, not one entry with a pile of links: the drop is the
   * capture, and each file is a separate thing to think about later. The file is
   * stored first and the entry written second, so an entry never points at
   * something that is not there.
   */
  const handleDroppedFiles = useMemoizedFn(async (files: readonly File[]) => {
    /*
     * What it took, and what it did not (`ADR-0145`). The refusal is said even
     * when the rest landed: a drop of three files where one is a 60 MB video
     * used to store two and say nothing about the third, which is the one thing
     * a user cannot tell from a gesture that did not register.
     */
    const refused = files
      .map((file) => refusalFor(file))
      .filter((refusal): refusal is AttachmentRefusal => refusal !== null);
    setNotice(refusalSentence(refused));

    for (const file of files) {
      if (refusalFor(file) !== null) {
        continue;
      }
      const path = await attachments.save(file, extensionForFile(file));
      await captureContent(attachmentLink(path, file.name));
    }
    reload();
    void suggestForNewest();
  });

  const dropTarget = useFileDrop((files) => {
    void handleDroppedFiles(files);
  });

  /**
   * Offers tags for whatever was just captured (`F-IA-002`).
   *
   * The entry exists before this runs and the run is quiet: a capture must never
   * wait on an agent, and an agent that is missing must not turn capturing into
   * an error message. The newest entry is read back rather than guessed, since
   * the id is what the suggestions are filed under.
   */
  const suggestForNewest = useMemoizedFn(async (): Promise<void> => {
    if (settings.suggestTagsOnCapture !== true) {
      return;
    }
    const buckets = await repository.listBuckets();
    const [newest] = await repository.readEntries(buckets.slice(0, 1));
    if (newest !== undefined) {
      await offerTagSuggestions(newest, true);
    }
  });

  /** Writes a composed entry, then re-reads the journal so it shows up. */
  const handleCompose = useMemoizedFn(async (content: string) => {
    await captureContent(content);
    reload();
    void suggestForNewest();
  });

  /**
   * The same, for a capture made from anywhere with the shortcut.
   *
   * The origin travels with it when the user captured something they were
   * reading, so the entry can be walked back to (`F-CI-004.7`).
   */
  const captureThenSuggest = useMemoizedFn(
    async (content: string, origin: CaptureOrigin | null) => {
      // Only a document origin is a fact about the notes; the clipboard is
      // where the text came from, not something the file should remember.
      await captureContent(
        content,
        origin?.kind === 'document' ? { capturedFrom: origin.reference } : {},
      );
      void suggestForNewest();
    },
  );

  // The composer writes directly; the modal remains for capturing from anywhere
  // with `Cmd/Ctrl+Shift+I` (F-CI-001 AC1).
  const quickCapture = useQuickCapture(reload, captureThenSuggest);

  /**
   * What the search box offers while typing (`F-IA-003` AC5): the query
   * language's own fields and values, and the tags this workspace actually has.
   * The vocabulary comes from the snapshot the results already came from.
   */
  const querySuggestions = useQuerySuggestions({
    query: search.query,
    setQuery: search.setQuery,
    inputRef: search.inputRef,
    tags: useMemo(() => (journal.data?.tags ?? []).map((tag) => tag.name), [journal.data]),
    today: toLocalDay(new Date()),
  });

  /** The view this query already is, so saving again replaces it (`US14.9`). */
  const savedQueries = settings.savedQueries ?? [];
  const activeView = findSavedQuery(savedQueries, search.query);

  /**
   * Keeps the current query under a name.
   *
   * The view is stored with the workspace rather than in the browser: it is a
   * way of looking at *these* notes, and it should travel with them.
   *
   * @param name - What the rail will show.
   */
  const handleSaveView = useMemoizedFn(
    async (name: string, sort: SavedQuerySort, group: SavedQueryGroup) => {
      await updateSettings({
        savedQueries: upsertSavedQuery(savedQueries, {
          name,
          query: search.query.trim(),
          sort,
          group,
        }),
      });
      setIsSavingView(false);
      setNotice(`已保存视图「${name}」。`);
    },
  );

  /**
   * Consolidating the chosen entries into one note (`F-IA-007`).
   *
   * The note is created and opened: a document the user cannot see is a
   * document they cannot judge, and the consolidation is finished by reading
   * it. The entries stay where they are — the note cites them.
   */
  const consolidation = useEntryConsolidation({
    run: ai.run,
    onCreate: async (note) => {
      const created = await noteRepository.create({ title: note.title, body: note.body });
      setIsConsolidating(false);
      setIsSelecting(false);
      setSelectedIds(new Set());
      navigate(`/notes/${created.slug}`);
    },
  });

  /** The chosen entries, newest first, as the agent and the source list see them. */
  const selectedEntries = useMemo(
    () =>
      [...(journal.data?.entries ?? []), ...search.results].filter((ref) =>
        selectedIds.has(ref.entry.id),
      ),
    [journal.data, search.results, selectedIds],
  );

  /*
   * What the chat may read while this page is open (`F-IA-009`, `ADR-0026`).
   *
   * Two things only this page knows: the results a search found, and the entries
   * the user selected. Note bodies are read **only while the dock is open** —
   * the search itself is happy with a snippet, and reading eight files on every
   * keystroke would be a cost nobody asked for.
   */
  const chat = useOptionalChatPanel();
  const { data: chatNoteBodies } = useRequest(
    async () => {
      if (chat?.isOpen !== true || !search.isOpen || search.noteResults.length === 0) {
        return new Map<string, string>();
      }
      const bodies = await Promise.all(
        search.noteResults.map(
          async (match) =>
            [
              match.id,
              (await noteRepository.read(match.id))?.body ?? match.snippet,
            ] as const,
        ),
      );
      return new Map(bodies);
    },
    { refreshDeps: [chat?.isOpen, search.isOpen, search.query, noteRepository, revision] },
  );

  const chatContext = useMemo<readonly ChatContextItem[]>(() => {
    const items: ChatContextItem[] = [];
    const question = search.query.trim();

    if (search.isOpen && question !== '') {
      const sources = [
        ...search.noteResults.map((match) => ({
          reference: noteReference(match.id),
          label: match.title,
          day: '',
          text: chatNoteBodies?.get(match.id) ?? match.snippet,
        })),
        ...search.results.map((ref) => ({
          reference: journalReference(ref.entry.id),
          label: ref.entry.content.split('\n')[0] ?? '',
          day: ref.entry.day,
          text: ref.entry.content,
        })),
      ];

      if (sources.length > 0) {
        items.push({
          id: `search:${question}`,
          label: `检索结果：${question}（${sources.length} 条）`,
          size: sources.reduce((total, source) => total + source.text.replace(/\s/gu, '').length, 0),
          sources: sources.slice(0, MAX_ANSWER_SOURCES),
        });
      }
    }

    if (selectedEntries.length > 0) {
      items.push({
        id: 'selection',
        label: `选中的 ${selectedEntries.length} 条`,
        size: selectedEntries.reduce(
          (total, ref) => total + ref.entry.content.replace(/\s/gu, '').length,
          0,
        ),
        sources: selectedEntries.map((ref) => ({
          reference: journalReference(ref.entry.id),
          label: ref.entry.content.split('\n')[0] ?? '',
          day: ref.entry.day,
          text: ref.entry.content,
        })),
      });
    }

    return items;
  }, [
    search.isOpen,
    search.query,
    search.noteResults,
    search.results,
    chatNoteBodies,
    selectedEntries,
  ]);

  useDeclareChatContext(chatContext);

  /**
   * Everything a ranked row can point at: the hits, and what the last pass
   * reached beyond them.
   */
  const rankedNotes = useMemo(
    () => new Map([...search.noteResults, ...(nearby?.notes ?? [])].map((note) => [documentId('note', note.id), note])),
    [search.noteResults, nearby],
  );
  const rankedEntries = useMemo(
    () =>
      new Map(
        [...search.results, ...(nearby?.entries ?? [])].map((ref) => [
          documentId('journal', ref.entry.id),
          ref,
        ]),
      ),
    [search.results, nearby],
  );

  /** Chooses or unchoses one entry. */
  const toggleSelected = useMemoizedFn((id: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  });

  /** Leaves selection mode, and forgets what was chosen. */
  const stopSelecting = useMemoizedFn(() => {
    setIsSelecting(false);
    setSelectedIds(new Set());
  });

  /**
   * Keeps an entry's text as a template (`F-OE-011` US-OE-011.2).
   *
   * Written as an ordinary Org file in the workspace, so it can be opened and
   * edited later by anything (`ADR-0019`), and the notice says which of "saved"
   * and "replaced" just happened — they are different things to have done to
   * someone's file.
   *
   * @param name - What to file the template under.
   */
  const handleSaveTemplate = useMemoizedFn(async (name: string) => {
    const text = templateDraft;
    setTemplateDraft(null);
    if (text === null) {
      return;
    }

    const saved = await saveTemplate(storage, name, text);
    setNotice(
      saved === null
        ? '这个名字存不成文件，换一个再试。'
        : saved.replaced
          ? `已替换模板「${name}」。`
          : `已存为模板「${name}」，写东西时可以从「模板」里取。`,
    );
  });

  /**
   * Names the entries a capture can point back to.
   *
   * A reference stores identity, not text, so the label the user reads is
   * resolved from the entries on screen; one that is not loaded yet still has a
   * reference, and the card falls back to saying so.
   */
  /**
   * What to call the plugin that proposed an entry (`ADR-0161`).
   *
   * The file stores the id; a card shows the name while the plugin is installed
   * and the id once it is not — a name somebody uninstalled is a name the
   * application cannot know, and saying the id is better than saying nothing.
   */
  const proposedByLabel = useMemoizedFn((id: string | null): string | undefined => {
    if (id === null || id === '') {
      return undefined;
    }
    return plugins.find((plugin) => plugin.id === id)?.name ?? id;
  });

  const captureSourceLabels = useMemo(() => {
    const labels = new Map<string, string>();
    for (const ref of journal.data?.entries ?? []) {
      labels.set(ref.entry.id, formatEntryStamp(ref.entry.createdAt));
    }
    return labels;
  }, [journal.data]);

  /**
   * Takes the selection the user made, and the entry they made it in.
   *
   * Selecting nothing is not an error. With clipboard capture switched on the
   * clipboard takes its place — that is the "I just copied something" case —
   * and otherwise the box opens empty, which is what `US-CI-004.7` AC2e asks
   * for.
   */
  const captureSelection = useMemoizedFn(async () => {
    const seed = captureFromSelection(
      window.document,
      (entryId) => captureSourceLabels.get(entryId) ?? null,
    );
    if (seed !== null) {
      quickCapture.openWith(seed);
      return;
    }

    const clipboard =
      settings.clipboardCapture === true ? await readClipboardText() : null;
    quickCapture.openWith(clipboard === null ? { text: '', origin: null } : clipboardSeed(clipboard));
  });

  /**
   * Re-reads what an edit may have changed besides the text.
   *
   * Tags, backlinks and the related suggestions are derived from the files, but
   * they are not what the writer is looking at. They are refreshed once the
   * typing has rested, so the entry in front of them never blinks (`ADR-0291`).
   */
  const refreshDerived = useDebounceFn(
    () => {
      void journal.refresh();
    },
    { wait: 1500 },
  );

  /**
   * Writes one entry, and folds the result into the page without re-reading it.
   *
   * A full reload after every save would replace every entry under the reader,
   * and the entry being written would be handed a copy of itself from before
   * the keystroke. Updating the one record keeps the page and the file in step;
   * the derived snapshot follows on idle (`ADR-0291`).
   */
  const handleSave = useMemoizedFn(async (ref: JournalEntryRef, content: string) => {
    await repository.update(ref, content);
    journal.mutate((previous) => {
      if (previous === undefined) {
        return previous;
      }
      return {
        ...previous,
        entries: previous.entries.map((item) =>
          item.entry.id === ref.entry.id
            ? {
                ...item,
                entry: { ...item.entry, content, updatedAt: new Date().toISOString() },
              }
            : item,
        ),
      };
    });
    refreshDerived.run();
  });

  const handleDelete = useMemoizedFn(async (ref: JournalEntryRef) => {
    await repository.remove(ref);
    try {
      // ADR-0009: a transcript whose entry is gone is litter, not history.
      await removeConversation(storage, ref.entry.id);
    } catch {
      // Litter is a worse-looking outcome than a failed delete.
    }
    reload();
  });

  const handleMove = useMemoizedFn(
    async (ref: JournalEntryRef, requested: 'up' | 'down') => {
      /*
       * The file's `up` means earlier in the file, and the journal draws
       * earlier rows above, so the screen's up is the file's down
       * (`ADR-0269`, `ADR-0272`).
       */
      const inFile = requested === 'up' ? 'down' : 'up';
      await repository.move(ref, inFile);
      reload();
    },
  );

  /** Follows a link, whether it was written for reading or opened in the editor. */
  const openLink = useOpenLink();

  /** The record whose promotion dialog is open, and the text it is about. */
  const [promotion, setPromotion] = useState<{
    readonly ref: JournalEntryRef;
    readonly selection: string | null;
  } | null>(null);
  /** The capture whose next step is still waiting for a decision. */
  const [lastCapture, setLastCapture] = useState<JournalEntryRef | null>(null);

  /** What the open promotion would name what it creates. */
  const promotionTitleText =
    promotion === null
      ? ''
      : promotionTitle({ content: promotion.ref.entry.content, selection: promotion.selection });

  /**
   * Sends a record somewhere, without touching what was written (`F-CI-001` US4).
   *
   * The three destinations live in the promotion feature, because the review
   * offers the same three from a different page (`ADR-0032`).
   *
   * @param target - Where to promote to.
   */
  const handlePromotion = useMemoizedFn(async (target: PromotionTarget) => {
    const open = promotion;
    if (open === null) {
      return;
    }
    setPromotion(null);
    const outcome = await promote(open.ref, open.selection, target, {
      repository,
      noteRepository,
      addToMyDay: myDay.add,
      openNote: (slug) => navigate(`/notes/${slug}`),
    });
    setNotice(outcome.message);
    reload();
  });

  /**
   * Sends a freshly captured entry to a destination without opening a chooser.
   *
   * The row itself is the choice, so this is one deliberate click rather than a
   * dialog after a dialog. The write still goes through `promote`, which keeps
   * the original record intact.
   */
  /**
   * Sends one record somewhere, whole, without opening the chooser.
   *
   * The margin offers the same three destinations the record's own menu does
   * (`ADR-0283`), so the write goes through the one `promote` either way and the
   * record itself is never touched.
   */
  const promoteRecord = useMemoizedFn(async (ref: JournalEntryRef, target: PromotionTarget) => {
    const outcome = await promote(ref, null, target, {
      repository,
      noteRepository,
      addToMyDay: myDay.add,
      openNote: (slug) => navigate(`/notes/${slug}`),
    });
    setNotice(outcome.message);
    reload();
  });

  const handleCapturePromotion = useMemoizedFn(async (target: PromotionTarget) => {
    const ref = lastCapture;
    if (ref === null) {
      return;
    }
    setLastCapture(null);
    await promoteRecord(ref, target);
  });

  /**
   * Asks the local agent to rewrite an entry, then writes the answer back.
   *
   * The write goes through the same repository call as any edit, so an AI
   * change is undoable exactly like a typed one — an agent that surprises the
   * user must not be harder to reverse than their own typo.
   */
  const handlePolish = useMemoizedFn(async (ref: JournalEntryRef) => {
    const answer = await ai.run(polishEntryPrompt.build({ content: ref.entry.content }));
    if (answer === null) {
      return;
    }
    await repository.update(ref, answer.text.trim());
    reload();
  });

  /**
   * Asks the agent for tags, and offers the ones the entry does not already have.
   *
   * The existing vocabulary is part of the prompt so suggestions join the user's
   * tags instead of inventing synonyms for them.
   */
  const handleSuggestTags = useMemoizedFn(
    async (ref: JournalEntryRef, quiet = false): Promise<readonly string[]> => {
      const vocabulary = (journal.data?.tags ?? []).map((tag) => tag.name);
      const prompt = suggestTagsPrompt.build({ content: ref.entry.content, vocabulary });
      const answer = quiet ? await ai.runQuietly(prompt) : await ai.run(prompt);
      if (answer === null) {
        return [];
      }

      const present = new Set(extractTagTokens(ref.entry.content).map((tag) => tag.name));
      return parseSuggestedTags(answer.text).filter((tag) => !present.has(tag));
    },
  );

  /**
   * The suggestions currently on screen, by entry id.
   *
   * Owned here rather than in the block, because a suggestion can arrive two
   * ways — the button, and the capture setting — and two owners of one list
   * would eventually disagree about what is being offered.
   */
  const [suggestions, setSuggestions] = useState<ReadonlyMap<string, StoredSuggestion>>(
    new Map(),
  );

  const offerTagSuggestions = useMemoizedFn(
    async (ref: JournalEntryRef, quiet = false): Promise<void> => {
      const tags = await handleSuggestTags(ref, quiet);
      /*
       * The record is written even when the agent proposed nothing: it is what
       * keeps the quiet pass from asking about the same entry on every tick
       * (`ADR-0158`). An answer of "nothing" is an answer.
       */
      setSuggestions(
        (current) => new Map(current).set(ref.entry.id, { tags, at: new Date().toISOString() }),
      );
    },
  );

  const dismissSuggestion = useMemoizedFn((ref: JournalEntryRef, tag: string): void => {
    setSuggestions((current) => {
      const record = current.get(ref.entry.id);
      if (record === undefined) {
        return current;
      }
      /*
       * The tag goes, the record stays: "not this one" is an answer too, and
       * asking again on the next tick would be the application arguing.
       */
      const remaining = record.tags.filter((value) => value !== tag);
      return new Map(current).set(ref.entry.id, { ...record, tags: remaining });
    });
  });

  /*
   * The suggestions are kept beside the workspace, not in the page
   * (`ADR-0158`). Two things follow, and both are the point of the record:
   * a suggestion survives a reload instead of dying with the tab it appeared in,
   * and the quiet pass can tell "not asked yet" from "asked, and there was
   * nothing" — otherwise it would ask about the same entry every half hour.
   */
  const [suggestionsLoaded, setSuggestionsLoaded] = useState(false);
  useRequest(
    async () => {
      if (!isReady) {
        return null;
      }
      const stored = await readStoredSuggestions(storage, { now: new Date() });
      setSuggestions(new Map(stored));
      setSuggestionsLoaded(true);
      return stored;
    },
    { refreshDeps: [storage, isReady] },
  );

  useEffect(() => {
    /*
     * Written after the read, never before it: an empty map written while the
     * file is still being read would erase the memory the file exists for.
     */
    if (!suggestionsLoaded) {
      return;
    }
    void writeStoredSuggestions(storage, suggestions, { now: new Date() });
  }, [storage, suggestions, suggestionsLoaded]);

  /**
   * How many entries one quiet pass asks about (`F-IA-002`, `ADR-0158`).
   *
   * Three, because this is the user's own agent being spent without being asked:
   * a pass that worked through a year of entries in one go would be a decision
   * about somebody's tokens and somebody's machine that nobody made.
   */
  const QUIET_BATCH = 3;

  /** How often the quiet pass looks for something to do, while the app is open. */
  const QUIET_TICK_MS = 30 * 60 * 1000;

  /**
   * Asks the agent, quietly, about entries nobody has asked about yet.
   *
   * The half of silent intelligence that was missing (`D3`): suggestions used to
   * arrive only when the user did something — writing an entry, pressing a
   * button — and were forgotten when the page closed. This runs on its own while
   * the application is open, over the entries it has loaded (the newest buckets),
   * and **writes nothing into the user's text**: the answers are parked beside the
   * workspace and the entry gets chips, which the user accepts or drops exactly
   * as before (`ADR-0036`).
   *
   * It is off unless the workspace asked for it (§setting), quiet about failure
   * (an agent that is not installed is not an error), and bounded per pass.
   */
  const runQuietPass = useMemoizedFn(async (): Promise<void> => {
    if (!isReady || settings.quietSuggestions !== true) {
      return;
    }

    /*
     * The entries the page already holds: reading the whole journal for a pass
     * nobody asked for would be the application spending more than the answer is
     * worth.
     */
    const loaded = journal.data?.entries ?? [];
    const uncovered = loaded
      .filter((ref) => !suggestions.has(ref.entry.id))
      .slice(0, QUIET_BATCH);
    for (const ref of uncovered) {
      await offerTagSuggestions(ref, true);
    }
  });

  /*
   * Once when the page is ready, and then every half hour for as long as the
   * window is open. Not a timer that runs when nothing is: the application is
   * the only thing that can ask, and "no window, no pass" is the same rule the
   * plugin scheduler follows (`ADR-0136`).
   */
  useInterval(
    () => {
      void runQuietPass();
    },
    isReady && settings.quietSuggestions === true ? QUIET_TICK_MS : undefined,
  );

  useEffect(() => {
    if (!isReady || !suggestionsLoaded || settings.quietSuggestions !== true) {
      return;
    }
    /*
     * Once per load: the tick above takes it from here. `runQuietPass` is stable
     * (it is a memoized function), so listing it changes nothing — and the map it
     * reads is deliberately not a dependency, or the pass would re-run every time
     * it wrote an answer.
     */
    void runQuietPass();
  }, [isReady, suggestionsLoaded, settings.quietSuggestions, runQuietPass]);

  /**
   * The one open conversation (`F-IA-007`).
   *
   * One at a time on purpose: a conversation is a way of working on a block,
   * and two open threads would make it ambiguous which entry "replace the entry"
   * would touch.
   */
  const [conversationEntryId, setConversationEntryId] = useState<string | null>(null);

  const conversationEntry = useMemo(() => {
    if (conversationEntryId === null) {
      return null;
    }
    const candidates = [...(journal.data?.entries ?? []), ...search.results];
    return candidates.find((ref) => ref.entry.id === conversationEntryId) ?? null;
  }, [conversationEntryId, journal.data, search.results]);

  const conversation = useEntryConversation({
    entry: conversationEntry,
    storage,
    run: ai.run,
    onApply: handleSave,
    onClose: () => {
      setConversationEntryId(null);
    },
  });

  const handleUndo = useMemoizedFn(async () => {
    if (await repository.undo()) {
      reload();
    }
  });

  const handleRedo = useMemoizedFn(async () => {
    if (await repository.redo()) {
      reload();
    }
  });

  /*
   * What was written most recently, one line each (`ADR-0286`).
   *
   * The capture box is often the second time a person has the thought; showing
   * the last few lines lets them see that before it is written twice. Read from
   * the page's own request rather than a second one, and only the first line of
   * each, because the list is a reminder and not a reading.
   */
  const recentCaptures = useMemo(() => {
    const lines = (journal.data?.entries ?? []).map((ref) => ref.entry.content.split('\n')[0] ?? '');
    return lines.filter((line) => line.trim() !== '').slice(0, RECENT_CAPTURE_LIMIT);
  }, [journal.data]);

  const buckets = journal.data?.buckets ?? [];
  const backlinks = journal.data?.backlinks;
  const tags = journal.data?.tags ?? [];
  const related = journal.data?.related;
  const unreadable = journal.data?.unreadable ?? [];
  const hasMore = buckets.length > visibleBuckets;
  const sentinelRef = useRef<HTMLDivElement>(null);
  /** The page's own box, from which the scrolling column is found. */
  const layoutRef = useRef<HTMLDivElement>(null);
  /**
   * The row under the reader when older buckets start loading.
   *
   * Loading prepends records to the stream. Keeping the same row at the same
   * screen position makes that read as history arriving above the reader,
   * rather than the viewport jumping backwards through new content.
   */
  const olderLoadAnchorRef = useRef<{
    readonly entryId: string;
    readonly scrollTop: number;
    readonly top: number;
    readonly scroller: HTMLElement;
  } | null>(null);
  /** Prevents one sentinel crossing from asking for several batches at once. */
  const olderLoadPendingRef = useRef(false);
  /**
   * Whether the reader stands at the live end.
   *
   * A capture should follow the reader down only when the reader was already
   * there; jumping somebody who went back to reread last week is the page
   * moving under their hands (`ADR-0269`).
   */
  const atLiveEndRef = useRef(true);
  /** Whether the page has already placed the reader at the live end. */
  const positionKeyRef = useRef<string | null>(null);
  /** Whether the composer has detached from the live end. */
  const [isFloating, setIsFloating] = useState(false);
  /**
   * Whether the reader has moved the column since the page last placed them.
   *
   * Only a gesture scrolls the journal: growing the stream, an editor replacing
   * a reading, and the browser's own corrections all move the column and all
   * emit scroll events. Reading those as the reader leaving the end is what
   * stopped the page following the record being written (`ADR-0291`).
   */
  const readerMovedRef = useRef(false);
  /**
   * The reader's last explicit direction.
   *
   * A wheel, key or scrollbar drag says which way the reader intended to go.
   * Inertial scroll events do not carry that information, so they must retain
   * the last direction rather than being mistaken for the page placing itself.
   */
  const readerDirectionRef = useRef<ReaderDirection | null>(null);
  /** The last observed offset, used when a pointer drag has no direction hint. */
  const lastScrollTopRef = useRef<number | null>(null);

  /*
   * `useRequest` reports `loading: false` for the very first render, before its
   * effect runs, which would flash "还没有记录" over a journal that does have
   * entries. Gating both states on whether a result has arrived removes the
   * flash and the false empty state.
   */
  const hasLoadedOnce = journal.data !== undefined;

  /** Loads older buckets while keeping the row under the reader stationary. */
  const loadOlder = useMemoizedFn(() => {
    if (olderLoadPendingRef.current) {
      return;
    }
    const scroller = scrollportOf(layoutRef.current);
    if (scroller !== null) {
      const portTop = scroller.getBoundingClientRect().top;
      const anchor = [...scroller.querySelectorAll<HTMLElement>(`[${ENTRY_ID_ATTRIBUTE}]`)].find(
        (row) => row.getBoundingClientRect().bottom > portTop,
      );
      const entryId = anchor?.getAttribute(ENTRY_ID_ATTRIBUTE);
      if (anchor !== undefined && entryId !== undefined && entryId !== null) {
        olderLoadAnchorRef.current = {
          entryId,
          scrollTop: scroller.scrollTop,
          top: anchor.getBoundingClientRect().top - portTop,
          scroller,
        };
      }
    }
    olderLoadPendingRef.current = true;
    setVisibleBuckets((count) => count + BUCKET_BATCH);
  });

  /*
   * Restore the anchor once React has inserted the older groups. A native
   * scroll anchor cannot do this job here because the journal deliberately
   * disables it for the live-end growth path (`ADR-0291`).
   */
  useLayoutEffect(() => {
    const mark = olderLoadAnchorRef.current;
    if (mark === null) {
      olderLoadPendingRef.current = false;
      return;
    }
    const next = [
      ...mark.scroller.querySelectorAll<HTMLElement>(`[${ENTRY_ID_ATTRIBUTE}]`),
    ].find((row) => row.getAttribute(ENTRY_ID_ATTRIBUTE) === mark.entryId);
    if (next !== undefined) {
      const nextTop =
        next.getBoundingClientRect().top - mark.scroller.getBoundingClientRect().top;
      /*
       * The reader may keep scrolling while the batch is reading. Remove that
       * movement from the measured shift so only the prepended height moves
       * the column, and the reader keeps the extra distance they travelled.
       */
      const readerTravel = mark.scroller.scrollTop - mark.scrollTop;
      mark.scroller.scrollTop += nextTop - mark.top + readerTravel;
    }
    olderLoadAnchorRef.current = null;
    olderLoadPendingRef.current = false;
  }, [journal.data]);

  // Grow the stream as the user reaches the end, instead of asking them to press
  // a button. Environments without IntersectionObserver fall back to the control
  // below.
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (sentinel === null || !hasMore || typeof IntersectionObserver === 'undefined') {
      return;
    }
    /*
     * The root is the column that scrolls rather than the window: the window is
     * a fixed frame (`Layout`), so a margin measured against the viewport would
     * never be reached and the stream would only grow once the reader had
     * already arrived at the end of it.
     */
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadOlder();
        }
      },
      {
        root: sentinel.closest('[data-main-scroll]') ?? sentinel.closest('main'),
        rootMargin: '600px',
      },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loadOlder]);

  /**
   * Places the reader at the live end.
   *
   * The scroll event this produces belongs to the page, not to the reader;
   * `readerMovedRef` is what tells the two apart afterwards (`ADR-0291`).
   *
   * @param scroller - The page's own scrolling column.
   */
  const pinToLiveEnd = useMemoizedFn((scroller: HTMLElement) => {
    // A page shorter than its frame is already at its end; assigning the
    // position would only invent a scroll the reader never made.
    if (scroller.scrollHeight <= scroller.clientHeight) {
      return;
    }
    scroller.scrollTop = scroller.scrollHeight;
  });

  /*
   * The reader's place, read against the scrolling column rather than the
   * window (`shared/lib/dom/scrollport.ts`). Two facts come out of it: whether
   * a new record should be followed, and whether the composer has been left
   * behind at the end of the stream (`ADR-0269`).
   */
  useEffect(() => {
    const scroller = scrollportOf(layoutRef.current);
    if (scroller === null) {
      return;
    }
    const read = () => {
      const distance = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
      const previousTop = lastScrollTopRef.current;
      const top = scroller.scrollTop;
      lastScrollTopRef.current = top;

      if (readerMovedRef.current) {
        /*
         * Wheel and page keys state their direction directly. A scrollbar or
         * touch drag only says "the reader moved", so its direction comes from
         * the first offset it produced.
         */
        const direction =
          readerDirectionRef.current ??
          (previousTop === null || top === previousTop
            ? null
            : top < previousTop
              ? 'away-from-live-end'
              : 'toward-live-end');
        if (direction === 'away-from-live-end') {
          atLiveEndRef.current = false;
        } else if (direction === 'toward-live-end' && distance < LIVE_END_DISTANCE) {
          atLiveEndRef.current = true;
        }
        readerMovedRef.current = false;
      }

      setIsFloating(!search.isOpen && distance > LIVE_END_DISTANCE);
    };
    /*
     * What counts as a gesture: a wheel, a finger, a drag on the scrollbar
     * itself, or one of the keys that scroll a page. A click on an entry
     * (which bubbles here) is not one — it is how the reader starts writing.
     */
    const noteWheel = (event: WheelEvent) => {
      readerMovedRef.current = true;
      if (event.deltaY < 0) {
        readerDirectionRef.current = 'away-from-live-end';
        /*
         * Stop following before the first scroll event arrives. The tolerance
         * above still describes whether the composer looks detached, but it
         * must never turn a deliberate upward gesture into another pin.
         */
        atLiveEndRef.current = false;
      } else if (event.deltaY > 0) {
        readerDirectionRef.current = 'toward-live-end';
      }
    };
    const noteDirectGesture = (event: Event) => {
      if (event.target === scroller) {
        readerMovedRef.current = true;
        readerDirectionRef.current = null;
      }
    };
    const notePageKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      ) {
        return;
      }
      if (!SCROLLING_KEYS.has(event.key)) {
        return;
      }
      readerMovedRef.current = true;
      const towardLiveEnd =
        event.key === 'End' ||
        event.key === 'PageDown' ||
        (event.key === ' ' && !event.shiftKey) ||
        event.key === 'Spacebar';
      readerDirectionRef.current = towardLiveEnd
        ? 'toward-live-end'
        : 'away-from-live-end';
    };
    read();
    scroller.addEventListener('scroll', read, { passive: true });
    scroller.addEventListener('wheel', noteWheel, { passive: true });
    scroller.addEventListener('touchmove', noteDirectGesture, { passive: true });
    scroller.addEventListener('pointerdown', noteDirectGesture);
    window.addEventListener('keydown', notePageKey);
    return () => {
      scroller.removeEventListener('scroll', read);
      scroller.removeEventListener('wheel', noteWheel);
      scroller.removeEventListener('touchmove', noteDirectGesture);
      scroller.removeEventListener('pointerdown', noteDirectGesture);
      window.removeEventListener('keydown', notePageKey);
    };
  }, [search.isOpen, hasLoadedOnce, pinToLiveEnd]);

  /**
   * Takes the reader back to the live end.
   *
   * The journal is long, and once the reader has scrolled away from the
   * composer the only way back is dragging the scrollbar to a place they cannot
   * see. The offer appears exactly when it is needed — the same condition that
   * detaches the composer (`ADR-0271`).
   */
  const scrollToLiveEnd = useMemoizedFn(() => {
    const scroller = scrollportOf(layoutRef.current);
    if (scroller === null) {
      return;
    }
    readerMovedRef.current = true;
    readerDirectionRef.current = 'toward-live-end';
    /*
     * The control names its destination, so following may resume immediately.
     * Entry surfaces can change height while the smooth scroll is travelling;
     * without this, their height compensation would cancel the browser's
     * animation halfway and leave the reader stranded.
     */
    atLiveEndRef.current = true;
    const reduce =
      globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
    scroller.scrollTo?.({ top: scroller.scrollHeight, behavior: reduce ? 'auto' : 'smooth' });
  });

  /*
   * Opening the journal puts the reader at its live end. A later capture
   * follows only if the reader was already there.
   */
  useLayoutEffect(() => {
    if (search.isOpen) {
      positionKeyRef.current = null;
      return;
    }
    const scroller = scrollportOf(layoutRef.current);
    if (scroller === null) {
      return;
    }
    if (positionKeyRef.current === LIVE_END && !atLiveEndRef.current) {
      return;
    }
    positionKeyRef.current = LIVE_END;
    pinToLiveEnd(scroller);
    readerMovedRef.current = false;
    atLiveEndRef.current = true;
  }, [search.isOpen, journal.data, pinToLiveEnd]);

  /*
   * An editor mounts when its row comes near the window, and a mounted row can
   * be a few pixels taller than the reading it replaces. A reader parked at the
   * live end is looking at the last record, not at a scroll offset, so the
   * bottom stays the bottom when the stream grows underneath it (`ADR-0291`).
   * Nobody who has scrolled away is moved: the scroll listener has already
   * cleared `atLiveEndRef`.
   */
  useEffect(() => {
    const scroller = scrollportOf(layoutRef.current);
    const stream =
      layoutRef.current?.querySelector<HTMLElement>('[data-journal-stream]') ?? null;
    if (
      scroller === null ||
      stream === null ||
      typeof ResizeObserver === 'undefined'
    ) {
      return;
    }
    const observer = new ResizeObserver(() => {
      if (search.isOpen || positionKeyRef.current !== LIVE_END || !atLiveEndRef.current) {
        return;
      }
      pinToLiveEnd(scroller);
    });
    observer.observe(stream);
    return () => observer.disconnect();
  }, [search.isOpen, pinToLiveEnd]);

  /*
   * How the stream is sectioned: a workspace setting, because it is a reading
   * habit — unless a **view** is open, which may carry its own (`ADR-0117`). A
   * view is a question somebody asks often, and how its answers are read is part
   * of the question.
   */
  const groupPeriod = activeView?.group ?? settings.groupEntriesBy ?? 'day';

  /*
   * A view's order, applied to what is drawn and to what an export carries
   * (`F-OE-014`: the order is part of what is on screen). The search's own list
   * is left alone — it is what the ranking, the selection and the chat context
   * were built from.
   */
  const displayedResults = useMemo(
    () => sortEntryResults(search.results, activeView?.sort),
    [search.results, activeView],
  );
  const displayedNotes = useMemo(
    () => sortNoteResults(search.noteResults, activeView?.sort),
    [search.noteResults, activeView],
  );

  /*
   * The files hold the newest record first. The journal reads forward, so the
   * live end — the place the composer stands — is the last row rather than the
   * first (`ADR-0269`, `ADR-0272`). A search is a ranked answer, not a diary,
   * so its order never follows this.
   */
  const streamEntries = useMemo(
    () => [...(journal.data?.entries ?? [])].reverse(),
    [journal.data],
  );

  /*
   * The filter row narrows the stream by what the file already says about a
   * record — a checkbox line, a remembered source — rather than by a kind the
   * reader had to choose while writing (`ADR-0283`). A search is a question and
   * an answer, so it is not narrowed twice.
   */
  const [recordFilter, setRecordFilter] = useState<RecordFilter>('all');
  const filterCounts = useMemo(() => countRecordFilters(streamEntries), [streamEntries]);
  const filteredEntries = useMemo(
    () => streamEntries.filter((ref) => matchesRecordFilter(ref, recordFilter)),
    [streamEntries, recordFilter],
  );

  /*
   * The record the margin is about (`ADR-0283`): the one the reader has chosen,
   * and only while they have chosen exactly one — a selection of five is a
   * question about all five, which the bar at the bottom already asks.
   */
  const selectedEntry = useMemo(() => {
    if (!isSelecting || selectedIds.size !== 1) {
      return null;
    }
    const [id] = selectedIds;
    return streamEntries.find((ref) => ref.entry.id === id) ?? null;
  }, [isSelecting, selectedIds, streamEntries]);

  const groups = useMemo(
    () =>
      groupEntries(
        search.isOpen ? displayedResults : filteredEntries,
        groupPeriod,
      ),
    [groupPeriod, search.isOpen, displayedResults, filteredEntries],
  );

  const todayDay = toLocalDay(new Date());
  /* A review of "this week" starts where the journal's own weeks start. */
  const weekStart = resolveJournalBucket(new Date(), 'weekly').id;

  /*
   * Opening the review the address asked for. The parameters are cleared
   * immediately: a reload, a back-navigation or a bookmark is not a second
   * request to spend a request on, and the panel that appears says what happened.
   */
  useEffect(() => {
    if (status === 'resolving') {
      return;
    }
    if (requestedReview === 'week') {
      setSearchParams({}, { replace: true });
      void reviewPeriod('本周', weekStart);
      return;
    }
    if (requestedReview === 'task') {
      const kind = searchParams.get('kind') === 'note' ? 'note' : 'journal';
      const id = searchParams.get('id') ?? '';
      if (id === '') {
        return;
      }
      setSearchParams({}, { replace: true });
      void reviewTask(kind, id);
    }
  }, [requestedReview, reviewPeriod, reviewTask, searchParams, setSearchParams, status, weekStart]);
  const todayMonth = todayDay.slice(0, 7);
  /** The section today falls in, which needs no heading of its own. */
  const todayKey = groupPeriod === 'month' ? todayMonth : todayDay;
  const today = formatJournalDay(todayDay);
  /*
   * What the page says it is holding (`ADR-0283`). Counted over what is loaded
   * rather than over the whole workspace: the newest buckets are always the
   * ones that arrived, so this week and today are complete, and the number is
   * one the page can stand behind without reading every file.
   */
  const weekStartDay = startOfWeek(todayDay);
  const weekCount = streamEntries.filter((ref) => entryDay(ref) >= weekStartDay).length;
  const todayCount = streamEntries.filter((ref) => entryDay(ref) === todayDay).length;
  const newestBucketPath = buckets[0]?.path;
  const query = search.query.trim();

  const toggleDay = useMemoizedFn((day: string) => {
    setFoldedDays((current) => {
      const next = new Set(current);
      if (next.has(day)) {
        next.delete(day);
      } else {
        next.add(day);
      }
      return next;
    });
  });

  /*
   * Exporting follows what is on screen: the search results are the document
   * the user curated, and the journal is everything else.
   */
  const exportTitle = search.isOpen && query !== '' ? `搜索：${query}` : 'OrgDown 随记';

  /**
   * Gathers what is on screen into one document.
   *
   * A search result holds two kinds of row, so an export of it holds both: the
   * notes are read here rather than inside the exporters, which have no
   * repository and no business having one.
   */
  const collectExportBundle = useMemoizedFn(async (): Promise<ExportBundle> => {
    if (!search.isOpen) {
      return {
        entries: await repository.readEntries(await repository.listBuckets()),
        notes: [],
      };
    }

    const notes = await Promise.all(
      search.noteResults.map(async (match): Promise<ExportedNote | null> => {
        const note = await noteRepository.read(match.id);
        return note === null ? null : { slug: note.slug, title: note.title, body: note.body };
      }),
    );
    return {
      // The order on screen, which is the order an export is read in.
      entries: displayedResults,
      notes: notes.filter((note): note is ExportedNote => note !== null),
    };
  });

  const handleExportMarkdown = useMemoizedFn(async () => {
    await exporter.exportMarkdown(collectExportBundle, exportTitle);
  });

  /** The readable sibling of the Markdown export. */
  const handleExportHtml = useMemoizedFn(async () => {
    await exporter.exportHtml(collectExportBundle, exportTitle);
  });

  /**
   * The journal as one book (`F-OI-001` US-OI-001.2, `ADR-0154`).
   *
   * The same scope as the other items in that menu, in the shape a diary is read
   * in: one chapter per day, oldest first.
   */
  const handleExportBook = useMemoizedFn(async () => {
    await exporter.exportBook(collectExportBundle);
  });

  /**
   * Produces a PDF through the browser's print dialog (`F-OI-001` AC5).
   *
   * The content is loaded by the exporter rather than in advance: the print
   * window has to be opened while the click is fresh, and reading every bucket
   * takes longer than that lasts.
   */
  const handleExportPdf = useMemoizedFn(async () => {
    const outcome = await exporter.exportPdf(collectExportBundle, exportTitle);
    if (outcome === 'blocked') {
      setNotice('浏览器拦截了打印窗口。允许本站弹出窗口后再试一次。');
    }
  });

  /*
   * Every trigger this page offers is declared once, here. Shortcuts are
   * properties of the command rather than listeners scattered across features,
   * so the palette and the keyboard can never drift apart (`F-OE-002`).
   */
  useCommand({
    id: 'journal.capture',
    /*
     * Named for what it does that the toolbar's "+" cannot: it captures from
     * anywhere, in a dialog, without leaving the page you are on.
     */
    title: '快速捕捉',
    keywords: ['capture', 'inbox', '捕捉', '记一条'],
    shortcut: 'Mod+Shift+I',
    run: quickCapture.open,
  });

  /*
   * The context-aware sibling (`F-CI-004.7`): the same box, opened with what
   * the user was reading and where they read it. A separate key rather than a
   * smarter one, because "capture this" and "capture this *from* here" are
   * different intentions and the second one writes a reference the first does
   * not.
   */
  useCommand({
    id: 'journal.captureSelection',
    title: '捕捉选中的内容',
    keywords: ['capture', 'selection', 'context', '捕捉', '选中', '来源'],
    shortcut: 'Mod+Shift+S',
    run: captureSelection,
  });

  useCommand({
    id: 'journal.exportMarkdown',
    title: '导出为 Markdown',
    keywords: ['export', 'markdown', '导出'],
    run: () => handleExportMarkdown(),
  });

  useCommand({
    id: 'journal.exportHtml',
    title: '导出为 HTML',
    keywords: ['export', 'html', '导出', '网页'],
    run: () => handleExportHtml(),
  });

  useCommand({
    id: 'journal.exportBook',
    title: '导出成一本书（EPUB）',
    keywords: ['export', 'epub', 'book', '导出', '书', '日记'],
    run: () => handleExportBook(),
  });

  useCommand({
    id: 'journal.exportPdf',
    title: '导出为 PDF',
    keywords: ['export', 'pdf', 'print', '导出', '打印'],
    run: () => handleExportPdf(),
  });

  useCommand({
    id: 'workspace.exportArchive',
    title: '导出整个工作区（压缩包）',
    /*
     * The only export that is not a rendering: every file the user wrote, at its
     * own path, so unpacking it gives a workspace back (`ADR-0180`).
     */
    keywords: ['export', 'archive', 'zip', 'org', '导出', '工作区', '压缩包', '备份'],
    run: () => {
      void exporter.exportWorkspace();
    },
  });

  useCommand({
    id: 'journal.undo',
    title: '撤销',
    keywords: ['undo', '撤销'],
    shortcut: 'Mod+Z',
    run: () => handleUndo(),
  });

  useCommand({
    id: 'journal.redo',
    title: '重做',
    keywords: ['redo', '重做'],
    shortcut: 'Mod+Shift+Z',
    run: () => handleRedo(),
  });

  useCommand({
    id: 'journal.loadOlder',
    title: '加载更早的记录',
    keywords: ['older', 'more', '更早'],
    run: () => setVisibleBuckets((count) => count + BUCKET_BATCH),
  });

  /*
   * Today's section stays open: it is the one being written into, and folding
   * the place you are working is not a convenience.
   */
  useCommand({
    id: 'journal.foldOlder',
    title: '折叠所有过往日期',
    keywords: ['fold', 'collapse', '折叠', '收起'],
    run: () =>
      setFoldedDays(
        new Set(
          groups.filter((group) => group.key !== todayKey).map((group) => group.key),
        ),
      ),
  });

  useCommand({
    id: 'journal.unfoldAll',
    title: '展开全部',
    keywords: ['unfold', 'expand', '展开'],
    run: () => setFoldedDays(new Set()),
  });

  /**
   * One note result, as the search draws it.
   *
   * Shared by the grouped results and the relevance order, so a note looks the
   * same in both.
   *
   * @param note - Matching note and the line that matched.
   * @returns The rendered row.
   */
  const noteRow = (note: DocumentMatch) => (
    <Link
      to={`/notes/${note.id}`}
      className="flex flex-wrap items-baseline gap-x-2 rounded-[8px] px-2 py-1.5 transition-colors hover:bg-bg-subtle"
    >
      <span className="text-body text-text-primary">{note.title}</span>
      {note.snippet !== '' && (
        <span className="text-label text-text-disabled">{note.snippet}</span>
      )}
    </Link>
  );

  /**
   * One entry, as the journal draws it.
   *
   * Shared by the day groups and by the relevance order (`F-IA-003`), so the two
   * views of the same entry cannot drift apart: there is one card, and what
   * changes around it is the order.
   *
   * @param ref - Entry and the bucket it lives in.
   * @returns The rendered card.
   */
  const entryCard = (ref: JournalEntryRef) => (
    <JournalBlock
      key={ref.entry.id}
      editorMode={settings.editorMode ?? DEFAULT_EDITOR_MODE}
      renderValues={settings.renderValues === true}
      entryRef={ref}
      onSave={handleSave}
      onDelete={handleDelete}
      onMove={handleMove}
      onPromote={(target, selection) => {
        setPromotion({ ref: target, selection });
      }}
      onSaveAsTemplate={(target) => setTemplateDraft(target.entry.content)}
      isSelecting={isSelecting}
      isSelected={selectedIds.has(ref.entry.id)}
      onToggleSelect={toggleSelected}
      onPolish={(target) => {
        void handlePolish(target);
      }}
      isPolishing={ai.isRunning}
      onSuggestTags={(target) => {
        void offerTagSuggestions(target);
      }}
      suggestedTags={suggestions.get(ref.entry.id)?.tags}
      ruleTags={ruleNotes.get(ref.entry.id)}
      onTagAccepted={dismissSuggestion}
      isSuggesting={ai.isRunning}
      onConverse={(target) => setConversationEntryId(target.entry.id)}
      conversation={ref.entry.id === conversationEntryId ? conversation : undefined}
      onOpenLink={openLink}
      isHighlighted={ref.entry.id === highlightedEntryId}
      backlinkCount={backlinks?.get(documentId('journal', ref.entry.id))}
      proposedBy={proposedByLabel(ref.entry.proposedBy)}
      captureSource={
        ref.entry.capturedFrom === null
          ? undefined
          : {
              reference: ref.entry.capturedFrom,
              label:
                captureSourceLabels.get(parseReference(ref.entry.capturedFrom)?.id ?? '') ??
                '其他文档',
            }
      }
      related={related?.get(ref.entry.id)}
      onOpenRelated={(entryId) => {
        // Entries are addressable by id, so a suggestion can open exactly one
        // entry without a block-reference scheme.
        search.open();
        search.setQuery(entryId);
      }}
      onShowBacklinks={(id) => {
        // Searching the reference is exactly "show me what points here": the
        // reference is what those entries contain.
        search.open();
        search.setQuery(journalReference(id));
      }}
      onTagClick={(tagToken) => {
        search.open();
        search.setQuery(tagToken);
      }}
    />
  );

  /** How many documents the last pass reached beyond the hits. */
  const nearbyCount = (nearby?.entries.length ?? 0) + (nearby?.notes.length ?? 0);

  return (
    <PageShell
      className="relative min-h-full text-text-primary"
      {...dropTarget.handlers}
    >
      {/*
        Dropping is the one moment the Inbox has to say what it will do before
        the user commits, because a file dropped on a page that ignores it opens
        in the tab and throws the draft away.
      */}
      {/*
        The selection bar sits at the bottom, the way a bar that follows what you
        picked does everywhere else: it is a consequence of the choice, not a
        place in the page, and it must not move the journal around while the user
        is choosing.
      */}
      {isSelecting && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border-content bg-bg-content/95 px-6 py-3 backdrop-blur-xl">
          <div className="mx-auto flex w-full max-w-[var(--app-measure)] items-center justify-between gap-3">
            <p className="text-small text-text-secondary">
              已选 {selectedIds.size} 条
              {selectedIds.size === 0 ? '：点记录开始选' : ''}
            </p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedIds(
                    new Set(
                      groups
                        .flatMap((group) => group.entries)
                        .map((ref) => ref.entry.id),
                    ),
                  );
                }}
                className="rounded-full border border-border-default px-3 py-1.5 text-small text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
              >
                全选
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                disabled={selectedIds.size === 0}
                className="rounded-full border border-border-default px-3 py-1.5 text-small text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary disabled:opacity-40"
              >
                清空
              </button>
              <button
                type="button"
                disabled={selectedIds.size === 0}
                onClick={() => {
                  consolidation.discard();
                  setIsConsolidating(true);
                }}
                className="flex items-center gap-1.5 inline-flex h-8 items-center justify-center rounded-[8px] bg-brand-primary px-4 text-ui font-medium text-on-accent disabled:opacity-50"
              >
                <Sparkles aria-hidden="true" size={14} strokeWidth={1.6} />
                整理成文稿
              </button>
              <button
                type="button"
                onClick={stopSelecting}
                className="inline-flex h-8 items-center rounded-[8px] px-3 text-ui text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
              >
                退出选择
              </button>
            </div>
          </div>
        </div>
      )}

      {dropTarget.isDragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-bg-base/70 backdrop-blur-sm">
          <p
            className={`${PAGE_PANEL_CLASS} border-dashed border-brand-primary px-6 py-4 text-body font-semibold text-text-primary shadow-overlay`}
          >
            松手，就把它们记进 Inbox
          </p>
        </div>
      )}
      <div className="flex min-h-full w-full flex-col">
        {/*
          The destination is already named by the rail. This strip carries only
          the controls and live state that belong to the stream (`ADR-0298`).
        */}
        <PageIdentity title="随记" width={search.isOpen ? 'measure' : 'with-margin'} />
        <PageToolbar
          width={search.isOpen ? 'measure' : 'with-margin'}
          className="h-[var(--app-toolbar-height)]"
          contentClassName="h-full flex-nowrap gap-2 sm:gap-[14px]"
        >
          {!search.isOpen && (
            <span className="hidden shrink-0 text-label text-text-secondary sm:inline">
              {weekCount} 条本周 · {todayCount} 条今天
            </span>
          )}
          {search.isOpen ? (
            <div className="relative flex min-w-0 flex-1 items-center gap-3">
              <Search size={18} className="shrink-0 text-text-disabled" />
              <input
                ref={search.inputRef}
                value={search.query}
                onChange={(event) => {
                  search.setQuery(event.target.value);
                  querySuggestions.onCaret(event.target.selectionStart ?? 0);
                }}
                // The caret moves without the text changing, and the token under
                // it is what suggestions are about.
                onKeyUp={(event) =>
                  querySuggestions.onCaret(event.currentTarget.selectionStart ?? 0)
                }
                onClick={(event) =>
                  querySuggestions.onCaret(event.currentTarget.selectionStart ?? 0)
                }
                onKeyDown={(event) => {
                  if (isImeComposing(event)) {
                    return;
                  }
                  /*
                   * The menu gets the keys it asks for first: someone looking at
                   * a list of suggestions and pressing Enter means "take this
                   * one", not "ask a question".
                   */
                  if (querySuggestions.onKey(event.key)) {
                    event.preventDefault();
                    return;
                  }
                  if (event.key === 'Escape') {
                    search.close();
                    return;
                  }
                  // Enter asks the question, which is what a question box is
                  // for; the results are already on screen either way.
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    void askWorkspace();
                  }
                }}
                aria-label="搜索工作区"
                placeholder="搜索随记与文稿…"
                /*
                 * This field has no surface of its own — it is a line in the
                 * toolbar — so the ring goes on the field, and the field is
                 * given the radius the ring will follow.
                 */
                data-field
                className="w-full rounded-control bg-transparent text-h2-d font-semibold text-text-primary outline-none placeholder:text-text-disabled"
              />
              <SearchSuggestions
                rows={querySuggestions.rows}
                activeIndex={querySuggestions.activeIndex}
                onSelect={querySuggestions.accept}
                onHover={querySuggestions.hover}
              />
            </div>
          ) : null}

          <div
            data-topbar-actions
            className="ml-auto flex shrink-0 items-center gap-[2px] sm:gap-[7px]"
          >
            {search.isOpen ? (
              <>
                {/*
                  Exporting what you just narrowed down is the point of the
                  search: the results are the document you curated.
                */}
                <ExportMenu
                  onMarkdown={() => void handleExportMarkdown()}
                  onHtml={() => void handleExportHtml()}
                  onBook={() => void handleExportBook()}
                  onPdf={() => void handleExportPdf()}
                  triggerClassName={`${TOPBAR_ICON_ACTION_CLASS} hidden sm:grid`}
                />
                {/*
                  Asking is a separate act from searching: it costs a request to
                  the user's own agent and sends them the material, so it is a
                  button rather than something that happens while typing.
                */}
                <button
                  type="button"
                  disabled={!canAsk}
                  onClick={() => {
                    void askWorkspace();
                  }}
                  className={TOPBAR_ACTION_CLASS}
                >
                  {answer.isAsking ? '正在回答…' : '问一问'}
                </button>
                {/*
                  The scan answers "which documents contain these words"; the
                  agent answers "which of them are about it" (`F-IA-003`). It is
                  a button because it costs a request to the user's own agent,
                  and it is offered only when there is something to rank.
                */}
                {query.trim() !== '' && search.results.length + search.noteResults.length > 0 && (
                  <button
                    type="button"
                    aria-pressed={ranking.rows.length > 0}
                    onClick={() => {
                      if (ranking.rows.length > 0) {
                        ranking.clear();
                        setNearby(null);
                        return;
                      }
                      void rankResults(query);
                    }}
                    disabled={ranking.isRanking}
                    className={`${TOPBAR_ACTION_CLASS} ${
                      ranking.rows.length > 0
                        ? 'bg-brand-primary/10 text-brand-primary ring-1 ring-inset ring-brand-primary/25'
                        : ''
                    }`}
                  >
                    {ranking.isRanking
                      ? '正在排序…'
                      : ranking.rows.length > 0
                        ? '取消排序'
                        : '按相关度排'}
                  </button>
                )}
                {/*
                  The sentence in the box, said in the application's own words
                  (`F-IA-003` AC2): the reader types what they mean and gets
                  filters they can read, edit and keep.
                */}
                {search.query.trim() !== '' && (
                  <button
                    type="button"
                    onClick={() => translate.ask(search.query, todayDay)}
                    disabled={translate.isParsing}
                    className={TOPBAR_ACTION_CLASS}
                  >
                    {translate.isParsing ? '正在翻…' : '翻成筛选'}
                  </button>
                )}
                {/*
                  A query worth asking twice is worth keeping (`US14.9`), and the
                  rail is where it goes. The label says when this query already
                  is a view, so the same one is not saved under two names.
                */}
                {search.query.trim() !== '' && (
                  <button
                    type="button"
                    onClick={() => setIsSavingView(true)}
                    className={TOPBAR_ACTION_CLASS}
                  >
                    {activeView === null ? '保存为视图' : `视图「${activeView.name}」`}
                  </button>
                )}
                <button
                  type="button"
                  aria-label="关闭搜索"
                  onClick={search.close}
                  className={TOPBAR_ICON_ACTION_CLASS}
                >
                  <X size={16} />
                </button>
              </>
            ) : (
              <>
                {/*
                  Search belongs to the window chrome, so the journal card keeps
                  only the actions that are about this surface.
                */}
                <Link
                  to="/tasks"
                  aria-label="打开待办"
                  className={`${TOPBAR_ICON_ACTION_CLASS} md:hidden`}
                >
                  <ListTodo size={16} />
                </Link>
                <ExportMenu
                  onMarkdown={() => void handleExportMarkdown()}
                  onHtml={() => void handleExportHtml()}
                  onBook={() => void handleExportBook()}
                  onPdf={() => void handleExportPdf()}
                  triggerClassName={TOPBAR_ICON_ACTION_CLASS}
                />
                {/*
                  A review is the other thing a journal is for: not finding a
                  thing, but seeing what a stretch of time amounted to.
                */}
                <OverflowMenu
                  label="回顾"
                  icon={<Sparkles size={16} />}
                  triggerClassName={`${TOPBAR_ICON_ACTION_CLASS} hidden sm:grid`}
                  items={[
                    {
                      id: 'today',
                      label: '回顾今天',
                      onSelect: () => {
                        void reviewPeriod('今天', todayDay);
                      },
                    },
                    {
                      /*
                       * `F-LR-003` US3.4: the same date, another year. It sits
                       * with the other two because it is the same act — a
                       * review — with a different answer to "what period".
                       */
                      id: 'on-this-day',
                      label: '历史上的今天',
                      onSelect: () => {
                        void reviewOnThisDay();
                      },
                    },
                    {
                      id: 'week',
                      label: '回顾本周',
                      onSelect: () => {
                        void reviewPeriod('本周', weekStart);
                      },
                    },
                  ]}
                />
                <button
                  type="button"
                  aria-label="设置"
                  onClick={() => navigate('/settings')}
                  /*
                   * The prototype ends its toolbar with a compact identity chip.
                   * Here the chip opens settings: it keeps the visual rhythm and
                   * gives the page a settings entrance even when the rail folds
                   * away below the desktop breakpoint.
                   */
                  className="ml-[2px] hidden size-7 place-items-center rounded-[8px] text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary sm:grid"
                >
                  <Settings size={16} strokeWidth={1.6} aria-hidden="true" />
                </button>
                {/*
                  On a phone, the frequency of an action decides whether it gets
                  a permanent mark. Export, review and settings are all useful,
                  but none is needed on every glance; one menu keeps search and
                  selection legible beside the page name.
                */}
                <OverflowMenu
                  label="更多随记操作"
                  icon={<SlidersHorizontal size={16} />}
                  triggerClassName={`${TOPBAR_ICON_ACTION_CLASS} sm:hidden`}
                  items={[
                    {
                      id: 'export-markdown',
                      label: '导出为 Markdown',
                      onSelect: () => void handleExportMarkdown(),
                    },
                    {
                      id: 'export-html',
                      label: '导出为 HTML',
                      onSelect: () => void handleExportHtml(),
                    },
                    {
                      id: 'export-book',
                      label: '导出为书',
                      onSelect: () => void handleExportBook(),
                    },
                    {
                      id: 'export-pdf',
                      label: '导出为 PDF',
                      onSelect: () => void handleExportPdf(),
                    },
                    {
                      id: 'review-today',
                      label: '回顾今天',
                      onSelect: () => {
                        void reviewPeriod('今天', todayDay);
                      },
                    },
                    {
                      id: 'review-week',
                      label: '回顾本周',
                      onSelect: () => {
                        void reviewPeriod('本周', weekStart);
                      },
                    },
                    {
                      id: 'settings',
                      label: '设置',
                      onSelect: () => navigate('/settings'),
                    },
                  ]}
                />
              </>
            )}
            {/*
              Picking several entries is how a pile of fragments becomes one
              note (`F-IA-007`). It sits outside the search branch because it
              works in both views: narrow to a subject, then choose what belongs
              in the document.
            */}
            <button
              type="button"
              aria-pressed={isSelecting}
              aria-label="选择记录"
              onClick={() => {
                if (isSelecting) {
                  stopSelecting();
                  return;
                }
                setIsSelecting(true);
              }}
              className={`${TOPBAR_ACTION_CLASS} ${
                isSelecting ? 'bg-brand-primary/10 text-brand-primary ring-1 ring-inset ring-brand-primary/25' : ''
              }`}
            >
              <ListChecks size={13} strokeWidth={1.6} />
              <span className="hidden sm:inline">选择</span>
            </button>

          </div>
        </PageToolbar>

        <PageWithMargin
          data-page-body
          className={search.isOpen ? 'pb-24 pt-6' : 'pb-0 pt-8'}
          margin={
            search.isOpen ? undefined : (
              <JournalContextRail
                continued={continued}
                selected={
                  selectedEntry === null
                    ? null
                    : {
                        ref: selectedEntry,
                        related: related?.get(selectedEntry.entry.id) ?? [],
                      }
                }
                onDismissContinue={() => setDismissedContinue(continueSlug)}
                onPromote={(ref, target) => {
                  void promoteRecord(ref, target);
                }}
                onOpenRelated={(entryId) => {
                  /* The page already knows how to find a record by id (`ADR-0283`). */
                  const next = new URLSearchParams(searchParams);
                  next.set('entry', entryId);
                  setSearchParams(next);
                }}
              />
            )
          }
        >
          <div className="min-w-0" data-journal-layout ref={layoutRef}>
            {/*
              What the page is holding, and the two kinds the file itself
              distinguishes (`ADR-0283`). It sticks under the toolbar so the
              answer stays available while the stream scrolls, and it carries
              the date the toolbar used to — the day headings name past days,
              never today's full date.
            */}
            {!search.isOpen && (
              <div
                role="tablist"
                aria-label="随记类型"
                data-record-filter-row
                className="sticky top-[var(--app-toolbar-height)] z-20 mb-2 flex flex-wrap items-center gap-0.5 border-b border-border-subtle bg-bg-content pb-2.5 pt-1"
              >
                {RECORD_FILTERS.map((option) => {
                  const isActive = recordFilter === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      data-hit-target
                      onClick={() => setRecordFilter(option.id)}
                      className={`flex h-[26px] items-center gap-1.5 rounded-control px-2 text-label transition-colors ${
                        isActive ? ACTIVE_PILL_CLASS : 'text-text-secondary hover:bg-bg-ui hover:text-text-primary'
                      }`}
                    >
                      {option.label}
                      <span className="font-mono text-label tabular-nums text-text-disabled">
                        {filterCounts[option.id]}
                      </span>
                    </button>
                  );
                })}
                <span
                  className="ml-auto hidden items-baseline gap-1.5 pl-3 font-mono text-label tabular-nums text-text-disabled sm:inline-flex"
                  title={newestBucketPath ?? '尚未创建文件'}
                >
                  <strong className="font-medium text-text-secondary">今天</strong>
                  {today}
                </span>
              </div>
            )}

            {lastCapture !== null && !search.isOpen && (
              <div className="mb-5 sm:ml-[70px]">
                <CaptureNextStep
                  entry={lastCapture}
                  onPromote={(target) => {
                    void handleCapturePromotion(target);
                  }}
                  onDismiss={() => setLastCapture(null)}
                />
              </div>
            )}

        {/*
          AI failures are shown, not swallowed: each one names something the
          user can act on — start the bridge, install an agent — and the wording
          comes from the bridge, which knows what the browser cannot.
        */}
        {ai.error !== null && <PageNotice message={ai.error} onDismiss={ai.dismissError} />}

        {notice !== null && <PageNotice message={notice} onDismiss={() => setNotice(null)} />}

        {/*
          An answer belongs to the page, not to the search panel: a review is
          asked for with the panel closed, and an answer nobody can see is worse
          than no answer.
        */}
        {answer.answer !== null && (
          <WorkspaceAnswerCard
            turns={answer.turns}
            isAsking={answer.isAsking}
            onFollowUp={(question) => {
              void answer.followUp(question);
            }}
            onSave={() => {
              void saveAnswer();
            }}
            onAppend={() => setIsAppending(true)}
            onMakeTasks={
              reviewTasks.length === 0 ? undefined : () => setIsMakingTasks(true)
            }
            onDismiss={answer.clear}
          />
        )}

        {search.isOpen && (
          <>
            {query !== '' && (
              <p className="mb-4 text-small text-text-disabled">
                找到 {search.results.length} 条
              </p>
            )}
            {query === '' && tags.length > 0 && (
              <TagSuggestions tags={tags} onSelect={search.setQuery} />
            )}
            {/*
              Notes come first because they are whole documents: a page that
              answers the query is a better starting point than a line that
              mentions it. Entries follow, in the waterfall they live in.
            */}
            {/*
              The note section steps aside while a ranking is showing: the ranked
              list holds the notes too, and a note that appeared twice would make
              "which one is first" a question with two answers.
            */}
            {ranking.rows.length === 0 && displayedNotes.length > 0 && (
              <section className="mb-10" aria-label="文稿结果">
                <h2 className="text-label font-semibold text-text-secondary">
                  文稿 {displayedNotes.length} 篇
                </h2>
                <ul className="mt-2 space-y-0.5">
                  {displayedNotes.map((note) => (
                    <li key={note.id}>
                      {noteRow(note)}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}

        {!search.isOpen && !hasLoadedOnce && (
          <p className="mt-8 text-small text-text-disabled">正在读取…</p>
        )}

        {journal.error !== undefined && !search.isOpen && (
          <p role="alert" className="mt-8 text-small text-functional-error">
            读取失败：{journal.error.message}
          </p>
        )}

        {search.error !== undefined && search.isOpen && (
          <p role="alert" className="mt-8 text-small text-functional-error">
            搜索失败：{search.error.message}
          </p>
        )}

        {!search.isOpen && hasLoadedOnce && groups.length === 0 && (
          <p className="mt-10 text-small text-text-secondary">
            还没有记录。
          </p>
        )}

        {/*
          What the sentence became. Shown rather than run: a translation the
          reader cannot inspect is a search they cannot correct, and the filters
          are editable text the moment they are in the box.
        */}
        {search.isOpen && (translate.suggestion !== null || translate.problem !== '') && (
          <div className="mb-4 flex flex-wrap items-center gap-2 text-small text-text-secondary">
            {translate.suggestion === null ? (
              <span role="status" className="text-text-disabled">
                {translate.problem === 'refused'
                  ? '这句话不像是在找文稿，没有翻。'
                  : `agent 写的是「${translate.problemText}」，不是这个应用认识的筛选，没有采用。`}
              </span>
            ) : (
              <>
                <span>理解为</span>
                <code className="rounded-control bg-bg-ui px-2 py-1 font-mono text-label text-text-primary">
                  {translate.suggestion}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    search.setQuery(translate.suggestion ?? '');
                    translate.clear();
                  }}
                  className="inline-flex h-8 items-center justify-center rounded-[8px] bg-brand-primary px-4 text-ui font-medium text-on-accent"
                >
                  按这个找
                </button>
                <button
                  type="button"
                  onClick={translate.clear}
                  className="rounded-full px-3 py-1 text-label text-text-secondary hover:bg-bg-ui hover:text-text-primary"
                >
                  不用了
                </button>
              </>
            )}
          </div>
        )}

        {search.isOpen &&
          query !== '' &&
          groups.length === 0 &&
          search.noteResults.length === 0 &&
          meaning.rows.length === 0 && (
            <div>
              <p className="text-small text-text-secondary">没有找到匹配的记录。</p>
              {/*
                The words are what a scan needs. When there are none to match, the
                question is still a good one — "which of my notes is *about*
                this" — and the only thing that can answer it is a reader. The
                user's own agent is one, it costs a button rather than a
                subscription, and this is where the button goes (`F-IA-003`).
              */}
              <button
                type="button"
                disabled={meaning.isSearching || !canAskForMeaning}
                onClick={() => {
                  void findMeaning();
                }}
                className="mt-2 rounded-control bg-bg-ui px-3 py-1.5 text-small text-text-secondary transition-colors hover:text-text-primary disabled:opacity-60"
              >
                {meaning.isSearching ? '正在按意思找…' : '让 agent 按意思找找看'}
              </button>
            </div>
          )}

        {/*
          What the agent kept. Only what it named: the candidates were the whole
          index, so anything it did not mention is not "less relevant", it is
          everything else (`F-IA-003`).
        */}
        {search.isOpen && meaning.rows.length > 0 && (
          <section className="mt-6" aria-label="按意思找到">
            <p className="mb-3 text-label text-text-disabled">
              按意思找到 {meaning.rows.length} 条
              {meaning.agent === null || meaning.agent === ''
                ? ''
                : ` · 由 ${meaning.agent} 判断`}
              {meaning.readCount > 0 && ` · 读过工作区里的 ${meaning.readCount} 篇`}
            </p>
            <ul className={PAGE_LEDGER_CLASS}>
              {meaning.rows.map((row) => (
                <li key={row.key} className={`${PAGE_LEDGER_ROW_CLASS} py-3`}>
                  {row.reason !== '' && (
                    <p className="mb-1 text-label text-text-secondary">{row.reason}</p>
                  )}
                  <button
                    type="button"
                    onClick={() => openSearchResult(row.key)}
                    className="block w-full px-1 py-1 text-left transition-colors hover:text-brand-primary"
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
                </li>
              ))}
            </ul>
          </section>
        )}

        {/*
          A ranked list replaces the day groups while it is showing: a relevance
          order and a date order are two different answers to "what is here",
          and interleaving them would say neither. Notes and entries are mixed
          because the ranking is about the query, not about the file kind.
        */}
        {search.isOpen && ranking.rows.length > 0 && (
          <>
            <p className="mb-3 text-label text-text-disabled">
              按相关度排列
              {ranking.agent === null || ranking.agent === '' ? '' : ` · 由 ${ranking.agent} 判断`}
              {/*
                Said out loud, because a document that never spelled the query
                arriving in the results is exactly the kind of help that looks
                like a mistake when it is unexplained.
              */}
              {nearbyCount > 0 && ` · 还看了 ${nearbyCount} 条与它们相邻的记录`}
            </p>
            <div className="space-y-3">
              {ranking.rows.map((row) => {
                const note = rankedNotes.get(row.key);
                const entry = rankedEntries.get(row.key);

                return (
                  <div key={row.key}>
                    {row.reason !== '' && (
                      <p className="mb-1 text-label text-text-secondary">{row.reason}</p>
                    )}
                    {note !== undefined && (
                      <ul>
                        {noteRow(note)}
                        {!search.noteResults.some((hit) => hit.id === note.id) && (
                          <li className="px-2 text-label text-text-disabled">
                            没有出现「{query}」，是相邻的记录
                          </li>
                        )}
                      </ul>
                    )}
                    {entry !== undefined && (
                      <>
                        {!search.results.some((hit) => hit.entry.id === entry.entry.id) && (
                          <p className="mb-1 text-label text-text-disabled">
                            没有出现「{query}」，是相邻的记录
                          </p>
                        )}
                        {entryCard(entry)}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/*
          Not rendered at all while a ranking is showing: hiding it in CSS would
          leave a second copy of every card in the document, and a card carries
          the entry's identity in an attribute — two of them is a question
          nothing should have to answer.
        */}
        {ranking.rows.length === 0 && (
          <div className="mt-0 flex flex-col">
            {/*
              The older end is above the newest record (`ADR-0269`), so the
              control that loads more of it stands there.
            */}
            <div
              ref={sentinelRef}
              data-load-older
              className={`flex justify-center ${!search.isOpen ? 'order-1 pb-8' : 'order-3 pt-12'}`}
            >
              {!search.isOpen && hasMore && (
                <button
                  type="button"
                  onClick={loadOlder}
                  className="rounded-full px-4 py-1.5 text-small text-text-disabled hover:bg-bg-ui hover:text-text-primary"
                >
                  更早的记录
                </button>
              )}
            </div>

            {/*
              The stream is one painting layer (`ADR-0276`). A record's own
              controls carry `z-10` to lift a 24px hit target over its text, and
              a z-index inside an entry used to compete with the composer's slot
              directly: a checkbox from the record above was painted **over** the
              detached panel instead of being covered by it. Isolating the
              content makes every z-index in an entry local to the stream, so the
              slot above it — sticky, `z-[4]` — is always the top layer of the
              column.
            */}
            <div data-journal-stream className="order-2 isolate">
              {groups.map((group) => {
              // Folding is a way of reading the journal, so search results — which
              // are a flat answer to a question — are never folded.
              const isFolded = !search.isOpen && foldedDays.has(group.key);
              const heading =
                group.key === todayKey && !search.isOpen
                  ? `今天 · ${group.entries.length} 条随记`
                  : groupPeriod === 'month'
                    ? formatJournalMonth(group.key)
                    : formatJournalDay(group.key);

              return (
                <section key={group.key} className={group.key === todayKey ? '' : 'mb-5'}>
                  {/*
                    Today has a heading of its own like every other day: the
                    stream grows upward from its live end, so there is no page
                    title above today to carry the date instead.
                  */}
                  <h2 className="mb-3 sm:ml-[70px]">
                    <button
                      type="button"
                      aria-expanded={!isFolded}
                      onClick={() => toggleDay(group.key)}
                      data-hit-target
                      /*
                       * Centred, not baselined (`ADR-0273`): an icon has no
                       * baseline to sit on, so a baseline row dropped it below
                       * the date it belongs to. The mark also gets a 16px box of
                       * its own, so folding a day cannot nudge the heading.
                       */
                      /*
                       * 17px of text is under a finger's 24, and the heading has
                       * 12px of air beneath it before the first record, so the
                       * transparent ring reaches 4px instead of the default 3.
                       */
                      className="group/day flex items-center gap-2 text-caption font-medium uppercase tracking-[0.08em] text-text-secondary [--hit-ring:-4px] hover:text-text-primary"
                    >
                      {/*
                        The disclosure chevron appears on hover or keyboard focus:
                        a heading is read, and the control should not compete with
                        the date for attention.
                      */}
                      <span
                        data-hover-affordance
                        className="grid size-4 shrink-0 place-items-center text-text-disabled opacity-0 transition-opacity group-hover/day:opacity-100 group-focus-visible/day:opacity-100"
                      >
                        {isFolded ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
                      </span>
                      <span>{heading}</span>
                      {/*
                        A folded section still says what it holds; otherwise the
                        outline is just a list of dates to open one by one.
                      */}
                      {isFolded && (
                        <span className="text-caption font-normal normal-case tracking-normal text-text-disabled">
                          {summariseDay(group)}
                        </span>
                      )}
                    </button>
                  </h2>

                  {!isFolded && (
                    // The stream supplies its own vertical rhythm: each entry
                    // carries a time rail, dashed track and whitespace.
                    <div className="flex flex-col">
                      {group.entries.map((ref) => entryCard(ref))}
                    </div>
                  )}
                  </section>
                );
              })}
              {/*
                A filter with nothing in it is an answer, not an empty journal
                (`ADR-0283`): the way back to the whole stream stands beside it,
                because the reader chose the narrowing one click ago.
              */}
              {!search.isOpen && groups.length === 0 && streamEntries.length > 0 && (
                <div className="flex flex-col items-start gap-2 py-10 pl-[70px]">
                  <p className="text-small text-text-secondary">这个类型还没有记录。</p>
                  <button
                    type="button"
                    onClick={() => setRecordFilter('all')}
                    className="text-small font-medium text-brand-text hover:underline"
                  >
                    看全部
                  </button>
                </div>
              )}
            </div>

            {/*
              One composer, at the live end (`ADR-0269`). It sticks to the
              bottom of the column and detaches into a panel of its own once the
              reader has scrolled away from it (`ADR-0271`).

              The slot is the card's own paper (`bg-bg-content`) and its spacing
              is inside it (`pt-2`, not `mt-2`), because a sticky row that
              paints nothing is a window onto whatever scrolls behind it: at
              fifty pixels from the live end the composer is still the inline
              row, and the record under it — a checkbox, usually — showed through
              the box it was writing in. The paper is invisible at the live end,
              where there is nothing underneath, and opaque everywhere a row can
              travel under it (`ADR-0276`).
            */}
            {!search.isOpen && (
              <div
                data-composer-slot
                className="order-3 sticky bottom-0 z-[4] bg-bg-content pb-2 pt-2"
              >
                {/*
                  The way back, offered only while it is needed: the reader has
                  left the live end, so the composer is already detached, and
                  the end of the journal is somewhere off screen (`ADR-0271`).
                  It stands over the composer rather than in a corner, because
                  what it returns to is the composer.
                */}
                {isFloating && (
                  <button
                    type="button"
                    aria-label="回到最新"
                    title="回到最新"
                    data-return-to-live-end
                    onClick={(event) => {
                      scrollToLiveEnd();
                      /*
                       * A pointer press must not pull the phone's keyboard up;
                       * a key press should land the caret where the reader has
                       * just arrived.
                       */
                      if (event.detail === 0) {
                        setComposerFocusSignal((token) => token + 1);
                      }
                    }}
                    /*
                     * A pill with a word rather than a bare arrow (`ADR-0273`):
                     * a circle over a panel is a mystery until it is pressed,
                     * and this is the one control on the page that moves the
                     * reader somewhere they cannot see. It sits on the composer
                     * it belongs to, as light as a chip — a hairline and one
                     * shadow, no surface of its own.
                     */
                    className="absolute bottom-full left-1/2 mb-2.5 flex h-8 -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border border-border-subtle bg-bg-content pl-2.5 pr-3.5 text-label text-text-primary shadow-[0_10px_28px_-12px_rgba(0,0,0,0.35)] transition-colors hover:bg-bg-subtle"
                  >
                    <ArrowDown size={16} strokeWidth={1.6} aria-hidden="true" className="opacity-70" />
                    回到最新
                  </button>
                )}
                <JournalComposer
                  variant="inline"
                  isFloating={isFloating}
                  onSubmit={handleCompose}
                  isSaving={false}
                  disabled={!isReady}
                  focusSignal={composerFocusSignal}
                />
              </div>
            )}

            {/*
              The end of the journal's text, which is where somebody looking for a
              file that did not show up will arrive (`ADR-0188`).
            */}
            {!search.isOpen && (
              <div className="order-4">
                <UnreadableFilesNotice folder="journal" files={unreadable} />
              </div>
            )}
          </div>
        )}

        </div>
        </PageWithMargin>
      </div>

      <AppendToNoteDialog
        open={isAppending}
        onClose={() => setIsAppending(false)}
        onSelect={(slug, title) => {
          void appendAnswer(slug, title);
        }}
      />

      <QuickCaptureDialog
        open={quickCapture.isOpen}
        isSaving={quickCapture.isSaving}
        seed={quickCapture.seed}
        recent={recentCaptures}
        onClose={quickCapture.close}
        onSubmit={(content, source) => {
          void quickCapture.submit(content, source);
        }}
      />

      {/*
        One dialog for the whole page: a promotion is about the record the menu
        was opened from, and the menu is inside that record's card.
      */}
      <PromoteDialog
        open={promotion !== null}
        title={promotionTitleText}
        fromSelection={promotion?.selection !== null && promotion?.selection !== undefined}
        onClose={() => setPromotion(null)}
        onPromote={(target) => {
          void handlePromotion(target);
        }}
      />

      {/*
        A review's suggestions become work through a dialog, because the user
        chooses which lines are theirs to do — nothing is written until then
        (`F-LR-003` US3.3).
      */}
      <ReviewTasksDialog
        open={isMakingTasks}
        candidates={reviewTasks}
        onClose={() => setIsMakingTasks(false)}
        onCreate={(lines) => {
          void createReviewTasks(lines);
        }}
      />

      <SaveQueryDialog
        open={isSavingView}
        query={search.query.trim()}
        existing={activeView}
        onSave={(name, sort, group) => {
          void handleSaveView(name, sort, group);
        }}
        onClose={() => setIsSavingView(false)}
      />

      <ConsolidateDialog
        open={isConsolidating}
        count={selectedIds.size}
        isAsking={consolidation.isAsking}
        proposal={consolidation.proposal}
        note={consolidation.note}
        sourceCount={consolidation.sources.length}
        agent={consolidation.agent}
        onAsk={(instruction) => {
          consolidation.consolidate(
            selectedEntries.map((ref) => ({
              id: ref.entry.id,
              day: ref.entry.day,
              label: formatEntryStamp(ref.entry.createdAt),
              text: ref.entry.content,
            })),
            instruction,
          );
        }}
        onSave={consolidation.save}
        onClose={() => {
          consolidation.discard();
          setIsConsolidating(false);
        }}
      />

      <SaveTemplateDialog
        open={templateDraft !== null}
        onSave={(name) => {
          void handleSaveTemplate(name);
        }}
        onClose={() => setTemplateDraft(null)}
      />
    </PageShell>
  );
};

export default JournalPage;
