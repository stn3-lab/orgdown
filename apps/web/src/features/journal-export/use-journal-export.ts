import {
  buildWorkspaceArchive,
  DEFAULT_EXPORT_LAYOUT,
  exportJournalToEpub,
  type ContributedTheme,
  type ExportLayout,
} from '@orgdown/orgdown-export';
import type { StoragePort } from '@/shared/lib/storage';
import { downloadBytes } from '@/shared/lib/dom/download-bytes';
import { downloadText } from '@/shared/lib/dom/download-text';
import type { AttachmentRepository } from '@/entities/attachment/api/attachment-repository';
import { attachmentLoader } from './model/attachment-loader';
import {
  isEmptyBundle,
  toExportedBundle,
  withResolvedIncludes,
  type ExportBundle,
} from './model/export-bundle';
import { exportToMarkdown } from './model/export-to-markdown';
import { exportToHtmlDocument } from './model/export-to-html';
import { openPrintWindow, printHtmlDocument } from './model/print-html-document';
import { readWorkspaceFiles } from '@/features/workspace-export/model/workspace-files';

/** What a request to export a PDF ended up doing. */
export type PdfExportOutcome =
  /** A print dialog was opened; the user saves the file from there. */
  | 'printed'
  /** The browser refused to open a window, usually a pop-up blocker. */
  | 'blocked'
  /** There was nothing to print. */
  | 'empty';

/** The output side of the capture loop (`F-OI-001`). */
export interface JournalExport {
  /**
   * Downloads what is on screen as a Markdown document.
   * @param load - Loads the entries and notes to render.
   * @param title - Document title.
   */
  readonly exportMarkdown: (load: () => Promise<ExportBundle>, title: string) => Promise<void>;
  /**
   * Downloads what is on screen as a standalone HTML document.
   * @param load - Loads the entries and notes to render.
   * @param title - Document title.
   */
  readonly exportHtml: (load: () => Promise<ExportBundle>, title: string) => Promise<void>;
  /**
   * Downloads what is on screen as one EPUB (`F-OI-001` US-OI-001.2).
   *
   * The book's own name and its chapters come from the bundle rather than from
   * the document title: a diary says which stretch of days it covers
   * (`journalBookTitle`), and one chapter is one day, oldest first (`ADR-0154`).
   *
   * @param load - Loads the entries and notes to render.
   */
  readonly exportBook: (load: () => Promise<ExportBundle>) => Promise<void>;
  /**
   * Prints what is on screen, which is how a PDF is produced (`F-OI-001` AC5).
   *
   * @param load - Loads the content. It runs *after* the print window opens,
   *   because that window can only be opened while the click that asked for it
   *   is still recent — and reading a directory is not instant.
   * @param title - Document title.
   * @returns What happened, so the caller can explain a refusal.
   */
  readonly exportPdf: (
    load: () => Promise<ExportBundle>,
    title: string,
  ) => Promise<PdfExportOutcome>;
  /**
   * Downloads the workspace: `notes/` and `journal/`, each file at its own path
   * (`F-OI-001`, `ADR-0180`).
   *
   * Not a rendering, and not only the journal: this is the way out for somebody
   * whose writing lives in a browser carrier, and the only export that can be
   * unpacked into a working folder.
   */
  readonly exportWorkspace: () => Promise<WorkspaceExportOutcome>;
}

/** What happened to a workspace export. */
export interface WorkspaceExportOutcome {
  /** How many files went in. */
  readonly files: number;
  /** Paths that were listed but could not be read, so they are not in it. */
  readonly unreadable: readonly string[];
}

/**
 * Creates the export actions.
 *
 * The raw export copies file contents verbatim rather than regenerating them,
 * because the waterfall must never be a source (ADR-0007 decision 4). It exists
 * for browser-only storage, where there is no folder to fall back on.
 *
 * @param storage - Workspace carrier, used to read files verbatim.
 * @param layout - How the exported documents look and print (`F-OI-002`).
 * @returns The export actions.
 */
export const useJournalExport = (
  storage: StoragePort,
  layout: ExportLayout = DEFAULT_EXPORT_LAYOUT,
  /**
   * What the caller can add (`ADR-0086`, `ADR-0160`): a reader for attachments,
   * and the themes a plugin contributed.
   */
  extras: {
    readonly attachments?: AttachmentRepository;
    readonly themes?: readonly ContributedTheme[];
  } = {},
): JournalExport => {
  const attachments = extras.attachments;
  const themes = extras.themes ?? [];
  /*
   * Reading a workspace file for an `#+INCLUDE:` (`ADR-0168`). Kept here rather
   * than in each export: every one of them hands its bundle through the same
   * resolution, so "what is on screen is what leaves" is one rule and not four.
   */
  const read = (path: string): Promise<string | null> =>
    storage.readText(path).catch(() => null);
  const loadResolved = async (load: () => Promise<ExportBundle>): Promise<ExportBundle> =>
    withResolvedIncludes(await load(), read);

  return {
  exportMarkdown: async (load, title) => {
    const bundle = await loadResolved(load);
    if (isEmptyBundle(bundle)) {
      return;
    }
    downloadText('orgdown-export.md', exportToMarkdown(bundle, title), 'text/markdown;charset=utf-8');
  },

  exportHtml: async (load, title) => {
    const bundle = await loadResolved(load);
    if (isEmptyBundle(bundle)) {
      return;
    }
    downloadText(
      'orgdown-export.html',
      exportToHtmlDocument(bundle, title, layout, themes),
      'text/html;charset=utf-8',
    );
  },

  exportBook: async (load) => {
    const bundle = await loadResolved(load);
    if (isEmptyBundle(bundle)) {
      return;
    }
    /*
     * Pictures travel with the book (`ADR-0086`): a diary with photographs in it
     * that arrived as filenames would be a different diary. A picture that cannot
     * be read keeps its label instead.
     */
    const bytes = await exportJournalToEpub(toExportedBundle(bundle), {
      ...(attachments === undefined ? {} : { loadAsset: attachmentLoader(attachments) }),
    });
    downloadBytes('orgdown-journal.epub', bytes, 'application/epub+zip');
  },

  exportPdf: async (load, title) => {
    const target = openPrintWindow();
    if (target === null) {
      return 'blocked';
    }

    const bundle = await loadResolved(load);
    if (isEmptyBundle(bundle)) {
      target.close();
      return 'empty';
    }

    printHtmlDocument(target, exportToHtmlDocument(bundle, title, layout, themes));
    return 'printed';
  },

  exportWorkspace: async () => {
    const { files, unreadable } = await readWorkspaceFiles(storage);
    if (files.length === 0) {
      return { files: 0, unreadable };
    }
    const bytes = await buildWorkspaceArchive(files);
    downloadBytes('orgdown-workspace.zip', bytes, 'application/zip');
    return { files: files.length, unreadable };
  },
  };
};
