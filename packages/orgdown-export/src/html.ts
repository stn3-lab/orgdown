import {
  blockPanelOf,
  documentBlocks,
  parseBareLink,
  footnotePattern,
  mediaKindOf,
  namedBlockNames,
  parseFootnoteDefinition,
  tableCells,
  tableRule,
  type ColumnAlignment,
  type DocumentBlock,
} from '@orgdown/orgdown-core';
import { escapeHtml } from './escape.ts';
import { captionedListHtml, sectionAnchors, tocHtml, tocRequestOf } from './toc.ts';

/**
 * Org Mode to HTML (`F-OI-001`).
 *
 * Deliberately a fragment renderer with no state: it turns text into text, so a
 * mistake here produces a wrong document, never a damaged workspace.
 *
 * Two rules matter more than coverage:
 *
 * 1. Every value is escaped before it reaches the output.
 * 2. Link targets are restricted to schemes we know are safe, because a
 *    `javascript:` URL in an Org file would otherwise become a script in an
 *    exported page.
 */

/** Where an attachment's file is for the document being written. */
interface InlineContext {
  /** Prefix a `file:` link's path with, e.g. `/share/token/asset`. */
  readonly base?: string | undefined;
  /**
   * Whether a file is part of what is being written at all.
   *
   * A page that publishes a note and an EPUB that packages one both need the
   * answer: a picture whose file is not there is a broken icon, and its name is
   * better. When this answers `false` the link is written as its label.
   */
  readonly includes?: ((path: string) => boolean) | undefined;
  /**
   * Schemes this document may link to; the page's own list by default.
   *
   * A published page may hand out `orgdown:` links, because the application is
   * what opens them; a book read on another device cannot, so it narrows the
   * list and those links are written as their text (`ADR-0086`).
   */
  readonly schemes?: readonly string[] | undefined;
}

/** The two asset answers a rendering pass needs, from its options. */
const contextOf = (options: OrgToHtmlOptions): InlineContext => ({
  base: options.assetBase,
  includes: options.includesAsset,
  schemes: options.linkSchemes,
});

/** Link schemes an export may emit. */
const SAFE_SCHEMES = ['http:', 'https:', 'mailto:', 'orgdown:'];

/*
 * Escaping and the section list live in their own modules, because the table of
 * contents is markup built from headings and both of them would otherwise need
 * this file while this file needs the table of contents. They are re-exported
 * here so everything that reached them through the renderer keeps working.
 */
export { escapeHtml } from './escape.ts';
export { sectionAnchors } from './toc.ts';

/**
 * Accepts a link target only when its scheme is known to be safe.
 * @param raw - Target from the source text.
 * @returns The target, or `null` when it must not become a link.
 */
export const safeUrl = (
  raw: string,
  schemes: readonly string[] = SAFE_SCHEMES,
): string | null => {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return null;
  }
  // Scheme-relative and relative targets carry no scheme to abuse.
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    return schemes.some((scheme) => trimmed.toLowerCase().startsWith(scheme)) ? trimmed : null;
  }
  return trimmed;
};


/**
 * Where an attachment is served, when the caller said.
 *
 * Only workspace paths qualify: an absolute path, a backslash or a `..` segment
 * is not this workspace's file, and a page that served one would be handing out
 * whatever the link named.
 *
 * @param target - The `file:` target as written.
 * @param base - Prefix the caller serves attachments under.
 * @returns The URL, or `null` when this is not an attachment we may serve.
 */
const assetUrl = (target: string, base: string | undefined): string | null => {
  if (base === undefined || !target.startsWith('file:')) {
    return null;
  }

  const path = target.slice('file:'.length);
  const segments = path.split('/');
  if (
    path === '' ||
    path.startsWith('/') ||
    path.includes('\\') ||
    segments.some((segment) => segment === '' || segment === '.' || segment === '..')
  ) {
    return null;
  }

  return `${base.replace(/\/$/u, '')}/${segments.map(encodeURIComponent).join('/')}`;
};

/**
 * Inline constructs, matched in one pass.
 *
 * A single pass is not a style preference. Replacing one construct and then
 * scanning again for the next lets generated markup be re-read: the `=` of
 * `<a href="…">` looks exactly like the start of an Org code span, and users
 * ended up with mangled tags. `replace` never rescans its own output, so one
 * pattern for every construct is what keeps the markup intact.
 */
const INLINE_PATTERN =
  /\[\[([^\]]+)\](?:\[([^\]]*)\])?\]|(\bhttps?:\/\/[^\s<>"'`]+)|\(\(([\p{L}\p{N}][\p{L}\p{N}._-]*)\)\)|(?<=^|\s)(#[\p{L}\p{N}_/-]+)|=([^=\n]+)=|~([^~\n]+)~|\[fn:([^\]\s:]*)(?::([^\]]*))?\]/gu;

/**
 * Footnotes collected while a document is rendered.
 *
 * Definitions are gathered before anything is rendered, because a reference
 * almost always comes first and a citation has to know its number when it is
 * written.
 */
interface FootnoteRegistry {
  /**
   * Records a definition.
   * @param label - Its label; empty for the inline form, which is numbered.
   * @param text - The text.
   * @returns The label the definition answers to from now on.
   */
  readonly define: (label: string, text: string) => string;
  /**
   * Looks up a reference.
   * @param label - Label cited.
   * @returns Its number and whether this is the first citation, or `null` when
   *   nothing defines it.
   */
  readonly cite: (label: string) => { readonly number: number; readonly first: boolean } | null;
  /**
   * Renders the list of footnotes that were defined.
   * @param renderText - Inline renderer for a definition's own text.
   * @returns An HTML section, or an empty string when there are none.
   */
  readonly render: (renderText: (text: string) => string) => string;
}

/** Creates a registry with no footnotes in it. */
const createFootnoteRegistry = (): FootnoteRegistry => {
  const order: { readonly label: string; readonly text: string }[] = [];
  const numbers = new Map<string, number>();
  const cited = new Set<string>();
  let anonymous = 0;

  return {
    define: (label, text) => {
      const canonical = label === '' ? `inline-${(anonymous += 1)}` : label;
      if (!numbers.has(canonical)) {
        numbers.set(canonical, order.length);
        order.push({ label: canonical, text });
      }
      return canonical;
    },
    cite: (label) => {
      const index = numbers.get(label);
      if (index === undefined) {
        return null;
      }
      const first = !cited.has(label);
      cited.add(label);
      return { number: index + 1, first };
    },
    render: (renderText) => {
      if (order.length === 0) {
        return '';
      }
      const items = order.map((entry, index) => {
        const text = entry.text === '' ? '' : renderText(entry.text);
        return `<li id="fn-${index + 1}">${text}</li>`;
      });
      return `<section class="footnotes">\n<ol>\n${items.join('\n')}\n</ol>\n</section>`;
    },
  };
};

/**
 * Renders inline markup.
 *
 * @param footnotes - The registry definitions were collected into.
 * @param inlineLabels - Footnote labels for this line, in order.
 * @param names - Names of the document's own named blocks.
 * @param context - What the inline renderer needs beyond the line: where an
 *   attachment's file is, whether it is being written at all, and which link
 *   schemes this document may use.
 * @returns HTML with inline constructs marked up.
 */
const createInlineRenderer =
  (
    footnotes: FootnoteRegistry,
    inlineLabels: readonly string[],
    names: ReadonlySet<string> = new Set(),
    context: InlineContext = {},
  ) =>
  (escaped: string): string => {
    /*
     * Inline definitions were registered before rendering, in the order they
     * appear on this line, so the renderer only has to consume them in the same
     * order and cite the label each one was given.
     */
    let nextInline = 0;

    return escaped.replace(
      INLINE_PATTERN,
      (
        match: string,
        target: string | undefined,
        label: string | undefined,
        bareUrl: string | undefined,
        blockName: string | undefined,
        tag: string | undefined,
        code: string | undefined,
        verbatim: string | undefined,
        footnoteLabel: string | undefined,
        footnoteText: string | undefined,
      ): string => {
        if (bareUrl !== undefined) {
          /*
           * A URL typed as itself (`ADR-0211`): Org draws it as a link too, and
           * the address is both the target and what a reader sees. It arrived
           * escaped, so the scheme is checked on the literal form — the same
           * reason the written form un-escapes first.
           */
          const written = bareUrl.replace(/&amp;/g, '&');
          const bare = parseBareLink(written);
          const href = bare === null ? null : safeUrl(bare.target, context.schemes);
          if (bare === null || href === null) {
            return match;
          }
          /*
           * This renderer replaces a match rather than walking tokens, so the
           * punctuation the link did not take has to be written back: it is the
           * tail of the match after the address (`ADR-0211`).
           */
          const rest = written.slice(bare.label.length);
          return `<a href="${escapeHtml(href)}" rel="noreferrer noopener">${escapeHtml(bare.label)}</a>${escapeHtml(rest)}`;
        }

        if (target !== undefined) {
          // The target arrived escaped, so a `&` in a query string has to go
          // back to its literal form for the scheme check, then be escaped
          // again.
          const rawTarget = target.replace(/&amp;/g, '&');
          /*
           * `[[name]]` is Org's own way of pointing at a `#+NAME:` block
           * (`ADR-0018`), and it is not a URL: checking it first is what keeps
           * a bare name from being exported as a relative link.
           */
          if (names.has(rawTarget.trim().toLowerCase())) {
            return `<a class="block-ref" href="#${escapeHtml(rawTarget.trim())}">${
              label ?? escapeHtml(rawTarget)
            }</a>`;
          }
          /*
           * An attachment comes first: `file:` is not a scheme a page may link
           * to, and a published note whose photographs were stripped to text
           * would be a different document from the one the user wrote.
           */
          const assetPath = rawTarget.slice('file:'.length);
          const asset = assetUrl(rawTarget, context.base);
          /*
           * A file that is not part of what is being written is written as its
           * name: an EPUB that packages the pictures it could read and pointed
           * at the ones it could not would ship a broken icon (`ADR-0086`).
           */
          const written =
            asset !== null && (context.includes === undefined || context.includes(assetPath));
          if (written) {
            const path = assetPath;
            const name = label ?? escapeHtml(path.slice(path.lastIndexOf('/') + 1));
            const kind = mediaKindOf(path);
            if (kind === 'image') {
              return `<img src="${escapeHtml(asset as string)}" alt="${escapeHtml(label ?? '')}" />`;
            }
            if (kind === 'audio' || kind === 'video') {
              return `<${kind} controls src="${escapeHtml(asset as string)}"></${kind}>`;
            }
            return `<a href="${escapeHtml(asset as string)}" rel="noreferrer noopener">${name}</a>`;
          }
          if (asset !== null) {
            const path = assetPath;
            return escapeHtml(label ?? path.slice(path.lastIndexOf('/') + 1));
          }

          const url = safeUrl(rawTarget, context.schemes);
          if (url === null) {
            return escapeHtml(rawTarget);
          }
          return `<a href="${escapeHtml(url)}" rel="noreferrer noopener">${label ?? target}</a>`;
        }
        if (blockName !== undefined) {
          /*
           * `((name))` is a reference to a named block (`ADR-0018`). The
           * exported document links to the element the name turns into an id
           * for, and an unresolved name stays the text the user wrote rather
           * than becoming a link that goes nowhere.
           */
          return names.has(blockName.toLowerCase())
            ? `<a class="block-ref" href="#${escapeHtml(blockName)}">${escapeHtml(blockName)}</a>`
            : `<span class="block-ref block-ref-unresolved">${escapeHtml(blockName)}</span>`;
        }
        if (tag !== undefined) {
          return `<span class="tag">${tag}</span>`;
        }
        if (code !== undefined) {
          return `<code>${code}</code>`;
        }
        if (verbatim !== undefined) {
          return `<code>${verbatim}</code>`;
        }
        if (footnoteLabel !== undefined || footnoteText !== undefined) {
          const cited =
            footnoteText === undefined
              ? footnotes.cite(footnoteLabel ?? '')
              : footnotes.cite(inlineLabels[nextInline++] ?? '');
          // A reference nothing defines stays as the user typed it: a link to
          // nowhere is worse than a footnote that is merely spelled out.
          if (cited === null) {
            return match;
          }
          const anchor = cited.first ? ` id="fnref-${cited.number}"` : '';
          return `<sup class="footnote-ref"><a href="#fn-${cited.number}"${anchor}>${cited.number}</a></sup>`;
        }
        return match;
      },
    );
  };

/**
 * Renders a table.
 *
 * @param rows - The table's rows, trimmed.
 * @param alignments - Column alignments from the rule, when there was one.
 * @param renderCell - Inline renderer for a cell.
 * @returns The table element.
 */
const tableHtml = (
  rows: readonly (readonly string[])[],
  alignments: readonly ColumnAlignment[],
  hasHeader: boolean,
  renderCell: (text: string) => string,
  caption: string | null = null,
  id: string | null = null,
): string => {
  const cell = (tag: 'th' | 'td', text: string, column: number): string => {
    const alignment = alignments[column];
    const attribute =
      alignment === undefined || alignment === 'default' ? '' : ` style="text-align: ${alignment}"`;
    return `<${tag}${attribute}>${renderCell(text)}</${tag}>`;
  };

  // Org decides headings with a rule, not with position: without one, every row
  // is a row of data.
  const header = hasHeader ? rows[0] : undefined;
  const body = hasHeader ? rows.slice(1) : rows;
  const head =
    header === undefined
      ? ''
      : `<thead>\n<tr>${header.map((text, column) => cell('th', text, column)).join('')}</tr>\n</thead>`;
  const rowsHtml = body
    .map((row) => `<tr>${row.map((text, column) => cell('td', text, column)).join('')}</tr>`)
    .join('\n');

  const captionHtml = caption === null ? '' : `<caption>${caption}</caption>\n`;
  // A named table is a block a reference can land on (`ADR-0018`).
  const idAttribute = id === null ? '' : ` id="${escapeHtml(id)}"`;
  return `<table${idAttribute}>\n${captionHtml}${head}${head === '' ? '' : '\n'}<tbody>\n${rowsHtml}\n</tbody>\n</table>`;
};

/** A list item carrying a checkbox, e.g. `- [X] done`. */
const CHECKBOX_ITEM = /^\s*(?:[-+*]|\d+[.)])\s+\[([ xX-])\]\s?(.*)$/;

/** Matches a list item of any kind. */
const LIST_ITEM = /^\s*(?:[-+*]|\d+[.)])\s+(.*)$/;

/** Matches a headline. */
const HEADLINE = /^(\*+)\s+(.*)$/;

/** How {@link orgToHtml} renders a fragment, when the plain rendering is not it. */
export interface OrgToHtmlOptions {
  /**
   * Levels to add to every headline; negative shifts them up.
   *
   * A section exported on its own is a document whose title takes level one, so
   * its headings have to move with it — otherwise a `***` inside a `**` section
   * arrives as an `<h3>` under an `<h1>` and skips a level.
   */
  readonly headingOffset?: number;
  /**
   * Where the page can find the workspace's own files (`F-OI-004` AC9).
   *
   * A published page is served by something that can read the workspace, so a
   * `file:` link can become a URL that works — but only if the caller says where
   * that is. Without it the link stays text, which is what an export to a
   * standalone file has to do: the file is on its way out of the workspace and
   * nothing on the other side can resolve it.
   */
  readonly assetBase?: string;
  /**
   * Whether an attachment's file is part of what is being written.
   *
   * A published page has the file behind a URL; a book packages the files it
   * can read and must not point at the ones it cannot (`ADR-0086`). Answering
   * `false` writes the link's label instead of a broken picture.
   */
  readonly includesAsset?: ((path: string) => boolean) | undefined;
  /**
   * Schemes this document may link to.
   *
   * The default is the page's list, which includes `orgdown:` because the
   * application opens it. A book read on another device narrows it (`ADR-0086`),
   * and a link it cannot follow is written as its label.
   */
  readonly linkSchemes?: readonly string[] | undefined;
  /**
   * Draws a code block's contents, when the caller can (`ADR-0064`).
   *
   * The engine lives in `@orgdown/orgdown-code` — the same one the editor and
   * the reading surface use — and it is passed in rather than imported because
   * this package renders documents for hosts that have no editor at all: the
   * bridge's share pages, the command line. A caller that has prepared the
   * languages passes `codeHtml`; a caller that has not gets the characters,
   * escaped, which is what a code block was before anything coloured it.
   *
   * @param argument - Everything after `#+BEGIN_SRC`.
   * @param code - The block's contents, as written.
   * @returns HTML for the contents.
   */
  readonly highlight?: ((argument: string, code: string) => string) | undefined;
}

/**
 * Renders a checkbox as a disabled input.
 *
 * The attributes are written the long way (`disabled="disabled"`) because a
 * boolean attribute with no value is valid HTML and **not** valid XML — and this
 * renderer's output is also the body of an EPUB chapter, which is XML
 * (`ADR-0086`). One renderer, two readers, no post-processing step that has to
 * remember which attributes those are.
 *
 * @param state - The character inside the brackets.
 * @returns The input element.
 */
const checkboxHtml = (state: string): string => {
  const checked = state.toLowerCase() === 'x' ? ' checked="checked"' : '';
  const indeterminate = state === '-' ? ' data-partial="true"' : '';
  return `<input type="checkbox" disabled="disabled"${checked}${indeterminate} />`;
};

/**
 * Renders an Org fragment as HTML.
 *
 * Structure is per line, which is what Org requires anyway: headlines, lists
 * and blocks are all decided at the start of a line. Constructs that are not
 * understood fall through as paragraphs, so their text survives (`F-OE-003`
 * AC10).
 *
 * @param text - Org text.
 * @param options - How much to shift headlines by.
 * @returns An HTML fragment.
 */
export const orgToHtml = (text: string, options: OrgToHtmlOptions = {}): string => {
  const headingOffset = options.headingOffset ?? 0;
  const lines = text.split('\n');
  const out: string[] = [];
  let listTag: 'ul' | 'ol' | null = null;
  let paragraph: string[] = [];
  /** A caption waiting for the block it belongs to. */
  let caption: string | null = null;
  /**
   * Name from a `#+NAME:` waiting for the element it names (`ADR-0018`).
   *
   * Carried like a caption is: the keyword says what the block under it is
   * called, and only the element can carry the id.
   */
  let pendingName: string | null = null;
  /** Every block name this document declares, lower-cased (`ADR-0018`). */
  const blockNames = namedBlockNames(text);
  /**
   * Where each section is written, by anchor (`ADR-0018`, `ADR-0118`).
   *
   * A heading's anchor is derived from its title, and the document's own
   * references are written in the same namespace (`#+NAME:` shares it, so a
   * written name wins over a derived one). An id here is what makes a link to a
   * section work in an exported document — a published page, an EPUB chapter —
   * the way `?section=…` works inside the application.
   */
  const anchorsByLine = new Map(
    sectionAnchors(text).map((heading) => [heading.line, heading.anchor]),
  );
  const footnotes = createFootnoteRegistry();
  /** Lines that belong to a footnote definition rather than to the body. */
  const consumed = new Set<number>();
  /** Inline definitions on a line, in the order they appear on it. */
  const inlineLabels = new Map<number, readonly string[]>();

  /*
   * Definitions are read before anything is rendered. A reference almost always
   * comes first — that is what a footnote is — and a citation has to know its
   * number at the moment it is written.
   */
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] as string;
    const definition = parseFootnoteDefinition(line);

    if (definition !== null) {
      // The text may start on the next line, and continues until a blank one:
      // that is how a long footnote is written in Org.
      const continued: string[] = [];
      let next = index + 1;
      while (next < lines.length) {
        const candidate = lines[next] as string;
        // A blank line ends the footnote, and so does the next definition:
        // adjacent definitions are how people write a run of short notes.
        if (candidate.trim() === '' || parseFootnoteDefinition(candidate) !== null) {
          break;
        }
        continued.push(candidate.trim());
        consumed.add(next);
        next += 1;
      }
      footnotes.define(definition.label, [definition.text, ...continued].join(' ').trim());
      consumed.add(index);
      index = next - 1;
      continue;
    }

    const labels: string[] = [];
    for (const match of line.matchAll(footnotePattern())) {
      if (match[2] !== undefined) {
        labels.push(footnotes.define(match[1] ?? '', match[2].trim()));
      }
    }
    if (labels.length > 0) {
      inlineLabels.set(index, labels);
    }
  }

  const closeList = () => {
    if (listTag !== null) {
      out.push(`</${listTag}>`);
      listTag = null;
    }
  };

  /**
   * Takes the name waiting for an element, if there is one.
   *
   * Consumed rather than read, so a name is attached to one element and a name
   * with an element that ignores it does not leak onto the next paragraph.
   *
   * @returns The name, or `null`.
   */
  const takePendingName = (): string | null => {
    const name = pendingName;
    pendingName = null;
    return name;
  };

  const flushParagraph = () => {
    if (paragraph.length > 0) {
      /*
       * A `#+NAME:` above a paragraph names that paragraph, so the exported
       * document can be linked into — `ADR-0018` in a file somebody else
       * reads.
       */
      const id = takePendingName();
      out.push(`<p${id === null ? '' : ` id="${escapeHtml(id)}"`}>${paragraph.join('<br />')}</p>`);
      paragraph = [];
    }
  };

  /**
   * Renders a drawer.
   *
   * A drawer other than `:PROPERTIES:` holds the user's own text — a logbook, a
   * note to self — so its lines are rendered rather than dropped; the markers
   * are not, because they are Org's punctuation and not the writing. An
   * unclosed drawer runs to the end of the file, which is what Org reads.
   *
   * @param start - Line the drawer opens on.
   * @param end - Line `:END:` sits on, or the last line when there is none.
   * @param name - Name as written.
   */
  const renderDrawer = (start: number, end: number | null, name: string) => {
    const label = name.toUpperCase();
    if (label === 'PROPERTIES') {
      // Metadata: the drawer is skipped whole, and its lines never rendered.
      return;
    }

    flushParagraph();
    closeList();
    // Inline markup only: a `*` inside a drawer is not a headline, and Org says
    // so too.
    const inline = createInlineRenderer(footnotes, [], blockNames, contextOf(options));
    const body = lines
      .slice(start + 1, end ?? lines.length)
      .map((line) => inline(escapeHtml(line)))
      .filter((line) => line.trim() !== '');
    out.push(
      `<section class="drawer"><p class="drawer-name">${escapeHtml(label)}</p>${
        body.length === 0 ? '' : `<p>${body.join('<br />')}</p>`
      }</section>`,
    );
  };

  const openListItem = (tag: 'ul' | 'ol', content: string) => {
    if (listTag !== tag) {
      closeList();
      out.push(`<${tag}>`);
      listTag = tag;
    }
    out.push(`<li>${content}</li>`);
  };

  /**
   * Renders one line of prose: its text, a headline, a list item, a rule, or one
   * of the file keywords that carries meaning for the element below it.
   *
   * Called for the lines of a paragraph block, which is why it has no opinion
   * about where a paragraph ends — that is `documentBlocks`' answer (`ADR-0063`).
   *
   * @param index - Zero-based line to render.
   */
  const renderLine = (index: number): void => {
    const line = lines[index] as string;
    // Footnote definitions are rendered as footnotes, not as body text.
    if (consumed.has(index)) {
      return;
    }
    const inline = createInlineRenderer(footnotes, inlineLabels.get(index) ?? [], blockNames, contextOf(options));

    /*
     * A caption belongs to the block under it. It is carried rather than
     * emitted where it stands so a table can take it as its own `<caption>`,
     * which is what a reader of the exported document needs.
     */
    const captionLine = /^#\+CAPTION:\s*(.*)$/i.exec(line.trim());
    if (captionLine !== null) {
      caption = (captionLine[1] as string).trim();
      return;
    }


    /*
     * A `#+NAME:` names the element under it (`ADR-0018`), so it is read before
     * the metadata rule below would drop it with every other file keyword. It
     * comes after the source-block handling above for the same reason: inside a
     * block it is code, and code is not a name.
     */
    const nameLine = /^#\+NAME:\s*(.*)$/i.exec(line.trim());
    if (nameLine !== null) {
      // Whatever was being written above ends here: a name belongs to what
      // follows it, and flushing first keeps it off the wrong element.
      flushParagraph();
      closeList();
      pendingName = (nameLine[1] as string).trim();
      return;
    }

    /*
     * Other file keywords are metadata — including `#+ATTR_HTML:`, which is
     * deliberately not honoured: attributes written in a note are text the user
     * may not have written, and this renderer's promise is that text becomes
     * text.
     */
    /*
     * `#+TOC:` is the one file keyword that asks for content, so it is answered
     * before the metadata rule drops it (`ADR-0155`). The list names the
     * document's own sections by the ids the renderer gives them, so every row
     * lands somewhere (`ADR-0118`) — and the two other lists Org knows
     * (`tables`, `listings`) name the captioned elements the same way
     * (`ADR-0198`).
     */
    const toc = tocRequestOf(line);
    if (toc !== null) {
      flushParagraph();
      closeList();
      const list =
        toc.kind === 'headlines' ? tocHtml(text, toc.depth) : captionedListHtml(text, toc.kind);
      if (list !== '') {
        out.push(list);
      }
      return;
    }

    /*
     * `#+INCLUDE:` is a keyword that means **content** (`F-OE-006` US5,
     * `ADR-0168`): a document on its way here has had every one of them
     * expanded, so a line that is still one is an include that could not be
     * resolved. Dropping it with the other metadata would leave a published
     * page missing a paragraph with nothing saying so, so it is drawn as what it
     * is — the author's own line, escaped.
     */
    if (/^#\+INCLUDE:/iu.test(line.trim())) {
      flushParagraph();
      closeList();
      out.push(`<p class="include-missing">${escapeHtml(line.trim())}</p>`);
      return;
    }

    if (/^#\+/i.test(line)) {
      return;
    }

    // A caption with no table under it still says something, so it is written
    // out rather than dropped.
    if (caption !== null && tableCells(line) === null) {
      flushParagraph();
      out.push(`<p class="caption">${inline(escapeHtml(caption))}</p>`);
      caption = null;
    }

    const headline = HEADLINE.exec(line);
    if (headline !== null) {
      flushParagraph();
      closeList();
      const level = Math.min(6, Math.max(1, headline[1].length + headingOffset));
      /*
       * The section's own address, so a link to it works outside the
       * application too (`ADR-0118`). Omitted when the document has already
       * spent that name on a block: an id nobody can land on is worse than no
       * id, and a written name wins over a derived one (`ADR-0018`).
       */
      const anchor = anchorsByLine.get(index);
      const id = anchor === undefined ? '' : ` id="${escapeHtml(anchor)}"`;
      out.push(`<h${level}${id}>${inline(escapeHtml(headline[2]))}</h${level}>`);
      return;
    }

    if (/^\s*-{5,}\s*$/.test(line)) {
      flushParagraph();
      closeList();
      out.push('<hr />');
      return;
    }

    if (line.trim() === '') {
      flushParagraph();
      closeList();
      return;
    }

    const checkbox = CHECKBOX_ITEM.exec(line);
    if (checkbox !== null) {
      flushParagraph();
      openListItem('ul', `${checkboxHtml(checkbox[1])} ${inline(escapeHtml(checkbox[2]))}`);
      return;
    }

    const item = LIST_ITEM.exec(line);
    if (item !== null) {
      flushParagraph();
      openListItem(/^\s*\d/.test(line) ? 'ol' : 'ul', inline(escapeHtml(item[1])));
      return;
    }

    closeList();
    paragraph.push(inline(escapeHtml(line)));
  }


  /**
   * Renders a table.
   *
   * The rows, the alignments and which row is the header come from core, the
   * same reading the editor and the note page use — a table cannot change shape
   * when it is exported either (`ADR-0063`).
   *
   * @param block - The table block.
   */
  const renderTable = (block: Extract<DocumentBlock, { readonly kind: 'table' }>): void => {
    flushParagraph();
    closeList();
    const inline = createInlineRenderer(
      footnotes,
      inlineLabels.get(block.start) ?? [],
      blockNames,
      contextOf(options),
    );
    const rows: (readonly string[])[] = [];
    let alignments: readonly ColumnAlignment[] = [];
    let hasHeader = false;

    for (let cursor = block.start; cursor <= block.end; cursor += 1) {
      // A footnote definition is not a row, even if it is written beside one.
      if (consumed.has(cursor)) {
        continue;
      }
      const candidate = lines[cursor] as string;
      const rule = tableRule(candidate);
      if (rule !== null) {
        alignments = rule;
        // The rule directly under the first row is what makes it a heading.
        hasHeader ||= rows.length === 1;
        continue;
      }
      const cells = tableCells(candidate);
      if (cells !== null) {
        rows.push(cells);
      }
    }

    if (rows.length > 0) {
      out.push(
        tableHtml(
          rows,
          alignments,
          hasHeader,
          (text) => inline(escapeHtml(text)),
          caption === null ? null : inline(escapeHtml(caption)),
          takePendingName(),
        ),
      );
      caption = null;
    }
  };

  /**
   * Renders a delimited block.
   *
   * What it is drawn as comes from `blockPanelOf` — the same function the editor
   * and the reading surface ask — so `EXAMPLE` and `EXPORT` are code here as
   * well, and a `VERSE` is a quotation. A block whose name none of them knows is
   * still the user's text, and is rendered line by line rather than dropped.
   *
   * @param block - The block.
   */
  const renderBlock = (block: Extract<DocumentBlock, { readonly kind: 'block' }>): void => {
    flushParagraph();
    closeList();
    const last = block.closed ? block.end - 1 : block.end;
    const content = lines.slice(block.start + 1, last + 1);
    const panel = blockPanelOf(block.name);
    const id = takePendingName();
    const idAttribute = id === null ? '' : ` id="${escapeHtml(id)}"`;

    if (panel === 'code') {
      /*
       * Verbatim: escaped, never rendered — this is the text as written. The
       * caller may know how to colour it (`ADR-0064`), and a caller that does
       * not still gets a correct document.
       */
      const body = content.join('\n');
      const drawn = options.highlight?.(block.argument, body) ?? escapeHtml(body);
      out.push(`<pre${idAttribute}><code>${drawn}</code></pre>`);
      return;
    }
    if (panel === 'quote') {
      const inline = createInlineRenderer(footnotes, [], blockNames, contextOf(options));
      out.push(
        `<blockquote${idAttribute}>${content.map((line) => inline(escapeHtml(line))).join('\n')}</blockquote>`,
      );
      return;
    }
    for (let index = block.start + 1; index <= last; index += 1) {
      renderLine(index);
    }
  };

  /*
   * The document, grouped once, by core — the same grouping the editor draws
   * blocks with and the reading surface renders from (`ADR-0046`, `ADR-0063`).
   * What this renderer adds on top is what a *page* needs and a document does
   * not: footnotes with back-links, captions, `#+NAME:` ids, and a section
   * element for a drawer.
   */
  for (const block of documentBlocks(text)) {
    if (block.kind === 'blank') {
      flushParagraph();
      closeList();
      continue;
    }
    if (block.kind === 'drawer') {
      renderDrawer(block.start, block.closed ? block.end : null, block.name);
      continue;
    }
    if (block.kind === 'table') {
      renderTable(block);
      continue;
    }
    if (block.kind === 'block') {
      renderBlock(block);
      continue;
    }
    for (let index = block.start; index <= block.end; index += 1) {
      renderLine(index);
    }
  }

  flushParagraph();
  closeList();
  if (caption !== null) {
    out.push(`<p class="caption">${escapeHtml(caption)}</p>`);
  }

  const notes = footnotes.render((definition) =>
    createInlineRenderer(footnotes, [], blockNames, contextOf(options))(escapeHtml(definition)),
  );
  if (notes !== '') {
    out.push(notes);
  }

  return out.join('\n');
};
