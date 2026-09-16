/**
 * Org Mode to EPUB (`F-DP-006` US-DP-006.2).
 *
 * A second brain that cannot be read on a sofa is a second brain for desks. An
 * EPUB is a zip of XHTML parts with a manifest, and the two pieces it needs
 * already exist: {@link zipEntries} packs it (`ADR-0085`), and `orgToHtml`
 * renders the document — a book is the same document the HTML export writes,
 * with a cover sheet around it.
 *
 * There are two books, and the difference is the unit. {@link exportToEpub}
 * writes *one document* as a book: its navigation names the document and the
 * sections written inside it. {@link exportBookToEpub} writes *a set of notes*
 * as one book: a chapter per note, a title page that says what the book is, and
 * a navigation that lists each chapter with its own sections under it
 * (`ADR-0118`). Both carry the whole text, its headings, lists, tables, quotes,
 * code blocks, links and pictures, with one stylesheet, and neither invents an
 * address the document did not have — a section is navigable because the
 * renderer wrote the anchor its own references use.
 */

import {
  documentBlocks,
  isCoverLine,
  mediaKindOf,
  parseInlineLink,
  readDocumentCover,
  tokenizeOrgLine,
  type DocumentCover,
} from '@orgdown/orgdown-core';
import type { ExportAssetLoader } from './assets.ts';
import type { ExportDocument } from './document-body.ts';
import { orgToHtml } from './html.ts';
import { sectionAnchors, tocListHtml, tocTree } from './toc.ts';
import { zipEntries, type ZipEntry } from './zip.ts';

export interface EpubOptions {
  /** Levels to add to every headline; see `ExportDocument.headingOffset`. */
  readonly headingOffset?: number;
  /** The book's language, as BCP 47. Chinese by default, like the interface. */
  readonly language?: string;
  /**
   * When the file says it was modified.
   *
   * EPUB 3 requires the field, so it cannot be left out the way the Word
   * properties leave theirs (`ADR-0085`); it defaults to the epoch rather than
   * to the clock, so the same text still exports to the same bytes.
   */
  readonly modified?: Date;
  /**
   * Reads an attachment by the path a link carries.
   *
   * Pictures that can be read are packaged with the book and rewritten to their
   * place inside it; the rest stay links, which is what a reader shows.
   */
  readonly loadAsset?: ExportAssetLoader | undefined;
  /** Draws a code block's contents (`ADR-0064`), as the HTML export does. */
  readonly highlight?: ((argument: string, code: string) => string) | undefined;
}

/** Where inside the package the document's own parts live. */
const CONTENT_DIRECTORY = 'OEBPS';

/**
 * The folder pictures are copied into, and the prefix the document uses.
 *
 * The attachment's own path is kept under it, so two notes that reference
 * `a.png` and `b/a.png` cannot collide, and the document's `src` is exactly the
 * part's href — one rule, no map to keep.
 */
const MEDIA_DIRECTORY = 'media';

/** Media types an EPUB may declare for a picture. */
const IMAGE_TYPES: Readonly<Record<string, string>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
};

/**
 * Link schemes a reader can follow.
 *
 * The application's own list adds `orgdown:`, which only this program and its
 * sibling extension understand; a book has no application behind it.
 */
const READABLE_SCHEMES = ['http:', 'https:', 'mailto:'];

/** The extension of a path, lower-cased. */
const extensionOf = (path: string): string => {
  const dot = path.lastIndexOf('.');
  return dot === -1 ? '' : path.slice(dot + 1).toLowerCase();
};

/** Escapes text for XHTML. */
const escapeXml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/[\s\S]/gu, (character) => {
      const code = character.codePointAt(0) ?? 0;
      return code <= 0x08 || code === 0x0b || code === 0x0c || (code >= 0x0e && code <= 0x1f)
        ? ''
        : character;
    });

/**
 * Which attachments the document points at, and the part each becomes.
 *
 * Only pictures: a link to a PDF inside a book is a link, and packaging a file
 * no reader will open is weight for nothing.
 *
 * @param body - The document's Org text.
 * @returns Paths, in the order they are first referenced.
 */
export const referencedImages = (body: string): readonly string[] => {
  const found: string[] = [];

  for (const block of documentBlocks(body)) {
    if (block.kind !== 'paragraph') {
      continue;
    }
    for (let index = block.start; index <= block.end; index += 1) {
      const line = body.split('\n')[index] as string;
      /*
       * A `#+COVER:` line carries a link too, and that picture is the book's
       * cover rather than a picture in the text (`ADR-0199`): counted here it
       * would be packaged as an illustration, and a chapter whose cover the book
       * did not take would ship a picture nobody sees.
       */
      if (isCoverLine(line)) {
        continue;
      }
      for (const token of tokenizeOrgLine(line)) {
        if (token.kind !== 'link') {
          continue;
        }
        const link = parseInlineLink(line.slice(token.start, token.end));
        if (link === null || !link.target.startsWith('file:')) {
          continue;
        }
        const path = link.target.slice('file:'.length);
        if (mediaKindOf(path) === 'image' && !found.includes(path)) {
          found.push(path);
        }
      }
    }
  }

  return found;
};

/**
 * One chapter's sections, as nested list items (`F-OI-001` US1, `ADR-0118`).
 *
 * A chapter's own headings are what a reader looks for in a book's table of
 * contents — "which part of this piece is the part about X" — and the books this
 * application wrote had none of them. Nesting follows the headings' own depths,
 * with the rule the outline pane uses: a section is written inside the nearest
 * one above it that is shallower, so a skipped level (`*` straight to `***`) is
 * one step in rather than a level that does not exist.
 *
 * Only sections that really carry an anchor are listed: a heading whose derived
 * anchor the document spent on a `#+NAME:` block has no id in the chapter part
 * (`ADR-0018`, `ADR-0118`), and a row linking to an id that is not there is a
 * link that does nothing.
 *
 * @param body - The chapter's Org text.
 * @param href - The chapter's part, which each link points into.
 * @returns A nested list, or `''` for a chapter with no sections.
 */
export const chapterToc = (body: string, href: string): string =>
  tocListHtml(tocTree(sectionAnchors(body)), href);

/** A picture that made it into the package as a book's cover. */
interface CoverImage {
  /** The workspace path the document wrote. */
  readonly path: string;
  /** The part's href inside the package. */
  readonly href: string;
  /** The media type its extension declares. */
  readonly type: string;
  /** The bytes, as the workspace handed them over. */
  readonly bytes: Uint8Array;
}

/** What a cover adds to a package: a page, and the picture when it could be read. */
interface CoverParts {
  /** The `cover.xhtml` part. */
  readonly page: string;
  /** The picture, or `null` when its bytes could not be read. */
  readonly image: CoverImage | null;
}

/**
 * One manifest item for a picture, marked when it is the book's cover.
 *
 * There is **one** item per picture: a picture that stands in the text and is
 * also the cover is one file in the package, and a second item pointing at the
 * same href is what the official validator rejects (`OPF-074`, measured — the
 * first version of `ADR-0199` declared the cover image twice and EPUBCheck said
 * so). So the item is built here, and `properties="cover-image"` — EPUB 3's own
 * way of saying which picture opens the book — is what marks it.
 *
 * @param picture - The packaged picture.
 * @param index - Its place among the pictures, for the id.
 * @param coverPath - The path the cover names, or `null` when there is no cover.
 * @returns The `<item>` element.
 */
const pictureItem = (
  picture: { readonly path: string; readonly href: string; readonly type: string },
  index: number,
  coverPath: string | null,
): string =>
  `<item id="image${index + 1}" href="${escapeXml(picture.href)}" media-type="${picture.type}"${
    picture.path === coverPath ? ' properties="cover-image"' : ''
  }/>`;

/**
 * Builds the cover a document asked for (`ADR-0199`).
 *
 * A cover is a picture like any other, so it is read the same way and it fails
 * the same way: bytes that can be read become a part of the book, and bytes that
 * cannot leave the author's own words in their place — the label a picture in
 * the text would keep (`ADR-0086`). The page exists either way, because a cover
 * the author asked for is not something to drop silently when the file moved.
 *
 * @param cover - The path and label the document named.
 * @param loadAsset - The caller's reader for attachments.
 * @param language - The book's language.
 * @returns The page and the picture, if there is one.
 */
const coverParts = async (
  cover: DocumentCover,
  loadAsset: ExportAssetLoader | undefined,
  language: string,
): Promise<CoverParts> => {
  const type = IMAGE_TYPES[extensionOf(cover.path)];
  const asset =
    type === undefined || loadAsset === undefined
      ? null
      : await loadAsset(cover.path).catch(() => null);
  const image: CoverImage | null =
    asset === null || type === undefined
      ? null
      : { path: cover.path, href: `${MEDIA_DIRECTORY}/${cover.path}`, type, bytes: asset.bytes };

  const drawn =
    image === null
      ? `<p>${escapeXml(cover.label)}</p>`
      : `<img src="${escapeXml(image.href)}" alt="${escapeXml(cover.label)}"/>`;
  const page = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE html>',
    `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeXml(language)}">`,
    `<head><meta charset="utf-8"/><title>${escapeXml(cover.label)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>`,
    `<body><section epub:type="cover">${drawn}</section></body>`,
    '</html>',
  ].join('');

  return { page, image };
};

/**
 * Renders a document as an EPUB.
 *
 * @param doc - The document.
 * @param options - Language, assets, highlighting.
 * @returns The `.epub` bytes.
 */
export const exportToEpub = async (
  doc: ExportDocument,
  options: EpubOptions = {},
): Promise<Uint8Array> => {
  const language = options.language ?? 'zh-CN';
  const modified = (options.modified ?? new Date(0)).toISOString().replace(/\.\d{3}Z$/u, 'Z');
  const images = referencedImages(doc.body);

  /** The picture parts, by the path the document points at. */
  const packaged: { readonly path: string; readonly href: string; readonly type: string; readonly bytes: Uint8Array }[] = [];

  if (options.loadAsset !== undefined) {
    for (const path of images) {
      const type = IMAGE_TYPES[extensionOf(path)];
      if (type === undefined) {
        continue;
      }
      const asset = await options.loadAsset(path).catch(() => null);
      if (asset === null) {
        continue;
      }
      packaged.push({
        path,
        href: `${MEDIA_DIRECTORY}/${path}`,
        type,
        bytes: asset.bytes,
      });
    }
  }

  /*
   * The document's own cover, when it names one (`ADR-0199`). It is read
   * through the same reader the pictures are, so a cover cannot be the one
   * attachment that behaves differently — and when its path is already in the
   * package the body pointed at it, the package holds one part, not two.
   */
  const namedCover = readDocumentCover(doc.body);
  const cover = namedCover === null ? null : await coverParts(namedCover, options.loadAsset, language);
  if (cover?.image != null && !packaged.some((picture) => picture.path === cover.image?.path)) {
    packaged.push(cover.image);
  }
  /** The picture the book opens on, which is what its own manifest item says. */
  const coverPath = cover?.image?.path ?? null;

  /*
   * The document is rendered with the media directory as its base, so a picture
   * link becomes the path of the part beside it — the same string twice, which
   * is why nothing here needs a lookup table.
   */
  const body = orgToHtml(doc.body, {
    headingOffset: doc.headingOffset ?? options.headingOffset,
    highlight: options.highlight,
    assetBase: `${MEDIA_DIRECTORY}/`,
    /*
     * A book is read away from this application: an `orgdown:` link would be a
     * scheme the reader does not know — the official validator says so, and a
     * reader shows nothing. Those links become their label (`ADR-0086`).
     */
    linkSchemes: READABLE_SCHEMES,
    /*
     * Only the pictures that made it into the package: a link to a part that is
     * not there is a broken icon in every reader, and the label is what the note
     * said anyway.
     */
    includesAsset: (path) => packaged.some((picture) => picture.path === path),
  });

  const chapter = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<!DOCTYPE html>`,
    `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeXml(language)}">`,
    `<head><meta charset="utf-8"/><title>${escapeXml(doc.title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>`,
    /*
     * The fragment goes in as it is: the renderer closes its own void elements
     * and writes its boolean attributes the long way, so its output is XHTML as
     * well as HTML (`ADR-0086`). A second pass here would be a second place to
     * remember what XML does not allow.
     */
    `<body><section epub:type="chapter"><h1>${escapeXml(doc.title)}</h1>${body}</section></body>`,
    '</html>',
  ].join('');

  const identifier = `urn:orgdown:${encodeURIComponent(doc.title)}`;
  const manifest = [
    '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
    ...(cover === null
      ? []
      : ['<item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>']),
    '<item id="document" href="document.xhtml" media-type="application/xhtml+xml"/>',
    '<item id="style" href="style.css" media-type="text/css"/>',
    ...packaged.map((picture, index) => pictureItem(picture, index, coverPath)),
  ].join('');

  const opf = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="' +
      escapeXml(language) +
      '">',
    `<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="bookid">${escapeXml(identifier)}</dc:identifier><dc:title>${escapeXml(doc.title)}</dc:title><dc:language>${escapeXml(language)}</dc:language><meta property="dcterms:modified">${modified}</meta></metadata>`,
    `<manifest>${manifest}</manifest>`,
    `<spine>${cover === null ? '' : '<itemref idref="cover"/>'}<itemref idref="document"/></spine>`,
    '</package>',
  ].join('');

  const nav = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE html>',
    `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeXml(language)}">`,
    `<head><meta charset="utf-8"/><title>${escapeXml(doc.title)}</title></head>`,
    '<body><nav epub:type="toc" id="toc"><h1>目录</h1><ol>',
    /*
     * A book of one document has one chapter, and what a reader navigates by
     * inside it are the note's own sections — the same list a chapter of a
     * larger book carries (`ADR-0118`).
     */
    `<li><a href="document.xhtml">${escapeXml(doc.title)}</a>${chapterToc(doc.body, 'document.xhtml')}</li>`,
    '</ol></nav></body></html>',
  ].join('');

  const container = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">',
    '<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>',
    '</container>',
  ].join('');

  const entries: ZipEntry[] = [
    /*
     * First and stored: a reader that opens the file and looks at the first
     * bytes has to see `application/epub+zip`, which is how an EPUB is told
     * apart from any other zip (`ADR-0085`).
     */
    {
      path: 'mimetype',
      bytes: new TextEncoder().encode('application/epub+zip'),
      store: true,
    },
    { path: 'META-INF/container.xml', bytes: new TextEncoder().encode(container) },
    { path: `${CONTENT_DIRECTORY}/content.opf`, bytes: new TextEncoder().encode(opf) },
    { path: `${CONTENT_DIRECTORY}/nav.xhtml`, bytes: new TextEncoder().encode(nav) },
    { path: `${CONTENT_DIRECTORY}/document.xhtml`, bytes: new TextEncoder().encode(chapter) },
    { path: `${CONTENT_DIRECTORY}/style.css`, bytes: new TextEncoder().encode(STYLES) },
    ...(cover === null
      ? []
      : [{ path: `${CONTENT_DIRECTORY}/cover.xhtml`, bytes: new TextEncoder().encode(cover.page) }]),
    ...packaged.map((picture) => ({
      path: `${CONTENT_DIRECTORY}/${picture.href}`,
      bytes: picture.bytes,
    })),
  ];

  return zipEntries(entries);
};

/** One document of a book, as a chapter. */
export interface BookChapter {
  /** The chapter's title, which is also its heading. */
  readonly title: string;
  /** The chapter's Org text. */
  readonly body: string;
}

/**
 * Renders several documents as one EPUB (`F-OI-001` US-OI-001.2).
 *
 * The other half of {@link exportToEpub}: that one is *a document as a book*,
 * this is *a library as a book* — one chapter per note, in the order the caller
 * gives them, with a table of contents a reader can navigate by. What it is for
 * is the thing people actually do with notes: collect a set that belongs
 * together and hand somebody something readable, rather than a folder of files.
 *
 * The rules are the single-document ones, applied per chapter and shared where
 * they can be:
 *
 * * a chapter's title is its `<h1>` and its own headings start one level in, so a
 *   `*` section is an `<h2>` under it — the same rule the per-note files use
 *   (`ADR-0096`), because a chapter and a file are the same idea;
 * * pictures are **packaged once**, however many chapters point at them, and a
 *   link to a picture that is not in the package stays its label (`ADR-0086`);
 * * `orgdown:` links become their labels: a book is read away from this
 *   application, and a scheme the reader does not know is a dead link.
 *
 * @param book - The book's title and its chapters, in reading order.
 * @param options - Language, assets, highlighting.
 * @returns The `.epub` bytes.
 */
export const exportBookToEpub = async (
  book: { readonly title: string; readonly chapters: readonly BookChapter[] },
  options: EpubOptions = {},
): Promise<Uint8Array> => {
  const language = options.language ?? 'zh-CN';
  const modified = (options.modified ?? new Date(0)).toISOString().replace(/\.\d{3}Z$/u, 'Z');

  /*
   * The pictures of the whole book, in the order they are first referenced, and
   * each one loaded once: two chapters that use the same screenshot are one part
   * in the package, which is also what keeps their `src` identical.
   */
  const paths: string[] = [];
  for (const chapter of book.chapters) {
    for (const path of referencedImages(chapter.body)) {
      if (!paths.includes(path)) {
        paths.push(path);
      }
    }
  }

  const packaged: { readonly path: string; readonly href: string; readonly type: string; readonly bytes: Uint8Array }[] = [];
  if (options.loadAsset !== undefined) {
    for (const path of paths) {
      const type = IMAGE_TYPES[extensionOf(path)];
      if (type === undefined) {
        continue;
      }
      const asset = await options.loadAsset(path).catch(() => null);
      if (asset === null) {
        continue;
      }
      packaged.push({
        path,
        href: `${MEDIA_DIRECTORY}/${path}`,
        type,
        bytes: asset.bytes,
      });
    }
  }

  const includesAsset = (path: string): boolean =>
    packaged.some((picture) => picture.path === path);

  const chapterFiles = book.chapters.map((chapter, index) => {
    const body = orgToHtml(chapter.body, {
      // The chapter's title is the `<h1>`, so its own headings start one in.
      headingOffset: options.headingOffset ?? 1,
      highlight: options.highlight,
      assetBase: `${MEDIA_DIRECTORY}/`,
      linkSchemes: READABLE_SCHEMES,
      includesAsset,
    });
    return {
      href: `chapter-${index + 1}.xhtml`,
      title: chapter.title,
      document: [
        '<?xml version="1.0" encoding="UTF-8"?>',
        `<!DOCTYPE html>`,
        `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeXml(language)}">`,
        `<head><meta charset="utf-8"/><title>${escapeXml(chapter.title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>`,
        `<body><section epub:type="chapter"><h1>${escapeXml(chapter.title)}</h1>${body}</section></body>`,
        '</html>',
      ].join(''),
    };
  });

  /*
   * The book's cover is the **first chapter in reading order** that names one
   * (`ADR-0199`): a book built from a view has no file of its own to ask, and
   * "the first one the reader meets" is the rule that needs no second
   * convention — whichever chapter the caller puts first is what the reader
   * opens on.
   */
  const namedCover = book.chapters
    .map((chapter) => readDocumentCover(chapter.body))
    .find((cover): cover is DocumentCover => cover !== null);
  const cover = namedCover === undefined ? null : await coverParts(namedCover, options.loadAsset, language);
  if (cover?.image != null && !packaged.some((picture) => picture.path === cover.image?.path)) {
    packaged.push(cover.image);
  }
  /** The picture the book opens on, which is what its own manifest item says. */
  const coverPath = cover?.image?.path ?? null;

  /*
   * A book has a title page (`F-OI-001` US1, `ADR-0118`): one part that says
   * what the book is and how much of it there is. The date line appears only
   * when the caller said when — the rule `modified` already follows, so the same
   * notes still export to the same bytes.
   */
  const titlePage = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE html>',
    `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeXml(language)}">`,
    `<head><meta charset="utf-8"/><title>${escapeXml(book.title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>`,
    `<body><section epub:type="titlepage"><h1>${escapeXml(book.title)}</h1><p>共 ${String(book.chapters.length)} 篇</p>`,
    options.modified === undefined ? '' : `<p>${escapeXml(modified.slice(0, 10))}</p>`,
    '</section></body></html>',
  ].join('');

  const manifest = [
    '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
    ...(cover === null
      ? []
      : ['<item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>']),
    /*
     * The title page's part is named for what it is. It was `cover.xhtml` until
     * this record gave the book a real cover (`ADR-0199`), and two different
     * things called the cover is how a reader's "go to cover" lands on a title.
     */
    '<item id="titlepage" href="titlepage.xhtml" media-type="application/xhtml+xml"/>',
    '<item id="style" href="style.css" media-type="text/css"/>',
    ...chapterFiles.map(
      (chapter, index) =>
        `<item id="chapter${index + 1}" href="${chapter.href}" media-type="application/xhtml+xml"/>`,
    ),
    ...packaged.map((picture, index) => pictureItem(picture, index, coverPath)),
  ].join('');

  const identifier = `urn:orgdown:book:${encodeURIComponent(book.title)}`;
  const opf = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="' +
      escapeXml(language) +
      '">',
    `<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="bookid">${escapeXml(identifier)}</dc:identifier><dc:title>${escapeXml(book.title)}</dc:title><dc:language>${escapeXml(language)}</dc:language><meta property="dcterms:modified">${modified}</meta></metadata>`,
    `<manifest>${manifest}</manifest>`,
    `<spine>${cover === null ? '' : '<itemref idref="cover"/>'}<itemref idref="titlepage"/>${chapterFiles.map((_, index) => `<itemref idref="chapter${index + 1}"/>`).join('')}</spine>`,
    '</package>',
  ].join('');

  const nav = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE html>',
    `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeXml(language)}">`,
    `<head><meta charset="utf-8"/><title>${escapeXml(book.title)}</title></head>`,
    '<body><nav epub:type="toc" id="toc">',
    `<h1>${escapeXml(book.title)}</h1><ol>`,
    ...chapterFiles.map(
      (chapter) =>
        `<li><a href="${chapter.href}">${escapeXml(chapter.title)}</a>` +
        chapterToc(book.chapters[chapterFiles.indexOf(chapter)]?.body ?? '', chapter.href) +
        '</li>',
    ),
    '</ol></nav></body></html>',
  ].join('');

  const container = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">',
    '<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>',
    '</container>',
  ].join('');

  const entries: ZipEntry[] = [
    {
      path: 'mimetype',
      bytes: new TextEncoder().encode('application/epub+zip'),
      store: true,
    },
    { path: 'META-INF/container.xml', bytes: new TextEncoder().encode(container) },
    { path: `${CONTENT_DIRECTORY}/content.opf`, bytes: new TextEncoder().encode(opf) },
    { path: `${CONTENT_DIRECTORY}/nav.xhtml`, bytes: new TextEncoder().encode(nav) },
    { path: `${CONTENT_DIRECTORY}/titlepage.xhtml`, bytes: new TextEncoder().encode(titlePage) },
    ...(cover === null
      ? []
      : [{ path: `${CONTENT_DIRECTORY}/cover.xhtml`, bytes: new TextEncoder().encode(cover.page) }]),
    ...chapterFiles.map((chapter) => ({
      path: `${CONTENT_DIRECTORY}/${chapter.href}`,
      bytes: new TextEncoder().encode(chapter.document),
    })),
    { path: `${CONTENT_DIRECTORY}/style.css`, bytes: new TextEncoder().encode(STYLES) },
    ...packaged.map((picture) => ({
      path: `${CONTENT_DIRECTORY}/${picture.href}`,
      bytes: picture.bytes,
    })),
  ];

  return zipEntries(entries);
};

/**
 * The book's stylesheet.
 *
 * Deliberately small: a reader has its own typography and its own night mode,
 * and a book that fights them is a book somebody turns down. What is here are
 * the two things a reader cannot infer — a table has borders, and code is
 * monospaced.
 */
const STYLES = [
  'body { font-family: serif; line-height: 1.6; }',
  'h1, h2, h3, h4, h5, h6 { font-family: sans-serif; line-height: 1.3; }',
  'table { border-collapse: collapse; }',
  'td, th { border: 1px solid #b0b0b0; padding: 0.2em 0.5em; }',
  'pre { background: #f2f2f2; padding: 0.6em; overflow-x: auto; }',
  'code, pre { font-family: monospace; }',
  'blockquote { margin: 0.8em 1.2em; color: #444; }',
  'img { max-width: 100%; }',
  /*
   * Pagination hints (`F-OI-001` US1, `ADR-0118`): a chapter starts on a fresh
   * screen, which is what a chapter is for. A reader that ignores the rule loses
   * nothing but the blank space.
   */
  'section[epub|type="chapter"] { break-before: page; page-break-before: always; }',
  'section[epub|type="titlepage"] { margin-top: 30%; text-align: center; }',
  'nav ol ol { margin-left: 1em; }',
].join('\n');
