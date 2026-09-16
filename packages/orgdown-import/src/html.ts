/**
 * Reading HTML into Org (`F-DP-006` US1 AC3, `ADR-0079`).
 *
 * Like the Markdown path, this is a **migrator, not a browser**: it walks tags
 * with a small stack, understands the elements a *note* is made of, and says
 * what it did not understand instead of guessing.
 *
 * What it reads:
 *
 * | HTML | Org |
 * | :--- | :--- |
 * | `h1` … `h6` | `*` … `******` (the first `h1` becomes the title) |
 * | `p`, `div`, `section`, `article` | paragraphs |
 * | `ul`/`ol` + `li`, nested | `-` and `1.` items, indented |
 * | `blockquote` | `#+BEGIN_QUOTE` … `#+END_QUOTE` |
 * | `pre` (+ `code class="language-x"`) | `#+BEGIN_SRC x` … `#+END_SRC` |
 * | `strong`/`b`, `em`/`i`, `del`/`s`, `code` | `*…*`, `/…/`, `+…+`, `~…~` |
 * | `a href` | `[[href][text]]` |
 * | `img src alt` | `[[src][alt]]`, reported as not copied |
 * | `table`, `tr`, `td`/`th` | an Org table, with a rule under its first row |
 * | `hr`, `br` | `-----`, a space |
 *
 * What it does not: CSS (classes, ids and styles are dropped), script and style
 * *content* (dropped, and reported), embedded media (`video`, `audio`, `iframe`,
 * `svg`, `canvas`: whatever words they carry are kept and the element is
 * reported), and form controls. Entities (`&amp;`, `&#8212;`, `&#x2014;`) are
 * decoded, because they are text.
 */

import type { ImportedMarkdown, KeptLine } from './markdown.ts';

/** Elements whose content is code or styling rather than writing. */
const DROPPED = new Set(['script', 'style', 'noscript', 'template']);

/** Elements whose content is not text we can carry faithfully. */
const EMBEDDED = new Set(['video', 'audio', 'iframe', 'svg', 'canvas', 'object', 'embed']);

/** Controls: not writing, and their labels are the words around them. */
const CONTROLS = new Set(['form', 'input', 'button', 'select', 'textarea']);

/** The entities every writer emits, spelled out; numeric forms are read too. */
const ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  hellip: '…',
  mdash: '—',
  ndash: '–',
};

/** A tag, a comment or a doctype: everything that is markup rather than text. */
const MARKUP =
  /<!--[\s\S]*?-->|<![^>]*>|<\/?([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/gu;

/** One attribute, quoted or bare. */
const ATTRIBUTE = /([a-zA-Z_:][-\w:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gu;

/**
 * Turns entities back into the characters they stand for.
 *
 * @param text - Text as the file wrote it.
 * @returns The same text, readable.
 */
export const decodeEntities = (text: string): string =>
  text.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/gu, (match, body: string) => {
    if (body.startsWith('#')) {
      const hexadecimal = body.startsWith('#x') || body.startsWith('#X');
      const code = Number.parseInt(hexadecimal ? body.slice(2) : body.slice(1), hexadecimal ? 16 : 10);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : match;
    }
    return ENTITIES[body.toLowerCase()] ?? match;
  });

/** One tag, or one run of text between tags. */
export type HtmlToken =
  | { readonly kind: 'text'; readonly offset: number; readonly text: string }
  | {
      readonly kind: 'open';
      readonly offset: number;
      readonly name: string;
      readonly attrs: Readonly<Record<string, string>>;
      readonly selfClosing: boolean;
    }
  | { readonly kind: 'close'; readonly offset: number; readonly name: string };

/** Reads the attributes of one tag. */
const attrsOf = (text: string): Readonly<Record<string, string>> => {
  const attrs: Record<string, string> = {};
  for (const match of text.matchAll(ATTRIBUTE)) {
    attrs[(match[1] as string).toLowerCase()] = decodeEntities(
      (match[2] ?? match[3] ?? match[4] ?? '') as string,
    );
  }
  return attrs;
};

/**
 * Splits a document into tags and text.
 *
 * @param html - The file's text.
 * @returns The tokens, in order.
 */
export const tokenizeHtml = (html: string): readonly HtmlToken[] => {
  const tokens: HtmlToken[] = [];
  let at = 0;
  for (const match of html.matchAll(MARKUP)) {
    const index = match.index ?? 0;
    if (index > at) {
      tokens.push({ kind: 'text', offset: at, text: html.slice(at, index) });
    }
    at = index + match[0].length;
    const name = match[1];
    if (name === undefined) {
      // A comment or a doctype: markup with nothing in it to read.
      continue;
    }
    const lower = name.toLowerCase();
    if (match[0].startsWith('</')) {
      tokens.push({ kind: 'close', offset: index, name: lower });
    } else {
      tokens.push({
        kind: 'open',
        offset: index,
        name: lower,
        attrs: attrsOf(match[2] ?? ''),
        selfClosing: (match[3] ?? '') !== '',
      });
    }
  }
  if (at < html.length) {
    tokens.push({ kind: 'text', offset: at, text: html.slice(at) });
  }
  return tokens;
};

/** Where the walk is: what is being written at this moment. */
interface Walk {
  readonly out: string[];
  /** The line being written. */
  line: string;
  /** Lists nest, so their depth and their counters are a stack. */
  readonly lists: { ordered: boolean; count: number }[];
  /** A `<pre>` being collected, with its language once a `code` says so. */
  source: { language: string; lines: string[] } | null;
  /** How deep we are inside content that is not writing. */
  drop: number;
  /** A link being written: its target, and its label so far. */
  link: { href: string; label: string } | null;
  /** Table rows, collected until the table closes. */
  table: string[][];
  row: string[] | null;
  cell: string;
}

/** Writes text wherever the walk currently is. */
const write = (walk: Walk, text: string): void => {
  if (walk.row !== null) {
    walk.cell += text;
    return;
  }
  if (walk.source !== null) {
    walk.source.lines.push(text);
    return;
  }
  if (walk.link !== null) {
    walk.link.label += text;
    return;
  }
  walk.line += text;
};

/**
 * Ends the current line, if it has anything in it.
 *
 * The *left* of the line is kept verbatim: that indentation is how a nested list
 * item says it is nested, and collapsing it would flatten the outline a nested
 * `<ul>` (or an OPML file) just described. Inside the line, runs of whitespace
 * are one space, because HTML is written with whatever indentation its author
 * liked.
 */
const flush = (walk: Walk): void => {
  const indent = /^[ \t]*/u.exec(walk.line)?.[0] ?? '';
  const body = walk.line.slice(indent.length).replace(/[^\S\n]+/gu, ' ').replace(/\s+$/u, '');
  if (body.trim() !== '') {
    walk.out.push(`${indent}${body}`);
  }
  walk.line = '';
};

/**
 * Puts a blank line before a block that starts here.
 *
 * The separator belongs to the block that *begins*, not to the one that ends:
 * Org needs no blank line inside a `#+BEGIN_QUOTE`, and a paragraph that ends
 * one must not leave one behind.
 */
const separate = (walk: Walk): void => {
  const last = walk.out[walk.out.length - 1];
  if (walk.out.length === 0 || last === '' || last.startsWith('#+BEGIN_')) {
    // Nothing before it, already separated, or a block that has just opened:
    // a blank line inside a quote or a source block is text, not a separator.
    return;
  }
  walk.out.push('');
};

/** How many newlines lie between two offsets. */
const newlinesBetween = (text: string, from: number, to: number): number =>
  to <= from ? 0 : (text.slice(from, to).match(/\n/gu) ?? []).length;

/** Writes a finished table, with the rule row Org wants under its first row. */
const emitTable = (walk: Walk): void => {
  if (walk.table.length === 0) {
    return;
  }
  const width = Math.max(...walk.table.map((row) => row.length));
  const rows = walk.table.map(
    (row) => `| ${Array.from({ length: width }, (_, index) => row[index] ?? '').join(' | ')} |`,
  );
  walk.out.push(rows[0] as string, `|${Array.from({ length: width }, () => '---').join('+')}|`);
  walk.out.push(...rows.slice(1));
  walk.table = [];
};

/**
 * Converts an HTML note into an Org note.
 *
 * @param html - The file's text.
 * @returns The title, the Org body, and what could not be read.
 */
export const htmlToOrg = (html: string): ImportedMarkdown => {
  const kept: KeptLine[] = [];
  const walk: Walk = {
    out: [],
    line: '',
    lists: [],
    source: null,
    drop: 0,
    link: null,
    table: [],
    row: null,
    cell: '',
  };
  /** How far into the source the walk has read, so a report names a real line. */
  let offset = 0;
  let line = 0;

  for (const token of tokenizeHtml(html)) {
    if (token.kind === 'text') {
      if (walk.drop === 0) {
        write(walk, decodeEntities(token.text));
      }
      continue;
    }

    line += newlinesBetween(html, offset, token.offset);
    offset = token.offset;

    if (token.kind === 'open') {
      const { name } = token;
      if (walk.drop > 0) {
        if (DROPPED.has(name) && !token.selfClosing) {
          walk.drop += 1;
        }
        continue;
      }
      if (DROPPED.has(name)) {
        // Their content is not writing, and dropping it silently would be a
        // claim that nothing was there.
        kept.push({ line, reason: 'dropped', text: `<${name}>` });
        if (!token.selfClosing) {
          walk.drop = 1;
        }
        continue;
      }
      if (EMBEDDED.has(name)) {
        kept.push({ line, reason: 'embedded', text: `<${name}>` });
        continue;
      }
      if (CONTROLS.has(name)) {
        kept.push({ line, reason: 'html', text: `<${name}>` });
        continue;
      }

      if (name.length === 2 && name.startsWith('h') && /^[1-6]$/u.test(name.slice(1))) {
        flush(walk);
        separate(walk);
        walk.line = `${'*'.repeat(Number(name.slice(1)))} `;
        continue;
      }

      switch (name) {
        case 'br':
          write(walk, '\n');
          break;
        case 'hr':
          flush(walk);
          separate(walk);
          walk.out.push('-----');
          break;
        case 'p':
        case 'div':
        case 'section':
        case 'article':
        case 'header':
        case 'footer':
        case 'figure':
        case 'figcaption':
        case 'h1':
        case 'h2':
        case 'h3':
        case 'h4':
        case 'h5':
        case 'h6':
          flush(walk);
          separate(walk);
          break;
        case 'title':
          /* A page's `<title>` is its heading, and it is not body text. */
          flush(walk);
          break;
        case 'ul':
        case 'ol':
          flush(walk);
          // A list inside a list is part of it: only a list that starts at the
          // margin gets a blank line before it.
          if (walk.lists.length === 0) {
            separate(walk);
          }
          walk.lists.push({ ordered: name === 'ol', count: 0 });
          break;
        case 'li': {
          flush(walk);
          const list = walk.lists[walk.lists.length - 1];
          let marker = '-';
          if (list !== undefined && list.ordered) {
            list.count += 1;
            marker = `${list.count}.`;
          }
          walk.line = `${'  '.repeat(Math.max(0, walk.lists.length - 1))}${marker} `;
          break;
        }
        case 'blockquote':
          flush(walk);
          separate(walk);
          walk.out.push('#+BEGIN_QUOTE');
          break;
        case 'pre':
          flush(walk);
          separate(walk);
          walk.source = { language: '', lines: [] };
          break;
        case 'code':
          if (walk.source === null) {
            write(walk, '~');
          } else {
            const language = /language-([\w-]+)/u.exec(token.attrs.class ?? '');
            walk.source.language = language?.[1] ?? '';
          }
          break;
        case 'strong':
        case 'b':
          write(walk, '*');
          break;
        case 'em':
        case 'i':
          write(walk, '/');
          break;
        case 'del':
        case 's':
        case 'strike':
          write(walk, '+');
          break;
        case 'a':
          walk.link = { href: token.attrs.href ?? '', label: '' };
          break;
        case 'img': {
          const src = token.attrs.src ?? '';
          if (src !== '') {
            kept.push({ line, reason: 'image', text: `<img src="${src}">` });
            write(walk, `[[${src}][${token.attrs.alt ?? src}]]`);
          }
          break;
        }
        case 'table':
          flush(walk);
          separate(walk);
          walk.table = [];
          break;
        case 'tr':
          walk.row = [];
          break;
        case 'td':
        case 'th':
          walk.cell = '';
          break;
        default:
          break;
      }
      continue;
    }

    /* Closing tags. */
    const { name } = token;
    if (walk.drop > 0) {
      if (DROPPED.has(name)) {
        walk.drop -= 1;
      }
      continue;
    }

    switch (name) {
      case 'p':
      case 'div':
      case 'section':
      case 'article':
      case 'header':
      case 'footer':
      case 'figure':
      case 'figcaption':
      case 'li':
      case 'h1':
      case 'h2':
      case 'h3':
      case 'h4':
      case 'h5':
      case 'h6':
        flush(walk);
        break;
      case 'ul':
      case 'ol':
        flush(walk);
        walk.lists.pop();
        break;
      case 'blockquote':
        flush(walk);
        walk.out.push('#+END_QUOTE');
        break;
      case 'pre': {
        const source = walk.source;
        walk.source = null;
        if (source !== null) {
          const body = source.lines.join('').replace(/^\n+|\n+$/gu, '');
          walk.out.push(source.language === '' ? '#+BEGIN_SRC' : `#+BEGIN_SRC ${source.language}`);
          walk.out.push(...body.split('\n'));
          walk.out.push('#+END_SRC');
        }
        break;
      }
      case 'code':
        if (walk.source === null) {
          write(walk, '~');
        }
        break;
      case 'strong':
      case 'b':
        write(walk, '*');
        break;
      case 'em':
      case 'i':
        write(walk, '/');
        break;
      case 'del':
      case 's':
      case 'strike':
        write(walk, '+');
        break;
      case 'a': {
        const link = walk.link;
        walk.link = null;
        if (link !== null && link.href !== '') {
          const label = link.label.replace(/\s+/gu, ' ').trim();
          write(walk, label === '' || label === link.href ? `[[${link.href}]]` : `[[${link.href}][${label}]]`);
        }
        break;
      }
      case 'table':
        flush(walk);
        emitTable(walk);
        break;
      case 'td':
      case 'th':
        walk.row?.push(walk.cell.replace(/\s+/gu, ' ').trim());
        walk.cell = '';
        break;
      case 'tr':
        if (walk.row !== null) {
          walk.table.push(walk.row);
          walk.row = null;
        }
        break;
      default:
        break;
    }
  }

  flush(walk);
  emitTable(walk);

  const body = walk.out.join('\n').replace(/\n{3,}/gu, '\n\n').trim();
  const lines = body.split('\n');
  const first = lines.findIndex((entry) => entry.trim() !== '');
  const promoted = /^\* (\S.*)$/u.exec(lines[first] ?? '');

  /*
   * An exported page usually titles itself with its first `h1`, the way a
   * Markdown file does — and a note's name belongs in `#+TITLE:`, not in a
   * heading nobody asked for.
   */
  if (promoted === null) {
    return { title: '', body, kept };
  }
  const rest = lines.slice(first + 1);
  while ((rest[0] ?? '').trim() === '') {
    rest.shift();
  }
  return { title: (promoted[1] as string).trim(), body: rest.join('\n').trim(), kept };
};
