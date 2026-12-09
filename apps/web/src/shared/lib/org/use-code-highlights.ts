import { useEffect, useState } from 'react';
import {
  cachedHighlights,
  ensureHighlights,
  type CodeHighlightSpan,
} from '@/shared/lib/code-highlight';

/**
 * The spans a code block should be drawn with, once its grammar is here.
 *
 * A grammar arrives over the network or out of a chunk file, so the first frame
 * of any block is plain text and every frame after it is not. That is the
 * honest order: the text was always there, and the colour is an improvement on
 * it rather than a condition of showing it.
 *
 * @param argument - Everything after `#+BEGIN_SRC`, as written.
 * @param code - The block's contents, exactly as written.
 * @returns The spans, or `null` when there is nothing to draw beyond the text.
 */
export const useCodeHighlights = (
  argument: string,
  code: string,
): readonly CodeHighlightSpan[] | null => {
  /*
   * A language that has already been loaded is drawn on the first frame, which
   * is the common case: a page of notes holds several blocks in the same
   * language, and scrolling back to one should not flash.
   */
  const [spans, setSpans] = useState<readonly CodeHighlightSpan[] | null>(() =>
    cachedHighlights(argument, code),
  );

  useEffect(() => {
    let cancelled = false;
    const known = cachedHighlights(argument, code);
    if (known !== null) {
      setSpans(known);
      return () => {
        cancelled = true;
      };
    }

    setSpans(null);
    void ensureHighlights(argument, code).then(() => {
      /*
       * A block that scrolled away, or a language nobody has a grammar for,
       * draws nothing extra — the text is already on screen either way.
       */
      if (cancelled) {
        return;
      }
      setSpans(cachedHighlights(argument, code));
    });

    return () => {
      cancelled = true;
    };
  }, [argument, code]);

  return spans;
};
