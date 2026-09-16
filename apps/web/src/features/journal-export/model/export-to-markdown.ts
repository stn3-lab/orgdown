/**
 * Markdown output, as the application asks for it (`F-OI-001`).
 *
 * The renderer itself lives in `@orgdown/orgdown-export`, because two things
 * render a bundle now: this application and the command line. What stays here is
 * the translation — the app's bundle carries entry references, and the renderer
 * takes days and text.
 */

import { exportToMarkdown as renderMarkdown } from '@orgdown/orgdown-export';
import { toExportedBundle, type ExportBundle } from './export-bundle';

export {
  markdownBlock,
  type MarkdownBlockOptions,
} from '@orgdown/orgdown-export';

/**
 * Renders what is on screen as a Markdown document.
 *
 * @param bundle - Entries and notes to render, in the order they appear.
 * @param title - Document title.
 * @returns Markdown text terminated by a single newline.
 */
export const exportToMarkdown = (bundle: ExportBundle, title: string): string =>
  renderMarkdown(toExportedBundle(bundle), title);
