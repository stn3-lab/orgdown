import { WidgetType } from '@codemirror/view';
import type { TableContent } from '@orgdown/orgdown-core';
import type { WidgetHost } from '../model/widget-host';

/**
 * A table, drawn as a table while the caret is elsewhere (`ADR-0047`).
 *
 * A block widget rather than a line one: a table is a run of lines, and drawing
 * it means standing in for all of them at once. Like the media widget it draws
 * nothing itself — it hands its element to the editor, which portals the same
 * component the reading surface uses into it.
 */
export class TableWidget extends WidgetType {
  private readonly table: TableContent;
  private readonly host: WidgetHost;
  /** Identity for `eq`: two widgets drawing the same table are the same. */
  private readonly signature: string;

  /**
   * @param table - Rows, header and alignments, from `tableContent`.
   * @param host - Where the editor picks the element up.
   */
  constructor(table: TableContent, host: WidgetHost) {
    super();
    this.table = table;
    this.host = host;
    this.signature = JSON.stringify([table.rows, table.headCount, table.alignments]);
  }

  /**
   * @param other - The widget to compare with.
   * @returns Whether the two draw the same table.
   */
  override eq(other: TableWidget): boolean {
    return other.signature === this.signature;
  }

  /**
   * @returns The element the editor draws into.
   */
  override toDOM(): HTMLElement {
    const node = document.createElement('div');
    node.className = 'cm-org-table cm-org-portal-block';
    this.host.attach(node, {
      kind: 'table',
      rows: this.table.rows,
      headCount: this.table.headCount,
      alignments: this.table.alignments,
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
   * Whether CodeMirror should ignore events aimed at this element.
   *
   * @returns `false`: clicking the table is clicking the text, so the caret
   *   lands in it and its source comes back — which is how it is edited.
   */
  override ignoreEvent(): boolean {
    return false;
  }
}
