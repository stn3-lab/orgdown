/**
 * What a piece of writing is missing (`F-IA-005` US3).
 *
 * The user story is about building something with a shape — a series, an
 * outline, a framework — and being told what is not there yet. Its acceptance
 * criteria ask the application to compare the current structure with *"the
 * general knowledge graph's related domain structure **or the user's own
 * existing mature structures**"* (AC16). There is no general knowledge graph
 * here and there will not be one: this product knows one workspace
 * (`ADR-0002`), so it takes the second half of that sentence and means it.
 *
 * The rule is therefore a comparison a reader can check:
 *
 * * this note's **siblings** are the other documents that share a tag with it —
 *   the user's own grouping, and the only definition of "the same subject" the
 *   workspace has;
 * * a **gap** is a heading that at least two siblings have and this note does
 *   not;
 * * each gap carries the evidence: which documents have it, and what they wrote
 *   under it.
 *
 * What the rule cannot say is whether the gap *matters*. A heading missing on
 * purpose is not a gap, and "you left this out" is only worth saying when the
 * reason to put it back is real — which is a reader's judgement, and in this
 * product the reader is the user's own agent (`ADR-0073`).
 */

import { headingAnchors, subtreeAt } from '@orgdown/orgdown-core';
import type { DocumentMaterial } from '@/entities/journal-entry/api/journal-repository';

/** One document that has a heading this note does not. */
export interface GapEvidence {
  readonly document: DocumentMaterial;
  /** What that document wrote under the heading, cut to a few lines. */
  readonly lines: readonly string[];
}

/** A heading the note's siblings share and it does not have. */
export interface TopicGap {
  /** The heading title, as the siblings spell it. */
  readonly title: string;
  /** The siblings that have it, in document order. */
  readonly evidence: readonly GapEvidence[];
}

/**
 * How many siblings must have a heading before its absence is worth mentioning.
 *
 * Two: one document having a section is one person's way of writing, and two is
 * a shape the subject seems to have. (The other two rules in this feature use
 * three documents for a *word* and two months for an *age*; this one is about
 * structure, where two is already a pattern.)
 */
export const MIN_SIBLINGS = 2;

/** How many missing sections are worth offering at once. */
export const MAX_GAPS = 8;

/** How many lines of a sibling's section are kept as evidence. */
const EVIDENCE_LINES = 6;

/** The heading titles a document has, trimmed the way a reader compares them. */
const headingsOf = (text: string): readonly string[] =>
  headingAnchors(text)
    .map((heading) => heading.title.trim())
    .filter((title) => title !== '');

/**
 * The headings this note's siblings share and it is missing.
 *
 * @param target - The document being written.
 * @param documents - Every document, as the repository reports them.
 * @returns The gaps, the one with the most evidence first.
 */
export const contentGapsFor = (
  target: DocumentMaterial,
  documents: readonly DocumentMaterial[],
): readonly TopicGap[] => {
  const own = new Set(headingsOf(target.text));
  const siblings = documents.filter(
    (document) =>
      document.key !== target.key &&
      document.text.trim() !== '' &&
      document.tags.some((tag) => target.tags.includes(tag)),
  );

  const found = new Map<string, GapEvidence[]>();
  for (const sibling of siblings) {
    for (const heading of headingAnchors(sibling.text)) {
      const title = heading.title.trim();
      if (title === '' || own.has(title)) {
        continue;
      }
      const section = subtreeAt(sibling.text, heading.line);
      const evidence = {
        document: sibling,
        // The heading itself is not evidence of what the section is *for*.
        lines: (section?.lines ?? []).slice(1, EVIDENCE_LINES + 1),
      };
      const carrying = found.get(title);
      if (carrying === undefined) {
        found.set(title, [evidence]);
      } else {
        carrying.push(evidence);
      }
    }
  }

  return [...found]
    .filter(([, evidence]) => evidence.length >= MIN_SIBLINGS)
    .map(([title, evidence]): TopicGap => ({ title, evidence }))
    .sort(
      (left, right) =>
        right.evidence.length - left.evidence.length || left.title.localeCompare(right.title),
    )
    .slice(0, MAX_GAPS);
};
