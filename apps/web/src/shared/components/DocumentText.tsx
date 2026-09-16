import { splitDocument } from '@orgdown/orgdown-core';
import { useMemo } from 'react';
import IncludedText from './IncludedText';
import OrgText, { type OrgTextProps } from './OrgText';

/**
 * A document's text, with somebody else's text drawn where it asked for it
 * (`F-OE-006` US5).
 *
 * The editor draws a `#+INCLUDE:` line as the line plus a framed passage below
 * it. The surfaces that are **not** the editor did not, and the difference was
 * visible: an entry that says `#+INCLUDE: "notes/间隔重复.org"` read out the
 * directive and nothing else, so the one place a reader passes by most often
 * showed the file instead of the writing (`ADR-0168` §4 named this gap).
 *
 * Two things make this a whole component rather than a branch inside `OrgText`:
 *
 * * **the frame belongs to the other file.** An include is drawn read-only, and
 *   only a reader that knows it is looking at somebody else's file can refuse a
 *   checkbox inside it. `OrgText` draws one stretch of text and takes no view on
 *   where it came from.
 * * **a line number is a line number of the document.** Between the cuts sit
 *   runs of the document's own lines, and a run after an include starts at line
 *   n — so a checkbox in it has to be reported back with that offset, or the
 *   toggle would be applied to whichever line happens to sit at the same index
 *   of the whole entry. The offset is computed here, by construction, instead of
 *   being passed in and forgotten.
 *
 * @param props - The document, and what the surface does with its own lines.
 * @returns The runs and the framed passages, in the order they were written.
 */
const DocumentText = ({ content, onToggleCheckbox, ...text }: OrgTextProps) => {
  const slices = useMemo(() => splitDocument(content), [content]);

  /** The document line the slice about to be drawn starts at. */
  let line = 0;

  return (
    <>
      {slices.map((slice, index) => {
        const start = line;
        line += slice.kind === 'text' ? slice.text.split('\n').length : 1;

        return slice.kind === 'include' ? (
          <IncludedText
            key={`include-${index}`}
            directive={slice.directive}
            written={slice.written}
            inducedLevel={slice.inducedLevel}
          />
        ) : (
          <OrgText
            key={`text-${index}`}
            content={slice.text}
            {...text}
            onToggleCheckbox={
              onToggleCheckbox === undefined
                ? undefined
                : (lineIndex) => onToggleCheckbox(lineIndex + start)
            }
          />
        );
      })}
    </>
  );
};

export default DocumentText;
