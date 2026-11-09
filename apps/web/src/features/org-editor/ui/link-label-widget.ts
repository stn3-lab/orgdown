import { WidgetType } from '@codemirror/view';
import { ORG_TOKEN_CLASSES } from '@/shared/components/org-token-classes';
import { EVIDENCE_KEY_ATTRIBUTE } from '@/shared/lib/dom/evidence-hover';

/**
 * A written link, drawn as the thing it points at reads.
 *
 * Live preview leaves out `[[target][` and `]]` and keeps the label, which is
 * what the reading surface does with the same text — a link should not look
 * like one thing while being read and another while being written around
 * (`ADR-0044`).
 *
 * The widget is not a live region and holds no state: the label it draws comes
 * from the document, and an edit that changes the link changes the widget with
 * it.
 */
export class LinkLabelWidget extends WidgetType {
  private readonly label: string;
  private readonly isExternal: boolean;
  private readonly reference: string | null;
  private readonly line: number;
  private readonly evidenceKey: string | null;

  /**
   * @param label - Text to draw, already the label the user wrote.
   * @param isExternal - Whether the target leaves the workspace, so the style
   *   can say so the same way the reading surface does.
   * @param reference - The `orgdown://` reference the label stands for, or
   *   `null` when the target is not ours. The hover preview finds links by this
   *   attribute (`ADR-0056`).
   * @param line - Zero-based editor line holding the link. It lets the evidence
   *   rail tell repeated links to one target apart.
   * @param evidenceKey - Stable identity shared with the material card.
   */
  constructor(
    label: string,
    isExternal: boolean,
    reference: string | null = null,
    line = -1,
    evidenceKey: string | null = null,
  ) {
    super();
    this.label = label;
    this.isExternal = isExternal;
    this.reference = reference;
    this.line = line;
    this.evidenceKey = evidenceKey;
  }

  /**
   * Two widgets are the same when they draw the same thing.
   *
   * CodeMirror compares decorations to decide whether a DOM node can be kept,
   * and a widget that always claimed to be new would rebuild the line on every
   * keystroke.
   *
   * @param other - The widget to compare with.
   * @returns Whether the two draw the same label.
   */
  override eq(other: LinkLabelWidget): boolean {
    return (
      other.label === this.label &&
      other.isExternal === this.isExternal &&
      other.reference === this.reference &&
      other.line === this.line &&
      other.evidenceKey === this.evidenceKey
    );
  }

  /**
   * @returns The element to draw.
   */
  override toDOM(): HTMLElement {
    const container = document.createElement('span');
    container.className = 'inline-flex items-center gap-1';
    if (this.evidenceKey !== null) {
      container.setAttribute(EVIDENCE_KEY_ATTRIBUTE, this.evidenceKey);
    }
    const label = document.createElement('span');
    label.className = ORG_TOKEN_CLASSES.link;
    label.textContent = this.label;
    container.append(label);
    if (this.reference !== null) {
      label.setAttribute('data-org-link', this.reference);
      if (this.line >= 0) {
        label.setAttribute('data-org-link-line', String(this.line));
      }
      const point = document.createElement('span');
      point.className = 'cm-org-reference-point';
      point.setAttribute('aria-hidden', 'true');
      if (this.evidenceKey !== null) {
        point.setAttribute(EVIDENCE_KEY_ATTRIBUTE, this.evidenceKey);
      }
      container.append(point);
    }
    return container;
  }

  /**
   * Whether CodeMirror should ignore events aimed at this element.
   *
   * Returning `false` lets a click through to the editor, where it moves the
   * caret — and a caret inside the link is what makes the source come back.
   * Swallowing the click would leave a link that cannot be edited by clicking
   * it.
   *
   * @returns `false`, always.
   */
  override ignoreEvent(): boolean {
    return false;
  }
}
