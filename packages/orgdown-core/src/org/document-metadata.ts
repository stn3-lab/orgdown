/**
 * A document's metadata, with the place each item came from.
 *
 * Org writes document information in two shapes: standalone `#+KEY:` lines and
 * drawers. A flat key/value map is enough for a query, but not for an inline
 * source editor: it loses the heading a drawer belongs to, repeated keys, the
 * order the user wrote things in, and the source line to replace. This reader
 * keeps those facts.
 */

import { drawerProperties, findDrawers, type DrawerProperty } from './drawers.ts';
import { parseOrgDocument, type OrgHeading } from './document.ts';
import { picturesInText } from './pictures.ts';
import { documentBlocks } from './structure.ts';

/** The part of a document that owns a metadata item. */
export type DocumentMetadataScope =
  | {
      /** Metadata written before the first headline. */
      readonly kind: 'document';
      /** First source line of the scope. */
      readonly startLine: number;
      /** Exclusive end of the scope. */
      readonly endLine: number;
    }
  | {
      /** Metadata written under one heading. */
      readonly kind: 'heading';
      /** First source line of the scope, which is the headline itself. */
      readonly startLine: number;
      /** Exclusive end of the heading's own body. */
      readonly endLine: number;
      /** Source line of the headline. */
      readonly headingLine: number;
      /** Heading depth. */
      readonly level: number;
      /** Heading title, without Org's task and tag syntax. */
      readonly title: string;
    };

/** One standalone `#+KEY: value` line. */
export interface DocumentKeywordMetadata {
  readonly kind: 'keyword';
  /** The scope whose text contains this line. */
  readonly scope: DocumentMetadataScope;
  /** Zero-based source line. */
  readonly line: number;
  /** Keyword name as written, without `#+` or the colon. */
  readonly key: string;
  /** Value with surrounding whitespace removed. */
  readonly value: string;
  /** The complete line as written. */
  readonly raw: string;
  /**
   * Whether the value can be edited in place.
   *
   * Closing block markers have no value to replace, but still belong to the
   * block's complete inline source.
   */
  readonly editable?: boolean;
  /**
   * The following component this keyword describes, when it is an affiliated
   * property rather than document information.
   */
  readonly owner?: DocumentMetadataOwner;
}

/** A body component that owns the keyword lines written above it. */
export interface DocumentMetadataOwner {
  /** Zero-based source line of the image, table or block. */
  readonly line: number;
  /** What kind of component owns the keyword. */
  readonly kind: 'image' | 'table' | 'block';
}

/** One drawer, including drawers this application does not interpret. */
export interface DocumentDrawerMetadata {
  readonly kind: 'drawer';
  /** The scope whose text contains this line. */
  readonly scope: DocumentMetadataScope;
  /** Drawer name as written, without its colons. */
  readonly name: string;
  /** Zero-based line of the opening `:NAME:`. */
  readonly startLine: number;
  /** Zero-based line of the closing `:END:`, or `null` when it never closes. */
  readonly endLine: number | null;
  /** Last source line occupied by the drawer. */
  readonly lastLine: number;
  /** Whether a closing `:END:` was found. */
  readonly closed: boolean;
  /** The complete drawer as written. */
  readonly raw: string;
  /** Property-shaped lines, in order. */
  readonly properties: readonly DrawerProperty[];
}

/** One Org comment line, kept because it may explain or disable nearby source. */
export interface DocumentCommentMetadata {
  readonly kind: 'comment';
  /** The scope whose text contains this line. */
  readonly scope: DocumentMetadataScope;
  /** Zero-based source line. */
  readonly line: number;
  /** Comment text after Org's `#` marker, without surrounding whitespace. */
  readonly text: string;
  /** Whether the comment contains a keyword that is deliberately switched off. */
  readonly disabledDirective: boolean;
  /** The complete line as written. */
  readonly raw: string;
}

/** One item the writing surface can render as inline source. */
export type DocumentMetadataEntry =
  | DocumentKeywordMetadata
  | DocumentDrawerMetadata
  | DocumentCommentMetadata;

/**
 * The contiguous structural lines at the start of a document.
 *
 * A preamble is a reading unit, not a rewritten file: blank lines, comments,
 * keywords and drawers keep their exact source. `endLine` is exclusive, while
 * `itemCount` counts keywords and drawers rather than comment lines.
 */
export interface DocumentMetadataPreamble {
  readonly startLine: number;
  /** Exclusive end of the preamble. */
  readonly endLine: number;
  readonly lineCount: number;
  readonly itemCount: number;
  readonly commentCount: number;
}

/** Everything the inspector needs to draw one document's information. */
export interface DocumentMetadata {
  /** The document's source lines, without line terminators. */
  readonly lines: readonly string[];
  /** Scopes in document order. */
  readonly scopes: readonly DocumentMetadataScope[];
  /** The structural prefix at the start of the file, when it has one. */
  readonly preamble: DocumentMetadataPreamble | null;
  /** Keywords, drawers and comments in document order. */
  readonly entries: readonly DocumentMetadataEntry[];
}

/** A source edit that inserts one new metadata field. */
export interface DocumentMetadataInsertion {
  /** The complete source after the insertion. */
  readonly text: string;
  /** Zero-based source line of the new `#+KEY:` or `:KEY:` line. */
  readonly line: number;
}

/** `#+KEY: value`, with the value allowed to be empty. */
const KEYWORD = /^\s*#\+([A-Za-z0-9_-]+):[ \t]?(.*)$/u;

/** An Org comment line. `#+KEY:` is a keyword and deliberately does not match. */
const COMMENT = /^(\s*)#(?:[ \t]+(.*))?$/u;

/** The immutable prefix of a keyword line, before its editable value. */
const KEYWORD_PREFIX = /^(\s*#\+[A-Za-z0-9_-]+:[ \t]*).*$/u;

/** The immutable prefix of a block opener, before its editable arguments. */
const BLOCK_BEGIN_PREFIX = /^(\s*#\+BEGIN_[A-Za-z0-9_-]+\b[ \t]*).*$/iu;

/** The immutable prefix of a drawer property line, before its editable value. */
const PROPERTY_PREFIX = /^(\s*:[A-Za-z0-9_]+:[ \t]*).*$/u;

/** A key that can be written as an Org keyword or property. */
const INSERTABLE_KEY = /^[A-Za-z0-9_-]+$/u;

/** The indentation at the start of a source line. */
const INDENT = /^[ \t]*/u;

/** A planning line that Org reads between a headline and its property drawer. */
const PLANNING_LINE = /^\s*(?:SCHEDULED|DEADLINE|CLOSED):/u;

/** The indentation the application gives a new heading property drawer. */
const NEW_DRAWER_INDENT = '  ';

/**
 * Keywords that belong to another construct rather than to the document.
 *
 * `#+TITLE:` and `#+SUBTITLE:` are promoted to the document's visible identity.
 * An include is already a reading directive, and the affiliated keywords name
 * or describe a block; moving one into an inspector would make a code block
 * lose the caption or target that belongs to it.
 */
const NOT_DOCUMENT_METADATA: ReadonlySet<string> = new Set([
  'TITLE',
  'SUBTITLE',
  'INCLUDE',
  'NAME',
  'CAPTION',
  'RESULTS',
  'PLOT',
  'HEADER',
  'TBLFM',
]);

/**
 * Keywords that start a construct rather than belonging to the file preamble.
 *
 * Title and subtitle stay eligible because writers commonly put comments and
 * property drawers above them. An include, affiliated keyword or block marker
 * ends the preamble so that its meaning is not swallowed by the summary.
 */
const NOT_PREAMBLE_KEYWORDS: ReadonlySet<string> = new Set([
  'INCLUDE',
  'DOWNLOAD',
  'TABLE',
  'NAME',
  'CAPTION',
  'RESULTS',
  'PLOT',
  'HEADER',
  'TBLFM',
]);

/**
 * Keywords that may sit between an affiliated property and its component.
 *
 * A component property describes the next image or table. Blank lines and
 * other affiliated keywords are allowed in that small run; prose, a heading or
 * another component ends it, so a stale `#+DOWNLOAD` cannot claim a picture
 * several paragraphs later.
 */
const COMPONENT_AFFILIATED_KEYWORD =
  /^\s*#\+(?:CAPTION|NAME|DOWNLOAD|TABLE|HEADER|RESULTS|PLOT|TBLFM|ATTR_[A-Za-z0-9_-]+|BEGIN_[A-Za-z0-9_-]+|END_[A-Za-z0-9_-]+):/iu;

/**
 * Whether a keyword describes the document rather than a following construct.
 *
 * @param key - Keyword name as written.
 * @returns `true` when the inspector should own it.
 */
const isDocumentKeyword = (key: string): boolean => {
  const upper = key.toUpperCase();
  return !NOT_DOCUMENT_METADATA.has(upper) && !upper.startsWith('ATTR_');
};

/**
 * Whether a keyword can belong to the file's structural prefix.
 *
 * @param key - Keyword name as written.
 * @returns `false` for a construct boundary or block marker.
 */
const isPreambleKeyword = (key: string): boolean => {
  const upper = key.toUpperCase();
  return (
    !NOT_PREAMBLE_KEYWORDS.has(upper) &&
    !upper.startsWith('ATTR_') &&
    !upper.startsWith('BEGIN_') &&
    !upper.startsWith('END_')
  );
};

/**
 * The scope a source line belongs to.
 *
 * @param line - Zero-based source line.
 * @param headings - Headings in document order.
 * @param lineCount - Number of lines in the document.
 * @returns The document scope or the nearest heading scope.
 */
const scopeAt = (
  line: number,
  headings: readonly OrgHeading[],
  lineCount: number,
): DocumentMetadataScope => {
  let owner: OrgHeading | null = null;
  for (const heading of headings) {
    if (heading.line >= line) {
      break;
    }
    if (line >= heading.bodyEnd) {
      continue;
    }
    owner = heading;
  }

  if (owner === null) {
    return {
      kind: 'document',
      startLine: 0,
      endLine: headings[0]?.line ?? lineCount,
    };
  }

  return {
    kind: 'heading',
    startLine: owner.line,
    endLine: owner.bodyEnd,
    headingLine: owner.line,
    level: owner.level,
    title: owner.title,
  };
};

/**
 * Finds the contiguous structural prefix at the start of a document.
 *
 * A preamble can include the directives Org itself writes before the title,
 * but it stops at the first prose line, include, affiliated keyword or block.
 *
 * @param lines - Document source lines.
 * @param drawers - Drawers found in the document.
 * @returns The preamble, or `null` when the file starts with prose.
 */
const preambleOf = (
  lines: readonly string[],
  drawers: ReturnType<typeof findDrawers>,
): DocumentMetadataPreamble | null => {
  const drawerAt = new Map(drawers.map((drawer) => [drawer.startLine, drawer] as const));
  let cursor = 0;
  let lastStructural = -1;

  while (cursor < lines.length) {
    const raw = lines[cursor] ?? '';
    if (/^[ \t]*$/u.test(raw) || COMMENT.test(raw)) {
      lastStructural = /^[ \t]*$/u.test(raw) ? lastStructural : cursor;
      cursor += 1;
      continue;
    }

    const keyword = KEYWORD.exec(raw);
    if (keyword !== null && isPreambleKeyword(keyword[1] as string)) {
      lastStructural = cursor;
      cursor += 1;
      continue;
    }

    const drawer = drawerAt.get(cursor);
    if (drawer !== undefined) {
      lastStructural = drawer.endLine ?? lines.length - 1;
      cursor = lastStructural + 1;
      continue;
    }

    break;
  }

  if (lastStructural < 0) {
    return null;
  }

  return {
    startLine: 0,
    endLine: lastStructural + 1,
    lineCount: lastStructural + 1,
    itemCount: 0,
    commentCount: 0,
  };
};

/**
 * Finds the exclusive end of a document's contiguous structural preamble.
 *
 * Body projection and metadata reading must agree on where the file header
 * ends. Keeping that boundary here prevents a title header, setup comments and
 * export keywords from being split into two different reading surfaces.
 *
 * @param text - Full document text.
 * @returns The first source line after the preamble, or `0` when none exists.
 */
export const documentPreambleEndLine = (text: string): number => {
  const normalized = text.replace(/\r\n?/gu, '\n');
  const lines = normalized.split('\n');
  return preambleOf(lines, findDrawers(normalized))?.endLine ?? 0;
};

/**
 * Reads document metadata without flattening it.
 *
 * The source stays authoritative. A drawer is reported even when it is unknown
 * or never closed, so a caller can show it rather than silently treating it as
 * prose. Keywords inside blocks and drawers are not read as document metadata:
 * those lines belong to the construct that contains them.
 *
 * @param text - Full document text.
 * @returns Keywords, drawers, scopes and the source lines they came from.
 */
export const readDocumentMetadata = (text: string): DocumentMetadata => {
  // CRLF is a storage detail, not a character in an Org keyword or drawer.
  // Normalize for reading so line numbers and source shapes stay stable.
  const normalized = text.replace(/\r\n?/gu, '\n');
  const parsed = parseOrgDocument(normalized);
  const lines = parsed.lines;
  const lineCount = lines.length;
  const drawers = findDrawers(normalized);
  const scopes: DocumentMetadataScope[] = [
    {
      kind: 'document',
      startLine: 0,
      endLine: parsed.headings[0]?.line ?? lineCount,
    },
    ...parsed.headings.map(
      (heading): DocumentMetadataScope => ({
        kind: 'heading',
        startLine: heading.line,
        endLine: heading.bodyEnd,
        headingLine: heading.line,
        level: heading.level,
        title: heading.title,
      }),
    ),
  ];

  const drawings = documentBlocks(normalized);
  const pictureLines = picturesInText(normalized).map((picture) => picture.line);
  const tableLines = drawings
    .filter((block) => block.kind === 'table')
    .map((block) => block.start);
  const ownerOf = (key: string, line: number): DocumentMetadataOwner | undefined => {
    const upper = key.toUpperCase();
    const candidates =
      upper === 'DOWNLOAD' ? pictureLines : upper === 'TABLE' ? tableLines : [];
    const ownerLine = candidates.find((candidate) => candidate > line);
    if (ownerLine === undefined) {
      return undefined;
    }
    for (let between = line + 1; between < ownerLine; between += 1) {
      const raw = lines[between] ?? '';
      if (
        /^[ \t]*$/u.test(raw) ||
        COMMENT.test(raw) ||
        COMPONENT_AFFILIATED_KEYWORD.test(raw)
      ) {
        continue;
      }
      return undefined;
    }
    return {
      line: ownerLine,
      kind: upper === 'DOWNLOAD' ? 'image' : 'table',
    };
  };
  const covered = new Set<number>();
  for (const block of drawings) {
    if (block.kind !== 'block' && block.kind !== 'drawer') {
      continue;
    }
    for (let line = block.start; line <= block.end; line += 1) {
      covered.add(line);
    }
  }

  const entries: DocumentMetadataEntry[] = [];

  for (const [line, raw] of lines.entries()) {
    if (covered.has(line)) {
      continue;
    }

    const comment = COMMENT.exec(raw);
    if (comment !== null) {
      const commentText = (comment[2] ?? '').trim();
      entries.push({
        kind: 'comment',
        scope: scopeAt(line, parsed.headings, lineCount),
        line,
        text: commentText,
        disabledDirective: /^#\+[A-Za-z0-9_-]+:/u.test(commentText),
        raw,
      });
      continue;
    }

    const match = KEYWORD.exec(raw);
    if (match === null) {
      continue;
    }
    const key = match[1] as string;
    if (!isDocumentKeyword(key)) {
      continue;
    }
    const owner = ownerOf(key, line);
    entries.push({
      kind: 'keyword',
      scope: scopeAt(line, parsed.headings, lineCount),
      line,
      key,
      value: (match[2] as string).trim(),
      raw,
      ...(owner === undefined ? {} : { owner }),
    });
  }

  /*
   * A delimited block's arguments describe that block, not the paragraph above
   * it. Reading them explicitly keeps the block reader authoritative while
   * giving the information rail an editable, source-owned field.
   */
  for (const block of drawings) {
    if (block.kind !== 'block') {
      continue;
    }
    const raw = lines[block.start] ?? '';
    entries.push({
      kind: 'keyword',
      scope: scopeAt(block.start, parsed.headings, lineCount),
      line: block.start,
      key: `BEGIN_${block.name}`,
      value: block.argument.trim(),
      raw,
      owner: { line: block.start, kind: 'block' },
    });
    if (block.closed && block.end !== block.start) {
      const endRaw = lines[block.end] ?? '';
      entries.push({
        kind: 'keyword',
        scope: scopeAt(block.end, parsed.headings, lineCount),
        line: block.end,
        key: `END_${block.name}`,
        value: '',
        raw: endRaw,
        editable: false,
        owner: { line: block.start, kind: 'block' },
      });
    }
  }

  for (const drawer of drawers) {
    const lastLine = drawer.endLine ?? Math.max(drawer.startLine, lineCount - 1);
    entries.push({
      kind: 'drawer',
      scope: scopeAt(drawer.startLine, parsed.headings, lineCount),
      name: drawer.name,
      startLine: drawer.startLine,
      endLine: drawer.endLine,
      lastLine,
      closed: drawer.endLine !== null,
      raw: lines.slice(drawer.startLine, lastLine + 1).join('\n'),
      properties: drawerProperties(lines, drawer),
    });
  }

  entries.sort((left, right) => {
    const leftLine = left.kind === 'drawer' ? left.startLine : left.line;
    const rightLine = right.kind === 'drawer' ? right.startLine : right.line;
    return leftLine - rightLine;
  });

  const foundPreamble = preambleOf(lines, drawers);
  const preamble =
    foundPreamble === null
      ? null
      : {
          ...foundPreamble,
          itemCount: entries.filter(
            (entry) =>
              entry.kind !== 'comment' &&
              (entry.kind === 'keyword' ? entry.line : entry.startLine) < foundPreamble.endLine,
          ).length,
          commentCount: entries.filter(
            (entry) => entry.kind === 'comment' && entry.line < foundPreamble.endLine,
          ).length,
        };

  return { lines, scopes, preamble, entries };
};

/**
 * Replaces the value of one known metadata line without touching anything else.
 *
 * An inline source editor edits one field in place rather than serializing the
 * document back from a model. That keeps repeated keys, unknown lines, source
 * order, line endings and every other byte where the user left them. Only a
 * keyword read by {@link readDocumentMetadata} or a property inside one of its
 * drawers can be targeted; prose and a drawer's opening line are refused.
 *
 * @param text - Complete document source.
 * @param line - Zero-based source line to edit.
 * @param value - New single-line value; line breaks are folded to spaces.
 * @returns The patched source, or `null` when the line is not editable metadata.
 */
export const setDocumentMetadataValue = (
  text: string,
  line: number,
  value: string,
): string | null => {
  const metadata = readDocumentMetadata(text);
  const isKeyword = metadata.entries.some(
    (entry) =>
      entry.kind === 'keyword' &&
      entry.line === line &&
      entry.editable !== false,
  );
  const isProperty = metadata.entries.some(
    (entry) =>
      entry.kind === 'drawer' &&
      entry.properties.some((property) => property.lineIndex === line),
  );
  if (!isKeyword && !isProperty) {
    return null;
  }

  const lineEnding = text.includes('\r\n') ? '\r\n' : text.includes('\r') ? '\r' : '\n';
  const separator = lineEnding === '\r\n' ? /\r\n/u : lineEnding === '\r' ? /\r/u : /\n/u;
  const lines = text === '' ? [] : text.split(separator);
  const raw = lines[line];
  if (raw === undefined) {
    return null;
  }
  const match = isKeyword
    ? (BLOCK_BEGIN_PREFIX.exec(raw) ?? KEYWORD_PREFIX.exec(raw))
    : PROPERTY_PREFIX.exec(raw);
  if (match === null) {
    return null;
  }

  const normalized = value.replace(/[\r\n]+/gu, ' ').trim();
  const prefix = normalized === '' ? (match[1] as string).trimEnd() : (match[1] as string);
  lines[line] = `${prefix}${normalized}`;
  return lines.join(lineEnding);
};

/**
 * Inserts one metadata field at the place its owner can read it.
 *
 * A document field becomes a `#+KEY: value` line at the end of the contiguous
 * file header. A heading field becomes a property inside that heading's
 * existing `:PROPERTIES:` drawer, or in a new two-space-indented drawer directly
 * after the headline and its planning line. Existing bytes are never rewritten.
 *
 * @param text - Complete document source.
 * @param scope - Document or heading that should own the new field.
 * @param key - Org key, without `#+` or colons.
 * @param value - Single-line value.
 * @returns The patched source and the new line, or `null` when it cannot be
 *   inserted without guessing about malformed source.
 */
export const insertDocumentMetadata = (
  text: string,
  scope: DocumentMetadataScope,
  key: string,
  value: string,
): DocumentMetadataInsertion | null => {
  const normalizedKey = key.trim().toUpperCase();
  if (!INSERTABLE_KEY.test(normalizedKey)) {
    return null;
  }

  const metadata = readDocumentMetadata(text);
  const normalizedValue = value.replace(/[\r\n]+/gu, ' ').trim();
  const lineText = normalizedValue === '' ? `:${normalizedKey}:` : `:${normalizedKey}: ${normalizedValue}`;
  const lineEnding = text.includes('\r\n') ? '\r\n' : text.includes('\r') ? '\r' : '\n';
  const separator = lineEnding === '\r\n' ? /\r\n/u : lineEnding === '\r' ? /\r/u : /\n/u;
  const lines = text === '' ? [] : text.split(separator);

  if (scope.kind === 'document') {
    const hasUnclosedHeaderDrawer = metadata.entries.some(
      (entry) =>
        entry.kind === 'drawer' &&
        !entry.closed &&
        entry.scope.kind === 'document' &&
        (metadata.preamble === null || entry.startLine < metadata.preamble.endLine),
    );
    if (hasUnclosedHeaderDrawer) {
      return null;
    }

    const lastDocumentEntry = [...metadata.entries]
      .reverse()
      .find((entry) => entry.scope.kind === 'document' && entry.kind !== 'comment');
    const lastDocumentLine =
      lastDocumentEntry === undefined
        ? -1
        : lastDocumentEntry.kind === 'drawer'
          ? lastDocumentEntry.lastLine
          : lastDocumentEntry.line;
    const insertionLine = Math.max(metadata.preamble?.endLine ?? 0, lastDocumentLine + 1);
    const keywordLine = `#+${normalizedKey}:${normalizedValue === '' ? '' : ` ${normalizedValue}`}`;
    lines.splice(insertionLine, 0, keywordLine);
    return { text: lines.join(lineEnding), line: insertionLine };
  }

  const headingLine = scope.headingLine;
  if (lines[headingLine] === undefined) {
    return null;
  }

  const propertiesDrawer = metadata.entries.find(
    (entry): entry is DocumentDrawerMetadata =>
      entry.kind === 'drawer' &&
      entry.name.toUpperCase() === 'PROPERTIES' &&
      entry.scope.kind === 'heading' &&
      entry.scope.headingLine === headingLine,
  );

  if (propertiesDrawer !== undefined) {
    if (!propertiesDrawer.closed || propertiesDrawer.endLine === null) {
      return null;
    }
    const sourceIndent =
      (propertiesDrawer.properties[0] === undefined
        ? INDENT.exec(lines[propertiesDrawer.startLine] ?? '')?.[0]
        : INDENT.exec(lines[propertiesDrawer.properties[0].lineIndex] ?? '')?.[0]) ??
      NEW_DRAWER_INDENT;
    const line = propertiesDrawer.endLine;
    lines.splice(line, 0, `${sourceIndent}${lineText}`);
    return { text: lines.join(lineEnding), line };
  }

  let insertionLine = headingLine + 1;
  if (PLANNING_LINE.test(lines[insertionLine] ?? '')) {
    insertionLine += 1;
  }
  lines.splice(
    insertionLine,
    0,
    `${NEW_DRAWER_INDENT}:PROPERTIES:`,
    `${NEW_DRAWER_INDENT}${lineText}`,
    `${NEW_DRAWER_INDENT}:END:`,
  );
  return { text: lines.join(lineEnding), line: insertionLine + 1 };
};
