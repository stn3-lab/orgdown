import { noteSlug } from '../notes/paths.ts';
import { foldForMatch } from '../text/fold.ts';
import { namedBlocks } from './blocks.ts';
import { parseInlineLink } from './inline.ts';

/**
 * OrgDown references (`F-OE-001`, `F-OE-009`).
 *
 * A reference is a stable URI such as `orgdown://journal/<id>`. It may appear
 * bare — that is what the copy-reference action puts on the clipboard — or
 * wrapped in Org link syntax, `[[orgdown://journal/<id>][label]]`. Both forms
 * are recognised, because a user pasting a copied reference should not have to
 * know which shape the application prefers.
 */

/** Kinds of target a reference can point at. */
export type ReferenceKind = 'journal' | 'note';

/**
 * Matches a reference anywhere in text.
 *
 * Anchored on the scheme so it cannot pick up arbitrary URLs, and kept
 * case-insensitive so a hand-typed reference still resolves.
 *
 * The id and the anchor accept any letter or digit, not just ASCII: a note
 * titled in Chinese gets a Chinese slug, and a reference to it has to be
 * recognised — a link the application itself writes is the one case that must
 * never fail to parse.
 *
 * The optional `#anchor` names a section inside the target (`F-OE-009`): a
 * reference to a note is a reference to the whole note, and a reference to
 * `…/reading#interval-repetition` is a reference to one heading of it.
 */
const REFERENCE_PATTERN =
  /orgdown:\/\/[a-z][a-z0-9-]*\/[\p{L}\p{N}][\p{L}\p{N}._-]*(?:#[\p{L}\p{N}][\p{L}\p{N}._-]*)?/giu;

/** An inline Org link, in the shape {@link parseInlineLink} reads back. */
const LINK_PATTERN = /\[\[[^\]]+\](?:\[[^\]]*\])?\]/g;

/** Punctuation that ends a sentence rather than a reference. */
const TRAILING_PUNCTUATION = /[.,;:!?]+$/;

/**
 * Builds the reference for a journal entry.
 * @param id - Entry identifier.
 * @returns The reference URI.
 */
export const journalReference = (id: string): string => `orgdown://journal/${id}`;

/**
 * Extracts every OrgDown reference in a block of text.
 *
 * Duplicates collapse, because an entry that mentions the same target twice is
 * still one backlink.
 *
 * @param text - Text to scan.
 * @returns Unique references in the order they appear.
 */
export const extractReferences = (text: string): readonly string[] => {
  const found = new Set<string>();
  for (const match of text.matchAll(REFERENCE_PATTERN)) {
    found.add(match[0].replace(TRAILING_PUNCTUATION, ''));
  }
  return [...found];
};

/**
 * Every reference in a block of text, in both the forms people write
 * (`ADR-0151`), for the callers that only want the targets.
 *
 * The string half of {@link referencesInText}: a caller building an index of
 * "what does this document point at" wants the targets, and asking for the
 * positions to throw them away is how two scans of the same text start to
 * disagree. Duplicates collapse, exactly as they do in {@link extractReferences}.
 *
 * @param text - Text to scan.
 * @param notes - Every note in the workspace, for resolving a written name
 *   (`ADR-0153`); omitted means a name is only ever its own slug.
 * @returns Unique references, in the order they appear.
 */
export const extractReferencesInText = (
  text: string,
  notes: readonly NoteIdentity[] = [],
): readonly string[] =>
  [...new Set(referencesInText(text, notes).map((occurrence) => occurrence.reference))];

/** One reference as it was written, and where. */
export interface ReferenceOccurrence {
  /** The reference itself, without the punctuation that ended the sentence. */
  readonly reference: string;
  /** Offset of its first character within the text that was scanned. */
  readonly index: number;
}

/**
 * Every reference in a block of text, with its position.
 *
 * The same pattern {@link extractReferences} uses, and for the same reason the
 * two live together: a link graph answers "which documents point here", and
 * `F-OE-009`'s backlinks also answer *where* — which needs the offset, not just
 * the text. Duplicates are kept: two links to the same note are two places it
 * was mentioned.
 *
 * @param text - Text to scan.
 * @returns The occurrences, in document order.
 */
export const referenceOccurrences = (text: string): readonly ReferenceOccurrence[] =>
  [...text.matchAll(REFERENCE_PATTERN)].map((match) => ({
    reference: match[0].replace(TRAILING_PUNCTUATION, ''),
    index: match.index ?? 0,
  }));

/**
 * The line a document position falls on.
 *
 * Zero-based, and counted by newlines — the same convention the editor and the
 * outline use (`ADR-0060`), so "the line this link is on" means one thing.
 *
 * @param text - The document that was scanned.
 * @param index - Offset within it.
 * @returns Zero-based line index.
 */
export const lineOfOffset = (text: string, index: number): number => {
  const upTo = text.slice(0, Math.max(0, Math.min(index, text.length)));
  return upTo.split('\n').length - 1;
};

/**
 * The text of one line.
 *
 * @param text - The document.
 * @param line - Zero-based line index.
 * @returns The line, without its newline; `''` when the line does not exist.
 */
export const lineTextOf = (text: string, line: number): string => text.split('\n')[line] ?? '';

/** A parsed reference. */
export interface ParsedReference {
  readonly kind: ReferenceKind;
  /** Identifier of the target. */
  readonly id: string;
  /**
   * Section inside the target, when the reference names one.
   *
   * Always `null` for a journal entry: an entry is a paragraph, and a
   * paragraph does not have sections.
   */
  readonly anchor: string | null;
}

/**
 * Parses a reference into its parts.
 * @param reference - Reference URI.
 * @returns The kind, id and anchor, or `null` when the reference is not one we handle.
 */
export const parseReference = (reference: string): ParsedReference | null => {
  const match = /^orgdown:\/\/([a-z][a-z0-9-]*)\/([^#]+)(?:#(.+))?$/i.exec(reference);
  if (match === null) {
    return null;
  }
  const kind = match[1].toLowerCase();
  if (kind !== 'journal' && kind !== 'note') {
    // Unknown families are ignored rather than guessed at; a later version can
    // add them without this becoming a silent mis-parse.
    return null;
  }
  const anchor = match[3] ?? null;

  return { kind, id: match[2], anchor: kind === 'note' ? anchor : null };
};

/**
 * Builds the reference for a note.
 * @param slug - Note slug.
 * @param anchor - Section inside the note, when the reference names one.
 * @returns The reference URI.
 */
export const noteReference = (slug: string, anchor?: string): string =>
  anchor === undefined ? `orgdown://note/${slug}` : `orgdown://note/${slug}#${anchor}`;

/**
 * Canonical identity of a document in the link graph (`F-OE-009`).
 *
 * Namespaced because a journal entry and a note live in different spaces — an
 * entry is addressed by its `:ID:`, a note by its file name — so a graph keyed
 * by the bare id would let `orgdown://note/6f1c…` land on whichever of the two
 * happened to share the name.
 *
 * @param kind - Family the document belongs to.
 * @param id - Entry identifier or note slug.
 * @returns The identity used as a graph key.
 */
export const documentId = (kind: ReferenceKind, id: string): string => `${kind}:${id}`;

/**
 * Splits a graph identity back into its parts.
 * @param value - Identity such as `journal:6f1c…`.
 * @returns The kind and id, or `null` when the value is not one we handle.
 */
export const parseDocumentId = (value: string): ParsedReference | null => {
  const separator = value.indexOf(':');
  if (separator <= 0) {
    return null;
  }

  const kind = value.slice(0, separator).toLowerCase();
  const id = value.slice(separator + 1);
  if ((kind !== 'journal' && kind !== 'note') || id === '') {
    return null;
  }

  // A graph identity names a document, not a section: an anchor belongs to a
  // reference, and the graph is deliberately note-level.
  return { kind, id, anchor: null };
};

/**
 * The note name a link target spells, when it spells one (`ADR-0151`).
 *
 * Org's own links are `[[target]]`, and the target people write for a document
 * of their own is **its name** — `[[间隔重复]]`, not a URI. This application
 * writes `orgdown://note/<slug>` because a name is not an address; but a vault
 * written in Emacs is full of the other form, and reading only our own would
 * leave half of somebody's links invisible: no backlink, nothing to click, and
 * `findPhraseOccurrences` skipping them as "already a link" (`F-OE-009`).
 *
 * So this answers **which targets are names**: a name has no scheme (`https:`,
 * `file:`, `mailto:`, our own `orgdown:`), is not one of Org's internal forms
 * (`*Heading` is a headline search, `#custom-id` an id), and is not a path
 * (`attachments/x.png`). Everything else is somebody's other syntax and stays
 * text, which is what it is today.
 *
 * Resolving the name to a document is the caller's job: a name becomes a slug
 * with `noteSlug`, and **whether that slug exists** is known only to whoever
 * holds the workspace.
 *
 * @param target - A link's target, as written.
 * @returns The name, or `null` when the target is some other kind of address.
 */
export const noteNameOfTarget = (target: string): string | null => {
  const name = target.trim();
  if (name === '' || name.startsWith('*') || name.startsWith('#') || name.includes('/')) {
    return null;
  }
  /*
   * A scheme is letters, digits, `+`, `.` or `-` followed by a colon — and only
   * at the very start counts, so a title with a colon later in it is still a
   * name. (`笔记: 草稿` starts with a non-ASCII letter and is therefore a name.)
   */
  return /^[a-z][a-z0-9+.-]*:/iu.test(name) ? null : name;
};

/** One note's identity, as much of it as resolving a written name needs. */
export interface NoteIdentity {
  /** File name without `.org`, which is also the note's address (`ADR-0049`). */
  readonly slug: string;
  /** `#+TITLE:`, or the file name when the file declares none. */
  readonly title: string;
  /** `#+SUBTITLE:`, when the note declares one. */
  readonly subtitle?: string | null;
  /**
   * The other names the note answers to (`F-OE-009` US4, `ADR-0196`).
   *
   * A claim, like the title: a name two notes claim resolves to nobody, and it
   * does not matter whether the second one claimed it as a title or as an alias.
   */
  readonly aliases?: readonly string[];
}

/**
 * The note a name written in a link points at (`ADR-0153`).
 *
 * A name can be two things, and they are tried in this order:
 *
 * 1. **the file this application would give it** — `noteSlug(name)`, so
 *    `[[Reading notes]]` and `notes/reading-notes.org` are one thing;
 * 2. **a note that says it is called that** — its `#+TITLE:` or one of its
 *    `#+ALIASES:`, compared trimmed and case-insensitively (`F-OE-009`
 *    AC-OE-009.1 and `AC-OE-009.5`: a name and an alias both point at the
 *    document they name).
 *
 * The order is the point: a slug is an address and a title is a claim, and where
 * both exist the address wins — that is the note the application itself would
 * have linked to when it wrote the link.
 *
 * **Titles and aliases are one pool**, not two: a name one note uses as a title
 * and another claims as an alias is a question, and a resolver that answered it
 * by preferring titles would be inventing a decision the text did not make. A
 * name several notes claim resolves to nobody — the link keeps the address it
 * had before there was any note at all (`ADR-0061`: a dangling reference is said
 * out loud rather than guessed at).
 *
 * @param notes - Every note in the workspace.
 * @param name - The name as written in the link.
 * @returns The slug to address — the name's own slug when nothing claims it.
 */
export const resolveNoteSlug = (notes: readonly NoteIdentity[], name: string): string => {
  const slug = noteSlug(name);
  const bySlug = notes.find((note) => note.slug.toLowerCase() === slug.toLowerCase());
  if (bySlug !== undefined) {
    return bySlug.slug;
  }

  /*
   * Compared **folded** (`ADR-0171`, `ADR-0179`): the reader may have typed the
   * space their input method inserted (`间隔 重复`), a full-width colon, or a
   * different case. The switcher, the `[[` selector and the tag dialogs have
   * folded what is typed since `ADR-0179`; a name written into the text and
   * resolved later has to be the same lookup, or a link the selector offered
   * would not work once it was written down.
   */
  const folded = foldForMatch(name);
  const claimed = notes.filter(
    (note) =>
      foldForMatch(note.title) === folded ||
      (note.aliases ?? []).some((alias) => foldForMatch(alias) === folded),
  );
  const [only] = claimed;
  return claimed.length === 1 && only !== undefined ? only.slug : slug;
};

/**
 * The names a document claims for itself, ready to be looked up (`ADR-0018`).
 *
 * A `#+NAME:` block and a `[[name]]` link share one namespace, and Org compares
 * them the way it compares anything a person typed: `#+NAME: Reading` and
 * `[[reading]]` name the same block. Every surface that has to answer "is this
 * name already taken by a block of this document" — the reading surface, the
 * editor's live preview, the link graph, the exporter — asks it through here, so
 * they cannot disagree about who owns a name.
 *
 * @param text - The whole document.
 * @returns The block names, trimmed and lower-cased, for membership tests.
 */
export const namedBlockNames = (text: string): ReadonlySet<string> =>
  new Set(namedBlocks(text).map((block) => block.name.trim().toLowerCase()));

/**
 * Every reference in a block of text, in both the forms people write
 * (`ADR-0151`).
 *
 * `referenceOccurrences` answers for this application's own form
 * (`orgdown://…`); this answers for **that plus** an Org link whose target is a
 * document's name (`[[间隔重复]]`). Callers that ask "what does this text point
 * at" — the link graph, the query engine, the neighbourhood walk, the line a
 * link is on — want this one, so that a vault written in Emacs reads the same
 * here as it does there.
 *
 * The two scans cannot overlap: `noteNameOfTarget` refuses anything with a
 * scheme, so `orgdown://…` is only ever found by the first.
 *
 * @param text - Text to scan.
 * @param notes - Every note in the workspace, so a name finds the note whose
 *   title is that name (`ADR-0153`). Omitted by a caller that has no workspace
 *   to consult, and then a name is only ever its own slug.
 * @returns The occurrences, in document order.
 */
export const referencesInText = (
  text: string,
  notes: readonly NoteIdentity[] = [],
): readonly ReferenceOccurrence[] => {
  const occurrences: ReferenceOccurrence[] = [...referenceOccurrences(text)];
  /*
   * A `#+NAME:` block of this document wins the name it was given (`ADR-0018`),
   * exactly as the reading surface and the exporter decide it: `[[foo]]` next to
   * `#+NAME: foo` points at that block, not at a note called foo.
   */
  const blockNames = namedBlockNames(text);

  for (const match of text.matchAll(LINK_PATTERN)) {
    const link = parseInlineLink(match[0]);
    if (link === null) {
      continue;
    }
    const name = noteNameOfTarget(link.target);
    if (name === null) {
      continue;
    }
    if (blockNames.has(name.toLowerCase())) {
      continue;
    }
    /*
     * The name becomes the note that answers to it — by address first, then by
     * title (`ADR-0153`) — and its own slug when nobody does.
     */
    occurrences.push({ reference: noteReference(resolveNoteSlug(notes, name)), index: match.index });
  }

  return occurrences.sort((left, right) => left.index - right.index);
};
