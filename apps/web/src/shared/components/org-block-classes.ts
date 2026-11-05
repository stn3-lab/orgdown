/**
 * How the two folded blocks look, in one place.
 *
 * A quotation and a code block are drawn in three situations — read, written in
 * live preview, and folded behind a label while editing — and the last two
 * cannot share a component: their contents are still the user's text, not
 * something a component renders. Sharing the *classes* is what can be shared,
 * and it is what keeps a quote looking like a quote in both surfaces
 * (`ADR-0048`).
 *
 * Written as literal strings because Tailwind finds them by scanning source
 * files.
 */
export const ORG_BLOCK_CLASSES = {
  /** A quotation: a bar on the left, and text the reader knows is not theirs. */
  quote: 'border-l-2 border-border-subtle pl-3 text-text-secondary',
  /** A code or example block: a panel, in the mono face. */
  /*
   * `font-mono` is part of the panel, not a detail of one surface. The reading
   * surface gets a mono face for free from `<pre>`, and the editor gets nothing
   * of the sort — so without this the same block would be monospaced when read
   * and proportional when written, which is the disagreement `ADR-0055` exists
   * to remove.
   */
  code: 'rounded-card bg-bg-ui font-mono text-small',
} as const;
