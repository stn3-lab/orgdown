/**
 * Bringing somebody's existing notes in (`F-DP-006` US1, `ADR-0075`, `ADR-0079`).
 *
 * The conversion itself lives in `@orgdown/orgdown-import`, because it is about
 * a foreign format rather than about this application. What belongs here is the
 * part that needs to know what a *note* is:
 *
 * * a **title**: whatever the file said, or its own name — a note whose title is
 *   `未命名` is a note nobody can find again;
 * * a **format** decides the reader: Markdown is read as Markdown, an exported
 *   `.html` page as HTML, an `.opml` outline as OPML (`ADR-0079`), and anything
 *   else as itself;
 * * plain text is **not converted**: a `.txt` file was not written in Markdown,
 *   and rewriting its `**stars**` would be us inventing markup the author never
 *   used;
 * * an empty file is **skipped and named**, rather than imported as a note with
 *   nothing in it;
 * * a **folder** is read as one, and the pictures it holds are copied into the
 *   workspace with the notes that point at them (`ADR-0077`) — a note that
 *   arrives with a broken image link has arrived half-broken.
 */

import {
  docxToOrg,
  htmlToOrg,
  markdownToOrg,
  notionZipToNotes,
  opmlToOrg,
  readEnex,
  type ImportedMarkdown,
  type KeptLine,
} from '@orgdown/orgdown-import';

/** One file the user chose, as the browser hands it over. */
export interface ImportSource {
  /** The file's name, with its extension; what an unnamed note is called. */
  readonly name: string;
  /**
   * Where it sits in what the user chose.
   *
   * A folder picker hands over `notes/day/one.md`; a file picker hands over the
   * name alone. It is what a relative link inside the note is resolved against,
   * so it is the folder's answer, not the browser's.
   */
  readonly path: string;
  /** The text, for a document. Media files come through {@link ImportMedia}. */
  readonly text: string;
  /**
   * The file's bytes, for a format that is a package rather than text.
   *
   * A `.docx` has no text until it is unpacked (`ADR-0091`), so the reader is
   * handed the file itself. A source with bytes is never "empty", however empty
   * its `text` field is.
   */
  readonly bytes?: Uint8Array;
}

/** A file the import will write, whether it came from the disk or a reader. */
export interface ImportMedia {
  /** Where it sits, relative to what the user chose. */
  readonly path: string;
  /** The file's name, for a link's label. */
  readonly name: string;
  /**
   * What to write, when nobody's disk produced it (`ADR-0106`).
   *
   * A picture inside an Evernote export never existed as a file: the reader
   * unpacked it, and the plan carries the bytes because there is no `File` for
   * the dialog to hand over afterwards.
   */
  readonly bytes?: Uint8Array;
}

/** One note an import would create. */
export interface ImportCandidate {
  /** The file it came from, so the preview can say which one. */
  readonly source: string;
  readonly title: string;
  readonly body: string;
  /** What the conversion could not read (`ADR-0075`). */
  readonly kept: readonly KeptLine[];
  /**
   * The media this note points at, by the path the source used.
   *
   * Resolved against the folder the note came from, so it matches an entry of
   * {@link ImportPlan.media} — which is how a picture arrives attached to the
   * note that mentions it rather than as a link into a folder that is not here.
   */
  readonly media: readonly string[];
}

/** What a plugin said about one file (`ADR-0163`). */
export type PluginReadOutcome =
  | { readonly kind: 'document'; readonly note: ImportedMarkdown }
  | { readonly kind: 'failed'; readonly message: string }
  | { readonly kind: 'none' };

/**
 * The plugin readers an import may use (`ADR-0163`).
 *
 * Two facts travel together and cannot drift: which extensions plugins are
 * offering (so the picker can accept them and the dialog knows which files to
 * hand over as bytes), and how to read one. `extensions` is empty when no plugin
 * reads anything, which is a workspace with no plugins.
 */
export interface ImportReaders {
  /** Extensions (with the dot) a plugin offers, lowercased. */
  readonly extensions: readonly string[];
  /** Reads one file through the plugin that claims it. */
  readonly read: (source: ImportSource) => Promise<PluginReadOutcome>;
}

/** What an import will create, and what it will leave alone. */
export interface ImportPlan {
  readonly candidates: readonly ImportCandidate[];
  /** Media to copy in, in the order it was found: only what a note points at. */
  readonly media: readonly ImportMedia[];
  /** Files that were empty, by name: nothing to import, and nothing to say. */
  readonly skipped: readonly string[];
  /** Media files nothing points at, by path: they are not copied. */
  readonly unused: readonly string[];
  /**
   * Files a plugin was asked to read and could not, with what it said
   * (`ADR-0163` §5).
   *
   * Separate from {@link ImportPlan.skipped} because they are different facts: an
   * empty file is nothing to say, and a reader that failed is a sentence somebody
   * needs — silently falling back to plain text would import a document as
   * rubble and never mention it.
   */
  readonly failed: readonly { readonly source: string; readonly message: string }[];
}

/** What Markdown is: everything else is taken as plain text. */
const MARKDOWN_EXTENSIONS = ['.md', '.markdown', '.mdown', '.mkd'];

/** What an exported page is. Both spellings are in the wild; `.xhtml` is not. */
const HTML_EXTENSIONS = ['.html', '.htm'];

/**
 * What an outline is.
 *
 * `.opml` only, and `.xml` deliberately **not**: a file called `.xml` may be
 * anything at all, and reading somebody's configuration file as an outline of
 * their notes is a worse answer than importing it as the text it is.
 */
const OPML_EXTENSIONS = ['.opml'];

/** Evernote's export: one file, a whole notebook (`ADR-0105`). */
const ENEX_EXTENSIONS = ['.enex'];

/**
 * A zip somebody exported from another application (`ADR-0107`).
 *
 * Notion's "Markdown & CSV" export is one, and it is the only zip this import
 * reads that is not a document format of its own. A zip with no Markdown in it
 * answers with no notes, which is how the plan says "there was nothing here".
 */
const ZIP_EXTENSIONS = ['.zip'];

/**
 * What a Word file is.
 *
 * A package, not a document: it is read from its bytes rather than from text
 * (`ADR-0091`), which is why the planner below is asynchronous.
 */
const DOCX_EXTENSIONS = ['.docx'];

/**
 * The formats this application reads itself (`ADR-0163`).
 *
 * The list is closed and it is what the dialog's picker accepts, which is why it
 * lives beside the readers rather than in the dialog: it would be the same fact
 * twice, and the second copy is the one that goes stale. `ADR-0125` §4 put the
 * everyday formats here and other people's formats behind plugins; this is the
 * first half of that decision, written where the readers are.
 *
 * A plugin may declare any of these and will never be asked for one: an
 * extension the application reads is read by the application, so enabling a
 * plugin can never take an offline reader away from the user.
 */
export const BUILT_IN_IMPORT_EXTENSIONS = [
  ...MARKDOWN_EXTENSIONS,
  ...HTML_EXTENSIONS,
  ...OPML_EXTENSIONS,
  ...ENEX_EXTENSIONS,
  ...ZIP_EXTENSIONS,
  ...DOCX_EXTENSIONS,
  // Plain text is read as itself rather than converted, but it *is* read here: a
  // plugin that claimed `.txt` would be promising a conversion this format
  // deliberately does not have (`ADR-0075`).
  '.txt',
];

/**
 * What a file has to look like to be media.
 *
 * The same list the reading surface renders (and a few it does not, like `.pdf`,
 * which is still a file somebody attached): what matters here is *is this a file
 * a note points at*, not what a `<video>` tag would do with it.
 */
const MEDIA_EXTENSIONS = [
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.avif',
  '.svg',
  '.bmp',
  '.mp3',
  '.m4a',
  '.aac',
  '.wav',
  '.ogg',
  '.opus',
  '.flac',
  '.mp4',
  '.m4v',
  '.mov',
  '.webm',
  '.pdf',
];

/**
 * A link to a file, as the converter writes one: `[[target]]` or
 * `[[target][label]]`.
 *
 * The separator belongs *inside* the optional group — `][` — because the
 * alternative is a pattern that looks right on a label-less link and matches
 * nothing at all on the ones with labels, which is most of them.
 */
const FILE_LINK = /\[\[([^\][]+)(?:\]\[([^\]]*))?\]\]/gu;

/**
 * A file's name without its extension.
 *
 * @param name - The file's name.
 * @returns The stem, or the name when it has no extension.
 */
export const stemOf = (name: string): string => name.replace(/\.[^./\\]+$/u, '').trim();

/**
 * The title an Org document declares, and what is left of it.
 *
 * A plugin answers with a **document** (`ADR-0163` §5), and a document names
 * itself the way every Org file here does: `#+TITLE:`. Lifting it out is the
 * same step the Markdown reader takes with front matter and the HTML reader with
 * `<title>` — a note whose title stayed inside its body would have two titles,
 * and it would be named after the file instead of after what the plugin knew.
 *
 * @param text - The document.
 * @returns Its title (`''` when it declares none) and the body without it.
 */
export const liftTitle = (text: string): { readonly title: string; readonly body: string } => {
  const lines = text.split('\n');
  const index = lines.findIndex((line) => /^#\+TITLE:/iu.test(line));
  if (index === -1) {
    return { title: '', body: text.trim() };
  }
  const title = (lines[index] ?? '').replace(/^#\+TITLE:\s*/iu, '').trim();
  return {
    title,
    body: [...lines.slice(0, index), ...lines.slice(index + 1)]
      .join('\n')
      .replace(/^\n+/u, '')
      .trimEnd(),
  };
};

/**
 * A file's extension, lowercased and with the dot, or `''` when it has none.
 *
 * One spelling for the one fact: the picker, the plugin readers and this planner
 * all have to agree about what `.CSV` is, and three `toLowerCase()` calls in
 * three places is how they stop agreeing.
 *
 * @param name - The file's name.
 * @returns The extension, `''` when there is none.
 */
export const extensionOf = (name: string): string => {
  const cut = name.lastIndexOf('.');
  return cut <= 0 ? '' : name.slice(cut).toLowerCase();
};

/**
 * Where a relative link points, as a path inside what the user chose.
 *
 * `..` is honoured because Markdown uses it, and a path that climbs above the
 * chosen folder is answered with `null` rather than with something invented:
 * importing a file from outside the folder the user picked is not this
 * feature's business.
 *
 * @param from - The folder of the file the link is written in, as a path.
 * @param target - The link's target, as it was written.
 * @returns The folder-relative path, or `null`.
 */
export const resolveRelative = (from: string, target: string): string | null => {
  const raw = target.trim().replace(/^\.\//u, '');
  /*
   * A link encodes what a file name may not contain: a Notion export writes
   * `My Page%20abc…/image.png` for a folder with a space in it, and the file on
   * disk is `My Page abc…/image.png`. A bare `%` that is not an escape stays as
   * it is rather than throwing.
   */
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    // Not percent-encoding: the path is what it says.
  }
  const segments = `${from === '' ? '' : `${from}/`}${decoded}`.split('/');
  const walked: string[] = [];
  for (const segment of segments) {
    if (segment === '' || segment === '.') {
      continue;
    }
    if (segment === '..') {
      if (walked.length === 0) {
        return null;
      }
      walked.pop();
      continue;
    }
    walked.push(segment);
  }
  return walked.length === 0 ? null : walked.join('/');
};

/** The folder a file sits in, as a path, or `''` at the top. */
const folderOf = (path: string): string => {
  const cut = path.lastIndexOf('/');
  return cut === -1 ? '' : path.slice(0, cut);
};

/** Whether a name has one of these extensions. */
const hasExtension = (name: string, extensions: readonly string[]): boolean =>
  extensions.some((extension) => name.toLowerCase().endsWith(extension));

/**
 * Reads one file with the reader its name asks for.
 *
 * The name is the whole decision, and it is the user's own: a file called
 * `page.html` is a page somebody exported, and a file called `page.txt` is not a
 * page however much HTML it happens to contain. Everything that is not one of
 * the formats we read is carried across as it stands — see the file comment.
 *
 * @param source - The file, as the browser handed it over.
 * @param readers - The plugin readers, when a plugin may read what this is.
 * @returns What to create from it, why it could not be read, or `null` when no
 *   reader here knows the format (the caller falls back to plain text).
 */
const readAs = async (
  source: ImportSource,
  readers: ImportReaders | undefined,
): Promise<
  | { readonly kind: 'documents'; readonly documents: readonly ImportedMarkdown[] }
  | { readonly kind: 'failed'; readonly message: string }
  | null
> => {
  const { name, text } = source;
  if (hasExtension(name, DOCX_EXTENSIONS) && source.bytes !== undefined) {
    return { kind: 'documents', documents: [await docxToOrg(source.bytes)] };
  }
  if (hasExtension(name, MARKDOWN_EXTENSIONS)) {
    return { kind: 'documents', documents: [markdownToOrg(text)] };
  }
  if (hasExtension(name, HTML_EXTENSIONS)) {
    return { kind: 'documents', documents: [htmlToOrg(text)] };
  }
  if (hasExtension(name, OPML_EXTENSIONS)) {
    return { kind: 'documents', documents: [opmlToOrg(text)] };
  }
  /*
   * A notebook, not a document (`ADR-0105`): an Evernote export is one file
   * holding many notes, which is the one format here where a file is not a note.
   */
  if (hasExtension(name, ENEX_EXTENSIONS)) {
    return { kind: 'documents', documents: readEnex(text).map((entry) => entry.note) };
  }
  if (hasExtension(name, ZIP_EXTENSIONS) && source.bytes !== undefined) {
    return { kind: 'documents', documents: await notionZipToNotes(source.bytes) };
  }

  /*
   * A format this application does not read may still be one somebody's plugin
   * does (`ADR-0163`). The extension is offered by the reader, which already
   * knows which plugins are enabled and that a built-in never loses; here the
   * only question is what the plugin said.
   */
  if (readers !== undefined && readers.extensions.includes(extensionOf(name))) {
    const outcome = await readers.read(source);
    if (outcome.kind === 'document') {
      return { kind: 'documents', documents: [outcome.note] };
    }
    if (outcome.kind === 'failed') {
      return { kind: 'failed', message: outcome.message };
    }
  }
  return null;
};

/**
 * Plans the import of what the user chose.
 *
 * Nothing is written here: the caller shows this plan first, because a
 * conversion the user cannot see before it happens is a conversion they cannot
 * refuse.
 *
 * @param sources - The files, in the order they were chosen.
 * @param media - The files that are not documents, by folder-relative path.
 * @param readers - The plugin readers, when plugins offer any (`ADR-0163`).
 * @returns The notes to create, the media to copy, and what was left alone.
 */
export const planImport = async (
  sources: readonly ImportSource[],
  media: readonly ImportMedia[] = [],
  readers?: ImportReaders,
): Promise<ImportPlan> => {
  const candidates: ImportCandidate[] = [];
  const skipped: string[] = [];
  const failed: { source: string; message: string }[] = [];
  /** Media that could be meant, by folder-relative path. */
  const candidatesByPath = new Map<string, ImportMedia>(
    media.map((file) => [file.path, file] as const),
  );
  /** Files a reader unpacked, which are written like the folder's own. */
  const unpacked: ImportMedia[] = [];
  const referenced = new Set<string>();

  for (const source of sources) {
    const name = source.name.trim();
    /*
     * A file with no text is empty — unless it is a package, whose text is
     * nothing because its content is bytes (`ADR-0091`).
     */
    if (source.text.trim() === '' && source.bytes === undefined) {
      skipped.push(name);
      continue;
    }

    /*
     * A file may hold more than one note: a notebook export is one file and many
     * notes (`ADR-0105`), and every other reader here answers with one. The loop
     * that follows is the same work either way — the plan lists notes, not files.
     */
    const read = await readAs(source, readers);
    if (read !== null && read.kind === 'failed') {
      failed.push({ source: name, message: read.message });
      continue;
    }
    /*
     * No reader at all is still an answer: the file travels as the text it is,
     * which is what a `.txt` gets and what any unknown format got before plugins
     * could read one (`ADR-0075`).
     */
    const converted =
      read === null ? [{ title: '', body: source.text.trim(), kept: [] }] : read.documents;
    if (converted.length === 0) {
      skipped.push(name);
      continue;
    }

    /*
     * Files a reader unpacked are media like any other: they join the lookup the
     * note's own links are resolved against, so a note that links
     * `attachments/白板.png` finds the bytes its reader produced, and the import
     * writes them the way it writes a folder's picture.
     */
    for (const one of converted) {
      for (const asset of one.assets ?? []) {
        const path = `${folderOf(source.path)}${asset.path}`;
        if (candidatesByPath.has(path)) {
          continue;
        }
        const media = { path, name: asset.name, bytes: asset.bytes };
        candidatesByPath.set(path, media);
        unpacked.push(media);
      }
    }

    for (const one of converted) {
      /*
       * Which of the folder's media this note points at. Read out of the
       * *converted* body rather than out of the Markdown: the converter is what
       * decided `![alt](src)` is a link to a file, and a second reader of the same
       * syntax would be a second thing to keep in step (`ADR-0002`).
       */
      const folder = folderOf(source.path);
      const wanted: string[] = [];
      for (const match of one.body.matchAll(FILE_LINK)) {
        const path = resolveRelative(folder, match[1] as string);
        const file = path === null ? undefined : candidatesByPath.get(path);
        if (file === undefined || wanted.includes(file.path)) {
          continue;
        }
        wanted.push(file.path);
        referenced.add(file.path);
      }

      /*
       * A file with no heading and no front matter is named by its own file name:
       * that is what the author called it, and the alternative is a list of notes
       * called 未命名. A note *inside* a notebook is never named after the file,
       * though — the notebook's name is not the note's.
       */
      /*
       * A picture whose file *did* come along is no longer a thing to report:
       * the reader marks every Markdown image as "kept as a link" because it
       * cannot know whether the file exists, and this is the layer that does
       * (`ADR-0077`). What stays in the report is what is still true — a picture
       * nobody could find beside the note.
       */
      const reported = one.kept.filter((entry) => {
        if (entry.reason !== 'image') {
          return true;
        }
        const target = /\(([^)\s]+)/u.exec(entry.text)?.[1];
        if (target === undefined) {
          return true;
        }
        const resolved = resolveRelative(folder, target);
        return resolved === null || !wanted.includes(resolved);
      });

      const fallback = converted.length === 1 ? stemOf(name) : '';
      const title = one.title.trim() === '' ? fallback : one.title.trim();
      candidates.push({
        source: source.path,
        title: title === '' ? '未命名' : title,
        body: one.body,
        kept: reported,
        media: wanted,
      });
    }
  }

  return {
    candidates,
    /*
     * Only what a note points at, whether it came from the folder or out of a
     * reader: an export carries files nothing in it refers to, and copying those
     * would be copying somebody else's clutter (`ADR-0077`).
     */
    media: [...media, ...unpacked].filter((file) => referenced.has(file.path)),
    skipped,
    failed,
    /*
     * Media nobody points at is not copied: a vault's `assets/` folder can be
     * gigabytes, and an import is not a backup.
     */
    unused: media.filter((file) => !referenced.has(file.path)).map((file) => file.path),
  };
};

/**
 * Points a note's links at the attachments an import copied.
 *
 * @param body - The converted note.
 * @param notePath - The note's own path in the folder it came from.
 * @param copied - Source path → workspace attachment path.
 * @returns The body, with every copied media link rewritten.
 */
export const rewriteMediaLinks = (
  body: string,
  notePath: string,
  copied: ReadonlyMap<string, string>,
): string => {
  const folder = folderOf(notePath);
  return body.replace(FILE_LINK, (match, target: string, label: string | undefined) => {
    const path = resolveRelative(folder, target);
    const attachment = path === null ? undefined : copied.get(path);
    if (attachment === undefined) {
      return match;
    }
    return label === undefined || label === ''
      ? `[[file:${attachment}]]`
      : `[[file:${attachment}][${label}]]`;
  });
};

/**
 * Whether a file is media rather than a document (`ADR-0077`).
 *
 * @param name - The file's name.
 * @returns `true` when an import copies it instead of reading it.
 */
export const isMediaName = (name: string): boolean =>
  hasExtension(name, MEDIA_EXTENSIONS);

/**
 * What one candidate's report says, in one line.
 *
 * @param candidate - One planned note.
 * @returns A sentence, or `''` when there is nothing to report.
 */
export const describeKept = (candidate: ImportCandidate): string => {
  const html = candidate.kept.filter((entry) => entry.reason === 'html').length;
  const images = candidate.kept.filter((entry) => entry.reason === 'image').length;
  const dropped = candidate.kept.filter((entry) => entry.reason === 'dropped').length;
  const embedded = candidate.kept.filter((entry) => entry.reason === 'embedded').length;
  const packed = candidate.kept.filter((entry) => entry.reason === 'packed').length;
  const databases = candidate.kept.filter((entry) => entry.reason === 'database').length;
  const parts: string[] = [];
  if (packed > 0) {
    // Pictures inside a Word package, which this import does not take out
    // (`ADR-0091`): the words around them arrive, the files do not.
    parts.push(`${packed} 处图片或嵌入对象在文档包里，这次没有取出来`);
  }
  if (databases > 0) {
    // A Notion export's databases (`ADR-0107`): a table is not prose, and this
    // import does not guess at its columns.
    parts.push(`${databases} 个数据库（CSV）没有导入`);
  }
  if (dropped > 0) {
    parts.push(`${dropped} 处脚本或样式没有导入`);
  }
  if (embedded > 0) {
    parts.push(`${embedded} 处音视频或画布没有导入`);
  }
  if (html > 0) {
    parts.push(`${html} 处 HTML 原样保留`);
  }
  if (images > 0) {
    parts.push(`${images} 张图片只留了链接（文件没有复制）`);
  }
  return parts.join(' · ');
};
