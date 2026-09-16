import { describe, expect, it } from 'vitest';
import { DEFAULT_EXPORT_LAYOUT, type ExportDocument } from '@orgdown/orgdown-export';
import { exportDocumentDownload } from './export-document';
import { exportPreviewAspect, exportPreviewHtml, previewExportText } from './export-preview';

describe('the export preview', () => {
  it('is the export: the same renderer, told which layout to use', () => {
    const html = exportPreviewHtml(DEFAULT_EXPORT_LAYOUT);

    // A complete document, because that is what leaves the application — a
    // preview of a fragment would not show the page at all.
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('@page');
    expect(html).toContain('导出预览');
    // The sample holds one of each thing the layout decides the look of.
    // A heading above all: the preview shows the same anchors the export
    // writes, because it *is* the export (`ADR-0118`).
    expect(html).toContain('<h2 id="这一页是什么">'); // headings
    expect(html).toContain('<blockquote>');   // a block
    expect(html).toContain('<table>');        // a table
    expect(html).toContain('type="checkbox"'); // a checkbox
    expect(html).toContain('https://orgmode.org'); // a link
  });

  it('answers the choices, rather than being one fixed page', () => {
    const a4 = exportPreviewHtml(DEFAULT_EXPORT_LAYOUT);
    const letter = exportPreviewHtml({ ...DEFAULT_EXPORT_LAYOUT, page: 'letter' });
    const wide = exportPreviewHtml({ ...DEFAULT_EXPORT_LAYOUT, margin: 'wide' });
    const large = exportPreviewHtml({ ...DEFAULT_EXPORT_LAYOUT, textSize: 'large' });
    const serif = exportPreviewHtml({ ...DEFAULT_EXPORT_LAYOUT, theme: 'serif' });

    expect(letter).not.toBe(a4);
    // The page rule is where paper and margin live, and it is the same rule the
    // printed file carries.
    expect(letter).toContain('@page { size: Letter;');
    expect(wide).toContain('margin: 25mm');
    expect(large).toContain('--base-size: 17.5px');
    expect(serif).not.toBe(a4);
    // Landscape is the page turned, and nothing else about it changes.
    expect(exportPreviewHtml({ ...DEFAULT_EXPORT_LAYOUT, orientation: 'landscape' })).toContain(
      'size: A4 landscape;',
    );
  });

  it('is the shape of the paper, not a box', () => {
    // A portrait page in a landscape frame would make the preview wrong about
    // the one thing it is best at: how much fits on a page.
    expect(exportPreviewAspect(DEFAULT_EXPORT_LAYOUT)).toBe('210 / 297');
    expect(exportPreviewAspect({ ...DEFAULT_EXPORT_LAYOUT, orientation: 'landscape' })).toBe(
      '297 / 210',
    );
    expect(exportPreviewAspect({ ...DEFAULT_EXPORT_LAYOUT, page: 'legal' })).toBe('216 / 356');
    expect(exportPreviewAspect({ ...DEFAULT_EXPORT_LAYOUT, page: 'a5' })).toBe('148 / 210');
  });
});

/*
 * The document preview (`ADR-0156`): not a second renderer with a sample in it,
 * but the export's own output.
 */
describe('previewExportText', () => {
  const doc: ExportDocument = {
    title: '间隔重复',
    body: '* 为什么有效\n\n忘记不是失败，是间隔本身在起作用。\n',
    headingOffset: 0,
  };

  it('is the file the export would write, character for character', () => {
    // The claim the dialog makes — "this is the file itself" — is a claim about
    // one function being called twice, not about two renderers agreeing.
    expect(previewExportText(doc, 'html', DEFAULT_EXPORT_LAYOUT)).toBe(
      exportDocumentDownload(doc, 'html', DEFAULT_EXPORT_LAYOUT).text,
    );
    expect(previewExportText(doc, 'markdown')).toBe(
      exportDocumentDownload(doc, 'markdown').text,
    );
  });

  it('shows the document at hand rather than the sample', () => {
    const html = previewExportText(doc, 'html');

    expect(html).toContain('间隔重复');
    expect(html).toContain('忘记不是失败');
    // The document's own levels: no offset here, so `*` is the page's `<h1>`.
    expect(html).toContain('<h1 id="为什么有效">');
    // The layout preview's own sample must not leak into a real document's.
    expect(html).not.toContain('这一页是什么');
  });

  it('follows the workspace’s layout, as the download would', () => {
    const wide = previewExportText(doc, 'html', { ...DEFAULT_EXPORT_LAYOUT, margin: 'wide' });

    expect(wide).toContain('margin: 25mm');
  });
});
