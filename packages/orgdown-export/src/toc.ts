/**
 * A document's own table of contents (`F-OI-001`, `ADR-0155`).
 *
 * Org has a keyword for this: a document that writes `#+TOC: 2` is asking for a
 * contents list of its own headings, two levels deep, where the line stands. The
 * renderers used to drop every file keyword, so the request was silently
 * discarded — the export did not contain a contents list, and nothing said why.
 *
 * Four things live here, and nothing else does:
 *
 * * **which sections have an address** (`sectionAnchors`) — the same rule the
 *   application's own `?section=` links use (`ADR-0118`), so a contents list and
 *   a link to a section cannot disagree;
 * * **what a `#+TOC:` line asks for** (`tocRequestOf`) — the depth, in Org's own
 *   two spellings;
 * * **which tables and listings carry a number** (`captionedElements`) — Org
 *   numbers the elements that have a `#+CAPTION:`, in document order, and a
 *   `#+TOC: tables` line asks for exactly that list (`ADR-0198`);
 * * **how sections nest** (`tocTree`), which is the rule the book's per-chapter
 *   navigation already used and now shares (`ADR-0101`).
 */

import {
  documentBlocks,
  headingAnchors,
  namedBlockNames,
  type HeadingAnchor,
} from '@orgdown/orgdown-core';
import { escapeHtml } from './escape.ts';

/**
 * The sections the rendered HTML really carries an address for
 * (`ADR-0018`, `ADR-0118`).
 *
 * A heading's anchor is *derived* from its title, and a `#+NAME:` is *written*;
 * both live in one namespace, where the written name wins. A heading whose
 * anchor the document already spent on a block is therefore left out rather
 * than rendered as a second element with the same id — a link that lands
 * wherever the reader happens to be, or a table-of-contents row that lands
 * nowhere.
 *
 * The renderer and anything that lists a document's sections ask this one
 * question, so an exported page and a book's table of contents cannot disagree
 * about which sections have addresses.
 *
 * @param text - Org text.
 * @returns The headings that carry an id, in document order.
 */
export const sectionAnchors = (text: string): readonly HeadingAnchor[] => {
  const spentOnBlocks = namedBlockNames(text);
  return headingAnchors(text).filter(
    (heading) => !spentOnBlocks.has(heading.anchor.trim().toLowerCase()),
  );
};

/**
 * Which of `#+TOC:`'s three lists a line asks for: the headline list, or the
 * list of the tables / the source blocks that carry a caption.
 */
export type TocKind = 'headlines' | CaptionedKind;

/**
 * What a `#+TOC:` line asks for.
 *
 * The depth belongs to the headline list alone: Org's `tables` and `listings`
 * are flat lists of the whole document, and a number written after the word is
 * read and ignored (`#+TOC: tables 2` lists the tables, measured).
 */
export type TocRequest =
  | { readonly kind: 'headlines'; readonly depth: number }
  | { readonly kind: 'table' }
  | { readonly kind: 'listing' };

/** The depth a `#+TOC:` line means when it names none (`org-export-with-toc`). */
const DEFAULT_TOC_DEPTH = 2;

/** The deepest list worth asking for, which is as deep as a heading can go. */
const MAX_TOC_DEPTH = 6;

/**
 * Reads a `#+TOC:` line.
 *
 * Org writes the depth either way — `#+TOC: 2` and `#+TOC: headlines 2` mean the
 * same thing — and a bare `#+TOC:` means headlines at the default depth. The
 * three words Org knows are read: `headlines`, `tables` and `listings`, each
 * with the optional number Org accepts after it (`ADR-0198`). Anything else is
 * refused rather than approximated — guessing that an unknown word meant
 * "headings" would put the wrong list in the file.
 *
 * @param line - One line of Org.
 * @returns What it asks for, or `null` when it is not a request we honour.
 */
export const tocRequestOf = (line: string): TocRequest | null => {
  const match = /^#\+TOC:\s*(.*)$/i.exec(line.trim());
  if (match === null) {
    return null;
  }

  const argument = (match[1] as string).trim();
  if (argument === '') {
    return { kind: 'headlines', depth: DEFAULT_TOC_DEPTH };
  }

  const bare = /^(\d+)$/u.exec(argument);
  if (bare !== null) {
    return { kind: 'headlines', depth: clampDepth(Number(bare[1])) };
  }

  const headlines = /^headlines(?:\s+(\d+))?$/iu.exec(argument);
  if (headlines !== null) {
    return { kind: 'headlines', depth: clampDepth(Number(headlines[1] ?? DEFAULT_TOC_DEPTH)) };
  }

  // Org's words are the plural ones; the kind is singular so that the two lists
  // and the elements they name are spelled the same way everywhere.
  if (/^tables(?:\s+\d+)?$/iu.test(argument)) {
    return { kind: 'table' };
  }

  if (/^listings(?:\s+\d+)?$/iu.test(argument)) {
    return { kind: 'listing' };
  }

  return null;
};

/** Keeps a depth inside what a document can have. */
const clampDepth = (depth: number): number =>
  Number.isFinite(depth) ? Math.min(MAX_TOC_DEPTH, Math.max(1, Math.trunc(depth))) : DEFAULT_TOC_DEPTH;

/** A `#+CAPTION:` line, which names the element written under it. */
const CAPTION_KEYWORD = /^#\+CAPTION:\s*(.*)$/i;

/** A `#+NAME:` line, which addresses the element written under it (`ADR-0018`). */
const NAME_KEYWORD = /^#\+NAME:\s*(.*)$/i;

/** Which kind of element a numbered list can be about. */
export type CaptionedKind = 'table' | 'listing';

/** One element that carries a number, because a caption was written above it. */
export interface CaptionedElement {
  /** Whether it is a table or a source block. */
  readonly kind: CaptionedKind;
  /** Its ordinal among the captioned elements of the same kind, from 1. */
  readonly number: number;
  /**
   * Zero-based line the element starts on — the line its own address sits at.
   *
   * A renderer that gives an element an id or a bookmark needs to know *which*
   * element a row points at, and the row itself is the wrong place to answer
   * that from: the address belongs to the element.
   */
  readonly line: number;
  /** The caption as written, trimmed. */
  readonly caption: string;
  /** The `#+NAME:` it carries, or `null` — the only address it can be linked by. */
  readonly name: string | null;
}

/**
 * What Org calls the two lists, and what each row is numbered as.
 *
 * Org writes its own words (`Table 1:`, `Listing 1:`) in every backend, in every
 * language; this application writes its interface and its lists in Chinese, and
 * the number is the part a reader needs to match a row with the element below.
 */
const KIND_LABELS: Readonly<Record<CaptionedKind, string>> = {
  table: '表格',
  listing: '代码',
};

/**
 * The elements a `#+TOC: tables` or `#+TOC: listings` line names.
 *
 * Org numbers an element **because it has a caption**, and only then: a table
 * with a `#+NAME:` and no caption is not numbered, is not listed, and does not
 * consume a number (measured against Emacs 31.1 / Org 9.8.7 — a document whose
 * first table is named and whose second is captioned reads `Table 1` for the
 * second one). The count is the document's own, so a table in one section and a
 * table in the next are 1 and 2, and the list written at the top of the
 * document names both.
 *
 * Two things Org does and this does not: Org prints the number in front of the
 * caption in the body as well (`Table 1: …`), which would change every exported
 * document that already had a caption, and Org calls the two lists "tables" and
 * "listings" whatever the document's own keywords say. The number here is
 * derived from the text and never written into it (`ADR-0002`).
 *
 * @param text - Org text.
 * @returns The captioned tables and source blocks, in document order.
 */
export const captionedElements = (text: string): readonly CaptionedElement[] => {
  const lines = text.split('\n');
  const found: CaptionedElement[] = [];
  /** The caption and name waiting for the element under them, if any. */
  let caption: string | null = null;
  let name: string | null = null;
  let tables = 0;
  let listings = 0;

  /** Numbers the element, or forgets the keywords it was not written above. */
  const take = (kind: CaptionedKind, line: number): void => {
    if (caption !== null) {
      if (kind === 'table') {
        tables += 1;
      } else {
        listings += 1;
      }
      found.push({ kind, number: kind === 'table' ? tables : listings, line, caption, name });
    }
    caption = null;
    name = null;
  };

  for (const block of documentBlocks(text)) {
    // A blank line does not end an affiliated keyword: Org reads the caption
    // above a table however many blank lines stand between them, and so does
    // this application's own renderer.
    if (block.kind === 'blank') {
      continue;
    }
    if (block.kind === 'table') {
      take('table', block.start);
      continue;
    }
    if (block.kind === 'block' && block.name === 'SRC') {
      take('listing', block.start);
      continue;
    }
    if (block.kind === 'paragraph') {
      for (let index = block.start; index <= block.end; index += 1) {
        const line = lines[index] as string;
        const captionMatch = CAPTION_KEYWORD.exec(line.trim());
        if (captionMatch !== null) {
          caption = (captionMatch[1] as string).trim();
          continue;
        }
        const nameMatch = NAME_KEYWORD.exec(line.trim());
        if (nameMatch !== null) {
          name = (nameMatch[1] as string).trim();
          continue;
        }
        // Anything else is content, so the keywords were written above it
        // rather than above an element this list can name.
        caption = null;
        name = null;
        break;
      }
      continue;
    }
    // A drawer, a quote, a verse: the keywords stopped here.
    caption = null;
    name = null;
  }

  return found;
};

/**
 * One row of such a list, as text: the number and the caption.
 *
 * @param element - The element, from {@link captionedElements}.
 * @returns The row, e.g. `表格 1: 训练记录`.
 */
export const captionedRowText = (element: CaptionedElement): string =>
  `${KIND_LABELS[element.kind]} ${element.number}: ${element.caption}`;

/**
 * The heading the list of such rows carries.
 *
 * @param kind - Which list.
 * @returns The word, e.g. `表格`.
 */
export const captionedListTitle = (kind: CaptionedKind): string => KIND_LABELS[kind];

/**
 * A list of the document's captioned tables, or of its captioned source blocks.
 *
 * A row links to the element when the document gave it an address — a `#+NAME:`,
 * which is the id the element carries in the rendered page (`ADR-0018`). Org
 * does the same thing for the same reason: a captioned element it could not
 * address is listed without a link rather than as a row that goes nowhere.
 *
 * @param text - The document's Org text.
 * @param kind - Which list to build.
 * @returns The markup, or `''` when the document has no captioned element of
 *   that kind.
 */
export const captionedListHtml = (text: string, kind: CaptionedKind): string => {
  const elements = captionedElements(text).filter((element) => element.kind === kind);
  if (elements.length === 0) {
    return '';
  }
  const rows = elements.map((element) => {
    const row = escapeHtml(captionedRowText(element));
    return element.name === null
      ? `<li>${row}</li>`
      : `<li><a href="#${escapeHtml(element.name)}">${row}</a></li>`;
  });
  return `<nav class="toc ${kind}s"><h2>${escapeHtml(captionedListTitle(kind))}</h2><ol>${rows.join('')}</ol></nav>`;
};

/**
 * The sections a contents list would name.
 *
 * @param text - Org text.
 * @param depth - How deep to go, in the document's own heading levels.
 * @returns The headings with addresses, in document order.
 */
export const tocEntries = (text: string, depth: number): readonly HeadingAnchor[] =>
  sectionAnchors(text).filter((heading) => heading.level <= depth);

/** One section, with the sections written inside it. */
export interface TocBranch {
  /** The heading's text. */
  readonly title: string;
  /** The id the heading carries in the rendered document. */
  readonly anchor: string;
  /** The document's own level, for the reader's eye. */
  readonly level: number;
  /** The sections inside this one. */
  readonly children: readonly TocBranch[];
}

/**
 * Nests a flat list of headings the way the outline panel does.
 *
 * A level that skips counts as one step (`ADR-0069`): a `**` under a `*` is one
 * level in, and a `***` that follows a `*` is also one level in, because the
 * heading the writer skipped does not exist and a list with an empty row in it
 * would be a list of something that is not there.
 *
 * @param entries - The sections to list, in document order.
 * @returns The roots of the list, each with its own children.
 */
export const tocTree = (entries: readonly HeadingAnchor[]): readonly TocBranch[] => {
  const roots: TocBranch[] = [];
  const open: { level: number; branch: TocBranch; children: TocBranch[] }[] = [];

  for (const heading of entries) {
    while (open.length > 0 && (open[open.length - 1]?.level ?? 0) >= heading.level) {
      open.pop();
    }

    const children: TocBranch[] = [];
    const branch: TocBranch = {
      title: heading.title,
      anchor: heading.anchor,
      level: heading.level,
      children,
    };

    const parent = open[open.length - 1];
    if (parent === undefined) {
      roots.push(branch);
    } else {
      (parent.children as TocBranch[]).push(branch);
    }
    open.push({ level: heading.level, branch, children });
  }

  return roots;
};

/**
 * Draws a contents list as nested `<ol>` markup.
 *
 * @param branches - The list, from {@link tocTree}.
 * @param href - Prefix for each link: `''` for a list inside the document it
 *   describes, and the part's own name for a chapter of a book.
 * @returns The markup, or `''` when there is nothing to list.
 */
export const tocListHtml = (branches: readonly TocBranch[], href = ''): string => {
  if (branches.length === 0) {
    return '';
  }
  return [
    '<ol>',
    ...branches.map(
      (branch) =>
        `<li><a href="${escapeHtml(href)}#${escapeHtml(branch.anchor)}">${escapeHtml(branch.title)}</a>` +
        tocListHtml(branch.children, href) +
        '</li>',
    ),
    '</ol>',
  ].join('');
};

/**
 * A contents list inside the document that asked for it.
 *
 * Wrapped in a `<nav>` with its own heading, because a list of links at the top
 * of a page with nothing naming it is a list a reader has to guess about.
 *
 * @param text - The document's Org text.
 * @param depth - How deep to go.
 * @returns The markup, or `''` when the document has no addressable sections.
 */
export const tocHtml = (text: string, depth: number): string => {
  const list = tocListHtml(tocTree(tocEntries(text, depth)));
  return list === '' ? '' : `<nav class="toc"><h2>目录</h2>${list}</nav>`;
};
