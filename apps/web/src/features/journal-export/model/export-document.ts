/**
 * Exporting one document (`F-OI-001`).
 *
 * Two scopes share this: a whole note (US-OI-001.6's other half — until now a
 * note could not leave the app at all) and one section of it, taken from the
 * heading the cursor is inside.
 *
 * Both are "a title and the content under it", which is why they end up here
 * rather than in two near-copies: the difference is what the title is and how
 * deep the content underneath it sits.
 */

import { codeHtml } from '@orgdown/orgdown-code';
import { analyzeHeading, noteSlug, resolveIncludes, type OrgSubtree } from '@orgdown/orgdown-core';
import {
  DEFAULT_EXPORT_LAYOUT,
  exportToDocx,
  exportToEpub,
  type ContributedTheme,
  type ExportAssetLoader,
  type ExportLayout,
} from '@orgdown/orgdown-export';

/*
 * The renderers live in `@orgdown/orgdown-export` — the command line exports a
 * note as a document too — and are re-exported here under the names this module
 * has always used.
 */
export { documentToMarkdown, documentToHtml as documentToHtmlDocument } from '@orgdown/orgdown-export';

import {
  documentToHtml as renderHtml,
  documentToMarkdown as renderMarkdown,
  type ExportDocument,
} from '@orgdown/orgdown-export';

export type { ExportDocument };

/**
 * The formats a single document can leave in.
 *
 * Markdown and HTML are text; Word and EPUB are packages of XML parts, which is
 * why {@link exportDocumentFile} answers with bytes for those two and not for
 * the others.
 */
export type DocumentFormat = 'markdown' | 'html' | 'docx' | 'epub';

/** Longest title we will write, so a pasted line cannot become a file name. */
const MAX_TITLE_LENGTH = 60;

/** Trims a title to something a file name can hold. */
const titleOf = (text: string): string => {
  const single = text.replace(/\s+/g, ' ').trim();
  return single.length <= MAX_TITLE_LENGTH ? single : `${single.slice(0, MAX_TITLE_LENGTH - 1)}…`;
};

/** What a caller can add to a document's export (`ADR-0085`, `ADR-0160`). */
export interface ExportExtras {
  /** Reads an attachment for the two package formats, when the caller can. */
  readonly loadAsset?: ExportAssetLoader;
  /** Themes a plugin contributed, for an HTML export to render in. */
  readonly themes?: readonly ContributedTheme[];
}

/** What a download needs: a name, the text, and its type. */
export interface DocumentDownload {
  readonly fileName: string;
  readonly text: string;
  readonly mimeType: string;
}

/** A file an export produced: either text, or bytes. */
export type DocumentFile =
  | {
      readonly kind: 'text';
      readonly fileName: string;
      readonly mimeType: string;
      readonly text: string;
    }
  | {
      readonly kind: 'bytes';
      readonly fileName: string;
      readonly mimeType: string;
      readonly bytes: Uint8Array;
    };

/**
 * A whole note, as a document.
 * @param note - Title and body of the note.
 * @returns The document to export.
 */
export const noteDocument = (note: {
  readonly title: string;
  readonly body: string;
}): ExportDocument => ({
  title: note.title,
  body: note.body,
  headingOffset: 1,
});

/**
 * One section, as a document of its own (`F-OI-001` US-OI-001.6).
 *
 * The section's own headline becomes the title, so it is not repeated: the
 * exported file opens with the section's name once, exactly as the reader sees
 * it. An untitled headline — `*` on its own — still gets a name, because a file
 * called "untitled" is worse than a file called "节选".
 *
 * @param subtree - The section {@link subtreeAt} found.
 * @returns The document to export.
 */
export const sectionDocument = (subtree: OrgSubtree): ExportDocument => ({
  title: subtree.title === '' ? '节选' : subtree.title,
  body: subtree.lines.slice(1).join('\n'),
  headingOffset: 1 - subtree.level,
});

/**
 * One selection, as a document of its own (`F-OI-001` US-OI-001.6).
 *
 * The third scope the specification names, and the smallest: the words the user
 * highlighted in the editor. Two things decide what the document is called. A
 * selection that starts on a heading is a section — its title is that heading,
 * and the line is not repeated — and a selection that starts mid-sentence has no
 * name of its own, so its first line becomes one, capped so that a paragraph
 * cannot become a file name.
 *
 * @param text - Selected text, as it stands in the file.
 * @param fallbackTitle - Title to use when the selection starts with nothing
 *   nameable, usually the note it came from.
 * @returns The document to export.
 */
export const selectionDocument = (text: string, fallbackTitle: string): ExportDocument => {
  const [first = '', ...rest] = text.split('\n');
  const heading = analyzeHeading(first);

  if (heading.isHeading && heading.title !== '') {
    return {
      title: titleOf(heading.title),
      body: rest.join('\n'),
      headingOffset: 1 - heading.level,
    };
  }

  return {
    title: titleOf(first.trim()) || titleOf(fallbackTitle),
    body: text,
    // The selection is a fragment of a document whose title is one level up.
    headingOffset: 1,
  };
};

/**
 * Prepares a download.
 *
 * The file is named after the document rather than after the action: someone
 * who exports three sections has three files, and "orgdown-export.md" three
 * times is a folder nobody can use.
 *
 * @param doc - The document.
 * @param format - Format to write.
 * @param layout - Theme and page settings; HTML only.
 * @returns The name, the text and the MIME type.
 */
export const exportDocumentDownload = (
  doc: ExportDocument,
  format: DocumentFormat,
  layout: ExportLayout = DEFAULT_EXPORT_LAYOUT,
  /** Themes a plugin contributed (`ADR-0160`); HTML only, like the layout. */
  themes: readonly ContributedTheme[] = [],
): DocumentDownload => {
  const slug = noteSlug(doc.title);
  const name = slug === '' ? 'orgdown-export' : slug;

  return format === 'html'
    ? {
        fileName: `${name}.html`,
        text: renderHtml(doc, layout, { highlight: codeHtml, themes }),
        mimeType: 'text/html;charset=utf-8',
      }
    : {
        fileName: `${name}.md`,
        text: renderMarkdown(doc),
        mimeType: 'text/markdown;charset=utf-8',
      };
};

/**
 * The document an export writes, with every `#+INCLUDE:` read out (`ADR-0169`).
 *
 * One function rather than a step each caller remembers: the **preview** and the
 * **download** have to show the same file, and the way a preview drifts is by
 * taking one fewer step than the thing it previews. A document with no include
 * comes back untouched, so this costs nothing where there is nothing to read.
 *
 * @param doc - The document, as written.
 * @param read - Reads a workspace file, or answers `null` when there is none.
 * @returns The document with its includes resolved.
 */
export const resolveExportBody = async (
  doc: ExportDocument,
  read: (path: string) => Promise<string | null>,
): Promise<ExportDocument> => {
  const body = await resolveIncludes(doc.body, read);
  return body.text === doc.body ? doc : { ...doc, body: body.text };
};

/**
 * Prepares a download in any of the formats.
 *
 * The three share a name and a shape; what differs is whether the file is text
 * or a package (Word). The reader for pictures is handed in rather than looked
 * up here: the export model does not know where attachments live, and a
 * document exported without one is still a document.
 *
 * @param doc - The document.
 * @param format - Format to write.
 * @param layout - Theme and page settings; HTML only.
 * @param extras - What the caller can add: a reader for attachments (`ADR-0085`)
 *   and the themes a plugin contributed (`ADR-0160`, HTML only, like the layout).
 * @returns The name, the type and either the text or the bytes.
 */
export const exportDocumentFile = async (
  doc: ExportDocument,
  format: DocumentFormat,
  layout: ExportLayout = DEFAULT_EXPORT_LAYOUT,
  extras: ExportExtras = {},
): Promise<DocumentFile> => {
  const loadAsset = extras.loadAsset;
  const slug = noteSlug(doc.title);
  const name = slug === '' ? 'orgdown-export' : slug;

  if (format === 'docx') {
    return {
      kind: 'bytes',
      fileName: `${name}.docx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      bytes: await exportToDocx(doc, { loadAsset }),
    };
  }

  if (format === 'epub') {
    return {
      kind: 'bytes',
      fileName: `${name}.epub`,
      mimeType: 'application/epub+zip',
      bytes: await exportToEpub(doc, { loadAsset }),
    };
  }

  {
    const { fileName, text, mimeType } = exportDocumentDownload(
      doc,
      format,
      layout,
      extras.themes ?? [],
    );
    return { kind: 'text', fileName, text, mimeType };
  }
};
