/**
 * Reading a Word file into Org (`F-DP-006` US1 AC7).
 *
 * A `.docx` is a zip of XML parts, so this is two steps: open the package
 * (`zip-read.ts`) and walk `word/document.xml` the way `html.ts` walks a page —
 * a small stack, a mapping table, and everything that does not fit the table
 * **said out loud** rather than dropped (`ADR-0075`).
 *
 * What it reads:
 *
 * | Word | Org |
 * | :--- | :--- |
 * | a paragraph style named `Heading N`, or `w:outlineLvl` | `*` … `******` |
 * | a `Title` paragraph | the note's `#+TITLE:`, when the package carries none |
 * | any other paragraph | a paragraph |
 * | `w:numPr`, bullet or decimal as `numbering.xml` says | `-` or `1.` items, indented by `w:ilvl` |
 * | `w:b`, `w:i`, `w:u`, `w:strike` on a run | `*bold*`, `/italic/`, `_underline_`, `+strike+` |
 * | `w:hyperlink` to an address a reader can follow | `[[url][text]]` |
 * | `w:tbl` / `w:tr` / `w:tc`, with the header row Word marked | an Org table |
 *
 * What it does **not**: pictures and embedded objects. They live inside the
 * package (`word/media/…`, `word/embeddings/…`), and this reader says so rather
 * than extracting them: the import pipeline copies files the user's disk shows
 * it, and a file inside somebody else's package is not one of those yet.
 *
 * A numbered list keeps the numbers Word showed: the counter is per numbering
 * and per level, and it resets when the numbering or the level changes, which is
 * what Word's own list does.
 */

import { decodeEntities, tokenizeHtml } from './html.ts';
import type { ImportedMarkdown, KeptLine } from './markdown.ts';
import { partAsText, readZipEntries } from './zip-read.ts';

/** Where a Word package keeps the parts this reader wants. */
const DOCUMENT_PART = 'word/document.xml';
const STYLES_PART = 'word/styles.xml';
const NUMBERING_PART = 'word/numbering.xml';
const RELATIONSHIPS_PART = 'word/_rels/document.xml.rels';
const PROPERTIES_PART = 'docProps/core.xml';

/** Schemes a link may keep; anything else stays words (`ADR-0050`). */
const READABLE_SCHEMES = ['http:', 'https:', 'mailto:'];

/** How deep a list item may be indented before the nesting is capped. */
const MAX_LIST_DEPTH = 8;

/** What a paragraph style says about the paragraphs that use it. */
interface StyleFacts {
  /** Heading level, 1-based, or `null` when the style is not a heading. */
  readonly level: number | null;
  /** Whether the style is Word's `Title`. */
  readonly isTitle: boolean;
}

/**
 * Reads the style table.
 *
 * A heading is recognised the way Word means it — the paragraph's own
 * `w:outlineLvl`, or a style that names one — rather than by guessing from bold
 * text, which is how a document that merely looks bold ends up with headings
 * nobody wrote.
 *
 * @param xml - `word/styles.xml`, or `''` when the package has none.
 * @returns What each style says, by style id.
 */
export const readStyles = (xml: string): ReadonlyMap<string, StyleFacts> => {
  const styles = new Map<string, StyleFacts>();
  let id: string | null = null;
  let name = '';
  let level: number | null = null;
  let isTitle = false;

  for (const token of tokenizeHtml(xml)) {
    if (token.kind === 'text') {
      continue;
    }
    if (token.kind === 'open' && token.name === 'w:style') {
      id = token.attrs['w:styleid'] ?? null;
      name = '';
      level = null;
      isTitle = false;
      continue;
    }
    if (token.kind === 'close' && token.name === 'w:style') {
      if (id !== null) {
        const named = /^heading\s*(\d+)$/iu.exec(name.trim());
        styles.set(id, {
          level: level !== null ? Math.min(6, level + 1) : named === null ? null : Number(named[1]),
          isTitle: isTitle || name.trim().toLowerCase() === 'title',
        });
      }
      id = null;
      continue;
    }
    if (id === null || token.kind !== 'open') {
      continue;
    }
    if (token.name === 'w:name') {
      name = token.attrs['w:val'] ?? '';
    } else if (token.name === 'w:outlinelvl') {
      /* `w:outlineLvl` is 0-based: 0 is Heading 1. */
      const value = Number.parseInt(token.attrs['w:val'] ?? '', 10);
      level = Number.isFinite(value) ? value : null;
    }
  }

  return styles;
};

/**
 * Reads which numbering draws bullets and which draws numbers.
 *
 * @param xml - `word/numbering.xml`, or `''`.
 * @returns The kind of list each numbering id draws.
 */
export const readNumbering = (xml: string): ReadonlyMap<string, 'bullet' | 'number'> => {
  const abstract = new Map<string, 'bullet' | 'number'>();
  const kinds = new Map<string, 'bullet' | 'number'>();
  let abstractId: string | null = null;
  let format: 'bullet' | 'number' | null = null;
  let numId: string | null = null;

  for (const token of tokenizeHtml(xml)) {
    if (token.kind === 'text') {
      continue;
    }
    if (token.kind === 'open' && token.name === 'w:abstractnum') {
      abstractId = token.attrs['w:abstractnumid'] ?? null;
      format = null;
      continue;
    }
    if (token.kind === 'close' && token.name === 'w:abstractnum') {
      if (abstractId !== null && format !== null) {
        abstract.set(abstractId, format);
      }
      abstractId = null;
      continue;
    }
    if (token.kind === 'open' && token.name === 'w:numfmt' && abstractId !== null) {
      const value = (token.attrs['w:val'] ?? '').toLowerCase();
      format = value === 'bullet' || value === 'none' ? 'bullet' : 'number';
      continue;
    }
    if (token.kind === 'open' && token.name === 'w:num') {
      numId = token.attrs['w:numid'] ?? null;
      if (numId !== null) {
        kinds.set(numId, 'bullet');
      }
      continue;
    }
    if (token.kind === 'open' && token.name === 'w:abstractnumid' && numId !== null) {
      kinds.set(numId, abstract.get(token.attrs['w:val'] ?? '') ?? 'bullet');
      numId = null;
    }
  }

  return kinds;
};

/**
 * Reads the relationships of the document part.
 *
 * @param xml - `word/_rels/document.xml.rels`, or `''`.
 * @returns Relationship id → target.
 */
export const readRelationships = (xml: string): ReadonlyMap<string, string> => {
  const links = new Map<string, string>();
  for (const match of xml.matchAll(
    /<Relationship\b[^>]*\bId="([^"]+)"[^>]*\bTarget="([^"]+)"/gu,
  )) {
    links.set(decodeEntities(match[1] as string), decodeEntities(match[2] as string));
  }
  return links;
};

/** One run of text with the formatting Word gave it. */
interface Run {
  readonly text: string;
  readonly bold: boolean;
  readonly italic: boolean;
  readonly underline: boolean;
  readonly strike: boolean;
  /** The address this run is a link to, when it is one. */
  readonly link: string | null;
}

/** The formatting a `w:rPr` has switched on so far. */
interface Formatting {
  readonly bold: boolean;
  readonly italic: boolean;
  readonly underline: boolean;
  readonly strike: boolean;
}

/** Nothing switched on. */
const PLAIN: Formatting = { bold: false, italic: false, underline: false, strike: false };

/** One run as Org text, with the spaces outside the markers Org requires. */
const runToOrg = (run: Run): string => {
  const leading = /^\s*/u.exec(run.text)?.[0] ?? '';
  const trailing = /\s*$/u.exec(run.text)?.[0] ?? '';
  const core = run.text.slice(leading.length, run.text.length - trailing.length);
  if (core === '') {
    return run.text;
  }

  /*
   * One marker per run: this reader does not nest emphasis, and neither does the
   * application's own tokenizer, so a run that is bold *and* italic keeps the
   * stronger of the two rather than producing markup nothing reads.
   */
  const mark = run.bold
    ? '*'
    : run.italic
      ? '/'
      : run.underline
        ? '_'
        : run.strike
          ? '+'
          : null;
  const marked = mark === null ? core : `${mark}${core}${mark}`;

  return run.link === null
    ? `${leading}${marked}${trailing}`
    : `${leading}[[${run.link}][${marked}]]${trailing}`;
};

/** One row of a Word table, as the Org row it becomes. */
const rowToOrg = (cells: readonly (readonly Run[])[], width: number): string => {
  const rendered = cells.map((runs) => runs.map(runToOrg).join('').trim());
  while (rendered.length < width) {
    rendered.push('');
  }
  return `| ${rendered.join(' | ')} |`;
};

/** A Word table as Org lines, with a rule row only when Word marked a header. */
const tableToOrg = (
  rows: readonly (readonly (readonly Run[])[])[],
  headerRow: boolean,
): readonly string[] => {
  const width = rows.reduce((most, cells) => Math.max(most, cells.length), 0);
  const drawn = rows.map((cells) => rowToOrg(cells, width));
  if (headerRow && drawn.length > 1) {
    drawn.splice(1, 0, `|${Array.from({ length: width }, () => '---').join('+')}|`);
  }
  return drawn;
};

/** A paragraph while it is being read. */
interface Paragraph {
  styleId: string | null;
  level: number | null;
  numId: string | null;
  itemLevel: number;
  link: string | null;
  readonly runs: Run[];
}

/**
 * Converts a Word file into an Org note.
 *
 * @param file - The package's bytes.
 * @returns The title, the Org body, and what was not read.
 */
export const docxToOrg = async (file: Uint8Array): Promise<ImportedMarkdown> => {
  const entries = await readZipEntries(file);
  const document = partAsText(entries, DOCUMENT_PART);
  if (document === null) {
    return {
      title: '',
      body: '',
      kept: [
        {
          line: 0,
          reason: 'packed',
          text: '这不是一个 Word 文档（包里没有 word/document.xml）',
        },
      ],
    };
  }

  const styles = readStyles(partAsText(entries, STYLES_PART) ?? '');
  const numbering = readNumbering(partAsText(entries, NUMBERING_PART) ?? '');
  const links = readRelationships(partAsText(entries, RELATIONSHIPS_PART) ?? '');
  const kept: KeptLine[] = [];
  const lines: string[] = [];
  let paragraph: Paragraph | null = null;
  let formatting: Formatting = PLAIN;
  let inText = false;
  let table: Run[][][] | null = null;
  let row: Run[][] | null = null;
  let cell: Run[] | null = null;
  let tableHasHeaderRow = false;
  let line = 0;
  /** What each numbering has counted so far, by level (`ADR-0091`). */
  let counted: { readonly numId: string; readonly perLevel: number[] } | null = null;

  /*
   * Returns the paragraph rather than assigning it inside: TypeScript follows
   * assignments in the scope it can see, and a variable that only ever looks
   * `null` from there is a variable it treats as one.
   */
  const openParagraph = (): Paragraph => {
    line += 1;
    return {
      styleId: null,
      level: null,
      numId: null,
      itemLevel: 0,
      link: null,
      runs: [],
    };
  };

  const closeParagraph = (): void => {
    const current = paragraph;
    paragraph = null;
    if (current === null) {
      return;
    }

    const text = current.runs.map(runToOrg).join('').trim();
    if (text === '') {
      return;
    }

    const facts = current.styleId === null ? undefined : styles.get(current.styleId);
    const level = current.level ?? facts?.level ?? null;

    if (level !== null) {
      lines.push('', `${'*'.repeat(Math.min(6, Math.max(1, level)))} ${text}`);
      return;
    }
    if (current.numId !== null) {
      const depth = Math.min(MAX_LIST_DEPTH, Math.max(0, current.itemLevel));
      const kind = numbering.get(current.numId) ?? 'bullet';
      /*
       * Word's counter: one per level, resetting when the level goes back up or
       * the numbering changes. A number list that arrived as "1. 1. 1." would be
       * Org renumbering on render — which it does not do — so the positions Word
       * showed are the ones this reader writes down.
       */
      if (counted === null || counted.numId !== current.numId) {
        counted = { numId: current.numId, perLevel: [] };
      }
      const perLevel = [...counted.perLevel];
      perLevel[depth] = (perLevel[depth] ?? 0) + 1;
      perLevel.length = depth + 1;
      counted = { numId: current.numId, perLevel };
      const marker = kind === 'number' ? `${perLevel[depth]}.` : '-';
      lines.push(`${' '.repeat(depth * 2)}${marker} ${text}`);
      return;
    }
    lines.push('', text);
  };

  /*
   * Tag names arrive lower-cased — the tokenizer is an HTML one, and that is
   * what HTML means — so every comparison below is written the way it will
   * arrive: `w:pPr` is `w:ppr` by the time this loop sees it. Attribute keys
   * are lower-cased for the same reason, which is why `w:val` and `r:id` are
   * spelled in lower case too.
   */
  for (const token of tokenizeHtml(document)) {
    if (token.kind === 'text') {
      if (!inText) {
        continue;
      }
      /*
       * The text of a `<w:t>` arrives as the token between its tags, which is
       * why the reader has to remember that it is inside one: a paragraph's
       * whitespace and the parts' XML both come through here.
       */
      const run: Run = { text: decodeEntities(token.text), ...formatting, link: paragraph?.link ?? null };
      if (cell !== null) {
        cell.push(run);
      } else if (paragraph !== null) {
        paragraph.runs.push(run);
      }
      continue;
    }

    const { name } = token;
    if (token.kind === 'close') {
      if (name === 'w:t') {
        inText = false;
      } else if (name === 'w:p') {
        closeParagraph();
      } else if (name === 'w:hyperlink' && paragraph !== null) {
        paragraph.link = null;
      } else if (name === 'w:tc') {
        if (row !== null && cell !== null) {
          row.push(cell);
        }
        cell = null;
      } else if (name === 'w:tr') {
        if (table !== null && row !== null) {
          table.push(row);
        }
        row = null;
      } else if (name === 'w:tbl') {
        if (table !== null && table.length > 0) {
          lines.push('', ...tableToOrg(table, tableHasHeaderRow));
        }
        table = null;
        tableHasHeaderRow = false;
      }
      continue;
    }

    /* Opens, from here on. */
    if (name === 'w:tbl') {
      table = [];
    } else if (name === 'w:tr' && table !== null) {
      row = [];
    } else if (name === 'w:tc' && row !== null) {
      cell = [];
    } else if (name === 'w:tblheader') {
      if (table !== null && table.length === 0) {
        tableHasHeaderRow = true;
      }
    } else if (name === 'w:p') {
      paragraph = openParagraph();
    } else if (name === 'w:r') {
      /*
       * Formatting belongs to a run: it is switched on by the `w:rPr` that
       * opens the run and forgotten when the next one starts, not when the
       * properties element closes (which happens *before* the run's own text).
       */
      formatting = PLAIN;
    } else if (name === 'w:t') {
      inText = !token.selfClosing;
    } else if (paragraph !== null) {
      switch (name) {
        case 'w:pstyle':
          paragraph.styleId = token.attrs['w:val'] ?? null;
          break;
        case 'w:outlinelvl': {
          const value = Number.parseInt(token.attrs['w:val'] ?? '', 10);
          paragraph.level = Number.isFinite(value) ? Math.min(6, value + 1) : null;
          break;
        }
        case 'w:numid':
          paragraph.numId = token.attrs['w:val'] ?? null;
          break;
        case 'w:ilvl': {
          const value = Number.parseInt(token.attrs['w:val'] ?? '', 10);
          paragraph.itemLevel = Number.isFinite(value) ? value : 0;
          break;
        }
        case 'w:b':
          formatting = { ...formatting, bold: token.attrs['w:val'] !== '0' };
          break;
        case 'w:i':
          formatting = { ...formatting, italic: token.attrs['w:val'] !== '0' };
          break;
        case 'w:u':
          formatting = { ...formatting, underline: (token.attrs['w:val'] ?? 'single') !== 'none' };
          break;
        case 'w:strike':
          formatting = { ...formatting, strike: token.attrs['w:val'] !== '0' };
          break;
        case 'w:hyperlink': {
          const target = links.get(token.attrs['r:id'] ?? '') ?? '';
          paragraph.link = READABLE_SCHEMES.some((scheme) =>
            target.toLowerCase().startsWith(scheme),
          )
            ? target
            : null;
          break;
        }
        case 'w:br':
        case 'w:tab':
          paragraph.runs.push({ text: ' ', ...PLAIN, link: null });
          break;
        case 'w:drawing':
        case 'w:pict':
        case 'w:object':
          /*
           * A picture or an embedded object, inside the package where the import
           * pipeline cannot reach it. Said out loud, because a document that
           * quietly loses its figures is the failure this reader exists to
           * avoid (`ADR-0075`).
           */
          kept.push({ line, reason: 'packed', text: `<${name}>` });
          break;
        default:
          break;
      }
    }
  }

  closeParagraph();

  const body = lines
    .join('\n')
    // Blank lines separate blocks; the walk leans on that rather than tracking
    // each block's own spacing.
    .replace(/\n{3,}/gu, '\n\n')
    .trim();

  return {
    title: readTitle(partAsText(entries, PROPERTIES_PART)) || titleFromBody(body),
    body,
    kept,
  };
};

/** The title the package carries, if it carries one. */
const readTitle = (xml: string | null): string => {
  if (xml === null) {
    return '';
  }
  const match = /<dc:title[^>]*>([\s\S]*?)<\/dc:title>/iu.exec(xml);
  return match === null ? '' : decodeEntities((match[1] as string).trim()).trim();
};

/** A title for a package that named none: the document's first heading. */
const titleFromBody = (body: string): string => {
  const match = /^\*+\s+(.+)$/mu.exec(body);
  return match === null ? '' : (match[1] as string).trim();
};
