/**
 * A group of notes as an archive, one file each (`F-OI-001` AC6).
 *
 * The other way out of this application is **one document**: every note the
 * screen holds, rendered into a single file, which is what people send to each
 * other. This is the other shape the same acceptance criterion asks for — a zip
 * in which each note is its own file — and it exists for the reader who wants
 * the notes *back* rather than a report: a folder they can open in an editor, a
 * script they can run over, or a set of Markdown files to hand to something else.
 *
 * Two decisions are the whole of it, and both are about names:
 *
 * * **A file is named after the note.** The title is what a person recognises;
 *   the slug is an address, and an address is not something to read (`ADR-0083`
 *   says the same thing about opening a note). Characters no file name may hold
 *   on any platform this ships to become `-`, so an exported note can be opened
 *   everywhere rather than only where it was written.
 * * **Two notes with the same title both survive.** The second is numbered, the
 *   way a file manager numbers them, because the alternative — one silently
 *   overwriting the other — would lose a note in the act of exporting it.
 */

import type { ExportedNote } from './bundle.ts';
import { buildHtmlDocument } from './document.ts';
import { escapeHtml } from './html.ts';
import { orgToHtml } from './html.ts';
import { DEFAULT_EXPORT_LAYOUT, type ExportLayout } from './layout.ts';
import { markdownBlock } from './markdown.ts';
import { zipEntries, type ZipEntry } from './zip.ts';

/** What a note looks like when it is a file of its own. */
export type NoteArchiveFormat = 'markdown' | 'html';

/** How the archive is written, and what each file is called. */
export interface NoteArchiveOptions {
  /** Which of the two shapes each file takes. */
  readonly format: NoteArchiveFormat;
  /** Folder inside the archive, or `''`/absent for the top level. */
  readonly folder?: string;
  /** Page settings for the HTML shape (`F-OI-002`). */
  readonly layout?: ExportLayout;
}

/** The extension each shape takes. */
const EXTENSIONS: Readonly<Record<NoteArchiveFormat, string>> = {
  markdown: 'md',
  html: 'html',
};

/**
 * One note as a Markdown document.
 *
 * The note is the document here, so its title is the `#` and its own headings
 * start one level in — where in the *bundle* export the same note is a section
 * (`##`) inside somebody else's document and its headings start two levels in.
 * The difference is not cosmetic: a file that opened with two titles would be a
 * file that says the same thing twice.
 *
 * @param note - The note to render.
 * @returns The file's text.
 */
export const noteAsMarkdown = (note: Pick<ExportedNote, 'title' | 'body'>): string => {
  const lines = [`# ${note.title}`, ''];
  if (note.body !== '') {
    const block = markdownBlock(note.body, { headingOffset: 1 });
    lines.push(...block.lines, ...block.definitions, '');
  }
  return lines.join('\n').trimEnd().concat('\n');
};

/**
 * One note as an HTML document.
 *
 * @param note - The note to render.
 * @param layout - Theme and page settings (`F-OI-002`).
 * @returns A complete HTML document.
 */
export const noteAsHtml = (
  note: Pick<ExportedNote, 'title' | 'body'>,
  layout: ExportLayout,
): string =>
  buildHtmlDocument({
    title: note.title,
    /*
     * The note's title is the document's heading here, so the note's own headings
     * start one level in — a `*` section is an `<h2>` under an `<h1>`, which is
     * the level it is *inside*.
     */
    body: `<h1>${escapeHtml(note.title)}</h1>\n${orgToHtml(note.body, { headingOffset: 1 })}`,
    layout,
  });

/**
 * Punctuation no file name may hold.
 *
 * The Windows set, because it is the strictest of the three platforms this ships
 * to: a name that is legal on macOS and not on Windows is a file somebody cannot
 * open.
 */
const UNSAFE = /[\\/:*?"<>|]/u;

/**
 * Whether a character is one no file name may hold anywhere.
 *
 * Control characters are tested by code point rather than as a range in the
 * pattern: they are a *property* of a character, and a regular expression that
 * spells them out is a regular expression with control characters in it.
 *
 * @param character - One character of a title.
 * @returns `true` when a file name may not contain it.
 */
const isUnsafeCharacter = (character: string): boolean => {
  const code = character.codePointAt(0) ?? 0;
  return code < 0x20 || code === 0x7f || UNSAFE.test(character);
};

/**
 * How long a name may be before the extension.
 *
 * Not a filesystem limit (those are bytes, and usually 255): a limit on how much
 * of a sentence becomes a file name. A title long enough to hit this is a title
 * somebody wrote as a sentence, and the first ninety-six characters of it are
 * still recognisably that sentence.
 */
const MAX_NAME = 96;

/** A title as a file name: legal everywhere, and not a line of whitespace. */
const cleanName = (title: string): string =>
  [...title]
    .map((character) => (isUnsafeCharacter(character) ? '-' : character))
    .join('')
    .replace(/\s+/gu, ' ')
    /* A name may not start or end with a dot or a space: some systems drop them. */
    .replace(/^[.\s]+/u, '')
    .slice(0, MAX_NAME)
    .replace(/[.\s]+$/u, '');

/**
 * The file each note takes, in the order the notes are given.
 *
 * @param notes - The notes, in the order they should appear.
 * @param extension - The extension every file takes, without the dot.
 * @returns One file name per note.
 */
export const noteFileNames = (
  notes: readonly Pick<ExportedNote, 'title'>[],
  extension: string,
): readonly string[] => {
  const used = new Map<string, number>();

  return notes.map((note, index) => {
    /* A note with no title at all is still a note, and still gets a file. */
    const named = cleanName(note.title) === '' ? `note-${index + 1}` : cleanName(note.title);
    /*
     * Case is folded when comparing: a folder may not hold `Notes.md` and
     * `notes.md`, and an export that produced both would be an export that
     * failed on somebody's laptop and worked on somebody else's.
     */
    const key = `${named}.${extension}`.toLowerCase();
    const seen = used.get(key) ?? 0;
    used.set(key, seen + 1);
    return seen === 0 ? `${named}.${extension}` : `${named} ${seen + 1}.${extension}`;
  });
};

/**
 * Packs the notes of a bundle into an archive, one file each.
 *
 * Journal entries are not included: this archive is the *notes* as files, and a
 * bundle that also held entries is the caller saying what it had, not what it
 * wants ([`exportToMarkdown`](./markdown.ts) is the one that writes both).
 *
 * @param bundle - What would be exported. Only its notes are used, and a caller
 *   may hold more about a note than this knows (`slug`, for one) — the archive
 *   needs a title and a body's worth of text, and nothing else.
 * @param options - How each note is rendered, and what it is called.
 * @returns The archive's bytes.
 */
export const exportNoteArchive = async <Note extends Pick<ExportedNote, 'title' | 'body'>>(
  bundle: { readonly notes: readonly Note[] },
  options: NoteArchiveOptions,
): Promise<Uint8Array> => {
  const extension = EXTENSIONS[options.format];
  const names = noteFileNames(bundle.notes, extension);
  const prefix = options.folder === undefined || options.folder === '' ? '' : `${options.folder}/`;
  const encoder = new TextEncoder();
  const layout = options.layout ?? DEFAULT_EXPORT_LAYOUT;
  const entries: ZipEntry[] = bundle.notes.map((note, index) => ({
    path: `${prefix}${names[index] ?? `note-${index + 1}.${extension}`}`,
    bytes: encoder.encode(
      options.format === 'markdown' ? noteAsMarkdown(note) : noteAsHtml(note, layout),
    ),
  }));

  return zipEntries(entries);
};
