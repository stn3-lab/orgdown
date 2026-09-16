import type { ReactNode } from 'react';
import { useCodeHighlights } from '@/shared/lib/org/use-code-highlights';

interface OrgCodeProps {
  /** The block's contents, exactly as written, without the markers. */
  readonly code: string;
  /**
   * Everything after `#+BEGIN_SRC`, as written.
   *
   * The raw argument rather than a language name, because `python :results
   * output` is what the file says, and deciding that the language is `python`
   * belongs to the module that owns the list of languages.
   */
  readonly language?: string | undefined;
}

/**
 * A block of code, drawn as the language it says it is.
 *
 * Both surfaces end up here — the note as it is read, and the editor's own
 * block — so a snippet cannot be coloured in one place and grey in the other.
 * Nothing but the characters is ever added: the spans are ranges over the text,
 * and the text between them is rendered exactly as it was written.
 *
 * @param props - The code and what the block named.
 */
const OrgCode = ({ code, language = '' }: OrgCodeProps) => {
  const spans = useCodeHighlights(language, code);
  if (spans === null || spans.length === 0) {
    return <code>{code}</code>;
  }

  const children: ReactNode[] = [];
  let at = 0;
  for (const span of spans) {
    if (span.from > at) {
      children.push(code.slice(at, span.from));
    }
    children.push(
      <span key={span.from} className={span.classes}>
        {code.slice(span.from, span.to)}
      </span>,
    );
    at = span.to;
  }
  if (at < code.length) {
    children.push(code.slice(at));
  }

  /*
   * Plain strings and elements interleave here. Only the elements carry keys —
   * a string is not a child React tracks — and every span already knows where
   * it starts, so the list is stable across renders.
   */
  return <code>{children}</code>;
};

export default OrgCode;
