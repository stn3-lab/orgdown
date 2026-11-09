import { useLayoutEffect, useRef, useState } from 'react';
import { bodyLineHeightFromStyle } from '@/shared/lib/style/body-line-height';

/**
 * How long a document may take before its placeholder appears.
 *
 * A fast read finishes first, so the page keeps the same direct path it had
 * before this feedback existed.
 */
export const DOCUMENT_OPENING_SKELETON_DELAY_MS = 120;

/**
 * How long a document may take before the placeholder names what is happening.
 *
 * The wait is real, so it is reported rather than turned into a fabricated
 * percentage.
 */
export const DOCUMENT_OPENING_STATUS_DELAY_MS = 800;

interface SkeletonRow {
  readonly width: number;
  readonly heading?: boolean;
}

const SKELETON_ROWS: readonly SkeletonRow[] = [
  { width: 34, heading: true },
  { width: 88 },
  { width: 76 },
  { width: 84 },
  { width: 62 },
  { width: 0 },
  { width: 90 },
  { width: 71 },
  { width: 79 },
  { width: 48 },
];

interface DocumentOpeningSkeletonProps {
  /** Whether the read has lasted long enough to say it is still running. */
  readonly showStatus: boolean;
}

/**
 * The shape of a document while its file is still being read.
 *
 * The rows are sized from the same computed body line height the editor uses,
 * so replacing the placeholder with the real document does not change the
 * leading. The window chrome stays live throughout: only the content area
 * waits.
 *
 * @param props - Component props.
 * @returns The document-shaped placeholder.
 */
const DocumentOpeningSkeleton = ({ showStatus }: DocumentOpeningSkeletonProps) => {
  const measureRef = useRef<HTMLDivElement>(null);
  const [lineHeight, setLineHeight] = useState<number | null>(null);

  useLayoutEffect(() => {
    const measure = measureRef.current;
    const ownerWindow = measure?.ownerDocument.defaultView;
    if (measure === null || ownerWindow === undefined || ownerWindow === null) {
      return;
    }
    setLineHeight(bodyLineHeightFromStyle(ownerWindow.getComputedStyle(measure)));
  }, []);

  const rowHeight = lineHeight === null ? 'var(--text-content--line-height)' : `${lineHeight}px`;

  return (
    <div
      data-note-opening-skeleton
      aria-busy="true"
      className="border-y border-border-toolbar py-4"
    >
      {!showStatus && <span className="sr-only">正在打开文稿</span>}
      <div
        ref={measureRef}
        aria-hidden="true"
        className="font-content-serif motion-safe:animate-pulse"
        style={{
          fontSize: 'var(--text-content)',
          lineHeight: 'var(--text-content--line-height)',
        }}
      >
        {SKELETON_ROWS.map((row, index) => (
          <span
            key={index}
            data-note-opening-line={row.heading === true ? 'heading' : 'body'}
            className="flex items-center"
            style={{ height: rowHeight }}
          >
            {row.width > 0 && (
              <span
                className="block rounded-[3px] bg-bg-ui"
                style={{
                  width: `${String(row.width)}%`,
                  height: row.heading === true ? '0.78em' : '0.56em',
                }}
              />
            )}
          </span>
        ))}
      </div>
      {showStatus && (
        <p role="status" className="mt-2 text-label text-text-disabled">
          正在打开文稿…
        </p>
      )}
    </div>
  );
};

export default DocumentOpeningSkeleton;
