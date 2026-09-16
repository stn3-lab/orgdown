/**
 * Org Mode to Word (`F-DP-006` US-DP-006.3).
 *
 * The format people are asked for when a note has to become a document somebody
 * else can edit: a `.docx` is a zip of XML parts, so this renderer writes
 * WordprocessingML and {@link zipEntries} packs it.
 *
 * What it carries, and what it does not:
 *
 * * headings (as Word's own `Heading 1`–`Heading 6`, so the outline pane works),
 *   paragraphs, bullet and numbered lists (as real Word lists), quotes, source
 *   blocks in a monospace style, tables with a header row, horizontal rules;
 * * inline `*bold*`, `/italic/`, `_underline_`, `+strike+`, `=code=` and
 *   `~verbatim~`, and `[[http…][label]]` as a real hyperlink;
 * * pictures whose link points at an attachment the caller can read, when the
 *   file is PNG or JPEG — the two formats Word opens as pictures without a
 *   converter. Anything else stays the text it is written as, because a broken
 *   picture icon is worse than a name;
 * * and not drawer contents (`:PROPERTIES:` is metadata about the document, not
 *   prose in it) and not link targets Word cannot open (`file:`, a relative
 *   path, `orgdown:`), which stay as their label.
 *
 * Two rules come from the HTML renderer and are not re-decided here: every
 * value is escaped before it reaches the XML, and a link target is restricted to
 * schemes that are safe to hand to a reader.
 */

import {
  codeSpanContents,
  documentBlocks,
  mediaKindOf,
  namedBlocks,
  parseBareLink,
  parseInlineLink,
  tableCells,
  tableRule,
  tokenizeOrgLine,
  type ColumnAlignment,
  type DocumentBlock,
} from '@orgdown/orgdown-core';
import type { ExportAsset, ExportAssetLoader } from './assets.ts';
import type { ExportDocument } from './document-body.ts';
import {
  captionedElements,
  captionedListTitle,
  captionedRowText,
  sectionAnchors,
  tocEntries,
  tocRequestOf,
  type CaptionedKind,
  type TocRequest,
} from './toc.ts';
import { zipEntries, type ZipEntry } from './zip.ts';

export interface DocxOptions {
  /** Levels to add to every headline; see `ExportDocument.headingOffset`. */
  readonly headingOffset?: number;
  /**
   * Reads an attachment by the path a link carries.
   *
   * Omitted — the command line, a test, a workspace that cannot read bytes —
   * pictures stay as their label, and the document is still a document.
   */
  readonly loadAsset?: ExportAssetLoader | undefined;
}

/** Link schemes a Word document may carry; anything else stays text. */
const SAFE_SCHEMES = ['http:', 'https:', 'mailto:'];

/** Widest a picture is drawn, in EMUs (6 inches); Word scales the rest. */
const MAX_PICTURE_EMU = 5_486_400;

/**
 * A Word bookmark name for one of this application's anchors.
 *
 * Word's own rule is narrower than ours: a name starts with a letter or an
 * underscore and may hold letters, digits and underscores only — so a heading
 * called `周报 2026-09` (an anchor with a dash and a space) needs a name Word
 * accepts, and two headings that reduce to the same name need to stay apart.
 *
 * The mangling is deterministic and the caller keeps the set of names it has
 * used, so the same document always produces the same bookmarks (`ADR-0085`).
 *
 * @param anchor - The anchor this application would give the heading.
 * @param used - Names already taken in this document; extended in place.
 * @returns A name Word accepts, unique within the document.
 */
const bookmarkName = (anchor: string, used: Set<string>): string => {
  const base = `_${anchor.replace(/[^\p{L}\p{N}_]+/gu, '_')}`.slice(0, 36);
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  let suffix = 2;
  while (used.has(`${base}_${String(suffix)}`)) {
    suffix += 1;
  }
  const unique = `${base}_${String(suffix)}`;
  used.add(unique);
  return unique;
};

/** A picture the document embeds. */
interface Picture {
  readonly relationship: number;
  readonly path: string;
  readonly bytes: Uint8Array;
  readonly contentType: string;
  readonly width: number;
  readonly height: number;
  readonly label: string;
}

/** Runs and paragraphs are built as XML text; these are the two escapes. */
const escapeXml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    /*
     * Control characters are not valid XML at all, and a pasted one would make
     * the whole document unopenable. They are removed by code point rather than
     * by pattern: a regular expression for them is one the linter refuses, and
     * rightly — it is the kind of pattern that hides in a codebase.
     */
    .replace(/[\s\S]/gu, (character) => {
      const code = character.codePointAt(0) ?? 0;
      const forbidden =
        (code <= 0x08) ||
        code === 0x0b ||
        code === 0x0c ||
        (code >= 0x0e && code <= 0x1f);
      return forbidden ? '' : character;
    });

/** One piece of a line, with the formatting Word needs. */
interface Run {
  readonly text: string;
  readonly bold?: boolean;
  readonly italic?: boolean;
  readonly underline?: boolean;
  readonly strike?: boolean;
  readonly mono?: boolean;
  /** Hyperlink relationship id, when this run is a link. */
  readonly link?: number;
  /**
   * A bookmark name inside this document, when the run is a link *within* it
   * (`ADR-0118`, `ADR-0155`).
   *
   * The other half of a bookmark: a heading is addressable, and a contents list
   * points at it by name rather than at a relationship Word would have to fetch.
   */
  readonly anchor?: string;
}

/** A place inside the document a link can land on. */
interface Bookmark {
  /** Word's own identifier, unique within the part. */
  readonly id: number;
  /** The name a `w:hyperlink w:anchor` refers to. */
  readonly name: string;
}

/** A paragraph, or a picture standing on its own. */
type Block =
  | {
      readonly kind: 'paragraph';
      readonly style?: string;
      readonly runs: readonly Run[];
      readonly level?: number;
      readonly list?: 'bullet' | 'number';
      /** Cells of a table row, when this paragraph is inside one. */
      readonly cells?: readonly (readonly Run[])[];
      readonly header?: boolean;
      readonly widths?: readonly (number | null)[];
      /** The place in the document this paragraph is, when it is a heading. */
      readonly bookmark?: Bookmark;
    }
  | { readonly kind: 'rule' }
  | { readonly kind: 'picture'; readonly picture: Picture };

/** The size of a PNG or JPEG, from its own header. */
const pictureSize = (
  bytes: Uint8Array,
  contentType: string,
): { readonly width: number; readonly height: number } | null => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  if (contentType === 'image/png' && bytes.length >= 24) {
    // IHDR is the first chunk, so its width and height sit at a fixed offset.
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }

  if (contentType === 'image/jpeg') {
    /*
     * A JPEG is a sequence of segments; the frame header (SOF0–SOF2) is the one
     * that carries the size, and everything before it has to be walked.
     */
    let at = 2;
    while (at + 9 < bytes.length) {
      if (bytes[at] !== 0xff) {
        at += 1;
        continue;
      }
      const marker = bytes[at + 1] as number;
      const length = view.getUint16(at + 2);
      if (marker >= 0xc0 && marker <= 0xc2) {
        return { width: view.getUint16(at + 7), height: view.getUint16(at + 5) };
      }
      at += 2 + length;
    }
  }

  return null;
};

/** How a paragraph is drawn besides its runs. */
interface ParagraphOptions {
  readonly style?: string | undefined;
  readonly level?: number | undefined;
  readonly list?: 'bullet' | 'number' | undefined;
  readonly indented?: boolean | undefined;
  readonly align?: ColumnAlignment | null | undefined;
  /**
   * The place inside the document this paragraph *is*, when it is a heading
   * (`ADR-0118`).
   *
   * Word's navigation pane reads the heading styles, but a heading with no
   * bookmark is a place nothing can point at: a contents list, a cross-reference
   * or a link from anywhere else in the file has no name to name.
   */
  readonly bookmark?: Bookmark | undefined;
}

/** One paragraph of runs, as WordprocessingML. */
const paragraphXml = (
  runs: readonly Run[],
  options: ParagraphOptions = {},
): string => {
  const properties: string[] = [];
  if (options.style !== undefined) {
    properties.push(`<w:pStyle w:val="${options.style}"/>`);
  }
  if (options.align === 'center' || options.align === 'right') {
    properties.push(`<w:jc w:val="${options.align}"/>`);
  }
  if (options.list !== undefined) {
    properties.push(
      `<w:numPr><w:ilvl w:val="${options.level ?? 0}"/><w:numId w:val="${
        options.list === 'bullet' ? 1 : 2
      }"/></w:numPr>`,
    );
  } else if (options.indented === true) {
    properties.push('<w:ind w:left="720"/>');
  }

  const start =
    options.bookmark === undefined
      ? ''
      : `<w:bookmarkStart w:id="${options.bookmark.id}" w:name="${escapeXml(options.bookmark.name)}"/>`;
  const end = options.bookmark === undefined ? '' : `<w:bookmarkEnd w:id="${options.bookmark.id}"/>`;

  return `<w:p>${properties.length === 0 ? '' : `<w:pPr>${properties.join('')}</w:pPr>`}${start}${runsXml(runs)}${end}</w:p>`;
};

/** Runs, as WordprocessingML. */
const runsXml = (runs: readonly Run[]): string => {
  const text = (run: Run): string => {
    const formatting: string[] = [];
    if (run.bold === true) {
      formatting.push('<w:b/>');
    }
    if (run.italic === true) {
      formatting.push('<w:i/>');
    }
    if (run.underline === true) {
      formatting.push('<w:u w:val="single"/>');
    }
    if (run.strike === true) {
      formatting.push('<w:strike/>');
    }
    if (run.mono === true) {
      formatting.push('<w:rStyle w:val="Mono"/>');
    }
    const properties = formatting.length === 0 ? '' : `<w:rPr>${formatting.join('')}</w:rPr>`;
    // `xml:space` keeps the spaces Word would otherwise trim from a run.
    return `<w:r>${properties}<w:t xml:space="preserve">${escapeXml(run.text)}</w:t></w:r>`;
  };

  return runs
    .map((run) => {
      if (run.link === undefined && run.anchor === undefined) {
        return text(run);
      }
      const { link, anchor, ...plain } = run;
      /*
       * A relationship is a file somewhere else; an anchor is a bookmark inside
       * this one. Word needs both spellings, and a document that could only link
       * outward has no table of contents (`ADR-0155`).
       */
      return link !== undefined
        ? `<w:hyperlink r:id="rId${link}">${text(plain)}</w:hyperlink>`
        : `<w:hyperlink w:anchor="${escapeXml(anchor ?? '')}">${text(plain)}</w:hyperlink>`;
    })
    .join('');
};

/** A picture, as an inline drawing. */
const pictureXml = (picture: Picture): string => {
  const scale = Math.min(1, MAX_PICTURE_EMU / (picture.width * 9525));
  const cx = Math.max(1, Math.round(picture.width * 9525 * scale));
  const cy = Math.max(1, Math.round(picture.height * 9525 * scale));

  return (
    '<w:p><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">' +
    `<wp:extent cx="${cx}" cy="${cy}"/>` +
    `<wp:docPr id="${picture.relationship}" name="${escapeXml(picture.label)}" descr="${escapeXml(picture.label)}"/>` +
    '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">' +
    '<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
    '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
    `<pic:nvPicPr><pic:cNvPr id="${picture.relationship}" name="${escapeXml(picture.label)}"/><pic:cNvPicPr/></pic:nvPicPr>` +
    `<pic:blipFill><a:blip r:embed="rId${picture.relationship}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
    `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>` +
    '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>' +
    '</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>'
  );
};

/** A table row, as WordprocessingML. */
const rowXml = (
  cells: readonly (readonly Run[])[],
  header: boolean,
  alignments: readonly ColumnAlignment[] | null,
  /** The place this row is, when it is the first row of a named table. */
  bookmark?: Bookmark | undefined,
): string =>
  `<w:tr>${cells
    .map(
      (cell, column) =>
        `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr>${paragraphXml(
          header ? cell.map((run) => ({ ...run, bold: true })) : cell,
          {
            style: 'TableText',
            align: (alignments?.[column] ?? null) as ColumnAlignment | null,
            // The bookmark rides on the table's first cell: a reader sent to a
            // table lands inside it, and a paragraph mark is the shape this
            // exporter already writes for headings (`ADR-0118`, `ADR-0200`).
            ...(column === 0 && bookmark !== undefined ? { bookmark } : {}),
          },
        )}</w:tc>`,
    )
    .join('')}</w:tr>`;

/** A table, as WordprocessingML. */
const tableXml = (
  rows: readonly (readonly (readonly Run[])[])[],
  alignments: readonly ColumnAlignment[] | null,
  bookmark?: Bookmark | undefined,
): string => {
  const borders = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
    .map((side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="B0B0B0"/>`)
    .join('');

  return (
    `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>${borders}</w:tblBorders></w:tblPr>` +
    rows
      .map((cells, index) => rowXml(cells, index === 0, alignments, index === 0 ? bookmark : undefined))
      .join('') +
    '</w:tbl>'
  );
};

/**
 * A contents list, as Word paragraphs.
 *
 * Each row is an internal hyperlink to the bookmark its heading carries — the
 * reason every heading gets one — and a section written inside a section is
 * indented one step, which is the same nesting rule the outline pane and the
 * book's navigation use (`ADR-0069`).
 *
 * A heading that has no bookmark is left out rather than rendered as a row that
 * goes nowhere, which is the rule every other renderer follows (`ADR-0118`).
 *
 * @param body - The document's Org text.
 * @param request - What the `#+TOC:` line asked for.
 * @param bookmarks - The bookmark each heading carries, by its line.
 * @returns The paragraphs, or `[]` when there is nothing to list.
 */
const tocBlocks = (
  body: string,
  request: TocRequest,
  bookmarks: ReadonlyMap<number, Bookmark>,
): readonly string[] => {
  if (request.kind !== 'headlines') {
    return captionedBlocks(body, request.kind, bookmarks);
  }

  const entries = tocEntries(body, request.depth);
  if (entries.length === 0) {
    return [];
  }

  const rows: string[] = [paragraphXml([{ text: '目录' }], { style: 'Heading2' })];
  for (const entry of entries) {
    const bookmark = bookmarks.get(entry.line);
    if (bookmark === undefined) {
      continue;
    }
    rows.push(
      paragraphXml([{ text: entry.title, anchor: bookmark.name }], {
        indented: entry.level > 1,
      }),
    );
  }
  return rows;
};

/**
 * A list of the document's captioned tables or source blocks, as Word
 * paragraphs (`ADR-0198`).
 *
 * A row links to the element's own bookmark when the element has a name, which
 * is the same rule the other three backends follow: an element that carries no
 * address is listed without a link rather than as a row that goes nowhere
 * (`ADR-0118`, `ADR-0200`). Org numbers its captions in the body as well; this
 * application leaves the body as the author wrote it and carries the number in
 * the list.
 *
 * @param body - The document's Org text.
 * @param kind - Which of the two lists.
 * @param bookmarks - The bookmark each addressable element carries, by line.
 * @returns The paragraphs, or `[]` when nothing is captioned that way.
 */
const captionedBlocks = (
  body: string,
  kind: CaptionedKind,
  bookmarks: ReadonlyMap<number, Bookmark>,
): readonly string[] => {
  const elements = captionedElements(body).filter((element) => element.kind === kind);
  if (elements.length === 0) {
    return [];
  }
  return [
    paragraphXml([{ text: captionedListTitle(kind) }], { style: 'Heading2' }),
    ...elements.map((element) => {
      const bookmark = bookmarks.get(element.line);
      return paragraphXml([{ text: captionedRowText(element), ...(bookmark === undefined ? {} : { anchor: bookmark.name }) }]);
    }),
  ];
};

/**
 * Renders a document as a Word file.
 *
 * @param doc - The document.
 * @param options - Assets, heading offset and the file's own date.
 * @returns The `.docx` bytes.
 */
export const exportToDocx = async (
  doc: ExportDocument,
  options: DocxOptions = {},
): Promise<Uint8Array> => {
  const offset = options.headingOffset ?? doc.headingOffset;
  const lines = doc.body.split('\n');
  const blocks: string[] = [];
  const pictures: Picture[] = [];
  /** Hyperlink targets, by relationship number. */
  const links = new Map<number, string>();
  /** Attachments already read, so the same picture twice is read once. */
  const assets = new Map<string, ExportAsset | null>();
  let nextLink = 10;
  let nextMedia = 20;
  /**
   * The bookmark each addressable element carries, by the line it starts on.
   *
   * Every heading gets one, not only the ones a contents list names: a place
   * that nothing can point at is a heading Word's outline shows and its
   * cross-references cannot reach (`ADR-0118`).
   *
   * So does every **named block** (`ADR-0018`), for the same reason and with the
   * same consequence: `((名字))` and the two `#+TOC:` lists of tables and
   * listings name elements rather than sections, and a row that arrives in Word
   * as plain text is a promise the other three backends keep and this one did
   * not (`ADR-0198` named that gap; `ADR-0200` closes it).
   *
   * Names are assigned in document order from one pool, so the same document
   * always produces the same bookmarks, and a block whose name collides with a
   * heading's anchor takes the `_2` suffix rather than quietly stealing it.
   */
  const bookmarks = new Map<number, Bookmark>();
  const usedNames = new Set<string>();
  /** Every line of the document, mapped to the block it belongs to. */
  const elementsByLine = new Map<number, DocumentBlock>();
  for (const block of documentBlocks(doc.body)) {
    for (let line = block.start; line <= block.end; line += 1) {
      elementsByLine.set(line, block);
    }
  }
  const addressed = [
    ...sectionAnchors(doc.body).map((heading) => ({ line: heading.line, anchor: heading.anchor })),
    ...namedBlocks(doc.body).map((block) => ({
      line: elementLineOf(lines, block.contentLine),
      anchor: block.name,
    })),
    /*
     * A name with nothing under it is not a place: a `#+NAME:` line whose
     * element never arrives would be a bookmark no reader can land on, and a
     * list row pointing at one is the failure `ADR-0118` exists to prevent.
     */
  ].filter((element) => renderableLine(elementsByLine, lines, element.line));
  addressed.sort((left, right) => left.line - right.line);
  /** The bookmark a `((name))` or `[[name]]` inside this document points at. */
  const placeByName = new Map<string, Bookmark>();
  for (const element of addressed) {
    const bookmark: Bookmark = {
      id: 100 + element.line,
      name: bookmarkName(element.anchor, usedNames),
    };
    bookmarks.set(element.line, bookmark);
    /*
     * A reference is written the way the name was written, and a name is matched
     * ignoring case and surrounding space (`ADR-0018`) — the same courtesy
     * `findNamedBlock` extends.
     */
    placeByName.set(element.anchor.trim().toLowerCase(), bookmark);
  }

  const runsOf = async (text: string): Promise<readonly Run[]> => {
    const tokens = tokenizeOrgLine(text);
    const runs: Run[] = [];
    let at = 0;

    const push = (run: Run): void => {
      if (run.text !== '') {
        runs.push(run);
      }
    };

    for (const token of tokens) {
      if (token.start > at) {
        push({ text: text.slice(at, token.start) });
      }
      const raw = text.slice(token.start, token.end);
      at = token.end;

      if (token.kind === 'emphasis-marker') {
        // Punctuation: what the reader sees is the meaning, not the markers.
        continue;
      }
      if (token.kind === 'code') {
        push({ text: codeSpanContents(raw), mono: true });
        continue;
      }
      if (token.kind.startsWith('emphasis-')) {
        const mark = token.kind.slice('emphasis-'.length);
        push({
          text: raw,
          bold: mark === 'bold',
          italic: mark === 'italic',
          underline: mark === 'underline',
          strike: mark === 'strike',
        });
        continue;
      }
      if (token.kind === 'link') {
        const link = parseInlineLink(raw);
        if (link === null) {
          push({ text: raw });
          continue;
        }
        /*
         * A name this document declared is a place inside it, not a file and not
         * a URL (`ADR-0018`): `[[间隔的那句话]]` and `((间隔的那句话))` become the
         * Word link the heading table of contents already writes (`ADR-0200`,
         * `ADR-0203`). An unknown name stays the words the user typed.
         */
        const place = placeByName.get(link.target.trim().toLowerCase());
        if (place !== undefined) {
          push({ text: link.label, anchor: place.name });
          continue;
        }
        /*
         * A picture first: a link to an attachment the caller can read becomes
         * the picture itself, which is what the note was showing.
         */
        const picture = await pictureOf(link.target, link.label);
        if (picture !== null) {
          if (runs.length > 0) {
            blocks.push(paragraphXml(runs));
            runs.splice(0, runs.length);
          }
          pictures.push(picture);
          blocks.push(pictureXml(picture));
          continue;
        }

        const scheme = safeScheme(link.target);
        if (scheme === null) {
          push({ text: link.label });
          continue;
        }
        const id = nextLink;
        nextLink += 1;
        links.set(id, link.target);
        push({ text: link.label, link: id });
        continue;
      }
      if (token.kind === 'bare-link') {
        /*
         * A URL typed as itself (`ADR-0211`): a real hyperlink in the file, the
         * same as one written as `[[https://…]]`. A target Word cannot open
         * keeps its words, exactly as the written form does.
         */
        const bare = parseBareLink(raw);
        const scheme = bare === null ? null : safeScheme(bare.target);
        if (bare === null || scheme === null) {
          push({ text: bare === null ? raw : bare.label });
          continue;
        }
        const id = nextLink;
        nextLink += 1;
        links.set(id, bare.target);
        push({ text: bare.label, link: id });
        continue;
      }

      if (token.kind === 'block-reference') {
        /*
         * `((名字))` — the short way of pointing at a `#+NAME:` block. The
         * parenthesis is Org's punctuation, so only a name this document
         * declared becomes a link; anything else is the aside the author wrote.
         */
        const wanted = raw.slice(2, -2).trim().toLowerCase();
        const place = placeByName.get(wanted);
        push(place === undefined ? { text: raw } : { text: raw.slice(2, -2), anchor: place.name });
        continue;
      }
      push({ text: raw });
    }

    if (at < text.length) {
      push({ text: text.slice(at) });
    }
    return runs;
  };

  /** Reads an attachment and, when it is a picture Word can draw, keeps it. */
  const pictureOf = async (target: string, label: string): Promise<Picture | null> => {
    if (options.loadAsset === undefined || !target.startsWith('file:')) {
      return null;
    }
    const path = target.slice('file:'.length);
    if (mediaKindOf(path) !== 'image') {
      return null;
    }

    let asset = assets.get(path);
    if (asset === undefined) {
      asset = await options.loadAsset(path).catch(() => null);
      assets.set(path, asset);
    }
    if (asset === null || (asset.contentType !== 'image/png' && asset.contentType !== 'image/jpeg')) {
      return null;
    }
    const size = pictureSize(asset.bytes, asset.contentType);
    if (size === null) {
      return null;
    }

    const id = nextMedia;
    nextMedia += 1;
    return {
      relationship: id,
      path,
      bytes: asset.bytes,
      contentType: asset.contentType,
      width: size.width,
      height: size.height,
      label: label === target ? path.split('/').pop() ?? path : label,
    };
  };

  /** Renders one line of prose, a heading, a list item, a rule or nothing. */
  const lineBlock = async (index: number): Promise<Block | null> => {
    const line = lines[index] as string;
    const heading = /^(\*+)\s+(.*)$/u.exec(line);
    if (heading !== null) {
      const level = Math.min(6, Math.max(1, (heading[1] as string).length + offset));
      const bookmark = bookmarks.get(index);
      return {
        kind: 'paragraph',
        style: `Heading${level}`,
        runs: await runsOf(heading[2] as string),
        ...(bookmark === undefined ? {} : { bookmark }),
      };
    }
    if (/^\s*-{5,}\s*$/u.test(line)) {
      return { kind: 'rule' };
    }
    const checkbox = /^\s*(?:[-+*]|\d+[.)])\s+\[([ xX-])\]\s?(.*)$/u.exec(line);
    if (checkbox !== null) {
      const state = (checkbox[1] as string).toLowerCase();
      const mark = state === 'x' ? '☒' : state === '-' ? '☐' : '☐';
      return {
        kind: 'paragraph',
        list: /^\s*\d/u.test(line) ? 'number' : 'bullet',
        level: listLevel(line),
        runs: [{ text: `${mark} ` }, ...(await runsOf(checkbox[2] as string))],
      };
    }
    const item = /^\s*(?:[-+*]|\d+[.)])\s+(.*)$/u.exec(line);
    if (item !== null) {
      return {
        kind: 'paragraph',
        list: /^\s*\d/u.test(line) ? 'number' : 'bullet',
        level: listLevel(line),
        runs: await runsOf(item[1] as string),
      };
    }
    return null;
  };

  // The document's own title takes Word's Title style, and the file's
  // properties carry it too: a reader looking for the document's name should
  // not have to read the first paragraph.
  blocks.push(paragraphXml([{ text: doc.title }], { style: 'Title' }));

  for (const block of documentBlocks(doc.body)) {
    if (block.kind === 'blank') {
      continue;
    }
    if (block.kind === 'drawer') {
      // A drawer is metadata about the document rather than prose in it.
      continue;
    }
    if (block.kind === 'table') {
      const rows: (readonly (readonly Run[])[])[] = [];
      for (let index = block.start; index <= block.end; index += 1) {
        const line = lines[index] as string;
        if (tableRule(line) !== null) {
          continue;
        }
        const cells = tableCells(line);
        if (cells === null) {
          continue;
        }
        rows.push(
          await Promise.all(cells.map((cell) => runsOf(cell))),
        );
      }
      if (rows.length > 0) {
        blocks.push(tableXml(rows, block.alignments, bookmarks.get(block.start)));
      }
      continue;
    }
    if (block.kind === 'block') {
      const quote = block.name === 'QUOTE';
      const code = block.name === 'SRC' || block.name === 'EXAMPLE' || block.name === 'EXPORT';
      /* The bookmark rides on the element's first paragraph (`ADR-0200`). */
      const bookmark = bookmarks.get(block.start);
      for (let index = block.start + 1; index < block.end; index += 1) {
        const line = lines[index] as string;
        const place =
          index === block.start + 1 && bookmark !== undefined ? { bookmark } : {};
        if (code) {
          blocks.push(paragraphXml([{ text: line, mono: true }], { style: 'Code', ...place }));
        } else {
          const runs = await runsOf(line);
          blocks.push(paragraphXml(runs, quote ? { style: 'Quote', ...place } : place));
        }
      }
      continue;
    }

    /*
     * Prose: consecutive lines are one paragraph, the way the HTML renderer
     * treats them (`F-OI-001`), and a heading or a list item ends the run.
     */
    let pending: Run[] = [];
    /** The bookmark the paragraph being accumulated is a place for, if any. */
    let pendingBookmark: Bookmark | undefined;
    /** Writes the paragraph being accumulated, with its bookmark when it has one. */
    const flush = (): void => {
      if (pending.length === 0) {
        return;
      }
      blocks.push(
        paragraphXml(pending, pendingBookmark === undefined ? {} : { bookmark: pendingBookmark }),
      );
      pending = [];
      pendingBookmark = undefined;
    };
    for (let index = block.start; index <= block.end; index += 1) {
      const line = lines[index] as string;
      /*
       * `#+TOC:` is the one file keyword that asks for content (`ADR-0155`):
       * everything else here is metadata about the document, and this one is a
       * list the reader wants to see, standing where the line stands.
       */
      const toc = tocRequestOf(line);
      if (toc !== null) {
        flush();
        blocks.push(...tocBlocks(doc.body, toc, bookmarks));
        continue;
      }
      if (line.trim() === '' || /^#\+/iu.test(line)) {
        flush();
        /*
         * An `#+INCLUDE:` that reached here could not be expanded (`ADR-0168`),
         * and it is the one file keyword that means content: written into its own
         * paragraph rather than dropped with the metadata, so the document that
         * leaves is not quietly missing a paragraph.
         */
        if (/^#\+INCLUDE:/iu.test(line.trim())) {
          // In the mono face, because it is a directive rather than prose — the
          // same face the source lines it stands among are drawn in.
          blocks.push(paragraphXml([{ text: line.trim(), mono: true }]));
        }
        continue;
      }
      const special = await lineBlock(index);
      if (special !== null) {
        flush();
        if (special.kind === 'rule') {
          blocks.push('<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="999999"/></w:pBdr></w:pPr></w:p>');
        } else if (special.kind === 'picture') {
          blocks.push(pictureXml(special.picture));
        } else {
          blocks.push(
            paragraphXml(special.runs, {
              style: special.style,
              list: special.list,
              level: special.level,
              bookmark: special.bookmark,
            }),
          );
        }
        continue;
      }
      /*
       * A named paragraph is a place (`ADR-0018`): its bookmark starts where the
       * element starts, so a row or a cross-reference lands on that paragraph
       * rather than on the line above it.
       */
      const bookmark = bookmarks.get(index);
      if (bookmark !== undefined) {
        flush();
        pendingBookmark = bookmark;
      }
      pending = [...pending, ...(await runsOf(line))];
    }
    flush();
  }

  return assemble({
    title: doc.title,
    body: blocks.join(''),
    pictures,
    links,
  });
};

/**
 * The line the element under a `#+NAME:` starts on.
 *
 * `namedBlocks` reports the line right after the keyword, and that line may be
 * blank or another keyword that belongs to the same element — `#+CAPTION:`
 * above a table, say. The element itself starts at the first line that is
 * neither, which is where a reader sent to the name has to land.
 *
 * @param lines - The document's lines.
 * @param contentLine - The line `namedBlocks` reported.
 * @returns The element's first line, or one past the end when there is none.
 */
const elementLineOf = (lines: readonly string[], contentLine: number): number => {
  let line = contentLine;
  while (line < lines.length) {
    const text = lines[line] as string;
    if (text.trim() !== '' && !AFFILIATED_KEYWORD.test(text)) {
      break;
    }
    line += 1;
  }
  return line;
};

/** Keywords that belong to the element under them without being it. */
const AFFILIATED_KEYWORD = /^\s*#\+(?:CAPTION|NAME|ATTR_[A-Za-z_]+|HEADER|RESULTS):/iu;

/**
 * Whether the renderer writes anything at this line.
 *
 * A bookmark for a place nothing is written at is a row that goes nowhere
 * (`ADR-0118`), and a `#+NAME:` whose element never arrives is exactly that:
 * asking here keeps the bookmark map and the document it describes the same
 * size.
 *
 * @param blocks - The document's blocks, by every line they cover.
 * @param lines - The document's lines.
 * @param line - The line to ask about.
 * @returns True when the element at that line is drawn.
 */
const renderableLine = (
  blocks: ReadonlyMap<number, DocumentBlock>,
  lines: readonly string[],
  line: number,
): boolean => {
  const text = lines[line];
  if (text === undefined) {
    return false;
  }
  const block = blocks.get(line);
  if (block === undefined) {
    return false;
  }
  /*
   * A delimited block's own line is its `#+BEGIN_…`, which nothing draws — the
   * element is the block, and its bookmark rides on the first line inside it.
   */
  if (block.kind === 'block') {
    return line === block.start && block.end > block.start + 1;
  }
  // Prose and tables: the element is drawn as long as the line carries text
  // rather than being a file keyword the renderer drops.
  return (
    (block.kind === 'paragraph' || block.kind === 'table') &&
    text.trim() !== '' &&
    !/^\s*#\+/iu.test(text)
  );
};

/** How deep a list item sits, from its leading spaces. */
const listLevel = (line: string): number => {
  const spaces = /^\s*/u.exec(line)?.[0].length ?? 0;
  return Math.min(8, Math.floor(spaces / 2));
};

/** The scheme of a link Word may open, or `null`. */
const safeScheme = (target: string): string | null => {
  const trimmed = target.trim();
  // A block name (`[[name]]`) and a relative path are not URLs.
  if (trimmed === '' || !trimmed.includes(':')) {
    return null;
  }
  try {
    const scheme = new URL(trimmed).protocol;
    return SAFE_SCHEMES.includes(scheme) ? scheme : null;
  } catch {
    return null;
  }
};

/** The parts of the package, and their relationships. */
const assemble = (input: {
  readonly title: string;
  readonly body: string;
  readonly pictures: readonly Picture[];
  readonly links: ReadonlyMap<number, string>;
}): Promise<Uint8Array> => {
  const hasPng = input.pictures.some((picture) => picture.contentType === 'image/png');
  const hasJpeg = input.pictures.some((picture) => picture.contentType === 'image/jpeg');

  const contentTypes = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '<Default Extension="xml" ContentType="application/xml"/>',
    hasPng ? '<Default Extension="png" ContentType="image/png"/>' : '',
    hasJpeg ? '<Default Extension="jpeg" ContentType="image/jpeg"/>' : '',
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>',
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>',
    '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>',
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>',
    '</Types>',
  ].join('');

  const relationships = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>',
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>',
    '</Relationships>',
  ].join('');

  const documentRelationships = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>',
    ...[...input.links]
      .sort(([left], [right]) => left - right)
      .map(
        ([id, target]) =>
          `<Relationship Id="rId${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${escapeXml(
            target,
          )}" TargetMode="External"/>`,
      ),
    ...input.pictures.map(
      (picture) =>
        `<Relationship Id="rId${picture.relationship}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image${
          picture.relationship
        }.${picture.contentType === 'image/png' ? 'png' : 'jpeg'}"/>`,
    ),
    '</Relationships>',
  ].join('');

  const core = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">',
    `<dc:title>${escapeXml(input.title)}</dc:title>`,
    /*
     * No creation date, deliberately: a real one would come from the clock, and
     * the same text exported twice would stop being the same bytes. A date that
     * is wrong is worse than a field that is absent, so it is absent.
     */
    '</cp:coreProperties>',
  ].join('');

  const document = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">',
    `<w:body>${input.body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body>`,
    '</w:document>',
  ].join('');

  const entries: ZipEntry[] = [
    { path: '[Content_Types].xml', bytes: new TextEncoder().encode(contentTypes) },
    { path: '_rels/.rels', bytes: new TextEncoder().encode(relationships) },
    { path: 'docProps/core.xml', bytes: new TextEncoder().encode(core) },
    { path: 'word/document.xml', bytes: new TextEncoder().encode(document) },
    { path: 'word/styles.xml', bytes: new TextEncoder().encode(STYLES) },
    { path: 'word/numbering.xml', bytes: new TextEncoder().encode(NUMBERING) },
    {
      path: 'word/_rels/document.xml.rels',
      bytes: new TextEncoder().encode(documentRelationships),
    },
    ...input.pictures.map((picture) => ({
      path: `word/media/image${picture.relationship}.${
        picture.contentType === 'image/png' ? 'png' : 'jpeg'
      }`,
      bytes: picture.bytes,
    })),
  ];

  return zipEntries(entries);
};

/** The paragraph and character styles the document uses. */
const STYLES = [
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
  '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">',
  '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="PingFang SC"/><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults>',
  '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:spacing w:after="160" w:line="276" w:lineRule="auto"/></w:pPr></w:style>',
  '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="240"/></w:pPr><w:rPr><w:b/><w:sz w:val="48"/></w:rPr></w:style>',
  ...[1, 2, 3, 4, 5, 6]
    .map(
      (level) =>
        `<w:style w:type="paragraph" w:styleId="Heading${level}"><w:name w:val="heading ${level}"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="${
          level - 1
        }"/><w:spacing w:before="240" w:after="120"/></w:pPr><w:rPr><w:b/><w:sz w:val="${
          32 - (level - 1) * 2
        }"/></w:rPr></w:style>`,
    )
    .join(''),
  '<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="720"/><w:pBdr><w:left w:val="single" w:sz="12" w:space="8" w:color="B0B0B0"/></w:pBdr></w:pPr><w:rPr><w:i/><w:color w:val="595959"/></w:rPr></w:style>',
  '<w:style w:type="paragraph" w:styleId="Code"><w:name w:val="Code"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:shd w:val="clear" w:fill="F2F2F2"/></w:pPr><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:eastAsia="Consolas"/><w:sz w:val="20"/></w:rPr></w:style>',
  '<w:style w:type="paragraph" w:styleId="TableText"><w:name w:val="Table Text"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0"/></w:pPr></w:style>',
  '<w:style w:type="character" w:styleId="Mono"><w:name w:val="Mono"/><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:eastAsia="Consolas"/><w:shd w:val="clear" w:fill="F2F2F2"/></w:rPr></w:style>',
  '</w:styles>',
].join('');

/** Two list definitions: a bullet, and a number. */
const NUMBERING = [
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
  '<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">',
  '<w:abstractNum w:abstractNumId="0">',
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8]
    .map(
      (level) =>
        `<w:lvl w:ilvl="${level}"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:pPr><w:ind w:left="${720 + level * 360}" w:hanging="360"/></w:pPr></w:lvl>`,
    )
    .join(''),
  '</w:abstractNum>',
  '<w:abstractNum w:abstractNumId="1">',
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8]
    .map(
      (level) =>
        `<w:lvl w:ilvl="${level}"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%${
          level + 1
        }."/><w:pPr><w:ind w:left="${720 + level * 360}" w:hanging="360"/></w:pPr></w:lvl>`,
    )
    .join(''),
  '</w:abstractNum>',
  '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>',
  '<w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>',
  '</w:numbering>',
].join('');
