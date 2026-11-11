/**
 * The values an Org line carries, and the spelling around them (`ADR-0257`).
 *
 * A line is mostly words, and a few of the things in it are **values**: a TODO
 * keyword is a state, `[#A]` is a priority, `:tags:` is a set of names, and
 * `<2026-09-21 Mon>` is a moment. Each one is written with characters that only
 * say what kind of value it is — brackets, colons, delimiters — and every
 * surface that draws the line has to answer the same two questions about them:
 * **what does this say**, and **which characters may be left out**.
 *
 * That answer lives here, once, because two hosts ask it: the reading surface
 * (`shared/components/OrgText`) and the editor's live preview
 * (`features/org-editor/model/live-preview`). A second answer would be a second
 * opinion about what a tag is called, and then a chip and a search could
 * disagree about the same word.
 *
 * Nothing here knows how a value *looks*. The class a chip carries belongs to
 * the surfaces (`ORG_TOKEN_CLASSES`), and the words a moment is spoken with
 * belong to the application, which owns the language. This module answers what
 * the value is, what it was written with, and what is punctuation.
 */

import {
  tokenizeOrgLine,
  type OrgToken,
  type OrgTokenKind,
} from './inline.ts';
import { DEFAULT_TODO_KEYWORDS, type TodoKeywordSet } from './keywords.ts';
import { formatStamp, readStamps, type OrgStamp } from './stamps.ts';
import { normaliseTag } from './tags.ts';

/** Which value a span is. */
export type OrgValueKind = 'todo' | 'priority' | 'tag' | 'timestamp';

/** A half-open character range within one line. */
export interface OrgValueRange {
  readonly start: number;
  readonly end: number;
}

/**
 * One value found on a line.
 *
 * `start`/`end` are the written form: `TODO`, `[#A]`, `:方法`, `#读书`,
 * `<2026-09-21 Mon>`. `hidden` names the characters inside that spelling which
 * are punctuation rather than content — the brackets, the colons — so a surface
 * that draws the value as a shape leaves them out and a surface that edits the
 * line keeps them. `text` is the value itself when saying it needs no language:
 * `#A`, `方法`, `#读书`, `TODO`.
 */
export interface OrgValueSpan {
  readonly kind: OrgValueKind;
  readonly start: number;
  readonly end: number;
  readonly hidden: readonly OrgValueRange[];
  readonly text: string | null;
  /**
   * The moment, for a `timestamp` span.
   *
   * `null` when this spelling says something the moment alone does not — a
   * repeater (`+1w`) or a warning period lives inside the brackets and has
   * nowhere to go in a spoken form, and dropping it would be the surface
   * deciding which of the author's facts to keep. Such a stamp keeps its
   * spelling (`hidden` is empty).
   */
  readonly stamp: OrgStamp | null;
}

/** How a caller already read the line, when it has one shared reading. */
export interface ReadValueSpansOptions {
  /**
   * Tokens for this line.
   *
   * A headline fragment has a context-sensitive trailing tag list, so its host
   * already tokenizes it with `tokenizeHeadlineFragment`. Reusing those tokens
   * keeps the value spans and the syntax marks from disagreeing about where a
   * native `:tag:` list begins and ends.
   */
  readonly tokens?: readonly OrgToken[];
}

/**
 * The moment a stamp names, when the spelling is nothing but that moment.
 *
 * `formatStamp` writes a moment the way Org writes it; a spelling that survives
 * the round trip carries no repeater, no warning period and no second day, so
 * saying it out loud loses nothing but the brackets.
 *
 * @param tokenText - The stamp as written, brackets included.
 * @param stamp - What the stamp parser read from it.
 * @returns `true` when the written form is only the moment.
 */
const saysOnlyTheMoment = (tokenText: string, stamp: OrgStamp): boolean => {
  const written = formatStamp(stamp.day, stamp.startMinutes, stamp.endMinutes);
  return written.slice(1, -1) === tokenText.slice(1, -1);
};

/**
 * The characters a tag is spelled with, of the two ways Org writes one.
 *
 * A headline's list is `:方法:` — the colons are delimiters, and the last tag
 * of the run also owns the colon that closes the list, which is why the closing
 * character is read from the line rather than from the token. A `#读书` typed in
 * a sentence has no delimiter at all.
 *
 * @param line - The line the tag was written on.
 * @param token - The tag token.
 * @param isLastOfRun - Whether no further tag follows immediately.
 * @returns The characters that may be left out.
 */
const tagPunctuation = (
  line: string,
  token: OrgToken,
  isLastOfRun: boolean,
): readonly OrgValueRange[] => {
  if (line[token.start] !== ':') {
    return [];
  }

  const hidden: OrgValueRange[] = [{ start: token.start, end: token.start + 1 }];
  if (isLastOfRun && line[token.end] === ':') {
    hidden.push({ start: token.end, end: token.end + 1 });
  }
  return hidden;
};

/**
 * Whether a tag token is the last of an adjacent `:a:b:` run.
 * @param tokens - The line's tokens.
 * @param index - The tag's position in them.
 * @returns `true` when no tag follows it immediately.
 */
const endsTagRun = (tokens: readonly OrgToken[], index: number): boolean => {
  const token = tokens[index];
  const next = tokens[index + 1];
  return (
    token === undefined ||
    next === undefined ||
    next.kind !== 'tag' ||
    next.start !== token.end
  );
};

/** Token kinds that carry a value, and which value each one is. */
const VALUE_OF_TOKEN: Partial<Record<OrgTokenKind, OrgValueKind>> = {
  keyword: 'todo',
  'keyword-done': 'todo',
  priority: 'priority',
  tag: 'tag',
  timestamp: 'timestamp',
};

/**
 * Reads the values on one line.
 *
 * @param line - A single line of Org Mode text, without its newline.
 * @param keywords - Keywords the document declared; Org's defaults when absent,
 *   because a `TODO` is only a state when the document says it is one.
 * @returns The values in ascending order.
 */
export const readValueSpans = (
  line: string,
  keywords: TodoKeywordSet = DEFAULT_TODO_KEYWORDS,
  options: ReadValueSpansOptions = {},
): readonly OrgValueSpan[] => {
  const tokens = options.tokens ?? tokenizeOrgLine(line, keywords);
  const stamps = line.includes('<') || line.includes('[') ? readStamps(line) : [];
  const spans: OrgValueSpan[] = [];

  for (const [index, token] of tokens.entries()) {
    const kind = VALUE_OF_TOKEN[token.kind];
    if (kind === undefined) {
      continue;
    }

    const written = line.slice(token.start, token.end);

    if (kind === 'timestamp') {
      const stamp = stamps.find((candidate) => candidate.column === token.start) ?? null;
      const speaks = stamp !== null && saysOnlyTheMoment(written, stamp);
      spans.push({
        kind,
        start: token.start,
        end: token.end,
        // A moment that cannot be said without the spelling keeps the spelling.
        hidden: speaks ? [{ start: token.start, end: token.end }] : [],
        text: null,
        stamp: speaks ? stamp : null,
      });
      continue;
    }

    if (kind === 'priority') {
      // `[#A]` says a priority in brackets; `#A` is the cookie itself, and that
      // is what the task board calls the same priority.
      spans.push({
        kind,
        start: token.start,
        end: token.end,
        hidden: [
          { start: token.start, end: token.start + 1 },
          { start: token.end - 1, end: token.end },
        ],
        text: written.replace(/^\[|\]$/gu, ''),
        stamp: null,
      });
      continue;
    }

    if (kind === 'tag') {
      spans.push({
        kind,
        start: token.start,
        end: token.end,
        hidden: tagPunctuation(line, token, endsTagRun(tokens, index)),
        text: line[token.start] === ':' ? normaliseTag(written) : written,
        stamp: null,
      });
      continue;
    }

    // A keyword is the value itself: no character of `TODO` is punctuation, and
    // the chip is the shape (`ADR-0058`).
    spans.push({ kind, start: token.start, end: token.end, hidden: [], text: written, stamp: null });
  }

  return spans;
};

/**
 * The characters a surface may leave out of a written range.
 *
 * Asked once so that neither host re-derives it: the reading surface skips
 * ahead to the end of what it left out, and the editor hands each range to
 * `Decoration.replace`, where a range left over would be a decoration over
 * nothing.
 *
 * @param span - A value from {@link readValueSpans}.
 * @returns The punctuation ranges, in ascending order.
 */
export const hiddenRangesOf = (span: OrgValueSpan): readonly OrgValueRange[] =>
  [...span.hidden].sort((a, b) => a.start - b.start || a.end - b.end);

/**
 * Where a value ends on screen once its punctuation is left out.
 *
 * A `:a:b:` run hides the colon that closes it, which sits *after* the last
 * token — a caller advancing by the token's end would draw that colon back as
 * prose, which is exactly the kind of drift between two surfaces this module
 * exists to prevent.
 *
 * @param span - A value from {@link readValueSpans}.
 * @returns The offset a drawing surface continues from.
 */
export const drawnEndOf = (span: OrgValueSpan): number =>
  span.hidden.reduce((end, range) => Math.max(end, range.end), span.end);
