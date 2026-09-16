/**
 * Reading Notion's "Markdown & CSV" export (`F-DP-006` US1 AC6, `ADR-0107`).
 *
 * A Notion export is a **zip**: one `<Page> <id>.md` per page at the root, a
 * folder of the same name beside it holding that page's files, the pages inside
 * it, and one `.csv` per database view. Two things follow, and they are the whole
 * of this reader:
 *
 * * the notes are the Markdown entries, converted by the same `markdownToOrg`
 *   the folder import uses — nothing here parses Markdown a second time;
 * * the files come out of the archive as **assets** (`ADR-0106`), so a note that
 *   points at `My Page abc…/image.png` finds the bytes its reader produced, and
 *   the import writes them beside the note exactly as it writes a folder's.
 *
 * What is done to the name is the one thing Notion makes necessary: every export
 * appends a 32-character id to a page's name — `间隔重复 1f2e…b3.md` — so the
 * note's title would be a title with a hash glued to it. The id is stripped from
 * the **title**, and the full path stays as the note's source (it is what the
 * page's own links are resolved against).
 *
 * A `.csv` is a **database**, not a page: a row of a table is not prose, and
 * turning one into an Org table is a decision about columns and types that this
 * import deliberately does not take. The database files are reported, by name.
 */

import { markdownToOrg, type ImportAsset, type ImportedMarkdown, type KeptLine } from './markdown.ts';
import { readZipEntries } from './zip-read.ts';

/** A page's export name: the author's words, then Notion's id. */
const NOTION_ID = /\s+[0-9a-f]{32}$/u;

/** Files an export carries that are not pages. */
const DATABASE = /\.csv$/iu;

/** A file that is a page, in the shape Notion writes. */
const PAGE = /\.md$/iu;

/** What the reader did with a file nobody asked it to import. */
const decoder = new TextDecoder();

/**
 * A page's name without Notion's id.
 *
 * @param path - The entry's path inside the archive.
 * @returns The name a person wrote.
 */
export const notionTitle = (path: string): string => {
  const name = path.slice(path.lastIndexOf('/') + 1);
  /* Any extension, not only `.md`: a database's `.csv` has one too. */
  const withoutExtension = name.replace(/\.[0-9a-z]+$/iu, '');
  return withoutExtension.replace(NOTION_ID, '').trim();
};

/**
 * Reads an export as notes.
 *
 * @param archive - The `.zip`'s bytes.
 * @returns One note per page, in the archive's own order, each carrying the
 *   files it points at.
 */
export const notionZipToNotes = async (
  archive: Uint8Array,
): Promise<readonly ImportedMarkdown[]> => {
  const entries = await readZipEntries(archive);
  const pages = [...entries.keys()].filter((path) => PAGE.test(path) && !path.endsWith('/'));
  const databases = [...entries.keys()].filter((path) => DATABASE.test(path) && !path.endsWith('/'));

  /*
   * Every file that is not a page travels as an asset, under the path the
   * archive gave it: that is the path the page's own links use, so the resolver
   * in the import planner finds it without a map (`ADR-0106`).
   */
  const assets: ImportAsset[] = [];
  for (const [path, bytes] of entries) {
    if (path.endsWith('/') || PAGE.test(path) || DATABASE.test(path)) {
      continue;
    }
    const name = path.slice(path.lastIndexOf('/') + 1);
    if (name === '') {
      continue;
    }
    assets.push({ path, name, bytes });
  }

  /* Every page is told about the databases, because the export is one export. */
  const noted: KeptLine[] = databases.map((path) => ({
    line: 0,
    reason: 'database',
    text: notionTitle(path),
  }));

  return pages.map((path) => {
    const bytes = entries.get(path) ?? new Uint8Array();
    const converted = markdownToOrg(decoder.decode(bytes));
    /* The name Notion wrote, without its id — unless the page titled itself. */
    const declared = converted.title.trim();
    return {
      title: declared === '' ? notionTitle(path) : declared,
      body: converted.body,
      kept: [...converted.kept, ...noted],
      ...(assets.length === 0 ? {} : { assets }),
    };
  });
};
