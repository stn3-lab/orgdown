/**
 * Reading other people's notes (`F-DP-006`, `ADR-0075`).
 *
 * Three entry points so far, all with the same shape: turn a file into an Org
 * note, and **report what could not be read** rather than dropping it quietly.
 *
 * * **Markdown** — what a second brain is leaving behind in 2026;
 * * **HTML** — what an export from other applications produces;
 * * **OPML** — an outline, which is already the shape of a document here.
 */

export {
  KEPT_REASONS,
  markdownToOrg,
  type ImportAsset,
  type ImportedMarkdown,
  type KeptReason,
  type KeptLine,
} from './markdown.ts';

export { decodeEntities, htmlToOrg, tokenizeHtml, type HtmlToken } from './html.ts';

export { docxToOrg, readNumbering, readRelationships, readStyles } from './docx.ts';
export { partAsText, readZipEntries, type ReadZipEntry } from './zip-read.ts';

export { opmlToOrg } from './opml.ts';
export { readEnex, type EnexNote } from './enex.ts';
export { notionTitle, notionZipToNotes } from './notion.ts';
