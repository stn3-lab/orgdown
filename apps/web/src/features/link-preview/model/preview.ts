import { parseReference } from '@orgdown/orgdown-core';
import type { LinkAction } from '@/shared/lib/org/classify-link';

/**
 * What a link points at, when there is something to show (`ADR-0056`).
 *
 * Only an internal reference is previewable: a web link's contents are not ours
 * to fetch, and an attachment is already drawn where it is written
 * (`F-CI-002`). A section is not part of the target — the preview shows the
 * document, and a document does not begin at its fourth heading.
 */
export interface PreviewTarget {
  /** Which family the document belongs to. */
  readonly kind: 'note' | 'journal';
  /** Entry identifier or note slug. */
  readonly id: string;
}

/**
 * Reads a link as something to preview.
 *
 * @param action - What the link means to the application.
 * @returns The target, or `null` when this link has nothing to show.
 */
export const previewTargetOf = (action: LinkAction): PreviewTarget | null => {
  if (action === null || action.kind !== 'internal') {
    return null;
  }
  const parsed = parseReference(action.reference);
  return parsed === null ? null : { kind: parsed.kind, id: parsed.id };
};

/**
 * How much of a document a preview shows.
 *
 * A preview answers "is this the note I meant", and stops being useful once it
 * is longer than the screen it floats over. Twelve lines is about a paragraph
 * and its heading; the cap on characters is what keeps one enormous paragraph
 * from filling the card.
 */
export const PREVIEW_MAX_LINES = 12;
export const PREVIEW_MAX_CHARS = 480;

/** The opening of a document, and whether anything was left out. */
export interface Excerpt {
  readonly text: string;
  readonly truncated: boolean;
}

/**
 * The beginning of a document's text.
 *
 * Leading blank lines go: a file that opens with three newlines still opens
 * with its first sentence. Trailing blank lines go too — they are the gap
 * before whatever comes next, and inside a card they are just space. Everything
 * else is kept exactly as written, because a preview that rewrote the text
 * would be showing a document that does not exist.
 *
 * @param text - The document's body or content.
 * @param title - What the card will call the document. A note's title is a
 *   keyword and never appears in its own body, so this changes nothing for a
 *   note. An entry's title **is** its first line, and a card that drew that line
 *   above the text and again inside it would be saying one sentence twice.
 * @returns What to draw, and whether the rest is elsewhere.
 */
export const excerptOf = (text: string, title = ''): Excerpt => {
  const lines = text.split('\n');
  let start = 0;
  while (start < lines.length && (lines[start] ?? '').trim() === '') {
    start += 1;
  }
  if (title.trim() !== '' && (lines[start] ?? '').trim() === title.trim()) {
    start += 1;
    while (start < lines.length && (lines[start] ?? '').trim() === '') {
      start += 1;
    }
  }

  const kept: string[] = [];
  let length = 0;
  for (let index = start; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    if (kept.length >= PREVIEW_MAX_LINES || length + line.length > PREVIEW_MAX_CHARS) {
      break;
    }
    kept.push(line);
    length += line.length + 1;
  }
  while (kept.length > 0 && (kept[kept.length - 1] ?? '').trim() === '') {
    kept.pop();
  }

  const used = start + kept.length;
  const more = lines.slice(used).some((line) => line.trim() !== '');
  return { text: kept.join('\n'), truncated: more };
};

/** A rectangle, in the coordinates a fixed overlay is placed with. */
export interface Rect {
  readonly top: number;
  readonly left: number;
  readonly width: number;
  readonly height: number;
}

/** Where a preview ends up, and whether it had to go above its link. */
export interface Placement {
  readonly top: number;
  readonly left: number;
  readonly above: boolean;
}

/** Keeps a floating card this far from the window's edges. */
const VIEWPORT_MARGIN = 12;

/** The gap between the link and the card. */
const ANCHOR_GAP = 8;

/**
 * Where a preview goes, given what it is anchored to.
 *
 * Below the link by default — that is where the eye leaves a line of text —
 * and above it when there is not room, so a link near the foot of the window
 * still gets a preview rather than a card hanging off the edge. Horizontally it
 * follows the link and is pulled back inside the window when the link was near
 * its right edge.
 *
 * Pure, and separate from the component that measures, because "where does this
 * go" is the part worth being able to check without a browser.
 *
 * @param anchor - The link's rectangle.
 * @param card - The card's own size.
 * @param viewport - The window's size.
 * @returns The position to draw at.
 */
export const placePreview = (anchor: Rect, card: Rect, viewport: Rect): Placement => {
  const roomBelow = viewport.height - (anchor.top + anchor.height) - ANCHOR_GAP;
  const roomAbove = anchor.top - ANCHOR_GAP;
  const above = roomBelow < card.height && roomAbove > card.height;

  const top = above ? anchor.top - ANCHOR_GAP - card.height : anchor.top + anchor.height + ANCHOR_GAP;
  const widest = Math.max(0, viewport.width - card.width - VIEWPORT_MARGIN);
  const left = Math.min(Math.max(anchor.left, VIEWPORT_MARGIN), widest);

  return {
    top: Math.max(VIEWPORT_MARGIN, top),
    left,
    above,
  };
};
