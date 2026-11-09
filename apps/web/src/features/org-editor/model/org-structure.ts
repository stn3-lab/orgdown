import {
  StateField,
  type EditorState,
  type Text,
  type Transaction,
} from '@codemirror/state';
import {
  analyzeHeading,
  documentBlocks,
  parseOrgDocument,
  readDocumentMetadata,
  readInclude,
  tableContent,
  type DocumentCommentMetadata,
  type DocumentBlock,
  type DocumentDrawerMetadata,
  type DocumentKeywordMetadata,
  type DocumentMetadata,
  type DocumentMetadataPreamble,
  type IncludeDirective,
  type OrgHeading,
} from '@orgdown/orgdown-core';
import type { PreviewBlock } from './live-preview';

/** One structural block projection, reusable across selection-only states. */
interface PreviewBlockCacheEntry {
  readonly structure: OrgStructure;
  readonly blocks: readonly PreviewBlock[];
}

/**
 * Block projections keyed by the immutable document snapshot.
 *
 * A `WeakMap<Text, …>` follows document lifetime without retaining an editor
 * after it closes. The inner key separates the drawing configurations the
 * editor can install on one document.
 */
const previewBlockCache = new WeakMap<Text, Map<string, PreviewBlockCacheEntry>>();

/** Metadata that is stable while the text of a value is being edited. */
export type OrgMetadataEntry =
  | (Omit<DocumentKeywordMetadata, 'scope' | 'value' | 'raw'> & {
      readonly scope: OrgMetadataScope;
    })
  | (Omit<DocumentDrawerMetadata, 'scope' | 'raw' | 'properties'> & {
      readonly scope: OrgMetadataScope;
      readonly propertyCount: number;
    })
  | (Omit<DocumentCommentMetadata, 'scope' | 'raw' | 'text' | 'disabledDirective'> & {
      readonly scope: OrgMetadataScope;
    });

/** Scope facts that stay valid while the text of a heading changes. */
export type OrgMetadataScope =
  | Pick<
      Extract<DocumentMetadata['scopes'][number], { readonly kind: 'document' }>,
      'kind' | 'startLine' | 'endLine'
    >
  | Pick<
      Extract<DocumentMetadata['scopes'][number], { readonly kind: 'heading' }>,
      'kind' | 'startLine' | 'endLine' | 'headingLine' | 'level'
    >;

/** The structural part of document metadata, without copied source text. */
export interface OrgMetadataFacts {
  readonly scopes: readonly OrgMetadataScope[];
  readonly preamble: DocumentMetadataPreamble | null;
  readonly entries: readonly OrgMetadataEntry[];
}

/** The range facts of a heading; its title is read from the current line. */
export type OrgHeadingFact = Pick<
  OrgHeading,
  'level' | 'line' | 'bodyEnd' | 'subtreeEnd'
>;

/** A title or subtitle written below prose, where the preamble cannot own it. */
export interface DisplacedTitle {
  /** Zero-based source line. */
  readonly line: number;
  /** `TITLE` or `SUBTITLE`, upper-cased. */
  readonly key: 'TITLE' | 'SUBTITLE';
}

/** One include directive, at the line where it was written. */
export interface IncludeFact {
  /** Zero-based source line. */
  readonly line: number;
  /** The directive as parsed by core. */
  readonly directive: IncludeDirective;
  /** The line as written. */
  readonly written: string;
}

/**
 * The editor's one structural reading of an Org document.
 *
 * It deliberately stores line numbers rather than absolute positions. A text
 * edit that does not change a line's structural role keeps this value valid,
 * while offsets are resolved from the current document whenever a consumer
 * needs them.
 */
export interface OrgStructure {
  /** Increments for every document transaction, including non-structural ones. */
  readonly revision: number;
  /** Number of lines in the document that produced this value. */
  readonly lineCount: number;
  /** The document's preamble and metadata facts. */
  readonly metadata: OrgMetadataFacts;
  /** All grouped blocks, including prose and blank lines. */
  readonly blocks: readonly DocumentBlock[];
  /** Headlines, in source order. */
  readonly headings: readonly OrgHeadingFact[];
  /** Include directives, in source order. */
  readonly includes: readonly IncludeFact[];
  /** Names claimed by this document's own `#+NAME:` lines, folded for lookup. */
  readonly namedBlocks: ReadonlySet<string>;
  /** Titles written after prose, which are document identity but not preamble. */
  readonly displacedTitles: readonly DisplacedTitle[];
}

const BLOCK_BEGIN = /^\s*#\+BEGIN_([A-Za-z0-9_-]+)\b(.*)$/iu;
const BLOCK_END = /^\s*#\+END_([A-Za-z0-9_-]+)\s*$/iu;
const DRAWER_START = /^\s*:([A-Za-z0-9_-]+):\s*$/u;
const DRAWER_END = /^\s*:END:\s*$/iu;
const DRAWER_PROPERTY = /^\s*:([A-Za-z0-9_-]+):/u;
const TABLE_ROW = /^\s*\|/u;

/**
 * A compact description of what a line means to the structural parser.
 *
 * Everything with the same token can change its text without invalidating
 * headings, block boundaries or metadata scope. Keyword directives keep their
 * raw text because their arguments are structural.
 *
 * @param line - Source line without its line ending.
 * @returns A stable token for structure-reuse checks.
 */
const structureToken = (line: string): string => {
  const heading = analyzeHeading(line);
  if (heading.isHeading) {
    return `heading:${String(heading.level)}`;
  }
  if (line.trim() === '') {
    return 'blank';
  }
  const begin = BLOCK_BEGIN.exec(line);
  if (begin !== null) {
    return `begin:${(begin[1] ?? '').toUpperCase()}:${(begin[2] ?? '').trim()}`;
  }
  const end = BLOCK_END.exec(line);
  if (end !== null) {
    return `end:${(end[1] ?? '').toUpperCase()}`;
  }
  if (DRAWER_START.test(line)) {
    return `drawer:${line.trim().toUpperCase()}`;
  }
  if (DRAWER_END.test(line)) {
    return 'drawer-end';
  }
  const property = DRAWER_PROPERTY.exec(line);
  if (property !== null) {
    return `property:${(property[1] ?? '').toUpperCase()}`;
  }
  if (/^\s*#(?:\s|$)/u.test(line)) {
    return 'comment';
  }
  if (TABLE_ROW.test(line)) {
    return 'table';
  }
  const keyword = /^\s*#\+([A-Za-z0-9_-]+):/u.exec(line);
  if (keyword !== null) {
    const key = (keyword[1] ?? '').toUpperCase();
    if (key === 'INCLUDE') {
      return `include:${line.trim()}`;
    }
    if (key === 'NAME') {
      return `name:${line.trim().toLowerCase()}`;
    }
    return `keyword:${key}`;
  }
  return 'text';
};

/**
 * Reads the structural tokens touched by one end of a transaction.
 *
 * @param state - State before or after the transaction.
 * @param from - Start of the changed range.
 * @param to - End of the changed range.
 * @returns Tokens for every touched line, including a one-line context edge.
 */
const touchedTokens = (state: EditorState, from: number, to: number): readonly string[] => {
  const first = Math.max(1, state.doc.lineAt(Math.max(0, from)).number - 1);
  const last = Math.min(
    state.doc.lines,
    state.doc.lineAt(Math.min(state.doc.length, to)).number + 1,
  );
  const tokens: string[] = [];
  for (let line = first; line <= last; line += 1) {
    tokens.push(structureToken(state.doc.line(line).text));
  }
  return tokens;
};

/**
 * Whether a transaction can have changed a structural boundary.
 *
 * Newline changes always rebuild. A text edit rebuilds only when one of its
 * touched lines changed role, block name, drawer name or directive argument.
 *
 * @param transaction - The document transaction.
 * @returns `true` when the cached structure cannot be reused.
 */
const structureChanged = (transaction: Transaction): boolean => {
  let changed = false;
  transaction.changes.iterChanges((fromA, toA, fromB, toB) => {
    if (changed) {
      return;
    }
    const before = touchedTokens(transaction.startState, fromA, toA);
    const after = touchedTokens(transaction.state, fromB, toB);
    if (
      before.length !== after.length ||
      before.some((token, index) => token !== after[index])
    ) {
      changed = true;
    }
  });
  return changed;
};

/**
 * Reads the metadata facts the editor keeps.
 *
 * @param text - Complete Org source.
 * @returns Metadata without the redundant source-line copy.
 */
const metadataFactsOf = (text: string): OrgMetadataFacts => {
  const { entries, scopes, preamble } = readDocumentMetadata(text);
  const scopeFacts = (scope: DocumentMetadata['scopes'][number]): OrgMetadataScope =>
    scope.kind === 'document'
      ? {
          kind: scope.kind,
          startLine: scope.startLine,
          endLine: scope.endLine,
        }
      : {
          kind: scope.kind,
          startLine: scope.startLine,
          endLine: scope.endLine,
          headingLine: scope.headingLine,
          level: scope.level,
        };
  return {
    scopes: scopes.map(scopeFacts),
    preamble,
    entries: entries.map((entry): OrgMetadataEntry => {
      if (entry.kind === 'keyword') {
        return {
          kind: entry.kind,
          scope: scopeFacts(entry.scope),
          line: entry.line,
          key: entry.key,
          ...(entry.editable === undefined ? {} : { editable: entry.editable }),
          ...(entry.owner === undefined ? {} : { owner: entry.owner }),
        };
      }
      if (entry.kind === 'drawer') {
        return {
          kind: entry.kind,
          scope: scopeFacts(entry.scope),
          name: entry.name,
          startLine: entry.startLine,
          endLine: entry.endLine,
          lastLine: entry.lastLine,
          closed: entry.closed,
          propertyCount: entry.properties.length,
        };
      }
      return {
        kind: entry.kind,
        scope: scopeFacts(entry.scope),
        line: entry.line,
      };
    }),
  };
};

/**
 * Reads the names this document's own named blocks claim.
 *
 * The name belongs to the next line, so a `#+NAME:` with nothing after it
 * claims nothing. The set is folded here because every lookup is a membership
 * test that treats the written name as human text, not as a case-sensitive
 * identifier.
 *
 * @param lines - Source lines without terminators.
 * @returns Lower-cased block names.
 */
const namedBlocksOf = (lines: readonly string[]): ReadonlySet<string> => {
  const names = new Set<string>();
  for (let index = 0; index < lines.length - 1; index += 1) {
    const match = /^\s*#\+NAME:\s*(.*)$/u.exec(lines[index] ?? '');
    const name = (match?.[1] ?? '').trim();
    if (name !== '') {
      names.add(name.toLowerCase());
    }
  }
  return names;
};

/**
 * Finds title and subtitle keywords that sit below prose.
 *
 * @param lines - Source lines.
 * @param firstHeading - Zero-based first heading line, or all lines when absent.
 * @returns Displaced document identities.
 */
const displacedTitlesOf = (
  lines: readonly string[],
  firstHeading: number,
): readonly DisplacedTitle[] => {
  const titles: DisplacedTitle[] = [];
  for (let index = 0; index < Math.min(lines.length, firstHeading); index += 1) {
    const match = /^\s*#\+(TITLE|SUBTITLE):/iu.exec(lines[index] ?? '');
    if (match !== null) {
      titles.push({
        line: index,
        key: (match[1] ?? '').toUpperCase() as 'TITLE' | 'SUBTITLE',
      });
    }
  }
  return titles;
};

/**
 * Builds one complete structural reading.
 *
 * @param state - Editor state.
 * @param revision - Revision to record.
 * @returns The structure.
 */
const buildStructure = (state: EditorState, revision: number): OrgStructure => {
  const text = state.doc.toString();
  const document = parseOrgDocument(text);
  const lines = document.lines;
  const includes: IncludeFact[] = [];
  for (let index = 0; index < state.doc.lines; index += 1) {
    const written = state.doc.line(index + 1).text;
    const directive = readInclude(written);
    if (directive !== null) {
      includes.push({ line: index, directive, written });
    }
  }
  return {
    revision,
    lineCount: state.doc.lines,
    metadata: metadataFactsOf(text),
    blocks: documentBlocks(text),
    headings: document.headings.map(
      ({ level, line, bodyEnd, subtreeEnd }): OrgHeadingFact => ({
        level,
        line,
        bodyEnd,
        subtreeEnd,
      }),
    ),
    includes,
    namedBlocks: namedBlocksOf(lines),
    displacedTitles: displacedTitlesOf(lines, document.headings[0]?.line ?? lines.length),
  };
};

/**
 * The structure all editor features read.
 *
 * A prose edit reuses the previous structural value. A line insertion,
 * deletion, headline change, block boundary change or directive argument change
 * performs one rebuild for the whole editor.
 */
export const orgStructure = StateField.define<OrgStructure>({
  create: (state) => buildStructure(state, 0),
  update: (value, transaction) => {
    if (!transaction.docChanged) {
      return value;
    }
    const revision = value.revision + 1;
    if (!structureChanged(transaction)) {
      return { ...value, revision };
    }
    return buildStructure(transaction.state, revision);
  },
});

/**
 * Reads the structure installed on a state.
 *
 * @param state - Editor state.
 * @returns The active structure.
 */
export const structureOf = (state: EditorState): OrgStructure => state.field(orgStructure);

/**
 * Resolves a zero-based line range against the current document.
 *
 * @param state - Editor state.
 * @param startLine - First line, zero-based.
 * @param endLine - Last line, zero-based and inclusive.
 * @returns Absolute source range.
 */
const absoluteRange = (
  state: EditorState,
  startLine: number,
  endLine: number,
): { readonly from: number; readonly to: number } => {
  const first = state.doc.line(Math.min(state.doc.lines, startLine + 1));
  const last = state.doc.line(Math.min(state.doc.lines, endLine + 1));
  return { from: first.from, to: last.to };
};

/**
 * Reads the current text of a zero-based line range.
 *
 * @param state - Editor state.
 * @param startLine - First line.
 * @param endLine - Last line, inclusive.
 * @returns Source lines without terminators.
 */
const linesOf = (
  state: EditorState,
  startLine: number,
  endLine: number,
): readonly string[] => {
  const lines: string[] = [];
  for (let line = startLine; line <= endLine; line += 1) {
    if (line >= state.doc.lines) {
      break;
    }
    lines.push(state.doc.line(line + 1).text);
  }
  return lines;
};

/**
 * Materialises the live-preview blocks a drawing mode needs.
 *
 * The structure supplies semantic facts and line numbers. Text and offsets are
 * always read from the current state, so a prose or table-cell edit does not
 * need to rebuild the structure before its widget can redraw correctly.
 *
 * @param state - Editor state.
 * @param structure - Structure installed on that state.
 * @param drawValues - Whether properties are drawn as values.
 * @param drawMetadata - Whether metadata becomes inline source disclosures.
 * @returns Preview blocks in document order.
 */
export const previewBlocksFromStructure = (
  state: EditorState,
  structure: OrgStructure,
  drawValues = false,
  drawMetadata = false,
): readonly PreviewBlock[] => {
  /*
   * A caret move does not change what a block contains. Building the complete
   * projection again for every selection transaction was the expensive half of
   * the block-decoration pass: it walked the document, resolved every block's
   * absolute range, and rebuilt table contents even when only the caret moved.
   *
   * `state.doc` is immutable and changes identity with an edit, so it is a
   * natural cache key. The structure check keeps a separately-created state
   * with the same text from reusing facts it did not build.
   */
  const cacheKey = `${drawValues ? 'values' : 'plain'}:${
    drawMetadata ? 'metadata' : 'source'
  }`;
  const cache = previewBlockCache.get(state.doc);
  const cached = cache?.get(cacheKey);
  if (cached !== undefined && cached.structure === structure) {
    return cached.blocks;
  }

  const blocks: PreviewBlock[] = [];
  const metadata = drawMetadata ? structure.metadata : null;

  for (const include of structure.includes) {
    const range = absoluteRange(state, include.line, include.line);
    blocks.push({
      kind: 'include',
      from: range.from,
      to: range.to,
      startLine: include.line,
      endLine: include.line,
      directive: include.directive,
      written: include.written,
    });
  }

  if (metadata !== null) {
    const preamble: DocumentMetadataPreamble | null = metadata.preamble;
    if (preamble !== null) {
      const lastLine = preamble.endLine - 1;
      const hasUnclosedDrawer = metadata.entries.some(
        (entry) =>
          entry.kind === 'drawer' &&
          !entry.closed &&
          entry.startLine >= preamble.startLine &&
          entry.startLine < preamble.endLine,
      );
      const range = absoluteRange(state, preamble.startLine, lastLine);
      blocks.push({
        kind: 'information',
        from: range.from,
        to: range.to,
        startLine: preamble.startLine,
        endLine: lastLine,
        label:
          preamble.itemCount === 0
            ? `文档信息 · ${String(preamble.lineCount)} 行`
            : `文档信息 · ${String(preamble.itemCount)} 项 · ${String(preamble.lineCount)} 行`,
        closed: !hasUnclosedDrawer,
        shape: 'preamble',
        defaultExpanded: false,
      });
    }

    for (const title of structure.displacedTitles) {
      if (
        preamble !== null &&
        title.line >= preamble.startLine &&
        title.line < preamble.endLine
      ) {
        continue;
      }
      const range = absoluteRange(state, title.line, title.line);
      blocks.push({
        kind: 'information',
        from: range.from,
        to: range.to,
        startLine: title.line,
        endLine: title.line,
        label: `信息 · ${title.key}`,
        closed: true,
        shape: 'keyword',
        defaultExpanded: false,
      });
    }

    const bodyEntries = metadata.entries.filter((entry) => {
      if (entry.kind === 'comment') {
        return false;
      }
      const startLine = entry.kind === 'keyword' ? entry.line : entry.startLine;
      return !(
        preamble !== null &&
        startLine >= preamble.startLine &&
        startLine < preamble.endLine
      );
    });
    for (const entry of bodyEntries) {
      if (entry.kind === 'comment') {
        continue;
      }
      if (entry.kind === 'keyword' && entry.owner?.kind === 'block') {
        continue;
      }
      const startLine = entry.kind === 'keyword' ? entry.line : entry.startLine;
      const endLine = entry.kind === 'keyword' ? entry.line : entry.lastLine;
      const name = entry.kind === 'drawer' ? entry.name.toUpperCase() : '';
      const count =
        entry.kind === 'keyword'
          ? 1
          : name === 'PROPERTIES'
            ? entry.propertyCount
            : Math.max(0, entry.lastLine - entry.startLine - 1);
      const label =
        entry.kind === 'keyword'
          ? `信息 · ${entry.key}`
          : name === 'PROPERTIES'
            ? `属性 · ${String(count)}`
            : name === 'LOGBOOK'
              ? `记录 · ${String(count)}`
              : `${entry.name} · ${String(count)}`;
      const range = absoluteRange(state, startLine, endLine);
      blocks.push({
        kind: 'information',
        from: range.from,
        to: range.to,
        startLine,
        endLine,
        label,
        closed: entry.kind === 'keyword' || entry.closed,
        shape: entry.kind === 'keyword' ? 'keyword' : 'drawer',
        defaultExpanded: false,
      });
    }
  }

  for (const block of structure.blocks) {
    if (block.kind !== 'table' && block.kind !== 'block' && block.kind !== 'drawer') {
      continue;
    }
    const range = absoluteRange(state, block.start, block.end);
    if (block.kind === 'table') {
      blocks.push({
        kind: 'table',
        ...range,
        startLine: block.start,
        endLine: block.end,
        table: tableContent(linesOf(state, block.start, block.end), 0, block.end - block.start),
      });
      continue;
    }

    if (block.kind === 'block') {
      if (drawMetadata) {
        blocks.push({
          kind: 'information',
          ...range,
          startLine: block.start,
          endLine: block.end,
          label:
            block.argument === ''
              ? `块 · ${block.name.toUpperCase()}`
              : `块 · ${block.name.toUpperCase()} · ${block.argument}`,
          closed: block.closed,
          shape: 'block',
          defaultExpanded: true,
        });
        continue;
      }
      blocks.push({
        kind: 'delimited',
        ...range,
        startLine: block.start,
        endLine: block.end,
        name: block.name,
        argument: block.argument,
        startMarker: absoluteRange(state, block.start, block.start),
        endMarker: block.closed ? absoluteRange(state, block.end, block.end) : null,
      });
      continue;
    }

    /*
     * A drawer is the same kind of source region as a delimited block. It does
     * not need document metadata rendering to become one: every editor should
     * fold `:PROPERTIES:` and `:END:` with the same disclosure and frame.
     */
    if (metadata === null) {
      blocks.push({
        kind: 'information',
        ...range,
        startLine: block.start,
        endLine: block.end,
        label: block.name.toUpperCase(),
        closed: block.closed,
        shape: 'drawer',
        defaultExpanded: false,
      });
    }
  }

  const ordered = blocks.sort(
    (left, right) => left.from - right.from || left.to - right.to,
  );
  const nextCache = cache ?? new Map<string, PreviewBlockCacheEntry>();
  nextCache.set(cacheKey, { structure, blocks: ordered });
  previewBlockCache.set(state.doc, nextCache);
  return ordered;
};
