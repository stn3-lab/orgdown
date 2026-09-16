/**
 * Escapes text for use in HTML.
 *
 * Duplicated from the export package on purpose: this module must be usable by
 * a host that does not render documents, and a five-line escape is cheaper than
 * a dependency from this package to that one. The two are asserted against each
 * other where it matters — the exported page.
 *
 * @param text - Text to escape.
 * @returns The text with the five characters that could start markup replaced.
 */
export const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
