/**
 * Structural parser for a whole Org Mode document.
 *
 * This is the read side of the source-of-truth contract (ADR-0002): it derives
 * line ranges and property drawers from the text and never owns the text. Every
 * index it reports refers to the exact offsets in the input, so callers can
 * perform byte-preserving edits by line range instead of re-serialising.
 *
 * Scope is deliberately structural, not semantic. Headline nesting, drawers and
 * the document preamble are understood; anything else is passed through as body
 * text. Tests in this package are the executable form of that promise.
 */

import { parseDrawerProperty } from './drawers.ts';
import { analyzeHeading, type OrgKeyword, type OrgPriority } from './inline.ts';

/** A headline together with the line ranges that make it up. */
export interface OrgHeading {
  /** Heading depth: the number of leading asterisks. */
  readonly level: number;
  /** Title with keyword, priority cookie and tags removed. */
  readonly title: string;
  /** TODO keyword, when present. */
  readonly keyword: OrgKeyword | null;
  /** Priority cookie, when present. */
  readonly priority: OrgPriority | null;
  /** Trailing `:tag:list`, without the surrounding colons. */
  readonly tags: readonly string[];
  /** Zero-based index of the headline itself. */
  readonly line: number;
  /** Zero-based index of the first line after the headline. */
  readonly bodyStart: number;
  /**
   * Zero-based index of the first line of the heading's own content: after the
   * property drawer when one is present, otherwise equal to `bodyStart`.
   */
  readonly contentStart: number;
  /** Zero-based, exclusive end of the heading's own content. */
  readonly bodyEnd: number;
  /** Zero-based, exclusive end of the heading and its entire subtree. */
  readonly subtreeEnd: number;
  /** Property drawer entries, empty when there is no usable drawer. */
  readonly properties: ReadonlyMap<string, string>;
  /** Whether a terminated `:PROPERTIES: ... :END:` drawer was found. */
  readonly hasPropertyDrawer: boolean;
}

/** A parsed document, retaining the source lines for range-based editing. */
export interface OrgDocument {
  /** Source lines, without line terminators. */
  readonly lines: readonly string[];
  /** Lines before the first headline; `#+` keywords usually live here. */
  readonly preamble: readonly string[];
  /** Headlines in document order. */
  readonly headings: readonly OrgHeading[];
}

const DRAWER_START = ':PROPERTIES:';
const DRAWER_END = ':END:';

/**
 * A planning line: `SCHEDULED:`, `DEADLINE:` or `CLOSED:`.
 *
 * Org's own order under a headline is headline, planning line, property drawer —
 * so a drawer that follows one still belongs to that heading, and a document
 * that never reads the planning line would report the heading as having no
 * properties at all.
 */
const PLANNING_LINE = /^\s*(?:SCHEDULED|DEADLINE|CLOSED):/i;

interface DrawerResult {
  readonly properties: ReadonlyMap<string, string>;
  readonly hasPropertyDrawer: boolean;
  readonly contentStart: number;
}

/**
 * Reads a property drawer from the start of a heading body.
 *
 * An unterminated drawer is reported as absent rather than tolerated: treating
 * it as usable would invite callers to "repair" text the user wrote by hand.
 *
 * @param lines - All document lines.
 * @param bodyStart - First line after the headline.
 * @param bodyEnd - Exclusive end of the headline's own content.
 * @returns Drawer contents and the first content line.
 */
const readDrawer = (
  lines: readonly string[],
  bodyStart: number,
  bodyEnd: number,
): DrawerResult => {
  let index = bodyStart;
  while (index < bodyEnd && lines[index].trim() === '') {
    index += 1;
  }

  // The planning line is part of the heading's preamble, not of its content.
  if (index < bodyEnd && PLANNING_LINE.test(lines[index] ?? '')) {
    index += 1;
    while (index < bodyEnd && lines[index].trim() === '') {
      index += 1;
    }
  }

  if (index >= bodyEnd || lines[index].trim() !== DRAWER_START) {
    return { properties: new Map(), hasPropertyDrawer: false, contentStart: bodyStart };
  }

  const properties = new Map<string, string>();
  for (let cursor = index + 1; cursor < bodyEnd; cursor += 1) {
    const trimmed = lines[cursor].trim();
    if (trimmed === DRAWER_END) {
      return { properties, hasPropertyDrawer: true, contentStart: cursor + 1 };
    }
    // The same rule the reading surface draws properties with: one pattern, so
    // a line cannot be a property here and prose there.
    const property = parseDrawerProperty(lines[cursor] ?? '');
    if (property !== null) {
      properties.set(property.key, property.value);
    }
  }

  return { properties: new Map(), hasPropertyDrawer: false, contentStart: bodyStart };
};

/**
 * Parses a document into its preamble and headlines.
 *
 * Headlines must start at column zero, matching Org Mode itself, so indented
 * asterisks inside a body stay content.
 *
 * @param text - Full document text.
 * @returns The parsed document, retaining the source lines.
 */
export const parseOrgDocument = (text: string): OrgDocument => {
  const lines = text.split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }

  const starts: number[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (analyzeHeading(lines[index]).isHeading) {
      starts.push(index);
    }
  }

  const preambleEnd = starts.length > 0 ? starts[0] : lines.length;
  const preamble = lines.slice(0, preambleEnd);
  while (preamble.length > 0 && preamble[preamble.length - 1].trim() === '') {
    // Kept as a copy for the preamble only; heading ranges still index `lines`.
    preamble.pop();
  }

  const headings: OrgHeading[] = starts.map((line, position) => {
    const facts = analyzeHeading(lines[line]);
    const bodyStart = line + 1;
    const nextStart = starts[position + 1];
    const bodyEnd = nextStart ?? lines.length;

    let subtreeEnd = lines.length;
    for (let next = position + 1; next < starts.length; next += 1) {
      if (analyzeHeading(lines[starts[next]]).level <= facts.level) {
        subtreeEnd = starts[next];
        break;
      }
    }

    const drawer = readDrawer(lines, bodyStart, bodyEnd);

    return {
      level: facts.level,
      title: facts.title,
      keyword: facts.keyword,
      priority: facts.priority,
      tags: facts.tags,
      line,
      bodyStart,
      contentStart: drawer.contentStart,
      bodyEnd,
      subtreeEnd,
      properties: drawer.properties,
      hasPropertyDrawer: drawer.hasPropertyDrawer,
    };
  });

  return { lines, preamble, headings };
};
