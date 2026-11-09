import { WidgetType } from '@codemirror/view';
import {
  EVIDENCE_KEY_ATTRIBUTE,
  footnoteEvidenceKey,
} from '@/shared/lib/dom/evidence-hover';

/**
 * A quiet point where a citation is attached to the evidence margin.
 *
 * The dot is intentionally not interactive. The citation or its link label
 * remains the editing target; this mark only makes the relation visible.
 */
export class ReferencePointWidget extends WidgetType {
  private readonly line: number;
  private readonly index: number;
  private readonly evidenceKey: string;

  /**
   * @param line - Zero-based document line the point belongs to.
   * @param index - Zero-based point index among citations on that line.
   */
  constructor(line = -1, index = 0) {
    super();
    this.line = line;
    this.index = index;
    this.evidenceKey =
      line < 0 ? '' : footnoteEvidenceKey(line, index);
  }

  /**
   * @param other - The point to compare with.
   * @returns `true`, because every point has the same appearance.
   */
  override eq(other: ReferencePointWidget): boolean {
    return other.evidenceKey === this.evidenceKey;
  }

  /**
   * @returns The decorative point.
   */
  override toDOM(): HTMLElement {
    const point = document.createElement('span');
    point.className = 'cm-org-reference-point';
    point.setAttribute('aria-hidden', 'true');
    if (this.line >= 0) {
      point.setAttribute('data-reference-point-line', String(this.line));
      point.setAttribute('data-reference-point-index', String(this.index));
      point.setAttribute(EVIDENCE_KEY_ATTRIBUTE, this.evidenceKey);
    }
    return point;
  }

  /**
   * @returns `false`, so a click on the point edits the citation it belongs to.
   */
  override ignoreEvent(): boolean {
    return false;
  }
}
