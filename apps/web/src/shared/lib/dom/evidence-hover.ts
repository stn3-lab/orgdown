/**
 * The one transient state shared by a source anchor and its margin card.
 *
 * Source marks are owned by CodeMirror widgets while cards are React nodes, so
 * neither tree can pass state to the other directly. A stable evidence key is
 * written to both elements, and this small DOM bridge mirrors hover state onto
 * every element carrying the same key.
 */
export const EVIDENCE_KEY_ATTRIBUTE = 'data-evidence-key';

/** Attribute set only while an evidence pair is being pointed at. */
export const EVIDENCE_HOVERED_ATTRIBUTE = 'data-evidence-hovered';

const EVIDENCE_SELECTOR = `[${EVIDENCE_KEY_ATTRIBUTE}]`;

/**
 * Stable identity for a footnote point.
 *
 * @param line - Zero-based line holding the citation.
 * @param occurrence - Zero-based footnote occurrence on that line.
 * @returns The key shared by the point and its card.
 */
export const footnoteEvidenceKey = (line: number, occurrence: number): string =>
  `evidence:footnote:${String(line)}:${String(occurrence)}`;

/**
 * Stable identity for an internal link label.
 *
 * The target is part of the key so another link between two references to the
 * same document cannot shift the occurrence onto the wrong label.
 *
 * @param line - Zero-based line holding the link.
 * @param target - Canonical `orgdown://` target.
 * @param occurrence - Zero-based occurrence of this target on the line.
 * @returns The key shared by the label and its card.
 */
export const linkEvidenceKey = (
  line: number,
  target: string,
  occurrence: number,
): string => `evidence:link:${String(line)}:${target}:${String(occurrence)}`;

/**
 * Marks every element carrying one evidence key as hovered.
 *
 * `null` clears the pair. The function is intentionally idempotent: pointer
 * movement between a card's children may announce the same key more than once.
 *
 * @param key - Evidence identity shared by the source and its card, or `null`.
 */
export const announceEvidenceHover = (key: string | null): void => {
  if (typeof document === 'undefined') {
    return;
  }

  for (const element of document.querySelectorAll<HTMLElement>(EVIDENCE_SELECTOR)) {
    if (key !== null && element.dataset.evidenceKey === key) {
      element.setAttribute(EVIDENCE_HOVERED_ATTRIBUTE, 'true');
    } else {
      element.removeAttribute(EVIDENCE_HOVERED_ATTRIBUTE);
    }
  }
};

/**
 * Adds the pointer listeners that make an element participate in evidence hover.
 *
 * The returned cleanup is useful for long-lived nodes. CodeMirror widget nodes
 * are short-lived and are destroyed with their listeners.
 *
 * @param element - Element carrying a stable evidence key.
 * @param key - Evidence identity.
 * @returns A function that removes both listeners.
 */
export const bindEvidenceHover = (element: HTMLElement, key: string): (() => void) => {
  const enter = (): void => {
    announceEvidenceHover(key);
  };
  const leave = (): void => {
    announceEvidenceHover(null);
  };

  element.addEventListener('pointerenter', enter);
  element.addEventListener('pointerleave', leave);

  return () => {
    element.removeEventListener('pointerenter', enter);
    element.removeEventListener('pointerleave', leave);
  };
};
