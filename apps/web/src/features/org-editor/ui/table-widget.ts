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
  private readonly sourceLineStart: number;
  /** Identity for `eq`: two widgets drawing the same table are the same. */
  private readonly contentSignature: string;
  /** Approximate height before React has drawn the table. */
  private readonly heightEstimate: number;

  /**
   * @param table - Rows, header and alignments, from `tableContent`.
   * @param host - Where the editor picks the element up.
   */
  constructor(table: TableContent, host: WidgetHost, sourceLineStart: number) {
    super();
    this.table = table;
    this.host = host;
    this.sourceLineStart = sourceLineStart;
    this.contentSignature = JSON.stringify([
      table.rows,
      table.headCount,
      table.alignments,
    ]);
    /*
     * The copy row and table margins use about one text line, while every row
     * uses roughly one compact text row plus cell padding. This only has to be
     * close: CodeMirror replaces it with the measured height once the table is
     * in view, and a close estimate prevents a large scroll-anchor correction.
     */
    this.heightEstimate = 56 + table.rows.length * 31;
  }

  /**
   * Approximate table height while the widget is outside the viewport.
   *
   * @returns Estimated pixels occupied by the drawn table.
   */
  override get estimatedHeight(): number {
    return this.heightEstimate;
  }

  /**
   * @param other - The widget to compare with.
   * @returns Whether the two draw the same table.
   */
  override eq(other: TableWidget): boolean {
    return other.contentSignature === this.contentSignature;
  }

  /**
   * @returns The element the editor draws into.
   */
  override toDOM(): HTMLElement {
    const wrapper = document.createElement('div');
    wrapper.className = 'cm-org-table cm-org-portal-block relative';
    wrapper.dataset.orgSourceLine = String(this.sourceLineStart);
    const content = document.createElement('div');
    content.dataset.tableWidgetContent = 'true';
    this.host.attach(content, {
      kind: 'table',
      rows: this.table.rows,
      headCount: this.table.headCount,
      alignments: this.table.alignments,
      sourceLineStart: this.sourceLineStart,
    });
    wrapper.append(content);
    return wrapper;
  }

  /**
   * @param node - The element handed over in {@link toDOM}.
   */
  override destroy(node: HTMLElement): void {
    const content = node.querySelector<HTMLElement>('[data-table-widget-content]');
    if (content !== null) {
      this.host.detach(content);
    }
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
