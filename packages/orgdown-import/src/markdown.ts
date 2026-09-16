/**
 * Reading somebody else's Markdown into Org (`F-DP-006` US1, `ADR-0075`).
 *
 * This is a **migrator, not an implementation of Markdown**. It is line-based,
 * it maps the constructs a note is made of, and it says what it left alone
 * instead of quietly mangling it — that list is the whole reason a converter
 * this small can be honest.
 *
 * What it maps (one line each, and the tests pin every one):
 *
 * | Markdown | Org |
 * | :--- | :--- |
 * | `# H1` … `###### H6`, and the `===`/`---` underlines | `*` … `******` |
 * | `**bold**`, `_italic_`, `~~struck~~`, `` `code` `` | `*bold*`, `/italic/`, `+struck+`, `~code~` |
 * | a fenced block | `#+BEGIN_SRC lang` … `#+END_SRC` |
 * | `> a quote`, one or more lines | `#+BEGIN_QUOTE` … `#+END_QUOTE` |
 * | `- item`, `* item`, `1. item`, `- [x] item` | `- item`, `1. item`, `- [X] item` |
 * | `[text](url)`, `![alt](src)` | `[[url][text]]`, `[[src][alt]]` |
 * | a GFM table | an Org table (its rule row is `|---+---|`) |
 * | `---` between paragraphs | `-----` |
 * | `[^note]` and `[^note]: text` | `[fn:note]` and `[fn:note] text` |
 * | YAML front matter | `#+KEY: value`, with `title` becoming `#+TITLE:` |
 *
 * What it does **not** do: parse HTML (tags are kept as text and reported),
 * copy an image's file (the link is kept and reported), keep a link's `"title"`,
 * resolve reference-style links, or understand Markdown's escapes. Those are not
 * silent losses — the first two are in the report, and the rest are written down
 * here rather than discovered later.
 */

/**
 * What kind of thing a conversion could not read, for a summary a reader can act
 * on.
 *
 * Closed, and exported (`KEPT_REASONS`) because three things count by it: these
 * readers, the import plan's sentence, and a plugin's report over the bridge
 * (`ADR-0163`).
 *
   * `html` — a tag we could not turn into anything (kept as text);
   * `image` — a picture, whose file this import does not copy;
   * `dropped` — content that is not writing at all (a script, a stylesheet);
   * `embedded` — media we cannot carry (a video, a canvas), whose words remain;
   * `packed` — something inside a package the reader opened (`ADR-0091`: a Word
   *   file's pictures and embedded objects live in the zip, not beside it, and
   *   `ADR-0106` extracts the ones it can);
   * `database` — a table, not prose (`ADR-0107`: a Notion export's `.csv`).
   *   Reported rather than turned into an Org table, because columns and types
   *   are a decision this import does not take on the reader's behalf.
 */
export type KeptReason = 'html' | 'image' | 'dropped' | 'embedded' | 'packed' | 'database';

/** Something the source had that is not Org, kept as it was. */
export interface KeptLine {
  /** Zero-based line in the source. */
  readonly line: number;
  /** What kind of thing it is. */
  readonly reason: KeptReason;
  /** The line's own text, so the preview can show it. */
  readonly text: string;
}

/**
 * Every way a conversion can say "this was not read".
 *
 * The list is **closed**, and it is exported because three things now count by
 * it: this package's own readers, the import plan's sentence
 * (`features/note-import/model/import-notes.ts`), and a plugin's report coming
 * back over the bridge (`apps/api`'s `kept`, `ADR-0163`). A new reason is a new
 * decision about what a loss can be, and it should have to be added in one place
 * rather than spelled out again in each of them.
 */
export const KEPT_REASONS: readonly KeptReason[] = [
  'html',
  'image',
  'dropped',
  'embedded',
  'packed',
  'database',
];

/** A file a reader produced, to be written beside the note (`ADR-0106`). */
export interface ImportAsset {
  /** Path the note's own links use, relative to the file it came from. */
  readonly path: string;
  /** The file's name, for the link's label and the extension it is saved under. */
  readonly name: string;
  /** What to write. */
  readonly bytes: Uint8Array;
}

/** A Markdown file, as an Org note. */
export interface ImportedMarkdown {
  /** The title, from `#+TITLE:`, the front matter, the first heading, or `''`. */
  readonly title: string;
  /** The body, in Org. */
  readonly body: string;
  /** What could not be read, in source order. */
  readonly kept: readonly KeptLine[];
  /**
   * Files the reader unpacked, which the pipeline copies like any other media.
   *
   * A reader that opens a container — an Evernote export today — produces files
   * that never existed on the user's disk, and they have to travel with the
   * plan: the note links them, the import writes them, and the link is rewritten
   * to the stored copy exactly as a folder's picture is.
   */
  readonly assets?: readonly ImportAsset[];
}

/** An ATX heading: one to six hashes, then its text. */
const ATX_HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/u;

/** A list item, with the indent that says how deep it is. */
const LIST_ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/u;

/** A task list item's own marker, which both formats spell differently by case. */
const TASK = /^\[([ xX])\]\s+(.*)$/u;

/** The line under a Setext heading: `===` for a level one, `---` for a level two. */
const SETEXT = /^\s*(=+|-+)\s*$/u;

/** A horizontal rule, which is not a Setext underline when it stands alone. */
const RULE = /^\s*(?:\*{3,}|-{3,}|_{3,})\s*$/u;

/** The fence that opens or closes a code block. */
const FENCE = /^\s*(?:```|~~~)\s*([^\s`~]*)/u;

/** A GFM table's rule row: dashes and colons between pipes. */
const TABLE_RULE = /^\s*\|?[\s:|-]*-[\s:|-]*\|?\s*$/u;

/** A line of a table. */
const TABLE_ROW = /^\s*\|.*\|\s*$/u;

/** The tag of an HTML element, opening or closing. */
const HTML_TAG = /<\/?[A-Za-z][^>]*>/u;

/** An image or a link, with its target and an optional `"title"`. */
const IMAGE = /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/gu;
const LINK = /\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/gu;

/** A footnote reference or definition. */
const FOOTNOTE_REFERENCE = /\[\^([^\]]+)\]/gu;
const FOOTNOTE_DEFINITION = /^\[\^([^\]]+)\]:\s*(.*)$/u;

/** A front-matter key and its value. */
const FRONT_MATTER_KEY = /^([A-Za-z_][\w-]*):\s*(.*)$/u;

/**
 * Drops the blank lines at either end of a list of lines, and nothing else.
 *
 * `String.trim()` would also take the indentation off an indented first line,
 * which is how Markdown writes a list inside a list.
 *
 * @param lines - The lines.
 * @returns The same lines, without leading or trailing blanks.
 */
const trimBlank = (lines: string[]): readonly string[] => {
  const trimmed = [...lines];
  while (trimmed.length > 0 && (trimmed[0] ?? '').trim() === '') {
    trimmed.shift();
  }
  while (trimmed.length > 0 && (trimmed[trimmed.length - 1] ?? '').trim() === '') {
    trimmed.pop();
  }
  return trimmed;
};

/**
 * Converts a line's inline markup.
 *
 * Code spans are lifted out first — their contents are not Markdown, and a
 * converter that turned `` `a_b_c` `` into `/a/b/c/` would be editing somebody's
 * example code. What is lifted is held behind a private-use character, which no
 * keyboard produces, so a placeholder cannot be mistaken for somebody's text.
 *
 * @param text - One line, without its block marker.
 * @param line - Its source line, for the report.
 * @param kept - Report being built.
 * @returns The line, in Org.
 */
const inline = (text: string, line: number, kept: KeptLine[]): string => {
  const codes: string[] = [];
  let out = text.replace(/`([^`]*)`/gu, (_match, body: string) => {
    codes.push(`~${body}~`);
    return `\uE000${codes.length - 1}\uE000`;
  });

  out = out.replace(IMAGE, (match, alt: string, src: string) => {
    kept.push({ line, reason: 'image', text: match });
    return `[[${src}][${alt.trim() === '' ? src : alt.trim()}]]`;
  });
  out = out.replace(LINK, (_match, label: string, url: string) =>
    `[[${url}][${label}]]`,
  );

  /*
   * Emphasis. Org's markers are the same characters as Markdown's with different
   * jobs, so the order matters twice over: `**bold**` must be read before
   * `*italic*`, and the `*bold*` it becomes must not be read as italic by the
   * rule that runs next — which is why bold is lifted out and put back.
   */
  const bolds: string[] = [];
  const liftBold = (_match: string, body: string): string => {
    bolds.push(`*${body}*`);
    return `\uE001${bolds.length - 1}\uE001`;
  };
  out = out
    .replace(/\*\*([^*]+)\*\*/gu, liftBold)
    .replace(/__([^_]+)__/gu, liftBold)
    .replace(/~~([^~]+)~~/gu, '+$1+')
    .replace(/(^|[\s(])\*([^*\s][^*]*)\*(?=[\s).,!?:;]|$)/gu, '$1/$2/')
    .replace(/(^|[\s(])_([^_\s][^_]*)_(?=[\s).,!?:;]|$)/gu, '$1/$2/')
    .replace(/\uE001(\d+)\uE001/gu, (_match, index: string) => bolds[Number(index)] ?? '');

  out = out.replace(FOOTNOTE_REFERENCE, '[fn:$1]');

  if (HTML_TAG.test(out)) {
    kept.push({ line, reason: 'html', text });
  }

  return out.replace(/\uE000(\d+)\uE000/gu, (_match, index: string) => codes[Number(index)] ?? '');
};

/**
 * Converts one Markdown note into an Org note.
 *
 * @param markdown - The file's text, as it was written.
 * @returns The title, the Org body, and what could not be read.
 */
export const markdownToOrg = (markdown: string): ImportedMarkdown => {
  const source = markdown.replace(/\r\n?/gu, '\n').split('\n');
  const kept: KeptLine[] = [];
  const out: string[] = [];
  /** The title the front matter named, if it named one. */
  let title: string | null = null;

  let index = 0;

  /* Front matter: keys become keywords, because they are metadata either way. */
  if (source[0]?.trim() === '---') {
    index = 1;
    while (index < source.length && source[index]?.trim() !== '---') {
      const line = source[index] ?? '';
      const key = FRONT_MATTER_KEY.exec(line);
      if (key !== null) {
        const name = (key[1] as string).toUpperCase();
        const value = (key[2] as string).trim();
        if (name === 'TITLE') {
          title = value === '' ? null : value;
        } else if (value !== '') {
          out.push(`#+${name}: ${value}`);
        }
      }
      index += 1;
    }
    // Skip the closing `---`, and the blank line a front matter block leaves.
    index += 1;
    if ((source[index] ?? '').trim() === '') {
      index += 1;
    }
    if (out.length > 0) {
      out.push('');
    }
  }

  /** Whether the previous output line is text a Setext underline would mark. */
  let canBeSetext = false;

  while (index < source.length) {
    const line = source[index] ?? '';
    const lineNumber = index;
    index += 1;

    const fence = FENCE.exec(line);
    if (fence !== null) {
      const language = (fence[1] ?? '').trim();
      out.push(language === '' ? '#+BEGIN_SRC' : `#+BEGIN_SRC ${language}`);
      while (index < source.length && FENCE.exec(source[index] ?? '') === null) {
        out.push(source[index] ?? '');
        index += 1;
      }
      // The closing fence, if the file had one.
      index += 1;
      out.push('#+END_SRC');
      canBeSetext = false;
      continue;
    }

    if (/^\s*>/u.test(line)) {
      const quote: string[] = [];
      while (index <= source.length && /^\s*>/u.test(source[index - 1] ?? '')) {
        quote.push(inline((source[index - 1] ?? '').replace(/^\s*>\s?/u, ''), index - 1, kept));
        index += 1;
      }
      out.push('#+BEGIN_QUOTE', ...quote, '#+END_QUOTE');
      canBeSetext = false;
      continue;
    }

    if (TABLE_ROW.test(line) && TABLE_RULE.test(source[index] ?? '')) {
      out.push(inline(line.trim(), lineNumber, kept));
      /*
       * Org writes a table's rule row with `+` where Markdown uses `|`, and
       * without the spaces the alignment markers came with.
       */
      const rule = (source[index] ?? '')
        .trim()
        .replace(/^\|/u, '')
        .replace(/\|$/u, '')
        .split('|')
        .map((cell) => cell.trim())
        .join('+');
      out.push(`|${rule}|`);
      index += 1;
      while (index < source.length && TABLE_ROW.test(source[index] ?? '')) {
        out.push(inline((source[index] ?? '').trim(), index, kept));
        index += 1;
      }
      canBeSetext = false;
      continue;
    }

    if (SETEXT.test(line) && canBeSetext) {
      const previous = out.pop() ?? '';
      const level = line.trim().startsWith('=') ? 1 : 2;
      out.push(`${'*'.repeat(level)} ${previous.replace(/^\s*/u, '')}`);
      canBeSetext = false;
      continue;
    }

    if (RULE.test(line)) {
      out.push('-----');
      canBeSetext = false;
      continue;
    }

    const heading = ATX_HEADING.exec(line);
    if (heading !== null) {
      const body = inline((heading[2] ?? '').trim(), lineNumber, kept);
      out.push(`${'*'.repeat((heading[1] ?? '#').length)} ${body}`);
      canBeSetext = false;
      continue;
    }

    const definition = FOOTNOTE_DEFINITION.exec(line);
    if (definition !== null) {
      out.push(`[fn:${definition[1]}] ${inline((definition[2] ?? '').trim(), lineNumber, kept)}`);
      canBeSetext = false;
      continue;
    }

    const item = LIST_ITEM.exec(line);
    if (item !== null) {
      const indent = item[1] ?? '';
      const marker = item[2] ?? '-';
      const bullet = /\d/u.test(marker) ? marker.replace(/\)$/u, '.') : '-';
      const task = TASK.exec(item[3] ?? '');
      const text =
        task === null
          ? inline(item[3] ?? '', lineNumber, kept)
          : `[${(task[1] ?? ' ').toUpperCase() === 'X' ? 'X' : ' '}] ${inline(task[2] ?? '', lineNumber, kept)}`;
      out.push(`${indent}${bullet} ${text}`.trimEnd());
      canBeSetext = false;
      continue;
    }

    const converted = line.trim() === '' ? '' : inline(line, lineNumber, kept);
    out.push(converted);
    // A Setext underline can only mark a plain line of text.
    canBeSetext = converted.trim() !== '' && !converted.startsWith('#+');
  }

  const converted = trimBlank(out.join('\n').replace(/\n{3,}/gu, '\n\n').split('\n')).join('\n');

  /*
   * A note's name is its `#+TITLE:` here, and in Markdown it is usually the
   * first level-one heading. Promoting it keeps the title in one place instead
   * of writing it twice — and only when nothing else named the note, so a file
   * whose first heading is a *section* keeps it as one.
   */
  const lines = converted.split('\n');
  const firstHeading = lines.findIndex((line) => line.trim() !== '');
  const promoted = title === null ? /^\* (\S.*)$/u.exec(lines[firstHeading] ?? '') : null;
  if (promoted !== null) {
    const rest = lines.slice(firstHeading + 1);
    /*
     * `rest.length > 0` first, and it is not decoration: `rest[0]` of an empty
     * array is `undefined`, which reads as blank, and `shift()` on an empty array
     * is a no-op — so a file whose whole content is one `# Heading` spun here
     * forever. Found while writing `ADR-0163`'s tests; the browser tab froze on
     * the import of a one-line Markdown file.
     */
    while (rest.length > 0 && (rest[0] ?? '').trim() === '') {
      rest.shift();
    }
    return { title: (promoted[1] as string).trim(), body: trimBlank(rest).join('\n'), kept };
  }

  return { title: title ?? '', body: converted, kept };
};
