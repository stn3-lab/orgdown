import { useState } from 'react';
import Modal from '@/shared/components/Modal';
import { readBlobText } from '@/shared/lib/dom/read-blob-text';
import {
  BUILT_IN_IMPORT_EXTENSIONS,
  describeKept,
  extensionOf,
  isMediaName,
  planImport,
  type ImportReaders,
  type ImportMedia,
  type ImportPlan,
  type ImportSource,
} from '../model/import-notes';

/**
 * What the file picker accepts: what the planner can read, plus what a plugin
 * has offered (`ADR-0163`). Built from the two lists rather than typed out, so a
 * reader added to either half is a file the picker will let through.
 *
 * @param readers - The plugin readers, when plugins offer any.
 * @returns The picker's `accept` value.
 */
const acceptFor = (readers: ImportReaders | undefined): string =>
  [...BUILT_IN_IMPORT_EXTENSIONS, ...(readers?.extensions ?? [])].join(',');

/**
 * Whether a file is a Word package.
 *
 * A `.docx` is read from its bytes rather than its text (`ADR-0091`), which is
 * the one thing the dialog has to know about it.
 *
 * @param name - The file's name.
 * @returns `true` when the reader should be handed the file itself.
 */
const isWordName = (name: string): boolean => name.toLowerCase().endsWith('.docx');

/** Whether a file is a zip a reader has to open (`ADR-0107`). */
const isZipName = (name: string): boolean => name.toLowerCase().endsWith('.zip');

/**
 * Whether a plugin reads this kind of file (`ADR-0163`).
 *
 * The bytes rather than the text, for the reason a package travels as bytes: the
 * plugin is handed the file, and asking the browser to decode a format this
 * application cannot read would be a second guess at somebody else's encoding.
 *
 * @param name - The file's name.
 * @param readers - The plugin readers, when there are any.
 * @returns `true` when a plugin claimed this extension.
 */
const isPluginName = (name: string, readers: ImportReaders | undefined): boolean =>
  readers !== undefined && readers.extensions.includes(extensionOf(name));

/** Where an import has got to, for the line under the button. */
export interface ImportProgress {
  readonly phase: 'reading' | 'media' | 'notes';
  readonly done: number;
  readonly total: number;
}

/** What an import did, once it is over. */
export interface ImportOutcome {
  readonly notes: number;
  readonly media: number;
  /** Files that could not be read or written, named. */
  readonly failures: readonly string[];
}

interface ImportNotesDialogProps {
  /** Whether the dialog is visible. */
  readonly open: boolean;
  /** Called when the user dismisses it. */
  readonly onClose: () => void;
  /**
   * Writes the plan.
   *
   * The bytes travel with it because the dialog is what read them: the page
   * owns the workspace, and the dialog owns what the user chose.
   *
   * @param plan - What to create, and which media to copy.
   * @param blobs - Source path → the file's bytes.
   * @param onProgress - Called as the work moves.
   * @returns What happened.
   */
  readonly onImport: (
    plan: ImportPlan,
    blobs: ReadonlyMap<string, Blob>,
    onProgress: (progress: ImportProgress) => void,
  ) => Promise<ImportOutcome>;
  /**
   * The plugin readers, when plugins offer to read something (`ADR-0163`).
   *
   * Absent is a workspace where nothing declares an import, which is what the
   * dialog looked like before there was a plugin that reads a format: the
   * picker offers the built-in ones and everything else arrives as text.
   */
  readonly readers?: ImportReaders | undefined;
}

/**
 * Bringing existing notes in (`F-DP-006` US1, `ADR-0075`, `ADR-0077`).
 *
 * Two steps on purpose. Choosing the files only *plans* the import, and the plan
 * is shown before anything is written: which note each file becomes, what the
 * conversion could not read, and how many pictures come with it. A migration the
 * user cannot see before it happens is a migration they cannot refuse — and the
 * honest half of a small converter is that it says what it did not understand.
 *
 * A **folder** is the shape this is really for: a vault is hundreds of files and
 * the pictures between them, so the folder picker feeds the same plan, and the
 * line under the button says where the work has got to.
 *
 * @param props - Component props.
 * @returns The rendered dialog.
 */
const ImportNotesDialog = ({ open, onClose, onImport, readers }: ImportNotesDialogProps) => {
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [blobs, setBlobs] = useState<ReadonlyMap<string, Blob>>(new Map());
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [outcome, setOutcome] = useState<ImportOutcome | null>(null);
  const [isWriting, setIsWriting] = useState(false);

  const reset = (): void => {
    setPlan(null);
    setBlobs(new Map());
    setProgress(null);
    setOutcome(null);
  };

  /** Reads what the user chose, and plans it. */
  const choose = async (files: readonly File[]): Promise<void> => {
    setOutcome(null);
    setProgress({ phase: 'reading', done: 0, total: files.length });
    const sources: ImportSource[] = [];
    const media: ImportMedia[] = [];
    const bytes = new Map<string, Blob>();

    for (const [index, file] of files.entries()) {
      /*
       * A folder picker hands over `notes/day/one.md`, and that path is what a
       * relative link inside the note is resolved against; a file picker hands
       * over the name alone.
       */
      const relative = file.webkitRelativePath;
      const path = typeof relative === 'string' && relative !== '' ? relative : file.name;
      if (isMediaName(file.name)) {
        media.push({ path, name: file.name });
        bytes.set(path, file);
      } else if (isWordName(file.name) || isZipName(file.name) || isPluginName(file.name, readers)) {
        /*
         * A Word file has no text to read until its package is opened
         * (`ADR-0091`), so it travels as bytes and the reader unpacks it — and a
         * plugin's format travels the same way, because the plugin is handed the
         * file itself (`ADR-0163` §4).
         */
        sources.push({
          name: file.name,
          path,
          text: '',
          bytes: new Uint8Array(await file.arrayBuffer()),
        });
      } else {
        sources.push({ name: file.name, path, text: await readBlobText(file) });
      }
      setProgress({ phase: 'reading', done: index + 1, total: files.length });
    }

    setBlobs(bytes);
    const planned = await planImport(sources, media, readers);
    /*
     * Media a reader unpacked has no `File` behind it (`ADR-0106`): the bytes
     * came with the plan, and the writer is handed them here so every media file
     * travels the same way.
     */
    for (const file of planned.media) {
      if (file.bytes !== undefined && !bytes.has(file.path)) {
        bytes.set(file.path, new Blob([file.bytes as BlobPart]));
      }
    }
    setBlobs(bytes);
    setPlan(planned);
    setProgress(null);
  };

  const summary = (): string => {
    if (plan === null) {
      return '';
    }
    const parts = [`会新建 ${plan.candidates.length} 篇笔记`];
    if (plan.media.length > 0) {
      parts.push(`复制 ${plan.media.length} 个媒体文件`);
    }
    if (plan.skipped.length > 0) {
      parts.push(`跳过 ${plan.skipped.length} 个空文件`);
    }
    if (plan.unused.length > 0) {
      parts.push(`${plan.unused.length} 个没有被引用的文件不复制`);
    }
    /*
     * A file a plugin could not read is not a skip: it is a reader saying so
     * (`ADR-0163` §5), and the count belongs in the summary where the user
     * decides whether to go ahead.
     */
    if (plan.failed.length > 0) {
      parts.push(`${plan.failed.length} 个读不了`);
    }
    return parts.join(' · ');
  };

  return (
    <Modal
      open={open}
      title="导入笔记"
      onClose={() => {
        reset();
        onClose();
      }}
    >
      <p className="text-small text-text-secondary">
        选几个文件，或者整个文件夹。它们会成为 <code>notes/</code> 里的笔记。
      <strong>Markdown、HTML、OPML、Word、Evernote（.enex）和 Notion 导出（.zip）会转成 Org</strong>
        （标题、列表、勾选项、代码块、引用、表格、链接、脚注），纯文本原样导入；笔记里用到的图片等媒体会一并复制进来。
      </p>
      {readers !== undefined && readers.extensions.length > 0 && (
        <p className="mt-1 text-small text-text-secondary">
          还有插件认领的格式：
          {[...new Set(readers.extensions)].join('、')}
          ——它们由你装的那个插件来读，读出来的仍然是先给你看的这份计划。
        </p>
      )}

      <div className="mt-4 flex flex-col gap-2">
        <label className="block">
          <span className="text-label text-text-secondary">选择文件</span>
          <input
            type="file"
            multiple
            accept={acceptFor(readers)}
            aria-label="选择要导入的文件"
            onChange={(event) => {
              void choose([...(event.target.files ?? [])]);
            }}
            className="mt-1 block w-full text-small text-text-secondary"
          />
        </label>
        <label className="block">
          <span className="text-label text-text-secondary">选择一个文件夹</span>
          <input
            type="file"
            /*
             * `multiple` as well as the directory attribute: a browser implies
             * it for a folder, and saying it is what lets an environment that
             * does not imply it — a test — hand over a whole folder.
             */
            multiple
            /*
             * `webkitdirectory` is how a browser offers a folder, and React's
             * typings do not know the attribute; lower-case custom attributes
             * pass through, so it is spread in rather than spelled as a prop.
             */
            {...({ webkitdirectory: '' } as Record<string, string>)}
            /*
             * Not "选择要导入的文件夹": that contains the file picker's own name
             * ("选择要导入的文件") as a prefix, so asking for either by name finds
             * both — which the import probe hit, and which a screen-reader user
             * querying a control meets the same way. Found while writing
             * `ADR-0163`'s probe.
             */
            aria-label="选择一个文件夹"
            onChange={(event) => {
              void choose([...(event.target.files ?? [])]);
            }}
            className="mt-1 block w-full text-small text-text-secondary"
          />
        </label>
      </div>

      {progress !== null && (
        <p role="status" className="mt-3 text-small text-text-secondary">
          {progress.phase === 'reading'
            ? `正在读取 ${progress.done}/${progress.total}`
            : progress.phase === 'media'
              ? `正在复制媒体 ${progress.done}/${progress.total}`
              : `正在写入笔记 ${progress.done}/${progress.total}`}
        </p>
      )}

      {plan !== null && (
        <div className="mt-4 rounded-card bg-bg-ui px-3 py-3">
          <p className="text-small text-text-primary">{summary()}</p>
          {plan.skipped.length > 0 && (
            <p className="mt-0.5 text-label text-text-disabled">
              跳过的是：{plan.skipped.join('、')}
            </p>
          )}
          {/*
            What a plugin could not read, in the plugin's own words (`ADR-0163`).
            Shown in the plan rather than after the fact: the user is deciding
            right here whether importing this file is worth it, and a converter
            that failed silently would turn a document into rubble.
          */}
          {plan.failed.length > 0 && (
            <ul className="mt-0.5 space-y-0.5">
              {plan.failed.map((failure) => (
                <li key={failure.source} className="text-label text-functional-error">
                  {failure.source}：{failure.message}
                </li>
              ))}
            </ul>
          )}
          <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto">
            {plan.candidates.map((candidate) => (
              <li key={candidate.source} className="text-label">
                <span className="text-text-secondary">{candidate.title}</span>
                <span className="text-text-disabled"> · 来自 {candidate.source}</span>
                {candidate.media.length > 0 && (
                  <span className="text-text-disabled"> · {candidate.media.length} 个媒体</span>
                )}
                {describeKept(candidate) !== '' && (
                  <span className="text-text-disabled"> · {describeKept(candidate)}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {outcome !== null && (
        <div role="status" className="mt-3 text-small text-text-secondary">
          <p>
            已导入 {outcome.notes} 篇
            {outcome.media === 0 ? '' : `、${outcome.media} 个媒体文件`}
            ，都在笔记列表里。
            {/*
              Precise on purpose: the notes are one history step, and the
              pictures are not in the history at all — attachment files never
              have been (`ADR-0077`), so saying "one undo" about both would be a
              promise this application does not keep.
            */}
            {outcome.notes === 0
              ? ''
              : outcome.media === 0
                ? '笔记可以一次撤销。'
                : '笔记可以一次撤销，复制进来的媒体文件不在撤销历史里。'}
          </p>
          {outcome.failures.length > 0 && (
            <p className="mt-1 text-functional-error">
              没成功的：{outcome.failures.join('、')}
            </p>
          )}
        </div>
      )}

      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            reset();
            onClose();
          }}
          className="rounded-control px-3 py-1.5 text-small text-text-disabled transition-colors hover:text-text-primary"
        >
          关闭
        </button>
        <button
          type="button"
          disabled={plan === null || plan.candidates.length === 0 || isWriting}
          onClick={() => {
            if (plan === null) {
              return;
            }
            setIsWriting(true);
            void onImport(plan, blobs, setProgress)
              .then(setOutcome)
              .finally(() => {
                setIsWriting(false);
                setProgress(null);
              });
          }}
          className="rounded-control bg-brand-primary px-3 py-1.5 text-small text-white transition-colors hover:bg-brand-primary/90 disabled:opacity-60"
        >
          {isWriting ? '正在导入…' : '导入'}
        </button>
      </div>
    </Modal>
  );
};

export default ImportNotesDialog;
