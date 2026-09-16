import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface CopyButtonProps {
  /** The text the clipboard should hold, exactly. */
  readonly text: string;
  /**
   * What is being copied, as a noun the button can say twice: `这段代码`,
   * `这张表`, `这段引用`.
   *
   * The two labels are built from it — `复制这段代码` and `已复制这段代码` — so a
   * reader who cannot see the tick still knows what happened, and every shape's
   * button says the same kind of thing.
   */
  readonly noun: string;
  /** Extra classes for the button itself, when a surface needs its own corner. */
  readonly className?: string | undefined;
}

/**
 * The one copy button (`F-OE-006` AC4, `ADR-0214`).
 *
 * A reader takes a snippet, a table or a quotation out of the page to use it
 * somewhere else, and the clipboard is what all of those destinations accept.
 * The button copies **the text**, never the drawing: colouring, borders and
 * alignment are this application's, and a paste into a terminal or a spreadsheet
 * must not carry them.
 *
 * One button rather than one per shape, because what happened to the reader is
 * one thing — a button that copies for two seconds while its neighbour says
 * something else is a difference nobody asked for. Each surface still decides
 * what the text *is*: a block's own lines, a table as tab-separated values, a
 * quotation as written.
 *
 * @param props - What to copy, what to call it, and how to draw it.
 * @returns The rendered button.
 */
const CopyButton = ({ text, noun, className = '' }: CopyButtonProps) => {
  const [copied, setCopied] = useState(false);
  /** The timer that puts the button back, cleared when it goes away. */
  const reset = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (reset.current !== null) {
        clearTimeout(reset.current);
      }
    },
    [],
  );

  const copy = (): void => {
    const writing = globalThis.navigator?.clipboard?.writeText(text);
    /*
     * No clipboard to write to (an older browser, or a page the browser does not
     * consider secure). Saying so beats a button that looks like it worked — the
     * reader would paste and find nothing.
     */
    if (writing === undefined) {
      setCopied(false);
      return;
    }
    void writing
      .then(() => {
        setCopied(true);
        if (reset.current !== null) {
          clearTimeout(reset.current);
        }
        reset.current = setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => setCopied(false));
  };

  return (
    <button
      type="button"
      onClick={(event) => {
        // The block around this text may be clickable; copying is not opening.
        event.stopPropagation();
        copy();
      }}
      aria-label={copied ? `已复制${noun}` : `复制${noun}`}
      className={`flex items-center gap-1 rounded-full bg-bg-subtle/90 px-2 py-0.5 text-label text-text-secondary shadow-card transition-colors hover:text-text-primary ${className}`}
    >
      {copied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
      {copied ? '已复制' : '复制'}
    </button>
  );
};

export default CopyButton;
