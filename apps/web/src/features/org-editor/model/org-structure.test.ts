import { describe, expect, it } from 'vitest';
import { EditorState } from '@codemirror/state';
import {
  orgStructure,
  previewBlocksFromStructure,
  structureOf,
} from './org-structure';

const stateOver = (doc: string): EditorState =>
  EditorState.create({ doc, extensions: [orgStructure] });

describe('the editor structure field', () => {
  it('reuses line ranges while ordinary prose changes', () => {
    const before = stateOver(['#+TITLE: A note', '* Heading', 'Some prose'].join('\n'));
    const beforeStructure = structureOf(before);
    const proseStart = before.doc.line(3).from;

    const after = before.update({
      changes: { from: proseStart + 5, insert: ' more' },
    }).state;
    const afterStructure = structureOf(after);

    expect(afterStructure.revision).toBe(beforeStructure.revision + 1);
    expect(afterStructure.metadata).toBe(beforeStructure.metadata);
    expect(afterStructure.blocks).toBe(beforeStructure.blocks);
    expect(afterStructure.headings).toBe(beforeStructure.headings);
  });

  it('does not copy metadata values into the structural field', () => {
    const state = stateOver(['#+AUTHOR: A private author', '* Heading', 'Body'].join('\n'));
    const structure = structureOf(state);

    expect(JSON.stringify(structure)).not.toContain('A private author');
    expect(structure.metadata.entries[0]).toMatchObject({
      kind: 'keyword',
      key: 'AUTHOR',
      line: 0,
    });
  });

  it('rebuilds when a line changes structural role', () => {
    const before = stateOver('Heading\nBody');
    const after = before.update({
      changes: { from: 0, insert: '* ' },
    }).state;

    expect(after.doc.toString()).toBe('* Heading\nBody');
    expect(structureOf(after).headings).not.toBe(structureOf(before).headings);
    expect(structureOf(after).headings).toHaveLength(1);
  });

  it('rebuilds when a drawer property changes role but not when its value changes', () => {
    const before = stateOver(
      ['* Heading', ':PROPERTIES:', ':ID: old', ':END:', 'Body'].join('\n'),
    );
    const beforeStructure = structureOf(before);
    const valueStart = before.doc.line(3).from + ':ID: '.length;
    const valueChanged = before.update({
      changes: { from: valueStart, to: valueStart + 3, insert: 'new' },
    }).state;

    expect(structureOf(valueChanged).metadata).toBe(beforeStructure.metadata);

    const keyStart = before.doc.line(3).from + 1;
    const keyChanged = before.update({
      changes: { from: keyStart, to: keyStart + 2, insert: 'UID' },
    }).state;

    expect(structureOf(keyChanged).metadata).not.toBe(beforeStructure.metadata);
  });

  it('keeps document names in the structure and rebuilds when a name changes', () => {
    const before = stateOver(['#+NAME: first', 'The block.', 'Body'].join('\n'));
    const beforeStructure = structureOf(before);

    expect(beforeStructure.namedBlocks).toEqual(new Set(['first']));

    const contentChanged = before.update({
      changes: { from: before.doc.line(2).from, to: before.doc.line(2).to, insert: 'New text.' },
    }).state;

    expect(structureOf(contentChanged).namedBlocks).toBe(beforeStructure.namedBlocks);

    const nameStart = before.doc.line(1).from + '#+NAME: '.length;
    const nameChanged = before.update({
      changes: { from: nameStart, to: before.doc.line(1).to, insert: 'second' },
    }).state;

    expect(structureOf(nameChanged).namedBlocks).toEqual(new Set(['second']));
  });

  it('rebuilds a preamble when a line changes between comment and prose', () => {
    const before = stateOver(['# Comment', '', 'Body'].join('\n'));
    const beforeStructure = structureOf(before);

    expect(beforeStructure.metadata.preamble).not.toBeNull();

    const after = before.update({
      changes: { from: 0, to: 1, insert: '' },
    }).state;

    expect(structureOf(after).metadata.preamble).toBeNull();
  });

  it('keeps metadata scopes structural while a heading title is being edited', () => {
    const before = stateOver(['* Old title', ':PROPERTIES:', ':ID: one', ':END:', 'Body'].join('\n'));
    const beforeStructure = structureOf(before);
    const titleStart = before.doc.line(1).from + 2;
    const after = before.update({
      changes: { from: titleStart, to: before.doc.line(1).to, insert: 'New title' },
    }).state;
    const afterStructure = structureOf(after);

    expect(afterStructure.metadata).toBe(beforeStructure.metadata);
    expect(afterStructure.metadata.scopes[1]).toEqual({
      kind: 'heading',
      startLine: 0,
      endLine: 5,
      headingLine: 0,
      level: 1,
    });
  });

  it('reuses the preview projection when a transaction only moves the caret', () => {
    const state = stateOver(
      [
        '#+TITLE: A note',
        '* Heading',
        ':PROPERTIES:',
        ':ID: one',
        ':END:',
        '| a | b |',
        '| 1 | 2 |',
      ].join('\n'),
    );
    const before = previewBlocksFromStructure(state, structureOf(state), false, true);
    const after = state.update({ selection: { anchor: state.doc.line(6).from } }).state;
    const next = previewBlocksFromStructure(after, structureOf(after), false, true);

    expect(next).toBe(before);
  });

  it('does not reuse a preview projection after the document text changes', () => {
    const state = stateOver(['#+TITLE: A note', '* Heading', 'Body'].join('\n'));
    const before = previewBlocksFromStructure(state, structureOf(state), false, true);
    const edited = state.update({
      changes: { from: state.doc.line(3).from, insert: 'New ' },
    }).state;
    const after = previewBlocksFromStructure(
      edited,
      structureOf(edited),
      false,
      true,
    );

    expect(after).not.toBe(before);
  });
});
