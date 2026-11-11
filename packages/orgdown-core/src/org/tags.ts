/**
 * Tag extraction.
 *
 * OrgDown recognises two spellings, because users arrive with both habits:
 *
 * * `#tag` — how Logseq, Notion and every chat app spell it, usable inline.
 * * `:tag:` — Org's native form, meaningful at the end of a headline.
 *
 * Both end up as `tag` tokens, so extraction and highlighting cannot drift
 * apart.
 */

import { tokenizeHeadlineFragment, tokenizeOrgLine } from './inline.ts';

/** Context a caller knows about the text it asks the tag reader to scan. */
export interface TagExtractionOptions {
  /**
   * Whether the first line is the text Org puts after an entry headline's stars.
   *
   * Journal entries are stored this way: the first line has no `*` in the
   * editable content, but `:tag:` at its end is still the headline's native tag
   * list. It is opt-in because ordinary prose ending in `:word:` is not a tag.
   */
  readonly firstLineIsHeadlineFragment?: boolean;
}

/** Characters trimmed when normalising a tag token. */
const TAG_TRIM_PATTERN = /^[#:]+|[#:]+$/g;

/**
 * Normalises a tag token to its bare name.
 *
 * Tag tokens always describe exactly one tag, which is guaranteed by the
 * tokenizer emitting one token per entry of an Org `:a:b:` list.
 *
 * @param token - Raw token text, e.g. `#project-a` or `:work:`.
 * @returns The bare tag name.
 */
export const normaliseTag = (token: string): string => token.replace(TAG_TRIM_PATTERN, '');

/**
 * Longest a tag name may be.
 *
 * A tag is a word somebody types and reads in a chip, not a sentence: past two
 * dozen characters it stops fitting anywhere it is shown.
 */
export const MAX_TAG_NAME_LENGTH = 24;

/**
 * A tag name, made fit to be written.
 *
 * Both halves of the same convenience: an agent that suggests `#间隔重复` and a
 * user who types `间隔 重复` should end up with the same thing in the file, so
 * the `#`/`:` spelling is stripped and whitespace — which a tag cannot contain —
 * becomes a dash. Nothing else is touched: a name is the user's word, and
 * rewriting it further would be renaming something nobody asked to rename.
 *
 * @param input - What a person or a prompt wrote.
 * @returns The bare name, or `''` when there is nothing to write.
 */
export const tagNameFrom = (input: string): string =>
  normaliseTag(input.trim())
    .replace(/\s+/gu, '-')
    .trim()
    .slice(0, MAX_TAG_NAME_LENGTH);

/**
 * Adds a tag to a headline's trailing Org tag list.
 *
 * The first line of a journal entry becomes an Org headline. Writing a tag as
 * `#tag` there would leave the document with two unrelated tag spellings, so a
 * tag written by the application joins the native `:a:b:` list instead.
 *
 * @param content - Entry or document text whose first line is the headline.
 * @param name - Bare tag name.
 * @returns The text with the tag added, or unchanged when it is already there.
 */
export const appendHeadlineTag = (content: string, name: string): string => {
  const bare = tagNameFrom(name);
  if (bare === '') {
    return content;
  }

  const newline = content.indexOf('\n');
  const first = newline === -1 ? content : content.slice(0, newline);
  const rest = newline === -1 ? '' : content.slice(newline);
  const existing = /([ \t]+):([^\s:]+(?::[^\s:]+)*):([ \t]*)$/u.exec(first);
  if (existing !== null) {
    const tags = (existing[2] ?? '').split(':').filter((tag) => tag !== '');
    if (tags.includes(bare)) {
      return content;
    }
    const next = first.replace(
      /([ \t]+):([^\s:]+(?::[^\s:]+)*):([ \t]*)$/u,
      (_match, spacing: string, list: string, trailing: string) =>
        `${spacing}:${[...list.split(':'), bare].join(':')}:${trailing}`,
    );
    return `${next}${rest}`;
  }

  const trimmed = first.replace(/[ \t]+$/u, '');
  const trailing = first.slice(trimmed.length);
  const next = trimmed === '' ? `:${bare}:${trailing}` : `${trimmed} :${bare}:${trailing}`;
  return `${next}${rest}`;
};

/**
 * Extracts every tag mentioned in a block of text.
 * @param text - Text to scan, typically one entry's content.
 * @param options - Context a caller knows about the text.
 * @returns Unique tag names, sorted.
 */
export const extractTags = (
  text: string,
  options: TagExtractionOptions = {},
): readonly string[] =>
  [...new Set(extractTagTokens(text, options).map((tag) => tag.name))].sort();

/**
 * The part of a tag that sits below a namespace, or `null` when it does not.
 *
 * Matching is by **segment**, not by characters: renaming `工作` renames `工作`
 * and `工作/项目A`, and leaves `工作笔记` alone. A prefix match would rename a
 * tag nobody asked about (`F-OE-010`).
 *
 * @param name - Tag the text carries.
 * @param namespace - Tag being renamed, lower-cased.
 * @returns The remainder (`''` for the tag itself), or `null` for no match.
 */
const underNamespace = (name: string, namespace: string): string | null => {
  const lower = name.toLowerCase();
  if (lower === namespace) {
    return '';
  }
  return lower.startsWith(`${namespace}/`) ? name.slice(namespace.length + 1) : null;
};

/**
 * Renames the tags on one line, leaving every other character alone.
 * @param line - Line of Org.
 * @param namespace - Tag being renamed, lower-cased.
 * @param replacement - New name.
 * @returns The line, rewritten only where a tag was.
 */
const renameTagsOnLine = (line: string, namespace: string, replacement: string): string => {
  const tokens = tokenizeOrgLine(line).filter((token) => token.kind === 'tag');
  if (tokens.length === 0) {
    return line;
  }

  /*
   * Rebuilt by position rather than by search-and-replace: a new name that
   * contains the old one (`工作` → `工作/新`) would otherwise be found again in
   * the text it just wrote.
   */
  let next = '';
  let cursor = 0;
  for (const token of tokens) {
    const raw = line.slice(token.start, token.end);
    const name = normaliseTag(raw);
    const remainder = underNamespace(name, namespace);
    const renamed =
      remainder === null ? raw : raw.replace(name, remainder === '' ? replacement : `${replacement}/${remainder}`);
    next += line.slice(cursor, token.start) + renamed;
    cursor = token.end;
  }

  return next + line.slice(cursor);
};

/**
 * Renames a tag wherever it is written (`F-OE-010`).
 *
 * Both spellings are handled, because both are tags: `#工作` and `:工作:`. A
 * namespace renames everything under it. Nothing outside a tag changes — not the
 * words around it, not the spacing, not the order — so a file that comes back
 * differs only where the user would expect it to.
 *
 * Nothing here knows about code blocks: a `#tag` inside one is a tag as far as
 * the vocabulary, the search and this function are concerned, because that is
 * already what the rest of the application believes.
 *
 * @param content - Whole document or note body.
 * @param from - Tag (or namespace) to rename.
 * @param to - New name.
 * @returns The text, with the tag renamed.
 */
export const renameTagsIn = (content: string, from: string, to: string): string => {
  const namespace = from.trim().toLowerCase();
  const replacement = to.trim();
  if (namespace === '' || replacement === '') {
    return content;
  }

  return content
    .split('\n')
    .map((line) => renameTagsOnLine(line, namespace, replacement))
    .join('\n');
};

/** A tag together with the exact way it was written. */
export interface OrgTagToken {
  /** Bare tag name, e.g. `work`. */
  readonly name: string;
  /**
   * The exact spelling found in the text, e.g. `#work` or `:work`.
   *
   * For the Org list form the trailing colon belongs to the list rather than
   * the tag, so the token is `:work` — a real substring of the line and
   * therefore something a search will match.
   */
  readonly token: string;
}

/**
 * Extracts every tag with its original spelling.
 *
 * The spelling matters for retrieval: `#work` and `:work:` are the same tag but
 * only one of them is what a given entry actually contains, so anything that
 * offers to filter by a tag needs to know which to search for.
 *
 * @param text - Text to scan.
 * @param options - Context a caller knows about the text.
 * @returns Tag names and tokens, first-seen order.
 */
export const extractTagTokens = (
  text: string,
  options: TagExtractionOptions = {},
): readonly OrgTagToken[] => {
  const tags: OrgTagToken[] = [];
  const seen = new Set<string>();

  for (const [lineIndex, line] of text.split('\n').entries()) {
    const tokens =
      options.firstLineIsHeadlineFragment === true && lineIndex === 0
        ? tokenizeHeadlineFragment(line)
        : tokenizeOrgLine(line);
    for (const token of tokens) {
      if (token.kind !== 'tag') {
        continue;
      }
      const raw = line.slice(token.start, token.end);
      const name = normaliseTag(raw);
      if (name === '' || seen.has(name)) {
        continue;
      }
      seen.add(name);
      tags.push({ name, token: raw });
    }
  }

  return tags;
};
