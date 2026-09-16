import { describe, expect, it } from 'vitest';
import { clusterEdges } from './cluster-edges';

const BOARD = 'board';
const BOARD_ID = 'note:技术调研';
const OUTPUT = 'output';
const OUTPUT_ID = 'note:技术调研报告';

/** The two documents this workbench owns, as `clusterEdges` takes them. */
const OWN = new Map([
  [BOARD, BOARD_ID],
  [OUTPUT, OUTPUT_ID],
]);

describe('clusterEdges', () => {
  it('draws the board citing a material', () => {
    const edges = clusterEdges(
      [BOARD, OUTPUT, 'note:资料'],
      OWN,
      new Map([[BOARD, ['note:资料']]]),
    );

    expect(edges).toEqual([{ from: BOARD, to: 'note:资料', fromWorkbench: true }]);
  });

  it('draws a material citing the board back, the other way round', () => {
    /*
     * Two arrows, because the text says two things — and a backlink is as much a
     * relation as a citation. The link arrives at the **board's** node even
     * though the document it names is a note, which is what `own` is for
     * (`ADR-0132`).
     */
    const edges = clusterEdges(
      [BOARD, OUTPUT, 'note:间隔重复'],
      OWN,
      new Map([
        [BOARD, ['note:间隔重复']],
        ['note:间隔重复', [BOARD_ID]],
      ]),
    );

    expect(edges).toEqual([
      { from: BOARD, to: 'note:间隔重复', fromWorkbench: true },
      { from: 'note:间隔重复', to: BOARD, fromWorkbench: false },
    ]);
  });

  it('draws the output using a material, and a link between two materials', () => {
    const edges = clusterEdges(
      [BOARD, OUTPUT, 'note:甲', 'note:乙'],
      OWN,
      new Map([
        [BOARD, ['note:甲', 'note:乙']],
        [OUTPUT, ['note:甲']],
        ['note:甲', ['note:乙']],
      ]),
    );

    expect(edges.map((edge) => `${edge.from}->${edge.to}`)).toEqual([
      `${BOARD}->note:甲`,
      `${BOARD}->note:乙`,
      `${OUTPUT}->note:甲`,
      'note:甲->note:乙',
    ]);
    // Both of the workbench's own documents draw solid lines; the material's is
    // dashed.
    expect(edges.map((edge) => edge.fromWorkbench)).toEqual([true, true, true, false]);
  });

  it('leaves out links that are not between two nodes on this canvas', () => {
    const edges = clusterEdges(
      [BOARD, OUTPUT, 'note:甲'],
      OWN,
      new Map([
        [BOARD, ['note:甲']],
        // A material citing something the workbench is not holding is not a
        // line to nowhere; it is simply not this workbench's business.
        ['note:甲', ['note:丙', 'journal:entry-1']],
      ]),
    );

    expect(edges).toHaveLength(1);
  });

  it('counts a repeated citation once, and never a self-link', () => {
    const edges = clusterEdges(
      [BOARD, OUTPUT, 'note:甲'],
      OWN,
      new Map([
        [BOARD, ['note:甲', 'note:甲']],
        ['note:甲', ['note:甲']],
      ]),
    );

    expect(edges).toEqual([{ from: BOARD, to: 'note:甲', fromWorkbench: true }]);
  });
});
