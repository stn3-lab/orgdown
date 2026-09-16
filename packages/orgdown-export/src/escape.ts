/**
 * Turning user text into markup safely (`F-OI-001`).
 *
 * Its own module because two renderers need it and neither owns the other: the
 * HTML renderer escapes every value it writes, and the table of contents is
 * markup built from headings — so the escaping belongs somewhere both can reach
 * without one importing the other (`journal-book`/`toc` and `html` would
 * otherwise take turns importing each other).
 */

/**
 * Escapes text for use in HTML.
 *
 * @param text - Text a user wrote.
 * @returns The same text, safe to place in an element or an attribute.
 */
export const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
