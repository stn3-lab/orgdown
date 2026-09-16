import { formatJournalDay } from './dates.ts';
import {
  analyzeHeading,
  footnotePattern,
  markdownTableRule,
  namedBlockNames,
  parseFootnoteDefinition,
  tableRule,
} from '@orgdown/orgdown-core';
import type { ExportBundle } from './bundle.ts';
import {
  captionedElements,
  captionedListTitle,
  captionedRowText,
  sectionAnchors,
  tocEntries,
  tocRequestOf,
  tocTree,
  type CaptionedKind,
  type TocRequest,
} from './toc.ts';

/** How a block is converted, when the plain conversion is not what is wanted. */
export interface MarkdownBlockOptions {
  /**
   * Levels to add to every Org headline; negative shifts them up.
   *
   * A document's own title takes level one, so the content under it starts one
   * level deeper. A block converted on its own needs no shift.
   */
  readonly headingOffset?: number;
}

/**
 * The id a `#+NAME:` becomes in Markdown output (`ADR-0018`).
 *
 * Markdown has no ids of its own, so this renderer writes an anchor element
 * where the keyword stands. Anything a `#+TOC:` row links to has to be the same
 * string, which is why the rule lives here rather than being spelled twice.
 *
 * @param name - The name as written.
 * @returns The anchor, with everything that would end it early replaced.
 */
const anchorOf = (name: string): string => name.trim().replace(/[^\p{L}\p{N}._-]+/gu, '-');

/** Escapes the characters that would end a Markdown link's label early. */
const linkLabel = (text: string): string => text.replace(/([[\]])/gu, '\\$1');

/**
 * Rewrites the Org constructs Markdown spells differently.
 *
 * Three of them matter in practice. A headline is `* Heading` in Org and
 * `# Heading` in Markdown, and a `*` left alone becomes a bullet — the section
 * reads as a list item and the document loses its outline. A table rule is made
 * of dashes joined by `+` in Org and by `|` in Markdown, so copying it verbatim
 * produces a line GitHub renders as a row of text rather than as a table. A
 * footnote is `[fn:1]` in Org and `[^1]` in Markdown — and the reference has to
 * come with a definition for the note to survive at all.
 *
 * Inside a source block nothing is rewritten: that text is code, and code is
 * not Org.
 *
 * @param line - One line of Org.
 * @param definitions - Collects the footnote definitions the line produces.
 * @param headingOffset - Levels to add to headlines; see {@link MarkdownBlockOptions}.
 * @returns The line as Markdown.
 */
const toMarkdownLine = (
  line: string,
  definitions: string[],
  headingOffset: number,
  blockNames: ReadonlySet<string>,
  /** Whether a contents list asked for this heading, and the id it carries. */
  anchor: string | null = null,
): string => {
  /*
   * A named block (`ADR-0018`). Markdown has no such construct, and copying the
   * line verbatim is worse than dropping it: `#+NAME:` starts with `#`, which
   * Markdown reads as a level-one heading, so a named paragraph would arrive as
   * a giant title. The name becomes an anchor instead, which is what the
   * reference below it needs.
   */
  const name = /^#\+NAME:\s*(.*)$/i.exec(line.trim());
  if (name !== null) {
    return `<a id="${anchorOf(name[1] as string)}"></a>`;
  }

  const heading = analyzeHeading(line);
  if (heading.isHeading) {
    /*
     * Only the asterisks change. The title, its TODO keyword and its tags are
     * the user's words and Markdown's heading syntax has a place for all of
     * them; the level is what the offset adjusts, because the document title
     * occupies one of the levels.
     */
    const level = Math.min(6, Math.max(1, heading.level + headingOffset));
    const converted = `${'#'.repeat(level)}${line.slice(heading.level)}`;
    /*
     * Markdown gives a heading an id only when a *renderer* decides to, and two
     * renderers decide differently — so a contents list would point at an
     * address that may not be there. Where the document asked for a list, the
     * anchor is written down (the same rule `#+NAME:` uses above), and the row
     * lands wherever the file is read (`ADR-0155`).
     */
    return anchor === null ? converted : `<a id="${anchor}"></a>\n${converted}`;
  }

  /*
   * A caption is content: Markdown has no caption syntax, so it becomes the
   * line above the table it describes — which is where a browser draws an
   * HTML `<caption>` too.
   */
  const caption = /^#\+CAPTION:\s*(.*)$/i.exec(line.trim());
  if (caption !== null) {
    return (caption[1] as string).trim();
  }

  const rule = tableRule(line);
  if (rule !== null) {
    return markdownTableRule(rule) ?? line;
  }

  const definition = parseFootnoteDefinition(line);
  if (definition !== null) {
    const label = definition.label === '' ? `note${definitions.length + 1}` : definition.label;
    definitions.push(`[^${label}]: ${definition.text}`);
    return '';
  }

  const named = line.replace(
    /\(\(([\p{L}\p{N}][\p{L}\p{N}._-]*)\)\)/gu,
    (_match, blockName: string) =>
      // A reference to a block this text declares becomes a link to the anchor
      // above; one that leads outside what is being exported stays the words
      // the user wrote.
      blockNames.has(blockName.toLowerCase()) ? `[${blockName}](#${blockName})` : blockName,
  );

  /*
   * A file keyword that survived the conversion is **metadata** — or an
   * `#+INCLUDE:` that could not be expanded (`ADR-0168`). Either way it starts
   * with `#`, which Markdown reads as a heading: written through, a line about
   * the document would arrive as a title. Escaping the `#` keeps it the line the
   * user wrote, which is what `#+NAME:` is handled for above and what every
   * other keyword needs for the same reason.
   */
  const keyword = /^(#\+[A-Za-z_]+:)/u.exec(named.trim());
  const escaped = keyword === null ? named : named.replace(/(\S*)#\+/u, '$1\\#+');

  return escaped.replace(footnotePattern(), (_match, label: string, text: string | undefined) => {
    if (text === undefined) {
      return `[^${label}]`;
    }
    const anonymous = label === '' ? `note${definitions.length + 1}` : label;
    definitions.push(`[^${anonymous}]: ${text.trim()}`);
    return `[^${anonymous}]`;
  });
};

/**
 * Draws a contents list as Markdown.
 *
 * @param text - The document the list describes.
 * @param depth - How deep to go.
 * @param titleLevel - Level for the list's own heading, which travels with the
 *   document's other headings.
 * @returns The lines, or `[]` when there is nothing to list.
 */
const tocMarkdown = (
  text: string,
  depth: number,
  titleLevel: number,
): readonly string[] => {
  const tree = tocTree(tocEntries(text, depth));
  if (tree.length === 0) {
    return [];
  }

  const lines: string[] = [`${'#'.repeat(titleLevel)} 目录`, ''];
  const walk = (branches: ReturnType<typeof tocTree>, indent: number): void => {
    for (const branch of branches) {
      lines.push(`${'  '.repeat(indent)}- [${linkLabel(branch.title)}](#${branch.anchor})`);
      walk(branch.children, indent + 1);
    }
  };
  walk(tree, 0);
  return lines;
};

/**
 * Draws a list of the document's captioned tables, or source blocks, as
 * Markdown (`ADR-0198`).
 *
 * The rows are plain text when the element has no `#+NAME:` and links when it
 * has one — the same rule the HTML list follows, and for the same reason: a row
 * that goes nowhere is worse than a row that is only a name.
 *
 * @param content - The document the list describes.
 * @param kind - Which of the two lists.
 * @param titleLevel - Level for the list's own heading, which travels with the
 *   document's other headings.
 * @returns The lines, or `[]` when nothing is captioned that way.
 */
const captionedMarkdown = (
  content: string,
  kind: CaptionedKind,
  titleLevel: number,
): readonly string[] => {
  const elements = captionedElements(content).filter((element) => element.kind === kind);
  if (elements.length === 0) {
    return [];
  }

  const lines: string[] = [`${'#'.repeat(titleLevel)} ${captionedListTitle(kind)}`, ''];
  for (const element of elements) {
    const row = linkLabel(captionedRowText(element));
    lines.push(element.name === null ? `- ${row}` : `- [${row}](#${anchorOf(element.name)})`);
  }
  return lines;
};

/**
 * Converts a block of Org lines.
 * @param content - Org text.
 * @param options - How much to shift headlines by.
 * @returns Markdown lines, and any footnote definitions the text produced.
 */
export const markdownBlock = (
  content: string,
  options: MarkdownBlockOptions = {},
): { readonly lines: readonly string[]; readonly definitions: readonly string[] } => {
  const headingOffset = options.headingOffset ?? 0;
  const definitions: string[] = [];
  const lines: string[] = [];
  /** Names this text declares, for the references inside it (`ADR-0018`). */
  const blockNames = namedBlockNames(content);
  /** What each `#+TOC:` line asks for, by the line it stands on (`ADR-0155`). */
  const tocRequests = new Map<number, TocRequest>();
  /** The headings a contents list names, so they carry the ids it links to. */
  const listed = new Map<number, string>();
  for (const [index, line] of content.split('\n').entries()) {
    const request = tocRequestOf(line);
    if (request !== null) {
      tocRequests.set(index, request);
    }
  }
  if (tocRequests.size > 0) {
    for (const request of tocRequests.values()) {
      // Only the headline list makes a heading carry an anchor; the other two
      // name elements that carry their own address or none (`ADR-0198`).
      if (request.kind !== 'headlines') {
        continue;
      }
      for (const heading of tocEntries(content, request.depth)) {
        listed.set(heading.line, heading.anchor);
      }
    }
  }
  /** The id each heading carries, by the line it is written on. */
  const anchors = new Map(sectionAnchors(content).map((heading) => [heading.line, heading.anchor]));
  let inBlock = false;

  for (const [index, line] of content.split('\n').entries()) {
    if (/^#\+begin_/i.test(line.trim())) {
      inBlock = true;
      lines.push(line);
      continue;
    }
    if (/^#\+end_/i.test(line.trim())) {
      inBlock = false;
      lines.push(line);
      continue;
    }

    if (inBlock) {
      lines.push(line);
      continue;
    }

    const request = tocRequests.get(index);
    if (request !== undefined) {
      // A list stands where the keyword that asked for it stands.
      const table =
        request.kind === 'headlines'
          ? tocMarkdown(content, request.depth, Math.min(6, 2 + headingOffset))
          : captionedMarkdown(content, request.kind, Math.min(6, 2 + headingOffset));
      if (table.length > 0) {
        lines.push('', ...table);
      }
      continue;
    }

    const converted = toMarkdownLine(
      line,
      definitions,
      headingOffset,
      blockNames,
      listed.has(index) ? (anchors.get(index) ?? null) : null,
    );
    // A definition line has nothing left to say where it stood.
    if (converted !== '' || line.trim() === '') {
      lines.push(converted);
    }
  }

  return { lines, definitions };
};

/**
 * Renders what is on screen as a Markdown document.
 *
 * This is the output end of the capture loop (`F-OI-001`): what accumulated in
 * the workspace becomes a document that can leave OrgDown. Entries are grouped
 * by day and written as list items, so the result reads as a journal rather than
 * a flat dump; notes that a search matched follow as their own sections, because
 * a note is a document and dropping it would make the export quietly smaller
 * than the screen it came from.
 *
 * @param bundle - Entries and notes to render, in the order they appear.
 * @param title - Document title.
 * @returns Markdown text terminated by a single newline.
 */
export const exportToMarkdown = (bundle: ExportBundle, title: string): string => {
  const lines: string[] = [`# ${title}`, ''];
  let currentDay: string | null = null;

  for (const entry of bundle.entries) {
    if (entry.day !== currentDay) {
      currentDay = entry.day;
      lines.push(`## ${formatJournalDay(entry.day)}`, '');
    }

    /*
     * The whole entry is converted in one pass, then split: a source block that
     * starts on the first line and ends further down has to be recognised as one
     * block, and converting the two halves separately would rewrite code.
     */
    const block = markdownBlock(entry.content);
    const [first = '', ...rest] = block.lines;
    lines.push(`- ${first}`);
    for (const line of rest) {
      // Continuation lines stay inside the list item, and blank lines stay
      // blank rather than gaining indentation-only whitespace.
      lines.push(line === '' ? '' : `  ${line}`);
    }
    for (const definition of block.definitions) {
      lines.push(`  ${definition}`);
    }
    lines.push('');
  }

  for (const note of bundle.notes) {
    lines.push(`## ${note.title}`, '');
    if (note.body !== '') {
      /*
       * A note is its own document inside this one, so its headings start two
       * levels down (`##` for the note, `###` for its first heading). An entry
       * is quoted as a list item instead, and a headline inside a bullet is
       * the bullet's text — leaving those alone is the honest reading.
       */
      const block = markdownBlock(note.body, { headingOffset: 2 });
      lines.push(...block.lines, ...block.definitions, '');
    }
  }

  return lines.join('\n').trimEnd().concat('\n');
};
