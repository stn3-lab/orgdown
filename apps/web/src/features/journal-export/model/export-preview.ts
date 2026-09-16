/**
 * What the layout choices look like (`F-OI-002` US-OI-002.5).
 *
 * The settings have been adjustable for a while and invisible until the next
 * export, which makes them a guess: paper, orientation, margin, size and theme
 * are exactly the things you have to *see* to choose between.
 *
 * The preview is the export. It is rendered by the same function the note export
 * calls (`documentToHtml`) with the same layout object, so a preview that
 * disagreed with the file would be a second renderer that had drifted — and the
 * sample below is built to show what the choices affect: headings, prose, a
 * list, a checkbox, a link, a block and a table.
 */

import {
  DEFAULT_EXPORT_LAYOUT,
  documentToHtml,
  type ContributedTheme,
  type ExportDocument,
  type ExportLayout,
} from '@orgdown/orgdown-export';
import { exportDocumentDownload } from './export-document';

/**
 * A document holding one of each thing the layout decides the look of.
 *
 * Deliberately not the user's notes: a preview that showed whatever happened to
 * be on screen would change when the page did, and the question this answers is
 * "what does this paper size do to a paragraph", not "what did I write today".
 */
const SAMPLE_BODY = [
  '* 这一页是什么',
  '这是一段正文，用来看行宽、字号与行距：纸边距变宽，这一段会变窄；字号变大，它会变长。',
  '',
  '** 一段清单',
  '- 普通的一条',
  '- [ ] 还没做的一条',
  '- [X] 做完的一条',
  '',
  '** 引用与链接',
  '#+begin_quote',
  '排版是内容离开工作区时穿的衣服。',
  '#+end_quote',
  '',
  '见 [[https://orgmode.org][Org Mode 官网]]。',
  '',
  '** 一张表',
  '| 项目 | 值 |',
  '|------+----|',
  '| 纸张 | 由你选 |',
  '| 字号 | 由你选 |',
  '',
].join('\n');

/** The document the preview renders. */
const SAMPLE: ExportDocument = {
  title: '导出预览',
  body: SAMPLE_BODY,
  headingOffset: 1,
};

/**
 * Renders the sample with a layout, as a standalone HTML document.
 *
 * @param layout - Theme and page settings.
 * @param themes - Themes a plugin contributed (`ADR-0160`), so a theme the user
 *   just picked is the theme the sample is drawn in.
 * @returns The document to show in the preview frame.
 */
export const exportPreviewHtml = (
  layout: ExportLayout,
  themes: readonly ContributedTheme[] = [],
): string => documentToHtml(SAMPLE, layout, { themes });

/**
 * The paper's own proportions, as a CSS `aspect-ratio` value.
 *
 * The frame has to look like the page it is showing: A4 is tall, Letter is a
 * little wider for the same height, landscape is either of them turned. Showing
 * a wide box for a portrait page would make the one choice the preview is best
 * at — "how much fits on a page" — the one it got wrong.
 *
 * Millimetres, as the ISO sizes are printed, and the US sizes in their own.
 */
const PAPER_MM: Readonly<Record<ExportLayout['page'], readonly [number, number]>> = {
  a4: [210, 297],
  a5: [148, 210],
  letter: [216, 279],
  legal: [216, 356],
};

/**
 * The preview frame's shape.
 * @param layout - Theme and page settings.
 * @returns A value for the `aspect-ratio` property.
 */
export const exportPreviewAspect = (layout: ExportLayout): string => {
  const [short, long] = PAPER_MM[layout.page];
  const [width, height] = layout.orientation === 'landscape' ? [long, short] : [short, long];
  return `${width} / ${height}`;
};

/**
 * What an export would write, before it is written (`F-OI-001`, `ADR-0156`).
 *
 * Not a second renderer: this is the *same* function the download calls, with
 * the same document and the same layout, so a preview that disagreed with the
 * file would mean the export had two paths rather than one. That is the whole
 * reason this can be trustworthy at all — a renderer written for the dialog
 * would be a copy of the renderer, and copies drift.
 *
 * The text formats only. Word and EPUB are packages, and a package is not
 * something a frame can show; they carry this same content with their own
 * typography, which the dialog says out loud rather than pretending to preview.
 *
 * @param doc - The document that would be exported.
 * @param format - Which text format to preview.
 * @param layout - Theme and page settings, as the export would use them.
 * @param themes - Themes a plugin contributed (`ADR-0160`).
 * @returns The file's own text.
 */
export const previewExportText = (
  doc: ExportDocument,
  format: 'html' | 'markdown',
  layout: ExportLayout = DEFAULT_EXPORT_LAYOUT,
  themes: readonly ContributedTheme[] = [],
): string => exportDocumentDownload(doc, format, layout, themes).text;
