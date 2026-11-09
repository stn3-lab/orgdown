import { useEffect, useMemo, useState } from 'react';
import type { ContributedTheme, ExportDocument, ExportLayout } from '@orgdown/orgdown-export';
import { useWorkspace } from '@/app/providers/workspace-context';
import Modal from '@/shared/components/Modal';
import SheetHeader from '@/shared/components/SheetHeader';
import Segmented from '@/shared/components/Segmented';
import { resolveExportBody } from '../model/export-document';
import { exportPreviewAspect, previewExportText } from '../model/export-preview';

/** Which text shape the preview is showing. */
type PreviewFormat = 'html' | 'markdown';

interface ExportPreviewDialogProps {
  /** Whether the dialog is open. */
  readonly open: boolean;
  /** The document that would be exported, or `null` when there is none yet. */
  readonly doc: ExportDocument | null;
  /** Theme and page settings, exactly as the export would use them. */
  readonly layout: ExportLayout;
  /** Themes a plugin contributed, so a preview cannot miss one (`ADR-0160`). */
  readonly themes?: readonly ContributedTheme[] | undefined;
  /** Puts the dialog away. */
  readonly onClose: () => void;
}

/**
 * What the export would write, before it is written (`F-OI-001`, `ADR-0156`).
 *
 * Exporting used to be a download and a look: choosing between Markdown and
 * HTML, or between themes, meant writing a file to find out what came out, and a
 * layout preview showing somebody else's sample only answered half of it. This
 * shows **the export itself** — the same function the download calls, with the
 * same document and the same layout — so the question "is this what I want to
 * hand over" can be asked before anything leaves the application.
 *
 * Two shapes are offered because two of the four formats are text: an HTML
 * preview is a page in the paper's own proportions, and a Markdown preview is
 * the source. Word and EPUB are packages, and the dialog says so rather than
 * pretending to show one.
 *
 * @param props - Component props.
 * @returns The rendered dialog.
 */
const ExportPreviewDialog = ({
  open,
  doc,
  layout,
  themes = [],
  onClose,
}: ExportPreviewDialogProps) => {
  const { storage } = useWorkspace();
  const [format, setFormat] = useState<PreviewFormat>('html');
  /*
   * The download reads every `#+INCLUDE:` before it writes (`ADR-0169`), so the
   * preview has to as well — otherwise a document with a quoted passage is
   * previewed as the directive and written as the passage, and the dialog's
   * whole claim ("this is the file itself") is false for exactly the documents
   * whose content is hardest to predict (`ADR-0190`).
   */
  const [resolved, setResolved] = useState<ExportDocument | null>(doc);

  useEffect(() => {
    /*
     * A closed dialog is not a preview. Resolving includes and rendering the
     * export body while it is closed made every unrelated page render of a
     * large document parse the whole document, which showed up as blank frames
     * while scrolling.
     */
    if (!open || doc === null) {
      setResolved(null);
      return undefined;
    }

    let cancelled = false;
    setResolved(doc);
    void resolveExportBody(doc, (path) =>
      storage.readText(path).then(
        (text) => text ?? null,
        () => null,
      ),
    ).then((next) => {
      if (!cancelled) {
        setResolved(next);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [doc, open, storage]);

  const text = useMemo(
    () =>
      !open || resolved === null
        ? ''
        : previewExportText(resolved, format, layout, themes),
    [format, layout, open, resolved, themes],
  );

  return (
    <Modal open={open} title="导出预览" onClose={onClose}>
      <SheetHeader eyebrow="导出" title="导出预览" onClose={onClose} />
      <p className="text-small text-text-secondary">{doc === null ? '' : doc.title}</p>
      <Segmented
        label="看哪一种"
        options={[
          { value: 'html', label: 'HTML' },
          { value: 'markdown', label: 'Markdown' },
        ]}
        value={format}
        onChange={setFormat}
      />

      {format === 'html' ? (
        <iframe
          title="导出预览"
          srcDoc={text}
          /*
           * No scripts, no forms, no navigation: the export is a document, and
           * the frame says so rather than trusting what it is given.
           */
          sandbox=""
          /*
           * The paper's own proportions, so the one thing a preview is best at —
           * "how much fits on a page" — is the thing it gets right. A longer
           * note scrolls inside the page it is standing on.
           */
          style={{ aspectRatio: exportPreviewAspect(layout) }}
          className="mx-auto mt-3 max-h-[36rem] w-full max-w-[30rem] rounded-card border border-border-default bg-white"
        />
      ) : (
        <pre
          data-export-preview-text
          className="mt-3 max-h-[36rem] overflow-auto rounded-card border border-border-default bg-bg-ui p-3 text-label whitespace-pre-wrap text-text-secondary"
        >
          {text}
        </pre>
      )}

    </Modal>
  );
};

export default ExportPreviewDialog;
