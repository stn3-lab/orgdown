/**
 * HTML output, as the application asks for it (`F-OI-001`).
 *
 * The renderer lives in `@orgdown/orgdown-export` — the same place the command
 * line gets it from — and what stays here is the translation from the app's
 * bundle, whose entries carry the bucket they live in.
 */

import {
  exportToHtml,
  type ContributedTheme,
  type ExportLayout,
} from '@orgdown/orgdown-export';
import { toExportedBundle, type ExportBundle } from './export-bundle';

/**
 * Renders what is on screen as a standalone HTML document.
 *
 * @param bundle - Entries and notes to render, in the order they appear.
 * @param title - Document title.
 * @param layout - Theme and page settings (`F-OI-002`).
 * @param themes - Themes a plugin contributed (`ADR-0160`).
 * @returns A complete HTML document.
 */
export const exportToHtmlDocument = (
  bundle: ExportBundle,
  title: string,
  layout?: ExportLayout,
  themes: readonly ContributedTheme[] = [],
): string =>
  layout === undefined
    ? exportToHtml(toExportedBundle(bundle), title)
    : exportToHtml(toExportedBundle(bundle), title, layout, themes);
