import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useDebounceFn, useInterval, useMemoizedFn, useRequest } from 'ahooks';
import { ArrowDown } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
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
import { useJournalExport } from '@/features/journal-export/use-journal-export';
import ExportMenu from '@/features/journal-export/components/ExportMenu';
import type { ExportBundle } from '@/features/journal-export/model/export-bundle';
import { useAiAssist } from '@/features/ai-assist/use-ai-assist';
import { suggestTagsPrompt } from '@/ai/prompts/suggest-tags-prompt';
import {
  readStoredSuggestions,
  writeStoredSuggestions,
  type StoredSuggestion,
} from '@/features/ai-assist/model/suggestion-store';
import { parseSuggestedTags } from '@/features/ai-assist/model/parse-suggested-tags';
import { useCommand } from '@/features/commands';
import { useDeclareChatContext } from '@/features/universal-chat/model/declared-context';
import type { ChatContextItem } from '@/features/universal-chat/model/context';
import UnreadableFilesNotice from '@/shared/components/UnreadableFilesNotice';
import QuickCaptureDialog from '@/features/quick-capture/components/QuickCaptureDialog';
import { useQuickCapture } from '@/features/quick-capture/hooks/use-quick-capture';
import { useCaptureRules } from '@/features/tag-rules/hooks/use-capture-rules';
import type { AppliedRules } from '@/features/tag-rules/model/tag-rules';
import {
  clipboardSeed,
  captureFromSelection,
  type CaptureOrigin,
} from '@/features/quick-capture/model/capture-seed';
import { readClipboardText } from '@/shared/lib/clipboard/read-clipboard-text';
import AttachmentMedia from '@/entities/attachment/ui/AttachmentMedia';
import {
  formatEntryStamp,
  formatJournalFocusStamp,
  toLocalDay,
} from '@/shared/lib/date/format-captured-at';
import {
  appendHeadlineTag,
  extractTagTokens,
  journalReference,
} from '@orgdown/orgdown-core';
import { findFirstUrl } from '@/shared/lib/text/find-first-url';
import { useOpenLink } from '@/shared/lib/org/use-open-link';
import { flushJournalEntries } from '@/widgets/journal-stream/model/entry-flush';
import PromoteDialog, {
  type PromotionTarget,
} from '@/features/promotion/components/PromoteDialog';
import { promotionTitle } from '@/features/promotion/model/promotion';
import { promote } from '@/features/promotion/model/promotion-writes';
import { useMyDay } from '@/features/task-views/store/my-day-context';
import { useTranscribe } from '@/features/voice-capture/hooks/use-transcribe';
import { appendTranscript } from '@/features/voice-capture/model/append-transcript';
import { transcriptIn } from '@/features/voice-capture/model/transcript-in';
import JournalComposer from '@/widgets/journal-stream/JournalComposer';
import JournalStreamEditor, {
  type JournalEntryTextSelection,
  type JournalStreamEditorHandle,
} from '@/widgets/journal-stream/JournalStreamEditor';
import JournalStreamSignals, {
  type JournalStreamSignal,
} from '@/widgets/journal-stream/JournalStreamSignals';
import { journalEntriesInTimelineOrder } from '@/widgets/journal-stream/model/journal-virtual-document';
import {
  PAGE_ICON_ACTION_CLASS as TOPBAR_ICON_ACTION_CLASS,
  PAGE_NOTICE_CLASS,
} from '@/shared/components/layouts/PageFrame';
import {
  SystemPageBody,
  SystemPageFrame,
  SystemPageToolbar,
} from '@/shared/components/layouts/SystemPageFrame';
import { useOpenDocuments } from '@/features/open-documents';
import JournalContextRail from '@/widgets/journal-stream/JournalContextRail';

/** Buckets read for the first paint. */
const INITIAL_BUCKETS = 4;

/** Buckets appended when the user scrolls past the end of what is loaded. */
const BUCKET_BATCH = 4;

/** How near the top edge keeps the reader inside the older-history loading zone. */
const OLDER_LOAD_EDGE = 160;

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

/** How far below the toolbar the reading focus sits. */
const JOURNAL_FOCUS_LINE = 120;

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
 * Keys that ask for history when the stream is already at its loaded top.
 *
 * A scroll key at a real scroll boundary produces no `scroll` event, so the
 * boundary alone cannot re-arm history loading. These are the keys that still
 * mean "there should be something above this".
 */
const OLDER_INTENT_KEYS: ReadonlySet<string> = new Set([
  'PageUp',
  'Home',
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
 * The journal page.
 *
 * This file is composition only. Each responsibility lives in its own slice:
 * capture in `features/quick-capture` and `widgets/journal-stream`, output in
 * `features/journal-export`, configuration in `features/journal-settings`, and
 * storage in the workspace provider. See `docs/architecture/module-map.md` for
 * how the rest of the product is laid out.
 *
 * @returns The rendered page.
 */
const JournalPage = () => {
  const { storage, status, settings } = useWorkspace();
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
  const speech = useTranscribe();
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
  /** The reader's local day, shared by the toolbar and the stream gutter. */
  const [todayDay, setTodayDay] = useState(() => toLocalDay(new Date()));
  useInterval(() => {
    const next = toLocalDay(new Date());
    setTodayDay((current) => (current === next ? current : next));
  }, 60_000);
  /**
   * Something the user should know and can act on: a blocked print window, a
   * link whose target is gone.
   */
  const [notice, setNotice] = useState<string | null>(null);
  /** Entry opened from a link, highlighted until the user looks away. */
  const [highlightedEntryId, setHighlightedEntryId] = useState<string | null>(null);
  /** A selection inside one record that the chat may read. */
  const [streamTextSelection, setStreamTextSelection] =
    useState<JournalEntryTextSelection | null>(null);
  /** Bumped when the toolbar asks for the caret, so the composer reacts. */
  const [composerFocusSignal, setComposerFocusSignal] = useState(0);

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
      const tags = await repository.tags();
      return {
        buckets,
        entries,
        tags,
        unreadable,
        readBucketCount: Math.min(visibleBuckets, buckets.length),
      };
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
  const exporter = useJournalExport(
    storage,
    settings.exportLayout ?? DEFAULT_EXPORT_LAYOUT,
    {
      // And an HTML export renders in a theme a plugin contributed (`ADR-0160`).
      themes: contributedThemesOf(plugins),
    },
  );
  const ai = useAiAssist();

  /**
   * One-shot page requests carried in the address. Entry navigation and compose
   * focus remain; query parameters belong to the retired journal search.
   */
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedEntry = searchParams.get('entry') ?? '';
  /** A rail action that arrives ready to write rather than merely on the page. */
  const requestedCompose = searchParams.get('compose') ?? '';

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

  useEffect(() => {
    if (speech.error !== null) {
      setNotice(speech.error);
    }
  }, [speech.error]);

  /*
   * `useMemoizedFn` keeps these handlers stable while still calling the latest
   * closure, which matters because the request objects change identity on every
   * render and would otherwise churn through every child's props.
   */
  const reload = useMemoizedFn(() => {
    void journal.refresh();
  });

  const captureContent = useMemoizedFn(
    async (content: string, context: CaptureContext = {}) => {
      /*
       * An entry that is still being written must reach the file before the
       * next capture is appended (`ADR-0291`).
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
      return written;
    },
  );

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

  const chatContext = useMemo<readonly ChatContextItem[]>(() => {
    const items: ChatContextItem[] = [];

    if (
      streamTextSelection !== null &&
      streamTextSelection.text.trim() !== ''
    ) {
      const text = streamTextSelection.text.trim();
      items.push({
        id: `stream-selection:${streamTextSelection.ref.entry.id}:${streamTextSelection.from}:${streamTextSelection.to}`,
        label: `选中的 ${text.split('\n').length} 行`,
        size: text.replace(/\s/gu, '').length,
        sources: [
          {
            reference: journalReference(streamTextSelection.ref.entry.id),
            label: `${streamTextSelection.ref.entry.content.split('\n')[0] ?? ''} · 选中的一段`,
            day: streamTextSelection.ref.entry.day,
            text,
          },
        ],
      });
    }

    return items;
  }, [streamTextSelection]);

  useDeclareChatContext(chatContext);

  /**
   * Names the entries a capture can point back to.
   *
   * A reference stores identity, not text, so the label the user reads is
   * resolved from the entries on screen; one that is not loaded yet still has a
   * reference, and the card falls back to saying so.
   */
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

  /** Follows a link, whether it was written for reading or opened in the editor. */
  const openLink = useOpenLink();

  /** The record whose promotion dialog is open, and the text it is about. */
  const [promotion, setPromotion] = useState<{
    readonly ref: JournalEntryRef;
    readonly selection: string | null;
  } | null>(null);
  /** What the open promotion would name what it creates. */
  const promotionTitleText =
    promotion === null
      ? ''
      : promotionTitle({ content: promotion.ref.entry.content, selection: promotion.selection });

  /**
   * Sends a record somewhere, without touching what was written (`F-CI-001` US4).
   *
   * The three destinations live in the promotion feature.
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

      const present = new Set(
        extractTagTokens(ref.entry.content, {
          firstLineIsHeadlineFragment: true,
        }).map((tag) => tag.name),
      );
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
  const unreadable = journal.data?.unreadable ?? [];
  const hasMore = buckets.length > visibleBuckets;
  /** The page's own box, from which the scrolling column is found. */
  const layoutRef = useRef<HTMLDivElement>(null);
  /** Prevents one sentinel crossing from asking for several batches at once. */
  const olderLoadPendingRef = useRef(false);
  /**
   * Whether the reader is filling history from the loaded top edge.
   *
   * This is intent, not the current `scrollTop`. Prepending history with
   * `preserveViewport` deliberately moves `scrollTop` down by the inserted
   * height; checking the physical offset immediately afterwards would therefore
   * stop a reader who is still moving upward on the previous page boundary.
   */
  const olderAutoLoadRef = useRef(false);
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
  /** Whether the reader is far enough back to offer a return to the live end. */
  const [isAwayFromLiveEnd, setIsAwayFromLiveEnd] = useState(false);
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

  /** The CodeMirror element that owns the stream's scroll gesture. */
  const journalScrollport = useMemoizedFn((): HTMLElement | null => {
    const root = layoutRef.current;
    if (root === null) {
      return null;
    }
    return root.querySelector<HTMLElement>(
      '[data-journal-single-editor] .cm-scroller',
    );
  });

  /** Loads older buckets while preserving CodeMirror's scroll snapshot. */
  const loadOlder = useMemoizedFn(() => {
    if (olderLoadPendingRef.current || !hasMore) {
      return;
    }
    const scroller = journalScrollport();
    /*
     * A continued request keeps the intent from the request that put the
     * reader at the edge. The first request arms it from the actual offset.
     */
    if (!olderAutoLoadRef.current) {
      olderAutoLoadRef.current =
        scroller !== null && scroller.scrollTop <= OLDER_LOAD_EDGE;
    }
    olderLoadPendingRef.current = true;
    setVisibleBuckets((count) => count + BUCKET_BATCH);
  });

  /*
   * The completed request releases the gate. Keeping this tied to the snapshot
   * rather than the scroll event means a failed or superseded render cannot
   * permanently stop history at the first batch boundary.
   */
  useEffect(() => {
    const snapshot = journal.data;
    if (snapshot === undefined) {
      return;
    }
    const requested = Math.min(visibleBuckets, snapshot.buckets.length);
    if (snapshot.readBucketCount >= requested) {
      olderLoadPendingRef.current = false;
      if (!olderAutoLoadRef.current || !hasMore) {
        olderAutoLoadRef.current = false;
        return;
      }
      /*
       * Prepending content changes the height map but does not necessarily
       * produce another scroll event. The reader asked for history, so keep
       * filling until either the history ends or they move back down.
       */
      const frame = requestAnimationFrame(() => {
        if (olderAutoLoadRef.current) {
          loadOlder();
        }
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [
    hasMore,
    journal.data,
    journalScrollport,
    loadOlder,
    visibleBuckets,
  ]);

  useEffect(() => {
    if (journal.error !== undefined) {
      olderLoadPendingRef.current = false;
      olderAutoLoadRef.current = false;
    }
  }, [journal.error]);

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
   * In the one-editor renderer the sentinel lives outside CodeMirror's own
   * scrollport, so an IntersectionObserver rooted on the page can never see it.
   * Load the next batch when the editor reaches its top instead. The insertion
   * is mapped by CodeMirror itself, so no DOM anchor correction is needed.
   */
  useEffect(() => {
    if (!hasLoadedOnce || !hasMore) {
      return;
    }
    const scroller = journalScrollport();
    if (scroller === null) {
      return;
    }
    let armed = false;
    const arm = requestAnimationFrame(() => {
      armed = true;
    });
    const loadAtTop = (): void => {
      if (!armed || olderLoadPendingRef.current) {
        return;
      }
      if (scroller.scrollTop <= OLDER_LOAD_EDGE) {
        loadOlder();
      }
    };
    const loadOnIntent = (event: WheelEvent | KeyboardEvent): void => {
      if (!armed || olderLoadPendingRef.current || scroller.scrollTop > OLDER_LOAD_EDGE) {
        return;
      }
      if (event instanceof WheelEvent) {
        if (event.deltaY >= 0) {
          return;
        }
      } else if (!OLDER_INTENT_KEYS.has(event.key)) {
        return;
      }
      loadOlder();
    };
    scroller.addEventListener('scroll', loadAtTop, { passive: true });
    /*
     * At `scrollTop = 0` the browser has nowhere to move and emits no scroll
     * event. Wheel and PageUp/Home are still an explicit request for what is
     * above the loaded prefix, so they can open the next batch themselves.
     */
    scroller.addEventListener('wheel', loadOnIntent, { passive: true });
    scroller.addEventListener('keydown', loadOnIntent);
    return () => {
      cancelAnimationFrame(arm);
      scroller.removeEventListener('scroll', loadAtTop);
      scroller.removeEventListener('wheel', loadOnIntent);
      scroller.removeEventListener('keydown', loadOnIntent);
    };
  }, [
    hasLoadedOnce,
    hasMore,
    journalScrollport,
    loadOlder,
  ]);

  /*
   * The reader's place, read against the scrolling column rather than the
   * window (`shared/lib/dom/scrollport.ts`). Two facts come out of it: whether
   * a new record should be followed, and whether the composer has been left
   * behind at the end of the stream (`ADR-0269`).
   */
  useEffect(() => {
    const scroller = journalScrollport();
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
        /*
         * Going back down is the one gesture that ends a history fill. The
         * inserted content stays loaded; only the automatic continuation
         * stops.
         */
        if (direction === 'toward-live-end') {
          olderAutoLoadRef.current = false;
        }
        readerMovedRef.current = false;
      }

      setIsAwayFromLiveEnd(distance > LIVE_END_DISTANCE);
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
        olderAutoLoadRef.current = false;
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
      if (towardLiveEnd) {
        olderAutoLoadRef.current = false;
      }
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
  }, [hasLoadedOnce, journalScrollport]);

  /**
   * Takes the reader back to the live end.
   *
   * The journal is long, and once the reader has scrolled away from the
   * composer the only way back is dragging the scrollbar to a place they cannot
   * see. The offer appears exactly when it is needed — the same condition that
   * detaches the composer (`ADR-0271`).
   */
  const scrollToLiveEnd = useMemoizedFn(() => {
    const scroller = journalScrollport();
    if (scroller === null) {
      return;
    }
    readerMovedRef.current = true;
    readerDirectionRef.current = 'toward-live-end';
    olderAutoLoadRef.current = false;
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
    const scroller = journalScrollport();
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
  }, [journal.data, journalScrollport, pinToLiveEnd]);

  /*
   * An editor mounts when its row comes near the window, and a mounted row can
   * be a few pixels taller than the reading it replaces. A reader parked at the
   * live end is looking at the last record, not at a scroll offset, so the
   * bottom stays the bottom when the stream grows underneath it (`ADR-0291`).
   * Nobody who has scrolled away is moved: the scroll listener has already
   * cleared `atLiveEndRef`.
   */
  useEffect(() => {
    const scroller = journalScrollport();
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
      if (positionKeyRef.current !== LIVE_END || !atLiveEndRef.current) {
        return;
      }
      pinToLiveEnd(scroller);
    });
    observer.observe(stream);
    return () => observer.disconnect();
  }, [journalScrollport, pinToLiveEnd]);

  /*
   * A bucket is not a day: one file can hold records captured on several later
   * days. The reading order therefore comes from `:CREATED:`, not from
   * reversing the carrier and then reversing each bucket.
   */
  const streamEntries = useMemo(
    () => journalEntriesInTimelineOrder(journal.data?.entries ?? []),
    [journal.data],
  );

  const streamSignals = useMemo<readonly JournalStreamSignal[]>(
    () =>
      streamEntries.flatMap((ref) => {
        const suggestedTags = suggestions.get(ref.entry.id)?.tags ?? [];
        const rule = ruleNotes.get(ref.entry.id);
        return suggestedTags.length === 0 && rule === undefined
          ? []
          : [{ ref, suggestedTags, rule }];
      }),
    [ruleNotes, streamEntries, suggestions],
  );

  /** The record nearest the toolbar's reading line. */
  const [focusedEntryId, setFocusedEntryId] = useState<string | null>(null);
  const focusedEntryIdRef = useRef<string | null>(null);
  const focusedEntry = useMemo(() => {
    if (focusedEntryId !== null) {
      const found = streamEntries.find((ref) => ref.entry.id === focusedEntryId);
      if (found !== undefined) {
        return found;
      }
    }
    return streamEntries[streamEntries.length - 1] ?? null;
  }, [focusedEntryId, streamEntries]);
  const focusLabel =
    focusedEntry === null
      ? ''
      : formatJournalFocusStamp(focusedEntry.entry.createdAt, todayDay);

  /** The stream's one editor. */
  const journalStreamEditorRef = useRef<JournalStreamEditorHandle>(null);
  /*
   * A margin is only a column when it has something to show. Reserving its
   * width for a rail that renders null leaves a large inactive strip beside the
   * stream, so the reading column keeps the whole measure until there is a
   * continuing document to show.
   */
  const hasContextRail = continued !== null;

  /*
   * The toolbar's clock follows what the reader is looking at. The DOM walk is
   * coalesced into one animation frame, and state changes only when the focused
   * entry changes.
   */
  useEffect(() => {
    const scroller = journalScrollport();
    if (scroller === null) {
      return;
    }

    let frame: number | null = null;
    const readFocus = (): void => {
      if (frame !== null) {
        return;
      }
      frame = requestAnimationFrame(() => {
        frame = null;
        const focusY =
          scroller.getBoundingClientRect().top +
          Math.min(JOURNAL_FOCUS_LINE, scroller.clientHeight * 0.3);
        const rows = [
          ...scroller.querySelectorAll<HTMLElement>('[data-journal-entry]'),
        ];
        const atFocus = rows.find(
          (row) => row.getBoundingClientRect().bottom >= focusY,
        );
        const last = rows[rows.length - 1];
        const nextId =
          atFocus?.getAttribute('data-journal-entry-id') ??
          last?.getAttribute('data-journal-entry-id') ??
          null;
        if (nextId === focusedEntryIdRef.current) {
          return;
        }
        focusedEntryIdRef.current = nextId;
        setFocusedEntryId(nextId);
      });
    };

    readFocus();
    scroller.addEventListener('scroll', readFocus, { passive: true });
    const content = scroller.querySelector('.cm-content');
    const resizeObserver =
      content !== null && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(readFocus)
        : null;
    if (content !== null) {
      resizeObserver?.observe(content);
    }
    return () => {
      scroller.removeEventListener('scroll', readFocus);
      resizeObserver?.disconnect();
      if (frame !== null) {
        cancelAnimationFrame(frame);
      }
    };
  }, [journalScrollport, streamEntries]);

  /**
   * Reads an entry after its pending stream writes have landed.
   *
   * A menu action must act on the sentence currently on screen, not the copy
   * the page received before the last keystroke.
   */
  const currentStreamEntry = useMemoizedFn(async (
    ref: JournalEntryRef,
  ): Promise<JournalEntryRef> => {
    await journalStreamEditorRef.current?.flush();
    const content = journalStreamEditorRef.current?.contentOf(ref);
    return content === null || content === undefined
      ? ref
      : { ...ref, entry: { ...ref.entry, content } };
  });

  /** Adds one accepted tag to the live text, then retires that suggestion. */
  const acceptStreamTag = useMemoizedFn(
    async (ref: JournalEntryRef, tag: string): Promise<void> => {
      const current = await currentStreamEntry(ref);
      await handleSave(current, appendHeadlineTag(current.entry.content, tag));
      dismissSuggestion(current, tag);
    },
  );

  /**
   * Finds the record that owns an attachment path in the live editor text.
   *
   * Attachment widgets call back with only the path. Resolving it against the
   * mapping layer, after pending writes flush, keeps transcription attached to
   * the record the user actually sees even when its file content changed.
   */
  const streamEntryForAttachment = useMemoizedFn(
    async (path: string): Promise<JournalEntryRef | null> => {
      await journalStreamEditorRef.current?.flush();
      const marker = `[[file:${path}`;
      return (
        streamEntries.find((ref) => {
          const content =
            journalStreamEditorRef.current?.contentOf(ref) ?? ref.entry.content;
          return content.includes(marker);
        }) ?? null
      );
    },
  );

  /** Writes a recording's transcript back into the record that links it. */
  const transcribeStreamAttachment = useMemoizedFn(
    async (path: string): Promise<void> => {
      const ref = await streamEntryForAttachment(path);
      if (ref === null) {
        return;
      }
      const text = await speech.transcribe(path);
      if (text === null) {
        return;
      }
      const current = await currentStreamEntry(ref);
      await handleSave(
        current,
        appendTranscript(current.entry.content, path, text),
      );
    },
  );

  /*
   * Media is rendered through the same attachment component as a note. The
   * source record is resolved by the link it contains, so transcription writes
   * back to the correct file without introducing a second editor.
   */
  const renderStreamAttachment = useMemoizedFn(
    (path: string, label: string | null) => {
      const source =
        streamEntries.find((ref) =>
          ref.entry.content.includes(`[[file:${path}`),
        ) ?? null;
      return (
        <AttachmentMedia
          path={path}
          label={label}
          captions={
            source === null
              ? null
              : transcriptIn(source.entry.content, path)
          }
          onTranscribe={
            source === null
              ? undefined
              : () => {
                  void transcribeStreamAttachment(path);
                }
          }
          isTranscribing={speech.isRunning}
        />
      );
    },
  );

  const exportTitle = 'OrgDown 随记';

  /** Gathers every journal bucket into one export document. */
  const collectExportBundle = useMemoizedFn(async (): Promise<ExportBundle> => {
    return {
      entries: await repository.readEntries(await repository.listBuckets()),
      notes: [],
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
    run: () => loadOlder(),
  });

  return (
    <SystemPageFrame
      archetype="stream"
      title="随记"
      mode={hasContextRail ? 'default' : 'compact'}
      fill
    >
      <div
        data-journal-page-layout={hasContextRail ? 'with-context' : 'compact'}
        className="flex min-h-full w-full flex-col"
      >
        {/*
          The destination is already named by the rail. This strip carries only
          the controls and live state that belong to the stream (`ADR-0298`).
        */}
        <SystemPageToolbar
          className="h-[var(--app-toolbar-height)]"
          contentClassName="h-full flex-nowrap gap-2 sm:gap-3"
        >
          {focusLabel !== '' && (
            <time
              dateTime={focusedEntry?.entry.createdAt}
              data-journal-focus-time
              className="max-w-44 shrink-0 truncate font-mono text-caption tabular-nums text-text-disabled"
              title="当前阅读位置"
            >
              {focusLabel}
            </time>
          )}

          <div
            data-topbar-actions
            className="ml-auto flex shrink-0 items-center gap-[2px] sm:gap-[7px]"
          >
            <ExportMenu
              onMarkdown={() => void handleExportMarkdown()}
              onHtml={() => void handleExportHtml()}
              onBook={() => void handleExportBook()}
              onPdf={() => void handleExportPdf()}
              triggerClassName={TOPBAR_ICON_ACTION_CLASS}
            />
          </div>
        </SystemPageToolbar>

        <SystemPageBody
          fill
          className="min-h-0 flex-1 pb-0 pt-0"
          margin={
            hasContextRail ? (
                <JournalContextRail
                  continued={continued}
                  selected={null}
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
            ) : (
                /*
                 * Keep the reading-plus-margin composition mounted even while
                 * the rail is empty. Switching component branches after the
                 * first selection would remount every editor under the pointer
                 * and discard the user's second click.
                 */
                <></>
            )
          }
          marginVisible={hasContextRail}
        >
          <div
            className="flex h-full min-h-0 min-w-0 flex-col"
            data-journal-layout
            ref={layoutRef}
          >
        {/*
          AI failures are shown, not swallowed: each one names something the
          user can act on — start the bridge, install an agent — and the wording
          comes from the bridge, which knows what the browser cannot.
        */}
        {ai.error !== null && <PageNotice message={ai.error} onDismiss={ai.dismissError} />}

        {notice !== null && <PageNotice message={notice} onDismiss={() => setNotice(null)} />}

        {!hasLoadedOnce && (
          <p className="mt-8 text-small text-text-disabled">正在读取…</p>
        )}

        {journal.error !== undefined && (
          <p role="alert" className="mt-8 text-small text-functional-error">
            读取失败：{journal.error.message}
          </p>
        )}

        {hasLoadedOnce && streamEntries.length === 0 && (
          <p className="mt-10 text-small text-text-secondary">
            还没有记录。
          </p>
        )}

        <div className="mt-0 flex min-h-0 flex-1 flex-col">
          <div data-journal-stream className="isolate min-h-0 flex-1">
            <div className="relative h-full min-h-0">
              <JournalStreamEditor
                ref={journalStreamEditorRef}
                entries={streamEntries}
                onSave={handleSave}
                showGutter={settings.showEditorGutter !== false}
                alwaysShowFoldGutter={
                  settings.alwaysShowFoldGutter === true
                }
                editorMode={settings.editorMode ?? DEFAULT_EDITOR_MODE}
                renderValues={settings.renderValues === true}
                renderAttachment={renderStreamAttachment}
                onOpenLink={openLink}
                highlightedEntryId={highlightedEntryId}
                todayDay={todayDay}
                onEntrySelection={setStreamTextSelection}
              />
              <JournalStreamSignals
                signals={streamSignals}
                onAcceptTag={(ref, tag) => {
                  void acceptStreamTag(ref, tag);
                }}
              />
            </div>
          </div>

          <div
            data-composer-slot
            className="relative z-[4] shrink-0 bg-bg-content pb-2 pt-0"
          >
            {isAwayFromLiveEnd && (
              <button
                type="button"
                aria-label="回到最新"
                title="回到最新"
                data-return-to-live-end
                onClick={(event) => {
                  scrollToLiveEnd();
                  if (event.detail === 0) {
                    setComposerFocusSignal((token) => token + 1);
                  }
                }}
                className="absolute bottom-full left-1/2 mb-2.5 flex h-8 -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border border-border-subtle bg-bg-content pl-2.5 pr-3.5 text-label text-text-primary shadow-floating transition-colors hover:bg-bg-ui-hover"
              >
                <ArrowDown size={16} strokeWidth={1.6} aria-hidden="true" className="opacity-70" />
                回到最新
              </button>
            )}
            <JournalComposer
              onSubmit={handleCompose}
              isSaving={false}
              disabled={!isReady}
              focusSignal={composerFocusSignal}
              todayDay={todayDay}
            />
          </div>

          <div>
            <UnreadableFilesNotice folder="journal" files={unreadable} />
          </div>
        </div>

        </div>
        </SystemPageBody>
      </div>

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

    </SystemPageFrame>
  );
};

export default JournalPage;
