/**
 * Lightweight, single-line analysis of Org Mode syntax.
 *
 * This is deliberately *not* a complete Org parser. Stage 1 needs just enough
 * structure to highlight the syntax OrgDown itself writes and to recognise the
 * task-ish markers an Inbox entry can carry. Anything unrecognised is treated
 * as plain text, which keeps the module safe to run on arbitrary user input.
 */

import {
  DEFAULT_TODO_KEYWORDS,
  stateOfKeyword,
  type TodoKeywordSet,
} from './keywords.ts';

/**
 * A TODO keyword as it appears in a headline.
 *
 * A word rather than a fixed pair: a document declares its own set
 * (`keywords.ts`), and `TODO`/`DONE` are the defaults rather than the whole
 * vocabulary.
 */
export type OrgKeyword = string;

/** Priority cookie values, i.e. `[#A]`, `[#B]`, `[#C]`. */
export type OrgPriority = 'A' | 'B' | 'C';

/** Checkbox states, i.e. `[ ]`, `[-]`, `[X]`. */
export type OrgCheckbox = 'empty' | 'partial' | 'done';

/** Structural facts extracted from a line. */
export interface OrgHeadingFacts {
  /** Whether the line is an Org heading. */
  readonly isHeading: boolean;
  /** Heading depth (number of leading asterisks); `0` for non-headings. */
  readonly level: number;
  /** TODO keyword, when present. */
  readonly keyword: OrgKeyword | null;
  /** Priority cookie, when present. */
  readonly priority: OrgPriority | null;
  /** Heading title with keyword, priority cookie and tags removed. */
  readonly title: string;
  /** Trailing `:tag:list`, without the surrounding colons. */
  readonly tags: readonly string[];
}

/** Kinds of inline token the highlighter understands. */
export type OrgTokenKind =
  | 'heading'
  | 'keyword'
  | 'keyword-done'
  | 'priority'
  | 'tag'
  | 'link'
  | 'timestamp'
  | 'code'
  /**
   * Emphasised text: `*bold*`, `/italic/`, `_underline_`, `+strike+`.
   *
   * The token covers the **contents**, not the markers, because the markers are
   * punctuation and the contents are what someone wrote. Org's rule for all
   * text markup is `PRE MARKER CONTENTS MARKER POST` (`org-syntax` §5.17), and
   * the delimiter is what tells these four kinds apart.
   */
  | 'emphasis-bold'
  | 'emphasis-italic'
  | 'emphasis-underline'
  | 'emphasis-strike'
  /**
   * One of the markers around an emphasis token.
   *
   * Its own kind because the two surfaces want different things from it: the
   * editor draws it quietly and keeps it visible (the user is editing the text,
   * and the text is what it says), while the reading surface drops it and shows
   * the meaning instead — the same treatment `[[target][label]]` already gets.
   */
  | 'emphasis-marker'
  /**
   * A drawer marker: `:PROPERTIES:`, `:LOGBOOK:`, `:END:`.
   *
   * Org's punctuation rather than the user's writing, so it is drawn quietly.
   * Only a line that is *nothing but* a marker counts — `:Note: something` is a
   * property line, and a line of prose that happens to start with a colon is
   * prose (`F-OE-003`).
   */
  | 'drawer'
  /**
   * A reference to a named block, `((name))` (`F-OE-001`, `ADR-0018`).
   *
   * Its own kind rather than a link, because it means something different: a
   * link carries a target that can be resolved anywhere, while this is a name
   * that only means anything inside the document it was written in.
   */
  | 'block-reference'
  /**
   * A URL somebody typed as itself, `https://example.com` (`ADR-0211`).
   *
   * Its own kind rather than a `link`, because it was not written as a link: it
   * has no target and no label, the address *is* both, and a surface that wants
   * to say "this was written as a link" has to be able to tell the two apart.
   * Org draws plain links as links too (measured on 31.1), so this is the one
   * case where a word in a sentence becomes pressable.
   */
  | 'bare-link'
  | 'checkbox'
  | 'checkbox-partial'
  | 'checkbox-done';

/** A half-open character range within a single line. */
export interface OrgToken {
  readonly kind: OrgTokenKind;
  readonly start: number;
  readonly end: number;
}

/** A line that is nothing but a drawer marker, e.g. `:PROPERTIES:` or `:END:`. */
const DRAWER_MARKER = /^\s*:[A-Za-z0-9_-]+:\s*$/;

const HEADING_PATTERN = /^(\*+)\s+(.*)$/;
const STARS_PATTERN = /^\*+/;
const PRIORITY_PATTERN = /^\[#([ABC])\](?:\s+|$)/;
/**
 * Org's trailing tag list, `:one:two:`.
 *
 * Letters and digits of any script, because a tag is a word before it is a
 * token — `:读书:技术:` is what the user wrote, and an ASCII-only class would
 * silently leave it in the heading's title. `/` joins them into a namespace
 * (`:读书/技术:`), which is the only hierarchy Org's own syntax offers.
 */
const TAG_PATTERN = /\s+:([\p{L}\p{N}_@#%:/-]+):\s*$/u;
/**
 * The same trailing tag list on a headline fragment.
 *
 * Journal entries keep their first line without the serialized `*`: the file
 * writes it back as a headline, while the editable surface receives the text
 * that belongs after the stars. The tag list is still Org's list, so it may
 * begin at the start of a line that consists only of tags.
 */
const HEADLINE_FRAGMENT_TAG_PATTERN = /(?:^|\s+):([\p{L}\p{N}_@#%:/-]+):\s*$/u;

/**
 * Finds the keyword a heading starts with.
 *
 * The longest match wins, so a document that declares both `TODO` and
 * `TODOLATER` reads `TODOLATER` as one keyword rather than as a keyword and a
 * word. A keyword has to be a whole word: it is followed by whitespace or by
 * the end of the heading.
 *
 * @param rest - Heading text after the stars.
 * @param keywords - Keywords the document declared.
 * @returns The keyword, or `null` when the heading starts with none of them.
 */
const matchKeyword = (rest: string, keywords: TodoKeywordSet): string | null => {
  const candidates = [...keywords.open, ...keywords.done].sort((a, b) => b.length - a.length);

  for (const keyword of candidates) {
    if (keyword === '' || !rest.startsWith(keyword)) {
      continue;
    }
    const after = rest.slice(keyword.length);
    if (after === '' || /^\s/u.test(after)) {
      return keyword;
    }
  }

  return null;
};

/**
 * How much of a heading line is markup rather than title.
 *
 * The stars, and the space Org requires after them: `*` alone is a heading
 * whose title is empty, and leaving the space behind would draw every heading
 * as if it were indented by one space. Both surfaces that hide the stars —
 * live preview while writing, the reading surface while reading — take the
 * length from here, so they cannot hide different amounts of the same line.
 *
 * @param line - A single line of Org text.
 * @returns The number of leading characters that are markup; `0` for a line
 *   that is not a heading.
 */
export const headingPrefixLength = (line: string): number => /^\*+[ \t]*/u.exec(line)?.[0].length ?? 0;

/**
 * Analyses a single line as an Org heading.
 *
 * Non-heading lines are returned with `isHeading: false` and the raw line as
 * `title`, so callers can render a document line-by-line without branching.
 *
 * @param line - A single line of Org Mode text, without its newline.
 * @param keywords - Keywords the document declared; Org's defaults when absent.
 * @returns Structural facts about the line.
 */
export const analyzeHeading = (
  line: string,
  keywords: TodoKeywordSet = DEFAULT_TODO_KEYWORDS,
): OrgHeadingFacts => {
  const headingMatch = HEADING_PATTERN.exec(line);
  if (headingMatch === null) {
    return {
      isHeading: false,
      level: 0,
      keyword: null,
      priority: null,
      title: line,
      tags: [],
    };
  }

  const level = headingMatch[1].length;
  let rest = headingMatch[2];
  let tags: readonly string[] = [];

  const tagMatch = TAG_PATTERN.exec(rest);
  if (tagMatch !== null) {
    tags = tagMatch[1].split(':').filter((tag) => tag.length > 0);
    rest = rest.slice(0, tagMatch.index).trimEnd();
  }

  let keyword: OrgKeyword | null = null;
  const keywordMatch = matchKeyword(rest, keywords);
  if (keywordMatch !== null) {
    keyword = keywordMatch;
    // The keyword and the title are separated by whitespace, and the title
    // begins after it.
    rest = rest.slice(keywordMatch.length).trimStart();
  }

  let priority: OrgPriority | null = null;
  const priorityMatch = PRIORITY_PATTERN.exec(rest);
  if (priorityMatch !== null) {
    priority = priorityMatch[1] as OrgPriority;
    rest = rest.slice(priorityMatch[0].length);
  }

  return {
    isHeading: true,
    level,
    keyword,
    priority,
    title: rest.trim(),
    tags,
  };
};

/** Patterns scanned across the whole line, in declaration order. */
/**
 * An inline Org link, `[[target]]` or `[[target][label]]`.
 *
 * Declared once because two readers depend on the exact shape: the tokenizer
 * that highlights it, and {@link parseInlineLink}, which has to take the same
 * text apart again.
 */
const LINK_PATTERN = /\[\[[^\]]+\](?:\[[^\]]*\])?\]/g;

/** An inline Org link. */
export interface OrgLink {
  /** What the link points at, verbatim. */
  readonly target: string;
  /** Text to show, which is the target when the link has no description. */
  readonly label: string;
}

/**
 * Takes an inline link apart.
 *
 * @param text - Raw token text, e.g. `[[https://example.com][Example]]`.
 * @returns The target and label, or `null` when the text is not one link.
 */
export const parseInlineLink = (text: string): OrgLink | null => {
  const match = /^\[\[([^\]]+)\](?:\[([^\]]*)\])?\]$/.exec(text.trim());
  if (match === null) {
    return null;
  }

  const target = match[1].trim();
  if (target === '') {
    return null;
  }

  const label = match[2]?.trim() ?? '';
  return { target, label: label === '' ? target : label };
};

/**
 * The text inside a verbatim or code span (`=x=` or `~x~`), without its
 * delimiters.
 *
 * Org writes these two objects with a delimiter on each side, and the
 * delimiters are the same characters for both — a reader does not need to see
 * them to know the text is literal, and every surface that draws one wants the
 * same answer. Keeping the rule here means the reading surface, the editor and
 * the exporter cannot disagree about where the value starts.
 *
 * @param tokenText - Raw token text, e.g. `=const x = 1=`.
 * @returns The text between the delimiters; the input when it has none.
 */
export const codeSpanContents = (tokenText: string): string => {
  if (tokenText.length < 2) {
    return tokenText;
  }
  const first = tokenText[0];
  const last = tokenText[tokenText.length - 1];
  if (first !== last || (first !== '=' && first !== '~')) {
    return tokenText;
  }
  return tokenText.slice(1, -1);
};

/** How many times one character occurs in a string. */
const countOf = (text: string, character: string): number =>
  text.split(character).length - 1;

/** Punctuation that tells a sentence apart from the address inside it. */
const TRAILING_PUNCTUATION = /[.,;:!?'"]+$/u;

/**
 * Reads a URL somebody typed as itself (`ADR-0211`).
 *
 * Org's own rule, measured on Emacs 31.1: a plain `https://…` in a sentence is a
 * link, its label is the address, and **the sentence's punctuation is not part
 * of it** — `see https://example.com/a, and` links `https://example.com/a`. A
 * closing bracket is kept when the address opened it itself
 * (`…/Foo_(bar)` is one link) and dropped when it belongs to the sentence
 * around it (`(https://example.com/d)`).
 *
 * `mailto:` is read too (`ADR-0215`): Org's plain links include it, and this
 * application's own link handling already understands the scheme — what it did
 * not do was recognise one typed as itself. The rest of Org's list (`ftp:`,
 * `news:`, `shell:`, two Emacs-specific schemes) stays text: none of them is a
 * scheme this application can act on, and a link nobody can follow is worse than
 * the words (`ADR-0211`).
 *
 * @param text - The token as written.
 * @returns The target (which is also the label), or `null` when it is not one.
 */
export const parseBareLink = (text: string): OrgLink | null => {
  const trimmed = text.trim();
  if (!/^(?:https?:\/\/|mailto:)/iu.test(trimmed)) {
    return null;
  }

  let url = trimmed.replace(TRAILING_PUNCTUATION, '');
  /*
   * Brackets: one that the address itself opened belongs to it, and one that
   * closes something outside does not. Counting is the whole rule — Org's regex
   * does the same thing with a nested pattern.
   */
  while (url.endsWith(')') || url.endsWith(']')) {
    const close = (url.at(-1) as string);
    const open = close === ')' ? '(' : '[';
    if (countOf(url, open) >= countOf(url, close)) {
      break;
    }
    url = url.slice(0, -1);
  }

  return url === '' ? null : { target: url, label: url };
};

/**
 * Finds the link a caret or click sits on.
 *
 * The counterpart of the highlighter, for the other direction: the editor draws
 * a link where the tokenizer says one is, and has to answer "what did the user
 * just click on?" with the same ranges, or a link would be highlighted in one
 * place and unclickable in another.
 *
 * @param line - A single line of Org text.
 * @param offset - Character offset within that line.
 * @returns The link under the offset, or `null` when there is none.
 */
export const linkAtOffset = (line: string, offset: number): OrgLink | null => {
  if (offset < 0 || offset > line.length) {
    return null;
  }

  for (const token of tokenizeOrgLine(line)) {
    // Either edge counts as "on the link", so a click just past the closing
    // bracket is not a miss.
    if (token.kind !== 'link' || offset < token.start || offset > token.end) {
      continue;
    }
    return parseInlineLink(line.slice(token.start, token.end));
  }

  return null;
};

const INLINE_PATTERNS: readonly {
  readonly kind: OrgTokenKind;
  readonly pattern: RegExp;
}[] = [
  { kind: 'link', pattern: LINK_PATTERN },
  /*
   * A URL typed as itself (`ADR-0211`). Permissive on purpose: what may end a
   * link is punctuation's question, and {@link parseBareLink} answers it for
   * every surface at once.
   */
  { kind: 'bare-link', pattern: /\b(?:https?:\/\/|mailto:)[^\s<>"'`]+/gu },
  /*
   * `((name))` — the short way of pointing at a `#+NAME:` block. Bare names
   * only: `((` is also how someone writes a parenthetical aside, so anything
   * with a space or punctuation in it stays prose.
   */
  { kind: 'block-reference', pattern: /\(\([\p{L}\p{N}][\p{L}\p{N}._-]*\)\)/gu },
  { kind: 'timestamp', pattern: /(?:<|\[)\d{4}-\d{2}-\d{2}[^>\]]*[>\]]/g },
  { kind: 'code', pattern: /=[^=\n]+=|~[^~\n]+~/g },
  /*
   * Hashtags, the way people actually type them. Org itself only treats a
   * `:tag:` list as tags when it ends a headline, but an Inbox needs the
   * `#tag` form too, and the lookbehind keeps `#` inside a URL from matching.
   */
  { kind: 'tag', pattern: /(?<=^|\s)#[\p{L}\p{N}_/-]+/gu },
  /*
   * A checkbox only counts inside a list item. `[ ]` in the middle of a
   * sentence is somebody quoting brackets, and rendering an interactive box
   * over it would invite a click that edits their prose (ADR-0010); `*` is not
   * a bullet, so a heading starting with `[ ]` stays a heading.
   */
  { kind: 'checkbox-done', pattern: /(?<=^\s*(?:[-+]|\d+[.)])\s+)\[[Xx]\]/g },
  { kind: 'checkbox-partial', pattern: /(?<=^\s*(?:[-+]|\d+[.)])\s+)\[-\]/g },
  { kind: 'checkbox', pattern: /(?<=^\s*(?:[-+]|\d+[.)])\s+)\[ \]/g },
];

/**
 * Finds the structural tokens at the start of a heading (stars, keyword and
 * priority cookie) plus the trailing tag list.
 * @param line - A single line of Org Mode text.
 * @param keywords - Keywords the document declared; Org's defaults when absent.
 * @returns Tokens in ascending start order.
 */
const tokenizeHeadingStructure = (
  line: string,
  keywords: TodoKeywordSet,
): OrgToken[] => {
  const facts = analyzeHeading(line, keywords);
  if (!facts.isHeading) {
    return [];
  }

  const tokens: OrgToken[] = [];
  const stars = STARS_PATTERN.exec(line)?.[0].length ?? 0;
  tokens.push({ kind: 'heading', start: 0, end: stars });

  let cursor = stars;
  const skipSpaces = () => {
    const spaces = /^\s*/.exec(line.slice(cursor))?.[0].length ?? 0;
    cursor += spaces;
  };
  skipSpaces();

  if (facts.keyword !== null && line.startsWith(facts.keyword, cursor)) {
    tokens.push({
      kind: stateOfKeyword(keywords, facts.keyword) === 'done' ? 'keyword-done' : 'keyword',
      start: cursor,
      end: cursor + facts.keyword.length,
    });
    cursor += facts.keyword.length;
    skipSpaces();
  }

  if (facts.priority !== null) {
    const cookie = `[#${facts.priority}]`;
    if (line.startsWith(cookie, cursor)) {
      tokens.push({ kind: 'priority', start: cursor, end: cursor + cookie.length });
      cursor += cookie.length;
    }
  }

  if (facts.tags.length > 0) {
    const tagText = `:${facts.tags.join(':')}:`;
    const tagStart = line.lastIndexOf(tagText);
    if (tagStart >= cursor) {
      /*
       * One token per tag, not one token for the whole `:a:b:` list, so callers
       * can offer each tag separately — a clickable chip, or a tag extracted on
       * its own — without re-parsing the line.
       */
      let offset = tagStart;
      for (const tag of facts.tags) {
        const end = offset + 1 + tag.length;
        tokens.push({ kind: 'tag', start: offset, end });
        offset = end;
      }
    }
  }

  return tokens;
};

/**
 * Finds a trailing Org tag list on a headline written without its stars.
 *
 * The context matters: `:Note:` in prose is prose, while the same text at the
 * end of a journal entry's first line is the tag list Org would read after the
 * entry is serialized as a headline. Keeping this separate from
 * {@link tokenizeOrgLine} means a document body does not silently acquire tags
 * it never declared.
 *
 * @param line - A single line of Org text.
 * @returns One token per trailing tag, in source order.
 */
const tokenizeHeadlineFragmentTags = (line: string): OrgToken[] => {
  const match = HEADLINE_FRAGMENT_TAG_PATTERN.exec(line);
  const list = match?.[1];
  if (list === undefined) {
    return [];
  }

  const tags = list.split(':').filter((tag) => tag.length > 0);
  if (tags.length === 0) {
    return [];
  }

  let offset = line.lastIndexOf(`:${list}:`);
  if (offset < 0) {
    return [];
  }

  return tags.map((tag) => {
    const token = { kind: 'tag' as const, start: offset, end: offset + 1 + tag.length };
    offset = token.end;
    return token;
  });
};

/**
 * Org's text markup, `org-syntax` §5.17.
 *
 * The shape is `PRE MARKER CONTENTS MARKER POST`, and the three constraints are
 * what keep markup from swallowing ordinary writing:
 *
 * * `PRE` is whitespace, `-`, `(`, `{`, `'`, `"`, or the start of the line;
 * * `CONTENTS` may not begin or end with whitespace;
 * * `POST` is whitespace, `-`, `.`, `,`, `;`, `:`, `!`, `?`, `'`, `)`, `}`,
 *   `[`, `"`, `\`, or the end of the line.
 *
 * Those are the reason `5 * 3` and `+ buy milk` stay prose: a space after the
 * marker is enough to disqualify it.
 */
const MARKUP_PRE = '(?<=^|[\\s\\-({\'"])';
const MARKUP_POST = '(?=$|[\\s\\-,.;:!?\')}["\\\\\\]])';

/**
 * The markup whose contents are emphasised, rather than verbatim.
 *
 * `=` and `~` are text markup as well, but their contents are a plain string
 * rather than a series of objects, and they already have a token kind (`code`).
 * These four are the ones whose contents are styled as the writing they are.
 */
const EMPHASIS_RULES: readonly {
  readonly kind: Extract<
    OrgTokenKind,
    'emphasis-bold' | 'emphasis-italic' | 'emphasis-underline' | 'emphasis-strike'
  >;
  /** The delimiter, escaped for use inside a regular expression. */
  readonly marker: string;
}[] = [
  { kind: 'emphasis-bold', marker: '\\*' },
  { kind: 'emphasis-italic', marker: '/' },
  { kind: 'emphasis-underline', marker: '_' },
  { kind: 'emphasis-strike', marker: '\\+' },
];

/**
 * Builds the pattern for one marker character.
 * @param marker - The delimiter, escaped for a regular expression.
 * @returns A pattern matching a whole `MARKER CONTENTS MARKER` span.
 */
const emphasisPattern = (marker: string): RegExp =>
  new RegExp(
    `${MARKUP_PRE}${marker}(?=[^\\s${marker}])[^${marker}\\n]*?[^\\s${marker}]${marker}${MARKUP_POST}`,
    'gu',
  );

/**
 * Finds emphasised spans and splits each one into its markers and its contents.
 *
 * Splitting rather than keeping the span whole is what lets the two surfaces
 * differ: the editor keeps the markers and draws them quietly, the reading
 * surface drops them and draws what they meant. A span whose contents carry
 * another markup object is not nested here — {@link resolveOverlaps} keeps the
 * outer token, so `*a =b= c*` is bold and the inner verbatim is not separately
 * marked. Org allows the nesting; a flat token list cannot express it, and the
 * document renderer is where nesting belongs.
 *
 * @param line - A single line of Org Mode text.
 * @returns Unordered candidate tokens.
 */
const tokenizeEmphasis = (line: string): OrgToken[] => {
  const tokens: OrgToken[] = [];

  for (const { kind, marker } of EMPHASIS_RULES) {
    for (const match of line.matchAll(emphasisPattern(marker))) {
      const start = match.index ?? 0;
      const end = start + match[0].length;
      tokens.push({ kind: 'emphasis-marker', start, end: start + 1 });
      tokens.push({ kind, start: start + 1, end: end - 1 });
      tokens.push({ kind: 'emphasis-marker', start: end - 1, end });
    }
  }

  return tokens;
};

/**
 * Scans every inline pattern across the line.
 * @param line - A single line of Org Mode text.
 * @returns Unordered candidate tokens.
 */
const tokenizeInlinePatterns = (line: string): OrgToken[] => {
  const tokens: OrgToken[] = [];
  for (const { kind, pattern } of INLINE_PATTERNS) {
    pattern.lastIndex = 0;
    for (const match of line.matchAll(pattern)) {
      const start = match.index ?? 0;
      /*
       * A typed URL ends where the address ends, not where the character run
       * does (`ADR-0211`): the comma after it belongs to the sentence, and a
       * token that swallowed the comma would make every renderer delete it. The
       * token's end is therefore the *trimmed* end, and the punctuation stays in
       * the gap between tokens — which every surface already draws as text.
       */
      const end =
        kind === 'bare-link'
          ? start + (parseBareLink(match[0])?.label.length ?? match[0].length)
          : start + match[0].length;
      tokens.push({ kind, start, end });
    }
  }
  return tokens;
};

/**
 * Resolves overlapping candidates by preferring the earliest, then the longest
 * match, and discarding anything that starts inside an accepted token.
 * @param tokens - Candidate tokens.
 * @returns Non-overlapping tokens in ascending start order.
 */
const resolveOverlaps = (tokens: readonly OrgToken[]): OrgToken[] => {
  const sorted = [...tokens].sort((a, b) => a.start - b.start || b.end - a.end);
  const accepted: OrgToken[] = [];
  let boundary = -1;

  for (const token of sorted) {
    if (token.end <= token.start || token.start < boundary) {
      continue;
    }
    accepted.push(token);
    boundary = token.end;
  }

  return accepted;
};

/**
 * Tokenises a single line for syntax highlighting.
 *
 * The returned ranges are non-overlapping and sorted, so a renderer can walk
 * them in order and emit the gaps as plain text.
 *
 * @param line - A single line of Org Mode text, without its newline.
 * @returns Non-overlapping tokens in ascending start order.
 */
export const tokenizeOrgLine = (
  line: string,
  keywords: TodoKeywordSet = DEFAULT_TODO_KEYWORDS,
): readonly OrgToken[] => {
  // A drawer marker is the whole line, so there is nothing else on it to scan.
  if (DRAWER_MARKER.test(line)) {
    return [{ kind: 'drawer', start: 0, end: line.length }];
  }

  return resolveOverlaps([
    ...tokenizeHeadingStructure(line, keywords),
    ...tokenizeEmphasis(line),
    ...tokenizeInlinePatterns(line),
  ]);
};

/**
 * Tokenises the first line of a journal entry or another headline fragment.
 *
 * A fragment is the text Org would put after a headline's stars. It has the
 * same inline syntax as any line, plus the native trailing `:tag:list:` that
 * belongs to the headline. This function is deliberately not the default for
 * every non-heading line: only the caller knows that a line is a headline
 * fragment.
 *
 * @param line - The fragment, without a leading `*` or newline.
 * @returns Non-overlapping tokens in ascending start order.
 */
export const tokenizeHeadlineFragment = (line: string): readonly OrgToken[] =>
  resolveOverlaps([
    ...tokenizeHeadlineFragmentTags(line),
    ...tokenizeEmphasis(line),
    ...tokenizeInlinePatterns(line),
  ]);
