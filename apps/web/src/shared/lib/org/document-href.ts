/**
 * The address a document can be read at.
 *
 * Two families, two addresses: a journal entry is looked up inside the timeline
 * (`/timeline?entry=…`, `ADR-0025`) and a note has a page of its own
 * (`/notes/<slug>`, `F-OE-005`). Several views link back to the thing they are a
 * view of — a task row, a board card, a calendar item — and a link that
 * disagreed with another would be a link that goes somewhere else.
 *
 * @param kind - Which family the document belongs to.
 * @param id - Entry identifier or note slug.
 * @returns A path, ready for a link or a `navigate`.
 */
export const documentHref = (kind: 'journal' | 'note', id: string): string =>
  kind === 'note'
    ? `/notes/${encodeURIComponent(id)}`
    : `/timeline?entry=${encodeURIComponent(id)}`;
