/**
 * A document on its way out: a title, and the content under it (`F-OI-001`).
 *
 * Two scopes are this shape — a whole note, and one section of one — and the
 * difference between them is only what the title is and how deep the content
 * under it sits. An export of a *set* of things (what a search matched) is a
 * different shape, and lives in `bundle.ts`.
 *
 * It is here rather than in the application because the command line exports a
 * note as a document too, and two assemblies of "title plus body" would
 * eventually disagree about the blank line, the offset, or the trailing
 * newline — the three things this function is.
 */

import { buildHtmlDocument } from './document.ts';
import { escapeHtml, orgToHtml } from './html.ts';
import { DEFAULT_EXPORT_LAYOUT, type ExportLayout } from './layout.ts';
import { markdownBlock } from './markdown.ts';
import type { ContributedTheme } from './themes.ts';

/** A document on its way out. */
export interface ExportDocument {
  /** The document's own title, written as its level-one heading. */
  readonly title: string;
  /** Everything under the title, still Org. */
  readonly body: string;
  /**
   * Levels to add to the body's headlines.
   *
   * The title takes level one, so what is inside has to move with it: a note's
   * `* Summary` is the second level of the exported document, and a section
   * written at `** Notes` keeps its children one level under its new title.
   */
  readonly headingOffset: number;
}

/**
 * Renders a document as Markdown.
 * @param doc - The document.
 * @returns Markdown text terminated by a single newline.
 */
export const documentToMarkdown = (doc: ExportDocument): string => {
  const block = markdownBlock(doc.body, { headingOffset: doc.headingOffset });

  return [`# ${doc.title}`, '', ...block.lines, ...block.definitions]
    .join('\n')
    .trimEnd()
    .concat('\n');
};

/** What a caller can add to a document's HTML (`ADR-0060`, `ADR-0160`). */
export interface DocumentHtmlOptions {
  /**
   * Draws a code block's contents, when the caller has the engine (`ADR-0064`);
   * omitted, code is the characters it is written with.
   */
  readonly highlight?: ((argument: string, code: string) => string) | undefined;
  /** Themes the workspace's plugins contributed (`ADR-0160`). */
  readonly themes?: readonly ContributedTheme[] | undefined;
}

/**
 * Renders a document as a standalone HTML file.
 * @param doc - The document.
 * @param layout - Theme and page settings (`F-OI-002`).
 * @param options - Highlighting, and the themes a plugin contributed.
 * @returns A complete HTML document.
 */
export const documentToHtml = (
  doc: ExportDocument,
  layout: ExportLayout = DEFAULT_EXPORT_LAYOUT,
  options: DocumentHtmlOptions = {},
): string =>
  buildHtmlDocument({
    title: doc.title,
    body: `<h1>${escapeHtml(doc.title)}</h1>\n${orgToHtml(doc.body, {
      headingOffset: doc.headingOffset,
      highlight: options.highlight,
    })}`,
    layout,
    themes: options.themes ?? [],
  });
