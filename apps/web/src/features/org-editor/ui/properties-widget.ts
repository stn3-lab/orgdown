import { WidgetType } from '@codemirror/view';
import type { PropertyRow } from '@/shared/components/PropertyList';
import type { WidgetHost } from '../model/widget-host';

/**
 * A property drawer, drawn as the metadata it is (`ADR-0257`).
 *
 * A block widget rather than a line one: a drawer is a run of lines, and drawing
 * it means standing in for all of them at once. Like the table widget it draws
 * nothing itself — it hands its element to the editor, which portals in the same
 * `PropertyList` the reading surface draws (`ADR-0057`), so the two surfaces
 * cannot disagree about what a document says about itself.
 */
export class PropertiesWidget extends WidgetType {
  private readonly rows: readonly PropertyRow[];
  private readonly host: WidgetHost;
  /** Identity for `eq`: two widgets drawing the same pairs are the same. */
  private readonly contentSignature: string;
  /** Approximate height before React has drawn the property list. */
  private readonly heightEstimate: number;

  /**
   * @param rows - The pairs, in document order.
   * @param host - Where the editor picks the element up.
   */
  constructor(rows: readonly PropertyRow[], host: WidgetHost) {
    super();
    this.rows = rows;
    this.host = host;
    this.contentSignature = JSON.stringify(
      rows.map((row) => [row.key, row.value]),
    );
    this.heightEstimate = 16 + rows.length * 21;
  }

  /**
   * Approximate property-list height while it is outside the viewport.
   *
   * @returns Estimated pixels occupied by the drawn pairs.
   */
  override get estimatedHeight(): number {
    return this.heightEstimate;
  }

  /**
   * @param other - The widget to compare with.
   * @returns Whether the two draw the same pairs.
   */
  override eq(other: PropertiesWidget): boolean {
    return other.contentSignature === this.contentSignature;
  }

  /**
   * @returns The element the editor draws into.
   */
  override toDOM(): HTMLElement {
    const node = document.createElement('div');
    node.className = 'cm-org-properties cm-org-portal-block';
    this.host.attach(node, { kind: 'properties', rows: this.rows });
    return node;
  }

  /**
   * @param node - The element handed over in {@link toDOM}.
   */
  override destroy(node: HTMLElement): void {
    this.host.detach(node);
  }

  /**
   * Whether CodeMirror should ignore events aimed at this element.
   *
   * @returns `false`: clicking the metadata is clicking the text, so the caret
   *   lands in the drawer and its source comes back — which is how it is edited.
   */
  override ignoreEvent(): boolean {
    return false;
  }
}
