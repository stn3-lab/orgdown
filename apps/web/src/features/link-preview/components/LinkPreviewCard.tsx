import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { PreviewDocument } from '@/entities/journal-entry/api/journal-repository';
import OrgText from '@/shared/components/OrgText';
import { useResolvedText } from '../hooks/use-resolved-text';
import { excerptOf, placePreview } from '../model/preview';

interface LinkPreviewCardProps {
  /** The link the card hangs from. */
  readonly anchor: Element;
  /** The document being previewed. */
  readonly preview: PreviewDocument;
}

/**
 * What is on the other end of a link, without leaving the line you are on
 * (`ADR-0056`).
 *
 * The body is drawn by the same renderer the reading surface uses, so a preview
 * cannot show a document that looks like something the note does not — an
 * emphasis, a table and a quote arrive here exactly as they do there. Nothing in
 * it is interactive: it is a look, and the link beneath it is the way in.
 *
 * @param props - The anchor and the document.
 * @returns The floating card.
 */
const LinkPreviewCard = ({ anchor, preview }: LinkPreviewCardProps) => {
  const card = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  /*
   * What another file holds, put in place before the excerpt is cut: a note that
   * begins with `#+INCLUDE:` answers "is this the thing I want?" with the
   * passage, not with the directive (`F-OE-006` US5). Until that is in, the card
   * has nothing to measure and stays hidden rather than showing the file.
   */
  const resolved = useResolvedText(preview.text);
  const excerpt = resolved.pending ? null : excerptOf(resolved.text, preview.label);

  /*
   * Measured, not guessed: the card's height depends on how much of the document
   * survived the excerpt, and a fixed height would either clip a table or leave
   * a gap under a two-line note. Until the measurement is in, the card is
   * invisible — a card that appears in the corner of the window and jumps is
   * worse than one that appears a frame later where it belongs.
   */
  useLayoutEffect(() => {
    const element = card.current;
    if (element === null) {
      return;
    }
    const box = element.getBoundingClientRect();
    setSize({ width: box.width, height: box.height });
  }, [preview, resolved.pending, resolved.text]);

  const placement =
    size === null || excerpt === null
      ? null
      : placePreview(
          anchor.getBoundingClientRect(),
          { top: 0, left: 0, width: size.width, height: size.height },
          { top: 0, left: 0, width: window.innerWidth, height: window.innerHeight },
        );

  return createPortal(
    <div
      ref={card}
      data-org-preview="true"
      /*
       * A mouse convenience, and nothing else: the card holds the document the
       * link already opens, and it carries no control of its own. Announcing a
       * second copy of a document to a screen reader would be noise, so the
       * layer that owns it says so here.
       */
      aria-hidden="true"
      className="fixed z-50 w-80 max-w-[90vw] cursor-pointer rounded-card border border-border-subtle bg-bg-base p-3 shadow-overlay"
      style={{
        top: placement?.top ?? 0,
        left: placement?.left ?? 0,
        visibility: placement === null ? 'hidden' : 'visible',
      }}
    >
      <p className="text-label text-text-secondary">{labelOf(preview)}</p>
      <p className="mt-0.5 text-h3-d font-semibold text-text-primary">{preview.label}</p>
      {excerpt === null ? null : excerpt.text === '' ? (
        <p className="mt-2 text-small text-text-disabled">这一篇还是空的。</p>
      ) : (
        <div className="mt-2 max-h-64 overflow-hidden text-small">
          <OrgText content={excerpt.text} />
        </div>
      )}
      {excerpt?.truncated === true && (
        <p className="mt-2 text-label text-text-disabled">……后面还有。</p>
      )}
    </div>,
    document.body,
  );
};

/**
 * What to call the thing being previewed.
 *
 * A note is a note. An entry is also a day — the day is how people find it in
 * the waterfall, and a preview of an entry that did not say when it was written
 * would be missing the half that identifies it.
 *
 * @param preview - The document.
 * @returns The line above the title.
 */
const labelOf = (preview: PreviewDocument): string =>
  preview.kind === 'note' ? '文稿' : preview.day === '' ? '日记' : `日记 · ${preview.day}`;

export default LinkPreviewCard;
