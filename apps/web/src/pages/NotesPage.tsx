import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useMemoizedFn, useRequest } from 'ahooks';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowDownWideNarrow,
  ArrowUpAZ,
  Check,
  ChevronRight,
  Clock,
  Download,
  FolderOpen,
  LayoutGrid,
  List,
  Pin,
  PinOff,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from 'lucide-react';
import { expandTemplate, readTemplateBlanks, type TemplateBlank } from '@orgdown/orgdown-core';
import {
  useAttachmentRepository,
  useEditHistory,
  useNoteRepository,
  useWorkspaceRevision,
} from '@/app/providers/use-workspace-repositories';
import { useWorkspace } from '@/app/providers/workspace-context';
import { useCommand } from '@/features/commands';
import { useOpenDocuments } from '@/features/open-documents';
import { noteCardOf, type NoteCard as NoteCardModel } from '@/features/notes-grid/model/note-card';
import {
  EMPTY_NOTE_FILTER,
  filterNotes,
  isFiltering,
  noteStatusCounts,
  noteTagCounts,
  toggleStatus,
  toggleTag,
  type NoteFilter,
} from '@/features/notes-grid/model/filter-notes';
import NoteCard from '@/features/notes-grid/components/NoteCard';
import { statusLabelOf } from '@/entities/note/model/note-status';
import { formatRelativeTime } from '@/shared/lib/date/format-relative-time';
import { readableText } from '@/shared/lib/text/preview';
import { sortNotes } from '@/features/notes-grid/model/sort-notes';
import OverflowMenu, { type OverflowMenuItem } from '@/shared/components/OverflowMenu';
import { DEFAULT_EXPORT_LAYOUT } from '@orgdown/orgdown-export';
import ImportNotesDialog, {
  type ImportOutcome,
  type ImportProgress,
} from '@/features/note-import/components/ImportNotesDialog';
import { rewriteMediaLinks, type ImportPlan } from '@/features/note-import/model/import-notes';
import { createPluginReaders } from '@/features/note-import/model/plugin-importers';
import { usePluginStore } from '@/features/plugins/store/plugin-store';
import { exportToHtmlDocument } from '@/features/journal-export/model/export-to-html';
import { exportToMarkdown } from '@/features/journal-export/model/export-to-markdown';
import { downloadText } from '@/shared/lib/dom/download-text';
import { downloadBytes } from '@/shared/lib/dom/download-bytes';
import { exportBookToEpub, exportNoteArchive } from '@orgdown/orgdown-export';
import { attachmentLoader } from '@/features/journal-export/model/attachment-loader';
import { useTemplates } from '@/features/templates/hooks/use-templates';
import TemplateBlanksDialog from '@/features/templates/components/TemplateBlanksDialog';
import type { TemplateSummary } from '@/features/templates/model/templates';
import UnreadableFilesNotice from '@/shared/components/UnreadableFilesNotice';
import type { NotesSort } from '@/shared/lib/settings/notes-sort';
import type { NotesLayout } from '@/shared/lib/settings/workspace-settings';
import {
  PAGE_ICON_ACTION_CLASS,
  PageBody,
  PageIdentity,
  PageShell,
  PageToolbar,
} from '@/shared/components/layouts/PageFrame';
import { ACTIVE_PILL_CLASS, QUIET_CHOICE_CLASS } from '@/shared/components/ui/surface';
import { isImeComposing } from '@/shared/lib/dom/ime';

interface NoteLedgerRowProps {
  /** The note, as the card model has already arranged it. */
  readonly card: NoteCardModel;
  /** When the carrier says the file was last written, or `undefined`. */
  readonly modifiedAt: number | undefined;
  /** Whether this row is one of the workspace's favourites. */
  readonly pinned?: boolean;
  /** Takes the note out of the favourites, when it is one. */
  readonly onTogglePin?: () => void;
}

/**
 * One document in the ledger (`ADR-0277`).
 *
 * The prototype's row is a line of a ledger, not a card: a reading-face title,
 * the opening of the text, and the facts a person scanning for "which one"
 * actually uses — how long it is, when it was touched, what it is about. The
 * title is the link's name (`ADR-0144`); the rest is what the eye gets.
 *
 * @param props - Component props.
 * @returns The rendered row.
 */
const NoteLedgerRow = ({ card, modifiedAt, pinned = false, onTogglePin }: NoteLedgerRowProps) => (
  <li className="group relative">
    <Link
      to={`/notes/${card.slug}`}
      aria-label={card.title}
      data-note-surface="list"
      className="flex min-w-0 items-center gap-3 rounded-[12px] border border-border-content/65 bg-bg-content/90 px-4 py-3 shadow-card backdrop-blur-sm transition-[background-color,border-color,transform,box-shadow] hover:-translate-y-px hover:border-border-default hover:bg-bg-content hover:shadow-content"
    >
      <div className="min-w-0 flex-1">
        <h2 className="line-clamp-1 font-content-serif text-h2-d font-medium text-text-primary">
          {card.title}
        </h2>
        {/*
          What is *in* the note, not just what it is called: a list of names
          answers "which one" only for the notes somebody already remembers
          (`ADR-0144`). Two lines at most, because a list is scanned.
        */}
        {card.excerpt !== '' && (
          <p className="mt-1 line-clamp-2 text-small text-text-secondary">
            {card.excerpt}
          </p>
        )}
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-text-disabled">
          <span className="tabular-nums">{card.length.toLocaleString('zh-CN')} 字</span>
          {modifiedAt !== undefined && <span>{formatRelativeTime(modifiedAt)}</span>}
          {card.tags[0] !== undefined && (
            <span className="text-brand-primary">#{card.tags[0]}</span>
          )}
          {/*
            Only when the file says: a note that declares nothing is not a
            draft, and inventing a chip for it would be a claim (`ADR-0027`).
          */}
          {card.status !== null && <span>{statusLabelOf(card.status)}</span>}
        </p>
      </div>
      <ChevronRight size={14} aria-hidden="true" className="shrink-0 text-text-disabled" />
    </Link>
    {pinned && (
      <button
        type="button"
        aria-label={`取消固定：${card.title}`}
        title="取消固定"
        onClick={onTogglePin}
        className="absolute right-10 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-text-disabled transition-colors hover:bg-bg-ui hover:text-text-primary"
      >
        <PinOff size={16} />
      </button>
    )}
  </li>
);

/**
 * The note list (`F-OE-005`).
 *
 * Notes are files under `notes/`; this page is a view over them. Creating one
 * is typing a title, in the same spirit as capturing an entry: no dialog, no
 * required fields beyond the thing you already have in mind.
 *
 * @returns The rendered page.
 */
const NotesPage = () => {
  const repository = useNoteRepository();
  const attachments = useAttachmentRepository();
  const { status, settings, updateSettings } = useWorkspace();
  const documents = useOpenDocuments();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedNew = searchParams.get('new') ?? '';
  const [title, setTitle] = useState('');
  const titleInput = useRef<HTMLInputElement | null>(null);
  /** Which template a new note starts from, by path; `''` means a blank note. */
  const [selectedTemplate, setSelectedTemplate] = useState('');
  /**
   * The template waiting for its blanks (`ADR-0195`), if any.
   *
   * The note is created only once the questions are answered: a cancelled
   * template leaves the title in the box rather than creating the empty note the
   * user was trying to avoid.
   */
  const [asking, setAsking] = useState<{
    readonly template: TemplateSummary;
    readonly blanks: readonly TemplateBlank[];
  } | null>(null);
  /** What the list is narrowed to (`F-OE-005`). */
  const [filter, setFilter] = useState<NoteFilter>(EMPTY_NOTE_FILTER);
  /** Whether the lower-frequency tag vocabulary is open. */
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  /** Whether the phone shows search and facet controls; a desk keeps them in view. */
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  /* A file written by another program has to reach the list (`F-DP-005`). */
  const revision = useWorkspaceRevision();
  const { data, error, refresh } = useRequest(() => repository.list(), {
    refreshDeps: [repository, revision],
  });
  /*
   * A file in `notes/` that is not a note is named rather than ignored
   * (`ADR-0188`): the list is where somebody looking for it will arrive.
   */
  const { data: unreadable } = useRequest(() => repository.unreadable(), {
    refreshDeps: [repository, revision],
  });
  /** Same rule as everywhere else: nothing is read while the carrier is provisional. */
  const isReady = status !== 'resolving';
  const history = useEditHistory();

  const createAndOpen = useMemoizedFn(async () => {
    const trimmed = title.trim();
    if (trimmed === '') {
      return;
    }
    /*
     * A template is asked for its blanks **before** anything is created
     * (`ADR-0195`): cancelling leaves the title where it was rather than making
     * an empty note out of a template the user changed their mind about.
     */
    const chosen = templates?.find((template) => template.path === selectedTemplate);
    if (chosen !== undefined) {
      const blanks = readTemplateBlanks(chosen.text);
      if (blanks.length > 0) {
        setAsking({ template: chosen, blanks });
        return;
      }
    }

    await createWith(chosen === undefined ? '' : expandTemplate(chosen.text));
  });

  /** Creates the note with a body, and opens it. */
  const createWith = useMemoizedFn(async (body: string) => {
    const trimmed = title.trim();
    if (trimmed === '') {
      return;
    }
    const note = await repository.create({ title: trimmed, body });
    setTitle('');
    setSelectedTemplate('');
    void refresh();
    navigate(`/notes/${note.slug}`);
  });

  const notes = useMemo(() => data ?? [], [data]);
  /** The shapes a new note can start from (`F-OE-011`). */
  const { templates } = useTemplates();

  /*
   * `?new=1` is a one-shot request from the window rail. The title field is
   * already on the page, so opening a new document means putting the caret in
   * it and consuming the marker rather than adding a second creation surface.
   */
  useEffect(() => {
    if (requestedNew !== '1') {
      return;
    }
    titleInput.current?.focus();
    const next = new URLSearchParams(searchParams);
    next.delete('new');
    setSearchParams(next, { replace: true });
  }, [requestedNew, searchParams, setSearchParams]);

  /** Whether the import dialog is open (`F-DP-006` US1). */
  const [isImporting, setIsImporting] = useState(false);

  /*
   * What the import dialog may hand to a plugin (`ADR-0163`): the formats the
   * installed plugins say they read, minus the ones this application reads
   * itself. Rebuilt when the plugin list changes, because a plugin installed
   * while the page is open is a format the user can now choose.
   */
  const { plugins } = usePluginStore();
  const importReaders = useMemo(() => createPluginReaders(plugins), [plugins]);

  /**
   * Writes what an import planned (`F-DP-006` US1, `ADR-0077`).
   *
   * Two phases and one history step at the end: the media is copied first, so
   * every note can point at the attachment that actually exists, and then the
   * notes are written as one batch (`ADR-0016`). A file that fails is reported
   * by name and does not stop the rest — importing somebody's vault is exactly
   * where "one bad file aborts everything" wastes an hour.
   *
   * @param plan - What to create, and which media to copy.
   * @param blobs - Source path → the file's bytes.
   * @param onProgress - Called as the work moves.
   * @returns What happened, including what did not.
   */
  const importNotes = useMemoizedFn(
    async (
      plan: ImportPlan,
      blobs: ReadonlyMap<string, Blob>,
      onProgress: (progress: ImportProgress) => void,
    ): Promise<ImportOutcome> => {
      const failures: string[] = [];
      const wanted = plan.candidates;
      const totalMedia = wanted.reduce((total, candidate) => total + candidate.media.length, 0);
      let mediaDone = 0;
      let copiedMedia = 0;
      onProgress({ phase: 'media', done: 0, total: totalMedia });
      onProgress({ phase: 'notes', done: 0, total: wanted.length });
      const created = await repository.createMany(
        wanted.map((candidate) => ({
          title: candidate.title,
          body: candidate.body,
        })),
        {
          prepare: async (note, index) => {
            const candidate = wanted[index];
            if (candidate === undefined) {
              return undefined;
            }
            const copied = new Map<string, string>();
            for (const source of new Set(candidate.media)) {
              const blob = blobs.get(source);
              if (blob === undefined) {
                failures.push(source);
                mediaDone += 1;
                onProgress({ phase: 'media', done: mediaDone, total: totalMedia });
                continue;
              }
              const name = source.slice(source.lastIndexOf('/') + 1);
              const extension = name.includes('.')
                ? name.slice(name.lastIndexOf('.') + 1)
                : 'bin';
              try {
                copied.set(
                  source,
                  await attachments.save(blob, extension, { noteId: note.slug }),
                );
                copiedMedia += 1;
              } catch {
                failures.push(source);
              }
              mediaDone += 1;
              onProgress({ phase: 'media', done: mediaDone, total: totalMedia });
            }
            return rewriteMediaLinks(candidate.body, candidate.source, copied);
          },
        },
      );
      onProgress({ phase: 'notes', done: created.length, total: wanted.length });
      refresh();
      return { notes: created.length, media: copiedMedia, failures };
    },
  );

  /*
   * Two layouts, one list of notes. The choice is a workspace setting because it
   * travels with the notes: the same folder on another machine should open the
   * way it was left (`F-OE-005`).
   */
  const persistedLayout: NotesLayout = settings.notesLayout ?? 'list';
  /**
   * The layout the reader just chose.
   *
   * The visible shape changes immediately; persistence follows in the
   * background. The snapshot records the value the choice grew out of, so a
   * successful or external settings update can retire the local override
   * without making a failed write flip the page back.
   */
  const [layoutOverride, setLayoutOverride] = useState<{
    readonly value: NotesLayout;
    readonly basedOn: NotesLayout;
  } | null>(null);
  const layout: NotesLayout = layoutOverride?.value ?? persistedLayout;
  useEffect(() => {
    setLayoutOverride((current) =>
      current === null || current.basedOn === persistedLayout ? current : null,
    );
  }, [persistedLayout]);
  /*
   * The filter runs over the notes already in memory, so typing narrows the
   * list without reading the workspace again.
   */
  const visible = useMemo(() => filterNotes(notes, filter), [notes, filter]);
  const tagCounts = useMemo(() => noteTagCounts(notes), [notes]);
  /** How many notes are in each state, for the chips that narrow to one. */
  const statusCounts = useMemo(() => noteStatusCounts(notes), [notes]);
  /*
   * The list shows a useful slice of the tag vocabulary first. A chosen tag is
   * never hidden by collapsing the rest: a filter the page is applying must
   * stay visible, or the result looks unrelated to the controls.
   */
  const commonTags = tagCounts.slice(0, 5);
  const selectedOutsideCommon = tagCounts.filter(
    ({ tag }) =>
      filter.tags.some((selected) => selected.toLowerCase() === tag.toLowerCase()) &&
      !commonTags.some((common) => common.tag === tag),
  );
  const additionalTags = tagCounts.filter(
    ({ tag }) =>
      !commonTags.some((common) => common.tag === tag) &&
      !selectedOutsideCommon.some((selected) => selected.tag === tag),
  );
  const renderTagFilter = ({ tag, count }: (typeof tagCounts)[number]) => {
    const chosen = filter.tags.some(
      (selected) => selected.toLowerCase() === tag.toLowerCase(),
    );
    return (
      <button
        key={tag}
        type="button"
        aria-pressed={chosen}
        onClick={() => setFilter(toggleTag(filter, tag))}
        data-hit-target
        className={`h-[26px] rounded-control px-1.5 text-caption transition-colors ${
          chosen ? ACTIVE_PILL_CLASS : QUIET_CHOICE_CLASS
        }`}
      >
        #{tag}
        <span className="ml-1 tabular-nums opacity-70">{count}</span>
      </button>
    );
  };
  /*
   * Times are asked for whenever the list is on screen: a row now says when it
   * was last touched (`ADR-0277`), not only when the list is sorted by that.
   * The carrier answers one file at a time, and the repository caches the
   * answer for the revision it was read at, so switching the order inside one
   * workspace costs nothing more.
   */
  const order: NotesSort = settings.notesSort ?? 'title';
  const { data: times } = useRequest(
    async () => (isReady ? repository.modifiedTimes() : undefined),
    { refreshDeps: [repository, isReady, order, revision] },
  );
  const ordered = useMemo(() => sortNotes(visible, { order, times }), [visible, order, times]);
  /*
   * The workspace's favourites, in the order they were pinned (`US-OE-005.8`).
   *
   * A pin is a name, and a name can outlive the file — a note deleted in another
   * program leaves its pin behind — so the group is built by looking each pinned
   * name up in what is actually on screen and dropping the ones that are not
   * there. An empty search is therefore an empty group, not a group of holes.
   */
  const { favourites, rest } = useMemo(() => {
    const pinnedSlugs = documents?.pinned ?? [];
    const bySlug = new Map(ordered.map((note) => [note.slug, note]));
    const pinned = pinnedSlugs
      .map((slug) => bySlug.get(slug))
      .filter((note): note is (typeof ordered)[number] => note !== undefined);
    const others = ordered.filter((note) => !pinnedSlugs.includes(note.slug));
    return { favourites: pinned, rest: others };
  }, [ordered, documents]);
  const cards = useMemo(() => rest.map(noteCardOf), [rest]);
  /*
   * The margin's one suggestion (`ADR-0277`): the document that is a title with
   * nothing under it yet. It is read from the file on every pass rather than
   * tracked, so a document somebody finished stops being offered the moment it
   * is saved — and a document nobody has started is the only thing this card
   * ever says.
   */
  const unfinished = useMemo(
    () => notes.find((note) => readableText(note.body, note.title).trim() === '') ?? null,
    [notes],
  );
  const favouriteCards = useMemo(() => favourites.map(noteCardOf), [favourites]);
  const switchLayout = useMemoizedFn((next: NotesLayout) => {
    setLayoutOverride((current) => ({
      value: next,
      basedOn: current?.basedOn ?? persistedLayout,
    }));
    void updateSettings({ notesLayout: next });
  });
  const switchOrder = useMemoizedFn((next: NotesSort) => {
    void updateSettings({ notesSort: next });
  });

  /*
   * The list is where a delete lands the user, so it is where undoing that
   * delete has to be possible.
   */
  const undo = useMemoizedFn(async () => {
    if (await history.undo()) {
      refresh();
    }
  });

  const redo = useMemoizedFn(async () => {
    if (await history.redo()) {
      refresh();
    }
  });

  useCommand({
    id: 'notes.undo',
    title: '撤销',
    keywords: ['undo', '撤销'],
    shortcut: 'Mod+Z',
    run: () => undo(),
  });

  useCommand({
    id: 'notes.redo',
    title: '重做',
    keywords: ['redo', '重做'],
    shortcut: 'Mod+Shift+Z',
    run: () => redo(),
  });

  /**
   * Writes every note the list is showing as one document (`F-OI-001` AC6).
   *
   * What leaves is what the list holds — the filter included, so the same
   * gesture exports one subject or the whole workspace. A zip of separate
   * files is a different feature (it needs a zip writer); this is the readable
   * document people actually send.
   */
  const exportAllNotes = useMemoizedFn((format: 'markdown' | 'html') => {
    // The order is part of what the list shows, so the document keeps it.
    const bundle = { entries: [], notes: ordered };
    if (bundle.notes.length === 0) {
      return;
    }

    if (format === 'html') {
      downloadText(
        'orgdown-notes.html',
        exportToHtmlDocument(bundle, '文稿', settings.exportLayout ?? DEFAULT_EXPORT_LAYOUT),
        'text/html;charset=utf-8',
      );
      return;
    }
    downloadText(
      'orgdown-notes.md',
      exportToMarkdown(bundle, '文稿'),
      'text/markdown;charset=utf-8',
    );
  });

  /**
   * Writes every note the list is showing as its own file, in a zip
   * (`F-OI-001` AC6).
   *
   * The same scope as the one-document export — the filter included — because
   * the two items sit in one menu, and a menu whose items export different
   * things is a menu nobody can predict. Each note is rendered by the same
   * exporter the single-document version uses, so a note is the same text
   * whichever shape it leaves in.
   */
  /**
   * Writes every note the list is showing as one book (`F-OI-001` US-OI-001.2).
   *
   * The same scope as the other items, and the same per-note rendering the other
   * shapes use: a chapter is a note, and a reader gets a table of contents rather
   * than a folder.
   */
  const exportNotesAsBook = useMemoizedFn(() => {
    if (ordered.length === 0) {
      return;
    }
    void exportBookToEpub(
      {
        /*
         * The title page says what the reader is holding. The count comes from
         * the chapters themselves, like the diary book's date range comes from
         * its entries — never from the clock, because the same notes exported
         * twice have to be the same bytes (`ADR-0085`).
         */
        title: `文稿 · 共 ${ordered.length} 篇`,
        chapters: ordered.map((note) => ({ title: note.title, body: note.body })),
      },
      /*
       * Pictures travel with the book (`ADR-0191`): the diary book has carried
       * its photographs since `ADR-0154` and the Word export since `ADR-0085`,
       * so a note book that turned them into file names was the same document
       * answering the same question two ways. One that cannot be read keeps its
       * label, exactly as it does there.
       */
      { loadAsset: attachmentLoader(attachments) },
    ).then((bytes) => {
      downloadBytes('orgdown-notes.epub', bytes, 'application/epub+zip');
    });
  });

  const exportNotesArchive = useMemoizedFn((format: 'markdown' | 'html') => {
    const bundle = { entries: [], notes: ordered };
    if (bundle.notes.length === 0) {
      return;
    }

    void exportNoteArchive(bundle, {
      format,
      layout: settings.exportLayout ?? DEFAULT_EXPORT_LAYOUT,
    }).then((bytes) => {
      downloadBytes('orgdown-notes.zip', bytes, 'application/zip');
    });
  });

  const viewMenuItems: readonly OverflowMenuItem[] = [
    {
      id: 'layout-list',
      label: '列表布局',
      checked: layout === 'list',
      icon: layout === 'list' ? <Check size={14} /> : <List size={14} />,
      onSelect: () => switchLayout('list'),
    },
    {
      id: 'layout-grid',
      label: '网格布局',
      checked: layout === 'grid',
      icon: layout === 'grid' ? <Check size={14} /> : <LayoutGrid size={14} />,
      onSelect: () => switchLayout('grid'),
    },
    {
      id: 'sort-title',
      label: '按标题排序',
      checked: order === 'title',
      icon: order === 'title' ? <Check size={14} /> : <ArrowUpAZ size={14} />,
      onSelect: () => switchOrder('title'),
    },
    {
      id: 'sort-recent',
      label: '按最近更新排序',
      checked: order === 'recent',
      icon: order === 'recent' ? <Check size={14} /> : <ArrowDownWideNarrow size={14} />,
      onSelect: () => switchOrder('recent'),
    },
    {
      id: 'notes-import',
      label: '导入文稿',
      icon: <Upload size={14} />,
      onSelect: () => setIsImporting(true),
    },
    {
      id: 'notes-markdown',
      label: '所有文稿（Markdown）',
      icon: <Download size={14} />,
      disabled: visible.length === 0,
      onSelect: () => exportAllNotes('markdown'),
    },
    {
      id: 'notes-html',
      label: '所有文稿（HTML）',
      icon: <Download size={14} />,
      disabled: visible.length === 0,
      onSelect: () => exportAllNotes('html'),
    },
    {
      id: 'notes-book',
      label: '所有文稿（一本 EPUB）',
      icon: <Download size={14} />,
      disabled: visible.length === 0,
      onSelect: () => exportNotesAsBook(),
    },
    {
      id: 'notes-zip-markdown',
      label: '所有文稿（压缩包 · md）',
      icon: <Download size={14} />,
      disabled: visible.length === 0,
      onSelect: () => exportNotesArchive('markdown'),
    },
    {
      id: 'notes-zip-html',
      label: '所有文稿（压缩包 · html）',
      icon: <Download size={14} />,
      disabled: visible.length === 0,
      onSelect: () => exportNotesArchive('html'),
    },
  ];

  return (
    <PageShell className="pb-32">
      {/*
        The ledger and its margin (`ADR-0277`): a page can be any width, so the
        workspace facts stand beside the list on a wide window and are not drawn
        at all on a narrow one — they are context, not content.
      */}
      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_288px]">
        <div className="min-w-0">
          <PageIdentity title="文稿" width="wide" />
          <PageToolbar width="wide" surface="stage">
            <div className="flex min-w-0 flex-1 items-baseline gap-2.5">
              {/*
                A count, not prose (`§9`): `tabular-nums`, so the number does not
                jitter as the list is filtered. The rail's own count reads the same
                way.
              */}
              <p className="shrink-0 text-label tabular-nums text-text-secondary">
                {isFiltering(filter) ? `${visible.length} / ${notes.length}` : notes.length} 篇
              </p>
            </div>
            {/*
              The rail names the destination. On a phone this is the way back;
              on a desk the rail already supplies it.
            */}
            <Link
              to="/timeline"
              aria-label="回到随记"
              data-hit-target
              className={`${PAGE_ICON_ACTION_CLASS} md:hidden`}
            >
              <ArrowLeft size={14} strokeWidth={1.6} aria-hidden="true" />
            </Link>
            {notes.length > 0 && (
              <button
                type="button"
                aria-label="筛选"
                aria-expanded={mobileFiltersOpen}
                aria-controls="notes-filter-controls"
                onClick={() => setMobileFiltersOpen((open) => !open)}
                data-hit-target
                className={`${PAGE_ICON_ACTION_CLASS} sm:hidden ${
                  isFiltering(filter) || mobileFiltersOpen ? ACTIVE_PILL_CLASS : ''
                }`}
              >
                <SlidersHorizontal size={14} strokeWidth={1.6} aria-hidden="true" />
              </button>
            )}
            {/*
            The order the ledger is in, said rather than hidden in the menu that
            changes it: a list sorted by title and a list sorted by recency look
            identical until somebody reads the dates (`ADR-0277`).
          */}
            <span className="ml-auto hidden items-center gap-1.5 text-caption text-text-disabled sm:flex">
              <Clock size={13} strokeWidth={1.6} aria-hidden="true" />
              {order === 'recent' ? '最近编辑' : '按标题'}
            </span>
            <OverflowMenu
              label="视图与文件"
              icon={<SlidersHorizontal size={16} />}
              triggerClassName={PAGE_ICON_ACTION_CLASS}
              items={viewMenuItems}
            />
          </PageToolbar>

          <PageBody width="wide" className="pb-24">
            {/*
            A title and nothing else: creating a document is typing the thing you
            already have in mind (`F-OE-005`). The row is drawn as the first line
            of the ledger rather than as a field floating above it (`ADR-0277`).
          */}
            {/*
              The rule that separates the row from the list belongs to the sheet,
              and the ring belongs to the field: a rounded ring drawn on the same
              element as the hairline would curve the hairline's ends, which is
              the separator changing shape because a caret arrived.
            */}
            <div className="pb-2 pt-2 sm:pb-3">
              <div
                data-field
                className="flex items-center gap-2.5 rounded-[12px] border border-border-content/60 bg-bg-content/75 px-3 py-2 shadow-card backdrop-blur-sm"
              >
                <Plus
                  size={16}
                  strokeWidth={1.6}
                  aria-hidden="true"
                  className="shrink-0 text-text-disabled"
                />
                <input
                  ref={titleInput}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
                    if (isImeComposing(event)) {
                      return;
                    }
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      void createAndOpen();
                    }
                  }}
                  aria-label="新文稿标题"
                  placeholder="新文稿标题…"
                  className="min-w-0 flex-1 bg-transparent py-1 font-content-serif text-content text-text-primary outline-none placeholder:text-text-disabled"
                />
                <kbd className="shrink-0 select-none text-caption text-text-disabled">↵</kbd>
              </div>
            </div>
            {/*
            Which shape the new note starts from (`F-OE-011`, `ADR-0195`): a
            template is picked **here**, because here is where a note begins, and
            its blanks are asked in the same step. 「空白」 is the default, and
            the chooser only appears while there is something to choose.
          */}
            {(templates ?? []).length > 0 && (
              <label className="mt-2 flex items-center gap-1.5 text-caption text-text-disabled">
                从模板
                <select
                  aria-label="新建文稿用的模板"
                  value={selectedTemplate}
                  onChange={(event) => setSelectedTemplate(event.target.value)}
                  className="rounded-[8px] bg-bg-ui px-1.5 py-0.5 text-caption text-text-secondary outline-none"
                >
                  <option value="">空白</option>
                  {(templates ?? []).map((template) => (
                    <option key={template.path} value={template.path}>
                      {template.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {error !== undefined && (
              <p role="alert" className="mt-4 text-small text-functional-error">
                读取失败：{error.message}
              </p>
            )}

            {notes.length > 0 && (
              <div
                id="notes-filter-controls"
                className={`${mobileFiltersOpen ? 'block' : 'hidden sm:block'} mt-3 sm:mt-5`}
              >
                {isFiltering(filter) && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setFilter(EMPTY_NOTE_FILTER)}
                      className="text-label text-text-secondary transition-colors hover:text-text-primary"
                    >
                      清空筛选
                    </button>
                  </div>
                )}
                <div className={mobileFiltersOpen ? 'block' : 'hidden sm:block'}>
                  {/*
                How far along the documents are (`ADR-0027`). One chip is chosen
                at a time because the question is singular — "show me the drafts"
                — and picking the chosen one again puts everything back.
                  */}
                  {statusCounts.length > 0 && (
                    <div
                      role="group"
                      aria-label="按状态筛选"
                      className="mt-2 flex flex-wrap items-center gap-x-0.5 gap-y-1.5"
                    >
                      {statusCounts.map(({ bucket, count }) => {
                        const chosen = filter.status === bucket;
                        return (
                          <button
                            key={bucket}
                            type="button"
                            aria-pressed={chosen}
                            onClick={() => setFilter(toggleStatus(filter, bucket))}
                            data-hit-target
                            className={`h-[26px] rounded-control px-1.5 text-caption transition-colors ${
                              chosen ? ACTIVE_PILL_CLASS : QUIET_CHOICE_CLASS
                            }`}
                          >
                            {statusLabelOf(bucket === 'unstated' ? null : bucket)}
                            <span className="ml-1 tabular-nums opacity-70">{count}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/*
                The vocabulary of what is actually here, and a way to ask for less:
                picking a second tag narrows further (`F-OE-005`). The common slice
                is enough for most visits; the rest is one disclosure away.

                Rows are 6px apart rather than 2px because each chip carries a 3px
                invisible hit ring (`ADR-0225`); at 2px the rings of the row below
                lay over the chip above it, and the measured target fell to 22px.
                  */}
                  {tagCounts.length > 0 && (
                    <div
                      role="group"
                      aria-label="按标签筛选"
                      className="mt-2 flex flex-wrap items-center gap-x-0.5 gap-y-1.5"
                    >
                      {commonTags.map(renderTagFilter)}
                      {selectedOutsideCommon.map(renderTagFilter)}
                      {(additionalTags.length > 0 || filtersExpanded) && (
                        <button
                          type="button"
                          aria-expanded={filtersExpanded}
                          aria-controls="notes-more-tags"
                          onClick={() => setFiltersExpanded((open) => !open)}
                          data-hit-target
                          className="h-[26px] rounded-control px-1.5 text-caption text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
                        >
                          {filtersExpanded ? '收起筛选' : '更多筛选'}
                          {!filtersExpanded && additionalTags.length > 0 && (
                            <span className="ml-1 tabular-nums text-text-disabled">
                              {additionalTags.length}
                            </span>
                          )}
                        </button>
                      )}
                      {filtersExpanded && (
                        <div
                          id="notes-more-tags"
                          className="flex flex-wrap items-center gap-x-0.5 gap-y-1.5"
                        >
                          {additionalTags.map(renderTagFilter)}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/*
            An empty state is read, not decoration (`§9`): `text-secondary`, the
            same level every other screen's 「还没有…」 sentence uses. It was drawn
            one level quieter than its four siblings.
          */}
            {notes.length === 0 && error === undefined && (
              <p className="mt-8 text-small text-text-secondary">
                还没有文稿。
              </p>
            )}

            {notes.length > 0 && visible.length === 0 && (
              <p className="mt-8 text-small text-text-disabled">
                没有匹配的文稿。换个词，或者清空筛选。
              </p>
            )}

            <UnreadableFilesNotice folder="note" files={unreadable ?? []} />

            {layout === 'list' ? (
              <>
                {/*
                The workspace's favourites, above everything else: the documents
                this folder is about, in the order the reader put them in. Each row
                carries the one control the group needs — the way out of it — and a
                note that is not pinned wears no such control anywhere.
              */}
                {favourites.length > 0 && (
                  <section aria-label="固定的文稿" className="mt-3 sm:mt-8">
                    <h2 className="flex items-center gap-1.5 text-label font-semibold text-text-secondary">
                      <Pin size={12} aria-hidden="true" />
                      固定
                      <span className="tabular-nums text-text-disabled">{favourites.length}</span>
                    </h2>
                    <ul className="mt-2 flex flex-col gap-2">
                      {favouriteCards.map((note) => (
                        <NoteLedgerRow
                          key={note.slug}
                          card={note}
                          modifiedAt={times?.get(note.slug)}
                          pinned
                          onTogglePin={() => {
                            documents?.togglePin(note.slug);
                          }}
                        />
                      ))}
                    </ul>
                  </section>
                )}
                <ul className="mt-3 flex flex-col gap-2 sm:mt-8">
                  {cards.map((note) => (
                    <NoteLedgerRow key={note.slug} card={note} modifiedAt={times?.get(note.slug)} />
                  ))}
                </ul>
              </>
            ) : (
              <>
                {/*
                The same group in the feed: the favourites first, then everything
                else, and each pinned card carries the way out of the group over
                its cover. A card is a link, so the button is a sibling of it
                rather than inside it — one control, one target.
              */}
                {favourites.length > 0 && (
                  <section aria-label="固定的文稿" className="mt-6">
                    <h2 className="flex items-center gap-1.5 text-label font-semibold text-text-secondary">
                      <Pin size={12} aria-hidden="true" />
                      固定
                      <span className="tabular-nums text-text-disabled">{favourites.length}</span>
                    </h2>
                    <div className="mt-2 columns-1 gap-3 sm:columns-2 xl:columns-3">
                      {favouriteCards.map((card) => (
                        <div key={card.slug} className="relative">
                          <NoteCard card={card} />
                          <button
                            type="button"
                            aria-label={`取消固定：${card.title}`}
                            title="取消固定"
                            onClick={() => {
                              documents?.togglePin(card.slug);
                            }}
                            className="absolute right-2 top-2 rounded-full bg-bg-subtle/85 p-1.5 text-text-secondary backdrop-blur transition-colors hover:text-text-primary"
                          >
                            <PinOff size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
                {/*
                CSS columns rather than a grid: cards are different heights, and a
                masonry feed is what "like a feed" means. Columns keep the order
                down each column instead of across, which is also how a feed reads.
              */}
                <div className="mt-4 columns-1 gap-3 sm:mt-6 sm:columns-2 xl:columns-3">
                  {cards.map((card) => (
                    <NoteCard key={card.slug} card={card} />
                  ))}
                </div>
              </>
            )}
          </PageBody>
        </div>

        <aside
          aria-label="工作区信息"
          className="hidden border-l border-border-toolbar px-6 py-5 xl:sticky xl:top-0 xl:block xl:max-h-[calc(100vh-var(--app-toolbar-height))] xl:self-start xl:overflow-y-auto"
        >
          {/*
            What the list is a view *of* (`ADR-0277`): the folder, the subjects
            and how far along the documents are. None of it is a control the
            page needs, which is why it lives at the margin rather than above
            the ledger.
          */}
          <section className="mb-7 border-b border-border-subtle pb-6">
            <div className="flex items-start gap-2.5">
              <span className="grid size-7 shrink-0 place-items-center rounded-[8px] border border-border-subtle text-text-secondary">
                <FolderOpen size={14} strokeWidth={1.6} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-label font-medium text-text-primary">
                  {notes.length} 篇文稿文件
                </p>
              </div>
            </div>
            <Link
              to="/settings"
              data-hit-target
              className="mt-3 inline-flex items-center gap-1 text-caption text-text-secondary transition-colors [--hit-ring:-4px] hover:text-text-primary"
            >
              查看工作区位置
              <ChevronRight size={12} aria-hidden="true" />
            </Link>
          </section>

          {tagCounts.length > 0 && (
            <section className="mb-7 border-b border-border-subtle pb-6">
              <p className="text-caption font-medium tracking-[0.08em] text-text-disabled">主题</p>
              <div className="mt-2">
                {tagCounts.slice(0, 8).map(({ tag, count }) => (
                  <div
                    key={tag}
                    className="flex items-center justify-between gap-3 border-b border-border-subtle py-1.5 last:border-b-0"
                  >
                    <span className="min-w-0 truncate text-label text-text-secondary">#{tag}</span>
                    <span className="shrink-0 text-caption tabular-nums text-text-disabled">
                      {count}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {statusCounts.length > 0 && (
            <section>
              <p className="text-caption font-medium tracking-[0.08em] text-text-disabled">进度</p>
              <div className="mt-2">
                {statusCounts.map(({ bucket, count }) => (
                  <div
                    key={bucket}
                    className="flex items-center justify-between gap-3 border-b border-border-subtle py-1.5 last:border-b-0"
                  >
                    <span className="text-label text-text-secondary">
                      {statusLabelOf(bucket === 'unstated' ? null : bucket)}
                    </span>
                    <span className="shrink-0 text-caption tabular-nums text-text-disabled">
                      {count}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/*
            The prototype's 可以补的一步, read from the one thing this product can
            honestly derive (`ADR-0277`): a document that is a title with no text
            under it. The prototype counts sources a document has collected but
            not quoted; OrgDown keeps no such list — a reference is a link in the
            text — so the card says the gap that exists rather than one it would
            have to invent.
          */}
          {unfinished !== null && (
            <section className="mt-7 border-t border-border-subtle pt-6">
              <p className="flex items-center gap-1.5 text-caption font-medium tracking-[0.08em] text-text-disabled">
                <Sparkles size={12} strokeWidth={1.7} aria-hidden="true" className="text-brand-text" />
                可以补的一步
              </p>
              <p className="mt-2 text-label leading-[1.55] text-text-secondary">
                《{unfinished.title}》还只有标题。
              </p>
              <Link
                to={`/notes/${encodeURIComponent(unfinished.slug)}`}
                data-hit-target
                className="mt-2 inline-flex items-center gap-1 text-caption text-text-secondary transition-colors [--hit-ring:-4px] hover:text-text-primary"
              >
                去看那篇文稿
                <ChevronRight size={12} aria-hidden="true" />
              </Link>
            </section>
          )}
        </aside>
      </div>
      <ImportNotesDialog
        open={isImporting}
        onClose={() => setIsImporting(false)}
        onImport={importNotes}
        readers={importReaders}
      />
      {/*
        The template's questions (`ADR-0195`). The note is created on 「创建」,
        with the answers already in its body; cancelling leaves the title where
        it was, which is the difference between "I changed my mind" and "I got an
        empty note".
      */}
      <TemplateBlanksDialog
        open={asking !== null}
        blanks={asking?.blanks ?? []}
        submitLabel="创建"
        onCancel={() => setAsking(null)}
        onUse={(answers) => {
          const template = asking?.template;
          setAsking(null);
          if (template !== undefined) {
            void createWith(expandTemplate(template.text, { answers }));
          }
        }}
      />
    </PageShell>
  );
};

export default NotesPage;
