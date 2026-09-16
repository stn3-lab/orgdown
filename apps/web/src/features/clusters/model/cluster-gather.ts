/**
 * Gathering material onto a workbench by name (`F-OE-013`, `ADR-0126`+`ADR-0132`).
 *
 * The two halves of a cluster meet here. A **name** finds candidates (`cluster:`
 * — what carries the tag or points at the note), and the **board's text** says
 * what it holds. So gathering is not "put a card on a canvas": it is **writing a
 * reference into the board**, and the card appears because the text said so
 * (`ADR-0132`).
 *
 * That keeps the promise the workbench makes everywhere else: the canvas cannot
 * show something the document does not say — and the documents being gathered
 * are never edited to say it.
 */

import {
  documentId,
  insertBlockAt,
  journalReference,
  noteReference,
  parseOrgDocument,
} from '@orgdown/orgdown-core';

/** One thing a name found, before the user decides to use it. */
export interface GatherCandidate {
  /** Namespaced id, which is also the node key it would become. */
  readonly key: string;
  readonly kind: 'note' | 'journal';
  readonly id: string;
  readonly title: string;
  /** Local day of a journal entry, or `''` for a note. */
  readonly day: string;
}

/**
 * The line to write when a candidate is taken.
 *
 * A list item with a **labelled reference**, which is the same shape every other
 * link in this application has (`F-OE-009`) — so the deliverable stays ordinary
 * Org, readable by Emacs, and its own outline does not grow a heading it did not
 * ask for. The label is what a reader recognises: the note's title, or the
 * entry's first line.
 *
 * @param candidate - What was gathered.
 * @returns One line of Org text.
 */
export const referenceLineFor = (candidate: GatherCandidate): string => {
  const label = candidate.title.trim() === '' ? candidate.id : candidate.title.trim();
  const reference =
    candidate.kind === 'note'
      ? noteReference(candidate.id)
      : journalReference(candidate.id);
  return `- [[${reference}][${label}]]`;
};

/**
 * Writes one reference into a document's body: at the end, or inside a section.
 *
 * The line lands in its own paragraph — a blank line between it and whatever is
 * above it — because a reference stuck onto the tail of a paragraph would change
 * what that paragraph says, and the rule here is to add, never to edit
 * (`ADR-0002`). It is the same insertion the journal writer uses for a new entry
 * (`insertBlockAt`), which is why a reference gathered into a middle section
 * keeps exactly one blank line above the next heading instead of swallowing it.
 *
 * Nothing is re-indented and nothing above is rewritten: the deliverable stays
 * the document the user wrote, with one more line in it (`ADR-0131`).
 *
 * @param body - The note's body, as it stands.
 * @param reference - The reference line to add.
 * @param at - Zero-based line to insert before — a section's `insertAt` — or
 *   `null` for the end of the body.
 * @returns The new body, terminated by one newline.
 */
export const insertReference = (
  body: string,
  reference: string,
  at: number | null,
): string => insertReferences(body, [reference], at);

/**
 * Writes several references into a document's body: at the end, or in a section.
 *
 * One write for a group — the whole of what the workbench takes from a node
 * whose references were expanded (`ADR-0133`) — so taking five of a document's
 * neighbours is one `Cmd+Z`, the same promise a batch tag or an import makes
 * (`ADR-0016`). They land together, in the order they were given.
 *
 * @param body - The board's body, as it stands.
 * @param references - The reference lines to add.
 * @param at - Zero-based line to insert before, or `null` for the end.
 * @returns The new body, terminated by one newline.
 */
export const insertReferences = (
  body: string,
  references: readonly string[],
  at: number | null,
): string => {
  if (references.length === 0) {
    return body;
  }
  const lines = parseOrgDocument(body).lines;
  const where = at === null ? lines.length : Math.max(0, Math.min(at, lines.length));
  const next = insertBlockAt(lines, where, references);
  return next.length === 0 ? '' : `${next.join('\n')}\n`;
};

/**
 * A document a link or a query named, as the gathering row takes it.
 *
 * Both callers — the name query and a card's expanded references — find
 * documents by their own routes and end up with the same facts: which family,
 * which id, and something to read. One shape keeps the candidate list, the
 * reference line and the card from having to care which route it came from.
 *
 * @param found - A document as its route reports it.
 * @returns The candidate.
 */
export const candidateOf = (found: {
  readonly kind: 'note' | 'journal';
  readonly id: string;
  /** What to read on the chip: a note's title, an entry's first line. */
  readonly label: string;
  /** Local day of a journal entry, or `''` for a note. */
  readonly day: string;
}): GatherCandidate => ({
  key: documentId(found.kind, found.id),
  kind: found.kind,
  id: found.id,
  title: found.label,
  day: found.day,
});

/**
 * What a name found that is not already on the workbench.
 *
 * The canvas is curated: everything the deliverable already cites is a card, and
 * a name that also matches those would offer the user what they have. What is
 * left is exactly the material worth asking about.
 *
 * @param found - Documents the name matched.
 * @param onCanvas - Node keys already on the canvas.
 * @returns The candidates, in the order the name found them.
 */
export const gatherCandidates = (
  found: readonly GatherCandidate[],
  onCanvas: ReadonlySet<string>,
): readonly GatherCandidate[] => found.filter((candidate) => !onCanvas.has(candidate.key));
