import { useMemo, useState, type KeyboardEvent } from 'react';
import { useMemoizedFn, useRequest } from 'ahooks';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowDownWideNarrow,
  ArrowUpAZ,
  Download,
  LayoutGrid,
  List,
  NotebookPen,
  Pin,
  PinOff,
  Upload,
} from 'lucide-react';
import {
  expandTemplate,
  readTemplateBlanks,
  type TemplateBlank,
} from '@orgdown/orgdown-core';
import {
  useAttachmentRepository,
  useEditHistory,
  useNoteRepository,
  useWorkspaceRevision,
} from '@/app/providers/use-workspace-repositories';
import { useWorkspace } from '@/app/providers/workspace-context';
import { useCommand } from '@/features/commands';
import { useOpenDocuments } from '@/features/open-documents';
import { noteCardOf } from '@/features/notes-grid/model/note-card';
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
import { sortNotes } from '@/features/notes-grid/model/sort-notes';
import OverflowMenu from '@/shared/components/OverflowMenu';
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
  const [title, setTitle] = useState('');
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
      const copied = new Map<string, string>();

      for (const [index, file] of plan.media.entries()) {
        onProgress({ phase: 'media', done: index, total: plan.media.length });
        const blob = blobs.get(file.path);
        if (blob === undefined) {
          failures.push(file.path);
          continue;
        }
        const extension = file.name.slice(file.name.lastIndexOf('.') + 1);
        try {
          copied.set(file.path, await attachments.save(blob, extension));
        } catch {
          failures.push(file.path);
        }
      }

      const wanted = plan.candidates.filter((candidate) => !failures.includes(candidate.source));
      onProgress({ phase: 'notes', done: 0, total: wanted.length });
      const created = await repository.createMany(
        wanted.map((candidate) => ({
          title: candidate.title,
          // Every link that points at a copied file now points at the copy.
          body: rewriteMediaLinks(candidate.body, candidate.source, copied),
        })),
      );
      onProgress({ phase: 'notes', done: created.length, total: wanted.length });
      refresh();
      return { notes: created.length, media: copied.size, failures };
    },
  );

  /*
   * Two layouts, one list of notes. The choice is a workspace setting because it
   * travels with the notes: the same folder on another machine should open the
   * way it was left (`F-OE-005`).
   */
  const layout: NotesLayout = settings.notesLayout ?? 'list';
  /*
   * The filter runs over the notes already in memory, so typing narrows the
   * list without reading the workspace again.
   */
  const visible = useMemo(() => filterNotes(notes, filter), [notes, filter]);
  const tagCounts = useMemo(() => noteTagCounts(notes), [notes]);
  /** How many notes are in each state, for the chips that narrow to one. */
  const statusCounts = useMemo(() => noteStatusCounts(notes), [notes]);
  /*
   * Times are asked for only when the list is ordered by them: a carrier
   * answers this one file at a time, and a list sorted by name should not pay
   * for stamps it never shows (`ADR-0020`).
   */
  const order: NotesSort = settings.notesSort ?? 'title';
  const { data: times } = useRequest(
    async () => (isReady && order === 'recent' ? repository.modifiedTimes() : undefined),
    { refreshDeps: [repository, isReady, order, revision] },
  );
  const ordered = useMemo(
    () => sortNotes(visible, { order, times }),
    [visible, order, times],
  );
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
  const favouriteCards = useMemo(() => favourites.map(noteCardOf), [favourites]);
  const switchLayout = useMemoizedFn((next: NotesLayout) => {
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
        exportToHtmlDocument(bundle, '笔记', settings.exportLayout ?? DEFAULT_EXPORT_LAYOUT),
        'text/html;charset=utf-8',
      );
      return;
    }
    downloadText('orgdown-notes.md', exportToMarkdown(bundle, '笔记'), 'text/markdown;charset=utf-8');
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
        title: `笔记 · 共 ${ordered.length} 篇`,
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

  return (
    <div className="min-h-full bg-bg-base pb-32 text-text-primary">
      <div className={`mx-auto w-full px-6 ${layout === 'grid' ? 'max-w-5xl' : 'max-w-3xl'}`}>
        {/*
          `flex-wrap` on the header, and a title that keeps its own width: at
          320px the seven controls do not fit beside the heading, and without
          this the heading is squeezed into one character per line (`ADR-0142`,
          the rule `ADR-0123` §4 set for the timeline).
        */}
        <header className="sticky top-0 z-30 -mx-6 mb-8 flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-border-subtle bg-bg-base/85 px-6 pb-3 pt-6 backdrop-blur-xl">
          <div className="shrink-0">
            <h1 className="text-h1-d font-semibold tracking-tight">笔记</h1>
            {/*
              A count, not prose (`§9`): `text-label` with `tabular-nums`, so the
              number does not jitter as the list is filtered. The rail's own
              count reads the same way.
            */}
            <p className="mt-1 text-label tabular-nums text-text-disabled">
              {isFiltering(filter) ? `${visible.length} / ${notes.length} 篇` : `${notes.length} 篇`}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-1">
            {/*
              Two shapes for the same list, side by side: a name you are looking
              for, or a workspace you are browsing.
            */}
            <div role="group" aria-label="布局" className="flex items-center gap-0.5 rounded-full bg-bg-ui p-0.5">
              {(
                [
                  { value: 'list', label: '列表布局', Icon: List },
                  { value: 'grid', label: '卡片布局', Icon: LayoutGrid },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={layout === option.value}
                  aria-label={option.label}
                  title={option.label}
                  onClick={() => switchLayout(option.value)}
                  className={`rounded-full p-1.5 transition-colors ${
                    layout === option.value
                      ? 'bg-brand-primary text-white'
                      : 'text-text-disabled hover:text-text-primary'
                  }`}
                >
                  <option.Icon size={16} strokeWidth={1.75} />
                </button>
              ))}
            </div>
            {/*
              An order, not a layout: by name for finding one note, by "what I
              touched last" for coming back to work. Two more icon buttons
              rather than a menu, so where you are is visible without a click.
            */}
            <div
              role="group"
              aria-label="排序"
              className="flex items-center gap-0.5 rounded-full bg-bg-ui p-0.5"
            >
              {(
                [
                  { value: 'title', label: '按标题排序', Icon: ArrowUpAZ },
                  { value: 'recent', label: '按最近更新排序', Icon: ArrowDownWideNarrow },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={order === option.value}
                  aria-label={option.label}
                  title={option.label}
                  onClick={() => switchOrder(option.value)}
                  className={`rounded-full p-1.5 transition-colors ${
                    order === option.value
                      ? 'bg-brand-primary text-white'
                      : 'text-text-disabled hover:text-text-primary'
                  }`}
                >
                  <option.Icon size={16} strokeWidth={1.75} />
                </button>
              ))}
            </div>
            {/*
              Bringing notes in belongs beside taking them out: both are about
              this workspace's relationship with the rest of somebody's files
              (`F-DP-006`).
            */}
            <button
              type="button"
              aria-label="导入笔记"
              title="导入笔记"
              onClick={() => setIsImporting(true)}
              className="rounded-full p-2 text-text-disabled transition-colors hover:bg-bg-ui hover:text-text-primary"
            >
              <Upload size={18} />
            </button>
            <OverflowMenu
              label="导出笔记"
              icon={<Download size={18} />}
              items={[
                {
                  id: 'notes-markdown',
                  label: '所有笔记（Markdown）',
                  disabled: visible.length === 0,
                  onSelect: () => exportAllNotes('markdown'),
                },
                {
                  id: 'notes-html',
                  label: '所有笔记（HTML）',
                  disabled: visible.length === 0,
                  onSelect: () => exportAllNotes('html'),
                },
                {
                  id: 'notes-book',
                  label: '所有笔记（一本 EPUB）',
                  disabled: visible.length === 0,
                  onSelect: () => exportNotesAsBook(),
                },
                {
                  id: 'notes-zip-markdown',
                  label: '所有笔记（压缩包 · md）',
                  disabled: visible.length === 0,
                  onSelect: () => exportNotesArchive('markdown'),
                },
                {
                  id: 'notes-zip-html',
                  label: '所有笔记（压缩包 · html）',
                  disabled: visible.length === 0,
                  onSelect: () => exportNotesArchive('html'),
                },
              ]}
            />
            <Link
              to="/timeline"
              aria-label="回到时间线"
              className="rounded-full p-2 text-text-disabled transition-colors hover:bg-bg-ui hover:text-text-primary"
            >
              <NotebookPen size={18} />
            </Link>
          </div>
        </header>

        {/*
          `data-field` is on the surface rather than on the input: the rounded
          card is the shape somebody sees, so it is the shape the ring takes
          (`index.css`, "a ring takes the shape of the field").
        */}
        <div data-field className="rounded-card bg-bg-subtle px-4 py-3 shadow-card">
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void createAndOpen();
              }
            }}
            aria-label="新笔记标题"
            placeholder="新笔记标题，回车创建…"
            className="w-full bg-transparent text-h3-d font-medium text-text-primary outline-none placeholder:font-normal placeholder:text-text-disabled"
          />
          {/*
            Which shape the new note starts from (`F-OE-011`, `ADR-0195`): a
            template is picked **here**, because here is where a note begins, and
            its blanks are asked in the same step. 「空白」 is the default, and
            the chooser only appears while there is something to choose.
          */}
          {(templates ?? []).length > 0 && (
            <label className="mt-2 flex items-center gap-1.5 text-label text-text-disabled">
              从模板
              <select
                aria-label="新建笔记用的模板"
                value={selectedTemplate}
                onChange={(event) => setSelectedTemplate(event.target.value)}
                className="rounded-control bg-bg-ui px-1.5 py-0.5 text-label text-text-secondary outline-none"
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
        </div>

        {error !== undefined && (
          <p role="alert" className="mt-4 text-small text-functional-error">
            读取失败：{error.message}
          </p>
        )}

        {notes.length > 0 && (
          <div className="mt-4">
            <div data-field className="flex items-center gap-2 rounded-card bg-bg-ui px-4 py-2">
              <input
                value={filter.query}
                onChange={(event) => setFilter({ ...filter, query: event.target.value })}
                aria-label="筛选笔记"
                placeholder="筛选：标题、正文或标签…"
                className="w-full bg-transparent text-small text-text-primary outline-none placeholder:text-text-disabled"
              />
              {isFiltering(filter) && (
                <button
                  type="button"
                  onClick={() => setFilter(EMPTY_NOTE_FILTER)}
                  className="shrink-0 text-label text-text-secondary transition-colors hover:text-text-primary"
                >
                  清空
                </button>
              )}
            </div>

            {/*
              The vocabulary of what is actually here, and a way to ask for less:
              picking a second tag narrows further (`F-OE-005`).
            */}
            {tagCounts.length > 0 && (
              <div role="group" aria-label="按标签筛选" className="mt-2 flex flex-wrap gap-1.5">
                {tagCounts.map(({ tag, count }) => {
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
                      className={`rounded-full px-2.5 py-0.5 text-label transition-colors ${
                        chosen
                          ? 'bg-brand-primary text-white'
                          : 'bg-bg-ui text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      #{tag}
                      <span className="ml-1 tabular-nums opacity-70">{count}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/*
              How far along the documents are (`ADR-0027`). One chip is chosen
              at a time because the question is singular — "show me the drafts"
              — and picking the chosen one again puts everything back.
            */}
            {statusCounts.length > 0 && (
              <div role="group" aria-label="按状态筛选" className="mt-2 flex flex-wrap gap-1.5">
                {statusCounts.map(({ bucket, count }) => {
                  const chosen = filter.status === bucket;
                  return (
                    <button
                      key={bucket}
                      type="button"
                      aria-pressed={chosen}
                      onClick={() => setFilter(toggleStatus(filter, bucket))}
                      data-hit-target
                      className={`rounded-full px-2.5 py-0.5 text-label transition-colors ${
                        chosen
                          ? 'bg-brand-primary text-white'
                          : 'bg-bg-ui text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      {statusLabelOf(bucket === 'unstated' ? null : bucket)}
                      <span className="ml-1 tabular-nums opacity-70">{count}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/*
          An empty state is read, not decoration (`§9`): `text-secondary`, the
          same level every other screen's 「还没有…」 sentence uses. It was drawn
          one level quieter than its four siblings.
        */}
        {notes.length === 0 && error === undefined && (
          <p className="mt-8 text-small text-text-secondary">
            还没有笔记。写个标题回车就能开始，或者把时间线里的条目「转为笔记」。
          </p>
        )}

        {notes.length > 0 && visible.length === 0 && (
          <p className="mt-8 text-small text-text-disabled">
            没有匹配的笔记。换个词，或者清空筛选。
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
              <section aria-label="固定的笔记" className="mt-6">
                <h2 className="flex items-center gap-1.5 text-label font-semibold text-text-secondary">
                  <Pin size={12} aria-hidden="true" />
                  固定
                  <span className="tabular-nums text-text-disabled">{favourites.length}</span>
                </h2>
                <ul className="mt-2 space-y-3">
                  {favouriteCards.map((note) => (
                    <li key={note.slug} className="flex items-center gap-2">
                      <Link
                        to={`/notes/${note.slug}`}
                        /*
                          The row's name is the note's name. The preview is what
                          the eye gets, but a link that announced 140 characters
                          of somebody's note would make tabbing through a list
                          unusable (`ADR-0144`).
                        */
                        aria-label={note.title}
                        className="flex min-w-0 flex-1 flex-col gap-0.5 rounded-card bg-bg-subtle px-4 py-3 shadow-card transition-shadow hover:shadow-overlay"
                      >
                        <span className="flex items-center gap-2">
                          <span className="min-w-0 flex-1 truncate text-body font-medium text-text-primary">
                            {note.title}
                          </span>
                          {note.status !== null && (
                            <span className="shrink-0 rounded-full bg-bg-ui px-1.5 py-0.5 text-label font-normal text-text-secondary">
                              {statusLabelOf(note.status)}
                            </span>
                          )}
                        </span>
                        {note.excerpt !== '' && (
                          <span className="line-clamp-2 text-small font-normal text-text-secondary">
                            {note.excerpt}
                          </span>
                        )}
                      </Link>
                      <button
                        type="button"
                        aria-label={`取消固定：${note.title}`}
                        title="取消固定"
                        onClick={() => {
                          documents?.togglePin(note.slug);
                        }}
                        className="shrink-0 rounded-full p-2 text-text-disabled transition-colors hover:bg-bg-subtle hover:text-text-primary"
                      >
                        <PinOff size={16} />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <ul className="mt-6 space-y-3">
              {cards.map((note) => (
              <li key={note.slug}>
                <Link
                  to={`/notes/${note.slug}`}
                  // The row's name is the note's name; the preview is a
                  // description, not part of the link's name (`ADR-0144`).
                  aria-label={note.title}
                  className="flex flex-col gap-0.5 rounded-card bg-bg-subtle px-4 py-3 shadow-card transition-shadow hover:shadow-overlay"
                >
                  <span className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-body font-medium text-text-primary">
                      {note.title}
                    </span>
                    {/*
                      Only when the file says: a note that declares nothing is not
                      a draft, and inventing a chip for it would be a claim
                      (`ADR-0027`).
                    */}
                    {note.status !== null && (
                      <span className="shrink-0 rounded-full bg-bg-ui px-1.5 py-0.5 text-label font-normal text-text-secondary">
                        {statusLabelOf(note.status)}
                      </span>
                    )}
                  </span>
                  {/*
                    What is *in* the note, not just what it is called: a list of
                    names answers "which one" only for the notes somebody already
                    remembers (`ADR-0144`). Same rule as the cards — one preview in
                    the application — and two lines at most, because a list is
                    scanned rather than read.
                  */}
                  {note.excerpt !== '' && (
                    <span className="line-clamp-2 text-small font-normal text-text-secondary">
                      {note.excerpt}
                    </span>
                  )}
                </Link>
              </li>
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
              <section aria-label="固定的笔记" className="mt-6">
                <h2 className="flex items-center gap-1.5 text-label font-semibold text-text-secondary">
                  <Pin size={12} aria-hidden="true" />
                  固定
                  <span className="tabular-nums text-text-disabled">{favourites.length}</span>
                </h2>
                <div className="mt-2 columns-2 gap-3 sm:columns-3">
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
            <div className="mt-6 columns-2 gap-3 sm:columns-3">
              {cards.map((card) => (
                <NoteCard key={card.slug} card={card} />
              ))}
            </div>
          </>
        )}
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
    </div>
  );
};

export default NotesPage;
