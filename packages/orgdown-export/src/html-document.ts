import { buildHtmlDocument } from './document.ts';
import { escapeHtml, orgToHtml } from './html.ts';
import { DEFAULT_EXPORT_LAYOUT, type ExportLayout } from './layout.ts';
import { formatJournalDay } from './dates.ts';
import type { ExportBundle } from './bundle.ts';
import type { ContributedTheme } from './themes.ts';

/**
 * Renders a bundle as a standalone HTML document (`F-OI-001`).
 *
 * The readable sibling of {@link exportToMarkdown}, for the case where the
 * output should be read rather than edited. Content goes through the Org
 * renderer rather than being treated as plain text, so lists, links and
 * checkboxes arrive intact — for entries and for the notes a search matched
 * alike.
 *
 * @param bundle - Entries and notes to render, in the order they appear.
 * @param title - Document title.
 * @param layout - Theme and page settings (`F-OI-002`).
 * @param themes - Themes the workspace's plugins contributed (`ADR-0160`).
 * @returns A complete HTML document.
 */
export const exportToHtml = (
  bundle: ExportBundle,
  title: string,
  layout: ExportLayout = DEFAULT_EXPORT_LAYOUT,
  themes: readonly ContributedTheme[] = [],
): string => {
  const body: string[] = [`<h1>${escapeHtml(title)}</h1>`];
  let currentDay: string | null = null;

  for (const entry of bundle.entries) {
    if (entry.day !== currentDay) {
      currentDay = entry.day;
      body.push(`<h2>${escapeHtml(formatJournalDay(entry.day))}</h2>`);
    }
    body.push(orgToHtml(entry.content));
  }

  for (const note of bundle.notes) {
    body.push(`<h2>${escapeHtml(note.title)}</h2>`);
    /*
     * A note is a section of *this* document, so its own headings start two
     * levels in: a `*` heading under `## Title` is an `<h3>`. Without the offset
     * every note's first heading arrived as another `<h1>`, competing with the
     * document's own title and skipping a level on the way down.
     */
    body.push(orgToHtml(note.body, { headingOffset: 2 }));
  }

  return buildHtmlDocument({ title, body: body.join('\n'), layout, themes });
};
