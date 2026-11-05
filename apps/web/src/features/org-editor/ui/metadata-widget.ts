import { WidgetType } from '@codemirror/view';
import type { WidgetHost } from '../model/widget-host';

/**
 * A quiet locator for metadata that belongs in the document information
 * margin.
 *
 * The widget itself draws nothing: the editor portals a React control into it,
 * so the control can open the margin and keep the document's own event model.
 */
export class MetadataWidget extends WidgetType {
  private readonly label: string;
  private readonly closed: boolean;
  private readonly startLine: number;
  private readonly endLine: number;
  private readonly host: WidgetHost;
  private readonly signature: string;

  /**
   * @param label - What the locator says.
   * @param closed - Whether the drawer had an end marker.
   * @param startLine - First source line the locator replaces.
   * @param endLine - Last source line the locator replaces.
   * @param host - Where the editor picks the element up.
   */
  constructor(
    label: string,
    closed: boolean,
    startLine: number,
    endLine: number,
    host: WidgetHost,
  ) {
    super();
    this.label = label;
    this.closed = closed;
    this.startLine = startLine;
    this.endLine = endLine;
    this.host = host;
    this.signature = JSON.stringify([label, closed, startLine, endLine]);
  }

  /**
   * @param other - The widget to compare with.
   * @returns Whether the two locators say the same thing.
   */
  override eq(other: MetadataWidget): boolean {
    return other.signature === this.signature;
  }

  /**
   * @returns The element the editor draws into.
   */
  override toDOM(): HTMLElement {
    const node = document.createElement('div');
    node.className = 'cm-org-metadata cm-org-portal-block';
    this.host.attach(node, {
      kind: 'metadata',
      label: this.label,
      closed: this.closed,
      startLine: this.startLine,
      endLine: this.endLine,
    });
    return node;
  }

  /**
   * @param node - The element handed over in {@link toDOM}.
   */
  override destroy(node: HTMLElement): void {
    this.host.detach(node);
  }

  /**
   * The locator owns its click: opening the information margin is not the same
   * act as putting the caret into the source.
   *
   * @returns `true`.
   */
  override ignoreEvent(): boolean {
    return true;
  }
}
