import type { ReactNode } from 'react';
import type { ColumnAlignment } from '@orgdown/orgdown-core';
import CopyButton from './CopyButton';

interface OrgTableProps {
  /** The rows, without the rule. */
  readonly rows: readonly (readonly string[])[];
  /** How many leading rows are the header, from `tableContent`. */
  readonly headCount: number;
  /** The alignments the rule declared, when it declared any. */
  readonly alignments: readonly ColumnAlignment[] | null;
  /**
   * The source line where the table begins.
   *
   * A journal uses the same label on this block in its reading and editing
   * surfaces so a swap can keep the visible table row under the reader.
   */
  readonly sourceLineStart?: number | undefined;
  /**
   * Draws one cell's own text.
   *
   * Passed in rather than decided here, because a cell holds Org text and what
   * that text means is one answer in this application: the reading surface
   * hands in its inline renderer, the editor's live preview hands in the
   * renderer it already has. A table drawn by this component cannot disagree
   * with itself about what a link in a cell is (`ADR-0046`).
   */
  readonly renderCell: (cell: string, row: number, column: number) => ReactNode;
}

/**
 * An Org table, drawn as a table.
 *
 * The row above the rule is the header — Org's own convention — and the rule
 * itself is not a row. Alignment comes from the rule, which is the only place
 * Org writes it.
 *
 * @param props - Component props.
 * @returns The rendered table.
 */
const OrgTable = ({
  rows,
  headCount,
  alignments,
  sourceLineStart,
  renderCell,
}: OrgTableProps) => {
  const head = rows.slice(0, headCount);
  const body = rows.slice(headCount);
  const alignOf = (column: number): 'left' | 'right' | 'center' | undefined => {
    const alignment = alignments?.[column] ?? 'default';
    return alignment === 'default' ? undefined : alignment;
  };
  const cellClass = (column: number, columns: number): string =>
    [
      'border-b border-border-subtle px-2 py-1.5 align-top',
      column === 0 ? 'pl-0' : '',
      column === columns - 1 ? 'pr-0' : '',
    ]
      .filter(Boolean)
      .join(' ');

  /*
   * A table is copied as **tab-separated values** (`ADR-0214`): that is what a
   * spreadsheet and a document paste as a table, and the only alternative —
   * copying the drawn page — would carry borders and alignment into a place that
   * has its own. Every row, header included, in the order the file writes them.
   */
  const asTabSeparated = rows.map((cells) => cells.join('\t')).join('\n');

  return (
    <div
      data-org-source-line={sourceLineStart}
      className="relative my-3 max-w-full overflow-x-auto"
    >
      {/*
       * The copy control gets its own row above the table. Floating it over the
       * table's corner made it cover the last header cell at narrow widths.
       */}
      <div data-table-copy className="flex justify-end pb-1">
        <CopyButton text={asTabSeparated} noun="这张表" />
      </div>
      <table className="min-w-full border-collapse text-small">
        {head.length > 0 && (
          <thead>
            {head.map((cells, row) => (
              <tr key={row}>
                {cells.map((cell, column) => (
                  <th
                    key={column}
                    style={{ textAlign: alignOf(column) }}
                    className={`${cellClass(column, cells.length)} border-t border-border-default font-medium text-text-primary`}
                  >
                    {renderCell(cell, row, column)}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
        )}
        <tbody>
          {body.map((cells, row) => (
            <tr key={row}>
              {cells.map((cell, column) => (
                <td
                  key={column}
                  style={{ textAlign: alignOf(column) }}
                  className={cellClass(column, cells.length)}
                >
                  {renderCell(cell, row + head.length, column)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default OrgTable;
