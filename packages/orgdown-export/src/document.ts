import { escapeHtml } from './html.ts';
import { DEFAULT_EXPORT_LAYOUT, exportLayoutStyles, type ExportLayout } from './layout.ts';
import type { ContributedTheme } from './themes.ts';

/** Options for {@link buildHtmlDocument}. */
export interface HtmlDocumentOptions {
  /** Document title, used for the tab and the heading. */
  readonly title: string;
  /** Rendered body, already HTML. */
  readonly body: string;
  /** Theme and page settings (`F-OI-002`); the default look when omitted. */
  readonly layout?: ExportLayout;
  /** Themes the workspace's plugins contributed, for the layout to resolve (`ADR-0160`). */
  readonly themes?: readonly ContributedTheme[] | undefined;
}

/*
 * The stylesheet is self-contained, because an export has to work as a single
 * file someone can email or open years later. Where it comes from is a detail
 * of this package: `layout.ts` owns the appearance, this module owns the
 * skeleton around it.
 */

/**
 * Wraps rendered HTML in a standalone document.
 * @param options - Title, body and the appearance to render it in.
 * @returns A complete HTML document.
 */
export const buildHtmlDocument = ({
  title,
  body,
  layout = DEFAULT_EXPORT_LAYOUT,
  themes = [],
}: HtmlDocumentOptions): string =>
  [
    '<!doctype html>',
    '<html lang="zh-CN">',
    '<head>',
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    `<title>${escapeHtml(title)}</title>`,
    `<style>${exportLayoutStyles(layout, themes)}</style>`,
    '</head>',
    '<body>',
    `<main>${body}</main>`,
    '</body>',
    '</html>',
    '',
  ].join('\n');
