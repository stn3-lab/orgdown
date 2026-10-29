import { describe, expect, it } from 'vitest';
import {
  CLUSTER_CARD_SIZE,
  clusterLayoutPath,
  parseClusterLayout,
  laneColumnX,
  placeLanes,
  placeNodes,
  serializeClusterLayout,
} from './cluster-layout';

describe('clusterLayoutPath', () => {
  it('names one file per deliverable, beside the workspace', () => {
    // A note's slug cannot contain a slash, so the address and the file agree.
    expect(clusterLayoutPath('技术调研')).toBe('.orgdown/clusters/技术调研.json');
  });
});

describe('parseClusterLayout', () => {
  it('reads the positions and the zoom it wrote', () => {
    const written = serializeClusterLayout({
      positions: new Map([
        ['output', { x: 48, y: 48 }],
        ['note:reading', { x: 432, y: 48 }],
      ]),
      zoom: 1.25,
    });

    // Sorted by key, which is also how they are written (see below).
    expect([...parseClusterLayout(written).positions.entries()]).toEqual([
      ['note:reading', { x: 432, y: 48 }],
      ['output', { x: 48, y: 48 }],
    ]);
    expect(parseClusterLayout(written).zoom).toBe(1.25);
  });

  it('opens at 100% when the file says nothing about the zoom', () => {
    // Every layout written before `ADR-0137` is a file with no `zoom`, and a
    // canvas that opened at 0% or 40% because of a missing key would be a canvas
    // somebody has to repair.
    const older = JSON.stringify({ version: 1, nodes: { output: { x: 1, y: 2 } } });
    expect(parseClusterLayout(older).zoom).toBe(1);
    expect(parseClusterLayout(JSON.stringify({ version: 1, zoom: 'near', nodes: {} })).zoom).toBe(1);
    expect(parseClusterLayout(JSON.stringify({ version: 1, zoom: -2, nodes: {} })).zoom).toBe(1);
  });

  it('drops a position that is nonsense rather than refusing the file', () => {
    /*
     * A canvas that would not open because one coordinate was wrong would lose
     * the work behind it; a card with no position is laid out automatically.
     */
    const text = JSON.stringify({
      version: 1,
      nodes: { output: { x: 1, y: 2 }, broken: { x: 'left', y: null }, absent: 7 },
    });

    expect([...parseClusterLayout(text).positions.keys()]).toEqual(['output']);
    expect(parseClusterLayout(null).positions.size).toBe(0);
    expect(parseClusterLayout('not json').positions.size).toBe(0);
    expect(parseClusterLayout('[]').positions.size).toBe(0);
  });

  it('writes whole pixels in a stable order', () => {
    const once = serializeClusterLayout({
      positions: new Map([
        ['b', { x: 10.4, y: 20.6 }],
        ['a', { x: 1.2, y: 2.8 }],
      ]),
      zoom: 1,
    });
    const again = serializeClusterLayout({
      positions: new Map([
        ['a', { x: 1.2, y: 2.8 }],
        ['b', { x: 10.4, y: 20.6 }],
      ]),
      zoom: 1,
    });

    // Moving one card must not rewrite the file into a diff nobody can read.
    expect(once).toBe(again);
    expect(once).toContain('"x": 10');
    expect(once).toContain('"y": 21');
  });
});

describe('placeNodes', () => {
  it('stacks the board and its output, and puts the materials beside them', () => {
    const places = placeNodes(new Map(), ['board', 'output'], ['note:a', 'note:b']);

    // The workbench itself on the left — the board, then what it is for — and
    // what it holds on the right, in the order the board mentions them, so two
    // canvases built from one board look the same.
    expect(places.get('board')).toEqual({ x: 48, y: 48 });
    expect(places.get('output')).toEqual({
      x: 48,
      y: 48 + CLUSTER_CARD_SIZE.height + 28,
    });
    expect(places.get('note:a')).toEqual({ x: 48 + CLUSTER_CARD_SIZE.width + 96, y: 48 });
    expect(places.get('note:b')).toEqual({
      x: 48 + CLUSTER_CARD_SIZE.width + 96,
      y: 48 + CLUSTER_CARD_SIZE.height + 28,
    });
  });

  it('leaves a card the user placed exactly where they put it', () => {
    const saved = new Map([['note:a', { x: 900, y: 300 }]]);

    // The canvas is arranged by a person; an automatic pass that moved their
    // cards would be the canvas arguing with them.
    expect(placeNodes(saved, ['board'], ['note:a', 'note:b']).get('note:a')).toEqual({
      x: 900,
      y: 300,
    });
  });

  it('opens a second column before the first one gets long', () => {
    const keys = Array.from({ length: 6 }, (_, index) => `note:${String(index)}`);
    const places = placeNodes(new Map(), ['board'], keys);

    expect(places.get('note:5')).toEqual({
      x: 48 + 2 * (CLUSTER_CARD_SIZE.width + 96),
      y: 48,
    });
  });
});

describe('placeLanes', () => {
  it('gives every lane its own column, in the order the note writes them', () => {
    const places = placeLanes(
      ['board', 'output'],
      [
        ['note:a', 'note:b'],
        ['note:c'],
      ],
    );

    // The board and its output keep the first column: the reading starts there.
    expect(places.get('board')).toEqual({ x: 48, y: 48 });
    expect(places.get('output')).toEqual({
      x: 48,
      y: 48 + CLUSTER_CARD_SIZE.height + 28,
    });
    // One column per section, and the first card of each lane at the top, so a
    // lane is a column of the text rather than a continuation of the last one.
    expect(places.get('note:a')).toEqual({ x: laneColumnX(0), y: 48 });
    expect(places.get('note:b')).toEqual({
      x: laneColumnX(0),
      y: 48 + CLUSTER_CARD_SIZE.height + 28,
    });
    expect(places.get('note:c')).toEqual({ x: laneColumnX(1), y: 48 });
  });

  it('leaves no card behind when a lane is empty', () => {
    // A section with no material is not drawn, so the columns that remain are
    // the sections that have something to show.
    expect(placeLanes(['board'], [['note:a'], ['note:b']]).size).toBe(3);
    expect(placeLanes(['board'], []).size).toBe(1);
  });
});
