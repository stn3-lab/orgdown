/**
 * Reading Evernote's `.enex` export (`F-DP-006` US1 AC5, `ADR-0105`).
 *
 * One file, many notes. That is what makes this reader different from the four
 * before it: Markdown, HTML, OPML and Word each hold *a* document, so the
 * pipeline's "one file, one note" was true of all of them — and an `.enex` is a
 * notebook, exported as XML with an `<note>` per note.
 *
 * What is read, and why:
 *
 * * `<title>` is the note's title, as Evernote wrote it;
 * * `<content>` is ENML — Evernote's own HTML — and goes through the same
 *   `htmlToOrg` the HTML import uses, so a list, a table or an image reference
 *   arrives the same way it would from any other HTML;
 * * `<created>` and `<updated>` are **not** written into the note: this
 *   application's notes do not carry their own dates (`ADR-0068`'s rule for
 *   notes), and inventing a property here would put a field in the file that
 *   nothing else reads;
 * * `<resource>` — a picture or a PDF, base64 inside the XML — is **reported,
 *   not extracted**. Extracting it means writing files beside the note, and the
 *   import pipeline copies files the user's disk shows it (`ADR-0091`); a part
 *   inside somebody's export is not one of those. The note keeps whatever
 *   `<en-media>` reference it had, as text, and the plan says how many.
 * * `<tag>` is reported as read (`tags`) rather than thrown away, so a caller
 *   can decide what to do with tags it does not want to guess about.
 */

import { decodeEntities, htmlToOrg } from './html.ts';
import type { ImportedMarkdown, KeptLine } from './markdown.ts';

/** One note of an export, with what Evernote said about it. */
export interface EnexNote {
  /** The note, as the rest of the import pipeline sees a document. */
  readonly note: ImportedMarkdown;
  /** Tags Evernote had on it, in the order the file lists them. */
  readonly tags: readonly string[];
  /** When the note was created, as written, or `''`. */
  readonly created: string;
}

/** `<note>…</note>`, with everything inside it. */
const NOTE = /<note\b[^>]*>([\s\S]*?)<\/note>/giu;

/** The element whose text is wanted. */
const element = (name: string): RegExp => patternFor(name, 'iu');

/** Every element of one name, for the ones a note may have several of. */
const elements = (name: string): RegExp => patternFor(name, 'giu');

/** The shape of an element with its text, in the flags asked for. */
const patternFor = (name: string, flags: string): RegExp =>
  new RegExp(`<${name}\\b[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${name}>`, flags);

/** `<resource>` elements, counted and named but not carried. */
const RESOURCE = /<resource\b[^>]*>([\s\S]*?)<\/resource>/giu;

/** The file name Evernote recorded for a resource. */
const FILE_NAME = /<file-name\b[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/file-name>/iu;

/** A resource's payload, which is base64 in the export. */
const RESOURCE_DATA = /<data\b[^>]*encoding="base64"[^>]*>([\s\S]*?)<\/data>/iu;

/** A resource's media type, for the extension a stored file needs. */
const RESOURCE_MIME = /<mime\b[^>]*>([\s\S]*?)<\/mime>/iu;

/** Extensions for the media types an export actually carries. */
const MIME_EXTENSIONS: Readonly<Record<string, string>> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'application/pdf': 'pdf',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/wav': 'wav',
  'video/mp4': 'mp4',
  'text/plain': 'txt',
};

/**
 * One resource, as a file to write beside the note.
 *
 * @param resource - A `<resource>` element's body.
 * @param index - Its position in the note, used when the export named no file.
 * @returns The asset, or `null` when it carries no readable payload.
 */
const assetOf = (
  resource: string,
  index: number,
): { readonly path: string; readonly name: string; readonly bytes: Uint8Array } | null => {
  const data = RESOURCE_DATA.exec(resource)?.[1]?.replace(/\s+/gu, '') ?? '';
  if (data === '') {
    return null;
  }
  let binary: string;
  try {
    binary = atob(data);
  } catch {
    /* Not base64 after all: reported by the caller as unreadable, not guessed. */
    return null;
  }

  const mime = RESOURCE_MIME.exec(resource)?.[1]?.trim() ?? '';
  const extension = MIME_EXTENSIONS[mime] ?? 'bin';
  const named = decodeEntities(FILE_NAME.exec(resource)?.[1]?.trim() ?? '').trim();
  const name = named === '' ? `附件-${index + 1}.${extension}` : named;
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return { path: `attachments/${name}`, name, bytes };
};

/**
 * The text of an element, with its markup habits removed.
 *
 * @param body - A note's XML.
 * @param name - Element name.
 * @returns The decoded text, or `''`.
 */
const textOf = (body: string, name: string): string => {
  const match = element(name).exec(body);
  return match === null ? '' : decodeEntities(unwrapCdata(match[1] as string)).trim();
};

/**
 * The text of an element that may be wrapped in a CDATA section.
 *
 * Evernote wraps `<content>` this way, and the wrapper has to come off **before**
 * anything reads the HTML inside: a lazy match that treats `]]>` as optional
 * leaves the terminator in the note, which is exactly the kind of byte that ends
 * up in somebody's file.
 *
 * @param raw - The element's inner text.
 * @returns The CDATA payload, or the raw text.
 */
const unwrapCdata = (raw: string): string => {
  const wrapped = /^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/u.exec(raw);
  return wrapped === null ? raw : (wrapped[1] ?? '');
};

/**
 * ENML with the XML declaration and doctype an export puts in front of it.
 *
 * Neither is content, and the HTML reader would otherwise meet `<?xml …?>` as a
 * tag it does not know.
 *
 * @param content - The `<content>` element's text.
 * @returns The note's markup.
 */
const enmlBody = (content: string): string =>
  content
    .replace(/^\s*<\?xml[^>]*\?>/u, '')
    .replace(/^\s*<!DOCTYPE[^>]*>/iu, '')
    .trim();

/**
 * Every note in an export.
 *
 * A file that is not an export at all — no `<note>` in it — answers with nothing
 * rather than with one note made of XML, which is what the caller's "skipped"
 * list is for.
 *
 * @param enex - The file's text.
 * @returns One entry per note, in document order.
 */
export const readEnex = (enex: string): readonly EnexNote[] => {
  const notes: EnexNote[] = [];

  for (const match of enex.matchAll(NOTE)) {
    const body = match[1] as string;
    const content = textOf(body, 'content');
    /*
     * An empty `<content>` is an empty note, and the caller's rule for an empty
     * file applies to it: nothing is written for it and it is named in the plan.
     */
    const markup = enmlBody(content);
    const converted = markup === '' ? { title: '', body: '', kept: [] } : htmlToOrg(markup);
    const declared = textOf(body, 'title');
    /*
     * The HTML reader takes a page's first `<h1>` as the document's title — right
     * for an exported page, wrong here: an ENML note carries its own `<title>`,
     * and a heading inside it is a heading. So the stolen one goes back into the
     * body, and only a note Evernote left untitled is named by its first `<h1>`.
     */
    const restored =
      declared !== '' && converted.title !== '' ? `* ${converted.title}\n\n` : '';

    const kept: KeptLine[] = [...converted.kept];
    const assets: { readonly path: string; readonly name: string; readonly bytes: Uint8Array }[] = [];
    for (const resource of body.matchAll(RESOURCE)) {
      const asset = assetOf(resource[1] as string, assets.length);
      if (asset === null) {
        /* A resource nobody can read is still reported (`ADR-0075`). */
        kept.push({ line: 0, reason: 'packed', text: 'Evernote 附件（读不出内容）' });
        continue;
      }
      assets.push(asset);
    }

    /*
     * The attachments go at the foot of the note, as links.
     *
     * Where Evernote put them is not recoverable here: the place is an
     * `<en-media hash="…">` whose hash is the file's MD5, and the platform's
     * digest offers SHA, not MD5. Matching by order would be a guess, and a
     * picture in the wrong paragraph is worse than a picture listed at the end —
     * which is what the note says, in the note's own words.
     */
    /*
     * A plain relative link, not `file:`: the import pipeline resolves the
     * note's own links against the media it is going to write, and rewrites them
     * to the stored path (`ADR-0077`). Writing `file:` here would make the note
     * point at a path that only exists after the rewrite.
     */
    const footer = assets.map((asset) => `[[${asset.path}][${asset.name}]]`).join('\n');

    notes.push({
      note: {
        title: declared === '' ? converted.title : declared,
        body: `${restored}${converted.body}${footer === '' ? '' : `\n\n${footer}`}`,
        kept,
        ...(assets.length === 0 ? {} : { assets }),
      },
      tags: [...body.matchAll(elements('tag'))]
        .map((tag) => decodeEntities(tag[1] as string).trim())
        .filter((tag) => tag !== ''),
      created: textOf(body, 'created'),
    });
  }

  return notes;
};
