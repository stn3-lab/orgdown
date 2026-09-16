/**
 * Reading OPML into Org (`F-DP-006` US1 AC4, `ADR-0079`).
 *
 * OPML is an outline format — a tree of `<outline>` elements — which makes it the
 * one import with nothing to interpret: the tree *is* Org's shape, and how deep
 * an element sits is how many stars its heading gets.
 *
 * What is read, and why:
 *
 * * `text` (or `title`, which some writers use instead) is the heading;
 * * `_note` is the text under it — OPML's own convention for a note;
 * * `xmlUrl` (a feed) and `htmlUrl` (a page) become links under the heading,
 *   because in an outline of subscriptions the attribute *is* the content;
 * * `<head><title>` names the note, so its first heading does not have to.
 *
 * An attribute nobody reads — `type`, a drag-and-drop id, a version — is left
 * where it is rather than guessed at, and reported once for the document.
 */

import type { ImportedMarkdown, KeptLine } from './markdown.ts';
import { decodeEntities, tokenizeHtml } from './html.ts';

/** The document's own title, in the header OPML puts before its body. */
const HEAD_TITLE = /<title\b[^>]*>([\s\S]*?)<\/title>/iu;

/** Attributes that are content, or that say nothing worth carrying. */
const READ = new Set(['text', 'title', '_note', 'xmlurl', 'htmlurl', 'type']);

/**
 * Converts an OPML outline into an Org note.
 *
 * @param opml - The file's text.
 * @returns The title, the Org body, and what was left alone.
 */
export const opmlToOrg = (opml: string): ImportedMarkdown => {
  const kept: KeptLine[] = [];
  const out: string[] = [];
  /** The outlines still open: nesting is a stack, never a counter. */
  let depth = 0;
  let line = 0;
  let unread: string | null = null;

  for (const token of tokenizeHtml(opml)) {
    if (token.kind === 'text') {
      continue;
    }
    if (token.name !== 'outline') {
      continue;
    }
    line += 1;

    if (token.kind === 'close') {
      depth = Math.max(0, depth - 1);
      continue;
    }

    const { attrs } = token;
    const text = (attrs.text ?? attrs.title ?? '').trim();
    const note = (attrs._note ?? '').trim();
    const feed = (attrs.xmlurl ?? '').trim();
    const page = (attrs.htmlurl ?? '').trim();
    const unknown = Object.keys(attrs).find((name) => !READ.has(name));
    unread ??= unknown ?? null;

    if (text !== '') {
      out.push(`${'*'.repeat(depth + 1)} ${text}`);
    }
    for (const body of [note, feed === '' ? '' : `[[${feed}]]`, page === '' ? '' : `[[${page}]]`]) {
      if (body !== '') {
        out.push(body);
      }
    }

    if (!token.selfClosing) {
      depth += 1;
    }
  }

  if (unread !== null) {
    kept.push({ line, reason: 'html', text: `outline 上的 ${unread} 没有被读取` });
  }

  const head = HEAD_TITLE.exec(opml);
  const title = head === null ? '' : decodeEntities((head[1] ?? '').trim()).trim();
  return { title, body: out.join('\n').replace(/\n{3,}/gu, '\n\n').trim(), kept };
};
